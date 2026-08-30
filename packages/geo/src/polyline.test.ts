import { describe, expect, it } from 'vitest';

import { encodePolyline, decodePolyline, type Coord2, type Coord3 } from './polyline';

// Deterministic PRNG (mulberry32) so the property test below is reproducible.
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('encodePolyline / decodePolyline', () => {
  it('matches the canonical Google polyline example', () => {
    // https://developers.google.com/maps/documentation/utilities/polylinealgorithm
    const coords: Coord2[] = [
      [-120.2, 38.5],
      [-120.95, 40.7],
      [-126.453, 43.252],
    ];
    const encoded = encodePolyline(coords, 5);
    expect(encoded).toBe('_p~iF~ps|U_ulLnnqC_mqNvxq`@');
  });

  it('round-trips 2-D coordinates', () => {
    const coords: Coord2[] = [
      [2.3522, 48.8566],
      [2.36, 48.86],
      [2.3, 48.9],
    ];
    const decoded = decodePolyline(encodePolyline(coords, 5), 5);
    decoded.forEach((point, i) => {
      expect(point[0]).toBeCloseTo(coords[i]![0], 5);
      expect(point[1]).toBeCloseTo(coords[i]![1], 5);
    });
  });

  it('round-trips 3-D coordinates (with elevation)', () => {
    const coords: Coord3[] = [
      [2.3522, 48.8566, 35.2],
      [2.36, 48.86, 41.75],
      [2.3, 48.9, 12.0],
    ];
    const decoded = decodePolyline(encodePolyline(coords, 5), 5, true);
    decoded.forEach((point, i) => {
      expect(point[0]).toBeCloseTo(coords[i]![0], 5);
      expect(point[1]).toBeCloseTo(coords[i]![1], 5);
      expect(point[2]).toBeCloseTo(coords[i]![2], 1);
    });
  });

  it('round-trips at precision 6', () => {
    const coords: Coord2[] = [
      [2.352212, 48.856614],
      [2.360001, 48.860099],
    ];
    const decoded = decodePolyline(encodePolyline(coords, 6), 6);
    decoded.forEach((point, i) => {
      expect(point[0]).toBeCloseTo(coords[i]![0], 6);
      expect(point[1]).toBeCloseTo(coords[i]![1], 6);
    });
  });

  it('handles an empty coordinate list', () => {
    expect(encodePolyline([])).toBe('');
    expect(decodePolyline('')).toEqual([]);
  });

  it('property: decode(encode(x)) is approximately x for many random tracks', () => {
    const rand = mulberry32(42);
    for (let trial = 0; trial < 200; trial++) {
      const length = 2 + Math.floor(rand() * 20);
      const withElevation = rand() > 0.5;
      const coords: Array<Coord2 | Coord3> = [];
      for (let i = 0; i < length; i++) {
        const lon = -180 + rand() * 360;
        const lat = -90 + rand() * 180;
        coords.push(withElevation ? [lon, lat, rand() * 3000 - 100] : [lon, lat]);
      }

      const decoded = decodePolyline(encodePolyline(coords, 5), 5, withElevation);
      decoded.forEach((point, i) => {
        const original = coords[i]!;
        expect(point[0]).toBeCloseTo(original[0], 4);
        expect(point[1]).toBeCloseTo(original[1], 4);
        if (withElevation) {
          expect(point[2]).toBeCloseTo((original as Coord3)[2], 1);
        }
      });
    }
  });
});
