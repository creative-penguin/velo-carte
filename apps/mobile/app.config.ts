import type { ConfigContext, ExpoConfig } from 'expo/config';

const PROFILE = process.env.EAS_BUILD_PROFILE ?? 'development';

const BUNDLE_IDS: Record<string, string> = {
  development: 'app.velocarte.dev',
  preview: 'app.velocarte.staging',
  production: 'app.velocarte.prod',
};

const bundleId = BUNDLE_IDS[PROFILE] ?? BUNDLE_IDS.development!;

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Vélo Carte',
  slug: 'velo-carte',
  scheme: 'velocarte',
  version: '0.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  // Splash screen config moves to the expo-splash-screen plugin once real brand assets
  // exist; the placeholder assets in ./assets aren't worth wiring it up for yet.
  ios: {
    bundleIdentifier: bundleId,
    supportsTablet: false,
  },
  android: {
    package: bundleId,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#0B5D3B',
    },
  },
  web: {
    favicon: './assets/favicon.png',
  },
  plugins: ['expo-router', 'expo-localization', 'expo-secure-store', 'expo-sqlite'],
  experiments: { typedRoutes: true },
  extra: {
    // Falls back to the local dev-stack API when unset (see .env.example / CONTRIBUTING.md).
    apiBaseUrl: process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:3000/v1',
  },
});
