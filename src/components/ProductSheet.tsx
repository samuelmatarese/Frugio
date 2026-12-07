// Bottom sheet for one product, Figma «11 · Artikeldetail» and «10 · Entfernen».
// Detail view (calm layout): picture, name with the critical marker (Nr. 11), category · storage
// location · quantity, one date card with the status pill, «Bearbeiten» (also for the date) and
// «Entfernen» side by side. «Entfernen» is neutral, not red: the outcome sheet follows anyway.
// Remove view: «Was ist damit passiert?» with Gegessen / Weggeworfen (Nr. 13).
// Not built (no requirement): Geöffnet, Einfrieren, Verschenkt, «Warum?», shopping list.

import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { daysLeft, isCritical, today, urgency, type Product } from '@/domain';
import { useApp } from '@/state/AppProvider';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

import { PRODUCT_ILLUSTRATIONS } from './assets';
import { Icon } from './Icon';
import { CriticalIcon, expiryText } from './product';
import { ProductIllustration } from './ProductIllustration';
import { Button, IconButton } from './ui';

type Outcome = 'eaten' | 'discarded';

export function ProductSheet({
  product,
  onClose,
  startWithRemove = false,
}: {
  product: Product | null;
  onClose: () => void;
  /** Open directly on «Was ist damit passiert?» (swipe action in the list). */
  startWithRemove?: boolean;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={product !== null} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel={de.common.close} />
      {product && (
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space[4]) + space[2] }]}>
          <View style={styles.handle} />
          <SheetContent key={product.id} product={product} onClose={onClose} startWithRemove={startWithRemove} />
        </View>
      )}
    </Modal>
  );
}

function SheetContent({
  product,
  onClose,
  startWithRemove,
}: {
  product: Product;
  onClose: () => void;
  startWithRemove: boolean;
}) {
  const [mode, setMode] = useState<'detail' | 'remove'>(startWithRemove ? 'remove' : 'detail');
  return mode === 'detail' ? (
    <Detail product={product} onClose={onClose} onRemove={() => setMode('remove')} />
  ) : (
    <Remove product={product} onDone={onClose} />
  );
}

function Detail({ product, onClose, onRemove }: { product: Product; onClose: () => void; onRemove: () => void }) {
  const left = daysLeft(product.expiry, today());
  const u = urgency(product.expiry, today()).kind;
  const tone =
    u === 'expired' || u === 'today'
      ? { background: colors.tomatoSoft, text: colors.tomato }
      : u === 'none'
        ? { background: colors.basilSoft, text: colors.basil }
        : { background: colors.amberSoft, text: colors.amber };
  const checkDate = isCritical(product) && product.expiry.source === 'estimate';

  const edit = () => {
    onClose();
    router.push({ pathname: '/capture/manual', params: { productId: product.id } });
  };

  return (
    <>
      <View style={styles.titleRow}>
        <ProductIllustration product={product} size={48} highlightCritical />
        <View style={styles.titleText}>
          <View style={styles.nameRow}>
            <Text style={[typography.title, styles.ink, styles.flexShrink]} numberOfLines={2}>
              {product.name}
            </Text>
            {/* Nr. 11: critical items are always marked, whatever the date source. */}
            {isCritical(product) && <CriticalIcon />}
          </View>
          <Text style={[typography.bodySmall, styles.muted]}>
            {[
              de.category[product.category],
              de.storageLocation[product.storageLocation],
              de.common.quantity(product.quantity),
            ].join(' · ')}
          </Text>
        </View>
        <IconButton icon="x" label={de.common.close} onPress={onClose} />
      </View>

      <View style={styles.dateCard}>
        <View style={styles.dateText}>
          <Text style={[typography.caption, styles.muted]}>
            {de.dateTypeStart[product.expiry.type]} · {de.product.sourcePill[product.expiry.source]}
          </Text>
          <Text style={[typography.bodyStrong, styles.ink]}>{de.format.longDate(product.expiry.date)}</Text>
        </View>
        <View style={[styles.relative, { backgroundColor: tone.background }]}>
          <Icon name="clock" size={14} color={tone.text} />
          <Text style={[typography.caption, { color: tone.text }]}>{de.product.relative(left)}</Text>
        </View>
      </View>

      {checkDate && (
        <View style={styles.hint}>
          <Icon name="alert" size={16} color={colors.amber} />
          <Text style={[typography.bodySmall, styles.amber, styles.flex]}>{de.critical.checkPackage}</Text>
        </View>
      )}

      <View style={styles.actions}>
        <Button label={de.common.edit} icon="pen" variant="neutral" small onPress={edit} style={styles.flex} />
        <Button label={de.actions.remove} icon="trash" variant="neutral" small onPress={onRemove} style={styles.flex} />
      </View>
    </>
  );
}

function Remove({ product, onDone }: { product: Product; onDone: () => void }) {
  const { updateProduct } = useApp();
  const [choice, setChoice] = useState<Outcome | null>(null);
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    if (!choice) return;
    setBusy(true);
    try {
      await updateProduct(product.id, { status: choice });
      onDone();
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <View style={styles.removeHead}>
        <Text style={[typography.title, styles.ink]}>{de.actions.whatHappened}</Text>
        <Text style={[typography.bodySmall, styles.muted]}>
          {product.name} · {expiryText(product.expiry)}
        </Text>
      </View>
      <View style={styles.options}>
        <Option
          label={de.actions.eaten}
          art={PRODUCT_ILLUSTRATIONS.eaten.source}
          artBackground={colors.basilSoft}
          selected={choice === 'eaten'}
          onPress={() => setChoice('eaten')}
        />
        <Option
          label={de.actions.discarded}
          art={PRODUCT_ILLUSTRATIONS.discarded.source}
          artBackground={colors.tomatoSoft}
          selected={choice === 'discarded'}
          onPress={() => setChoice('discarded')}
        />
      </View>
      <Button
        label={
          choice === 'eaten'
            ? de.actions.confirmEaten
            : choice === 'discarded'
              ? de.actions.confirmDiscarded
              : de.actions.confirmNone
        }
        onPress={confirm}
        loading={busy}
        disabled={choice === null}
      />
    </>
  );
}

function Option({
  label,
  art,
  artBackground,
  selected,
  onPress,
}: {
  label: string;
  art: number;
  artBackground: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={[styles.option, selected && styles.optionSelected]}
    >
      <View style={[styles.optionArt, { backgroundColor: artBackground }]}>
        <Image source={art} style={styles.art32} contentFit="contain" />
      </View>
      <Text style={[typography.label, styles.ink]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
  scrim: { flex: 1, backgroundColor: 'rgba(28, 38, 33, 0.45)' },
  sheet: {
    backgroundColor: colors.surfaceRaised,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: space[4],
  },
  handle: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border },
  amber: { color: colors.amber },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  titleText: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  flexShrink: { flexShrink: 1 },
  dateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space[4],
    paddingVertical: 12,
  },
  dateText: { flex: 1, gap: 2 },
  relative: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  hint: { flexDirection: 'row', alignItems: 'flex-start', gap: space[2] },
  actions: { flexDirection: 'row', gap: space[2] },
  removeHead: { gap: 2 },
  options: { flexDirection: 'row', gap: space[2] },
  option: {
    flex: 1,
    alignItems: 'center',
    gap: space[2],
    paddingVertical: space[4],
    paddingHorizontal: space[1],
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  optionSelected: { borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.surface },
  optionArt: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  art32: { width: 32, height: 32 },
});
