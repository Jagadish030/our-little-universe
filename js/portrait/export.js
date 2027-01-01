/* Living Portrait: saving. Pictures, videos, GIFs, wallpapers, posters, cards, text and a living web page. */
import { mk } from './base.js';
import { makeRenderer, rgbOf } from './render.js';
import { assign } from './styles.js';
import { posed } from './effects.js';

const phone = window.matchMedia && matchMedia('(pointer: coarse)').matches;
const AREA = phone ? 9.5e6 : 16.5e6;

/* handwriting for the hidden message, titles and the typewriter; drawing before it arrives would use another font */
export const fonts = (look) => (document.fonts && document.fonts.load ? Promise.race([Promise.all([document.fonts.load('600 40px Caveat'), document.fonts.load('700 40px Caveat', look.secret || 'A'), document.fonts.load('600 20px Quicksand')]).catch(() => {}), new Promise((r) => setTimeout(r, 4000))]) : Promise.resolve());
/* is there anything besides the plain drawing? */
export const lively = (look) => look.touch !== 'off' || look.motion !== 'none';
/* what a picture shows: 'effect' poses the touch effect and the movement, 'now' is the screen, 'plain' is only the drawing */
let pose = {};
export function sceneOf(f, look, what) {
  if (f.shot) return f.shot;
  if (what === 'now') return f.scene(look); if (what === 'plain' || !lively(look)) return stillScene(f, look);
  const key = JSON.stringify(look); if (pose.frame !== f.frame || pose.key !== key || f.painted) pose = { frame: f.frame, key, f: posed(f, look) }; return pose.f.scene(look);
}

/* one instant of the portrait, kept whole, so it can be drawn large after the fingers are gone */
export function freeze(f, look) {
  const s = f.scene(look), n = s.n; return { W: f.W, H: f.H, cols: f.cols, rows: f.rows, aspect: f.aspect, whole: f.whole, frame: { hasMask: f.frame.hasMask, mask: f.frame.mask && f.frame.mask.slice() }, shot: { ...s, pos: s.pos.slice(0, n * 4), col: s.col.slice(0, n * 4), gly: s.gly.slice(0, n), shade: s.shade.slice(0, n) } };
}

/* the portrait at rest, without whatever the cursor or the motion is doing right now */
export function stillScene(f, look) {
  const n = f.n, pos = new Float32Array(n * 4), col = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const j = i * 4, k = i * 3, p = look.touch === 'paint' ? f.paint[i] : 0; pos[j] = f.hx[i]; pos[j + 1] = f.hy[i]; pos[j + 2] = f.ga.z[i];
    for (let q = 0; q < 3; q++) col[j + q] = f.base[k + q] + (f.frame.rgb[k + q] - f.base[k + q]) * p; col[j + 3] = f.ga.a[i] * 255;
  }
  return { ...f.scene(look), n, pos, col, gly: Uint16Array.from(f.ga.g), shade: Uint8Array.from(f.rest) };
}

export const FORMATS = {
  picture: { name: 'Original' },
  square: { name: 'Square', w: 1, h: 1 }, post: { name: 'Post', w: 4, h: 5 }, story: { name: 'Story', w: 9, h: 16 },
  wallpaper: { name: 'Wallpaper', w: 9, h: 19.5 }, poster: { name: 'A4 poster', w: 2480, h: 3508, text: true }, card: { name: 'Card', w: 5, h: 7, text: true }
};
/* the part of the drawing that holds the person */
function person(f) {
  const all = { x: 0, y: 0, w: f.W, h: f.H }; if (f.whole || !f.frame || !f.frame.hasMask) return all;
  const c = f.cols, r = f.rows, m = f.frame.mask, X = new Float32Array(c), Y = new Float32Array(r); let sum = 0; for (let i = 0; i < c * r; i++) if (m[i] > 0.4) { X[i % c]++; Y[(i / c) | 0]++; sum++; }
  if (sum < c * r * 0.03) return all; const ends = (A, need) => { let a = 0, b = A.length - 1; while (a < b && A[a] < need) a++; while (b > a && A[b] < need) b--; return [a, b + 1]; }, [x0, x1] = ends(X, 2), [y0, y1] = ends(Y, 2);
  return { x: x0, y: y0 * f.aspect, w: Math.max(4, x1 - x0), h: Math.max(4, (y1 - y0) * f.aspect), ground: y1 >= r - 1 };
}
export function layout(f, format, long) {
  const F = FORMATS[format] || FORMATS.picture, a = F.w ? F.w / F.h : (f.W * 1.1) / (f.H + f.W * 0.1); let w = a >= 1 ? long : long * a, h = a >= 1 ? long / a : long;
  const k = Math.min(1, Math.sqrt(AREA / (w * h))); w = Math.round(w * k / 2) * 2; h = Math.round(h * k / 2) * 2;
  const pad = format === 'picture' ? w / 1.1 * 0.05 : w * (format === 'wallpaper' || format === 'story' ? 0.03 : 0.07), foot = F.text ? h * 0.17 : 0, b = format === 'picture' ? { x: 0, y: 0, w: f.W, h: f.H } : person(f), unit = Math.min((w - pad * 2) / b.w, (h - pad * 2 - foot) / b.h);
  /* someone cut off by the bottom of the photo stands on the bottom of the picture, not in mid-air */
  const cut = b.ground && !F.text, y = cut ? h - b.h * unit : (h - foot - b.h * unit) / 2 + (F.text ? pad * 0.25 : 0);
  return { w, h, foot, view: { unit, x: (w - b.w * unit) / 2 - b.x * unit, y: y - b.y * unit } };
}
function words(x, L, look, title, line) {
  if (!L.foot) return; const c = L.w / 2, room = L.w * 0.84; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = look.paper ? '#2a2020' : '#f4eee8';
  const put = (t, y, size, font) => { let s = size; x.font = font.replace('$', s); while (s > 12 && x.measureText(t).width > room) { s *= 0.94; x.font = font.replace('$', s); } x.fillText(t, c, y); };
  if (title) put(title, L.h - L.foot * 0.66, L.w * 0.085, '600 $px Caveat, cursive'); if (line) { x.globalAlpha = 0.72; put(line, L.h - L.foot * 0.3, L.w * 0.028, '600 $px Quicksand, sans-serif'); x.globalAlpha = 1; }
}

export { Film } from './film.js';
export const renderer = () => makeRenderer(mk(16, 16));
/* o: { format, long, what, title, line }; r: a renderer to use again, or none */
export async function drawStill(f, look, o, keepR) {
  await fonts(look); const L = layout(f, o.format, o.long), scene = sceneOf(f, look, o.what), r = keepR || makeRenderer(mk(16, 16));
  try {
    if (L.w > r.max || L.h > r.max) { const k = r.max / Math.max(L.w, L.h); L.w = Math.floor(L.w * k); L.h = Math.floor(L.h * k); L.foot *= k; L.view.unit *= k; L.view.x *= k; L.view.y *= k; }
    r.resize(L.w, L.h); r.render(scene, L.view); const c = mk(L.w, L.h), x = c.getContext('2d'); x.drawImage(r.canvas, 0, 0); words(x, L, look, o.title, o.line); return c;
  } finally { if (!keepR) r.dispose(); }
}
export async function saveStill(f, look, o) { const c = await drawStill(f, look, o); return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('blob'))), 'image/png')); }

/* ── moving pictures ── */
const TYPES = ['video/mp4;codecs=avc1.640033,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
export const canRecord = () => !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream);
let awake = false;
export class Recorder {
  constructor(f, look, format, long, track, rate) {
    this.f = f; this.L = layout(f, format, long); this.r = makeRenderer(mk(16, 16)); this.r.resize(this.L.w, this.L.h); this.c = mk(this.L.w, this.L.h); this.x = this.c.getContext('2d'); this.draw(look);
    this.c.className = 'hidden-video'; document.body.appendChild(this.c);
    /* hand every frame over ourselves: browsers skip frames of a canvas that is not on screen */
    let s = this.c.captureStream(0), v = s.getVideoTracks()[0]; this.push = v && v.requestFrame ? () => v.requestFrame() : s.requestFrame ? () => s.requestFrame() : null; if (!this.push) s = this.c.captureStream(30);
    if (track) s.addTrack(track.clone()); const type = TYPES.find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
    this.s = s; this.chunks = []; this.m = new MediaRecorder(s, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: rate || 12e6 }); this.type = (this.m.mimeType || type || 'video/webm').split(';')[0]; this.m.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
  }
  draw(look) { this.r.render(this.f.scene(look), this.L.view); this.x.drawImage(this.r.canvas, 0, 0); if (this.push) this.push(); }
  /* the first recording after the page opens can stay empty while the browser wakes its video encoder,
     so a throwaway recording runs until data really arrives */
  async warm(look) {
    if (awake) return; const m = new MediaRecorder(new MediaStream([this.s.getVideoTracks()[0]]), { mimeType: this.type }); let got = false; m.ondataavailable = (e) => { if (e.data && e.data.size) got = true; };
    m.start(150); const until = performance.now() + 15000; while (!got && performance.now() < until && !document.hidden) { this.draw(look); await new Promise((r) => setTimeout(r, 40)); }
    if (m.state !== 'inactive') { const end = new Promise((r) => { m.onstop = r; setTimeout(r, 1500); }); m.stop(); await end; } awake = got;
  }
  start() { this.m.start(250); }
  async stop() {
    /* the encoder may still be starting: hold the recording until it has answered, or the clip would be cut short */
    if (this.m.state === 'recording' && !this.chunks.length) { try { this.m.pause(); } catch (e) {} const until = performance.now() + 9000; while (!this.chunks.length && performance.now() < until) await new Promise((r) => setTimeout(r, 60)); }
    if (this.m.state !== 'inactive') { const end = new Promise((r) => { this.m.onstop = r; setTimeout(r, 8000); }); this.m.stop(); await end; } this.close(); return { blob: new Blob(this.chunks, { type: this.type }), ext: this.type.includes('mp4') ? 'mp4' : 'webm' }; }
  close() { this.s.getTracks().forEach((t) => t.stop()); this.r.dispose(); this.c.remove(); }
}

/* how many seconds of picture a finished video really holds */
export function lengthOf(blob) {
  return new Promise((ok) => {
    const v = document.createElement('video'), u = URL.createObjectURL(blob), end = (n) => { clearTimeout(t); URL.revokeObjectURL(u); v.removeAttribute('src'); ok(n); }, t = setTimeout(() => end(NaN), 4000); v.muted = true; v.preload = 'auto'; v.onerror = () => end(0);
    v.onloadedmetadata = () => { if (isFinite(v.duration)) return end(v.duration); v.ondurationchange = () => { if (isFinite(v.duration)) end(v.duration); }; v.currentTime = 1e7; }; v.src = u;
  });
}

export class GifMaker {
  constructor(f, format) { this.f = f; this.L = layout(f, format, 520); this.r = makeRenderer(mk(16, 16)); this.r.resize(this.L.w, this.L.h); this.c = mk(this.L.w, this.L.h); this.x = this.c.getContext('2d', { willReadFrequently: true }); this.frames = []; this.hist = new Uint32Array(65536); }
  draw(look) {
    this.r.render(this.f.scene(look), this.L.view); this.x.drawImage(this.r.canvas, 0, 0); const d = this.x.getImageData(0, 0, this.L.w, this.L.h).data, o = new Uint16Array(d.length / 4);
    for (let i = 0, j = 0; i < o.length; i++, j += 4) { const k = (d[j] >> 3) << 11 | (d[j + 1] >> 2) << 5 | d[j + 2] >> 3; o[i] = k; this.hist[k]++; } this.frames.push(o);
  }
  close() { this.r.dispose(); }
  palette() {
    let boxes = [[]]; for (let i = 0; i < 65536; i++) if (this.hist[i]) boxes[0].push([i >> 11 << 3, (i >> 5 & 63) << 2, (i & 31) << 3, this.hist[i], i]);
    while (boxes.length < 256) {
      let best = -1, bs = 0, ax = 0; boxes.forEach((b, i) => { if (b.length < 2) return; let w = 0; b.forEach((c) => { w += c[3]; }); for (let a = 0; a < 3; a++) { let lo = 255, hi = 0; for (const c of b) { if (c[a] < lo) lo = c[a]; if (c[a] > hi) hi = c[a]; } const s = (hi - lo) * Math.pow(w, 0.4); if (s > bs) { bs = s; best = i; ax = a; } } });
      if (best < 0) break; const b = boxes[best].sort((p, q) => p[ax] - q[ax]); let w = 0; b.forEach((c) => { w += c[3]; }); let acc = 0, cut = 1; for (let i = 0; i < b.length - 1; i++) { acc += b[i][3]; if (acc >= w / 2) { cut = i + 1; break; } cut = i + 1; } boxes.splice(best, 1, b.slice(0, cut), b.slice(cut));
    }
    const pal = new Uint8Array(768), map = new Uint8Array(65536); boxes.forEach((b, i) => { let w = 0; const s = [0, 0, 0]; b.forEach((c) => { w += c[3]; for (let a = 0; a < 3; a++) s[a] += c[a] * c[3]; map[c[4]] = i; }); for (let a = 0; a < 3; a++) pal[i * 3 + a] = w ? s[a] / w : 0; }); return { pal, map };
  }
  async encode(delay, tick) {
    const { pal, map } = this.palette(), { w, h } = this.L, out = []; const put = (...b) => out.push(Uint8Array.from(b)), two = (v) => [v & 255, v >> 8 & 255];
    put(...[...'GIF89a'].map((c) => c.charCodeAt(0)), ...two(w), ...two(h), 0xf7, 0, 0); out.push(pal); put(0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0);
    for (let i = 0; i < this.frames.length; i++) { put(0x21, 0xf9, 4, 4, ...two(delay), 0, 0, 0x2c, 0, 0, 0, 0, ...two(w), ...two(h), 0, 8); out.push(lzw(this.frames[i], map)); this.frames[i] = null; if (i % 3 === 2) { if (tick) tick(i / this.frames.length); await new Promise((r) => setTimeout(r, 0)); } }
    put(0x3b); return new Blob(out, { type: 'image/gif' });
  }
}
function lzw(px, map) {
  const out = []; let block = [], acc = 0, bits = 0, size = 9, next = 258; const dict = new Map();
  const byte = (b) => { block.push(b); if (block.length === 255) { out.push(255, ...block); block = []; } }, code = (c) => { acc |= c << bits; bits += size; while (bits >= 8) { byte(acc & 255); acc >>>= 8; bits -= 8; } };
  code(256); let cur = map[px[0]];
  for (let i = 1; i < px.length; i++) {
    const c = map[px[i]], k = cur << 8 | c, hit = dict.get(k); if (hit !== undefined) { cur = hit; continue; }
    code(cur); if (next < 4096) { dict.set(k, next++); if (next - 1 === 1 << size && size < 12) size++; } else { code(256); dict.clear(); next = 258; size = 9; } cur = c;
  }
  code(cur); code(257); if (bits) byte(acc & 255); if (block.length) out.push(block.length, ...block); out.push(0); return Uint8Array.from(out);
}

/* ── words ── */
/* tones as shapes everyone has: used where a style is drawn and has no letter of its own.
   Small pictures all share one width, so rows stay lined up in any chat. */
const TILES = { hearts: ['🖤', '❤️', '💗', '🤍'], flowers: ['🌿', '🌹', '🌺', '🌸'], stars: ['🌑', '🌠', '⭐', '🌟'] }, SHADES = ' ░▒▓█', EVEN = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], plainOnly = (t) => /^[\x20-\x7e]*$/.test(t);
/* how a style becomes text: which way it is written and how wide one character is */
export function textPlan(look) {
  const k = look.duo === 'two' ? 'words' : look.charset, own = look.duo === 'two' ? look.nameA + look.nameB : k === 'words' ? look.words : k === 'letter' ? look.letter.replace(/[\u2018\u2019\u201c\u201d\u2013\u2014\u2026]/g, '-') : look.custom;
  if (TILES[k] || k === 'emoji') return { way: 'tiles', wide: true, ratio: 1.12 }; if (['pixel', 'mosaic', 'halftone'].includes(k)) return { way: 'shades', ratio: 2.05 };
  if (k === 'script') return ['korean', 'japanese'].includes(look.script) ? { way: 'some', wide: true, blank: '\u3000', ratio: 1.12 } : { way: 'glyphs', swap: true, ratio: 2.05 };
  if (k === 'words' || k === 'letter' || k === 'custom') return plainOnly(own) ? { way: 'some', blank: ' ', ratio: 2.05 } : { way: 'glyphs', swap: true, ratio: 2.05 }; return { way: k === 'binary' ? 'some' : 'glyphs', blank: ' ', ratio: 2.05 };
}
export function asText(set, f, plan, onLight) {
  const { cols, rows } = f, n = cols * rows, ga = { g: new Uint16Array(n), a: new Float32Array(n), z: new Float32Array(n), t: new Float32Array(n) }, L = [], empty = plan.way === 'tiles' ? (onLight ? '⬜' : '⬛') : plan.blank || ' '; assign(set, f, ga); let turn = [0, 0];
  const own = TILES[set.kind], tiles = own && (onLight ? own.slice().reverse() : own), emoji = (c) => (c === '❤' || c === '☁' ? c + '\ufe0f' : c);
  for (let r = 0; r < rows; r++) {
    let s = ''; for (let c = 0; c < cols; c++) {
      const i = r * cols + c, t = ga.t[i], inside = f.hasMask ? f.mask[i] > 0.4 : true;
      if (plan.way === 'tiles') s += !inside || (!tiles && !ga.a[i]) ? empty : tiles ? tiles[Math.min(3, t * 4 | 0)] : emoji(set.glyphs[ga.g[i]].ch);
      else if (plan.way === 'shades') s += SHADES[Math.min(4, Math.round(t * 4.4))];
      else if (plan.way === 'some') {                               // light and dark come from how many characters there are
        if (t < 0.05 || Math.pow(t, 1.25) * 1.12 < (EVEN[(r & 3) * 4 + (c & 3)] + 0.5) / 16) s += empty; else if (set.seq) { const b = set.seqB && c >= cols >> 1 ? 1 : 0, q = b ? set.seqB : set.seq; let ch = set.glyphs[q[turn[b]++ % q.length]].ch; if (ch === ' ') ch = set.glyphs[q[turn[b]++ % q.length]].ch; s += ch; } else s += set.glyphs[ga.g[i]].ch;
      } else s += ga.a[i] ? set.glyphs[ga.g[i]].ch : ' ';
    }
    L.push(plan.way === 'tiles' ? s : s.replace(/[\s\u2800]+$/, ''));
  }
  const bare = (s) => !s || (plan.way === 'tiles' && Array.from(s).every((c) => c === empty)); while (L.length && bare(L[0])) L.shift(); while (L.length && bare(L[L.length - 1])) L.pop(); if (plan.way === 'tiles') return L.join('\n');
  const cut = Math.min(...L.filter(Boolean).map((s) => s.match(/^[\s\u2800]*/)[0].length), 999); return L.map((s) => s.slice(cut)).join('\n');
}

/* ── one living web page: the same engine as here, with the chosen style, touch and movement.
      It holds the drawn characters, never the photo, and nothing that was typed but not chosen. ── */
const PARTS = ['base', 'styles', 'render', 'effects', 'page']; let packed = null;
async function engine() {
  if (packed) return packed; const parts = await Promise.all(PARTS.map(async (n) => { const r = await fetch(new URL('./' + n + '.js', import.meta.url)); if (!r.ok) throw new Error('part ' + n); return r.text(); }));
  const code = parts.map((t, i) => { const names = []; const s = t.replace(/\r/g, '').replace(/^import \{([^}]*)\} from '\.\/(\w+)\.js';/gm, 'const {$1} = M.$2;').replace(/^export (const|class|function) (\w+)/gm, (_, k, n) => { names.push(n); return k + ' ' + n; }); if (/^(import|export)\b/m.test(s)) throw new Error('part ' + PARTS[i]); return `M.${PARTS[i]} = (() => {\n${s}\nreturn { ${names.join(', ')} };\n})();`; }).join('\n');
  return (packed = ("'use strict'; const M = {};\n" + code).replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--'));
}
const pack = (a) => { let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(s); };
/* a font file as text, so the typewriter looks right without the internet */
async function typeFace() {
  try { const css = await (await fetch('https://fonts.googleapis.com/css2?family=Special+Elite&display=swap')).text(), all = css.match(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g); if (!all) return ''; const b = new Uint8Array(await (await fetch(all[all.length - 1].slice(4, -1))).arrayBuffer()); return `@font-face{font-family:"Special Elite";src:url(data:font/woff2;base64,${pack(b)})}`; } catch (e) { return ''; }
}
const HINTS = { dust: ' to blow the portrait away', torch: ' to light the portrait', paint: ' to paint the colour back', secret: ' to find the hidden message', magnify: ' to look closely' };
export async function asPage(f, look, o) {
  await fonts(look); const code = await engine(), set = f.set, n = f.n, two = o.mode === 'two', kind = two ? 'words' : look.charset, needsColour = look.colorful || look.touch === 'paint', chars = [], at = new Map(), u8 = (src, k) => { const a = new Uint8Array(n); for (let i = 0; i < n; i++) a[i] = Math.min(255, Math.round(src[i] * k)); return pack(a); };
  const frames = o.frames.map((p) => {
    const ga = { g: new Uint16Array(n), a: new Float32Array(n), z: new Float32Array(n), t: new Float32Array(n) }; assign(set, p, ga, false); const lo = new Uint8Array(n), hi = new Uint8Array(n);
    for (let i = 0; i < n; i++) { const ch = set.glyphs[ga.g[i]].ch; if (!at.has(ch)) { at.set(ch, chars.length); chars.push(ch); } const k = at.get(ch); lo[i] = k; hi[i] = k >> 8; }
    return { g: pack(lo), h: set.count > 255 ? pack(hi) : undefined, a: u8(ga.a, 255), z: set.mode === 'size' ? u8(ga.z, 200) : undefined, t: u8(ga.t, 255), m: p.hasMask ? u8(p.mask, 255) : undefined, rgb: needsColour ? pack(p.rgb) : undefined, faces: p.faces.slice(0, 2).map((q) => ({ x: q.x, y: q.y, w: q.w, h: q.h, points: q.points.slice(0, 3) })) };
  });
  const keep = {}; ['touch', 'reach', 'strength', 'bounce', 'auto', 'motion', 'speed', 'amount', 'confetti', 'colorful', 'ink', 'ink2', 'gradient', 'bgHex', 'paper', 'wash', 'glow', 'scan', 'charset', 'script', 'every'].forEach((k) => { keep[k] = look[k]; });
  Object.assign(keep, { duo: two ? 'two' : 'none', words: '', letter: '', custom: '', secret: '', nameA: two ? look.nameA : '', nameB: two ? look.nameB : '' }); if (!two && ['words', 'letter', 'custom'].includes(kind)) keep[kind] = look[kind];
  let msg, paint; if (look.touch === 'secret') { f.setMessage(look.secret); const b = new Uint8Array(Math.ceil(n / 8)); for (let i = 0; i < n; i++) if (f.msg[i]) b[i >> 3] |= 1 << (i & 7); msg = pack(b); } if (look.touch === 'paint' && f.painted) paint = u8(f.paint, 255);
  const safe = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029'), esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), name = esc((o.title || '').trim() || 'Living Portrait'), light = rgbOf(look.bgHex).reduce((a, b) => a + b, 0) > 380;
  const hears = look.motion === 'voice' || (look.motion === 'music' && look.source === 'mic');   // the page may listen too, after a tap
  const data = safe({ cols: f.cols, rows: f.rows, aspect: f.aspect, chars, frames, mode: o.mode, at: o.at, look: keep, msg, paint, hears }), face = kind === 'typewriter' ? await typeFace() : '', say = hears ? ['Tap', 'Click'].map((t) => t + (look.motion === 'voice' ? ' to turn on the microphone, then blow or speak' : ' to turn on the microphone, then play music nearby')) : look.motion === 'explode' && !HINTS[look.touch] ? ['Tap to break the portrait apart', 'Click to break the portrait apart'] : look.touch === 'off' ? null : look.touch === 'pull' ? ['Hold a finger to gather, let go to burst', 'Hold the mouse to gather, let go to burst'] : ['Drag a finger', 'Move your cursor'].map((t) => t + (HINTS[look.touch] || ' across the portrait'));
  const ink = light ? '#2a2020' : '#f1ece6', split = o.mode === 'thennow' && frames.length > 1;
  return new Blob([`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="${look.bgHex}"><title>${name}</title>
<style>${face}html,body{margin:0;height:100%;background:${look.bgHex};color:${ink};overflow:hidden;overscroll-behavior:none;touch-action:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}canvas{position:fixed;left:0;top:0;width:100%;height:100%;display:block}
.hint{position:fixed;left:50%;bottom:calc(16px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);width:max-content;max-width:calc(100% - 32px);margin:0;padding:9px 16px;box-sizing:border-box;border-radius:12px;background:${light ? '#fff' : '#17151a'};color:${ink};font:600 15px/1.35 system-ui,sans-serif;text-align:center;text-wrap:balance;pointer-events:none;transition:opacity .5s}.hint.gone{opacity:0}.hint b{font-weight:inherit}@media(pointer:coarse){.hint .m{display:none}}@media(pointer:fine){.hint .t{display:none}}
.split{position:fixed;width:44px;margin-left:-22px;cursor:ew-resize}.split::before{content:'';position:absolute;left:21px;top:0;bottom:0;width:2px;background:${ink};opacity:.75}.split i{position:absolute;left:6px;top:50%;width:32px;height:32px;margin-top:-16px;border-radius:50%;background:${ink}}</style></head>
<body><canvas role="img" aria-label="${name}"></canvas>${split ? '<div class="split" role="slider" tabindex="0" aria-label="Slide between then and now" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"><i></i></div>' : ''}${say ? `<p class="hint"><b class="t">${say[0]}</b><b class="m">${say[1]}</b></p>` : ''}
<script>${code}
(document.fonts && ${face ? 'true' : 'false'} ? document.fonts.load('400 20px "Special Elite"').catch(() => {}) : Promise.resolve()).then(() => { M.view = M.page.play(${data}); });<\/script></body></html>`], { type: 'text/html' });
}

/* hands the file over: the share sheet on phones, a download everywhere else */
export async function deliver(blob, name, share) {
  if (share && navigator.canShare) { const file = new File([blob], name, { type: blob.type }); if (navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; } } }
  const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); return 'saved';
}
