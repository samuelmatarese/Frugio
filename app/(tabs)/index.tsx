// Home (redesign «Home», header E): the tab bar with the wordmark and the menu, then Frugi's sentence about the
// most urgent item on its own flat card,
// then a shelf of the painted food that is due within 3 days (Phase 1) with its freshness bars, and the
// recipe idea. When nothing is due, a calm preview of what comes next; with an empty inventory, one cream
// button to photograph the first purchase. The reminder question (Nr. 6) is asked once, in Frugi's voice.

import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PAINTED, paintedFood } from '@/components/assets';
import { AvatarButton } from '@/components/AvatarButton';
import { FreshnessBar } from '@/components/FreshnessBar';
import { Em, FrugiSays } from '@/components/Frugi';
import { ProductRow, UrgencyBadge } from '@/components/product';
import { ProductSheet } from '@/components/ProductSheet';
import { TAB_BAR } from '@/components/metrics';
import { Button, Card, Loading, Screen, TabBar } from '@/components/ui';
import { daysLeft, dueSoon, inStock, sortByExpiry, today, type Product } from '@/domain';
import {
  getNotificationPermission,
  requestNotificationPermission,
  type PermissionState,
} from '@/services/notifications';
import { useApp } from '@/state/AppProvider';
import { de } from '@/strings/de';
import { colors, freshness, space, typography } from '@/theme';

const SHELF_MAX = 6;

export default function HomeScreen() {
  const { user, products, productsLoaded, refreshReminders, recipes } = useApp();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [permission, setPermission] = useState<PermissionState | null>(null);

  useFocusEffect(
    useCallback(() => {
      getNotificationPermission().then(setPermission);
    }, []),
  );

  if (!user) return null;
  const selected: Product | null = products.find((p) => p.id === selectedId && p.status === 'inStock') ?? null;
  const stock = sortByExpiry(inStock(products));
  const soon = sortByExpiry(dueSoon(products, today()));
  const idea = recipes?.[0];
  const ideaProducts = idea
    ? idea.productIds.map((id) => products.find((p) => p.id === id)).filter((p): p is Product => !!p)
    : [];

  const askPermission = async () => {
    setPermission(await requestNotificationPermission());
    await refreshReminders();
  };

  return (
    <Screen>
      {!productsLoaded ? (
        <Loading />
      ) : (
        <>
          <TabBar right={<AvatarButton />} />
          <ScrollView contentContainerStyle={styles.content}>
            <Card style={styles.say}>
              <FrugiSays sketchHeight={52} style={styles.sayRow}>
                <Say stock={stock} soon={soon} />
              </FrugiSays>
            </Card>

            {stock.length === 0 ? (
              <View style={styles.emptyBlock}>
                <Button label={de.home.photograph} icon="camera" onPress={() => router.push('/capture/photo')} />
              </View>
            ) : soon.length > 0 ? (
              <>
                <View style={styles.shelf}>
                  {soon.slice(0, SHELF_MAX).map((product) => (
                    <ShelfItem key={product.id} product={product} onPress={() => setSelectedId(product.id)} />
                  ))}
                </View>
                {soon.length > SHELF_MAX && (
                  <Button
                    label={de.home.showAll(soon.length)}
                    variant="link"
                    small
                    onPress={() => router.navigate('/inventory')}
                    style={styles.showAll}
                  />
                )}
                <Pressable
                  onPress={() => router.navigate('/recipes')}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.recipe, pressed && styles.pressed]}
                >
                  <View style={styles.trio}>
                    {(ideaProducts.length > 0 ? ideaProducts : soon).slice(0, 3).map((p, i) => (
                      <Image
                        key={p.id}
                        loading="eager"
                        source={PAINTED[paintedFood(p)].object}
                        style={[styles.trioImage, i > 0 && styles.trioOverlap]}
                        contentFit="contain"
                      />
                    ))}
                  </View>
                  <View style={styles.recipeText}>
                    <Text style={[typography.caption, styles.faint]}>{de.home.recipeIdea}</Text>
                    <Text style={[typography.bodyStrong, styles.ink]} numberOfLines={2}>
                      {idea ? idea.title : de.home.recipeIdeaHint}
                    </Text>
                    <Text style={[typography.caption, styles.muted]}>
                      {idea ? `${idea.durationMinutes} Min.` : de.home.recipeIdeaOpen}
                    </Text>
                  </View>
                </Pressable>
              </>
            ) : (
              <View>
                <Text style={[typography.caption, styles.muted, styles.sectionLabel]}>{de.home.next}</Text>
                {stock.slice(0, 3).map((product, index) => (
                  <View key={product.id}>
                    {index > 0 && <View style={styles.divider} />}
                    <ProductRow product={product} onPress={() => setSelectedId(product.id)} />
                  </View>
                ))}
              </View>
            )}

            {permission === 'undetermined' && stock.length > 0 && (
              <Card style={styles.reminder}>
                <FrugiSays size="small">{de.home.reminderSay}</FrugiSays>
                <Text style={[typography.bodySmall, styles.muted]}>{de.home.reminderText}</Text>
                <Button label={de.home.reminderYes} onPress={askPermission} />
                <Button label={de.home.reminderLater} variant="link" small onPress={() => setPermission('denied')} />
              </Card>
            )}
          </ScrollView>
        </>
      )}
      <ProductSheet product={selected} onClose={() => setSelectedId(null)} />
    </Screen>
  );
}

/** Frugi's sentence: the most urgent item, or that nothing is due, or that there is nothing yet. */
function Say({ stock, soon }: { stock: Product[]; soon: Product[] }) {
  if (stock.length === 0) {
    const [a, em, b] = de.home.sayEmpty;
    return (
      <>
        {a}
        <Em color={freshness.today}>{em}</Em>
        {b}
      </>
    );
  }
  const first = soon[0];
  if (!first) {
    const [a, em, b] = de.home.sayNothing;
    return (
      <>
        {a}
        <Em color={freshness.fresh}>{em}</Em>
        {b}
      </>
    );
  }
  const days = daysLeft(first.expiry, today());
  const [a, em, b] = days < 0 ? de.home.sayExpired(first.name) : de.home.sayDue(first.name, de.badge.left(days));
  return (
    <>
      {a}
      <Em color={days <= 0 ? freshness.today : days === 1 ? freshness.tomorrow : freshness.days2to3}>{em}</Em>
      {b}
    </>
  );
}

function ShelfItem({ product, onPress }: { product: Product; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={product.name}
      style={({ pressed }) => [styles.item, pressed && styles.pressed]}
    >
      <Image loading="eager" source={PAINTED[paintedFood(product)].large} style={styles.itemArt} contentFit="contain" />
      <Text style={[typography.bodyStrong, styles.ink]} numberOfLines={1}>
        {product.name}
      </Text>
      <UrgencyBadge expiry={product.expiry} />
      <FreshnessBar expiry={product.expiry} width={96} style={styles.itemBar} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: TAB_BAR.paddingHorizontal,
    paddingTop: space[1],
    gap: space[4],
    paddingBottom: space[6] * 2,
  },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
  faint: { color: colors.inkFaint },
  say: { paddingVertical: 12, paddingHorizontal: 14, marginBottom: space[1] },
  sayRow: { alignItems: 'center' },
  pressed: { opacity: 0.75 },
  emptyBlock: { paddingTop: 40 },
  shelf: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 18 },
  item: { width: '33.33%', paddingRight: 8, gap: 1 },
  itemArt: { width: '100%', aspectRatio: 1, marginBottom: 2 },
  itemBar: { marginTop: 6 },
  showAll: { alignSelf: 'flex-end', marginTop: -8 },
  recipe: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surfaceRaised,
    borderRadius: 16,
    padding: 12,
  },
  trio: { flexDirection: 'row', alignItems: 'center', width: 112 },
  trioImage: { width: 48, height: 48 },
  trioOverlap: { marginLeft: -16 },
  recipeText: { flex: 1, gap: 1 },
  sectionLabel: { marginBottom: 2 },
  divider: { height: 1, backgroundColor: colors.border },
  reminder: { gap: 10, padding: space[4] },
});
