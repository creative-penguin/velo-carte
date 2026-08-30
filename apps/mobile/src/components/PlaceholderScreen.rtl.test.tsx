import { describe, expect, it } from '@jest/globals';
import { render } from '@testing-library/react-native';
import { I18nManager } from 'react-native';

import { ThemeProvider } from '../theme';

import { PlaceholderScreen } from './PlaceholderScreen';

// RTL smoke test (docs/I18N.md §7): no RTL locale ships in v1, but forcing RTL here for free
// catches a left/right layout property creeping in before it needs a full audit.
describe('PlaceholderScreen under a forced RTL layout direction', () => {
  it('renders without crashing', async () => {
    const original = I18nManager.isRTL;
    I18nManager.forceRTL(true);

    try {
      const { getByText } = await render(
        <ThemeProvider>
          <PlaceholderScreen title="Itinéraire" subtitle="À bientôt" />
        </ThemeProvider>,
      );
      expect(getByText('Itinéraire')).toBeTruthy();
      expect(getByText('À bientôt')).toBeTruthy();
    } finally {
      I18nManager.forceRTL(original);
    }
  });
});
