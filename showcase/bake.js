// Frugio showcase: offline bake tools. Loaded only when the page runs with ?bake=1 (scripts/showcase-bake.cjs).
// Path traces, on the CPU in web workers, what a GPU frame cannot afford:
//   - indirect light on the baked surfaces (two bounces), per light group so the page can re-colour it:
//     K the ceiling lamp, M the window (moon by night, sun by day), F the fridge lights (door open)
//   - ambient occlusion on the baked surfaces
//   - a grid of light probes (L1 spherical harmonics) for everything else, same three groups
// and turns the GPU's direct-light bake (world.js, bakeLighting) into the files the page loads.
// Units follow three.js legacy lights: a white surface lit with irradiance E reflects E (E = cos * colour *
// intensity * attenuation), so the page adds E * albedo.
window.FrugioBakeTracer = function (api) {
  'use strict';
  const { T, scene, log, nextFrame, pivot, gobo, fx, hide, PROBE, surfaces, lights, rays } = api;
  const V3 = T.Vector3;

  // ------------------------------------------------------------------ scene -> triangles
  // Everything static and opaque that the camera can see. Moving things (products, phone, dish ...) are left out:
  // they get their light from the probes at runtime. The window gobo only blocks light (no surface to bounce off).
  const hideSet = new Set(hide), fxSet = new Set(fx);
  const albedoCache = new Map();
  const srgb = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const meanOf = (tex) => {
    const img = tex && tex.image; if (!img || !(img.width > 0)) return [1, 1, 1];
    const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d');
    try { g.drawImage(img, 0, 0, 16, 16); } catch (e) { return [1, 1, 1]; }
    const d = g.getImageData(0, 0, 16, 16).data, s = [0, 0, 0], lin = tex.encoding === T.sRGBEncoding;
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
  function albedo(m, geo) {
    const key = m.uuid + (geo.attributes.color ? geo.uuid : '');
    if (albedoCache.has(key)) return albedoCache.get(key);
    const base = [m.color.r, m.color.g, m.color.b], mm = meanOf(m.map);
    let vc = [1, 1, 1];
    if (geo.attributes.color && m.vertexColors) { const a = geo.attributes.color; vc = [0, 0, 0]; for (let i = 0; i < a.count; i++) { vc[0] += a.getX(i); vc[1] += a.getY(i); vc[2] += a.getZ(i); } vc = vc.map((x) => x / a.count); }
    const r = base.map((x, k) => Math.min(0.95, x * mm[k] * vc[k]));
    albedoCache.set(key, r); return r;
  }
  function collect(doorOpen) {
    pivot.rotation.y = doorOpen ? -1.92 : 0; pivot.updateMatrix(); scene.updateMatrixWorld(true);
    const pos = [], uvs = [], flags = [], meshOf = [], alb = [], alphaOf = [], masks = [], maskIdx = new Map();
    const shown = (o) => { for (let q = o; q; q = q.parent) { if (!q.visible || hideSet.has(q) || fxSet.has(q)) return false; } return true; };
    const v = [new V3(), new V3(), new V3()], M = new T.Matrix4(), IM = new T.Matrix4();
    scene.traverse((o) => {
      if (!o.isMesh || !shown(o)) return;
      const isGobo = o === gobo;
      const geo = o.geometry, P = geo.attributes.position, idx = geo.index, UV = geo.attributes.uv;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const groups = Array.isArray(o.material) && geo.groups.length ? geo.groups : [{ start: 0, count: idx ? idx.count : P.count, materialIndex: 0 }];
      const n = o.isInstancedMesh ? o.count : 1;
      for (const gr of groups) {
        const m = mats[gr.materialIndex || 0]; if (!m) continue;
        let flag = 0;
        if (isGobo) flag = 1;
        else {
          if (m.visible === false || m.isShaderMaterial || m.isMeshBasicMaterial || m.isSpriteMaterial || m.isPointsMaterial || m.isLineBasicMaterial) continue;
          if ((m.transparent && !(m.alphaTest > 0)) || m.transmission > 0 || m.colorWrite === false) continue;
          if (m.side === T.DoubleSide) flag |= 2;
        }
        let mi = -1;
        if (!isGobo && m.alphaTest > 0 && UV && (m.alphaMap || m.map)) {
          const t = m.alphaMap || m.map, k = t.uuid + (m.alphaMap ? 'g' : 'a');
          if (!maskIdx.has(k)) { maskIdx.set(k, masks.length); masks.push(maskOf(t, m.alphaMap ? 1 : 3)); }
          mi = maskIdx.get(k); flag |= 4;
        }
        const a = isGobo ? [0, 0, 0] : albedo(m, geo), meshId = alb.length / 3; alb.push(...a);
        const end = Math.min(gr.start + gr.count, idx ? idx.count : P.count);
        for (let inst = 0; inst < n; inst++) {
          if (o.isInstancedMesh) { o.getMatrixAt(inst, IM); M.multiplyMatrices(o.matrixWorld, IM); } else M.copy(o.matrixWorld);
          for (let i = gr.start; i + 2 < end; i += 3) {
            const ii = [0, 1, 2].map((k) => (idx ? idx.getX(i + k) : i + k));
            ii.forEach((j, k) => v[k].fromBufferAttribute(P, j).applyMatrix4(M));
            pos.push(v[0].x, v[0].y, v[0].z, v[1].x, v[1].y, v[1].z, v[2].x, v[2].y, v[2].z);
            flags.push(flag); meshOf.push(meshId);
            if (flag & 4) { alphaOf.push(uvs.length / 7); ii.forEach((j) => uvs.push(UV.getX(j), UV.getY(j))); uvs.push(mi); } else alphaOf.push(-1);
          }
        }
      }
    });
    pivot.rotation.y = 0; pivot.updateMatrix(); scene.updateMatrixWorld(true);
    return { pos: new Float32Array(pos), flags: new Uint8Array(flags), meshOf: new Uint32Array(meshOf), alb: new Float32Array(alb), alphaOf: new Int32Array(alphaOf), uvs: new Float32Array(uvs), masks };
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
    const BINS = 16, bc = new Int32Array(BINS), bbb = new Float32Array(BINS * 6), la = new Float32Array(BINS), ra = new Float32Array(BINS);
    const area = (b, o) => { const x = b[o + 3] - b[o], y = b[o + 4] - b[o + 1], z = b[o + 5] - b[o + 2]; return x > 0 ? 2 * (x * y + y * z + z * x) : 0; };
    const stackN = [[0, N, -1]];
    while (stackN.length) {
      const [s, e, parentSlot] = stackN.pop();
      const node = ni.length / 2; if (parentSlot >= 0) ni[parentSlot] = node;
      let mnx = Infinity, mny = Infinity, mnz = Infinity, mxx = -Infinity, mxy = -Infinity, mxz = -Infinity, cmn = [Infinity, Infinity, Infinity], cmx = [-Infinity, -Infinity, -Infinity];
      for (let i = s; i < e; i++) { const t = order[i], o = t * 6; mnx = Math.min(mnx, bb[o]); mny = Math.min(mny, bb[o + 1]); mnz = Math.min(mnz, bb[o + 2]); mxx = Math.max(mxx, bb[o + 3]); mxy = Math.max(mxy, bb[o + 4]); mxz = Math.max(mxz, bb[o + 5]); for (let k = 0; k < 3; k++) { cmn[k] = Math.min(cmn[k], cx[t * 3 + k]); cmx[k] = Math.max(cmx[k], cx[t * 3 + k]); } }
      nb.push(mnx, mny, mnz, mxx, mxy, mxz); ni.push(0, 0);
      const cnt = e - s;
      let split = -1, axis = -1, best = Infinity;
      if (cnt > 4) {
        for (let k = 0; k < 3; k++) {
          const ext = cmx[k] - cmn[k]; if (ext < 1e-9) continue;
          bc.fill(0); for (let b = 0; b < BINS; b++) { bbb[b * 6] = bbb[b * 6 + 1] = bbb[b * 6 + 2] = Infinity; bbb[b * 6 + 3] = bbb[b * 6 + 4] = bbb[b * 6 + 5] = -Infinity; }
          for (let i = s; i < e; i++) { const t = order[i]; const b = Math.min(BINS - 1, Math.floor((cx[t * 3 + k] - cmn[k]) / ext * BINS)); bc[b]++; for (let j = 0; j < 3; j++) { bbb[b * 6 + j] = Math.min(bbb[b * 6 + j], bb[t * 6 + j]); bbb[b * 6 + 3 + j] = Math.max(bbb[b * 6 + 3 + j], bb[t * 6 + 3 + j]); } }
          const acc = new Float32Array(6); let c = 0;
          const reset = () => { acc[0] = acc[1] = acc[2] = Infinity; acc[3] = acc[4] = acc[5] = -Infinity; c = 0; };
          const add = (b) => { for (let j = 0; j < 3; j++) { acc[j] = Math.min(acc[j], bbb[b * 6 + j]); acc[3 + j] = Math.max(acc[3 + j], bbb[b * 6 + 3 + j]); } c += bc[b]; };
          const lc = new Int32Array(BINS);
          reset(); for (let b = 0; b < BINS - 1; b++) { add(b); la[b] = area(acc, 0); lc[b] = c; }
          reset(); for (let b = BINS - 1; b > 0; b--) { add(b); ra[b - 1] = area(acc, 0); if (b === 1) break; }
          for (let b = 0, rc = cnt; b < BINS - 1; b++) { rc = cnt - lc[b]; if (!lc[b] || !rc) continue; const cost = la[b] * lc[b] + ra[b] * rc; if (cost < best) { best = cost; axis = k; split = b; } }
        }
      }
      const leafCost = cnt * area(nb, node * 6);
      if (axis < 0 || (cnt <= 8 && best >= leafCost)) { ni[node * 2] = s; ni[node * 2 + 1] = cnt; continue; }
      const ext = cmx[axis] - cmn[axis];
      let i = s, j = e - 1;
      while (i <= j) { const b = Math.min(BINS - 1, Math.floor((cx[order[i] * 3 + axis] - cmn[axis]) / ext * BINS)); if (b <= split) i++; else { const t = order[i]; order[i] = order[j]; order[j] = t; j--; } }
      if (i === s || i === e) { ni[node * 2] = s; ni[node * 2 + 1] = cnt; continue; }
      // children: left = next node (depth first), right slot filled when it is created
      ni[node * 2 + 1] = 0;
      stackN.push([i, e, node * 2]); stackN.push([s, i, -2 - node]);
    }
    // fix-up: with depth-first creation the left child always follows its parent; ni[n*2] holds the right child
    // (written through parentSlot). Left children were pushed with a marker and need nothing.
    // reorder triangles into leaf order, store v0, e1, e2
    const tv = new Float32Array(N * 9), tf = new Uint8Array(N), tm = new Uint32Array(N), ta = new Int32Array(N);
    for (let k = 0; k < N; k++) {
      const t = order[k], o = t * 9;
      tv[k * 9] = P[o]; tv[k * 9 + 1] = P[o + 1]; tv[k * 9 + 2] = P[o + 2];
      for (let q = 0; q < 3; q++) { tv[k * 9 + 3 + q] = P[o + 3 + q] - P[o + q]; tv[k * 9 + 6 + q] = P[o + 6 + q] - P[o + q]; }
      tf[k] = G.flags[t]; tm[k] = G.meshOf[t]; ta[k] = G.alphaOf[t];
    }
    return { nb: new Float32Array(nb), ni: new Int32Array(ni), tv, tf, tm, ta, alb: G.alb, uvs: G.uvs, masks: G.masks, tris: N };
  }

  // ------------------------------------------------------------------ worker: traversal, light, sampling
  // (a plain function, turned into the worker's source with toString)
  function workerMain() {
    let S = null; // { closed, open, lights, cache }
    const st = new Int32Array(256);
    let hT = 0, hI = -1, hBack = false;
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
        if (t1 < t0 || t1 < 0 || t0 > hT) continue;
        const cnt = ni[n * 2 + 1];
        if (cnt === 0) { st[sp++] = ni[n * 2]; st[sp++] = n + 1; continue; }
        const first = ni[n * 2];
        for (let k = first; k < first + cnt; k++) {
          const f = tf[k]; if ((f & 1) && !shadow) continue;
          const b = k * 9, e1x = tv[b + 3], e1y = tv[b + 4], e1z = tv[b + 5], e2x = tv[b + 6], e2y = tv[b + 7], e2z = tv[b + 8];
          const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
          const det = e1x * px + e1y * py + e1z * pz; if (det > -1e-12 && det < 1e-12) continue;
          const inv = 1 / det, sx = ox - tv[b], sy = oy - tv[b + 1], sz = oz - tv[b + 2];
          const u = (sx * px + sy * py + sz * pz) * inv; if (u < 0 || u > 1) continue;
          const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
          const v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) continue;
          const t = (e2x * qx + e2y * qy + e2z * qz) * inv; if (t <= 1e-5 || t >= hT) continue;
          if (f & 4) { // alpha-tested (leaves, photos): look up the cut-out
            const a = ta[k] * 7, U = B.uvs, w = 1 - u - v, mu = U[a] * w + U[a + 2] * u + U[a + 4] * v, mv = U[a + 1] * w + U[a + 3] * u + U[a + 5] * v, M = B.masks[U[a + 6]];
            let x = Math.floor((mu - Math.floor(mu)) * M.w), y = Math.floor((mv - Math.floor(mv)) * M.h); if (M.flip) y = M.h - 1 - y;
            if (M.m[Math.min(M.h - 1, y) * M.w + Math.min(M.w - 1, x)] < 128) continue;
          }
          hT = t; hI = k; hBack = det < 0;
          if (shadow) return true;
        }
      }
      return hI >= 0;
    }
    // random numbers: xorshift per job, low-discrepancy (R2) directions with a random rotation per point
    let rs = 1;
    const rnd = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 4294967296; };
    const seed = (i) => { rs = (Math.imul(i + 1, 0x9e3779b1) ^ 0x85ebca6b) | 1; for (let k = 0; k < 4; k++) rnd(); };
    const out = new Float32Array(3); let bx = 0, by = 0, bz = 0, tx = 0, ty = 0, tz = 0;
    function basis(nx, ny, nz) {
      if (Math.abs(nz) < 0.9) { tx = -ny; ty = nx; tz = 0; } else { tx = 0; ty = -nz; tz = ny; }
      const l = Math.hypot(tx, ty, tz); tx /= l; ty /= l; tz /= l; bx = ny * tz - nz * ty; by = nz * tx - nx * tz; bz = nx * ty - ny * tx;
    }
    // irradiance at a hit point from one light group (shadow rays in the same geometry)
    const E = new Float32Array(3);
    function lightE(B, group, px, py, pz, nx, ny, nz) {
      E[0] = E[1] = E[2] = 0;
      for (const L of S.lights[group]) {
        let lx, ly, lz, dist, att = 1;
        if (L.type === 'dir') {
          const a = Math.sqrt(rnd()) * L.r, ph = rnd() * 6.2831853;
          const U = L.u, W = L.w, cp = Math.cos(ph) * a, sp = Math.sin(ph) * a; // frame fixed at init (the caller's tx/bx stay intact)
          lx = L.d[0] + U[0] * cp + W[0] * sp; ly = L.d[1] + U[1] * cp + W[1] * sp; lz = L.d[2] + U[2] * cp + W[2] * sp;
          const l = Math.hypot(lx, ly, lz); lx /= l; ly /= l; lz /= l; dist = 1e4;
        } else {
          let qx = L.p[0], qy = L.p[1], qz = L.p[2];
          if (L.type === 'rect') { const a = rnd() * 2 - 1, b = rnd() * 2 - 1; qx += L.hw[0] * a + L.hh[0] * b; qy += L.hw[1] * a + L.hh[1] * b; qz += L.hw[2] * a + L.hh[2] * b; }
          else if (L.r > 0) { const a = Math.sqrt(rnd()) * L.r, ph = rnd() * 6.2831853; qx += Math.cos(ph) * a; qz += Math.sin(ph) * a; }
          lx = qx - px; ly = qy - py; lz = qz - pz; dist = Math.hypot(lx, ly, lz); lx /= dist; ly /= dist; lz /= dist;
          if (L.type === 'rect') { const cl = -(lx * L.n[0] + ly * L.n[1] + lz * L.n[2]); if (cl <= 0) continue; att = cl * L.area / (Math.PI * dist * dist); }
          else {
            if (L.dist > 0 && L.decay > 0) { const f = 1 - dist / L.dist; if (f <= 0) continue; att = Math.pow(f, L.decay); }
            if (L.type === 'spot') { const c = -(lx * L.d[0] + ly * L.d[1] + lz * L.d[2]); if (c <= L.cone) continue; const t = Math.min(1, (c - L.cone) / Math.max(1e-6, L.pen - L.cone)); att *= t * t * (3 - 2 * t); }
          }
        }
        const cs = lx * nx + ly * ny + lz * nz; if (cs <= 0) continue;
        if (trace(B, px + nx * 4e-4, py + ny * 4e-4, pz + nz * 4e-4, lx, ly, lz, dist - 1e-3, true)) continue;
        const k = cs * att; E[0] += L.c[0] * k; E[1] += L.c[1] * k; E[2] += L.c[2] * k;
      }
    }
    // second bounce: irradiance already computed on the baked surfaces (first pass), looked up where a ray lands
    function cached(px, py, pz, nx, ny, nz, g) {
      E[0] = E[1] = E[2] = 0;
      if (!S.cache) return false;
      for (const s of S.cache) {
        if (Math.abs(px * s.n[0] + py * s.n[1] + pz * s.n[2] - s.d) > 0.004 || nx * s.n[0] + ny * s.n[1] + nz * s.n[2] < 0.95) continue;
        const u = ((px * s.ax[0] + py * s.ax[1] + pz * s.ax[2]) - s.box[0]) / s.box[2], v = ((px * s.ay[0] + py * s.ay[1] + pz * s.ay[2]) - s.box[1]) / s.box[3];
        if (u < 0 || u > 1 || v < 0 || v > 1) continue;
        const fx = Math.min(s.w - 1.001, Math.max(0, u * s.w - 0.5)), fy = Math.min(s.h - 1.001, Math.max(0, v * s.h - 0.5)), x0 = Math.floor(fx), y0 = Math.floor(fy), ax = fx - x0, ay = fy - y0;
        const M = s[g];
        for (let c = 0; c < 3; c++) {
          const i00 = (y0 * s.w + x0) * 3 + c, i10 = i00 + 3, i01 = i00 + s.w * 3, i11 = i01 + 3;
          E[c] = (M[i00] * (1 - ax) + M[i10] * ax) * (1 - ay) + (M[i01] * (1 - ax) + M[i11] * ax) * ay;
        }
        return true;
      }
      return false;
    }
    // radiance leaving the first surface along a ray, for each light group: albedo * (direct [+ cached indirect])
    const Lo = new Float32Array(9);
    function shade(dx, dy, dz, ox, oy, oz, open, second) {
      Lo.fill(0);
      const B = open ? S.open : S.closed;
      if (!trace(B, ox, oy, oz, dx, dy, dz, 1e4, false)) return 0; // nothing hit: dark room beyond
      const k = hI, b = k * 9, f = B.tf[k];
      let nx = B.tv[b + 4] * B.tv[b + 8] - B.tv[b + 5] * B.tv[b + 7], ny = B.tv[b + 5] * B.tv[b + 6] - B.tv[b + 3] * B.tv[b + 8], nz = B.tv[b + 3] * B.tv[b + 7] - B.tv[b + 4] * B.tv[b + 6];
      const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      if (hBack) { if (!(f & 2)) return -1; nx = -nx; ny = -ny; nz = -nz; } // inside a solid: no light, counts as "inside"
      const px = ox + dx * hT, py = oy + dy * hT, pz = oz + dz * hT, m = B.tm[k] * 3, A = B.alb;
      const groups = open ? ['F'] : ['K', 'M'];
      for (const g of groups) {
        const o = g === 'K' ? 0 : g === 'M' ? 3 : 6;
        if (second) { if (!cached(px, py, pz, nx, ny, nz, g)) continue; } else lightE(B, g, px, py, pz, nx, ny, nz);
        Lo[o] = A[m] * E[0]; Lo[o + 1] = A[m + 1] * E[1]; Lo[o + 2] = A[m + 2] * E[2];
      }
      return 1;
    }
    const R2a = 0.7548776662466927, R2b = 0.5698402909980532;
    onmessage = (ev) => {
      const j = ev.data;
      if (j.type === 'init') {
        S = { closed: j.closed, open: j.open, lights: j.lights, cache: null };
        for (const g of Object.values(S.lights)) for (const L of g) if (L.type === 'dir') { basis(L.d[0], L.d[1], L.d[2]); L.u = [tx, ty, tz]; L.w = [bx, by, bz]; }
        postMessage({ id: j.id }); return;
      }
      if (j.type === 'cache') { S.cache = j.cache; postMessage({ id: j.id }); return; }
      const P = j.pts, n = P.length / 6, res = new Float32Array(n * j.stride);
      for (let i = 0; i < n; i++) {
        seed(j.base + i);
        const ox = P[i * 6], oy = P[i * 6 + 1], oz = P[i * 6 + 2], nx = P[i * 6 + 3], ny = P[i * 6 + 4], nz = P[i * 6 + 5];
        const r1 = rnd(), r2 = rnd(), o = i * j.stride;
        if (j.type === 'ao') {
          basis(nx, ny, nz); let occ = 0, cnt = 0;
          const sx = ox + nx * 1e-3, sy = oy + ny * 1e-3, sz = oz + nz * 1e-3;
          for (let s = 0; s < j.N; s++) {
            const u1 = (r1 + s * R2a) % 1, u2 = (r2 + s * R2b) % 1, rr = Math.sqrt(u1), ph = u2 * 6.2831853, cz = Math.sqrt(1 - u1);
            const dx = tx * rr * Math.cos(ph) + bx * rr * Math.sin(ph) + nx * cz, dy = ty * rr * Math.cos(ph) + by * rr * Math.sin(ph) + ny * cz, dz = tz * rr * Math.cos(ph) + bz * rr * Math.sin(ph) + nz * cz;
            if (trace(S.closed, sx, sy, sz, dx, dy, dz, j.R, false)) { const q = hT / j.R; occ += 1 - q * q; }
            cnt++;
            if (s === 63 && occ === 0) break; // open floor: nothing within reach
          }
          res[o] = 1 - occ / cnt;
        } else if (j.type === 'gi') {
          // cosine-weighted hemisphere: the mean of the incoming radiance is the irradiance (in the page's units)
          basis(nx, ny, nz); let inside = 0;
          const sx = ox + nx * 1e-3, sy = oy + ny * 1e-3, sz = oz + nz * 1e-3;
          for (const open of [false, true]) {
            const N = open ? j.Nf : j.N; if (!N) continue;
            for (let s = 0; s < N; s++) {
              const u1 = (r1 + s * R2a) % 1, u2 = (r2 + s * R2b) % 1, rr = Math.sqrt(u1), ph = u2 * 6.2831853, cz = Math.sqrt(1 - u1);
              const dx = tx * rr * Math.cos(ph) + bx * rr * Math.sin(ph) + nx * cz, dy = ty * rr * Math.cos(ph) + by * rr * Math.sin(ph) + ny * cz, dz = tz * rr * Math.cos(ph) + bz * rr * Math.sin(ph) + nz * cz;
              const h = shade(dx, dy, dz, sx, sy, sz, open, j.second);
              if (h < 0 && !open) inside++;
              if (h > 0) { if (open) { res[o + 6] += Lo[6] / N; res[o + 7] += Lo[7] / N; res[o + 8] += Lo[8] / N; } else for (let c = 0; c < 6; c++) res[o + c] += Lo[c] / N; }
            }
          }
          res[o + 9] = j.N ? inside / j.N : 0;
        } else if (j.type === 'probe') {
          // uniform sphere, projected to L1: E(n) = mean(L) + 2 mean(L w) . n (irradiance in the page's units)
          let inside = 0;
          for (const open of [false, true]) {
            const N = open ? j.Nf : j.N;
            for (let s = 0; s < N; s++) {
              const u1 = (r1 + s * R2a) % 1, u2 = (r2 + s * R2b) % 1, dz = 1 - 2 * u1, rr = Math.sqrt(Math.max(0, 1 - dz * dz)), ph = u2 * 6.2831853, dx = rr * Math.cos(ph), dy = rr * Math.sin(ph);
              for (const second of [false, true]) {
                if (second && !S.cache) continue;
                const h = shade(dx, dy, dz, ox, oy, oz, open, second);
                if (h < 0 && !open && !second) inside++;
                if (h <= 0) continue;
                for (const g of open ? [2] : [0, 1]) for (let c = 0; c < 3; c++) {
                  const L = Lo[g * 3 + c] / N, b = o + g * 12 + c * 4;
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
  const src = '(' + workerMain.toString() + ')();';
  const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
  const workers = Array.from({ length: NW }, () => new Worker(url));
  let jid = 0;
  const call = (w, msg) => new Promise((res) => { const id = ++jid; const h = (e) => { if (e.data.id === id) { w.removeEventListener('message', h); res(e.data); } }; w.addEventListener('message', h); w.postMessage(Object.assign(msg, { id })); });
  // run a job over many points, in chunks spread over all workers, with progress
  async function runJob(label, type, pts, stride, extra, chunk = 64) {
    const n = pts.length / 6, out = new Float32Array(n * stride), t0 = performance.now();
    let next = 0, done = 0, lastLog = 0;
    await Promise.all(workers.map(async (w) => {
      while (next < n) {
        const a = next, b = Math.min(n, a + chunk); next = b;
        const r = await call(w, Object.assign({ type, stride, base: a, pts: pts.slice(a * 6, b * 6) }, extra));
        out.set(r.res, a * stride); done += b - a;
        if (performance.now() - lastLog > 15000) { lastLog = performance.now(); const el = (performance.now() - t0) / 1000; log(`${label}: ${Math.round(done / n * 100)} % (${el.toFixed(0)} s, noch ~${(el / done * (n - done)).toFixed(0)} s)`); }
      }
    }));
    log(`${label}: ${n} Punkte in ${((performance.now() - t0) / 1000).toFixed(0)} s`);
    return out;
  }

  // ------------------------------------------------------------------ helpers on texel grids
  // points (position + normal) at texel centres of a surface; covered = inside one of its flat faces
  function grid(s, w, h) {
    const pts = new Float32Array(w * h * 6), cov = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const a = s.box.x + (x + 0.5) / w * s.box.z, b = s.box.y + (y + 0.5) / h * s.box.w, i = y * w + x;
      let c = s.d;
      if (s.rects) { const r = s.rects.find((q) => a >= q[0] && a <= q[2] && b >= q[1] && b <= q[3]); if (!r) { c = s.d; } else { c = r[4]; cov[i] = 1; } } else cov[i] = 1;
      // position = a * ax + b * ay + c * n (the three are axis aligned here)
      const p = new V3().addScaledVector(s.ax, a).addScaledVector(s.ay, b).addScaledVector(s.n, c);
      pts.set([p.x, p.y, p.z, s.n.x, s.n.y, s.n.z], i * 6);
    }
    return { pts, cov };
  }
  // fill invalid texels from valid neighbours (lightmap padding), ch channels
  function dilate(data, valid, w, h, ch, iters = 64) {
    const v = Uint8Array.from(valid);
    for (let it = 0; it < iters; it++) {
      let changed = 0; const nv = Uint8Array.from(v);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x; if (v[i]) continue;
        let n = 0; const acc = new Float32Array(ch);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (!v[j]) continue; for (let c = 0; c < ch; c++) acc[c] += data[j * ch + c]; n++; }
        if (n) { for (let c = 0; c < ch; c++) data[i * ch + c] = acc[c] / n; nv[i] = 1; changed++; }
      }
      v.set(nv); if (!changed) break;
    }
  }
  // small blur among valid texels (indirect light is smooth; this removes the last of the sampling noise)
  function blurValid(data, valid, w, h, ch, r = 1) {
    const src = Float32Array.from(data);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (!valid[i]) continue;
      let ws = 0; const acc = new Float32Array(ch);
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const j = Y * w + X; if (!valid[j]) continue; const wt = Math.exp(-(dx * dx + dy * dy) / (r * r + 0.5)); for (let c = 0; c < ch; c++) acc[c] += src[j * ch + c] * wt; ws += wt; }
      for (let c = 0; c < ch; c++) data[i * ch + c] = acc[c] / ws;
    }
  }
  // bilinear resample of a w x h x ch grid to W x H (texel centres aligned)
  function resample(src, w, h, ch, W, H) {
    const out = new Float32Array(W * H * ch);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const fx = Math.min(w - 1, Math.max(0, (x + 0.5) / W * w - 0.5)), fy = Math.min(h - 1, Math.max(0, (y + 0.5) / H * h - 0.5));
      const x0 = Math.floor(fx), y0 = Math.floor(fy), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), ax = fx - x0, ay = fy - y0;
      for (let c = 0; c < ch; c++) out[(y * W + x) * ch + c] = (src[(y0 * w + x0) * ch + c] * (1 - ax) + src[(y0 * w + x1) * ch + c] * ax) * (1 - ay) + (src[(y1 * w + x0) * ch + c] * (1 - ax) + src[(y1 * w + x1) * ch + c] * ax) * ay;
    }
    return out;
  }
  // box downsample by an integer factor
  function down(src, w, h, ch, f) {
    const W = w / f, H = h / f, out = new Float32Array(W * H * ch);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < ch; c++) out[((Math.floor(y / f)) * W + Math.floor(x / f)) * ch + c] += src[(y * w + x) * ch + c] / (f * f);
    return out;
  }
  const coverage = (s, w, h) => grid(s, w, h).cov;

  // ------------------------------------------------------------------ light groups, in world space
  function lightGroups() {
    const v = new V3(), t = new V3();
    const spot = (l, c, r = 0) => { l.updateMatrixWorld(true); l.target.updateMatrixWorld(true); v.setFromMatrixPosition(l.matrixWorld); t.setFromMatrixPosition(l.target.matrixWorld);
      const d = t.clone().sub(v).normalize(); return { type: 'spot', p: v.toArray(), d: d.toArray(), cone: Math.cos(l.angle), pen: Math.cos(l.angle * (1 - l.penumbra)), dist: l.distance, decay: l.decay, c, r }; };
    // three's legacy lights put PI into the colour of point, spot and directional lights (not rect lights)
    const PI3 = [Math.PI, Math.PI, Math.PI];
    const K = [spot(lights.key, PI3, lights.keyR)];
    const M = [{ type: 'dir', d: lights.moonDir.toArray(), r: lights.moonR, c: PI3 }];
    pivot.rotation.y = -1.92; pivot.updateMatrix(); scene.updateMatrixWorld(true);
    const F = lights.fridge.map(([l, i]) => {
      const c = [l.color.r * i, l.color.g * i, l.color.b * i];
      if (l.isRectAreaLight) {
        const p = new V3().setFromMatrixPosition(l.matrixWorld), q = new T.Quaternion(); l.getWorldQuaternion(q);
        const n = new V3(0, 0, -1).applyQuaternion(q), hw = new V3(l.width / 2, 0, 0).applyQuaternion(q), hh = new V3(0, l.height / 2, 0).applyQuaternion(q);
        return { type: 'rect', p: p.toArray(), n: n.toArray(), hw: hw.toArray(), hh: hh.toArray(), area: l.width * l.height, c };
      }
      const cp = c.map((x) => x * Math.PI);
      if (l.isSpotLight) return spot(l, cp);
      return { type: 'point', p: new V3().setFromMatrixPosition(l.matrixWorld).toArray(), dist: l.distance, decay: l.decay, c: cp, r: 0 };
    });
    pivot.rotation.y = 0; pivot.updateMatrix(); scene.updateMatrixWorld(true);
    return { K, M, F };
  }

  // ------------------------------------------------------------------ the whole bake
  async function run(direct) {
    log('Geometrie für die Lichtberechnung');
    await nextFrame();
    const closed = buildBVH(collect(false)), open = buildBVH(collect(true));
    log(`Dreiecke: ${closed.tris} (Tür zu), ${open.tris} (Tür offen), ${NW} Worker`);
    const LG = lightGroups();
    await Promise.all(workers.map((w) => call(w, { type: 'init', closed, open, lights: LG })));
    const entries = {}, meta = { rays, tris: closed.tris, probe: { min: PROBE.min.toArray(), max: PROBE.max.toArray(), dim: PROBE.dim } };

    // 1) indirect light, first bounce
    const gi = {};
    for (const s of surfaces) {
      const [w, h] = s.gi, g = grid(s, w, h);
      const r = await runJob(`Indirektes Licht ${s.name}`, 'gi', g.pts, 10, { N: rays.gi, Nf: rays.gi >> 1, second: false }, 32);
      gi[s.name] = { w, h, r, cov: g.cov, pts: g.pts };
    }
    // texels inside furniture (floor under the cabinets ...) see only back faces: not valid, filled from neighbours
    const split = (s) => {
      const { w, h, r, cov } = gi[s.name], n = w * h, K = new Float32Array(n * 3), M = new Float32Array(n * 3), F = new Float32Array(n * 3), valid = new Uint8Array(n);
      for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { K[i * 3 + c] = r[i * 10 + c]; M[i * 3 + c] = r[i * 10 + 3 + c]; F[i * 3 + c] = r[i * 10 + 6 + c]; } valid[i] = cov[i] && r[i * 10 + 9] < 0.3 ? 1 : 0; }
      [K, M, F].forEach((a) => { blurValid(a, valid, w, h, 3, 1); dilate(a, valid, w, h, 3); });
      return { K, M, F, valid };
    };
    const first = {}; surfaces.forEach((s) => { first[s.name] = split(s); });
    // 2) second bounce: rays that land on a baked surface pick up its first-bounce light
    const cache = surfaces.map((s) => ({ name: s.name, n: s.n.toArray(), d: s.d, ax: s.ax.toArray(), ay: s.ay.toArray(), box: s.box.toArray(), w: s.gi[0], h: s.gi[1], K: first[s.name].K, M: first[s.name].M, F: first[s.name].F }));
    await Promise.all(workers.map((w) => call(w, { type: 'cache', cache })));
    for (const s of surfaces) {
      const { w, h, pts } = gi[s.name];
      const r = await runJob(`Zweiter Lichtweg ${s.name}`, 'gi', pts, 10, { N: rays.gi2, Nf: rays.gi2 >> 1, second: true }, 64);
      const f = first[s.name], tmp = { K: new Float32Array(w * h * 3), M: new Float32Array(w * h * 3), F: new Float32Array(w * h * 3) };
      for (let i = 0; i < w * h; i++) for (let c = 0; c < 3; c++) { tmp.K[i * 3 + c] = r[i * 10 + c]; tmp.M[i * 3 + c] = r[i * 10 + 3 + c]; tmp.F[i * 3 + c] = r[i * 10 + 6 + c]; }
      ['K', 'M', 'F'].forEach((k) => { blurValid(tmp[k], f.valid, w, h, 3, 2); dilate(tmp[k], f.valid, w, h, 3); for (let i = 0; i < tmp[k].length; i++) f[k][i] += tmp[k][i]; });
    }
    // 3) ambient occlusion
    const ao = {};
    for (const s of surfaces) {
      const [w, h] = s.ao, g = grid(s, w, h);
      const r = await runJob(`Verdeckung ${s.name}`, 'ao', g.pts, 1, { N: rays.ao, R: rays.aoRange }, 256);
      blurValid(r, g.cov, w, h, 1, 1); dilate(r, g.cov, w, h, 1, 8);
      ao[s.name] = r;
    }
    // 4) probes
    {
      const [gx, gy, gz] = PROBE.dim, n = gx * gy * gz, pts = new Float32Array(n * 6);
      for (let z = 0; z < gz; z++) for (let y = 0; y < gy; y++) for (let x = 0; x < gx; x++) {
        const i = (z * gy + y) * gx + x;
        pts[i * 6] = PROBE.min.x + (PROBE.max.x - PROBE.min.x) * x / (gx - 1); pts[i * 6 + 1] = PROBE.min.y + (PROBE.max.y - PROBE.min.y) * y / (gy - 1); pts[i * 6 + 2] = PROBE.min.z + (PROBE.max.z - PROBE.min.z) * z / (gz - 1);
      }
      const r = await runJob('Lichtsonden', 'probe', pts, 37, { N: rays.probe, Nf: rays.probe >> 1 }, 8);
      // probes inside furniture or walls see back faces: replaced by their valid neighbours (6-neighbourhood)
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

    // 5) the files: V (visibility + occlusion), SF (rim | fridge), GI (lamp | window | fridge)
    let ds = 7;
    const dither = () => { ds ^= ds << 13; ds ^= ds >>> 17; ds ^= ds << 5; return ((ds >>> 0) / 4294967296 - 0.5) / 255; };
    const q8 = (x) => Math.max(0, Math.min(255, Math.round((x + dither()) * 255)));
    for (const s of surfaces) {
      const D = direct[s.name], [w, h] = s.res, n = w * h, cov = coverage(s, w, h);
      // visibility from the GPU passes: sums of jittered samples (with three's PI) -> 0..1
      const vis = new Float32Array(n * 3), Cup = resample(D.C, w / 2, h / 2, 4, w, h);
      for (let i = 0; i < n; i++) { vis[i * 3] = D.A[i * 4 + 3] / (D.nK * Math.PI); vis[i * 3 + 1] = D.B[i * 4 + 3] / (D.nK * Math.PI); vis[i * 3 + 2] = Cup[i * 4] / (D.nD * Math.PI); }
      dilate(vis, cov, w, h, 3, 8);
      const aoUp = resample(ao[s.name], s.ao[0], s.ao[1], 1, w, h);
      const V = new Uint8Array(n * 4);
      for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) V[i * 4 + c] = q8(Math.sqrt(Math.max(0, Math.min(1, vis[i * 3 + c])))); V[i * 4 + 3] = q8(aoUp[i]); }
      entries['V:' + s.name] = { w, h, type: 'rgba8', data: V };
      // direct soft light: rim (A.rgb) and fridge (B.rgb), at SF resolution
      const [sw, sh] = s.sf, f = w / sw, rgb = (src) => { const o = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) o[i * 3 + c] = src[i * 4 + c]; dilate(o, cov, w, h, 3, 8); return down(o, w, h, 3, f); };
      entries['SF:' + s.name] = atlas([rgb(D.A), rgb(D.B)], sw, sh);
      const G = first[s.name];
      entries['GI:' + s.name] = atlas([G.K, G.M, G.F], s.gi[0], s.gi[1]);
    }
    return { entries, meta };
  }
  // side-by-side atlas of rgb float grids -> RGBE
  function atlas(parts, w, h) {
    const W = w * parts.length, out = new Float32Array(W * h * 4);
    parts.forEach((p, k) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) out[(y * W + k * w + x) * 4 + c] = p[(y * w + x) * 3 + c]; });
    return { w: W, h, type: 'rgbe', data: window.FrugioBakeTracer.rgbe(out) };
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
