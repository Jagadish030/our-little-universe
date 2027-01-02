/* ════════════════════════════════════════════════════════════════════════
   TOWN SEA — water that things really float on.

   • waveY(x, z): the height of the sea at any point, the same sum of waves the
     ocean shader draws, so boats, buoys and swimmers sit on what you see.
   • Vessel: a small boat simulation. Thrust, water drag, sideways drag, wind on
     the hull, a rudder that needs speed, buoyancy measured at four corners of the
     hull (so it pitches, rolls, slams and can leave the water off a crest).
   • Sails that need wind: fastest across it, slowest straight into it.
   • Foam wakes, bow spray and engine notes that follow the throttle.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
'use strict';
const TS = window.TownSea = { on: false }; let C = null, THREE = null, U = null;
const PI = Math.PI, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, wrap = (d) => Math.atan2(Math.sin(d), Math.cos(d));

/* ── the waves: the same four as in the ocean shader ── */
const WV = [[1.0, 0.25, 0.42, 46.0, 7.0, 0.55], [0.75, -0.65, 0.24, 27.0, 5.2, 0.5], [0.5, 0.9, 0.14, 15.0, 3.9, 0.45], [1.0, 0.55, 0.07, 8.5, 2.9, 0.4]].map(([x, z, a, wl, sp, q]) => { const l = Math.hypot(x, z); return { x: x / l, z: z / l, a, k: 2 * PI / wl, sp, q }; });
const DEP = { data: null, n: 0, m: 0, x0: 0, z0: 0, w: 1, h: 1 };
TS.shore = (x, z) => { let sd = C.SEA_X2 - x; if (DEP.data) { const u = (x - DEP.x0) / DEP.w, v = (z - DEP.z0) / DEP.h; if (u > 0 && u < 1 && v > 0 && v < 1) { const d = DEP.data[((v * DEP.m | 0) * DEP.n + (u * DEP.n | 0)) * 4] / 255; if (d < 0.995) sd = Math.min(sd, d * d * 160); } } return sd; };
const quay = (x, z) => { const q = U.uQuay && U.uQuay.value; if (!q) return 1; const a = Math.max(0, Math.abs(x - q.x) - q.z), b = Math.max(0, Math.abs(z - q.y) - q.w); return a > 40 || b > 40 ? 1 : smooth(1, 40, Math.hypot(a, b)); };   // calm water round Marigold Quay
TS.waveY = (x, z) => {
  const sd = TS.shore(x, z), qk = quay(x, z); if (sd <= 0) return 0; const t = U.uTime.value, kk = smooth(0, 70, sd) * (0.55 + 0.45 * smooth(80, 600, sd)) * U.uSea.value * (qk * 0.94 + 0.06); let px = x, pz = z, y = 0;
  for (let it = 0; it < 3; it++) { let ox = 0, oz = 0; y = 0; for (let i = 0; i < 4; i++) { const w = WV[i], f = w.k * (w.x * px + w.z * pz - w.sp * t), a = w.a * kk, c = Math.cos(f); ox += w.q * a * w.x * c; oz += w.q * a * w.z * c; y += a * Math.sin(f); } px = x - ox; pz = z - oz; }
  return y - 0.55 * (1 - qk);
};
/* the depth of the sea floor, baked once from height functions, for shallows, surf and calmer water round the islands */
TS.bake = (x0, z0, w, h, n, floor, more) => {   // more(x, z) → [lagoon 0..1, glowing plankton 0..1]
  const m2 = n[1] || n; n = n[0] || n; const px = new Uint8Array(n * m2 * 4), row = function* () { for (let j = 0; j < m2; j++) for (let i = 0; i < n; i++) { const d = -floor(x0 + (i + 0.5) / n * w, z0 + (j + 0.5) / m2 * h), v = Math.sqrt(clamp(d / 40, 0, 1)) * 255, k = (j * n + i) * 4, m = more ? more(x0 + (i + 0.5) / n * w, z0 + (j + 0.5) / m2 * h) : null; px[k] = v; px[k + 1] = m ? m[0] * 255 : 0; px[k + 2] = m ? m[1] * 255 : 0; px[k + 3] = 255; if (i === n - 1) yield; } };
  const use = () => { Object.assign(DEP, { data: px, n, m: m2, x0, z0, w, h }); const t = new THREE.DataTexture(px, n, m2, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; U.uDepth.value = t; U.uDR.value.set(x0, z0, w, h); };
  if (window.TownFlow) return TownFlow.later(row).then(use); for (const q of row()) void q; use();   // in slices: the sea is open water for the first few seconds, long before anyone reaches an island
};

/* ── where there is open water ── */
TS.isSea = (x, z) => {
  if (x > C.SEA_X2) return false; if (window.TownMetro && TownMetro.deckY && TownMetro.deckY(x, z) > 0) return false; if (window.townDeckAt && townDeckAt(x, z) > 0) return false; if (C.kitOnPier(x, z)) return false;
  for (const f of TS.land) if (f(x, z)) return false; return true;
};
TS.solids = [...Array.from({ length: 7 }, (_, i) => ({ x: -324 + i * 30, z: -171, r: 2.2 })), { x: -120, z: -153, r: 2.2 }, { x: -217, z: 83, r: 3 }, { x: -267, z: 81, r: 3 }];   // buoys and moored boats: { g or x,z ; r }
TS.hit = (x, z, me) => { for (const o of TS.solids) { if (o.g === me || (o.own && o.own === me)) continue; const p = o.g ? o.g.position : o; if (Math.hypot(x - p.x, z - p.z) < o.r) return true; } return false; };
TS.land = [(x, z) => Math.hypot(x + 160, z - 45) < 13];   // the lighthouse rock
const LIMIT = { x0: -2300, x1: 0, z0: -1500, z1: 1500 };
const open = (x, z) => x < C.SEA_X2 - 2.6 && x > LIMIT.x0 && z > LIMIT.z0 && z < LIMIT.z1 && TS.isSea(x, z);

/* ── floating: anything moored or sailing by itself ── */
const eul = { p: 0 };
TS.float = (g, body, L, W, x, z, dt, o) => {
  const h = g.rotation.y, fx = Math.sin(h), fz = Math.cos(h), a = L * 0.36, b = W * 0.4, yb = TS.waveY(x + fx * a, z + fz * a), ys = TS.waveY(x - fx * a, z - fz * a), yl = TS.waveY(x + fz * b, z - fx * b), yr = TS.waveY(x - fz * b, z + fx * b), k = Math.min(1, dt * (o && o.k || 2.2)), y = (yb + ys + yl + yr) / 4 + (o && o.y || 0);
  g.position.y += (y - g.position.y) * k; body.rotation.x += (Math.atan2(ys - yb, 2 * a) - body.rotation.x) * k; body.rotation.z += (Math.atan2(yl - yr, 2 * b) * (o && o.r || 0.8) - body.rotation.z) * k; void eul;
};

/* ── foam ── */
/* sea foam is a net of thin bright threads with holes in it, denser along the edges of a wake: the ridges between scattered cells, at two sizes */
let foamT = null; const foamTex = () => foamT || (foamT = (() => {
  const N = 256, [c, g] = C.mkCanvas(N, N), im = g.createImageData(N, N); let s = 7; const R = () => (s = s * 16807 % 2147483647) / 2147483647;
  const cells = (n) => { const px = Array.from({ length: n * n }, () => [R(), R()]); return (x, y) => { x *= n; y *= n; const i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9; for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const k = px[((j + q + n) % n) * n + (i + p + n) % n], d = Math.hypot(i + p + k[0] - x, j + q + k[1] - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return b - a; }; }, A = cells(17), B = cells(41), D = cells(6);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, e = Math.abs(u - 0.5) * 2, w = 0.02 * Math.sin(v * 25.13 + u * 9), dens = 0.34 + 0.6 * Math.exp(-Math.pow((e - 0.72) / 0.2, 2)) + 0.25 * Math.exp(-e * e * 14), t1 = 1 - smooth(0.02, 0.05 + 0.24 * dens, A(u + w, v)), t2 = 1 - smooth(0.02, 0.1 + 0.3 * dens, B(u, v + w)), hole = smooth(0.0, 0.5, D(u, v)); const f = clamp((t1 * 0.6 + t2 * 0.7 * dens) * (0.4 + 0.7 * dens) * (1 - hole * 0.45) + 0.3 * dens * dens * (0.6 + 0.8 * hole), 0, 1) * smooth(1, 0.9, e), k = (y * N + x) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = 255; im.data[k + 3] = f * 255; }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; })());
const lit = () => { const n = U.uNight ? U.uNight.value : 0; return lerp(0.94, 0.2, n) * (1 - 0.25 * (U.uGrey ? U.uGrey.value : 0)); };
class Wake {
  constructor(w, n) {
    this.n = n || 64; this.w = w; this.pts = []; const N = this.n, g = this.geo = new THREE.BufferGeometry(); this.P = new Float32Array(N * 9); this.C = new Float32Array(N * 12); this.UV = new Float32Array(N * 6);
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.C, 4)); g.setAttribute('uv', new THREE.BufferAttribute(this.UV, 2)); const ix = []; for (let i = 0; i < N - 1; i++) for (let k = 0; k < 2; k++) { const a = i * 3 + k; ix.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } g.setIndex(ix);
    this.mat = new THREE.MeshBasicMaterial({ map: foamTex(), vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; C.scene.add(this.mesh); this.v = 0; this.acc = 0;
  }
  step(dt, x, z, h, sp, power) {
    const p = this.pts, last = p[p.length - 1], air = power <= 0; for (const q of p) q.t += dt;
    if (!last || Math.hypot(x - last.x, z - last.z) > Math.max(0.7, sp * 0.09)) { this.v += last ? Math.hypot(x - last.x, z - last.z) / 7 : 0; p.push({ x, z, sx: Math.cos(h), sz: -Math.sin(h), t: 0, a: air ? 0 : clamp(sp / 9, 0, 1), v: this.v }); if (p.length > this.n - 1) p.shift(); }
    while (p.length && p[0].t > 9) p.shift(); const L = lit(); let k = 0; const put = (q, x0, z0, a) => { const w = this.w * 0.5 + q.t * (0.34 + 0.5 * q.a), f = a * Math.pow(1 - clamp(q.t / 9, 0, 1), 1.5); for (let e = -1; e <= 1; e++) { const X = x0 + q.sx * w * e, Z = z0 + q.sz * w * e, i = k * 3 + (e + 1); this.P[i * 3] = X; this.P[i * 3 + 1] = TS.waveY(X, Z) + 0.05; this.P[i * 3 + 2] = Z; this.C[i * 4] = this.C[i * 4 + 1] = this.C[i * 4 + 2] = L; this.C[i * 4 + 3] = f; this.UV[i * 2] = (e + 1) / 2; this.UV[i * 2 + 1] = q.v; } k++; };
    for (const q of p) put(q, q.x, q.z, q.a); if (p.length) put({ sx: Math.cos(h), sz: -Math.sin(h), t: 0, a: clamp(sp / 9, 0, 1), v: this.v + (last ? Math.hypot(x - last.x, z - last.z) / 7 : 0) }, x, z, air ? 0 : clamp(sp / 9, 0, 1));
    this.geo.setDrawRange(0, Math.max(0, k - 1) * 12); ['position', 'color', 'uv'].forEach((n) => { this.geo.attributes[n].needsUpdate = true; }); this.mesh.visible = k > 1;
  }
  clear() { this.pts.length = 0; this.mesh.visible = false; }
}
TS.Wake = Wake;
/* one pool of droplets shared by every boat */
const SP = { n: 0, i: 0 };
function sprayInit() {
  const N = SP.n = (window.TownPerf && TownPerf.mobile) ? 120 : 320; SP.p = Array.from({ length: N }, () => ({ l: 0 })); SP.pos = new Float32Array(N * 3).fill(-99); SP.a = new Float32Array(N * 2); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(SP.pos, 3)); g.setAttribute('aA', new THREE.BufferAttribute(SP.a, 2));
  SP.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uS: { value: 600 }, uL: { value: 1 } }, vertexShader: 'attribute vec2 aA; uniform float uS; varying float vA; void main(){ vA = aA.x; vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m; gl_PointSize = min(90.0, aA.y * uS / max(0.3, -m.z)); }', fragmentShader: 'uniform float uL; varying float vA; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = vA * smoothstep(1.0, 0.1, r); if (a < 0.01) discard; gl_FragColor = vec4(vec3(uL), a); }' });
  SP.m = new THREE.Points(g, SP.mat); SP.m.frustumCulled = false; SP.m.visible = false; C.scene.add(SP.m);
}
TS.spray = (x, y, z, vx, vy, vz, s, life) => { if (!SP.p) return; const p = SP.p[SP.i++ % SP.n]; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.s = s; p.l = p.m = life || 1; SP.live = 1.6; };
function sprayStep(dt) {
  if (!SP.p || !(SP.live > 0)) { if (SP.m) SP.m.visible = false; return; } SP.live -= dt; SP.m.visible = true; const W = window.TownWind || { x: 0, z: 0 }; SP.mat.uniforms.uS.value = C.renderer.domElement.height / (2 * Math.tan(C.camera.fov * PI / 360)); SP.mat.uniforms.uL.value = lit();
  SP.p.forEach((p, i) => { if (p.l > 0) { p.l -= dt; p.vy -= 9.4 * dt; const d = Math.min(1, dt * 1.6); p.vx += (W.x * 0.7 - p.vx) * d; p.vz += (W.z * 0.7 - p.vz) * d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < -0.6) p.l = 0; } const k = p.l > 0 ? p.l / p.m : 0; SP.pos[i * 3] = p.x || 0; SP.pos[i * 3 + 1] = k ? p.y : -99; SP.pos[i * 3 + 2] = p.z || 0; SP.a[i * 2] = Math.min(1, k * 1.6) * 0.5; SP.a[i * 2 + 1] = (p.s || 0.2) * (1.9 - k); });
  SP.m.geometry.attributes.position.needsUpdate = SP.m.geometry.attributes.aA.needsUpdate = true;
}

/* ── engine and hull sounds ── */
const ENG = { on: false };
function engine(kind, thr, sp, air, dt) {
  const a = C.actx; if (!a || !C.prefs.music || document.hidden) { if (ENG.g) ENG.g.gain.value = 0; return; }
  if (!ENG.on) { ENG.on = true; ENG.g = a.createGain(); ENG.g.gain.value = 0; ENG.g.connect(a.destination); ENG.lp = a.createBiquadFilter(); ENG.lp.type = 'lowpass'; ENG.lp.frequency.value = 500; ENG.lp.connect(ENG.g); ENG.o = [0, 1, 2].map((i) => { const o = a.createOscillator(), g = a.createGain(); o.type = i === 2 ? 'square' : 'sawtooth'; g.gain.value = [0.5, 0.35, 0.16][i]; o.connect(g).connect(ENG.lp); o.start(); return o; });
    const n = a.sampleRate * 2, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; l = (l + 0.05 * w) / 1.05; d[i] = l * 3 + w * 0.15; } const s = a.createBufferSource(); s.buffer = b; s.loop = true; ENG.wf = a.createBiquadFilter(); ENG.wf.type = 'bandpass'; ENG.wf.frequency.value = 700; ENG.wf.Q.value = 0.5; ENG.w = a.createGain(); ENG.w.gain.value = 0; s.connect(ENG.wf).connect(ENG.w).connect(a.destination); s.start(); }
  const K = { diesel: [34, 62, 300, 0.05], outboard: [52, 118, 700, 0.045], jet: [86, 190, 1300, 0.04], sail: [0, 0, 100, 0] }[kind] || [40, 80, 400, 0.05], t = a.currentTime, f = K[0] + K[1] * Math.abs(thr) * (air ? 1.35 : 1); ENG.o.forEach((o, i) => o.frequency.setTargetAtTime(Math.max(1, f * [1, 1.503, 2.01][i]), t, 0.08)); ENG.lp.frequency.setTargetAtTime(K[2] * (0.5 + Math.abs(thr)), t, 0.1); ENG.g.gain.setTargetAtTime(K[3] * (0.45 + 0.55 * Math.abs(thr)), t, 0.1); ENG.w.gain.setTargetAtTime(air ? 0.005 : clamp(sp / 18, 0, 1) * 0.09, t, 0.12); ENG.wf.frequency.setTargetAtTime(500 + sp * 45, t, 0.2); void dt;
}
TS.engine = engine; TS.engineOff = () => { if (ENG.on) { const t = C.actx.currentTime; ENG.g.gain.setTargetAtTime(0, t, 0.15); ENG.w.gain.setTargetAtTime(0, t, 0.2); } };
const thud = (v) => { const a = C.actx; if (!a || !C.prefs.music) return; const t = a.currentTime, o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(38, t + 0.18); g.gain.setValueAtTime(0.16 * clamp(v, 0.2, 1), t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.24); o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.26); if (C.SFX && C.SFX.splash && v > 0.4) C.SFX.splash(); };

/* ── a boat ──
   spec: max m/s, thrust m/s², turn rad/s, L, W, draft (how deep it sits), windage, heel, planing 0…1, engine, sail */
class Vessel {
  constructor(g, body, spec) { this.g = g; this.body = body; this.s = Object.assign({ max: 14, thrust: 5, turn: 1.1, L: 6, W: 2.2, draft: 0, windage: 0.02, heel: 0.16, plane: 0.7, engine: 'outboard', spray: 1 }, spec); this.vx = this.vz = this.vy = this.w = this.thr = this.rud = this.pt = this.rl = this.pv = this.rv = 0; this.h = g.rotation.y; this.x = g.position.x; this.z = g.position.z; this.y = g.position.y; this.air = false; this.sp = 0; this.slam = 0; }
  step(dt, up, side) { let n = Math.ceil(dt / 0.0168); const d = dt / n; while (n--) this.sub(d, up, side); this.fx(dt); this.apply(); }
  sub(dt, up, side) {
    const s = this.s, S = Math.sin(this.h), K = Math.cos(this.h), W = window.TownWind ? TownWind.at(this.x, this.z, this.wo || (this.wo = {})) : { x: 0, z: 0, s: 0 };
    this.thr += (clamp(up, -0.45, 1) - this.thr) * Math.min(1, dt * (s.lag || 2.4)); this.rud += (side - this.rud) * Math.min(1, dt * 4.5);
    let vf = this.vx * S + this.vz * K, vs = this.vx * K - this.vz * S; const wet = this.air ? 0 : 1, cd = Math.max(0.0001, (s.thrust - 0.12 * s.max) / (s.max * s.max));
    let push = this.thr * s.thrust * (this.thr < 0 ? 0.55 : 1);
    if (s.sail) {   // apparent wind against the heading: nothing dead ahead, best a little aft of abeam
      const ax = W.x - this.vx, az = W.z - this.vz, as = Math.hypot(ax, az), rel = Math.abs(wrap(Math.atan2(-ax, -az) - this.h)), pol = smooth(0.42, 1.0, rel) * (1 - 0.32 * smooth(1.9, PI, rel)); this.rel = wrap(Math.atan2(-ax, -az) - this.h); this.trim = clamp(this.thr, 0, 1); this.pol = pol;
      push = pol * this.trim * Math.min(as, 11) * s.sail + this.thr * 0.7; this.lean = Math.sin(this.rel) * pol * this.trim * clamp(as / 9, 0, 1.2) * 0.42; this.as = as;
    }
    vf += (push * (wet ? 1 : 0.05) - (0.12 * vf + cd * vf * Math.abs(vf)) * (wet ? 1 : 0.12)) * dt; vs -= vs * Math.min(1, dt * (s.grip || 1.7) * (wet ? 1 : 0.05));
    vf += (W.x * S + W.z * K) * s.windage * dt; vs += (W.x * K - W.z * S) * s.windage * 2 * dt;
    const bite = clamp(Math.abs(vf) / 3.2, 0, 1) * (1 - 0.42 * clamp(Math.abs(vf) / s.max, 0, 1)) + (this.thr > 0.2 && !s.sail ? 0.22 : 0), wt = -this.rud * s.turn * bite * (vf < -0.4 ? -1 : 1); this.w += (wt - this.w) * Math.min(1, dt * (wet ? s.yaw || 2.6 : 0.3)); this.h += this.w * dt; vf -= Math.abs(this.w) * Math.abs(vf) * 0.16 * dt;
    const S2 = Math.sin(this.h), K2 = Math.cos(this.h); this.vx = vf * S2 + vs * K2; this.vz = vf * K2 - vs * S2;
    let nx = this.x + this.vx * dt, nz = this.z + this.vz * dt; const a = s.L * 0.45, free = (x, z) => open(x, z) && !TS.hit(x, z, this.g), ok = (x, z) => free(x, z) && free(x + S2 * a, z + K2 * a) && free(x - S2 * a, z - K2 * a);
    if (!ok(nx, nz)) { const wet3 = (x, z) => (free(x, z) ? 1 : 0) + (free(x + S2 * a, z + K2 * a) ? 1 : 0) + (free(x - S2 * a, z - K2 * a) ? 1 : 0), was3 = wet3(this.x, this.z), stuck = was3 < 3 && free(nx, nz) && wet3(nx, nz) >= was3; if   /* already touching something: you may slide out of it, never further in */ (ok(nx, this.z)) { nz = this.z; this.vz *= -0.2; this.vx *= 0.92; } else if (ok(this.x, nz)) { nx = this.x; this.vx *= -0.2; this.vz *= 0.92; } else if (!stuck) { if (Math.hypot(this.vx, this.vz) > 2) thud(0.8); nx = this.x; nz = this.z; this.vx *= -0.25; this.vz *= -0.25; this.w = 0; } }
    this.x = nx; this.z = nz; this.sp = Math.abs(vf); this.vf = vf;
    // buoyancy: bow, stern, port, starboard
    const b = s.W * 0.42, bow = TS.waveY(nx + S2 * a, nz + K2 * a), st = TS.waveY(nx - S2 * a, nz - K2 * a), pl = TS.waveY(nx + K2 * b, nz - S2 * b), pr = TS.waveY(nx - K2 * b, nz + S2 * b), pk = s.plane * smooth(0.25, 0.75, this.sp / s.max), y0 = (bow + st + pl + pr) / 4 - s.draft + pk * s.L * 0.022, gap = this.y - y0;
    const was = this.air; this.air = gap > 0.2 + s.L * 0.012; const w2 = s.bob || 26 / Math.sqrt(s.L); if (this.air) this.vy -= 9.81 * dt; else this.vy += (-gap * w2 - this.vy * 5.2 / Math.pow(s.L / 6, 0.3)) * dt; if (was && !this.air && this.vy < -1.6) { this.slam = Math.min(1, -this.vy / 6); thud(this.slam); } this.y += this.vy * dt;
    const squat = this.thr * 0.055 * s.plane * (1 - smooth(0.5, 1, this.sp / s.max) * 0.7), tp = this.air ? this.pt + 0.05 * dt : Math.atan2(st - bow, 2 * a) - squat - pk * 0.03, tr = Math.atan2(pl - pr, 2 * b) * 0.75 + (s.sail ? this.lean || 0 : -this.w * this.sp / s.max * s.heel * 1.4), q = 30 / Math.sqrt(s.L / 5);
    this.pv += ((tp - this.pt) * q - this.pv * 6) * dt; this.rv += ((tr - this.rl) * q - this.rv * 5.4) * dt; this.pt += this.pv * dt; this.rl = clamp(this.rl + this.rv * dt, -0.7, 0.7);
  }
  apply() { const g = this.g; g.position.set(this.x, this.y, this.z); g.rotation.y = this.h; this.body.rotation.x = this.pt; this.body.rotation.z = this.rl; }
  fx(dt) {
    const s = this.s, S = Math.sin(this.h), K = Math.cos(this.h); if (!this.wake) this.wake = new Wake(s.W * 0.9, s.L > 12 ? 90 : 64); this.wake.step(dt, this.x - S * s.L * 0.4, this.z - K * s.L * 0.4, this.h, this.sp, this.air ? 0 : 1);
    const r = s.spray * (this.air ? 0 : clamp((this.sp - 4) / 10, 0, 1.4)) * 46 * dt + (this.slam > 0 ? this.slam * 26 : 0); this.slam = 0; this.sa = (this.sa || 0) + r;
    while (this.sa > 1) { this.sa -= 1; const e = Math.random() < 0.5 ? -1 : 1, f = 0.1 + Math.random() * 0.32, q = this.sp; TS.spray(this.x + S * s.L * f + K * s.W * 0.44 * e, this.y + s.draft + 0.12, this.z + K * s.L * f - S * s.W * 0.44 * e, this.vx * 0.55 + K * e * (1.2 + q * 0.13 * Math.random()), 1.1 + Math.random() * (1.0 + q * 0.13), this.vz * 0.55 - S * e * (1.2 + q * 0.13 * Math.random()), 0.12 + Math.random() * 0.22, 0.6 + Math.random() * 0.7); }
    engine(s.engine, this.thr, this.sp, this.air, dt);
  }
  stop() { TS.engineOff(); }
}
TS.Vessel = Vessel;

/* ── a small read-out while you are at the helm: speed, and an arrow showing the wind against your bow ── */
let hud = null;
TS.hud = (txt, rel) => {
  if (txt == null) { if (hud) hud.style.display = 'none'; return; }
  if (!hud) { const st = document.createElement('style'); st.textContent = '#tseaHud{position:fixed;left:50%;top:calc(96px + env(safe-area-inset-top));transform:translateX(-50%);z-index:21;display:flex;align-items:center;gap:9px;padding:7px 14px;border-radius:99px;background:rgba(18,22,46,.62);color:#f3f1ff;font:600 13px Quicksand,system-ui,sans-serif;pointer-events:none;white-space:nowrap;font-variant-numeric:tabular-nums}@media(max-width:560px){#tseaHud{left:142px;transform:none;top:calc(100px + env(safe-area-inset-top));padding:7px 12px}}#tseaHud svg{width:17px;height:17px;flex:none}'; document.head.append(st); hud = document.createElement('div'); hud.id = 'tseaHud'; hud.innerHTML = '<span></span><svg viewBox="0 0 24 24"><path d="M12 2 19 21 12 16.6 5 21Z" fill="#9fd4ff"/></svg><b></b>'; document.body.append(hud); }
  hud.style.display = ''; const t = txt[0]; if (hud._t !== t) { hud._t = t; hud.children[0].textContent = t; } if (hud._w !== txt[1]) { hud._w = txt[1]; hud.children[2].textContent = txt[1]; } hud.children[1].style.transform = 'rotate(' + (rel * 180 / PI).toFixed(0) + 'deg)';
};
TS.helm = (v, dist) => {   // camera and read-out shared by everything you steer
  const kmh = Math.round(v.sp * 3.6), W = window.TownWind, w = W ? W.at(v.x, v.z) : { x: 0, z: 0, s: 0 }, to = Math.atan2(w.x, w.z); TS.hud([(v.s.icon || '🚤') + ' ' + kmh + ' km/h' + (v.air ? '  airborne' : v.s.sail && v.pol < 0.12 && v.thr > 0.3 ? '  turn away from the wind' : ''), Math.round(w.s * 3.6) + ' km/h wind'], wrap(v.h - to));
  if (Math.abs(v.vf) > 1.2 && v.vf > 0) C.camGoal = { yaw: v.h + PI, dist: dist + v.sp * 0.07, pitch: 0.24 };
};

/* ── the boats at the pier ── */
TS.drive = (b, spec) => {
  const i = b.size || {}, sail = /sail/i.test(b.label), v = new Vessel(b.g, b.g.userData.body, sail ? { max: 9.5, thrust: 2.2, turn: 0.85, L: 7, W: 2.4, windage: 0.03, heel: 0.05, plane: 0, engine: 'sail', sail: 0.62, spray: 0.35, icon: '⛵', lag: 1.6 } : { max: 21, thrust: 7.2, turn: 1.25, L: 6.2, W: 2.3, windage: 0.03, heel: 0.24, plane: 1, engine: 'outboard', icon: '🚤' }); void i; void spec;
  C.startRide({ sitting: true, noJoyExit: true, exitLabel: '🚪  Get off', boat: true,
    start() { b.driven = true; C.me3d.visible = false; C.player.fl = 0; C.kitDpad(true); C.toast(sail ? '⛵  ↑ pull the sail in · ↓ let it out · steer ← →. The arrow shows where the wind blows: you cannot sail straight into it' : '🚤  ↑ throttle · ↓ slow and reverse · ← → steer. Take waves at an angle!', 6500); },
    step(dt, mx, my) { dt = Math.min(dt, 0.1); v.step(dt, my > 0.12 ? my : my < -0.12 ? my : sail ? v.thr * 0.985 : 0, mx); const P = C.player; P.x = v.x; P.z = v.z; P.y = Math.max(0, v.y) + 0.5; P.heading = v.h; P.speed = 0; C.me3d.visible = false; TS.helm(v, sail ? 13 : 9.5); },
    exit() { v.stop(); TS.hud(null); if (v.wake) setTimeout(() => v.wake.mesh.parent && v.wake.mesh.parent.remove(v.wake.mesh), 50); C.kitDpad(false); b.driven = false; C.me3d.visible = true; const P = C.player, px = v.x, pz = v.z; if (px > -150 && Math.abs(pz + 90) < 13) { P.x = clamp(px, -140, C.SEA_X2 + 1); P.z = -90; P.y = 0; } else { P.x = px + Math.cos(v.h) * (v.s.W * 0.5 + 1.2); P.z = pz - Math.sin(v.h) * (v.s.W * 0.5 + 1.2); P.y = -0.95; } C.collide(P); },
  });
};

TS.init = (api) => {
  C = api; THREE = api.THREE; if (!(window.TownWorld && TownWorld.parts && TownWorld.parts.Ocean && TownWorld.parts.Ocean.mesh && window.TownWind)) return; U = TownWorld.U; TS.on = true; window.__sea = TS; sprayInit();
  C.frameHooks.push((dt) => sprayStep(Math.min(dt, 0.05)));
};
})();
