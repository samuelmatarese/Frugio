// The purchase being reviewed (status 'inReview', Nr. 10). All capture methods fill it,
// the review screen (app/capture/review.tsx) edits and saves it.
// Kept in memory only: until it is saved, nothing reaches the backend.

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import { createId } from '@/data/storage';
import { applyExpiry, today, type DateType, type ExpiryDate, type Purchase, type ReviewItem } from '@/domain';

export interface ReviewDraft {
  purchase: Purchase;
  imageType?: 'receipt' | 'groceries';
  /** Non-food lines the AI left out (shown in the review header). */
  ignoredItems?: string[];
  items: ReviewItem[];
  /** Dev only: time from shutter to review screen (Nr. 16). */
  durationMs?: number;
}

interface DraftState {
  draft: ReviewDraft | null;
  start(input: Omit<ReviewDraft, 'purchase'> & Pick<Purchase, 'captureMethod' | 'retailer'>): void;
  addItem(item: ReviewItem): void;
  updateItem(key: string, update: Partial<Omit<ReviewItem, 'key' | 'expiry'>> & { expiry?: ExpiryDate }): void;
  removeItem(key: string): void;
  clear(): void;
  /** Date read by the label scanner for the manual form (Figma «06»: «Datum scannen»). */
  formLabel: { date: string; type: DateType } | null;
  setFormLabel(label: { date: string; type: DateType } | null): void;
}

const DraftContext = createContext<DraftState | null>(null);

export function ReviewDraftProvider({ children }: { children: ReactNode }) {
  const [draft, setDraft] = useState<ReviewDraft | null>(null);
  const [formLabel, setFormLabel] = useState<{ date: string; type: DateType } | null>(null);

  const value = useMemo<DraftState>(
    () => ({
      draft,
      formLabel,
      setFormLabel,
      start({ captureMethod, retailer, imageType, ignoredItems, items, durationMs }) {
        setDraft({
          purchase: {
            id: createId(),
            userId: '',
            date: today(),
            captureMethod,
            status: 'inReview',
            ...(retailer ? { retailer } : {}),
          },
          imageType,
          ignoredItems,
          items,
          durationMs,
        });
      },
      addItem(item) {
        setDraft((d) =>
          d
            ? { ...d, items: [...d.items, item] }
            : {
                purchase: { id: createId(), userId: '', date: today(), captureMethod: 'manual', status: 'inReview' },
                items: [item],
              },
        );
      },
      updateItem(key, update) {
        setDraft((d) =>
          d
            ? {
                ...d,
                items: d.items.map((item) =>
                  item.key === key
                    ? {
                        ...item,
                        ...(update.product ? { product: update.product } : {}),
                        // An estimate never overwrites a date from the label or entered by hand.
                        expiry: update.expiry ? applyExpiry(item.expiry, update.expiry) : item.expiry,
                      }
                    : item,
                ),
              }
            : d,
        );
      },
      removeItem(key) {
        setDraft((d) => (d ? { ...d, items: d.items.filter((item) => item.key !== key) } : d));
      },
      clear() {
        setDraft(null);
      },
    }),
    [draft, formLabel],
  );

  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>;
}

export function useReviewDraft(): DraftState {
  const context = useContext(DraftContext);
  if (!context) throw new Error('useReviewDraft must be used inside ReviewDraftProvider');
  return context;
}
