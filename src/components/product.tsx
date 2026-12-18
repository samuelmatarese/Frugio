import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { daysLeft, isCritical, today, type ExpiryDate, type Product } from '@/domain';
import { de } from '@/strings/de';
import { colors, freshness, radius, space, typography } from '@/theme';

import { FreshnessBar } from './FreshnessBar';
import { Icon } from './Icon';
import { ProductIllustration } from './ProductIllustration';

/** "Zu verbrauchen bis morgen" – always the legal wording (LIV, Art. 13). */
export function expiryText(expiry: ExpiryDate, todayIso = today()): string {
  return `${de.dateTypeStart[expiry.type]} ${de.format.relativeDate(expiry.date, daysLeft(expiry, todayIso))}`;
}

/** Colour of the remaining-time words: the freshness colours only when it is close, otherwise muted. */
function leftColor(days: number): string {
  if (days <= 0) return freshness.today;
  if (days === 1) return freshness.tomorrow;
  return colors.inkMuted;
}

/** Remaining time as words («heute», «morgen», «in 9 Tagen»). The redesign shows no badges, only the words. */
export function UrgencyBadge({ expiry }: { expiry: ExpiryDate }) {
  const days = daysLeft(expiry, today());
  return <Text style={[typography.bodySmall, { color: leftColor(days) }]}>{de.badge.left(days)}</Text>;
}

export function CriticalIcon() {
  return <Icon name="alert" size={15} color={colors.amber} accessibilityLabel={de.critical.a11y} />;
}

/** List row: painting, name, painted freshness bar, remaining time on the right. */
export function ProductRow({
  product,
  onPress,
  showLocation = false,
  children,
}: {
  product: Product;
  onPress?: () => void;
  showLocation?: boolean;
  children?: ReactNode;
}) {
  const sub = [product.quantity > 1 ? de.common.quantity(product.quantity) : null, showLocation ? de.storageLocation[product.storageLocation] : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={styles.rowWrap}>
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={`${product.name}, ${expiryText(product.expiry)}`}
        style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      >
        <ProductIllustration product={product} size={50} />
        <View style={styles.rowText}>
          <View style={styles.nameLine}>
            <Text style={[typography.bodyStrong, styles.name]} numberOfLines={1}>
              {product.name}
            </Text>
            {isCritical(product) && <CriticalIcon />}
          </View>
          {sub ? (
            <Text style={[typography.caption, styles.muted]} numberOfLines={1}>
              {sub}
            </Text>
          ) : null}
          <FreshnessBar expiry={product.expiry} style={styles.bar} />
        </View>
        <UrgencyBadge expiry={product.expiry} />
      </Pressable>
      {children}
    </View>
  );
}

export const styles = StyleSheet.create({
  rowWrap: { gap: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  pressed: { opacity: 0.75 },
  rowText: { flex: 1, gap: 2 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  name: { color: colors.ink, flexShrink: 1 },
  muted: { color: colors.inkMuted },
  bar: { marginTop: 6 },
  divider: { height: 1, backgroundColor: colors.border, borderRadius: radius.pill },
});
