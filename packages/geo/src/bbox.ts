import { type LonLat } from './lonlat';

/** `[minLon, minLat, maxLon, maxLat]`. Does not handle antimeridian-crossing sets specially. */
export function bboxOf(points: readonly LonLat[]): [number, number, number, number] {
  if (points.length === 0) {
    throw new RangeError('bboxOf: points must be non-empty');
  }

  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;

  for (const [lon, lat] of points) {
    if (lon < minLon) minLon = lon;
    if (lon > maxLon) maxLon = lon;
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
  }

  return [minLon, minLat, maxLon, maxLat];
}
