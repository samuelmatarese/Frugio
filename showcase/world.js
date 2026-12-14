// Frugio showcase: the real-time 3D kitchen.
// Everything is procedural: geometry, PBR textures (colour, normal, roughness), lighting and the camera pipeline.
// Requires three.js r187 and its addons, gathered into one THREE global by index.html (r147 light units restored there).
window.FrugioWorld = function (ctx) {
  'use strict';
  const { S, PRODUCTS, view, isCritical, freshColor, rel, playIcon, timeUI, SCREENS, PH, reduce, SNAP, $, ease, clamp, damp } = ctx;
  const T = THREE, V3 = T.Vector3;
  // Offline bake run (scripts/showcase-bake.cjs opens the page with ?bake=1): everything that is precomputed is
  // computed here at settings no visitor's device could afford, then handed to the script, which writes img/bake/.
  // Otherwise ctx.pack holds those files when they were baked from exactly this scene (FrugioWorld.preload checks
  // a hash of this code); without them (stale bake, artifact, old browser) the page computes everything itself.
  const BAKE = /[?&]bake=1/.test(location.search);
  const PACK = !BAKE && ctx.pack ? ctx.pack : null;
  const SCENE_HASH = BAKE ? window.FrugioWorld.sceneHash(ctx) : null; // before the build adds its own fields to the data
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

  // ------------------------------------------------------------------ renderer
  const canvas = $('#gl');
  const R = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
  // ?pr=2 and ?acc=96: a fixed pixel density and more refining frames, for renders of the stills (scripts/showcase-pdf.cjs)
  const PR_FORCE = +(/[?&]pr=([\d.]+)/.exec(location.search) || [])[1] || 0, ACC_FORCE = +(/[?&]acc=(\d+)/.exec(location.search) || [])[1] || 0;
  let PR = PR_FORCE || Math.max(0.75, Math.min(devicePixelRatio || 1, 1.75, Math.sqrt(3.7e6 / Math.max(1, innerWidth * innerHeight)))); // pixel budget of the high level (see tierPR)
  R.setPixelRatio(PR);
  R.outputColorSpace = T.LinearSRGBColorSpace; // the grading pass does the tone curve + sRGB
  R.toneMapping = T.NoToneMapping;
  R.shadowMap.enabled = true;
  R.shadowMap.type = T.VSMShadowMap; // blurred shadow maps: soft penumbras like real light through a window
  if (T.RectAreaLightUniformsLib) T.RectAreaLightUniformsLib.init();
  const ANISO = Math.min(8, R.capabilities.getMaxAnisotropy());
  const scene = new T.Scene();
  scene.background = new T.Color('#05080a');
  scene.fog = new T.Fog(0x05080a, 6, 14);
  const pm = new T.PMREMGenerator(R);
  // three.js' studio room (RoomEnvironment, MIT) as it was in r147: later versions changed its layout and light
  // units, which made every reflection about twice as bright. Copied here so the reflections stay as tuned
  const studio = (() => {
    const g = new T.Scene(), box = new T.BoxGeometry(); box.deleteAttribute('uv');
    const add = (mat, p, s, ry = 0) => { const m = new T.Mesh(box, mat); m.position.set(...p); m.scale.set(...s); m.rotation.y = ry; g.add(m); };
    const light = new T.PointLight(0xffffff, 5, 28, 2); light.position.set(0.418, 16.199, 0.3); g.add(light);
    add(new T.MeshStandardMaterial({ side: T.BackSide }), [-0.757, 13.219, 0.717], [31.713, 28.305, 28.591]);
    const bm = new T.MeshStandardMaterial();
    [[[-10.906, 2.009, 1.846], [2.328, 7.905, 4.651], -0.195], [[-5.607, -0.754, -0.758], [1.97, 1.534, 3.955], 0.994], [[6.167, 0.857, 7.803], [3.927, 6.285, 3.687], 0.561],
      [[-2.017, 0.018, 6.124], [2.002, 4.566, 2.064], 0.333], [[2.291, -0.756, -2.621], [1.546, 1.552, 1.496], -0.286], [[-2.193, -0.369, -5.547], [3.875, 3.487, 2.986], 0.516]].forEach(([p2, s2, r2]) => add(bm, p2, s2, r2));
    const lamp = (i) => { const m = new T.MeshBasicMaterial(); m.color.setScalar(i); return m; };
    [[50, [-16.116, 14.37, 8.208], [0.1, 2.428, 2.739]], [50, [-16.109, 18.021, -8.207], [0.1, 2.425, 2.751]], [17, [14.904, 12.198, -1.832], [0.15, 4.265, 6.331]],
      [43, [-0.462, 8.89, 14.52], [4.38, 5.441, 0.088]], [20, [3.235, 11.486, -12.541], [2.5, 2, 0.1]], [100, [0, 20, 0], [1, 0.1, 1]]].forEach(([i, p2, s2]) => add(lamp(i), p2, s2));
    return g;
  })();
  scene.environment = pm.fromScene(studio, 0.04).texture;
  // Since r16x three.js prefilters environments into a mipmapped cube. It is closer to the true light than r147's
  // (r147 over-lit surfaces facing the studio's lamps and under-lit those facing away), but the kitchen was tuned
  // with r147, and most of its surfaces face sideways. Scaled to the levels measured in r147 on this scene: the
  // studio's reflections to 0.48, its diffuse fill to 0.48 * 0.76
  scene.environmentIntensity = 0.48;
  // Once the kitchen is captured (setEnv), it replaces the studio as every surface's environment: reflections at
  // their true strength (intensity 1), the diffuse part raised by ENV_FILL, since the capture only holds the light
  // that reaches the capture point and the dark corners would otherwise drop to black. ?env=studio keeps the old
  // look for comparison, ?envk= tunes the fill
  const ENV_STUDIO = /[?&]env=studio/.test(location.search);
  const ENV_FILL = ENV_STUDIO ? 0.76 : +((/[?&]envk=([\d.]+)/.exec(location.search) || [])[1] || 1.9);
  const ibl = T.ShaderChunk.envmap_physical_pars_fragment, iblFrom = 'return PI * envMapColor.rgb * envMapIntensity;';
  if (ibl.includes(iblFrom)) T.ShaderChunk.envmap_physical_pars_fragment = ibl.replace(iblFrom, `return PI * envMapColor.rgb * envMapIntensity * ${ENV_FILL.toFixed(3)};`);
  // Specular anti-aliasing (Kaplanyan / Tokuyoshi): where the normal map's normals vary faster than a pixel can
  // show (tile cushions and grout seen from afar, brushed metal, stone pores), the highlight is widened by that
  // variance instead of flickering as single bright pixels. three.js only does this for the geometry's normal.
  { const lp = T.ShaderChunk.lights_physical_fragment, at = 'material.roughness += geometryRoughness;';
    if (lp.includes(at)) T.ShaderChunk.lights_physical_fragment = lp.replace(at, at + `
vec3 saDx = dFdx( normal ), saDy = dFdy( normal );
#ifndef SA_CAP
#define SA_CAP 0.18
#endif
float saA2 = pow2( pow2( max( material.roughness, 0.045 ) ) ) + min( 0.5 * ( dot( saDx, saDx ) + dot( saDy, saDy ) ), SA_CAP );
material.roughness = sqrt( sqrt( saA2 ) );`); }
  const cam = new T.PerspectiveCamera(34, 1, 0.02, 40);
  cam.position.set(4, 1.6, 8);
  const ENV = 0.26;
  scene.matrixWorldAutoUpdate = false; // updated once per frame in frame(), not once per render pass
  if (SNAP) R.info.autoReset = false; // test runs: count every render call of a frame
  let shadowDirty = true; // shadow maps are only re-rendered when something that casts a shadow moved
  let photoReady; const photoLoaded = new Promise((r) => (photoReady = r)); // the photo-relief dish is built asynchronously
  const pending = [photoLoaded];

  // ------------------------------------------------------------------ procedural texture toolkit
  let sd = 11;
  const rand = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const TIME_CH = ctx.chIndex ? ctx.chIndex('zeit') : 7; // the time machine chapter
  const PERM = new Uint16Array(512), VAL = new Float32Array(256);
  for (let i = 0; i < 256; i++) { PERM[i] = i; VAL[i] = rand(); }
  for (let i = 255; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); const t = PERM[i]; PERM[i] = PERM[j]; PERM[j] = t; }
  for (let i = 0; i < 256; i++) PERM[i + 256] = PERM[i];
  const hash = (x, y) => VAL[PERM[(PERM[x & 255] + (y & 255)) & 511]];
  const hash1 = (n) => VAL[PERM[(n * 7 + 13) & 255]];
  function vn(x, y, px, py) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const x0 = ((xi % px) + px) % px, y0 = ((yi % py) + py) % py, x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(x0, y0), b = hash(x1, y0), c = hash(x0, y1), d = hash(x1, y1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  // tileable fractal noise on the unit square; bx/by are base periods (integers)
  function fbm(u, v, bx, by = bx, oct = 4) { let s = 0, a = 0.5, n = 0, fx = bx, fy = by; for (let i = 0; i < oct; i++) { s += a * vn(u * fx, v * fy, fx, fy); n += a; a *= 0.5; fx *= 2; fy *= 2; } return s / n; }
  // jittered-grid cells (Worley-like): returns {d, r, h} distance to nearest cell feature, its radius and hash
  function cells(u, v, n) {
    const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y);
    let best = 9, br = 0, bh = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = ((xi + i) % n + n) % n, cy = ((yi + j) % n + n) % n;
      const h = hash(cx * 3 + 1, cy * 5 + 2), h2 = hash(cx * 7 + 3, cy * 11 + 5);
      const px = xi + i + 0.15 + 0.7 * h, py = yi + j + 0.15 + 0.7 * h2;
      const d = Math.hypot(x - px, y - py);
      if (d < best) { best = d; br = h2; bh = h; }
    }
    return { d: best, r: br, h: bh };
  }
  const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  // One pass produces colour, height and roughness. fn(u,v) -> { c:[r,g,b], h, r }
  // Procedural textures are cached in the bake (img/bake/tex/): with the files, surface() and normalCanvas() draw
  // the stored pixels instead of evaluating noise per pixel. Calls are matched by their order (the code is the same,
  // the hash says so) and size. A texture whose recipe draws random numbers is never cached, so the random sequence
  // that everything after it (geometry, scratches, fingerprints) depends on stays exactly the same.
  const texLog = BAKE ? [] : null;
  let surfI = 0, normI = 0;
  const fromCache = (e, w, h) => { const c = mkCanvas(w, h); c.getContext('2d').drawImage(e, 0, 0); return c; };
  function surface(w, h, fn) {
    const i = surfI++, e = PACK && PACK.tex && PACK.tex.s[i];
    if (e && e.w === w && e.h === h && e.col) return { col: fromCache(e.col, w, h), rough: fromCache(e.rough, w, h), H: null, w, h };
    const sd0 = sd;
    const col = mkCanvas(w, h), rough = mkCanvas(w, h);
    const ci = col.getContext('2d').createImageData(w, h), ri = rough.getContext('2d').createImageData(w, h);
    const H = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      const v = 1 - (y + 0.5) / h;
      for (let x = 0; x < w; x++) {
        const o = fn((x + 0.5) / w, v, x, y), i = y * w + x, k = i * 4;
        const c = o.c || [1, 1, 1];
        ci.data[k] = clamp(c[0], 0, 1) * 255; ci.data[k + 1] = clamp(c[1], 0, 1) * 255; ci.data[k + 2] = clamp(c[2], 0, 1) * 255; ci.data[k + 3] = 255;
        const r = clamp(o.r === undefined ? 0.5 : o.r, 0, 1) * 255; ri.data[k] = ri.data[k + 1] = ri.data[k + 2] = r; ri.data[k + 3] = 255;
        H[i] = o.h || 0;
      }
    }
    col.getContext('2d').putImageData(ci, 0, 0); rough.getContext('2d').putImageData(ri, 0, 0);
    if (texLog) texLog.push({ k: 's', i, w, h, col: sd === sd0 ? ci : null, rough: sd === sd0 ? ri : null });
    return { col, rough, H, w, h };
  }
  function normalCanvas(H, w, h, str) {
    const i = normI++, e = PACK && PACK.tex && PACK.tex.n[i];
    if (e && e.w === w && e.h === h && e.img) return fromCache(e.img, w, h);
    const c = mkCanvas(w, h), im = c.getContext('2d').createImageData(w, h), d = im.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const l = H[y * w + ((x - 1 + w) % w)], r = H[y * w + ((x + 1) % w)], t = H[((y - 1 + h) % h) * w + x], b = H[((y + 1) % h) * w + x];
      let nx = (l - r) * str, ny = (b - t) * str, nz = 1; const L = Math.hypot(nx, ny, nz); nx /= L; ny /= L; nz /= L;
      const k = (y * w + x) * 4; d[k] = (nx * 0.5 + 0.5) * 255; d[k + 1] = (ny * 0.5 + 0.5) * 255; d[k + 2] = (nz * 0.5 + 0.5) * 255; d[k + 3] = 255;
    }
    c.getContext('2d').putImageData(im, 0, 0);
    if (texLog) texLog.push({ k: 'n', i, w, h, img: im });
    return c;
  }
  function tx(c, o = {}) {
    const t = new T.CanvasTexture(c);
    t.colorSpace = o.srgb ? T.SRGBColorSpace : T.NoColorSpace;
    t.anisotropy = ANISO;
    t.wrapS = t.wrapT = T.RepeatWrapping;
    if (o.rep) t.repeat.set(o.rep[0], o.rep[1]);
    return t;
  }
  // full PBR set from a surface() result
  function pbr(sf, nStr, rep) { return { map: tx(sf.col, { srgb: true, rep }), roughnessMap: tx(sf.rough, { rep }), normalMap: tx(normalCanvas(sf.H, sf.w, sf.h, nStr), { rep }) }; }
  function draw(w, h, fn, o) { const c = mkCanvas(w, h); fn(c.getContext('2d'), w, h); return tx(c, o); }
  function fingerprint(g, cx, cy, s, rot, a) {
    g.save(); g.translate(cx, cy); g.rotate(rot); g.lineWidth = 0.9;
    for (let i = 1; i < 11; i++) { g.strokeStyle = `rgba(255,255,255,${a * (1 - i / 13)})`; g.setLineDash([2 + rand() * 6, 1 + rand() * 2]); g.beginPath(); g.ellipse(0, 0, i * s * 0.11, i * s * 0.15, 0, rand() * 0.6, Math.PI * 2 - rand() * 0.6); g.stroke(); }
    g.restore(); g.setLineDash([]);
  }
  function smudges(g, w, h, n, a, area) {
    for (let k = 0; k < n; k++) {
      const x = (area ? area[0] + rand() * area[2] : rand()) * w, y = (area ? area[1] + rand() * area[3] : rand()) * h, r = (0.03 + rand() * 0.09) * w;
      const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r, r * (0.4 + rand() * 0.6), rand() * 3, 0, 7); g.fill();
    }
  }
  function scratches(g, w, h, n, a) { g.lineCap = 'round'; for (let k = 0; k < n; k++) { g.strokeStyle = `rgba(255,255,255,${a * (0.4 + rand() * 0.6)})`; g.lineWidth = 0.5 + rand() * 0.8; const x = rand() * w, y = rand() * h, an = rand() * 6.28, l = 4 + rand() * 28; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(an) * l * 0.5 + rand() * 3, y + Math.sin(an) * l * 0.5, x + Math.cos(an) * l, y + Math.sin(an) * l); g.stroke(); } }
  const grayTex = (w, h, fn, rep) => { const sf = surface(w, h, (u, v) => ({ r: fn(u, v) })); return tx(sf.rough, { rep }); };

  // ------------------------------------------------------------------ materials
  const std = (color, roughness = 0.5, metalness = 0, o = {}) => new T.MeshStandardMaterial(Object.assign({ color, roughness, metalness, envMapIntensity: ENV }, o));
  const phys = (o) => new T.MeshPhysicalMaterial(Object.assign({ envMapIntensity: ENV }, o));

  // enamel: orange peel + fingerprints near the handle + micro scratches
  const peel = surface(256, 256, (u, v) => ({ h: fbm(u, v, 24, 24, 3) }));
  const peelN = tx(normalCanvas(peel.H, 256, 256, 2.2), { rep: [3, 3] });
  const enamelR = (() => {
    const sf = surface(512, 512, (u, v) => ({ r: 0.17 + 0.06 * fbm(u, v, 3, 3, 4) + 0.06 * Math.pow(fbm(u, v, 40, 40, 2), 3) }));
    const g = sf.rough.getContext('2d');
    smudges(g, 512, 512, 18, 0.07);
    smudges(g, 512, 512, 10, 0.12, [0.78, 0.12, 0.2, 0.4]);
    for (let k = 0; k < 9; k++) fingerprint(g, (0.8 + rand() * 0.16) * 512, (0.12 + rand() * 0.38) * 512, 26 + rand() * 12, rand() * 3, 0.16);
    for (let k = 0; k < 5; k++) fingerprint(g, rand() * 512, rand() * 512, 24 + rand() * 10, rand() * 3, 0.1);
    scratches(g, 512, 512, 90, 0.22);
    return tx(sf.rough);
  })();
  const enamel = phys({ color: '#1a4d33', roughness: 1, roughnessMap: enamelR, normalMap: peelN, normalScale: new T.Vector2(0.1, 0.1), metalness: 0, clearcoat: 1, clearcoatRoughness: 0.55, clearcoatRoughnessMap: enamelR, clearcoatNormalMap: peelN, clearcoatNormalScale: new T.Vector2(0.18, 0.18), envMapIntensity: 0.2 });

  // the door is touched every day: denser prints and a greasy, slightly grimy zone around the handle (door only)
  const doorR = (() => {
    const c = mkCanvas(512, 512), g = c.getContext('2d'); g.drawImage(enamelR.image, 0, 0, 512, 512);
    smudges(g, 512, 512, 16, 0.18, [0.8, 0.1, 0.18, 0.45]);
    for (let k = 0; k < 18; k++) fingerprint(g, (0.83 + rand() * 0.15) * 512, (0.1 + rand() * 0.44) * 512, 22 + rand() * 12, rand() * 3, 0.26);
    for (let k = 0; k < 4; k++) fingerprint(g, (0.6 + rand() * 0.2) * 512, (0.2 + rand() * 0.4) * 512, 24, rand() * 3, 0.14);
    return tx(c);
  })();
  const doorWear = draw(512, 512, (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 30; k++) { const x = (0.84 + rand() * 0.14) * w, y = (0.12 + rand() * 0.4) * h, r = (0.01 + rand() * 0.04) * w; const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(150,150,140,0.12)'); gr.addColorStop(1, 'rgba(150,150,140,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
    for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(60,60,58,${0.5 + rand() * 0.4})`; g.beginPath(); g.ellipse((0.86 + rand() * 0.12) * w, (0.15 + rand() * 0.4) * h, 0.6 + rand() * 1.4, 0.5 + rand(), rand() * 3, 0, 7); g.fill(); } // tiny chips in the enamel
  }, { srgb: true });
  const brushed = (() => { const sf = surface(256, 256, (u, v) => ({ r: 0.1 + 0.16 * fbm(u, v, 128, 2, 3) })); const g = sf.rough.getContext('2d'); smudges(g, 256, 256, 8, 0.25); return tx(sf.rough); })();
  // polished chrome: very low roughness with faint polishing marks and smudges; its reflections come from a
  // cube-map capture of this kitchen (see captureEnv), so it mirrors the lamp, tiles and floor instead of a white studio
  const chromeR = (() => { const sf = surface(256, 256, (u, v) => ({ r: 0.05 + 0.05 * fbm(u, v, 96, 2, 3) })); const g = sf.rough.getContext('2d'); smudges(g, 256, 256, 6, 0.3); for (let k = 0; k < 3; k++) fingerprint(g, rand() * 256, rand() * 256, 30, rand() * 3, 0.5); scratches(g, 256, 256, 25, 0.25); return tx(sf.rough); })();
  const chrome = std('#fbfbfa', 1, 1, { roughnessMap: chromeR, envMapIntensity: 1.0 });
  // the handle's grip zone: hand-polished, a little duller, scratched and printed by fingers
  const gripR = (() => {
    const sf = surface(256, 256, (u, v) => { const band = sstep(0.25, 0.4, v) * (1 - sstep(0.6, 0.75, v)); return { r: 0.05 + 0.04 * fbm(u, v, 96, 2, 3) + band * (0.07 + 0.09 * fbm(u, v, 40, 6, 2)) }; });
    const g = sf.rough.getContext('2d'); for (let k = 0; k < 10; k++) fingerprint(g, rand() * 256, (0.3 + rand() * 0.4) * 256, 26, rand() * 3, 0.3); scratches(g, 256, 256, 40, 0.25);
    return tx(sf.rough);
  })();
  const chromeGrip = std('#f4f3ef', 1, 1, { roughnessMap: gripR, envMapIntensity: 1.0 });
  // brushed brass for the cabinet handles (linear values, ColorManagement is off): warm, a little duller than chrome
  const brassR = (() => { const sf = surface(256, 256, (u, v) => ({ r: 0.2 + 0.12 * fbm(u * 0.2, v * 6, 24, 48, 3) })); const g = sf.rough.getContext('2d'); smudges(g, 256, 256, 6, 0.25); for (let k = 0; k < 3; k++) fingerprint(g, rand() * 256, rand() * 256, 30, rand() * 3, 0.3); return tx(sf.rough); })();
  const brass = std('#e0b860', 1, 1, { roughnessMap: brassR, envMapIntensity: 1.0 });

  const smudgeR = (() => { const sf = surface(512, 512, (u, v) => ({ r: 0.03 + 0.03 * fbm(u, v, 6, 6, 3) })); const g = sf.rough.getContext('2d'); smudges(g, 512, 512, 12, 0.18); for (let k = 0; k < 6; k++) fingerprint(g, rand() * 512, rand() * 512, 30, rand() * 3, 0.35); scratches(g, 512, 512, 30, 0.2); return tx(sf.rough); })();
  const glassMat = (o = {}) => phys(Object.assign({ color: '#ffffff', metalness: 0, roughness: 1, roughnessMap: smudgeR, transmission: 1, thickness: 0.006, ior: 1.5, envMapIntensity: 0.7, specularIntensity: 1 }, o));

  // liner plastic with baked corner occlusion (each box face maps 0..1)
  const linerTex = surface(256, 256, (u, v) => { const e = Math.min(u, 1 - u, v, 1 - v); const ao = 1 - 0.5 * Math.pow(1 - sstep(0, 0.26, e), 2); const n = 0.97 + 0.03 * fbm(u, v, 8, 8, 2); return { c: [0.9 * ao * n, 0.885 * ao * n, 0.85 * ao * n], h: fbm(u, v, 64, 64, 2), r: 0.42 + 0.08 * fbm(u, v, 4, 4, 2) }; });
  const liner = std('#ffffff', 1, 0, Object.assign(pbr(linerTex, 0.6), { normalScale: new T.Vector2(0.15, 0.15), emissive: new T.Color('#fff3dc'), emissiveIntensity: 0, envMapIntensity: 0.1 })); // enclosed: hardly any room light reaches in

  // scanned materials from ambientCG (CC0): colour, roughness and normal maps, seamless, loaded as JPEG.
  // `rep` is the texture repeat on the mesh's 0..1 UVs; the colour maps are tinted with the material colour
  // decoded off the main thread (ImageBitmap), so large JPEGs do not freeze the loading screen when uploaded
  const ld = typeof createImageBitmap === 'function' ? new T.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) : null, ldImg = new T.TextureLoader();
  const loadTex = (url, done) => {
    if (!ld) return ldImg.load(url, done, undefined, done);
    const t2 = new T.Texture(); t2.flipY = false; // the bitmap is already flipped
    ld.load(url, (bm) => { t2.image = bm; t2.needsUpdate = true; done(); }, undefined, done);
    return t2;
  };
  const scan = (f, srgb, rep) => { let done; pending.push(new Promise((r) => (done = r))); const t2 = loadTex(`img/${f}`, done); t2.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t2.wrapS = t2.wrapT = T.RepeatWrapping; t2.repeat.set(rep[0], rep[1]); t2.anisotropy = ANISO; return t2; };
  const scanSet = (id, rep, col = true) => Object.assign(col ? { map: scan(`${id}_color.jpg`, true, rep) } : {}, { roughnessMap: scan(`${id}_rough.jpg`, false, rep), normalMap: scan(`${id}_normal.jpg`, false, rep) });

  // oak plank floor («WoodFloor051»): one texture covers 3.6 m (boards of about 15 cm) on the 16 m floor,
  // stained towards walnut by the material colour
  const woodSet = scanSet('woodfloor051', [16 / 3.6, 16 / 3.6]);

  // glazed green subway tiles («Tiles032», 4 x 12 per texture): one texture covers 0.9 m, tiles of 22.5 x 7.5 cm.
  // The scan's tiles are nearly flat; its normal map has a rounded cushion edge added (about 1/7 of the tile
  // height) so each tile catches the lamp along its edges like real glazed tiles, and its grout is darkened
  const tileSet = scanSet('tiles032', [10.8 / 0.9, 4.2 / 0.9]);

  // the worktop: a scanned white marble («Marble001») with soft grey-green veins; one texture repeat covers
  // about 66 cm of the 2.64 m worktop
  const stoneSet = scanSet('marble001', [4, 1]);

  // painted wood («PaintedWood009A»): only its brush relief and roughness, the cabinets keep their own colour
  const paintSet = scanSet('paintedwood009a', [2, 2], false);

  // oiled oak for the chopping board («Wood026»): one texture covers about 1 m, the grain runs along the board
  const boardSet = scanSet('wood026', [0.38, 0.27]);

  // contact shadow textures (alpha)
  const blobA = grayTex(128, 128, (u, v) => { const d = Math.hypot(u - 0.5, v - 0.5) * 2; return Math.pow(clamp(1 - d, 0, 1), 1.6); });
  const rectA = grayTex(128, 128, (u, v) => { const dx = Math.max(0, Math.abs(u - 0.5) - 0.3), dy = Math.max(0, Math.abs(v - 0.5) - 0.3); return Math.pow(clamp(1 - Math.hypot(dx, dy) / 0.2, 0, 1), 1.8); });
  const shadowMat = (a, op) => new T.MeshBasicMaterial({ color: 0x000000, alphaMap: a, transparent: true, opacity: op, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -4 });
  const contact = (parent, w, d, x, y, z, op = 0.6, rect = false) => { const m = new T.Mesh(new T.PlaneGeometry(w, d), shadowMat(rect ? rectA : blobA, op)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.renderOrder = 1; parent.add(m); return m; };
  const wallShadow = (w, h, x, y, z, op) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), shadowMat(rectA, op)); m.position.set(x, y, z); scene.add(m); return m; };

  // ------------------------------------------------------------------ product surface sets
  // red apple skin (photo reference: red apples on a board under one warm light): deep crimson with fine darker
  // streaks running stem to calyx, the yellow ground showing through in patches, yellow-green in the stem cavity,
  // and many tiny pale lenticels. Moderately glossy: a soft, broad highlight, no lacquer
  const appleSkin = surface(1024, 512, (u, v) => {
    const streak = fbm(u, v, 70, 3, 3), blush = fbm(u, v, 3, 2, 3), fine = fbm(u, v, 24, 12, 2);
    const red = mix3(mix3([0.6, 0.09, 0.08], [0.46, 0.05, 0.06], sstep(0.3, 0.85, streak) * 0.7), [0.72, 0.2, 0.11], sstep(0.55, 0.8, fine) * 0.25);
    const ground = sstep(0.62, 0.8, blush) * 0.6 + sstep(0.86, 1, v) * 0.85 + sstep(0.14, 0, v) * 0.7; // patches, stem cavity, calyx
    let c = mix3(red, mix3([0.86, 0.6, 0.24], [0.7, 0.66, 0.26], sstep(0.9, 1, v)), clamp(ground - (streak - 0.5) * 0.5, 0, 1));
    const ln = vn(u * 420, v * 210, 420, 210), dot = sstep(0.86, 0.95, ln);
    c = mix3(c, [0.93, 0.74, 0.52], dot * 0.42);
    return { c, h: dot * 0.12 + fbm(u, v, 5, 3, 3) * 0.25, r: 0.34 + 0.1 * fbm(u, v, 8, 4, 2) + dot * 0.12 };
  });
  const appleSet = pbr(appleSkin, 3);
  const tomatoSkin = surface(256, 256, (u, v) => { const n = fbm(u, v, 6, 6, 3); let c = [0.72 + 0.1 * n, 0.08 + 0.05 * n, 0.05]; if (v > 0.9) c = mix3(c, [0.55, 0.5, 0.14], sstep(0.9, 0.99, v) * 0.6); return { c, h: n * 0.4, r: 0.16 + 0.08 * fbm(u, v, 10, 10, 2) }; });
  const tomatoSet = pbr(tomatoSkin, 2);
  const meat = surface(256, 256, (u, v) => { const fib = fbm(u, v, 4, 36, 3), mem = sstep(0.6, 0.72, fbm(u, v, 3, 10, 3)); const c = mix3(mix3([0.88, 0.62, 0.56], [0.97, 0.8, 0.74], fib), [0.99, 0.94, 0.9], mem * 0.7); return { c, h: fib * 0.6 + mem * 0.3, r: 0.22 + 0.35 * fbm(u, v, 6, 6, 2) }; });
  const meatSet = pbr(meat, 3);
  // carrot skin (photo reference: whole washed carrot): an even, matte orange with a faint pale bloom, fine and
  // sparse growth rings that break off instead of circling the root, a few small root scars, the trimmed crown darker
  const carrotSkin = surface(256, 512, (u, v) => {
    const tone = fbm(u, v, 3, 6, 3), lng = fbm(u, v, 22, 2, 2);
    let c = mix3([0.92, 0.42, 0.1], [0.78, 0.3, 0.05], tone * 0.8 + (lng - 0.5) * 0.5);
    c = mix3(c, [0.97, 0.7, 0.5], sstep(0.6, 0.85, fbm(u, v, 4, 10, 3)) * 0.1); // dry pale bloom
    const ring = sstep(0.7, 0.86, vn(u * 8, v * 110, 8, 110)) * sstep(0.25, 0.5, fbm(u, v, 9, 3, 2));
    const scar = sstep(0.92, 0.98, vn(u * 36, v * 140, 36, 140));
    c = mix3(mix3(c, [0.66, 0.26, 0.05], ring * 0.45), [0.98, 0.66, 0.4], sstep(0.86, 0.95, vn(u * 8, v * 110 + 0.35, 8, 110)) * ring * 0.25); // a dark groove with a pale lip
    c = mix3(c, [0.62, 0.38, 0.2], scar * 0.55);
    c = mix3(c, [0.55, 0.38, 0.14], sstep(0.95, 1, v) * 0.7); // the cut crown
    return { c, h: lng * 0.25 + fbm(u, v, 6, 20, 3) * 0.4 - ring * 0.9 - scar * 0.4, r: 0.58 + 0.14 * fbm(u, v, 6, 12, 2) + scar * 0.1 };
  });
  const carrotSet = pbr(carrotSkin, 4);
  const eggShell = surface(256, 256, (u, v) => { const s = vn(u * 90, v * 60, 90, 60), sp = s > 0.83 ? 1 : 0; return { c: mix3([0.86 + 0.04 * fbm(u, v, 4, 4, 2), 0.71, 0.54], [0.6, 0.43, 0.29], sp * 0.7), h: fbm(u, v, 32, 32, 2) * 0.5, r: 0.62 }; });
  const eggSet = pbr(eggShell, 1);
  const crinkle = surface(256, 256, (u, v) => { const n = Math.abs(fbm(u, v, 5, 5, 4) - 0.5) * 2; return { h: 1 - n, r: 0.18 + 0.2 * n }; });
  const crinkleN = tx(normalCanvas(crinkle.H, 256, 256, 9));
  const crinkleR = tx(crinkle.rough);
  const film = surface(512, 512, (u, v) => { const wr = Math.abs(fbm(u, v, 3, 3, 3) - 0.5); const cl = cells(u, v, 26); const r0 = 0.12 + 0.28 * cl.r; const drop = cl.h > 0.45 && cl.d < r0 ? Math.sqrt(1 - (cl.d / r0) ** 2) : 0; return { h: wr * 0.8 + drop * 1.2, r: drop > 0 ? 0.02 : 0.1 + wr * 0.2 }; });
  const filmN = tx(normalCanvas(film.H, 512, 512, 10));
  const filmR = tx(film.rough);
  // Emmentaler paste: pale butter yellow, matte and a little waxy, fine grain; the holes are deep bowls, a touch
  // darker and smoother inside (the glossy walls real eyes have), with a soft rim
  const cheese = surface(256, 256, (u, v) => {
    const cl = cells(u, v, 5); const r0 = 0.14 + 0.3 * cl.r; const t = cl.h > 0.5 && cl.d < r0 ? 1 - cl.d / r0 : 0; const hole = Math.sqrt(t);
    const n = fbm(u, v, 8, 8, 3), g = fbm(u * 5, v * 5, 4, 4, 2);
    const paste = [0.95 + 0.02 * n, 0.86 + 0.03 * n - 0.02 * g, 0.55 + 0.04 * n];
    const c = hole > 0 ? mix3(mix3(paste, [0.88, 0.76, 0.46], 0.4), [0.72, 0.56, 0.3], hole) : paste;
    return { c, h: -hole * 1.8 + n * 0.06 + g * 0.06, r: hole > 0 ? 0.55 : 0.78 + 0.08 * g };
  });
  const cheeseSet = pbr(cheese, 7, [9, 9]);
  const paper = surface(256, 256, (u, v) => ({ h: fbm(u, v, 64, 64, 2) * 0.6 + 0.4 * sstep(0.48, 0.5, Math.abs(fbm(u, v, 2, 2, 2) - 0.5) + 0.48), r: 0.55 + 0.1 * fbm(u, v, 8, 8, 2) }));
  const paperN = tx(normalCanvas(paper.H, 256, 256, 2.5));
  const terracotta = surface(256, 256, (u, v) => { const n = fbm(u, v, 8, 8, 4); return { c: [0.62 + 0.1 * n, 0.32 + 0.06 * n, 0.2], h: fbm(u, v, 40, 40, 2), r: 0.85 }; });
  const terraSet = pbr(terracotta, 2);

  // ------------------------------------------------------------------ geometry helpers
  const RB = (w, h, d, r = 0.01, seg = 3) => new T.RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
  const mk = (geo, mat, x = 0, y = 0, z = 0, parent, cast = true) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; if (parent) parent.add(m); return m; };
  // shaker front: a frame of two stiles and two rails with softly rounded edges around a panel set back 8 mm.
  // One mesh, kept in the bake's lightmap atlas (its narrow parts alone would be baked per vertex), so the frame's
  // shadow and occlusion in the recess show on the panel
  const shakerGeo = (w, h, d = 0.02) => {
    const fw = Math.min(0.065, Math.min(w, h) * 0.2), r = 0.004, iw = w - 2 * fw, ih = h - 2 * fw;
    // wearInner: 1 on the edges facing the panel and on the panel itself, which no hand rubs through (see the wear shader)
    const part = (g, x, y, z, inner) => {
      g.deleteAttribute('uv'); const N = g.attributes.normal, a = new Float32Array(N.count);
      for (let i = 0; i < N.count; i++) a[i] = inner(N.getX(i), N.getY(i)) ? 1 : 0;
      g.setAttribute('wearInner', new T.BufferAttribute(a, 1)); return g.translate(x, y, z);
    };
    const parts = [
      part(RB(fw, h, d, r), -(w - fw) / 2, 0, 0, (nx) => nx > 0.05), part(RB(fw, h, d, r), (w - fw) / 2, 0, 0, (nx) => nx < -0.05),
      part(RB(iw + 0.004, fw, d, r), 0, (h - fw) / 2, 0, (nx, ny) => ny < -0.05), part(RB(iw + 0.004, fw, d, r), 0, -(h - fw) / 2, 0, (nx, ny) => ny > 0.05),
      part(RB(iw + 0.006, ih + 0.006, d - 0.008, 0.003), 0, 0, -0.004, () => true),
    ];
    // planar uv in the front's plane (metres), so the paint's grain runs on uninterrupted across frame and panel
    const g = T.BufferGeometryUtils.mergeGeometries(parts), P = g.attributes.position, uv = new Float32Array(P.count * 2);
    for (let i = 0; i < P.count; i++) { uv[i * 2] = P.getX(i) / 0.6 + 0.5; uv[i * 2 + 1] = P.getY(i) / 0.6 + 0.5; }
    g.setAttribute('uv', new T.BufferAttribute(uv, 2));
    return g;
  };
  const shaker = (w, h, x, y, z, parent) => { const m = mk(shakerGeo(w, h), frontSh, x, y, z, parent); m.userData.bakeLm = true; return m; };
  const lathe = (pts, seg = 40) => new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), seg);
  const smooth = (pts, n = 28) => new T.SplineCurve(pts.map(([x, y]) => new T.Vector2(x, y))).getPoints(n).map((p) => [Math.max(0, p.x), p.y]);
  const displace = (geo, fn) => { const p = geo.attributes.position, v = new V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v); p.setXYZ(i, v.x, v.y, v.z); } geo.computeVertexNormals(); return geo; };
  const FONT = 'Figtree, system-ui, sans-serif';

  // ------------------------------------------------------------------ room
  // the floor's glossy reflection (set once the kitchen capture exists, see setEnv); the projection box is the room's
  const FLOOR_REFL = { floorEnv: { value: null }, floorGloss: { value: 0 }, fbMin: { value: new V3(-5.4, 0, -0.42) }, fbMax: { value: new V3(5.4, 4.2, 4.2) }, fbCap: { value: new V3(0.3, 1.25, 0.95) } };
  const floor = mk(new T.PlaneGeometry(16, 16), std(new T.Color(0.25, 0.135, 0.068), 1, 0, Object.assign({}, woodSet, { normalScale: new T.Vector2(1, 1), envMapIntensity: 0.35 })), 0, 0, 0, scene, false);
  // lived-in floor: one non-repeating grime map over the kitchen area (R dust, G scuffs, B worn varnish),
  // applied in world space so nothing tiles. Dust gathers along the wall, toe kicks and around the fridge.
  {
    const GX0 = -2.9, GX1 = 3.6, GZ0 = -0.42, GZ1 = 3.2, GS = 1024;
    const gc = mkCanvas(GS, GS), g2 = gc.getContext('2d'), im = g2.createImageData(GS, GS);
    const wx = (u) => GX0 + u * (GX1 - GX0), wz = (v) => GZ0 + v * (GZ1 - GZ0);
    const distBox = (x, z, x0, x1, z0, z1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
    for (let y = 0; y < GS; y++) for (let x = 0; x < GS; x++) {
      const u = x / GS, v = y / GS, X = wx(u), Z = wz(v);
      const n = fbm(u, v, 12, 8, 4), fine = vn(u * 400, v * 400, 400, 400);
      const edge = Math.min(distBox(X, Z, -0.39, 0.39, -0.37, 0.37), distBox(X, Z, 0.43, 3.03, -0.42, 0.18), distBox(X, Z, -1.03, -0.43, -0.42, 0.2), distBox(X, Z, -2.62, -1.08, -0.42, 0.18), Z - GZ0);
      let dust = Math.exp(-edge / 0.05) * (0.55 + 0.6 * n) + 0.07 * n;
      dust += fine > 0.975 ? 0.18 : 0; // sparse fine specks
      dust += Math.exp(-edge / 0.12) * 0.25 * fbm(u, v, 40, 40, 2); // fluffy film creeping out from the edges
      const traffic = Math.exp(-((X - 0.9) ** 2) / 1.6 - ((Z - 0.75) ** 2) / 0.25);
      const wear = traffic * (0.5 + 0.6 * fbm(u, v, 6, 4, 3));
      const k = (y * GS + x) * 4;
      im.data[k] = clamp(dust, 0, 1) * 255; im.data[k + 1] = 0; im.data[k + 2] = clamp(wear, 0, 1) * 255; im.data[k + 3] = 255;
    }
    g2.putImageData(im, 0, 0);
    // rubber scuffs from shoes and a chair, mostly in the walking area in front of fridge and counter
    g2.globalCompositeOperation = 'lighter'; g2.lineCap = 'round';
    for (let i = 0; i < 70; i++) {
      const cx = ((0.9 + (rand() - 0.5) * 2.6) - GX0) / (GX1 - GX0) * GS, cz = ((0.75 + (rand() - 0.5) * 1.3) - GZ0) / (GZ1 - GZ0) * GS;
      const r0 = 8 + rand() * 40, a0 = rand() * 6.28, sweep = 0.3 + rand() * 1.4;
      g2.strokeStyle = `rgba(0,${Math.floor(90 + rand() * 120)},0,1)`; g2.lineWidth = 1 + rand() * 3.5;
      g2.beginPath(); g2.ellipse(cx, cz, r0, r0 * (0.3 + rand() * 0.7), rand() * 3, a0, a0 + sweep); g2.stroke();
    }
    for (let i = 0; i < 40; i++) { const cx = rand() * GS, cz = (0.15 + rand() * 0.5) * GS; g2.strokeStyle = `rgba(0,${Math.floor(50 + rand() * 80)},0,1)`; g2.lineWidth = 0.8; g2.beginPath(); g2.moveTo(cx, cz); g2.lineTo(cx + (rand() - 0.5) * 50, cz + (rand() - 0.5) * 12); g2.stroke(); }
    const grime = tx(gc); grime.wrapS = grime.wrapT = T.ClampToEdgeWrapping;
    floor.material.onBeforeCompile = (sh) => {
      sh.uniforms.grimeMap = { value: grime };
      sh.uniforms.grimeBox = { value: new T.Vector4(GX0, GZ0, GX1 - GX0, GZ1 - GZ0) };
      Object.assign(sh.uniforms, FLOOR_REFL);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGrimeXZ; varying vec3 vFloorW;').replace('#include <project_vertex>', '#include <project_vertex>\nvFloorW = (modelMatrix * vec4(transformed, 1.0)).xyz; vGrimeXZ = vFloorW.xz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D grimeMap; uniform vec4 grimeBox; varying vec2 vGrimeXZ; varying vec3 vFloorW;\nuniform samplerCube floorEnv; uniform float floorGloss; uniform vec3 fbMin, fbMax, fbCap;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec2 guv = (vGrimeXZ - grimeBox.xy) / grimeBox.zw; guv.y = 1.0 - guv.y;
          float gIn = step(0.0, guv.x) * step(guv.x, 1.0) * step(0.0, guv.y) * step(guv.y, 1.0);
          vec3 gr = texture2D(grimeMap, guv).rgb * gIn;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.30, 0.27, 0.24), gr.r * 0.6);          // grey dust
          diffuseColor.rgb *= 1.0 - gr.g * 0.6;                                                  // dark rubber scuffs
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.18 + 0.015, gr.b * 0.5); // worn, sun-bleached varnish`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + gr.r * 0.5 + gr.b * 0.22 - gr.g * 0.08, 0.0, 1.0);')
        // soft glossy varnish: the kitchen capture (its plain mipmapped cube), box-projected like the chrome's, blurred
        // by a coarse mip, weighted by Fresnel and dulled where dust lies and where shoes have worn the varnish.
        // One lookup instead of a second mirror render.
        .replace('#include <opaque_fragment>', `if (floorGloss > 0.0) {
            vec3 fN = normalize(inverseTransformDirection(normal, viewMatrix)), fV = normalize(vFloorW - cameraPosition), fR = reflect(fV, fN);
            fR.y = max(fR.y, 0.02);
            vec3 ft = max((fbMax - vFloorW) / fR, (fbMin - vFloorW) / fR); fR = normalize(vFloorW + fR * min(min(ft.x, ft.y), ft.z) - fbCap);
            float fF = min(0.04 + 0.96 * pow(1.0 - clamp(dot(fN, -fV), 0.0, 1.0), 5.0), 0.3); // capped: varnish over wood, not a mirror
            float fK = floorGloss * (1.0 - 0.8 * gr.r) * (1.0 - 0.6 * gr.b);
            outgoingLight += textureLod(floorEnv, fR, 2.6 + 1.5 * gr.b).rgb * fF * fK * 0.6;
          }
          #include <opaque_fragment>`);
    };
    floor.material.customProgramCacheKey = () => 'floor-grime';
  }
  floor.rotation.x = -Math.PI / 2;
  const wall = mk(new T.PlaneGeometry(10.8, 4.2), phys(Object.assign({ color: new T.Color(0.72, 0.48, 0.54), roughness: 1, metalness: 0, ior: 1.7 }, tileSet, { normalScale: new T.Vector2(1, 1), envMapIntensity: 2.1 })), 0, 2.1, -0.42, scene, false);
  // a thick, glossy glaze (ior 1.7: a little more reflective than plain glass). No specular anti-aliasing here
  // (SA_CAP 0, see above): it turned the tiles matte from a few metres away; the temporal smoothing keeps the
  // sparkle calm
  wall.material.defines = Object.assign({}, wall.material.defines, { SA_CAP: '0.0' });
  // hand-made tiles: the texture repeats every 90 cm, so each tile (found from the map's uv: 4 per row, every
  // other row shifted by half a tile) gets its own shade, gloss and a slight tilt and bulge, so reflections run
  // wavy across the wall instead of in one flat sheet; the grout lines sit a little deeper in shadow
  wall.material.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        vec4 tileHash(vec2 p) { vec4 q = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
        vec4 tileId; vec2 tileL;`)
      .replace('#include <map_fragment>', `
        {
          float rowF = (1.0 - vMapUv.y) * 12.0, row = floor(rowF), odd = mod(row, 2.0);
          float colF = vMapUv.x * 4.0 + 0.5 * odd;
          tileId = tileHash(vec2(floor(colF), row) + 17.0); tileL = vec2(fract(colF), 1.0 - fract(rowF));
        }
        #include <map_fragment>
        {
          diffuseColor.rgb *= (0.9 + 0.2 * tileId.x) * vec3(1.0, 1.0 + 0.05 * (tileId.y - 0.5), 1.0 + 0.06 * (tileId.z - 0.5));
          // deeper grout: occlusion within a few millimetres of each tile's edge, filtered by its screen size
          vec2 ed = min(tileL, 1.0 - tileL) * vec2(0.225, 0.075); float e = min(ed.x, ed.y), fw = fwidth(e);
          diffuseColor.rgb *= mix(0.62, 1.0, smoothstep(0.0008, 0.0045 + fw, e + 0.5 * fw));
        }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor * (0.55 + 0.35 * tileId.w), 0.03, 1.0);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          // world x and y on this wall (a plane facing +z) in view space: a random tilt per tile plus a soft bulge
          vec2 tilt = (tileId.yz - 0.5) * 0.035 + (tileL - 0.5) * vec2(0.05, 0.08);
          // the hand-pressed glaze runs in soft waves, so reflections ripple across each tile
          vec2 wv = tileL * vec2(6.3, 3.1) + tileId.xy * 6.2832;
          tilt += vec2(sin(wv.x + 1.7 * sin(wv.y)), sin(wv.y * 1.6 + 1.3 * sin(wv.x * 0.7))) * vec2(0.022, 0.03) * (0.6 + 0.8 * tileId.z);
          normal = normalize(normal + mat3(viewMatrix) * vec3(tilt, 0.0));
        }`);
  };
  wall.material.customProgramCacheKey = () => 'wall-tiles';

  const cab = std('#0f1512', 1, 0, Object.assign({}, paintSet, { normalScale: new T.Vector2(0.35, 0.35), envMapIntensity: 0.14 }));
  const front = std('#152019', 1, 0, Object.assign({}, paintSet, { normalScale: new T.Vector2(0.35, 0.35), envMapIntensity: 0.16 }));
  const frontSh = front.clone(); // the shaker fronts: the same paint, their geometry marks the edges that do not wear
  // wear on the painted cabinets, in world space so nothing repeats: the paint varies in broad cloudy patches, the
  // rounded edges are rubbed through to a lighter undercoat, the fronts carry greasy prints and rubbed paint around
  // the handles and scuffs along the bottom from feet and the mop. Own random sequence (wr), so the shared one stays.
  {
    let ws = 90210; const wr = () => (ws = (ws * 16807) % 2147483647) / 2147483647;
    const WB = new T.Vector4(-2.7, 0, 5.8, 2.2), WW = 1536, WH = 512; // x0, y0, width, height of the fronts' wear map
    const wc = mkCanvas(WW, WH), wg = wc.getContext('2d'); wg.fillStyle = '#000'; wg.fillRect(0, 0, WW, WH);
    const px = (x) => ((x - WB.x) / WB.z) * WW, py = (y) => (1 - (y - WB.y) / WB.w) * WH;
    wg.globalCompositeOperation = 'lighter';
    const blob = (x, y, rx, ry, rgb, a) => { const g2 = wg.createRadialGradient(x, y, 0, x, y, rx); g2.addColorStop(0, `rgba(${rgb},${a})`); g2.addColorStop(1, `rgba(${rgb},0)`); wg.save(); wg.translate(x, y); wg.scale(1, ry / rx); wg.translate(-x, -y); wg.fillStyle = g2; wg.beginPath(); wg.arc(x, y, rx, 0, 7); wg.fill(); wg.restore(); };
    // handles: [x, y] of the bar centres (counter doors, tall cabinet)
    [[0.5025, 0.62], [2.19, 0.72], [2.31, 0.72], [-0.48, 0.95], [-2.02, 0.81], [-2.02, 0.555], [-2.02, 0.3], [-1.175, 0.72]].forEach(([hx, hy]) => {
      blob(px(hx), py(hy), 26, 40, '0,255,0', 0.35); // rubbed paint around the bar
      for (let k = 0; k < 14; k++) { // greasy finger and thumb prints, mostly beside and below the bar
        const x = px(hx + (wr() - 0.5) * 0.12), y = py(hy + (wr() - 0.65) * 0.2), r = 3 + wr() * 4;
        blob(x, y, r, r * 1.3, '255,0,0', 0.5 + wr() * 0.4);
        wg.strokeStyle = `rgba(255,0,0,${0.25 + wr() * 0.2})`; wg.lineWidth = 0.7; for (let i = 1; i < 4; i++) { wg.beginPath(); wg.ellipse(x, y, i * r * 0.3, i * r * 0.4, wr() * 3, 0, 6.28); wg.stroke(); }
      }
      blob(px(hx), py(hy), 60, 80, '255,0,0', 0.12); // a faint greasy zone
    });
    // scuffs along the bottom of the doors (feet, the mop)
    wg.lineCap = 'round';
    for (let k = 0; k < 80; k++) { const x = px(-2.6 + wr() * 5.6), y = py(0.1 + wr() * 0.14 * wr()); wg.strokeStyle = `rgba(0,0,255,${0.2 + wr() * 0.35})`; wg.lineWidth = 0.6 + wr() * 2; wg.beginPath(); wg.moveTo(x, y); wg.lineTo(x + (wr() - 0.5) * 24, y + (wr() - 0.5) * 4); wg.stroke(); }
    const wearMap = tx(wc); wearMap.wrapS = wearMap.wrapT = T.ClampToEdgeWrapping;
    const cloudC = mkCanvas(128, 128), cc2 = cloudC.getContext('2d'), ci2 = cc2.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const v = fbm(x / 128, y / 128, 4, 4, 4) * 255, k = (y * 128 + x) * 4; ci2.data[k] = v; ci2.data[k + 1] = vn(x / 128 * 48, y / 128 * 48, 48, 48) * 255; ci2.data[k + 2] = 0; ci2.data[k + 3] = 255; }
    cc2.putImageData(ci2, 0, 0); const cloud = tx(cloudC);
    const WU = { wearMap: { value: wearMap }, wearBox: { value: WB }, wearCloud: { value: cloud } };
    [cab, front, frontSh].forEach((m) => {
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, WU);
        const inner = m === frontSh;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWearW; varying vec3 vWearN; varying float vWearIn;' + (inner ? '\nattribute float wearInner;' : ''))
          .replace('#include <project_vertex>', '#include <project_vertex>\nvWearW = (modelMatrix * vec4(transformed, 1.0)).xyz; vWearN = normalize(mat3(modelMatrix) * objectNormal); vWearIn = ' + (inner ? 'wearInner' : '0.0') + ';');
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform sampler2D wearMap, wearCloud; uniform vec4 wearBox; varying vec3 vWearW; varying vec3 vWearN; varying float vWearIn;')
          .replace('#include <map_fragment>', `#include <map_fragment>
            vec3 wN = normalize(vWearN), wA = abs(wN);
            vec2 wuv = (vWearW.xy - wearBox.xy) / wearBox.zw;
            float wIn = step(0.5, wN.z) * step(0.0, wuv.x) * step(wuv.x, 1.0) * step(0.0, wuv.y) * step(wuv.y, 1.0);
            vec3 wm = texture2D(wearMap, vec2(wuv.x, wuv.y)).rgb * wIn;
            vec2 cuv = wA.z > 0.5 ? vWearW.xy : (wA.x > 0.5 ? vWearW.zy : vWearW.xz);
            vec2 cl = texture2D(wearCloud, cuv * 0.45).rg;
            float edge = 1.0 - smoothstep(0.9, 0.995, max(max(wA.x, wA.y), wA.z));          // the rounded edges of each board
            float chip = edge * smoothstep(0.45, 0.7, texture2D(wearCloud, cuv * 3.1).g) * (1.0 - vWearIn); // only rubbed through in places, never inside a shaker frame
            diffuseColor.rgb *= 0.9 + 0.2 * cl.r;                                            // uneven paint
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.21, 0.18), chip * 0.7);     // lighter undercoat on worn edges
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.45 + 0.01, wm.g);  // rubbed paint around the handles
            diffuseColor.rgb *= 1.0 - wm.b * 0.55;                                           // scuffs at the bottom`)
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor - wm.r * 0.4 + chip * 0.15 + (cl.r - 0.5) * 0.12, 0.05, 1.0);');
      };
      m.customProgramCacheKey = () => (m === frontSh ? 'cab-wear-shaker' : 'cab-wear');
    });
  }
  // polished, sealed stone: a thin clear coat gives the crisp lamp highlight, the planar reflection below gives the mirror image
  // the colour sits a shade below white: right under the lamp the stone stayed at the white point and lost its veins
  const stoneM = phys(Object.assign({ color: '#e6e1d8', roughness: 1, metalness: 0, clearcoat: 0.4, clearcoatRoughness: 0.2 }, stoneSet, { normalScale: new T.Vector2(0.3, 0.3), envMapIntensity: 0.4 }));
  // traces of use on the worktop, in world space over both runs (nothing repeats): r = dull film (cloth streaks
  // from wiping, dried water rings and drops around the sink), g = polished by hands along the front edge,
  // b = stains (a coffee ring and drips by the espresso machine). They vary the roughness and the clear coat, so the
  // lamp's highlight breaks up instead of clipping into one flat patch, and the mirror image shows the streaks.
  // Applied by the planar reflection's shader further down (stoneWear), which replaces stoneM.onBeforeCompile.
  const stoneWear = (() => {
    let ws = 4711; const wr = () => (ws = (ws * 16807) % 2147483647) / 2147483647;
    const SB = new T.Vector4(-2.7, -0.45, 5.8, 0.7), SW = 2048, SH = 256; // x0, z0, width, depth
    const c = mkCanvas(SW, SH), g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, SW, SH);
    const px = (x) => ((x - SB.x) / SB.z) * SW, pz = (z) => ((z - SB.y) / SB.w) * SH, mm = SW / SB.z / 1000; // pixels per mm
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    const blob = (x, y, rx, ry, rgb, a) => { const g2 = g.createRadialGradient(x, y, 0, x, y, rx); g2.addColorStop(0, `rgba(${rgb},${a})`); g2.addColorStop(1, `rgba(${rgb},0)`); g.save(); g.translate(x, y); g.scale(1, ry / rx); g.translate(-x, -y); g.fillStyle = g2; g.beginPath(); g.arc(x, y, rx, 0, 7); g.fill(); g.restore(); };
    // cloth wipes: sweeping arcs of fine parallel streaks, each sweep a few strokes of the hand
    [[0.45, 1.6], [1.6, 2.3], [2.8, 3.02], [-2.6, -1.1]].forEach(([x0, x1]) => {
      const n = Math.round((x1 - x0) * 5) + 1;
      for (let k = 0; k < n; k++) {
        const cx = px(x0 + wr() * (x1 - x0)), cz = pz(-0.1 + (wr() - 0.5) * 0.3), R = (120 + wr() * 260) * mm, a0 = wr() * 6.28, span = 0.5 + wr() * 0.9;
        const ox = cx - Math.cos(a0) * R, oz = cz - Math.sin(a0) * R; // centre of the arc, the streaks pass through (cx, cz)
        for (let i = 0; i < 9; i++) {
          g.strokeStyle = `rgba(255,0,0,${0.05 + wr() * 0.1})`; g.lineWidth = (2 + wr() * 7) * mm;
          g.beginPath(); g.arc(ox, oz, R + (i - 4) * (6 + wr() * 4) * mm, a0 - span / 2, a0 + span / 2); g.stroke();
        }
      }
    });
    // around the sink: a splashy zone, drops, and dried rings where glasses stood
    blob(px(2.55), pz(-0.08), 260 * mm, 230 * mm, '255,0,0', 0.18);
    for (let k = 0; k < 70; k++) { const a = wr() * 6.28, d = (0.2 + wr() * 0.18), x = px(2.55 + Math.cos(a) * d * 1.2), z = pz(-0.08 + Math.sin(a) * d * 0.6), r = (1.5 + wr() * 4) * mm; g.strokeStyle = `rgba(255,0,0,${0.3 + wr() * 0.3})`; g.lineWidth = 1; g.beginPath(); g.arc(x, z, r, 0, 7); g.stroke(); blob(x, z, r, r, '255,0,0', 0.25); }
    [[2.12, -0.2], [2.2, 0.02], [2.93, -0.3], [1.95, -0.31]].forEach(([x, z]) => { const r = (33 + wr() * 6) * mm; g.strokeStyle = 'rgba(255,0,0,0.45)'; g.lineWidth = 2.2 * mm; g.beginPath(); g.ellipse(px(x), pz(z), r, r * (0.96 + wr() * 0.08), wr() * 3, 0, 6.28); g.stroke(); blob(px(x), pz(z), r, r, '255,0,0', 0.12); });
    // coffee corner: a cup ring and a few drips in front of the machine
    g.strokeStyle = 'rgba(0,0,255,0.5)'; g.lineWidth = 2.5 * mm; g.beginPath(); g.arc(px(-1.2), pz(0.05), 30 * mm, 0.4, 5.6); g.stroke();
    for (let k = 0; k < 9; k++) blob(px(-1.42 + wr() * 0.2), pz(-0.02 + wr() * 0.12), (2 + wr() * 4) * mm, (2 + wr() * 4) * mm, '0,0,255', 0.5);
    // the front edge, where hands and forearms rest: polished a little
    const fe = g.createLinearGradient(0, pz(0.23), 0, pz(0.08)); fe.addColorStop(0, 'rgba(0,255,0,0.5)'); fe.addColorStop(1, 'rgba(0,255,0,0)'); g.fillStyle = fe; g.fillRect(0, pz(0.08), SW, pz(0.23) - pz(0.08));
    const map = tx(c); map.wrapS = map.wrapT = T.ClampToEdgeWrapping;
    // broad cloudy sheen (r) and a fine mottle (g) for the whole surface, tiled
    const cc = mkCanvas(128, 128), cg = cc.getContext('2d'), id = cg.createImageData(128, 128);
    for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) { const k = (y * 128 + x) * 4; id.data[k] = fbm(x / 128, y / 128, 4, 4, 4) * 255; id.data[k + 1] = vn(x / 128 * 64, y / 128 * 64, 64, 64) * 255; id.data[k + 3] = 255; }
    cg.putImageData(id, 0, 0); const cloud = tx(cc);
    const U = { stWearMap: { value: map }, stWearBox: { value: SB }, stWearCloud: { value: cloud } };
    return (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vStW; varying float vStUp;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvStW = (modelMatrix * vec4(transformed, 1.0)).xyz; vStUp = normalize(mat3(modelMatrix) * objectNormal).y;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D stWearMap, stWearCloud; uniform vec4 stWearBox; varying vec3 vStW; varying float vStUp;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          vec2 stUv = (vStW.xz - stWearBox.xy) / stWearBox.zw;
          vec3 stWm = texture2D(stWearMap, stUv).rgb * step(0.5, vStUp);
          vec2 stCl = texture2D(stWearCloud, vStW.xz * 0.7).rg;
          diffuseColor.rgb *= (0.95 + 0.07 * stCl.r) * (1.0 - 0.3 * stWm.b);`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
          roughnessFactor = clamp(roughnessFactor + stWm.r * 0.3 - stWm.g * 0.08 + (stCl.r - 0.5) * 0.12 + (stCl.g - 0.5) * 0.05, 0.04, 1.0);`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
          #ifdef USE_CLEARCOAT
          material.clearcoatRoughness = clamp(material.clearcoatRoughness + stWm.r * 0.3 + stWm.b * 0.2 - stWm.g * 0.06 + (stCl.r - 0.5) * 0.14 + (stCl.g - 0.5) * 0.08, 0.0525, 1.0);
          material.clearcoat *= 1.0 - 0.35 * stWm.r;
          #endif`);
    };
  })();
  const tambour = { root: null, max: 0, open: 0, set(o) { if (o === this.open) return; this.open = o; this.root.position.x = o * this.max; shadowDirty = true; } };
  // carcass; the last cabinet holds the sink, so it is open at the top (a low box, an end panel and a front rail)
  mk(new T.BoxGeometry(0.61, 0.82, 0.6), cab, 1.965, 0.47, -0.12, scene);
  {
    // behind the tambour: an open cabinet (x 0.43 to 1.66) with a pale melamine inside and one shelf; the shelf
    // leaves room on the right for the tambour's track. Bottom, top and back fit between the left side (x 0.43 to
    // 0.45) and the lining (from 1.656): overlapping the side, their faces lay in its faces and flickered there
    const inside = std('#c9c3b5', 0.65, 0, { envMapIntensity: 0.2 });
    mk(new T.BoxGeometry(0.02, 0.82, 0.6), cab, 0.44, 0.47, -0.12, scene);                  // left side
    mk(new T.BoxGeometry(1.206, 0.04, 0.6), inside, 1.053, 0.08, -0.12, scene);             // bottom
    mk(new T.BoxGeometry(1.206, 0.02, 0.6), inside, 1.053, 0.87, -0.12, scene);             // top
    mk(new T.BoxGeometry(1.206, 0.78, 0.02), inside, 1.053, 0.47, -0.41, scene);            // back
    mk(new T.BoxGeometry(0.004, 0.78, 0.58), inside, 1.658, 0.47, -0.12, scene);            // lining of the solid bay's side
    mk(new T.BoxGeometry(1.15, 0.018, 0.5), inside, 1.025, 0.469, -0.15, scene);            // shelf
  }
  mk(new T.BoxGeometry(0.76, 0.64, 0.6), cab, 2.65, 0.38, -0.12, scene);
  mk(new T.BoxGeometry(0.02, 0.82, 0.6), cab, 3.02, 0.47, -0.12, scene);
  mk(new T.BoxGeometry(0.74, 0.18, 0.02), cab, 2.64, 0.79, 0.17, scene);
  // plinth between the end panels (x 0.45 to 3.01): reaching their outer faces, its ends lay in them and flickered
  mk(new T.BoxGeometry(2.56, 0.08, 0.56), std('#090c0b', 0.85), 1.73, 0.04, -0.16, scene);
  {
    // tambour in front of the first two bays: one mesh of rounded reeds (2.2 cm pitch) with smooth normals, flat
    // caps top and bottom, and a recessed finger pull near its right end instead of a bar handle
    const X0 = 0.4575, X1 = 1.5925, H = 0.76, Y0 = 0.47 - H / 2, ZB = 0.181, T0 = 0.006, RIB = 0.01;
    const n = Math.round((X1 - X0) / 0.022), pitch = (X1 - X0) / n, SEG = 8, prof = [];
    for (let i = 0; i < n; i++) for (let k = 0; k <= SEG; k++) {
      if (i > 0 && k === 0) continue;
      const t = k / SEG, a = (t - 0.5) * 2, h = Math.sqrt(Math.max(0, 1 - a * a)), x = X0 + (i + t) * pitch;
      const dz = Math.abs(a) < 0.999 ? -a / Math.max(h, 0.05) : 0; // slope of the half-round: dz/da
      const nx = -dz * RIB / (pitch / 2), len = Math.hypot(nx, 1);
      prof.push([x, ZB + T0 + RIB * (0.15 + 0.85 * h), k === 0 || k === SEG ? 0 : nx / len, k === 0 || k === SEG ? 1 : 1 / len]);
    }
    const pos = [], nor = [], uv = [], idx = [];
    const vtx = (x, y, z, a, b, c) => { pos.push(x, y, z); nor.push(a, b, c); uv.push((x - X0) / 0.585, (y - Y0) / H); return pos.length / 3 - 1; };
    for (let i = 0; i < prof.length; i++) { const [x, z, a, c] = prof[i]; vtx(x, Y0, z, a, 0, c); vtx(x, Y0 + H, z, a, 0, c); }
    for (let i = 0; i < prof.length - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    [[Y0, -1], [Y0 + H, 1]].forEach(([y, ny]) => { // caps between the reeds and the back
      const base = pos.length / 3;
      prof.forEach(([x, z]) => { vtx(x, y, z, 0, ny, 0); vtx(x, y, ZB, 0, ny, 0); });
      for (let i = 0; i < prof.length - 1; i++) { const a = base + i * 2; if (ny > 0) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    });
    [[0, -1], [prof.length - 1, 1]].forEach(([pi, nx]) => { // the two ends
      const [x, z] = prof[pi], b = pos.length / 3;
      vtx(x, Y0, ZB, nx, 0, 0); vtx(x, Y0, z, nx, 0, 0); vtx(x, Y0 + H, ZB, nx, 0, 0); vtx(x, Y0 + H, z, nx, 0, 0);
      if (nx > 0) idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); else idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3);
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    // it opens to the right (the half by the fridge, in view when the products are put away): moved as a whole (so
    // anti-aliasing sees it move), and in the vertex shader every point right of the bend line X1 runs round a 3 cm
    // radius and back along the cabinet's right side, like a real tambour in its track. A fixed stile hides the bend.
    const tambM = front.clone(), wear = front.onBeforeCompile, R = 0.03;
    tambM.onBeforeCompile = (sh) => {
      wear(sh);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        vec3 tbBend(vec3 p, inout vec3 n) {
          float ox = modelMatrix[3][0], s = (p.x + ox) - ${X1.toFixed(4)};
          if (s <= 0.0) return p;
          float dz = p.z - ${ZB.toFixed(4)}, th = min(s / ${R.toFixed(3)}, 1.5707963), r2 = max(0.0, s - ${(R * Math.PI / 2).toFixed(5)});
          vec2 q = vec2(${X1.toFixed(4)} + sin(th) * (${R.toFixed(3)} + dz), ${(ZB - R).toFixed(4)} + cos(th) * (${R.toFixed(3)} + dz) - r2);
          float c = cos(th), sn = sin(th); n = vec3(n.x * c + n.z * sn, n.y, -n.x * sn + n.z * c);
          return vec3(q.x - ox, p.y, q.y);
        }`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{ tbBend(position, objectNormal); }')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 nn = vec3(0.0, 0.0, 1.0); transformed = tbBend(position, nn); }');
    };
    tambM.customProgramCacheKey = () => 'cab-wear-tambour';
    const tam = new T.Group(); scene.add(tam); tambour.root = tam;
    mk(g, tambM, 0, 0, 0, tam, false).frustumCulled = false;
    // finger pull: a dark slot cut into the reeds, with a thin rim
    const PX = X0 + 0.045, PY = 0.62, zf = ZB + T0 + RIB;
    mk(RB(0.016, 0.12, 0.006, 0.003), std('#050706', 0.8), PX, PY, zf - 0.002, tam);
    mk(RB(0.022, 0.126, 0.004, 0.002), cab, PX, PY, zf - 0.004, tam);
    // the fixed stile in front of the bend
    mk(new T.BoxGeometry(1.6425 - X1, H, 0.09), front, (X1 + 1.6425) / 2, 0.47, 0.155, scene);
    tambour.max = 0.55; // how far it opens: the right half, as far as its track along the side allows
  }
  for (let i = 2; i < 4; i++) {
    const x = 0.75 + i * 0.6;
    shaker(0.585, 0.76, x, 0.47, 0.19, scene);
    mk(new T.CylinderGeometry(0.006, 0.006, 0.16, 16), brass, x + (i % 2 ? -0.24 : 0.24), 0.72, 0.218, scene);
    [0.66, 0.78].forEach((y) => mk(new T.CylinderGeometry(0.004, 0.004, 0.02, 10), brass, x + (i % 2 ? -0.24 : 0.24), y, 0.207, scene).rotation.x = Math.PI / 2);
  }
  // flat-topped slab (a low-segment rounded box bends its top normals, which would smear the reflection)
  // the sink opening (world x, z) in the last cabinet; the basin sits under the stone (undermount)
  const SINK = { x0: 2.34, x1: 2.76, z0: -0.27, z1: 0.11 };
  // the worktop's front edge: a 6 cm thick nosing (the slab behind it stays 4 cm) with a pencil-rounded top edge
  // and a softer bottom one, so the lamp draws a highlight along it instead of a hard line. Smooth normals around
  // the profile, end caps at both ends; x0..x1 along the front, zf = world z of the front face, top at y 0.92
  const NOSE = { D: 0.02, H: 0.06, rt: 0.007, rb: 0.003 };
  const nosing = (x0, x1, zf) => {
    const { D, H, rt, rb } = NOSE, prof = [], pos = [], nrm = [], uv = [], idx = [];
    prof.push([-D, 0, 0, 1]);
    for (let k = 0; k <= 6; k++) { const a = Math.PI / 2 * (1 - k / 6); prof.push([-rt + rt * Math.cos(a), -rt + rt * Math.sin(a), Math.cos(a), Math.sin(a)]); }
    for (let k = 0; k <= 4; k++) { const a = -Math.PI / 2 * k / 4; prof.push([-rb + rb * Math.cos(a), -H + rb + rb * Math.sin(a), Math.cos(a), Math.sin(a)]); }
    prof.push([-D, -H, 0, -1]);
    const len = [0]; for (let i = 1; i < prof.length; i++) len.push(len[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
    const nx = Math.max(2, Math.ceil((x1 - x0) / 0.1));
    const strip = (pts, ls) => {
      const b = pos.length / 3;
      for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx; pts.forEach(([z, y, nz, ny], j) => { pos.push(x, 0.92 + y, zf + z); nrm.push(0, ny, nz); uv.push(x / 2.64, ls[j] / 2.64); }); }
      const m = pts.length;
      for (let i = 0; i < nx; i++) for (let j = 0; j < m - 1; j++) { const a = b + i * m + j, c = a + m; idx.push(a, a + 1, c, c, a + 1, c + 1); }
    };
    strip(prof, len);
    strip([[-D, -H], [-D, -0.04]].map(([z, y]) => [z, y, -1, 0]), [0, 0.02]); // the back face, under the slab
    // end caps: the closed profile is convex, a fan from its middle
    [[x0, -1], [x1, 1]].forEach(([x, sx]) => {
      const b = pos.length / 3; pos.push(x, 0.92 - H / 2, zf - D / 2); nrm.push(sx, 0, 0); uv.push(0.5, 0.5);
      prof.forEach(([z, y]) => { pos.push(x, 0.92 + y, zf + z); nrm.push(sx, 0, 0); uv.push(z / 2.64 + 0.5, y / 2.64 + 0.5); });
      const m = prof.length;
      for (let j = 0; j < m; j++) { const a = b + 1 + j, c = b + 1 + ((j + 1) % m); if (sx > 0) idx.push(b, a, c); else idx.push(b, c, a); }
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = mk(g, stoneM, 0, 0, 0, scene); m.userData.bakeLm = true; return m;
  };
  const counterTop = mk((() => {
    const f = -0.33 + NOSE.D, sh = new T.Shape(); sh.moveTo(-1.32, f); sh.lineTo(1.32, f); sh.lineTo(1.32, 0.33); sh.lineTo(-1.32, 0.33); sh.lineTo(-1.32, f);
    // shape y is -z after the rotation below; the slab's centre is (1.73, -0.1)
    const hx0 = SINK.x0 - 1.73, hx1 = SINK.x1 - 1.73, hy0 = -(SINK.z1 + 0.1), hy1 = -(SINK.z0 + 0.1), hole = new T.Path();
    hole.moveTo(hx0, hy0); hole.lineTo(hx0, hy1); hole.lineTo(hx1, hy1); hole.lineTo(hx1, hy0); hole.lineTo(hx0, hy0); sh.holes.push(hole);
    const g = new T.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: false, curveSegments: 1 }); g.rotateX(-Math.PI / 2); g.translate(0, -0.02, 0);
    // the stone texture spans the slab once, like the box's faces did
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i);
      if (Math.abs(N.getY(i)) > 0.5) U.setXY(i, (x + 1.32) / 2.64, 1 - (z + 0.33) / 0.66);
      else if (Math.abs(N.getX(i)) > 0.5) U.setXY(i, (z + 0.33) / 0.66, (y + 0.02) / 0.66);
      else U.setXY(i, (x + 1.32) / 2.64, (y + 0.02) / 2.64);
    }
    return g;
  })(), stoneM, 1.73, 0.9, -0.1, scene);
  nosing(1.73 - 1.32, 1.73 + 1.32, 0.23);
  {
    // brushed steel basin (inner faces only), drain, and a chrome mixer tap behind it
    const steelS = std('#a9aaa7', 1, 1, { roughnessMap: brushed, envMapIntensity: 0.6 });
    const bw = SINK.x1 - SINK.x0 + 0.02, bd = SINK.z1 - SINK.z0 + 0.02, bh = 0.15, g = new T.BoxGeometry(bw, bh, bd);
    const idx = Array.from(g.index.array), keep = [];
    g.groups.forEach((gr, gi) => { if (gi === 2) return; for (let i = gr.start; i < gr.start + gr.count; i += 3) keep.push(idx[i], idx[i + 2], idx[i + 1]); }); // no top, faces turned inwards
    g.setIndex(keep); g.clearGroups();
    const n = g.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    const cx = (SINK.x0 + SINK.x1) / 2, cz = (SINK.z0 + SINK.z1) / 2;
    mk(g, steelS, cx, 0.88 - bh / 2, cz, scene, false);
    mk(new T.CircleGeometry(0.034, 32), std('#1a1b1b', 0.6, 0.5), cx, 0.881 - bh + 0.002, cz, scene, false).rotation.x = -Math.PI / 2;
    mk(new T.TorusGeometry(0.036, 0.004, 8, 32), chrome, cx, 0.881 - bh + 0.003, cz, scene, false).rotation.x = -Math.PI / 2;
    const tap = new T.Group(); tap.position.set(cx, 0.92, SINK.z0 - 0.075); scene.add(tap);
    mk(new T.CylinderGeometry(0.024, 0.027, 0.03, 32), chrome, 0, 0.015, 0, tap);
    const spout = new T.CatmullRomCurve3([new V3(0, 0.02, 0), new V3(0, 0.22, 0), new V3(0, 0.285, 0.035), new V3(0, 0.285, 0.1), new V3(0, 0.245, 0.15)]);
    mk(new T.TubeGeometry(spout, 48, 0.011, 16, false), chrome, 0, 0, 0, tap);
    mk(new T.CylinderGeometry(0.013, 0.013, 0.02, 20), chrome, 0, 0.237, 0.152, tap);
    mk(RB(0.012, 0.012, 0.07, 0.004), chrome, 0.03, 0.07, -0.01, tap).rotation.x = 0.4; // lever
    // dish soap at the end of the worktop, a green compost caddy («Grüngut») on the other side of the sink
    const soap = new T.Group(); soap.position.set(2.9, 0.92, -0.34); scene.add(soap);
    mk(RB(0.06, 0.17, 0.04, 0.012), phys({ color: '#7cc3e0', roughness: 0.2, transmission: 0, clearcoat: 0.6 }), 0, 0.085, 0, soap);
    mk(new T.CylinderGeometry(0.012, 0.014, 0.025, 16), std('#f2f2f0', 0.4), 0, 0.182, 0, soap);
    const caddy = new T.Group(); caddy.position.set(2.1, 0.92, -0.3); scene.add(caddy);
    const caddyM = phys({ color: '#3f7f4c', roughness: 0.45, clearcoat: 0.3 });
    mk(lathe([[0, 0], [0.065, 0], [0.072, 0.01], [0.08, 0.15], [0, 0.15]], 40), caddyM, 0, 0, 0, caddy);
    mk(lathe(smooth([[0, 0.17], [0.05, 0.168], [0.084, 0.155], [0.086, 0.148], [0, 0.148]], 12), 40), caddyM, 0, 0, 0, caddy);
    mk(new T.TorusGeometry(0.035, 0.004, 8, 24, Math.PI), std('#2b2d2c', 0.5), 0, 0.17, 0, caddy);
  }
  // silicone joint where the worktop meets the tiled wall: a concave bead, slightly uneven, off-white and a little glossy
  {
    const r = 0.0065, len = 2.64, sh = new T.Shape();
    sh.moveTo(-0.001, -0.001); sh.lineTo(r, -0.001); sh.lineTo(r, 0); sh.quadraticCurveTo(0, 0, 0, r); sh.lineTo(-0.001, r); sh.lineTo(-0.001, -0.001);
    const geo = new T.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false, steps: 220, curveSegments: 8 });
    // hand-applied: the bead's width wanders a little along its length
    const pp = geo.attributes.position;
    for (let i = 0; i < pp.count; i++) { const w = 1 + 0.12 * Math.sin(pp.getZ(i) * 23) * Math.sin(pp.getZ(i) * 7.3 + 1) ; pp.setX(i, pp.getX(i) * w); pp.setY(i, pp.getY(i) * w); }
    geo.computeVertexNormals();
    const caulk = mk(geo, phys({ color: '#e8e5dc', roughness: 0.32, clearcoat: 0.3, clearcoatRoughness: 0.35, sheen: 0.2, sheenColor: new T.Color('#ffffff'), envMapIntensity: 0.5 }), 1.73 + len / 2, 0.92, -0.42, scene, false);
    caulk.rotation.y = -Math.PI / 2; // shape x -> away from the wall (+z), extrusion -> along the worktop (-x)
  }
  mk(RB(0.6, 2.1, 0.62, 0.006), cab, -0.73, 1.05, -0.11, scene);
  shaker(0.58, 1.3, -0.73, 1.4, 0.2, scene);
  shaker(0.58, 0.68, -0.73, 0.38, 0.2, scene);
  mk(new T.CylinderGeometry(0.006, 0.006, 0.2, 16), brass, -0.48, 0.95, 0.228, scene);
  [0.87, 1.03].forEach((y) => mk(new T.CylinderGeometry(0.004, 0.004, 0.018, 10).rotateX(Math.PI / 2), brass, -0.48, y, 0.219, scene));
  // grounding: contact shadows and wall occlusion (painted stand-ins; with the bake, its occlusion replaces them)
  const staticDecals = [
    contact(scene, 1.15, 1.1, 0, 0.002, 0.0, 0.85, true),
    contact(scene, 2.75, 0.82, 1.73, 0.002, -0.12, 0.75, true),
    contact(scene, 0.75, 0.8, -0.73, 0.002, -0.11, 0.75, true),
    wallShadow(1.15, 2.2, 0, 1.0, -0.417, 0.55),
    wallShadow(2.8, 0.22, 1.73, 0.95, -0.417, 0.4),
  ];
  // Swiss type 13 socket above the left worktop, for the coffee corner
  // socket about 6 cm above the worktop, typical for kitchens
  const sock = new T.Group(); sock.position.set(-1.15, 1.025, -0.414); scene.add(sock);
  mk(RB(0.085, 0.085, 0.012, 0.01), std('#eeebe3', 0.35), 0, 0, 0, sock);
  const holeM = std('#0a0a0a', 0.8);
  [[-0.011, 0.004], [0.011, 0.004], [0, -0.009]].forEach(([x, y]) => mk(new T.CylinderGeometry(0.0028, 0.0028, 0.004, 12), holeM, x, y, 0.006, sock).rotation.x = Math.PI / 2);
  mk(new T.TorusGeometry(0.024, 0.0018, 8, 40), std('#e2ded4', 0.4), 0, 0, 0.006, sock);

  // fruit bowl (porcelain: gets the warm subsurface glow below, once that helper exists)
  const fruitBowl = mk(lathe(smooth([[0, 0], [0.06, 0.002], [0.1, 0.02], [0.125, 0.06], [0.13, 0.08], [0.124, 0.082], [0.118, 0.06], [0.094, 0.024], [0.05, 0.012], [0, 0.012]], 30), 64), phys({ color: '#efe9dd', roughness: 0.22, clearcoat: 0.7, clearcoatRoughness: 0.1, side: T.DoubleSide, normalMap: peelN, normalScale: new T.Vector2(0.05, 0.05) }), 1.42, 0.92, -0.05, scene);
  staticDecals.push(contact(scene, 0.3, 0.3, 1.42, 0.922, -0.05, 0.55));

  // basil plant under the lamp: curved stems, decussate leaf pairs with petioles, quilted veined leaves
  // and a translucency (subsurface) term so light glows through the blades
  const plant = new T.Group(); plant.position.set(1.78, 0.92, -0.26); scene.add(plant);
  const potM = std('#ffffff', 1, 0, Object.assign({}, terraSet, { normalScale: new T.Vector2(0.5, 0.5) }));
  mk(lathe(smooth([[0, 0.012], [0.05, 0.012], [0.054, 0.016], [0.066, 0.11], [0.074, 0.114], [0.075, 0.13], [0.069, 0.132], [0.064, 0.12], [0, 0.114]], 30), 64), potM, 0, 0, 0, plant);
  mk(lathe(smooth([[0, 0], [0.062, 0], [0.068, 0.004], [0.072, 0.014], [0.069, 0.015], [0.064, 0.006], [0, 0.005]], 16), 64), potM, 0, 0, 0, plant);
  const soil = surface(256, 256, (u, v) => { const cl = cells(u, v, 40), n = fbm(u, v, 12, 12, 3); const perl = cl.h > 0.9 && cl.d < 0.25; const grain = 1 - sstep(0.1, 0.45, cl.d); const k = 0.08 + 0.06 * n + 0.04 * grain; return { c: perl ? [0.82, 0.8, 0.74] : [k * 1.25, k * 0.95, k * 0.7], h: grain * 0.7 + n * 0.3 + (perl ? 0.6 : 0), r: perl ? 0.6 : 0.92 }; });
  const soilM = std('#ffffff', 1, 0, Object.assign(pbr(soil, 4, [2, 2]), { normalScale: new T.Vector2(1, 1) }));
  mk(new T.CircleGeometry(0.0655, 48), soilM, 0, 0.118, 0, plant).rotation.x = -Math.PI / 2;
  staticDecals.push(contact(scene, 0.22, 0.22, 1.78, 0.922, -0.26, 0.6));

  // ---- basil leaves: ovate, strongly domed blades with wavy margins, midrib and arching veins.
  // All leaves (and all stems) are merged into one mesh each; per-leaf age tints live in vertex colours.
  const LW = 0.052, LH = 0.064;
  const halfW = (v) => 0.5 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(v, 0, 1), 0.78)), 0.7) * (1 - 0.1 * v) * (1 - 0.025 * Math.pow(Math.sin(v * 22), 2));
  const VEINS = [0.12, 0.28, 0.44, 0.6, 0.75];
  const veinDist = (u, v) => {
    const d = Math.abs(u - 0.5);
    let m = Math.max(0, d - (0.008 * (1 - v) + 0.003));
    for (const vi of VEINS) { const vv = vi + 0.55 * d + 1.4 * d * d; m = Math.min(m, Math.abs(v - vv) * 0.9 + Math.max(0, d - halfW(v) * 0.92)); }
    return m;
  };
  const leafTex = (damaged) => {
    const spots = []; if (damaged) for (let i = 0; i < 4; i++) spots.push([0.32 + rand() * 0.36, 0.25 + rand() * 0.5, 0.012 + rand() * 0.022]);
    const hole = damaged ? [0.66, 0.52, 0.05] : null;
    const sf = surface(384, 576, (u, v) => {
      const vd = veinDist(u, v), vein = 1 - sstep(0.0, 0.005, vd), n = fbm(u, v, 6, 9, 3), fine = fbm(u, v, 24, 36, 2);
      const edge = Math.abs(u - 0.5) / Math.max(1e-3, halfW(v));
      let c = mix3([0.1, 0.29, 0.07], [0.2, 0.45, 0.12], clamp(0.55 + (n - 0.5) * 1.3 + (fine - 0.5) * 0.4 - Math.pow(edge, 3) * 0.35, 0, 1));
      c = mix3(c, [0.34, 0.58, 0.22], vein * 0.25);
      let spot = 0;
      for (const [sx, sy, sr] of spots) { const d = Math.hypot(u - sx, (v - sy) * 0.67); if (d < sr * 1.8) { const core = 1 - sstep(sr * 0.55, sr, d), halo = (1 - sstep(sr, sr * 1.8, d)) * (1 - core); c = mix3(c, [0.62, 0.6, 0.18], halo * 0.6); c = mix3(c, [0.36, 0.25, 0.1], core); spot = Math.max(spot, core); } }
      if (hole) { const d = Math.hypot(u - hole[0], (v - hole[1]) * 0.67); const rim = (1 - sstep(hole[2], hole[2] * 1.5, d)); c = mix3(c, [0.45, 0.4, 0.15], rim * 0.7); }
      const quilt = sstep(0.0, 0.07, vd);
      return { c, h: quilt * 0.55 - vein * 0.18 + n * 0.1 + fine * 0.05, r: 0.36 + 0.1 * vein + 0.1 * n + spot * 0.35 };
    });
    const alpha = grayTex(384, 576, (u, v) => (Math.abs(u - 0.5) < halfW(v) && !(hole && Math.hypot(u - hole[0], (v - hole[1]) * 0.67) < hole[2] * (0.75 + 0.5 * vn(u * 40, v * 40, 40, 40))) ? 1 : 0));
    const set = pbr(sf, 4);
    [alpha, set.map, set.normalMap, set.roughnessMap].forEach((t2) => { t2.wrapS = t2.wrapT = T.ClampToEdgeWrapping; });
    return { set, alpha };
  };
  const addSSS = (mat, color, strength) => {
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.sssColor = { value: new T.Color(color) }; sh.uniforms.sssStrength = { value: strength };
      sh.fragmentShader = sh.fragmentShader
        // underside of the blade: paler, bluish and matt, like real basil
        .replace('#include <color_fragment>', '#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = diffuseColor.rgb * vec3(1.32, 1.25, 1.12) + vec3(0.02, 0.03, 0.03);')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (!gl_FrontFacing) roughnessFactor = min(1.0, roughnessFactor + 0.3);')
        .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
        uniform vec3 sssColor; uniform float sssStrength;
        // fast translucency: light that enters the back of the blade and exits towards the viewer
        void RE_Direct_Leaf(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
          RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          vec3 H = normalize(directLight.direction + geometryNormal * 0.45);
          float through = pow(saturate(dot(geometryViewDir, -H)), 3.0);
          float back = saturate(dot(-geometryNormal, directLight.direction));
          reflectedLight.directDiffuse += directLight.color * sssColor * material.diffuseColor * (through * 3.0 + back * 1.2) * sssStrength;
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Leaf`);
    };
    mat.customProgramCacheKey = () => 'leaf-sss-2';
    return mat;
  };
  // fast subsurface scattering for solid food (eggs, cheese, apples, tomatoes): light wraps a little past the
  // shadow line in the colour of what lies under the skin, and thin edges glow when lit from behind. A few extra
  // instructions on the pixels of these objects only, no extra pass.
  const foodSSS = (mat, color, strength, wrap = 0.5) => {
    const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey();
    mat.onBeforeCompile = (sh, r) => {
      prev.call(mat, sh, r);
      sh.uniforms.fsssColor = { value: new T.Color(color) }; sh.uniforms.fsssStrength = { value: strength }; sh.uniforms.fsssWrap = { value: wrap };
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
        uniform vec3 fsssColor; uniform float fsssStrength, fsssWrap;
        void RE_Direct_Food(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
          RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          float nl = dot(geometryNormal, directLight.direction);
          float wrapped = saturate((nl + fsssWrap) / (1.0 + fsssWrap)) - saturate(nl);          // only the band past the terminator
          float edge = 1.0 - saturate(dot(geometryNormal, geometryViewDir));
          float behind = pow(saturate(dot(geometryViewDir, -directLight.direction)), 6.0) * edge * edge * edge; // back-lit rims only
          reflectedLight.directDiffuse += directLight.color * fsssColor * BRDF_Lambert(material.diffuseColor) * (wrapped + behind * 0.8) * fsssStrength;
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Food`);
    };
    mat.customProgramCacheKey = () => prevKey + '|food-sss';
    return mat;
  };
  // porcelain lets a little light through: a warm glow on the shadow side and at the thin rim
  foodSSS(fruitBowl.material, '#ffd6a8', 0.7, 0.8);
  const LEAF = [leafTex(false), leafTex(true)];
  const leafMat = (t2) => addSSS(phys(Object.assign({ color: '#ffffff', vertexColors: true, roughness: 1, alphaMap: t2.alpha, alphaTest: 0.5, alphaToCoverage: true, side: T.DoubleSide, sheen: 0.15, sheenColor: new T.Color('#a8dc80'), sheenRoughness: 0.6, envMapIntensity: 0.22 }, t2.set, { normalScale: new T.Vector2(0.35, 0.35) })), '#b4f562', 0.65);
  const leafGeo = (seed) => displace(new T.PlaneGeometry(LW, LH, 12, 20).translate(0, LH / 2, 0), (p) => {
    const x = p.x / (LW / 2), y = p.y / LH;
    p.z = -0.0095 * x * x * (0.5 + y) - 0.012 * y * y + 0.005 * y + 0.0016 * Math.sin(y * 17 + seed * 9) * x * x + 0.001 * (vn(x * 3 + seed * 10, y * 5, 64, 64) - 0.5);
    const tw = (seed % 1 - 0.5) * 0.6 * y; const z = p.z; p.z = z * Math.cos(tw) - p.x * Math.sin(tw) * 0.3; p.x = p.x + z * Math.sin(tw) * 0.3;
  });
  const leafGeos = [0.13, 0.41, 0.77, 0.29, 0.58].map(leafGeo);
  const stemM = phys({ color: '#4a7a2e', roughness: 0.5, sheen: 0.15, sheenColor: new T.Color('#9fd07a') });
  const petGeo = new T.CylinderGeometry(0.0011, 0.0016, 1, 6).translate(0, 0.5, 0);
  const qUp = new V3(0, 1, 0);
  // a basil bush: stems from the soil with leaf pairs, side shoots and young tips. o scales it (the defaults are the
  // small pot under the lamp); rnd is the random source, so a second bush does not change anything made after it
  const growBasil = (rnd, o = {}) => {
  const { n = 8, r0 = 0.018, y0 = 0.116, hS = 1, lS = 1, sS = 1, tR = 1 } = o;
  const leafParts = [[], []], stemParts = [], tmpRoot = new T.Group();
  const addLeaf = (holder, tilt, sz, age, pl, damaged) => {
    const pet = new T.Mesh(petGeo); pet.scale.set(1, Math.max(pl, 0.0015), 1); pet.rotation.x = -tilt * 0.8; holder.add(pet); stemParts.push(pet);
    const leaf = new T.Mesh(leafGeos[Math.floor(rnd() * leafGeos.length)]);
    leaf.position.copy(new V3(0, Math.cos(tilt * 0.8), -Math.sin(tilt * 0.8)).multiplyScalar(pl));
    leaf.rotation.set(-tilt, 0, (rnd() - 0.5) * 0.5); leaf.scale.setScalar(sz * sS);
    holder.add(leaf);
    // age tint: old leaves deeper and greyer, young ones brighter and more yellow-green
    const j = (rnd() - 0.5) * 0.1;
    leaf.userData.tint = age < 0.33 ? [0.72 + j, 0.78 + j, 0.7 + j] : age < 0.75 ? [0.92 + j, 0.96 + j, 0.88 + j] : [1.12 + j, 1.18 + j, 0.82 + j];
    (damaged ? leafParts[1] : leafParts[0]).push(leaf);
  };
  for (let s = 0; s < n; s++) {
    const a = (s / n) * Math.PI * 2 + rnd() * 0.6, lean = (0.08 + rnd() * 0.12) * lS, hgt = (0.09 + rnd() * 0.08) * hS;
    const base = new V3(Math.cos(a) * r0, y0, Math.sin(a) * r0);
    const out = new V3(Math.cos(a), 0, Math.sin(a));
    const curve = new T.CatmullRomCurve3([base, base.clone().add(new V3(0, hgt * 0.35, 0)).addScaledVector(out, lean * 0.15), base.clone().add(new V3(0, hgt * 0.7, 0)).addScaledVector(out, lean * 0.45), base.clone().add(new V3(0, hgt, 0)).addScaledVector(out, lean * 0.6)]);
    const tube = new T.Mesh(new T.TubeGeometry(curve, 24, (0.0024 - (s % 8) * 0.0001) * tR, 6, false)); tmpRoot.add(tube); stemParts.push(tube);
    const nodes = 3 + (hgt > 0.14 * hS ? 1 : 0);
    for (let n = 0; n <= nodes; n++) {
      const tN = n === nodes ? 1 : 0.22 + (n / nodes) * 0.72, top = n === nodes;
      const P = curve.getPointAt(tN), Tg = curve.getTangentAt(tN);
      const node = new T.Group(); node.position.copy(P); node.quaternion.setFromUnitVectors(qUp, Tg); node.rotateY(n * Math.PI / 2 + s); tmpRoot.add(node);
      if (top) {
        // growing tip: a tight cluster of young, upward-cupped leaves
        for (let k = 0; k < 6; k++) { const h2 = new T.Group(); h2.rotation.y = (k / 6) * Math.PI * 2 + rnd() * 0.4; node.add(h2); addLeaf(h2, k < 4 ? 0.3 + rnd() * 0.2 : 0.08 + rnd() * 0.1, k < 4 ? 0.38 + rnd() * 0.12 : 0.22 + rnd() * 0.06, 1, 0.002, false); }
        continue;
      }
      for (let k = 0; k < 2; k++) {
        const holder = new T.Group(); holder.rotation.y = k * Math.PI + (rnd() - 0.5) * 0.3; node.add(holder);
        const age = n / nodes;
        addLeaf(holder, 0.95 - n * 0.08 + rnd() * 0.3, (1.38 - age * 0.5) * (0.86 + rnd() * 0.26), age, 0.012 * (1.3 - age * 0.5), n === 0 && rnd() < 0.4);
      }
      // side shoots in the leaf axils
      if (n < nodes - 1) for (let k = 0; k < 2; k++) { const h2 = new T.Group(); h2.rotation.y = k * Math.PI + Math.PI / 2 + (rnd() - 0.5) * 0.4; node.add(h2); addLeaf(h2, 0.55 + rnd() * 0.2, 0.34 + rnd() * 0.1, 1, 0.003, false); }
    }
  }
  tmpRoot.updateMatrixWorld(true);
  return { leafParts, stemParts };
  };
  const { leafParts, stemParts } = growBasil(rand);
  const bake = (meshes, withTint) => T.BufferGeometryUtils.mergeGeometries(meshes.map((m) => {
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    if (withTint) { const n = g.attributes.position.count, col = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.set(m.userData.tint, i * 3); g.setAttribute('color', new T.BufferAttribute(col, 3)); }
    return g;
  }));
  // the foliage keeps live light even with the bake: its glow comes from the lamp shining through the leaves
  // from behind, which a bake per leaf side cannot hold (the leaf itself blocks it)
  const foliage = [];
  LEAF.forEach((t2, i) => { if (!leafParts[i].length) return; const m = mk(bake(leafParts[i], true), leafMat(t2), 0, 0, 0, plant); m.userData.leafAlpha = t2.alpha; foliage.push(m); });
  foliage.push(mk(bake(stemParts, false), stemM, 0, 0, 0, plant));

  // pendant lamp, light cone, moon through a window
  const lampX = 1.25, lampY = 2.2;
  mk(new T.CylinderGeometry(0.004, 0.004, 1.2, 6), std('#111', 0.6), lampX, lampY + 0.68, 0.02, scene, false);
  mk(lathe(smooth([[0.02, 0.2], [0.04, 0.17], [0.13, 0.04], [0.16, 0]], 20), 64), std('#24372c', 0.4, 0.6, { side: T.DoubleSide, roughnessMap: brushed }), lampX, lampY - 0.1, 0.02, scene, false);
  const bulb = mk(new T.SphereGeometry(0.05, 24, 16), new T.MeshBasicMaterial({ color: new T.Color(9, 5.8, 3.1) }), lampX, lampY - 0.07, 0.02, scene, false);
  // a warm incandescent-like bulb (about 2700 K, half white-balanced like a photo would be) against the cool moonlight;
  // the intensity keeps the brightness the lamp had in a more neutral white
  const key = new T.SpotLight(new T.Color(1, 0.64, 0.36), 4.2, 6, 0.58, 0.7, 1.4);
  key.position.set(lampX, lampY - 0.08, 0.02); key.target.position.set(lampX, 0, 0.02); // straight down, same axis as the shade
  key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0002; key.shadow.radius = 6; key.shadow.blurSamples = 16;
  scene.add(key, key.target);
  const beamMat = (color, op) => new T.ShaderMaterial({
    uniforms: { color: { value: new T.Color(color) }, opacity: { value: op }, len: { value: 1 }, axis: { value: new V3(0, 1, 0) } },
    vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP=position; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform vec3 color; uniform vec3 axis; uniform float opacity; uniform float len; varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ float t=clamp(dot(vP,axis)/len+.5,0.,1.); float f=pow(abs(dot(normalize(vN),normalize(vV))),2.); gl_FragColor=vec4(color*opacity*f*mix(.08,1.,t*t),1.); }',
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
  });
  const fx = [];
  const coneLen = 1.18;
  const lampCone = new T.Mesh(new T.CylinderGeometry(0.15, 0.15 + Math.tan(0.58 * 0.72) * coneLen, coneLen, 64, 1, true), beamMat('#ffcf98', 0.07)); lampCone.material.uniforms.len.value = coneLen;
  lampCone.position.set(lampX, lampY - 0.1 - coneLen / 2, 0.02); scene.add(lampCone); fx.push(lampCone);
  const moonDir = new V3(-3.5, 4.2, 5).normalize();
  const moon = new T.DirectionalLight('#9fb6ff', 1.25);
  const winP = new V3(-0.25, 0.35, 0.95);
  moon.position.copy(winP).addScaledVector(moonDir, 7); moon.target.position.copy(winP);
  moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048);
  Object.assign(moon.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 14 }); moon.shadow.bias = -0.0003; moon.shadow.radius = 6; moon.shadow.blurSamples = 20; moon.shadow.mapSize.set(1024, 1024);
  scene.add(moon, moon.target);
  // window gobo: invisible to the camera, but it casts the window-pane shadow pattern
  const gob = new T.Shape(); gob.moveTo(-5, -5); gob.lineTo(5, -5); gob.lineTo(5, 5); gob.lineTo(-5, 5); gob.lineTo(-5, -5);
  const pane = (x, y, w, h) => { const p = new T.Path(); p.moveTo(x, y); p.lineTo(x, y + h); p.lineTo(x + w, y + h); p.lineTo(x + w, y); p.lineTo(x, y); gob.holes.push(p); };
  const ww = 0.5, wh = 0.62, mu = 0.045;
  pane(-ww - mu / 2, mu / 2, ww, wh); pane(mu / 2, mu / 2, ww, wh); pane(-ww - mu / 2, -wh - mu / 2, ww, wh); pane(mu / 2, -wh - mu / 2, ww, wh);
  const gobo = new T.Mesh(new T.ShapeGeometry(gob), new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: T.DoubleSide }));
  gobo.position.copy(winP).addScaledVector(moonDir, 3.2); gobo.lookAt(winP); gobo.castShadow = true; scene.add(gobo);
  const beamLen = 3.2;
  // soft beam with the window's proportions, from the window down to the floor patch
  const beamFull = beamLen + winP.y / moonDir.y;
  const winBeam = new T.Mesh(new T.CylinderGeometry(1, 1, beamFull, 64, 1, true).rotateX(Math.PI / 2), beamMat('#9fb6ff', 0.04));
  winBeam.material.uniforms.len.value = beamFull; winBeam.material.uniforms.axis.value.set(0, 0, -1);
  winBeam.scale.set(ww + mu / 2 + 0.02, wh + mu / 2 + 0.02, 1);
  winBeam.quaternion.copy(gobo.quaternion);
  winBeam.position.copy(winP).addScaledVector(moonDir, beamLen - beamFull / 2); scene.add(winBeam); fx.push(winBeam);
  const hemi = new T.HemisphereLight('#9fb8aa', '#1a130d', 0.16); scene.add(hemi);
  const rim = new T.DirectionalLight('#d8efe2', 0.3); rim.position.set(2, 3, -3); scene.add(rim);

  const clockHands = { h: null, m: null };
  // ------------------------------------------------------------------ the left wall: a calendar and a tea towel
  {
    const cal = draw(384, 576, (c, w, h) => {
      c.fillStyle = '#faf7f0'; c.fillRect(0, 0, w, h);
      const sky = c.createLinearGradient(0, 0, 0, h * 0.42); sky.addColorStop(0, '#8fb3cf'); sky.addColorStop(1, '#e8dcc2'); c.fillStyle = sky; c.fillRect(14, 14, w - 28, h * 0.4);
      c.fillStyle = '#5d7486'; c.beginPath(); c.moveTo(14, h * 0.32); c.lineTo(w * 0.3, h * 0.12); c.lineTo(w * 0.48, h * 0.26); c.lineTo(w * 0.66, h * 0.08); c.lineTo(w - 14, h * 0.3); c.lineTo(w - 14, h * 0.42); c.lineTo(14, h * 0.42); c.fill();
      c.fillStyle = '#f4f4f2'; c.beginPath(); c.moveTo(w * 0.6, h * 0.11); c.lineTo(w * 0.66, h * 0.08); c.lineTo(w * 0.72, h * 0.12); c.lineTo(w * 0.66, h * 0.14); c.fill();
      c.fillStyle = '#3f6b4e'; c.fillRect(14, h * 0.36, w - 28, h * 0.06);
      c.fillStyle = '#1c2621'; c.font = `800 30px ${FONT}`; c.fillText('November 2026', 20, h * 0.5);
      const days = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'], cw = (w - 40) / 7, ch = 42, y0 = h * 0.55;
      c.font = `700 13px ${FONT}`; days.forEach((d, i) => { c.fillStyle = i > 4 ? '#b3261e' : '#5c655f'; c.fillText(d, 22 + i * cw, y0); });
      c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = 1;
      for (let dnum = 1; dnum <= 30; dnum++) { const idx = dnum + 5, col = idx % 7, row = Math.floor(idx / 7); const x = 20 + col * cw, y = y0 + 8 + row * ch; c.strokeRect(x, y, cw, ch); c.fillStyle = col > 4 ? '#b3261e' : '#1c2621'; c.font = `600 13px ${FONT}`; c.fillText(String(dnum), x + 4, y + 15); }
      const note = (dnum, txt, col) => { const idx = dnum + 5, x = 20 + (idx % 7) * cw, y = y0 + 8 + Math.floor(idx / 7) * ch; c.fillStyle = col; c.font = `700 15px Caveat, cursive`; c.fillText(txt, x + 3, y + 33); };
      note(13, 'Zahnarzt', '#2a4fa0'); note(21, 'Mila Geb.!', '#2a4fa0'); note(27, 'Einkauf', '#2a4fa0'); note(30, 'Frugio testen', '#b3261e');
      { const idx = 35, x = 20 + (idx % 7) * cw, y = y0 + 8 + Math.floor(idx / 7) * ch; c.strokeStyle = '#b3261e'; c.lineWidth = 2; c.beginPath(); c.ellipse(x + cw / 2, y + ch / 2, cw / 2 - 2, ch / 2 - 3, 0, 0, 7); c.stroke(); }
   }, { srgb: true });
    const calM = phys({ color: '#ffffff', map: cal, roughness: 0.8, side: T.DoubleSide, normalMap: paperN, normalScale: new T.Vector2(0.3, 0.3) });
    // a kitchen wall clock: matte black rim, cream face with minute ticks; in the time chapter its hands follow
    // the timeline, so they spin while time is played forward
    const clockFace = draw(512, 512, (c, w, h) => {
      c.fillStyle = '#f5f1e8'; c.beginPath(); c.arc(w / 2, h / 2, w / 2, 0, 7); c.fill();
      c.strokeStyle = '#1d211f'; c.lineCap = 'butt';
      for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2, big = i % 5 === 0, r1 = w * 0.47, r2 = w * (big ? 0.39 : 0.44); c.lineWidth = big ? 10 : 3; c.beginPath(); c.moveTo(w / 2 + Math.sin(a) * r1, h / 2 - Math.cos(a) * r1); c.lineTo(w / 2 + Math.sin(a) * r2, h / 2 - Math.cos(a) * r2); c.stroke(); }
    }, { srgb: true });
    const clockG = new T.Group(); clockG.position.set(-1.85, 2.08, -0.42); clockG.scale.setScalar(1.2); scene.add(clockG); // above the shelf, in view of the time chapter
    const handM = std('#151816', 0.5, 0.2);
    mk(new T.CylinderGeometry(0.165, 0.165, 0.032, 64).rotateX(Math.PI / 2), std('#1b1d1c', 0.55, 0.1), 0, 0, 0.016, clockG);
    mk(new T.CircleGeometry(0.15, 64), std('#ffffff', 0.6, 0, { map: clockFace }), 0, 0, 0.0325, clockG, false);
    const hand = (len, wd, z) => { const g = new T.BoxGeometry(wd, len, 0.003); g.translate(0, len / 2 - 0.02, 0); return mk(g, handM, 0, 0, z, clockG); };
    clockHands.h = hand(0.09, 0.011, 0.036); clockHands.m = hand(0.13, 0.007, 0.04);
    mk(new T.CylinderGeometry(0.008, 0.008, 0.008, 20).rotateX(Math.PI / 2), handM, 0, 0, 0.042, clockG);
    // a slightly domed glass over the face, held by a black bezel: it catches the lamp and the room
    { const R = 1.05, cap = 0.158, th = Math.asin(cap / R); // about 12 mm of dome
      const dome = new T.SphereGeometry(R, 64, 6, 0, Math.PI * 2, 0, th).rotateX(Math.PI / 2);
      // only its reflection is drawn (added on top): seen through, the face stays as sharp as without glass
      // planar uv over the face, for the sheen below
      { const pa = dome.attributes.position, uv = dome.attributes.uv; for (let i = 0; i < pa.count; i++) uv.setXY(i, pa.getX(i) / cap * 0.5 + 0.5, pa.getY(i) / cap * 0.5 + 0.5); uv.needsUpdate = true; }
      // at night the room it faces is dark, so the glass also carries the faint reflection of the window: two soft
      // diagonal bands across the upper left, fading towards the rim
      const sheen = draw(256, 256, (c, w, h) => {
        c.translate(w / 2, h / 2); c.rotate(-Math.PI / 4);
        const band = (y, hw, a) => { const g = c.createLinearGradient(0, y - hw, 0, y + hw); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(-w, y - hw, 2 * w, 2 * hw); };
        c.fillStyle = '#000'; c.fillRect(-w, -h, 2 * w, 2 * h); band(-62, 26, 0.9); band(-18, 9, 0.55);
        c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'multiply';
        const r = c.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w * 0.5); r.addColorStop(0, '#fff'); r.addColorStop(1, '#000'); c.fillStyle = r; c.fillRect(0, 0, w, h);
      }, { srgb: true });
      const domeM = phys({ color: '#000000', roughness: 0.14, metalness: 0, envMapIntensity: 4.5, emissive: '#dfe8ff', emissiveMap: sheen, emissiveIntensity: 0.13, transparent: true, depthWrite: false, blending: T.AdditiveBlending });
      mk(dome, domeM, 0, 0, 0.057 - R, clockG, false);
      mk(new T.TorusGeometry(cap + 0.002, 0.012, 12, 64), std('#1b1d1c', 0.5, 0.1), 0, 0, 0.044, clockG); }
    const calG = new T.Group(); calG.position.set(-2.94, 1.5, -0.414); scene.add(calG);
    mk(displace(new T.PlaneGeometry(0.28, 0.42, 6, 8), (p) => { const tt = (0.21 - p.y) / 0.42; p.z = 0.012 * tt * tt; }), calM, 0, 0, 0.002, calG, false);
    mk(new T.CylinderGeometry(0.0018, 0.0018, 0.02, 8), chrome, 0, 0.215, 0.008, calG).rotation.x = Math.PI / 2; // nail
    // tea towel on a bar on the sink cabinet door: linen with red stripes, hanging in soft folds
    const towelTex = surface(256, 512, (u, v) => { const wx = Math.sin(u * 300 * Math.PI) * 0.5 + 0.5, wy = Math.sin(v * 600 * Math.PI) * 0.5 + 0.5, s1 = Math.abs(u - 0.5) > 0.38 && Math.abs(u - 0.5) < 0.43; const k = 0.88 + 0.06 * fbm(u, v, 8, 16, 2) - 0.03 * wx * wy; return { c: s1 ? [0.62, 0.16, 0.14] : [k, k * 0.97, k * 0.92], h: wx * 0.4 + wy * 0.4, r: 0.95 }; });
    const towelM = std('#ffffff', 1, 0, Object.assign(pbr(towelTex, 1.2), { side: T.DoubleSide, normalScale: new T.Vector2(0.5, 0.5), envMapIntensity: 0.15 }));
    // a short chrome bar on two posts near the top of the door, the towel draped over it: the short back part hangs
    // between bar and door, it curves over the bar, the longer front part falls in soft folds and flares at the hem
    const WZ = 0.2, RX = 2.55, RY = 0.79, RZ = WZ + 0.032, RR = 0.007, BACK = 0.09, FRONT = 0.3, WRAP = Math.PI * (RR + 0.004); // WZ: the door's face
    const bar = mk(new T.CylinderGeometry(RR, RR, 0.3, 24), chrome, RX, RY, RZ, scene); bar.rotation.z = Math.PI / 2;
    [-0.13, 0.13].forEach((dx) => {
      mk(new T.CylinderGeometry(0.005, 0.005, 0.032, 16), chrome, RX + dx, RY, WZ + 0.016, scene).rotation.x = Math.PI / 2; // post
      mk(new T.CylinderGeometry(0.011, 0.012, 0.005, 20), chrome, RX + dx, RY, WZ + 0.0025, scene).rotation.x = Math.PI / 2; // rose
    });
    const L = BACK + WRAP + FRONT;
    const tow = displace(new T.PlaneGeometry(0.24, L, 24, 60), (p) => {
      const s2 = (p.y + L / 2), x = p.x; // s2: 0 at the back hem, L at the front hem
      let y, z;
      const r = RR + 0.004;
      if (s2 < BACK) { y = RY - (BACK - s2); z = RZ - r; } // back part, behind the bar
      else if (s2 < BACK + WRAP) { const a = (s2 - BACK) / r; y = RY + Math.sin(a) * r; z = RZ - Math.cos(a) * r; } // over the bar
      else { const d = s2 - BACK - WRAP; y = RY - d; z = RZ + r + 0.004 * d; } // front part
      const fromBar = s2 < BACK ? BACK - s2 : s2 > BACK + WRAP ? s2 - BACK - WRAP : 0, sign = s2 < BACK ? -1 : 1;
      const fold = Math.sin(x * 48 + 0.6) * 0.007 + Math.sin(x * 21 + 2) * 0.004;
      z += sign * fold * Math.min(1, fromBar / 0.12) * (0.6 + fromBar * 1.5);
      if (s2 < BACK) z = Math.max(z, WZ + 0.006); // never through the door
      p.set(x * (1 + 0.12 * Math.max(0, fromBar - 0.15) * (sign > 0 ? 1 : 0.3)), y, z);
    });
    const towel = mk(tow, towelM, RX, 0, 0, scene, false); towel.castShadow = true;
  }

  // dust: a grey film on the tops nobody wipes (fridge, tall cabinet, the shelf), thicker towards the back and in
  // fluffy clumps; a transparent sheet just above each top
  const dustTex = (() => {
    const n = 256, c = mkCanvas(n, n), g = c.getContext('2d'), im = g.createImageData(n, n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = x / n, v = y / n, k = (y * n + x) * 4, edge = Math.min(u, 1 - u, v, 1 - v);
      const a = (0.35 + 0.65 * fbm(u, v, 6, 6, 4)) * (0.45 + 0.55 * (1 - v)) * sstep(0.0, 0.06, edge) + (vn(u * 180, v * 180, 180, 180) > 0.93 ? 0.35 : 0);
      im.data[k] = 168; im.data[k + 1] = 163; im.data[k + 2] = 152; im.data[k + 3] = clamp(a, 0, 1) * 200;
    }
    g.putImageData(im, 0, 0); return tx(c, { srgb: true });
  })();
  const dustM = std('#ffffff', 0.95, 0, { map: dustTex, transparent: true, depthWrite: false, envMapIntensity: 0.1 });
  const dust = (parent, w, d, x, y, z) => { const m = new T.Mesh(new T.PlaneGeometry(w, d), dustM); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); m.renderOrder = 1; parent.add(m); return m; };
  dust(scene, 0.58, 0.6, -0.73, 2.101, -0.11);
  // ------------------------------------------------------------------ the left run: base cabinets, an open shelf, the coffee corner
  // a second base run left of the tall cabinet (open end unit with the vegetable crate, a drawer stack, a door), the
  // same fronts and stone as the right counter; an oak shelf 60 cm above it with an LED strip lighting the worktop.
  // Own hash instead of rand(): the shared random sequence (scratches, fingerprints further down) stays as it was.
  const hr = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const oakSf = surface(512, 128, (u, v) => {
    const wob = fbm(u, v, 3, 2, 3), g = Math.sin((v * 14 + wob * 3.5) * Math.PI * 2) * 0.5 + 0.5, pore = vn(u * 256, v * 24, 256, 24);
    const k = 0.4 + 0.07 * g + 0.07 * fbm(u, v, 8, 2, 3) - (pore > 0.78 ? 0.06 : 0);
    return { c: [k * 0.98, k * 0.68, k * 0.42], h: g * 0.25 - (pore > 0.78 ? 0.35 : 0), r: 0.5 + 0.12 * g + (pore > 0.78 ? 0.15 : 0) };
  });
  const oakM = std('#ffffff', 1, 0, Object.assign(pbr(oakSf, 1.2), { normalScale: new T.Vector2(0.4, 0.4), envMapIntensity: 0.3 }));
  const LSX = -1.85, LSY = 1.5, LSD = 0.24, LSZ = -0.42 + LSD / 2; // shelf centre, height, depth
  const shelfLed = new T.PointLight('#ffc78f', 2.2, 2.4, 2); shelfLed.position.set(LSX, LSY - 0.05, -0.3); scene.add(shelfLed);
  {
    mk(RB(1.4, 0.05, LSD, 0.005), oakM, LSX, LSY - 0.0075, LSZ, scene); // 5 cm solid oak, top at LSY + 0.0175
    dust(scene, 1.38, LSD - 0.01, LSX, LSY + 0.0185, LSZ);
    const steelBlack = std('#1c1d1c', 0.55, 0.6);
    [-0.5, 0.5].forEach((dx) => { mk(new T.BoxGeometry(0.022, 0.16, 0.006), steelBlack, LSX + dx, LSY - 0.113, -0.417, scene); mk(new T.BoxGeometry(0.022, 0.006, LSD - 0.02), steelBlack, LSX + dx, LSY - 0.0355, LSZ - 0.01, scene); });
    mk(new T.BoxGeometry(1.3, 0.006, 0.012), new T.MeshBasicMaterial({ color: new T.Color(1.7, 1.15, 0.7) }), LSX, LSY - 0.036, LSZ + 0.07, scene, false); // the LED strip itself
    // storage jars: glass with a cork lid, filled with pasta, rice, red lentils and coffee
    const grainSf = surface(128, 128, (u, v) => { const c = cells(u, v, 16); const k = 0.75 + 0.25 * (1 - sstep(0.15, 0.5, c.d)) * c.h; return { c: [k, k, k], h: 1 - sstep(0.1, 0.5, c.d), r: 0.8 }; });
    const grainSet = pbr(grainSf, 3, [2, 3]), corkM = std('#9c7650', 0.85);
    [[-2.44, 0.18, '#e6c77a'], [-2.31, 0.22, '#efece4'], [-2.18, 0.15, '#c8582f'], [-2.05, 0.19, '#3a2417']].forEach(([x, h, col], i) => {
      const r = 0.05, g = new T.Group(); g.position.set(x, LSY + 0.0175, LSZ - 0.02 + (hr(i) - 0.5) * 0.03); scene.add(g);
      mk(new T.CylinderGeometry(r, r, h, 40, 1, true), glassMat({ thickness: 0.004, roughness: 1 }), 0, h / 2, 0, g, false);
      const fill = h * (0.55 + 0.3 * hr(i + 9));
      mk(new T.CylinderGeometry(r - 0.004, r - 0.004, fill, 32), std(col, 1, 0, Object.assign({}, grainSet, { normalScale: new T.Vector2(0.8, 0.8) })), 0, fill / 2 + 0.003, 0, g);
      mk(new T.CylinderGeometry(r + 0.002, r + 0.002, 0.022, 40), corkM, 0, h + 0.008, 0, g);
    });
    // three cookbooks, the last one leaning against the others
    [['#7a2e26', 0.24, 0.032], ['#264a5a', 0.22, 0.026], ['#d9c9a3', 0.2, 0.03]].forEach(([col, h, d], i) => {
      const b = mk(RB(d, h, 0.17, 0.003), std(col, 0.7), -1.72 + i * 0.036, LSY + 0.0175 + h / 2, LSZ - 0.01, scene);
      if (i === 2) { b.rotation.z = -0.18; b.position.x += 0.018; b.position.y -= 0.01; }
    });
    // a cream stoneware jug
    mk(lathe(smooth([[0, 0], [0.04, 0], [0.048, 0.02], [0.05, 0.07], [0.042, 0.11], [0.036, 0.13], [0.04, 0.15], [0.037, 0.151], [0.032, 0.13], [0, 0.13]], 24), 48), std('#e9e1d0', 0.35), -1.3, LSY + 0.0175, LSZ, scene);
  }
  {
    const R0 = -2.62, R1 = -1.08, U1 = R0 + 0.3; // run from R0 to R1; the open end unit from R0 to U1
    mk(new T.BoxGeometry(R1 - U1, 0.82, 0.6), cab, (U1 + R1) / 2, 0.47, -0.12, scene);
    mk(new T.BoxGeometry(R1 - R0, 0.08, 0.56), std('#090c0b', 0.85), (R0 + R1) / 2, 0.04, -0.16, scene);
    [R0 + 0.009, U1 - 0.009].forEach((x) => mk(new T.BoxGeometry(0.018, 0.82, 0.6), cab, x, 0.47, -0.12, scene));
    mk(new T.BoxGeometry(0.282, 0.82, 0.012), cab, (R0 + U1) / 2, 0.47, -0.414, scene);
    [0.09, 0.36, 0.62].forEach((y) => mk(new T.BoxGeometry(0.264, 0.018, 0.58), oakM, (R0 + U1) / 2, y, -0.12, scene));
    mk(new T.BoxGeometry(R1 - R0 + 0.045, 0.04, 0.66 - NOSE.D), stoneM, (R0 + R1) / 2 - 0.0075, 0.9, -0.1 - NOSE.D / 2, scene);
    nosing(R0 - 0.03, R1 + 0.015, 0.23);
    // drawer stack: three drawers with bar handles
    [0.215, 0.47, 0.725].forEach((y) => {
      shaker(0.585, 0.24, -2.02, y, 0.19, scene);
      mk(new T.CylinderGeometry(0.006, 0.006, 0.16, 16).rotateZ(Math.PI / 2), brass, -2.02, y + 0.085, 0.218, scene);
      [-0.07, 0.07].forEach((dx) => mk(new T.CylinderGeometry(0.004, 0.004, 0.02, 10).rotateX(Math.PI / 2), brass, -2.02 + dx, y + 0.085, 0.207, scene));
    });
    // door next to the tall cabinet
    shaker(0.585, 0.76, -1.415, 0.47, 0.19, scene);
    mk(new T.CylinderGeometry(0.006, 0.006, 0.16, 16), brass, -1.175, 0.72, 0.218, scene);
    [0.66, 0.78].forEach((y) => mk(new T.CylinderGeometry(0.004, 0.004, 0.02, 10).rotateX(Math.PI / 2), brass, -1.175, y, 0.207, scene));
    staticDecals.push(contact(scene, 1.65, 0.8, (R0 + R1) / 2, 0.002, -0.12, 0.75, true), wallShadow(1.6, 0.22, (R0 + R1) / 2, 0.95, -0.417, 0.4));
  }
  {
    // slatted oak crate with potatoes and onions on the bottom shelf of the open end unit: dark and airy
    const cr = new T.Group(); cr.position.set(-2.47, 0.099, -0.14); scene.add(cr);
    const CW = 0.24, CD = 0.4, CH = 0.16;
    mk(new T.BoxGeometry(CW, 0.012, CD), oakM, 0, 0.016, 0, cr);
    [-1, 1].forEach((s) => {
      mk(new T.BoxGeometry(CW, CH, 0.014), oakM, 0, CH / 2 + 0.01, s * (CD / 2 - 0.007), cr);
      [0.04, 0.1].forEach((y) => mk(new T.BoxGeometry(0.012, 0.045, CD - 0.028), oakM, s * (CW / 2 - 0.006), y + 0.01, 0, cr));
    });
    const potM = std('#9a7148', 0.9, 0, { envMapIntensity: 0.2 }), onionM = phys({ color: '#b5732e', roughness: 0.45, sheen: 0.3, sheenColor: new T.Color('#f0c27a'), envMapIntensity: 0.4 });
    for (let i = 0; i < 8; i++) {
      const onion = i % 3 === 0, r = onion ? 0.034 : 0.028 + hr(i) * 0.01;
      const geo = displace(new T.SphereGeometry(r, 20, 14), (p) => {
        if (onion) { const t = p.y / r; p.y *= 1 + 0.25 * Math.max(0, t) ** 3; } // a pointed top
        else { p.x *= 1.3; p.z *= 0.9; p.multiplyScalar(1 + 0.06 * Math.sin(p.x * 140 + i) * Math.sin(p.z * 120)); }
      });
      const m = mk(geo, onion ? onionM : potM, (hr(i + 3) - 0.5) * (CW - 0.09), 0.05 + (i > 5 ? 0.04 : 0) + r * 0.6, (hr(i + 7) - 0.5) * (CD - 0.1), cr);
      m.rotation.set(hr(i + 11) * 3, hr(i + 13) * 6, 0);
    }
  }
  {
    // on the left worktop: a chopping board leaning on the splashback, a crock of wooden spoons, a kettle
    const cb = new T.Group(); cb.position.set(-2.25, 0.92, -0.375); cb.rotation.set(-0.14, 0.03, 0); scene.add(cb);
    mk(RB(0.38, 0.27, 0.02, 0.012), std('#ffffff', 1, 0, Object.assign({}, boardSet, { normalScale: new T.Vector2(0.6, 0.6), envMapIntensity: 0.3 })), 0, 0.135, 0, cb);
    const crock = new T.Group(); crock.position.set(-2.55, 0.92, -0.3); scene.add(crock);
    mk(lathe(smooth([[0, 0], [0.045, 0], [0.05, 0.02], [0.052, 0.13], [0.056, 0.15], [0.05, 0.152], [0.046, 0.14], [0, 0.14]], 20), 40), std('#e8e0cf', 0.3), 0, 0, 0, crock);
    [[0.012, 0.01, 0.12, 0.3], [-0.015, 0.006, -0.15, 0.27], [0.004, -0.016, 0.05, 0.31]].forEach(([x, z, tilt, len]) => {
      const sp = mk(new T.CylinderGeometry(0.006, 0.007, len, 10), oakM, x, 0.03 + len / 2, z, crock); sp.rotation.z = tilt;
    });
    const kt = new T.Group(); kt.position.set(-1.95, 0.92, -0.22); kt.rotation.y = 0.5; scene.add(kt);
    const ktSteel = std('#b8b9b6', 1, 1, { roughnessMap: brushed, envMapIntensity: 0.85 }), ktBlack = std('#161716', 0.45, 0.1);
    mk(new T.CylinderGeometry(0.085, 0.09, 0.018, 40), ktBlack, 0, 0.009, 0, kt); // base
    mk(lathe(smooth([[0, 0.018], [0.08, 0.018], [0.086, 0.05], [0.08, 0.15], [0.06, 0.2], [0.04, 0.212], [0, 0.212]], 24), 48), ktSteel, 0, 0, 0, kt);
    mk(new T.TorusGeometry(0.06, 0.009, 10, 24, Math.PI * 0.9).rotateZ(0.2), ktBlack, -0.075, 0.13, 0, kt); // handle
    mk(new T.CylinderGeometry(0.012, 0.02, 0.07, 16).rotateZ(-1.0), ktSteel, 0.1, 0.13, 0, kt); // spout
  }

  // ------------------------------------------------------------------ fridge
  const W = 0.76, H = 1.84, D = 0.72, t = 0.04;
  const fridge = new T.Group(); scene.add(fridge);
  let slip = null; // the receipt on the door that the talk opens on (below)
  mk(RB(t, H, D, 0.02), enamel, -W / 2 + t / 2, H / 2, 0, fridge);
  mk(RB(t, H, D, 0.02), enamel, W / 2 - t / 2, H / 2, 0, fridge);
  mk(RB(W, t, D, 0.02), enamel, 0, H - t / 2, 0, fridge);
  mk(RB(W, 0.1, D, 0.02), enamel, 0, 0.05, 0, fridge);
  mk(RB(W, H, t, 0.02), enamel, 0, H / 2, -D / 2 + t / 2, fridge);
  dust(fridge, W - 0.03, D - 0.03, 0, H + 0.0008, 0);
  const grilleM = std('#0d100f', 0.6, 0.3);
  for (let i = 0; i < 7; i++) mk(new T.BoxGeometry(W - 0.12, 0.005, 0.012), grilleM, 0, 0.02 + i * 0.009, D / 2 + 0.004, fridge, false);
  mk(new T.BoxGeometry(W - 0.1, 0.07, 0.004), std('#030404', 0.9), 0, 0.045, D / 2 - 0.004, fridge, false);
  [[H - 0.012], [0.105]].forEach(([y]) => mk(RB(0.045, 0.022, 0.05, 0.006), chrome, -W / 2 + 0.03, y, D / 2 + 0.01, fridge));
  // the back wall is the cooling plate: a patchy film of frost, and the drain channel with its opening above the crisper
  const backLiner = liner.clone();
  {
    const c = mkCanvas(256, 256), g = c.getContext('2d'); g.drawImage(linerTex.col, 0, 0);
    const im = g.getImageData(0, 0, 256, 256), d = im.data;
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const u = x / 256, v = 1 - y / 256, k = (y * 256 + x) * 4;
      const f = sstep(0.5, 0.75, fbm(u, v, 6, 4, 4)) * (1 - sstep(0.15, 0.45, Math.abs(u - 0.5))) * sstep(0.2, 0.4, v) * (1 - sstep(0.7, 0.9, v));
      // frost reads on white plastic as a faintly blue-grey, crystalline film with bright flecks
      const cr = vn(u * 140, v * 140, 140, 140), a = f * 0.55, fl = cr > 0.8 ? 1 : 0;
      d[k] = d[k] * (1 - a) + (200 + fl * 55) * a; d[k + 1] = d[k + 1] * (1 - a) + (212 + fl * 43) * a; d[k + 2] = d[k + 2] * (1 - a) + (228 + fl * 27) * a;
    }
    g.putImageData(im, 0, 0);
    g.fillStyle = 'rgba(120,118,110,0.85)'; g.fillRect(256 * 0.18, 256 * 0.865, 256 * 0.64, 3); // drain channel
    g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(256 * 0.18, 256 * 0.865 + 3, 256 * 0.64, 1);
    g.fillStyle = '#3c3b37'; g.beginPath(); g.ellipse(128, 256 * 0.87, 7, 4, 0, 0, 7); g.fill(); // its opening
    backLiner.map = tx(c, { srgb: true });
  }
  const cavMats = [liner, liner, liner, liner, new T.MeshBasicMaterial({ visible: false }), backLiner];
  const cav = mk(new T.BoxGeometry(W - 2 * t - 0.006, H - 0.1 - t - 0.006, D - t - 0.004), cavMats, 0, (0.1 + H - t) / 2, t / 2 + 0.002, fridge, false);
  cav.material.forEach((m) => (m.side = T.BackSide));
  const lightBar = mk(new T.BoxGeometry(0.34, 0.016, 0.05), new T.MeshBasicMaterial({ color: new T.Color(1, 1, 1) }), 0, H - t - 0.012, 0.22, fridge, false);
  const SHELVES = [0.42, 0.86, 1.28];
  const shelfGlass = glassMat({ color: '#eef8f2', thickness: 0.008, attenuationColor: new T.Color('#9fd4b4'), attenuationDistance: 0.4 });
  const trimM = phys({ color: '#f5f3ec', roughness: 0.3, clearcoat: 0.4, normalMap: peelN, normalScale: new T.Vector2(0.05, 0.05) });
  SHELVES.forEach((y) => { const g = mk(new T.BoxGeometry(W - 2 * t - 0.01, 0.008, 0.5), shelfGlass, 0, y, -0.07, fridge, false); g.receiveShadow = true; mk(RB(W - 2 * t - 0.008, 0.024, 0.016, 0.005), trimM, 0, y, 0.18, fridge); });
  // moulded liner: shelf runners on both side walls (also at the empty heights) and the fan cover at the back,
  // so the white walls catch small shadows instead of reading as one flat glowing surface
  {
    const mould = liner.clone(); mould.side = T.FrontSide; mould.emissiveIntensity = 0;
    [...SHELVES.map((y) => y - 0.012), 0.64, 1.07, 1.5].forEach((y) => [-1, 1].forEach((sx) => mk(RB(0.012, 0.012, 0.52, 0.004), mould, sx * (W / 2 - t - 0.009), y, -0.07, fridge, false)));
    mk(RB(0.22, 0.11, 0.016, 0.006), mould, 0, 1.6, -0.31, fridge, false);
    for (let k = 0; k < 6; k++) mk(new T.BoxGeometry(0.16, 0.006, 0.004), std('#3a3c3b', 0.7), 0, 1.57 + k * 0.012, -0.301, fridge, false);
  }
  // a lived-in fridge: a sticky ring where a jar stood, dried drips, a few crumbs
  {
    const marks = draw(512, 512, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const ring = (x, y, r, col) => { g.strokeStyle = col; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r, 0.3, Math.PI * 2 - 0.4); g.stroke(); g.lineWidth = 1.2; g.beginPath(); g.arc(x + 2, y + 1, r - 3, 0, Math.PI * 1.4); g.stroke(); };
      ring(w * 0.28, h * 0.62, 34, 'rgba(150,60,40,0.35)'); ring(w * 0.74, h * 0.3, 30, 'rgba(170,140,70,0.28)');
      for (let k = 0; k < 9; k++) { g.fillStyle = `rgba(${150 + rand() * 60},${110 + rand() * 50},${70 + rand() * 30},${0.12 + rand() * 0.18})`; g.beginPath(); g.ellipse(rand() * w, rand() * h, 3 + rand() * 9, 2 + rand() * 6, rand() * 3, 0, 7); g.fill(); }
      for (let k = 0; k < 5; k++) { const x = rand() * w, y = rand() * h; const gr = g.createRadialGradient(x, y, 0, x, y, 40); gr.addColorStop(0, 'rgba(255,255,255,0.06)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x - 40, y - 40, 80, 80); }
    }, { srgb: true });
    [SHELVES[0], SHELVES[1]].forEach((y, si) => {
      const m = mk(new T.PlaneGeometry(W - 2 * t - 0.02, 0.48), phys({ map: marks, transparent: true, depthWrite: false, roughness: 0.4, clearcoat: 0.3 }), 0, y + 0.0042, -0.07, fridge, false);
      m.rotation.x = -Math.PI / 2; m.rotation.z = si * Math.PI;
    });
    const crumbGeo = new T.DodecahedronGeometry(0.0016, 0), crumbs = new T.InstancedMesh(crumbGeo, std('#c8a46a', 0.85), 16), cm = new T.Matrix4(), cq = new T.Quaternion(), ce = new T.Euler();
    for (let k = 0; k < 16; k++) {
      const y = SHELVES[k % 2] + 0.0055, sc = 0.6 + rand() * 1.4;
      ce.set(rand() * 3, rand() * 3, rand() * 3); cq.setFromEuler(ce);
      cm.compose(new V3((rand() - 0.5) * 0.55, y, 0.02 + rand() * 0.14), cq, new V3(sc, sc * 0.7, sc)); crumbs.setMatrixAt(k, cm);
    }
    fridge.add(crumbs);
  }
  // the crisper is a drawer: front, handle trim, frosted sides and floor slide out together (when the carrots go in)
  const drawer = new T.Group(); fridge.add(drawer);
  mk(RB(0.64, 0.27, 0.012, 0.004), glassMat({ color: '#e5f0ea', roughness: 0.55, roughnessMap: null, thickness: 0.01 }), 0, 0.26, 0.17, drawer, false);
  mk(RB(0.2, 0.018, 0.02, 0.006), trimM, 0, 0.385, 0.18, drawer);
  {
    const frost = phys({ color: '#e5f0ea', roughness: 0.5, transparent: true, opacity: 0.35, depthWrite: false });
    [-0.316, 0.316].forEach((x) => mk(RB(0.006, 0.2, 0.44, 0.002), frost, x, 0.21, -0.06, drawer, false));
    mk(RB(0.64, 0.004, 0.44, 0.0015), frost, 0, 0.103, -0.06, drawer, false);
  }

  // door
  const pivot = new T.Group(); pivot.position.set(-W / 2, 0, D / 2); fridge.add(pivot);
  const doorEnamel = enamel.clone(); Object.assign(doorEnamel, { roughnessMap: doorR, clearcoatRoughnessMap: doorR, map: doorWear });
  mk(RB(W, H - 0.012, 0.07, 0.03, 6), doorEnamel, W / 2, H / 2, 0.035, pivot);
  mk(RB(W - 0.09, H - 0.15, 0.03, 0.012), std('#e6e1d6', 0.55, 0, Object.assign({}, paintSet, { normalScale: new T.Vector2(0.1, 0.1) })), W / 2, H / 2, -0.013, pivot);
  const gasketM = std('#26292a', 0.75, 0, { normalMap: peelN, normalScale: new T.Vector2(0.3, 0.3) });
  [[W / 2, 0.035, W - 0.05, 0.02], [W / 2, H - 0.05, W - 0.05, 0.02]].forEach(([x, y, w, h]) => mk(RB(w, h, 0.02, 0.008), gasketM, x, y, -0.006, pivot));
  [[0.025], [W - 0.025]].forEach(([x]) => mk(RB(0.02, H - 0.06, 0.02, 0.008), gasketM, x, H / 2, -0.006, pivot));
  // retro handle: a thick chrome bar with rounded ends on two flanged posts
  mk(new T.CapsuleGeometry(0.0155, 0.58, 12, 32), chromeGrip, W - 0.055, 1.25, 0.124, pivot);
  [0.98, 1.52].forEach((y) => {
    mk(lathe(smooth([[0, 0], [0.021, 0], [0.022, 0.003], [0.016, 0.008], [0.0105, 0.014], [0.0095, 0.054], [0, 0.054]], 20), 40), chrome, W - 0.055, y, 0.07, pivot).rotation.x = Math.PI / 2;
  });
  // embossed chrome emblem
  (() => {
    const w = 512, h = 128, c = mkCanvas(w, h), g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = `800 92px ${FONT}`; g.textBaseline = 'middle'; g.fillText('Frugio', 14, h / 2 + 4);
    const d = g.getImageData(0, 0, w, h).data, A = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) A[i] = d[i * 4] / 255;
    const B = new Float32Array(w * h);
    for (let pass = 0; pass < 2; pass++) { const src = pass ? B.slice() : A; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let k = -3; k <= 3; k++) { const xx = pass ? x : clamp(x + k, 0, w - 1), yy = pass ? clamp(y + k, 0, h - 1) : y; s += src[yy * w + xx]; n++; } B[y * w + x] = s / n; } }
    const nrm = tx(normalCanvas(B, w, h, 14)); nrm.wrapS = nrm.wrapT = T.ClampToEdgeWrapping;
    const alpha = tx(c); alpha.wrapS = alpha.wrapT = T.ClampToEdgeWrapping;
    mk(new T.PlaneGeometry(0.2, 0.05), std('#f4efe4', 0.16, 1, { alphaMap: alpha, transparent: true, normalMap: nrm, normalScale: new T.Vector2(1.2, 1.2), envMapIntensity: 1 }), 0.15, H - 0.17, 0.0712, pivot, false);
  })();
  // ---- life on the door: mascot magnets, polaroids, a shopping list (door-local, front face at z = 0.07)
  (() => {
    const HAND = 'Caveat, cursive';
    const loadImg = (src) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
    const ZF = 0.0702;
    const decal = (parent, w, h, op) => { const m = new T.Mesh(new T.PlaneGeometry(w / 0.7, h / 0.7), shadowMat(rectA, op)); m.position.set(0.0025, -0.004, 0); parent.add(m); return m; };
    const curled = (w, h, k) => displace(new T.PlaneGeometry(w, h, 6, 8), (p) => { const t = (h / 2 - p.y) / h, xn = p.x / (w / 2); p.z = k * t * t + 0.0015 * xn * xn * t; });
    const item = (x, y, rot) => { const g = new T.Group(); g.position.set(x, y, ZF); g.rotation.z = rot; pivot.add(g); return g; };
    // mascot magnet: stacked cut-out layers give it resin thickness, a normal map from the blurred silhouette domes it
    const magnet = (parent, src, x, y, rot, sz = 0.05, crop = 0.88) => {
      const g = new T.Group(); g.position.set(x, y, 0.0005); g.rotation.z = rot; parent.add(g);
      const cw = 256, ch = 300, c = mkCanvas(cw, ch), tex = tx(c, { srgb: true }); tex.wrapS = tex.wrapT = T.ClampToEdgeWrapping;
      const geo = new T.PlaneGeometry(sz * (cw / ch), sz);
      const front = phys({ color: '#ffffff', map: tex, alphaTest: 0.5, alphaToCoverage: true, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.6 });
      const side = std('#8a8f86', 0.5, 0, { map: tex, alphaTest: 0.5, alphaToCoverage: true });
      for (let i = 0; i < 6; i++) mk(geo, side, 0, 0, i * 0.0008, g, i === 0);
      const f = mk(geo, front, 0, 0, 0.005, g, false);
      const sh = new T.Mesh(new T.PlaneGeometry(sz * 1.2, sz * 1.25), shadowMat(blobA, 0.5)); sh.position.set(0.002, -0.003, -0.0003); g.add(sh);
      loadImg(src).then((im) => {
        if (!im) return;
        const cx = c.getContext('2d'); cx.clearRect(0, 0, cw, ch);
        cx.drawImage(im, 0, 0, im.width, im.height * crop, 6, 6, cw - 12, ch - 12);
        tex.needsUpdate = true;
        const d = cx.getImageData(0, 0, cw, ch).data, A = new Float32Array(cw * ch);
        for (let i = 0; i < cw * ch; i++) A[i] = d[i * 4 + 3] / 255;
        const Bv = new Float32Array(cw * ch);
        for (let pass = 0; pass < 3; pass++) { const src2 = pass === 0 ? A : Bv.slice(); for (let yy = 0; yy < ch; yy++) for (let xx = 0; xx < cw; xx++) { let s = 0, n = 0; for (let k = -6; k <= 6; k++) { const X = pass % 2 ? xx : clamp(xx + k, 0, cw - 1), Y = pass % 2 ? clamp(yy + k, 0, ch - 1) : yy; s += src2[Y * cw + X]; n++; } Bv[yy * cw + xx] = s / n; } }
        const nt = tx(normalCanvas(Bv, cw, ch, 10)); nt.wrapS = nt.wrapT = T.ClampToEdgeWrapping;
        front.normalMap = nt; front.normalScale = new T.Vector2(0.8, 0.8); front.clearcoatNormalMap = nt; front.needsUpdate = true; void f;
      });
      return g;
    };
    const roundMagnet = (parent, x, y, color, z0 = 0) => { const m = mk(new T.CylinderGeometry(0.012, 0.0125, 0.007, 32), phys({ color, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.05 }), x, y, z0 + 0.003, parent); m.rotation.x = Math.PI / 2; const sh = new T.Mesh(new T.PlaneGeometry(0.03, 0.03), shadowMat(blobA, 0.45)); sh.position.set(x + 0.0015, y - 0.002, z0 - 0.0002); parent.add(sh); };
    // polaroid: paper border, glossy photo, handwritten caption, slight curl away from the door at the bottom
    const PW2 = 0.088, PH2 = 0.107;
    const polaroid = (x, y, rot, photo, caption, capRot) => {
      const g = item(x, y, rot);
      const cw = 440, ch = 535, c = mkCanvas(cw, ch), rc = mkCanvas(cw, ch);
      const tex = tx(c, { srgb: true }), rtex = tx(rc); [tex, rtex].forEach((t3) => { t3.wrapS = t3.wrapT = T.ClampToEdgeWrapping; });
      const paint = (im) => {
        const cx = c.getContext('2d');
        cx.fillStyle = '#f4f1ea'; cx.fillRect(0, 0, cw, ch);
        for (let i = 0; i < 900; i++) { cx.fillStyle = `rgba(0,0,0,${rand() * 0.035})`; cx.fillRect(rand() * cw, rand() * ch, 1.5, 1.5); }
        const px = 26, py = 26, ps = cw - 52;
        cx.save(); cx.beginPath(); cx.rect(px, py, ps, ps); cx.clip();
        if (typeof photo === 'function') photo(cx, px, py, ps);
        else if (im) { const s = Math.max(ps / im.width, ps / im.height); cx.drawImage(im, px + (ps - im.width * s) / 2, py + (ps - im.height * s) / 2, im.width * s, im.height * s); }
        cx.globalCompositeOperation = 'multiply'; cx.fillStyle = 'rgba(255,226,190,0.35)'; cx.fillRect(px, py, ps, ps);
        cx.globalCompositeOperation = 'source-over';
        const vg = cx.createRadialGradient(px + ps / 2, py + ps / 2, ps * 0.25, px + ps / 2, py + ps / 2, ps * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(20,10,0,0.45)'); cx.fillStyle = vg; cx.fillRect(px, py, ps, ps);
        cx.restore();
        cx.save(); cx.translate(cw / 2, py + ps + 62); cx.rotate(capRot); cx.fillStyle = '#23324a'; cx.font = `700 50px ${HAND}`; cx.textAlign = 'center'; cx.fillText(caption, 0, 0); cx.restore();
        const r2 = rc.getContext('2d'); r2.fillStyle = 'rgb(170,170,170)'; r2.fillRect(0, 0, cw, ch); r2.fillStyle = 'rgb(55,55,55)'; r2.fillRect(px, py, ps, ps);
        smudges(r2, cw, ch, 3, 0.25);
        tex.needsUpdate = true; rtex.needsUpdate = true;
      };
      paint(null);
      if (typeof photo === 'string') loadImg(photo).then(paint);
      mk(curled(PW2, PH2, 0.005), phys({ color: '#ffffff', map: tex, roughness: 1, roughnessMap: rtex, clearcoat: 0.4, clearcoatRoughness: 0.3, side: T.DoubleSide, normalMap: paperN, normalScale: new T.Vector2(0.15, 0.15) }), 0, 0, 0.0012, g);
      decal(g, PW2, PH2, 0.42);
      return g;
    };
    const alps = (cx, x, y, s) => {
      const sky = cx.createLinearGradient(0, y, 0, y + s * 0.6); sky.addColorStop(0, '#6f9fd0'); sky.addColorStop(1, '#f3d3a8'); cx.fillStyle = sky; cx.fillRect(x, y, s, s);
      const ridge = (base, amp, col, snow, seed) => { cx.fillStyle = col; cx.beginPath(); cx.moveTo(x, y + s); for (let i = 0; i <= 40; i++) { const u = i / 40; cx.lineTo(x + u * s, y + base - amp * Math.abs(Math.sin(u * 5.3 + seed)) * (0.6 + 0.4 * Math.sin(u * 13 + seed))); } cx.lineTo(x + s, y + s); cx.fill(); if (snow) { cx.save(); cx.clip(); cx.fillStyle = 'rgba(255,255,255,.85)'; cx.fillRect(x, y, s, base - amp * 0.62); cx.restore(); } };
      ridge(s * 0.5, s * 0.3, '#5b6f86', true, 1.3); ridge(s * 0.6, s * 0.16, '#3d5a4c', false, 4.1);
      const lake = cx.createLinearGradient(0, y + s * 0.62, 0, y + s); lake.addColorStop(0, '#5f8fb5'); lake.addColorStop(1, '#2c5470'); cx.fillStyle = lake; cx.fillRect(x, y + s * 0.62, s, s * 0.38);
      cx.strokeStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 18; i++) { const yy = y + s * (0.66 + rand() * 0.3), xx = x + rand() * s; cx.beginPath(); cx.moveTo(xx, yy); cx.lineTo(xx + 20 + rand() * 40, yy); cx.stroke(); }
      cx.fillStyle = '#2b2620'; cx.fillRect(x + s * 0.7, y + s * 0.6, s * 0.012, s * 0.05); cx.beginPath(); cx.arc(x + s * 0.706, y + s * 0.592, s * 0.012, 0, 7); cx.fill();
    };
    const p1 = polaroid(0.17, 1.4, 0.07, 'img/recipe-chicken-spinach.jpg', 'Gerettet!', -0.05);
    const p2 = polaroid(0.365, 1.455, -0.06, alps, 'Rigi, Juli', 0.03);
    const p3 = polaroid(0.55, 1.37, 0.1, 'img/recipe-lentil-soup.jpg', 'Linsensuppe', 0.02);
    // shopping list
    const note = item(0.25, 1.1, -0.05);
    const nc = mkCanvas(400, 560), nt = tx(nc, { srgb: true }); nt.wrapS = nt.wrapT = T.ClampToEdgeWrapping;
    (() => { const cx = nc.getContext('2d'); cx.fillStyle = '#fbf5d8'; cx.fillRect(0, 0, 400, 560); cx.strokeStyle = 'rgba(70,110,170,.35)'; cx.lineWidth = 2; for (let yy = 120; yy < 560; yy += 56) { cx.beginPath(); cx.moveTo(20, yy); cx.lineTo(380, yy); cx.stroke(); } cx.strokeStyle = 'rgba(200,60,60,.4)'; cx.beginPath(); cx.moveTo(60, 0); cx.lineTo(60, 560); cx.stroke();
      cx.fillStyle = '#1d3a78'; cx.font = `700 54px ${HAND}`; cx.fillText('Einkaufsliste', 74, 84);
      const items = [['Milch', 1], ['Rüebli', 1], ['Brot', 0], ['Basilikum', 0], ['Joghurt? (hat noch!)', 0]];
      cx.font = `500 46px ${HAND}`; items.forEach(([t3, done], i) => { const yy = 164 + i * 56; cx.fillText(t3, 80, yy); if (done) { const wd = cx.measureText(t3).width; cx.strokeStyle = '#1d3a78'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(74, yy - 14); cx.lineTo(86 + wd, yy - 18); cx.stroke(); } });
      nt.needsUpdate = true; })();
    mk(curled(0.075, 0.105, 0.006), phys({ color: '#ffffff', map: nt, roughness: 0.75, side: T.DoubleSide, normalMap: paperN, normalScale: new T.Vector2(0.3, 0.3) }), 0, 0, 0.0012, note);
    decal(note, 0.075, 0.105, 0.38);
    // the receipt the talk opens on: its head is the title slide, printed (app.js pptSlide in thermal mode). The
    // camera starts on it, filling the view, while the page shows the same slide in colour; pulling back, the colour
    // drains into the print and the fridge appears around it
    {
      const RW = 0.09, RL = 0.27, SW = RW, SH = (RW * 9) / 16, TOP = 0.028;
      const g = item(0.46, 1.225 - RL / 2, 0.012);
      const pxW = 1024, pxH = Math.round((pxW * RL) / RW), cv = mkCanvas(pxW, pxH), rt = tx(cv, { srgb: true });
      rt.wrapS = rt.wrapT = T.ClampToEdgeWrapping; rt.anisotropy = 8;
      const hh = Math.round((pxW * 9) / 16), top = Math.round((pxW * TOP) / RW), MONO = "ui-monospace, Menlo, Consolas, 'DejaVu Sans Mono', monospace";
      const paint = (logo) => {
        const c = cv.getContext('2d');
        c.fillStyle = '#f5f3ee'; c.fillRect(0, 0, pxW, pxH);
        if (ctx.pptSlide) { c.save(); c.translate(0, top); ctx.pptSlide(c, pxW, hh, logo, true); c.restore(); }
        c.fillStyle = '#1c1c1c'; c.font = `500 30px ${MONO}`;
        let y = top + hh + 70;
        const line = (a, b) => { c.textAlign = 'left'; c.fillText(a, 78, y); if (b) { c.textAlign = 'right'; c.fillText(b, pxW - 78, y); } y += 46; };
        const dash = () => { c.fillText('-'.repeat(40), 78, y - 14); y += 30; };
        line('Vollmilch UHT 1 l', '1.65'); line('Rüebli 1 kg', '2.20'); line('Spaghetti 500 g', '1.40'); line('Äpfel 1 kg', '3.20');
        line('Rindshackfleisch 500 g', '8.50'); line('Rahmjoghurt Nature', '0.75');
        dash(); c.font = `700 34px ${MONO}`; line('TOTAL CHF', '17.70'); c.font = `500 30px ${MONO}`; y += 20;
        c.textAlign = 'center'; c.fillText('Danke und bis bald', pxW / 2, y); y += 46; c.fillText('09.12.26  18:04', pxW / 2, y);
        // thermal print: faded patches and a lighter band where the paper was folded
        const fade = (x, y, r, k) => { const gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(245,243,238,${k})`); gr.addColorStop(1, 'rgba(245,243,238,0)'); c.fillStyle = gr; c.fillRect(x - r, y - r, 2 * r, 2 * r); };
        let rs = 907; const r = () => (rs = (rs * 16807) % 2147483647) / 2147483647; // its own sequence: the same fading on every redraw
        for (let i = 0; i < 7; i++) fade(r() * pxW, top + hh * 0.3 + r() * (pxH - hh), 120 + r() * 220, 0.18 + r() * 0.2);
        const fold = c.createLinearGradient(0, pxH * 0.6, 0, pxH * 0.64); fold.addColorStop(0, 'rgba(245,243,238,0)'); fold.addColorStop(0.5, 'rgba(245,243,238,.45)'); fold.addColorStop(1, 'rgba(245,243,238,0)'); c.fillStyle = fold; c.fillRect(0, pxH * 0.6, pxW, pxH * 0.04);
        rt.needsUpdate = true;
      };
      paint(null);
      { const im = new Image(); im.onload = () => paint(im); im.src = 'img/mascot.svg'; }
      // the paper curls only below the printed slide: the slide itself lies flat (a row of the grid at its lower
      // edge), so the page's flat slide can sit exactly on it at every moment of the hand-over
      const t1 = 5 / 16; // grid row just below the slide (it ends at (TOP + SH) / RL = 0.29)
      const paperGeo = displace(new T.PlaneGeometry(RW, RL, 6, 16), (p) => { const t = (RL / 2 - p.y) / RL, u = Math.max(0, (t - t1) / (1 - t1)), xn = p.x / (RW / 2); p.z = 0.008 * u * u + 0.0015 * xn * xn * u; });
      // 1.2 mm off its item (1.4 mm off the door): at 0.4 mm the soft shadow under it, pulled forward by its polygon
      // offset, and the door showed through the paper in the wide shots, a few steps of depth precision away
      const paper = mk(paperGeo, phys({ color: '#ffffff', map: rt, roughness: 0.7, side: T.DoubleSide, normalMap: paperN, normalScale: new T.Vector2(0.12, 0.12), emissive: '#ffffff', emissiveMap: rt, emissiveIntensity: 0 }), 0, 0, 0.0012, g);
      decal(g, RW, RL, 0.4);
      roundMagnet(g, 0.0, RL / 2 - 0.012, '#2e6b46');
      const c3 = new V3(), n3 = new V3(), u3 = new V3(), q3 = new T.Quaternion(), loc = new V3(0, RL / 2 - (top / pxW) * RW - SH / 2, 0), /* where the print really starts (whole pixels) */ k3 = [new V3(), new V3(), new V3(), new V3()];
      // where the slide on the receipt is and which way it faces, in the world (the door may have moved)
      // glow: at the start the paper is lit up to the slide's brightness, so the page's slide hands over to it without a
      // jump; it settles into the room's light as the camera backs away
      slip = { SW, SH, glow: (k) => { paper.material.emissiveIntensity = 1.05 * k; }, pose: () => { paper.updateWorldMatrix(true, false); c3.copy(loc); paper.localToWorld(c3); paper.getWorldQuaternion(q3); n3.set(0, 0, 1).applyQuaternion(q3); u3.set(0, 1, 0).applyQuaternion(q3); return { c: c3, n: n3, u: u3 }; },
        // the slide's corners in the world (top left, top right, bottom right, bottom left)
        corners: () => { paper.updateWorldMatrix(true, false); k3.forEach((v, i) => { v.set((i === 1 || i === 2 ? 0.5 : -0.5) * SW, loc.y + (i < 2 ? 0.5 : -0.5) * SH, 0); paper.localToWorld(v); }); return k3; } };
    }
    // magnets holding things, plus a few loose ones
    magnet(p1, 'img/mascot.svg', 0.0, PH2 / 2 - 0.006, -0.12);
    roundMagnet(p2, 0.0, PH2 / 2 - 0.007, '#2e6b46');
    magnet(p3, 'img/mascot-listening.svg', 0.004, PH2 / 2 - 0.002, 0.18, 0.054, 0.92);
    magnet(note, 'img/mascot.svg', 0.0, 0.05, 0.1, 0.046);
    roundMagnet(pivot, 0.58, 0.82, '#eaa53f', ZF);
    const loose = item(0.2, 0.86, 0.25); magnet(loose, 'img/mascot.svg', 0, 0, 0, 0.058);
  })();

  const binM = glassMat({ color: '#eaf5ee', roughness: 0.6, thickness: 0.004 });
  const BINS = [0.3, 0.9, 1.44];
  BINS.forEach((y) => { mk(RB(W - 0.12, 0.008, 0.11, 0.003), trimM, W / 2, y, -0.085, pivot); mk(new T.BoxGeometry(W - 0.12, 0.085, 0.005), binM, W / 2, y + 0.04, -0.138, pivot, false); });

  // interior light: a soft area light, a shadow-casting spot for product shadows, a door fill and a floor spill
  const area = T.RectAreaLight ? new T.RectAreaLight('#fff1dc', 0, 0.5, 0.4) : null;
  if (area) { area.position.set(0, H - t - 0.03, 0.08); fridge.add(area); area.lookAt(0, 0, 0.12); }
  const inSpot = new T.SpotLight('#fff1dc', 0, 2.2, 1.05, 1, 2);
  inSpot.position.set(0, H - t - 0.05, 0.22); inSpot.target.position.set(0, 0.1, -0.12); inSpot.castShadow = true;
  inSpot.shadow.mapSize.set(1024, 1024); inSpot.shadow.bias = -0.0005; inSpot.shadow.normalBias = 0.004; inSpot.shadow.radius = 5; inSpot.shadow.blurSamples = 12; inSpot.shadow.camera.near = 0.05;
  // the normal offset keeps surfaces the spot grazes (the enamel edge of the open door by the hinge) free of the
  // diagonal bands of self-shadowing that a depth bias alone leaves there
  fridge.add(inSpot, inSpot.target);
  // the fridge's lights at full open (also what the bake uses). Kept modest: a real fridge lamp is weak, and the
  // camera looks straight into it; brighter washes the white liner out into a glowing haze
  const FRIDGE_I = { area: 4.4, spot: 0.72, fill: 0.18, door: 0.22, spill: 1.1 };
  const inFill = new T.PointLight('#fff0d6', 0, 1.6, 2); inFill.position.set(0, 0.6, 0.15); fridge.add(inFill);
  const doorFill = new T.PointLight('#ffeacc', 0, 1.6, 2); doorFill.position.set(W / 2, 1.0, -0.35); pivot.add(doorFill);
  const spill = new T.SpotLight('#ffe7c2', 0, 4.5, 0.95, 1, 1.4); spill.position.set(0, 1.25, 0.28); spill.target.position.set(0.05, 0, 1.9); fridge.add(spill, spill.target);

  // bounce light: soft area lights standing in for light reflected off big lit surfaces (complements the screen-space pass below)
  const bounceLights = [];
  // soft fill standing in for light reflected off a lit surface. A plain point light just behind that surface (it faces
  // away from it, so the surface itself stays unlit) instead of an area light: area lights are the costliest light
  // type to shade, and these fills are faint. Strength is matched so that receivers ~0.6 m away get the same light.
  const bounce = (color, intensity, wd, ht, pos, look, back = 0.3) => {
    // set back far enough that the fill spreads evenly (no hot spot on the nearest surface)
    const dir = new V3(...look).sub(new V3(...pos)).normalize(), full = intensity * wd * ht * (back > 0.1 ? 2.6 : 1.7);
    const l = new T.PointLight(color, full, 3.0, 2); l.position.set(...pos).addScaledVector(dir, -back); l.userData.full = full;
    scene.add(l); bounceLights.push(l); return l;
  };
  const greenB = bounce('#3f8a5c', 1.1, 0.66, 0.9, [W / 2 + 0.004, 1.15, 0.0], [5, 1.15, 0.0], 0.02); // stays inside the side wall: further back it would light the fridge interior // lamp-lit green fridge side -> counter and cabinets
  const lampB = bounce('#ffe2bf', 0.55, 1.1, 0.5, [lampX, 0.925, -0.1], [lampX, 3, -0.1]); // lamp pool on the counter -> wall, shade, plant
  const winB = bounce('#7d8fb5', 0.35, 0.9, 1.1, [winP.x, 0.01, winP.z], [winP.x, 3, winP.z]); // moonlit floor patch -> fridge door
  const floorBounce = bounce('#c8925e', 0.9, 0.9, 1.0, [0.05, 0.01, 1.0], [0.05, 3, 1.0]); floorBounce.intensity = 0; // fridge spill on the floor -> door, cabinets

  // ------------------------------------------------------------------ products
  const food = [];
  const MOULD_COLS = ['#dfe3d2', '#c9d3b8', '#9fb39a', '#eef0e6', '#7f9a86'].map((c) => new T.Color(c));
  const foodMat = (m) => { food.push({ m, base: m.color.clone() }); return m; };
  const label = (w, h, fn) => draw(w, h, fn, { srgb: true });
  const plastic = (o) => phys(Object.assign({ roughness: 0.32, clearcoat: 0.4, clearcoatRoughness: 0.2, normalMap: peelN, normalScale: new T.Vector2(0.06, 0.06) }, o));
  const filmMat = () => phys({ color: '#ffffff', metalness: 0, roughness: 1, roughnessMap: filmR, normalMap: filmN, normalScale: new T.Vector2(0.6, 0.6), transmission: 1, thickness: 0.001, ior: 1.4, envMapIntensity: 0.9 });
  const foil = (color) => std(color, 1, 0.85, { roughnessMap: crinkleR, normalMap: crinkleN, normalScale: new T.Vector2(0.5, 0.5), envMapIntensity: 0.8 });
  // spinach leaves: spoon-shaped blades with a long stalk, blistered (savoy) surface, glossy dark green
  let spinachTex = null;
  let padTex = null, padSet = null, yogLid = null;
  let eggBase = null, eggN = null, eggR = null;
  const LEAF_DBG = /[?&]leafdbg=1/.test(location.search); // debug: opaque black bags, every leaf in its own colour
  const spinachLeaves = (count, place, wilted = false, fit = null) => {
    if (!spinachTex) {
      const half = (v) => (v < 0.22 ? 0.035 + v * 0.1 : 0.5 * Math.pow(Math.sin(Math.PI * clamp((v - 0.2) / 0.8, 0, 1) ** 0.75), 0.55));
      const sf = surface(192, 288, (u, v) => {
        const d = Math.abs(u - 0.5), mid = 1 - sstep(0.004, 0.012 + 0.02 * (1 - v), d), cl = cells(u, v * 1.5, 12), n = fbm(u, v, 5, 8, 3);
        const vein = 1 - sstep(0, 0.012, Math.abs(((v - 0.25) * 6 + d * 7) % 1 - 0.5) * 0.15 + d * 0.02);
        const c = v < 0.22 ? [0.36, 0.55, 0.22] : mix3(mix3([0.07, 0.22, 0.05], [0.13, 0.33, 0.08], n), [0.34, 0.55, 0.24], Math.max(mid, vein * 0.25));
        return { c, h: (1 - cl.d) * 0.6 - mid * 0.4 + n * 0.2, r: 0.26 + 0.1 * n + mid * 0.1 };
      });
      const alpha = grayTex(192, 288, (u, v) => (Math.abs(u - 0.5) < half(v) ? 1 : 0));
      const set = pbr(sf, 5);
      [alpha, set.map, set.normalMap, set.roughnessMap].forEach((t2) => { t2.wrapS = t2.wrapT = T.ClampToEdgeWrapping; });
      const geos = [0.2, 0.5, 0.8].map((seed) => displace(new T.PlaneGeometry(0.03, 0.048, 6, 10).translate(0, 0.024, 0), (p) => { const x = p.x / 0.015, y = p.y / 0.048; p.z = -0.004 * x * x * y + 0.006 * Math.sin(y * 3 + seed * 5) * y + 0.0015 * (vn(x * 4 + seed * 9, y * 6, 64, 64) - 0.5); }));
      spinachTex = { set, alpha, geos };
    }
    const parts = []; let refits = 0;
    for (let i = 0; i < count; i++) {
      let gg;
      // fit (optional): checks the placed leaf against its container and returns true (fits), a distance to lower it
      // by (fits once lowered) or false (try another placement for this leaf only); the others stay where they are
      for (let tries = 0; tries < 40; tries++) {
        gg = spinachTex.geos[i % 3].clone();
        if (wilted) displace(gg, (p) => { p.z += (vn(p.x * 300 + i, p.y * 300, 256, 256) - 0.5) * 0.008; p.y *= 0.85; });
        gg.applyMatrix4(place(i));
        const f = fit ? fit(gg) : true;
        if (f === true) break;
        if (typeof f === 'number') { gg.translate(0, -f, 0); break; }
        refits++; gg = null;
      }
      if (!gg) continue; // no placement found: leave this leaf out
      if (LEAF_DBG) { const c = new T.Color().setHSL((i * 0.618) % 1, 0.9, 0.55), n = gg.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) c.toArray(a, k * 3); gg.setAttribute('color', new T.BufferAttribute(a, 3)); }
      parts.push(gg);
    }
    if (SNAP && fit) window.__leafRefits = [(window.__leafRefits || [0])[0] + refits, parts.length, count];
    const mat = phys(Object.assign({ color: wilted ? '#9fb08a' : '#ffffff', roughness: 1, alphaMap: spinachTex.alpha, alphaTest: 0.5, alphaToCoverage: true, side: T.DoubleSide, clearcoat: wilted ? 0.7 : 0.3, clearcoatRoughness: wilted ? 0.15 : 0.3, sheen: 0.2, sheenColor: new T.Color('#8fc070') }, spinachTex.set, { normalScale: new T.Vector2(0.6, 0.6) }));
    if (LEAF_DBG) { mat.vertexColors = true; mat.map = null; mat.color.set('#ffffff'); }
    return { geo: T.BufferGeometryUtils.mergeGeometries(parts), mat, alpha: spinachTex.alpha };
  };

  // ---- invented product labels for the jars (no real brands), drawn to look printed
  const SERIF = 'Georgia, "Times New Roman", serif', HAND = 'Caveat, cursive';
  const centerText = (c, txt, x, y, font, col) => { c.font = font; c.fillStyle = col; c.textAlign = 'center'; c.fillText(txt, x, y); c.textAlign = 'left'; };
  const gingham = (c, x, y, w, h, s, col) => {
    c.fillStyle = '#fbf7ef'; c.fillRect(x, y, w, h); c.fillStyle = col;
    c.globalAlpha = 0.45; for (let i = 0; i * s < w; i += 2) c.fillRect(x + i * s, y, s, h); for (let j = 0; j * s < h; j += 2) c.fillRect(x, y + j * s, w, s);
    c.globalAlpha = 1;
  };
  const strawberry = (c, x, y, s) => {
    c.fillStyle = '#c4182a'; c.beginPath(); c.moveTo(x, y + s); c.bezierCurveTo(x - s * 0.95, y + s * 0.1, x - s * 0.7, y - s * 0.6, x, y - s * 0.45); c.bezierCurveTo(x + s * 0.7, y - s * 0.6, x + s * 0.95, y + s * 0.1, x, y + s); c.fill();
    c.fillStyle = '#f6d36b'; for (let i = 0; i < 9; i++) { const a = i * 2.4, rr = (i % 3 + 1) * s * 0.18; c.fillRect(x + Math.cos(a) * rr * 0.9, y + s * 0.1 + Math.sin(a) * rr, s * 0.06, s * 0.09); }
    c.fillStyle = '#3f7a2c'; for (let i = -2; i <= 2; i++) { c.beginPath(); c.ellipse(x + i * s * 0.17, y - s * 0.5, s * 0.1, s * 0.26, i * 0.5, 0, Math.PI * 2); c.fill(); }
  };
  const leaf = (c, x, y, s, a, col) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(0, -s); c.quadraticCurveTo(s * 0.75, 0, 0, s); c.quadraticCurveTo(-s * 0.75, 0, 0, -s); c.fill(); c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = s * 0.06; c.beginPath(); c.moveTo(0, -s * 0.8); c.lineTo(0, s * 0.85); c.stroke(); c.restore(); };
  const JAR_LABELS = {
    Konfi: {
      hFrac: 0.5, y: 0.45,
      draw(c, w, h) {
        gingham(c, 0, 0, w, h, 14, '#c4182a');
        const cx = w / 2;
        c.fillStyle = '#fbf6ea'; c.beginPath(); c.ellipse(cx, h / 2, w * 0.2, h * 0.43, 0, 0, Math.PI * 2); c.fill();
        c.strokeStyle = '#a3131f'; c.lineWidth = 4; c.stroke(); c.lineWidth = 1.5; c.beginPath(); c.ellipse(cx, h / 2, w * 0.2 - 9, h * 0.43 - 9, 0, 0, Math.PI * 2); c.stroke();
        centerText(c, 'Erdbeer', cx, h * 0.47, `italic 700 ${h * 0.25}px ${SERIF}`, '#8c111c');
        centerText(c, 'KONFITÜRE EXTRA', cx, h * 0.64, `700 ${h * 0.085}px ${FONT}`, '#3d2a1e');
        centerText(c, 'aus Schweizer Früchten', cx, h * 0.76, `500 ${h * 0.07}px ${FONT}`, '#6b5442');
        strawberry(c, cx - w * 0.13, h * 0.3, h * 0.1); strawberry(c, cx + w * 0.135, h * 0.33, h * 0.085);
        centerText(c, '350 g', cx + w * 0.155, h * 0.82, `700 ${h * 0.07}px ${FONT}`, '#3d2a1e');
      },
      lid(c, w, h) { gingham(c, 0, 0, w, h, 16, '#c4182a'); },
    },
    Senf: {
      hFrac: 0.56, y: 0.44,
      draw(c, w, h) {
        c.fillStyle = '#1e4430'; c.fillRect(0, 0, w, h);
        c.fillStyle = '#e2b62e'; c.fillRect(0, h * 0.08, w, h * 0.035); c.fillRect(0, h * 0.885, w, h * 0.035);
        const cx = w / 2;
        // mustard seeds scattered behind the name
        for (let i = 0; i < 60; i++) { const x = cx + (rand() - 0.5) * w * 0.5, y = h * (0.18 + rand() * 0.64); c.fillStyle = rand() > 0.5 ? '#c99a24' : '#e8c457'; c.beginPath(); c.arc(x, y, 3 + rand() * 3, 0, Math.PI * 2); c.fill(); }
        c.fillStyle = 'rgba(30,68,48,.82)'; c.fillRect(cx - w * 0.17, h * 0.22, w * 0.34, h * 0.56);
        centerText(c, 'Senf', cx, h * 0.53, `800 ${h * 0.3}px ${SERIF}`, '#f0c63a');
        centerText(c, 'mild', cx, h * 0.72, `700 ${h * 0.17}px ${HAND}`, '#ffffff');
        centerText(c, 'SEIT 1931', cx, h * 0.27, `700 ${h * 0.06}px ${FONT}`, '#e2b62e');
        centerText(c, '200 g', cx + w * 0.22, h * 0.8, `700 ${h * 0.065}px ${FONT}`, '#e2b62e');
      },
    },
    Pesto: {
      hFrac: 0.5, y: 0.46,
      draw(c, w, h) {
        c.fillStyle = '#f7f3e8'; c.fillRect(0, 0, w, h);
        c.fillStyle = '#2f6b2a'; c.fillRect(0, 0, w, h * 0.16); c.fillRect(0, h * 0.84, w, h * 0.16);
        const cx = w / 2;
        leaf(c, cx - w * 0.15, h * 0.48, h * 0.2, -0.6, '#3d8a35'); leaf(c, cx - w * 0.12, h * 0.56, h * 0.15, 0.4, '#2f6b2a');
        centerText(c, 'Pesto', cx + w * 0.02, h * 0.52, `italic 700 ${h * 0.26}px ${SERIF}`, '#24521f');
        centerText(c, 'alla Genovese', cx + w * 0.02, h * 0.7, `700 ${h * 0.12}px ${HAND}`, '#7a5a1e');
        centerText(c, 'mit Basilikum und Pinienkernen', cx, h * 0.115, `600 ${h * 0.06}px ${FONT}`, '#f7f3e8');
        centerText(c, '190 g', cx + w * 0.17, h * 0.935, `700 ${h * 0.06}px ${FONT}`, '#f7f3e8');
      },
    },
    Sugo: {
      hFrac: 0.5, y: 0.45,
      draw(c, w, h) {
        c.fillStyle = '#b8261b'; c.fillRect(0, 0, w, h);
        const cx = w / 2;
        c.fillStyle = '#f6eedd'; c.fillRect(cx - w * 0.2, h * 0.12, w * 0.4, h * 0.76);
        c.strokeStyle = '#b8261b'; c.lineWidth = 3; c.strokeRect(cx - w * 0.2 + 8, h * 0.12 + 8, w * 0.4 - 16, h * 0.76 - 16);
        c.fillStyle = '#d7301f'; c.beginPath(); c.arc(cx, h * 0.33, h * 0.12, 0, Math.PI * 2); c.fill();
        c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.ellipse(cx - h * 0.04, h * 0.29, h * 0.035, h * 0.02, -0.6, 0, Math.PI * 2); c.fill();
        leaf(c, cx - h * 0.04, h * 0.21, h * 0.04, 1.1, '#3f7a2c'); leaf(c, cx + h * 0.04, h * 0.21, h * 0.04, -1.1, '#3f7a2c');
        centerText(c, 'Sugo', cx, h * 0.63, `800 ${h * 0.2}px ${SERIF}`, '#8f1c13');
        centerText(c, 'al pomodoro', cx, h * 0.78, `700 ${h * 0.1}px ${HAND}`, '#3d2a1e');
        centerText(c, '400 g', cx + w * 0.27, h * 0.9, `700 ${h * 0.065}px ${FONT}`, '#f6eedd');
      },
    },
  };
  const B = {
    yogurt(g) {
      // printed cup in a current, flat style: pale sky blue, a big lowercase wordmark over a soft sun, a weight pill
      // and a navy band with the origin. Shown twice around the cup.
      const NAVY = '#1b2f5e', SKY = '#9fbde6', SUN = '#f3cf72', CREAM = '#f7f3ea';
      // the shelves' front lips hide the lowest centimetre: nothing important sits in the bottom fifth
      const lab = label(1024, 256, (c, w, h) => {
        c.fillStyle = SKY; c.fillRect(0, 0, w, h);
        c.fillStyle = NAVY; c.fillRect(0, 0, w, h * 0.17); // band under the rim
        for (let i = 0; i < 3; i++) {
          const cx = i * w / 2; // centred on the cup's front (u = 0, wrapping round the seam) and its back
          // origin in the band, with a small Swiss cross
          c.textBaseline = 'middle'; c.textAlign = 'left';
          c.fillStyle = '#d52b1e'; c.fillRect(cx - 98, h * 0.085 - 9, 18, 18);
          c.fillStyle = '#ffffff'; c.fillRect(cx - 98 + 7, h * 0.085 - 6, 4, 12); c.fillRect(cx - 98 + 3, h * 0.085 - 2, 12, 4);
          c.fillStyle = CREAM; c.font = `700 15px ${FONT}`;
          if (c.letterSpacing !== undefined) c.letterSpacing = '2px';
          c.fillText('SCHWEIZER MILCH', cx - 72, h * 0.09);
          if (c.letterSpacing !== undefined) c.letterSpacing = '0px';
          c.textBaseline = 'alphabetic';
          // a soft sun behind the end of the wordmark
          c.fillStyle = SUN; c.beginPath(); c.arc(cx + 72, h * 0.37, 40, 0, 7); c.fill();
          c.fillStyle = NAVY; c.textAlign = 'center';
          c.font = `800 80px ${FONT}`; c.fillText('nature', cx, h * 0.58);
          c.font = `600 20px ${FONT}`; c.fillText('Rahmjoghurt mild · 180 g', cx, h * 0.71);
          c.globalAlpha = 0.6; c.font = `500 12px ${FONT}`; c.fillText('412 kJ · Fett 7.2 g · Eiweiss 3.6 g', cx, h * 0.79); c.globalAlpha = 1;
        }
      });
      // printed foil lid: navy with the wordmark, the best-before date and «Hier öffnen» at the tab
      if (!yogLid) yogLid = label(256, 256, (c, w, h) => {
        c.fillStyle = NAVY; c.fillRect(0, 0, w, h);
        c.fillStyle = SUN; c.beginPath(); c.arc(w * 0.62, h * 0.36, 22, 0, 7); c.fill();
        c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.font = `800 44px ${FONT}`; c.fillText('nature', w / 2, h * 0.5);
        c.globalAlpha = 0.8; c.font = `600 13px ${FONT}`; c.fillText('mindestens haltbar bis', w / 2, h * 0.63); c.globalAlpha = 1;
        c.font = `700 17px 'JetBrains Mono', monospace`; c.fillText('27.11.26', w / 2, h * 0.71);
        c.fillStyle = SUN; c.font = `700 13px ${FONT}`; c.fillText('Hier öffnen ›', w * 0.8, h * 0.53);
      });
      // the label spans the whole wall: v follows the height (the lathe's own v runs per profile point, which put
      // three quarters of the print on the base and the rim)
      const cup = lathe([[0, 0], [0.026, 0], [0.028, 0.003], [0.035, 0.068], [0.037, 0.071]], 48);
      { const P = cup.attributes.position, U = cup.attributes.uv; for (let i = 0; i < P.count; i++) U.setY(i, clamp((P.getY(i) - 0.003) / 0.065, 0, 1)); }
      mk(cup, plastic({ color: '#ffffff', map: lab, side: T.DoubleSide }), 0, 0, 0, g);
      mk(new T.TorusGeometry(0.037, 0.0018, 8, 48), plastic({ color: '#f4f1ea' }), 0, 0.0715, 0, g).rotation.x = Math.PI / 2;
      const lid = displace(new T.CircleGeometry(0.0385, 48, 0), (p) => { p.z = 0.0012 * (1 - (p.x * p.x + p.y * p.y) / 0.0015); });
      const lidM = std('#ffffff', 0.4, 0.6, { map: yogLid, roughnessMap: crinkleR, normalMap: crinkleN, normalScale: new T.Vector2(0.25, 0.25), envMapIntensity: 0.8 });
      mk(lid, lidM, 0, 0.0735, 0, g).rotation.x = -Math.PI / 2;
      mk(RB(0.014, 0.0008, 0.012, 0.0004), foil('#2a3f72'), 0.043, 0.0738, 0, g).rotation.z = 0.12; // pull tab, lifted a little
      return 0.08;
    },
    cheese(g) {
      const sh = new T.Shape(); sh.moveTo(0, 0); sh.lineTo(0.13, 0.02); sh.quadraticCurveTo(0.12, 0.06, 0.08, 0.085); sh.lineTo(0, 0);
      const m = mk(new T.ExtrudeGeometry(sh, { depth: 0.055, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 4 }), foodSSS(foodMat(std('#ffffff', 1, 0, Object.assign({}, cheeseSet, { normalScale: new T.Vector2(1, 1), envMapIntensity: ENV * 0.6 }))), '#f2d999', 0.3, 0.6), -0.05, 0.002, 0.04, g);
      m.rotation.x = -Math.PI / 2;
      return 0.06;
    },
    jar(g, fill, lidCol, txt, h = 0.075, r = 0.032) {
      mk(new T.CylinderGeometry(r - 0.003, r - 0.003, h - 0.014, 32), foodMat(std(fill, 0.65)), 0, (h - 0.014) / 2 + 0.003, 0, g);
      mk(new T.CylinderGeometry(r, r, h, 40, 1), glassMat({ thickness: 0.004, roughness: 1 }), 0, h / 2, 0, g, false);
      const design = JAR_LABELS[txt];
      let lidTop = null;
      if (design) {
        // a printed label wrapped around three quarters of the jar, its centre facing out (theta 0 = +z)
        const ARC = Math.PI * 1.5, lh = h * design.hFrac, cw = 1024, ch = Math.round(cw * lh / (r * ARC));
        const lab = label(cw, ch, (c, w2, h2) => design.draw(c, w2, h2));
        mk(new T.CylinderGeometry(r + 0.0005, r + 0.0005, lh, 48, 1, true, -ARC / 2, ARC), std('#fff', 0.45, 0, { map: lab, normalMap: paperN, normalScale: new T.Vector2(0.2, 0.2), side: T.DoubleSide }), 0, h * design.y, 0, g);
        if (design.lid) lidTop = label(256, 256, (c, w2, h2) => design.lid(c, w2, h2));
      }
      const lidM = std(lidCol, 0.3, 0.8, { roughnessMap: brushed });
      if (lidTop) {
        // cloth cover over the lid, gathered over the rim
        mk(new T.CylinderGeometry(r + 0.002, r + 0.002, 0.016, 40), lidM, 0, h + 0.008, 0, g);
        const cloth = displace(new T.CylinderGeometry(r + 0.004, r + 0.0075, 0.02, 48, 3), (p) => { const a = Math.atan2(p.z, p.x); const k = (p.y + 0.01) / 0.02; const f = 1 + (1 - k) * 0.06 * Math.sin(a * 14); p.x *= f; p.z *= f; if (k > 0.99) { p.y += 0.0015; } });
        mk(cloth, [std('#ffffff', 0.9, 0, { map: lidTop, normalMap: paperN, normalScale: new T.Vector2(0.5, 0.5) }), std('#ffffff', 0.9, 0, { map: lidTop }), lidM], 0, h + 0.008, 0, g);
        mk(new T.TorusGeometry(r + 0.0068, 0.0011, 6, 48).rotateX(Math.PI / 2), std('#c9a46a', 0.8), 0, h + 0.003, 0, g, false); // string tying the cloth
      } else mk(new T.CylinderGeometry(r + 0.002, r + 0.002, 0.016, 40), lidM, 0, h + 0.008, 0, g);
      return h + 0.02;
    },
    tray(g, kind) {
      // a deep-drawn (thermoformed) meat tray: rounded-rectangle tub with sloped walls and a sealing flange,
      // an absorbent pad, the meat lying inside, a lidding film sealed onto the flange and a scale-printed label
      const fish = kind === 'lachs';
      const A0 = fish ? 0.06 : 0.071, B0 = fish ? 0.037 : 0.043, RC = 0.011, DEP = 0.027;
      // profile across the tray wall: [offset from the bottom outline (or scale to the centre if k), height]
      const prof = [{ k: 0, y: 0.0012 }, { k: 0.85, y: 0.0012 }, { o: -0.002, y: 0.0012 }, { o: 0.0015, y: 0.0028 }, { o: 0.0105, y: DEP - 0.004 }, { o: 0.0125, y: DEP - 0.0005 },
        { o: 0.0145, y: DEP }, { o: 0.0215, y: DEP }, { o: 0.0228, y: DEP - 0.0012 }, { o: 0.0232, y: DEP - 0.0035 }];
      const PER = 96; // samples around the rounded rectangle
      const rim = (t, o, out) => {
        // point on the rounded rectangle (half sizes A0, B0, corner radius RC) grown by o, plus its outward normal
        const a = A0 - RC, b = B0 - RC, L = 4 * a + 4 * b + 2 * Math.PI * RC; let d = t * L;
        const seg = [[2 * b, (q) => [a, -b + q, 1, 0]], [Math.PI * RC / 2, (q) => { const ang = q / RC; return [a, b, Math.cos(ang), Math.sin(ang)]; }], [2 * a, (q) => [a - q, b, 0, 1]], [Math.PI * RC / 2, (q) => { const ang = Math.PI / 2 + q / RC; return [-a, b, Math.cos(ang), Math.sin(ang)]; }],
          [2 * b, (q) => [-a, b - q, -1, 0]], [Math.PI * RC / 2, (q) => { const ang = Math.PI + q / RC; return [-a, -b, Math.cos(ang), Math.sin(ang)]; }], [2 * a, (q) => [-a + q, -b, 0, -1]], [Math.PI * RC / 2, (q) => { const ang = 1.5 * Math.PI + q / RC; return [a, -b, Math.cos(ang), Math.sin(ang)]; }]];
        for (const [len, f] of seg) { if (d <= len + 1e-9) { const [cx, cz, nx, nz] = f(Math.min(d, len)); return out.set(cx + nx * (RC + o), 0, cz + nz * (RC + o)); } d -= len; }
        return out.set(a + RC + o, 0, -b);
      };
      const pos = [], uvs = [], idx = [], tmpP = new V3();
      for (let i = 0; i <= PER; i++) {
        const t = i / PER;
        prof.forEach((pp, j) => {
          if (pp.k !== undefined) { rim(t, 0, tmpP); tmpP.multiplyScalar(pp.k); } else rim(t, pp.o, tmpP);
          let y = pp.y;
          // stiffening ribs pressed into the floor of the tray
          if (pp.k !== undefined && pp.k > 0) y += 0.0006 * Math.sin(tmpP.x * 260);
          pos.push(tmpP.x, y, tmpP.z); uvs.push(t * 6, j / (prof.length - 1));
        });
      }
      const NP = prof.length;
      for (let i = 0; i < PER; i++) for (let j = 0; j < NP - 1; j++) { const a = i * NP + j, b = a + NP; idx.push(a, b, a + 1, b, b + 1, a + 1); }
      const trayGeo = new T.BufferGeometry();
      trayGeo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); trayGeo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); trayGeo.setIndex(idx); trayGeo.computeVertexNormals();
      const trayM = phys({ color: fish ? '#e9ece8' : '#121513', roughness: 0.22, clearcoat: 0.8, clearcoatRoughness: 0.12, side: T.DoubleSide, normalMap: peelN, normalScale: new T.Vector2(0.03, 0.03) });
      mk(trayGeo, trayM, 0, 0, 0, g);
      // absorbent pad: quilted white fleece under the meat, slightly soaked pink at the edges of the fillets
      if (!padTex) {
        padTex = surface(256, 256, (u, v) => {
          const q = Math.abs(((u * 10 + v * 10) % 1) - 0.5) < 0.04 || Math.abs(((u * 10 - v * 10 + 50) % 1) - 0.5) < 0.04 ? 1 : 0;
          const n = fbm(u, v, 24, 24, 3), soak = sstep(0.55, 0.8, fbm(u, v, 3, 3, 3));
          return { c: mix3([0.95 - n * 0.04, 0.94 - n * 0.04, 0.92 - n * 0.04], [0.93, 0.78, 0.76], soak * 0.55), h: n * 0.4 - q * 0.8, r: 0.85 };
        });
        padSet = pbr(padTex, 4);
      }
      mk(RB(A0 * 2 - 0.018, 0.003, B0 * 2 - 0.012, 0.0014), std('#ffffff', 1, 0, Object.assign({}, padSet, { normalScale: new T.Vector2(0.6, 0.6) })), 0, 0.0028, 0, g, false);
      if (fish) {
        const st = label(256, 128, (c, w2, h2) => { c.fillStyle = '#ee8648'; c.fillRect(0, 0, w2, h2); c.strokeStyle = 'rgba(255,238,222,.8)'; c.lineWidth = 5; for (let i = -10; i < 20; i++) { c.beginPath(); c.moveTo(i * 22, 0); c.quadraticCurveTo(i * 22 + 20, h2 / 2, i * 22 + 8, h2); c.stroke(); } });
        mk(RB(A0 * 2 - 0.04, 0.016, B0 * 2 - 0.03, 0.007), foodMat(phys({ color: '#ffffff', map: st, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.25, normalMap: meatSet.normalMap, normalScale: new T.Vector2(0.4, 0.4) })), 0, 0.0125, 0, g);
      } else if (kind === 'hack') {
        // minced beef: a flat, bumpy block pressed into the tray, its strands showing as fine lumps
        const mince = displace(RB(A0 * 2 - 0.036, 0.02, B0 * 2 - 0.028, 0.009, 4), (p) => {
          const n = vn(p.x * 900 + 11, p.z * 900 + 7, 256, 256) - 0.5, m = vn(p.x * 260 + 3, p.z * 260 + 5, 128, 128) - 0.5;
          if (p.y > 0) p.y += n * 0.0035 + m * 0.003; else p.y *= 0.6;
          p.x *= 1 + n * 0.03; p.z *= 1 + m * 0.03;
        });
        mk(mince, foodMat(phys(Object.assign({}, meatSet, { color: '#ff8f84', roughness: 1, clearcoat: 0.55, clearcoatRoughness: 0.4, sheen: 0.4, sheenRoughness: 0.5, sheenColor: new T.Color('#ffc2b8'), normalScale: new T.Vector2(1.2, 1.2) }))), 0, 0.0145, 0, g);
      } else {
        // two raw breast fillets: teardrop shaped, thick at the round end, thin and pointed at the other,
        // flat where they rest on the pad, the grain (texture v) running along their length
        const filletM = foodMat(phys(Object.assign({}, meatSet, { color: '#ffd9cf', roughness: 1, clearcoat: 0.75, clearcoatRoughness: 0.32, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new T.Color('#ffd2c4'), normalScale: new T.Vector2(0.55, 0.55) })));
        [[-1, 0.124, 0.047], [1, 0.118, 0.044]].forEach(([sd, len, wid]) => {
          const geo = displace(new T.SphereGeometry(1, 56, 32).rotateZ(Math.PI / 2), (p) => {
            const x = clamp(p.x, -1, 1), sx = (x + 1) / 2; // 0 at the pointed end, 1 at the round end
            let y = p.y * (0.25 + 0.75 * Math.pow(sx, 0.6)) * (p.y < 0 ? 0.25 : 1);
            const z = p.z * (0.35 + 0.65 * Math.pow(sx, 0.45));
            const n = vn(p.x * 3 + sd * 7 + 20, p.z * 3 + 20, 64, 64) - 0.5;
            p.set(x * len / 2, (y * 0.0148 + 0.0148 * 0.25) * (1 + n * 0.18), z * wid / 2 * (1 + n * 0.1) - 0.004 * x * x);
          });
          const m = mk(geo, filletM, sd * 0.002, 0.0042, sd * 0.0195, g);
          m.rotation.y = sd > 0 ? Math.PI + 0.12 : -0.1; // laid head to tail, the way they are packed
        });
      }
      // lidding film: sealed flat on the flange, sagging a little over the opening, with fine creases near the seal
      // built on the tray's own outline (rings shrinking to the centre), so its corners follow the rounded flange
      const RINGS = [1, 0.97, 0.94, 0.9, 0.84, 0.75, 0.62, 0.46, 0.28, 0.1, 0];
      const fp = [], fu = [], fi = [];
      for (let i = 0; i <= PER; i++) RINGS.forEach((k) => {
        rim(i / PER, 0.0215, tmpP); tmpP.multiplyScalar(k);
        const edge = Math.min(A0 + 0.0125 - Math.abs(tmpP.x), B0 + 0.0125 - Math.abs(tmpP.z));
        const sag = edge > 0 ? Math.min(1, edge / 0.02) * 0.0016 : 0;
        const crease = edge > 0 ? Math.exp(-edge / 0.006) * 0.0004 * Math.sin(tmpP.x * 900 + tmpP.z * 340) : 0;
        fp.push(tmpP.x, DEP + 0.0004 - sag + crease, tmpP.z); fu.push(0.5 + tmpP.x / 0.2, 0.5 + tmpP.z / 0.2);
      });
      for (let i = 0; i < PER; i++) for (let j = 0; j < RINGS.length - 1; j++) { const a = i * RINGS.length + j, b = a + RINGS.length; fi.push(a, a + 1, b, b, a + 1, b + 1); }
      const film = new T.BufferGeometry();
      film.setAttribute('position', new T.Float32BufferAttribute(fp, 3)); film.setAttribute('uv', new T.Float32BufferAttribute(fu, 2)); film.setIndex(fi); film.computeVertexNormals();
      // fresh from the shop: only a light mist of condensation, not the heavy drops of the spinach bag
      const lid = filmMat(); lid.normalScale.set(0.03, 0.03); lid.side = T.DoubleSide; lid.envMapIntensity = 0.45;
      mk(film, lid, 0, 0, 0, g, false);
      // the shop's scale label, stuck on the film
      const days = fish ? 2 : 1, hack = kind === 'hack';
      const lab = label(512, 320, (c, w2, h2) => {
        c.fillStyle = '#fbfaf5'; c.fillRect(0, 0, w2, h2);
        c.fillStyle = fish ? '#1b5f8a' : '#b3261e'; c.fillRect(0, 0, w2, 58);
        c.fillStyle = '#fff'; c.font = `800 34px ${FONT}`; c.fillText(fish ? 'Frischer Fisch' : hack ? 'Frisches Fleisch' : 'Frisches Geflügel', 20, 41);
        c.fillStyle = '#1c2621'; c.font = `800 52px ${FONT}`; c.fillText(fish ? 'Lachsfilet' : hack ? 'Rindshackfleisch' : 'Pouletbrust', 20, 116);
        c.font = `500 24px ${FONT}`; c.fillText(fish ? 'Norwegen · 1 Stück · gekühlt' : hack ? 'Schweiz · 500 g · gekühlt' : 'Schweiz · 2 Stück · gekühlt', 20, 150);
        c.fillStyle = '#5c655f'; c.font = `500 20px ${FONT}`;
        c.fillText('Gewicht', 20, 196); c.fillText('Fr./kg', 160, 196); c.fillText('zu verbrauchen bis', 290, 196);
        c.fillStyle = '#1c2621'; c.font = `700 28px ${FONT}`;
        c.fillText(fish ? '0.248 kg' : hack ? '0.500 kg' : '0.352 kg', 20, 230); c.fillText(fish ? '39.00' : hack ? '15.90' : '32.50', 160, 230); c.fillText(`0${days}.12.`, 290, 230);
        c.fillStyle = '#f1d23a'; c.fillRect(290, 250, 202, 54); c.fillStyle = '#1c2621'; c.font = `500 20px ${FONT}`; c.fillText('Preis Fr.', 302, 284); c.font = `800 34px ${FONT}`; c.fillText(fish ? '9.65' : hack ? '7.95' : '11.45', 395, 287);
        for (let i = 0, x = 20; x < 260; i++) { const bw = 1 + Math.floor(rand() * 3); if (i % 2 === 0) c.fillRect(x, 252, bw, 42); x += bw + 1; }
        c.font = `500 14px 'JetBrains Mono', ui-monospace, monospace`; c.fillText('7 612345 004127', 40, 312);
      });
      const st = mk(new T.PlaneGeometry(0.074, 0.046), std('#fff', 0.55, 0, { map: lab, normalMap: paperN, normalScale: new T.Vector2(0.15, 0.15) }), A0 - 0.022, DEP + 0.0009, B0 - 0.012, g, false);
      st.rotation.x = -Math.PI / 2; st.rotation.z = 0.04;
      return 0.04;
    },
    lasagne(g) {
      // a cut portion in a glass box: layered sides (ragù with mince, pasta, béchamel), a browned bubbly cheese top
      // the cut side: layers of uneven thickness that sag a little, ragù as a lumpy dark mass, sauce bleeding into
      // the béchamel, thin pasta with ragged edges; top: browned, blistered cheese with a few spots of sauce
      const side = surface(256, 256, (u, v) => {
        const w = (k, a) => (fbm(u * 1.2 + k * 3.7, k * 0.9, 4, 1, 3) - 0.5) * a;
        const sag = 0.03 * Math.sin(u * Math.PI);
        const b = [0.2 + w(1, 0.14), 0, 0, 0, 0, 0, 0];
        b[1] = b[0] + 0.022 + w(2, 0.02); b[2] = b[1] + 0.03 + w(3, 0.05); b[3] = b[2] + 0.22 + w(4, 0.1); b[4] = b[3] + 0.022 + w(5, 0.02); b[5] = b[4] + 0.03 + w(6, 0.045); b[6] = b[5] + 0.16 + w(7, 0.08);
        const y = v + sag + (vn(u * 60, v * 8, 60, 8) - 0.5) * 0.02;
        const kind = y < b[0] ? 'r' : y < b[1] ? 'p' : y < b[2] ? 'b' : y < b[3] ? 'r' : y < b[4] ? 'p' : y < b[5] ? 'b' : y < b[6] ? 'r' : 'c';
        const n = fbm(u, v, 8, 8, 3), lumps = fbm(u, v, 34, 34, 3), fine = vn(u * 180, v * 180, 180, 180);
        let c, h = 0.5, r = 0.5;
        if (kind === 'r') { c = mix3([0.3, 0.1, 0.05], [0.42, 0.15, 0.07], n); c = mix3(c, [0.27, 0.14, 0.08], sstep(0.5, 0.72, lumps) * 0.8); if (fine > 0.93) c = mix3(c, [0.62, 0.3, 0.1], 0.5); h = 0.35 + lumps * 0.5; r = 0.38; }
        else if (kind === 'p') { c = mix3([0.78, 0.62, 0.36], [0.86, 0.72, 0.45], n); h = 0.7; r = 0.42; }
        else if (kind === 'b') { c = mix3([0.74, 0.6, 0.44], [0.84, 0.72, 0.55], n); c = mix3(c, [0.52, 0.2, 0.1], sstep(0.35, 0.75, fbm(u * 2, v, 8, 3, 3)) * 0.75); h = 0.6 + n * 0.1; r = 0.32; } // béchamel: thin, creamy, streaked with sauce
        else { const burn = sstep(0.42, 0.7, fbm(u, v, 5, 5, 4)); c = mix3(mix3([0.78, 0.5, 0.2], [0.86, 0.62, 0.26], n), [0.33, 0.16, 0.06], burn); h = 0.85 + n * 0.15; r = 0.3; }
        return { c, h, r };
      });
      const top = surface(256, 256, (u, v) => {
        const n = fbm(u, v, 6, 6, 4), cl = cells(u, v, 18);
        const burn = sstep(0.45, 0.72, fbm(u + 0.3, v, 4, 4, 4)), blister = cl.h > 0.55 && cl.d < 0.3 ? 1 - cl.d / 0.3 : 0;
        const sauce = sstep(0.66, 0.76, fbm(u, v + 0.5, 3, 3, 3));
        let c = mix3([0.78, 0.52, 0.2], [0.88, 0.64, 0.27], n);
        c = mix3(c, [0.36, 0.17, 0.06], burn * 0.85 + blister * 0.35);
        c = mix3(c, [0.45, 0.13, 0.06], sauce * 0.6);
        return { c, h: n * 0.5 + blister * 0.5 - burn * 0.2, r: 0.3 + burn * 0.22 - blister * 0.08 };
      });
      const sideSet = pbr(side, 4), topSet = pbr(top, 5);
      const sideM = foodMat(std('#ffffff', 1, 0, Object.assign({}, sideSet, { normalScale: new T.Vector2(0.6, 0.6) })));
      const topM = foodMat(phys(Object.assign({ color: '#ffffff', roughness: 1, clearcoat: 0.35, clearcoatRoughness: 0.25 }, topSet, { normalScale: new T.Vector2(0.8, 0.8) })));
      const geo = displace(new T.BoxGeometry(0.11, 0.042, 0.084, 14, 6, 10), (p) => {
        const top2 = p.y > 0.0205, ny = (p.y + 0.021) / 0.042;
        if (top2) p.y += (vn(p.x * 90 + 3, p.z * 90, 256, 256) - 0.5) * 0.007 + 0.002 - 0.004 * ((p.x / 0.055) ** 4 + (p.z / 0.042) ** 4);
        p.x += (vn(p.y * 120, p.z * 60, 256, 256) - 0.5) * 0.003 * ny; p.z += (vn(p.x * 60, p.y * 120 + 7, 256, 256) - 0.5) * 0.003 * ny;
      });
      mk(geo, [sideM, sideM, topM, sideM, sideM, sideM], -0.016, 0.0255, 0, g);
      // sauce smeared on the container floor
      const sm = draw(256, 256, (c, w2, h2) => { c.clearRect(0, 0, w2, h2); for (let i = 0; i < 26; i++) { c.fillStyle = `rgba(${130 + rand() * 40},${25 + rand() * 20},12,${0.25 + rand() * 0.5})`; c.beginPath(); c.ellipse(w2 * (0.55 + rand() * 0.4), h2 * (0.1 + rand() * 0.8), 6 + rand() * 22, 4 + rand() * 12, rand() * 3, 0, 7); c.fill(); } }, { srgb: true });
      const smear = mk(new T.PlaneGeometry(0.146, 0.1), phys({ map: sm, transparent: true, roughness: 0.2, clearcoat: 0.6, depthWrite: false }), 0, 0.0045, 0, g, false); smear.rotation.x = -Math.PI / 2;
      mk(RB(0.16, 0.064, 0.116, 0.012), glassMat({ thickness: 0.004 }), 0, 0.032, 0, g, false);
      // glass lid with a blue silicone seal and four clip tabs
      mk(RB(0.164, 0.006, 0.12, 0.003), glassMat({ thickness: 0.004, roughness: 1 }), 0, 0.067, 0, g, false);
      const seal = plastic({ color: '#2f6f8f', roughness: 0.5 });
      [[0, 0.059, 0.166, 0.006], [0, -0.059, 0.166, 0.006]].forEach(([x, z, w2, d]) => mk(new T.BoxGeometry(w2, 0.005, d), seal, x, 0.0635, z, g));
      [[0.082, 0, 0.006, 0.124], [-0.082, 0, 0.006, 0.124]].forEach(([x, z, w2, d]) => mk(new T.BoxGeometry(w2, 0.005, d), seal, x, 0.0635, z, g));
      [[0, 0.0615], [0, -0.0615]].forEach(([x, z]) => mk(RB(0.026, 0.013, 0.003, 0.0012), seal, x, 0.0605, z, g));
      [[0.0835, 0], [-0.0835, 0]].forEach(([x, z]) => mk(RB(0.003, 0.013, 0.022, 0.0012), seal, x, 0.0605, z, g));
      return 0.08;
    },
    spinach(g) {
      // a clear, crinkled pillow bag with crimped seals and a paper label; real spinach leaves inside
      // leaves are packed in layers and kept inside the bag: centres stay clear of the seams, and each leaf
      // sits below the film's actual height at that spot (same pillow profile as the bag below)
      const bagTop = (x, z) => { const tt = Math.max(0, (1 - (x / 0.075) ** 4) * (1 - (z / 0.1) ** 8)); return 0.044 * (0.06 + 0.94 * Math.sqrt(tt)); };
      // packed full and loose like a real bag: many leaves at all angles through the whole height of the pillow
      const leaves = spinachLeaves(190, () => {
        const sc = 0.7 + rand() * 0.45, reach = 0.024 * sc;
        const x = (rand() - 0.5) * 2 * (0.058 - reach * 0.9), z = (rand() - 0.5) * 2 * (0.08 - reach * 0.9); // clear of the flat seams
        const lift = Math.min(bagTop(x, z), bagTop(x + reach * 0.7, z), bagTop(x - reach * 0.7, z), bagTop(x, z + reach), bagTop(x, z - reach));
        const tilt = (rand() - 0.5) * (rand() < 0.35 ? 1.8 : 0.7), roll = (rand() - 0.5) * 0.9;
        const top = Math.max(0.004, lift - 0.004 - reach * Math.abs(Math.sin(tilt)) * 0.9 - reach * Math.abs(Math.sin(roll)) * 0.5);
        const y = 0.003 + Math.pow(rand(), 0.75) * Math.max(0, top - 0.003);
        const q = new T.Quaternion().setFromEuler(new T.Euler(-Math.PI / 2 + tilt, rand() * 6.28, roll, 'YXZ'));
        return new T.Matrix4().compose(new V3(x, y, z), q, new V3(sc, sc, sc));
      }, false, (geo) => {
        // the leaf's outline (the alpha map's shape) in template uv, so the cut-away corners of its quad don't count
        const P = geo.attributes.position, UV = geo.attributes.uv;
        let over = -1, room = 1;
        for (let k = 0; k < P.count; k++) {
          const u = UV.getX(k), v = UV.getY(k), half = v < 0.22 ? 0.035 + v * 0.1 : 0.5 * Math.pow(Math.sin(Math.PI * clamp((v - 0.2) / 0.8, 0, 1) ** 0.75), 0.55);
          if (Math.abs(u - 0.5) > half + 0.02) continue;
          const x = P.getX(k), y = P.getY(k), z = P.getZ(k);
          if (Math.abs(x) > 0.071 || Math.abs(z) > 0.096) return false; // into the side or the crimped seam
          // above the film: the bag is a coarse mesh (24 x 30 quads), whose flat facets cut below the smooth curve near
          // the rim, so the lowest of the four surrounding grid points counts, less room for the crinkle
          const gx = Math.floor((x + 0.075) / 0.00625), gz = Math.floor((z + 0.1) / (0.2 / 30)), X = (k2) => -0.075 + k2 * 0.00625, Z = (k2) => -0.1 + k2 * 0.2 / 30;
          const film = Math.min(bagTop(X(gx), Z(gz)), bagTop(X(gx + 1), Z(gz)), bagTop(X(gx), Z(gz + 1)), bagTop(X(gx + 1), Z(gz + 1)));
          over = Math.max(over, y - (film - 0.003));
          room = Math.min(room, y - 0.0015); // below the bottom film
        }
        if (over <= 0 && room >= 0) return true;
        return over > 0 && room - over >= 0 ? over : false;
      });
      mk(leaves.geo, foodMat(leaves.mat), 0, 0, 0, g).userData.leafAlpha = leaves.alpha;
      const pillow = displace(new T.BoxGeometry(0.15, 0.044, 0.2, 24, 4, 30), (p) => {
        const nx = p.x / 0.075, nz = p.z / 0.1, tt = Math.max(0, (1 - nx ** 4) * (1 - nz ** 8));
        p.y = p.y * (0.06 + 0.94 * Math.sqrt(tt)) + 0.022 * (0.06 + 0.94 * Math.sqrt(tt));
        p.y += (vn(p.x * 70 + 5, p.z * 70, 256, 256) - 0.5) * 0.004 * tt * (p.y > 0.022 ? 1 : 0.3);
        p.x *= 1 + 0.03 * Math.sqrt(tt); p.z *= 1 - 0.02 * (1 - tt);
      });
      const film = phys({ color: '#ffffff', metalness: 0, roughness: 1, roughnessMap: filmR, normalMap: crinkleN, normalScale: new T.Vector2(0.35, 0.35), transmission: 1, thickness: 0.0006, ior: 1.45, clearcoat: 0.6, clearcoatRoughness: 0.15, clearcoatNormalMap: crinkleN, envMapIntensity: 0.9, side: T.DoubleSide });
      mk(pillow, LEAF_DBG ? new T.MeshBasicMaterial({ color: 0x000000 }) : film, 0, 0, 0, g, false);
      const crimp = draw(128, 32, (c, w2, h2) => { c.fillStyle = '#777'; c.fillRect(0, 0, w2, h2); for (let x = 0; x < w2; x += 4) { c.fillStyle = x % 8 ? '#bbb' : '#444'; c.fillRect(x, 0, 2, h2); } });
      const crN = tx(normalCanvas((() => { const H2 = new Float32Array(128 * 32); for (let y = 0; y < 32; y++) for (let x = 0; x < 128; x++) H2[y * 128 + x] = 0.5 + 0.5 * Math.sin(x * 1.57); return H2; })(), 128, 32, 3));
      [-1, 1].forEach((s) => mk(new T.BoxGeometry(0.156, 0.0016, 0.014), phys({ color: '#f4f7f2', roughness: 0.3, transmission: 0.85, thickness: 0.001, normalMap: crN, normalScale: new T.Vector2(1, 1), map: crimp }), 0, 0.0028, s * 0.104, g, false));
      const lab = label(512, 256, (c, w2, h2) => { c.fillStyle = '#fbf8f0'; c.fillRect(0, 0, w2, h2); c.fillStyle = '#2e6b46'; c.fillRect(0, 0, w2, 58); c.fillStyle = '#fff'; c.font = `700 34px ${FONT}`; c.fillText('Frisch vom Feld', 24, 40); c.fillStyle = '#1c2621'; c.font = `800 74px ${FONT}`; c.fillText('Blattspinat', 24, 150); c.font = `600 34px ${FONT}`; c.fillText('200 g · gewaschen', 24, 205); for (let i = 0; i < 30; i++) c.fillRect(380 + i * 4, 170, rand() > 0.5 ? 3 : 1.5, 60); });
      const lg = displace(new T.PlaneGeometry(0.085, 0.045, 8, 4), (p) => { p.z = -((p.x / 0.0425) ** 2) * 0.0035; });
      const lm = mk(lg, std('#ffffff', 0.55, 0, { map: lab, normalMap: paperN, normalScale: new T.Vector2(0.2, 0.2) }), 0, 0.0447, 0.01, g, false); lm.rotation.x = -Math.PI / 2;
      g.rotation.y = 0.15;
      return 0.05;
    },
    tomato(g) {
      const geo = displace(new T.SphereGeometry(0.033, 48, 32), (p) => { const r = Math.hypot(p.x, p.z), a = Math.atan2(p.z, p.x), yn = p.y / 0.033; const lobe = 1 + 0.06 * Math.cos(a * 5) * (1 - yn * yn); p.x *= lobe; p.z *= lobe; p.y *= 0.82; if (yn > 0.75) p.y -= (yn - 0.75) * 0.012; if (yn < -0.85) p.y += (-yn - 0.85) * 0.006; void r; });
      [[0, 0], [0.068, -0.01], [0.032, -0.06]].forEach(([x, z], i) => {
        mk(geo, foodSSS(foodMat(phys(Object.assign({ color: '#ffffff', clearcoat: 1, clearcoatRoughness: 0.06 }, tomatoSet, { normalScale: new T.Vector2(0.3, 0.3) }))), '#ff4a1c', 0.5, 0.45), x, 0.027, z, g).rotation.y = i * 1.3;
        for (let k = 0; k < 5; k++) { const s = mk(new T.ConeGeometry(0.0035, 0.018, 4), foodMat(std('#3f7a2a', 0.6)), x, 0.0535, z, g); s.rotation.set(Math.PI / 2 - 0.25, 0, 0); s.rotation.order = 'YXZ'; s.rotation.y = (k / 5) * Math.PI * 2 + i; s.translateZ(0.007); }
        mk(new T.CylinderGeometry(0.0016, 0.002, 0.008, 6), std('#4b6b2a', 0.7), x, 0.058, z, g);
      });
      return 0.075;
    },
    apple(g, n = 2, at) {
      const prof = smooth([[0, 0.008], [0.012, 0.001], [0.027, 0.007], [0.035, 0.024], [0.036, 0.042], [0.03, 0.058], [0.017, 0.066], [0.006, 0.06], [0, 0.054]], 36);
      const pos = at || [[0, 0, 0], [0.075, 0.02, 0], [0.03, -0.065, 0], [-0.04, 0.05, 0]];
      for (let i = 0; i < n; i++) {
        const geo = displace(lathe(prof, 56), (p) => { const a = Math.atan2(p.z, p.x), k = 1 + 0.035 * Math.sin(a * 5 + i) * Math.sin((p.y / 0.066) * Math.PI) + 0.03 * Math.sin(a + i * 2); p.x *= k; p.z *= k; });
        const m = mk(geo, foodSSS(foodMat(phys(Object.assign({ color: '#ffffff', specularIntensity: 0.8 }, appleSet, { normalScale: new T.Vector2(0.3, 0.3) }))), '#a8281c', 0.12, 0.25), pos[i][0], pos[i][2] || 0, pos[i][1], g);
        m.rotation.set(pos[i][3] || 0, i * 2, pos[i][4] || 0);
        const st = mk(new T.CylinderGeometry(0.0018, 0.0014, 0.02, 6), std('#4a3420', 0.85), 0, 0.066, 0, m); st.rotation.z = 0.3;
      }
      return 0.08;
    },
    carrots(g) {
      for (let i = 0; i < 5; i++) {
        const c = new T.Group(); g.add(c);
        const bend = (rand() - 0.5) * 0.25;
        // nearly cylindrical, tapering only over its last third, with slight bulges and constrictions along it
        const geo = displace(lathe(smooth([[0, 0], [0.004, 0.003], [0.0068, 0.014], [0.0085, 0.036], [0.011, 0.062], [0.0125, 0.09], [0.0132, 0.118], [0.0135, 0.14], [0.0122, 0.149], [0.0075, 0.1535], [0, 0.155]], 34), 28), (p) => {
          const a = Math.atan2(p.z, p.x), k = 1 + 0.03 * Math.sin(a * 3 + i * 2.1 + p.y * 40) + 0.025 * Math.sin(p.y * 140 + i * 1.3);
          p.x *= k; p.z *= k; p.x += bend * (p.y / 0.155) ** 2 * 0.05;
        });
        mk(geo, foodSSS(foodMat(std('#ffffff', 1, 0, Object.assign({}, carrotSet, { normalScale: new T.Vector2(0.8, 0.8) }))), '#ff7a2a', 0.08, 0.25), 0, 0, 0, c);
        // trimmed crown: a few cut stalk bases, no leaves (sold loose or in a bag)
        for (let k = 0; k < 3; k++) { const l = mk(new T.CylinderGeometry(0.0016, 0.0019, 0.007, 5), foodMat(std('#5f7431', 0.75)), (k - 1) * 0.0028 + bend * 0.05, 0.157, (k === 1 ? 0.002 : -0.001), c); l.rotation.z = (k - 1) * 0.25; }
        c.rotation.z = Math.PI / 2 + (rand() - 0.5) * 0.2; c.rotation.y = (rand() - 0.5) * 0.4;
        c.position.set(0.08, 0.018 + (i % 2) * 0.025, (i - 2) * 0.038);
      }
      return 0.06;
    },
    milk(g) {
      const lab = label(256, 512, (c, w, h) => { c.fillStyle = '#fbfaf6'; c.fillRect(0, 0, w, h); c.fillStyle = '#2e6b46'; c.beginPath(); c.moveTo(0, h * 0.62); for (let x = 0; x <= w; x += 8) c.lineTo(x, h * 0.62 + Math.sin(x / 30) * 12); c.lineTo(w, h); c.lineTo(0, h); c.fill(); c.fillStyle = '#1c2621'; c.font = `800 46px ${FONT}`; c.fillText('Vollmilch', 18, h * 0.42); c.font = `600 22px ${FONT}`; c.fillText('UHT · 3,5 % Fett', 20, h * 0.48); c.font = `700 36px ${FONT}`; c.fillStyle = '#fff'; c.fillText('1 l', 22, h * 0.86); });
      const geo = displace(new T.BoxGeometry(0.068, 0.18, 0.068, 6, 14, 6), (p) => { const bx = 1 - (p.x / 0.034) ** 2, bz = 1 - (p.z / 0.034) ** 2, by = Math.sin(((p.y + 0.09) / 0.18) * Math.PI); p.x *= 1 + 0.035 * bz * by; p.z *= 1 + 0.035 * bx * by; });
      mk(geo, phys({ color: '#ffffff', map: lab, roughness: 0.42, clearcoat: 0.3, clearcoatRoughness: 0.3, normalMap: paperN, normalScale: new T.Vector2(0.25, 0.25) }), 0, 0.09, 0, g);
      const sh = new T.Shape(); sh.moveTo(-0.034, 0); sh.lineTo(0.034, 0); sh.lineTo(0, 0.028); sh.lineTo(-0.034, 0);
      mk(new T.ExtrudeGeometry(sh, { depth: 0.068, bevelEnabled: false }), std('#f6f4ee', 0.45, 0, { normalMap: paperN, normalScale: new T.Vector2(0.3, 0.3) }), 0, 0.18, -0.034, g);
      mk(new T.BoxGeometry(0.004, 0.012, 0.068), std('#f6f4ee', 0.45), 0, 0.212, 0, g);
      mk(new T.CylinderGeometry(0.01, 0.01, 0.01, 20), plastic({ color: '#2e6b46' }), 0.012, 0.196, 0.01, g).rotation.x = -0.9;
      return 0.23;
    },
    juice(g) {
      const prof = [[0, 0], [0.03, 0], [0.033, 0.006], [0.033, 0.15], [0.027, 0.176], [0.014, 0.196], [0.0135, 0.215]];
      mk(lathe(prof.map(([x, y]) => [x * 0.92, Math.min(y, 0.17)]), 40), foodMat(phys({ color: '#f29a1f', roughness: 0.2, transmission: 0.55, thickness: 0.05, attenuationColor: new T.Color('#e07a10'), attenuationDistance: 0.03, ior: 1.34 })), 0, 0.002, 0, g);
      mk(lathe(prof, 48), glassMat({ thickness: 0.003 }), 0, 0, 0, g, false);
      mk(new T.CylinderGeometry(0.016, 0.016, 0.02, 32), plastic({ color: '#2e6b46' }), 0, 0.225, 0, g);
      return 0.24;
    },
    eggs(g) {
      // a moulded egg holder from the door, six eggs standing pointed end down, each a little different:
      // brown shades and one white egg, fine pores and freckles, a faded ink stamp on some
      const holderM = plastic({ color: '#f3f1ea', roughness: 0.35, clearcoat: 0.3, side: T.DoubleSide });
      const cupGeo = lathe([[0.0, 0.003], [0.012, 0.0035], [0.017, 0.0068], [0.0205, 0.0105], [0.0222, 0.0118], [0.0245, 0.0114], [0.029, 0.003], [0.029, 0.0005], [0.028, 0]], 40);
      mk(RB(0.31, 0.004, 0.056, 0.002), holderM, 0, 0.002, 0, g);
      if (!eggBase) {
        eggBase = surface(256, 256, (u, v) => {
          const pores = vn(u * 170, v * 75, 170, 75), fine = fbm(u, v, 40, 18, 3);
          const freckle = vn(u * 110, v * 48, 110, 48) > 0.9 ? 1 : 0, mottle = fbm(u, v, 5, 3, 3);
          const k = 0.93 + 0.07 * mottle - freckle * 0.1 - (pores > 0.9 ? 0.05 : 0);
          return { c: [k, k * 0.985, k * 0.97], h: fine * 0.35 + (pores > 0.88 ? -0.6 : 0), r: 0.5 + 0.22 * fine + (mottle > 0.6 ? -0.12 : 0) };
        });
        eggN = tx(normalCanvas(eggBase.H, 256, 256, 1.6)); eggR = tx(eggBase.rough);
      }
      const tints = ['#c98d5d', '#d6a073', '#b87a4b', '#f2ede3', '#cf9566', '#c08353'];
      for (let i = 0; i < 6; i++) {
        const x = (i - 2.5) * 0.051;
        mk(cupGeo, holderM, x, 0.002, 0, g);
        // egg profile: narrow (pointed) at the bottom, broad at the top, slightly flattened sides
        const H2 = 0.057 * (0.96 + rand() * 0.08), R2 = 0.0215 * (0.97 + rand() * 0.06), prof = [];
        for (let j = 0; j <= 32; j++) { const a = (j / 32) * Math.PI; prof.push([Math.sin(a) * R2 * (1 - 0.12 * Math.cos(a)), (1 - Math.cos(a)) * H2 / 2]); }
        // own colour map per egg: the shared detail plus, on some, a faded red stamp around the equator
        const cv = mkCanvas(256, 256), c = cv.getContext('2d'); c.drawImage(eggBase.col, 0, 0);
        if (i % 3 !== 1) {
          c.save(); c.translate(128 + (rand() - 0.5) * 40, 150); c.scale(0.3, 0.75); c.rotate((rand() - 0.5) * 0.25); // u spans the full circumference: squeeze the print
          c.globalAlpha = 0.4 + rand() * 0.25; c.fillStyle = '#b3242b'; c.font = `700 30px 'JetBrains Mono', ui-monospace, monospace`; c.textAlign = 'center';
          c.fillText(`0-CH ${1200 + Math.floor(rand() * 7000)}`, 0, 0); c.font = `600 22px ${FONT}`; c.fillText('12.11.', 0, 28); c.restore();
        }
        const m = mk(lathe(prof, 40), foodSSS(foodMat(phys({ color: tints[i], map: tx(cv, { srgb: true }), roughnessMap: eggR, roughness: 1, normalMap: eggN, normalScale: new T.Vector2(0.35, 0.35), sheen: 0.25, sheenRoughness: 0.8, sheenColor: new T.Color(tints[i]) })), '#ffb27a', 0.55), x, 0.0042, 0, g);
        m.rotation.set((rand() - 0.5) * 0.08, (rand() - 0.5) * 1.2, (rand() - 0.5) * 0.08);
      }
      return 0.065;
    },
    butter(g) {
      // a 250 g block in printed foil paper: brand panel on top, envelope-folded ends, crinkled where it was opened before
      const L = 0.1, Wd = 0.056, Hh = 0.034;
      const top = label(512, 300, (c, w, h) => {
        c.fillStyle = '#f2eee3'; c.fillRect(0, 0, w, h);
        c.fillStyle = '#1f4f8a'; c.fillRect(0, 0, w, h * 0.16); c.fillRect(0, h * 0.84, w, h * 0.16);
        c.fillStyle = '#e9c24a'; c.fillRect(0, h * 0.16, w, h * 0.03); c.fillRect(0, h * 0.81, w, h * 0.03);
        c.fillStyle = '#1f4f8a'; c.beginPath(); c.ellipse(w / 2, h / 2, w * 0.3, h * 0.26, 0, 0, 7); c.fill();
        c.strokeStyle = '#f2eee3'; c.lineWidth = 3; c.beginPath(); c.ellipse(w / 2, h / 2, w * 0.3 - 8, h * 0.26 - 8, 0, 0, 7); c.stroke();
        c.strokeStyle = '#f2eee3'; c.lineWidth = 4; c.beginPath(); c.moveTo(w * 0.4, h * 0.42); c.lineTo(w * 0.46, h * 0.34); c.lineTo(w * 0.5, h * 0.39); c.lineTo(w * 0.55, h * 0.32); c.lineTo(w * 0.6, h * 0.42); c.stroke(); // mountains
        c.fillStyle = '#f2eee3'; c.textAlign = 'center'; c.font = `800 42px ${FONT}`; c.fillText('Vorzugsbutter', w / 2, h * 0.57); c.font = `600 22px ${FONT}`; c.fillText('aus Schweizer Rahm', w / 2, h * 0.66);
        c.fillStyle = '#ffffff'; c.font = `700 22px ${FONT}`; c.fillText('250 g', w * 0.86, h * 0.1); c.textAlign = 'left'; c.fillText('BUTTER', w * 0.05, h * 0.1);
      });
      const end = draw(256, 256, (c, w, h) => {
        c.fillStyle = '#f2eee3'; c.fillRect(0, 0, w, h); c.fillStyle = '#1f4f8a'; c.fillRect(0, 0, w, h * 0.22); c.fillRect(0, h * 0.78, w, h * 0.22);
        c.strokeStyle = 'rgba(40,40,40,0.55)'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, 0); c.lineTo(w * 0.5, h * 0.45); c.lineTo(w, 0); c.moveTo(0, h); c.lineTo(w * 0.5, h * 0.55); c.lineTo(w, h); c.moveTo(w * 0.08, h * 0.5); c.lineTo(w * 0.92, h * 0.5); c.stroke(); // envelope folds
      }, { srgb: true });
      const side = draw(512, 128, (c, w, h) => { c.fillStyle = '#f2eee3'; c.fillRect(0, 0, w, h); c.fillStyle = '#1f4f8a'; c.fillRect(0, h * 0.62, w, h * 0.38); c.fillStyle = '#e9c24a'; c.fillRect(0, h * 0.56, w, h * 0.06); c.fillStyle = '#1f4f8a'; c.font = `700 30px ${FONT}`; c.fillText('Vorzugsbutter · 250 g', 18, h * 0.42); }, { srgb: true });
      const foilM = (map) => std('#ffffff', 0.42, 0.5, { map, roughnessMap: crinkleR, normalMap: crinkleN, normalScale: new T.Vector2(0.35, 0.35), envMapIntensity: 0.7 });
      const geo = displace(new T.BoxGeometry(L, Hh, Wd, 20, 6, 12), (p) => {
        const ex = Math.abs(p.x) / (L / 2), ez = Math.abs(p.z) / (Wd / 2), ey = Math.abs(p.y) / (Hh / 2);
        const n = (vn(p.x * 300 + 5, p.z * 300 + p.y * 200, 256, 256) - 0.5) * 0.0012;
        p.x *= 1 - 0.03 * ez * ey; p.y += n * (ex > 0.98 ? 2 : 1); p.z += n * 0.6; // soft corners, crinkled foil, puffier folded ends
      });
      mk(geo, [foilM(end), foilM(end), foilM(top), foilM(side), foilM(side), foilM(side)], 0, Hh / 2, 0, g);
      return 0.045;
    },
  };
  const PLACE = {
    joghurt: ['fridge', [-0.2, SHELVES[2] + 0.004, 0.08], (g) => { B.yogurt(g); const g2 = new T.Group(); g2.position.set(0.085, 0, 0.012); g.add(g2); return B.yogurt(g2); }],
    alt: ['fridge', [-0.23, SHELVES[2] + 0.004, -0.21], B.yogurt],
    kaese: ['fridge', [0.14, SHELVES[2] + 0.004, 0.06], B.cheese],
    pesto: ['fridge', [0.22, SHELVES[2] + 0.004, -0.2], (g) => B.jar(g, '#4b7a2b', '#c49a3c', 'Pesto')],
    poulet: ['fridge', [-0.17, SHELVES[1] + 0.004, 0.04], (g) => B.tray(g, 'poulet')],
    lachs: ['fridge', [0.18, SHELVES[1] + 0.004, 0.05], (g) => B.tray(g, 'lachs')],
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
  const glowTex = draw(128, 128, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); }, { srgb: true });
  const pickables = [];
  PRODUCTS.forEach((p) => {
    const [par, pos, build] = PLACE[p.id];
    const g = new T.Group();
    const f0 = food.length;
    const top = build(g) || 0.08;
    p.food = food.slice(f0);
    const box = new T.Box3().setFromObject(g), size = box.getSize(new V3()), ctr = box.getCenter(new V3());
    contact(g, size.x * 1.25 + 0.02, size.z * 1.25 + 0.02, ctr.x, 0.001, ctr.z, 0.45);
    g.position.set(pos[0], pos[1], pos[2]);
    (par === 'door' ? pivot : fridge).add(g);
    g.traverse((o) => { if (o.isMesh && o.material.color && o.material.color.r !== 0) { o.userData.pid = p.id; pickables.push(o); } });
    Object.assign(p, { g, home: g.position.clone(), anchor: new V3(ctr.x, top + 0.02, ctr.z), outT: 0, rotV: 0 });
    // spoiling (time chapter): fruit and vegetables left past their date wilt and grow mould; the spots sit on the
    // upward-facing surfaces of the food itself and appear one after another as it spoils
    p.produce = p.cat === 'vegetables' || p.cat === 'fruit';
    if (p.produce) {
      const seed = [...p.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 2147483647, 7) || 1;
      const mould = surfaceSpots(g, (o) => p.food.some((f) => f.m === o.material), seed, 34, MOULD_COLS, 0.004, 0.009);
      if (mould) { mould.visible = false; p.mould = mould; p.mouldV = -1; }
    }
  });
  const mouldM = new T.Matrix4(), mouldS = new V3();
  // spots on the upward-facing surfaces of an object's meshes (those `use` accepts), spread by area: mould on
  // spoiling food. One instanced mesh; each spot starts invisible (grown by setMould, or at once by growSpots).
  // `th` is the degree of spoiling at which a spot starts to grow.
  function surfaceSpots(g, use, seed, COUNT, cols, size0, size1) {
    g.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(g.matrixWorld).invert(), tris = [], va = new V3(), vb = new V3(), vc = new V3(), nn = new V3();
    let total = 0;
    g.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !use(o)) return;
      const m = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld), pos = o.geometry.attributes.position, idx = o.geometry.index;
      const n = idx ? idx.count / 3 : pos.count / 3;
      for (let t = 0; t < n; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        va.fromBufferAttribute(pos, i0).applyMatrix4(m); vb.fromBufferAttribute(pos, i1).applyMatrix4(m); vc.fromBufferAttribute(pos, i2).applyMatrix4(m);
        nn.subVectors(vb, va).cross(vc.clone().sub(va)); const area = nn.length() / 2; nn.normalize();
        if (area < 1e-9 || nn.y < 0.25) continue; // only surfaces that face up
        total += area; tris.push({ a: va.clone(), b: vb.clone(), c: vc.clone(), n: nn.clone(), cum: total });
      }
    });
    if (!tris.length) return null;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const mesh = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), phys({ color: '#ffffff', roughness: 1, specularIntensity: 0, envMapIntensity: 0.1 }), COUNT); // no specular: seen at a grazing angle the flat spots would turn grey with sheen
    const base = [], q = new T.Quaternion(), up = new V3(0, 1, 0);
    for (let i = 0; i < COUNT; i++) {
      const r = rnd() * total; const t = tris.find((x) => x.cum >= r) || tris[tris.length - 1];
      let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
      const pt = t.a.clone().addScaledVector(t.b.clone().sub(t.a), u).addScaledVector(t.c.clone().sub(t.a), v);
      q.setFromUnitVectors(up, t.n);
      base.push({ pt, q: q.clone(), size: size0 + rnd() * (size1 - size0), th: 0.15 + rnd() * 0.6 });
      mesh.setColorAt(i, cols[i % cols.length]);
      mesh.setMatrixAt(i, new T.Matrix4().makeScale(1e-5, 1e-5, 1e-5));
    }
    mesh.frustumCulled = false; mesh.castShadow = false; mesh.userData.base = base; mesh.count = COUNT; g.add(mesh);
    return mesh;
  }
  // all spots at full size; flat = height relative to width (fuzzy mould ~0.45, a sunken rot patch much flatter)
  function growSpots(mesh, flat) {
    mesh.userData.base.forEach((b, i) => { mouldS.set(b.size, b.size * flat, b.size); mouldM.compose(b.pt, b.q, mouldS); mesh.setMatrixAt(i, mouldM); });
    mesh.instanceMatrix.needsUpdate = true;
  }
  // place the mould spots for a degree of spoiling k (0 fresh, 1 fully spoiled): fuzzy flattened dots that grow in
  function setMould(p, k) {
    if (!p.mould || Math.abs(k - p.mouldV) < 0.004) return; p.mouldV = k;
    p.mould.userData.base.forEach((b, i) => {
      const s = clamp((k - b.th) / 0.25, 0, 1) * b.size;
      mouldS.set(s, s * 0.45, s); mouldM.compose(b.pt, b.q, s > 0 ? mouldS : mouldS.setScalar(1e-5));
      p.mould.setMatrixAt(i, mouldM);
    });
    p.mould.instanceMatrix.needsUpdate = true; p.mould.visible = k > 0.15;
  }
  { const r = PRODUCTS.find((p) => p.id === 'rueebli'); if (r) drawer.add(r.g); } // same local frame: the drawer sits at the origin when shut
  // decoration so the fridge looks lived in (not tracked)
  const deco = (parent, x, y, z, fn) => { const g = new T.Group(); g.position.set(x, y, z); parent.add(g); fn(g); const b = new T.Box3().setFromObject(g); const s = b.getSize(new V3()); contact(g, s.x * 1.3, s.z * 1.3, 0, 0.001, 0, 0.4); return g; };
  deco(pivot, 0.2, BINS[1] + 0.004, -0.08, (g) => { g.rotation.y = Math.PI; return B.jar(g, '#8e1a26', '#d8d2c2', 'Konfi', 0.07, 0.03); });
  deco(pivot, 0.56, BINS[1] + 0.004, -0.08, (g) => { g.rotation.y = Math.PI; return B.jar(g, '#d9a521', '#2e6b46', 'Senf', 0.09, 0.026); });
  deco(pivot, 0.62, BINS[0] + 0.004, -0.08, (g) => { mk(lathe([[0, 0], [0.032, 0], [0.034, 0.008], [0.034, 0.2], [0.02, 0.24], [0.014, 0.27], [0.014, 0.29]], 40), glassMat({ color: '#e3f3fb', thickness: 0.004 }), 0, 0, 0, g, false); mk(new T.CylinderGeometry(0.016, 0.016, 0.02, 24), plastic({ color: '#1b5f8a' }), 0, 0.3, 0, g); });
  deco(fridge, 0.25, SHELVES[0] + 0.004, -0.2, (g) => B.jar(g, '#b84a1b', '#2a2a2a', 'Sugo', 0.1, 0.034));
  deco(fridge, -0.02, SHELVES[2] + 0.004, -0.22, (g) => B.jar(g, '#e8dcc0', '#2e6b46', '', 0.06, 0.04));
  deco(fridge, 0.2, SHELVES[1] + 0.004, -0.21, (g) => { mk(RB(0.12, 0.05, 0.09, 0.01), plastic({ color: '#f2efe6' }), 0, 0.025, 0, g); mk(RB(0.124, 0.012, 0.094, 0.005), plastic({ color: '#c63b2f' }), 0, 0.054, 0, g); });
  // fuller shelves: pickles, a cream carton and a covered tub in the free spots at the back
  deco(fridge, -0.26, SHELVES[1] + 0.004, -0.23, (g) => B.jar(g, '#a9b26a', '#c8c3b5', 'Gurken', 0.12, 0.036));
  deco(fridge, 0.1, SHELVES[2] + 0.004, -0.25, (g) => { mk(RB(0.06, 0.1, 0.06, 0.004), plastic({ color: '#f4f2ec' }), 0, 0.05, 0, g); mk(RB(0.061, 0.03, 0.061, 0.003), plastic({ color: '#2f5f9e' }), 0, 0.055, 0, g); });
  deco(fridge, -0.27, SHELVES[0] + 0.004, -0.24, (g) => { mk(RB(0.1, 0.045, 0.1, 0.012), plastic({ color: '#e9eef0' }), 0, 0.0225, 0, g); mk(RB(0.104, 0.01, 0.104, 0.006), plastic({ color: '#5aa37a' }), 0, 0.049, 0, g); });
  // apples share the bowl's axis and sit on its inner floor: three in the hollow, one on top, all clear of the wall
  let mistCache = null;
  const mistTexEarly = () => mistCache || (mistCache = draw(128, 128, (g, w2) => { const gr = g.createRadialGradient(w2 / 2, w2 / 2, 0, w2 / 2, w2 / 2, w2 / 2); gr.addColorStop(0, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w2, w2); }));
  // ---- the cooked recipe the two ingredients turn into: Pouletbrust-Pfanne mit Spinat on rice
  const dish = new T.Group(), dishSpin = new T.Group(); dish.add(dishSpin); scene.add(dish);
  {
    // dark speckled stoneware plate, like the reference photo
    const glaze = surface(256, 256, (u, v) => { const n = fbm(u, v, 6, 6, 3), sp = vn(u * 220, v * 220, 220, 220) > 0.9 ? 1 : 0; const k = 0.16 + 0.03 * n; return { c: sp ? [0.27, 0.27, 0.26] : [k * 0.92, k, k * 1.1], h: n * 0.3 + sp * 0.2, r: 0.42 + 0.1 * n }; });
    const plateM = phys(Object.assign({ color: '#ffffff', roughness: 1, clearcoat: 0.35, clearcoatRoughness: 0.35, side: T.DoubleSide }, pbr(glaze, 1.5, [3, 3]), { normalScale: new T.Vector2(0.3, 0.3) }));
    mk(lathe(smooth([[0, 0], [0.085, 0], [0.09, 0.003], [0.112, 0.014], [0.125, 0.026], [0.127, 0.028], [0.123, 0.029], [0.108, 0.018], [0.088, 0.008], [0, 0.007]].map(([r, y]) => [r * 1.28, y]), 40), 96), plateM, 0, 0, 0, dishSpin); // 32 cm plate
    const Y0 = 0.007; // plate surface
    // ---- photo relief: the reference photo's real chicken and greens, lifted into 3D.
    // The photo is shot top-down, so every food item is cut out by colour and turned into a height-field mesh
    // whose silhouette, surface detail and (pre-baked) lighting come straight from the photograph.
    const PX = 0.00062, CX = 385, CY = 210; // metres per photo pixel; photo point that lands on the plate centre
    const photoImg = new Image();
    photoImg.onerror = () => photoReady();
    photoImg.onload = () => {
      const W0 = photoImg.width, H0 = photoImg.height;
      const pc = mkCanvas(W0, H0), g0 = pc.getContext('2d'); g0.drawImage(photoImg, 0, 0);
      const D = g0.getImageData(0, 0, W0, H0).data;
      const rgb = (x, y) => { const k = (y * W0 + x) * 4; return [D[k] / 255, D[k + 1] / 255, D[k + 2] / 255]; };
      const isChicken = (x, y) => { const [r, g, b] = rgb(x, y), l = 0.3 * r + 0.59 * g + 0.11 * b; return (l > 0.45 && !(g > r + 0.02 && g > b + 0.02)) || (r > g + 0.09 && r > 0.22 && r > b + 0.1); };
      const isPlate = (x, y) => { const [r, g, b] = rgb(x, y); return b >= g - 0.012 && 0.3 * r + 0.59 * g + 0.11 * b < 0.33; };
      const onPlate = (x, y) => Math.hypot((x - CX) * PX, (y - CY) * PX) < 0.1; // keep food inside the plate's flat well
      const isGreen = (x, y) => { const [r, g, b] = rgb(x, y); return onPlate(x, y) && !isPlate(x, y) && !isChicken(x, y) && 0.3 * r + 0.59 * g + 0.11 * b > 0.1; };
      const photoTex = new T.CanvasTexture(pc); photoTex.colorSpace = T.SRGBColorSpace; photoTex.anisotropy = ANISO; photoTex.wrapS = photoTex.wrapT = T.ClampToEdgeWrapping;
      const LUM = new Float32Array(W0 * H0); for (let i = 0; i < W0 * H0; i++) LUM[i] = (0.3 * D[i * 4] + 0.59 * D[i * 4 + 1] + 0.11 * D[i * 4 + 2]) / 255;
      const photoN = tx(normalCanvas(LUM, W0, H0, 2.5)); photoN.wrapS = photoN.wrapT = T.ClampToEdgeWrapping;
      const relief = (x0, y0, x1, y1, maskFn, hMax, dMax, opts) => {
        const st = opts.stride || 1, w = Math.floor((x1 - x0) / st) + 1, h = Math.floor((y1 - y0) / st) + 1, M = new Uint8Array(w * h);
        const X = (i) => x0 + i * st, Y = (j) => y0 + j * st;
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) M[j * w + i] = X(i) > 3 && Y(j) > 3 && X(i) < W0 - 4 && Y(j) < H0 - 4 && maskFn(X(i), Y(j)) ? 1 : 0;
        // connected components: keep the largest (one chicken piece) or drop specks (salt flakes)
        const lab = new Int32Array(w * h).fill(-1), sizes = [];
        for (let s = 0; s < w * h; s++) { if (!M[s] || lab[s] >= 0) continue; const id = sizes.length, q = [s]; lab[s] = id; let n = 0; while (q.length) { const c = q.pop(); n++; const ci = c % w, cj = (c - ci) / w; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const ni = ci + di, nj = cj + dj; if (ni < 0 || nj < 0 || ni >= w || nj >= h) continue; const nk = nj * w + ni; if (M[nk] && lab[nk] < 0) { lab[nk] = id; q.push(nk); } } } sizes.push(n); }
        const big = sizes.indexOf(Math.max(...sizes));
        for (let s = 0; s < w * h; s++) if (M[s]) M[s] = opts.largest ? (lab[s] === big ? 1 : 0) : sizes[lab[s]] >= (opts.minSize || 20) ? 1 : 0;
        // smooth the silhouette (two box blurs + threshold) so outlines are clean instead of pixel-ragged
        for (let pass = 0; pass < 2; pass++) { const F = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s2 = 0, n2 = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ni = i + di, nj = j + dj; if (ni >= 0 && nj >= 0 && ni < w && nj < h) { s2 += M[nj * w + ni]; n2++; } } F[j * w + i] = s2 / n2; } for (let s2 = 0; s2 < w * h; s2++) M[s2] = F[s2] > 0.5 ? 1 : 0; }
        // a soft copy of the mask: its 0.5 level is a smooth outline the rim vertices are moved onto (below)
        let G = Float32Array.from(M);
        for (let pass = 0; pass < 2; pass++) { const F = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { let s2 = 0, n2 = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ni = i + di, nj = j + dj; if (ni >= 0 && nj >= 0 && ni < w && nj < h) { s2 += G[nj * w + ni]; n2++; } } F[j * w + i] = s2 / n2; } G = F; }
        let cxs = 0, cys = 0, cn = 0; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (M[j * w + i]) { cxs += i; cys += j; cn++; }
        const ccx = cn ? cxs / cn : w / 2, ccy = cn ? cys / cn : h / 2;
        // chamfer distance to the outside (in photo pixels)
        const Dt = new Float32Array(w * h); for (let s = 0; s < w * h; s++) Dt[s] = M[s] ? 1e6 : 0;
        for (let pass = 0; pass < 2; pass++) for (let jj = 0; jj < h; jj++) for (let ii = 0; ii < w; ii++) {
          const j = pass ? h - 1 - jj : jj, i = pass ? w - 1 - ii : ii, s = j * w + i; if (!M[s]) continue;
          const dj = pass ? 1 : -1, di = pass ? 1 : -1;
          const cand = [[i + di, j, 1], [i, j + dj, 1], [i + di, j + dj, 1.414], [i - di, j + dj, 1.414]];
          for (const [ni, nj, c] of cand) { const v = ni < 0 || nj < 0 || ni >= w || nj >= h ? 0 : Dt[nj * w + ni]; if (v + c * st < Dt[s]) Dt[s] = v + c * st; }
        }
        // the chamfer distance is octagonal and steps from pixel to pixel; two blurs inside the mask round the domes off
        for (let pass = 0; pass < 2; pass++) { const F = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const s0 = j * w + i; if (!M[s0]) continue; let s2 = 0, n2 = 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const ni = i + di, nj = j + dj; if (ni >= 0 && nj >= 0 && ni < w && nj < h) { s2 += Dt[nj * w + ni]; n2++; } } F[s0] = s2 / n2; } Dt.set(F); }
        // geometry: a vertex per grid point; cells touching the mask are kept so the edges slope down to the plate.
        // The rim vertices (just outside the mask) slide onto the soft mask's 0.5 level, so outlines are smooth curves
        // instead of pixel stairs. The texture is read a little further in (inset, along the same direction, without
        // rounding), so the rim shows the food's own colour, not the plate's, and no stripes of repeated pixels
        const pos = new Float32Array(w * h * 3), uv = new Float32Array(w * h * 2), idx = [];
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
          const s = j * w + i, i0 = Math.max(0, i - 1), i1 = Math.min(w - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(h - 1, j + 1);
          const gx = (G[j * w + i1] - G[j * w + i0]) / (i1 - i0), gy = (G[j1 * w + i] - G[j0 * w + i]) / (j1 - j0), gl = Math.hypot(gx, gy);
          let fi = i, fj = j;
          if (!M[s] && gl > 1e-3) { const t = Math.min(1.2, Math.max(0, (0.5 - G[s]) / gl)); fi += (gx / gl) * t; fj += (gy / gl) * t; }
          let dx, dy; if (gl > 0.02) { dx = gx / gl; dy = gy / gl; } else { const dd = Math.hypot(ccx - i, ccy - j) || 1; dx = (ccx - i) / dd; dy = (ccy - j) / dd; }
          const inset = Math.max(0, (opts.inset || 0) - (M[s] ? Dt[s] / st : 0));
          const ux = Math.max(0, Math.min(w - 1, fi + dx * inset)), uy = Math.max(0, Math.min(h - 1, fj + dy * inset));
          const t2 = Math.min(1, Dt[s] / dMax), lum = LUM[Y(Math.round(uy)) * W0 + X(Math.round(ux))];
          const hh = M[s] ? hMax * Math.sqrt(1 - (1 - t2) ** 2) + (opts.detail || 0) * (lum - 0.4) * t2 : 0;
          pos.set([(x0 + fi * st - CX) * PX, Y0 + 0.0004 + Math.max(0, hh), (y0 + fj * st - CY) * PX], s * 3);
          uv.set([(x0 + ux * st + 0.5) / W0, 1 - (y0 + uy * st + 0.5) / H0], s * 2);
        }
        for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i, b = a + 1, c = a + w, d = c + 1; if (M[a] || M[b] || M[c] || M[d]) idx.push(a, c, b, b, c, d); }
        const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
        return geo;
      };
      const foodPhoto = (o) => phys(Object.assign({ color: '#b8b8b8', map: photoTex, emissive: '#ffffff', emissiveMap: photoTex, emissiveIntensity: 0.42, roughness: 0.5, normalMap: photoN, normalScale: new T.Vector2(0.7, 0.7), clearcoat: 0.45, clearcoatRoughness: 0.3 }, o));
      // the seven whole chicken pieces in the photo (crop rectangles in photo pixels)
      const crops = [[330, 30, 438, 110, 0.013], [438, 46, 548, 150, 0.014], [236, 80, 382, 160, 0.012], [180, 146, 268, 276, 0.013], [360, 143, 454, 242, 0.014], [464, 202, 574, 296, 0.013], [310, 290, 426, 374, 0.011]];
      const chickenGeos = crops.map(([x0, y0, x1, y1, hm]) => relief(x0, y0, x1, y1, isChicken, hm * 0.85, 30, { largest: true, detail: 0.0015, inset: 1.5 })); // gentle domes: the photo already carries the rounded shading
      mk(T.BufferGeometryUtils.mergeGeometries(chickenGeos), foodPhoto({}), 0, 0, 0, dishSpin);
      // the sautéed greens: thin relief with stems standing a little proud of the leaves, oily and glossy
      const greens = relief(200, 112, 584, 389, isGreen, 0.005, 6, { stride: 1, minSize: 56, detail: 0.004, inset: 1 });
      mk(greens, foodPhoto({ roughness: 0.42, clearcoat: 0.75, clearcoatRoughness: 0.15, emissiveIntensity: 0.36 }), 0, 0, 0, dishSpin);
      applyDissolve(dishSpin, dishDis, dishY, dishH);
      shadowDirty = true;
      photoReady();
    };
    photoImg.src = 'img/recipe-chicken-spinach.jpg';
    const specksTop = [];
    // sea-salt flakes and cracked pepper on the food and plate
    const salt = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), phys({ color: '#ffffff', roughness: 0.15, transmission: 0.4, thickness: 0.001, clearcoat: 1 }), 70);
    const pepper = new T.InstancedMesh(new T.DodecahedronGeometry(1, 0), std('#1a1410', 0.7), 90);
    const mm = new T.Matrix4(), qq = new T.Quaternion(), ee = new T.Euler();
    const spot = (i) => (i < specksTop.length ? specksTop[i].clone() : (() => { const a = rand() * 6.28, r = 0.03 + rand() * 0.08; return new V3(Math.cos(a) * r, Y0 + 0.0008, Math.sin(a) * r); })());
    for (let i = 0; i < 70; i++) { qq.setFromEuler(ee.set(rand() * 3, rand() * 3, rand() * 3)); mm.compose(spot(Math.floor(rand() * (specksTop.length + 40))), qq, new V3(0.0012 + rand() * 0.0016, 0.0005, 0.001 + rand() * 0.0014)); salt.setMatrixAt(i, mm); }
    for (let i = 0; i < 90; i++) { qq.setFromEuler(ee.set(rand() * 3, rand() * 3, rand() * 3)); const s = 0.0005 + rand() * 0.0007; mm.compose(spot(Math.floor(rand() * (specksTop.length + 30))), qq, new V3(s, s, s)); pepper.setMatrixAt(i, mm); }
    dishSpin.add(salt, pepper);
  }
  // food-photography lighting for the dish: a soft warm key with shadows and a back rim that makes the oil glisten
  const dishKey = new T.SpotLight('#fff2de', 0, 1.6, 0.38, 0.95, 1.2); dishKey.castShadow = true; dishKey.shadow.mapSize.set(1024, 1024); dishKey.shadow.radius = 4; dishKey.shadow.blurSamples = 12; dishKey.shadow.bias = -0.0004; dishKey.shadow.camera.near = 0.1; dishKey.shadow.camera.far = 1.6;
  const dishRim = new T.SpotLight('#ffd8a8', 0, 1.6, 0.45, 1, 1.2);
  scene.add(dishKey, dishKey.target, dishRim, dishRim.target);
  dish.visible = false;
  // ---- dissolve: an organic, height-swept reveal with a very thin warm edge, applied to the two ingredients
  // (dissolving out, top first) and to the dish (building up, bottom first). Uses discard, so it works on every material.
  const prodDis = { value: 0 }, dishDis = { value: 1 };
  const prodY = { value: 0 }, prodH = { value: 0.1 }, dishY = { value: 0 }, dishH = { value: 0.14 }; // per-object wipe range
  const DIS_GLSL = `
    uniform float uDis; uniform float uDisY0; uniform float uDisH;
    varying vec3 vDisPos;
    float dHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float dNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(dHash(i), dHash(i + vec3(1, 0, 0)), f.x), mix(dHash(i + vec3(0, 1, 0)), dHash(i + vec3(1, 1, 0)), f.x), f.y),
                 mix(mix(dHash(i + vec3(0, 0, 1)), dHash(i + vec3(1, 0, 1)), f.x), mix(dHash(i + vec3(0, 1, 1)), dHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`;
  const applyDissolve = (root, uni, y0, hh) => root.traverse((o) => {
    if (!o.isMesh) return;
    (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
      if (!m || m.userData.dis) return;
      m.userData.dis = true;
      // the key must tell materials apart by their own shader patch: three's default key is the current onBeforeCompile's
      // text, which after this would be the same for all of them (one program shared, another material's patch and all)
      const prev = m.onBeforeCompile, own = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey.bind(m) : null;
      const prevText = prev ? prev.toString() : '', prevKey = own || (() => prevText);
      m.onBeforeCompile = (sh, r) => {
        if (prev) prev(sh, r);
        sh.uniforms.uDis = uni; sh.uniforms.uDisY0 = y0; sh.uniforms.uDisH = hh;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDisPos;')
          .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 dp = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\ndp = instanceMatrix * dp;\n#endif\nvDisPos = (modelMatrix * dp).xyz; }');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + DIS_GLSL)
          .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
            float disH = clamp((vDisPos.y - uDisY0) / uDisH, 0.0, 1.0);
            float disKey = 0.35 * (0.7 * dNoise(vDisPos * 30.0) + 0.3 * dNoise(vDisPos * 90.0)) + 0.65 * (1.0 - disH);
            if (uDis > 0.0005 && disKey < uDis * 1.02) discard;
            float disEdge = (uDis > 0.0005 && uDis < 0.995) ? 1.0 - smoothstep(0.0, 0.018, disKey - uDis * 1.02) : 0.0;`);
        if (sh.fragmentShader.includes('#include <emissivemap_fragment>'))
          sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.74, 0.46) * disEdge * 0.9;');
      };
      m.customProgramCacheKey = () => prevKey() + '|dis';
      m.needsUpdate = true;
    });
  });
  applyDissolve(dishSpin, dishDis, dishY, dishH);

  // steam rising from the plated dish
  const steam = [];
  for (let i = 0; i < 12; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: mistTexEarly(), color: '#ffffff', transparent: true, opacity: 0, depthWrite: false })); scene.add(s); fx.push(s); steam.push({ s, ph: rand(), x: (rand() - 0.5) * 0.08, z: (rand() - 0.5) * 0.08 }); }

  const bowlG = new T.Group(); bowlG.position.set(1.42, 0.932, -0.05); scene.add(bowlG);
  B.apple(bowlG, 4, [[0.048, 0, 0.004, 0.25, 0], [-0.024, 0.042, 0.004, -0.2, 0.15], [-0.024, -0.042, 0.004, 0, -0.25], [0.004, 0, 0.06, 0.35, 0.3]]);

  // ------------------------------------------------------------------ atmosphere
  // dust in the lamp light and in the moon beam: drift is computed in the vertex shader (no per-frame CPU work or upload)
  const MOTE_U = { moteDepth: { value: null }, moteRes: { value: new T.Vector2(1, 1) }, moteDepthOn: { value: 0 } }, MOTE_L = 8;
  const motesMat = new T.ShaderMaterial({
    uniforms: { map: { value: glowTex }, color: { value: new T.Color(1.6, 1.3, 1.0) }, opacity: { value: 0.6 }, time: { value: 0 }, scale: { value: 450 }, size: { value: 0.01 }, boxMin: { value: new V3() }, boxSize: { value: new V3(1, 1, 1) } },
    // a mote that drifts right up to the camera (some shots pass through the dust) fades out and is dropped:
    // size / depth would otherwise blow up into a screen-sized point (or divide by zero) and smear the frame
    vertexShader: `uniform float time, scale, size; uniform vec3 boxMin, boxSize; attribute vec3 vel; attribute float seed; varying float vFade;
      void main() { vec3 p = boxMin + mod(position - boxMin + vel * time, boxSize); p.y += sin(time + seed * 6.283) * 0.003;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); float d = -mv.z; vFade = smoothstep(0.3, 0.6, d);
        gl_PointSize = vFade > 0.0 ? min(size * scale / d, scale * 0.04) : 0.0;
        gl_Position = vFade > 0.0 ? projectionMatrix * mv : vec4(2.0, 2.0, 2.0, 1.0); }`,
    // with temporal anti-aliasing the motes are drawn after it (a mote a few pixels wide that moves every frame would be
    // averaged away): they are then tested against the scene's depth here, since that pass has no depth buffer of its own
    fragmentShader: `uniform sampler2D map, moteDepth; uniform vec3 color; uniform float opacity, moteDepthOn; uniform vec2 moteRes; varying float vFade;
      void main() {
        if (moteDepthOn > 0.5 && gl_FragCoord.z > texture2D(moteDepth, gl_FragCoord.xy / moteRes).r) discard;
        vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(color * t.rgb, t.a * opacity * vFade); }`,
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  });
  const moteCloud = (n, place, bmin, bsize) => {
    const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3), seed = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos.set(place(), i * 3); vel.set([(rand() - 0.5) * 0.02, (rand() - 0.5) * 0.01, (rand() - 0.5) * 0.02], i * 3); seed[i] = rand(); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('vel', new T.BufferAttribute(vel, 3)); g.setAttribute('seed', new T.BufferAttribute(seed, 1));
    const m = motesMat.clone(); m.uniforms.boxMin.value.copy(bmin); m.uniforms.boxSize.value.copy(bsize); Object.assign(m.uniforms, MOTE_U); // shared, not cloned
    const pts = new T.Points(g, m); pts.frustumCulled = false; scene.add(pts); fx.push(pts); return pts;
  };
  const beamA = winP.clone().addScaledVector(moonDir, -0.2), beamB = winP.clone().addScaledVector(moonDir, 2.6);
  const bMin = beamA.clone().min(beamB).subScalar(0.6), bSize = beamA.clone().max(beamB).addScalar(0.6).sub(bMin);
  const motes = [
    moteCloud(227, () => [lampX - 0.6 + rand() * 1.1, 0.95 + rand() * 1.2, -0.3 + rand() * 0.8], new V3(lampX - 0.65, 0.95, -0.3), new V3(1.2, 1.2, 0.8)),
    moteCloud(113, () => { const s = rand() * 2.6; return [winP.x + moonDir.x * s + (rand() - 0.5) * 0.9, winP.y + moonDir.y * s + (rand() - 0.5) * 0.9, winP.z + moonDir.z * s + (rand() - 0.5) * 0.9]; }, bMin, bSize),
  ];
  const mistTex = draw(128, 128, (g, w) => { const gr = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); gr.addColorStop(0, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, w); });
  const mist = [];
  for (let i = 0; i < 36; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: mistTex, color: '#e9f4ff', transparent: true, opacity: 0, depthWrite: false })); scene.add(s); fx.push(s); mist.push({ s, life: rand() * 5, max: 4 + rand() * 2, v: new V3() }); }
  const spawnMist = (m) => { m.life = 0; m.max = 3.5 + rand() * 2.5; m.s.position.set((rand() - 0.5) * 0.55, 0.12 + rand() * 0.25, 0.32); m.v.set((rand() - 0.5) * 0.06, -0.015 - rand() * 0.01, 0.1 + rand() * 0.12); };

  // ------------------------------------------------------------------ phone with the real screens
  const phone = new T.Group(); phone.position.set(...PH); scene.add(phone);
  const rr = (w, h, r) => { const s = new T.Shape(), x = -w / 2, y = -h / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; };
  const flat = (w, h, r) => { const geo = new T.ShapeGeometry(rr(w, h, r), 12); const p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + w / 2) / w, (p.getY(i) + h / 2) / h); return geo; };
  // a current phone: thin even bezels around an edge-to-edge display, large continuous corners, a frame rounded
  // towards front and back. No Dynamic Island: it covered the top of the app screens
  const PW = 0.358, BZ = 0.014, SW = PW - 2 * BZ, SH = SW / (780 / 1688), PHh = SH + 2 * BZ, SY = 0, SR = 0.048, PCR = SR + BZ, PD = 0.04;
  const phoneGeo = (() => {
    const bs = 0.007, bt = 0.011, g = new T.ExtrudeGeometry(rr(PW - 2 * bs, PHh - 2 * bs, PCR - bs), { depth: PD - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: bs, bevelSegments: 8, curveSegments: 24 });
    g.translate(0, 0, -(PD - 2 * bt) / 2);
    const p = g.attributes.position, uv = g.attributes.uv; // brushed grain runs along the long side all the way round
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + PW / 2) / PW, (p.getY(i) + PHh / 2) / PHh);
    g.computeVertexNormals(); return g;
  })();
  const phoneBody = mk(phoneGeo, phys({ color: '#5a5f5c', metalness: 0.92, roughness: 1, roughnessMap: brushed, clearcoat: 0.3, clearcoatRoughness: 0.4, envMapIntensity: 0.7 }), 0, 0, 0, phone);
  mk(flat(PW - 0.01, PHh - 0.01, PCR - 0.005), std('#030404', 0.2), 0, 0, PD / 2 + 0.0002, phone, false);
  // the display: black glass that reflects the room, emitting light only where pixels are lit (emissive map),
  // so dark text and dark UI stay dark instead of the whole panel glowing
  const scrMats = [0, 1].map(() => new T.MeshStandardMaterial({ color: '#020303', roughness: 0.12, metalness: 0, emissive: '#ffffff', emissiveIntensity: 0.72, transparent: true, opacity: 1, envMapIntensity: 0.12 }));
  const scrMesh = mk(flat(SW, SH, SR), scrMats[0], 0, SY, PD / 2 + 0.0006, phone, false);
  mk(flat(SW, SH, SR), scrMats[1], 0, SY, PD / 2 + 0.0008, phone, false);
  scrMats[1].opacity = 0;
  mk(flat(PW - 0.01, PHh - 0.01, PCR - 0.005), phys({ color: '#ffffff', roughness: 1, roughnessMap: smudgeR, metalness: 0, transparent: true, opacity: 0.04, clearcoat: 1, clearcoatRoughness: 0.4, clearcoatRoughnessMap: smudgeR, envMapIntensity: 0.6, depthWrite: false }), 0, 0, PD / 2 + 0.0012, phone, false);
  [[0.13, 0.09], [0.07, 0.06], [-0.01, 0.06]].forEach(([y, l], i) => mk(RB(0.006, l, 0.012, 0.003), chrome, i ? -PW / 2 - 0.0015 : PW / 2 + 0.0015, y + 0.05, 0, phone));
  const halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: '#5fae7d', transparent: true, opacity: 0.025, blending: T.AdditiveBlending, depthWrite: false }));
  halo.scale.set(1.5, 1.9, 1); halo.position.z = -0.12; phone.add(halo); fx.push(halo);
  const screenTex = SCREENS.map(([id]) => { let done; pending.push(new Promise((r) => (done = r))); const t2 = loadTex(`img/screen-${id}.jpg`, done); t2.colorSpace = T.SRGBColorSpace; t2.anisotropy = ANISO; return t2; });
  scrMats[0].emissiveMap = screenTex[0]; scrMats[0].needsUpdate = true;
  let shownScreen = 0, fade = 1;
  phone.scale.setScalar(0.001); phone.visible = false;



  // ---- the live prototype on the phone. Where the web build of the app sits next to this page (GitHub Pages:
  // /Frugio/ and /Frugio/app/), the phone shows the real app in an iframe laid exactly over its screen with a CSS 3D
  // transform (CSS3DRenderer), so it stays fully interactive. A browser cannot paint a live page into a WebGL
  // texture, so this layer sits on top of the canvas; it only appears in the prototype chapter while the phone holds
  // still, and crossfades with the screenshots. Elsewhere (e.g. the claude.ai preview) the screenshots remain.
  const PROTO_CH = (ctx.CH || []).findIndex((c) => c.id === 'prototyp');
  const LIVE_PATHS = { home: '/', fridge: '/inventory', review: '/capture/photo', voice: '/voice', recipes: '/recipes' };
  const LIVE_W = 390, LIVE_H = Math.round(LIVE_W * SH / SW);
  const live = { state: 'off', k: 0, el: null, box: null, frame: null, css: null, obj: null, scene: null, sent: -1, m: new T.Matrix4().makeScale(SW / LIVE_W, SW / LIVE_W, 1).setPosition(0, 0, 0.0004) };
  const liveBase = (() => { try { return new URL('app/', location.href.split('#')[0].split('?')[0].replace(/[^/]*$/, '')); } catch (e) { return null; } })();
  if (liveBase && T.CSS3DRenderer && PROTO_CH >= 0 && /^https?:$/.test(location.protocol) && !/[?&]live=0/.test(location.search) && (!SNAP || /[?&]live=1/.test(location.search))) {
    live.probe = fetch(liveBase.href, { method: 'HEAD', cache: 'no-store' }).then((r) => { if (r.ok && /html/.test(r.headers.get('content-type') || '')) live.state = 'available'; }).catch(() => { /* no app next to this page */ });
  }
  // a fresh query string each start: neither the browser cache nor the CDN holds a stale copy of that URL (right after
  // a deploy, a cached index.html asks for app bundles that no longer exist and the frame stays white)
  const liveSrc = () => liveBase.href + '?embed=1&r=' + Date.now().toString(36);
  // Watchdog: an app that does not answer within LIVE_BOOT ms after a (re)start is started again, up to LIVE_TRIES
  // times in a row; one that stops answering while running (crashed, white) is restarted too. Meanwhile, and if it
  // never comes, the phone keeps showing its screenshots.
  const LIVE_BOOT = 12000, LIVE_LOST = 7000, LIVE_TRIES = 4;
  function restartLive(why) {
    const was = live.state === 'ready';
    live.state = 'loading'; live.sent = -1; live.loadT = performance.now(); live.pinged = 0;
    document.body.classList.remove('live-ok');
    live.frame.src = liveSrc();
    if (was && ctx.onLive) ctx.onLive('lost', why);
  }
  // on its own timer: the frame loop pauses while the still image is finished
  function watchLive() {
    const nowL = performance.now(), ping = () => { live.pinged = nowL; try { live.frame.contentWindow.postMessage({ type: 'frugio:hello' }, location.origin); } catch (e) { /* not loaded yet */ } };
    if (live.state === 'loading') { ping(); if (nowL - live.loadT > LIVE_BOOT && live.tries < LIVE_TRIES) { live.tries++; restartLive('boot'); } }
    else if (live.state === 'ready') { if (nowL - (live.pinged || 0) > 1900) ping(); if (nowL - (live.pong || nowL) > LIVE_LOST) restartLive('lost'); }
  }
  function buildLive() {
    live.state = 'loading'; live.loadT = performance.now(); live.tries = 0;
    live.css = new T.CSS3DRenderer(); live.el = live.css.domElement; live.el.id = 'live';
    Object.assign(live.el.style, { position: 'fixed', left: 0, top: 0, zIndex: 2, pointerEvents: 'none', visibility: 'hidden' });
    // The layer is far larger than the window once laid out in 3D, so with overflow:hidden it is a scroll container:
    // a focus or scrollIntoView inside the app (more likely after a resize, when the phone reaches past the window
    // edge) scrolled it, and the app then sat offset from the phone for good. overflow:clip cannot be scrolled at all;
    // where it is unknown, any scroll is undone at once.
    live.el.style.overflow = 'clip';
    live.el.addEventListener('scroll', () => { live.el.scrollTop = 0; live.el.scrollLeft = 0; });
    document.body.appendChild(live.el); live.css.setSize(innerWidth, innerHeight);
    const box = live.box = document.createElement('div');
    Object.assign(box.style, { width: LIVE_W + 'px', height: LIVE_H + 'px', borderRadius: Math.round((SR / SW) * LIVE_W) + 'px', overflow: 'hidden', background: '#f7f5ef', opacity: 0 });
    const frame = live.frame = document.createElement('iframe');
    frame.src = liveSrc(); frame.title = 'Frugio Prototyp (live)'; frame.setAttribute('allow', 'microphone; camera; autoplay');
    Object.assign(frame.style, { width: '100%', height: '100%', border: 0, display: 'block', background: '#f7f5ef' });
    // a touch of dimming, like the screen in the scene, so the live app does not glow brighter than its surroundings
    const dim = document.createElement('div'); Object.assign(dim.style, { position: 'absolute', inset: 0, background: 'rgba(0,0,0,.06)', pointerEvents: 'none' });
    box.style.position = 'relative'; box.append(frame, dim);
    live.obj = new T.CSS3DObject(box); live.obj.matrixAutoUpdate = false;
    live.scene = new T.Scene(); live.scene.matrixWorldAutoUpdate = false; live.scene.add(live.obj);
    live.css.render(live.scene, cam); // puts the iframe into the page (hidden), so the app starts loading now
    setInterval(watchLive, 1000);
    addEventListener('resize', () => live.css.setSize(innerWidth, innerHeight));
  }
  // back from a background tab nothing is overdue: the app had no chance to answer meanwhile
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { live.loadT = live.pong = performance.now(); } });
  addEventListener('message', (e) => {
    if (e.origin !== location.origin || !live.frame || e.source !== live.frame.contentWindow) return;
    const d = e.data || {};
    if (d.type === 'frugio:ready') live.pong = performance.now(); // every answer, also to the watchdog's pings
    if (d.type === 'frugio:ready' && live.state !== 'ready') { live.state = 'ready'; live.sent = -1; live.tries = 0; document.body.classList.add('live-ok'); if (ctx.onLive) ctx.onLive('ready'); }
    // keys pressed inside the app still step through the presentation
    else if (d.type === 'frugio:key' && typeof d.key === 'string') document.dispatchEvent(new KeyboardEvent('keydown', { key: d.key, bubbles: true }));
  });
  function updateLive(dt) {
    if (live.state === 'available' && S.ch >= PROTO_CH - 2 && S.ch <= PROTO_CH + 1) buildLive(); // load shortly before it is needed
    if (!live.el) return;
    // ask until the app answers (it answers once the demo account is signed in)
    const want = live.state === 'ready' && S.ch === PROTO_CH && C.phone > 0.97 && (C.veilV || 0) < 0.05;
    live.k = damp(live.k, want ? 1 : 0, want ? 3 : 8, dt); if (!want && live.k < 0.01) live.k = 0;
    if (want && live.sent !== S.screen) {
      const id = (SCREENS[S.screen] || [])[0];
      if (LIVE_PATHS[id]) { live.path = LIVE_PATHS[id]; live.frame.contentWindow.postMessage({ type: 'frugio:navigate', path: live.path }, location.origin); if (ctx.onLive) ctx.onLive('nav', live.path); }
      live.sent = S.screen;
    }
    // hidden, not display:none: the app stays laid out at its size, so showing it is a paint and not a relayout
    // style writes only on change, and the layout read (scroll) before them, so it never forces a fresh layout
    const vis = live.k > 0 ? '' : 'hidden'; if (live.vis !== vis) { live.vis = vis; live.el.style.visibility = vis; }
    if (!live.k) return;
    if (live.el.scrollTop || live.el.scrollLeft) { live.el.scrollTop = 0; live.el.scrollLeft = 0; }
    const op = live.k.toFixed(3); if (live.op !== op) { live.op = op; live.box.style.opacity = op; }
    const pe = live.k > 0.9 ? 'auto' : 'none'; if (live.pe !== pe) { live.pe = pe; live.box.style.pointerEvents = pe; }
    { const sz = live.css.getSize(); if (sz.width !== innerWidth || sz.height !== innerHeight) live.css.setSize(innerWidth, innerHeight); } // a resize missed while hidden
    live.obj.matrixWorld.multiplyMatrices(scrMesh.matrixWorld, live.m);
    live.css.render(live.scene, cam);
  }

  // ------------------------------------------------------------------ the purchase: receipt, scan, review, put away
  // Chapters «Foto» and «Prüfen» play the app's core flow in the kitchen: the receipt lies on the worktop, the phone
  // photographs it (its screen shows the viewfinder and the scan), the recognised products rise out of the receipt and
  // hover above the worktop, and once the review is saved they are put away: chilled goods into the fridge, the rest
  // into the pantry corner at the back of the worktop. Products deleted in the review shrink away.
  const RECEIPT = ctx.RECEIPT || [], PURCHASE = ctx.PURCHASE || [];
  const RCPT = new V3(0.95, 0.921, 0.04), RCPT_W = 0.12, RCPT_L = 0.27, RCPT_ROT = 0.1;
  const RC_W = 512, RC_H = Math.round(RC_W * RCPT_L / RCPT_W);
  const rcCanvas = mkCanvas(RC_W, RC_H), rcTex = new T.CanvasTexture(rcCanvas); rcTex.colorSpace = T.SRGBColorSpace; rcTex.anisotropy = ANISO;
  const scanLines = []; // vertical position of each item line on the receipt (0 = top, 1 = bottom), for the JSON stream
  const MONO = "'JetBrains Mono', ui-monospace, monospace";
  function drawReceipt(state) {
    const c = rcCanvas.getContext('2d'), w = RC_W, h = RC_H, pad = 30;
    let rs = 4711; const prand = () => (rs = (rs * 16807) % 2147483647) / 2147483647; // same tear and barcode on every redraw
    c.clearRect(0, 0, w, h);
    // paper with a torn lower edge (the alpha cut-out does the tearing)
    const tear = h - 26;
    c.fillStyle = '#f6f3ea'; c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, tear);
    for (let x = w; x >= 0; x -= 16) c.lineTo(x - 8, tear + ((x / 16) % 2 ? 14 : 0) + (prand() - 0.5) * 6);
    c.lineTo(0, tear); c.closePath(); c.fill();
    const sh = c.createLinearGradient(0, 0, w, 0); sh.addColorStop(0, 'rgba(0,0,0,.05)'); sh.addColorStop(0.12, 'rgba(0,0,0,0)'); sh.addColorStop(0.88, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.06)');
    c.globalCompositeOperation = 'source-atop'; c.fillStyle = sh; c.fillRect(0, 0, w, h); c.globalCompositeOperation = 'source-over';
    const ink = '#2b2823', mid = (txt, y, f) => { c.font = f; c.fillStyle = ink; c.textAlign = 'center'; c.fillText(txt, w / 2, y); c.textAlign = 'left'; };
    const row = (l, r, y, f, col = ink) => { c.font = f; c.fillStyle = col; c.textAlign = 'left'; c.fillText(l, pad, y); c.textAlign = 'right'; c.fillText(r, w - pad, y); c.textAlign = 'left'; };
    const hr = (y) => { c.strokeStyle = '#8e877a'; c.setLineDash([7, 6]); c.lineWidth = 2; c.beginPath(); c.moveTo(pad, y); c.lineTo(w - pad, y); c.stroke(); c.setLineDash([]); };
    mid('QUARTIERLADEN SONNENBERG', 62, `700 24px ${MONO}`);
    mid('Musterstrasse 1 · 8000 Zürich', 96, `500 19px ${MONO}`);
    mid('Mo 30.11.2026 17:42 · Kasse 2', 126, `500 19px ${MONO}`);
    hr(152);
    const f = `500 21px ${MONO}`, LH = 44;
    let y = 196;
    scanLines.length = 0;
    RECEIPT.forEach((r, i) => {
      const st = state ? state[i] : 0;
      if (st === 1) { c.fillStyle = 'rgba(46,107,70,.17)'; c.fillRect(pad - 8, y - 29, w - 2 * pad + 16, 40); }
      row(r[0], r[1], y, f, st === 1 ? '#1d4a30' : st === 2 ? '#9c5500' : ink);
      if (st === 2) { c.strokeStyle = '#9c5500'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(pad, y - 8); c.lineTo(w - pad, y - 8); c.stroke(); }
      scanLines.push((y - 10) / h);
      y += LH;
    });
    hr(y - 14);
    row('TOTAL CHF', '23.36', y + 26, `700 24px ${MONO}`);
    row('Bar', '50.00', y + 62, f); row('Rückgeld', '26.64', y + 94, f);
    hr(y + 120);
    mid('Beispielbon, frei erfunden', y + 158, `500 17px ${MONO}`);
    mid('Danke für Ihren Einkauf', y + 186, `500 17px ${MONO}`);
    c.fillStyle = ink; for (let i = 0, x = 120; x < w - 120; i++) { const bw = 2 + Math.floor(prand() * 4); if (i % 2 === 0) c.fillRect(x, y + 210, bw, 56); x += bw + 2; }
    rcTex.needsUpdate = true;
  }
  drawReceipt(null);
  const rcG = new T.Group(); rcG.position.copy(RCPT); rcG.rotation.y = RCPT_ROT; scene.add(rcG);
  {
    // thermal paper: thin, a little shiny, curling up slightly at both ends where it was rolled
    const geo = displace(new T.PlaneGeometry(RCPT_W, RCPT_L, 6, 30).rotateX(-Math.PI / 2), (p) => {
      const e = Math.abs(p.z) / (RCPT_L / 2);
      p.y = 0.0006 + 0.009 * Math.pow(Math.max(0, e - 0.72) / 0.28, 2) + 0.0008 * Math.sin(p.z * 60) * (1 - e);
    });
    const m = mk(geo, std('#e6e1d6', 0.6, 0, { map: rcTex, alphaTest: 0.5, normalMap: paperN, normalScale: new T.Vector2(0.12, 0.12), side: T.DoubleSide }), 0, 0, 0, rcG, true);
    m.castShadow = false;
    contact(rcG, RCPT_W * 1.15, RCPT_L * 1.05, 0, 0.0004, 0, 0.35, true);
  }
  // the scan beam sweeping over the paper: a thin bright green line with a soft trail
  const beamTex = draw(64, 128, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.7, 'rgba(255,255,255,.28)'); gr.addColorStop(0.93, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); });
  const beam3 = new T.Mesh(new T.PlaneGeometry(RCPT_W * 1.2, 0.04).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: beamTex, color: new T.Color('#7fe0a2').multiplyScalar(2.2), transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }));
  beam3.position.y = 0.004; beam3.visible = false; rcG.add(beam3); fx.push(beam3);

  // the viewfinder on the phone's screen: the camera image of the receipt, the frame it found, the scan and a status
  const VF_W = 512, VF_H = Math.round(VF_W * 1688 / 780);
  const vfCanvas = mkCanvas(VF_W, VF_H), vfTex = new T.CanvasTexture(vfCanvas); vfTex.colorSpace = T.SRGBColorSpace; vfTex.anisotropy = ANISO;
  let vfKey = '';
  function drawViewfinder(p, st) {
    const key = `${p.toFixed(3)}|${st}|${S.scan ? S.scan.rev : 0}`;
    if (key === vfKey) return; vfKey = key;
    const c = vfCanvas.getContext('2d'), w = VF_W, h = VF_H;
    const bg = c.createRadialGradient(w * 0.55, h * 0.4, 40, w / 2, h / 2, h * 0.7); bg.addColorStop(0, '#d9d5cc'); bg.addColorStop(1, '#8f8b83');
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    const rw = w * 0.7, rh = rw * RC_H / RC_W, rx = (w - rw) / 2, ry = h * 0.47 - rh / 2;
    c.save(); c.translate(w / 2, h * 0.47); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 24; c.shadowOffsetY = 8;
    c.drawImage(rcCanvas, -rw / 2, -rh / 2, rw, rh); c.restore();
    // the frame the app found around the receipt
    const g = 16, L = 46; c.strokeStyle = '#5fae7d'; c.lineWidth = 7; c.lineCap = 'round';
    [[rx - g, ry - g, 1, 1], [rx + rw + g, ry - g, -1, 1], [rx - g, ry + rh + g, 1, -1], [rx + rw + g, ry + rh + g, -1, -1]].forEach(([x, y, sx, sy]) => { c.beginPath(); c.moveTo(x, y + sy * L); c.lineTo(x, y); c.lineTo(x + sx * L, y); c.stroke(); });
    if (p >= 0 && p <= 1) {
      const by = ry + p * rh, gr = c.createLinearGradient(0, by - 70, 0, by + 4);
      gr.addColorStop(0, 'rgba(95,174,125,0)'); gr.addColorStop(0.85, 'rgba(95,174,125,.4)'); gr.addColorStop(0.97, 'rgba(170,240,195,1)'); gr.addColorStop(1, 'rgba(95,174,125,0)');
      c.fillStyle = gr; c.fillRect(rx - 24, by - 70, rw + 48, 74);
    }
    // top bar and shutter
    c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(0, 0, w, 150);
    c.fillStyle = '#fff'; c.font = `700 30px ${FONT}`; c.textAlign = 'center'; c.fillText('Kassenbon fotografieren', w / 2, 118);
    c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(0, h - 210, w, 210);
    c.strokeStyle = '#fff'; c.lineWidth = 6; c.beginPath(); c.arc(w / 2, h - 105, 48, 0, 7); c.stroke();
    c.fillStyle = st === 'scan' ? '#5fae7d' : '#fff'; c.beginPath(); c.arc(w / 2, h - 105, 38, 0, 7); c.fill();
    // status pill above the shutter
    const msg = st === 'done' ? `${PURCHASE.length} Lebensmittel erkannt` : st === 'scan' ? 'Wird gelesen …' : 'Kassenbon ins Bild halten';
    c.font = `700 26px ${FONT}`; const tw = c.measureText(msg).width + 48;
    c.fillStyle = st === 'done' ? '#2e6b46' : 'rgba(20,28,24,.82)';
    c.beginPath(); c.roundRect ? c.roundRect(w / 2 - tw / 2, h - 290, tw, 52, 26) : c.rect(w / 2 - tw / 2, h - 290, tw, 52); c.fill();
    c.fillStyle = '#fff'; c.fillText(msg, w / 2, h - 255); c.textAlign = 'left';
    vfTex.needsUpdate = true;
  }
  drawViewfinder(-1, 'idle');
  let vfShown = false;
  // the phone while it photographs: smaller than in «Prototyp», held over the receipt, its screen turned up to the viewer
  // held flat about 20 cm over the receipt (camera down, screen up), turned like the paper, a little tilted towards the
  // viewer; real size (7.5 cm wide). From there its camera sees the whole receipt, upright, as on the screen.
  const SCAN_PH = new V3(RCPT.x, RCPT.y + 0.2, RCPT.z + 0.01), SCAN_ROT = [-1.36, RCPT_ROT, 0], SCAN_S = 0.21;
  phone.rotation.order = 'YXZ'; // tilt first, then turn about the vertical: the scan pose is a flat phone turned like the paper
  const phA = new V3(), phB = new V3();

  // ---- the purchased products: built like the ones in the fridge, each with a destination
  const spaghetti = (g) => {
    const lab = label(512, 256, (c, w, h) => {
      c.fillStyle = '#1f4f8f'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#f3c33b'; c.beginPath(); c.moveTo(0, h * 0.7); for (let x = 0; x <= w; x += 8) c.lineTo(x, h * 0.7 + Math.sin(x / 40) * 8); c.lineTo(w, h); c.lineTo(0, h); c.fill();
      c.fillStyle = '#fff'; c.font = `italic 800 64px Georgia, serif`; c.fillText('Spaghetti', 26, 104); c.font = `600 26px ${FONT}`; c.fillText('Hartweizengriess · 500 g', 30, 146);
      c.fillStyle = '#1f4f8f'; c.font = `700 24px ${FONT}`; c.fillText('Kochzeit 9 Min.', 30, 222);
    });
    const side = std('#1f4f8f', 0.5, 0, { normalMap: paperN, normalScale: new T.Vector2(0.2, 0.2) });
    const front = std('#ffffff', 0.5, 0, { map: lab, normalMap: paperN, normalScale: new T.Vector2(0.2, 0.2) });
    // a long cardboard box lying on its back, the printed face up
    mk(RB(0.27, 0.035, 0.075, 0.003), [side, side, front, side, side, side], 0, 0.0175, 0, g);
    return 0.04;
  };
  const BUY_BUILD = {
    hack: (g) => B.tray(g, 'hack'),
    yogurt2: (g) => { B.yogurt(g); const g2 = new T.Group(); g2.position.set(0.085, 0, 0.006); g.add(g2); return B.yogurt(g2); },
    milk: B.milk, carrots: B.carrots, apples: (g) => B.apple(g, 4), spaghetti,
  };
  // Where each product goes, [x, y, z, rotation about y] in world space (the fridge stands at the origin).
  // Shelves are 50 cm deep from z = -0.32 to their front trim at z = 0.18, so every spot keeps the whole footprint
  // behind the trim: the mince between the chicken and the salmon, the two yoghurts one behind the other in the gap
  // on the top shelf, the carrots next to the others on the crisper floor. The pantry corner is the back of the
  // worktop between the fruit bowl and the wall.
  const BUY_DEST = {
    hack: [0.01, SHELVES[1] + 0.004, 0.055, Math.PI / 2], yogurt2: [0.005, SHELVES[2] + 0.004, 0.0, Math.PI / 2],
    carrots: [-0.18, 0.105, 0.04, 0],
    milk: [0.6, 0.478, -0.14, 0.15], spaghetti: [0.84, 0.478, -0.18, 0.05], apples: [1.56, 0.92, -0.3, 0],
  };
  // Where it is set down after the scan: on the worktop, around the receipt, in reach of the fridge
  const BUY_UNPACK = {
    hack: [0.52, 0.1, 0.12], yogurt2: [0.75, 0.1, -0.1], carrots: [0.55, -0.2, 0.1], milk: [0.77, -0.21, 0.3],
    apples: [1.15, 0.1, 0], spaghetti: [1.13, -0.23, -0.06],
  };
  const buyItems = PURCHASE.map((p) => {
    const g = new T.Group(); const top = (BUY_BUILD[p.model] || B.milk)(g) || 0.08;
    const box = new T.Box3().setFromObject(g), size = box.getSize(new V3()), ctr = box.getCenter(new V3());
    // centre the group on its footprint so it turns about its middle
    g.children.forEach((o) => { o.position.x -= ctr.x; o.position.z -= ctr.z; });
    const blob = contact(g, size.x * 1.25 + 0.02, size.z * 1.25 + 0.02, 0, 0.001, 0, 0.45);
    const d = BUY_DEST[p.model] || [1.07, 0.92, -0.33, 0], u = BUY_UNPACK[p.model] || [0.6, 0, 0];
    g.visible = false; scene.add(g);
    return Object.assign(p, { g, blob, size, top, spot: new V3(u[0], 0.92, u[1]), spotRot: u[2], dest: new V3(d[0], d[1], d[2]), destRot: d[3], fridge: p.loc !== 'pantry', cab: p.model === 'milk' || p.model === 'spaghetti', keep: 1, anchor: new V3(0, top + 0.02, 0) });
  });
  // A path through the waypoints as one smooth curve (centripetal Catmull-Rom: no loops or overshoot at the
  // corners; collinear waypoints, like the last straight leg in onto a shelf, stay straight), walked by arc length.
  const DRAWER_OUT = 0.26;
  function makePath(pts) { return { pts, curve: new T.CatmullRomCurve3(pts, false, 'centripetal', 0.5) }; }
  function pathAt(P, u, out) { return P.curve.getPointAt(clamp(u, 0, 1), out); }
  // How a hand moves something across: quick to get going, then a long, soft slowing down into the place where it is
  // set (speed shaped like s^0.9 (1 - s)^1.9, peaking at about a third of the way), with no jolt at either end
  const TOSS = (() => { const n = 128, t = new Float32Array(n + 1); let acc = 0; for (let k = 1; k <= n; k++) { const x = (k - 0.5) / n; acc += Math.pow(x, 0.9) * Math.pow(1 - x, 1.9); t[k] = acc; } for (let k = 1; k <= n; k++) t[k] /= acc; return t; })();
  const toss = (x) => { if (x <= 0) return 0; if (x >= 1) return 1; const f = x * 128, k = Math.floor(f); return lerp(TOSS[k], TOSS[k + 1], f - k); };
  const glide = toss;
  buyItems.forEach((it) => {
    if (it.cab) {
      // up off the worktop and out in front of the cabinet, down past the worktop's edge, straight in onto the shelf
      const a = it.spot, d = it.dest;
      it.path = makePath([a.clone(), new V3(a.x, a.y + 0.05, a.z + 0.04), new V3(lerp(a.x, d.x, 0.3), 1.1, 0.5), new V3(d.x, d.y + 0.03, 0.56), new V3(d.x, d.y + 0.03, 0.44), new V3(d.x, d.y + 0.03, d.z + 0.08), d.clone()]);
      return;
    }
    if (!it.fridge) return;
    const a = it.spot, d = it.dest, hy = Math.max(a.y, d.y + 0.03) + 0.08;
    if (it.model === 'carrots') {
      // above the gap between the pulled-out drawer front and the bottom shelf, then down into the drawer
      const zIn = d.z + DRAWER_OUT;
      it.path = makePath([a.clone(), new V3(a.x, a.y + 0.06, a.z + 0.05), new V3(lerp(a.x, d.x, 0.45), hy + 0.06, 0.6), new V3(d.x, 0.62, zIn + 0.03), new V3(d.x, 0.4, zIn), new V3(d.x, d.y, zIn)]);
    } else {
      it.path = makePath([a.clone(), new V3(a.x, a.y + 0.06, a.z + 0.05), new V3(lerp(a.x, d.x, 0.5), hy + 0.1, 0.66), new V3(d.x, d.y + 0.03, 0.64), new V3(d.x, d.y + 0.03, 0.5), new V3(d.x, d.y + 0.03, d.z + 0.06), d.clone()]);
    }
  });
  const bzA = new V3(), bzB = new V3(), bzC = new V3(), bzP = new V3();
  const lnA = new V3(), lnB = new V3(), lnC = new V3();
  // where a product of the purchase is for a rise r (out of the receipt) and a store s (put away); returns its turn
  function placeAt(it, r, s, out) {
    const bez = (u) => { const a = (1 - u) * (1 - u), b = 2 * u * (1 - u), c = u * u; return out.set(a * bzA.x + b * bzB.x + c * bzC.x, a * bzA.y + b * bzB.y + c * bzC.y, a * bzA.z + b * bzB.z + c * bzC.z); };
    // each product turns a little past its new heading and back (a hand setting it down), its own amount
    const wob = (u) => (it.wob || (it.wob = 0.12 + 0.1 * ((it.key || it.model || '').length % 3))) * Math.sin(Math.PI * sstep(0.35, 1, u)) * (1 - u) * 1.6;
    if (s <= 0) {
      // out of the receipt in a short hop (quick up, softly down) onto its spot on the worktop
      const u = toss(r);
      bzA.copy(RCPT); bzC.copy(it.spot); bzB.lerpVectors(bzA, bzC, 0.45); bzB.y += 0.16;
      bez(u); return it.spotRot + (1 - u) * 1.2 + wob(u) * 0.5;
    }
    if (it.cab || it.fridge) {
      // into the fridge or the cabinet: lifted, carried out in front of it (clear of its side wall), across and
      // straight in through the open front above the shelf, and set down. The carrots go into the crisper: the drawer
      // slides out, they go down into it from above, and it closes with them.
      const k = it.model === 'carrots', u = toss(k ? clamp((s - 0.15) / 0.65, 0, 1) : s);
      pathAt(it.path, u, out);
      if (k) { const o = sstep(0, 0.22, s) * (1 - sstep(0.82, 1, s)); out.z -= (1 - o) * (u >= 1 ? DRAWER_OUT : 0); }
      return lerp(it.spotRot, it.destRot, sstep(0.1, 0.65, u)) + wob(u);
    }
    // carried on an arc back to the pantry corner
    const u = toss(s);
    bzA.copy(it.spot); bzC.copy(it.dest);
    bzB.set((bzA.x + bzC.x) / 2, Math.max(bzA.y, bzC.y) + 0.2, (bzA.z + bzC.z) / 2 + 0.08);
    bez(u); return lerp(it.spotRot, it.destRot, sstep(0.05, 0.8, u)) + wob(u);
  }
  // one frame of the purchase: called from the main loop
  function updatePurchase(v, dt, now) {
    const inCh = (S.ch === ctx.chIndex('foto') || S.ch === ctx.chIndex('pruefen'));
    // scan beam (driven by the chapter's timing) and the receipt lines it has read
    const sc = S.scan || {};
    if (sc.rev !== drawReceipt.rev) { drawReceipt.rev = sc.rev; drawReceipt(sc.state); }
    const bp = sc.on ? clamp((now - sc.t0) / sc.dur, 0, 1) : -1;
    beam3.visible = bp >= 0 && rcG.visible;
    if (beam3.visible) { beam3.position.z = -RCPT_L / 2 + bp * RCPT_L; beam3.material.opacity = Math.sin(Math.PI * clamp(bp * 1.05, 0, 1)) * 0.9 + 0.1; }
    if (vfShown) drawViewfinder(bp, sc.done ? 'done' : sc.on ? 'scan' : 'idle');
    // appear out of the receipt and set down on the worktop (about 2.4 s, staggered), then put away (about 4.6 s,
    // staggered, after the door has opened)
    const rT = inCh ? (v.rise || 0) : 0, sT = inCh ? (v.store || 0) : 0;
    C.rise = SNAP ? rT : rT > C.rise ? Math.min(rT, C.rise + dt / (reduce ? 0.8 : 2.4)) : Math.max(rT, C.rise - dt / 1.2);
    C.store = SNAP ? (window.__store !== undefined ? window.__store : sT) : sT > C.store ? Math.min(sT, C.store + dt / (reduce ? 1.2 : 4.6)) : Math.max(sT, C.store - dt / 2.0);
    let moving = false;
    drawer.position.z = 0; // only the carrots pull it out (below)
    {
      const first = buyItems.findIndex((it) => it.cab && (!S.buyKeep || S.buyKeep.has(it.key)));
      const T0s = first < 0 ? 99 : 0.9 + first * 0.45, Ts = C.store * 4.6, o = sstep(T0s - 0.7, T0s - 0.05, Ts);
      if (Math.abs(o - tambour.open) > 1e-4 || (o !== tambour.open && (o === 0 || o === 1))) { tambour.set(o); moving = true; }
    }
    buyItems.forEach((it, i) => {
      const keep = !S.buyKeep || S.buyKeep.has(it.key);
      it.keep = damp(it.keep, keep ? 1 : 0, 5, dt);
      const r = clamp((C.rise * 2.4 - i * 0.22) / 1.2, 0, 1), re = ease(r);
      const s = clamp((C.store * 4.6 - 0.9 - i * 0.45) / (it.model === 'carrots' ? 2.2 : 1.4), 0, 1);
      it.r = r; it.s = s;
      const vis = inCh && re > 0.001 && it.keep > 0.01;
      it.g.visible = vis;
      if (!vis) return;
      if ((r > 0 && r < 1) || (s > 0 && s < 1) || (it.keep > 0.01 && it.keep < 0.99)) moving = true;
      const sc2 = Math.max(0.0001, (0.3 + 0.7 * re) * it.keep);
      const ry = placeAt(it, r, s, bzP);
      if (it.model === 'carrots' && s > 0) { const o = sstep(0, 0.22, s) * (1 - sstep(0.82, 1, s)); drawer.position.z = o * DRAWER_OUT; }
      // a lean that follows the motion as if carried by hand, from the actual acceleration along the way: it tips back
      // as it speeds up and forward as it brakes, and stands upright where it stops (same in still frames and live)
      const sk = s > 0 ? s : r, dur = s > 0 ? (it.model === 'carrots' ? 2.2 : 1.4) : 1.2, e2 = 0.012;
      placeAt(it, s > 0 ? r : Math.max(0, r - e2), s > 0 ? Math.max(0, s - e2) : s, lnA); placeAt(it, s > 0 ? r : Math.min(1, r + e2), s > 0 ? Math.min(1, s + e2) : s, lnB);
      lnC.addVectors(lnA, lnB).addScaledVector(bzP, -2).divideScalar((e2 * dur) ** 2); // acceleration, m/s^2
      const lim = 0.12, fade = sstep(0, 0.04, sk) * (1 - sstep(0.97, 1, sk));
      const lx = clamp(-lnC.z * 0.028, -lim, lim) * fade, lz = clamp(lnC.x * 0.028, -lim, lim) * fade; // the top lags behind
      it.g.position.copy(bzP);
      it.g.rotation.set(lx, ry, lz, 'XZY');
      it.g.scale.setScalar(sc2);
      const grounded = (r >= 0.999 && s <= 0) || s >= 0.999; // a contact shadow only while it stands on something
      if (it.blob.visible !== grounded) it.blob.visible = grounded;
    });
    return moving;
  }
  // the tags for the purchase (same look as the fridge tags)
  function purchaseTags(v, list, W2, H2, lim) {
    for (const it of buyItems) {
      const landed = it.s >= 0.98, unpacked = it.r >= 0.95 && it.s <= 0.001;
      let show = v.tags === 'buy' && it.g.visible && it.keep > 0.9 && (landed || unpacked);
      const loc = it.fridge ? 'Kühlschrank' : 'Vorrat', crit = isCritical(it.cat);
      const txt = landed ? `im ${loc}` : crit ? `heikel · ${loc}` : loc;
      tmp2.copy(it.anchor); it.g.localToWorld(tmp2); tmp2.project(cam);
      const x = (tmp2.x * 0.5 + 0.5) * W2, y = (-tmp2.y * 0.5 + 0.5) * H2;
      if (tmp2.z > 1 || x < 0 || x > W2 || y < 0 || y > H2 || y > lim - 8) show = false;
      list.push({ p: it, show, txt, col: crit ? '#eaa53f' : '#5fae7d', x, y });
    }
  }

  // ------------------------------------------------------------------ QR code made of coffee beans (anamorphic)
  // A tiny QR encoder (byte mode, error correction M, versions 1 to 6), no library. Follows ISO/IEC 18004.
  function qrMatrix(text, ecl = 'M') {
    const EC = { L: [1, [7, 10, 15, 20, 26, 18], [1, 1, 1, 1, 1, 2]], M: [0, [10, 16, 26, 18, 24, 16], [1, 1, 1, 2, 2, 4]], Q: [3, [13, 22, 18, 26, 18, 24], [1, 1, 2, 2, 4, 4]], H: [2, [17, 28, 22, 16, 22, 28], [1, 1, 2, 4, 4, 4]] }[ecl];
    const bytes = Array.from(new TextEncoder().encode(text));
    const rawModules = (v) => { let r = (16 * v + 128) * v + 64; if (v >= 2) { const n = Math.floor(v / 7) + 2; r -= (25 * n - 10) * n - 55; } return r; };
    let ver = 0;
    for (let v = 1; v <= 6; v++) { const cap = Math.floor(rawModules(v) / 8) - EC[1][v - 1] * EC[2][v - 1]; if (4 + 8 + 8 * bytes.length <= cap * 8) { ver = v; break; } }
    if (!ver) throw new Error('QR: text too long');
    const eccLen = EC[1][ver - 1], nBlocks = EC[2][ver - 1], rawCw = Math.floor(rawModules(ver) / 8), dataCw = rawCw - eccLen * nBlocks;
    // data bits: mode 0100, 8-bit length, bytes, terminator, byte align, pad bytes
    const bits = []; const put = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, 8); bytes.forEach((b) => put(b, 8));
    put(0, Math.min(4, dataCw * 8 - bits.length)); while (bits.length % 8) bits.push(0);
    for (let pad = 0xec; bits.length < dataCw * 8; pad ^= 0xec ^ 0x11) put(pad, 8);
    const data = []; for (let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
    // Reed-Solomon over GF(256), polynomial 0x11D
    const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = (z << 1) ^ ((z >>> 7) * 0x11d); z ^= ((y >>> i) & 1) * x; } return z & 0xff; };
    const div = new Array(eccLen).fill(0); div[eccLen - 1] = 1;
    for (let i = 0, root = 1; i < eccLen; i++) { for (let j = 0; j < eccLen; j++) { div[j] = mul(div[j], root); if (j + 1 < eccLen) div[j] ^= div[j + 1]; } root = mul(root, 2); }
    const rem = (dat) => { const r = new Array(eccLen).fill(0); dat.forEach((b) => { const f = b ^ r.shift(); r.push(0); div.forEach((c, i) => { r[i] ^= mul(c, f); }); }); return r; };
    const nShort = nBlocks - (rawCw % nBlocks), shortLen = Math.floor(rawCw / nBlocks), blocks = [];
    for (let i = 0, k = 0; i < nBlocks; i++) { const dat = data.slice(k, k + shortLen - eccLen + (i < nShort ? 0 : 1)); k += dat.length; const e = rem(dat); if (i < nShort) dat.push(0); blocks.push(dat.concat(e)); }
    const cw = []; for (let i = 0; i < blocks[0].length; i++) blocks.forEach((b, j) => { if (i !== shortLen - eccLen || j >= nShort) cw.push(b[i]); });
    // function patterns
    const N = ver * 4 + 17, mod = [...Array(N)].map(() => new Array(N).fill(false)), fn = [...Array(N)].map(() => new Array(N).fill(false));
    const set = (x, y, d) => { mod[y][x] = d; fn[y][x] = true; };
    for (let i = 0; i < N; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
    [[3, 3], [N - 4, 3], [3, N - 4]].forEach(([cx, cy]) => { for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) { const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy)); if (x >= 0 && x < N && y >= 0 && y < N) set(x, y, d !== 2 && d !== 4); } });
    if (ver > 1) { const p = [6, N - 7]; p.forEach((ax, i) => p.forEach((ay, j) => { if ((i === 0 && j === 0) || (i === 0 && j === 1) || (i === 1 && j === 0)) return; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1); })); }
    const drawFormat = (mask) => {
      const d = (EC[0] << 3) | mask; let r = d; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      const b = ((d << 10) | r) ^ 0x5412, bit = (i) => ((b >>> i) & 1) === 1;
      for (let i = 0; i <= 5; i++) set(8, i, bit(i)); set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8)); for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
      for (let i = 0; i < 8; i++) set(N - 1 - i, 8, bit(i)); for (let i = 8; i < 15; i++) set(8, N - 15 + i, bit(i)); set(8, N - 8, true);
    };
    drawFormat(0);
    // codewords in the zigzag order
    let bi = 0;
    for (let right = N - 1; right >= 1; right -= 2) { if (right === 6) right = 5; for (let vert = 0; vert < N; vert++) for (let j = 0; j < 2; j++) { const x = right - j, y = ((right + 1) & 2) === 0 ? N - 1 - vert : vert; if (!fn[y][x] && bi < cw.length * 8) { mod[y][x] = ((cw[bi >>> 3] >>> (7 - (bi & 7))) & 1) === 1; bi++; } } }
    // pick the mask with the lowest penalty (runs and blocks; enough for a clean code)
    const MASKS = [(x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x) => x % 3 === 0, (x, y) => (x + y) % 3 === 0, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0, (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0];
    const apply = (m) => { for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!fn[y][x] && MASKS[m](x, y)) mod[y][x] = !mod[y][x]; };
    const penalty = () => {
      let p = 0, dark = 0;
      for (let a = 0; a < N; a++) { let rx = 1, ry = 1; for (let b = 1; b < N; b++) { if (mod[a][b] === mod[a][b - 1]) { rx++; if (rx === 5) p += 3; else if (rx > 5) p++; } else rx = 1; if (mod[b][a] === mod[b - 1][a]) { ry++; if (ry === 5) p += 3; else if (ry > 5) p++; } else ry = 1; } }
      for (let y = 0; y < N - 1; y++) for (let x = 0; x < N - 1; x++) if (mod[y][x] === mod[y][x + 1] && mod[y][x] === mod[y + 1][x] && mod[y][x] === mod[y + 1][x + 1]) p += 3;
      mod.forEach((row) => row.forEach((d) => { dark += d; }));
      return p + Math.floor(Math.abs(dark * 20 - N * N * 10) / (N * N)) * 10;
    };
    let best = 0, bestP = Infinity;
    for (let m = 0; m < 8; m++) { apply(m); drawFormat(m); const pp = penalty(); if (pp < bestP) { bestP = pp; best = m; } apply(m); }
    apply(best); drawFormat(best);
    return mod;
  }
  // Hidden in plain sight: the splashback behind the worktop is a mosaic of small glazed tiles (real 3D tiles, one
  // instanced draw call). Each tile is a little flip element, green glaze in front and gold on the back. In the last
  // chapter the tiles of one section turn over in a wave from the fridge side, lifting off the wall, turning and
  // settling back: gold where the QR code has its light modules and quiet zone, green where it has dark ones. Tiles
  // butt edge to edge and the grout is only painted on the green faces, so the gold areas join without seams.
  const QR_URL = 'https://samuelmatarese.github.io/Frugio/app/';
  const qr = qrMatrix(QR_URL), QN = qr.length, QQ = QN + 8; // modules including the 4-module quiet zone on each side
  const MOS = { x0: 0.41, y0: 0.922, h: 0.75, z: -0.4182 }; // 75 cm splashback: tiles of about 1.8 cm
  const TILE = MOS.h / QQ, MCOLS = Math.round((3.05 - MOS.x0) / TILE), QC0 = 4; // the code starts 4 tiles in
  const QR_C = new V3(MOS.x0 + (QC0 + QQ / 2) * TILE, MOS.y0 + MOS.h / 2, MOS.z);
  const QR_EYE = QR_C.clone().add(new V3(0.2, 0.1, 1.8)); // nearly head-on: reads best
  const QR_TL = new V3(MOS.x0 + QC0 * TILE, MOS.y0 + MOS.h, MOS.z); // the code's top-left corner, where the wave starts
  const qrF = QR_C.clone().sub(QR_EYE).normalize(), qrR = new V3().crossVectors(qrF, new V3(0, 1, 0)).normalize();
  const tileFace = surface(64, 64, (u, v) => { const e = Math.min(u, 1 - u, v, 1 - v), grout = e < 0.035, n = fbm(u, v, 3, 3, 2); return { c: grout ? [0.22, 0.24, 0.23] : [1, 1, 1], h: grout ? 0 : Math.min(1, e / 0.12) * 0.6 + 0.4 + n * 0.05, r: grout ? 0.9 : 0.14 + 0.06 * n }; });
  const tileM = std('#ffffff', 1, 0, Object.assign({}, pbr(tileFace, 2), { normalScale: new T.Vector2(0.5, 0.5), envMapIntensity: 0.55 }));
  const noTint = (m) => { m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', ''); }; m.customProgramCacheKey = () => 'no-instance-tint'; return m; }; // the green tint per tile is for the glaze only
  // gold leaf (photo reference: gilded panel): beaten leaf laid in 8 cm sheets (about four tiles), crinkled into long,
  // mostly upright wrinkles with sharp creases and a second, slanted set, the sheets overlapping in thin straight seams.
  // Flat stretches mirror the room, the crinkled ones scatter it, so the brightness changes from patch to patch. The
  // leaf runs across the tiles as one gilded surface. It is computed in the shader, in tile units: a texture fine enough
  // for the creases would take far too long to draw on the device. The colour carries leaf gold's reflectance (F0,
  // slightly green like 23-carat leaf) as linear values: colours here are not converted
  const goldM = phys({ color: new T.Color(0.97, 0.74, 0.31), metalness: 1, roughness: 0.2, envMapIntensity: 2.4 });
  // a polished metal only mirrors the dark night kitchen: on its own the gold came out olive, too close to the green
  // modules for a scanner. While the code shows, the leaf gets a warm lift of its own (as if a light were on it)
  const goldLift = { value: 0 };
  goldM.onBeforeCompile = (sh) => {
    sh.uniforms.goldLift = goldLift;
    sh.uniforms.goldOrigin = { value: new T.Vector2(MOS.x0 + QC0 * TILE, MOS.y0) }; sh.uniforms.goldTile = { value: TILE };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec2 goldOrigin; uniform float goldTile; varying vec2 vLeaf; varying vec3 vLeafT, vLeafB;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        #ifdef USE_INSTANCING
          vLeaf = floor((instanceMatrix[3].xy - goldOrigin) / goldTile) + uv; // tile units, continuous from tile to tile
          // the gold is the box's back face, where the texture's u runs along -x: the leaf's axes in view space
          vLeafT = normalize((modelViewMatrix * instanceMatrix * vec4(-1.0, 0.0, 0.0, 0.0)).xyz);
          vLeafB = normalize((modelViewMatrix * instanceMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vLeaf; varying vec3 vLeafT, vLeafB; uniform float goldLift;
        float lHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float lNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(lHash(i), lHash(i + vec2(1.0, 0.0)), f.x), mix(lHash(i + vec2(0.0, 1.0)), lHash(i + vec2(1.0, 1.0)), f.x), f.y); }
        float lFbm(vec2 p) { float s = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { s += a * lNoise(p); p = p * 2.03 + vec2(17.1, 9.2); a *= 0.5; } return s / 0.9375; }
        float lRidge(float x) { return 1.0 - abs(x * 2.0 - 1.0); }
        // leaf height at p (tile units); crease: how sharply it is folded there
        float leafH(vec2 p, out float crease, out float flatness) {
          float wave = lFbm(p * vec2(0.3, 0.2));
          float up = pow(lRidge(lFbm(vec2(p.x * 2.4 + wave * 1.6, p.y * 0.35))), 4.0);
          vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * p;
          float dg = pow(lRidge(lFbm(vec2(q.x * 1.6, q.y * 0.45) + 3.7)), 5.0);
          flatness = smoothstep(0.62, 0.36, lFbm(p * 0.45 + 9.0));
          crease = max(up, dg * 0.8) * (1.0 - 0.65 * flatness);
          return wave * 0.5 + crease * 0.35 + lFbm(p * 11.0) * 0.025 * (1.0 - flatness);
        }`)
      // no green instance tint on the gold: the leaf's own tone instead
      .replace('#include <color_fragment>', `
        float lCrease, lFlat, lc2, lf2;
        float lh = leafH(vLeaf, lCrease, lFlat);
        vec2 lG = vec2(leafH(vLeaf + vec2(0.01, 0.0), lc2, lf2) - lh, leafH(vLeaf + vec2(0.0, 0.01), lc2, lf2) - lh) / 0.01;
        vec2 ls = vLeaf / 4.4 + 0.03 * (vec2(lFbm(vLeaf * 0.2), lFbm(vLeaf * 0.2 + 5.0)) - 0.5); // sheets, laid a little crooked
        vec2 ld = abs(ls - floor(ls + 0.5));
        float lSeam = max(smoothstep(0.006, 0.0, ld.x), 0.8 * smoothstep(0.004, 0.0, ld.y));
        diffuseColor.rgb *= (1.0 - lCrease * 0.12 - lSeam * 0.2) * vec3(1.0, 1.0 + 0.03 * lCrease, 1.0 - 0.08 * lCrease);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = 0.22 + lCrease * 0.25 + lSeam * 0.15 + (1.0 - lFlat) * 0.06;`) // satin rather than mirror: it averages the room's light instead of picking up its dark corners
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * goldLift;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 ln = normal - 0.16 * (lG.x * vLeafT + lG.y * vLeafB); float l2 = dot(ln, ln); if (l2 > 1e-12) normal = ln * inversesqrt(l2); }`);
  };
  goldM.customProgramCacheKey = () => 'gold-leaf';
  const edgeM = noTint(std('#2f3d36', 0.7));
  // At rest the whole splashback is one flat, mipmapped surface (static, so its light is baked): thousands of
  // separate little boxes alias into moiré and show their side faces through sub-pixel seams. Only the tiles that
  // turn over are real 3D tiles, and only while the code shows; then the surface leaves their cells open.
  const tileCol = [], flips = [], tCol = new T.Color();
  for (let j = 0; j < QQ; j++) for (let i = 0; i < MCOLS; i++) {
    const k = j * MCOLS + i;
    tCol.setRGB(0.006, 0.019, 0.012).lerp(new T.Color(0.014, 0.052, 0.032), 0.25 + 0.6 * rand()); tileCol.push(tCol.clone()); // the wall tiles' greens (linear values)
    const c = i - QC0 - 4, r = j - 4;
    if (i >= QC0 && i < QC0 + QQ && (r < 0 || c < 0 || r >= QN || c >= QN || !qr[r][c])) flips.push({ k, P: new V3(MOS.x0 + (i + 0.5) * TILE, MOS.y0 + MOS.h - (j + 0.5) * TILE, MOS.z + 0.0021), delay: (Math.hypot(i - QC0, j) / (QQ * Math.SQRT2)) * 0.62 + rand() * 0.05 }); // a wave radiating from the corner
  }
  const MPX = 16, lin2s = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);
  const mosSurf = surface(MCOLS * MPX, QQ * MPX, (u, v) => {
    const fx = u * MCOLS, fy = (1 - v) * QQ, i = Math.min(MCOLS - 1, Math.floor(fx)), j = Math.min(QQ - 1, Math.floor(fy));
    const lu = fx - i, lv = fy - j, e = Math.min(lu, 1 - lu, lv, 1 - lv), grout = e < 0.06, n = fbm(lu, lv, 3, 3, 2), tc = tileCol[j * MCOLS + i];
    const g = grout ? 0.04 : 1; // grout: the tile face's grey, under the same tint as the glaze
    return { c: [lin2s(tc.r * g), lin2s(tc.g * g), lin2s(tc.b * g)], h: grout ? 0 : Math.min(1, e / 0.14) * 0.6 + 0.4 + n * 0.05, r: grout ? 0.9 : 0.16 + 0.06 * n };
  });
  const mosFlip = { value: 0 }, mosMask = new T.DataTexture(new Uint8Array(MCOLS * QQ * 4), MCOLS, QQ);
  flips.forEach((f) => { const i = f.k % MCOLS, j = (f.k / MCOLS) | 0; mosMask.image.data[((QQ - 1 - j) * MCOLS + i) * 4] = 255; }); mosMask.needsUpdate = true;
  const mosM = std('#ffffff', 1, 0, Object.assign(pbr(mosSurf, 0.5), { normalScale: new T.Vector2(0.5, 0.5), envMapIntensity: 0.55 }));
  mosM.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { mosFlip, mosMask: { value: mosMask } });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float mosFlip; uniform sampler2D mosMask;')
      .replace('#include <map_fragment>', '#if defined(USE_MAP)\nif (mosFlip > 0.5 && texelFetch(mosMask, ivec2(vMapUv * vec2(textureSize(mosMask, 0))), 0).r > 0.5) discard;\n#endif\n#include <map_fragment>');
  };
  mosM.customProgramCacheKey = () => 'mosaic';
  const mosaic = mk(new T.PlaneGeometry(MCOLS * TILE, QQ * TILE), mosM, MOS.x0 + MCOLS * TILE / 2, MOS.y0 + MOS.h - QQ * TILE / 2, MOS.z + 0.0041, scene, false);
  mosaic.receiveShadow = true;
  const flipTiles = new T.InstancedMesh(new T.BoxGeometry(TILE, TILE, 0.004), [edgeM, edgeM, edgeM, edgeM, tileM, goldM], flips.length);
  flipTiles.receiveShadow = true; flipTiles.castShadow = false; flipTiles.visible = false;
  const tM = new T.Matrix4(), tQ = new T.Quaternion(), tP = new V3(), tS = new V3(1, 1, 1), yAxis = new V3(0, 1, 0);
  // hand-laid tiles are never perfectly flush: each sits tilted by up to about 1°, so the gilded backs catch the
  // room's light a little differently from tile to tile (fixed per tile, no rand(): the random sequence stays the same)
  const tileHash = (n, k) => { const x = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
  flips.forEach((f, n) => { f.tilt = new T.Quaternion().setFromEuler(new T.Euler((tileHash(n, 1) - 0.5) * 0.035, (tileHash(n, 2) - 0.5) * 0.035, 0)); });
  flips.forEach((f, n) => { f.n = n; flipTiles.setColorAt(n, tileCol[f.k]); tM.compose(f.P, tQ.identity(), tS); flipTiles.setMatrixAt(n, tM); });
  scene.add(flipTiles);
  let tilesK = 0;
  function updateTiles(k) {
    if (Math.abs(k - tilesK) < 1e-4) return; tilesK = k;
    const on = k > 1e-4; flipTiles.visible = on; mosFlip.value = on ? 1 : 0; goldLift.value = 0.3 * clamp((k - 0.5) / 0.5, 0, 1);
    for (const f of flips) {
      const p = clamp((k - f.delay) / 0.33, 0, 1), e = p * p * (3 - 2 * p);
      const ang = Math.PI * e + Math.sin(p * Math.PI) * 0.05, lift = Math.sin(p * Math.PI) * 0.018; // lift off clearly, turn, settle back (a hint of overshoot)
      tP.copy(f.P); tP.z += lift; tQ.setFromAxisAngle(yAxis, ang).multiply(f.tilt); tM.compose(tP, tQ, tS); flipTiles.setMatrixAt(f.n, tM);
    }
    flipTiles.instanceMatrix.needsUpdate = true;
  }
  // The mascot (img/mascot.svg) as a little 3D figure: it pops up on the worktop under the QR code once the code stands
  // and dances. Built in the SVG's units (torso origin = bottom of the body), then scaled to about 15 cm. The SVG has
  // no arms; the dance needs some, so it gets stubby green ones like its legs. Plain colours, no textures and no
  // rand(): the shared random sequence and the baked texture list stay as they were. It moves, so like the products it
  // keeps the real lights and the probe grid and is left out of the bake.
  // The dance is hand-keyed after the well-known default dance emote, an approximation from memory, not motion data:
  // four beats of both arms swinging across the body with a bounce, four beats of alternating arm pumps with side kicks.
  // a four-pointed twinkle (glints on the clean floor, the gleam on the mascot's sunglasses)
  const starTex = draw(128, 128, (g, w) => {
      const c = w / 2, gr = g.createRadialGradient(c, c, 0, c, c, c * 0.42); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, w);
      [[1, 0.06], [0, 0.06], [0.7, 0.035], [-0.7, 0.035]].forEach(([d, th]) => { // four long rays and four short ones
        g.save(); g.translate(c, c); g.rotate(d * Math.PI / 4 + (d === 0 ? Math.PI / 2 : 0)); const L = Math.abs(d) === 0.7 ? c * 0.55 : c * 0.98, ly = g.createLinearGradient(-L, 0, L, 0);
        ly.addColorStop(0, 'rgba(255,255,255,0)'); ly.addColorStop(0.5, 'rgba(255,255,255,.95)'); ly.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = ly; g.beginPath(); g.moveTo(-L, 0); g.lineTo(0, -w * th); g.lineTo(L, 0); g.lineTo(0, w * th); g.fill(); g.restore();
      });
    }, { srgb: true });
  const mascot = (() => {
    const sc = (h) => new T.Color(h).convertSRGBToLinear(); // the SVG's colours are sRGB, the scene's are linear
    const cream = std(sc('#FFFDF8'), 0.45), seam = std(sc('#E6DCC8'), 0.55), green = std(sc('#1F4E33'), 0.5), ink = std(sc('#1C2621'), 0.25);
    const W = 19.44, H = 27, D = 14, BR = 5.4, BY = 2.16, FX = W / 2 - BR; // body: width, height, depth, corner radius, height above the feet, flat half-width of the front
    const frontZ = (x) => D / 2 - BR + Math.sqrt(BR * BR - Math.max(0, Math.abs(x) - FX) ** 2);
    const root = new T.Group(), torso = new T.Group(), sprout = new T.Group(); root.add(torso);
    torso.position.y = BY;
    mk(new T.RoundedBoxGeometry(W, H, D, 5, BR), cream, 0, H / 2, 0, torso);
    const rr = (w, d, r) => { const s = new T.Shape(), x = -w / 2, y = -d / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + d - r); s.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2); s.lineTo(x + r, y + d); s.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s; };
    const band = new T.ExtrudeGeometry(rr(W + 0.3, D + 0.3, BR + 0.15), { depth: 0.81, bevelEnabled: false, curveSegments: 8 }); band.rotateX(-Math.PI / 2);
    mk(band, seam, 0, 17.82, 0, torso); // the lid seam
    // face, centred on the front (the SVG draws it in three-quarter view)
    const ball = new T.SphereGeometry(1, 16, 12), dot = (mat, x, y, sx, sy, sz, dz = 0) => { const m = mk(ball, mat, x, y, frontZ(x) + dz, torso, false); m.scale.set(sx, sy, sz); return m; };
    const eyes = [], glints = [];
    for (const sx of [-1, 1]) {
      eyes.push(dot(ink, sx * 2.97, 11.34, 1.35, 1.755, 0.6));
      glints.push(dot(std('#ffffff', 0.3), sx * 2.97 + 0.486, 12.04, 0.513, 0.513, 0.3, 0.5));
      dot(std(sc('#F4A98C').lerp(sc('#FFFDF8'), 0.25), 0.6), sx * 4.6, 8.37, 1.35, 0.81, 0.15);
      mk(new T.CapsuleGeometry(0.675, sx < 0 ? 3.1 : 5.1, 4, 8), std(sc('#2E6B46'), 0.5), -6.6, sx < 0 ? 22.4 : 12.7, frontZ(-6.6) - 0.35, torso, false); // the two green streaks on the left
    }
    const flat = (pts, mat, y, depth, dz) => { const s = new T.Shape(); s.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 6) s.bezierCurveTo(...pts.slice(i, i + 6)); const g = new T.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 10 }); return mk(g, mat, 0, y, frontZ(0) + dz, torso, false); };
    flat([-1.755, 0, -1.35, -2.025, 1.35, -2.025, 1.755, 0], ink, 9.045, 0.15, -0.05); // mouth
    const tongue = flat([-0.918, -1.107, -0.378, -0.513, 0.378, -0.513, 0.918, -1.107, 0.432, -1.566, -0.432, -1.566, -0.918, -1.107], std(sc('#F08A7A'), 0.5), 9.045, 0.15, 0.02); // tongue
    // sunglasses, the cool kind: angular wayfarers with a heavy flat brow, mirror-black glass that catches the room, a
    // slanted cartoon glint on each lens, wrapped a little round the face; the temples run straight back into the head.
    // As it pops up a light gleams across them once (below), then the glasses shrink away: only an entrance, it
    // dances without them
    const LX = 3.15, LY = 11.6, LZ = D / 2 + 0.35, glassC = [], lensGs = [], shades = new T.Group(); torso.add(shades);
    shades.position.set(0, LY, LZ);
    const shadeM = phys({ color: '#070908', metalness: 0.55, roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.02 }), frameM = phys({ color: '#0c0e0d', roughness: 0.3, clearcoat: 0.8 });
    const glintM = std('#ffffff', 0.4, 0, { transparent: true, opacity: 0.4, depthWrite: false });
    for (const sx of [-1, 1]) {
      const lg = new T.Group(); lg.position.x = sx * LX; lg.rotation.y = sx * 0.14; shades.add(lg); lensGs.push(lg);
      // flat top, wide outer corner, the bottom slanting up toward the nose
      const pts = [[-2.6, 1.55], [3.1, 1.65], [3.2, 0.3], [2.5, -1.35], [0.5, -1.7], [-1.7, -1.3], [-2.6, -0.1]].map(([x, y]) => new V3(sx * x, y, 0.66));
      const curve = new T.CatmullRomCurve3(pts, true, 'catmullrom', 0.12); glassC.push({ curve, lg });
      const shp = new T.Shape(curve.getPoints(60).map((q) => new T.Vector2(q.x, q.y)));
      mk(new T.ExtrudeGeometry(shp, { depth: 0.5, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.16, bevelSegments: 2, curveSegments: 4 }), shadeM, 0, 0, 0, lg, false);
      mk(new T.RoundedBoxGeometry(6.2, 0.8, 0.9, 2, 0.3), frameM, sx * 0.3, 1.45, 0.3, lg, false); // the brow
      const tm = mk(new T.RoundedBoxGeometry(0.55, 0.6, 3.2, 2, 0.22), frameM, sx * 3.15, 1.3, -1.4, lg, false); tm.rotation.y = -sx * 0.25; // temple, into the head
      const gs = new T.Shape([new T.Vector2(-1.55, 1.05), new T.Vector2(-0.9, 1.05), new T.Vector2(0.15, -1.0), new T.Vector2(-0.5, -1.0)]);
      mk(new T.ShapeGeometry(gs), glintM, sx * 0.2, 0, 0.82, lg, false).renderOrder = 4; // the glint, same slant on both
    }
    mk(new T.RoundedBoxGeometry(1.8, 0.6, 0.7, 2, 0.25), frameM, 0, 1.3, 0.25, shades, false); // bridge
    // the gleam: a slanted bar of light sweeps across the glasses once, left to right, as if a light were moved past
    // them: faint on the flat glass, bright where it catches the rims and bevels (grazing angles), then a twinkle
    // flashes on the outer corner. Computed in the glasses' own space, so it ignores the dance
    const sweep = { uHead: { value: -99 }, uInv: { value: new T.Matrix4() } };
    [shadeM, frameM].forEach((mat) => {
      mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, sweep);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uInv; varying vec3 vSL;').replace('#include <project_vertex>', '#include <project_vertex>\nvSL = (uInv * modelMatrix * vec4(transformed, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHead; varying vec3 vSL;').replace('#include <opaque_fragment>', `{ float s = vSL.x + 0.5 * vSL.y - uHead, band = exp(-s * s / 0.5);
          float graze = pow(1.0 - saturate(abs(dot(normal, normalize(vViewPosition)))), 1.5);
          outgoingLight += vec3(1.0, 0.98, 0.95) * band * (0.6 + 9.0 * graze); }
        #include <opaque_fragment>`);
      };
      mat.customProgramCacheKey = () => 'shades-gleam';
    });
    // the twinkle: a flat four-pointed star (four long points, four short) facing out, bright enough to bloom
    const starShape = new T.Shape(); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + Math.PI / 2, r = i % 4 === 0 ? 1 : i % 2 === 0 ? 0.42 : 0.09; const x = Math.cos(a) * r, y = Math.sin(a) * r; i ? starShape.lineTo(x, y) : starShape.moveTo(x, y); }
    const twinkleM = new T.MeshBasicMaterial({ color: new T.Color(4, 3.9, 3.7), transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, toneMapped: false });
    const twinkle = mk(new T.ShapeGeometry(starShape), twinkleM, LX + 3.0, 1.55, 1.2, shades, false); twinkle.receiveShadow = false; twinkle.renderOrder = 6; twinkle.visible = false;
    // sprout: stem and two leaves (the leaves turned a little out of the plane so they read as 3D)
    sprout.position.y = H; torso.add(sprout);
    mk(new T.TubeGeometry(new T.CubicBezierCurve3(new V3(0, -0.6, 0), new V3(0, 1.35, 0), new V3(0.27, 2.7, 0), new V3(0.945, 4.05, 0)), 12, 0.432, 6), std(sc('#4F9A62'), 0.6), 0, 0, 0, sprout);
    const leaf = (pts, col, ry) => { const m = flat(pts, std(sc(col), 0.55, 0, { side: T.DoubleSide }), 0, 0.25, 0); torso.remove(m); sprout.add(m); m.position.set(0, -27, -0.125); m.rotation.y = ry; return m; };
    leaf([0.27, 28.62, -2.295, 28.215, -4.32, 29.7, -4.86, 32.13, -2.295, 32.67, -0.27, 31.32, 0.27, 28.62], '#6FB57F', 0.5);
    leaf([0.675, 29.97, 1.215, 32.535, 3.375, 34.02, 5.94, 33.48, 5.67, 30.915, 3.375, 29.43, 0.675, 29.97], '#A6DBB0', -0.5);
    // legs (pivot at the hip, inside the body) and arms (pivot at the shoulder, a little forward so they swing in front)
    const legGeo = new T.RoundedBoxGeometry(3.51, 4.86, 3.51, 3, 1.4), legs = [-1, 1].map((sx) => { const p = new T.Group(); p.position.set(sx * 4.725, 4.86, 0); root.add(p); mk(legGeo, green, 0, -2.43, 0, p); return p; });
    const armGeo = new T.CapsuleGeometry(1.1, 5.2, 4, 10); armGeo.translate(0, -3.7, 0);
    const handGeo = new T.SphereGeometry(1.45, 12, 10); handGeo.translate(0, -6.9, 0);
    const arms = [-1, 1].map((sx) => { const p = new T.Group(); p.position.set(sx * 9.4, 13, 2.5); torso.add(p); mk(armGeo, green, 0, 0, 0, p); mk(handGeo, green, 0, 0, 0, p); return p; });
    // the dance: one key per half beat (120 bpm), eased in between. aL/aR: arm directions, kL/kR: side kicks (rad),
    // tw/tl: torso twist and tilt (rad), dy: knee dip, hop (SVG units)
    const K = [];
    for (let n = 0; n < 4; n++) { const s = n % 2 ? -1 : 1; K.push({ aL: [0.55 * s, -0.15, 0.82], aR: [0.55 * s, -0.15, 0.82], kL: 0, kR: 0, tw: 0.3 * s, tl: -0.05 * s, dy: 0, hop: 0 }, { aL: [0.1, -0.8, 0.6], aR: [-0.1, -0.8, 0.6], kL: 0, kR: 0, tw: 0, tl: 0, dy: 1.2, hop: 0 }); }
    for (let n = 0; n < 4; n++) { const u = n % 2 ? -1 : 1; K.push({ aL: u > 0 ? [0.45, -0.55, 0.7] : [-0.4, 0.9, 0.2], aR: u > 0 ? [0.4, 0.9, 0.2] : [-0.45, -0.55, 0.7], kL: u < 0 ? 0.55 : 0, kR: u > 0 ? 0.55 : 0, tw: -0.2 * u, tl: 0.12 * u, dy: 0, hop: 0.6 }, { aL: [-0.3, -0.5, 0.8], aR: [0.3, -0.5, 0.8], kL: 0, kR: 0, tw: 0, tl: 0, dy: 1, hop: 0 }); }
    const BEAT = 0.5, DOWN = new V3(0, -1, 0), dA = new V3(), dB = new V3();
    const P = new V3(QR_C.x, 0.92, -0.33), SC = 0.0042; // on the stone under the code's centre, a hand's width from the wall
    root.position.copy(P); root.rotation.y = Math.atan2(QR_EYE.x - P.x, QR_EYE.z - P.z); root.visible = false; root.scale.setScalar(0.001);
    root.traverse((o) => { if (o.isMesh) { const fx2 = o.material.transparent; o.castShadow = !fx2; o.receiveShadow = !fx2; } }); // light effects (glints, twinkle) cast and take no shadow
    scene.add(root);
    // after a minute of dancing it falls asleep, so it does not distract during the questions that follow: it sinks
    // down, arms hanging, head tilted, eyes shut, the sprout wilting, and breathes slowly while little Zs rise from it.
    // The Zs are in the body's cream material (no new shader to compile in the middle of the talk)
    const SLEEP_AT = 60, SLEEP_IN = 2.5, ZZ = 3.2;
    const zShape = new T.Shape(); [[0, 5], [5, 5], [5, 4], [1.5, 1], [5, 1], [5, 0], [0, 0], [0, 1], [3.5, 4], [0, 4]].forEach(([x, y], n) => (n ? zShape.lineTo(x - 2.5, y - 2.5) : zShape.moveTo(x - 2.5, y - 2.5)));
    const zGeo = new T.ExtrudeGeometry(zShape, { depth: 0.9, bevelEnabled: false }); zGeo.translate(0, 0, -0.45);
    const zs = [0, 1, 2].map(() => { const m = mk(zGeo, cream, 0, 0, 0, root, false); m.visible = false; return m; });
    // and the anime sleep bubble at the side of its mouth: it swells and shrinks with each breath, every fourth breath
    // it blows up big and pops, then starts again small. A clear film: see-through in the middle, brighter at the rim,
    // a faint rainbow sheen. Compiled with everything else (the warm-up shows hidden objects)
    const bubM = phys({ color: '#ffffff', roughness: 0.04, metalness: 0, transparent: true, depthWrite: false, iridescence: 0.7, iridescenceIOR: 1.3, iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 420, envMapIntensity: 1.6 });
    bubM.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', `{ float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.0);
        float glint = smoothstep(0.93, 0.975, dot(normal, normalize(vec3(-0.45, 0.55, 0.7)))); // the cartoon highlight, fixed to the view
        outgoingLight += vec3(0.75, 0.9, 1.0) * rim * 0.35 + glint * 1.6; diffuseColor.a = max(mix(0.14, 0.95, rim), glint); }
      #include <opaque_fragment>`); };
    bubM.customProgramCacheKey = () => 'sleep-bubble';
    const BX = 2.3, BY0 = 9.3, bubble = mk(new T.SphereGeometry(1, 32, 20), bubM, BX, BY0, frontZ(BX), torso, false); bubble.receiveShadow = false; bubble.visible = false;
    const SLEEP = { aL: [0.12, -1, 0.2], aR: [-0.12, -1, 0.2], kL: 0, kR: 0, tw: 0.05, tl: 0.13, dy: 1.6, hop: 0 };
    function update(k, t) {
      const a = clamp((k - 0.55) / 0.3, 0, 1); // pops up once the wave has nearly turned every tile
      root.visible = a > 0; if (!root.visible) return;
      const b = a - 1, pop = 1 + 2.70158 * b * b * b + 1.70158 * b * b; // ease out with a little overshoot
      const h = t / (BEAT / 2), i = Math.floor(h), f = h - i, e = f * f * (3 - 2 * f), A = K[i % K.length], B = K[(i + 1) % K.length];
      const sl = sstep(SLEEP_AT, SLEEP_AT + SLEEP_IN, t), br = Math.sin(((t - SLEEP_AT) * Math.PI * 2) / 3.6) * sl; // asleep 0..1, breathing
      const L = (key) => lerp(lerp(A[key], B[key], e), SLEEP[key], sl);
      { // the light round the rims, once: 0.35 s after it appears, 1.1 s round, then gone
        const g = (t - 0.45) / 0.6; // the bar crosses in 0.6 s, from beyond the left rim to beyond the right
        sweep.uHead.value = g > 0 && g < 1 ? lerp(-10, 11, g) : -99;
        if (g > 0 && g < 1.2) { shades.updateMatrixWorld(true); sweep.uInv.value.copy(shades.matrixWorld).invert(); }
        const tw = (t - 0.9) / 0.5, twOn = tw > 0 && tw < 1; // the twinkle as the bar leaves the outer corner
        twinkle.visible = twOn;
        if (twOn) { const a = Math.sin(Math.PI * tw); twinkleM.opacity = a; twinkle.scale.setScalar(Math.max(0.001, 6.5 * a)); twinkle.rotation.z = tw * 1.2; }
        const gone = sstep(1.75, 2.0, t); // then the glasses go: a quick shrink with a small turn, eased in
        shades.visible = gone < 1; shades.scale.setScalar(Math.max(0.001, 1 - gone * gone)); shades.rotation.z = 0.5 * gone * gone;
      }
      root.scale.setScalar(SC * Math.max(0.001, pop)); root.position.y = P.y + L('hop') * SC;
      torso.position.y = BY - L('dy') * 0.9; torso.rotation.set(0.14 * sl, L('tw'), L('tl'));
      torso.scale.set(1 - 0.012 * br, 1 + 0.022 * br, 1 - 0.012 * br);
      sprout.rotation.z = lerp(-L('tl') * 1.6 + 0.08 * Math.sin(t * Math.PI * 2 / BEAT), -0.55 + 0.04 * br, sl);
      legs[0].rotation.z = -L('kL'); legs[1].rotation.z = L('kR');
      arms.forEach((arm, n) => { const key = n ? 'aR' : 'aL'; dA.fromArray(A[key]).lerp(dB.fromArray(B[key]), e).lerp(dB.fromArray(SLEEP[key]), sl).normalize(); arm.quaternion.setFromUnitVectors(DOWN, dA); });
      const shut = sstep(0.3, 0.8, sl); // eyes close once it has settled
      eyes.forEach((m) => { m.scale.y = 1.755 * (1 - 0.88 * shut); });
      glints.forEach((m) => { m.visible = shut < 0.5 && !shades.visible; }); eyes.forEach((m) => { m.visible = !shades.visible; }); // behind the dark lenses
      tongue.visible = shut < 0.5;
      {
        const c = (t - SLEEP_AT - SLEEP_IN) / 3.6, n = Math.floor(c), ph = c - n, ex = 0.5 - 0.5 * Math.cos(ph * Math.PI * 2), q = ((n % 4) + 4) % 4;
        let r = q === 3 ? (ph < 0.82 ? 1.6 + 3.6 * sstep(0, 0.82, ph) : 0) : 1.1 + 1.6 * ex; // the big one, then pop
        if (q === 0) r *= sstep(0, 0.35, ph); // a new one after the pop
        bubble.visible = sl > 0.99 && c > 0 && r > 0.05;
        if (bubble.visible) { bubble.scale.set(r, r * 0.94, r); bubble.position.set(BX + 0.35 * r, BY0 + 0.1 * r, frontZ(BX) + 0.85 * r); }
      }
      zs.forEach((m, n) => {
        const ph = (t - SLEEP_AT - SLEEP_IN + n * (ZZ / 3)) / ZZ, u = ph - Math.floor(ph);
        m.visible = sl > 0.99 && ph > 0;
        if (!m.visible) return;
        m.position.set(7 + u * 7 + Math.sin(u * 5 + n) * 1.2, H + 4 + u * 16, 1);
        m.scale.setScalar(Math.max(0.001, Math.sin(u * Math.PI) * (0.8 + 0.6 * u)));
        m.rotation.set(0, -0.3, -0.25 + 0.3 * Math.sin(u * 4 + n));
      });
    }
    const nodes = [root, torso, sprout, shades, twinkle, ...legs, ...arms, ...eyes, ...zs, bubble];
    return { root, nodes, update, glow: cream };
  })();
  // disco lights while the mascot starts dancing, run like a stage show rather than random party lights: a row of six
  // moving heads above the worktop plays a short programme on the mascot's beat (half a second, bars of four). They
  // switch on one after another, fan out and close in mirror image, cross over, circle in pairs and finally all meet
  // on the mascot. Colours go by pairs mirrored around the middle and step on the beat; each bar opens with a white
  // strobe hit. Pools of light land where the beams meet the stone. It lasts about two and a half bars and fades out,
  // so the code behind it scans cleanly and the joke does not drag on.
  // No real lights: a light added later would recompile every material; these are additive meshes and one emissive.
  const disco = (() => {
    const COLS = ['#ff3d9a', '#33d6ff', '#ffd23d', '#7dff5a', '#a05cff'].map((h) => new T.Color(h)), WHITE = new T.Color('#fff4e6');
    const g = new T.Group(); g.visible = false; scene.add(g);
    const beamGeo = new T.CylinderGeometry(0.004, 0.06, 1, 24, 1, true); beamGeo.translate(0, -0.5, 0); // apex at the top
    const beamM = () => new T.ShaderMaterial({
      uniforms: { color: { value: new T.Color() }, opacity: { value: 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
      vertexShader: 'varying float vH; varying vec3 vN, vV; void main(){ vH=-position.y; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform vec3 color; uniform float opacity; varying float vH; varying vec3 vN, vV; void main(){ float f=pow(abs(dot(normalize(vN),normalize(vV))),1.5); gl_FragColor=vec4(color*opacity*f*(.25+.75*vH)*(1.-smoothstep(.85,1.,vH)),1.); }',
    });
    const poolGeo = new T.PlaneGeometry(1, 1); poolGeo.rotateX(-Math.PI / 2);
    const poolM = () => new T.ShaderMaterial({
      uniforms: { color: { value: new T.Color() }, opacity: { value: 0 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2,
      vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'uniform vec3 color; uniform float opacity; varying vec2 vUv; void main(){ float d=length(vUv-.5)*2.; gl_FragColor=vec4(color*opacity*(1.-smoothstep(.55,1.,d)),1.); }',
    });
    const N = 6, beams = [], pools = [];
    for (let i = 0; i < N; i++) {
      const m = new T.Mesh(beamGeo, beamM()); m.frustumCulled = false; g.add(m); beams.push(m);
      const p = new T.Mesh(poolGeo, poolM()); g.add(p); pools.push(p);
    }
    const base = mascot.root.position, glow = mascot.glow, glowBase = glow.emissive.clone(), tmpC = new T.Color(), up = new V3(0, 1, 0), dir = new V3();
    const hp = new V3(), tg = new V3(), tA = new V3(), tB = new V3(), cA = new T.Color(), cB = new T.Color(), BEAT = 0.5;
    // every head moves like a real moving head: its aim follows the programme through a damped spring (no jumps, a
    // little overshoot on fast moves) and its colour crossfades quickly, so cue changes read as motion, not cuts
    const aim = beams.map(() => new V3()), vel = beams.map(() => new V3()), colNow = beams.map(() => new T.Color()), acc = new V3();
    let fresh = true;
    const swing = (x) => 0.5 - 0.5 * Math.cos(x); // 0..1, smooth at both ends
    // the programme: [start time, cue]; each cue gives a head's aim point (on the stone) and colour, all continuous in time
    const CUES = [[0, 'down'], [1.3, 'fan'], [2.3, 'cross'], [3.3, 'circle'], [4.1, 'focus']];
    function cue(name, i, u, bt, out, col) {
      const beat = Math.floor(bt / BEAT), y = base.y, pair = Math.round(Math.abs(u) * 2.5 - 0.5); // 0 middle, 2 outside
      switch (name) {
        case 'down': out.set(hp.x, y, base.z + 0.04); col.copy(i % 2 ? COLS[0] : COLS[1]); break;
        case 'fan': { // breathes open and closed in mirror image, one cycle per two beats
          const w = 0.16 + 0.34 * swing((bt * Math.PI) / BEAT); out.set(base.x + u * w, y, base.z + 0.05 - 0.04 * Math.abs(u));
          col.copy(COLS[(pair + Math.floor(bt / (2 * BEAT))) % 2 ? 0 : 1]); break;
        }
        case 'cross': { // the left heads sweep to the right and back while the right ones mirror them
          const sw = Math.sin((bt * Math.PI) / (2 * BEAT)); out.set(base.x - u * 0.28 * sw + u * 0.05, y, base.z + 0.06);
          col.copy(COLS[(beat + pair) % COLS.length]); break; // a colour chase from the middle outwards
        }
        case 'circle': { // pairs circle the same way, half a turn apart from their mirror partner
          const ang = (bt * Math.PI) / (2 * BEAT) + (u < 0 ? 0 : Math.PI) + pair * 0.6; out.set(base.x + u * 0.18 + Math.cos(ang) * 0.08, y, base.z + 0.05 + Math.sin(ang) * 0.06);
          col.copy(COLS[Math.floor(bt / (2 * BEAT)) % COLS.length]); break; // all one colour, changing every two beats
        }
        default: out.set(base.x, base.y + 0.09, base.z + 0.02); col.copy(WHITE).lerp(COLS[0], 0.25); // all on the mascot's chest
      }
    }
    let t = 0, k = 0, cueNow = '';
    function update(dt, on, beatT) {
      t = on ? t + dt : 0;
      const snap = SNAP && window.__disco !== undefined;
      if (snap) { t = window.__disco; beatT = t; on = true; } // test hook: a given moment of the disco
      // in over the first beat, a show of about two and a half bars, out over 1.2 s
      k = on && !reduce ? clamp((t - 0.3) / 0.4, 0, 1) * (1 - clamp((t - 4.8) / 1.2, 0, 1)) : 0;
      if (SNAP && window.__disco === undefined) k = 0; // slide pictures show the scannable code
      g.visible = k > 0.001;
      glow.emissive.copy(glowBase);
      if (!g.visible) { fresh = true; return; }
      let c = 0; while (c + 1 < CUES.length && t >= CUES[c + 1][0]) c++;
      const blend = c ? sstep(CUES[c][0], CUES[c][0] + 2 * BEAT, t) : 1, prev = CUES[Math.max(0, c - 1)][1], cur = CUES[c][1]; cueNow = cur;
      const f = beatT / BEAT - Math.floor(beatT / BEAT);
      // a white hit at the start of each bar: a quick rise (no hard cut) and a decay over about a beat
      const xs = (beatT % (4 * BEAT)), strobe = cur === 'down' ? 0 : xs < 0.06 ? xs / 0.06 : Math.exp(-(xs - 0.06) * 6);
      const pulse = 0.85 + 0.15 * swing(f * Math.PI * 2 + Math.PI); // a soft swell on each beat
      const h = Math.min(dt, 0.05), K = 11, cf = 1 - Math.exp(-h * 16);
      for (let i = 0; i < N; i++) {
        const u = (i - (N - 1) / 2) / ((N - 1) / 2), b = beams[i], pl = pools[i];
        hp.set(base.x + u * 0.42, base.y + 0.82, base.z + 0.3 - 0.04 * Math.abs(u)); b.position.copy(hp);
        cue(prev, i, u, beatT, tA, cA); cue(cur, i, u, beatT, tB, cB);
        tg.copy(tA).lerp(tB, blend); cA.lerp(cB, blend);
        if (fresh || snap) { aim[i].copy(tg); vel[i].set(0, 0, 0); colNow[i].copy(cA); }
        else {
          // critically damped spring towards the programme's aim point, and a fast colour crossfade
          acc.copy(tg).sub(aim[i]).multiplyScalar(K * K).addScaledVector(vel[i], -2 * K * 0.85);
          vel[i].addScaledVector(acc, h); aim[i].addScaledVector(vel[i], h);
          colNow[i].lerp(cA, cf);
        }
        cB.copy(colNow[i]).lerp(WHITE, strobe * 0.7);
        // continue the beam down to the stone so its pool lands where it really hits
        dir.copy(aim[i]).sub(hp); const sc = (hp.y - base.y - 0.001) / Math.max(0.05, -dir.y); dir.multiplyScalar(sc);
        const len = dir.length(); b.quaternion.setFromUnitVectors(up, tg.copy(dir).multiplyScalar(-1 / len)); b.scale.set(1, len, 1);
        const onI = sstep(0.3 + i * 0.09, 0.42 + i * 0.09, t); // the heads fade up one after another
        const lvl = k * onI * (pulse + strobe * 0.6);
        b.material.uniforms.color.value.copy(cB); b.material.uniforms.opacity.value = 0.3 * lvl;
        pl.position.copy(hp).add(dir); pl.position.y = base.y + 0.0015;
        const sl = 1 / Math.max(0.35, tg.y); pl.scale.set(0.085, 1, 0.085 * Math.min(2, sl)); pl.rotation.y = Math.atan2(dir.x, dir.z);
        pl.material.uniforms.color.value.copy(cB); pl.material.uniforms.opacity.value = 0.45 * lvl;
      }
      fresh = false;
      // the mascot glows in the colour of the moment (the middle heads'), swelling on the beat and flashing with the strobe
      tmpC.copy(colNow[2]).lerp(colNow[3], 0.5).lerp(WHITE, strobe * 0.8);
      glow.emissive.lerp(tmpC, (0.28 + 0.2 * strobe) * k * (0.7 + 0.3 * swing(f * Math.PI * 2 + Math.PI)));
    }
    if (SNAP) window.__discoCue = () => cueNow;
    return { update, nodes: [g, ...beams, ...pools], get k() { return k; } };
  })();
  let danceT = 0;
  const introQuad = new Float64Array(8); let introSent = false;
  const START_CH = ctx.chIndex('start'), INTRO_S = 3.6, INTRO_HOLD = 0.7 / 3.6, iEye = new V3(), iMid = new V3();
  const spotP = new V3(), spotQ = new V3(), spotR = new V3(), spotUp = new V3(0, 0.08, 0);
  // a tipped-over bag of coffee with a few spilled beans: just life on the worktop now
  const beanGeo = displace(new T.SphereGeometry(0.5, 20, 14), (p) => {
    p.z *= 0.78; p.y *= p.y > 0 ? 0.55 : 0.28;
    const groove = Math.exp(-((p.z / 0.03) ** 2)) * (p.y < 0 ? 1 : 0) * (1 - (p.x / 0.5) ** 2);
    p.y += groove * 0.06 + Math.sin(p.x * 9) * 0.006;
  });
  const beanMat = phys({ color: '#2a170c', roughness: 0.55, clearcoat: 0.25, clearcoatRoughness: 0.4, envMapIntensity: 0.3, normalMap: peelN, normalScale: new T.Vector2(0.15, 0.15) });
  const BAG = new V3(-1.6, 0.92, 0.06); // in front of the espresso machine
  {
    const kraft = surface(256, 256, (u, v) => { const n = fbm(u, v, 30, 30, 3), fib = vn(u * 200, v * 30, 200, 30); return { c: [0.62 + 0.06 * n, 0.47 + 0.05 * n, 0.32 + 0.04 * n], h: fib * 0.4 + n * 0.3, r: 0.85 }; });
    const bag = new T.Group(); bag.position.copy(BAG); bag.rotation.y = 2.6; scene.add(bag);
    const lab = label(256, 256, (c, w, h) => {
      c.drawImage(kraft.col, 0, 0, w, h);
      c.fillStyle = '#f3ecdc'; c.fillRect(w * 0.16, h * 0.2, w * 0.68, h * 0.6);
      c.strokeStyle = '#3a2214'; c.lineWidth = 3; c.strokeRect(w * 0.16 + 6, h * 0.2 + 6, w * 0.68 - 12, h * 0.6 - 12);
      c.fillStyle = '#3a2214'; c.textAlign = 'center'; c.font = `800 38px ${FONT}`; c.fillText('Kaffee', w / 2, h * 0.43);
      c.font = `500 18px ${FONT}`; c.fillText('ganze Bohnen', w / 2, h * 0.53); c.fillText('Röstung mittel', w / 2, h * 0.62); c.font = `700 18px ${FONT}`; c.fillText('500 g', w / 2, h * 0.73);
    });
    const kraftM = std('#ffffff', 0.85, 0, { map: tx(kraft.col, { srgb: true }), roughnessMap: tx(kraft.rough), normalMap: tx(normalCanvas(kraft.H, 256, 256, 2)), normalScale: new T.Vector2(0.4, 0.4) });
    const labM = std('#ffffff', 0.8, 0, { map: lab, normalMap: paperN, normalScale: new T.Vector2(0.3, 0.3) });
    const body = displace(new T.BoxGeometry(0.16, 0.052, 0.09, 24, 6, 12), (p) => { const k = 1 + 0.06 * Math.sin(p.x * 60) * Math.cos(p.z * 40); p.y *= k; if (p.x > 0.06) { const t2 = (p.x - 0.06) / 0.02; p.y *= 1 - t2 * 0.25; } });
    mk(body, [kraftM, kraftM, labM, kraftM, kraftM, kraftM], 0, 0.026, 0, bag);
    mk(new T.PlaneGeometry(0.084, 0.036).rotateY(Math.PI / 2), std('#120a05', 1), 0.0805, 0.026, 0, bag, false);
    mk(RB(0.02, 0.003, 0.094, 0.001), kraftM, 0.083, 0.054, 0, bag).rotation.z = -0.5;
  }
  const beanSpill = [];
  const mouth = new V3(0.1, 0, 0).applyAxisAngle(new V3(0, 1, 0), 2.6).add(BAG);
  while (beanSpill.length < 46) {
    const a = rand() * 6.28, rr = Math.abs((rand() + rand() - 1) * 0.12);
    const P = new V3(mouth.x + Math.cos(a) * rr - 0.04, 0.92, mouth.z + Math.sin(a) * rr * 0.7 + 0.02);
    if (P.z > 0.2 || P.z < -0.4 || P.x > -1.1 || P.x < -2.6) continue;
    beanSpill.push(P);
  }
  // an espresso machine in the coffee corner of the left worktop (the coffee bag and the spilled beans belong to it):
  // brushed steel body, black details, pressure gauge, group head with the portafilter, drip tray with a cup,
  // steam wand, two cups upside down on the warmer, and its cable running along the wall to the socket
  {
    const cm = new T.Group(); cm.position.set(-1.38, 0.92, -0.25); cm.rotation.y = 0.08; scene.add(cm);
    const steel = std('#a9aaa7', 1, 1, { roughnessMap: brushed, envMapIntensity: 0.85 }); // brushed stainless: darker than white, clearly metal
    const black = std('#151515', 0.45, 0.1), blackMatte = std('#1b1b1b', 0.8);
    const porcelain = phys({ color: '#f4f1ea', roughness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.1 });
    const W = 0.26, H = 0.33, Dp = 0.3;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => mk(new T.CylinderGeometry(0.01, 0.012, 0.012, 16), blackMatte, sx * (W / 2 - 0.025), 0.006, sz * (Dp / 2 - 0.03), cm));
    mk(RB(W, H, Dp, 0.018, 4), steel, 0, 0.012 + H / 2, 0, cm);
    mk(RB(W - 0.02, 0.012, Dp - 0.02, 0.005), blackMatte, 0, 0.012 + H + 0.004, 0, cm); // cup warmer plate
    // warmer rail
    const rail = new T.CatmullRomCurve3([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => new V3(x * (W / 2 - 0.012), 0.012 + H + 0.03, z * (Dp / 2 - 0.012))), true);
    mk(new T.TubeGeometry(rail, 64, 0.0035, 8, true), steel, 0, 0, 0, cm);
    // front panel: gauge and two buttons
    const gauge = draw(256, 256, (c, w, h) => {
      c.fillStyle = '#f7f5ef'; c.beginPath(); c.arc(w / 2, h / 2, w / 2, 0, 7); c.fill();
      c.strokeStyle = '#1c1c1c'; c.lineWidth = 3;
      for (let i = 0; i <= 16; i++) { const a = Math.PI * (0.75 + 1.5 * i / 16), r1 = w * 0.42, r2 = i % 4 ? w * 0.38 : w * 0.34; c.beginPath(); c.moveTo(w / 2 + Math.cos(a) * r1, h / 2 + Math.sin(a) * r1); c.lineTo(w / 2 + Math.cos(a) * r2, h / 2 + Math.sin(a) * r2); c.stroke(); }
      c.fillStyle = '#3f8a5c'; c.beginPath(); c.arc(w / 2, h / 2, w * 0.42, Math.PI * (0.75 + 1.5 * 8 / 16), Math.PI * (0.75 + 1.5 * 11 / 16)); c.arc(w / 2, h / 2, w * 0.38, Math.PI * (0.75 + 1.5 * 11 / 16), Math.PI * (0.75 + 1.5 * 8 / 16), true); c.fill();
      c.fillStyle = '#1c1c1c'; c.textAlign = 'center'; c.font = `700 26px ${FONT}`; c.fillText('bar', w / 2, h * 0.72);
      const a = Math.PI * (0.75 + 1.5 * 9 / 16); c.strokeStyle = '#b3261e'; c.lineWidth = 5; c.beginPath(); c.moveTo(w / 2, h / 2); c.lineTo(w / 2 + Math.cos(a) * w * 0.36, h / 2 + Math.sin(a) * w * 0.36); c.stroke();
      c.fillStyle = '#1c1c1c'; c.beginPath(); c.arc(w / 2, h / 2, 9, 0, 7); c.fill();
    }, { srgb: true });
    const gz = Dp / 2 + 0.0015;
    mk(new T.CircleGeometry(0.024, 40), std('#ffffff', 0.15, 0, { map: gauge }), -0.065, 0.27, gz + 0.002, cm, false);
    mk(new T.TorusGeometry(0.025, 0.003, 10, 40), steel, -0.065, 0.27, gz + 0.002, cm);
    [0.045, 0.085].forEach((x, i) => { const b = mk(new T.CylinderGeometry(0.009, 0.009, 0.008, 24), i ? black : std('#2e6b46', 0.4), x, 0.27, gz + 0.004, cm); b.rotation.x = Math.PI / 2; });
    // group head and portafilter
    mk(new T.CylinderGeometry(0.036, 0.036, 0.03, 40), steel, 0, 0.21, gz + 0.03, cm);
    mk(new T.CylinderGeometry(0.031, 0.027, 0.03, 40), steel, 0, 0.183, gz + 0.03, cm);
    const handle = mk(new T.CapsuleGeometry(0.011, 0.1, 8, 16), black, 0.03, 0.18, gz + 0.1, cm); handle.rotation.set(Math.PI / 2 - 0.12, 0, -0.35);
    [-0.012, 0.012].forEach((x) => mk(new T.CylinderGeometry(0.003, 0.003, 0.012, 10), steel, x, 0.162, gz + 0.03, cm)); // spouts
    // drip tray with grille, and an espresso cup on it
    mk(RB(W - 0.02, 0.022, 0.11, 0.006), steel, 0, 0.023, gz + 0.045, cm);
    for (let i = 0; i < 9; i++) mk(new T.BoxGeometry(W - 0.04, 0.002, 0.004), blackMatte, 0, 0.035, gz + 0.005 + i * 0.011, cm, false);
    const cupProf = smooth([[0, 0], [0.02, 0], [0.026, 0.01], [0.029, 0.045], [0.031, 0.05], [0.028, 0.05], [0.026, 0.012], [0, 0.008]], 24);
    const cup = (x, y, z, flip) => { const g2 = new T.Group(); g2.position.set(x, y, z); if (flip) g2.rotation.x = Math.PI; cm.add(g2); mk(lathe(cupProf, 40), porcelain, 0, 0, 0, g2); const hd = mk(new T.TorusGeometry(0.011, 0.003, 8, 24, Math.PI * 1.3), porcelain, 0.032, 0.028, 0, g2); hd.rotation.z = -Math.PI * 0.65; return g2; };
    cup(0, 0.036, gz + 0.03, false);
    mk(new T.CircleGeometry(0.024, 32), std('#2a160b', 0.3), 0, 0.036 + 0.04, gz + 0.03, cm, false).rotation.x = -Math.PI / 2; // espresso with crema
    cup(-0.05, 0.012 + H + 0.06, -0.03, true); cup(0.05, 0.012 + H + 0.06, 0.04, true);
    // steam wand on the right
    const wand = new T.CatmullRomCurve3([new V3(W / 2 + 0.004, 0.27, 0.06), new V3(W / 2 + 0.03, 0.26, 0.09), new V3(W / 2 + 0.035, 0.16, 0.12), new V3(W / 2 + 0.03, 0.09, 0.14)]);
    mk(new T.TubeGeometry(wand, 32, 0.004, 10, false), steel, 0, 0, 0, cm);
    mk(new T.CylinderGeometry(0.012, 0.012, 0.02, 24), black, W / 2 + 0.006, 0.3, 0.06, cm).rotation.z = Math.PI / 2;
    // water tank at the back
    mk(RB(W - 0.06, H - 0.06, 0.05, 0.008), glassMat({ color: '#e6f2f5', thickness: 0.01 }), 0, 0.012 + H / 2, -Dp / 2 - 0.022, cm, false);
    // the cable: out of the back, along the wall to the socket, plug in
    const cable = new T.CatmullRomCurve3([new V3(-1.3, 0.935, -0.39), new V3(-1.24, 0.927, -0.403), new V3(-1.19, 0.93, -0.406), new V3(-1.16, 0.965, -0.407), new V3(-1.15, 1.005, -0.405)]);
    mk(new T.TubeGeometry(cable, 64, 0.003, 8, false), black, 0, 0, 0, scene);
    mk(RB(0.026, 0.034, 0.02, 0.005), std('#ececea', 0.5), -1.15, 1.025, -0.396, scene); // plug in the socket
  }
  const beans = new T.InstancedMesh(beanGeo, beanMat, beanSpill.length);
  {
    const M = new T.Matrix4(), Q = new T.Quaternion(), S = new V3(), E = new T.Euler();
    beanSpill.forEach((P, i) => {
      const sc = 0.012 * (0.9 + rand() * 0.2), flip = rand() < 0.3;
      E.set(flip ? Math.PI : (rand() - 0.5) * 0.2, rand() * 6.28, (rand() - 0.5) * 0.2); Q.setFromEuler(E); S.set(sc, sc, sc);
      P.y = 0.92 + (flip ? 0.275 : 0.14) * sc; M.compose(P, Q, S); beans.setMatrixAt(i, M);
    });
  }
  beans.castShadow = true; beans.receiveShadow = true;
  scene.add(beans);

  // ------------------------------------------------------------------ camera pipeline: HDR, bloom, depth of field, grade
  // The 3D scene renders into its own target: multisampled (MSAA only where it helps, at geometry edges) and with a
  // depth texture that the occlusion pass and the depth of field read, so neither renders the scene again. The post
  // steps then work on plain (non-multisampled) buffers instead of resolving MSAA after every step.
  // Bright edges: every material writes its colour compressed, c / (1 + max(c)) (see karisPatch), so the MSAA resolve
  // averages an edge between a lamp and a dark wall the way it will look after tone mapping instead of turning the
  // whole edge pixel white. The first post step expands it again.
  const samples = R.capabilities.isWebGL2 ? 4 : 0;
  const sceneRT = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, samples });
  sceneRT.depthTexture = new T.DepthTexture(2, 2); sceneRT.depthTexture.type = T.UnsignedIntType;
  const KARIS = { value: 1 };
  const rt = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType });
  const composer = new T.EffectComposer(R, rt);
  // Glass. three.js refracts by drawing every opaque object a second time each frame into a target of its own (plus
  // a mip chain): about 40 % of a frame with the fridge open, and the same pass runs for two small jars at the back.
  // That second drawing is the room this pass is about to draw anyway, so it is reused: (1) the room without glass
  // and without transparent things, (2) its image copied into a mip-mapped texture, (3) the glass, refracting that
  // texture, then the transparent things (mist, light beams), as three orders them. The resolve after
  // (1) discards the multisampled colour (depth stays), so (3) starts with a quad that writes it back. three's own
  // glass pass still runs in (3), with nothing to draw but that quad, at 1/32 size.
  const GLASS_L = 6;
  const opaque = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, depthBuffer: false });
  const GLASS_SRC = { pkOpaque: { value: opaque.texture }, pkOpaqueSize: { value: new T.Vector2(1, 1) }, pkOpaqueOn: { value: 0 } };
  const fsVert = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
  const copyQ = new T.FullScreenQuad(new T.ShaderMaterial({ uniforms: { t: { value: sceneRT.texture } }, depthTest: false, depthWrite: false, vertexShader: fsVert,
    fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor=texture2D(t,vUv); }' }));
  const restore = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: { t: { value: opaque.texture } }, depthTest: false, depthWrite: false, vertexShader: fsVert,
    fragmentShader: 'uniform sampler2D t; void main(){ gl_FragColor=texelFetch(t,ivec2(gl_FragCoord.xy),0); }' }));
  restore.frustumCulled = false; restore.renderOrder = -1e6; restore.layers.set(GLASS_L); scene.add(restore);
  restore.material.userData.karis = true; // it writes back colour that is compressed already (see karisPatch)
  let drawables = null, shadowCams = null; const shadowMasks = [];
  const glassFr = new T.Frustum(), glassPM = new T.Matrix4();
  // per frame without allocating: these ran over every drawable each frame and made a small array per object
  const anyMat = (o, f) => { const m = o.material; if (!Array.isArray(m)) return !!m && f(m); for (let i = 0; i < m.length; i++) if (m[i] && f(m[i])) return true; return false; };
  const isGlassM = (m) => m.transmission > 0, isLateM = (m) => m.transmission > 0 || m.transparent;
  const isLate = (o) => anyMat(o, isLateM);
  // the meshes with refracting glass: transmission only changes with the quality level, which clears this list
  let glassObjs = null; const glassChanged = () => { glassObjs = null; };
  const lateList = [], earlyList = [];
  const shown = (o) => { if (!o.visible) return false; for (let q = o.parent; q; q = q.parent) if (!q.visible) return false; return true; };
  // what (3) draws: glass that three would draw this frame (refracting, shown, in view) decides whether the split
  // is needed at all; then every shown glass and transparent thing the camera sees goes into (3)
  function lateThisFrame() {
    if (!drawables) {
      drawables = []; shadowCams = []; scene.traverse((o) => {
        if ((o.isMesh || o.isSprite || o.isPoints || o.isLine) && o !== restore && o.layers.isEnabled(0)) { drawables.push(o); o.layers.enable(GLASS_L); }
        if (o.isLight) o.layers.enable(GLASS_L); // three only lights with the lights the camera's layers see
        if (o.isLight && o.shadow) shadowCams.push(o.shadow.camera);
      });
    }
    glassFr.setFromProjectionMatrix(glassPM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    if (!glassObjs) glassObjs = drawables.filter((o) => o.isMesh && anyMat(o, isGlassM));
    let any = false; for (let i = 0; i < glassObjs.length && !any; i++) { const o = glassObjs[i]; any = shown(o) && (!o.frustumCulled || glassFr.intersectsObject(o)); }
    if (!any) return null;
    lateList.length = 0; earlyList.length = 0;
    for (let i = 0; i < drawables.length; i++) { const o = drawables[i]; if (o.visible) (isLate(o) ? lateList : earlyList).push(o); }
    return lateList;
  }
  const scenePass = (() => {
    const p = new T.Pass(); p.needsSwap = true;
    const q = new T.FullScreenQuad(new T.ShaderMaterial({ uniforms: { t: { value: sceneRT.texture } }, depthTest: false, depthWrite: false,
      vertexShader: fsVert,
      fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ vec4 c=texture2D(t,vUv); float m=max(max(c.r,c.g),c.b); if(m>0.995) c.rgb*=0.995/m; c.rgb/=1.0-min(m,0.995); gl_FragColor=c; }' }));
    p.render = (r, writeBuffer) => {
      r.setRenderTarget(sceneRT);
      cam.updateMatrixWorld(); const late = lateThisFrame();
      if (!late) r.render(scene, cam);
      else {
        // (3) sees only its layer: everything else is kept out of it for that render
        const early = earlyList;
        // the late things leave the camera's layer, not the scene: a shadow map redrawn in this render must still see
        // them (without the glass shelves, cups on them throw shadows through the glass). Shadows test their own
        // camera's layers when those name more than layer 0
        for (let i = 0; i < shadowCams.length; i++) { shadowMasks[i] = shadowCams[i].layers.mask; shadowCams[i].layers.mask = 1 | (1 << GLASS_L); }
        for (let i = 0; i < late.length; i++) late[i].layers.disable(0);
        r.render(scene, cam);
        for (let i = 0; i < late.length; i++) late[i].layers.enable(0);
        for (let i = 0; i < shadowCams.length; i++) shadowCams[i].layers.mask = shadowMasks[i];
        if (opaque.width !== sceneRT.width || opaque.height !== sceneRT.height) { opaque.setSize(sceneRT.width, sceneRT.height); GLASS_SRC.pkOpaqueSize.value.set(sceneRT.width, sceneRT.height); }
        r.setRenderTarget(opaque); copyQ.render(r); // its mips are made when the render ends
        const bg = scene.background, ac = r.autoClear, lm = cam.layers.mask, ts = r.transmissionResolutionScale;
        scene.background = null; r.autoClear = false; cam.layers.set(GLASS_L); r.transmissionResolutionScale = 1 / 32; GLASS_SRC.pkOpaqueOn.value = 1;
        restore.visible = sceneRT.samples > 0; // without multisampling nothing was discarded
        for (let i = 0; i < early.length; i++) early[i].visible = false;
        r.setRenderTarget(sceneRT); r.render(scene, cam);
        for (let i = 0; i < early.length; i++) early[i].visible = true;
        scene.background = bg; r.autoClear = ac; cam.layers.mask = lm; r.transmissionResolutionScale = ts; GLASS_SRC.pkOpaqueOn.value = 0;
      }
      r.setRenderTarget(p.renderToScreen ? null : writeBuffer); q.render(r);
    };
    return p;
  })();
  composer.addPass(scenePass);
  function karisPatch(m) {
    if (m.userData.karis) return; m.userData.karis = true;
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey();
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      sh.uniforms.uKaris = KARIS;
      let f = sh.fragmentShader;
      // refraction samples the opaque scene, which was written compressed too
      if (f.includes('#include <transmission_pars_fragment>')) { Object.assign(sh.uniforms, GLASS_SRC); f = f.replace('#include <transmission_pars_fragment>', T.ShaderChunk.transmission_pars_fragment
        .replace('uniform sampler2D transmissionSamplerMap;', 'uniform sampler2D transmissionSamplerMap;\n uniform sampler2D pkOpaque; uniform vec2 pkOpaqueSize; uniform float pkOpaqueOn;')
        .replace('float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );', 'if (pkOpaqueOn > 0.5) return textureBicubic( pkOpaque, fragCoord.xy, log2( pkOpaqueSize.x ) * applyIorToRoughness( roughness, ior ) );\n float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );')
        .replace('transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );', 'transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );\n transmittedLight.rgb /= max(1.0 - uKaris * max(max(transmittedLight.r, transmittedLight.g), transmittedLight.b), 1e-3);')); }
      // point lights are soft fills here (bounce light, fridge fills): diffuse only, no specular glint (a real fill
      // comes from a large surface, so it never shows as a sharp dot in glossy tiles or chrome), and cheaper
      if (f.includes('#include <lights_fragment_begin>') && /STANDARD|PHYSICAL/.test(f)) {
        const call = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );', lfb = T.ShaderChunk.lights_fragment_begin, at = lfb.indexOf(call); // the first call is the point-light loop
        if (at < 0) throw new Error('three.js lights_fragment_begin changed');
        f = f.replace('#include <lights_fragment_begin>', lfb.slice(0, at) + 'reflectedLight.directDiffuse += saturate( dot( geometryNormal, directLight.direction ) ) * directLight.color * BRDF_Lambert( material.diffuseColor );' + lfb.slice(at + call.length));
      }
      const i = f.lastIndexOf('}');
      sh.fragmentShader = 'uniform float uKaris;\n' + f.slice(0, i) + '\n  gl_FragColor.rgb /= 1.0 + uKaris * max(max(gl_FragColor.r, gl_FragColor.g), max(gl_FragColor.b, 0.0));\n' + f.slice(i);
    };
    m.customProgramCacheKey = () => prevKey + '|karis';
    m.needsUpdate = true;
  }
  // ambient occlusion + one-bounce screen-space indirect light (colour bleeding), half resolution, edge-aware blur
  const aoHide = [];
  const aogi = (() => {
    const half = { type: T.HalfFloatType };
    const nrt = new T.WebGLRenderTarget(2, 2, half); // view-space normals, reconstructed from the scene's depth
    const art = new T.WebGLRenderTarget(2, 2, half), brt = new T.WebGLRenderTarget(2, 2, half);
    const common = { tDepth: { value: sceneRT.depthTexture }, near: { value: cam.near }, far: { value: cam.far }, res: { value: new T.Vector2(2, 2) }, projInfo: { value: new T.Vector4() } };
    const vs = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
    // view-space position from depth without the inverse projection matrix: z with one division, x and y from the
    // projection's scale and offset terms (projInfo = P[0][0], P[1][1], P[2][0], P[2][1]; the offsets carry the
    // sub-pixel jitter of the still-image refinement). Same result as invProj * ndc, a fraction of the arithmetic.
    const VIEWPOS = `uniform float near, far; uniform vec4 projInfo;
        vec3 viewPosD(vec2 uv, float d){ float z=(near*far)/((far-near)*d-far); return vec3(-z*((uv*2.-1.)+projInfo.zw)/projInfo.xy, z); }`;
    const aoMat = new T.ShaderMaterial({
      defines: { SAMPLES: 16 },
      uniforms: Object.assign({ tNormal: { value: nrt.texture }, tColor: { value: null }, proj: { value: cam.projectionMatrix }, radius: { value: 0.28 }, bias: { value: 0.012 }, gi: { value: 2.2 } }, common),
      vertexShader: vs,
      fragmentShader: `
        uniform sampler2D tDepth, tNormal, tColor; uniform mat4 proj; uniform vec2 res; uniform float radius, bias, gi; varying vec2 vUv;
        ${VIEWPOS}
        float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
        void main(){
          float d=texture2D(tDepth,vUv).x; if(d>=.99999){ gl_FragColor=vec4(0.,0.,0.,1.); return; }
          vec3 P=viewPosD(vUv,d); vec3 N=normalize(texture2D(tNormal,vUv).xyz*2.-1.);
          float a=hash(vUv*res)*6.2831853; vec3 rv=vec3(cos(a),sin(a),0.);
          // rv can fall (almost) along N: its projection is then zero and normalize() NaN, which the blur spreads into a
          // flickering square without occlusion; take a fixed other direction there
          vec3 tp=rv-N*dot(rv,N); if(dot(tp,tp)<1e-6) tp=vec3(-N.y,N.x,0.); vec3 Tn=normalize(tp); vec3 Bn=cross(N,Tn); mat3 TBN=mat3(Tn,Bn,N);
          float occ=0.; vec3 ind=vec3(0.);
          for(int i=0;i<SAMPLES;i++){
            float fi=float(i); float z=1.-(fi+.5)/float(SAMPLES); float r=sqrt(1.-z*z); float ph=fi*2.3999632+a*.0;
            float sc=mix(.12,1.,pow((fi+1.)/float(SAMPLES),2.));
            vec3 S=P+TBN*vec3(cos(ph)*r,sin(ph)*r,z)*radius*sc;
            vec4 o=proj*vec4(S,1.); vec2 su=o.xy/o.w*.5+.5;
            if(su.x<0.||su.x>1.||su.y<0.||su.y>1.) continue;
            float sd=texture2D(tDepth,su).x; if(sd>=.99999) continue; // nothing drawn there (cleared or clipped)
            vec3 Q=viewPosD(su,sd);
            float rc=smoothstep(0.,1.,radius/max(abs(P.z-Q.z),1e-4));
            occ+=(Q.z>=S.z+bias?1.:0.)*rc;
            vec3 dv=Q-P; float dl=length(dv); vec3 dn=dv/max(dl,1e-4);
            float g=max(dot(N,dn),0.)*step(dl,radius*2.5);
            if(g<=0.) continue; // behind the surface or too far: no light from there, skip its two texture reads
            vec3 Nq=normalize(texture2D(tNormal,su).xyz*2.-1.);
            ind+=min(texture2D(tColor,su).rgb,vec3(32.))*(g*max(dot(Nq,-dn),0.)/(1.+dl*dl*30.));
          }
          gl_FragColor=vec4(ind/float(SAMPLES)*gi, 1.-occ/float(SAMPLES));
        }`,
    });
    const blurMat = new T.ShaderMaterial({
      uniforms: Object.assign({ tAO: { value: null }, tNormal: { value: nrt.texture }, dir: { value: new T.Vector2(1, 0) } }, common),
      vertexShader: vs,
      fragmentShader: `
        uniform sampler2D tAO, tNormal; uniform vec2 dir, res; varying vec2 vUv;
        float vz(vec2 uv){ return texture2D(tNormal,uv).a; }
        void main(){ float z0=vz(vUv); vec4 s=vec4(0.); float ws=0.;
          for(int i=-5;i<=5;i++){ vec2 uv=vUv+dir/res*float(i)*1.4; float w=exp(-float(i*i)/12.)*exp(-abs(vz(uv)-z0)*18.); s+=texture2D(tAO,uv)*w; ws+=w; }
          gl_FragColor=s/max(ws,1e-4); }`,
    });
    const compMat = new T.ShaderMaterial({
      uniforms: { tDiffuse: { value: null }, tAO: { value: brt.texture }, strength: { value: 0.8 } },
      vertexShader: vs,
      fragmentShader: `
        uniform sampler2D tDiffuse, tAO; uniform float strength; varying vec2 vUv;
        bool bad(vec4 v){ return !(all(lessThan(abs(v),vec4(6e4)))); } // true for NaN and Inf
        void main(){ vec4 c=texture2D(tDiffuse,vUv); vec4 a=texture2D(tAO,vUv); if(bad(a)) a=vec4(0.,0.,0.,1.);
          float lum=dot(c.rgb,vec3(.2126,.7152,.0722));
          float ao=mix(1.,min(1.,a.a/clamp(c.a,.04,1.)),strength*(1.-.45*smoothstep(.6,2.,lum))); // alpha < 1: baked occlusion, already applied
          gl_FragColor=vec4(c.rgb*ao + a.rgb*(.18+.82*min(lum*1.6,1.)), 1.); }`,
    });
    const quad = new T.FullScreenQuad(null);
    const pass = new T.Pass();
    pass.needsSwap = true;
    pass.depthTexture = sceneRT.depthTexture;
    // normals from depth: of the left/right and up/down neighbours, take the closer one (no smearing across edges)
    const nMat = new T.ShaderMaterial({ uniforms: Object.assign({ texel: { value: new T.Vector2(1, 1) } }, common), depthTest: false, depthWrite: false, vertexShader: vs,
      fragmentShader: `uniform sampler2D tDepth; uniform vec2 texel; varying vec2 vUv;
        ${VIEWPOS}
        vec3 vp(vec2 uv){ return viewPosD(uv,texture2D(tDepth,uv).x); }
        void main(){ vec3 P=vp(vUv);
          vec3 r=vp(vUv+vec2(texel.x,0.))-P, l=P-vp(vUv-vec2(texel.x,0.)), u=vp(vUv+vec2(0.,texel.y))-P, d=P-vp(vUv-vec2(0.,texel.y));
          vec3 dx=abs(r.z)<abs(l.z)?r:l, dy=abs(u.z)<abs(d.z)?u:d;
          vec3 n=cross(dx,dy); float l2=dot(n,n);
          // a clipped neighbour (depth cleared to the far plane, e.g. with the camera against the door) gives a zero
          // or infinite cross product; normalize() of that is NaN, which the blur would spread into a black square
          // alpha: view depth, for the blur (pixels with nothing drawn get a far value, so the blur ignores them)
          gl_FragColor=vec4((l2>1e-24&&l2<1e24?n*inversesqrt(l2):vec3(0.,0.,1.))*.5+.5,P.z); }` });
    // finer occlusion buffers on low-density screens, where stair-steps show most
    let lastW = 2, lastH = 2, scaleOverride = null;
    pass.setQuality = (samples, scale) => { if (aoMat.defines.SAMPLES !== samples) { aoMat.defines.SAMPLES = samples; aoMat.needsUpdate = true; } scaleOverride = scale; pass.setSize(lastW, lastH); };
    pass.setSize = (w2, h2) => { lastW = w2; lastH = h2; const sc = scaleOverride || (PR >= 1.5 ? 0.5 : 0.75); const W2 = Math.max(1, Math.floor(w2 * sc)), H2 = Math.max(1, Math.floor(h2 * sc)); [nrt, art, brt].forEach((t3) => t3.setSize(W2, H2)); common.res.value.set(W2, H2); };
    pass.render = (r, writeBuffer, readBuffer) => {
      // 1) view-space normals, reconstructed from the depth the scene pass already wrote (no second scene render)
      common.near.value = cam.near; common.far.value = cam.far;
      const pe = cam.projectionMatrix.elements; common.projInfo.value.set(pe[0], pe[5], pe[8], pe[9]);
      nMat.uniforms.texel.value.set(1 / sceneRT.width, 1 / sceneRT.height); quad.material = nMat; r.setRenderTarget(nrt); quad.render(r);
      // 2) occlusion + indirect, 3) edge-aware blur, 4) composite
      aoMat.uniforms.tColor.value = readBuffer.texture; quad.material = aoMat; r.setRenderTarget(art); quad.render(r);
      blurMat.uniforms.tAO.value = art.texture; blurMat.uniforms.dir.value.set(1, 0); quad.material = blurMat; r.setRenderTarget(brt); quad.render(r);
      blurMat.uniforms.tAO.value = brt.texture; blurMat.uniforms.dir.value.set(0, 1); r.setRenderTarget(art); quad.render(r);
      compMat.uniforms.tAO.value = art.texture; compMat.uniforms.tDiffuse.value = readBuffer.texture; quad.material = compMat;
      r.setRenderTarget(pass.renderToScreen ? null : writeBuffer); quad.render(r);
    };
    return pass;
  })();
  composer.addPass(aogi);
  // Temporal anti-aliasing. MSAA only smooths geometry edges, and only within one frame: while the camera travels,
  // highlights on chrome and bevels, normal-mapped detail and alpha-tested leaves still crawl. Here every frame is
  // rendered with the camera shifted by a different fraction of a pixel (Halton 2,3, eight positions), and blended
  // with the frames before it: supersampling spread over time, the same idea as the still-image refinement, but
  // also while things move. The kitchen is static and almost only the camera moves, so each pixel's position last
  // frame follows from its depth and the two camera matrices; no motion vectors are needed. What actually moved (the
  // door, products, the mascot) is caught by two checks: the history is clipped to the colour range of the pixel's
  // neighbourhood, and it is given less weight where its stored depth does not match where the point should have been.
  // Runs before depth of field, bloom and grain (the grain changes every frame and must not be smeared).
  // Things that do move (the hovering phone above all, whose screen text would otherwise smear) get motion vectors:
  // only the meshes whose matrix changed since the last frame are drawn once more into a small buffer, with their
  // current and previous position. Usually that is the phone alone, a dozen draw calls.
  // One full-screen pass and a copy; in exchange the high level needs less MSAA and SMAA is not needed at all.
  const TAA_ON = !/[?&]taa=0/.test(location.search) && (!SNAP || /[?&]taa=1/.test(location.search));
  const taa = (() => {
    const pass = new T.Pass(); pass.needsSwap = true; pass.enabled = TAA_ON;
    const o = { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter };
    let ha = new T.WebGLRenderTarget(2, 2, o), hb = new T.WebGLRenderTarget(2, 2, o);
    const unj = new T.Matrix4(), prevVP = new T.Matrix4(), invVP = new T.Matrix4();
    const U = { tCur: { value: null }, tHist: { value: null }, tDepth: { value: sceneRT.depthTexture }, invVP: { value: invVP }, prevVP: { value: prevVP },
      texel: { value: new T.Vector2(0.5, 0.5) }, near: { value: cam.near }, far: { value: cam.far }, reset: { value: 1 }, tVel: { value: null }, velOn: { value: 0 } };
    const mat = new T.ShaderMaterial({ uniforms: U, depthTest: false, depthWrite: false, vertexShader: fsVert, fragmentShader: `
      uniform sampler2D tCur, tHist, tDepth, tVel; uniform mat4 invVP, prevVP; uniform vec2 texel; uniform float near, far, reset, velOn; varying vec2 vUv;
      // blending happens on compressed colour (c / (1 + max)), so one bright pixel cannot dominate an edge
      vec3 cmp(vec3 c){ return c / (1.0 + max(max(c.r, c.g), c.b)); }
      vec3 toY(vec3 c){ return vec3(0.25 * c.r + 0.5 * c.g + 0.25 * c.b, 0.5 * c.r - 0.5 * c.b, -0.25 * c.r + 0.5 * c.g - 0.25 * c.b); }
      vec3 fromY(vec3 y){ return vec3(y.x + y.y - y.z, y.x + y.z, y.x - y.y - y.z); }
      float linZ(float d){ return near * far / (far - (far - near) * d); }
      bool bad(vec4 v){ return !(all(lessThan(abs(v), vec4(6e4)))); }
      // history read with a Catmull-Rom filter in five bilinear taps: bilinear alone would soften it a little more every frame
      vec4 hist(vec2 uv){
        vec2 sp = uv / texel, tc = floor(sp - 0.5) + 0.5, f = sp - tc;
        vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
        vec2 w12 = w1 + w2, t0 = (tc - 1.0) * texel, t3 = (tc + 2.0) * texel, t12 = (tc + w2 / w12) * texel;
        float a = w12.x * w0.y, b = w0.x * w12.y, c = w12.x * w12.y, d = w3.x * w12.y, e = w12.x * w3.y;
        vec4 r = texture2D(tHist, vec2(t12.x, t0.y)) * a + texture2D(tHist, vec2(t0.x, t12.y)) * b + texture2D(tHist, t12) * c + texture2D(tHist, vec2(t3.x, t12.y)) * d + texture2D(tHist, vec2(t12.x, t3.y)) * e;
        return max(r / (a + b + c + d + e), 0.0);
      }
      void main(){
        vec4 cur = texture2D(tCur, vUv); vec3 c = cmp(max(cur.rgb, 0.0));
        // neighbourhood: colour range (mean and spread) and the nearest depth, so edges follow the foreground object
        vec3 m1 = vec3(0.0), m2 = vec3(0.0), lo = vec3(1e9), hi = vec3(-1e9); float dn = 1.0; vec2 duv = vUv;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec2 uv = vUv + vec2(float(i), float(j)) * texel;
          vec3 y = toY(cmp(max(texture2D(tCur, uv).rgb, 0.0))); m1 += y; m2 += y * y; lo = min(lo, y); hi = max(hi, y);
          if (i * j == 0) { float d = texture2D(tDepth, uv).r; if (d < dn) { dn = d; duv = uv; } } // nearest depth: the cross is enough
        }
        vec3 mean = m1 / 9.0, sd = sqrt(max(m2 / 9.0 - mean * mean, 0.0));
        lo = max(lo, mean - sd); hi = min(hi, mean + sd); // tight: changing content (the phone's screen) leaves no trail
        // where this point was a frame ago
        vec4 wp = invVP * vec4(duv * 2.0 - 1.0, dn * 2.0 - 1.0, 1.0); wp /= wp.w;
        vec4 pp = prevVP * wp; vec2 puv = pp.xy / pp.w * 0.5 + 0.5 + (vUv - duv); float pz = pp.w;
        // a moving object: its own motion, if the velocity buffer holds the surface that is actually visible here
        if (velOn > 0.5) { vec4 mv = texture2D(tVel, duv); float zn = linZ(dn); if (mv.z > 0.0 && abs(mv.z - zn) < 0.03 * zn) { puv = vUv - mv.xy; pz = mv.w; } }
        // more of the new frame the faster the point moves across the screen: history resampled every frame softens
        float vel = length((puv - vUv) / texel);
        float w = mix(0.1, 0.25, smoothstep(0.5, 6.0, vel));
        if (reset > 0.5 || any(lessThan(puv, vec2(0.0))) || any(greaterThan(puv, vec2(1.0)))) w = 1.0;
        vec4 h = hist(puv);
        if (bad(h)) w = 1.0;
        // stored depth against expected depth: a moved object or a surface that just came into view
        // the closest of it and its four neighbours: at an edge the nearest depth flips between foreground and
        // background as the sub-pixel jitter moves, and taken alone that read as movement, so edges threw their
        // history away every other frame and showed the raw, stair-stepped sample (dotted outlines)
        float hz = h.a;
        for (int k = 0; k < 4; k++) { vec2 o = k == 0 ? vec2(texel.x, 0.0) : k == 1 ? vec2(-texel.x, 0.0) : k == 2 ? vec2(0.0, texel.y) : vec2(0.0, -texel.y);
          float a2 = texture2D(tHist, puv + o).a; if (abs(a2 - pz) < abs(hz - pz)) hz = a2; }
        float dz = abs(hz - pz) / max(pz, 1e-3);
        w = max(w, 0.6 * smoothstep(0.02, 0.1, dz));
        vec3 hy = clamp(toY(h.rgb), lo, hi);
        // the clamp is a box in YCoCg: for a saturated colour (the green scan beam) its corners lie outside RGB, and
        // the negative channels that come back turned to black specks in the beam
        vec3 res = max(fromY(mix(hy, toY(c), w)), 0.0);
        if (bad(vec4(res, 0.0))) res = c;
        gl_FragColor = vec4(res, linZ(dn)); // the nearest depth around it, like the lookup above: silhouettes stay consistent
      }` });
    // back to the scene's linear colour for the following steps
    const outMat = new T.ShaderMaterial({ uniforms: { t: { value: null }, texel: U.texel, sharp: { value: 0.35 } }, depthTest: false, depthWrite: false, vertexShader: fsVert,
      // with a light sharpen (the cross of four neighbours) that gives back what the blending softened
      fragmentShader: `uniform sampler2D t; uniform vec2 texel; uniform float sharp; varying vec2 vUv;
        void main(){
          vec3 c = texture2D(t, vUv).rgb;
          vec3 n = texture2D(t, vUv + vec2(texel.x, 0.0)).rgb + texture2D(t, vUv - vec2(texel.x, 0.0)).rgb + texture2D(t, vUv + vec2(0.0, texel.y)).rgb + texture2D(t, vUv - vec2(0.0, texel.y)).rgb;
          c = clamp(c + (c - n * 0.25) * sharp, min(c, n * 0.25) * 0.8, max(c, n * 0.25) * 1.25 + 0.002);
          float m = min(max(max(c.r, c.g), c.b), 0.995); gl_FragColor = vec4(c / (1.0 - m), 1.0); }` });
    const copyHist = new T.ShaderMaterial({ uniforms: { t: { value: null } }, depthTest: false, depthWrite: false, vertexShader: fsVert,
      fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = texture2D(t, vUv); }' });
    const quad = new T.FullScreenQuad(mat);
    // motion vectors of moving meshes: screen offset since the last frame (unjittered) and view depth now and then
    // its own layer: 7 holds the moving things' shadow casters (renderDyn), and a caster that stood still was taken off
    // it here, so everything lost its shadow the moment it came to rest
    const VEL_L = 9, velRT = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
    const curVP = new T.Matrix4(), VU = { prevModel: { value: new T.Matrix4() }, prevVPv: { value: prevVP }, curVPv: { value: curVP } };
    const velMat = new T.ShaderMaterial({ uniforms: VU, side: T.DoubleSide,
      vertexShader: `uniform mat4 prevModel, prevVPv, curVPv; varying vec4 vC, vP;
        void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vC = curVPv * w; vP = prevVPv * (prevModel * vec4(position, 1.0)); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec4 vC, vP; void main(){ gl_FragColor = vec4((vC.xy / vC.w - vP.xy / vP.w) * 0.5, vC.w, vP.w); }` });
    // an object can reach this layer without a stored matrix (a clone copies layers but not the Matrix4, a mesh added
    // between two refreshes of the list): it then counts as not moved instead of stopping the frame loop
    velMat.onBeforeRender = (r, sc, c, g, obj) => { const p = obj.userData.taaPrev; VU.prevModel.value.copy(p && p.isMatrix4 ? p : obj.matrixWorld); velMat.uniformsNeedUpdate = true; };
    let movers = null, moversAt = 0;
    const velCC = new T.Color();
    const usable = (o) => o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !o.morphTargetInfluences &&
      [].concat(o.material).every((m) => m && !(m.transmission > 0) && !(m.transparent && !(m.alphaTest > 0)) && m.colorWrite !== false);
    function velocity(r) {
      if (!movers || frameNo - moversAt > 120) { movers = []; moversAt = frameNo; dynamicRoots().forEach((root) => root.traverse((o) => { if (usable(o)) movers.push(o); })); }
      let any = false;
      for (const o of movers) {
        const p2 = o.userData.taaPrev;
        if (!p2 || !p2.isMatrix4) { o.userData.taaPrev = o.matrixWorld.clone(); o.layers.disable(VEL_L); continue; }
        const moved = !p2.equals(o.matrixWorld);
        if (moved) { o.layers.enable(VEL_L); any = true; } else o.layers.disable(VEL_L);
      }
      U.velOn.value = any ? 1 : 0;
      if (any) {
        const bg = scene.background, ov = scene.overrideMaterial, lm = cam.layers.mask, cc = r.getClearColor(velCC), ca = r.getClearAlpha(), sm = r.shadowMap.needsUpdate;
        scene.background = null; scene.overrideMaterial = velMat; cam.layers.set(VEL_L); r.setClearColor(0x000000, 0); r.shadowMap.needsUpdate = false;
        r.setRenderTarget(velRT); r.clear(); r.render(scene, cam);
        scene.background = bg; scene.overrideMaterial = ov; cam.layers.mask = lm; r.setClearColor(cc, ca); r.shadowMap.needsUpdate = sm;
      }
      for (const o of movers) if (o.userData.taaPrev) o.userData.taaPrev.copy(o.matrixWorld);
    }
    let fresh = true;
    pass.reset = () => { fresh = true; };
    // the history resample (below) runs only when the size changes with a history in hand, the first time on the
    // first camera move at the high level: compiled while loading instead
    pass.warm = () => { const tmp = new T.WebGLRenderTarget(2, 2, o), prev = R.getRenderTarget(); copyHist.uniforms.t.value = ha.texture; quad.material = copyHist; R.setRenderTarget(tmp); quad.render(R); R.setRenderTarget(prev); tmp.dispose(); };
    pass.setSize = (w2, h2) => {
      if (ha.width === w2 && ha.height === h2) return;
      velRT.setSize(w2, h2); U.tVel.value = velRT.texture; R.initRenderTarget(velRT); // allocated now: it is first drawn into when something moves, which was the first step of the talk
      // the resolution drops while the camera travels: keep the history, resampled to the new size, instead of starting over
      const na = new T.WebGLRenderTarget(w2, h2, o), nb = new T.WebGLRenderTarget(w2, h2, o);
      if (!fresh && ha.width > 2) { copyHist.uniforms.t.value = ha.texture; quad.material = copyHist; const prev = R.getRenderTarget(); R.setRenderTarget(na); quad.render(R); R.setRenderTarget(prev); }
      ha.dispose(); hb.dispose(); ha = na; hb = nb; U.texel.value.set(1 / w2, 1 / h2);
    };
    const unjitter = () => {
      const v = cam.view, on = v && v.enabled;
      if (on) { v.enabled = false; cam.updateProjectionMatrix(); }
      unj.copy(cam.projectionMatrix); if (on) { v.enabled = true; cam.updateProjectionMatrix(); }
    };
    pass.render = (r, writeBuffer, readBuffer) => {
      // the unjittered view-projection, kept for the next frame, and its inverse: the output pixel stands for the
      // unjittered image, so where it was a frame ago is found without this frame's sub-pixel shift. (With the
      // jittered inverse the history was read up to half a pixel off, a different way every frame, and the whole
      // picture shimmered while the camera moved or the idle motion ran, until the still image took over.)
      unjitter(); curVP.multiplyMatrices(unj, cam.matrixWorldInverse);
      invVP.copy(unj).invert().premultiply(cam.matrixWorld);
      velocity(r);
      U.tCur.value = readBuffer.texture; U.tHist.value = ha.texture; U.reset.value = fresh ? 1 : 0;
      U.near.value = cam.near; U.far.value = cam.far;
      quad.material = mat; r.setRenderTarget(hb); quad.render(r);
      outMat.uniforms.t.value = hb.texture; quad.material = outMat; r.setRenderTarget(pass.renderToScreen ? null : writeBuffer); quad.render(r);
      const t = ha; ha = hb; hb = t; fresh = false;
      prevVP.copy(curVP);
    };
    // the shift for the next frame, in pixels of the render size (the still-image refinement sets its own)
    let idx = 0;
    pass.jitter = (halton) => {
      if (!pass.enabled) return false;
      const bw = R.domElement.width, bh = R.domElement.height; idx = (idx % 8) + 1;
      cam.setViewOffset(bw, bh, halton(idx, 2) - 0.5, halton(idx, 3) - 0.5, bw, bh); return true;
    };
    return pass;
  })();
  composer.addPass(taa);
  // the dust motes, on top of the smoothed image (see motesMat); without TAA they are part of the scene as before
  const motePass = (() => {
    const pass = new T.Pass(); pass.needsSwap = false; pass.enabled = TAA_ON;
    pass.render = (r, writeBuffer, readBuffer) => {
      MOTE_U.moteDepth.value = sceneRT.depthTexture; MOTE_U.moteRes.value.set(readBuffer.width, readBuffer.height);
      const bg = scene.background, lm = cam.layers.mask, ac = r.autoClear, sm = r.shadowMap.needsUpdate;
      scene.background = null; cam.layers.set(MOTE_L); r.autoClear = false; r.shadowMap.needsUpdate = false;
      r.setRenderTarget(pass.renderToScreen ? null : readBuffer); r.render(scene, cam);
      scene.background = bg; cam.layers.mask = lm; r.autoClear = ac; r.shadowMap.needsUpdate = sm;
    };
    return pass;
  })();
  composer.addPass(motePass);
  const motesAfterTaa = (on) => { motePass.enabled = on; MOTE_U.moteDepthOn.value = on ? 1 : 0; motes.forEach((m) => { m.material.depthTest = !on; if (on) m.layers.set(MOTE_L); else m.layers.set(0); }); };
  motesAfterTaa(TAA_ON);
  const bokeh = new T.BokehPass(scene, cam, { focus: 2.5, aperture: 0, maxblur: 0.007 });
  // depth of field reuses the depth buffer the occlusion pass already rendered (saves a full scene render per frame)
  bokeh.materialBokeh.defines.DEPTH_PACKING = 0;
  // where the blur radius is below a pixel (everything in focus), one sample instead of 41
  bokeh.materialBokeh.uniforms.dofTexel = { value: 0.001 };
  bokeh.materialBokeh.fragmentShader = 'uniform float dofTexel;\n' + bokeh.materialBokeh.fragmentShader.replace('vec2 dofblur9 = dofblur * 0.9;', 'if (abs(dofblur.x) * 0.4 < 0.6 * dofTexel) { gl_FragColor = texture2D(tColor, vUv); gl_FragColor.a = 1.0; return; }\n\t\t\tvec2 dofblur9 = dofblur * 0.9;');
  bokeh.materialBokeh.needsUpdate = true;
  bokeh.render = (r, writeBuffer, readBuffer) => {
    bokeh.uniforms.tColor.value = readBuffer.texture; bokeh.uniforms.tDepth.value = sceneRT.depthTexture; bokeh.materialBokeh.uniforms.dofTexel.value = 1 / Math.max(1, readBuffer.width);
    bokeh.uniforms.nearClip.value = cam.near; bokeh.uniforms.farClip.value = cam.far;
    r.setRenderTarget(bokeh.renderToScreen ? null : writeBuffer); if (!bokeh.renderToScreen && bokeh.clear) r.clear();
    bokeh._fsQuad.render(r);
  };
  composer.addPass(bokeh);
  // threshold 1.6: only emitters bloom (lamp, fridge light, screens); the lit marble under the lamp stays below it,
  // which at 1.1 laid a milky veil over the worktop close-ups
  const bloom = new T.UnrealBloomPass(new T.Vector2(256, 256), 0.5, 0.6, 1.6);
  let bloomScale = 1; const bloomSetSize = bloom.setSize.bind(bloom);
  bloom.setSize = (w2, h2) => bloomSetSize(Math.max(2, Math.round(w2 * bloomScale)), Math.max(2, Math.round(h2 * bloomScale)));
  composer.addPass(bloom);
  // colour curve (tone mapping): ?tone=aces|agx|neutral to compare
  const TONES = { aces: 0, agx: 1, neutral: 2 };
  const TONE = TONES[(/[?&]tone=(aces|agx|neutral)/.exec(location.search) || [])[1] || 'neutral'];
  const TONE_EXP = [1, 1, 1.3]; // per-curve exposure, matched so mid-greys land in the same place
  const AGX_OUT = new T.Matrix3().set(0.899796955911611, 0.0871996192028351, 0.013003424885555, 0.11142098895748, 0.875575586156966, 0.0130034248855548, 0.11142098895748, 0.0871996192028349, 0.801379391839686).invert();
  const grade = new T.ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uRes: { value: new T.Vector2(1, 1) }, uExp: { value: 1.0 }, uVig: { value: 0.55 }, uGrain: { value: 0.035 }, uCA: { value: 0.0022 }, uTone: { value: TONE }, uPG: { value: new T.Vector2(1, 1) }, uTExp: { value: TONE_EXP[TONE] }, uAgxOut: { value: AGX_OUT }, uSpot: { value: new T.Vector4(0.5, 0.5, 0.1, 0) }, uSat: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `
      uniform sampler2D tDiffuse; uniform float uTime, uExp, uVig, uGrain, uCA, uTone, uTExp; uniform vec2 uRes; uniform mat3 uAgxOut; uniform vec4 uSpot; uniform float uSat; uniform vec2 uPG; varying vec2 vUv;
      // AgX (Troy Sobotka; as in three.js r160+): log encoding in a wider gamut, a sigmoid, then back. Highlights
      // drift towards white without the hue shifts of ACES (saturated greens and reds stay the same colour)
      vec3 agxContrast(vec3 x){ vec3 x2=x*x, x4=x2*x2; return 15.5*x4*x2-40.14*x4*x+31.96*x4-6.868*x2*x+0.4298*x2+0.1191*x-0.00232; }
      vec3 agx(vec3 c){
        const mat3 toRec2020=mat3(vec3(0.6274,0.0691,0.0164),vec3(0.3293,0.9195,0.0880),vec3(0.0433,0.0113,0.8956));
        const mat3 fromRec2020=mat3(vec3(1.6605,-0.1246,-0.0182),vec3(-0.5876,1.1329,-0.1006),vec3(-0.0728,-0.0083,1.1187));
        const mat3 inset=mat3(vec3(0.856627153315983,0.137318972929847,0.11189821299995),vec3(0.0951212405381588,0.761241990602591,0.0767994186031903),vec3(0.0482516061458583,0.101439036467562,0.811302368396859));
        c=toRec2020*(c*uExp*uTExp); c=inset*c; c=max(c,1e-10); c=log2(c); c=(c+12.47393)/(4.026069+12.47393); c=clamp(c,0.,1.);
        c=agxContrast(c); c=uAgxOut*c; c=pow(max(vec3(0.),c),vec3(2.2)); c=fromRec2020*c; return clamp(c,0.,1.); }
      // Khronos PBR Neutral: linear up to ~0.76, then a soft shoulder; base colours stay exactly as authored
      vec3 neutral(vec3 c){ c*=uExp*uTExp; float x=min(c.r,min(c.g,c.b)); float off=x<0.08?x-6.25*x*x:0.04; c-=off;
        float peak=max(c.r,max(c.g,c.b)); const float s0=0.76; if(peak<s0) return c; float d=1.-s0; float np=1.-d*d/(peak+d-s0);
        c*=np/peak; float g=1.-1./(0.15*(peak-np)+1.); return mix(c,vec3(np),g); }
      vec3 RRTAndODTFit(vec3 v){ vec3 a=v*(v+0.0245786)-0.000090537; vec3 b=v*(0.983729*v+0.4329510)+0.238081; return a/b; }
      vec3 aces(vec3 c){ const mat3 I=mat3(vec3(0.59719,0.07600,0.02840),vec3(0.35458,0.90834,0.13383),vec3(0.04823,0.01566,0.83777));
        const mat3 O=mat3(vec3(1.60475,-0.10208,-0.00327),vec3(-0.53108,1.10813,-0.07276),vec3(-0.07367,-0.00605,1.07602));
        c*=uExp*uTExp/0.6; c=I*c; c=RRTAndODTFit(c); c=O*c; return clamp(c,0.,1.); }
      // pow() of a negative is NaN, and mix() with weight 1 still carries it (NaN * 0): a black pixel
      vec3 toSRGB(vec3 c){ c=max(c,0.); return mix(pow(c,vec3(0.41666))*1.055-0.055, c*12.92, vec3(lessThanEqual(c,vec3(0.0031308)))); }
      float hash(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){
        vec2 d=vUv-.5; float r2=dot(d,d);
        vec3 c; c.r=texture2D(tDiffuse,vUv-d*uCA*r2*4.).r; c.g=texture2D(tDiffuse,vUv).g; c.b=texture2D(tDiffuse,vUv+d*uCA*r2*4.).b;
        float l=dot(c,vec3(.2126,.7152,.0722));
        c=mix(c, c*vec3(.9,1.03,1.06), (1.-smoothstep(0.,.35,l))*.6);
        c=mix(c, c*vec3(1.05,1.,.93), smoothstep(.5,1.5,l)*.5);
        // the problem chapter drains the colour from the kitchen (and cools it a little), back with the idea
        c=mix(vec3(dot(c,vec3(.2126,.7152,.0722))), c, uSat)*mix(vec3(1.), vec3(.97,1.,1.04), 1.-uSat);
        c = uTone < 0.5 ? aces(c) : uTone < 1.5 ? agx(c) : neutral(c);
        c=toSRGB(c);
        // the disco: the room dims around the dancing mascot (xy: its place on screen, z: radius, w: how much); after
        // the tone curve, or the bright code wall would stay near white in its highlight shoulder
        if (uSpot.w > 0.001) { vec2 sd = (vUv - uSpot.xy) * vec2(uRes.x / uRes.y, 1.); sd.y *= sd.y > 0. ? .55 : 1.; // taller above: the beams
          c *= 1. - uSpot.w * smoothstep(uSpot.z, uSpot.z * 2.2, length(sd)); }
        float vg=smoothstep(.95,.2,length(d*vec2(1.,.85))*1.15); c*=mix(1.,vg,uVig);
        #ifdef PROJ_GRADE
        // for a projector (overlay, key G): it cannot show the dark end (the room's light on the screen lies above
        // it), so shadows and mid-tones are raised by a curve that keeps black at black and white at white (no
        // clipping, x.g / (1 + (g - 1) x)), and the colour it washes out is given back
        c = c * uPG.x / (1. + (uPG.x - 1.) * c);
        c = max(mix(vec3(dot(c, vec3(.2126, .7152, .0722))), c, uPG.y), 0.);
        #endif
        // l is the HDR luminance before the tone curve: unclamped, (1 - l/2) turned large and negative on emitters
        // (lamp bulb, the scanner's additive beam) and the grain grew to black and white specks there
        float n=hash(vUv*uRes+fract(uTime*7.31)*100.)-.5; c+=n*uGrain*(1.-.5*clamp(l,0.,1.));
        gl_FragColor=vec4(c,1.);
      }`,
  });
  composer.addPass(grade);
  // final anti-aliasing on the graded image (MSAA alone misses post-processed and alpha-tested edges)
  const smaa = T.SMAAPass ? new T.SMAAPass(2, 2) : null;
  if (smaa) composer.addPass(smaa);

  // ------------------------------------------------------------------ planar reflection of the countertop
  // The scene is rendered from a camera mirrored across the worktop (oblique near plane clips everything below it),
  // mipmapped, and sampled in the stone shader with a blur that follows the stone's roughness and a Fresnel weight.
  const refl = (() => {
    const rt = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter });
    const rCam = new T.PerspectiveCamera();
    const texMat = new T.Matrix4(), rot = new T.Matrix4(), plane = new T.Plane(), clip = new T.Vector4(), q = new T.Vector4();
    const P0 = new V3(1.73, 0.92, -0.1), N0 = new V3(0, 1, 0);
    const camPos = new V3(), view = new V3(), look = new V3(), target = new V3();
    const frustum = new T.Frustum(), pm = new T.Matrix4(), box = new T.Box3();
    const hideR = (o) => { o.userData.rv = o.visible; o.visible = false; }, showR = (o) => { o.visible = o.userData.rv; };
    const stoneBox = new T.Box3(), c4 = new T.Vector4(), subM = new T.Matrix4();
    const uniforms = { reflMap: { value: rt.texture }, reflTexMatrix: { value: texMat }, reflStrength: { value: 1.4 },
      reflBake: { value: null }, reflBakeOn: { value: 0 }, reflBoxMin: { value: new V3(-5.4, 0, -0.42) }, reflBoxMax: { value: new V3(5.4, 4.2, 4.2) }, reflCap: { value: new V3(1.6, 1.35, 0.6) }, reflSeed: { value: 0 } };
    stoneM.onBeforeCompile = (sh) => {
      stoneWear(sh);
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform mat4 reflTexMatrix; varying vec4 vReflUv; varying float vReflUp; varying vec3 vReflW;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvReflW = (modelMatrix * vec4(transformed, 1.0)).xyz; vReflUv = reflTexMatrix * vec4(vReflW, 1.0); vReflUp = normal.y;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D reflMap; uniform samplerCube reflBake; uniform float reflStrength, reflBakeOn, reflSeed; uniform vec3 reflBoxMin, reflBoxMax, reflCap; varying vec4 vReflUv; varying float vReflUp; varying vec3 vReflW;')
        .replace('#include <opaque_fragment>', `
          {
            float top = smoothstep(0.85, 0.98, vReflUp);
            vec3 Vv = normalize(vViewPosition);
            float ndv = saturate(dot(normal, Vv));
            float fres = 0.045 + 0.955 * pow(1.0 - ndv, 5.0);
            vec2 ruv = vReflUv.xy / vReflUv.w + normal.xz * 0.012;
            // glossy blur: 12-tap rotated disc, wider where the stone is rougher and further from the contact point
            float rough = saturate((roughnessFactor - 0.1) / 0.25);
            float rad = mix(0.003, 0.016, rough);
            float k = saturate(fres * reflStrength * top * (1.0 - 0.6 * rough) * (1.0 - 0.45 * stWm.r)); // streaks and rings dull the mirror image
            // the front edges and sides of the stone mirror nothing (k = 0): no samples there
            if (k > 0.002) {
            float ang = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453 + reflSeed) * 6.2831853;
            vec3 r;
            #ifdef ENVMAP_TYPE_PMREM
            if (reflBakeOn > 0.5) {
              // baked room, box-projected: the reflected ray is traced to the room's walls, then looked up from the capture point
              vec3 Rw = reflect(normalize(vReflW - cameraPosition), inverseTransformDirection(normal, viewMatrix));
              vec3 t1 = (reflBoxMax - vReflW) / Rw, t2 = (reflBoxMin - vReflW) / Rw, tf = max(t1, t2);
              vec3 hit = vReflW + Rw * min(min(tf.x, tf.y), tf.z);
              r = textureLod(reflBake, normalize(hit - reflCap), roughnessToMip(mix(0.05, 0.35, rough))).rgb;
              // the capture sees the open room from one point: under the shelf, beside the machine and in corners the
              // baked occlusion dims it (the live mirror image above needs nothing: it renders what is really there)
              #ifdef PK_DIRECT
              r *= computeSpecularOcclusion(ndv, pkAO, mix(0.05, 0.35, rough));
              #endif
            } else
            #endif
            {
              r = texture2D(reflMap, ruv).rgb;
              // the golden-angle spiral, turned step by step with a fixed rotation instead of a sin and cos per tap
              vec2 dir = vec2(cos(ang), sin(ang));
              const mat2 GOLD = mat2(-0.7373688, 0.6754903, -0.6754903, -0.7373688); // rotation by 2.3999632 rad
              for (int i = 0; i < 12; i++) {
                float d = sqrt((float(i) + 0.5) / 12.0) * rad;
                r += texture2D(reflMap, ruv + dir * d * vec2(1.0, 1.6)).rgb;
                dir = GOLD * dir;
              }
              r /= 13.0;
            }
            // energy conservation: what the polished surface mirrors is no longer scattered diffusely
            outgoingLight = outgoingLight * (1.0 - 0.7 * k) + r * k;
            }
          }
          #include <opaque_fragment>`);
    };
    stoneM.customProgramCacheKey = () => 'stone-planar-refl';
    stoneM.userData.planarRefl = true; // kept by the baked copies (pkMaterial clones userData)
    const setSize = (w2, h2) => rt.setSize(Math.max(2, Math.floor(w2 / 3)), Math.max(2, Math.floor(h2 / 3))); // blurred in the shader anyway
    let every = 1, tick = 0;
    const baked = { night: null, day: null };
    const setQuality = (e) => { every = e; uniforms.reflBakeOn.value = e === 0 && baked.night ? 1 : 0; uniforms.reflStrength.value = e > 0 ? 1.4 : baked.night ? 1.2 : 0; };
    const setBaked = (night, day) => { baked.night = night; baked.day = day; uniforms.reflBake.value = night; setQuality(every); };
    const dayNight = (isDay) => { if (baked.night) uniforms.reflBake.value = isDay ? baked.day : baked.night; };
    let reflHide = null;
    const update = () => {
      if (every === 0 || (every > 1 && ++tick % every !== 0)) return; // quality level: off, or every n-th frame
      // skip when the worktop is off screen
      pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pm);
      box.setFromObject(counterTop); if (!frustum.intersectsBox(box)) return;
      camPos.setFromMatrixPosition(cam.matrixWorld);
      view.subVectors(P0, camPos); if (view.dot(N0) > 0) return;
      view.reflect(N0).negate().add(P0);
      rot.extractRotation(cam.matrixWorld);
      look.set(0, 0, -1).applyMatrix4(rot).add(camPos);
      target.subVectors(P0, look).reflect(N0).negate().add(P0);
      rCam.position.copy(view); rCam.up.set(0, 1, 0).applyMatrix4(rot).reflect(N0); rCam.lookAt(target);
      rCam.near = cam.near; rCam.far = cam.far; rCam.updateMatrixWorld(); rCam.projectionMatrix.copy(cam.projectionMatrix);
      texMat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(rCam.projectionMatrix).multiply(rCam.matrixWorldInverse); // world space: the stone meshes are merged in world coordinates
      plane.setFromNormalAndCoplanarPoint(N0, P0).applyMatrix4(rCam.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const e = rCam.projectionMatrix.elements;
      q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
      clip.multiplyScalar(2 / clip.dot(q));
      e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1 - 0.003; e[14] = clip.w;
      // hide glass and every stone surface: the second counter run shares stoneM, and a mesh that samples reflMap while
      // the reflection renders into it forms a WebGL feedback loop (the draw is dropped)
      if (!reflHide) {
        reflHide = []; stoneBox.makeEmpty();
        scene.traverse((o) => { if (o.isMesh && o.material && !Array.isArray(o.material) && (o.material.transmission > 0 || o.material.userData.planarRefl)) { reflHide.push(o); if (o.material.userData.planarRefl) stoneBox.expandByObject(o); } });
      }
      // only the part of the target the stone samples is drawn: the stone's rectangle in the mirror image, widened by
      // the blur's reach (at most 0.038 of the image) and a pixel for the bilinear taps. A projection for that
      // sub-rectangle, drawn into the same pixels of the target, gives exactly the pixels of the full image there,
      // and everything whose mirror image lands outside the stone is culled instead of drawn
      const W = rt.width, H = rt.height; let x0 = 0, y0 = 0, x1 = W, y1 = H;
      if (!stoneBox.isEmpty()) {
        let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity, ok = true;
        for (let i = 0; i < 8 && ok; i++) {
          c4.set(i & 1 ? stoneBox.max.x : stoneBox.min.x, i & 2 ? stoneBox.max.y : stoneBox.min.y, i & 4 ? stoneBox.max.z : stoneBox.min.z, 1).applyMatrix4(texMat);
          if (c4.w < 1e-4) { ok = false; break; } // a corner behind the camera: keep the whole image
          const u = c4.x / c4.w, v = c4.y / c4.w; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v);
        }
        if (ok) {
          x0 = clamp(Math.floor((u0 - 0.05) * W) - 1, 0, W); x1 = clamp(Math.ceil((u1 + 0.05) * W) + 1, 0, W);
          y0 = clamp(Math.floor((v0 - 0.05) * H) - 1, 0, H); y1 = clamp(Math.ceil((v1 + 0.05) * H) + 1, 0, H);
          if (x1 - x0 < 1 || y1 - y0 < 1) { x0 = 0; y0 = 0; x1 = W; y1 = H; }
        }
      }
      const sub = x0 > 0 || y0 > 0 || x1 < W || y1 < H;
      if (sub) { // clip' = S * clip with x' = (x - cx * w) / sx (and y alike): the sub-rectangle fills the new frustum
        const sx = (x1 - x0) / W, sy = (y1 - y0) / H, cx = (x0 + x1) / W - 1, cy = (y0 + y1) / H - 1;
        subM.set(1 / sx, 0, 0, -cx / sx, 0, 1 / sy, 0, -cy / sy, 0, 0, 1, 0, 0, 0, 0, 1); rCam.projectionMatrix.premultiply(subM);
      }
      fx.forEach(hideR); reflHide.forEach(hideR);
      R.shadowMap.needsUpdate = false;
      R.setRenderTarget(rt); R.clear();
      if (sub) { rt.viewport.set(x0, y0, x1 - x0, y1 - y0); R.setRenderTarget(rt); }
      KARIS.value = 0; R.render(scene, rCam); KARIS.value = 1;
      if (sub) rt.viewport.set(0, 0, W, H);
      R.setRenderTarget(null);
      fx.forEach(showR); reflHide.forEach(showR);
    };
    return { update, setSize, setQuality, setBaked, dayNight, seed: (v) => { uniforms.reflSeed.value = v; } };
  })();

  // ---- static mesh merging: meshes that never move relative to each other and share a material become one mesh.
  // Far fewer draw calls in every pass (main, occlusion, shadows, reflection, refraction) with an identical image.
  const insideCavity = (c) => c.x > -0.345 && c.x < 0.345 && c.y > 0.1 && c.y < 1.79 && c.z > -0.33 && c.z < 0.356;
  // materials with identical settings and textures count as one (each builder call creates its own instance)
  const sigCache = new WeakMap();
  const matSig = (m) => {
    if (sigCache.has(m)) return sigCache.get(m);
    let s;
    if (Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')) s = m.uuid; // custom shader code: keep separate
    else {
      const parts = [m.type];
      for (const k of Object.keys(m).sort()) {
        if (k === 'uuid' || k === 'id' || k === 'name' || k === 'version' || k === 'userData' || k === '_listeners') continue;
        const v = m[k];
        if (v && v.isColor) parts.push(k + ':' + v.r.toFixed(4) + ',' + v.g.toFixed(4) + ',' + v.b.toFixed(4));
        else if (v && v.isTexture) parts.push(k + ':' + v.uuid);
        else if (v && v.isVector2) parts.push(k + ':' + v.x + ',' + v.y);
        else if (v === null || v === undefined || typeof v !== 'object') parts.push(k + ':' + String(v));
        else parts.push(k + ':' + (v.uuid || '?'));
      }
      s = parts.join(';');
    }
    sigCache.set(m, s);
    return s;
  };
  function mergeStatic(root, stops, insideTest) {
    root.updateMatrixWorld(true);
    const inv = new T.Matrix4().copy(root.matrixWorld).invert(), groups = new Map(), bb = new T.Box3(), cc = new V3();
    const eligible = (o) => { const m = o.material; return o.isMesh && !o.isInstancedMesh && o.visible && m && !Array.isArray(m) && m.visible !== false && !m.transparent && !m.alphaMap && !m.alphaTest && !m.isShaderMaterial && !fx.includes(o) && o !== gobo && o !== counterTop && o !== floor && o !== wall && o !== lightBar && !o.userData.leafAlpha; };
    const walk = (o) => { for (const ch of [...o.children]) { if (stops.has(ch)) continue; if (eligible(ch)) {
      const g = ch.geometry; let inside = '';
      if (insideTest) { bb.setFromObject(ch); bb.getCenter(cc); inside = insideTest(cc) ? 'in' : 'out'; }
      const k = [matSig(ch.material), ch.castShadow, ch.receiveShadow, g.index ? 'i' : 'n', Object.keys(g.attributes).sort().join(','), ch.userData.pid || '', inside].join('|');
      if (!groups.has(k)) groups.set(k, []); groups.get(k).push({ ch, inside });
    } walk(ch); } };
    walk(root);
    let saved = 0;
    for (const list of groups.values()) {
      if (list.length < 2) { if (insideTest) list[0].ch.userData.interior = list[0].inside === 'in'; continue; }
      const geo = T.BufferGeometryUtils.mergeGeometries(list.map(({ ch }) => { const g = ch.geometry.clone(); g.clearGroups(); return g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, ch.matrixWorld)); }));
      if (!geo) continue;
      const first = list[0].ch, mesh = new T.Mesh(geo, first.material);
      mesh.castShadow = first.castShadow; mesh.receiveShadow = first.receiveShadow; Object.assign(mesh.userData, first.userData);
      if (insideTest) mesh.userData.interior = list[0].inside === 'in';
      list.forEach(({ ch }) => ch.parent.remove(ch)); root.add(mesh); saved += list.length - 1;
    }
    return saved;
  }
  {
    const prodGroups = new Set(PRODUCTS.map((p) => p.g));
    let saved = 0;
    PRODUCTS.forEach((p) => { saved += mergeStatic(p.g, new Set(), null); });
    saved += mergeStatic(pivot, prodGroups, insideCavity);
    saved += mergeStatic(fridge, new Set([pivot, drawer, ...prodGroups]), insideCavity);
    buyItems.forEach((it) => { saved += mergeStatic(it.g, new Set(), null); });
    // the clock hands and the window shadow caster move
    saved += mergeStatic(scene, new Set([fridge, phone, dish, plant, gobo, clockHands.h, clockHands.m, rcG, mascot.root, tambour.root, ...disco.nodes, ...buyItems.map((it) => it.g)]), null);
    pickables.length = 0;
    PRODUCTS.forEach((p) => p.g.traverse((o) => { if (o.isMesh && o.userData.pid) pickables.push(o); }));
    if (SNAP) window.__merged = saved;
    if (SNAP) { window.__scene = scene; window.__R = R; }
  }

  // ---- the waste heap (problem chapter) and the plant that grows in its place (from the idea on)
  // On the floor right of the fridge, under the lamp: five full black rubbish bags (plain, no print) and food thrown out with
  // them (spoiled produce, unopened packs). It drops in while the counter runs (C.heap). Leaving the problem for the
  // idea (C.morph), it dissolves from the top, the dissolving heap sends up a swirl of leaves, and a big basil in a
  // clay pot grows where it stood; it stays for the rest of the talk. Built with its own random source (the global
  // seed is restored afterwards), so nothing else in the scene changes.
  const heapFx = (() => {
    const sdSave = sd; sd = 90210;
    const HP = new V3(1.0, 0, 0.42); // middle of the heap's footprint on the floor
    const root = new T.Group(); root.visible = false; scene.add(root);
    const parts = [];
    const bagM = phys({ color: '#0c0d0e', roughness: 0.62, clearcoat: 0.14, clearcoatRoughness: 0.4, envMapIntensity: 0.55, normalMap: crinkleN, normalScale: new T.Vector2(1.3, 1.3), clearcoatNormalMap: crinkleN, clearcoatNormalScale: new T.Vector2(0.9, 0.9) }); // black plastic, as rubbish bags in Switzerland usually are
    // a filled bag: a soft, boxy body that bulges with what is inside, gathered into a neck and a knot with two ears
    const bagGeo = (seed, H = 0.44, RX = 0.2, RZ = 0.155) => displace(new T.SphereGeometry(1, 56, 40), (p) => {
      const t = clamp((p.y + 1) / 2, 0, 1), a = Math.atan2(p.z, p.x), ca = Math.cos(a), sa = Math.sin(a);
      const sq = (c) => Math.sign(c) * Math.pow(Math.abs(c), 0.75); // boxy cross-section (what is packed inside)
      const bottom = Math.sqrt(1 - Math.pow(1 - Math.min(1, t / 0.14), 2));
      const neck = lerp(1, 0.08, sstep(0.6, 0.9, t)) + 0.07 * Math.sin(Math.PI * clamp((t - 0.9) / 0.1, 0, 1));
      const pleat = 1 - 0.14 * sstep(0.45, 0.86, t) * (0.5 + 0.5 * Math.sin(a * 9 + seed * 4 + t * 3)); // gathered into the neck
      const lump = pleat + 0.16 * (vn((a / (Math.PI * 2) + 0.5) * 5 + seed * 3, t * 3.2 + seed, 5, 64) - 0.5) * 2 * Math.sin(Math.PI * Math.min(1, t / 0.75))
        + 0.025 * Math.sin(a * 3 + seed * 5) * (1 - t) + 0.05 * (1 - t); // contents and a sag towards the bottom
      const r = bottom * neck * lump;
      p.x = sq(ca) * RX * r; p.z = sq(sa) * RZ * r; p.y = t * H;
    });
    const earGeo = new T.ConeGeometry(0.022, 0.075, 10, 1).translate(0, 0.037, 0); earGeo.scale(1, 1, 0.3);
    const bag = (seed, x, y, z, ry, s, rx = 0, rz = 0) => {
      const g = new T.Group(); const H = 0.44;
      mk(bagGeo(seed, H), bagM, 0, 0, 0, g);
      [-1, 1].forEach((k) => { const e = mk(earGeo, bagM, 0.004 * k, H * 0.985, 0, g); e.rotation.z = -k * (0.5 + seed * 0.1); e.rotation.y = seed; });
      g.add(Object.assign(contact(g, 0.5, 0.42, 0, 0.002, 0, 0.55), {}));
      parts.push({ g, pos: new V3(x, y, z), rot: new T.Euler(rx, ry, rz), s, t0: parts.length * 0.09 });
      root.add(g); return g;
    };
    bag(0.2, 0.64, 0, 0.38, 0.35, 1.0);
    bag(0.7, 1.02, 0, 0.36, -0.5, 1.08);
    bag(1.3, 1.39, 0, 0.4, 1.2, 0.93);
    bag(1.9, 0.83, 0.27, 0.33, 2.2, 0.86, 0.05, 0.5);
    bag(2.6, 1.2, 0.14, 0.66, 0.3, 0.86, -1.32, 0.1);
    // food thrown out with them: produce well past its best (dark, dull, shrunk, furred with mould and sunken brown
    // rot), grey mince, and packs dented and crushed in the bag
    const ROTC = new T.Color('#3e2c1b'), MEATC = new T.Color('#7a6e5c');
    const food0 = food.length;
    let spotSeed = 4271;
    const item = (build, x, y, z, ry, o = {}) => {
      const g = new T.Group(), f0 = food.length; build(g);
      const mats = food.slice(f0).map((f) => f.m);
      if (o.spoil) {
        // the skin's photo colour goes (a red apple times brown stays red): a dull brown with the normal map's relief
        mats.forEach((m) => { if (!o.meat) m.map = null; if (o.meat) m.color.lerp(MEATC, o.spoil); else m.color.copy(o.rotC || ROTC); m.roughness = 1; m.roughnessMap = null; if (!o.meat) { m.metalnessMap = null; if (m.specularIntensity !== undefined) m.specularIntensity = 0.15; m.envMapIntensity = 0.35; } if (m.clearcoat !== undefined) m.clearcoat = 0; if (m.sheen !== undefined) m.sheen = 0; m.needsUpdate = true; });
        if (!o.meat) {
          // rot and mould painted into the skin as vertex colours: dark sunken-brown patches, grey-green fuzzy mould
          // with a few pale flecks. (Separate spot meshes turned light under the lamp, in the heap's lighting.)
          const base = o.rotC || ROTC, rotDark = new T.Color('#1a120a'), mouldC = new T.Color('#2f4a2e'), fleck = new T.Color('#6f7d62'), c = new T.Color();
          const sd = (spotSeed += 7919) % 1000;
          const nz = (x, y, z, f, k) => 0.5 + 0.25 * Math.sin(x * f + sd + k) * Math.sin(y * f * 1.3 + k * 2.1) + 0.25 * Math.sin(z * f * 0.9 + sd * 0.7 + k * 3.7) * Math.sin((x + y) * f * 1.7 + k);
          g.traverse((ms) => {
            if (!ms.isMesh || !mats.includes(ms.material)) return;
            const pos = ms.geometry.attributes.position, col = new Float32Array(pos.count * 3);
            for (let i = 0; i < pos.count; i++) {
              const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
              const rot = sstep(0.5, 0.62, nz(x, y, z, 140, 1)), mould = sstep(0.63, 0.7, nz(x, y, z, 210, 5)) * (0.5 + 0.4 * nz(x, y, z, 900, 9));
              c.copy(base).lerp(rotDark, rot * 0.9).lerp(mouldC, mould).lerp(fleck, mould * sstep(0.62, 0.7, nz(x, y, z, 1400, 13)));
              col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
            }
            ms.geometry.setAttribute('color', new T.BufferAttribute(col, 3)); ms.material.vertexColors = true; ms.material.color.set('#ffffff'); ms.material.needsUpdate = true;
          });
        }
      }
      if (o.crush) { const k = new V3(...o.crush); g.children.forEach((ch) => { ch.position.multiply(k); ch.scale.multiply(k); }); } // on the contents: the drop animation sets g's own scale
      if (o.rx || o.rz) { g.rotation.set(o.rx || 0, 0, o.rz || 0); const w = new T.Group(); w.add(g); g.position.y = o.lift || 0; const b2 = new T.Group(); b2.add(w); return place(b2, x, y, z, ry, o); }
      return place(g, x, y, z, ry, o);
    };
    const place = (g, x, y, z, ry, o) => {
      const box = new T.Box3().setFromObject(g), sz = box.getSize(new V3());
      contact(g, sz.x * 1.3 + 0.02, sz.z * 1.3 + 0.02, (box.min.x + box.max.x) / 2, 0.002, (box.min.z + box.max.z) / 2, 0.5);
      parts.push({ g, pos: new V3(x, y, z), rot: new T.Euler(0, ry, 0), s: 1, sy: o.sy || 1, t0: 0.5 + (parts.length - 5) * 0.045 });
      root.add(g); return g;
    };
    item((g) => B.apple(g, 1), 0.5, 0, 0.62, 0.4, { spoil: 0.9, sy: 0.78 });
    item((g) => B.apple(g, 1), 0.6, 0, 0.71, 2.1, { spoil: 0.85, sy: 0.8 });
    item((g) => B.yogurt(g), 0.86, 0, 0.64, 0.9, { rz: Math.PI / 2, lift: 0.034, crush: [1, 0.86, 0.8] });
    item((g) => B.carrots(g), 0.66, 0, 0.84, -0.4, { spoil: 0.85, sy: 0.74, rotC: new T.Color('#3d2817') });
    const milkG = item((g) => B.milk(g), 1.02, 0, 0.9, 0.5, { rz: Math.PI / 2, lift: 0.03, crush: [0.94, 0.86, 0.9] });
    item((g) => B.tray(g, 'hack'), 1.38, 0, 0.82, 0.3, { spoil: 0.75, meat: true });
    item((g) => B.tomato(g), 1.6, 0, 0.7, 1.1, { spoil: 0.85, sy: 0.62, rotC: new T.Color('#4a2c1c') });
    item((g) => B.yogurt(g), 1.68, 0, 0.45, 0.2, { crush: [1.08, 0.82, 0.92] });
    item((g) => B.apple(g, 1), 1.5, 0, 0.98, 1.3, { spoil: 0.92, sy: 0.78 });
    food.length = food0; // not part of the products' spoiling (time chapter)
    // the milk ran out of the burst carton: a glossy puddle, a little yellowish (it has turned), spreading from the
    // spout once the carton is down, with a few drops beside it. Spout: the carton's top, turned on its side and by ry
    const spill = (() => {
      const dir = new V3(-Math.cos(0.5), 0, Math.sin(0.5)), c = new V3(1.02, 0, 0.9).addScaledVector(dir, 0.11), g = new T.Group();
      const blob = (r, seed, n = 40) => { const sh = new T.Shape(); for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, k = 1 + 0.16 * Math.sin(a * 3 + seed) + 0.09 * Math.sin(a * 5 + seed * 2.3) + 0.05 * Math.sin(a * 9 + seed); const x = Math.cos(a) * r * k * 1.25, y = Math.sin(a) * r * k; i ? sh.lineTo(x, y) : sh.moveTo(x, y); } const geo = new T.ShapeGeometry(sh); geo.rotateX(-Math.PI / 2); return geo; };
      const mat = phys({ color: '#efe9d6', roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03, specularIntensity: 1 });
      const pool = mk(blob(0.085, 1.7), mat, 0, 0, 0, g, false); pool.position.y = 0.0016;
      [[0.11, 0.05, 0.012], [0.135, -0.03, 0.008], [-0.07, 0.07, 0.009], [0.09, -0.075, 0.006]].forEach(([x, z, r], n) => { const d = mk(blob(r, n * 2.1, 16), mat, x, 0.0016, z, g, false); d.userData.r = n; });
      g.position.copy(c); g.rotation.y = Math.atan2(-dir.z, dir.x); g.visible = false; root.add(g);
      return { g, pool, drops: g.children.slice(1) };
    })();
    // a drop with weight: everything is let go above the frame and falls freely (real gravity). The bags fall taller
    // and narrower, their contents hanging; on the floor they slump with a thud: squash with the volume kept that eases
    // back slowly without overshoot, a short rock on the base. A bag landing on top squashes the ones below once more,
    // each thud kicks up a little dust and gives the camera a tiny jolt. Food bounces once or twice and tips to rest.
    // Timings are in seconds; C.heap runs over HT. Per-part variation comes from a fixed hash, so rand() (and with
    // it the leaves' flight below) stays as it was.
    const G = 9.81, HT = 3.0;
    const hsh = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
    const bagT = [0, 0.2, 0.34, 0.62, 0.78];
    parts.forEach((pt, i) => {
      pt.bag = i < 5; pt.lying = Math.abs(pt.rot.x) > 1;
      pt.t0 = pt.bag ? bagT[i] : 1.05 + (i - 5) * 0.085;
      pt.h = pt.bag ? 1.35 - pt.pos.y : 0.95 + hsh(i, 1) * 0.3;
      pt.tf = Math.sqrt(2 * pt.h / G);
      pt.e = pt.bag ? 0 : 0.07 + 0.06 * hsh(i, 5); // soft, spoiled food: a small hop, no rubber-ball bounce
      pt.tx = (hsh(i, 2) - 0.5) * (pt.bag ? 0.5 : 0.9); pt.tz = (hsh(i, 3) - 0.5) * (pt.bag ? 0.5 : 0.9);
      pt.spin = (hsh(i, 4) - 0.5) * (pt.bag ? 1.0 : 2.4);
      pt.hits = [[pt.t0 + pt.tf, 1]];
      pt.sh = pt.lying ? null : pt.g.children.filter((c) => c.renderOrder === 1).pop() || null;
      if (pt.sh) pt.shOp = pt.sh.material.opacity;
    });
    // the bag on top lands on the two below it
    [0, 1].forEach((j) => parts[j].hits.push([parts[3].t0 + parts[3].tf, 0.55]));
    const heapDis = { value: 0 }, heapY = { value: 0 }, heapH = { value: 0.62 };
    // the dissolve changes a material's shader: materials the builders share with the rest of the scene get a copy
    { const inRoot = (o) => { for (let q = o; q; q = q.parent) if (q === root) return true; return false; }, others = new Set();
      scene.traverse((o) => { if (o.isMesh && !inRoot(o)) [].concat(o.material).forEach((m) => others.add(m)); });
      const own = (m) => { if (!others.has(m)) return m; const c = m.clone(); if (Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')) c.onBeforeCompile = m.onBeforeCompile; if (Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey')) c.customProgramCacheKey = m.customProgramCacheKey; return c; };
      root.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material); }); }
    applyDissolve(root, heapDis, heapY, heapH);
    // dust kicked up by the bags hitting the floor (after the dissolve: never part of it, gone long before)
    const dust = parts.slice(0, 5).filter((pt) => pt.pos.y < 0.2).map((pt) => {
      const m = new T.Mesh(new T.PlaneGeometry(0.95, 0.7), new T.MeshBasicMaterial({ color: '#b3a58e', alphaMap: blobA, transparent: true, opacity: 0, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(pt.pos.x, 0.012, pt.pos.z); m.renderOrder = 2; m.visible = false; root.add(m); fx.push(m);
      m.userData.pt = pt; return m;
    });
    let shake = 0;

    // the plant: a big basil bush in a clay pot (the small one's pot profile, 2.3 times the size)
    const PP = new V3(-3.0, 0, -0.17); // on the floor below the calendar, past the end of the left cabinet run
    const plant = new T.Group(); plant.position.copy(PP); plant.visible = false; scene.add(plant);
    const PS = 2.3;
    const potM2 = potM.clone(), soilM2 = soilM.clone();
    const potG = new T.Group(); plant.add(potG);
    mk(lathe(smooth([[0, 0.012], [0.05, 0.012], [0.054, 0.016], [0.066, 0.11], [0.074, 0.114], [0.075, 0.13], [0.069, 0.132], [0.064, 0.12], [0, 0.114]].map(([x, y]) => [x * PS, y * PS]), 30), 64), potM2, 0, 0, 0, potG);
    mk(lathe(smooth([[0, 0], [0.062, 0], [0.068, 0.004], [0.072, 0.014], [0.069, 0.015], [0.064, 0.006], [0, 0.005]].map(([x, y]) => [x * PS, y * PS]), 16), 64), potM2, 0, 0, 0, potG);
    mk(new T.CircleGeometry(0.0655 * PS, 48), soilM2, 0, 0.118 * PS, 0, potG).rotation.x = -Math.PI / 2;
    contact(potG, 0.5, 0.5, 0, 0.002, 0, 0.6);
    const potDis = { value: 1 }, potY = { value: 0 }, potH = { value: 0.3 };
    applyDissolve(potG, potDis, potY, potH);
    const Y0 = 0.116 * PS;
    const grown = growBasil(rand, { n: 24, r0: 0.07, y0: Y0, hS: 2.2, lS: 1.9, sS: 1.3, tR: 2.0 });
    const fol = new T.Group(); fol.position.y = Y0; plant.add(fol);
    const lift = new T.Matrix4().makeTranslation(0, -Y0, 0);
    LEAF.forEach((t2, i) => { if (!grown.leafParts[i].length) return; const m = mk(bake(grown.leafParts[i], true).applyMatrix4(lift), leafMat(t2), 0, 0, 0, fol); m.userData.leafAlpha = t2.alpha; });
    mk(bake(grown.stemParts, false).applyMatrix4(lift), stemM, 0, 0, 0, fol);

    // leaves rising from the dissolving heap and carried across the kitchen to the plant, like a gust of wind: each
    // leaf is a small simulated body. It bursts up out of the heap with its own speed, is pulled along a loose route
    // in front of the open fridge by a soft spring (so it overshoots, lags and swings like something light in moving
    // air), gets turbulence and a little gravity, tumbles faster the faster it flies, and spirals down into the bush.
    // The flight is simulated once here and sampled over the morph, so it plays forwards and backwards alike.
    const MT = 4.4, NS = 264, NL = 64; // the morph's length in seconds, samples over it, leaves
    const lg = leafGeos[1].clone(), nv = lg.attributes.position.count, lc = new Float32Array(nv * 3);
    for (let i = 0; i < nv; i++) lc.set([1.0, 1.06, 0.86], i * 3);
    lg.setAttribute('color', new T.BufferAttribute(lc, 3));
    const flyM = leafMat(LEAF[0]);
    const flock = new T.InstancedMesh(lg, flyM, NL); flock.frustumCulled = false; flock.castShadow = false; flock.visible = false; scene.add(flock); fx.push(flock);
    const route = new T.CatmullRomCurve3([new V3(1.0, 1.05, 0.7), new V3(0.15, 1.7, 1.45), new V3(-1.7, 1.55, 1.35), new V3(PP.x + 0.35, 1.05, PP.z + 0.55), new V3(PP.x, Y0 + 0.5, PP.z)]);
    const tracks = [];
    { const p = new V3(), v = new V3(), a2 = new V3(), want = new V3(), off = new V3(), q = new T.Quaternion(), dq = new T.Quaternion(), w = new V3(), vh = new V3(), side = new V3(), up = new V3(0, 1, 0);
      for (let i = 0; i < NL; i++) {
        const pc = parts[i % 5].pos, hgt = 0.08 + rand() * 0.46;
        p.set(pc.x + (rand() - 0.5) * 0.34, hgt, pc.z + (rand() - 0.5) * 0.24);
        // leaves the heap where the dissolve passes (top first), with a burst up and out, a little towards the left
        const ts = MT * (0.1 + 0.26 * (1 - hgt / 0.56)) + rand() * 0.12, fl = 2.2 + rand() * 0.5;
        v.set((p.x - 1.0) * 2.2 - 0.3 + (rand() - 0.5) * 0.6, 1.5 + rand() * 1.1, 0.4 + rand() * 0.6);
        off.set(rand() - 0.5, (rand() - 0.5) * 0.7, rand() - 0.5).multiplyScalar(0.55);
        const ca = rand() * Math.PI * 2, cr = 0.05 + rand() * 0.22, pe = new V3(PP.x + Math.cos(ca) * cr, Y0 + 0.1 + rand() * 0.3, PP.z + Math.sin(ca) * cr * 0.8);
        const ax = new V3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), ph = rand() * 6.28, sc = 0.8 + rand() * 0.5, swirl = (rand() < 0.5 ? -1 : 1) * (2 + rand());
        q.setFromAxisAngle(ax, ph);
        const tr = new Float32Array((NS + 1) * 8); // per sample: position, rotation (quaternion), scale (0: not flying)
        const H = 1 / 240; let t = 0;
        for (let k = 0; k <= NS; k++) {
          const tk = (k / NS) * MT;
          while (t < tk) {
            const age = t - ts;
            if (age > 0) {
              const tau = Math.min(1.15, age / fl), g = Math.min(1, tau);
              // the route, with the leaf's own place in the swarm that narrows towards the plant, and a spiral at the end
              route.getPointAt(g, want); want.addScaledVector(off, (1 - sstep(0.6, 1, tau)) * (0.5 + 0.5 * Math.sin(tau * 3 + ph)));
              const sw = sstep(0.7, 1, tau); if (sw > 0) { const ang = ph + swirl * tau * 4, rr = 0.32 * sw * (1 - sstep(0.95, 1.12, tau)); want.x += Math.cos(ang) * rr; want.z += Math.sin(ang) * rr * 0.8; }
              if (tau >= 1) want.lerp(pe, sstep(1, 1.12, tau));
              const kk = lerp(1.2, 26, sstep(0.05, 1.0, tau) ** 1.6), cc = 2 * Math.sqrt(kk) * 0.55;
              a2.subVectors(want, p).multiplyScalar(kk).addScaledVector(v, -cc);
              const turb = 1.8 * (1 - sstep(0.75, 1.05, tau));
              a2.x += turb * (Math.sin(t * 2.3 + ph) + 0.6 * Math.sin(t * 5.1 + ph * 2)); a2.y += turb * 0.8 * Math.sin(t * 3.7 + ph * 3) - 1.2; a2.z += turb * Math.cos(t * 2.9 + ph * 1.7);
              v.addScaledVector(a2, H); p.addScaledVector(v, H);
              // tumbling: a spin that grows with speed, and a rocking about the flight direction (a falling leaf)
              const spd = v.length(); vh.copy(v).divideScalar(spd || 1); side.crossVectors(vh, up).normalize();
              w.copy(ax).multiplyScalar(1.5 + spd * 2.4).addScaledVector(vh, Math.sin(t * 7 + ph) * 5).addScaledVector(side, Math.cos(t * 4.3 + ph) * 2);
              const wl = w.length(); if (wl > 1e-6) { dq.setFromAxisAngle(w.divideScalar(wl), wl * H); q.multiply(dq); }
            }
            t += H;
          }
          const age = tk - ts, tau = age / fl;
          const scl = age <= 0 ? 0 : sc * sstep(0, 0.25, age) * (1 - sstep(0.92, 1.15, tau));
          tr.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w, scl], k * 8);
        }
        tracks.push(tr);
      }
    }
    sd = sdSave;

    // the label of the second step: one person's year
    const tagEl = document.createElement('div'); tagEl.className = 'tag';
    tagEl.innerHTML = '<div class="pill"><i></i><span class="n"></span><em></em></div><div class="stem"></div>';
    ($('#tags') || document.body).appendChild(tagEl);
    const tag = { id: 'heap', name: '≈ 90 kg', tag: tagEl, anchor: new V3(1.0, 0.62, 0.38) };

    // the floor is clean again: where the heap stood, short star glints pop up one after another as the dissolve
    // finishes and are gone a moment later (only on the way forward, never when going back to the problem)
    const sparkles = new T.Group(); sparkles.visible = false; scene.add(sparkles);
    const spark = Array.from({ length: 34 }, (_, i) => {
      const sp = new T.Sprite(new T.SpriteMaterial({ map: starTex, color: i % 3 ? new T.Color(2.4, 2.3, 2.1) : new T.Color(2.1, 2.4, 2.2), transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: true, alphaTest: 0.04 })); // the star writes its depth: the depth of field blurs it as on the floor, not as the wall behind
      sp.position.set(HP.x + (hsh(i, 11) - 0.5) * 1.6, 0.004 + hsh(i, 12) * 0.015, HP.z + (hsh(i, 13) - 0.5) * 0.9);
      sparkles.add(sp); fx.push(sp);
      return { sp, t: 0.3 + hsh(i, 14) * 0.34, size: 0.05 + hsh(i, 15) * 0.05, rot: hsh(i, 16) * 0.8 };
    });
    const PROB = ctx.chIndex('problem');
    const M4 = new T.Matrix4(), Q4 = new T.Quaternion(), QB = new T.Quaternion(), S4 = new V3(), P4 = new V3();
    let wasMoving = false;
    function update(dt) {
      const want = S.ch === PROB ? 1 : S.ch > PROB ? -1 : 0; // -1: keep the heap as it is, the plant takes over
      const h0 = C.heap || 0, m0 = C.morph || 0;
      if (SNAP) { C.heap = window.__heap !== undefined ? window.__heap : S.ch >= PROB ? 1 : 0; // test hook: hold a frame of the drop
        C.morph = window.__morph !== undefined ? window.__morph : S.ch > PROB ? 1 : 0; }
      else {
        if (want === 1) C.heap = reduce ? 1 : Math.min(1, h0 + dt / HT); else if (want === 0) C.heap = Math.max(0, h0 - dt / 0.6);
        C.morph = S.ch > PROB ? Math.min(1, m0 + dt / (reduce ? 0.8 : MT)) : Math.max(0, m0 - dt / 2.2);
      }
      const hk = C.heap, mk2 = C.morph;
      heapDis.value = sstep(0.08, 0.4, mk2);
      // glints: each lives for a stretch of 0.12 of the morph (about half a second), rising and fading like a twinkle
      const sparkOn = SNAP ? !!window.__spark : mk2 > m0 && hk > 0.5 && !reduce; // test hook: __spark with __morph
      sparkles.visible = sparkOn && mk2 > 0.28 && mk2 < 0.8;
      if (sparkles.visible) spark.forEach((k) => {
        const u = (mk2 - k.t) / 0.12, a = u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0;
        k.sp.material.opacity = a * a * 0.85; k.sp.material.rotation = k.rot + u * 0.6;
        k.sp.scale.setScalar(k.size * (0.4 + 0.6 * a));
      });
      root.visible = hk > 0.001 && heapDis.value < 0.999;
      shake = 0;
      if (root.visible) {
        const tS = hk * HT, done = hk >= 1;
        parts.forEach((pt) => {
          const t = tS - pt.t0, tl = t - pt.tf; // since let go, since the first impact
          pt.g.visible = t > 0;
          if (t <= 0) return;
          let y = 0, sq = 1, sxz = 1, tx = 0, tz = 0, sp = 0;
          if (tl < 0) { // in the air
            y = pt.h - 0.5 * G * t * t; tx = pt.tx; tz = pt.tz; sp = pt.spin * (1 - t / pt.tf);
            if (pt.bag) { sq = 1.05; sxz = 0.975; }
          } else if (!done) {
            if (pt.bag) {
              let q = 0;
              // a slump, not a spring: flattened within ~60 ms, then easing back slowly without overshoot
              for (const [th, k] of pt.hits) { const u = tS - th; if (u > 0) q += k * (1 - Math.exp(-u / 0.025)) * Math.exp(-u / 0.38); }
              sq = lerp(1.05, 1, Math.min(1, tl / 0.05)) - 0.26 * q; sxz = 1 / Math.sqrt(sq);
              const r = Math.exp(-9 * tl) * Math.cos(7 * tl); tx = pt.tx * 0.6 * r; tz = pt.tz * 0.6 * r;
              const u = tl; shake += 0.009 * (pt.h / 1.35) * Math.exp(-13 * u) * Math.sin(52 * u);
            } else {
              let v = G * pt.tf * pt.e, u = tl; // one low hop, then it stays down
              for (let n = 0; n < 1 && v > 0.05; n++) { const d = 2 * v / G; if (u < d) { y = v * u - 0.5 * G * u * u; break; } u -= d; v *= pt.e; }
              const r = Math.exp(-11 * tl) * Math.cos(12 * tl); tx = pt.tx * 0.3 * r; tz = pt.tz * 0.3 * r;
              sq = 1 - 0.08 * Math.exp(-20 * tl) * Math.sin(30 * tl); sxz = 1 / Math.sqrt(sq);
            }
          }
          const s0 = pt.s, sy0 = pt.sy || 1;
          pt.g.position.copy(pt.pos); pt.g.position.y += y;
          if (pt.lying) pt.g.position.y -= (1 - sq) * pt.pos.y; // squashed across its body: stays on the floor
          pt.g.rotation.set(pt.rot.x + tx, pt.rot.y + sp, pt.rot.z + tz);
          if (pt.lying) pt.g.scale.set(s0 * sxz, s0 * sxz * sy0, s0 * sq); else pt.g.scale.set(s0 * sxz, s0 * sq * sy0, s0 * sxz);
          if (pt.sh) { // the contact shadow stays on the floor: wide and faint while high, dark once down
            const k = clamp(1 - y / pt.h, 0, 1);
            pt.sh.position.y = (0.002 - y) / (s0 * sq * sy0); pt.sh.scale.setScalar(1 + 0.7 * (1 - k));
            pt.sh.material.opacity = pt.shOp * (0.15 + 0.85 * k * k);
          }
        });
        { // the milk spreads after the carton's first impact: fast at first, slowing like a real puddle
          const mp = parts.find((pt) => pt.g === milkG), u = done ? 9 : tS - mp.t0 - mp.tf;
          spill.g.visible = u > 0.05;
          if (spill.g.visible) { const k = 1 - Math.exp(-u / 0.35); spill.pool.scale.set(0.15 + 0.85 * k, 1, 0.15 + 0.85 * k); spill.drops.forEach((d, n) => d.scale.setScalar(sstep(0.1 + n * 0.07, 0.3 + n * 0.07, u) || 0.001)); }
        }
        dust.forEach((m) => {
          const u = tS - (m.userData.pt.t0 + m.userData.pt.tf);
          m.visible = u > 0 && u < 1.6 && !done;
          if (!m.visible) return;
          m.scale.setScalar(0.55 + 0.8 * (1 - Math.exp(-4 * u))); m.material.opacity = 0.2 * Math.min(1, u / 0.04) * Math.exp(-2.6 * u);
        });
      }
      // pot builds up from the floor, the bush grows out of it with a slight unwinding turn
      potDis.value = 1 - sstep(0.48, 0.66, mk2);
      const gk = sstep(0.56, 1, mk2), gs = (1 - Math.pow(1 - gk, 3)) * (1 + 0.035 * Math.sin(Math.PI * gk));
      plant.visible = mk2 > 0.48;
      fol.visible = gk > 0.001; fol.scale.setScalar(Math.max(0.001, gs)); fol.rotation.y = -0.8 * (1 - gk);
      // the leaves in flight (only if there was a heap to dissolve)
      let alive = 0;
      if (hk > 0.5 && mk2 > 0 && mk2 < 1) {
        const f = mk2 * NS, k0 = Math.min(NS - 1, Math.floor(f)), fr2 = f - k0;
        tracks.forEach((tr, i) => {
          const o0 = k0 * 8, o1 = o0 + 8, sc0 = lerp(tr[o0 + 7], tr[o1 + 7], fr2);
          if (sc0 < 1e-3) { M4.makeScale(0, 0, 0); flock.setMatrixAt(i, M4); return; }
          alive++;
          P4.set(lerp(tr[o0], tr[o1], fr2), lerp(tr[o0 + 1], tr[o1 + 1], fr2), lerp(tr[o0 + 2], tr[o1 + 2], fr2));
          Q4.set(tr[o0 + 3], tr[o0 + 4], tr[o0 + 5], tr[o0 + 6]); QB.set(tr[o1 + 3], tr[o1 + 4], tr[o1 + 5], tr[o1 + 6]); Q4.slerp(QB, fr2);
          S4.setScalar(sc0); M4.compose(P4, Q4, S4); flock.setMatrixAt(i, M4);
        });
      }
      flock.visible = alive > 0; if (alive) flock.instanceMatrix.needsUpdate = true;
      const moving = Math.abs(hk - h0) > 1e-5 || Math.abs(mk2 - m0) > 1e-5;
      const out = moving || wasMoving; wasMoving = moving; return out;
    }
    return { root, plant, fol, flock, parts, dust, tag, update, sparks: spark.map((k) => k.sp), spill: [spill.g, spill.pool, ...spill.drops], heapDis, potDis, get shake() { return reduce ? 0 : shake; } };
  })();

  // objects that must not write into the occlusion depth/normal buffer: effects, cut-out leaves, shadow decals, the window gobo
  fx.forEach((o) => aoHide.push(o));
  aoHide.push(gobo);
  scene.traverse((o) => { if (o.isMesh && !fx.includes(o) && !o.userData.leafAlpha && o.material && (o.material.alphaTest > 0 || o.material.alphaMap === blobA || o.material.alphaMap === rectA || o.material.transparent)) aoHide.push(o); if ((o.isSprite || o.isPoints) && !fx.includes(o)) aoHide.push(o); });

  const flyPair = PRODUCTS.filter((p) => p.id === 'poulet' || p.id === 'spinat').map((p) => p.g);
  flyPair.forEach((g) => applyDissolve(g, prodDis, prodY, prodH));

  // everything inside the fridge (and on the inner side of the door): hidden while the door is shut,
  // which removes it from every pass (main, occlusion, refraction, shadows) with no visible change
  const interior = [];
  { const bb = new T.Box3(), cc = new V3(); fridge.updateMatrixWorld(true); fridge.traverse((o) => { if (!(o.isMesh || o.isSprite)) return; if (o.userData.interior !== undefined) { if (o.userData.interior) interior.push(o); return; } bb.setFromObject(o); bb.getCenter(cc); if (insideCavity(cc)) interior.push(o); }); }
  let interiorHidden = false;
  {
    // freeze the matrices of everything that never moves (only these objects animate)
    const moving = new Set([tambour.root, pivot, drawer, phone, moon, gobo, winBeam, clockHands.h, clockHands.m, dish, dishSpin, dishKey, dishRim, dishKey.target, dishRim.target, beam3, ...PRODUCTS.map((p) => p.g), ...buyItems.map((it) => it.g), ...mist.map((m) => m.s), ...steam.map((s) => s.s), ...mascot.nodes, ...disco.nodes, ...heapFx.parts.map((p) => p.g), ...heapFx.dust, ...heapFx.sparks, ...heapFx.spill, heapFx.fol]); // scaled or turned every frame: their matrices must follow
    scene.updateMatrixWorld(true);
    scene.traverse((o) => { if (!moving.has(o) && o !== scene) o.matrixAutoUpdate = false; });
  }
  const setInterior = (hide) => { interiorHidden = hide; interior.forEach((o) => { if (hide) { o.userData.ih = o.visible; o.visible = false; } else if (o.userData.ih !== undefined) o.visible = o.userData.ih; }); shadowDirty = true; };

  // shadows: each light's map is only re-rendered when something that can change *its* shadows moved
  const shadowLights = [moon, key, inSpot, dishKey];
  // does any of these objects reach into a light's shadow map? Movers outside it need no redraw of that map
  const shFr = new T.Frustum(), shM = new T.Matrix4(), shBox = new T.Box3();
  function inShadow(l, objs) {
    const c = l.shadow.camera; shFr.setFromProjectionMatrix(shM.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
    for (const o of objs) if (shFr.intersectsBox(shBox.setFromObject(o))) return true;
    return false;
  }
  const shMovers = [];
  const mwPrev = new Map(); // has its world matrix changed since the last call for it?
  const movedM = (o) => { const m = mwPrev.get(o); if (!m) { mwPrev.set(o, o.matrixWorld.clone()); return true; } if (m.equals(o.matrixWorld)) return false; m.copy(o.matrixWorld); return true; };
  // redraw a map while a mover is in it, and once more after it left (or stopped), so no stale shadow stays behind
  function shadowFollow(l, hit, k) { const u = l.userData; if (hit || u[k]) l.shadow.needsUpdate = true; u[k] = hit; }
  shadowLights.forEach((l) => { l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; });
  const markAllShadows = () => { shadowLights.forEach((l) => { l.shadow.needsUpdate = true; }); R.shadowMap.needsUpdate = true; };

  // local reflection environment for chrome: one HDR cube capture of the kitchen from in front of the door, roughness-prefiltered
  const chromeMeshes = []; scene.traverse((o) => { if (o.isMesh && (o.material === chrome || o.material === chromeGrip || o.material === brass)) chromeMeshes.push(o); });
  let envCaptured = false;
  const envTex = { night: null, day: null, cur: null };
  // box projection: the capture shows the room from one point; a reflection seen from elsewhere follows its ray to
  // the room's walls (an axis-aligned box) and looks that point up from the capture's centre. So the chrome next to
  // the window mirrors the window, not what lies in that direction from the capture point
  const BOX = { bpMin: FLOOR_REFL.fbMin, bpMax: FLOOR_REFL.fbMax, bpCap: FLOOR_REFL.fbCap }; // the same box as the floor's
  function boxProject(m) {
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey();
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(m, sh, r);
      Object.assign(sh.uniforms, BOX);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBpW;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          { vec4 bpw = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
            bpw = instanceMatrix * bpw;
            #endif
            vBpW = (modelMatrix * bpw).xyz; }`);
      const from = 'reflectVec = transformDirectionByInverseViewMatrix( reflectVec, viewMatrix );', chunk = T.ShaderChunk.envmap_physical_pars_fragment;
      if (!chunk.includes(from)) throw new Error('three.js chunk envmap_physical_pars_fragment changed');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 bpMin, bpMax, bpCap; varying vec3 vBpW;')
        .replace('#include <envmap_physical_pars_fragment>', chunk.replace(from, `${from}
          { vec3 bt = max((bpMax - vBpW) / reflectVec, (bpMin - vBpW) / reflectVec); reflectVec = normalize(vBpW + reflectVec * min(min(bt.x, bt.y), bt.z) - bpCap); }`));
    };
    m.customProgramCacheKey = () => prevKey + '|box';
    m.needsUpdate = true;
  }
  [chrome, chromeGrip, brass, phoneBody.material].forEach(boxProject);
  function captureEnv() {
    envCaptured = true;
    // two captures for the time chapter's day and night; the reflections switch over at twilight
    const dk0 = daylight.k; applyDaylight(1); envTex.day = captureEnvOnce(); applyDaylight(0); envTex.night = captureEnvOnce(); applyDaylight(dk0);
    envTex.cur = null; setEnv(dk0 > 0.5 ? envTex.day : envTex.night);
  }
  // every other surface reflects the kitchen too: the studio's softboxes do not exist in this room, and their sheen
  // on fronts, enamel and tiles gave the scene away as rendered (see ENV_FILL)
  function setEnv(t) {
    if (!t || envTex.cur === t) return; envTex.cur = t;
    if (!ENV_STUDIO) { scene.environment = t; scene.environmentIntensity = 1; }
    chrome.envMap = t; chrome.needsUpdate = true; chromeGrip.envMap = t; chromeGrip.needsUpdate = true; brass.envMap = t; brass.needsUpdate = true;
    FLOOR_REFL.floorEnv.value = t.userData.cube || null; FLOOR_REFL.floorGloss.value = t.userData.cube ? 1 : 0;
    // the phone frame reflects the same kitchen instead of the bright studio environment
    phoneBody.material.envMap = t; phoneBody.material.envMapIntensity = 1; phoneBody.material.needsUpdate = true;
  }
  function captureEnvOnce() {
    const rt3 = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    const cc3 = new T.CubeCamera(0.05, 30, rt3); cc3.position.copy(BOX.bpCap.value); scene.add(cc3);
    const hidden = chromeMeshes.concat(fx, [phone]); hidden.forEach((o) => { o.userData.cv = o.visible; o.visible = false; });
    markAllShadows(); scene.updateMatrixWorld(); KARIS.value = 0; cc3.update(R, scene); KARIS.value = 1; // reflections stay uncompressed
    hidden.forEach((o) => { o.visible = o.userData.cv; }); scene.remove(cc3);
    const t = pm.fromCubemap(rt3.texture).texture; t.userData.cube = rt3.texture; return t; // the cube stays for the floor
  }

  // ------------------------------------------------------------------ day and night (time chapter)
  // One parameter k: 0 night (the scene as everywhere else), 1 a bright November noon. The window light keeps
  // its angle (its visibility is baked) and changes colour and strength: blue moonlight, orange at dawn and dusk,
  // white daylight. The sky fill rises, the ceiling lamp is switched off by day, the exposure comes down a bit.
  const NIGHT_WIN = new T.Color('#9fb6ff'), DAY_WIN = new T.Color('#fff3e0'), DUSK_WIN = new T.Color('#ffa766');
  const HEMI_NIGHT = new T.Color('#9fb8aa'), HEMI_DAY = new T.Color('#dbe6ee'), DAY_SKY = +((/[?&]sky=([\d.]+)/.exec(location.search) || [])[1] || 11); // ?sky= to tune
  const KEY_BASE = { c: key.color.clone(), i: key.intensity }, MOON_I = moon.intensity;
  const daylight = { k: 0, applied: -1, baking: false, win: new T.Color(), winI: MOON_I, lamp: 1 };
  // ASSUMPTION: a Swiss late-November day (Zurich, 47.4 deg N, sun declination -20.5 deg, solar noon about 12:15):
  // sunrise about 7:45, sunset about 16:45, the sun at most 22 deg above the horizon
  // dawn and dusk each take about five hours of the clock (0.7 s of the 3.3 s day): a real twilight is shorter, but a
  // quick one read as a switch (bright, then dark at once); a long one reads as morning and evening
  const dayAt = (hour) => sstep(5.0, 10.4, hour) * (1 - sstep(14.1, 19.5, hour));
  // By day the window light is the sun, a directional light (its rays arrive parallel; its half-degree disc gives
  // the soft edge). It moves as the real one does on that day: along a circle about the earth's axis, 15 deg per
  // hour, rising in the south-east, low in the south at noon, setting in the south-west. The window is upright in a
  // wall facing south and stays where it is, so the patch of sun travels as it would: high on the left-hand walls in
  // the morning, across the open fridge around noon, out towards the room in the afternoon, the panes' shadow
  // shearing with the angle. At night it is the moon through the window as baked (the window then where the bake had
  // it; it eases over with the daylight, unseen while the light is faint). Only the real-time light turns: the floor
  // and the wall keep their baked direction (they are not in view in this chapter).
  const LAT = 47.4 * Math.PI / 180, DECL = -20.5 * Math.PI / 180, NOON = 12.25;
  const SOUTH = new V3(moonDir.x, 0, moonDir.z).normalize(), EAST = new V3(SOUTH.z, 0, -SOUTH.x); // x east, z south
  const sunAt = (hour, out) => {
    const h = (hour - NOON) * Math.PI / 12, cd = Math.cos(DECL), sd = Math.sin(DECL), cl = Math.cos(LAT), sl = Math.sin(LAT);
    const up = sl * sd + cl * cd * Math.cos(h), east = -cd * Math.sin(h), north = cl * sd - sl * cd * Math.cos(h);
    out.copy(EAST).multiplyScalar(east).addScaledVector(SOUTH, -north); out.y = up;
    // below the horizon (dawn and dusk, still faintly lit): held just above it, the colour says the rest
    const hz = Math.hypot(out.x, out.z), minUp = Math.tan(4 * Math.PI / 180) * hz; if (out.y < minUp) out.y = minUp;
    return out.normalize();
  };
  const goboNight = { p: gobo.position.clone(), q: gobo.quaternion.clone() };
  const goboDay = (() => { const o = new T.Object3D(); o.position.copy(winP).addScaledVector(sunAt(NOON, new V3()), 2.2); o.lookAt(o.position.clone().sub(SOUTH)); return { p: o.position, q: o.quaternion }; })();
  const sunTmp = new V3(), sunDir = moonDir.clone(), WIN_DAY = +((/[?&]win=([\d.]+)/.exec(location.search) || [])[1] || 6); // ?win= to tune
  let aimedK = 0;
  function aimWindow(k, hour) {
    sunAt(hour, sunTmp).lerp(moonDir, 1 - k).normalize();
    if (sunTmp.distanceToSquared(sunDir) < 1e-9 && Math.abs(k - aimedK) < 1e-6) return false;
    sunDir.copy(sunTmp); aimedK = k;
    gobo.position.lerpVectors(goboNight.p, goboDay.p, k); gobo.quaternion.slerpQuaternions(goboNight.q, goboDay.q, k);
    const gp = gobo.position;
    // the shadow camera looks along the ray through the window's middle (at night exactly as baked: through winP)
    moon.target.position.copy(gp).addScaledVector(sunDir, -3.2); moon.position.copy(moon.target.position).addScaledVector(sunDir, 7);
    moon.target.updateMatrix(); moon.target.updateMatrixWorld(); // its matrix is frozen with the static things
    // the shaft of light from the window down to the floor, along the rays
    const full = gp.y / sunDir.y;
    winBeam.material.uniforms.len.value = full; winBeam.scale.z = full / beamFull;
    winBeam.position.copy(gp).addScaledVector(sunDir, -full / 2); winBeam.lookAt(sunTmp.copy(winBeam.position).sub(sunDir));
    return true;
  }
  function applyDaylight(k) {
    daylight.k = k; if (daylight.baking || Math.abs(k - daylight.applied) < 1e-4) return; daylight.applied = k;
    const warm = 4 * k * (1 - k), lamp = daylight.lamp = 1 - sstep(0.25, 0.6, k);
    daylight.win.copy(NIGHT_WIN).lerp(DAY_WIN, k).lerp(DUSK_WIN, warm * 0.75);
    daylight.winI = MOON_I + (WIN_DAY - MOON_I) * k + 0.6 * warm;
    moon.color.copy(daylight.win); moon.intensity = daylight.winI;
    winB.color.copy(daylight.win); winB.intensity = winB.userData.full * daylight.winI / MOON_I;
    winBeam.material.uniforms.color.value.copy(daylight.win);
    hemi.color.copy(HEMI_NIGHT).lerp(HEMI_DAY, k); hemi.intensity = 0.16 + 0.6 * k;
    key.color.copy(KEY_BASE.c); key.intensity = KEY_BASE.i * lamp;
    lampB.intensity = lampB.userData.full * lamp; greenB.intensity = greenB.userData.full * (0.35 + 0.65 * lamp);
    if (bakeInfo) { bakeU.keyCol.value.copy(KEY_BASE.c).multiplyScalar(KEY_BASE.i * lamp); bakeU.moonCol.value.copy(daylight.win).multiplyScalar(daylight.winI); bakeU.sky.value.copy(HEMI_DAY).multiplyScalar(DAY_SKY * k); }
  }



  // ------------------------------------------------------------------ baked lighting for floor and wall
  // Nothing that lights the floor and the wall moves, and together they cover most of the screen. So their
  // direct light is rendered once on the loading screen into textures, at settings no real-time frame could
  // afford: dozens of jittered shadow renders per light, averaged, give true area-light penumbras (sharp
  // where an object touches the surface, soft further away). At runtime these surfaces skip the light loop
  // and every shadow-map lookup; the lamp and the moon are re-applied from the stored visibility, so the
  // normal maps and glints still react to the view exactly as before.
  //   A.rgb  rim + bounce lights (diffuse)        A.a  lamp visibility (cone, falloff, soft shadow)
  //   B.rgb  fridge lights at full open (diffuse) B.a  moon visibility, door closed
  //   C.r    moon visibility, door open (the door's shadow)
  const bakeOk = R.capabilities.isWebGL2 && R.extensions.has('EXT_color_buffer_float');
  const bakeU = {
    door: { value: 0 }, n: { value: new V3(1, 1, 1) },
    keyPos: { value: new V3() }, keyCol: { value: new T.Color() }, moonDir: { value: new V3() }, moonCol: { value: new T.Color() },
    sky: { value: new T.Color(0, 0, 0) }, // daylight in the room (time chapter), on top of the baked light
  };
  const bakeMode = { mask: { value: new T.Vector4() }, scalar: { value: 0 } };
  const bakeVert = (sh, s) => {
    sh.uniforms.bakeAx = { value: s.ax }; sh.uniforms.bakeAy = { value: s.ay }; sh.uniforms.bakeBox = { value: s.box };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec3 bakeAx; uniform vec3 bakeAy; uniform vec4 bakeBox; varying vec2 vBakeUv;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n{ vec3 bw = (modelMatrix * vec4(transformed, 1.0)).xyz; vBakeUv = (vec2(dot(bw, bakeAx), dot(bw, bakeAy)) - bakeBox.xy) / bakeBox.zw; }');
  };
  const bakeSurfaces = [
    { mesh: floor, ax: new V3(1, 0, 0), ay: new V3(0, 0, 1), box: new T.Vector4(-5.4, -0.42, 10.8, 4.6) },
    { mesh: wall, ax: new V3(1, 0, 0), ay: new V3(0, 1, 0), box: new T.Vector4(-5.4, 0, 10.8, 4.2) },
  ];
  const bakeRT = (w, h) => new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: Math.min(8, R.capabilities.getMaxAnisotropy()) });
  // runtime side: baked irradiance in, light loop and shadow lookups out
  function useBaked(s) {
    const m = s.mesh.material, prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey();
    s.mesh.receiveShadow = false;
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev(sh, r);
      bakeVert(sh, s);
      Object.assign(sh.uniforms, { bakeA: { value: s.A.texture }, bakeB: { value: s.B.texture }, bakeC: { value: s.C.texture },
        bakeDoor: bakeU.door, bakeN: bakeU.n, bakeKeyPos: bakeU.keyPos, bakeKeyCol: bakeU.keyCol, bakeMoonDir: bakeU.moonDir, bakeMoonCol: bakeU.moonCol, bakeSky: bakeU.sky });
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform sampler2D bakeA; uniform sampler2D bakeB; uniform sampler2D bakeC; uniform float bakeDoor; uniform vec3 bakeN;
          uniform vec3 bakeKeyPos; uniform vec3 bakeKeyCol; uniform vec3 bakeMoonDir; uniform vec3 bakeMoonCol; uniform vec3 bakeSky; varying vec2 vBakeUv;`)
        .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n#undef RE_Direct\n#undef RE_Direct_RectArea')
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
          {
            vec4 bA = texture2D(bakeA, vBakeUv), bB = texture2D(bakeB, vBakeUv);
            float mO = texture2D(bakeC, vBakeUv).r;
            irradiance += (bA.rgb + bB.rgb * bakeDoor) * PI + bakeSky;
            directLight.visible = true;
            directLight.direction = normalize((viewMatrix * vec4(bakeKeyPos, 1.0)).xyz - geometryPosition);
            directLight.color = bakeKeyCol * (bA.a * bakeN.x);
            RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
            directLight.direction = normalize((viewMatrix * vec4(bakeMoonDir, 0.0)).xyz);
            directLight.color = bakeMoonCol * mix(bB.a * bakeN.y, mO * bakeN.z, bakeDoor);
            RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          }`);
    };
    m.customProgramCacheKey = () => prevKey + '-baked';
    m.needsUpdate = true;
  }
  // bake side: the same surface drawn into its texture (position = baked uv), lit by the real lights and shadow maps
  function bakeMaterial(s) {
    const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0, side: T.DoubleSide, fog: false, depthTest: false, depthWrite: false,
      blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneFactor });
    m.onBeforeCompile = (sh) => {
      bakeVert(sh, s);
      sh.uniforms.bakeMask = bakeMode.mask; sh.uniforms.bakeScalar = bakeMode.scalar;
      sh.vertexShader = sh.vertexShader.replace('vBakeUv = (vec2(dot(bw, bakeAx), dot(bw, bakeAy)) - bakeBox.xy) / bakeBox.zw; }', 'vBakeUv = (vec2(dot(bw, bakeAx), dot(bw, bakeAy)) - bakeBox.xy) / bakeBox.zw; gl_Position = vec4(vBakeUv * 2.0 - 1.0, 0.0, 1.0); }');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec4 bakeMask; uniform float bakeScalar;')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
        .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>
          #undef RE_Direct
          #define RE_Direct RE_Direct_Bake
          // diffuse with a white surface, plus the bare incoming light (no cosine) for the visibility channels
          void RE_Direct_Bake(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
            reflectedLight.directDiffuse += saturate(dot(geometryNormal, directLight.direction)) * directLight.color * BRDF_Lambert(material.diffuseColor);
            reflectedLight.directSpecular += directLight.color;
          }
          #if NUM_RECT_AREA_LIGHTS > 0
          #undef RE_Direct_RectArea
          #define RE_Direct_RectArea RE_Direct_RectArea_Bake
          void RE_Direct_RectArea_Bake(const in RectAreaLight L, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
            vec3 n = geometryNormal;
            vec3 v = normalize(n + normalize(cross(n, abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)))); // any view: the diffuse integral ignores it
            vec3 rc[4];
            rc[0] = L.position + L.halfWidth - L.halfHeight; rc[1] = L.position - L.halfWidth - L.halfHeight;
            rc[2] = L.position - L.halfWidth + L.halfHeight; rc[3] = L.position + L.halfWidth + L.halfHeight;
            reflectedLight.directDiffuse += L.color * material.diffuseColor * LTC_Evaluate(n, v, geometryPosition, mat3(1.0), rc);
          }
          #endif`)
        .replace('#include <dithering_fragment>', 'gl_FragColor = mix(vec4(reflectedLight.directDiffuse, 0.0), vec4(reflectedLight.directSpecular.g), bakeScalar) * bakeMask;');
    };
    m.customProgramCacheKey = () => 'frugio-bake';
    return m;
  }
  let bakeInfo = null;
  async function bakeLighting(nextFrame, budgetMs = 1600, o = {}) {
    // o (offline bake only): surfaces, maxN / maxDoor sample caps, mapSize, hide (objects that move: not baked),
    // offline (no bounce fills: real indirect light replaces them; textures stay for read-back), onProgress
    const surfs = o.surfaces || bakeSurfaces, hideList = (o.hide || []).filter((x) => x.visible);
    hideList.forEach((x) => { x.visible = false; });
    const t0 = performance.now();
    const BL = 5, bakeCam = new T.PerspectiveCamera(40, 1, 0.1, 50);
    bakeCam.position.set(0.37, 1.7, 3.1); bakeCam.lookAt(0, 0.8, 0); bakeCam.updateMatrixWorld(); bakeCam.layers.set(BL);
    // looks into the void below the floor: draws next to nothing itself, but renders every shadow map with all casters
    const casterCam = new T.PerspectiveCamera(10, 1, 0.1, 1); casterCam.position.set(0, -40, 0); casterCam.lookAt(0, -80, 0); casterCam.updateMatrixWorld();
    const casterRT = new T.WebGLRenderTarget(1, 1);
    surfs.forEach((s) => {
      const [rw, rh] = s.res || [2048, 1024];
      s.A = s.A || bakeRT(rw, rh); s.B = s.B || bakeRT(rw, rh); s.C = s.C || bakeRT(rw / 2, rh / 2);
      s.proxy = new T.Mesh(s.proxyGeo || s.mesh.geometry, bakeMaterial(s));
      s.proxy.matrixAutoUpdate = false; if (s.proxyGeo) s.proxy.matrixWorld.identity(); else s.proxy.matrixWorld.copy(s.mesh.matrixWorld); s.proxy.frustumCulled = false; s.proxy.receiveShadow = true; s.proxy.layers.set(BL);
      scene.add(s.proxy);
    });
    // save everything the bake touches
    const lights = []; scene.traverse((o) => { if (o.isLight) lights.push(o); });
    const saved = lights.map((l) => ({ l, i: l.intensity, c: l.color.clone(), v: l.visible }));
    const sh = [key, moon].map((l) => ({ l, size: l.shadow.mapSize.x, r: l.shadow.radius, b: l.shadow.blurSamples }));
    const keyP = key.position.clone(), keyT = key.target.position.clone(), moonP = moon.position.clone();
    const st = { door: pivot.rotation.y, dish: dish.visible, phone: phone.visible, bg: scene.background, ac: R.autoClear, cc: R.getClearColor(new T.Color()), ca: R.getClearAlpha() };
    const setMap = (l, size) => { if (l.shadow.mapSize.x === size) return; l.shadow.mapSize.set(size, size); ['map', 'mapPass'].forEach((k) => { if (l.shadow[k]) { l.shadow[k].dispose(); l.shadow[k] = null; } }); };
    const place = (o) => { o.updateMatrix(); o.updateMatrixWorld(true); };
    const only = (on) => lights.forEach((l) => { if (l.isHemisphereLight) return; const e = on.get(l); l.intensity = e === undefined ? 0 : e; });
    lights.forEach((l) => { l.layers.enable(BL); if (l.isRectAreaLight || bounceLights.includes(l)) l.visible = true; });
    dish.visible = false; phone.visible = false; scene.background = null; R.autoClear = false;
    const setDoor = (open) => { pivot.rotation.y = open ? -1.92 : 0; pivot.updateMatrix(); pivot.updateMatrixWorld(true); };
    // per-sample shadows are crisp and sharp-filtered: the softness comes from averaging the jittered samples
    [key, moon].forEach((l) => { setMap(l, o.mapSize || 2048); l.shadow.radius = 1; l.shadow.blurSamples = 4; });
    const pass = (rt, mask, scalar, update) => {
      bakeMode.mask.value.set(...mask); bakeMode.scalar.value = scalar;
      // shadow casters are filtered by the *viewing* camera's layers, so the maps are rendered with one that sees everything
      if (update) { update.forEach((l) => { l.shadow.needsUpdate = true; }); R.shadowMap.needsUpdate = true; R.setRenderTarget(casterRT); R.render(scene, casterCam); }
      surfs.forEach((s) => { surfs.forEach((q) => { q.proxy.visible = q === s; }); R.setRenderTarget(s[rt]); R.render(scene, bakeCam); });
    };
    surfs.forEach((s) => ['A', 'B', 'C'].forEach((k) => { R.setRenderTarget(s[k]); R.setClearColor(0x000000, 0); R.clear(true, false, false); }));
    const white = new T.Color(1, 1, 1);
    // 1) soft static lights and 2) the fridge's lights at full open: no shadows involved, one sample each
    setDoor(false);
    only(new Map([[rim, rim.intensity], [shelfLed, shelfLed.intensity], ...(o.offline ? [] : bounceLights.filter((l) => l !== floorBounce)).map((l) => [l, l.intensity])]));
    pass('A', [1, 1, 1, 0], 0);
    setDoor(true);
    only(new Map([[area, FRIDGE_I.area], [inSpot, FRIDGE_I.spot], [inFill, FRIDGE_I.fill], [doorFill, FRIDGE_I.door], [spill, FRIDGE_I.spill], [floorBounce, o.offline ? 0 : floorBounce.userData.full]].filter(([l]) => l)));
    pass('B', [1, 1, 1, 0], 0, [inSpot]);
    // 3) lamp and moon visibility: jittered over the bulb (and the inside of the shade) and over the patch of sky
    // seen through the window, progressive (R2 sequence) until the time budget or the sample cap is reached
    const t1 = new V3(), t2 = new V3(), dir0 = moonP.clone().sub(moon.target.position).normalize();
    t1.crossVectors(dir0, new V3(0, 1, 0)).normalize(); t2.crossVectors(dir0, t1).normalize();
    const disk = (i, r) => { const u = (0.5 + i * 0.7548776662) % 1, v = (0.5 + i * 0.5698402910) % 1; const rr = Math.sqrt(u) * r, a = v * Math.PI * 2; return [rr * Math.cos(a), rr * Math.sin(a)]; };
    const keyAt = (i) => { const [dx, dz] = disk(i, 0.085); key.position.set(keyP.x + dx, keyP.y, keyP.z + dz); key.target.position.set(keyT.x + dx, keyT.y, keyT.z + dz); place(key); place(key.target); };
    const moonAt = (i) => { const [a, b] = disk(i + 7, Math.tan(0.03)); moon.position.copy(dir0).addScaledVector(t1, a).addScaledVector(t2, b).normalize().multiplyScalar(moonP.distanceTo(moon.target.position)).add(moon.target.position); place(moon); };
    const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    key.color.copy(white); moon.color.copy(white);
    const progressive = async (fn, minN, maxN, until) => {
      let n = 0;
      while (n < maxN) { for (let k = 0; k < 4 && n < maxN; k++) fn(n++); R.setRenderTarget(null); sync(); if (o.onProgress) o.onProgress(n, maxN); if (n >= minN && performance.now() > until) break; await nextFrame(); }
      return n;
    };
    setDoor(false);
    const nKM = await progressive((i) => {
      keyAt(i); only(new Map([[key, 1]])); pass('A', [0, 0, 0, 1], 1, [key]);
      moonAt(i); only(new Map([[moon, 1]])); pass('B', [0, 0, 0, 1], 1, [moon]);
    }, 8, o.maxN || (SNAP ? 8 : 128), t0 + budgetMs);
    setDoor(true); only(new Map([[moon, 1]]));
    const nMO = await progressive((i) => { moonAt(i); pass('C', [1, 0, 0, 0], 1, [moon]); }, 8, o.maxDoor || (SNAP ? 8 : 64), performance.now() + budgetMs * 0.35);
    bakeU.n.value.set(1 / nKM, 1 / nKM, 1 / nMO);
    // one mip chain per texture, after all samples are in (also offline: a mipmap filter without mips samples as black)
    const empty = new T.Scene();
    surfs.forEach((s) => ['A', 'B', 'C'].forEach((k) => { s[k].texture.generateMipmaps = true; R.setRenderTarget(s[k]); R.render(empty, bakeCam); }));
    // restore the scene
    casterRT.dispose();
    surfs.forEach((s) => { scene.remove(s.proxy); s.proxy.material.dispose(); s.proxy = null; });
    saved.forEach(({ l, i, c, v }) => { l.intensity = i; l.color.copy(c); l.visible = v; l.layers.disable(BL); });
    sh.forEach(({ l, size, r, b }) => { setMap(l, size); l.shadow.radius = r; l.shadow.blurSamples = b; });
    key.position.copy(keyP); key.target.position.copy(keyT); moon.position.copy(moonP); place(key); place(key.target); place(moon);
    pivot.rotation.y = st.door; pivot.updateMatrix(); pivot.updateMatrixWorld(true);
    dish.visible = st.dish; phone.visible = st.phone; scene.background = st.bg; R.autoClear = st.ac; R.setClearColor(st.cc, st.ca); R.setRenderTarget(null);
    bakeU.keyPos.value.copy(key.position); bakeU.keyCol.value.copy(key.color).multiplyScalar(key.intensity);
    bakeU.moonDir.value.copy(moon.position).sub(moon.target.position).normalize(); bakeU.moonCol.value.copy(moon.color).multiplyScalar(moon.intensity);
    hideList.forEach((x) => { x.visible = true; });
    if (!o.offline) surfs.forEach(useBaked);
    markAllShadows();
    return { samples: nKM, door: nMO, ms: performance.now() - t0 };
  }

  // ------------------------------------------------------------------ the bake on file (img/bake/)
  // Built once, offline, at settings no visitor's device could afford (?bake=1, scripts/showcase-bake.cjs, path
  // traced in showcase/bake.js), and loaded with the page. Everything that never moves carries its light with it:
  // large simple meshes in a lightmap atlas (own UV set), finely tessellated ones per vertex. Per texel or vertex:
  //   lamp: soft shadow, cone and falloff   window: soft shadow   fridge lights (door open)   ambient occlusion
  //   indirect light (two bounces) from the lamp, from the window and from the fridge, kept apart
  // Static materials get their own copy of the shader without the light loop and without a single shadow-map
  // lookup: lamp and window are applied with their current colour and direction from the stored shadow (so
  // normal maps and highlights still react to the view), indirect light is re-coloured, so the time chapter
  // still turns night into day and the fridge light still fades in with the door. Rim and sky fills are added
  // as before, the dish spots analytically.
  // Moving things (door, drawer, phone, dish, products) shadow the static ones through two small shadow maps that
  // hold only them; the bake leaves the door out, so its shadow is right at any angle. By day the sun turns, so
  // the window's map then holds every caster (re-rendered only while the sun moves). Moving things themselves
  // keep the real-time lights and read their indirect light from a grid of probes baked the same way. The four
  // soft bounce lamps that used to fake indirect light are gone, and so are the painted contact shadows.
  const PROBE = { min: new V3(-1.7, 0.05, -0.38), max: new V3(3.3, 2.45, 1.82), dim: [26, 13, 12] };
  const ROOM = { min: [-5.4, 0, -0.45], max: [5.4, 4.2, 4.6] }; // where the camera can see: lightmaps stop here
  const PK = {
    fridge: { value: 0 }, day: { value: 0 }, moonDir: { value: new V3() }, rimDir: { value: new V3() }, rimCol: { value: new T.Color() }, fCol: { value: new T.Color() },
    V: { value: null }, G: { value: null }, giDir: { value: 0 }, size: { value: new T.Vector2(1, 1) }, scale: { value: new T.Vector4(1, 1, 1, 1) },
    dynK: { value: null }, dynKM: { value: new T.Matrix4() }, dynM: { value: null }, dynMM: { value: new T.Matrix4() },
    dishPos: { value: [new V3(), new V3()] }, dishDir: { value: [new V3(), new V3()] }, dishCol: { value: [new T.Color(0, 0, 0), new T.Color(0, 0, 0)] }, dishP: { value: [new T.Vector4(), new T.Vector4()] },
    pbTex: { value: null }, pbMin: { value: PROBE.min.clone() }, pbInv: { value: new V3(1, 1, 1).divide(PROBE.max.clone().sub(PROBE.min)) }, pbDim: { value: new V3(...PROBE.dim) },
  };
  let packOn = false;
  const dynamicRoots = () => [tambour.root, pivot, drawer, phone, dish, rcG, flipTiles, mascot.root, ...foliage, heapFx.root, heapFx.plant, clockHands.h, clockHands.m, ...PRODUCTS.map((p) => p.g), ...buyItems.map((it) => it.g)].filter(Boolean);
  // what counts as static: lit, opaque, never moved. Decided the same way when baking and when loading (the bake
  // records count and size of each, and the page refuses files that do not match).
  const litOpaque = (o) => o.isMesh && [].concat(o.material).every((m) => m && m.isMeshStandardMaterial && !(m.transmission > 0) && !(m.transparent && !(m.alphaTest > 0)) && m.colorWrite !== false && m.visible !== false);
  function staticMeshes() {
    const skip = new Set([...dynamicRoots(), ...fx]), out = [];
    scene.traverse((o) => { if (!litOpaque(o)) return; for (let q = o; q; q = q.parent) if (skip.has(q)) return; out.push(o); });
    return out;
  }
  function doorMeshes() {
    const prod = new Set(PRODUCTS.map((p) => p.g)), out = [];
    pivot.traverse((o) => { if (!litOpaque(o) || !o.visible) return; for (let q = o; q; q = q.parent) if (prod.has(q)) return; out.push(o); });
    return out;
  }
  // a mesh's geometry with its instances written out (in world space); a plain mesh keeps its own (local space)
  const IM = new T.Matrix4(), WM = new T.Matrix4();
  const comp = (a, i, c) => (c === 0 ? a.getX(i) : c === 1 ? a.getY(i) : c === 2 ? a.getZ(i) : a.getW(i));
  // a double-sided sheet (towel, calendar, bowl, lamp shade, leaves) is lit differently on its two sides, but has
  // one place in the bake per triangle: the bake and the page use it as two one-sided layers, back to back
  const twoSided = (o) => [].concat(o.material).some((m) => m && m.side === T.DoubleSide);
  function doubleSided(g) {
    const n = g.attributes.position.count, I = g.index ? g.index.array : Uint32Array.from({ length: n }, (_, i) => i), L = I.length;
    const out = new T.BufferGeometry(), index = new Uint32Array(L * 2);
    Object.keys(g.attributes).forEach((k) => {
      const a = g.attributes[k], is = a.itemSize, arr = new a.array.constructor(n * is * 2);
      for (let v = 0; v < n; v++) for (let c = 0; c < is; c++) { const x = comp(a, v, c); arr[v * is + c] = x; arr[(n + v) * is + c] = k === 'normal' ? -x : x; }
      out.setAttribute(k, new T.BufferAttribute(arr, is, a.normalized));
    });
    for (let t = 0; t < L; t += 3) { index[t] = I[t]; index[t + 1] = I[t + 1]; index[t + 2] = I[t + 2]; index[L + t] = I[t] + n; index[L + t + 1] = I[t + 2] + n; index[L + t + 2] = I[t + 1] + n; }
    out.setIndex(new T.BufferAttribute(index, 1));
    g.groups.forEach((gr) => out.addGroup(gr.start, gr.count, gr.materialIndex));
    g.groups.forEach((gr) => out.addGroup(L + gr.start, gr.count, gr.materialIndex));
    return out;
  }
  function expandGeometry(o) {
    if (!o.isInstancedMesh) return twoSided(o) ? doubleSided(o.geometry) : o.geometry;
    o.updateMatrixWorld(true);
    const parts = [];
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, IM); WM.multiplyMatrices(o.matrixWorld, IM);
      const g = o.geometry.clone(); g.applyMatrix4(WM);
      if (o.instanceColor) {
        const n = g.attributes.position.count, c = new Float32Array(n * 3), src = g.attributes.color;
        for (let v = 0; v < n; v++) for (let k = 0; k < 3; k++) c[v * 3 + k] = o.instanceColor.array[i * 3 + k] * (src ? comp(src, v, k) : 1);
        g.setAttribute('color', new T.BufferAttribute(c, 3));
      }
      parts.push(g);
    }
    const merged = T.BufferGeometryUtils.mergeGeometries(parts);
    return twoSided(o) ? doubleSided(merged) : merged;
  }
  // the bake's view of a mesh: world positions and normals, uvs (for cut-outs), triangles and their materials
  function meshItem(o) {
    const g = expandGeometry(o), P = g.attributes.position, Nm = g.attributes.normal, n = P.count;
    const M = o.isInstancedMesh ? new T.Matrix4() : o.matrixWorld, NM = new T.Matrix3().getNormalMatrix(M), v = new V3();
    const pos = new Float32Array(n * 3), nrm = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i).applyMatrix4(M).toArray(pos, i * 3); if (Nm) v.fromBufferAttribute(Nm, i).applyMatrix3(NM).normalize().toArray(nrm, i * 3); }
    const index = g.index ? Uint32Array.from(g.index.array) : Uint32Array.from({ length: n }, (_, i) => i);
    const mats = [].concat(o.material), triMat = new Uint8Array(index.length / 3);
    if (Array.isArray(o.material)) g.groups.forEach((gr) => { for (let t = gr.start / 3; t < (gr.start + gr.count) / 3 && t < triMat.length; t++) triMat[t] = gr.materialIndex || 0; });
    const col = g.attributes.color ? Float32Array.from({ length: n * 3 }, (_, i) => comp(g.attributes.color, (i / 3) | 0, i % 3)) : null;
    const uv = g.attributes.uv ? Float32Array.from({ length: n * 2 }, (_, i) => comp(g.attributes.uv, (i / 2) | 0, i % 2)) : null;
    return { pos, nrm, uv, col, index, triMat, mats, layered: twoSided(o), lm: !!o.userData.bakeLm };
  }
  const PK_FRAG = `
    uniform sampler2D pkVT, pkGT; uniform vec2 pkSz; uniform vec4 pkS; uniform float pkFridge, pkDay, pkGiDir;
    uniform vec3 pkKeyCol, pkMoonCol, pkKeyPos, pkMoonDir, pkSky, pkRimDir, pkRimCol, pkFCol;
    uniform sampler2D pkDynK, pkDynM; uniform mat4 pkDynKM, pkDynMM;
    uniform vec3 pkDishPos[2], pkDishDir[2], pkDishCol[2]; uniform vec4 pkDishP[2];
    varying vec3 vPkW, vPkN;
    #ifdef PK_LM
    varying vec2 vPkUv; varying vec4 vPkRect;
    // stay inside the own chart (half a texel at the resolution read), so neighbouring charts never bleed in
    vec2 pkUvIn(float texels) { vec2 h = texels * 0.5 / pkSz; return clamp(vPkUv, vPkRect.xy + h, vPkRect.zw - h); }
    #else
    varying vec4 vPkV; varying vec3 vPkGk, vPkGm, vPkGf;
    #endif
    // depth as three.js (r16x on) packs it: the most significant byte in r (its unpackRGBAToDepth)
    float pkDepth(vec4 v) { return dot(v, vec4(255.0 / 256.0, 255.0 / 65536.0, 255.0 / 16777216.0, 1.0 / 16777216.0)); }
    // shadow of what the map holds (the moving things; by day, for the window, everything): 6 taps, rotated per pixel
    // outside the map: outV (lit where the map holds only the moving things; by day, for the window, the wall around it)
    float pkDyn(sampler2D m, mat4 M, float rad, float outV) {
      vec4 c = M * vec4(vPkW + vPkN * 0.006, 1.0); c.xyz /= c.w;
      if (c.w <= 0.0 || c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) return outV;
      float a0 = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) * 6.2831853, s = 0.0;
      for (int i = 0; i < 6; i++) { float fi = float(i); float r = sqrt((fi + 0.5) / 6.0) * rad; float a = a0 + fi * 2.3999632;
        s += step(c.z, pkDepth(texture2D(m, c.xy + vec2(cos(a), sin(a)) * r)) + 0.0006); }
      return s / 6.0;
    }`;
  const PK_VERT = `
    varying vec3 vPkW, vPkN;
    #ifdef PK_LM
    attribute vec2 pkUv; attribute vec4 pkRect; varying vec2 vPkUv; varying vec4 vPkRect;
    #else
    attribute vec4 pkV, pkGk, pkGm, pkGf; varying vec4 vPkV; varying vec3 vPkGk, vPkGm, vPkGf;
    #endif`;
  // the static copy of a material: same look, light from the bake
  const pkMats = new Map(), pkSync = [];
  function pkMaterial(m, mode, front) {
    const id = m.uuid + mode + (front ? 'f' : ''); if (pkMats.has(id)) return pkMats.get(id);
    const c = m.clone(); c.userData = Object.assign({}, m.userData, { pk: mode });
    if (front) c.side = T.FrontSide; // the geometry carries both sides as layers (doubleSided)
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey();
    const u = { pkVT: PK.V, pkGT: PK.G, pkGiDir: PK.giDir, pkSz: PK.size, pkS: PK.scale, pkFridge: PK.fridge, pkDay: PK.day, pkKeyCol: bakeU.keyCol, pkMoonCol: bakeU.moonCol, pkKeyPos: bakeU.keyPos, pkMoonDir: PK.moonDir, pkSky: bakeU.sky,
      pkRimDir: PK.rimDir, pkRimCol: PK.rimCol, pkFCol: PK.fCol, pkDynK: PK.dynK, pkDynKM: PK.dynKM, pkDynM: PK.dynM, pkDynMM: PK.dynMM, pkDishPos: PK.dishPos, pkDishDir: PK.dishDir, pkDishCol: PK.dishCol, pkDishP: PK.dishP };
    c.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(c, sh, r);
      Object.assign(sh.uniforms, u);
      const def = mode === 'lm' ? '#define PK_LM\n' : '';
      sh.vertexShader = def + sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + PK_VERT)
        .replace('#include <fog_vertex>', `#include <fog_vertex>
          vPkW = (modelMatrix * vec4(transformed, 1.0)).xyz; vPkN = normalize(mat3(modelMatrix) * objectNormal);
          #ifdef PK_LM
          vPkUv = pkUv; vPkRect = pkRect;
          #else
          vPkV = pkV; vPkGk = pkGk.rgb; vPkGm = pkGm.rgb; vPkGf = pkGf.rgb;
          #endif`);
      // the material's own direct-light function (a patch may extend RE_Direct_Physical), for the baked lights
      const fns = [...sh.fragmentShader.matchAll(/#define RE_Direct\s+(RE_Direct_\w+)/g)], fn = fns.length ? fns[fns.length - 1][1] : 'RE_Direct_Physical';
      sh.fragmentShader = def + '#define PK_DIRECT ' + fn + '\n' + sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + PK_FRAG)
        // no light loop at all: every light that reaches a static surface is applied below. Undefined right before
        // the loop, after any material patch (porcelain glow, leaf translucency) has put in its own RE_Direct
        .replace('#include <lights_fragment_begin>', '#undef RE_Direct\n#undef RE_Direct_RectArea\n#include <lights_fragment_begin>')
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
          #ifdef PK_LM
          vec4 pv = texture2D(pkVT, pkUvIn(1.0)); vec2 gu = pkUvIn(2.0);
          vec4 tk = texture2D(pkGT, vec2(gu.x, gu.y / 3.0)), tm = texture2D(pkGT, vec2(gu.x, (gu.y + 1.0) / 3.0)), tf = texture2D(pkGT, vec2(gu.x, (gu.y + 2.0) / 3.0));
          vec3 gk = tk.rgb, gm = tm.rgb, gf = tf.rgb;
          // directional indirect light: the bake stores the mean direction the bounce light comes from. Relative to
          // the surface's own normal (where the bake measured it), a bumped normal facing that way gets more of it,
          // one facing away less (as Unity's directional lightmaps). A direction of length 0 changes nothing
          float pkGiF = 1.0;
          if (pkGiDir > 0.5) {
            // light arriving from below the surface cannot be: such texels (sampled from inside a closed body and
            // filled from neighbours) fade back to plain light
            vec3 pd = vec3(tk.a, tm.a, tf.a) * 2.0 - 1.0; float pdN = dot(normalize(vPkN), pd);
            pkGiF = mix(1.0, max(dot(inverseTransformDirection(normal, viewMatrix), pd) + 0.5, 0.0) / (max(pdN, 0.0) + 0.5), smoothstep(0.05, 0.25, pdN));
          }
          #else
          vec4 pv = vPkV; vec3 gk = vPkGk, gm = vPkGm, gf = vPkGf; float pkGiF = 1.0;
          #endif
          // stored as square roots (finer steps in the dark), scaled by the bake's maxima
          float pkAO = pv.b;
          vec3 pkE = (gk * gk * pkS.y * pkKeyCol + gm * gm * pkS.z * pkMoonCol + gf * gf * pkS.w * pkFridge) * pkGiF + pv.a * pv.a * pkS.x * pkFCol * pkFridge;
          irradiance += pkSky;
          directLight.visible = true;
          // only where the bake says the light arrives (the lamp's cone, the moonlit patches): elsewhere neither the
          // shadow lookups of the moving things nor the light itself are needed (below 1/2000 of full light)
          float pkK = pv.r * pv.r, pkM = mix(pv.g * pv.g, 1.0, pkDay);
          if (pkK > 0.0005 && pkKeyCol.r + pkKeyCol.g + pkKeyCol.b > 0.0) {
            directLight.direction = normalize((viewMatrix * vec4(pkKeyPos, 1.0)).xyz - geometryPosition);
            directLight.color = pkKeyCol * (PI * pkK * pkDyn(pkDynK, pkDynKM, 0.0022, 1.0));
            PK_DIRECT(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          }
          if (pkM > 0.0005 && pkMoonCol.r + pkMoonCol.g + pkMoonCol.b > 0.0) {
            directLight.direction = normalize((viewMatrix * vec4(pkMoonDir, 0.0)).xyz);
            directLight.color = pkMoonCol * (PI * pkM * pkDyn(pkDynM, pkDynMM, 0.0016, 1.0 - pkDay));
            PK_DIRECT(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          }
          directLight.direction = normalize((viewMatrix * vec4(pkRimDir, 0.0)).xyz);
          directLight.color = pkRimCol;
          PK_DIRECT(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          // the dish's two spots (recipe chapter), without shadows
          for (int i = 0; i < 2; i++) {
            if (pkDishCol[i].r + pkDishCol[i].g + pkDishCol[i].b <= 0.0) continue;
            vec3 Lw = pkDishPos[i] - vPkW; float dl = length(Lw); Lw /= dl;
            float sa = smoothstep(pkDishP[i].z, pkDishP[i].w, dot(Lw, pkDishDir[i])) * pow(saturate(1.0 - dl / pkDishP[i].x), pkDishP[i].y);
            if (sa <= 0.0) continue;
            directLight.direction = normalize((viewMatrix * vec4(Lw, 0.0)).xyz);
            directLight.color = pkDishCol[i] * (PI * sa);
            PK_DIRECT(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          }`)
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>
          reflectedLight.indirectDiffuse *= pkAO;
          reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), pkAO, material.roughness);
          reflectedLight.indirectDiffuse += pkE * material.diffuseColor;`)
        // the baked occlusion travels in alpha to the screen-space occlusion pass, which then only adds what is missing
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\ngl_FragColor.a = max(pkAO, 0.04);');
    };
    c.customProgramCacheKey = () => prevKey + '|pk-' + mode;
    // follow later changes made to the original (emissive panels, environment swaps ...), not the other way round
    const keys = ['color', 'emissive', 'emissiveIntensity', 'opacity', 'envMap', 'envMapIntensity', 'roughness', 'metalness', 'map', 'visible'];
    const seen = {}; const snap = () => keys.forEach((k) => { const v = m[k]; seen[k] = v && v.isColor ? v.getHex() : v; });
    snap();
    pkSync.push(() => {
      for (const k of keys) {
        const v = m[k], now = v && v.isColor ? v.getHex() : v; if (now === seen[k]) continue;
        seen[k] = now; if (v && v.isColor) c[k].copy(v); else { if ((c[k] == null) !== (v == null)) c.needsUpdate = true; c[k] = v; }
      }
    });
    pkMats.set(id, c); return c;
  }
  // indirect light from the probe grid, for every other lit material
  function probePatch(m) {
    if (!m.isMeshStandardMaterial || m.userData.pk || m.userData.probe) return; m.userData.probe = true;
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey(), floor = !!m.userData.floorAO;
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev.call(m, sh, r);
      Object.assign(sh.uniforms, { pbTex: PK.pbTex, pbMin: PK.pbMin, pbInv: PK.pbInv, pbDim: PK.pbDim });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vPbW;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          { vec4 pbw = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
            pbw = instanceMatrix * pbw;
            #endif
            vPbW = (modelMatrix * pbw).xyz; }`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          precision highp sampler3D;
          uniform sampler3D pbTex; uniform vec3 pbMin, pbInv, pbDim; varying vec3 vPbW;
          // irradiance from L1 spherical harmonics, three blocks (R, G, B) side by side in one 3D texture
          vec3 pbE(vec3 p, vec3 n) {
            vec3 g = clamp((p - pbMin) * pbInv, 0.0, 1.0) * (pbDim - 1.0) + 0.5;
            float w = pbDim.x * 3.0; vec3 c = vec3(g.x / w, g.y / pbDim.y, g.z / pbDim.z), dx = vec3(pbDim.x / w, 0.0, 0.0); vec4 n4 = vec4(1.0, n);
            return max(vec3(dot(texture(pbTex, c), n4), dot(texture(pbTex, c + dx), n4), dot(texture(pbTex, c + 2.0 * dx), n4)), 0.0);
          }`)
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
          irradiance += PI * pbE(vPbW, inverseTransformDirection(normal, viewMatrix));`);
      // the fridge door stands on the floor but is not in the bake (it turns): the floor's occlusion, as the bake
      // measures it (cosine-weighted, 0.5 m reach), from height and facing alone, since turning changes neither.
      // Without it the door's lower edge catches full ambient light and reflection and the fridge seems to float
      if (floor) sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
          { float fh = 1.0 - clamp(vPbW.y / 0.5, 0.0, 1.0), fy = inverseTransformDirection(normal, viewMatrix).y;
            float fAO = 1.0 - 0.85 * fh * fh * clamp(0.5 - 0.5 * fy, 0.0, 1.0);
            reflectedLight.indirectDiffuse *= fAO;
            #if defined( USE_CLEARCOAT )
            clearcoatSpecularIndirect *= fAO;
            #endif
            #if defined( USE_SHEEN )
            sheenSpecularIndirect *= fAO;
            #endif
            reflectedLight.indirectSpecular *= computeSpecularOcclusion(saturate(dot(geometryNormal, geometryViewDir)), fAO, material.roughness); }`);
    };
    m.customProgramCacheKey = () => prevKey + (floor ? '|probe-floor' : '|probe');
    m.needsUpdate = true;
  }
  // GPU helper: RGBE bytes -> half float
  const fsq = new T.FullScreenQuad(null);
  const rgbeMat = new T.ShaderMaterial({ uniforms: { t: { value: null } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ vec4 c = floor(texture2D(t, vUv) * 255.0 + 0.5); gl_FragColor = vec4(c.a > 0.0 ? (c.rgb + 0.5) * exp2(c.a - 136.0) : vec3(0.0), 1.0); }' });
  // a baked cube capture (6 RGBE faces stacked) -> half-float cube on the GPU -> prefiltered reflection map
  function decodeEnv(e) {
    const n = e.w, cube = new T.WebGLCubeRenderTarget(n, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    const prev = R.getRenderTarget(); fsq.material = rgbeMat;
    for (let i = 0; i < 6; i++) {
      const src = new T.DataTexture(e.data.subarray(i * n * n * 4, (i + 1) * n * n * 4), n, n, T.RGBAFormat, T.UnsignedByteType); src.needsUpdate = true;
      rgbeMat.uniforms.t.value = src; R.setRenderTarget(cube, i); fsq.render(R); src.dispose();
    }
    R.setRenderTarget(prev);
    const t = pm.fromCubemap(cube.texture).texture; t.userData.cube = cube.texture; return t; // the cube stays for the floor
  }
  // probes: K, M, F blocks (12 floats per probe: R, G, B rows of [dc, x, y, z]) combined with the current light colours
  const probe = { K: null, M: null, F: null, tex: null, sig: '' };
  function updateProbes() {
    if (!probe.K) return;
    const kc = bakeU.keyCol.value, mc = bakeU.moonCol.value, f = PK.fridge.value;
    // redone only when a light colour changed (to 4 decimals, as before); no string built per frame
    const ps = probe.ps || (probe.ps = new Float64Array(7).fill(NaN));
    const chg = (i, x) => { const r = Math.round(x * 1e4); if (r === ps[i]) return 0; ps[i] = r; return 1; };
    if (!(chg(0, kc.r) | chg(1, kc.g) | chg(2, kc.b) | chg(3, mc.r) | chg(4, mc.g) | chg(5, mc.b) | chg(6, f))) return;
    const [gx, gy, gz] = PROBE.dim, d = probe.tex.image.data, w = 3 * gx, K = probe.K, M = probe.M, F = probe.F, kk = [kc.r, kc.g, kc.b], mm = [mc.r, mc.g, mc.b];
    for (let z = 0; z < gz; z++) for (let y = 0; y < gy; y++) for (let x = 0; x < gx; x++) {
      const p = ((z * gy + y) * gx + x) * 12;
      for (let c = 0; c < 3; c++) { const o = (((z * gy + y) * w) + c * gx + x) * 4; for (let j = 0; j < 4; j++) d[o + j] = T.DataUtils.toHalfFloat(K[p + c * 4 + j] * kk[c] + M[p + c * 4 + j] * mm[c] + F[p + c * 4 + j] * f); }
    }
    probe.tex.needsUpdate = true;
  }
  // shadow maps for the static surfaces: the moving things only (and by day, for the window, everything)
  const DYN = 7;
  const dyn = { key: null, moon: null, day: -1, mats: new Map() };
  const dynCC = new T.Color();
  // depth material per original material, so cut-outs (leaves) cast the right shadow
  const depthOf = (m) => {
    let d = dyn.mats.get(m);
    if (!d) { d = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: m.side }); if (m.alphaTest > 0) { d.map = m.map; d.alphaMap = m.alphaMap; d.alphaTest = m.alphaTest; } dyn.mats.set(m, d); }
    return d;
  };
  function renderDyn(doKey = true, doMoon = true) {
    const bg = scene.background, ac = R.autoClear, cc = R.getClearColor(dynCC), ca = R.getClearAlpha(), nu = R.shadowMap.needsUpdate;
    const swapped = [];
    // casters draw their depth; everything else stays out (by day the window light's map takes all layers, and a
    // non-caster drawn with its own material would write colour into the map, or sample the map it is drawn into)
    const muted = [];
    scene.traverse((o) => {
      if (o.isMesh && o.castShadow && o.material) { swapped.push([o, o.material]); o.material = Array.isArray(o.material) ? o.material.map(depthOf) : depthOf(o.material); }
      else if ((o.isMesh || o.isSprite || o.isPoints || o.isLine) && o.visible) { muted.push(o); o.visible = false; }
    });
    scene.background = null; R.shadowMap.needsUpdate = false; R.autoClear = true; R.setClearColor(0xffffff, 1);
    [[key, dyn.key, PK.dynKM, false, doKey], [moon, dyn.moon, PK.dynMM, PK.day.value > 0.5, doMoon]].forEach(([l, rt, u, all, on]) => {
      if (!on) return;
      l.shadow.updateMatrices(l); const c = l.shadow.camera, lm = c.layers.mask; if (all) c.layers.enableAll(); else c.layers.set(DYN);
      R.setRenderTarget(rt); R.render(scene, c); c.layers.mask = lm; u.value.copy(l.shadow.matrix);
    });
    swapped.forEach(([o, m]) => { o.material = m; }); muted.forEach((o) => { o.visible = true; });
    scene.background = bg; R.shadowMap.needsUpdate = nu; R.autoClear = ac; R.setClearColor(cc, ca); R.setRenderTarget(null);
  }
  // per frame: dish spots, light directions, day or night, probe colours, materials. 2 = shadow maps must be redrawn
  const dishTmp = new V3(), pkVis = [];
  function packFrame() {
    if (!packOn) return 0;
    [dishKey, dishRim].forEach((l, i) => {
      if (!(l.intensity > 0) || !dish.visible) { PK.dishCol.value[i].setRGB(0, 0, 0); return; }
      PK.dishPos.value[i].setFromMatrixPosition(l.matrixWorld); dishTmp.setFromMatrixPosition(l.target.matrixWorld);
      PK.dishDir.value[i].copy(PK.dishPos.value[i]).sub(dishTmp).normalize(); PK.dishCol.value[i].copy(l.color).multiplyScalar(l.intensity);
      PK.dishP.value[i].set(l.distance, l.decay, Math.cos(l.angle), Math.cos(l.angle * (1 - l.penumbra)));
    });
    PK.moonDir.value.copy(moon.position).sub(moon.target.position).normalize();
    PK.rimDir.value.copy(rim.position).sub(rim.target.position).normalize(); PK.rimCol.value.copy(rim.color).multiplyScalar(rim.intensity * Math.PI);
    pkSync.forEach((f) => f()); pkVis.forEach((f) => f());
    updateProbes();
    const day = daylight.k > 0.002 ? 1 : 0; if (day === dyn.day) return 1;
    dyn.day = day; PK.day.value = day; return 2;
  }
  // L: { entries: { name: { w, h, type, data } }, meta } as read from img/bake/light.txt (or made by the offline bake)
  function applyPack(L) {
    if (!R.capabilities.isWebGL2) return false;
    const E = L.entries, meta = L.meta, get = (k) => { if (!E[k]) throw new Error('bake entry missing: ' + k); return E[k]; };
    // check and prepare everything before changing anything: a pack that does not fit leaves the scene as it was
    const list = staticMeshes();
    if (!meta || !meta.meshes || meta.meshes.length !== list.length) throw new Error('static meshes do not match the bake');
    ['PK', 'PM', 'PF', 'LM:V', 'LM:G', ...(BAKE ? [] : ['ENV:night', 'ENV:day', 'REFL:night', 'REFL:day'])].forEach(get);
    const np = PROBE.dim[0] * PROBE.dim[1] * PROBE.dim[2] * 12;
    if (['PK', 'PM', 'PF'].some((k) => E[k].data.length !== np)) throw new Error('probe grid does not match');
    const attr = (src, remap) => {
      const is = src.itemSize, a = new src.array.constructor(remap.length * is);
      for (let k = 0; k < remap.length; k++) for (let c = 0; c < is; c++) a[k * is + c] = comp(src, remap[k], c);
      return new T.BufferAttribute(a, is, src.normalized);
    };
    const plan = list.map((o, i) => {
      const mm = meta.meshes[i], g = expandGeometry(o), n = g.attributes.position.count, tris = (g.index ? g.index.count : n) / 3;
      if (mm.verts !== n || mm.tris !== tris) throw new Error('mesh ' + i + ' does not match the bake');
      let ng;
      if (mm.mode === 'lm') {
        const remap = get(`M${i}:remap`).data, index = get(`M${i}:index`).data, uv = get(`M${i}:uv`).data, rect = get(`M${i}:rect`).data;
        if (index.length !== tris * 3 || uv.length !== remap.length * 2) throw new Error('lightmap layout of mesh ' + i + ' does not match');
        ng = new T.BufferGeometry();
        Object.keys(g.attributes).forEach((k) => ng.setAttribute(k, attr(g.attributes[k], remap)));
        ng.setIndex(new T.BufferAttribute(index, 1));
        ng.setAttribute('pkUv', new T.BufferAttribute(uv, 2)); ng.setAttribute('pkRect', new T.BufferAttribute(rect, 4));
        g.groups.forEach((gr) => ng.addGroup(gr.start, gr.count, gr.materialIndex));
      } else {
        const V = get(`M${i}:V`).data, G = get(`M${i}:G`).data;
        if (V.length !== n * 4 || G.length !== n * 12) throw new Error('vertex light of mesh ' + i + ' does not match');
        ng = g === o.geometry ? g.clone() : g;
        ng.setAttribute('pkV', new T.BufferAttribute(V, 4, true));
        ['pkGk', 'pkGm', 'pkGf'].forEach((k, j) => ng.setAttribute(k, new T.BufferAttribute(G.subarray(j * n * 4, (j + 1) * n * 4), 4, true)));
      }
      ng.computeBoundingSphere(); ng.computeBoundingBox();
      return { o, ng, mode: mm.mode };
    });
    // textures
    const tex = (e) => { const t = new T.DataTexture(e.data, e.w, e.h, T.RGBAFormat, T.UnsignedByteType); t.minFilter = t.magFilter = T.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
    const vE = get('LM:V'); PK.V.value = tex(vE); PK.G.value = tex(get('LM:G')); PK.size.value.set(vE.w, vE.h);
    PK.scale.value.set(meta.FS, meta.GS[0], meta.GS[1], meta.GS[2]); PK.giDir.value = meta.giDir ? 1 : 0;
    // the fridge's light colour (the bake stores its brightness): mean colour of its lights, brightness 1
    { const c = new T.Color(0, 0, 0); [area, inSpot, inFill, doorFill, spill].filter(Boolean).forEach((l) => c.add(l.color)); const y = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; PK.fCol.value.copy(c).multiplyScalar(1 / y); }
    // probes
    const [gx, gy, gz] = PROBE.dim;
    probe.K = get('PK').data; probe.M = get('PM').data; probe.F = get('PF').data;
    probe.tex = new T.Data3DTexture(new Uint16Array(3 * gx * gy * gz * 4), 3 * gx, gy, gz);
    Object.assign(probe.tex, { type: T.HalfFloatType, format: T.RGBAFormat, minFilter: T.LinearFilter, magFilter: T.LinearFilter, unpackAlignment: 1 });
    probe.tex.wrapS = probe.tex.wrapT = probe.tex.wrapR = T.ClampToEdgeWrapping;
    PK.pbTex.value = probe.tex; probe.ps = null;
    // reflections: chrome and phone (env), and the worktop on the levels without its real-time mirror
    if (E['ENV:night']) {
      envTex.night = decodeEnv(E['ENV:night']); envTex.day = decodeEnv(E['ENV:day']); envTex.cur = null; envCaptured = true;
      setEnv(daylight.k > 0.5 ? envTex.day : envTex.night);
      refl.setBaked(decodeEnv(E['REFL:night']), decodeEnv(E['REFL:day']));
    }
    // lights that the bake replaces, painted stand-ins
    bounceLights.forEach((l) => { l.visible = false; scene.remove(l); });
    shelfLed.visible = false; scene.remove(shelfLed);
    staticDecals.forEach((m) => { m.visible = false; });
    // shadow maps of the moving things
    dyn.key = new T.WebGLRenderTarget(1024, 1024); dyn.moon = new T.WebGLRenderTarget(2048, 2048);
    PK.dynK.value = dyn.key.texture; PK.dynM.value = dyn.moon.texture;
    dynamicRoots().forEach((r) => { if (r === rcG) return; r.traverse((o) => { if (o.isMesh && o.castShadow) o.layers.enable(DYN); }); });
    // static meshes: new geometry and the baked copy of their material; instanced ones become one plain mesh
    plan.forEach(({ o, ng, mode }) => {
      const front = twoSided(o), mat = Array.isArray(o.material) ? o.material.map((m) => pkMaterial(m, mode, front)) : pkMaterial(o.material, mode, front);
      if (o.isInstancedMesh) {
        const m = new T.Mesh(ng, mat), parent = o.parent;
        Object.assign(m, { castShadow: o.castShadow, receiveShadow: false, renderOrder: o.renderOrder, name: o.name });
        m.layers.mask = o.layers.mask; parent.remove(o); scene.add(m);
        // follows the original's visibility (chapters show and hide things by the original object)
        pkVis.push(() => { let v = o.visible; for (let q = parent; q && v; q = q.parent) v = q.visible; m.visible = v; });
      } else { o.geometry = ng; o.material = mat; o.receiveShadow = false; }
    });
    // light in the shaders
    bakeU.keyPos.value.copy(key.position);
    bakeInfo = bakeInfo || { pack: true }; daylight.applied = -1; applyDaylight(daylight.k);
    packOn = true; dyn.day = -1;
    markAllShadows(); shadowDirty = true;
    return true;
  }

  if (SNAP) window.__frugio = { T, scene, R, cam }; // for scripts/showcase-thumbs.cjs
  // ---- the offline bake itself (?bake=1): everything above at full quality, then handed to the bake script
  async function offlineBake(onStep, nextFrame) {
    window.__frugio = { T, scene, R, dynamicRoots, fx, pivot, interior, chromeMeshes, gobo, staticMeshes }; // for the bake script and its inspection
    const q = (k, d) => +((new RegExp('[?&]' + k + '=([\\d.e-]+)').exec(location.search) || [])[1] || d);
    const log = (t) => { onStep('light', t); console.log('[bake] ' + t); };
    await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'bake.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    applyDaylight(0); daylight.baking = true;
    const t0 = performance.now();
    pivot.rotation.y = 0; pivot.updateMatrix(); scene.updateMatrixWorld(true);
    const items = staticMeshes().map(meshItem);
    // the door, closed (as it is most of the time): it occludes the floor and the bounce light in front of the fridge
    const doorShutItems = doorMeshes().map(meshItem);
    // the door, open (it is in the fridge's light; for lamp and window it is a moving shadow caster instead)
    pivot.rotation.y = -1.92; pivot.updateMatrix(); scene.updateMatrixWorld(true);
    const doorItems = doorMeshes().map(meshItem);
    const lightAt = (l, i) => {
      const c = [l.color.r * i, l.color.g * i, l.color.b * i];
      if (l.isRectAreaLight) {
        const p = new V3().setFromMatrixPosition(l.matrixWorld), qq = new T.Quaternion(); l.getWorldQuaternion(qq);
        return { type: 'rect', p: p.toArray(), n: new V3(0, 0, -1).applyQuaternion(qq).toArray(), hw: new V3(l.width / 2, 0, 0).applyQuaternion(qq).toArray(), hh: new V3(0, l.height / 2, 0).applyQuaternion(qq).toArray(), area: l.width * l.height, c };
      }
      const cp = c, p = new V3().setFromMatrixPosition(l.matrixWorld); // screen units, see bake.js (three's PI in the colour cancels against its 1/PI Lambert)
      if (l.isSpotLight) { l.target.updateMatrixWorld(true); const d = new V3().setFromMatrixPosition(l.target.matrixWorld).sub(p).normalize(); return { type: 'spot', p: p.toArray(), d: d.toArray(), cone: Math.cos(l.angle), pen: Math.cos(l.angle * (1 - l.penumbra)), dist: l.distance, decay: l.decay, c: cp, r: 0 }; }
      return { type: 'point', p: p.toArray(), dist: l.distance, decay: l.decay, c: cp, r: 0 };
    };
    const fridgeLights = [[area, FRIDGE_I.area], [inSpot, FRIDGE_I.spot], [inFill, FRIDGE_I.fill], [doorFill, FRIDGE_I.door], [spill, FRIDGE_I.spill]].filter(([l]) => l).map(([l, i]) => lightAt(l, i));
    pivot.rotation.y = 0; pivot.updateMatrix(); scene.updateMatrixWorld(true);
    const keyL = Object.assign(lightAt(key, 1), { r: 0.085 });
    const goboItem = gobo && gobo.isMesh ? meshItem(gobo) : null;
    // the window light's shadow map covers only a box around the window; beyond it three.js lights everything (the
    // moonlit band high on the back wall comes from there), so the bake treats points outside it the same way
    moon.updateMatrixWorld(true); moon.target.updateMatrixWorld(true); moon.shadow.updateMatrices(moon);
    const mc = moon.shadow.camera, moonBox = { m: mc.matrixWorldInverse.elements.slice(), l: mc.left, r: mc.right, b: mc.bottom, t: mc.top, f: mc.far };
    const tracer = window.FrugioBakeTracer({ T, log, nextFrame, PROBE, room: ROOM, items, door: doorItems, doorShut: doorShutItems, fridgeInside: { min: [-0.37, 0.09, -0.35], max: [0.37, 1.81, 0.37] }, gobo: goboItem,
      lights: { key: keyL, moonDir: moonDir.toArray(), moonR: Math.tan(0.03), moonBox, fridge: fridgeLights },
      rays: { k: q('k', 128), m: q('m', 64), f: q('f', 32), ao: q('ao', 256), aoRange: q('aor', 0.5), gi: q('gi', 512), gif: q('gif', 256), gi2: q('gi2', 128), probe: q('pr', 2048), density: q('dens', 150), lmMin: q('lm', 5e-4) } });
    const L = await tracer.run();
    daylight.baking = false;
    // the pack, applied exactly as a visitor's page applies it
    applyPack(L);
    // reflections of the finished room: day and night for chrome and phone, and for the worktop on low
    log('Reflections');
    const hide = dynamicRoots().filter((o) => o !== pivot);
    hide.forEach((o) => { o.userData.bv = o.visible; o.visible = false; });
    // the raw cube capture is stored (6 faces, RGBE) and prefiltered on the visitor's page: three.js' prefiltered
    // format has changed between versions, the cube faces stay the same
    const capture = (pos) => {
      const rt3 = new T.WebGLCubeRenderTarget(256, { type: T.FloatType });
      const cc3 = new T.CubeCamera(0.05, 30, rt3); cc3.position.copy(pos); scene.add(cc3);
      const hidden = chromeMeshes.concat(fx, [phone]); hidden.forEach((o) => { o.userData.cv = o.visible; o.visible = false; });
      markAllShadows(); scene.updateMatrixWorld(); KARIS.value = 0; cc3.update(R, scene); KARIS.value = 1;
      hidden.forEach((o) => { o.visible = o.userData.cv; }); scene.remove(cc3);
      const n = 256, f = new Float32Array(n * n * 4 * 6);
      for (let i = 0; i < 6; i++) R.readRenderTargetPixels(rt3, 0, 0, n, n, f.subarray(i * n * n * 4, (i + 1) * n * n * 4), i);
      rt3.dispose(); return { w: n, h: n * 6, type: 'rgbe', cube: true, data: window.FrugioBakeTracer.rgbe(f) };
    };
    const envPos = BOX.bpCap.value.clone(), reflPos = new V3(1.6, 1.35, 0.6);
    for (const [k, dk] of [['night', 0], ['day', 1]]) {
      applyDaylight(dk); packFrame(); renderDyn(); updateProbes();
      L.entries['ENV:' + k] = capture(envPos);
      L.entries['REFL:' + k] = capture(reflPos);
    }
    applyDaylight(0); packFrame(); renderDyn();
    hide.forEach((o) => { o.visible = o.userData.bv; });
    envTex.night = decodeEnv(L.entries['ENV:night']); envTex.day = decodeEnv(L.entries['ENV:day']); envTex.cur = null; setEnv(envTex.night);
    refl.setBaked(decodeEnv(L.entries['REFL:night']), decodeEnv(L.entries['REFL:day']));
    // hand over: light pack and texture cache
    L.meta.seconds = Math.round((performance.now() - t0) / 1000);
    window.__bakeOut = { hash: SCENE_HASH, light: L, tex: texLog };
    log(`done in ${L.meta.seconds} s`);
  }

  // ------------------------------------------------------------------ state & loop
  const C = { pos: cam.position.clone(), tgt: new V3(0.2, 1, 0), door: 0, phone: 0, cam: 0, rise: 0, store: 0, fly: 0, cook: 0, fov: 34, px: 0, py: 0, ap: 0, focus: 3 };
  const goal = { pos: new V3(), tgt: new V3() };
  const ray = new T.Raycaster(), ndc = new T.Vector2(-9, -9);
  let hoverId = null;
  addEventListener('pointermove', (e) => { ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); });
  canvas.addEventListener('click', () => { if (S.ch === TIME_CH && hoverId) S.open = S.open === hoverId ? null : hoverId; });

  const isPortrait = () => innerWidth < 820 || innerWidth / innerHeight < 0.9;
  const gF = new V3(), gDir = new V3(), gRight = new V3(), qrClose = new V3(), qrCloseT = new V3(), qrCloseOff = new V3(0.02, -0.12, 0.46), qrCloseTOff = new V3(-0.08, -0.14, 0); // the starting corner sits right of the chapter text
  // Framing (landscape): the camera keeps the horizontal field of a 34° lens at 16:9 on any screen, so a 16:10
  // projector gains height instead of losing the sides. Shots place their point of interest on screen (v.ax: share
  // of the width, on the golden lines 0.618 or the golden spiral's eye 0.724); v.slide moves the camera sideways
  // instead of turning it, where turning would look past the end of the room.
  const T17 = Math.tan((17 * Math.PI) / 180);
  function computeGoal(v) {
    const portrait = isPortrait(), asp = innerWidth / innerHeight, vT = !portrait && asp < 16 / 9 ? (T17 * 16) / 9 / asp : T17, lfov = (2 * Math.atan(vT) * 180) / Math.PI;
    const d = v.d * (portrait ? 1.55 : 1);
    const f = gF.set(v.f[0], v.f[1], v.f[2]);
    const dir = gDir.set(Math.sin(v.yaw) * Math.cos(v.pitch), Math.sin(v.pitch), Math.cos(v.yaw) * Math.cos(v.pitch));
    const right = gRight.set(Math.cos(v.yaw), 0, -Math.sin(v.yaw));
    goal.pos.copy(f).addScaledVector(dir, d);
    goal.tgt.copy(f);
    if (v.qr) {
      // the bean code reads from exactly one point; only where the camera looks (not where it stands) may vary
      const dq = QR_EYE.distanceTo(QR_C);
      goal.pos.copy(QR_EYE); goal.tgt.copy(QR_C);
      // portrait: a wider lens and the panel in the upper half, above the text
      if (portrait) goal.tgt.y -= 0.29 * dq; else goal.tgt.addScaledVector(qrR, -v.shift * dq);
      // the flip starts in close-up at the corner where the wave begins (single tiles turning, clearly), then the
      // camera pulls back to the whole code as the wave spreads
      const pull = clamp(((C.qr || 0) - 0.12) / 0.7, 0, 1), e = pull * pull * (3 - 2 * pull);
      if (e < 1) {
        qrClose.copy(QR_TL).add(qrCloseOff); qrCloseT.copy(QR_TL).add(qrCloseTOff);
        goal.pos.lerpVectors(qrClose, goal.pos, e); goal.tgt.lerpVectors(qrCloseT, goal.tgt, e);
        return { portrait, focus: goal.pos.distanceTo(goal.tgt), fov: portrait ? 64 : lfov };
      }
      return { portrait, focus: dq, fov: portrait ? 64 : lfov };
    }
    // portrait: the subject sits in the upper part; on phones the content starts below the top half (index.html)
    if (portrait) { goal.tgt.y -= (innerWidth <= 820 ? 0.2 : 0.26) * d; return { portrait, focus: d }; }
    if (v.ax != null) {
      const k = -(2 * v.ax - 1) * vT * asp * d;
      goal.tgt.addScaledVector(right, k); if (v.slide) goal.pos.addScaledVector(right, k);
    } else goal.tgt.addScaledVector(right, -v.shift * d);
    return { portrait, focus: d, fov: lfov };
  }
  function resize() {
    const w = innerWidth, h = innerHeight;
    R.setPixelRatio(PR); R.setSize(w, h, false);
    composer.setPixelRatio(PR); composer.setSize(w, h); sceneRT.setSize(Math.round(w * PR), Math.round(h * PR));
    refl.setSize(w * PR, h * PR);
    grade.uniforms.uRes.value.set(w * PR, h * PR);
    cam.aspect = w / h; cam.updateProjectionMatrix();
    if (bokeh.uniforms.aspect) bokeh.uniforms.aspect.value = w / h;
  }
  addEventListener('resize', resize); resize();

  const tmp = new V3(), tmp2 = new V3();
  const orbit = new V3(0.42, 1.12, 0.92);
  const ROT = new T.Color('#4a3d2a');
  let last = performance.now(), elapsed = 0, ftAcc = 0, ftN = 0;
  // ---- rest refinement. After ~1 s without input and with nothing moving, the idle motion (camera breathing,
  // floating phone, dust, steam, drifting beans) eases to a stop, and the still frame is refined: each new frame is
  // rendered with the camera shifted by a fraction of a pixel (Halton 2,3) and averaged with the previous ones.
  // That is supersampling: edges and fine detail get cleaner, not softer, because nothing moves between the
  // samples. Any input or movement shows a normal frame again at once. Once converged, nothing is rendered at all.
  const rest = { input: performance.now(), stable: performance.now(), ts: 1, sv: new Float64Array(24), i: 0, moved: false };
  ['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchstart', 'resize'].forEach((ev) => addEventListener(ev, () => { rest.input = performance.now(); }, { passive: true }));
  const restPut = (x) => { x = +x || 0; if (Math.abs(x - rest.sv[rest.i]) > 1e-4) rest.moved = true; rest.sv[rest.i++] = x; };
  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  const acc = { n: 0, max: 48, a: null, b: null };
  {
    const o = { type: T.HalfFloatType, depthBuffer: false };
    acc.a = new T.WebGLRenderTarget(2, 2, o); acc.b = new T.WebGLRenderTarget(2, 2, o);
  }
  const accVS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const accMat = new T.ShaderMaterial({ uniforms: { tNew: { value: null }, tPrev: { value: null }, w: { value: 1 } }, depthTest: false, depthWrite: false,
    // a NaN or Inf (some GPUs give one now and then at edges) must not enter the average: mixed in, it would stay
    // there for the whole still image, and mix() with weight 1 still multiplies the old buffer by 0, so it would come
    // back with the next one too (coloured dots along edges). Such a sample is skipped; a bad old value is dropped
    vertexShader: accVS, fragmentShader: `uniform sampler2D tNew, tPrev; uniform float w; varying vec2 vUv;
      bool bad(vec4 v){ return !(all(lessThan(abs(v), vec4(6e4)))); } // true for NaN and Inf
      void main(){ vec4 n = texture2D(tNew, vUv), p = texture2D(tPrev, vUv); bool bn = bad(n), bp = bad(p) || w >= 1.0;
        gl_FragColor = bp ? (bn ? vec4(0.0, 0.0, 0.0, 1.0) : n) : (bn ? p : mix(p, n, w)); }` });
  const copyMat = new T.ShaderMaterial({ uniforms: { t: { value: null } }, depthTest: false, depthWrite: false,
    vertexShader: accVS, fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = texture2D(t, vUv); }' });
  const accScene = new T.Scene(), accCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), accQuad = new T.Mesh(new T.PlaneGeometry(2, 2), accMat);
  accQuad.frustumCulled = false; accScene.add(accQuad);
  function accumulate() {
    const bw = R.domElement.width, bh = R.domElement.height, n = acc.n;
    if (acc.a.width !== bw || acc.a.height !== bh) { acc.a.setSize(bw, bh); acc.b.setSize(bw, bh); R.initRenderTarget(acc.a); R.initRenderTarget(acc.b); } // both now: they swap, and the second was first drawn into at the next rest
    cam.setViewOffset(bw, bh, halton(n + 1, 2) - 0.5, halton(n + 1, 3) - 0.5, bw, bh); // sub-pixel shift (n = 0: none)
    refl.seed(n * 0.618034); // the reflection's blur pattern too, so its grain averages out
    // without TAA: this average of shifted frames is the supersampling itself. TAA in between kept its history in
    // place against the shift (as it should while moving), so the still image only averaged TAA's own result
    const taaOn = taa.enabled; taa.enabled = false;
    composer.renderToScreen = false; composer.render(0);
    taa.enabled = taaOn;
    cam.clearViewOffset();
    accMat.uniforms.tNew.value = composer.readBuffer.texture; accMat.uniforms.tPrev.value = acc.a.texture; accMat.uniforms.w.value = 1 / (n + 1);
    accQuad.material = accMat; R.setRenderTarget(acc.b); R.render(accScene, accCam);
    const t = acc.a; acc.a = acc.b; acc.b = t;
    copyMat.uniforms.t.value = acc.a.texture; accQuad.material = copyMat; R.setRenderTarget(null); R.render(accScene, accCam);
    acc.n++;
  }
  let frameNo = 0;
  const tagRects = [];
  function frame(now) {
    const cpuStart = performance.now();
    if (SNAP || prof.on) { prof.info = { calls: R.info.render.calls, tris: R.info.render.triangles, programs: R.info.programs.length, geometries: R.info.memory.geometries, textures: R.info.memory.textures }; if (SNAP) window.__info = prof.info; R.info.reset(); }
    if (prof.on) { profPoll(); const fr = (now - last) / 1000; if (fr > 0) prof.fps = prof.fps ? prof.fps * 0.92 + (1 / fr) * 0.08 : 1 / fr; }
    if (SNAP) window.__frames = (window.__frames || 0) + 1, window.__dbg = { cam: cam.position.toArray().map((x) => +x.toFixed(2)), goal: goal.pos.toArray().map((x) => +x.toFixed(2)), tgt: goal.tgt.toArray(), ch: S.ch, step: S.step };
    const raw = (now - last) / 1000;
    const dt = Math.min(SNAP ? 3 : 0.05, raw); last = now;
    // rest: idle motion eases out (ts -> 0) once nothing has moved for a while, and back in at once on input
    const restWant = (!SNAP || /[?&]rest=1/.test(location.search)) && !prof.on && !document.hidden && now - rest.input > 1200 && now - rest.stable > 500;
    rest.ts = damp(rest.ts, restWant ? 0 : 1, restWant ? 3 : 12, dt); if (restWant && rest.ts < 0.02) rest.ts = 0; if (!restWant && rest.ts > 0.98) rest.ts = 1;
    const adt = dt * rest.ts; elapsed += adt;
    const accumulating = restWant && rest.ts === 0, converged = accumulating && acc.n >= acc.max;
    if (SNAP) window.__acc = acc.n;
    if (!accumulating) acc.n = 0;
    // adaptive resolution: keep the frame rate smooth on weaker GPUs
    // A window counts as slow when most of its frames are (a mean let a single hitch, say a long garbage collection,
    // tip it over). The step down waits for the camera to rest, so its own cost (new buffers) never lands in a move,
    // and it only lowers what needs no new shaders (see applyTier): recompiling every material mid-talk was itself
    // the worst hitch.
    if (!SNAP && Q.auto && !document.hidden) { ftAcc += raw > 0.028 ? 1 : 0; ftN++; if (ftN >= 90) { const slow = ftAcc > ftN * 0.5; ftAcc = 0; ftN = 0; C.slowWin = slow ? (C.slowWin || 0) + 1 : 0; if (C.slowWin >= 2) { C.slowWin = 0; C.qDown = true; } } }
    if (C.qDown && restWant) { C.qDown = false; ftAcc = 0; ftN = 0; if (Q.name !== 'low') applyTier(Q.name === 'high' ? 'medium' : 'low', 'auto', true); else if (PR > 0.75) { PR = Math.max(0.75, PR - 0.25); prReduced = true; resize(); } }
    const v = view();
    const g = computeGoal(v);
    if (SNAP && window.__camOverride) { goal.pos.fromArray(window.__camOverride[0]); goal.tgt.fromArray(window.__camOverride[1]); }
    const k = SNAP ? 50 : reduce ? 6 : 2.1;
    C.pos.x = damp(C.pos.x, goal.pos.x, k, dt); C.pos.y = damp(C.pos.y, goal.pos.y, k, dt); C.pos.z = damp(C.pos.z, goal.pos.z, k, dt);
    C.tgt.x = damp(C.tgt.x, goal.tgt.x, k, dt); C.tgt.y = damp(C.tgt.y, goal.tgt.y, k, dt); C.tgt.z = damp(C.tgt.z, goal.tgt.z, k, dt);
    C.px = damp(C.px, S.pointer.x, 2, dt); C.py = damp(C.py, S.pointer.y, 2, dt);
    C.fov = damp(C.fov, g.fov || (g.portrait ? 44 : 34), 3, dt);
    // the intro: the first step is the head of the receipt on the fridge door filling the view, in the same place and
    // size as the colour slide drawn over it in the page, which fades out as the camera starts to move. Leaving it,
    // the camera backs straight away from the door, then swings round to the kitchen; going back runs the same way
    // introR runs past 1 by a short hold: leaving the slide, the camera waits while the page turns the slide into the
    // printed receipt (index.html), then moves; coming back, it arrives and holds while the slide returns
    C.introR = S.ch !== START_CH ? 0 : SNAP ? (v.intro ? 1 + INTRO_HOLD : 0) : clamp((C.introR ?? (v.intro ? 1 + INTRO_HOLD : 0)) + (v.intro ? dt : -dt) / INTRO_S, 0, 1 + INTRO_HOLD);
    C.intro = Math.min(1, C.introR);
    if (SNAP && window.__intro !== undefined) C.intro = window.__intro; // test hook: a moment of the pull-back
    slip.glow(sstep(0.5, 1, C.intro));
    if (C.intro > 0) {
      const sp = slip.pose(), e = 1 - C.intro, ep = e * e * e * (e * (e * 6 - 15) + 10);
      // the distance at which the slide's width on the paper spans the page slide's width in pixels (app.js decides
      // that box: letterboxed 16:9, or 16:10 on such screens, the 16:9 content always the full width)
      const fovNow = Math.abs(cam.fov - C.fov) > 0.01 ? C.fov : cam.fov, th = Math.tan((fovNow * Math.PI) / 360), a = innerWidth / innerHeight; // the fov this frame renders with (set below)
      const sw = (ctx.pptWidth && ctx.pptWidth()) || Math.min(innerWidth, (innerHeight * 16) / 9);
      const dFit = (slip.SW * innerWidth) / (2 * th * a * sw);
      iEye.copy(sp.c).addScaledVector(sp.n, dFit); iMid.copy(sp.c).addScaledVector(sp.n, dFit + 1.6); iMid.y += 0.1;
      C.pos.copy(iEye).multiplyScalar((1 - ep) * (1 - ep)).addScaledVector(iMid, 2 * ep * (1 - ep)).addScaledVector(goal.pos, ep * ep);
      C.tgt.lerpVectors(sp.c, goal.tgt, sstep(0.15, 1, ep));
      // the receipt hangs a little askew: the camera starts rolled with it, so the print is square on the screen, and
      // straightens up as it backs away
      cam.up.set(0, 1, 0).lerp(sp.u, 1 - ep).normalize();
    } else cam.up.set(0, 1, 0);
    C.sat = SNAP ? (v.sat ?? 1) : damp(C.sat ?? 1, v.sat ?? 1, 1.2, dt); grade.uniforms.uSat.value = C.sat;

    // camera travelling between steps: render with the tier's smaller motion budget (hysteresis: drop at 5 cm from
    // the goal, return under 1 cm, so the switch happens once per move and the slow end already runs at full size)
    if (!SNAP && !prReduced && TIERS[Q.name].motionPx) {
      const travel = Math.max(C.pos.distanceTo(goal.pos), C.tgt.distanceTo(goal.tgt));
      const want = motionLow ? travel > 0.01 : travel > 0.05;
      if (want !== motionLow) { motionLow = want; const p2 = tierPR(); if (Math.abs(p2 - PR) > 0.01) { PR = p2; resize(); } }
    }
    if (Math.abs(cam.fov - C.fov) > 0.01) { cam.fov = C.fov; cam.updateProjectionMatrix(); }
    // the bean code only reads from one exact point: no breathing or pointer parallax while it is shown
    // the flip runs evenly over about 3.5 s (not slowing down at the end)
    C.qr = SNAP ? (v.qr || 0) : (C.qr || 0) + clamp((v.qr || 0) - (C.qr || 0), -dt / 1.6, dt / 3.5);
    if (SNAP && window.__qrK !== undefined) C.qr = window.__qrK; // test hook: freeze the flip at a point
    const still = (1 - clamp(C.qr * 1.5, 0, 1)) * (1 - (C.intro || 0));
    const breathe = reduce ? 0 : Math.sin(elapsed * 0.25) * 0.03 * still;
    cam.position.copy(C.pos);
    cam.position.x += C.px * 0.07 * still + breathe; cam.position.y += -C.py * 0.04 * still + heapFx.shake; // the bags' thud
    bloom.enabled = C.qr < 0.3 && dbg.bloom;
    // glow belongs to the night (by day the room is crisp), and the scan close-up sits right in the lamp's pool on the
    // white marble: less bloom and exposure there, or it greys out. Less exposure for the code too: the glow of the lit
    // towel would grey out the beans
    bloom.strength = 0.5 * (1 - 0.8 * daylight.k) * (1 - 0.8 * C.cam) * (1 - 0.45 * ease(clamp(C.door, 0, 1))); // the lit liner would bloom into a haze
    grade.uniforms.uExp.value = (1 - 0.22 * C.qr) * (1 - 0.15 * daylight.k) - 0.3 * C.cam;
    // haze shows in a dark room, hardly by day; none over the code, and none over receipt and phone in the scan close-up
    lampCone.material.uniforms.opacity.value = 0.07 * (1 - C.qr) * daylight.lamp * (1 - 0.85 * C.cam);
    winBeam.material.uniforms.opacity.value = 0.04 * (1 - C.qr) * (1 - 0.6 * daylight.k);
    aogi.enabled = aoTier && (!packOn || TIERS[Q.name].aoPack) && C.qr < 0.3 && dbg.ao; // a clean image for the scanner: no contact shadows between the beans
    // and a clean image for the scanner: no grain, colour fringes or heavy vignette
    // on the opening slide the lens is clean too (colour fringes and vignette would set the print apart from the
    // page's flat slide during the hand-over); they come in as the camera backs away
    const lens = 1 - (C.intro || 0);
    grade.uniforms.uGrain.value = 0.035 * (1 - 0.9 * C.qr); grade.uniforms.uCA.value = 0.0022 * (1 - C.qr) * lens; grade.uniforms.uVig.value = 0.55 * (1 - 0.7 * C.qr) * lens;
    cam.lookAt(C.tgt);
    // the page's slide follows the print: its corners on the screen this frame (the same camera the frame renders
    // with), so the two line up at every moment of the hand-over, however the frames fall
    if (ctx.onIntro) {
      if (C.introR > 0) {
        cam.updateMatrixWorld();
        const q = introQuad; slip.corners().forEach((w, i) => { tmp.copy(w).project(cam); q[i * 2] = (tmp.x * 0.5 + 0.5) * innerWidth; q[i * 2 + 1] = (0.5 - tmp.y * 0.5) * innerHeight; });
        ctx.onIntro(q); introSent = true;
      } else if (introSent) { introSent = false; ctx.onIntro(null); }
    }
    // depth of field follows the subject
    C.ap = damp(C.ap, C.noDof ? 0 : (v.dof || 0), 2, dt);
    C.focus = damp(C.focus, g.focus, 3, dt);
    bokeh.enabled = C.ap > 0.02 && !C.noDof && dbg.dof; // depth comes from the occlusion pass
    bokeh.uniforms.aperture.value = C.ap * 0.0045;
    bokeh.uniforms.focus.value = C.focus;
    grade.uniforms.uTime.value = elapsed;

    // door & lights
    C.door = damp(C.door, v.door, 2.4, dt);
    const dOpen = ease(clamp(C.door, 0, 1));
    pivot.rotation.y = -dOpen * 1.92; bakeU.door.value = dOpen; PK.fridge.value = dOpen * (1 - 0.5 * daylight.k);
    if (area) area.intensity = dOpen * FRIDGE_I.area;
    floorBounce.intensity = dOpen * floorBounce.userData.full;
    // the fridge's own area light only exists while the door is open (both light setups are compiled on load)
    if (area) { const on = dOpen > 0.001 && TIERS[Q.name].bounce && dbg.area; if (area.visible !== on) area.visible = on; }
    const fridgeDay = 1 - 0.5 * daylight.k; // next to daylight the fridge lamp looks weak
    inSpot.intensity = dOpen * FRIDGE_I.spot * fridgeDay; inFill.intensity = dOpen * FRIDGE_I.fill * fridgeDay; doorFill.intensity = dOpen * FRIDGE_I.door * fridgeDay; spill.intensity = dOpen * FRIDGE_I.spill * fridgeDay;
    liner.emissiveIntensity = dOpen * 0.012; backLiner.emissiveIntensity = liner.emissiveIntensity;
    const wantHide = v.door === 0 && dOpen < 0.002 && C.fly < 0.001;
    if (wantHide !== interiorHidden) setInterior(wantHide);
    lightBar.material.color.setScalar(0.3 + dOpen * 3.2);

    // time & products
    // about 3 s per day: slow enough to read each day as a cycle of night, morning, day and evening
    if (S.playing && S.ch === TIME_CH) { S.day = Math.min(10, S.day + dt * 0.3); if (S.day >= 10) { S.playing = false; playIcon(); } timeUI(); }
    const tDay = S.ch === TIME_CH ? S.day : 0;
    { const hr = ((S.day % 1) + 1) % 1 * 24, dk = S.ch === TIME_CH ? dayAt(hr) : 0; applyDaylight(SNAP ? dk : damp(daylight.k, dk, 10, dt)); if (aimWindow(daylight.k, hr)) daylight.moved = true;
      const now = new Date(), ch = S.ch === TIME_CH ? hr : now.getHours() + now.getMinutes() / 60; /* outside the time chapter the clock shows the viewer's own time */ clockHands.h.rotation.z = -((ch % 12) / 12) * Math.PI * 2; clockHands.m.rotation.z = -(ch % 1) * Math.PI * 2; if (envTex.night) setEnv(daylight.k > 0.5 ? envTex.day : envTex.night); refl.dayNight(daylight.k > 0.5); }
    C.fly = damp(C.fly, v.fly, 1.8, dt);
    // transformation, ~3 s on smooth curves: the two ingredients glide together and settle, dissolve from the top
    // with a hairline warm edge, and the plated dish builds up from the plate, rising gently into place
    const cookT = v.cook || 0;
    C.cook = cookT > C.cook ? Math.min(cookT, C.cook + dt / (reduce ? 0.8 : 3.0)) : Math.max(cookT, C.cook - dt / 1.6);
    if (SNAP) C.cook = window.__cook !== undefined ? window.__cook : cookT; // test hook: hold a frame of the transition
    const ck = C.cook, conv = ease(sstep(0.0, 0.42, ck)), grow = sstep(0.36, 0.9, ck);
    prodDis.value = sstep(0.22, 0.6, ck);
    dishDis.value = 1 - sstep(0.36, 0.9, ck); // overlaps the ingredients' dissolve: a cross-fade, never an empty frame
    prodY.value = orbit.y - 0.03; dishY.value = orbit.y - 0.08;
    PRODUCTS.forEach((p, i) => {
      const L = p.days - tDay, n = Math.floor(L + 1e-6);
      p.rotV = damp(p.rotV, clamp(-L / 4, 0, 1), 3, dt);
      for (const f of p.food) f.m.color.copy(f.base).lerp(ROT, p.rotV * (p.produce ? 0.88 : 0.6));
      if (p.produce) setMould(p, S.ch === TIME_CH ? p.rotV : 0);
      p.outT = damp(p.outT, p.out ? 1 : 0, 3, dt);
      const flying = p.id === 'poulet' || p.id === 'spinat';
      const fk = flying ? ease(clamp(C.fly, 0, 1)) : 0;
      p.g.position.copy(p.home);
      if (fk > 0.001) {
        // hover side by side like products on a display turntable; slow, constant turn and a gentle float
        const side = p.id === 'poulet' ? -1 : 1;
        p.spinA = (p.spinA || side) + dt * 0.32 * (1 - 0.6 * conv);
        tmp.set(orbit.x + side * lerp(0.135, 0.075, conv), orbit.y + Math.sin(elapsed * 0.9 + side) * 0.006 * (1 - conv) + lerp(side * 0.012, 0.01, conv), orbit.z + lerp(0, 0.02, conv));
        p.g.position.lerp(tmp, fk);
        p.g.rotation.set(0.38 * fk, p.spinA * fk, 0.06 * side * fk);
      } else p.g.rotation.set(0, 0, 0);
      p.g.scale.setScalar(Math.max(0.0001, (1 + 0.2 * fk) * (1 - p.outT)));
      if (p.produce && S.ch === TIME_CH) { const w = p.rotV; p.g.scale.x *= 1 - 0.06 * w; p.g.scale.z *= 1 - 0.06 * w; p.g.scale.y *= 1 - 0.22 * w; } // wilts and slumps
      if ((fk > 0.05) !== !!p.flyOff) { p.flyOff = fk > 0.05; p.g.traverse((o) => { if (o.isMesh && o.material.alphaMap === blobA) o.visible = !p.flyOff; }); }
      p.g.position.y += p.out === 'eaten' ? p.outT * 0.12 : p.out === 'discarded' ? -p.outT * 0.05 : 0;
      p.g.visible = p.outT < 0.99 && !(flying && prodDis.value > 0.995);
    });

    // dish: builds up while rising a centimetre and settling from 96 % to full size; lights fade in with it
    dish.visible = dishDis.value < 0.999;
    if (dish.visible) {
      const ge = 1 - (1 - grow) ** 3; // ease-out, no overshoot
      dish.scale.setScalar(1.3 * (0.96 + 0.04 * ge)); dish.position.set(orbit.x, orbit.y - 0.012 * (1 - ge), orbit.z); dish.rotation.set(0.72, 0.25, 0);
      dishSpin.rotation.y += adt * 0.12;
    }
    const light = sstep(0.35, 1, ck);
    dishKey.intensity = 1.7 * light; dishRim.intensity = 3.0 * light;
    dishKey.position.set(orbit.x - 0.28, orbit.y + 0.5, orbit.z + 0.42); dishKey.target.position.copy(orbit);
    dishRim.position.set(orbit.x + 0.15, orbit.y + 0.38, orbit.z - 0.4); dishRim.target.position.copy(orbit);
    steam.forEach((st, i) => { const t3 = (elapsed * 0.25 + st.ph) % 1; st.s.position.set(orbit.x + st.x + Math.sin(elapsed + i) * 0.01, orbit.y + 0.03 + t3 * 0.22, orbit.z + st.z); st.s.scale.setScalar(0.04 + t3 * 0.12); st.s.material.opacity = Math.sin(Math.PI * t3) * 0.14 * sstep(0.8, 1, ck); st.s.visible = st.s.material.opacity > 0.002; });

    // phone: floats beside the fridge in «Prototyp», photographs the receipt in «Foto»
    C.cam = damp(C.cam, v.cam || 0, 2.6, dt);
    C.phone = damp(C.phone, Math.max(v.phone, v.cam || 0), 2.6, dt);
    phone.visible = C.phone > 0.01;
    if (phone.visible) {
      const pk = ease(clamp(C.phone, 0, 1));
      const w0 = C.phone > 1e-3 ? clamp(C.cam / C.phone, 0, 1) : 0, ws = w0 * w0 * (3 - 2 * w0); // 1 = scan pose
      const calm = 1 - 0.8 * live.k; // a live app is easier to use on a phone that holds (almost) still
      phA.set(PH[0], PH[1] + (1 - pk) * -0.25 + Math.sin(elapsed * 0.9) * 0.008, PH[2]);
      phB.copy(SCAN_PH); phB.y += (1 - pk) * 0.1 + Math.sin(elapsed * 0.9) * 0.002; // comes down from above
      phone.position.lerpVectors(phA, phB, ws);
      phone.scale.setScalar(Math.max(0.001, pk * lerp(1, SCAN_S, ws)));
      phone.rotation.set(lerp(-0.04 - C.py * 0.12 * calm, SCAN_ROT[0] - C.py * 0.03, ws), lerp((Math.sin(elapsed * 0.4) * 0.12 + C.px * 0.28) * calm - 0.08, SCAN_ROT[1] + Math.sin(elapsed * 0.4) * 0.03, ws), lerp(Math.sin(elapsed * 0.5) * 0.015 * calm, SCAN_ROT[2], ws));
      // the viewfinder replaces the app screens while the phone is in the scan pose
      const vf = ws > 0.5;
      if (vf !== vfShown) { vfShown = vf; vfKey = ''; scrMats[0].emissiveMap = vf ? vfTex : screenTex[shownScreen]; scrMats[0].needsUpdate = true; scrMats[1].opacity = 0; fade = 1; }
      if (vf) { /* drawn in updatePurchase */ } else if (S.screen !== shownScreen && fade >= 1) { scrMats[1].emissiveMap = screenTex[S.screen]; scrMats[1].needsUpdate = true; fade = 0; }
      if (fade < 1) {
        fade = Math.min(1, fade + dt * 2.2); scrMats[1].opacity = ease(fade);
        if (fade >= 1) { const target = scrMats[1].emissiveMap; scrMats[0].emissiveMap = target; scrMats[0].needsUpdate = true; scrMats[1].opacity = 0; shownScreen = screenTex.indexOf(target); }
      }
    }

    let buyMoving = updatePurchase(v, dt, now);
    const buyVis = buyItems.reduce((m, it, i) => m | (it.g.visible ? 1 << i : 0), 0); // appearing or vanishing moves a shadow too
    if (buyVis !== C.buyVis) { buyMoving = true; C.buyVis = buyVis; }

    // atmosphere
    motes.forEach((m) => { m.material.uniforms.time.value = elapsed; m.material.uniforms.scale.value = innerHeight * PR * 0.5; });
    for (const m of mist) {
      m.life += adt; if (m.life > m.max) spawnMist(m);
      m.s.position.addScaledVector(m.v, adt); if (m.s.position.y < 0.03) { m.s.position.y = 0.03; m.v.y = 0; }
      const q = m.life / m.max;
      m.s.scale.setScalar(0.12 + q * 0.5);
      m.s.material.opacity = Math.sin(q * Math.PI) * 0.09 * dOpen; m.s.visible = m.s.material.opacity > 0.002;
    }
    { const l = daylight.lamp; bulb.material.color.setRGB(0.7 + 8.3 * l, 0.68 + 5.82 * l, 0.62 + 3.18 * l); } // switched off: plain frosted glass

    hoverId = null;
    if (S.ch === TIME_CH) {
      ray.setFromCamera(ndc, cam);
      const hit = ray.intersectObjects(pickables, false).find((h) => h.object.visible && h.object.parent.visible);
      if (hit) hoverId = hit.object.userData.pid;
    }
    const cur = hoverId ? 'pointer' : ''; if (canvas.style.cursor !== cur) canvas.style.cursor = cur;

    R.shadowMap.autoUpdate = false;
    const doorMoving = Math.abs(dOpen - (C.lastDoor === undefined ? -1 : C.lastDoor)) > 1e-4;
    const heapMoving = heapFx.update(dt); // the waste heap drops in, or dissolves into the plant
    const outMoving = PRODUCTS.some((p) => p.outT > 0.001 && p.outT < 0.999);
    C.lastDoor = dOpen;
    // under a fully opaque, blurred veil (HTML chapters) the 3D only needs a third of the frames
    C.veilV = damp(C.veilV || 0, v.veil, 2.5, dt);
    frameNo++;
    const skip = !SNAP && frameNo > 4 && C.veilV > 0.97 && frameNo % 3 !== 0;
    if (frameNo === 3 && !envCaptured) captureEnv();
    if (!skip && !converged) {
      scene.updateMatrixWorld();
      if (dbg.refl) refl.update(); // mirrored worktop view (reuses the current shadow maps)
      const slow = frameNo % 3 === 0; // slow movers (turning dish, floating phone) refresh at a third of the rate
      if (shadowDirty) { shadowLights.forEach((l) => { l.shadow.needsUpdate = true; }); shadowDirty = false; }
      if (doorMoving) { moon.shadow.needsUpdate = true; inSpot.shadow.needsUpdate = true; }
      // products on their way (out of the receipt, into the fridge or the cabinet, hovering for the recipe) cast the
      // lamp's, the moon's and the fridge light's shadows: each map follows them while they are inside it, and is drawn
      // once more after they stop or leave, so they never land without one. Dissolved ingredients no longer count.
      const movers = shMovers; movers.length = 0;
      if (C.fly > 0.001 && prodDis.value < 0.995) PRODUCTS.forEach((p) => { if (p.id === 'poulet' || p.id === 'spinat') movers.push(p.g); });
      if (outMoving) PRODUCTS.forEach((p) => { if (p.outT > 0.001 && p.outT < 0.999) movers.push(p.g); });
      if (buyMoving) buyItems.forEach((it) => movers.push(it.g));
      for (const l of [key, moon, inSpot]) shadowFollow(l, heapMoving || (movers.length > 0 && inShadow(l, movers)), 'prodWas');
      if (dish.visible) shadowFollow(dishKey, movers.length > 0 && inShadow(dishKey, movers), 'prodWas'); // the ingredients gliding into the dish's light
      // the dish and the phone only count while they really move (turn, rise, float) or appear and go: once the
      // idle motion has eased out for the still-image refinement, their maps are not redrawn for nothing
      const dishMov = (dish.visible && movedM(dishSpin)) || dish.visible !== C.dishVis, phoneMov = (phone.visible && movedM(phone)) || phone.visible !== C.phoneVis;
      C.dishVis = dish.visible; C.phoneVis = phone.visible; C.dishAcc = C.dishAcc || dishMov; C.phoneAcc = C.phoneAcc || phoneMov;
      // the phone over the worktop sits right under the lamp: its shadow follows it every frame (also while it comes
      // down), and once more when it appears or goes, so the shadow never lags behind or pops in later
      const phoneNear = phone.visible && C.cam > 0.01, phoneFlip = phone.visible !== C.phoneWas; C.phoneWas = phone.visible;
      if ((phoneNear && phoneMov) || phoneFlip) { key.shadow.needsUpdate = true; moon.shadow.needsUpdate = true; }
      if (daylight.moved) { moon.shadow.needsUpdate = true; daylight.moved = false; } // the sun turned
      if (slow) { // (moves since the last slow frame)
        const d = C.dishAcc ? [dish] : null; shadowFollow(key, !!d && inShadow(key, d), 'dishWas'); shadowFollow(moon, !!d && inShadow(moon, d), 'dishWas');
        if (C.phoneAcc) moon.shadow.needsUpdate = true;
        C.dishAcc = false; C.phoneAcc = false;
      }
      if (dishMov) dishKey.shadow.needsUpdate = true;
      if (mascot.root.visible) { key.shadow.needsUpdate = true; if (slow) moon.shadow.needsUpdate = true; } // the dancing mascot under the lamp
      R.shadowMap.needsUpdate = shadowLights.some((l) => l.shadow.needsUpdate);
      { // moving things' shadows on the baked surfaces: each light's map only when its own shadow map is redrawn
        const pf = packFrame(), all = pf === 2 || frameNo < 3;
        if (pf) { const dk = all || key.shadow.needsUpdate, dm = all || doorMoving || moon.shadow.needsUpdate; if (dk || dm) renderDyn(dk, dm); } }
      if (accumulating) accumulate(); else { const jit = taa.jitter(halton); composer.renderToScreen = true; composer.render(dt); if (jit) cam.clearViewOffset(); }
    }
    updateTags(v, tDay);
    updateLive(dt);
    updateTiles(C.qr || 0);
    if (mascot.root.visible) { if (!reduce) danceT += dt; } else danceT = 0; // real time, not the idle clock: it keeps dancing while the camera rests; back on the slide it dances again
    mascot.update(C.qr || 0, SNAP ? (window.__danceT ?? 2.05) : danceT); // test hook: pose at a given time
    disco.update(dt, mascot.root.visible, danceT);
    // while the disco lights are on the rest of the room dims to under half its brightness, so the eye stays on the dancer
    if (disco.k > 0.001) {
      const mp = mascot.root.getWorldPosition(spotP).add(spotUp), side = spotQ.copy(mp).addScaledVector(spotR.setFromMatrixColumn(cam.matrixWorld, 0), 0.1);
      cam.updateMatrixWorld(); mp.project(cam); side.project(cam);
      grade.uniforms.uSpot.value.set(mp.x * 0.5 + 0.5, mp.y * 0.5 + 0.5, Math.max(0.03, Math.abs(side.x - mp.x) * 0.5 * cam.aspect), 0.6 * disco.k);
    } else grade.uniforms.uSpot.value.w = 0;
    // what counts as movement for the rest refinement (idle motion itself does not)
    rest.i = 0; rest.moved = false;
    [C.pos.x, C.pos.y, C.pos.z, C.tgt.x, C.tgt.y, C.tgt.z, C.door, C.fly, C.cook, C.phone, C.cam, C.rise, C.store, S.scan && S.scan.on ? now : 0, S.scan ? S.scan.rev : 0, S.buyKeep ? S.buyKeep.size : 0, C.qr, C.ap, C.focus, C.fov, C.veilV, mascot.root.visible && !reduce ? danceT : 0, S.day, S.ch, S.step, S.screen, live.k, C.px, C.py, tambour.open, disco.k, C.intro, C.sat, C.heap || 0, C.morph || 0].forEach(restPut);
    if (rest.moved) rest.stable = now;
    if (prof.on) { prof.cpu = prof.cpu * 0.9 + (performance.now() - cpuStart) * 0.1; profDraw(); }
    requestAnimationFrame(frame);
  }

  let tagsShown = true;
  function updateTags(v, tDay) {
    tagRects.length = 0;
    if ((!v.tags || v.tags === 'none') && C.fly <= 0.5) {
      // no labels in this view: skip the layout reads (getBoundingClientRect) and style writes every frame
      if (tagsShown) { tagsShown = false; [...PRODUCTS, ...buyItems, heapFx.tag].forEach((p) => { if (!p.tag) return; p.tag.classList.remove('show', 'open'); p.tag.style.pointerEvents = 'none'; p.tag._pe = 'none'; }); }
      return;
    }
    tagsShown = true;
    const W2 = innerWidth, H2 = innerHeight;
    const cp = isPortrait() && $('.copy', ctx.CH[S.ch].el);
    const lim = cp ? Math.min(H2 * 0.56, cp.getBoundingClientRect().top) : H2;
    const list = v.tags === 'buy' ? PRODUCTS.map((p) => ({ p, show: false, y: -1 })) : PRODUCTS.map((p) => {
      const n = Math.floor(p.days - tDay + 1e-6);
      let show = false, txt = rel(n), col = freshColor(n);
      if (v.tags === 'forgot') show = p.id === 'alt';
      else if (v.tags === 'urgent') show = n <= 3;
      else if (v.tags === 'time') show = !p.out && (n <= 1 || hoverId === p.id || S.open === p.id);
      else if (v.tags === 'rule') { show = S.ruleCat === 'crit' ? isCritical(p.cat) : p.cat === S.ruleCat; txt = isCritical(p.cat) ? 'heikel' : 'nicht heikel'; col = isCritical(p.cat) ? '#eaa53f' : '#5fae7d'; }
      if (C.fly > 0.5 && (p.id === 'poulet' || p.id === 'spinat')) show = v.fly === 1 && C.cook < 0.25;
      if (!p.g.visible) show = false;
      tmp2.copy(p.anchor); p.g.localToWorld(tmp2); tmp2.project(cam);
      const x = (tmp2.x * 0.5 + 0.5) * W2, y = (-tmp2.y * 0.5 + 0.5) * H2;
      if (tmp2.z > 1 || x < 0 || x > W2 || y < 0 || y > H2 || y > lim - 8) show = false;
      return { p, show, txt, col, x, y };
    });
    if (v.tags === 'buy') purchaseTags(v, list, W2, H2, lim); else buyItems.forEach((it) => list.push({ p: it, show: false, y: -1 }));
    // one person's year, on the waste heap
    { const ht = heapFx.tag; let show = v.tags === 'heap' && heapFx.root.visible && (C.heap || 0) > 0.8 && (C.morph || 0) < 0.05;
      tmp2.copy(ht.anchor).project(cam); const x = (tmp2.x * 0.5 + 0.5) * W2, y = (-tmp2.y * 0.5 + 0.5) * H2;
      if (tmp2.z > 1 || x < 0 || x > W2 || y < 0 || y > H2 || y > lim - 8) show = false;
      list.push({ p: ht, show, txt: 'pro Person und Jahr', col: '#eaa53f', x, y }); }
    list.sort((a, b) => b.y - a.y);
    for (const it of list) {
      const el = it.p.tag;
      if (!el) continue;
      el.classList.toggle('show', it.show);
      el.classList.toggle('open', S.open === it.p.id && S.ch === TIME_CH);
      const pe = it.show ? 'auto' : 'none'; if (el._pe !== pe) { el._pe = pe; el.style.pointerEvents = pe; } // style writes only on change
      if (!it.show) continue;
      if (el._c !== it.col) { el._c = it.col; el.style.setProperty('--c', it.col); }
      const nEl = el._nEl || (el._nEl = el.querySelector('.n')), eEl = el._eEl || (el._eEl = el.querySelector('em'));
      if (nEl.textContent !== it.p.name) { nEl.textContent = it.p.name; el._w = 0; }
      if (eEl.textContent !== it.txt) { eEl.textContent = it.txt; el._w = 0; }
      const w = el._w || (el._w = el.offsetWidth || 150), h = 32;
      let lift = 0;
      for (let tries = 0; tries < 6; tries++) { if (!tagRects.some((r) => Math.abs(r.x - it.x) < (r.w + w) / 2 + 6 && Math.abs(r.y - (it.y - lift)) < h)) break; lift += h + 2; }
      tagRects.push({ x: it.x, y: it.y - lift, w });
      // a tag that has to make room rises to its new height over a few frames instead of jumping there and back
      el._lift = el._lift === undefined || !el.classList.contains('show') ? lift : el._lift + (lift - el._lift) * 0.25;
      if (Math.abs(el._lift - lift) < 0.3) el._lift = lift;
      const sh = (16 + el._lift).toFixed(1) + 'px', stem = el._stem || (el._stem = el.querySelector('.stem')); if (stem.style.height !== sh) stem.style.height = sh;
      // while it moves the tag follows at fractions of a pixel (whole pixels made it step and flicker in slow camera
      // moves); once it stands still it settles on whole pixels, where the text is sharpest
      const still = el._x !== undefined && Math.abs(it.x - el._x) < 0.01 && Math.abs(it.y - el._y) < 0.01; el._x = it.x; el._y = it.y;
      const tx = still ? Math.round(it.x) : it.x.toFixed(2), ty = still ? Math.round(it.y) : it.y.toFixed(2);
      const tr = `translate(${tx}px, ${ty}px) translate(-50%, -100%)`; if (el._tr !== tr) { el._tr = tr; el.style.transform = tr; }
    }
  }
  // ---- quality levels: chosen per device on the loading screen (timed frames), stepped down at runtime if needed,
  // or forced with ?q=high|medium|low. The image gets simpler, never broken.
  const TIERS = {
    // smaa: on top of MSAA only where MSAA is weak (2x) or off; aoPack: screen-space occlusion also when the light
    // comes from img/bake/ (which holds occlusion and indirect light of everything static); motionPx: smaller pixel
    // budget while the camera travels between steps (at 5K-class sizes the full budget halves the frame rate there;
    // the image is back at full size, and refined, once the camera stops)
    high: { label: 'hoch', pr: 1.75, px: 3.7e6, motionPx: 2.4e6, msaa: 4, smaa: false, aoPack: true, ao: 12, aoScale: 0.5, bloom: 1, dof: true, glass: true, refl: 1, bounce: true, shadowBlur: 1 },
    medium: { label: 'mittel', pr: 1.25, px: 2.4e6, msaa: 2, smaa: true, aoPack: false, ao: 10, aoScale: 0.5, bloom: 0.5, dof: true, glass: true, refl: 2, bounce: true, shadowBlur: 1 },
    low: { label: 'niedrig', pr: 1, px: 1.6e6, msaa: 0, smaa: true, aoPack: false, ao: 0, aoScale: 0.5, bloom: 0.25, dof: false, glass: false, refl: 0, bounce: false, shadowBlur: 0.4 },
  };
  const qParam = (/[?&]q=(high|medium|low)/.exec(location.search) || [])[1];
  const Q = { name: 'high', auto: !qParam, source: qParam ? 'URL' : 'auto' };
  let glassMats = null, aoTier = true;
  const blurDefaults = new Map(shadowLights.map((l) => [l, l.shadow.blurSamples]));
  // pixel density from a pixel budget, not a fixed factor: a full-screen Retina window would otherwise render
  // 5 to 6 million pixels on the high level, each through a dozen lights and 4x MSAA
  let prReduced = false;
  let motionLow = false;
  const tierPR = () => { if (PR_FORCE) return PR_FORCE; const t = TIERS[Q.name], px = motionLow && t.motionPx ? Math.min(t.px, t.motionPx) : t.px; return Math.max(0.75, Math.min(devicePixelRatio || 1, t.pr, Math.sqrt(px / Math.max(1, innerWidth * innerHeight)))); };
  addEventListener('resize', () => { if (!prReduced && TIERS[Q.name].px) { const p2 = tierPR(); if (Math.abs(p2 - PR) > 0.01) { PR = p2; resize(); } } });
  // with temporal anti-aliasing 2x MSAA is enough for clean edges within each frame, and SMAA is not needed
  // with ?acc= (stills only, refined by many jittered frames) the jitter does the anti-aliasing, MSAA would only cost time
  const msaaFor = (t) => (dbg.msaa && !ACC_FORCE ? (taa.enabled ? Math.min(t.msaa, 2) : t.msaa) : 0);
  // runtime: a step down while the show runs. It keeps everything that would need new shader programs (the light
  // setup with its bounce fills, the glass, the occlusion's sample count, the shadow blur) and lowers only the
  // resolution, MSAA, bloom, depth of field and reflections, which reuse the programs that are already compiled.
  let aoSamplesNow = 0;
  function applyTier(name, source, runtime = false) {
    const t = TIERS[name]; Q.name = name; if (source) Q.source = source;
    document.documentElement.classList.toggle('glass', name !== 'low' && !SNAP); // frosted panels (index.html), not in stills
    motionLow = false; PR = tierPR(); prReduced = false;
    { const s = R.capabilities.isWebGL2 ? msaaFor(t) : 0; if (sceneRT.samples !== s) { sceneRT.samples = s; sceneRT.dispose(); } }
    aoTier = t.ao > 0; aogi.enabled = aoTier; if (t.ao) { if (!runtime || !aoSamplesNow) aoSamplesNow = t.ao; aogi.setQuality(aoSamplesNow, t.aoScale); }
    if (smaa) smaa.enabled = t.smaa && dbg.smaa && !taa.enabled;
    bloomScale = t.bloom;
    C.noDof = !t.dof;
    refl.setQuality(t.refl);
    if (!runtime) bounceLights.forEach((l) => { l.visible = t.bounce; });
    if (area && !runtime) area.visible = t.bounce; // the fridge's soft area light; on low the spot and fill inside it remain
    if (!glassMats) { glassMats = new Map(); scene.traverse((o) => [].concat(o.material || []).forEach((m) => { if (m.transmission > 0 && !glassMats.has(m)) glassMats.set(m, { transmission: m.transmission, transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite }); })); }
    if (!runtime) glassChanged();
    if (!runtime) glassMats.forEach((o, m) => { if (t.glass) Object.assign(m, o); else Object.assign(m, { transmission: 0, transparent: true, opacity: 1 - o.transmission * 0.75, depthWrite: false }); m.needsUpdate = true; });
    if (!runtime) shadowLights.forEach((l) => { l.shadow.blurSamples = Math.max(4, Math.round(blurDefaults.get(l) * t.shadowBlur)); });
    acc.max = ACC_FORCE || { high: 48, medium: 32, low: 16 }[name]; acc.n = 0;
    resize(); markAllShadows(); shadowDirty = true;
  }

  // ---- profiler overlay (key P): frame rate, CPU time, draw calls, and GPU time per render step
  const gl = R.getContext();
  const gpuName = (() => { try { const d = gl.getExtension('WEBGL_debug_renderer_info'); return d ? gl.getParameter(d.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch (e) { return 'unbekannt'; } })();
  // without timer queries: read back one pixel from a tiny private framebuffer. Unlike gl.finish (which some browsers
  // do not honour), a readback has to wait until the GPU has finished everything before it.
  const syncFb = (() => { const fb = gl.createFramebuffer(), tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); R.resetState(); return fb; })();
  const syncPx = new Uint8Array(4);
  const gpuSync = () => { const prev = gl.getParameter(gl.FRAMEBUFFER_BINDING); gl.bindFramebuffer(gl.FRAMEBUFFER, syncFb); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, syncPx); gl.bindFramebuffer(gl.FRAMEBUFFER, prev); };
  // diagnostic switches while the profiler is open: find what costs the time on this machine
  const dbg = { ao: true, dof: true, bloom: true, msaa: true, refl: true, smaa: true, area: true, taa: TAA_ON };
  const prof = { on: false, ext: gl.getExtension('EXT_disjoint_timer_query_webgl2'), pending: [], ms: {}, fps: 0, cpu: 0, info: { calls: 0, tris: 0 }, el: null, shown: 0 };
  const profAdd = (label, v) => { prof.ms[label] = prof.ms[label] === undefined ? v : prof.ms[label] * 0.9 + v * 0.1; };
  const timed = (label, fn) => (...a) => {
    if (!prof.on) return fn(...a);
    let rec;
    if (prof.ext) { rec = { label, q: gl.createQuery() }; gl.beginQuery(prof.ext.TIME_ELAPSED_EXT, rec.q); } else { gpuSync(); rec = { label, t: performance.now() }; }
    const r = fn(...a);
    if (prof.ext) { gl.endQuery(prof.ext.TIME_ELAPSED_EXT); prof.pending.push(rec); } else { gpuSync(); profAdd(label, performance.now() - rec.t); }
    return r;
  };
  const passNames = new Map([[scenePass, 'Szene, Schatten, Glas'], [aogi, 'Verdeckung, indirektes Licht'], [bokeh, 'Tiefenunschärfe'], [bloom, 'Bloom'], [grade, 'Farbe, Körnung'], [taa, 'Kantenglättung (zeitlich)'], [smaa, 'Kantenglättung (SMAA)']]);
  passNames.forEach((label, p) => { if (p) p.render = timed(label, p.render.bind(p)); });
  refl.update = timed('Spiegelung Arbeitsplatte', refl.update);
  function profPoll() {
    if (!prof.ext || !prof.pending.length) return;
    const disjoint = gl.getParameter(prof.ext.GPU_DISJOINT_EXT);
    prof.pending = prof.pending.filter((r) => { if (!gl.getQueryParameter(r.q, gl.QUERY_RESULT_AVAILABLE)) return true; if (!disjoint) profAdd(r.label, gl.getQueryParameter(r.q, gl.QUERY_RESULT) / 1e6); gl.deleteQuery(r.q); return false; });
  }
  function profDraw() {
    if (!prof.el) return;
    const now = performance.now(); if (now - prof.shown < 250) return; prof.shown = now;
    const order = ['Spiegelung Arbeitsplatte', ...passNames.values()];
    const rows = order.filter((l) => prof.ms[l] !== undefined).map((l) => `  ${l.padEnd(30)} ${prof.ms[l].toFixed(2).padStart(6)}`);
    const sum = order.reduce((s, l) => s + (prof.ms[l] || 0), 0);
    const W2 = Math.round(innerWidth * PR), H2 = Math.round(innerHeight * PR);
    prof.el.textContent = [
      'Frugio · Leistung                       P schliesst',
      `FPS ${prof.fps.toFixed(0).padStart(3)}   Frame ${(1000 / Math.max(prof.fps, 1)).toFixed(1)} ms   JS ${prof.cpu.toFixed(1)} ms`,
      `GPU: ${gpuName}`,
      `Qualität: ${TIERS[Q.name].label} (${Q.auto ? 'automatisch' : Q.source})   1 hoch · 2 mittel · 3 niedrig · 0 auto`,
      `Auflösung ${PR.toFixed(2)}× = ${W2}×${H2}   MSAA ${sceneRT.samples ? sceneRT.samples + '×' : 'aus'}   TAA ${taa.enabled ? 'an' : 'aus'}`,
      `Draw Calls ${prof.info.calls}   Dreiecke ${(prof.info.tris / 1e6).toFixed(2)} M`,
      bakeInfo && bakeInfo.pack ? 'Licht vorberechnet: aus Datei (img/bake/)' : bakeInfo ? `Licht vorberechnet: ${bakeInfo.samples} + ${bakeInfo.door} Schattenproben in ${Math.round(bakeInfo.ms)} ms` : 'Licht: in Echtzeit (nicht vorberechnet)',
      `G Farbanpassung für Beamer: ${PGRADES[pgrade] ? PGRADES[pgrade][0] : 'aus'}`,
      `Schalter: A Verdeckung ${dbg.ao ? 'an' : 'aus'} · D Unschärfe ${dbg.dof ? 'an' : 'aus'} · B Bloom ${dbg.bloom ? 'an' : 'aus'} · M MSAA ${dbg.msaa ? 'an' : 'aus'} · R Spiegelung ${dbg.refl ? 'an' : 'aus'} · S SMAA ${dbg.smaa ? 'an' : 'aus'} · T TAA ${taa.enabled ? 'an' : 'aus'} · L Flächenlichter ${dbg.area ? 'an' : 'aus'}`,
      `GPU-Zeit pro Schritt (ms)${prof.ext ? '' : ', gemessen per Rücklesen (bremst die Bildrate selbst etwas)'}:`,
      ...rows,
      `  ${'Summe'.padEnd(30)} ${sum.toFixed(2).padStart(6)}`,
    ].join('\n');
  }
  // grades for a projector (key G with the overlay open): compiled into the last pass only while one is chosen
  const PGRADES = [null, ['Beamer, abgedunkelter Raum', 1.5, 1.12], ['Beamer, heller Raum', 2.2, 1.28], ['schwacher Beamer, grosse Leinwand', 2.9, 1.24]];
  let pgrade = 0;
  function setPGrade(i) {
    pgrade = i; const g = PGRADES[i], m = grade.material, on = !!g;
    if (on) grade.uniforms.uPG.value.set(g[1], g[2]);
    if (on !== ('PROJ_GRADE' in m.defines)) { if (on) m.defines.PROJ_GRADE = ''; else delete m.defines.PROJ_GRADE; m.needsUpdate = true; }
    rest.input = performance.now(); // refresh a still image
  }
  function profToggle() {
    prof.on = !prof.on; R.info.autoReset = !(prof.on || SNAP); R.info.reset(); prof.ms = {};
    if (prof.on && !prof.el) { prof.el = document.createElement('pre'); prof.el.id = 'profiler'; Object.assign(prof.el.style, { position: 'fixed', top: '12px', right: '12px', zIndex: 60, margin: 0, padding: '10px 12px', borderRadius: '10px', background: 'rgba(4,8,6,.82)', color: '#d6efe0', font: '12px/1.45 "JetBrains Mono", ui-monospace, monospace', pointerEvents: 'none', whiteSpace: 'pre', maxWidth: 'calc(100vw - 24px)', overflow: 'hidden' }); document.body.appendChild(prof.el); }
    if (prof.el) prof.el.style.display = prof.on ? 'block' : 'none';
  }
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target && (e.target.isContentEditable || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)))) return;
    if (e.key === 'p' || e.key === 'P') profToggle();
    else if (prof.on && e.key >= '1' && e.key <= '3') { Q.auto = false; applyTier(['high', 'medium', 'low'][+e.key - 1], 'manuell'); }
    else if (prof.on && e.key === '0') { Q.auto = true; Q.source = 'auto'; }
    else if (prof.on && (e.key === 'g' || e.key === 'G')) setPGrade((pgrade + 1) % PGRADES.length);
    else if (prof.on && /^[admrsblt]$/i.test(e.key)) {
      const k = { a: 'ao', d: 'dof', b: 'bloom', m: 'msaa', r: 'refl', s: 'smaa', l: 'area', t: 'taa' }[e.key.toLowerCase()]; dbg[k] = !dbg[k]; Q.auto = false;
      if (k === 'taa') { taa.enabled = dbg.taa; taa.reset(); motesAfterTaa(dbg.taa); } // without it the level's own MSAA and SMAA come back
      if (k === 'msaa' || k === 'taa') { const sm = R.capabilities.isWebGL2 ? msaaFor(TIERS[Q.name]) : 0; if (sceneRT.samples !== sm) { sceneRT.samples = sm; sceneRT.dispose(); } }
      if ((k === 'smaa' || k === 'taa') && smaa) smaa.enabled = dbg.smaa && TIERS[Q.name].smaa && !taa.enabled;
      if (k === 'area') { const on = dbg.area && TIERS[Q.name].bounce; bounceLights.forEach((l) => { l.visible = on; }); } // bounce fills; the fridge's area light follows in the frame loop
    }
  });

  // ---- prewarm (runs behind the loading screen): compile every shader program, upload every texture and
  // render one full frame with everything visible, so nothing compiles or uploads mid-presentation.
  // WebGL only compiles a material's program the first time it is drawn; hidden things (fridge contents, the
  // dish, the phone, refraction and post passes) would otherwise stall the first time they appear.
  // Every light on the layers of the extra passes too (glass 6, moving shadows 7, dust motes 8, motion vectors 9;
  // not 5, the bake's own). three.js only takes the lights a camera's layers see; a pass that saw none changed the
  // renderer's light state, and the next main render then rebuilt the program key of every lit material (about 200
  // per frame, most of the CPU time three.js spent per frame). Lights draw nothing, so this changes no image.
  const lightsOnPassLayers = () => scene.traverse((o) => { if (o.isLight) { o.layers.enable(GLASS_L); o.layers.enable(DYN); o.layers.enable(MOTE_L); o.layers.enable(9); } });
  async function prewarm(onStep = () => {}) {
    lightsOnPassLayers();
    onStep('files');
    await Promise.race([Promise.all(pending), new Promise((r) => setTimeout(r, 8000))]);
    const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
    if (BAKE) await offlineBake(onStep, nextFrame);
    else if (PACK && PACK.light) {
      onStep('light', 'precomputed, loaded from file'); await nextFrame();
      try { applyPack(PACK.light); } catch (e) { console.warn('baked files not usable, computing on this device', e); packOn = false; }
    }
    if (bakeOk && !packOn) {
      onStep('light', 'computing on this device'); await nextFrame();
      applyDaylight(0); daylight.baking = true; daylight.applied = -1;
      try { bakeInfo = await bakeLighting(nextFrame); if (SNAP) window.__bake = bakeInfo; } catch (e) { console.warn('light bake failed, staying real-time', e); }
      daylight.baking = false;
    }
    onStep('shaders'); await nextFrame();
    // every hidden object is shown, but lights keep the setup they have at runtime: the number of visible lights is
    // part of every program, so compiling with lights that are off at runtime (the bounce fills on the lower quality
    // levels) would compile programs that are never used and leave the real ones for the first frames
    const shown = []; scene.traverse((o) => { if (!o.visible && !o.isLight) { shown.push(o); o.visible = true; } });
    const saved = { door: pivot.rotation.y, dis: [prodDis.value, dishDis.value] };
    pivot.rotation.y = -1.92; prodDis.value = 0.5; dishDis.value = 0.5; // states that use every code path
    if (packOn) {
      doorMeshes().forEach((o) => [].concat(o.material).forEach((m) => { m.userData.floorAO = true; })); // see probePatch
      scene.traverse((o) => [].concat(o.material || []).forEach(probePatch)); // indirect light from the baked probes
    }
    scene.traverse((o) => [].concat(o.material || []).forEach(karisPatch)); // bright-edge compression (see sceneRT)
    // compile in parallel on the driver's threads (KHR_parallel_shader_compile) and wait for completion without
    // blocking the page, instead of checking each program synchronously one after another
    const pext = gl.getExtension('KHR_parallel_shader_compile');
    if (pext && !SNAP) R.debug.checkShaderErrors = false;
    // the fridge's area light is switched on and off with the door: compile the scene for both light setups
    const compileAll = async () => {
      scene.updateMatrixWorld(); R.compile(scene, cam);
      if (area) { const av = area.visible; area.visible = !av; R.compile(scene, cam); area.visible = av; }
      if (pext) {
        const tc = performance.now();
        while (performance.now() - tc < 20000) {
          const progs = R.info.programs, done = progs.filter((p) => gl.getProgramParameter(p.program, pext.COMPLETION_STATUS_KHR)).length;
          if (done >= progs.length) break;
          onStep('shaders', `${done} of ${progs.length} programs`, done / progs.length); await nextFrame();
        }
      }
    };
    await compileAll();
    onStep('upload'); await nextFrame();
    // a few textures per frame (about 12 ms of uploads), so the loading animation keeps moving
    const seen = new Set(), texs = [];
    scene.traverse((o) => { [].concat(o.material || []).forEach((m) => { for (const k in m) { const v = m[k]; if (v && v.isTexture && !seen.has(v)) { seen.add(v); texs.push(v); } } }); });
    // textures that only get onto a material later (the app screens of the prototype chapter, the scan viewfinder):
    // uploaded now as well, or each one stalls the frame it first appears in
    [...screenTex, vfTex].forEach((t2) => { if (t2 && !seen.has(t2)) { seen.add(t2); texs.push(t2); } });
    let tu = performance.now();
    for (let i = 0; i < texs.length; i++) { R.initTexture(texs[i]); if (performance.now() - tu > 12) { onStep('upload', `${i + 1} of ${texs.length}`, (i + 1) / texs.length); await nextFrame(); tu = performance.now(); } }
    // the baked files bring both reflection captures; only without them are they rendered here
    onStep('frame'); await nextFrame();
    if (!envCaptured) { onStep('frame', 'capturing reflections'); await nextFrame(); captureEnv(); }
    // one full offscreen frame from a viewpoint that sees fridge contents, dish and phone: exercises shadows,
    // refraction, reflection, occlusion, depth of field, bloom, grading and anti-aliasing passes
    const camSaved = [cam.position.clone(), cam.quaternion.clone()];
    // nothing is culled in these frames: a shadow caster outside a light's view now (the receipt before it is pinned
    // to the fridge) would otherwise compile its shadow program and upload its geometry the first time it moves in
    const culled = [], noCull = () => scene.traverse((o) => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
    const reCull = () => { culled.forEach((o) => { o.frustumCulled = true; }); culled.length = 0; };
    // three's own shadow pass draws every caster with one shared depth material and only picks its program anew when
    // the kind of object changes (instanced or not), taking the colour map, alpha test and sides of the caster at
    // hand; the program key also holds the scene's light counts. Which variants exist therefore depends on the order
    // things are drawn in: at the end of the talk the flying coffee beans (instanced) came right before the coffee
    // bag (mapped, no alpha test), a pair the loading never drew, and its program was compiled in the middle of the
    // scene. warmDepth draws every caster once more, each right after a stand-in of the other kind, into the real
    // shadow maps (out of sight, far below the floor), so each one gets its own variant under the current lights.
    const warmDepth = () => {
      const g = new T.Group(), plain = new T.MeshBasicMaterial(), box = new T.BoxGeometry(0.01, 0.01, 0.01), list = [];
      scene.traverse((o) => { if (o.isMesh && o.material && (o.castShadow || o.receiveShadow)) list.push(o); });
      list.forEach((o) => {
        const c = o.isInstancedMesh ? new T.InstancedMesh(o.geometry, o.material, o.count) : new T.Mesh(o.geometry, o.material);
        if (o.isInstancedMesh && o.instanceColor) c.instanceColor = o.instanceColor;
        const other = o.isInstancedMesh ? new T.Mesh(box, plain) : new T.InstancedMesh(box, plain, 1);
        [other, c].forEach((m) => { m.frustumCulled = false; m.castShadow = true; m.layers.enableAll(); g.add(m); });
      });
      g.position.y = -40; scene.add(g); g.updateMatrixWorld(true);
      markAllShadows(); composer.render(0.016);
      scene.remove(g); plain.dispose(); box.dispose(); markAllShadows();
    };
    noCull();
    cam.position.set(0.2, 1.3, 3.2); cam.lookAt(-0.2, 1.0, 0.4); cam.updateMatrixWorld();
    scene.updateMatrixWorld(); bokeh.enabled = true; markAllShadows(); refl.update(); markAllShadows();
    composer.render(0.016); warmDepth();
    // the door-closed light setup (the fridge's area light off) through the whole pipeline once
    if (area) { const av = area.visible; area.visible = false; markAllShadows(); composer.render(0.016); warmDepth(); area.visible = av; }
    // the moving things' shadow maps: by day the window light's map takes every mesh, not only the moving ones, which
    // needs depth programs (plain meshes, one- and two-sided) that the night setup never draws
    if (packOn) { const pd = PK.day.value; PK.day.value = 1; renderDyn(); PK.day.value = pd; renderDyn(); }
    // the rest refinement's own shaders (averaging and copy), otherwise compiled the first time the image stands still
    acc.n = 0; accumulate(); acc.n = 0; cam.clearViewOffset(); taa.warm();
    reCull(); // the benchmark below times frames as they run
    // choose the quality level: time full frames of this heavy view (everything visible) and step down until it fits
    if (Q.auto && !SNAP) {
      let stored = null; try { stored = localStorage.getItem('frugio-quality:' + gpuName); } catch (e) { /* storage blocked */ }
      if (stored && TIERS[stored]) { if (stored !== Q.name) applyTier(stored, 'auto'); composer.render(0.016); }
      else {
        const sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
        const bench = () => { R.shadowMap.needsUpdate = false; composer.render(0.016); sync(); const t0 = performance.now(); for (let i = 0; i < 4; i++) { refl.update(); composer.render(0.016); } sync(); return (performance.now() - t0) / 4; };
        onStep('bench', 'timing a few frames per level'); await nextFrame();
        for (const name of ['high', 'medium', 'low']) {
          if (name !== Q.name) { applyTier(name, 'auto'); markAllShadows(); composer.render(0.016); } // compiles the programs this level needs
          const ms = bench();
          if (ms <= (name === 'high' ? 22 : 24) || name === 'low') { try { localStorage.setItem('frugio-quality:' + gpuName, name); } catch (e) { /* storage blocked */ } break; }
        }
      }
    }
    // the runtime steps down from the chosen level (see the adaptive resolution in frame): one frame on each, so the
    // passes they switch (bloom size, reflections, occlusion off) are compiled now and not in the middle of the talk
    if (Q.auto && !SNAP) { const keep = Q.name, src = Q.source, order = ['high', 'medium', 'low'];
      for (const n of order.slice(order.indexOf(keep) + 1)) { applyTier(n, null, true); composer.render(0.016); }
      if (Q.name !== keep) applyTier(keep, src); }
    // the quality level may have changed the light setup (bounce fills): compile for the one it runs with, both door
    // states, and the post passes that go with it (programs that already exist cost nothing here)
    noCull(); await compileAll(); if (area) { const av = area.visible; area.visible = !av; markAllShadows(); composer.render(0.016); warmDepth(); area.visible = av; markAllShadows(); composer.render(0.016); } warmDepth();
    // the time chapter's daylight at the level it runs with: the window light's soft shadow is blurred with the
    // level's sample count, a shader of its own, which was otherwise first compiled when the first morning came in
    { const dk = daylight.k, pd = PK.day.value; applyDaylight(1); PK.day.value = 1; if (packOn) renderDyn(); markAllShadows(); composer.render(0.016); warmDepth();
      applyDaylight(dk); PK.day.value = pd; if (packOn) renderDyn(); markAllShadows(); composer.render(0.016); }
    reCull(); cam.position.copy(camSaved[0]); cam.quaternion.copy(camSaved[1]);
    shown.forEach((o) => { o.visible = false; });
    pivot.rotation.y = saved.door; prodDis.value = saved.dis[0]; dishDis.value = saved.dis[1];
    shadowDirty = true;
    await nextFrame();
    // the live app of the prototype chapter starts here too: a whole web app starting up in the middle of the talk
    // (it used to load two chapters ahead) took the main thread from the 3D frames for a few seconds
    if (live.probe && !SNAP) {
      await Promise.race([live.probe, new Promise((r) => setTimeout(r, 3000))]);
      if (live.state === 'available') {
        onStep('app'); buildLive();
        const t0 = performance.now();
        while (live.state !== 'ready' && performance.now() - t0 < 15000) {
          try { live.frame.contentWindow.postMessage({ type: 'frugio:hello' }, location.origin); } catch (e) { /* loading */ }
          await new Promise((r) => setTimeout(r, 300));
        }
        await nextFrame(); await nextFrame(); // its first layout and paint, still behind the loading screen
      }
    }
  }
  if (qParam) applyTier(qParam, 'URL');
  document.documentElement.classList.toggle('glass', Q.name !== 'low' && !SNAP); // the starting level (applyTier keeps it current)
  // the live prototype for the speaker notes' mirror (mirror.js): the iframe, the element over it for the virtual
  // pointer, its size (the notes show their copy of the app at exactly this size) and a fresh start for both copies
  const liveApi = {
    frame: () => (live.state === 'ready' ? live.frame : null), box: () => live.box, size: [LIVE_W, LIVE_H],
    ready: () => live.state === 'ready', path: () => live.path || null,
    reload() { if (!live.frame) return; live.tries = 0; live.state = 'loading'; live.sent = -1; live.loadT = performance.now(); document.body.classList.remove('live-ok'); live.frame.src = liveSrc(); },
  };
  return { prewarm, scanLines, live: liveApi, start: () => { if (SNAP) last = performance.now() - 3000; requestAnimationFrame(frame); } };
};

// ------------------------------------------------------------------ files from the offline bake (img/bake/)
// The bake stores a hash of the scene code above and of the data the scene is built from. Files made from another
// version of the scene are ignored, and the page computes everything on the device as before.
window.FrugioWorld.sceneHash = (ctx) => {
  const src = window.FrugioWorld.toString() + JSON.stringify([ctx.PRODUCTS, ctx.PURCHASE, ctx.RECEIPT, ctx.PH], (k, v) => (k === 'tag' ? undefined : v));
  let a = 0x811c9dc5, b = 0x9747b28c;
  for (let i = 0; i < src.length; i++) { const c = src.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995); b ^= b >>> 15; }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
};
// Loads img/bake/ before the scene is built: the texture cache (tex/*.png, decoded off the main thread) and the
// light pack (light.txt: base64 of the gzip of raw arrays: lightmaps, probes, reflections; text and PNG only, so any
// static host and a claude.ai artifact serve it). Resolves to null when anything is missing,
// stale, too slow or unsupported; the page then works exactly as without a bake.
window.FrugioWorld.preload = (ctx, base = 'img/bake/') => {
  if (/[?&](bake=1|nobake)/.test(location.search) || typeof DecompressionStream !== 'function' || typeof createImageBitmap !== 'function') return Promise.resolve(null);
  const load = async () => {
    const man = await (await fetch(base + 'manifest.json', { cache: 'no-cache' })).json();
    const hash = window.FrugioWorld.sceneHash(ctx);
    if (man.hash !== hash) { console.info(`img/bake/ was made for another version of the scene (${man.hash}, this one is ${hash}): computing on this device`); return null; }
    const get = async (f) => { const r = await fetch(base + f + '?' + man.hash); if (!r.ok) throw new Error(f + ': ' + r.status); return r; };
    const bmp = async (f) => createImageBitmap(await (await get(f)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    // the light file is fetched, base64-decoded, unzipped and unfiltered in a worker: about 30 MB of byte work
    // that would otherwise freeze the loading screen for a second or more
    const lightUrl = new URL(base + man.light.file + '?' + man.hash, location.href).href;
    const unpack = `onmessage = async (ev) => {
      const { url, list } = ev.data;
      try {
        const r = await fetch(url); if (!r.ok) throw new Error('light: ' + r.status);
        const txt = (await r.text()).trim();
        const gz = Uint8Array.fromBase64 ? Uint8Array.fromBase64(txt) : new Uint8Array(await (await fetch('data:application/octet-stream;base64,' + txt)).arrayBuffer());
        const raw = new Uint8Array(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
        const out = list.map((e) => { const d = raw.slice(e.off, e.off + e.len); if (e.filter === 'sub') for (let i = 4; i < d.length; i++) d[i] += d[i - 4]; return d.buffer; }); // undo the byte delta (wraps like PNG's Sub filter)
        postMessage({ out }, out);
      } catch (e) { postMessage({ err: String(e && e.message) }); }
    };`;
    const lightBufs = new Promise((res, rej) => {
      const wu = URL.createObjectURL(new Blob([unpack], { type: 'text/javascript' })), w = new Worker(wu);
      w.onmessage = (ev) => { w.terminate(); URL.revokeObjectURL(wu); if (ev.data.err) rej(new Error(ev.data.err)); else res(ev.data.out); };
      w.onerror = (e) => { w.terminate(); URL.revokeObjectURL(wu); rej(new Error(e.message || 'light worker failed')); };
      w.postMessage({ url: lightUrl, list: man.light.entries.map((e) => ({ off: e.off, len: e.len, filter: e.filter })) });
    });
    const tex = { s: [], n: [] };
    await Promise.all(man.tex.entries.map(async (e) => {
      const t = { w: e.w, h: e.h };
      if (e.k === 's') { if (e.col && e.rough) { [t.col, t.rough] = await Promise.all([bmp(e.col), bmp(e.rough)]); } tex.s[e.i] = t; } else { t.img = await bmp(e.img); tex.n[e.i] = t; }
    }));
    const bufs = await lightBufs, entries = {};
    man.light.entries.forEach((e, k) => {
      const buf = bufs[k], data = e.type === 'f32' ? new Float32Array(buf) : e.type === 'u32' ? new Uint32Array(buf) : new Uint8Array(buf);
      entries[e.name] = { w: e.w, h: e.h, type: e.type, data };
    });
    return { tex, light: { entries, meta: man.light.meta } };
  };
  return Promise.race([load(), new Promise((r) => setTimeout(() => r(null), 30000))])
    .catch((e) => { console.info('no baked files (' + (e && e.message) + '): computing on this device'); return null; });
};
