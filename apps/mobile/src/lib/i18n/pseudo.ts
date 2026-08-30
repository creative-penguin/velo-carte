/**
 * Dev-only pseudo-locale: accents every string (so untranslated English stands out against
 * translated text) and pads it ~35% longer (so tight layouts break in development, not in
 * German). See docs/I18N.md §3.
 */

const ACCENT_MAP: Record<string, string> = {
  a: 'à',
  b: 'ƀ',
  c: 'ç',
  d: 'ð',
  e: 'é',
  f: 'ƒ',
  g: 'ĝ',
  h: 'ĥ',
  i: 'î',
  j: 'ĵ',
  k: 'ķ',
  l: 'ł',
  m: 'ɱ',
  n: 'ñ',
  o: 'ô',
  p: 'þ',
  q: 'ǫ',
  r: 'ř',
  s: 'ş',
  t: 'ţ',
  u: 'û',
  v: 'ṽ',
  w: 'ŵ',
  x: 'ẋ',
  y: 'ý',
  z: 'ž',
};

function accentize(text: string): string {
  return text.replace(/[a-zA-Z]/g, (char) => {
    const lower = char.toLowerCase();
    const accented = ACCENT_MAP[lower] ?? char;
    return char === lower ? accented : accented.toUpperCase();
  });
}

function padLength(text: string): string {
  const padCount = Math.max(1, Math.ceil(text.length * 0.35));
  return text + '~'.repeat(padCount);
}

// ICU interpolation placeholders ({{name}}) and plural/format braces must survive untouched.
function transformString(value: string): string {
  const parts = value.split(/(\{\{.*?\}\})/g);
  const transformed = parts
    .map((part) => (part.startsWith('{{') ? part : accentize(part)))
    .join('');
  return `[${padLength(transformed)}]`;
}

type Namespace = Record<string, unknown>;

function transformValue(value: unknown): unknown {
  if (typeof value === 'string') {
    return transformString(value);
  }
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return transformNamespace(value as Namespace);
  }
  return value;
}

function transformNamespace(namespace: Namespace): Namespace {
  return Object.fromEntries(
    Object.entries(namespace).map(([key, value]) => [key, transformValue(value)]),
  );
}

export function pseudoLocale<T extends Record<string, Namespace>>(bundle: T): T {
  return Object.fromEntries(
    Object.entries(bundle).map(([ns, keys]) => [ns, transformNamespace(keys)]),
  ) as T;
}
