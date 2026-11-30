// «Enter the compartment» transition between the fridge (Nr. 14) and the list of one compartment.
//
// A camera move with parallax: one value `progress` (0 = fridge, 1 = inside the compartment) drives several layers
// that move at different speeds, so the picture gets depth:
//   - camera: the whole fridge screen zooms towards the tapped compartment (perceptually even zoom, see ZOOM_CURVE)
//   - chrome (title, search, switch, hint): leaves fastest and fades out
//   - other compartments: fall back (shrink a little) and fade out
//   - everything around the compartment (screen, fridge body, tab bar) turns into the compartment colour, so the
//     compartment never shows white bars while it grows
//   - tapped compartment: labels fade out, the illustration comes towards the camera faster than its compartment
//   - cover in the compartment colour: fills the screen at the end; the list is pushed underneath and appears
// Going back plays the same in reverse.
//
// React Native's Animated with the native driver only (no extra library, no native rebuild).

import { useFocusEffect, useNavigation, usePreventRemove, type NativeStackNavigationProp } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Dimensions,
  Easing,
  Platform,
  StyleSheet,
  View,
  type HostInstance,
} from 'react-native';

import { colors } from '@/theme';

export interface WindowRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const useNativeDriver = Platform.OS !== 'web';
const ZOOM_IN_MS = 560;
const ZOOM_OUT_MS = 520;
const COVER_OUT_MS = 320;
const COVER_BACK_MS = 200;
/** Slow start, long soft landing: reads like a camera that accelerates into the fridge. */
const EASE_ZOOM_IN = Easing.bezier(0.6, 0, 0.15, 1);
const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
/** If nobody fades the cover out again (e.g. the list was left in an unexpected way), it fades out by itself. */
const COVER_FAILSAFE_MS = 1200;

/**
 * Share of the zoom reached at a given progress. A linear scale feels like it speeds up at the end; this curve is
 * (S^p − 1) / (S − 1) for S = 4, so every moment adds the same relative zoom, like a real camera.
 */
/** Part of the zoom in which the surroundings take on the compartment colour. */
const TINT_RANGE = [0.1, 0.5];
/** Height of the strip that tints the tab bar (tab bar is 92 px, see app/(tabs)/_layout.tsx). */
const TAB_BAR_TINT_HEIGHT = 120;

const ZOOM_CURVE = { inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, 0.138, 0.333, 0.609, 1] };

interface ZoomApi {
  progress: Animated.Value;
  cover: Animated.Value;
  /** Strip over the tab bar in the compartment colour; only used while the fridge screen is zooming. */
  tabBarTint: Animated.Value;
  /** True while the list was opened with the zoom, so leaving it should zoom back out. */
  zoomedInRef: { current: boolean };
  showCover: (onShown?: () => void) => void;
  hideCover: () => void;
}

const ZoomContext = createContext<ZoomApi | null>(null);

/** Wraps the root stack and draws the cover above it (also above the tab bar). */
export function CompartmentZoomProvider({ children }: { children: ReactNode }) {
  const [progress] = useState(() => new Animated.Value(0));
  const [cover] = useState(() => new Animated.Value(0));
  const [tabBarTint] = useState(() => new Animated.Value(0));
  const zoomedInRef = useRef(false);
  const failsafeRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hideCover = useCallback(() => {
    if (failsafeRef.current) clearTimeout(failsafeRef.current);
    failsafeRef.current = null;
    Animated.timing(cover, { toValue: 0, duration: COVER_OUT_MS, easing: EASE_OUT, useNativeDriver }).start();
  }, [cover]);

  const showCover = useCallback(
    (onShown?: () => void) => {
      if (failsafeRef.current) clearTimeout(failsafeRef.current);
      failsafeRef.current = setTimeout(hideCover, COVER_FAILSAFE_MS);
      Animated.timing(cover, {
        toValue: 1,
        duration: COVER_BACK_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver,
      }).start(() => onShown?.());
    },
    [cover, hideCover],
  );

  useEffect(
    () => () => {
      if (failsafeRef.current) clearTimeout(failsafeRef.current);
    },
    [],
  );

  const api = useMemo(
    () => ({ progress, cover, tabBarTint, zoomedInRef, showCover, hideCover }),
    [progress, cover, tabBarTint, showCover, hideCover],
  );

  return (
    <ZoomContext.Provider value={api}>
      <View style={styles.root}>
        {children}
        <Animated.View pointerEvents="none" style={[styles.tabBarTint, { opacity: tabBarTint }]} />
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.cover, { opacity: cover }]} />
      </View>
    </ZoomContext.Provider>
  );
}

function useZoom(): ZoomApi {
  const api = useContext(ZoomContext);
  if (!api) throw new Error('CompartmentZoomProvider is missing');
  return api;
}

function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce, () => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => sub.remove();
  }, []);
  return reduce;
}

// ---- Layer styles (all driven by `progress`) ----

const fade = (progress: Animated.Value, until: number) =>
  progress.interpolate({ inputRange: [0, until], outputRange: [1, 0], extrapolate: 'clamp' });

const range = (progress: Animated.Value, until: number, to: number, from = 0) =>
  progress.interpolate({ inputRange: [0, until], outputRange: [from, to], extrapolate: 'clamp' });

/** Title, search, switch and hint: the nearest layer, gone first, drifting up and out. */
export const chromeLayer = (progress: Animated.Value) => ({
  opacity: fade(progress, 0.3),
  transform: [{ translateY: range(progress, 0.4, -28) }],
});

/** Compartments that were not tapped: fall back behind the tapped one and fade. */
export const otherCompartmentLayer = (progress: Animated.Value) => ({
  opacity: fade(progress, 0.45),
  transform: [{ scale: range(progress, 0.45, 0.86, 1) }],
});

/** Icon, name, count and pill of the tapped compartment: would look blown up, so they go early. */
export const activeLabelsLayer = (progress: Animated.Value) => ({ opacity: fade(progress, 0.25) });

/** Illustration of the tapped compartment: foreground layer, comes towards the camera faster than its shelf. */
export const activeIllustrationLayer = (progress: Animated.Value) => ({
  opacity: progress.interpolate({ inputRange: [0, 0.55, 0.85], outputRange: [1, 1, 0], extrapolate: 'clamp' }),
  transform: [
    { translateX: range(progress, 1, -24) },
    { translateY: range(progress, 1, -10) },
    { scale: range(progress, 1, 1.9, 1) },
  ],
});

/** Screen background and fridge body: take on the compartment colour, so nothing white is left around it. */
export const tintLayer = (progress: Animated.Value, from: string) => ({
  backgroundColor: progress.interpolate({
    inputRange: TINT_RANGE,
    outputRange: [from, colors.basilSoft],
    extrapolate: 'clamp',
  }),
});

export const tintBorderLayer = (progress: Animated.Value, from: string) => ({
  borderColor: progress.interpolate({
    inputRange: TINT_RANGE,
    outputRange: [from, colors.basilSoft],
    extrapolate: 'clamp',
  }),
});

/**
 * For the screen with the fridge. Put `ref` and `cameraStyle` on an `Animated.View` around the whole screen, use
 * the layer styles with `progress` and call `open(category, rect, navigate)` with the compartment's position.
 */
export function useCompartmentZoom<T extends string>() {
  const { progress, cover, tabBarTint, zoomedInRef, hideCover } = useZoom();
  const reduceMotion = useReduceMotion();
  const ref = useRef<HostInstance>(null);
  const busyRef = useRef(false);
  const [active, setActive] = useState<T | null>(null);
  const [target] = useState(() => ({
    translateX: new Animated.Value(0),
    translateY: new Animated.Value(0),
    scaleMinusOne: new Animated.Value(0),
  }));

  // With f = share of the zoom, scale = 1 + f·(S − 1) and translation = f·T keep the compartment's centre on a
  // straight line to the window centre (T = (w − c) − S·d, see `open`).
  const cameraStyle = useMemo(() => {
    const f = progress.interpolate(ZOOM_CURVE);
    return {
      flex: 1,
      transform: [
        { translateX: Animated.multiply(f, target.translateX) },
        { translateY: Animated.multiply(f, target.translateY) },
        { scale: Animated.add(1, Animated.multiply(f, target.scaleMinusOne)) },
      ],
    };
  }, [progress, target]);

  const open = useCallback(
    (category: T, rect: WindowRect | null, navigate: () => void) => {
      if (busyRef.current) return;
      const screen = ref.current;
      if (!rect || !screen || reduceMotion) {
        navigate();
        return;
      }
      busyRef.current = true;
      screen.measureInWindow((x, y, width, height) => {
        if (!width || !height || !rect.width || !rect.height) {
          busyRef.current = false;
          navigate();
          return;
        }
        // Grow until the compartment covers the whole window, tab bar included, with a margin for its rounded
        // corners. The transform scales around the centre c of this screen; the compartment (offset d from c)
        // ends on the window centre w.
        const win = Dimensions.get('window');
        const scale = Math.min(Math.max(win.width / rect.width, win.height / rect.height) * 1.12, 14);
        const cx = x + width / 2;
        const cy = y + height / 2;
        const dx = rect.x + rect.width / 2 - cx;
        const dy = rect.y + rect.height / 2 - cy;
        target.translateX.setValue(win.width / 2 - cx - scale * dx);
        target.translateY.setValue(win.height / 2 - cy - scale * dy);
        target.scaleMinusOne.setValue(scale - 1);
        progress.setValue(0);
        setActive(category);

        // Start on the next frame, once the compartments know which one is active.
        requestAnimationFrame(() => {
          Animated.parallel([
            Animated.timing(progress, { toValue: 1, duration: ZOOM_IN_MS, easing: EASE_ZOOM_IN, useNativeDriver }),
            Animated.timing(tabBarTint, {
              toValue: 1,
              delay: ZOOM_IN_MS * TINT_RANGE[0],
              duration: ZOOM_IN_MS * (TINT_RANGE[1] - TINT_RANGE[0]),
              easing: Easing.inOut(Easing.quad),
              useNativeDriver,
            }),
            // The compartment colour takes over the screen in the last part of the move.
            Animated.timing(cover, {
              toValue: 1,
              delay: ZOOM_IN_MS * 0.55,
              duration: ZOOM_IN_MS * 0.45,
              easing: Easing.in(Easing.quad),
              useNativeDriver,
            }),
          ]).start(() => {
            zoomedInRef.current = true;
            // The cover is up: the strip is not needed over the list.
            tabBarTint.setValue(0);
            navigate();
            // Give the list one frame to draw, then lift the cover while its rows rise (see `Entrance`).
            requestAnimationFrame(() => {
              hideCover();
              busyRef.current = false;
            });
          });
        });
      });
    },
    [cover, hideCover, progress, reduceMotion, tabBarTint, target, zoomedInRef],
  );

  // Back on the fridge after the list: lift the cover and pull the camera back out of the compartment.
  useFocusEffect(
    useCallback(() => {
      if (!zoomedInRef.current) return;
      zoomedInRef.current = false;
      tabBarTint.setValue(1);
      hideCover();
      Animated.parallel([
        Animated.timing(progress, { toValue: 0, duration: ZOOM_OUT_MS, easing: EASE_OUT, useNativeDriver }),
        // Inverse of the way in: the strip goes while the camera passes the tint range.
        Animated.timing(tabBarTint, { toValue: 0, duration: ZOOM_OUT_MS * 0.6, easing: EASE_OUT, useNativeDriver }),
      ]).start(({ finished }) => {
        if (finished) setActive(null);
      });
    }, [hideCover, progress, tabBarTint, zoomedInRef]),
  );

  return { ref, cameraStyle, progress, active, open };
}

/**
 * For the list screen: when it is left (back button, Android back, iOS swipe), the compartment colour covers the
 * screen first, then the list is removed and the fridge zooms back out under the cover.
 */
export function useCompartmentZoomExit() {
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, object | undefined>>>();
  const { zoomedInRef, showCover } = useZoom();
  type Action = Parameters<typeof navigation.dispatch>[0];
  const [exit, setExit] = useState<{ action: Action } | null>(null);

  usePreventRemove(exit === null, ({ data }) => {
    if (!zoomedInRef.current) {
      setExit({ action: data.action });
      return;
    }
    showCover(() => setExit({ action: data.action }));
  });

  useEffect(() => {
    if (exit) navigation.dispatch(exit.action);
  }, [exit, navigation]);
}

/** Rows rise out of the compartment one after another when the list appears. `index` staggers them. */
export function useEntrance(index = 0) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(value, {
      toValue: 1,
      duration: 420,
      delay: 40 + Math.min(index, 8) * 45,
      easing: EASE_OUT,
      useNativeDriver,
    }).start();
  }, [index, value]);
  return {
    opacity: value,
    transform: [
      { translateY: value.interpolate({ inputRange: [0, 1], outputRange: [28, 0] }) },
      { scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
    ],
  };
}

export function Entrance({ index = 0, children }: { index?: number; children: ReactNode }) {
  const style = useEntrance(index);
  return <Animated.View style={style}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  // The colour of a compartment: the screen «becomes» the inside of the compartment.
  cover: { backgroundColor: colors.basilSoft },
  tabBarTint: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: TAB_BAR_TINT_HEIGHT,
    backgroundColor: colors.basilSoft,
  },
});
