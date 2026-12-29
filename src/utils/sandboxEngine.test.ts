import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  clampMemoryLimitMb,
  clampTimeoutMs,
  runQuickJsSandbox,
} from './sandboxEngine';
import {
  SANDBOX_GITHUB_REPOS,
  SANDBOX_PRESETS,
  isValidSandboxFilename,
  sanitizeSandboxFilename,
} from './sandboxCatalog';

describe('sandboxEngine (QuickJS Wasm)', () => {
  it('executes JavaScript in isolation with zero host globals', async () => {
    const res = await runQuickJsSandbox(`
      console.log("window:", typeof window);
      console.log("document:", typeof document);
      console.log("process:", typeof process);
      console.log("fetch:", typeof fetch);
      6 * 7;
    `);
    assert.equal(res.ok, true);
    assert.equal(res.returnValue, '42');
    assert.deepEqual(
      res.logs.map((l) => l.text),
      [
        'window: undefined',
        'document: undefined',
        'process: undefined',
        'fetch: undefined',
      ]
    );
  });

  it('supports isolated virtual FS read, write, list, and blocks path traversal', async () => {
    const res = await runQuickJsSandbox(
      `
        const n = JSON.parse(sandboxFS.readFile("nums.json"));
        const sum = n.reduce((a, b) => a + b, 0);
        sandboxFS.writeFile("sum.txt", String(sum));
        sandboxFS.listFiles();
      `,
      { files: { 'nums.json': '[10, 20, 30]' } }
    );
    assert.equal(res.ok, true);
    assert.equal(res.files['sum.txt'], '60');
    assert.ok(res.changedFiles.includes('sum.txt'));

    const traversal = await runQuickJsSandbox(`sandboxFS.writeFile("../evil.sh", "rm -rf /");`);
    assert.equal(traversal.ok, false);
    assert.match(traversal.error ?? '', /Invalid filename/i);
  });

  it('kills infinite loops cleanly using the Wasm interrupt deadline', async () => {
    const res = await runQuickJsSandbox(`while (true) {}`, { timeoutMs: 200 });
    assert.equal(res.ok, false);
    assert.match(res.error ?? '', /timeout/i);
  });

  it('clamps timeout and memory limits to safe ranges', () => {
    assert.equal(clampTimeoutMs(10), 150);
    assert.equal(clampTimeoutMs(99999), 10000);
    assert.equal(clampMemoryLimitMb(1), 4);
    assert.equal(clampMemoryLimitMb(5000), 128);
  });
});

describe('sandboxCatalog integrity', () => {
  it('validates and sanitizes filenames safely', () => {
    assert.equal(isValidSandboxFilename('main.js'), true);
    assert.equal(isValidSandboxFilename('../secret.env'), false);
    assert.equal(isValidSandboxFilename('dir/file.py'), false);
    assert.equal(sanitizeSandboxFilename('bad name/../ok!.py'), 'bad_name_._ok_.py');
  });

  it('contains real HTTPS GitHub sandbox repositories and runnable presets', () => {
    assert.ok(SANDBOX_GITHUB_REPOS.length >= 6);
    for (const repo of SANDBOX_GITHUB_REPOS) {
      assert.match(repo.url, /^https:\/\/github\.com\/[^/]+\/[^/]+/);
    }
    assert.ok(SANDBOX_PRESETS.some((p) => p.runtime === 'quickjs'));
    assert.ok(SANDBOX_PRESETS.some((p) => p.runtime === 'python'));
    assert.ok(SANDBOX_PRESETS.some((p) => p.runtime === 'html'));
  });
});
