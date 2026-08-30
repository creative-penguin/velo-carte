export const typeScale = {
  caption: { fontSize: 12, lineHeight: 16 },
  body: { fontSize: 16, lineHeight: 22 },
  bodyStrong: { fontSize: 16, lineHeight: 22, fontWeight: '600' as const },
  title: { fontSize: 20, lineHeight: 26, fontWeight: '600' as const },
  headline: { fontSize: 28, lineHeight: 34, fontWeight: '700' as const },
} as const;

export type TypeScaleToken = keyof typeof typeScale;
