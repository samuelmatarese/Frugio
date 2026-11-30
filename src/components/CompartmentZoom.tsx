// «Enter the compartment» transition between the fridge (Nr. 14) and the list of one compartment.
//
// Opening: the inventory screen zooms into the tapped compartment until it fills the screen, then a cover in the
// background colour fades in, the list screen is pushed underneath without its own animation and the cover fades
// out while the list slides in (see `useEntrance`).
// Going back (button, Android back, iOS swipe): the cover is shown while the list is removed, then the fridge
// zooms back out of the compartment.
//
// Uses React Native's Animated with the native driver (no extra library, no native rebuild). The cover lives at
// the root, above the tab bar, so the whole screen turns into the compartment.

import { useFocusEffect, useNavigation, usePreventRemove, type NativeStackNavigationProp } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, View, type HostInstance } from 'react-native';

import { colors } from '@/theme';

export interface WindowRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const useNativeDriver = Platform.OS !== 'web';
const ZOOM_MS = 420;
const COVER_IN_MS = 180;
const COVER_OUT_MS = 200;
const EASE_IN_OUT = Easing.bezier(0.65, 0, 0.35, 1);
const EASE_OUT = Easing.bezier(0.22, 1, 0.36, 1);
/** If nobody fades the cover out again (e.g. the list was left in an unexpected way), it fades out by itself. */
const COVER_FAILSAFE_MS = 900;

interface CoverApi {
  cover: Animated.Value;
  /** True while the list was opened with the zoom, so leaving it should zoom back out. */
  zoomedInRef: { current: boolean };
  showCover: (animated: boolean, onShown?: () => void) => void;
  hideCover: () => void;
}

const CoverContext = createContext<CoverApi | null>(null);

/** Wraps the root stack and draws the cover above it (also above the tab bar). */
export function CompartmentZoomProvider({ children }: { children: ReactNode }) {
  const [cover] = useState(() => new Animated.Value(0));
  const zoomedInRef = useRef(false);
  const failsafeRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const hideCover = useCallback(() => {
    if (failsafeRef.current) clearTimeout(failsafeRef.current);
    failsafeRef.current = null;
    Animated.timing(cover, { toValue: 0, duration: COVER_OUT_MS, easing: EASE_OUT, useNativeDriver }).start();
  }, [cover]);

  const showCover = useCallback(
    (animated: boolean, onShown?: () => void) => {
      if (failsafeRef.current) clearTimeout(failsafeRef.current);
      failsafeRef.current = setTimeout(hideCover, COVER_FAILSAFE_MS + (animated ? COVER_IN_MS : 0));
      if (!animated) {
        cover.setValue(1);
        onShown?.();
        return;
      }
      Animated.timing(cover, { toValue: 1, duration: COVER_IN_MS, easing: Easing.linear, useNativeDriver }).start(() =>
        onShown?.(),
      );
    },
    [cover, hideCover],
  );

  useEffect(
    () => () => {
      if (failsafeRef.current) clearTimeout(failsafeRef.current);
    },
    [],
  );

  const api = useMemo(() => ({ cover, zoomedInRef, showCover, hideCover }), [cover, showCover, hideCover]);

  return (
    <CoverContext.Provider value={api}>
      <View style={styles.root}>
        {children}
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.cover, { opacity: cover }]} />
      </View>
    </CoverContext.Provider>
  );
}

function useCover(): CoverApi {
  const api = useContext(CoverContext);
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

/**
 * For the screen with the fridge. Put `ref` and `style` on an `Animated.View` around the whole screen and call
 * `open(rect, navigate)` with the compartment's position in the window.
 */
export function useCompartmentZoom() {
  const { zoomedInRef, showCover, hideCover } = useCover();
  const reduceMotion = useReduceMotion();
  const ref = useRef<HostInstance>(null);
  const busyRef = useRef(false);
  const [values] = useState(() => ({
    progress: new Animated.Value(0),
    translateX: new Animated.Value(0),
    translateY: new Animated.Value(0),
    scale: new Animated.Value(1),
  }));

  // Interpolating translation and scale linearly moves the compartment's centre in a straight line to the centre
  // of the screen while it grows: centre(p) = d · (1 − p), see `open`.
  const style = useMemo(
    () => ({
      flex: 1,
      transform: [
        { translateX: Animated.multiply(values.progress, values.translateX) },
        { translateY: Animated.multiply(values.progress, values.translateY) },
        { scale: Animated.add(1, Animated.multiply(values.progress, Animated.add(values.scale, -1))) },
      ],
    }),
    [values],
  );

  const open = useCallback(
    (rect: WindowRect | null, navigate: () => void) => {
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
        // Grow until the compartment covers the whole screen (capped so the big ones stay calm).
        const scale = Math.min(Math.max(width / rect.width, height / rect.height, 1.5), 6);
        const dx = rect.x + rect.width / 2 - (x + width / 2);
        const dy = rect.y + rect.height / 2 - (y + height / 2);
        values.translateX.setValue(-scale * dx);
        values.translateY.setValue(-scale * dy);
        values.scale.setValue(scale);
        values.progress.setValue(0);

        Animated.timing(values.progress, {
          toValue: 1,
          duration: ZOOM_MS,
          easing: EASE_IN_OUT,
          useNativeDriver,
        }).start();
        // The cover starts while the zoom is still running, so the compartment dissolves into the list.
        setTimeout(
          () =>
            showCover(true, () => {
              zoomedInRef.current = true;
              navigate();
              // Give the list one frame to draw before the cover fades out.
              requestAnimationFrame(() => {
                hideCover();
                busyRef.current = false;
              });
            }),
          ZOOM_MS - COVER_IN_MS,
        );
      });
    },
    [hideCover, reduceMotion, showCover, values, zoomedInRef],
  );

  // Back on the fridge after the list: zoom out of the compartment while the cover fades away.
  useFocusEffect(
    useCallback(() => {
      if (!zoomedInRef.current) return;
      zoomedInRef.current = false;
      hideCover();
      Animated.timing(values.progress, {
        toValue: 0,
        duration: ZOOM_MS,
        easing: EASE_OUT,
        useNativeDriver,
      }).start();
    }, [hideCover, values, zoomedInRef]),
  );

  return { ref, style, open };
}

/**
 * For the list screen: when it is left (back button, Android back, iOS swipe), the cover fades in first, then the
 * list is removed and the fridge zooms back out of the compartment under the cover.
 */
export function useCompartmentZoomExit() {
  const navigation = useNavigation<NativeStackNavigationProp<Record<string, object | undefined>>>();
  const { zoomedInRef, showCover } = useCover();
  type Action = Parameters<typeof navigation.dispatch>[0];
  const [exit, setExit] = useState<{ action: Action } | null>(null);

  usePreventRemove(exit === null, ({ data }) => {
    if (!zoomedInRef.current) {
      setExit({ action: data.action });
      return;
    }
    showCover(true, () => setExit({ action: data.action }));
  });

  useEffect(() => {
    if (exit) navigation.dispatch(exit.action);
  }, [exit, navigation]);
}

/**
 * Fades and slides content in when the screen appears. `index` staggers rows of a list.
 */
export function useEntrance(index = 0) {
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(value, {
      toValue: 1,
      duration: 360,
      delay: 80 + Math.min(index, 8) * 40,
      easing: EASE_OUT,
      useNativeDriver,
    }).start();
  }, [index, value]);
  return {
    opacity: value,
    transform: [
      { translateY: value.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) },
      { scale: value.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) },
    ],
  };
}

export function Entrance({ index = 0, children }: { index?: number; children: ReactNode }) {
  const style = useEntrance(index);
  return <Animated.View style={style}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  cover: { backgroundColor: colors.surface },
});
