import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { formatNetworkError, proxyAwareFetch } from '../src/httpClient.ts';
import { savePureModeConfig, sendPureChatMessage } from '../src/pureChat.ts';

test('formatNetworkError unwraps nested error cause and AggregateError.errors', () => {
  const err = new TypeError('fetch failed', {
    cause: Object.assign(new Error('connect ETIMEDOUT 142.250.0.1:443'), { code: 'ETIMEDOUT' }),
  });
  assert.equal(
    formatNetworkError(err),
    'fetch failed (ETIMEDOUT: connect ETIMEDOUT 142.250.0.1:443)',
  );

  const agg = new AggregateError(
    [Object.assign(new Error('connect ETIMEDOUT 172.217.115.4:443'), { code: 'ETIMEDOUT' })],
    '',
  );
  Object.assign(agg, { code: 'ETIMEDOUT' });
  const formattedAgg = formatNetworkError(agg);
  assert.ok(formattedAgg.includes('ETIMEDOUT'));
  assert.ok(formattedAgg.includes('172.217.115.4:443'));
});

test('proxyAwareFetch bypasses loopback and routes external requests through HTTP proxy', async () => {
  let proxiedTarget = '';
  const proxyServer = http.createServer((req, res) => {
    proxiedTarget = req.url || '';
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true }));
  });

  await new Promise((resolve) => proxyServer.listen(0, '127.0.0.1', resolve));
  const addr = proxyServer.address();
  const proxyUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const resp = await proxyAwareFetch(
      'http://example.com/v1/models',
      { method: 'GET' },
      { proxySetting: proxyUrl },
    );
    assert.equal(resp.status, 200);
    assert.equal(proxiedTarget, 'http://example.com/v1/models');
    assert.deepEqual(await resp.json(), { ok: true });

    let directCalled = false;
    await proxyAwareFetch(
      'http://127.0.0.1:11434/api/tags',
      { method: 'GET' },
      {
        proxySetting: proxyUrl,
        directFetch: async () => {
          directCalled = true;
          return new Response('{}', { status: 200 });
        },
      },
    );
    assert.equal(directCalled, true);
  } finally {
    await new Promise((resolve) => proxyServer.close(resolve));
  }
});

test('sendPureChatMessage forwards gemini-4-hydrogen directly to Gemini API endpoint', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'tv-gem-'));
  const prevCache = process.env.THINKING_VIEWER_CACHE_DIR;
  process.env.THINKING_VIEWER_CACHE_DIR = path.join(tmp, 'cache');

  try {
    await savePureModeConfig(tmp, {
      provider: 'gemini',
      geminiModel: 'gemini-4-hydrogen',
      geminiApiKey: 'test-gemini-api-key',
    });

    let requestedUrl = '';
    const mockFetch = async (url) => {
      requestedUrl = String(url);
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: '我在呢。' }],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };

    const res = await sendPureChatMessage({
      text: 'hi',
      configDir: tmp,
      pluginRoot: tmp,
      fetchImpl: mockFetch,
    });
    assert.ok(requestedUrl.includes('/models/gemini-4-hydrogen:generateContent'));
    assert.equal(res.messages[1].content, '我在呢。');
  } finally {
    if (prevCache === undefined) delete process.env.THINKING_VIEWER_CACHE_DIR;
    else process.env.THINKING_VIEWER_CACHE_DIR = prevCache;
    await fs.rm(tmp, { recursive: true, force: true });
  }
});
