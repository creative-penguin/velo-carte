import { describe, expect, it } from '@jest/globals';

import de from './locales/de';
import en from './locales/en';
import fr from './locales/fr';

type Namespace = Record<string, unknown>;

function collectKeys(namespace: Namespace, prefix = ''): string[] {
  return Object.entries(namespace).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return collectKeys(value as Namespace, path);
    }
    return [path];
  });
}

function keysForLocale(locale: Record<string, Namespace>): string[] {
  return Object.entries(locale)
    .flatMap(([ns, keys]) => collectKeys(keys, ns))
    .sort();
}

describe('locale key parity (docs/I18N.md §3)', () => {
  const enKeys = keysForLocale(en);

  it('fr has exactly en’s key set', () => {
    expect(keysForLocale(fr)).toEqual(enKeys);
  });

  it('de has exactly en’s key set', () => {
    expect(keysForLocale(de)).toEqual(enKeys);
  });

  it('detects a removed key (proves the check is load-bearing)', () => {
    const broken = { ...fr, common: { ...fr.common, appName: undefined } };
    delete (broken.common as Record<string, unknown>).appName;
    expect(keysForLocale(broken)).not.toEqual(enKeys);
  });
});
