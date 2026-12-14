// Purchase by voice as a chat (Phase 5, Nr. 2, 9, 10), Figma «07 · Sprechen».
// You speak or write, Frugio answers with the recognised items. «Hinzufügen» saves them directly
// (they are shown before saving, Nr. 10); «Bearbeiten» opens the review screen.

import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { isCritical, today, type ReviewItem } from '@/domain';
import { onMirroredSpeech, pressIsMirrored, sendSpeech, type SpeechMirror } from '@/embed';
import { getAi } from '@/services/ai';
import { buildReviewItems } from '@/services/capture';
import { getDevSettings, type SpeechVariant } from '@/services/devSettings';
import { useSpeechCapture } from '@/services/speech';
import { useApp } from '@/state/AppProvider';
import { useReviewDraft } from '@/state/ReviewDraft';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

import { aiErrorText } from './AiErrorPanel';
import { CATEGORY_ICONS, ICONS, MASCOT } from './assets';
import { AvatarButton } from './AvatarButton';
import { expiryText } from './product';
import { Badge, Button, Header, Screen } from './ui';
import { NATIVE_DRIVER } from './motion';
import { TintedImage } from './TintedImage';

type Message =
  | { id: number; from: 'user'; text: string }
  | { id: number; from: 'frugio'; text: string; retry?: string }
  | { id: number; from: 'result'; items: ReviewItem[]; state: 'open' | 'saving' | 'editing' | 'done' };

/** Omit that works on each member of a union. */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type NewMessage = DistributiveOmit<Message, 'id'>;

let nextId = 1;

export function VoiceChat() {
  const [variant, setVariant] = useState<SpeechVariant | null>(null);
  useEffect(() => {
    getDevSettings().then((s) => setVariant(s.speechVariant));
  }, []);
  return (
    <Screen>
      <Header title={de.voice.title} large right={<AvatarButton />} />
      {variant ? <Chat variant={variant} /> : null}
    </Screen>
  );
}

function Chat({ variant }: { variant: SpeechVariant }) {
  const speech = useSpeechCapture(variant);
  const { user, savePurchase } = useApp();
  const draft = useReviewDraft();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [messages, setMessages] = useState<Message[]>([{ id: 0, from: 'frugio', text: de.voice.greeting }]);
  const [thinking, setThinking] = useState(false);
  const [text, setText] = useState('');
  // In the presentation: what the other copy of the app heard (see src/embed.ts), and whether this copy listened last
  const [remote, setRemote] = useState<SpeechMirror | null>(null);
  const listenedHere = useRef(false);

  const push = (message: NewMessage) => setMessages((list) => [...list, { ...message, id: nextId++ } as Message]);
  const updateResult = (id: number, state: Extract<Message, { from: 'result' }>['state']) =>
    setMessages((list) => list.map((m) => (m.id === id && m.from === 'result' ? { ...m, state } : m)));

  // Back from the review screen: the draft is gone once it was saved or discarded.
  useFocusEffect(
    useCallback(() => {
      if (draft.draft) return;
      setMessages((list) => {
        const editing = list.find((m) => m.from === 'result' && m.state === 'editing');
        if (!editing) return list;
        return [
          ...list.map((m) => (m.id === editing.id && m.from === 'result' ? { ...m, state: 'done' as const } : m)),
          { id: nextId++, from: 'frugio', text: de.voice.doneReply },
        ];
      });
    }, [draft.draft]),
  );

  const evaluate = async (sentence: string) => {
    const trimmed = sentence.trim();
    if (!trimmed) return;
    push({ from: 'user', text: trimmed });
    setThinking(true);
    try {
      const result = await getAi().recognizeProducts({ text: trimmed });
      const items = await buildReviewItems(result, today());
      if (items.length === 0) push({ from: 'frugio', text: de.voice.notUnderstoodReply });
      else {
        push({ from: 'frugio', text: de.voice.confirm });
        push({ from: 'result', items, state: 'open' });
      }
    } catch (error) {
      push({ from: 'frugio', text: aiErrorText(error), retry: trimmed });
    } finally {
      setThinking(false);
    }
  };

  const toggleMic = async () => {
    // a tap replayed from the other copy: that copy listens and sends what it hears (below)
    if (pressIsMirrored()) return;
    if (speech.state === 'listening') {
      const heard = await speech.stop();
      sendSpeech({ state: 'idle', transcript: heard, problem: null, final: heard });
      if (heard) await evaluate(heard);
    } else if (speech.state === 'idle') {
      setRemote(null);
      listenedHere.current = true;
      await speech.start();
    }
  };

  const evaluateRef = useRef(evaluate);
  useEffect(() => {
    evaluateRef.current = evaluate;
  });
  useEffect(
    () =>
      onMirroredSpeech((m) => {
        listenedHere.current = false;
        setRemote(m);
        if (m.final) evaluateRef.current(m.final);
      }),
    [],
  );

  const send = () => {
    const value = text;
    setText('');
    evaluate(value);
  };

  const add = async (message: Extract<Message, { from: 'result' }>) => {
    updateResult(message.id, 'saving');
    try {
      await savePurchase({
        date: today(),
        captureMethod: 'voice',
        products: message.items.map((i) => ({ ...i.product, expiry: i.expiry })),
      });
      updateResult(message.id, 'done');
      push({ from: 'frugio', text: de.voice.savedReply(message.items.length) });
    } catch {
      updateResult(message.id, 'open');
      push({ from: 'frugio', text: de.common.errorGeneric });
    }
  };

  const edit = (message: Extract<Message, { from: 'result' }>) => {
    draft.start({ captureMethod: 'voice', items: message.items });
    updateResult(message.id, 'editing');
    push({ from: 'frugio', text: de.voice.editingReply });
    router.push('/capture/review');
  };

  const problem =
    speech.problem === 'permissionDenied'
      ? de.voice.permissionDenied
      : speech.problem === 'unavailable'
        ? de.voice.unavailable
        : speech.problem === 'notUnderstood'
          ? de.voice.notUnderstood
          : speech.problem === 'ai'
            ? aiErrorText(speech.aiError)
            : null;

  const shownProblem = remote ? remote.problem : problem;
  // this copy listened: the other copy shows the same (state, live text, problem)
  useEffect(() => {
    if (listenedHere.current)
      sendSpeech({ state: speech.state, transcript: speech.transcript, problem: shownProblem, final: null });
  }, [speech.state, speech.transcript, shownProblem]);

  const listening = speech.state === 'listening' || remote?.state === 'listening';
  const liveTranscript = remote ? remote.transcript : speech.transcript;
  const busy = thinking || speech.state === 'transcribing' || remote?.state === 'transcribing';
  const initials = (user?.name ?? '').slice(0, 2).toUpperCase();

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        ref={scroll}
        style={styles.flex}
        contentContainerStyle={styles.chat}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
        keyboardShouldPersistTaps="handled"
      >
        {messages.map((m) =>
          m.from === 'user' ? (
            <UserBubble key={m.id} text={m.text} initials={initials} />
          ) : m.from === 'frugio' ? (
            <FrugioBubble key={m.id} text={m.text} onRetry={m.retry ? () => evaluate(m.retry ?? '') : undefined} />
          ) : (
            <ResultCard key={m.id} message={m} onAdd={() => add(m)} onEdit={() => edit(m)} />
          ),
        )}
        {listening && liveTranscript ? <UserBubble text={liveTranscript} initials={initials} live /> : null}
        {busy && <FrugioBubble text={de.voice.thinking} thinking />}
        {speech.usedFallbackLocale && <FrugioBubble text={de.voice.localeMissing} />}
        {shownProblem && !busy && <FrugioBubble text={shownProblem} />}
        {messages.length === 1 && !busy && !listening && (
          <Pressable onPress={() => evaluate(de.voice.exampleSentence)} accessibilityRole="button" hitSlop={8}>
            <Text style={[typography.label, styles.exampleLink]}>{de.voice.useExample}</Text>
          </Pressable>
        )}
      </ScrollView>

      <View style={styles.micArea}>
        <MicControl listening={listening} busy={busy} onPress={toggleMic} />
        <View style={styles.input}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={de.voice.writePlaceholder}
            placeholderTextColor={colors.inkMuted}
            style={[typography.body, styles.inputText]}
            onSubmitEditing={send}
            returnKeyType="send"
            editable={!listening}
          />
          <Pressable
            onPress={send}
            disabled={!text.trim() || busy}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={de.voice.send}
          >
            <TintedImage
              source={ICONS.send}
              style={styles.icon20}
              tintColor={text.trim() ? colors.basil : colors.inkMuted}
            />
          </Pressable>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

function UserBubble({ text, initials, live = false }: { text: string; initials: string; live?: boolean }) {
  return (
    <View style={styles.userRow}>
      <View style={[styles.userBubble, live && styles.live]}>
        <Text style={[typography.bodySmall, { color: colors.basil }]}>{text}</Text>
      </View>
      <View style={styles.userAvatar}>
        <Text style={[typography.caption, { color: colors.basil }]}>{initials}</Text>
      </View>
    </View>
  );
}

function FrugioBubble({ text, thinking = false, onRetry }: { text: string; thinking?: boolean; onRetry?: () => void }) {
  return (
    <View style={styles.frugioRow}>
      <View style={styles.mascotAvatar}>
        <Image loading="eager" source={MASCOT.avatar} style={styles.mascotAvatarImage} contentFit="contain" />
      </View>
      <View style={styles.frugioBubble}>
        <View style={styles.frugioText}>
          {thinking && <ActivityIndicator size="small" color={colors.basil} />}
          <Text style={[typography.bodySmall, { color: colors.ink, flexShrink: 1 }]}>{text}</Text>
        </View>
        {onRetry && <Button label={de.common.retry} variant="secondary" small onPress={onRetry} />}
      </View>
    </View>
  );
}

function ResultCard({
  message,
  onAdd,
  onEdit,
}: {
  message: Extract<Message, { from: 'result' }>;
  onAdd: () => void;
  onEdit: () => void;
}) {
  const open = message.state === 'open' || message.state === 'saving';
  return (
    <View style={[styles.card, !open && styles.cardDone]}>
      <View style={styles.cardHead}>
        <Text style={[typography.label, styles.flex, { color: colors.ink }]}>
          {de.review.save(message.items.length)}
        </Text>
        {open && (
          <Pressable onPress={onEdit} accessibilityRole="button" hitSlop={8}>
            <Text style={[typography.label, { color: colors.basil }]}>{de.voice.edit}</Text>
          </Pressable>
        )}
      </View>
      {message.items.map((item, index) => {
        const critical = isCritical(item.product);
        const estimated = item.expiry.source === 'estimate';
        const name =
          item.product.quantity > 1
            ? `${item.product.name}, ${de.common.quantity(item.product.quantity)}`
            : item.product.name;
        const details = [
          de.storageLocation[item.product.storageLocation],
          expiryText(item.expiry),
          critical && estimated ? de.voice.pleaseCheck : null,
        ]
          .filter(Boolean)
          .join(' · ');
        return (
          <View key={item.key}>
            {index > 0 && <View style={styles.divider} />}
            <View style={styles.itemRow}>
              <View style={[styles.itemIcon, critical && { backgroundColor: colors.amberSoft }]}>
                <TintedImage
                  source={CATEGORY_ICONS[item.product.category]}
                  style={styles.icon20}
                  tintColor={critical ? colors.amber : colors.ink}
                />
              </View>
              <View style={styles.flex}>
                <Text style={[typography.label, { color: colors.ink }]}>{name}</Text>
                <Text style={[typography.caption, { color: colors.inkMuted }]}>{details}</Text>
              </View>
              {item.expiry.source === 'manual' ? (
                <View style={styles.statedPill}>
                  <TintedImage source={ICONS.check} style={styles.icon14} tintColor={colors.basil} />
                  <Text style={[typography.caption, { color: colors.basil }]}>{de.voice.stated}</Text>
                </View>
              ) : estimated ? (
                <Badge label={de.common.estimate} />
              ) : null}
            </View>
          </View>
        );
      })}
      {open && (
        <Button
          label={de.voice.add}
          small
          onPress={onAdd}
          loading={message.state === 'saving'}
          style={styles.addButton}
        />
      )}
    </View>
  );
}

const BARS = [8, 14, 22, 30, 18, 36, 26];

/** Figma «Sprachsteuerung»: Frugio with a microphone badge; sound waves pulse while listening. */
function MicControl({ listening, busy, onPress }: { listening: boolean; busy: boolean; onPress: () => void }) {
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!listening) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: NATIVE_DRIVER,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 500,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: NATIVE_DRIVER,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [listening, pulse]);

  const wave = (heights: number[], side: 'left' | 'right') => (
    <View style={[styles.wave, { opacity: listening ? 1 : 0 }]}>
      {heights.map((h, i) => {
        // Bars move in alternating directions so the wave looks alive.
        const scale = pulse.interpolate({
          inputRange: [0, 1],
          outputRange: (i + (side === 'left' ? 0 : 1)) % 2 === 0 ? [0.55, 1] : [1, 0.55],
        });
        return <Animated.View key={i} style={[styles.bar, { height: h, transform: [{ scaleY: scale }] }]} />;
      })}
    </View>
  );

  const bob = pulse.interpolate({ inputRange: [0, 1], outputRange: [0, -3] });

  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={listening ? de.voice.stopListening : de.voice.startListening}
      style={styles.mic}
    >
      <View style={styles.micRow}>
        {wave(BARS, 'left')}
        <View style={styles.mascotCircle}>
          <Animated.View style={[styles.mascotWrap, { transform: [{ translateY: bob }] }]}>
            <Image loading="eager" source={MASCOT.listening} style={styles.mascot} contentFit="contain" />
          </Animated.View>
          <View style={[styles.micBadge, listening && { backgroundColor: colors.tomato }]}>
            <TintedImage source={ICONS.mic} style={styles.icon16} tintColor={colors.onBasil} />
          </View>
        </View>
        {wave([...BARS].reverse(), 'right')}
      </View>
      <Text style={[typography.caption, styles.caption]}>
        {busy ? de.voice.thinking : listening ? de.voice.listeningCaption : de.voice.idleCaption}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  chat: { paddingHorizontal: 20, paddingTop: space[1], paddingBottom: space[4], gap: space[4] },
  exampleLink: { color: colors.basil, textDecorationLine: 'underline', textAlign: 'center' },
  userRow: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'flex-start', gap: space[2] },
  userBubble: {
    maxWidth: '78%',
    backgroundColor: colors.basilSoft,
    borderRadius: radius.lg,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  },
  live: { opacity: 0.6 },
  userAvatar: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.basilSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frugioRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space[2] },
  mascotAvatar: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.basilSoft,
    overflow: 'hidden',
    alignItems: 'center',
  },
  mascotAvatarImage: { width: 32.4, height: 40.5, marginTop: -2.7 },
  frugioBubble: {
    flexShrink: 1,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    gap: space[2],
  },
  frugioText: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  card: {
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: space[4],
    gap: space[1],
  },
  cardDone: { opacity: 0.6 },
  cardHead: { flexDirection: 'row', alignItems: 'center' },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingVertical: space[2] },
  itemIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: { height: 1, backgroundColor: colors.border },
  statedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    backgroundColor: colors.basilSoft,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: space[1],
  },
  addButton: { marginTop: space[1] },
  icon14: { width: 14, height: 14 },
  icon16: { width: 16, height: 16 },
  icon20: { width: 20, height: 20 },
  micArea: { paddingHorizontal: 20, paddingBottom: 12, gap: space[2], alignItems: 'center' },
  mic: { alignItems: 'center', gap: space[1], height: 108, justifyContent: 'center' },
  micRow: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  wave: { flexDirection: 'row', alignItems: 'center', gap: space[1], height: 40 },
  bar: { width: 4, borderRadius: 2, backgroundColor: colors.basil },
  mascotCircle: {
    width: 88,
    height: 88,
    borderRadius: radius.pill,
    backgroundColor: colors.basilSoft,
    shadowColor: colors.basil,
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  mascotWrap: { position: 'absolute', left: 4, top: -6 },
  mascot: { width: 80, height: 100 },
  micBadge: {
    position: 'absolute',
    left: 62,
    top: 60,
    width: 30,
    height: 30,
    borderRadius: radius.pill,
    borderWidth: 2.5,
    borderColor: colors.surfaceRaised,
    backgroundColor: colors.basil,
    alignItems: 'center',
    justifyContent: 'center',
  },
  caption: { color: colors.inkMuted, textAlign: 'center' },
  input: {
    alignSelf: 'stretch',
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
});
