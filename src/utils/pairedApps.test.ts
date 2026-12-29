import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseToolActions,
  buildPairedAppsPromptSection,
  generateLocalWhatsAppBridgeScript,
} from './pairedApps';

describe('pairedApps helpers', () => {
  it('parses valid tool_action blocks and strips them from display text', () => {
    const raw = `Here is your draft!\n<tool_action provider="linkedin" action="linkedin.create_post" title="Publish Update">\n{"text":"Launching today!"}\n</tool_action>\nClick Approve to publish.`;
    const parsed = parseToolActions(raw);
    assert.equal(parsed.actions.length, 1);
    assert.equal(parsed.actions[0].provider, 'linkedin');
    assert.equal(parsed.actions[0].action, 'linkedin.create_post');
    assert.equal(parsed.actions[0].params['text'], 'Launching today!');
    assert.ok(!parsed.cleanedText.includes('<tool_action'));
    assert.ok(parsed.cleanedText.includes('Here is your draft!'));
  });

  it('ignores unknown providers and malformed JSON safely', () => {
    const raw = `OK\n<tool_action provider="evil" action="hack">{}</tool_action>\n<tool_action provider="github" action="github.list_repos">{bad json}</tool_action>`;
    const parsed = parseToolActions(raw);
    assert.equal(parsed.actions.length, 0);
  });

  it('builds honest prompt instructions reflecting exact connected apps', () => {
    const empty = buildPairedAppsPromptSection([], false);
    assert.ok(empty.includes('No external OAuth apps'));

    const withConnected = buildPairedAppsPromptSection(
      [
        {
          id: 'linkedin',
          name: 'LinkedIn',
          description: '',
          dashboardUrl: '',
          clientIdEnv: 'LINKEDIN_CLIENT_ID',
          clientSecretEnv: 'LINKEDIN_CLIENT_SECRET',
          configured: true,
          connected: true,
          accountLabel: 'Amrit',
          connectedAt: '2026-12-28T00:00:00.000Z',
          capabilities: [{ id: 'linkedin.create_post', label: 'Publish post', approvalRequired: true }],
        },
        {
          id: 'meta',
          name: 'Instagram / Meta',
          description: '',
          dashboardUrl: '',
          clientIdEnv: 'META_APP_ID',
          clientSecretEnv: 'META_APP_SECRET',
          configured: false,
          connected: false,
          accountLabel: null,
          connectedAt: null,
          capabilities: [],
        },
      ],
      true
    );
    assert.ok(withConnected.includes('linkedin.create_post'));
    assert.ok(withConnected.includes('whatsapp-bridge'));
    assert.ok(!withConnected.includes('provider="meta"'));
  });

  it('generates a complete localhost-bound WhatsApp QR bridge script', () => {
    const script = generateLocalWhatsAppBridgeScript();
    assert.ok(script.includes("const HOST = '127.0.0.1'"));
    assert.ok(script.includes('@whiskeysockets/baileys'));
    assert.ok(script.includes("req.url === '/qr'"));
    assert.ok(script.includes("req.url === '/send'"));
  });
});
