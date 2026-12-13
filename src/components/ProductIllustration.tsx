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
      // ASSUMPTION: «other» is mostly dry goods from the pantry (pasta, rice, flour), so the pasta
      // pack stands in for everything that is not bread. A neutral picture would need a new design.
      return has('brot', 'toast', 'zopf', 'gipfeli', 'brötli')
        ? PRODUCT_ILLUSTRATIONS.toast
        : PRODUCT_ILLUSTRATIONS.pasta;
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
      {/* eager: expo-image loads lazily on the web by default, and inside the presentation's 3D-transformed
          phone the browser never counts the image as visible, so it never loaded (same for all app images) */}
      <Image
        loading="eager"
        source={art.source}
        style={{ width: art.width, height: art.height }}
        contentFit="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
