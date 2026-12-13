// Confirmation before a destructive action (removing an item, discarding a purchase).
// Built in the app instead of Alert.alert, because Alert does nothing in the web build the presentation shows.

import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

import { Button } from './ui';

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  visible: boolean;
  title: string;
  message?: string;
  /** The destructive action, e.g. «Entfernen». */
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={styles.center}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} accessibilityLabel={de.common.cancel} />
        <View style={styles.card} accessibilityRole="alert">
          <Text style={[typography.title, { color: colors.ink }]}>{title}</Text>
          {message ? <Text style={[typography.body, { color: colors.inkMuted }]}>{message}</Text> : null}
          <View style={styles.actions}>
            <Button label={confirmLabel} variant="danger" onPress={onConfirm} />
            <Button label={de.common.cancel} variant="neutral" onPress={onCancel} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', padding: space[6], backgroundColor: 'rgba(28, 38, 33, 0.4)' },
  card: { backgroundColor: colors.surfaceRaised, borderRadius: radius.lg, padding: 20, gap: 12 },
  actions: { gap: space[2], marginTop: space[2] },
});
