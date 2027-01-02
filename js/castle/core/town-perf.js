/* ════════════════════════════════════════════════════════════════════════
   TOWN PERF — keeps phones cool.

   • Battery saver (on by default on phones): the world is drawn 30 times a
     second instead of 60, at a slightly lower resolution, sun shadows are
     refreshed every other frame, and the crowds are thinner.
   • Auto quality (on by default on computers): never more than 60 pictures a
     second, however fast the screen is, and fewer while nobody touches anything.
     If frames get slow it steps down on its own (sharpness, then shadows, then
     distant detail) and steps back up when things are calm again.
   • Flying high in a plane, the helicopter or a suit, nobody on the ground can
     be seen: shadows are refreshed rarely and the streets stop being simulated.
   • Behind the phone, the chat or a big menu the 3D world idles at 12 frames.
   • Districts far from you are not drawn at all (other plug-ins register them).

   Loaded before every other script so it can pace requestAnimationFrame.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
'use strict';
const TP = window.TownPerf = {};
let C = null;
const MOBILE = /Android|iPhone|iPad|iPod|Mobile|Silk/i.test(navigator.userAgent) || ((window.matchMedia && matchMedia('(pointer:coarse)').matches) && Math.min(screen.width, screen.height) < 900);
const KEY = 'olu-perf-mode';
/* which graphics chip is this? 3 strong · 2 good · 1 modest. Decides how sharp the picture starts; real frame times decide the rest */
const GPU = (() => {
  let n = ''; try { n = MOBILE && localStorage.getItem('olu-gpu') || ''; } catch (e) {}   // asked once; a second graphics context is costly on a phone
  if (!n) try { const c = document.createElement('canvas'), g = c.getContext('webgl', { powerPreference: 'high-performance' }), e = g && g.getExtension('WEBGL_debug_renderer_info'); n = g ? String(g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER)) : ''; const l = g && g.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); if (n && MOBILE) localStorage.setItem('olu-gpu', n); } catch (e) {}
  const strong = /RTX|GTX|Radeon (RX|Pro)|Arc\b|Apple (M\d|GPU)|Immortalis|Adreno.*?(7[3-9]\d|8\d\d)|Mali-G(7[1-9]\d|9\d\d)|Xclipse/i.test(n), weak = /SwiftShader|llvmpipe|Basic Render|HD Graphics|UHD|Adreno.*?[3-5]\d\d|Mali-(T|G3|G5[0-2])|PowerVR/i.test(n);
  return { name: n, tier: strong ? 3 : weak ? 1 : 2, integrated: !MOBILE && /Intel/i.test(n) && !/Arc/i.test(n) };
})();
TP.gpu = GPU;
let mode = (() => { try { return localStorage.getItem(KEY) || (MOBILE ? 'saver' : 'auto'); } catch (e) { return MOBILE ? 'saver' : 'auto'; } })();
if (['saver', 'auto', 'full'].indexOf(mode) < 0) mode = MOBILE ? 'saver' : 'auto';
/* Graphics: Off keeps the whole town but draws it the light way: no sun shadows, softer resolution, thinner crowds, shorter reach */
const LITE = (() => { try { return (new URLSearchParams(location.search).get('gfx') || localStorage.getItem('world-gfx')) === 'off'; } catch (e) { return false; } })();
TP.lim = window.TownFlow && TownFlow.phone ? 0.0085 : 0;   // phones leave out things a few pixels wide a little sooner
TP.lite = LITE; TP.mobile = MOBILE; TP.mode = () => mode;
TP.level = 0;            // auto quality: 0 full … 3 lightest
TP.high = false;         // you are high above the town (plane, helicopter, suit, balloon)
TP.lowCrowds = () => LITE || mode === 'saver' || TP.level >= 2 || TP.high;

/* ── pacing: one shared requestAnimationFrame, capped when saving power ── */
const raf = window.requestAnimationFrame.bind(window), caf = window.cancelAnimationFrame.bind(window);
let queue = [], nextId = 1, pending = 0, lastRun = 0, capNow = 0;
const capFps = () => {
  if (C && C.overlayOpen && !(window.TownMap && TownMap.isOpen && TownMap.isOpen())) return 12;
  if (mode === 'saver') return window.TownFlow && TownFlow.rest() || 30;
  if (mode === 'auto') {   // a 144 Hz screen would otherwise have the town drawn 144 times a second, which is what heats a laptop
    const r = window.TownFlow && TownFlow.rest && TownFlow.rest(); if (r) return r;
    if (!MOBILE && document.hasFocus && !document.hasFocus()) return 24;   // you are busy in another window
    if (TP.steady) return 30;
    return TP.level >= 3 ? 40 : 60;
  }
  return 0;
};
function tick(t) {   // at 30 a fast screen shows 36 even frames, a 60 Hz one 30
  pending = 0; const cap = capFps();
  if (cap && t - lastRun < 1000 / cap - (cap === 30 && mode === 'auto' ? 6 : 2)) { pending = raf(tick); return; }
  lastRun = t; capNow = cap; const run = queue; queue = [];
  for (let i = 0; i < run.length; i++) { try { run[i].cb(t); } catch (e) { console.error(e); } }
}
window.requestAnimationFrame = function (cb) { const id = nextId++; queue.push({ id, cb }); if (!pending) pending = raf(tick); return id; };
window.cancelAnimationFrame = function (id) { const i = queue.findIndex((q) => q.id === id); if (i >= 0) queue.splice(i, 1); if (!queue.length && pending) { caf(pending); pending = 0; } };

/* ── only work out where something is when it has actually moved ──
   three.js rebuilds every object's matrix on every frame. The town has thousands that never move,
   so remember the last position, turn, size and parent, and do nothing while they stay the same. */
function lazyMatrices(T) {
  const O = T.Object3D.prototype; if (O._lazy) return; O._lazy = true; const NEVER = {};
  O.updateMatrix = function () {
    const p = this.position, q = this.quaternion, s = this.scale, c = this._mc;
    if (c !== undefined && c.x === p.x && c.y === p.y && c.z === p.z && c.a === q._x && c.b === q._y && c.c === q._z && c.d === q._w && c.i === s.x && c.j === s.y && c.k === s.z && c.p === this.parent) return;
    const m = c || (this._mc = { x: 0.1, y: 0.1, z: 0.1, a: 0.1, b: 0.1, c: 0.1, d: 0.1, i: 0.1, j: 0.1, k: 0.1, p: NEVER });
    m.x = p.x; m.y = p.y; m.z = p.z; m.a = q._x; m.b = q._y; m.c = q._z; m.d = q._w; m.i = s.x; m.j = s.y; m.k = s.z; m.p = this.parent;
    this.matrix.compose(p, q, s); this.matrixWorldNeedsUpdate = true;
  };
}
/* a district that is not drawn does not need its insides worked out either, until it comes back */
function sleepy(o) {
  if (o._sleepy) return; o._sleepy = true; const up = Object.getPrototypeOf(o).updateMatrixWorld;
  o.updateMatrixWorld = function (force) { if (!this.visible) { this._stale = true; return; } if (this._stale) { this._stale = false; force = true; } up.call(this, force); };
}

/* ── distance culling for whole districts ── */
const CULL = [];
TP.cull = (obj, x, z, r, o) => { if (!obj) return; CULL.push(Object.assign({ obj, x, z, r, on: true }, o || {})); if (C) sleepy(obj); };
/* for a look over the whole town from above: every district shown, put back afterwards */
TP.showAll = () => { const l = CULL.filter((c) => !c.on && !c.obj.visible); l.forEach((c) => { c.obj.visible = true; }); return () => l.forEach((c) => { c.obj.visible = c.on; }); };
function cullStep() {
  if (!C) return; const cam = C.camera.position, k = LITE ? 0.6 : mode === 'saver' ? 0.8 : TP.level >= 2 ? 0.85 : 1;
  for (const c of CULL) {
    const d = Math.hypot(cam.x - c.x, cam.z - c.z), R = c.r * k, want = c.force != null ? c.force : (c.on ? d < R + 30 : d < R);   // a little slack so nothing flickers at the edge
    if (window.TownFlow && TownFlow.phone) { if (want) { c.offAt = 0; } else { const t = performance.now(); if (!c.offAt) c.offAt = t; else if (c.offAt > 0 && t - c.offAt > 25000) { c.offAt = -1; TownFlow.free(c.obj); } } }   // a district left behind gives its shapes back
    if (want !== c.on) { c.on = want; c.obj.visible = want; if (c.onChange) try { c.onChange(want); } catch (e) {} }
  }
}

/* ── big batches of things that never move (parked cars): only the ones near you are drawn ── */
const THIN = [];
TP.thin = (im) => { if (!im || !im.count) return; const n = im.count, m = im.instanceMatrix.array.slice(0, n * 16), c = im.instanceColor ? im.instanceColor.array.slice(0, n * 3) : null; THIN.push({ im, n, m, c, key: '' }); };
function thinStep() {
  const cam = C.camera.position, D = LITE ? 130 : mode === 'saver' || TP.level >= 2 ? 170 : mode === 'full' ? 420 : 280;
  for (const t of THIN) {
    const ids = []; for (let i = 0; i < t.n; i++) { const d = Math.hypot(t.m[i * 16 + 12] - cam.x, t.m[i * 16 + 13] - cam.y, t.m[i * 16 + 14] - cam.z); if (d < D + (t.on && t.on[i] ? 12 : 0)) ids.push(i); }
    const key = ids.join(); if (key === t.key && t.on) continue; t.key = key; t.on = new Uint8Array(t.n);
    ids.forEach((i, k) => { t.on[i] = 1; for (let q = 0; q < 16; q++) t.im.instanceMatrix.array[k * 16 + q] = t.m[i * 16 + q]; if (t.c) for (let q = 0; q < 3; q++) t.im.instanceColor.array[k * 3 + q] = t.c[i * 3 + q]; });
    t.im.count = ids.length; t.im.layers.mask = ids.length ? 1 : 0; t.im.instanceMatrix.needsUpdate = true; if (t.c) t.im.instanceColor.needsUpdate = true;
  }
}

/* ── anything that would only be a few pixels wide is left out: a chair in the castle seen from downtown costs as much
   to draw as a whole building. The layer mask is used, so nobody's own show / hide logic is disturbed. ── */
TP.small = () => LITE ? 0.013 : mode === 'full' ? 0.0026 : mode === 'saver' ? TP.lim || 0.0062 : TP.level >= 2 ? 0.0062 : 0.0042;
let SM = [], smAt = 0, smT = 99; const smP = { x: 0, y: 0, z: 0 };
function gather() {
  SM = []; C.scene.traverse((o) => {
    if (o._sm === 0) return; if (o._sm) { SM.push(o); return; }
    if (o.isSprite) { o._sm = 2; o._mask = o.layers.mask; SM.push(o); return; }
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.frustumCulled || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) { o._sm = 0; return; }
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const r = o.geometry.boundingSphere.radius; if (!(r < 40)) { o._sm = 0; return; }
    o._sm = 1; o._mask = o.layers.mask; SM.push(o);
  });
}
function smallStep(dt) {
  smT += dt; if (smT > 3) { smT = 0; gather(); } const n = SM.length; if (!n) return; const cam = C.camera.position, jump = Math.abs(cam.x - smP.x) + Math.abs(cam.y - smP.y) + Math.abs(cam.z - smP.z) > 25; smP.x = cam.x; smP.y = cam.y; smP.z = cam.z;
  const lim = TP.small() * (C.camera.fov || 60) / 60 * (TP.wide || 1); let k = jump ? n : Math.min(n, Math.ceil(n / 10));
  while (k--) {
    if (smAt >= n) smAt = 0; const o = SM[smAt++]; if (o._bt) continue; const e = o.matrixWorld.elements; let r, x, y, z;
    if (o._sm === 2) { x = e[12]; y = e[13]; z = e[14]; r = Math.hypot(e[0], e[1], e[2]) * 0.9; }
    else { const b = o.geometry.boundingSphere; if (!b) continue; const c = b.center; x = e[0] * c.x + e[4] * c.y + e[8] * c.z + e[12]; y = e[1] * c.x + e[5] * c.y + e[9] * c.z + e[13]; z = e[2] * c.x + e[6] * c.y + e[10] * c.z + e[14]; r = b.radius * Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10])); }
    const d = Math.hypot(x - cam.x, y - cam.y, z - cam.z) * lim, off = o.layers.mask === 0; if (off ? r > d * 1.15 : r < d) o.layers.mask = off ? (o._mask || 1) : 0;
  }
}

/* ── resolution ── */
const TOP = [1, 1, 1.3, 1.55][GPU.tier], FLOOR = [0.85, 0.85, 1, 1.2][GPU.tier];   // the sharpest and the softest picture for each strength of chip
let dprCap = 9, sharp = TOP, fl = [], first = 0;   // phones start sharp for their chip and ease off only if they cannot hold 30 frames
function applyDpr() {
  if (!C) return; const r = C.renderer, want = LITE ? 0.85 : mode === 'saver' ? sharp : mode === 'auto' ? [9, 1.25, 1.0, 0.85][TP.level] : 9;
  dprCap = want; const cur = r.getPixelRatio(); if (cur > dprCap || (mode === 'saver' && Math.abs(cur - Math.min(dprCap, window.devicePixelRatio || 1)) > 0.04)) { r.setPixelRatio(dprCap); window.dispatchEvent(new Event('resize')); }
}

/* ── auto quality: watch real frame times and step down / up ── */
let miss = 0, steadyAt = 0; TP.steady = false;
let easedAt = 0, ftS = 0, ftN = 0, lastF = 0, calm = 0, slow = 0;
function watch(now) {
  if (lastF) { const dt = (now - lastF) / 1000; if (dt < 0.5) { ftS += dt; ftN++; if (mode === 'saver') fl.push(dt); } } lastF = now;
  if (ftN < 60) return; const avg = ftS / ftN; ftS = 0; ftN = 0;
  if (window.TownFlow && TownFlow.resting) { slow = 0; return; }   // standing still on purpose is not the phone struggling
  if (mode === 'saver') {   // 30 frames is the target here: a little softer when it slips, sharper again after a long calm spell
    if (C.overlayOpen) return;
    // the usual frame, not the average: a pause while something loads says nothing about the graphics chip, and the first half minute is all loading
    first = first || now; fl.sort((a, b) => a - b); const mid = fl[fl.length >> 1] || avg; fl = []; if (now - first < 30000) return;
    if (mid > 1 / 23) { slow++; calm = 0; if (slow >= 4 && sharp > FLOOR + 0.01) { sharp = Math.max(FLOOR, sharp - 0.15); slow = 0; easedAt = now; applyDpr(); } }
    else { slow = 0; if (mid < 1 / 27 && sharp < TOP && ++calm >= 6 && now - easedAt > 20000) { sharp = Math.min(TOP, sharp + 0.15); calm = 0; easedAt = now; applyDpr(); } }
    return;
  }
  if (mode !== 'auto' || capNow === 24) return;
  // a chip that cannot reach 40 runs flat out and hot, and the picture still stutters: even 30s look calmer and leave it room. Tried again after a few minutes
  if (!MOBILE && GPU.tier < 3) { if (TP.steady) { if (now - steadyAt > 240000) { TP.steady = false; miss = 0; } } else if (avg > 1 / 40) { if (++miss >= 3) { TP.steady = true; steadyAt = now; } } else miss = 0; }
  if (avg > 1 / 26) { slow++; calm = 0; if (slow >= 2 && TP.level < 3) { TP.level++; slow = 0; applyDpr(); console.info('[perf] lighter: level ' + TP.level); } }
  else if (avg < 1 / 44) { calm++; slow = 0; if (calm >= 6 && TP.level > 0) { TP.level--; calm = 0; applyDpr(); console.info('[perf] richer: level ' + TP.level); } }
  else { slow = 0; calm = Math.max(0, calm - 1); }
}

/* ── shadows: refresh every other frame when saving power, rarely when high up ── */
let sf = 0;
function shadowStep() {
  if (LITE) { if (C.sun && C.sun.castShadow) { C.sun.castShadow = false; if (C.PREM) C.PREM.shadows = false; } return; }
  const sm = C.renderer.shadowMap; if (!sm.enabled) return;
  const every = TP.high ? 8 : TP.fewShadows ? 3 : (mode === 'saver' || TP.level >= 2 || mode === 'auto' && GPU.integrated) ? 2 : 1;
  if (every === 1) { sm.autoUpdate = true; return; }
  sm.autoUpdate = false; if ((sf++ % every) === 0) sm.needsUpdate = true;
}

function isHigh() {
  const P = C.player, y = P.y || 0;
  if (window.TownMetro && TownMetro.aloft && TownMetro.aloft() && y > 30) return true;
  if (window.TownHeroes && TownHeroes.aloft && TownHeroes.aloft() && y > 40) return true;
  return y > 60;
}

/* ── the settings sheet ── */
function openSheet() {
  const sheet = C.mk('div', 'sheet'); sheet.append(C.mk('h3', '', '🔋 Battery & speed'));
  const txt = { saver: 'Battery saver: a steady 30 frames a second, a picture as sharp as your phone manages comfortably, lighter shadows and thinner crowds. Keeps phones cool.', auto: 'Automatic: full quality at up to 60 frames a second, resting while you stand still and stepping down by itself only when the device struggles. Keeps laptops cooler.', full: 'Full: always the best picture, as many frames as the screen can show (warmest on phones and laptops).' };
  sheet.append(C.mk('p', 'muted', txt[mode]));
  const row = C.mk('div', 'srow');
  [['saver', '🔋  Battery saver'], ['auto', '⚖️  Automatic'], ['full', '🚀  Full quality']].forEach(([k, l]) => row.append(C.btn(l + (mode === k ? '  ✓' : ''), () => { mode = k; try { localStorage.setItem(KEY, k); } catch (e) {} TP.level = 0; applyDpr(); if (k !== 'saver' && C.renderer.getPixelRatio() < Math.min(window.devicePixelRatio || 1, 1.5)) { C.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5)); window.dispatchEvent(new Event('resize')); } C.closeOverlay(); C.toast(l.replace(/^\S+\s+/, '') + ' on', 1800); }, 'pbtn' + (mode === k ? '' : ' ghost'))));
  sheet.append(row); C.openOverlay(sheet);
}

/* The graphics driver can crash and restart. Everything drawn to a texture is lost then and the town would stay black,
   so open it afresh (at most twice in ten minutes). Nothing is lost: the town saves as it goes. */
function recover() {
  const cv = C.renderer && C.renderer.domElement, K = 'olu-gfx-restart'; if (!cv) return; let done = false;
  try { const l = JSON.parse(sessionStorage.getItem(K) || '[]'); if (l.length && l[l.length - 1].n) { l[l.length - 1].n = 0; sessionStorage.setItem(K, JSON.stringify(l)); setTimeout(() => C.toast && C.toast('The graphics driver restarted, so the town opened again. Everything is saved', 5200), 2500); } } catch (e) {}
  const again = () => { if (done) return; done = true; let l = []; try { l = JSON.parse(sessionStorage.getItem(K) || '[]').filter((q) => Date.now() - q.t < 6e5); } catch (e) {} if (l.length >= 2) { if (C.toast) C.toast('The graphics driver keeps restarting. Try a lighter Graphics setting, then reload', 9000); return; } l.push({ t: Date.now(), n: 1 }); try { sessionStorage.setItem(K, JSON.stringify(l)); } catch (e) { return; } location.reload(); };
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (document.visibilityState === 'hidden') { document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') again(); }); } else setTimeout(again, 900); }); cv.addEventListener('webglcontextrestored', () => { if (document.visibilityState !== 'hidden') setTimeout(again, 300); });
}
TP.init = function (api) {
  C = api; recover(); lazyMatrices(api.THREE || THREE); CULL.forEach((c) => sleepy(c.obj));
  // never let anything push the resolution above the cap
  const r = C.renderer, set = r.setPixelRatio.bind(r); r.setPixelRatio = (v) => set(Math.min(v, dprCap));
  applyDpr();
  C.frameHooks.push((dt, now) => {
    watch(now || performance.now());
    TP.high = isHigh();
    // the higher you are, the further off the nearest thing is: a longer near plane keeps thin layers (road markings, kerbs) crisp far below
    { const cam = C.camera; if (cam.near >= 0.29) { const y = cam.position.y - 6, n = C.ENV.k > 0.5 && y > 0 && (C.player.y || 0) < 1e4 ? Math.min(2.2, 0.3 + y * 0.02) : 0.3, room = C.me3d ? cam.position.distanceTo(C.me3d.position) * 0.4 : 9, want = Math.max(0.3, Math.min(n, room)); if (Math.abs(want - cam.near) > 0.04) { cam.near = want; cam.updateProjectionMatrix(); } } }
    if (window.TownLook) TownLook.step(dt, now || performance.now(), C.camera);
    shadowStep(); smallStep(dt || 0.016);
    TP._ct = (TP._ct || 0) + dt; if (TP._ct > 0.4) { TP._ct = 0; cullStep(); thinStep(); }
  });
  C.menuExtras.push(() => ({ label: '🔋  Battery: ' + ({ saver: 'Saver', auto: 'Automatic', full: 'Full' })[mode], run: openSheet }));
  window.__perf = TP; TP._dev = { CULL, capFps };
};
})();
