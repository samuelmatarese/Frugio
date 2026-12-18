// Frugi, the ink-sketched fridge, and his voice (redesign: «Essen ist gemalt, Frugi ist skizziert»).
// Frugi's sentences are the only place for EB Garamond; everything else in the app is Schibsted Grotesk.

import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';

import { colors, fonts, typography } from '@/theme';

import { MASCOT, MASCOT_RATIO } from './assets';

export type FrugiMood = 'frugi' | 'brush' | 'wait' | 'error';

export function FrugiSketch({ mood = 'frugi', height = 56, style }: { mood?: FrugiMood; height?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={style} accessibilityElementsHidden importantForAccessibility="no">
      <Image
        loading="eager"
        source={MASCOT[mood]}
        style={{ width: height * MASCOT_RATIO[mood], height }}
        contentFit="contain"
      />
    </View>
  );
}

/** Emphasis inside Frugi's sentence (italic, optionally in a colour, e.g. «heute» in orange). */
export function Em({ children, color }: { children: ReactNode; color?: string }) {
  return <Text style={[styles.em, color ? { color } : null]}>{children}</Text>;
}

/** Frugi's sentence as plain serif text (Home header) or in a bubble next to him. */
export function FrugiSays({
  children,
  mood = 'frugi',
  bubble = false,
  size = 'large',
  sketchHeight,
  style,
  textStyle,
  right,
}: {
  children: ReactNode;
  mood?: FrugiMood;
  bubble?: boolean;
  size?: 'large' | 'small';
  sketchHeight?: number;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  /** Something at the far right of the row (e.g. the menu button on Home). */
  right?: ReactNode;
}) {
  const text = (
    <Text
      style={[size === 'large' ? typography.voice : typography.voiceSmall, styles.text, textStyle]}
      accessibilityRole={size === 'large' && !bubble ? 'header' : undefined}
    >
      {children}
    </Text>
  );
  return (
    <View style={[styles.row, style]}>
      <FrugiSketch mood={mood} height={sketchHeight ?? (size === 'large' ? 62 : 52)} />
      {bubble ? <View style={styles.bubble}>{text}</View> : <View style={styles.flex}>{text}</View>}
      {right}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  flex: { flex: 1, paddingTop: 4 },
  text: { color: colors.ink },
  em: { fontFamily: fonts.voiceItalic },
  bubble: {
    flex: 1,
    backgroundColor: colors.raised,
    borderRadius: 16,
    borderTopLeftRadius: 4,
    paddingHorizontal: 13,
    paddingVertical: 9,
    marginTop: 6,
  },
});
