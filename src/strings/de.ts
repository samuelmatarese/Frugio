// All visible UI texts (German, Swiss spelling: "ss" instead of "ß").
import type { Category, DateType, Retailer, StorageLocation } from '@/domain/types';

const WEEKDAYS_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const WEEKDAYS_LONG = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const MONTHS_SHORT = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'];
const MONTHS_LONG = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
];

const parts = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d, wd: new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay() };
};

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const de = {
  appName: 'Frugio',
  tagline: 'Verbrauchen, bevor es verdirbt',

  common: {
    cancel: 'Abbrechen',
    save: 'Speichern',
    retry: 'Nochmals versuchen',
    back: 'Zurück',
    close: 'Schliessen',
    delete: 'Löschen',
    edit: 'Bearbeiten',
    loading: 'Wird geladen …',
    estimate: 'Schätzung',
    items: (n: number) => `${n} ${plural(n, 'Artikel', 'Artikel')}`,
    quantity: (n: number) => `${n} Stk.`,
    errorGeneric: 'Etwas hat nicht geklappt. Bitte nochmals versuchen.',
  },

  tabs: {
    home: 'Home',
    inventory: 'Kühlschrank',
    capture: 'Erfassen',
    recipes: 'Rezepte',
    voice: 'Sprechen',
  },

  auth: {
    email: 'E-Mail',
    password: 'Passwort',
    name: 'Vorname',
    signIn: 'Anmelden',
    signUp: 'Registrieren',
    noAccount: 'Noch kein Konto?',
    hasAccount: 'Schon ein Konto?',
    demoHint: (email: string, password: string) => `Demo-Konto: ${email} / ${password}`,
    errors: {
      invalidCredentials: 'E-Mail oder Passwort ist falsch.',
      emailTaken: 'Mit dieser E-Mail gibt es schon ein Konto.',
      invalidEmail: 'Bitte eine gültige E-Mail eingeben.',
      weakPassword: 'Das Passwort braucht mindestens 6 Zeichen.',
      unavailable: 'Anmelden ist gerade nicht möglich. Bitte später nochmals versuchen.',
    },
  },

  home: {
    title: 'Home',
    greeting: (hour: number, name: string) =>
      `${hour < 11 ? 'Guten Morgen' : hour < 17 ? 'Guten Tag' : 'Guten Abend'}, ${name}`,
    dueSoon: 'Bald verbrauchen',
    empty: 'Nichts läuft in den nächsten 3 Tagen ab. Gut gemacht!',
    emptyInventory: 'Noch nichts erfasst. Tippe unten auf «Erfassen», um deinen Einkauf zu fotografieren.',
    recipeIdea: 'Rezeptidee',
    recipeIdeaHint: 'Rezepte für das, was bald abläuft',
    openMenu: 'Menü öffnen',
  },

  actions: {
    eaten: 'Gegessen',
    discarded: 'Weggeworfen',
    whatHappened: 'Was ist damit passiert?',
    scanDate: 'Datum scannen',
    changeDate: 'Ändern',
    markedEaten: (name: string) => `${name} als gegessen ausgetragen`,
    markedDiscarded: (name: string) => `${name} als weggeworfen ausgetragen`,
    undo: 'Rückgängig',
  },

  badge: {
    today: 'Heute',
    tomorrow: 'Morgen',
    inDays: (n: number) => `In ${n} Tagen`,
    expired: 'Abgelaufen',
    check: 'Bald prüfen',
  },

  critical: {
    checkPackage: 'Bitte das Datum auf der Packung prüfen.',
    manualHint: (category: string) => `${category}: heikles Lebensmittel. Prüfe das Datum auf der Packung.`,
    a11y: 'Heikles Lebensmittel',
  },

  inventory: {
    title: (location: StorageLocation) =>
      ({ fridge: 'Mein Kühlschrank', freezer: 'Mein Tiefkühler', pantry: 'Mein Vorrat' })[location],
    all: 'Alle Artikel',
    hint: 'Tippe auf ein Fach, um seine Artikel zu sehen.',
    empty: 'Hier ist noch nichts.',
    search: 'Alle Artikel durchsuchen',
    noResults: 'Kein Artikel gefunden.',
    compartmentA11y: (category: string, count: number) => `${category}, ${count} Artikel`,
    /** Status pill of a compartment: «1 heute», «2 in 2 Tagen», «1 bald». */
    alert: (count: number, kind: 'expired' | 'today' | 'soon' | 'check', days = 0) =>
      `${count} ${
        kind === 'expired'
          ? 'abgelaufen'
          : kind === 'today'
            ? 'heute'
            : kind === 'soon'
              ? days === 1
                ? 'morgen'
                : `in ${days} Tagen`
              : 'bald'
      }`,
    listSubtitle: (location: string, count: number) => `${location} · ${count} Artikel, nach Datum`,
  },

  product: {
    category: 'Kategorie',
    storageLocation: 'Lagerort',
    quantity: 'Menge',
    expiry: 'Datum',
    source: {
      estimate: 'Geschätzt. Scanne das Datum auf der Packung, wenn du sicher sein willst.',
      label: 'Vom Etikett gelesen.',
      manual: 'Von Hand eingegeben.',
    },
  },

  manual: {
    titleNew: 'Manuell erfassen',
    titleEdit: 'Artikel bearbeiten',
    name: 'Produkt',
    namePlaceholder: 'z. B. Vollmilch 1 l',
    category: 'Kategorie',
    storageLocation: 'Lagerort',
    quantity: 'Menge',
    dateType: 'Art des Datums',
    date: 'Datum',
    datePlaceholder: 'TT.MM.JJJJ',
    dateHint: 'Leer lassen, dann schätzt Frugio das Datum.',
    dateInvalid: 'Bitte ein Datum wie 16.10.2026 eingeben.',
    quickTomorrow: 'Morgen',
    quick3Days: '+3 Tage',
    quickWeek: '+1 Woche',
    nameMissing: 'Bitte einen Produktnamen eingeben.',
    addToReview: 'Zur Prüfübersicht',
    apply: 'Übernehmen',
  },

  review: {
    title: 'Prüfen',
    subtitle: {
      receipt: 'Kassenzettel',
      groceries: 'Foto vom Einkauf',
      voice: 'Per Sprache',
      manual: 'Manuell',
    },
    sectionCritical: (n: number) => `Datum prüfen · ${n} Artikel`,
    sectionCriticalHint: 'Bei heiklen Lebensmitteln ist eine Schätzung zu unsicher. Scanne das Datum auf der Packung.',
    sectionEstimated: (n: number) => `Datum geschätzt · ${n} Artikel`,
    sectionEstimatedHint: 'Passt meistens. Scanne nur, wenn du sicher sein willst.',
    sectionConfirmed: (n: number) => `Datum angegeben · ${n} Artikel`,
    save: (n: number) => `${n} Artikel hinzufügen`,
    addMissing: 'Fehlenden Artikel hinzufügen',
    empty: 'Keine Artikel. Füge einen hinzu oder gehe zurück.',
    discardTitle: 'Einkauf verwerfen?',
    discardMessage: 'Die erkannten Artikel werden nicht gespeichert.',
    discard: 'Verwerfen',
    removeItem: (name: string) => `${name} entfernen`,
    recognized: (n: number) => `${n} Lebensmittel erkannt.`,
    noneRecognized: 'Keine Lebensmittel erkannt. Füge sie von Hand hinzu.',
    duration: (seconds: string) => `Dauer bis Prüfübersicht: ${seconds} s (nur Entwicklung)`,
    saved: (n: number) => `${n} ${plural(n, 'Artikel', 'Artikel')} gespeichert`,
  },

  photo: {
    hint: 'Fotografiere den Kassenzettel oder deinen Einkauf',
    gallery: 'Galerie',
    manual: 'Manuell',
    shutter: 'Foto aufnehmen',
    recognizing: 'Wird erkannt …',
    permissionTitle: 'Kamera erlauben',
    permissionText: 'Frugio braucht die Kamera, um deinen Kassenzettel zu lesen. Das Foto wird nach der Auswertung gelöscht.',
    permissionButton: 'Kamera erlauben',
    wrongFormat: 'Nur Fotos im Format JPEG oder PNG.',
  },

  label: {
    title: 'Datum scannen',
    hint: 'Gedrucktes Datum in den Rahmen halten',
    reading: 'Datum wird gelesen …',
    result: (dateType: string, date: string) => `Gelesen: ${dateType} ${date}`,
    apply: 'Übernehmen',
    again: 'Nochmals',
    notFound: 'Kein Datum gefunden. Bitte nochmals scannen oder von Hand eingeben.',
    implausible: 'Das gelesene Datum ist unplausibel. Bitte von Hand eingeben.',
    enterManually: 'Von Hand eingeben',
  },

  voice: {
    title: 'Sprechen',
    hint: 'Sag zum Beispiel: «Ich ha Milch, zwöi Öpfel und Hackfleisch kauft»',
    start: 'Tippen und sprechen',
    stop: 'Hört zu … tippen zum Beenden',
    transcribing: 'Wird verstanden …',
    transcript: 'Verstanden',
    typeInstead: 'Oder eintippen',
    textPlaceholder: 'Was hast du eingekauft?',
    evaluate: 'Auswerten',
    permissionDenied: 'Ohne Mikrofon geht es nicht. Du kannst den Einkauf auch eintippen.',
    notUnderstood: 'Nichts verstanden. Bitte nochmals sprechen oder eintippen.',
    localeMissing: 'Schweizerdeutsch (de-CH) ist auf diesem Handy nicht verfügbar, es wird Hochdeutsch verwendet.',
    unavailable: 'Spracherkennung ist auf diesem Handy nicht verfügbar. Bitte eintippen.',
  },

  recipes: {
    title: 'Rezepte',
    subtitle: 'Für Artikel, die in den nächsten 3 Tagen ablaufen',
    minutes: (n: number) => `${n} Min.`,
    uses: (names: string) => `Nutzt: ${names}`,
    empty: 'Nichts läuft in den nächsten 3 Tagen ab. Dann gibt es auch keine Rezeptvorschläge.',
    noneFound: 'Keine passenden Rezepte gefunden.',
    refresh: 'Neue Vorschläge',
    inKitchen: 'In deiner Küche',
    youNeed: 'Du brauchst',
    nothingElse: 'Nichts weiter.',
    steps: 'Zubereitung',
    expiresSoon: 'läuft bald ab',
    notFound: 'Dieses Rezept gibt es nicht mehr. Bitte neue Vorschläge laden.',
  },

  ai: {
    unavailableTitle: 'KI nicht erreichbar',
    unavailableText: 'Die KI antwortet gerade nicht. Du kannst es nochmals versuchen oder manuell erfassen.',
    invalidText: 'Die KI hat keine brauchbare Antwort geliefert. Du kannst es nochmals versuchen oder manuell erfassen.',
    notConfiguredText: 'Die KI ist noch nicht eingerichtet. Bitte manuell erfassen.',
    manualCapture: 'Manuell erfassen',
  },

  aiStatus: {
    checking: 'KI wird geprüft …',
    connected: 'KI verbunden',
    mock: 'KI-Mock aktiv (keine echte KI)',
    unavailable: 'KI nicht erreichbar',
    model: (name: string) => `Modell: ${name}`,
    retry: 'Nochmals prüfen',
    notConfigured: 'Supabase ist nicht konfiguriert (.env fehlt).',
  },

  menu: {
    title: 'Menü',
    reminder: 'Tägliche Erinnerung',
    reminderTime: 'Erinnerungszeit',
    reminderTimeHint: 'Format HH:MM, z. B. 18:00',
    reminderTimeInvalid: 'Bitte eine Zeit wie 18:00 eingeben.',
    reminderSaved: 'Erinnerungszeit gespeichert',
    signOut: 'Abmelden',
    testing: 'Für Tests',
    backend: (kind: string) => `Backend: ${kind === 'mock' ? 'Mock (Daten nur auf diesem Handy)' : 'Supabase'}`,
    simulateAiOffline: 'KI offline simulieren',
    speechVariant: 'Spracherkennung',
    speechDevice: 'Handy (de-CH)',
    speechApertus: 'Apertus (Audio)',
  },

  notifications: {
    permissionTitle: 'Erinnerungen erlauben?',
    permissionText:
      'Frugio erinnert dich einmal am Tag an Lebensmittel, die bald ablaufen. Dafür braucht es Benachrichtigungen.',
    allow: 'Erlauben',
    later: 'Später',
    denied: 'Benachrichtigungen sind ausgeschaltet. Du kannst sie in den Einstellungen des Handys erlauben.',
    title: 'Bald verbrauchen',
    item: (name: string, daysLeft: number, checkDate: boolean) =>
      `${name} (${daysLeft === 0 ? 'heute' : daysLeft === 1 ? 'morgen' : `in ${daysLeft} Tagen`}${checkDate ? ', Datum prüfen' : ''})`,
    channelName: 'Tägliche Erinnerung',
  },

  category: {
    meat: 'Fleisch & Geflügel',
    fish: 'Fisch & Meeresfrüchte',
    dairy: 'Milchprodukte & Eier',
    readyMeals: 'Reste & Fertiggerichte',
    vegetables: 'Gemüse',
    fruit: 'Früchte',
    sauces: 'Saucen',
    drinks: 'Getränke',
    other: 'Sonstiges',
  } satisfies Record<Category, string>,
  storageLocation: {
    fridge: 'Kühlschrank',
    freezer: 'Tiefkühler',
    pantry: 'Vorrat',
  } satisfies Record<StorageLocation, string>,
  /** null = do not show a name («anderer Händler»). */
  retailer: { coop: 'Coop', migros: 'Migros', denner: 'Denner', other: null } as Record<Retailer, string | null>,
  dateType: {
    useBy: 'zu verbrauchen bis',
    bestBefore: 'mindestens haltbar bis',
  } satisfies Record<DateType, string>,
  /** Capitalised for the start of a line. */
  dateTypeStart: {
    useBy: 'Zu verbrauchen bis',
    bestBefore: 'Mindestens haltbar bis',
  } satisfies Record<DateType, string>,

  format: {
    /** "Do, 15. Okt." */
    shortDate: (iso: string) => {
      const { m, d, wd } = parts(iso);
      return `${WEEKDAYS_SHORT[wd]}, ${d}. ${MONTHS_SHORT[m - 1]}`;
    },
    /** "Donnerstag, 15. Oktober 2026" */
    longDate: (iso: string) => {
      const { y, m, d, wd } = parts(iso);
      return `${WEEKDAYS_LONG[wd]}, ${d}. ${MONTHS_LONG[m - 1]} ${y}`;
    },
    /** "heute", "morgen", "gestern" or the short date. */
    relativeDate: (iso: string, daysLeft: number) =>
      daysLeft === 0 ? 'heute' : daysLeft === 1 ? 'morgen' : daysLeft === -1 ? 'gestern' : de.format.shortDate(iso),
  },
} as const;
