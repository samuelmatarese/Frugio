// All visible UI texts (German, Swiss spelling: "ss" instead of "ß").
import type { FoodKind } from '@/domain/horseGame';
import type { Category, DateType, DiscardReason, Retailer, StorageLocation } from '@/domain/types';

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

/** «A», «A und B», «A, B und C» */
const joinAnd = (list: readonly string[]) =>
  list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} und ${list[list.length - 1]}`;

export const de = {
  appName: 'Frugio',
  tagline: 'Verbrauchen, bevor es verdirbt.',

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
    errorGeneric: 'Das hat nicht geklappt. Versuch es bitte nochmals.',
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
    hasAccount: 'Du hast schon ein Konto?',
    or: 'oder',
    withApple: 'Mit Apple anmelden',
    withGoogle: 'Mit Google anmelden',
    showPassword: 'Passwort anzeigen',
    hidePassword: 'Passwort verbergen',
    forgotPassword: 'Passwort vergessen?',
    forgotTitle: 'Passwort vergessen',
    forgotText: 'Im Prototyp kann das Passwort noch nicht zurückgesetzt werden. Registriere dich neu oder nutze das Demo-Konto.',
    demoHint: (email: string, password: string) => `Demo-Konto: ${email} / ${password}`,
    /** Welcome screen (redesign «Willkommen»). Frugi's sentence; «frisch» is set in italics. */
    welcome: 'Willkommen bei',
    welcomeSay: ['Ein Stillleben bleibt ewig ', 'frisch', '. Dein Kühlschrank hat dafür mich.'] as const,
    start: 'Loslegen',
    apple: 'Apple',
    google: 'Google',
    already: 'Schon dabei?',
    signInSay: 'Schön, dass du wieder da bist.',
    signUpSay: 'Wie darf ich dich nennen?',
    back: 'Zurück',
    errors: {
      invalidCredentials: 'E-Mail-Adresse oder Passwort stimmt nicht.',
      emailTaken: 'Für diese E-Mail-Adresse gibt es schon ein Konto.',
      invalidEmail: 'Bitte gib eine gültige E-Mail-Adresse ein.',
      weakPassword: 'Das Passwort muss mindestens 6 Zeichen lang sein.',
      unavailable: 'Die Anmeldung klappt gerade nicht. Versuch es bitte später nochmals.',
    },
  },

  home: {
    title: 'Home',
    greeting: (hour: number, name: string) =>
      `${hour < 11 ? 'Guten Morgen' : hour < 17 ? 'Guten Tag' : 'Guten Abend'}, ${name}`,
    dueSoon: 'Bald verbrauchen',
    empty: 'In den nächsten 3 Tagen läuft nichts ab.',
    emptyInventory: 'Du hast noch nichts erfasst. Tippe unten auf «Erfassen» und fotografiere deinen Einkauf.',
    recipeIdea: 'Rezeptidee',
    recipeIdeaHint: 'Rezepte für das, was bald abläuft',
    recipeIdeaOpen: 'Tippe, um Vorschläge zu sehen',
    recipeUses: (n: number, minutes: number) =>
      `Nutzt ${n} ${n === 1 ? 'Artikel' : 'Artikel'} aus «Bald verbrauchen» · ${minutes} Min.`,
    openMenu: 'Menü öffnen',
    /** Frugi's sentence on Home: «Der Braten ist heute dran.» The middle part is emphasised. */
    sayDue: (name: string, when: string) => [`${name} ist `, when, ' dran.'] as const,
    sayExpired: (name: string) => [`${name} ist `, 'abgelaufen', '.'] as const,
    sayNothing: ['Gerade ist nichts ', 'dran', '.'] as const,
    sayEmpty: ['Noch nichts zum ', 'Malen', '.'] as const,
    showAll: (n: number) => `Alle ${n} anzeigen`,
    next: 'Als Nächstes',
    photograph: 'Einkauf fotografieren',
    reminderSay: 'Möchtest du täglich erinnert werden?',
    reminderText: 'Einmal am Tag, nur wenn etwas bald abläuft.',
    reminderYes: 'Ja, erinnern',
    reminderLater: 'Später',
  },

  actions: {
    eaten: 'Gegessen',
    discarded: 'Weggeworfen',
    givenAway: 'Verschenkt',
    whatHappened: 'Was ist damit passiert?',
    enterDate: 'Datum eingeben',
    changeDate: 'Ändern',
    markedEaten: (name: string) => `${name} als gegessen ausgetragen`,
    markedDiscarded: (name: string) => `${name} als weggeworfen ausgetragen`,
    markedGivenAway: (name: string) => `${name} als verschenkt ausgetragen`,
    why: 'Warum?',
    optional: 'optional',
    reasons: {
      expired: 'Abgelaufen',
      spoiledEarly: 'Früher verdorben',
      boughtTooMuch: 'Zu viel gekauft',
      dislike: 'Schmeckt nicht',
    } as Record<DiscardReason, string>,
    undo: 'Rückgängig',
    remove: 'Entfernen',
    takeOut: 'Austragen',
    changeOutcome: 'ändern',
    confirmEaten: 'Als gegessen eintragen',
    confirmNone: 'Eintragen',
    confirmDiscarded: 'Als weggeworfen eintragen',
    confirmGivenAway: 'Als verschenkt eintragen',
  },

  badge: {
    today: 'Heute',
    tomorrow: 'Morgen',
    inDays: (n: number) => `In ${n} Tagen`,
    expired: 'Abgelaufen',
    check: 'Bald prüfen',
    /** Remaining time next to the painted bar (redesign: no badge, just the words). */
    left: (days: number) =>
      days < 0 ? 'abgelaufen' : days === 0 ? 'heute' : days === 1 ? 'morgen' : `in ${days} Tagen`,
  },

  critical: {
    checkPackage: 'Bitte das Datum auf der Packung prüfen.',
    /** Figma: «Milchprodukte verderben schnell. Prüfe das Datum auf der Packung.» */
    spoilsFast: {
      meat: 'Fleisch und Geflügel verderben schnell. Prüfe das Datum auf der Packung.',
      fish: 'Fisch und Meeresfrüchte verderben schnell. Prüfe das Datum auf der Packung.',
      dairy: 'Milchprodukte verderben schnell. Prüfe das Datum auf der Packung.',
      readyMeals: 'Reste und Fertiggerichte verderben schnell. Prüfe das Datum auf der Packung.',
    } as Partial<Record<Category, string>>,
    a11y: 'Heikles Lebensmittel',
  },

  inventory: {
    title: (location: StorageLocation) =>
      ({ fridge: 'Mein Kühlschrank', freezer: 'Mein Tiefkühler', pantry: 'Mein Vorrat' })[location],
    all: 'Alle Artikel',
    hint: 'Tippe auf ein Fach, um seine Artikel zu sehen.',
    listHint: 'Nach links wischen oder antippen, um auszutragen.',
    empty: 'Hier ist noch nichts drin.',
    search: 'Alle Artikel durchsuchen',
    noResults: 'Nichts gefunden.',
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
    listSubtitle: (location: string, count: number) => `${location} · ${count} Artikel, nach Datum sortiert`,
  },

  product: {
    source: {
      estimate: 'Von Frugio geschätzt. Gib das Datum von der Packung ein, wenn du sicher sein willst.',
      label: 'Vom Etikett gelesen.',
      manual: 'Von dir eingegeben.',
    },
    sourcePill: { estimate: 'Schätzung', label: 'Vom Etikett', manual: 'Von Hand' },
    /** Caption above the date in the product sheet. */
    dateCaption: { estimate: 'Geschätzt', label: 'Auf der Packung', manual: 'Auf der Packung' },
    editDate: 'Datum ändern',
    fresh: 'Frisch',
    /** Relative time for the date box and list rows: «heute», «morgen», «in 2 Tagen», «seit 3 Tagen abgelaufen». */
    relative: (daysLeft: number) =>
      daysLeft === 0
        ? 'heute'
        : daysLeft === 1
          ? 'morgen'
          : daysLeft > 1
            ? `in ${daysLeft} Tagen`
            : daysLeft === -1
              ? 'seit gestern abgelaufen'
              : `seit ${-daysLeft} Tagen abgelaufen`,
    detailLine: (expiry: string, relative: string) => `${expiry} · ${relative}`,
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
    datePlaceholder: 'Datum eingeben',
    dateHint: 'Ohne Datum schätzt Frugio es beim Speichern.',
    estimateWithAi: 'Mit KI schätzen',
    estimateWithAiNow: 'Jetzt mit KI schätzen',
    estimating: 'Frugio schätzt das Datum …',
    shelfLife: 'Haltbarkeit',
    choose: 'Wählen',
    less: 'Weniger',
    more: 'Mehr',
    categoryNote: 'Fleisch, Fisch, Milchprodukte und Fertiggerichte gelten als heikel: Frugio fragt nach dem Datum von der Packung.',
    aiFallback: 'Die KI antwortet gerade nicht. Frugio hat das Datum aus einer Tabelle geschätzt.',
    suggested: 'vorgeschlagen',
    changeCategory: 'Ändern',
    clearName: 'Eingabe löschen',
    nameMissing: 'Bitte gib an, was du gekauft hast.',
    save: 'Speichern',
    saveAndNext: 'Speichern und weitere erfassen',
    savedNext: (name: string) => `${name} ist im Einkauf. Erfasse den nächsten Artikel.`,
    apply: 'Übernehmen',
    remove: 'Aus dem Einkauf entfernen',
    removeTitle: 'Artikel entfernen?',
    removeMessage: (name: string) => `${name} wird aus diesem Einkauf entfernt.`,
    removeConfirm: 'Entfernen',
  },

  dateInput: {
    title: 'Datum eingeben',
    placeholder: 'TT.MM.JJJJ',
    hint: 'Wähle das Datum im Kalender, tippe es ein oder sag es, z. B. «16. Oktober» oder «bis Friitig».',
    listening: 'Frugio hört zu …',
    transcribing: 'Frugio wertet aus …',
    startMic: 'Datum sagen',
    stopMic: 'Sprechen beenden',
    notUnderstood: 'Dieses Datum verstehe ich nicht. Schreib es z. B. als 16.10.2026.',
    tooFarAhead: 'Dieses Datum liegt mehr als 3 Jahre in der Zukunft. Bitte prüfe es.',
    inPast: 'Dieses Datum ist schon vorbei.',
    notHeard: 'Ich habe nichts gehört. Sprich nochmals oder tippe das Datum ein.',
    micDenied: 'Ohne Zugriff aufs Mikrofon geht das nicht. Tippe das Datum ein.',
    micUnavailable: 'Die Spracherkennung geht gerade nicht. Tippe das Datum ein.',
    apply: 'Übernehmen',
    applyAndNext: 'Übernehmen und weiter',
    previousMonth: 'Vorheriger Monat',
    nextMonth: 'Nächster Monat',
    weekdays: ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'],
    month: (year: number, month: number) => `${MONTHS_LONG[month - 1]} ${year}`,
  },

  review: {
    title: 'Prüfen',
    subtitle: {
      receipt: 'Kassenzettel',
      groceries: 'Foto vom Einkauf',
      voice: 'Gesprochen',
      manual: 'Manuell erfasst',
    },
    openTitle: (n: number) => (n === 1 ? '1 Datum von der Packung fehlt' : `${n} Daten von der Packung fehlen`),
    openText: 'Fleisch, Fisch und Milchprodukte verderben schnell. Tippe aufs Datum und gib es ein oder sag es.',
    doneTitle: 'Alle Daten geprüft',
    doneText: 'Geschätzte Daten kannst du jederzeit antippen und ändern.',
    inStock: (quantity: number) => `Noch ${quantity} Stk. zu Hause`,
    changeDate: (date: string) => `Datum ändern, jetzt ${date}`,
    progress: (name: string, index: number, total: number) => `${name} · ${index} von ${total}`,
    save: (n: number) => `${n} Artikel hinzufügen`,
    nextDate: (open: number) => `Nächstes Datum eingeben · ${open} offen`,
    addMissing: 'Artikel hinzufügen',
    sectionPackage: 'Datum von der Packung',
    sectionEstimate: 'Geschätzt',
    empty: 'Noch keine Artikel. Füge einen hinzu.',
    discardTitle: 'Einkauf verwerfen?',
    discardMessage: 'Die erkannten Artikel gehen verloren.',
    discard: 'Verwerfen',
    removeItem: 'Aus dem Einkauf entfernen',
    recognized: (n: number, ignored: readonly string[] = []) =>
      `${n} Lebensmittel erkannt${ignored.length > 0 ? ` · ${joinAnd(ignored)} ausgeblendet` : ''}`,
    noneRecognized: 'Keine Lebensmittel erkannt. Füge sie von Hand hinzu.',
    duration: (seconds: string) => `Dauer bis Prüfübersicht: ${seconds} s (nur Entwicklung)`,
    saved: (n: number) => `${n} ${plural(n, 'Artikel', 'Artikel')} gespeichert`,
  },

  photo: {
    hint: 'Fotografiere deinen Kassenzettel oder Einkauf. Frugio erkennt die Lebensmittel automatisch.',
    gallery: 'Galerie',
    manual: 'Manuell',
    shutter: 'Foto aufnehmen',
    recognizing: 'Frugio liest deinen Einkauf …',
    recognized: { receipt: 'Kassenzettel erkannt', groceries: 'Einkauf erkannt' },
    flashOn: 'Licht einschalten',
    flashOff: 'Licht ausschalten',
    permissionTitle: 'Frugio braucht deine Kamera',
    permissionText: 'Damit kannst du Kassenzettel und Ablaufdaten fotografieren. Jedes Foto wird gleich nach der Auswertung gelöscht.',
    permissionButton: 'Zugriff erlauben',
    wrongFormat: 'Dieses Bildformat geht leider nicht. Wähle ein Foto im Format JPEG oder PNG.',
    useExample: 'Kein Kassenzettel zur Hand? Beispielfoto verwenden',
    exampleButton: 'Beispielfoto verwenden',
    face: {
      title: '1× Mensch erkannt',
      category: 'Kategorie: Sonstiges · Lagerort: lieber nicht',
      expiry: (year: number) => `Mindestens haltbar bis ${year}`,
      estimate: 'Schätzung',
      check: 'Heikles Lebensmittel? Bitte Datum selbst prüfen.',
      deleted: 'Keine Sorge: Dein Foto ist schon gelöscht und kommt nicht ins Inventar.',
      retry: 'Nochmals versuchen',
    },
  },

  voice: {
    title: 'Sprechen',
    greeting: 'Was hast du eingekauft? Sag es mir einfach, gerne auch auf Schweizerdeutsch.',
    idleCaption: 'Tippe auf Frugio und sag, was du gekauft hast.',
    listeningCaption: 'Frugio hört zu. Tippe, um zu stoppen.',
    thinking: 'Frugio wertet aus …',
    startListening: 'Sprechen starten',
    stopListening: 'Sprechen beenden',
    writePlaceholder: 'Oder schreiben …',
    send: 'Senden',
    confirm: 'Alles klar! Stimmt das so?',
    notUnderstoodReply: 'Das habe ich nicht verstanden. Sag es nochmals oder schreib es auf.',
    edit: 'Bearbeiten',
    add: 'Hinzufügen',
    stated: 'Genannt',
    pleaseCheck: 'bitte prüfen',
    savedReply: (n: number) =>
      `Gespeichert! ${n === 1 ? 'Der Artikel ist' : `Die ${n} Artikel sind`} jetzt in deinem Vorrat.`,
    editingReply: 'Pass die Artikel an und speichere sie dort.',
    doneReply: 'Erledigt. Was hast du sonst noch gekauft?',
    permissionDenied: 'Ohne Zugriff aufs Mikrofon geht das nicht. Du kannst deinen Einkauf aber auch aufschreiben.',
    notUnderstood: 'Ich habe nichts gehört. Sprich nochmals oder schreib deinen Einkauf auf.',
    localeMissing: 'Schweizerdeutsch ist auf diesem Handy nicht installiert. Ich versuche es mit Hochdeutsch.',
    unavailable: 'Die Spracherkennung geht auf diesem Handy nicht. Bitte schreib deinen Einkauf auf.',
    useExample: 'Kein Mikrofon zur Hand? Beispielsatz verwenden',
    /** Swiss German example for demos without microphone; includes a stated date («bis morn»). */
    exampleSentence: 'Ich Han zwei Öpfel und Hackfleisch haltbar bis morn kauft',
  },

  recipes: {
    title: 'Rezepte',
    subtitle: 'Für Lebensmittel, die in den nächsten 3 Tagen ablaufen',
    minutes: (n: number) => `${n} Min.`,
    uses: (names: string) => `Nutzt: ${names}`,
    empty: 'In den nächsten 3 Tagen läuft nichts ab. Darum gibt es gerade keine Rezeptvorschläge.',
    noneFound: 'Keine passenden Rezepte gefunden.',
    refresh: 'Neue Vorschläge',
    inKitchen: 'In deiner Küche',
    youNeed: 'Du brauchst',
    nothingElse: 'Sonst nichts.',
    steps: 'Zubereitung',
    expiresSoon: 'läuft bald ab',
    notFound: 'Dieses Rezept ist nicht mehr da. Lade neue Vorschläge.',
    basedOn: (n: number) => `Basierend auf ${n} ${n === 1 ? 'Artikel' : 'Artikeln'} in deiner Küche`,
    usesCount: (n: number) => `Nutzt ${n} ${n === 1 ? 'deiner Artikel' : 'deiner Artikel'}`,
    missingCount: (n: number) => `Fehlt: ${n} ${n === 1 ? 'Zutat' : 'Zutaten'}`,
    saves: (names: string[]) => `Rettet ${joinAnd(names)}`,
    moreIdeas: 'Mehr Ideen',
    notInKitchen: 'Nicht in deiner Küche',
    cooked: 'Ich habe das gekocht',
    cookedHint: 'Die verwendeten Artikel werden als gegessen ausgetragen.',
    aiError: 'Die KI antwortet gerade nicht. Versuch es in einem Moment nochmals.',
  },

  ai: {
    unavailableTitle: 'KI nicht erreichbar',
    unavailableText: 'Die KI antwortet gerade nicht. Versuch es nochmals oder erfasse deinen Einkauf von Hand.',
    invalidText: 'Die KI konnte das nicht richtig lesen. Versuch es nochmals oder erfasse deinen Einkauf von Hand.',
    notConfiguredText: 'Die KI ist noch nicht eingerichtet. Bitte erfasse deinen Einkauf von Hand.',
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
    reminderTimeHint: 'Zum Beispiel 18:00',
    reminderTimeInvalid: 'Bitte gib eine Uhrzeit wie 18:00 ein.',
    reminderSaved: 'Erinnerungszeit gespeichert',
    signOut: 'Abmelden',
    testing: 'Für Tests',
    backend: (kind: string) => `Backend: ${kind === 'mock' ? 'Mock (Daten nur auf diesem Handy)' : 'Supabase'}`,
    simulateAiOffline: 'KI-Ausfall simulieren',
    speechVariant: 'Spracherkennung',
    speechDevice: 'Handy (de-CH)',
    speechApertus: 'Apertus (Audio)',
  },

  notifications: {
    permissionTitle: 'Möchtest du täglich erinnert werden?',
    permissionText:
      'Frugio sagt dir einmal am Tag, was bald abläuft. Dafür braucht Frugio deine Erlaubnis für Benachrichtigungen.',
    allow: 'Ja, erinnern',
    later: 'Später',
    denied: 'Benachrichtigungen sind ausgeschaltet. Du kannst sie in den Einstellungen deines Handys einschalten.',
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

  /** Easter egg: sign in as «horse» (app/(auth)/stable.tsx). */
  horse: {
    title: 'Geheimer Stall',
    gameName: 'Hü, Ross!',
    intro: 'Das Ross hat Hunger und hasst Food Waste. Rette die Lebensmittel in der Krippe, bevor sie ablaufen.',
    rules: [
      'Tippen: das Ross frisst es (10 Punkte).',
      'Nach oben wischen: an die Nachbarn verschenken (5 Punkte).',
      'Zuerst retten, was zuerst abläuft: jedes Mal steigt der Multiplikator.',
      'Fleisch und Milchprodukte sind heikel, die verträgt ein Ross nicht. Brot und Pasta geben ihm Bauchweh. Verschenken!',
      'Läuft etwas ab, landet es im Kompost und kostet ein Herz.',
      'Hör hin: Die Musik galoppiert schneller, je schneller die Tage vergehen.',
    ],
    rule: (text: string) => `·  ${text}`,
    heart: '♥',
    sound: 'Ton',
    soundIcon: (on: boolean) => (on ? '🔊' : '🔇'),
    joke: (text: string) => `🐴 ${text}`,
    hoofbeat: 'Auf Android spürst du jeden neuen Tag als Hufschlag.',
    start: 'Hü!',
    again: 'Nochmals',
    backToLogin: 'Zurück zum Login',
    hint: 'Tippen: fressen · Nach oben wischen: verschenken',
    feed: 'Fressen',
    giveAway: 'Verschenken',
    score: (n: number) => `${n} Punkte`,
    day: (n: number) => `Tag ${n}`,
    multiplier: (n: number) => `×${n}`,
    hearts: (n: number, total: number) => `${n} von ${total} Herzen`,
    daysLeft: (days: number) => (days < 1 ? 'heute' : `${Math.ceil(days)}\u00a0T.`),
    slotA11y: (name: string, days: number, critical: boolean) =>
      `${name}, ${days < 1 ? 'läuft heute ab' : `noch ${Math.ceil(days)} ${plural(Math.ceil(days), 'Tag', 'Tage')}`}${critical ? ', heikel' : ''}`,
    emptySlot: 'Leerer Platz',
    food: {
      apple: 'Apfel',
      carrots: 'Rüebli',
      spinach: 'Spinat',
      toast: 'Toastbrot',
      pasta: 'Spaghetti',
      milk: 'Milch',
      yoghurt: 'Joghurt',
      chicken: 'Poulet',
      mincedMeat: 'Hackfleisch',
    } satisfies Record<FoodKind, string>,
    bubble: {
      idle: 'Hü! Was läuft zuerst ab?',
      eatenFefo: (name: string) => `Mampf! ${name} zuerst, genau richtig.`,
      eaten: 'Mampf! Aber da lief etwas früher ab …',
      given: (name: string) => `${name} ist bei den Nachbarn.`,
      refusedMeat: 'Pfui! Ich bin Vegetarier.',
      refusedDairy: 'Pfui! Rosse vertragen keine Milch.',
      refusedStarch: 'Pfui, Stärke! Davon kriegt ein Ross Bauchweh.',
      composted: 'Zu spät. Ab in den Kompost.',
      combo: (n: number) => `Galopp! ×${n}`,
    },
    over: {
      title: 'Feierabend im Stall',
      score: (n: number) => `${n} Punkte`,
      record: (n: number) => `Rekord: ${n} Punkte`,
      newRecord: 'Neuer Rekord! Wiiiiehern!',
      rescued: (n: number) => `${n} gerettet`,
      wasted: (n: number) => `${n} im Kompost`,
      fefo: (percent: number) => `${percent} % in der richtigen Reihenfolge`,
      bestCombo: (n: number) => `Bester Galopp: ×${Math.max(1, n)}`,
    },
    jokes: [
      'Was ist das Lieblingsdatum eines Rosses? Mindestens haltbar bis Heu-te.',
      'Warum braucht ein Ross keine Erinnerung von Frugio? Es hört das Gras wachsen.',
      'Warum plant das Ross den Einkauf so gut? Es denkt immer einen Galopp voraus.',
      'Was sagt das Ross zum abgelaufenen Spinat? «Hü-ups.»',
      'Warum wirft das Ross nie etwas weg? Es hat einen Resteverwerter mit vier Hufen eingebaut.',
    ],
  },

  format: {
    /** "Do, 15. Okt." */
    /** "Di, 20. Okt. 2026" (date field) */
    fieldDate: (iso: string) => {
      const { y, m, d, wd } = parts(iso);
      return `${WEEKDAYS_SHORT[wd]}, ${d}.\u00a0${MONTHS_SHORT[m - 1]}\u00a0${y}`;
    },
    /** "15. Okt."; with the year if it is not the current one ("26. Nov. 2027"). Review screen date pills. */
    pillDate: (iso: string) => {
      const { y, m, d } = parts(iso);
      const year = y === new Date().getFullYear() ? '' : `\u00a0${y}`;
      return `${d}.\u00a0${MONTHS_SHORT[m - 1]}${year}`;
    },
    /** "Do, 15. Okt."; with the year if it is not the current one ("Fr, 26. Nov. 2027"). */
    shortDate: (iso: string) => {
      const { y, m, d, wd } = parts(iso);
      const year = y === new Date().getFullYear() ? '' : `\u00a0${y}`;
      return `${WEEKDAYS_SHORT[wd]},\u00a0${d}.\u00a0${MONTHS_SHORT[m - 1]}${year}`;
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
