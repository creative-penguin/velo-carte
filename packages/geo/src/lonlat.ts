/**
 * Coordinate order is GeoJSON order, always: [longitude, latitude].
 * This is the only branded coordinate type in the codebase; every function in this
 * package accepts and returns it so mis-ordered lat/lon becomes a compile error.
 */
export type LonLat = readonly [number, number] & { readonly __brand: 'LonLat' };

export function lonLat(lon: number, lat: number): LonLat {
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
    throw new RangeError(`Invalid longitude: ${lon}`);
  }
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    throw new RangeError(`Invalid latitude: ${lat}`);
  }
  return [lon, lat] as unknown as LonLat;
}

/** The only place order flips: call this when the source data is lat,lon (many upstream APIs are). */
export function fromLatLon(lat: number, lon: number): LonLat {
  return lonLat(lon, lat);
}

export function lonOf(point: LonLat): number {
  return point[0];
}

export function latOf(point: LonLat): number {
  return point[1];
}
