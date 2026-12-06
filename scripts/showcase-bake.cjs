// Offline bake of the showcase kitchen: writes showcase/img/bake/ (manifest.json, tex/*.png, light.txt).
// Opens the presentation with ?bake=1 in a headless Chromium. The page renders the direct light with many
// hundreds of jittered shadow maps, path traces indirect light, ambient occlusion and light probes on the CPU
// (showcase/bake.js, in web workers), captures the reflections, and hands everything over. This script packs it:
//   tex/       the procedural textures as PNG (lossless), so visitors skip computing them
//   light.txt  base64 of the gzip of lightmaps, probes and reflections (RGBE / 8 bit / float), byte-delta filtered
// The files carry a hash of the scene code; after any change to world.js or the slide data the page ignores
// them (and computes on the device as before) until this script runs again.
//
// Usage: node scripts/showcase-bake.cjs [--three <dir>]... [--q "n=1024&gi=1024&..."]
// Takes about 6 minutes on four cores with software WebGL. Needs Playwright with Chromium, as
// scripts/showcase-thumbs.cjs. --three serves three.js from a local copy of the npm package instead of jsDelivr (give it once per version the
// page loads: r187, and r147 for the bloom pass).
// Sample counts (URL parameters of the page): n, nd (shadow maps for lamp/window and with the door open),
// map (shadow map size), gi, gi2 (rays per texel, first and second bounce), ao, aor (rays, reach in m), pr (probe rays).
const fs = require('fs');
const path = require('path');
const http = require('http');
const zlib = require('zlib');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i >= 0 ? args.splice(i, 2)[1] : null; };
const threeDirs = []; for (let d; (d = opt('--three'));) threeDirs.push(d);
const extra = opt('--q') || '';
const ROOT = path.join(__dirname, '..', 'showcase');
const OUT = path.join(ROOT, 'img', 'bake');
const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };

// the showcase as GitHub Pages serves it (index.html wrapped as in scripts/build-pages.sh), without img/bake/
const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/' || p === '/index.html') {
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end('<!doctype html>\n<html lang="de">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n</head>\n<body>\n' + fs.readFileSync(path.join(ROOT, 'index.html')) + '\n</body>\n</html>\n');
    return;
  }
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT + path.sep) || f.startsWith(OUT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--max-old-space-size=8192'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  if (threeDirs.length) {
    // each --three is a local copy of the npm package; requests go to the copy of the version they ask for
    const byVersion = Object.fromEntries(threeDirs.map((d) => [JSON.parse(fs.readFileSync(path.join(d, 'package.json'))).version, d]));
    await page.route(/cdn\.jsdelivr\.net\/npm\/three@/, (r) => {
      const u = new URL(r.request().url()).pathname, v = /three@([\d.]+)\//.exec(u)[1];
      if (!byVersion[v]) return r.continue();
      return r.fulfill({ path: path.join(byVersion[v], u.replace(/\/npm\/three@[\d.]+\//, '')), contentType: 'text/javascript' });
    });
  }
  page.on('console', (m) => { const t = m.text(); if (t.startsWith('[bake]') || m.type() === 'error') console.log(t); });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  const t0 = Date.now();
  await page.goto(`http://127.0.0.1:${port}/index.html?bake=1&q=high&live=0${extra ? '&' + extra : ''}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__bakeOut, null, { timeout: 0, polling: 5000 });
  console.log(`bake finished in the page after ${Math.round((Date.now() - t0) / 1000)} s, packing`);

  // pull the results out piece by piece (base64), keeping each transfer small
  const hash = await page.evaluate(() => window.__bakeOut.hash);
  const meta = await page.evaluate(() => window.__bakeOut.light.meta);
  const names = await page.evaluate(() => Object.keys(window.__bakeOut.light.entries));
  const b64 = `(u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }`;
  const light = [];
  for (const name of names) {
    const e = await page.evaluate(([n, f]) => {
      const e = window.__bakeOut.light.entries[n], d = e.data, u8 = new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
      return { w: e.w, h: e.h, type: e.type, data: (0, eval)(f)(u8) };
    }, [name, b64]);
    light.push({ name, w: e.w, h: e.h, type: e.type, buf: Buffer.from(e.data, 'base64') });
  }
  // textures: PNG-encoded by the browser (opaque pixels, so lossless)
  const texCount = await page.evaluate(() => window.__bakeOut.tex.length);
  const tex = [];
  for (let k = 0; k < texCount; k++) {
    const t = await page.evaluate(async ([k, f]) => {
      const e = window.__bakeOut.tex[k];
      const png = async (im) => { if (!im) return null; const c = new OffscreenCanvas(im.width, im.height); c.getContext('2d').putImageData(im, 0, 0); return (0, eval)(f)(new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer())); };
      return e.k === 's' ? { k: 's', i: e.i, w: e.w, h: e.h, col: await png(e.col), rough: await png(e.rough) } : { k: 'n', i: e.i, w: e.w, h: e.h, img: await png(e.img) };
    }, [k, b64]);
    tex.push(t);
  }
  await browser.close(); server.close();

  // textures: one PNG file each in img/bake/tex/ (only types a static host or a claude.ai artifact serves)
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(path.join(OUT, 'tex'), { recursive: true });
  const put = (s, name) => { if (!s) return null; fs.writeFileSync(path.join(OUT, 'tex', name), Buffer.from(s, 'base64')); return 'tex/' + name; };
  const texEntries = tex.map((t) => (t.k === 's' ? { k: 's', i: t.i, w: t.w, h: t.h, col: put(t.col, `s${t.i}-col.png`), rough: put(t.rough, `s${t.i}-rough.png`) } : { k: 'n', i: t.i, w: t.w, h: t.h, img: put(t.img, `n${t.i}.png`) }));
  // light.txt: entries 4-byte aligned (float views), byte delta with stride 4 (neighbouring texels are similar), gzip,
  // then base64 so that it is a text file every host serves (the host's own compression wins most of the base64 back)
  const parts = []; let loff = 0;
  const lightEntries = light.map((e) => {
    const b = Buffer.from(e.buf), filter = e.type === 'f32' ? null : 'sub';
    if (filter) for (let i = b.length - 1; i >= 4; i--) b[i] = (b[i] - b[i - 4]) & 255;
    const pad = (4 - (b.length % 4)) % 4, r = { name: e.name, w: e.w, h: e.h, type: e.type, off: loff, len: b.length, filter };
    parts.push(b, Buffer.alloc(pad)); loff += b.length + pad; return r;
  });
  fs.writeFileSync(path.join(OUT, 'light.txt'), zlib.gzipSync(Buffer.concat(parts), { level: 9 }).toString('base64'));
  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify({ hash, tex: { entries: texEntries }, light: { file: 'light.txt', entries: lightEntries, meta } }));
  const kb = (f) => Math.round(fs.statSync(path.join(OUT, f)).size / 1024) + ' KB';
  console.log(`img/bake/: ${tex.length} textures in tex/, light.txt ${kb('light.txt')} (${light.length} entries), hash ${hash}`);
})().catch((e) => { console.error(e); process.exit(1); });
