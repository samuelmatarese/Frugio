// Frugio showcase: chapters, interactions and the real-time 3D kitchen.
// Plain script (no build step). three.js r147 is loaded as UMD before this file.
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SNAP = /snap/.test(location.search); // test hook: settle animations fast on slow renderers

  // ---------------------------------------------------------------- domain (mirrors src/domain)
  const CRIT = ['meat', 'fish', 'dairy', 'readyMeals'];
  const isCritical = (c) => CRIT.includes(c);
  const CAT_DE = { meat: 'Fleisch & Geflügel', fish: 'Fisch', dairy: 'Milchprodukte & Eier', readyMeals: 'Fertiggerichte', vegetables: 'Gemüse', fruit: 'Früchte', sauces: 'Saucen', drinks: 'Getränke', other: 'Sonstiges' };
  const LOC_DE = { fridge: 'Kühlschrank', freezer: 'Tiefkühler', pantry: 'Vorrat' };
  // Subset of SHELF_LIFE in src/domain/shelfLife.ts
  const SHELF = { meat: { fridge: [2, 'useBy'] }, dairy: { fridge: [7, 'bestBefore'], pantry: [90, 'bestBefore'] }, vegetables: { fridge: [7, 'bestBefore'] }, fruit: { pantry: [5, 'bestBefore'] }, other: { pantry: [180, 'bestBefore'] } };
  const DAY0 = Date.UTC(2026, 10, 30, 12); // Monday, 30 Nov 2026
  const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  const MO = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'];
  const fmtDay = (d) => { const x = new Date(DAY0 + d * 864e5); return `${WD[x.getUTCDay()]}, ${x.getUTCDate()}. ${MO[x.getUTCMonth()]}`; };
  const rel = (n) => (n < 0 ? (n === -1 ? 'seit gestern abgelaufen' : `seit ${-n} Tagen abgelaufen`) : n === 0 ? 'heute' : n === 1 ? 'morgen' : `in ${n} Tagen`);
  const freshColor = (n) => (n <= 1 ? '#f06b5c' : n <= 3 ? '#eaa53f' : '#5fae7d');

  const PRODUCTS = [
    { id: 'poulet', name: 'Pouletbrust', cat: 'meat', days: 1 },
    { id: 'lachs', name: 'Lachsfilet', cat: 'fish', days: 2 },
    { id: 'reste', name: 'Lasagne-Reste', cat: 'readyMeals', days: 2 },
    { id: 'joghurt', name: 'Rahmjoghurt', cat: 'dairy', days: 4 },
    { id: 'alt', name: 'Joghurt', cat: 'dairy', days: -3 },
    { id: 'kaese', name: 'Gruyère', cat: 'dairy', days: 12 },
    { id: 'pesto', name: 'Pesto', cat: 'sauces', days: 20 },
    { id: 'spinat', name: 'Blattspinat', cat: 'vegetables', days: 1 },
    { id: 'tomaten', name: 'Tomaten', cat: 'vegetables', days: 5 },
    { id: 'aepfel', name: 'Äpfel', cat: 'fruit', days: 9 },
    { id: 'rueebli', name: 'Rüebli', cat: 'vegetables', days: 8 },
    { id: 'milch', name: 'Vollmilch', cat: 'dairy', days: 3 },
    { id: 'saft', name: 'Orangensaft', cat: 'drinks', days: 6 },
    { id: 'eier', name: 'Eier', cat: 'dairy', days: 14 },
    { id: 'butter', name: 'Butter', cat: 'dairy', days: 18 },
  ];
  const P = Object.fromEntries(PRODUCTS.map((p) => [p.id, p]));

  // ---------------------------------------------------------------- global presentation state
  const S = {
    ch: 0, step: 0,
    day: 0, playing: false, eaten: 0, binned: 0,
    ruleCat: 'crit', hover: null, open: null,
    scan: { on: false, t0: 0, dur: 0, state: [], rev: 0, done: false }, buyKeep: null, // the receipt scan and the reviewed purchase (3D)
    screen: 0, pointer: { x: 0, y: 0 },
    proto: false, // operating the live prototype: the slides stand still (see setProto)
  };

  // ---------------------------------------------------------------- chapters
  const PH = [-1.25, 1.12, 0.95]; // phone position in the 3D kitchen
  const fr = (o) => Object.assign({ f: [0, 1, 0.1], d: 2.5, yaw: 0.25, pitch: 0.06, shift: 0.32, door: 1, veil: 0, scrim: 1, tags: 'none', fly: 0, phone: 0, cook: 0, dof: 0.25 }, o);
  // Speakers for the notes tab (notes.html): id → name and an optional colour (otherwise one from the palette there).
  // Assign them per chapter with `by: 'id'`, or per step with an array (`by: ['a', 'a', 'b']`, the last one covers the
  // remaining steps). Chapters without `by` stay unassigned.
  // The team's split: Olivier 1-4, Samuel 5-6, Nicolai 7-9, Jannis 10 to the end (backup slides unassigned).
  const PRESENTERS = {
    olivier: { name: 'Olivier' },
    samuel: { name: 'Samuel' },
    nicolai: { name: 'Nicolai' },
    jannis: { name: 'Jannis' },
  };
  const CH = [
    // the first step looks like a plain slide show; it is the head of a receipt on the fridge door (world.js), and the
    // next step pulls the camera back from it into the kitchen
    // pdf: the steps that become pages of the PDF handout (scripts/showcase-pdf.cjs), each in its end state; a step
    // that only adds to the one before it is left out, the later one shows everything. Without it: every step.
    { id: 'start', time: '0:30', by: 'olivier', title: 'Start', views: [fr({ intro: 1, door: 0, dof: 0, scrim: 0 }), fr({ f: [0.55, 1.08, 0], d: 6.0, yaw: 0.36, pitch: 0.05, shift: 0.17, ax: 0.6, door: 0, dof: 0 })],
      notes: [
        "[Titelfolie stehen lassen.] Herzlich willkommen zu unserer finalen Projektvorstellung über **Frugio**: den Prototyp einer App gegen **Lebensmittelverschwendung im Haushalt**. [Weiterklicken: Die Folie ist der Kopf eines Kassenbons am Kühlschrank, die Kamera fährt zurück in die Küche.]",
        "Frugio hält fest, **was zu Hause ist**, **wann es abläuft**, und erinnert rechtzeitig daran. Wir zeigen euch heute das **Problem**, die **Idee**, und vor allem die **Abläufe in unserem Prototyp**.",
      ] },
    { id: 'problem', time: '1:15', by: 'olivier', title: 'Problem', pdf: [1, 2, 3], views: [
        // the problem drains the colour from the kitchen (sat: saturation of the 3D image); it returns with the
        // forgotten things at the back, the moment the problem gets a concrete cause
        // the waste heap beside the fridge (world.js) drops in while the number counts up; the second step holds
        // on it with one person's year as a label
        fr({ f: [1.0, 0.7, 0.4], d: 3.7, yaw: 0.05, pitch: 0.14, shift: 0.26, ax: 0.724, door: 0, sat: 0.72 }),
        fr({ f: [1.0, 0.4, 0.45], d: 2.45, yaw: 0.12, pitch: 0.2, shift: 0.3, ax: 0.62, door: 0, sat: 0.72, tags: 'heap' }),
        fr({ f: [-0.15, 1.28, 0], d: 1.35, yaw: 0.12, pitch: 0.1, shift: 0.32, ax: 0.724, tags: 'forgot', dof: 1 }),
        // personas: the kitchen blurs behind the cards
        fr({ f: [0, 1, 0], d: 3.6, yaw: 0.1, pitch: 0.06, shift: 0, door: 0, veil: 1, scrim: 0 })],
      notes: [
        "Starten wir also mit dem **Problem**: In der Schweiz gehen jedes Jahr rund **2,8 Millionen Tonnen** Lebensmittel verloren. So zumindest das **Bundesamt für Umwelt**. Der Bund will diese Verluste **bis 2030 halbieren**.",
        "Rund **90 Kilogramm** Lebensmittel wandern **pro Person und Jahr** durchschnittlich **in den Abfall**. Das zeigt eine Studie der **ETH Zürich** von 2019.",
        "In unseren Interviews haben wir herausgefunden, dass eigentlich niemand **absichtlich** Lebensmittel wegwirft. Es fehlt der **Überblick**: Was **hinten im Kühlschrank** steht, gerät in Vergessenheit. **Hier setzt Frugio an**.",
        "Daraus haben sich **drei Nutzergruppen** ergeben. **Luca wohnt in einer WG**, in der sich niemand für den Kühlschrank zuständig fühlt. **Berufstätige mit wenig Zeit** geben auf, wenn das Erfassen länger dauert. **Monika kauft für ihre Familie ein** und achtet besonders auf **Fleisch und Milchprodukte**.",
      ] },
    { id: 'idee', time: '0:50', by: 'olivier', title: 'Idee', pdf: [2], views: [
        // the first view is wide: the waste heap right of the fridge turns into leaves that fly to the plant below the
        // calendar (world.js)
        fr({ f: [-1.0, 0.85, 0.2], d: 5.4, yaw: 0.04, pitch: 0.1, tags: 'urgent', ax: 0.5 }), fr({ tags: 'urgent', yaw: 0.34, ax: 0.66 }), fr({ tags: 'urgent', yaw: 0.2, d: 2.6, ax: 0.66 })],
      notes: [
        "[Der Haufen löst sich in Blätter auf, unter dem Kalender wächst eine Pflanze.] Nun zu unserer **Idee**: Frugio speichert **jedes Produkt mit seinem Ablaufdatum**. Die Schilder hier auf dem Bild zeigen, was noch **wie lange haltbar** ist: **Grün** hat noch Zeit, **Orange** läuft bald ab, **Rot** muss heute oder morgen weg.",
        "Das funktioniert nur, wenn das Erfassen **schnell** geht. Darum gibt es **drei Wege**: ein **Foto vom Kassenbon**, die **Spracheingabe**, auch auf **Schweizerdeutsch**, und die **manuelle Eingabe**. Sie funktioniert **immer**, auch wenn die KI nicht erreichbar ist.",
        "Dazu kommt **jeden Abend um 18 Uhr** eine Erinnerung daran, was bald abläuft. Dies ist bewusst **nur eine pro Tag** und gezielt dann, wenn man **ans Abendessen** denkt.",
      ] },
    // the core flow in the kitchen: the phone photographs the receipt on the worktop (cam), the products rise out of
    // it (rise), and after the review they are put away into the fridge and the pantry corner (store)
    { id: 'foto', time: '0:40', by: 'olivier', title: 'Foto', pdf: [1, 2], views: [
        fr({ f: [0.95, 1.0, 0.05], d: 0.85, yaw: 0.15, pitch: 0.85, shift: 0, door: 0, cam: 1, dof: 0.12, scrim: 0.85 }),
        fr({ f: [0.95, 1.0, 0.05], d: 0.8, yaw: 0.18, pitch: 0.88, shift: 0, door: 0, cam: 1, dof: 0.12, scrim: 0.85 }),
        fr({ f: [0.88, 0.95, -0.03], d: 1.5, yaw: 0.1, pitch: 0.42, shift: 0.15, ax: 0.68, door: 0, rise: 1, tags: 'buy', dof: 0.3 })],
      notes: [
        "Zuerst das **Foto**. Es ersetzt das Eintippen jedes einzelnen Produkts. Unser Ziel sind **weniger als 30 Sekunden pro Einkauf**. Dauert es **länger als das Einräumen**, macht es niemand.",
        "Die KI **liest die Zeilen des Belegs**, **interpretiert Abkürzungen** und **lässt weg**, was kein Lebensmittel ist, hier Abwaschmittel und Tragtasche. Spezialisiert ist das auf **Schweizer Detailhändler** wie **Coop oder Migros**. Das **hebt uns auch von der Konkurrenz ab**, da diese bei unseren Tests einige **Eigenprodukte** nicht richtig identifiziert haben.",
        "[Die erkannten Produkte steigen aus dem Bon.] Das sind **Vorschläge**. Gespeichert wird erst, wenn die Liste **geprüft** ist. [Für Fragen: Ausgewertet wird mit Apertus, dem Sprachmodell der Swiss AI Initiative, über die Inference API des CSCS.]",
      ] },
    { id: 'pruefen', time: '0:55', by: 'samuel', title: 'Prüfen', pdf: [1, 2], html: true, views: [
        fr({ f: [0.86, 0.95, -0.03], d: 1.45, yaw: 0.1, pitch: 0.42, shift: 0, door: 0, rise: 1, veil: 1, scrim: 0 }),
        fr({ f: [0.86, 0.95, -0.03], d: 1.45, yaw: 0.1, pitch: 0.42, shift: 0, door: 0, rise: 1, veil: 1, scrim: 0 }),
        fr({ f: [0.62, 0.86, -0.02], d: 3.0, yaw: 0.36, pitch: 0.16, shift: 0.24, ax: 0.68, door: 1, rise: 1, store: 1, tags: 'buy', dof: 0.12 })],
      notes: [
        "Aber natürlich kann sich **die KI bei der Erfassung auch irren**. Deshalb kann der Nutzer alles noch einmal in einer **Übersicht überprüfen** und bei Bedarf **anpassen**. [Live zeigen: einen Namen antippen und ändern, einen Artikel löschen, «Fehlenden Artikel hinzufügen».]",
        "Die **heiklen Lebensmittel** (also zum Beispiel Rindshackfleisch) werden dabei immer **zuoberst** angezeigt. Dazu erhält der Nutzer ebenfalls noch einen **Hinweis**, dass die Ablaufdaten dieser Lebensmittel nochmals **manuell geprüft** werden sollten. Lebensmittel, bei denen die KI nur eine **grobe Schätzung** machen konnte, werden ebenfalls **markiert**, damit der Nutzer diese nochmals überfliegen kann. Nachdem die KI die Daten analysiert hat, wird das **Foto** aus Datenschutzgründen natürlich **wieder gelöscht**.",
        "[«Artikel hinzufügen» antippen: Der Kühlschrank geht auf, die Produkte werden eingeräumt.] Nach der Analyse und dem Überprüfen in der Übersicht werden die erfassten Produkte in ihrem **zugehörigen Lagerort** gespeichert. Gekühlte Dinge landen also zum Beispiel **im Kühlschrank**.",
      ] },
    { id: 'sprache', time: '0:50', by: 'samuel', title: 'Sprache', pdf: [2], html: true, views: [0, 1, 2].map(() => fr({ f: [0, 1, 0], d: 3.4, yaw: 0.55, pitch: 0.08, shift: 0, ax: 0.7, slide: 1, door: 0, veil: 1, scrim: 0 })),
      notes: [
        "Eine weitere Erfassungsart ist die Erfassung per **Sprache**. Das Besondere dabei ist, dass man den Einkauf auch auf **Schweizerdeutsch** aufnehmen kann. Das ist auch einer unserer **Vorteile gegenüber der Konkurrenz**. Denn, wie vorhin schon erwähnt, hat ein Test gezeigt, dass die Konkurrenz **nicht für den Schweizer Markt** ausgelegt ist.",
        "Nachdem die Sprachaufnahme aufgenommen wurde, erkennt die KI das Gesprochene und erstellt daraus eine **Liste an Produkten**. Die Produkte werden auch hier wieder, wie beim Foto, einer **Kategorie** und einem **Lagerort** zugeteilt.",
        "Der Erfassungsmodus über Sprache ist vor allem praktisch, wenn man seine **Hände voll** hat, wie zum Beispiel beim **Einräumen von Lebensmitteln**.",
      ] },
    { id: 'regel', time: '0:35', by: 'nicolai', title: 'Regel', pdf: [1], views: [fr({ f: [0, 1.02, 0.1], d: 2.3, yaw: 0.12, pitch: 0.05, shift: 0.42, ax: 0.724, tags: 'rule' }), fr({ f: [0, 1.02, 0.1], d: 2.4, yaw: 0.16, pitch: 0.05, shift: 0.42, ax: 0.724, tags: 'rule' })],
      notes: [
        "Bei Fleisch, Fisch, Milchprodukten und Fertiggerichten geht es um **Gesundheit**. Ob ein Produkt heikel ist, entscheidet darum **nicht die KI**, sondern eine **feste Regel anhand der Kategorie**. Dann fordert die App auf, das **Datum auf der Packung zu prüfen**.",
        "Dabei verwenden wir **die Begriffe der Packung**. **«Zu verbrauchen bis»** heisst: **danach nicht mehr essen**. **«Mindestens haltbar bis»** heisst: **oft noch geniessbar**, also erst **anschauen, riechen und probieren**.",
      ] },
    { id: 'zeit', time: '0:30', by: 'nicolai', title: 'Zeit', views: [fr({ d: 3.5, yaw: 0.3, pitch: 0.1, shift: 0.3, ax: 0.724, tags: 'time' })], // wide enough to see the room change from night to day
      notes: "[Regler ziehen oder abspielen.] Eine **Woche im Zeitraffer**, mit der Erinnerung **jeden Abend**. Der Zähler zeigt die **Bilanz der Woche**." },
    { id: 'rezept', time: '0:30', by: 'nicolai', title: 'Rezepte', pdf: [1], views: [fr({ f: [0.42, 1.12, 0.92], d: 1.5, yaw: 0.22, pitch: 0.06, shift: 0.27, ax: 0.618, fly: 1, dof: 1.2 }), fr({ f: [0.42, 1.12, 0.92], d: 1.4, yaw: 0.26, pitch: 0.08, shift: 0.3, ax: 0.618, fly: 1, cook: 1, dof: 1.2 })],
      notes: [
        "Was tun mit dem, was **bald abläuft**? Hier eine **Pouletbrust**, die heute weg muss, und **Blattspinat**, der morgen abläuft.",
        "[Aus den beiden Zutaten wird das Gericht.] Dafür schlägt die KI ein **passendes Rezept** vor, hier eine **Pouletbrust-Pfanne mit Spinat in 25 Minuten**. Was noch **fehlt**, hier der Reis, steht **separat**.",
      ] },
    { id: 'prototyp', time: '1:15', by: 'jannis', title: 'Prototyp', views: [0, 1, 2, 3, 4].map((i) => fr({ f: PH, d: 1.9, yaw: 0.06 + i * 0.03, pitch: 0.03, shift: 0.3, ax: 0.724, door: 0, phone: 1, dof: 1.4 })),
      notes: [
        "Das alles gibt es als **echte App** für **iOS und Android**, die Screens stammen direkt daraus. Der Startbildschirm beantwortet die Frage: **Was muss heute weg?** [Auf GitHub Pages läuft auf dem Handy die Web-Version mit Beispieldaten. Mit I in den Bedienmodus, I beendet ihn. Die App hier in den Notizen ist mit dem Handy gekoppelt: Was du hier antippst, passiert auch dort, mit sichtbarem Zeiger.]",
        "Im Kühlschrank sieht man, **wo was liegt**: **Kühlschrank, Tiefkühler und Vorrat**. [Die nächsten drei Screens kennt das Publikum schon: zügig weiterklicken.]",
        "Die **Prüfübersicht**,",
        "die **Spracheingabe**",
        "und die **Rezeptvorschläge**.",
      ] },
    { id: 'gelernt', time: '1:50', by: 'jannis', title: 'Nutzertest', html: true, views: [fr({ f: [0, 1, 0], d: 3.6, yaw: 0.3, pitch: 0.06, shift: 0, door: 0, veil: 1, scrim: 0 })],
      notes: "Unseren ersten **Nutzertest** mussten wir **krankheitshalber verschieben**, er findet **am Dienstag** statt. [Nur kurz erwähnen, nicht weiter darauf eingehen.] Dort wollen wir **vier Fragen** beantworten: ob das **Foto vom Kassenbon** schneller ist als das Einräumen, ob die Testpersonen lieber **auf Mundart** erfassen, ob die **Erinnerung um 18 Uhr** hilft oder stört, und ob sie den **geschätzten Daten** vertrauen." },
    { id: 'ende', time: '0:20', by: 'jannis', title: 'Ende', pdf: [1], views: [
        fr({ f: [0, 0.95, 0], d: 5.3, yaw: -0.15, pitch: 0.05, shift: 0.22, ax: 0.68, door: 0 }),
        // the mosaic tiles behind the worktop flip over in a wave: their gold backs form a QR code
        fr({ f: [0.77, 1.235, -0.42], d: 1.1, yaw: 0, pitch: 0, shift: 0.22, door: 0, qr: 1, dof: 0, scrim: 0.6 })],
      notes: [
        "Damit sind wir **am Ende**. Frugio soll helfen, Lebensmittel zu **verbrauchen, bevor sie verderben**, mit **möglichst wenig Aufwand**. **Vielen Dank** für Ihre Aufmerksamkeit.",
        "[Die Kacheln drehen sich zu einem QR-Code.] Den Prototyp können Sie über den **QR-Code** selbst ausprobieren: **im Browser**, mit Beispieldaten, **ohne Anmeldung**. Wir freuen uns auf Ihre **Fragen**. [Offene Punkte in ROADMAP.md unter «Offene Fragen» notieren.]",
      ] },
    // ---- backup slides for questions. Never in the flow of the talk (arrows and clickers stop at «Ende»), only
    // reachable from the speaker notes: there they appear once «Ende» is reached, or earlier behind a safety switch,
    // and stay available until the notes reset (R). Not in the PDF.
    { id: 'warum', backup: true, title: 'Warum so viele Funktionen?', html: true, views: [fr({ f: [0, 1, 0], d: 3.6, yaw: -0.55, pitch: 0.06, shift: 0, door: 0, veil: 1, scrim: 0 })],
      notes: "Die Frage ist berechtigt. Unser Ziel ist nicht, Ablaufdaten zu verwalten, sondern dass **weniger Lebensmittel im Abfall** landen. Dafür braucht es drei Schritte. Erstens muss die App **wissen**, was im Kühlschrank ist. Deshalb gibt es drei Wege zu erfassen, damit es im Alltag schnell geht. Zweitens muss sie im richtigen Moment **erinnern**. Und drittens, das ist der entscheidende Punkt: Eine Erinnerung allein ändert nichts, wenn man **nicht weiss, was man damit machen soll**. Dann liegt der Spinat halt bis übermorgen im Kühlschrank und landet doch im Abfall. Darum die **Rezeptvorschläge**: Sie machen aus der Erinnerung eine konkrete Handlung. Gleichzeitig haben wir den Umfang **bewusst reduziert**. Das **Teilen mit der Familie** und den Screen **«Meine Wirkung» mit Statistiken** haben wir für den Prototyp **gestrichen**. Beides wäre spannend, aber für unsere zentrale Frage, ob die App hilft, weniger wegzuwerfen, nicht nötig." },
    { id: 'daten', backup: true, title: 'Was passiert mit den Daten?', html: true, views: [fr({ f: [0, 1, 0], d: 3.6, yaw: -0.2, pitch: 0.06, shift: 0, door: 0, veil: 1, scrim: 0 })],
      notes: "Wer fotografiert oder aufspricht, will wissen, was mit den Aufnahmen passiert. Sie dienen **nur der Auswertung** und werden danach **gelöscht**, **auf dem Handy und auf dem Server**, auch bei einem Fehler. **Gespeichert oder protokolliert wird nichts**. Ausgewertet wird **in der Schweiz**, mit **Apertus** über das **CSCS in Lugano**. [Für Fragen: Der Schlüssel für die KI liegt nie in der App, nur auf dem Server.]" },
  ];
  CH.forEach((c) => (c.el = $(`.ch[data-id="${c.id}"]`)));
  // the talk itself: every chapter up to «Ende»; the backup slides follow it
  const MAIN = CH.filter((c) => !c.backup).length, LAST = MAIN - 1;
  let backupOpen = false; // unlocked once «Ende» is reached (or by the safety switch in the notes), until the reset
  const chIndex = (id) => CH.findIndex((c) => c.id === id);
  const view = () => CH[S.ch].views[Math.min(S.step, CH[S.ch].views.length - 1)];

  // ---------------------------------------------------------------- the opening slide
  // An ordinary, tidy title slide in the style of an office slide show: white, a theme colour, system fonts, a footer
  // with a slide number. It is drawn twice from this one function: into the page (#ppt, letterboxed like a slide
  // show), and in thermal print as the head of the receipt on the fridge door (world.js), where the camera starts,
  // so the two line up: the title is the shop's name, the names line the address, the rule a dashed tear line.
  const PPT_FONT = "Aptos, Calibri, Carlito, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
  // H: the slide's height in its own units, 1080 for 16:9; 1200 fills a 16:10 screen (projectors in lecture halls).
  // The 16:9 layout then sits in the middle of a taller page, so it still lines up with the receipt's print
  function pptSlide(c, w, h, logo, thermal = false, H = 1080) {
    c.save(); c.transform(w / 1920, 0, 0, h / H, 0, 0);
    const col = (a, b) => (thermal ? b : a);
    if (!thermal) { c.fillStyle = '#ffffff'; c.fillRect(0, 0, 1920, H); }
    c.fillStyle = col('#2f8f5b', '#2a2a2a'); c.fillRect(0, 0, 1920, thermal ? 0 : 12); // a band of the theme colour along the top
    c.translate(0, (H - 1080) / 2);
    c.fillRect(150, 356, 10, 320);
    c.textBaseline = 'alphabetic'; c.textAlign = 'left';
    c.fillStyle = col('#1d2621', '#141414'); c.font = `600 168px ${PPT_FONT}`; c.fillText('Frugio', 196, 512);
    c.fillStyle = col('#3f4b44', '#262626'); c.font = `400 54px ${PPT_FONT}`; c.fillText('Verbrauchen, bevor es verdirbt.', 202, 604);
    c.fillStyle = col('#7a847e', '#3a3a3a'); c.font = `400 34px ${PPT_FONT}`; c.fillText('Projektvorstellung · Prototyp', 202, 660);
    if (logo) {
      const r = (logo.naturalHeight || 5) / (logo.naturalWidth || 4), lw = 300;
      if (thermal) c.filter = 'grayscale(1) contrast(1.15) brightness(0.78)';
      c.drawImage(logo, 1430 - lw / 2, 520 - (lw * r) / 2, lw, lw * r); c.filter = 'none';
    }
    c.fillStyle = col('#d8dedb', '#3a3a3a');
    if (thermal) for (let x = 150; x < 1770; x += 36) c.fillRect(x, 960, 20, 3); else c.fillRect(150, 960, 1620, 2);
    c.fillStyle = col('#6f7a74', '#2e2e2e'); c.font = `400 30px ${PPT_FONT}`; c.fillText('Samuel Matarese · Olivier Kistler · Jannis Jost · Nicolai Santucci', 150, 1014);
    c.textAlign = 'right'; c.fillText(thermal ? 'Bon 1' : '1', 1770, 1014);
    c.restore();
  }
  const pptCv = $('#ppt .col'), pptTh = $('#ppt .th'), pptSl = $('#ppt .sl');
  let pptLogo = null;
  const pptBox = { sw: 0, sh: 0 };
  // The slide follows the print on the receipt (world.js reports the print's four corners on the screen each frame
  // while the opening runs): a perspective transform puts the page's slide exactly onto it, so the two line up at
  // every moment of the hand-over, whenever the fades fall. At rest it is no transform at all (a sub-pixel one would
  // resample the slide and soften it)
  let slTr = null;
  function homography(s, d) { // the 3x3 matrix (h8 = 1) taking the 4 points s to d, or null
    const A = [];
    for (let i = 0; i < 4; i++) {
      const x = s[2 * i], y = s[2 * i + 1], u = d[2 * i], v = d[2 * i + 1];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    for (let c = 0; c < 8; c++) { // Gaussian elimination with partial pivoting
      let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
      if (Math.abs(A[p][c]) < 1e-12) return null;
      [A[c], A[p]] = [A[p], A[c]];
      for (let r = 0; r < 8; r++) { if (r === c) continue; const f = A[r][c] / A[c][c]; for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]; }
    }
    return [...A.map((row, i) => row[8] / A[i][i]), 1];
  }
  function introFollow(q) {
    let tr = 'none';
    if (q && pptBox.sw) {
      const { sw, sh } = pptBox, ch = (sw * 9) / 16, oy = (sh - ch) / 2, L = (innerWidth - sw) / 2, T0 = (innerHeight - sh) / 2;
      const src = [0, oy, sw, oy, sw, oy + ch, 0, oy + ch], dst = Array.from(q, (v, i) => v - (i % 2 ? T0 : L));
      let dev = 0; for (let i = 0; i < 8; i++) dev = Math.max(dev, Math.abs(dst[i] - src[i]));
      const h = dev > 0.35 && dst.every(Number.isFinite) ? homography(src, dst) : null;
      if (h) tr = `matrix3d(${[h[0], h[3], 0, h[6], h[1], h[4], 0, h[7], 0, 0, 1, 0, h[2], h[5], 0, h[8]].map((x) => +x.toPrecision(10)).join(',')})`;
    }
    if (tr !== slTr) { slTr = tr; pptSl.style.transform = tr === 'none' ? '' : tr; }
  }
  function pptFit() {
    // a 16:10 screen gets a 16:10 slide (as a slide show set up for the projector would be); anything else 16:9
    const a = innerWidth / innerHeight, H = a > 1.5 && a < 1.7 ? 1200 : 1080, r = 1920 / H;
    const sw = Math.min(innerWidth, innerHeight * r), sh = sw / r, dpr = Math.min(devicePixelRatio || 1, 2);
    pptBox.sw = sw; pptBox.sh = sh; slTr = null; // the 3D frames the receipt to this width; the follow transform is redone
    [pptCv, pptTh].forEach((cv) => { cv.style.width = `${sw}px`; cv.style.height = `${sh}px`; cv.width = Math.round(sw * dpr); cv.height = Math.round(sh * dpr); });
    pptSlide(pptCv.getContext('2d'), pptCv.width, pptCv.height, pptLogo, false, H);
    // the same slide as printed on the receipt: the colour drains into this before the camera moves
    const t = pptTh.getContext('2d'); t.fillStyle = '#f2efe8'; t.fillRect(0, 0, pptTh.width, pptTh.height);
    pptSlide(t, pptTh.width, pptTh.height, pptLogo, true, H);
  }
  { const im = new Image(); im.onload = () => { pptLogo = im; pptFit(); }; im.src = 'img/mascot.svg'; }
  addEventListener('resize', pptFit); pptFit();
  // on the slide the controls stay hidden, as in a slide show, and show while the mouse moves
  let mouseT = 0;
  addEventListener('pointermove', () => { document.body.classList.add('mouse'); clearTimeout(mouseT); mouseT = setTimeout(() => document.body.classList.remove('mouse'), 2000); });

  // ---------------------------------------------------------------- HUD & navigation
  const prog = $('#prog');
  // a quiet progress line, one segment per chapter: it only shows where the talk is (jumping goes through the notes)
  prog.innerHTML = CH.slice(0, MAIN).map(() => '<i><b></b></i>').join('');
  $('#next').onclick = () => next();
  $('#prev').onclick = () => prev();

  let hooksLeave = null;
  function go(ci, si, dir = 1) {
    ci = clamp(ci, 0, CH.length - 1);
    const c = CH[ci];
    si = clamp(si, 0, c.views.length - 1);
    const changed = ci !== S.ch || !go.did;
    if (changed && hooksLeave) { hooksLeave(); hooksLeave = null; }
    const prevStep = changed ? -1 : S.step;
    S.ch = ci; S.step = si; go.did = true;
    if (ci === LAST) backupOpen = true; // the end of the talk: the backup slides are ready for the questions
    if (S.proto && c.id !== 'prototyp') setProto(false);
    c.el.dataset.step = si;
    if (changed) c.el.scrollTop = 0; // phones: each chapter starts with the scene in view
    CH.forEach((x, i) => x.el.classList.toggle('on', i === ci));
    $$('[data-s]', c.el).forEach((el) => el.classList.toggle('vis', +el.dataset.s <= si));
    $$('#prog > i').forEach((b, i) => { b.querySelector('b').style.width = i < ci ? '100%' : i === ci ? `${((si + 1) / c.views.length) * 100}%` : '0%'; });
    $('#lbl').textContent = c.backup ? `Reserve · ${c.title}` : `${ci + 1} / ${MAIN} · ${c.title}`;
    { const nt = $('#notest'), txt = Array.isArray(c.notes) ? c.notes[Math.min(si, c.notes.length - 1)] : c.notes; // one text, or one per step
      nt.textContent = ''; // stage directions ([...]) on a line of their own
      txt.split(/(\[[^\]]*\])/).forEach((part) => { const t = part.trim(); if (!t) return; if (t[0] === '[') { const d = document.createElement('span'); d.className = 'dir'; d.textContent = t.slice(1, -1); nt.append(d); } else t.concat(' ').split(/(\*\*[^*]+\*\*)/).forEach((x) => { if (!x) return; if (x.startsWith('**')) { const k = document.createElement('strong'); k.className = 'kw'; k.textContent = x.slice(2, -2); nt.append(k); } else nt.append(x); }); }); } // **keywords** in bold
    const v = view();
    // the opening slide: gone at once when the camera starts to move; coming back, it returns once the camera is
    // home in the screen (index.html delays it). Without the 3D, or on the first call, there is nothing to wait for
    document.body.classList.toggle('ppt-now', !three || !go.pptSeen); go.pptSeen = true;
    document.body.classList.toggle('ppt', c.id === 'start' && !!v.intro);
    // the veil blurs the 3D behind it; hidden entirely when clear, so the browser stops re-blurring every frame
    $('#veil').classList.toggle('on', v.veil > 0);
    // leaving the opening slide, the text's dark gradient waits until the camera has backed away from the receipt
    $('#scrim').style.transitionDelay = c.id === 'start' && prevStep === 0 && si === 1 ? '1.6s' : '0s';
    $('#scrim').style.opacity = v.scrim;
    try { history.replaceState(null, '', `#${c.id}`); } catch (e) { /* sandboxed */ }
    const h = HOOKS[c.id];
    if (h) {
      if (changed && h.enter) h.enter();
      if (h.step) h.step(si, prevStep, dir);
      if (changed && h.leave) hooksLeave = h.leave;
    }
    notesSync();
  }
  // a chapter can take the «next» press itself (the timeline uses it to start playback before moving on)
  const next = () => { const c = CH[S.ch], h = HOOKS[c.id]; if (h && h.next && h.next()) return; if (S.step < c.views.length - 1) go(S.ch, S.step + 1); else if (S.ch < LAST) go(S.ch + 1, 0); }; // never on into the backup slides
  const prev = () => { if (S.step > 0) go(S.ch, S.step - 1, -1); else if (S.ch > 0 && !CH[S.ch].backup) go(S.ch - 1, CH[S.ch - 1].views.length - 1, -1); }; // a backup slide is left through the notes

  // ---------------------------------------------------------------- speaker notes in a separate tab (notes.html)
  // Both tabs talk over a BroadcastChannel (same origin only). This tab owns the state; the notes tab
  // only shows it and sends back the keys pressed there. The stopwatch starts with the first navigation key.
  const NAV_FWD = ['ArrowRight', 'ArrowDown', 'PageDown', ' '], NAV_BACK = ['ArrowLeft', 'ArrowUp', 'PageUp'];
  let watchStart = null; // epoch ms, null until the first navigation key
  // Presentation remotes (clickers): next and back send PageDown and PageUp (or the arrows), the blank button sends
  // «B» or «.» (PowerPoint's black screen), and the start button sends F5 and Escape in turn. Black: any key or a
  // click brings the slide back without stepping on, so a stray press never skips ahead.
  let blank = false;
  const blankEl = document.createElement('div'); blankEl.id = 'blank'; blankEl.setAttribute('aria-hidden', 'true');
  blankEl.addEventListener('click', () => setBlank(false)); document.body.append(blankEl);
  function setBlank(v) { if (blank === !!v) return; blank = !!v; blankEl.classList.toggle('on', blank); notesSync(); }
  const bc = 'BroadcastChannel' in window ? new BroadcastChannel('frugio-notes') : null;
  const notesState = () => ({
    type: 'state', ch: S.ch, step: S.step, startedAt: watchStart, proto: !!S.proto, blank, backupOpen, main: MAIN,
    live: three && three.live && three.live.ready() ? { w: three.live.size[0], h: three.live.size[1], path: three.live.path() } : null,
    presenters: PRESENTERS,
    chapters: CH.map((c) => ({ id: c.id, title: c.title, time: c.time || null, notes: c.notes, steps: c.views.length, by: c.by || null, pdf: c.pdf || null, backup: !!c.backup })),
  });
  const notesSync = () => { if (bc) try { bc.postMessage(notesState()); } catch (e) { /* closed */ } };
  function navKey(k) {
    const fwd = NAV_FWD.includes(k), back = NAV_BACK.includes(k);
    if (S.proto && (fwd || back || k === 'Home' || k === 'End')) { protoNudge(); return true; } // the slides stand still while the app is operated
    if ((fwd || back) && watchStart === null) watchStart = Date.now();
    if (fwd) next();
    else if (back) prev();
    else if (k === 'Home') go(0, 0);
    else if (k === 'End') go(LAST, 0);
    else return false;
    notesSync();
    return true;
  }
  if (bc) bc.onmessage = (e) => {
    const m = e.data || {};
    if (m.type === 'hello') notesSync();
    else if (m.type === 'key') { if (blank) setBlank(false); else navKey(m.key); }
    else if (m.type === 'blank') setBlank(!blank);
    else if (m.type === 'backup-unlock') { backupOpen = true; notesSync(); }
    else if (m.type === 'goto' && Number.isInteger(m.ch) && Number.isInteger(m.step) && (!CH[m.ch] || !CH[m.ch].backup || backupOpen || SNAP)) go(m.ch, m.step, m.ch > S.ch || (m.ch === S.ch && m.step >= S.step) ? 1 : -1);
    else if (m.type === 'reset') { watchStart = null; if (CH[S.ch].backup) go(LAST, 0); backupOpen = false; notesSync(); } // a new run of the talk
    else if (m.type === 'proto') setProto(!S.proto);
    else if (m.type === 'mirror' && m.ev && mirror) { logEv(m.ev); mirror.replay(m.ev); }
    else if (m.type === 'mirror-sync') { try { bc.postMessage({ type: 'mirror-log', id: m.id, start: liveLog.start, list: liveLog.list }); } catch (e) { /* closed */ } }
    else if (m.type === 'mirror-reset' && three && three.live) three.live.reload();
  };

  // ---------------------------------------------------------------- operating the live prototype
  // In the prototype chapter «I» (or the button on the slide, or «I» in the notes) switches to operating the app:
  // scrolling, swiping and the arrow keys then only act on the app, never on the slides. «I» or Escape ends it, and
  // so does leaving the chapter from the notes.
  function setProto(on) {
    if (on && (CH[S.ch].id !== 'prototyp' || !document.body.classList.contains('live-ok'))) return;
    S.proto = !!on;
    document.body.classList.toggle('proto', S.proto);
    const b = $('#protobtn'); if (b) b.setAttribute('aria-pressed', String(S.proto));
    if (S.proto) { S.pointer.x = 0; S.pointer.y = 0; } // the camera holds still while the app is operated
    notesSync();
  }
  $('#protobtn').addEventListener('click', (e) => { e.currentTarget.blur(); setProto(!S.proto); });
  let nudgeT = 0;
  function protoNudge() { const el = $('#protobadge'); el.classList.remove('nudge'); void el.offsetWidth; el.classList.add('nudge'); clearTimeout(nudgeT); nudgeT = setTimeout(() => el.classList.remove('nudge'), 700); }
  // the speaker notes show a second copy of the app; taps there are replayed here (and the other way round), with a
  // virtual pointer over the phone, see mirror.js
  // Everything the phone's copy went through since it last started (its own input, the notes' input replayed here,
  // the screens the chapters opened) is kept, so a notes window opened later can replay it and catch up: it starts
  // with a fresh copy of the app, and live mirroring alone would leave it on the start state.
  let mirror = null;
  const liveLog = { start: null, list: [] };
  const logEv = (e) => { if (e && e.t !== 'move' && e.t !== 'leave' && liveLog.list.length < 5000) liveLog.list.push({ ...e, at: performance.now() }); };
  function liveEvent(kind, path) {
    if (kind === 'ready' && !mirror && bc && window.FrugioMirror && three && three.live) {
      mirror = window.FrugioMirror({ frame: three.live.frame, overlay: three.live.box, send: (ev) => { logEv(ev); try { bc.postMessage({ type: 'mirror', ev }); } catch (e) { /* closed */ } } });
    }
    if (kind === 'ready') { liveLog.start = three && three.live ? three.live.path() : null; liveLog.list = []; } // a fresh copy: nothing to catch up on
    if (kind === 'ready' && mirror) { mirror.reset(); mirror.attach(); }
    // the phone's copy stopped answering and starts again (world.js watchdog): out of operating mode, and the notes'
    // copy starts afresh with it, so both begin from the same demo data again
    if (kind === 'lost') { if (S.proto) setProto(false); if (bc) try { bc.postMessage({ type: 'live-restart' }); } catch (e) { /* closed */ } }
    if (kind === 'nav') liveLog.list.push({ t: 'nav', path, at: performance.now() });
    if (kind === 'nav' && bc) try { bc.postMessage({ type: 'live-nav', path }); } catch (e) { /* closed */ }
    notesSync();
  }
  function openNotes() {
    let w = null;
    if (bc) try { w = window.open('notes.html', 'frugio-notes'); } catch (e) { /* sandboxed */ }
    if (!w) $('#notes').classList.toggle('show'); // no popup possible (e.g. as artifact): inline notes instead
  }

  const typing = (t) => t && (t.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(t.tagName));
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (typing(e.target)) { if (e.key === 'Escape') e.target.blur(); return; }
    const k = e.key;
    if (k === 'F5') { e.preventDefault(); if (!document.fullscreenElement) try { document.documentElement.requestFullscreen(); } catch (er) { /* not allowed */ } return; } // the clicker's start button: full screen, never a reload
    if (blank) { if (!['Shift', 'Control', 'Alt', 'Meta'].includes(k)) { e.preventDefault(); setBlank(false); } return; }
    if (k === 'b' || k === 'B' || k === '.') { setBlank(true); return; }
    if (k === 'i' || k === 'I') { setProto(!S.proto); return; }
    if (k === 'Escape' && S.proto) { setProto(false); return; }
    if (NAV_FWD.includes(k) || NAV_BACK.includes(k)) { e.preventDefault(); navKey(k); }
    else if (k === 'Home' || k === 'End') navKey(k);
    else if (k === 'n') openNotes();
    else if (k === 'N') $('#notes').classList.toggle('show');
    else if (k === 'f' || k === 'F') { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch (er) { /* not allowed */ } }
  });
  let wheelAcc = 0, wheelLock = 0;
  addEventListener('wheel', (e) => {
    if (innerWidth <= 820 || S.proto) return;
    for (let n = e.target; n && n !== document.body; n = n.parentElement) {
      if (n.scrollHeight > n.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(n).overflowY)) {
        if ((e.deltaY > 0 && n.scrollTop + n.clientHeight < n.scrollHeight - 1) || (e.deltaY < 0 && n.scrollTop > 0)) return;
      }
    }
    const now = performance.now();
    if (now < wheelLock) return;
    wheelAcc += e.deltaY;
    if (Math.abs(wheelAcc) > 70) { wheelAcc > 0 ? next() : prev(); wheelAcc = 0; wheelLock = now + 850; }
  }, { passive: true });
  let tx = 0, ty = 0;
  addEventListener('touchstart', (e) => { tx = e.touches[0].clientX; ty = e.touches[0].clientY; }, { passive: true });
  addEventListener('touchend', (e) => {
    if (S.proto || e.target.closest('input[type=range]')) return;
    const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) dx < 0 ? next() : prev();
  }, { passive: true });
  // the review phone (360 x 740, a real phone's proportions) is scaled as a whole to fit, like a photo of a phone,
  // so its app layout stays that of a real screen: up to 74 % of the height (620 px on phones), 86 % of the width
  const fitPhone = () => document.documentElement.style.setProperty('--pz', Math.min(1, (innerWidth <= 820 ? 620 : 0.74 * innerHeight) / 740, 0.86 * innerWidth / 360).toFixed(3));
  addEventListener('resize', fitPhone); fitPhone();
  addEventListener('pointermove', (e) => { if (S.proto) return; S.pointer.x = (e.clientX / innerWidth) * 2 - 1; S.pointer.y = (e.clientY / innerHeight) * 2 - 1; });

  // ---------------------------------------------------------------- chapter hooks
  let runId = 0;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const HOOKS = {};

  // Problem: count up
  HOOKS.problem = {
    enter() {
      const el = $('#cnt1'), t0 = performance.now();
      const tick = (t) => { const k = ease(clamp((t - t0) / 1600, 0, 1)); el.textContent = (2.8 * k).toFixed(1).replace('.', ','); if (k < 1 && S.ch === chIndex('problem')) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    },
  };

  // Photo: receipt scan with streamed JSON
  const RECEIPT = [
    // [line, price, recognised product (null = no food), 3D model in the kitchen]
    ['RINDSHACKFL. 500G', '7.95', { name: 'Rindshackfleisch 500 g', quantity: 1, category: 'meat', storageLocation: 'fridge' }, 'hack'],
    ['RAHMJOG. NAT. 180G 2x1.40', '2.80', { name: 'Rahmjoghurt Nature', quantity: 2, category: 'dairy', storageLocation: 'fridge' }, 'yogurt2'],
    ['VOLLMILCH UHT 1L', '1.65', { name: 'Vollmilch UHT 1 l', quantity: 1, category: 'dairy', storageLocation: 'pantry' }, 'milk'],
    ['RUEBLI 1KG', '2.20', { name: 'Rüebli 1 kg', quantity: 1, category: 'vegetables', storageLocation: 'fridge' }, 'carrots'],
    ['AKT. -20% RUEBLI', '-0.44', null],
    ['GALA AEPFEL 4ST', '3.90', { name: 'Gala-Äpfel', quantity: 4, category: 'fruit', storageLocation: 'pantry' }, 'apples'],
    ['SPAGHETTI 500G', '1.85', { name: 'Spaghetti 500 g', quantity: 1, category: 'other', storageLocation: 'pantry' }, 'spaghetti'],
    ['ABWASCHMITTEL 500ML', '2.95', null],
    ['TRAGTASCHE', '0.50', null],
  ];
  const ILL = { meat: 'ill-minced-meat', dairy: 'ill-yoghurt', vegetables: 'ill-carrots', fruit: 'ill-apple', other: 'ill-box' };
  const illFor = (p) => `img/${/milch/i.test(p.name) ? 'ill-milk' : /spinat/i.test(p.name) ? 'ill-spinach' : /toast/i.test(p.name) ? 'ill-toast' : /poulet/i.test(p.name) ? 'ill-chicken' : ILL[p.category] || 'ill-box'}.svg`;
  // what Frugio read, as a person would say it (the slide shows no JSON)
  const jsonHead = 'Erkannt:\n';
  const jsonTail = '\nWeggelassen: Abwaschmittel, Tragtasche';
  const jsonItem = (o) => `✓ ${o.name}${o.quantity > 1 ? `, ${o.quantity} Stk.` : ''} · ${LOC_DE[o.storageLocation]}\n`;
  const hlJson = (s) => esc(s).replace(/✓/g, '<span class="s">✓</span>').replace(/^(Erkannt:|Weggelassen:)/gm, '<span class="c">$1</span>');
  const foto = { target: '', shown: 0, t0: 0, done: false };
  function fotoReset() {
    $('#rlines').innerHTML = RECEIPT.map((r, i) => `<div class="rl" data-i="${i}"><span>${esc(r[0])}</span><span>${esc(r[1])}</span></div>`).join('');
    $('#json').innerHTML = '<span class="caret"></span>';
    $('#pcards').innerHTML = '';
    $('#rtimer').textContent = '0.0 s';
    $('#st-time').textContent = '0.0 s';
    $('#beam').style.cssText = 'opacity:0;top:0;transition:none';
    $('#rcpt').classList.remove('flat');
    $('#aip').classList.remove('busy');
    Object.assign(foto, { target: '', shown: 0, done: false });
    Object.assign(S.scan, { on: false, done: false, state: RECEIPT.map(() => 0), rev: S.scan.rev + 1 });
  }
  const scan3D = () => !!(three && three.scanLines && three.scanLines.length === RECEIPT.length);
  function fotoType() {
    if (S.ch !== chIndex('foto')) return;
    if (foto.shown < foto.target.length) {
      foto.shown = Math.min(foto.target.length, foto.shown + 4);
      const pre = $('#json');
      pre.innerHTML = hlJson(foto.target.slice(0, foto.shown)) + (foto.done && foto.shown >= foto.target.length ? '' : '<span class="caret"></span>');
      pre.scrollTop = pre.scrollHeight;
    }
    // stills: a slow renderer's time would mislead
    if (!foto.done) { const s = SNAP ? '4.7 s' : ((performance.now() - foto.t0) / 1000).toFixed(1) + ' s'; $('#rtimer').textContent = s; $('#st-time').textContent = s; }
    if (!foto.done || foto.shown < foto.target.length) requestAnimationFrame(fotoType);
    else $('#json').innerHTML = hlJson(foto.target);
  }
  async function fotoScan() {
    const id = ++runId;
    fotoReset();
    $('#rcpt').classList.add('flat');
    $('#aip').classList.add('busy');
    foto.t0 = performance.now();
    foto.target = jsonHead;
    requestAnimationFrame(fotoType);
    await wait(500);
    const rc = $('#rcpt'), beam = $('#beam');
    const lines = $$('.rl[data-i]', rc);
    const dur = reduce ? 1200 : 4200;
    beam.style.cssText = `opacity:1;top:-30px;transition:top ${dur}ms linear`;
    requestAnimationFrame(() => (beam.style.top = rc.clientHeight + 'px'));
    const tStart = performance.now(), in3D = scan3D();
    // in the kitchen the beam runs over the 3D receipt (world.js), timed from the same start
    Object.assign(S.scan, { on: true, t0: tStart, dur, done: false });
    for (const ln of lines) {
      const i = +ln.dataset.i, at = (in3D ? three.scanLines[i] : (ln.offsetTop + 10) / rc.clientHeight) * dur;
      await wait(Math.max(0, at - (performance.now() - tStart)));
      if (id !== runId) return;
      const r = RECEIPT[i];
      if (r[2]) { ln.classList.add('hit'); foto.target += jsonItem(r[2]); } else ln.classList.add('skip');
      S.scan.state[i] = r[2] ? 1 : 2; S.scan.rev++;
    }
    await wait(500);
    if (id !== runId) return;
    Object.assign(S.scan, { on: false, done: true, rev: S.scan.rev + 1 });
    foto.target = foto.target.replace(/,\n$/, '\n') + jsonTail;
    foto.done = true;
    beam.style.opacity = 0;
    $('#aip').classList.remove('busy');
    const fi = chIndex('foto');
    // (not in stills: the picture of this step shows the finished scan, the next step has its own)
    if (S.step < 2 && !SNAP) setTimeout(() => { if (id === runId && S.ch === fi && S.step === 1) go(fi, 2); }, 900);
  }
  function fotoCards() {
    $('#pcards').innerHTML = RECEIPT.filter((r) => r[2]).map((r) => r[2]).sort((a, b) => isCritical(b.category) - isCritical(a.category))
      .map((p) => `<div class="pc ${isCritical(p.category) ? 'crit' : ''}"><img src="${illFor(p)}" alt=""><div><b>${esc(p.name)}${p.quantity > 1 ? `, ${p.quantity} Stk.` : ''}</b><span>${CAT_DE[p.category]} · ${LOC_DE[p.storageLocation]}</span></div>${isCritical(p.category) ? '<span class="warn" title="Heikles Lebensmittel">⚠</span>' : ''}</div>`).join('');
  }
  function fotoFinish() {
    runId++;
    $('#rcpt').classList.add('flat');
    $$('.rl[data-i]').forEach((ln) => ln.classList.add(RECEIPT[+ln.dataset.i][2] ? 'hit' : 'skip'));
    Object.assign(S.scan, { on: false, done: true, state: RECEIPT.map((r) => (r[2] ? 1 : 2)), rev: S.scan.rev + 1 });
    if (!foto.done) {
      const t = foto.t0 ? ((performance.now() - foto.t0) / 1000).toFixed(1) : '4.7';
      $('#rtimer').textContent = $('#st-time').textContent = t + ' s';
    }
    foto.target = jsonHead + RECEIPT.filter((r) => r[2]).map((r) => jsonItem(r[2])).join('').replace(/,\n$/, '\n') + jsonTail;
    foto.shown = foto.target.length; foto.done = true;
    $('#json').innerHTML = hlJson(foto.target);
    $('#beam').style.opacity = 0;
    $('#aip').classList.remove('busy');
  }
  HOOKS.foto = {
    enter: fotoReset,
    step(s, p) {
      if (s === 1 && p !== 2) fotoScan();
      if (s === 1 && p === 2) { /* keep finished state */ }
      if (s === 2) { if (!foto.done) fotoFinish(); fotoCards(); }
    },
    leave() { runId++; },
  };

  // Voice: Swiss German sentence, waveform, entity mapping
  const SENT = [['Ich'], ['ha'], ['grad'], ['zwei', 'c'], ['Joghurt,', 'c'], ['Pouletbrüstli,', 'c'], ['es', 'n'], ['Kilo', 'n'], ['Rüebli', 'n'], ['und'], ['vier', 'n'], ['Öpfel', 'n'], ['poschtet.', 'v']];
  const VMAP = [
    ['zwei Joghurt', 'Rahmjoghurt, 2 Stk.', 'Milchprodukte · Kühlschrank · heikel'],
    ['Pouletbrüstli', 'Pouletbrust, 1 Stk.', 'Fleisch & Geflügel · Kühlschrank · heikel'],
    ['es Kilo Rüebli', 'Rüebli 1 kg', 'Gemüse · Kühlschrank'],
    ['vier Öpfel', 'Äpfel, 4 Stk.', 'Früchte · Vorrat'],
  ];
  const voice = { t0: 0, times: [], end: 0, raf: 0 };
  function voiceSetup() {
    let t = 0.5;
    voice.times = SENT.map(([w]) => { const s = t; t += 0.2 + w.length * 0.045; return [s, t]; });
    voice.end = t; voice.words = null;
    $('#trans').innerHTML = SENT.map(([w, e], i) => `<span class="w" data-i="${i}" data-e="${e || ''}">${[...w].map((ch) => `<span class="l">${esc(ch)}</span>`).join('')}</span>`).join(' ');
    $('#vmap').innerHTML = VMAP.map(([q, n, m]) => `<div class="mp"><q>${esc(q)}</q><span class="ar">→</span><div><b>${esc(n)}</b><span>${esc(m)}</span></div></div>`).join('') + '<p class="small" style="margin:4px 2px 0">«poschtet» heisst «eingekauft». Gelernt hat das niemand von Hand, das Sprachmodell kennt es.</p>';
  }
  function voicePlay() { voice.t0 = performance.now(); $$('#trans .w').forEach((w) => { w.classList.remove('said', 'ent', 'crit'); w.style.setProperty('--a', 0); w.querySelectorAll('.l').forEach((l) => { l.style.setProperty('--q', 0); l._q = undefined; }); w._p = w._a = undefined; }); cancelAnimationFrame(voice.raf); voice.raf = requestAnimationFrame(voiceLoop); }
  function voiceLoop(now) {
    if (S.ch !== chIndex('sprache')) return;
    const t = (now - voice.t0) / 1000;
    const words = voice.words || (voice.words = $$('#trans .w')); // looked up once per build, not every frame
    let active = -1;
    // lyrics-style karaoke: each word fills from left to right while it is spoken; the current one grows a little,
    // lifts and glows, then settles fully lit
    voice.times.forEach(([a, b], i) => {
      const p = S.step >= 1 ? 1 : Math.min(1, Math.max(0, (t - a) / (b - a))), on = t >= a && t < b;
      if (on) active = i;
      if (t >= a) words[i].classList.add('said');
      // synced-lyrics style: the fill sweeps across the word letter by letter, each letter lifts a little as the fill
      // reaches it; finished words stay lit and raised, the spoken one glows faintly
      const w = words[i], ps = p.toFixed(3), as = on ? '1' : '0';
      if (w._a !== as) { w._a = as; w.style.setProperty('--a', as); }
      if (w._p !== ps) {
        w._p = ps;
        const ls = w._ls || (w._ls = [...w.querySelectorAll('.l')]), n = ls.length;
        ls.forEach((l, j) => { const q = Math.min(1, Math.max(0, p * n - j)), qe = (q * q * (3 - 2 * q)).toFixed(3); if (l._q !== qe) { l._q = qe; l.style.setProperty('--q', qe); } });
      }
    });
    if (S.step >= 1 || t > voice.end + 0.4) words.forEach((w) => { if (w.dataset.e === 'c' || w.dataset.e === 'n') w.classList.add('ent', ...(w.dataset.e === 'c' ? ['crit'] : [])); });
    drawWave(t, active >= 0 ? active : null);
    voice.raf = requestAnimationFrame(voiceLoop);
  }
  function drawWave(t, active) {
    const c = $('#wave'), dpr = Math.min(2, devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight;
    if (!W) return;
    if (c.width !== W * dpr) { c.width = W * dpr; c.height = H * dpr; }
    const g = c.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, W, H);
    const N = Math.max(24, Math.floor(W / 9)), bw = W / N;
    const speaking = active !== null;
    for (let i = 0; i < N; i++) {
      const x = i / (N - 1), center = Math.exp(-((x - 0.5) ** 2) / 0.08);
      const syl = speaking ? 0.35 + 0.65 * Math.abs(Math.sin(t * 13 + i * 0.55 + active * 1.7)) * (0.6 + 0.4 * Math.sin(t * 7.3 + i * 1.31)) : 0.04 + 0.03 * Math.sin(t * 2 + i);
      const a = Math.max(0.03, syl * center);
      const h = a * H * 0.82;
      const gr = g.createLinearGradient(0, H / 2 - h / 2, 0, H / 2 + h / 2);
      gr.addColorStop(0, 'rgba(95,174,125,0.15)'); gr.addColorStop(0.5, speaking ? '#8fe0ad' : '#5fae7d'); gr.addColorStop(1, 'rgba(95,174,125,0.15)');
      g.fillStyle = gr;
      const r = Math.min(bw * 0.3, 4);
      const x0 = i * bw + bw * 0.22, w0 = bw * 0.56;
      g.beginPath(); g.roundRect ? g.roundRect(x0, H / 2 - h / 2, w0, h, r) : g.rect(x0, H / 2 - h / 2, w0, h); g.fill();
    }
  }
  HOOKS.sprache = {
    enter() { voiceSetup(); voicePlay(); },
    step(s) { if (s >= 1) $$('#trans .w').forEach((w) => { w.classList.add('said'); w.style.setProperty('--a', 0); w._p = '1.000'; w.querySelectorAll('.l').forEach((l) => { l.style.setProperty('--q', 1); l._q = '1.000'; }); }); },
    leave() { cancelAnimationFrame(voice.raf); },
  };
  $('#replay').onclick = () => { if (S.step > 0) go(chIndex('sprache'), 0); voicePlay(); };

  // Review: the app's review screen, interactive
  const shelf = (cat, loc) => (SHELF[cat] && SHELF[cat][loc]) || [7, 'bestBefore'];
  const REVIEW = RECEIPT.filter((r) => r[2]).map((r, i) => ({ ...r[2], key: 'r' + i }));
  // the same products as 3D models in the kitchen; the review decides which of them are put away
  const PURCHASE = RECEIPT.filter((r) => r[2]).map((r, i) => ({ key: 'r' + i, name: r[2].name, cat: r[2].category, loc: r[2].storageLocation, model: r[3] }));
  const keepSync = () => (S.buyKeep = new Set(review.map((p) => p.key)));
  const EXTRA = [{ name: 'Eier, 6 Stk.', quantity: 1, category: 'dairy', storageLocation: 'fridge' }, { name: 'Blattspinat 200 g', quantity: 1, category: 'vegetables', storageLocation: 'fridge' }, { name: 'Toastbrot', quantity: 1, category: 'other', storageLocation: 'pantry', days: 4 }];
  let review = [], extraI = 0;
  function itemHtml(p) {
    const [d0, type] = p.days ? [p.days, 'bestBefore'] : shelf(p.category, p.storageLocation);
    const crit = isCritical(p.category);
    const name = p.name + (p.quantity > 1 ? `, ${p.quantity} Stk.` : '');
    return `<div class="it ${crit ? 'crit' : ''}" data-k="${p.key}"><img src="${illFor(p)}" alt=""><div><div class="nm" contenteditable="true" spellcheck="false">${esc(name)}</div><div class="mt">${CAT_DE[p.category]} · ${LOC_DE[p.storageLocation]}</div><div class="dt">${type === 'useBy' ? 'Zu verbrauchen bis' : 'Mindestens haltbar bis'} ${fmtDay(d0)} <span class="chip">Schätzung</span></div>${crit ? '<div class="chk">⚠ Bitte das Datum auf der Packung prüfen.</div>' : ''}</div><button class="del" aria-label="Löschen"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></button></div>`;
  }
  function reviewRender() {
    const crit = review.filter((p) => isCritical(p.category)), rest = review.filter((p) => !isCritical(p.category));
    keepSync();
    $('#rlist').innerHTML = `<div class="app-sec w">⚠ Datum prüfen · ${crit.length} Artikel</div>${crit.map(itemHtml).join('')}<div class="app-sec">Datum geschätzt · ${rest.length} Artikel</div>${rest.map(itemHtml).join('')}`;
    reviewCount();
  }
  const reviewCount = () => ($('#rsave').textContent = `${review.length} Artikel hinzufügen`);
  $('#rlist').addEventListener('click', (e) => {
    const b = e.target.closest('.del'); if (!b) return;
    const it = b.closest('.it'); it.classList.add('gone');
    review = review.filter((p) => p.key !== it.dataset.k);
    keepSync();
    reviewCount();
    setTimeout(reviewRender, 420);
  });
  $('#radd').onclick = () => { const x = EXTRA[extraI++ % EXTRA.length]; review.push({ ...x, key: 'x' + extraI }); reviewRender(); const el = $(`[data-k="x${extraI}"]`); if (el) { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); el.animate([{ background: '#e2efe6' }, { background: '#fff' }], 1200); } };
  // saving the review puts the purchase away: the next step opens the fridge and the products fly to their places
  const savedCount = () => ($('#saved-n').textContent = PURCHASE.filter((p) => S.buyKeep.has(p.key)).length);
  $('#rsave').onclick = () => {
    const t = $('#rtoast'), pi = chIndex('pruefen');
    t.textContent = `${review.length} Artikel gespeichert.`; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2200);
    savedCount();
    setTimeout(() => { if (S.ch === pi && S.step < 2) go(pi, 2); }, 700);
  };
  HOOKS.pruefen = { step(s) { if (s === 2) savedCount(); } };
  review = REVIEW.slice(); reviewRender();

  // Rule: category chips drive the 3D highlight
  const CATS = ['meat', 'fish', 'dairy', 'readyMeals', 'vegetables', 'fruit', 'sauces', 'drinks', 'other'];
  $('#cats').innerHTML = CATS.map((c) => `<button class="cat ${isCritical(c) ? 'crit' : ''}" data-c="${c}">${CAT_DE[c]}</button>`).join('');
  function ruleSet(c) {
    S.ruleCat = c;
    $$('#cats .cat').forEach((b) => b.classList.toggle('sel', c !== 'crit' && b.dataset.c === c));
    $('#verdict').innerHTML = c === 'crit' ? 'heikel: Fleisch, Fisch, Milchprodukte, Fertiggerichte' : `isCritical({ category: '${c}' }) → <b class="${isCritical(c) ? '' : 'no'}">${isCritical(c)}</b>`;
  }
  $('#cats').addEventListener('click', (e) => { const b = e.target.closest('.cat'); if (b) ruleSet(S.ruleCat === b.dataset.c ? 'crit' : b.dataset.c); });
  HOOKS.regel = { enter() { ruleSet('crit'); } };

  // Time machine
  const tr = $('#trange');
  const REMIND = 0.75; // 18:00 as a fraction of the day
  const left = (p) => p.days - Math.floor(S.day + 1e-6);
  // the household eats on its own while time runs (day + time of the meal): the reminded chicken that evening, the
  // salmon the next day, and so on. What nobody eats in time is left to spoil (spinach, yoghurt, carrots).
  const AUTO_EAT = { poulet: 0.8, lachs: 1.8, milch: 2.3, reste: 2.55, eier: 3.33, tomaten: 4.8, aepfel: 6.45 };
  function autoEat() {
    PRODUCTS.forEach((p) => {
      const t = AUTO_EAT[p.id]; if (t === undefined) return;
      if (S.day >= t && !p.out) { p.out = 'eaten'; p.autoOut = true; S.eaten++; }
      else if (S.day < t && p.autoOut) { p.out = null; p.autoOut = false; S.eaten--; } // scrubbed back: it is back in the fridge
    });
  }
  function timeUI() {
    autoEat();
    const d = Math.floor(S.day + 1e-6), mins = Math.floor((((S.day % 1) + 1) % 1) * 24 * 60 + 1e-3);
    const clock = `${String(Math.floor(mins / 60) % 24).padStart(2, '0')}:${String(Math.floor(mins / 15) * 15 % 60).padStart(2, '0')}`;
    const html = `${fmtDay(d)}<span>${d === 0 ? 'Heute' : d === 1 ? 'Morgen' : `in ${d} Tagen`} · ${clock}</span>`;
    if (html !== timeUI.html) { timeUI.html = html; $('#tday').innerHTML = html; }
    tr.value = S.day; tr.style.setProperty('--p', (S.day / 10) * 100 + '%');
    $('#seaten').textContent = S.eaten; $('#sbin').textContent = S.binned;
    $('#sleft').textContent = PRODUCTS.filter((p) => !p.out).length;
    // the reminder comes every day at 18:00 (the chapter opens at 18:00 on day 0)
    const r = Math.floor(S.day - REMIND + 1e-6);
    if (r !== timeUI.last) { timeUI.last = r; if (r >= 0) notify(); }
  }
  let notifT = 0, notifIn = 0;
  function notify() {
    if (S.ch !== chIndex('zeit')) return;
    const today = PRODUCTS.filter((p) => !p.out && left(p) === 0), tom = PRODUCTS.filter((p) => !p.out && left(p) === 1);
    if (!today.length && !tom.length) return;
    const parts = [];
    if (today.length) parts.push(`Heute: ${today.map((p) => p.name).join(', ')}`);
    if (tom.length) parts.push(`Morgen: ${tom.map((p) => p.name).join(', ')}`);
    const text = parts.join('. ') + '.', n = $('#notif');
    // every new reminder drops in from the top, like the first one: a visible one slides out quickly first
    clearTimeout(notifT); clearTimeout(notifIn);
    const show = () => { $('#notift').textContent = text; n.classList.remove('out'); void n.offsetWidth; n.classList.add('show'); if (!SNAP) notifT = setTimeout(() => n.classList.remove('show'), 3400); }; // stills keep it in the picture
    if (n.classList.contains('show')) { n.classList.add('out'); n.classList.remove('show'); notifIn = setTimeout(show, 240); } else show();
  }
  tr.addEventListener('input', () => { S.day = +tr.value; S.playing = false; playIcon(); timeUI(); });
  const playIcon = () => ($('#tplayi').innerHTML = S.playing ? '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>' : '<path d="M7 4l13 8-13 8z"/>');
  $('#tplay').onclick = () => { if (S.day >= 10) S.day = REMIND; S.playing = !S.playing; playIcon(); };
  function resetTime() { S.day = REMIND; S.playing = false; S.eaten = 0; S.binned = 0; S.open = null; PRODUCTS.forEach((p) => { p.out = null; p.autoOut = false; p.outT = 0; }); timeUI.last = -2; playIcon(); }
  HOOKS.zeit = { next() { if (S.playing || S.day >= 10) return false; S.playing = true; playIcon(); return true; }, enter() { resetTime(); timeUI(); setTimeout(notify, 900); }, leave() { resetTime(); clearTimeout(notifIn); $('#notif').classList.remove('show', 'out'); } };

  // Prototype screens
  const SCREENS = [['home', 'Home', 'Was muss heute weg?'], ['fridge', 'Kühlschrank', 'Wo liegt was?'], ['review', 'Prüfen', 'Stimmt das so?'], ['voice', 'Sprechen', 'Was habe ich eingekauft?'], ['recipes', 'Rezepte', 'Was koche ich damit?']];
  $('#screens').innerHTML = SCREENS.map(([, t, d], i) => `<div class="sc" data-i="${i}"><i>0${i + 1}</i><div><b>${esc(t)}</b><span>${esc(d)}</span></div></div>`).join('');
  HOOKS.prototyp = { step(s) { S.screen = s; $$('#screens .sc').forEach((el, i) => el.classList.toggle('cur', i === s)); } };
  $('#screens').addEventListener('click', (e) => { const sc = e.target.closest('.sc'); if (sc) go(chIndex('prototyp'), +sc.dataset.i); });

  // Daten: the photo that dissolves once the products are read
  let burnRaf = 0;
  function burnStart() {
    const c = $('#burn'), dpr = Math.min(2, devicePixelRatio || 1);
    const W = c.clientWidth, H = c.clientHeight; if (!W) return;
    c.width = W * dpr; c.height = H * dpr;
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const z = H / 120, pw = 64 * z, ph = 96 * z, ox = W / 2 - pw / 2, oy = H / 2 - ph / 2 + 4 * z; // drawn for 120 px, scaled to the canvas
    const pts = [];
    for (let v = 0; v < 96; v += 3) for (let u = 0; u < 64; u += 3) {
      const line = v > 10 && v < 86 && (v % 9 < 3) && u > 6 && u < 58 && ((u * 7 + v * 3) % 11) > 2, x = u * z, y = v * z;
      pts.push({ x: ox + x, y: oy + y, c: line ? '#3b3a35' : '#f2efe6', vx: 0, vy: 0, k: (pw - x) / pw * 0.5 + (y / ph) * 0.5 + Math.random() * 0.25 });
    }
    const t0 = performance.now();
    const loop = (now) => {
      if (S.ch !== chIndex('daten')) return;
      const t = SNAP ? 2.4 : ((now - t0) / 1000) % 4.6; // stills: the photo half dissolved
      g.clearRect(0, 0, W, H);
      const prog = clamp((t - 1.3) / 2.2, 0, 1.4);
      for (const p of pts) {
        const k = clamp((prog - p.k * 0.9) * 3, 0, 1);
        const dx = k * k * (40 + p.k * 50) * z, dy = -k * k * (34 + p.k * 30) * z;
        g.globalAlpha = 1 - k;
        g.fillStyle = k > 0.05 ? (k < 0.5 ? '#eaa53f' : '#5fae7d') : p.c;
        g.fillRect(p.x + dx, p.y + dy, (2.4 - k * 1.4) * z, (2.4 - k * 1.4) * z);
      }
      g.globalAlpha = 1;
      burnRaf = requestAnimationFrame(loop);
    };
    cancelAnimationFrame(burnRaf); burnRaf = requestAnimationFrame(loop);
  }
  HOOKS.daten = { enter() { setTimeout(burnStart, 50); }, leave() { cancelAnimationFrame(burnRaf); } };

  // ---------------------------------------------------------------- tags (HTML labels anchored in 3D)
  const tagsEl = $('#tags');
  PRODUCTS.forEach((p) => {
    const el = document.createElement('div');
    el.className = 'tag';
    el.innerHTML = '<div class="pill"><i></i><span class="n"></span><em></em></div><div class="acts"><button class="eat">Gegessen</button><button class="bin">Weggeworfen</button></div><div class="stem"></div>';
    tagsEl.appendChild(el);
    p.tag = el;
    el.querySelector('.pill').onclick = () => { if (S.ch === chIndex('zeit')) { S.open = S.open === p.id ? null : p.id; } };
    el.querySelector('.eat').onclick = () => { p.out = 'eaten'; S.eaten++; S.open = null; timeUI(); };
    el.querySelector('.bin').onclick = () => { p.out = 'discarded'; S.binned++; S.open = null; timeUI(); };
  });

  PURCHASE.forEach((p) => {
    const el = document.createElement('div');
    el.className = 'tag';
    el.innerHTML = '<div class="pill"><i></i><span class="n"></span><em></em></div><div class="stem"></div>';
    tagsEl.appendChild(el);
    p.tag = el;
  });

  // ---------------------------------------------------------------- 3D (see world.js)
  let three = null;
  function init3D(pack) {
    if (!window.THREE || !THREE.RoomEnvironment || !THREE.RoundedBoxGeometry || !THREE.EffectComposer || !window.FrugioWorld) throw new Error('three.js not loaded');
    three = window.FrugioWorld({ onLive: liveEvent, S, PRODUCTS, RECEIPT, PURCHASE, chIndex, view, isCritical, freshColor, rel, playIcon, timeUI, SCREENS, PH, reduce, SNAP, $, ease, clamp, damp, CH, pack, pptSlide, pptWidth: () => pptBox.sw, onIntro: introFollow });
  }

  // ---------------------------------------------------------------- boot
  // The loading screen shows only the running step: «Step 3 of 6», its name and a short detail
  // (e.g. «412 of 530 programs»); the bar below fills with the real progress across all steps.
  const LOAD_STEPS = [
    ['files', 'Loading files', 'textures and precomputed light'],
    ['light', 'Setting up lighting', ''],
    ['shaders', 'Compiling shaders', 'each material is built once for your GPU'],
    ['upload', 'Uploading textures to the GPU', ''],
    ['frame', 'Rendering a test frame', 'shadows, reflections, depth of field, bloom'],
    ['bench', 'Choosing quality for this device', ''],
    ['app', 'Starting the live prototype', 'the real app for the phone in the presentation'],
  ];
  let loadAt = -1;
  const loadList = $('#loadstep');
  function loadStep(id, detail, sub = 0) {
    const i = LOAD_STEPS.findIndex((x) => x[0] === id);
    if (i < 0 || i < loadAt || !loadList) return; // never step back (a late re-check of the shaders belongs to the last step)
    loadAt = i;
    $('small', loadList).textContent = `Step ${i + 1} of ${LOAD_STEPS.length}`;
    $('strong', loadList).textContent = LOAD_STEPS[i][1];
    $('span', loadList).textContent = detail || LOAD_STEPS[i][2];
    $('#loadbar').style.width = `${Math.round(((i + clamp(sub, 0, 1)) / LOAD_STEPS.length) * 100)}%`;
  }
  const loadDone = () => { if (!loadList) return; $('small', loadList).textContent = 'Ready'; $('strong', loadList).textContent = 'Here we go'; $('span', loadList).textContent = ''; $('#loadbar').style.width = '100%'; };
  async function boot() {
    let ok = true, pack = null;
    // light, reflections and textures computed offline (img/bake/), if they match this version of the scene
    loadStep('files');
    if (window.FrugioWorld && window.FrugioWorld.preload) pack = await window.FrugioWorld.preload({ PRODUCTS, PURCHASE, RECEIPT, PH });
    try { init3D(pack); } catch (e) { ok = false; console.warn('3D disabled:', e); document.body.classList.add('no3d'); }
    const h = (location.hash || '').slice(1);
    const ci = Math.max(0, CH.findIndex((c) => c.id === h && (!c.backup || SNAP))); // a backup slide only through the notes
    // after a reload because the graphics card dropped the scene (below): back on the same step, not only the chapter
    let si = 0; try { const r = JSON.parse(sessionStorage.getItem('frugio-resume') || 'null'); sessionStorage.removeItem('frugio-resume'); if (r && r.ch === ci && Date.now() - r.at < 120000) si = clamp(r.step, 0, CH[ci].views.length - 1); } catch (e) { /* storage blocked */ }
    go(ci, si);
    const done = () => { loadDone(); setTimeout(() => $('#loader').classList.add('done'), 250); };
    if (!ok) return done();
    // compile shaders and upload textures behind the loading screen, then start: no stutter later on
    three.prewarm(loadStep)
      .catch((e) => console.warn('prewarm skipped:', e))
      .then(() => { three.start(); done(); });
  }
  // a talk can stay on one slide for minutes: keep the screen from dimming or locking while the page is shown
  let wake = null;
  const keepAwake = () => { if (document.visibilityState !== 'visible' || wake || !navigator.wakeLock) return; navigator.wakeLock.request('screen').then((l) => { wake = l; l.addEventListener('release', () => { wake = null; }); }).catch(() => { /* not allowed (no user gesture yet, battery saver): retried below */ }); };
  keepAwake();
  document.addEventListener('visibilitychange', keepAwake);
  ['keydown', 'pointerdown'].forEach((ev) => addEventListener(ev, keepAwake, { passive: true })); // some browsers grant it only after an input
  // the graphics card can drop the scene (driver reset, switching to the projector, sleep): instead of a black
  // canvas, say so and reload on the same chapter and step when the presenter is ready
  const glCanvas = $('#gl');
  if (glCanvas) glCanvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    if ($('#gllost')) return;
    const box = document.createElement('div'); box.id = 'gllost'; box.setAttribute('role', 'alert');
    box.innerHTML = '<section><strong>Die 3D-Grafik wurde unterbrochen.</strong><p>Neu laden bringt dich zurück zu dieser Folie.</p><button type="button">Neu laden</button><small>oder <kbd>R</kbd> / <kbd>Enter</kbd></small></section>';
    const reload = () => { try { sessionStorage.setItem('frugio-resume', JSON.stringify({ ch: S.ch, step: S.step, at: Date.now() })); } catch (er) { /* storage blocked */ } location.reload(); };
    $('button', box).addEventListener('click', reload);
    addEventListener('keydown', (k) => { if (['r', 'R', 'Enter', ' ', 'ArrowRight', 'PageDown'].includes(k.key)) { k.preventDefault(); k.stopImmediatePropagation(); reload(); } }, true);
    document.body.appendChild(box);
  });
  const fontsReady = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('800 40px Figtree'), document.fonts.load('600 20px Figtree'), document.fonts.load('700 40px Caveat'), document.fonts.load("500 20px 'JetBrains Mono'"), document.fonts.load("700 20px 'JetBrains Mono'")]) : Promise.resolve();
  Promise.race([fontsReady, wait(2500)]).then(boot, boot);
})();
