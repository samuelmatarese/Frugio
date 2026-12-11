// Renders the presentation into two PDFs for handing in:
//   Frugio-Praesentation.pdf          one page per step, as on the projector (16:9)
//   Frugio-Praesentation-Notizen.pdf  the same pages, each with its speaker note, presenter and time budget
// Text stays text: only the 3D scene (with the dark scrim and veil over it) goes in as a picture; slide copy, tags,
// numbers and the notes are printed by Chromium as real, selectable and searchable text.
// Every step is shown in the real page (?snap: animations settle at once; ?rest=1: the still image is then refined by
// supersampling) at a fixed pixel density (default 1.5: 2400×1350 rendered pixels) with 64 refining frames, so the
// pictures are cleaner than on any screen; JPEG quality 85 keeps the files small.
//
// Usage: serve the built site (scripts/build-pages.sh, SKIP_APP=1 is enough), then
//   node scripts/showcase-pdf.cjs http://localhost:8000/ [--out dist-pdf] [--samples 64] [--quality 85] [--scale 1.5] [--workers 4] [--limit n] [--reuse]
// Split over several machines (the workflow does this): each renders a share of the pages into OUT/pages/, then one
// joins them:
//   node scripts/showcase-pdf.cjs <URL> --shard 2/6 --out dist-pdf     (pages 2, 8, 14, ... only, no PDFs)
//   node scripts/showcase-pdf.cjs --assemble --out dist-pdf            (the two PDFs from OUT/pages/)
// Needs Playwright with Chromium and pdf-lib (not project dependencies; the workflow presentation-pdf.yml installs them).
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { PDFDocument } = require('pdf-lib');

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf('--' + name); if (i < 0) return def; const v = args[i + 1]; args.splice(i, 2); return v; };
const OUT = path.resolve(opt('out', 'dist-pdf'));
const SAMPLES = +opt('samples', 64); // supersampled frames per still
const QUALITY = +opt('quality', 85); // JPEG quality of the scene pictures
const LIMIT = +opt('limit', 0); // only the first n steps (for trying it out)
const REUSE = args.includes('--reuse') && args.splice(args.indexOf('--reuse'), 1); // keep pages already in OUT/pages/
const SHARD = (opt('shard', '1/1').match(/^(\d+)\/(\d+)$/) || [0, 1, 1]).slice(1).map(Number); // [k, n]: this machine's share
const ASSEMBLE = args.includes('--assemble') && args.splice(args.indexOf('--assemble'), 1); // only join OUT/pages/
const ANGLE = opt('angle', 'swiftshader'); // WebGL backend (software: swiftshader; with Mesa installed e.g. vulkan or gl)
const WORKERS = Math.max(1, +opt('workers', Math.min(4, require('os').cpus().length))); // browsers side by side
const W = 1600, H = 900, DPR = +opt('scale', 1.5); // scene picture: 1600×900 times this
const base = args[0];
if (!base && !ASSEMBLE) { console.error('Usage: node scripts/showcase-pdf.cjs <presentation URL> [--out dir] [--samples n] [--quality q] [--limit n]'); process.exit(1); }
const NH = 620; // height of the notes area below the slide on the notes pages (CSS px)

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// speaker notes: [stage directions] set apart, **keywords** in bold, paragraphs kept
const noteHtml = (t) => esc(t || '').split(/\n{2,}/).map((p) => '<p>' + p.replace(/\[([^\]]+)\]/g, '<span class="dir">$1</span>').replace(/\*\*([^*]+)\*\*/g, '<b class="kw">$1</b>').replace(/\n/g, '<br>') + '</p>').join('');
// a chapter's notes are one text or one per step, the last one covering the remaining steps; a page standing for
// several steps carries each of their texts once
const noteFor = (C, from, to) => { const n = [].concat(C.notes || []), out = []; for (let s = from; s <= to; s++) { const t = n[Math.min(s, n.length - 1)]; if (t && !out.includes(t)) out.push(t); } return out.join('\n\n'); };
const frames = (page, n = 2) => page.evaluate((k) => new Promise((r) => { const f = () => (--k > 0 ? requestAnimationFrame(f) : r()); requestAnimationFrame(f); }), n);

// One worker: its own browser with the presentation, rendering every n-th step. Software WebGL uses about one CPU
// core per browser, so the steps are spread over several browsers side by side.
async function worker(w, n, browserArgs, log) {
  const browser = await chromium.launch({ args: browserArgs, headless: ANGLE === 'swiftshader' }) // Mesa needs a display (xvfb-run);
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: DPR });
  page.on('pageerror', (e) => console.error(`[${w}] page error:`, e.message));
  const url = new URL(base);
  url.searchParams.set('snap', '1'); // animations settle at once
  url.searchParams.set('rest', '1'); // ...and the still image is refined
  url.searchParams.set('q', 'high'); // full quality, whatever this machine would choose
  url.searchParams.set('pr', String(DPR)); // render at the full pixel density, not within the screen's pixel budget
  url.searchParams.set('acc', String(SAMPLES)); // refining frames per still
  url.searchParams.set('live', '0'); // the phone shows screenshots, not the live app
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#loader').classList.contains('done'), null, { timeout: 3600000, polling: 1000 });
  await page.emulateMedia({ media: 'screen' }); // print the page as it looks, not with print styles
  await page.addStyleTag({ content: `
    #hud,#notes,#loader,.hint{display:none!important}
    .caret{animation:none!important}
    html.pdf-scene #deck, html.pdf-scene #ppt, html.pdf-scene #tags, html.pdf-scene #protobadge{visibility:hidden!important}
    html.pdf-print #bg, html.pdf-print #gl, html.pdf-print #scrim, html.pdf-print #veil{visibility:hidden!important}
    #pdfscene{position:fixed;inset:0;width:100%;height:100%;display:block}
    html, body{overflow:hidden!important}` });
  await page.evaluate(() => document.fonts.ready);

  // the presentation's own state, over the channel the notes tab uses
  const state = await page.evaluate(() => new Promise((resolve) => {
    const bc = new BroadcastChannel('frugio-notes');
    bc.onmessage = (e) => { if (e.data && e.data.type === 'state') { bc.close(); resolve(e.data); } };
    bc.postMessage({ type: 'hello' });
  }));
  // the pages: per chapter the steps listed in its pdf field (app.js), each standing for the steps since the last page
  // (a step that only adds to the one before it is shown once, in the end state); without the field every step
  const all = [];
  let g = 0;
  state.chapters.forEach((C, ch) => {
    if (C.backup) return; // backup slides for questions are not part of the talk
    let from = 0;
    for (let step = 0; step < C.steps; step++, g++) {
      if (C.pdf && !C.pdf.includes(step)) continue;
      all.push({ ch, step, from, g }); from = step + 1;
    }
  });
  const total = LIMIT ? Math.min(LIMIT, all.length) : all.length;
  const done = [];
  const share = (i) => i % SHARD[1] === SHARD[0] - 1;
  const fileOf = ({ ch, step, g: gi }) => path.join(OUT, 'pages', `${String(gi + 1).padStart(2, '0')}-${state.chapters[ch].id}-${step + 1}.pdf`);
  const kept = (i) => REUSE && fs.existsSync(fileOf(all[i]));
  // pages kept from before go to the first worker, the ones to render are dealt out evenly
  const todo = [...Array(total).keys()].filter((i) => share(i) && !kept(i));
  const mine = [...(w === 0 ? [...Array(total).keys()].filter((i) => share(i) && kept(i)) : []), ...todo.filter((_, k) => k % n === w)];
  for (const i of mine) {
    const { ch, step, from } = all[i], C = state.chapters[ch];
    const file = fileOf(all[i]);
    const meta = { i, total, title: C.title, from, step, steps: C.steps, time: C.time, note: noteFor(C, from, step), by: null };
    const by = Array.isArray(C.by) ? C.by[Math.min(step, C.by.length - 1)] : C.by;
    meta.by = by && state.presenters ? (state.presenters[by] || {}).name || by : null;
    if (kept(i)) { fs.writeFileSync(file.replace(/\.pdf$/, '.json'), JSON.stringify(meta)); done.push({ ...meta, pdf: fs.readFileSync(file) }); log(`${i + 1}/${total} ${C.id} ${step + 1}/${C.steps} (kept from before)`); continue; }
    await page.evaluate(([c, s]) => { const bc = new BroadcastChannel('frugio-notes'); bc.postMessage({ type: 'goto', ch: c, step: s }); bc.close(); }, [ch, step]);
    await page.waitForTimeout(5000); // camera move and slide animations
    await page.mouse.move(W - 2, H - 2); // keep the pointer off hover effects
    // refined still: wait for the supersampled frames (bounded: a view that keeps moving goes as it is)
    const ok = await page.waitForFunction((k) => (window.__acc || 0) >= k, SAMPLES, { timeout: 900000, polling: 500 }).then(() => true, () => false);
    // 1. the scene alone (with scrim and veil, whose blur a PDF cannot hold), as a picture
    await page.evaluate(() => document.documentElement.classList.add('pdf-scene'));
    await frames(page);
    const jpg = await page.screenshot({ type: 'jpeg', quality: QUALITY });
    // 2. the page printed over that picture: everything else stays text and vector
    await page.evaluate((src) => {
      const im = document.createElement('img'); im.id = 'pdfscene'; im.src = src; document.body.prepend(im);
      document.documentElement.classList.remove('pdf-scene'); document.documentElement.classList.add('pdf-print');
      return im.decode();
    }, 'data:image/jpeg;base64,' + jpg.toString('base64'));
    const pdf = await page.pdf({ width: W + 'px', height: H + 'px', printBackground: true, pageRanges: '1' });
    // each finished page right away in OUT/pages/, to look at while the rest still renders
    fs.mkdirSync(path.join(OUT, 'pages'), { recursive: true });
    fs.writeFileSync(file, pdf);
    fs.writeFileSync(file.replace(/\.pdf$/, '.json'), JSON.stringify(meta));
    await page.evaluate(() => { document.getElementById('pdfscene').remove(); document.documentElement.classList.remove('pdf-print'); });
    done.push({ ...meta, pdf });
    log(`${i + 1}/${total} ${C.id} ${step + 1}/${C.steps}${ok ? '' : ' (not fully refined)'}`);
  }
  await browser.close();
  return done;
}

(async () => {
  const t0 = Date.now();
  const log = (m) => console.log(`${m} (${Math.round((Date.now() - t0) / 1000)} s)`);
  let pages;
  if (ASSEMBLE) {
    // the pages rendered before (also on other machines), with what each stands for
    const dir = path.join(OUT, 'pages');
    pages = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => ({ ...JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')), pdf: fs.readFileSync(path.join(dir, f.replace(/\.json$/, '.pdf'))) })).sort((x, y) => x.i - y.i);
    const want = pages.length ? pages[0].total : 0;
    if (!want || pages.length !== want || pages.some((p, k) => p.i !== k)) throw new Error(`OUT/pages/ holds ${pages.length} of ${want} pages`);
  } else {
    // software WebGL: runs on machines and CI runners without a GPU
    const browserArgs = [`--use-angle=${ANGLE}`, '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
    const results = await Promise.all(Array.from({ length: WORKERS }, (_, w) => worker(w, WORKERS, browserArgs, log)));
    pages = results.flat().sort((x, y) => x.i - y.i);
    if (SHARD[1] > 1) { console.log(`shard ${SHARD.join('/')}: ${pages.length} pages in ${OUT}/pages/`); return; }
  }
  const slides = pages.map((p) => p.pdf);
  const browser = await chromium.launch();

  fs.mkdirSync(OUT, { recursive: true });
  // slides: the single pages joined
  const deck = await PDFDocument.create();
  for (const bytes of slides) { const src = await PDFDocument.load(bytes); const [p] = await deck.copyPages(src, [0]); deck.addPage(p); }
  deck.setTitle('Frugio – Präsentation'); deck.setLanguage('de-CH');
  fs.writeFileSync(path.join(OUT, 'Frugio-Praesentation.pdf'), await deck.save());

  // notes: Chromium prints the notes text below an empty slide area, the slide page goes into that area as it is
  const fonts = path.join(__dirname, '..', 'showcase', 'vendor', 'fonts', 'fonts.css');
  const html = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="file://${fonts}"><style>
    @page { size: ${W}px ${H + NH}px; margin: 0 } html, body { margin: 0; background: #fff }
    section { width: ${W}px; height: ${H + NH}px; break-after: page; overflow: hidden; box-sizing: border-box; padding-top: ${H}px }
    .txt { padding: 34px 64px; font: 24px/1.5 Figtree, system-ui, sans-serif; color: #1c2621 }
    .meta { font-size: 17px; color: #6b7a72; letter-spacing: .02em; margin-bottom: 12px }
    .meta b { color: #1f6b46; font-weight: 700 }
    p { margin: 0 0 .6em } .dir { font-style: italic; color: #a06a12; font-size: .78em } .kw { font-weight: 800; color: #0f1a14 }</style>
    ${pages.map((p) => `<section><div class="txt"><div class="meta"><b>${esc(p.title)}</b> · ${p.from < p.step ? `Schritte ${p.from + 1}–${p.step + 1}` : `Schritt ${p.step + 1}`} von ${p.steps}${p.time ? ' · Kapitel ca. ' + esc(p.time) : ''}${p.by ? ' · ' + esc(p.by) : ''}</div>${noteHtml(p.note)}</div></section>`).join('\n')}`;
  const f = path.join(OUT, '.notes.html');
  fs.writeFileSync(f, html);
  const pp = await browser.newPage();
  await pp.goto('file://' + f, { waitUntil: 'load' });
  await pp.evaluate(() => document.fonts.ready);
  const notes = await PDFDocument.load(await pp.pdf({ preferCSSPageSize: true, printBackground: true }));
  fs.rmSync(f);
  const np = notes.getPages();
  for (let i = 0; i < np.length && i < slides.length; i++) {
    const [emb] = await notes.embedPdf(slides[i], [0]);
    const { width, height } = np[i].getSize(), s = width / emb.width;
    np[i].drawPage(emb, { x: 0, y: height - emb.height * s, width, height: emb.height * s });
  }
  notes.setTitle('Frugio – Präsentation mit Notizen'); notes.setLanguage('de-CH');
  fs.writeFileSync(path.join(OUT, 'Frugio-Praesentation-Notizen.pdf'), await notes.save());
  for (const n of ['Frugio-Praesentation.pdf', 'Frugio-Praesentation-Notizen.pdf']) console.log(path.join(OUT, n), (fs.statSync(path.join(OUT, n)).size / 1048576).toFixed(1) + ' MB');
  console.log(`${pages.length} pages in ${Math.round((Date.now() - t0) / 60000)} min`);
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
