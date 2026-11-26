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
  const has = (...words: string[]) => words.some((w) => name.includes(w));
  switch (product.category) {
    case 'meat':
      return has('poulet', 'huhn', 'hähnchen', 'geflügel', 'trute', 'chicken')
        ? PRODUCT_ILLUSTRATIONS.chicken
        : PRODUCT_ILLUSTRATIONS.mincedMeat;
    case 'dairy':
      return has('milch', 'drink') ? PRODUCT_ILLUSTRATIONS.milk : PRODUCT_ILLUSTRATIONS.yoghurt;
    case 'vegetables':
      return has('spinat', 'salat', 'blatt', 'kohl', 'lauch')
        ? PRODUCT_ILLUSTRATIONS.spinach
        : PRODUCT_ILLUSTRATIONS.carrots;
    case 'fruit':
      return PRODUCT_ILLUSTRATIONS.apple;
    case 'other':
      // Figma «Illustration/spaghetti» is built from shapes (drawn below).
      return has('brot', 'toast', 'zopf', 'gipfeli', 'brötli') ? PRODUCT_ILLUSTRATIONS.toast : null;
    default: {
      const fridge = FRIDGE_ILLUSTRATIONS[product.category];
      const scale = Math.min(MAX / fridge.width, MAX / fridge.height);
      return { source: fridge.source, width: fridge.width * scale, height: fridge.height * scale };
    }
  }
}

/**
 * @param highlightCritical amber background for critical items (Figma «04 · Prüfen»); elsewhere neutral
 *   (Figma «02 · Home»).
 */
export function ProductIllustration({
  product,
  size = 40,
  highlightCritical = false,
}: {
  product: Pick<RecognizedProduct, 'name' | 'category'>;
  size?: number;
  highlightCritical?: boolean;
}) {
  const art = pick(product);
  return (
    <View
      style={[
        styles.badge,
        {
          width: size,
          height: size,
          backgroundColor: highlightCritical && isCritical(product) ? colors.amberSoft : colors.surface,
        },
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
