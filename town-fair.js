/* town-fair.js — Sunnyfield Park, the theme park beside the Fairground station: the Red Kestrel roller coaster
   (a real lap worked out from gravity, with a loop), the Timber Falls log flume and a dodgems hall you can drive in.
   Needs town-life (LB), town-places (PL) and town-south (S). Loaded after town-lines.js. */
(function () {
'use strict';
const TF = window.TownFair = {};
let C = null, THREE = null, S = null, LB = null, PL = null, G = null;
const PI = Math.PI, R = Math.random, RR = (a, b) => a + R() * (b - a), RP = (a) => a[Math.floor(R() * a.length)], clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const active = () => !!(window.TownRail && TownRail.active && TownRail.active() && window.TownMetro && TownMetro.active && TownMetro.active());
const MOBILE = matchMedia('(pointer:coarse)').matches || innerWidth < 760;
const near = (x, z, r) => { const c = C.camera.position; return (c.x - x) * (c.x - x) + (c.z - z) * (c.z - z) < r * r; };
const now = () => Date.now() / 1000 + (TF._ff || 0);
const NIGHT = [];
const ZONE = (x, z) => x > 131 && x < 189 && z > -19 && z < 99 && Math.hypot(x - 168, z - 62) > 9;
(window.TOWN_SITES = window.TOWN_SITES || []).push({ active, flat: (x, z, h) => h, near: () => false, keepClear: (x, z) => x > 130 && x < 206 && z > -20 && z < 112 });

/* ── a figure for ride seats (they tip and roll with the car, which the town's crowd can't) ── */
function figure(p, x, y, z, o) {
  o = o || {}; const sk = o.skin || RP([0xf1d0b5, 0xe2b896, 0xc8956c, 0x8a5a3a]), sh = o.shirt || RP([0xc8322a, 0x2a5a9a, 0xe8b030, 0x3a8a5a, 0xe8e4da, 0x7a4a9a, 0xe87a4a]), hr = o.hair || RP([0x1a1410, 0x4a3020, 0x8a5a30, 0xc8a060]), pa = o.pants || RP([0x23283a, 0x3a4a6a, 0x4a4036]);
  p.add(new THREE.CylinderGeometry(0.155, 0.13, 0.5, 9), sh, x, y + 0.28, z, 0, 0, 0, 1, 1, 0.72).add(new THREE.SphereGeometry(0.112, 10, 8), sk, x, y + 0.72, z + 0.01, 0, 0, 0, 0.95, 1.12, 1).add(new THREE.SphereGeometry(0.119, 10, 6, 0, PI * 2, 0, PI * 0.55), hr, x, y + 0.745, z - 0.008, -0.2).add(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 6), sk, x, y + 0.57, z);
  [-1, 1].forEach((s) => { p.add(new THREE.CylinderGeometry(0.068, 0.06, 0.42, 7), pa, x + s * 0.085, y + 0.05, z + 0.2, PI / 2); if (o.up) p.add(new THREE.CylinderGeometry(0.045, 0.048, 0.3, 6), sh, x + s * 0.215, y + 0.6, z + 0.05, 0.2, 0, -s * 0.25).add(new THREE.CylinderGeometry(0.034, 0.04, 0.28, 6), sk, x + s * 0.26, y + 0.87, z + 0.12, 0.25, 0, -s * 0.05); else p.add(new THREE.CylinderGeometry(0.048, 0.042, 0.3, 6), sh, x + s * 0.205, y + 0.37, z + 0.1, -0.7).add(new THREE.CylinderGeometry(0.038, 0.034, 0.26, 6), sk, x + s * 0.19, y + 0.24, z + 0.3, -1.2); });
}

/* ── a smooth closed track: points → even samples → gently smoothed, with a frame at every sample ── */
function smoothLoop(raw, step, sm, keep) {
  let P = raw.map((q) => new THREE.Vector3(q[0], q[1], q[2])); const crv = new THREE.CatmullRomCurve3(P, true, 'centripetal'), L = crv.getLength(), n = Math.round(L / step); crv.arcLengthDivisions = 2000; crv.updateArcLengths();
  P = crv.getSpacedPoints(n); P.pop(); const N = P.length;
  for (let it = 0; it < sm; it++) { const Q = P.map((p, i) => { const k = keep ? keep(p) : 1, a = P[(i - 1 + N) % N], b = P[(i + 1) % N]; return p.clone().lerp(a.clone().add(b).multiplyScalar(0.5), 0.5 * k); }); P = Q; }
  const c2 = new THREE.CatmullRomCurve3(P, true, 'catmullrom', 0.5); c2.arcLengthDivisions = N * 4; const n2 = Math.round(c2.getLength() / step), out = c2.getSpacedPoints(n2); out.pop(); return { P: out, N: out.length, ds: c2.getLength() / out.length, len: c2.getLength() };
}
function frames(T, vAt, loopAt) {
  const { P, N, ds } = T; T.T = []; T.U = []; T.R = []; const Y = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < N; i++) T.T.push(P[(i + 1) % N].clone().sub(P[(i - 1 + N) % N]).normalize());
  let U = []; for (let i = 0; i < N; i++) { const k = T.T[(i + 2) % N].clone().sub(T.T[(i - 2 + N) % N]).multiplyScalar(1 / (4 * ds)), v = vAt(i), lp = loopAt ? loopAt(i) : null; let u; if (lp) u = lp.clone(); else { k.y = 0; u = k.multiplyScalar(v * v * 0.85).add(new THREE.Vector3(0, 9.8, 0)); const h = Math.hypot(u.x, u.z); if (h > 17) { u.x *= 17 / h; u.z *= 17 / h; } } U.push(u.normalize()); }
  for (let it = 0; it < 14; it++) U = U.map((u, i) => u.clone().multiplyScalar(2).add(U[(i - 1 + N) % N]).add(U[(i + 1) % N]).normalize());
  for (let i = 0; i < N; i++) { const t = T.T[i], u = U[i].addScaledVector(t, -U[i].dot(t)).normalize(); T.U.push(u); T.R.push(new THREE.Vector3().crossVectors(t, u).normalize()); }
}
const VA = {};
function poseAt(T, s, obj, lift) {
  s = ((s % T.len) + T.len) % T.len; const f = s / T.ds, i = Math.floor(f) % T.N, j = (i + 1) % T.N, t = f - Math.floor(f), { p, x, y, z, m } = VA; p.copy(T.P[i]).lerp(T.P[j], t); z.copy(T.T[i]).lerp(T.T[j], t).normalize(); y.copy(T.U[i]).lerp(T.U[j], t); y.addScaledVector(z, -y.dot(z)).normalize(); x.crossVectors(y, z);
  m.makeBasis(x, y, z); obj.quaternion.setFromRotationMatrix(m); obj.position.copy(p).addScaledVector(y, lift || 0); return obj;
}
// a tube of small section carried along the track at an offset (r: right, u: up)
function rail(T, oR, oU, rad, sides, every, i0, i1) {
  const pos = [], nor = [], idx = [], k = sides, step = every || 1, from = i0 || 0, to = i1 == null ? T.N : i1, rows = []; for (let i = from; i < to; i += step) rows.push(i % T.N); if (i1 == null) rows.push(0); else rows.push(to % T.N);
  rows.forEach((i) => { const p = T.P[i], u = T.U[i], r = T.R[i]; for (let a = 0; a < k; a++) { const c = Math.cos(a / k * PI * 2), s = Math.sin(a / k * PI * 2), nx = r.x * c + u.x * s, ny = r.y * c + u.y * s, nz = r.z * c + u.z * s; pos.push(p.x + r.x * oR + u.x * oU + nx * rad, p.y + r.y * oR + u.y * oU + ny * rad, p.z + r.z * oR + u.z * oU + nz * rad); nor.push(nx, ny, nz); } });
  for (let i = 0; i < rows.length - 1; i++) for (let a = 0; a < k; a++) { const b = (a + 1) % k, q = i * k; idx.push(q + a, q + b, q + k + a, q + b, q + k + b, q + k + a); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
function mergeI(gs) { let n = 0, m = 0; gs.forEach((g) => { n += g.attributes.position.count; m += g.index.count; }); const P = new Float32Array(n * 3), N = new Float32Array(n * 3), I = new Uint32Array(m); let o = 0, k = 0; gs.forEach((g) => { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); for (let i = 0; i < g.index.count; i++) I[k++] = g.index.getX(i) + o; o += g.attributes.position.count; }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g; }

/* ════════════════════ THE RED KESTREL ════════════════════ */
const KC = { sx: 176, z0: 41, z1: 15, cars: 5, gap: 2.35, dwell: 16 };
function coasterPath() {
  const p = [[176, 2.2, 41], [176, 2.2, 34], [176, 2.2, 27], [176, 2.2, 20], [176, 2.2, 14.5]];
  // up the lift hill, round the crest and down the big drop
  for (let i = 1; i <= 7; i++) p.push([176, lerp(3.4, 27, i / 7), lerp(10.5, -20, i / 7)]); p.push([177, 28.4, -25.5], [180, 28.6, -29.5], [184.5, 28.2, -29.5], [188.6, 25.8, -25], [190, 20.5, -18], [190, 13.5, -11], [190, 7, -4], [190, 3.6, 4], [190, 3.1, 11]);
  // the loop
  const r = 7.4; for (let k = 0; k <= 16; k++) { const a = k / 16 * PI * 2; p.push([190 + 3.6 * (a / (2 * PI)), 3.1 + r * (1 - Math.cos(a)), 23 + Math.sin(a) * r * 0.92]); }
  // out round the south curve, high and steeply banked, over the log flume
  p.push([194.5, 3.6, 38], [198, 7, 50], [202, 13, 62], [203, 15.5, 74], [199, 15, 87], [190, 12.5, 98], [178, 9.6, 104], [165, 10.6, 105], [152, 13, 101], [141, 13.4, 92], [135.6, 10, 80], [134.6, 5, 68], [134.8, 3.4, 57], [135, 5.8, 46], [135, 9.6, 36], [135, 10.8, 28], [135, 9.4, 20], [135, 5.2, 9], [135.6, 3.4, 0], [138.6, 4.4, -8.5], [144.6, 6.8, -11.5], [149.8, 8.8, -7.5], [151, 9.4, 1], [151, 9.0, 12], [151, 8.6, 23], [151, 8.2, 33], [153.4, 7.8, 42], [159, 6.9, 47.4], [166, 5.4, 49.3], [172, 3.6, 48.6], [175.4, 2.5, 45.6]);
  const flat = (q) => (Math.abs(q.x - 176) < 1.2 && q.z < 40 && q.z > 15 && q.y < 3 ? 0 : 1); const T = smoothLoop(p, 0.5, 10, flat); KC.T = T;
  // find the station, then let gravity do the work: chain up the hill, coast round, brakes home
  let s0 = 0, bd = 1e9; T.P.forEach((q, i) => { const d = Math.hypot(q.x - 176, q.z - 28) + Math.abs(q.y - 2.2) * 3; if (d < bd) { bd = d; s0 = i; } }); KC.s0 = s0 * T.ds;
  const v = [], N = T.N, mid = KC.cars * KC.gap / 2; let top = 0, ty = -1; T.P.forEach((q, i) => { if (q.y > ty) { ty = q.y; top = i; } }); let sp = 0.2, phase = 0; const V = new Array(N);
  for (let k = 0; k < N; k++) {
    const i = (s0 + k) % N, y = T.P[(i + 0) % N].y, y2 = T.P[(i + 1) % N].y, left = (N - k) * T.ds; const k2 = ((top - s0 + N) % N);
    if (k * T.ds < 15) sp = Math.min(3.2, Math.sqrt(sp * sp + 2 * 1.1 * T.ds)); else if (k < k2 + 6) sp += clamp(3.6 - sp, -0.1, 0.1); else { sp = Math.sqrt(Math.max(9, sp * sp + 2 * 9.8 * (y - y2) - 2 * T.ds * (0.16 + 0.0011 * sp * sp))); const lim = Math.sqrt(2 * 3.4 * Math.max(0.03, left - 0.2)); if (left < 60) sp = Math.min(sp, lim + 0.12, left < 24 ? 5 + left * 0.3 : 99); }
    V[i] = Math.max(0.16, sp);
  }
  KC.V = V; const cx = 23; frames(T, (i) => V[i], (i) => { const q = T.P[i]; if (q.x > 189.2 && q.x < 194.4 && q.z > 14.5 && q.z < 31.5) { const c = new THREE.Vector3(0, 3.1 + 7.4 - q.y, cx - q.z); const a = Math.abs(T.T[i].y) > 0.16 || q.y > 6 ? 1 : 0; if (a) return c; } return null; });
  const tm = [0]; for (let k = 0; k < N; k++) tm.push(tm[k] + T.ds / V[(s0 + k) % N]); KC.tm = tm; KC.lap = tm[N]; KC.per = KC.lap + KC.dwell;
}
const kcAt = (t) => { t = ((t % KC.per) + KC.per) % KC.per; if (t < KC.dwell) return { k: 0, wait: KC.dwell - t }; t -= KC.dwell; const a = KC.tm; let lo = 0, hi = a.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m] <= t) lo = m; else hi = m; } return { k: lo + (t - a[lo]) / (a[hi] - a[lo]), wait: 0, v: KC.V[(Math.round(KC.s0 / KC.T.ds) + lo) % KC.T.N] }; };
function buildCoaster() {
  coasterPath(); const T = KC.T, st = MOBILE ? 2 : 1;
  const red = S.env(new THREE.MeshStandardMaterial({ color: 0xc2261f, metalness: 0.35, roughness: 0.35 })), wht = S.env(new THREE.MeshStandardMaterial({ color: 0xeeece6, metalness: 0.3, roughness: 0.4 }));
  const rl = new THREE.Mesh(mergeI([rail(T, -0.52, 0, 0.062, MOBILE ? 5 : 7, st), rail(T, 0.52, 0, 0.062, MOBILE ? 5 : 7, st), rail(T, 0, -0.42, 0.17, MOBILE ? 6 : 9, st)]), red); rl.castShadow = true; rl.frustumCulled = false; G.add(rl);
  // cross ties: a triangle from the spine up to each rail
  const tp = new PL.Parts(); [-1, 1].forEach((s) => tp.add(new THREE.BoxGeometry(0.06, 0.62, 0.09), 0xc2261f, s * 0.26, -0.2, 0, 0, 0, -s * 0.88)); tp.box(0, -0.03, 0, 1.0, 0.05, 0.07, 0xc2261f); const tg = LB.merge(tp.p), nT = Math.floor(T.N / 2.6), tie = new THREE.InstancedMesh(tg, S.env(S.std({ metalness: 0.35, roughness: 0.4 })), nT), d = new THREE.Object3D(); for (let i = 0; i < nT; i++) { poseAt(T, i * T.len / nT, d); d.updateMatrix(); tie.setMatrixAt(i, d.matrix); } tie.castShadow = !MOBILE; tie.frustumCulled = false; G.add(tie);
  // supports: tapered white columns on concrete feet, paired and braced where the track is high; never on a path, a rail or in the station
  const p = new PL.Parts(), blocked = (x, z) => (Math.abs(x - 138) < 1.9 && (Math.abs(z - 34) < 1.9 || Math.abs(z - 20.4) < 1.9)) || (Math.abs(z - 27) < 3.2 && x < 172) || (Math.abs(x - 171) < 2.6 && z < 44 && z > -20) || (Math.abs(x - 156) < 2 && z > 26 && z < 80) || (x > 152.5 && x < 169.5 && z > 1 && z < 22) || Math.hypot(x - 168, z - 62) < 9.5 || (window.TownRail && TownRail.near(x, z, 3.4)) || (x > 141 && x < 190 && z > 75 && z < 93) || Math.hypot((x - 146.6) / 11.5, (z - 85) / 9.2) < 1 || (Math.abs(x - 178) < 6 && z > 12 && z < 42);
  const placed = []; for (let i = 0; i < T.N; i += 6) {
    const q = T.P[i], u = T.U[i], r = T.R[i]; if (q.y < 2.2 || u.y < 0.5) continue; if (placed.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 8.4 && Math.abs(o.y - q.y) < 7)) continue;
    const tx = q.x - u.x * 0.45, ty = q.y - u.y * 0.45, tz = q.z - u.z * 0.45, hr = Math.hypot(r.x, r.z) || 1, rx = r.x / hr, rz = r.z / hr, tall = q.y > 9, legs = tall ? [-1, 1] : [0], sprd = tall ? q.y * 0.13 + 0.6 : 0; if (legs.some((s) => blocked(q.x + rx * s * sprd, q.z + rz * s * sprd))) continue; placed.push({ x: q.x, y: q.y, z: q.z });
    legs.forEach((s) => { const bx = q.x + rx * s * sprd, bz = q.z + rz * s * sprd, g = strut(bx, 0.2, bz, tx, ty, tz, tall ? 0.17 : 0.2, 0.13); p.add(g, 0xeeece6, 0, 0, 0); p.cyl(bx, 0, bz, 0.42, 0.5, 0.34, 0xa8a49a, 14); if (bx < 190) PL.col(bx - 0.3, bz - 0.3, bx + 0.3, bz + 0.3, { soft: true, top: 6 }); });
    if (tall) for (let h = 0.3; h < 0.85; h += 0.27) { const w = sprd * (1 - h), y = ty * h; p.add(strut(q.x + rx * w, y, q.z + rz * w, q.x - rx * w, y, q.z - rz * w, 0.07, 0.07), 0xeeece6, 0, 0, 0); }
  }
  // the loop hangs from two tall masts
  [[193.9, 23, 1], [189.4, 23, -1]].forEach(([x, z, s]) => { const bx = x + s * 2.2; if (!(window.TownRail && TownRail.near(bx, z, 3))) { p.add(strut(bx, 0.2, z, 191.8 + s * 0.4, 17.5, z, 0.24, 0.14), 0xeeece6, 0, 0, 0).cyl(bx, 0, z, 0.55, 0.65, 0.4, 0xa8a49a, 14); } });
  // the lift hill's catwalk and handrail
  for (let i = 0; i < 34; i++) { const t = i / 34, y = lerp(3.2, 26.6, t), z = lerp(10.5, -19.6, t); p.box(177.15, y - 0.25, z, 0.7, 0.05, 0.8, 0x8a9096).box(177.5, y + 0.35, z, 0.04, 1.1, 0.04, 0xeeece6); } p.add(strut(177.5, 4.1, 10.5, 177.5, 27.5, -19.6, 0.03, 0.03), 0xeeece6, 0, 0, 0);
  // the station: a raised deck, a red and white striped roof, gates and a big sign
  p.box(173.2, 0, 28, 3.6, 1.35, 27, 0xb0744a).box(173.2, 1.35, 28, 3.6, 0.06, 27, 0xc89a68).box(178.7, 0, 28, 3.2, 1.35, 27, 0xb0744a).box(178.7, 1.35, 28, 3.2, 0.06, 27, 0xc89a68).box(176, 0, 28, 2.0, 0.6, 27, 0x5a5046); p.box(174.86, 1.41, 28, 0.22, 0.02, 27, 0xf2c230);
  for (let k = 0; k <= 4; k++) { const z = 15.6 + k * 6.2; [171.7, 180.1].forEach((x) => p.cyl(x, 0, z, 0.12, 0.14, 5.6, 0xeeece6, 12)); }
  for (let k = 0; k < 10; k++) { const z = 41 - (k + 0.5) * 2.6; [-1, 1].forEach((s) => p.add(new THREE.BoxGeometry(5.1, 0.12, 2.6), k % 2 ? 0xc2261f : 0xf4f0e6, 175.9 + s * 2.4, 6.15, z, 0, 0, -s * 0.24)); }
  for (let k = 0; k < 5; k++) for (const o of [-0.55, 0.55]) p.box(174.6, 1.41, 33.4 - k * KC.gap + o, 0.06, 0.95, 0.9, 0x3a4a6a);
  for (let k = 0; k < 7; k++) p.box(171.25, 0, 43.4 - k * 0.42, 2.2, 1.35 * (1 - k / 7), 0.42, 0xb0aca2);   // steps are at the south end
  p.mesh(S.env(S.std({ roughness: 0.55, metalness: 0.15 })), G);
  const sg = PL.sign(['RED KESTREL'], { w: 1024, h: 220, bg: '#8a1510', fg: '#ffe6a8', size: 150, weight: 900 }, 9.4, 2.0); sg.position.set(171.4, 7.3, 28); sg.rotation.y = -PI / 2; G.add(sg);
  PL.col(171.3, 14.4, 174.9, 14.7); PL.col(174.9, 14.5, 180.4, 41.5, { ymin: -1, ymax: 9 }); [[171.3, 171.5]].forEach(([a, b]) => PL.col(a, 14.5, b, 38.6)); 
  // the train: a pointed nose, padded seats, lap bars, and riders with their arms up
  KC.cars_ = []; const paintM = S.env(S.std({ metalness: 0.45, roughness: 0.25 })), body = (lead) => { const q = new PL.Parts(); const g = new THREE.CylinderGeometry(0.62, 0.62, 2.0, 18, 1, false, PI / 2, PI); g.rotateX(PI / 2); g.rotateZ(PI); q.box(0, 0.12, 0, 1.24, 0.42, 2.05, 0xd42a20).box(0, 0.54, 0, 1.3, 0.07, 2.08, 0xf2c230).box(0, -0.02, 0, 0.9, 0.16, 1.7, 0x20242a);
    [-0.42, 0.52].forEach((z) => { q.box(0, 0.5, z - 0.12, 1.1, 0.16, 0.5, 0x23262e).box(0, 0.6, z - 0.38, 1.1, 0.78, 0.14, 0x23262e); [-0.3, 0.3].forEach((x) => { q.cyl(x, 1.2, z - 0.38, 0.13, 0.13, 0.26, 0x23262e, 10); q.add(new THREE.TorusGeometry(0.16, 0.035, 6, 12, PI), 0xf2c230, x, 0.92, z + 0.12, PI / 2); }); });
    if (lead) { const n = new THREE.SphereGeometry(0.66, 18, 12, 0, PI * 2, 0, PI / 2); n.rotateX(PI / 2); q.add(n, 0xd42a20, 0, 0.36, 1.0, 0, 0, 0, 0.96, 0.62, 1.5).add(new THREE.SphereGeometry(0.09, 8, 6), 0xfff6d8, -0.3, 0.44, 1.75).add(new THREE.SphereGeometry(0.09, 8, 6), 0xfff6d8, 0.3, 0.44, 1.75).box(0, 0.62, 1.3, 0.12, 0.26, 0.9, 0xf2c230); }
    [-0.7, 0.7].forEach((z) => [-0.52, 0.52].forEach((x) => { q.add(new THREE.CylinderGeometry(0.11, 0.11, 0.09, 12).rotateZ(PI / 2), 0x101214, x, 0.14, z).add(new THREE.CylinderGeometry(0.08, 0.08, 0.09, 10).rotateX(0), 0x101214, x * 1.18, 0.0, z); })); return q; };
  for (let c = 0; c < KC.cars; c++) { const g = new THREE.Group(), q = body(c === 0); [-0.42, 0.52].forEach((z, ri) => [-0.3, 0.3].forEach((x, xi) => { if (c === 0 && ri === 1) return; if (R() < 0.75) figure(q, x, 0.62, z - 0.1, { up: R() < 0.7 }); })); const m = q.mesh(paintM, g); m.castShadow = true; G.add(g); KC.cars_.push(g); }
  // the two of you ride in front: a companion sits beside you only while you're aboard
  const cp = new PL.Parts(); figure(cp, -0.3, 0.62, 0.42, { up: true }); const cg = new THREE.Group(); cp.mesh(paintM, cg); cg.visible = false; KC.cars_[0].add(cg); KC.mate = cg;
  // light chasers up the lift hill and round the loop
  const pts = []; for (let i = 0; i < T.N; i += 5) { const q = T.P[i], u = T.U[i], r = T.R[i]; pts.push(q.x + r.x * 0.62 - u.x * 0.05, q.y + r.y * 0.62 - u.y * 0.05, q.z + r.z * 0.62 - u.z * 0.05); } const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); const lc = new Float32Array(pts.length); lg.setAttribute('color', new THREE.BufferAttribute(lc, 3)); KC.lights = new THREE.Points(lg, new THREE.PointsMaterial({ size: 1.1, map: LB.GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); KC.lights.frustumCulled = false; G.add(KC.lights);
}
function strut(x0, y0, z0, x1, y1, z1, r0, r1) { const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), d = b.clone().sub(a), L = d.length(), g = new THREE.CylinderGeometry(r1, r0, L, 10); g.translate(0, L / 2, 0); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()))); g.translate(x0, y0, z0); return g; }
TF.strut = strut; TF.figure = figure;
let ctClank = 0;
function coasterStep(dt) {
  if (!KC.cars_) return; const vis = near(168, 30, 520); if (!vis && !KC.riding) return; const st = kcAt(now()), T = KC.T, base = KC.s0 + st.k * T.ds; KC.st = st; KC.s = base;
  KC.cars_.forEach((g, i) => poseAt(T, base + ((KC.cars - 1) / 2 - i) * KC.gap, g, 0.16));
  const y = KC.cars_[0].position.y, sn = LB.Snd; if (sn && sn.tone && (KC.riding || near(168, 30, 90)) && !st.wait && (ctClank -= dt) < 0) { const lift = st.v < 4.4 && y > 3; ctClank = lift ? 0.24 : 0.13; if (lift) sn.tone(190, 0.05, 0.035, 'square'); else sn.tone(52 + st.v * 3.4, 0.15, Math.min(0.06, 0.0022 * st.v) * (KC.riding ? 1 : 0.6), 'sawtooth'); }
}
function rideCoaster() {
  const eye = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), car = KC.cars_[0]; let left = false, best = 0;
  C.startRide({ sitting: true, noJoyExit: true, coaster: true, exitLabel: '🚶  Step off', canExit: () => KC.st && KC.st.wait > 0.5 && (left || KC.st.wait < KC.dwell - 0.5),
    start() { KC.riding = true; KC.mate.visible = true; C.toast('🎢  Bars down! Drag to look around. Tap “Outside” to watch the train', 4000);
      LB.View.start({ eye: () => car.localToWorld(eye.set(0.3, 1.36, 0.5)), base: () => 0, pitch: 0, inLabel: '🎢 Front seat', frame(cam, yaw, pitch) { car.updateMatrixWorld(); cam.position.copy(car.localToWorld(eye.set(0.3, 1.36, 0.5))); q.setFromEuler(e.set(pitch, yaw + PI, 0)); cam.quaternion.copy(car.quaternion).multiply(q); }, text: () => '🎢 Red Kestrel · ' + (KC.st.wait > 0 ? 'leaving in ' + Math.ceil(KC.st.wait) + ' s' : Math.round((KC.st.v || 0) * 3.6) + ' km/h · ' + Math.max(0, Math.round(car.position.y)) + ' m') }); },
    step() { const P = C.player; P.x = car.position.x; P.z = car.position.z; P.y = car.position.y + 0.3; P.fl = 0; P.heading = Math.atan2(KC.T.T[Math.floor(KC.s / KC.T.ds) % KC.T.N].x, KC.T.T[Math.floor(KC.s / KC.T.ds) % KC.T.N].z); if (!KC.st.wait) { left = true; best = Math.max(best, KC.st.v || 0); } else if (left && !this.said) { this.said = true; C.toast('🎢  ' + Math.round(best * 3.6) + ' km/h, one loop, and you kept your hat on. Stay aboard to go again!', 4200); } if ((LB.View._t = (LB.View._t || 0) + 1) % 8 === 0) LB.View.text(); },
    exit() { KC.riding = false; KC.mate.visible = false; LB.View.stop(); const P = C.player; P.x = 173; P.z = 31; P.y = 1.4; P.heading = -PI / 2; P.fl = 0; C.collide(P); } });
}

/* ════════════════════ TIMBER FALLS ════════════════════ */
const FL = { N: 4, dwell: 9, W: 1.5 };
function buildFlume() {
  // one loop: the loading dock, round the bend, up the conveyor, along the top and down the big drop into the pool
  const pts = [[152, 1.0, 79], [158, 1.0, 79], [164, 1.0, 79], [170, 1.0, 79], [176, 1.0, 79], [181, 1.0, 79.4], [184.6, 1.0, 81.6], [185.4, 1.0, 85], [183, 1.1, 88.2], [179, 2.0, 89], [174, 5.3, 89], [169, 8.9, 89], [165.5, 10.6, 89], [162, 10.9, 89], [159, 10.6, 89], [156.4, 9.0, 89], [152.6, 5.2, 89], [149.4, 2.0, 89], [146.4, 0.9, 88.6], [143.6, 0.85, 86.6], [142.6, 0.85, 83.8], [143.8, 0.9, 80.8], [147, 0.95, 79.2]];
  const T = smoothLoop(pts, 0.4, 5); FL.T = T; frames(T, () => 0.5); let s0 = 0, bd = 1e9; T.P.forEach((q, i) => { const d = Math.hypot(q.x - 160, q.z - 79); if (d < bd) { bd = d; s0 = i; } }); FL.s0 = s0;
  const N = T.N, V = [], iAt = (x, z, y) => { let b = 0, d = 1e9; T.P.forEach((q, i) => { const e = Math.hypot(q.x - x, q.z - z, (q.y - y) * 0.5); if (e < d) { d = e; b = i; } }); return b; }, top = (iAt(160, 89, 10.8) - s0 + N) % N, foot = (iAt(148.4, 89, 1.4) - s0 + N) % N, lift = (iAt(180, 89, 1.6) - s0 + N) % N; let v = 0.3; FL.foot = foot;
  for (let k = 0; k < N; k++) { const i = (s0 + k) % N, y = T.P[i].y, y2 = T.P[(i + 1) % N].y; if (k < lift) v += clamp(2.0 - v, -0.1, 0.05); else if (k < top) v += clamp(1.7 - v, -0.05, 0.05); else if (k < foot) v = Math.sqrt(Math.max(3, v * v + 2 * 8.4 * (y - y2))); else v = Math.max(1.5, v - 0.42 * T.ds * Math.max(0.4, v * 0.33)); const left = (N - k) * T.ds; if (left < 5) v = Math.min(v, 0.25 + left * 0.4); V[i] = v; }
  FL.V = V; const tm = [0]; for (let k = 0; k < N; k++) tm.push(tm[k] + T.ds / V[(s0 + k) % N]); FL.tm = tm; FL.per = tm[N] + FL.dwell; FL.N = Math.max(3, Math.min(5, Math.floor(FL.per / (FL.dwell + 5))));
  // the trough: rounded timber-lined channel, swept along the loop
  const prof = [[-1.12, 0.62], [-1.12, -0.3], [-0.92, 0.62], [-0.88, 0.1], [-0.6, -0.22], [0.6, -0.22], [0.88, 0.1], [0.92, 0.62], [1.12, 0.62], [1.12, -0.3], [-1.12, -0.3]];
  const sweepP = (list, col, uvS) => { const pos = [], idx = [], uv = []; for (let i = 0; i <= N; i++) { const q = T.P[i % N], r = T.R[i % N], hr = Math.hypot(r.x, r.z); list.forEach(([o, y], j) => { pos.push(q.x + r.x / hr * o, q.y + y, q.z + r.z / hr * o); uv.push(i * T.ds / uvS, j / (list.length - 1)); }); } const m = list.length; for (let i = 0; i < N; i++) for (let j = 0; j < m - 1; j++) { const k = i * m + j; idx.push(k, k + 1, k + m, k + 1, k + m + 1, k + m); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };
  const wood = PL.cvTex(256, 256, (g) => { PL.noiseFill(g, 256, 256, '#7d5636', 0.16, 9000); for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(30,16,8,.5)'; g.fillRect(0, i * 43, 256, 3); g.fillStyle = 'rgba(255,220,170,.08)'; g.fillRect(0, i * 43 + 4, 256, 5); } }, [1, 2]);
  const wm = new THREE.MeshStandardMaterial({ map: wood, roughness: 0.85, side: THREE.DoubleSide }), tr = new THREE.Mesh(sweepP([[-1.12, -0.3], [-1.12, 0.62], [-0.92, 0.62], [-0.88, 0.1], [-0.6, -0.22], [0.6, -0.22], [0.88, 0.1], [0.92, 0.62], [1.12, 0.62], [1.12, -0.3], [-1.12, -0.3]], 0, 3), wm); tr.castShadow = tr.receiveShadow = true; G.add(tr);
  const wt = PL.cvTex(256, 256, (g) => { g.fillStyle = '#4f97a4'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 260; i++) { g.strokeStyle = 'rgba(255,255,255,' + RR(0.05, 0.4) + ')'; g.lineWidth = RR(1, 3); const x = R() * 256, y = R() * 256; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 16, y + RR(-6, 6), x + RR(24, 60), y); g.stroke(); } }, [1, 1]);
  FL.wm = S.env(new THREE.MeshStandardMaterial({ map: wt, roughness: 0.12, metalness: 0.15, transparent: true, opacity: 0.9 })); const wa = new THREE.Mesh(sweepP([[-0.86, 0.14], [0.86, 0.14]].reverse(), 0, 3.2), FL.wm); FL.wm.side = THREE.DoubleSide; G.add(wa); FL.wt = wt;
  // the splash pool round the foot of the drop
  const p = new PL.Parts(), pool = new THREE.Shape(); pool.absellipse(0, 0, 9.6, 7.2, 0, PI * 2); const pm = new THREE.Mesh(new THREE.ShapeGeometry(pool, 48), FL.wm); pm.rotation.x = -PI / 2; pm.position.set(146.6, 0.62, 85); G.add(pm); { const u = pm.geometry.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) / 5, u.getY(i) / 5); }
  for (let k = 0; k < 44; k++) { const a = k / 44 * PI * 2; if (Math.abs(Math.sin(a)) < 0.02) continue; const x = 146.6 + Math.cos(a) * 9.9, z = 85 + Math.sin(a) * 7.5; if (T.P.some((q) => q.y < 3 && Math.hypot(q.x - x, q.z - z) < 1.7)) continue; p.add(PL.blob(RR(0.55, 0.95), k), RP([0x8d8577, 0x7a7468, 0x9a9284]), x, 0.3, z, 0, R() * 6, 0, 1.2, 0.85, 1); PL.col(x - 0.6, z - 0.6, x + 0.6, z + 0.6); }
  // the trestle: timber bents with cross braces under the high part
  for (let i = 0; i < N; i += 7) { const q = T.P[i], r = T.R[i], hr = Math.hypot(r.x, r.z), rx = r.x / hr, rz = r.z / hr; if (q.y < 0.6) continue; const b = q.y - 0.3; [-1, 1].forEach((s) => p.add(strut(q.x + rx * s * (1.0 + b * 0.09), 0, q.z + rz * s * (1.0 + b * 0.09), q.x + rx * s * 0.95, b, q.z + rz * s * 0.95, 0.13, 0.11), 0x6e4a2c, 0, 0, 0)); if (b > 2.2) for (let h = 0; h < b - 1.2; h += 2.4) { const w0 = 1 + (b - h) * 0.09, w1 = 1 + (b - Math.min(b, h + 2.4)) * 0.09; p.add(strut(q.x - rx * w0, h + 0.2, q.z - rz * w0, q.x + rx * w1, Math.min(b, h + 2.4), q.z + rz * w1, 0.07, 0.07), 0x5e3e24, 0, 0, 0).add(strut(q.x + rx * w0, h + 0.2, q.z + rz * w0, q.x - rx * w1, Math.min(b, h + 2.4), q.z - rz * w1, 0.07, 0.07), 0x5e3e24, 0, 0, 0); } }
  // a log mill straddles the top, a dock below, a fence round the channel
  p.box(163.4, 0, 91.2, 6.4, 0.2, 0.3, 0x5e3e24); [[160.4, 86.8], [166.6, 86.8], [160.4, 91.2], [166.6, 91.2]].forEach(([x, z]) => p.box(x, 0, z, 0.34, 13.4, 0.34, 0x5e3e24)); [86.8, 91.2].forEach((z) => p.box(163.5, 12.0, z, 6.5, 1.5, 0.16, 0x8a5e38)); [-1, 1].forEach((s) => p.add(new THREE.BoxGeometry(8, 0.18, 3.3), 0x3f5a42, 163.5, 14.0, 89 + s * 1.35, s * 0.62, 0, 0));
  p.box(160, 0, 76.4, 13, 1.1, 2.9, 0x8a5e38).box(160, 1.1, 76.4, 13, 0.06, 2.9, 0xa87848); [-1, 1].forEach((s) => { for (let k = 0; k < 4; k++) p.box(160 + s * (6.7 + k * 0.4), 0, 76.4, 0.42, 1.1 * (1 - k / 4), 2.9, 0x8a5e38); }); for (let x = 154; x <= 166; x += 3) { p.box(x, 1.1, 75.1, 0.12, 1.0, 0.12, 0x5e3e24); if (x < 166) p.box(x + 1.5, 2.0, 75.1, 3, 0.1, 0.1, 0x5e3e24); }
  p.mesh(S.std({ roughness: 0.85 }), G); const sg = PL.sign(['🪵  TIMBER FALLS'], { w: 1024, h: 190, bg: '#4a2f1a', fg: '#ffe4b0', size: 116, weight: 900 }, 6.2, 1.15); sg.position.set(163.5, 12.8, 86.7); sg.rotation.y = PI; G.add(sg); const s2 = PL.sign(['🪵  Timber Falls', 'You will get wet'], { w: 640, h: 220, bg: '#4a2f1a', fg: '#ffe4b0', size: 74, small: 0.62 }, 2.6, 0.9); s2.position.set(156.4, 2.75, 75.0); s2.rotation.y = PI; G.add(s2);
  for (let i = 0; i < N; i += 7) { const q = T.P[i]; if (q.y < 2.6) PL.col(q.x - 1.2, q.z - 1.2, q.x + 1.2, q.z + 1.2); }
  // the logs
  FL.logs = []; for (let k = 0; k < FL.N; k++) { const q = new PL.Parts(), hull = new THREE.CylinderGeometry(0.62, 0.55, 2.9, 14, 1, true, PI / 2, PI); hull.rotateX(PI / 2); hull.rotateZ(PI); q.add(hull, 0x7a4e2c, 0, 0.42, 0).add(new THREE.SphereGeometry(0.6, 14, 8, 0, PI * 2, PI / 2, PI / 2), 0x7a4e2c, 0, 0.42, 1.4, 0, 0, 0, 1, 1, 0.5).add(new THREE.CylinderGeometry(0.56, 0.56, 0.12, 14), 0xc89a68, 0, 0.36, -1.45, PI / 2).box(0, 0.06, 0, 0.86, 0.08, 2.5, 0x5e3e24); [-0.75, 0.35].forEach((z) => q.box(0, 0.22, z, 0.8, 0.14, 0.36, 0x5e3e24).box(0, 0.36, z - 0.2, 0.8, 0.4, 0.07, 0x5e3e24)); [-0.62, 0.62].forEach((x) => q.box(x, 0.4, 0, 0.09, 0.09, 2.7, 0x9a6a3e)); if (k !== 1) { figure(q, 0, 0.36, -0.7, {}); if (R() < 0.7) figure(q, 0, 0.36, 0.4, { up: true }); } const g = new THREE.Group(); q.mesh(S.std({ roughness: 0.8 }), g); G.add(g); FL.logs.push({ g, k, st: {} }); }
  // spray for the splash
  FL.spray = []; const st = PL.cvTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 1, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(235,246,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.clearRect(0, 0, 64, 64); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); });
  const sn = MOBILE ? 60 : 130, geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(sn * 3).fill(-99), 3)); FL.sp = new THREE.Points(geo, new THREE.PointsMaterial({ map: st, size: 0.85, transparent: true, opacity: 0.75, depthWrite: false, color: 0xf4faff })); FL.sp.frustumCulled = false; G.add(FL.sp); for (let i = 0; i < sn; i++) FL.spray.push({ t: 9, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0 });
}
const flAt = (t, o) => { t = ((t % FL.per) + FL.per) % FL.per; if (t < FL.dwell) { o.k = 0; o.wait = FL.dwell - t; o.v = 0; return o; } t -= FL.dwell; const a = FL.tm; let lo = 0, hi = a.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (a[m] <= t) lo = m; else hi = m; } o.k = lo + (t - a[lo]) / (a[hi] - a[lo]); o.wait = 0; o.v = FL.V[(FL.s0 + lo) % FL.T.N]; return o; };
function flumeStep(dt, t) {
  if (!FL.logs) return; const vis = near(162, 84, 260); if (!vis && !FL.riding) return; const T = FL.T; FL.wt.offset.x -= dt * 0.55;
  FL.logs.forEach((L) => { const was = L.st.k; flAt(now() + L.k * FL.per / FL.N, L.st); const s = (FL.s0 + L.st.k) * T.ds; poseAt(T, s, L.g, 0.08 + Math.sin(t / 420 + L.k * 2) * 0.02); if (was != null && was < FL.foot && L.st.k >= FL.foot && L.st.k < FL.foot + 14) splash(L.g.position, L === FL.riding); });
  const pos = FL.sp.geometry.attributes.position; let any = false; FL.spray.forEach((q, i) => { if (q.t > 1.5) { if (q.y > -90) { q.y = -99; pos.setXYZ(i, 0, -99, 0); any = true; } return; } any = true; q.t += dt; q.vy -= 9.8 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < 0.5) q.t = 9; pos.setXYZ(i, q.x, q.y, q.z); }); if (any) pos.needsUpdate = true;
}
function splash(p, mine) { FL.spray.forEach((q) => { const a = R() * PI * 2, sp = RR(1, 4.5); q.t = 0; q.x = p.x - RR(0, 1.5); q.y = 0.9; q.z = p.z + RR(-0.8, 0.8); q.vx = -3 + Math.cos(a) * sp; q.vz = Math.sin(a) * sp * 1.2; q.vy = RR(3, 8); }); if (LB.Snd && (mine || near(150, 86, 60))) LB.Snd.hiss(1.4, mine ? 0.2 : 0.08); if (mine) C.toast('💦  SPLASH! Soaked from head to toe', 2600); }
function rideFlume(L) {
  const eye = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'); let left = false;
  C.startRide({ sitting: true, noJoyExit: true, exitLabel: '🚶  Climb out', canExit: () => L.st.wait > 0.6,
    start() { FL.riding = L; C.toast('🪵  Keep your hands inside the log… and don’t wear anything you love', 3600); LB.View.start({ eye: () => L.g.localToWorld(eye.set(0, 1.28, 0.1)), base: () => 0, pitch: -0.08, inLabel: '🪵 Log', frame(cam, yaw, pitch) { L.g.updateMatrixWorld(); cam.position.copy(L.g.localToWorld(eye.set(0, 1.28, 0.1))); q.setFromEuler(e.set(pitch, yaw + PI, 0)); cam.quaternion.copy(L.g.quaternion).multiply(q); }, text: () => '🪵 Timber Falls · ' + (L.st.wait > 0 ? 'at the dock' : Math.round(L.st.v * 3.6) + ' km/h') }); },
    step() { const P = C.player; P.x = L.g.position.x; P.z = L.g.position.z; P.y = L.g.position.y + 0.1; P.fl = 0; const t = FL.T.T[Math.floor(FL.s0 + L.st.k) % FL.T.N]; P.heading = Math.atan2(t.x, t.z); if (!L.st.wait) left = true; if ((LB.View._t = (LB.View._t || 0) + 1) % 10 === 0) LB.View.text(); },
    exit() { FL.riding = null; LB.View.stop(); const P = C.player; P.x = 160; P.z = 76.2; P.y = 1.16; P.heading = PI; P.fl = 0; C.collide(P); } });
}

/* ════════════════════ THE DODGEMS ════════════════════ */
const DG = { x: 161, z: 11.5, w: 15.4, d: 17.4, cars: [], sparks: 0, bumps: 0 };
function buildDodgems() {
  const p = new PL.Parts(), { x, z, w, d } = DG, x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
  p.box(x, 0, z, w + 1.6, 0.18, d + 1.6, 0x4a4650).box(x, 0.18, z, w, 0.03, d, 0x54585e); const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, d), S.env(new THREE.MeshStandardMaterial({ map: PL.cvTex(256, 256, (g) => { PL.noiseFill(g, 256, 256, '#59606a', 0.1, 5000); g.strokeStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 40; i++) { g.lineWidth = RR(1, 3); g.beginPath(); g.arc(R() * 256, R() * 256, RR(20, 90), R() * 6, R() * 6 + 1.4); g.stroke(); } }, [3, 3]), roughness: 0.5, metalness: 0.12, envMapIntensity: 0.4 }))); fl.rotation.x = -PI / 2; fl.position.set(x, 0.225, z); fl.receiveShadow = true; G.add(fl);
  [[x, z0, w + 0.5, 0.35], [x, z1, w + 0.5, 0.35], [x0, z, 0.35, d + 0.5], [x1, z, 0.35, d + 0.5]].forEach(([a, b, c, e]) => { p.box(a, 0.18, b, c, 0.42, e, 0x1a1c20).box(a, 0.6, b, c, 0.06, e, 0xf2c230); });
  for (const a of [x0 - 0.5, x, x1 + 0.5]) for (const b of [z0 - 0.5, z1 + 0.5]) p.cyl(a, 0.18, b, 0.15, 0.17, 4.6, 0xf2f0ea, 14).cyl(a, 0.18, b, 0.26, 0.28, 0.5, 0x8a2a6a, 14); for (const a of [x0 - 0.5, x1 + 0.5]) p.cyl(a, 0.18, z, 0.15, 0.17, 4.6, 0xf2f0ea, 14);
  p.box(x, 4.5, z, w + 1.4, 0.07, d + 1.4, 0x3a3e46); [[x, z0 - 0.75, w + 1.9, 0.14], [x, z1 + 0.75, w + 1.9, 0.14], [x0 - 0.75, z, 0.14, d + 1.7], [x1 + 0.75, z, 0.14, d + 1.7]].forEach(([a, b, c, e]) => p.box(a, 4.35, b, c, 1.5, e, 0x7a1f5e));
  for (let k = 0; k < 9; k++) { const a = x0 + (k + 0.5) * w / 9; [z0 - 0.84, z1 + 0.84].forEach((b) => p.box(a, 4.42, b, w / 9 - 0.24, 0.12, 0.06, 0xf2c230).box(a, 5.64, b, w / 9 - 0.24, 0.12, 0.06, 0xf2c230)); }
  p.add(new THREE.ConeGeometry(Math.hypot(w, d) / 2 + 0.6, 2.6, 4, 1, false, PI / 4), 0x9a2a72, x, 7.1, z, 0, 0, 0, w / Math.hypot(w, d) * 1.41, 1, d / Math.hypot(w, d) * 1.41); p.mesh(S.env(S.std({ roughness: 0.45, metalness: 0.2 })), G);
  [[x, z1 + 0.86, 0], [x, z0 - 0.86, PI]].forEach(([a, b, ry]) => { const s = PL.sign(['DODGEMS'], { w: 1024, h: 170, bg: '#7a1f5e', fg: '#ffe08a', size: 140, weight: 900 }, 7.2, 1.16); s.position.set(a, 5.1, b); s.rotation.y = ry; G.add(s); });
  PL.col(x0 - 0.2, z0 - 0.2, x1 + 0.2, z0 + 0.2); PL.col(x0 - 0.2, z1 - 0.2, x - 1.4, z1 + 0.2); PL.col(x + 1.4, z1 - 0.2, x1 + 0.2, z1 + 0.2); PL.col(x0 - 0.2, z0, x0 + 0.2, z1); PL.col(x1 - 0.2, z0, x1 + 0.2, z1);
  const pal = [0xc8322a, 0x1f6fa8, 0xe8a020, 0x2f8a5a, 0x7a3a9a, 0xe86a2a, 0x18a0a8, 0xd04a7a];
  for (let k = 0; k < 8; k++) {
    const q = new PL.Parts(), sh = new THREE.Shape(); sh.absellipse(0, 0, 0.62, 0.92, 0, PI * 2); const tub = new THREE.ExtrudeGeometry(sh, { depth: 0.36, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.08, bevelSegments: 3, curveSegments: 18 }); tub.rotateX(-PI / 2); q.add(tub, pal[k], 0, 0.2, 0);
    q.add(new THREE.TorusGeometry(0.8, 0.13, 10, 28), 0x16181c, 0, 0.24, 0, PI / 2, 0, 0, 1, 1.32, 1).add(new THREE.SphereGeometry(0.5, 14, 8, 0, PI * 2, 0, PI / 2), pal[k], 0, 0.6, 0.52, 0, 0, 0, 1, 0.5, 0.8).box(0, 0.6, -0.32, 0.8, 0.14, 0.4, 0x2a1a20).box(0, 0.68, -0.58, 0.84, 0.56, 0.14, 0x2a1a20).add(new THREE.TorusGeometry(0.15, 0.022, 6, 16), 0x16181c, 0, 0.94, 0.18, -0.9).add(new THREE.SphereGeometry(0.07, 8, 6), 0xfff6d8, -0.26, 0.68, 0.88).add(new THREE.SphereGeometry(0.07, 8, 6), 0xfff6d8, 0.26, 0.68, 0.88).cyl(0, 0.7, -0.78, 0.022, 0.022, 3.7, 0xb8bcc0, 6).box(0, 4.38, -0.78, 0.08, 0.05, 0.36, 0xb8bcc0);
    const g = new THREE.Group(), m = q.mesh(S.env(S.std({ metalness: 0.45, roughness: 0.28 })), g); G.add(g); let fig = null; if (k > 0) { const f = new PL.Parts(); figure(f, 0, 0.66, -0.3, {}); fig = f.mesh(S.std({ roughness: 0.8 }), g); }
    DG.cars.push({ g, k, x: x + (k % 4 - 1.5) * 3.2, z: z + (k < 4 ? -4 : 4), h: k < 4 ? 0 : PI, vx: 0, vz: 0, tx: 0, tz: 0, t: 0, st: 0, fig });
  }
  DG.spark = LB.glowSprite(0x9ad0ff, 0.9, 0); G.add(DG.spark);
}
function dodgemStep(dt) {
  if (!DG.cars.length || (!near(DG.x, DG.z, 130) && !DG.riding)) return; const X = DG.w / 2 - 0.95, Z = DG.d / 2 - 1.05;
  DG.cars.forEach((c) => {
    let gas = 0, steer = 0;
    if (c === DG.riding) { gas = DG.in[1]; steer = -DG.in[0]; } else if (c.k === 0) { c.vx *= 0.9; c.vz *= 0.9; } else {
      c.t -= dt; if (c.t < 0) { c.t = RR(1.2, 3.2); const tg = R() < 0.55 ? RP(DG.cars) : null; c.tx = tg && tg !== c ? tg.x - DG.x : RR(-X, X); c.tz = tg && tg !== c ? tg.z - DG.z : RR(-Z, Z); c.rev = R() < 0.1 ? 0.7 : 0; }
      const a = Math.atan2(c.tx + DG.x - c.x, c.tz + DG.z - c.z); let da = a - c.h; while (da > PI) da -= 2 * PI; while (da < -PI) da += 2 * PI; steer = clamp(da * 1.6, -1, 1); gas = c.rev > 0 ? -0.6 : 0.85; if (c.rev > 0) c.rev -= dt;
    }
    const sp = c.vx * Math.sin(c.h) + c.vz * Math.cos(c.h); c.h += steer * 2.3 * dt * clamp(Math.abs(sp) / 1.1 + 0.25, 0, 1) * (sp < -0.3 ? -1 : 1);
    c.vx += Math.sin(c.h) * gas * 5.6 * dt; c.vz += Math.cos(c.h) * gas * 5.6 * dt; const f = c.vx * Math.sin(c.h) + c.vz * Math.cos(c.h), lx = c.vx - Math.sin(c.h) * f, lz = c.vz - Math.cos(c.h) * f, kf = Math.exp(-1.15 * dt), kl = Math.exp(-5.5 * dt); c.vx = Math.sin(c.h) * f * kf + lx * kl; c.vz = Math.cos(c.h) * f * kf + lz * kl;
    c.x += c.vx * dt; c.z += c.vz * dt; const rx = c.x - DG.x, rz = c.z - DG.z; if (Math.abs(rx) > X) { c.x = DG.x + Math.sign(rx) * X; hit(c, Math.abs(c.vx)); c.vx *= -0.55; } if (Math.abs(rz) > Z) { c.z = DG.z + Math.sign(rz) * Z; hit(c, Math.abs(c.vz)); c.vz *= -0.55; }
  });
  for (let i = 0; i < DG.cars.length; i++) for (let j = i + 1; j < DG.cars.length; j++) { const a = DG.cars[i], b = DG.cars[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 0.01; if (d > 1.86) continue; const nx = dx / d, nz = dz / d, o = (1.86 - d) / 2; a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o; const rv = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (rv > 0) { const J = rv * 0.92; a.vx -= nx * J; a.vz -= nz * J; b.vx += nx * J; b.vz += nz * J; hit(a, rv, b); } }
  DG.cars.forEach((c) => { c.g.position.set(c.x, 0.2, c.z); c.g.rotation.set(0, c.h, 0); if (c.shake > 0) { c.shake -= dt; c.g.rotation.z = Math.sin(c.shake * 50) * 0.05 * c.shake * 3; } });
  if (DG.sparks > 0) { DG.sparks -= dt; DG.spark.material.opacity = Math.max(0, DG.sparks * 5) * (R() < 0.7 ? 1 : 0.2); } else if (R() < dt * 1.5) { const c = RP(DG.cars); DG.spark.position.set(c.x - Math.sin(c.h) * 0.78, 4.5, c.z - Math.cos(c.h) * 0.78); DG.sparks = 0.2; } else DG.spark.material.opacity = 0;
}
function hit(a, v, b) { if (v < 0.7) return; a.shake = 0.3; if (b) b.shake = 0.3; const me = a === DG.riding || b === DG.riding; if (me && b) DG.bumps++; if (LB.Snd && LB.Snd.tone && (me || near(DG.x, DG.z, 26))) LB.Snd.tone(82, 0.14, Math.min(0.09, 0.02 * v) * (me ? 1 : 0.5), 'square'); }
function rideDodgem() {
  const c = DG.cars[0], eye = new THREE.Vector3(); let t = 90;
  C.startRide({ sitting: true, noJoyExit: true, exitLabel: '🧍  Climb out',
    start() { DG.riding = c; DG.in = [0, 0]; DG.bumps = 0; if (C.kitDpad) C.kitDpad(true); C.toast('💥  90 seconds! ↑ to go, ← → to steer. Bump everyone', 4000); LB.View.start({ mode: 'in', eye: () => eye.set(c.x - Math.sin(c.h) * 2.5, 2.5, c.z - Math.cos(c.h) * 2.5), base: () => c.h, pitch: -0.3, inLabel: '🚗 Chase', text: () => '💥 Dodgems · ' + Math.ceil(Math.max(0, t)) + ' s · ' + DG.bumps + ' bumps' }); },
    step(dt, mx, my) { DG.in = [mx || 0, my || 0]; t -= dt; const P = C.player; P.x = c.x; P.z = c.z; P.y = 0.4; P.heading = c.h; P.fl = 0; if ((LB.View._t = (LB.View._t || 0) + 1) % 10 === 0) LB.View.text(); if (t <= 0) C.endRide(); },
    exit() { const n = DG.bumps, win = n >= 12 ? 6 : n >= 6 ? 3 : 0; DG.riding = null; if (C.kitDpad) C.kitDpad(false); LB.View.stop(); const P = C.player; P.x = DG.x; P.z = DG.z + DG.d / 2 + 1.5; P.y = 0; P.heading = 0; C.collide(P); C.toast('💥  ' + n + ' bumps!' + (win ? ' The crew hands you a prize: ' + win + ' 🪙' : ' 12 wins a prize'), 3400); if (win) S.earn(win, 'Dodgems prize 💥'); } });
}

/* ════════════════════ THE PARK ROUND THEM ════════════════════ */
const ST = [[146, 33.5, '🍿 Popcorn', ['#c8283a', '#f4f0e0'], 2, ['Sweet and salty, still warm', 'Buttery. You ate half before the queue ended']], [163, 33.5, '🥨 Pretzels', ['#e8a020', '#f4f0e0'], 3, ['Giant, golden and salty', 'Cinnamon sugar. Good choice']], [146, 72, '🍋 Lemonade', ['#e8c820', '#f4f0e0'], 2, ['Cloudy, cold, a sprig of mint', 'Freshly squeezed']]];
function buildPark() {
  const p = new PL.Parts(), stone = PL.cvTex(512, 512, (g) => { g.fillStyle = '#b3a48e'; g.fillRect(0, 0, 512, 512); for (let r = 0; r < 16; r++) for (let c = 0; c < 8; c++) { const v = RR(-14, 14); g.fillStyle = `rgb(${198 + v},${182 + v},${158 + v})`; g.fillRect(c * 64 + (r % 2) * 32 - 32 + 1, r * 32 + 1, 62, 30); g.fillRect(c * 64 + (r % 2) * 32 + 1, r * 32 + 1, 62, 30); } });
  const path = (x0, x1, z0, z1, y) => { const t = stone.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set((x1 - x0) / 4, (z1 - z0) / 4); const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshStandardMaterial({ map: t, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); m.rotation.x = -PI / 2; m.position.set((x0 + x1) / 2, y || 0.03, (z0 + z1) / 2); m.receiveShadow = true; G.add(m); };
  path(131.6, 171, 24, 30.4); path(168.8, 171.4, -19, 24, 0.032); path(168.8, 171.4, 30.4, 45, 0.032); path(153.8, 158.2, 30.4, 75, 0.032); path(158.2, 168, 44, 47, 0.034); path(140, 153.8, 66, 70, 0.034); path(152, 170, 72.4, 75.2, 0.036);
  // the entrance: two striped towers, a curved sign with bulbs, flags
  [[20.4], [34]].forEach(([z]) => { for (let k = 0; k < 7; k++) p.cyl(138, k * 0.95, z, 0.95, 0.95, 0.95, k % 2 ? 0xf4efe2 : 0xc2261f, 20); p.add(new THREE.ConeGeometry(1.35, 2.0, 20), 0x1f5a8a, 138, 7.65, z).add(new THREE.SphereGeometry(0.2, 10, 8), 0xf2c230, 138, 8.75, z); PL.col(137, z - 1, 139, z + 1); });
  p.box(138, 5.0, 27.2, 0.3, 0.25, 12, 0x8a6a2a); const sg = PL.sign(['SUNNYFIELD PARK'], { w: 1400, h: 230, bg: '#1f3f6a', fg: '#ffe08a', size: 146, weight: 900 }, 10.6, 1.74); sg.position.set(137.8, 6.2, 27.2); sg.rotation.y = -PI / 2; G.add(sg); const s2 = sg.clone(); s2.position.x = 138.2; s2.rotation.y = PI / 2; G.add(s2);
  p.box(138, 5.3, 27.2, 0.22, 1.86, 10.9, 0xf2c230);
  // broad steps down from the station platform
  for (let k = 0; k < 7; k++) p.box(128.9 + k * 0.42, 0, 27, 0.44, (TF.HP || 1.1) * (1 - k / 7), 6.2, 0xbdb6aa); [-1, 1].forEach((s) => { p.add(strut(128.7, 2.1, 27 + s * 3.0, 131.8, 1.0, 27 + s * 3.0, 0.035, 0.035), 0x3d4a45, 0, 0, 0); [128.8, 130.2, 131.7].forEach((x, i) => p.box(x, 0, 27 + s * 3.0, 0.05, [2.1, 1.6, 1.0][i], 0.05, 0x3d4a45)); });
  // stalls with striped awnings
  ST.forEach(([x, z, n, c, , ], i) => { const f = z > 60 ? 1 : 1; p.box(x, 0, z, 3.2, 1.05, 2.2, 0x8a5e38).box(x, 1.05, z, 3.4, 0.07, 2.4, 0xd8c8a8); [-1.55, 1.55].forEach((a) => [-1.05, 1.05].forEach((b) => p.box(x + a, 1.1, z + b, 0.09, 1.6, 0.09, 0xeeece6))); for (let k = 0; k < 8; k++) p.add(new THREE.BoxGeometry(0.47, 0.06, 3.0), parseInt(c[k % 2].slice(1), 16), x - 1.65 + k * 0.47, 2.86, z, 0.16 * f); const s = PL.sign([n], { w: 512, h: 120, bg: c[0], fg: '#ffffff', size: 66, weight: 800 }, 2.6, 0.6); s.position.set(x, 3.35, z - 1.2); s.rotation.y = PI; G.add(s); const s3 = s.clone(); s3.rotation.y = 0; s3.position.z = z - 1.18; G.add(s3); PL.col(x - 1.7, z - 1.2, x + 1.7, z + 1.2); const k = LB.People.add({ x, z: z + 0.2, h: PI, noUmb: true, cols: { shirt: 0xf4f0e6, pants: 0x2a2e3a } }); if (k) k.y = 0.05; });
  // benches, bins, lamps, flower beds, bunting
  const lamps = [], bench = (x, z, h) => { const c = Math.cos(h), s = Math.sin(h), at = (a, b) => [x + a * c + b * s, z - a * s + b * c]; const b0 = at(0, 0), b1 = at(0, -0.24); p.box(b0[0], 0.42, b0[1], 1.8, 0.06, 0.5, 0x9a6a3e, h).box(b1[0], 0.48, b1[1], 1.8, 0.46, 0.06, 0x9a6a3e, h); [-0.75, 0.75].forEach((a) => { const q = at(a, 0); p.box(q[0], 0, q[1], 0.08, 0.42, 0.46, 0x2c3034, h); }); (TF.seats = TF.seats || []).push({ x: at(-0.4, 0.06)[0], z: at(-0.4, 0.06)[1], h }, { x: at(0.4, 0.06)[0], z: at(0.4, 0.06)[1], h }); PL.col(x - 0.6, z - 0.35, x + 0.6, z + 0.35, { soft: true }); };
  [[146, 23.2, 0], [159.6, 38, -PI / 2], [159.6, 52, -PI / 2], [152.6, 58, PI / 2], [172.6, 2, -PI / 2], [172.6, -8, -PI / 2]].forEach((b) => bench(...b));
  [[140.5, 23.4], [148.6, 23.4], [140.5, 31.2], [168, 31.6], [168, 21.6], [153, 44], [159, 60], [153, 70], [168.2, 2], [168.2, -14]].forEach(([x, z]) => { p.cyl(x, 0, z, 0.06, 0.1, 3.9, 0x23303a, 12).add(new THREE.SphereGeometry(0.24, 14, 10), 0xfff4d8, x, 4.1, z).cyl(x, 0, z, 0.2, 0.24, 0.4, 0x23303a, 12); lamps.push([x, 4.1, z]); PL.col(x - 0.12, z - 0.12, x + 0.12, z + 0.12, { soft: true }); });
  const bed = (x, z, w, d) => { p.box(x, 0, z, w, 0.26, d, 0x8a8478).box(x, 0.2, z, w - 0.2, 0.1, d - 0.2, 0x4a3626); for (let k = 0; k < w * d * 5; k++) p.add(new THREE.IcosahedronGeometry(RR(0.1, 0.17), 0), RP([0xe0486a, 0xf2c230, 0xf4f0ea, 0xe87a3a, 0x9a5ac8, 0x3f7a3a, 0x3f7a3a]), x + RR(-w / 2 + 0.2, w / 2 - 0.2), RR(0.36, 0.52), z + RR(-d / 2 + 0.2, d / 2 - 0.2)); PL.col(x - w / 2, z - d / 2, x + w / 2, z + d / 2, { soft: true }); }; [[143.2, 22.4, 2.6, 1.1], [142.6, 32, 2.6, 1.1], [165.6, 22.6, 3, 1], [159.8, 45.4, 1, 2.4], [150.6, 50, 1.2, 5]].forEach((b) => bed(...b));
  const flags = [], fc = [0xc2261f, 0xf2c230, 0x1f6fa8, 0x2f8a5a, 0xf4f0ea], line = (a, b) => { const n = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.55), ry = Math.atan2(-(b[2] - a[2]), b[0] - a[0]); for (let i = 1; i < n; i++) { const t = i / n, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.17, 0, 0, 0.17, 0, 0, 0, -0.38, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2)); flags.push([g, fc[i % 5], lerp(a[0], b[0], t), lerp(a[1], b[1], t) - 0.9 * 4 * t * (1 - t) * 0.6, lerp(a[2], b[2], t), 0, ry, 0]); } };
  [[[140.5, 3.9, 23.4], [140.5, 3.9, 31.2]], [[148.6, 3.9, 23.4], [140.5, 3.9, 31.2]], [[168, 3.9, 21.6], [168, 3.9, 31.6]], [[153, 3.9, 44], [159, 3.9, 60]], [[159, 3.9, 60], [153, 3.9, 70]]].forEach(([a, b]) => line(a, b)); const fm = new THREE.Mesh(LB.merge(flags), S.std({ side: THREE.DoubleSide, roughness: 0.8 })); G.add(fm);
  p.mesh(S.std({ roughness: 0.65 }), G); S.lamps(G, lamps);
  if (window.TownLook && TownLook.on) TownLook.F.plant([[142, 40], [147, 58], [141, 62], [164, 38.5], [185, 66], [181, 95.5], [150, 95], [141.5, 47], [164, 72], [186, 52], [139, 14], [146, 14], [141, 4], [146, -3]].map(([x, z], i) => ({ k: TownLook.BROAD[i % 5], x, y: 0, z, h: 5 + (i * 37 % 10) * 0.25, ry: i })).concat([[186, 48], [187, 60], [172, 93], [156, 96], [139, 74], [142, 10]].map(([x, z], i) => ({ k: 'bush', x, y: 0, z, h: 1.2 + i % 3 * 0.2, ry: i }))), G, {});
  // visitors
  const routes = [[[130, 27], [150, 28], [168, 26], [170, 8], [170, -14]], [[131, 26], [155, 27], [156, 44], [156, 62], [155, 73]], [[170, 40], [170, 27], [156, 28], [156, 54], [146, 68]], [[133, 28.6], [146, 31.6], [163, 31.6], [170, 34], [170, 42]]]; for (let i = 0; i < (MOBILE ? 8 : 18); i++) S.Walk.add(routes[i % 4].map(([x, z]) => [x + RR(-0.9, 0.9), z + RR(-0.9, 0.9)]), { when: (h) => h > 9 && h < 23, dwell: [3, 14] });
}
function parkLights(t) { const k = S.dark ? S.dark() : 0; if (!KC.lights) return; KC.lights.material.opacity = k; if (k < 0.05 || !near(168, 30, 420)) return; const c = KC.lights.geometry.attributes.color, a = c.array, n = c.count, o = t / 1000 * 9; for (let i = 0; i < n; i++) { const w = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(i * 0.35 - o), 6), h = (i * 0.004 + t / 24000) % 1; a[i * 3] = w * (0.6 + 0.4 * Math.cos(6.28 * h)); a[i * 3 + 1] = w * (0.55 + 0.4 * Math.cos(6.28 * (h - 0.33))); a[i * 3 + 2] = w * (0.55 + 0.4 * Math.cos(6.28 * (h - 0.67))); } c.needsUpdate = true; }

function ground(x, z) {
  if (x > 128.6 && x < 131.9 && z > 23.9 && z < 30.1) return (TF.HP || 1.1) * clamp((131.8 - x) / 3.0, 0, 1);
  if (x > 171.5 && x < 174.9 && z > 14.6 && z < 41.4) return 1.41; if (x > 170.1 && x < 172.4 && z >= 40.4 && z < 43.7) return clamp((43.6 - z) / 2.9, 0, 1) * 1.41;
  if (x > 153.5 && x < 166.5 && z > 74.95 && z < 77.9) return 1.16; if (z > 74.95 && z < 77.9 && x > 151.9 && x < 168.1) return clamp(1 - (Math.abs(x - 160) - 6.5) / 1.6, 0, 1) * 1.16;
  if (Math.abs(x - DG.x) < DG.w / 2 + 0.8 && Math.abs(z - DG.z) < DG.d / 2 + 0.8) return 0.2; return null;
}
function candidates() {
  const P = C.player; if (C.ride || !P.out || (C.KIT && C.KIT.inShop) || P.x < 129 || P.x > 192 || P.z < -22 || P.z > 104) return null; const x = P.x, z = P.z;
  if (KC.st && x > 171 && x < 175 && z > 14.5 && z < 43) return KC.st.wait > 1.5 ? { label: '🎢  Ride the Red Kestrel · 4 🪙', run: async () => { if (await S.pay(4, 'Roller coaster 🎢')) rideCoaster(); } } : { label: '🎢  Train back in ' + Math.ceil(KC.per - (((now() % KC.per) + KC.per) % KC.per)) + ' s', run: () => C.toast('🎢  Next train in a moment. Watch the loop!', 2200) };
  if (FL.logs && z > 74.8 && z < 78.2 && x > 152 && x < 168) { const L = FL.logs.find((q) => q.st.wait > 1); return L ? { label: '🪵  Ride Timber Falls · 3 🪙', run: async () => { if (await S.pay(3, 'Log flume 🪵')) rideFlume(L); } } : { label: '🪵  Next log coming round the bend', run: () => C.toast('🪵  The next log is on its way', 1800) }; }
  if (DG.cars.length && Math.abs(x - DG.x) < 2.6 && z > DG.z + DG.d / 2 - 0.8 && z < DG.z + DG.d / 2 + 2.6) return { label: '💥  Drive the dodgems · 3 🪙', run: async () => { if (await S.pay(3, 'Dodgems 💥')) rideDodgem(); } };
  for (const s of ST) if (Math.abs(x - s[0]) < 2.2 && z < s[1] && z > s[1] - 3) return { label: s[2] + ' · ' + s[4] + ' 🪙', run: async () => { if (await S.pay(s[4], s[2])) C.toast(s[2].split(' ')[0] + '  ' + RP(s[5]), 2400); } };
  let b = null, bd = 1.0; (TF.seats || []).forEach((s) => { const d = Math.hypot(x - s.x, z - s.z); if (d < bd) { bd = d; b = s; } }); if (b && window.TownLines && TownLines.sitHere) return { label: '🪑  Sit down', run: () => TownLines.sitHere(b, 0) };
  return null;
}
TF.init = async function (api) {
  C = api; THREE = api.THREE; if (!active() || !window.TownSouth || !TownSouth.lib || !window.TownPlaces || !window.TownLife) return;
  S = TownSouth.lib(); LB = TownLife.lib(); PL = TownPlaces.lib(); Object.assign(VA, { p: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3(), m: new THREE.Matrix4() });
  G = new THREE.Group(); G.name = 'fair'; C.scene.add(G); TF.G = G; const tryB = (n, f) => { try { f(); } catch (e) { console.warn('[fair] ' + n, e); (TF.err = TF.err || []).push(n + ': ' + (e && e.stack || e).toString().slice(0, 400)); } };
  { const y = TownRail.groundY(126.5, 40); if (y > 0.4 && y < 2.5) TF.HP = y; } tryB('park', buildPark); tryB('coaster', buildCoaster); tryB('flume', buildFlume); tryB('dodgems', buildDodgems);
  const L = window.TownLife, og = L.extraGround; L.extraGround = (x, z) => { const h = x > 129 && x < 192 && z > -22 && z < 104 ? ground(x, z) : null; if (h != null) return h; return og ? og(x, z) : null; };
  TownSouth.teleAdd('🎢 Sunnyfield Park', 133, 27, PI / 2); if (window.TownMap) (TownMap.extraPlaces = TownMap.extraPlaces || []).push({ name: '🎢 Sunnyfield Park', x: 134, z: 27 }, { name: '🎢 Red Kestrel', x: 171, z: 43 }, { name: '🪵 Timber Falls', x: 160, z: 74 }, { name: '💥 Dodgems', x: 161, z: 22 });
  C.candidateHooks.unshift(() => { try { return candidates(); } catch (e) { return null; } });
  C.frameHooks.push((dt, t) => { try { dt = Math.min(dt || 0.016, 0.05); t = performance.now(); coasterStep(dt); flumeStep(dt, t); dodgemStep(dt); parkLights(t); } catch (e) { if (!TF._e) { TF._e = 1; console.warn('[fair] step', e); } } });
  Object.assign(TF, { KC, FL, DG, rideCoaster, rideFlume, rideDodgem }); window.__fair = TF;
};
})();
