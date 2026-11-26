import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { daysLeft, isCritical, today, urgency, type Category, type ExpiryDate, type Product } from '@/domain';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

import { Badge } from './ui';

const CATEGORY_ICON: Record<Category, ComponentProps<typeof MaterialCommunityIcons>['name']> = {
  meat: 'food-drumstick',
  fish: 'fish',
  dairy: 'cheese',
  readyMeals: 'food',
  vegetables: 'carrot',
  fruit: 'food-apple',
  sauces: 'bottle-tonic-outline',
  drinks: 'bottle-soda-outline',
  other: 'basket',
};

const CATEGORY_TINT: Record<Category, string> = {
  meat: colors.tomatoSoft,
  fish: colors.basilSoft,
  dairy: colors.amberSoft,
  readyMeals: colors.amberSoft,
  vegetables: colors.basilSoft,
  fruit: colors.tomatoSoft,
  sauces: colors.amberSoft,
  drinks: colors.basilSoft,
  other: colors.surface,
};

export function CategoryIcon({ category, size = 44 }: { category: Category; size?: number }) {
  return (
    <View
      style={[
        styles.icon,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: CATEGORY_TINT[category] },
      ]}
    >
      <MaterialCommunityIcons name={CATEGORY_ICON[category]} size={size * 0.5} color={colors.ink} />
    </View>
  );
}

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
  return (
    <Feather name="alert-triangle" size={16} color={colors.amber} accessibilityLabel={de.critical.a11y} />
  );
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
      <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} style={styles.row}>
        <CategoryIcon category={product.category} />
        <View style={styles.rowText}>
          <View style={styles.nameLine}>
            <Text style={[typography.bodyStrong, styles.name]} numberOfLines={1}>
              {product.quantity > 1 ? `${product.name}, ${de.common.quantity(product.quantity)}` : product.name}
            </Text>
            {isCritical(product) && <CriticalIcon />}
          </View>
          <Text style={[typography.bodySmall, styles.muted]} numberOfLines={2}>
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
  icon: { alignItems: 'center', justifyContent: 'center' },
  rowWrap: { gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[4] - 4, paddingVertical: space[2] },
  rowText: { flex: 1, gap: 2 },
  nameLine: { flexDirection: 'row', alignItems: 'center', gap: space[1] + 2 },
  name: { color: colors.ink, flexShrink: 1 },
  muted: { color: colors.inkMuted },
  divider: { height: 1, backgroundColor: colors.border, borderRadius: radius.pill },
});
