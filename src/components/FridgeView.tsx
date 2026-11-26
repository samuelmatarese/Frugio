// Inventory as a picture of the storage place (Nr. 14).
// Fridge: Figma «08 · Kühlschrank» → «Kühlschrank-Illustration» (node 6:707), assets in assets/fridge/.
// Freezer and pantry have no Figma design yet: same compartments in a simple cabinet.

import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { CATEGORIES, compartmentAlert, today, type Category, type Product, type StorageLocation } from '@/domain';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

const ICONS: Record<Category, number> = {
  readyMeals: require('../../assets/fridge/icon-pot.svg'),
  other: require('../../assets/fridge/icon-dots.svg'),
  dairy: require('../../assets/fridge/icon-milk.svg'),
  meat: require('../../assets/fridge/icon-meat.svg'),
  fish: require('../../assets/fridge/icon-fish.svg'),
  vegetables: require('../../assets/fridge/icon-carrot.svg'),
  fruit: require('../../assets/fridge/icon-apple.svg'),
  sauces: require('../../assets/fridge/icon-jar.svg'),
  drinks: require('../../assets/fridge/icon-bottle.svg'),
};

/** Illustration per compartment, size and position from Figma (bottom/right offsets in px). */
const ILLUSTRATIONS: Record<Category, { source: number; width: number; height: number; bottom: number; right: number }> = {
  readyMeals: { source: require('../../assets/fridge/illustration-ready-meals.svg'), width: 44, height: 34, bottom: 4, right: 8 },
  other: { source: require('../../assets/fridge/illustration-other.svg'), width: 30, height: 26, bottom: 4, right: 8 },
  dairy: { source: require('../../assets/fridge/illustration-dairy.svg'), width: 84, height: 64, bottom: -4, right: 8 },
  meat: { source: require('../../assets/fridge/illustration-meat.svg'), width: 32, height: 32, bottom: 0, right: 0 },
  fish: { source: require('../../assets/fridge/illustration-fish.svg'), width: 44, height: 24, bottom: 4, right: 6 },
  vegetables: { source: require('../../assets/fridge/illustration-vegetables.svg'), width: 44, height: 40, bottom: -2, right: -4 },
  fruit: { source: require('../../assets/fridge/illustration-fruit.svg'), width: 44, height: 40, bottom: 0, right: 6 },
  sauces: { source: require('../../assets/fridge/illustration-sauces.svg'), width: 54, height: 50, bottom: 26, right: 8 },
  drinks: { source: require('../../assets/fridge/illustration-drinks.svg'), width: 54, height: 60, bottom: 24, right: 8 },
};

const CLOCK = require('../../assets/fridge/icon-clock-amber.svg');
const LIGHT_GLOW = require('../../assets/fridge/light-glow.svg');

type CompartmentKind = 'shelf' | 'drawer' | 'door';

interface ViewProps {
  products: Product[];
  onOpen: (category: Category) => void;
}

export function StorageView({ location, products, onOpen }: ViewProps & { location: StorageLocation }) {
  return location === 'fridge' ? (
    <FridgeView products={products} onOpen={onOpen} />
  ) : (
    <CabinetView products={products} onOpen={onOpen} drawers={location === 'freezer'} />
  );
}

export function FridgeView({ products, onOpen }: ViewProps) {
  const compartment = (category: Category, style: ViewStyle, kind: CompartmentKind = 'shelf') => (
    <Compartment
      category={category}
      products={products.filter((p) => p.category === category)}
      onPress={() => onOpen(category)}
      kind={kind}
      style={style}
    />
  );

  return (
    <View style={styles.body}>
      <Image source={LIGHT_GLOW} style={styles.glow} contentFit="fill" />
      <View style={styles.innerLight} />
      <View style={styles.mainColumn}>
        <View style={[styles.row, { height: 96 }]}>
          {compartment('readyMeals', { flex: 150 })}
          {compartment('other', { flex: 82 })}
        </View>
        <Shelf />
        <View style={[styles.row, { height: 96 }]}>{compartment('dairy', { flex: 1 })}</View>
        <Shelf />
        <View style={[styles.row, { height: 104 }]}>
          {compartment('meat', { flex: 1 })}
          {compartment('fish', { flex: 1 })}
        </View>
        <Shelf />
        <View style={[styles.row, { height: 96 }]}>
          {compartment('vegetables', { flex: 1 }, 'drawer')}
          {compartment('fruit', { flex: 1 }, 'drawer')}
        </View>
      </View>
      <View style={styles.doorSeparator} />
      <View style={styles.doorColumn}>
        {compartment('sauces', { height: 200 }, 'door')}
        {compartment('drinks', { height: 208 }, 'door')}
      </View>
    </View>
  );
}

// ASSUMPTION: no Figma design for freezer and pantry; two compartments per shelf, freezer with drawer handles.
function CabinetView({ products, onOpen, drawers }: ViewProps & { drawers: boolean }) {
  const rows: Category[][] = [];
  for (let i = 0; i < CATEGORIES.length; i += 2) rows.push(CATEGORIES.slice(i, i + 2));
  return (
    <View style={[styles.body, styles.cabinet]}>
      {rows.map((row, index) => (
        <View key={row.join('-')}>
          {index > 0 && <Shelf />}
          <View style={[styles.row, { height: 96 }]}>
            {row.map((category) => (
              <Compartment
                key={category}
                category={category}
                products={products.filter((p) => p.category === category)}
                onPress={() => onOpen(category)}
                kind={drawers ? 'drawer' : 'shelf'}
                style={{ flex: 1 }}
              />
            ))}
          </View>
        </View>
      ))}
    </View>
  );
}

function Shelf() {
  return <View style={styles.shelf} />;
}

function Compartment({
  category,
  products,
  onPress,
  kind,
  style,
}: {
  category: Category;
  products: Product[];
  onPress: () => void;
  kind: CompartmentKind;
  style: ViewStyle;
}) {
  const illustration = ILLUSTRATIONS[category];
  const alert = compartmentAlert(products, today());
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={de.inventory.compartmentA11y(de.category[category], products.length)}
      style={[styles.compartmentWrap, style]}
    >
      {({ pressed }) => (
        <View style={[styles.compartment, pressed && styles.compartmentPressed]}>
          <Image
            source={illustration.source}
            style={[
              styles.illustration,
              {
                width: illustration.width,
                height: illustration.height,
                bottom: illustration.bottom,
                right: illustration.right,
              },
            ]}
            contentFit="contain"
          />
          {kind === 'door' && <View style={styles.doorFront} />}
          {kind === 'drawer' && <View style={styles.drawerHandle} />}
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
        </View>
      )}
    </Pressable>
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
      <Image
        source={require('../../assets/fridge/icon-info.svg')}
        style={styles.clock}
        tintColor={colors.inkMuted}
        contentFit="contain"
      />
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
  compartmentWrap: { borderRadius: radius.sm },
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
