import React from 'react';
import {
  BookmarkCheck,
  Compass,
  Download,
  HardDriveDownload,
  Network,
  Settings2,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type { ModelConfig } from '../types/agent';
import { CapabilitiesView } from './CapabilitiesView';
import { MemoryRemindersView } from './MemoryRemindersView';
import { RoutesMapView } from './RoutesMapView';
import { SystemSafetyView } from './SystemSafetyView';
import { AGENT_TOOLS } from '../utils/agentRouter';

export type SettingsTab = 'model' | 'routes' | 'memory' | 'safety' | 'backup' | 'guide';

export interface SettingsRoomViewProps {
  activeTab: SettingsTab;
  onTabChange: (tab: SettingsTab) => void;
  engineLabel: string;
  modelConfig: ModelConfig;
  hasSessionApiKey: boolean;
  onOpenConnectModel: () => void;
  backupCounts: {
    tasks: number;
    memoryNotes: number;
    reminders: number;
    savedScultaModels: number;
    browserBookmarks: number;
  };
  onExportBackup: () => void;
  onTriggerImportBackup: () => void;
  memoryProps: React.ComponentProps<typeof MemoryRemindersView>;
  systemProps: React.ComponentProps<typeof SystemSafetyView>;
  routesProps: React.ComponentProps<typeof RoutesMapView>;
  onUseStarterPrompt: (prompt: string) => void;
}

const SETTINGS_NAV: Array<{
  id: SettingsTab;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'model',
    label: 'AI Model',
    description: 'Endpoint, model ID & mode',
    icon: Settings2,
  },
  {
    id: 'routes',
    label: 'Routes & Tools',
    description: `${AGENT_TOOLS.length} AI tools & all URLs`,
    icon: Network,
  },
  {
    id: 'memory',
    label: 'Memory & Identity',
    description: 'Preferences & reminders',
    icon: BookmarkCheck,
  },
  {
    id: 'safety',
    label: 'Safety & Traces',
    description: 'Rate limits & audit log',
    icon: ShieldCheck,
  },
  {
    id: 'backup',
    label: 'Backup & Data',
    description: 'Local storage & JSON export',
    icon: HardDriveDownload,
  },
  {
    id: 'guide',
    label: 'Capabilities Guide',
    description: 'Examples & tips',
    icon: Compass,
  },
];

export function SettingsRoomView({
  activeTab,
  onTabChange,
  engineLabel,
  modelConfig,
  hasSessionApiKey,
  onOpenConnectModel,
  backupCounts,
  onExportBackup,
  onTriggerImportBackup,
  memoryProps,
  systemProps,
  routesProps,
  onUseStarterPrompt,
}: SettingsRoomViewProps) {
  return (
    <div className="h-full flex flex-col md:flex-row bg-canvas overflow-hidden">
      {/* Left Settings Sub-Navigation */}
      <aside className="md:w-[236px] shrink-0 border-b md:border-b-0 md:border-r border-hairline bg-panel overflow-x-auto md:overflow-y-auto">
        <div className="hidden md:block px-5 pt-6 pb-3">
          <h2 className="text-base font-display font-bold text-ink">Settings</h2>
          <p className="text-xs text-ink-muted mt-0.5">Models, memory, safety & backups</p>
        </div>
        <nav
          aria-label="Settings sections"
          className="flex md:flex-col gap-1 p-2.5 md:px-3 md:pb-6"
        >
          {SETTINGS_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left transition-colors whitespace-nowrap md:whitespace-normal shrink-0 ${
                  active
                    ? 'bg-subtle text-ink font-semibold'
                    : 'text-ink-secondary hover:bg-subtle/60 hover:text-ink'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-[#2554E8] dark:text-[#5687FF]' : 'text-ink-muted'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-medium">{item.label}</div>
                  <div className="hidden md:block text-[11px] font-normal text-ink-muted truncate">
                    {item.description}
                  </div>
                </div>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Active Settings Pane */}
      <div className="flex-1 min-w-0 min-h-0 overflow-y-auto">
        {activeTab === 'model' && (
          <div className="max-w-2xl mx-auto px-6 sm:px-10 py-10 space-y-8">
            <div className="space-y-1.5">
              <h1 className="text-2xl font-display font-bold text-ink">AI Model Connection</h1>
              <p className="text-sm text-ink-secondary leading-relaxed">
                Switch between the built-in engine or plug in any OpenAI-compatible API using just your Base URL, API Key, and Model ID.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-panel border border-hairline space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="text-xs text-ink-muted">Active Engine</div>
                  <div className="text-lg font-display font-semibold text-ink">{engineLabel}</div>
                </div>
                <button
                  type="button"
                  onClick={onOpenConnectModel}
                  className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#2554E8] dark:bg-[#5687FF] text-white hover:opacity-90 transition-opacity"
                >
                  Configure Model
                </button>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-hairline text-xs">
                <div>
                  <dt className="text-ink-muted">Connection Mode</dt>
                  <dd className="text-ink font-medium mt-1 font-mono">{modelConfig.mode}</dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Session API Key</dt>
                  <dd className="text-ink font-medium mt-1">
                    {hasSessionApiKey ? 'Loaded in memory only (never saved)' : 'Not set'}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-ink-muted">Base URL</dt>
                  <dd className="text-ink font-mono mt-1 break-all">
                    {modelConfig.baseUrl || 'Using built-in server route'}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Web Search</dt>
                  <dd className="text-ink font-medium mt-1">
                    {modelConfig.enableWebSearch ? 'Enabled' : 'Auto-routed per task'}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Auto-Render Deliverables</dt>
                  <dd className="text-ink font-medium mt-1">
                    {modelConfig.autoRenderMedia ? 'Enabled' : 'Manual'}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        )}

        {activeTab === 'backup' && (
          <div className="max-w-2xl mx-auto px-6 sm:px-10 py-10 space-y-8">
            <div className="space-y-1.5">
              <h1 className="text-2xl font-display font-bold text-ink">Backup & Local Data</h1>
              <p className="text-sm text-ink-secondary leading-relaxed">
                All workspace data is stored locally in your browser. Export a portable JSON snapshot anytime to back it up or move devices. API keys and OAuth tokens are never included.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {[
                { label: 'Tasks', value: backupCounts.tasks },
                { label: 'Memory', value: backupCounts.memoryNotes },
                { label: 'Reminders', value: backupCounts.reminders },
                { label: '3D Models', value: backupCounts.savedScultaModels },
                { label: 'Bookmarks', value: backupCounts.browserBookmarks },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="p-4 rounded-xl bg-panel border border-hairline text-center space-y-1"
                >
                  <div className="text-2xl font-display font-bold tabular-nums text-ink">
                    {stat.value}
                  </div>
                  <div className="text-xs text-ink-muted">{stat.label}</div>
                </div>
              ))}
            </div>

            <div className="p-6 rounded-2xl bg-panel border border-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-ink">Export Workspace Snapshot</h3>
                <p className="text-xs text-ink-secondary">
                  Downloads a clean v1 JSON file with chats, memory, skills, saved Sculta models, and bookmarks.
                </p>
              </div>
              <button
                type="button"
                onClick={onExportBackup}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-[#14161A] dark:bg-[#F2F4F8] text-white dark:text-[#0A0C10] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                Export JSON
              </button>
            </div>

            <div className="p-6 rounded-2xl bg-panel border border-hairline flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-ink">Restore From Backup</h3>
                <p className="text-xs text-ink-secondary">
                  Loads a previously exported Atelier Agent JSON backup file and updates your local workspace immediately.
                </p>
              </div>
              <button
                type="button"
                onClick={onTriggerImportBackup}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg border border-strong bg-panel text-ink hover:bg-subtle transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                Import JSON
              </button>
            </div>
          </div>
        )}

        {activeTab === 'routes' && <RoutesMapView {...routesProps} />}
        {activeTab === 'memory' && <MemoryRemindersView {...memoryProps} />}
        {activeTab === 'safety' && <SystemSafetyView {...systemProps} />}
        {activeTab === 'guide' && <CapabilitiesView onUsePrompt={onUseStarterPrompt} />}
      </div>
    </div>
  );
}
