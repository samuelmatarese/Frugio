// Home: «Bald verbrauchen» – everything due within 3 days (Phase 1), recipe idea, reminder permission.

import { Feather } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ProductRow } from '@/components/product';
import { ProductSheet } from '@/components/ProductSheet';
import { Button, Card, EmptyState, Header, Loading, Screen, SectionTitle } from '@/components/ui';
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
  const { user, products, productsLoaded, updateProduct, refreshReminders } = useApp();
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
  const initials = user.name.slice(0, 2).toUpperCase();

  const askPermission = async () => {
    setPermission(await requestNotificationPermission());
    await refreshReminders();
  };

  return (
    <Screen>
      <Header
        title={de.home.title}
        large
        right={
          <Pressable
            onPress={() => router.push('/menu')}
            style={styles.avatar}
            accessibilityRole="button"
            accessibilityLabel={de.home.openMenu}
          >
            <Text style={[typography.label, { color: colors.basil }]}>{initials}</Text>
          </Pressable>
        }
      />
      {!productsLoaded ? (
        <Loading />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View>
            <Text style={[typography.title, { color: colors.ink }]}>{de.home.greeting(now.getHours(), user.name)}</Text>
            <Text style={[typography.bodySmall, styles.muted]}>{de.format.longDate(today())}</Text>
          </View>

          {permission === 'undetermined' && (
            <Card>
              <Text style={[typography.bodyStrong, { color: colors.ink }]}>{de.notifications.permissionTitle}</Text>
              <Text style={[typography.bodySmall, styles.muted]}>{de.notifications.permissionText}</Text>
              <View style={styles.row}>
                <Button label={de.notifications.allow} small onPress={askPermission} />
                <Button label={de.notifications.later} small variant="link" onPress={() => setPermission('denied')} />
              </View>
            </Card>
          )}

          <SectionTitle
            title={de.home.dueSoon}
            right={<Text style={[typography.caption, styles.muted]}>{de.common.items(soon.length)}</Text>}
          />
          <Card style={styles.list}>
            {inStock(products).length === 0 ? (
              <EmptyState text={de.home.emptyInventory} icon="camera" />
            ) : soon.length === 0 ? (
              <EmptyState text={de.home.empty} icon="smile" />
            ) : (
              soon.map((product, index) => (
                <View key={product.id}>
                  {index > 0 && <View style={styles.divider} />}
                  <ProductRow product={product} onPress={() => setSelectedId(product.id)}>
                    {index === 0 && (
                      <View style={styles.row}>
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
                          variant="danger"
                          style={styles.flex}
                          onPress={() => updateProduct(product.id, { status: 'discarded' })}
                        />
                      </View>
                    )}
                  </ProductRow>
                </View>
              ))
            )}
          </Card>

          {soon.length > 0 && (
            <Pressable onPress={() => router.navigate('/recipes')} accessibilityRole="button">
              <Card style={styles.recipeCard}>
                <View style={styles.recipeIcon}>
                  <Feather name="book-open" size={24} color={colors.basil} />
                </View>
                <View style={styles.flex}>
                  <Text style={[typography.caption, styles.muted]}>{de.home.recipeIdea}</Text>
                  <Text style={[typography.bodyStrong, { color: colors.ink }]}>{de.home.recipeIdeaHint}</Text>
                </View>
                <Feather name="chevron-right" size={22} color={colors.ink} />
              </Card>
            </Pressable>
          )}
        </ScrollView>
      )}
      <ProductSheet product={selected} onClose={() => setSelectedId(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[4], paddingBottom: space[6] * 2 },
  muted: { color: colors.inkMuted },
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: space[2], alignItems: 'center' },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.basilSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: { paddingVertical: space[2] },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: space[1] },
  recipeCard: { flexDirection: 'row', alignItems: 'center', gap: space[4] - 4 },
  recipeIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.sm,
    backgroundColor: colors.basilSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
