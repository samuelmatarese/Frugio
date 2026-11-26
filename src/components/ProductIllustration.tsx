// Product picture in a round badge (Figma «04 · Prüfen», 40 px).
// Uses the product illustrations from Figma where one exists, otherwise the fridge illustration
// of the category, scaled down.

import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { isCritical, type RecognizedProduct } from '@/domain';
import { colors, radius } from '@/theme';

import { FRIDGE_ILLUSTRATIONS, PRODUCT_ILLUSTRATIONS } from './assets';

const MAX = 28;

function pick(product: Pick<RecognizedProduct, 'name' | 'category'>) {
  const name = product.name.toLowerCase();
  switch (product.category) {
    case 'meat':
      return PRODUCT_ILLUSTRATIONS.mincedMeat;
    case 'dairy':
      return name.includes('milch') ? PRODUCT_ILLUSTRATIONS.milk : PRODUCT_ILLUSTRATIONS.yoghurt;
    case 'vegetables':
      return PRODUCT_ILLUSTRATIONS.carrots;
    case 'fruit':
      return PRODUCT_ILLUSTRATIONS.apple;
    case 'other':
      return null; // drawn below (Figma «Illustration/spaghetti» is built from shapes)
    default: {
      const fridge = FRIDGE_ILLUSTRATIONS[product.category];
      const scale = Math.min(MAX / fridge.width, MAX / fridge.height);
      return { source: fridge.source, width: fridge.width * scale, height: fridge.height * scale };
    }
  }
}

export function ProductIllustration({
  product,
  size = 40,
}: {
  product: Pick<RecognizedProduct, 'name' | 'category'>;
  size?: number;
}) {
  const art = pick(product);
  return (
    <View
      style={[
        styles.badge,
        { width: size, height: size, backgroundColor: isCritical(product) ? colors.amberSoft : colors.surface },
      ]}
    >
      {art ? (
        <Image source={art.source} style={{ width: art.width, height: art.height }} contentFit="contain" />
      ) : (
        <Spaghetti />
      )}
    </View>
  );
}

/** Figma «Illustration/spaghetti» (node 52:762): a pasta pack, 16 × 27. */
function Spaghetti() {
  return (
    <View style={styles.pack}>
      <View style={styles.packTop} />
      <View style={styles.window}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={styles.noodle} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  // Raw colours from the Figma illustration (no design token).
  pack: { width: 16, height: 27, borderRadius: 3, backgroundColor: '#6b94a6', overflow: 'hidden' },
  packTop: { height: 5, backgroundColor: '#4f7385' },
  window: {
    position: 'absolute',
    left: 3,
    top: 7,
    width: 10,
    height: 15,
    borderRadius: 2,
    backgroundColor: '#faf7f2',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 1,
    paddingTop: 1,
  },
  noodle: { width: 1, height: 13, borderRadius: 0.5, backgroundColor: '#e8b84a' },
});
