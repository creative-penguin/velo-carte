import { describe, expect, it } from '@jest/globals';

import { pseudoLocale } from './pseudo';

describe('pseudoLocale', () => {
  it('accents and lengthens string values by roughly 35%', () => {
    const input = { common: { appName: 'Save route' } };
    const output = pseudoLocale(input);
    const original = input.common.appName;
    const transformed = output.common.appName;

    expect(transformed).not.toBe(original);
    expect(transformed.length).toBeGreaterThan(original.length * 1.3);
  });

  it('recurses into nested namespaces', () => {
    const input = { planning: { preferenceSelector: { veloFirstLabel: 'Véloroute first' } } };
    const output = pseudoLocale(input);
    expect(output.planning.preferenceSelector.veloFirstLabel).not.toBe(
      input.planning.preferenceSelector.veloFirstLabel,
    );
  });

  it('leaves ICU interpolation placeholders untouched', () => {
    const input = { rides: { distanceLabel: '{{distance}} today' } };
    const output = pseudoLocale(input);
    expect(output.rides.distanceLabel).toContain('{{distance}}');
  });

  it('is a no-op on an empty namespace', () => {
    expect(pseudoLocale({ errors: {} })).toEqual({ errors: {} });
  });
});
