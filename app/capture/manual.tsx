// Manual capture (Nr. 3), Figma «06 · Manuell erfassen».
// Also used to edit an item in the review screen (?key=…) and a saved product (?productId=…).
// ?from=review: opened from «Fehlenden Artikel hinzufügen», goes back to the review screen.

import { Image } from 'expo-image';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CATEGORY_ICONS, ICONS } from '@/components/assets';
import { DatePickerSheet } from '@/components/DatePickerSheet';
import { Icon } from '@/components/Icon';
import { Badge, Button, Chip, ChipRow, Field, Header, Notice, Screen, Segmented } from '@/components/ui';
import {
  addDays,
  CATEGORIES,
  defaultStorageLocation,
  estimateExpiryFallback,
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
const QUICK_DATES = [
  { days: 1, label: de.manual.quickTomorrow },
  { days: 3, label: de.manual.quick3Days },
  { days: 7, label: de.manual.quickWeek },
] as const;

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

  // A date read by the label scanner replaces whatever is in the form (Nr. 12).
  useFocusEffect(
    useCallback(() => {
      if (!draft.formLabel) return;
      setDate(draft.formLabel.date);
      setDateType(draft.formLabel.type);
      setDateTypeTouched(true);
      setDateSource('label');
      draft.setFormLabel(null);
    }, [draft]),
  );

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

  const scanLabel = () => router.push({ pathname: '/capture/label', params: { target: 'form' } });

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

  const remove = () => {
    if (!draftItem) return;
    draft.removeItem(draftItem.key);
    router.back();
  };

  const spoilsFast = de.critical.spoilsFast[category];

  return (
    <Screen edges={['top']}>
      <Header title={editing ? de.manual.titleEdit : de.manual.titleNew} onBack />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {savedNote && <Notice text={savedNote} tone="basil" icon="check" />}
          <Field label={de.manual.name} error={nameError}>
            <View style={styles.input}>
              <TextInput
                value={name}
                onChangeText={changeName}
                placeholder={de.manual.namePlaceholder}
                placeholderTextColor={colors.inkMuted}
                autoFocus={!editing}
                style={[typography.body, styles.inputText]}
              />
              {name.length > 0 && (
                <Pressable
                  onPress={() => changeName('')}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel={de.manual.clearName}
                >
                  <Icon name="x" size={20} />
                </Pressable>
              )}
            </View>
          </Field>

          <Field label={de.manual.category}>
            {categoryMode === 'open' ? (
              <ChipRow>
                {CATEGORIES.map((c) => (
                  <Chip
                    key={c}
                    label={de.category[c]}
                    selected={c === category}
                    onPress={() => applyCategory(c, 'chosen')}
                  />
                ))}
              </ChipRow>
            ) : (
              <View style={styles.categoryRow}>
                <Pressable
                  onPress={() => setCategoryMode('open')}
                  accessibilityRole="button"
                  accessibilityHint={de.manual.changeCategory}
                  style={styles.categoryChip}
                >
                  <Image source={CATEGORY_ICONS[category]} style={styles.chipIcon} tintColor={colors.onBasil} />
                  <Text style={[typography.label, { color: colors.onBasil }]}>{de.category[category]}</Text>
                </Pressable>
                {categoryMode === 'suggested' && (
                  <Text style={[typography.caption, styles.muted]}>{de.manual.suggested}</Text>
                )}
              </View>
            )}
          </Field>

          <Field label={de.manual.storageLocation}>
            <Segmented
              options={LOCATIONS.map((value) => ({ value, label: de.storageLocation[value] }))}
              value={location}
              onChange={(value) => {
                setLocation(value);
                setLocationTouched(true);
              }}
            />
          </Field>

          <View style={styles.quantityRow}>
            <Text style={[typography.label, styles.flex, { color: colors.ink }]}>{de.manual.quantity}</Text>
            <View style={styles.stepper}>
              <RoundButton icon={ICONS.minus} label="−" onPress={() => setQuantity(Math.max(1, quantity - 1))} />
              <Text style={[typography.bodyStrong, { color: colors.ink }]}>{quantity}</Text>
              <RoundButton icon={ICONS.plus} label="+" onPress={() => setQuantity(quantity + 1)} />
            </View>
          </View>

          <Field label={de.manual.dateType}>
            <Segmented
              options={[
                { value: 'useBy' as const, label: de.dateTypeStart.useBy },
                { value: 'bestBefore' as const, label: de.dateTypeStart.bestBefore },
              ]}
              value={dateType}
              onChange={(value) => {
                setDateType(value);
                setDateTypeTouched(true);
              }}
            />
          </Field>

          <Field label={de.manual.date} hint={dateNote ?? (date ? undefined : de.manual.dateHint)}>
            <Pressable onPress={() => setPickerOpen(true)} accessibilityRole="button" style={styles.input}>
              <Image source={ICONS.calendar} style={styles.fieldIcon} tintColor={colors.ink} />
              <Text style={[typography.body, styles.inputText, { color: date ? colors.ink : colors.inkMuted }]}>
                {date ? de.format.fieldDate(date) : de.manual.datePlaceholder}
              </Text>
              {dateSource === 'estimate' && <Badge label={de.common.estimate} />}
              {dateSource === 'label' && <Badge label={de.manual.dateFromLabel} tone="basil" />}
            </Pressable>
            <View style={styles.quickRow}>
              {QUICK_DATES.map((q) => {
                const value = addDays(today(), q.days);
                return <Chip key={q.days} label={q.label} selected={date === value} onPress={() => pickDate(value)} />;
              })}
            </View>
          </Field>

          <View style={styles.dateActions}>
            <Button
              label={de.actions.scanDate}
              icon="scan"
              variant="secondary"
              small
              style={styles.flex}
              onPress={scanLabel}
            />
            <Button
              label={de.manual.estimateWithAi}
              icon="leaf"
              variant="soft"
              small
              style={styles.flex}
              loading={estimating}
              onPress={estimateWithAi}
            />
          </View>

          {spoilsFast && <Notice text={spoilsFast} />}
          {saveError && <Notice text={saveError} tone="tomato" />}
        </ScrollView>

        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, space[4]) }]}>
          {draftItem ? (
            <>
              <Button label={de.manual.apply} onPress={() => submit(false)} />
              <Button label={de.manual.remove} variant="danger" small onPress={remove} />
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

      <DatePickerSheet
        visible={pickerOpen}
        value={date}
        onSelect={(value) => pickDate(value)}
        onClose={() => setPickerOpen(false)}
      />
    </Screen>
  );
}

function RoundButton({ icon, label, onPress }: { icon: number; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.round} hitSlop={6}>
      <Image source={icon} style={styles.fieldIcon} tintColor={colors.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  muted: { color: colors.inkMuted },
  content: { paddingHorizontal: 20, paddingTop: space[1], gap: space[4], paddingBottom: space[6] },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    // Figma «Input»: border in ink-muted, not border colour.
    borderColor: colors.inkMuted,
    borderRadius: radius.sm,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  inputText: { flex: 1, color: colors.ink, padding: 0 },
  fieldIcon: { width: 20, height: 20 },
  categoryRow: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[2],
    backgroundColor: colors.basil,
    borderRadius: radius.pill,
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  },
  chipIcon: { width: 16, height: 16 },
  quantityRow: { flexDirection: 'row', alignItems: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  round: {
    width: 36,
    height: 36,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickRow: { flexDirection: 'row', gap: space[2], flexWrap: 'wrap' },
  dateActions: { flexDirection: 'row', gap: space[2] },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    gap: space[1],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
});
