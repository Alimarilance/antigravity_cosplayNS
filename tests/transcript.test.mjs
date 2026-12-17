import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  getThinkingLanguage,
  listConversations,
  loadConversationDetails,
  parseUserInputContent,
  setThinkingLanguage,
} from '../src/transcript.ts';

async function createFixtureEnv() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'thinking-viewer-test-'));
  const brainDir = path.join(root, 'brain');
  const configDir = path.join(root, 'config');
  const pluginRoot = path.join(configDir, 'plugins', 'thinking-viewer');

  await fs.mkdir(brainDir, { recursive: true });
  await fs.mkdir(path.join(configDir, 'rules'), { recursive: true });
  await fs.mkdir(path.join(pluginRoot, 'rules'), { recursive: true });

  await fs.writeFile(
    path.join(configDir, 'rules', 'custom.md'),
    '# Global Rule\nAlways be accurate.\n',
    'utf8',
  );

  return { root, brainDir, configDir, pluginRoot };
}

test('parseUserInputContent separates USER_REQUEST and host-injected XML tags', () => {
  const raw = `<USER_REQUEST>
/plan 帮我写插件
</USER_REQUEST>
<ADDITIONAL_METADATA>
The current local time is: 2026-12-17T09:47:46+08:00.
</ADDITIONAL_METADATA>
<PLAN>Follow planning mode.</PLAN>`;

  const parsed = parseUserInputContent(raw);
  assert.equal(parsed.userRequest, '/plan 帮我写插件');
  assert.equal(parsed.injectedTags.length, 2);
  assert.deepEqual(
    parsed.injectedTags.map((t) => t.tag),
    ['ADDITIONAL_METADATA', 'PLAN'],
  );
  assert.equal(parsed.injectedTags[1].content, 'Follow planning mode.');
});

test('loadConversationDetails filters strictly to steps with thinking and extracts tool calls, skills, and rules', async () => {
  const { root, brainDir, configDir, pluginRoot } = await createFixtureEnv();
  try {
    await setThinkingLanguage(pluginRoot, 'zh');

    const convId = 'conv-1111';
    const logsDir = path.join(brainDir, convId, '.system_generated', 'logs');
    await fs.mkdir(logsDir, { recursive: true });

    const lines = [
      JSON.stringify({
        step_index: 0,
        type: 'USER_INPUT',
        created_at: '2026-12-17T01:35:53Z',
        content:
          '<USER_REQUEST>\n分析插件结构\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\nTime: now\n</ADDITIONAL_METADATA>',
      }),
      // Empty thinking -> must be excluded
      JSON.stringify({
        step_index: 1,
        type: 'PLANNER_RESPONSE',
        created_at: '2026-12-17T01:35:54Z',
        model: 'gemini-4-hydrogen-high',
        content: '正在查看…',
      }),
      // Genuine thinking + tool_calls -> must be included
      JSON.stringify({
        step_index: 2,
        type: 'PLANNER_RESPONSE',
        created_at: '2026-12-17T01:35:55Z',
        model: 'gemini-4-hydrogen-high',
        thinking: '先读取 plugin 技能说明以确认目录规范。',
        input_tokens: 1200,
        output_tokens: 180,
        cache_read_tokens: 500,
        tool_calls: [
          {
            name: 'read_file',
            args: { Path: 'C:\\Users\\test\\.gemini\\antigravity\\builtin\\skills\\plugin\\SKILL.md' },
          },
        ],
      }),
      // GENERIC output -> must be excluded
      JSON.stringify({
        step_index: 3,
        type: 'GENERIC',
        created_at: '2026-12-17T01:35:56Z',
        content: 'huge file content...',
      }),
      // Malformed trailing line -> must be ignored safely
      '{broken json',
    ];

    await fs.writeFile(path.join(logsDir, 'transcript_full.jsonl'), lines.join('\n'), 'utf8');

    const list = await listConversations(brainDir);
    assert.equal(list.length, 1);
    assert.equal(list[0].id, convId);
    assert.equal(list[0].title, '分析插件结构');
    assert.equal(list[0].thinkingCount, 1);
    assert.equal(list[0].toolCallCount, 1);
    assert.equal(list[0].sourceFile, 'transcript_full.jsonl');

    const details = await loadConversationDetails(convId, { brainDir, configDir, pluginRoot });
    assert.ok(details);
    assert.equal(details.turns.length, 1);
    assert.equal(details.turns[0].thinkingSteps.length, 1);
    assert.equal(details.turns[0].thinkingSteps[0].stepIndex, 2);
    assert.equal(
      details.turns[0].thinkingSteps[0].thinking,
      '先读取 plugin 技能说明以确认目录规范。',
    );
    assert.equal(details.turns[0].thinkingSteps[0].toolCalls[0].name, 'read_file');
    assert.equal(details.loadedSkills.length, 1);
    assert.equal(details.loadedSkills[0].name, 'plugin');
    assert.equal(details.thinkingLanguage, 'zh');
    assert.ok(details.activeRules.some((r) => r.scope === 'global' && r.label.includes('custom.md')));
    assert.ok(details.activeRules.some((r) => r.scope === 'plugin' && r.label.includes('AGENTS.md')));
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('setThinkingLanguage switches between zh and en and falls back to transcript.jsonl', async () => {
  const { root, brainDir, configDir, pluginRoot } = await createFixtureEnv();
  try {
    await setThinkingLanguage(pluginRoot, 'en');
    assert.equal(await getThinkingLanguage(pluginRoot), 'en');

    await setThinkingLanguage(pluginRoot, 'zh');
    assert.equal(await getThinkingLanguage(pluginRoot), 'zh');

    const convId = 'conv-compact';
    const logsDir = path.join(brainDir, convId, '.system_generated', 'logs');
    await fs.mkdir(logsDir, { recursive: true });
    await fs.writeFile(
      path.join(logsDir, 'transcript.jsonl'),
      JSON.stringify({
        step_index: 0,
        type: 'USER_INPUT',
        content: '<USER_REQUEST>\nhello\n</USER_REQUEST>',
      }) +
        '\n' +
        JSON.stringify({
          step_index: 1,
          type: 'PLANNER_RESPONSE',
          thinking: 'Thinking in English.',
        }),
      'utf8',
    );

    const details = await loadConversationDetails(convId, { brainDir, configDir, pluginRoot });
    assert.ok(details);
    assert.equal(details.summary.sourceFile, 'transcript.jsonl');
    assert.equal(details.summary.thinkingCount, 1);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
