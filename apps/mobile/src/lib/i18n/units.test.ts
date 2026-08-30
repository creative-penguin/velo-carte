import { describe, expect, it } from '@jest/globals';

import { formatDistance, formatDuration, formatElevation, formatSpeed } from './units';

describe('formatDistance', () => {
  it('formats metric distances in kilometres above 1km', () => {
    expect(formatDistance(42_300, { locale: 'en', units: 'metric' })).toMatch(/km/);
  });

  it('formats metric distances in metres below 1km', () => {
    expect(formatDistance(350, { locale: 'en', units: 'metric' })).toMatch(/m\b/);
  });

  it('formats imperial distances in miles', () => {
    expect(formatDistance(42_300, { locale: 'en', units: 'imperial' })).toMatch(/mi/);
  });

  it('varies by units independently of locale', () => {
    const metric = formatDistance(10_000, { locale: 'fr', units: 'metric' });
    const imperial = formatDistance(10_000, { locale: 'fr', units: 'imperial' });
    expect(metric).not.toBe(imperial);
  });

  it('varies by locale independently of units (decimal separator)', () => {
    const en = formatDistance(1_500, { locale: 'en', units: 'metric' });
    const de = formatDistance(1_500, { locale: 'de', units: 'metric' });
    expect(en).not.toBe(de);
  });
});

describe('formatSpeed', () => {
  it('formats metric speed in km/h', () => {
    expect(formatSpeed(5.2, { locale: 'de', units: 'metric' })).toMatch(/km/i);
  });

  it('formats imperial speed in mph', () => {
    expect(formatSpeed(5.2, { locale: 'en', units: 'imperial' })).toMatch(/mph|mi\/h/i);
  });
});

describe('formatElevation', () => {
  it('formats metric elevation in metres', () => {
    expect(formatElevation(1_240, { locale: 'en', units: 'metric' })).toMatch(/m\b/);
  });

  it('formats imperial elevation in feet', () => {
    expect(formatElevation(1_240, { locale: 'en', units: 'imperial' })).toMatch(/ft/);
  });
});

describe('formatDuration', () => {
  it('formats sub-hour durations as minutes only', () => {
    expect(formatDuration(1_500, { locale: 'en' })).toMatch(/25/);
  });

  it('formats hour-plus durations abbreviated as "H MM"', () => {
    const result = formatDuration(4_920, { locale: 'en' });
    expect(result).toMatch(/1/);
    expect(result).toMatch(/22/);
  });
});
