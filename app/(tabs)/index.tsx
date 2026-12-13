// Home (Figma «02 · Home»): «Bald verbrauchen» – everything due within 3 days (Phase 1),
// recipe idea and reminder permission. «Einfrieren» and «Meine Bilanz» from Figma are not built
// (no requirement, see ROADMAP.md).

import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { PRODUCT_ILLUSTRATIONS } from '@/components/assets';
import { AvatarButton } from '@/components/AvatarButton';
import { Icon } from '@/components/Icon';
import { ProductRow } from '@/components/product';
import { ProductSheet } from '@/components/ProductSheet';
import { Button, Card, EmptyState, Header, Loading, Screen } from '@/components/ui';
import { dueSoon, inStock, today, type Product } from '@/domain';
import {
  getNotificationPermission,
  requestNotificationPermission,
  type PermissionState,
} from '@/services/notifications';
import { useApp } from '@/state/AppProvider';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

export default function HomeScreen() {
  const { user, products, productsLoaded, updateProduct, refreshReminders, recipes } = useApp();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [permission, setPermission] = useState<PermissionState | null>(null);

  useFocusEffect(
    useCallback(() => {
      getNotificationPermission().then(setPermission);
    }, []),
  );

  if (!user) return null;
  const selected: Product | null = products.find((p) => p.id === selectedId && p.status === 'inStock') ?? null;
  const now = new Date();
  const soon = dueSoon(products, today());
  const soonIds = new Set(soon.map((p) => p.id));
  const idea = recipes?.[0];

  const askPermission = async () => {
    setPermission(await requestNotificationPermission());
    await refreshReminders();
  };

  return (
    <Screen>
      <Header title={de.home.title} large right={<AvatarButton />} />
      {!productsLoaded ? (
        <Loading />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.greeting}>
            <Text style={[typography.title, styles.ink]}>{de.home.greeting(now.getHours(), user.name)}</Text>
            <Text style={[typography.bodySmall, styles.muted]}>{de.format.longDate(today())}</Text>
          </View>

          {permission === 'undetermined' && (
            <Card>
              <Text style={[typography.bodyStrong, styles.ink]}>{de.notifications.permissionTitle}</Text>
              <Text style={[typography.bodySmall, styles.muted]}>{de.notifications.permissionText}</Text>
              <View style={styles.row}>
                <Button label={de.notifications.allow} small onPress={askPermission} />
                <Button label={de.notifications.later} small variant="link" onPress={() => setPermission('denied')} />
              </View>
            </Card>
          )}

          <View style={styles.sectionHead}>
            <Text style={[typography.title, styles.ink, styles.flex]}>{de.home.dueSoon}</Text>
            <Text style={[typography.caption, styles.muted]}>{de.common.items(soon.length)}</Text>
          </View>
          <View style={styles.list}>
            {inStock(products).length === 0 ? (
              <EmptyState text={de.home.emptyInventory} icon="camera" />
            ) : soon.length === 0 ? (
              <EmptyState text={de.home.empty} icon="leaf" />
            ) : (
              soon.map((product, index) => (
                <View key={product.id}>
                  {index > 0 && <View style={styles.divider} />}
                  <ProductRow product={product} onPress={() => setSelectedId(product.id)}>
                    {index === 0 && (
                      <View style={styles.actions}>
                        <Button
                          label={de.actions.eaten}
                          small
                          variant="soft"
                          style={styles.flex}
                          onPress={() => updateProduct(product.id, { status: 'eaten' })}
                        />
                        <Button
                          label={de.actions.discarded}
                          small
                          variant="neutral"
                          style={styles.flex}
                          onPress={() => updateProduct(product.id, { status: 'discarded' })}
                        />
                      </View>
                    )}
                  </ProductRow>
                </View>
              ))
            )}
          </View>

          {soon.length > 0 && (
            <Pressable
              onPress={() => router.navigate('/recipes')}
              accessibilityRole="button"
              style={({ pressed }) => [styles.teaser, pressed && styles.pressed]}
            >
              <View style={styles.teaserArt}>
                <Image
                  loading="eager"
                  source={PRODUCT_ILLUSTRATIONS.pot.source}
                  style={{ width: PRODUCT_ILLUSTRATIONS.pot.width, height: PRODUCT_ILLUSTRATIONS.pot.height }}
                  contentFit="contain"
                />
              </View>
              <View style={styles.teaserText}>
                <Text style={[typography.caption, styles.muted]}>{de.home.recipeIdea}</Text>
                <Text style={[typography.bodyStrong, styles.ink]}>{idea ? idea.title : de.home.recipeIdeaHint}</Text>
                <Text style={[typography.caption, styles.muted]}>
                  {idea
                    ? de.home.recipeUses(idea.productIds.filter((id) => soonIds.has(id)).length, idea.durationMinutes)
                    : de.home.recipeIdeaOpen}
                </Text>
              </View>
              <Icon name="chev" size={20} />
            </Pressable>
          )}
        </ScrollView>
      )}
      <ProductSheet product={selected} onClose={() => setSelectedId(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: space[1], gap: space[4], paddingBottom: space[6] * 2 },
  flex: { flex: 1 },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
  greeting: { gap: 2 },
  row: { flexDirection: 'row', gap: space[2], alignItems: 'center' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  // Figma card «Bald verbrauchen»: 16 / 4 px padding, rows separated by 1 px lines.
  list: {
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    paddingHorizontal: space[4],
    paddingVertical: space[1],
  },
  divider: { height: 1, backgroundColor: colors.border },
  actions: { flexDirection: 'row', gap: space[2], paddingBottom: 12 },
  teaser: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    padding: space[4],
  },
  pressed: { opacity: 0.8 },
  teaserArt: {
    width: 56,
    height: 56,
    borderRadius: radius.sm,
    backgroundColor: colors.basilSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  teaserText: { flex: 1, gap: 2 },
});
