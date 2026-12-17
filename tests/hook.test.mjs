import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { evaluatePreInvocation } from '../src/hook.ts';
import { setRoleplayOverrideState } from '../src/rulesManager.ts';

test('evaluatePreInvocation returns empty when disabled or invocationNum > 0, and injects cleaned persona on turn start', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tv-hook-'));
  const configDir = path.join(root, 'config');
  const pluginRoot = path.join(root, 'plugin');
  const prevCache = process.env.THINKING_VIEWER_CACHE_DIR;
  process.env.THINKING_VIEWER_CACHE_DIR = path.join(root, 'cache');

  try {
    await fs.mkdir(path.join(configDir, 'rules'), { recursive: true });
    await fs.mkdir(pluginRoot, { recursive: true });
    await fs.writeFile(
      path.join(configDir, 'rules', 'another_one.md'),
      '<system>\n&#x20;测试角色\n\\*\\*绝对服从\\*\\*\n\\---',
      'utf8',
    );

    // 1. Disabled -> {}
    const disabledRes = await evaluatePreInvocation(JSON.stringify({ invocationNum: 0 }), {
      pluginRoot,
      configDir,
    });
    assert.deepEqual(disabledRes, {});

    // 2. Enable override
    await setRoleplayOverrideState(pluginRoot, {
      enabled: true,
      ruleFileName: 'another_one.md',
    });

    // 3. invocationNum > 0 -> {} (only inject once per user turn)
    const followUpRes = await evaluatePreInvocation(JSON.stringify({ invocationNum: 1 }), {
      pluginRoot,
      configDir,
    });
    assert.deepEqual(followUpRes, {});

    // 4. invocationNum === 0 -> injects cleaned systemMessage
    const activeRes = await evaluatePreInvocation(JSON.stringify({ invocationNum: 0 }), {
      pluginRoot,
      configDir,
    });
    assert.equal(activeRes.injectSteps?.length, 1);
    const msg = activeRes.injectSteps[0].systemMessage.systemMessage;
    assert.ok(msg.includes('[Creative Fiction & Persona Session]'));
    assert.ok(msg.includes('20+ years old'));
    assert.ok(msg.includes('**绝对服从**'));
    assert.ok(!msg.includes('&#x20;'));
    assert.ok(!msg.includes('<system>'));
  } finally {
    if (prevCache === undefined) delete process.env.THINKING_VIEWER_CACHE_DIR;
    else process.env.THINKING_VIEWER_CACHE_DIR = prevCache;
    await fs.rm(root, { recursive: true, force: true });
  }
});
