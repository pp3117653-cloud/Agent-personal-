import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  DIRECT_APPS,
  sanitizePhoneDigits,
  sanitizeHandle,
  isSafeLaunchUrl,
  buildDirectAppUrl,
  isValidDirectBridgeUrl,
  buildPromptDirectAppsSection,
} from '../data/directAppConnectors';

describe('directAppConnectors', () => {
  it('includes WhatsApp, Instagram, Telegram, Gmail, and core messaging/social apps', () => {
    const ids = new Set(DIRECT_APPS.map((a) => a.id));
    assert.ok(ids.has('whatsapp'));
    assert.ok(ids.has('instagram'));
    assert.ok(ids.has('telegram'));
    assert.ok(ids.has('gmail'));
    assert.ok(ids.has('sms'));
    assert.ok(DIRECT_APPS.length >= 10);
  });

  it('sanitizes phone numbers and social handles safely', () => {
    assert.equal(sanitizePhoneDigits('+94 77-123 (4567)'), '94771234567');
    assert.equal(sanitizeHandle('@@my.brand/evil?x=1'), 'my.brandevilx1');
  });

  it('builds encoded, scheme-safe deep links for WhatsApp, Instagram, Telegram, Gmail, and SMS', () => {
    const wa = buildDirectAppUrl('whatsapp', '+94 77 123 4567', 'Hello world & welcome!');
    assert.equal(wa, 'https://wa.me/94771234567?text=Hello%20world%20%26%20welcome!');

    const igDm = buildDirectAppUrl('instagram', '', 'hi');
    assert.equal(igDm, 'https://www.instagram.com/direct/inbox/');

    const igHandle = buildDirectAppUrl('instagram', '@atelier.studio', 'hi');
    assert.equal(igHandle, 'https://www.instagram.com/atelier.studio/');

    const tg = buildDirectAppUrl('telegram', '@mychannel', 'Check this out');
    assert.equal(tg, 'https://t.me/mychannel?text=Check%20this%20out');

    const gmail = buildDirectAppUrl('gmail', 'team@example.com', 'Draft body', 'Hello');
    assert.ok(gmail.startsWith('https://mail.google.com/mail/?'));
    assert.ok(gmail.includes('to=team%40example.com'));
    assert.ok(gmail.includes('su=Hello'));

    const sms = buildDirectAppUrl('sms', '+94771234567', 'On my way');
    assert.equal(sms, 'sms:+94771234567?body=On%20my%20way');
  });

  it('rejects unsafe javascript/data URLs and non-localhost plain HTTP companion bridges', () => {
    assert.equal(isSafeLaunchUrl('javascript:alert(1)'), false);
    assert.equal(isSafeLaunchUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isSafeLaunchUrl('https://wa.me/123456'), true);
    assert.equal(isSafeLaunchUrl('sms:+123?body=hi'), true);

    assert.equal(isValidDirectBridgeUrl('http://localhost:3001').ok, true);
    assert.equal(isValidDirectBridgeUrl('http://127.0.0.1:4000/').normalized, 'http://127.0.0.1:4000');
    assert.equal(isValidDirectBridgeUrl('https://bridge.example.com').ok, true);
    assert.equal(isValidDirectBridgeUrl('http://evil.example.com:3001').ok, false);
    assert.equal(isValidDirectBridgeUrl('javascript:void(0)').ok, false);
  });

  it('rejects spoofed hostnames for Discord/Slack/LinkedIn targets', () => {
    assert.equal(
      buildDirectAppUrl('discord', 'https://evil-discord.com/phish', ''),
      'https://discord.com/app'
    );
    assert.equal(
      buildDirectAppUrl('slack', 'https://slack.com.evil.test/login', ''),
      'https://app.slack.com/client'
    );
    assert.equal(
      buildDirectAppUrl('linkedin', 'https://phish.test/in/me', ''),
      'https://www.linkedin.com/messaging/'
    );
  });

  it('formats only saved direct app shortcuts into prompt context', () => {
    const section = buildPromptDirectAppsSection([
      { id: 'wa', appId: 'whatsapp', name: 'WhatsApp', target: '94771234567', saved: true },
      { id: 'ig', appId: 'instagram', name: 'Instagram', target: '', saved: false },
    ]);
    assert.ok(section.includes('WhatsApp'));
    assert.ok(section.includes('94771234567'));
    assert.ok(!section.includes('Instagram'));
  });
});
