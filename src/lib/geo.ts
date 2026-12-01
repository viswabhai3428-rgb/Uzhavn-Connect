import type { LatLngPoint } from '../types';

const EARTH_RADIUS_M = 6378137;

/**
 * Computes approximate geodesic polygon area on WGS84 sphere (in square metres).
 * Clearly marked as approximate map-derived area, not an official revenue survey.
 */
export function calculatePolygonArea(points: LatLngPoint[]): {
  sqMeters: number;
  acres: number;
  hectares: number;
} {
  if (points.length < 3) {
    return { sqMeters: 0, acres: 0, hectares: 0 };
  }

  const toRad = (deg: number) => (deg * Math.PI) / 180;
  let total = 0;

  for (let i = 0; i < points.length; i++) {
    const p1 = points[i];
    const p2 = points[(i + 1) % points.length];
    total +=
      toRad(p2.lng - p1.lng) *
      (2 + Math.sin(toRad(p1.lat)) + Math.sin(toRad(p2.lat)));
  }

  const sqMeters = Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
  const acres = sqMeters / 4046.8564224;
  const hectares = sqMeters / 10000;

  return {
    sqMeters: Math.round(sqMeters),
    acres: Number(acres.toFixed(2)),
    hectares: Number(hectares.toFixed(2)),
  };
}

export function formatCoords(lat: number, lng: number): string {
  return `${lat.toFixed(4)}°N, ${lng.toFixed(4)}°E`;
}
