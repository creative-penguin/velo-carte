import { distanceToSegmentM } from './distance';
import { type LonLat } from './lonlat';

/** Ramer–Douglas–Peucker simplification; `toleranceM` is the perpendicular distance budget. */
export function simplifyDouglasPeucker(points: readonly LonLat[], toleranceM: number): LonLat[] {
  if (points.length <= 2) {
    return [...points];
  }

  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = true;
  keep[points.length - 1] = true;

  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [start, end] = stack.pop()!;
    if (end <= start + 1) {
      continue;
    }

    const a = points[start]!;
    const b = points[end]!;
    let maxDistanceM = -1;
    let maxIndex = -1;
    for (let i = start + 1; i < end; i++) {
      const d = distanceToSegmentM(points[i]!, a, b);
      if (d > maxDistanceM) {
        maxDistanceM = d;
        maxIndex = i;
      }
    }

    if (maxDistanceM > toleranceM) {
      keep[maxIndex] = true;
      stack.push([start, maxIndex]);
      stack.push([maxIndex, end]);
    }
  }

  return points.filter((_, i) => keep[i]);
}
