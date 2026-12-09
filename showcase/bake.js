// Frugio showcase: offline bake. Loaded only when the page runs with ?bake=1 (scripts/showcase-bake.cjs).
// Everything static in the kitchen gets all of its light computed here once, on the CPU (web workers, own BVH),
// path traced, and stored so the page only has to read it:
//   - large, simple meshes (floor, wall, cabinets, fridge body ...) are unwrapped into a lightmap atlas
//   - finely tessellated meshes (plant, tiles, bowls, small appliances) are baked per vertex
// Per texel or vertex:
//   K   the ceiling lamp: soft shadow, cone and falloff (no cosine: the page applies the lamp with the real normal,
//       so normal maps and highlights stay)        M   the window light (moon), soft shadow
//   F   the fridge lights at full door opening (irradiance)                       AO  ambient occlusion
//   GI  indirect light, two bounces, separately for lamp, window and fridge (so day, night and the door still
//       recolour it)
// plus a grid of light probes (L1 spherical harmonics) for the things that move.
// The fridge door is left out of the lamp and window shadows: the page draws it into a small shadow map at its real
// angle, so its shadow is right in every frame of the door animation. Occlusion and the lamp and window bounce light
// see it closed, as it is most of the time (otherwise the fridge seems to float above the floor in front of it).
// Units are what the screen shows: a white surface lit with irradiance E shows E, so E = cos * colour * intensity
// * attenuation. (three.js multiplies point, spot and directional colours by PI and divides by PI again in the
// Lambert term; the page adds the baked indirect light as E * albedo, and the probes as PI * E into that term.)
// Area lights: colour * form factor, as three's LTC evaluation.
window.FrugioBakeTracer = function (api) {
  'use strict';
  const { T, log, nextFrame, PROBE, lights, rays, room, items, door, doorShut, fridgeInside, gobo } = api;
  const AW = 2048, PAD = 4;

  // ------------------------------------------------------------------ materials: mean albedo, cut-out masks
  const srgb = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const meanOf = (tex) => {
    const img = tex && tex.image; if (!img || !(img.width > 0)) return [1, 1, 1];
    const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d');
    try { g.drawImage(img, 0, 0, 16, 16); } catch (e) { return [1, 1, 1]; }
    const d = g.getImageData(0, 0, 16, 16).data, s = [0, 0, 0], lin = tex.colorSpace === T.SRGBColorSpace;
    for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) s[k] += lin ? srgb(d[i + k] / 255) : d[i + k] / 255;
    return s.map((x) => x / 256);
  };
  const maskOf = (tex, ch) => {
    const img = tex.image, w = Math.min(256, img.width), h = Math.min(256, img.height);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data, m = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) m[i] = d[i * 4 + ch];
    return { w, h, m, flip: tex.flipY !== false };
  };
  const albedoCache = new Map();
  function albedo(m, it) {
    const key = m.uuid + (it.col && m.vertexColors ? '|' + it.id : '');
    if (albedoCache.has(key)) return albedoCache.get(key);
    const mm = meanOf(m.map); let vc = [1, 1, 1];
    if (it.col && m.vertexColors) { const a = it.col, n = a.length / 3; vc = [0, 0, 0]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) vc[k] += a[i * 3 + k] / n; }
    const r = [m.color.r, m.color.g, m.color.b].map((x, k) => Math.min(0.95, x * mm[k] * vc[k]));
    albedoCache.set(key, r); return r;
  }
  const masks = [], maskIdx = new Map();
  const maskFor = (m) => {
    if (!(m.alphaTest > 0) || !(m.alphaMap || m.map)) return -1;
    const t = m.alphaMap || m.map, k = t.uuid + (m.alphaMap ? 'g' : 'a');
    if (!maskIdx.has(k)) { maskIdx.set(k, masks.length); masks.push(maskOf(t, m.alphaMap ? 1 : 3)); }
    return maskIdx.get(k);
  };
  items.forEach((it, i) => { it.id = i; });

  // ------------------------------------------------------------------ which meshes go into the atlas
  const triArea = (P, a, b, c) => {
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    return Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx) / 2;
  };
  items.forEach((it) => {
    const I = it.index, nt = I.length / 3; let A = 0;
    for (let t = 0; t < nt; t++) A += triArea(it.pos, I[t * 3], I[t * 3 + 1], I[t * 3 + 2]);
    it.area = A; it.tris = nt; it.verts = it.pos.length / 3;
    // big triangles carry shadows across them that their corners cannot hold: those meshes get a lightmap
    it.mode = it.lm || A / Math.max(1, nt) > (rays.lmMin || 5e-4) ? 'lm' : 'vx';
  });

  // ------------------------------------------------------------------ unwrap: flat projection charts
  // Each triangle is assigned the axis its normal is closest to (6 directions); edge-connected triangles with the
  // same axis form a chart, projected straight onto the plane across that axis. The kitchen is built from boxes,
  // so most charts are exact rectangles at uniform texel density. Charts are clamped to the room, so the floor
  // and the wall (which run far beyond the view) only spend texels where they can be seen.
  const charts = [];
  let dens = rays.density || 150;
  const FOCUS = rays.focus || 3, WORKTOP = [0.85, 1.0];
  function unwrap(it) {
    const P = it.pos, I = it.index, nt = I.length / 3, nv = P.length / 3;
    const wid = new Int32Array(nv), wmap = new Map();
    for (let v = 0; v < nv; v++) {
      const k = Math.round(P[v * 3] * 1e4) + ',' + Math.round(P[v * 3 + 1] * 1e4) + ',' + Math.round(P[v * 3 + 2] * 1e4);
      let w = wmap.get(k); if (w === undefined) { w = wmap.size; wmap.set(k, w); } wid[v] = w;
    }
    const cls = new Uint8Array(nt), par = new Int32Array(nt);
    for (let t = 0; t < nt; t++) {
      par[t] = t;
      const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2];
      const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
      const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], ax = Math.abs(n[0]) >= Math.abs(n[1]) ? (Math.abs(n[0]) >= Math.abs(n[2]) ? 0 : 2) : (Math.abs(n[1]) >= Math.abs(n[2]) ? 1 : 2);
      cls[t] = ax * 2 + (n[ax] < 0 ? 1 : 0);
    }
    const find = (x) => { while (par[x] !== x) { par[x] = par[par[x]]; x = par[x]; } return x; };
    const edges = new Map();
    for (let t = 0; t < nt; t++) for (let e = 0; e < 3; e++) {
      // keyed by edge and axis: triangles of another axis on the same edge (the other layer of a sheet) do not block
      const a = wid[I[t * 3 + e]], b = wid[I[t * 3 + (e + 1) % 3]], k = (a < b ? a * 4194304 + b : b * 4194304 + a) * 8 + cls[t];
      const o = edges.get(k);
      if (o === undefined) edges.set(k, t); else { const ra = find(o), rb = find(t); if (ra !== rb) par[ra] = rb; }
    }
    const byRoot = new Map();
    for (let t = 0; t < nt; t++) { const r = find(t); let c = byRoot.get(r); if (!c) { c = { it, axis: cls[t] >> 1, neg: cls[t] & 1, tris: [] }; byRoot.set(r, c); charts.push(c); } c.tris.push(t); }
    it.charts = [...byRoot.values()];
  }
  function sizeChart(c) {
    const P = c.it.pos, I = c.it.index, a = c.axis, ia = (a + 1) % 3, ja = (a + 2) % 3;
    let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
    for (const t of c.tris) for (let e = 0; e < 3; e++) { const v = I[t * 3 + e]; lo[0] = Math.min(lo[0], P[v * 3 + ia]); hi[0] = Math.max(hi[0], P[v * 3 + ia]); lo[1] = Math.min(lo[1], P[v * 3 + ja]); hi[1] = Math.max(hi[1], P[v * 3 + ja]); }
    lo = [Math.max(lo[0], room.min[ia]), Math.max(lo[1], room.min[ja])]; hi = [Math.max(lo[0], Math.min(hi[0], room.max[ia])), Math.max(lo[1], Math.min(hi[1], room.max[ja]))];
    // worktop tops (facing up, at worktop height) get FOCUS times the texel density: that is where things stand
    // (bowl, plant, phone, receipt, products), and their contact shadows were the softest detail in view
    const v0 = I[c.tris[0] * 3], up = a === 1 && !c.neg, h = P[v0 * 3 + 1];
    let d = dens * (up && h > WORKTOP[0] && h < WORKTOP[1] ? FOCUS : 1);
    const fit = (AW - 2 * PAD - 4) / Math.max(hi[0] - lo[0], hi[1] - lo[1], 1e-6); if (d > fit) d = fit;
    const even = (x) => Math.max(2 * PAD + 2, Math.ceil(x / 2) * 2);
    Object.assign(c, { ia, ja, lo, hi, d, w: even((hi[0] - lo[0]) * d + 2 * PAD), h: even((hi[1] - lo[1]) * d + 2 * PAD) });
  }
  function pack() {
    const order = charts.slice().sort((p, q) => q.h - p.h || q.w - p.w);
    let x = 0, y = 0, rowH = 0;
    for (const c of order) {
      if (x + c.w > AW) { x = 0; y += rowH; rowH = 0; }
      c.x0 = x; c.y0 = y; x += c.w; rowH = Math.max(rowH, c.h);
    }
    return Math.ceil((y + rowH) / 4) * 4;
  }
  const lmItems = items.filter((it) => it.mode === 'lm'), vxItems = items.filter((it) => it.mode === 'vx');
  lmItems.forEach(unwrap);
  let AH = 0;
  for (let k = 0; k < 8; k++) { charts.forEach(sizeChart); AH = pack(); if (AH <= 2048) break; dens *= Math.sqrt(2048 / AH) * 0.97; }
  const GW = AW / 2, GH = AH / 2;
  // new vertices: one per (chart, original vertex); triangles keep their order (material groups stay valid)
  lmItems.forEach((it) => {
    const P = it.pos, I = it.index, key = new Map(), remap = [], uv = [], rect = [], idx = new Uint32Array(I.length);
    for (const c of it.charts) {
      const r = [c.x0 / AW, c.y0 / AH, (c.x0 + c.w) / AW, (c.y0 + c.h) / AH];
      for (const t of c.tris) for (let e = 0; e < 3; e++) {
        const v = I[t * 3 + e], kk = c.x0 + ',' + c.y0 + ',' + v; // one vertex per chart and original vertex
        let nv = key.get(kk);
        if (nv === undefined) {
          nv = remap.length; key.set(kk, nv); remap.push(v);
          uv.push((c.x0 + PAD + (P[v * 3 + c.ia] - c.lo[0]) * c.d) / AW, (c.y0 + PAD + (P[v * 3 + c.ja] - c.lo[1]) * c.d) / AH);
          rect.push(...r);
        }
        idx[t * 3 + e] = nv;
      }
    }
    Object.assign(it, { remap: Uint32Array.from(remap), newIndex: idx, uv2: Float32Array.from(uv), rect: Float32Array.from(rect) });
  });

  // ------------------------------------------------------------------ texels: where each one sits in the room
  // Every chart's triangles are rasterised into the atlas. A texel takes the triangle it lies in; texels just
  // outside (up to one texel) take the nearest point of the triangle, so bilinear lookups at a chart's border
  // never reach unlit texels. Each texel stores triangle and barycentric position, turned into points to trace.
  const N = AW * AH, chartOf = new Int32Array(N).fill(-1), tTri = new Int32Array(N).fill(-1), tU = new Float32Array(N), tV = new Float32Array(N), tPri = new Uint8Array(N);
  const triBase = []; { let b = 0; lmItems.forEach((it) => { triBase.push(b); b += it.tris; }); }
  const lmOf = (g) => { let k = lmItems.length - 1; while (triBase[k] > g) k--; return k; };
  charts.forEach((c, ci) => {
    const P = c.it.pos, I = c.it.index, base = triBase[lmItems.indexOf(c.it)];
    for (let y = c.y0; y < c.y0 + c.h; y++) chartOf.fill(ci, y * AW + c.x0, y * AW + c.x0 + c.w);
    const px = (v) => [PAD + (P[v * 3 + c.ia] - c.lo[0]) * c.d, PAD + (P[v * 3 + c.ja] - c.lo[1]) * c.d];
    for (const t of c.tris) {
      const A = px(I[t * 3]), B = px(I[t * 3 + 1]), C = px(I[t * 3 + 2]);
      const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]) - 1.5)), x1 = Math.min(c.w - 1, Math.ceil(Math.max(A[0], B[0], C[0]) + 1.5));
      const y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]) - 1.5)), y1 = Math.min(c.h - 1, Math.ceil(Math.max(A[1], B[1], C[1]) + 1.5));
      const e1x = B[0] - A[0], e1y = B[1] - A[1], e2x = C[0] - A[0], e2y = C[1] - A[1], den = e1x * e2y - e1y * e2x;
      if (Math.abs(den) < 1e-12) continue;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const qx = x + 0.5 - A[0], qy = y + 0.5 - A[1];
        let u = (qx * e2y - qy * e2x) / den, v = (e1x * qy - e1y * qx) / den;
        const gi = (c.y0 + y) * AW + c.x0 + x;
        if (u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6) { if (tPri[gi] < 2 || tTri[gi] < 0) { tPri[gi] = 2; tTri[gi] = base + t; tU[gi] = u; tV[gi] = v; } continue; }
        if (tPri[gi] >= 1) continue;
        // nearest point on the triangle, in texels
        let bu = u, bv = v;
        if (bu < 0) bu = 0; if (bv < 0) bv = 0; if (bu + bv > 1) { const s = bu + bv; bu /= s; bv /= s; }
        const nx = A[0] + e1x * bu + e2x * bv - (x + 0.5), ny = A[1] + e1y * bu + e2y * bv - (y + 0.5);
        if (nx * nx + ny * ny <= 1.0) { tPri[gi] = 1; tTri[gi] = base + t; tU[gi] = bu; tV[gi] = bv; }
      }
    }
  });
  // texel -> point (position nudged off the surface along the triangle's normal, and that normal)
  function pointAt(g, u, v, out, o) {
    const it = lmItems[lmOf(g)], t = g - triBase[lmOf(g)], P = it.pos, I = it.index, a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2], w = 1 - u - v;
    const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2];
    const vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (let k = 0; k < 3; k++) out[o + k] = P[a * 3 + k] * w + P[b * 3 + k] * u + P[c * 3 + k] * v;
    out[o] += nx * 1.5e-3; out[o + 1] += ny * 1.5e-3; out[o + 2] += nz * 1.5e-3; out[o + 3] = nx; out[o + 4] = ny; out[o + 5] = nz;
  }
  const fullIdx = []; for (let i = 0; i < N; i++) if (tTri[i] >= 0) fullIdx.push(i);
  const nFull = fullIdx.length, fullPts = new Float32Array(nFull * 6);
  fullIdx.forEach((i, k) => pointAt(tTri[i], tU[i], tV[i], fullPts, k * 6));
  // half resolution (indirect light): the average of the covered texels in each 2x2 block (blocks never straddle charts)
  const halfIdx = [], halfPts = [];
  { const tmp = new Float32Array(6);
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      const acc = [0, 0, 0, 0, 0, 0]; let n = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = (y * 2 + dy) * AW + x * 2 + dx; if (tTri[i] < 0) continue; pointAt(tTri[i], tU[i], tV[i], tmp, 0); for (let k = 0; k < 6; k++) acc[k] += tmp[k]; n++; }
      if (!n) continue;
      const l = Math.hypot(acc[3], acc[4], acc[5]) || 1;
      halfIdx.push(y * GW + x); halfPts.push(acc[0] / n, acc[1] / n, acc[2] / n, acc[3] / l, acc[4] / l, acc[5] / l);
    } }
  const nHalf = halfIdx.length;
  // vertices of the finely tessellated meshes
  const vxBase = []; let nVx = 0; vxItems.forEach((it) => { vxBase.push(nVx); nVx += it.verts; });
  const vxPts = new Float32Array(nVx * 6);
  vxItems.forEach((it, k) => {
    const P = it.pos, Nn = it.nrm, o = vxBase[k];
    for (let v = 0; v < it.verts; v++) {
      let nx = Nn[v * 3], ny = Nn[v * 3 + 1], nz = Nn[v * 3 + 2]; const l = Math.hypot(nx, ny, nz); if (l > 1e-8) { nx /= l; ny /= l; nz /= l; } else { nx = 0; ny = 1; nz = 0; }
      vxPts.set([P[v * 3] + nx * 1e-3, P[v * 3 + 1] + ny * 1e-3, P[v * 3 + 2] + nz * 1e-3, nx, ny, nz], (o + v) * 6);
    }
  });

  // ------------------------------------------------------------------ triangles for tracing
  // kind 1: triangle of the atlas (corner uv in half-resolution texels + its chart rectangle), for the second bounce
  // kind 2: triangle of a per-vertex mesh (its three vertex ids); kind 0: no stored light (door, window frame)
  function collect(doorItems) {
    const pos = [], flags = [], meshOf = [], alb = [], alphaOf = [], uvs = [], tk = [], td = [];
    const add = (it, flagBase, cacheFn) => {
      const P = it.pos, I = it.index, nt = I.length / 3, mids = new Map();
      for (let t = 0; t < nt; t++) {
        const m = it.mats[it.triMat ? it.triMat[t] : 0] || it.mats[0];
        let flag = flagBase, mid = mids.get(m);
        if (mid === undefined) { mid = alb.length / 3; alb.push(...(flagBase & 1 ? [0, 0, 0] : albedo(m, it))); mids.set(m, mid); }
        if (it.layered) flag |= 8; else if (m.side === T.DoubleSide) flag |= 2; // 8: one side of a sheet split in two layers
        const mi = flagBase & 1 ? -1 : maskFor(m);
        for (let e = 0; e < 3; e++) { const v = I[t * 3 + e]; pos.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); }
        if (mi >= 0 && it.uv) { flag |= 4; alphaOf.push(uvs.length / 7); for (let e = 0; e < 3; e++) { const v = I[t * 3 + e]; uvs.push(it.uv[v * 2], it.uv[v * 2 + 1]); } uvs.push(mi); } else alphaOf.push(-1);
        flags.push(flag); meshOf.push(mid);
        const c = cacheFn ? cacheFn(t) : null; tk.push(c ? c[0] : 0); td.push(...(c ? c[1] : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
      }
    };
    lmItems.forEach((it) => add(it, 0, (t) => {
      const d = []; for (let e = 0; e < 3; e++) { const nv = it.newIndex[t * 3 + e]; d.push(it.uv2[nv * 2] * GW, it.uv2[nv * 2 + 1] * GH); }
      const nv = it.newIndex[t * 3]; d.push(it.rect[nv * 4] * GW, it.rect[nv * 4 + 1] * GH, it.rect[nv * 4 + 2] * GW, it.rect[nv * 4 + 3] * GH);
      return [1, d];
    }));
    vxItems.forEach((it, k) => add(it, 0, (t) => [2, [vxBase[k] + it.index[t * 3], vxBase[k] + it.index[t * 3 + 1], vxBase[k] + it.index[t * 3 + 2], 0, 0, 0, 0, 0, 0, 0]]));
    if (gobo) add(gobo, 1, null);
    if (doorItems) doorItems.forEach((it) => add(it, 0, null));
    return { pos: new Float32Array(pos), flags: new Uint8Array(flags), meshOf: new Uint32Array(meshOf), alb: new Float32Array(alb), alphaOf: new Int32Array(alphaOf), uvs: new Float32Array(uvs), tk: new Uint8Array(tk), td: new Float32Array(td) };
  }

  // ------------------------------------------------------------------ BVH (binned SAH), flat arrays
  function buildBVH(G) {
    const N = G.flags.length, P = G.pos;
    const cx = new Float32Array(N * 3), bb = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) {
      const a = P[i * 9 + k], b = P[i * 9 + 3 + k], c = P[i * 9 + 6 + k];
      bb[i * 6 + k] = Math.min(a, b, c); bb[i * 6 + 3 + k] = Math.max(a, b, c); cx[i * 3 + k] = (a + b + c) / 3;
    }
    const order = new Uint32Array(N); for (let i = 0; i < N; i++) order[i] = i;
    const nb = [], ni = [];
    const BINS = 16, bc = new Int32Array(BINS), bbb = new Float32Array(BINS * 6), la = new Float32Array(BINS), ra = new Float32Array(BINS), lc = new Int32Array(BINS), acc = new Float32Array(6);
    const area = (b, o) => { const x = b[o + 3] - b[o], y = b[o + 4] - b[o + 1], z = b[o + 5] - b[o + 2]; return x > 0 ? 2 * (x * y + y * z + z * x) : 0; };
    const stack = [[0, N, -1]];
    while (stack.length) {
      const [s, e, parentSlot] = stack.pop();
      const node = ni.length / 2; if (parentSlot >= 0) ni[parentSlot] = node;
      let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]; const cmn = [Infinity, Infinity, Infinity], cmx = [-Infinity, -Infinity, -Infinity];
      for (let i = s; i < e; i++) { const t = order[i]; for (let k = 0; k < 3; k++) { mn[k] = Math.min(mn[k], bb[t * 6 + k]); mx[k] = Math.max(mx[k], bb[t * 6 + 3 + k]); cmn[k] = Math.min(cmn[k], cx[t * 3 + k]); cmx[k] = Math.max(cmx[k], cx[t * 3 + k]); } }
      nb.push(mn[0], mn[1], mn[2], mx[0], mx[1], mx[2]); ni.push(0, 0);
      const cnt = e - s;
      let split = -1, axis = -1, best = Infinity;
      if (cnt > 4) {
        for (let k = 0; k < 3; k++) {
          const ext = cmx[k] - cmn[k]; if (ext < 1e-9) continue;
          bc.fill(0); for (let b = 0; b < BINS; b++) { bbb[b * 6] = bbb[b * 6 + 1] = bbb[b * 6 + 2] = Infinity; bbb[b * 6 + 3] = bbb[b * 6 + 4] = bbb[b * 6 + 5] = -Infinity; }
          for (let i = s; i < e; i++) { const t = order[i]; const b = Math.min(BINS - 1, Math.floor((cx[t * 3 + k] - cmn[k]) / ext * BINS)); bc[b]++; for (let j = 0; j < 3; j++) { bbb[b * 6 + j] = Math.min(bbb[b * 6 + j], bb[t * 6 + j]); bbb[b * 6 + 3 + j] = Math.max(bbb[b * 6 + 3 + j], bb[t * 6 + 3 + j]); } }
          let c = 0;
          const reset = () => { acc[0] = acc[1] = acc[2] = Infinity; acc[3] = acc[4] = acc[5] = -Infinity; c = 0; };
          const add = (b) => { for (let j = 0; j < 3; j++) { acc[j] = Math.min(acc[j], bbb[b * 6 + j]); acc[3 + j] = Math.max(acc[3 + j], bbb[b * 6 + 3 + j]); } c += bc[b]; };
          reset(); for (let b = 0; b < BINS - 1; b++) { add(b); la[b] = area(acc, 0); lc[b] = c; }
          reset(); for (let b = BINS - 1; b > 0; b--) { add(b); ra[b - 1] = area(acc, 0); }
          for (let b = 0; b < BINS - 1; b++) { const rc = cnt - lc[b]; if (!lc[b] || !rc) continue; const cost = la[b] * lc[b] + ra[b] * rc; if (cost < best) { best = cost; axis = k; split = b; } }
        }
      }
      if (axis < 0 || (cnt <= 8 && best >= cnt * area(nb, node * 6))) { ni[node * 2] = s; ni[node * 2 + 1] = cnt; continue; }
      const ext = cmx[axis] - cmn[axis];
      let i = s, j = e - 1;
      while (i <= j) { const b = Math.min(BINS - 1, Math.floor((cx[order[i] * 3 + axis] - cmn[axis]) / ext * BINS)); if (b <= split) i++; else { const t = order[i]; order[i] = order[j]; order[j] = t; j--; } }
      if (i === s || i === e) { ni[node * 2] = s; ni[node * 2 + 1] = cnt; continue; }
      // interior node: count 0; the left child is the next node (depth first), the right one is written into ni[node*2]
      stack.push([i, e, node * 2]); stack.push([s, i, -1]);
    }
    const tv = new Float32Array(N * 9), tf = new Uint8Array(N), tm = new Uint32Array(N), ta = new Int32Array(N), tk = new Uint8Array(N), td = new Float32Array(N * 10);
    for (let k = 0; k < N; k++) {
      const t = order[k], o = t * 9;
      tv[k * 9] = P[o]; tv[k * 9 + 1] = P[o + 1]; tv[k * 9 + 2] = P[o + 2];
      for (let q = 0; q < 3; q++) { tv[k * 9 + 3 + q] = P[o + 3 + q] - P[o + q]; tv[k * 9 + 6 + q] = P[o + 6 + q] - P[o + q]; }
      tf[k] = G.flags[t]; tm[k] = G.meshOf[t]; ta[k] = G.alphaOf[t]; tk[k] = G.tk[t]; td.set(G.td.subarray(t * 10, t * 10 + 10), k * 10);
    }
    return { nb: new Float32Array(nb), ni: new Int32Array(ni), tv, tf, tm, ta, tk, td, alb: G.alb, uvs: G.uvs, masks, tris: N };
  }

  // ------------------------------------------------------------------ worker: traversal, light, sampling
  function workerMain() {
    let S = null;
    const st = new Int32Array(512);
    let hT = 0, hI = -1, hBack = false, hU = 0, hV = 0;
    function trace(B, ox, oy, oz, dx, dy, dz, tmax, shadow) {
      const nb = B.nb, ni = B.ni, tv = B.tv, tf = B.tf, ta = B.ta;
      const ix = 1 / dx, iy = 1 / dy, iz = 1 / dz;
      let sp = 0; st[sp++] = 0; hT = tmax; hI = -1;
      while (sp > 0) {
        const n = st[--sp], o = n * 6;
        let t0 = (nb[o] - ox) * ix, t1 = (nb[o + 3] - ox) * ix; if (t0 > t1) { const q = t0; t0 = t1; t1 = q; }
        let u0 = (nb[o + 1] - oy) * iy, u1 = (nb[o + 4] - oy) * iy; if (u0 > u1) { const q = u0; u0 = u1; u1 = q; }
        if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1;
        let w0 = (nb[o + 2] - oz) * iz, w1 = (nb[o + 5] - oz) * iz; if (w0 > w1) { const q = w0; w0 = w1; w1 = q; }
        if (w0 > t0) t0 = w0; if (w1 < t1) t1 = w1;
        if (!(t1 >= t0) || t1 < 0 || t0 > hT) continue;
        const cnt = ni[n * 2 + 1];
        if (cnt === 0) { st[sp++] = ni[n * 2]; st[sp++] = n + 1; continue; }
        const first = ni[n * 2];
        for (let k = first; k < first + cnt; k++) {
          const f = tf[k]; if ((f & 1) && !shadow) continue;
          const b = k * 9, e1x = tv[b + 3], e1y = tv[b + 4], e1z = tv[b + 5], e2x = tv[b + 6], e2y = tv[b + 7], e2z = tv[b + 8];
          const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
          const det = e1x * px + e1y * py + e1z * pz; if (det > -1e-14 && det < 1e-14) continue;
          const inv = 1 / det, sx = ox - tv[b], sy = oy - tv[b + 1], sz = oz - tv[b + 2];
          const u = (sx * px + sy * py + sz * pz) * inv; if (u < 0 || u > 1) continue;
          const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
          const v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
          const t = (e2x * qx + e2y * qy + e2z * qz) * inv; if (t <= 1e-5 || t >= hT) continue;
          if ((f & 8) && det < 0) continue; // the back of a layer: the layer facing this way lies in the same place
          if (f & 4) { // alpha-tested (leaves): look up the cut-out
            const a = ta[k] * 7, U = B.uvs, w = 1 - u - v, mu = U[a] * w + U[a + 2] * u + U[a + 4] * v, mv = U[a + 1] * w + U[a + 3] * u + U[a + 5] * v, M = B.masks[U[a + 6]];
            let x = Math.floor((mu - Math.floor(mu)) * M.w), y = Math.floor((mv - Math.floor(mv)) * M.h); if (M.flip) y = M.h - 1 - y;
            if (M.m[Math.min(M.h - 1, y) * M.w + Math.min(M.w - 1, x)] < 128) continue;
          }
          hT = t; hI = k; hBack = det < 0; hU = u; hV = v;
          if (shadow) return true;
        }
      }
      return hI >= 0;
    }
    let rs = 1;
    const rnd = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 4294967296; };
    const seed = (i) => { rs = (Math.imul(i + 1, 0x9e3779b1) ^ 0x85ebca6b) | 1; for (let k = 0; k < 4; k++) rnd(); };
    let bx = 0, by = 0, bz = 0, tx = 0, ty = 0, tz = 0;
    function basis(nx, ny, nz) {
      if (Math.abs(nz) < 0.9) { tx = -ny; ty = nx; tz = 0; } else { tx = 0; ty = -nz; tz = ny; }
      const l = Math.hypot(tx, ty, tz); tx /= l; ty /= l; tz /= l; bx = ny * tz - nz * ty; by = nz * tx - nx * tz; bz = nx * ty - ny * tx;
    }
    const R2a = 0.7548776662466927, R2b = 0.5698402909980532;
    // direction and distance from p to a sample of light L (u1, u2 in [0,1)); returns the light's attenuation
    // (cone, falloff, rect form factor) and leaves the direction in lx, ly, lz
    let lx = 0, ly = 0, lz = 0, ldist = 0;
    function sampleLight(L, px, py, pz, u1, u2) {
      if (L.type === 'dir') {
        const a = Math.sqrt(u1) * L.r, ph = u2 * 6.2831853, cp = Math.cos(ph) * a, sp = Math.sin(ph) * a;
        lx = L.d[0] + L.u[0] * cp + L.w[0] * sp; ly = L.d[1] + L.u[1] * cp + L.w[1] * sp; lz = L.d[2] + L.u[2] * cp + L.w[2] * sp;
        const l = Math.hypot(lx, ly, lz); lx /= l; ly /= l; lz /= l; ldist = 1e4;
        // outside the box its shadow map covers, the page has no shadow from this light: nothing to trace (ldist 0)
        const B = L.box;
        if (B) {
          const m = B.m, x = m[0] * px + m[4] * py + m[8] * pz + m[12], y = m[1] * px + m[5] * py + m[9] * pz + m[13], z = m[2] * px + m[6] * py + m[10] * pz + m[14];
          if (x < B.l || x > B.r || y < B.b || y > B.t || -z > B.f) ldist = 0;
        }
        return 1;
      }
      let qx = L.p[0], qy = L.p[1], qz = L.p[2];
      if (L.type === 'rect') { const a = u1 * 2 - 1, b = u2 * 2 - 1; qx += L.hw[0] * a + L.hh[0] * b; qy += L.hw[1] * a + L.hh[1] * b; qz += L.hw[2] * a + L.hh[2] * b; }
      else if (L.r > 0) { const a = Math.sqrt(u1) * L.r, ph = u2 * 6.2831853; qx += Math.cos(ph) * a; qz += Math.sin(ph) * a; }
      lx = qx - px; ly = qy - py; lz = qz - pz; ldist = Math.hypot(lx, ly, lz); lx /= ldist; ly /= ldist; lz /= ldist;
      if (L.type === 'rect') { const cl = -(lx * L.n[0] + ly * L.n[1] + lz * L.n[2]); return cl <= 0 ? 0 : cl * L.area / (Math.PI * ldist * ldist); }
      let att = 1;
      if (L.dist > 0 && L.decay > 0) { const f = 1 - ldist / L.dist; if (f <= 0) return 0; att = Math.pow(f, L.decay); }
      if (L.type === 'spot') { const c = -(lx * L.d[0] + ly * L.d[1] + lz * L.d[2]); if (c <= L.cone) return 0; const t = Math.min(1, (c - L.cone) / Math.max(1e-6, L.pen - L.cone)); att *= t * t * (3 - 2 * t); }
      return att;
    }
    // irradiance from one light group at a point (one sample per light), for the light that a bounce picks up
    const E = new Float32Array(3);
    function lightE(B, group, px, py, pz, nx, ny, nz) {
      E[0] = E[1] = E[2] = 0;
      for (const L of S.lights[group]) {
        const att = sampleLight(L, px, py, pz, rnd(), rnd()); if (att <= 0) continue;
        const cs = lx * nx + ly * ny + lz * nz; if (cs <= 0) continue;
        if (ldist > 0 && trace(B, px + nx * 4e-4, py + ny * 4e-4, pz + nz * 4e-4, lx, ly, lz, ldist - 1e-3, true)) continue;
        const k = cs * att; E[0] += L.c[0] * k; E[1] += L.c[1] * k; E[2] += L.c[2] * k;
      }
    }
    // second bounce: first-bounce light stored on the hit triangle (atlas texel or interpolated vertices)
    function cached(B, k, u, v, g) {
      E[0] = E[1] = E[2] = 0;
      const C = S.cache, kind = B.tk[k]; if (!C || !kind) return false;
      const d = B.td, o = k * 10, w = 1 - u - v;
      if (kind === 1) {
        let x = d[o] * w + d[o + 2] * u + d[o + 4] * v, y = d[o + 1] * w + d[o + 3] * u + d[o + 5] * v;
        x = Math.min(Math.max(x, d[o + 6] + 0.5), d[o + 8] - 0.5); y = Math.min(Math.max(y, d[o + 7] + 0.5), d[o + 9] - 0.5);
        const i = (Math.floor(y) * C.gw + Math.floor(x)) * 3, A = C[g];
        E[0] = A[i]; E[1] = A[i + 1]; E[2] = A[i + 2];
      } else {
        const A = C['v' + g], a = d[o] * 3, b = d[o + 1] * 3, c = d[o + 2] * 3;
        for (let q = 0; q < 3; q++) E[q] = A[a + q] * w + A[b + q] * u + A[c + q] * v;
      }
      return true;
    }
    // radiance leaving the first surface a ray hits, per group: albedo * (direct, or stored first bounce)
    const Lo = new Float32Array(9);
    function shade(dx, dy, dz, ox, oy, oz, open, second) {
      Lo.fill(0);
      const B = open ? S.open : S.near;
      if (!trace(B, ox, oy, oz, dx, dy, dz, 1e4, false)) return 0;
      const k = hI, b = k * 9, f = B.tf[k], u = hU, v = hV;
      let nx = B.tv[b + 4] * B.tv[b + 8] - B.tv[b + 5] * B.tv[b + 7], ny = B.tv[b + 5] * B.tv[b + 6] - B.tv[b + 3] * B.tv[b + 8], nz = B.tv[b + 3] * B.tv[b + 7] - B.tv[b + 4] * B.tv[b + 6];
      const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      if (hBack) { if (!(f & 2)) return -1; nx = -nx; ny = -ny; nz = -nz; }
      const px = ox + dx * hT, py = oy + dy * hT, pz = oz + dz * hT, m = B.tm[k] * 3, A = B.alb;
      for (const g of open ? ['F'] : ['K', 'M']) {
        const o = g === 'K' ? 0 : g === 'M' ? 3 : 6;
        if (second) { if (!cached(B, k, u, v, g)) continue; } else lightE(B, g, px, py, pz, nx, ny, nz);
        Lo[o] = A[m] * E[0]; Lo[o + 1] = A[m + 1] * E[1]; Lo[o + 2] = A[m + 2] * E[2];
      }
      return 1;
    }
    function hemiDir(nx, ny, nz, u1, u2) { const rr = Math.sqrt(u1), ph = u2 * 6.2831853, cz = Math.sqrt(1 - u1), c = Math.cos(ph) * rr, s = Math.sin(ph) * rr; lx = tx * c + bx * s + nx * cz; ly = ty * c + by * s + ny * cz; lz = tz * c + bz * s + nz * cz; }
    onmessage = (ev) => {
      const j = ev.data;
      if (j.type === 'init') {
        S = { stat: j.stat, open: j.open, shut: j.shut, near: j.stat, inside: j.inside, lights: j.lights, cache: null };
        for (const g of Object.values(S.lights)) for (const L of g) if (L.type === 'dir') { basis(L.d[0], L.d[1], L.d[2]); L.u = [tx, ty, tz]; L.w = [bx, by, bz]; }
        postMessage({ id: j.id }); return;
      }
      if (j.type === 'cache') { S.cache = j.cache; postMessage({ id: j.id }); return; }
      const P = j.pts, n = P.length / 6, res = new Float32Array(n * j.stride);
      for (let i = 0; i < n; i++) {
        seed(j.base + i);
        const ox = P[i * 6], oy = P[i * 6 + 1], oz = P[i * 6 + 2], nx = P[i * 6 + 3], ny = P[i * 6 + 4], nz = P[i * 6 + 5];
        const r1 = rnd(), r2 = rnd(), o = i * j.stride;
        // occlusion and lamp/window bounce see the door closed, except inside the fridge, which is only shown open
        const fi = S.inside; S.near = fi && ox > fi.min[0] && ox < fi.max[0] && oy > fi.min[1] && oy < fi.max[1] && oz > fi.min[2] && oz < fi.max[2] ? S.stat : S.shut;
        if (j.type === 'direct') {
          // lamp: soft shadow x cone x falloff, no cosine (the page applies the lamp with the real normal)
          const K = S.lights.K[0]; let k = 0;
          for (let s = 0; s < j.NK; s++) {
            const att = sampleLight(K, ox, oy, oz, (r1 + s * R2a) % 1, (r2 + s * R2b) % 1); if (att <= 0) continue;
            if (lx * nx + ly * ny + lz * nz <= -0.05) continue; // behind the surface: the page's cosine is zero there anyway
            if (!trace(S.stat, ox, oy, oz, lx, ly, lz, ldist - 1e-3, true)) k += att;
          }
          res[o] = k / j.NK;
          // window: soft shadow only
          const M = S.lights.M[0]; let m = 0;
          for (let s = 0; s < j.NM; s++) {
            sampleLight(M, ox, oy, oz, (r1 + s * R2a) % 1, (r2 + s * R2b) % 1);
            if (lx * nx + ly * ny + lz * nz <= -0.05) continue;
            if (ldist <= 0 || !trace(S.stat, ox, oy, oz, lx, ly, lz, ldist, true)) m++;
          }
          res[o + 1] = m / j.NM;
          // fridge lights with the door open: irradiance (luminance)
          let fy = 0;
          for (const L of S.lights.F) for (let s = 0; s < j.NF; s++) {
            const att = sampleLight(L, ox, oy, oz, (r1 + s * R2a) % 1, (r2 + s * R2b) % 1); if (att <= 0) break; // out of reach (spot cone, range): no sample of this light gets here
            const cs = lx * nx + ly * ny + lz * nz; if (cs <= 0) continue;
            if (!trace(S.open, ox, oy, oz, lx, ly, lz, ldist - 1e-3, true)) fy += (0.2126 * L.c[0] + 0.7152 * L.c[1] + 0.0722 * L.c[2]) * cs * att / j.NF;
          }
          res[o + 2] = fy;
          // occlusion, and how many rays start inside a solid (texels under the cabinets, inside walls ...)
          basis(nx, ny, nz); let occ = 0, back = 0, cnt = 0;
          for (let s = 0; s < j.NAO; s++) {
            hemiDir(nx, ny, nz, (r1 + s * R2a) % 1, (r2 + s * R2b) % 1);
            if (trace(S.near, ox, oy, oz, lx, ly, lz, j.R, false)) { const q = hT / j.R; occ += 1 - q * q; if (hBack && !(S.near.tf[hI] & 2)) back++; }
            cnt++;
            if (s === 63 && occ === 0) break; // open space: nothing within reach
          }
          res[o + 3] = 1 - occ / cnt; res[o + 4] = back / cnt;
        } else if (j.type === 'gi') {
          // cosine-weighted hemisphere: the mean incoming radiance is the irradiance (in the page's units)
          basis(nx, ny, nz); let inside = 0;
          for (const open of [false, true]) {
            const Nn = open ? j.Nf : j.N; if (!Nn) continue;
            for (let s = 0; s < Nn; s++) {
              hemiDir(nx, ny, nz, (r1 + s * R2a) % 1, (r2 + s * R2b) % 1);
              const h = shade(lx, ly, lz, ox, oy, oz, open, j.second);
              if (h < 0 && !open) inside++;
              if (h > 0) {
                if (open) { res[o + 6] += Lo[6] / Nn; res[o + 7] += Lo[7] / Nn; res[o + 8] += Lo[8] / Nn; } else for (let c = 0; c < 6; c++) res[o + c] += Lo[c] / Nn;
                // where the light comes from: the brightness-weighted mean direction (all three groups together)
                let w = 0; for (let c = open ? 6 : 0; c < (open ? 9 : 6); c++) w += Lo[c]; w /= Nn;
                res[o + 10] += lx * w; res[o + 11] += ly * w; res[o + 12] += lz * w; res[o + 13] += w;
              }
            }
          }
          res[o + 9] = j.N ? inside / j.N : 0;
        } else if (j.type === 'probe') {
          // uniform sphere, projected to L1: E(n) = mean(L) + 2 mean(L w) . n
          let inside = 0;
          for (const open of [false, true]) {
            const Nn = open ? j.Nf : j.N;
            for (let s = 0; s < Nn; s++) {
              const u1 = (r1 + s * R2a) % 1, u2 = (r2 + s * R2b) % 1, dz = 1 - 2 * u1, rr = Math.sqrt(Math.max(0, 1 - dz * dz)), ph = u2 * 6.2831853, dx = rr * Math.cos(ph), dy = rr * Math.sin(ph);
              for (const second of [false, true]) {
                if (second && !S.cache) continue;
                const h = shade(dx, dy, dz, ox, oy, oz, open, second);
                if (h < 0 && !open && !second) inside++;
                if (h <= 0) continue;
                for (const g of open ? [2] : [0, 1]) for (let c = 0; c < 3; c++) {
                  const L = Lo[g * 3 + c] / Nn, b = o + g * 12 + c * 4;
                  res[b] += L; res[b + 1] += 2 * L * dx; res[b + 2] += 2 * L * dy; res[b + 3] += 2 * L * dz;
                }
              }
            }
          }
          res[o + 36] = inside / j.N;
        }
      }
      postMessage({ id: j.id, res }, [res.buffer]);
    };
  }

  // ------------------------------------------------------------------ worker pool
  const NW = Math.max(1, Math.min(16, navigator.hardwareConcurrency || 4));
  const url = URL.createObjectURL(new Blob(['(' + workerMain.toString() + ')();'], { type: 'text/javascript' }));
  const workers = Array.from({ length: NW }, () => new Worker(url));
  let jid = 0;
  const call = (w, msg) => new Promise((res) => { const id = ++jid; const h = (e) => { if (e.data.id === id) { w.removeEventListener('message', h); res(e.data); } }; w.addEventListener('message', h); w.postMessage(Object.assign(msg, { id })); });
  async function runJob(label, type, pts, stride, extra, chunk) {
    const n = pts.length / 6, out = new Float32Array(n * stride), t0 = performance.now();
    let next = 0, done = 0, lastLog = performance.now();
    await Promise.all(workers.map(async (w) => {
      while (next < n) {
        const a = next, b = Math.min(n, a + chunk); next = b;
        const r = await call(w, Object.assign({ type, stride, base: a, pts: pts.slice(a * 6, b * 6) }, extra));
        out.set(r.res, a * stride); done += b - a;
        if (performance.now() - lastLog > 20000) { lastLog = performance.now(); const el = (performance.now() - t0) / 1000; log(`${label}: ${Math.round(done / n * 100)} % (${el.toFixed(0)} s, ~${(el / done * (n - done)).toFixed(0)} s left)`); }
      }
    }));
    log(`${label}: ${n} points in ${((performance.now() - t0) / 1000).toFixed(0)} s`);
    return out;
  }
  const concat = (a, b) => { const o = new Float32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };

  // ------------------------------------------------------------------ helpers on the atlas
  // fill texels that have no valid value from valid neighbours of the same chart (breadth first)
  function dilate(data, ch, valid, cmap, w, h) {
    const v = Uint8Array.from(valid); let front = [];
    const nbr = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
    for (let i = 0; i < w * h; i++) if (!v[i] && cmap[i] >= 0) front.push(i);
    for (let it = 0; it < 4096 && front.length; it++) {
      const next = [], set = [];
      for (const i of front) {
        const x = i % w, y = (i / w) | 0; let n = 0; const acc = new Float32Array(ch);
        for (const [dx, dy] of nbr) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (!v[j] || cmap[j] !== cmap[i]) continue; for (let c = 0; c < ch; c++) acc[c] += data[j * ch + c]; n++; }
        if (n) { for (let c = 0; c < ch; c++) data[i * ch + c] = acc[c] / n; set.push(i); } else next.push(i);
      }
      if (!set.length) break;
      set.forEach((i) => { v[i] = 1; }); front = next;
    }
  }
  // gentle blur among valid texels of the same chart (indirect light is smooth: removes the last sampling noise)
  function blur(data, ch, valid, cmap, w, h, r) {
    const src = Float32Array.from(data);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (!valid[i]) continue;
      let ws = 0; const acc = new Float32Array(ch);
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (!valid[j] || cmap[j] !== cmap[i]) continue; const wt = Math.exp(-(dx * dx + dy * dy) / (r * r + 0.5)); for (let c = 0; c < ch; c++) acc[c] += src[j * ch + c] * wt; ws += wt; }
      for (let c = 0; c < ch; c++) data[i * ch + c] = acc[c] / ws;
    }
  }

  // ------------------------------------------------------------------ light groups, in world space
  function lightGroups() {
    const ONE = [1, 1, 1]; // the page multiplies with the lamp's and the window's current colour
    const K = [Object.assign({}, lights.key, { c: ONE })];
    const M = [{ type: 'dir', d: lights.moonDir, r: lights.moonR, c: ONE, box: lights.moonBox || null }];
    return { K, M, F: lights.fridge };
  }

  // ------------------------------------------------------------------ the whole bake
  async function run() {
    const t0 = performance.now();
    log(`Atlas ${AW}×${AH} (${charts.length} charts, ${dens.toFixed(0)} px/m), ${lmItems.length} surface meshes, ${vxItems.length} per-vertex meshes (${nVx} vertices)`);
    await nextFrame();
    const stat = buildBVH(collect(null)), open = buildBVH(collect(door)), shut = buildBVH(collect(doorShut));
    log(`Triangles: ${stat.tris} (door closed), ${open.tris} (door open), ${NW} workers`);
    await Promise.all(workers.map((w) => call(w, { type: 'init', stat, open, shut, inside: fridgeInside, lights: lightGroups() })));
    const entries = {}, meta = { rays, tris: stat.tris, atlas: [AW, AH], density: dens, meshes: items.map((it) => ({ mode: it.mode, verts: it.verts, tris: it.tris })), probe: { min: PROBE.min.toArray(), max: PROBE.max.toArray(), dim: PROBE.dim } };

    // 1) direct light and occlusion: every texel of the atlas, every vertex
    const D = await runJob('Direct light and occlusion', 'direct', concat(fullPts, vxPts), 5, { NK: rays.k, NM: rays.m, NF: rays.f, NAO: rays.ao, R: rays.aoRange }, 512);
    // 2) indirect light, first bounce: half-resolution texels and vertices
    const giPts = concat(Float32Array.from(halfPts), vxPts), GIS = 14; // per point: K, M, F (rgb), inside, direction sum (xyz, weight)
    const G1 = await runJob('Indirect light', 'gi', giPts, GIS, { N: rays.gi, Nf: rays.gif, second: false }, 64);
    const hmap = new Int32Array(GW * GH).fill(-1); charts.forEach((c, ci) => { for (let y = c.y0 / 2; y < (c.y0 + c.h) / 2; y++) hmap.fill(ci, y * GW + c.x0 / 2, y * GW + (c.x0 + c.w) / 2); });
    const split = (R, smooth) => {
      const A = {}, valid = new Uint8Array(GW * GH);
      ['K', 'M', 'F'].forEach((g) => { A[g] = new Float32Array(GW * GH * 3); A['v' + g] = new Float32Array(nVx * 3); });
      A.D = new Float32Array(GW * GH * 4);
      halfIdx.forEach((hi, k) => { const r = k * GIS; valid[hi] = R[r + 9] < 0.3 ? 1 : 0; for (let c = 0; c < 3; c++) { A.K[hi * 3 + c] = R[r + c]; A.M[hi * 3 + c] = R[r + 3 + c]; A.F[hi * 3 + c] = R[r + 6 + c]; } for (let c = 0; c < 4; c++) A.D[hi * 4 + c] = R[r + 10 + c]; });
      for (let v = 0; v < nVx; v++) { const k = (nHalf + v) * GIS; for (let c = 0; c < 3; c++) { A.vK[v * 3 + c] = R[k + c]; A.vM[v * 3 + c] = R[k + 3 + c]; A.vF[v * 3 + c] = R[k + 6 + c]; } }
      ['K', 'M', 'F'].forEach((g) => { blur(A[g], 3, valid, hmap, GW, GH, smooth); dilate(A[g], 3, valid, hmap, GW, GH); });
      blur(A.D, 4, valid, hmap, GW, GH, smooth + 1); dilate(A.D, 4, valid, hmap, GW, GH);
      return A;
    };
    const first = split(G1, 1);
    // 3) second bounce: rays that land on a baked surface pick up its first-bounce light
    const cache = { gw: GW, gh: GH, K: first.K, M: first.M, F: first.F, vK: first.vK, vM: first.vM, vF: first.vF };
    await Promise.all(workers.map((w) => call(w, { type: 'cache', cache })));
    const G2 = await runJob('Second bounce', 'gi', giPts, GIS, { N: rays.gi2, Nf: rays.gi2 >> 1, second: true }, 128);
    const second = split(G2, 2);
    ['K', 'M', 'F', 'vK', 'vM', 'vF', 'D'].forEach((g) => { for (let i = 0; i < first[g].length; i++) first[g][i] += second[g][i]; });
    // 4) probes for the things that move
    {
      const [gx, gy, gz] = PROBE.dim, n = gx * gy * gz, pts = new Float32Array(n * 6);
      for (let z = 0; z < gz; z++) for (let y = 0; y < gy; y++) for (let x = 0; x < gx; x++) {
        const i = (z * gy + y) * gx + x;
        pts[i * 6] = PROBE.min.x + (PROBE.max.x - PROBE.min.x) * x / (gx - 1); pts[i * 6 + 1] = PROBE.min.y + (PROBE.max.y - PROBE.min.y) * y / (gy - 1); pts[i * 6 + 2] = PROBE.min.z + (PROBE.max.z - PROBE.min.z) * z / (gz - 1);
      }
      const r = await runJob('Light probes', 'probe', pts, 37, { N: rays.probe, Nf: rays.probe >> 1 }, 8);
      const valid = new Uint8Array(n); for (let i = 0; i < n; i++) valid[i] = r[i * 37 + 36] < 0.1 ? 1 : 0;
      const data = new Float32Array(n * 36); for (let i = 0; i < n; i++) data.set(r.subarray(i * 37, i * 37 + 36), i * 36);
      for (let it = 0; it < 32; it++) {
        const nv = Uint8Array.from(valid); let ch = 0;
        for (let z = 0; z < gz; z++) for (let y = 0; y < gy; y++) for (let x = 0; x < gx; x++) {
          const i = (z * gy + y) * gx + x; if (valid[i]) continue;
          const acc = new Float32Array(36); let c = 0;
          for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) { const X = x + dx, Y = y + dy, Z = z + dz; if (X < 0 || Y < 0 || Z < 0 || X >= gx || Y >= gy || Z >= gz) continue; const j = (Z * gy + Y) * gx + X; if (!valid[j]) continue; for (let k = 0; k < 36; k++) acc[k] += data[j * 36 + k]; c++; }
          if (c) { for (let k = 0; k < 36; k++) data[i * 36 + k] = acc[k] / c; nv[i] = 1; ch++; }
        }
        valid.set(nv); if (!ch) break;
      }
      ['PK', 'PM', 'PF'].forEach((k, g) => { const a = new Float32Array(n * 12); for (let i = 0; i < n; i++) a.set(data.subarray(i * 36 + g * 12, i * 36 + g * 12 + 12), i * 12); entries[k] = { w: n, h: 1, type: 'f32', data: a }; });
    }
    workers.forEach((w) => w.terminate()); URL.revokeObjectURL(url);

    // 5) files. 8 bit, square-root encoded (finer steps in the dark), scaled by the maxima in meta
    const full = { K: new Float32Array(N), M: new Float32Array(N), F: new Float32Array(N), AO: new Float32Array(N) }, fvalid = new Uint8Array(N);
    fullIdx.forEach((i, k) => { full.K[i] = D[k * 5]; full.M[i] = D[k * 5 + 1]; full.F[i] = D[k * 5 + 2]; full.AO[i] = D[k * 5 + 3]; fvalid[i] = D[k * 5 + 4] < 0.3 ? 1 : 0; });
    Object.values(full).forEach((a) => dilate(a, 1, fvalid, chartOf, AW, AH));
    let FS = 1e-6; for (let i = 0; i < nFull + nVx; i++) FS = Math.max(FS, D[i * 5 + 2]);
    const GS = ['K', 'M', 'F'].map((g) => { let m = 1e-6; for (const a of [first[g], first['v' + g]]) for (let i = 0; i < a.length; i++) m = Math.max(m, a[i]); return m; });
    let ds = 7;
    const dither = () => { ds ^= ds << 13; ds ^= ds >>> 17; ds ^= ds << 5; return ((ds >>> 0) / 4294967296 - 0.5) / 255; };
    const q8 = (x) => Math.max(0, Math.min(255, Math.round((x + dither()) * 255)));
    const sq = (x, s) => Math.sqrt(Math.max(0, Math.min(1, x / s)));
    const V = new Uint8Array(N * 4);
    for (let i = 0; i < N; i++) { if (chartOf[i] < 0) continue; V[i * 4] = q8(sq(full.K[i], 1)); V[i * 4 + 1] = q8(sq(full.M[i], 1)); V[i * 4 + 2] = q8(full.AO[i]); V[i * 4 + 3] = q8(sq(full.F[i], FS)); }
    entries['LM:V'] = { w: AW, h: AH, type: 'rgba8', data: V };
    const Gt = new Uint8Array(GW * GH * 3 * 4);
    // alpha of the three rows: the mean direction of the indirect light (x, y, z; length 0 = from everywhere,
    // 1 = from one direction), so normal maps respond to it. The page reads it only with meta.giDir
    const Dn = first.D, dirOf = (i, c) => (Dn[i * 4 + 3] > 1e-9 ? Dn[i * 4 + c] / Dn[i * 4 + 3] : 0);
    ['K', 'M', 'F'].forEach((g, k) => { const A = first[g]; for (let i = 0; i < GW * GH; i++) { const o = (k * GW * GH + i) * 4; for (let c = 0; c < 3; c++) Gt[o + c] = q8(sq(A[i * 3 + c], GS[k])); Gt[o + 3] = q8(dirOf(i, k) * 0.5 + 0.5); } });
    entries['LM:G'] = { w: GW, h: GH * 3, type: 'rgba8', data: Gt };
    lmItems.forEach((it) => {
      const i = it.id;
      entries[`M${i}:remap`] = { w: it.remap.length, h: 1, type: 'u32', data: it.remap };
      entries[`M${i}:index`] = { w: it.newIndex.length, h: 1, type: 'u32', data: it.newIndex };
      entries[`M${i}:uv`] = { w: it.remap.length, h: 1, type: 'f32', data: it.uv2 };
      entries[`M${i}:rect`] = { w: it.remap.length, h: 1, type: 'f32', data: it.rect };
    });
    vxItems.forEach((it, k) => {
      const n = it.verts, b = vxBase[k], v8 = new Uint8Array(n * 4), g8 = new Uint8Array(n * 12);
      for (let v = 0; v < n; v++) {
        const d = (nFull + b + v) * 5;
        v8[v * 4] = q8(sq(D[d], 1)); v8[v * 4 + 1] = q8(sq(D[d + 1], 1)); v8[v * 4 + 2] = q8(D[d + 3]); v8[v * 4 + 3] = q8(sq(D[d + 2], FS));
        ['vK', 'vM', 'vF'].forEach((g, gi) => { for (let c = 0; c < 3; c++) g8[(gi * n + v) * 4 + c] = q8(sq(first[g][(b + v) * 3 + c], GS[gi])); g8[(gi * n + v) * 4 + 3] = 255; });
      }
      entries[`M${it.id}:V`] = { w: n, h: 1, type: 'u8', data: v8 };
      entries[`M${it.id}:G`] = { w: n * 3, h: 1, type: 'u8', data: g8 };
    });
    Object.assign(meta, { FS, GS, giDir: true, seconds: Math.round((performance.now() - t0) / 1000) });
    return { entries, meta };
  }
  return { run };
};
// float RGBA -> RGBE bytes (Ward): shared exponent, 8-bit mantissas; the page decodes on the GPU
window.FrugioBakeTracer.rgbe = (f) => {
  const n = f.length / 4, o = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const r = Math.max(0, f[i * 4]), g = Math.max(0, f[i * 4 + 1]), b = Math.max(0, f[i * 4 + 2]), m = Math.max(r, g, b);
    if (!(m > 1e-32) || !isFinite(m)) continue;
    const e = Math.floor(Math.log2(m)) + 1, s = 256 / Math.pow(2, e);
    o[i * 4] = Math.min(255, Math.floor(r * s)); o[i * 4 + 1] = Math.min(255, Math.floor(g * s)); o[i * 4 + 2] = Math.min(255, Math.floor(b * s)); o[i * 4 + 3] = Math.max(0, Math.min(255, e + 128));
  }
  return o;
};
