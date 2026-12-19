import type { LayerSpecification, SourceSpecification, StyleSpecification } from 'maplibre-gl';
import type { ArchiveInfo, BasemapId } from '../types/pmtiles';
import { isRasterTileType } from './pmtilesService';

export const BASEMAP_OPTIONS: Array<{
  id: BasemapId;
  label: string;
  description: string;
}> = [
  { id: 'none', label: 'None', description: 'Archive only' },
  { id: 'positron', label: 'Light', description: 'CARTO Positron' },
  { id: 'dark-matter', label: 'Dark', description: 'CARTO Dark Matter' },
  { id: 'osm', label: 'OSM', description: 'OpenStreetMap' },
];

export function getBasemapSource(basemap: BasemapId): SourceSpecification | null {
  switch (basemap) {
    case 'positron':
      return {
        type: 'raster',
        tiles: [
          'https://a.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
          'https://b.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
          'https://c.basemaps.cartocdn.com/light_all/{z}/{x}/{y}.png',
        ],
        tileSize: 256,
        attribution: '© OpenStreetMap · © CARTO',
      };
    case 'dark-matter':
      return {
        type: 'raster',
        tiles: [
          'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
          'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
          'https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
        ],
        tileSize: 256,
        attribution: '© OpenStreetMap · © CARTO',
      };
    case 'osm':
      return {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        attribution: '© OpenStreetMap contributors',
      };
    default:
      return null;
  }
}

export interface BuildStyleOptions {
  archive: ArchiveInfo | null;
  basemap: BasemapId;
  darkMode: boolean;
  overlayOpacity: number;
  showBounds: boolean;
  extrude3d: boolean;
  sourceIdPrefix?: string;
}

export function buildMapStyle(options: BuildStyleOptions): StyleSpecification {
  const {
    archive,
    basemap,
    darkMode,
    overlayOpacity,
    showBounds,
    extrude3d,
    sourceIdPrefix = 'pmtiles-src',
  } = options;

  const sources: Record<string, SourceSpecification> = {};
  const layers: LayerSpecification[] = [
    {
      id: 'canvas-background',
      type: 'background',
      paint: {
        'background-color': darkMode ? '#0b1120' : '#f1f5f9',
      },
    },
  ];

  // Optional basemap underlay
  const basemapSource = getBasemapSource(basemap);
  if (basemapSource) {
    sources['underlay-basemap'] = basemapSource;
    layers.push({
      id: 'underlay-basemap-layer',
      type: 'raster',
      source: 'underlay-basemap',
      paint: {
        'raster-opacity': basemap === 'none' ? 0 : 0.92,
      },
    });
  }

  if (archive) {
    const isRaster = isRasterTileType(archive.tileType);
    const srcId = sourceIdPrefix;

    sources[srcId] = {
      type: isRaster ? 'raster' : 'vector',
      url: `pmtiles://${archive.key}`,
      attribution: archive.metadata.attribution || '',
      ...(isRaster ? { tileSize: 256 } : {}),
    } as SourceSpecification;

    if (isRaster) {
      layers.push({
        id: `${srcId}-raster`,
        type: 'raster',
        source: srcId,
        paint: {
          'raster-opacity': overlayOpacity,
        },
      });
    } else {
      const hasBasemap = basemap !== 'none';

      for (const layer of archive.layers) {
        const lower = layer.id.toLowerCase();
        const vis = layer.visible ? 'visible' : 'none';
        const isEarthLike = lower === 'earth' || lower === 'land' || lower === 'mask';
        const isBuilding = lower.includes('building');
        const isWater = lower.includes('water') && !lower.includes('way');
        const isParkLike = lower.includes('landuse') || lower.includes('landcover') || lower.includes('park') || lower.includes('natural');
        const isRoadLike = lower.includes('road') || lower.includes('transport') || lower.includes('rail') || lower.includes('transit') || lower.includes('waterway') || lower.includes('boundar');

        // Fill polygons
        const baseFillOpacity = hasBasemap
          ? isEarthLike
            ? 0.08
            : isWater
              ? 0.42
              : isParkLike
                ? 0.25
                : isBuilding
                  ? 0.45
                  : 0.28
          : isEarthLike
            ? 0.14
            : isWater
              ? 0.34
              : isParkLike
                ? 0.24
                : isBuilding
                  ? 0.32
                  : 0.22;

        if (!isRoadLike) {
          layers.push({
            id: `${srcId}__${layer.id}__fill`,
            type: 'fill',
            source: srcId,
            'source-layer': layer.id,
            filter: ['==', ['geometry-type'], 'Polygon'],
            layout: { visibility: vis },
            paint: {
              'fill-color':
                isEarthLike && !hasBasemap
                  ? darkMode
                    ? '#1e293b'
                    : '#e2e8f0'
                  : layer.color,
              'fill-opacity': Math.max(0, Math.min(1, baseFillOpacity * overlayOpacity)),
            },
          });

          if (extrude3d && isBuilding) {
            layers.push({
              id: `${srcId}__${layer.id}__extrude`,
              type: 'fill-extrusion',
              source: srcId,
              'source-layer': layer.id,
              filter: ['==', ['geometry-type'], 'Polygon'],
              minzoom: 12,
              layout: { visibility: vis },
              paint: {
                'fill-extrusion-color': layer.color,
                'fill-extrusion-opacity': Math.min(0.88, 0.72 * overlayOpacity),
                'fill-extrusion-height': [
                  'coalesce',
                  ['to-number', ['get', 'height']],
                  ['*', ['coalesce', ['to-number', ['get', 'levels']], 3], 4],
                  10,
                ],
                'fill-extrusion-base': ['coalesce', ['to-number', ['get', 'min_height']], 0],
              },
            });
          }
        }

        // Outline for polygons
        if (!isRoadLike) {
          layers.push({
            id: `${srcId}__${layer.id}__outline`,
            type: 'line',
            source: srcId,
            'source-layer': layer.id,
            filter: ['==', ['geometry-type'], 'Polygon'],
            layout: {
              visibility: vis,
              'line-join': 'round',
              'line-cap': 'round',
            },
            paint: {
              'line-color': layer.color,
              'line-width': isBuilding ? 0.8 : isEarthLike ? 0.6 : 1.0,
              'line-opacity': (isEarthLike ? 0.35 : 0.72) * overlayOpacity,
            },
          });
        }

        // LineStrings
        layers.push({
          id: `${srcId}__${layer.id}__line`,
          type: 'line',
          source: srcId,
          'source-layer': layer.id,
          filter: ['==', ['geometry-type'], 'LineString'],
          layout: {
            visibility: vis,
            'line-join': 'round',
            'line-cap': 'round',
          },
          paint: {
            'line-color': layer.color,
            'line-width': isRoadLike
              ? ['interpolate', ['linear'], ['zoom'], 6, 0.6, 12, 1.4, 16, 3.2]
              : 1.5,
            'line-opacity': (isRoadLike ? 0.85 : 0.78) * overlayOpacity,
          },
        });

        // Points
        layers.push({
          id: `${srcId}__${layer.id}__point`,
          type: 'circle',
          source: srcId,
          'source-layer': layer.id,
          filter: ['==', ['geometry-type'], 'Point'],
          layout: { visibility: vis },
          paint: {
            'circle-color': layer.color,
            'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 2, 12, 4, 16, 5.5],
            'circle-opacity': 0.88 * overlayOpacity,
            'circle-stroke-color': darkMode ? '#0f172a' : '#ffffff',
            'circle-stroke-width': 1.2,
          },
        });
      }
    }

    // Archive bounds rectangle overlay (visible immediately from the 127-byte header)
    if (showBounds) {
      const h = archive.header;
      const west = Math.max(-180, Math.min(180, h.minLon));
      const east = Math.max(-180, Math.min(180, h.maxLon));
      const south = Math.max(-85, Math.min(85, h.minLat));
      const north = Math.max(-85, Math.min(85, h.maxLat));

      const spanLon = Math.max(0.0001, east - west);
      const spanLat = Math.max(0.0001, north - south);
      const tickLon = spanLon * 0.14;
      const tickLat = spanLat * 0.14;

      sources['archive-bounds'] = {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'Polygon',
            coordinates: [
              [
                [west, south],
                [east, south],
                [east, north],
                [west, north],
                [west, south],
              ],
            ],
          },
        },
      };

      sources['archive-bounds-corners'] = {
        type: 'geojson',
        data: {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'MultiLineString',
            coordinates: [
              [
                [west, north - tickLat],
                [west, north],
                [west + tickLon, north],
              ],
              [
                [east - tickLon, north],
                [east, north],
                [east, north - tickLat],
              ],
              [
                [east, south + tickLat],
                [east, south],
                [east - tickLon, south],
              ],
              [
                [west + tickLon, south],
                [west, south],
                [west, south + tickLat],
              ],
            ],
          },
        },
      };

      // Translucent fill shown prominently before tiles load / below minZoom, faded via setPaintProperty once rendered
      layers.push({
        id: 'archive-bounds-fill',
        type: 'fill',
        source: 'archive-bounds',
        paint: {
          'fill-color': darkMode ? '#3b82f6' : '#2563eb',
          'fill-opacity': 0.12,
        },
      });

      layers.push({
        id: 'archive-bounds-line',
        type: 'line',
        source: 'archive-bounds',
        paint: {
          'line-color': darkMode ? '#60a5fa' : '#2563eb',
          'line-width': 1.5,
          'line-dasharray': [4, 3],
          'line-opacity': 0.8,
        },
      });

      layers.push({
        id: 'archive-bounds-corners-line',
        type: 'line',
        source: 'archive-bounds-corners',
        paint: {
          'line-color': darkMode ? '#93c5fd' : '#1d4ed8',
          'line-width': 2.5,
          'line-opacity': 0.95,
        },
      });
    }
  }

  return {
    version: 8,
    sources,
    layers,
  };
}

export function buildExportableStyleJson(archive: ArchiveInfo, darkMode: boolean): string {
  const url = archive.url || `<YOUR_HOSTED_URL>/${archive.displayName}`;
  const isRaster = isRasterTileType(archive.tileType);
  const style: StyleSpecification = {
    version: 8,
    name: archive.displayName,
    sources: {
      archive: {
        type: isRaster ? 'raster' : 'vector',
        url: `pmtiles://${url}`,
        attribution: archive.metadata.attribution || '',
        ...(isRaster ? { tileSize: 256 } : {}),
      } as SourceSpecification,
    },
    layers: isRaster
      ? [
          {
            id: 'archive-raster',
            type: 'raster',
            source: 'archive',
          },
        ]
      : archive.layers
          .filter((l) => l.visible)
          .flatMap((layer) => [
            {
              id: `${layer.id}-fill`,
              type: 'fill' as const,
              source: 'archive',
              'source-layer': layer.id,
              filter: ['==', ['geometry-type'], 'Polygon'] as ['==', ['geometry-type'], 'Polygon'],
              paint: {
                'fill-color': layer.color,
                'fill-opacity': darkMode ? 0.25 : 0.2,
              },
            },
            {
              id: `${layer.id}-line`,
              type: 'line' as const,
              source: 'archive',
              'source-layer': layer.id,
              filter: ['!=', ['geometry-type'], 'Point'] as ['!=', ['geometry-type'], 'Point'],
              paint: {
                'line-color': layer.color,
                'line-width': 1.2,
              },
            },
          ]),
  };
  return JSON.stringify(style, null, 2);
}

export function buildCodeSnippets(archive: ArchiveInfo): {
  maplibre: string;
  leaflet: string;
  openlayers: string;
  cli: string;
} {
  const url = archive.url || `https://example.com/${archive.displayName}`;
  const isRaster = isRasterTileType(archive.tileType);

  const maplibre = `import maplibregl from 'maplibre-gl';
import { Protocol } from 'pmtiles';

const protocol = new Protocol();
maplibregl.addProtocol('pmtiles', protocol.tile);

const map = new maplibregl.Map({
  container: 'map',
  center: [${archive.header.centerLon.toFixed(4)}, ${archive.header.centerLat.toFixed(4)}],
  zoom: ${archive.header.centerZoom},
  style: {
    version: 8,
    sources: {
      data: {
        type: '${isRaster ? 'raster' : 'vector'}',
        url: 'pmtiles://${url}'
      }
    },
    layers: [${
      isRaster
        ? `\n      { id: 'raster', type: 'raster', source: 'data' }\n    `
        : archive.layers
            .slice(0, 3)
            .map(
              (l) =>
                `\n      { id: '${l.id}', type: 'line', source: 'data', 'source-layer': '${l.id}', paint: { 'line-color': '${l.color}' } }`
            )
            .join(',') + '\n    '
    }]
  }
});`;

  const leaflet = `import L from 'leaflet';
import * as pmtiles from 'pmtiles';
${
  isRaster
    ? `const map = L.map('map').setView([${archive.header.centerLat.toFixed(4)}, ${archive.header.centerLon.toFixed(4)}], ${archive.header.centerZoom});
pmtiles.leafletRasterLayer(new pmtiles.PMTiles('${url}')).addTo(map);`
    : `import * as protomapsL from 'protomaps-leaflet';

const map = L.map('map').setView([${archive.header.centerLat.toFixed(4)}, ${archive.header.centerLon.toFixed(4)}], ${archive.header.centerZoom});
protomapsL.leafletLayer({
  url: '${url}',
  flavor: 'light'
}).addTo(map);`
}`;

  const openlayers = `import Map from 'ol/Map';
import View from 'ol/View';
import { fromLonLat } from 'ol/proj';
${
  isRaster
    ? `import TileLayer from 'ol/layer/Tile';
import { PMTilesRasterSource } from 'ol-pmtiles';

new Map({
  target: 'map',
  layers: [new TileLayer({ source: new PMTilesRasterSource({ url: '${url}' }) })],
  view: new View({ center: fromLonLat([${archive.header.centerLon.toFixed(4)}, ${archive.header.centerLat.toFixed(4)}]), zoom: ${archive.header.centerZoom} })
});`
    : `import VectorTileLayer from 'ol/layer/VectorTile';
import { PMTilesVectorSource } from 'ol-pmtiles';

new Map({
  target: 'map',
  layers: [new VectorTileLayer({ source: new PMTilesVectorSource({ url: '${url}' }) })],
  view: new View({ center: fromLonLat([${archive.header.centerLon.toFixed(4)}, ${archive.header.centerLat.toFixed(4)}]), zoom: ${archive.header.centerZoom} })
});`
}`;

  const cli = `# Inspect header & metadata
pmtiles show "${url}"

# Verify archive structure & clustering
pmtiles verify "${url}"

# Extract a regional subset
pmtiles extract "${url}" subset.pmtiles \\
  --bbox=${archive.header.minLon.toFixed(4)},${archive.header.minLat.toFixed(4)},${archive.header.maxLon.toFixed(4)},${archive.header.maxLat.toFixed(4)} \\
  --maxzoom=${archive.header.maxZoom}`;

  return { maplibre, leaflet, openlayers, cli };
}
