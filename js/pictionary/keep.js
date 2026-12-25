/* Pictionary: things you keep. Sharp pictures, videos and GIFs of a drawing being made,
   words you have seen lately, and the history between the two of you. */
(() => {
'use strict';
const P = window.PictInk, { W, H } = P, FOOT = 60;
const read = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v === null ? d : v; } catch (e) { return d; } }, write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };

/* ── pictures ── */
function footer(x, g) {
  x.fillStyle = '#F4E9DC'; x.fillRect(0, H, W, FOOT); x.fillStyle = '#3B2A33'; x.textBaseline = 'middle'; x.textAlign = 'right'; x.font = '700 20px Quicksand,system-ui,sans-serif'; const by = 'drawn by ' + (g.by || 'someone'), room = W - 60 - x.measureText(by).width; x.fillText(by, W - 20, H + 31);
  x.textAlign = 'left'; let s = 28; do { x.font = s + "px 'Permanent Marker','Comic Sans MS',cursive"; s--; } while (s > 12 && x.measureText(g.word || '').width > room); x.fillText(g.word || '', 20, H + 31);
}
function framed(scale) { const c = P.mk(Math.round(W * scale / 2) * 2, Math.round((H + FOOT) * scale / 2) * 2), x = c.getContext('2d', { willReadFrequently: false }); x.setTransform(scale, 0, 0, scale, 0, 0); return [c, x]; }
const toBlob = (c, type, q) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('picture'))), type, q));
function card(board, g) { const [c, x] = framed(2); x.drawImage(board.bg, 0, 0, W, H); x.drawImage(board.inkCv, 0, 0, W, H); footer(x, g); return c.toDataURL('image/jpeg', 0.92); }
async function picture(g) { await new Promise((r) => setTimeout(r, 30)); const [c, x] = framed(3); x.drawImage(P.render(g.steps, 3), 0, 0, W, H); footer(x, g); return toBlob(c, 'image/png'); }

/* ── a drawing being made, from 0 (empty) to 1 (finished) ── */
class Film {
  constructor(g, scale) {
    this.g = g; this.steps = g.steps.map((s) => ({ ...s, mem: undefined, drawn: 0 })); this.board = P.boardOf(this.steps); const wt = (s) => (P.isBrush(s.n) || s.n === 'erase' ? Math.max(6, Math.min(160, s.p.length)) : s.n === 'board' ? 0 : 14); this.ends = []; let t = 0; for (const s of this.steps) this.ends.push(t += wt(s)); this.total = t || 1;
    [this.c, this.x] = framed(scale); this.s = scale; this.ink = new P.Ink(P.mk(1, 1), scale); this.live = P.mk(W * scale, H * scale); this.lx = this.live.getContext('2d'); this.lx.setTransform(scale, 0, 0, scale, 0, 0); this.back = P.mk(W * scale, H * scale); const b = this.back.getContext('2d'); b.setTransform(scale, 0, 0, scale, 0, 0); P.paintBoard(b, this.board); this.at = 0;
  }
  /* roughly how long it should last */
  get seconds() { return Math.max(3, Math.min(12, 2 + this.total / 90)); }
  frame(q) {
    const t = q * this.total; if (this.at && t < (this.ends[this.at - 1] || 0)) { this.ink.clear(); this.at = 0; } while (this.at < this.steps.length && this.ends[this.at] <= t + 0.001) this.ink.apply(this.steps[this.at++], this.board);
    const st = this.steps[this.at], x = this.x; x.drawImage(this.back, 0, 0, W, H); let part = null; if (st && (P.isBrush(st.n) || st.n === 'erase')) { const from = this.at ? this.ends[this.at - 1] : 0, n = Math.floor(st.p.length * (t - from) / Math.max(1, this.ends[this.at] - from)); if (n > 0) part = { ...st, p: st.p.slice(0, n), mem: undefined }; }
    if (part && part.n === 'erase') { this.lx.clearRect(0, 0, W, H); this.lx.drawImage(this.ink.cv, 0, 0, W, H); this.lx.save(); this.lx.globalCompositeOperation = 'destination-out'; P.mark(this.lx, part, this.board, 0); this.lx.restore(); x.drawImage(this.live, 0, 0, W, H); }
    else { x.drawImage(this.ink.cv, 0, 0, W, H); if (part) { this.lx.clearRect(0, 0, W, H); P.mark(this.lx, part, this.board, 0); x.save(); x.globalAlpha = part.o; x.drawImage(this.live, 0, 0, W, H); x.restore(); } } footer(x, this.g); return this.c;
  }
}
const TYPES = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
const videoType = () => (window.MediaRecorder && HTMLCanvasElement.prototype.captureStream ? TYPES.find((t) => MediaRecorder.isTypeSupported(t)) || '' : '');
async function video(g, tick) {
  const type = videoType(); if (!type) throw new Error('no recorder'); const f = new Film(g, 1.6); f.frame(0); let st = f.c.captureStream(0), tr = st.getVideoTracks()[0]; if (!tr.requestFrame) { st = f.c.captureStream(30); tr = null; }
  const push = () => { if (tr) tr.requestFrame(); }; const rec = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: 7e6 }), bits = []; rec.ondataavailable = (e) => { if (e.data.size) bits.push(e.data); }; const done = new Promise((r) => { rec.onstop = r; });
  const len = f.seconds * 1000, hold = 1600, beat = (ms) => new Promise((r) => setTimeout(r, ms)); rec.start(200); for (let i = 0; i < 80 && !bits.length; i++) { f.frame(0); push(); await beat(33); } const t0 = performance.now();
  for (;;) { const t = performance.now() - t0; f.frame(Math.min(1, t / len)); push(); if (tick) tick(Math.min(1, t / (len + hold))); if (t > len + hold) break; await beat(33); } rec.stop(); await done; st.getTracks().forEach((q) => q.stop()); const b = new Blob(bits, { type: type.split(';')[0] }); if (b.size < 2000) throw new Error('empty video'); return b;
}

/* ── GIF ── */
function lzw(px, map) {
  const out = []; let block = [], acc = 0, bits = 0, size = 9, next = 258; const dict = new Map(), byte = (b) => { block.push(b); if (block.length === 255) { out.push(255, ...block); block = []; } }, code = (c) => { acc |= c << bits; bits += size; while (bits >= 8) { byte(acc & 255); acc >>>= 8; bits -= 8; } };
  code(256); let cur = map[px[0]]; for (let i = 1; i < px.length; i++) { const c = map[px[i]], k = cur << 8 | c, hit = dict.get(k); if (hit !== undefined) { cur = hit; continue; } code(cur); if (next < 4096) { dict.set(k, next++); if (next - 1 === 1 << size && size < 12) size++; } else { code(256); dict.clear(); next = 258; size = 9; } cur = c; }
  code(cur); code(257); if (bits) byte(acc & 255); if (block.length) out.push(block.length, ...block); out.push(0); return Uint8Array.from(out);
}
function palette(hist) {
  const boxes = [[]]; for (let i = 0; i < 65536; i++) if (hist[i]) boxes[0].push([i >> 11 << 3, (i >> 5 & 63) << 2, (i & 31) << 3, hist[i], i]);
  while (boxes.length < 256) { let best = -1, bs = 0, ax = 0; boxes.forEach((b, i) => { if (b.length < 2) return; let w = 0; b.forEach((c) => { w += c[3]; }); for (let a = 0; a < 3; a++) { let lo = 255, hi = 0; for (const c of b) { if (c[a] < lo) lo = c[a]; if (c[a] > hi) hi = c[a]; } const s = (hi - lo) * Math.pow(w, 0.4); if (s > bs) { bs = s; best = i; ax = a; } } }); if (best < 0) break; const b = boxes[best].sort((p, q) => p[ax] - q[ax]); let w = 0; b.forEach((c) => { w += c[3]; }); let acc = 0, cut = 1; for (let i = 0; i < b.length - 1; i++) { acc += b[i][3]; cut = i + 1; if (acc >= w / 2) break; } boxes.splice(best, 1, b.slice(0, cut), b.slice(cut)); }
  const pal = new Uint8Array(768), map = new Uint8Array(65536); boxes.forEach((b, i) => { let w = 0; const s = [0, 0, 0]; b.forEach((c) => { w += c[3]; for (let a = 0; a < 3; a++) s[a] += c[a] * c[3]; map[c[4]] = i; }); for (let a = 0; a < 3; a++) pal[i * 3 + a] = w ? Math.min(255, s[a] / w + (s[a] / w > 240 ? 6 : 0)) : 0; }); return { pal, map };
}
async function gif(g, tick) {
  const f = new Film(g, 0.7), w = f.c.width, h = f.c.height, n = Math.round(Math.min(56, f.seconds * 7)), frames = [], hist = new Uint32Array(65536), small = P.mk(w, h), sx = small.getContext('2d', { willReadFrequently: true });
  for (let i = 0; i <= n; i++) { sx.drawImage(f.frame(i / n), 0, 0); const d = sx.getImageData(0, 0, w, h).data, o = new Uint16Array(w * h); for (let k = 0, j = 0; k < o.length; k++, j += 4) { const v = (d[j] >> 3) << 11 | (d[j + 1] >> 2) << 5 | d[j + 2] >> 3; o[k] = v; hist[v]++; } frames.push(o); if (i % 4 === 3) { if (tick) tick(i / n * 0.4); await new Promise((r) => setTimeout(r, 0)); } }
  const { pal, map } = palette(hist), out = [], put = (...b) => out.push(Uint8Array.from(b)), two = (v) => [v & 255, v >> 8 & 255]; put(...[...'GIF89a'].map((c) => c.charCodeAt(0)), ...two(w), ...two(h), 0xf7, 0, 0); out.push(pal); put(0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0);
  for (let i = 0; i < frames.length; i++) { put(0x21, 0xf9, 4, 4, ...two(i === frames.length - 1 ? 200 : 14), 0, 0, 0x2c, 0, 0, 0, 0, ...two(w), ...two(h), 0, 8); out.push(lzw(frames[i], map)); frames[i] = null; if (i % 2) { if (tick) tick(0.4 + 0.6 * i / n); await new Promise((r) => setTimeout(r, 0)); } } put(0x3b); return new Blob(out, { type: 'image/gif' });
}

/* ── words you have already had, so they don't come round again too soon ── */
const Used = { list: (() => { const l = read('pictUsedWords', []); return Array.isArray(l) ? l.filter((w) => typeof w === 'string').slice(-900) : []; })(), get set() { return this._s || (this._s = new Set(this.list)); }, has(k) { return this.set.has(k); }, age(k) { return this.list.lastIndexOf(k); }, add(k) { if (!k) return; if (this.set.has(k)) this.list = this.list.filter((w) => w !== k); this.list.push(k); this.set.add(k); while (this.list.length > 900) this.set.delete(this.list.shift()); write('pictUsedWords', this.list); } };

/* ── finished games ── */
const clip = (s, n) => String(s === undefined || s === null ? '' : s).slice(0, n);
function cleanGame(g) {
  if (!g || typeof g !== 'object' || !/^[A-Z0-9]{5}-[a-z0-9]{6,12}$/.test(g.id) || !(g.at > 1.6e12 && g.at < Date.now() + 864e5) || !Array.isArray(g.p)) return null;
  const p = g.p.slice(0, 8).filter((x) => x && x.id).map((x) => ({ id: clip(x.id, 20), n: clip(x.n, 14), s: Math.max(0, Math.round(Number(x.s) || 0)), b: Array.isArray(x.b) ? x.b.slice(0, 10).map((k) => clip(k, 12)) : [] })); return p.length < 2 ? null : { id: g.id, at: Math.round(g.at), m: g.m === 'coop' ? 'coop' : 'versus', p, k: Math.max(0, Math.round(Number(g.k) || 0)), t: Math.max(0, Math.round(Number(g.t) || 0)) };
}
const Games = {
  list: (() => { const l = read('pictGames', []); return (Array.isArray(l) ? l : []).map(cleanGame).filter(Boolean); })(),
  add(raw) { const g = cleanGame(raw); if (!g || this.list.some((x) => x.id === g.id)) return false; this.list.push(g); this.list.sort((a, b) => b.at - a.at); this.list = this.list.slice(0, 400); write('pictGames', this.list); return true; },
  duo() { return this.list.filter((g) => g.m === 'versus' && ['J', 'M'].every((id) => g.p.some((p) => p.id === id))).map((g) => { const s = (id) => g.p.find((p) => p.id === id).s; return { g, win: s('J') === s('M') ? '' : s('J') > s('M') ? 'J' : 'M', j: s('J'), m: s('M') }; }); },
  tally() { const d = this.duo(), c = { J: 0, M: 0, tie: 0, n: d.length, run: 0, who: '' }; d.forEach((x) => { c[x.win || 'tie']++; }); if (d.length && d[0].win) { c.who = d[0].win; for (const x of d) { if (x.win !== c.who) break; c.run++; } } return c; }
};
/* favourites in the memory album: only their ids are kept here */
const Favs = { list: (() => { const l = read('pictFavs', []); return Array.isArray(l) ? l.map(String).slice(0, 500) : []; })(), has(id) { return this.list.includes(String(id)); }, set(id, on) { id = String(id); this.list = this.list.filter((x) => x !== id); if (on) this.list.unshift(id); this.list = this.list.slice(0, 500); write('pictFavs', this.list); }, merge(ids) { let n = 0; for (const id of ids || []) { const k = clip(id, 40); if (k && !this.has(k) && this.list.length < 500) { this.list.push(k); n++; } } if (n) write('pictFavs', this.list); return n; } };
window.PictKeep = { card, picture, video, gif, videoType, Film, Used, Games, Favs };
})();
