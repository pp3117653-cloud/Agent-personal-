import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AGENT_TOOLS,
  CLIENT_ROUTES,
  SYSTEM_API_ROUTES,
  buildToolCallingSystemPrompt,
  getPathForLocation,
  parseLocationPath,
  parseToolCallsFromReply,
  stripToolCallsFromReply,
} from './agentRouter';

test('CLIENT_ROUTES, SYSTEM_API_ROUTES, and AGENT_TOOLS are uniquely keyed and complete', () => {
  const clientPaths = new Set(CLIENT_ROUTES.map((r) => r.path));
  assert.equal(clientPaths.size, CLIENT_ROUTES.length);
  assert.ok(CLIENT_ROUTES.some((r) => r.path === '/studios/browser'));
  assert.ok(CLIENT_ROUTES.some((r) => r.path === '/studios/sculta'));
  assert.ok(CLIENT_ROUTES.some((r) => r.path === '/settings/routes'));

  const apiKeys = new Set(SYSTEM_API_ROUTES.map((r) => `${r.method} ${r.path}`));
  assert.equal(apiKeys.size, SYSTEM_API_ROUTES.length);
  assert.ok(apiKeys.has('GET /api/routes'));
  assert.ok(apiKeys.has('POST /api/tools/call'));
  assert.ok(apiKeys.has('GET /api/browser/stream'));

  const toolNames = new Set(AGENT_TOOLS.map((t) => t.name));
  assert.equal(toolNames.size, AGENT_TOOLS.length);
  assert.ok(toolNames.size >= 15);
});

test('getPathForLocation and parseLocationPath round-trip every route cleanly', () => {
  for (const route of CLIENT_ROUTES) {
    const computed = getPathForLocation(route.view, route.settingsTab ?? 'model');
    assert.equal(computed, route.path);
    const parsed = parseLocationPath(route.path);
    assert.equal(parsed.view, route.view);
    if (route.settingsTab) {
      assert.equal(parsed.settingsTab, route.settingsTab);
    }
  }
  assert.deepEqual(parseLocationPath('/unknown/route/xyz'), { view: 'hub', settingsTab: 'model' });
  assert.deepEqual(parseLocationPath('/apis'), { view: 'extensions', settingsTab: 'model' });
});

test('parseToolCallsFromReply extracts only allowlisted tool calls and strips blocks cleanly', () => {
  const raw =
    'Let me check live data.\n' +
    '<<<TOOL_CALL>>>\n{"tool":"web_search","args":{"query":"Rust WASM CAD"}}\n<<<END_TOOL_CALL>>>\n' +
    '<<<TOOL_CALL>>>\n{"tool":"not_a_real_tool","args":{}}\n<<<END_TOOL_CALL>>>\n' +
    '<<<TOOL_CALL>>>\n{"tool":"sandbox_js","args":{"code":"console.log(2+2)"}}\n<<<END_TOOL_CALL>>>';

  const calls = parseToolCallsFromReply(raw);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].tool, 'web_search');
  assert.equal(calls[0].args.query, 'Rust WASM CAD');
  assert.equal(calls[1].tool, 'sandbox_js');

  assert.equal(stripToolCallsFromReply(raw), 'Let me check live data.');

  const prompt = buildToolCallingSystemPrompt({
    armedPoolApis: [{ name: 'Frankfurter FX', category: 'Finance', url: 'https://api.frankfurter.app/latest' }],
    enabledConnectorIds: ['github_search'],
  });
  assert.ok(prompt.includes('web_search'));
  assert.ok(prompt.includes('Frankfurter FX'));
  assert.ok(prompt.includes('github_search'));
});
