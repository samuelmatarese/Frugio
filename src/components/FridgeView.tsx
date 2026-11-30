// Inventory as a picture of the storage place (Nr. 14).
// Fridge: Figma «08 · Kühlschrank» → «Kühlschrank-Illustration» (node 6:707), assets in assets/fridge/.
// Freezer and pantry have no Figma design yet: same compartments in a simple cabinet.

import { Image } from 'expo-image';
import { useRef, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type HostInstance, type ViewStyle } from 'react-native';

import { CATEGORIES, compartmentAlert, today, type Category, type Product, type StorageLocation } from '@/domain';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

import { CATEGORY_ICONS, FRIDGE_ILLUSTRATIONS, ICONS as ICONS_UI } from './assets';
import {
  activeIllustrationLayer,
  activeLabelsLayer,
  otherCompartmentLayer,
  tintBorderLayer,
  tintLayer,
  type WindowRect,
} from './CompartmentZoom';

const ICONS = CATEGORY_ICONS;

/** Position of each illustration inside its compartment (bottom/right offsets in px, from Figma). */
const PLACEMENT: Record<Category, { bottom: number; right: number }> = {
  readyMeals: { bottom: 4, right: 8 },
  other: { bottom: 4, right: 8 },
  dairy: { bottom: -4, right: 8 },
  meat: { bottom: 0, right: 0 },
  fish: { bottom: 4, right: 6 },
  vegetables: { bottom: -2, right: -4 },
  fruit: { bottom: 0, right: 6 },
  sauces: { bottom: 26, right: 8 },
  drinks: { bottom: 24, right: 8 },
};
const ILLUSTRATIONS = Object.fromEntries(
  (Object.keys(FRIDGE_ILLUSTRATIONS) as Category[]).map((c) => [c, { ...FRIDGE_ILLUSTRATIONS[c], ...PLACEMENT[c] }]),
) as Record<Category, (typeof FRIDGE_ILLUSTRATIONS)[Category] & { bottom: number; right: number }>;

const CLOCK = ICONS_UI.clock;
const LIGHT_GLOW = require('../../assets/fridge/light-glow.svg');

type CompartmentKind = 'shelf' | 'drawer' | 'door';

interface ViewProps {
  products: Product[];
  /** `rect` is the compartment's position in the window, for the zoom transition. */
  onOpen: (category: Category, rect: WindowRect | null) => void;
  /** Zoom transition into a compartment: `active` is the tapped one, `progress` 0 → 1 (CompartmentZoom). */
  zoom?: { progress: Animated.Value; active: Category | null };
}

export function StorageView({ location, ...props }: ViewProps & { location: StorageLocation }) {
  return location === 'fridge' ? (
    <FridgeView {...props} />
  ) : (
    <CabinetView {...props} drawers={location === 'freezer'} />
  );
}

export function FridgeView({ products, onOpen, zoom }: ViewProps) {
  const compartment = (category: Category, style: ViewStyle, kind: CompartmentKind = 'shelf') => (
    <Compartment
      category={category}
      products={products.filter((p) => p.category === category)}
      onPress={(rect) => onOpen(category, rect)}
      kind={kind}
      style={style}
      zoom={zoom}
    />
  );
  // Shelves, light and door edge recede with the other compartments while zooming in.
  const fixtures = zoom?.active ? { opacity: otherCompartmentLayer(zoom.progress).opacity } : null;
  const body = bodyTint(zoom);

  return (
    <Animated.View style={[styles.body, body]}>
      <Animated.View style={[StyleSheet.absoluteFill, fixtures]} pointerEvents="none">
        <Image source={LIGHT_GLOW} style={styles.glow} contentFit="fill" />
        <View style={styles.innerLight} />
      </Animated.View>
      <View style={styles.mainColumn}>
        <View style={[styles.row, { height: 96 }]}>
          {compartment('readyMeals', { flex: 150 })}
          {compartment('other', { flex: 82 })}
        </View>
        <Shelf fade={fixtures} />
        <View style={[styles.row, { height: 96 }]}>{compartment('dairy', { flex: 1 })}</View>
        <Shelf fade={fixtures} />
        <View style={[styles.row, { height: 104 }]}>
          {compartment('meat', { flex: 1 })}
          {compartment('fish', { flex: 1 })}
        </View>
        <Shelf fade={fixtures} />
        <View style={[styles.row, { height: 96 }]}>
          {compartment('vegetables', { flex: 1 }, 'drawer')}
          {compartment('fruit', { flex: 1 }, 'drawer')}
        </View>
      </View>
      <Animated.View style={[styles.doorSeparator, fixtures]} />
      <View style={styles.doorColumn}>
        {compartment('sauces', { height: 200 }, 'door')}
        {compartment('drinks', { height: 208 }, 'door')}
      </View>
    </Animated.View>
  );
}

// ASSUMPTION: no Figma design for freezer and pantry; two compartments per shelf, freezer with drawer handles.
function CabinetView({ products, onOpen, zoom, drawers }: ViewProps & { drawers: boolean }) {
  const fixtures = zoom?.active ? { opacity: otherCompartmentLayer(zoom.progress).opacity } : null;
  const body = bodyTint(zoom);
  const rows: Category[][] = [];
  for (let i = 0; i < CATEGORIES.length; i += 2) rows.push(CATEGORIES.slice(i, i + 2));
  return (
    <Animated.View style={[styles.body, styles.cabinet, body]}>
      {rows.map((row, index) => (
        <View key={row.join('-')}>
          {index > 0 && <Shelf fade={fixtures} />}
          <View style={[styles.row, { height: 96 }]}>
            {row.map((category) => (
              <Compartment
                key={category}
                category={category}
                products={products.filter((p) => p.category === category)}
                onPress={(rect) => onOpen(category, rect)}
                kind={drawers ? 'drawer' : 'shelf'}
                style={{ flex: 1 }}
                zoom={zoom}
              />
            ))}
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

/** Fridge body while zooming into a compartment: white and its border turn into the compartment colour. */
function bodyTint(zoom: ViewProps['zoom']) {
  if (!zoom?.active) return null;
  return [tintLayer(zoom.progress, colors.surfaceRaised), tintBorderLayer(zoom.progress, colors.border)];
}

function Shelf({ fade }: { fade: { opacity: Animated.AnimatedInterpolation<number> } | null }) {
  return <Animated.View style={[styles.shelf, fade]} />;
}

function Compartment({
  category,
  products,
  onPress,
  kind,
  style,
  zoom,
}: {
  category: Category;
  products: Product[];
  onPress: (rect: WindowRect | null) => void;
  kind: CompartmentKind;
  style: ViewStyle;
  zoom: ViewProps['zoom'];
}) {
  // During the zoom every part of the fridge is a layer with its own speed (parallax, see CompartmentZoom).
  const zooming = zoom?.active ?? null;
  const isActive = zooming === category;
  const wrapLayer = zooming && !isActive ? otherCompartmentLayer(zoom!.progress) : null;
  const labelsLayer = isActive ? activeLabelsLayer(zoom!.progress) : null;
  const illustrationLayer = isActive ? activeIllustrationLayer(zoom!.progress) : null;
  const illustration = ILLUSTRATIONS[category];
  const alert = compartmentAlert(products, today());
  const ref = useRef<HostInstance>(null);
  const press = () => {
    const view = ref.current;
    if (!view) return onPress(null);
    view.measureInWindow((x, y, width, height) => onPress({ x, y, width, height }));
  };
  return (
    <Animated.View style={[style, wrapLayer]}>
      <Pressable
        ref={ref}
        onPress={press}
        accessibilityRole="button"
        accessibilityLabel={de.inventory.compartmentA11y(de.category[category], products.length)}
        style={styles.compartmentWrap}
      >
        {({ pressed }) => (
          <View style={[styles.compartment, pressed && !isActive && styles.compartmentPressed]}>
            <Animated.View
              style={[
                styles.illustration,
                {
                  width: illustration.width,
                  height: illustration.height,
                  bottom: illustration.bottom,
                  right: illustration.right,
                },
                illustrationLayer,
              ]}
            >
              <Image source={illustration.source} style={styles.fill} contentFit="contain" />
            </Animated.View>
            {kind === 'door' && <View style={styles.doorFront} />}
            {kind === 'drawer' && <View style={styles.drawerHandle} />}
            <Animated.View style={[styles.labels, labelsLayer]}>
              <View style={styles.compartmentTop}>
                <Image
                  source={ICONS[category]}
                  style={styles.icon}
                  tintColor={pressed ? colors.onBasil : colors.basil}
                  contentFit="contain"
                />
                <View style={styles.count}>
                  <Text style={[typography.caption, { color: colors.basil }]}>{products.length}</Text>
                </View>
              </View>
              <Text style={[typography.caption, { color: pressed ? colors.onBasil : colors.basil }]}>
                {de.category[category]}
              </Text>
              {alert && <AlertPill alert={alert} />}
            </Animated.View>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}

function AlertPill({ alert }: { alert: NonNullable<ReturnType<typeof compartmentAlert>> }) {
  const { mostUrgent, count } = alert;
  const urgent = mostUrgent.kind === 'expired' || mostUrgent.kind === 'today';
  const tint = urgent ? colors.tomato : colors.amber;
  return (
    <View style={[styles.pill, { backgroundColor: urgent ? colors.tomatoSoft : colors.amberSoft }]}>
      <Image source={CLOCK} style={styles.clock} tintColor={tint} contentFit="contain" />
      <Text style={[typography.caption, { color: tint }]} numberOfLines={1}>
        {de.inventory.alert(count, mostUrgent.kind, mostUrgent.kind === 'soon' ? mostUrgent.days : 0)}
      </Text>
    </View>
  );
}

export function InfoHint({ children }: { children: ReactNode }) {
  return (
    <View style={styles.hint}>
      <Image source={ICONS_UI.info} style={styles.clock} tintColor={colors.inkMuted} contentFit="contain" />
      <Text style={[typography.caption, { color: colors.inkMuted }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceRaised,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: 24,
    padding: 10,
    overflow: 'hidden',
  },
  cabinet: { flexDirection: 'column' },
  glow: { position: 'absolute', left: 54, top: -40, width: 152, height: 72 },
  innerLight: {
    position: 'absolute',
    left: 108,
    top: 2,
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.fridgeLight,
  },
  mainColumn: { flex: 1 },
  row: { flexDirection: 'row', gap: space[2] },
  shelf: { height: 4, borderRadius: 2, backgroundColor: colors.border, marginVertical: 2, marginHorizontal: -2 },
  doorSeparator: { width: 2, backgroundColor: colors.border, marginVertical: -12, marginHorizontal: 7 },
  doorColumn: { width: 70, gap: space[2] },
  compartmentWrap: { flex: 1, borderRadius: radius.sm },
  labels: { gap: space[1] },
  fill: { width: '100%', height: '100%' },
  compartment: {
    flex: 1,
    backgroundColor: colors.basilSoft,
    borderRadius: radius.sm,
    padding: space[2],
    gap: space[1],
    overflow: 'hidden',
  },
  compartmentPressed: { backgroundColor: colors.basil },
  compartmentTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  icon: { width: 20, height: 20 },
  count: { backgroundColor: colors.surfaceRaised, borderRadius: radius.pill, paddingHorizontal: space[2] },
  illustration: { position: 'absolute' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: space[1],
    paddingHorizontal: 10,
    paddingVertical: space[1],
    borderRadius: radius.pill,
  },
  clock: { width: 14, height: 14 },
  doorFront: {
    position: 'absolute',
    bottom: 6,
    left: 4,
    right: 4,
    height: 30,
    borderRadius: 6,
    backgroundColor: colors.doorShelf,
    borderColor: colors.surfaceRaised,
    borderWidth: 1,
    borderTopWidth: 3,
  },
  drawerHandle: {
    position: 'absolute',
    top: 2,
    alignSelf: 'center',
    left: '50%',
    marginLeft: -14,
    width: 28,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.fridgeHandle,
  },
  hint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space[2] },
});
