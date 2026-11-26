import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { daysLeft, isCritical, today, urgency, type ExpiryDate, type Product } from '@/domain';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

import { Icon } from './Icon';
import { ProductIllustration } from './ProductIllustration';
import { Badge } from './ui';

/** "Zu verbrauchen bis morgen" – always the legal wording (LIV, Art. 13). */
export function expiryText(expiry: ExpiryDate, todayIso = today()): string {
  return `${de.dateTypeStart[expiry.type]} ${de.format.relativeDate(expiry.date, daysLeft(expiry, todayIso))}`;
}

export function UrgencyBadge({ expiry }: { expiry: ExpiryDate }) {
  const u = urgency(expiry, today());
  switch (u.kind) {
    case 'expired':
      return <Badge label={de.badge.expired} tone="tomato" icon="clock" />;
    case 'today':
      return <Badge label={de.badge.today} tone="tomato" icon="clock" />;
    case 'soon':
      return <Badge label={u.days === 1 ? de.badge.tomorrow : de.badge.inDays(u.days)} tone="amber" />;
    case 'check':
      return <Badge label={de.badge.check} tone="amber" />;
    default:
      return null;
  }
}

export function CriticalIcon() {
  return <Icon name="alert" size={16} color={colors.amber} accessibilityLabel={de.critical.a11y} />;
}

export function ProductRow({
  product,
  onPress,
  showLocation = true,
  children,
}: {
  product: Product;
  onPress?: () => void;
  showLocation?: boolean;
  children?: ReactNode;
}) {
  const details = [expiryText(product.expiry), showLocation ? de.storageLocation[product.storageLocation] : null]
    .filter(Boolean)
    .join(' · ');
  return (
    <View style={styles.rowWrap}>
      <Pressable
        onPress={onPress}
        disabled={!onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        style={styles.row}
      >
        <ProductIllustration product={product} />
        <View style={styles.rowText}>
          <View style={styles.nameLine}>
            <Text style={[typography.bodyStrong, styles.name]} numberOfLines={1}>
              {product.quantity > 1 ? `${product.name}, ${de.common.quantity(product.quantity)}` : product.name}
            </Text>
            {isCritical(product) && <CriticalIcon />}
          </View>
          <Text style={[typography.caption, styles.muted]} numberOfLines={2}>
            {details}
          </Text>
        </View>
        <UrgencyBadge expiry={product.expiry} />
      </Pressable>
      {children}
    </View>
  );
}

export const styles = StyleSheet.create({
  rowWrap: { gap: 0 },
  // Figma «02 · Home» row: 40 px illustration, gap 12, 12 px vertical padding.
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  rowText: { flex: 1, gap: 2 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  name: { color: colors.ink, flexShrink: 1 },
  muted: { color: colors.inkMuted },
  divider: { height: 1, backgroundColor: colors.border, borderRadius: radius.pill },
});
