// Inventory by storage location (Nr. 14): switch Kühlschrank / Tiefkühler / Vorrat, compartments per category.

import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { CategoryIcon, UrgencyBadge } from '@/components/product';
import { EmptyState, Header, Screen, Segmented } from '@/components/ui';
import { byStorageLocation, CATEGORIES, type Category, type Product, type StorageLocation } from '@/domain';
import { useApp } from '@/state/AppProvider';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

const LOCATIONS: StorageLocation[] = ['fridge', 'freezer', 'pantry'];

export default function InventoryScreen() {
  const { products } = useApp();
  const [location, setLocation] = useState<StorageLocation>('fridge');
  const items = byStorageLocation(products, location);

  const open = (category: Category | 'all') =>
    router.push({ pathname: '/inventory/[category]', params: { category, location } });

  return (
    <Screen>
      <Header title={de.inventory.title(location)} large />
      <ScrollView contentContainerStyle={styles.content}>
        <Segmented
          options={LOCATIONS.map((value) => ({ value, label: de.storageLocation[value] }))}
          value={location}
          onChange={setLocation}
        />
        {items.length === 0 ? (
          <EmptyState text={de.inventory.empty} />
        ) : (
          <>
            <Tile title={de.inventory.all} items={items} onPress={() => open('all')} wide />
            <View style={styles.grid}>
              {CATEGORIES.map((category) => (
                <Tile
                  key={category}
                  title={de.category[category]}
                  category={category}
                  items={items.filter((p) => p.category === category)}
                  onPress={() => open(category)}
                />
              ))}
            </View>
            <Text style={[typography.caption, styles.hint]}>{de.inventory.hint}</Text>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

function Tile({
  title,
  category,
  items,
  onPress,
  wide = false,
}: {
  title: string;
  category?: Category;
  items: Product[];
  onPress: () => void;
  wide?: boolean;
}) {
  // items are sorted by date: the first one is the most urgent.
  const first = items[0];
  return (
    <Pressable
      onPress={onPress}
      disabled={items.length === 0}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.tile,
        wide && styles.tileWide,
        items.length === 0 && styles.tileEmpty,
        pressed && { opacity: 0.8 },
      ]}
    >
      <View style={styles.tileTop}>
        {category && <CategoryIcon category={category} size={32} />}
        <Text style={[typography.label, styles.tileTitle]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={[typography.label, styles.count]}>{items.length}</Text>
      </View>
      {first && <UrgencyBadge expiry={first.expiry} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: space[4], gap: space[4], paddingBottom: space[6] * 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  tile: {
    width: '48.5%',
    minHeight: 96,
    backgroundColor: colors.basilSoft,
    borderRadius: radius.lg,
    padding: space[2] + 4,
    gap: space[2],
    justifyContent: 'space-between',
  },
  tileWide: { width: '100%', minHeight: 64, backgroundColor: colors.surfaceRaised, borderWidth: 1, borderColor: colors.border },
  tileEmpty: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  tileTop: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  tileTitle: { flex: 1, color: colors.ink },
  count: {
    color: colors.ink,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.pill,
    minWidth: 24,
    textAlign: 'center',
    paddingHorizontal: 6,
    overflow: 'hidden',
  },
  hint: { color: colors.inkMuted, textAlign: 'center' },
});
