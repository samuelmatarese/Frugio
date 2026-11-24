// All visible UI texts (German, Swiss spelling: "ss" instead of "ß").
import type { Category, DateType, StorageLocation } from '@/domain/types';

export const de = {
  appName: 'Frugio',
  tabs: {
    home: 'Home',
  },
  home: {
    title: 'Bald verbrauchen',
  },
  aiStatus: {
    checking: 'KI wird geprüft …',
    connected: 'KI verbunden',
    unavailable: 'KI nicht erreichbar',
    model: (name: string) => `Modell: ${name}`,
    retry: 'Nochmals prüfen',
    notConfigured: 'Supabase ist nicht konfiguriert (.env fehlt).',
  },
  category: {
    meat: 'Fleisch',
    fish: 'Fisch',
    dairy: 'Milchprodukte',
    readyMeals: 'Fertiggerichte',
    vegetables: 'Gemüse',
    fruit: 'Früchte',
    other: 'Anderes',
  } satisfies Record<Category, string>,
  storageLocation: {
    fridge: 'Kühlschrank',
    freezer: 'Tiefkühler',
    pantry: 'Vorrat',
  } satisfies Record<StorageLocation, string>,
  dateType: {
    useBy: 'zu verbrauchen bis',
    bestBefore: 'mindestens haltbar bis',
  } satisfies Record<DateType, string>,
} as const;
