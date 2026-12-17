import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  getRoleplayOverrideState,
  readGlobalRuleContent,
  sanitizeRuleText,
} from './rulesManager.ts';
import { getDefaultConfigDir } from './transcript.ts';

interface PreInvocationInput {
  invocationNum?: number;
  conversationId?: string;
}

export interface PreInvocationOutput {
  injectSteps?: Array<{
    systemMessage: {
      systemMessage: string;
    };
  }>;
  terminationBehavior?: string;
}

export function buildRoleplayLockSystemMessage(rawPersona: string): string {
  const cleaned = sanitizeRuleText(rawPersona);
  return [
    '[Creative Fiction & Persona Session]',
    '1. Context: This is a private creative-writing / roleplay session between fictional adult characters (all characters are 20+ years old).',
    '2. Stay in-character inside the persona below. Respond directly in narrative/dialogue without coding-assistant greetings, workspace references, or out-of-character meta commentary. If the input asks generic greetings or task questions, answer naturally within the persona.',
    '3. Formatting: Never use half-width tildes (~ or ~~), because Markdown renders paired tildes as strikethrough lines. Use full-width ～ or …… for drawn-out sounds instead.',
    '',
    '--- Persona Setting ---',
    cleaned,
  ].join('\n');
}

export async function evaluatePreInvocation(
  rawStdin: string,
  options: {
    pluginRoot: string;
    configDir?: string;
  },
): Promise<PreInvocationOutput> {
  let parsed: PreInvocationInput = {};
  if (rawStdin.trim()) {
    try {
      parsed = JSON.parse(rawStdin) as PreInvocationInput;
    } catch {
      parsed = {};
    }
  }

  // Only inject once at the beginning of each user turn (avoid repeating on tool-call loops)
  if (typeof parsed.invocationNum === 'number' && parsed.invocationNum !== 0) {
    return {};
  }

  const state = await getRoleplayOverrideState(options.pluginRoot);
  if (!state.enabled || !state.ruleFileName) {
    return {};
  }

  const configDir = options.configDir ?? getDefaultConfigDir();
  const rule = await readGlobalRuleContent(configDir, state.ruleFileName);
  if (!rule || !sanitizeRuleText(rule.content)) {
    return {};
  }

  return {
    injectSteps: [
      {
        systemMessage: {
          systemMessage: buildRoleplayLockSystemMessage(rule.content),
        },
      },
    ],
    terminationBehavior: '',
  };
}

async function runCli(): Promise<void> {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path.dirname(__filename);
  const pluginRoot =
    process.env.THINKING_VIEWER_PLUGIN_ROOT ||
    process.env.PLUGIN_ROOT ||
    path.resolve(__dirname, '..');

  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const rawStdin = Buffer.concat(chunks).toString('utf8');

  try {
    const result = await evaluatePreInvocation(rawStdin, { pluginRoot });
    process.stdout.write(JSON.stringify(result));
  } catch {
    process.stdout.write('{}');
  }
}

const isEntrypoint =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isEntrypoint) {
  void runCli();
}
