import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { PlaceholderScreen } from '../../src/components/PlaceholderScreen';

export default function RidesScreen(): ReactElement {
  const { t } = useTranslation('common');
  return <PlaceholderScreen title={t('tabs.rides')} subtitle={t('comingSoon')} />;
}
