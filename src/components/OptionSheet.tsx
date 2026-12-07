// Bottom sheet with a list of chips to pick one option (category, storage location in «Manuell erfassen»).
// Choosing an option closes the sheet.

import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

import { Chip } from './ui';

export function OptionSheet<T extends string>({
  visible,
  title,
  options,
  value,
  note,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  options: { value: T; label: string }[];
  value: T | null;
  /** Short explanation under the options. */
  note?: string;
  onSelect: (value: T) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={de.common.close} />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space[4]) + space[2] }]}>
        <View style={styles.handle} />
        <Text style={[typography.title, { color: colors.ink }]}>{title}</Text>
        <View style={styles.chips} accessibilityRole="radiogroup">
          {options.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={option.value === value}
              onPress={() => {
                onSelect(option.value);
                onClose();
              }}
            />
          ))}
        </View>
        {note ? <Text style={[typography.caption, { color: colors.inkMuted }]}>{note}</Text> : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(28, 38, 33, 0.4)' },
  sheet: {
    backgroundColor: colors.surfaceRaised,
    borderTopLeftRadius: radius.lg + 8,
    borderTopRightRadius: radius.lg + 8,
    paddingHorizontal: 20,
    paddingTop: space[2],
    gap: space[4],
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
