// «The compartment becomes the page»: transition between the fridge (Nr. 14) and the list of one compartment
// (container transform, decision 2026-12-08, options in docs/transitions/fridge-transitions.html).
//
// On tap, a copy of the compartment is laid over the app exactly where the real one is (the overlay in
// `CompartmentZoomProvider`, above the stack and the tab bar). It grows to the whole screen while
//   - its colour turns from the compartment green into the screen background,
//   - its contents (icon, count, illustration, pill) fade out,
//   - the compartment name moves up and grows into the list title, the back arrow fades in,
//   - behind it, title, search, switch, hint, the other compartments and the tab bar fade away (`progress`).
// The list is then pushed underneath without a stack animation; it looks the same as the overlay's last frame,
// so the overlay simply fades out while the rows rise (`Entrance`). Going back plays the same in reverse.
//
// React Native's Animated only (no extra library). One value, `progress`, drives the overlay and the fridge
// layers on the native driver, so they cannot drift apart when the JS thread is busy. The overlay never changes
// its layout size: it is a full-screen view scaled and moved with transforms.

import { useFocusEffect, useNavigation, usePreventRemove, type NativeStackNavigationProp } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, typography } from '@/theme';

import { Icon } from './Icon';
import { compartmentNameOffset, HEADER, headerTextFrame } from './metrics';

export interface WindowRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** What the overlay needs to stand in for a compartment. */
export interface CompartmentShape {
  rect: WindowRect;
  /** The compartment's contents, drawn like the real one (`CompartmentFace` in FridgeView). */
  face: ReactNode;
  /** Title of the list screen, e.g. «Milchprodukte & Eier». */
  title: string;
  /** Subtitle of the list screen, e.g. «Kühlschrank · 4 Artikel, nach Datum sortiert». */
  subtitle?: string;
}

const useNativeDriver = Platform.OS !== 'web';
const OPEN_MS = 440;
const CLOSE_MS = 380;
const VEIL_OUT_MS = 140;
/** If the list never reports that it is drawn, the overlay still goes away. */
const REVEAL_FAILSAFE_MS = 800;
/** Gentle start, long soft landing (a calmer take on Material's «emphasized» easing). */
const EASE_OPEN = Easing.bezier(0.3, 0, 0, 1);
const EASE_CLOSE = Easing.bezier(0.4, 0, 0.2, 1);

// Where the overlay's title, subtitle and arrow land (the list's `Header`) and where the name starts (the
// compartment), from the same values those components use (metrics.ts).
const HEADER_FRAME = headerTextFrame();
const FACE_NAME = compartmentNameOffset();
const FACE_NAME_SCALE = FACE_NAME.fontSize / (typography.title.fontSize ?? 20);

interface ZoomApi {
  /** 0 = fridge, 1 = inside the compartment. Drives the overlay and the fridge layers, native driver. */
  progress: Animated.Value;
  /** True while the list was opened with the transition, so leaving it should play it backwards. */
  zoomedInRef: { current: boolean };
  /** Grows the compartment into the page, then calls `onCovered` (navigate there) and reveals the list. */
  expand: (shape: CompartmentShape, onCovered: () => void) => void;
  /** The list calls this once it is drawn under the overlay; the overlay then fades out. */
  listReady: () => void;
  /** Covers the list with the overlay's last frame, then calls `onCovered` (remove the list). */
  coverForCollapse: (onCovered: () => void) => void;
  /** Shrinks the overlay back into the compartment; `onDone` when the fridge is whole again. */
  collapse: (onDone: () => void) => void;
}

const ZoomContext = createContext<ZoomApi | null>(null);

/** Wraps the root stack and draws the growing compartment above it (also above the tab bar). */
export function CompartmentZoomProvider({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const [progress] = useState(() => new Animated.Value(0));
  const [veil] = useState(() => new Animated.Value(0));
  const [shape, setShape] = useState<CompartmentShape | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const lastShapeRef = useRef<CompartmentShape | null>(null);
  const zoomedInRef = useRef(false);
  /** Set between the end of the growing and the list being drawn. */
  const waitingForListRef = useRef(false);
  const failsafeRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const reveal = useCallback(() => {
    if (!waitingForListRef.current) return;
    waitingForListRef.current = false;
    if (failsafeRef.current) clearTimeout(failsafeRef.current);
    failsafeRef.current = null;
    Animated.timing(veil, { toValue: 0, duration: VEIL_OUT_MS, useNativeDriver }).start(() => setShape(null));
  }, [veil]);

  // The list mounts before it is painted: wait one more frame before uncovering it.
  const listReady = useCallback(() => requestAnimationFrame(reveal), [reveal]);

  useEffect(
    () => () => {
      if (failsafeRef.current) clearTimeout(failsafeRef.current);
    },
    [],
  );

  const expand = useCallback(
    (next: CompartmentShape, onCovered: () => void) => {
      lastShapeRef.current = next;
      progress.setValue(0);
      veil.setValue(1);
      setShape(next);
      // Start once the overlay is drawn over the real compartment.
      requestAnimationFrame(() => {
        Animated.timing(progress, { toValue: 1, duration: OPEN_MS, easing: EASE_OPEN, useNativeDriver }).start(() => {
          zoomedInRef.current = true;
          waitingForListRef.current = true;
          failsafeRef.current = setTimeout(reveal, REVEAL_FAILSAFE_MS);
          onCovered();
        });
      });
    },
    [progress, reveal, veil],
  );

  const coverForCollapse = useCallback(
    (onCovered: () => void) => {
      const last = lastShapeRef.current;
      if (!last) return onCovered();
      progress.setValue(1);
      veil.setValue(1);
      setShape(last);
      requestAnimationFrame(() => requestAnimationFrame(onCovered));
    },
    [progress, veil],
  );

  const collapse = useCallback(
    (onDone: () => void) => {
      Animated.timing(progress, { toValue: 0, duration: CLOSE_MS, easing: EASE_CLOSE, useNativeDriver }).start(() => {
        // The overlay now matches the real compartment exactly.
        veil.setValue(0);
        setShape(null);
        onDone();
      });
    },
    [progress, veil],
  );

  const api = useMemo(
    () => ({ progress, zoomedInRef, expand, listReady, coverForCollapse, collapse }),
    [progress, expand, listReady, coverForCollapse, collapse],
  );

  return (
    <ZoomContext.Provider value={api}>
      <View style={styles.root} onLayout={(e) => setSize(e.nativeEvent.layout)}>
        {children}
        {shape && size.width > 0 && (
          <Overlay shape={shape} progress={progress} veil={veil} size={size} top={insets.top} />
        )}
      </View>
    </ZoomContext.Provider>
  );
}

/**
 * Scaling happens around a view's centre. For a view laid out at (0, 0) with size (w, h), translation t and
 * scale s put its top-left corner at t + w·(1 − s)/2. So the translation for a wanted corner X is
 * X − w·(1 − s)/2; with X and s both linear in `progress`, so is the translation, and the endpoints suffice.
 */
const cornerShift = (target: number, length: number, scale: number) => target - (length * (1 - scale)) / 2;

function Overlay({
  shape,
  progress,
  veil,
  size,
  top,
}: {
  shape: CompartmentShape;
  progress: Animated.Value;
  veil: Animated.Value;
  size: { width: number; height: number };
  top: number;
}) {
  const { rect } = shape;
  const at = (from: number, to: number, inputRange: [number, number] = [0, 1]) =>
    progress.interpolate({ inputRange, outputRange: [from, to], extrapolate: 'clamp' });

  // The page: a full-screen view, scaled down onto the compartment at 0 and to full size at 1.
  const sx = rect.width / size.width;
  const sy = rect.height / size.height;
  const page = {
    width: size.width,
    height: size.height,
    // It fades in behind the copy of the compartment, whose rounded corners are what shows at the start.
    opacity: at(0, 1, [0, 0.12]),
    transform: [
      { translateX: at(cornerShift(rect.x, size.width, sx), 0) },
      { translateY: at(cornerShift(rect.y, size.height, sy), 0) },
      { scaleX: at(sx, 1) },
      { scaleY: at(sy, 1) },
    ],
  };

  const titleWidth = size.width - HEADER_FRAME.left - HEADER_FRAME.right;
  const titleHeight = HEADER_FRAME.titleHeight;
  const title = {
    width: titleWidth,
    opacity: at(0, 1, [0.15, 0.55]),
    transform: [
      {
        translateX: at(cornerShift(rect.x + FACE_NAME.left, titleWidth, FACE_NAME_SCALE), HEADER_FRAME.left),
      },
      {
        translateY: at(cornerShift(rect.y + FACE_NAME.top, titleHeight, FACE_NAME_SCALE), top + HEADER_FRAME.titleTop),
      },
      { scale: at(FACE_NAME_SCALE, 1) },
    ],
  };

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: veil }]}>
      <Animated.View style={[styles.page, page]}>
        <Animated.View style={[StyleSheet.absoluteFill, styles.surface, { opacity: at(0, 1, [0.1, 0.6]) }]} />
      </Animated.View>
      <Animated.View
        style={[
          styles.face,
          { left: rect.x, top: rect.y, width: rect.width, height: rect.height, opacity: at(1, 0, [0, 0.35]) },
        ]}
      >
        {shape.face}
      </Animated.View>
      <Animated.Text numberOfLines={1} style={[typography.title, styles.title, title]}>
        {shape.title}
      </Animated.Text>
      {shape.subtitle ? (
        <Animated.Text
          numberOfLines={1}
          style={[
            typography.caption,
            styles.subtitle,
            { top: top + HEADER_FRAME.subtitleTop, width: titleWidth, opacity: at(0, 1, [0.92, 1]) },
          ]}
        >
          {shape.subtitle}
        </Animated.Text>
      ) : null}
      <Animated.View style={[styles.back, { top: top + HEADER_FRAME.backTop, opacity: at(0, 1, [0.6, 1]) }]}>
        <Icon name="back" size={HEADER.backIconSize} />
      </Animated.View>
    </Animated.View>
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

// ---- Fridge layers (all driven by `progress`) ----

const fade = (progress: Animated.Value, until: number) =>
  progress.interpolate({ inputRange: [0, until], outputRange: [1, 0], extrapolate: 'clamp' });

const range = (progress: Animated.Value, until: number, to: number, from = 0) =>
  progress.interpolate({ inputRange: [0, until], outputRange: [from, to], extrapolate: 'clamp' });

/** Title, search, switch and hint: gone first, drifting up a little. */
export const chromeLayer = (progress: Animated.Value) => ({
  opacity: fade(progress, 0.35),
  transform: [{ translateY: range(progress, 0.5, -16) }],
});

/** Compartments that were not tapped, shelves and door edge: recede and fade behind the growing one. */
export const otherCompartmentLayer = (progress: Animated.Value) => ({
  opacity: fade(progress, 0.5),
  transform: [{ scale: range(progress, 0.6, 0.94, 1) }],
});

/** For `tabBarStyle`: the tab bar slides down and fades while the compartment grows. */
export function useTabBarZoomStyle() {
  const { progress } = useZoom();
  return useMemo(
    () => ({ opacity: fade(progress, 0.4), transform: [{ translateY: range(progress, 0.6, 40) }] }),
    [progress],
  );
}

/**
 * For the screen with the fridge: use the layer styles with `progress` while `active` is set and call
 * `open(category, shape, navigate)` when a compartment is tapped.
 */
export function useCompartmentZoom<T extends string>() {
  const { progress, zoomedInRef, expand, collapse } = useZoom();
  const reduceMotion = useReduceMotion();
  const busyRef = useRef(false);
  const [active, setActive] = useState<T | null>(null);

  const open = useCallback(
    (category: T, shape: CompartmentShape | null, navigate: () => void) => {
      if (busyRef.current) return;
      if (!shape || reduceMotion || !shape.rect.width || !shape.rect.height) {
        navigate();
        return;
      }
      busyRef.current = true;
      setActive(category);
      expand(shape, () => {
        navigate();
        busyRef.current = false;
      });
    },
    [expand, reduceMotion],
  );

  // Back on the fridge after the list: shrink the page back into its compartment.
  useFocusEffect(
    useCallback(() => {
      if (!zoomedInRef.current) return;
      zoomedInRef.current = false;
      collapse(() => setActive(null));
    }, [collapse, zoomedInRef]),
  );

  return { progress, active, open };
}

/**
 * For the list screen. Put `onLayout` on its root: the overlay waits for it before it uncovers the list.
 * When the list is left (back button, Android back, iOS swipe), the overlay covers it first with the same
 * picture, then the list is removed and the overlay shrinks back into the compartment.
 */
export function useCompartmentZoomExit() {
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, object | undefined>>>();
  const { zoomedInRef, coverForCollapse, listReady } = useZoom();
  type Action = Parameters<typeof navigation.dispatch>[0];
  const [exit, setExit] = useState<{ action: Action } | null>(null);

  usePreventRemove(exit === null, ({ data }) => {
    if (!zoomedInRef.current) {
      setExit({ action: data.action });
      return;
    }
    coverForCollapse(() => setExit({ action: data.action }));
  });

  useEffect(() => {
    if (exit) navigation.dispatch(exit.action);
  }, [exit, navigation]);

  return { onLayout: listReady };
}

/** Rows rise one after another when the list appears. `index` staggers them. */
export function useEntrance(index = 0) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(value, {
      toValue: 1,
      duration: 380,
      delay: 60 + Math.min(index, 8) * 40,
      easing: EASE_OPEN,
      useNativeDriver,
    }).start();
  }, [index, value]);
  return {
    opacity: value,
    transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [20, 0] }) }],
  };
}

export function Entrance({ index = 0, children }: { index?: number; children: ReactNode }) {
  const style = useEntrance(index);
  return <Animated.View style={style}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  page: { position: 'absolute', left: 0, top: 0, backgroundColor: colors.basilSoft },
  surface: { backgroundColor: colors.surface },
  face: { position: 'absolute' },
  title: { position: 'absolute', left: 0, top: 0, color: colors.ink },
  subtitle: { position: 'absolute', left: HEADER_FRAME.left, color: colors.inkMuted },
  back: { position: 'absolute', left: HEADER_FRAME.backLeft },
});
