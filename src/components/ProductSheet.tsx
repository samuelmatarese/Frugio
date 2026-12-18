// Bottom sheet for one product (redesign «Produkt» and «Austragen», one sheet for both).
// Picture, name with the critical marker (Nr. 11), the date as on the packaging or estimated, with the
// painted freshness bar. Taking out (Nr. 13), one rule everywhere:
// - «Gegessen» is the one primary button: the most common case, one tap.
// - «Weggeworfen» and «Verschenkt» are equal text links below it, neutral (no red, no warning).
// - Nothing is pre-selected. «Warum?» only appears after tapping «Weggeworfen», in the same sheet,
//   followed by «Als weggeworfen eintragen». The reason stays optional.
// Swiping a row to «Austragen» opens this same sheet.

import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  DISCARD_REASONS,
  isCritical,
  removalPatch,
  toggleReason,
  type DiscardReason,
  type Product,
  type RemovalOutcome,
} from '@/domain';
import { useApp } from '@/state/AppProvider';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

import { FreshnessBar } from './FreshnessBar';
import { Icon } from './Icon';
import { CriticalIcon, UrgencyBadge } from './product';
import { ProductIllustration } from './ProductIllustration';
import { Button, IconButton } from './ui';

export function ProductSheet({
  product,
  onClose,
}: {
  product: Product | null;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={product !== null} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={de.common.close} />
      {product && (
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space[4]) + space[2] }]}>
          <View style={styles.handle} />
          <SheetContent key={product.id} product={product} onClose={onClose} />
        </View>
      )}
    </Modal>
  );
}

function SheetContent({ product, onClose }: { product: Product; onClose: () => void }) {
  const { updateProduct } = useApp();
  const [discarding, setDiscarding] = useState(false);
  const [reason, setReason] = useState<DiscardReason | null>(null);
  const [busy, setBusy] = useState<RemovalOutcome | null>(null);
  const checkDate = isCritical(product) && product.expiry.source === 'estimate';

  const takeOut = async (outcome: RemovalOutcome) => {
    setBusy(outcome);
    try {
      await updateProduct(product.id, removalPatch(outcome, outcome === 'discarded' ? reason : null));
      onClose();
    } finally {
      setBusy(null);
    }
  };

  const edit = () => {
    onClose();
    router.push({ pathname: '/capture/manual', params: { productId: product.id } });
  };

  return (
    <>
      <View style={styles.titleRow}>
        <ProductIllustration product={product} size={76} />
        <View style={styles.titleText}>
          <View style={styles.nameRow}>
            <Text style={[typography.display, styles.ink, styles.flexShrink]} numberOfLines={2}>
              {product.name}
            </Text>
            {/* Nr. 11: critical items are always marked, whatever the date source. */}
            {isCritical(product) && <CriticalIcon />}
          </View>
          <Text style={[typography.bodySmall, styles.muted]}>
            {[de.category[product.category], de.storageLocation[product.storageLocation]].join(' · ')}
            {product.quantity > 1 ? ` · ${de.common.quantity(product.quantity)}` : ''}
          </Text>
        </View>
        <IconButton icon="x" label={de.common.close} onPress={onClose} color={colors.inkMuted} />
      </View>
      <View style={styles.rule} />

      <View style={styles.dateCard}>
        <Text style={[typography.caption, styles.muted]}>{de.product.dateCaption[product.expiry.source]}</Text>
        <Text style={[typography.bodySmall, styles.ink]}>
          {de.dateTypeStart[product.expiry.type]}{' '}
          <Text style={styles.strong}>{de.format.longDate(product.expiry.date)}</Text>
        </Text>
        <View style={styles.barRow}>
          <FreshnessBar expiry={product.expiry} width={150} />
          <UrgencyBadge expiry={product.expiry} />
        </View>
      </View>

      {checkDate && (
        <View style={styles.hint}>
          <Icon name="alert" size={16} color={colors.amber} />
          <Text style={[typography.bodySmall, styles.muted, styles.flex]}>{de.critical.checkPackage}</Text>
        </View>
      )}

      {!discarding ? (
        <View style={styles.outcome}>
          <Button
            label={de.actions.eaten}
            icon="bowl"
            onPress={() => takeOut('eaten')}
            loading={busy === 'eaten'}
            style={styles.wide}
          />
          <View style={styles.links}>
            <Button label={de.actions.discarded} icon="trash" variant="link" onPress={() => setDiscarding(true)} />
            <Button
              label={de.actions.givenAway}
              icon="gift"
              variant="link"
              onPress={() => takeOut('givenAway')}
              loading={busy === 'givenAway'}
            />
          </View>
          <Button label={de.product.editDate} variant="link" small onPress={edit} style={styles.editLink} />
        </View>
      ) : (
        <View style={styles.outcome}>
          <View style={styles.chosen}>
            <Icon name="trash" size={17} color={colors.ink} />
            <Text style={[typography.label, styles.ink, styles.flex]}>{de.actions.discarded}</Text>
            <Button
              label={de.actions.changeOutcome}
              variant="link"
              small
              onPress={() => {
                setDiscarding(false);
                setReason(null);
              }}
            />
          </View>
          <View style={styles.why}>
            <Text style={[typography.caption, styles.muted]}>
              {de.actions.why} <Text style={styles.faint}>{de.actions.optional}</Text>
            </Text>
            <View style={styles.reasons} accessibilityRole="radiogroup">
              {DISCARD_REASONS.map((r) => {
                const selected = reason === r;
                return (
                  <Pressable
                    key={r}
                    onPress={() => setReason((current) => toggleReason(current, r))}
                    // One reason at most; tapping it again clears it (the answer is optional).
                    accessibilityRole="radio"
                    accessibilityState={{ checked: selected }}
                    aria-checked={selected}
                    style={[styles.reason, selected && styles.reasonSelected]}
                  >
                    <Text style={[typography.caption, { color: selected ? colors.onBasil : colors.inkMuted }]}>
                      {de.actions.reasons[r]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <Button
            label={de.actions.confirmDiscarded}
            onPress={() => takeOut('discarded')}
            loading={busy === 'discarded'}
            style={styles.wide}
          />
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
  faint: { color: colors.inkFaint },
  strong: { fontFamily: typography.bodyStrong.fontFamily },
  scrim: { flex: 1, backgroundColor: 'rgba(11, 18, 15, 0.6)' },
  sheet: {
    backgroundColor: colors.surfaceRaised,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: space[4],
  },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(243, 239, 230, 0.25)' },
  titleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 14 },
  titleText: { flex: 1, gap: 2, paddingBottom: 6 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  flexShrink: { flexShrink: 1 },
  rule: { height: 1, backgroundColor: 'rgba(243, 239, 230, 0.13)', marginTop: -6 },
  dateCard: { borderRadius: radius.lg, backgroundColor: colors.niche, paddingHorizontal: 13, paddingVertical: 11, gap: 3 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
  hint: { flexDirection: 'row', alignItems: 'flex-start', gap: space[2] },
  outcome: { gap: 6, marginTop: 2 },
  wide: { alignSelf: 'stretch' },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 22 },
  editLink: { marginTop: 4 },
  chosen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  why: { gap: 8, marginBottom: 12 },
  reasons: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  reason: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(243, 239, 230, 0.18)',
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  // Selected reason in cream (the control colour), not green: green means «fresh» in this app.
  reasonSelected: { backgroundColor: colors.basil, borderColor: colors.basil },
});
