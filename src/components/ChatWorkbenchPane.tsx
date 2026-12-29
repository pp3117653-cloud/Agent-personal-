import React from 'react';
import {
  Blocks,
  Box,
  FolderOpen,
  Globe,
  Layers,
  LayoutGrid,
  Maximize2,
  Minimize2,
  Palette,
  SlidersHorizontal,
  TerminalSquare,
  X,
} from 'lucide-react';
import type { Artifact, ArtifactType } from '../types/agent';
import type { ScultaSavedModel } from '../data/scultaAssemblies';
import type { BrowserBookmark } from '../utils/workspaceBackup';
import type { ChatWorkbenchTab } from '../utils/chatTools';
import { ArtifactPanel } from './ArtifactPanel';
import { AgentBrowserView } from './AgentBrowserView';
import { ScultaStudioView } from './ScultaStudioView';
import { SwarmStudioView } from './SwarmStudioView';
import { SandboxStudioView } from './SandboxStudioView';
import { DesignStudioView } from './DesignStudioView';
import { ExtensionsHubView } from './ExtensionsHubView';
import { SettingsRoomView, type SettingsTab } from './SettingsRoomView';
import { AtelierSuiteView } from './AtelierSuiteView';

export interface ChatWorkbenchSavePayload {
  type: ArtifactType;
  title: string;
  filename: string;
  content: string;
  width?: number;
  height?: number;
  duration?: number;
  fps?: number;
}

export interface ChatWorkbenchPaneProps {
  activeTab: ChatWorkbenchTab;
  onTabChange: (tab: ChatWorkbenchTab) => void;
  onCloseMobile: () => void;
  expanded?: boolean;
  onToggleExpand?: () => void;
  engineLabel: string;
  artifacts: Artifact[];
  selectedArtifactId: string | null;
  onSelectArtifact: (id: string) => void;
  onImageRendered: (artifactId: string, dataUrl: string) => void;
  browserDeepLink: { url: string; nonce: number } | null;
  browserBookmarks: BrowserBookmark[];
  onToggleBookmark: (entry: { title: string; url: string }) => void;
  scultaDeepLink: { code: string; scene: boolean; nonce: number } | null;
  savedScultaModels: ScultaSavedModel[];
  onSaveScultaModel: (model: { name: string; code: string; scene: boolean }) => void;
  onDeleteScultaModel: (id: string) => void;
  onRunModelPrompt: (systemPrompt: string, userPrompt: string) => Promise<string>;
  onSendToChat: (title: string, markdown: string) => void;
  onSaveArtifact: (payload: ChatWorkbenchSavePayload) => void;
  onUseStarterPrompt: (prompt: string) => void;
  extensionsProps: React.ComponentProps<typeof ExtensionsHubView>;
  settingsProps: Omit<React.ComponentProps<typeof SettingsRoomView>, 'activeTab' | 'onTabChange'>;
  suiteProps: React.ComponentProps<typeof AtelierSuiteView>;
  settingsTab: SettingsTab;
  onSettingsTabChange: (tab: SettingsTab) => void;
}

const WORKBENCH_TABS: Array<{
  id: ChatWorkbenchTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'files', label: 'Files', icon: FolderOpen },
  { id: 'suite', label: 'Suite 200', icon: LayoutGrid },
  { id: 'browser', label: 'Browser', icon: Globe },
  { id: 'sculta', label: '3D CAD', icon: Box },
  { id: 'swarm', label: 'Swarm', icon: Layers },
  { id: 'sandbox', label: 'Code', icon: TerminalSquare },
  { id: 'design', label: 'Design', icon: Palette },
  { id: 'connect', label: 'Apps', icon: Blocks },
  { id: 'settings', label: 'Settings', icon: SlidersHorizontal },
];

export function ChatWorkbenchPane({
  activeTab,
  onTabChange,
  onCloseMobile,
  expanded = false,
  onToggleExpand,
  engineLabel,
  artifacts,
  selectedArtifactId,
  onSelectArtifact,
  onImageRendered,
  browserDeepLink,
  browserBookmarks,
  onToggleBookmark,
  scultaDeepLink,
  savedScultaModels,
  onSaveScultaModel,
  onDeleteScultaModel,
  onRunModelPrompt,
  onSendToChat,
  onSaveArtifact,
  onUseStarterPrompt,
  extensionsProps,
  settingsProps,
  suiteProps,
  settingsTab,
  onSettingsTabChange,
}: ChatWorkbenchPaneProps) {
  return (
    <div className="h-full flex flex-col min-w-0 bg-panel">
      {/* Slim Live Workbench Switcher inside Chat */}
      <div className="min-h-11 py-1.5 px-2 border-b border-hairline bg-rail/60 flex items-center justify-between gap-2 shrink-0">
        <nav aria-label="Chat workbench tools" className="flex items-center flex-wrap gap-0.5 min-w-0">
          {WORKBENCH_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`inline-flex items-center gap-1 px-1.5 py-1 text-[11px] font-medium rounded-lg transition-all whitespace-nowrap ${
                  active
                    ? 'bg-panel text-ink shadow-2xs ring-1 ring-[#E4E1D9] dark:ring-[#212734]'
                    : 'text-ink-secondary hover:text-ink hover:bg-panel/50'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    active ? 'text-[#2554E8] dark:text-[#5687FF]' : 'text-ink-muted'
                  }`}
                />
                <span>{tab.label}</span>
                {tab.id === 'files' && artifacts.length > 0 && (
                  <span className="text-[10px] font-mono tabular-nums text-ink-muted">
                    {artifacts.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-1 shrink-0">
          {onToggleExpand && (
            <button
              type="button"
              onClick={onToggleExpand}
              title={expanded ? 'Return to split view' : 'Expand workbench'}
              aria-label={expanded ? 'Return to split view' : 'Expand workbench'}
              className="hidden xl:inline-flex w-7 h-7 items-center justify-center rounded-md text-ink-secondary hover:text-ink hover:bg-panel transition-colors"
            >
              {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          )}
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close workbench panel"
            className="xl:hidden w-7 h-7 inline-flex items-center justify-center rounded-md text-ink-secondary hover:bg-panel shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Embedded Live Tool Viewport */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {activeTab === 'files' ? (
          <ArtifactPanel
            artifacts={artifacts}
            selectedId={selectedArtifactId}
            onSelect={onSelectArtifact}
            onCloseMobile={onCloseMobile}
            onImageRendered={onImageRendered}
          />
        ) : activeTab === 'browser' ? (
          <AgentBrowserView
            activeModelLabel={engineLabel}
            initialUrl={browserDeepLink}
            bookmarks={browserBookmarks}
            onToggleBookmark={onToggleBookmark}
            onRunModelPrompt={onRunModelPrompt}
            onSendToWorkspace={onSendToChat}
          />
        ) : activeTab === 'sculta' ? (
          <ScultaStudioView
            activeModelLabel={engineLabel}
            initialScript={scultaDeepLink}
            savedModels={savedScultaModels}
            onSaveModel={onSaveScultaModel}
            onDeleteModel={onDeleteScultaModel}
            onRunModelPrompt={onRunModelPrompt}
            onSendToWorkspace={onSendToChat}
          />
        ) : activeTab === 'swarm' ? (
          <SwarmStudioView
            activeModelLabel={engineLabel}
            onRunModelPrompt={onRunModelPrompt}
            onSendSynthesisToWorkspace={onSendToChat}
          />
        ) : activeTab === 'sandbox' ? (
          <SandboxStudioView
            activeModelLabel={engineLabel}
            onRunModelPrompt={onRunModelPrompt}
            onSaveArtifact={onSaveArtifact}
          />
        ) : activeTab === 'suite' ? (
          <AtelierSuiteView {...suiteProps} compact />
        ) : activeTab === 'design' ? (
          <DesignStudioView
            onSaveArtifact={onSaveArtifact}
            onUsePrompt={onUseStarterPrompt}
          />
        ) : activeTab === 'connect' ? (
          <ExtensionsHubView {...extensionsProps} />
        ) : (
          <SettingsRoomView
            {...settingsProps}
            activeTab={settingsTab}
            onTabChange={onSettingsTabChange}
          />
        )}
      </div>
    </div>
  );
}
