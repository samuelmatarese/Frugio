// Manual capture (Nr. 3), calmer version of Figma «06 · Manuell erfassen» (Entscheid 2026-12-07).
// Product name on top, then one list: Kategorie (suggested from the name), Lagerort, Menge.
// «Haltbarkeit» opens the same date input as the review screen (date type, typed or spoken, quick picks).
// Also used to edit an item in the review screen (?key=…) and a saved product (?productId=…).
// ?from=review: opened from «Artikel hinzufügen», goes back to the review screen.

import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DateInputSheet } from '@/components/DateInputSheet';
import { Icon, type IconName } from '@/components/Icon';
import { OptionSheet } from '@/components/OptionSheet';
import { ProductIllustration } from '@/components/ProductIllustration';
import { Badge, Button, goBack, Header, Notice, Screen } from '@/components/ui';
import {
  CATEGORIES,
  defaultStorageLocation,
  estimateExpiryFallback,
  isCritical,
  SHELF_LIFE,
  suggestCategory,
  today,
  type Category,
  type DateSource,
  type DateType,
  type ExpiryDate,
  type StorageLocation,
} from '@/domain';
import { getAi } from '@/services/ai';
import { newReviewItem } from '@/services/capture';
import { useApp } from '@/state/AppProvider';
import { useReviewDraft } from '@/state/ReviewDraft';
import { de } from '@/strings/de';
import { colors, radius, space, typography } from '@/theme';

const LOCATIONS: StorageLocation[] = ['fridge', 'freezer', 'pantry'];

/** How the category was set: guessed from the name, chosen by the user, or list open for choosing. */
type CategoryMode = 'suggested' | 'chosen' | 'open';

export default function ManualScreen() {
  const params = useLocalSearchParams<{ key?: string; productId?: string; from?: string }>();
  const { products, updateProduct } = useApp();
  const draft = useReviewDraft();
  const insets = useSafeAreaInsets();

  const draftItem = params.key ? draft.draft?.items.find((i) => i.key === params.key) : undefined;
  const savedProduct = params.productId ? products.find((p) => p.id === params.productId) : undefined;
  const initial = draftItem
    ? { ...draftItem.product, expiry: draftItem.expiry }
    : savedProduct
      ? { ...savedProduct }
      : null;
  const editing = initial !== null;

  const [name, setName] = useState(initial?.name ?? '');
  const [category, setCategory] = useState<Category>(initial?.category ?? 'other');
  const [categoryMode, setCategoryMode] = useState<CategoryMode>(editing ? 'chosen' : 'open');
  const [location, setLocation] = useState<StorageLocation>(initial?.storageLocation ?? 'fridge');
  const [locationTouched, setLocationTouched] = useState(editing);
  const [quantity, setQuantity] = useState(initial?.quantity ?? 1);
  const [dateType, setDateType] = useState<DateType>(initial?.expiry.type ?? 'bestBefore');
  const [dateTypeTouched, setDateTypeTouched] = useState(editing);
  const [date, setDate] = useState<string | null>(initial?.expiry.date ?? null);
  const [dateSource, setDateSource] = useState<DateSource | null>(initial?.expiry.source ?? null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [sheet, setSheet] = useState<'category' | 'location' | null>(null);
  const [estimating, setEstimating] = useState(false);
  // Messages are shown where they belong: name error under the name, AI fallback under the date,
  // «… ist im Einkauf» at the top, save errors at the bottom.
  const [nameError, setNameError] = useState<string | null>(null);
  const [dateNote, setDateNote] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const clearMessages = () => {
    setNameError(null);
    setDateNote(null);
    setSavedNote(null);
    setSaveError(null);
  };
  const [saving, setSaving] = useState(false);

  const applyCategory = (value: Category, mode: CategoryMode) => {
    setCategory(value);
    setCategoryMode(mode);
    const nextLocation = locationTouched ? location : defaultStorageLocation(value);
    setLocation(nextLocation);
    if (!dateTypeTouched) setDateType(SHELF_LIFE[value][nextLocation].type);
  };

  const changeName = (text: string) => {
    setName(text);
    clearMessages();
    if (categoryMode === 'chosen') return;
    const suggestion = suggestCategory(text);
    if (suggestion) applyCategory(suggestion, 'suggested');
    else if (categoryMode === 'suggested') setCategoryMode('open');
  };

  const pickDate = (value: string, source: DateSource = 'manual') => {
    setDate(value);
    setDateSource(source);
    clearMessages();
  };

  const estimateWithAi = async () => {
    setEstimating(true);
    clearMessages();
    const product = { name: name.trim() || de.category[category], quantity, category, storageLocation: location };
    let expiry: ExpiryDate;
    try {
      [expiry] = await getAi().estimateExpiry([product], today());
    } catch {
      expiry = estimateExpiryFallback(product, today());
      setDateNote(de.manual.aiFallback);
    }
    setDate(expiry.date);
    setDateType(expiry.type);
    setDateSource('estimate');
    setEstimating(false);
  };

  const buildItem = () => {
    const product = { name: name.trim(), quantity, category, storageLocation: location };
    // No date: Frugio estimates it (marked «Schätzung»).
    const expiry: ExpiryDate =
      date && dateSource ? { date, type: dateType, source: dateSource } : estimateExpiryFallback(product, today());
    return { product, expiry };
  };

  const resetForm = () => {
    setName('');
    setCategory('other');
    setCategoryMode('open');
    setLocation('fridge');
    setLocationTouched(false);
    setQuantity(1);
    setDateType('bestBefore');
    setDateTypeTouched(false);
    setDate(null);
    setDateSource(null);
  };

  const submit = async (next: boolean) => {
    if (name.trim() === '') return setNameError(de.manual.nameMissing);
    const { product, expiry } = buildItem();

    if (draftItem) {
      draft.updateItem(draftItem.key, { product, expiry });
      router.back();
    } else if (savedProduct) {
      setSaving(true);
      try {
        await updateProduct(savedProduct.id, { ...product, expiry });
        router.back();
      } catch {
        setSaveError(de.common.errorGeneric);
        setSaving(false);
      }
    } else {
      draft.addItem(newReviewItem(product, expiry));
      if (next) {
        resetForm();
        setSavedNote(de.manual.savedNext(product.name));
      } else if (params.from === 'review') {
        router.back();
      } else {
        router.replace('/capture/review');
      }
    }
  };

  // removing is destructive: asked once more in a dialog
  const [confirmRemove, setConfirmRemove] = useState(false);
  const remove = () => {
    setConfirmRemove(false);
    if (!draftItem) return;
    draft.removeItem(draftItem.key);
    goBack('/capture/review');
  };

  const spoilsFast = de.critical.spoilsFast[category];
  const illustrationName = name.trim() || de.category[category];

  return (
    <Screen edges={['top']}>
      <Header title={editing ? de.manual.titleEdit : de.manual.titleNew} onBack />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {savedNote && <Notice text={savedNote} tone="basil" icon="check" />}

          <View style={[styles.card, styles.nameCard, nameError ? styles.cardError : null]}>
            {name.trim() || categoryMode !== 'open' ? (
              <ProductIllustration product={{ name: illustrationName, category }} size={44} highlightCritical />
            ) : (
              <View style={styles.emptyIllustration}>
                <Icon name="pen" size={20} color={colors.inkMuted} />
              </View>
            )}
            <View style={styles.flex}>
              <Text style={[typography.caption, styles.muted]}>{de.manual.name}</Text>
              <TextInput
                value={name}
                onChangeText={changeName}
                placeholder={de.manual.namePlaceholder}
                placeholderTextColor={colors.inkMuted}
                autoFocus={!editing}
                accessibilityLabel={de.manual.name}
                style={styles.nameInput}
              />
            </View>
            {name.length > 0 && (
              <Pressable
                onPress={() => changeName('')}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={de.manual.clearName}
              >
                <Icon name="x" size={20} color={colors.inkMuted} />
              </Pressable>
            )}
          </View>
          {nameError && <Text style={[typography.caption, styles.error, styles.hintPad]}>{nameError}</Text>}

          <View style={styles.card}>
            <FormRow
              label={de.manual.category}
              sub={categoryMode === 'suggested' ? de.manual.suggested : undefined}
              value={categoryMode === 'open' ? de.manual.choose : de.category[category]}
              highlight={categoryMode === 'open'}
              onPress={() => setSheet('category')}
            />
            <FormRow
              label={de.manual.storageLocation}
              value={de.storageLocation[location]}
              onPress={() => setSheet('location')}
            />
            <FormRow label={de.manual.quantity} last>
              <View style={styles.stepper}>
                <RoundButton icon="minus" label={de.manual.less} onPress={() => setQuantity(Math.max(1, quantity - 1))} />
                <Text style={[typography.bodyStrong, styles.ink]}>{quantity}</Text>
                <RoundButton icon="plus" label={de.manual.more} onPress={() => setQuantity(quantity + 1)} />
              </View>
            </FormRow>
          </View>

          <Text style={[typography.label, styles.muted, styles.groupLabel]}>{de.manual.shelfLife}</Text>
          <View style={styles.card}>
            <FormRow
              label={de.dateTypeStart[dateType]}
              value={date ? de.format.fieldDate(date) : de.manual.datePlaceholder}
              highlight={!date}
              badge={dateSource === 'estimate' ? de.common.estimate : undefined}
              onPress={() => setPickerOpen(true)}
              last
            />
          </View>

          {spoilsFast && isCritical({ category }) && (
            <View style={[styles.hintRow, styles.hintPad]}>
              <Icon name="alert" size={16} color={colors.amber} />
              <Text style={[typography.caption, styles.amber, styles.flex]}>{spoilsFast}</Text>
            </View>
          )}
          <Text style={[typography.caption, styles.muted, styles.hintPad]}>
            {estimating ? de.manual.estimating : (dateNote ? `${dateNote} ` : date ? '' : `${de.manual.dateHint} `)}
            {!estimating && (
              <Text
                onPress={estimateWithAi}
                accessibilityRole="button"
                style={[typography.label, styles.basil, styles.small]}
              >
                {de.manual.estimateWithAiNow}
              </Text>
            )}
          </Text>

          {saveError && <Notice text={saveError} tone="tomato" />}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space[4]) }]}>
          {draftItem ? (
            <>
              <Button label={de.manual.apply} onPress={() => submit(false)} />
              <Button label={de.manual.remove} variant="danger" small onPress={() => setConfirmRemove(true)} />
            </>
          ) : savedProduct ? (
            <Button label={de.manual.save} onPress={() => submit(false)} loading={saving} />
          ) : (
            <>
              <Button label={de.manual.save} onPress={() => submit(false)} />
              <Button label={de.manual.saveAndNext} variant="link" small onPress={() => submit(true)} />
            </>
          )}
        </View>
      </KeyboardAvoidingView>

      <DateInputSheet
        visible={pickerOpen}
        title={name.trim() || undefined}
        value={{ date, type: dateType }}
        product={{ name: illustrationName, category }}
        onApply={(entered) => {
          pickDate(entered.date);
          setDateType(entered.type);
          setDateTypeTouched(true);
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
      />
      <ConfirmDialog
        visible={confirmRemove}
        title={de.manual.removeTitle}
        message={draftItem ? de.manual.removeMessage(draftItem.product.name) : undefined}
        confirmLabel={de.manual.removeConfirm}
        onConfirm={remove}
        onCancel={() => setConfirmRemove(false)}
      />
      <OptionSheet
        visible={sheet === 'category'}
        title={de.manual.category}
        options={CATEGORIES.map((c) => ({ value: c, label: de.category[c] }))}
        value={categoryMode === 'open' ? null : category}
        note={de.manual.categoryNote}
        onSelect={(value) => applyCategory(value, 'chosen')}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        visible={sheet === 'location'}
        title={de.manual.storageLocation}
        options={LOCATIONS.map((l) => ({ value: l, label: de.storageLocation[l] }))}
        value={location}
        onSelect={(value) => {
          setLocation(value);
          setLocationTouched(true);
        }}
        onClose={() => setSheet(null)}
      />
    </Screen>
  );
}

/** One line of the form list: label (and small note) left, value or control right. */
function FormRow({
  label,
  sub,
  value,
  highlight = false,
  badge,
  onPress,
  last = false,
  children,
}: {
  label: string;
  sub?: string;
  value?: string;
  /** Value in basil: nothing chosen yet, tap to choose. */
  highlight?: boolean;
  badge?: string;
  onPress?: () => void;
  last?: boolean;
  children?: ReactNode;
}) {
  const content = (
    <>
      <View style={styles.flex}>
        <Text style={[typography.body, styles.ink]}>{label}</Text>
        {sub ? <Text style={[typography.caption, styles.muted]}>{sub}</Text> : null}
      </View>
      {badge ? <Badge label={badge} /> : null}
      {value !== undefined && (
        <Text style={[typography.bodyStrong, highlight ? styles.basil : styles.ink]}>{value}</Text>
      )}
      {children}
      {onPress && <Icon name="chev" size={18} color={colors.inkMuted} />}
    </>
  );
  const style = [styles.row, !last && styles.rowDivider];
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${label}: ${value ?? ''}`} style={style}>
      {content}
    </Pressable>
  ) : (
    <View style={style}>{content}</View>
  );
}

function RoundButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.round} hitSlop={6}>
      <Icon name={icon} size={18} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  ink: { color: colors.ink },
  muted: { color: colors.inkMuted },
  basil: { color: colors.basil },
  amber: { color: colors.amber },
  error: { color: colors.tomato },
  small: { fontSize: 12, lineHeight: 16 },
  content: { paddingHorizontal: 20, paddingTop: space[2], gap: 12, paddingBottom: space[6] },
  card: {
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  cardError: { borderColor: colors.tomato },
  emptyIllustration: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nameCard: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 },
  nameInput: { ...typography.bodyStrong, fontSize: 18, color: colors.ink, padding: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2], paddingLeft: space[4], paddingRight: 14, minHeight: 54, paddingVertical: 10 },
  rowDivider: { borderBottomWidth: 1, borderBottomColor: colors.border },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  round: {
    width: 32,
    height: 32,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupLabel: { marginTop: space[1], marginBottom: -4, marginLeft: space[1] },
  hintRow: { flexDirection: 'row', gap: 6, alignItems: 'flex-start' },
  hintPad: { paddingHorizontal: space[1] },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: space[1],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
});
