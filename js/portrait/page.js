/* Living Portrait: the player inside a saved web page. export.js packs this file together with
   base, styles, render and effects, so the page moves exactly like the portrait it was saved from. */
import { clamp } from './base.js';
import { glyphSet } from './styles.js';
import { makeRenderer } from './render.js';
import { Field, beat, hear } from './effects.js';

const bytes = (t) => { const s = atob(t), a = new Uint8Array(s.length); for (let i = 0; i < a.length; i++) a[i] = s.charCodeAt(i); return a; };

export function play(D) {
  const L = D.look, n = D.cols * D.rows, set = glyphSet(L), here = new Map(); set.glyphs.slice(0, set.count).forEach((g, i) => { if (!here.has(g.ch)) here.set(g.ch, i); });
  const local = D.chars.map((c) => (here.has(c) ? here.get(c) : -1));
  const frames = D.frames.map((d) => {
    const lo = bytes(d.g), hi = d.h ? bytes(d.h) : null, a = bytes(d.a), z = d.z ? bytes(d.z) : null, t = bytes(d.t), m = d.m ? bytes(d.m) : null, ga = { g: new Uint16Array(n), a: new Float32Array(n), z: new Float32Array(n), t: new Float32Array(n) }, mask = new Float32Array(n);
    for (let i = 0; i < n; i++) { const k = local[lo[i] + (hi ? hi[i] * 256 : 0)]; ga.g[i] = Math.max(0, k); ga.a[i] = k < 0 ? 0 : a[i] / 255; ga.z[i] = z ? z[i] / 200 : 1; ga.t[i] = t[i] / 255; mask[i] = m ? m[i] / 255 : 1; }
    return { cols: D.cols, rows: D.rows, ga, mask, hasMask: !!m, faces: d.faces, paper: !!L.paper, rgb: d.rgb ? bytes(d.rgb) : new Uint8Array(n * 3).fill(255) };
  });
  const f = new Field(); f.setGrid(D.cols, D.rows, D.aspect, set); f.setFrame(frames[0], L, false);
  if (D.msg) { const b = bytes(D.msg); f.msg = new Uint8Array(n); for (let i = 0; i < n; i++) f.msg[i] = b[i >> 3] >> (i & 7) & 1; f.msgKey = L.secret + n + D.cols; }
  if (D.paint) { const p = bytes(D.paint); for (let i = 0; i < n; i++) f.paint[i] = p[i] / 255; f.painted = true; }

  /* size: the portrait sits in the middle with a little room around it */
  const R = makeRenderer(document.querySelector('canvas')), touch = matchMedia('(pointer: coarse)').matches; let u = 1, X = 0, Y = 0, r = 1, quality = 1, raf = 0, last = 0, slow = 16;
  function size() {
    const w = innerWidth, h = innerHeight; if (w < 20 || h < 20) return; r = Math.min(3, touch ? devicePixelRatio || 1 : Math.max(devicePixelRatio || 1, 2)) * quality; r = Math.min(r, Math.sqrt((touch ? 4.2e6 : 9e6) / (w * h))); R.resize(Math.round(w * r), Math.round(h * r));
    u = Math.min(R.canvas.width * 0.95 / f.W, R.canvas.height * 0.94 / f.H); X = (R.canvas.width - f.W * u) / 2; Y = (R.canvas.height - f.H * u) / 2; bar(); go();
  }

  /* two photos: every character changes at its own moment */
  const mid = { ...frames[0], ga: { g: new Uint16Array(n), a: new Float32Array(n), z: new Float32Array(n), t: new Float32Array(n) }, mask: new Float32Array(n), rgb: new Uint8Array(n * 3) };
  function mixed(A, B, amount) {
    for (let i = 0; i < n; i++) {
      const k = amount(i), s = k < 0.5 ? A : B, q = i * 3, from = A.ga, to = B.ga; mid.ga.g[i] = s.ga.g[i];
      for (const c of ['a', 'z', 't']) mid.ga[c][i] = from[c][i] + (to[c][i] - from[c][i]) * k; mid.mask[i] = A.mask[i] + (B.mask[i] - A.mask[i]) * k; for (let j = q; j < q + 3; j++) mid.rgb[j] = A.rgb[j] + (B.rgb[j] - A.rgb[j]) * k;
    }
    mid.hasMask = A.hasMask || B.hasMask; return mid;
  }
  const seeds = new Float32Array(n); for (let i = 0; i < n; i++) seeds[i] = ((i * 2654435761) >>> 0) / 4294967296;
  const melt = (A, B, k) => mixed(A, B, (i) => { const t = clamp(k * 1.7 - seeds[i] * 0.7, 0, 1); return t * t * (3 - 2 * t); });
  let at = D.at || 0.5, clock = 0, turn = 0, was = -1, seen = 0; const split = document.querySelector('.split');
  const cut = () => { const c = Math.round(D.cols * at); f.setFrame(mixed(frames[0], frames[1], (i) => (i % D.cols < c ? 0 : 1)), L, false); bar(); go(); };
  function bar() { if (!split) return; split.style.left = (X + f.W * at * u) / r + 'px'; split.style.top = Y / r + 'px'; split.style.height = f.H * u / r + 'px'; }
  function change(t, dt) {
    if (frames.length < 2 || D.mode === 'thennow') return; clock += dt / 60; if (t - seen < 38) return; seen = t;
    if (D.mode === 'morph') { const q = clock % 10, k = q < 2.6 ? 0 : q < 5 ? (q - 2.6) / 2.4 : q < 7.6 ? 1 : 1 - (q - 7.6) / 2.4; if (k === was) return; was = k; f.setFrame(k <= 0 ? frames[0] : k >= 1 ? frames[1] : melt(frames[0], frames[1], k), L, false); return; }
    const hold = L.every || 4, next = (turn + 1) % frames.length; if (clock < hold) return; const k = (clock - hold) / 1.8; if (k >= 1) { turn = next; clock = 0; f.setFrame(frames[turn], L, false); } else f.setFrame(melt(frames[turn], frames[next], k), L, false);
  }

  function frame(t) {
    raf = 0; if (document.hidden) return; const gap = t - last, dt = clamp(gap / 16.667, 0.2, 2.5); last = t;
    if (gap < 200) { slow = slow * 0.96 + gap * 0.04; if (slow > 44 && quality > 0.5) { quality = quality === 1 ? 0.75 : 0.5; slow = 16; size(); } }
    change(t, dt); if (ears) { ears.a.getByteFrequencyData(ears.b); ears.a.getByteTimeDomainData(ears.w); hear(f.sound, ears.b, ears.w); } else if (L.motion === 'music' || L.motion === 'voice') beat(f.sound, t / 1000, L.motion);
    f.step(t, dt, L); R.render(f.scene(L), { unit: u, x: X, y: Y }); if (f.busy(L) || (frames.length > 1 && D.mode !== 'thennow')) go(true);
  }
  function go(on) { if (raf || document.hidden) return; if (!on) { last = performance.now(); f.dirty = true; } raf = requestAnimationFrame(frame); }
  R.onrestore = () => go();

  /* fingers and cursor */
  const hint = document.querySelector('.hint'), cell = (e) => [(e.clientX * r - X) / u, (e.clientY * r - Y) / u], down = new Set(), quiet = () => { if (hint) hint.classList.add('gone'); }; setTimeout(quiet, D.hears ? 15000 : 7000);
  addEventListener('pointerdown', (e) => { if (e.button > 0) return; const [x, y] = cell(e); down.add(e.pointerId); f.touchAt(e.pointerId, x, y, true); f.tap(x, y, L); quiet(); tilt(); go(); });
  addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' && !down.has(e.pointerId)) return; const [x, y] = cell(e); f.touchAt(e.pointerId, x, y); quiet(); go(); });
  const lift = (e) => { down.delete(e.pointerId); if (e.type === 'pointerup' && e.pointerType === 'mouse') f.release(e.pointerId); else f.touchEnd(e.pointerId); go(); }; addEventListener('pointerup', lift); addEventListener('pointercancel', lift); document.documentElement.addEventListener('pointerleave', lift);
  addEventListener('contextmenu', (e) => e.preventDefault());
  if (split) {
    let on = false; const stop = (e) => e.stopPropagation(), move = (x) => { at = clamp(x, 0.02, 0.98); split.setAttribute('aria-valuenow', String(Math.round(at * 100))); cut(); };
    split.addEventListener('pointerdown', (e) => { stop(e); on = true; try { split.setPointerCapture(e.pointerId); } catch (x) {} }); split.addEventListener('pointermove', (e) => { stop(e); if (on) move((e.clientX * r - X) / u / f.W); });
    for (const k of ['pointerup', 'pointercancel']) split.addEventListener(k, (e) => { stop(e); on = false; }); split.addEventListener('keydown', (e) => { const d = { ArrowLeft: -0.04, ArrowDown: -0.04, ArrowRight: 0.04, ArrowUp: 0.04 }[e.key]; if (d) { e.preventDefault(); move(at + d); } });
  }
  /* blow or speak: the first tap asks for the microphone. What it hears only moves the portrait; nothing is kept or sent. */
  let ears = null, asked = false, hush = 0; const tell = (t) => { if (!hint) return; hint.textContent = t; hint.classList.remove('gone'); clearTimeout(hush); hush = setTimeout(quiet, 6000); };
  async function hark() {
    if (asked || ears) return; asked = true; let ac = null; const no = 'The microphone isn’t available here, so the portrait ' + (L.motion === 'voice' ? 'breathes by itself' : 'moves to a steady beat');
    try {
      const AC = window.AudioContext || window.webkitAudioContext; ac = new AC(); ac.resume().catch(() => {}); const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }), a = ac.createAnalyser();
      a.fftSize = 1024; a.smoothingTimeConstant = 0.72; ac.createMediaStreamSource(s).connect(a); ac.resume().catch(() => {}); s.getTracks()[0].onended = () => { ears = null; asked = false; ac.close(); }; ears = { a, s, b: new Uint8Array(a.frequencyBinCount), w: new Uint8Array(a.fftSize) }; tell(L.motion === 'voice' ? 'Now blow gently or speak' : 'Now play some music nearby'); go();
    } catch (e) { if (ac) ac.close().catch(() => {}); tell(no); }
  }
  if (D.hears) addEventListener('click', hark);

  /* tilting a phone turns the 3D portrait */
  let tilting = false, rest = null;
  async function tilt() {
    if (tilting || L.motion !== 'depth' || !touch || typeof DeviceOrientationEvent === 'undefined') return; tilting = true; try { if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') return; } catch (e) { return; }
    addEventListener('deviceorientation', (e) => { if (e.gamma == null) return; const a = (screen.orientation && screen.orientation.angle) || 0; let x = e.gamma, y = e.beta; if (a === 90) { x = e.beta; y = -e.gamma; } else if (a === 270) { x = -e.beta; y = e.gamma; } if (!rest) rest = { x, y }; rest.x += (x - rest.x) * 0.004; rest.y += (y - rest.y) * 0.004; f.tilt = { x: clamp((x - rest.x) / 32, -0.8, 0.8), y: clamp((y - rest.y) / 40, -0.5, 0.5) }; });
  }
  if (!touch || (typeof DeviceOrientationEvent !== 'undefined' && !DeviceOrientationEvent.requestPermission)) tilt();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) L.auto = false;
  document.addEventListener('visibilitychange', () => go()); addEventListener('resize', size); size(); if (split) cut(); return f;
}
