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
  Search,
  LayoutGrid,
  Boxes,
  Wrench,
  Network,
  SquarePen,
  Monitor,
  AppWindow,
  Presentation,
  Clock,
  BookOpen,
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
import { getArtifactIcon, getArtifactTypeLabel } from './components/ArtifactPanel';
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
import { CommandPaletteModal, type CommandNavTarget } from './components/CommandPaletteModal';
import { AtelierHubView, type HubTargetView } from './components/AtelierHubView';
import { SettingsRoomView, type SettingsTab } from './components/SettingsRoomView';
import { ChatWorkbenchPane } from './components/ChatWorkbenchPane';
import { AtelierSuiteView } from './components/AtelierSuiteView';
import { ToolActionCard } from './components/ToolActionCard';
import {
  loadSuiteState,
  saveSuiteState,
  type SuiteStateData,
} from './utils/suiteStorage';
import {
  CHAT_TOOLS,
  SLASH_COMMANDS,
  mergeToolOverrides,
  parseLeadingSlashCommands,
  type ChatToolId,
  type ChatWorkbenchTab,
  type SlashCommandItem,
} from './utils/chatTools';
import {
  BROWSER_BOOKMARKS_KEY,
  SCULTA_SAVED_MODELS_KEY,
  type ScultaSavedModel,
} from './data/scultaAssemblies';
import {
  autoSelectApisForPrompt,
  loadApiHubPool,
  publicApiToUnifiedEntry,
  saveApiHubPool,
  type UnifiedApiEntry,
} from './utils/apiHub';
import {
  AGENT_TOOLS,
  getPathForLocation,
  parseLocationPath,
  parseToolCallsFromReply,
  stripToolCallsFromReply,
  type ParsedToolCall,
} from './utils/agentRouter';
import {
  analyzeTaskToolNeeds,
  buildAdaptiveToolPrompt,
  describeToolsForUnlock,
} from './utils/toolProvisioner';
import { runClientSuiteTool } from './utils/clientSuiteTool';
import {
  buildWorkspaceBackup,
  parseWorkspaceBackupJson,
  triggerJsonDownload,
  type BrowserBookmark,
} from './utils/workspaceBackup';
import type { AgentPageSnapshot } from './utils/agentBrowser';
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
import {
  buildChatCompletionsUrl,
  extractAssistantText,
  extractUpstreamErrorMessage,
  isSafeHttpUrl,
} from './utils/urlGuard';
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

type StudioView = 'suite' | 'browser' | 'sculta' | 'swarm' | 'sandbox' | 'design' | 'library';
type NavView = 'hub' | 'workspace' | StudioView | 'extensions' | 'settings';

const STUDIO_NAV_ITEMS: Array<{
  id: StudioView;
  label: string;
  icon: typeof Globe;
}> = [
  { id: 'suite', label: 'All 200 Suite', icon: LayoutGrid },
  { id: 'browser', label: 'Agent Browser', icon: Globe },
  { id: 'sculta', label: 'Sculta 3D', icon: Box },
  { id: 'swarm', label: 'Agent Swarm', icon: Layers },
  { id: 'sandbox', label: 'Code Sandbox', icon: TerminalSquare },
  { id: 'design', label: 'Design Studio', icon: Palette },
  { id: 'library', label: 'Deliverables', icon: FolderOpen },
];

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
const STORAGE_AUTO_API_KEY = 'atelier_auto_api_enabled_v1';
const STORAGE_AGENT_TOOLS_KEY = 'atelier_agent_tools_v1';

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
  mode: 'custom-relay',
  baseUrl: 'https://11436-agriae5vfl7vz2t7q4ybc3ryni.instabox.tech/v1',
  modelName: 'ministral-3-3b-instruct-2512-heretic',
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
  const initialRoute =
    typeof window !== 'undefined'
      ? parseLocationPath(window.location.pathname)
      : { view: 'hub' as NavView, settingsTab: 'model' as SettingsTab };
  const [view, setView] = useState<NavView>(initialRoute.view);
  const [lastStudioView, setLastStudioView] = useState<StudioView>('sculta');
  const [settingsTab, setSettingsTab] = useState<SettingsTab>(initialRoute.settingsTab);
  const [taskSearch, setTaskSearch] = useState('');
  const pendingAutoSendRef = useRef<string | null>(null);
  const runAgentRef = useRef<(overridePrompt?: string, bypassApproval?: boolean) => Promise<void>>(
    async () => {}
  );
  const [selectedChatTools, setSelectedChatTools] = useState<ChatToolId[]>([]);
  const [chatBrowserUrl, setChatBrowserUrl] = useState('');
  const [workbenchTab, setWorkbenchTab] = useState<ChatWorkbenchTab>('files');
  const [workbenchExpanded, setWorkbenchExpanded] = useState(false);
  const [slashMenuIndex, setSlashMenuIndex] = useState(0);
  const [slashMenuDismissed, setSlashMenuDismissed] = useState(false);
  const [suiteState, setSuiteState] = useState<SuiteStateData>(() => loadSuiteState());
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
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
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
  const [autoApiEnabled, setAutoApiEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_AUTO_API_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [agentToolsEnabled, setAgentToolsEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_AGENT_TOOLS_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [apiHubPool, setApiHubPool] = useState<UnifiedApiEntry[]>(() => loadApiHubPool());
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

  // Sculta saved models, browser bookmarks, studio deep-links, Command Palette & JSON backup
  const [savedScultaModels, setSavedScultaModels] = useState<ScultaSavedModel[]>(() => {
    try {
      const raw = localStorage.getItem(SCULTA_SAVED_MODELS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as ScultaSavedModel[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [browserBookmarks, setBrowserBookmarks] = useState<BrowserBookmark[]>(() => {
    try {
      const raw = localStorage.getItem(BROWSER_BOOKMARKS_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as BrowserBookmark[];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [scultaDeepLink, setScultaDeepLink] = useState<{
    code: string;
    scene: boolean;
    nonce: number;
  } | null>(null);
  const [browserDeepLink, setBrowserDeepLink] = useState<{
    url: string;
    nonce: number;
  } | null>(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [backupNotice, setBackupNotice] = useState<{
    tone: 'ok' | 'err';
    text: string;
  } | null>(null);
  const backupFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(SCULTA_SAVED_MODELS_KEY, JSON.stringify(savedScultaModels));
    } catch {
      // storage quota ignored
    }
  }, [savedScultaModels]);

  useEffect(() => {
    saveSuiteState(suiteState);
  }, [suiteState]);

  useEffect(() => {
    try {
      localStorage.setItem(BROWSER_BOOKMARKS_KEY, JSON.stringify(browserBookmarks));
    } catch {
      // storage quota ignored
    }
  }, [browserBookmarks]);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, []);

  useEffect(() => {
    if (!backupNotice) return;
    const timer = window.setTimeout(() => setBackupNotice(null), 5500);
    return () => window.clearTimeout(timer);
  }, [backupNotice]);

  const handleSaveScultaModel = useCallback(
    (model: { name: string; code: string; scene: boolean }) => {
      const trimmedName = model.name.trim() || 'Untitled Model';
      setSavedScultaModels((prev) => [
        {
          id: `sculta-saved-${Date.now()}`,
          name: trimmedName.slice(0, 64),
          code: model.code,
          scene: model.scene,
          savedAt: new Date().toISOString(),
        },
        ...prev,
      ]);
    },
    []
  );

  const handleDeleteScultaModel = useCallback((id: string) => {
    setSavedScultaModels((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const handleToggleBrowserBookmark = useCallback((entry: { title: string; url: string }) => {
    setBrowserBookmarks((prev) => {
      const exists = prev.some((b) => b.url === entry.url);
      if (exists) {
        return prev.filter((b) => b.url !== entry.url);
      }
      return [
        {
          id: `bm-${Date.now()}`,
          title: (entry.title || entry.url).slice(0, 96),
          url: entry.url,
          savedAt: new Date().toISOString(),
        },
        ...prev,
      ];
    });
  }, []);

  const handleOpenScultaInStudio = useCallback(
    (code: string, scene: boolean) => {
      setScultaDeepLink({ code, scene, nonce: Date.now() });
      if (view === 'workspace') {
        setWorkbenchTab('sculta');
        setMobilePreviewOpen(true);
      } else {
        setLastStudioView('sculta');
        setView('sculta');
      }
      setMobileSidebarOpen(false);
    },
    [view]
  );

  const handleOpenUrlInBrowser = useCallback(
    (url: string) => {
      setBrowserDeepLink({ url, nonce: Date.now() });
      if (view === 'workspace') {
        setWorkbenchTab('browser');
        setMobilePreviewOpen(true);
      } else {
        setLastStudioView('browser');
        setView('browser');
      }
      setMobileSidebarOpen(false);
    },
    [view]
  );

  const toggleChatTool = useCallback((toolId: ChatToolId) => {
    setSelectedChatTools((prev) =>
      prev.includes(toolId) ? prev.filter((id) => id !== toolId) : [...prev, toolId]
    );
  }, []);

  const openWorkbenchInChat = useCallback((tab: ChatWorkbenchTab, optSettingsTab?: SettingsTab) => {
    setWorkbenchTab(tab);
    if (optSettingsTab) setSettingsTab(optSettingsTab);
    setMobilePreviewOpen(true);
  }, []);

  const handleExportBackup = useCallback(() => {
    const payload = buildWorkspaceBackup({
      tasks,
      memoryNotes,
      reminders,
      identity,
      skills,
      customScultaModels: savedScultaModels,
      browserBookmarks,
    });
    const filename = triggerJsonDownload(payload);
    setBackupNotice({
      tone: 'ok',
      text: `Exported ${filename} (keys excluded).`,
    });
  }, [tasks, memoryNotes, reminders, identity, skills, savedScultaModels, browserBookmarks]);

  const handleTriggerImportBackup = useCallback(() => {
    backupFileInputRef.current?.click();
  }, []);

  const handleImportBackupFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      try {
        const text = await file.text();
        const result = parseWorkspaceBackupJson(text);
        if (!result.ok) {
          setBackupNotice({ tone: 'err', text: result.error });
          return;
        }
        const { payload } = result;
        setTasks(payload.tasks);
        setActiveTaskId(payload.tasks[0]?.id ?? null);
        setMemoryNotes(payload.memoryNotes);
        setReminders(payload.reminders);
        if (payload.identity) setIdentity(payload.identity);
        if (payload.skills) setSkills(payload.skills);
        if (payload.customScultaModels) setSavedScultaModels(payload.customScultaModels);
        if (payload.browserBookmarks) setBrowserBookmarks(payload.browserBookmarks);
        setBackupNotice({ tone: 'ok', text: `Restored ${result.summary}.` });
      } catch {
        setBackupNotice({ tone: 'err', text: 'Could not read that backup file.' });
      }
    },
    []
  );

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

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_AUTO_API_KEY, String(autoApiEnabled));
    } catch {
      // ignore storage errors
    }
  }, [autoApiEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_AGENT_TOOLS_KEY, String(agentToolsEnabled));
    } catch {
      // ignore storage errors
    }
  }, [agentToolsEnabled]);

  useEffect(() => {
    saveApiHubPool(apiHubPool);
  }, [apiHubPool]);

  // Bidirectional URL routing so every room, studio, and settings tab gets its own real URL route.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const targetPath = getPathForLocation(view, settingsTab);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ view, settingsTab }, '', targetPath);
    }
  }, [view, settingsTab]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPopState = () => {
      const next = parseLocationPath(window.location.pathname);
      setView(next.view);
      setSettingsTab(next.settingsTab);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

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

  const activeSlashMatch = useMemo(
    () =>
      prompt.match(
        /^(?:\/(?:[a-z0-9-]+)(?:\s+(?:https?:\/\/\S+|[a-z0-9.-]+\.[a-z]{2,}\S*))?\s+)*(\/[a-z0-9-]*)$/i
      ),
    [prompt]
  );

  const allSlashCommands = useMemo<SlashCommandItem[]>(() => {
    const customMacroItems: SlashCommandItem[] = suiteState.macros.map((m) => ({
      command: m.command,
      label: m.label,
      description: m.prompt,
      kind: 'action',
    }));
    return [...SLASH_COMMANDS, ...customMacroItems];
  }, [suiteState.macros]);

  const matchingSlashCommands = useMemo<SlashCommandItem[]>(() => {
    if (slashMenuDismissed || !activeSlashMatch) return [];
    const token = activeSlashMatch[1].toLowerCase();
    return allSlashCommands.filter(
      (cmd) =>
        cmd.command.startsWith(token) ||
        cmd.label.toLowerCase().includes(token.slice(1))
    );
  }, [activeSlashMatch, slashMenuDismissed, allSlashCommands]);

  const liveMergedTools = useMemo(() => {
    const slashParsed = parseLeadingSlashCommands(prompt);
    const combined = Array.from(new Set([...selectedChatTools, ...slashParsed.tools]));
    if (combined.length === 0 && !liveAutoRoute?.hasMatches) return null;
    return mergeToolOverrides(liveAutoRoute, combined, slashParsed.extractedUrl || chatBrowserUrl);
  }, [prompt, selectedChatTools, liveAutoRoute, chatBrowserUrl]);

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

  const isStudioView =
    view === 'suite' ||
    view === 'browser' ||
    view === 'sculta' ||
    view === 'swarm' ||
    view === 'sandbox' ||
    view === 'design' ||
    view === 'library';

  const filteredTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    if (!q) return tasks;
    return tasks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) || t.category.toLowerCase().includes(q)
    );
  }, [tasks, taskSearch]);

  const connectedExtensionsCount =
    pairedProviders.filter((p) => p.connected).length +
    (localBridgeConnected ? 1 : 0) +
    (googleAccessToken ? 1 : 0);

  const navigateToRoom = useCallback((target: HubTargetView | CommandNavTarget) => {
    setMobileSidebarOpen(false);
    if (
      target === 'suite' ||
      target === 'browser' ||
      target === 'sculta' ||
      target === 'swarm' ||
      target === 'sandbox' ||
      target === 'design' ||
      target === 'library'
    ) {
      setLastStudioView(target);
      setView(target);
      return;
    }
    if (target === 'routes') {
      setSettingsTab('routes');
      setView('settings');
      return;
    }
    if (target === 'memory') {
      setSettingsTab('memory');
      setView('settings');
      return;
    }
    if (target === 'system') {
      setSettingsTab('safety');
      setView('settings');
      return;
    }
    if (target === 'backup') {
      setSettingsTab('backup');
      setView('settings');
      return;
    }
    if (target === 'capabilities') {
      setSettingsTab('guide');
      setView('settings');
      return;
    }
    setView(target);
  }, []);

  const handleQuickPromptFromHub = useCallback((promptText: string, tools?: ChatToolId[]) => {
    if (tools && tools.length > 0) {
      setSelectedChatTools(tools);
    }
    pendingAutoSendRef.current = promptText;
    setActiveTaskId(null);
    setSelectedArtifactId(null);
    setPrompt(promptText);
    setView('workspace');
  }, []);

  useEffect(() => {
    if (view !== 'workspace' || !pendingAutoSendRef.current) return;
    const textToRun = pendingAutoSendRef.current;
    pendingAutoSendRef.current = null;
    void runAgentRef.current(textToRun);
  }, [view]);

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
        let upstream: Response;
        try {
          upstream = await fetch(url, {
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
        } catch {
          throw new Error('Could not reach the model endpoint — check Base URL, CORS, and that the endpoint is public HTTPS (a network/CORS failure, not a bad key).');
        }
        if (!upstream.ok) {
          const errText = await upstream.text();
          throw new Error(`Local model error: ${extractUpstreamErrorMessage(errText, upstream.status)}`);
        }
        const data = (await upstream.json()) as Record<string, unknown>;
        return extractAssistantText(data);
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
      if (response.status === 404 || response.status === 405) {
        if (modelConfig.mode !== 'custom-relay') {
          throw new Error(
            'This host is static (no backend server) so the Built-in Engine cannot run here. Switch to "API Key Provider" in Connect Model to call your model directly from the browser.'
          );
        }
        const url = buildChatCompletionsUrl(modelConfig.baseUrl);
        let directRes: Response;
        try {
          directRes = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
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
        } catch {
          throw new Error('Could not reach the model endpoint — check Base URL, CORS, and that the endpoint is public HTTPS (a network/CORS failure, not a bad key).');
        }
        if (!directRes.ok) {
          const errText = await directRes.text();
          throw new Error(`Provider error: ${extractUpstreamErrorMessage(errText, directRes.status)}`);
        }
        const directData = (await directRes.json()) as Record<string, unknown>;
        return extractAssistantText(directData);
      }
      const rawBody = await response.text();
      let data: { text?: string; error?: string } = {};
      try {
        data = JSON.parse(rawBody) as { text?: string; error?: string };
      } catch {
        throw new Error(extractUpstreamErrorMessage(rawBody, response.status));
      }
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
    const rawText = (overridePrompt ?? prompt).trim();
    if (!rawText || submitting) return;
    const slashParsed = parseLeadingSlashCommands(rawText);
    const text = slashParsed.cleanedPrompt;
    const effectiveSelectedTools = Array.from(
      new Set<ChatToolId>([...selectedChatTools, ...slashParsed.tools])
    );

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
    const mergedTools = mergeToolOverrides(
      autoPlan,
      effectiveSelectedTools,
      slashParsed.extractedUrl || chatBrowserUrl
    );
    const fullUserContent = `${upgradedCommand}${attachmentContext}`;

    const userMsg: AgentMessage = {
      id: `msg-u-${Date.now()}`,
      role: 'user',
      content: rawText,
      sentPrompt: effectiveLevel !== 'off' && upgradedCommand !== text ? upgradedCommand : undefined,
      perfectionistLevel: effectiveLevel,
      createdAt: now,
      attachments: attachments.length ? [...attachments] : undefined,
    };

    const assistantMsgId = `msg-a-${Date.now() + 1}`;
    const roleLabel = ROLE_POLICIES[role].title;
    const activeSummary = mergedTools.activeToolLabels.length
      ? mergedTools.activeToolLabels.join(' + ')
      : autoPlan?.hasMatches
        ? autoPlan.summary
        : '';
    const liveSteps: ExecutionStep[] = [
      {
        id: `${assistantMsgId}-s1`,
        label: activeSummary
          ? `Running together: ${activeSummary}`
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

      // Auto-fetch safe read-only live APIs/connectors, Agent Browser page snapshots, and Sculta spec
      let autoFetchedContext = '';
      const executedApiLabels: string[] = [];
      let autoBrowserSnapshot: AgentMessage['autoBrowserSnapshot'] = undefined;
      let scultaSpecInstruction = '';
      const contextBlocks: string[] = [];

      if (mergedTools.browserUrl) {
        try {
          const br = await fetch('/api/browser/fetch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({ url: mergedTools.browserUrl }),
          });
          const data = (await br.json()) as {
            ok?: boolean;
            snapshot?: AgentPageSnapshot;
          };
          if (br.ok && data.ok && data.snapshot) {
            const snap = data.snapshot;
            autoBrowserSnapshot = {
              url: snap.finalUrl,
              title: snap.title,
              estimatedTokens: snap.estimatedTokens,
              tokenSavingsPct: snap.tokenSavingsPct,
              elementCount: snap.elements.length,
              injectionCount: snap.injectionSignals.length,
            };
            executedApiLabels.push('Agent Browser');
            const linkPreview = snap.elements
              .slice(0, 12)
              .map((el) => `[ref=${el.ref}] ${el.label} (${el.href || el.role})`)
              .join('\n');
            contextBlocks.push(
              fenceUntrustedData(
                `agent-browser:${snap.finalUrl}`,
                `Title: ${snap.title}\n\n${snap.markdown.slice(0, 4800)}${
                  linkPreview ? `\n\nInteractive Elements:\n${linkPreview}` : ''
                }`
              )
            );
          }
        } catch {
          // Non-fatal: continue gracefully if the remote site fails to load.
        }
      }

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
        for (const item of fetchedResults) {
          if (item.status === 'fulfilled' && item.value) {
            executedApiLabels.push(item.value.label);
            contextBlocks.push(fenceUntrustedData(`live-api:${item.value.label}`, item.value.content));
          }
        }
      }

      if (autoApiEnabled && apiHubPool.length > 0) {
        const excludeUrls = (autoPlan?.apiCalls ?? [])
          .filter((c): c is Extract<typeof c, { kind: 'proxy_get' }> => c.kind === 'proxy_get')
          .map((c) => c.url);
        const autonomousApis = autoSelectApisForPrompt(text, apiHubPool, {
          maxCalls: 3,
          excludeUrls,
        });
        if (autonomousApis.length > 0) {
          const autoResults = await Promise.allSettled(
            autonomousApis.map(async (api) => {
              const r = await fetch('/api/public-apis/proxy', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: controller.signal,
                body: JSON.stringify({ url: api.url }),
              });
              const data = (await r.json()) as { ok?: boolean; body?: string };
              if (!r.ok || !data.ok || !data.body) return null;
              return {
                label: api.label,
                content: data.body.slice(0, 3200),
              };
            })
          );
          for (const item of autoResults) {
            if (item.status === 'fulfilled' && item.value) {
              executedApiLabels.push(item.value.label);
              contextBlocks.push(
                fenceUntrustedData(`agent-auto-api:${item.value.label}`, item.value.content)
              );
            }
          }
        }
      }

      if (mergedTools.shouldRunSculta) {
        try {
          const sr = await fetch('/api/sculta/spec', { signal: controller.signal });
          const sdata = (await sr.json()) as { ok?: boolean; spec?: string };
          const specSnippet = sdata.ok && sdata.spec ? sdata.spec.slice(0, 3800) : '';
          scultaSpecInstruction =
            `\n\nSCULTA 3D ENGINE (PURE-RUST WASM CAD) IS ACTIVE RIGHT IN CHAT:\n` +
            `- Include exactly ONE fenced code block labeled \`\`\`sculta containing a complete, watertight Sculta-Pipe script.\n` +
            `- Always start with \`units("mm")\` and assign materials via \`| mat("name", color=(r,g,b), metallic=..., roughness=...)\`.\n` +
            `- Ensure mating parts overlap slightly (1-3mm) if unioned with \`add(...)\`, or assign separate named variables for a multi-part assembly.\n` +
            `- Keep your explanation crisp (2-4 short bullets about dimensions, features, and material choices). The app will compile and render the studio 3D quad preview automatically.` +
            (specSnippet ? `\n\nSculta-Pipe Reference Excerpt:\n${specSnippet}` : '');
        } catch {
          scultaSpecInstruction =
            `\n\nSCULTA 3D ENGINE IS ACTIVE: Include exactly ONE fenced \`\`\`sculta code block starting with \`units("mm")\` describing a valid watertight 3D part or assembly using box/cyl/pipe/gear/cut/add/bevel/mat so the app can compile and render it immediately.`;
        }
      }

      if (contextBlocks.length > 0) {
        autoFetchedContext = `\n\n${contextBlocks.join('\n\n')}`;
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
      const sandboxHint = mergedTools.shouldIncludeSandboxHint
        ? '\n\nCODE SANDBOX ACTIVE: Provide a clean, runnable JavaScript or Python solution inside a single fenced code block (```js or ```python) with clear inputs and printed output so the user can run it right inside the Code pane.'
        : '';
      const designHint = mergedTools.shouldIncludeDesignHint
        ? '\n\nDESIGN STUDIO ACTIVE: Include a ready-to-render visual deliverable (clean ```svg graphic, ```html interactive preview, or ```canvas motion reel) alongside your concise summary.'
        : '';
      // Stage 1: Analyze exactly which tools this task needs BEFORE calling the model.
      const armedPoolForModel = apiHubPool
        .filter((a) => a.enabled && a.auth === 'No')
        .map((a) => ({ name: a.name, category: a.category, url: a.url }));
      const connectedPairedCount =
        pairedProviders.filter((p) => p.connected).length +
        (localBridgeConnected ? 1 : 0) +
        (googleAccessToken ? 1 : 0);
      const provisionPlan = agentToolsEnabled
        ? analyzeTaskToolNeeds({
            prompt: text,
            selectedChatTools: effectiveSelectedTools,
            hasAttachments: attachments.length > 0,
            armedApiCount: armedPoolForModel.length,
            enabledConnectorIds,
            memoryCount: memoryNotes.length,
            remindersCount: reminders.length,
            deliverablesCount: tasks.reduce((sum, t) => sum + t.artifacts.length, 0),
            connectedPairedCount,
            currentPath: getPathForLocation(view, settingsTab),
          })
        : null;
      const activeGrantedTools = new Set<string>(provisionPlan?.grantedTools ?? []);
      const autoProvisionedMidTask: string[] = [];

      const toolsProtocolSection =
        agentToolsEnabled && provisionPlan
          ? buildAdaptiveToolPrompt({
              grantedTools: provisionPlan.grantedTools,
              armedPoolApis: armedPoolForModel.slice(0, 12),
              enabledConnectorIds,
              worldState: {
                currentPath: getPathForLocation(view, settingsTab),
                deliverablesCount: tasks.reduce((sum, t) => sum + t.artifacts.length, 0),
                memoryCount: memoryNotes.length,
                remindersCount: reminders.length,
                connectedPairedCount,
                armedApiCount: armedPoolForModel.length,
                savedScultaCount: savedScultaModels.length,
              },
            })
          : '';
      if (provisionPlan && provisionPlan.grantedTools.length > 0) {
        liveSteps[0] = {
          ...liveSteps[0],
          status: 'completed',
          detail: provisionPlan.summary,
        };
      }
      const systemPrompt = `${basePrompt}${roleSection}${skillsSection}${autoSkillsSection}${scultaSpecInstruction}${sandboxHint}${designHint}${toolsProtocolSection}${directAppsSection}${pairedAppsSection}${googleSection}${memorySection}`;

      // Automatically deploy a right-sized multi-agent team when the task benefits from parallel specialists (or user toggled Swarm)
      let autoSwarmReports: Array<{ id: string; role: string; division: string; output: string }> | undefined;
      let synthesisUserPrompt: string | null = null;
      let deployedCountLabel = '';

      if (mergedTools.shouldRunSwarm) {
        const plannedTeam = buildSwarmPlan(text, mergedTools.swarmAgentCount);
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

      let toolDrivenScultaPreview: AgentMessage['autoScultaPreview'] = undefined;

      const executeSingleModelTurn = async (
        msgs: Array<{
          role: 'user' | 'assistant';
          content: string;
          images?: Array<{ mimeType: string; dataUrl: string }>;
        }>
      ): Promise<{ text: string; citations: Citation[]; modelLabel: string }> => {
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
            ...msgs.map((m) =>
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
          let upstream: Response;
          try {
            upstream = await fetch(url, {
            method: 'POST',
            headers,
            signal: controller.signal,
            body: JSON.stringify({
              model: modelConfig.modelName.trim(),
              messages: formattedMessages,
              temperature: 0.4,
            }),
          });
          } catch {
            throw new Error('Could not reach the model endpoint — check Base URL, CORS, and that the endpoint is public HTTPS (a network/CORS failure, not a bad key).');
          }
          if (!upstream.ok) {
            const errText = await upstream.text();
            throw new Error(`Local model error: ${extractUpstreamErrorMessage(errText, upstream.status)}`);
          }
          const data = (await upstream.json()) as Record<string, unknown>;
          return {
            text: extractAssistantText(data),
            citations: [],
            modelLabel: `${modelConfig.modelName} · local`,
          };
        }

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
            messages: msgs,
            systemPrompt,
            enableWebSearch:
              modelConfig.enableWebSearch || mergedTools.shouldEnableWebSearch,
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
        if (response.status === 404 || response.status === 405) {
          if (modelConfig.mode !== 'custom-relay') {
            throw new Error(
              'This host is static (no backend server) so the Built-in Engine cannot run here. Switch to "API Key Provider" in Connect Model to call your model directly from the browser.'
            );
          }
          const url = buildChatCompletionsUrl(modelConfig.baseUrl);
          const formattedMessages = [
            { role: 'system', content: systemPrompt },
            ...msgs.map((m) =>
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
          let directRes: Response;
          try {
            directRes = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...headers },
            signal: controller.signal,
            body: JSON.stringify({
              model: modelConfig.modelName.trim(),
              messages: formattedMessages,
              temperature: 0.4,
            }),
          });
          } catch {
            throw new Error('Could not reach the model endpoint — check Base URL, CORS, and that the endpoint is public HTTPS (a network/CORS failure, not a bad key).');
          }
          if (!directRes.ok) {
            const errText = await directRes.text();
            throw new Error(`Provider error: ${extractUpstreamErrorMessage(errText, directRes.status)}`);
          }
          const directData = (await directRes.json()) as Record<string, unknown>;
          return {
            text: extractAssistantText(directData),
            citations: [],
            modelLabel: `${modelConfig.modelName} · direct`,
          };
        }
        const rawBody = await response.text();
        let data: {
          text?: string;
          citations?: Citation[];
          model?: string;
          error?: string;
        } = {};
        try {
          data = JSON.parse(rawBody) as typeof data;
        } catch {
          throw new Error(extractUpstreamErrorMessage(rawBody, response.status));
        }
        if (!response.ok) {
          throw new Error(data.error || `Server error (${response.status})`);
        }
        return {
          text: data.text ?? '',
          citations: Array.isArray(data.citations) ? data.citations : [],
          modelLabel:
            modelConfig.mode === 'built-in'
              ? 'Built-in Engine'
              : `${data.model || modelConfig.modelName} · relay`,
        };
      };

      const executeConnectedTool = async (call: ParsedToolCall): Promise<string> => {
        const { tool, args } = call;
        try {
          // Stage 2 meta-tool: model explicitly asks for more tools mid-task
          if (tool === 'request_tools') {
            const requested = Array.isArray(args.tools) ? args.tools.map((x) => String(x)) : [];
            const reason = String(args.reason ?? 'Needed mid-task').trim().slice(0, 160);
            const info = describeToolsForUnlock(requested);
            for (const name of info.unlocked) {
              if (!activeGrantedTools.has(name)) {
                activeGrantedTools.add(name);
                if (!autoProvisionedMidTask.includes(name)) autoProvisionedMidTask.push(name);
              }
            }
            return JSON.stringify({
              ok: true,
              unlocked: info.unlocked,
              unknown: info.unknown,
              reason,
              schemas: info.schemaBlock,
              note: 'Unlocked immediately. You may now call these tools in your next turn.',
            });
          }

          if (tool === 'suite_tool') {
            const subTool = String(args.tool ?? '');
            const params =
              args.params && typeof args.params === 'object' && !Array.isArray(args.params)
                ? (args.params as Record<string, unknown>)
                : {};
            return JSON.stringify(runClientSuiteTool(subTool, params)).slice(0, 3500);
          }
          if (tool === 'memory_list') {
            return JSON.stringify(
              memoryNotes.slice(0, 25).map((n) => ({
                id: n.id,
                label: n.label,
                content: n.content,
                tier: n.tier,
                enabled: n.enabled,
              }))
            ).slice(0, 3500);
          }
          if (tool === 'memory_save') {
            const label = String(args.label ?? '').trim().slice(0, 60);
            const content = String(args.content ?? '').trim().slice(0, 400);
            const tierRaw = String(args.tier ?? 'semantic');
            const tier: MemoryTier =
              tierRaw === 'procedural' || tierRaw === 'episodic' ? tierRaw : 'semantic';
            if (!label || !content) {
              return JSON.stringify({ ok: false, error: 'memory_save requires label and content.' });
            }
            handleAddMemoryNote(label, content, tier);
            return JSON.stringify({ ok: true, saved: { label, content, tier } });
          }
          if (tool === 'reminder_create') {
            const title = String(args.title ?? '').trim().slice(0, 80);
            const rPrompt = String(args.prompt ?? '').trim().slice(0, 300);
            const cadenceRaw = String(args.cadence ?? 'once');
            const cadence: ReminderCadence =
              cadenceRaw === 'daily' || cadenceRaw === 'weekly' ? cadenceRaw : 'once';
            if (!title || !rPrompt) {
              return JSON.stringify({ ok: false, error: 'reminder_create requires title and prompt.' });
            }
            handleAddReminder(title, rPrompt, cadence);
            return JSON.stringify({ ok: true, created: { title, cadence } });
          }
          if (tool === 'deliverables_search') {
            const q = String(args.query ?? '').trim().toLowerCase();
            const hits = tasks
              .flatMap((t) => t.artifacts.map((a) => ({ task: t.title, title: a.title, type: a.type })))
              .filter((item) => !q || item.title.toLowerCase().includes(q) || item.task.toLowerCase().includes(q))
              .slice(0, 15);
            return JSON.stringify({ ok: true, count: hits.length, deliverables: hits });
          }
          if (tool === 'open_route') {
            const routePath = String(args.path ?? '/').trim();
            const parsed = parseLocationPath(routePath);
            setView(parsed.view);
            if (parsed.view === 'settings') setSettingsTab(parsed.settingsTab);
            return JSON.stringify({ ok: true, navigatedTo: getPathForLocation(parsed.view, parsed.settingsTab) });
          }

          // Server-backed unified dispatcher
          const r = await fetch('/api/tools/call', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({ tool, args }),
          });
          const data = (await r.json()) as { ok?: boolean; result?: Record<string, unknown>; error?: string };

          // If the AI directly rendered a 3D model via sculta_render, attach the quad preview right inside Chat!
          if (tool === 'sculta_render' && r.ok && data.ok && data.result?.pngDataUrl && data.result?.observation) {
            const obs = data.result.observation as {
              elapsed_ms?: number;
              parts?: Record<string, { verts: number; tris: number; watertight: boolean; size: [number, number, number] }>;
            };
            if (obs.parts) {
              const partValues = Object.values(obs.parts);
              const firstSize = partValues[0]?.size;
              toolDrivenScultaPreview = {
                code: String(args.code ?? ''),
                scene: Boolean(args.scene),
                pngDataUrl: String(data.result.pngDataUrl),
                watertight: partValues.length > 0 && partValues.every((p) => p.watertight),
                verts: partValues.reduce((s, p) => s + (p.verts || 0), 0),
                tris: partValues.reduce((s, p) => s + (p.tris || 0), 0),
                partsCount: partValues.length,
                elapsedMs: Math.round(obs.elapsed_ms ?? 0),
                sizeLabel: firstSize
                  ? `${firstSize[0].toFixed(0)} × ${firstSize[1].toFixed(0)} × ${firstSize[2].toFixed(0)} mm`
                  : 'CAD solid',
              };
            }
          }
          return JSON.stringify(data).slice(0, 4200);
        } catch (err) {
          return JSON.stringify({ ok: false, error: err instanceof Error ? err.message : 'Tool failed.' });
        }
      };

      const maxToolRounds = agentToolsEnabled ? 5 : 0;
      let conversationMessages: Array<{ role: 'user' | 'assistant'; content: string }> = outgoingMessages.map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const seenCitations: Citation[] = [];

      for (let round = 0; round <= maxToolRounds; round++) {
        const turnResult = await executeSingleModelTurn(
          round === 0 ? outgoingMessages : conversationMessages
        );
        usedModelLabel = turnResult.modelLabel;
        if (turnResult.citations.length > 0) {
          seenCitations.push(...turnResult.citations);
        }

        const requestedCalls = agentToolsEnabled ? parseToolCallsFromReply(turnResult.text, 4) : [];
        if (requestedCalls.length === 0 || round === maxToolRounds) {
          rawReply = stripToolCallsFromReply(turnResult.text);
          break;
        }

        // Stage 2: Automatically grant any deferred tool the model invokes directly mid-task
        const newlyAutoUnlocked: string[] = [];
        for (const call of requestedCalls) {
          if (call.tool !== 'request_tools' && !activeGrantedTools.has(call.tool)) {
            activeGrantedTools.add(call.tool);
            newlyAutoUnlocked.push(call.tool);
            if (!autoProvisionedMidTask.includes(call.tool)) {
              autoProvisionedMidTask.push(call.tool);
            }
          }
        }
        const unlockNote =
          newlyAutoUnlocked.length > 0
            ? describeToolsForUnlock(newlyAutoUnlocked).schemaBlock
            : '';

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
                            {
                              ...liveSteps[1],
                              status: 'running',
                              label:
                                newlyAutoUnlocked.length > 0
                                  ? `Auto-unlocked ${newlyAutoUnlocked.join(', ')} & running ${requestedCalls.map((c) => c.tool).join(', ')}…`
                                  : `Running tool${requestedCalls.length > 1 ? 's' : ''}: ${requestedCalls.map((c) => c.tool).join(', ')}…`,
                            },
                            liveSteps[2],
                          ],
                        }
                      : m
                  ),
                }
              : t
          )
        );

        const toolOutputs = await Promise.all(
          requestedCalls.map(async (call) => {
            const label = `tool:${call.tool}`;
            if (!executedApiLabels.includes(label)) executedApiLabels.push(label);
            const resultJson = await executeConnectedTool(call);
            return fenceUntrustedData(`tool-result:${call.tool}`, resultJson);
          })
        );

        conversationMessages = [
          ...conversationMessages,
          { role: 'assistant', content: turnResult.text },
          {
            role: 'user',
            content:
              (unlockNote
                ? `Auto-provisioned mid-task tool schema(s):\n${unlockNote}\n\n`
                : '') +
              `Tool results for your requested call(s):\n\n${toolOutputs.join('\n\n')}\n\n` +
              `Continue solving the user's task with these real outputs. If you need any additional tool, request or call it directly and the app will auto-grant it; otherwise give a crisp final answer.`,
          },
        ];
      }
      if (autoProvisionedMidTask.length > 0) {
        executedApiLabels.push(`auto-unlocked:${autoProvisionedMidTask.join('+')}`);
      }
      citations = seenCitations;

      // Automatically compile & render any ```sculta CAD block directly inside chat
      let autoScultaPreview: AgentMessage['autoScultaPreview'] = toolDrivenScultaPreview;
      const scultaBlockMatch = rawReply.match(/```sculta\s*\n([\s\S]*?)```/i);
      if (!autoScultaPreview && scultaBlockMatch?.[1]?.trim()) {
        const scultaCode = scultaBlockMatch[1].trim();
        const partAssignments = scultaCode
          .split('\n')
          .filter((ln) => /^[a-zA-Z_][a-zA-Z0-9_]*\s*=/.test(ln.trim())).length;
        const isScene =
          partAssignments > 1 ||
          /\b(assembly|kit|pair|multi-?part|scene|cubesat|drone|quadcopter)\b/i.test(text);
        try {
          const evalRes = await fetch('/api/sculta/eval', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              code: scultaCode,
              strict: true,
              scene: isScene,
              view: 'quad',
              mode: 'shaded',
              size: 480,
            }),
          });
          const evalData = (await evalRes.json()) as {
            ok?: boolean;
            pngDataUrl?: string;
            observation?: {
              elapsed_ms?: number;
              parts?: Record<
                string,
                {
                  verts: number;
                  tris: number;
                  watertight: boolean;
                  size: [number, number, number];
                }
              >;
            };
          };
          if (evalRes.ok && evalData.ok && evalData.pngDataUrl && evalData.observation?.parts) {
            const partValues = Object.values(evalData.observation.parts);
            const verts = partValues.reduce((sum, p) => sum + (p.verts || 0), 0);
            const tris = partValues.reduce((sum, p) => sum + (p.tris || 0), 0);
            const watertight = partValues.length > 0 && partValues.every((p) => p.watertight);
            const firstSize = partValues[0]?.size;
            const sizeLabel = firstSize
              ? `${firstSize[0].toFixed(0)} × ${firstSize[1].toFixed(0)} × ${firstSize[2].toFixed(0)} mm`
              : 'CAD solid';
            autoScultaPreview = {
              code: scultaCode,
              scene: isScene,
              pngDataUrl: evalData.pngDataUrl,
              watertight,
              verts,
              tris,
              partsCount: partValues.length,
              elapsedMs: Math.round(evalData.observation.elapsed_ms ?? 0),
              sizeLabel,
            };
            if (!executedApiLabels.includes('Sculta 3D')) {
              executedApiLabels.push('Sculta 3D');
            }
          }
        } catch {
          // Non-fatal: user can still copy/open the script inside Sculta 3D Studio.
        }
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
                          autoPlan?.hasMatches ||
                          autoScultaPreview ||
                          autoBrowserSnapshot ||
                          mergedTools.activeToolLabels.length > 0
                            ? [
                                deployedCountLabel ? `Deployed ${deployedCountLabel}` : null,
                                ...executedApiLabels,
                                ...(mergedTools.shouldIncludeSandboxHint &&
                                !executedApiLabels.includes('Code Sandbox')
                                  ? ['Code Sandbox']
                                  : []),
                                ...(mergedTools.shouldIncludeDesignHint &&
                                !executedApiLabels.includes('Design Studio')
                                  ? ['Design Studio']
                                  : []),
                                ...(mergedTools.shouldEnableWebSearch &&
                                !executedApiLabels.includes('Web Search')
                                  ? ['Web Search']
                                  : []),
                                ...(autoPlan?.matchedSkills ?? [])
                                  .slice(0, 2)
                                  .map((s) => s.name.replace(/\s*\([^)]*\)/g, '')),
                              ]
                                .filter(Boolean)
                                .join(' · ') || autoPlan?.summary
                            : undefined,
                        suggestedStudio: autoScultaPreview
                          ? 'sculta'
                          : autoBrowserSnapshot
                            ? 'browser'
                            : mergedTools.shouldRunSwarm
                              ? 'swarm'
                              : mergedTools.shouldIncludeSandboxHint
                                ? 'sandbox'
                                : (autoPlan?.suggestedStudio ?? undefined),
                        autoSwarmReports,
                        autoBrowserSnapshot,
                        autoScultaPreview,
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
        setWorkbenchTab('files');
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

  runAgentRef.current = runAgent;

  const handleApplySlashCommand = (item: SlashCommandItem) => {
    const stripped = activeSlashMatch
      ? prompt.slice(0, prompt.length - activeSlashMatch[1].length)
      : prompt;
    setPrompt(stripped);
    setSlashMenuIndex(0);
    setSlashMenuDismissed(false);

    if (item.kind === 'tool' && item.toolId) {
      setSelectedChatTools((prev) =>
        prev.includes(item.toolId!) ? prev : [...prev, item.toolId!]
      );
      if (item.workbenchTab) {
        setWorkbenchTab(item.workbenchTab);
      }
      return;
    }
    if (item.kind === 'workbench' && item.workbenchTab) {
      openWorkbenchInChat(item.workbenchTab, item.settingsTab);
      return;
    }
    if (item.actionId === 'export-backup') {
      handleExportBackup();
    } else if (item.actionId === 'new-chat') {
      handleNewTask();
    } else {
      const customMacro = suiteState.macros.find((m) => m.command === item.command);
      if (customMacro) {
        setSelectedChatTools(customMacro.tools);
        setPrompt((prev) => `${prev}${prev.trim() ? ' ' : ''}${customMacro.prompt}`);
      }
    }
  };

  const extensionsViewProps: React.ComponentProps<typeof ExtensionsHubView> = {
    enabledConnectorIds,
    onToggleConnector: (id) =>
      setEnabledConnectorIds((prev) =>
        prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
      ),
    skills,
    onToggleSkill: (id) =>
      setSkills((prev) => prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s))),
    onAddSkill: (newSkill) =>
      setSkills((prev) => [
        { ...newSkill, id: `skill-custom-${Date.now()}`, isCustom: true },
        ...prev,
      ]),
    onDeleteSkill: (id) => setSkills((prev) => prev.filter((s) => s.id !== id)),
    mcpTools,
    onInstallMcpTool: (tool) =>
      setMcpTools((prev) => [...prev, { ...tool, id: `mcp-${Date.now()}` }]),
    savedDirectApps,
    onSaveDirectApps: setSavedDirectApps,
    pairedProviders,
    oauthRedirectUri,
    onRefreshPairedStatus: refreshPairedStatus,
    localBridgeUrl,
    onLocalBridgeUrlChange: setLocalBridgeUrl,
    localBridgeConnected,
    localBridgeUser,
    onLocalBridgeState: (connected, user) => {
      setLocalBridgeConnected(connected);
      setLocalBridgeUser(user);
    },
    googleCheckingAuth,
    googleSigningIn,
    googleAuthError,
    googleUserEmail,
    googleUserName,
    googleAccessToken,
    onGoogleSignIn: handleGoogleSignIn,
    onGoogleSignOut: handleGoogleSignOut,
    onGoogleAuthExpired: () => {
      setGoogleAccessToken(null);
      setGoogleAuthError('Your Google session expired. Please sign in again.');
    },
    onSendContextToWorkspace: (promptText) => {
      setActiveTaskId(null);
      setSelectedArtifactId(null);
      setView('workspace');
      setPrompt(promptText);
    },
    apiHubPool,
    autoApiEnabled,
    onToggleAutoApi: () => setAutoApiEnabled((v) => !v),
    onToggleApiPoolEntry: (id) =>
      setApiHubPool((prev) => prev.map((e) => (e.id === id ? { ...e, enabled: !e.enabled } : e))),
    onAddCustomApiPoolEntry: ({ name, url, category, description }) =>
      setApiHubPool((prev) => {
        if (!isSafeHttpUrl(url)) return prev;
        const norm = url.trim().replace(/\/+$/, '').toLowerCase();
        if (prev.some((e) => e.url.trim().replace(/\/+$/, '').toLowerCase() === norm)) return prev;
        const tokens = `${name} ${category} ${description}`
          .toLowerCase()
          .replace(/[^a-z0-9\s-]/g, ' ')
          .split(/\s+/)
          .filter((t) => t.length >= 3);
        const entry: UnifiedApiEntry = {
          id: `custom:${Date.now()}`,
          source: 'custom',
          name: name.trim().slice(0, 80),
          category: category.trim().slice(0, 40) || 'Custom',
          description: description.trim().slice(0, 200),
          url: url.trim(),
          auth: 'No',
          keywords: Array.from(new Set(tokens)).slice(0, 20),
          enabled: true,
        };
        return [entry, ...prev];
      }),
    onRemoveApiPoolEntry: (id) => setApiHubPool((prev) => prev.filter((e) => e.id !== id)),
    onTogglePublicApiInPool: (entry) =>
      setApiHubPool((prev) => {
        const norm = entry.url.trim().replace(/\/+$/, '').toLowerCase();
        const exists = prev.some((e) => e.url.trim().replace(/\/+$/, '').toLowerCase() === norm);
        if (exists) {
          return prev.filter((e) => e.url.trim().replace(/\/+$/, '').toLowerCase() !== norm);
        }
        return [publicApiToUnifiedEntry(entry), ...prev];
      }),
  };

  const settingsRoomBaseProps: Omit<
    React.ComponentProps<typeof SettingsRoomView>,
    'activeTab' | 'onTabChange'
  > = {
    engineLabel,
    modelConfig,
    hasSessionApiKey: Boolean(memoryAuthToken.trim()),
    onOpenConnectModel: () => setConnectorOpen(true),
    backupCounts: {
      tasks: tasks.length,
      memoryNotes: memoryNotes.length,
      reminders: reminders.length,
      savedScultaModels: savedScultaModels.length,
      browserBookmarks: browserBookmarks.length,
    },
    onExportBackup: handleExportBackup,
    onTriggerImportBackup: handleTriggerImportBackup,
    memoryProps: {
      memoryEnabled,
      onToggleMemoryEnabled: setMemoryEnabled,
      memoryNotes,
      onAddNote: handleAddMemoryNote,
      onUpdateNote: handleUpdateMemoryNote,
      onToggleNote: handleToggleMemoryNote,
      onDeleteNote: handleDeleteMemoryNote,
      onPruneExpired: handlePruneExpiredMemory,
      onClearAllMemory: handleClearAllMemory,
      identity,
      onUpdateIdentity: setIdentity,
      reminders,
      onAddReminder: handleAddReminder,
      onToggleReminder: handleToggleReminder,
      onDeleteReminder: handleDeleteReminder,
      onRunReminder: handleRunReminder,
    },
    systemProps: {
      traces,
      onClearTraces: () => setTraces([]),
      mcpTools,
      onToggleToolEnabled: (id) =>
        setMcpTools((prev) => prev.map((t) => (t.id === id ? { ...t, enabled: !t.enabled } : t))),
      onToggleToolApproval: (id) =>
        setMcpTools((prev) =>
          prev.map((t) => (t.id === id ? { ...t, requiresApproval: !t.requiresApproval } : t))
        ),
      onAddCustomMcpTool: (name, serverUrl, description) =>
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
        ]),
      onDeleteMcpTool: (id) => setMcpTools((prev) => prev.filter((t) => t.id !== id)),
    },
    routesProps: {
      armedApiCount: apiHubPool.filter((a) => a.enabled && a.auth === 'No').length,
      connectedPairedCount:
        pairedProviders.filter((p) => p.connected).length +
        (localBridgeConnected ? 1 : 0) +
        (googleAccessToken ? 1 : 0),
      memoryCount: memoryNotes.length,
      deliverablesCount: tasks.reduce((sum, t) => sum + t.artifacts.length, 0),
      onNavigateRoute: (route) => {
        setView(route.view);
        if (route.view === 'settings' && route.settingsTab) {
          setSettingsTab(route.settingsTab);
        }
      },
      onAskAiToUse: (promptText) => {
        setView('workspace');
        setPrompt(promptText);
      },
    },
    onUseStarterPrompt: handleUseStarterPrompt,
  };

  const suiteViewProps: React.ComponentProps<typeof AtelierSuiteView> = {
    suiteState,
    onUpdateSuiteState: setSuiteState,
    memoryNotes,
    onRunInChat: (starterPrompt, tools, browserUrl) => {
      setSelectedChatTools(tools);
      if (browserUrl) setChatBrowserUrl(browserUrl);
      setPrompt(starterPrompt);
      setView('workspace');
      setMobileSidebarOpen(false);
    },
    onOpenWorkbenchTab: (tab) => {
      setWorkbenchTab(tab);
      setView('workspace');
      setMobilePreviewOpen(true);
    },
    onOpenScultaCode: (code) => {
      handleOpenScultaInStudio(code, code.includes('\n') && code.split('\n').length > 4);
    },
    workspaceBackupFactory: () =>
      buildWorkspaceBackup({
        tasks,
        memoryNotes,
        reminders,
        identity,
        skills,
        customScultaModels: savedScultaModels,
        browserBookmarks,
      }),
    onImportBundleSuite: (nextSuite) => {
      setSuiteState(nextSuite);
      setBackupNotice({ tone: 'ok', text: 'Imported Universal .atelier bundle into all 10 groups.' });
    },
  };

  const renderSidebarContent = (isMobileDrawer: boolean) => {
    const go = (fn: () => void) => {
      fn();
      if (isMobileDrawer) setMobileNavOpen(false);
    };

    const navItemClass = (active: boolean) =>
      `w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-xl text-[13.5px] transition-colors ${
        active
          ? 'bg-panel text-ink font-medium shadow-[0_1px_2px_rgba(0,0,0,0.04)]'
          : 'text-ink-secondary hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-ink'
      }`;

    return (
      <div className="h-full flex flex-col justify-between bg-rail select-none">
        {/* Top Brand + Controls */}
        <div className="flex flex-col min-h-0 flex-1">
          <div className="h-14 px-3.5 flex items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={() => go(() => setView('hub'))}
              className="inline-flex items-center gap-2 text-ink hover:opacity-80 transition-opacity min-w-0"
              aria-label="Atelier Home"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
                className="shrink-0 text-ink"
              >
                <path
                  d="M12 2.75L4.5 20.25H7.8L9.65 15.85H14.35L16.2 20.25H19.5L12 2.75Z"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  strokeLinejoin="round"
                />
                <path d="M10.8 13.1H13.2L12 9.6L10.8 13.1Z" fill="currentColor" />
              </svg>
              <span className="font-serif-editorial text-[21px] font-medium leading-none tracking-[-0.02em] truncate">
                atelier
              </span>
            </button>

            <div className="flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => go(() => setCommandPaletteOpen(true))}
                title="Search & jump (⌘K)"
                aria-label="Open command palette"
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-black/[0.04] dark:hover:bg-white/[0.05] transition-colors"
              >
                <Search className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  isMobileDrawer ? setMobileNavOpen(false) : setSidebarCollapsed(true)
                }
                title={isMobileDrawer ? 'Close menu' : 'Collapse sidebar'}
                aria-label={isMobileDrawer ? 'Close navigation menu' : 'Collapse sidebar'}
                className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-black/[0.04] dark:hover:bg-white/[0.05] transition-colors"
              >
                {isMobileDrawer ? <X className="w-4 h-4" /> : <PanelLeft className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {/* Scrollable Nav Sections */}
          <nav
            aria-label="Primary navigation"
            className="flex-1 overflow-y-auto px-2.5 pb-4 space-y-5"
          >
            {/* Core Actions */}
            <div className="space-y-0.5 pt-1">
              <button
                type="button"
                onClick={() =>
                  go(() => {
                    setActiveTaskId(null);
                    setSelectedArtifactId(null);
                    setPrompt('');
                    setView('hub');
                  })
                }
                className={navItemClass(view === 'hub')}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <SquarePen className="w-4 h-4 shrink-0" />
                  <span className="truncate">New task</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => go(() => navigateToRoom('library'))}
                className={navItemClass(view === 'library')}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span className="truncate">Library</span>
                </span>
                {allArtifacts.length > 0 && (
                  <span className="text-[11px] tabular-nums text-ink-muted shrink-0">
                    {allArtifacts.length}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => go(() => setView('workspace'))}
                className={navItemClass(view === 'workspace')}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <MessageSquare className="w-4 h-4 shrink-0" />
                  <span className="truncate">Chats</span>
                </span>
                {tasks.length > 0 && (
                  <span className="text-[11px] tabular-nums text-ink-muted shrink-0">
                    {tasks.length}
                  </span>
                )}
              </button>
            </div>

            {/* My Atelier */}
            <div className="space-y-1">
              <div className="px-2.5 text-[11.5px] font-medium text-ink-muted">
                My Atelier
              </div>
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => go(() => navigateToRoom('extensions'))}
                  className={navItemClass(view === 'extensions')}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Blocks className="w-4 h-4 shrink-0" />
                    <span className="truncate">Plugins & Skills</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => go(() => navigateToRoom('routes'))}
                  className={navItemClass(view === 'settings' && settingsTab === 'routes')}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Network className="w-4 h-4 shrink-0" />
                    <span className="truncate">Routes & Tools</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => go(() => navigateToRoom('memory'))}
                  className={navItemClass(view === 'settings' && settingsTab === 'memory')}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Clock className="w-4 h-4 shrink-0" />
                    <span className="truncate">Automations</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => go(() => navigateToRoom('browser'))}
                  className={navItemClass(view === 'browser')}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Monitor className="w-4 h-4 shrink-0" />
                    <span className="truncate">Computers</span>
                  </span>
                </button>
              </div>
            </div>

            {/* Explore */}
            <div className="space-y-1">
              <div className="px-2.5 text-[11.5px] font-medium text-ink-muted">
                Explore
              </div>
              <div className="space-y-0.5">
                <button
                  type="button"
                  onClick={() => go(() => navigateToRoom('sandbox'))}
                  className={navItemClass(view === 'sandbox')}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <AppWindow className="w-4 h-4 shrink-0" />
                    <span className="truncate">Websites</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => go(() => navigateToRoom('design'))}
                  className={navItemClass(view === 'design')}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Presentation className="w-4 h-4 shrink-0" />
                    <span className="truncate">Slides & Design</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => go(() => navigateToRoom('sculta'))}
                  className={navItemClass(view === 'sculta')}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Box className="w-4 h-4 shrink-0" />
                    <span className="truncate">Sculta 3D</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => go(() => navigateToRoom('swarm'))}
                  className={navItemClass(view === 'swarm')}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Layers className="w-4 h-4 shrink-0" />
                    <span className="truncate">Agent Swarm</span>
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => go(() => navigateToRoom('suite'))}
                  className={navItemClass(view === 'suite')}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <LayoutGrid className="w-4 h-4 shrink-0" />
                    <span className="truncate">All 200 Suite</span>
                  </span>
                </button>
              </div>
            </div>
          </nav>
        </div>

        {/* Bottom Workspace Profile / Theme / Settings Bar */}
        <div className="px-2.5 py-2.5 border-t border-hairline flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={() => go(() => navigateToRoom('backup'))}
            className="flex items-center gap-2.5 min-w-0 px-1.5 py-1 rounded-xl hover:bg-black/[0.04] dark:hover:bg-white/[0.05] transition-colors flex-1 text-left"
          >
            <span className="w-7 h-7 rounded-full bg-[#1C1D1F] dark:bg-[#F2F3F5] text-white dark:text-[#111317] text-xs font-semibold inline-flex items-center justify-center shrink-0">
              A
            </span>
            <span className="text-[13px] font-medium text-ink truncate">Atelier Local</span>
          </button>

          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              title={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-black/[0.04] dark:hover:bg-white/[0.05] transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() =>
                go(() => {
                  setSettingsTab('model');
                  setView('settings');
                })
              }
              title="Settings"
              aria-label="Open Settings"
              className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-ink-secondary hover:text-ink hover:bg-black/[0.04] dark:hover:bg-white/[0.05] transition-colors"
            >
              <Settings2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="h-screen w-full flex flex-col lg:flex-row bg-canvas text-ink overflow-hidden">
      {/* Desktop Collapsible Editorial Sidebar */}
      {!sidebarCollapsed && (
        <aside
          aria-label="Workspace sidebar"
          className="hidden lg:block w-[248px] shrink-0 border-r border-hairline"
        >
          {renderSidebarContent(false)}
        </aside>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/35 backdrop-blur-[1px]"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside
            aria-label="Mobile workspace sidebar"
            className="relative z-10 w-[268px] max-w-[85vw] h-full border-r border-hairline shadow-xl"
          >
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col bg-canvas">
        {/* Serene Minimal Top Bar */}
        <header
          className={`h-14 px-4 sm:px-6 flex items-center justify-between gap-4 shrink-0 ${
            view === 'hub' ? 'bg-canvas' : 'border-b border-hairline bg-canvas/95 backdrop-blur-md'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-8 h-8 inline-flex items-center justify-center rounded-lg text-ink-secondary hover:bg-subtle shrink-0"
            >
              <PanelLeft className="w-4 h-4" />
            </button>

            {sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                title="Expand sidebar"
                aria-label="Expand sidebar"
                className="hidden lg:inline-flex w-8 h-8 items-center justify-center rounded-lg text-ink-secondary hover:bg-subtle shrink-0"
              >
                <PanelLeft className="w-4 h-4" />
              </button>
            )}

            {/* Clean Model Selector Button (matching reference top-left) */}
            <button
              type="button"
              onClick={() => setConnectorOpen(true)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[15px] font-medium text-ink hover:bg-subtle/80 transition-colors whitespace-nowrap shrink-0"
            >
              <span className="max-w-[200px] sm:max-w-[280px] truncate">{engineLabel}</span>
              <ChevronDown className="w-3.5 h-3.5 text-ink-muted shrink-0" />
            </button>

            {/* Quiet contextual breadcrumb inside non-home rooms */}
            {view !== 'hub' && (
              <div className="hidden md:flex items-center gap-2 min-w-0 text-sm text-ink-muted pl-1">
                <span aria-hidden="true">/</span>
                <span className="text-ink-secondary truncate">
                  {view === 'workspace'
                    ? activeTask?.title || 'Chat'
                    : isStudioView
                      ? STUDIO_NAV_ITEMS.find((s) => s.id === view)?.label
                      : view === 'extensions'
                        ? 'Plugins & APIs'
                        : 'Settings'}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {backupNotice && (
              <div
                className={`hidden md:inline-flex items-center gap-2 px-3 py-1 rounded-lg text-xs border ${
                  backupNotice.tone === 'ok'
                    ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                    : 'border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-200'
                }`}
              >
                <span className="truncate max-w-[220px]">{backupNotice.text}</span>
                <button
                  type="button"
                  onClick={() => setBackupNotice(null)}
                  aria-label="Dismiss backup notice"
                  className="opacity-70 hover:opacity-100"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}

            {view === 'workspace' && (
              <>
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(true)}
                  aria-label="Open chat history"
                  className="lg:hidden w-8 h-8 inline-flex items-center justify-center rounded-lg border border-hairline text-ink-secondary hover:bg-subtle shrink-0"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setMobilePreviewOpen((o) => !o)}
                  aria-label="Toggle live workbench panel"
                  className="xl:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-hairline bg-panel rounded-lg hover:bg-subtle whitespace-nowrap"
                >
                  <PanelRight className="w-3.5 h-3.5" />
                  Workbench
                  {activeTask && activeTask.artifacts.length > 0 ? ` (${activeTask.artifacts.length})` : ''}
                </button>
              </>
            )}

            {/* Compact split action group (echoing reference top-right pill rhythm, truthful labels) */}
            <div className="hidden sm:inline-flex items-center h-9 rounded-full border border-[#EAEAE6] dark:border-[#262B35] bg-white dark:bg-[#17191E] text-xs overflow-hidden shrink-0">
              <button
                type="button"
                onClick={() => navigateToRoom('routes')}
                className="px-3.5 h-full text-ink-secondary hover:text-ink hover:bg-[#F7F7F5] dark:hover:bg-[#22262F] transition-colors whitespace-nowrap tabular-nums"
              >
                {AGENT_TOOLS.length} tools
              </button>
              <span className="w-px h-4 bg-[#EAEAE6] dark:bg-[#262B35]" aria-hidden="true" />
              <button
                type="button"
                onClick={() => navigateToRoom('extensions')}
                className="px-3.5 h-full font-medium text-[#2554E8] dark:text-[#5C8DFF] hover:bg-[#F7F7F5] dark:hover:bg-[#22262F] transition-colors whitespace-nowrap"
              >
                API Hub
              </button>
            </div>

            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              title="Command palette (⌘K)"
              aria-label="Open command palette"
              className="w-9 h-9 rounded-full border border-[#EAEAE6] dark:border-[#262B35] bg-white dark:bg-[#17191E] text-ink-secondary hover:text-ink hover:bg-[#F7F7F5] dark:hover:bg-[#22262F] inline-flex items-center justify-center transition-colors shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Dedicated Studio Room Switcher Bar (shown ONLY inside the Studios room) */}
        {isStudioView && (
          <div className="px-4 sm:px-6 border-b border-hairline bg-canvas overflow-x-auto shrink-0">
            <nav
              aria-label="Studio rooms"
              className="flex items-center gap-1 py-1.5 min-w-max"
            >
              {STUDIO_NAV_ITEMS.map((studio) => {
                const Icon = studio.icon;
                const active = view === studio.id;
                return (
                  <button
                    key={studio.id}
                    type="button"
                    onClick={() => {
                      setLastStudioView(studio.id);
                      setView(studio.id);
                    }}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap ${
                      active
                        ? 'bg-subtle text-ink'
                        : 'text-ink-secondary hover:text-ink hover:bg-subtle/60'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 shrink-0 ${
                        active ? 'text-ink' : 'text-ink-muted'
                      }`}
                    />
                    <span>{studio.label}</span>
                    {studio.id === 'library' && allArtifacts.length > 0 && (
                      <span className="text-[11px] font-mono tabular-nums text-ink-muted">
                        {allArtifacts.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>
        )}

        {/* Body */}
        <main className="flex-1 min-h-0 overflow-hidden">
          {view === 'hub' ? (
            <AtelierHubView
              engineLabel={engineLabel}
              tasks={tasks}
              artifactCount={allArtifacts.length}
              connectedCount={connectedExtensionsCount}
              enabledSkillCount={skills.filter((s) => s.enabled).length}
              memoryCount={memoryEnabled ? memoryNotes.filter((n) => n.enabled).length : 0}
              savedScultaCount={savedScultaModels.length}
              bookmarks={browserBookmarks}
              autoApiEnabled={autoApiEnabled}
              armedApiCount={apiHubPool.filter((a) => a.enabled && a.auth === 'No').length}
              agentToolsEnabled={agentToolsEnabled}
              totalToolsCount={AGENT_TOOLS.length}
              selectedChatTools={selectedChatTools}
              onToggleChatTool={(id) =>
                setSelectedChatTools((prev) =>
                  prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
                )
              }
              onToggleAutoApi={() => setAutoApiEnabled((v) => !v)}
              onToggleAgentTools={() => setAgentToolsEnabled((v) => !v)}
              onNavigate={navigateToRoom}
              onQuickPrompt={handleQuickPromptFromHub}
              onSelectTask={handleSelectTask}
              onNewTask={handleNewTask}
              onOpenConnectModel={() => setConnectorOpen(true)}
              onOpenBookmark={handleOpenUrlInBrowser}
              onExportBackup={handleExportBackup}
            />
          ) : view === 'browser' ? (
            <AgentBrowserView
              activeModelLabel={engineLabel}
              initialUrl={browserDeepLink}
              bookmarks={browserBookmarks}
              onToggleBookmark={handleToggleBrowserBookmark}
              onRunModelPrompt={runModelPrompt}
              onSendToWorkspace={handleSendSynthesisToWorkspace}
            />
          ) : view === 'sculta' ? (
            <ScultaStudioView
              activeModelLabel={engineLabel}
              initialScript={scultaDeepLink}
              savedModels={savedScultaModels}
              onSaveModel={handleSaveScultaModel}
              onDeleteModel={handleDeleteScultaModel}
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
          ) : view === 'suite' ? (
            <AtelierSuiteView {...suiteViewProps} />
          ) : view === 'design' ? (
            <DesignStudioView
              onSaveArtifact={handleSaveDesignArtifact}
              onUsePrompt={handleUseStarterPrompt}
            />
          ) : view === 'extensions' ? (
            <ExtensionsHubView {...extensionsViewProps} />
          ) : view === 'library' ? (
            <LibraryView artifacts={allArtifacts} onOpenArtifact={handleOpenArtifactFromLibrary} />
          ) : view === 'settings' ? (
            <SettingsRoomView
              {...settingsRoomBaseProps}
              activeTab={settingsTab}
              onTabChange={setSettingsTab}
            />
          ) : (
            <div className="h-full flex overflow-hidden relative">
              {/* Mobile Task Drawer Backdrop */}
              {mobileSidebarOpen && (
                <div
                  className="fixed inset-0 z-30 bg-black/40 lg:hidden"
                  onClick={() => setMobileSidebarOpen(false)}
                  aria-hidden="true"
                />
              )}

              {/* Dedicated Full-Height Chat History Drawer (ONLY inside Chat room!) */}
              <aside
                aria-label="Recent chats"
                className={`fixed lg:static inset-y-0 left-0 z-40 w-[236px] shrink-0 flex flex-col bg-panel border-r border-hairline transition-transform duration-200 ${
                  mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
                }`}
              >
                <div className="p-3 space-y-2.5 border-b border-hairline shrink-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-ink">Chats</span>
                    <button
                      type="button"
                      onClick={() => setMobileSidebarOpen(false)}
                      aria-label="Close chat history"
                      className="lg:hidden w-7 h-7 inline-flex items-center justify-center rounded-md text-ink-muted hover:bg-subtle"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleNewTask}
                    className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold rounded-xl bg-[#14161A] dark:bg-[#F2F4F8] text-white dark:text-[#0A0C10] hover:opacity-90 transition-opacity"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    New Chat
                  </button>
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-ink-muted absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={taskSearch}
                      onChange={(e) => setTaskSearch(e.target.value)}
                      placeholder="Filter chats..."
                      aria-label="Filter chats"
                      className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg bg-subtle border border-hairline text-ink placeholder:text-ink-muted focus:outline-none focus:border-[#2554E8] dark:focus:border-[#5687FF]"
                    />
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
                  {filteredTasks.map((task) => {
                    const selected = activeTaskId === task.id;
                    return (
                      <div
                        key={task.id}
                        className={`group flex items-center gap-1 rounded-xl px-2.5 py-2 transition-colors ${
                          selected
                            ? 'bg-subtle text-ink ring-1 ring-[#E4E1D9] dark:ring-[#212734]'
                            : 'hover:bg-subtle/60 text-ink-secondary'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectTask(task)}
                          className="flex-1 min-w-0 text-left"
                        >
                          <div className="text-xs font-medium text-ink truncate">
                            {task.title}
                          </div>
                          <div className="text-[11px] text-ink-muted truncate mt-0.5 tabular-nums">
                            {task.artifacts.length} file{task.artifacts.length === 1 ? '' : 's'}
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteTask(task.id)}
                          aria-label={`Delete task ${task.title}`}
                          className="opacity-0 group-hover:opacity-100 focus:opacity-100 w-6 h-6 inline-flex items-center justify-center rounded text-ink-muted hover:text-red-600 hover:bg-panel transition-opacity shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                  {filteredTasks.length === 0 && (
                    <div className="py-8 text-center text-xs text-ink-muted">
                      No matching chats.
                    </div>
                  )}
                </div>
              </aside>

              {/* Left Thread Column */}
              <div
                className={`${
                  workbenchExpanded ? 'xl:hidden' : ''
                } flex-1 min-w-0 xl:max-w-[490px] 2xl:max-w-[540px] flex flex-col border-r border-hairline bg-panel`}
              >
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
                                            onClick={() => {
                                              if (msg.suggestedStudio === 'sculta' && msg.autoScultaPreview) {
                                                handleOpenScultaInStudio(
                                                  msg.autoScultaPreview.code,
                                                  msg.autoScultaPreview.scene
                                                );
                                              } else if (
                                                msg.suggestedStudio === 'browser' &&
                                                msg.autoBrowserSnapshot
                                              ) {
                                                handleOpenUrlInBrowser(msg.autoBrowserSnapshot.url);
                                              } else {
                                                openWorkbenchInChat(msg.suggestedStudio!);
                                              }
                                            }}
                                            className="font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                                          >
                                            {msg.suggestedStudio === 'swarm'
                                              ? 'Open in Agent Swarm →'
                                              : msg.suggestedStudio === 'browser'
                                                ? 'Open in Agent Browser →'
                                                : msg.suggestedStudio === 'sculta'
                                                  ? 'Open in Sculta 3D →'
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
                                    {msg.autoBrowserSnapshot && (
                                      <div className="mt-2 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex flex-wrap items-center justify-between gap-2">
                                        <div className="min-w-0 flex items-center gap-2.5">
                                          <div className="w-8 h-8 rounded-md bg-blue-50 dark:bg-blue-950/50 border border-blue-200/70 dark:border-blue-800/60 flex items-center justify-center shrink-0">
                                            <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                                          </div>
                                          <div className="min-w-0">
                                            <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                                              {msg.autoBrowserSnapshot.title}
                                            </div>
                                            <div className="text-[11px] font-mono text-zinc-500 truncate">
                                              ~{msg.autoBrowserSnapshot.estimatedTokens.toLocaleString()} tok ({msg.autoBrowserSnapshot.tokenSavingsPct}% smaller) · {msg.autoBrowserSnapshot.elementCount} refs ·{' '}
                                              {msg.autoBrowserSnapshot.injectionCount === 0
                                                ? 'Clean'
                                                : `${msg.autoBrowserSnapshot.injectionCount} flagged`}
                                            </div>
                                          </div>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleOpenUrlInBrowser(msg.autoBrowserSnapshot!.url)
                                          }
                                          className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                                        >
                                          Open in Agent Browser →
                                        </button>
                                      </div>
                                    )}
                                    {msg.autoScultaPreview && (
                                      <div className="mt-2 p-2.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 flex flex-col sm:flex-row items-start sm:items-center gap-3">
                                        <img
                                          src={msg.autoScultaPreview.pngDataUrl}
                                          alt="Compiled Sculta 3D quad preview"
                                          className="w-full sm:w-32 h-24 object-contain rounded-md bg-zinc-950 border border-zinc-200 dark:border-zinc-800 shrink-0"
                                        />
                                        <div className="min-w-0 flex-1 space-y-1">
                                          <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                              Sculta 3D Live Render
                                            </span>
                                            <span
                                              className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded ${
                                                msg.autoScultaPreview.watertight
                                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                                  : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                                              }`}
                                            >
                                              {msg.autoScultaPreview.watertight
                                                ? 'Watertight'
                                                : 'Check mesh'}
                                            </span>
                                          </div>
                                          <div className="text-[11px] font-mono text-zinc-500">
                                            {msg.autoScultaPreview.partsCount} part{msg.autoScultaPreview.partsCount === 1 ? '' : 's'} · {msg.autoScultaPreview.verts.toLocaleString()} verts · {msg.autoScultaPreview.tris.toLocaleString()} tris · {msg.autoScultaPreview.sizeLabel} · {msg.autoScultaPreview.elapsedMs}ms
                                          </div>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleOpenScultaInStudio(
                                                msg.autoScultaPreview!.code,
                                                msg.autoScultaPreview!.scene
                                              )
                                            }
                                            className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline pt-0.5"
                                          >
                                            Open & export in Sculta 3D (.GLB / .STEP / .STL) →
                                          </button>
                                        </div>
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
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 shrink-0">
                        <SlidersHorizontal className="w-3 h-3" />
                        Brief mode
                      </span>
                      <div
                        role="group"
                        aria-label="Prompt enhancement mode"
                        className="inline-flex items-center rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-100/80 dark:bg-zinc-900 p-0.5 shrink-0"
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
                        Auto{autoRouteEnabled ? '' : ': Off'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAutoApiEnabled((v) => !v)}
                        aria-pressed={autoApiEnabled}
                        title="Let the agent automatically call relevant keyless APIs from your Unified API Hub"
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                          autoApiEnabled
                            ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                            : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        <Globe className="w-3 h-3" />
                        {autoApiEnabled
                          ? `Auto-API (${apiHubPool.filter((a) => a.enabled && a.auth === 'No').length})`
                          : 'Auto-API: Off'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setAgentToolsEnabled((v) => !v)}
                        aria-pressed={agentToolsEnabled}
                        title="Allow your AI model to call all 16 connected tools (Web, APIs, Sculta 3D, Sandbox, Suite, Memory, Reminders, Deliverables & Navigation)"
                        className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                          agentToolsEnabled
                            ? 'border-zinc-900/20 dark:border-zinc-100/25 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                            : 'border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        <Wrench className="w-3 h-3" />
                        {agentToolsEnabled ? `Tools (${AGENT_TOOLS.length})` : 'Tools: Off'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSettingsTab('routes');
                          setView('settings');
                        }}
                        title="Inspect all connected routes, API endpoints, and AI-callable tools"
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Network className="w-3 h-3" />
                        Routes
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

                  {/* Multi-select Simultaneous Tools Strip (combine any tools on one message) */}
                  <div className="mb-2 space-y-1.5">
                    <div className="flex items-center flex-wrap gap-1 pb-0.5">
                      <span className="text-[10px] font-medium uppercase tracking-wider text-ink-muted pr-1 shrink-0">
                        Use now
                      </span>
                      {CHAT_TOOLS.map((tool) => {
                        const active = selectedChatTools.includes(tool.id);
                        const ToolIcon =
                          tool.id === 'browser'
                            ? Globe
                            : tool.id === 'sculta'
                              ? Box
                              : tool.id === 'swarm'
                                ? Layers
                                : tool.id === 'sandbox'
                                  ? TerminalSquare
                                  : tool.id === 'web'
                                    ? Search
                                    : Palette;
                        return (
                          <button
                            key={tool.id}
                            type="button"
                            onClick={() => toggleChatTool(tool.id)}
                            aria-pressed={active}
                            title={`${tool.shortHint} (${tool.slash})`}
                            className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                              active
                                ? 'border-[#2554E8] dark:border-[#5687FF] bg-[#2554E8]/10 dark:bg-[#5687FF]/15 text-[#2554E8] dark:text-[#7DA4FF]'
                                : 'border-hairline bg-subtle/60 text-ink-secondary hover:text-ink hover:border-strong'
                            }`}
                          >
                            <ToolIcon className="w-3 h-3 shrink-0" />
                            <span>{tool.label}</span>
                          </button>
                        );
                      })}
                      {selectedChatTools.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedChatTools([]);
                            setChatBrowserUrl('');
                          }}
                          className="ml-auto inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-ink-muted hover:text-ink whitespace-nowrap shrink-0"
                        >
                          <X className="w-3 h-3" />
                          Clear ({selectedChatTools.length})
                        </button>
                      )}
                    </div>

                    {suiteState.presets.length > 0 && (
                      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-[11px]">
                        <span className="text-[10px] font-medium uppercase tracking-wider text-ink-muted shrink-0">
                          Presets
                        </span>
                        {suiteState.presets.slice(0, 4).map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => {
                              setSelectedChatTools(preset.tools);
                              if (preset.defaultUrl) setChatBrowserUrl(preset.defaultUrl);
                            }}
                            className="px-2 py-0.5 rounded-md text-ink-secondary hover:text-ink hover:bg-subtle transition-colors whitespace-nowrap shrink-0"
                          >
                            {preset.name}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => openWorkbenchInChat('suite')}
                          className="ml-auto font-medium text-[#2554E8] dark:text-[#5687FF] hover:underline whitespace-nowrap shrink-0"
                        >
                          All 200 →
                        </button>
                      </div>
                    )}

                    {selectedChatTools.includes('browser') && (
                      <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-hairline bg-subtle/60">
                        <Globe className="w-3.5 h-3.5 text-[#2554E8] dark:text-[#5687FF] shrink-0" />
                        <input
                          type="url"
                          value={chatBrowserUrl}
                          onChange={(e) => setChatBrowserUrl(e.target.value)}
                          placeholder="Optional public URL to read in Agent Browser (e.g. https://news.ycombinator.com)"
                          aria-label="Agent Browser URL for this chat message"
                          className="flex-1 min-w-0 bg-transparent text-xs text-ink placeholder:text-ink-muted focus:outline-none"
                        />
                        {chatBrowserUrl && (
                          <button
                            type="button"
                            onClick={() => setChatBrowserUrl('')}
                            aria-label="Clear URL"
                            className="text-ink-muted hover:text-ink"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {liveMergedTools && liveMergedTools.activeToolLabels.length > 0 && (
                    <div className="mb-2 flex items-center justify-between gap-2 text-[11px] text-ink-secondary">
                      <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                        <Sparkles className="w-3 h-3 text-[#2554E8] dark:text-[#5687FF] shrink-0" />
                        <span className="truncate">
                          <span className="font-medium text-ink">
                            {selectedChatTools.length > 0 ? 'Running together:' : 'Auto:'}
                          </span>{' '}
                          {liveMergedTools.activeToolLabels.join(' + ')}
                        </span>
                      </span>
                      {liveAutoRoute?.suggestedStudio && (
                        <button
                          type="button"
                          onClick={() => openWorkbenchInChat(liveAutoRoute.suggestedStudio!)}
                          className="font-semibold text-[#2554E8] dark:text-[#5687FF] hover:underline whitespace-nowrap shrink-0"
                        >
                          {liveAutoRoute.suggestedStudio === 'swarm'
                            ? 'Open Swarm here →'
                            : liveAutoRoute.suggestedStudio === 'browser'
                              ? 'Open Browser here →'
                              : liveAutoRoute.suggestedStudio === 'sculta'
                                ? 'Open 3D CAD here →'
                                : 'Open Code here →'}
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

                  <div className="relative">
                    {matchingSlashCommands.length > 0 && (
                      <div
                        role="listbox"
                        aria-label="Slash commands"
                        className="absolute bottom-full left-0 right-0 mb-2 max-h-64 overflow-y-auto rounded-xl border border-hairline bg-panel shadow-xl p-1.5 z-30"
                      >
                        <div className="px-2 py-1 flex items-center justify-between text-[10px] font-medium uppercase tracking-wider text-ink-muted">
                          <span>Run tools or open inside Chat</span>
                          <span className="font-mono normal-case">↑↓ Enter Esc</span>
                        </div>
                        {matchingSlashCommands.map((item, idx) => {
                          const active = idx === slashMenuIndex % matchingSlashCommands.length;
                          const alreadyOn =
                            item.toolId ? selectedChatTools.includes(item.toolId) : false;
                          return (
                            <button
                              key={item.command}
                              type="button"
                              role="option"
                              aria-selected={active}
                              onMouseEnter={() => setSlashMenuIndex(idx)}
                              onClick={() => handleApplySlashCommand(item)}
                              className={`w-full px-2.5 py-2 rounded-lg text-left flex items-center justify-between gap-3 transition-colors ${
                                active ? 'bg-subtle text-ink' : 'text-ink-secondary hover:bg-subtle/60'
                              }`}
                            >
                              <div className="min-w-0 flex items-center gap-2.5">
                                <span className="font-mono text-[11px] font-semibold text-[#2554E8] dark:text-[#5687FF] shrink-0">
                                  {item.command}
                                </span>
                                <span className="text-xs font-medium text-ink truncate">
                                  {item.label}
                                </span>
                                <span className="hidden sm:inline text-[11px] text-ink-muted truncate">
                                  {item.description}
                                </span>
                              </div>
                              <span className="text-[10px] font-mono text-ink-muted shrink-0">
                                {alreadyOn
                                  ? 'ON'
                                  : item.kind === 'tool'
                                    ? 'Toggle'
                                    : item.kind === 'workbench'
                                      ? 'Open pane'
                                      : 'Action'}
                              </span>
                            </button>
                          );
                        })}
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
                          setSlashMenuDismissed(false);
                          setSlashMenuIndex(0);
                          if (briefOverride !== null) setBriefOverride(null);
                        }}
                        onKeyDown={(e) => {
                          if (matchingSlashCommands.length > 0) {
                            if (e.key === 'ArrowDown') {
                              e.preventDefault();
                              setSlashMenuIndex((i) => (i + 1) % matchingSlashCommands.length);
                              return;
                            }
                            if (e.key === 'ArrowUp') {
                              e.preventDefault();
                              setSlashMenuIndex(
                                (i) =>
                                  (i - 1 + matchingSlashCommands.length) %
                                  matchingSlashCommands.length
                              );
                              return;
                            }
                            if (e.key === 'Escape') {
                              e.preventDefault();
                              setSlashMenuDismissed(true);
                              return;
                            }
                            if ((e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey) {
                              e.preventDefault();
                              handleApplySlashCommand(
                                matchingSlashCommands[slashMenuIndex % matchingSlashCommands.length]
                              );
                              return;
                            }
                          }
                          if (e.key === 'Enter' && !e.shiftKey) {
                            e.preventDefault();
                            void runAgent();
                          }
                        }}
                        placeholder="Ask anything, toggle tools above, or type / to combine engines…"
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
              </div>

              {/* Right Live Embedded Workbench inside Chat (Files, Browser, 3D CAD, Swarm, Code, Design, Apps, Settings) */}
              <div
                className={`${
                  mobilePreviewOpen ? 'fixed inset-0 z-40 flex' : 'hidden'
                } xl:static xl:flex flex-1 min-w-0 flex-col bg-panel`}
              >
                <ChatWorkbenchPane
                  activeTab={workbenchTab}
                  onTabChange={setWorkbenchTab}
                  onCloseMobile={() => setMobilePreviewOpen(false)}
                  expanded={workbenchExpanded}
                  onToggleExpand={() => setWorkbenchExpanded((e) => !e)}
                  engineLabel={engineLabel}
                  artifacts={activeTask?.artifacts ?? []}
                  selectedArtifactId={selectedArtifactId}
                  onSelectArtifact={(id) => setSelectedArtifactId(id)}
                  onImageRendered={handleImageRendered}
                  browserDeepLink={browserDeepLink}
                  browserBookmarks={browserBookmarks}
                  onToggleBookmark={handleToggleBrowserBookmark}
                  scultaDeepLink={scultaDeepLink}
                  savedScultaModels={savedScultaModels}
                  onSaveScultaModel={handleSaveScultaModel}
                  onDeleteScultaModel={handleDeleteScultaModel}
                  onRunModelPrompt={runModelPrompt}
                  onSendToChat={handleSendSynthesisToWorkspace}
                  onSaveArtifact={handleSaveDesignArtifact}
                  onUseStarterPrompt={handleUseStarterPrompt}
                  extensionsProps={extensionsViewProps}
                  settingsProps={settingsRoomBaseProps}
                  suiteProps={suiteViewProps}
                  settingsTab={settingsTab}
                  onSettingsTabChange={setSettingsTab}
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
      {/* Mobile Bottom 5-Room Navigation Bar */}
      <nav
        aria-label="Mobile room navigation"
        className="lg:hidden h-14 px-2 border-t border-hairline bg-rail flex items-center justify-around shrink-0"
      >
        {(
          [
            { id: 'hub', label: 'Home', icon: LayoutGrid, active: view === 'hub' },
            { id: 'workspace', label: 'Chat', icon: MessageSquare, active: view === 'workspace' },
            { id: 'studios', label: 'Studios', icon: Boxes, active: isStudioView },
            { id: 'extensions', label: 'Connect', icon: Blocks, active: view === 'extensions' },
            { id: 'settings', label: 'Settings', icon: SlidersHorizontal, active: view === 'settings' },
          ] as const
        ).map((room) => {
          const Icon = room.icon;
          return (
            <button
              key={room.id}
              type="button"
              onClick={() => {
                if (room.id === 'studios') setView(lastStudioView);
                else setView(room.id);
              }}
              className={`flex-1 py-1.5 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                room.active
                  ? 'text-[#2554E8] dark:text-[#5687FF]'
                  : 'text-ink-secondary'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
              <span>{room.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Hidden JSON Backup Importer */}
      <input
        ref={backupFileInputRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={handleImportBackupFile}
      />

      {/* Global Command Palette (Cmd/Ctrl + K) */}
      <CommandPaletteModal
        open={commandPaletteOpen}
        darkMode={darkMode}
        tasks={tasks}
        onClose={() => setCommandPaletteOpen(false)}
        onNavigate={navigateToRoom}
        onNewTask={handleNewTask}
        onSelectTask={handleSelectTask}
        onOpenConnectModel={() => setConnectorOpen(true)}
        onToggleTheme={() => setDarkMode((d) => !d)}
        onExportBackup={handleExportBackup}
        onTriggerImportBackup={handleTriggerImportBackup}
      />
    </div>
  );
}
