// Inventory by storage location (Nr. 14), Figma «08 · Kühlschrank»:
// search, switch Kühlschrank / Tiefkühler / Vorrat (only Kühlschrank can be opened for now), and a picture of the storage place with one
// compartment per category. Tapping a compartment lists its items sorted by date.

import { router } from 'expo-router';
import { useState } from 'react';
import { Animated, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { ICONS } from '@/components/assets';
import { AvatarButton } from '@/components/AvatarButton';
import { chromeLayer, useCompartmentZoom, type CompartmentShape } from '@/components/CompartmentZoom';
import { InfoHint, StorageView } from '@/components/FridgeView';
import { ProductRow } from '@/components/product';
import { ProductSheet } from '@/components/ProductSheet';
import { Card, EmptyState, TabBar, Screen, Segmented } from '@/components/ui';
import { TAB_BAR } from '@/components/metrics';
import { byStorageLocation, inStock, sortByExpiry, type Category, type Product, type StorageLocation } from '@/domain';
import { useApp } from '@/state/AppProvider';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';
import { TintedImage } from '@/components/TintedImage';

const LOCATIONS: StorageLocation[] = ['fridge', 'freezer', 'pantry'];
// Figma only designs the fridge, so Tiefkühler and Vorrat are visible but cannot be opened (team decision).
// Their items stay reachable through the search and on Home.
const ENABLED_LOCATIONS: StorageLocation[] = ['fridge'];

export default function InventoryScreen() {
  const { products } = useApp();
  const [location, setLocation] = useState<StorageLocation>('fridge');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const searching = query.trim().length > 0;
  const results = searching
    ? sortByExpiry(inStock(products).filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase())))
    : [];
  const selected: Product | null = products.find((p) => p.id === selectedId && p.status === 'inStock') ?? null;

  const { progress, active, open: zoomInto } = useCompartmentZoom<Category>();
  const open = (category: Category, shape: CompartmentShape | null) =>
    zoomInto(
      category,
      // Same subtitle as the list's header, so the overlay can end exactly on it.
      shape && {
        ...shape,
        subtitle: de.inventory.listSubtitle(
          de.storageLocation[location],
          byStorageLocation(products, location).filter((p) => p.category === category).length,
        ),
      },
      () => router.push({ pathname: '/inventory/[category]', params: { category, location } }),
    );
  // Title, search, switch and hint leave first while the tapped compartment grows into the page.
  const chrome = active ? chromeLayer(progress) : null;

  return (
    <Screen>
      <Animated.View style={chrome}>
        <TabBar title={de.inventory.title(location)} right={<AvatarButton />} />
      </Animated.View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Animated.View style={[styles.search, chrome]}>
          <TintedImage source={ICONS.search} style={styles.searchIcon} tintColor={colors.inkMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={de.inventory.search}
            placeholderTextColor={colors.inkMuted}
            style={[typography.body, styles.searchInput]}
            returnKeyType="search"
            clearButtonMode="while-editing"
            accessibilityLabel={de.inventory.search}
          />
        </Animated.View>

        {searching ? (
          results.length === 0 ? (
            <EmptyState text={de.inventory.noResults} icon="search" />
          ) : (
            <Card style={styles.results}>
              {results.map((product, index) => (
                <View key={product.id}>
                  {index > 0 && <View style={styles.divider} />}
                  <ProductRow product={product} onPress={() => setSelectedId(product.id)} />
                </View>
              ))}
            </Card>
          )
        ) : (
          <>
            <Animated.View style={chrome}>
              <Segmented
                options={LOCATIONS.map((value) => ({
                  value,
                  label: de.storageLocation[value],
                  disabled: !ENABLED_LOCATIONS.includes(value),
                }))}
                value={location}
                onChange={setLocation}
              />
            </Animated.View>
            <StorageView
              location={location}
              products={byStorageLocation(products, location)}
              onOpen={open}
              zoom={{ progress, active }}
            />
            <Animated.View style={chrome}>
              <InfoHint>{de.inventory.hint}</InfoHint>
            </Animated.View>
          </>
        )}
      </ScrollView>
      <ProductSheet product={selected} onClose={() => setSelectedId(null)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: TAB_BAR.paddingHorizontal,
    paddingTop: space[1],
    gap: space[4],
    paddingBottom: space[6] * 2,
  },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    // Figma: «Rahmen in ink-muted, nicht border»
    borderColor: colors.inkMuted,
    borderRadius: radius.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  searchIcon: { width: 20, height: 20 },
  searchInput: { flex: 1, color: colors.ink, padding: 0 },
  results: { paddingVertical: space[2] },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: space[1] },
});
