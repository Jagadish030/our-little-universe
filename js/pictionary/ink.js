/* Pictionary: how every mark is painted.
   A drawing is a list of steps. Painting the same list always gives the same picture, on any
   device and at any size, which is what makes undo, replay, syncing and sharp saving work.
   Steps: { id, n: kind, c: colour, w: size, o: opacity, p: [[x, y, thickness?]...], f: filled, m: mirrored, s: sticker or board, t: move } */
(() => {
'use strict';
const W = 800, H = 600, TAU = Math.PI * 2, INK = '#2B2B2B';
const BRUSHES = [['pen', 'Pen'], ['pencil', 'Pencil'], ['marker', 'Marker'], ['water', 'Watercolour'], ['crayon', 'Crayon'], ['spray', 'Spray'], ['neon', 'Neon'], ['spark', 'Sparkle'], ['rainbow', 'Rainbow']];
const SHAPES = [['line', 'Line'], ['arrow', 'Arrow'], ['rect', 'Box'], ['oval', 'Circle'], ['tri', 'Triangle'], ['heart', 'Heart'], ['star', 'Star']];
const BOARDS = [['paper', 'Paper'], ['notebook', 'Notebook'], ['kraft', 'Kraft'], ['chalk', 'Chalkboard'], ['night', 'Night sky']];
const BOARD_COLOR = { paper: '#FFFDF9', notebook: '#FDFBF4', kraft: '#D9BC93', chalk: '#2C4A3F', night: '#141A3A' };
const isBrush = (n) => BRUSHES.some((b) => b[0] === n), isShape = (n) => SHAPES.some((b) => b[0] === n), isDark = (b) => b === 'chalk' || b === 'night';
const KINDS = [].concat(BRUSHES.map((b) => b[0]), SHAPES.map((b) => b[0]), ['erase', 'fill', 'sticker', 'cut', 'clear', 'board']);
const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

function hash32(n) { n = (n ^ 61) ^ (n >>> 16); n = n + (n << 3); n = n ^ (n >>> 4); n = Math.imul(n, 0x27d4eb2d); n = n ^ (n >>> 15); return n >>> 0; }
const rnd = (a, b) => hash32(Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) / 4294967296;
function rgbOf(hex) { const v = parseInt(String(hex).slice(1), 16) || 0; return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; }
/* black ink turns into chalk on a dark board, so nothing disappears */
const inkOn = (c, board) => (c === INK && isDark(board) ? '#F4F1EA' : c);

/* ── cleaning what arrives from other players ── */
function cleanPoints(list) {
  const out = []; if (!Array.isArray(list)) return out;
  for (const q of list) if (Array.isArray(q)) { const p = [num(q[0], -W, 2 * W, 0), num(q[1], -H, 2 * H, 0)]; if (q.length > 2) p.push(num(q[2], 0.2, 2, 1)); out.push(p); if (out.length > 6000) break; }
  return out;
}
function cleanStep(o) {
  const n = KINDS.includes(o.n) ? o.n : 'pen', st = { id: String(o.id).slice(0, 24), n, c: /^#[0-9a-fA-F]{6}$/.test(String(o.c)) ? String(o.c) : INK, w: num(o.w, 1, 80, 7), o: num(o.o, 0.05, 1, 1), p: [] };
  if (o.f) st.f = 1; if (o.m) st.m = 1; if (o.k2) st.k2 = 1;
  if (n === 'sticker') st.s = Array.from(String(o.s || '⭐')).slice(0, 8).join('');
  if (n === 'board') { st.s = BOARD_COLOR[o.s] ? o.s : 'paper'; if (o.a) st.a = 1; }
  if (n === 'cut') { const t = Array.isArray(o.t) ? o.t : []; st.t = [num(t[0], -2 * W, 2 * W, 0), num(t[1], -2 * H, 2 * H, 0), num(t[2], 0, 8, 1)]; }
  return st;
}

/* ── boards ── */
function paintBoard(x, name) {
  x.save(); x.fillStyle = BOARD_COLOR[name] || BOARD_COLOR.paper; x.fillRect(0, 0, W, H);
  if (name === 'notebook') {
    x.strokeStyle = 'rgba(96,140,200,.32)'; x.lineWidth = 1; x.beginPath(); for (let y = 60; y < H; y += 30) { x.moveTo(0, y); x.lineTo(W, y); } x.stroke();
    x.strokeStyle = 'rgba(229,115,115,.45)'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(64, 0); x.lineTo(64, H); x.stroke();
  } else if (name === 'kraft') {
    for (let i = 0; i < 1100; i++) { const a = rnd(i, 1) * W, b = rnd(i, 2) * H, l = 3 + rnd(i, 3) * 9, t = rnd(i, 4) * TAU; x.strokeStyle = rnd(i, 5) > 0.5 ? 'rgba(120,84,44,.13)' : 'rgba(255,240,214,.16)'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(a, b); x.lineTo(a + Math.cos(t) * l, b + Math.sin(t) * l); x.stroke(); }
  } else if (name === 'chalk') {
    for (let i = 0; i < 46; i++) { const a = rnd(i, 1) * W, b = rnd(i, 2) * H, r = 60 + rnd(i, 3) * 150, g = x.createRadialGradient(a, b, 0, a, b, r); g.addColorStop(0, 'rgba(255,255,255,.022)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(a - r, b - r, r * 2, r * 2); }
  } else if (name === 'night') {
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#10142E'); g.addColorStop(1, '#2A2A5C'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 130; i++) { x.fillStyle = 'rgba(255,255,255,' + (0.15 + rnd(i, 3) * 0.5).toFixed(2) + ')'; x.beginPath(); x.arc(rnd(i, 1) * W, rnd(i, 2) * H, 0.5 + rnd(i, 4) * 1.1, 0, TAU); x.fill(); }
  }
  x.restore();
}

/* ── brushes: each paints from point number "from" onwards, so a long line stays cheap ── */
const grains = new Map();
function grain(x, color, kind) {
  const key = kind + color; let c = grains.get(key);
  if (!c) {
    c = mk(192, 192); const g = c.getContext('2d'), im = g.createImageData(192, 192), [r, gg, b] = rgbOf(color), d = im.data, rough = kind === 'crayon';
    for (let i = 0; i < 192 * 192; i++) {
      const px = i % 192, py = (i / 192) | 0, coarse = rnd((px >> 1) + (py >> 1) * 96, 7), fine = rnd(i, 9), v = rough ? coarse * 0.7 + fine * 0.3 : fine * 0.75 + coarse * 0.25;
      d[i * 4] = r; d[i * 4 + 1] = gg; d[i * 4 + 2] = b; d[i * 4 + 3] = rough ? (v > 0.34 ? 235 : v > 0.24 ? 90 : 0) : 60 + v * 175;
    }
    g.putImageData(im, 0, 0); if (grains.size > 40) grains.clear(); grains.set(key, c);
  }
  return x.createPattern(c, 'repeat');
}
/* a soft curve through the middle of every pair of points */
function curve(x, p, from, wide) {
  if (p.length === 1) { x.beginPath(); x.arc(p[0][0], p[0][1], wide(0) / 2, 0, TAU); x.fill(); return; }
  for (let i = Math.max(1, from); i < p.length; i++) {
    const a = p[i - 1], b = p[i], z = i > 1 ? p[i - 2] : a; x.lineWidth = Math.max(0.4, wide(i)); x.beginPath();
    x.moveTo((z[0] + a[0]) / 2, (z[1] + a[1]) / 2); x.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); if (i === p.length - 1) x.lineTo(b[0], b[1]); x.stroke();
  }
}
function trace(x, p) { x.beginPath(); x.moveTo(p[0][0], p[0][1]); if (p.length === 1) x.lineTo(p[0][0] + 0.01, p[0][1]); for (let i = 1; i < p.length - 1; i++) x.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); if (p.length > 1) x.lineTo(p[p.length - 1][0], p[p.length - 1][1]); }
/* evenly spaced dabs along the line, the same however the points arrived */
function dabs(st, from, gap, fn) {
  const p = st.p, mem = st.mem = from > 0 && st.mem ? st.mem : { i: 0, left: 0, k: 0 };
  if (!mem.k && p.length) { fn(p[0][0], p[0][1], 0); mem.k = 1; mem.left = gap; }
  for (let i = mem.i + 1; i < p.length; i++) { const a = p[i - 1], b = p[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]); let at = mem.left; while (at <= d) { const q = at / (d || 1); fn(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q, mem.k++); at += gap; } mem.left = at - d; mem.i = i; }
}
const PAINT = {
  pen(x, st, c, from) { x.strokeStyle = x.fillStyle = c; curve(x, st.p, from, (i) => st.w * ((st.p[i][2] || 1) + (st.p[Math.max(0, i - 1)][2] || 1)) / 2); },
  erase(x, st, c, from) { x.strokeStyle = x.fillStyle = '#000'; curve(x, st.p, from, () => st.w); },
  pencil(x, st, c, from) { x.strokeStyle = x.fillStyle = grain(x, c, 'pencil'); curve(x, st.p, from, () => Math.max(1.2, st.w * 0.55)); },
  crayon(x, st, c, from) { x.strokeStyle = x.fillStyle = grain(x, c, 'crayon'); curve(x, st.p, from, () => st.w * 1.25); },
  marker(x, st, c, from) {
    const nx = st.w * 0.46, ny = -st.w * 0.46, p = st.p; x.fillStyle = x.strokeStyle = c; x.lineWidth = Math.max(1, st.w * 0.3); x.lineJoin = 'round';
    for (let i = Math.max(p.length > 1 ? 1 : 0, from); i < p.length; i++) { const a = p[Math.max(0, i - 1)], b = p[i]; x.beginPath(); x.moveTo(a[0] - nx, a[1] - ny); x.lineTo(a[0] + nx, a[1] + ny); x.lineTo(b[0] + nx, b[1] + ny); x.lineTo(b[0] - nx, b[1] - ny); x.closePath(); x.fill(); x.stroke(); }
  },
  water(x, st, c, from) {
    const [r, g, b] = rgbOf(c), R = st.w * 0.95;
    dabs(st, from, Math.max(1.5, st.w * 0.22), (px, py, k) => {
      const q = R * (0.82 + rnd(k, 3) * 0.36), jx = (rnd(k, 1) - 0.5) * st.w * 0.22, jy = (rnd(k, 2) - 0.5) * st.w * 0.22, gr = x.createRadialGradient(px + jx, py + jy, 0, px + jx, py + jy, q);
      const s = `rgba(${r},${g},${b},`; gr.addColorStop(0, s + '.1)'); gr.addColorStop(0.62, s + '.12)'); gr.addColorStop(0.86, s + '.17)'); gr.addColorStop(1, s + '0)'); x.fillStyle = gr; x.beginPath(); x.arc(px + jx, py + jy, q, 0, TAU); x.fill();
    });
  },
  spray(x, st, c, from) { x.fillStyle = c; const R = st.w * 1.7 + 3, n = Math.round(5 + st.w * 0.55); dabs(st, from, Math.max(2, st.w * 0.45), (px, py, k) => { x.beginPath(); for (let i = 0; i < n; i++) { const a = rnd(k * 64 + i, 1) * TAU, d = R * Math.pow(rnd(k * 64 + i, 2), 0.75), s = 0.5 + rnd(k * 64 + i, 3) * 1.1, ax = px + Math.cos(a) * d, ay = py + Math.sin(a) * d; x.moveTo(ax + s, ay); x.arc(ax, ay, s, 0, TAU); } x.fill(); }); },
  neon(x, st, c) { x.strokeStyle = c; for (const [k, a] of [[3.4, 0.09], [2.4, 0.14], [1.6, 0.26], [1, 0.95]]) { x.globalAlpha = a; x.lineWidth = st.w * k; trace(x, st.p); x.stroke(); } x.globalAlpha = 0.92; x.strokeStyle = '#fff'; x.lineWidth = Math.max(1, st.w * 0.38); trace(x, st.p); x.stroke(); x.globalAlpha = 1; },
  spark(x, st, c, from) {
    const w = st.w; dabs(st, from, Math.max(2, w * 0.8), (px, py, k) => {
      const jx = (rnd(k, 1) - 0.5) * w * 0.9, jy = (rnd(k, 2) - 0.5) * w * 0.9; x.fillStyle = c; x.globalAlpha = 0.55 + rnd(k, 3) * 0.45; x.beginPath(); x.arc(px + jx, py + jy, w * (0.22 + rnd(k, 4) * 0.3), 0, TAU); x.fill(); x.globalAlpha = 1;
      if (rnd(k, 5) < 0.28) { const gx = px - jx, gy = py - jy, gl = Math.max(2, w * 0.55); x.strokeStyle = '#F5C518'; x.lineWidth = Math.max(1, w * 0.12); x.beginPath(); x.moveTo(gx - gl, gy); x.lineTo(gx + gl, gy); x.moveTo(gx, gy - gl); x.lineTo(gx, gy + gl); x.stroke(); }
    });
  },
  rainbow(x, st, c, from) { const p = st.p; if (p.length === 1) { x.fillStyle = 'hsl(0,90%,55%)'; x.beginPath(); x.arc(p[0][0], p[0][1], st.w / 2, 0, TAU); x.fill(); return; } x.lineWidth = st.w; for (let i = Math.max(1, from); i < p.length; i++) { const z = p[Math.max(0, i - 2)], a = p[i - 1], b = p[i]; x.strokeStyle = 'hsl(' + ((i * 5) % 360) + ',90%,55%)'; x.beginPath(); x.moveTo((z[0] + a[0]) / 2, (z[1] + a[1]) / 2); x.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); if (i === p.length - 1) x.lineTo(b[0], b[1]); x.stroke(); } }
};
function shapePath(x, n, a, b) {
  const x0 = Math.min(a[0], b[0]), y0 = Math.min(a[1], b[1]), w = Math.max(1, Math.abs(b[0] - a[0])), h = Math.max(1, Math.abs(b[1] - a[1])), cx = x0 + w / 2, cy = y0 + h / 2; x.beginPath();
  if (n === 'rect') x.rect(x0, y0, w, h);
  else if (n === 'oval') x.ellipse(cx, cy, w / 2, h / 2, 0, 0, TAU);
  else if (n === 'tri') { x.moveTo(cx, y0); x.lineTo(x0 + w, y0 + h); x.lineTo(x0, y0 + h); x.closePath(); }
  else if (n === 'star') { for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.4 : 1, t = -Math.PI / 2 + i * Math.PI / 5; x.lineTo(cx + Math.cos(t) * r * w / 2, cy + (Math.sin(t) * r + 0.05) * h / 1.9); } x.closePath(); }
  else if (n === 'heart') { const X = (u) => x0 + u * w, Y = (v) => y0 + v * h; x.moveTo(X(0.5), Y(1)); x.bezierCurveTo(X(0.18), Y(0.76), X(0), Y(0.55), X(0), Y(0.29)); x.bezierCurveTo(X(0), Y(0.1), X(0.13), Y(0), X(0.27), Y(0)); x.bezierCurveTo(X(0.38), Y(0), X(0.47), Y(0.07), X(0.5), Y(0.2)); x.bezierCurveTo(X(0.53), Y(0.07), X(0.62), Y(0), X(0.73), Y(0)); x.bezierCurveTo(X(0.87), Y(0), X(1), Y(0.1), X(1), Y(0.29)); x.bezierCurveTo(X(1), Y(0.55), X(0.82), Y(0.76), X(0.5), Y(1)); x.closePath(); }
}
function paintShape(x, st, c) {
  const a = st.p[0], b = st.p[st.p.length - 1]; x.strokeStyle = x.fillStyle = c; x.lineWidth = st.w;
  if (st.n === 'line' || st.n === 'arrow') {
    x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0] + 0.01, b[1]);
    if (st.n === 'arrow') { const t = Math.atan2(b[1] - a[1], b[0] - a[0]), l = Math.min(Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.6, 14 + st.w * 2.4); for (const s of [2.55, -2.55]) { x.moveTo(b[0], b[1]); x.lineTo(b[0] + Math.cos(t + s) * l, b[1] + Math.sin(t + s) * l); } }
    x.stroke(); return;
  }
  shapePath(x, st.n, a, b); if (st.f) x.fill(); x.stroke();
}
const stickerSize = (w) => 18 + w * 5;
function paintSticker(x, st) { const p = st.p[st.p.length - 1]; x.font = stickerSize(st.w) + 'px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#000'; x.fillText(st.s, p[0], p[1]); }

function mark(x, st, board, from) {
  if (!st.p.length) return; const c = inkOn(st.c, board), one = () => { x.lineCap = x.lineJoin = 'round'; if (st.n === 'sticker') paintSticker(x, st); else if (isShape(st.n)) paintShape(x, st, c); else (PAINT[st.n] || PAINT.pen)(x, st, c, from); };
  x.save(); const keep = st.mem && { ...st.mem }; one();
  if (st.m) { const after = st.mem; st.mem = keep || undefined; x.translate(W, 0); x.scale(-1, 1); one(); st.mem = after; } x.restore();
}
/* these are repainted whole while being drawn; the others only add their newest part */
const whole = (n) => n === 'neon' || n === 'sticker' || isShape(n);
const layered = (st) => st.o < 1 || st.n === 'neon' || st.n === 'water';

/* ── paint bucket ── */
function flood(ink, X, Y, color, o) {
  const cv = ink.cv, w = cv.width, h = cv.height, S = ink.s, px = Math.floor(X * S), py = Math.floor(Y * S); if (px < 0 || py < 0 || px >= w || py >= h) return;
  const img = ink.x.getImageData(0, 0, w, h), d = img.data, i0 = (py * w + px) * 4, sa = d[i0 + 3], sr = d[i0], sg = d[i0 + 1], sb = d[i0 + 2], vis = new Uint8Array(w * h), stack = [px, py]; let x0 = px, x1 = px, y0 = py, y1 = py;
  const same = (i) => { const a = d[i + 3]; if (a < 40 && sa < 40) return true; return Math.abs(a - sa) + (Math.abs(d[i] - sr) + Math.abs(d[i + 1] - sg) + Math.abs(d[i + 2] - sb)) * Math.min(a, sa) / 255 <= 90; };
  while (stack.length) {
    const y = stack.pop(); let a = stack.pop(); const row = y * w; while (a >= 0 && !vis[row + a] && same((row + a) * 4)) a--; a++; let up = false, down = false, b = a;
    for (; b < w && !vis[row + b] && same((row + b) * 4); b++) {
      vis[row + b] = 1;
      if (y > 0) { const q = row - w + b, m = !vis[q] && same(q * 4); if (m && !up) stack.push(b, y - 1); up = m; }
      if (y < h - 1) { const q = row + w + b, m = !vis[q] && same(q * 4); if (m && !down) stack.push(b, y + 1); down = m; }
    }
    if (b > a) { if (a < x0) x0 = a; if (b - 1 > x1) x1 = b - 1; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  /* reach a little way under the soft edge of the lines, so no pale rim is left */
  const grow = Math.max(1, Math.round(S * 0.9)); for (let g = 1; g <= grow; g++) { for (let y = Math.max(0, y0 - g); y <= Math.min(h - 1, y1 + g); y++) for (let a = Math.max(0, x0 - g), e = Math.min(w - 1, x1 + g); a <= e; a++) { const q = y * w + a; if (vis[q]) continue; if ((a && vis[q - 1] && vis[q - 1] <= g) || (a < w - 1 && vis[q + 1] && vis[q + 1] <= g) || (y && vis[q - w] && vis[q - w] <= g) || (y < h - 1 && vis[q + w] && vis[q + w] <= g)) vis[q] = g + 1; } }
  const [r, gg, bb] = rgbOf(color);
  for (let y = Math.max(0, y0 - grow); y <= Math.min(h - 1, y1 + grow); y++) for (let a = Math.max(0, x0 - grow), e = Math.min(w - 1, x1 + grow); a <= e; a++) {
    const v = vis[y * w + a]; if (!v) continue; const i = (y * w + a) * 4, da = d[i + 3] / 255; let A, m;
    if (v === 1) { A = o + da * (1 - o); m = A ? o / A : 1; if (da < 0.16) { A = o; m = 1; } } else { if (da >= 1) continue; A = da + o * (1 - da); m = A ? o * (1 - da) / A : 0; }
    d[i] = d[i] * (1 - m) + r * m; d[i + 1] = d[i + 1] * (1 - m) + gg * m; d[i + 2] = d[i + 2] * (1 - m) + bb * m; d[i + 3] = A * 255;
  }
  ink.x.putImageData(img, 0, 0);
}

/* ── lifting a piece of the drawing and putting it somewhere else ── */
function boxOf(p) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of p) { a = Math.min(a, q[0]); b = Math.min(b, q[1]); c = Math.max(c, q[0]); d = Math.max(d, q[1]); } return { x: a, y: b, w: c - a, h: d - b, cx: (a + c) / 2, cy: (b + d) / 2 }; }
const poly = (x, p) => { x.beginPath(); p.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]))); x.closePath(); };
/* the one colour that surrounds the loop, if there is one */
function around(d, w, h, s, p) {
  const seen = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8)); for (let q = 0; q < n; q++) { const X = Math.round((a[0] + (b[0] - a[0]) * q / n) * s), Y = Math.round((a[1] + (b[1] - a[1]) * q / n) * s); if (X >= 0 && Y >= 0 && X < w && Y < h) { const k = (Y * w + X) * 4; seen.push([d[k], d[k + 1], d[k + 2], d[k + 3]]); } } }
  if (seen.length < 6) return null; const near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) + Math.abs(a[3] - b[3]) < 24; for (const c of [seen[0], seen[seen.length >> 1], seen[seen.length >> 2]]) if (c[3] > 225 && seen.filter((q) => near(q, c)).length > seen.length * 0.7) return c; return null;
}
function lift(ink, p, leave) {
  const w = ink.cv.width, h = ink.cv.height, c = mk(w, h), x = c.getContext('2d'); x.setTransform(ink.s, 0, 0, ink.s, 0, 0); x.save(); poly(x, p); x.clip(); x.drawImage(ink.cv, 0, 0, W, H); x.restore();
  const bg = around(ink.x.getImageData(0, 0, w, h).data, w, h, ink.s, p);
  if (bg) { const im = x.getImageData(0, 0, w, h), d = im.data; for (let i = 0; i < d.length; i += 4) { if (!d[i + 3]) continue; const q = Math.max(Math.abs(d[i] - bg[0]), Math.abs(d[i + 1] - bg[1]), Math.abs(d[i + 2] - bg[2])); if (q < 10) d[i + 3] = 0; else if (q < 70) { const a = q / 70; for (let k = 0; k < 3; k++) d[i + k] = Math.max(0, Math.min(255, bg[k] + (d[i + k] - bg[k]) / a)); d[i + 3] *= a; } } x.putImageData(im, 0, 0); }
  if (!leave) { ink.x.save(); ink.x.globalCompositeOperation = 'destination-out'; ink.x.fillStyle = '#000'; poly(ink.x, p); ink.x.fill(); if (bg) { ink.x.globalCompositeOperation = 'source-over'; ink.x.fillStyle = `rgba(${bg[0]},${bg[1]},${bg[2]},${bg[3] / 255})`; ink.x.fill(); ink.x.lineWidth = 1.5; ink.x.strokeStyle = ink.x.fillStyle; ink.x.stroke(); } ink.x.restore(); } return c;
}
function drop(x, piece, p, t) { if (!t[2]) return; const b = boxOf(p); x.save(); x.translate(b.cx + t[0], b.cy + t[1]); x.scale(t[2], t[2]); x.translate(-b.cx, -b.cy); x.drawImage(piece, 0, 0, W, H); x.restore(); }

/* ── one sheet of ink ── */
class Ink {
  constructor(canvas, scale) { this.cv = canvas; this.s = scale; canvas.width = W * scale; canvas.height = H * scale; this.x = canvas.getContext('2d'); this.x.setTransform(scale, 0, 0, scale, 0, 0); this.pad = null; }
  base() { this.x.setTransform(this.s, 0, 0, this.s, 0, 0); }
  clear() { this.base(); this.x.clearRect(0, 0, W, H); }
  copyFrom(c) { this.base(); this.x.save(); this.x.globalCompositeOperation = 'copy'; this.x.drawImage(c, 0, 0, W, H); this.x.restore(); }
  snapshot() { const c = mk(this.cv.width, this.cv.height); c.getContext('2d').drawImage(this.cv, 0, 0); return c; }
  apply(st, board) {
    const x = this.x; st.mem = undefined; this.base();
    if (st.n === 'clear') return this.clear(); if (st.n === 'board' || !st.p.length) return;
    if (st.n === 'fill') { try { const c = inkOn(st.c, board); flood(this, st.p[0][0], st.p[0][1], c, st.o); if (st.m) flood(this, W - st.p[0][0], st.p[0][1], c, st.o); } catch (e) { console.warn('fill', e); } return; }
    if (st.n === 'cut') { if (st.p.length > 2) drop(x, lift(this, st.p, st.k2), st.p, st.t); return; }
    if (st.n === 'erase') { x.save(); x.globalCompositeOperation = 'destination-out'; mark(x, st, board, 0); x.restore(); return; }
    if (!layered(st)) return mark(x, st, board, 0);
    if (!this.pad) { this.pad = mk(this.cv.width, this.cv.height); this.px = this.pad.getContext('2d'); this.px.setTransform(this.s, 0, 0, this.s, 0, 0); }
    this.px.clearRect(0, 0, W, H); mark(this.px, st, board, 0); x.save(); x.globalAlpha = st.o; x.drawImage(this.pad, 0, 0, W, H); x.restore();
  }
}
const boardOf = (steps, n) => { for (let i = Math.min(n === undefined ? steps.length : n, steps.length) - 1; i >= 0; i--) if (steps[i].n === 'board') return steps[i].s; return 'paper'; };
/* a finished picture of any size from its steps */
function render(steps, scale) {
  const board = boardOf(steps), ink = new Ink(mk(1, 1), scale); let from = 0; for (let i = steps.length - 1; i > 0; i--) if (steps[i].n === 'clear') { from = i; break; }
  for (let i = from; i < steps.length; i++) ink.apply({ ...steps[i] }, board);
  const out = mk(W * scale, H * scale), x = out.getContext('2d'); x.setTransform(scale, 0, 0, scale, 0, 0); paintBoard(x, board); x.drawImage(ink.cv, 0, 0, W, H); return out;
}
window.PictInk = { W, H, INK, BRUSHES, SHAPES, BOARDS, BOARD_COLOR, isBrush, isShape, isDark, inkOn, Ink, mark, whole, layered, lift, drop, boxOf, boardOf, render, paintBoard, cleanStep, cleanPoints, stickerSize, rgbOf, mk };
})();
