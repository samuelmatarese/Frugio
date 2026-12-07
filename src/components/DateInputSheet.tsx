// Date input in a bottom sheet (Nr. 11): type the date from the package or say it.
// Replaces the former label scanner and calendar: faster than a photo, no AI round trip needed.
// The phone's speech recognition (or Apertus, see menu) only turns speech into text; the date is
// read by parseEnteredDate in the app.

import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  addDays,
  checkEnteredDate,
  formatSwissDate,
  parseEnteredDate,
  today,
  type DateType,
  type EnteredDate,
} from '@/domain';
import { getDevSettings, type SpeechVariant } from '@/services/devSettings';
import { useSpeechCapture } from '@/services/speech';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

import { Icon } from './Icon';
import { Button, Chip, Notice, Segmented } from './ui';

const QUICK_DATES = [
  { days: 1, label: de.manual.quickTomorrow },
  { days: 3, label: de.manual.quick3Days },
  { days: 7, label: de.manual.quickWeek },
] as const;

export function DateInputSheet({
  visible,
  itemKey,
  title,
  value,
  applyLabel = de.dateInput.apply,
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
  onApply,
}: {
  variant: SpeechVariant;
  title?: string;
  value: { date: string | null; type: DateType };
  applyLabel: string;
  onApply: (entered: { date: string; type: DateType }) => void;
}) {
  const speech = useSpeechCapture(variant);
  const [text, setText] = useState(value.date ? formatSwissDate(value.date) : '');
  const [type, setType] = useState<DateType>(value.type);
  const listening = speech.state === 'listening';
  const transcribing = speech.state === 'transcribing';

  // While listening, the field shows what the phone hears.
  const shown = listening ? speech.transcript : text;
  const parsed: EnteredDate | null = parseEnteredDate(shown, today());
  const check = parsed ? checkEnteredDate(parsed.date, today()) : null;
  const usable = parsed !== null && (check === 'ok' || check === 'inPast');

  const takeText = (input: string) => {
    setText(input);
    const spokenType = parseEnteredDate(input, today())?.type;
    if (spokenType) setType(spokenType);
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
      <View style={styles.head}>
        <Text style={[typography.title, { color: colors.ink }]}>{de.dateInput.title}</Text>
        {title ? <Text style={[typography.bodySmall, styles.muted]}>{title}</Text> : null}
      </View>

      <Segmented
        options={[
          { value: 'useBy' as const, label: de.dateTypeStart.useBy },
          { value: 'bestBefore' as const, label: de.dateTypeStart.bestBefore },
        ]}
        value={type}
        onChange={setType}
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
            autoFocus={Platform.OS !== 'web'}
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

      <View style={styles.quickRow}>
        {QUICK_DATES.map((q) => {
          const date = addDays(today(), q.days);
          return (
            <Chip
              key={q.days}
              label={q.label}
              selected={parsed?.date === date}
              onPress={() => setText(formatSwissDate(date))}
            />
          );
        })}
      </View>

      <Button label={applyLabel} onPress={apply} disabled={!usable || listening || transcribing} />
    </>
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
  quickRow: { flexDirection: 'row', gap: space[2], flexWrap: 'wrap' },
});
