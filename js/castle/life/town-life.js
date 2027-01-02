/* town-life.js — the town at work, for Our Little Castle.
   City buses on a real route with shelters and live boards · taxis that drive to you and take you anywhere ·
   a drive-through car wash · parking bays and "find my car" · a harbour ferry to the airport ·
   pedestrians on every pavement (umbrellas when it rains) · fire engines, police and ambulances on call ·
   bin lorries, parcel and post vans · postboxes · the airport departures board · street sounds ·
   headlights on your car after dark · and street lamps that never glare into the camera.
   Needs town-metro.js (Metro City). With Graphics Off nothing here is built. */
(function () {
'use strict';
const L = window.TownLife = {};
let C = null, THREE = null, TM = null;
const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
let seed = 1; const R = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }, RR = (a, b) => a + R() * (b - a), RP = (a) => a[Math.floor(R() * a.length)];
const MOBILE = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || /Android|iPhone|iPad/i.test(navigator.userAgent);
L.active = () => !!(window.TownMetro && TownMetro.active && TownMetro.active());

/* ── the clock, the light and the weather, as the rest of the town sees them ── */
const hour = () => (window.TownPlus && TownPlus.Clock ? TownPlus.Clock.hour() % 24 : new Date().getHours() + new Date().getMinutes() / 60);
const weekend = () => !!(window.TownPlus && TownPlus.Clock && TownPlus.Clock.weekend());
const dark = () => { const n = window.TownWorld && TownWorld.U ? TownWorld.U.uNight.value : 0, lk = window.TownPlus && TownPlus.Sky ? TownPlus.Sky.lampK : 0; return Math.max(n, lk); };
const wet = () => (window.TownWorld && TownWorld.U && TownWorld.U.uWet ? TownWorld.U.uWet.value : 0);
const deckY = (x, z) => (TM && TM.deckY ? TM.deckY(x, z) : 0);
L.hour = hour; L.weekend = weekend; L.dark = dark; L.wet = wet;

/* ── geometry helpers: merge parts (keeping uvs and vertex colours), rounded boxes, text on canvas ── */
function merge(parts) {   // [geometry, colour, x, y, z, rx, ry, rz, sx, sy, sz]
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3(), out = [];
  parts.forEach((pt) => { let g = pt[0].index ? pt[0].toNonIndexed() : pt[0].clone(); if (!g.attributes.normal) g.computeVertexNormals(); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    M.compose(p.set(pt[2] || 0, pt[3] || 0, pt[4] || 0), q.setFromEuler(e.set(pt[5] || 0, pt[6] || 0, pt[7] || 0)), sc.set(pt[8] || 1, pt[9] || pt[8] || 1, pt[10] || pt[8] || 1)); g.applyMatrix4(M);
    const c = new THREE.Color(pt[1] == null ? 0xffffff : pt[1]), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); out.push(g); });
  let n = 0; out.forEach((g) => { n += g.attributes.position.count; });
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), Cc = new Float32Array(n * 3); let o = 0;
  out.forEach((g) => { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); U.set(g.attributes.uv.array, o * 2); Cc.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; g.dispose(); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setAttribute('color', new THREE.BufferAttribute(Cc, 3)); g.computeBoundingSphere(); return g;
}
function rbox(w, h, d, r) { r = Math.min(r, w / 2 - 0.001, d / 2 - 0.001, h / 2 - 0.001); const s = new THREE.Shape(), x = -w / 2 + r, z = -d / 2 + r; s.moveTo(x, -d / 2); s.lineTo(w / 2 - r, -d / 2); s.quadraticCurveTo(w / 2, -d / 2, w / 2, z); s.lineTo(w / 2, d / 2 - r); s.quadraticCurveTo(w / 2, d / 2, w / 2 - r, d / 2); s.lineTo(x, d / 2); s.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - r); s.lineTo(-w / 2, z); s.quadraticCurveTo(-w / 2, -d / 2, x, -d / 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: h - 2 * r * 0.5, bevelEnabled: true, bevelThickness: r * 0.5, bevelSize: r * 0.4, bevelSegments: 2, curveSegments: 3 }); g.rotateX(-PI / 2); g.translate(0, -h / 2 + r * 0.5, 0); return g; }
function textTex(lines, o) {
  o = o || {}; const W = o.w || 512, H = o.h || 128, [cv, g] = C.mkCanvas(W, H); g.fillStyle = o.bg || '#1d2a3a'; g.fillRect(0, 0, W, H);
  if (o.border) { g.strokeStyle = o.border; g.lineWidth = 6; g.strokeRect(5, 5, W - 10, H - 10); }
  g.fillStyle = o.fg || '#fff'; g.textAlign = o.align || 'center'; g.textBaseline = 'middle'; const ls = [].concat(lines);
  ls.forEach((t, i) => { let sz = (o.size || 54) * (i && o.small ? o.small : 1); const face = () => { g.font = (o.weight || 700) + ' ' + sz + 'px ' + (o.font || 'system-ui,Segoe UI,sans-serif'); }; face(); const tw = g.measureText(t).width, room = W - (o.align === 'left' ? 34 : 40); if (tw > room) { sz *= room / tw; face(); } g.fillText(t, o.align === 'left' ? 24 : W / 2, H * (i + 0.5) / ls.length + 2); });
  const t = C.canvasTex(cv); t.anisotropy = 4; return t;
}
const std = (o) => new THREE.MeshStandardMaterial(Object.assign({ vertexColors: true, roughness: 0.55, metalness: 0.2 }, o || {}));
const carPaint = (m) => (window.TownCraft && TownCraft.paint ? TownCraft.paint(m) : m);
const envMat = (m) => { try { const P = window.TownWorld && TownWorld.parts && TownWorld.parts.Paint; if (P && P.env) { m.envMap = P.env; if (P.mats) P.mats.set(m, m); } } catch (e) {} return m; };
let GLOW = null;
const glowSprite = (color, size, op) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: op == null ? 1 : op })); s.scale.set(size, size, 1); return s; };

/* ════════════════════ no glare: every glow fades out as the camera comes close ════════════════════ */
// lamp halos, the city's lamp points, signal and headlight glows were full brightness right up to the lens,
// so walking past a lamp flooded the screen white. Now each additive glow fades over the last few metres.
const Glow = {
  done: new WeakSet(),
  patch(m) {
    if (!m || this.done.has(m) || m.blending !== THREE.AdditiveBlending || (m.userData && m.userData.noFade)) return; this.done.add(m);
    if (!(m.isSpriteMaterial || m.isPointsMaterial || m.isMeshBasicMaterial)) return;
    const prev = m.onBeforeCompile, key = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : null;
    m.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vGlowD;').replace('#include <fog_vertex>', 'vGlowD = -mvPosition.z;\n#include <fog_vertex>');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlowD;').replace('#include <fog_fragment>', 'gl_FragColor.a *= smoothstep(2.2, 9.0, vGlowD);\n#include <fog_fragment>'); };
    m.customProgramCacheKey = () => (key ? key() : '') + '|glowfade'; m.needsUpdate = true;
  },
  sweep() { C.scene.traverse((o) => { const m = o.material; if (!m) return; if (Array.isArray(m)) m.forEach((x) => this.patch(x)); else this.patch(m); }); },
};

/* ════════════════════ headlights on your car ════════════════════ */
const Head = {
  build() {
    const my = C.TOWN.myCar; if (!my) return; const v = my.v, g = v.g, Lh = v.L / 2, Wh = v.W / 2; this.v = v;
    const lens = (col, sz) => { const s = glowSprite(col, sz, 0); g.add(s); return s; };
    this.heads = [-1, 1].map((sd) => { const s = lens(0xfff4dc, 0.7); s.position.set(sd * Wh * 0.62, 0.72, Lh + 0.05); return s; });
    this.tails = [-1, 1].map((sd) => { const s = lens(0xff2a1a, 0.45); s.position.set(sd * Wh * 0.66, 0.82, -Lh - 0.05); return s; });
    // the pool of light on the road ahead
    const W = 128, H = 256, [cv, x] = C.mkCanvas(W, H), im = x.createImageData(W, H), sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const u = (i + 0.5) / W * 2 - 1, d = 1 - (j + 0.5) / H, lobe = (c) => { const w = 0.16 + d * 0.42; return Math.exp(-(((u - c) / w) ** 2)); }, a = (lobe(-0.2 - d * 0.1) + lobe(0.2 + d * 0.1)) * 0.62 * sm(0, 0.1, d) * Math.pow(1 - d, 1.5) * sm(1, 0.62, Math.abs(u)), k = (j * W + i) * 4; im.data[k] = 255; im.data[k + 1] = 243; im.data[k + 2] = 218; im.data[k + 3] = clamp(a, 0, 1) * 255; }
    x.putImageData(im, 0, 0);   // two lamps' worth of light, soft on every side and thinning out down the road
    const bm = new THREE.MeshBasicMaterial({ map: C.canvasTex(cv), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3 }); bm.userData.noFade = true;
    this.beam = new THREE.Mesh(new THREE.PlaneGeometry(9, 19), bm); this.beam.rotation.x = -PI / 2; this.beam.position.set(0, 0.06, Lh + 9.3); g.add(this.beam);
    if (!MOBILE) { this.spot = new THREE.SpotLight(0xfff1d6, 0, 48, 0.55, 0.65, 1.3); this.spot.position.set(0, 0.9, Lh); this.spot.target.position.set(0, 0, Lh + 20); g.add(this.spot, this.spot.target); }
    this.k = 0;
  },
  step(dt) {
    if (!this.v) return; const driving = !!(C.ride && C.ride.car), want = driving && (dark() > 0.35 || wet() > 0.35) ? 1 : 0; this.k += (want - this.k) * Math.min(1, dt * 4);
    const k = this.k; this.heads.forEach((s) => { s.material.opacity = k; }); this.tails.forEach((s) => { s.material.opacity = Math.max(k * 0.8, driving && C.keys && (C.keys.ArrowDown || C.keys.KeyS) ? 1 : 0); }); this.beam.material.opacity = 0.6 * k; if (this.spot) this.spot.intensity = 2.4 * k;
  },
};

/* ════════════════════ rain: puddles on the streets, wipers on your car ════════════════════ */
const Rain = {
  build() {
    seed = 2024; const MP = TM.MAP, spots = [];
    MP.STREETS_Z.forEach(([a, b]) => { const r = MP.ZRANGE(a); for (let i = 0; i < 9; i++) spots.push([RR(r[0] + 4, r[1] - 4), RR(a + 1.5, b - 1.5)]); });
    MP.STREETS_X.forEach(([a, b]) => { const r = MP.XRANGE(a); for (let i = 0; i < 12; i++) spots.push([RR(a + 1.5, b - 1.5), RR(r[0] + 4, r[1] - 4)]); });
    for (let i = 0; i < 26; i++) spots.push([RR(-78, 78), RP([-56, -64, -116, -124]) + RR(-2, 2)]);
    const m = envMat(new THREE.MeshStandardMaterial({ color: 0x1a1c20, metalness: 0.7, roughness: 0.04, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    const im = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 18), m, spots.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    spots.forEach(([x, z], i) => im.setMatrixAt(i, M.compose(v.set(x, deckY(x, z) + 0.03, z), q.setFromEuler(e.set(-PI / 2, 0, R() * PI)), sc.set(RR(0.6, 2.2), RR(0.4, 1.3), 1)))); im.visible = false; im.receiveShadow = true; C.scene.add(im); this.p = im;
    // wipers: two blades at the foot of your car's windscreen
    const my = C.TOWN.myCar; if (!my) return; const g = my.v.g, bb = new THREE.Box3().setFromObject(g), H = bb.max.y - bb.min.y, Lh = my.v.L / 2, Wd = my.v.W;
    this.wipers = [-1, 1].map((sd) => { const piv = new THREE.Group(); piv.position.set(sd * Wd * 0.22 - Wd * 0.08, H * 0.6, Lh * 0.32); const blade = new THREE.Mesh(new THREE.BoxGeometry(Wd * 0.38, 0.025, 0.03), std({ vertexColors: false, color: 0x111111 })); blade.position.x = Wd * 0.19; piv.add(blade); piv.rotation.z = 0; piv.rotation.x = -0.6; g.add(piv); return piv; }); this.ph = 0;
  },
  step(dt) {
    const w = wet(); if (this.p) { this.p.visible = w > 0.05; this.p.material.opacity = Math.min(0.85, w); }
    if (!this.wipers) return; const on = w > 0.25 && C.ride && C.ride.car; this.ph = on ? this.ph + dt * 2.6 : Math.max(0, this.ph - dt * 3) % (PI * 2); const a = on ? (1 - Math.cos(this.ph)) * 0.55 : 0; this.wipers.forEach((p, i) => { p.rotation.y = a * (i ? 1 : 1); });
  },
};

/* ════════════════════ sounds of the street ════════════════════ */
const Snd = {
  on: false,
  ctx() { return C.actx || window.__townActx || null; },
  start() {
    if (this.on) return; const a = this.ctx(); if (!a) return; this.on = true; this.a = a; this.m = a.createGain(); this.m.gain.value = 0; this.m.connect(a.destination);
    const noise = (brown) => { const n = a.sampleRate * 3, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (brown) { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.5; } else d[i] = w; } const s = a.createBufferSource(); s.buffer = b; s.loop = true; s.start(); return s; };
    const chain = (brown, type, f, q) => { const s = noise(brown), fl = a.createBiquadFilter(), g = a.createGain(); fl.type = type; fl.frequency.value = f; fl.Q.value = q || 0.7; g.gain.value = 0; s.connect(fl).connect(g).connect(this.m); return g; };
    this.src = { city: chain(true, 'lowpass', 260), crowd: chain(false, 'bandpass', 700, 0.6), water: chain(false, 'highpass', 1400), murmur: chain(false, 'bandpass', 420, 1.2), engine: chain(true, 'lowpass', 120) };
    const o = a.createOscillator(), lfo = a.createOscillator(), lg = a.createGain(), g = a.createGain(); o.type = 'triangle'; o.frequency.value = 820; lfo.frequency.value = 0.7; lg.gain.value = 230; lfo.connect(lg).connect(o.frequency); g.gain.value = 0; o.connect(g).connect(this.m); o.start(); lfo.start(); this.src.siren = g;
    this.t = { horn: 0, beep: 0, chime: 0, bird: 0 };
  },
  set(k, v, dt) { const g = this.src && this.src[k]; if (!g) return; g.gain.value += (v - g.gain.value) * Math.min(1, dt * 2); },
  tone(f, d, v, type, at) { if (!this.on) return; const a = this.a, o = a.createOscillator(), g = a.createGain(), t = a.currentTime + (at || 0); o.type = type || 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(this.m); o.start(t); o.stop(t + d + 0.05); },
  hiss(d, v) { if (!this.on) return; const a = this.a, n = a.sampleRate * d, b = a.createBuffer(1, n, a.sampleRate), x = b.getChannelData(0); for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * (1 - i / n); const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = b; f.type = 'highpass'; f.frequency.value = 2500; g.gain.value = v; s.connect(f).connect(g).connect(this.m); s.start(); },
  horn() { this.tone(392, 0.32, 0.05, 'square'); this.tone(494, 0.32, 0.04, 'square'); },
  chime() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.9, 0.06, 'sine', i * 0.38)); },
  chirp() { if (!this.on) return; const a = this.a, n = 2 + Math.floor(Math.random() * 4), f0 = rnd(2600, 4200); for (let i = 0; i < n; i++) { const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + i * 0.11; o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f0 * rnd(1.2, 1.6), t + 0.06); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.018, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08); o.connect(g).connect(this.m); o.start(t); o.stop(t + 0.1); } },
  step(dt, now) {
    if (!this.on) { if (this.ctx()) this.start(); return; }
    const want = C.prefs && C.prefs.music && !document.hidden ? 1 : 0; this.m.gain.value += (want * (window.TOWN_UNDER ? 0.07 : 0.9) - this.m.gain.value) * Math.min(1, dt * 1.5);
    const P = C.player, out = P.out && !(C.KIT && C.KIT.inShop) ? 1 : 0, inCity = P.x > -110 && P.x < 116 && P.z < -205 && P.z > -760 ? 1 : 0, dens = TM && TM.trafficDensity ? TM.trafficDensity() : 0.5;
    this.set('city', out * inCity * (0.05 + 0.08 * dens) * (1 + 0.6 * wet()), dt);
    let sd = 1e9; Emerg.units.forEach((u) => { if (u.siren) sd = Math.min(sd, Math.hypot(u.car.x - P.x, u.car.z - P.z)); }); this.set('siren', clamp(1 - sd / 140, 0, 1) * 0.05 * (out ? 1 : 0.4), dt);
    this.set('water', Wash.on ? 0.12 : 0, dt); this.set('crowd', (L.crowd || 0) * out, dt); this.set('murmur', (L.murmur || 0) * out, dt);
    this.set('engine', C.ride && (C.ride.bus || C.ride.taxi || C.ride.ferry || C.ride.metro) ? 0.12 : 0, dt);
    if (!out || !want) return;
    if (inCity && now > this.t.horn) { this.t.horn = now + rnd(25000, 70000); if (dens > 0.4) this.horn(); }
    // the crossing beeps while the walk signal is green
    if (inCity && TM.phase && now > this.t.beep) { this.t.beep = now + 650; const near = (TM.lampSpots || []).length && Peds.nearCrossing(P.x, P.z); if (near) { const ph = TM.phase(); if (ph.ns === 'r' || ph.ew === 'r') this.tone(2600, 0.06, 0.02, 'sine'); } }
    const hr = hour(), green = Math.hypot(P.x - 37, P.z + 567) < 60 || Math.hypot(P.x - 37, P.z + 337) < 45 || Math.hypot(P.x, P.z + 40) < 70; if (green && hr > 5.5 && hr < 20 && wet() < 0.3 && now > this.t.bird) { this.t.bird = now + rnd(1800, 6500); this.chirp(); }
    if (Math.hypot(P.x - TM.checkIn.x, P.z - TM.checkIn.z) < 70 && now > this.t.chime) { this.t.chime = now + rnd(70000, 110000); this.chime(); setTimeout(() => C.toast('🔊  ' + Board.announce(), 5200), 1400); }
  },
};
L.Snd = Snd;

/* ════════════════════ people: one animated crowd, drawn in a single call ════════════════════ */
// every person is an instance of one body; a small vertex shader swings the legs (with knees), the arms and the hips,
// and colours the skin, clothes and hair from per-person attributes. Two body shapes: trousers, and a dress.
const railStop = (x, z, dz) => { const Xs = window.TownRail && TownRail.xings; if (Xs && Math.abs(dz) > 0.7) for (const X of Xs) if (X.warn && X.z1 != null && Math.abs(x - X.x) < X.hw + 1) { const d = dz > 0 ? X.z1 - 2.6 - z : z - X.z2 - 2.6; if (d > -6 && d < 40) return d; } return Infinity; };   // vans and buses wait at the flashing lights
const railUp = (x, z) => { const Xs = window.TownRail && TownRail.xings; if (Xs) for (const X of Xs) if (X.z1 != null && Math.abs(x - X.x) < X.hw + 0.5 && z > X.z1 - 1.8 && z < X.z2 + 1.8) return 0.5 * (1 - Math.max(0, X.z1 - z, z - X.z2) / 1.8); return 0; };   // the level crossings are raised: walkers step up over them
const People = {
  PER: MOBILE ? 150 : 200, list: [], meshes: [],
  body(dress) {
    const parts = [], add = (g, part, limb, x, y, z, rx, rz, sx, sy, sz) => { g = g.index ? g.toNonIndexed() : g; g.rotateX(rx || 0); g.rotateZ(rz || 0); g.scale(sx || 1, sy || 1, sz || 1); g.translate(x, y, z); const n = g.attributes.position.count; g.setAttribute('aPart', new THREE.BufferAttribute(new Float32Array(n).fill(part), 1)); g.setAttribute('aLimb', new THREE.BufferAttribute(new Float32Array(n).fill(limb), 1)); g.deleteAttribute('uv'); parts.push(g); };
    const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg || 9);
    // torso: waist, chest, shoulders; then the neck and head with hair
    add(lathe([[0.125, 0], [0.135, 0.1], [0.155, 0.26], [0.165, 0.38], [0.15, 0.46], [0.08, 0.52], [0.045, 0.54]]), 1, 0, 0, 0.94, 0, 0, 0, 1, 1, 0.68);
    add(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 6), 0, 0, 0, 1.5, 0.005);
    add(new THREE.SphereGeometry(0.105, 10, 8), 0, 0, 0, 1.63, 0.01, 0, 0, 0.95, 1.12, 1.02);
    add(new THREE.SphereGeometry(0.112, 10, 6, 0, PI * 2, 0, PI * 0.55), 3, 0, 0, 1.655, -0.006, -0.2, 0, 1, 1.05, 1.05);
    add(new THREE.SphereGeometry(0.02, 4, 3), 0, 0, 0, 1.63, 0.105);   // nose
    if (dress) { add(lathe([[0.13, 0.62], [0.19, 0.3], [0.25, 0]], 10), 1, 0, 0, 0.36, 0); add(new THREE.SphereGeometry(0.11, 8, 5, 0, PI * 2, 0, PI * 0.5), 3, 0, 0, 1.56, -0.08, 0.5, 0, 1, 1.6, 0.8); }
    else add(new THREE.CylinderGeometry(0.15, 0.14, 0.18, 9), 2, 0, 0, 0.9, 0, 0, 0, 1, 1, 0.75);
    // legs: thigh (hip pivot) and shin + shoe (knee pivot)
    [-1, 1].forEach((s) => { const up = s < 0 ? 1 : 2, lo = s < 0 ? 5 : 6, pt = dress ? 0 : 2;
      add(new THREE.CylinderGeometry(0.07, 0.058, 0.44, 7), pt, up, s * 0.085, 0.7, 0); add(new THREE.CylinderGeometry(0.055, 0.042, 0.42, 7), pt, lo, s * 0.085, 0.27, 0);
      add(new THREE.BoxGeometry(0.095, 0.07, 0.25), 4, lo, s * 0.085, 0.035, 0.05);
      // arms: upper and forearm in one, a slight bend at the elbow, and a hand
      const arm = s < 0 ? 3 : 4; add(new THREE.SphereGeometry(0.064, 7, 5), 1, arm, s * 0.182, 1.405, 0, 0, 0, 1.05, 0.95, 0.95); add(new THREE.CylinderGeometry(0.05, 0.043, 0.3, 6), 1, arm, s * 0.205, 1.27, 0, 0, s * 0.06);
      add(new THREE.CylinderGeometry(0.041, 0.034, 0.27, 6), 0, arm, s * 0.215, 0.99, 0.03, -0.12, s * 0.04); add(new THREE.SphereGeometry(0.042, 6, 4), 0, arm, s * 0.218, 0.83, 0.05, 0, 0, 0.8, 1.15, 1); });
    let n = 0; parts.forEach((g) => { n += g.attributes.position.count; }); const P = new Float32Array(n * 3), N = new Float32Array(n * 3), A = new Float32Array(n), B = new Float32Array(n); let o = 0;
    parts.forEach((g) => { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); A.set(g.attributes.aPart.array, o); B.set(g.attributes.aLimb.array, o); o += g.attributes.position.count; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('aPart', new THREE.BufferAttribute(A, 1)); g.setAttribute('aLimb', new THREE.BufferAttribute(B, 1)); g.computeBoundingSphere(); return g;
  },
  material() {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0 });
    m.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute float aPart; attribute float aLimb; attribute vec4 iAnim; attribute vec3 iShirt; attribute vec3 iPants; attribute vec3 iSkin; attribute vec3 iHair; attribute float iLit; varying vec3 vPCol; varying float vLit;
vec3 rotXp(vec3 p, float py, float pz, float a) { p.y -= py; p.z -= pz; float c = cos(a), s = sin(a); p = vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); p.y += py; p.z += pz; return p; }
vec3 rotXn(vec3 n, float a) { float c = cos(a), s = sin(a); return vec3(n.x, c * n.y - s * n.z, s * n.y + c * n.z); }
float limbA(float L, float ph, float am, float arm) { float sw = sin(ph) * 0.52 * am; if (L < 0.5) return 0.0; if (L < 1.5 || (L > 4.5 && L < 5.5)) return sw; if (L < 2.5 || L > 5.5) return -sw; if (L < 3.5) return -sw * arm; return sw * arm; }`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = rotXn(objectNormal, iAnim.z > 0.5 ? (aLimb < 0.5 || aLimb > 4.5 ? 0.0 : aLimb < 2.5 ? -1.42 : -0.72) : limbA(aLimb, iAnim.x, iAnim.y, iAnim.w));')
        .replace('#include <begin_vertex>', `vec3 transformed = position; float ph = iAnim.x, am = iAnim.y;
  if (aLimb > 4.5) { float kb = (aLimb < 5.5 ? max(0.0, -cos(ph)) : max(0.0, cos(ph))) * 1.0 * am + iAnim.z; transformed = rotXp(transformed, 0.48, 0.0, kb); }
  if (aLimb > 0.5) { float a = limbA(aLimb, ph, am, iAnim.w); float py = (aLimb > 2.5 && aLimb < 4.5) ? 1.42 : 0.92; if (aLimb > 2.5 && aLimb < 4.5 && iAnim.z > 0.5) a = -0.72; else if (iAnim.z > 0.5) a = -1.42; transformed = rotXp(transformed, py, 0.0, a); }
  if (iAnim.z > 0.5 && aLimb < 0.5 && aPart > 0.5 && aPart < 1.5 && position.y < 0.98) { float dk = 0.98 - position.y; transformed.y = 0.98 - dk * 0.3; transformed.z += dk * 0.72; }   // a skirt lies over the knees
  transformed.y += abs(cos(ph)) * 0.028 * am;
  vLit = iLit;
  vPCol = aPart < 0.5 ? iSkin : aPart < 1.5 ? iShirt : aPart < 2.5 ? iPants : aPart < 3.5 ? iHair : vec3(0.07, 0.065, 0.07);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPCol; varying float vLit;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= vPCol;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vLit;');
    };
    m.customProgramCacheKey = () => 'life-people'; return m;
  },
  build() {
    const mat = this.material(); this.M = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1); this.c = new THREE.Color();
    this.SK = [0xf1d0b5, 0xe2b896, 0xc8956c, 0xa06b47, 0x7a4b30, 0x5c3a26]; this.HA = [0x1a1410, 0x2a1a10, 0x4a3020, 0x7a5030, 0xc8a060, 0x9a9a9a, 0x3a2a20];
    this.SH = [0x2b3a55, 0x8a2b2b, 0xe8e4da, 0x3f6f4f, 0x1c1c22, 0x6a5a8a, 0xc8a060, 0x4a7fa8, 0xb85c38, 0x9aa3ad, 0xd9b8c4, 0x5a3a2a]; this.PA = [0x23283a, 0x2e2e32, 0x4a4036, 0x6a6458, 0x2c3e5a, 0x7a6a58, 0x1e1e22];
    [false, true].forEach((dress) => {
      const n = this.PER * 3, geo = this.body(dress), im = new THREE.InstancedMesh(geo, mat, n);   /* room for everyone in every district; only the nearest PER are drawn */ im.frustumCulled = false; im.userData.noSnow = true; im.castShadow = !MOBILE; im.count = 0;
      const at = (k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; }; const A = { iAnim: at(4), iShirt: at(3), iPants: at(3), iSkin: at(3), iHair: at(3), iLit: at(1) };
      Object.keys(A).forEach((k) => geo.setAttribute(k, A[k])); C.scene.add(im); this.meshes.push({ im, A, n, used: 0 });
    });
    // umbrellas for when it rains
    const ug = merge([[new THREE.ConeGeometry(0.62, 0.24, 8, 1, true), 0xffffff, 0, 0.12, 0], [new THREE.CylinderGeometry(0.012, 0.012, 0.8, 5), 0x333333, 0, -0.28, 0], [new THREE.TorusGeometry(0.04, 0.01, 4, 8, PI), 0x3a2a20, 0.04, -0.68, 0, 0, 0, 0]]);
    this.umb = new THREE.InstancedMesh(ug, std({ side: THREE.DoubleSide, roughness: 0.6 }), 160); this.umb.frustumCulled = false; this.umb.count = 0; C.scene.add(this.umb);
    const uc = [0x1a1a1e, 0x22304a, 0x7a1e22, 0x2a4a3a, 0x5a4a6a, 0xd8c8a0]; for (let i = 0; i < 160; i++) this.umb.setColorAt(i, this.c.set(uc[i % uc.length])); this.umb.instanceColor.needsUpdate = true;
  },
  // anyone can add a person: { x, z, h, y, speed (m/s), dress, sit, run, s (scale), cols: { shirt, pants, skin, hair }, lit (glow indoors), hidden, update(dt) }
  add(p) {
    const mi = p.dress ? 1 : 0, m = this.meshes[mi]; if (!m || m.used >= m.n) return null; m.used++; p.mi = mi; p.ph = p.ph == null ? Math.random() * 6.28 : p.ph; p.y = p.y || 0; p.speed = p.speed || 0; p.h = p.h || 0;
    const c = this.c, k = p.cols || {}; p.col = [c.set(k.shirt != null ? k.shirt : RP(this.SH)).toArray(), c.set(k.pants != null ? k.pants : p.dress ? RP([0x6a2a3a, 0x2a3a5a, 0x3a5a3a, 0xc8a8a0, 0x1c1c22, 0x8a6a4a]) : RP(this.PA)).toArray(), c.set(k.skin != null ? k.skin : RP(this.SK)).toArray(), c.set(k.hair != null ? k.hair : RP(this.HA)).toArray()];
    this.list.push(p); return p;
  },
  remove(p) { const i = this.list.indexOf(p); if (i >= 0) { this.list.splice(i, 1); this.meshes[p.mi].used--; } },
  // only the people near enough to see are drawn: they are packed to the front of each batch every frame
  step(dt) {
    const cam = C.camera.position, rain = wet() > 0.3, umb = this.umb; let ui = 0; const cnt = [0, 0], TPf = window.TownPerf, low = !!(TPf && TPf.lowCrowds()), cap = TPf && TPf.lite ? Math.floor(this.PER * 0.3) : low ? Math.floor(this.PER * 0.55) : this.PER, R2 = TPf && TPf.high ? 0 : (low ? 115 : MOBILE ? 150 : 230) ** 2;
    for (const p of this.list) {
      if (p.update) p.update(dt);
      if (p.hidden) continue; p.up = (p.y || 0) < 0.05 ? railUp(p.x, p.z) : 0; if (p.real) continue; const dx = p.x - cam.x, dz = p.z - cam.z, dy = (p.y || 0) - cam.y; if (dx * dx + dz * dz + dy * dy > R2 || cnt[p.mi] >= cap) continue;
      const m = this.meshes[p.mi], i = cnt[p.mi]++, A = m.A;
      const sp = p.speed || 0; p.ph += dt * (sp > 0.05 ? (p.run ? 7.5 : 5.2) * Math.min(1.6, sp / (p.run ? 3 : 1.3)) : 0);
      const am = p.sit ? 0 : clamp(sp / (p.run ? 2.6 : 1.25), 0, p.run ? 1.6 : 1.05) * (p.dress ? 0.55 : 1);   /* a skirt takes shorter steps */
      A.iAnim.setXYZW(i, p.ph, am, p.sit ? 1.45 : 0, p.run ? 1.3 : 0.9); A.iShirt.setXYZ(i, p.col[0][0], p.col[0][1], p.col[0][2]); A.iPants.setXYZ(i, p.col[1][0], p.col[1][1], p.col[1][2]); A.iSkin.setXYZ(i, p.col[2][0], p.col[2][1], p.col[2][2]); A.iHair.setXYZ(i, p.col[3][0], p.col[3][1], p.col[3][2]); A.iLit.setX(i, p.lit || 0);
      this.M.compose(this.v.set(p.x, p.y + p.up + (p.sit ? -0.42 : 0) + (p.sitY || 0), p.z), this.q.setFromEuler(this.e.set(0, p.h || 0, 0)), this.one.setScalar(p.s || 1)); m.im.setMatrixAt(i, this.M);
      if (rain && !p.sit && !p.noUmb && !p.lit && ui < 160 && (i % 5) !== 0) { this.M.compose(this.v.set(p.x + Math.sin(p.h) * 0.12, p.y + 2.02 * (p.s || 1), p.z + Math.cos(p.h) * 0.12), this.q, this.one.setScalar(1)); umb.setMatrixAt(ui++, this.M); }
    }
    this.meshes.forEach((m, k) => { m.im.count = cnt[k]; if (!cnt[k]) return; m.im.instanceMatrix.needsUpdate = true; Object.values(m.A).forEach((a) => { a.needsUpdate = true; }); }); umb.count = ui; umb.instanceMatrix.needsUpdate = true;
  },
};
L.People = People;

/* ── pedestrians: round the city blocks on the pavements, crossing at the zebras when the lights say walk ── */
const Peds = {
  build() {
    const MP = TM.MAP, SW = MP.SW, rows = MP.BLOCKS_Z.map((z) => z.slice()).concat([[-610, -524]]), cols = MP.BLOCKS_X;
    this.blocks = []; cols.forEach((bx, i) => rows.forEach((bz, j) => { const ins = 1.9; this.blocks.push({ i, j, x0: bx[0] + ins, x1: bx[1] - ins, z0: bz[0] + ins, z1: bz[1] - ins }); }));
    this.blocks.forEach((b) => { b.w = b.x1 - b.x0; b.d = b.z1 - b.z0; b.per = 2 * (b.w + b.d); });
    this.find = (i, j) => this.blocks.find((b) => b.i === i && b.j === j);
    seed = 99; this.walkers = [];
    const n = MOBILE ? 50 : 76;
    for (let k = 0; k < n; k++) { const b = RP(this.blocks), p = People.add({ x: 0, z: 0, h: 0, dress: R() < 0.45, s: RR(0.92, 1.06), b, sPos: R() * b.per, dir: R() < 0.5 ? 1 : -1, lat: RR(-0.5, 0.6), vmax: RR(1.05, 1.5), rank: R(), state: 'walk' }); if (p) { p.update = (dt) => this.walk(p, dt); this.walkers.push(p); } }
  },
  at(b, s, out) { s = ((s % b.per) + b.per) % b.per; if (s < b.w) { out.x = b.x0 + s; out.z = b.z0; out.side = 0; } else if (s < b.w + b.d) { out.x = b.x1; out.z = b.z0 + (s - b.w); out.side = 1; } else if (s < 2 * b.w + b.d) { out.x = b.x1 - (s - b.w - b.d); out.z = b.z1; out.side = 2; } else { out.x = b.x0; out.z = b.z1 - (s - 2 * b.w - b.d); out.side = 3; } return out; },
  corners(b) { return [0, b.w, b.w + b.d, 2 * b.w + b.d]; },
  nearCrossing(x, z) { const MP = TM.MAP; for (const [a, b] of MP.STREETS_X) for (const [za, zb] of MP.STREETS_Z) { if (x > a - 4 && x < b + 4 && ((z > za - 5 && z < za) || (z > zb && z < zb + 5))) return true; } return false; },
  density() { const h = hour(), d = h < 6 ? 0.12 : h < 8 ? 0.45 : h < 18 ? 0.85 : h < 21 ? 0.7 : h < 23 ? 0.4 : 0.2; return Math.min(1, d * (weekend() ? 1.1 : 1) * (wet() > 0.5 ? 0.75 : 1)); },
  walk(p, dt) {
    if (p.rank > this.dens) { p.hidden = true; p.speed = 0; return; } p.hidden = false;
    const b = p.b, tmp = this._t || (this._t = {});
    if (p.state === 'cross') {   // walking straight across a street
      const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz); if (d < 0.3) { p.b = p.nb; p.sPos = p.ns; p.state = 'walk'; return; }
      const v = p.vmax * 1.15; p.x += dx / d * v * dt; p.z += dz / d * v * dt; p.h = Math.atan2(dx, dz); p.speed = v; return;
    }
    if (p.state === 'wait') { p.speed = 0; p.wait -= dt; const ph = TM.phase(); const ok = p.crossAxis === 'x' ? ph.ns === 'r' : ph.ew === 'r'; if (ok && p.wait < 0) { p.state = 'cross'; } return; }
    // keep clear of you
    const P = C.player, ddx = P.x - p.x, ddz = P.z - p.z, near = ddx * ddx + ddz * ddz < 1.2 && (ddx * Math.sin(p.h) + ddz * Math.cos(p.h)) > 0;
    const v = near ? 0 : p.vmax; p.speed += (v - p.speed) * Math.min(1, dt * 4);
    const s0 = p.sPos; p.sPos += p.dir * p.speed * dt;
    // reaching a corner: carry on round, or cross to the next block
    const cs = this.corners(b); for (let k = 0; k < 4; k++) { const c = cs[k]; const crossed = p.dir > 0 ? (s0 < c && p.sPos >= c) || (k === 0 && s0 > b.per - 1 && p.sPos >= b.per) : (s0 > c && p.sPos <= c) || (k === 0 && s0 < 1 && p.sPos < 0);
      if (!crossed || Math.random() > 0.35) continue;
      const cx = k === 0 || k === 3 ? b.x0 : b.x1, cz = k === 0 || k === 1 ? b.z0 : b.z1, opts = [];
      const ni = b.i + (cx === b.x0 ? -1 : 1), nj = b.j + (cz === b.z0 ? -1 : 1), nb1 = this.find(ni, b.j), nb2 = this.find(b.i, nj);
      if (nb1) opts.push({ nb: nb1, tx: cx === b.x0 ? nb1.x1 : nb1.x0, tz: cz, axis: 'x' }); if (nb2) opts.push({ nb: nb2, tx: cx, tz: cz === b.z0 ? nb2.z1 : nb2.z0, axis: 'z' });
      if (!opts.length) break; const o = pick(opts); const tc = this.corners(o.nb), tx = o.tx, tz = o.tz; let ns = 0; tc.forEach((cc) => { this.at(o.nb, cc + 0.01, tmp); if (Math.abs(tmp.x - tx) < 0.5 && Math.abs(tmp.z - tz) < 0.5) ns = cc; });
      p.state = 'wait'; p.wait = rnd(0.3, 1.5); p.nb = o.nb; p.ns = ns; p.tx = tx; p.tz = tz; p.crossAxis = o.axis; this.at(b, c, tmp); p.x = tmp.x; p.z = tmp.z; p.h = Math.atan2(tx - p.x, tz - p.z); return;
    }
    this.at(b, p.sPos, tmp); const side = tmp.side, nx = side === 0 ? 0 : side === 1 ? 1 : side === 2 ? 0 : -1, nz = side === 0 ? -1 : side === 1 ? 0 : side === 2 ? 1 : 0;
    p.x = tmp.x + nx * p.lat; p.z = tmp.z + nz * p.lat; const fx = side === 0 ? 1 : side === 2 ? -1 : 0, fz = side === 1 ? 1 : side === 3 ? -1 : 0; p.h = Math.atan2(fx * p.dir, fz * p.dir);
  },
  step() { this.dens = this.density(); },
};
L.Peds = Peds;

/* ════════════════════ vehicles: models ════════════════════ */
function livery(text, o) { return textTex(text, Object.assign({ w: 512, h: 96, size: 46, bg: 'rgba(0,0,0,0)' }, o)); }
function decal(map, w, h, x, y, z, ry) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(x, y, z); m.rotation.y = ry || 0; return m; }
function wheelSet(g, W, wr, zs) { const ws = []; const tyre = new THREE.CylinderGeometry(wr, wr, 0.3, 18); tyre.rotateZ(PI / 2); const rim = new THREE.CylinderGeometry(wr * 0.6, wr * 0.6, 0.32, 12); rim.rotateZ(PI / 2); const m = std({ vertexColors: false, color: 0x141416, roughness: 0.9 }), rm = std({ vertexColors: false, color: 0xb4b8bc, metalness: 0.8, roughness: 0.3 });
  zs.forEach((z) => [-1, 1].forEach((s) => { const w = new THREE.Group(); w.add(new THREE.Mesh(tyre, m), new THREE.Mesh(rim, rm)); w.position.set(s * (W / 2 - 0.15), wr, z); g.add(w); ws.push(w); })); return ws; }
// the back of a big vehicle, the side you follow in traffic: doors or an engine cover, lamps, plate, bumper, reflectors
let PLATE_N = 0; function plateTex() { const L = 'ABCDEFGHJKLMNPRSTUVWXYZ', k = PLATE_N++; return textTex(['OLU ' + (10 + (k * 37) % 90) + ' ' + L[(k * 7) % 23] + L[(k * 11 + 3) % 23]], { w: 256, h: 64, bg: '#f2c81a', fg: '#141414', size: 42, weight: 800 }); }
function tail(g, body, W, o) {
  o = o || {}; g.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(body), z = b.min.z - 0.015, y0 = b.min.y, H = b.max.y - b.min.y, ps = [], dk = 0x1b1d20, box = (x, y, w, h, d, c, zz) => ps.push([new THREE.BoxGeometry(w, h, d), c, x, y, z - (zz || 0)]);
  box(0, y0 + 0.1, W - 0.12, 0.2, 0.14, 0x2a2d31, 0.05);   // bumper
  [-1, 1].forEach((s) => { const x = s * (W / 2 - 0.22); box(x, y0 + 0.5, 0.2, 0.52, 0.04, dk); });
  if (o.doors) { box(0, y0 + H * 0.54, 0.025, H * 0.78, 0.03, dk); [-1, 1].forEach((s) => { box(s * (W / 2 - 0.09), y0 + H * 0.54, 0.02, H * 0.78, 0.03, dk); [0.25, 0.55, 0.85].forEach((t) => box(s * (W / 2 - 0.09), y0 + H * t, 0.09, 0.1, 0.05, 0x8a8e94)); box(s * 0.12, y0 + H * 0.45, 0.05, 0.36, 0.05, 0xb8bcc0, 0.02); }); box(0, y0 + H * 0.93, W * 0.78, 0.02, 0.03, dk); }
  if (o.engine) { for (let i = 0; i < 6; i++) box(0, y0 + 0.42 + i * 0.09, W * 0.52, 0.035, 0.03, dk); box(0, y0 + 0.3, W * 0.56, 0.02, 0.03, dk); box(0, y0 + 0.98, W * 0.56, 0.02, 0.03, dk); }
  if (o.shutter) { for (let i = 0; i < 13; i++) box(0, y0 + 0.62 + i * 0.105, W * 0.56, 0.085, 0.03, i % 2 ? 0xc4c8cc : 0xb4b8bd); box(0, y0 + 0.56, W * 0.58, 0.05, 0.05, 0x8a8e94); }
  g.add(new THREE.Mesh(merge(ps), envMat(std({ metalness: 0.35, roughness: 0.45 }))));
  const li = []; [-1, 1].forEach((s) => { const x = s * (W / 2 - 0.22); li.push([new THREE.BoxGeometry(0.15, 0.2, 0.03), 0xc01414, x, y0 + 0.62, z - 0.02], [new THREE.BoxGeometry(0.15, 0.1, 0.03), 0xe88a1a, x, y0 + 0.45, z - 0.02], [new THREE.BoxGeometry(0.15, 0.08, 0.03), 0xe8e8e4, x, y0 + 0.33, z - 0.02], [new THREE.BoxGeometry(0.2, 0.05, 0.02), 0xc01414, s * (W / 2 - 0.34), y0 + H - 0.1, z - 0.01]); }); g.add(new THREE.Mesh(merge(li), new THREE.MeshBasicMaterial({ vertexColors: true })));
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.135), new THREE.MeshStandardMaterial({ map: plateTex(), roughness: 0.5 })); pl.position.set(0, y0 + 0.3, z - 0.03); pl.rotation.y = PI; g.add(pl);
  if (o.window) { const w = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.42, o.window), envMat(new THREE.MeshStandardMaterial({ color: 0x141c24, metalness: 0.85, roughness: 0.1 }))); w.position.set(0, b.max.y - o.window / 2 - 0.32, z - 0.004); w.rotation.y = PI; g.add(w); }
  if (o.text) g.add(decal(livery([o.text], { fg: o.fg || '#ffffff', size: o.size || 46, weight: 800 }), W * 0.7, W * 0.7 * 96 / 512, 0, y0 + H * (o.ty || 0.8), z - 0.012, PI));
}
const Models = {
  // the city bus: a low-floor single decker, livery, destination blind, doors that open, and an interior you can sit in
  bus(line) {
    const g = new THREE.Group(), W = 2.55, Lb = 12, H = 3.1, body = new THREE.Group(); g.add(body);
    const paint = envMat(std({ vertexColors: false, color: 0xc8302a, metalness: 0.45, roughness: 0.3 })), white = envMat(std({ vertexColors: false, color: 0xf2f0ea, metalness: 0.4, roughness: 0.35 })), glass = envMat(new THREE.MeshStandardMaterial({ color: 0x18222c, metalness: 0.9, roughness: 0.08, transparent: true, opacity: 0.55 }));
    const shell = rbox(W, H - 0.35, Lb, 0.32); shell.translate(0, 0.35 + (H - 0.35) / 2, 0); const sm = new THREE.Mesh(shell, paint); body.add(sm); sm.material.side = THREE.FrontSide;
    const roof = rbox(W - 0.1, 0.25, Lb - 0.6, 0.1); roof.translate(0, H + 0.08, -0.4); body.add(new THREE.Mesh(roof, white));
    // a white band, the glass all round, the windscreen
    [-1, 1].forEach((s) => { const band = new THREE.Mesh(new THREE.PlaneGeometry(Lb - 0.7, 1.2), glass); band.position.set(s * (W / 2 + 0.012), 2.1, -0.3); band.rotation.y = s * PI / 2; body.add(band); const st = new THREE.Mesh(new THREE.PlaneGeometry(Lb - 0.6, 0.18), white); st.position.set(s * (W / 2 + 0.014), 1.35, 0); st.rotation.y = s * PI / 2; body.add(st); });
    const ws = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.25, 1.9), glass); ws.position.set(0, 1.85, Lb / 2 + 0.012); body.add(ws); const rw = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.5, 0.9), glass); rw.position.set(0, 2.3, -Lb / 2 - 0.012); rw.rotation.y = PI; body.add(rw);
    // the destination blind (it changes at each stop)
    const blind = textTex(['1  Airport ↺'], { w: 512, h: 96, bg: '#0b0b0d', fg: '#ffb43a', size: 54, font: 'monospace' }); const bl = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.6, 0.34), new THREE.MeshBasicMaterial({ map: blind })); bl.position.set(0, H - 0.18, Lb / 2 + 0.02); body.add(bl); g.userData.blind = blind;
    [-1, 1].forEach((s) => body.add(decal(livery(['Metro Bus · Line ' + line], { fg: '#ffffff', size: 40 }), 4, 0.75, s * (W / 2 + 0.02), 0.95, -1.5, s * PI / 2)));
    // doors: front and middle, on the kerb side (right), sliding open
    const dm = envMat(new THREE.MeshStandardMaterial({ color: 0x20282e, metalness: 0.8, roughness: 0.2, transparent: true, opacity: 0.75 })); g.userData.doors = [];
    [Lb / 2 - 1.3, -0.6].forEach((z) => [-0.32, 0.32].forEach((o) => { const d = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 2.3), dm); d.position.set(W / 2 + 0.02, 1.5, z + o); d.rotation.y = PI / 2; d.userData.z0 = z + o; d.userData.dir = Math.sign(o); body.add(d); g.userData.doors.push(d); }));
    // lights
    const lm = new THREE.MeshBasicMaterial({ color: 0xfff6dd }), tm = new THREE.MeshBasicMaterial({ color: 0xb01010 });
    [-1, 1].forEach((s) => { const h = new THREE.Mesh(new THREE.CircleGeometry(0.12, 12), lm); h.position.set(s * (W / 2 - 0.3), 0.75, Lb / 2 + 0.02); body.add(h); const t = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.5), tm); t.position.set(s * (W / 2 - 0.25), 1.0, -Lb / 2 - 0.02); t.rotation.y = PI; body.add(t); });
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.35, 0.22), std({ vertexColors: false, color: 0x1a1a1c })); [-1, 1].forEach((s) => { const mm = mirror.clone(); mm.position.set(s * (W / 2 + 0.25), 2.4, Lb / 2 - 0.3); body.add(mm); });
    g.userData.wheels = wheelSet(g, W, 0.5, [Lb / 2 - 2.5, -Lb / 2 + 3]);
    // inside: floor, rows of seats, yellow grab poles, the driver
    const ins = []; ins.push([new THREE.BoxGeometry(W - 0.2, 0.05, Lb - 0.4), 0x3a3d42, 0, 0.42, 0]); ins.push([new THREE.BoxGeometry(W - 0.25, 0.04, Lb - 0.5), 0xdcdad4, 0, H - 0.12, 0]);
    for (let z = Lb / 2 - 3.2; z > -Lb / 2 + 0.8; z -= 0.92) [-1, 1].forEach((s) => { if (s > 0 && Math.abs(z + 0.6) < 0.9) return; ins.push([new THREE.BoxGeometry(0.9, 0.12, 0.45), 0x1d3e72, s * 0.72, 0.9, z], [new THREE.BoxGeometry(0.9, 0.55, 0.1), 0x1d3e72, s * 0.72, 1.2, z - 0.22], [new THREE.BoxGeometry(0.06, 0.45, 0.06), 0x777777, s * 0.72, 0.65, z]); });
    for (let z = Lb / 2 - 2.6; z > -Lb / 2 + 1; z -= 1.85) ins.push([new THREE.CylinderGeometry(0.02, 0.02, H - 0.5, 6), 0xe8c020, 0.2, (H + 0.4) / 2, z]);
    ins.push([new THREE.BoxGeometry(0.6, 0.6, 0.6), 0x222222, -0.75, 0.9, Lb / 2 - 1.0]);
    const inside = new THREE.Mesh(merge(ins), std({ roughness: 0.7 })); g.add(inside);
    tail(g, sm, W, { engine: true, window: 0.95, text: 'Line ' + line + ' · Airport', ty: 0.5, size: 40 });
    const drv = People.add({ x: 0, z: 0, h: 0, sit: true, noUmb: true }); g.userData.driver = drv;
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; } }); return { g, L: Lb, W, kind: 'bus', seat: new THREE.Vector3(1.05, 1.95, -1.6) };
  },
  // a saloon taxi with a roof sign
  taxi() {
    const g = new THREE.Group(), geo = TM.carShape ? TM.carShape('taxi') : new THREE.BoxGeometry(1.8, 1.4, 4.6), m = new THREE.Mesh(geo, envMat(carPaint(std({ metalness: 0.55, roughness: 0.28 })))); m.material.color = new THREE.Color(0xe9b80f); g.add(m);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.22, 0.3), new THREE.MeshBasicMaterial({ map: textTex(['TAXI'], { w: 256, h: 64, bg: '#fff3b0', fg: '#222', size: 44 }) })); sign.position.set(0, 1.62, -0.3); g.add(sign); g.userData.sign = sign;
    [-1, 1].forEach((s) => g.add(decal(livery(['Metro Cabs'], { fg: '#1a1a1a', size: 50 }), 1.6, 0.3, s * 0.93, 0.62, 0, s * PI / 2)));
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return { g, L: 4.8, W: 1.85, kind: 'taxi', seat: new THREE.Vector3(0.4, 1.12, -0.6) };
  },
  // emergency vehicles: red fire engine with a ladder, police saloon in battenburg, a box ambulance
  emergency(kind) {
    const g = new THREE.Group(), lights = [];
    const pm = (c, met) => envMat(std({ vertexColors: false, color: c, metalness: met == null ? 0.45 : met, roughness: 0.3 }));
    if (kind === 'police') {
      const geo = TM.carShape('car'), m = new THREE.Mesh(geo, envMat(carPaint(std({ metalness: 0.55, roughness: 0.28 })))); m.material.color = new THREE.Color(0xf4f4f2); g.add(m);
      const bat = (() => { const [cv, x] = C.mkCanvas(512, 64); for (let i = 0; i < 16; i++) { x.fillStyle = i % 2 ? '#1a3fa0' : '#f2d21a'; x.fillRect(i * 32, 0, 32, 64); } x.fillStyle = '#fff'; x.font = '800 40px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = 'rgba(20,40,120,.9)'; x.fillRect(150, 6, 212, 52); x.fillStyle = '#fff'; x.fillText('POLICE', 256, 34); return C.canvasTex(cv); })();
      [-1, 1].forEach((s) => g.add(decal(bat, 4.2, 0.36, s * 0.935, 0.62, 0, s * PI / 2)));
      const bar = new THREE.Mesh(rbox(1.1, 0.12, 0.28, 0.04), pm(0x222222)); bar.position.set(0, 1.5, -0.35); g.add(bar); [-1, 1].forEach((s) => { const l = glowSprite(s < 0 ? 0xff2020 : 0x2050ff, 1.4, 0); l.position.set(s * 0.35, 1.6, -0.35); g.add(l); lights.push(l); });
      g.userData.wheels = []; return { g, L: 4.8, W: 1.85, kind, lights };
    }
    if (kind === 'ambulance') {
      const cab = new THREE.Mesh(TM.carShape('suv'), envMat(carPaint(std({ metalness: 0.5, roughness: 0.3 })))); cab.material.color = new THREE.Color(0xf6f4ee); cab.scale.set(1.08, 1.05, 0.62); cab.position.z = 1.7; g.add(cab);
      const box = new THREE.Mesh(rbox(2.2, 2.3, 3.6, 0.15), pm(0xf6f4ee)); box.position.set(0, 1.55, -0.85); g.add(box); tail(g, box, 2.2, { doors: true, text: 'AMBULANCE', ty: 0.72, size: 58, fg: '#1a6a2a' });
      const bat = (() => { const [cv, x] = C.mkCanvas(512, 128); for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#2ea84a' : '#f2d21a'; x.fillRect(i * 64, j * 64, 64, 64); } return C.canvasTex(cv); })();
      [-1, 1].forEach((s) => { g.add(decal(bat, 3.5, 0.5, s * 1.105, 0.95, -0.85, s * PI / 2)); g.add(decal(livery(['AMBULANCE'], { fg: '#1a6a2a', size: 58, weight: 800 }), 3.2, 0.5, s * 1.106, 2.0, -0.85, s * PI / 2)); });
      g.add(decal(livery(['ECNALUBMA'], { fg: '#1a6a2a', size: 58, weight: 800 }), 1.6, 0.25, 0, 1.25, 3.05)); [-1, 1].forEach((s) => { const l = glowSprite(s < 0 ? 0x2050ff : 0x2050ff, 1.3, 0); l.position.set(s * 0.8, 2.85, 0.9); g.add(l); lights.push(l); });
      g.userData.wheels = wheelSet(g, 2.0, 0.4, [1.7, -1.6]); return { g, L: 5.8, W: 2.2, kind, lights };
    }
    // fire engine
    const red = pm(0xb01818), sil = pm(0xc8ccd0, 0.85);
    const cab = new THREE.Mesh(rbox(2.5, 2.5, 2.4, 0.22), red); cab.position.set(0, 1.65, 3.0); g.add(cab);
    const ws = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.0), envMat(new THREE.MeshStandardMaterial({ color: 0x1a2430, metalness: 0.9, roughness: 0.1 }))); ws.position.set(0, 2.2, 4.21); g.add(ws);
    const bodyM = new THREE.Mesh(rbox(2.5, 2.3, 5.2, 0.12), red); bodyM.position.set(0, 1.55, -0.85); g.add(bodyM); tail(g, bodyM, 2.5, { shutter: true, text: 'KEEP BACK', ty: 0.92, size: 50, fg: '#f2e23a' });
    for (let i = 0; i < 4; i++) [-1, 1].forEach((s) => { const lk = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.5), sil); lk.position.set(s * 1.26, 1.45, 0.95 - i * 1.25); lk.rotation.y = s * PI / 2; g.add(lk); });
    const stripe = (() => { const [cv, x] = C.mkCanvas(512, 64); x.fillStyle = '#f2f2f2'; x.fillRect(0, 18, 512, 28); x.fillStyle = '#f2d21a'; for (let i = 0; i < 16; i++) x.fillRect(i * 32 + (i % 2) * 16, 22, 14, 20); return C.canvasTex(cv); })();
    [-1, 1].forEach((s) => { g.add(decal(stripe, 7.6, 0.3, s * 1.27, 0.62, 0.3, s * PI / 2)); g.add(decal(livery(['FIRE & RESCUE'], { fg: '#f2f2f2', size: 44, weight: 800 }), 2.2, 0.4, s * 1.27, 2.35, 3.0, s * PI / 2)); });
    const lad = []; [-0.4, 0.4].forEach((x) => lad.push([new THREE.BoxGeometry(0.08, 0.1, 6.4), 0xd8dadc, x, 3.0, -0.6])); for (let z = -3.6; z < 2.6; z += 0.4) lad.push([new THREE.CylinderGeometry(0.025, 0.025, 0.8, 5), 0xd8dadc, 0, 3.0, z, 0, 0, PI / 2]); lad.push([new THREE.BoxGeometry(0.5, 0.35, 0.5), 0x9a9a9a, 0, 2.85, 1.9]);
    g.add(new THREE.Mesh(merge(lad), std({ metalness: 0.8, roughness: 0.3 }))); const bar = new THREE.Mesh(rbox(1.8, 0.14, 0.3, 0.05), pm(0x222222)); bar.position.set(0, 2.98, 3.4); g.add(bar);
    [-1, 1].forEach((s) => { const l = glowSprite(0x2050ff, 1.5, 0); l.position.set(s * 0.65, 3.1, 3.4); g.add(l); lights.push(l); });
    g.userData.wheels = wheelSet(g, 2.4, 0.52, [3.0, -1.8, -3.0]); g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return { g, L: 8.4, W: 2.5, kind, lights };
  },
  // a bin lorry, a parcel van, a post van
  truck(kind) {
    const g = new THREE.Group(), pm = (c) => envMat(std({ vertexColors: false, color: c, metalness: 0.4, roughness: 0.35 }));
    if (kind === 'bin') {
      const cab = new THREE.Mesh(rbox(2.5, 2.4, 2.2, 0.2), pm(0xf2f2ee)); cab.position.set(0, 1.6, 3.0); g.add(cab);
      const ws = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.0), envMat(new THREE.MeshStandardMaterial({ color: 0x1a2430, metalness: 0.9, roughness: 0.1 }))); ws.position.set(0, 2.15, 4.11); g.add(ws);
      const b = new THREE.Mesh(rbox(2.5, 2.8, 5.4, 0.3), pm(0x2f6d3a)); b.position.set(0, 1.9, -0.9); g.add(b); const hop = new THREE.Mesh(rbox(2.45, 2.0, 1.2, 0.2), pm(0x3a3d42)); hop.position.set(0, 1.4, -4.1); g.add(hop);
      [-1, 1].forEach((s) => g.add(decal(livery(['City Recycling ♻'], { fg: '#f4f4ee', size: 44 }), 3.6, 0.5, s * 1.26, 2.2, -0.9, s * PI / 2)));
      const bc = glowSprite(0xffa020, 1.0, 0); bc.position.set(0, 2.95, 3.4); g.add(bc); g.userData.wheels = wheelSet(g, 2.4, 0.5, [3.0, -1.6, -2.9]); return { g, L: 9, W: 2.5, kind, lights: [bc] };
    }
    const col = kind === 'post' ? 0xc8201e : 0xf2f2ee, cab = new THREE.Mesh(TM.carShape('suv'), envMat(carPaint(std({ metalness: 0.5, roughness: 0.3 })))); cab.material.color = new THREE.Color(col); cab.scale.set(1.05, 1.0, 0.55); cab.position.z = 1.45; g.add(cab);
    const box = new THREE.Mesh(rbox(2.05, 2.1, 3.0, 0.12), pm(col)); box.position.set(0, 1.45, -0.75); g.add(box); tail(g, box, 2.05, { doors: true, text: kind === 'post' ? '✉ Royal Post' : 'Parcel Express', ty: 0.74, size: 46, fg: kind === 'post' ? '#f2d21a' : '#1d3e72' });
    [-1, 1].forEach((s) => g.add(decal(livery([kind === 'post' ? '✉ Royal Post' : 'Parcel Express'], { fg: kind === 'post' ? '#f2d21a' : '#1d3e72', size: 50, weight: 800 }), 2.6, 0.5, s * 1.03, 1.5, -0.75, s * PI / 2)));
    g.userData.wheels = wheelSet(g, 1.95, 0.38, [1.5, -1.5]); g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); return { g, L: 5.4, W: 2.05, kind, lights: [] };
  },
};
L.Models = Models;

/* ════════════════════ driving along a path: lights, kerbs and anyone in the way ════════════════════ */
function roundPath(pts, r, closed) {   // replace each corner by a smooth arc
  const out = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i]; if (!closed && (i === 0 || i === n - 1)) { out.push(p); continue; }
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n], d1 = Math.hypot(p[0] - a[0], p[1] - a[1]), d2 = Math.hypot(b[0] - p[0], b[1] - p[1]); const rr = Math.min(r, d1 * 0.45, d2 * 0.45);
    const p1 = [p[0] + (a[0] - p[0]) / d1 * rr, p[1] + (a[1] - p[1]) / d1 * rr], p2 = [p[0] + (b[0] - p[0]) / d2 * rr, p[1] + (b[1] - p[1]) / d2 * rr];
    for (let k = 0; k <= 8; k++) { const t = k / 8, u = 1 - t; out.push([u * u * p1[0] + 2 * u * t * p[0] + t * t * p2[0], u * u * p1[1] + 2 * u * t * p[1] + t * t * p2[1]]); }
  }
  if (closed) out.push(out[0].slice()); return out;
}
function keepRight(pts, off) {   // a centre-line path, moved into the right-hand lane (each point may carry its own lane offset)
  const n = pts.length; return pts.map((p, i) => { const o = p[2] != null ? p[2] : off; if (n < 2) return [p[0], p[1]];
    const nrm = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [-dz / l, dx / l]; };
    const n1 = i > 0 ? nrm(pts[i - 1], p) : null, n2 = i < n - 1 ? nrm(p, pts[i + 1]) : null;
    if (!n1 || !n2) { const q = n1 || n2; return [p[0] + q[0] * o, p[1] + q[1] * o]; }
    const mx = n1[0] + n2[0], mz = n1[1] + n2[1], ml = Math.hypot(mx, mz); if (ml < 0.2) return [p[0] + n1[0] * o, p[1] + n1[1] * o];
    const k = o / Math.max(0.5, (mx * n1[0] + mz * n1[1]) / ml); return [p[0] + mx / ml * k, p[1] + mz / ml * k]; });
}
class Driver {
  constructor(model, o) { this.m = model; this.g = model.g; this.vmax = (o && o.vmax) || 11; this.v = 0; this.s = 0; this.path = null; this.x = 0; this.z = 0; this.h = 0; this.stopAt = Infinity; this.siren = false; C.scene.add(this.g); this.rect = { x1: 0, x2: 0, z1: 0, z2: 0, on: false, fl: -1 }; C.colliders.push(this.rect); Drivers.push(this); }
  setPath(pts, loop) { this.path = pts; this.loop = !!loop; this.cum = [0]; for (let i = 1; i < pts.length; i++) this.cum.push(this.cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); this.len = this.cum[this.cum.length - 1]; this.s = 0; this.bt = 0; this.arrived = false; this.place(Math.hypot(pts[0][0] - this.x, pts[0][1] - this.z) < 8 ? 0.02 : 0); }
  at(s, o) { const c = this.cum; if (this.loop) s = ((s % this.len) + this.len) % this.len; else s = clamp(s, 0, this.len); let lo = 0, hi = c.length - 1; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (c[mid] <= s) lo = mid; else hi = mid; } const a = this.path[lo], b = this.path[hi], seg = c[hi] - c[lo] || 1, t = (s - c[lo]) / seg; o.x = a[0] + (b[0] - a[0]) * t; o.z = a[1] + (b[1] - a[1]) * t; o.dx = (b[0] - a[0]) / seg; o.dz = (b[1] - a[1]) / seg; return o; }
  on(s, o) { const c = this.loop ? s : clamp(s, 0, this.len); this.at(c, o); if (c !== s) { o.x += o.dx * (s - c); o.z += o.dz * (s - c); } return o; }   // past either end it carries straight on
  place(dt) {
    // it rides on its two axles: the body points from the rear one to the front one, which is how a long bus swings round a bend
    const ax = this.m.L * 0.3, f = this.on(this.s + ax, this._f || (this._f = {})), b = this.on(this.s - ax, this._b || (this._b = {})), o = this._o || (this._o = {}); o.x = (f.x + b.x) / 2; o.z = (f.z + b.z) / 2;
    const fx = f.x - b.x, fz = f.z - b.z, hd = fx * fx + fz * fz > 0.2 ? Math.atan2(fx, fz) : Math.atan2(f.dx, f.dz), turn = wrapA(hd - this.h); this.x = o.x; this.z = o.z; this.h = !dt || Math.abs(turn) < 0.3 ? hd : this.h + turn * Math.min(1, dt * (0.5 + this.v * 0.6));   // pulling out onto a new road: it only swings round as it rolls
    const y = deckY(o.x, o.z), pitch = Math.atan2(deckY(f.x, f.z) - deckY(b.x, b.z), ax * 2);
    this.g.position.set(o.x, y, o.z); this.g.rotation.set(0, this.h, 0); this.g.rotateX(-pitch);
    const ex = Math.abs(Math.sin(this.h)) * this.m.L / 2 + Math.abs(Math.cos(this.h)) * this.m.W / 2, ez = Math.abs(Math.cos(this.h)) * this.m.L / 2 + Math.abs(Math.sin(this.h)) * this.m.W / 2, r = this.rect;
    r.on = !this.carrying && !this.hidden; r.x1 = o.x - ex; r.x2 = o.x + ex; r.z1 = o.z - ez; r.z2 = o.z + ez;
  }
  step(dt) {
    if (!this.path || this.hidden) return; const o = this.at(this.s, this._o || (this._o = {})), dx = o.dx, dz = o.dz;
    let room = this.loop ? Infinity : this.len - this.s; room = Math.min(room, this.stopAt - this.s);
    const L2 = this.m.L / 2; if (!this.siren) { const d = TM.signalStop(this.x, this.z, dx, dz) - L2 + 2; if (d > -2.5) room = Math.min(room, Math.max(0, d)); }   // once its nose is over the line it clears the junction
    // anything ahead in the lane: you, the city's cars, other buses and vans, the town's cars
    { const d = railStop(this.x, this.z, dz) - L2; if (d > -2.5) room = Math.min(room, Math.max(0, d)); }
    const hit = TM.clear ? TM.clear(this, (u, q) => this.at(this.s + u, q), this.m.W, this.m.L, 34, { mine: this.carrying }) : Infinity, block = hit - 1.6; if (!this.siren && TM.boxed && TM.boxed(this, TM.signalStop(this.x, this.z, dx, dz, true) - L2 + 2, hit, this.m.L)) room = Math.min(room, Math.max(0, TM.signalStop(this.x, this.z, dx, dz, true) - L2 + 2));
    if (room < block) this.by = null; else room = block; if (TM.unlock) TM.unlock(this, dt);
    if (TM.bend && (this.bt = ((this.bt || 0) + 1) % 5) === 1) this.bd = TM.bend((u, q) => this.at(this.s + u, q)); const vmax = this.siren ? Math.min(this.vmax * 1.35, (this.bd || 99) * 1.3) : Math.min(this.vmax, this.bd || 99), want = room <= 0.05 ? 0 : Math.min(vmax, Math.sqrt(2 * 2.6 * Math.max(0, room)));
    this.v += clamp(want - this.v, -6.5 * dt, 2.0 * dt); this.v = Math.max(0, this.v);
    this.s += this.v * dt; if (!this.loop && this.s >= this.len - 0.05 && this.v < 0.3) this.arrived = true;
    this.place(dt); (this.g.userData.wheels || this.m.g.userData.wheels || []).forEach((w) => { w.rotation.x += this.v * dt / 0.45; });
  }
}
const Drivers = [];
L.Drivers = Drivers;

/* ════════════════════ a seat view: look out of the bus, the taxi or the ferry ════════════════════ */
/* the outside view of anything you ride: behind and above it, held to the vehicle itself so nothing shakes, swinging round gently
   on bends and coming closer when a building is in the way. f: x, y, z, h (heading), d (distance), high (nothing tall about) */
const CHZ = { z: 1, t: 0, p: new Map(), d: 0 };
window.TownChase = (cam, st, f, yaw, pitch) => {
  const t = performance.now(), dt = Math.min(0.1, (t - (st.t || 0)) / 1000), cut = !st.t || t - st.t > 500; CHZ.t = t; st.t = t; st.h = cut ? f.h : st.h + wrapA(f.h - st.h) * (1 - Math.exp(-dt * 2.4));
  const a = st.h + PI + yaw, p = clamp((f.p || 0.3) - pitch, 0.06, 1.2), sx = Math.sin(a) * Math.cos(p), sy = Math.sin(p), sz = Math.cos(a) * Math.cos(p); let want = f.d * CHZ.z;
  if (!f.high) { const R = []; for (const r of C.colliders) { if (!r.on || r.soft || r.ymin != null || r.x2 - r.x1 < 5 || r.z2 - r.z1 < 5 || r.x1 > f.x + want || r.x2 < f.x - want || r.z1 > f.z + want || r.z2 < f.z - want || (f.x > r.x1 && f.x < r.x2 && f.z > r.z1 && f.z < r.z2)) continue; R.push(r); } if (R.length) for (let d = 3; d < want; d += 0.8) { const x = f.x + sx * d, z = f.z + sz * d; if (R.some((r) => x > r.x1 - 0.6 && x < r.x2 + 0.6 && z > r.z1 - 0.6 && z < r.z2 + 0.6)) { want = Math.max(5, d - 1); break; } } }
  st.d = cut || !st.d ? want : st.d + (want - st.d) * (1 - Math.exp(-dt * (want < st.d ? 9 : 1.8)));
  const x = f.x + sx * st.d, z = f.z + sz * st.d, g = window.TownHeroes && TownHeroes.groundAt ? TownHeroes.groundAt(x, z) || 0 : 0; cam.position.set(x, Math.max(f.y + sy * st.d, g + 1.3), z); cam.lookAt(f.x, f.y, f.z); cam.updateMatrixWorld(true);
};
function chaseZoom(cv) {   // wheel and pinch, only while that view is on
  const on = () => performance.now() - CHZ.t < 300, gap = () => { const q = [...CHZ.p.values()]; return q.length === 2 ? Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]) : 0; };
  cv.addEventListener('wheel', (e) => { if (on()) CHZ.z = clamp(CHZ.z * (1 + e.deltaY * 0.001), 0.5, 2); }, { passive: true });
  cv.addEventListener('pointerdown', (e) => { CHZ.p.set(e.pointerId, [e.clientX, e.clientY]); CHZ.d = gap(); });
  window.addEventListener('pointermove', (e) => { if (!CHZ.p.has(e.pointerId)) return; CHZ.p.set(e.pointerId, [e.clientX, e.clientY]); const g = gap(); if (g && CHZ.d && on()) CHZ.z = clamp(CHZ.z * CHZ.d / g, 0.5, 2); CHZ.d = g; });
  const off = (e) => { CHZ.p.delete(e.pointerId); CHZ.d = 0; }; window.addEventListener('pointerup', off); window.addEventListener('pointercancel', off);
}
const View = {
  on: false, mode: 'in', yaw: 0, pitch: -0.05,
  hook() {
    if (this.hooked) return; this.hooked = true; const r = C.renderer, orig = r.render, cv = r.domElement, self = this;
    chaseZoom(cv);
    r.render = function (scene, camera) { if (self.on && self.mode === 'out' && scene === C.scene && camera === C.camera) { if (self.cfg.hideMe && C.me3d) C.me3d.visible = false; if (self.cfg.follow && r.getRenderTarget() === null) { try { window.TownChase(camera, self.ch, self.cfg.follow(), self.yaw, self.pitch); } catch (e) {} } } if (self.on && self.mode === 'out' && self.cfg.chase && scene === C.scene && camera === C.camera && r.getRenderTarget() === null) { try { self.cfg.chase(camera, self.yaw, self.pitch); camera.updateMatrixWorld(true); } catch (e) {} } if (self.on && self.mode === 'in' && scene === C.scene && camera === C.camera && r.getRenderTarget() === null) { try { const e = self.cfg.eye(), y = self.cfg.base() + self.yaw; camera.position.copy(e); if (self.cfg.frame) self.cfg.frame(camera, self.yaw, self.pitch); else camera.lookAt(e.x + Math.sin(y) * Math.cos(self.pitch), e.y + Math.sin(self.pitch), e.z + Math.cos(y) * Math.cos(self.pitch)); camera.updateMatrixWorld(true); if (C.me3d) C.me3d.visible = false; } catch (e) {} } return orig.call(this, scene, camera); };
    let last = null; cv.addEventListener('pointerdown', (e) => { if (self.on && (self.mode === 'in' || self.cfg.chase || self.cfg.follow)) last = [e.clientX, e.clientY]; });
    window.addEventListener('pointermove', (e) => { if (!last || !self.on || CHZ.p.size > 1) return; self.yaw -= (e.clientX - last[0]) * 0.0055; self.pitch = clamp(self.pitch - (e.clientY - last[1]) * 0.004, -0.9, 0.6); last = [e.clientX, e.clientY]; });
    window.addEventListener('pointerup', () => { last = null; }); window.addEventListener('pointercancel', () => { last = null; });
  },
  chip() {
    if (this.el) return this.el; const el = document.createElement('div'); el.className = 'tl-chip'; el.innerHTML = '<span class="tl-tx"></span><button type="button" class="tl-b"></button>';
    el.querySelector('.tl-b').onclick = (e) => { e.stopPropagation(); this.mode = this.mode === 'in' ? 'out' : 'in'; if (this.cfg.follow) { const o = this.mode === 'out'; this.ch = {}; this.yaw = o ? (this.cfg.outYaw == null ? 0.45 : this.cfg.outYaw) : this.cfg.yaw || 0; this.pitch = o ? 0 : this.cfg.pitch == null ? -0.05 : this.cfg.pitch; } if (this.mode === 'out' && C.me3d) C.me3d.visible = !this.cfg.hideMe; this.text(); }; document.body.append(el); this.el = el; return el;
  },
  start(cfg) { this.hook(); this.ch = {}; this.cfg = cfg; this.on = true; this.mode = cfg.mode || 'in'; if (this.mode === 'out' && C.me3d) C.me3d.visible = !cfg.hideMe; this.yaw = cfg.yaw || 0; this.pitch = cfg.pitch == null ? -0.05 : cfg.pitch; this.chip().style.display = 'flex'; this.text(); },
  text() { if (!this.on || !this.el) return; this.el.querySelector('.tl-tx').textContent = this.cfg.text ? this.cfg.text() : ''; this.el.querySelector('.tl-b').textContent = this.mode === 'in' ? '🎥 Outside' : this.cfg.inLabel || '🪟 Seat'; },
  stop() { this.on = false; window.TOWN_FOV = 0; if (this.el) this.el.style.display = 'none'; if (C.me3d) C.me3d.visible = true; },
};
L.View = View;

/* ════════════════════ buses ════════════════════ */
const Bus = {
  // the route, already in its lanes: Front Street → Metro Avenue → Harbour Road → the bridge → the airport and back →
  // East Street → Stadium Road → West Street → Front Street
  build() {
    const raw = [[4.2, -223.2], [4.2, -453.8], [-100, -453.8], [-367.8, -453.8], [-367.8, -698], [-366.4, -704], [-372, -709], [-377.6, -704], [-376.2, -698], [-376.2, -448.2], [-100, -448.2], [74.8, -448.2], [74.8, -620.8], [-74.8, -620.8], [-74.8, -223.2]];
    this.path = roundPath(raw, 9, true); this.stops = TM.STOPS.slice();
    const tmp = new Driver(Models.bus(1), {}); tmp.setPath(this.path, true); this.stops.forEach((st) => { let best = 0, bd = 1e9; for (let s = 0; s < tmp.len; s += 1) { const o = tmp.at(s, {}); const d = Math.hypot(o.x - st.x, o.z - st.z); if (d < bd) { bd = d; best = s; } } st.s = best; }); this.stops.sort((a, b) => a.s - b.s);
    this.buses = [tmp]; const b2 = new Driver(Models.bus(1), {}); b2.setPath(this.path, true); b2.s = tmp.len * 0.5; this.buses.push(b2);
    this.buses.forEach((b, i) => { b.vmax = 10; b.dwell = 0; b.name = 'Bus ' + (i + 1); this.nextStop(b); b.g.userData.driver.update = () => { const v = b.g.localToWorld(new THREE.Vector3(-0.75, 0.8, b.m.L / 2 - 1.1)); const d = b.g.userData.driver; d.x = v.x; d.y = v.y - 0.35; d.z = v.z; d.h = b.h; d.hidden = false; }; });
    this.shelters(); TM.busStops = this.stops;
  },
  nextStop(b) { const s = ((b.s % b.len) + b.len) % b.len; let st = this.stops.find((q) => q.s > s + 2) || this.stops[0]; b.next = st; b.stopAt = b.s + (((st.s - s) % b.len) + b.len) % b.len; },
  shelters() {
    // a glass shelter with a bench, a lit advert panel, the route map and a live "next bus" board
    const parts = [], glassM = envMat(new THREE.MeshStandardMaterial({ color: 0xcfe4ee, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.28, side: THREE.DoubleSide }));
    this.boards = [];
    this.stops.forEach((st) => {
      const g = new THREE.Group(); g.position.set(st.sx, 0, st.sz); g.rotation.y = st.ry; C.scene.add(g);
      if (st.pole) { g.add(new THREE.Mesh(merge([[new THREE.CylinderGeometry(0.05, 0.05, 3, 8), 0x55595f, 0, 1.5, 0], [new THREE.BoxGeometry(0.6, 0.6, 0.06), 0xc8302a, 0, 2.8, 0]]), std())); }
      else {
        const p = [[new THREE.BoxGeometry(3.6, 0.08, 1.5), 0x55595f, 0, 2.55, -0.1], [new THREE.BoxGeometry(0.08, 2.5, 0.08), 0x55595f, -1.75, 1.25, -0.75], [new THREE.BoxGeometry(0.08, 2.5, 0.08), 0x55595f, 1.75, 1.25, -0.75], [new THREE.BoxGeometry(0.08, 2.5, 0.08), 0x55595f, -1.75, 1.25, 0.5], [new THREE.BoxGeometry(0.08, 2.5, 0.08), 0x55595f, 1.75, 1.25, 0.5],
          [new THREE.BoxGeometry(2.2, 0.06, 0.42), 0x8a6a4a, -0.2, 0.5, -0.45], [new THREE.BoxGeometry(0.06, 0.45, 0.06), 0x55595f, -1.1, 0.25, -0.45], [new THREE.BoxGeometry(0.06, 0.45, 0.06), 0x55595f, 0.7, 0.25, -0.45]];
        g.add(new THREE.Mesh(merge(p), envMat(std({ metalness: 0.6, roughness: 0.35 }))));
        const back = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 2.3), glassM); back.position.set(0, 1.3, -0.74); g.add(back); [-1, 1].forEach((s) => { const sd = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.3), glassM); sd.position.set(s * 1.74, 1.3, -0.15); sd.rotation.y = PI / 2; g.add(sd); });
        const ad = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.8), new THREE.MeshBasicMaterial({ map: textTex(['Seaside', 'International', '✈ 12 min by bus'], { w: 256, h: 420, bg: '#1d4a6a', size: 30 }) })); ad.position.set(1.15, 1.3, -0.72); g.add(ad);
        C.colliders.push({ x1: st.sx - 1.9, x2: st.sx + 1.9, z1: st.sz - 0.9, z2: st.sz + 0.9, on: true, fl: -1, soft: true });
      }
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.42), new THREE.MeshStandardMaterial({ map: textTex(['🚌 ' + st.name], { w: 512, h: 128, bg: '#c8302a', size: 44 }), roughness: 0.4 })); sign.position.set(-1.0, 2.85, 0.6); g.add(sign);
      const [cv, x] = C.mkCanvas(512, 160), tex = C.canvasTex(cv), board = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.28), new THREE.MeshBasicMaterial({ map: tex })); board.position.set(-1.0, 2.25, 0.55); g.add(board);
      this.boards.push({ st, cv, x, tex });
    });
  },
  eta(st) { let best = Infinity; this.buses.forEach((b) => { const s = ((b.s % b.len) + b.len) % b.len; let d = st.s - s; if (d < 0) d += b.len; const t = d / 8 + (b.next === st ? 0 : 12 * this.stops.filter((q) => { let dq = q.s - s; if (dq < 0) dq += b.len; return dq < d; }).length); best = Math.min(best, t); }); return best; },
  boardsStep() { this.boards.forEach((bd) => { const P = C.player; if (Math.hypot(P.x - bd.st.sx, P.z - bd.st.sz) > 40) return; const t = this.eta(bd.st), x = bd.x; x.fillStyle = '#0b0b0d'; x.fillRect(0, 0, 512, 160); x.fillStyle = '#ffb43a'; x.font = '700 50px monospace'; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillText('1  Airport ↺', 18, 50); x.textAlign = 'right'; x.fillText(t < 25 ? 'Due' : Math.ceil(t / 60) + ' min', 494, 50); x.font = '600 34px monospace'; x.textAlign = 'left'; x.fillStyle = '#d9a040'; x.fillText(new Date().toTimeString().slice(0, 5) + '  every ~6 min', 18, 120); bd.tex.needsUpdate = true; }); },
  step(dt) {
    this.buses.forEach((b) => {
      if (b.dwell > 0) { b.dwell -= dt; b.v = 0; b.by = null; const open = clamp(Math.min(b.dwell - 0.5, 9.5 - b.dwell) * 1.4, 0, 1); b.g.userData.doors.forEach((d) => { d.position.z = d.userData.z0 + d.userData.dir * 0.55 * open; }); if (b.dwell <= 0) { this.nextStop(b); Snd.hiss(0.4, 0.04); } b.place(dt); return; }
      b.step(dt);
      if (b.stopAt - b.s < 0.6 && b.v < 0.4) { b.dwell = 10; b.at_ = b.next; const bl = b.g.userData.blind; Snd.hiss(0.5, 0.05); }
    });
    if ((this._bt = (this._bt || 0) + dt) > 2) { this._bt = 0; this.boardsStep(); }
  },
  // getting on: stand at a stop while a bus is there
  candidate() {
    const P = C.player; for (const b of this.buses) { if (b.dwell <= 0.8 || !b.at_) continue; const st = b.at_; if (Math.hypot(P.x - st.sx, P.z - st.sz) < 6 || Math.hypot(P.x - b.x, P.z - b.z) < 7) { const nx = this.stops[(this.stops.indexOf(st) + 1) % this.stops.length]; return { label: '🚌  Board the bus · next stop ' + nx.name, run: () => this.ride(b) }; } }
    return null;
  },
  ride(b) {
    const self = this, eye = new THREE.Vector3();
    C.startRide({ sitting: true, noJoyExit: true, bus: true, exitLabel: '🚏  Get off here', canExit: () => b.dwell > 0.6 && b.at_,
      start() { b.carrying = true; C.toast('🚌  Find a seat… the bus stops at every stop. Drag to look around', 4200); View.start({ eye: () => (b.g.updateMatrixWorld(), b.g).localToWorld(eye.copy(b.m.seat)), base: () => b.h + 0.9, follow: () => ({ x: b.x, y: b.g.position.y + 1.7, z: b.z, h: b.h, d: 17, p: 0.42 }), outYaw: 0.16, inLabel: '🪟 Seat', text: () => '🚌 Line 1 · next: ' + (b.next ? b.next.name : '') + (b.dwell > 0 ? ' · doors open' : '') }); },
      step() { const v = b.g.localToWorld(eye.copy(b.m.seat)); C.player.x = v.x; C.player.z = v.z; C.player.y = v.y - 1.3; C.player.heading = b.h; C.player.fl = 0; if ((View._t = (View._t || 0) + 1) % 15 === 0) View.text(); },
      exit() { b.carrying = false; View.stop(); const st = b.at_ || b.next; C.player.x = st.sx + Math.cos(st.ry) * 1.2; C.player.z = st.sz - Math.sin(st.ry) * 1.2; C.player.y = deckY(C.player.x, C.player.z); C.collide(C.player); C.toast('🚏  ' + st.name, 2200); } });
  },
};
L.Bus = Bus;

/* ════════════════════ taxis ════════════════════ */
const Taxi = {
  build() { this.d = new Driver(Models.taxi(), { vmax: 12 }); this.d.hidden = true; this.d.g.visible = false; this.state = 'idle'; },
  // drive there along the roads (the town map knows them)
  carRoute(x0, z0, x1, z1) { const M = window.TownMap; if (!M || !M.routeCar) return null; const p = M.routeCar(x0, z0, x1, z1); if (!p || p.length < 2) return null; return roundPath(keepRight(p, 2.6), 7, false).map((q) => [q[0], q[1]]); },
  call(dest) {
    if (C.ride) C.endRide(); const P = C.player; if (!P.out || (C.KIT && C.KIT.inShop)) { C.toast('🚕  Step outside first', 2200); return; }
    // find a road spot near you, a taxi comes from a little way off
    const M = window.TownMap; const spot = M && M.nearRoad ? M.nearRoad(P.x, P.z) : [P.x, P.z]; if (!spot) { C.toast('🚕  No road near here for a taxi', 2400); return; }
    const from = M.nearRoad(spot[0] + rnd(-90, 90), spot[1] + rnd(-90, 90)) || [spot[0] + 40, spot[1]]; const path = this.carRoute(from[0], from[1], spot[0], spot[1]);
    if (!path) { C.toast('🚕  Taxis can’t reach this spot', 2400); return; }
    const d = this.d; d.hidden = false; d.g.visible = true; d.setPath(path, false); d.vmax = 12; this.dest = dest || null; this.state = 'coming'; this.pick = spot;
    C.toast('🚕  A taxi is on its way to you (' + Math.max(1, Math.round(d.len / 11 / 60 * 10) / 10) + ' min)', 3400); if (window.TownMap && TownMap.guideTo) TownMap.guideTo(spot[0], spot[1], '🚕 Your taxi');
  },
  step(dt) {
    const d = this.d; if (this.state === 'idle') return; d.step(dt);
    if (this.state === 'coming' && d.arrived) { this.state = 'waiting'; this.wait = 120; Snd.horn(); C.toast('🚕  Your taxi is here', 2600); }
    if (this.state === 'waiting') { this.wait -= dt; if (this.wait < 0) { this.state = 'idle'; d.hidden = true; d.g.visible = false; d.rect.on = false; } }
    if (this.state === 'riding' && d.arrived) { this.state = 'drop'; C.endRide(); }
    if (this.state === 'leaving') { if (d.arrived || Math.hypot(d.x - C.player.x, d.z - C.player.z) > 180) { this.state = 'idle'; d.hidden = true; d.g.visible = false; d.rect.on = false; } }
  },
  candidate() { const d = this.d, P = C.player; if (this.state === 'waiting' && Math.hypot(P.x - d.x, P.z - d.z) < 4.5) return { label: '🚕  Get in the taxi', run: () => this.ride() }; return null; },
  ride() {
    const self = this, d = this.d, eye = new THREE.Vector3();
    const go = (dest) => { const path = self.carRoute(d.x, d.z, dest.x, dest.z); if (!path) { C.toast('🚕  The driver doesn’t know a road there', 2600); return false; } d.setPath(path, false); self.state = 'riding'; self.dest = dest; C.toast('🚕  To ' + dest.name.replace(/^\S+\s+/, '') + ' · ' + (Math.round(d.len / 100) / 10) + ' km', 3000); return true; };
    C.startRide({ sitting: true, noJoyExit: true, taxi: true, exitLabel: '🚪  Get out', canExit: () => d.v < 0.5,
      start() { d.carrying = true; if (window.TownMap && TownMap.stopGuide) TownMap.stopGuide(); View.start({ mode: 'out', hideMe: true, eye: () => (d.g.updateMatrixWorld(), d.g).localToWorld(eye.copy(d.m.seat)), base: () => d.h, follow: () => ({ x: d.x, y: d.g.position.y + 1.1, z: d.z, h: d.h, d: 9.5 }), inLabel: '🪟 Back seat', text: () => '🚕 ' + (self.dest ? 'To ' + self.dest.name.replace(/^\S+\s+/, '') + ' · ' + Math.max(0, Math.round((d.len - d.s) / 10) * 10) + ' m' : 'Where to?') });
        if (self.dest) go(self.dest); else { C.toast('🗺  Pick where to go on the map', 2600); if (window.TownMap) TownMap.open({ taxi: true }); } },
      step() { const v = d.g.localToWorld(eye.copy(d.m.seat)); C.player.x = v.x; C.player.z = v.z; C.player.y = v.y - 1.0; C.player.heading = d.h; C.player.fl = 0; if ((View._t = (View._t || 0) + 1) % 15 === 0) View.text(); },
      exit() { d.carrying = false; View.stop(); const s = Math.sin(d.h), c = Math.cos(d.h); C.player.x = d.x + c * 2.2; C.player.z = d.z - s * 2.2; C.player.y = deckY(C.player.x, C.player.z); C.collide(C.player); if (self.state === 'drop' || self.state === 'riding') C.toast('🚕  Thanks for riding with Metro Cabs', 2200);
        // drive off and away
        const M = window.TownMap, away = M && M.nearRoad ? M.nearRoad(d.x + rnd(-150, 150), d.z + rnd(-150, 150)) : null, p = away ? self.carRoute(d.x, d.z, away[0], away[1]) : null; if (p) { d.setPath(p, false); self.state = 'leaving'; } else { self.state = 'idle'; d.hidden = true; d.g.visible = false; } } });
    L.taxiGo = go;
  },
  // from the map: "Taxi there"
  to(name, x, z) { const dest = { name, x, z }; if (C.ride && C.ride.taxi && L.taxiGo) { L.taxiGo(dest); return true; } this.call(dest); return true; },
};
L.Taxi = Taxi; L.taxiTo = (name, x, z) => Taxi.to(name, x, z);

/* ════════════════════ emergency services ════════════════════ */
const STATIONS = { fire: { x: 92, z: -590, h: -PI / 2, out: [74.8, -590] }, police: { x: 86, z: -546, h: -PI / 2, out: [74.8, -546] }, ambulance: { x: 80, z: -638, h: 0, out: [80, -618] } };
const INCIDENTS = [['the plaza', 8, -70], ['Rosewood Lane', -50, -177], ['Downtown', 52, -177], ['Front Street', -40, -226], ['Second Street', 40, -300], ['Third Street', -40, -375], ['Harbour Road', -50, -451], ['the airport', -372, -560], ['Stadium Road', -30, -618], ['East Street', 72, -400], ['the town station', 100, -100]];
const Emerg = {
  units: [],
  build() {
    ['fire', 'police', 'ambulance'].forEach((k) => { const m = Models.emergency(k), d = new Driver(m, { vmax: 11 }), st = STATIONS[k]; d.setPath([[st.x - Math.sin(st.h) * 0.01, st.z - Math.cos(st.h) * 0.01], [st.x, st.z]], false); d.s = d.len; d.place(0); d.h = st.h; d.g.rotation.y = st.h; this.units.push({ k, car: d, st, state: 'home', next: performance.now() + rnd(60000, 200000) }); });
    TM.yieldAt = (x, z) => this.units.some((u) => u.siren && Math.hypot(u.car.x - x, u.car.z - z) < 30);
  },
  dispatch(u) {
    const inc = u.call || pick(INCIDENTS), M = window.TownMap; u.call = null; const at = M && M.nearRoad ? M.nearRoad(inc[1], inc[2]) : null; if (!at) return;
    const p = Taxi.carRoute(u.car.x, u.car.z, at[0], at[1]); if (!p) return; u.near = inc[3] ? at : null; u.back = null; u.stuck = 0;
    if (inc[3]) {   // pull up this far short of it, whichever way we came, and go home by the same road
      let g = inc[3]; while (p.length > 2) { const a = p[p.length - 1], b = p[p.length - 2], l = Math.hypot(a[0] - b[0], a[1] - b[1]); if (l > g) { p[p.length - 1] = [a[0] + (b[0] - a[0]) * g / l, a[1] + (b[1] - a[1]) * g / l]; break; } g -= l; p.pop(); }
      const raw = M.routeCar(u.st.out[0], u.st.out[1], at[0], at[1]); if (raw && raw.length > 1) { const r = raw.slice().reverse(), l = Math.hypot(r[1][0] - r[0][0], r[1][1] - r[0][1]) || 1, k = Math.min(0.8, inc[3] / l); r[0] = [r[0][0] + (r[1][0] - r[0][0]) * k, r[0][1] + (r[1][1] - r[0][1]) * k]; u.back = roundPath(keepRight(r, 2.6), 7, false).map((q) => [q[0], q[1]]); }
    }
    p.unshift([u.car.x, u.car.z]); u.car.setPath(p, false); u.state = 'out'; u.siren = true; u.car.siren = true; u.inc = inc[0];
    if (Math.hypot(C.player.x - u.car.x, C.player.z - u.car.z) < 400) C.toast((u.k === 'fire' ? '🚒  Fire engine' : u.k === 'police' ? '🚓  Police car' : '🚑  Ambulance') + ' on its way to ' + inc[0], 3000);
  },
  step(dt, now) {
    this.units.forEach((u) => {
      if (u.state === 'home' && now > u.next) this.dispatch(u);
      if (u.state !== 'home') u.car.step(dt);
      if (u.state === 'out' && u.near) u.stuck = u.car.v < 0.15 && Math.hypot(u.car.x - u.near[0], u.car.z - u.near[1]) < 55 ? u.stuck + dt : 0;
      if (u.state === 'out' && (u.car.arrived || u.stuck > 5)) { u.state = 'scene'; u.until = now + 45000; u.siren = false; u.car.siren = false; }
      if (u.state === 'scene' && now > u.until) { const st = u.st, p = u.back || Taxi.carRoute(u.car.x, u.car.z, st.out[0], st.out[1]); if (p) { if (u.back) p.unshift([u.car.x, u.car.z]); u.back = null; p.push([st.x, st.z]); u.car.setPath(p, false); u.state = 'back'; } else { u.state = 'home'; } }
      if (u.state === 'back' && u.car.arrived) { u.state = 'home'; u.next = now + rnd(240000, 480000); }
      const flash = u.state === 'out' || u.state === 'scene', bl = Math.floor(now / 180) % 2; u.car.m.lights.forEach((l, i) => { l.material.opacity = flash ? ((i % 2) === bl ? 1 : 0.15) : 0; });
    });
  },
};
L.Emerg = Emerg;

/* ════════════════════ bin lorries, parcel and post vans ════════════════════ */
function blockLoop(xa, xb, za, zb) {   // a clockwise lap round a city block, in the left... keep-right lanes
  const MP = TM.MAP, w = (c, list) => { const s = list.find(([a, b]) => Math.abs((a + b) / 2 - c) < 0.5); return s ? s[1] - s[0] : 16; }, ox = (x) => TM.LANE(w(x, MP.STREETS_X)), oz = (z) => TM.LANE(w(z, MP.STREETS_Z));
  return roundPath([[xa + ox(xa), za - oz(za)], [xa + ox(xa), zb + oz(zb)], [xb - ox(xb), zb + oz(zb)], [xb - ox(xb), za - oz(za)]].map(([x, z]) => [x, z]), 8, true);
}
const Trucks = {
  build() {
    const XC = TM.MAP.STREETS_X.map(([a, b]) => (a + b) / 2), ZC = TM.MAP.STREETS_Z.map(([a, b]) => (a + b) / 2);
    this.list = [
      { m: Models.truck('bin'), hours: [6, 9.8], loop: blockLoop(XC[1], XC[0], ZC[0], ZC[3]), stopEvery: 34, dwell: 6, vmax: 6 },
      { m: Models.truck('van'), hours: [8, 19], loop: blockLoop(XC[0], XC[2], ZC[1], ZC[4]), stopEvery: 120, dwell: 25, vmax: 10 },
      { m: Models.truck('post'), hours: [9, 17], loop: blockLoop(XC[1], XC[2], ZC[2], ZC[5]), stopEvery: 90, dwell: 18, vmax: 10 },
    ].map((t) => { const d = new Driver(t.m, { vmax: t.vmax }); d.setPath(t.loop, true); d.s = Math.random() * d.len; d.place(0); Object.assign(d, { hours: t.hours, stopEvery: t.stopEvery, dw: t.dwell, dwell: 0 }); d.stopAt = d.s + t.stopEvery; return d; });
  },
  step(dt, now) {
    const h = hour();
    this.list.forEach((d) => {
      const on = h >= d.hours[0] && h < d.hours[1]; if (!on) { if (!d.hidden && Math.hypot(d.x - C.player.x, d.z - C.player.z) > 120) { d.hidden = true; d.g.visible = false; d.rect.on = false; } if (d.hidden) return; } else if (d.hidden) { d.hidden = false; d.g.visible = true; }
      if (d.dwell > 0) { d.dwell -= dt; d.v = 0; d.by = null; d.place(dt); if (d.dwell <= 0) d.stopAt = d.s + d.stopEvery; } else { d.step(dt); if (d.stopAt - d.s < 0.5 && d.v < 0.3) d.dwell = d.dw; }
      (d.m.lights || []).forEach((l) => { l.material.opacity = (d.dwell > 0 || d.v > 0.5) && Math.floor(now / 400) % 2 ? 0.9 : 0.1; });
    });
  },
};

/* ════════════════════ the drive-through car wash (Metro North, by North Street) ════════════════════ */
const WASH = { x0: -95, x1: -85, z0: -548, z1: -527 };
const Wash = {
  on: false, t: 0,
  build() {
    const g = new THREE.Group(), T = C.scene, cx = (WASH.x0 + WASH.x1) / 2; T.add(g); this.g = g;
    const steel = envMat(std({ vertexColors: false, color: 0xcfd3d6, metalness: 0.75, roughness: 0.3 })), blueM = std({ vertexColors: false, color: 0x1f5fa8, roughness: 0.4 });
    // the frame: posts, roof, translucent side panels
    const p = []; [WASH.x0, WASH.x1].forEach((x) => { for (let z = WASH.z1; z >= WASH.z0; z -= 5.25) p.push([new THREE.BoxGeometry(0.3, 4.6, 0.3), 0xcfd3d6, x, 2.3, z]); p.push([new THREE.BoxGeometry(0.2, 0.3, WASH.z1 - WASH.z0), 0x1f5fa8, x, 4.5, (WASH.z0 + WASH.z1) / 2]); });
    p.push([new THREE.BoxGeometry(WASH.x1 - WASH.x0 + 0.8, 0.25, WASH.z1 - WASH.z0 + 0.8), 0xe8e8e4, cx, 4.75, (WASH.z0 + WASH.z1) / 2]);
    p.push([new THREE.BoxGeometry(WASH.x1 - WASH.x0, 0.05, WASH.z1 - WASH.z0), 0x6a6e72, cx, 0.05, (WASH.z0 + WASH.z1) / 2]);
    for (let z = WASH.z1 - 1; z > WASH.z0; z -= 1.2) p.push([new THREE.BoxGeometry(2.2, 0.03, 0.12), 0x9aa0a6, cx, 0.09, z]);
    g.add(new THREE.Mesh(merge(p), envMat(carPaint(std({ metalness: 0.5, roughness: 0.4 })))));
    const pan = new THREE.MeshStandardMaterial({ color: 0x9fc8e8, transparent: true, opacity: 0.32, roughness: 0.1, side: THREE.DoubleSide }); [WASH.x0, WASH.x1].forEach((x) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(WASH.z1 - WASH.z0, 3.6), pan); m.position.set(x, 2.5, (WASH.z0 + WASH.z1) / 2); m.rotation.y = PI / 2; g.add(m); C.colliders.push({ x1: x - 0.25, x2: x + 0.25, z1: WASH.z0, z2: WASH.z1, on: true, fl: -1 }); });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.1), new THREE.MeshStandardMaterial({ map: textTex(['🫧  SPARKLE CAR WASH'], { w: 1024, h: 180, bg: '#1f5fa8', size: 84 }), roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0.15 })); sign.position.set(cx, 5.5, WASH.z1 + 0.42); g.add(sign);
    const sign2 = sign.clone(); sign2.position.z = WASH.z0 - 0.42; sign2.rotation.y = PI; g.add(sign2);
    // the traffic light at the entrance and the pay station
    this.lamp = new THREE.Mesh(new THREE.CircleGeometry(0.18, 16), new THREE.MeshBasicMaterial({ color: 0x20d040 })); this.lamp.position.set(WASH.x1 - 0.6, 3.4, WASH.z1 + 0.2); g.add(this.lamp);
    const pay = new THREE.Mesh(merge([[new THREE.BoxGeometry(0.6, 1.5, 0.5), 0x2a2d31, 0, 0.75, 0], [new THREE.PlaneGeometry(0.4, 0.3), 0x2fb6e8, 0, 1.2, 0.26]]), std()); pay.position.set(WASH.x1 + 1.2, 0, WASH.z1 + 2); g.add(pay); C.colliders.push({ x1: WASH.x1 + 0.9, x2: WASH.x1 + 1.5, z1: WASH.z1 + 1.75, z2: WASH.z1 + 2.25, on: true, fl: -1 });
    // the moving gantry: two spinning side brushes and a top brush, water jets and a dryer
    const gan = new THREE.Group(); gan.position.set(cx, 0, WASH.z1 - 2); g.add(gan); this.gan = gan;
    gan.add(new THREE.Mesh(merge([[new THREE.BoxGeometry(WASH.x1 - WASH.x0 - 0.8, 0.35, 0.5), 0xcfd3d6, 0, 4.0, 0], [new THREE.BoxGeometry(0.35, 4, 0.5), 0xcfd3d6, -(WASH.x1 - WASH.x0) / 2 + 0.6, 2.0, 0], [new THREE.BoxGeometry(0.35, 4, 0.5), 0xcfd3d6, (WASH.x1 - WASH.x0) / 2 - 0.6, 2.0, 0]]), steel));
    const bristle = (h, r) => { const geo = new THREE.CylinderGeometry(r, r, h, 20, 6, true), pos = geo.attributes.position; for (let i = 0; i < pos.count; i++) { const a = Math.atan2(pos.getZ(i), pos.getX(i)), k = 1 + 0.08 * Math.sin(a * 14 + pos.getY(i) * 6); pos.setX(i, pos.getX(i) * k); pos.setZ(i, pos.getZ(i) * k); } geo.computeVertexNormals(); return new THREE.Mesh(geo, std({ vertexColors: false, color: 0x2a7fd8, roughness: 0.9, side: THREE.DoubleSide })); };
    this.brushes = [-1, 1].map((s) => { const b = bristle(2.6, 0.55); b.position.set(s * 2.0, 1.4, 0); gan.add(b); return b; });
    this.top = bristle(4.2, 0.45); this.top.rotation.z = PI / 2; this.top.position.set(0, 2.2, 0); gan.add(this.top);
    // spray and foam
    const n = 400, sp = new Float32Array(n * 3); const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.spray = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xdff4ff, size: 0.09, transparent: true, opacity: 0.8, depthWrite: false })); this.spray.frustumCulled = false; this.spray.visible = false; g.add(this.spray); this.sp = sp; this.n = n;
    const fg = new THREE.BufferGeometry(), fp = new Float32Array(160 * 3); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3)); this.foam = new THREE.Points(fg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.32, map: GLOW, transparent: true, opacity: 0.9, depthWrite: false })); this.foam.material.userData.noFade = true; this.foam.frustumCulled = false; this.foam.visible = false; g.add(this.foam); this.fp = fp;
    // a button in front of "Get out" while you sit in the bay
    C.priorityHooks.unshift(() => { if (!this.on && C.ride && C.ride.car && this.inBay()) return { label: '🫧  Start the car wash', run: () => this.start() }; if (this.on) return { label: '🫧  Washing… ' + Math.ceil(Math.max(0, 18 - this.t)) + ' s', run: () => {} }; return null; });
  },
  inBay() { const P = C.player; return P.x > WASH.x0 + 1.2 && P.x < WASH.x1 - 1.2 && P.z > WASH.z0 + 3 && P.z < WASH.z1 - 3; },
  start() { this.on = true; this.t = 0; L.carLock = true; this.lamp.material.color.set(0xe02020); this.spray.visible = this.foam.visible = true; C.toast('🫧  Sit back: rinse, foam, brushes, wax and dry', 3200); },
  step(dt) {
    const sp = this.brushes; if (!sp) return; if (!this.on) { this.gan.position.z += (WASH.z1 - 2 - this.gan.position.z) * Math.min(1, dt); return; }
    this.t += dt; const t = this.t, P = C.player, k = t / 18, zA = WASH.z1 - 2, zB = WASH.z0 + 2, z = k < 0.5 ? lerp(zA, zB, k * 2) : lerp(zB, zA, (k - 0.5) * 2);
    this.gan.position.z = z; const spin = t < 15 ? 14 : 0; sp.forEach((b, i) => { b.rotation.y += (i ? -1 : 1) * spin * dt; b.position.x = (i ? 1 : -1) * (Math.abs(P.z - z) < 2.6 ? 1.35 : 2.0); }); this.top.rotation.x += spin * dt; this.top.position.y = Math.abs(P.z - z) < 2.6 ? 1.75 : 2.2;
    const cx = (WASH.x0 + WASH.x1) / 2; for (let i = 0; i < this.n; i++) { const a = Math.random(); this.sp[i * 3] = cx + rnd(-2.6, 2.6); this.sp[i * 3 + 1] = rnd(0.2, 3.8); this.sp[i * 3 + 2] = z + rnd(-0.6, 0.6) + (a - 0.5) * 0.3; } this.spray.geometry.attributes.position.needsUpdate = true; this.spray.visible = t < 15;
    for (let i = 0; i < 160; i++) { this.fp[i * 3] = P.x + rnd(-1, 1); this.fp[i * 3 + 1] = rnd(0.3, 1.5); this.fp[i * 3 + 2] = P.z + rnd(-2.2, 2.2); } this.foam.geometry.attributes.position.needsUpdate = true; this.foam.visible = t > 3 && t < 10;
    if (t >= 18) { this.on = false; L.carLock = false; this.lamp.material.color.set(0x20d040); this.spray.visible = this.foam.visible = false; this.shine(); C.toast('✨  Your car is sparkling clean', 3000); try { C.floatHearts(new THREE.Vector3(P.x, 2, P.z), 5, 0.6); } catch (e) {} }
  },
  shine() { const my = C.TOWN.myCar; if (!my) return; my.v.g.traverse((o) => { if (o.isMesh && o.material && o.material.isMeshStandardMaterial && !o.material.userData.washed) { o.material = o.material.clone(); o.material.userData.washed = true; o.material.roughness = Math.max(0.12, o.material.roughness * 0.45); o.material.metalness = Math.min(0.85, o.material.metalness + 0.15); envMat(o.material); } }); },
};
L.Wash = Wash;

/* ════════════════════ parking: leave your car in a bay, and find it again ════════════════════ */
const Park = {
  wasCar: false,
  step() {
    const inCar = !!(C.ride && C.ride.car); if (this.wasCar && !inCar) this.parked(); this.wasCar = inCar;
  },
  parked() {
    const my = C.TOWN.myCar; if (!my) return; const p = my.v.g.position; let best = null, bd = 2.6; (TM.BAYS || []).forEach((b) => { if (b.taken && b !== this.bay) return; const d = Math.hypot(b.x - p.x, b.z - p.z); if (d < bd) { bd = d; best = b; } });
    if (this.bay) { this.bay.taken = false; this.bay = null; }
    if (best) { best.taken = true; this.bay = best; C.toast('🅿️  Parked on ' + best.street + (best.street.includes('car park') ? '' : ' · free parking after 6 pm'), 2800); }
  },
  find() { const my = C.TOWN.myCar; if (!my) { C.toast('🚗  You don’t have a car yet', 2200); return; } const p = my.v.g.position; if (window.TownMap && TownMap.guideTo && TownMap.guideTo(p.x, p.z, '🚗 Your car')) return; C.toast('🚗  Your car is ' + Math.round(Math.hypot(p.x - C.player.x, p.z - C.player.z)) + ' m away', 2600); },
};
L.Park = Park;

/* ════════════════════ the harbour ferry: Castle Harbour ⇄ round the lighthouse ⇄ Airport Pier ════════════════════ */
const PIER = { x0: -360, x1: -340, z0: -602.5, z1: -597.5, y: 1.2 };
const Ferry = {
  build() {
    // the boat: a steel hull with a raked bow, a white two-deck superstructure, an open top deck with benches
    const g = new THREE.Group(), Lf = 26, Wf = 7.4, hullS = new THREE.Shape(); hullS.moveTo(-Wf / 2, -Lf / 2); hullS.lineTo(Wf / 2, -Lf / 2); hullS.lineTo(Wf / 2, Lf / 2 - 6); hullS.quadraticCurveTo(Wf / 2, Lf / 2 - 1, 0, Lf / 2 + 0.6); hullS.quadraticCurveTo(-Wf / 2, Lf / 2 - 1, -Wf / 2, Lf / 2 - 6); hullS.closePath();
    const hull = new THREE.ExtrudeGeometry(hullS, { depth: 2.6, bevelEnabled: true, bevelThickness: 0.3, bevelSize: 0.25, bevelSegments: 3, curveSegments: 10 }); hull.rotateX(-PI / 2); hull.translate(0, -1.2, 0);
    const pos = hull.attributes.position; for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); if (y < 0) { pos.setX(i, pos.getX(i) * (0.78 + 0.22 * smooth(-1.5, 0.4, y))); } } hull.computeVertexNormals();
    g.add(new THREE.Mesh(hull, envMat(std({ vertexColors: false, color: 0x1d3e72, metalness: 0.5, roughness: 0.35 }))));
    const white = envMat(std({ vertexColors: false, color: 0xf4f2ec, metalness: 0.35, roughness: 0.35 })), glass = envMat(new THREE.MeshStandardMaterial({ color: 0x1a2a36, metalness: 0.9, roughness: 0.08 }));
    const deck1 = new THREE.Mesh(rbox(Wf - 0.8, 2.4, Lf - 8, 0.5), white); deck1.position.set(0, 2.6, -1.5); g.add(deck1);
    [-1, 1].forEach((s) => { const w = new THREE.Mesh(new THREE.PlaneGeometry(Lf - 10, 1.0), glass); w.position.set(s * ((Wf - 0.8) / 2 + 0.02), 2.9, -1.5); w.rotation.y = s * PI / 2; g.add(w); });
    const wh = new THREE.Mesh(rbox(3.6, 1.9, 2.8, 0.3), white); wh.position.set(0, 4.75, 6.2); g.add(wh); const whg = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.9), glass); whg.position.set(0, 5.0, 7.62); g.add(whg);
    const top = []; top.push([new THREE.BoxGeometry(Wf - 0.9, 0.08, Lf - 9), 0x8a6a4a, 0, 3.84, -2]); for (let z = -12; z < 4.5; z += 1.25) [-1, 1].forEach((s) => top.push([new THREE.CylinderGeometry(0.03, 0.03, 1, 6), 0xdcdcdc, s * (Wf / 2 - 0.5), 4.35, z])); [-1, 1].forEach((s) => top.push([new THREE.CylinderGeometry(0.04, 0.04, Lf - 9, 6), 0xdcdcdc, s * (Wf / 2 - 0.5), 4.85, -2, PI / 2, 0, 0]));
    for (let z = -10; z < 3; z += 2.2) top.push([new THREE.BoxGeometry(2.2, 0.08, 0.5), 0x8a6a4a, -1.2, 4.3, z], [new THREE.BoxGeometry(2.2, 0.5, 0.06), 0x8a6a4a, -1.2, 4.6, z - 0.24], [new THREE.BoxGeometry(2.2, 0.08, 0.5), 0x8a6a4a, 1.2, 4.3, z], [new THREE.BoxGeometry(2.2, 0.5, 0.06), 0x8a6a4a, 1.2, 4.6, z - 0.24]);
    top.push([new THREE.CylinderGeometry(0.5, 0.6, 2.2, 14), 0xc8302a, 0, 5.4, 3.2], [new THREE.CylinderGeometry(0.05, 0.05, 4.5, 6), 0xdcdcdc, 0, 7.6, 6.4], [new THREE.TorusGeometry(0.35, 0.08, 6, 14), 0xe87020, Wf / 2 - 0.42, 3.0, -6, 0, PI / 2, 0], [new THREE.TorusGeometry(0.35, 0.08, 6, 14), 0xe87020, -Wf / 2 + 0.42, 3.0, -6, 0, PI / 2, 0]);
    g.add(new THREE.Mesh(merge(top), envMat(std({ roughness: 0.5 }))));
    [-1, 1].forEach((s) => g.add(decal(livery(['SEASIDE FERRY'], { fg: '#f4f2ec', size: 60, weight: 800 }), 6, 0.9, s * (Wf / 2 + 0.33), 0.4, -1, s * PI / 2)));
    const navR = glowSprite(0xff2020, 0.8, 0), navG = glowSprite(0x20ff40, 0.8, 0), mast = glowSprite(0xffffff, 0.8, 0); navR.position.set(-Wf / 2, 4.9, 6.2); navG.position.set(Wf / 2, 4.9, 6.2); mast.position.set(0, 9.9, 6.4); g.add(navR, navG, mast); this.navs = [navR, navG, mast];
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; }); C.scene.add(g); this.g = g; this.L = Lf;
    // the route (bow first all the way, a turn at the airport pier)
    // Castle Harbour (moored at the pier tip, bow south) → down the channel → under the Harbour Bridge → Airport Pier →
    // back up the far side of the channel → a turn north of the lighthouse rock → home
    const raw = [[-149, -60], [-149, -90], [-150, -180], [-160, -330], [-172, -451], [-215, -515], [-336, -548], [-336, -600], [-336, -652], [-300, -684], [-232, -640], [-210, -540], [-212, -451], [-215, -320], [-213, -150], [-206, -14], [-179, 18], [-150, -8]];
    this.path = roundPath(raw, 22, true); const d = { cum: [0] }; for (let i = 1; i < this.path.length; i++) d.cum.push(d.cum[i - 1] + Math.hypot(this.path[i][0] - this.path[i - 1][0], this.path[i][1] - this.path[i - 1][1])); this.cum = d.cum; this.len = d.cum[d.cum.length - 1];
    const sAt = (x, z) => { let b = 0, bd = 1e9; for (let s = 0; s < this.len; s += 0.5) { const o = this.at(s, {}); const dd = Math.hypot(o.x - x, o.z - z); if (dd < bd) { bd = dd; b = s; } } return b; };
    this.docks = [{ name: 'Castle Harbour', s: sAt(-149, -90), px: -141.5, pz: -90, py: 0 }, { name: 'Airport Pier', s: sAt(-336, -600), px: -342.5, pz: -600, py: PIER.y }];
    this.s = this.docks[0].s; this.v = 0; this.dwell = 20; this.at_ = this.docks[0]; this.h = this.at(this.s, {}).h;
    this.pier();
  },
  pier() {
    // a timber pier off the airport island, with piles, rails and a ferry sign
    const p = [[new THREE.BoxGeometry(PIER.x1 - PIER.x0, 0.25, PIER.z1 - PIER.z0), 0x8a6a4a, (PIER.x0 + PIER.x1) / 2, PIER.y - 0.12, (PIER.z0 + PIER.z1) / 2]];
    for (let x = PIER.x0 + 2; x <= PIER.x1; x += 3) [PIER.z0, PIER.z1].forEach((z) => p.push([new THREE.CylinderGeometry(0.18, 0.2, 4, 8), 0x5a4030, x, PIER.y - 2, z], [new THREE.BoxGeometry(0.08, 1, 0.08), 0x6a5040, x, PIER.y + 0.5, z]));
    [PIER.z0, PIER.z1].forEach((z) => p.push([new THREE.BoxGeometry(PIER.x1 - PIER.x0 - 2, 0.08, 0.08), 0x6a5040, (PIER.x0 + PIER.x1) / 2 + 1, PIER.y + 1.0, z]));
    C.scene.add(new THREE.Mesh(merge(p), std({ roughness: 0.85 })));
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshStandardMaterial({ map: textTex(['⛴  Ferry · Castle Harbour'], { w: 512, h: 128, bg: '#1d3e72', size: 40 }) })); sign.position.set(PIER.x0 + 1.5, PIER.y + 2.4, PIER.z1 + 0.05); C.scene.add(sign);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6), std({ vertexColors: false, color: 0x55595f })); post.position.set(PIER.x0 + 1.5, PIER.y + 1.1, PIER.z1 + 0.04); C.scene.add(post);
    // the island's edge opens onto the pier; rails keep you on it
    const edge = C.colliders.find((c) => c.x1 <= -360.5 && c.x2 >= -358.5 && c.x2 < -357 && c.z1 < PIER.z0 && c.z2 > PIER.z1);
    if (edge) { const top = Object.assign({}, edge, { z1: PIER.z1 + 0.2 }); edge.z2 = PIER.z0 - 0.2; C.colliders.push(top); }
    C.colliders.push({ x1: PIER.x0, x2: PIER.x1, z1: PIER.z0 - 0.4, z2: PIER.z0 + 0.05, on: true, fl: -1 }, { x1: PIER.x0, x2: PIER.x1, z1: PIER.z1 - 0.05, z2: PIER.z1 + 0.4, on: true, fl: -1 }, { x1: PIER.x1 - 0.05, x2: PIER.x1 + 0.4, z1: PIER.z0, z2: PIER.z1, on: true, fl: -1 });
  },
  at(s, o) { s = ((s % this.len) + this.len) % this.len; const c = this.cum; let lo = 0, hi = c.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= s) lo = m; else hi = m; } const a = this.path[lo], b = this.path[hi], t = (s - c[lo]) / ((c[hi] - c[lo]) || 1); o.x = lerp(a[0], b[0], t); o.z = lerp(a[1], b[1], t); o.h = Math.atan2(b[0] - a[0], b[1] - a[1]); return o; },
  step(dt, now) {
    if (!this.g) return; const o = this.at(this.s, this._o || (this._o = {}));
    if (this.dwell > 0) { this.dwell -= dt; this.v = 0; if (this.dwell <= 0) { Snd.tone(196, 1.2, 0.05, 'sawtooth'); this.at_ = null; } }
    else { const ss = ((this.s % this.len) + this.len) % this.len, nd = this.docks.map((d) => ({ d, k: ((d.s - ss - 3) % this.len + this.len) % this.len + 3 })).sort((a, b) => a.k - b.k)[0]; const want = Math.min(7, Math.sqrt(2 * 0.35 * Math.max(0, nd.k - 3.3)) + 0.3); this.v += clamp(want - this.v, -0.6 * dt, 0.5 * dt); this.s += this.v * dt; if (nd.k < 3.6) { this.dwell = 25; this.at_ = nd.d; this.s = nd.d.s; } }
    this.h = this.h + wrapA(o.h - this.h) * Math.min(1, dt * 0.8); const bob = Math.sin(now / 1300) * 0.08, roll = Math.sin(now / 1700) * 0.02;
    this.g.position.set(o.x, 0.1 + bob, o.z); this.g.rotation.set(0, this.h, 0); this.g.rotateZ(roll); const k = dark() > 0.3 ? 1 : 0; this.navs.forEach((n) => { n.material.opacity = k; });
  },
  candidate() { if (!this.at_) return null; const P = C.player, d = this.at_; if (Math.hypot(P.x - d.px, P.z - d.pz) < 6) return { label: '⛴  Board the ferry · ' + (d === this.docks[0] ? 'to the Airport Pier' : 'round the lighthouse to Castle Harbour'), run: () => this.ride() }; return null; },
  ride() {
    const self = this, seat = new THREE.Vector3(1.2, 5.6, -4.5), eye = new THREE.Vector3();
    C.startRide({ sitting: true, noJoyExit: true, ferry: true, exitLabel: '🚶  Go ashore', canExit: () => !!self.at_ && self.dwell < 23,
      start() { C.toast('⛴  All aboard! Drag to look around', 3200); View.start({ eye: () => (self.g.updateMatrixWorld(), self.g).localToWorld(eye.copy(seat)), base: () => self.h + PI / 2, follow: () => ({ x: self.g.position.x, y: 3.6, z: self.g.position.z, h: self.h, d: 36, high: true }), inLabel: '🪑 Deck', text: () => '⛴ Seaside Ferry' + (self.at_ ? ' · at ' + self.at_.name : ' · under way') }); },
      step() { const v = self.g.localToWorld(eye.set(1.2, 4.35, -4.5)); C.player.x = v.x; C.player.z = v.z; C.player.y = v.y; C.player.heading = self.h + PI / 2; C.player.fl = 0; if ((View._t = (View._t || 0) + 1) % 20 === 0) View.text(); },
      exit() { View.stop(); const d = self.at_ || self.docks[0]; C.player.x = d.px; C.player.z = d.pz; C.player.y = d.py; C.collide(C.player); } });
  },
};
L.Ferry = Ferry;
const groundHook = () => {   // the pier is ground you can stand on
  const tryHook = () => { if (!window.TownRail || !TownRail.groundY || TownRail.groundY.__life) return !!(window.TownRail && TownRail.groundY && TownRail.groundY.__life);
    const og = TownRail.groundY; const f = (x, z) => { const g = og(x, z); if (x > PIER.x0 - 0.5 && x < PIER.x1 && z > PIER.z0 && z < PIER.z1) return Math.max(g, PIER.y); if (L.extraGround) { const e = L.extraGround(x, z); if (e != null) return e; } return g; }; f.__life = true; f.__metro = og.__metro; TownRail.groundY = f; return true; };
  if (!tryHook()) { const iv = setInterval(() => { if (tryHook()) clearInterval(iv); }, 250); setTimeout(() => clearInterval(iv), 60000); }
};

/* ════════════════════ postboxes ════════════════════ */
const POSTBOXES = [[9, -55], [22, -150], [-14, -237.5], [13.6, -311], [-62, -527], [-378.6, -660], [-104, -86]];
const Post = {
  build() {
    const g = merge([[new THREE.CylinderGeometry(0.3, 0.32, 1.3, 20), 0xb8161a, 0, 0.75, 0], [new THREE.SphereGeometry(0.31, 20, 10, 0, PI * 2, 0, PI / 2), 0xb8161a, 0, 1.4, 0], [new THREE.CylinderGeometry(0.36, 0.36, 0.12, 20), 0x1a1a1a, 0, 0.06, 0], [new THREE.CylinderGeometry(0.33, 0.33, 0.06, 20), 0x1a1a1a, 0, 1.38, 0], [new THREE.BoxGeometry(0.3, 0.05, 0.05), 0x111111, 0, 1.15, 0.3], [new THREE.BoxGeometry(0.22, 0.16, 0.02), 0xf2d21a, 0, 0.85, 0.315]]);
    const im = new THREE.InstancedMesh(g, envMat(std({ metalness: 0.4, roughness: 0.35 })), POSTBOXES.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    this.spots = POSTBOXES.map(([x, z]) => { let px = x, pz = z; if (C.insideWall && C.insideWall(px, pz, 0.5)) { for (let r = 1; r < 6; r++) { const a = [[r, 0], [-r, 0], [0, r], [0, -r]].find(([dx, dz]) => !C.insideWall(x + dx, z + dz, 0.5)); if (a) { px = x + a[0]; pz = z + a[1]; break; } } } return [px, pz]; });
    this.spots.forEach(([x, z], i) => { im.setMatrixAt(i, M.compose(v.set(x, deckY(x, z), z), q, one)); C.colliders.push({ x1: x - 0.33, x2: x + 0.33, z1: z - 0.33, z2: z + 0.33, on: true, fl: -1, soft: true }); });
    im.castShadow = true; C.scene.add(im);
  },
  candidate() { const P = C.player; for (const [x, z] of this.spots) if (Math.hypot(P.x - x, P.z - z) < 1.6) { const who = C.me === 'M' ? 'Jaggu' : 'Malavika'; return { label: '✉️  Post a letter to ' + who, run: () => { try { C.openChat(); } catch (e) {} C.toast('✉️  Write your letter, it goes straight to ' + who, 2800); } }; } return null; },
};

/* ════════════════════ the departures board at the terminal ════════════════════ */
const FLIGHTS = { airliner: ['RA 214', 'London Heathrow'], turboprop: ['SC 088', 'Lisbon'], bizjet: ['CJ 007', 'Nice Côte d’Azur'], skyhawk: ['G-SKYH', 'Coastal sightseeing'], heli: ['CA 01', 'Harbour tour'] };
const Board = {
  build() {
    const [cv, g] = C.mkCanvas(1024, 512); this.cv = cv; this.g = g; this.tex = C.canvasTex(cv);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 3.6), new THREE.MeshBasicMaterial({ map: this.tex })); m.position.set(-381.55, 6.6, -628); m.rotation.y = PI / 2; C.scene.add(m);
    const fr = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.9, 7.5), std({ vertexColors: false, color: 0x1a1c1e, metalness: 0.6 })); fr.position.set(-381.75, 6.6, -628); C.scene.add(fr); this.draw();
  },
  rows() {
    const OPS = TM.OPS, now = new Date(), out = []; if (!OPS) return out;
    OPS.list.forEach((a, i) => { const f = FLIGHTS[a.type] || ['SA ' + (100 + i), 'Regional']; const k = a.plan && a.plan[a.li] ? a.plan[a.li].k : 'park';
      const st = k === 'park' ? (a.boarding ? 'Boarding · Gate ' + (a.home && a.home.gate ? a.home.gate : 'A' + (i + 1)) : 'On time') : k === 'push' ? 'Gate closed' : k === 'taxi' ? 'Taxiing' : k === 'takeoff' ? 'Departing' : k === 'fly' ? 'Departed' : k === 'final' || k === 'land' ? 'Landing' : k === 'taxiIn' ? 'Arrived' : 'Scheduled';
      const mins = k === 'park' ? Math.max(5, Math.round(((a.parkT || 60) - (a.lt || 0)) / 60 * 10)) : 0, t = new Date(now.getTime() + mins * 60000);
      out.push({ time: t.toTimeString().slice(0, 5), f: f[0], to: f[1], st, gate: 'A' + (i + 1), hot: /Boarding|Departing/.test(st) }); });
    return out;
  },
  draw() {
    const g = this.g; g.fillStyle = '#0a0c10'; g.fillRect(0, 0, 1024, 512); g.fillStyle = '#ffffff'; g.font = '700 44px system-ui,sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('✈  Departures', 28, 44); g.textAlign = 'right'; g.fillStyle = '#ffd34a'; g.fillText(new Date().toTimeString().slice(0, 5), 996, 44);
    g.fillStyle = '#2a2f38'; g.fillRect(20, 80, 984, 3); g.font = '600 26px system-ui,sans-serif'; g.fillStyle = '#9aa3ad'; g.textAlign = 'left'; ['Time', 'Flight', 'Destination', 'Gate', 'Status'].forEach((h, i) => g.fillText(h, [28, 150, 300, 690, 780][i], 104));
    this.rows().slice(0, 6).forEach((r, i) => { const y = 160 + i * 56; g.fillStyle = i % 2 ? '#10141a' : '#0d1116'; g.fillRect(20, y - 26, 984, 52); g.font = '600 32px monospace'; g.fillStyle = '#ffd34a'; g.fillText(r.time, 28, y); g.fillText(r.f, 150, y); g.font = '600 32px system-ui,sans-serif'; g.fillStyle = '#f2f2f2'; g.fillText(r.to, 300, y); g.fillText(r.gate, 690, y); g.fillStyle = r.hot ? (Math.floor(performance.now() / 600) % 2 ? '#7cff9a' : '#3fd06a') : '#c8d0d8'; g.fillText(r.st, 780, y); });
    this.tex.needsUpdate = true;
  },
  announce() { const r = this.rows().find((x) => x.hot) || this.rows()[0]; return r ? 'Flight ' + r.f + ' to ' + r.to + ' is now ' + r.st.toLowerCase() + '.' : 'Welcome to Seaside International.'; },
  step(dt) { if ((this._t = (this._t || 0) + dt) < 1.5) return; this._t = 0; if (Math.hypot(C.player.x - TM.checkIn.x, C.player.z - TM.checkIn.z) < 150) this.draw(); },
};

/* ════════════════════ the town's own traffic: a little calmer, and the old emergency cars retire ════════════════════ */
function calmTownTraffic() {
  const cars = C.TOWN && C.TOWN.cars; if (!cars) return; const keep = [], drop = [];
  cars.forEach((c) => { if (/police|ambulance|firetruck/.test(c.kind || '')) drop.push(c); else keep.push(c); });
  while (keep.length > 4) drop.push(keep.splice(keep.length - 1, 1)[0]);   /* a quiet ring road in front of the castle */
  drop.forEach((c) => { c.g.visible = false; c.rect.on = false; c.g.position.y = -60; c.siren = 0; c.next = Infinity; });
  cars.length = 0; keep.forEach((c) => cars.push(c));
  if (window.TownPlus && TownPlus.Traffic) TownPlus.Traffic.emerg = [];
}

/* ════════════════════ styles for the little chips ════════════════════ */
function css() { const s = document.createElement('style'); s.textContent = `
.tl-chip{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:31;display:none;align-items:center;gap:10px;padding:7px 8px 7px 16px;border-radius:999px;background:rgba(18,23,46,.64);color:#fff;font:600 14px Quicksand,system-ui,sans-serif;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);white-space:nowrap;max-width:calc(100vw - 24px)}
.tl-chip .tl-tx{overflow:hidden;text-overflow:ellipsis}
.tl-chip button{border:0;border-radius:999px;min-height:32px;padding:5px 12px;background:rgba(255,255,255,.18);color:#fff;font:600 13px Quicksand,system-ui,sans-serif;cursor:pointer}
.tl-chip button:focus-visible{outline:2px solid #ffd7a8;outline-offset:2px}
/* phones: the top of the screen belongs to the castle's back button, title, menu, coins and the round map,
   so ride and flight info sits just below them, to the right of the round map, on one line that never overflows */
@media (max-width:760px){
.tl-chip,.ol-chip{top:calc(env(safe-area-inset-top,0px) + 226px)!important;left:10px!important;right:10px!important;transform:none!important;max-width:none!important;justify-content:space-between!important;gap:6px!important;padding:5px 5px 5px 12px!important;font-size:13px!important;white-space:nowrap!important;overflow:hidden!important}
.tl-chip>*:first-child,.ol-chip>*:first-child{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}
.tl-chip button,.ol-chip button{flex:0 0 auto;min-height:30px!important;padding:4px 10px!important;font-size:12px!important}
.tguide{top:calc(env(safe-area-inset-top,0px) + 272px)!important;left:10px!important;right:10px!important;transform:none!important;max-width:none!important}
.ol-pil{top:calc(env(safe-area-inset-top,0px) + 270px)!important;bottom:auto!important;left:10px!important;right:auto!important;transform:none!important;font-size:11px!important;line-height:1.35;white-space:pre!important;padding:6px 10px!important}
#heroChip{top:calc(env(safe-area-inset-top,0px) + 226px)!important;left:10px!important;right:10px!important;transform:none!important}
}}`; document.head.append(s); }

/* ════════════════════ start up ════════════════════ */
L.lib = () => ({ merge, rbox, textTex, std, envMat, glowSprite, roundPath, keepRight, Driver, Drivers, Models, People, View, Snd, decal, livery, GLOW, hour, weekend, dark, wet, deckY, Emerg });
L.init = async function (api) {
  C = api; THREE = api.THREE; TM = window.TownMetro; if (!L.active() || !TM || !TM.MAP) return;
  GLOW = (window.TownWorld && TownWorld.glow && TownWorld.glow()) || (() => { const [cv, g] = C.mkCanvas(64, 64), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return C.canvasTex(cv); })();
  css(); groundHook();
  TM.trafficCars = TM.trafficCars || (() => []);
  const tryB = (name, f) => { try { f(); } catch (e) { console.warn('[life] ' + name, e); } };
  tryB('people', () => People.build()); tryB('peds', () => Peds.build());
  tryB('head', () => Head.build()); tryB('bus', () => Bus.build()); tryB('taxi', () => Taxi.build()); tryB('emerg', () => Emerg.build()); tryB('trucks', () => Trucks.build());
  tryB('wash', () => Wash.build()); tryB('rain', () => Rain.build()); tryB('ferry', () => Ferry.build()); tryB('post', () => Post.build()); tryB('board', () => Board.build()); tryB('calm', () => calmTownTraffic());
  C.candidateHooks.push(() => { if (!C.player.out || C.ride) return null; return Bus.candidate() || Taxi.candidate() || Ferry.candidate() || Post.candidate(); });
  C.menuExtras.push(() => ({ label: '🚕  Call a taxi', run: () => { if (C.closeOverlay) C.closeOverlay(); if (window.TownMap) TownMap.open({ taxi: true }); else Taxi.call(null); } }));
  C.menuExtras.push(() => ({ label: '🚗  Find my car', run: () => { if (C.closeOverlay) C.closeOverlay(); Park.find(); } }));
  let last = performance.now();
  C.frameHooks.push((dt, now) => {
    dt = Math.min(dt || 0.016, 0.1); now = now || performance.now();
    const st = (n, f) => { try { f(); } catch (e) { if (!L['_e' + n]) { L['_e' + n] = 1; console.warn('[life] ' + n, e); } } };
    st('peds', () => Peds.step()); st('people', () => People.step(dt)); st('head', () => Head.step(dt)); st('bus', () => Bus.step(dt)); st('taxi', () => Taxi.step(dt)); st('emerg', () => Emerg.step(dt, now)); st('trucks', () => Trucks.step(dt, now));
    st('wash', () => Wash.step(dt)); st('rain', () => Rain.step(dt)); st('ferry', () => Ferry.step(dt, now)); st('park', () => Park.step()); st('board', () => Board.step(dt)); st('snd', () => Snd.step(dt, now));
    // everything driving tells the city's cars where it is
    TM.Drivers = Drivers;
  });
  // new glows (made later by other plug-ins) are kept glare-free too; the pools of lamplight on the ground stay as they are
  try { const LT = window.TownPlus && TownPlus.Lights; if (LT && LT.pools) LT.pools.material.userData.noFade = true; } catch (e) {}
  Glow.sweep(); setTimeout(() => Glow.sweep(), 4000); setInterval(() => Glow.sweep(), 15000);
  window.__life = L; L._dev = { People, Peds, Bus, Taxi, Emerg, Trucks, Wash, Park, Ferry, Board, Drivers, View, Head, Glow };
};
})();
