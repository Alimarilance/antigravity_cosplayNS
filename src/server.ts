import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { detectSystemProxy } from './httpClient.ts';
import {
  buildFullPureSystemPrompt,
  clearPureChatHistory,
  createPureTopic,
  deletePureTopic,
  exportPureTopic,
  forkPureTopic,
  getPureModeConfig,
  getTopicMessages,
  listPureProviderModels,
  listPureTopics,
  rollbackPureTopic,
  savePureModeConfig,
  sendPureChatMessage,
  updatePureTopic,
} from './pureChat.ts';
import {
  getRoleplayOverrideState,
  listGlobalRules,
  saveGlobalRule,
  setRoleplayOverrideState,
  switchExclusiveGlobalRule,
  toggleGlobalRule,
} from './rulesManager.ts';
import {
  getDefaultBrainDir,
  getDefaultConfigDir,
  getThinkingLanguage,
  listConversations,
  loadConversationDetails,
  setThinkingLanguage,
} from './transcript.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = process.env.THINKING_VIEWER_PLUGIN_ROOT || path.resolve(__dirname, '..');
const APP_URI = 'ui://thinking-viewer/app.html';
const APP_MIME = 'text/html;profile=mcp-app';
const MAX_INLINE_BYTES = 512 * 1024;

function resolveAppHtmlPath(): string {
  return process.env.THINKING_VIEWER_APP_HTML || path.join(__dirname, 'index.html');
}

function errorResult(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  return {
    isError: true,
    content: [{ type: 'text' as const, text: message }],
  };
}

async function buildPureModeSnapshot(
  configDir: string,
  options: { topicId?: string | null; includeArchived?: boolean } = {},
) {
  const includeArchived = Boolean(options.includeArchived);
  const [config, topics, detectedProxy] = await Promise.all([
    getPureModeConfig(PLUGIN_ROOT),
    listPureTopics(PLUGIN_ROOT, includeArchived),
    detectSystemProxy(),
  ]);

  const activeTopic =
    (options.topicId ? topics.find((t) => t.id === options.topicId) : undefined) ??
    topics[0] ??
    null;

  const messages = activeTopic ? await getTopicMessages(PLUGIN_ROOT, activeTopic.id) : [];
  const systemPromptPreview = await buildFullPureSystemPrompt(
    configDir,
    config,
    activeTopic?.ruleFileName,
  );

  return {
    config,
    topics,
    activeTopicId: activeTopic?.id ?? null,
    messages,
    detectedProxy,
    systemPromptPreview,
  };
}

const server = new McpServer({
  name: 'thinking-viewer',
  version: '1.3.0',
});

server.registerResource(
  'thinking-viewer-app',
  APP_URI,
  {
    title: '思考链查看器 (Thinking Chain Viewer)',
    description:
      'Interactive viewer for Antigravity thinking chains, global rules switching, PreInvocation persona lock, and Pure Mode multi-topic chat.',
    mimeType: APP_MIME,
    _meta: {
      ui: {
        prefersBorder: false,
      },
    },
  },
  async () => {
    const htmlPath = resolveAppHtmlPath();
    const html = await fs.readFile(htmlPath, 'utf8');
    return {
      contents: [
        {
          uri: APP_URI,
          mimeType: APP_MIME,
          text: html,
        },
      ],
    };
  },
);

server.registerTool(
  'open_thinking_viewer',
  {
    title: '打开思考链查看器 (Thinking Chain Viewer)',
    description:
      'Open the Thinking Chain Viewer UI to inspect genuine model thinking blocks, tool calls, global rules, roleplay lock, and Pure Mode topics.',
    inputSchema: {
      conversationId: z
        .string()
        .optional()
        .describe('Optional conversation ID. Omit to open the most recently active conversation.'),
    },
    _meta: {
      ui: {
        resourceUri: APP_URI,
      },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: '思考链 (Thinking)', hideFloatingComposer: true },
          { type: 'global', title: '思考链 (Thinking)' },
        ],
      },
    },
  },
  async ({ conversationId }) => {
    const brainDir = getDefaultBrainDir();
    const configDir = getDefaultConfigDir();
    const [conversations, thinkingLanguage, globalRules, roleplayOverride, pureMode] =
      await Promise.all([
        listConversations(brainDir),
        getThinkingLanguage(PLUGIN_ROOT),
        listGlobalRules(configDir),
        getRoleplayOverrideState(PLUGIN_ROOT),
        buildPureModeSnapshot(configDir),
      ]);

    const targetId =
      conversationId && conversations.some((c) => c.id === conversationId)
        ? conversationId
        : conversations[0]?.id ?? null;

    let details = targetId
      ? await loadConversationDetails(targetId, { brainDir, configDir, pluginRoot: PLUGIN_ROOT })
      : null;

    let deferredDetails = false;
    if (details) {
      const byteLength = Buffer.byteLength(JSON.stringify(details), 'utf8');
      if (byteLength > MAX_INLINE_BYTES) {
        details = null;
        deferredDetails = true;
      }
    }

    const activeGlobalNames = globalRules.filter((r) => r.enabled).map((r) => r.fileName);
    const summaryText = targetId
      ? `已在思考链查看器中打开会话 ${targetId}（共 ${conversations.length} 个本地会话，启用规则：${activeGlobalNames.join(', ') || '无'}）。`
      : '当前本地 brain 目录中未找到包含对话日志的会话。';

    return {
      content: [{ type: 'text', text: summaryText }],
      structuredContent: {
        conversations: conversations.slice(0, 80),
        selectedConversationId: targetId,
        details,
        deferredDetails,
        thinkingLanguage,
        globalRules,
        roleplayOverride,
        pureMode,
      },
    };
  },
);

server.registerTool(
  'list_conversations',
  {
    title: 'List conversations',
    description: 'List local Antigravity conversations sorted by most recently updated.',
    inputSchema: {
      query: z.string().optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ query }) => {
    const configDir = getDefaultConfigDir();
    const [conversations, thinkingLanguage, globalRules, roleplayOverride, pureMode] =
      await Promise.all([
        listConversations(getDefaultBrainDir(), query),
        getThinkingLanguage(PLUGIN_ROOT),
        listGlobalRules(configDir),
        getRoleplayOverrideState(PLUGIN_ROOT),
        buildPureModeSnapshot(configDir),
      ]);
    return {
      content: [{ type: 'text', text: `Found ${conversations.length} conversations.` }],
      structuredContent: {
        conversations,
        thinkingLanguage,
        globalRules,
        roleplayOverride,
        pureMode,
      },
    };
  },
);

server.registerTool(
  'get_conversation_details',
  {
    title: 'Get conversation thinking details',
    description: 'Load thinking steps, tool calls, and injected system prompts for a conversation.',
    inputSchema: {
      conversationId: z.string(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ conversationId }) => {
    const details = await loadConversationDetails(conversationId, {
      brainDir: getDefaultBrainDir(),
      configDir: getDefaultConfigDir(),
      pluginRoot: PLUGIN_ROOT,
    });
    if (!details) {
      return {
        isError: true,
        content: [{ type: 'text', text: `Conversation ${conversationId} not found.` }],
      };
    }
    return {
      content: [{ type: 'text', text: `Loaded ${details.summary.thinkingCount} thinking steps.` }],
      structuredContent: { details },
    };
  },
);

server.registerTool(
  'set_thinking_language',
  {
    title: 'Set thinking language rule',
    description: 'Switch the plugin thinking language rule between Chinese (default) and English.',
    inputSchema: {
      language: z.enum(['zh', 'en']),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ language }) => {
    const result = await setThinkingLanguage(PLUGIN_ROOT, language);
    return {
      content: [{ type: 'text', text: `Updated thinking language rule to ${result.language}.` }],
      structuredContent: result,
    };
  },
);

server.registerTool(
  'list_global_rules',
  {
    title: 'List global rules',
    description: 'List active (.md) and inactive (.txt/.md.disabled) files in ~/.gemini/config/rules.',
    inputSchema: {},
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async () => {
    try {
      const rules = await listGlobalRules(getDefaultConfigDir());
      return {
        content: [{ type: 'text', text: `Found ${rules.length} global rule files.` }],
        structuredContent: { rules },
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

server.registerTool(
  'toggle_global_rule',
  {
    title: 'Toggle global rule',
    description: 'Enable (.md) or disable (.txt) a global rule file.',
    inputSchema: {
      fileName: z.string(),
      enabled: z.boolean(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ fileName, enabled }) => {
    try {
      const result = await toggleGlobalRule(getDefaultConfigDir(), fileName, enabled);
      return {
        content: [{ type: 'text', text: `Renamed rule to ${result.changedTo}.` }],
        structuredContent: result,
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

server.registerTool(
  'switch_exclusive_global_rule',
  {
    title: 'Switch exclusive global rule',
    description: 'Enable target global rule as .md and disable all other active .md rules as .txt.',
    inputSchema: {
      fileName: z.string(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ fileName }) => {
    try {
      const result = await switchExclusiveGlobalRule(getDefaultConfigDir(), fileName);
      return {
        content: [{ type: 'text', text: `Switched exclusive global rule to ${result.activeFileName}.` }],
        structuredContent: result,
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

server.registerTool(
  'save_global_rule',
  {
    title: 'Save or create global rule',
    description: 'Write or create a global rule file in ~/.gemini/config/rules.',
    inputSchema: {
      fileName: z.string(),
      content: z.string(),
      sanitize: z.boolean().optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ fileName, content, sanitize }) => {
    try {
      const result = await saveGlobalRule(getDefaultConfigDir(), fileName, content, Boolean(sanitize));
      return {
        content: [{ type: 'text', text: `Saved ${result.savedFileName}.` }],
        structuredContent: result,
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

server.registerTool(
  'set_roleplay_override',
  {
    title: 'Set PreInvocation roleplay override',
    description: 'Enable/disable main-chat PreInvocation persona lock and select target rule file.',
    inputSchema: {
      enabled: z.boolean().optional(),
      ruleFileName: z.string().optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async (patch) => {
    try {
      const state = await setRoleplayOverrideState(PLUGIN_ROOT, patch);
      return {
        content: [
          {
            type: 'text',
            text: `Roleplay override ${state.enabled ? 'enabled' : 'disabled'} (${state.ruleFileName || 'none'}).`,
          },
        ],
        structuredContent: { roleplayOverride: state },
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

server.registerTool(
  'get_pure_mode_state',
  {
    title: 'Get Pure Mode state',
    description: 'Return Pure Mode config, topics list, active topic messages, and system prompt preview.',
    inputSchema: {
      topicId: z.string().optional(),
      includeArchived: z.boolean().optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ topicId, includeArchived }) => {
    try {
      const pureMode = await buildPureModeSnapshot(getDefaultConfigDir(), {
        topicId,
        includeArchived,
      });
      return {
        content: [{ type: 'text', text: `Loaded ${pureMode.topics.length} Pure Mode topics.` }],
        structuredContent: { pureMode },
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

server.registerTool(
  'create_pure_topic',
  {
    title: 'Create Pure Mode topic',
    description: 'Create a new persistent Pure Mode topic.',
    inputSchema: {
      title: z.string().optional(),
      ruleFileName: z.string().optional(),
      includeArchived: z.boolean().optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ title, ruleFileName, includeArchived }) => {
    try {
      const { topic } = await createPureTopic(PLUGIN_ROOT, { title, ruleFileName });
      const pureMode = await buildPureModeSnapshot(getDefaultConfigDir(), {
        topicId: topic.id,
        includeArchived,
      });
      return {
        content: [{ type: 'text', text: `Created topic ${topic.title}` }],
        structuredContent: { topic, pureMode },
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

server.registerTool(
  'select_pure_topic',
  {
    title: 'Select Pure Mode topic',
    description: 'Load messages and prompt preview for a specific Pure Mode topic.',
    inputSchema: {
      topicId: z.string(),
      clearUnread: z.boolean().optional(),
      includeArchived: z.boolean().optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ topicId, clearUnread, includeArchived }) => {
    try {
      if (clearUnread) {
        await updatePureTopic(PLUGIN_ROOT, topicId, { unread: false }, includeArchived);
      }
      const configDir = getDefaultConfigDir();
      const [config, topics, messages] = await Promise.all([
        getPureModeConfig(PLUGIN_ROOT),
        listPureTopics(PLUGIN_ROOT, Boolean(includeArchived)),
        getTopicMessages(PLUGIN_ROOT, topicId),
      ]);
      const topic = topics.find((t) => t.id === topicId) ?? null;
      const systemPromptPreview = await buildFullPureSystemPrompt(
        configDir,
        config,
        topic?.ruleFileName,
      );
      return {
        content: [{ type: 'text', text: `Loaded topic ${topicId} (${messages.length} msgs).` }],
        structuredContent: {
          topic,
          topics,
          messages,
          systemPromptPreview,
        },
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

server.registerTool(
  'update_pure_topic',
  {
    title: 'Update Pure Mode topic',
    description: 'Rename, pin/unpin, mark read/unread, archive/unarchive, or change persona on a Pure Mode topic.',
    inputSchema: {
      topicId: z.string(),
      title: z.string().optional(),
      pinned: z.boolean().optional(),
      unread: z.boolean().optional(),
      archived: z.boolean().optional(),
      ruleFileName: z.string().optional(),
      includeArchived: z.boolean().optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ topicId, title, pinned, unread, archived, ruleFileName, includeArchived }) => {
    try {
      const res = await updatePureTopic(
        PLUGIN_ROOT,
        topicId,
        { title, pinned, unread, archived, ruleFileName },
        Boolean(includeArchived),
      );
      const configDir = getDefaultConfigDir();
      const config = await getPureModeConfig(PLUGIN_ROOT);
      const systemPromptPreview = await buildFullPureSystemPrompt(
        configDir,
        config,
        res.topic.ruleFileName,
      );
      return {
        content: [{ type: 'text', text: `Updated topic ${res.topic.title}` }],
        structuredContent: {
          ...res,
          systemPromptPreview,
        },
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

server.registerTool(
  'fork_pure_topic',
  {
    title: 'Fork Pure Mode topic',
    description: 'Clone a Pure Mode topic (optionally up to a specific message ID) into a new branch.',
    inputSchema: {
      topicId: z.string(),
      upToMessageId: z.string().optional(),
      includeArchived: z.boolean().optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ topicId, upToMessageId, includeArchived }) => {
    try {
      const res = await forkPureTopic(
        PLUGIN_ROOT,
        topicId,
        upToMessageId,
        Boolean(includeArchived),
      );
      return {
        content: [{ type: 'text', text: `Forked topic ${res.topic.title}` }],
        structuredContent: res,
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

server.registerTool(
  'rollback_pure_topic',
  {
    title: 'Rollback Pure Mode topic',
    description:
      'Remove a message (along with its paired user prompt when rolling back an assistant reply) and all subsequent messages, returning the removed user text for re-editing.',
    inputSchema: {
      topicId: z.string(),
      messageId: z.string(),
      includeArchived: z.boolean().optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ topicId, messageId, includeArchived }) => {
    try {
      const res = await rollbackPureTopic(
        PLUGIN_ROOT,
        topicId,
        messageId,
        Boolean(includeArchived),
      );
      return {
        content: [{ type: 'text', text: `Rolled back topic ${res.topic.title}` }],
        structuredContent: res,
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

server.registerTool(
  'delete_pure_topic',
  {
    title: 'Delete Pure Mode topic',
    description: 'Permanently delete a Pure Mode topic and its stored messages.',
    inputSchema: {
      topicId: z.string(),
      includeArchived: z.boolean().optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ topicId, includeArchived }) => {
    try {
      const res = await deletePureTopic(PLUGIN_ROOT, topicId, Boolean(includeArchived));
      return {
        content: [{ type: 'text', text: `Deleted topic ${topicId}` }],
        structuredContent: res,
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

server.registerTool(
  'export_pure_topic',
  {
    title: 'Export Pure Mode topic',
    description: 'Export a Pure Mode topic as Markdown or plain text.',
    inputSchema: {
      topicId: z.string(),
      format: z.enum(['markdown', 'text']).default('markdown'),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ topicId, format }) => {
    try {
      const exported = await exportPureTopic(PLUGIN_ROOT, topicId, format);
      return {
        content: [{ type: 'text', text: `Exported topic (${exported.length} chars).` }],
        structuredContent: { exported },
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

server.registerTool(
  'save_pure_mode_config',
  {
    title: 'Save Pure Mode config',
    description: 'Save Pure Mode provider, model, API key, proxy, and default persona selection.',
    inputSchema: {
      provider: z.enum(['ollama', 'openai_compat', 'gemini']).optional(),
      ruleFileName: z.string().optional(),
      customSystemPrompt: z.string().optional(),
      includeEnabledMdRules: z.boolean().optional(),
      strictRoleLock: z.boolean().optional(),
      proxyUrl: z.string().optional(),
      ollamaUrl: z.string().optional(),
      ollamaModel: z.string().optional(),
      openaiBaseUrl: z.string().optional(),
      openaiModel: z.string().optional(),
      openaiApiKey: z.string().optional(),
      geminiModel: z.string().optional(),
      geminiApiKey: z.string().optional(),
      temperature: z.number().min(0).max(2).optional(),
      thinkingEffort: z.enum(['auto', 'off', 'low', 'medium', 'high']).optional(),
      thinkingBudget: z.number().int().min(0).max(65536).nullable().optional(),
      activeTopicId: z.string().optional(),
      includeArchived: z.boolean().optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ activeTopicId, includeArchived, ...patch }) => {
    try {
      await savePureModeConfig(PLUGIN_ROOT, patch);
      const pureMode = await buildPureModeSnapshot(getDefaultConfigDir(), {
        topicId: activeTopicId,
        includeArchived,
      });
      return {
        content: [{ type: 'text', text: 'Saved Pure Mode configuration.' }],
        structuredContent: { pureMode },
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

server.registerTool(
  'list_pure_models',
  {
    title: 'List available models for Pure Mode provider',
    description: 'Query available models from the configured Ollama, OpenAI-compatible, or Gemini endpoint.',
    inputSchema: {},
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async () => {
    try {
      const models = await listPureProviderModels(PLUGIN_ROOT);
      return {
        content: [{ type: 'text', text: `Found ${models.length} models.` }],
        structuredContent: { models },
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

server.registerTool(
  'send_pure_chat_message',
  {
    title: 'Send message in Pure Mode',
    description: 'Send a user message directly to the configured Pure Mode provider under the selected topic.',
    inputSchema: {
      topicId: z.string().optional(),
      text: z.string(),
      includeArchived: z.boolean().optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ topicId, text, includeArchived }) => {
    try {
      const res = await sendPureChatMessage({
        topicId,
        text,
        configDir: getDefaultConfigDir(),
        pluginRoot: PLUGIN_ROOT,
        includeArchived,
      });
      return {
        content: [{ type: 'text', text: `Pure Mode messages: ${res.messages.length}` }],
        structuredContent: res,
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

server.registerTool(
  'clear_pure_chat',
  {
    title: 'Clear Pure Mode topic messages',
    description: 'Clear messages inside a Pure Mode topic.',
    inputSchema: {
      topicId: z.string().optional(),
    },
    _meta: {
      ui: { visibility: ['app'] },
    },
  },
  async ({ topicId }) => {
    try {
      const messages = await clearPureChatHistory(PLUGIN_ROOT, topicId);
      return {
        content: [{ type: 'text', text: 'Cleared Pure Mode topic messages.' }],
        structuredContent: { messages },
      };
    } catch (err) {
      return errorResult(err);
    }
  },
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('thinking-viewer MCP server fatal error:', err);
  process.exit(1);
});
