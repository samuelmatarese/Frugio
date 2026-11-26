// Basic building blocks in the Figma style. Colours, spacing and type only from src/theme.

import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

export type IconName = ComponentProps<typeof Feather>['name'];

export function Screen({
  children,
  edges = ['top'],
  style,
}: {
  children: ReactNode;
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <SafeAreaView edges={edges} style={[styles.screen, style]}>
      {children}
    </SafeAreaView>
  );
}

export function Header({
  title,
  subtitle,
  onBack,
  right,
  large = false,
}: {
  title: string;
  subtitle?: string;
  onBack?: (() => void) | true;
  right?: ReactNode;
  large?: boolean;
}) {
  const back = onBack === true ? () => router.back() : onBack;
  return (
    <View style={styles.header}>
      {back && (
        <Pressable onPress={back} hitSlop={12} accessibilityRole="button" accessibilityLabel={de.common.back}>
          <Feather name="chevron-left" size={28} color={colors.ink} />
        </Pressable>
      )}
      <View style={styles.headerText}>
        <Text style={large ? typography.display : typography.title} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text style={[typography.caption, styles.muted]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </View>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'danger' | 'link';

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  image,
  loading = false,
  disabled = false,
  style,
  small = false,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
  /** Figma icon asset instead of a Feather icon; tinted with the text colour. */
  image?: number;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  small?: boolean;
}) {
  const v = buttonVariants[variant];
  const inactive = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        { backgroundColor: v.background, borderColor: v.border },
        variant === 'link' && styles.buttonLink,
        (pressed || inactive) && { opacity: inactive ? 0.5 : 0.8 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={v.text} />
      ) : (
        <>
          {icon && <Feather name={icon} size={small ? 16 : 18} color={v.text} />}
          {image !== undefined && <Image source={image} style={styles.buttonImage} tintColor={v.text} contentFit="contain" />}
          <Text style={[small ? typography.label : typography.bodyStrong, { color: v.text }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

const buttonVariants: Record<ButtonVariant, { background: string; border: string; text: string }> = {
  primary: { background: colors.basil, border: colors.basil, text: colors.onBasil },
  secondary: { background: colors.surfaceRaised, border: colors.basil, text: colors.basil },
  soft: { background: colors.basilSoft, border: colors.basilSoft, text: colors.basil },
  danger: { background: colors.tomatoSoft, border: colors.tomatoSoft, text: colors.tomato },
  link: { background: 'transparent', border: 'transparent', text: colors.basil },
};

export function IconButton({
  icon,
  onPress,
  label,
  color = colors.ink,
}: {
  icon: IconName;
  onPress: () => void;
  label: string;
  color?: string;
}) {
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityRole="button" accessibilityLabel={label} style={styles.iconButton}>
      <Feather name={icon} size={22} color={color} />
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export type Tone = 'neutral' | 'basil' | 'amber' | 'tomato';

const toneColors: Record<Tone, { background: string; text: string; border: string }> = {
  neutral: { background: colors.surface, text: colors.inkMuted, border: colors.border },
  basil: { background: colors.basilSoft, text: colors.basil, border: colors.basilSoft },
  amber: { background: colors.amberSoft, text: colors.amber, border: colors.amberSoft },
  tomato: { background: colors.tomatoSoft, text: colors.tomato, border: colors.tomatoSoft },
};

export function Badge({ label, tone = 'neutral', icon }: { label: string; tone?: Tone; icon?: IconName }) {
  const t = toneColors[tone];
  return (
    <View style={[styles.badge, { backgroundColor: t.background, borderColor: t.border }]}>
      {icon && <Feather name={icon} size={12} color={t.text} />}
      <Text style={[typography.caption, { color: t.text }]}>{label}</Text>
    </View>
  );
}

export function Notice({ text, tone = 'amber', icon = 'alert-triangle' }: { text: string; tone?: Tone; icon?: IconName }) {
  const t = toneColors[tone];
  return (
    <View style={[styles.notice, { backgroundColor: t.background }]}>
      <Feather name={icon} size={16} color={t.text} />
      <Text style={[typography.bodySmall, styles.flex, { color: t.text }]}>{text}</Text>
    </View>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segmented} accessibilityRole="tablist">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={[styles.segment, selected && styles.segmentSelected]}
          >
            <Text style={[typography.label, { color: selected ? colors.onBasil : colors.ink }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Chip({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[typography.label, { color: selected ? colors.onBasil : colors.ink }]}>{label}</Text>
    </Pressable>
  );
}

export function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
      {children}
    </ScrollView>
  );
}

export function Field({ label, children, hint, error }: { label: string; children: ReactNode; hint?: string; error?: string | null }) {
  return (
    <View style={styles.field}>
      <Text style={[typography.label, { color: colors.ink }]}>{label}</Text>
      {children}
      {error ? (
        <Text style={[typography.caption, { color: colors.tomato }]}>{error}</Text>
      ) : hint ? (
        <Text style={[typography.caption, styles.muted]}>{hint}</Text>
      ) : null}
    </View>
  );
}

export function Input(props: TextInputProps) {
  return <TextInput placeholderTextColor={colors.inkMuted} {...props} style={[styles.input, props.style]} />;
}

export function Stepper({ value, onChange, min = 1 }: { value: number; onChange: (value: number) => void; min?: number }) {
  return (
    <View style={styles.stepper}>
      <IconButton icon="minus" label="−" onPress={() => onChange(Math.max(min, value - 1))} />
      <Text style={[typography.bodyStrong, styles.stepperValue]}>{value}</Text>
      <IconButton icon="plus" label="+" onPress={() => onChange(value + 1)} />
    </View>
  );
}

export function SectionTitle({ title, hint, tone, right }: { title: string; hint?: string; tone?: Tone; right?: ReactNode }) {
  const color = tone === 'amber' ? colors.amber : tone === 'tomato' ? colors.tomato : colors.ink;
  return (
    <View style={styles.section}>
      <View style={styles.sectionRow}>
        <Text style={[typography.bodyStrong, styles.flex, { color }]}>{title}</Text>
        {right}
      </View>
      {hint ? <Text style={[typography.bodySmall, styles.muted]}>{hint}</Text> : null}
    </View>
  );
}

export function EmptyState({ text, icon = 'inbox' }: { text: string; icon?: IconName }) {
  return (
    <View style={styles.empty}>
      <Feather name={icon} size={28} color={colors.inkMuted} />
      <Text style={[typography.body, styles.muted, styles.center]}>{text}</Text>
    </View>
  );
}

export function Loading() {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={colors.basil} size="large" />
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  muted: { color: colors.inkMuted },
  // Figma: 20 px side margin for screen titles.
  header: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingHorizontal: 20, paddingVertical: space[2] },
  headerText: { flex: 1, gap: 2 },
  button: {
    minHeight: 52,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    paddingHorizontal: space[4],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
  },
  buttonImage: { width: 20, height: 20 },
  buttonSmall: { minHeight: 40, paddingHorizontal: space[4] - 4 },
  buttonLink: { minHeight: 44 },
  iconButton: { padding: space[1] },
  card: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space[4],
    gap: space[2],
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[1],
    alignSelf: 'flex-start',
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: space[2] + 2,
    paddingVertical: 3,
  },
  notice: { flexDirection: 'row', gap: space[2], borderRadius: radius.sm, padding: space[2] + 4, alignItems: 'flex-start' },
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space[1],
    gap: space[1],
  },
  segment: { flex: 1, alignItems: 'center', paddingVertical: space[2], borderRadius: radius.pill },
  segmentSelected: { backgroundColor: colors.basil },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    paddingHorizontal: space[4] - 2,
    paddingVertical: space[2],
  },
  chipSelected: { backgroundColor: colors.basil, borderColor: colors.basil },
  chipRow: { gap: space[2], paddingVertical: 2 },
  field: { gap: space[2] },
  input: {
    ...typography.body,
    color: colors.ink,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: space[4] - 2,
    paddingVertical: space[2] + 4,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  stepperValue: { minWidth: 28, textAlign: 'center', color: colors.ink },
  section: { gap: 2, marginTop: space[2] },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  empty: { alignItems: 'center', gap: space[2], padding: space[6] },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
