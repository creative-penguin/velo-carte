import { describe, expect, it } from 'vitest';

import { lonLat } from './lonlat';
import { simplifyDouglasPeucker } from './simplify';

describe('simplifyDouglasPeucker', () => {
  it('keeps a nearly straight line to two points', () => {
    const line = [lonLat(0, 0), lonLat(0, 0.5), lonLat(0, 1)];
    const simplified = simplifyDouglasPeucker(line, 50);
    expect(simplified).toEqual([line[0], line[2]]);
  });

  it('keeps a point that deviates beyond the tolerance', () => {
    const line = [lonLat(0, 0), lonLat(0.01, 0.5), lonLat(0, 1)];
    const simplified = simplifyDouglasPeucker(line, 10);
    expect(simplified.length).toBe(3);
  });

  it('is a no-op for two points or fewer', () => {
    const two = [lonLat(0, 0), lonLat(1, 1)];
    expect(simplifyDouglasPeucker(two, 100)).toEqual(two);
    const one = [lonLat(0, 0)];
    expect(simplifyDouglasPeucker(one, 100)).toEqual(one);
  });

  it('always keeps the first and last point', () => {
    const line = Array.from({ length: 50 }, (_, i) => lonLat(0, i * 0.001));
    const simplified = simplifyDouglasPeucker(line, 1_000_000);
    expect(simplified[0]).toEqual(line[0]);
    expect(simplified.at(-1)).toEqual(line.at(-1));
  });
});
