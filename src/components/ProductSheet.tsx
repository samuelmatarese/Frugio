// Bottom sheet for one product, Figma «11 · Artikeldetail» and «10 · Entfernen».
// Detail view: date box, details, «Datum scannen», «Bearbeiten», «Entfernen».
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
import { expiryText } from './product';
import { Badge, Button, IconButton, Notice } from './ui';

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

  const open = (pathname: '/capture/label' | '/capture/manual') => {
    onClose();
    router.push({ pathname, params: { productId: product.id } });
  };

  return (
    <>
      <View style={styles.titleRow}>
        <View style={styles.titleText}>
          <Text style={[typography.display, styles.ink]}>{product.name}</Text>
          <View style={styles.pills}>
            <Badge label={de.product.sourcePill[product.expiry.source]} />
            {isCritical(product) && (
              <Icon name="alert" size={16} color={colors.amber} accessibilityLabel={de.critical.a11y} />
            )}
          </View>
        </View>
        <IconButton icon="x" label={de.common.close} onPress={onClose} />
      </View>

      <View style={[styles.dateBox, { backgroundColor: tone.background }]}>
        <View style={styles.dateText}>
          <Text style={[typography.caption, { color: tone.text }]}>{de.dateTypeStart[product.expiry.type]}</Text>
          <Text style={[typography.title, { color: tone.text }]}>{de.format.longDate(product.expiry.date)}</Text>
        </View>
        <View style={styles.relative}>
          <Icon name="clock" size={16} color={tone.text} />
          <Text style={[typography.label, { color: tone.text }]}>{de.product.relative(left)}</Text>
        </View>
      </View>

      {isCritical(product) && product.expiry.source === 'estimate' && <Notice text={de.critical.checkPackage} />}

      <View>
        <DetailLine label={de.product.category} value={de.category[product.category]} />
        <DetailLine label={de.product.storageLocation} value={de.storageLocation[product.storageLocation]} />
        <DetailLine label={de.product.quantity} value={String(product.quantity)} last />
      </View>

      <View style={styles.actions}>
        <Button
          label={de.common.edit}
          icon="pen"
          variant="soft"
          small
          style={styles.flex}
          onPress={() => open('/capture/manual')}
        />
        <Button
          label={de.actions.scanDate}
          icon="scan"
          variant="secondary"
          small
          style={styles.flex}
          onPress={() => open('/capture/label')}
        />
      </View>
      <Button label={de.actions.remove} icon="trash" variant="danger" small onPress={onRemove} />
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

function DetailLine({ label, value, last = false }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[styles.detail, !last && styles.detailBorder]}>
      <Text style={[typography.bodySmall, styles.muted, styles.flex]}>{label}</Text>
      <Text style={[typography.label, styles.ink]}>{value}</Text>
    </View>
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
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  titleText: { flex: 1, gap: space[2] },
  pills: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  dateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: radius.lg,
    paddingHorizontal: space[4],
    paddingVertical: 12,
  },
  dateText: { flex: 1, gap: 2 },
  relative: { flexDirection: 'row', alignItems: 'center', gap: space[1] },
  detail: { flexDirection: 'row', gap: 12, paddingVertical: space[2] },
  detailBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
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
