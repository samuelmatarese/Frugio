// Header area of a recipe. Figma shows a photo here; the AI does not deliver photos, so the prototype
// shows the Figma pot illustration on basil-soft instead.
// ASSUMPTION: no recipe photos in the prototype (no free image source that fits the requirements).

import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors } from '@/theme';

import { PRODUCT_ILLUSTRATIONS } from './assets';

export function RecipeHero({ height, children }: { height: number; children?: ReactNode }) {
  const scale = height / 150;
  return (
    <View style={[styles.hero, { height }]}>
      <Image
        source={PRODUCT_ILLUSTRATIONS.pot.source}
        style={{ width: 108 * scale, height: 84 * scale }}
        contentFit="contain"
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.basilSoft, alignItems: 'center', justifyContent: 'center' },
});
