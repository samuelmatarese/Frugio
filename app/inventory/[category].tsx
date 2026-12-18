// Products of one compartment in one storage location, sorted by date (Nr. 14).
// Swipe a row to the left to reveal «Austragen» (Nr. 13); it opens the same sheet as a tap.

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Entrance, useCompartmentZoomExit } from '@/components/CompartmentZoom';
import { ProductRow } from '@/components/product';
import { ProductSheet } from '@/components/ProductSheet';
import { SwipeRow } from '@/components/SwipeRow';
import { EmptyState, Header, Screen } from '@/components/ui';
import { byStorageLocation, CATEGORIES, type Category, type Product, type StorageLocation } from '@/domain';
import { useApp } from '@/state/AppProvider';
import { de } from '@/strings/de';
import { colors, space, typography } from '@/theme';

const isLocation = (v: unknown): v is StorageLocation => v === 'fridge' || v === 'freezer' || v === 'pantry';
const isCategory = (v: unknown): v is Category => CATEGORIES.includes(v as Category);

export default function CategoryScreen() {
  const params = useLocalSearchParams<{ category: string; location: string }>();
  const location: StorageLocation = isLocation(params.location) ? params.location : 'fridge';
  const category = isCategory(params.category) ? params.category : null;
  const { products } = useApp();
  const [sheetId, setSheetId] = useState<string | null>(null);
  const { onLayout } = useCompartmentZoomExit();

  const items = byStorageLocation(products, location).filter((p) => !category || p.category === category);
  const selected: Product | null = products.find((p) => p.id === sheetId && p.status === 'inStock') ?? null;

  return (
    <Screen onLayout={onLayout}>
      {/* No entrance for the header: the transition overlay ends exactly on this title and back arrow. */}
      <Header
        title={category ? de.category[category] : de.inventory.all}
        subtitle={de.inventory.listSubtitle(de.storageLocation[location], items.length)}
        onBack
      />
      <ScrollView contentContainerStyle={styles.content}>
        {items.length === 0 ? (
          <Entrance index={1}>
            <EmptyState text={de.inventory.empty} />
          </Entrance>
        ) : (
          <>
            {items.map((product, index) => (
              <Entrance key={product.id} index={index + 1}>
                {index > 0 && <View style={styles.divider} />}
                <SwipeRow
                  actionLabel={de.actions.takeOut}
                  onPress={() => setSheetId(product.id)}
                  onAction={() => setSheetId(product.id)}
                >
                  <View style={styles.row}>
                    <ProductRow product={product} />
                  </View>
                </SwipeRow>
              </Entrance>
            ))}
            <Entrance index={items.length + 1}>
              <Text style={[typography.caption, styles.hint]}>{de.inventory.listHint}</Text>
            </Entrance>
          </>
        )}
      </ScrollView>
      <ProductSheet product={selected} onClose={() => setSheetId(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: space[1], paddingBottom: space[6] * 2 },
  row: { backgroundColor: colors.surface },
  divider: { height: 1, backgroundColor: colors.border },
  hint: { color: colors.inkFaint, marginTop: space[4] },
});
