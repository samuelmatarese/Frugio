// Recipe suggestions (Phase 6, Nr. 7): use up what expires within 3 days.

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { aiErrorText } from '@/components/AiErrorPanel';
import { AvatarButton } from '@/components/AvatarButton';
import { Icon } from '@/components/Icon';
import { RecipeHero } from '@/components/RecipeHero';
import { Badge, Button, Card, EmptyState, Header, Loading, Screen } from '@/components/ui';
import { keepRecipesUsingSoon, recipeInput, recipePhoto, shortProductName, today } from '@/domain';
import { AiError, getAi } from '@/services/ai';
import { useApp } from '@/state/AppProvider';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

export default function RecipesScreen() {
  const { products, productsLoaded, recipes, setRecipes } = useApp();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const { soon } = recipeInput(products, today());
  const soonIds = new Set(soon.map((p) => p.id));

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { soon: s, others: o } = recipeInput(products, today());
      const suggested = await getAi().suggestRecipes([...s, ...o]);
      setRecipes(keepRecipesUsingSoon(suggested, products, today()));
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  }, [products, setRecipes]);

  // Coming back to the tab after an error (e.g. the AI was down): try again.
  useFocusEffect(
    useCallback(() => {
      setError(null);
    }, []),
  );

  const shouldLoad = productsLoaded && recipes === null && soon.length > 0 && !loading && error === null;
  useEffect(() => {
    if (!shouldLoad) return;
    let cancelled = false;
    // Defer so the state change happens outside the effect body.
    const timer = setTimeout(() => {
      if (!cancelled) load();
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [shouldLoad, load]);

  const { others } = recipeInput(products, today());
  const inKitchen = soon.length + others.length;
  const shortName = (id: string) => shortProductName(products.find((p) => p.id === id)?.name ?? '');

  return (
    <Screen>
      <Header title={de.recipes.title} large right={<AvatarButton />} />
      {soon.length === 0 ? (
        <EmptyState text={de.recipes.empty} icon="book" />
      ) : loading ? (
        <Loading />
      ) : error !== null ? (
        <View style={styles.content}>
          <Card style={styles.errorCard}>
            <Text style={[typography.bodyStrong, { color: colors.tomato }]}>{de.ai.unavailableTitle}</Text>
            <Text style={[typography.bodySmall, { color: colors.ink }]}>
              {error instanceof AiError && error.code === 'notConfigured' ? aiErrorText(error) : de.recipes.aiError}
            </Text>
            <Button label={de.common.retry} icon="refresh" small onPress={load} />
          </Card>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <Text style={[typography.bodySmall, styles.muted]}>{de.recipes.basedOn(inKitchen)}</Text>
          {recipes?.length === 0 && <EmptyState text={de.recipes.noneFound} />}
          {recipes?.map((recipe, index) => {
            const saved = recipe.productIds.filter((id) => soonIds.has(id)).map(shortName);
            return (
              <Pressable
                key={`${recipe.title}-${index}`}
                onPress={() => router.push({ pathname: '/recipes/[index]', params: { index: String(index) } })}
                accessibilityRole="button"
                style={({ pressed }) => [styles.card, pressed && styles.pressed]}
              >
                <RecipeHero height={150} photo={recipePhoto(recipe, products)}>
                  {saved.length > 0 && (
                    <View style={styles.heroPill}>
                      <Badge label={de.recipes.saves(saved)} tone="basil" icon="leaf" />
                    </View>
                  )}
                </RecipeHero>
                <View style={styles.cardBody}>
                  <Text style={[typography.title, styles.ink]}>{recipe.title}</Text>
                  <View style={styles.meta}>
                    <Icon name="clock" size={16} color={colors.inkMuted} />
                    <Text style={[typography.bodySmall, styles.muted]}>
                      {de.recipes.minutes(recipe.durationMinutes)}
                    </Text>
                  </View>
                  <View style={styles.pills}>
                    <Badge label={de.recipes.usesCount(recipe.productIds.length)} tone="basil" icon="check" />
                    {recipe.missingIngredients.length > 0 && (
                      <Badge label={de.recipes.missingCount(recipe.missingIngredients.length)} />
                    )}
                  </View>
                </View>
              </Pressable>
            );
          })}
          {recipes && <Button label={de.recipes.moreIdeas} icon="refresh" variant="link" onPress={load} />}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: space[1], gap: space[4], paddingBottom: space[6] * 2 },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
  card: {
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  pressed: { opacity: 0.85 },
  heroPill: { position: 'absolute', left: 12, top: 12 },
  cardBody: { paddingHorizontal: space[4], paddingTop: 12, paddingBottom: space[4], gap: space[2] },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  errorCard: { backgroundColor: colors.tomatoSoft, borderColor: colors.tomatoSoft, borderRadius: radius.lg },
});
