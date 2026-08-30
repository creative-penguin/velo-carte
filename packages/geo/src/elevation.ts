import { haversineM } from './distance';
import { type LonLat } from './lonlat';

/** `result[i]` is the distance in metres from `points[0]` to `points[i]`. */
export function cumulativeDistances(points: readonly LonLat[]): number[] {
  const result = new Array<number>(points.length).fill(0);
  for (let i = 1; i < points.length; i++) {
    result[i] = result[i - 1]! + haversineM(points[i - 1]!, points[i]!);
  }
  return result;
}

export interface AscentDescent {
  ascentM: number;
  descentM: number;
}

/**
 * Sums ascent and descent from an elevation profile, ignoring moves smaller than
 * `noiseThresholdM`. Raw SRTM (or any DEM) elevation series are noisy enough that summing
 * every sample-to-sample delta produces absurd ascent totals; this anchors to the last
 * point that cleared the threshold instead.
 */
export function totalAscentDescent(
  elevationsM: readonly number[],
  noiseThresholdM = 2,
): AscentDescent {
  if (elevationsM.length === 0) {
    return { ascentM: 0, descentM: 0 };
  }

  let ascentM = 0;
  let descentM = 0;
  let anchor = elevationsM[0]!;

  for (let i = 1; i < elevationsM.length; i++) {
    const diff = elevationsM[i]! - anchor;
    if (Math.abs(diff) >= noiseThresholdM) {
      if (diff > 0) {
        ascentM += diff;
      } else {
        descentM += -diff;
      }
      anchor = elevationsM[i]!;
    }
  }

  return { ascentM, descentM };
}
