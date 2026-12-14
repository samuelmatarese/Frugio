// Header area of a recipe, Figma «12 · Rezepte» and «13 · Rezept»: a food photo.
// The AI does not deliver photos, so the app uses the two photos from Figma where they fit the dish
// (see `recipePhoto`) and the Figma pot illustration on basil-soft for all other recipes.

import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { RecipePhoto } from '@/domain';
import { colors } from '@/theme';

import { PRODUCT_ILLUSTRATIONS } from './assets';

const PHOTOS: Record<RecipePhoto, number> = {
  chickenPan: require('../../assets/recipes/chicken-spinach-pan.jpg'),
  lentilSoup: require('../../assets/recipes/lentil-soup.jpg'),
};

export function RecipeHero({
  height,
  photo,
  children,
}: {
  height: number;
  photo: RecipePhoto | null;
  children?: ReactNode;
}) {
  const scale = height / 150;
  return (
    <View style={[styles.hero, { height }]}>
      {photo ? (
        <Image
          loading="eager"
          source={PHOTOS[photo]}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          accessible={false}
        />
      ) : (
        <Image
          loading="eager"
          source={PRODUCT_ILLUSTRATIONS.pot.source}
          style={{ width: 108 * scale, height: 84 * scale }}
          contentFit="contain"
        />
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.basilSoft, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
