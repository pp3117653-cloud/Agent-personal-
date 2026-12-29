import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildChatCompletionsUrl,
  buildFallbackModelsListUrl,
  buildModelsListUrl,
  extractAssistantText,
  extractModelIds,
  extractUpstreamErrorMessage,
  isLocalOrPrivateUrl,
  isSafeHttpUrl,
  validateExternalEndpointUrl,
} from './urlGuard';

test('allows public HTTPS endpoints and normalizes missing scheme and trailing slashes', () => {
  const res = validateExternalEndpointUrl('https://api.openai.com/v1///');
  assert.equal(res.valid, true);
  assert.equal(res.normalizedUrl, 'https://api.openai.com/v1');

  const bare = validateExternalEndpointUrl('api.groq.com/openai/v1/');
  assert.equal(bare.valid, true);
  assert.equal(bare.normalizedUrl, 'https://api.groq.com/openai/v1');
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

test('builds chat completions URL without duplicating /v1 on versioned or /openai paths', () => {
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
  assert.equal(
    buildChatCompletionsUrl('https://generativelanguage.googleapis.com/v1beta/openai'),
    'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'
  );
  assert.equal(
    buildChatCompletionsUrl('https://open.bigmodel.cn/api/paas/v4'),
    'https://open.bigmodel.cn/api/paas/v4/chat/completions'
  );
  assert.equal(
    buildChatCompletionsUrl('https://api.openai.com/v1/models'),
    'https://api.openai.com/v1/chat/completions'
  );
});

test('builds models discovery URLs and extracts IDs across OpenAI, Gemini, and Ollama shapes', () => {
  assert.equal(buildModelsListUrl('https://api.openai.com'), 'https://api.openai.com/v1/models');
  assert.equal(
    buildModelsListUrl('https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'),
    'https://generativelanguage.googleapis.com/v1beta/openai/models'
  );
  assert.equal(
    buildFallbackModelsListUrl('https://custom.example/proxy'),
    'https://custom.example/proxy/models'
  );
  assert.equal(buildFallbackModelsListUrl('https://api.openai.com/v1'), null);

  assert.deepEqual(extractModelIds({ data: [{ id: 'gpt-4o-mini' }, { id: 'o3-mini' }, { id: 'gpt-4o-mini' }] }), [
    'gpt-4o-mini',
    'o3-mini',
  ]);
  assert.deepEqual(extractModelIds({ models: [{ name: 'models/gemini-2.5-flash' }, { name: 'llama3.2' }] }), [
    'gemini-2.5-flash',
    'llama3.2',
  ]);
});

test('extracts assistant text and readable upstream errors cleanly', () => {
  assert.equal(
    extractAssistantText({
      choices: [{ message: { content: [{ type: 'text', text: 'Hello ' }, { type: 'text', text: 'world' }] } }],
    }),
    'Hello world'
  );
  assert.equal(
    extractUpstreamErrorMessage(JSON.stringify({ error: { message: 'Invalid API key provided' } }), 401),
    'Invalid API key provided'
  );
  assert.match(
    extractUpstreamErrorMessage('<html><body>Not Found</body></html>', 404),
    /HTML page instead of API JSON/
  );
  assert.equal(isLocalOrPrivateUrl('http://localhost:11434/v1'), true);
  assert.equal(isLocalOrPrivateUrl('https://api.openai.com/v1'), false);
});

test('validates safe HTTP URLs for rendered links', () => {
  assert.equal(isSafeHttpUrl('https://example.com/report'), true);
  assert.equal(isSafeHttpUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHttpUrl('data:text/html,<script>alert(1)</script>'), false);
});

