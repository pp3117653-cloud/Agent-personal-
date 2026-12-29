import { useState } from 'react';
import { X, Copy, Check, Server, Cpu, Globe, AlertCircle, CheckCircle2, ChevronDown, ChevronUp } from 'lucide-react';
import type { ModelConfig, ModelMode } from '../types/agent';
import {
  UNIVERSAL_AGENT_SYSTEM_PROMPT,
  SYSTEM_INSTRUCTION_PROFILES,
} from '../utils/agentSystemPrompt';
import { buildChatCompletionsUrl } from '../utils/urlGuard';

interface ModelConnectorModalProps {
  open: boolean;
  onClose: () => void;
  config: ModelConfig;
  onSave: (next: ModelConfig) => void;
  memoryAuthToken: string;
  onAuthTokenChange: (token: string) => void;
}

export function ModelConnectorModal({
  open,
  onClose,
  config,
  onSave,
  memoryAuthToken,
  onAuthTokenChange,
}: ModelConnectorModalProps) {
  const [draft, setDraft] = useState<ModelConfig>(config);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [showPromptPreview, setShowPromptPreview] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  if (!open) return null;

  const setMode = (mode: ModelMode) => {
    setTestResult(null);
    setDraft((prev) => ({
      ...prev,
      mode,
      baseUrl:
        prev.baseUrl ||
        (mode === 'custom-direct' ? 'http://localhost:11434/v1' : ''),
    }));
  };

  const applyPreset = (label: 'ollama' | 'lmstudio') => {
    setTestResult(null);
    if (label === 'ollama') {
      setDraft((prev) => ({
        ...prev,
        mode: 'custom-direct',
        baseUrl: 'http://localhost:11434/v1',
        modelName: 'llama3.2',
      }));
    } else {
      setDraft((prev) => ({
        ...prev,
        mode: 'custom-direct',
        baseUrl: 'http://localhost:1234/v1',
        modelName: 'local-model',
      }));
    }
  };

  const activePrompt = draft.systemPromptOverride.trim() || UNIVERSAL_AGENT_SYSTEM_PROMPT;
  const activeProfileId =
    !draft.systemPromptOverride.trim()
      ? 'master'
      : SYSTEM_INSTRUCTION_PROFILES.find(
          (p) => p.prompt.trim() === draft.systemPromptOverride.trim()
        )?.id ?? 'custom';

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(activePrompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      if (draft.mode === 'built-in') {
        const res = await fetch('/api/health');
        const data = (await res.json()) as { ok?: boolean; builtInReady?: boolean; model?: string };
        setTestResult({
          ok: Boolean(data.builtInReady),
          msg: data.builtInReady
            ? 'Built-in server engine is ready to run tasks with web search.'
            : 'Built-in server engine needs a configured secret in Settings > Secrets.',
        });
        return;
      }

      const headers: Record<string, string> = {};
      if (memoryAuthToken.trim()) {
        headers.Authorization = `Bearer ${memoryAuthToken.trim()}`;
      }

      if (draft.mode === 'custom-direct') {
        const url = buildChatCompletionsUrl(draft.baseUrl);
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            model: draft.modelName || 'default',
            messages: [{ role: 'user', content: 'Reply with OK.' }],
            max_tokens: 16,
          }),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} — ensure your local model server enables CORS.`);
        }
        setTestResult({ ok: true, msg: 'Connected directly from your browser to your model server.' });
        return;
      }

      const res = await fetch('/api/agent/test-endpoint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: draft.baseUrl,
          modelName: draft.modelName,
          headers,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      setTestResult({
        ok: Boolean(data.ok),
        msg: data.ok ? data.message || 'Connected.' : data.error || 'Connection failed.',
      });
    } catch (err) {
      setTestResult({
        ok: false,
        msg: err instanceof Error ? err.message : 'Unable to reach endpoint.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    onSave(draft);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="model-connector-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 dark:border-zinc-800">
          <div>
            <h2 id="model-connector-title" className="text-base font-display font-semibold text-zinc-900 dark:text-zinc-100">
              Model Connector
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Use the built-in engine or plug in your own OpenAI-compatible model endpoint.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close model connector"
            className="w-8 h-8 inline-flex items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Engine Mode Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(
              [
                {
                  id: 'built-in' as const,
                  label: 'Built-in Engine',
                  desc: 'Server-hosted with live web search',
                  icon: Cpu,
                },
                {
                  id: 'custom-direct' as const,
                  label: 'Your Local Model',
                  desc: 'Direct browser link (Ollama / LM Studio)',
                  icon: Server,
                },
                {
                  id: 'custom-relay' as const,
                  label: 'Your Hosted Model',
                  desc: 'Public HTTPS OpenAI-compatible URL',
                  icon: Globe,
                },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = draft.mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`p-3.5 text-left rounded-lg border transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                      : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 mb-2 ${
                      active ? 'text-blue-600 dark:text-blue-400' : 'text-zinc-500'
                    }`}
                  />
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {opt.label}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                    {opt.desc}
                  </div>
                </button>
              );
            })}
          </div>

          {draft.mode === 'built-in' ? (
            <div className="space-y-3 p-4 rounded-lg bg-zinc-50 dark:bg-zinc-800/40 border border-zinc-200 dark:border-zinc-800">
              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 block">
                    Enable live web search & URL reading
                  </span>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Automatically pulls verified web citations for research tasks.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={draft.enableWebSearch}
                  onChange={(e) => setDraft((p) => ({ ...p, enableWebSearch: e.target.checked }))}
                  className="w-4 h-4 accent-blue-600"
                />
              </label>
            </div>
          ) : (
            <div className="space-y-4">
              {draft.mode === 'custom-direct' && (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-zinc-500">Quick fill:</span>
                  <button
                    type="button"
                    onClick={() => applyPreset('ollama')}
                    className="px-2.5 py-1 rounded border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 font-medium"
                  >
                    Ollama (localhost:11434)
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('lmstudio')}
                    className="px-2.5 py-1 rounded border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 font-medium"
                  >
                    LM Studio (localhost:1234)
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="custom-base-url" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Endpoint Base URL
                  </label>
                  <input
                    id="custom-base-url"
                    type="url"
                    placeholder={
                      draft.mode === 'custom-direct'
                        ? 'http://localhost:11434/v1'
                        : 'https://your-model-host.example/v1'
                    }
                    value={draft.baseUrl}
                    onChange={(e) => setDraft((p) => ({ ...p, baseUrl: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label htmlFor="custom-model-name" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Model Name
                  </label>
                  <input
                    id="custom-model-name"
                    type="text"
                    placeholder="e.g. llama3.2, qwen2.5-coder, my-model"
                    value={draft.modelName}
                    onChange={(e) => setDraft((p) => ({ ...p, modelName: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="custom-auth-token" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                  Optional Bearer Header (for your private model server — held in memory only)
                </label>
                <input
                  id="custom-auth-token"
                  type="password"
                  autoComplete="off"
                  placeholder="Optional token sent only to your endpoint above"
                  value={memoryAuthToken}
                  onChange={(e) => onAuthTokenChange(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                  Never saved to browser storage or server logs. Leave empty for unauthenticated local servers like Ollama.
                </p>
              </div>
            </div>
          )}

          {/* System Instruction Profile & Universal Artifact Protocol */}
          <div className="space-y-3 pt-2 border-t border-zinc-200 dark:border-zinc-800">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  System instruction profile
                </h3>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  Sent with every task for hard coding, deep research, multi-step reasoning, image/file reading, tool use, and auto-rendered artifacts.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyPrompt}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-zinc-200 dark:border-zinc-700 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0"
              >
                {copiedPrompt ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedPrompt ? 'Copied' : 'Copy prompt'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SYSTEM_INSTRUCTION_PROFILES.map((profile) => {
                const selected = activeProfileId === profile.id;
                return (
                  <button
                    key={profile.id}
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        systemPromptOverride: profile.id === 'master' ? '' : profile.prompt,
                      }))
                    }
                    className={`p-3 text-left rounded-lg border transition-colors ${
                      selected
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                        : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        {profile.label}
                      </span>
                      {selected && (
                        <span className="text-[10px] font-mono font-semibold text-blue-600 dark:text-blue-400 shrink-0">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                      {profile.summary}
                    </p>
                  </button>
                );
              })}
            </div>

            {activeProfileId === 'custom' && (
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                Using a custom saved system prompt. Select any profile above to switch back.
              </p>
            )}

            <button
              type="button"
              onClick={() => setShowPromptPreview((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              {showPromptPreview ? 'Hide active instructions' : 'Preview active instructions'}
              {showPromptPreview ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {showPromptPreview && (
              <pre className="max-h-48 overflow-auto p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 text-[11px] font-mono text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">
                {activePrompt}
              </pre>
            )}

            <label className="flex items-center justify-between gap-4 pt-2 cursor-pointer">
              <span className="text-xs text-zinc-700 dark:text-zinc-300">
                Auto-open rendered preview when deliverables finish
              </span>
              <input
                type="checkbox"
                checked={draft.autoRenderMedia}
                onChange={(e) => setDraft((p) => ({ ...p, autoRenderMedia: e.target.checked }))}
                className="w-4 h-4 accent-blue-600"
              />
            </label>
          </div>

          {testResult && (
            <div
              className={`flex items-start gap-2 px-3 py-2.5 text-xs rounded-lg border ${
                testResult.ok
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-300'
                  : 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900/60 text-red-800 dark:text-red-300'
              }`}
            >
              {testResult.ok ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{testResult.msg}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between gap-3 px-6 py-3.5 border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/60">
          <button
            type="button"
            onClick={handleTest}
            disabled={testing}
            className="px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 border border-zinc-300 dark:border-zinc-700 rounded-md hover:bg-white dark:hover:bg-zinc-800 disabled:opacity-50 transition-colors"
          >
            {testing ? 'Testing…' : 'Test Connection'}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 text-xs font-medium text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-md hover:bg-zinc-800 dark:hover:bg-white transition-colors"
            >
              Save Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
