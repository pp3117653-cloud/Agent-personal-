import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChatCompletionsUrl,
  isSafeHttpUrl,
  validateExternalEndpointUrl,
} from './urlGuard';

test('allows public HTTPS endpoints and normalizes trailing slashes', () => {
  const res = validateExternalEndpointUrl('https://api.openai.com/v1///');
  assert.equal(res.valid, true);
  assert.equal(res.normalizedUrl, 'https://api.openai.com/v1');
});

test('blocks loopback, private LAN, metadata, and non-http schemes for server relay', () => {
  assert.equal(validateExternalEndpointUrl('http://localhost:11434/v1').valid, false);
  assert.equal(validateExternalEndpointUrl('http://127.0.0.1:1234/v1').valid, false);
  assert.equal(validateExternalEndpointUrl('http://169.254.169.254/latest/meta-data').valid, false);
  assert.equal(validateExternalEndpointUrl('http://192.168.1.5:8000/v1').valid, false);
  assert.equal(validateExternalEndpointUrl('http://10.0.0.12/v1').valid, false);
  assert.equal(validateExternalEndpointUrl('http://[::1]:8080/v1').valid, false);
  assert.equal(validateExternalEndpointUrl('file:///etc/passwd').valid, false);
  assert.equal(validateExternalEndpointUrl('javascript:alert(1)').valid, false);
});

test('builds chat completions URL without duplicating segments', () => {
  assert.equal(
    buildChatCompletionsUrl('http://localhost:11434'),
    'http://localhost:11434/v1/chat/completions'
  );
  assert.equal(
    buildChatCompletionsUrl('http://localhost:11434/v1'),
    'http://localhost:11434/v1/chat/completions'
  );
  assert.equal(
    buildChatCompletionsUrl('https://my-host.example/v1/chat/completions'),
    'https://my-host.example/v1/chat/completions'
  );
});

test('validates safe HTTP URLs for rendered links', () => {
  assert.equal(isSafeHttpUrl('https://example.com/report'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
});
