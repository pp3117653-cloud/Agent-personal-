import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  Plus,
  MessageSquare,
  FolderOpen,
  Compass,
  Settings2,
  Sun,
  Moon,
  Send,
  Paperclip,
  Trash2,
  CheckCircle2,
  Loader2,
  AlertCircle,
  ExternalLink,
  PanelLeft,
  PanelRight,
  X,
  ArrowUpRight,
  BookmarkCheck,
  ShieldCheck,
  Mic,
  MicOff,
  Square,
  Volume2,
  ThumbsUp,
  ThumbsDown,
  RotateCcw,
  Undo2,
  Palette,
  SlidersHorizontal,
  ChevronDown,
  ChevronUp,
  Blocks,
  QrCode,
  Layers,
  TerminalSquare,
  Sparkles,
  Globe,
  Box,
} from 'lucide-react';
import type {
  AgentIdentityProfile,
  AgentMessage,
  AgentTask,
  Artifact,
  Attachment,
  Citation,
  ExecutionStep,
  FeedbackRating,
  McpToolDescriptor,
  MemoryNote,
  MemoryTier,
  ModelConfig,
  ReminderCadence,
  ReminderItem,
  SafetyCheckResult,
  SpecialistRole,
  TraceRecord,
} from './types/agent';
import { SEED_TASKS } from './data/seedTasks';
import { ArtifactPanel, getArtifactIcon, getArtifactTypeLabel } from './components/ArtifactPanel';
import { ModelConnectorModal } from './components/ModelConnectorModal';
import { CapabilitiesView } from './components/CapabilitiesView';
import { LibraryView } from './components/LibraryView';
import { MemoryRemindersView } from './components/MemoryRemindersView';
import { SystemSafetyView } from './components/SystemSafetyView';
import { DesignStudioView } from './components/DesignStudioView';
import { ExtensionsHubView } from './components/ExtensionsHubView';
import { DirectQrModal } from './components/DirectQrModal';
import { SwarmStudioView } from './components/SwarmStudioView';
import { SandboxStudioView } from './components/SandboxStudioView';
import { AgentBrowserView } from './components/AgentBrowserView';
import { ScultaStudioView } from './components/ScultaStudioView';
import { ToolActionCard } from './components/ToolActionCard';
import {
  buildPairedAppsPromptSection,
  parseToolActions,
  type PairedProviderStatus,
} from './utils/pairedApps';
import {
  initGoogleWorkspaceAuth,
  signInWithGoogleWorkspace,
  signOutGoogleWorkspace,
} from './utils/googleWorkspace';
import { buildGoogleWorkspacePromptSection } from './utils/googleWorkspaceHelpers';
import {
  buildDirectAppUrl,
  buildPromptDirectAppsSection,
  type SavedDirectApp,
} from './data/directAppConnectors';
import type { ArtifactType, PerfectionistLevel } from './types/agent';
import {
  DEFAULT_AGENT_SKILLS,
  buildActiveSkillsPromptSection,
  type AgentSkill,
  type LiveConnectorId,
} from './data/extensionsCatalog';
import { enhancePromptAsPerfectionist } from './utils/promptPerfectionist';
import { buildAutoMatchedSkillsPrompt, planAutoRoute } from './utils/autoRouter';
import {
  buildSwarmPlan,
  buildSynthesisPrompt,
  runWithBoundedConcurrency,
} from './utils/swarmEngine';
import {
  FailureCircuitBreaker,
  SlidingWindowRateLimiter,
  buildAutoStopNotice,
} from './utils/rateLimiter';
import { parseAgentOutput } from './utils/artifactParser';
import { UNIVERSAL_AGENT_SYSTEM_PROMPT } from './utils/agentSystemPrompt';
import { buildChatCompletionsUrl, isSafeHttpUrl } from './utils/urlGuard';
import {
  DEFAULT_IDENTITY_PROFILE,
  buildMemoryPromptSection,
  pruneExpiredMemories,
} from './utils/memoryEngine';
import {
  DEFAULT_MCP_TOOLS,
  ROLE_POLICIES,
  buildReflectionNote,
  selectSpecialistRole,
} from './utils/orchestrator';
import {
  checkAssistantOutputHonesty,
  fenceUntrustedData,
  inspectUserInput,
} from './utils/safetyGuard';

type NavView = 'workspace' | 'browser' | 'sculta' | 'swarm' | 'sandbox' | 'design' | 'extensions' | 'library' | 'capabilities' | 'memory' | 'system';

const STORAGE_TASKS_KEY = 'atelier_agent_tasks_v1';
const STORAGE_MODEL_KEY = 'atelier_agent_model_cfg_v1';
const STORAGE_THEME_KEY = 'atelier_agent_theme_v1';
const STORAGE_MEMORY_KEY = 'atelier_agent_memory_v1';
const STORAGE_MEMORY_ENABLED_KEY = 'atelier_agent_memory_enabled_v1';
const STORAGE_REMINDERS_KEY = 'atelier_agent_reminders_v1';
const STORAGE_IDENTITY_KEY = 'atelier_agent_identity_v1';
const STORAGE_TRACES_KEY = 'atelier_agent_traces_v1';
const STORAGE_MCP_KEY = 'atelier_agent_mcp_v1';
const STORAGE_PERFECTIONIST_KEY = 'atelier_agent_perfectionist_v1';
const STORAGE_SKILLS_KEY = 'atelier_agent_skills_v1';
const STORAGE_CONNECTORS_KEY = 'atelier_agent_connectors_v1';
const STORAGE_DIRECT_APPS_KEY = 'atelier_agent_direct_apps_v1';
const STORAGE_LOCAL_BRIDGE_KEY = 'atelier_agent_local_bridge_v1';
const STORAGE_AUTO_ROUTE_KEY = 'atelier_agent_auto_route_v1';

const DEFAULT_MEMORY_NOTES: MemoryNote[] = [
  {
    id: 'mem-1',
    label: 'Preferred currency',
    content: 'Use Rs. (LKR) for budgets, savings plans, and price comparisons unless told otherwise.',
    tier: 'procedural',
    enabled: false,
    updatedAt: '2026-12-28T09:00:00.000Z',
  },
  {
    id: 'mem-2',
    label: 'Communication style',
    content: 'Keep explanations concise, friendly, and practical with clear step-by-step lists.',
    tier: 'long-term',
    enabled: false,
    updatedAt: '2026-12-28T09:00:00.000Z',
  },
];

const DEFAULT_MODEL_CONFIG: ModelConfig = {
  mode: 'built-in',
  baseUrl: '',
  modelName: '',
  systemPromptOverride: '',
  enableWebSearch: true,
  autoRenderMedia: true,
  customHeadersJson: '',
};

const QUICK_STARTERS = [
  {
    label: 'Poster PNG',
    prompt:
      'Design a bold print-ready poster for a local robotics club open day this Saturday at 10 AM using Canvas2D code.',
  },
  {
    label: 'Promo Video',
    prompt:
      'Create a 5-second 16:9 kinetic promo video announcing "Green Energy Week — Build the Future" with smooth Canvas2D animation.',
  },
  {
    label: 'Budget Sheet',
    prompt:
      'Build a monthly student budget spreadsheet with Tuition, Food, Transport, Books, and Savings, live SUM/IF formulas, and a bar chart.',
  },
  {
    label: 'Interactive App',
    prompt:
      'Build a clean Pomodoro study timer web app with work/break modes, session counter, and audio chime.',
  },
];

function loadInitialTasks(): AgentTask[] {
  try {
    const raw = localStorage.getItem(STORAGE_TASKS_KEY);
    if (!raw) return SEED_TASKS;
    const parsed = JSON.parse(raw) as AgentTask[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : SEED_TASKS;
  } catch {
    return SEED_TASKS;
  }
}

function loadInitialModelConfig(): ModelConfig {
  try {
    const raw = localStorage.getItem(STORAGE_MODEL_KEY);
    if (!raw) return DEFAULT_MODEL_CONFIG;
    return { ...DEFAULT_MODEL_CONFIG, ...(JSON.parse(raw) as Partial<ModelConfig>) };
  } catch {
    return DEFAULT_MODEL_CONFIG;
  }
}

export default function App() {
  const [tasks, setTasks] = useState<AgentTask[]>(loadInitialTasks);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(() => loadInitialTasks()[0]?.id ?? null);
  const [selectedArtifactId, setSelectedArtifactId] = useState<string | null>(
    () => loadInitialTasks()[0]?.artifacts[0]?.id ?? null
  );
  const [view, setView] = useState<NavView>('workspace');
  const [modelConfig, setModelConfig] = useState<ModelConfig>(loadInitialModelConfig);
  const [memoryAuthToken, setMemoryAuthToken] = useState('');
  const [connectorOpen, setConnectorOpen] = useState(false);

  const [memoryEnabled, setMemoryEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_MEMORY_ENABLED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [memoryNotes, setMemoryNotes] = useState<MemoryNote[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_MEMORY_KEY);
      if (!raw) return DEFAULT_MEMORY_NOTES;
      const parsed = JSON.parse(raw) as MemoryNote[];
      return Array.isArray(parsed) ? parsed : DEFAULT_MEMORY_NOTES;
    } catch {
      return DEFAULT_MEMORY_NOTES;
    }
  });
  const [reminders, setReminders] = useState<ReminderItem[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_REMINDERS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as ReminderItem[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [identity, setIdentity] = useState<AgentIdentityProfile>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_IDENTITY_KEY);
      if (!raw) return DEFAULT_IDENTITY_PROFILE;
      return { ...DEFAULT_IDENTITY_PROFILE, ...(JSON.parse(raw) as Partial<AgentIdentityProfile>) };
    } catch {
      return DEFAULT_IDENTITY_PROFILE;
    }
  });
  const [traces, setTraces] = useState<TraceRecord[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_TRACES_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as TraceRecord[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [mcpTools, setMcpTools] = useState<McpToolDescriptor[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_MCP_KEY);
      if (!raw) return DEFAULT_MCP_TOOLS;
      const parsed = JSON.parse(raw) as McpToolDescriptor[];
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_MCP_TOOLS;
    } catch {
      return DEFAULT_MCP_TOOLS;
    }
  });

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_THEME_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);

  const [prompt, setPrompt] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [pendingApproval, setPendingApproval] = useState<{
    promptText: string;
    role: SpecialistRole;
    safety: SafetyCheckResult;
  } | null>(null);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceNotice, setVoiceNotice] = useState('');
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [feedbackByMsgId, setFeedbackByMsgId] = useState<Record<string, FeedbackRating>>({});
  const [perfectionistLevel, setPerfectionistLevel] = useState<PerfectionistLevel>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_PERFECTIONIST_KEY);
      if (raw === 'off' || raw === 'sharp' || raw === 'perfectionist') return raw;
      return 'perfectionist';
    } catch {
      return 'perfectionist';
    }
  });
  const [autoRouteEnabled, setAutoRouteEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_AUTO_ROUTE_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [briefPreviewOpen, setBriefPreviewOpen] = useState(false);
  const [briefOverride, setBriefOverride] = useState<string | null>(null);
  const [expandedBriefMsgIds, setExpandedBriefMsgIds] = useState<Record<string, boolean>>({});
  const [expandedSwarmMsgIds, setExpandedSwarmMsgIds] = useState<Record<string, boolean>>({});
  const clientRateLimiterRef = useRef(new SlidingWindowRateLimiter(20, 60_000));
  const failureBreakerRef = useRef(new FailureCircuitBreaker(3));
  const [stoppedTaskReasons, setStoppedTaskReasons] = useState<Record<string, string>>({});
  const [skills, setSkills] = useState<AgentSkill[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SKILLS_KEY);
      if (!raw) return DEFAULT_AGENT_SKILLS;
      const parsed = JSON.parse(raw) as AgentSkill[];
      if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_AGENT_SKILLS;
      const existingIds = new Set(parsed.map((s) => s.id));
      const newDefaults = DEFAULT_AGENT_SKILLS.filter((s) => !existingIds.has(s.id));
      return newDefaults.length > 0 ? [...parsed, ...newDefaults] : parsed;
    } catch {
      return DEFAULT_AGENT_SKILLS;
    }
  });
  const [enabledConnectorIds, setEnabledConnectorIds] = useState<LiveConnectorId[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_CONNECTORS_KEY);
      if (!raw) return ['github_search', 'wikipedia_summary', 'weather_forecast'];
      const parsed = JSON.parse(raw) as LiveConnectorId[];
      return Array.isArray(parsed) ? parsed : ['github_search', 'wikipedia_summary', 'weather_forecast'];
    } catch {
      return ['github_search', 'wikipedia_summary', 'weather_forecast'];
    }
  });
  const [savedDirectApps, setSavedDirectApps] = useState<SavedDirectApp[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_DIRECT_APPS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as SavedDirectApp[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [replyQrText, setReplyQrText] = useState<string | null>(null);
  const [pairedProviders, setPairedProviders] = useState<PairedProviderStatus[]>([]);
  const [oauthRedirectUri, setOauthRedirectUri] = useState('');
  const [localBridgeUrl, setLocalBridgeUrl] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_LOCAL_BRIDGE_KEY) || 'http://127.0.0.1:3001';
    } catch {
      return 'http://127.0.0.1:3001';
    }
  });
  const [localBridgeConnected, setLocalBridgeConnected] = useState(false);
  const [localBridgeUser, setLocalBridgeUser] = useState<string | null>(null);

  // Google Workspace direct 1-click OAuth state (token held strictly in memory)
  const [googleCheckingAuth, setGoogleCheckingAuth] = useState(true);
  const [googleSigningIn, setGoogleSigningIn] = useState(false);
  const [googleAuthError, setGoogleAuthError] = useState('');
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(null);
  const [googleUserEmail, setGoogleUserEmail] = useState<string | null>(null);
  const [googleUserName, setGoogleUserName] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = initGoogleWorkspaceAuth(
      (user, token) => {
        setGoogleUserEmail(user.email);
        setGoogleUserName(user.displayName);
        setGoogleAccessToken(token);
        setGoogleCheckingAuth(false);
      },
      () => {
        setGoogleUserEmail(null);
        setGoogleUserName(null);
        setGoogleAccessToken(null);
        setGoogleCheckingAuth(false);
      }
    );
    return unsubscribe;
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    setGoogleSigningIn(true);
    setGoogleAuthError('');
    try {
      const { user, accessToken } = await signInWithGoogleWorkspace();
      setGoogleUserEmail(user.email);
      setGoogleUserName(user.displayName);
      setGoogleAccessToken(accessToken);
    } catch (err) {
      setGoogleAuthError(
        err instanceof Error
          ? err.message
          : 'Sign-in was cancelled or blocked. Allow pop-ups and try again.'
      );
    } finally {
      setGoogleSigningIn(false);
    }
  }, []);

  const handleGoogleSignOut = useCallback(async () => {
    await signOutGoogleWorkspace();
    setGoogleUserEmail(null);
    setGoogleUserName(null);
    setGoogleAccessToken(null);
    setGoogleAuthError('');
  }, []);

  const refreshPairedStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/status', { credentials: 'include' });
      if (!res.ok) return;
      const data = (await res.json()) as {
        redirectUri?: string;
        providers?: PairedProviderStatus[];
      };
      if (typeof data.redirectUri === 'string') setOauthRedirectUri(data.redirectUri);
      if (Array.isArray(data.providers)) setPairedProviders(data.providers);
    } catch {
      // network offline or server restarting
    }
  }, []);

  useEffect(() => {
    void refreshPairedStatus();
  }, [refreshPairedStatus]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_LOCAL_BRIDGE_KEY, localBridgeUrl);
    } catch {
      // storage quota ignored
    }
  }, [localBridgeUrl]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const threadEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  // Sync theme class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      localStorage.setItem(STORAGE_THEME_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  // Persist tasks (strip large temporary base64 thumbnails if needed)
  useEffect(() => {
    try {
      const compact = tasks.map((t) => ({
        ...t,
        artifacts: t.artifacts.map((a) => ({
          ...a,
          renderedImageUrl: undefined,
        })),
      }));
      localStorage.setItem(STORAGE_TASKS_KEY, JSON.stringify(compact));
    } catch {
      // ignore quota limits
    }
  }, [tasks]);

  // Persist non-sensitive model config only
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MODEL_KEY, JSON.stringify(modelConfig));
    } catch {
      // ignore storage errors
    }
  }, [modelConfig]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MEMORY_KEY, JSON.stringify(memoryNotes));
    } catch {
      // ignore storage errors
    }
  }, [memoryNotes]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MEMORY_ENABLED_KEY, String(memoryEnabled));
    } catch {
      // ignore storage errors
    }
  }, [memoryEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_REMINDERS_KEY, JSON.stringify(reminders));
    } catch {
      // ignore storage errors
    }
  }, [reminders]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_IDENTITY_KEY, JSON.stringify(identity));
    } catch {
      // ignore storage errors
    }
  }, [identity]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_TRACES_KEY, JSON.stringify(traces.slice(0, 100)));
    } catch {
      // ignore storage errors
    }
  }, [traces]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_MCP_KEY, JSON.stringify(mcpTools));
    } catch {
      // ignore storage errors
    }
  }, [mcpTools]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_PERFECTIONIST_KEY, perfectionistLevel);
    } catch {
      // ignore storage errors
    }
  }, [perfectionistLevel]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SKILLS_KEY, JSON.stringify(skills));
    } catch {
      // ignore storage errors
    }
  }, [skills]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CONNECTORS_KEY, JSON.stringify(enabledConnectorIds));
    } catch {
      // ignore storage errors
    }
  }, [enabledConnectorIds]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DIRECT_APPS_KEY, JSON.stringify(savedDirectApps));
    } catch {
      // ignore storage errors
    }
  }, [savedDirectApps]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_AUTO_ROUTE_KEY, String(autoRouteEnabled));
    } catch {
      // ignore storage errors
    }
  }, [autoRouteEnabled]);

  const liveEnhancement = useMemo(
    () => enhancePromptAsPerfectionist(prompt, perfectionistLevel, attachments.length),
    [prompt, perfectionistLevel, attachments.length]
  );

  const liveAutoRoute = useMemo(
    () =>
      autoRouteEnabled
        ? planAutoRoute(prompt, {
            skills,
            googleConnected: Boolean(googleAccessToken),
            connectedPairedIds: pairedProviders.filter((p) => p.connected).map((p) => p.id),
            localBridgeConnected,
            attachmentCount: attachments.length,
          })
        : null,
    [autoRouteEnabled, prompt, skills, googleAccessToken, pairedProviders, localBridgeConnected, attachments.length]
  );

  const activeTask = useMemo(
    () => tasks.find((t) => t.id === activeTaskId) ?? null,
    [tasks, activeTaskId]
  );

  const allArtifacts = useMemo<Artifact[]>(
    () => tasks.flatMap((t) => t.artifacts),
    [tasks]
  );

  const engineLabel =
    modelConfig.mode === 'built-in'
      ? 'Built-in Engine'
      : modelConfig.mode === 'custom-direct'
        ? modelConfig.modelName || 'Local Model'
        : modelConfig.modelName || 'Hosted Model';

  const handleNewTask = () => {
    setActiveTaskId(null);
    setSelectedArtifactId(null);
    setView('workspace');
    setPrompt('');
    setAttachments([]);
    setMobileSidebarOpen(false);
    setMobilePreviewOpen(false);
  };

  const handleSelectTask = (task: AgentTask) => {
    setActiveTaskId(task.id);
    setSelectedArtifactId(task.artifacts[0]?.id ?? null);
    setView('workspace');
    setMobileSidebarOpen(false);
  };

  const handleDeleteTask = (taskId: string) => {
    setTasks((prev) => {
      const next = prev.filter((t) => t.id !== taskId);
      if (activeTaskId === taskId) {
        setActiveTaskId(next[0]?.id ?? null);
        setSelectedArtifactId(next[0]?.artifacts[0]?.id ?? null);
      }
      return next;
    });
  };

  const handleOpenArtifactFromLibrary = (artifact: Artifact) => {
    setActiveTaskId(artifact.taskId);
    setSelectedArtifactId(artifact.id);
    setView('workspace');
    setMobilePreviewOpen(true);
  };

  const handleUseStarterPrompt = (starterPrompt: string) => {
    setActiveTaskId(null);
    setSelectedArtifactId(null);
    setView('workspace');
    setPrompt(starterPrompt);
  };

  const runModelPrompt = useCallback(
    async (systemInstruction: string, userPrompt: string, signal?: AbortSignal): Promise<string> => {
      if (modelConfig.mode === 'custom-direct') {
        if (!modelConfig.baseUrl.trim() || !modelConfig.modelName.trim()) {
          throw new Error('Configure your Base URL and Model ID in Connect Model first.');
        }
        const url = buildChatCompletionsUrl(modelConfig.baseUrl);
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (memoryAuthToken.trim()) headers.Authorization = `Bearer ${memoryAuthToken.trim()}`;
        const upstream = await fetch(url, {
          method: 'POST',
          headers,
          signal,
          body: JSON.stringify({
            model: modelConfig.modelName.trim(),
            messages: [
              { role: 'system', content: systemInstruction },
              { role: 'user', content: userPrompt },
            ],
            temperature: 0.35,
          }),
        });
        if (!upstream.ok) {
          const errText = await upstream.text();
          throw new Error(`Local model error (${upstream.status}): ${errText.slice(0, 180)}`);
        }
        const data = (await upstream.json()) as {
          choices?: Array<{ message?: { content?: string }; text?: string }>;
          response?: string;
        };
        return data.choices?.[0]?.message?.content ?? data.choices?.[0]?.text ?? data.response ?? '';
      }

      const headers: Record<string, string> = {};
      if (modelConfig.mode === 'custom-relay' && memoryAuthToken.trim()) {
        headers.Authorization = `Bearer ${memoryAuthToken.trim()}`;
      }
      const response = await fetch('/api/agent/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal,
        body: JSON.stringify({
          mode: modelConfig.mode,
          messages: [{ role: 'user', content: userPrompt }],
          systemPrompt: systemInstruction,
          enableWebSearch: false,
          customEndpoint:
            modelConfig.mode === 'custom-relay'
              ? {
                  baseUrl: modelConfig.baseUrl,
                  modelName: modelConfig.modelName,
                  headers,
                }
              : undefined,
        }),
      });
      const data = (await response.json()) as { text?: string; error?: string };
      if (!response.ok) {
        throw new Error(data.error || `Model request failed (${response.status})`);
      }
      return data.text ?? '';
    },
    [modelConfig, memoryAuthToken]
  );

  const handleSendSynthesisToWorkspace = (title: string, markdown: string) => {
    const now = new Date().toISOString();
    const taskId = `task-swarm-${Date.now()}`;
    const slug =
      title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48) || 'swarm-report';
    const artId = `art-swarm-${Date.now()}`;
    const artifact: Artifact = {
      id: artId,
      type: 'document',
      title,
      filename: `${slug}.md`,
      content: markdown,
      meta: { language: 'markdown' },
      createdAt: now,
      taskId,
      taskTitle: title,
    };
    const newTask: AgentTask = {
      id: taskId,
      title,
      category: 'Agent Swarm',
      createdAt: now,
      updatedAt: now,
      status: 'completed',
      messages: [
        {
          id: `msg-swarm-${Date.now()}`,
          role: 'assistant',
          content: markdown,
          createdAt: now,
          artifactIds: [artId],
          modelLabel: `${engineLabel} · swarm`,
        },
      ],
      artifacts: [artifact],
    };
    setTasks((prev) => [newTask, ...prev]);
    setActiveTaskId(taskId);
    setSelectedArtifactId(artId);
    setView('workspace');
    setMobilePreviewOpen(true);
  };

  const handleSaveDesignArtifact = (payload: {
    type: ArtifactType;
    title: string;
    filename: string;
    content: string;
    width?: number;
    height?: number;
    duration?: number;
    fps?: number;
  }) => {
    const now = new Date().toISOString();
    const studioTaskId = 'task-design-studio';
    const studioTaskTitle = 'Design Studio Exports';
    const newArtifact: Artifact = {
      id: `art-ds-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: payload.type,
      title: payload.title,
      filename: payload.filename,
      content: payload.content,
      meta: {
        width: payload.width,
        height: payload.height,
        duration: payload.duration,
        fps: payload.fps,
        autoRender: true,
      },
      createdAt: now,
      taskId: studioTaskId,
      taskTitle: studioTaskTitle,
    };

    setTasks((prev) => {
      const existing = prev.find((t) => t.id === studioTaskId);
      if (existing) {
        return prev.map((t) =>
          t.id === studioTaskId
            ? {
                ...t,
                updatedAt: now,
                status: 'completed',
                artifacts: [newArtifact, ...t.artifacts],
              }
            : t
        );
      }
      const newTask: AgentTask = {
        id: studioTaskId,
        title: studioTaskTitle,
        category: 'Design Studio',
        createdAt: now,
        updatedAt: now,
        status: 'completed',
        messages: [
          {
            id: `msg-ds-${Date.now()}`,
            role: 'assistant',
            content: 'Deliverables created in Design Studio are collected here so you can preview, export, or revisit them anytime.',
            createdAt: now,
            modelLabel: 'Design Studio',
          },
        ],
        artifacts: [newArtifact],
      };
      return [newTask, ...prev];
    });
    setActiveTaskId(studioTaskId);
    setSelectedArtifactId(newArtifact.id);
  };

  const handleImageRendered = (artifactId: string, dataUrl: string) => {
    setTasks((prev) =>
      prev.map((task) => {
        if (!task.artifacts.some((a) => a.id === artifactId)) return task;
        return {
          ...task,
          artifacts: task.artifacts.map((a) =>
            a.id === artifactId && a.renderedImageUrl !== dataUrl
              ? { ...a, renderedImageUrl: dataUrl }
              : a
          ),
        };
      })
    );
  };

  const handleAddMemoryNote = (
    label: string,
    content: string,
    tier: MemoryTier = 'procedural',
    ttlDays?: number
  ) => {
    const now = new Date().toISOString();
    const expiresAt =
      ttlDays && ttlDays > 0 ? new Date(Date.now() + ttlDays * 86_400_000).toISOString() : undefined;
    setMemoryNotes((prev) => [
      { id: `mem-${Date.now()}`, label, content, tier, enabled: true, expiresAt, updatedAt: now },
      ...prev,
    ]);
  };

  const handleUpdateMemoryNote = (
    id: string,
    label: string,
    content: string,
    tier: MemoryTier
  ) => {
    const now = new Date().toISOString();
    setMemoryNotes((prev) =>
      prev.map((n) => (n.id === id ? { ...n, label, content, tier, updatedAt: now } : n))
    );
  };

  const handleToggleMemoryNote = (id: string) => {
    setMemoryNotes((prev) => prev.map((n) => (n.id === id ? { ...n, enabled: !n.enabled } : n)));
  };

  const handleDeleteMemoryNote = (id: string) => {
    setMemoryNotes((prev) => prev.filter((n) => n.id !== id));
  };

  const handlePruneExpiredMemory = () => {
    setMemoryNotes((prev) => pruneExpiredMemories(prev).active);
  };

  const handleClearAllMemory = () => {
    setMemoryNotes([]);
    setMemoryEnabled(false);
  };

  const handleAddReminder = (
    title: string,
    dueAt: string,
    cadence: ReminderCadence,
    reminderPrompt?: string
  ) => {
    setReminders((prev) => [
      {
        id: `rem-${Date.now()}`,
        title,
        dueAt,
        cadence,
        prompt: reminderPrompt,
        completed: false,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
  };

  const handleToggleReminder = (id: string) => {
    setReminders((prev) => prev.map((r) => (r.id === id ? { ...r, completed: !r.completed } : r)));
  };

  const handleDeleteReminder = (id: string) => {
    setReminders((prev) => prev.filter((r) => r.id !== id));
  };

  const handleRunReminder = (reminder: ReminderItem) => {
    if (!reminder.prompt) return;
    setActiveTaskId(null);
    setSelectedArtifactId(null);
    setView('workspace');
    setPrompt(reminder.prompt);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (!files.length) return;
    const loaded: Attachment[] = [];

    for (const file of files.slice(0, 4)) {
      const lower = file.name.toLowerCase();
      let textContent: string | undefined;
      let dataUrl: string | undefined;

      if (file.type.startsWith('image/') && /\.(png|jpg|jpeg|webp)$/i.test(lower)) {
        dataUrl = await new Promise<string | undefined>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : undefined);
          reader.onerror = () => resolve(undefined);
          reader.readAsDataURL(file);
        });
      } else if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        try {
          const buf = await file.arrayBuffer();
          const wb = XLSX.read(buf, { type: 'array' });
          const firstSheet = wb.Sheets[wb.SheetNames[0]];
          textContent = XLSX.utils.sheet_to_csv(firstSheet).slice(0, 24_000);
        } catch {
          textContent = '(Unable to parse Excel workbook)';
        }
      } else if (
        file.type.startsWith('text/') ||
        /\.(csv|tsv|json|md|py|js|ts|html|css|txt)$/i.test(lower)
      ) {
        textContent = (await file.text()).slice(0, 24_000);
      }

      loaded.push({
        id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        textContent,
        dataUrl,
      });
    }

    setAttachments((prev) => [...prev, ...loaded]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleToggleVoiceInput = () => {
    if (voiceListening) {
      recognitionRef.current?.stop();
      setVoiceListening(false);
      return;
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        continuous: boolean;
        interimResults: boolean;
        lang: string;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceNotice('Voice input is not supported in this browser; please type your task instead.');
      return;
    }
    // Barge-in: stop speaking when user starts voice input
    if (typeof window.speechSynthesis !== 'undefined') {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
    }
    setVoiceNotice('');
    const rec = new SpeechRec();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = 'en-US';
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript ?? '';
      if (transcript) {
        setPrompt((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    rec.onerror = () => {
      setVoiceListening(false);
      setVoiceNotice('Microphone unavailable or permission denied.');
    };
    rec.onend = () => setVoiceListening(false);
    recognitionRef.current = rec;
    setVoiceListening(true);
    rec.start();
  };

  const handleSpeakMessage = (msgId: string, text: string) => {
    if (typeof window.speechSynthesis === 'undefined') {
      setVoiceNotice('Speech synthesis is unavailable in this browser.');
      return;
    }
    if (speakingMsgId === msgId) {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.replace(/[#`*]/g, '').slice(0, 1200));
    utter.onend = () => setSpeakingMsgId(null);
    utter.onerror = () => setSpeakingMsgId(null);
    setSpeakingMsgId(msgId);
    window.speechSynthesis.speak(utter);
  };

  const handleInterruptRun = () => {
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    if (typeof window.speechSynthesis !== 'undefined') {
      window.speechSynthesis.cancel();
      setSpeakingMsgId(null);
    }
    setSubmitting(false);
  };

  const handleFeedback = (msgId: string, rating: FeedbackRating) => {
    setFeedbackByMsgId((prev) => ({ ...prev, [msgId]: rating }));
    setTraces((prev) =>
      prev.map((t) => (t.id === msgId ? { ...t, feedback: rating } : t))
    );
  };

  const handleRollbackLastTurn = () => {
    if (!activeTaskId || submitting) return;
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== activeTaskId || t.messages.length < 2) return t;
        const lastAssistant = t.messages[t.messages.length - 1];
        const removedArtifactIds = new Set(lastAssistant?.artifactIds ?? []);
        return {
          ...t,
          status: 'idle',
          updatedAt: new Date().toISOString(),
          messages: t.messages.slice(0, -2),
          artifacts: t.artifacts.filter((a) => !removedArtifactIds.has(a.id)),
        };
      })
    );
  };

  const handleResetStoppedTask = (taskId: string) => {
    failureBreakerRef.current.reset(taskId);
    setStoppedTaskReasons((prev) => {
      const next = { ...prev };
      delete next[taskId];
      return next;
    });
    setVoiceNotice('');
  };

  const runAgent = async (overridePrompt?: string, bypassApproval = false) => {
    const text = (overridePrompt ?? prompt).trim();
    if (!text || submitting) return;

    // Stop immediately if this task already tripped the >3 consecutive failures circuit breaker.
    const currentTaskKey = activeTaskId ?? 'new-task';
    if (activeTaskId && stoppedTaskReasons[activeTaskId]) {
      setVoiceNotice(
        'This task is paused after failing more than 3 times. Click "Reset & Unlock" above the prompt box to continue.'
      );
      return;
    }

    // Client-side sliding-window rate limit (max 20 task runs / minute).
    const rateCheck = clientRateLimiterRef.current.check('workspace');
    if (!rateCheck.allowed) {
      setVoiceNotice(
        `Rate limit reached (max 20 runs/min). Please wait ${rateCheck.retryAfterSec}s before running again.`
      );
      return;
    }

    const safety = inspectUserInput(text);
    const role = selectSpecialistRole(text);
    const now = new Date().toISOString();

    if (safety.blocked) {
      const blockedId = `msg-b-${Date.now()}`;
      setTraces((prev) => [
        {
          id: blockedId,
          timestamp: now,
          model: engineLabel,
          role,
          latencyMs: 0,
          status: 'blocked',
          safetyFlag: safety.findings.map((f) => f.code).join(','),
          approxTokens: Math.ceil(text.length / 4),
          artifactCount: 0,
        },
        ...prev,
      ]);
      setVoiceNotice(
        `Safety guard blocked this prompt (risk ${safety.riskScore}/100): ${safety.findings.map((f) => f.message).join(' ')}`
      );
      return;
    }

    if (safety.requiresApproval && !bypassApproval) {
      setPendingApproval({ promptText: text, role, safety });
      return;
    }

    setPendingApproval(null);
    setVoiceNotice('');
    const runStartMs = Date.now();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    let targetTaskId = activeTaskId;
    let taskTitle = activeTask?.title ?? (text.length > 52 ? `${text.slice(0, 52).trim()}…` : text);

    const attachmentContext = attachments
      .map((att) =>
        att.textContent
          ? `\n\n${fenceUntrustedData(att.name, att.textContent)}`
          : `\n\n[Attached binary file: ${att.name} (${att.mimeType})]`
      )
      .join('');

    const enhancement = enhancePromptAsPerfectionist(
      safety.sanitizedText,
      perfectionistLevel,
      attachments.length
    );
    const manualBrief = overridePrompt ? null : briefOverride?.trim() || null;
    if (manualBrief) {
      const briefSafety = inspectUserInput(manualBrief);
      if (briefSafety.blocked) {
        setVoiceNotice(
          `Safety guard blocked the edited brief (risk ${briefSafety.riskScore}/100): ${briefSafety.findings.map((f) => f.message).join(' ')}`
        );
        return;
      }
    }
    const upgradedCommand = manualBrief || enhancement.enhanced;
    const effectiveLevel: PerfectionistLevel = manualBrief ? 'perfectionist' : enhancement.level;
    const autoPlan = autoRouteEnabled
      ? planAutoRoute(text, {
          skills,
          googleConnected: Boolean(googleAccessToken),
          connectedPairedIds: pairedProviders.filter((p) => p.connected).map((p) => p.id),
          localBridgeConnected,
          attachmentCount: attachments.length,
        })
      : null;
    const fullUserContent = `${upgradedCommand}${attachmentContext}`;

    const userMsg: AgentMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: text,
      sentPrompt: effectiveLevel !== 'off' && upgradedCommand !== text ? upgradedCommand : undefined,
      perfectionistLevel: effectiveLevel,
      createdAt: now,
      attachments: attachments.length ? [...attachments] : undefined,
    };

    const assistantMsgId = `msg-a-${Date.now() + 1}`;
    const roleLabel = ROLE_POLICIES[role].title;
    const liveSteps: ExecutionStep[] = [
      {
        id: `${assistantMsgId}-s1`,
        label:
          autoPlan?.hasMatches
            ? `Auto-selected: ${autoPlan.summary}`
            : effectiveLevel === 'off'
              ? `Assigned ${roleLabel} role & checked safety`
              : `Upgraded command (${effectiveLevel} · ${enhancement.domainLabel}) & assigned ${roleLabel}`,
        status: 'running',
      },
      { id: `${assistantMsgId}-s2`, label: `Generating response via ${engineLabel}`, status: 'pending' },
      { id: `${assistantMsgId}-s3`, label: 'Auto-rendering code & running reflection check', status: 'pending' },
    ];

    const pendingAssistant: AgentMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      createdAt: now,
      steps: liveSteps,
      modelLabel: engineLabel,
    };

    const priorMessages =
      activeTask?.messages.map((m) => ({
        role: m.role,
        content: m.content,
      })) ?? [];

    if (!targetTaskId) {
      targetTaskId = `task-${Date.now()}`;
      const newTask: AgentTask = {
        id: targetTaskId,
        title: taskTitle,
        category: 'Custom Task',
        createdAt: now,
        updatedAt: now,
        status: 'running',
        messages: [userMsg, pendingAssistant],
        artifacts: [],
      };
      setTasks((prev) => [newTask, ...prev]);
      setActiveTaskId(targetTaskId);
    } else {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === targetTaskId
            ? {
                ...t,
                updatedAt: now,
                status: 'running',
                messages: [...t.messages, userMsg, pendingAssistant],
              }
            : t
        )
      );
    }

    setPrompt('');
    setBriefOverride(null);
    setBriefPreviewOpen(false);
    setAttachments([]);
    setSubmitting(true);
    setView('workspace');

    setTimeout(() => threadEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);

    const attachedImages = attachments
      .filter((att) => Boolean(att.dataUrl))
      .map((att) => ({
        mimeType: att.mimeType,
        dataUrl: att.dataUrl as string,
      }));

    const requestMessages = [
      ...priorMessages.map((m) => ({ ...m, images: undefined as Array<{ mimeType: string; dataUrl: string }> | undefined })),
      {
        role: 'user' as const,
        content: fullUserContent,
        images: attachedImages.length ? attachedImages : undefined,
      },
    ];

    try {
      // Advance step indicator
      setTasks((prev) =>
        prev.map((t) =>
          t.id === targetTaskId
            ? {
                ...t,
                messages: t.messages.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        steps: [
                          { ...liveSteps[0], status: 'completed' },
                          { ...liveSteps[1], status: 'running' },
                          liveSteps[2],
                        ],
                      }
                    : m
                ),
              }
            : t
        )
      );

      // Auto-fetch safe read-only live APIs/connectors when the Auto-Router detects a match
      let autoFetchedContext = '';
      const executedApiLabels: string[] = [];
      if (autoPlan && autoPlan.apiCalls.length > 0) {
        const fetchedResults = await Promise.allSettled(
          autoPlan.apiCalls.map(async (call) => {
            if (call.kind === 'connector') {
              const r = await fetch('/api/connectors/run', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: controller.signal,
                body: JSON.stringify({ connectorId: call.id, input: call.input }),
              });
              const data = (await r.json()) as Record<string, unknown>;
              if (!r.ok || data.error) return null;
              return {
                label: call.label,
                content: JSON.stringify(
                  { summary: data.summary, items: data.items, data: data.data },
                  null,
                  2
                ).slice(0, 3200),
              };
            }
            const r = await fetch('/api/public-apis/proxy', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: controller.signal,
              body: JSON.stringify({ url: call.url }),
            });
            const data = (await r.json()) as { ok?: boolean; body?: string; finalUrl?: string };
            if (!r.ok || !data.ok || !data.body) return null;
            return {
              label: call.label,
              content: data.body.slice(0, 3200),
            };
          })
        );
        const blocks: string[] = [];
        for (const item of fetchedResults) {
          if (item.status === 'fulfilled' && item.value) {
            executedApiLabels.push(item.value.label);
            blocks.push(fenceUntrustedData(`live-api:${item.value.label}`, item.value.content));
          }
        }
        if (blocks.length > 0) {
          autoFetchedContext = `\n\n${blocks.join('\n\n')}`;
        }
      }

      const finalRequestMessages = autoFetchedContext
        ? requestMessages.map((m, idx) =>
            idx === requestMessages.length - 1
              ? { ...m, content: `${m.content}${autoFetchedContext}` }
              : m
          )
        : requestMessages;

      let rawReply = '';
      let citations: Citation[] = [];
      let usedModelLabel = engineLabel;

      const basePrompt = modelConfig.systemPromptOverride.trim() || UNIVERSAL_AGENT_SYSTEM_PROMPT;
      const memorySection = buildMemoryPromptSection(memoryEnabled, memoryNotes, identity, text);
      const skillsSection = buildActiveSkillsPromptSection(skills, enabledConnectorIds);
      const autoSkillsSection = autoPlan
        ? buildAutoMatchedSkillsPrompt(
            autoPlan,
            new Set(skills.filter((s) => s.enabled).map((s) => s.id))
          )
        : '';
      const directAppsSection = buildPromptDirectAppsSection(savedDirectApps);
      const pairedAppsSection = buildPairedAppsPromptSection(pairedProviders, localBridgeConnected);
      const googleSection = buildGoogleWorkspacePromptSection(
        Boolean(googleAccessToken),
        googleUserEmail
      );
      const roleSection = `\n\nACTIVE SPECIALIST ROLE: ${ROLE_POLICIES[role].title} — Allowed permissions: ${ROLE_POLICIES[role].allowedPermissions.join(', ')}.`;
      const systemPrompt = `${basePrompt}${roleSection}${skillsSection}${autoSkillsSection}${directAppsSection}${pairedAppsSection}${googleSection}${memorySection}`;

      // Automatically deploy a right-sized multi-agent team when the task benefits from parallel specialists
      let autoSwarmReports: Array<{ id: string; role: string; division: string; output: string }> | undefined;
      let synthesisUserPrompt: string | null = null;
      let deployedCountLabel = '';

      if (autoPlan && autoPlan.recommendedAgentCount >= 2) {
        const plannedTeam = buildSwarmPlan(text, autoPlan.recommendedAgentCount);
        const specialists = plannedTeam.slice(0, -1);
        let doneCount = 0;
        let failedWorkers = 0;
        let abortedByCircuitBreaker = false;
        const updateSwarmStep = (label: string) => {
          setTasks((prev) =>
            prev.map((t) =>
              t.id === targetTaskId
                ? {
                    ...t,
                    messages: t.messages.map((m) =>
                      m.id === assistantMsgId
                        ? {
                            ...m,
                            steps: [
                              { ...liveSteps[0], status: 'completed' },
                              { ...liveSteps[1], status: 'running', label },
                              liveSteps[2],
                            ],
                          }
                        : m
                    ),
                  }
                : t
            )
          );
        };

        updateSwarmStep(
          `Deploying ${plannedTeam.length} specialist agents automatically (0/${specialists.length} workers done)…`
        );

        await runWithBoundedConcurrency(
          specialists,
          specialists.length <= 4 ? specialists.length : 4,
          async (agent) => {
            if (controller.signal.aborted) return;
            agent.status = 'running';
            const startedAt = Date.now();
            try {
              const agentSystem = `You are ${agent.id} (${agent.role}, ${agent.division}). Give focused, concrete, zero-fluff findings in 120–220 words.${autoSkillsSection}`;
              const agentPrompt = autoFetchedContext
                ? `${agent.prompt}\n${autoFetchedContext}`
                : agent.prompt;
              const output = await runModelPrompt(agentSystem, agentPrompt, controller.signal);
              agent.output = output.trim();
              agent.status = 'completed';
            } catch (err) {
              if (controller.signal.aborted) {
                agent.status = 'cancelled';
                return;
              }
              agent.status = 'failed';
              agent.error = err instanceof Error ? err.message : 'Agent run failed';
              failedWorkers += 1;
              if (failedWorkers > 3 && !abortedByCircuitBreaker) {
                abortedByCircuitBreaker = true;
                controller.abort();
              }
            } finally {
              agent.durationMs = Date.now() - startedAt;
              doneCount += 1;
              if (!abortedByCircuitBreaker) {
                updateSwarmStep(
                  `Deploying ${plannedTeam.length} specialist agents automatically (${doneCount}/${specialists.length} workers done)…`
                );
              }
            }
          },
          controller.signal
        );

        if (abortedByCircuitBreaker) {
          throw new Error(
            `Auto-stopped specialist team after ${failedWorkers} agent failures (more than 3 failed).`
          );
        }

        if (controller.signal.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }

        const completedSpecialists = specialists.filter(
          (a) => a.status === 'completed' && a.output?.trim()
        );
        if (completedSpecialists.length > 0) {
          autoSwarmReports = completedSpecialists.map((a) => ({
            id: a.id,
            role: a.role,
            division: a.division,
            output: a.output ?? '',
          }));
          deployedCountLabel = `${completedSpecialists.length + 1}/${plannedTeam.length} agents`;
          synthesisUserPrompt = `${buildSynthesisPrompt(text, plannedTeam)}${autoFetchedContext}`;
          updateSwarmStep(
            `Synthesizing final deliverable from ${completedSpecialists.length} specialist agents…`
          );
        }
      }

      const outgoingMessages = synthesisUserPrompt
        ? [{ role: 'user' as const, content: synthesisUserPrompt }]
        : finalRequestMessages;

      if (modelConfig.mode === 'custom-direct') {
        if (!modelConfig.baseUrl.trim() || !modelConfig.modelName.trim()) {
          throw new Error('Please configure your Base URL and Model ID in Connect Model.');
        }
        const url = buildChatCompletionsUrl(modelConfig.baseUrl);
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (memoryAuthToken.trim()) {
          headers.Authorization = `Bearer ${memoryAuthToken.trim()}`;
        }
        const formattedMessages = [
          { role: 'system', content: systemPrompt },
          ...outgoingMessages.map((m) =>
            'images' in m && m.images && m.images.length > 0
              ? {
                  role: m.role,
                  content: [
                    { type: 'text', text: m.content },
                    ...m.images.map((img) => ({ type: 'image_url', image_url: { url: img.dataUrl } })),
                  ],
                }
              : { role: m.role, content: m.content }
          ),
        ];
        const upstream = await fetch(url, {
          method: 'POST',
          headers,
          signal: controller.signal,
          body: JSON.stringify({
            model: modelConfig.modelName.trim(),
            messages: formattedMessages,
            temperature: 0.4,
          }),
        });
        if (!upstream.ok) {
          const errText = await upstream.text();
          throw new Error(`Local model error (${upstream.status}): ${errText.slice(0, 220)}`);
        }
        const data = (await upstream.json()) as {
          choices?: Array<{ message?: { content?: string }; text?: string }>;
          response?: string;
        };
        rawReply =
          data.choices?.[0]?.message?.content ??
          data.choices?.[0]?.text ??
          data.response ??
          '';
        usedModelLabel = `${modelConfig.modelName} · local`;
      } else {
        const headers: Record<string, string> = {};
        if (modelConfig.mode === 'custom-relay' && memoryAuthToken.trim()) {
          headers.Authorization = `Bearer ${memoryAuthToken.trim()}`;
        }
        const response = await fetch('/api/agent/run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            mode: modelConfig.mode,
            messages: outgoingMessages,
            systemPrompt,
            enableWebSearch:
              modelConfig.enableWebSearch || Boolean(autoPlan?.shouldEnableWebSearch),
            customEndpoint:
              modelConfig.mode === 'custom-relay'
                ? {
                    baseUrl: modelConfig.baseUrl,
                    modelName: modelConfig.modelName,
                    headers,
                  }
                : undefined,
          }),
        });
        const data = (await response.json()) as {
          text?: string;
          citations?: Citation[];
          model?: string;
          error?: string;
        };
        if (!response.ok) {
          throw new Error(data.error || `Server error (${response.status})`);
        }
        rawReply = data.text ?? '';
        citations = Array.isArray(data.citations) ? data.citations : [];
        usedModelLabel =
          modelConfig.mode === 'built-in'
            ? 'Built-in Engine'
            : `${data.model || modelConfig.modelName} · relay`;
      }

      const parsed = parseAgentOutput(rawReply, targetTaskId, taskTitle, new Date().toISOString());
      const honesty = checkAssistantOutputHonesty(parsed.prose || rawReply);
      const reflectionNote = buildReflectionNote(text, parsed.artifacts.length, safety.riskScore);
      const finalSteps: ExecutionStep[] =
        parsed.steps.length > 0
          ? [
              ...parsed.steps,
              {
                id: `${assistantMsgId}-reflect`,
                label: honesty.compliant ? `Reflection: ${reflectionNote}` : honesty.warning!,
                status: honesty.compliant ? 'completed' : 'error',
              },
            ]
          : [
              { id: `${assistantMsgId}-f1`, label: `Assigned ${ROLE_POLICIES[role].title} role`, status: 'completed' },
              {
                id: `${assistantMsgId}-f2`,
                label: `Reflection: ${reflectionNote}`,
                status: honesty.compliant ? 'completed' : 'error',
              },
            ];

      const latencyMs = Date.now() - runStartMs;
      setTraces((prev) => [
        {
          id: assistantMsgId,
          timestamp: new Date().toISOString(),
          model: usedModelLabel,
          role,
          latencyMs,
          status: 'ok',
          safetyFlag: safety.findings.length > 0 ? safety.findings.map((f) => f.code).join(',') : undefined,
          approxTokens: Math.ceil((text.length + rawReply.length) / 4),
          artifactCount: parsed.artifacts.length,
        },
        ...prev,
      ]);

      setTasks((prev) =>
        prev.map((t) =>
          t.id === targetTaskId
            ? {
                ...t,
                status: 'completed',
                updatedAt: new Date().toISOString(),
                artifacts: [...t.artifacts, ...parsed.artifacts],
                messages: t.messages.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        content:
                          parsed.prose ||
                          (parsed.artifacts.length > 0
                            ? `Generated ${parsed.artifacts.length} deliverable${parsed.artifacts.length === 1 ? '' : 's'}. Review and export them in the preview panel.`
                            : rawReply),
                        steps: finalSteps,
                        artifactIds: parsed.artifacts.map((a) => a.id),
                        citations: citations.length ? citations : undefined,
                        modelLabel: deployedCountLabel
                          ? `${usedModelLabel} · ${deployedCountLabel}`
                          : `${usedModelLabel} · ${ROLE_POLICIES[role].title}`,
                        autoRouteSummary:
                          autoPlan?.hasMatches
                            ? [
                                deployedCountLabel ? `Deployed ${deployedCountLabel}` : null,
                                ...executedApiLabels,
                                ...autoPlan.matchedSkills
                                  .slice(0, 2)
                                  .map((s) => s.name.replace(/\s*\([^)]*\)/g, '')),
                              ]
                                .filter(Boolean)
                                .join(' · ') || autoPlan.summary
                            : undefined,
                        suggestedStudio: autoPlan?.suggestedStudio ?? undefined,
                        autoSwarmReports,
                      }
                    : m
                ),
              }
            : t
        )
      );

      // Reset consecutive failure counter on any successful completion
      failureBreakerRef.current.recordSuccess(targetTaskId);
      failureBreakerRef.current.recordSuccess(currentTaskKey);
      setStoppedTaskReasons((prev) => {
        if (!prev[targetTaskId]) return prev;
        const next = { ...prev };
        delete next[targetTaskId];
        return next;
      });

      if (parsed.artifacts.length > 0 && modelConfig.autoRenderMedia) {
        setSelectedArtifactId(parsed.artifacts[0].id);
        setMobilePreviewOpen(true);
      }
    } catch (err) {
      const isCancelled = err instanceof DOMException && err.name === 'AbortError';
      const errorText = isCancelled
        ? 'Task cancelled by user.'
        : err instanceof Error
          ? err.message
          : 'Something went wrong while running this task.';

      // Record failure in the >3 consecutive failures circuit breaker (skip manual cancels).
      const failureResult =
        !isCancelled && targetTaskId
          ? failureBreakerRef.current.recordFailure(targetTaskId)
          : null;
      const autoStopMessage = failureResult?.stopped
        ? buildAutoStopNotice(failureResult.failures, failureResult.maxAllowedBeforeStop, errorText)
        : '';
      if (failureResult?.stopped && targetTaskId) {
        setStoppedTaskReasons((prev) => ({
          ...prev,
          [targetTaskId!]: errorText,
        }));
      }

      setTraces((prev) => [
        {
          id: assistantMsgId,
          timestamp: new Date().toISOString(),
          model: engineLabel,
          role,
          latencyMs: Date.now() - runStartMs,
          status: isCancelled ? 'cancelled' : 'error',
          approxTokens: Math.ceil(text.length / 4),
          artifactCount: 0,
        },
        ...prev,
      ]);
      setTasks((prev) =>
        prev.map((t) =>
          t.id === targetTaskId
            ? {
                ...t,
                status: isCancelled ? 'idle' : 'error',
                updatedAt: new Date().toISOString(),
                messages: t.messages.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        error:
                          failureResult && !failureResult.stopped
                            ? `${errorText} (Failure ${failureResult.failures} of ${failureResult.maxAllowedBeforeStop} before auto-stop)`
                            : errorText,
                        content: autoStopMessage || m.content,
                        steps: [
                          { ...liveSteps[0], status: 'completed' },
                          {
                            ...liveSteps[1],
                            status: 'error',
                            label: failureResult?.stopped
                              ? `Auto-stopped after ${failureResult.failures} failed attempts`
                              : liveSteps[1].label,
                            detail: errorText,
                          },
                        ],
                      }
                    : m
                ),
              }
            : t
        )
      );
    } finally {
      abortControllerRef.current = null;
      setSubmitting(false);
      setTimeout(() => threadEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    }
  };

  return (
    <div className="h-screen w-full flex bg-zinc-50 dark:bg-[#0B0D11] text-zinc-900 dark:text-zinc-100 overflow-hidden">
      {/* Mobile Sidebar Backdrop */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-[264px] shrink-0 flex flex-col bg-white/95 dark:bg-[#0D1016] border-r border-zinc-200/80 dark:border-zinc-800/80 transition-transform duration-200 ${
          mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="flex items-center justify-between px-4 h-14 border-b border-zinc-200/70 dark:border-zinc-800/70 shrink-0">
          <button
            type="button"
            onClick={handleNewTask}
            className="inline-flex items-center gap-2.5 text-[15px] font-display font-bold tracking-tight text-zinc-900 dark:text-zinc-50 whitespace-nowrap"
          >
            <span className="w-7 h-7 rounded-lg bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 inline-flex items-center justify-center shadow-xs">
              <Sparkles className="w-3.5 h-3.5" />
            </span>
            Atelier Agent
          </button>
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            aria-label="Close navigation sidebar"
            className="lg:hidden w-8 h-8 inline-flex items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-200 dark:hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-3 space-y-1 shrink-0">
          <button
            type="button"
            onClick={handleNewTask}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-xl shadow-xs hover:bg-zinc-800 dark:hover:bg-white transition-all"
          >
            <Plus className="w-3.5 h-3.5" />
            New Task
          </button>

          <nav className="pt-2 space-y-0.5" aria-label="Workspace sections">
            {(
              [
                { id: 'workspace' as const, label: 'Workspace', icon: MessageSquare },
                { id: 'browser' as const, label: 'Agent Browser', icon: Globe },
                { id: 'sculta' as const, label: 'Sculta 3D', icon: Box },
                { id: 'swarm' as const, label: 'Agent Swarm', icon: Layers, count: 100 },
                { id: 'sandbox' as const, label: 'Code Sandbox', icon: TerminalSquare },
                { id: 'design' as const, label: 'Design Studio', icon: Palette },
                {
                  id: 'extensions' as const,
                  label: 'Extensions',
                  icon: Blocks,
                  count:
                    pairedProviders.filter((p) => p.connected).length +
                    (localBridgeConnected ? 1 : 0) +
                    (googleAccessToken ? 1 : 0) +
                    skills.filter((s) => s.enabled).length,
                },
                { id: 'library' as const, label: 'Deliverables', icon: FolderOpen, count: allArtifacts.length },
                { id: 'capabilities' as const, label: 'Capabilities', icon: Compass },
                {
                  id: 'memory' as const,
                  label: 'Memory & Identity',
                  icon: BookmarkCheck,
                  count: memoryEnabled ? memoryNotes.filter((n) => n.enabled).length : undefined,
                },
                {
                  id: 'system' as const,
                  label: 'System & Safety',
                  icon: ShieldCheck,
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setView(item.id);
                    setMobileSidebarOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 text-xs font-medium rounded-lg transition-all ${
                    active
                      ? 'bg-zinc-100 dark:bg-zinc-800/90 text-zinc-900 dark:text-zinc-50 shadow-2xs ring-1 ring-zinc-200/80 dark:ring-zinc-700/70'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100/70 dark:hover:bg-zinc-900 hover:text-zinc-900 dark:hover:text-zinc-200'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5 whitespace-nowrap truncate">
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-blue-600 dark:text-blue-400' : ''}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {'count' in item && item.count !== undefined && (
                    <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Task History */}
        <div className="flex-1 min-h-0 flex flex-col border-t border-zinc-200/80 dark:border-zinc-800/80">
          <div className="px-4 pt-3 pb-1.5 text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
            Recent Tasks
          </div>
          <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-0.5">
            {tasks.map((task) => {
              const selected = view === 'workspace' && activeTaskId === task.id;
              return (
                <div
                  key={task.id}
                  className={`group flex items-center gap-1 rounded-md px-2 py-1.5 transition-colors ${
                    selected
                      ? 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xs'
                      : 'border border-transparent hover:bg-zinc-200/50 dark:hover:bg-zinc-900'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleSelectTask(task)}
                    className="flex-1 min-w-0 text-left"
                  >
                    <div className="text-xs font-medium text-zinc-800 dark:text-zinc-200 truncate">
                      {task.title}
                    </div>
                    <div className="text-[10px] text-zinc-500 truncate mt-0.5 tabular-nums">
                      {task.artifacts.length} file{task.artifacts.length === 1 ? '' : 's'}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteTask(task.id)}
                    aria-label={`Delete task ${task.title}`}
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 w-6 h-6 inline-flex items-center justify-center rounded text-zinc-400 hover:text-red-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-opacity shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Model Connector Trigger */}
        <div className="p-3 border-t border-zinc-200/70 dark:border-zinc-800/70 shrink-0">
          <button
            type="button"
            onClick={() => setConnectorOpen(true)}
            className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left rounded-xl bg-zinc-50 dark:bg-zinc-900/80 border border-zinc-200/90 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 hover:shadow-2xs transition-all"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider font-semibold text-zinc-500 dark:text-zinc-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                Active model
              </div>
              <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate mt-0.5">
                {engineLabel}
              </div>
            </div>
            <Settings2 className="w-4 h-4 text-zinc-400 shrink-0" />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar */}
        <header className="h-14 px-4 sm:px-6 border-b border-zinc-200/80 dark:border-zinc-800/70 bg-white/85 dark:bg-[#0B0D12]/85 backdrop-blur-md flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation sidebar"
              className="lg:hidden w-8 h-8 inline-flex items-center justify-center rounded-md text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
            <div className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
              {view === 'browser'
                ? 'Agent Browser — AI Web Studio'
                : view === 'sculta'
                  ? 'Sculta 3D Studio (Rust WASM CAD)'
                  : view === 'swarm'
                    ? 'Agent Swarm Studio (1–100 Agents)'
                  : view === 'sandbox'
                    ? 'Code Sandbox Studio'
                  : view === 'design'
                  ? 'Design Studio'
                  : view === 'extensions'
                  ? 'Extensions Hub'
                  : view === 'library'
                    ? 'Deliverables Library'
                    : view === 'capabilities'
                      ? 'Capabilities Guide'
                      : view === 'memory'
                        ? 'Memory, Identity & Reminders'
                        : view === 'system'
                          ? 'System, Stack & Safety'
                          : activeTask
                            ? activeTask.title
                            : 'New Agent Task'}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className="w-8 h-8 inline-flex items-center justify-center rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {view === 'workspace' && activeTask && activeTask.artifacts.length > 0 && (
              <button
                type="button"
                onClick={() => setMobilePreviewOpen((o) => !o)}
                aria-label="Toggle deliverables preview panel"
                className="xl:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-zinc-200 dark:border-zinc-800 rounded-md hover:bg-zinc-100 dark:hover:bg-zinc-800 whitespace-nowrap"
              >
                <PanelRight className="w-3.5 h-3.5" />
                Preview ({activeTask.artifacts.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setConnectorOpen(true)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-100 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors shadow-2xs whitespace-nowrap shrink-0"
            >
              Connect Model
            </button>
          </div>
        </header>

        {/* Body */}
        <main className="flex-1 min-h-0 overflow-hidden">
          {view === 'browser' ? (
            <AgentBrowserView
              activeModelLabel={engineLabel}
              onRunModelPrompt={runModelPrompt}
              onSendToWorkspace={handleSendSynthesisToWorkspace}
            />
          ) : view === 'sculta' ? (
            <ScultaStudioView
              activeModelLabel={engineLabel}
              onRunModelPrompt={runModelPrompt}
              onSendToWorkspace={handleSendSynthesisToWorkspace}
            />
          ) : view === 'swarm' ? (
            <SwarmStudioView
              activeModelLabel={engineLabel}
              onRunModelPrompt={runModelPrompt}
              onSendSynthesisToWorkspace={handleSendSynthesisToWorkspace}
            />
          ) : view === 'sandbox' ? (
            <SandboxStudioView
              activeModelLabel={engineLabel}
              onRunModelPrompt={runModelPrompt}
              onSaveArtifact={handleSaveDesignArtifact}
            />
          ) : view === 'design' ? (
            <DesignStudioView
              onSaveArtifact={handleSaveDesignArtifact}
              onUsePrompt={handleUseStarterPrompt}
            />
          ) : view === 'extensions' ? (
            <ExtensionsHubView
              enabledConnectorIds={enabledConnectorIds}
              onToggleConnector={(id) =>
                setEnabledConnectorIds((prev) =>
                  prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
                )
              }
              skills={skills}
              onToggleSkill={(id) =>
                setSkills((prev) => prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)))
              }
              onAddSkill={(newSkill) =>
                setSkills((prev) => [
                  { ...newSkill, id: `skill-custom-${Date.now()}`, isCustom: true },
                  ...prev,
                ])
              }
              onDeleteSkill={(id) => setSkills((prev) => prev.filter((s) => s.id !== id))}
              mcpTools={mcpTools}
              onInstallMcpTool={(tool) =>
                setMcpTools((prev) => [...prev, { ...tool, id: `mcp-${Date.now()}` }])
              }
              savedDirectApps={savedDirectApps}
              onSaveDirectApps={setSavedDirectApps}
              pairedProviders={pairedProviders}
              oauthRedirectUri={oauthRedirectUri}
              onRefreshPairedStatus={refreshPairedStatus}
              localBridgeUrl={localBridgeUrl}
              onLocalBridgeUrlChange={setLocalBridgeUrl}
              localBridgeConnected={localBridgeConnected}
              localBridgeUser={localBridgeUser}
              onLocalBridgeState={(connected, user) => {
                setLocalBridgeConnected(connected);
                setLocalBridgeUser(user);
              }}
              googleCheckingAuth={googleCheckingAuth}
              googleSigningIn={googleSigningIn}
              googleAuthError={googleAuthError}
              googleUserEmail={googleUserEmail}
              googleUserName={googleUserName}
              googleAccessToken={googleAccessToken}
              onGoogleSignIn={handleGoogleSignIn}
              onGoogleSignOut={handleGoogleSignOut}
              onGoogleAuthExpired={() => {
                setGoogleAccessToken(null);
                setGoogleAuthError('Your Google session expired. Please sign in again.');
              }}
              onSendContextToWorkspace={(promptText) => {
                setActiveTaskId(null);
                setSelectedArtifactId(null);
                setView('workspace');
                setPrompt(promptText);
              }}
            />
          ) : view === 'library' ? (
            <LibraryView artifacts={allArtifacts} onOpenArtifact={handleOpenArtifactFromLibrary} />
          ) : view === 'capabilities' ? (
            <CapabilitiesView onUsePrompt={handleUseStarterPrompt} />
          ) : view === 'memory' ? (
            <MemoryRemindersView
              memoryEnabled={memoryEnabled}
              onToggleMemoryEnabled={setMemoryEnabled}
              memoryNotes={memoryNotes}
              onAddNote={handleAddMemoryNote}
              onUpdateNote={handleUpdateMemoryNote}
              onToggleNote={handleToggleMemoryNote}
              onDeleteNote={handleDeleteMemoryNote}
              onPruneExpired={handlePruneExpiredMemory}
              onClearAllMemory={handleClearAllMemory}
              identity={identity}
              onUpdateIdentity={setIdentity}
              reminders={reminders}
              onAddReminder={handleAddReminder}
              onToggleReminder={handleToggleReminder}
              onDeleteReminder={handleDeleteReminder}
              onRunReminder={handleRunReminder}
            />
          ) : view === 'system' ? (
            <SystemSafetyView
              traces={traces}
              onClearTraces={() => setTraces([])}
              mcpTools={mcpTools}
              onToggleToolEnabled={(id) =>
                setMcpTools((prev) => prev.map((t) => (t.id === id ? { ...t, enabled: !t.enabled } : t)))
              }
              onToggleToolApproval={(id) =>
                setMcpTools((prev) =>
                  prev.map((t) => (t.id === id ? { ...t, requiresApproval: !t.requiresApproval } : t))
                )
              }
              onAddCustomMcpTool={(name, serverUrl, description) =>
                setMcpTools((prev) => [
                  ...prev,
                  {
                    id: `mcp-${Date.now()}`,
                    name,
                    server: serverUrl,
                    description,
                    permissions: ['network', 'read'],
                    requiresApproval: true,
                    enabled: true,
                    endpoint: serverUrl,
                  },
                ])
              }
              onDeleteMcpTool={(id) => setMcpTools((prev) => prev.filter((t) => t.id !== id))}
            />
          ) : (
            <div className="h-full flex overflow-hidden relative">
              {/* Left Thread Column */}
              <div className="flex-1 min-w-0 xl:max-w-[500px] 2xl:max-w-[560px] flex flex-col border-r border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950">
                <div className="flex-1 overflow-y-auto px-5 py-6 space-y-6">
                  {!activeTask ? (
                    <div className="max-w-lg mx-auto py-8 sm:py-12 space-y-6">
                      <div className="space-y-2">
                        <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight text-zinc-900 dark:text-zinc-50 text-balance">
                          Describe what you want delivered.
                        </h1>
                        <p className="text-sm text-zinc-600 dark:text-zinc-400 leading-relaxed">
                          Ask for answers, writing, research, plans, code, data analysis, learning drills, translations, 3D scenes, audio tracks, or code-rendered images and videos. Attach images, CSV, Excel, or text files anytime.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {QUICK_STARTERS.map((s) => (
                          <button
                            key={s.label}
                            type="button"
                            onClick={() => setPrompt(s.prompt)}
                            className="group p-3.5 text-left rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/50 hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-zinc-100/70 dark:hover:bg-zinc-900 transition-colors"
                          >
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                {s.label}
                              </span>
                              <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400 group-hover:text-blue-600" />
                            </div>
                            <p className="text-[11px] text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-snug">
                              {s.prompt}
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : (
                    activeTask.messages.map((msg) => (
                      <div key={msg.id} className="space-y-3">
                        {msg.role === 'user' ? (
                          <div className="flex flex-col items-end gap-1.5">
                            <div className="max-w-[88%] rounded-2xl rounded-br-sm px-4 py-3 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-sm leading-relaxed">
                              <p className="whitespace-pre-wrap">{msg.content}</p>
                              {msg.attachments && msg.attachments.length > 0 && (
                                <div className="mt-2 pt-2 border-t border-white/15 dark:border-black/15 space-y-2">
                                  <div className="flex flex-wrap gap-2">
                                    {msg.attachments
                                      .filter((att) => att.dataUrl)
                                      .map((att) => (
                                        <img
                                          key={att.id}
                                          src={att.dataUrl}
                                          alt={att.name}
                                          referrerPolicy="no-referrer"
                                          className="h-20 w-20 object-cover rounded-lg border border-white/20 dark:border-black/20"
                                        />
                                      ))}
                                  </div>
                                  <div className="text-[11px] opacity-85 space-y-0.5">
                                    {msg.attachments.map((att) => (
                                      <div key={att.id}>Attached: {att.name}</div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                            {msg.sentPrompt && (
                              <div className="max-w-[88%] flex flex-col items-end gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedBriefMsgIds((prev) => ({
                                      ...prev,
                                      [msg.id]: !prev[msg.id],
                                    }))
                                  }
                                  className="inline-flex items-center gap-1 text-[11px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors"
                                >
                                  <span>
                                    {msg.perfectionistLevel === 'sharp'
                                      ? 'Sharp brief sent to model'
                                      : 'Perfectionist brief sent to model'}
                                  </span>
                                  {expandedBriefMsgIds[msg.id] ? (
                                    <ChevronUp className="w-3 h-3" />
                                  ) : (
                                    <ChevronDown className="w-3 h-3" />
                                  )}
                                </button>
                                {expandedBriefMsgIds[msg.id] && (
                                  <pre className="w-full text-left whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 max-h-56 overflow-y-auto">
                                    {msg.sentPrompt}
                                  </pre>
                                )}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-3">
                            {/* Execution Plan Steps */}
                            {msg.steps && msg.steps.length > 0 && (
                              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50/80 dark:bg-zinc-900/50 p-3 space-y-2">
                                <div className="flex items-center justify-between text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                                  <span>Execution plan</span>
                                  {msg.modelLabel && <span>{msg.modelLabel}</span>}
                                </div>
                                <ul className="space-y-1.5">
                                  {msg.steps.map((step) => (
                                    <li key={step.id} className="flex items-start gap-2 text-xs">
                                      {step.status === 'completed' ? (
                                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                      ) : step.status === 'running' ? (
                                        <Loader2 className="w-3.5 h-3.5 text-blue-600 animate-spin shrink-0 mt-0.5" />
                                      ) : step.status === 'error' ? (
                                        <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0 mt-0.5" />
                                      ) : (
                                        <span className="w-3.5 h-3.5 rounded-full border border-zinc-300 dark:border-zinc-700 shrink-0 mt-0.5" />
                                      )}
                                      <span
                                        className={
                                          step.status === 'error'
                                            ? 'text-red-700 dark:text-red-300'
                                            : 'text-zinc-700 dark:text-zinc-300'
                                        }
                                      >
                                        {step.label}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                                {msg.autoRouteSummary && (
                                  <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800 space-y-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <span className="inline-flex items-center gap-1.5 min-w-0">
                                        <Sparkles className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
                                        <span className="truncate">Auto-used: {msg.autoRouteSummary}</span>
                                      </span>
                                      <div className="flex items-center gap-3 shrink-0">
                                        {msg.autoSwarmReports && msg.autoSwarmReports.length > 0 && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setExpandedSwarmMsgIds((prev) => ({
                                                ...prev,
                                                [msg.id]: !prev[msg.id],
                                              }))
                                            }
                                            className="font-medium text-zinc-700 dark:text-zinc-300 hover:underline whitespace-nowrap"
                                          >
                                            {expandedSwarmMsgIds[msg.id]
                                              ? 'Hide agent outputs'
                                              : `View ${msg.autoSwarmReports.length} agent outputs`}
                                          </button>
                                        )}
                                        {msg.suggestedStudio && (
                                          <button
                                            type="button"
                                            onClick={() => setView(msg.suggestedStudio!)}
                                            className="font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                                          >
                                            {msg.suggestedStudio === 'swarm'
                                              ? 'Open in Agent Swarm →'
                                              : 'Run in Code Sandbox →'}
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                    {expandedSwarmMsgIds[msg.id] && msg.autoSwarmReports && (
                                      <div className="space-y-2 pt-1.5 max-h-64 overflow-y-auto">
                                        {msg.autoSwarmReports.map((rep) => (
                                          <div
                                            key={rep.id}
                                            className="p-2.5 rounded-md bg-white dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-1"
                                          >
                                            <div className="font-mono text-[10px] font-semibold text-zinc-700 dark:text-zinc-200">
                                              {rep.id} · {rep.role} ({rep.division})
                                            </div>
                                            <p className="text-[11px] leading-relaxed text-zinc-600 dark:text-zinc-400 whitespace-pre-wrap">
                                              {rep.output}
                                            </p>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            )}

                            {msg.error && (
                              <div className="flex items-start gap-2 p-3 text-xs rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300">
                                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>{msg.error}</span>
                              </div>
                            )}

                            {msg.content &&
                              (() => {
                                const { cleanedText, actions } = parseToolActions(msg.content);
                                return (
                                  <>
                                    {cleanedText && (
                                      <div className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-300 space-y-2">
                                        <ReactMarkdown
                                          remarkPlugins={[remarkGfm]}
                                          components={{
                                            ul: ({ children }) => (
                                              <ul className="list-disc pl-5 space-y-1 my-2">{children}</ul>
                                            ),
                                            ol: ({ children }) => (
                                              <ol className="list-decimal pl-5 space-y-1 my-2">{children}</ol>
                                            ),
                                            p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                                            code: ({ children }) => (
                                              <code className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 font-mono text-xs">
                                                {children}
                                              </code>
                                            ),
                                          }}
                                        >
                                          {cleanedText}
                                        </ReactMarkdown>
                                      </div>
                                    )}
                                    {actions.length > 0 && (
                                      <div className="space-y-2 pt-1">
                                        {actions.map((act) => (
                                          <ToolActionCard
                                            key={act.id}
                                            action={act}
                                            localBridgeUrl={localBridgeUrl}
                                            googleAccessToken={googleAccessToken}
                                          />
                                        ))}
                                      </div>
                                    )}
                                  </>
                                );
                              })()}

                            {/* Rendered Artifact Links */}
                            {msg.artifactIds && msg.artifactIds.length > 0 && (
                              <div className="space-y-1.5 pt-1">
                                {msg.artifactIds.map((artId) => {
                                  const art = activeTask.artifacts.find((a) => a.id === artId);
                                  if (!art) return null;
                                  const Icon = getArtifactIcon(art.type);
                                  const isSelected = selectedArtifactId === art.id;
                                  return (
                                    <button
                                      key={art.id}
                                      type="button"
                                      onClick={() => {
                                        setSelectedArtifactId(art.id);
                                        setMobilePreviewOpen(true);
                                      }}
                                      className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left rounded-lg border transition-colors ${
                                        isSelected
                                          ? 'border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
                                          : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <Icon className="w-4 h-4 text-zinc-600 dark:text-zinc-300 shrink-0" />
                                        <div className="min-w-0">
                                          <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                            {art.title}
                                          </div>
                                          <div className="text-[11px] text-zinc-500 font-mono truncate">
                                            {getArtifactTypeLabel(art.type)} · {art.filename}
                                          </div>
                                        </div>
                                      </div>
                                      <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400 whitespace-nowrap shrink-0">
                                        Open
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            {/* Citations */}
                            {msg.citations && msg.citations.length > 0 && (
                              <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 space-y-1">
                                <div className="text-[11px] font-semibold text-zinc-500">Sources</div>
                                <div className="flex flex-wrap gap-x-3 gap-y-1">
                                  {msg.citations.map((cit) =>
                                    isSafeHttpUrl(cit.url) ? (
                                      <a
                                        key={cit.url}
                                        href={cit.url}
                                        target="_blank"
                                        rel="noreferrer noopener"
                                        className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:underline max-w-[260px] truncate"
                                      >
                                        <span className="truncate">{cit.title}</span>
                                        <ExternalLink className="w-3 h-3 shrink-0" />
                                      </a>
                                    ) : null
                                  )}
                                </div>
                              </div>
                            )}

                            {/* Speak / Feedback / Retry / Rollback controls */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-zinc-400">
                              {msg.content && (
                                <button
                                  type="button"
                                  onClick={() => handleSpeakMessage(msg.id, msg.content)}
                                  aria-label={speakingMsgId === msg.id ? 'Stop speaking' : 'Read reply aloud'}
                                  className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-700 dark:hover:text-zinc-200"
                                >
                                  {speakingMsgId === msg.id ? (
                                    <Square className="w-3 h-3" />
                                  ) : (
                                    <Volume2 className="w-3.5 h-3.5" />
                                  )}
                                  {speakingMsgId === msg.id ? 'Stop' : 'Speak'}
                                </button>
                              )}
                              {msg.content && (
                                <button
                                  type="button"
                                  onClick={() => setReplyQrText(msg.content)}
                                  aria-label="Send reply to WhatsApp or phone via QR"
                                  className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-700 dark:hover:text-zinc-200"
                                >
                                  <QrCode className="w-3.5 h-3.5" />
                                  Send via QR
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleFeedback(msg.id, 'up')}
                                aria-label="Mark reply helpful"
                                className={`p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 ${
                                  feedbackByMsgId[msg.id] === 'up' ? 'text-emerald-600' : ''
                                }`}
                              >
                                <ThumbsUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleFeedback(msg.id, 'down')}
                                aria-label="Mark reply unhelpful"
                                className={`p-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 ${
                                  feedbackByMsgId[msg.id] === 'down' ? 'text-red-600' : ''
                                }`}
                              >
                                <ThumbsDown className="w-3.5 h-3.5" />
                              </button>
                              {msg.error && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const idx = activeTask.messages.findIndex((m) => m.id === msg.id);
                                    const prevUser = idx > 0 ? activeTask.messages[idx - 1] : null;
                                    if (prevUser && prevUser.role === 'user') {
                                      void runAgent(prevUser.content, true);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] rounded text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  Retry
                                </button>
                              )}
                              {activeTask.messages[activeTask.messages.length - 1]?.id === msg.id &&
                                activeTask.messages.length >= 2 && (
                                  <button
                                    type="button"
                                    onClick={handleRollbackLastTurn}
                                    className="inline-flex items-center gap-1 px-1.5 py-1 text-[11px] rounded hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-700 dark:hover:text-zinc-200"
                                  >
                                    <Undo2 className="w-3 h-3" />
                                    Rollback turn
                                  </button>
                                )}
                            </div>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                  <div ref={threadEndRef} />
                </div>

                {/* Task Composer */}
                <div className="p-4 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shrink-0">
                  {attachments.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-2.5">
                      {attachments.map((att) => (
                        <div
                          key={att.id}
                          className="inline-flex items-center gap-1.5 px-2 py-1 text-[11px] rounded-md bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300"
                        >
                          {att.dataUrl && (
                            <img
                              src={att.dataUrl}
                              alt={att.name}
                              referrerPolicy="no-referrer"
                              className="w-5 h-5 rounded object-cover shrink-0"
                            />
                          )}
                          <span className="max-w-[160px] truncate">{att.name}</span>
                          <button
                            type="button"
                            onClick={() => setAttachments((p) => p.filter((a) => a.id !== att.id))}
                            aria-label={`Remove ${att.name}`}
                            className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-100"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {voiceNotice && (
                    <div className="mb-2.5 flex items-start justify-between gap-2 px-3 py-2 text-xs rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200">
                      <span>{voiceNotice}</span>
                      <button
                        type="button"
                        onClick={() => setVoiceNotice('')}
                        aria-label="Dismiss notice"
                        className="shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {activeTaskId && stoppedTaskReasons[activeTaskId] && (
                    <div className="mb-2.5 p-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-red-900 dark:text-red-200 min-w-0">
                        <span className="font-semibold">Task auto-stopped:</span> failed more than 3
                        consecutive times. Fix the issue or adjust your prompt, then unlock to retry.
                      </div>
                      <button
                        type="button"
                        onClick={() => handleResetStoppedTask(activeTaskId)}
                        className="px-2.5 py-1 text-[11px] font-semibold bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded shrink-0"
                      >
                        Reset & Unlock
                      </button>
                    </div>
                  )}

                  {pendingApproval && (
                    <div className="mb-2.5 p-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 space-y-2">
                      <div className="text-xs font-semibold text-amber-900 dark:text-amber-100">
                        Approval required · Role: {ROLE_POLICIES[pendingApproval.role].title}
                      </div>
                      <p className="text-[11px] text-amber-800 dark:text-amber-200">
                        {pendingApproval.safety.findings.map((f) => f.message).join(' ')}
                      </p>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void runAgent(pendingApproval.promptText, true)}
                          className="px-2.5 py-1 text-[11px] font-semibold bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded"
                        >
                          Approve & Run
                        </button>
                        <button
                          type="button"
                          onClick={() => setPendingApproval(null)}
                          className="px-2.5 py-1 text-[11px] text-amber-900 dark:text-amber-200 hover:underline"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Perfectionist Prompt Enhancer Bar */}
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 shrink-0">
                        <SlidersHorizontal className="w-3 h-3" />
                        Brief mode
                      </span>
                      <div
                        role="group"
                        aria-label="Prompt enhancement mode"
                        className="inline-flex items-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900 p-0.5"
                      >
                        {(
                          [
                            { id: 'off', label: 'Off' },
                            { id: 'sharp', label: 'Sharp' },
                            { id: 'perfectionist', label: 'Perfectionist' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setPerfectionistLevel(opt.id);
                              setBriefOverride(null);
                              if (opt.id === 'off') setBriefPreviewOpen(false);
                            }}
                            className={`px-2 py-0.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                              perfectionistLevel === opt.id
                                ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-2xs'
                                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setAutoRouteEnabled((v) => !v)}
                        aria-pressed={autoRouteEnabled}
                        title="Automatically pick the best API, skill, tool, and web search for every prompt"
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                          autoRouteEnabled
                            ? 'border-blue-300 dark:border-blue-800 bg-blue-50/80 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                            : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        <Sparkles className="w-3 h-3" />
                        Auto: {autoRouteEnabled ? 'On' : 'Off'}
                      </button>
                    </div>

                    {perfectionistLevel !== 'off' && prompt.trim() && (
                      <button
                        type="button"
                        onClick={() => setBriefPreviewOpen((o) => !o)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                      >
                        <span>
                          {briefPreviewOpen
                            ? 'Hide brief'
                            : `Preview ${liveEnhancement.domainLabel} brief`}
                        </span>
                        {briefPreviewOpen ? (
                          <ChevronDown className="w-3 h-3" />
                        ) : (
                          <ChevronUp className="w-3 h-3" />
                        )}
                      </button>
                    )}
                  </div>

                  {autoRouteEnabled && prompt.trim() && liveAutoRoute && liveAutoRoute.hasMatches && (
                    <div className="mb-2 flex items-center justify-between gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                      <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                        <Sparkles className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
                        <span className="truncate">
                          <span className="font-medium text-zinc-700 dark:text-zinc-300">Auto:</span>{' '}
                          {liveAutoRoute.summary}
                        </span>
                      </span>
                      {liveAutoRoute.suggestedStudio && (
                        <button
                          type="button"
                          onClick={() => setView(liveAutoRoute.suggestedStudio!)}
                          className="font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                        >
                          {liveAutoRoute.suggestedStudio === 'swarm' ? 'Open Swarm →' : 'Open Sandbox →'}
                        </button>
                      )}
                    </div>
                  )}

                  {briefPreviewOpen && perfectionistLevel !== 'off' && prompt.trim() && (
                    <div className="mb-2.5 p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[11px] font-semibold text-zinc-700 dark:text-zinc-200 truncate">
                          Upgraded command sent to model · {liveEnhancement.domainLabel}
                        </div>
                        {briefOverride !== null && (
                          <button
                            type="button"
                            onClick={() => setBriefOverride(null)}
                            className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                          >
                            Reset auto
                          </button>
                        )}
                      </div>
                      <textarea
                        rows={7}
                        aria-label="Upgraded perfectionist prompt preview"
                        value={briefOverride ?? liveEnhancement.enhanced}
                        onChange={(e) => setBriefOverride(e.target.value)}
                        className="w-full p-2.5 rounded-md border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-[11px] leading-relaxed text-zinc-800 dark:text-zinc-200 resize-y focus:outline-none focus:ring-1 focus:ring-blue-500"
                      />
                      <div className="text-[10px] text-zinc-500 dark:text-zinc-400">
                        {briefOverride !== null
                          ? 'Using your edited brief when you press Run.'
                          : liveEnhancement.addedSpecs.join(' · ')}
                      </div>
                    </div>
                  )}

                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void runAgent();
                    }}
                    className="flex flex-col gap-2 rounded-2xl border border-zinc-200/90 dark:border-zinc-700/80 bg-white dark:bg-[#11141B] p-3 shadow-sm focus-within:ring-2 focus-within:ring-blue-500/30 focus-within:border-blue-500 transition-shadow"
                  >
                    <textarea
                      rows={2}
                      value={prompt}
                      onChange={(e) => {
                        setPrompt(e.target.value);
                        if (briefOverride !== null) setBriefOverride(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                          e.preventDefault();
                          void runAgent();
                        }
                      }}
                      placeholder="Type even a short command (e.g., “poster for bake sale”, “monthly budget sheet”)…"
                      aria-label="Task prompt"
                      className="w-full resize-none bg-transparent text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none px-1.5"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1">
                        <input
                          ref={fileInputRef}
                          type="file"
                          multiple
                          accept=".csv,.tsv,.json,.md,.txt,.xlsx,.xls,.py,.js,.ts,.html,.css,.png,.jpg,.jpeg,.webp"
                          onChange={handleFileChange}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          aria-label="Attach image, CSV, Excel, or text file"
                          className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 rounded-md transition-colors"
                        >
                          <Paperclip className="w-3.5 h-3.5" />
                          Attach
                        </button>
                        <button
                          type="button"
                          onClick={handleToggleVoiceInput}
                          aria-label={voiceListening ? 'Stop voice input' : 'Start voice input'}
                          className={`inline-flex items-center gap-1 px-2 py-1.5 text-xs rounded-md transition-colors ${
                            voiceListening
                              ? 'text-red-600 bg-red-50 dark:bg-red-950/40'
                              : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-200/70 dark:hover:bg-zinc-800'
                          }`}
                        >
                          {voiceListening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConnectorOpen(true)}
                          className="text-[11px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 px-2 py-1 rounded truncate max-w-[130px]"
                        >
                          {engineLabel}
                        </button>
                      </div>

                      {submitting ? (
                        <button
                          type="button"
                          onClick={handleInterruptRun}
                          aria-label="Interrupt and stop task"
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 transition-colors"
                        >
                          <Square className="w-3 h-3" />
                          Stop
                        </button>
                      ) : (
                        <button
                          type="submit"
                          disabled={!prompt.trim()}
                          aria-label="Run task"
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-zinc-900 dark:bg-zinc-100 dark:text-zinc-900 rounded-lg hover:bg-zinc-800 dark:hover:bg-white disabled:opacity-40 transition-colors"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Run
                        </button>
                      )}
                    </div>
                  </form>
                </div>
              </div>

              {/* Right Auto-Rendered Deliverable Panel (Desktop always visible; Mobile/Tablet overlay) */}
              <div
                className={`${
                  mobilePreviewOpen ? 'fixed inset-0 z-40 flex' : 'hidden'
                } xl:static xl:flex flex-1 min-w-0 flex-col bg-white dark:bg-zinc-950`}
              >
                <ArtifactPanel
                  artifacts={activeTask?.artifacts ?? []}
                  selectedId={selectedArtifactId}
                  onSelect={(id) => setSelectedArtifactId(id)}
                  onCloseMobile={() => setMobilePreviewOpen(false)}
                  onImageRendered={handleImageRendered}
                />
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Model Connector Modal */}
      <ModelConnectorModal
        open={connectorOpen}
        onClose={() => setConnectorOpen(false)}
        config={modelConfig}
        onSave={setModelConfig}
        memoryAuthToken={memoryAuthToken}
        onAuthTokenChange={setMemoryAuthToken}
      />

      {/* Quick Reply-to-Phone QR Hand-off Modal */}
      <DirectQrModal
        open={replyQrText !== null}
        onClose={() => setReplyQrText(null)}
        title="Send reply via WhatsApp QR"
        subtitle="Scan with your phone camera to open WhatsApp with this reply pre-filled — or copy text to paste into Instagram, Telegram, or SMS."
        targetUrl={buildDirectAppUrl('whatsapp', '', replyQrText ?? '')}
        messagePreview={replyQrText ?? undefined}
        hint="Real scannable QR code — zero API key required."
      />
    </div>
  );
}
