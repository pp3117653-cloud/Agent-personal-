import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  GOOGLE_WORKSPACE_SCOPES,
  buildGoogleWorkspacePromptSection,
  encodeMimeMessageBase64Url,
} from './googleWorkspaceHelpers';

describe('googleWorkspaceHelpers', () => {
  it('contains exact least-privilege approved Workspace scopes', () => {
    assert.deepEqual([...GOOGLE_WORKSPACE_SCOPES], [
      'https://www.googleapis.com/auth/gmail.readonly',
      'https://www.googleapis.com/auth/gmail.send',
      'https://www.googleapis.com/auth/calendar.events',
      'https://www.googleapis.com/auth/drive.file',
      'https://www.googleapis.com/auth/tasks',
    ]);
  });

  it('encodes RFC 2822 UTF-8 email safely as base64url and strips header CRLFs', () => {
    const encoded = encodeMimeMessageBase64Url({
      to: 'alice@example.com\r\nBcc: evil@example.com',
      subject: 'Hello\nWorld',
      body: 'Testing UTF-8: café 🚀',
    });
    assert.ok(!/[+/=]/.test(encoded));
    const decoded = Buffer.from(encoded.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    assert.match(decoded, /To: alice@example\.com Bcc: evil@example\.com\r\n/);
    assert.match(decoded, /Subject: Hello World\r\n/);
    assert.match(decoded, /Testing UTF-8: café 🚀/);
  });

  it('builds honest signed-out and signed-in prompt instructions', () => {
    const signedOut = buildGoogleWorkspacePromptSection(false, null);
    assert.match(signedOut, /Not signed in/i);

    const signedIn = buildGoogleWorkspacePromptSection(true, 'student@gmail.com');
    assert.match(signedIn, /student@gmail\.com/);
    assert.match(signedIn, /provider="google-workspace"/);
  });
});
