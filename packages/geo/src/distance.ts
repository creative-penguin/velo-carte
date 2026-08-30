import { type LonLat, lonLat } from './lonlat';

/** Mean earth radius, metres (IUGG). */
export const EARTH_RADIUS_M = 6_371_008.8;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/** Great-circle distance in metres, via the haversine formula. */
export function haversineM(a: LonLat, b: LonLat): number {
  const phi1 = toRad(a[1]);
  const phi2 = toRad(b[1]);
  const dPhi = toRad(b[1] - a[1]);
  const dLambda = toRad(b[0] - a[0]);

  const sinDPhi = Math.sin(dPhi / 2);
  const sinDLambda = Math.sin(dLambda / 2);
  const h = sinDPhi * sinDPhi + Math.cos(phi1) * Math.cos(phi2) * sinDLambda * sinDLambda;
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return EARTH_RADIUS_M * c;
}

/** Initial bearing from a to b, in degrees clockwise from true north, [0, 360). */
export function bearingDeg(a: LonLat, b: LonLat): number {
  const phi1 = toRad(a[1]);
  const phi2 = toRad(b[1]);
  const dLambda = toRad(b[0] - a[0]);

  const y = Math.sin(dLambda) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/** The point `distanceM` metres from `start` along initial bearing `bearingDegValue`. */
export function destinationPoint(
  start: LonLat,
  distanceM: number,
  bearingDegValue: number,
): LonLat {
  const delta = distanceM / EARTH_RADIUS_M;
  const theta = toRad(bearingDegValue);
  const phi1 = toRad(start[1]);
  const lambda1 = toRad(start[0]);

  const phi2 = Math.asin(
    Math.sin(phi1) * Math.cos(delta) + Math.cos(phi1) * Math.sin(delta) * Math.cos(theta),
  );
  const lambda2 =
    lambda1 +
    Math.atan2(
      Math.sin(theta) * Math.sin(delta) * Math.cos(phi1),
      Math.cos(delta) - Math.sin(phi1) * Math.sin(phi2),
    );

  // Normalise longitude to (-180, 180], which also handles antimeridian crossing.
  const lon = ((((toDeg(lambda2) + 540) % 360) + 360) % 360) - 180;
  const lat = toDeg(phi2);
  // Clamp for floating point overshoot exactly at the poles.
  const clampedLat = Math.min(90, Math.max(-90, lat));
  return lonLat(lon, clampedLat);
}

interface ProjectedPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * Local equirectangular projection around a segment's mean latitude, in metres.
 * Adequate for the short segments (routing edges, GPS traces) this package snaps against;
 * not intended for spans of more than a few kilometres.
 */
function projectLocal(point: LonLat, cosLat0: number): ProjectedPoint {
  return {
    x: toRad(point[0]) * cosLat0 * EARTH_RADIUS_M,
    y: toRad(point[1]) * EARTH_RADIUS_M,
  };
}

function unprojectLocal(p: ProjectedPoint, cosLat0: number): LonLat {
  const lat = toDeg(p.y / EARTH_RADIUS_M);
  const lon = toDeg(p.x / (EARTH_RADIUS_M * cosLat0));
  return lonLat(Math.min(180, Math.max(-180, lon)), Math.min(90, Math.max(-90, lat)));
}

export interface NearestOnSegment {
  point: LonLat;
  distanceM: number;
  /** Fraction along the segment [0, 1] where the nearest point falls. */
  t: number;
}

export function nearestPointOnSegment(p: LonLat, a: LonLat, b: LonLat): NearestOnSegment {
  // IEEE-754 double cosine of a finite argument is never exactly 0, so this is safe to
  // divide by; a segment averaging to a pole produces a very small (not zero) denominator.
  const cosLat0 = Math.cos(toRad((a[1] + b[1]) / 2));
  const pa = projectLocal(a, cosLat0);
  const pb = projectLocal(b, cosLat0);
  const pp = projectLocal(p, cosLat0);

  const abx = pb.x - pa.x;
  const aby = pb.y - pa.y;
  const lenSq = abx * abx + aby * aby;

  let t = lenSq === 0 ? 0 : ((pp.x - pa.x) * abx + (pp.y - pa.y) * aby) / lenSq;
  t = Math.max(0, Math.min(1, t));

  const nearest: ProjectedPoint = { x: pa.x + t * abx, y: pa.y + t * aby };
  const dx = pp.x - nearest.x;
  const dy = pp.y - nearest.y;

  return {
    point: unprojectLocal(nearest, cosLat0),
    distanceM: Math.sqrt(dx * dx + dy * dy),
    t,
  };
}

/** Shortest distance in metres from `p` to the segment `a`-`b`. */
export function distanceToSegmentM(p: LonLat, a: LonLat, b: LonLat): number {
  return nearestPointOnSegment(p, a, b).distanceM;
}

export interface NearestPointOnLine {
  point: LonLat;
  /** Index of the segment's start vertex (0-based) that the nearest point falls on. */
  index: number;
  /** Cumulative distance in metres from the line's start to the nearest point. */
  alongDistanceM: number;
  distanceM: number;
}

/** Snaps `p` onto a polyline, returning the nearest point, its segment and along-distance. */
export function nearestPointOnLine(p: LonLat, line: readonly LonLat[]): NearestPointOnLine {
  if (line.length === 0) {
    throw new RangeError('nearestPointOnLine: line must have at least one point');
  }
  const first = line[0]!;
  if (line.length === 1) {
    return { point: first, index: 0, alongDistanceM: 0, distanceM: haversineM(p, first) };
  }

  let best: NearestPointOnLine | undefined;
  let cumulativeM = 0;
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i]!;
    const b = line[i + 1]!;
    const segment = nearestPointOnSegment(p, a, b);
    const segmentLengthM = haversineM(a, b);
    const alongDistanceM = cumulativeM + segment.t * segmentLengthM;

    if (!best || segment.distanceM < best.distanceM) {
      best = { point: segment.point, index: i, alongDistanceM, distanceM: segment.distanceM };
    }
    cumulativeM += segmentLengthM;
  }
  return best!;
}
