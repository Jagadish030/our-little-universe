/* ════════════════════════════════════════════════════════════════════════
   🌊 TOWN FLOW : nothing makes the whole town wait.
   · An object is drawn once its drawing program, pictures and shape are with the graphics chip; until
     then it is left out of the picture, so the town never stops to prepare something (needs the patched
     library in js/vendor).
   · Phones get pictures at half size, and the full-size original is let go once nobody paints on it.
   · Long sums run in small slices between frames: TownFlow.later(function*).
   · A phone or computer that stands still rests: fewer frames a second until something is touched.
   · Speed readout: menu → Speed readout, or ?speed=1.
   Loaded right after three.js, before castle.html's own script. Nothing is stored or sent anywhere.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
'use strict';
if (!window.THREE) return;
const THREE = window.THREE, TF = window.TownFlow = {}, Q = new URLSearchParams(location.search);
const MOBILE = TF.mobile = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
let R = null, C = null, warming = false;
/* phone: the light way of drawing. Battery & speed → Automatic or Full quality gives the heavier picture back */
TF.phone = MOBILE && (() => { try { return (localStorage.getItem('olu-perf-mode') || 'saver') === 'saver'; } catch (e) { return true; } })();

/* lamps that give no light where you look (every castle lamp in the daytime) are not worked out for each dot of the picture; the colours stay exactly the same */
{ const K = THREE.ShaderChunk, a = 'RE_Direct( directLight, geometry'; if (K && K.lights_fragment_begin && K.lights_fragment_begin.indexOf('0.0 ) ) ' + a) < 0) K.lights_fragment_begin = K.lights_fragment_begin.split(a).join('if ( directLight.color != vec3( 0.0 ) ) ' + a); }

/* still things are joined and drawn together: always on the phone's light setting, and on computers in Automatic (Full quality draws each by itself) */
TF.join = TF.phone || !MOBILE && (() => { try { return (localStorage.getItem('olu-perf-mode') || 'auto') !== 'full'; } catch (e) { return true; } })();

/* ── pictures at half size on phones ── */
const MAPS = ['map', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'bumpMap', 'alphaMap', 'aoMap', 'specularMap', 'gradientMap', 'lightMap', 'displacementMap'];
const NU = Object.getOwnPropertyDescriptor(THREE.Texture.prototype, 'needsUpdate');
const st = TF.stats = { halved: 0, savedMB: 0, waiting: 0, uploads: 0, slow: 0, cpu: 0 };
function halfOf(im, c) { const w = im.width, h = im.height; c = c || document.createElement('canvas'); c.width = Math.max(1, w >> 1); c.height = Math.max(1, h >> 1); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); return c; }
function slimTex(t) {
  if (t._slim !== undefined) return; t._slim = 0; const im = t.image; if (!TF.phone || !im || t.isDataTexture || t.isCompressedTexture || t.isVideoTexture || t.isCubeTexture || t._full || t.repeat.x < 0.5 && t.image.width <= 512) return;
  const w = im.width, h = im.height; if (!(w * h >= 90000) || Math.min(w, h) < 64 || (im.complete === false)) return;
  if (!(im instanceof HTMLCanvasElement) && !(window.ImageBitmap && im instanceof ImageBitmap) && !(im instanceof HTMLImageElement)) return;
  try {
    const cv = im instanceof HTMLCanvasElement, half = halfOf(im), ref = window.WeakRef ? new WeakRef(im) : { deref: () => im }; t.image = half; t._slim = 1; st.halved++; st.savedMB += w * h * 3 / 1e6;
    if (cv) Object.defineProperty(t, 'needsUpdate', { configurable: true, set(v) { if (v === true && t.image === half) { const o = ref.deref(); if (o) halfOf(o, half); } NU.set.call(t, v); } });   // a sign that is painted again later still shows its new words
  } catch (e) { t._slim = 0; }
}

/* ── the gate: is everything this material needs on the graphics chip? ── */
let budget = 5, gateWait = 0;   // R.__spent: milliseconds this picture has already given to new things
const now = () => performance.now();
function sendTex(t) {
  if (!t || !t.isTexture || !t.image || t.isRenderTargetTexture || !(t.version > 0)) return true; const p = R.properties.get(t); if (p.__version === t.version) return true;
  if (R.__spent > budget) return false; slimTex(t); if (t.image.complete === false) return true; const a = now(); try { R.initTexture(t); } catch (e) {} R.__spent += now() - a + 0.05; st.uploads++; return true;
}
function gate(m) {
  if (R.__spent > budget) { gateWait++; return false; }
  for (const k of MAPS) if (m[k] && !sendTex(m[k])) { gateWait++; return false; }
  if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k] && m.uniforms[k].value; if (v && v.isTexture && !sendTex(v)) { gateWait++; return false; } }
  return true;
}

TF.attach = (renderer) => {
  R = renderer; const gl = R.getContext(); R.__par = !!gl.getExtension('KHR_parallel_shader_compile'); R.__waiting = 0; R.__gate = gate; R.debug.checkShaderErrors = Q.has('shadercheck');
};
/* castle.html draws the town through this, so photos and one-off pictures still wait for everything */
TF.draw = (scene, camera) => {
  if (!R || TF.hard) return R ? R.render(scene, camera) : 0; R.__spent = 0; gateWait = 0; R.__waiting = 0; budget = warming ? 40 : TF.phone ? 4 : 6;
  R.__soft = true; const a = now(); try { R.render(scene, camera); } finally { R.__soft = false; } st.cpu = st.cpu * 0.95 + (now() - a) * 0.05; st.waiting = R.__waiting + gateWait;
};
/* behind the loading screen: look round once so what you will see first is ready */
TF.warm = (say, max) => new Promise((done) => {
  warming = true; const t0 = now(); let calm = 0, top = 1; const f = () => { top = Math.max(top, st.waiting); if (st.waiting === 0) calm++; else calm = 0; if (say) say(1 - st.waiting / top); if (calm > 3 || now() - t0 > (max || 7000)) { warming = false; return done(); } requestAnimationFrame(f); }; requestAnimationFrame(f);
});

/* ── the town's models in one packed download ──
   Assets/Town/pack/*.pack: "OLUP", the length of the list, the list [name, start, length], then every model gzipped.
   The separate files stay where they are and are used whenever a pack is missing or cannot be read. */
const PACKS = Q.has('nopack') || !window.DecompressionStream ? [] : [{ url: 'Assets/Town/pack/town-1.pack', has: /^Assets\/Town\// }].concat(TF.phone ? [{ url: 'Assets/Town/pack/people-1.pack', has: /^Assets\/Avatars\// }] : []);
function openPack(p) {
  let list = null, ok; const wait = new Map(), head = new Promise((r) => { ok = r; }); p.list = head;
  const settle = () => { wait.forEach((w) => w.forEach((f) => f(null))); wait.clear(); };
  (async () => {
    const res = await fetch(p.url); if (!res.ok || !res.body) throw new Error('pack ' + res.status); const rd = res.body.getReader(), parts = []; let need = [], total = +res.headers.get('content-length') || 0, got = 0;
    const take = (n) => { const o = new Uint8Array(n); let k = 0; while (k < n) { const c = parts[0], m = Math.min(c.length, n - k); o.set(c.subarray(0, m), k); k += m; if (m === c.length) parts.shift(); else parts[0] = c.subarray(m); } have -= n; return o; }; let have = 0;
    for (;;) {
      const { done, value } = await rd.read(); if (value) { parts.push(value); have += value.length; got += value.length; p.got = got; p.total = total; }
      if (!list && have >= 8 && !p.n) { const h = take(8); if (String.fromCharCode(h[0], h[1], h[2], h[3]) !== 'OLUP') throw new Error('not a pack'); p.n = new DataView(h.buffer).getUint32(4, true); }
      if (!list && p.n && have >= p.n) { need = JSON.parse(new TextDecoder().decode(take(p.n))); list = p.map = new Map(need.map((e) => [e[0], null])); ok(list); }
      while (list && need.length && have >= need[0][2]) { const e = need.shift(), d = take(e[2]); list.set(e[0], d); const w = wait.get(e[0]); if (w) { wait.delete(e[0]); w.forEach((f) => f(d)); } }
      if (done) break;
    }
    p.end = true; settle(); if (p.done) p.done();
  })().catch((e) => { console.warn('[flow] pack', e); p.end = true; ok(list || new Map()); settle(); if (p.done) p.done(); });
  p.take = async (name) => { const l = await head; if (!l.has(name)) return null; let d = l.get(name); if (!d) { if (p.end) return null; d = await new Promise((r) => { const w = wait.get(name) || []; w.push(r); wait.set(name, w); }); } return d; };
}
PACKS.reduce((prev, p) => { if (!prev) { openPack(p); return p; } let ok; p.list = new Promise((r) => { ok = r; }); const go = () => { openPack(p); p.list.then(ok); }; prev.done = go; return p; }, null);   // the town starts at once, while the page is still being read; the two of you come right behind it
TF.glb = async (url, loader) => {
  const name = String(url).split('?')[0], p = PACKS.find((q) => q.has.test(name)); if (!p) return null; const d = await p.take(name); if (!d) return null;
  try { const raw = await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); return await new Promise((res, rej) => loader.parse(raw, name.slice(0, name.lastIndexOf('/') + 1), res, rej)); } catch (e) { console.warn('[flow] ' + name, e); return null; }
};
TF.forget = () => { PACKS.forEach((p) => { if (p.end && p.map) p.map.clear(); }); };   // once the town stands, the packed copies are let go (a model asked for again comes from its own file)

/* ── long sums in slices ── */
const JOBS = [];
TF.later = (gen, o) => new Promise((done) => { JOBS[o && o.ms ? 'unshift' : 'push']({ it: gen(), done, o: o || {} }); });
TF.step = () => {
  if (!JOBS.length) return; const j = JOBS[0], t0 = now(), lim = warming ? 12 : j.o.ms ? j.o.ms : TF.phone ? 3 : 4; try { do { const r = j.it.next(); if (r.done) { JOBS.shift(); j.done(r.value); break; } } while (now() - t0 < lim); } catch (e) { JOBS.shift(); console.warn('[flow]', e); j.done(null); }
};
TF.busy = () => JOBS.length;

/* ── resting ── */
let touched = now(); ['pointerdown', 'pointermove', 'touchstart', 'touchmove', 'keydown', 'wheel'].forEach((e) => window.addEventListener(e, () => { touched = now(); }, { passive: true, capture: true }));
let px = 0, pz = 0, py = 0, moved = 0;
TF.rest = () => { const r = restNow(); TF.resting = r > 0; return r; };
const restNow = () => {   // frames a second while nothing happens; 0: as usual
  if ((!TF.phone && (MOBILE || !window.TownPerf || TownPerf.mode() !== 'auto')) || !C || warming) return 0; const P = C.player, t = now(); if (Math.abs(P.x - px) + Math.abs(P.z - pz) + Math.abs((P.y || 0) - py) > 0.02) { px = P.x; pz = P.z; py = P.y || 0; moved = t; }
  if (C.ride || C.moveOverride) return 0; const idle = t - Math.max(touched, moved); if (!TF.phone) return idle > 60000 ? 15 : idle > 10000 ? 30 : 0; return idle > 45000 ? 12 : idle > 8000 ? 20 : 0;
};

/* phones: shading directions and colours of the big still shapes in a third of the memory (the places of the corners are not touched) */
function slimShape(g) {
  if (!g || g._slim || !g.attributes || !g.attributes.position || g.attributes.position.isInterleavedBufferAttribute) return 0; g._slim = true; const p = g.attributes.position, n = g.attributes.normal, c = g.attributes.color, N = p.count; if (N < 3000 || p.version || p.usage !== THREE.StaticDrawUsage) return 0; let s = 0;
  if (n && !n.isInterleavedBufferAttribute && n.array instanceof Float32Array && n.itemSize === 3 && !n.version && n.count === N) { const a = new Int8Array(N * 4), f = n.array; for (let i = 0, j = 0, k = 0; i < N; i++, j += 3, k += 4) { a[k] = Math.round(f[j] * 127); a[k + 1] = Math.round(f[j + 1] * 127); a[k + 2] = Math.round(f[j + 2] * 127); } g.setAttribute('normal', new THREE.BufferAttribute(a, 4, true)); s += N * 8; }
  if (c && !c.isInterleavedBufferAttribute && c.array instanceof Float32Array && c.itemSize === 3 && !c.version && c.count === N) { const f = c.array; let ok = true; for (let i = 0; i < f.length; i++) if (!(f[i] >= 0 && f[i] <= 1.002)) { ok = false; break; } if (ok) { const a = new Uint8Array(N * 4); for (let i = 0, j = 0, k = 0; i < N; i++, j += 3, k += 4) { a[k] = Math.min(255, Math.round(f[j] * 255)); a[k + 1] = Math.min(255, Math.round(f[j + 1] * 255)); a[k + 2] = Math.min(255, Math.round(f[j + 2] * 255)); a[k + 3] = 255; } g.setAttribute('color', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(a, 4), 3, 0, true)); s += N * 8; } }
  return s;
}
TF.slimShapes = (root) => { if (!TF.phone) return 0; let s = 0; root.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !(o.geometry.morphAttributes && Object.keys(o.geometry.morphAttributes).length)) s += slimShape(o.geometry); }); TF.stats.slimMB = (TF.stats.slimMB || 0) + s / 1e6; return s; };

/* give back the graphics memory of shapes nobody sees (they return by themselves when drawn again) */
TF.free = (o) => { let n = 0; o.traverse((q) => { const g = q.geometry, L = g && g._listeners && g._listeners.dispose; if (L && L.length && !q._il) { g.dispose(); n++; } }); return n; };

/* ── speed readout ── */
let box = null, ft = [], lt = 0, t1 = 0, worst = 0, restarts = 0; try { restarts = JSON.parse(sessionStorage.getItem('olu-gfx-restart') || '[]').length; } catch (e) {}
TF.tick = () => { const t = now(); if (lt) { const d = t - lt; ft.push(d); if (ft.length > 90) ft.shift(); if (d > 120) { st.slow++; worst = Math.max(worst, d); } } lt = t; if (box && t - t1 > 500) { t1 = t; paint(); } };
function gpuName() { const g = (window.TownPerf && TownPerf.gpu && TownPerf.gpu.name) || ''; return g.replace(/^ANGLE \(|\)$/g, '').slice(0, 48); }
function paint() {
  const avg = ft.reduce((a, b) => a + b, 0) / (ft.length || 1), mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) + ' MB' : 'not shown', i = R.info, s = R.domElement;
  box.textContent = [Math.round(1000 / avg) + ' frames a second', 'Drawing work ' + st.cpu.toFixed(0) + ' ms', 'Opened in ' + (TF.opened ? (TF.opened / 1000).toFixed(1) + ' s' : '…'), (TF.stages ? '  ' + TF.stages : null), 'Pauses ' + st.slow + (worst ? ' (longest ' + (worst / 1000).toFixed(1) + ' s)' : ''), 'Drawn ' + i.render.calls + ' things, ' + (i.render.triangles / 1e6).toFixed(2) + ' M', 'Pictures ' + i.memory.textures + ', shapes ' + i.memory.geometries, 'Memory ' + mem, 'Picture ' + s.width + ' × ' + s.height, 'Waiting ' + st.waiting + ', restarts ' + restarts, gpuName(), 'Tap to close'].filter((x) => x != null).join('\n');
}
TF.readout = (on) => {
  if (!on) { if (box) box.remove(); box = null; return; } if (box) return; box = document.createElement('button'); box.type = 'button'; box.setAttribute('aria-label', 'Speed readout, tap to close');
  box.style.cssText = 'position:fixed;left:10px;top:calc(env(safe-area-inset-top,0px) + 272px);z-index:60;max-width:min(64vw,250px);padding:9px 12px;border:0;border-radius:12px;background:rgba(22,26,34,.82);color:#f2f4f7;font:600 11.5px/1.5 Quicksand,system-ui,sans-serif;text-align:left;white-space:pre-line;font-variant-numeric:tabular-nums'; box.onclick = () => TF.readout(false); document.body.append(box); st.slow = 0; worst = 0; paint();
};
TF.init = (api) => {
  C = api; C.menuExtras.push(() => ({ label: '📈  Speed readout', run: () => { C.closeOverlay && C.closeOverlay(); TF.readout(!box); } })); if (Q.get('speed')) TF.readout(true);
};
TF._dev = { slimTex, JOBS, st };
})();
