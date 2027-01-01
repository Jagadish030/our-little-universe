/* Living Portrait: ties everything together. */
import { mk, clamp, loadVision, visionReady, lookAt } from './vision.js';
import { readPicture, blendFrames, splitFrames } from './picture.js';
import { glyphSet } from './styles.js';
import { Field, beat } from './effects.js';
import { makeRenderer, FlatRenderer } from './render.js';
import { clean, fromOld, resolved, coarse, LOOKS, DAYS, lookPatch } from './looks.js';
import * as lib from './library.js';
import * as snd from './audio.js';
import * as out from './export.js';
import { buildPanels, icon } from './panels.js';

const $ = (id) => document.getElementById(id);
const MAX_ITEMS = 60, MAX_SECONDS = 30, MAX_BYTES = 60 * 1024 * 1024;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const stage = $('stage');
let renderer = makeRenderer($('cv'));
const field = new Field();

const app = { items: [], item: null, look: null, view: 'home', field, songReady: false }; app.flat = () => !renderer.gl;
app.lib = lib; app.snd = snd; app.out = out;

/* ── messages ── */
let toastT = 0;
const toast = app.toast = (msg, action) => {
  const t = $('toast'); t.textContent = msg;
  if (action) { const b = document.createElement('button'); b.type = 'button'; b.className = 'toast-btn'; b.textContent = action.label; b.onclick = () => { t.classList.remove('show'); action.fn(); }; t.appendChild(b); }
  t.classList.toggle('has-action', !!action); t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), action ? 7000 : 3600);
};
const busy = app.busy = (text) => { $('busy').textContent = text || ''; $('busy').classList.toggle('is-hidden', !text); };

/* ── settings: each portrait remembers its own look ── */
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
let shared = read('lp-settings-3') ? clean(read('lp-settings-3')) : fromOld(read('lp-settings-2'));
const lookFor = (it) => (it && it.look ? clean(it.look) : { ...shared, duo: 'none', partner: null, nameA: '', nameB: '' });
let saveT = 0, dirtyItem = null, warned = false;
function persistNow() { clearTimeout(saveT); const it = dirtyItem; dirtyItem = null; if (it && app.items.includes(it)) lib.DB.put(it).catch(keepWarn); }
function persist() {
  const it = app.item; if (!it) return; it.look = { ...app.look }; shared = { ...app.look }; write('lp-settings-3', shared);
  if (it.kind === 'camera') return; if (dirtyItem && dirtyItem !== it) persistNow(); dirtyItem = it; clearTimeout(saveT); saveT = setTimeout(persistNow, 500);
}
const keepWarn = () => { if (!warned) { warned = true; toast('This browser mode can’t keep portraits after you leave.'); } };

const past = new Map(); let lastKey = '', lastAt = 0;
const book = () => { const id = app.item ? app.item.id : ''; if (!past.has(id)) past.set(id, { back: [], next: [] }); return past.get(id); };
const snap = () => JSON.stringify({ look: app.look, edit: app.item.edit || null });
const READ = ['cols', 'contrast', 'brightness', 'detail', 'cutout', 'invert', 'charset', 'words', 'letter', 'custom', 'script', 'paper', 'richness', 'duo', 'partner', 'nameA', 'nameB'];
app.change = (patch, quiet) => {
  if (!app.item) return; const keys = Object.keys(patch).filter((k) => app.look[k] !== patch[k]); if (!keys.length) return;
  const sig = keys.join(), now = Date.now(), b = book(); if (sig !== lastKey || now - lastAt > 900) { b.back.push(snap()); if (b.back.length > 60) b.back.shift(); } lastKey = sig; lastAt = now; b.next.length = 0;
  apply({ ...app.look, ...patch }, keys, quiet);
};
function apply(look, keys, quiet) {
  const before = app.look; app.look = clean(look); persist();
  if (before.motion !== app.look.motion) { field.resetMotion(); sound(true); if (app.look.motion === 'depth') tilt(); }
  if (before.source !== app.look.source) sound(true);
  if (keys.includes('touch')) { field.lamp = null; hint(); }
  if (keys.some((k) => READ.includes(k))) queue(); else { field.recolour(resolved(app.look)); kick(); }
  if (keys.includes('duo') || keys.includes('partner')) duoReset();
  if (!quiet) app.refresh(); tools();
}
function travel(from, to) { if (!from.length) return; to.push(snap()); const s = JSON.parse(from.pop()); lastKey = ''; const editChanged = JSON.stringify(app.item.edit || null) !== JSON.stringify(s.edit); app.item.edit = s.edit || undefined; if (editChanged) app.refreshPreviews(); apply(s.look, [...READ, 'touch']); }
app.undo = () => travel(book().back, book().next); app.redo = () => travel(book().next, book().back);
app.useLook = (id, fresh) => { app.change(lookPatch(id, app.look, fresh)); };
app.setEdit = (edit) => { const b = book(); b.back.push(snap()); b.next.length = 0; lastKey = ''; app.item.edit = edit; persist(); app.refreshPreviews(); if (app.video) sizeFrame(); queue(); tools(); };

/* ── pictures: open once, crop when asked, remember who is in them ── */
const raws = new Map(), pics = new Map(), seen = new Map(), aligned = new Map();
const keep = (m, k, v, max) => { m.delete(k); m.set(k, v); while (m.size > max) m.delete(m.keys().next().value); return v; };
async function raw(it) {
  if (raws.has(it.id)) return keep(raws, it.id, raws.get(it.id), 5);
  if (it.kind === 'video') { const v = await lib.openClip(it.blob); try { v.pause(); return keep(raws, it.id, lib.toCanvas(v, 1200), 5); } finally { lib.closeClip(v); } }
  const d = await lib.decode(it.blob), c = lib.toCanvas(d, 1800); if (d.close) d.close(); return keep(raws, it.id, c, 5);
}
export function edited(src, e, side, into) {
  const sw = src.videoWidth || src.width, sh = src.videoHeight || src.height, E = e || { x: 0, y: 0, w: 1, h: 1, rot: 0, flip: false }, odd = E.rot % 2, W = odd ? sh : sw, H = odd ? sw : sh, k = Math.min(1, side / Math.max(W * E.w, H * E.h));
  const w = Math.max(2, Math.round(W * E.w * k)), h = Math.max(2, Math.round(H * E.h * k)), c = into || mk(w, h); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  const x = c.getContext('2d', { willReadFrequently: !!into }); x.imageSmoothingQuality = 'high'; x.setTransform(k, 0, 0, k, -E.x * W * k, -E.y * H * k); x.translate(W / 2, H / 2); if (E.flip) x.scale(-1, 1); x.rotate(E.rot * Math.PI / 2); x.drawImage(src, -sw / 2, -sh / 2, sw, sh); x.setTransform(1, 0, 0, 1, 0, 0); return c;
}
app.edited = edited; app.raw = raw;
async function pic(it) { const key = it.id + '|' + JSON.stringify(it.edit || 0); if (pics.has(key)) return keep(pics, key, pics.get(key), 6); return keep(pics, key, { key, canvas: edited(await raw(it), it.edit, 1500) }, 6); }
let waiting = false;
function who(p) {
  if (seen.has(p.key)) return seen.get(p.key);
  if (visionReady()) { const v = lookAt(p.canvas); if (v) keep(seen, p.key, v, 40); return v; }
  if (!waiting) { waiting = true; loadVision().catch(() => false).then((ok) => { waiting = false; if (ok && app.item) { app.refreshPreviews(); queue(); } else if (!app.working) busy(''); }); } return null;
}
app.who = who;

/* second pictures are lined up face to face with the first */
function lineUp(A, B, zoom) {
  const key = A.key + '>' + B.key + zoom; if (aligned.has(key)) return aligned.get(key); const va = who(A), vb = who(B), w = A.canvas.width, h = A.canvas.height, c = mk(w, h), x = c.getContext('2d'), b = B.canvas, cover = Math.max(w / b.width, h / b.height), fa = va && va.faces[0], fb = vb && vb.faces[0];
  let s = cover, dx = (w - b.width * s) / 2, dy = (h - b.height * s) * 0.3;
  if (fb) {
    const cx = (fb.x + fb.w / 2) * b.width, cy = (fb.y + fb.h / 2) * b.height; let tx = w / 2, ty = h * 0.4;
    if (fa && zoom) { s = clamp(fa.w * w / (fb.w * b.width), cover * 0.8, cover * 4); tx = (fa.x + fa.w / 2) * w; ty = (fa.y + fa.h / 2) * h; }
    dx = tx - cx * s; dy = ty - cy * s; if (s >= cover) { dx = clamp(dx, w - b.width * s, 0); dy = clamp(dy, h - b.height * s, 0); }
  }
  x.fillStyle = '#000'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(b, dx, dy, b.width * s, b.height * s); const p = { key, canvas: c }; return visionReady() ? keep(aligned, key, p, 6) : p;
}
function sideBySide(A, B) {
  const key = A.key + '+' + B.key; if (aligned.has(key)) return aligned.get(key); const w = 620, h = 900, c = mk(w * 2, h), x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
  [A, B].forEach((p, i) => { const v = who(p), f = v && v.faces[0], b = p.canvas, cover = Math.max(w / b.width, h / b.height); let s = cover, cx = b.width / 2, cy = b.height * 0.42; if (f) { s = clamp(h * 0.3 / (f.h * b.height), cover, cover * 5); cx = (f.x + f.w / 2) * b.width; cy = (f.y + f.h * 0.6) * b.height; } const dx = clamp(w / 2 - cx * s, w - b.width * s, 0), dy = clamp(h * 0.4 - cy * s, h - b.height * s, 0); x.save(); x.beginPath(); x.rect(i * w, 0, w, h); x.clip(); x.drawImage(b, i * w + dx, dy, b.width * s, b.height * s); x.restore(); });
  const p = { key, canvas: c, split: true }; return visionReady() ? keep(aligned, key, p, 6) : p;
}
app.others = () => app.items.filter((i) => i !== app.item && i.kind !== 'video');
const partner = () => { const o = app.others(); return o.find((i) => i.id === app.look.partner) || o[0] || null; };
app.partnerItem = partner;

/* ── build: picture -> grid -> characters ── */
let visit = 0;   // which portrait is open; drawing has a counter of its own, or a redraw would throw away a clip that is still opening
let token = 0, queued = false, current = null, temporal = {}, duo = { a: null, b: null, mix: null, t: 0, i: 0, next: null, busy: false, at: 0.5 };
const queue = app.queue = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; build(); }); };
function duoReset() { duo.a = duo.b = duo.mix = null; duo.t = 0; duo.i = 0; duo.k = 0; duo.shown = null; }
const opts = (L, set, extra) => ({ sy: set.sy, contrast: L.contrast, brightness: L.brightness, detail: L.detail, cutout: L.cutout, invert: L.invert, paper: L.paper, richness: L.richness, sketch: set.sketch, ...extra });

function gridFor(aspect, set, L, video) {
  if ((app.panel === 'save' || app.capturing) && field.n && field.set === set && Math.abs(field.W / field.H / aspect - 1) < 0.03) return { cols: field.cols, rows: field.rows, A: field.aspect };   // the save panel makes the drawing area smaller; what is saved keeps its detail
  const dpr = ratio(), reserve = $('vbar').classList.contains('is-hidden') ? 0 : 66, aw = Math.max(80, stage.clientWidth - 20), ah = Math.max(80, stage.clientHeight - 20 - reserve); let w = aw; if (w / aspect > ah) w = ah * aspect;
  const px = w * dpr; let u = Math.max(coarse ? 4 : 3, Math.round(px / (L.cols * set.scale))), cols, rows, A; const cap = video ? (coarse ? 6500 : 15000) : coarse ? 20000 : 42000;
  for (;; u++) { A = Math.round(u * set.aspect) / u; cols = Math.max(12, Math.floor(px / u)); rows = Math.max(8, Math.round(cols / aspect / A)); if (cols * rows <= cap || u > 60) break; }
  return { cols, rows, A };
}
async function build() {
  const my = ++token, it = app.item; if (!it || app.view !== 'portrait' || (it.kind === 'video' && !app.video)) return; let L = resolved(app.look);
  try {
    if (L.charset === 'typewriter' && document.fonts) await document.fonts.load('400 20px "Special Elite"').catch(() => {});
    let p, b = null; const mode = app.video ? 'none' : L.duo, other = mode === 'morph' || mode === 'two' || mode === 'thennow' ? partner() : null;
    if (app.video) p = { key: 'clip', canvas: app.frameCanvas }; else { p = await pic(it); if (my !== token) return; }
    if (other) { const q = await pic(other); if (my !== token) return; if (mode === 'two') p = sideBySide(p, q); else b = lineUp(p, q, true); }
    if (my !== token || !p.canvas) return; L = resolved(app.look);     // the look may have changed while the photo opened
    const set = glyphSet(mode === 'two' && other ? L : { ...L, duo: 'none' }), aspect = p.canvas.width / p.canvas.height, G = gridFor(aspect, set, L, !!app.video), vis = app.video ? app.liveVis : who(p);
    const o = opts(L, set, { split: p.split, temporal: app.video ? (temporal = {}) : null }), f = readPicture(p.canvas, G.cols, G.rows, o, vis);
    if (!field.n || field.cols !== G.cols || field.rows !== G.rows || field.aspect !== G.A || field.set !== set) field.setGrid(G.cols, G.rows, G.A, set);
    current = p; duo.a = f; duo.b = null; duo.shown = null; duo.mode = mode; field.whole = mode !== 'none' || !!app.video;
    if (b) duo.b = readPicture(b.canvas, G.cols, G.rows, o, who(b));
    if (mode === 'thennow' && duo.b) { duo.mix = splitFrames(f, duo.b, Math.round(G.cols * duo.at), duo.mix); field.setFrame(duo.mix, L, false); } else if (mode === 'morph' && duo.b) { const k = morphAt(); duo.k = k; field.setFrame(k <= 0 ? f : k >= 1 ? duo.b : (duo.mix = blendFrames(f, duo.b, k, duo.mix)), L, false); } else field.setFrame(f, L, !!app.video);
    if (mode === 'slideshow') duo.cache = new Map();
    fitView(); splitBar(); glimpse(null); $('orig').classList.add('is-hidden'); if (!app.working) busy(!app.video && !visionReady() && waiting ? 'Finding the face…' : ''); suggest(it, vis); kick(); if (app.panel === 'save' && !app.working) app.refresh();
  } catch (e) { if (my === token) { busy(''); glimpse(null); toast('That portrait couldn’t be drawn. Try another photo.'); } if (window.console) console.error(e); }
}
/* a soft glimpse of the photo or clip while it is being opened, so the page is never empty */
function glimpse(src) { const w = $('wait'); if (!src) return w.classList.add('is-hidden'); w.src = src; w.classList.remove('is-hidden'); }
let told = new Set();
function suggest(it, v) { if (app.video || app.look.duo !== 'none' || !v || told.has(it.id) || it.edit) return; told.add(it.id); const f = v.faces[0]; if (f && f.w < 0.13) toast('The face is small in this photo.', { label: 'Focus on it', fn: () => app.focusFace() }); }
app.focusBox = (canvas, v) => { const f = v && v.faces[0]; if (!f) return null; const W = canvas.width, H = canvas.height; let w = Math.min(W, f.w * W * 3.2), h = w * 1.25; if (h > H) { h = H; w = Math.min(W, h / 1.25); } const cx = (f.x + f.w / 2) * W, cy = (f.y + f.h / 2) * H; return { x: clamp(cx - w / 2, 0, W - w) / W, y: clamp(cy - h * 0.42, 0, H - h) / H, w: w / W, h: h / H }; };
app.focusFace = async () => { const it = app.item; if (!it || app.video) return; const e = it.edit || {}, full = { x: 0, y: 0, w: 1, h: 1, rot: e.rot || 0, flip: !!e.flip }, c = edited(await raw(it), full, 1500), v = visionReady() ? lookAt(c) : null; if (it !== app.item) return; const box = app.focusBox(c, v); if (!box) return toast('No face was found in this photo.'); app.setEdit({ ...full, ...box }); };

/* ── drawing area ── */
let quality = 1, cam = { z: 1, x: 0, y: 0, on: false }, base = { unit: 1, x: 0, y: 0 };
const ratio = () => { const d = window.devicePixelRatio || 1; return coarse ? Math.min(d, 3) : Math.min(3, Math.max(d, 2)); };
function fitView() {
  const w = stage.clientWidth, h = stage.clientHeight; if (w < 20 || h < 20 || !field.n) return; let r = ratio() * quality; r = Math.min(r, Math.sqrt((coarse ? 4.2e6 : 9e6) / (w * h)));
  app.r = r; renderer.resize(Math.round(w * r), Math.round(h * r)); const reserve = $('vbar').classList.contains('is-hidden') ? 0 : 66, W = w * r, H = (h - reserve) * r, m = 10 * r; let u = Math.min((W - m * 2) / field.W, (H - m * 2) / field.H); if (u > 3 && quality === 1) { const s = Math.floor(u + 0.02); if (s / u > 0.93) u = s; }
  base = { unit: u, x: Math.round((W - field.W * u) / 2), y: Math.round((H - field.H * u) / 2) }; stage.style.background = resolved(app.look).bgHex; panLimit(); splitBar();
}
const view = () => ({ unit: base.unit * cam.z, x: base.x * cam.z + cam.x, y: base.y * cam.z + cam.y });
function panLimit() { const W = renderer.canvas.width, H = renderer.canvas.height; cam.x = clamp(cam.x, W - W * cam.z, 0); cam.y = clamp(cam.y, H - H * cam.z, 0); }
function zoomAt(z, px, py) { const k = clamp(z, 1, 9) / cam.z; cam.x = px - (px - cam.x) * k; cam.y = py - (py - cam.y) * k; cam.z *= k; if (cam.z < 1.02) { cam.z = 1; cam.x = cam.y = 0; } panLimit(); stage.classList.toggle('zoomed', cam.on); field.dirty = true; splitBar(); kick(); }
function setZoom(on) { cam.on = on; $('zoomBtn').setAttribute('aria-pressed', String(on)); field.pointers.clear(); if (on) { zoomAt(3, renderer.canvas.width / 2, renderer.canvas.height * 0.4); say(coarse ? 'Drag to look around, pinch to zoom' : 'Drag to look around, scroll to zoom'); } else zoomAt(1, 0, 0); stage.classList.toggle('zoomed', on); }

function splitBar() {
  const s = $('split'), on = app.view === 'portrait' && duo.mode === 'thennow' && !!duo.b && !app.video && cam.z === 1 && !app.cropping; s.classList.toggle('is-hidden', !on); if (!on) return; const r = app.r || 1;
  s.style.left = (base.x + field.W * duo.at * base.unit) / r + 'px'; s.style.top = base.y / r + 'px'; s.style.height = field.H * base.unit / r + 'px'; s.setAttribute('aria-valuenow', String(Math.round(duo.at * 100)));
}
function slideTo(k) { duo.at = clamp(k, 0.02, 0.98); if (duo.a && duo.b) { duo.mix = splitFrames(duo.a, duo.b, Math.round(field.cols * duo.at), duo.mix); field.setFrame(duo.mix, resolved(app.look), false); } splitBar(); kick(); }
(() => { const s = $('split'); let on = false; s.addEventListener('pointerdown', (e) => { on = true; try { s.setPointerCapture(e.pointerId); } catch (x) {} e.stopPropagation(); }); s.addEventListener('pointermove', (e) => { e.stopPropagation(); if (!on) return; const b = stage.getBoundingClientRect(); slideTo((((e.clientX - b.left) * app.r) - base.x) / (field.W * base.unit)); }); ['pointerup', 'pointercancel'].forEach((k) => s.addEventListener(k, (e) => { on = false; e.stopPropagation(); })); s.addEventListener('keydown', (e) => { const d = { ArrowLeft: -0.04, ArrowDown: -0.04, ArrowRight: 0.04, ArrowUp: 0.04 }[e.key]; if (d) { e.preventDefault(); slideTo(duo.at + d); } }); })();

/* ── morph and slideshow ── */
const HOLD = 2.6, MOVE = 2.4;
function morphAt() { const T = (HOLD + MOVE) * 2, q = duo.t % T; return q < HOLD ? 0 : q < HOLD + MOVE ? (q - HOLD) / MOVE : q < HOLD * 2 + MOVE ? 1 : 1 - (q - HOLD * 2 - MOVE) / MOVE; }
const slides = () => [app.item, ...app.others()];
async function slideFrame(i) {
  const it = slides()[i], key = it.id + '|' + JSON.stringify(it.edit || 0), store = duo.cache, my = token; if (store.has(key)) return store.get(key); const main = await pic(app.item), q = await pic(it); if (my !== token) return null;
  const p = it === app.item ? main : lineUp(main, q, false), L = resolved(app.look), f = readPicture(p.canvas, field.cols, field.rows, opts(L, field.set, {}), who(p)); store.set(key, f); if (store.size > 4) store.delete(store.keys().next().value); return f;
}
let duoAt = 0;
function duoTick(t, dt) {
  if (app.video || !duo.a || (duo.mode !== 'morph' && duo.mode !== 'slideshow')) return; duo.t += dt / 60 * (shoot ? shoot.duo : 1); if (t - duoAt < 38) return; duoAt = t; const L = resolved(app.look);
  if (duo.mode === 'morph') { if (!duo.b) return; const k = morphAt(); if (k === duo.k) return; duo.k = k; duo.mix = k > 0 && k < 1 ? blendFrames(duo.a, duo.b, k, duo.mix) : duo.mix; field.setFrame(k <= 0 ? duo.a : k >= 1 ? duo.b : duo.mix, L, false); return; }
  const n = slides().length; if (n < 2 || !duo.cache) return;
  if (!duo.next && !duo.busy && duo.t > L.every * 0.35) { duo.busy = true; const my = token; slideFrame((duo.i + 1) % n).then((f) => { if (my === token && f) { duo.next = f; } }).catch(() => { duo.i = (duo.i + 1) % n; }).finally(() => { duo.busy = false; }); }
  if (duo.next && duo.t > L.every) { const k = Math.min(1, (duo.t - L.every) / 1.8), from = duo.shown || duo.a; if (k >= 1) { duo.shown = duo.next; duo.next = null; duo.i = (duo.i + 1) % n; duo.t = 0; field.setFrame(duo.shown, L, false); } else field.setFrame(duo.mix = blendFrames(from, duo.next, k, duo.mix), L, false); }
}
app.slideCount = () => slides().length;

/* ── clips and the camera ── */
let vLast = 0, vTime = -1, vCost = 0, tick = 0, seeking = false;
let given = null;   // the clip's picture for this moment, while a film is made
function sizeFrame() { const v = app.video; if (!v) return; app.frameCanvas = given || edited(v, videoEdit(), coarse ? 360 : 520, app.frameCanvas); }
const videoEdit = () => { const e = app.item && app.item.edit; return app.item && app.item.kind === 'camera' ? { x: 0, y: 0, w: 1, h: 1, rot: 0, flip: app.facing === 'user' } : e; };
function videoTick(t, force) {
  const v = app.video; if (!v || !field.frame || v.readyState < 2 || !v.videoWidth || (filming && !force)) return; const live = !!v.srcObject; if (!force && ((v.paused && !live) || t - vLast < Math.max(coarse ? 50 : 33, vCost * 2.2) || (!live && v.currentTime === vTime))) return;
  const t0 = performance.now(); vLast = t; vTime = v.currentTime; const w = app.frameCanvas.width, h = app.frameCanvas.height; sizeFrame(); if (app.frameCanvas.width !== w || app.frameCanvas.height !== h) return queue();
  if (app.look.cutout && visionReady() && tick++ % (coarse ? 5 : 3) === 0) { const n = lookAt(app.frameCanvas, true); if (n) { const o = app.liveVis && app.liveVis.mask; if (n.mask && o && o.data.length === n.mask.data.length) for (let i = 0; i < o.data.length; i++) n.mask.data[i] = o.data[i] * 0.4 + n.mask.data[i] * 0.6; app.liveVis = { mask: n.mask || (o && (app.lost = (app.lost || 0) + 1) < 6 ? o : null), faces: (app.liveVis && app.liveVis.faces) || [], live: true }; if (n.mask) app.lost = 0; } }
  else if (app.look.cutout && !visionReady() && ++tick % 60 === 0) loadVision();
  const L = resolved(app.look); field.setFrame(readPicture(app.frameCanvas, field.cols, field.rows, opts(L, field.set, { temporal }), app.liveVis), L, true); vCost = vCost * 0.8 + (performance.now() - t0) * 0.2;
}
function startVideo(v) {
  app.video = v; app.frameCanvas = null; app.liveVis = null; tick = 0; vCost = 0; vTime = -1; sizeFrame(); const live = !!v.srcObject;
  const look = () => { if (app.video !== v || !visionReady()) return; const f = lookAt(app.frameCanvas); app.liveVis = f ? { ...f, live: true } : null; queue(); }; if (visionReady()) look(); else loadVision().then(look);
  ['play', 'pause', 'volumechange'].forEach((k) => v.addEventListener(k, () => { bar(); kick(); })); ['playing', 'loadeddata', 'timeupdate'].forEach((k) => v.addEventListener(k, () => { if (app.video === v && !field.frame && v.videoWidth) { sizeFrame(); queue(); } })); v.addEventListener('seeked', () => { if (app.video === v && !filming) { videoTick(performance.now(), true); kick(); } }); if (!live) v.play().catch(() => {}); bar();
}
function stopVideo() { const v = app.video; app.video = null; app.frameCanvas = null; app.liveVis = null; if (v) { snd.unwireClip(v); lib.closeClip(v); } bar(); }
function bar() {
  if (filming) return;
  const v = app.video, on = !!v && app.view === 'portrait', live = on && !!v.srcObject, was = $('vbar').classList.contains('is-hidden'); $('vbar').classList.toggle('is-hidden', !on); stage.classList.toggle('has-bar', on); if (was === on && field.n) fitView(); if (!on) return;
  ['vPlay', 'vSeek', 'vSound'].forEach((k) => $(k).classList.toggle('is-hidden', live)); ['cSnap', 'cFlip'].forEach((k) => $(k).classList.toggle('is-hidden', !live)); $('vPlay').innerHTML = icon(v.paused ? 'play' : 'pause'); $('vPlay').setAttribute('aria-label', v.paused ? 'Play' : 'Pause'); $('vSound').innerHTML = icon(v.muted ? 'mute' : 'sound'); $('vSound').setAttribute('aria-label', v.muted ? 'Turn sound on' : 'Turn sound off');
}
$('vPlay').onclick = () => { const v = app.video; if (v) { if (v.paused) v.play().catch(() => {}); else v.pause(); } };
$('vSound').onclick = async () => { const v = app.video; if (!v) return; v.muted = !v.muted; if (!v.muted && app.look.motion === 'music') sound(true); };
$('vSeek').addEventListener('input', () => { const v = app.video; if (v && isFinite(v.duration)) { seeking = true; v.currentTime = $('vSeek').value / 1000 * v.duration; } }); $('vSeek').addEventListener('change', () => { seeking = false; });
['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach((k) => ['vbar', 'tools', 'empty'].forEach((id) => $(id).addEventListener(k, (e) => e.stopPropagation())));

app.facing = 'user'; let camAsk = 0;
async function camera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return toast('This browser can’t use the camera.'); const my = ++camAsk; leave(); busy('Opening the camera…');
  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: app.facing, width: { ideal: 960 }, height: { ideal: 720 } }, audio: false }); if (my !== camAsk) { s.getTracks().forEach((t) => t.stop()); return; }
    const v = document.createElement('video'); v.className = 'hidden-video'; v.muted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.srcObject = s; document.body.appendChild(v); await v.play(); for (let i = 0; i < 60 && !v.videoWidth; i++) await new Promise((r) => setTimeout(r, 50)); if (my !== camAsk) { lib.closeClip(v); return; }
    app.item = { id: 'camera', kind: 'camera' }; app.look = lookFor(null); app.view = 'portrait'; startVideo(v); layoutUI(); field.resetMotion(); sound(false); queue(); hint(true); s.getVideoTracks()[0].addEventListener('ended', () => { if (app.video === v) { toast('The camera was turned off.'); goHome(); } });
  } catch (e) { if (my === camAsk) { goHome(); toast(e && e.name === 'NotAllowedError' ? 'The camera is blocked. Allow it for this site in your browser settings.' : 'The camera couldn’t be opened.'); } } finally { if (my === camAsk) busy(''); }
}
$('camBtn').onclick = camera; $('cFlip').onclick = () => { app.facing = app.facing === 'user' ? 'environment' : 'user'; camera(); };
$('cSnap').onclick = async () => { const v = app.video; if (!v || !v.srcObject) return; const c = edited(v, videoEdit(), 1600), look = { ...app.look }; try { const b = await lib.blobOf(c, 'image/jpeg', 0.92); await add([new File([b], 'camera.jpg', { type: 'image/jpeg' })], look); } catch (e) { toast('That shot couldn’t be kept. Try again.'); } };

/* ── sound and tilt ── */
async function sound(asked) {
  const L = app.look, live = app.view === 'portrait' && L; const mic = live && (L.motion === 'voice' || (L.motion === 'music' && L.source === 'mic')); if (!mic) snd.stopMic();
  try {
    if (mic) { if (!asked && !snd.micOn()) { toast('This portrait listens to you.', { label: 'Turn on microphone', fn: () => sound(true) }); return; } await snd.startMic(); }
    if (live && L.motion === 'music' && L.source === 'clip' && app.video && !app.video.srcObject) { if (asked) { const v = app.video; await snd.wireClip(v); v.muted = false; v.play().catch(() => { v.muted = true; v.play().catch(() => {}); }); } }
  } catch (e) { toast(e && e.name === 'NotAllowedError' ? 'The microphone is blocked. Allow it for this site in your browser settings.' : 'Sound isn’t available here.'); } app.refresh();
}
let tilting = false, rest = null;
async function tilt() {
  if (tilting || typeof DeviceOrientationEvent === 'undefined' || !coarse) return; try { if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') return; } catch (e) { return; } tilting = true;
  window.addEventListener('deviceorientation', (e) => { if (e.gamma == null || app.look && app.look.motion !== 'depth') return; const a = (screen.orientation && screen.orientation.angle) || 0; let x = e.gamma, y = e.beta; if (a === 90) { x = e.beta; y = -e.gamma; } else if (a === 270) { x = -e.beta; y = e.gamma; } if (!rest) rest = { x, y }; rest.x += (x - rest.x) * 0.004; rest.y += (y - rest.y) * 0.004; field.tilt = { x: clamp((x - rest.x) / 32, -0.8, 0.8), y: clamp((y - rest.y) / 40, -0.5, 0.5) }; });
}

/* ── a take: what a video or GIF records. Nobody touches the portrait while it is being saved,
      so the touch effect is played by a guided hand, and every movement starts at its beginning ── */
let shoot = null;
app.startTake = (secs) => {
  app.endTake(); const L = resolved(app.look), n = duo.mode === 'slideshow' ? slides().length : 0, round = duo.mode === 'morph' && duo.b ? (HOLD + MOVE) * 2 : n > 1 ? n * (L.every + 1.8) : 0;
  shoot = { rate: field.startTake(L, secs), duo: clamp(round / secs, 1, 3), secs, from: 0, at: duo.at }; duo.t = 0; if (duo.mode === 'morph') duo.k = -1; if (n) { duo.i = 0; duo.shown = duo.next = null; if (duo.a) field.setFrame(duo.a, L, false); } kick();
};
app.endTake = () => { if (!shoot) return; const at = shoot.at; shoot = null; field.endTake(); if (duo.mode === 'thennow' && duo.b) slideTo(at); kick(); };
const quietNow = (L) => { const s = snd.songState(), v = app.video; return !snd.micOn() && !(L.motion === 'music' && ((s && s.playing) || (L.source === 'clip' && v && !v.paused))); };
/* every picture the saved web page needs */
app.pageFrames = async () => {
  if (app.video || !duo.a || duo.mode === 'none' || duo.mode === 'two') return { mode: duo.mode === 'two' && !app.video ? 'two' : 'none', frames: [field.frame] };
  if (duo.mode === 'slideshow') { const my = token, n = Math.min(12, slides().length), frames = [duo.a]; for (let i = 1; i < n; i++) { const f = await slideFrame(i).catch(() => null); if (my !== token) throw new Error('changed'); if (f) frames.push(f); } return { mode: 'slideshow', frames }; }
  return duo.b ? { mode: duo.mode, frames: [duo.a, duo.b], at: duo.at } : { mode: 'none', frames: [duo.a] };
};

/* ── making a film: time is counted in pictures, not in seconds on the clock, so nothing is lost when the device is slow ── */
let filming = null;
const pause = (() => { const ch = new MessageChannel(), q = []; ch.port1.onmessage = () => { const f = q.shift(); if (f) f(); }; return () => new Promise((r) => { q.push(r); ch.port2.postMessage(0); }); })();
/* a recording by touch is remembered as it happens: where everything was at the start, every touch, and what was heard and shown.
   On a slow device the same moment can then be played again without hurry, with every picture in it. */
const SKIP = ['set', 'pos', 'col', 'gly', 'shade'], HANDS = ['touchAt', 'touchEnd', 'release', 'tap', 'burst'];
const copyOf = (v, deep) => (ArrayBuffer.isView(v) ? v.slice() : v instanceof Map ? new Map(Array.from(v, ([k, p]) => [k, { ...p }])) : Array.isArray(v) ? v.map((p) => (p && typeof p === 'object' ? { ...p } : p)) : deep && v && Object.getPrototypeOf(v) === Object.prototype ? Object.fromEntries(Object.entries(v).map(([k, p]) => [k, copyOf(p)])) : v);
app.remember = () => {
  const log = [], marks = [], state = {}, hand = Object.getPrototypeOf(field), v = app.video; let inside = 0; for (const k of Object.keys(field)) if (!SKIP.includes(k)) state[k] = k === 'frame' ? field[k] : copyOf(field[k], true);
  const m = { from: 0, log, marks, state, duo: { ...duo }, can: !(v && v.srcObject), mark(t) { if (!m.from) m.from = t; marks.push({ t, at: duo.at, tilt: field.tilt, sound: copyOf(field.sound, true), clip: v ? v.currentTime : 0, on: !!v && !v.paused }); }, end() { HANDS.forEach((k) => { delete field[k]; }); } };
  HANDS.forEach((k) => { field[k] = function (...a) { if (!inside) log.push([performance.now(), k, a]); inside++; try { return hand[k].apply(field, a); } finally { inside--; } }; }); return m;
};
app.play = async (secs, fps, each, ear, again) => {
  const my = visit, v = app.video && !app.video.srcObject ? app.video : null, n = Math.max(1, Math.round(secs * fps)), step = 1000 / fps, sub = Math.max(1, Math.ceil(60 / fps / 2 - 0.01)), t0 = again ? again.from : performance.now(), was = v && { at: v.currentTime, on: !v.paused }; let rested = 0;
  filming = { ear: ear || null, from: t0, again: !!again }; cancelAnimationFrame(raf); raf = 0; let roll = null; if (v) { v.pause(); temporal = {}; roll = lib.reel(v, (c) => edited(v, videoEdit(), coarse ? 360 : 520, c), 1 / fps); }
  try {
    let hand = null, seen = 0, done = 0; if (!again) app.startTake(secs); else {
      hand = Object.getPrototypeOf(field); HANDS.forEach((k) => { field[k] = () => {}; });   // fingers on the screen now don't belong to the recording
      for (const k of Object.keys(again.state)) { const a = again.state[k]; field[k] = k === 'frame' ? a : copyOf(a, true); } Object.assign(duo, again.duo, { busy: false }); if (duo.mode === 'morph') duo.k = -1; filming.ear = (s) => { Object.assign(s, copyOf(again.marks[seen].sound, true)); };
    } duoAt = 0;
    for (let i = 0; i < n; i++) {
      if (my !== visit) throw Object.assign(new Error('Stopped, because the portrait was closed.'), { friendly: true }); const t = t0 + i * step, L = lookNow(t);
      if (again) {
        while (seen + 1 < again.marks.length && again.marks[seen + 1].t <= t + 1) seen++; const m = again.marks[seen]; field.tilt = m.tilt; if (duo.mode === 'thennow' && duo.b && duo.at !== m.at) slideTo(m.at);
        while (done < again.log.length && again.log[done][0] <= t + 2) { const [, k, a] = again.log[done++]; hand[k].apply(field, a); }
      }
      if (v) { const m = again && again.marks[seen]; given = await roll.at(Math.min(Math.max(0, v.duration - 0.01), m ? (m.clip + (m.on ? Math.max(0, t - m.t) / 1000 * v.playbackRate : 0)) % v.duration : (i + 0.5) / fps)); if (my !== visit) continue; videoTick(t, true); }
      for (let k = sub - 1; k >= 0; k--) { while (duo.busy && my === visit) await pause(); move(t - k * step / sub, 60 / fps / sub, L); }
      await each(L, i, n); if (performance.now() - rested > 60) { if (my === visit && (renderer.gl || !(i % 15))) renderer.render(field.scene(L), view()); await pause(); rested = performance.now(); }
    }
  } finally { given = null; if (roll) { roll.end(); app.frameCanvas = null; if (my === visit) sizeFrame(); } filming = null; if (again) { HANDS.forEach((k) => { delete field[k]; }); field.pointers.clear(); } if (my === visit) { duoAt = 0; vLast = 0; vTime = -1; app.endTake(); if (v) { v.currentTime = was.at; if (was.on) v.play().catch(() => {}); } kick(); } }
};
/* the sound of a film: the clip's own, or the song that is playing */
app.soundBuffer = async (secs) => { const clip = app.video && !app.video.srcObject && app.item && app.item.blob, o = clip ? { blob: app.item.blob, from: 0 } : snd.songNow(); return o ? snd.cut({ ...o, secs }) : null; };

/* ── frame loop ── */
function lookNow(t) {
  const L = resolved(app.look); if ((app.panel && app.panel !== 'touch') || app.capturing) L.auto = false;   // hold still while a look is being chosen
  if (shoot) { L.speed *= shoot.rate; if (duo.mode === 'thennow' && duo.b) { if (!shoot.from) shoot.from = t; slideTo(shoot.at + Math.min(shoot.at, 1 - shoot.at) * 0.85 * Math.sin((t - shoot.from) / 1000 / shoot.secs * 6.28318)); } } return L;
}
/* one step of everything that moves */
function move(t, dt, L) {
  duoTick(t, dt);
  if (L.motion === 'music' || L.motion === 'voice') {
    const heard = filming && filming.ear, own = !heard && (filming ? true : !!shoot && quietNow(L)), since = shoot ? (t - (shoot.beat = shoot.beat || t)) / 1000 : 0; if (heard) filming.ear(field.sound, (t - filming.from) / 1000); else if (!shoot) snd.listen(field.sound);
    else if (!own) { const ear = shoot.ear = shoot.ear || { ...field.sound, level: 0, bands: field.sound.bands.slice() }; snd.listen(ear); if (ear.level > 0.12) shoot.heard = true; if (shoot.heard || since <= 0.8) Object.assign(field.sound, ear); }   // a separate ear, or it would hear its own made-up breath
    if (own || (shoot && !heard && !shoot.heard && since > 0.8 && snd.micOn())) beat(field.sound, own ? since : since - 0.8, L.motion);   // a silent room still gets its effect in the clip
  } field.step(t, dt, L);
}
let raf = 0, last = 0, slow = 0; const hooks = app.hooks = new Set();
function frame(t) {
  raf = 0; if (filming || document.hidden || app.view !== 'portrait' || !field.frame) return; const gap = t - last; if (app.pace && gap < app.pace) { raf = requestAnimationFrame(frame); return; } const dt = clamp(gap / 16.667, 0.2, 2.5); last = t; const L = lookNow(t);
  if (gap < 200) { slow = slow * 0.96 + gap * 0.04; if (slow > 44 && quality > 0.5 && (!hooks.size || app.capturing)) { quality = quality === 1 ? 0.75 : 0.5; slow = 16; fitView(); } }
  if (shoot && gap > 41.7) { const lost = (Math.min(gap, 600) / 16.667 - dt) / 60; field.clock += lost * L.speed; duo.t += lost * shoot.duo; }   // a slow device drops frames, but the clip still ends where it should
  videoTick(t, false); const v = app.video; if (v && !v.srcObject && !seeking && v.duration) $('vSeek').value = String(Math.round(v.currentTime / v.duration * 1000));
  move(t, dt, L); renderer.render(field.scene(L), view()); hooks.forEach((h) => h(t, L));
  if (hooks.size || field.busy(L) || (v && (!v.paused || v.srcObject)) || (duo.mode === 'morph' && duo.b) || (duo.mode === 'slideshow' && app.slideCount() > 1)) { if (!raf) raf = requestAnimationFrame(frame); }
}
const kick = app.kick = () => { if (filming || raf || document.hidden || !field.n) return; last = performance.now(); slow = 16; field.dirty = true; raf = requestAnimationFrame(frame); };
renderer.onrestore = () => { field.dirty = true; kick(); };
document.addEventListener('visibilitychange', () => { const v = app.video; if (document.hidden) { persistNow(); if (app.onhide) app.onhide(); if (v && !v.srcObject && !v.paused) { v._resume = true; v.pause(); } } else { if (v && v._resume) { v._resume = false; v.play().catch(() => {}); } kick(); } });
window.addEventListener('pagehide', persistNow);

/* ── fingers and cursor ── */
const fingers = new Map(); let pinch = null;
const place = (e) => { const b = stage.getBoundingClientRect(); return { px: (e.clientX - b.left) * app.r, py: (e.clientY - b.top) * app.r }; };
const cell = (p) => { const v = view(); return { x: (p.px - v.x) / v.unit, y: (p.py - v.y) / v.unit }; };
stage.addEventListener('pointerdown', (e) => {
  if (app.view !== 'portrait' || !field.frame || app.cropping || e.button > 0) return; const p = place(e); fingers.set(e.pointerId, p); try { stage.setPointerCapture(e.pointerId); } catch (x) {} hideHint();
  if (cam.on) { pinch = null; return; } const c = cell(p); field.touchAt(e.pointerId, c.x, c.y, true); field.tap(c.x, c.y, app.look); kick();
});
stage.addEventListener('pointermove', (e) => {
  if (app.view !== 'portrait' || !field.frame || app.cropping) return; const p = place(e);
  if (cam.on) {
    const o = fingers.get(e.pointerId); if (!o) return;
    if (fingers.size === 1) { cam.x += p.px - o.px; cam.y += p.py - o.py; panLimit(); field.dirty = true; } fingers.set(e.pointerId, p);
    if (fingers.size === 2) { const [a, b] = Array.from(fingers.values()), d = Math.hypot(a.px - b.px, a.py - b.py), mx = (a.px + b.px) / 2, my = (a.py + b.py) / 2; if (pinch) { cam.x += mx - pinch.mx; cam.y += my - pinch.my; zoomAt(Math.max(1.03, cam.z * d / Math.max(1, pinch.d)), mx, my); } pinch = { d, mx, my }; } kick(); return;
  }
  if (e.pointerType !== 'mouse' && !fingers.has(e.pointerId)) return; const c = cell(p); field.touchAt(e.pointerId, c.x, c.y); hideHint(); kick();
});
const lift = (e) => { fingers.delete(e.pointerId); pinch = null; if (e.type !== 'pointerup' || e.pointerType !== 'mouse') field.touchEnd(e.pointerId); else field.release(e.pointerId); if (app.onlift) app.onlift(); };
app.touching = () => fingers.size > 0; app.letGo = () => { fingers.clear(); field.pointers.clear(); field.dirty = true; kick(); }; app.unzoom = () => { if (cam.on) setZoom(false); };
['pointerup', 'pointercancel', 'pointerleave'].forEach((k) => stage.addEventListener(k, lift)); stage.addEventListener('contextmenu', (e) => e.preventDefault());
stage.addEventListener('wheel', (e) => { if (app.view !== 'portrait' || app.cropping || e.target.closest('.empty')) return; e.preventDefault(); if (app.capturing) return; if (!cam.on) { if (e.deltaY > 0) return; cam.on = true; $('zoomBtn').setAttribute('aria-pressed', 'true'); field.pointers.clear(); } const p = place(e), z = cam.z * Math.exp(-clamp(e.deltaY, -80, 80) * 0.004); zoomAt(z, p.px, p.py); if (cam.z === 1 && e.deltaY > 0) setZoom(false); }, { passive: false });

let hintT = 0; const hideHint = app.hideHint = () => $('hint').classList.add('gone'); function say(t) { const h = $('hint'); h.textContent = t; h.classList.remove('is-hidden', 'gone'); clearTimeout(hintT); hintT = setTimeout(hideHint, 5000); }
function hint(first) { const m = app.look.touch, f = coarse ? 'Drag a finger' : 'Move your cursor'; if (m === 'off') return hideHint(); const t = { dust: f + ' to blow the portrait away', pull: coarse ? 'Hold a finger to gather, let go to burst' : 'Hold the mouse to gather, let go to burst', torch: f + ' to light the portrait', paint: f + ' to paint the colour back', secret: f + ' to find the hidden message', magnify: f + ' to look closely' }[m]; if (t || first) say(t || f + ' across the portrait'); }

/* ── moving around the page ── */
function leave() { app.endCapture(true); persistNow(); token++; visit++; glimpse(null); hooks.clear(); if (app.onhide) app.onhide(); stopVideo(); snd.stopMic(); field.pointers.clear(); field.resetMotion(); fingers.clear(); cam = { z: 1, x: 0, y: 0, on: false }; $('zoomBtn').setAttribute('aria-pressed', 'false'); duoReset(); duo.mode = 'none'; app.endCrop(); busy(''); }
function goHome() { camAsk++; leave(); app.view = 'home'; app.item = null; app.openPanel(null); layoutUI(); } $('homeBtn').onclick = goHome;
const cantShow = (e) => (e && e.format ? 'This browser can’t show that clip’s format. Try an MP4, or open this page in another browser.' : 'That clip couldn’t be opened. Try once more, or try an MP4.');
app.open = async (id, opened) => {
  const it = app.items.find((i) => i.id === id); if (!it) return; camAsk++; leave(); const my = visit; app.item = it; app.look = lookFor(it); try { localStorage.setItem('lp-current', id); } catch (e) {} app.view = 'portrait'; quality = 1; slow = 16; field.frame = null; field.n = 0; layoutUI(); renderer.resize(8, 8); busy(it.kind === 'video' ? 'Opening your clip…' : 'Drawing…'); glimpse(it.thumb);
  try { if (it.kind === 'video') { const v = opened && opened.id === id ? opened.v : await lib.openClip(it.blob); if (my !== visit) return lib.closeClip(v); if (opened) { v.currentTime = 0; } startVideo(v); } } catch (e) { if (my === visit) { goHome(); toast(cantShow(e)); } return; }
  sound(false); queue(); hint(true); app.refresh(); app.refreshPreviews();
};
const files = $('file'), choose = app.choose = () => { files.value = ''; files.click(); }; $('addBtn').onclick = choose; $('pickBtn').onclick = choose; files.onchange = () => { if (files.files.length) add(Array.from(files.files)); };
async function add(list, look) {
  const good = list.filter((f) => lib.isVideo(f) || lib.isImage(f)); if (!good.length) return toast('That isn’t a photo or clip. Try a JPG, PNG or MP4.'); let lastId = null, lastClip = null, odd = null, bad = 0, big = 0, full = false; busy('Adding…'); await new Promise((r) => setTimeout(r, 30));
  for (const f of good) {
    if (app.items.length >= MAX_ITEMS) { full = true; break; } let v = null;
    try {
      let it; if (lib.isVideo(f)) { if (f.size > MAX_BYTES) { big++; continue; } v = await lib.openClip(f); if (isFinite(v.duration) && v.duration > MAX_SECONDS + 0.5) { big++; continue; } v.pause(); await new Promise((r) => { v.addEventListener('seeked', r, { once: true }); setTimeout(r, 2500); v.currentTime = Math.min(0.4, (v.duration || 1) / 2); }); it = { id: uid(), name: f.name || 'clip', thumb: lib.thumbOf(lib.toCanvas(v, 600)), blob: f, created: Date.now(), kind: 'video', duration: v.duration }; if (lastClip) lib.closeClip(lastClip.v); lastClip = { id: it.id, v }; v = null; }
      else { const d = await lib.decode(f), c = lib.toCanvas(d, 1800); if (d.close) d.close(); it = { id: uid(), name: f.name || 'photo', thumb: lib.thumbOf(c), blob: await lib.blobOf(c, 'image/jpeg', 0.92), created: Date.now(), kind: 'image' }; }
      if (look) it.look = look; app.items.push(it); lastId = it.id; lib.DB.put(it).catch(keepWarn);
    } catch (e) { bad++; if (lib.isVideo(f)) odd = e; } finally { if (v) lib.closeClip(v); }
  }
  busy(''); if (lastClip && lastClip.id !== lastId) { lib.closeClip(lastClip.v); lastClip = null; } if (lastId) await app.open(lastId, lastClip); else lists(); if (full) toast('You can keep up to ' + MAX_ITEMS + ' portraits. Remove one to add more.'); else if (big) toast('Clips can be up to ' + MAX_SECONDS + ' seconds and 60 MB.'); else if (bad) toast(odd && bad === 1 ? cantShow(odd) : bad === good.length ? 'That file couldn’t be opened. Try a JPG, PNG or MP4.' : bad + ' files couldn’t be opened.');
}
app.add = add;
app.remove = (id) => {
  const i = app.items.findIndex((x) => x.id === id); if (i < 0) return; if (dirtyItem && dirtyItem.id === id) persistNow(); const [gone] = app.items.splice(i, 1), was = app.item === gone; lib.DB.del(id).catch(() => {}); if (was) { const n = app.items[Math.min(i, app.items.length - 1)]; if (n) app.open(n.id); else goHome(); } else if (app.look && app.look.partner === id) queue(); lists();
  toast('Portrait removed', { label: 'Undo', fn: () => { app.items.splice(Math.min(i, app.items.length), 0, gone); lib.DB.put(gone).catch(keepWarn); lists(); if (was) app.open(id); } });
};
function thumb(it, cls, i) { const b = document.createElement('button'); b.type = 'button'; b.className = cls; b.dataset.id = it.id; b.setAttribute('aria-label', 'Open portrait ' + (i + 1)); if (cls === 'thumb') b.setAttribute('aria-current', String(it === app.item)); const m = document.createElement('img'); m.src = it.thumb; m.alt = ''; m.draggable = false; b.appendChild(m); if (it.kind === 'video') { const s = document.createElement('span'); s.className = 'vid-badge'; s.textContent = 'Clip'; b.appendChild(s); } return b; }
app.thumb = thumb; let editing = false;
function lists() {
  const s = $('strip'), g = $('libGrid'); s.textContent = ''; g.textContent = ''; const plus = document.createElement('button'); plus.type = 'button'; plus.className = 'thumb add'; plus.innerHTML = icon('plus'); plus.setAttribute('aria-label', 'Add another photo'); plus.onclick = choose; s.appendChild(plus);
  app.items.forEach((it, i) => { const a = thumb(it, 'thumb', i); a.onclick = () => { if (it !== app.item) app.open(it.id); }; s.appendChild(a); const c = document.createElement('div'); c.className = 'lib-cell'; const b = thumb(it, 'lib-item', i); b.onclick = () => app.open(it.id); c.appendChild(b); if (editing) { const x = document.createElement('button'); x.type = 'button'; x.className = 'x'; x.textContent = 'Remove'; x.setAttribute('aria-label', 'Remove portrait ' + (i + 1)); x.onclick = () => app.remove(it.id); c.appendChild(x); } g.appendChild(c); });
  $('library').classList.toggle('is-hidden', !app.items.length); if (!app.items.length) editing = false; $('editList').textContent = editing ? 'Done' : 'Edit list'; $('editList').setAttribute('aria-pressed', String(editing)); const cur = s.querySelector('[aria-current="true"]'); if (cur) s.scrollLeft = cur.offsetLeft - s.clientWidth / 2 + 26;
}
$('editList').onclick = () => { editing = !editing; lists(); };
function tools() { const on = app.view === 'portrait' && app.item, b = on ? book() : null; $('undoBtn').disabled = !b || !b.back.length; $('redoBtn').disabled = !b || !b.next.length; }
function layoutUI() { const p = app.view === 'portrait'; $('empty').classList.toggle('is-hidden', p); renderer.canvas.classList.toggle('is-hidden', !p); ['tools', 'dock', 'saveBtn', 'homeBtn'].forEach((i) => $(i).classList.toggle('is-hidden', !p)); ['backBtn', 'addBtn'].forEach((i) => $(i).classList.toggle('is-hidden', p)); $('hint').classList.add('is-hidden'); stage.style.background = ''; if (!p) { stage.classList.remove('zoomed'); } lists(); bar(); tools(); splitBar(); }

/* top-right tools */
[['undoBtn', 'undo'], ['redoBtn', 'redo'], ['compareBtn', 'compare'], ['zoomBtn', 'zoom']].forEach(([b, i]) => { $(b).innerHTML = icon(i); }); $('undoBtn').onclick = app.undo; $('redoBtn').onclick = app.redo; $('zoomBtn').onclick = () => setZoom(!cam.on);
const compare = (on) => { const o = $('orig'); if (!on || !current || !field.n) return o.classList.add('is-hidden'); const src = app.video ? app.frameCanvas : current.canvas, v = view(), r = app.r; o.width = src.width; o.height = src.height; o.getContext('2d').drawImage(src, 0, 0); o.style.cssText = `left:${v.x / r}px;top:${v.y / r}px;width:${field.W * v.unit / r}px;height:${field.H * v.unit / r}px`; o.classList.remove('is-hidden'); };
{ const c = $('compareBtn'); c.addEventListener('pointerdown', (e) => { try { c.setPointerCapture(e.pointerId); } catch (x) {} compare(true); }); ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach((k) => c.addEventListener(k, () => compare(false))); c.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); compare(true); } }); c.addEventListener('keyup', () => compare(false)); }
document.addEventListener('keydown', (e) => { if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range') return; if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && app.view === 'portrait' && !app.capturing) { e.preventDefault(); if (e.shiftKey) app.redo(); else app.undo(); } else if (e.key === 'Escape' && !$('ours').open && !$('shot').open && !app.capturing) { if (cam.on) setZoom(false); else app.openPanel(null); } });

/* drop and paste */
let depth = 0; const has = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files'); window.addEventListener('dragenter', (e) => { if (has(e)) { e.preventDefault(); depth++; stage.classList.add('drag'); } }); window.addEventListener('dragover', (e) => { if (has(e)) e.preventDefault(); }); window.addEventListener('dragleave', (e) => { if (has(e) && --depth <= 0) { depth = 0; stage.classList.remove('drag'); } }); window.addEventListener('drop', (e) => { if (!has(e)) return; e.preventDefault(); depth = 0; stage.classList.remove('drag'); add(Array.from(e.dataTransfer.files)); }); window.addEventListener('paste', (e) => { const f = Array.from((e.clipboardData && e.clipboardData.files) || []).filter((x) => x.type.startsWith('image/')); if (f.length) { e.preventDefault(); add(f); } });

/* small previews on the look and style cards */
app.preview = async (canvas, patch) => {
  const it = app.item; if (!it) return; const p = app.video ? { key: 'clip', canvas: app.frameCanvas } : await pic(it); if (it !== app.item || !p.canvas) return; const L = resolved(clean({ ...app.look, ...patch, duo: 'none', words: app.look.words })); if (L.charset === 'typewriter') await document.fonts.load('400 20px "Special Elite"').catch(() => {});
  const w = 168, h = 210, c = mk(w, h), v = app.video ? app.liveVis : seen.get(p.key), f = v && v.faces[0]; let s = Math.max(w / p.canvas.width, h / p.canvas.height), cx = p.canvas.width / 2, cy = p.canvas.height * 0.4; if (f) { s = clamp(w * 0.5 / (f.w * p.canvas.width), s, s * 6); cx = (f.x + f.w / 2) * p.canvas.width; cy = (f.y + f.h / 2) * p.canvas.height; }
  const dx = clamp(w / 2 - cx * s, w - p.canvas.width * s, 0), dy = clamp(h * 0.42 - cy * s, h - p.canvas.height * s, 0); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(p.canvas, dx, dy, p.canvas.width * s, p.canvas.height * s);
  let mask = null; if (v && v.mask) { const m = v.mask; mask = { w, h, data: new Float32Array(w * h) }; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = clamp(((i - dx) / s / p.canvas.width * m.w) | 0, 0, m.w - 1), b = clamp(((j - dy) / s / p.canvas.height * m.h) | 0, 0, m.h - 1); mask.data[j * w + i] = m.data[b * m.w + a]; } }
  const set = glyphSet(L), cols = set.mode === 'dots' ? 42 : set.sketch ? 40 : 34, rows = Math.round(cols * 1.25 / set.aspect), F = new Field(); F.setGrid(cols, rows, set.aspect, set); F.setFrame(readPicture(c, cols, rows, opts(L, set, {}), { mask, faces: f ? [{ x: (dx + f.x * p.canvas.width * s) / w, y: (dy + f.y * p.canvas.height * s) / h, w: f.w * p.canvas.width * s / w, h: f.h * p.canvas.height * s / h, points: [] }] : [] }), L, false);
  canvas.width = w; canvas.height = h; new FlatRenderer(canvas).render(out.stillScene(F, L), { unit: w / cols, x: 0, y: 0 });
};
/* the portrait as plain letters, for pasting into a chat */
app.asLetters = (onLight, cols) => {
  const p = app.video ? { canvas: app.frameCanvas } : current, L0 = resolved(app.look), two = p.split && L0.duo === 'two', plan = out.textPlan({ ...L0, duo: two ? 'two' : 'none' }), L = { ...L0, duo: two && !plan.swap ? 'two' : 'none', charset: plan.swap ? 'letters' : L0.charset, paper: false, invert: onLight !== L0.invert }, set = glyphSet(L), wide = plan.wide ? Math.round(cols * 0.42) : cols;
  const rows = Math.round(wide / (p.canvas.width / p.canvas.height) / plan.ratio), f = readPicture(p.canvas, wide, rows, opts(L, set, { split: p.split }), app.video ? app.liveVis : p.key ? who(p) : null); return out.asText(set, f, plan, onLight) + (L.touch === 'secret' ? '\n\n' + L.secret.trim() : '');
};

let sizeT = 0; new ResizeObserver(() => { if (app.view !== 'portrait') return; fitView(); field.dirty = true; kick(); if (app.onsize) app.onsize(); clearTimeout(sizeT); sizeT = setTimeout(() => { if (app.panel === 'save' || app.capturing) return; if (!app.working) queue(); else app.redraw = true; }, 260); }).observe(stage);

buildPanels(app, { $, stage, LOOKS, DAYS });
(async () => {
  app.look = { ...shared }; layoutUI(); loadVision(); try { const all = await lib.DB.getAll(); app.items = (all || []).filter((i) => i && i.blob && i.thumb).sort((a, b) => a.created - b.created).concat(app.items); } catch (e) { keepWarn(); } lists();
  if (app.view === 'home' && app.items.length && !app.item) { let old = null; try { old = localStorage.getItem('lp-current'); } catch (e) {} const it = app.items.find((i) => i.id === old) || app.items[app.items.length - 1]; app.open(it.id); }
})();
window.livingPortrait = app;
