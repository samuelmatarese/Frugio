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
import { otherCompartmentLayer, type CompartmentShape } from './CompartmentZoom';
import { COMPARTMENT } from './metrics';
import { TintedImage } from './TintedImage';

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
        <Image loading="eager" source={LIGHT_GLOW} style={styles.glow} contentFit="fill" />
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

/** What a compartment shows: illustration, icon, count, name, alert pill. Also drawn by the transition overlay. */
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
  const illustration = ILLUSTRATIONS[category];
  const alert = compartmentAlert(products, today());
  return (
    <View style={[styles.compartment, pressed && styles.compartmentPressed]}>
      <View
        style={[
          styles.illustration,
          {
            width: illustration.width,
            height: illustration.height,
            bottom: illustration.bottom,
            right: illustration.right,
          },
        ]}
      >
        <Image loading="eager" source={illustration.source} style={styles.fill} contentFit="contain" />
      </View>
      {kind === 'door' && <View style={styles.doorFront} />}
      {kind === 'drawer' && <View style={styles.drawerHandle} />}
      <View style={styles.labels}>
        <View style={styles.compartmentTop}>
          <TintedImage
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
      </View>
    </View>
  );
}

function AlertPill({ alert }: { alert: NonNullable<ReturnType<typeof compartmentAlert>> }) {
  const { mostUrgent, count } = alert;
  const urgent = mostUrgent.kind === 'expired' || mostUrgent.kind === 'today';
  const tint = urgent ? colors.tomato : colors.amber;
  return (
    <View style={[styles.pill, { backgroundColor: urgent ? colors.tomatoSoft : colors.amberSoft }]}>
      <TintedImage source={CLOCK} style={styles.clock} tintColor={tint} contentFit="contain" />
      <Text style={[typography.caption, { color: tint }]} numberOfLines={1}>
        {de.inventory.alert(count, mostUrgent.kind, mostUrgent.kind === 'soon' ? mostUrgent.days : 0)}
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
  labels: { gap: COMPARTMENT.gap },
  fill: { width: '100%', height: '100%' },
  compartment: {
    flex: 1,
    backgroundColor: colors.basilSoft,
    borderRadius: radius.sm,
    padding: COMPARTMENT.padding,
    gap: COMPARTMENT.gap,
    overflow: 'hidden',
  },
  compartmentPressed: { backgroundColor: colors.basil },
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
