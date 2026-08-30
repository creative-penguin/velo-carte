import { describe, expect, it } from 'vitest';

import { lonLat, fromLatLon, lonOf, latOf } from './lonlat';

describe('lonLat', () => {
  it('accepts valid coordinates in [lon, lat] order', () => {
    const p = lonLat(2.3522, 48.8566);
    expect(lonOf(p)).toBeCloseTo(2.3522);
    expect(latOf(p)).toBeCloseTo(48.8566);
  });

  it('accepts the boundary values', () => {
    expect(() => lonLat(180, 90)).not.toThrow();
    expect(() => lonLat(-180, -90)).not.toThrow();
  });

  it.each([181, -181, NaN, Infinity, -Infinity])('rejects out-of-range longitude %s', (lon) => {
    expect(() => lonLat(lon, 0)).toThrow(RangeError);
  });

  it.each([91, -91, NaN, Infinity, -Infinity])('rejects out-of-range latitude %s', (lat) => {
    expect(() => lonLat(0, lat)).toThrow(RangeError);
  });

  it('fromLatLon flips the argument order and nothing else', () => {
    const viaLatLon = fromLatLon(48.8566, 2.3522);
    const viaLonLat = lonLat(2.3522, 48.8566);
    expect(viaLatLon).toEqual(viaLonLat);
  });
});
