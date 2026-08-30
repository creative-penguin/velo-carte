import { describe, expect, it } from 'vitest';

import { cumulativeDistances, totalAscentDescent } from './elevation';
import { lonLat } from './lonlat';

describe('cumulativeDistances', () => {
  it('starts at zero and is monotonically non-decreasing', () => {
    const points = [lonLat(0, 0), lonLat(0, 0.01), lonLat(0, 0.02)];
    const result = cumulativeDistances(points);
    expect(result[0]).toBe(0);
    expect(result[1]!).toBeGreaterThan(0);
    expect(result[2]!).toBeGreaterThan(result[1]!);
  });

  it('returns a single zero for one point', () => {
    expect(cumulativeDistances([lonLat(0, 0)])).toEqual([0]);
  });
});

describe('totalAscentDescent', () => {
  it('sums clean monotonic climbs and descents', () => {
    const { ascentM, descentM } = totalAscentDescent([100, 110, 120, 100], 2);
    expect(ascentM).toBeCloseTo(20, 5);
    expect(descentM).toBeCloseTo(20, 5);
  });

  it('filters out noise below the threshold', () => {
    // Small back-and-forth jitter under the 2m noise threshold should not accumulate.
    const { ascentM, descentM } = totalAscentDescent([100, 101, 100, 101, 100], 2);
    expect(ascentM).toBe(0);
    expect(descentM).toBe(0);
  });

  it('a lower threshold catches climbs a higher one would hide', () => {
    const profile = [100, 103, 100, 103, 100];
    const strict = totalAscentDescent(profile, 1);
    const loose = totalAscentDescent(profile, 5);
    expect(strict.ascentM).toBeGreaterThan(loose.ascentM);
  });

  it('returns zero for an empty or single-point profile', () => {
    expect(totalAscentDescent([])).toEqual({ ascentM: 0, descentM: 0 });
    expect(totalAscentDescent([50])).toEqual({ ascentM: 0, descentM: 0 });
  });
});
