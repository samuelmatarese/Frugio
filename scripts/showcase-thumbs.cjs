// Renders one small JPEG per presentation step into showcase/img/slides/<chapter>-<step>.jpg.
// The notes tab shows them next to each note and behind the tiles of its slide menu, so it never renders the
// 3D scene itself. Run again after changing a slide.
//
// Usage: serve the showcase (see showcase/README.md, «Lokal ansehen»), then
//   node scripts/showcase-thumbs.cjs http://localhost:3000/Frugio/
// Needs Playwright with Chromium (not a project dependency: `npx -y playwright install chromium` once,
// then run with NODE_PATH pointing at it, or wherever Playwright is already installed).
// Option: --three <dir> serves three.js from a local copy of the npm package instead of jsDelivr; once per version
// the page loads (r187, and r147 for the bloom pass).
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const threeDirs = []; for (let i; (i = args.indexOf('--three')) >= 0;) threeDirs.push(args.splice(i, 2)[1]);
const base = args[0];
if (!base) { console.error('Usage: node scripts/showcase-thumbs.cjs <presentation URL> [--three <dir>]'); process.exit(1); }
const OUT = path.join(__dirname, '..', 'showcase', 'img', 'slides');

(async () => {
  // software WebGL, so it also runs on machines and containers without a GPU
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  // 1280×800 at half density gives 640×400 pictures
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 0.5 });
  if (threeDirs.length) {
    // each --three is a local copy of the npm package; requests go to the copy of the version they ask for
    const byVersion = Object.fromEntries(threeDirs.map((d) => [JSON.parse(fs.readFileSync(path.join(d, 'package.json'))).version, d]));
    await page.route(/cdn\.jsdelivr\.net\/npm\/three@/, (r) => {
      const u = new URL(r.request().url()).pathname, v = /three@([\d.]+)\//.exec(u)[1];
      if (!byVersion[v]) return r.continue();
      return r.fulfill({ path: path.join(byVersion[v], u.replace(/\/npm\/three@[\d.]+\//, '')), contentType: 'text/javascript' });
    });
  }
  const url = new URL(base);
  url.searchParams.set('snap', '1'); // settles animations fast
  url.searchParams.set('live', '0'); // the phone shows screenshots, not the live app
  await page.goto(url.href, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#loader').classList.contains('done'), null, { timeout: 300000 });
  // only the slide itself: no navigation bar, notes box or cursor-driven hover
  await page.addStyleTag({ content: '#hud,#notes,#loader{display:none!important}' });

  // the presentation's own state, over the same channel the notes tab uses
  const chapters = await page.evaluate(() => new Promise((resolve) => {
    const bc = new BroadcastChannel('frugio-notes');
    bc.onmessage = (e) => { if (e.data && e.data.type === 'state') { bc.close(); resolve(e.data.chapters); } };
    bc.postMessage({ type: 'hello' });
  }));
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) if (f.endsWith('.jpg')) fs.unlinkSync(path.join(OUT, f));

  for (let ch = 0; ch < chapters.length; ch++) {
    for (let step = 0; step < chapters[ch].steps; step++) {
      await page.evaluate(([c, s]) => { const bc = new BroadcastChannel('frugio-notes'); bc.postMessage({ type: 'goto', ch: c, step: s }); bc.close(); }, [ch, step]);
      await page.waitForTimeout(step === 0 ? 4500 : 3000); // camera move and slide animations
      const file = path.join(OUT, `${chapters[ch].id}-${step}.jpg`);
      await page.screenshot({ path: file, type: 'jpeg', quality: 70 });
      console.log(path.relative(process.cwd(), file), Math.round(fs.statSync(file).size / 1024) + ' KB');
    }
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
