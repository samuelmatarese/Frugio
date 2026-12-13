// Date input in a bottom sheet (Nr. 11): pick the date in the calendar, type it or say it.
// Replaces the former label scanner: faster than a photo, no AI round trip needed.
// The phone's speech recognition (or Apertus, see menu) only turns speech into text; the date is
// read by parseEnteredDate in the app.

import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  addDays,
  type RecognizedProduct,
  checkEnteredDate,
  monthGrid,
  monthOf,
  formatSwissDate,
  parseEnteredDate,
  shiftMonth,
  today,
  type DateType,
  type EnteredDate,
} from '@/domain';
import { getDevSettings, type SpeechVariant } from '@/services/devSettings';
import { useSpeechCapture } from '@/services/speech';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

import { Icon } from './Icon';
import { ProductIllustration } from './ProductIllustration';
import { Button, Notice, Segmented } from './ui';

export function DateInputSheet({
  visible,
  itemKey,
  title,
  value,
  applyLabel = de.dateInput.apply,
  product,
  onApply,
  onClose,
}: {
  visible: boolean;
  /** Changes when the sheet moves on to another product: the field starts empty again. */
  itemKey?: string;
  /** Product name (and progress) shown above the field. */
  title?: string;
  value: { date: string | null; type: DateType };
  applyLabel?: string;
  /** The product's picture next to its name, so it is recognised at a glance. */
  product?: Pick<RecognizedProduct, 'name' | 'category'>;
  /** Called with the entered date; the caller closes the sheet or moves on to the next product. */
  onApply: (entered: { date: string; type: DateType }) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [variant, setVariant] = useState<SpeechVariant | null>(null);
  useEffect(() => {
    getDevSettings().then((s) => setVariant(s.speechVariant));
  }, []);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={de.common.close} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space[4]) + space[2] }]}>
          <View style={styles.handle} />
          {visible && variant && (
            <Content
              key={itemKey}
              variant={variant}
              title={title}
              value={value}
              applyLabel={applyLabel}
              product={product}
              onApply={onApply}
            />
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Content({
  variant,
  title,
  value,
  applyLabel,
  product,
  onApply,
}: {
  variant: SpeechVariant;
  title?: string;
  value: { date: string | null; type: DateType };
  applyLabel: string;
  product?: Pick<RecognizedProduct, 'name' | 'category'>;
  onApply: (entered: { date: string; type: DateType }) => void;
}) {
  const speech = useSpeechCapture(variant);
  const [text, setText] = useState(value.date ? formatSwissDate(value.date) : '');
  const [type, setType] = useState<DateType>(value.type);
  // ASSUMPTION: without a date yet, the calendar opens on the month one week from now, because most
  // fresh products expire within days. Not stated in a requirement.
  const [month, setMonth] = useState(monthOf(value.date ?? addDays(today(), 7)));
  const listening = speech.state === 'listening';
  const transcribing = speech.state === 'transcribing';

  // While listening, the field shows what the phone hears.
  const shown = listening ? speech.transcript : text;
  const parsed: EnteredDate | null = parseEnteredDate(shown, today());
  const check = parsed ? checkEnteredDate(parsed.date, today()) : null;
  const usable = parsed !== null && (check === 'ok' || check === 'inPast');

  const takeText = (input: string) => {
    setText(input);
    const entered = parseEnteredDate(input, today());
    if (entered?.type) setType(entered.type);
    // The calendar follows a typed or spoken date.
    if (entered) setMonth(monthOf(entered.date));
  };

  const toggleMic = async () => {
    if (listening) {
      const heard = await speech.stop();
      if (heard) takeText(heard);
    } else if (speech.state === 'idle') {
      await speech.start();
    }
  };

  const apply = () => {
    if (!parsed || !usable) return;
    onApply({ date: parsed.date, type });
  };

  const message =
    speech.problem === 'permissionDenied'
      ? de.dateInput.micDenied
      : speech.problem === 'unavailable' || speech.problem === 'ai'
        ? de.dateInput.micUnavailable
        : speech.problem === 'notUnderstood'
          ? de.dateInput.notHeard
          : null;

  return (
    <>
      <View style={styles.headRow}>
        {product ? <ProductIllustration product={product} highlightCritical /> : null}
        <View style={[styles.head, styles.flex]}>
          <Text style={[typography.title, { color: colors.ink }]}>{de.dateInput.title}</Text>
          {title ? <Text style={[typography.bodySmall, styles.muted]}>{title}</Text> : null}
        </View>
      </View>

      <Segmented
        options={[
          { value: 'useBy' as const, label: de.dateTypeStart.useBy },
          { value: 'bestBefore' as const, label: de.dateTypeStart.bestBefore },
        ]}
        value={type}
        onChange={setType}
      />

      <Calendar
        year={month.year}
        month={month.month}
        selected={parsed && usable ? parsed.date : null}
        onShift={(delta) => setMonth((m) => shiftMonth(m, delta))}
        onSelect={(date) => setText(formatSwissDate(date))}
      />

      <View style={styles.inputRow}>
        <View style={[styles.input, styles.flex]}>
          <Icon name="cal" size={20} />
          <TextInput
            value={shown}
            onChangeText={takeText}
            editable={!listening && !transcribing}
            placeholder={listening ? de.dateInput.listening : de.dateInput.placeholder}
            placeholderTextColor={colors.inkMuted}
            keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default'}
            returnKeyType="done"
            onSubmitEditing={apply}
            accessibilityLabel={de.dateInput.title}
            style={[typography.body, styles.inputText]}
          />
        </View>
        <Pressable
          onPress={toggleMic}
          disabled={transcribing}
          accessibilityRole="button"
          accessibilityLabel={listening ? de.dateInput.stopMic : de.dateInput.startMic}
          style={[styles.mic, listening && styles.micActive]}
        >
          <Icon name="mic" size={22} color={listening ? colors.onBasil : colors.ink} />
        </Pressable>
      </View>

      <Text style={[typography.caption, parsed && !usable ? styles.error : styles.muted]}>
        {transcribing
          ? de.dateInput.transcribing
          : parsed
            ? check === 'tooFarAhead'
              ? de.dateInput.tooFarAhead
              : check === 'invalid'
                ? de.dateInput.notUnderstood
                : de.format.longDate(parsed.date)
            : shown.trim()
              ? de.dateInput.notUnderstood
              : de.dateInput.hint}
      </Text>
      {check === 'inPast' && <Notice text={de.dateInput.inPast} />}
      {message && <Notice text={message} />}

      <Button label={applyLabel} onPress={apply} disabled={!usable || listening || transcribing} />
    </>
  );
}

function Calendar({
  year,
  month,
  selected,
  onShift,
  onSelect,
}: {
  year: number;
  month: number;
  selected: string | null;
  onShift: (delta: number) => void;
  onSelect: (isoDate: string) => void;
}) {
  const todayIso = today();
  return (
    <View>
      <View style={styles.monthRow}>
        <Pressable
          onPress={() => onShift(-1)}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={de.dateInput.previousMonth}
          style={styles.monthButton}
        >
          <Icon name="back" size={20} />
        </Pressable>
        <Text style={[typography.bodyStrong, { color: colors.ink }]}>{de.dateInput.month(year, month)}</Text>
        <Pressable
          onPress={() => onShift(1)}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={de.dateInput.nextMonth}
          style={styles.monthButton}
        >
          <Icon name="chev" size={20} />
        </Pressable>
      </View>
      <View style={styles.grid}>
        {de.dateInput.weekdays.map((d) => (
          <Text key={d} style={[typography.caption, styles.weekday]}>
            {d}
          </Text>
        ))}
        {monthGrid(year, month).map((day, index) => {
          if (!day) return <View key={`empty-${index}`} style={styles.cell} />;
          const isSelected = day === selected;
          const isToday = day === todayIso;
          // Past days stay selectable: the sheet accepts them with the «schon vorbei» notice.
          // Days the sheet would refuse (more than 3 years ahead) are disabled.
          const check = checkEnteredDate(day, todayIso);
          const disabled = check === 'tooFarAhead';
          const muted = check === 'inPast' || disabled;
          return (
            <Pressable
              key={day}
              onPress={() => onSelect(day)}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityLabel={de.format.longDate(day)}
              accessibilityState={{ selected: isSelected, disabled }}
              style={[styles.cell, disabled && styles.cellDisabled]}
            >
              <View style={[styles.day, isToday && styles.today, isSelected && styles.selected]}>
                <Text
                  style={[
                    typography.label,
                    { color: isSelected ? colors.onBasil : muted ? colors.inkMuted : colors.ink },
                  ]}
                >
                  {Number(day.slice(8, 10))}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  muted: { color: colors.inkMuted },
  error: { color: colors.tomato },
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
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  head: { gap: 2 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.inkMuted,
    borderRadius: radius.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  inputText: { flex: 1, color: colors.ink, padding: 0 },
  mic: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micActive: { backgroundColor: colors.basil, borderColor: colors.basil },
  monthRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: space[2] },
  monthButton: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { width: `${100 / 7}%`, textAlign: 'center', color: colors.inkMuted, paddingBottom: 4 },
  cell: { width: `${100 / 7}%`, alignItems: 'center', paddingVertical: 1 },
  cellDisabled: { opacity: 0.4 },
  day: { width: 38, height: 38, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  today: { borderWidth: 1, borderColor: colors.basil },
  selected: { backgroundColor: colors.basil },
});
