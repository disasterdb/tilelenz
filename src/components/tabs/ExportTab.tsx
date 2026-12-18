import React, { useMemo, useState } from 'react';
import { Camera, Check, Copy, Download, Link2 } from 'lucide-react';
import type { ArchiveInfo } from '../../types/pmtiles';
import { buildCodeSnippets, buildExportableStyleJson } from '../../lib/styleBuilder';

interface ExportTabProps {
  archive: ArchiveInfo | null;
  darkMode: boolean;
  onShareLink: () => Promise<boolean>;
  onCaptureScreenshot: () => void;
}

type SnippetTab = 'maplibre' | 'leaflet' | 'openlayers' | 'cli';

export const ExportTab: React.FC<ExportTabProps> = ({
  archive,
  darkMode,
  onShareLink,
  onCaptureScreenshot,
}) => {
  const [snippetTab, setSnippetTab] = useState<SnippetTab>('maplibre');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const snippets = useMemo(() => (archive ? buildCodeSnippets(archive) : null), [archive]);
  const styleJson = useMemo(
    () => (archive ? buildExportableStyleJson(archive, darkMode) : ''),
    [archive, darkMode]
  );

  if (!archive || !snippets) {
    return (
      <div className="p-5 text-xs text-slate-500 dark:text-slate-400">
        Open an archive to export MapLibre styles, integration snippets, and snapshots.
      </div>
    );
  }

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1400);
    } catch {
      // ignore
    }
  };

  const handleDownloadStyle = () => {
    const blob = new Blob([styleJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${archive.displayName.replace(/\.pmtiles$/i, '')}-style.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyShare = async () => {
    const ok = await onShareLink();
    if (ok) {
      setCopiedId('share');
      setTimeout(() => setCopiedId(null), 1400);
    }
  };

  const activeSnippet = snippets[snippetTab];

  return (
    <div className="p-4 space-y-5 overflow-y-auto panel-scroll h-full">
      {/* Quick export actions */}
      <section className="space-y-2">
        <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          Quick Actions
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleCopyShare}
            disabled={!archive.url}
            title={
              archive.url
                ? 'Copy shareable URL including map view and zoom'
                : 'Share links are available for remote URLs'
            }
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-45 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
          >
            {copiedId === 'share' ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <Link2 className="w-3.5 h-3.5 text-slate-500" />
            )}
            <span>{copiedId === 'share' ? 'Link Copied' : 'Share View'}</span>
          </button>

          <button
            type="button"
            onClick={onCaptureScreenshot}
            className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5 text-slate-500" />
            <span>Save PNG</span>
          </button>
        </div>

        <button
          type="button"
          onClick={handleDownloadStyle}
          className="w-full h-9 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Download MapLibre style.json</span>
        </button>
      </section>

      {/* Integration snippets */}
      <section className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Integration Snippets
          </h3>
          <button
            type="button"
            onClick={() => copyText(activeSnippet, 'snippet')}
            className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            {copiedId === 'snippet' ? (
              <Check className="w-3 h-3 text-emerald-600" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            <span>{copiedId === 'snippet' ? 'Copied' : 'Copy'}</span>
          </button>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
          {(
            [
              { id: 'maplibre', label: 'MapLibre' },
              { id: 'leaflet', label: 'Leaflet' },
              { id: 'openlayers', label: 'OpenLayers' },
              { id: 'cli', label: 'CLI' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSnippetTab(tab.id)}
              className={`flex-1 py-1.5 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                snippetTab === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <pre className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[10.5px] leading-relaxed font-mono text-slate-800 dark:text-slate-200 overflow-x-auto panel-scroll whitespace-pre">
          {activeSnippet}
        </pre>

        {!archive.url && (
          <p className="text-[11px] text-amber-700 dark:text-amber-400 leading-relaxed">
            Local files cannot be linked directly by browsers. Replace the placeholder URL after uploading to S3, R2, or static hosting.
          </p>
        )}
      </section>
    </div>
  );
};
