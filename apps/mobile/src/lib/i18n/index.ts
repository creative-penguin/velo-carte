import * as Localization from 'expo-localization';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import { createMMKV } from 'react-native-mmkv';

import de from './locales/de';
import en from './locales/en';
import fr from './locales/fr';
import { pseudoLocale } from './pseudo';

export const NAMESPACES = [
  'common',
  'planning',
  'navigation',
  'rides',
  'offline',
  'account',
  'errors',
  'units',
] as const;
export type Namespace = (typeof NAMESPACES)[number];

const storage = createMMKV({ id: 'velo-carte-i18n' });
const LOCALE_OVERRIDE_KEY = 'localeOverride';

/**
 * `en-XA`: a dev-only pseudo-locale (see pseudo.ts). Accented and ~35% longer so
 * untranslated strings and tight layouts surface in development instead of in German.
 */
const resources = {
  en,
  fr,
  de,
  ...(__DEV__ ? { 'en-XA': pseudoLocale(en) } : {}),
};

export function detectLocale(): string {
  const override = storage.getString(LOCALE_OVERRIDE_KEY);
  if (override) {
    return override;
  }
  const [best] = Localization.getLocales();
  return best?.languageCode ?? 'en';
}

/** Persists an explicit Settings override; pass null to fall back to the system locale. */
export function setLocaleOverride(locale: string | null): void {
  if (locale) {
    storage.set(LOCALE_OVERRIDE_KEY, locale);
  } else {
    storage.remove(LOCALE_OVERRIDE_KEY);
  }
  void i18next.changeLanguage(locale ?? detectLocale());
}

// A missing key for the active language renders the English fallback in production and
// throws in development, so gaps are loud where they are cheap to fix. Omitted entirely in
// production rather than set to a falsy value, since exactOptionalPropertyTypes forbids
// assigning `undefined` to these optional fields.
const missingKeyOptions = __DEV__
  ? {
      saveMissing: true,
      missingKeyHandler: (languages: readonly string[], namespace: string, key: string): void => {
        throw new Error(
          `Missing i18n key "${key}" in namespace "${namespace}" for [${languages.join(', ')}]`,
        );
      },
    }
  : {};

void i18next.use(initReactI18next).init({
  resources,
  lng: detectLocale(),
  // requested locale -> base language (de-AT -> de) -> en, per docs/I18N.md §2.
  fallbackLng: 'en',
  ns: [...NAMESPACES],
  defaultNS: 'common',
  interpolation: { escapeValue: false },
  returnEmptyString: false,
  ...missingKeyOptions,
});

export default i18next;
