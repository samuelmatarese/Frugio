// Purchase by voice (Phase 5, Nr. 2, 9): speak or type → recognizeProducts (text) → review screen.

import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AiErrorPanel } from '@/components/AiErrorPanel';
import { Button, Card, Field, Header, Input, Notice, Screen } from '@/components/ui';
import { today } from '@/domain';
import { getAi } from '@/services/ai';
import { buildReviewItems } from '@/services/capture';
import { getDevSettings, type SpeechVariant } from '@/services/devSettings';
import { useSpeechCapture } from '@/services/speech';
import { useReviewDraft } from '@/state/ReviewDraft';
import { de } from '@/strings/de';
import { colors, space, typography } from '@/theme';

export default function VoiceScreen() {
  const [variant, setVariant] = useState<SpeechVariant | null>(null);

  useEffect(() => {
    getDevSettings().then((s) => setVariant(s.speechVariant));
  }, []);

  if (!variant) return <Screen>{null}</Screen>;
  return <VoiceCapture variant={variant} />;
}

function VoiceCapture({ variant }: { variant: SpeechVariant }) {
  const speech = useSpeechCapture(variant);
  const draft = useReviewDraft();
  const [evaluating, setEvaluating] = useState(false);
  const [evalError, setEvalError] = useState<unknown>(null);

  const evaluate = async (text: string) => {
    if (!text.trim()) return;
    setEvaluating(true);
    setEvalError(null);
    try {
      const result = await getAi().recognizeProducts({ text });
      const items = await buildReviewItems(result, today());
      draft.start({ captureMethod: 'voice', items });
      router.replace('/capture/review');
    } catch (error) {
      setEvalError(error);
      setEvaluating(false);
    }
  };

  // Demo without microphone: behaves as if the example sentence had been heard.
  const useExample = () => {
    speech.setTranscript(de.voice.exampleSentence);
    evaluate(de.voice.exampleSentence);
  };

  const toggle = async () => {
    if (speech.state === 'listening') {
      const text = await speech.stop();
      if (text) await evaluate(text);
    } else if (speech.state === 'idle') {
      await speech.start();
    }
  };

  const listening = speech.state === 'listening';
  const busy = speech.state === 'transcribing' || evaluating;
  const problemText =
    speech.problem === 'permissionDenied'
      ? de.voice.permissionDenied
      : speech.problem === 'unavailable'
        ? de.voice.unavailable
        : speech.problem === 'notUnderstood'
          ? de.voice.notUnderstood
          : null;

  return (
    <Screen edges={['top', 'bottom']}>
      <Header title={de.voice.title} subtitle={de.voice.hint} onBack />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {speech.usedFallbackLocale && <Notice text={de.voice.localeMissing} tone="neutral" icon="info" />}

          <Card>
            <Field label={speech.transcript ? de.voice.transcript : de.voice.typeInstead}>
              <Input
                value={speech.transcript}
                onChangeText={speech.setTranscript}
                placeholder={de.voice.textPlaceholder}
                multiline
                editable={!listening && !busy}
                style={styles.textArea}
              />
            </Field>
            <Button
              label={de.voice.evaluate}
              icon="check"
              variant="secondary"
              small
              disabled={!speech.transcript.trim() || listening || busy}
              onPress={() => evaluate(speech.transcript)}
            />
          </Card>

          {problemText && <Notice text={problemText} />}
          {speech.problem === 'ai' && <AiErrorPanel error={speech.aiError} onRetry={toggle} />}
          {evalError !== null && <AiErrorPanel error={evalError} onRetry={() => evaluate(speech.transcript)} />}
        </ScrollView>

        <View style={styles.micArea}>
          {busy ? (
            <View style={styles.busy}>
              <ActivityIndicator color={colors.basil} size="large" />
              <Text style={[typography.bodyStrong, { color: colors.ink }]}>{de.voice.transcribing}</Text>
            </View>
          ) : (
            <>
              <Pressable
                onPress={toggle}
                accessibilityRole="button"
                accessibilityLabel={listening ? de.voice.stop : de.voice.start}
                style={({ pressed }) => [styles.mic, listening && styles.micActive, pressed && { opacity: 0.85 }]}
              >
                <Feather name={listening ? 'square' : 'mic'} size={34} color={colors.onBasil} />
              </Pressable>
              <Text style={[typography.label, { color: listening ? colors.tomato : colors.inkMuted }]}>
                {listening ? de.voice.stop : de.voice.start}
              </Text>
              {!listening && (
                <Pressable onPress={useExample} accessibilityRole="button" hitSlop={8}>
                  <Text style={[typography.label, styles.exampleLink]}>{de.voice.useExample}</Text>
                </Pressable>
              )}
            </>
          )}
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space[4], gap: space[4] },
  textArea: { minHeight: 96, textAlignVertical: 'top' },
  exampleLink: { color: colors.basil, textDecorationLine: 'underline', marginTop: space[1] },
  micArea: { alignItems: 'center', gap: space[2], padding: space[6], borderTopWidth: 1, borderTopColor: colors.border },
  mic: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.basil,
    alignItems: 'center',
    justifyContent: 'center',
  },
  micActive: { backgroundColor: colors.tomato },
  busy: { alignItems: 'center', gap: space[2], minHeight: 112, justifyContent: 'center' },
});
