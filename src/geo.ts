export interface GeoBounds {
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

interface GeoJsonGeometry {
  type: string;
  coordinates: unknown;
}

interface GeoJsonFeature {
  properties?: { uf?: unknown } | null;
  geometry?: GeoJsonGeometry | null;
}

interface GeoJsonFeatureCollection {
  features?: GeoJsonFeature[];
}

function visitPoints(value: unknown, onPoint: (lng: number, lat: number) => void): void {
  if (!Array.isArray(value)) return;

  if (typeof value[0] === 'number' && typeof value[1] === 'number') {
    onPoint(value[0], value[1]);
    return;
  }

  for (const item of value) visitPoints(item, onPoint);
}

/** Caixa envolvente de qualquer geometria GeoJSON, ou null se não houver pontos. */
export function boundsFromCoordinates(coordinates: unknown): GeoBounds | null {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  visitPoints(coordinates, (lng, lat) => {
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  });

  if (!Number.isFinite(minLng) || !Number.isFinite(minLat)) return null;
  return { minLng, minLat, maxLng, maxLat };
}

/** Limites de cada UF a partir da malha estadual do IBGE. */
export function boundsByUf(geojson: unknown): Map<string, GeoBounds> {
  const bounds = new Map<string, GeoBounds>();
  const features = (geojson as GeoJsonFeatureCollection | null)?.features;
  if (!Array.isArray(features)) return bounds;

  for (const feature of features) {
    const uf = feature.properties?.uf;
    const box = feature.geometry ? boundsFromCoordinates(feature.geometry.coordinates) : null;
    if (typeof uf === 'string' && box) bounds.set(uf, box);
  }

  return bounds;
}
