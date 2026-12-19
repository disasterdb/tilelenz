import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  Map as MapLibreMap,
  AttributionControl,
  ScaleControl,
  addProtocol,
  type GeoJSONSource,
  type MapMouseEvent,
  type MapGeoJSONFeature,
} from 'maplibre-gl';
import {
  Box,
  Compass,
  Crosshair,
  Frame,
  Grid2x2,
  Layers,
  MapPin,
  Minus,
  Plus,
  Search,
  Check,
  Copy,
  Upload,
  FolderOpen,
  Loader2,
} from 'lucide-react';
import type { ArchiveInfo, BasemapId, SelectedFeature } from '../types/pmtiles';
import { BASEMAP_OPTIONS, buildMapStyle, themeDefaultBasemap } from '../lib/styleBuilder';
import {
  formatCoord,
  getArchiveBounds,
  getPMTilesProtocol,
  isRasterTileType,
  lngLatToTile,
  tileToBbox,
} from '../lib/pmtilesService';

export interface MapCanvasHandle {
  fitArchiveBounds: () => void;
  zoomToLevel: (zoom: number) => void;
  flyToCoords: (lng: number, lat: number, zoom?: number) => void;
  captureScreenshot: () => string | null;
  getCamera: () => { lng: number; lat: number; zoom: number; bearing: number; pitch: number } | null;
}

interface MapCanvasProps {
  primaryArchive: ArchiveInfo | null;
  compareArchive: ArchiveInfo | null;
  compareMode: boolean;
  basemap: BasemapId;
  darkMode: boolean;
  overlayOpacity: number;
  showTileGrid: boolean;
  showBounds: boolean;
  extrude3d: boolean;
  tileInspectMode: boolean;
  inspectedTileCoord: { z: number; x: number; y: number } | null;
  initialCamera: { lng: number; lat: number; zoom: number } | null;
  onBasemapChange: (b: BasemapId) => void;
  onOpacityChange: (v: number) => void;
  onToggleTileGrid: () => void;
  onToggleBounds: () => void;
  onToggleExtrude3d: () => void;
  onToggleTileInspectMode: () => void;
  onSelectFeatures: (features: SelectedFeature[]) => void;
  onInspectTile: (z: number, x: number, y: number) => void;
  onCameraMove: (cam: { lng: number; lat: number; zoom: number }) => void;
  onDropFile: (file: File) => void;
  onLoadCompareUrl: (url: string) => void;
  onLoadCompareFile: (file: File) => void;
}

// Register pmtiles protocol once globally
let protocolRegistered = false;
function ensureProtocolRegistered() {
  if (!protocolRegistered) {
    const protocol = getPMTilesProtocol();
    addProtocol('pmtiles', protocol.tile);
    protocolRegistered = true;
  }
}

export const MapCanvas = React.forwardRef<MapCanvasHandle, MapCanvasProps>(
  (
    {
      primaryArchive,
      compareArchive,
      compareMode,
      basemap,
      darkMode,
      overlayOpacity,
      showTileGrid,
      showBounds,
      extrude3d,
      tileInspectMode,
      inspectedTileCoord,
      initialCamera,
      onBasemapChange,
      onOpacityChange,
      onToggleTileGrid,
      onToggleBounds,
      onToggleExtrude3d,
      onToggleTileInspectMode,
      onSelectFeatures,
      onInspectTile,
      onCameraMove,
      onDropFile,
      onLoadCompareUrl,
      onLoadCompareFile,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const primaryContainerRef = useRef<HTMLDivElement>(null);
    const compareContainerRef = useRef<HTMLDivElement>(null);
    const mapRef = useRef<MapLibreMap | null>(null);
    const compareMapRef = useRef<MapLibreMap | null>(null);
    const primaryStyleReady = useRef(false);
    const compareStyleReady = useRef(false);
    const lastPrimaryKeyRef = useRef<string | null>(null);
    const lastCompareKeyRef = useRef<string | null>(null);
    const compareFileRef = useRef<HTMLInputElement>(null);

    const [cursorInfo, setCursorInfo] = useState<{ lng: number; lat: number; zoom: number }>({
      lng: initialCamera?.lng ?? 11.2558,
      lat: initialCamera?.lat ?? 43.7696,
      zoom: initialCamera?.zoom ?? 12,
    });
    const [bearing, setBearing] = useState(0);
    const [pitch, setPitch] = useState(0);
    const [basemapPopoverOpen, setBasemapPopoverOpen] = useState(false);
    const [jumpPopoverOpen, setJumpPopoverOpen] = useState(false);
    const [jumpText, setJumpText] = useState('');
    const [jumpError, setJumpError] = useState<string | null>(null);
    const [copiedCoords, setCopiedCoords] = useState(false);
    const [isDragOver, setIsDragOver] = useState(false);
    const [splitPercent, setSplitPercent] = useState(50);
    const [compareUrlInput, setCompareUrlInput] = useState('');
    const [archiveTilesReady, setArchiveTilesReady] = useState(false);
    const [isOutsideExtent, setIsOutsideExtent] = useState(false);
    const isSyncingRef = useRef(false);

    // Keep latest callbacks in refs to avoid tearing down map listeners
    const inspectModeRef = useRef(tileInspectMode);
    const primaryArchiveRef = useRef(primaryArchive);
    const onSelectFeaturesRef = useRef(onSelectFeatures);
    const onInspectTileRef = useRef(onInspectTile);
    const onCameraMoveRef = useRef(onCameraMove);

    useEffect(() => {
      inspectModeRef.current = tileInspectMode;
    }, [tileInspectMode]);
    useEffect(() => {
      primaryArchiveRef.current = primaryArchive;
    }, [primaryArchive]);
    useEffect(() => {
      onSelectFeaturesRef.current = onSelectFeatures;
    }, [onSelectFeatures]);
    useEffect(() => {
      onInspectTileRef.current = onInspectTile;
    }, [onInspectTile]);
    useEffect(() => {
      onCameraMoveRef.current = onCameraMove;
    }, [onCameraMove]);

    const fitArchiveBounds = useCallback(() => {
      const map = mapRef.current;
      const archive = primaryArchiveRef.current;
      if (!map || !archive) return;
      const bounds = getArchiveBounds(archive.header);
      const isGlobal =
        bounds[1][0] - bounds[0][0] > 320 && bounds[1][1] - bounds[0][1] > 140;
      if (isGlobal) {
        map.flyTo({
          center: [archive.header.centerLon || 0, archive.header.centerLat || 20],
          zoom: Math.max(1.5, Math.min(4, archive.header.centerZoom || 2)),
          duration: 600,
        });
      } else {
        map.fitBounds(bounds, {
          padding: 48,
          maxZoom: Math.min(archive.header.maxZoom || 14, 15),
          duration: 650,
        });
      }
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        fitArchiveBounds,
        zoomToLevel: (zoom: number) => {
          const map = mapRef.current;
          const archive = primaryArchiveRef.current;
          if (!map || !archive) return;
          const h = archive.header;
          const b = map.getBounds();
          const intersects =
            b.getEast() >= h.minLon &&
            b.getWest() <= h.maxLon &&
            b.getNorth() >= h.minLat &&
            b.getSouth() <= h.maxLat;
          if (intersects) {
            map.flyTo({ zoom, duration: 550 });
          } else {
            map.flyTo({
              center: [h.centerLon || (h.minLon + h.maxLon) / 2, h.centerLat || (h.minLat + h.maxLat) / 2],
              zoom,
              duration: 650,
            });
          }
        },
        flyToCoords: (lng: number, lat: number, zoom?: number) => {
          mapRef.current?.flyTo({
            center: [lng, lat],
            zoom: zoom ?? Math.max(mapRef.current.getZoom(), 11),
            duration: 650,
          });
        },
        captureScreenshot: () => {
          const map = mapRef.current;
          if (!map) return null;
          try {
            return map.getCanvas().toDataURL('image/png');
          } catch {
            return null;
          }
        },
        getCamera: () => {
          const map = mapRef.current;
          if (!map) return null;
          const c = map.getCenter();
          return {
            lng: c.lng,
            lat: c.lat,
            zoom: map.getZoom(),
            bearing: map.getBearing(),
            pitch: map.getPitch(),
          };
        },
      }),
      [fitArchiveBounds]
    );

    // Initialize primary MapLibre map once
    useEffect(() => {
      if (!primaryContainerRef.current) return;
      ensureProtocolRegistered();

      const map = new MapLibreMap({
        container: primaryContainerRef.current,
        style: buildMapStyle({
          archive: null,
          basemap,
          darkMode,
          overlayOpacity,
          showBounds,
          extrude3d,
        }),
        center: [initialCamera?.lng ?? 11.2558, initialCamera?.lat ?? 43.7696],
        zoom: initialCamera?.zoom ?? 12,
        canvasContextAttributes: { preserveDrawingBuffer: true },
        attributionControl: false,
      });

      map.addControl(
        new AttributionControl({
          compact: true,
          customAttribution:
            'Tilelens by <a href="https://disasterdb.com" target="_blank" rel="noopener noreferrer">@disaster_db · disasterdb.com</a> · <a href="https://github.com/disasterdb/tilelens" target="_blank" rel="noopener noreferrer">GitHub</a>',
        }),
        'bottom-right'
      );
      map.addControl(new ScaleControl({ maxWidth: 110, unit: 'metric' }), 'bottom-left');

      map.on('load', () => {
        primaryStyleReady.current = true;
      });

      map.on('style.load', () => {
        primaryStyleReady.current = true;
      });

      map.on('mousemove', (e: MapMouseEvent) => {
        setCursorInfo({
          lng: e.lngLat.lng,
          lat: e.lngLat.lat,
          zoom: map.getZoom(),
        });

        if (!inspectModeRef.current) {
          const archive = primaryArchiveRef.current;
          if (archive && !isRasterTileType(archive.tileType)) {
            const feats = map
              .queryRenderedFeatures(e.point)
              .filter((f: MapGeoJSONFeature) => f.layer.id.startsWith('pmtiles-src__'));
            map.getCanvas().style.cursor = feats.length > 0 ? 'pointer' : 'grab';
          } else {
            map.getCanvas().style.cursor = 'grab';
          }
        } else {
          map.getCanvas().style.cursor = 'crosshair';
        }
      });

      map.on('move', () => {
        const c = map.getCenter();
        setBearing(map.getBearing());
        setPitch(map.getPitch());
        setCursorInfo((prev) => ({ ...prev, zoom: map.getZoom() }));

        if (!isSyncingRef.current && compareMapRef.current) {
          isSyncingRef.current = true;
          compareMapRef.current.jumpTo({
            center: c,
            zoom: map.getZoom(),
            bearing: map.getBearing(),
            pitch: map.getPitch(),
          });
          isSyncingRef.current = false;
        }
      });

      const checkExtentOverlap = () => {
        const archive = primaryArchiveRef.current;
        if (!archive) {
          setIsOutsideExtent(false);
          return;
        }
        const h = archive.header;
        const b = map.getBounds();
        const outside =
          b.getEast() < h.minLon ||
          b.getWest() > h.maxLon ||
          b.getNorth() < h.minLat ||
          b.getSouth() > h.maxLat;
        setIsOutsideExtent(outside);
      };

      map.on('sourcedata', (e: { sourceId?: string; isSourceLoaded?: boolean }) => {
        if (e.sourceId === 'pmtiles-src' && e.isSourceLoaded) {
          setArchiveTilesReady(true);
        }
      });

      map.on('idle', () => {
        if (map.getSource('pmtiles-src')) {
          try {
            if (map.isSourceLoaded('pmtiles-src')) {
              setArchiveTilesReady(true);
            }
          } catch {
            // ignore
          }
        }
        checkExtentOverlap();
      });

      map.on('moveend', () => {
        const c = map.getCenter();
        checkExtentOverlap();
        onCameraMoveRef.current({ lng: c.lng, lat: c.lat, zoom: map.getZoom() });
      });

      map.on('click', (e: MapMouseEvent) => {
        const archive = primaryArchiveRef.current;
        if (!archive) return;

        const targetZoom = Math.min(
          archive.header.maxZoom,
          Math.max(archive.header.minZoom, Math.floor(map.getZoom()))
        );
        const tileCoord = lngLatToTile(e.lngLat.lng, e.lngLat.lat, targetZoom);

        if (inspectModeRef.current) {
          onInspectTileRef.current(tileCoord.z, tileCoord.x, tileCoord.y);
          return;
        }

        if (isRasterTileType(archive.tileType)) {
          onInspectTileRef.current(tileCoord.z, tileCoord.x, tileCoord.y);
          return;
        }

        const rawFeatures = map
          .queryRenderedFeatures(e.point)
          .filter((f: MapGeoJSONFeature) => f.layer.id.startsWith('pmtiles-src__'));

        // Deduplicate overlapping fill+outline+line of the same feature
        const seen = new Set<string>();
        const colorMap = new Map(archive.layers.map((l) => [l.id, l.color]));
        const results: SelectedFeature[] = [];

        for (const f of rawFeatures) {
          const srcLayer = f.sourceLayer || f.layer.id;
          const dedupeKey = `${srcLayer}::${f.id ?? ''}::${JSON.stringify(f.properties ?? {})}`;
          if (seen.has(dedupeKey)) continue;
          seen.add(dedupeKey);

          results.push({
            layerId: f.layer.id,
            sourceLayer: srcLayer,
            color: colorMap.get(srcLayer) || '#2563EB',
            geometryType: f.geometry?.type || 'Feature',
            id: f.id,
            properties: (f.properties || {}) as Record<string, unknown>,
            geojson: {
              type: 'Feature',
              id: f.id,
              properties: (f.properties || {}) as Record<string, unknown>,
              geometry: f.geometry as GeoJSON.Geometry,
            },
            lngLat: [e.lngLat.lng, e.lngLat.lat],
            tileCoord,
          });
          if (results.length >= 12) break;
        }

        onSelectFeaturesRef.current(results);
      });

      mapRef.current = map;
      return () => {
        map.remove();
        mapRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Update primary map style when archive/layer/theme/basemap/opacity changes
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;

      const style = buildMapStyle({
        archive: primaryArchive,
        basemap,
        darkMode,
        overlayOpacity,
        showBounds,
        extrude3d,
        sourceIdPrefix: 'pmtiles-src',
      });

      map.setStyle(style);

      // Fit to archive bounds only when switching to a brand new archive (and no initial camera override on first load)
      if (primaryArchive && lastPrimaryKeyRef.current !== primaryArchive.key) {
        setArchiveTilesReady(false);
        const isFirstLoad = lastPrimaryKeyRef.current === null;
        lastPrimaryKeyRef.current = primaryArchive.key;
        if (!isFirstLoad || !initialCamera) {
          const bounds = getArchiveBounds(primaryArchive.header);
          const isGlobal =
            bounds[1][0] - bounds[0][0] > 320 && bounds[1][1] - bounds[0][1] > 140;
          setTimeout(() => {
            if (!mapRef.current) return;
            if (isGlobal) {
              mapRef.current.jumpTo({
                center: [primaryArchive.header.centerLon || 0, primaryArchive.header.centerLat || 20],
                zoom: Math.max(1.5, Math.min(4, primaryArchive.header.centerZoom || 2)),
              });
            } else {
              mapRef.current.fitBounds(bounds, {
                padding: 48,
                maxZoom: Math.min(primaryArchive.header.maxZoom || 14, 14),
                duration: 500,
              });
            }
          }, 60);
        }
      }
    }, [primaryArchive, basemap, darkMode, overlayOpacity, showBounds, extrude3d, initialCamera]);

    // Softly fade the extent preview fill once tiles finish rendering in-range; boost it before render or below minZoom
    const isBelowMinZoom = primaryArchive
      ? cursorInfo.zoom < primaryArchive.header.minZoom - 0.05
      : false;

    useEffect(() => {
      const map = mapRef.current;
      if (!map || !showBounds || !primaryArchive) return;
      const updateFill = () => {
        if (!map.isStyleLoaded() || !map.getLayer('archive-bounds-fill')) return;
        const emphasize = !archiveTilesReady || isBelowMinZoom || isOutsideExtent;
        map.setPaintProperty('archive-bounds-fill', 'fill-opacity', emphasize ? 0.14 : 0.02);
        if (map.getLayer('archive-bounds-corners-line')) {
          map.setPaintProperty(
            'archive-bounds-corners-line',
            'line-opacity',
            emphasize ? 0.95 : 0.55
          );
        }
      };
      if (map.isStyleLoaded()) {
        updateFill();
      } else {
        map.once('style.load', updateFill);
      }
    }, [archiveTilesReady, isBelowMinZoom, isOutsideExtent, showBounds, primaryArchive, basemap, darkMode]);

    // Sync tile boundary debug grid
    useEffect(() => {
      if (mapRef.current) {
        mapRef.current.showTileBoundaries = showTileGrid;
      }
      if (compareMapRef.current) {
        compareMapRef.current.showTileBoundaries = showTileGrid;
      }
    }, [showTileGrid]);

    // Update cursor immediately when entering/leaving tile inspect mode
    useEffect(() => {
      if (mapRef.current) {
        mapRef.current.getCanvas().style.cursor = tileInspectMode ? 'crosshair' : 'grab';
      }
    }, [tileInspectMode]);

    // Highlight inspected tile bounding box on primary map
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;

      const applyHighlight = () => {
        if (!map.isStyleLoaded()) return;
        const srcId = 'inspected-tile-highlight';
        const layerFill = 'inspected-tile-fill';
        const layerLine = 'inspected-tile-line';

        if (!inspectedTileCoord) {
          if (map.getLayer(layerFill)) map.removeLayer(layerFill);
          if (map.getLayer(layerLine)) map.removeLayer(layerLine);
          if (map.getSource(srcId)) map.removeSource(srcId);
          return;
        }

        const [w, s, e, n] = tileToBbox(
          inspectedTileCoord.z,
          inspectedTileCoord.x,
          inspectedTileCoord.y
        );
        const geojson: GeoJSON.Feature = {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [w, s],
                [e, s],
                [e, n],
                [w, n],
                [w, s],
              ],
            ],
          },
        };

        const existing = map.getSource(srcId) as GeoJSONSource | undefined;
        if (existing) {
          existing.setData(geojson);
        } else {
          map.addSource(srcId, { type: 'geojson', data: geojson });
          map.addLayer({
            id: layerFill,
            type: 'fill',
            source: srcId,
            paint: {
              'fill-color': '#2563eb',
              'fill-opacity': 0.1,
            },
          });
          map.addLayer({
            id: layerLine,
            type: 'line',
            source: srcId,
            paint: {
              'line-color': '#2563eb',
              'line-width': 2,
              'line-dasharray': [3, 2],
            },
          });
        }
      };

      if (map.isStyleLoaded()) {
        applyHighlight();
      } else {
        map.once('style.load', applyHighlight);
      }
    }, [inspectedTileCoord, primaryArchive, basemap, darkMode, showBounds, extrude3d]);

    // Mount / unmount synchronized Compare map
    useEffect(() => {
      if (!compareMode || !compareContainerRef.current) {
        if (compareMapRef.current) {
          compareMapRef.current.remove();
          compareMapRef.current = null;
          lastCompareKeyRef.current = null;
        }
        return;
      }

      ensureProtocolRegistered();
      const baseMap = mapRef.current;
      const center = baseMap ? baseMap.getCenter() : { lng: 11.2558, lat: 43.7696 };
      const zoom = baseMap ? baseMap.getZoom() : 12;

      const cMap = new MapLibreMap({
        container: compareContainerRef.current,
        style: buildMapStyle({
          archive: compareArchive,
          basemap: compareArchive ? basemap : themeDefaultBasemap(darkMode),
          darkMode,
          overlayOpacity,
          showBounds,
          extrude3d,
          sourceIdPrefix: 'pmtiles-cmp',
        }),
        center: [center.lng, center.lat],
        zoom,
        bearing: baseMap?.getBearing() ?? 0,
        pitch: baseMap?.getPitch() ?? 0,
        attributionControl: false,
      });

      cMap.on('load', () => {
        compareStyleReady.current = true;
        cMap.showTileBoundaries = showTileGrid;
      });

      cMap.on('move', () => {
        if (!isSyncingRef.current && mapRef.current) {
          isSyncingRef.current = true;
          mapRef.current.jumpTo({
            center: cMap.getCenter(),
            zoom: cMap.getZoom(),
            bearing: cMap.getBearing(),
            pitch: cMap.getPitch(),
          });
          isSyncingRef.current = false;
        }
      });

      compareMapRef.current = cMap;
      return () => {
        cMap.remove();
        compareMapRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [compareMode]);

    // Update compare map style when compare archive or visual settings change
    useEffect(() => {
      const cMap = compareMapRef.current;
      if (!cMap || !compareMode) return;
      cMap.setStyle(
        buildMapStyle({
          archive: compareArchive,
          basemap: basemap === 'none' && !compareArchive ? themeDefaultBasemap(darkMode) : basemap,
          darkMode,
          overlayOpacity,
          showBounds,
          extrude3d,
          sourceIdPrefix: 'pmtiles-cmp',
        })
      );
      if (compareArchive && lastCompareKeyRef.current !== compareArchive.key) {
        lastCompareKeyRef.current = compareArchive.key;
      }
    }, [compareArchive, compareMode, basemap, darkMode, overlayOpacity, showBounds, extrude3d]);

    // ResizeObserver so sidebar collapse immediately resizes MapLibre cleanly
    useEffect(() => {
      if (!containerRef.current) return;
      const observer = new ResizeObserver(() => {
        mapRef.current?.resize();
        compareMapRef.current?.resize();
      });
      observer.observe(containerRef.current);
      return () => observer.disconnect();
    }, []);

    const handleCopyCoords = async () => {
      const text = `${cursorInfo.lat.toFixed(5)}, ${cursorInfo.lng.toFixed(5)}`;
      try {
        await navigator.clipboard.writeText(text);
        setCopiedCoords(true);
        setTimeout(() => setCopiedCoords(false), 1200);
      } catch {
        // ignore
      }
    };

    const handleJumpSubmit = (e: React.FormEvent) => {
      e.preventDefault();
      setJumpError(null);
      const raw = jumpText.trim();
      // Support "z/x/y" or "lat, lng" or "lat, lng, zoom"
      const zxy = raw.match(/^(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)$/);
      if (zxy) {
        const z = parseInt(zxy[1], 10);
        const x = parseInt(zxy[2], 10);
        const y = parseInt(zxy[3], 10);
        const [w, s, east, n] = tileToBbox(z, x, y);
        mapRef.current?.fitBounds(
          [
            [w, s],
            [east, n],
          ],
          { padding: 36, duration: 500 }
        );
        onInspectTile(z, x, y);
        setJumpPopoverOpen(false);
        return;
      }

      const parts = raw.split(/[,\s]+/).filter(Boolean).map(Number);
      if (parts.length >= 2 && parts.every((num) => Number.isFinite(num))) {
        const [lat, lng, z] = parts;
        if (Math.abs(lat) <= 85 && Math.abs(lng) <= 180) {
          mapRef.current?.flyTo({
            center: [lng, lat],
            zoom: z !== undefined ? Math.max(0, Math.min(20, z)) : Math.max(mapRef.current.getZoom(), 11),
            duration: 600,
          });
          setJumpPopoverOpen(false);
          return;
        }
      }
      setJumpError('Enter "lat, lng" (e.g. 43.77, 11.25) or "z/x/y".');
    };

    // Swipe divider drag handler
    const handleSplitPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      const target = containerRef.current;
      if (!target) return;
      const onMove = (ev: PointerEvent) => {
        const rect = target.getBoundingClientRect();
        const pct = ((ev.clientX - rect.left) / rect.width) * 100;
        setSplitPercent(Math.max(8, Math.min(92, pct)));
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    };

    const handleDragOver = (e: React.DragEvent) => {
      e.preventDefault();
      if (!isDragOver) setIsDragOver(true);
    };

    const handleDragLeave = (e: React.DragEvent) => {
      if (e.currentTarget.contains(e.relatedTarget as Node)) return;
      setIsDragOver(false);
    };

    const handleDrop = (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);
      const file = e.dataTransfer.files?.[0];
      if (file) {
        onDropFile(file);
      }
    };

    const hasBuildingLayer = primaryArchive?.layers.some((l) =>
      l.id.toLowerCase().includes('building')
    );

    return (
      <div
        ref={containerRef}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className="relative flex-1 h-full w-full overflow-hidden bg-slate-100 dark:bg-slate-950"
      >
        {/* Primary map */}
        <div ref={primaryContainerRef} className="absolute inset-0 w-full h-full" />

        {/* Compare map clipped on right half */}
        {compareMode && (
          <>
            <div
              ref={compareContainerRef}
              className="absolute inset-0 w-full h-full"
              style={{ clipPath: `inset(0 0 0 ${splitPercent}%)` }}
            />

            {/* Vertical swipe curtain handle */}
            <div
              role="separator"
              aria-orientation="vertical"
              aria-label="Drag to compare archives"
              onPointerDown={handleSplitPointerDown}
              className="absolute top-0 bottom-0 z-20 w-0.5 bg-blue-600 cursor-ew-resize select-none"
              style={{ left: `${splitPercent}%` }}
            >
              <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full bg-blue-600 text-white shadow-lg border-2 border-white dark:border-slate-900 flex items-center justify-center text-[11px] font-bold">
                ‹›
              </div>
            </div>

            {/* Subtle top labels for left / right sides */}
            <div className="pointer-events-none absolute top-3 left-4 z-20 px-2.5 py-1 rounded-md bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-700 text-[11px] font-medium text-slate-800 dark:text-slate-100 shadow-sm max-w-[35%] truncate">
              Left: {primaryArchive?.displayName || 'Primary'}
            </div>

            <div className="absolute top-3 right-16 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-700 shadow-sm">
              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300 shrink-0">
                Right:
              </span>
              {compareArchive ? (
                <span className="text-[11px] font-medium text-slate-900 dark:text-slate-100 truncate max-w-[160px]">
                  {compareArchive.displayName}
                </span>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (compareUrlInput.trim()) onLoadCompareUrl(compareUrlInput.trim());
                  }}
                  className="flex items-center gap-1"
                >
                  <input
                    type="text"
                    value={compareUrlInput}
                    onChange={(e) => setCompareUrlInput(e.target.value)}
                    placeholder="Second .pmtiles URL"
                    className="w-40 bg-transparent text-[11px] font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-2 py-0.5 rounded bg-blue-600 text-white text-[10px] font-medium cursor-pointer"
                  >
                    Load
                  </button>
                </form>
              )}
              <input
                ref={compareFileRef}
                type="file"
                accept=".pmtiles"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onLoadCompareFile(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => compareFileRef.current?.click()}
                title="Load local file to compare"
                className="p-0.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        )}

        {/* Tile inspect mode active hint */}
        {tileInspectMode && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium shadow-md flex items-center gap-2 whitespace-nowrap">
            <Crosshair className="w-3.5 h-3.5" />
            <span>Click any tile on the map to inspect bytes &amp; geometry</span>
          </div>
        )}

        {/* Pre-render extent preview & zoom-range banner */}
        {!tileInspectMode &&
          !compareMode &&
          primaryArchive &&
          (isBelowMinZoom || isOutsideExtent || !archiveTilesReady) && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-md text-xs text-slate-800 dark:text-slate-100 flex items-center gap-2.5 whitespace-nowrap max-w-[calc(100%-6rem)]">
              {isBelowMinZoom ? (
                <>
                  <span className="text-amber-700 dark:text-amber-400 font-medium">
                    Tiles start at z{primaryArchive.header.minZoom}
                  </span>
                  <span className="text-slate-400 font-mono tabular-nums text-[11px] hidden sm:inline">
                    now z{cursorInfo.zoom.toFixed(1)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const target = primaryArchive.header.minZoom;
                      const h = primaryArchive.header;
                      mapRef.current?.flyTo({
                        center: [
                          h.centerLon || (h.minLon + h.maxLon) / 2,
                          h.centerLat || (h.minLat + h.maxLat) / 2,
                        ],
                        zoom: target,
                        duration: 600,
                      });
                    }}
                    className="h-6 px-2.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-medium cursor-pointer whitespace-nowrap"
                  >
                    Zoom to z{primaryArchive.header.minZoom}
                  </button>
                </>
              ) : isOutsideExtent ? (
                <>
                  <span className="font-medium">Outside archive extent</span>
                  <button
                    type="button"
                    onClick={fitArchiveBounds}
                    className="h-6 px-2.5 rounded-md bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-medium cursor-pointer whitespace-nowrap"
                  >
                    Fit extent
                  </button>
                </>
              ) : (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600 dark:text-blue-400 shrink-0" />
                  <span className="font-medium truncate">
                    Extent shown · loading tiles
                  </span>
                  <button
                    type="button"
                    onClick={fitArchiveBounds}
                    className="h-6 px-2 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium cursor-pointer whitespace-nowrap"
                  >
                    Fit
                  </button>
                </>
              )}
            </div>
          )}

        {/* Right Floating Map Controls */}
        <div className="absolute right-3.5 top-3.5 z-20 flex flex-col gap-2">
          {/* Zoom & Compass group */}
          <div className="flex flex-col rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-sm overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn({ duration: 220 })}
              aria-label="Zoom in"
              title="Zoom in"
              className="w-9 h-9 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut({ duration: 220 })}
              aria-label="Zoom out"
              title="Zoom out"
              className="w-9 h-9 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.easeTo({ bearing: 0, pitch: 0, duration: 350 })}
              aria-label="Reset bearing and tilt"
              title="Reset north & tilt"
              className="w-9 h-9 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Compass
                className="w-4 h-4 transition-transform duration-150"
                style={{ transform: `rotate(${-bearing}deg)` }}
              />
            </button>
          </div>

          {/* Inspection & View tools group */}
          <div className="flex flex-col rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-sm overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
            <button
              type="button"
              onClick={fitArchiveBounds}
              disabled={!primaryArchive}
              aria-label="Fit archive bounds"
              title="Fit to archive bounds"
              className="w-9 h-9 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Frame className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onToggleTileGrid}
              aria-label="Toggle tile coordinate grid"
              title="Toggle z/x/y tile grid"
              className={`w-9 h-9 flex items-center justify-center transition-colors cursor-pointer ${
                showTileGrid
                  ? 'bg-blue-600 text-white hover:bg-blue-700'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Grid2x2 className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onToggleTileInspectMode}
              aria-label="Toggle tile X-Ray click mode"
              title="Click map to inspect raw tile bytes & SVG"
              className={`w-9 h-9 flex items-center justify-center transition-colors cursor-pointer ${
                tileInspectMode
                  ? 'bg-blue-600 text-white hover:bg-blue-700'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Crosshair className="w-4 h-4" />
            </button>

            {hasBuildingLayer && (
              <button
                type="button"
                onClick={() => {
                  const next = !extrude3d;
                  onToggleExtrude3d();
                  mapRef.current?.easeTo({ pitch: next ? 52 : 0, duration: 450 });
                }}
                aria-label="Toggle 3D buildings"
                title="Toggle 3D building extrusion"
                className={`w-9 h-9 flex items-center justify-center transition-colors cursor-pointer ${
                  extrude3d || pitch > 10
                    ? 'bg-blue-600 text-white hover:bg-blue-700'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Box className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setJumpPopoverOpen((prev) => !prev);
                setBasemapPopoverOpen(false);
              }}
              aria-label="Jump to coordinates or tile"
              title="Jump to lat, lng or z/x/y"
              className={`w-9 h-9 flex items-center justify-center transition-colors cursor-pointer ${
                jumpPopoverOpen
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <MapPin className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setBasemapPopoverOpen((prev) => !prev);
                setJumpPopoverOpen(false);
              }}
              aria-label="Basemap and overlay settings"
              title="Basemap underlay & opacity"
              className={`w-9 h-9 flex items-center justify-center transition-colors cursor-pointer ${
                basemapPopoverOpen
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Layers className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Basemap & Opacity Popover */}
        {basemapPopoverOpen && (
          <div className="absolute right-14 top-48 z-30 w-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-xl p-3.5">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
              Reference Basemap
            </div>
            <div className="grid grid-cols-3 gap-1.5 mb-3">
              {BASEMAP_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onBasemapChange(opt.id)}
                  className={`px-2 py-2 rounded-lg text-left border transition-colors cursor-pointer ${
                    basemap === opt.id
                      ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <div className="text-xs font-medium">{opt.label}</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    {opt.description}
                  </div>
                </button>
              ))}
            </div>

            <div className="pt-2.5 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Archive Opacity
                </span>
                <span className="font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
                  {Math.round(overlayOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.05}
                value={overlayOpacity}
                onChange={(e) => onOpacityChange(parseFloat(e.target.value))}
                className="w-full accent-blue-600 cursor-pointer"
              />
            </div>

            <label className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs cursor-pointer">
              <span className="text-slate-700 dark:text-slate-300 font-medium">
                Show Bounds Outline
              </span>
              <input
                type="checkbox"
                checked={showBounds}
                onChange={onToggleBounds}
                className="rounded accent-blue-600 cursor-pointer"
              />
            </label>
          </div>
        )}

        {/* Jump to Coordinates / z/x/y Popover */}
        {jumpPopoverOpen && (
          <form
            onSubmit={handleJumpSubmit}
            className="absolute right-14 top-40 z-30 w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-xl p-3.5"
          >
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
              Go to Coordinate or Tile
            </div>
            <div className="flex items-center gap-1.5">
              <div className="flex-1 flex items-center h-8 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2">
                <Search className="w-3.5 h-3.5 text-slate-400 mr-1.5 shrink-0" />
                <input
                  type="text"
                  value={jumpText}
                  onChange={(e) => {
                    setJumpText(e.target.value);
                    setJumpError(null);
                  }}
                  placeholder="43.77, 11.25 or 12/2175/1493"
                  className="w-full bg-transparent text-[11px] font-mono text-slate-900 dark:text-slate-100 focus:outline-none"
                  autoFocus
                />
              </div>
              <button
                type="submit"
                className="h-8 px-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium cursor-pointer shrink-0"
              >
                Go
              </button>
            </div>
            {jumpError && (
              <p className="mt-1.5 text-[11px] text-rose-600 dark:text-rose-400">{jumpError}</p>
            )}
          </form>
        )}

        {/* Bottom-Center/Right Tabular Coordinate & Zoom Readout */}
        <button
          type="button"
          onClick={handleCopyCoords}
          title="Click to copy latitude, longitude"
          className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-20 px-3 py-1 rounded-md bg-white/88 dark:bg-slate-900/88 backdrop-blur-md border border-slate-200/80 dark:border-slate-700/80 shadow-sm text-[11px] font-mono tabular-nums text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-900 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap"
        >
          <span>z{cursorInfo.zoom.toFixed(2)}</span>
          <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
            |
          </span>
          <span>
            {formatCoord(cursorInfo.lat, true)}, {formatCoord(cursorInfo.lng, false)}
          </span>
          <span className="text-slate-300 dark:text-slate-600 hidden sm:inline" aria-hidden="true">
            |
          </span>
          <span className="hidden sm:inline text-slate-500 dark:text-slate-400">
            {(() => {
              const t = lngLatToTile(
                cursorInfo.lng,
                cursorInfo.lat,
                Math.max(0, Math.floor(cursorInfo.zoom))
              );
              return `${t.z}/${t.x}/${t.y}`;
            })()}
          </span>
          {copiedCoords ? (
            <Check className="w-3 h-3 text-emerald-600" />
          ) : (
            <Copy className="w-3 h-3 text-slate-400" />
          )}
        </button>

        {/* Full-canvas Drag & Drop overlay */}
        {isDragOver && (
          <div className="absolute inset-0 z-50 bg-blue-600/12 dark:bg-blue-500/18 backdrop-blur-sm border-2 border-dashed border-blue-600 m-3 rounded-2xl flex flex-col items-center justify-center pointer-events-none">
            <div className="w-14 h-14 rounded-2xl bg-blue-600 text-white shadow-lg flex items-center justify-center mb-3">
              <Upload className="w-7 h-7" />
            </div>
            <p className="text-base font-semibold text-slate-900 dark:text-white">
              Drop .pmtiles archive to inspect locally
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
              Reads byte ranges directly in your browser — zero file upload required
            </p>
          </div>
        )}
      </div>
    );
  }
);
MapCanvas.displayName = 'MapCanvas';
