// Manual capture (Nr. 3). Also used to edit an item in the review screen (?key=…)
// and a saved product (?productId=…).

import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';

import { Button, Chip, ChipRow, Field, Header, Input, Notice, Screen, Segmented, Stepper } from '@/components/ui';
import {
  addDays,
  CATEGORIES,
  defaultStorageLocation,
  estimateExpiryFallback,
  formatSwissDate,
  isCritical,
  parseSwissDate,
  today,
  type Category,
  type DateType,
  type ExpiryDate,
  type StorageLocation,
} from '@/domain';
import { newReviewItem } from '@/services/capture';
import { useApp } from '@/state/AppProvider';
import { useReviewDraft } from '@/state/ReviewDraft';
import { de } from '@/strings/de';
import { colors, space } from '@/theme';

const LOCATIONS: StorageLocation[] = ['fridge', 'freezer', 'pantry'];
const QUICK_DATES = [
  { days: 1, label: de.manual.quickTomorrow },
  { days: 3, label: de.manual.quick3Days },
  { days: 7, label: de.manual.quickWeek },
] as const;

export default function ManualScreen() {
  const params = useLocalSearchParams<{ key?: string; productId?: string; from?: string }>();
  const { products, updateProduct } = useApp();
  const draft = useReviewDraft();

  const draftItem = params.key ? draft.draft?.items.find((i) => i.key === params.key) : undefined;
  const savedProduct = params.productId ? products.find((p) => p.id === params.productId) : undefined;
  const initial = draftItem
    ? { ...draftItem.product, expiry: draftItem.expiry }
    : savedProduct
      ? { ...savedProduct }
      : null;

  const [name, setName] = useState(initial?.name ?? '');
  const [category, setCategory] = useState<Category>(initial?.category ?? 'other');
  const [location, setLocation] = useState<StorageLocation>(initial?.storageLocation ?? 'fridge');
  const [locationTouched, setLocationTouched] = useState(initial !== null);
  const [quantity, setQuantity] = useState(initial?.quantity ?? 1);
  const [dateType, setDateType] = useState<DateType>(initial?.expiry.type ?? 'bestBefore');
  const [dateText, setDateText] = useState(initial ? formatSwissDate(initial.expiry.date) : '');
  const [dateTouched, setDateTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const editing = initial !== null;

  const chooseCategory = (value: Category) => {
    setCategory(value);
    if (!locationTouched) setLocation(defaultStorageLocation(value));
    if (!editing && !dateTouched) setDateType(isCritical({ category: value }) ? 'useBy' : 'bestBefore');
  };

  const resolveExpiry = (): ExpiryDate | null => {
    if (initial && !dateTouched && dateType === initial.expiry.type) return initial.expiry;
    if (dateText.trim() === '') return estimateExpiryFallback({ category, storageLocation: location }, today());
    const parsed = parseSwissDate(dateText);
    return parsed ? { date: parsed, type: dateType, source: 'manual' } : null;
  };

  const submit = async () => {
    if (name.trim() === '') return setError(de.manual.nameMissing);
    const expiry = resolveExpiry();
    if (!expiry) return setError(de.manual.dateInvalid);
    const product = { name: name.trim(), quantity, category, storageLocation: location };

    if (draftItem) {
      draft.updateItem(draftItem.key, { product, expiry });
      router.back();
    } else if (savedProduct) {
      setSaving(true);
      try {
        await updateProduct(savedProduct.id, { ...product, expiry });
        router.back();
      } catch {
        setError(de.common.errorGeneric);
        setSaving(false);
      }
    } else {
      draft.addItem(newReviewItem(product, expiry));
      if (params.from === 'review') router.back();
      else router.replace('/capture/review');
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <Header title={editing ? de.manual.titleEdit : de.manual.titleNew} onBack />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Field label={de.manual.name}>
            <Input value={name} onChangeText={setName} placeholder={de.manual.namePlaceholder} autoFocus={!editing} />
          </Field>

          <Field label={de.manual.category}>
            <ChipRow>
              {CATEGORIES.map((c) => (
                <Chip key={c} label={de.category[c]} selected={c === category} onPress={() => chooseCategory(c)} />
              ))}
            </ChipRow>
          </Field>
          {isCritical({ category }) && <Notice text={de.critical.manualHint(de.category[category])} />}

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
            <Field label={de.manual.quantity}>
              <View />
            </Field>
            <Stepper value={quantity} onChange={setQuantity} />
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
                setDateTouched(true);
              }}
            />
          </Field>

          <Field label={de.manual.date} hint={de.manual.dateHint}>
            <Input
              value={dateText}
              onChangeText={(text) => {
                setDateText(text);
                setDateTouched(true);
              }}
              placeholder={de.manual.datePlaceholder}
              keyboardType="numbers-and-punctuation"
            />
            <View style={styles.quickRow}>
              {QUICK_DATES.map((q) => (
                <Chip
                  key={q.days}
                  label={q.label}
                  selected={dateText === formatSwissDate(addDays(today(), q.days))}
                  onPress={() => {
                    setDateText(formatSwissDate(addDays(today(), q.days)));
                    setDateTouched(true);
                  }}
                />
              ))}
            </View>
          </Field>

          {error && <Notice text={error} tone="tomato" icon="alert-circle" />}
        </ScrollView>
        <View style={styles.footer}>
          <Button
            label={editing ? de.manual.apply : params.from === 'review' ? de.manual.apply : de.manual.addToReview}
            onPress={submit}
            loading={saving}
          />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { padding: space[4], gap: space[4] + 4, paddingBottom: space[6] * 2 },
  quantityRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  quickRow: { flexDirection: 'row', gap: space[2], flexWrap: 'wrap' },
  footer: {
    padding: space[4],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surfaceRaised,
  },
});
