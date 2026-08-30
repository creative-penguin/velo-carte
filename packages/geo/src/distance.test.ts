import { describe, expect, it } from 'vitest';

import {
  haversineM,
  bearingDeg,
  destinationPoint,
  distanceToSegmentM,
  nearestPointOnLine,
} from './distance';
import { lonLat } from './lonlat';

const PARIS = lonLat(2.3522, 48.8566);
const LONDON = lonLat(-0.1278, 51.5074);

describe('haversineM', () => {
  it('is zero for identical points', () => {
    expect(haversineM(PARIS, PARIS)).toBe(0);
  });

  it('matches the known Paris-London great-circle distance within 1%', () => {
    // Widely cited great-circle distance is ~344 km.
    const d = haversineM(PARIS, LONDON);
    expect(d).toBeGreaterThan(340_000);
    expect(d).toBeLessThan(348_000);
  });

  it('is symmetric', () => {
    expect(haversineM(PARIS, LONDON)).toBeCloseTo(haversineM(LONDON, PARIS), 6);
  });

  it('handles the antimeridian without a huge blow-up', () => {
    const west = lonLat(179.9, 0);
    const east = lonLat(-179.9, 0);
    const d = haversineM(west, east);
    // 0.2 degrees of longitude at the equator is roughly 22 km, not ~40,000 km.
    expect(d).toBeLessThan(30_000);
  });

  it('handles points at the poles', () => {
    const northPole = lonLat(0, 90);
    const otherNorthPole = lonLat(179, 90);
    expect(haversineM(northPole, otherNorthPole)).toBeCloseTo(0, 3);
  });
});

describe('bearingDeg', () => {
  it('is 0 for due north and 90 for due east', () => {
    const origin = lonLat(0, 0);
    expect(bearingDeg(origin, lonLat(0, 1))).toBeCloseTo(0, 6);
    expect(bearingDeg(origin, lonLat(1, 0))).toBeCloseTo(90, 0);
  });

  it('stays within [0, 360)', () => {
    const b = bearingDeg(LONDON, PARIS);
    expect(b).toBeGreaterThanOrEqual(0);
    expect(b).toBeLessThan(360);
  });
});

describe('destinationPoint', () => {
  it('round-trips with haversineM for a modest hop', () => {
    const dest = destinationPoint(PARIS, 10_000, 45);
    expect(haversineM(PARIS, dest)).toBeCloseTo(10_000, -1);
  });

  it('wraps correctly across the antimeridian', () => {
    const start = lonLat(179.99, 0);
    const dest = destinationPoint(start, 5_000, 90);
    expect(dest[0]).toBeLessThan(-179);
  });

  it('does not exceed the pole when heading due north from near it', () => {
    const start = lonLat(0, 89.99);
    const dest = destinationPoint(start, 2_000, 0);
    expect(dest[1]).toBeLessThanOrEqual(90);
  });
});

describe('distanceToSegmentM / nearestPointOnLine', () => {
  it('is ~0 for a point on the segment', () => {
    const a = lonLat(0, 0);
    const b = lonLat(0, 1);
    const mid = lonLat(0, 0.5);
    expect(distanceToSegmentM(mid, a, b)).toBeLessThan(1);
  });

  it('clamps to the nearest endpoint beyond the segment', () => {
    const a = lonLat(0, 0);
    const b = lonLat(0, 1);
    const beyond = lonLat(0, 2);
    expect(distanceToSegmentM(beyond, a, b)).toBeCloseTo(haversineM(beyond, b), -1);
  });

  it('nearestPointOnLine finds the correct segment and along-distance', () => {
    const line = [lonLat(0, 0), lonLat(0, 1), lonLat(0, 2)];
    const probe = lonLat(0.001, 1.5);
    const result = nearestPointOnLine(probe, line);
    expect(result.index).toBe(1);
    expect(result.alongDistanceM).toBeGreaterThan(haversineM(line[0]!, line[1]!) - 1);
    expect(result.distanceM).toBeLessThan(200);
  });

  it('handles a single-point line', () => {
    const only = lonLat(1, 1);
    const result = nearestPointOnLine(lonLat(1, 1.001), [only]);
    expect(result.index).toBe(0);
    expect(result.alongDistanceM).toBe(0);
  });

  it('throws for an empty line', () => {
    expect(() => nearestPointOnLine(lonLat(0, 0), [])).toThrow(RangeError);
  });

  it('handles a degenerate segment where both endpoints coincide', () => {
    const p = lonLat(1, 0);
    const a = lonLat(0, 0);
    expect(distanceToSegmentM(p, a, a)).toBeCloseTo(haversineM(p, a), 6);
  });

  it('does not divide by zero when the segment midpoint sits exactly at a pole', () => {
    const pole = lonLat(0, 90);
    const result = distanceToSegmentM(lonLat(0, 89), pole, pole);
    expect(Number.isFinite(result)).toBe(true);
  });

  it('nearestPointOnLine keeps the earlier best when a later segment is farther', () => {
    const line = [lonLat(0, 0), lonLat(0, 1), lonLat(10, 10)];
    const probe = lonLat(0, 0.1);
    const result = nearestPointOnLine(probe, line);
    expect(result.index).toBe(0);
  });
});
