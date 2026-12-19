import React from 'react';
import { Github, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import type {
  ArchiveInfo,
  InspectedTileResult,
  InspectorTab,
  RangeRequestLog,
} from '../types/pmtiles';
import { OverviewTab } from './tabs/OverviewTab';
import { LayersTab } from './tabs/LayersTab';
import { TilesTab } from './tabs/TilesTab';
import { MetadataTab } from './tabs/MetadataTab';
import { ExportTab } from './tabs/ExportTab';

interface SidebarProps {
  open: boolean;
  activeTab: InspectorTab;
  archive: ArchiveInfo | null;
  currentZoom: number;
  loading: boolean;
  error: { title: string; hint: string } | null;
  darkMode: boolean;
  tileInspectMode: boolean;
  inspectedTile: InspectedTileResult | null;
  inspecting: boolean;
  rangeLogs: RangeRequestLog[];
  onToggleOpen: () => void;
  onSelectTab: (tab: InspectorTab) => void;
  onFitBounds: () => void;
  onZoomToLevel: (zoom: number) => void;
  onRetry: () => void;
  onLoadUrl: (url: string) => void;
  onToggleLayer: (layerId: string) => void;
  onSoloLayer: (layerId: string) => void;
  onChangeLayerColor: (layerId: string, color: string) => void;
  onSetAllVisibility: (visible: boolean) => void;
  onResetColors: () => void;
  onToggleTileInspectMode: () => void;
  onInspectTile: (z: number, x: number, y: number) => void;
  onInspectCenterTile: () => void;
  onClearLogs: () => void;
  onShareLink: () => Promise<boolean>;
  onCaptureScreenshot: () => void;
}

const TABS: Array<{ id: InspectorTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'layers', label: 'Layers' },
  { id: 'tiles', label: 'Tiles' },
  { id: 'metadata', label: 'JSON' },
  { id: 'export', label: 'Export' },
];

export const Sidebar: React.FC<SidebarProps> = ({
  open,
  activeTab,
  archive,
  currentZoom,
  loading,
  error,
  darkMode,
  tileInspectMode,
  inspectedTile,
  inspecting,
  rangeLogs,
  onToggleOpen,
  onSelectTab,
  onFitBounds,
  onZoomToLevel,
  onRetry,
  onLoadUrl,
  onToggleLayer,
  onSoloLayer,
  onChangeLayerColor,
  onSetAllVisibility,
  onResetColors,
  onToggleTileInspectMode,
  onInspectTile,
  onInspectCenterTile,
  onClearLogs,
  onShareLink,
  onCaptureScreenshot,
}) => {
  if (!open) {
    return (
      <button
        type="button"
        onClick={onToggleOpen}
        aria-label="Open inspector sidebar"
        title="Open inspector panel"
        className="absolute top-3.5 left-3.5 z-30 h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-sm text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer transition-colors"
      >
        <PanelLeftOpen className="w-4 h-4" />
        <span>Inspector</span>
      </button>
    );
  }

  return (
    <aside
      aria-label="Archive inspector"
      className="relative z-30 w-[348px] max-w-[90vw] shrink-0 h-full border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col overflow-hidden"
    >
      {/* Tab bar + collapse button */}
      <div className="h-10 shrink-0 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-1.5 gap-1">
        <nav className="flex items-center h-full flex-1 min-w-0" aria-label="Inspector sections">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`relative h-full px-2.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-blue-600 dark:text-blue-400'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                {active && (
                  <span
                    className="absolute left-2 right-2 bottom-0 h-0.5 bg-blue-600 dark:bg-blue-400 rounded-full"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={onToggleOpen}
          aria-label="Collapse inspector sidebar"
          title="Collapse panel"
          className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
        >
          <PanelLeftClose className="w-4 h-4" />
        </button>
      </div>

      {/* Tab content */}
      <div className="flex-1 min-h-0 overflow-y-auto panel-scroll">
        {activeTab === 'overview' && (
          <OverviewTab
            archive={archive}
            loading={loading}
            error={error}
            onFitBounds={onFitBounds}
            onRetry={onRetry}
            onLoadUrl={onLoadUrl}
          />
        )}
        {activeTab === 'layers' && (
          <LayersTab
            archive={archive}
            currentZoom={currentZoom}
            onToggleLayer={onToggleLayer}
            onSoloLayer={onSoloLayer}
            onChangeLayerColor={onChangeLayerColor}
            onSetAllVisibility={onSetAllVisibility}
            onResetColors={onResetColors}
            onZoomToLevel={onZoomToLevel}
          />
        )}
        {activeTab === 'tiles' && (
          <TilesTab
            archive={archive}
            tileInspectMode={tileInspectMode}
            inspectedTile={inspectedTile}
            inspecting={inspecting}
            rangeLogs={rangeLogs}
            onToggleTileInspectMode={onToggleTileInspectMode}
            onInspectTile={onInspectTile}
            onInspectCenterTile={onInspectCenterTile}
            onClearLogs={onClearLogs}
          />
        )}
        {activeTab === 'metadata' && <MetadataTab archive={archive} />}
        {activeTab === 'export' && (
          <ExportTab
            archive={archive}
            darkMode={darkMode}
            onShareLink={onShareLink}
            onCaptureScreenshot={onCaptureScreenshot}
          />
        )}
      </div>

      {/* Quiet brand attribution footer */}
      <footer className="shrink-0 h-9 px-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <span className="truncate">
          By{' '}
          <a
            href="https://x.com/disaster_db"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-slate-700 dark:text-slate-200 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
          >
            @disaster_db
          </a>
        </span>
        <div className="flex items-center gap-2.5 shrink-0">
          <a
            href="https://disasterdb.com"
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-[11px] text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap"
          >
            disasterdb.com
          </a>
          <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
            ·
          </span>
          <a
            href="https://github.com/disasterdb/tilelens"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="View Tilelens source on GitHub"
            title="GitHub repository"
            className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap"
          >
            <Github className="w-3.5 h-3.5" />
            <span>GitHub</span>
          </a>
        </div>
      </footer>
    </aside>
  );
};
