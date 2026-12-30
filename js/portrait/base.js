/* Living Portrait: small helpers that everything else stands on.
   This file also travels inside a saved web page, so it stays free of downloads and settings. */
export const mk = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  return c;
};
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/* bilinear read of a {w,h,data} map into a new size, optionally from a sub-rectangle (0..1) */
export function resample(m, w, h, sub) {
  const out = new Float32Array(w * h), s = sub || { x: 0, y: 0, w: 1, h: 1 };
  for (let y = 0; y < h; y++) {
    const fy = clamp((s.y + (y + 0.5) / h * s.h) * m.h - 0.5, 0, m.h - 1), y0 = fy | 0, y1 = Math.min(m.h - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = clamp((s.x + (x + 0.5) / w * s.w) * m.w - 0.5, 0, m.w - 1), x0 = fx | 0, x1 = Math.min(m.w - 1, x0 + 1), tx = fx - x0;
      const a = m.data[y0 * m.w + x0], b = m.data[y0 * m.w + x1], c = m.data[y1 * m.w + x0], d = m.data[y1 * m.w + x1];
      out[y * w + x] = (a + (b - a) * tx) * (1 - ty) + (c + (d - c) * tx) * ty;
    }
  }
  return out;
}

/* separable box blur with running sums */
export function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length), n = r * 2 + 1;
  for (let y = 0; y < h; y++) {
    const o = y * w, first = src[o], last = src[o + w - 1];
    let acc = first * (r + 1);
    for (let k = 1; k <= r; k++) acc += src[o + (k < w ? k : w - 1)];
    for (let x = 0; x < w; x++) {
      tmp[o + x] = acc / n;
      const add = x + r + 1, sub = x - r;
      acc += (add < w ? src[o + add] : last) - (sub > 0 ? src[o + sub] : first);
    }
  }
  for (let x = 0; x < w; x++) {
    const first = tmp[x], last = tmp[(h - 1) * w + x];
    let acc = first * (r + 1);
    for (let k = 1; k <= r; k++) acc += tmp[(k < h ? k : h - 1) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = acc / n;
      const add = y + r + 1, sub = y - r;
      acc += (add < h ? tmp[add * w + x] : last) - (sub > 0 ? tmp[sub * w + x] : first);
    }
  }
  return out;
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
