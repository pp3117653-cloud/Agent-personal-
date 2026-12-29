import { useEffect, useState } from 'react';
import {
  X,
  Copy,
  Check,
  Server,
  Cpu,
  Globe,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Box,
  Sparkles,
} from 'lucide-react';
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

const HOSTED_PRESETS = [
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', modelName: 'gpt-4o-mini' },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    modelName: 'openai/gpt-4o-mini',
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    modelName: 'llama-3.3-70b-versatile',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    modelName: 'deepseek-chat',
  },
] as const;

const LOCAL_PRESETS = [
  { id: 'ollama', label: 'Ollama', baseUrl: 'http://localhost:11434/v1', modelName: 'llama3.2' },
  {
    id: 'lmstudio',
    label: 'LM Studio',
    baseUrl: 'http://localhost:1234/v1',
    modelName: 'local-model',
  },
] as const;

function sanitizeApiKeyInput(raw: string): string {
  return raw.trim().replace(/^Bearer\s+/i, '').trim();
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
  const [showApiKey, setShowApiKey] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [showPromptPreview, setShowPromptPreview] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(config);
      setTestResult(null);
      setShowApiKey(false);
    }
  }, [open, config]);

  if (!open) return null;

  const setMode = (mode: ModelMode) => {
    setTestResult(null);
    setDraft((prev) => ({
      ...prev,
      mode,
      baseUrl:
        prev.baseUrl ||
        (mode === 'custom-direct'
          ? 'http://localhost:11434/v1'
          : mode === 'custom-relay'
            ? 'https://api.openai.com/v1'
            : ''),
    }));
  };

  const applyPreset = (baseUrl: string, modelName: string, mode: ModelMode) => {
    setTestResult(null);
    setDraft((prev) => ({
      ...prev,
      mode,
      baseUrl,
      modelName,
    }));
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
        const data = (await res.json()) as { ok?: boolean; builtInReady?: boolean };
        setTestResult({
          ok: Boolean(data.builtInReady),
          msg: data.builtInReady
            ? 'Built-in server engine is ready to run tasks with live web search.'
            : 'Built-in server engine needs a configured server secret.',
        });
        return;
      }

      if (!draft.baseUrl.trim() || !draft.modelName.trim()) {
        setTestResult({ ok: false, msg: 'Enter both a Base URL and a Model ID first.' });
        return;
      }

      const cleanKey = sanitizeApiKeyInput(memoryAuthToken);
      const headers: Record<string, string> = {};
      if (cleanKey) {
        headers.Authorization = `Bearer ${cleanKey}`;
      }

      if (draft.mode === 'custom-direct') {
        const url = buildChatCompletionsUrl(draft.baseUrl);
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({
            model: draft.modelName.trim(),
            messages: [{ role: 'user', content: 'Reply with OK.' }],
            max_tokens: 16,
          }),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} — ensure your local server allows CORS.`);
        }
        setTestResult({ ok: true, msg: 'Connected directly to your local model server.' });
        return;
      }

      const res = await fetch('/api/agent/test-endpoint', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseUrl: draft.baseUrl.trim(),
          modelName: draft.modelName.trim(),
          headers,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string; error?: string };
      setTestResult({
        ok: Boolean(data.ok),
        msg: data.ok ? data.message || 'Connected successfully.' : data.error || 'Connection failed.',
      });
    } catch (err) {
      setTestResult({
        ok: false,
        msg: err instanceof Error ? err.message : 'Unable to reach model endpoint.',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = () => {
    const cleanKey = sanitizeApiKeyInput(memoryAuthToken);
    if (cleanKey !== memoryAuthToken) {
      onAuthTokenChange(cleanKey);
    }
    onSave({
      ...draft,
      baseUrl: draft.baseUrl.trim(),
      modelName: draft.modelName.trim(),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="model-connector-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-enter w-full max-w-2xl max-h-[90vh] flex flex-col bg-white dark:bg-[#11141B] border border-zinc-200/90 dark:border-zinc-800/90 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/40">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 inline-flex items-center justify-center shadow-xs shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="model-connector-title"
                className="text-base font-display font-bold tracking-tight text-zinc-900 dark:text-zinc-50"
              >
                Connect Model
              </h2>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                Use the built-in engine or plug in any API Key + Base URL + Model ID.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close model connector"
            className="w-8 h-8 inline-flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors"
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
                  desc: 'Zero setup with live web search',
                  icon: Cpu,
                },
                {
                  id: 'custom-relay' as const,
                  label: 'API Key Provider',
                  desc: 'Base URL + API Key + Model ID',
                  icon: Globe,
                },
                {
                  id: 'custom-direct' as const,
                  label: 'Local Model',
                  desc: 'Ollama or LM Studio on localhost',
                  icon: Server,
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
                  className={`relative p-3.5 text-left rounded-xl border transition-all ${
                    active
                      ? 'border-blue-600 bg-blue-50/80 dark:bg-blue-950/35 ring-1 ring-blue-600/20 shadow-xs'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950/40 hover:border-zinc-300 dark:hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <Icon
                      className={`w-4 h-4 ${
                        active ? 'text-blue-600 dark:text-blue-400' : 'text-zinc-500'
                      }`}
                    />
                    {active && <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                  </div>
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
            <div className="p-4 rounded-xl bg-zinc-50 dark:bg-zinc-900/60 border border-zinc-200/80 dark:border-zinc-800">
              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <div>
                  <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 block">
                    Enable live web search & URL reading
                  </span>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    Automatically pulls verified web citations for research and current-event tasks.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={draft.enableWebSearch}
                  onChange={(e) => setDraft((p) => ({ ...p, enableWebSearch: e.target.checked }))}
                  className="w-4 h-4 accent-blue-600 rounded"
                />
              </label>
            </div>
          ) : (
            <div className="p-5 rounded-xl bg-zinc-50/80 dark:bg-zinc-950/60 border border-zinc-200/90 dark:border-zinc-800 space-y-4">
              {/* Quick-fill Provider Presets */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mr-1">
                  Quick fill:
                </span>
                {(draft.mode === 'custom-direct' ? LOCAL_PRESETS : HOSTED_PRESETS).map((preset) => {
                  const selected = draft.baseUrl.trim().replace(/\/+$/, '') === preset.baseUrl;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyPreset(preset.baseUrl, preset.modelName, draft.mode)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                        selected
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100'
                          : 'bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:border-zinc-400 dark:hover:border-zinc-500'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              {/* Clean 3-Field Form: Base URL, API Key, Model ID */}
              <div className="space-y-3.5">
                <div>
                  <label
                    htmlFor="custom-base-url"
                    className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 mb-1.5"
                  >
                    <Link2 className="w-3.5 h-3.5 text-zinc-400" />
                    Base URL
                  </label>
                  <input
                    id="custom-base-url"
                    type="url"
                    placeholder={
                      draft.mode === 'custom-direct'
                        ? 'http://localhost:11434/v1'
                        : 'https://api.openai.com/v1'
                    }
                    value={draft.baseUrl}
                    onChange={(e) => setDraft((p) => ({ ...p, baseUrl: e.target.value }))}
                    className="w-full px-3.5 py-2.5 text-xs font-mono rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-shadow"
                  />
                </div>

                <div>
                  <label
                    htmlFor="custom-api-key"
                    className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 mb-1.5"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-zinc-400" />
                    API Key
                    {draft.mode === 'custom-direct' && (
                      <span className="font-normal text-zinc-400">(optional for local)</span>
                    )}
                  </label>
                  <div className="relative">
                    <input
                      id="custom-api-key"
                      type={showApiKey ? 'text' : 'password'}
                      autoComplete="off"
                      spellCheck={false}
                      placeholder={
                        draft.mode === 'custom-direct'
                          ? 'Leave blank for Ollama / LM Studio'
                          : 'Paste your API key (sk-...)'
                      }
                      value={memoryAuthToken}
                      onChange={(e) => onAuthTokenChange(sanitizeApiKeyInput(e.target.value))}
                      className="w-full pl-3.5 pr-10 py-2.5 text-xs font-mono rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-shadow"
                    />
                    <button
                      type="button"
                      onClick={() => setShowApiKey((v) => !v)}
                      aria-label={showApiKey ? 'Hide API key' : 'Show API key'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-7 h-7 inline-flex items-center justify-center rounded-md text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                    >
                      {showApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1">
                    Just paste your raw API key — auth headers are handled automatically. Held in memory only (never saved to storage or logs).
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="custom-model-name"
                    className="flex items-center gap-1.5 text-xs font-semibold text-zinc-800 dark:text-zinc-200 mb-1.5"
                  >
                    <Box className="w-3.5 h-3.5 text-zinc-400" />
                    Model ID
                  </label>
                  <input
                    id="custom-model-name"
                    type="text"
                    placeholder="e.g. gpt-4o-mini, llama-3.3-70b-versatile, deepseek-chat"
                    value={draft.modelName}
                    onChange={(e) => setDraft((p) => ({ ...p, modelName: e.target.value }))}
                    className="w-full px-3.5 py-2.5 text-xs font-mono rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#0B0D11] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 focus:border-blue-500 transition-shadow"
                  />
                </div>
              </div>
            </div>
          )}

          {/* System Instruction Profile */}
          <div className="space-y-3 pt-2 border-t border-zinc-200/80 dark:border-zinc-800/80">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  System instruction profile
                </h3>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Shapes reasoning, coding, research, and automatic media rendering across every task.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCopyPrompt}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-zinc-200 dark:border-zinc-700 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap shrink-0 transition-colors"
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
                    className={`p-3 text-left rounded-xl border transition-all ${
                      selected
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/35'
                        : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700'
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
              {showPromptPreview ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {showPromptPreview && (
              <pre className="max-h-44 overflow-auto p-3 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#0B0D11] text-[11px] font-mono text-zinc-700 dark:text-zinc-300 whitespace-pre-wrap leading-relaxed">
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
                className="w-4 h-4 accent-blue-600 rounded"
              />
            </label>
          </div>

          {testResult && (
            <div
              className={`flex items-start gap-2 px-3.5 py-2.5 text-xs rounded-xl border ${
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

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-6 py-3.5 border-t border-zinc-200/80 dark:border-zinc-800/80 bg-zinc-50/70 dark:bg-zinc-900/50">
          <button
            type="button"
            onClick={() => void handleTest()}
            disabled={testing}
            className="px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-white dark:bg-zinc-900 border border-zinc-300 dark:border-zinc-700 rounded-lg hover:bg-zinc-50 dark:hover:bg-zinc-800 disabled:opacity-50 transition-colors shadow-2xs"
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
              className="px-4 py-2 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-lg hover:bg-zinc-800 dark:hover:bg-white transition-colors shadow-xs"
            >
              Save Settings
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
