// Review screen (Nr. 10, 11), simplified version of Figma «04 · Prüfen» (Entscheid 2026-12-07).
// One list: critical items on top (amber bar while their date is an estimate), the rest below.
// One banner says how many dates from the package are missing. Tapping the date pill opens the date input
// (typed or spoken); tapping the rest of the row opens the item for correcting or removing.
// The main button walks through the open dates and only saves once all critical dates are checked.

import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ICONS } from '@/components/assets';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DateInputSheet } from '@/components/DateInputSheet';
import { Icon } from '@/components/Icon';
import { ProductIllustration } from '@/components/ProductIllustration';
import { Badge, Button, EmptyState, goBack, Header, Notice, Screen } from '@/components/ui';
import {
  findInStock,
  formatSwissDate,
  isCritical,
  reviewSections,
  uncheckedCriticalItems,
  type ReviewItem,
} from '@/domain';
import { useApp } from '@/state/AppProvider';
import { useReviewDraft } from '@/state/ReviewDraft';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';
import { TintedImage } from '@/components/TintedImage';

export default function ReviewScreen() {
  const { draft, clear, updateItem } = useReviewDraft();
  const { savePurchase, products } = useApp();
  const insets = useSafeAreaInsets();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /**
   * Item whose date is being entered. `walk` = opened by the main button: after «Übernehmen und weiter» the sheet
   * moves on to the next open date; `step` of `total` is shown as progress.
   */
  const [dateInput, setDateInput] = useState<{ key: string; walk?: { step: number; total: number } } | null>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  if (!draft) {
    return (
      <Screen edges={['top', 'bottom']}>
        <Header title={de.review.title} onBack />
        <EmptyState text={de.review.empty} />
      </Screen>
    );
  }

  const { purchase, items } = draft;
  const { critical, other } = reviewSections(items);
  // Nr. 11: every critical item needs a date from the package before the purchase can be saved.
  const open = uncheckedCriticalItems(critical);
  const source =
    purchase.captureMethod === 'photo'
      ? de.review.subtitle[draft.imageType ?? 'receipt']
      : de.review.subtitle[purchase.captureMethod];
  const retailer = purchase.retailer ? de.retailer[purchase.retailer] : null;
  const subtitle = [source, retailer, formatSwissDate(purchase.date)].filter(Boolean).join(' · ');

  const leave = () => {
    if (items.length === 0) {
      clear();
      goBack();
      return;
    }
    setConfirmDiscard(true);
  };

  const discard = () => {
    setConfirmDiscard(false);
    clear();
    if (router.canDismiss()) router.dismissTo('/');
    else router.replace('/');
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await savePurchase({
        date: purchase.date,
        captureMethod: purchase.captureMethod,
        retailer: purchase.retailer,
        products: items.map((i) => ({ ...i.product, expiry: i.expiry })),
      });
      clear();
      router.dismissTo('/');
    } catch {
      setError(de.common.errorGeneric);
      setSaving(false);
    }
  };

  const edit = (item: ReviewItem) => router.push({ pathname: '/capture/manual', params: { key: item.key } });
  const addMissing = () => router.push({ pathname: '/capture/manual', params: { from: 'review' } });

  const dateItem = dateInput ? items.find((i) => i.key === dateInput.key) : undefined;
  const walk = dateItem ? dateInput?.walk : undefined;
  const openAfter = walk && dateItem ? open.filter((i) => i.key !== dateItem.key) : [];

  const applyDate = ({ date, type }: { date: string; type: ReviewItem['expiry']['type'] }) => {
    if (!dateItem) return;
    updateItem(dateItem.key, { expiry: { date, type, source: 'manual' } });
    const next = walk ? openAfter[0] : undefined;
    setDateInput(next && walk ? { key: next.key, walk: { step: walk.step + 1, total: walk.total } } : null);
  };

  return (
    <Screen edges={['top']}>
      <Header title={de.review.title} subtitle={subtitle} onBack={leave} />
      <ScrollView contentContainerStyle={styles.content}>
        {purchase.captureMethod !== 'manual' && (
          <View style={styles.meta}>
            <TintedImage source={ICONS.receipt} style={styles.metaIcon} tintColor={colors.inkMuted} />
            <Text style={[typography.caption, styles.muted, styles.flex]}>
              {items.length > 0 ? de.review.recognized(items.length, draft.ignoredItems) : de.review.noneRecognized}
            </Text>
          </View>
        )}
        {__DEV__ && draft.durationMs !== undefined && (
          <Badge label={de.review.duration((draft.durationMs / 1000).toFixed(1))} tone="basil" icon="clock" />
        )}

        {critical.length > 0 && <Banner open={open.length} />}

        {items.length > 0 ? (
          <View style={styles.card}>
            {critical.map((item, index) => (
              <Row
                key={item.key}
                item={item}
                first={index === 0}
                inStock={findInStock(item.product, products)?.quantity ?? null}
                onEdit={() => edit(item)}
                onDate={() => setDateInput({ key: item.key })}
              />
            ))}
            {critical.length > 0 && other.length > 0 && <View style={styles.gap} />}
            {other.map((item, index) => (
              <Row
                key={item.key}
                item={item}
                first={critical.length === 0 && index === 0}
                inStock={null}
                onEdit={() => edit(item)}
                onDate={() => setDateInput({ key: item.key })}
              />
            ))}
            <Pressable onPress={addMissing} accessibilityRole="button" style={[styles.row, styles.addRow]}>
              <Icon name="plus" size={20} color={colors.basil} />
              <Text style={[typography.bodyStrong, { color: colors.basil }]}>{de.review.addMissing}</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <EmptyState text={de.review.empty} />
            <Button label={de.review.addMissing} icon="plus" variant="link" small onPress={addMissing} />
          </>
        )}

        {error && <Notice text={error} tone="tomato" icon="alert" />}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space[4]) }]}>
        {open.length > 0 ? (
          <Button
            label={de.review.nextDate(open.length)}
            icon="cal"
            onPress={() => setDateInput({ key: open[0].key, walk: { step: 1, total: open.length } })}
          />
        ) : (
          <Button label={de.review.save(items.length)} onPress={save} loading={saving} disabled={items.length === 0} />
        )}
      </View>

      <DateInputSheet
        visible={dateItem !== undefined}
        itemKey={dateItem?.key}
        title={
          dateItem
            ? walk && walk.total > 1
              ? de.review.progress(displayName(dateItem), walk.step, walk.total)
              : displayName(dateItem)
            : undefined
        }
        value={{
          date: dateItem && dateItem.expiry.source !== 'estimate' ? dateItem.expiry.date : null,
          type: dateItem?.expiry.type ?? 'useBy',
        }}
        applyLabel={openAfter.length > 0 ? de.dateInput.applyAndNext : de.dateInput.apply}
        product={dateItem?.product}
        onApply={applyDate}
        onClose={() => setDateInput(null)}
      />
      <ConfirmDialog
        visible={confirmDiscard}
        title={de.review.discardTitle}
        message={de.review.discardMessage}
        confirmLabel={de.review.discard}
        onConfirm={discard}
        onCancel={() => setConfirmDiscard(false)}
      />
    </Screen>
  );
}

function Banner({ open }: { open: number }) {
  const done = open === 0;
  const tone = done
    ? { background: colors.basilSoft, text: colors.basil }
    : { background: colors.amberSoft, text: colors.amber };
  return (
    <View style={[styles.banner, { backgroundColor: tone.background }]} accessibilityRole="summary">
      <Icon name={done ? 'check' : 'alert'} size={20} color={tone.text} />
      <View style={styles.flex}>
        <Text style={[typography.label, { color: tone.text }]}>
          {done ? de.review.doneTitle : de.review.openTitle(open)}
        </Text>
        <Text style={[typography.caption, { color: tone.text }]}>{done ? de.review.doneText : de.review.openText}</Text>
      </View>
    </View>
  );
}

function Row({
  item,
  first,
  inStock,
  onEdit,
  onDate,
}: {
  item: ReviewItem;
  first: boolean;
  inStock: number | null;
  onEdit: () => void;
  onDate: () => void;
}) {
  const { product, expiry } = item;
  const critical = isCritical(product);
  const estimate = expiry.source === 'estimate';
  const open = critical && estimate;
  const date = de.format.pillDate(expiry.date);

  return (
    <View style={[styles.row, !first && styles.divider]}>
      {open && <View style={styles.bar} />}
      <Pressable
        onPress={onEdit}
        accessibilityRole="button"
        accessibilityHint={de.common.edit}
        style={styles.rowMain}
      >
        <ProductIllustration product={product} highlightCritical />
        <View style={styles.flex}>
          <Text style={[typography.bodyStrong, { color: colors.ink }]} numberOfLines={2}>
            {displayName(item)}
          </Text>
          <Text style={[typography.caption, { color: open ? colors.amber : colors.inkMuted }]} numberOfLines={1}>
            {de.dateTypeStart[expiry.type]}
          </Text>
          {inStock !== null && (
            <View style={styles.inStock}>
              <Icon name="info" size={14} color={colors.inkMuted} />
              <Text style={[typography.caption, styles.muted]}>{de.review.inStock(inStock)}</Text>
            </View>
          )}
        </View>
      </Pressable>
      <Pressable
        onPress={onDate}
        accessibilityRole="button"
        accessibilityLabel={de.review.changeDate(de.format.longDate(expiry.date))}
        hitSlop={8}
        style={[styles.pill, open && styles.pillOpen]}
      >
        <View style={styles.pillLine}>
          {!estimate && <Icon name="check" size={16} color={colors.basil} />}
          <Text style={[typography.label, { color: open ? colors.amber : estimate ? colors.inkMuted : colors.ink }]}>
            {estimate ? `≈ ${date}` : date}
          </Text>
        </View>
        {estimate && (
          <Text style={[styles.pillNote, { color: open ? colors.amber : colors.inkMuted }]}>{de.common.estimate}</Text>
        )}
      </Pressable>
    </View>
  );
}

const displayName = (item: ReviewItem) =>
  item.product.quantity > 1 ? `${item.product.name} · ${de.common.quantity(item.product.quantity)}` : item.product.name;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  muted: { color: colors.inkMuted },
  content: { paddingHorizontal: 20, paddingTop: space[1], paddingBottom: space[6], gap: 14 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  metaIcon: { width: 16, height: 16 },
  banner: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: radius.lg, alignItems: 'flex-start' },
  card: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  gap: { height: 6, backgroundColor: colors.surface, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: space[4], paddingRight: 14, paddingVertical: 11 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  bar: {
    position: 'absolute',
    left: 0,
    top: 10,
    bottom: 10,
    width: 3,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: colors.amber,
  },
  inStock: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  pill: { alignItems: 'flex-end' },
  pillOpen: {
    alignItems: 'center',
    backgroundColor: colors.amberSoft,
    borderWidth: 1,
    borderColor: '#f1d6a8',
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  pillLine: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pillNote: { ...typography.caption, fontSize: 11, lineHeight: 14 },
  addRow: { borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: 14, gap: 10 },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
});
