// Basic building blocks in the Figma style. Colours, spacing and type only from src/theme.

import { router } from 'expo-router';
import type { ReactNode } from 'react';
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

import { Icon, type IconName } from './Icon';
import { HEADER } from './metrics';

export type { IconName } from './Icon';

export function Screen({
  children,
  edges = ['top'],
  style,
  onLayout,
}: {
  children: ReactNode;
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
  onLayout?: () => void;
}) {
  return (
    <SafeAreaView edges={edges} style={[styles.screen, style]} onLayout={onLayout}>
      {children}
    </SafeAreaView>
  );
}

/** Back one screen; where there is none (a screen opened directly, e.g. by the presentation), to `fallback`. */
export function goBack(fallback: '/' | '/capture/review' = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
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
  const back = onBack === true ? () => goBack() : onBack;
  return (
    <View style={styles.header}>
      {back && (
        <Pressable onPress={back} hitSlop={12} accessibilityRole="button" accessibilityLabel={de.common.back}>
          <Icon name="back" size={HEADER.backIconSize} />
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

type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'neutral' | 'danger' | 'link';

export function Button({
  label,
  onPress,
  variant = 'primary',
  icon,
  loading = false,
  disabled = false,
  style,
  small = false,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  icon?: IconName;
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
          {icon && <Icon name={icon} size={20} color={v.text} />}
          <Text style={[typography.label, { color: v.text }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

const buttonVariants: Record<ButtonVariant, { background: string; border: string; text: string }> = {
  primary: { background: colors.basil, border: colors.basil, text: colors.onBasil },
  secondary: { background: colors.surfaceRaised, border: colors.basil, text: colors.basil },
  soft: { background: colors.basilSoft, border: colors.basilSoft, text: colors.basil },
  // Figma «02 · Home» quick action «Weggeworfen»: surface with border, ink text.
  neutral: { background: colors.surface, border: colors.border, text: colors.ink },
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
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={styles.iconButton}
    >
      <Icon name={icon} size={22} color={color} />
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
      {icon && <Icon name={icon} size={14} color={t.text} />}
      <Text style={[typography.caption, { color: t.text }]}>{label}</Text>
    </View>
  );
}

export function Notice({ text, tone = 'amber', icon = 'alert' }: { text: string; tone?: Tone; icon?: IconName }) {
  const t = toneColors[tone];
  return (
    <View style={[styles.notice, { backgroundColor: t.background }]}>
      <Icon name={icon} size={16} color={t.text} />
      <Text style={[typography.caption, styles.flex, { color: t.text }]}>{text}</Text>
    </View>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  /** `disabled` options stay visible but cannot be chosen. */
  options: { value: T; label: string; disabled?: boolean }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <View style={styles.segmented} accessibilityRole="tablist">
      {options.map((option) => {
        const selected = option.value === value;
        const disabled = option.disabled ?? false;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            disabled={disabled}
            accessibilityRole="tab"
            accessibilityState={{ selected, disabled }}
            style={[styles.segment, selected && styles.segmentSelected, disabled && styles.segmentDisabled]}
          >
            <Text style={[typography.label, { color: selected ? colors.onBasil : colors.ink }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Figma «Toggle»: 44 × 26, basil when on, border colour when off, white 20 px knob. */
export function Toggle({
  value,
  onValueChange,
  label,
}: {
  value: boolean;
  onValueChange: (value: boolean) => void;
  label: string;
}) {
  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      aria-checked={value}
      hitSlop={8}
      style={[styles.toggle, { backgroundColor: value ? colors.basil : colors.border }]}
    >
      <View style={[styles.toggleKnob, { alignSelf: value ? 'flex-end' : 'flex-start' }]} />
    </Pressable>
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

export function Field({
  label,
  children,
  hint,
  error,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  error?: string | null;
}) {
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

export function Stepper({
  value,
  onChange,
  min = 1,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
}) {
  return (
    <View style={styles.stepper}>
      <IconButton icon="minus" label="−" onPress={() => onChange(Math.max(min, value - 1))} />
      <Text style={[typography.bodyStrong, styles.stepperValue]}>{value}</Text>
      <IconButton icon="plus" label="+" onPress={() => onChange(value + 1)} />
    </View>
  );
}

export function SectionTitle({
  title,
  hint,
  tone,
  right,
}: {
  title: string;
  hint?: string;
  tone?: Tone;
  right?: ReactNode;
}) {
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

export function EmptyState({ text, icon = 'box' }: { text: string; icon?: IconName }) {
  return (
    <View style={styles.empty}>
      <Icon name={icon} size={28} color={colors.inkMuted} />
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: HEADER.gap,
    paddingHorizontal: HEADER.paddingHorizontal,
    paddingVertical: HEADER.paddingVertical,
  },
  headerText: { flex: 1, gap: HEADER.textGap },
  // Figma «Button»: M = 14/20 px padding (48 px high), S = 8/12 px (36 px), label 14 px SemiBold.
  // The 1.5 px border is part of the height (transparent for all but Secondary).
  button: {
    minHeight: 48,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    paddingHorizontal: 20,
    paddingVertical: 14 - 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space[2],
  },
  buttonSmall: { minHeight: 36, paddingHorizontal: 12, paddingVertical: space[2] - 1.5 },
  buttonLink: {},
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
  notice: {
    flexDirection: 'row',
    gap: space[2],
    borderRadius: radius.sm,
    // Figma: 12 / 8 px padding, 16 px icon, Caption text.
    paddingHorizontal: 12,
    paddingVertical: space[2],
    alignItems: 'center',
  },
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
  segmentDisabled: { opacity: 0.4 },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  },
  toggle: { width: 44, height: 26, borderRadius: radius.pill, padding: 3, justifyContent: 'center' },
  toggleKnob: { width: 20, height: 20, borderRadius: radius.pill, backgroundColor: colors.surfaceRaised },
  chipSelected: { backgroundColor: colors.basil, borderColor: colors.basil },
  chipRow: { gap: space[2], paddingVertical: 2 },
  field: { gap: space[2] },
  input: {
    ...typography.body,
    color: colors.ink,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    // Figma «Input»: «Rahmen in ink-muted, nicht border».
    borderColor: colors.inkMuted,
    borderRadius: radius.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  stepperValue: { minWidth: 28, textAlign: 'center', color: colors.ink },
  section: { gap: 2, marginTop: space[2] },
  sectionRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  empty: { alignItems: 'center', gap: space[2], padding: space[6] },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
