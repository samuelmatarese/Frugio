// Bottom sheet for one product, Figma «11 · Artikeldetail» and «10 · Entfernen».
// Detail view (calm layout): picture, name with the critical marker (Nr. 11), category · storage
// location · quantity, one date card with the status pill, «Bearbeiten» (also for the date) and
// «Entfernen» side by side. «Entfernen» is neutral, not red: the outcome sheet follows anyway.
// Remove view: «Was ist damit passiert?» with Gegessen / Weggeworfen / Verschenkt (Nr. 13) and, for
// «Weggeworfen», the optional «Warum?» as an equal-width 2 × 2 grid (decision 2026-12-08).
// Not built (no requirement): Geöffnet, Einfrieren, «Auf die Einkaufsliste setzen» (no shopping list).

import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  daysLeft,
  DISCARD_REASONS,
  isCritical,
  removalPatch,
  today,
  toggleReason,
  urgency,
  type DiscardReason,
  type Product,
  type RemovalOutcome,
} from '@/domain';
import { useApp } from '@/state/AppProvider';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

import { PRODUCT_ILLUSTRATIONS } from './assets';
import { Icon, type IconName } from './Icon';
import { CriticalIcon, expiryText } from './product';
import { ProductIllustration } from './ProductIllustration';
import { Button, IconButton } from './ui';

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

const OUTCOMES: { outcome: RemovalOutcome; art: keyof typeof PRODUCT_ILLUSTRATIONS; background: string }[] = [
  { outcome: 'eaten', art: 'eaten', background: colors.basilSoft },
  { outcome: 'discarded', art: 'discarded', background: colors.tomatoSoft },
  { outcome: 'givenAway', art: 'givenAway', background: colors.amberSoft },
];

const REASON_ICONS: Record<DiscardReason, IconName> = {
  expired: 'cal',
  spoiledEarly: 'alert',
  boughtTooMuch: 'receipt',
  dislike: 'fork',
};

const CONFIRM_LABEL: Record<RemovalOutcome, string> = {
  eaten: de.actions.confirmEaten,
  discarded: de.actions.confirmDiscarded,
  givenAway: de.actions.confirmGivenAway,
};

function Remove({ product, onDone }: { product: Product; onDone: () => void }) {
  const { updateProduct } = useApp();
  const [choice, setChoice] = useState<RemovalOutcome | null>(null);
  const [reason, setReason] = useState<DiscardReason | null>(null);
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    if (!choice) return;
    setBusy(true);
    try {
      await updateProduct(product.id, removalPatch(choice, reason));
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
      <View style={styles.options} accessibilityRole="radiogroup">
        {OUTCOMES.map(({ outcome, art, background }) => (
          <Option
            key={outcome}
            label={de.actions[outcome]}
            art={PRODUCT_ILLUSTRATIONS[art].source}
            artBackground={background}
            selected={choice === outcome}
            onPress={() => setChoice(outcome)}
          />
        ))}
      </View>
      {/* «Warum?» only makes sense for thrown-away food; the pick survives switching back and forth,
          removalPatch() drops it for the other outcomes. */}
      {choice === 'discarded' && (
        <View style={styles.why}>
          <Text style={[typography.label, styles.ink]}>
            {de.actions.why} <Text style={[typography.bodySmall, styles.muted]}>{de.actions.optional}</Text>
          </Text>
          <View style={styles.reasonGrid} accessibilityRole="radiogroup">
            {DISCARD_REASONS.map((r) => (
              <ReasonChip
                key={r}
                label={de.actions.reasons[r]}
                icon={REASON_ICONS[r]}
                selected={reason === r}
                onPress={() => setReason((current) => toggleReason(current, r))}
              />
            ))}
          </View>
        </View>
      )}
      <Button
        label={choice ? CONFIRM_LABEL[choice] : de.actions.confirmNone}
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
  const compact = useWindowDimensions().width < 360;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      style={[styles.option, selected && styles.optionSelected]}
    >
      <View style={[styles.optionArt, { backgroundColor: artBackground }]}>
        <Image loading="eager" source={art} style={styles.art32} contentFit="contain" />
      </View>
      {/* Three cards side by side leave «Weggeworfen» about 80 px on a 320 px phone: smaller label there
          instead of «Weggewo…». */}
      <Text style={[typography.label, styles.ink, compact && styles.labelCompact]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

function ReasonChip({
  label,
  icon,
  selected,
  onPress,
}: {
  label: string;
  icon: IconName;
  selected: boolean;
  onPress: () => void;
}) {
  const tint = selected ? colors.surfaceRaised : colors.ink;
  return (
    <Pressable
      onPress={onPress}
      // One reason at most, so a radio (tapping the selected one again clears it, the answer is optional).
      // aria-checked as well: React Native Web does not map accessibilityState.checked.
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      aria-checked={selected}
      style={[styles.reason, selected && styles.reasonSelected]}
    >
      <Icon name={icon} size={16} color={tint} />
      {/* Wraps instead of «Früher ver…» on narrow phones; the chips of a row grow together. */}
      <Text style={[typography.label, { color: tint }, styles.flexShrink]}>{label}</Text>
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
  // 2 px border when selected, 1 px less padding, so the selected card does not grow (Figma: inside stroke).
  optionSelected: {
    borderWidth: 2,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
    paddingVertical: space[4] - 1,
    paddingHorizontal: space[1] - 1,
  },
  optionArt: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  art32: { width: 32, height: 32 },
  labelCompact: { fontSize: 12, lineHeight: 16 },
  why: { gap: 10 },
  reasonGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  reason: {
    // Two columns: half the row minus half the gap.
    flexBasis: '47%',
    flexGrow: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    paddingHorizontal: 14,
    paddingVertical: space[2],
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
  // Neutral ink, not basil: basil means «fresh, all good» in this app, which is wrong for «Abgelaufen».
  // Same ink as the selected outcome card above.
  reasonSelected: { backgroundColor: colors.ink, borderColor: colors.ink },
});
