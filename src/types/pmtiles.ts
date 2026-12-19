import type { Header, TileType, Compression } from 'pmtiles';

export type BasemapId =
  | 'none'
  | 'ddb-light'
  | 'ddb-dark'
  | 'ddb-streets'
  | 'ddb-topo'
  | 'ddb-satellite';

export type InspectorTab = 'overview' | 'layers' | 'tiles' | 'metadata' | 'export';

export interface VectorLayerMetadata {
  id: string;
  description?: string;
  minzoom?: number;
  maxzoom?: number;
  fields: Record<string, string>;
}

export interface PMTilesMetadata {
  name?: string;
  description?: string;
  attribution?: string;
  version?: string;
  format?: string;
  type?: string;
  vector_layers?: VectorLayerMetadata[];
  tilestats?: {
    layerCount?: number;
    layers?: Array<{
      layer: string;
      count?: number;
      geometry?: string;
      attributeCount?: number;
      attributes?: Array<{
        attribute: string;
        type?: string;
        count?: number;
        values?: unknown[];
      }>;
    }>;
  };
  [key: string]: unknown;
}

export interface RangeRequestLog {
  id: number;
  timestamp: number;
  offset: number;
  length: number;
  durationMs: number;
  sourceType: 'remote' | 'local';
  section: 'header' | 'root-dir' | 'metadata' | 'leaf-dir' | 'tile-data' | 'unknown';
  status: 'ok' | 'aborted' | 'error';
  etag?: string;
  cacheControl?: string;
  error?: string;
}

export interface ArchiveInfo {
  key: string;
  displayName: string;
  sourceType: 'remote' | 'local';
  url?: string;
  fileSize?: number;
  header: Header;
  metadata: PMTilesMetadata;
  layers: LayerConfig[];
  tileType: TileType;
  tileCompression: Compression;
  internalCompression: Compression;
  loadedAt: number;
}

export interface LayerConfig {
  id: string;
  color: string;
  visible: boolean;
  description?: string;
  minzoom?: number;
  maxzoom?: number;
  fields: Record<string, string>;
  featureCount?: number;
  dominantGeometry?: string;
}

export interface InspectedTileLayer {
  name: string;
  extent: number;
  featureCount: number;
  points: number;
  lines: number;
  polygons: number;
  svgPaths: string[];
  pointCoords: Array<[number, number]>;
  color: string;
}

export interface InspectedTileResult {
  z: number;
  x: number;
  y: number;
  exists: boolean;
  compressedBytes: number;
  decompressedBytes: number;
  fetchDurationMs: number;
  tileType: 'vector' | 'raster' | 'unknown';
  compressionName: string;
  rasterUrl?: string;
  layers: InspectedTileLayer[];
  totalFeatures: number;
  extent: number;
  error?: string;
}

export interface SelectedFeature {
  layerId: string;
  sourceLayer?: string;
  color: string;
  geometryType: string;
  id?: string | number;
  properties: Record<string, unknown>;
  geojson: GeoJSON.Feature;
  lngLat: [number, number];
  tileCoord?: { z: number; x: number; y: number };
}

export interface SampleArchive {
  id: string;
  title: string;
  region: string;
  description: string;
  url: string;
  formatLabel: string;
  kind: 'basemap' | 'choropleth' | 'buildings';
}

export interface RecentArchive {
  url: string;
  name: string;
  lastOpened: number;
  tileCount?: number;
  format?: string;
}
