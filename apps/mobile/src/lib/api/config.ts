import Constants from 'expo-constants';

const DEFAULT_API_BASE_URL = 'http://localhost:3000/v1';

export function getApiBaseUrl(): string {
  const extra: unknown = Constants.expoConfig?.extra;
  const fromExtra =
    extra && typeof extra === 'object' && 'apiBaseUrl' in extra ? extra.apiBaseUrl : undefined;

  return typeof fromExtra === 'string' && fromExtra.length > 0 ? fromExtra : DEFAULT_API_BASE_URL;
}
