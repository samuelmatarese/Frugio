// Recipe detail (Phase 6): ingredients «in deiner Küche» and «du brauchst», steps.

import { useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { ProductRow } from '@/components/product';
import { Badge, Card, EmptyState, Header, Screen, SectionTitle } from '@/components/ui';
import { useApp } from '@/state/AppProvider';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

export default function RecipeScreen() {
  const { index } = useLocalSearchParams<{ index: string }>();
  const { recipes, products } = useApp();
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
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => p !== undefined);
  const steps = recipe.instructions
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <Screen>
      <Header title={recipe.title} onBack />
      <ScrollView contentContainerStyle={styles.content}>
        <Badge label={de.recipes.minutes(recipe.durationMinutes)} icon="clock" />

        <SectionTitle title={de.recipes.inKitchen} />
        <Card style={styles.list}>
          {used.map((product) => (
            <ProductRow key={product.id} product={product} />
          ))}
        </Card>

        <SectionTitle title={de.recipes.youNeed} />
        <Card>
          {recipe.missingIngredients.length === 0 ? (
            <Text style={[typography.body, styles.muted]}>{de.recipes.nothingElse}</Text>
          ) : (
            recipe.missingIngredients.map((name) => (
              <Text key={name} style={[typography.body, { color: colors.ink }]}>
                • {name}
              </Text>
            ))
          )}
        </Card>

        <SectionTitle title={de.recipes.steps} />
        {steps.map((step, i) => (
          <View key={i} style={styles.step}>
            <View style={styles.stepNumber}>
              <Text style={[typography.label, { color: colors.basil }]}>{i + 1}</Text>
            </View>
            <Text style={[typography.body, styles.flex, { color: colors.ink }]}>{step}</Text>
          </View>
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[4] - 4, paddingBottom: space[6] * 2 },
  list: { paddingVertical: space[1] },
  muted: { color: colors.inkMuted },
  flex: { flex: 1 },
  step: { flexDirection: 'row', gap: space[4] - 4, alignItems: 'flex-start' },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    backgroundColor: colors.basilSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
