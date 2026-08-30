import type { ReactElement } from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';

import { useTheme } from '../theme';

interface PlaceholderScreenProps {
  title: string;
  subtitle: string;
}

export function PlaceholderScreen({ title, subtitle }: PlaceholderScreenProps): ReactElement {
  const { colors, spacing, typeScale } = useTheme();

  // `as` rather than `: TextStyle` — RN's generated style types trip a false-positive
  // excess-property check on a direct literal annotation.
  const titleStyle = { ...typeScale.headline, color: colors.text } as TextStyle;
  const subtitleStyle = {
    ...typeScale.body,
    color: colors.textMuted,
    marginTop: spacing.sm,
  } as TextStyle;

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: colors.background, paddingHorizontal: spacing.lg },
      ]}
    >
      <Text style={titleStyle}>{title}</Text>
      <Text style={subtitleStyle}>{subtitle}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'flex-start', justifyContent: 'center' },
});
