// Basic building blocks in the Figma style. Colours, spacing and type only from src/theme.

import { Image } from 'expo-image';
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
import { colors, fonts, radius, space, typography } from '@/theme';

import { PAINT_UI } from './assets';
import { Icon, type IconName } from './Icon';
import { HEADER, TAB_BAR } from './metrics';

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
        <Text
          style={[large ? typography.display : typography.title, { color: colors.ink }]}
          numberOfLines={1}
          accessibilityRole="header"
        >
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

/** The bar at the top of every tab (header proposal A/E): 44 px high, the title (or the «Frugio» wordmark on Home) at the
 * same left edge as the content, the menu at the right. Sub-screens keep `Header` with the back arrow. */
export function TabBar({ title, right }: { title?: string; right?: ReactNode }) {
  return (
    <View style={styles.tabBar}>
      <Text
        style={[title ? typography.display : styles.tabBarWordmark, { color: colors.ink }, styles.tabBarTitle]}
        numberOfLines={1}
        accessibilityRole="header"
      >
        {title ?? de.appName}
      </Text>
      {right}
    </View>
  );
}

type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'neutral' | 'danger' | 'link';

// Redesign buttons: one primary per screen, a clean 9 px rectangle with a painted cream fill and no shadow.
// Everything else is an underlined cream text link (with an optional line icon). The old variants
// secondary / soft / neutral / danger all render as links: «Weggeworfen» gets no red and no warning
// (neutral wording, no judging).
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
  const inactive = disabled || loading;
  if (variant !== 'primary') {
    return (
      <Pressable
        onPress={onPress}
        disabled={inactive}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityState={{ disabled: inactive, busy: loading }}
        style={({ pressed }) => [styles.link, (pressed || inactive) && { opacity: inactive ? 0.5 : 0.7 }, style]}
      >
        {loading ? (
          <ActivityIndicator color={colors.link} />
        ) : (
          <>
            {icon && <Icon name={icon} size={16} color={colors.link} />}
            <Text style={[small ? typography.bodySmall : typography.label, styles.linkText]}>{label}</Text>
          </>
        )}
      </Pressable>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        small && styles.buttonSmall,
        pressed && styles.buttonPressed,
        inactive && { opacity: 0.5 },
        style,
      ]}
    >
      <Image source={PAINT_UI.buttonCream} style={StyleSheet.absoluteFill} contentFit="fill" loading="eager" />
      {loading ? (
        <ActivityIndicator color={colors.onBasil} />
      ) : (
        <>
          {icon && <Icon name={icon} size={18} color={colors.onBasil} />}
          <Text style={[typography.label, { color: colors.onBasil }]}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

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
            style={[styles.segment, disabled && styles.segmentDisabled]}
          >
            <Text style={[typography.label, { color: selected ? colors.ink : colors.inkMuted }]}>{option.label}</Text>
            {selected && (
              <Image source={PAINT_UI.underline} style={styles.segmentUnderline} contentFit="fill" loading="eager" />
            )}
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
      style={[styles.toggle, { backgroundColor: value ? colors.basil : 'rgba(243, 239, 230, 0.16)' }]}
    >
      <View
        style={[
          styles.toggleKnob,
          { alignSelf: value ? 'flex-end' : 'flex-start', backgroundColor: value ? colors.surface : colors.basil },
        ]}
      />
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
  tabBar: {
    height: TAB_BAR.height,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: TAB_BAR.paddingHorizontal,
    paddingRight: TAB_BAR.paddingHorizontal - 8,
  },
  tabBarTitle: { flex: 1 },
  tabBarWordmark: { fontFamily: typography.wordmark.fontFamily, fontSize: 28, lineHeight: 34 },
  // Primary: 48 px high, 9 px corners, painted cream fill, no border, no shadow.
  button: {
    minHeight: 48,
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: colors.basil,
    paddingHorizontal: 22,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  buttonSmall: { minHeight: 40, paddingHorizontal: 16, paddingVertical: space[2] },
  buttonPressed: { backgroundColor: '#ddd2bb', transform: [{ scale: 0.98 }] },
  link: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: 6,
    minHeight: 32,
    paddingHorizontal: 4,
    paddingVertical: 6,
  },
  linkText: {
    color: colors.link,
    fontFamily: fonts.medium,
    textDecorationLine: 'underline',
    textDecorationColor: colors.linkLine,
  },
  iconButton: { padding: space[1] },
  card: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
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
  // Segmented selection: plain labels on a hairline, the selected one with a painted cream underline.
  segmented: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  segment: { flex: 1, alignItems: 'center', paddingTop: space[2], paddingBottom: 12 },
  segmentUnderline: { position: 'absolute', bottom: -3, width: 56, height: 7 },
  segmentDisabled: { opacity: 0.4 },
  chip: {
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(243, 239, 230, 0.18)',
    backgroundColor: 'transparent',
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
    backgroundColor: colors.niche,
    borderWidth: 0,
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
