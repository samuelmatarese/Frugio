// Bottom sheet for one product: details, «Gegessen» / «Weggeworfen» (Nr. 13), scan or change date.

import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isCritical, type Product, type ProductStatus } from '@/domain';
import { useApp } from '@/state/AppProvider';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

import { UrgencyBadge } from './product';
import { Badge, Button, IconButton, Notice } from './ui';

export function ProductSheet({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const { updateProduct } = useApp();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState<ProductStatus | null>(null);

  const markAs = async (status: ProductStatus) => {
    if (!product) return;
    setBusy(status);
    try {
      await updateProduct(product.id, { status });
      onClose();
    } finally {
      setBusy(null);
    }
  };

  const open = (pathname: '/capture/label' | '/capture/manual') => {
    if (!product) return;
    onClose();
    router.push({ pathname, params: { productId: product.id } });
  };

  return (
    <Modal visible={product !== null} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={de.common.close} />
      {product && (
        <View style={[styles.sheet, { paddingBottom: insets.bottom + space[4] }]}>
          <View style={styles.handle} />
          <View style={styles.titleRow}>
            <Text style={[typography.title, styles.flex]}>{product.name}</Text>
            <IconButton icon="x" label={de.common.close} onPress={onClose} />
          </View>
          {product.expiry.source === 'estimate' && <Badge label={de.common.estimate} />}

          <View style={styles.dateBox}>
            <View style={styles.flex}>
              <Text style={[typography.caption, { color: colors.amber }]}>{de.dateTypeStart[product.expiry.type]}</Text>
              <Text style={[typography.title, { color: colors.ink }]}>{de.format.longDate(product.expiry.date)}</Text>
              <Text style={[typography.caption, styles.muted]}>{de.product.source[product.expiry.source]}</Text>
            </View>
            <UrgencyBadge expiry={product.expiry} />
          </View>

          {isCritical(product) && product.expiry.source === 'estimate' && <Notice text={de.critical.checkPackage} />}

          <Detail label={de.product.category} value={de.category[product.category]} />
          <Detail label={de.product.storageLocation} value={de.storageLocation[product.storageLocation]} />
          <Detail label={de.product.quantity} value={String(product.quantity)} />

          <View style={styles.actions}>
            <Button
              label={de.actions.scanDate}
              icon="maximize"
              variant="secondary"
              small
              style={styles.flex}
              onPress={() => open('/capture/label')}
            />
            <Button
              label={de.common.edit}
              icon="edit-2"
              variant="soft"
              small
              style={styles.flex}
              onPress={() => open('/capture/manual')}
            />
          </View>
          <Text style={[typography.bodyStrong, styles.question]}>{de.actions.whatHappened}</Text>
          <View style={styles.actions}>
            <Button
              label={de.actions.eaten}
              icon="check"
              style={styles.flex}
              loading={busy === 'eaten'}
              disabled={busy !== null}
              onPress={() => markAs('eaten')}
            />
            <Button
              label={de.actions.discarded}
              icon="trash-2"
              variant="danger"
              style={styles.flex}
              loading={busy === 'discarded'}
              disabled={busy !== null}
              onPress={() => markAs('discarded')}
            />
          </View>
        </View>
      )}
    </Modal>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detail}>
      <Text style={[typography.body, styles.muted]}>{label}</Text>
      <Text style={[typography.bodyStrong, { color: colors.ink }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: 'rgba(28, 38, 33, 0.4)' },
  sheet: {
    backgroundColor: colors.surfaceRaised,
    borderTopLeftRadius: radius.lg + 8,
    borderTopRightRadius: radius.lg + 8,
    paddingHorizontal: space[4],
    paddingTop: space[2],
    gap: space[4] - 4,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  muted: { color: colors.inkMuted },
  dateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    backgroundColor: colors.amberSoft,
    borderRadius: radius.lg,
    padding: space[4],
  },
  detail: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    paddingVertical: space[2],
  },
  actions: { flexDirection: 'row', gap: space[2] },
  question: { color: colors.ink, marginTop: space[2] },
});
