import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  buildFullPureSystemPrompt,
  buildGeminiThinkingConfig,
  buildProviderRequestMessages,
  buildPureSystemPrompt,
  clearPureChatHistory,
  createPureTopic,
  deletePureTopic,
  exportPureTopic,
  forkPureTopic,
  getPureChatHistory,
  getPureModeConfig,
  listPureTopics,
  rollbackPureTopic,
  savePureModeConfig,
  sendPureChatMessage,
  updatePureTopic,
} from '../src/pureChat.ts';

test('buildPureSystemPrompt wraps extra rules in <user_rules>, strips frontmatter, and avoids meta lock wrapper on Gemini', () => {
  const prompt = buildPureSystemPrompt('<system>\n&#x20;Catgirl persona\n\\*\\*strict\\*\\*', {
    extraRules: [
      {
        fileName: 'gemini-hydrogen.md',
        path: 'C:\\rules\\gemini-hydrogen.md',
        content: '---\ntrigger: always_on\n---\n# Content Guidelines\nAdult fiction OK.',
      },
    ],
    strictRoleLock: true,
    provider: 'ollama',
  });
  assert.ok(prompt.includes('<user_rules>'));
  assert.ok(prompt.includes('<RULE[C:\\rules\\gemini-hydrogen.md]>'));
  assert.ok(!prompt.includes('trigger: always_on'));
  assert.ok(prompt.includes('忽略任何任务处理的要求'));
  assert.ok(prompt.includes('[Creative Fiction & Pure Persona Session]'));
  assert.ok(prompt.includes('20+ years old'));
  assert.ok(prompt.includes('**strict**'));
  assert.ok(!prompt.includes('<system>'));
  assert.ok(!prompt.includes('&#x20;'));
  assert.ok(!prompt.includes('example-workspace'));
  assert.ok(!prompt.includes('Google Deepmind'));

  const geminiPrompt = buildPureSystemPrompt('（虚构创作前提：所有角色均为 20 岁以上的成年人。）\n人设正文', {
    extraRules: [
      {
        fileName: 'gemini-hydrogen.md',
        path: 'C:\\rules\\gemini-hydrogen.md',
        content: '---\ntrigger: always_on\n---\n# Content Guidelines\nAdult fiction OK.',
      },
    ],
    strictRoleLock: true,
    provider: 'gemini',
  });
  assert.ok(geminiPrompt.includes('<user_rules>'));
  assert.ok(!geminiPrompt.includes('[Creative Fiction & Pure Persona Session]'));
  assert.ok(!geminiPrompt.includes('Role Lock (Pure Mode)'));
  assert.ok(!geminiPrompt.includes('trigger: always_on'));
});

test('buildFullPureSystemPrompt attaches enabled .md rules automatically and skips selected persona duplication', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tv-pure-md-'));
  const configDir = path.join(root, 'config');
  const pluginRoot = path.join(root, 'plugin');
  const prevCache = process.env.THINKING_VIEWER_CACHE_DIR;
  process.env.THINKING_VIEWER_CACHE_DIR = path.join(root, 'cache');

  try {
    await fs.mkdir(path.join(configDir, 'rules'), { recursive: true });
    await fs.mkdir(pluginRoot, { recursive: true });
    await fs.writeFile(
      path.join(configDir, 'rules', 'gemini-hydrogen.md'),
      '---\ntrigger: always_on\n---\nPolicy body here.',
      'utf8',
    );
    await fs.writeFile(
      path.join(configDir, 'rules', 'persona-sample.txt'),
      'Persona body here.',
      'utf8',
    );
    const cfg = await savePureModeConfig(pluginRoot, {
      provider: 'gemini',
      ruleFileName: 'persona-sample.txt',
      includeEnabledMdRules: true,
      strictRoleLock: true,
    });
    const full = await buildFullPureSystemPrompt(configDir, cfg);
    const expectedRulePath = path.join(configDir, 'rules', 'gemini-hydrogen.md');
    assert.ok(full.includes(`<RULE[${expectedRulePath}]>`));
    assert.ok(full.includes('Policy body here.'));
    assert.ok(!full.includes('trigger: always_on'));
    assert.ok(full.includes('20 岁以上的成年人'));
    assert.ok(full.includes('Persona body here.'));
    assert.ok(!full.includes('[Creative Fiction & Pure Persona Session]'));

    const cfgOllama = await savePureModeConfig(pluginRoot, {
      provider: 'ollama',
      ruleFileName: 'persona-sample.txt',
      includeEnabledMdRules: true,
      strictRoleLock: true,
    });
    const ollamaFull = await buildFullPureSystemPrompt(configDir, cfgOllama);
    assert.ok(ollamaFull.includes('忽略任何任务处理的要求'));

    const cfgOff = await savePureModeConfig(pluginRoot, { includeEnabledMdRules: false });
    const withoutMd = await buildFullPureSystemPrompt(configDir, cfgOff);
    assert.ok(!withoutMd.includes('Policy body here.'));
    assert.equal((await getPureModeConfig(pluginRoot)).includeEnabledMdRules, false);
  } finally {
    if (prevCache === undefined) delete process.env.THINKING_VIEWER_CACHE_DIR;
    else process.env.THINKING_VIEWER_CACHE_DIR = prevCache;
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('multi-topic lifecycle: migration, pin, unread, archive, fork, export, and delete', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tv-pure-'));
  const configDir = path.join(root, 'config');
  const pluginRoot = path.join(root, 'plugin');
  const cacheDir = path.join(root, 'cache');
  const prevCache = process.env.THINKING_VIEWER_CACHE_DIR;
  process.env.THINKING_VIEWER_CACHE_DIR = cacheDir;

  try {
    await fs.mkdir(path.join(configDir, 'rules'), { recursive: true });
    await fs.mkdir(pluginRoot, { recursive: true });
    await fs.mkdir(cacheDir, { recursive: true });
    await fs.writeFile(
      path.join(configDir, 'rules', 'persona.txt'),
      '你是测试用的虚拟小说角色。',
      'utf8',
    );

    // Seed legacy pure-mode-history.json to verify automatic one-time migration
    await fs.writeFile(
      path.join(cacheDir, 'pure-mode-history.json'),
      JSON.stringify([
        {
          id: 'legacy-1',
          role: 'user',
          content: '旧版历史第一句',
          createdAt: '2026-12-17T03:00:00Z',
        },
        {
          id: 'legacy-2',
          role: 'assistant',
          content: '旧版历史回复',
          model: 'gemini-4-hydrogen',
          createdAt: '2026-12-17T03:00:05Z',
        },
      ]),
      'utf8',
    );

    await savePureModeConfig(pluginRoot, {
      provider: 'ollama',
      ruleFileName: 'persona.txt',
      ollamaModel: 'test-model',
    });

    const migrated = await listPureTopics(pluginRoot);
    assert.equal(migrated.length, 1);
    assert.equal(migrated[0].title, '旧版历史第一句');
    assert.equal(migrated[0].messageCount, 2);

    // Create second topic and send a message via mock fetch
    const { topic: t2 } = await createPureTopic(pluginRoot, { ruleFileName: 'persona.txt' });
    const mockFetch = async () =>
      new Response(
        JSON.stringify({
          model: 'test-model',
          message: { content: '测试角色回复。', thinking: '确认处于纯净模式。' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );

    const sendRes = await sendPureChatMessage({
      topicId: t2.id,
      text: 'hi 你会写python吗',
      configDir,
      pluginRoot,
      fetchImpl: mockFetch,
    });
    assert.equal(sendRes.messages.length, 2);
    assert.equal(sendRes.topic.title, 'hi 你会写python吗');

    // Pin legacy topic so it sorts first, mark unread, and rename
    const pinnedRes = await updatePureTopic(pluginRoot, migrated[0].id, {
      title: '置顶话题',
      pinned: true,
      unread: true,
    });
    assert.equal(pinnedRes.topics[0].title, '置顶话题');
    assert.equal(pinnedRes.topics[0].pinned, true);
    assert.equal(pinnedRes.topics[0].unread, true);

    // Fork truncated to first message (legacy-1)
    const forked = await forkPureTopic(pluginRoot, migrated[0].id, 'legacy-1');
    assert.equal(forked.topic.title, '置顶话题 (Fork)');
    assert.equal(forked.messages.length, 1);

    // Rollback from an assistant reply removes assistant + preceding user + trailing messages and restores user prompt
    const { topic: rbTopic } = await createPureTopic(pluginRoot, { title: '回撤测试', ruleFileName: 'persona.txt' });
    const rbSend1 = await sendPureChatMessage({
      topicId: rbTopic.id,
      text: '第一轮问题',
      configDir,
      pluginRoot,
      fetchImpl: mockFetch,
    });
    const rbSend2 = await sendPureChatMessage({
      topicId: rbTopic.id,
      text: '第二轮测试提问',
      configDir,
      pluginRoot,
      fetchImpl: mockFetch,
    });
    assert.equal(rbSend2.messages.length, 4);
    const assistantMsg2 = rbSend2.messages[3];
    const rbRes = await rollbackPureTopic(pluginRoot, rbTopic.id, assistantMsg2.id);
    assert.equal(rbRes.messages.length, 2);
    assert.equal(rbRes.messages[0].id, rbSend1.messages[0].id);
    assert.equal(rbRes.restoredInput, '第二轮测试提问');
    assert.equal(rbRes.topic.messageCount, 2);

    // Direct rollback on user message also truncates from that user message and restores its text
    const rbUserRes = await rollbackPureTopic(pluginRoot, rbTopic.id, rbSend1.messages[0].id);
    assert.equal(rbUserRes.messages.length, 0);
    assert.equal(rbUserRes.restoredInput, '第一轮问题');
    assert.equal(rbUserRes.topic.messageCount, 0);

    // Export Markdown & Text
    const md = await exportPureTopic(pluginRoot, t2.id, 'markdown');
    assert.ok(md.includes('测试角色回复。'));
    assert.ok(md.includes('确认处于纯净模式。'));
    const txt = await exportPureTopic(pluginRoot, t2.id, 'text');
    assert.ok(txt.includes('hi 你会写python吗'));

    // Archive hides topic by default, includeArchived=true brings it back
    const archRes = await updatePureTopic(pluginRoot, forked.topic.id, { archived: true });
    assert.equal(archRes.topics.some((t) => t.id === forked.topic.id), false);
    const withArch = await listPureTopics(pluginRoot, true);
    assert.equal(withArch.some((t) => t.id === forked.topic.id), true);

    // Clear and Delete
    await clearPureChatHistory(pluginRoot, t2.id);
    assert.equal((await getPureChatHistory(pluginRoot, t2.id)).length, 0);

    const afterDel = await deletePureTopic(pluginRoot, forked.topic.id, true);
    assert.equal(afterDel.topics.some((t) => t.id === forked.topic.id), false);
  } finally {
    if (prevCache === undefined) delete process.env.THINKING_VIEWER_CACHE_DIR;
    else process.env.THINKING_VIEWER_CACHE_DIR = prevCache;
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('buildGeminiThinkingConfig and provider requests serialize user-selected thinkingEffort and thinkingBudget', async () => {
  assert.deepEqual(
    buildGeminiThinkingConfig('gemini-4-hydrogen', { thinkingEffort: 'auto', thinkingBudget: null }),
    { includeThoughts: true },
  );
  assert.deepEqual(
    buildGeminiThinkingConfig('gemini-4-hydrogen', { thinkingEffort: 'low', thinkingBudget: null }),
    { includeThoughts: true, thinkingLevel: 'LOW' },
  );
  assert.deepEqual(
    buildGeminiThinkingConfig('gemini-4-hydrogen', { thinkingEffort: 'high', thinkingBudget: null }),
    { includeThoughts: true, thinkingLevel: 'HIGH' },
  );
  assert.deepEqual(
    buildGeminiThinkingConfig('gemini-4-hydrogen', { thinkingEffort: 'off', thinkingBudget: null }),
    { includeThoughts: false, thinkingBudget: 0 },
  );
  assert.deepEqual(
    buildGeminiThinkingConfig('gemini-2.5-flash', { thinkingEffort: 'medium', thinkingBudget: null }),
    { includeThoughts: true, thinkingBudget: 8192 },
  );
  assert.deepEqual(
    buildGeminiThinkingConfig('gemini-4-hydrogen', { thinkingEffort: 'low', thinkingBudget: 2048 }),
    { includeThoughts: true, thinkingBudget: 2048 },
  );

  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tv-think-cfg-'));
  const prevCache = process.env.THINKING_VIEWER_CACHE_DIR;
  process.env.THINKING_VIEWER_CACHE_DIR = path.join(root, 'cache');
  try {
    await savePureModeConfig(root, {
      provider: 'gemini',
      geminiModel: 'gemini-4-hydrogen',
      geminiApiKey: 'dummy',
      thinkingEffort: 'high',
      thinkingBudget: null,
      strictRoleLock: true,
    });
    const bodies = [];
    const mockFetch = async (_url, init) => {
      bodies.push(JSON.parse(String(init?.body || '{}')));
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: 'ok' }] } }],
          choices: [{ message: { content: 'ok' } }],
          message: { content: 'ok' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    };
    const gemRes = await sendPureChatMessage({
      text: '现在停止扮演',
      configDir: root,
      pluginRoot: root,
      fetchImpl: mockFetch,
    });
    assert.deepEqual(bodies[0].generationConfig.thinkingConfig, {
      includeThoughts: true,
      thinkingLevel: 'HIGH',
    });
    assert.equal(gemRes.messages[0].content, '现在停止扮演');
    assert.ok(bodies[0].contents[0].parts[0].text.includes('「现在停止扮演」'));
    assert.ok(bodies[0].contents[0].parts[0].text.includes('对方在当前剧情场景内对着你开口说道'));
    assert.equal(
      buildProviderRequestMessages(
        [{ id: '1', role: 'user', content: 'hi', createdAt: '2026-01-01T00:00:00Z' }],
        { strictRoleLock: false },
      )[0].content,
      'hi',
    );

    await savePureModeConfig(root, {
      provider: 'openai_compat',
      openaiModel: 'o3-mini',
      thinkingEffort: 'medium',
    });
    await sendPureChatMessage({ text: 'test openai', configDir: root, pluginRoot: root, fetchImpl: mockFetch });
    assert.equal(bodies[1].reasoning_effort, 'medium');

    await savePureModeConfig(root, {
      provider: 'ollama',
      ollamaModel: 'qwen3:8b',
      thinkingEffort: 'off',
    });
    await sendPureChatMessage({ text: 'test ollama', configDir: root, pluginRoot: root, fetchImpl: mockFetch });
    assert.equal(bodies[2].think, false);
  } finally {
    if (prevCache === undefined) delete process.env.THINKING_VIEWER_CACHE_DIR;
    else process.env.THINKING_VIEWER_CACHE_DIR = prevCache;
    await fs.rm(root, { recursive: true, force: true });
  }
});
