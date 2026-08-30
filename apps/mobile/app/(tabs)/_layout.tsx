import { Tabs } from 'expo-router';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import type { ViewStyle } from 'react-native';

import { useTheme } from '../../src/theme';

export default function TabsLayout(): ReactElement {
  const { t } = useTranslation('common');
  const { colors } = useTheme();

  // `as` rather than `: ViewStyle` — RN's generated style types trip a false-positive
  // excess-property check on a direct literal annotation.
  const tabBarStyle = {
    backgroundColor: colors.surface,
    borderTopColor: colors.border,
  } as ViewStyle;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle,
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('tabs.plan') }} />
      <Tabs.Screen name="rides" options={{ title: t('tabs.rides') }} />
      <Tabs.Screen name="settings" options={{ title: t('tabs.settings') }} />
    </Tabs>
  );
}
