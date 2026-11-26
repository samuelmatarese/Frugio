// Products of one compartment (or all) in one storage location, sorted by date (Nr. 14).

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { ProductRow } from '@/components/product';
import { ProductSheet } from '@/components/ProductSheet';
import { Card, EmptyState, Header, Screen } from '@/components/ui';
import { byStorageLocation, CATEGORIES, type Category, type Product, type StorageLocation } from '@/domain';
import { useApp } from '@/state/AppProvider';
import { de } from '@/strings/de';
import { colors, space } from '@/theme';

const isLocation = (v: unknown): v is StorageLocation => v === 'fridge' || v === 'freezer' || v === 'pantry';
const isCategory = (v: unknown): v is Category => CATEGORIES.includes(v as Category);

export default function CategoryScreen() {
  const params = useLocalSearchParams<{ category: string; location: string }>();
  const location: StorageLocation = isLocation(params.location) ? params.location : 'fridge';
  const category = isCategory(params.category) ? params.category : null;
  const { products } = useApp();
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const items = byStorageLocation(products, location).filter((p) => !category || p.category === category);
  const selected: Product | null = products.find((p) => p.id === selectedId && p.status === 'inStock') ?? null;

  return (
    <Screen>
      <Header
        title={category ? de.category[category] : de.inventory.all}
        subtitle={de.inventory.listSubtitle(de.storageLocation[location], items.length)}
        onBack
      />
      <ScrollView contentContainerStyle={styles.content}>
        {items.length === 0 ? (
          <EmptyState text={de.inventory.empty} />
        ) : (
          <Card style={styles.list}>
            {items.map((product, index) => (
              <View key={product.id}>
                {index > 0 && <View style={styles.divider} />}
                <ProductRow product={product} showLocation={false} onPress={() => setSelectedId(product.id)} />
              </View>
            ))}
          </Card>
        )}
      </ScrollView>
      <ProductSheet product={selected} onClose={() => setSelectedId(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], paddingBottom: space[6] * 2 },
  list: { paddingVertical: space[2] },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: space[1] },
});
