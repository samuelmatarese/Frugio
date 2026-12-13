// List row that reveals an action when swiped to the left (Figma «09»: «Entfernen» in tomato-soft, 92 px).
// Built with React Native's PanResponder, no extra library.

import { useMemo, useState, type ReactNode } from 'react';
import { Animated, PanResponder, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, space, typography } from '@/theme';

import { Icon } from './Icon';
import { NATIVE_DRIVER } from './motion';

const ACTION_WIDTH = 92;

export function SwipeRow({
  children,
  actionLabel,
  onAction,
  onPress,
}: {
  children: ReactNode;
  actionLabel: string;
  onAction: () => void;
  onPress: () => void;
}) {
  const [offset] = useState(() => new Animated.Value(0));
  const [open, setOpen] = useState(false);

  const snap = (toOpen: boolean) => {
    setOpen(toOpen);
    Animated.spring(offset, { toValue: toOpen ? -ACTION_WIDTH : 0, useNativeDriver: NATIVE_DRIVER, bounciness: 0 }).start();
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        // Capture clearly horizontal moves before the pressable row takes them; vertical scrolling keeps working.
        onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderTerminationRequest: () => false,
        onPanResponderMove: (_, g) => {
          const base = open ? -ACTION_WIDTH : 0;
          offset.setValue(Math.max(-ACTION_WIDTH * 1.2, Math.min(0, base + g.dx)));
        },
        onPanResponderRelease: (_, g) => {
          const base = open ? -ACTION_WIDTH : 0;
          snap(base + g.dx < -ACTION_WIDTH / 2);
        },
        onPanResponderTerminate: () => snap(open),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- snap only depends on `open`
    [open, offset],
  );

  return (
    <View style={styles.wrap}>
      <Pressable
        style={styles.action}
        onPress={() => {
          snap(false);
          onAction();
        }}
        accessibilityRole="button"
        accessibilityLabel={actionLabel}
      >
        <Icon name="trash" size={20} color={colors.tomato} />
        <Text style={[typography.caption, { color: colors.tomato }]}>{actionLabel}</Text>
      </Pressable>
      <Animated.View style={{ transform: [{ translateX: offset }] }} {...responder.panHandlers}>
        <Pressable
          onPress={() => (open ? snap(false) : onPress())}
          accessibilityRole="button"
          accessibilityActions={[{ name: 'remove', label: actionLabel }]}
          onAccessibilityAction={(e) => e.nativeEvent.actionName === 'remove' && onAction()}
        >
          {children}
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: 'hidden' },
  action: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: ACTION_WIDTH,
    backgroundColor: colors.tomatoSoft,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[1],
  },
});
