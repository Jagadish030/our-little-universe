/* Living Portrait: turns a picture into a grid of tones, colours, subject mask and depth.
   Every character cell gets several tone samples (2 across, 3 or 4 down), so the
   drawing step can pick characters by shape and not only by brightness. */
import { mk, clamp, boxBlur, resample } from './vision.js';

const scratch = new Map();
function sheet(w, h) {
  const k = w + 'x' + h; let c = scratch.get(k);
  if (!c) { if (scratch.size > 12) scratch.clear(); c = mk(w, h); scratch.set(k, c); }
  return c;
}
function shrink(src, w, h) {
  let cur = src;
  while (cur.width / 2 >= w * 1.5 && cur.height / 2 >= h * 1.5) {
    const nw = Math.ceil(cur.width / 2), nh = Math.ceil(cur.height / 2), c = sheet(nw, nh), x = c.getContext('2d', { willReadFrequently: true });
    x.imageSmoothingQuality = 'high'; x.clearRect(0, 0, nw, nh); x.drawImage(cur, 0, 0, nw, nh); cur = c;
  }
  const out = mk(w, h), o = out.getContext('2d', { willReadFrequently: true });
  o.imageSmoothingQuality = 'high'; o.drawImage(cur, 0, 0, w, h);
  return o.getImageData(0, 0, w, h).data;
}

/* plain-wall background finder: the backup for when the person finder is not available */
function plainBackground(R, G, B, w, h, reach = 0.17) {     // alone it stays careful: some wall left over is better than a missing cheek
  const n = w * h, m = Math.max(1, Math.round(Math.min(w, h) * 0.05)), ring = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < m || x >= w - m || y < m || y >= h - m) ring.push(y * w + x);
  const med = (ch) => { const a = Float32Array.from(ring, (i) => ch[i]).sort(); return a[a.length >> 1]; };
  const mr = med(R), mg = med(G), mb = med(B), dist = new Float32Array(n);
  for (let i = 0; i < n; i++) dist[i] = Math.hypot(R[i] - mr, G[i] - mg, B[i] - mb);
  let plain = 0; for (const i of ring) if (dist[i] < 0.25) plain++;
  if (plain / ring.length < 0.55) return null;
  const bg = new Uint8Array(n), q = new Int32Array(n); let a = 0, z = 0;
  const wide = boxBlur(dist, w, h, Math.max(1, Math.round(w * 0.012)));   // a wall is broad: thin bright gaps such as a collar do not lead inside
  for (const i of ring) if (dist[i] < 0.14 && !bg[i] && i < n * 0.72) { bg[i] = 1; q[z++] = i; }
  const tryAdd = (i, j) => { if (!bg[j] && dist[j] < 0.34 && wide[j] < reach && Math.hypot(R[j] - R[i], G[j] - G[i], B[j] - B[i]) < 0.06) { bg[j] = 1; q[z++] = j; } };
  while (a < z) {
    const i = q[a++], x = i % w, y = (i / w) | 0;
    if (x > 0) tryAdd(i, i - 1); if (x < w - 1) tryAdd(i, i + 1); if (y > 0) tryAdd(i, i - w); if (y < h - 1) tryAdd(i, i + w);
  }
  const er = boxBlur(Float32Array.from(bg), w, h, 2); for (let i = 0; i < n; i++) er[i] = er[i] > 0.98 ? 1 : 0;
  const di = boxBlur(er, w, h, 2), subj = new Float32Array(n); let cnt = 0;
  for (let i = 0; i < n; i++) { subj[i] = bg[i] && di[i] > 0.02 ? 0 : 1; cnt += subj[i]; }
  if (cnt / n < 0.08 || cnt / n > 0.92) return null;
  return { w, h, data: boxBlur(subj, w, h, 1) };
}

/* small gaps fully inside the person belong to the person */
function fillGaps(M, w, h) {
  const n = w * h, seen = new Uint8Array(n), q = new Int32Array(n);
  for (let s = 0; s < n; s++) {
    if (seen[s] || M[s] >= 0.55) continue; let a = 0, z = 0, open = false; q[z++] = s; seen[s] = 1;
    while (a < z) {
      const i = q[a++], x = i % w, y = (i / w) | 0; if (!x || !y || x === w - 1 || y === h - 1) open = true;
      for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && !seen[j] && M[j] < 0.55) { seen[j] = 1; q[z++] = j; }
    }
    if (!open && z < n * 0.006) for (let k = 0; k < z; k++) M[q[k]] = 1;
  }
}

/* black and white points plus a gentle curve, measured on the subject and weighted to the face */
function levels(L, weight, w, x0, x1, h) {
  const hist = new Float64Array(256); let total = 0;
  for (let y = 0; y < h; y++) for (let x = x0; x < x1; x++) {
    const i = y * w + x, k = weight[i]; if (k <= 0.05) continue;
    hist[Math.min(255, (L[i] * 255) | 0)] += k; total += k;
  }
  const at = (p) => { let acc = 0; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= total * p) return i / 255; } return 1; };
  if (!total) return { lo: 0, hi: 1, g: 1 };
  let lo = at(0.015), hi = at(0.99); if (hi - lo < 0.08) { const c = (hi + lo) / 2; lo = Math.max(0, c - 0.04); hi = lo + 0.08; }
  const mid = clamp((at(0.55) - lo) / (hi - lo), 0.06, 0.94);
  return { lo, hi, g: clamp(Math.log(0.52) / Math.log(mid), 0.55, 1.5) };
}

/* opts: {sy, contrast, brightness, detail, cutout, invert, paper, richness, sketch, split, temporal}
   -> { cols, rows, sx, sy, v:Uint8(n*sx*sy), rgb:Uint8(n*3), mask:Float32(n), hasMask, faces } */
export function readPicture(src, cols, rows, opts, vis) {
  const sx = 2, sy = opts.sy || 3, w = cols * sx, h = rows * sy, N = w * h, n = cols * rows;
  const px = shrink(src, w, h);
  const R = new Float32Array(N), G = new Float32Array(N), B = new Float32Array(N), L = new Float32Array(N);
  for (let i = 0, j = 0; i < N; i++, j += 4) {
    R[i] = px[j] / 255; G[i] = px[j + 1] / 255; B[i] = px[j + 2] / 255;
    L[i] = 0.2126 * R[i] + 0.7152 * G[i] + 0.0722 * B[i];
  }
  const mem = opts.temporal || null;

  /* who is in the picture */
  let M = null;
  if (opts.cutout) {
    let m = vis && vis.mask;
    if (!m && !(vis && vis.live)) {
      if (mem && mem.plainTick % 3 !== 0 && mem.plain !== undefined) m = mem.plain;
      else m = plainBackground(R, G, B, w, h);
      if (mem) { mem.plain = m; mem.plainTick = (mem.plainTick || 0) + 1; }
    }
    if (m) M = m.w === w && m.h === h ? Float32Array.from(m.data) : resample(m, w, h);
    if (m && vis && vis.mask && !vis.live) {                      // on a plain wall, hair flowers and jewellery near the person stay too
      const wall = plainBackground(R, G, B, w, h, 0.32);
      if (wall) { const near = boxBlur(M, w, h, Math.max(2, Math.round(w * 0.04))); for (let i = 0; i < N; i++) M[i] = Math.max(M[i], clamp((wall.data[i] - 0.15) / 0.7, 0, 1) * clamp((near[i] - 0.22) * 5, 0, 1));
        const deep = boxBlur(M, w, h, Math.max(2, Math.round(w * 0.022))), wide = boxBlur(wall.data, w, h, Math.max(3, Math.round(w * 0.03)));   // the wall knows the exact outline; the inside is left alone
        for (let i = 0; i < N; i++) if (deep[i] < 0.93 && wide[i] < 0.72) M[i] = Math.min(M[i], clamp(wall.data[i] * 1.5 - 0.35, 0, 1)); }
    }
    if (M && !(vis && vis.live)) fillGaps(M, w, h);
    /* the rim takes its light and colour from the person, not from the wall behind */
    if (M) {
      const core = new Float32Array(N), er = boxBlur(M, w, h, Math.max(1, Math.round(w * 0.009))); for (let i = 0; i < N; i++) core[i] = er[i] > 0.97 ? 1 : 0;
      const rr = Math.max(2, Math.round(w * 0.016)), cw = boxBlur(core, w, h, rr), tmp = new Float32Array(N);
      for (const ch of [R, G, B, L]) { for (let i = 0; i < N; i++) tmp[i] = ch[i] * core[i]; const b = boxBlur(tmp, w, h, rr); for (let i = 0; i < N; i++) if (!core[i] && M[i] > 0.01 && cw[i] > 0.02) ch[i] = ch[i] * 0.12 + b[i] / cw[i] * 0.88; }
      for (let i = 0; i < N; i++) M[i] = clamp((M[i] - 0.18) / 0.72, 0, 1);
    }
  }

  /* faces count for more when the light is measured */
  const weight = new Float32Array(N), faceW = new Float32Array(N);
  for (let i = 0; i < N; i++) weight[i] = M ? M[i] : 1;
  const faces = (vis && vis.faces) || [];
  faces.forEach((f) => {
    const cx = (f.x + f.w / 2) * w, cy = (f.y + f.h * 0.45) * h, rx = Math.max(1, f.w * 0.62 * w), ry = Math.max(1, f.h * 0.78 * h);
    const boost = clamp(0.35 / Math.max(0.004, f.w * f.h), 2, 40);
    for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(h, cy + ry); y++) for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(w, cx + rx); x++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2; if (d >= 1) continue;
      const i = y * w + x, k = 1 - d; faceW[i] = Math.max(faceW[i], Math.min(1, k * 1.8)); weight[i] *= 1 + boost * k;
    }
  });
  const parts = opts.split ? [[0, w >> 1], [w >> 1, w]] : [[0, w]];
  parts.forEach(([a, b], pi) => {
    let lv = levels(L, weight, w, a, b, h);
    if (mem) {                                                    // steady light from frame to frame
      const old = mem.lv && mem.lv[pi];
      if (old) lv = { lo: old.lo + (lv.lo - old.lo) * 0.12, hi: old.hi + (lv.hi - old.hi) * 0.12, g: old.g + (lv.g - old.g) * 0.12 };
      (mem.lv = mem.lv || [])[pi] = lv;
    }
    const span = lv.hi - lv.lo;
    for (let y = 0; y < h; y++) for (let x = a; x < b; x++) { const i = y * w + x; L[i] = Math.pow(clamp((L[i] - lv.lo) / span, 0, 1), lv.g); }
  });

  /* flatten the removed background so it cannot leave a halo */
  if (M) {
    let s = 0, c = 0; for (let i = 0; i < N; i++) { s += L[i] * M[i]; c += M[i]; }
    const mean = c ? s / c : 0.5; for (let i = 0; i < N; i++) L[i] = L[i] * M[i] + mean * (1 - M[i]);
  }

  /* local contrast: opens up shadows and keeps eyes, lips and folds readable */
  const r = Math.max(4, Math.round(w * 0.06)), mean = boxBlur(L, w, h, r), sq = new Float32Array(N);
  for (let i = 0; i < N; i++) sq[i] = L[i] * L[i];
  const msq = boxBlur(sq, w, h, r);
  for (let i = 0; i < N; i++) {
    const sd = Math.sqrt(Math.max(0, msq[i] - mean[i] * mean[i])), gain = clamp(0.2 / (sd + 0.05), 0.8, 2.1);
    const m2 = mean[i] + (0.5 - mean[i]) * 0.22, k = 0.38 + 0.3 * faceW[i];
    L[i] = clamp(L[i] * (1 - k) + (m2 + (L[i] - mean[i]) * gain) * k, 0, 1);
  }

  const amt = opts.detail;
  if (amt > 0.001 && !opts.sketch) {                              // sharpen at two sizes: fine lines and facial features
    const b1 = boxBlur(L, w, h, 1), b2 = boxBlur(L, w, h, Math.max(2, Math.round(w * 0.012)));
    for (let i = 0; i < N; i++) L[i] = clamp(L[i] + amt * (0.55 * (L[i] - b1[i]) + 0.6 * (L[i] - b2[i])), 0, 1);
  }

  const V = new Uint8Array(N), flip = opts.paper !== opts.invert;
  if (opts.sketch) {                                              // clean outlines from the difference of two blurs
    const a = boxBlur(boxBlur(L, w, h, 1), w, h, 1), rb = Math.max(2, Math.round(w * 0.011)), b = boxBlur(boxBlur(L, w, h, rb), w, h, rb);
    const edge = M ? boxBlur(M, w, h, 1) : null;
    for (let i = 0; i < N; i++) {
      let e = clamp((b[i] - a[i] - 0.02) * (9 + amt * 9) * opts.contrast, 0, 1);
      if (edge) { const s = 1 - Math.abs(edge[i] - 0.5) * 2; e = Math.max(e * M[i], s > 0.35 ? s * 0.9 : 0); }
      V[i] = clamp(e + opts.brightness * e, 0, 1) * 255;
    }
  } else {
    for (let i = 0; i < N; i++) {
      let b = clamp(0.5 + (L[i] - 0.5) * opts.contrast * 1.12 + opts.brightness, 0, 1);
      if (flip) b = 1 - b;
      if (M) b = (0.1 + 0.9 * b) * M[i];                          // dark hair stays faintly visible, the background stays empty
      V[i] = b * 255;
    }
  }

  /* per-cell order, colour and mask */
  const v = new Uint8Array(n * sx * sy), rgb = new Uint8Array(n * 3), mask = new Float32Array(n), inv = 1 / (sx * sy);
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const c = y * cols + x; let r0 = 0, g0 = 0, b0 = 0, m0 = 0;
    for (let j = 0; j < sy; j++) for (let k = 0; k < sx; k++) {
      const i = (y * sy + j) * w + x * sx + k; v[c * sx * sy + j * sx + k] = V[i];
      r0 += R[i]; g0 += G[i]; b0 += B[i]; m0 += M ? M[i] : 1;
    }
    r0 *= inv; g0 *= inv; b0 *= inv; mask[c] = m0 * inv;
    const top = Math.max(r0, g0, b0), sure = clamp(top / 0.14, 0, 1), k = 1 / Math.max(top, 0.02);
    r0 = r0 * k * sure + 1 - sure; g0 = g0 * k * sure + 1 - sure; b0 = b0 * k * sure + 1 - sure;
    const l = 0.2126 * r0 + 0.7152 * g0 + 0.0722 * b0, s = opts.richness, dk = opts.paper ? 0.68 : 1;
    rgb[c * 3] = clamp(l + (r0 - l) * s, 0, 1) * 255 * dk; rgb[c * 3 + 1] = clamp(l + (g0 - l) * s, 0, 1) * 255 * dk; rgb[c * 3 + 2] = clamp(l + (b0 - l) * s, 0, 1) * 255 * dk;
  }
  return { cols, rows, sx, sy, v, rgb, mask, hasMask: !!M, faces, paper: !!opts.paper };
}

/* a rounded depth map: the body swells away from its outline and the face comes forward */
export function depthOf(f, aspect) {
  const { cols, rows, mask } = f, n = cols * rows, d = new Float32Array(n);
  let layer = Float32Array.from(mask); const acc = new Float32Array(n);
  const rr = [0.02, 0.05, 0.1].map((k) => Math.max(1, Math.round(cols * k)));
  rr.forEach((r) => { const b = boxBlur(layer, cols, rows, r); for (let i = 0; i < n; i++) acc[i] += b[i] / 3; });
  for (let i = 0; i < n; i++) d[i] = Math.pow(clamp(acc[i], 0, 1), 1.6) * 0.6 * (f.hasMask ? mask[i] : 1);
  f.faces.forEach((F) => {
    const cx = (F.x + F.w / 2) * cols, cy = (F.y + F.h * 0.42) * rows, rx = F.w * 0.72 * cols, ry = F.h * 0.9 * rows;
    const nose = F.points[2], nx = nose ? nose.x * cols : cx, ny = nose ? nose.y * rows : cy, nr = Math.max(1, F.w * 0.2 * cols);
    for (let y = Math.max(0, Math.floor(cy - ry)); y < Math.min(rows, cy + ry); y++) for (let x = Math.max(0, Math.floor(cx - rx)); x < Math.min(cols, cx + rx); x++) {
      const q = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2; if (q >= 1) continue;
      const g = Math.exp(-(((x - nx) / nr) ** 2 + ((y - ny) * aspect / nr) ** 2)), i = y * cols + x;
      d[i] = Math.max(d[i], (0.42 + 0.5 * Math.sqrt(1 - q)) * (f.hasMask ? mask[i] : 1)) + g * 0.12;
    }
  });
  return boxBlur(d, cols, rows, 1);
}

/* mixes two readings of the same size; every cell changes at its own moment */
export function blendFrames(a, b, k, out) {
  const n = a.cols * a.rows, q = a.sx * a.sy, o = out && out.v.length === a.v.length ? out : { v: new Uint8Array(a.v.length), rgb: new Uint8Array(n * 3), mask: new Float32Array(n) };
  o.cols = a.cols; o.rows = a.rows; o.sx = a.sx; o.sy = a.sy; o.hasMask = a.hasMask || b.hasMask; o.paper = a.paper; o.faces = k < 0.5 ? a.faces : b.faces;
  for (let i = 0; i < n; i++) {
    const seed = ((i * 2654435761) >>> 0) / 4294967296, t = clamp(k * 1.7 - seed * 0.7, 0, 1), e = t * t * (3 - 2 * t);
    for (let j = i * q, z = j + q; j < z; j++) o.v[j] = a.v[j] + (b.v[j] - a.v[j]) * e;
    for (let j = i * 3, z = j + 3; j < z; j++) o.rgb[j] = a.rgb[j] + (b.rgb[j] - a.rgb[j]) * e;
    o.mask[i] = a.mask[i] + (b.mask[i] - a.mask[i]) * e;
  }
  return o;
}
/* left of the line from one picture, right of it from the other */
export function splitFrames(a, b, col, out) {
  const n = a.cols * a.rows, q = a.sx * a.sy, o = out && out.v.length === a.v.length ? out : { v: new Uint8Array(a.v.length), rgb: new Uint8Array(n * 3), mask: new Float32Array(n) };
  o.cols = a.cols; o.rows = a.rows; o.sx = a.sx; o.sy = a.sy; o.hasMask = a.hasMask || b.hasMask; o.paper = a.paper; o.faces = a.faces;
  for (let i = 0; i < n; i++) {
    const s = i % a.cols < col ? a : b;
    for (let j = i * q, z = j + q; j < z; j++) o.v[j] = s.v[j];
    for (let j = i * 3, z = j + 3; j < z; j++) o.rgb[j] = s.rgb[j];
    o.mask[i] = s.mask[i];
  }
  return o;
}
