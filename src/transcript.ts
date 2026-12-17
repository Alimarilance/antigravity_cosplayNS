import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export type ThinkingLanguage = 'zh' | 'en';

export interface ToolCallItem {
  name: string;
  args: unknown;
}

export interface InjectedPromptTag {
  tag: string;
  content: string;
}

export interface ThinkingStep {
  stepIndex: number;
  createdAt: string;
  model: string;
  thinking: string;
  toolCalls: ToolCallItem[];
  usage?: {
    inputTokens?: number;
    outputTokens?: number;
    cacheReadTokens?: number;
  };
}

export interface TurnGroup {
  turnIndex: number;
  userStepIndex: number;
  createdAt: string;
  userRequest: string;
  injectedTags: InjectedPromptTag[];
  thinkingSteps: ThinkingStep[];
}

export interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
  mtimeMs: number;
  thinkingCount: number;
  toolCallCount: number;
  turnCount: number;
  lastModel: string;
  sourceFile: 'transcript_full.jsonl' | 'transcript.jsonl';
}

export interface ActiveRuleFile {
  scope: 'global' | 'plugin' | 'workspace';
  label: string;
  path: string;
  content: string;
}

export interface LoadedSkill {
  name: string;
  path: string;
  stepIndex: number;
}

export interface ConversationDetails {
  summary: ConversationSummary;
  turns: TurnGroup[];
  activeRules: ActiveRuleFile[];
  loadedSkills: LoadedSkill[];
  thinkingLanguage: ThinkingLanguage;
  hostPromptNote: string;
}

interface RawTranscriptLine {
  step_index?: unknown;
  source?: unknown;
  type?: unknown;
  created_at?: unknown;
  model?: unknown;
  thinking?: unknown;
  content?: unknown;
  tool_calls?: unknown;
  input_tokens?: unknown;
  output_tokens?: unknown;
  cache_read_tokens?: unknown;
}

const UUID_OR_ID_IGNORED = new Set(['chunks']);

export function getDefaultBrainDir(): string {
  return process.env.ANTIGRAVITY_BRAIN_DIR || path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
}

export function getDefaultConfigDir(): string {
  return process.env.ANTIGRAVITY_CONFIG_DIR || path.join(os.homedir(), '.gemini', 'config');
}

export const RULE_TEMPLATES: Record<ThinkingLanguage, string> = {
  zh: `## 思考链语言策略 (Thinking Chain Language Policy)

- **CRITICAL — Think in Simplified Chinese (必须以简体中文思考)**: In your internal \`thinking\` / reasoning process, ALWAYS write directly in **Simplified Chinese (简体中文)**, NOT English. Do not default to English reasoning or English thought summaries unless the user explicitly asks for English.
- **默认以简体中文思考**：内部推理与思考过程（\`thinking\`）请全程使用**简体中文**表达，清晰记录判断依据、约束检查与工具选择理由。
- **可选英文**：仅当用户在当前会话明确要求使用英文思考，或通过 \`thinking-viewer\` 插件切换为英文模式时，才改用英文进行内部思考。
`,
  en: `## Thinking Chain Language Policy (English Mode)

- **Default Thinking Language (English)**: Perform your internal reasoning / thinking chain (\`thinking\`) in **English** by default, clearly articulating assumptions, constraint checks, and tool selection rationale.
- **Chinese Option**: Switch internal thinking to Simplified Chinese only if the user explicitly requests Chinese reasoning or switches this plugin back to Chinese mode.
`,
};

async function fileExists(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

async function resolveTranscriptFile(
  brainDir: string,
  conversationId: string,
): Promise<{ filePath: string; sourceFile: 'transcript_full.jsonl' | 'transcript.jsonl'; mtimeMs: number } | null> {
  const logsDir = path.join(brainDir, conversationId, '.system_generated', 'logs');
  const fullPath = path.join(logsDir, 'transcript_full.jsonl');
  if (await fileExists(fullPath)) {
    const stat = await fs.stat(fullPath);
    return { filePath: fullPath, sourceFile: 'transcript_full.jsonl', mtimeMs: stat.mtimeMs };
  }
  const compactPath = path.join(logsDir, 'transcript.jsonl');
  if (await fileExists(compactPath)) {
    const stat = await fs.stat(compactPath);
    return { filePath: compactPath, sourceFile: 'transcript.jsonl', mtimeMs: stat.mtimeMs };
  }
  return null;
}

/** Parse USER_INPUT content into the clean user request and host-injected XML tag blocks. */
export function parseUserInputContent(rawContent: string): {
  userRequest: string;
  injectedTags: InjectedPromptTag[];
} {
  const injectedTags: InjectedPromptTag[] = [];
  const tagRegex = /<([A-Z][A-Z0-9_]{1,40})>([\s\S]*?)<\/\1>/g;
  let userRequest = '';
  let matchedAny = false;

  for (const match of rawContent.matchAll(tagRegex)) {
    matchedAny = true;
    const tag = match[1];
    const body = match[2].trim();
    if (tag === 'USER_REQUEST') {
      userRequest = body;
    } else if (body.length > 0) {
      injectedTags.push({ tag, content: body });
    }
  }

  if (!matchedAny) {
    userRequest = rawContent.trim();
  } else if (!userRequest) {
    userRequest = rawContent.replace(tagRegex, '').trim();
  }

  return { userRequest, injectedTags };
}

function summarizeTitle(userRequest: string, fallbackId: string): string {
  const singleLine = userRequest.replace(/\s+/g, ' ').trim();
  if (!singleLine) return fallbackId;
  return singleLine.length > 72 ? `${singleLine.slice(0, 72)}...` : singleLine;
}

async function parseJsonlLines(filePath: string): Promise<RawTranscriptLine[]> {
  const raw = await fs.readFile(filePath, 'utf8');
  const lines = raw.split(/\r?\n/);
  const parsed: RawTranscriptLine[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const obj = JSON.parse(trimmed) as RawTranscriptLine;
      if (obj && typeof obj === 'object') {
        parsed.push(obj);
      }
    } catch {
      // Skip malformed/partial JSONL lines safely (e.g. while a turn is actively flushing)
    }
  }
  return parsed;
}

function normalizeToolCalls(rawToolCalls: unknown): ToolCallItem[] {
  if (!Array.isArray(rawToolCalls)) return [];
  return rawToolCalls
    .filter((item): item is { name?: unknown; args?: unknown } => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      name: typeof item.name === 'string' ? item.name : 'unknown_tool',
      args: item.args ?? {},
    }));
}

function extractSkillNameFromPath(filePath: string): string {
  const normalized = filePath.replace(/\\/g, '/');
  const match = normalized.match(/\/skills\/([^/]+)\/SKILL\.md$/i);
  if (match) return match[1];
  return path.basename(path.dirname(normalized)) || 'skill';
}

function extractPathFromToolArgs(args: unknown): string | null {
  if (!args || typeof args !== 'object') return null;
  const record = args as Record<string, unknown>;
  for (const key of ['Path', 'path', 'TargetFile', 'filePath']) {
    const val = record[key];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.replace(/^"|"$/g, '').trim();
    }
  }
  return null;
}

async function findWorkspaceRootFromPath(
  filePath: string,
  configDir: string,
  brainDir: string,
): Promise<string | null> {
  const resolved = path.resolve(filePath);
  const normResolved = resolved.toLowerCase();
  if (
    normResolved.startsWith(path.resolve(configDir).toLowerCase()) ||
    normResolved.startsWith(path.resolve(brainDir).toLowerCase())
  ) {
    return null;
  }

  let current = path.dirname(resolved);
  for (let depth = 0; depth < 6; depth++) {
    for (const marker of ['.agents', 'AGENTS.md', 'GEMINI.md', '.git']) {
      if (await fileExists(path.join(current, marker))) {
        return current;
      }
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

async function readMarkdownDir(
  dirPath: string,
  scope: ActiveRuleFile['scope'],
  labelPrefix: string,
): Promise<ActiveRuleFile[]> {
  if (!(await fileExists(dirPath))) return [];
  const entries = await fs.readdir(dirPath, { withFileTypes: true });
  const results: ActiveRuleFile[] = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.md')) continue;
    const fullPath = path.join(dirPath, entry.name);
    const content = await fs.readFile(fullPath, 'utf8');
    results.push({
      scope,
      label: `${labelPrefix}${entry.name}`,
      path: fullPath,
      content: content.trim(),
    });
  }
  return results;
}

async function collectActiveRules(
  configDir: string,
  workspaceRoots: string[],
): Promise<ActiveRuleFile[]> {
  const rules: ActiveRuleFile[] = [];

  // 1. Global rules (~/.gemini/config/rules/*.md)
  rules.push(...(await readMarkdownDir(path.join(configDir, 'rules'), 'global', '全局规则 / ')));

  // 2. Plugin rules (~/.gemini/config/plugins/*/rules/*.md)
  const pluginsDir = path.join(configDir, 'plugins');
  if (await fileExists(pluginsDir)) {
    const pluginEntries = await fs.readdir(pluginsDir, { withFileTypes: true });
    for (const entry of pluginEntries) {
      if (!entry.isDirectory()) continue;
      const pluginRulesDir = path.join(pluginsDir, entry.name, 'rules');
      rules.push(...(await readMarkdownDir(pluginRulesDir, 'plugin', `插件(${entry.name}) / `)));
    }
  }

  // 3. Workspace rules (AGENTS.md, GEMINI.md, .agents/rules/*.md)
  for (const root of workspaceRoots.slice(0, 2)) {
    for (const filename of ['AGENTS.md', 'GEMINI.md']) {
      const candidate = path.join(root, filename);
      if (await fileExists(candidate)) {
        const content = await fs.readFile(candidate, 'utf8');
        rules.push({
          scope: 'workspace',
          label: `工作区(${path.basename(root)}) / ${filename}`,
          path: candidate,
          content: content.trim(),
        });
      }
    }
    rules.push(
      ...(await readMarkdownDir(
        path.join(root, '.agents', 'rules'),
        'workspace',
        `工作区(${path.basename(root)}) / `,
      )),
    );
  }

  return rules;
}

/** List all conversations under brainDir, sorted by most recently updated first. */
export async function listConversations(
  brainDir: string = getDefaultBrainDir(),
  query?: string,
): Promise<ConversationSummary[]> {
  if (!(await fileExists(brainDir))) return [];
  const entries = await fs.readdir(brainDir, { withFileTypes: true });
  const summaries: ConversationSummary[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory() || UUID_OR_ID_IGNORED.has(entry.name)) continue;
    const resolved = await resolveTranscriptFile(brainDir, entry.name);
    if (!resolved) continue;

    const lines = await parseJsonlLines(resolved.filePath);
    let firstUserRequest = '';
    let thinkingCount = 0;
    let toolCallCount = 0;
    let turnCount = 0;
    let lastModel = '';

    for (const row of lines) {
      if (row.type === 'USER_INPUT' && typeof row.content === 'string') {
        turnCount += 1;
        if (!firstUserRequest) {
          firstUserRequest = parseUserInputContent(row.content).userRequest;
        }
      } else if (row.type === 'PLANNER_RESPONSE') {
        if (typeof row.model === 'string' && row.model) {
          lastModel = row.model;
        }
        if (typeof row.thinking === 'string' && row.thinking.trim().length > 0) {
          thinkingCount += 1;
          toolCallCount += normalizeToolCalls(row.tool_calls).length;
        }
      }
    }

    const summary: ConversationSummary = {
      id: entry.name,
      title: summarizeTitle(firstUserRequest, entry.name),
      updatedAt: new Date(resolved.mtimeMs).toISOString(),
      mtimeMs: resolved.mtimeMs,
      thinkingCount,
      toolCallCount,
      turnCount,
      lastModel,
      sourceFile: resolved.sourceFile,
    };

    if (query && query.trim().length > 0) {
      const q = query.trim().toLowerCase();
      if (!summary.title.toLowerCase().includes(q) && !summary.id.toLowerCase().includes(q)) {
        continue;
      }
    }

    summaries.push(summary);
  }

  summaries.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return summaries;
}

/** Read current thinking language setting from the plugin's rules/AGENTS.md. */
export async function getThinkingLanguage(pluginRoot: string): Promise<ThinkingLanguage> {
  const rulePath = path.join(pluginRoot, 'rules', 'AGENTS.md');
  if (!(await fileExists(rulePath))) return 'zh';
  const content = await fs.readFile(rulePath, 'utf8');
  if (content.includes('(English Mode)') || content.includes('Default Thinking Language (English)')) {
    return 'en';
  }
  return 'zh';
}

/** Persist thinking language policy ('zh' | 'en') to the plugin's rules/AGENTS.md. */
export async function setThinkingLanguage(
  pluginRoot: string,
  language: ThinkingLanguage,
): Promise<{ language: ThinkingLanguage; rulePath: string; content: string }> {
  const rulesDir = path.join(pluginRoot, 'rules');
  await fs.mkdir(rulesDir, { recursive: true });
  const rulePath = path.join(rulesDir, 'AGENTS.md');
  const content = RULE_TEMPLATES[language];
  await fs.writeFile(rulePath, content, 'utf8');
  return { language, rulePath, content };
}

/**
 * Load a conversation's thinking-only timeline, associated tool calls,
 * per-turn host injections, loaded skills, and active local rules.
 */
export async function loadConversationDetails(
  conversationId: string,
  options: {
    brainDir?: string;
    configDir?: string;
    pluginRoot?: string;
  } = {},
): Promise<ConversationDetails | null> {
  const brainDir = options.brainDir ?? getDefaultBrainDir();
  const configDir = options.configDir ?? getDefaultConfigDir();
  const pluginRoot = options.pluginRoot ?? path.join(configDir, 'plugins', 'thinking-viewer');

  const resolved = await resolveTranscriptFile(brainDir, conversationId);
  if (!resolved) return null;

  const lines = await parseJsonlLines(resolved.filePath);
  const turns: TurnGroup[] = [];
  let currentTurn: TurnGroup | null = null;
  let firstUserRequest = '';
  let thinkingCount = 0;
  let toolCallCount = 0;
  let lastModel = '';
  const loadedSkillsMap = new Map<string, LoadedSkill>();
  const candidateFilePaths: string[] = [];

  const ensureTurn = (stepIndex: number, createdAt: string): TurnGroup => {
    if (!currentTurn) {
      currentTurn = {
        turnIndex: turns.length + 1,
        userStepIndex: stepIndex,
        createdAt,
        userRequest: '(会话初始阶段)',
        injectedTags: [],
        thinkingSteps: [],
      };
      turns.push(currentTurn);
    }
    return currentTurn;
  };

  for (const row of lines) {
    const stepIndex = typeof row.step_index === 'number' ? row.step_index : -1;
    const createdAt = typeof row.created_at === 'string' ? row.created_at : '';

    if (row.type === 'USER_INPUT' && typeof row.content === 'string') {
      const { userRequest, injectedTags } = parseUserInputContent(row.content);
      if (!firstUserRequest && userRequest) {
        firstUserRequest = userRequest;
      }
      currentTurn = {
        turnIndex: turns.length + 1,
        userStepIndex: stepIndex,
        createdAt,
        userRequest: userRequest || '(空输入)',
        injectedTags,
        thinkingSteps: [],
      };
      turns.push(currentTurn);
      continue;
    }

    if (row.type === 'PLANNER_RESPONSE') {
      const model = typeof row.model === 'string' ? row.model : '';
      if (model) lastModel = model;

      const toolCalls = normalizeToolCalls(row.tool_calls);
      for (const tc of toolCalls) {
        const targetPath = extractPathFromToolArgs(tc.args);
        if (targetPath) {
          candidateFilePaths.push(targetPath);
          if (tc.name === 'read_file' && /[/\\]SKILL\.md$/i.test(targetPath)) {
            if (!loadedSkillsMap.has(targetPath)) {
              loadedSkillsMap.set(targetPath, {
                name: extractSkillNameFromPath(targetPath),
                path: targetPath,
                stepIndex,
              });
            }
          }
        }
      }

      // Strictly keep ONLY steps where the model emitted genuine thinking text
      if (typeof row.thinking === 'string' && row.thinking.trim().length > 0) {
        const turn = ensureTurn(stepIndex, createdAt);
        const usage =
          typeof row.input_tokens === 'number' ||
          typeof row.output_tokens === 'number' ||
          typeof row.cache_read_tokens === 'number'
            ? {
                inputTokens: typeof row.input_tokens === 'number' ? row.input_tokens : undefined,
                outputTokens: typeof row.output_tokens === 'number' ? row.output_tokens : undefined,
                cacheReadTokens:
                  typeof row.cache_read_tokens === 'number' ? row.cache_read_tokens : undefined,
              }
            : undefined;

        turn.thinkingSteps.push({
          stepIndex,
          createdAt,
          model,
          thinking: row.thinking.trim(),
          toolCalls,
          usage,
        });
        thinkingCount += 1;
        toolCallCount += toolCalls.length;
      }
    }
  }

  // Infer workspace roots from tool call file paths
  const workspaceSet = new Set<string>();
  for (const fp of candidateFilePaths) {
    if (workspaceSet.size >= 2) break;
    const wsRoot = await findWorkspaceRootFromPath(fp, configDir, brainDir);
    if (wsRoot) workspaceSet.add(wsRoot);
  }

  const activeRules = await collectActiveRules(configDir, Array.from(workspaceSet));
  const thinkingLanguage = await getThinkingLanguage(pluginRoot);

  return {
    summary: {
      id: conversationId,
      title: summarizeTitle(firstUserRequest, conversationId),
      updatedAt: new Date(resolved.mtimeMs).toISOString(),
      mtimeMs: resolved.mtimeMs,
      thinkingCount,
      toolCallCount,
      turnCount: turns.length,
      lastModel,
      sourceFile: resolved.sourceFile,
    },
    turns,
    activeRules,
    loadedSkills: Array.from(loadedSkillsMap.values()),
    thinkingLanguage,
    hostPromptNote:
      '注：Antigravity 底座内置的基础系统提示词（如 <identity>、<guidelines>）不会写入本地日志；下方展示的是本会话日志中实际记录的宿主注入标签、本地生效规则及读取的 Skill。',
  };
}
