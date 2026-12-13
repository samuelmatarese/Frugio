// Easter egg: signing in as «horse» opens this secret stable with the minigame «Hü, Ross!».
// Game rules live in src/domain/horseGame.ts (tested); this screen only draws, animates and
// turns gestures into feed / giveAway. No new library: Animated, PanResponder and Vibration
// come with React Native.

import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Animated,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  Vibration,
  View,
  type AccessibilityActionEvent,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { PRODUCT_ILLUSTRATIONS } from '@/components/assets';
import { Icon } from '@/components/Icon';
import { CriticalIcon } from '@/components/product';
import { Button } from '@/components/ui';
import { readJson, writeJson } from '@/data/storage';
import { isCritical } from '@/domain/critical';
import {
  advance,
  comboRate,
  createGame,
  dayDurationMs,
  feed,
  fefoRate,
  giveAway,
  multiplier,
  musicRate,
  START_HEARTS,
  type FoodItem,
  type FoodKind,
  type GameEvent,
  type GameState,
} from '@/domain/horseGame';
import { setStableOpen } from '@/state/secretStable';
import { useHorseSounds } from '@/services/horseSounds';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';
import { NATIVE_DRIVER } from '@/components/motion';

const t = de.horse;
const RECORD_KEY = 'frugio.horse.record';
const SOUND_KEY = 'frugio.horse.sound';
const HORSE = require('../../assets/illustrations/horse.svg');
const ART: Record<FoodKind, { source: number; width: number; height: number }> = {
  apple: PRODUCT_ILLUSTRATIONS.apple,
  carrots: PRODUCT_ILLUSTRATIONS.carrots,
  spinach: PRODUCT_ILLUSTRATIONS.spinach,
  toast: PRODUCT_ILLUSTRATIONS.toast,
  pasta: PRODUCT_ILLUSTRATIONS.pasta,
  milk: PRODUCT_ILLUSTRATIONS.milk,
  yoghurt: PRODUCT_ILLUSTRATIONS.yoghurt,
  chicken: PRODUCT_ILLUSTRATIONS.chicken,
  mincedMeat: PRODUCT_ILLUSTRATIONS.mincedMeat,
};
// Raw colours for the stable scene (no design token, easter egg only).
const SCENE = { sky: '#e6f1ea', meadow: '#cfe5c9', trough: '#8a5a33', troughEdge: '#6e4526' };

/**
 * A new game day is felt as a canter: three short hoofbeats, closer together as time speeds up.
 * ASSUMPTION: Android only. iOS ignores vibration lengths (always about 400 ms), which would feel
 * like an alarm rather than hooves.
 */
function hoofbeat(rescued: number) {
  if (Platform.OS !== 'android') return;
  const gap = Math.round(dayDurationMs(rescued) / 36);
  Vibration.vibrate([0, 18, gap, 18, gap, 30]);
}

function bump() {
  if (Platform.OS === 'android') Vibration.vibrate(120);
}

type Phase = 'intro' | 'play' | 'over';

export default function HorseScreen() {
  const [phase, setPhase] = useState<Phase>('intro');
  const [game, setGame] = useState<GameState>(() => createGame(Date.now()));
  const gameRef = useRef(game);
  const [bubble, setBubble] = useState<string>(t.bubble.idle);
  const [record, setRecord] = useState(0);
  const [newRecord, setNewRecord] = useState(false);
  const [joke, setJoke] = useState<string>(t.jokes[0]);
  const [chew] = useState(() => new Animated.Value(0));
  const [shake] = useState(() => new Animated.Value(0));
  const [soundOn, setSoundOn] = useState(true);
  const sounds = useHorseSounds(soundOn);

  useEffect(() => {
    readJson<number>(RECORD_KEY, 0).then(setRecord);
    readJson<boolean>(SOUND_KEY, true).then(setSoundOn);
  }, []);

  // Functional update: two quick taps before a re-render must toggle twice, not write the same value
  // twice. One source of truth, not two horses pulling the same cart in opposite directions.
  const toggleSound = () => {
    setSoundOn((on) => {
      const next = !on;
      writeJson(SOUND_KEY, next).catch(() => undefined);
      return next;
    });
  };

  // Leaving the stable locks it again, so it only opens after the next «horse».
  useEffect(() => () => setStableOpen(false), []);

  const chewOnce = useCallback(() => {
    chew.setValue(0);
    Animated.sequence([
      Animated.timing(chew, { toValue: 1, duration: 90, useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(chew, { toValue: 0, duration: 90, useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(chew, { toValue: 1, duration: 90, useNativeDriver: NATIVE_DRIVER }),
      Animated.timing(chew, { toValue: 0, duration: 90, useNativeDriver: NATIVE_DRIVER }),
    ]).start();
  }, [chew]);

  const shakeHead = useCallback(() => {
    shake.setValue(0);
    Animated.sequence(
      [1, -1, 1, -1, 0].map((toValue) =>
        Animated.timing(shake, { toValue, duration: 60, useNativeDriver: NATIVE_DRIVER }),
      ),
    ).start();
  }, [shake]);

  const finish = useCallback(
    (final: GameState) => {
      setPhase('over');
      setJoke(t.jokes[Math.floor(Math.random() * t.jokes.length)]);
      const best = final.score > record;
      setNewRecord(best);
      sounds.stopMusic();
      sounds.play(best ? 'record' : 'over');
      if (best) {
        setRecord(final.score);
        writeJson(RECORD_KEY, final.score).catch(() => undefined);
      }
    },
    [record, sounds],
  );

  const apply = useCallback(
    (previous: GameState, result: { state: GameState; events: GameEvent[] }) => {
      if (result.state === previous) return;
      gameRef.current = result.state;
      setGame(result.state);
      for (const event of result.events) {
        const item = 'slot' in event ? previous.slots[event.slot] : null;
        const name = item ? t.food[item.kind] : '';
        switch (event.type) {
          case 'eaten':
            chewOnce();
            sounds.play('chomp');
            if (result.state.combo >= 2) sounds.play('combo', comboRate(result.state.combo));
            setBubble(
              result.state.combo >= 3
                ? t.bubble.combo(result.state.combo)
                : event.fefo
                  ? t.bubble.eatenFefo(name)
                  : t.bubble.eaten,
            );
            break;
          case 'given':
            sounds.play('give');
            if (result.state.combo >= 2) sounds.play('combo', comboRate(result.state.combo));
            setBubble(result.state.combo >= 3 ? t.bubble.combo(result.state.combo) : t.bubble.given(name));
            break;
          case 'refused':
            shakeHead();
            sounds.play('neigh');
            bump();
            setBubble(
              event.reason === 'starch'
                ? t.bubble.refusedStarch
                : item?.category === 'dairy'
                  ? t.bubble.refusedDairy
                  : t.bubble.refusedMeat,
            );
            break;
          case 'composted':
            bump();
            sounds.play('compost');
            setBubble(t.bubble.composted);
            break;
          case 'newDay': {
            const rescued = result.state.eaten + result.state.given;
            hoofbeat(rescued);
            // The music is the clock: it gallops faster as the days get shorter.
            sounds.setTempo(musicRate(dayDurationMs(rescued)));
            break;
          }
          case 'gameOver':
            finish(result.state);
            break;
        }
      }
    },
    [chewOnce, shakeHead, finish, sounds],
  );

  // Game loop: let time pass every frame while playing. Stops when the screen is left.
  useEffect(() => {
    if (phase !== 'play') return;
    let frame = 0;
    let last: number | null = null;
    const step = (now: number) => {
      // Cap a frame at 100 ms so a hiccup (or the app in the background) does not skip whole days.
      const ms = last === null ? 0 : Math.min(100, now - last);
      last = now;
      const previous = gameRef.current;
      apply(previous, advance(previous, ms));
      if (!gameRef.current.over) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [phase, apply]);

  const start = () => {
    const fresh = createGame(Date.now());
    gameRef.current = fresh;
    setGame(fresh);
    setBubble(t.bubble.idle);
    setNewRecord(false);
    sounds.startMusic();
    setPhase('play');
  };

  // Gestures only count while playing (the trough is visible behind the start card, too).
  const playing = useRef(false);
  useEffect(() => {
    playing.current = phase === 'play';
  }, [phase]);

  const onFeed = useCallback(
    (slot: number) => {
      if (!playing.current) return;
      const previous = gameRef.current;
      apply(previous, feed(previous, slot));
    },
    [apply],
  );
  const onGive = useCallback(
    (slot: number) => {
      if (!playing.current) return;
      const previous = gameRef.current;
      apply(previous, giveAway(previous, slot));
    },
    [apply],
  );

  const horseStyle = {
    transform: [
      { translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-8, 8] }) },
      { translateY: chew.interpolate({ inputRange: [0, 1], outputRange: [0, 6] }) },
      { rotate: chew.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-4deg'] }) },
    ],
  };

  return (
    <View style={styles.screen}>
      <View style={styles.meadow} />
      <SafeAreaView style={styles.flex} edges={['top', 'bottom']}>
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t.backToLogin}
          >
            <Icon name="back" size={28} />
          </Pressable>
          <View style={styles.flex}>
            <Text style={[typography.title, styles.ink]} accessibilityRole="header">
              {t.title}
            </Text>
            <Text style={[typography.caption, styles.muted]}>{t.gameName}</Text>
          </View>
          <Pressable
            onPress={toggleSound}
            hitSlop={10}
            accessibilityRole="switch"
            accessibilityLabel={t.sound}
            aria-checked={soundOn}
          >
            <Text style={styles.soundIcon}>{t.soundIcon(soundOn)}</Text>
          </Pressable>
          <Hearts count={game.hearts} />
        </View>

        <View style={styles.stats}>
          <Text style={[typography.label, styles.ink]}>{t.day(Math.floor(game.day) + 1)}</Text>
          <Text style={[typography.label, styles.ink]}>{t.score(game.score)}</Text>
          <View style={[styles.multiplier, multiplier(game) > 1 && styles.multiplierActive]}>
            <Text style={[typography.label, { color: multiplier(game) > 1 ? colors.onBasil : colors.inkMuted }]}>
              {t.multiplier(multiplier(game))}
            </Text>
          </View>
        </View>

        <View style={styles.stage}>
          <View style={styles.bubble} accessibilityLiveRegion="polite">
            <Text style={[typography.bodyStrong, styles.ink]}>{bubble}</Text>
          </View>
          <Animated.View style={horseStyle}>
            <Image
              loading="eager"
              source={HORSE}
              style={styles.horse}
              contentFit="contain"
              accessibilityIgnoresInvertColors
            />
          </Animated.View>
        </View>

        <View style={styles.trough}>
          {game.slots.map((item, slot) => (
            <Slot key={slot} item={item} slot={slot} onFeed={onFeed} onGive={onGive} />
          ))}
        </View>
        <Text style={[typography.caption, styles.hint]}>{t.hint}</Text>
      </SafeAreaView>

      {phase === 'intro' && (
        <Overlay>
          <Text style={[typography.display, styles.ink]}>{t.gameName}</Text>
          <Text style={[typography.body, styles.ink]}>{t.intro}</Text>
          <View style={styles.rules}>
            {t.rules.map((rule) => (
              <Text key={rule} style={[typography.bodySmall, styles.ink]}>
                {t.rule(rule)}
              </Text>
            ))}
          </View>
          {Platform.OS === 'android' && <Text style={[typography.caption, styles.muted]}>{t.hoofbeat}</Text>}
          {record > 0 && <Text style={[typography.label, styles.muted]}>{t.over.record(record)}</Text>}
          <Button label={t.start} onPress={start} />
          <Button label={t.backToLogin} variant="link" onPress={() => router.back()} />
        </Overlay>
      )}

      {phase === 'over' && (
        <Overlay>
          <Text style={[typography.title, styles.ink]}>{t.over.title}</Text>
          <Text style={[typography.display, { color: colors.basil }]}>{t.over.score(game.score)}</Text>
          <Text style={[typography.label, { color: newRecord ? colors.basil : colors.inkMuted }]}>
            {newRecord ? t.over.newRecord : t.over.record(record)}
          </Text>
          <View style={styles.rules}>
            <Text style={[typography.bodySmall, styles.ink]}>{t.over.rescued(game.eaten + game.given)}</Text>
            <Text style={[typography.bodySmall, styles.ink]}>{t.over.wasted(game.wasted)}</Text>
            <Text style={[typography.bodySmall, styles.ink]}>{t.over.fefo(fefoRate(game))}</Text>
            <Text style={[typography.bodySmall, styles.ink]}>{t.over.bestCombo(game.bestCombo)}</Text>
          </View>
          <View style={styles.joke}>
            <Text style={[typography.bodySmall, styles.ink]}>{t.joke(joke)}</Text>
          </View>
          <Button label={t.again} onPress={start} />
          <Button label={t.backToLogin} variant="link" onPress={() => router.back()} />
        </Overlay>
      )}
    </View>
  );
}

function Hearts({ count }: { count: number }) {
  return (
    <View style={styles.hearts} accessible accessibilityLabel={t.hearts(count, START_HEARTS)}>
      {Array.from({ length: START_HEARTS }, (_, i) => (
        <Text key={i} style={[styles.heart, { color: i < count ? colors.tomato : colors.border }]}>
          {t.heart}
        </Text>
      ))}
    </View>
  );
}

function Overlay({ children }: { children: ReactNode }) {
  return (
    <View style={styles.overlay}>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

/** One place in the trough. Tap to feed, swipe up to give away. */
function Slot({
  item,
  slot,
  onFeed,
  onGive,
}: {
  item: FoodItem | null;
  slot: number;
  /** Stable callbacks from the screen; they ignore empty slots and taps outside a running game. */
  onFeed: (slot: number) => void;
  onGive: (slot: number) => void;
}) {
  const [lift] = useState(() => new Animated.Value(0));
  const [pop] = useState(() => new Animated.Value(1));
  // The PanResponder must survive re-renders (the game renders every frame), otherwise a drag would
  // restart. Its inputs only change when a game ends.
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderMove: (_, g) => lift.setValue(Math.min(0, g.dy)),
        onPanResponderRelease: (_, g) => {
          if (g.dy < -40) {
            // Give away at release: the game keeps ticking, so waiting for an animation could let the
            // item expire although the swipe was in time. The card leaves the trough right away.
            onGive(slot);
            lift.setValue(0);
          } else {
            if (Math.abs(g.dx) < 12 && Math.abs(g.dy) < 12) onFeed(slot);
            Animated.spring(lift, { toValue: 0, useNativeDriver: NATIVE_DRIVER }).start();
          }
        },
        onPanResponderTerminate: () => Animated.spring(lift, { toValue: 0, useNativeDriver: NATIVE_DRIVER }).start(),
      }),
    [lift, slot, onFeed, onGive],
  );

  // New items pop into the trough.
  const id = item?.id;
  useEffect(() => {
    if (id === undefined) return;
    pop.setValue(0.5);
    Animated.spring(pop, { toValue: 1, friction: 5, useNativeDriver: NATIVE_DRIVER }).start();
  }, [id, pop]);

  if (!item) {
    return (
      <View style={[styles.slot, styles.slotEmpty]} accessible accessibilityLabel={t.emptySlot}>
        <Image
          loading="eager"
          source={PRODUCT_ILLUSTRATIONS.eaten.source}
          style={styles.emptyArt}
          contentFit="contain"
        />
      </View>
    );
  }

  const art = ART[item.kind];
  const share = Math.max(0, Math.min(1, item.daysLeft / item.shelfDays));
  const barColor = item.daysLeft <= 1 ? colors.tomato : item.daysLeft <= 2 ? colors.amber : colors.basil;
  const critical = isCritical(item);
  const onAction = (e: AccessibilityActionEvent) => {
    if (e.nativeEvent.actionName === 'give') onGive(slot);
    else onFeed(slot);
  };

  return (
    <Animated.View
      {...pan.panHandlers}
      style={[styles.slot, { transform: [{ translateY: lift }, { scale: pop }] }]}
      accessible
      accessibilityRole="button"
      accessibilityLabel={t.slotA11y(t.food[item.kind], item.daysLeft, critical)}
      accessibilityActions={[
        { name: 'activate', label: t.feed },
        { name: 'give', label: t.giveAway },
      ]}
      onAccessibilityAction={onAction}
    >
      {critical && (
        <View style={styles.criticalMark}>
          <CriticalIcon />
        </View>
      )}
      {/* Not interactive, so the browser does not start dragging the picture instead of the swipe. */}
      <View style={styles.noPointer}>
        <Image
          loading="eager"
          source={art.source}
          style={{ width: art.width * 1.5, height: art.height * 1.5 }}
          contentFit="contain"
        />
      </View>
      <Text style={[typography.caption, { color: barColor }]}>{t.daysLeft(item.daysLeft)}</Text>
      <View style={styles.bar}>
        <View style={[styles.barFill, { width: `${share * 100}%`, backgroundColor: barColor }]} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: SCENE.sky },
  meadow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '42%',
    backgroundColor: SCENE.meadow,
    borderTopLeftRadius: 200,
    borderTopRightRadius: 200,
  },
  flex: { flex: 1 },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: space[4],
    paddingTop: space[2],
  },
  soundIcon: { fontSize: 22, lineHeight: 26 },
  hearts: { flexDirection: 'row', gap: 2 },
  heart: { fontSize: 22, lineHeight: 26 },
  stats: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[4],
    paddingTop: space[4],
  },
  multiplier: {
    minWidth: 48,
    alignItems: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  multiplierActive: { backgroundColor: colors.basil, borderColor: colors.basil },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: space[2] },
  bubble: {
    maxWidth: '80%',
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
    marginBottom: space[2],
  },
  horse: { width: 210, height: 210 },
  trough: {
    flexDirection: 'row',
    gap: space[2],
    marginHorizontal: space[4],
    padding: space[2],
    borderRadius: radius.lg,
    backgroundColor: SCENE.trough,
    borderBottomWidth: 6,
    borderBottomColor: SCENE.troughEdge,
  },
  slot: {
    flex: 1,
    height: 104,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    paddingBottom: space[2],
    paddingHorizontal: 6,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 2,
    borderColor: colors.surfaceRaised,
  },
  slotEmpty: { justifyContent: 'center', backgroundColor: 'rgba(255, 255, 255, 0.25)', borderColor: 'transparent' },
  emptyArt: { width: 28, height: 28, opacity: 0.6 },
  noPointer: { pointerEvents: 'none' },
  criticalMark: { position: 'absolute', top: 4, right: 4 },
  bar: { alignSelf: 'stretch', height: 4, borderRadius: 2, backgroundColor: colors.border, overflow: 'hidden' },
  barFill: { height: 4, borderRadius: 2 },
  hint: { textAlign: 'center', color: colors.inkMuted, paddingVertical: space[2] },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(28, 38, 33, 0.45)',
    justifyContent: 'center',
    padding: space[6],
  },
  card: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: space[6],
    gap: space[2],
  },
  rules: { gap: 4, paddingVertical: space[2] },
  joke: { backgroundColor: colors.basilSoft, borderRadius: radius.sm, padding: 12, marginVertical: space[2] },
});
