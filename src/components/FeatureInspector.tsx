import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, Search, X, Crosshair } from 'lucide-react';
import type { SelectedFeature } from '../types/pmtiles';
import { formatCoord } from '../lib/pmtilesService';

interface FeatureInspectorProps {
  features: SelectedFeature[];
  onClose: () => void;
  onInspectTile: (z: number, x: number, y: number) => void;
}

export const FeatureInspector: React.FC<FeatureInspectorProps> = ({
  features,
  onClose,
  onInspectTile,
}) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [filter, setFilter] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const safeIndex = selectedIndex < features.length ? selectedIndex : 0;
  const active = features[safeIndex];

  const entries = useMemo(() => {
    if (!active) return [];
    const list = Object.entries(active.properties);
    const q = filter.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      ([k, v]) => k.toLowerCase().includes(q) || String(v).toLowerCase().includes(q)
    );
  }, [active, filter]);

  if (!active) return null;

  const handleCopy = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(id);
      setTimeout(() => setCopiedKey(null), 1400);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  const handleDownloadGeoJson = () => {
    const blob = new Blob([JSON.stringify(active.geojson, null, 2)], {
      type: 'application/geo+json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${active.sourceLayer || 'feature'}${active.id !== undefined ? `-${active.id}` : ''}.geojson`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <aside
      aria-label="Selected feature inspector"
      className="absolute bottom-12 left-4 z-30 w-[340px] max-w-[calc(100vw-2rem)] max-h-[58vh] flex flex-col rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-xl overflow-hidden"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="w-2.5 h-2.5 rounded-sm shrink-0"
              style={{ backgroundColor: active.color }}
              aria-hidden="true"
            />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
              {active.sourceLayer || active.layerId}
            </h3>
          </div>
          <div className="mt-1 flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
            <span>{active.geometryType}</span>
            {active.id !== undefined && (
              <>
                <span aria-hidden="true">·</span>
                <span>ID {String(active.id)}</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>
              {formatCoord(active.lngLat[1], true)}, {formatCoord(active.lngLat[0], false)}
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close feature inspector"
          className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Overlap switcher when multiple features are under click point */}
      {features.length > 1 && (
        <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-center gap-1 overflow-x-auto panel-scroll">
          {features.map((feat, idx) => (
            <button
              key={`${feat.layerId}-${feat.id ?? idx}-${idx}`}
              type="button"
              onClick={() => setSelectedIndex(idx)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                idx === safeIndex
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm border border-slate-200 dark:border-slate-700'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <span
                className="w-2 h-2 rounded-sm shrink-0"
                style={{ backgroundColor: feat.color }}
                aria-hidden="true"
              />
              <span>{feat.sourceLayer || feat.layerId}</span>
            </button>
          ))}
        </div>
      )}

      {/* Property filter */}
      {Object.keys(active.properties).length > 4 && (
        <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 flex items-center gap-2">
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter attributes..."
            className="w-full bg-transparent text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 focus:outline-none"
          />
        </div>
      )}

      {/* Properties table */}
      <div className="flex-1 overflow-y-auto panel-scroll">
        {entries.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            {filter ? 'No attributes match your filter.' : 'This feature has no properties.'}
          </div>
        ) : (
          <table className="w-full text-xs border-collapse">
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {entries.map(([key, value]) => {
                const display =
                  typeof value === 'object' && value !== null
                    ? JSON.stringify(value)
                    : String(value);
                const copyId = `${safeIndex}-${key}`;
                return (
                  <tr
                    key={key}
                    className="group hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                  >
                    <td className="px-3.5 py-2 align-top font-mono text-[11px] text-slate-500 dark:text-slate-400 w-[40%] break-words">
                      {key}
                    </td>
                    <td className="px-3.5 py-2 align-top font-mono text-[11px] text-slate-900 dark:text-slate-100 break-words">
                      <div className="flex items-start justify-between gap-2">
                        <span className="tabular-nums">{display}</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(display, copyId)}
                          title="Copy value"
                          className="opacity-0 group-hover:opacity-100 p-0.5 text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-opacity shrink-0 cursor-pointer"
                        >
                          {copiedKey === copyId ? (
                            <Check className="w-3 h-3 text-emerald-600" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Footer actions */}
      <div className="px-3 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/40 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleCopy(JSON.stringify(active.geojson, null, 2), 'geojson')}
            className="h-7 px-2.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            {copiedKey === 'geojson' ? (
              <Check className="w-3 h-3 text-emerald-600" />
            ) : (
              <Copy className="w-3 h-3" />
            )}
            <span>{copiedKey === 'geojson' ? 'Copied' : 'Copy GeoJSON'}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadGeoJson}
            title="Download feature as GeoJSON"
            className="h-7 px-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 flex items-center cursor-pointer"
          >
            <Download className="w-3 h-3" />
          </button>
        </div>

        {active.tileCoord && (
          <button
            type="button"
            onClick={() =>
              onInspectTile(active.tileCoord!.z, active.tileCoord!.x, active.tileCoord!.y)
            }
            className="h-7 px-2.5 rounded-md bg-blue-600/10 hover:bg-blue-600/20 text-blue-700 dark:text-blue-400 text-[11px] font-mono tabular-nums font-medium flex items-center gap-1 cursor-pointer whitespace-nowrap"
            title="Open this tile in Tile X-Ray"
          >
            <Crosshair className="w-3 h-3" />
            <span>
              {active.tileCoord.z}/{active.tileCoord.x}/{active.tileCoord.y}
            </span>
          </button>
        )}
      </div>
    </aside>
  );
};
