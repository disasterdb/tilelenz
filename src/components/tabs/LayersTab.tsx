import React, { useMemo, useState } from 'react';
import { ChevronRight, Eye, EyeOff, RotateCcw, Search, Focus } from 'lucide-react';
import type { ArchiveInfo } from '../../types/pmtiles';
import { formatCount, isRasterTileType } from '../../lib/pmtilesService';

interface LayersTabProps {
  archive: ArchiveInfo | null;
  currentZoom: number;
  onToggleLayer: (layerId: string) => void;
  onSoloLayer: (layerId: string) => void;
  onChangeLayerColor: (layerId: string, color: string) => void;
  onSetAllVisibility: (visible: boolean) => void;
  onResetColors: () => void;
  onZoomToLevel: (zoom: number) => void;
}

export const LayersTab: React.FC<LayersTabProps> = ({
  archive,
  currentZoom,
  onToggleLayer,
  onSoloLayer,
  onChangeLayerColor,
  onSetAllVisibility,
  onResetColors,
  onZoomToLevel,
}) => {
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const filteredLayers = useMemo(() => {
    if (!archive) return [];
    const q = query.trim().toLowerCase();
    if (!q) return archive.layers;
    return archive.layers.filter((layer) => {
      if (layer.id.toLowerCase().includes(q)) return true;
      return Object.keys(layer.fields).some((f) => f.toLowerCase().includes(q));
    });
  }, [archive, query]);

  if (!archive) {
    return (
      <div className="p-5 text-xs text-slate-500 dark:text-slate-400">
        Open an archive to inspect and style its layers.
      </div>
    );
  }

  if (isRasterTileType(archive.tileType)) {
    return (
      <div className="p-5 space-y-2">
        <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          Raster Archive
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          Raster tiles contain pre-rendered imagery rather than named vector layers. Use the basemap control on the map to adjust overlay opacity.
        </p>
      </div>
    );
  }

  const toggleExpanded = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const visibleCount = archive.layers.filter((l) => l.visible).length;

  return (
    <div className="flex flex-col h-full">
      {/* Search + quick bulk controls */}
      <div className="p-3 border-b border-slate-100 dark:border-slate-800 space-y-2.5 shrink-0">
        <div className="flex items-center h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 gap-2 focus-within:border-blue-600">
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter layers or attribute names..."
            className="w-full bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            {visibleCount}/{archive.layers.length} visible
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSetAllVisibility(true)}
              className="text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
            >
              Show all
            </button>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <button
              type="button"
              onClick={() => onSetAllVisibility(false)}
              className="text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
            >
              Hide all
            </button>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <button
              type="button"
              onClick={onResetColors}
              title="Reset layer colors"
              className="text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 inline-flex items-center gap-0.5 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Layer list */}
      <div className="flex-1 overflow-y-auto panel-scroll divide-y divide-slate-100 dark:divide-slate-800/80">
        {filteredLayers.length === 0 ? (
          <div className="p-5 text-center text-xs text-slate-500 dark:text-slate-400">
            {archive.layers.length === 0
              ? 'No vector_layers declared in metadata. Click the map or use Tile X-Ray to inspect raw tile layers.'
              : 'No layers match your filter.'}
          </div>
        ) : (
          filteredLayers.map((layer) => {
            const isOpen = expanded.has(layer.id);
            const fieldEntries = Object.entries(layer.fields);

            return (
              <div
                key={layer.id}
                className={`transition-colors ${!layer.visible ? 'opacity-60' : ''}`}
              >
                <div className="px-3 py-2.5 flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/50 group">
                  <button
                    type="button"
                    onClick={() => toggleExpanded(layer.id)}
                    aria-label={isOpen ? 'Collapse fields' : 'Expand fields'}
                    className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                  >
                    <ChevronRight
                      className={`w-3.5 h-3.5 transition-transform duration-150 ${isOpen ? 'rotate-90' : ''}`}
                    />
                  </button>

                  {/* Live color picker swatch */}
                  <label
                    className="relative w-4 h-4 rounded shrink-0 border border-black/15 dark:border-white/20 cursor-pointer overflow-hidden"
                    style={{ backgroundColor: layer.color }}
                    title={`Change color for ${layer.id}`}
                  >
                    <input
                      type="color"
                      value={layer.color}
                      onChange={(e) => onChangeLayerColor(layer.id, e.target.value)}
                      className="sr-only"
                    />
                  </label>

                  {/* Layer label + metadata */}
                  <button
                    type="button"
                    onClick={() => toggleExpanded(layer.id)}
                    className="flex-1 min-w-0 text-left cursor-pointer"
                  >
                    <div className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                      {layer.id}
                    </div>
                    <div className="text-[10px] font-mono tabular-nums text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <span>{fieldEntries.length} fields</span>
                      {layer.minzoom !== undefined && layer.maxzoom !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            z{layer.minzoom}–{layer.maxzoom}
                          </span>
                        </>
                      )}
                      {layer.featureCount !== undefined && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{formatCount(layer.featureCount)}</span>
                        </>
                      )}
                      {layer.minzoom !== undefined && currentZoom < layer.minzoom && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 dark:text-amber-400 font-sans">
                            below minzoom
                          </span>
                        </>
                      )}
                    </div>
                  </button>

                  {layer.minzoom !== undefined && currentZoom < layer.minzoom && (
                    <button
                      type="button"
                      onClick={() => onZoomToLevel(layer.minzoom!)}
                      title={`Zoom to z${layer.minzoom} to render ${layer.id}`}
                      className="px-1.5 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 text-[10px] font-mono font-medium cursor-pointer shrink-0 whitespace-nowrap"
                    >
                      z{layer.minzoom}
                    </button>
                  )}

                  {/* Solo & Visibility actions */}
                  <button
                    type="button"
                    onClick={() => onSoloLayer(layer.id)}
                    title={`Isolate ${layer.id}`}
                    className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition-all cursor-pointer shrink-0"
                  >
                    <Focus className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleLayer(layer.id)}
                    aria-label={layer.visible ? `Hide ${layer.id}` : `Show ${layer.id}`}
                    title={layer.visible ? 'Hide layer' : 'Show layer'}
                    className="p-1 rounded text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 transition-colors cursor-pointer shrink-0"
                  >
                    {layer.visible ? (
                      <Eye className="w-3.5 h-3.5" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </button>
                </div>

                {isOpen && (
                  <div className="px-9 pb-3 pt-1 bg-slate-50/70 dark:bg-slate-950/40 space-y-2">
                    {layer.description && (
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                        {layer.description}
                      </p>
                    )}
                    {fieldEntries.length === 0 ? (
                      <div className="text-[11px] text-slate-400">No attributes declared.</div>
                    ) : (
                      <div className="divide-y divide-slate-200/70 dark:divide-slate-800/80 text-[11px]">
                        {fieldEntries.map(([fname, ftype]) => (
                          <div
                            key={fname}
                            className="py-1 flex items-center justify-between gap-2"
                          >
                            <span className="font-mono text-slate-800 dark:text-slate-200 truncate">
                              {fname}
                            </span>
                            <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                              {ftype}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
