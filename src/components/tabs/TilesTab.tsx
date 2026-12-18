import React, { useEffect, useState } from 'react';
import { Crosshair, Loader2, Trash2, Navigation } from 'lucide-react';
import type { ArchiveInfo, InspectedTileResult, RangeRequestLog } from '../../types/pmtiles';
import { formatBytes, formatCount } from '../../lib/pmtilesService';

interface TilesTabProps {
  archive: ArchiveInfo | null;
  tileInspectMode: boolean;
  inspectedTile: InspectedTileResult | null;
  inspecting: boolean;
  rangeLogs: RangeRequestLog[];
  onToggleTileInspectMode: () => void;
  onInspectTile: (z: number, x: number, y: number) => void;
  onInspectCenterTile: () => void;
  onClearLogs: () => void;
}

const SECTION_LABELS: Record<RangeRequestLog['section'], string> = {
  header: 'Header',
  'root-dir': 'Root Dir',
  metadata: 'Metadata',
  'leaf-dir': 'Leaf Dir',
  'tile-data': 'Tile',
  unknown: 'Range',
};

export const TilesTab: React.FC<TilesTabProps> = ({
  archive,
  tileInspectMode,
  inspectedTile,
  inspecting,
  rangeLogs,
  onToggleTileInspectMode,
  onInspectTile,
  onInspectCenterTile,
  onClearLogs,
}) => {
  const [zInput, setZInput] = useState('12');
  const [xInput, setXInput] = useState('2175');
  const [yInput, setYInput] = useState('1493');
  const [hiddenSvgLayers, setHiddenSvgLayers] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (inspectedTile) {
      setZInput(String(inspectedTile.z));
      setXInput(String(inspectedTile.x));
      setYInput(String(inspectedTile.y));
      setHiddenSvgLayers(new Set());
    }
  }, [inspectedTile]);

  if (!archive) {
    return (
      <div className="p-5 text-xs text-slate-500 dark:text-slate-400">
        Open an archive to inspect raw tile payloads and monitor byte-range reads.
      </div>
    );
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const z = Math.max(0, Math.min(22, parseInt(zInput, 10) || 0));
    const x = Math.max(0, parseInt(xInput, 10) || 0);
    const y = Math.max(0, parseInt(yInput, 10) || 0);
    onInspectTile(z, x, y);
  };

  const toggleSvgLayer = (name: string) => {
    setHiddenSvgLayers((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const okLogs = rangeLogs.filter((l) => l.status === 'ok');
  const totalBytesRead = okLogs.reduce((acc, l) => acc + l.length, 0);
  const avgLatency =
    okLogs.length > 0 ? okLogs.reduce((acc, l) => acc + l.durationMs, 0) / okLogs.length : 0;

  return (
    <div className="flex flex-col h-full overflow-y-auto panel-scroll divide-y divide-slate-200 dark:divide-slate-800">
      {/* Single-tile X-Ray controls */}
      <section className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Tile X-Ray Inspector
          </h3>
          <button
            type="button"
            onClick={onInspectCenterTile}
            className="text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <Navigation className="w-3 h-3" />
            Center tile
          </button>
        </div>

        <button
          type="button"
          onClick={onToggleTileInspectMode}
          className={`w-full h-8 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
            tileInspectMode
              ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
              : 'bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <Crosshair className="w-3.5 h-3.5" />
          <span>{tileInspectMode ? 'Click Map Mode: Active' : 'Click Map to Pick Tile'}</span>
        </button>

        <form onSubmit={handleSubmit} className="grid grid-cols-4 gap-1.5">
          <label className="text-[10px] text-slate-500 dark:text-slate-400">
            Z
            <input
              type="number"
              min={0}
              max={22}
              value={zInput}
              onChange={(e) => setZInput(e.target.value)}
              className="mt-0.5 w-full h-7 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
            />
          </label>
          <label className="text-[10px] text-slate-500 dark:text-slate-400">
            X
            <input
              type="number"
              min={0}
              value={xInput}
              onChange={(e) => setXInput(e.target.value)}
              className="mt-0.5 w-full h-7 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
            />
          </label>
          <label className="text-[10px] text-slate-500 dark:text-slate-400">
            Y
            <input
              type="number"
              min={0}
              value={yInput}
              onChange={(e) => setYInput(e.target.value)}
              className="mt-0.5 w-full h-7 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100 focus:outline-none focus:border-blue-600"
            />
          </label>
          <button
            type="submit"
            disabled={inspecting}
            className="self-end h-7 rounded-md bg-slate-900 dark:bg-slate-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-slate-900 text-xs font-medium flex items-center justify-center cursor-pointer disabled:opacity-50"
          >
            {inspecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Inspect'}
          </button>
        </form>

        {/* Tile SVG / Raster Wireframe Preview */}
        {inspecting ? (
          <div className="h-52 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex items-center justify-center text-xs text-slate-500 gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            Decoding tile bytes...
          </div>
        ) : inspectedTile ? (
          <div className="space-y-3">
            {!inspectedTile.exists ? (
              <div className="rounded-lg border border-amber-200 dark:border-amber-900/60 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-300">
                Tile{' '}
                <span className="font-mono font-semibold">
                  {inspectedTile.z}/{inspectedTile.x}/{inspectedTile.y}
                </span>{' '}
                is empty or not present in this archive.
                {inspectedTile.error && (
                  <p className="mt-1 font-mono text-[11px]">{inspectedTile.error}</p>
                )}
              </div>
            ) : (
              <>
                <div className="relative aspect-square w-full max-w-[260px] mx-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-950 overflow-hidden">
                  {inspectedTile.tileType === 'raster' && inspectedTile.rasterUrl ? (
                    <img
                      src={inspectedTile.rasterUrl}
                      alt={`Tile ${inspectedTile.z}/${inspectedTile.x}/${inspectedTile.y}`}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <svg
                      viewBox={`0 0 ${inspectedTile.extent} ${inspectedTile.extent}`}
                      className="w-full h-full"
                      aria-label={`SVG wireframe for tile ${inspectedTile.z}/${inspectedTile.x}/${inspectedTile.y}`}
                    >
                      {/* Subtle quadrant crosshair */}
                      <line
                        x1={inspectedTile.extent / 2}
                        y1={0}
                        x2={inspectedTile.extent / 2}
                        y2={inspectedTile.extent}
                        stroke="rgba(148,163,184,0.14)"
                        strokeWidth={12}
                      />
                      <line
                        x1={0}
                        y1={inspectedTile.extent / 2}
                        x2={inspectedTile.extent}
                        y2={inspectedTile.extent / 2}
                        stroke="rgba(148,163,184,0.14)"
                        strokeWidth={12}
                      />
                      {inspectedTile.layers
                        .filter((l) => !hiddenSvgLayers.has(l.name))
                        .map((layer) => (
                          <g key={layer.name}>
                            {layer.svgPaths.map((d, idx) => (
                              <path
                                key={idx}
                                d={d}
                                fill={layer.polygons > 0 ? layer.color : 'none'}
                                fillOpacity={layer.polygons > 0 ? 0.22 : 0}
                                stroke={layer.color}
                                strokeWidth={Math.max(10, inspectedTile.extent / 260)}
                                strokeLinejoin="round"
                                strokeLinecap="round"
                              />
                            ))}
                            {layer.pointCoords.map(([px, py], idx) => (
                              <circle
                                key={`pt-${idx}`}
                                cx={px}
                                cy={py}
                                r={Math.max(24, inspectedTile.extent / 120)}
                                fill={layer.color}
                              />
                            ))}
                          </g>
                        ))}
                    </svg>
                  )}
                  <div className="absolute bottom-1.5 right-2 px-1.5 py-0.5 rounded bg-slate-900/80 text-[10px] font-mono tabular-nums text-slate-300">
                    {inspectedTile.z}/{inspectedTile.x}/{inspectedTile.y}
                  </div>
                </div>

                {/* Tile telemetry strip */}
                <div className="grid grid-cols-3 text-center border-t border-b border-slate-100 dark:border-slate-800 py-2 text-[11px] font-mono tabular-nums">
                  <div>
                    <div className="font-sans text-[10px] text-slate-500 dark:text-slate-400">
                      Stored
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {formatBytes(inspectedTile.compressedBytes)}
                    </div>
                  </div>
                  <div className="border-x border-slate-100 dark:border-slate-800">
                    <div className="font-sans text-[10px] text-slate-500 dark:text-slate-400">
                      Decoded
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {formatBytes(inspectedTile.decompressedBytes)}
                    </div>
                  </div>
                  <div>
                    <div className="font-sans text-[10px] text-slate-500 dark:text-slate-400">
                      {inspectedTile.tileType === 'vector' ? 'Features' : 'Read Time'}
                    </div>
                    <div className="font-semibold text-slate-900 dark:text-slate-100">
                      {inspectedTile.tileType === 'vector'
                        ? formatCount(inspectedTile.totalFeatures)
                        : `${inspectedTile.fetchDurationMs.toFixed(0)} ms`}
                    </div>
                  </div>
                </div>

                {/* Layer breakdown inside decoded tile */}
                {inspectedTile.layers.length > 0 && (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800/80 text-[11px]">
                    {inspectedTile.layers.map((layer) => {
                      const isHidden = hiddenSvgLayers.has(layer.name);
                      return (
                        <button
                          key={layer.name}
                          type="button"
                          onClick={() => toggleSvgLayer(layer.name)}
                          className={`w-full py-1.5 flex items-center justify-between gap-2 text-left transition-opacity cursor-pointer ${
                            isHidden ? 'opacity-40' : ''
                          }`}
                        >
                          <span className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="w-2 h-2 rounded-xs shrink-0"
                              style={{ backgroundColor: layer.color }}
                            />
                            <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                              {layer.name}
                            </span>
                          </span>
                          <span className="font-mono tabular-nums text-[10px] text-slate-500 dark:text-slate-400 shrink-0">
                            {layer.featureCount} ·{' '}
                            {layer.polygons > 0
                              ? `${layer.polygons}P`
                              : layer.lines > 0
                                ? `${layer.lines}L`
                                : `${layer.points}Pt`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        ) : (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            Pick a tile on the map or enter <span className="font-mono">z/x/y</span> coordinates above to decode its exact byte payload and preview raw vector geometries.
          </p>
        )}
      </section>

      {/* Live Range Request Profiler */}
      <section className="p-4 space-y-2.5 flex-1">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Range Request Profiler
            </h3>
            <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {okLogs.length} reads · {formatBytes(totalBytesRead)} · avg {avgLatency.toFixed(0)} ms
            </p>
          </div>
          {rangeLogs.length > 0 && (
            <button
              type="button"
              onClick={onClearLogs}
              aria-label="Clear request log"
              title="Clear log"
              className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {rangeLogs.length === 0 ? (
          <p className="text-[11px] text-slate-400 py-2">
            Pan or zoom the map to capture byte-range reads.
          </p>
        ) : (
          <div className="max-h-60 overflow-y-auto panel-scroll border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800/80 text-[10px] font-mono tabular-nums">
            {rangeLogs.slice(0, 60).map((log) => (
              <div
                key={log.id}
                className="px-2.5 py-1.5 flex items-center justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/40"
              >
                <div className="min-w-0 truncate">
                  <span className="font-sans font-medium text-slate-700 dark:text-slate-200 mr-1.5">
                    {SECTION_LABELS[log.section]}
                  </span>
                  <span className="text-slate-400 dark:text-slate-500">
                    @{formatCount(log.offset)}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-slate-700 dark:text-slate-300">
                    {formatBytes(log.length)}
                  </span>
                  <span
                    className={
                      log.status === 'error'
                        ? 'text-rose-600 dark:text-rose-400'
                        : log.status === 'aborted'
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                    }
                  >
                    {log.status === 'error'
                      ? 'ERR'
                      : log.status === 'aborted'
                        ? 'ABRT'
                        : `${log.durationMs.toFixed(0)}ms`}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
