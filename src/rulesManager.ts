import fs from 'node:fs/promises';
import path from 'node:path';

export interface GlobalRuleInfo {
  fileName: string;
  baseName: string;
  ext: '.md' | '.txt' | '.md.disabled';
  enabled: boolean;
  sizeBytes: number;
  overLimit: boolean;
  updatedAt: string;
  path: string;
  content: string;
}

export interface RoleplayOverrideState {
  enabled: boolean;
  ruleFileName: string;
}

const RULE_FILE_BYTES_LIMIT = 24_000;

interface ParsedRuleName {
  baseName: string;
  ext: '.md' | '.txt' | '.md.disabled';
  enabled: boolean;
}

export function resolvePluginCacheDir(pluginRoot: string): string {
  return process.env.THINKING_VIEWER_CACHE_DIR || path.join(pluginRoot, 'cache');
}

export function parseRuleFileName(fileName: string): ParsedRuleName | null {
  if (!fileName || fileName.includes('/') || fileName.includes('\\') || fileName.includes('..')) {
    return null;
  }
  if (fileName.startsWith('.')) return null;

  const lower = fileName.toLowerCase();
  if (lower.endsWith('.md.disabled') && fileName.length > '.md.disabled'.length) {
    return {
      baseName: fileName.slice(0, -'.md.disabled'.length),
      ext: '.md.disabled',
      enabled: false,
    };
  }
  if (lower.endsWith('.md') && fileName.length > '.md'.length) {
    return {
      baseName: fileName.slice(0, -'.md'.length),
      ext: '.md',
      enabled: true,
    };
  }
  if (lower.endsWith('.txt') && fileName.length > '.txt'.length) {
    return {
      baseName: fileName.slice(0, -'.txt'.length),
      ext: '.txt',
      enabled: false,
    };
  }
  return null;
}

/** Clean rich-text Markdown escapes (&#x20;, \---, \**, \-) and orphaned <system> tags. */
export function sanitizeRuleText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/^\s*<\/?system>\s*$/gim, '')
    .replace(/&#x20;|&#32;|&nbsp;/gi, ' ')
    .replace(/\\([\\`*_{}[\]()#+\-.!>~|])/g, '$1')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function getRulesDir(configDir: string): string {
  return path.join(configDir, 'rules');
}

function resolveSafeRulePath(rulesDir: string, fileName: string): string {
  const parsed = parseRuleFileName(fileName);
  if (!parsed) {
    throw new Error(`非法规则文件名（仅支持 .md / .txt / .md.disabled）：${fileName}`);
  }
  const resolvedDir = path.resolve(rulesDir);
  const resolvedTarget = path.resolve(rulesDir, fileName);
  if (path.dirname(resolvedTarget) !== resolvedDir) {
    throw new Error(`不允许跨目录访问：${fileName}`);
  }
  return resolvedTarget;
}

async function exists(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

/** List all global rule files (.md / .txt / .md.disabled) in configDir/rules. */
export async function listGlobalRules(configDir: string): Promise<GlobalRuleInfo[]> {
  const rulesDir = getRulesDir(configDir);
  if (!(await exists(rulesDir))) return [];

  const entries = await fs.readdir(rulesDir, { withFileTypes: true });
  const results: GlobalRuleInfo[] = [];

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const parsed = parseRuleFileName(entry.name);
    if (!parsed) continue;

    const fullPath = path.join(rulesDir, entry.name);
    const [stat, content] = await Promise.all([
      fs.stat(fullPath),
      fs.readFile(fullPath, 'utf8'),
    ]);

    results.push({
      fileName: entry.name,
      baseName: parsed.baseName,
      ext: parsed.ext,
      enabled: parsed.enabled,
      sizeBytes: Buffer.byteLength(content, 'utf8'),
      overLimit: Buffer.byteLength(content, 'utf8') > RULE_FILE_BYTES_LIMIT,
      updatedAt: stat.mtime.toISOString(),
      path: fullPath,
      content,
    });
  }

  results.sort((a, b) => {
    if (a.enabled !== b.enabled) return a.enabled ? -1 : 1;
    return a.baseName.localeCompare(b.baseName, 'zh-CN');
  });

  return results;
}

/** Read a specific global rule file safely by filename. */
export async function readGlobalRuleContent(
  configDir: string,
  fileName: string,
): Promise<{ fileName: string; content: string } | null> {
  const rulesDir = getRulesDir(configDir);
  try {
    const targetPath = resolveSafeRulePath(rulesDir, fileName);
    if (!(await exists(targetPath))) return null;
    const content = await fs.readFile(targetPath, 'utf8');
    return { fileName, content };
  } catch {
    return null;
  }
}

/** Enable (.md) or disable (.txt) a single global rule file. */
export async function toggleGlobalRule(
  configDir: string,
  fileName: string,
  enabled: boolean,
): Promise<{ rules: GlobalRuleInfo[]; changedTo: string }> {
  const rulesDir = getRulesDir(configDir);
  const srcPath = resolveSafeRulePath(rulesDir, fileName);
  const parsed = parseRuleFileName(fileName)!;

  if (!(await exists(srcPath))) {
    throw new Error(`规则文件不存在：${fileName}`);
  }

  if (parsed.enabled === enabled) {
    return { rules: await listGlobalRules(configDir), changedTo: fileName };
  }

  const targetName = enabled ? `${parsed.baseName}.md` : `${parsed.baseName}.txt`;
  const targetPath = resolveSafeRulePath(rulesDir, targetName);

  if (await exists(targetPath)) {
    throw new Error(`目标文件 ${targetName} 已存在，无法自动重命名（请先处理同名文件）。`);
  }

  await fs.rename(srcPath, targetPath);
  return { rules: await listGlobalRules(configDir), changedTo: targetName };
}

/** Enable the target rule as .md and disable all other active .md rules as .txt. */
export async function switchExclusiveGlobalRule(
  configDir: string,
  fileName: string,
): Promise<{ rules: GlobalRuleInfo[]; activeFileName: string }> {
  const rulesDir = getRulesDir(configDir);
  const srcPath = resolveSafeRulePath(rulesDir, fileName);
  const targetParsed = parseRuleFileName(fileName);
  if (!targetParsed || !(await exists(srcPath))) {
    throw new Error(`目标规则文件不存在：${fileName}`);
  }

  const currentRules = await listGlobalRules(configDir);
  const othersToDisable = currentRules.filter(
    (r) => r.enabled && r.fileName !== fileName,
  );

  for (const other of othersToDisable) {
    const disabledPath = path.join(rulesDir, `${other.baseName}.txt`);
    if (await exists(disabledPath)) {
      throw new Error(
        `停用 ${other.fileName} 时发现同名文件 ${other.baseName}.txt 已存在，已取消本次切换。`,
      );
    }
  }

  const desiredActiveName = `${targetParsed.baseName}.md`;
  if (!targetParsed.enabled) {
    const desiredActivePath = path.join(rulesDir, desiredActiveName);
    const conflictOther = othersToDisable.find((r) => r.fileName === desiredActiveName);
    if (!conflictOther && (await exists(desiredActivePath))) {
      throw new Error(`目标文件 ${desiredActiveName} 已存在，无法启用 ${fileName}。`);
    }
  }

  for (const other of othersToDisable) {
    const from = path.join(rulesDir, other.fileName);
    const to = path.join(rulesDir, `${other.baseName}.txt`);
    await fs.rename(from, to);
  }

  if (!targetParsed.enabled) {
    await fs.rename(srcPath, path.join(rulesDir, desiredActiveName));
  }

  return {
    rules: await listGlobalRules(configDir),
    activeFileName: desiredActiveName,
  };
}

/** Save or create a global rule file inside configDir/rules. */
export async function saveGlobalRule(
  configDir: string,
  fileName: string,
  content: string,
  sanitize = false,
): Promise<{ rules: GlobalRuleInfo[]; savedFileName: string; content: string }> {
  const rulesDir = getRulesDir(configDir);
  await fs.mkdir(rulesDir, { recursive: true });
  const targetPath = resolveSafeRulePath(rulesDir, fileName);
  const finalContent = sanitize ? sanitizeRuleText(content) : content;
  await fs.writeFile(targetPath, finalContent, 'utf8');
  return {
    rules: await listGlobalRules(configDir),
    savedFileName: fileName,
    content: finalContent,
  };
}

export async function getRoleplayOverrideState(
  pluginRoot: string,
): Promise<RoleplayOverrideState> {
  const statePath = path.join(resolvePluginCacheDir(pluginRoot), 'roleplay-override.json');
  try {
    const raw = await fs.readFile(statePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<RoleplayOverrideState>;
    return {
      enabled: Boolean(parsed.enabled),
      ruleFileName: typeof parsed.ruleFileName === 'string' ? parsed.ruleFileName : '',
    };
  } catch {
    return { enabled: false, ruleFileName: '' };
  }
}

export async function setRoleplayOverrideState(
  pluginRoot: string,
  patch: Partial<RoleplayOverrideState>,
): Promise<RoleplayOverrideState> {
  const cacheDir = resolvePluginCacheDir(pluginRoot);
  await fs.mkdir(cacheDir, { recursive: true });
  const current = await getRoleplayOverrideState(pluginRoot);
  const next: RoleplayOverrideState = {
    enabled: patch.enabled !== undefined ? Boolean(patch.enabled) : current.enabled,
    ruleFileName:
      patch.ruleFileName !== undefined ? patch.ruleFileName : current.ruleFileName,
  };
  await fs.writeFile(
    path.join(cacheDir, 'roleplay-override.json'),
    JSON.stringify(next, null, 2),
    'utf8',
  );
  return next;
}
