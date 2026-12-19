import { useCallback, useEffect, useRef, useState } from 'react';
import type { PMTiles } from 'pmtiles';
import type {
  ArchiveInfo,
  BasemapId,
  InspectedTileResult,
  InspectorTab,
  RangeRequestLog,
  RecentArchive,
  SelectedFeature,
} from './types/pmtiles';
import {
  explainLoadError,
  inspectTileZxy,
  lngLatToTile,
  normalizeUrl,
  openPMTilesArchive,
  pickLayerColor,
  SAMPLE_ARCHIVES,
} from './lib/pmtilesService';
import { TopBar } from './components/TopBar';
import { Sidebar } from './components/Sidebar';
import { MapCanvas, type MapCanvasHandle } from './components/MapCanvas';
import { FeatureInspector } from './components/FeatureInspector';

const RECENT_STORAGE_KEY = 'tilelens_recent_archives_v1';
const THEME_STORAGE_KEY = 'tilelens_theme_v1';

function parseHashState(): {
  url: string | null;
  camera: { lng: number; lat: number; zoom: number } | null;
} {
  try {
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash) return { url: null, camera: null };
    const params = new URLSearchParams(hash);
    const url = params.get('url');
    const mapParam = params.get('map');
    let camera: { lng: number; lat: number; zoom: number } | null = null;
    if (mapParam) {
      const parts = mapParam.split('/').map(Number);
      if (parts.length === 3 && parts.every(Number.isFinite)) {
        camera = { zoom: parts[0], lat: parts[1], lng: parts[2] };
      }
    }
    return { url: url ? decodeURIComponent(url) : null, camera };
  } catch {
    return { url: null, camera: null };
  }
}

function loadRecentFromStorage(): RecentArchive[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 12) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const initialHash = useRef(parseHashState());

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch {
      // ignore
    }
    return false;
  });

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<InspectorTab>('overview');
  const [basemap, setBasemap] = useState<BasemapId>('positron');
  const [overlayOpacity, setOverlayOpacity] = useState(0.95);
  const [showTileGrid, setShowTileGrid] = useState(false);
  const [showBounds, setShowBounds] = useState(true);
  const [extrude3d, setExtrude3d] = useState(false);
  const [tileInspectMode, setTileInspectMode] = useState(false);
  const [compareMode, setCompareMode] = useState(false);

  const [currentUrlInput, setCurrentUrlInput] = useState<string>(
    initialHash.current.url || SAMPLE_ARCHIVES[0].url
  );
  const [primaryArchive, setPrimaryArchive] = useState<ArchiveInfo | null>(null);
  const [compareArchive, setCompareArchive] = useState<ArchiveInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<{ title: string; hint: string } | null>(null);
  const [lastAttempt, setLastAttempt] = useState<
    { kind: 'url'; url: string } | { kind: 'file'; file: File } | null
  >(null);

  const [recentArchives, setRecentArchives] = useState<RecentArchive[]>(loadRecentFromStorage);
  const [rangeLogs, setRangeLogs] = useState<RangeRequestLog[]>([]);
  const [selectedFeatures, setSelectedFeatures] = useState<SelectedFeature[]>([]);
  const [inspectedTile, setInspectedTile] = useState<InspectedTileResult | null>(null);
  const [inspectingTile, setInspectingTile] = useState(false);
  const [inspectedTileCoord, setInspectedTileCoord] = useState<{
    z: number;
    x: number;
    y: number;
  } | null>(null);
  const [currentZoom, setCurrentZoom] = useState<number>(initialHash.current.camera?.zoom ?? 12);
  const [toast, setToast] = useState<string | null>(null);

  const primaryPMTilesRef = useRef<PMTiles | null>(null);
  const comparePMTilesRef = useRef<PMTiles | null>(null);
  const mapCanvasRef = useRef<MapCanvasHandle>(null);
  const toastTimerRef = useRef<number | null>(null);
  const prevRasterUrlRef = useRef<string | null>(null);
  const activeUrlRef = useRef<string | null>(initialHash.current.url || SAMPLE_ARCHIVES[0].url);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      setBasemap((prev) => (prev === 'positron' ? 'dark-matter' : prev));
    } else {
      root.classList.remove('dark');
      setBasemap((prev) => (prev === 'dark-matter' ? 'positron' : prev));
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  // Clean up raster blob URLs on unmount or update
  useEffect(() => {
    return () => {
      if (prevRasterUrlRef.current) {
        URL.revokeObjectURL(prevRasterUrlRef.current);
      }
    };
  }, []);

  const appendLog = useCallback((entry: RangeRequestLog) => {
    setRangeLogs((prev) => [entry, ...prev].slice(0, 220));
  }, []);

  const pushRecent = useCallback((url: string, name: string) => {
    setRecentArchives((prev) => {
      const next = [
        { url, name, lastOpened: Date.now() },
        ...prev.filter((item) => item.url !== url),
      ].slice(0, 10);
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const loadArchive = useCallback(
    async (input: { kind: 'url'; url: string } | { kind: 'file'; file: File }) => {
      setLoading(true);
      setError(null);
      setLastAttempt(input);
      setSelectedFeatures([]);
      setInspectedTile(null);
      setInspectedTileCoord(null);
      setRangeLogs([]);

      try {
        const { pmtiles, info } = await openPMTilesArchive(input, 'primary', appendLog);
        primaryPMTilesRef.current = pmtiles;
        setPrimaryArchive(info);
        if (input.kind === 'url') {
          const clean = normalizeUrl(input.url);
          activeUrlRef.current = clean;
          setCurrentUrlInput(clean);
          pushRecent(clean, info.displayName);
          showToast(`Opened ${info.displayName}`);
        } else {
          activeUrlRef.current = null;
          setCurrentUrlInput(input.file.name);
          showToast(`Loaded local file ${input.file.name}`);
        }
      } catch (err) {
        const explanation = explainLoadError(
          err,
          input.kind === 'url' ? normalizeUrl(input.url) : undefined
        );
        setError(explanation);
        setActiveTab('overview');
        setSidebarOpen(true);
      } finally {
        setLoading(false);
      }
    },
    [appendLog, pushRecent, showToast]
  );

  const loadCompareArchive = useCallback(
    async (input: { kind: 'url'; url: string } | { kind: 'file'; file: File }) => {
      try {
        const { pmtiles, info } = await openPMTilesArchive(input, 'compare', appendLog);
        comparePMTilesRef.current = pmtiles;
        setCompareArchive(info);
        showToast(`Comparing with ${info.displayName}`);
      } catch (err) {
        const explanation = explainLoadError(
          err,
          input.kind === 'url' ? normalizeUrl(input.url) : undefined
        );
        showToast(explanation.title);
      }
    },
    [appendLog, showToast]
  );

  // Auto-load initial archive on first mount
  useEffect(() => {
    const startUrl = initialHash.current.url || SAMPLE_ARCHIVES[0].url;
    loadArchive({ kind: 'url', url: startUrl });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update URL hash quietly when camera moves
  const handleCameraMove = useCallback((cam: { lng: number; lat: number; zoom: number }) => {
    setCurrentZoom(cam.zoom);
    const url = activeUrlRef.current;
    if (!url) return;
    try {
      const params = new URLSearchParams();
      params.set('url', url);
      params.set('map', `${cam.zoom.toFixed(2)}/${cam.lat.toFixed(5)}/${cam.lng.toFixed(5)}`);
      window.history.replaceState(null, '', `#${params.toString()}`);
    } catch {
      // ignore in sandboxed iframes
    }
  }, []);

  // Layer controls
  const handleToggleLayer = useCallback((layerId: string) => {
    setPrimaryArchive((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        layers: prev.layers.map((l) => (l.id === layerId ? { ...l, visible: !l.visible } : l)),
      };
    });
  }, []);

  const handleSoloLayer = useCallback((layerId: string) => {
    setPrimaryArchive((prev) => {
      if (!prev) return prev;
      const alreadySolo = prev.layers.every((l) => (l.id === layerId ? l.visible : !l.visible));
      return {
        ...prev,
        layers: prev.layers.map((l) => ({
          ...l,
          visible: alreadySolo ? true : l.id === layerId,
        })),
      };
    });
  }, []);

  const handleChangeLayerColor = useCallback((layerId: string, color: string) => {
    setPrimaryArchive((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        layers: prev.layers.map((l) => (l.id === layerId ? { ...l, color } : l)),
      };
    });
  }, []);

  const handleSetAllVisibility = useCallback((visible: boolean) => {
    setPrimaryArchive((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        layers: prev.layers.map((l) => ({ ...l, visible })),
      };
    });
  }, []);

  const handleResetColors = useCallback(() => {
    setPrimaryArchive((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        layers: prev.layers.map((l, idx) => ({ ...l, color: pickLayerColor(l.id, idx) })),
      };
    });
    showToast('Layer colors reset');
  }, [showToast]);

  // Tile X-Ray inspector
  const handleInspectTile = useCallback(
    async (z: number, x: number, y: number) => {
      const pmtiles = primaryPMTilesRef.current;
      if (!pmtiles || !primaryArchive) return;

      setSidebarOpen(true);
      setActiveTab('tiles');
      setInspectingTile(true);
      setInspectedTileCoord({ z, x, y });

      if (prevRasterUrlRef.current) {
        URL.revokeObjectURL(prevRasterUrlRef.current);
        prevRasterUrlRef.current = null;
      }

      const result = await inspectTileZxy(pmtiles, primaryArchive, z, x, y);
      if (result.rasterUrl) {
        prevRasterUrlRef.current = result.rasterUrl;
      }
      setInspectedTile(result);
      setInspectingTile(false);
    },
    [primaryArchive]
  );

  const handleInspectCenterTile = useCallback(() => {
    if (!primaryArchive) return;
    const cam = mapCanvasRef.current?.getCamera();
    const lng = cam?.lng ?? primaryArchive.header.centerLon;
    const lat = cam?.lat ?? primaryArchive.header.centerLat;
    const rawZoom = cam?.zoom ?? primaryArchive.header.centerZoom;
    const z = Math.min(
      primaryArchive.header.maxZoom,
      Math.max(primaryArchive.header.minZoom, Math.floor(rawZoom))
    );
    const t = lngLatToTile(lng, lat, z);
    handleInspectTile(t.z, t.x, t.y);
  }, [primaryArchive, handleInspectTile]);

  const handleShareLink = useCallback(async (): Promise<boolean> => {
    if (!primaryArchive?.url) return false;
    const cam = mapCanvasRef.current?.getCamera();
    const params = new URLSearchParams();
    params.set('url', primaryArchive.url);
    if (cam) {
      params.set('map', `${cam.zoom.toFixed(2)}/${cam.lat.toFixed(5)}/${cam.lng.toFixed(5)}`);
    }
    const shareUrl = `${window.location.origin}${window.location.pathname}#${params.toString()}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Share link copied to clipboard');
      return true;
    } catch {
      return false;
    }
  }, [primaryArchive, showToast]);

  const handleCaptureScreenshot = useCallback(() => {
    const dataUrl = mapCanvasRef.current?.captureScreenshot();
    if (!dataUrl) {
      showToast('Snapshot unavailable (external tiles may restrict canvas export)');
      return;
    }
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${(primaryArchive?.displayName || 'tilelens').replace(/\.pmtiles$/i, '')}.png`;
    a.click();
    showToast('Saved map snapshot PNG');
  }, [primaryArchive, showToast]);

  const handleClearRecent = useCallback(() => {
    setRecentArchives([]);
    try {
      localStorage.removeItem(RECENT_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <TopBar
        currentUrlInput={currentUrlInput}
        activeLabel={primaryArchive?.displayName || 'None'}
        loading={loading}
        darkMode={darkMode}
        compareMode={compareMode}
        recentArchives={recentArchives}
        onLoadUrl={(url) => loadArchive({ kind: 'url', url })}
        onLoadFile={(file) => loadArchive({ kind: 'file', file })}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
        onToggleCompare={() => setCompareMode((prev) => !prev)}
        onClearRecent={handleClearRecent}
      />

      <main className="relative flex-1 min-h-0 w-full flex overflow-hidden">
        <Sidebar
          open={sidebarOpen}
          activeTab={activeTab}
          archive={primaryArchive}
          currentZoom={currentZoom}
          loading={loading}
          error={error}
          darkMode={darkMode}
          tileInspectMode={tileInspectMode}
          inspectedTile={inspectedTile}
          inspecting={inspectingTile}
          rangeLogs={rangeLogs}
          onToggleOpen={() => setSidebarOpen((prev) => !prev)}
          onSelectTab={setActiveTab}
          onFitBounds={() => mapCanvasRef.current?.fitArchiveBounds()}
          onZoomToLevel={(zoom) => mapCanvasRef.current?.zoomToLevel(zoom)}
          onRetry={() => {
            if (lastAttempt) loadArchive(lastAttempt);
          }}
          onLoadUrl={(url) => loadArchive({ kind: 'url', url })}
          onToggleLayer={handleToggleLayer}
          onSoloLayer={handleSoloLayer}
          onChangeLayerColor={handleChangeLayerColor}
          onSetAllVisibility={handleSetAllVisibility}
          onResetColors={handleResetColors}
          onToggleTileInspectMode={() => setTileInspectMode((prev) => !prev)}
          onInspectTile={handleInspectTile}
          onInspectCenterTile={handleInspectCenterTile}
          onClearLogs={() => setRangeLogs([])}
          onShareLink={handleShareLink}
          onCaptureScreenshot={handleCaptureScreenshot}
        />

        <div className="relative flex-1 min-w-0 h-full overflow-hidden">
          <MapCanvas
            ref={mapCanvasRef}
            primaryArchive={primaryArchive}
            compareArchive={compareArchive}
            compareMode={compareMode}
            basemap={basemap}
            darkMode={darkMode}
            overlayOpacity={overlayOpacity}
            showTileGrid={showTileGrid}
            showBounds={showBounds}
            extrude3d={extrude3d}
            tileInspectMode={tileInspectMode}
            inspectedTileCoord={inspectedTileCoord}
            initialCamera={initialHash.current.camera}
            onBasemapChange={setBasemap}
            onOpacityChange={setOverlayOpacity}
            onToggleTileGrid={() => setShowTileGrid((prev) => !prev)}
            onToggleBounds={() => setShowBounds((prev) => !prev)}
            onToggleExtrude3d={() => setExtrude3d((prev) => !prev)}
            onToggleTileInspectMode={() => setTileInspectMode((prev) => !prev)}
            onSelectFeatures={setSelectedFeatures}
            onInspectTile={handleInspectTile}
            onCameraMove={handleCameraMove}
            onDropFile={(file) => loadArchive({ kind: 'file', file })}
            onLoadCompareUrl={(url) => loadCompareArchive({ kind: 'url', url })}
            onLoadCompareFile={(file) => loadCompareArchive({ kind: 'file', file })}
          />

          {selectedFeatures.length > 0 && (
            <FeatureInspector
              features={selectedFeatures}
              onClose={() => setSelectedFeatures([])}
              onInspectTile={handleInspectTile}
            />
          )}

          {/* Subtle non-blocking toast notification */}
          {toast && (
            <div
              role="status"
              aria-live="polite"
              className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-40 px-3.5 py-1.5 rounded-lg bg-slate-900/92 dark:bg-slate-100/95 text-white dark:text-slate-900 text-xs font-medium shadow-lg whitespace-nowrap"
            >
              {toast}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
