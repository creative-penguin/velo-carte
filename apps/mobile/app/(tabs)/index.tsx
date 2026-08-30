import { haversineM, lonLat } from '@velo/geo';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

import { PlaceholderScreen } from '../../src/components/PlaceholderScreen';
import { formatDistance } from '../../src/lib/i18n/units';

// Paris and London city centres — a fixed, deliberately trivial calculation. Its only job is
// to prove @velo/geo resolves through Metro from a real screen (see docs/plans/phase-00-
// foundations.md "Risks"); Phase 4 replaces this with an actual route request.
const PARIS = lonLat(2.3522, 48.8566);
const LONDON = lonLat(-0.1278, 51.5074);

export default function PlanScreen(): ReactElement {
  const { t, i18n } = useTranslation(['common', 'planning']);
  const distance = formatDistance(haversineM(PARIS, LONDON), {
    locale: i18n.language,
    units: 'metric',
  });

  return (
    <PlaceholderScreen
      title={t('common:tabs.plan')}
      subtitle={`${t('common:comingSoon')}\n${t('planning:demo.distanceLabel', { distance })}`}
    />
  );
}
