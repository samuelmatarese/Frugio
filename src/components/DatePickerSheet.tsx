// Calendar in a bottom sheet for the date field (Figma «06 · Manuell erfassen», «Icon/cal»).
// Plain React Native, no extra library.

import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { addDays, today as todayIso } from '@/domain';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

/** Days shown for a month, starting on Monday; null = empty cell. */
function monthGrid(year: number, month: number): (string | null)[] {
  const first = new Date(Date.UTC(year, month - 1, 1, 12));
  const offset = (first.getUTCDay() + 6) % 7; // Monday = 0
  const days = new Date(Date.UTC(year, month, 0, 12)).getUTCDate();
  const cells: (string | null)[] = Array.from({ length: offset }, () => null);
  for (let d = 1; d <= days; d += 1) cells.push(iso(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function DatePickerSheet({
  visible,
  value,
  onSelect,
  onClose,
}: {
  visible: boolean;
  value: string | null;
  onSelect: (isoDate: string) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const start = value ?? addDays(todayIso(), 7);
  const [month, setMonth] = useState({ y: Number(start.slice(0, 4)), m: Number(start.slice(5, 7)) });
  const today = todayIso();

  const shift = (delta: number) =>
    setMonth(({ y, m }) => {
      const index = y * 12 + (m - 1) + delta;
      return { y: Math.floor(index / 12), m: (index % 12) + 1 };
    });

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={de.common.close} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + space[4] }]}>
        <View style={styles.handle} />
        <View style={styles.monthRow}>
          <Pressable onPress={() => shift(-1)} hitSlop={12} accessibilityRole="button" accessibilityLabel={de.datePicker.previous}>
            <Feather name="chevron-left" size={24} color={colors.ink} />
          </Pressable>
          <Text style={[typography.bodyStrong, styles.monthTitle]}>{de.datePicker.month(month.y, month.m)}</Text>
          <Pressable onPress={() => shift(1)} hitSlop={12} accessibilityRole="button" accessibilityLabel={de.datePicker.next}>
            <Feather name="chevron-right" size={24} color={colors.ink} />
          </Pressable>
        </View>
        <View style={styles.grid}>
          {de.datePicker.weekdays.map((d) => (
            <Text key={d} style={[typography.caption, styles.weekday]}>
              {d}
            </Text>
          ))}
          {monthGrid(month.y, month.m).map((day, index) => {
            if (!day) return <View key={`empty-${index}`} style={styles.cell} />;
            const selected = day === value;
            const isToday = day === today;
            return (
              <Pressable
                key={day}
                onPress={() => {
                  onSelect(day);
                  onClose();
                }}
                accessibilityRole="button"
                accessibilityLabel={de.format.longDate(day)}
                accessibilityState={{ selected }}
                style={styles.cell}
              >
                <View style={[styles.day, isToday && styles.today, selected && styles.selected]}>
                  <Text style={[typography.label, { color: selected ? colors.onBasil : colors.ink }]}>
                    {Number(day.slice(8, 10))}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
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
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  monthTitle: { color: colors.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { width: `${100 / 7}%`, textAlign: 'center', color: colors.inkMuted, paddingBottom: space[2] },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 2 },
  day: { width: 40, height: 40, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  today: { borderWidth: 1, borderColor: colors.basil },
  selected: { backgroundColor: colors.basil },
});
