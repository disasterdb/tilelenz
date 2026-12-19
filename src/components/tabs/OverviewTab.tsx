import React from 'react';
import { Frame, HardDrive, Globe, AlertCircle, RefreshCw, Layers } from 'lucide-react';
import type { ArchiveInfo } from '../../types/pmtiles';
import {
  formatBytes,
  formatCompression,
  formatCoord,
  formatCount,
  formatTileType,
  SAMPLE_ARCHIVES,
} from '../../lib/pmtilesService';
import { ExtentMiniMap } from '../ExtentMiniMap';

interface OverviewTabProps {
  archive: ArchiveInfo | null;
  loading: boolean;
  error: { title: string; hint: string } | null;
  onFitBounds: () => void;
  onRetry: () => void;
  onLoadUrl: (url: string) => void;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  archive,
  loading,
  error,
  onFitBounds,
  onRetry,
  onLoadUrl,
}) => {
  if (error) {
    return (
      <div className="p-4 space-y-4">
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-4">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 mt-0.5 shrink-0" />
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold text-rose-900 dark:text-rose-200">
                {error.title}
              </h3>
              <p className="text-xs text-rose-800/90 dark:text-rose-300/90 leading-relaxed">
                {error.hint}
              </p>
              <button
                type="button"
                onClick={onRetry}
                className="mt-2 h-7 px-3 rounded-md bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Retry
              </button>
            </div>
          </div>
        </div>

        <div>
          <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
            Try a sample archive
          </h4>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800">
            {SAMPLE_ARCHIVES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => onLoadUrl(sample.url)}
                className="w-full text-left py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-900 dark:text-slate-100">
                    {sample.title}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">{sample.region}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (loading && !archive) {
    return (
      <div className="p-4 space-y-4 animate-pulse">
        <div className="h-5 bg-slate-200 dark:bg-slate-800 rounded w-3/4" />
        <div className="h-3 bg-slate-200 dark:bg-slate-800 rounded w-1/2" />
        <div className="grid grid-cols-2 gap-3 pt-2">
          <div className="h-14 bg-slate-100 dark:bg-slate-800/70 rounded-lg" />
          <div className="h-14 bg-slate-100 dark:bg-slate-800/70 rounded-lg" />
          <div className="h-14 bg-slate-100 dark:bg-slate-800/70 rounded-lg" />
          <div className="h-14 bg-slate-100 dark:bg-slate-800/70 rounded-lg" />
        </div>
      </div>
    );
  }

  if (!archive) {
    return (
      <div className="p-5 space-y-5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Open a PMTiles archive
          </h3>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Paste a remote URL above, drag and drop a local <span className="font-mono">.pmtiles</span> file onto the map, or explore a public dataset below.
          </p>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-b border-slate-100 dark:border-slate-800">
          {SAMPLE_ARCHIVES.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => onLoadUrl(sample.url)}
              className="w-full text-left py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  {sample.title}
                </span>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                  {sample.formatLabel}
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {sample.description}
              </p>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const h = archive.header;
  const headerBytes = 127;
  const rootDirBytes = h.rootDirectoryLength || 0;
  const metaBytes = h.jsonMetadataLength || 0;
  const leafDirBytes = h.leafDirectoryLength || 0;
  const tileDataBytes = h.tileDataLength || 0;
  const totalEstimated =
    archive.fileSize ||
    headerBytes + rootDirBytes + metaBytes + leafDirBytes + tileDataBytes;

  const dedupRatio =
    h.numTileContents > 0 && h.numAddressedTiles > 0
      ? h.numAddressedTiles / h.numTileContents
      : 1;

  const segments = [
    { label: 'Header', bytes: headerBytes, color: '#64748b' },
    { label: 'Root Dir', bytes: rootDirBytes, color: '#2563eb' },
    { label: 'Metadata', bytes: metaBytes, color: '#0d9488' },
    { label: 'Leaf Dirs', bytes: leafDirBytes, color: '#7c3aed' },
    { label: 'Tile Data', bytes: tileDataBytes, color: '#d97706' },
  ].filter((s) => s.bytes > 0);

  return (
    <div className="p-4 space-y-5">
      {/* Archive identity */}
      <div className="space-y-1.5">
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 break-words leading-snug">
            {archive.displayName}
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            {archive.sourceType === 'local' ? (
              <HardDrive className="w-3 h-3" />
            ) : (
              <Globe className="w-3 h-3" />
            )}
            {archive.sourceType === 'local' ? 'Local File' : 'Remote URL'}
          </span>
          <span aria-hidden="true">·</span>
          <span>PMTiles v{h.specVersion}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono">{formatTileType(archive.tileType)}</span>
        </div>
        {archive.metadata.description && (
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
            {archive.metadata.description}
          </p>
        )}
      </div>

      {/* Primary stats grid — clean hairline separated, zero nested card sandwiches */}
      <div className="grid grid-cols-2 border-t border-b border-slate-200 dark:border-slate-800 divide-x divide-slate-200 dark:divide-slate-800">
        <div className="py-3 pr-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Zoom Range</div>
          <div className="mt-0.5 text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            z{h.minZoom}–z{h.maxZoom}
          </div>
        </div>
        <div className="py-3 pl-3">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Archive Size</div>
          <div className="mt-0.5 text-base font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {totalEstimated > 0 ? formatBytes(totalEstimated) : 'Unknown'}
          </div>
        </div>
      </div>

      {/* Tile Addressing & Deduplication */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Tile Addressing
          </h3>
          {dedupRatio > 1.05 && (
            <span className="text-[11px] font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {dedupRatio.toFixed(1)}× deduped
            </span>
          )}
        </div>
        <dl className="divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
          <div className="py-1.5 flex items-center justify-between">
            <dt className="text-slate-500 dark:text-slate-400">Addressed Tiles</dt>
            <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {h.numAddressedTiles ? formatCount(h.numAddressedTiles) : '—'}
            </dd>
          </div>
          <div className="py-1.5 flex items-center justify-between">
            <dt className="text-slate-500 dark:text-slate-400">Directory Entries</dt>
            <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {h.numTileEntries ? formatCount(h.numTileEntries) : '—'}
            </dd>
          </div>
          <div className="py-1.5 flex items-center justify-between">
            <dt className="text-slate-500 dark:text-slate-400">Unique Contents</dt>
            <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {h.numTileContents ? formatCount(h.numTileContents) : '—'}
            </dd>
          </div>
          <div className="py-1.5 flex items-center justify-between">
            <dt className="text-slate-500 dark:text-slate-400">Clustered</dt>
            <dd className="font-mono text-slate-900 dark:text-slate-100">
              {h.clustered ? 'Yes' : 'No'}
            </dd>
          </div>
          <div className="py-1.5 flex items-center justify-between">
            <dt className="text-slate-500 dark:text-slate-400">Tile Compression</dt>
            <dd className="font-mono text-slate-900 dark:text-slate-100">
              {formatCompression(archive.tileCompression)}
            </dd>
          </div>
          <div className="py-1.5 flex items-center justify-between">
            <dt className="text-slate-500 dark:text-slate-400">Directory Compression</dt>
            <dd className="font-mono text-slate-900 dark:text-slate-100">
              {formatCompression(archive.internalCompression)}
            </dd>
          </div>
        </dl>
      </section>

      {/* Proportional Binary Byte Map */}
      <section className="space-y-2.5 pt-1 border-t border-slate-100 dark:border-slate-800">
        <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 pt-2">
          Binary Layout
        </h3>
        {totalEstimated > 0 && (
          <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
            {segments.map((seg) => {
              const rawPct = (seg.bytes / totalEstimated) * 100;
              // Ensure tiny header/dir sections remain visible as a hairline sliver
              const widthPct = Math.max(rawPct, 1.5);
              return (
                <div
                  key={seg.label}
                  style={{ width: `${widthPct}%`, backgroundColor: seg.color }}
                  title={`${seg.label}: ${formatBytes(seg.bytes)} (${rawPct.toFixed(2)}%)`}
                />
              );
            })}
          </div>
        )}
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-[11px] font-mono tabular-nums">
          <div className="py-1.5 flex items-center justify-between">
            <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-sans">
              <span className="w-2 h-2 rounded-xs bg-slate-500" />
              Header
            </span>
            <span className="text-slate-900 dark:text-slate-100">0 · 127 B</span>
          </div>
          <div className="py-1.5 flex items-center justify-between">
            <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-sans">
              <span className="w-2 h-2 rounded-xs bg-blue-600" />
              Root Directory
            </span>
            <span className="text-slate-900 dark:text-slate-100">
              {formatCount(h.rootDirectoryOffset)} · {formatBytes(rootDirBytes)}
            </span>
          </div>
          <div className="py-1.5 flex items-center justify-between">
            <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-sans">
              <span className="w-2 h-2 rounded-xs bg-teal-600" />
              JSON Metadata
            </span>
            <span className="text-slate-900 dark:text-slate-100">
              {formatCount(h.jsonMetadataOffset)} · {formatBytes(metaBytes)}
            </span>
          </div>
          <div className="py-1.5 flex items-center justify-between">
            <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-sans">
              <span className="w-2 h-2 rounded-xs bg-violet-600" />
              Leaf Directories
            </span>
            <span className="text-slate-900 dark:text-slate-100">
              {formatCount(h.leafDirectoryOffset)} · {formatBytes(leafDirBytes)}
            </span>
          </div>
          <div className="py-1.5 flex items-center justify-between">
            <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-sans">
              <span className="w-2 h-2 rounded-xs bg-amber-600" />
              Tile Data
            </span>
            <span className="text-slate-900 dark:text-slate-100">
              {formatCount(h.tileDataOffset)} · {formatBytes(tileDataBytes)}
            </span>
          </div>
        </div>
      </section>

      {/* Geographic Bounds & Center */}
      <section className="space-y-2.5 pt-1 border-t border-slate-100 dark:border-slate-800">
        <div className="flex items-center justify-between pt-2">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Geographic Extent
          </h3>
          <button
            type="button"
            onClick={onFitBounds}
            className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 cursor-pointer"
          >
            <Frame className="w-3 h-3" />
            Fit Bounds
          </button>
        </div>
        <ExtentMiniMap header={h} onFitBounds={onFitBounds} />
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-[11px]">
          <div>
            <div className="text-slate-500 dark:text-slate-400">Southwest</div>
            <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {formatCoord(h.minLat, true)}, {formatCoord(h.minLon, false)}
            </div>
          </div>
          <div>
            <div className="text-slate-500 dark:text-slate-400">Northeast</div>
            <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {formatCoord(h.maxLat, true)}, {formatCoord(h.maxLon, false)}
            </div>
          </div>
          <div className="col-span-2">
            <div className="text-slate-500 dark:text-slate-400">Default Center</div>
            <div className="font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {formatCoord(h.centerLat, true)}, {formatCoord(h.centerLon, false)} · z{h.centerZoom}
            </div>
          </div>
        </div>
        {h.etag && (
          <div className="pt-1 text-[11px]">
            <span className="text-slate-500 dark:text-slate-400">ETag: </span>
            <span className="font-mono text-slate-700 dark:text-slate-300 break-all">{h.etag}</span>
          </div>
        )}
      </section>
    </div>
  );
};
