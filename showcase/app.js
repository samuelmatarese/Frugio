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
    screen: 0, pointer: { x: 0, y: 0 },
  };

  // ---------------------------------------------------------------- chapters
  const PH = [-1.25, 1.12, 0.95]; // phone position in the 3D kitchen
  const fr = (o) => Object.assign({ f: [0, 1, 0.1], d: 2.5, yaw: 0.25, pitch: 0.06, shift: 0.32, door: 1, veil: 0, scrim: 1, tags: 'none', fly: 0, phone: 0 }, o);
  const CH = [
    { id: 'start', title: 'Start', views: [fr({ f: [0.25, 0.98, 0], d: 4.5, yaw: 0.42, pitch: 0.05, shift: 0.22, door: 0 })],
      notes: 'Kurz begrüssen. Frugio ist ein Prototyp: Er soll unsere Anforderungen mit echten Nutzenden testen, nicht in den App Store.' },
    { id: 'problem', title: 'Problem', views: [
        fr({ f: [0, 1, 0], d: 3.8, yaw: -0.32, pitch: 0.1, shift: 0.26, door: 0 }),
        fr({ f: [0, 1.0, 0.1], d: 2.45, yaw: 0.08, pitch: 0.04, shift: 0.3 }),
        fr({ f: [-0.15, 1.28, 0], d: 1.35, yaw: 0.12, pitch: 0.1, shift: 0.32, tags: 'forgot' })],
      notes: '2,8 Mio. Tonnen über die ganze Kette (BAFU). Im Haushalt rund 90 kg pro Person (ETH 2019). Das Problem ist selten Absicht, sondern fehlender Überblick.' },
    { id: 'idee', title: 'Idee', views: [
        fr({ tags: 'urgent' }), fr({ tags: 'urgent', yaw: 0.34 }), fr({ tags: 'urgent', yaw: 0.2, d: 2.6 })],
      notes: 'Drei Wege zu erfassen, ein gemeinsamer Ablauf: erfassen, prüfen, im Inventar sehen. Die Farbe zeigt, wie bald etwas abläuft.' },
    { id: 'foto', title: 'Foto', html: true, views: [0, 1, 2].map(() => fr({ f: [0, 1, 0], d: 3.4, yaw: -0.5, pitch: 0.08, shift: 0, door: 0, veil: 1, scrim: 0 })),
      notes: 'Die Edge Function schickt das Bild an Apertus und prüft die JSON-Antwort mit zod. Nicht-Lebensmittel wie Tragtasche oder Abwaschmittel fallen weg. Der Ablauf hier ist mit der Mock-KI nachgestellt.' },
    { id: 'sprache', title: 'Sprache', html: true, views: [0, 1, 2].map(() => fr({ f: [0, 1, 0], d: 3.4, yaw: 0.55, pitch: 0.08, shift: 0, door: 0, veil: 1, scrim: 0 })),
      notes: 'Schweizerdeutsch ist eine Qualitätsanforderung (Nr. 9). In Phase 5 vergleichen wir Audio direkt an Apertus mit der Spracherkennung des Handys.' },
    { id: 'pruefen', title: 'Prüfen', html: true, views: [0, 1].map(() => fr({ f: [0, 1, 0], d: 3.2, yaw: 0.1, pitch: 0.06, shift: 0, veil: 1, scrim: 0 })),
      notes: 'Live zeigen: einen Namen antippen und ändern, einen Artikel löschen, «Fehlenden Artikel hinzufügen». Heikles steht immer zuoberst.' },
    { id: 'regel', title: 'Regel', views: [fr({ f: [0, 1.02, 0.1], d: 2.3, yaw: 0.12, pitch: 0.05, shift: 0.42, tags: 'rule' }), fr({ f: [0, 1.02, 0.1], d: 2.4, yaw: 0.16, pitch: 0.05, shift: 0.42, tags: 'rule' })],
      notes: 'Sicherheit gehört nicht in ein Sprachmodell. isCritical() ist eine Zeile Code und mit Jest getestet. Die Datumsbegriffe folgen der LIV.' },
    { id: 'zeit', title: 'Zeit', views: [fr({ d: 2.55, yaw: 0.3, pitch: 0.07, shift: 0.3, tags: 'time' })],
      notes: 'Regler ziehen oder abspielen. Die Erinnerung kommt lokal über expo-notifications, ohne Server. Ein Schild antippen und austragen (Nr. 13).' },
    { id: 'rezept', title: 'Rezepte', views: [fr({ f: [0.3, 1.1, 1.2], d: 1.25, yaw: 0.12, pitch: 0.06, shift: 0.36, fly: 1 }), fr({ f: [0.3, 1.1, 1.2], d: 1.3, yaw: 0.2, pitch: 0.06, shift: 0.4, fly: 1 })],
      notes: 'suggestRecipes bekommt nur die Produkte, die bald ablaufen. Fehlende Zutaten werden ehrlich genannt.' },
    { id: 'prototyp', title: 'Prototyp', views: [0, 1, 2, 3, 4].map((i) => fr({ f: PH, d: 1.15, yaw: 0.04 + i * 0.03, pitch: 0.02, shift: 0.33, door: 0, phone: 1 })),
      notes: 'Das sind Screenshots aus dem laufenden Prototyp (Development Build, Mock-Backend). Abnahmen auf den zwei Handys stehen noch aus.' },
    { id: 'technik', title: 'Technik', html: true, views: [0, 1].map(() => fr({ f: [0, 1, 0], d: 3.6, yaw: -0.2, pitch: 0.06, shift: 0, door: 0, veil: 1, scrim: 0 })),
      notes: 'Keine kostenpflichtigen KI-APIs. Apertus über den Hochschulzugang zum CSCS, Supabase im Free Plan. Der Schlüssel liegt nur als Secret in der Edge Function.' },
    { id: 'stand', title: 'Stand', html: true, views: [0, 1].map(() => fr({ f: [0, 1, 0], d: 3.6, yaw: 0.3, pitch: 0.06, shift: 0, door: 0, veil: 1, scrim: 0 })),
      notes: 'Ehrlich bleiben: vieles läuft mit Mock. Phase S bindet Supabase und die echte KI an, danach Testlauf (Phase 7).' },
    { id: 'ende', title: 'Ende', views: [fr({ f: [0, 0.95, 0], d: 5.3, yaw: -0.15, pitch: 0.05, shift: 0.22, door: 0 })],
      notes: 'Danke. Fragen sammeln, offene Punkte in ROADMAP.md unter «Offene Fragen» notieren.' },
  ];
  CH.forEach((c) => (c.el = $(`.ch[data-id="${c.id}"]`)));
  const view = () => CH[S.ch].views[Math.min(S.step, CH[S.ch].views.length - 1)];

  // ---------------------------------------------------------------- HUD & navigation
  const prog = $('#prog');
  prog.innerHTML = CH.map((c, i) => `<button data-i="${i}" aria-label="${esc(c.title)}"><i></i><span>${esc(c.title)}</span></button>`).join('');
  prog.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) go(+b.dataset.i, 0); });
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
    c.el.dataset.step = si;
    CH.forEach((x, i) => x.el.classList.toggle('on', i === ci));
    $$('[data-s]', c.el).forEach((el) => el.classList.toggle('vis', +el.dataset.s <= si));
    $$('#prog button').forEach((b, i) => { b.querySelector('i').style.width = i < ci ? '100%' : i === ci ? `${((si + 1) / c.views.length) * 100}%` : '0%'; });
    $('#lbl').textContent = `${ci + 1} / ${CH.length} · ${c.title}`;
    $('#notest').textContent = c.notes;
    const v = view();
    $('#veil').style.opacity = v.veil;
    $('#scrim').style.opacity = v.scrim;
    try { history.replaceState(null, '', `#${c.id}`); } catch (e) { /* sandboxed */ }
    const h = HOOKS[c.id];
    if (h) {
      if (changed && h.enter) h.enter();
      if (h.step) h.step(si, prevStep, dir);
      if (changed && h.leave) hooksLeave = h.leave;
    }
  }
  const next = () => { const c = CH[S.ch]; if (S.step < c.views.length - 1) go(S.ch, S.step + 1); else if (S.ch < CH.length - 1) go(S.ch + 1, 0); };
  const prev = () => { if (S.step > 0) go(S.ch, S.step - 1, -1); else if (S.ch > 0) go(S.ch - 1, CH[S.ch - 1].views.length - 1, -1); };

  const typing = (t) => t && (t.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(t.tagName));
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (typing(e.target)) { if (e.key === 'Escape') e.target.blur(); return; }
    const k = e.key;
    if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(k)) { e.preventDefault(); next(); }
    else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(k)) { e.preventDefault(); prev(); }
    else if (k === 'Home') go(0, 0);
    else if (k === 'End') go(CH.length - 1, 0);
    else if (k === 'n' || k === 'N') $('#notes').classList.toggle('show');
    else if (k === 'f' || k === 'F') { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen(); } catch (er) { /* not allowed */ } }
  });
  let wheelAcc = 0, wheelLock = 0;
  addEventListener('wheel', (e) => {
    if (innerWidth <= 820) return;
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
    if (e.target.closest('input[type=range]')) return;
    const dx = e.changedTouches[0].clientX - tx, dy = e.changedTouches[0].clientY - ty;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) dx < 0 ? next() : prev();
  }, { passive: true });
  addEventListener('pointermove', (e) => { S.pointer.x = (e.clientX / innerWidth) * 2 - 1; S.pointer.y = (e.clientY / innerHeight) * 2 - 1; });

  // ---------------------------------------------------------------- chapter hooks
  let runId = 0;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const HOOKS = {};

  // Problem: count up
  HOOKS.problem = {
    enter() {
      const el = $('#cnt1'), t0 = performance.now();
      const tick = (t) => { const k = ease(clamp((t - t0) / 1600, 0, 1)); el.textContent = (2.8 * k).toFixed(1).replace('.', ','); if (k < 1 && S.ch === 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    },
  };

  // Photo: receipt scan with streamed JSON
  const RECEIPT = [
    ['RINDSHACKFL. 500G', '7.95', { name: 'Rindshackfleisch 500 g', quantity: 1, category: 'meat', storageLocation: 'fridge' }],
    ['RAHMJOG. NAT. 180G 2x1.40', '2.80', { name: 'Rahmjoghurt Nature', quantity: 2, category: 'dairy', storageLocation: 'fridge' }],
    ['VOLLMILCH UHT 1L', '1.65', { name: 'Vollmilch UHT 1 l', quantity: 1, category: 'dairy', storageLocation: 'pantry' }],
    ['RUEBLI 1KG', '2.20', { name: 'Rüebli 1 kg', quantity: 1, category: 'vegetables', storageLocation: 'fridge' }],
    ['AKT. -20% RUEBLI', '-0.44', null],
    ['GALA AEPFEL 4ST', '3.90', { name: 'Gala-Äpfel', quantity: 4, category: 'fruit', storageLocation: 'pantry' }],
    ['SPAGHETTI 500G', '1.85', { name: 'Spaghetti 500 g', quantity: 1, category: 'other', storageLocation: 'pantry' }],
    ['ABWASCHMITTEL 500ML', '2.95', null],
    ['TRAGTASCHE', '0.50', null],
  ];
  const ILL = { meat: 'ill-minced-meat', dairy: 'ill-yoghurt', vegetables: 'ill-carrots', fruit: 'ill-apple', other: 'ill-box' };
  const illFor = (p) => `img/${/milch/i.test(p.name) ? 'ill-milk' : /spinat/i.test(p.name) ? 'ill-spinach' : /toast/i.test(p.name) ? 'ill-toast' : /poulet/i.test(p.name) ? 'ill-chicken' : ILL[p.category] || 'ill-box'}.svg`;
  const jsonHead = '{\n  "imageType": "receipt",\n  "retailer": "other",\n  "products": [\n';
  const jsonTail = '  ],\n  "ignoredItems": ["Abwaschmittel", "Tragtasche"]\n}';
  const jsonItem = (o) => `    { "name": "${o.name}", "quantity": ${o.quantity}, "category": "${o.category}", "storageLocation": "${o.storageLocation}" },\n`;
  const hlJson = (s) => esc(s).replace(/(&quot;[^&]*?&quot;)(\s*:)?|(-?\d+(?:\.\d+)?)/g, (m, str, colon, num) => (str ? (colon ? `<span class="k">${str}</span>${colon}` : `<span class="s">${str}</span>`) : `<span class="n">${num}</span>`)).replace(/([{}\[\],])/g, '<span class="p">$1</span>');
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
  }
  function fotoType() {
    if (S.ch !== 3) return;
    if (foto.shown < foto.target.length) {
      foto.shown = Math.min(foto.target.length, foto.shown + 4);
      const pre = $('#json');
      pre.innerHTML = hlJson(foto.target.slice(0, foto.shown)) + (foto.done && foto.shown >= foto.target.length ? '' : '<span class="caret"></span>');
      pre.scrollTop = pre.scrollHeight;
    }
    if (!foto.done) { const s = ((performance.now() - foto.t0) / 1000).toFixed(1) + ' s'; $('#rtimer').textContent = s; $('#st-time').textContent = s; }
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
    const tStart = performance.now();
    for (const ln of lines) {
      const at = ((ln.offsetTop + 10) / rc.clientHeight) * dur;
      await wait(Math.max(0, at - (performance.now() - tStart)));
      if (id !== runId) return;
      const r = RECEIPT[+ln.dataset.i];
      if (r[2]) { ln.classList.add('hit'); foto.target += jsonItem(r[2]); } else ln.classList.add('skip');
    }
    await wait(500);
    if (id !== runId) return;
    foto.target = foto.target.replace(/,\n$/, '\n') + jsonTail;
    foto.done = true;
    beam.style.opacity = 0;
    $('#aip').classList.remove('busy');
    if (S.step < 2) setTimeout(() => { if (id === runId && S.ch === 3 && S.step === 1) go(3, 2); }, 900);
  }
  function fotoCards() {
    $('#pcards').innerHTML = RECEIPT.filter((r) => r[2]).map((r) => r[2]).sort((a, b) => isCritical(b.category) - isCritical(a.category))
      .map((p) => `<div class="pc ${isCritical(p.category) ? 'crit' : ''}"><img src="${illFor(p)}" alt=""><div><b>${esc(p.name)}${p.quantity > 1 ? `, ${p.quantity} Stk.` : ''}</b><span>${CAT_DE[p.category]} · ${LOC_DE[p.storageLocation]}</span></div>${isCritical(p.category) ? '<span class="warn" title="Heikles Lebensmittel">⚠</span>' : ''}</div>`).join('');
  }
  function fotoFinish() {
    runId++;
    $('#rcpt').classList.add('flat');
    $$('.rl[data-i]').forEach((ln) => ln.classList.add(RECEIPT[+ln.dataset.i][2] ? 'hit' : 'skip'));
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
  const SENT = [['Ich'], ['ha'], ['grad'], ['zwöi', 'c'], ['Joghurt,', 'c'], ['es', 'c'], ['Pouletbrüstli,', 'c'], ['es', 'n'], ['Kilo', 'n'], ['Rüebli', 'n'], ['und'], ['vier', 'n'], ['Öpfel', 'n'], ['poschtet.', 'v']];
  const VMAP = [
    ['zwöi Joghurt', 'Rahmjoghurt, 2 Stk.', 'Milchprodukte · Kühlschrank · heikel'],
    ['es Pouletbrüstli', 'Pouletbrust, 1 Stk.', 'Fleisch & Geflügel · Kühlschrank · heikel'],
    ['es Kilo Rüebli', 'Rüebli 1 kg', 'Gemüse · Kühlschrank'],
    ['vier Öpfel', 'Äpfel, 4 Stk.', 'Früchte · Vorrat'],
  ];
  const voice = { t0: 0, times: [], end: 0, raf: 0 };
  function voiceSetup() {
    let t = 0.5;
    voice.times = SENT.map(([w]) => { const s = t; t += 0.2 + w.length * 0.045; return [s, t]; });
    voice.end = t;
    $('#trans').innerHTML = SENT.map(([w, e], i) => `<span class="w" data-i="${i}" data-e="${e || ''}">${esc(w)}</span>`).join(' ');
    $('#vmap').innerHTML = VMAP.map(([q, n, m]) => `<div class="mp"><q>${esc(q)}</q><span class="ar">→</span><div><b>${esc(n)}</b><span>${esc(m)}</span></div></div>`).join('') + '<p class="small" style="margin:4px 2px 0">«poschtet» heisst «eingekauft». Gelernt hat das niemand von Hand, das Sprachmodell kennt es.</p>';
  }
  function voicePlay() { voice.t0 = performance.now(); $$('#trans .w').forEach((w) => w.classList.remove('said', 'ent', 'crit')); cancelAnimationFrame(voice.raf); voice.raf = requestAnimationFrame(voiceLoop); }
  function voiceLoop(now) {
    if (S.ch !== 4) return;
    const t = (now - voice.t0) / 1000;
    const words = $$('#trans .w');
    let active = -1;
    voice.times.forEach(([a, b], i) => { if (t >= a) words[i].classList.add('said'); if (t >= a && t < b) active = i; });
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
    step(s) { if (s >= 1) $$('#trans .w').forEach((w) => w.classList.add('said')); },
    leave() { cancelAnimationFrame(voice.raf); },
  };
  $('#replay').onclick = () => { if (S.step > 0) go(4, 0); voicePlay(); };

  // Review: the app's review screen, interactive
  const shelf = (cat, loc) => (SHELF[cat] && SHELF[cat][loc]) || [7, 'bestBefore'];
  const REVIEW = RECEIPT.filter((r) => r[2]).map((r, i) => ({ ...r[2], key: 'r' + i }));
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
    $('#rlist').innerHTML = `<div class="app-sec w">⚠ Datum prüfen · ${crit.length} Artikel</div>${crit.map(itemHtml).join('')}<div class="app-sec">Datum geschätzt · ${rest.length} Artikel</div>${rest.map(itemHtml).join('')}`;
    reviewCount();
  }
  const reviewCount = () => ($('#rsave').textContent = `${review.length} Artikel hinzufügen`);
  $('#rlist').addEventListener('click', (e) => {
    const b = e.target.closest('.del'); if (!b) return;
    const it = b.closest('.it'); it.classList.add('gone');
    review = review.filter((p) => p.key !== it.dataset.k);
    reviewCount();
    setTimeout(reviewRender, 420);
  });
  $('#radd').onclick = () => { const x = EXTRA[extraI++ % EXTRA.length]; review.push({ ...x, key: 'x' + extraI }); reviewRender(); const el = $(`[data-k="x${extraI}"]`); if (el) { el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); el.animate([{ background: '#e2efe6' }, { background: '#fff' }], 1200); } };
  $('#rsave').onclick = () => { const t = $('#rtoast'); t.textContent = `${review.length} Artikel im Kühlschrank gespeichert.`; t.classList.add('show'); setTimeout(() => t.classList.remove('show'), 2200); };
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
  const left = (p) => p.days - Math.floor(S.day + 1e-6);
  function timeUI() {
    const d = Math.floor(S.day + 1e-6);
    $('#tday').innerHTML = `${fmtDay(d)}<span>${d === 0 ? 'Heute' : d === 1 ? 'Morgen' : `in ${d} Tagen`}</span>`;
    tr.value = S.day; tr.style.setProperty('--p', (S.day / 10) * 100 + '%');
    $('#seaten').textContent = S.eaten; $('#sbin').textContent = S.binned;
    $('#sleft').textContent = PRODUCTS.filter((p) => !p.out).length;
    if (d !== timeUI.last) { timeUI.last = d; notify(); }
  }
  let notifT = 0;
  function notify() {
    if (S.ch !== 7) return;
    const today = PRODUCTS.filter((p) => !p.out && left(p) === 0), tom = PRODUCTS.filter((p) => !p.out && left(p) === 1);
    if (!today.length && !tom.length) return;
    const parts = [];
    if (today.length) parts.push(`Heute: ${today.map((p) => p.name).join(', ')}`);
    if (tom.length) parts.push(`Morgen: ${tom.map((p) => p.name).join(', ')}`);
    $('#notift').textContent = parts.join('. ') + '.';
    const n = $('#notif'); n.classList.add('show');
    clearTimeout(notifT); notifT = setTimeout(() => n.classList.remove('show'), 3400);
  }
  tr.addEventListener('input', () => { S.day = +tr.value; S.playing = false; playIcon(); timeUI(); });
  const playIcon = () => ($('#tplayi').innerHTML = S.playing ? '<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>' : '<path d="M7 4l13 8-13 8z"/>');
  $('#tplay').onclick = () => { if (S.day >= 10) S.day = 0; S.playing = !S.playing; playIcon(); };
  function resetTime() { S.day = 0; S.playing = false; S.eaten = 0; S.binned = 0; S.open = null; PRODUCTS.forEach((p) => { p.out = null; p.outT = 0; }); timeUI.last = -1; playIcon(); }
  HOOKS.zeit = { enter() { resetTime(); timeUI(); setTimeout(notify, 900); }, leave() { resetTime(); $('#notif').classList.remove('show'); } };

  // Prototype screens
  const SCREENS = [['home', 'Home', 'Bald verbrauchen, mit Austragen direkt in der Liste.'], ['fridge', 'Kühlschrank', 'Nach Lagerort und Fächern geordnet. Nr. 14'], ['review', 'Prüfen', 'Heikles zuoberst, Schätzungen markiert.'], ['voice', 'Sprechen', 'Ein Gespräch statt ein Formular.'], ['recipes', 'Rezepte', 'Was gerettet wird, steht auf dem Bild.']];
  $('#screens').innerHTML = SCREENS.map(([, t, d], i) => `<div class="sc" data-i="${i}"><i>0${i + 1}</i><div><b>${esc(t)}</b><span>${esc(d)}</span></div></div>`).join('');
  HOOKS.prototyp = { step(s) { S.screen = s; $$('#screens .sc').forEach((el, i) => el.classList.toggle('cur', i === s)); } };
  $('#screens').addEventListener('click', (e) => { const sc = e.target.closest('.sc'); if (sc) go(9, +sc.dataset.i); });

  // Technik: the photo that dissolves (Nr. 17)
  let burnRaf = 0;
  function burnStart() {
    const c = $('#burn'), dpr = Math.min(2, devicePixelRatio || 1);
    const W = c.clientWidth, H = c.clientHeight; if (!W) return;
    c.width = W * dpr; c.height = H * dpr;
    const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const pw = 64, ph = 96, ox = W / 2 - pw / 2, oy = H / 2 - ph / 2 + 4;
    const pts = [];
    for (let y = 0; y < ph; y += 3) for (let x = 0; x < pw; x += 3) {
      const line = y > 10 && y < ph - 10 && (y % 9 < 3) && x > 6 && x < pw - 6 && ((x * 7 + y * 3) % 11) > 2;
      pts.push({ x: ox + x, y: oy + y, c: line ? '#3b3a35' : '#f2efe6', vx: 0, vy: 0, k: (pw - x) / pw * 0.5 + (y / ph) * 0.5 + Math.random() * 0.25 });
    }
    const t0 = performance.now();
    const loop = (now) => {
      if (S.ch !== 10) return;
      const t = ((now - t0) / 1000) % 4.6;
      g.clearRect(0, 0, W, H);
      const prog = clamp((t - 1.3) / 2.2, 0, 1.4);
      for (const p of pts) {
        const k = clamp((prog - p.k * 0.9) * 3, 0, 1);
        const dx = k * k * (40 + p.k * 50), dy = -k * k * (34 + p.k * 30);
        g.globalAlpha = 1 - k;
        g.fillStyle = k > 0.05 ? (k < 0.5 ? '#eaa53f' : '#5fae7d') : p.c;
        g.fillRect(p.x + dx, p.y + dy, 2.4 - k * 1.4, 2.4 - k * 1.4);
      }
      g.globalAlpha = 1;
      burnRaf = requestAnimationFrame(loop);
    };
    cancelAnimationFrame(burnRaf); burnRaf = requestAnimationFrame(loop);
  }
  HOOKS.technik = { step(s) { if (s === 1) setTimeout(burnStart, 50); }, leave() { cancelAnimationFrame(burnRaf); } };

  // Status
  const PHASES = [['0', 'Setup', 3, 4], ['1', 'Kernablauf', 8, 0], ['2', 'Foto', 7, 2], ['3', 'Ablaufdaten', 6, 0], ['4', 'Erinnerung', 6, 0], ['5', 'Sprache', 6, 1], ['6', 'Rezepte', 4, 0], ['S', 'Supabase und KI', 0, 5, 1], ['7', 'Testlauf', 0, 5]];
  $('#phases').innerHTML = PHASES.map(([n, t, d, o, nx]) => `<div class="ph ${nx ? 'next' : ''}"><b>${n === 'S' ? 'Phase S' : 'Phase ' + n}</b>${esc(t)}<div class="bar"><i style="width:${nx ? 8 : (d / (d + o)) * 100}%"></i></div><div style="margin-top:6px;font-size:12px">${nx ? 'als Nächstes' : `${d} von ${d + o} Aufgaben`}</div></div>`).join('');
  const REQS = [[1, 'Einkauf per Foto', 'm'], [2, 'Einkauf per Sprache', 'm'], [3, 'Manuell erfassen', 'y'], [4, 'KI liest Produkte', 'm'], [5, 'KI schätzt Ablaufdaten', 'm'], [6, 'Tägliche Erinnerung', 'y'], [7, 'Rezeptvorschläge', 'm'], [8, 'Coop, Migros, Denner', 'o'], [9, 'Schweizerdeutsch', 'o'], [10, 'Prüfübersicht', 'y'], [11, 'Heikles markieren', 'y'], [12, 'Datum vom Etikett', 'm'], [13, 'Gegessen oder weggeworfen', 'y'], [14, 'Nach Lagerort', 'y'], [15, 'Login', 'm'], [16, 'Foto unter 30 s', 'o'], [17, 'Fotos löschen', 'y'], [18, 'iOS und Android', 'o']];
  const RC = { y: 'var(--basil)', m: '#7fb0d8', o: 'var(--amber)' };
  $('#reqs').innerHTML = REQS.map(([n, t, s]) => `<div class="rq" style="--c:${RC[s]}"><b><span>Nr. ${n}</span><span>${s === 'y' ? '✓' : s === 'm' ? 'Mock' : 'offen'}</span></b>${esc(t)}</div>`).join('');

  // ---------------------------------------------------------------- tags (HTML labels anchored in 3D)
  const tagsEl = $('#tags');
  PRODUCTS.forEach((p) => {
    const el = document.createElement('div');
    el.className = 'tag';
    el.innerHTML = '<div class="pill"><i></i><span class="n"></span><em></em></div><div class="acts"><button class="eat">Gegessen</button><button class="bin">Weggeworfen</button></div><div class="stem"></div>';
    tagsEl.appendChild(el);
    p.tag = el;
    el.querySelector('.pill').onclick = () => { if (S.ch === 7) { S.open = S.open === p.id ? null : p.id; } };
    el.querySelector('.eat').onclick = () => { p.out = 'eaten'; S.eaten++; S.open = null; timeUI(); };
    el.querySelector('.bin').onclick = () => { p.out = 'discarded'; S.binned++; S.open = null; timeUI(); };
  });

  // ---------------------------------------------------------------- 3D
  let three = null;
  function init3D() {
    if (!window.THREE || !THREE.RoomEnvironment || !THREE.RoundedBoxGeometry) throw new Error('three.js not loaded');
    const T = THREE, V3 = T.Vector3;
    const canvas = $('#gl');
    const R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75));
    R.outputEncoding = T.sRGBEncoding;
    R.toneMapping = T.ACESFilmicToneMapping;
    R.toneMappingExposure = 1.0;
    R.shadowMap.enabled = true;
    R.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene();
    scene.fog = new T.Fog(0x080c0a, 5.5, 13);
    const pm = new T.PMREMGenerator(R);
    scene.environment = pm.fromScene(new T.RoomEnvironment(), 0.04).texture;
    const cam = new T.PerspectiveCamera(34, 1, 0.02, 40);
    cam.position.set(4, 1.6, 8);
    const ENV = 0.26;

    // helpers
    const tex = (w, h, draw, rep) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = R.capabilities.getMaxAnisotropy(); if (rep) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; };
    const std = (color, roughness = 0.5, metalness = 0, o = {}) => new T.MeshStandardMaterial(Object.assign({ color, roughness, metalness, envMapIntensity: ENV }, o));
    const phys = (o) => new T.MeshPhysicalMaterial(Object.assign({ envMapIntensity: ENV }, o));
    const glass = (opacity = 0.25, color = '#eef6f1') => phys({ color, roughness: 0.06, metalness: 0, transparent: true, opacity, clearcoat: 1, clearcoatRoughness: 0.05, depthWrite: false });
    const RB = (w, h, d, r = 0.01, seg = 3) => new T.RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
    const mk = (geo, mat, x = 0, y = 0, z = 0, parent, shadow = true) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; if (parent) parent.add(m); return m; };
    const lathe = (pts, seg = 40) => new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), seg);
    const smooth = (pts, n = 28) => new T.SplineCurve(pts.map(([x, y]) => new T.Vector2(x, y))).getPoints(n).map((v) => [Math.max(0, v.x), v.y]);
    let rnd = 7; const rand = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
    const FONT = 'Figtree, system-ui, sans-serif';

    // ------------- room
    const wood = tex(1024, 1024, (g, w, h) => {
      const ph = 128;
      for (let y = 0; y < h; y += ph) {
        let x = -((y / ph) * 337) % 700;
        while (x < w) {
          const len = 380 + rand() * 420, tone = 24 + rand() * 14;
          g.fillStyle = `rgb(${tone + 22},${tone + 10},${tone - 2})`;
          g.fillRect(x, y, len, ph);
          for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(${rand() < 0.5 ? '20,12,6' : '90,64,42'},${0.08 + rand() * 0.12})`; g.lineWidth = 1 + rand() * 2.5; g.beginPath(); const yy = y + rand() * ph; g.moveTo(x, yy); g.bezierCurveTo(x + len * 0.3, yy + (rand() - 0.5) * 18, x + len * 0.7, yy + (rand() - 0.5) * 18, x + len, yy + (rand() - 0.5) * 8); g.stroke(); }
          g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x, y, 3, ph);
          x += len;
        }
        g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(0, y, w, 2);
      }
    }, [9, 9]);
    const floor = mk(new T.PlaneGeometry(16, 16), std('#ffffff', 0.48, 0, { map: wood, envMapIntensity: 0.4 }), 0, 0, 0, scene, false);
    floor.rotation.x = -Math.PI / 2;
    const tiles = tex(512, 512, (g, w, h) => {
      g.fillStyle = '#121916'; g.fillRect(0, 0, w, h);
      for (let r = 0; r < 8; r++) for (let c = -1; c < 4; c++) {
        const x = c * 128 + (r % 2 ? 64 : 0) + 3, y = r * 64 + 3;
        const gr = g.createLinearGradient(0, y, 0, y + 58);
        const b = 30 + rand() * 7;
        gr.addColorStop(0, `rgb(${b},${b + 20},${b + 10})`); gr.addColorStop(1, `rgb(${b - 8},${b + 10},${b + 2})`);
        g.fillStyle = gr; g.beginPath(); g.roundRect ? g.roundRect(x, y, 122, 58, 5) : g.rect(x, y, 122, 58); g.fill();
      }
    }, [18, 7]);
    const wall = mk(new T.PlaneGeometry(10.8, 4.2), std('#ffffff', 0.28, 0, { map: tiles, bumpMap: tiles, bumpScale: 0.004 }), 0, 2.1, -0.42, scene, false);
    wall.receiveShadow = true;

    // counter (right) and tall cabinet (left)
    const cab = std('#0f1512', 0.6, 0, { envMapIntensity: 0.12 }), front = std('#141c17', 0.45, 0, { envMapIntensity: 0.12 }), stone = std('#d9d2c2', 0.32), chrome = std('#f0f0f0', 0.16, 1);
    mk(new T.BoxGeometry(2.6, 0.82, 0.6), cab, 1.73, 0.47, -0.12, scene);
    mk(new T.BoxGeometry(2.6, 0.08, 0.56), std('#0c100e', 0.8), 1.73, 0.04, -0.15, scene);
    for (let i = 0; i < 4; i++) {
      const x = 0.75 + i * 0.6;
      mk(RB(0.585, 0.76, 0.02, 0.006), front, x, 0.47, 0.19, scene);
      mk(new T.CylinderGeometry(0.006, 0.006, 0.16, 12), chrome, x + (i % 2 ? -0.22 : 0.22), 0.72, 0.215, scene).rotation.z = 0;
    }
    mk(RB(2.64, 0.04, 0.66, 0.008), stone, 1.73, 0.9, -0.1, scene);
    mk(RB(0.6, 2.1, 0.62, 0.008), cab, -0.73, 1.05, -0.11, scene);
    mk(RB(0.58, 1.3, 0.02, 0.006), front, -0.73, 1.4, 0.2, scene);
    mk(RB(0.58, 0.68, 0.02, 0.006), front, -0.73, 0.38, 0.2, scene);
    mk(new T.CylinderGeometry(0.006, 0.006, 0.2, 12), chrome, -0.48, 0.95, 0.225, scene);

    // fruit bowl on the counter
    const bowl = mk(lathe(smooth([[0, 0], [0.06, 0.002], [0.1, 0.02], [0.125, 0.06], [0.13, 0.08], [0.124, 0.082], [0.118, 0.06], [0.094, 0.024], [0.05, 0.012], [0, 0.012]], 30), 48), phys({ color: '#efe9dd', roughness: 0.25, clearcoat: 0.6, side: T.DoubleSide }), 1.05, 0.92, -0.05, scene);

    // pendant lamp
    const lampX = 1.25, lampY = 2.2;
    mk(new T.CylinderGeometry(0.004, 0.004, 1.2, 6), std('#111', 0.6), lampX, lampY + 0.68, 0.02, scene, false);
    const shade = mk(lathe(smooth([[0.02, 0.2], [0.04, 0.17], [0.13, 0.04], [0.16, 0]], 20), 48), std('#24372c', 0.35, 0.6, { side: T.DoubleSide }), lampX, lampY - 0.1, 0.02, scene, false);
    mk(new T.SphereGeometry(0.05, 24, 16), new T.MeshBasicMaterial({ color: new T.Color(4, 3.1, 2) }), lampX, lampY - 0.07, 0.02, scene, false);
    const key = new T.SpotLight('#ffcf98', 3.2, 6, 0.75, 0.75, 1.4);
    key.position.set(lampX, lampY - 0.08, 0.02); key.target.position.set(lampX - 0.2, 0, 0.2);
    key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0004; key.shadow.radius = 4;
    scene.add(key, key.target);
    const moon = new T.DirectionalLight('#9fb6ff', 0.42);
    moon.position.set(-3.5, 4.2, 5); moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048);
    Object.assign(moon.shadow.camera, { left: -2.5, right: 2.5, top: 3, bottom: -1, near: 1, far: 14 }); moon.shadow.bias = -0.0003; moon.shadow.radius = 3;
    scene.add(moon);
    scene.add(new T.HemisphereLight('#9fb8aa', '#1a130d', 0.18));
    const rim = new T.DirectionalLight('#d8efe2', 0.35); rim.position.set(2, 3, -3); scene.add(rim);
    

    // ------------- fridge
    const W = 0.76, H = 1.84, D = 0.72, t = 0.04;
    const fridge = new T.Group(); scene.add(fridge);
    const enamel = phys({ color: '#1a4d33', roughness: 0.34, metalness: 0.0, clearcoat: 0.7, clearcoatRoughness: 0.12, envMapIntensity: 0.16 });
    const liner = std('#d6d1c4', 0.55, 0, { emissive: new T.Color('#fff3dc'), emissiveIntensity: 0 });
    mk(RB(t, H, D, 0.018), enamel, -W / 2 + t / 2, H / 2, 0, fridge);
    mk(RB(t, H, D, 0.018), enamel, W / 2 - t / 2, H / 2, 0, fridge);
    mk(RB(W, t, D, 0.018), enamel, 0, H - t / 2, 0, fridge);
    mk(RB(W, 0.1, D, 0.018), enamel, 0, 0.05, 0, fridge);
    mk(RB(W, H, t, 0.018), enamel, 0, H / 2, -D / 2 + t / 2, fridge);
    mk(new T.BoxGeometry(W - 0.1, 0.05, 0.01), std('#121614', 0.7), 0, 0.045, D / 2 + 0.003, fridge);
    const cavMats = [liner, liner, liner, liner, new T.MeshBasicMaterial({ visible: false }), liner];
    const cav = mk(new T.BoxGeometry(W - 2 * t - 0.006, H - 0.1 - t - 0.006, D - t - 0.004), cavMats, 0, (0.1 + H - t) / 2, t / 2 + 0.002, fridge, false);
    cav.receiveShadow = false;
    cav.material.forEach((m) => (m.side = T.BackSide));
    const lightBar = mk(new T.BoxGeometry(0.34, 0.016, 0.05), new T.MeshBasicMaterial({ color: '#fff6e6' }), 0, H - t - 0.012, 0.22, fridge, false);
    // glass shelves
    const glassM = glass(0.2, '#e4f1ea');
    const trimM = phys({ color: '#f7f5ef', roughness: 0.25, clearcoat: 0.5 });
    const SHELVES = [0.42, 0.86, 1.28];
    SHELVES.forEach((y) => { mk(new T.BoxGeometry(W - 2 * t, 0.008, 0.5), glassM, 0, y, -0.07, fridge, false); mk(new T.BoxGeometry(W - 2 * t, 0.024, 0.014), trimM, 0, y, 0.18, fridge); });
    mk(RB(0.64, 0.27, 0.012, 0.004), phys({ color: '#dbe8e1', roughness: 0.45, transparent: true, opacity: 0.55, depthWrite: false }), 0, 0.26, 0.17, fridge, false);
    mk(RB(0.2, 0.018, 0.02, 0.006), trimM, 0, 0.385, 0.18, fridge);
    // feet
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => mk(new T.CylinderGeometry(0.018, 0.018, 0.02, 12), std('#0b0b0b', 0.6), a * (W / 2 - 0.05), 0.0, b * (D / 2 - 0.06), fridge));

    // door
    const pivot = new T.Group(); pivot.position.set(-W / 2, 0, D / 2); fridge.add(pivot);
    mk(RB(W, H - 0.012, 0.07, 0.03, 5), enamel, W / 2, H / 2, 0.035, pivot);
    mk(RB(W - 0.08, H - 0.14, 0.03, 0.012), liner, W / 2, H / 2, -0.013, pivot);
    mk(new T.CylinderGeometry(0.013, 0.013, 0.62, 20), chrome, W - 0.055, 1.25, 0.115, pivot);
    [0.98, 1.52].forEach((y) => mk(new T.CylinderGeometry(0.009, 0.009, 0.05, 12), chrome, W - 0.055, y, 0.09, pivot).rotation.x = Math.PI / 2);
    const logo = tex(512, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#efe6d2'; g.font = `800 92px ${FONT}`; g.textBaseline = 'middle'; g.fillText('Frugio', 8, h / 2 + 4); });
    const lg = mk(new T.PlaneGeometry(0.2, 0.05), std('#ffffff', 0.25, 0.7, { map: logo, transparent: true }), 0.15, H - 0.17, 0.0705, pivot, false);
    const binM = glass(0.32, '#e8f3ec');
    const BINS = [0.3, 0.9, 1.44];
    BINS.forEach((y) => { mk(new T.BoxGeometry(W - 0.12, 0.008, 0.11), trimM, W / 2, y, -0.085, pivot); mk(new T.BoxGeometry(W - 0.12, 0.085, 0.006), binM, W / 2, y + 0.04, -0.138, pivot, false); });

    // interior lights
    const inL = new T.PointLight('#fff0d6', 0, 2.4, 2); inL.position.set(0, 1.6, 0.1); fridge.add(inL);
    const inL2 = new T.PointLight('#fff0d6', 0, 1.8, 2); inL2.position.set(0, 0.62, 0.12); fridge.add(inL2);
    const inL3 = new T.PointLight('#ffeacc', 0, 1.6, 2); inL3.position.set(W / 2, 1.0, -0.35); pivot.add(inL3);
    const spill = new T.SpotLight('#ffe7c2', 0, 4.5, 0.95, 1, 1.4); spill.position.set(0, 1.25, 0.28); spill.target.position.set(0.05, 0, 1.9); fridge.add(spill, spill.target);

    // ------------- products
    const food = []; // { mat, base }
    const foodMat = (m) => { food.push({ m, base: m.color.clone() }); return m; };
    const label = (w, h, draw) => tex(w, h, draw);
    const B = {
      yogurt(g) {
        const lab = label(512, 256, (c, w, h) => { c.fillStyle = '#f6f2e8'; c.fillRect(0, 0, w, h); c.fillStyle = '#2e6b46'; c.fillRect(0, h * 0.18, w, h * 0.2); c.fillStyle = '#e9e1cd'; c.fillRect(0, h * 0.75, w, h * 0.25); c.fillStyle = '#1c2621'; c.font = `800 54px ${FONT}`; for (let i = 0; i < 3; i++) c.fillText('Nature', 20 + i * 180, h * 0.62); });
        const cup = mk(lathe([[0, 0], [0.026, 0], [0.028, 0.003], [0.035, 0.068], [0.038, 0.071], [0.038, 0.074]], 40), phys({ color: '#ffffff', map: lab, roughness: 0.35, clearcoat: 0.3, side: T.DoubleSide }), 0, 0, 0, g);
        const lid = mk(new T.CircleGeometry(0.038, 40), std('#bdd2c3', 0.3, 0.9), 0, 0.0745, 0, g); lid.rotation.x = -Math.PI / 2;
        return 0.08;
      },
      cheese(g) {
        const sh = new T.Shape(); sh.moveTo(0, 0); sh.lineTo(0.13, 0.02); sh.quadraticCurveTo(0.12, 0.06, 0.08, 0.085); sh.lineTo(0, 0);
        const geo = new T.ExtrudeGeometry(sh, { depth: 0.055, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 2 });
        const m = mk(geo, foodMat(std('#f0c64e', 0.55)), -0.05, 0.003, 0.04, g); m.rotation.x = -Math.PI / 2;
        return 0.06;
      },
      pesto(g) {
        mk(new T.CylinderGeometry(0.029, 0.029, 0.062, 32), foodMat(std('#4b7a2b', 0.7)), 0, 0.033, 0, g);
        mk(new T.CylinderGeometry(0.032, 0.032, 0.075, 32), glass(0.28), 0, 0.0375, 0, g, false);
        const lab = label(256, 64, (c, w, h) => { c.fillStyle = '#f4ead3'; c.fillRect(0, 0, w, h); c.fillStyle = '#7a2e1f'; c.font = `800 40px ${FONT}`; c.fillText('Pesto', 70, 46); });
        mk(new T.CylinderGeometry(0.0325, 0.0325, 0.03, 32, 1, true), std('#fff', 0.5, 0, { map: lab }), 0, 0.035, 0, g);
        mk(new T.CylinderGeometry(0.034, 0.034, 0.016, 32), std('#c49a3c', 0.32, 0.8), 0, 0.083, 0, g);
        return 0.095;
      },
      tray(g, meatColor, w = 0.19, d = 0.13, kind = 'poulet') {
        mk(RB(w, 0.03, d, 0.008), std(kind === 'lachs' ? '#f1eee6' : '#1f221f', 0.35), 0, 0.015, 0, g);
        if (kind === 'lachs') {
          const st = label(256, 128, (c, w2, h2) => { c.fillStyle = '#f08a4b'; c.fillRect(0, 0, w2, h2); c.strokeStyle = 'rgba(255,240,225,.75)'; c.lineWidth = 5; for (let i = -10; i < 20; i++) { c.beginPath(); c.moveTo(i * 22, 0); c.quadraticCurveTo(i * 22 + 20, h2 / 2, i * 22 + 8, h2); c.stroke(); } });
          mk(RB(w - 0.035, 0.02, d - 0.035, 0.008), foodMat(phys({ color: '#ffffff', map: st, roughness: 0.38, clearcoat: 0.5 })), 0, 0.032, 0, g);
        } else {
          [-1, 1].forEach((s) => { const m = mk(new T.SphereGeometry(0.04, 28, 18), foodMat(phys({ color: meatColor, roughness: 0.42, clearcoat: 0.35 })), s * 0.042, 0.03, s * 0.01, g); m.scale.set(1.15, 0.32, 0.72); m.rotation.y = s * 0.3; });
        }
        mk(new T.BoxGeometry(w - 0.002, 0.002, d - 0.002), glass(0.14), 0, 0.047, 0, g, false);
        const st = label(256, 160, (c, w2, h2) => { c.fillStyle = '#fbf8f0'; c.fillRect(0, 0, w2, h2); c.fillStyle = kind === 'lachs' ? '#1b5f8a' : '#b3261e'; c.fillRect(0, 0, w2, 40); c.fillStyle = '#1c2621'; c.font = `800 44px ${FONT}`; c.fillText(kind === 'lachs' ? 'Lachs' : 'Poulet', 18, 100); c.font = `600 26px ${FONT}`; c.fillText('zu verbr. bis', 18, 138); });
        const s = mk(new T.PlaneGeometry(0.06, 0.038), std('#fff', 0.5, 0, { map: st }), w / 2 - 0.045, 0.0485, d / 2 - 0.03, g, false); s.rotation.x = -Math.PI / 2;
        return 0.05;
      },
      lasagne(g) {
        const lay = label(256, 128, (c, w, h) => { const cs = ['#e2b866', '#c9452d', '#f0dfb9', '#b8361f', '#e8c77a']; for (let i = 0; i < 5; i++) { c.fillStyle = cs[i]; c.fillRect(0, (i * h) / 5, w, h / 5 + 1); } });
        mk(new T.BoxGeometry(0.148, 0.044, 0.104), foodMat(std('#ffffff', 0.6, 0, { map: lay })), 0, 0.026, 0, g);
        mk(RB(0.16, 0.064, 0.116, 0.012), glass(0.22), 0, 0.032, 0, g, false);
        mk(RB(0.166, 0.014, 0.122, 0.006), std('#2f6f8f', 0.38), 0, 0.07, 0, g);
        return 0.08;
      },
      spinach(g) {
        const lv = label(512, 512, (c, w, h) => { c.fillStyle = '#1f4a22'; c.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { c.save(); c.translate(rand() * w, rand() * h); c.rotate(rand() * 6.3); const s = 30 + rand() * 40; const gg = c.createLinearGradient(-s, 0, s, 0); gg.addColorStop(0, '#2f7a32'); gg.addColorStop(1, '#5aa84a'); c.fillStyle = gg; c.beginPath(); c.ellipse(0, 0, s, s * 0.55, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(200,240,180,.35)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-s, 0); c.lineTo(s, 0); c.stroke(); c.restore(); } c.fillStyle = 'rgba(250,248,240,.94)'; c.fillRect(0, h * 0.62, w, h * 0.2); c.fillStyle = '#2e6b46'; c.font = `800 62px ${FONT}`; c.fillText('Blattspinat', 40, h * 0.75); });
        const m = mk(RB(0.15, 0.042, 0.2, 0.019, 4), foodMat(phys({ color: '#ffffff', map: lv, roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.15 })), 0, 0.021, 0, g);
        m.rotation.y = 0.15;
        return 0.05;
      },
      tomato(g) {
        [[0, 0, 0], [0.068, 0, -0.01], [0.032, 0, -0.06]].forEach(([x, y, z], i) => {
          const m = mk(new T.SphereGeometry(0.033, 32, 20), foodMat(phys({ color: '#d32f22', roughness: 0.25, clearcoat: 0.9, clearcoatRoughness: 0.08 })), x, 0.028, z, g); m.scale.y = 0.84;
          const cx = mk(new T.ConeGeometry(0.014, 0.008, 5), foodMat(std('#3f7a2a', 0.6)), x, 0.057, z, g); cx.rotation.y = i;
        });
        return 0.075;
      },
      apple(g, n = 2) {
        const prof = smooth([[0, 0.006], [0.012, 0.001], [0.027, 0.007], [0.035, 0.024], [0.036, 0.042], [0.03, 0.058], [0.017, 0.066], [0.007, 0.062], [0, 0.056]], 30);
        const sk = label(256, 128, (c, w, h) => { c.fillStyle = '#b52a22'; c.fillRect(0, 0, w, h); for (let i = 0; i < 160; i++) { c.strokeStyle = `rgba(${rand() < 0.5 ? '240,190,70' : '120,10,10'},${0.2 + rand() * 0.25})`; c.lineWidth = 1 + rand() * 3; const x = rand() * w; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + (rand() - 0.5) * 10, h); c.stroke(); } });
        const geo = lathe(prof, 40);
        const pos = [[0, 0], [0.075, 0.02], [0.03, -0.065], [-0.04, 0.05]];
        for (let i = 0; i < n; i++) { const m = mk(geo, foodMat(phys({ color: '#ffffff', map: sk, roughness: 0.32, clearcoat: 0.55 })), pos[i][0], 0, pos[i][1], g); m.rotation.y = i * 2; mk(new T.CylinderGeometry(0.0022, 0.0018, 0.02, 6), std('#4a3420', 0.8), pos[i][0], 0.068, pos[i][1], g).rotation.z = 0.25; }
        return 0.08;
      },
      carrots(g) {
        const geo = lathe(smooth([[0, 0], [0.006, 0.006], [0.013, 0.05], [0.017, 0.11], [0.016, 0.14], [0.01, 0.148], [0, 0.15]], 24), 20);
        for (let i = 0; i < 5; i++) {
          const c = new T.Group(); g.add(c);
          mk(geo, foodMat(std('#e9762b', 0.55)), 0, 0, 0, c);
          for (let k = 0; k < 3; k++) { const l = mk(new T.CylinderGeometry(0.0018, 0.0025, 0.07, 5), foodMat(std('#5d9a3a', 0.6)), (k - 1) * 0.004, 0.18, 0, c); l.rotation.z = (k - 1) * 0.35; }
          c.rotation.z = Math.PI / 2 + (rand() - 0.5) * 0.2; c.rotation.y = (rand() - 0.5) * 0.4;
          c.position.set(0.08, 0.018 + (i % 2) * 0.025, (i - 2) * 0.038);
        }
        return 0.06;
      },
      milk(g) {
        const lab = label(256, 512, (c, w, h) => { c.fillStyle = '#fbfaf6'; c.fillRect(0, 0, w, h); c.fillStyle = '#2e6b46'; c.beginPath(); c.moveTo(0, h * 0.62); for (let x = 0; x <= w; x += 8) c.lineTo(x, h * 0.62 + Math.sin(x / 30) * 12); c.lineTo(w, h); c.lineTo(0, h); c.fill(); c.fillStyle = '#1c2621'; c.font = `800 46px ${FONT}`; c.fillText('Vollmilch', 18, h * 0.42); c.font = `700 36px ${FONT}`; c.fillStyle = '#fff'; c.fillText('1 l', 22, h * 0.86); });
        mk(new T.BoxGeometry(0.068, 0.18, 0.068), phys({ color: '#ffffff', map: lab, roughness: 0.4, clearcoat: 0.25 }), 0, 0.09, 0, g);
        const sh = new T.Shape(); sh.moveTo(-0.034, 0); sh.lineTo(0.034, 0); sh.lineTo(0, 0.028); sh.lineTo(-0.034, 0);
        mk(new T.ExtrudeGeometry(sh, { depth: 0.068, bevelEnabled: false }), std('#f6f4ee', 0.45), 0, 0.18, -0.034, g);
        mk(new T.BoxGeometry(0.004, 0.012, 0.068), std('#f6f4ee', 0.45), 0, 0.212, 0, g);
        return 0.23;
      },
      juice(g) {
        const prof = [[0, 0], [0.03, 0], [0.033, 0.006], [0.033, 0.15], [0.027, 0.176], [0.014, 0.196], [0.0135, 0.215]];
        mk(lathe(prof.map(([x, y]) => [x * 0.9, Math.min(y, 0.17)]), 32), foodMat(std('#f29a1f', 0.35)), 0, 0.002, 0, g);
        mk(lathe(prof, 40), glass(0.24), 0, 0, 0, g, false);
        mk(new T.CylinderGeometry(0.016, 0.016, 0.02, 24), std('#2e6b46', 0.4), 0, 0.225, 0, g);
        return 0.24;
      },
      eggs(g) {
        const prof = []; for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI; prof.push([Math.sin(a) * 0.021 * (1 + 0.13 * Math.cos(a)), (1 - Math.cos(a)) * 0.028]); }
        const geo = lathe(prof, 28);
        for (let i = 0; i < 6; i++) mk(geo, foodMat(std('#ead7b8', 0.65)), (i - 2.5) * 0.05, 0, 0, g);
        return 0.06;
      },
      butter(g) {
        const lab = label(256, 128, (c, w, h) => { const gr = c.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#e6c45a'); gr.addColorStop(1, '#b8902f'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = '#2e4a37'; c.font = `800 44px ${FONT}`; c.fillText('Butter', 50, 80); });
        mk(RB(0.1, 0.036, 0.058, 0.005), phys({ color: '#ffffff', map: lab, roughness: 0.28, metalness: 0.55, clearcoat: 0.5 }), 0, 0.018, 0, g);
        return 0.045;
      },
    };
    const PLACE = {
      joghurt: ['fridge', [-0.2, SHELVES[2] + 0.004, 0.08], (g) => { B.yogurt(g); const g2 = new T.Group(); g2.position.set(0.085, 0, 0.012); g.add(g2); return B.yogurt(g2); }],
      alt: ['fridge', [-0.23, SHELVES[2] + 0.004, -0.21], B.yogurt],
      kaese: ['fridge', [0.14, SHELVES[2] + 0.004, 0.06], B.cheese],
      pesto: ['fridge', [0.22, SHELVES[2] + 0.004, -0.2], B.pesto],
      poulet: ['fridge', [-0.17, SHELVES[1] + 0.004, 0.04], (g) => B.tray(g, '#f0b39d', 0.19, 0.13, 'poulet')],
      lachs: ['fridge', [0.18, SHELVES[1] + 0.004, 0.05], (g) => B.tray(g, '#f08a4b', 0.16, 0.11, 'lachs')],
      reste: ['fridge', [0.02, SHELVES[1] + 0.004, -0.19], B.lasagne],
      spinat: ['fridge', [-0.18, SHELVES[0] + 0.004, -0.02], B.spinach],
      tomaten: ['fridge', [0.15, SHELVES[0] + 0.004, 0.06], B.tomato],
      aepfel: ['fridge', [0.02, SHELVES[0] + 0.004, -0.14], (g) => B.apple(g, 2)],
      rueebli: ['fridge', [-0.1, 0.105, -0.05], B.carrots],
      milch: ['door', [0.22, BINS[0] + 0.004, -0.08], B.milk],
      saft: ['door', [0.46, BINS[0] + 0.004, -0.08], B.juice],
      butter: ['door', [0.38, BINS[1] + 0.004, -0.08], B.butter],
      eier: ['door', [0.38, BINS[2] + 0.004, -0.08], B.eggs],
    };
    const ringTex = tex(256, 256, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.18)'); gr.addColorStop(0.72, 'rgba(255,255,255,1)'); gr.addColorStop(0.8, 'rgba(255,255,255,0.25)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
    const glowTex = tex(128, 128, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
    const pickables = [];
    PRODUCTS.forEach((p) => {
      const [par, pos, build] = PLACE[p.id];
      const g = new T.Group();
      const f0 = food.length;
      const top = build(g) || 0.08;
      p.food = food.slice(f0);
      const box = new T.Box3().setFromObject(g); const size = box.getSize(new V3()); const ctr = box.getCenter(new V3());
      const r = Math.max(size.x, size.z) * 0.85 + 0.03;
      const aura = new T.Mesh(new T.PlaneGeometry(r * 2, r * 2), new T.MeshBasicMaterial({ map: ringTex, color: '#5fae7d', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
      aura.rotation.x = -Math.PI / 2; aura.position.set(ctr.x, 0.006, ctr.z); g.add(aura);
      const glow = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: '#5fae7d', transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
      glow.scale.setScalar(r * 2.6); glow.position.set(ctr.x, size.y * 0.5, ctr.z); g.add(glow);
      g.position.set(pos[0], pos[1], pos[2]);
      (par === 'door' ? pivot : fridge).add(g);
      g.traverse((o) => { if (o.isMesh && o !== aura) { o.userData.pid = p.id; pickables.push(o); } });
      Object.assign(p, { g, aura, glow, home: g.position.clone(), anchor: new V3(ctr.x, top + 0.02, ctr.z), auraV: 0, flyV: 0, outT: 0, rotV: 0, baseScale: 1 });
    });
    // decorative items so the fridge looks lived in (not tracked)
    const deco = (parent, x, y, z, fn) => { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); fn(g); return g; };
    const jar = (col, lid, h = 0.07, r = 0.03) => (g) => { mk(new T.CylinderGeometry(r - 0.003, r - 0.003, h - 0.012, 28), std(col, 0.5), 0, (h - 0.012) / 2 + 0.002, 0, g); mk(new T.CylinderGeometry(r, r, h, 28), glass(0.26), 0, h / 2, 0, g, false); mk(new T.CylinderGeometry(r + 0.002, r + 0.002, 0.014, 28), std(lid, 0.35, 0.7), 0, h + 0.006, 0, g); };
    deco(pivot, 0.2, BINS[1] + 0.004, -0.08, jar('#9c1f2b', '#d8d2c2'));
    deco(pivot, 0.56, BINS[1] + 0.004, -0.08, jar('#d9a521', '#2e6b46', 0.09, 0.026));
    deco(pivot, 0.62, BINS[0] + 0.004, -0.08, (g) => { const prof = [[0, 0], [0.032, 0], [0.034, 0.008], [0.034, 0.2], [0.02, 0.24], [0.014, 0.27], [0.014, 0.29]]; mk(lathe(prof, 36), phys({ color: '#cfe8f5', roughness: 0.05, transparent: true, opacity: 0.35, clearcoat: 1, depthWrite: false }), 0, 0, 0, g, false); mk(new T.CylinderGeometry(0.016, 0.016, 0.02, 20), std('#1b5f8a', 0.4), 0, 0.3, 0, g); });
    deco(fridge, 0.25, SHELVES[0] + 0.004, -0.2, jar('#b84a1b', '#2a2a2a', 0.1, 0.034));
    deco(fridge, -0.02, SHELVES[2] + 0.004, -0.22, jar('#e8dcc0', '#2e6b46', 0.06, 0.04));
    deco(fridge, 0.2, SHELVES[1] + 0.004, -0.21, (g) => { mk(RB(0.12, 0.05, 0.09, 0.01), std('#f2efe6', 0.35), 0, 0.025, 0, g); mk(RB(0.124, 0.012, 0.094, 0.005), std('#c63b2f', 0.4), 0, 0.054, 0, g); });

    // decorative apples in the bowl
    const bowlG = new T.Group(); bowlG.position.set(1.02, 0.935, -0.06); scene.add(bowlG); B.apple(bowlG, 4); bowlG.scale.setScalar(1.05);

    // ------------- atmosphere: dust in the lamp light, cold mist from the open fridge
    const moteN = 260, mp = new Float32Array(moteN * 3), mv = [];
    for (let i = 0; i < moteN; i++) { mp[i * 3] = lampX - 0.7 + rand() * 1.3; mp[i * 3 + 1] = 0.95 + rand() * 1.2; mp[i * 3 + 2] = -0.3 + rand() * 0.9; mv.push((rand() - 0.5) * 0.02, (rand() - 0.5) * 0.01, (rand() - 0.5) * 0.02); }
    const mg = new T.BufferGeometry(); mg.setAttribute('position', new T.BufferAttribute(mp, 3));
    const motes = new T.Points(mg, new T.PointsMaterial({ size: 0.012, map: glowTex, color: '#ffd9a6', transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
    scene.add(motes);
    const mistTex = tex(128, 128, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
    const mist = [];
    for (let i = 0; i < 34; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: mistTex, color: '#e9f4ff', transparent: true, opacity: 0, depthWrite: false })); scene.add(s); mist.push({ s, life: rand() * 5, max: 4 + rand() * 2, v: new V3() }); }
    const spawnMist = (m) => { m.life = 0; m.max = 3.5 + rand() * 2.5; m.s.position.set((rand() - 0.5) * 0.55, 0.12 + rand() * 0.25, 0.32); m.v.set((rand() - 0.5) * 0.06, -0.015 - rand() * 0.01, 0.1 + rand() * 0.12); };

    // ------------- phone with real screens
    const phone = new T.Group(); phone.position.set(...PH); scene.add(phone);
    const rr = (w, h, r) => { const s = new T.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; };
    const flat = (w, h, r) => { const geo = new T.ShapeGeometry(rr(w, h, r), 12); const p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + w / 2) / w, (p.getY(i) + h / 2) / h); return geo; };
    const PW = 0.358, PHh = 0.75, SW = 0.318, SH = SW / (780 / 1688), SY = -0.016;
    mk(RB(PW, PHh, 0.04, 0.052, 8), phys({ color: '#5a5f5c', metalness: 0.92, roughness: 0.28, clearcoat: 0.4 }), 0, 0, 0, phone);
    mk(flat(PW - 0.008, PHh - 0.008, 0.048), std('#050605', 0.2), 0, 0, 0.0202, phone, false);
    const scrMats = [0, 1].map(() => new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, transparent: true, opacity: 1 }));
    mk(flat(SW, SH, 0.036), scrMats[0], 0, SY, 0.0206, phone, false);
    mk(flat(SW, SH, 0.036), scrMats[1], 0, SY, 0.0208, phone, false);
    const halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: '#5fae7d', transparent: true, opacity: 0.22, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false }));
    halo.scale.set(1.5, 1.9, 1); halo.position.z = -0.12; phone.add(halo);
    scrMats[1].opacity = 0;
    mk(flat(0.085, 0.022, 0.011), new T.MeshBasicMaterial({ color: '#000' }), 0, 0.35, 0.021, phone, false);
    mk(flat(PW - 0.008, PHh - 0.008, 0.048), phys({ color: '#ffffff', roughness: 0.02, metalness: 0, transparent: true, opacity: 0.07, clearcoat: 1, envMapIntensity: 1.2, depthWrite: false }), 0, 0, 0.0212, phone, false);
    [[0.13, 0.05], [0.05, 0.08], [-0.04, 0.08]].forEach(([y, l], i) => mk(RB(0.006, l, 0.012, 0.003), std('#6a6f6c', 0.3, 0.9), i ? -PW / 2 - 0.002 : PW / 2 + 0.002, y + 0.05, 0, phone));
    const loader = new T.TextureLoader();
    const screenTex = SCREENS.map(([id]) => { const tx = loader.load(`img/screen-${id}.jpg`); tx.encoding = T.sRGBEncoding; tx.anisotropy = R.capabilities.getMaxAnisotropy(); return tx; });
    scrMats[0].map = screenTex[0]; scrMats[0].needsUpdate = true;
    let shownScreen = 0, fade = 1;
    phone.scale.setScalar(0.001); phone.visible = false;

    // ------------- state & loop
    const C = { pos: cam.position.clone(), tgt: new V3(0.2, 1, 0), door: 0, phone: 0, fly: 0, fov: 34, px: 0, py: 0 };
    const goal = { pos: new V3(), tgt: new V3() };
    const ray = new T.Raycaster(), ndc = new T.Vector2();
    let hoverId = null;
    addEventListener('pointermove', (e) => { ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); });
    canvas.addEventListener('click', () => { if (S.ch === 7 && hoverId) S.open = S.open === hoverId ? null : hoverId; });

    function computeGoal(v) {
      const portrait = innerWidth < 820 || innerWidth / innerHeight < 0.9;
      const d = v.d * (portrait ? 1.55 : 1);
      const f = new V3(...v.f);
      const dir = new V3(Math.sin(v.yaw) * Math.cos(v.pitch), Math.sin(v.pitch), Math.cos(v.yaw) * Math.cos(v.pitch));
      const right = new V3(Math.cos(v.yaw), 0, -Math.sin(v.yaw));
      goal.pos.copy(f).addScaledVector(dir, d);
      goal.tgt.copy(f);
      if (portrait) goal.tgt.y -= 0.26 * d; else goal.tgt.addScaledVector(right, -v.shift * d);
      return portrait;
    }
    function resize() { const w = innerWidth, h = innerHeight; R.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    addEventListener('resize', resize); resize();

    const tmp = new V3(), tmp2 = new V3();
    const orbit = new V3(0.3, 1.1, 1.2);
    let last = performance.now(), elapsed = 0;
    const tagRects = [];
    function frame(now) {
      const dt = Math.min(SNAP ? 0.5 : 0.05, (now - last) / 1000); last = now; elapsed += dt;
      const v = view();
      const portrait = computeGoal(v);
      const k = reduce ? 6 : 2.1;
      C.pos.x = damp(C.pos.x, goal.pos.x, k, dt); C.pos.y = damp(C.pos.y, goal.pos.y, k, dt); C.pos.z = damp(C.pos.z, goal.pos.z, k, dt);
      C.tgt.x = damp(C.tgt.x, goal.tgt.x, k, dt); C.tgt.y = damp(C.tgt.y, goal.tgt.y, k, dt); C.tgt.z = damp(C.tgt.z, goal.tgt.z, k, dt);
      C.px = damp(C.px, S.pointer.x, 2, dt); C.py = damp(C.py, S.pointer.y, 2, dt);
      C.fov = damp(C.fov, portrait ? 44 : 34, 3, dt);
      if (Math.abs(cam.fov - C.fov) > 0.01) { cam.fov = C.fov; cam.updateProjectionMatrix(); }
      const breathe = reduce ? 0 : Math.sin(elapsed * 0.25) * 0.03;
      cam.position.copy(C.pos);
      cam.position.x += C.px * 0.07 + breathe; cam.position.y += -C.py * 0.04;
      cam.lookAt(C.tgt);

      // door & lights
      C.door = damp(C.door, v.door, 2.4, dt);
      const dOpen = ease(clamp(C.door, 0, 1));
      pivot.rotation.y = -dOpen * 1.92;
      inL.intensity = dOpen * 0.55; inL2.intensity = dOpen * 0.3; inL3.intensity = dOpen * 0.55; spill.intensity = dOpen * 1.4;
      liner.emissiveIntensity = dOpen * 0.05;
      lightBar.material.color.setScalar(0.4 + dOpen * 0.6);

      // time & products
      if (S.playing && S.ch === 7) { S.day = Math.min(10, S.day + dt * 0.75); if (S.day >= 10) { S.playing = false; playIcon(); } timeUI(); }
      const tDay = S.ch === 7 ? S.day : 0;
      C.fly = damp(C.fly, v.fly, 1.8, dt);
      PRODUCTS.forEach((p, i) => {
        const L = p.days - tDay;
        const n = Math.floor(L + 1e-6);
        // ageing
        const rot = clamp(-L / 4, 0, 1);
        p.rotV = damp(p.rotV, rot, 3, dt);
        for (const f of p.food) f.m.color.copy(f.base).lerp(ROT, p.rotV * 0.6);
        // aura
        let a = 0, col = freshColor(n);
        if (v.tags === 'urgent' || v.tags === 'time') a = n <= 3 ? 1 : 0.35;
        if (v.tags === 'forgot') a = p.id === 'alt' ? 1 : 0;
        if (v.tags === 'rule') { const hit = S.ruleCat === 'crit' ? isCritical(p.cat) : p.cat === S.ruleCat; a = hit ? 1 : 0; col = isCritical(p.cat) ? '#eaa53f' : '#5fae7d'; }
        if (v.fly && (p.id === 'poulet' || p.id === 'spinat')) { a = 0.6; }
        if (p.out) a = 0;
        p.auraV = damp(p.auraV, a, 4, dt);
        const pulse = n <= 1 && !reduce ? 0.75 + 0.25 * Math.sin(elapsed * 4 + i) : 1;
        p.aura.material.color.set(col); p.glow.material.color.set(col);
        p.aura.material.opacity = p.auraV * 0.9 * pulse;
        p.glow.material.opacity = p.auraV * 0.28 * pulse;
        // out (eaten / discarded)
        p.outT = damp(p.outT, p.out ? 1 : 0, 3, dt);
        // recipe fly
        const flying = p.id === 'poulet' || p.id === 'spinat';
        const fk = flying ? ease(clamp(C.fly, 0, 1)) : 0;
        p.g.position.copy(p.home);
        if (fk > 0.001) {
          const ang = elapsed * 0.45 + (p.id === 'poulet' ? 0 : Math.PI);
          tmp.set(orbit.x + Math.cos(ang) * 0.17, orbit.y + Math.sin(elapsed * 1.3 + i) * 0.02 + (p.id === 'poulet' ? 0.04 : -0.04), orbit.z + Math.sin(ang) * 0.1);
          p.g.position.lerp(tmp, fk);
          p.g.rotation.set(Math.sin(elapsed * 0.7 + i) * 0.35 * fk, elapsed * 0.6 * fk, 0.25 * fk);
        } else p.g.rotation.set(0, 0, 0);
        const sc = (1 + 1.4 * fk) * (1 - p.outT);
        if ((fk > 0.05) !== !!p.flyShadowOff) { p.flyShadowOff = fk > 0.05; p.g.traverse((o) => { if (o.isMesh) o.castShadow = !p.flyShadowOff; }); }
        p.g.scale.setScalar(Math.max(0.0001, sc));
        p.g.position.y += p.out === 'eaten' ? p.outT * 0.12 : p.out === 'discarded' ? -p.outT * 0.05 : 0;
        p.g.visible = p.outT < 0.99;
      });

      // phone
      C.phone = damp(C.phone, v.phone, 2.6, dt);
      phone.visible = C.phone > 0.01;
      if (phone.visible) {
        const pk = ease(clamp(C.phone, 0, 1));
        phone.scale.setScalar(Math.max(0.001, pk));
        phone.position.set(PH[0], PH[1] + (1 - pk) * -0.25 + Math.sin(elapsed * 0.9) * 0.008, PH[2]);
        phone.rotation.set(-0.04 - C.py * 0.12, Math.sin(elapsed * 0.4) * 0.12 + C.px * 0.28 - 0.08, Math.sin(elapsed * 0.5) * 0.015);
        if (S.screen !== shownScreen && fade >= 1) { scrMats[1].map = screenTex[S.screen]; scrMats[1].needsUpdate = true; fade = 0; }
        if (fade < 1) {
          fade = Math.min(1, fade + dt * 2.2); scrMats[1].opacity = ease(fade);
          if (fade >= 1) { const target = scrMats[1].map; scrMats[0].map = target; scrMats[0].needsUpdate = true; scrMats[1].opacity = 0; shownScreen = screenTex.indexOf(target); }
        }
      }

      // atmosphere
      const pa = mg.attributes.position;
      for (let i = 0; i < moteN; i++) {
        let x = pa.getX(i) + mv[i * 3] * dt, y = pa.getY(i) + mv[i * 3 + 1] * dt + Math.sin(elapsed + i) * 0.0004, z = pa.getZ(i) + mv[i * 3 + 2] * dt;
        if (y < 0.95) y = 2.1; if (y > 2.15) y = 0.96; if (x < lampX - 0.75) x = lampX + 0.55; if (x > lampX + 0.6) x = lampX - 0.7;
        pa.setXYZ(i, x, y, z);
      }
      pa.needsUpdate = true;
      for (const m of mist) {
        m.life += dt; if (m.life > m.max) spawnMist(m);
        m.s.position.addScaledVector(m.v, dt); if (m.s.position.y < 0.03) { m.s.position.y = 0.03; m.v.y = 0; }
        const q = m.life / m.max;
        m.s.scale.setScalar(0.12 + q * 0.5);
        m.s.material.opacity = Math.sin(q * Math.PI) * 0.09 * dOpen;
      }

      // hover
      hoverId = null;
      if (S.ch === 7) {
        ray.setFromCamera(ndc, cam);
        const hit = ray.intersectObjects(pickables, false).find((h) => h.object.visible && h.object.parent.visible);
        if (hit) hoverId = hit.object.userData.pid;
      }
      canvas.style.cursor = hoverId ? 'pointer' : '';

      R.render(scene, cam);
      updateTags(v, tDay);
      requestAnimationFrame(frame);
    }
    const ROT = new T.Color('#6b5d45');

    function updateTags(v, tDay) {
      tagRects.length = 0;
      const W2 = innerWidth, H2 = innerHeight;
      const cp = (W2 < 820 || W2 / H2 < 0.9) && $('.copy', CH[S.ch].el);
      const lim = cp ? Math.min(H2 * 0.62, cp.getBoundingClientRect().top) : H2;
      const list = PRODUCTS.map((p) => {
        const n = Math.floor(p.days - tDay + 1e-6);
        let show = false, txt = rel(n), col = freshColor(n);
        if (v.tags === 'forgot') show = p.id === 'alt';
        else if (v.tags === 'urgent') show = n <= 3;
        else if (v.tags === 'time') show = !p.out && (n <= 1 || hoverId === p.id || S.open === p.id);
        else if (v.tags === 'rule') { show = S.ruleCat === 'crit' ? isCritical(p.cat) : p.cat === S.ruleCat; txt = isCritical(p.cat) ? 'heikel' : 'nicht heikel'; col = isCritical(p.cat) ? '#eaa53f' : '#5fae7d'; }
        if (C.fly > 0.5 && (p.id === 'poulet' || p.id === 'spinat')) { show = v.fly === 1; txt = rel(n); }
        if (!p.g.visible) show = false;
        tmp2.copy(p.anchor).multiplyScalar(1); p.g.localToWorld(tmp2);
        tmp2.project(cam);
        const x = (tmp2.x * 0.5 + 0.5) * W2, y = (-tmp2.y * 0.5 + 0.5) * H2;
        if (tmp2.z > 1 || x < 0 || x > W2 || y < 0 || y > H2) show = false;
        if (y > lim - 8) show = false;
        return { p, show, txt, col, x, y };
      }).sort((a, b) => b.y - a.y);
      for (const it of list) {
        const el = it.p.tag;
        el.classList.toggle('show', it.show);
        el.classList.toggle('open', S.open === it.p.id && S.ch === 7);
        if (!it.show) { el.style.pointerEvents = 'none'; continue; }
        el.style.pointerEvents = 'auto';
        el.style.setProperty('--c', it.col);
        const nEl = el.querySelector('.n'), eEl = el.querySelector('em');
        if (nEl.textContent !== it.p.name) nEl.textContent = it.p.name;
        if (eEl.textContent !== it.txt) eEl.textContent = it.txt;
        const w = el.offsetWidth || 150, h = 32;
        let y = it.y, lift = 0;
        for (let tries = 0; tries < 6; tries++) {
          const clash = tagRects.some((r) => Math.abs(r.x - it.x) < (r.w + w) / 2 + 6 && Math.abs(r.y - (y - lift)) < h);
          if (!clash) break; lift += h + 2;
        }
        tagRects.push({ x: it.x, y: y - lift, w });
        el.querySelector('.stem').style.height = 16 + lift + 'px';
        el.style.transform = `translate(${it.x}px, ${y}px) translate(-50%, -100%)`;
      }
    }
    three = { start: () => requestAnimationFrame(frame) };
  }

  // ---------------------------------------------------------------- boot
  function boot() {
    let ok = true;
    try { init3D(); } catch (e) { ok = false; console.warn('3D disabled:', e); document.body.classList.add('no3d'); }
    const h = (location.hash || '').slice(1);
    const ci = Math.max(0, CH.findIndex((c) => c.id === h));
    go(ci, 0);
    if (ok) three.start();
    setTimeout(() => $('#loader').classList.add('done'), ok ? 300 : 0);
  }
  const fontsReady = document.fonts && document.fonts.load ? Promise.all([document.fonts.load('800 40px Figtree'), document.fonts.load('600 20px Figtree')]) : Promise.resolve();
  Promise.race([fontsReady, wait(2500)]).then(boot, boot);
})();
