// Painted picture of a product (redesign: «Essen ist gemalt»). One painting per category, butter has its own.
// The painting is a little larger than its box and overlaps it, as in the mockups, so the food reads
// at list size while rows keep their height.

import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import type { RecognizedProduct } from '@/domain';

import { PAINTED, paintedFood } from './assets';

export function ProductIllustration({
  product,
  size = 48,
  variant = 'small',
}: {
  product: Pick<RecognizedProduct, 'name' | 'category'>;
  size?: number;
  /** small: with a shadow dab (lists) · object: the food alone (fridge compartments) · large: on its painted ground. */
  variant?: 'small' | 'object' | 'large';
  /** @deprecated the redesign has no amber badge; kept so older call sites still compile. */
  highlightCritical?: boolean;
}) {
  const art = PAINTED[paintedFood(product)][variant];
  const paint = Math.round(size * 1.32);
  const inset = (paint - size) / 2;
  return (
    <View style={[styles.box, { width: size, height: size }]} accessibilityElementsHidden importantForAccessibility="no">
      {/* eager: expo-image loads lazily on the web by default, and inside the presentation's 3D-transformed
          phone the browser never counts the image as visible, so it never loaded (same for all app images) */}
      <Image
        loading="eager"
        source={art}
        style={{ width: paint, height: paint, marginLeft: -inset, marginTop: -inset }}
        contentFit="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { overflow: 'visible' },
});
