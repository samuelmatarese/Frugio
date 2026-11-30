import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { getAi, type AiStatus } from '@/services/ai';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

export function AiStatusBanner() {
  const [status, setStatus] = useState<AiStatus | null>(null);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getAi().status().then((result) => {
      if (!cancelled) setStatus(result);
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const retry = () => {
    setStatus(null);
    setAttempt((n) => n + 1);
  };

  if (status === null) {
    return (
      <View style={[styles.banner, styles.neutral]}>
        <ActivityIndicator />
        <Text style={styles.text}>{de.aiStatus.checking}</Text>
      </View>
    );
  }

  if (status.ok) {
    return (
      <View style={[styles.banner, styles.ok]}>
        <Text style={styles.title}>{status.mock ? de.aiStatus.mock : de.aiStatus.connected}</Text>
        {!status.mock && <Text style={styles.text}>{de.aiStatus.model(status.model)}</Text>}
      </View>
    );
  }

  return (
    <View style={[styles.banner, styles.error]}>
      <Text style={styles.title}>{de.aiStatus.unavailable}</Text>
      {status.reason === 'notConfigured' && <Text style={styles.text}>{de.aiStatus.notConfigured}</Text>}
      <Pressable onPress={retry} style={styles.button} accessibilityRole="button">
        <Text style={styles.buttonText}>{de.aiStatus.retry}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { borderRadius: radius.lg, padding: space[4], gap: space[1], borderWidth: 1 },
  neutral: {
    backgroundColor: colors.surfaceRaised,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
  },
  ok: { backgroundColor: colors.basilSoft, borderColor: colors.basilSoft },
  error: { backgroundColor: colors.tomatoSoft, borderColor: colors.tomatoSoft },
  title: { ...typography.bodyStrong, color: colors.ink },
  text: { ...typography.bodySmall, color: colors.ink },
  button: {
    alignSelf: 'flex-start',
    marginTop: space[2],
    paddingVertical: space[2],
    paddingHorizontal: space[4],
    borderRadius: radius.pill,
    backgroundColor: colors.basil,
  },
  buttonText: { ...typography.label, color: colors.onBasil },
});
