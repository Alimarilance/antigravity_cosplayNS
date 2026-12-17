import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_DIR = path.resolve(__dirname, '..');

test('MCP server & built hook.mjs stdio smoke test', async () => {
  const tmpRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'tv-smoke-'));
  const brainDir = path.join(tmpRoot, 'brain');
  const configDir = path.join(tmpRoot, 'config');
  const pluginRoot = path.join(tmpRoot, 'plugin-copy');
  const cacheDir = path.join(tmpRoot, 'cache');

  const convLogs = path.join(brainDir, 'smoke-conv-1', '.system_generated', 'logs');
  await fs.mkdir(convLogs, { recursive: true });
  await fs.mkdir(path.join(configDir, 'rules'), { recursive: true });
  await fs.mkdir(path.join(pluginRoot, 'rules'), { recursive: true });

  await fs.writeFile(
    path.join(configDir, 'rules', 'base.md'),
    '# Base Rule\nTest rule content.',
    'utf8',
  );
  await fs.writeFile(
    path.join(configDir, 'rules', 'another_one.txt'),
    '<system>\n&#x20;\\*\\*Alt Rule\\*\\*',
    'utf8',
  );
  await fs.writeFile(
    path.join(convLogs, 'transcript_full.jsonl'),
    [
      JSON.stringify({
        step_index: 0,
        type: 'USER_INPUT',
        created_at: '2026-12-17T02:00:00Z',
        content:
          '<USER_REQUEST>\n测试思考链插件\n</USER_REQUEST><ADDITIONAL_METADATA>\nTime: 10:00\n</ADDITIONAL_METADATA>',
      }),
      JSON.stringify({
        step_index: 1,
        type: 'PLANNER_RESPONSE',
        created_at: '2026-12-17T02:00:01Z',
        model: 'gemini-4-hydrogen-high',
        thinking: '正在验证 MCP 工具调用与思考链解析。',
        tool_calls: [{ name: 'read_file', args: { Path: 'a.txt' } }],
      }),
    ].join('\n'),
    'utf8',
  );

  const transport = new StdioClientTransport({
    command: 'node',
    args: [path.join(PLUGIN_DIR, 'dist', 'server.mjs')],
    env: {
      ...process.env,
      ANTIGRAVITY_BRAIN_DIR: brainDir,
      ANTIGRAVITY_CONFIG_DIR: configDir,
      THINKING_VIEWER_PLUGIN_ROOT: pluginRoot,
      THINKING_VIEWER_CACHE_DIR: cacheDir,
    },
  });

  const client = new Client({ name: 'smoke-test-client', version: '1.2.0' });
  try {
    await client.connect(transport);

    const toolsRes = await client.listTools();
    const toolNames = toolsRes.tools.map((t) => t.name);
    assert.ok(toolNames.includes('open_thinking_viewer'));
    assert.ok(toolNames.includes('set_roleplay_override'));
    assert.ok(toolNames.includes('get_pure_mode_state'));
    assert.ok(toolNames.includes('create_pure_topic'));
    assert.ok(toolNames.includes('select_pure_topic'));
    assert.ok(toolNames.includes('update_pure_topic'));
    assert.ok(toolNames.includes('fork_pure_topic'));
    assert.ok(toolNames.includes('delete_pure_topic'));
    assert.ok(toolNames.includes('export_pure_topic'));
    assert.ok(toolNames.includes('save_pure_mode_config'));
    assert.ok(toolNames.includes('send_pure_chat_message'));
    assert.ok(toolNames.includes('clear_pure_chat'));
    assert.ok(!toolNames.includes('translate_thinking_steps'));
    assert.ok(!toolNames.includes('save_translator_settings'));

    const resData = await client.readResource({ uri: 'ui://thinking-viewer/app.html' });
    assert.equal(resData.contents[0].mimeType, 'text/html;profile=mcp-app');
    assert.ok(resData.contents[0].text.includes('纯净模式'));
    assert.ok(resData.contents[0].text.includes('分屏对照'));
    assert.ok(!resData.contents[0].text.includes('译为中文'));

    const createdTopic = await client.callTool({
      name: 'create_pure_topic',
      arguments: { title: '烟雾测试话题', ruleFileName: 'another_one.txt' },
    });
    const topicId = createdTopic.structuredContent.topic.id;
    assert.equal(createdTopic.structuredContent.pureMode.topics.length, 1);

    const updatedTopic = await client.callTool({
      name: 'update_pure_topic',
      arguments: { topicId, pinned: true, unread: true },
    });
    assert.equal(updatedTopic.structuredContent.topic.pinned, true);

    const forkedTopic = await client.callTool({
      name: 'fork_pure_topic',
      arguments: { topicId },
    });
    assert.equal(forkedTopic.structuredContent.topic.title, '烟雾测试话题 (Fork)');

    const callRes = await client.callTool({ name: 'open_thinking_viewer', arguments: {} });
    assert.equal(callRes.structuredContent.selectedConversationId, 'smoke-conv-1');
    assert.equal(callRes.structuredContent.globalRules.length, 2);
    assert.equal(callRes.structuredContent.roleplayOverride.enabled, false);

    // Enable PreInvocation roleplay override pointing at another_one.txt
    await client.callTool({
      name: 'set_roleplay_override',
      arguments: { enabled: true, ruleFileName: 'another_one.txt' },
    });

    // Save Pure Mode config and verify system prompt preview has zero Antigravity prompt
    const pureRes = await client.callTool({
      name: 'save_pure_mode_config',
      arguments: { ruleFileName: 'another_one.txt', provider: 'ollama' },
    });
    assert.ok(pureRes.structuredContent.pureMode.systemPromptPreview.includes('**Alt Rule**'));
    assert.ok(!pureRes.structuredContent.pureMode.systemPromptPreview.includes('Antigravity'));
  } finally {
    await client.close();
  }

  // Test dist/hook.mjs over real stdin/stdout using spawnSync
  const hookRun = spawnSync('node', [path.join(PLUGIN_DIR, 'dist', 'hook.mjs')], {
    input: JSON.stringify({ invocationNum: 0 }),
    encoding: 'utf8',
    env: {
      ...process.env,
      ANTIGRAVITY_CONFIG_DIR: configDir,
      THINKING_VIEWER_PLUGIN_ROOT: pluginRoot,
      THINKING_VIEWER_CACHE_DIR: cacheDir,
    },
  });
  assert.equal(hookRun.status, 0);
  const hookJson = JSON.parse(hookRun.stdout);
  assert.equal(hookJson.injectSteps.length, 1);
  assert.ok(hookJson.injectSteps[0].systemMessage.systemMessage.includes('**Alt Rule**'));

  await fs.rm(tmpRoot, { recursive: true, force: true });
});
