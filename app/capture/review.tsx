// Review screen (Nr. 10, 11), Figma «04 · Prüfen». Every capture method ends here.
// Sections: «Datum scannen» (critical, estimated use-by), «Datum geschätzt» (other critical estimates),
// «Erkannt» (everything else). Tapping an item opens it for correcting or removing.

import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ICONS } from '@/components/assets';
import { expiryText } from '@/components/product';
import { ProductIllustration } from '@/components/ProductIllustration';
import { Badge, Button, EmptyState, Header, Notice, Screen } from '@/components/ui';
import {
  findInStock,
  formatSwissDate,
  isCritical,
  reviewSections,
  shortProductName,
  uncheckedCriticalItems,
  type ReviewItem,
} from '@/domain';
import { useApp } from '@/state/AppProvider';
import { useReviewDraft } from '@/state/ReviewDraft';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

export default function ReviewScreen() {
  const { draft, clear } = useReviewDraft();
  const { savePurchase, products } = useApp();
  const insets = useSafeAreaInsets();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!draft) {
    return (
      <Screen edges={['top', 'bottom']}>
        <Header title={de.review.title} onBack />
        <EmptyState text={de.review.empty} />
      </Screen>
    );
  }

  const { purchase, items } = draft;
  const sections = reviewSections(items);
  // Nr. 11: every critical item needs a date from the package before the purchase can be saved.
  const unchecked = uncheckedCriticalItems(items);
  const source =
    purchase.captureMethod === 'photo'
      ? de.review.subtitle[draft.imageType ?? 'receipt']
      : de.review.subtitle[purchase.captureMethod];
  const retailer = purchase.retailer ? de.retailer[purchase.retailer] : null;
  const subtitle = [source, retailer, formatSwissDate(purchase.date)].filter(Boolean).join(' · ');

  const leave = () => {
    if (items.length === 0) {
      clear();
      router.back();
      return;
    }
    Alert.alert(de.review.discardTitle, de.review.discardMessage, [
      { text: de.common.cancel, style: 'cancel' },
      {
        text: de.review.discard,
        style: 'destructive',
        onPress: () => {
          clear();
          router.dismissTo('/');
        },
      },
    ]);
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
  const scan = (item: ReviewItem) => router.push({ pathname: '/capture/label', params: { key: item.key } });
  const addMissing = () => router.push({ pathname: '/capture/manual', params: { from: 'review' } });

  return (
    <Screen edges={['top']}>
      <Header title={de.review.title} subtitle={subtitle} onBack={leave} />
      <ScrollView contentContainerStyle={styles.content}>
        {purchase.captureMethod !== 'manual' && (
          <View style={styles.info}>
            <Image source={ICONS.receipt} style={styles.infoIcon} tintColor={colors.inkMuted} />
            <Text style={[typography.caption, styles.muted, styles.flex]}>
              {items.length > 0 ? de.review.recognized(items.length, draft.ignoredItems) : de.review.noneRecognized}
            </Text>
          </View>
        )}
        {__DEV__ && draft.durationMs !== undefined && (
          <Badge label={de.review.duration((draft.durationMs / 1000).toFixed(1))} tone="basil" icon="clock" />
        )}

        {sections.scan.length > 0 && (
          <View style={styles.section}>
            <SectionHead
              title={de.review.sectionScan(sections.scan.length)}
              hint={de.review.sectionScanHint(sections.scan.map((i) => shortProductName(i.product.name)))}
              alert
            />
            {sections.scan.map((item) => (
              <ScanCard key={item.key} item={item} onEdit={() => edit(item)} onScan={() => scan(item)} />
            ))}
          </View>
        )}

        {sections.check.length > 0 && (
          <View style={styles.section}>
            <SectionHead title={de.review.sectionCheck(sections.check.length)} hint={de.review.sectionCheckHint} />
            {sections.check.map((item) => {
              const duplicate = findInStock(item.product, products);
              return (
                <CheckCard
                  key={item.key}
                  item={item}
                  inStockHint={
                    duplicate ? de.review.inStock(duplicate.quantity, lowerFirst(expiryText(duplicate.expiry))) : null
                  }
                  onEdit={() => edit(item)}
                  onScan={() => scan(item)}
                />
              );
            })}
          </View>
        )}

        {sections.recognized.length > 0 && (
          <View style={styles.section}>
            <SectionHead title={de.review.sectionRecognized(sections.recognized.length)} />
            <View style={styles.listCard}>
              {sections.recognized.map((item, index) => (
                <View key={item.key}>
                  {index > 0 && <View style={styles.divider} />}
                  <RecognizedRow item={item} onEdit={() => edit(item)} />
                </View>
              ))}
            </View>
          </View>
        )}

        {items.length === 0 && <EmptyState text={de.review.empty} />}
        {error && <Notice text={error} tone="tomato" icon="alert" />}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space[4]) }]}>
        {unchecked.length > 0 && (
          <Notice text={de.review.saveBlocked(unchecked.map((i) => shortProductName(i.product.name)))} />
        )}
        <Button
          label={de.review.save(items.length)}
          onPress={save}
          loading={saving}
          disabled={items.length === 0 || unchecked.length > 0}
        />
        <Button label={de.review.addMissing} icon="plus" variant="link" small onPress={addMissing} />
      </View>
    </Screen>
  );
}

function SectionHead({ title, hint, alert = false }: { title: string; hint?: string; alert?: boolean }) {
  return (
    <View style={styles.sectionHead}>
      <View style={styles.sectionTitle}>
        {alert && <Image source={ICONS.alert} style={styles.alertSmall} tintColor={colors.amber} />}
        <Text style={[typography.label, { color: alert ? colors.amber : colors.ink }]}>{title}</Text>
      </View>
      {hint ? <Text style={[typography.caption, styles.muted]}>{hint}</Text> : null}
    </View>
  );
}

/** Product head: illustration, name, «Kategorie · Lagerort», warning icon for critical items. */
function ItemHead({ item, onEdit }: { item: ReviewItem; onEdit: () => void }) {
  const { product } = item;
  return (
    <Pressable onPress={onEdit} accessibilityRole="button" accessibilityHint={de.common.edit} style={styles.itemHead}>
      <ProductIllustration product={product} highlightCritical />
      <View style={styles.flex}>
        <Text style={[typography.bodyStrong, { color: colors.ink }]}>{displayName(item)}</Text>
        <Text style={[typography.caption, styles.muted]}>
          {de.category[product.category]} · {de.storageLocation[product.storageLocation]}
        </Text>
      </View>
      {isCritical(product) && (
        <Image
          source={ICONS.alert}
          style={styles.alertLarge}
          tintColor={colors.amber}
          accessibilityLabel={de.critical.a11y}
        />
      )}
    </Pressable>
  );
}

function ScanCard({ item, onEdit, onScan }: { item: ReviewItem; onEdit: () => void; onScan: () => void }) {
  return (
    <View style={[styles.card, styles.cardCritical]}>
      <ItemHead item={item} onEdit={onEdit} />
      <View style={styles.dateRow}>
        <Text style={[typography.label, { color: colors.ink }]}>{expiryText(item.expiry)}</Text>
        <Badge label={de.common.estimate} />
      </View>
      <Notice text={de.critical.checkPackage} />
      <Button label={de.actions.scanDate} icon="scan" variant="secondary" small onPress={onScan} />
    </View>
  );
}

function CheckCard({
  item,
  inStockHint,
  onEdit,
  onScan,
}: {
  item: ReviewItem;
  inStockHint: string | null;
  onEdit: () => void;
  onScan: () => void;
}) {
  return (
    <View style={styles.card}>
      <ItemHead item={item} onEdit={onEdit} />
      <View style={styles.checkBottom}>
        <View style={[styles.flex, styles.checkText]}>
          <Text style={[typography.label, { color: colors.ink }]}>{expiryText(item.expiry)}</Text>
          <Badge label={de.common.estimate} />
          {inStockHint && (
            <View style={styles.inStock}>
              <Image source={ICONS.info} style={styles.infoSmall} tintColor={colors.inkMuted} />
              <Text style={[typography.caption, styles.muted, styles.flex]}>{inStockHint}</Text>
            </View>
          )}
        </View>
        <Button label={de.review.scan} icon="scan" variant="secondary" small onPress={onScan} />
      </View>
    </View>
  );
}

function RecognizedRow({ item, onEdit }: { item: ReviewItem; onEdit: () => void }) {
  const { product } = item;
  return (
    <Pressable onPress={onEdit} accessibilityRole="button" accessibilityHint={de.common.edit} style={styles.row}>
      <ProductIllustration product={product} highlightCritical />
      <View style={styles.flex}>
        <Text style={[typography.bodyStrong, { color: colors.ink }]}>{displayName(item)}</Text>
        <Text style={[typography.caption, styles.muted]}>
          {de.category[product.category]} · {expiryText(item.expiry)}
        </Text>
      </View>
      {item.expiry.source === 'estimate' && <Badge label={de.common.estimate} />}
      {isCritical(product) && item.expiry.source !== 'estimate' && (
        <Image
          source={ICONS.alert}
          style={styles.alertLarge}
          tintColor={colors.amber}
          accessibilityLabel={de.critical.a11y}
        />
      )}
    </Pressable>
  );
}

const displayName = (item: ReviewItem) =>
  item.product.quantity > 1 ? `${item.product.name}, ${de.common.quantity(item.product.quantity)}` : item.product.name;

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

const styles = StyleSheet.create({
  flex: { flex: 1 },
  muted: { color: colors.inkMuted },
  content: { paddingHorizontal: 20, paddingTop: space[1], paddingBottom: space[6], gap: 28 },
  info: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  infoIcon: { width: 18, height: 18 },
  section: { gap: 12 },
  sectionHead: { gap: 2 },
  sectionTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  alertSmall: { width: 16, height: 16 },
  alertLarge: { width: 20, height: 20 },
  infoSmall: { width: 14, height: 14 },
  card: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space[4],
    gap: 12,
  },
  cardCritical: { borderColor: colors.amber, borderWidth: 1.5 },
  itemHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: space[2], flexWrap: 'wrap' },
  checkBottom: { flexDirection: 'row', alignItems: 'flex-end', gap: 12 },
  checkText: { gap: space[2] },
  inStock: { flexDirection: 'row', gap: space[2], alignItems: 'flex-start' },
  listCard: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: space[4],
    paddingVertical: space[1],
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: space[2] },
  divider: { height: 1, backgroundColor: colors.border },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: space[1],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
});
