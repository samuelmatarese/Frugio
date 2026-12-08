// Products of one compartment in one storage location, sorted by date (Nr. 14), Figma «09».
// Swipe a row to the left to reveal «Entfernen» (Nr. 13); tapping a row opens the details.

import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Entrance, useCompartmentZoomExit } from '@/components/CompartmentZoom';
import { Icon } from '@/components/Icon';
import { CriticalIcon, expiryText } from '@/components/product';
import { ProductSheet } from '@/components/ProductSheet';
import { SwipeRow } from '@/components/SwipeRow';
import { Badge, EmptyState, Header, Screen } from '@/components/ui';
import {
  byStorageLocation,
  CATEGORIES,
  daysLeft,
  isCritical,
  today,
  urgency,
  type Category,
  type Product,
  type StorageLocation,
} from '@/domain';
import { useApp } from '@/state/AppProvider';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

const isLocation = (v: unknown): v is StorageLocation => v === 'fridge' || v === 'freezer' || v === 'pantry';
const isCategory = (v: unknown): v is Category => CATEGORIES.includes(v as Category);

export default function CategoryScreen() {
  const params = useLocalSearchParams<{ category: string; location: string }>();
  const location: StorageLocation = isLocation(params.location) ? params.location : 'fridge';
  const category = isCategory(params.category) ? params.category : null;
  const { products } = useApp();
  const [sheet, setSheet] = useState<{ id: string; remove: boolean } | null>(null);
  const { onLayout } = useCompartmentZoomExit();

  const items = byStorageLocation(products, location).filter((p) => !category || p.category === category);
  const selected: Product | null = products.find((p) => p.id === sheet?.id && p.status === 'inStock') ?? null;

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
            {/* The card rises with its first row, so it never shows up empty. */}
            <Entrance>
              <View style={styles.card}>
                {items.map((product, index) => (
                  <Entrance key={product.id} index={index + 1}>
                    {index > 0 && <View style={styles.divider} />}
                    <SwipeRow
                      actionLabel={de.actions.remove}
                      onPress={() => setSheet({ id: product.id, remove: false })}
                      onAction={() => setSheet({ id: product.id, remove: true })}
                    >
                      <Row product={product} />
                    </SwipeRow>
                  </Entrance>
                ))}
              </View>
            </Entrance>
            <Entrance index={items.length + 1}>
              <View style={styles.hint}>
                <Icon name="info" size={14} color={colors.inkMuted} />
                <Text style={[typography.caption, styles.muted, styles.flex]}>{de.inventory.listHint}</Text>
              </View>
            </Entrance>
          </>
        )}
      </ScrollView>
      <ProductSheet product={selected} startWithRemove={sheet?.remove ?? false} onClose={() => setSheet(null)} />
    </Screen>
  );
}

/** Figma «09» row: name with pills, date line (amber when it needs attention), «Frisch» or status pill. */
function Row({ product }: { product: Product }) {
  const u = urgency(product.expiry, today());
  const left = daysLeft(product.expiry, today());
  const attention = u.kind !== 'none';
  // «heute», «morgen» and «gestern» are already relative, so the second part shows the quantity instead.
  const dateLine = de.product.detailLine(
    expiryText(product.expiry),
    attention && Math.abs(left) > 1 ? de.product.relative(left) : de.common.quantity(product.quantity),
  );
  return (
    <View style={styles.row}>
      <View style={styles.flex}>
        <View style={styles.nameLine}>
          <Text style={[typography.bodyStrong, styles.ink, styles.name]}>{product.name}</Text>
          {product.expiry.source === 'estimate' && <Badge label={de.common.estimate} />}
          {isCritical(product) && attention && <CriticalIcon />}
        </View>
        <Text
          style={[
            typography.caption,
            {
              color:
                u.kind === 'expired' || u.kind === 'today' ? colors.tomato : attention ? colors.amber : colors.inkMuted,
            },
          ]}
        >
          {dateLine}
        </Text>
      </View>
      {!attention && <Badge label={de.product.fresh} tone="basil" icon="leaf" />}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
  content: { paddingHorizontal: 20, paddingTop: space[1], gap: 12, paddingBottom: space[6] * 2 },
  card: {
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  divider: { height: 1, backgroundColor: colors.border },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingVertical: 12,
    paddingLeft: space[4],
    paddingRight: space[4],
    backgroundColor: colors.surfaceRaised,
  },
  nameLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: space[2], rowGap: space[1] },
  name: { flexShrink: 1 },
  hint: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
});
