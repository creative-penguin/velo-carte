/**
 * Number/duration formatting over `Intl`, never hand-rolled. Units are a separate axis
 * from language: a British rider in France wants miles and a French UI (see docs/I18N.md §4).
 */

export type Units = 'metric' | 'imperial';

export interface FormatOptions {
  locale: string;
  units: Units;
}

const METRES_PER_MILE = 1609.344;
const METRES_PER_FOOT = 0.3048;
const MPS_TO_KMH = 3.6;
const MPS_TO_MPH = 2.2369362920544;

function unitFormat(
  locale: string,
  value: number,
  unit: string,
  maximumFractionDigits = 1,
): string {
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit,
    unitDisplay: 'short',
    maximumFractionDigits,
  }).format(value);
}

export function formatDistance(distanceM: number, { locale, units }: FormatOptions): string {
  if (units === 'imperial') {
    const miles = distanceM / METRES_PER_MILE;
    if (miles < 0.1) {
      return unitFormat(locale, distanceM / METRES_PER_FOOT, 'foot', 0);
    }
    return unitFormat(locale, miles, 'mile', miles < 10 ? 1 : 0);
  }

  const km = distanceM / 1000;
  if (km < 1) {
    return unitFormat(locale, distanceM, 'meter', 0);
  }
  return unitFormat(locale, km, 'kilometer', km < 10 ? 1 : 0);
}

export function formatSpeed(speedMps: number, { locale, units }: FormatOptions): string {
  return units === 'imperial'
    ? unitFormat(locale, speedMps * MPS_TO_MPH, 'mile-per-hour')
    : unitFormat(locale, speedMps * MPS_TO_KMH, 'kilometer-per-hour');
}

export function formatElevation(elevationM: number, { locale, units }: FormatOptions): string {
  return units === 'imperial'
    ? unitFormat(locale, elevationM / METRES_PER_FOOT, 'foot', 0)
    : unitFormat(locale, elevationM, 'meter', 0);
}

/** Abbreviated for the navigation ETA bar: "1 h 22", "1 Std. 22", "1 h 22". */
export function formatDuration(
  durationS: number,
  { locale }: Pick<FormatOptions, 'locale'>,
): string {
  const totalMinutes = Math.round(durationS / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) {
    return unitFormat(locale, minutes, 'minute', 0);
  }

  const hourPart = unitFormat(locale, hours, 'hour', 0);
  return `${hourPart} ${String(minutes).padStart(2, '0')}`;
}
