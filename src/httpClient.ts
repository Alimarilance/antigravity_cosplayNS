import { execFile } from 'node:child_process';
import http from 'node:http';
import https from 'node:https';
import tls from 'node:tls';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export type FetchLike = typeof fetch;

export function formatNetworkError(err: unknown): string {
  if (!(err instanceof Error)) return String(err);

  const parts: string[] = [];
  if (err.message) parts.push(err.message);

  const withExtras = err as Error & {
    code?: string;
    cause?: unknown;
    errors?: unknown[];
  };
  if (withExtras.code && !parts.some((p) => p.includes(withExtras.code!))) {
    parts.push(withExtras.code);
  }

  if (Array.isArray(withExtras.errors) && withExtras.errors.length > 0) {
    const subMsgs = withExtras.errors
      .slice(0, 3)
      .map((sub) => formatNetworkError(sub))
      .filter(Boolean);
    if (subMsgs.length > 0) {
      parts.push(`[${subMsgs.join('; ')}]`);
    }
  }

  if (withExtras.cause && typeof withExtras.cause === 'object') {
    const c = withExtras.cause as { code?: string; message?: string };
    const detail = [c.code, c.message].filter(Boolean).join(': ');
    if (detail) parts.push(`(${detail})`);
  }

  return parts.join(' ').trim() || err.name || '未知网络错误';
}

function normalizeProxyString(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.includes('=')) {
    const pairs = trimmed.split(';').map((s) => s.trim());
    const httpsPair = pairs.find((p) => p.toLowerCase().startsWith('https='));
    const httpPair = pairs.find((p) => p.toLowerCase().startsWith('http='));
    const picked = (httpsPair || httpPair || pairs[0] || '').split('=').slice(1).join('=').trim();
    if (!picked) return null;
    return /^https?:\/\//i.test(picked) ? picked : `http://${picked}`;
  }

  return /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
}

function isLoopbackHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === 'localhost' || lower === '127.0.0.1' || lower === '::1' || lower === '[::1]';
}

/** Detect active HTTP/HTTPS proxy from env vars or Windows Internet Settings registry. */
export async function detectSystemProxy(): Promise<string | null> {
  const envProxy =
    process.env.HTTPS_PROXY ||
    process.env.https_proxy ||
    process.env.HTTP_PROXY ||
    process.env.http_proxy;
  if (envProxy) {
    return normalizeProxyString(envProxy);
  }

  if (process.platform !== 'win32') return null;

  try {
    const { stdout } = await execFileAsync('reg', [
      'query',
      'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings',
    ]);
    const enableMatch = stdout.match(/ProxyEnable\s+REG_DWORD\s+0x([0-9a-fA-F]+)/);
    const enabled = enableMatch ? parseInt(enableMatch[1], 16) === 1 : false;
    if (!enabled) return null;

    const serverMatch = stdout.match(/ProxyServer\s+REG_SZ\s+(.+)/);
    if (!serverMatch) return null;
    return normalizeProxyString(serverMatch[1]);
  } catch {
    return null;
  }
}

function sendViaHttpProxy(
  targetUrl: URL,
  init: RequestInit,
  proxyUrl: URL,
): Promise<Response> {
  const method = (init.method || 'GET').toUpperCase();
  const headers: Record<string, string> = {};
  if (init.headers) {
    const h = new Headers(init.headers);
    h.forEach((value, key) => {
      headers[key] = value;
    });
  }

  const bodyText =
    typeof init.body === 'string'
      ? init.body
      : init.body instanceof Uint8Array
        ? Buffer.from(init.body)
        : undefined;

  if (bodyText !== undefined && !headers['content-length'] && !headers['Content-Length']) {
    headers['Content-Length'] = String(Buffer.byteLength(bodyText));
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const destroyHandles: Array<() => void> = [];

    const finishError = (err: unknown) => {
      if (settled) return;
      settled = true;
      cleanup();
      for (const fn of destroyHandles) {
        try {
          fn();
        } catch {
          // ignore
        }
      }
      reject(err);
    };

    const onAbort = () => finishError(new Error('请求已超时或被取消'));
    if (init.signal) {
      if (init.signal.aborted) {
        onAbort();
        return;
      }
      init.signal.addEventListener('abort', onAbort, { once: true });
    }

    const cleanup = () => {
      init.signal?.removeEventListener('abort', onAbort);
    };

    if (targetUrl.protocol === 'http:') {
      const req = http.request(
        {
          host: proxyUrl.hostname,
          port: Number(proxyUrl.port) || 80,
          method,
          path: targetUrl.toString(),
          headers: { ...headers, Host: targetUrl.host },
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (d) => chunks.push(Buffer.isBuffer(d) ? d : Buffer.from(d)));
          res.on('end', () => {
            if (settled) return;
            settled = true;
            cleanup();
            resolve(
              new Response(Buffer.concat(chunks), {
                status: res.statusCode ?? 200,
                statusText: res.statusMessage ?? '',
              }),
            );
          });
        },
      );
      destroyHandles.push(() => req.destroy());
      req.on('error', finishError);
      if (bodyText !== undefined) req.write(bodyText);
      req.end();
      return;
    }

    // HTTPS over HTTP CONNECT tunnel via custom https.Agent
    const targetPort = Number(targetUrl.port) || 443;
    const authority = `${targetUrl.hostname}:${targetPort}`;
    const connectReq = http.request({
      host: proxyUrl.hostname,
      port: Number(proxyUrl.port) || 80,
      method: 'CONNECT',
      path: authority,
      headers: { Host: authority },
    });
    destroyHandles.push(() => connectReq.destroy());

    connectReq.on('connect', (connectRes, socket) => {
      destroyHandles.push(() => socket.destroy());
      if (connectRes.statusCode !== 200) {
        finishError(new Error(`代理 CONNECT 失败 (HTTP ${connectRes.statusCode})`));
        return;
      }

      const tunnelAgent = new https.Agent({ keepAlive: false });
      tunnelAgent.createConnection = () => {
        const tlsSocket = tls.connect({
          socket,
          servername: targetUrl.hostname,
        });
        destroyHandles.push(() => tlsSocket.destroy());
        return tlsSocket;
      };

      const httpsReq = https.request(
        {
          hostname: targetUrl.hostname,
          port: targetPort,
          path: `${targetUrl.pathname}${targetUrl.search}`,
          method,
          headers,
          agent: tunnelAgent,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (d) => chunks.push(Buffer.isBuffer(d) ? d : Buffer.from(d)));
          res.on('end', () => {
            if (settled) return;
            settled = true;
            cleanup();
            tunnelAgent.destroy();
            resolve(
              new Response(Buffer.concat(chunks), {
                status: res.statusCode ?? 200,
                statusText: res.statusMessage ?? '',
              }),
            );
          });
        },
      );

      destroyHandles.push(() => {
        httpsReq.destroy();
        tunnelAgent.destroy();
      });
      httpsReq.on('error', finishError);
      if (bodyText !== undefined) httpsReq.write(bodyText);
      httpsReq.end();
    });

    connectReq.on('error', finishError);
    connectReq.end();
  });
}

/**
 * Perform fetch while honoring explicit proxyUrl, 'auto' (system proxy), or 'none'.
 * Loopback addresses always bypass the proxy.
 */
export async function proxyAwareFetch(
  url: string,
  init: RequestInit,
  options: {
    proxySetting?: string;
    directFetch?: FetchLike;
    systemProxy?: string | null;
  } = {},
): Promise<Response> {
  const directFetch = options.directFetch ?? fetch;
  const target = new URL(url);

  if (isLoopbackHost(target.hostname) || options.proxySetting === 'none') {
    return directFetch(url, init);
  }

  let resolvedProxy: string | null = null;
  const setting = (options.proxySetting || 'auto').trim();
  if (setting === '' || setting.toLowerCase() === 'auto') {
    resolvedProxy =
      options.systemProxy !== undefined ? options.systemProxy : await detectSystemProxy();
  } else {
    resolvedProxy = normalizeProxyString(setting);
  }

  if (!resolvedProxy) {
    return directFetch(url, init);
  }

  return sendViaHttpProxy(target, init, new URL(resolvedProxy));
}
