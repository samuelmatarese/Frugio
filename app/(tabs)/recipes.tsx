// Recipe suggestions (Phase 6, Nr. 7): use up what expires within 3 days.

import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { aiErrorText } from '@/components/AiErrorPanel';
import { Badge, Button, Card, EmptyState, Header, Loading, Screen } from '@/components/ui';
import { keepRecipesUsingSoon, recipeInput, today } from '@/domain';
import { getAi } from '@/services/ai';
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

  const nameOf = (id: string) => products.find((p) => p.id === id)?.name ?? '';

  return (
    <Screen>
      <Header title={de.recipes.title} subtitle={de.recipes.subtitle} large />
      {soon.length === 0 ? (
        <EmptyState text={de.recipes.empty} icon="book-open" />
      ) : loading ? (
        <Loading />
      ) : error !== null ? (
        <View style={styles.content}>
          <Card style={styles.errorCard}>
            <Text style={[typography.bodyStrong, { color: colors.tomato }]}>{de.ai.unavailableTitle}</Text>
            <Text style={[typography.bodySmall, { color: colors.ink }]}>{aiErrorText(error)}</Text>
            <Button label={de.common.retry} icon="refresh-cw" small onPress={load} />
          </Card>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          {recipes?.length === 0 && <EmptyState text={de.recipes.noneFound} />}
          {recipes?.map((recipe, index) => (
            <Pressable
              key={`${recipe.title}-${index}`}
              onPress={() => router.push({ pathname: '/recipes/[index]', params: { index: String(index) } })}
              accessibilityRole="button"
            >
              <Card>
                <View style={styles.titleRow}>
                  <Text style={[typography.title, styles.flex, { color: colors.ink }]}>{recipe.title}</Text>
                  <Feather name="chevron-right" size={22} color={colors.ink} />
                </View>
                <Badge label={de.recipes.minutes(recipe.durationMinutes)} icon="clock" />
                <View style={styles.uses}>
                  {recipe.productIds.map((id) => (
                    <Badge
                      key={id}
                      label={nameOf(id)}
                      tone={soonIds.has(id) ? 'amber' : 'basil'}
                      icon={soonIds.has(id) ? 'alert-circle' : undefined}
                    />
                  ))}
                </View>
              </Card>
            </Pressable>
          ))}
          {recipes && (
            <Button label={de.recipes.refresh} icon="refresh-cw" variant="secondary" onPress={load} />
          )}
        </ScrollView>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[4], paddingBottom: space[6] * 2 },
  flex: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  uses: { flexDirection: 'row', flexWrap: 'wrap', gap: space[1] + 2 },
  errorCard: { backgroundColor: colors.tomatoSoft, borderColor: colors.tomatoSoft, borderRadius: radius.lg },
});
