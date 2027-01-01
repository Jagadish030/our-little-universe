/* Living Portrait: writes real MP4 files, picture by picture. Every picture carries its own time,
   so the finished video has the right length and every frame, however slow the phone or laptop is.
   Browsers without a video encoder of their own (WebCodecs) use the Recorder in export.js instead. */
import { mk } from './base.js';
import { makeRenderer } from './render.js';
import { layout } from './export.js';

const has = () => !!(window.VideoEncoder && window.VideoFrame);
/* the smallest H.264 level that holds this size and speed: old phones can play more of those */
const LEVELS = [[3600, 108000, '1f'], [8192, 245760, '28'], [8704, 522240, '2a'], [22080, 589824, '32'], [36864, 983040, '33'], [36864, 2073600, '34']];
async function pictures(w, h, fps, live) {
  const mb = Math.ceil(w / 16) * Math.ceil(h / 16), lv = LEVELS.find(([s, r]) => mb <= s && mb * fps <= r); if (!lv) return null;
  for (const p of ['6400', '4d40', '42e0']) {
    const c = { codec: 'avc1.' + p + lv[2], width: w, height: h, framerate: fps, bitrate: Math.round(Math.min(16e6, Math.max(3e6, w * h * fps * (live ? 0.075 : 0.095)))), latencyMode: live ? 'realtime' : 'quality', avc: { format: 'avc' } };
    try { const r = await VideoEncoder.isConfigSupported(c); if (r.supported) return c; } catch (e) { /* try the next kind */ }
  } return null;
}
async function sounds(rate, channels) {
  if (!window.AudioEncoder || !window.AudioData) return null;
  for (const codec of ['mp4a.40.2', 'opus']) { const c = { codec, sampleRate: rate, numberOfChannels: channels, bitrate: 160000 }; try { const r = await AudioEncoder.isConfigSupported(c); if (r.supported) return c; } catch (e) { /* try the next kind */ } } return null;
}

let woken = false;
export class Film {
  /* the first video after the page opens waits some seconds for the encoder: this wakes it while the choices are still being made */
  static wake(f) { if (woken || !f.n) return; woken = true; Film.make(f, { format: 'picture', long: 960, fps: 30 }).then((x) => { if (x) x.close(); }).catch(() => {}); }
  /* o: { format, long, fps, live, buffer: sound that is already known, track: sound that is still to come } -> a Film, or null when this browser can't */
  static async make(f, o) {
    if (!has()) return null; let audio = null;
    if (o.buffer) { audio = await sounds(o.buffer.sampleRate, 2); if (!audio) return null; }
    if (o.track) { if (!window.MediaStreamTrackProcessor) return null; const s = o.track.getSettings ? o.track.getSettings() : {}; audio = await sounds(s.sampleRate || o.rate || 48000, 2); if (!audio) return null; }
    for (const long of [o.long, 1280, 960]) for (const fps of o.fps > 30 ? [o.fps, 30] : [o.fps]) {
      if (long > o.long) continue; const L = layout(f, o.format, long), video = await pictures(L.w, L.h, fps, o.live); if (!video) continue;
      let film = null; try { film = new Film(f, L, video, audio, o, fps); await film.trial(); return film; } catch (e) { if (film) film.close(); if (window.console) console.warn(e); if (e && e.silent) return null; }
    } return null;
  }
  constructor(f, L, video, audio, o, fps) {
    this.f = f; this.L = L; this.fps = fps; this.o = o; this.video = video; this.audio = audio; this.pics = []; this.snds = []; this.key = -1e9; this.last = -1; this.bad = null;
    this.r = makeRenderer(mk(16, 16)); this.r.resize(L.w, L.h);
  }
  /* some browsers say yes and then can't: one picture goes through before anybody relies on it, and the encoder is awake afterwards */
  async trial() {
    const keep = (list) => (k, m) => { const d = new Uint8Array(k.byteLength); k.copyTo(d); list().push({ t: k.timestamp, d, key: k.type === 'key' }); if (m && m.decoderConfig) this[list === pics ? 'vc' : 'ac'] = m.decoderConfig; }, pics = () => this.pics, snds = () => this.snds, error = (x) => { this.bad = x; };
    this.v = new VideoEncoder({ output: keep(pics), error }); this.v.configure(this.video); const c = mk(this.L.w, this.L.h); c.getContext('2d').fillRect(0, 0, c.width, c.height);
    const v = new VideoFrame(c, { timestamp: 0 }); this.v.encode(v, { keyFrame: true }); v.close(); await Promise.race([this.v.flush(), new Promise((r, no) => setTimeout(() => no(Object.assign(new Error('encoder is silent'), { silent: true })), 25000))]); if (this.bad || !this.pics.length) throw this.bad || new Error('encoder is empty'); this.pics = [];
    if (this.audio) { this.a = new AudioEncoder({ output: keep(snds), error }); this.a.configure(this.audio); }
  }
  check() { if (this.bad) throw this.bad; if (this.r.lost) throw new Error('drawing was interrupted'); }
  /* at: microseconds from the start */
  draw(look, at) {
    this.check(); at = Math.round(at); if (at <= this.last) return; this.r.render(this.f.scene(look), this.L.view); const key = at - this.key >= 2e6; if (key) this.key = at;
    const v = new VideoFrame(this.r.canvas, { timestamp: at, duration: Math.round(1e6 / this.fps) }); try { this.v.encode(v, { keyFrame: key }); } finally { v.close(); } this.last = at;
  }
  get behind() { return this.v.encodeQueueSize; }
  /* waits until the encoder has caught up */
  async room() { const until = performance.now() + 20000; while (this.v.encodeQueueSize > 4) { this.check(); if (performance.now() > until) throw new Error('encoder stopped'); await new Promise((r) => { const t = setTimeout(r, 30); if ('ondequeue' in this.v) this.v.addEventListener('dequeue', () => { clearTimeout(t); r(); }, { once: true }); }); } }
  /* a whole sound at once */
  async sound(b) {
    const n = b.length, step = 4800, L = b.getChannelData(0), R = b.numberOfChannels > 1 ? b.getChannelData(1) : L;
    for (let i = 0; i < n; i += step) { this.check(); const m = Math.min(step, n - i), d = new Float32Array(m * 2); d.set(L.subarray(i, i + m), 0); d.set(R.subarray(i, i + m), m); const a = new AudioData({ format: 'f32-planar', sampleRate: b.sampleRate, numberOfFrames: m, numberOfChannels: 2, timestamp: Math.round(i / b.sampleRate * 1e6), data: d }); this.a.encode(a); a.close(); while (this.a.encodeQueueSize > 30) await new Promise((r) => setTimeout(r, 4)); }
  }
  /* sound while it is playing */
  listen() {
    if (!this.o.track || !this.a) return; const track = this.track = this.o.track.clone(), rd = this.reader = new MediaStreamTrackProcessor({ track, maxBufferSize: 300 }).readable.getReader(); let first = null, sent = 0;
    const quiet = (n, rate) => { while (n > 0) { const m = Math.min(n, 9600), b = new AudioData({ format: 'f32-planar', sampleRate: rate, numberOfFrames: m, numberOfChannels: 2, timestamp: Math.round(sent / rate * 1e6), data: new Float32Array(m * 2) }); this.a.encode(b); b.close(); sent += m; n -= m; } };   // a hole in the sound stays as long as it was, so the rest keeps time with the picture
    (async () => { for (;;) { const { value: a, done } = await rd.read(); if (done || !a) return; try { if (this.done) return; const nc = a.numberOfChannels, m = a.numberOfFrames, d = new Float32Array(m * 2); if (first === null) first = a.timestamp; const hole = Math.round((a.timestamp - first) / 1e6 * a.sampleRate) - sent; if (hole > a.sampleRate * 0.02) quiet(Math.min(hole, a.sampleRate * 30), a.sampleRate); for (let c = 0; c < 2; c++) a.copyTo(d.subarray(c * m, c * m + m), { planeIndex: Math.min(c, nc - 1), format: 'f32-planar' }); const b = new AudioData({ format: 'f32-planar', sampleRate: a.sampleRate, numberOfFrames: m, numberOfChannels: 2, timestamp: Math.round(sent / a.sampleRate * 1e6), data: d }); this.a.encode(b); b.close(); sent += m; } finally { a.close(); } } })().catch((e) => { if (!this.done && window.console) console.warn(e); });
  }
  /* -> { blob, ext }; end: how long the video is, in microseconds */
  async stop(end) {
    if (this.reader) await new Promise((r) => setTimeout(r, 120));   // the last bit of sound is still on its way
    this.done = true; try { await this.v.flush(); if (this.a) await this.a.flush(); this.check(); if (!this.pics.length || !this.vc || !this.vc.description) throw new Error('empty'); return { blob: write(this, Math.max(end || 0, this.last + 1000)), ext: 'mp4' }; } finally { this.close(); }
  }
  close() { this.done = true; for (const e of [this.v, this.a]) if (e && e.state !== 'closed') e.close(); if (this.reader) this.reader.cancel().catch(() => {}); if (this.track) this.track.stop(); this.r.dispose(); }
}

/* ── the MP4 file itself ── */
const u16 = (n) => [n >>> 8 & 255, n & 255], u32 = (n) => [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255], str = (s) => Array.from(s, (c) => c.charCodeAt(0)), zero = (n) => new Array(n).fill(0);
function box(name, ...parts) { let n = 8; for (const p of parts) n += p.length; const o = new Uint8Array(n); o.set(u32(n), 0); o.set(str(name), 4); let at = 8; for (const p of parts) { o.set(p, at); at += p.length; } return o; }
const many = (list) => { const o = new Uint8Array(list.length * 4); list.forEach((n, i) => { o.set(u32(n), i * 4); }); return o; };
const MATRIX = [...u32(65536), ...zero(12), ...u32(65536), ...zero(12), ...u32(0x40000000)];
const bytesOf = (d) => (d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength));
const runs = (list) => { const o = []; for (const d of list) { const l = o[o.length - 1]; if (l && l[1] === d) l[0]++; else o.push([1, d]); } return o; };

function colour(c) {
  const P = { bt709: 1, bt470bg: 5, smpte170m: 6 }, T = { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 }, M = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6 }; if (!c || !(c.primaries in P) || !(c.transfer in T) || !(c.matrix in M)) return [];
  return box('colr', str('nclx'), u16(P[c.primaries]), u16(T[c.transfer]), u16(M[c.matrix]), [c.fullRange ? 128 : 0]);
}
function aacConfig(rate, ch) { const i = Math.max(0, [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000].indexOf(rate)); return new Uint8Array([2 << 3 | i >> 1, (i & 1) << 7 | ch << 3]); }
function soundEntry(film) {
  const a = film.audio, d = film.ac && film.ac.description ? bytesOf(film.ac.description) : null, head = [...zero(6), ...u16(1), ...zero(8), ...u16(2), ...u16(16), ...zero(4), ...u16(a.sampleRate), 0, 0];
  if (a.codec === 'opus') { const o = d && d.length >= 19 ? d : null, pre = o ? o[10] | o[11] << 8 : 312; return box('Opus', head, box('dOps', [0, 2], u16(pre), u32(a.sampleRate), [0, 0, 0])); }
  const c = d || aacConfig(a.sampleRate, 2), dec = [4, 13 + 2 + c.length, 0x40, 0x15, 0, 0, 0, ...u32(a.bitrate), ...u32(a.bitrate), 5, c.length, ...c], es = [3, 3 + dec.length + 3, 0, 1, 0, ...dec, 6, 1, 2];
  return box('mp4a', head, box('esds', zero(4), es));
}
function write(film, end) {
  const { w, h } = film.L, SCALE = 90000, ticks = (us) => Math.round(us * SCALE / 1e6), pics = film.pics, rate = film.audio ? film.audio.sampleRate : 0;
  /* pictures arrive in the order they are decoded, which may not be the order they are shown */
  const shown = pics.map((p) => ticks(p.t)).sort((a, b) => a - b), start = shown[0], total = Math.max(ticks(end) - start, shown[shown.length - 1] - start + 1), vd = shown.map((t, i) => (i + 1 < shown.length ? shown[i + 1] : start + total) - t), shift = pics.map((p, i) => ticks(p.t) - shown[i]);
  /* sound that runs past the last picture is left out */
  const per = film.audio && film.audio.codec === 'opus' ? 960 * rate / 48000 : 1024, snds = film.snds.slice(0, Math.max(1, Math.round(total / SCALE * rate / per)));
  const order = []; let i = 0, j = 0; while (i < pics.length || j < snds.length) { if (j >= snds.length || (i < pics.length && (shown[i] - start) / SCALE <= j * per / rate)) order.push([0, i++]); else order.push([1, j++]); }
  const ms = Math.round(total / SCALE * 1000), put = [[], []];
  const track = (id, kind, scale, length, entry, samples, durs, extra) => box('trak', box('tkhd', [0, 0, 0, 3], zero(8), u32(id), zero(4), u32(ms), zero(8), zero(2), zero(2), kind ? [1, 0] : [0, 0], zero(2), MATRIX, kind ? zero(8) : [...u16(w), 0, 0, ...u16(h), 0, 0]),
    box('mdia', box('mdhd', zero(4), zero(8), u32(scale), u32(length), [0x55, 0xc4, 0, 0]), box('hdlr', zero(8), str(kind ? 'soun' : 'vide'), zero(12), str(kind ? 'Sound\0' : 'Video\0')),
      box('minf', kind ? box('smhd', zero(8)) : box('vmhd', [0, 0, 0, 1], zero(8)), box('dinf', box('dref', zero(4), u32(1), box('url ', [0, 0, 0, 1]))),
        box('stbl', box('stsd', zero(4), u32(1), entry), box('stts', zero(4), u32(runs(durs).length), many(runs(durs).flat())), ...extra, box('stsc', zero(4), u32(1), many([1, 1, 1])), box('stsz', zero(8), u32(samples.length), many(samples.map((s) => s.d.length))), box('stco', zero(4), u32(samples.length), many(put[id - 1]))))));
  const entry = box('avc1', zero(6), u16(1), zero(16), u16(w), u16(h), u32(0x480000), u32(0x480000), zero(4), u16(1), zero(32), u16(24), [255, 255], box('avcC', bytesOf(film.vc.description)), colour(film.vc.colorSpace)), keys = pics.map((p, k) => (p.key ? k + 1 : 0)).filter(Boolean);
  const extra = [box('stss', zero(4), u32(keys.length), many(keys))]; if (shift.some(Boolean)) extra.push(box('ctts', [1, 0, 0, 0], u32(runs(shift).length), many(runs(shift).flat())));
  const top = box('ftyp', str('isom'), u32(512), str('isomiso2avc1mp41')), moov = () => box('moov', box('mvhd', zero(12), u32(1000), u32(ms), u32(65536), [1, 0], zero(10), MATRIX, zero(24), u32(3)), track(1, 0, SCALE, total, entry, pics, vd, extra), ...(snds.length ? [track(2, 1, rate, snds.length * per, soundEntry(film), snds, snds.map(() => per), [])] : []));
  put[0] = pics.map(() => 0); put[1] = snds.map(() => 0); let at = top.length + moov().length + 8; const from = at, parts = [];   // the list of places has the same size whatever it says, so it can be measured first
  for (const [k, n] of order) { const d = (k ? snds : pics)[n].d; put[k][n] = at; at += d.length; parts.push(d); }
  return new Blob([top, moov(), new Uint8Array([...u32(at - from + 8), ...str('mdat')]), ...parts], { type: 'video/mp4' });
}
