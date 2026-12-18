// Inventory as a picture of the storage place (Nr. 14).
// Fridge: Figma «08 · Kühlschrank» → «Kühlschrank-Illustration» (node 6:707), assets in assets/fridge/.
// Freezer and pantry have no Figma design yet: same compartments in a simple cabinet.

import { Image } from 'expo-image';
import { useRef, type ReactNode } from 'react';
import { Animated, Pressable, StyleSheet, Text, View, type HostInstance, type ViewStyle } from 'react-native';

import { CATEGORIES, compartmentAlert, sortByExpiry, today, type Category, type Product, type StorageLocation } from '@/domain';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

import { ICONS as ICONS_UI, PAINT_UI, PAINTED, paintedFood } from './assets';
import { otherCompartmentLayer, type CompartmentShape } from './CompartmentZoom';
import { COMPARTMENT } from './metrics';
import { TintedImage } from './TintedImage';

type CompartmentKind = 'shelf' | 'drawer' | 'door';

interface ViewProps {
  products: Product[];
  /** `shape` is the compartment's position in the window and a copy of it, for the transition (CompartmentZoom). */
  onOpen: (category: Category, shape: CompartmentShape | null) => void;
  /** Transition into a compartment: `active` is the tapped one, `progress` 0 → 1 (CompartmentZoom). */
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
      onPress={(shape) => onOpen(category, shape)}
      kind={kind}
      style={style}
      zoom={zoom}
    />
  );
  // Shelves, light and door edge recede with the other compartments while zooming in.
  const fixtures = zoom?.active ? { opacity: otherCompartmentLayer(zoom.progress).opacity } : null;

  return (
    <View style={styles.body}>
      <Animated.View style={[StyleSheet.absoluteFill, fixtures]} pointerEvents="none">
        {/* painted light from the lamp at the top, kept faint (redesign: «zu sichtbar» → 30 %) */}
        <Image loading="eager" source={PAINT_UI.fridgeGlow} style={styles.glow} contentFit="fill" />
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
    </View>
  );
}

// ASSUMPTION: no Figma design for freezer and pantry; two compartments per shelf, freezer with drawer handles.
function CabinetView({ products, onOpen, zoom, drawers }: ViewProps & { drawers: boolean }) {
  const fixtures = zoom?.active ? { opacity: otherCompartmentLayer(zoom.progress).opacity } : null;
  const rows: Category[][] = [];
  for (let i = 0; i < CATEGORIES.length; i += 2) rows.push(CATEGORIES.slice(i, i + 2));
  return (
    <View style={[styles.body, styles.cabinet]}>
      {rows.map((row, index) => (
        <View key={row.join('-')}>
          {index > 0 && <Shelf fade={fixtures} />}
          <View style={[styles.row, { height: 96 }]}>
            {row.map((category) => (
              <Compartment
                key={category}
                category={category}
                products={products.filter((p) => p.category === category)}
                onPress={(shape) => onOpen(category, shape)}
                kind={drawers ? 'drawer' : 'shelf'}
                style={{ flex: 1 }}
                zoom={zoom}
              />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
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
  onPress: (shape: CompartmentShape | null) => void;
  kind: CompartmentKind;
  style: ViewStyle;
  zoom: ViewProps['zoom'];
}) {
  // While the tapped compartment grows into the page (an overlay copy of it lies on top), the others recede.
  const zooming = zoom?.active ?? null;
  const isActive = zooming === category;
  const wrapLayer = zooming && !isActive ? otherCompartmentLayer(zoom!.progress) : null;
  const ref = useRef<HostInstance>(null);
  const press = () => {
    const view = ref.current;
    if (!view) return onPress(null);
    view.measureInWindow((x, y, width, height) =>
      onPress({
        rect: { x, y, width, height },
        face: <CompartmentFace category={category} products={products} kind={kind} pressed={false} />,
        title: de.category[category],
      }),
    );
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
          <CompartmentFace category={category} products={products} kind={kind} pressed={pressed && !isActive} />
        )}
      </Pressable>
    </Animated.View>
  );
}

/** What a compartment shows: its name, a painted tag when something is due, and the painted food inside
 * (redesign «Kühlschrank»). Also drawn by the transition overlay. */
function CompartmentFace({
  category,
  products,
  kind,
  pressed,
}: {
  category: Category;
  products: Product[];
  kind: CompartmentKind;
  pressed: boolean;
}) {
  const alert = compartmentAlert(products, today());
  // One painting per kind of food, most urgent first, at most three (a door shelf shows them stacked).
  const seen = new Set<string>();
  const art = sortByExpiry(products)
    .map((p) => paintedFood(p))
    .filter((f) => (seen.has(f) ? false : (seen.add(f), true)))
    .slice(0, kind === 'door' ? 3 : 2);
  return (
    <View style={[styles.compartment, pressed && styles.compartmentPressed, products.length === 0 && styles.compartmentEmpty]}>
      {kind === 'drawer' && <View style={styles.drawerHandle} />}
      <View style={styles.labels}>
        <Text style={[typography.caption, styles.name]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          {de.category[category]}
        </Text>
        {alert && <AlertTag alert={alert} />}
      </View>
      <View style={kind === 'door' ? styles.doorItems : styles.items} pointerEvents="none">
        {art.map((food, i) => (
          <Image
            key={food}
            loading="eager"
            source={PAINTED[food].object}
            style={[kind === 'door' ? styles.doorArt : styles.art, kind !== 'door' && i > 0 && styles.artOverlap]}
            contentFit="contain"
          />
        ))}
      </View>
    </View>
  );
}

/** Painted tag: orange for today or expired, amber for soon. Words only, no clock. */
function AlertTag({ alert }: { alert: NonNullable<ReturnType<typeof compartmentAlert>> }) {
  const { mostUrgent } = alert;
  const urgent = mostUrgent.kind === 'expired' || mostUrgent.kind === 'today';
  const label =
    mostUrgent.kind === 'expired'
      ? de.badge.left(-1)
      : mostUrgent.kind === 'today'
        ? de.badge.left(0)
        : de.badge.left(mostUrgent.kind === 'soon' ? mostUrgent.days : 3);
  return (
    <View style={styles.tag}>
      <Image loading="eager" source={urgent ? PAINT_UI.tagToday : PAINT_UI.tagSoon} style={StyleSheet.absoluteFill} contentFit="fill" />
      <Text style={[typography.caption, styles.tagText]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function InfoHint({ children }: { children: ReactNode }) {
  return (
    <View style={styles.hint}>
      <TintedImage source={ICONS_UI.info} style={styles.clock} tintColor={colors.inkMuted} contentFit="contain" />
      <Text style={[typography.caption, { color: colors.inkMuted }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  body: {
    flexDirection: 'row',
    backgroundColor: '#18251f',
    borderRadius: 22,
    padding: 8,
    overflow: 'hidden',
  },
  cabinet: { flexDirection: 'column' },
  glow: { position: 'absolute', left: '-18%', top: -10, width: '135%', height: '70%', opacity: 0.3 },
  innerLight: {
    position: 'absolute',
    left: '50%',
    marginLeft: -38,
    top: 0,
    width: 76,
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
  labels: { gap: COMPARTMENT.gap },
  fill: { width: '100%', height: '100%' },
  compartment: {
    flex: 1,
    backgroundColor: colors.surfaceRaised,
    borderRadius: 12,
    padding: COMPARTMENT.padding,
    gap: COMPARTMENT.gap,
    overflow: 'hidden',
  },
  compartmentPressed: { backgroundColor: colors.raised },
  compartmentEmpty: { opacity: 0.75 },
  name: { color: colors.ink, fontFamily: typography.label.fontFamily, fontSize: 13.5 },
  items: { position: 'absolute', left: 4, bottom: 2, flexDirection: 'row', alignItems: 'flex-end' },
  art: { width: 54, height: 54 },
  artOverlap: { marginLeft: -12 },
  doorItems: { position: 'absolute', left: 0, right: 0, top: 30, bottom: 6, justifyContent: 'space-around', alignItems: 'center' },
  doorArt: { width: 48, height: 48 },
  tag: { alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 2, marginLeft: -4 },
  tagText: { color: '#2a1f16', fontFamily: typography.label.fontFamily, fontSize: 11 },
  compartmentTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  icon: { width: COMPARTMENT.iconSize, height: COMPARTMENT.iconSize },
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
