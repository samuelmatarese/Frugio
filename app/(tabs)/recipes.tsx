// Recipe suggestions (Phase 6, Nr. 7): use up what expires within 3 days.

import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { aiErrorText } from '@/components/AiErrorPanel';
import { AvatarButton } from '@/components/AvatarButton';
import { RecipeHero } from '@/components/RecipeHero';
import { Button, Card, EmptyState, TabBar, Loading, Screen } from '@/components/ui';
import { TAB_BAR } from '@/components/metrics';
import { keepRecipesUsingSoon, recipeInput, shortProductName, sortByExpiry, today, type Product } from '@/domain';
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
  const recipeProducts = (ids: string[]) =>
    sortByExpiry(ids.map((id) => products.find((p) => p.id === id)).filter((p): p is Product => !!p));

  return (
    <Screen>
      <TabBar title={de.recipes.title} right={<AvatarButton />} />
      {soon.length === 0 ? (
        <EmptyState text={de.recipes.empty} icon="book" />
      ) : loading ? (
        <Loading />
      ) : error !== null ? (
        <View style={styles.content}>
          <Card style={styles.errorCard}>
            <Text style={[typography.bodyStrong, { color: colors.ink }]}>{de.ai.unavailableTitle}</Text>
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
                <RecipeHero height={64} products={recipeProducts(recipe.productIds)} />
                <Text style={[typography.bodyStrong, styles.ink]}>{recipe.title}</Text>
                <Text style={[typography.caption, styles.muted]}>
                  {de.recipes.minutes(recipe.durationMinutes)}
                  {saved.length > 0 ? ' · ' : ''}
                  {saved.length > 0 && <Text style={styles.saved}>{saved.join(', ')}</Text>}
                </Text>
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
  content: { paddingHorizontal: TAB_BAR.paddingHorizontal, paddingTop: space[1], gap: 12, paddingBottom: space[6] * 2 },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
  saved: { fontFamily: typography.caption.fontFamily, fontStyle: 'normal', color: colors.inkMuted },
  card: { backgroundColor: colors.surfaceRaised, borderRadius: radius.lg, padding: 14, paddingTop: 10, gap: 3 },
  pressed: { opacity: 0.85 },
  errorCard: { backgroundColor: colors.surfaceRaised, borderRadius: radius.lg },
});
