/* Living Portrait: movement. "Motion" is what the portrait does by itself,
   "touch" is what it does under a cursor or fingers.
   Positions are measured in cell widths, so everything looks the same on any screen. */
import { clamp, depthOf } from './base.js';
import { assign } from './styles.js';
import { rgbOf } from './render.js';

const MAXP = 900, TAU = 6.28318;
/* how each touch feels: life = frames it stays loose, air = drift, rise = upward lift, grip = pull towards home while loose,
   wake = how much of the cursor's own speed is passed on, motes = chance of a speck breaking off */
const FLOW = {
  repel: { drag: 0.09, life: 17, air: 0.022, rise: 0, grip: 0.006, wake: 0.05, motes: 0.5, hold: 1, edge: 0 }, pull: { drag: 0.12, life: 12, air: 0.02, rise: 0, grip: 0.003, wake: 0.06, motes: 0.3, hold: 1, edge: 0 },
  swirl: { drag: 0.085, life: 20, air: 0.018, rise: 0, grip: 0.004, wake: 0.05, motes: 0.4, hold: 1, edge: 0 }, scatter: { drag: 0.045, life: 30, air: 0.034, rise: 0, grip: 0.0012, wake: 0.32, motes: 0.16, hold: 1.7, edge: 0.5 },
  dust: { drag: 0.045, life: 50, air: 0.062, rise: 0.026, grip: 0.0005, wake: 0.3, motes: 0.22, hold: 1.2, edge: 0.95 }
};
const mix = (a, b, k) => a + (b - a) * k;
const ease = (t) => t * t * (3 - 2 * t);
const rnd = () => Math.random();
const hash = (i) => { let h = Math.imul(i | 0, 374761393); h = Math.imul(h ^ (h >>> 13), 1274126177); h = Math.imul(h ^ (h >>> 16), 2246822519); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };

export const MOTIONS = {
  none: 'Still', heartbeat: 'Heartbeat', breathe: 'Breathing', wind: 'Wind', depth: '3D depth', type: 'Type it out', rain: 'Matrix rain',
  explode: 'Explode & rebuild', galaxy: 'Galaxy', ripple: 'Water ripple', snow: 'Snow', petals: 'Petals', fire: 'Fire', music: 'Music', voice: 'Blow or speak'
};
export const TOUCHES = {
  repel: 'Push', pull: 'Pull', swirl: 'Swirl', scatter: 'Scatter', dust: 'Dissolve', magnify: 'Magnifier', hole: 'Black hole', torch: 'Torch', paint: 'Paint colour', secret: 'Secret message', off: 'Off'
};

/* a hand that plays the touch effect by itself, so a video or GIF shows it. q runs from 0 to 1 over the clip.
   The loose effects stop before the end, so the portrait is whole again when it loops. */
export function guideAt(touch, q, f) {
  const F = f.face(), W = f.W, H = f.H, fx = F ? F.x : W / 2, fy = F ? F.y : H * 0.4, run = (a, b) => clamp((q - a) / (b - a), 0, 1);
  if (touch === 'paint' || touch === 'secret') {                    // row by row across the whole portrait
    const end = touch === 'paint' ? 0.86 : 0.5; if (q < 0.03 || q > end) return null; const rows = touch === 'paint' ? 5 : 2, u = run(0.03, end) * rows, r = Math.min(rows - 1, u | 0), k = u - r;
    return { x: W * (r % 2 ? 1 - k : k), y: H * (touch === 'paint' ? (r + 0.5) / rows : 0.36 + r * 0.28) };
  }
  if (touch === 'magnify' || touch === 'torch' || touch === 'hole') { if (touch === 'hole' && q > 0.8) return null; const a = q * TAU; return { x: fx + W * 0.24 * Math.sin(a), y: clamp(fy + H * 0.1 + H * 0.16 * Math.sin(a * 2), 0, H) }; }
  if (touch === 'pull') { if (q < 0.05 || q > 0.6) return null; const k = ease(run(0.05, 0.3)); return { x: mix(W * 0.9, fx, k), y: mix(H * 0.85, fy + H * 0.06, k) }; }
  if (q < 0.05 || q > 0.64) return null; const u = run(0.05, 0.64); return { x: W * (0.5 + 0.34 * Math.cos(u * TAU * 1.25)), y: H * (0.16 + 0.62 * u) };
}
/* a steady made-up beat or breath, for places where there is no song and no microphone */
/* what a microphone or a song sounds like right now, as { level, bass, mid, treble, bands[32] }, all 0..1 */
export function hear(s, bins, wave) {
  let e = 0; for (let i = 0; i < wave.length; i += 2) { const v = (wave[i] - 128) / 128; e += v * v; }
  const lv = Math.min(1, Math.sqrt(e / (wave.length / 2)) * 2.6), avg = (a, b) => { let t = 0; for (let i = a; i < b; i++) t += bins[i]; return t / (b - a) / 255; }, up = (o, v) => o + (v - o) * (v > o ? 0.6 : 0.16);
  s.level = up(s.level, lv); s.bass = up(s.bass, Math.pow(avg(1, 6), 1.6)); s.mid = up(s.mid, avg(8, 60)); s.treble = up(s.treble, avg(80, 240));
  for (let i = 0; i < 32; i++) { const a = Math.floor(1 + Math.pow(i / 32, 1.8) * 260), b = Math.max(a + 1, Math.floor(1 + Math.pow((i + 1) / 32, 1.8) * 260)); s.bands[i] = up(s.bands[i], avg(a, b)); }
  return s;
}
export function beat(s, t, kind) {
  if (kind === 'voice') { const c = t % 5; s.level = c < 0.8 ? 0.09 + 0.24 * Math.sin(c / 0.8 * 3.1416) : 0; return s; }
  const b = (t * 1.8) % 1, k = Math.exp(-b * 4.5), h = Math.exp(-((t * 3.6) % 1) * 6); s.bass = 0.85 * k; s.mid = 0.34 + 0.16 * Math.sin(t * 2.3); s.treble = 0.3 * h; s.level = 0.25 + 0.4 * k;
  for (let i = 0; i < 32; i++) s.bands[i] = clamp((0.75 - i * 0.013) * (0.35 + 0.65 * k) * (0.7 + 0.3 * Math.sin(t * 3.1 + i * 0.9)), 0, 1); return s;
}
/* how long one full round of a movement takes and where a clip should begin, in seconds */
const ROUND = { type: [0, 14], galaxy: [3.6, 12.4], explode: [0.5, 5], rain: [0, 7] };
/* the moment that shows each movement best in a picture: [seconds on its clock, seconds to play before it] */
const BEST = { heartbeat: [0.15, 0], breathe: [2.2, 0], wind: [2, 0], depth: [2, 1], type: [7.6, 0], rain: [6.6, 0], explode: [0.86, 0.04], galaxy: [7.5, 0], ripple: [3, 0], snow: [6, 6], petals: [3, 0], fire: [3, 2], music: [1.12, 0], voice: [0.24, 0.24] };

/* the portrait posed with its touch effect and its movement, for a picture. The one on screen is left alone. */
export function posed(src, look) {
  const f = new Field(), L = { ...look, auto: false, speed: 1 }; f.setGrid(src.cols, src.rows, src.aspect, src.set); f.setFrame(src.frame, L, false); f.whole = src.whole;
  const mine = L.touch === 'paint' && src.painted; if (mine) { f.paint.set(src.paint); f.painted = true; }
  let ms = 1000; const go = (n, dt) => { for (let i = 0; i < n; i++) { ms += 16.667 * dt; if (L.motion === 'music' || L.motion === 'voice') beat(f.sound, f.clock, L.motion); f.step(ms, dt, L); } };
  const [at, warm] = BEST[L.motion] || [0, 0], loose = !!FLOW[L.touch], lens = L.touch === 'magnify' || L.touch === 'hole', hand = L.touch === 'off' || mine ? 0 : L.touch === 'secret' ? 1 : loose ? 40 : lens ? 34 : L.touch === 'paint' ? 40 : 1, F = f.face(), W = f.W, H = f.H, fx = F ? F.x : W / 2, fy = F ? F.y : H * 0.4, fw = F ? F.w : W * 0.3;
  f.clock = Math.max(0, at - warm - hand / 60); if (L.motion === 'ripple') f.drops = [{ x: W * 0.36, y: H * 0.36, t: at - 1, k: 1.3 }, { x: W * 0.68, y: H * 0.66, t: at - 0.55, k: 1.2 }];
  if (warm > 0.3) go(Math.round(warm * 20), 3); else if (warm) go(Math.round(warm * 60), 1);
  if (L.touch === 'secret') f.reveal = 1; f.guide = { boost: 5 };
  const point = (x, y) => { const p = f.pointers.get(1); if (p) { p.x = x; p.y = y; } else f.touchAt(1, x, y); };
  for (let i = 0; i < hand; i++) {
    const k = i / hand;
    if (L.touch === 'scatter' || L.touch === 'dust') { if (k < 0.7) point(W * mix(0.92, 0.7, k / 0.7), H * mix(0.12, 0.85, k / 0.7)); else f.pointers.clear(); }
    else if (L.touch === 'paint') { const g = guideAt('paint', 0.03 + k * 0.5, f); if (g) point(g.x, g.y); }
    else if (L.touch === 'magnify' || L.touch === 'torch') point(fx, fy + H * 0.02);
    else if (loose || L.touch === 'hole') point(clamp(fx + fw * 0.95, W * 0.2, W * 0.86), clamp(fy + fw * 1.05, H * 0.2, H * 0.85));
    go(1, 1);
  }
  if (!hand) go(1, 1);
  /* these movements take the whole portrait apart: the face stays, and the movement happens around it */
  if (L.motion === 'explode' || L.motion === 'galaxy' || L.motion === 'voice') for (let i = 0, j = 0; i < f.n; i++, j += 4) {
    const d = Math.hypot((f.hx[i] - fx) / 1.05, f.hy[i] - (fy - fw * 0.12)) / fw, k = ease(clamp((d - 0.8 - hash(i * 13) * 0.45) / 0.9, 0, 1)); if (k >= 1) continue;
    f.pos[j] = mix(f.hx[i], f.pos[j], k); f.pos[j + 1] = mix(f.hy[i], f.pos[j + 1], k); f.pos[j + 2] = mix(f.ga.z[i], f.pos[j + 2], k); for (let q = 0; q < 3; q++) f.col[j + q] = mix(f.base[i * 3 + q], f.col[j + q], k); f.col[j + 3] = mix(f.ga.a[i] * 255, f.col[j + 3], k); if (k < 0.5) f.gly[i] = f.ga.g[i];
  }
  return f;
}

export class Field {
  constructor() { this.n = 0; this.pointers = new Map(); this.time = 0; this.tilt = null; this.sound = { level: 0, bass: 0, mid: 0, treble: 0, bands: new Float32Array(32) }; this.lastTouch = -1e9; this.shocks = []; this.motes = []; this.guide = null; this.reveal = 0; }

  /* new size or new style: everything starts at rest */
  setGrid(cols, rows, aspect, set) {
    const n = cols * rows, m = n + MAXP; this.cols = cols; this.rows = rows; this.aspect = aspect; this.set = set; this.n = n; this.W = cols; this.H = rows * aspect;
    const F = () => new Float32Array(n);
    this.hx = F(); this.hy = F(); this.ox = F(); this.oy = F(); this.vx = F(); this.vy = F(); this.infl = F(); this.zoom = F();
    this.ang = F(); this.r1 = F(); this.r2 = F(); this.r3 = F(); this.flag = new Uint8Array(n); this.latch = new Uint8Array(n); this.list = new Int32Array(n); this.cnt = 0; this.swap = new Int16Array(n).fill(-1);
    this.ga = { g: new Uint16Array(n), a: F(), z: F(), t: F() }; this.base = new Uint8Array(n * 3); this.paint = F(); this.painted = false;
    this.pos = new Float32Array(m * 4); this.col = new Uint8Array(m * 4); this.gly = new Uint16Array(m); this.shade = new Uint8Array(m); this.rest = new Uint8Array(n).fill(255); this.shocks = []; this.motes = []; this.total = n;
    const jit = set.kind === 'typewriter' ? 0.09 : 0, stag = set.kind === 'halftone';
    for (let i = 0; i < n; i++) {
      const c = i % cols, r = (i / cols) | 0; this.ang[i] = hash(i * 7 + 1) * TAU; this.r1[i] = hash(i * 7 + 2); this.r2[i] = hash(i * 7 + 3); this.r3[i] = hash(i * 7 + 4);
      this.hx[i] = c + 0.5 + (stag && r & 1 ? 0.5 : 0) + (hash(i * 3 + 1) - 0.5) * jit; this.hy[i] = (r + 0.5) * aspect + (hash(i * 5 + 2) - 0.5) * jit;
    }
    this.frame = null; this.resetMotion();
  }
  resetMotion() {
    this.clock = 0; this.parts = []; this.ex = null; this.heat = null; this.drops = []; this.wake = 0; this.boom = null; this.pack = null; this.rank = null; this.cols3 = null; this.windW = null; this.depth = null; this.yaw = 0; this.pitch = 0; this.nextAuto = 0; this.lobeP = 0;
  }
  /* a take: the movement starts at its beginning and a guided hand shows the touch effect until endTake.
     Returns how much faster the movement has to run so that a whole round fits. */
  startTake(look, secs) {
    this.endTake(); this.kept = this.painted ? Float32Array.from(this.paint) : null; if (look.touch === 'paint') this.clearPaint(); this.pointers.clear(); this.resetMotion();
    const r = ROUND[look.motion]; if (r) this.clock = r[0]; this.guide = { secs, from: 0, p: null, boost: 5 }; return r ? Math.max(1, r[1] / secs / look.speed) : 1;
  }
  endTake() { if (!this.guide) return; this.guide = null; this.reveal = 0; this.lamp = null; this.clearPaint(); if (this.kept) { this.paint.set(this.kept); this.painted = true; } this.kept = null; }
  /* new tones on the same grid (a video frame, a morph step, a new photo) */
  setFrame(f, look, live) {
    this.frame = f; if (f.ga) for (const k of ['g', 'a', 'z', 't']) this.ga[k].set(f.ga[k]); else assign(this.set, f, this.ga, live); this.recolour(look);
    const { a, t } = this.ga; for (let i = 0; i < this.n; i++) this.rest[i] = a[i] > 0 ? Math.min(255, Math.pow(t[i], 1.15) / a[i] * 255) : 255;
    if (!live) { this.depth = this.windW = this.rank = this.pack = null; }
    this.dirty = true;
  }
  recolour(k) {
    const f = this.frame; if (!f) return; const n = this.n, b = this.base, ink = rgbOf(k.ink), ink2 = rgbOf(k.ink2);
    if (this.set.kind === 'emoji') b.fill(255);
    else if (k.colorful && k.touch !== 'paint') b.set(f.rgb);
    else for (let i = 0; i < n; i++) { const t = k.gradient ? clamp((((i / this.cols) | 0) / this.rows) * 0.8 + (i % this.cols) / this.cols * 0.2, 0, 1) : 0; for (let j = 0; j < 3; j++) b[i * 3 + j] = mix(ink[j], ink2[j], t); }
    if (this.set.kind === 'mosaic') for (let i = 0; i < n; i++) { const s = 0.82 + hash(i * 11 + 3) * 0.36; for (let j = 0; j < 3; j++) b[i * 3 + j] = clamp(b[i * 3 + j] * s, 0, 255); }
    this.dirty = true;
  }
  setMessage(text) {
    if (this.msgKey === text + this.n + this.cols) return;
    const F = document.fonts; if (F && F.check && !F.check('700 40px Caveat', text) && this.asked !== text) { this.asked = text; F.load('700 40px Caveat', text).then(() => { this.msgKey = ''; this.dirty = true; }).catch(() => {}); }   // drawn again once the handwriting has arrived
    this.msgKey = text + this.n + this.cols; const w = this.cols * 3, h = Math.round(this.H * 3), c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }), words = (text || 'I love you').trim().split(/\s+/); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
    let size = h * 0.4, lines = [];
    const wrap = () => { x.font = '700 ' + size + 'px Caveat, cursive'; lines = []; let l = ''; words.forEach((q) => { const t = l ? l + ' ' + q : q; if (x.measureText(t).width > w * 0.92 && l) { lines.push(l); l = q; } else l = t; }); if (l) lines.push(l); return lines.length * size * 0.95 > h * 0.94 || lines.some((q) => x.measureText(q).width > w * 0.94); };
    while (wrap() && size > 6) size *= 0.92;
    lines.forEach((l, i) => x.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 0.95));
    const d = x.getImageData(0, 0, w, h).data; this.msg = new Uint8Array(this.n);
    for (let i = 0; i < this.n; i++) { const px = clamp(Math.round((i % this.cols + 0.5) * 3), 0, w - 1), py = clamp(Math.round((((i / this.cols) | 0) + 0.5) * this.aspect * 3), 0, h - 1); this.msg[i] = d[(py * w + px) * 4 + 3] > 110 ? 1 : 0; }
  }

  /* pointers */
  touchAt(id, x, y, down) {
    const p = this.pointers.get(id) || { x, y, px: x, py: y, sx: x, sy: y, vx: 0, vy: 0, rest: 0 }; p.x = x; p.y = y; if (down) { p.held = true; this.press = { x, y }; }
    this.pointers.set(id, p); this.lastTouch = performance.now();
  }
  /* letting go: whatever was gathered springs apart */
  release(id) { const p = this.pointers.get(id); if (p && p.held) { p.held = false; if (this.mode === 'pull') { p.rest = 26; this.shocks.push({ x: p.x, y: p.y, r: 0, k: 1.5 }); } } }
  touchEnd(id) { this.release(id); this.pointers.delete(id); this.lastTouch = performance.now(); }
  tap(x, y, look) {
    if (look.motion === 'explode') this.burst(x, y, 1);
    if (look.motion === 'ripple') this.drops.push({ x, y, t: this.clock, k: 1.3 });
    if (look.motion === 'type' || look.motion === 'galaxy') this.clock = look.motion === 'galaxy' ? 4 : 0;
  }
  loose() { if (!this.ex) { const F = () => new Float32Array(this.n); this.ex = F(); this.ey = F(); this.evx = F(); this.evy = F(); } }
  burst(x, y, k) {
    this.loose(); const R = Math.max(this.W, this.H);
    for (let i = 0; i < this.n; i++) {
      if (!this.ga.a[i]) continue; const dx = this.hx[i] - x, dy = this.hy[i] - y, d = Math.hypot(dx, dy) || 1, a = this.ang[i], s = k * R * (0.012 + 0.03 * hash(i * 7 + 5)) * (0.45 + 0.9 * Math.exp(-d / (R * 0.45)));
      this.evx[i] += (dx / d * 0.8 + Math.cos(a) * 0.55) * s; this.evy[i] += (dy / d * 0.8 + Math.sin(a) * 0.55 - 0.15) * s;
    }
    this.boom = { t: this.clock };
  }

  /* is anything still moving? */
  busy(look) { return this.dirty || this.cnt > 0 || this.motes.length > 0 || this.shocks.length > 0 || this.pointers.size > 0 || look.motion !== 'none' || (look.auto && look.touch !== 'off') || (look.touch === 'torch'); }

  step(ms, dt, look) {
    this.time = ms / 1000; const t = performance.now(); let list = [];
    if (look.touch !== 'off') {
      if (this.pointers.size) list = Array.from(this.pointers.values());
      else if (this.guide && this.guide.secs) {
        const G = this.guide; if (!G.from) G.from = ms; const q = (ms - G.from) / 1000 / G.secs, at = guideAt(look.touch, q, this); this.reveal = look.touch === 'secret' ? ease(clamp((q - 0.48) / 0.14, 0, 1)) : 0;
        if (at) { const p = G.p || (G.p = { px: at.x, py: at.y, sx: at.x, sy: at.y, vx: 0, vy: 0, rest: 0 }); p.x = at.x; p.y = at.y; list = [p]; } else if (G.p) { if (look.touch === 'pull') this.shocks.push({ x: G.p.x, y: G.p.y, r: 0, k: 1.5 }); G.p = null; }
      } else if (look.auto && t - this.lastTouch > 2200) {
        const g = this.ghost || (this.ghost = { x: this.W / 2, y: this.H / 2, px: this.W / 2, py: this.H / 2, sx: this.W / 2, sy: this.H / 2, vx: 0, vy: 0, rest: 0, ghost: true });
        g.x = this.W * (0.5 + 0.3 * Math.sin(ms * 0.00052) + 0.08 * Math.sin(ms * 0.0017)); g.y = this.H * (0.5 + 0.32 * Math.sin(ms * 0.00071 + 1.3) + 0.06 * Math.sin(ms * 0.0021)); list = [g];
      }
    }
    const top = this.W * 0.1;
    list.forEach((p) => { p.sx = p.px; p.sy = p.py; p.vx = clamp(p.vx * 0.5 + (p.x - p.px) / dt * 0.5, -top, top); p.vy = clamp(p.vy * 0.5 + (p.y - p.py) / dt * 0.5, -top, top); p.px = p.x; p.py = p.y; p.rest = Math.max(0, p.rest - dt); });
    this.mode = look.touch; if (this.press) { if (FLOW[look.touch] && look.touch !== 'pull') this.shocks.push({ ...this.press, r: 0, k: 1 }); this.press = null; }
    this.now = list; this.physics(dt, look, list); this.clock += dt / 60 * look.speed; this.compose(dt, look, list); this.dirty = false;
  }

  physics(dt, look, list) {
    if (FLOW[look.touch]) this.flow(dt, look, list); else for (let i = 0, q = Math.ceil(dt); i < q; i++) this.lens(dt / q, look, list);   // small steps: the springs would tear apart when frames are slow
  }
  wakeUp(i) { if (!this.flag[i]) { this.flag[i] = 1; this.list[this.cnt++] = i; } }
  sleep(k) { const i = this.list[k]; this.ox[i] = this.oy[i] = this.vx[i] = this.vy[i] = this.infl[i] = this.zoom[i] = 0; this.latch[i] = 0; this.swap[i] = -1; this.flag[i] = 0; this.list[k] = this.list[--this.cnt]; this.dirty = true; }

  /* Loose particles. A touch gives each character a push of its own; it then drifts on a slow
     swirling current, tires, and only then is drawn home. "infl" is how loose it still is. */
  flow(dt, look, list) {
    const { cols, rows, aspect, hx, hy, ox, oy, vx, vy, infl, latch, ang, list: L } = this, mode = look.touch, F = FLOW[mode], S = this.W / 120, R = look.reach * this.W, R2 = R * R, a = this.ga.a, T = this.time, pow = look.strength;
    const scan = (x0, y0, x1, y1, hit) => { const c0 = Math.max(0, Math.floor(x0)), c1 = Math.min(cols - 1, Math.floor(x1)), r0 = Math.max(0, Math.floor(y0 / aspect)), r1 = Math.min(rows - 1, Math.floor(y1 / aspect)); for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) { const i = r * cols + c; if (a[i] && !this.flag[i] && hit(hx[i], hy[i])) this.wakeUp(i); } };
    /* the whole stroke since the last frame counts, so a quick flick leaves no gaps */
    for (const p of list) {
      p.lx = p.x - p.sx; p.ly = p.y - p.sy; p.ll = p.lx * p.lx + p.ly * p.ly; p.sp = Math.hypot(p.vx, p.vy);
      scan(Math.min(p.x, p.sx) - R, Math.min(p.y, p.sy) - R, Math.max(p.x, p.sx) + R, Math.max(p.y, p.sy) + R, (x, y) => { const u = p.ll > 0.01 ? clamp(((x - p.sx) * p.lx + (y - p.sy) * p.ly) / p.ll, 0, 1) : 1; return (x - p.sx - p.lx * u) ** 2 + (y - p.sy - p.ly * u) ** 2 < R2; });
    }
    /* a tap sends one soft ring outwards */
    const wide = R * 0.42, far = R * 2.6;
    for (const w of this.shocks) { w.r += R * 0.085 * dt; const o = w.r + wide; scan(w.x - o, w.y - o, w.x + o, w.y + o, (x, y) => Math.abs(Math.hypot(x - w.x, y - w.y) - w.r) < wide); }
    this.shocks = this.shocks.filter((w) => w.r < far);
    const calm = Math.exp(-F.drag * dt), home = 0.34 - 0.23 * look.bounce, k1 = TAU / (this.W * 0.3), k2 = TAU / (this.W * 0.13), shuffle = this.set.mode === 'shape' || this.set.mode === 'ramp', lim = this.W * 0.09;
    for (let k = 0; k < this.cnt;) {
      const i = L[k], rv = this.r1[i], light = 0.6 + 0.9 * this.r2[i], own = F.edge ? R : R * (0.5 + 0.55 * this.r3[i]), x = hx[i] + ox[i], y = hy[i] + oy[i]; let fx = 0, fy = 0, e = infl[i], near = false;
      for (const p of list) {
        if (p.rest > 0) continue; const u = p.ll > 0.01 ? clamp(((x - p.sx) * p.lx + (y - p.sy) * p.ly) / p.ll, 0, 1) : 1; let dx = x - p.sx - p.lx * u, dy = y - p.sy - p.ly * u, d = Math.hypot(dx, dy);
        const hold = (hx[i] - p.x) ** 2 + (hy[i] - p.y) ** 2 < own * own * F.hold; if (hold) near = true; if (d >= own) continue;
        if (d < 0.2) { dx = Math.cos(ang[i]); dy = Math.sin(ang[i]); d = 1; } const ux = dx / d, uy = dy / d, q = 1 - Math.min(d, own) / own, s = q * q * (3 - 2 * q), g = pow * S * light * (p.ghost ? 0.7 : 1), n = Math.cos(ang[i] * 5 + T * 1.7) * 0.45;
        if (mode === 'repel') { const f = 1.05 * g * s; fx += (ux - uy * n) * f; fy += (uy + ux * n) * f; e = Math.max(e, Math.min(1, s * 1.3)); }
        else if (mode === 'pull') { const orbit = R * (0.05 + 0.3 * rv * rv), f = 0.62 * g * clamp((d - orbit) / (R * 0.3), -1, 1) * (0.4 + q), t = 0.3 * g * (rv > 0.12 ? 1 : -1); fx += -ux * f - uy * t; fy += -uy * f + ux * t; e = Math.max(e, 0.35 + 0.65 * s); }
        else if (mode === 'swirl') { const t = 0.72 * g * (0.35 + s), f = 0.3 * g * clamp((d - R * (0.25 + 0.6 * rv)) / (R * 0.3), -1, 1); fx += -uy * t - ux * f; fy += ux * t - uy * f; e = Math.max(e, 0.3 + 0.7 * s); }
        else if (!latch[i] && q > rv * F.edge) {                    // scatter and dissolve: one kick each, then the air takes over
          latch[i] = 1; e = 1; const b = (mode === 'dust' ? 0.55 : 1.5) * g * (0.5 + 1.1 * rv), h = ang[i]; vx[i] += (ux * 0.8 + Math.cos(h) * 0.7) * b; vy[i] += (uy * 0.8 + Math.sin(h) * 0.7) * b - (mode === 'dust' ? 0.12 : 0.2) * S;
          vx[i] += p.vx * F.wake * light; vy[i] += p.vy * F.wake * light; if (rnd() < F.motes) this.mote(i, vx[i], vy[i]);
        }
        if (mode !== 'scatter' && mode !== 'dust') { fx += p.vx * F.wake * s * light; fy += p.vy * F.wake * s * light; if (p.sp > 1.6 * S && rnd() < F.motes * s * dt * 0.05) this.mote(i, p.vx * 0.3, p.vy * 0.3); }
      }
      for (const w of this.shocks) { const dx = x - w.x, dy = y - w.y, d = Math.hypot(dx, dy) || 1, h = Math.abs(d - w.r); if (h >= wide) continue; const f = (1 - h / wide) * (1 - w.r / far) * w.k * 0.62 * pow * S * light; fx += dx / d * f; fy += dy / d * f; e = Math.max(e, (1 - w.r / far) * 0.7); }
      if (!near && e < 0.5) latch[i] = 0;                             // one kick per visit, however fast the screen is
      if (!(near && latch[i])) e *= Math.exp(-dt / (F.life * (0.45 + 1.2 * rv)));
      /* the current: two slow swirls, stronger while loose */
      if (e > 0.02) { const c = F.air * S * e * light; fx += (Math.cos(y * k1 + T * 0.9 + Math.sin(x * k1)) + 0.6 * Math.cos(y * k2 - T * 1.3 + rv * 2)) * c; fy += (Math.cos(x * k1 - T * 0.7 + Math.sin(y * k1 + 2)) + 0.6 * Math.cos(x * k2 + T * 1.1 + rv * 2)) * c - F.rise * S * e * light; }
      const tame = (1 - e) * (1 - e), kh = (F.grip + (0.03 + 0.05 * rv) * tame), slow = calm * Math.exp(-home * tame * dt);
      vx[i] = clamp((vx[i] + (fx - ox[i] * kh) * dt) * slow, -lim, lim); vy[i] = clamp((vy[i] + (fy - oy[i] * kh) * dt) * slow, -lim, lim); ox[i] += vx[i] * dt; oy[i] += vy[i] * dt; infl[i] = e; this.zoom[i] = 0;
      if (!(Math.abs(ox[i]) < 1e4 && Math.abs(oy[i]) < 1e4)) ox[i] = oy[i] = vx[i] = vy[i] = 0;
      const v = Math.abs(vx[i]) + Math.abs(vy[i]); if (shuffle && e > 0.2 && v > 0.25 * S) { if (rnd() < 0.07 * dt) this.swap[i] = 1 + (rnd() * (this.set.count - 1) | 0); } else if (e < 0.12) this.swap[i] = -1;
      if (e < 0.02 && v < 0.02 && Math.abs(ox[i]) + Math.abs(oy[i]) < 0.05) this.sleep(k); else k++;
    }
  }
  /* a speck of dust that breaks off, floats and fades */
  mote(i, vx, vy) { if (this.motes.length >= 420) return; const c = i * 3, b = this.base, h = rnd() * TAU, s = this.W / 120 * 0.35; this.motes.push({ x: this.hx[i] + this.ox[i], y: this.hy[i] + this.oy[i], vx: vx * 0.7 + Math.cos(h) * s, vy: vy * 0.7 + Math.sin(h) * s, z: 0.22 + rnd() * 0.4, t: 0, life: 45 + rnd() * 75, r: b[c], g: b[c + 1], b: b[c + 2] }); }
  drawMotes(dt, look) {
    if (!this.motes.length) return; const S = this.W / 120, T = this.time, k = TAU / (this.W * 0.22), slow = Math.exp(-0.045 * dt);
    this.motes = this.motes.filter((m) => { m.t += dt; if (m.t >= m.life) return false; m.vx = (m.vx + Math.cos(m.y * k + T) * 0.02 * S * dt) * slow; m.vy = (m.vy + (Math.cos(m.x * k - T) * 0.02 - 0.012) * S * dt) * slow; m.x += m.vx * dt; m.y += m.vy * dt; const q = 1 - m.t / m.life; this.add(m.x, m.y, m.z * (0.4 + 0.6 * q), 0, m.r, m.g, m.b, q * 0.85, this.set.dot); return true; });
  }

  /* magnifier and black hole: exact shapes that follow the cursor */
  lens(dt, look, list) {
    const { cols, rows, aspect } = this, mode = look.touch, R = look.reach * this.W, R2 = R * R, on = mode === 'magnify' || mode === 'hole';
    if (on) for (const p of list) {
      const c0 = Math.max(0, Math.floor(p.x - R)), c1 = Math.min(cols - 1, Math.floor(p.x + R)), r0 = Math.max(0, Math.floor((p.y - R) / aspect)), r1 = Math.min(rows - 1, Math.floor((p.y + R) / aspect));
      for (let r = r0; r <= r1; r++) { const dy = (r + 0.5) * aspect - p.y; for (let c = c0; c <= c1; c++) { const dx = c + 0.5 - p.x; if (dx * dx + dy * dy < R2) this.wakeUp(r * cols + c); } }
    }
    const mx = Math.min(1, 0.3 * dt), T = this.time;
    for (let k = 0; k < this.cnt;) {
      const i = this.list[k]; let tI = 0, tx = 0, ty = 0, tz = 0, kk = 0.1, dm = 0.3, best = 1e18, p = null;
      if (on) for (const q of list) { const d = (this.hx[i] - q.x) ** 2 + (this.hy[i] - q.y) ** 2; if (d < best) { best = d; p = q; } }
      if (p && best < R2) {
        const dx = this.hx[i] - p.x, dy = this.hy[i] - p.y, d = Math.sqrt(best), a = this.ang[i], ux = d < 0.1 ? Math.cos(a) : dx / d, uy = d < 0.1 ? Math.sin(a) : dy / d, q = 1 - d / R, e = q * q * (3 - 2 * q); tI = e;
        if (mode === 'magnify') { const m = 1 + 1.25 * look.strength * (p.ghost ? 0.75 : 1), f = d / R, nd = R * (m * f / (1 + (m - 1) * f)); tx = ux * (nd - d); ty = uy * (nd - d); tz = (m / (1 + (m - 1) * f) - 1) * (0.55 + 0.45 * Math.min(1, q * 6)) * 0.8; kk = 0.24; dm = 0.62; }
        else { const spin = T * 3.2 + (1 - q) * 5, rr = d * (1 - Math.pow(q, 0.55)), h = Math.atan2(dy, dx) + spin * e; tx = Math.cos(h) * rr - dx; ty = Math.sin(h) * rr - dy; tz = -0.92 * Math.pow(q, 0.8); kk = 0.05 + 0.14 * this.r1[i]; dm = 2.1 * Math.sqrt(kk) * 0.62; }
      }
      this.infl[i] += (tI - this.infl[i]) * mx; this.zoom[i] += (tz - this.zoom[i]) * mx; this.swap[i] = -1; this.latch[i] = 0;
      this.vx[i] += ((tx - this.ox[i]) * kk - this.vx[i] * dm) * dt; this.vy[i] += ((ty - this.oy[i]) * kk - this.vy[i] * dm) * dt; this.ox[i] += this.vx[i] * dt; this.oy[i] += this.vy[i] * dt;
      if (!(Math.abs(this.ox[i]) < 1e4 && Math.abs(this.oy[i]) < 1e4)) this.ox[i] = this.oy[i] = this.vx[i] = this.vy[i] = 0;
      if (!tI && this.infl[i] < 0.01 && Math.abs(this.zoom[i]) < 0.01 && Math.abs(this.ox[i]) + Math.abs(this.oy[i]) < 0.05 && Math.abs(this.vx[i]) + Math.abs(this.vy[i]) < 0.02) this.sleep(k); else k++;
    }
  }

  compose(dt, look, list) {
    const { n, pos, col, gly, hx, hy, base, ga } = this, t = this.clock;
    for (let i = 0, j = 0, k = 0; i < n; i++, j += 4, k += 3) {
      pos[j] = hx[i] + this.ox[i]; pos[j + 1] = hy[i] + this.oy[i]; pos[j + 2] = ga.z[i]; pos[j + 3] = 0;
      col[j] = base[k]; col[j + 1] = base[k + 1]; col[j + 2] = base[k + 2]; col[j + 3] = ga.a[i] * 255; gly[i] = ga.g[i];
    }
    this.shade.set(this.rest); const S = this.W / 120, R = look.reach * this.W, dust = look.touch === 'dust', lens = look.touch === 'magnify' || look.touch === 'hole', tile = this.set.mode === 'solid' || this.set.kind === 'halftone';
    for (let k = 0; k < this.cnt; k++) {
      const i = this.list[k], j = i * 4, d = Math.hypot(this.ox[i], this.oy[i]); if (this.swap[i] >= 0) gly[i] = this.swap[i];
      this.shade[i] *= clamp(1.15 - d * 0.8, 0, 1);                 // the soft shading stays behind; only the character flies
      if (lens) { pos[j + 2] *= Math.max(0.05, 1 + this.zoom[i]); continue; }
      const f = Math.min(1, d / (R * 1.1)), v = Math.min(1, Math.hypot(this.vx[i], this.vy[i]) / (1.6 * S));
      pos[j + 3] = tile && !dust ? 0 : f * (this.ang[i] - 3.14) * 0.75;                                              // tumbles as it travels, upright again at home
      pos[j + 2] *= dust ? 1 - f * 0.42 : 1 - f * (0.18 + 0.3 * this.r2[i]) + v * 0.18;
      col[j + 3] = clamp(col[j + 3] * (dust ? Math.pow(1 - Math.min(1, d / (R * 3.4)), 0.85) : 1 - f * 0.28) + (dust ? 0 : v * 60), 0, 255);
    }
    this.total = n;
    const m = this['m_' + look.motion]; if (m) m.call(this, t, dt, look);
    this.light(look, list, dt); this.drawMotes(dt, look); this.drawParts(dt, look, list);
  }
  add(x, y, z, turn, r, g, b, a, glyph) {
    if (this.total >= this.n + MAXP) return; const i = this.total++, j = i * 4;
    this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z; this.pos[j + 3] = turn; this.col[j] = r; this.col[j + 1] = g; this.col[j + 2] = b; this.col[j + 3] = clamp(a, 0, 1) * 255; this.gly[i] = glyph; this.shade[i] = 0;
  }
  tint(j, r, g, b, k) { const c = this.col; c[j] = mix(c[j], r, k); c[j + 1] = mix(c[j + 1], g, k); c[j + 2] = mix(c[j + 2], b, k); }
  face() { const f = this.frame && this.frame.faces[0]; return f ? { x: (f.x + f.w / 2) * this.W, y: (f.y + f.h / 2) * this.H, w: f.w * this.W, h: f.h * this.H } : null; }

  /* ── motions ── */
  m_heartbeat(t, dt, o) {
    const F = this.face(), cx = F ? F.x : this.W / 2, cy = F ? Math.min(this.H * 0.85, F.y + F.h * 1.7) : this.H * 0.58, R = Math.hypot(this.W, this.H) * 0.5, A = o.amount, p = this.pos, c = this.col;
    for (let i = 0, j = 0; i < this.n; i++, j += 4) {
      if (!c[j + 3]) continue; const dx = this.hx[i] - cx, dy = this.hy[i] - cy, d = Math.hypot(dx, dy) / R; let q = (t - d * 0.16) % 1.15; if (q < 0) q += 1.15;
      const b = (Math.exp(-(((q - 0.1) / 0.055) ** 2)) + 0.62 * Math.exp(-(((q - 0.34) / 0.075) ** 2))) * (1 - d * 0.45);
      p[j] += dx * 0.045 * b * A; p[j + 1] += dy * 0.045 * b * A; p[j + 2] *= 1 + 0.26 * b * A; c[j + 3] = clamp(c[j + 3] * (0.86 + 0.4 * b * A), 0, 255);
      if (this.set.kind !== 'emoji') this.tint(j, 255, 96, 128, clamp(b * 0.55 * A * (1.1 - d), 0, 0.8));
    }
  }
  m_breathe(t, dt, o) {
    const F = this.face(), cx = F ? F.x : this.W / 2, neck = F ? F.y + F.h * 0.62 : this.H * 0.35, A = o.amount, b = ease(0.5 + 0.5 * Math.sin(t * TAU / 4.4)), p = this.pos;
    for (let i = 0, j = 0; i < this.n; i++, j += 4) {
      const y = this.hy[i], w = ease(clamp((y - neck) / (this.H * 0.22), 0, 1)), chest = w * (1 - 0.55 * clamp((y - neck) / (this.H - neck + 1), 0, 1));
      p[j] += (this.hx[i] - cx) * 0.05 * b * chest * A; p[j + 1] -= this.H * 0.016 * b * A * (1 - 0.75 * clamp(y / this.H, 0, 1)); p[j + 2] *= 1 + 0.06 * b * chest * A;
    }
  }
  swayMap() {
    const f = this.frame, n = this.n, w = new Float32Array(n), F = f.faces[0], cols = this.cols, rows = this.rows;
    const near = depthOf({ cols, rows, mask: f.mask, hasMask: f.hasMask, faces: [] }, this.aspect);
    for (let i = 0; i < n; i++) {
      const x = (i % cols + 0.5) / cols, y = (((i / cols) | 0) + 0.5) / rows; let k = f.hasMask ? clamp(1.25 - near[i] / 0.42, 0.06, 1) : 0.5;
      if (F) { const d = Math.hypot((x - F.x - F.w / 2) / (F.w * 0.62), (y - F.y - F.h * 0.55) / (F.h * 0.72)); k *= ease(clamp(d - 0.75, 0, 1)); }
      w[i] = k;
    }
    this.windW = w;
  }
  m_wind(t, dt, o) {
    if (!this.windW) this.swayMap(); const A = o.amount * this.W * 0.016, gust = 0.55 + 0.45 * Math.sin(t * 0.7) * Math.sin(t * 0.23 + 1), p = this.pos;
    for (let i = 0, j = 0; i < this.n; i++, j += 4) {
      const w = this.windW[i]; if (w < 0.02) continue; const x = this.hx[i] / this.W, y = this.hy[i] / this.W;
      p[j] += w * A * (gust * 1.1 + Math.sin(t * 2.1 - x * 5 + y * 9) + 0.5 * Math.sin(t * 4.3 - x * 11 + y * 17)); p[j + 1] += w * A * 0.4 * (Math.sin(t * 2.6 - x * 8) - gust * 0.5);
    }
  }
  m_depth(t, dt, o) {
    if (!this.depth) this.depth = depthOf(this.frame, this.aspect);
    let ty = Math.sin(t * 0.8) * 0.5, tp = Math.sin(t * 0.53 + 1) * 0.24; const q = this.pointers.size && this.pointers.values().next().value;
    if (q) { ty = clamp(q.x / this.W - 0.5, -0.7, 0.7) * 1.2; tp = clamp(q.y / this.H - 0.5, -0.7, 0.7) * 0.8; } else if (this.tilt) { ty = this.tilt.x; tp = this.tilt.y; }
    const k = 1 - Math.pow(0.9, dt); this.yaw += (ty * o.amount - this.yaw) * k; this.pitch += (tp * o.amount - this.pitch) * k;
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), cp = Math.cos(this.pitch), sp = Math.sin(this.pitch), X = this.W / 2, Y = this.H / 2, Z = this.W * 0.42, V = Math.max(this.W, this.H) * 1.9, p = this.pos, c = this.col;
    for (let i = 0, j = 0; i < this.n; i++, j += 4) {
      const x = p[j] - X, y = p[j + 1] - Y, z = (this.depth[i] - 0.35) * Z, x1 = x * cy + z * sy, z1 = z * cy - x * sy, y1 = y * cp + z1 * sp, z2 = z1 * cp - y * sp, s = V / (V - z2);
      p[j] = X + x1 * s; p[j + 1] = Y + y1 * s; p[j + 2] *= s; c[j + 3] = clamp(c[j + 3] * clamp(0.82 + z2 / Z * 0.42, 0.4, 1.2), 0, 255);
    }
  }
  m_type(t, dt, o) {
    if (!this.rank) { this.rank = new Int32Array(this.n); let k = 0; for (let i = 0; i < this.n; i++) this.rank[i] = this.ga.a[i] > 0 ? k++ : k; this.rankN = k; }
    const T = 11, hold = 6, q = t % (T + hold + 1), at = q < T ? this.rankN * (q / T) : 1e9, out = q > T + hold ? 1 - (q - T - hold) : 1, c = this.col, p = this.pos; let cur = -1;
    for (let i = 0, j = 0; i < this.n; i++, j += 4) { const d = at - this.rank[i]; if (d < 0) c[j + 3] = 0; else { if (d < 40) { c[j + 3] = Math.min(255, c[j + 3] + (1 - d / 40) * 140 * (c[j + 3] > 0)); p[j + 2] *= 1 + (1 - d / 40) * 0.25; } if (d < 1.5 && this.ga.a[i]) cur = i; if (out < 1) c[j + 3] *= clamp(out, 0, 1); } }
    if (cur < 0 && q < T) { for (let i = 0; i < this.n; i++) if (this.rank[i] >= at) { cur = i; break; } }
    if (cur >= 0 && q < T) { const j = cur * 4; this.add(this.hx[cur] + 1, this.hy[cur], 1, 0, this.base[cur * 3], this.base[cur * 3 + 1], this.base[cur * 3 + 2], 1, this.set.block); c[j + 3] = 255; }
  }
  m_rain(t, dt, o) {
    const { cols, rows, col, gly } = this;
    if (!this.cols3) { this.cols3 = { sp: new Float32Array(cols), off: new Float32Array(cols), seen: new Float32Array(cols), g: new Uint16Array(this.n) }; for (let c = 0; c < cols; c++) { this.cols3.sp[c] = 0.24 + rnd() * 0.3; this.cols3.off[c] = rnd() * 0.75; } for (let i = 0; i < this.n; i++) this.cols3.g[i] = this.set.count > 1 ? 1 + (rnd() * (this.set.count - 1) | 0) : 0; }
    const R = this.cols3, tail = rows * (0.16 + 0.16 * o.amount), span = rows + tail, light = o.paper ? 40 : 235, one = this.set.kind !== 'emoji';
    for (let c = 0; c < cols; c++) {
      const run = t * R.sp[c] - R.off[c], head = run < 0 ? -1 : (run % 1.15) * span; if (run >= 1.15 || head >= rows) R.seen[c] = rows; else if (head > R.seen[c]) R.seen[c] = head;
      for (let r = 0; r < rows; r++) {
        const i = r * cols + c, j = i * 4, d = head - r; let a = r <= R.seen[c] ? col[j + 3] * (one ? 0.82 : 1) : 0;
        if (d >= 0 && d < tail) {
          const g = 1 - d / tail, on = this.ga.a[i] > 0; if (rnd() < 0.05 * dt) R.g[i] = this.set.count > 1 ? 1 + (rnd() * (this.set.count - 1) | 0) : 0;
          const hot = d < 1.3 ? 1 : g * g * (on ? 0.85 : 0.32); if (!on || g > 0.55) { gly[i] = R.g[i]; if (!on) this.pos[j + 2] = this.set.mode === 'size' ? 0.5 : 1; } a = Math.max(a, hot * 255);
          if (d < 1.3 && one) { col[j] = light; col[j + 1] = o.paper ? 40 : 255; col[j + 2] = light; }
        }
        col[j + 3] = a;
      }
    }
  }
  m_galaxy(t, dt, o) {
    const T = 16, q = t % T, k = q < 4 ? 0 : q < 7.5 ? (q - 4) / 3.5 : q < 11.5 ? 1 : 1 - (q - 11.5) / 4.5; if (k <= 0) return;
    const X = this.W / 2, Y = this.H / 2, R = Math.min(this.W * 0.62, this.H * 0.62), p = this.pos, c = this.col;
    for (let i = 0, j = 0; i < this.n; i++, j += 4) {
      if (!c[j + 3]) continue; const h = hash(i * 13 + 5), e = ease(clamp(k * 1.5 - h * 0.5, 0, 1)); if (e <= 0) continue;
      const u = Math.sqrt(hash(i * 17 + 11)), arm = (i % 3) / 3 * TAU, th = arm + u * 5.2 + (h - 0.5) * (0.35 + 0.7 * (1 - u)) - t * 0.9 / (0.35 + u), r = u * R, gx = X + Math.cos(th) * r, gy = Y + Math.sin(th) * r * 0.62;
      p[j] = mix(p[j], gx, e); p[j + 1] = mix(p[j + 1], gy, e); p[j + 2] *= mix(1, 0.5 + 0.35 * (1 - u), e); p[j + 3] = e * th * 0.25;
      c[j + 3] = clamp(c[j + 3] * mix(1, 0.75 + (1 - u) * 0.6, e), 0, 255); if (this.set.kind !== 'emoji') this.tint(j, u < 0.3 ? 255 : 170, u < 0.3 ? 226 : 178, u < 0.3 ? 190 : 255, e * 0.55 * o.amount);
    }
  }
  m_ripple(t, dt, o) {
    if (t > this.nextAuto && !this.pointers.size) { this.drops.push({ x: this.W * (0.2 + 0.6 * rnd()), y: this.H * (0.2 + 0.6 * rnd()), t, k: 1 }); this.nextAuto = t + 1.7; }
    this.drops = this.drops.filter((d) => t - d.t < 4).slice(-7); const v = this.W * 0.34, w = this.W * 0.075, p = this.pos, c = this.col;
    const L = this.drops.map((d) => ({ x: d.x, y: d.y, r: (t - d.t) * v, a: d.k * Math.exp(-(t - d.t) * 0.85) * o.amount }));
    for (let i = 0, j = 0; i < this.n; i++, j += 4) {
      let dx = Math.sin(t * 1.3 + this.hy[i] * 0.14) * 0.22 * o.amount, dy = 0, b = 0;
      for (const d of L) { const X = this.hx[i] - d.x, Y = this.hy[i] - d.y, q = Math.hypot(X, Y), s = q - d.r; if (s > w * 2 || s < -w * 4) continue; const h = Math.sin(s / w * 3.4) * Math.exp(-((s / (w * 1.5)) ** 2)) * d.a; dx += X / (q || 1) * h * this.W * 0.018; dy += Y / (q || 1) * h * this.W * 0.018; b += h; }
      p[j] += dx; p[j + 1] += dy; if (b) { p[j + 2] *= clamp(1 + b * 0.35, 0.5, 1.6); c[j + 3] = clamp(c[j + 3] * (1 + b * 0.7), 0, 255); }
    }
  }
  spawn(kind, want) { while (this.parts.length < want) this.parts.push(this.fresh(kind, true)); if (this.parts.length > want) this.parts.length = want; }
  fresh(kind, any) { const s = this.W * (kind === 'petals' ? 0.02 + rnd() * 0.02 : 0.009 + rnd() * 0.014); return { x: rnd() * this.W * 1.2 - this.W * 0.1, y: any ? rnd() * this.H : -s * 2, z: s, v: 0.6 + rnd() * 0.8, a: rnd() * TAU, r: (rnd() - 0.5) * 2, c: rnd(), h: 0 }; }
  m_snow(t, dt, o) {
    this.spawn('snow', Math.round(150 * o.amount + 40)); const f = this.frame;
    if (!this.pack) { this.pack = { top: new Int16Array(this.cols).fill(-1), h: new Float32Array(this.cols) }; if (f.hasMask) for (let c = 0; c < this.cols; c++) for (let r = 0; r < this.rows; r++) if (f.mask[r * this.cols + c] > 0.55) { this.pack.top[c] = r; break; } }
    const dark = o.paper ? [96, 120, 150] : [255, 255, 255];
    for (const q of this.parts) {
      q.a += dt * 0.014 * q.r; const py = q.y; q.y += this.W * 0.0024 * q.v * dt * o.speed; q.x += Math.sin(t * 0.9 + q.c * 20) * this.W * 0.0007 * dt; q.kind = 0; q.rgb = dark; q.al = 0.55 + q.c * 0.45;
      const c = Math.floor(q.x); if (c > 0 && c < this.cols - 1 && this.pack.top[c] > 1) { const line = this.pack.top[c] * this.aspect - this.pack.h[c]; if (py <= line && q.y >= line && q.c > 0.35) { for (let k = -2; k <= 2; k++) if (this.pack.h[c + k] !== undefined && this.pack.top[c + k] > 0) this.pack.h[c + k] = Math.min(this.W * 0.022, this.pack.h[c + k] + 0.5 / (1 + Math.abs(k))); Object.assign(q, this.fresh('snow')); } }
      if (q.y > this.H + 2 || q.x < -this.W * 0.15 || q.x > this.W * 1.15) Object.assign(q, this.fresh('snow'));
    }
    for (let c = 0; c < this.cols; c++) { const h = this.pack.h[c]; if (h < 0.35) continue; this.pack.h[c] -= 0.0009 * dt; const s = Math.min(1.5, h); this.add(c + 0.5, this.pack.top[c] * this.aspect - h * 0.35, s, 0, dark[0], dark[1], dark[2], 0.92, this.set.dot); }
  }
  m_petals(t, dt, o) {
    this.spawn('petals', Math.round(46 * o.amount + 14)); const C = o.confetti ? [[255, 196, 92], [255, 128, 158], [126, 208, 255], [150, 232, 170], [206, 160, 255]] : [[255, 178, 200], [246, 134, 168], [255, 214, 224], [226, 92, 134]];
    for (const q of this.parts) { q.a += dt * 0.03 * q.r; q.y += this.W * 0.0017 * q.v * dt * o.speed; q.x += (Math.sin(t * 1.1 + q.c * 30) * 0.0018 + 0.0006) * this.W * dt; q.kind = o.confetti ? 3 : 1; q.rgb = C[(q.c * C.length) | 0]; q.al = 0.92; if (q.y > this.H + 3 || q.x > this.W * 1.15) Object.assign(q, this.fresh('petals')); }
  }
  m_fire(t, dt, o) {
    const { cols, rows, col, pos } = this; if (!this.heat) { this.heat = new Float32Array(this.n); this.seed = new Float32Array(this.n); const f = this.frame; for (let i = 0; i < this.n; i++) { const r = (i / cols) | 0, up = r > 1 ? f.mask[i - cols * 2] : 0; if (f.hasMask) this.seed[i] = f.mask[i] > 0.5 && up <= 0.5 ? 0.62 : 0; if (r >= rows - 2) this.seed[i] = 1; } }
    this.lobeP += dt * o.speed; const H = this.heat;
    for (let pass = 0; this.lobeP >= 1.6 && pass < 3; pass++) {
      this.lobeP -= 1.6; const cool = 1.9 / rows / (0.35 + 0.65 * o.amount);
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i = r * cols + c, s = this.seed[i] * (0.55 + 0.45 * Math.sin(t * 3 + c * 0.35) * Math.sin(t * 1.7 + c * 0.11)); if (r === rows - 1) { H[i] = Math.max(0.55, s + rnd() * 0.3); continue; } const q = clamp(c + (rnd() * 3 | 0) - 1, 0, cols - 1); H[i] = Math.max(s * (0.5 + rnd() * 0.5), H[i + cols - c + q] - rnd() * cool * 2.2); }
    }
    if (this.lobeP > 6) this.lobeP = 0;
    for (let i = 0, j = 0; i < this.n; i++, j += 4) {
      const h = H[i]; if (h < 0.09) continue; const on = this.ga.a[i], k = clamp(h * 1.15, 0, 1);
      if (!on) { this.gly[i] = this.set.count > 2 ? clamp((k * this.set.count * 0.7) | 0, 1, this.set.count - 1) : 0; if (this.set.mode === 'size') pos[j + 2] = 0.25 + k * 0.7; col[j] = 255; col[j + 1] = 60 + k * 170; col[j + 2] = 20 + k * k * 90; col[j + 3] = Math.pow(k, 1.3) * 235; }
      else { this.tint(j, 255, 80 + k * 150, 30 + k * 60, k * 0.75); col[j + 3] = clamp(col[j + 3] + k * 46, 0, 255); }
      pos[j + 1] -= k * rnd() * 0.7 * o.amount; pos[j] += (rnd() - 0.5) * k * 0.4;
    }
  }
  settle(dt, spring, drag) {
    const p = this.pos; for (let i = 0, j = 0; i < this.n; i++, j += 4) {
      const k = spring * (0.5 + hash(i * 3 + 9)); this.evx[i] += (-this.ex[i] * k - this.evx[i] * drag) * dt; this.evy[i] += (-this.ey[i] * k - this.evy[i] * drag) * dt; this.ex[i] += this.evx[i] * dt; this.ey[i] += this.evy[i] * dt;
      if (!(Math.abs(this.ex[i]) < 1e4)) this.ex[i] = this.ey[i] = this.evx[i] = this.evy[i] = 0;
      p[j] += this.ex[i]; p[j + 1] += this.ey[i]; const d = Math.min(1, (Math.abs(this.ex[i]) + Math.abs(this.ey[i])) / this.W * 4); if (d > 0.01) { this.shade[i] *= Math.max(0, 1 - d * 12); p[j + 3] = d * (this.ang[i] - 3); p[j + 2] *= 1 - d * 0.25; }
    }
  }
  m_explode(t, dt, o) {
    this.loose(); if (!this.boom ? t > 0.8 : t - this.boom.t > 8) this.burst(this.W / 2, this.H * 0.45, o.amount);
    const age = this.boom ? t - this.boom.t : 9; if (age < 1.5) this.settle(dt, 0, 0.022); else this.settle(dt, 0.0045 * Math.min(6, 1 + (age - 1.5) * 2.4), 0.11);
  }
  m_voice(t, dt, o) {
    this.loose(); const s = this.sound, lv = clamp((s.level - 0.09) * 2.2, 0, 1) * o.amount;
    if (lv > 0.02) { const cx = this.W * 0.5, cy = this.H * 1.05, R = this.W; for (let i = 0; i < this.n; i++) { if (!this.ga.a[i]) continue; const dx = this.hx[i] + this.ex[i] - cx, dy = this.hy[i] + this.ey[i] - cy, d = Math.hypot(dx, dy) || 1, f = lv * R * 0.006 * (0.4 + hash(i * 7)) * dt * Math.exp(-d / (R * 1.6)); this.evx[i] += (dx / d * 0.8 + Math.sin(t * 5 + this.hy[i] * 0.2) * 0.6) * f; this.evy[i] += (dy / d * 0.9 + Math.cos(t * 4 + this.hx[i] * 0.2) * 0.4) * f; } }
    this.settle(dt, 0.006, 0.09);
  }
  m_music(t, dt, o) {
    const s = this.sound, X = this.W / 2, Y = this.H * 0.5, R = Math.hypot(X, Y), A = o.amount, p = this.pos, c = this.col;
    for (let i = 0, j = 0; i < this.n; i++, j += 4) {
      if (!c[j + 3]) continue; const dx = this.hx[i] - X, dy = this.hy[i] - Y, d = Math.hypot(dx, dy) / R, bx = Math.min(31, Math.abs(dx) / X * 26 | 0), band = s.bands[bx];
      p[j] += dx * 0.06 * s.bass * A; p[j + 1] += dy * 0.06 * s.bass * A + Math.sin(this.hx[i] * 0.16 + t * 5) * s.mid * this.W * 0.012 * A; p[j + 2] *= 1 + (s.bass * 0.3 * (1 - d) + band * 0.3) * A;
      c[j + 3] = clamp(c[j + 3] * (0.72 + band * 0.75 * A + s.bass * 0.25), 0, 255); if (s.treble > 0.15 && hash(i + ((t * 12) | 0) * 977) < s.treble * 0.05 * A) { c[j + 3] = 255; p[j + 2] *= 1.35; }
    }
  }

  /* torch, paint and the hidden message change light instead of position */
  light(look, list, dt) {
    const m = look.touch, c = this.col, R = m === 'paint' ? (this.guide ? Math.max(look.reach * 0.75 * this.W, this.H * 0.14) : look.reach * 0.75 * this.W) : Math.max(look.reach * this.W * 1.45, m === 'torch' && this.guide && this.face() ? this.face().w * 0.9 : 0);
    if (m === 'torch') {
      if (list.length) this.lamp = list.map((p) => ({ x: p.x, y: p.y })); const L = this.lamp || [{ x: this.W / 2, y: this.H * 0.38 }], fl = 1 + 0.05 * Math.sin(this.time * 11) + 0.03 * Math.sin(this.time * 23);
      for (let i = 0, j = 0; i < this.n; i++, j += 4) { let k = 0; for (const q of L) { const d = Math.hypot(this.hx[i] - q.x, this.hy[i] - q.y) / (R * fl); if (d < 1) k = Math.max(k, ease(1 - d)); } c[j + 3] = clamp(c[j + 3] * (0.05 + k * 1.35), 0, 255); if (k > 0.02 && this.set.kind !== 'emoji') this.tint(j, 255, 214, 150, k * 0.22); }
    } else if (m === 'paint') {
      const rgb = this.frame.rgb; for (const q of list) { const c0 = Math.max(0, Math.floor(q.x - R)), c1 = Math.min(this.cols - 1, Math.floor(q.x + R)), r0 = Math.max(0, Math.floor((q.y - R) / this.aspect)), r1 = Math.min(this.rows - 1, Math.floor((q.y + R) / this.aspect)); for (let r = r0; r <= r1; r++) for (let x = c0; x <= c1; x++) { const i = r * this.cols + x, d = Math.hypot(this.hx[i] - q.x, this.hy[i] - q.y) / R; if (d < 1) this.paint[i] = Math.min(1, this.paint[i] + ease(1 - d) * 0.28 * dt * (this.guide ? this.guide.boost : 1)); } this.painted = true; }
      if (this.set.kind !== 'emoji') for (let i = 0, j = 0; i < this.n; i++, j += 4) if (this.paint[i] > 0.01) this.tint(j, rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2], this.paint[i]);
    } else if (m === 'secret') {
      this.setMessage(look.secret); const a = rgbOf(look.paper ? '#b3254f' : '#ffd27a'), full = this.fullest();
      if (list.length || this.reveal > 0.004) for (let i = 0, j = 0; i < this.n; i++, j += 4) {
        let k = this.reveal; for (const q of list) { const d = Math.hypot(this.hx[i] - q.x, this.hy[i] - q.y) / (R * 1.25); if (d < 1) k = Math.max(k, Math.min(1, ease(1 - d) * 2.2)); } if (k < 0.004) continue;
        if (this.msg[i]) { this.tint(j, a[0], a[1], a[2], k); c[j + 3] = clamp(mix(c[j + 3], 255, k), 0, 255); if (!this.ga.a[i]) { if (this.set.mode === 'seq') this.gly[i] = this.set.seq[i % this.set.seq.length]; this.pos[j + 2] = 1; } if (this.set.mode === 'size') this.pos[j + 2] = Math.max(this.pos[j + 2], k); if (full && k > 0.35) this.gly[i] = full[(i * 2654435761 >>> 9) % full.length]; } else c[j + 3] *= 1 - 0.78 * k;
      }
    }
  }
  /* the characters with the most ink: they write the hidden message, so it reads clearly in every style */
  fullest() {
    const s = this.set; if (s.full !== undefined) return s.full; if (!['shape', 'ramp', 'dots', 'mix', 'bits'].includes(s.mode)) return (s.full = null);
    const o = Array.from({ length: s.count }, (_, i) => i).sort((a, b) => s.cov[b] - s.cov[a]); return (s.full = o.slice(0, s.mode === 'dots' ? 1 : Math.min(5, Math.ceil(s.count / 6))));
  }
  drawParts(dt, look, list) {
    if (look.motion !== 'snow' && look.motion !== 'petals') return; const g = [this.set.flake, this.set.petal, this.set.dot, this.set.block];
    for (const q of this.parts) { for (const p of list) { if (p.ghost) continue; const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy), R = look.reach * this.W; if (d < R && d > 0.01) { q.x += dx / d * (1 - d / R) * 1.4 * dt; q.y += dy / d * (1 - d / R) * 0.8 * dt; } } if (q.rgb) this.add(q.x, q.y, q.z * (q.kind === 3 ? 0.5 : 1), q.a, q.rgb[0], q.rgb[1], q.rgb[2], q.al, g[q.kind]); }
  }
  clearPaint() { this.paint.fill(0); this.painted = false; this.dirty = true; }
  scene(look) {
    const s = this.set, flat = s.mode === 'emoji' || s.mode === 'solid' || s.mode === 'dots' || s.kind === 'halftone' || s.sketch;
    return { n: this.total, pos: this.pos, col: this.col, gly: this.gly, shade: this.shade, set: s, aspect: this.aspect, bg: look.bgHex, wash: flat ? 0 : Math.min(0.75, look.wash * s.wash), glow: look.paper ? 0 : look.glow, scan: look.scan };
  }
}
