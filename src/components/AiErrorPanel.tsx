// Shown when the AI fails: the prototype never crashes because the AI is missing.

import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { AiError } from '@/services/ai';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

import { Button } from './ui';

export function aiErrorText(error: unknown): string {
  if (error instanceof AiError) {
    if (error.code === 'notConfigured') return de.ai.notConfiguredText;
    if (error.code === 'invalidResponse') return de.ai.invalidText;
  }
  return de.ai.unavailableText;
}

export function AiErrorPanel({
  error,
  onRetry,
  showManual = true,
}: {
  error: unknown;
  onRetry: () => void;
  showManual?: boolean;
}) {
  return (
    <View style={styles.panel} accessibilityRole="alert">
      <Text style={[typography.bodyStrong, { color: colors.tomato }]}>{de.ai.unavailableTitle}</Text>
      <Text style={[typography.bodySmall, { color: colors.ink }]}>{aiErrorText(error)}</Text>
      <View style={styles.row}>
        <Button label={de.common.retry} icon="refresh-cw" small onPress={onRetry} style={styles.flex} />
        {showManual && (
          <Button
            label={de.ai.manualCapture}
            icon="edit-3"
            variant="secondary"
            small
            style={styles.flex}
            onPress={() => router.replace('/capture/manual')}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.tomatoSoft, borderRadius: radius.lg, padding: space[4], gap: space[2] },
  row: { flexDirection: 'row', gap: space[2], marginTop: space[1] },
  flex: { flex: 1 },
});
