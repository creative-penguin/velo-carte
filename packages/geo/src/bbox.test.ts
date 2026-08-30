import { describe, expect, it } from 'vitest';

import { bboxOf } from './bbox';
import { lonLat } from './lonlat';

describe('bboxOf', () => {
  it('computes the envelope of a set of points', () => {
    const points = [lonLat(2, 48), lonLat(-1, 51), lonLat(5, 45)];
    expect(bboxOf(points)).toEqual([-1, 45, 5, 51]);
  });

  it('handles a single point', () => {
    const p = lonLat(2, 48);
    expect(bboxOf([p])).toEqual([2, 48, 2, 48]);
  });

  it('throws on an empty list', () => {
    expect(() => bboxOf([])).toThrow(RangeError);
  });
});
