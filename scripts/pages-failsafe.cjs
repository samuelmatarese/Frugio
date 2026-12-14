// Makes the GitHub Pages site robust against a deploy in the middle of a visit. GitHub Pages lets browsers and its CDN
// keep a page for about 10 minutes, so right after a deploy a cached index.html can ask for scripts that the new
// build has renamed (the app's bundles carry a hash in their names) or mix old and new files of the presentation.
//
// - The app (app/index.html, 404.html): a script that fails to load reloads the page once with a fresh query string
//   (?r=…), which neither the browser cache nor the CDN has seen. If the app still shows nothing after 15 s, a short
//   message with a reload button replaces the white page.
// - The presentation (index.html, notes.html, app.js): its own scripts and the notes tab get ?v=<build>, so one visit
//   never mixes two builds.
//
// Usage: node scripts/pages-failsafe.cjs <out dir> <build id>   (called by scripts/build-pages.sh)
const fs = require('fs');
const path = require('path');

const [out, build] = process.argv.slice(2);
if (!out || !build) { console.error('Usage: node scripts/pages-failsafe.cjs <out dir> <build id>'); process.exit(1); }

// ASSUMPTION: this message is shown before React starts, so it cannot use src/strings/de.ts; the texts are kept here.
const head = `<script>
(function () {
  var KEY = 'frugio-retry';
  function fresh() { var u = new URL(location.href); u.searchParams.set('r', Date.now().toString(36)); return u.href; }
  // once per tab and 30 s: a script that really is missing must not reload forever
  window.__frugioRetry = function () {
    var t = 0; try { t = +sessionStorage.getItem(KEY) || 0; sessionStorage.setItem(KEY, String(Date.now())); } catch (e) {}
    if (Date.now() - t > 30000) location.replace(fresh());
  };
  setTimeout(function () {
    var root = document.getElementById('root');
    if (!root || root.childElementCount) return;
    var d = document.createElement('div');
    d.setAttribute('style', 'position:fixed;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;background:#f7f5ef;color:#1d2b24;font:16px/1.4 system-ui,sans-serif;text-align:center');
    d.innerHTML = '<b>Der Prototyp lädt nicht.</b><span>Bitte neu laden.</span>';
    var b = document.createElement('button');
    b.textContent = 'Neu laden';
    b.setAttribute('style', 'font:inherit;font-weight:600;padding:10px 22px;border:0;border-radius:999px;background:#1f6b4a;color:#fff');
    b.onclick = function () { location.replace(fresh()); };
    d.appendChild(b); document.body.appendChild(d);
  }, 15000);
})();
</script>`;

function patchApp(file) {
  if (!fs.existsSync(file)) return;
  let html = fs.readFileSync(file, 'utf8');
  html = html.replace('</head>', head + '\n</head>');
  html = html.replace(/<script src="([^"]+)" defer><\/script>/g, '<script src="$1" defer onerror="__frugioRetry()"></script>');
  fs.writeFileSync(file, html);
}
patchApp(path.join(out, 'app', 'index.html'));
patchApp(path.join(out, '404.html'));

function stamp(file, pairs) {
  let html = fs.readFileSync(file, 'utf8');
  for (const [from, to] of pairs) {
    if (!html.includes(from)) throw new Error(`${file}: «${from}» not found`);
    html = html.split(from).join(to);
  }
  fs.writeFileSync(file, html);
}
const v = encodeURIComponent(build);
stamp(path.join(out, 'index.html'), [
  ['src="mirror.js"', `src="mirror.js?v=${v}"`],
  ["load('world.js')", `load('world.js?v=${v}')`],
  ["load('app.js')", `load('app.js?v=${v}')`],
]);
stamp(path.join(out, 'notes.html'), [['src="mirror.js"', `src="mirror.js?v=${v}"`]]);
stamp(path.join(out, 'app.js'), [["window.open('notes.html'", `window.open('notes.html?v=${v}'`]]);
// ---- offline: a service worker keeps the whole site in the browser (scripts/pages-sw.js)
const files = [];
(function walk(dir) {
  for (const n of fs.readdirSync(dir)) {
    const f = path.join(dir, n), rel = path.relative(out, f).split(path.sep).join('/');
    if (fs.statSync(f).isDirectory()) walk(f);
    else if (!/^(sw\.js|\.nojekyll)$/.test(rel)) files.push(rel);
  }
})(out);
fs.writeFileSync(path.join(out, 'sw.js'), fs.readFileSync(path.join(__dirname, 'pages-sw.js'), 'utf8')
  .replace("'__BUILD__'", JSON.stringify(build.slice(0, 12))).replace('__FILES__', JSON.stringify(files)));
// the site's root as seen from the app's pages (their scripts load from /<repo>/app/_expo/…)
const appHtml = fs.existsSync(path.join(out, 'app', 'index.html')) ? fs.readFileSync(path.join(out, 'app', 'index.html'), 'utf8') : '';
const root = (/src="(\/[^"]*?\/)app\/_expo\//.exec(appHtml) || [])[1];
const register = (swUrl) => `<script>
if ('serviceWorker' in navigator && window.isSecureContext && !/[?&]sw=0/.test(location.search)) addEventListener('load', function () { navigator.serviceWorker.register(${swUrl}).catch(function (e) { console.warn('offline copy not available:', e); }); });
</script>`;
const inject = (file, snippet) => { if (!fs.existsSync(file)) return; fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace('</body>', snippet + '\n</body>')); };
inject(path.join(out, 'index.html'), register("'sw.js'"));
if (root) { inject(path.join(out, 'app', 'index.html'), register(JSON.stringify(root + 'sw.js'))); inject(path.join(out, '404.html'), register(JSON.stringify(root + 'sw.js'))); }
// the speaker notes show how far the offline copy is (only there: the presentation itself is projected)
inject(path.join(out, 'notes.html'), register("'sw.js'") + `
<div id="offl" title="Die ganze Präsentation mit der App ist im Browser gespeichert und läuft dann ohne Internet" style="position:fixed;left:14px;bottom:10px;z-index:99;font:12px/1.3 system-ui,sans-serif;color:#9db8a8;pointer-events:none"></div>
<script>
(function () {
  if (!('serviceWorker' in navigator)) return;
  var el = document.getElementById('offl');
  navigator.serviceWorker.addEventListener('message', function (e) {
    var d = e.data || {}; if (d.type !== 'frugio-offline') return;
    if (d.error) el.textContent = 'Offline-Kopie unvollständig, wird beim nächsten Öffnen ergänzt';
    else if (d.ready) el.textContent = '✓ Offline bereit';
    else if (d.total) el.textContent = 'Offline-Kopie wird gespeichert … ' + Math.round(100 * d.done / d.total) + ' %';
  });
  navigator.serviceWorker.ready.then(function (r) { if (r.active) r.active.postMessage({ type: 'frugio-offline?' }); });
})();
</script>`);
console.log(`Offline: sw.js keeps ${files.length} files (build ${build.slice(0, 12)})`);
console.log(`Failsafe: app reloads once on a missing script; presentation scripts stamped ?v=${build}`);
