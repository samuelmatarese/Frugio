// Recipe detail (Phase 6), Figma «13 · Rezept»: ingredients «in deiner Küche» and «du brauchst», steps.
// «Ich habe das gekocht» marks the used products as eaten (Nr. 13).
// Not built (no requirement): photo, difficulty, servings, «Auf Einkaufsliste».

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/Icon';
import { expiryText, UrgencyBadge } from '@/components/product';
import { RecipeHero } from '@/components/RecipeHero';
import { Badge, Button, EmptyState, Header, Screen } from '@/components/ui';
import { recipePhoto, today, urgency, type Product } from '@/domain';
import { useApp } from '@/state/AppProvider';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

export default function RecipeScreen() {
  const { index } = useLocalSearchParams<{ index: string }>();
  const { recipes, products, updateProduct, setRecipes } = useApp();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const recipe = recipes?.[Number(index)];

  if (!recipe) {
    return (
      <Screen>
        <Header title={de.recipes.title} onBack />
        <EmptyState text={de.recipes.notFound} />
      </Screen>
    );
  }

  const used = recipe.productIds
    .map((id) => products.find((p) => p.id === id && p.status === 'inStock'))
    .filter((p): p is Product => p !== undefined);
  const steps = recipe.instructions
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  const cooked = async () => {
    setBusy(true);
    try {
      for (const product of used) await updateProduct(product.id, { status: 'eaten' });
      setRecipes(null);
      router.back();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={{ paddingBottom: space[6] }}>
        <RecipeHero height={259} photo={recipePhoto(recipe, products)} />
        <View style={styles.content}>
          <Text style={[typography.display, styles.ink]}>{recipe.title}</Text>
          <View style={styles.meta}>
            <Icon name="clock" size={16} color={colors.inkMuted} />
            <Text style={[typography.bodySmall, styles.muted]}>{de.recipes.minutes(recipe.durationMinutes)}</Text>
          </View>

          <Text style={[typography.label, styles.ink, styles.sectionLabel]}>{de.recipes.inKitchen}</Text>
          <View style={styles.card}>
            {used.map((product, i) => (
              <View key={product.id}>
                {i > 0 && <View style={styles.divider} />}
                <View style={styles.row}>
                  <View style={styles.flex}>
                    <Text style={[typography.label, styles.ink]}>
                      {product.quantity > 1 ? `${product.name}, ${de.common.quantity(product.quantity)}` : product.name}
                    </Text>
                    <Text style={[typography.caption, styles.muted]}>
                      {de.storageLocation[product.storageLocation]} · {expiryText(product.expiry)}
                    </Text>
                  </View>
                  {urgency(product.expiry, today()).kind === 'none' ? (
                    <Badge label={de.product.fresh} tone="basil" icon="leaf" />
                  ) : (
                    <UrgencyBadge expiry={product.expiry} />
                  )}
                </View>
              </View>
            ))}
          </View>

          <Text style={[typography.label, styles.ink, styles.sectionLabel]}>{de.recipes.youNeed}</Text>
          <View style={styles.card}>
            {recipe.missingIngredients.length === 0 ? (
              <View style={styles.row}>
                <Text style={[typography.bodySmall, styles.muted]}>{de.recipes.nothingElse}</Text>
              </View>
            ) : (
              recipe.missingIngredients.map((name, i) => (
                <View key={name}>
                  {i > 0 && <View style={styles.divider} />}
                  <View style={styles.row}>
                    <View style={styles.flex}>
                      <Text style={[typography.label, styles.ink]}>{name}</Text>
                      <Text style={[typography.caption, styles.muted]}>{de.recipes.notInKitchen}</Text>
                    </View>
                  </View>
                </View>
              ))
            )}
          </View>

          <Text style={[typography.label, styles.ink, styles.sectionLabel]}>{de.recipes.steps}</Text>
          {steps.map((step, i) => (
            <View key={i} style={styles.step}>
              <View style={styles.stepNumber}>
                <Text style={[typography.label, { color: colors.basil }]}>{i + 1}</Text>
              </View>
              <Text style={[typography.bodySmall, styles.ink, styles.flex]}>{step}</Text>
            </View>
          ))}
        </View>
      </ScrollView>

      <SafeAreaView edges={['top']} style={styles.backWrap} pointerEvents="box-none">
        <Pressable
          onPress={() => router.back()}
          style={styles.back}
          accessibilityRole="button"
          accessibilityLabel={de.common.back}
        >
          <Icon name="back" size={22} />
        </Pressable>
      </SafeAreaView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space[4]) }]}>
        <Button label={de.recipes.cooked} icon="check" onPress={cooked} loading={busy} disabled={used.length === 0} />
        <Text style={[typography.caption, styles.muted, styles.center]}>{de.recipes.cookedHint}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  flex: { flex: 1 },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
  center: { textAlign: 'center' },
  content: { paddingHorizontal: 20, paddingTop: space[4], gap: space[2] },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  sectionLabel: { marginTop: space[2] },
  card: {
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: space[4],
    paddingVertical: space[1],
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingVertical: space[2] },
  divider: { height: 1, backgroundColor: colors.border },
  step: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.basilSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backWrap: { position: 'absolute', left: 16, top: 0 },
  back: {
    marginTop: 12,
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: space[2],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
});
