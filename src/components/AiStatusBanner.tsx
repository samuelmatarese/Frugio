import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { getAiStatus, type AiStatus } from '@/services/ai';
import { de } from '@/strings/de';

export function AiStatusBanner() {
  const [status, setStatus] = useState<AiStatus | null>(null);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    getAiStatus().then((result) => {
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
        <Text style={styles.title}>{de.aiStatus.connected}</Text>
        <Text style={styles.text}>{de.aiStatus.model(status.model)}</Text>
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
  banner: { borderRadius: 12, padding: 16, gap: 6 },
  neutral: { backgroundColor: '#EEF1F4', flexDirection: 'row', alignItems: 'center', gap: 10 },
  ok: { backgroundColor: '#DFF3E4' },
  error: { backgroundColor: '#FBE3E1' },
  title: { fontSize: 17, fontWeight: '600', color: '#1B1F23' },
  text: { fontSize: 15, color: '#1B1F23' },
  button: { alignSelf: 'flex-start', marginTop: 6, paddingVertical: 8, paddingHorizontal: 14, borderRadius: 8, backgroundColor: '#1B1F23' },
  buttonText: { color: '#FFFFFF', fontWeight: '600' },
});
