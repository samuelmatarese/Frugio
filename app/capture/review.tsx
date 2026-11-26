// Review screen (Nr. 10, 11): every capture method ends here. Items can be corrected, added or
// removed before saving. Critical items are on top with a warning and «Datum scannen».

import { router } from "expo-router";
import { useState } from "react";
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { CategoryIcon, CriticalIcon, expiryText } from "@/components/product";
import {
  Badge,
  Button,
  EmptyState,
  Header,
  IconButton,
  Notice,
  Screen,
  SectionTitle,
} from "@/components/ui";
import {
  formatSwissDate,
  isCritical,
  reviewSections,
  type ReviewItem,
} from "@/domain";
import { useApp } from "@/state/AppProvider";
import { useReviewDraft } from "@/state/ReviewDraft";
import { de } from "@/strings/de";
import { colors, radius, space, typography } from "@/theme";

export default function ReviewScreen() {
  const { draft, removeItem, clear } = useReviewDraft();
  const { savePurchase } = useApp();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!draft) {
    return (
      <Screen edges={["top", "bottom"]}>
        <Header title={de.review.title} onBack />
        <EmptyState text={de.review.empty} />
      </Screen>
    );
  }

  const { purchase, items } = draft;
  const sections = reviewSections(items);
  const source =
    purchase.captureMethod === "photo"
      ? de.review.subtitle[draft.imageType ?? "receipt"]
      : de.review.subtitle[purchase.captureMethod];
  const retailer = purchase.retailer ? de.retailer[purchase.retailer] : null;
  const subtitle = [source, retailer, formatSwissDate(purchase.date)]
    .filter(Boolean)
    .join(" · ");

  const leave = () => {
    if (items.length === 0) {
      clear();
      router.back();
      return;
    }
    Alert.alert(de.review.discardTitle, de.review.discardMessage, [
      { text: de.common.cancel, style: "cancel" },
      {
        text: de.review.discard,
        style: "destructive",
        onPress: () => {
          clear();
          router.dismissTo("/");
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
      router.dismissTo("/");
    } catch {
      setError(de.common.errorGeneric);
      setSaving(false);
    }
  };

  const addMissing = () =>
    router.push({ pathname: "/capture/manual", params: { from: "review" } });

  return (
    <Screen edges={["top", "bottom"]}>
      <Header title={de.review.title} subtitle={subtitle} onBack={leave} />
      <ScrollView contentContainerStyle={styles.content}>
        {purchase.captureMethod !== "manual" && (
          <View style={styles.info}>
            <Text style={[typography.bodySmall, styles.muted]}>
              {items.length > 0
                ? de.review.recognized(items.length)
                : de.review.noneRecognized}
            </Text>
          </View>
        )}
        {__DEV__ && draft.durationMs !== undefined && (
          <Badge
            label={de.review.duration((draft.durationMs / 1000).toFixed(1))}
            tone="basil"
            icon="clock"
          />
        )}

        {sections.critical.length > 0 && (
          <>
            <SectionTitle
              title={de.review.sectionCritical(sections.critical.length)}
              hint={de.review.sectionCriticalHint}
              tone="amber"
            />
            {sections.critical.map((item) => (
              <ReviewCard
                key={item.key}
                item={item}
                onRemove={() => removeItem(item.key)}
              />
            ))}
          </>
        )}
        {sections.estimated.length > 0 && (
          <>
            <SectionTitle
              title={de.review.sectionEstimated(sections.estimated.length)}
              hint={de.review.sectionEstimatedHint}
            />
            {sections.estimated.map((item) => (
              <ReviewCard
                key={item.key}
                item={item}
                onRemove={() => removeItem(item.key)}
              />
            ))}
          </>
        )}
        {sections.confirmed.length > 0 && (
          <>
            <SectionTitle
              title={de.review.sectionConfirmed(sections.confirmed.length)}
            />
            {sections.confirmed.map((item) => (
              <ReviewCard
                key={item.key}
                item={item}
                onRemove={() => removeItem(item.key)}
              />
            ))}
          </>
        )}
        {items.length === 0 && <EmptyState text={de.review.empty} />}
        {error && <Notice text={error} tone="tomato" icon="alert-circle" />}
      </ScrollView>
      <View style={styles.footer}>
        <Button
          label={de.review.save(items.length)}
          onPress={save}
          loading={saving}
          disabled={items.length === 0}
        />
        <Button
          label={de.review.addMissing}
          icon="plus"
          variant="link"
          onPress={addMissing}
        />
      </View>
    </Screen>
  );
}

function ReviewCard({
  item,
  onRemove,
}: {
  item: ReviewItem;
  onRemove: () => void;
}) {
  const critical = isCritical(item.product);
  const estimated = item.expiry.source === "estimate";
  const { product } = item;
  const scan = () =>
    router.push({ pathname: "/capture/label", params: { key: item.key } });
  const edit = () =>
    router.push({ pathname: "/capture/manual", params: { key: item.key } });

  return (
    <View style={[styles.card, critical && estimated && styles.cardCritical]}>
      <View style={styles.cardTop}>
        <Pressable
          onPress={edit}
          accessibilityRole="button"
          accessibilityHint={de.common.edit}
          style={styles.cardTopMain}
        >
          <CategoryIcon category={product.category} />
          <View style={styles.flex}>
            <View style={styles.nameLine}>
              <Text
                style={[typography.bodyStrong, styles.name]}
                numberOfLines={2}
              >
                {product.quantity > 1
                  ? `${product.name}, ${de.common.quantity(product.quantity)}`
                  : product.name}
              </Text>
              {critical && <CriticalIcon />}
            </View>
            <Text style={[typography.bodySmall, styles.muted]}>
              {de.category[product.category]} ·{" "}
              {de.storageLocation[product.storageLocation]}
            </Text>
          </View>
        </Pressable>
        <IconButton
          icon="trash-2"
          label={de.review.removeItem(product.name)}
          onPress={onRemove}
          color={colors.inkMuted}
        />
      </View>
      <View style={styles.dateRow}>
        <Text
          style={[typography.bodyStrong, styles.flex, { color: colors.ink }]}
        >
          {expiryText(item.expiry)}
        </Text>
        {estimated && <Badge label={de.common.estimate} />}
      </View>
      {critical && estimated ? (
        <>
          <Notice text={de.critical.checkPackage} />
          <Button
            label={de.actions.scanDate}
            icon="maximize"
            variant="secondary"
            small
            onPress={scan}
          />
        </>
      ) : estimated ? (
        <Button
          label={de.actions.scanDate}
          icon="maximize"
          variant="secondary"
          small
          onPress={scan}
          style={styles.smallButton}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  muted: { color: colors.inkMuted },
  content: {
    padding: space[4],
    gap: space[4] - 4,
    paddingBottom: space[6] * 2,
  },
  info: { flexDirection: "row", gap: space[2] },
  card: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space[4],
    gap: space[4] - 4,
  },
  cardCritical: { borderColor: colors.amber, borderWidth: 1.5 },
  cardTop: { flexDirection: "row", alignItems: "center", gap: space[2] },
  cardTopMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: space[4] - 4,
  },
  nameLine: { flexDirection: "row", alignItems: "center", gap: space[1] + 2 },
  name: { color: colors.ink, flexShrink: 1 },
  dateRow: { flexDirection: "row", alignItems: "center", gap: space[2] },
  smallButton: { alignSelf: "flex-end" },
  footer: {
    paddingHorizontal: space[4],
    paddingTop: space[4] - 4,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    gap: space[1],
  },
});
