// Header area of a recipe (redesign «Rezepte»): instead of made-up food photos, the painted ingredients
// from your kitchen that the recipe uses up, overlapping like a small still life.

import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Product } from '@/domain';

import { PAINTED, paintedFood } from './assets';

export function RecipeHero({
  height,
  products,
  children,
}: {
  height: number;
  /** The recipe's products from the inventory, most urgent first. */
  products: Pick<Product, 'id' | 'name' | 'category'>[];
  children?: ReactNode;
}) {
  const size = height;
  return (
    <View style={[styles.hero, { height }]}>
      {products.slice(0, 3).map((p, i) => (
        <Image
          key={p.id}
          loading="eager"
          source={PAINTED[paintedFood(p)].object}
          style={{ width: size, height: size, marginLeft: i === 0 ? 0 : -size * 0.32 }}
          contentFit="contain"
          accessible={false}
        />
      ))}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center' },
});
