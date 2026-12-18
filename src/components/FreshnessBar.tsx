// Painted freshness bar (redesign style tile «Pegel»): a short brush stroke with rough ends on both sides,
// fixed lengths per step, freshness colours only. The faint cream track behind it has the same rough ends.
// Built from three tinted pieces (left end, stretchable middle, right end) so the ends keep their shape
// at every length.

import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { daysLeft, FRESHNESS_LENGTH, freshnessStep, today, type ExpiryDate, type FreshnessStep } from '@/domain';
import { freshness } from '@/theme';

import { PAINT_UI } from './assets';
import { TintedImage } from './TintedImage';

const HEIGHT = 14;
const END = 12;

const COLOR: Record<FreshnessStep, string> = {
  today: freshness.today,
  tomorrow: freshness.tomorrow,
  days2to3: freshness.days2to3,
  days4to7: freshness.fresh,
  fresh: freshness.fresh,
};

function Stroke({ width, color, opacity = 1 }: { width: number; color: string; opacity?: number }) {
  const end = Math.min(END, width / 2);
  const middle = Math.max(0, width - 2 * end + 8);
  return (
    <View style={[styles.stroke, { width, opacity }]}>
      <TintedImage source={PAINT_UI.barMiddle} tintColor={color} contentFit="fill" style={[styles.piece, { left: end - 4, width: middle }]} />
      <TintedImage source={PAINT_UI.barLeft} tintColor={color} contentFit="fill" style={[styles.piece, { left: 0, width: end }]} />
      <TintedImage source={PAINT_UI.barRight} tintColor={color} contentFit="fill" style={[styles.piece, { right: 0, width: end }]} />
    </View>
  );
}

export function FreshnessBar({
  expiry,
  width = 112,
  style,
}: {
  expiry: ExpiryDate;
  /** Full length of the track; all bars on a screen share it so they can be compared. */
  width?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const step = freshnessStep(daysLeft(expiry, today()));
  return (
    <View style={[styles.bar, { width }, style]} accessibilityElementsHidden importantForAccessibility="no">
      <Stroke width={width} color={freshness.track} opacity={0.13} />
      <View style={StyleSheet.absoluteFill}>
        <Stroke width={Math.round(width * FRESHNESS_LENGTH[step])} color={COLOR[step]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { height: HEIGHT },
  stroke: { height: HEIGHT },
  piece: { position: 'absolute', top: 0, height: HEIGHT },
});
