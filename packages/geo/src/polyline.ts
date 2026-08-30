/**
 * Google/GraphHopper-compatible encoded polyline codec.
 *
 * GraphHopper's routes carry 3-D geometry as `[lon, lat, elevationM]`; when it encodes
 * that as a polyline string it uses the standard lon/lat precision factor for the first
 * two dimensions and a fixed factor of 100 (centimetre resolution) for elevation. This
 * codec matches that convention so decoded elevation values line up with GraphHopper's.
 */

export type Coord2 = readonly [number, number];
export type Coord3 = readonly [number, number, number];

const ELEVATION_FACTOR = 1e2;

function precisionFactor(precision: 5 | 6): number {
  return precision === 5 ? 1e5 : 1e6;
}

function encodeSignedNumber(num: number): string {
  let sgnNum = num << 1;
  if (num < 0) {
    sgnNum = ~sgnNum;
  }
  return encodeUnsignedNumber(sgnNum);
}

function encodeUnsignedNumber(num: number): string {
  let output = '';
  let value = num;
  while (value >= 0x20) {
    output += String.fromCharCode((0x20 | (value & 0x1f)) + 63);
    value >>= 5;
  }
  output += String.fromCharCode(value + 63);
  return output;
}

export function encodePolyline(
  coordinates: readonly (Coord2 | Coord3)[],
  precision: 5 | 6 = 5,
): string {
  const factor = precisionFactor(precision);
  const hasElevation = coordinates.length > 0 && coordinates[0]!.length === 3;

  let output = '';
  let prevLat = 0;
  let prevLon = 0;
  let prevEle = 0;

  for (const coord of coordinates) {
    const lat = Math.round(coord[1] * factor);
    const lon = Math.round(coord[0] * factor);
    output += encodeSignedNumber(lat - prevLat);
    output += encodeSignedNumber(lon - prevLon);
    prevLat = lat;
    prevLon = lon;

    if (hasElevation) {
      const eleValue = (coord as Coord3)[2];
      const ele = Math.round(eleValue * ELEVATION_FACTOR);
      output += encodeSignedNumber(ele - prevEle);
      prevEle = ele;
    }
  }

  return output;
}

interface DecodeCursor {
  index: number;
}

function decodeSignedNumber(encoded: string, cursor: DecodeCursor): number {
  let result = 0;
  let shift = 0;
  let byte: number;
  do {
    byte = encoded.charCodeAt(cursor.index++) - 63;
    result |= (byte & 0x1f) << shift;
    shift += 5;
  } while (byte >= 0x20);
  return result & 1 ? ~(result >> 1) : result >> 1;
}

export function decodePolyline(
  encoded: string,
  precision: 5 | 6 = 5,
  hasElevation = false,
): Array<Coord2 | Coord3> {
  const factor = precisionFactor(precision);
  const coordinates: Array<Coord2 | Coord3> = [];
  const cursor: DecodeCursor = { index: 0 };

  let lat = 0;
  let lon = 0;
  let ele = 0;

  while (cursor.index < encoded.length) {
    lat += decodeSignedNumber(encoded, cursor);
    lon += decodeSignedNumber(encoded, cursor);

    if (hasElevation) {
      ele += decodeSignedNumber(encoded, cursor);
      coordinates.push([lon / factor, lat / factor, ele / ELEVATION_FACTOR]);
    } else {
      coordinates.push([lon / factor, lat / factor]);
    }
  }

  return coordinates;
}
