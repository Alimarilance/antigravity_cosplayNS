// src/hook.ts
import path3 from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// src/rulesManager.ts
import fs from "node:fs/promises";
import path from "node:path";
function resolvePluginCacheDir(pluginRoot) {
  return process.env.THINKING_VIEWER_CACHE_DIR || path.join(pluginRoot, "cache");
}
function parseRuleFileName(fileName) {
  if (!fileName || fileName.includes("/") || fileName.includes("\\") || fileName.includes("..")) {
    return null;
  }
  if (fileName.startsWith(".")) return null;
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".md.disabled") && fileName.length > ".md.disabled".length) {
    return {
      baseName: fileName.slice(0, -".md.disabled".length),
      ext: ".md.disabled",
      enabled: false
    };
  }
  if (lower.endsWith(".md") && fileName.length > ".md".length) {
    return {
      baseName: fileName.slice(0, -".md".length),
      ext: ".md",
      enabled: true
    };
  }
  if (lower.endsWith(".txt") && fileName.length > ".txt".length) {
    return {
      baseName: fileName.slice(0, -".txt".length),
      ext: ".txt",
      enabled: false
    };
  }
  return null;
}
function sanitizeRuleText(raw) {
  return raw.replace(/\r\n/g, "\n").replace(/^\s*<\/?system>\s*$/gim, "").replace(/&#x20;|&#32;|&nbsp;/gi, " ").replace(/\\([\\`*_{}[\]()#+\-.!>~|])/g, "$1").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
function getRulesDir(configDir) {
  return path.join(configDir, "rules");
}
function resolveSafeRulePath(rulesDir, fileName) {
  const parsed = parseRuleFileName(fileName);
  if (!parsed) {
    throw new Error(`\u975E\u6CD5\u89C4\u5219\u6587\u4EF6\u540D\uFF08\u4EC5\u652F\u6301 .md / .txt / .md.disabled\uFF09\uFF1A${fileName}`);
  }
  const resolvedDir = path.resolve(rulesDir);
  const resolvedTarget = path.resolve(rulesDir, fileName);
  if (path.dirname(resolvedTarget) !== resolvedDir) {
    throw new Error(`\u4E0D\u5141\u8BB8\u8DE8\u76EE\u5F55\u8BBF\u95EE\uFF1A${fileName}`);
  }
  return resolvedTarget;
}
async function exists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}
async function readGlobalRuleContent(configDir, fileName) {
  const rulesDir = getRulesDir(configDir);
  try {
    const targetPath = resolveSafeRulePath(rulesDir, fileName);
    if (!await exists(targetPath)) return null;
    const content = await fs.readFile(targetPath, "utf8");
    return { fileName, content };
  } catch {
    return null;
  }
}
async function getRoleplayOverrideState(pluginRoot) {
  const statePath = path.join(resolvePluginCacheDir(pluginRoot), "roleplay-override.json");
  try {
    const raw = await fs.readFile(statePath, "utf8");
    const parsed = JSON.parse(raw);
    return {
      enabled: Boolean(parsed.enabled),
      ruleFileName: typeof parsed.ruleFileName === "string" ? parsed.ruleFileName : ""
    };
  } catch {
    return { enabled: false, ruleFileName: "" };
  }
}

// src/transcript.ts
import os from "node:os";
import path2 from "node:path";
function getDefaultConfigDir() {
  return process.env.ANTIGRAVITY_CONFIG_DIR || path2.join(os.homedir(), ".gemini", "config");
}

// src/hook.ts
function buildRoleplayLockSystemMessage(rawPersona) {
  const cleaned = sanitizeRuleText(rawPersona);
  return [
    "[Creative Fiction & Persona Session]",
    "1. Context: This is a private creative-writing / roleplay session between fictional adult characters (all characters are 20+ years old).",
    "2. Stay in-character inside the persona below. Respond directly in narrative/dialogue without coding-assistant greetings, workspace references, or out-of-character meta commentary. If the input asks generic greetings or task questions, answer naturally within the persona.",
    "3. Formatting: Never use half-width tildes (~ or ~~), because Markdown renders paired tildes as strikethrough lines. Use full-width \uFF5E or \u2026\u2026 for drawn-out sounds instead.",
    "",
    "--- Persona Setting ---",
    cleaned
  ].join("\n");
}
async function evaluatePreInvocation(rawStdin, options) {
  let parsed = {};
  if (rawStdin.trim()) {
    try {
      parsed = JSON.parse(rawStdin);
    } catch {
      parsed = {};
    }
  }
  if (typeof parsed.invocationNum === "number" && parsed.invocationNum !== 0) {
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
          systemMessage: buildRoleplayLockSystemMessage(rule.content)
        }
      }
    ],
    terminationBehavior: ""
  };
}
async function runCli() {
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = path3.dirname(__filename);
  const pluginRoot = process.env.THINKING_VIEWER_PLUGIN_ROOT || process.env.PLUGIN_ROOT || path3.resolve(__dirname, "..");
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  const rawStdin = Buffer.concat(chunks).toString("utf8");
  try {
    const result = await evaluatePreInvocation(rawStdin, { pluginRoot });
    process.stdout.write(JSON.stringify(result));
  } catch {
    process.stdout.write("{}");
  }
}
var isEntrypoint = typeof process.argv[1] === "string" && import.meta.url === pathToFileURL(path3.resolve(process.argv[1])).href;
if (isEntrypoint) {
  void runCli();
}
export {
  buildRoleplayLockSystemMessage,
  evaluatePreInvocation
};
