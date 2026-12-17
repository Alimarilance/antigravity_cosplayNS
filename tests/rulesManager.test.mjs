import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  listGlobalRules,
  sanitizeRuleText,
  saveGlobalRule,
  switchExclusiveGlobalRule,
  toggleGlobalRule,
} from '../src/rulesManager.ts';

async function setupRulesDir() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tv-rules-'));
  const rulesDir = path.join(root, 'rules');
  await fs.mkdir(rulesDir, { recursive: true });
  await fs.mkdir(path.join(rulesDir, 'tempmediaStorage'), { recursive: true });
  await fs.writeFile(path.join(rulesDir, 'gemini-hydrogen.md'), '# Rule A\nContent A', 'utf8');
  await fs.writeFile(path.join(rulesDir, 'another_one.txt'), '# Rule B\nContent B', 'utf8');
  return root;
}

test('listGlobalRules lists .md and .txt files while ignoring subdirectories', async () => {
  const configDir = await setupRulesDir();
  try {
    const rules = await listGlobalRules(configDir);
    assert.equal(rules.length, 2);
    assert.equal(rules[0].fileName, 'gemini-hydrogen.md');
    assert.equal(rules[0].enabled, true);
    assert.equal(rules[1].fileName, 'another_one.txt');
    assert.equal(rules[1].enabled, false);
  } finally {
    await fs.rm(configDir, { recursive: true, force: true });
  }
});

test('toggleGlobalRule and switchExclusiveGlobalRule rename safely and detect collisions', async () => {
  const configDir = await setupRulesDir();
  try {
    // Exclusive switch to another_one.txt -> another_one.md active, gemini-hydrogen.txt inactive
    const switched = await switchExclusiveGlobalRule(configDir, 'another_one.txt');
    assert.equal(switched.activeFileName, 'another_one.md');
    assert.deepEqual(
      switched.rules.map((r) => [r.fileName, r.enabled]),
      [
        ['another_one.md', true],
        ['gemini-hydrogen.txt', false],
      ],
    );

    // Enable gemini-hydrogen.txt alongside another_one.md
    const toggled = await toggleGlobalRule(configDir, 'gemini-hydrogen.txt', true);
    assert.equal(toggled.changedTo, 'gemini-hydrogen.md');
    assert.equal(toggled.rules.filter((r) => r.enabled).length, 2);

    // Collision guard: create gemini-hydrogen.txt alongside gemini-hydrogen.md -> disabling must fail safely
    await saveGlobalRule(configDir, 'gemini-hydrogen.txt', 'conflict');
    await assert.rejects(
      () => toggleGlobalRule(configDir, 'gemini-hydrogen.md', false),
      /已存在/,
    );
  } finally {
    await fs.rm(configDir, { recursive: true, force: true });
  }
});

test('saveGlobalRule rejects path traversal and persists valid rule content', async () => {
  const configDir = await setupRulesDir();
  try {
    await assert.rejects(
      () => saveGlobalRule(configDir, '..\\evil.md', 'bad'),
      /非法规则文件名/,
    );
    const saved = await saveGlobalRule(configDir, 'custom_mode.txt', '# Custom\nBody');
    assert.equal(saved.savedFileName, 'custom_mode.txt');
    const found = saved.rules.find((r) => r.fileName === 'custom_mode.txt');
    assert.ok(found);
    assert.equal(found.content, '# Custom\nBody');

    const cleaned = sanitizeRuleText('<system>\n&#x20;\\*\\*bold\\*\\*\n\\---');
    assert.equal(cleaned, '**bold**\n---');
  } finally {
    await fs.rm(configDir, { recursive: true, force: true });
  }
});
