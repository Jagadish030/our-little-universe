/* town-lines.js — more ways to get about: a modern tram along Metro Avenue, a cable car up to a café on the
   mountain, and a heli taxi between Harbour Tower, the hospital and the airport.
   Needs town-metro, town-life (LB), town-places (PL) and town-south (S). Loaded after town-transit.js. */
(function () {
'use strict';
const TN = window.TownLines = {};
let C = null, THREE = null, S = null, LB = null, PL = null, TM = null, G = null;
const PI = Math.PI, R = Math.random, RR = (a, b) => a + R() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const active = () => !!(window.TownRail && TownRail.active && TownRail.active() && window.TownMetro && TownMetro.active && TownMetro.active());
const MOBILE = matchMedia('(pointer:coarse)').matches || innerWidth < 760;
const camNear = (x, z, r) => { const c = C.camera.position; return (c.x - x) * (c.x - x) + (c.z - z) * (c.z - z) < r * r; };
const NIGHT = [];                                                    // { m, k, base }: materials that glow after dark

/* ── a lofted shell: rings of points swept into smooth panels, one geometry per band, mirrored left and right ── */
function loft(rings, bands, cap) {
  // rings: [{ z, p: [[x, y, dz]…] }] from back to front, each profile from the skirt up to the middle of the roof
  return bands.map(([a, b]) => {
    const pos = [], uv = [], idx = [];
    [1, -1].forEach((s) => {
      const base = pos.length / 3, n = b - a + 1;
      rings.forEach((r) => { for (let j = a; j <= b; j++) { const q = r.p[j]; pos.push(s * q[0], q[1], r.z + (q[2] || 0)); uv.push(r.z, q[1]); } });
      for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < n - 1; j++) { const k = base + i * n + j; if (s > 0) idx.push(k, k + 1, k + n, k + 1, k + n + 1, k + n); else idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); }
    });
    // the ends: curved panels across from side to side
    (cap || []).forEach((e) => {
      const r = e > 0 ? rings[rings.length - 1] : rings[0], M = 8, base = pos.length / 3, n = b - a + 1;
      for (let i = 0; i <= M; i++) { const u = 1 - 2 * i / M; for (let j = a; j <= b; j++) { const q = r.p[j]; pos.push(q[0] * u, q[1], r.z + (q[2] || 0) + e * 0.34 * (1 - u * u) * Math.min(1, q[0])); uv.push(u, q[1]); } }
      for (let i = 0; i < M; i++) for (let j = 0; j < n - 1; j++) { const k = base + i * n + j; if (e > 0) idx.push(k, k + 1, k + n, k + 1, k + n + 1, k + n); else idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); }
    });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  });
}
TN.loft = loft;
const paint = (c, met, rough) => S.env(new THREE.MeshStandardMaterial({ color: c, metalness: met == null ? 0.35 : met, roughness: rough == null ? 0.3 : rough, side: THREE.DoubleSide }));

/* ════════════════════ THE METRO AVENUE TRAM ════════════════════ */
const TR = { stops: [], trams: [], SEC: 8.1, HALF: 12.2, X: 4.2, ZS: -200, ZN: -592 };
const TSTOPS = [
  { name: 'Castle Gate', z: -200, sides: [-1] }, { name: 'Second Street', z: -268, sides: [1, -1] }, { name: 'Metro Spire', z: -354, sides: [1], z2: -334 },
  { name: 'Harbour Road', z: -412, sides: [1, -1] }, { name: 'North Street', z: -484, sides: [1, -1] }, { name: 'Metro Arena', z: -592, sides: [1] },
];
TN.TSTOPS = TSTOPS;
function tramPaths() {
  const X = TR.X, mk = (rows) => { const pts = []; rows.forEach(([x0, z0, x1, z1]) => { const n = Math.max(2, Math.ceil(Math.abs(z1 - z0) / (x0 === x1 ? 4 : 0.8))); for (let i = pts.length ? 1 : 0; i <= n; i++) { const t = i / n; pts.push([lerp(x0, x1, t * t * (3 - 2 * t)), lerp(z0, z1, t)]); } }); const c = [0]; for (let i = 1; i < pts.length; i++) c.push(c[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, c, len: c[c.length - 1] }; };
  // going north you cross to the right-hand track at Front Street; going south you cross back just past the Arena stop
  TR.PN = mk([[-X, -184, -X, -213], [-X, -213, X, -240], [X, -240, X, -608]]);
  TR.PS = mk([[X, -608, X, -579], [X, -579, -X, -553], [-X, -553, -X, -184]]);
}
function pAt(P, s, o) { const c = P.c; s = clamp(s, 0, P.len - 0.001); let lo = 0, hi = c.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= s) lo = m; else hi = m; } const a = P.pts[lo], b = P.pts[hi], L = c[hi] - c[lo] || 1, t = (s - c[lo]) / L; o.x = lerp(a[0], b[0], t); o.z = lerp(a[1], b[1], t); o.dx = (b[0] - a[0]) / L; o.dz = (b[1] - a[1]) / L; return o; }
const sAtZ = (P, z) => { let lo = 0, hi = P.len; const q = {}, inc = P.pts[P.pts.length - 1][1] > P.pts[0][1]; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; pAt(P, m, q); if ((q.z < z) === inc) lo = m; else hi = m; } return (lo + hi) / 2; };

function buildTracks() {
  // grooved rails set flush in a strip of pale concrete, following both tracks and the crossovers
  const conc = [], rail = [], q = {};
  const strip = (P, s0, s1, off, w, y, out) => { const pos = [], idx = [], n = Math.ceil((s1 - s0) / 2.5); for (let i = 0; i <= n; i++) { pAt(P, s0 + (s1 - s0) * i / n, q); const nx = -q.dz, nz = q.dx; pos.push(q.x + nx * (off - w / 2), y, q.z + nz * (off - w / 2), q.x + nx * (off + w / 2), y, q.z + nz * (off + w / 2)); if (i < n) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); out.push(g); };
  [TR.PN, TR.PS].forEach((P) => { [-0.72, 0.72].forEach((o) => { strip(P, 0, P.len, o, 0.42, 0.083, conc); strip(P, 0, P.len, o, 0.075, 0.093, rail); strip(P, 0, P.len, o + (o < 0 ? 0.07 : -0.07), 0.05, 0.091, conc); }); });
  // the current rail down the middle (no wires over the avenue, so the trees and towers stay clear)
  [TR.PN, TR.PS].forEach((P) => strip(P, 0, P.len, 0, 0.16, 0.088, rail));
  const mg = (list) => { let n = 0, m = 0; list.forEach((g) => { n += g.attributes.position.count; m += g.index.count; }); const P = new Float32Array(n * 3), N = new Float32Array(n * 3), I = new Uint32Array(m); let o = 0, k = 0; list.forEach((g) => { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); for (let i = 0; i < g.index.count; i++) I[k++] = g.index.getX(i) + o; o += g.attributes.position.count; }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); return g; };
  const a = new THREE.Mesh(mg(conc), new THREE.MeshStandardMaterial({ color: 0x5e5c59, roughness: 1, envMapIntensity: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); a.receiveShadow = true; G.add(a);
  const b = new THREE.Mesh(mg(rail), (new THREE.MeshStandardMaterial({ color: 0xb4b2ac, metalness: 0.25, roughness: 0.5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }))); b.receiveShadow = true; G.add(b);
}
function buildStops() {
  const pt = new PL.Parts(), gl = [], lamps = [];
  TSTOPS.forEach((st) => st.sides.forEach((sd) => {
    const z = sd < 0 && st.z2 ? st.z2 : st.z, x = sd * 8.0, L = 15, e = { st, sd, x, z, sx: sd * 8.2, sz: z };
    if (st.z2 && sd > 0) TR.stops.push({ st, sd: -1, x: -8, z: st.z2, sx: -8.2, sz: st.z2 }); TR.stops.push(e);
  }));
  TR.stops.forEach((e) => {
    const { x, z, sd } = e, L = 15; e.y = 0.24;
    // the platform: stone deck, white edge, bobbled yellow warning strip, ramps at both ends
    pt.box(x, 0, z, 3.5, 0.24, L, 0xb9b4aa).box(x - sd * 1.68, 0.24, z, 0.16, 0.015, L, 0xf4f2ec).box(x - sd * 1.35, 0.24, z, 0.36, 0.014, L, 0xe0b020);
    [-1, 1].forEach((k) => pt.add(new THREE.BoxGeometry(3.5, 0.1, 2.2), 0xb0aca2, x, 0.1, z + k * (L / 2 + 0.95), k * 0.12, 0, 0));
    // the shelter: slim steel frame, glass back, a timber bench and a lit roof edge
    [-3.6, 0, 3.6].forEach((k) => pt.box(x + sd * 1.35, 0.24, z + k, 0.09, 2.5, 0.09, 0x2c3238)); pt.box(x + sd * 0.55, 2.74, z, 2.1, 0.1, 8.0, 0x2c3238).box(x + sd * 0.55, 2.7, z, 2.0, 0.04, 7.8, 0xe8e6e0);
    pt.box(x + sd * 1.05, 0.66, z - 1.8, 0.45, 0.07, 2.6, 0x9a6a3e); [-0.9, 0.9].forEach((k) => pt.box(x + sd * 1.05, 0.24, z - 1.8 + k, 0.36, 0.42, 0.08, 0x2c3238));
    pt.cyl(x + sd * 0.9, 0.24, z + 5.6, 0.22, 0.2, 0.85, 0x2f3a33, 14).box(x + sd * 1.2, 0.24, z + 6.6, 0.12, 3.1, 0.12, 0x2c3238);
    gl.push([new THREE.BoxGeometry(0.03, 2.0, 7.4), 0xffffff, x + sd * 1.35, 1.5, z]);
    const nm = PL.sign(['🚋  ' + e.st.name], { w: 768, h: 120, bg: '#0d5a64', fg: '#ffffff', size: 62 }, 3.4, 0.53); nm.position.set(x + sd * 1.3, 2.35, z + 1.6); nm.rotation.y = -sd * PI / 2; G.add(nm);
    const bd = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.47), new THREE.MeshBasicMaterial({ map: LB.textTex(['…'], { w: 512, h: 160, bg: '#0a0c10' }), side: THREE.DoubleSide })); bd.position.set(x + sd * 0.4, 2.42, z + 6.6); G.add(bd); e.board = bd; pt.box(x + sd * 0.8, 2.66, z + 6.6, 0.9, 0.06, 0.08, 0x2c3238);
    PL.col(x + sd * 1.25, z - 4, x + sd * 1.5, z + 4, { soft: true }); lamps.push([x + sd * 0.5, 2.66, z - 2], [x + sd * 0.5, 2.66, z + 2]);
    for (let k = 0; k < 2; k++) { const p = LB.People.add({ x: x + sd * RR(0, 0.8), z: z + RR(-1, 5), h: -sd * PI / 2 + RR(-0.5, 0.5), dress: R() < 0.4 }); if (p) { p.y = 0.24; p.speed = 0; } }
  });
  pt.mesh(S.std({ roughness: 0.75 }), G); const g = new THREE.Mesh(LB.merge(gl), S.env(new THREE.MeshStandardMaterial({ color: 0xbfd8e0, transparent: true, opacity: 0.25, metalness: 0.3, roughness: 0.05 }))); G.add(g);
  S.lamps(G, lamps);
}
function tramModel(name) {
  const g = new THREE.Group(), secs = [], W = 1.24, SL = TR.SEC;
  const teal = paint(0x0d6e78), cream = paint(0xf3efe4), dark = paint(0x23282e, 0.2, 0.7), roof = paint(0xd9d8d2, 0.2, 0.6);
  const glass = S.env(new THREE.MeshStandardMaterial({ color: 0x16222c, metalness: 0.75, roughness: 0.07, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
  const prof = (w, f) => [[w * 0.93, 0.26, 0], [w, 0.6, 0], [w, 1.12, 0], [w * 0.985, 2.5, 0], [w * 0.95, 2.86, 0], [w * 0.74, 3.16, 0], [0.0, 3.27, 0]].map((p) => { const k = clamp((p[1] - 0.9) / 2.3, 0, 1); return [p[0], p[1], f ? -f * 1.05 * k * k * 0.9 - f * 0.12 * (p[1] < 0.5 ? 1 : 0) : 0]; });
  const lit = new THREE.MeshStandardMaterial({ color: 0xfaf6ea, emissive: 0xfff2d8, emissiveIntensity: 0.25, side: THREE.DoubleSide }); NIGHT.push({ m: lit, k: 0.9, base: 0.25 });
  for (let i = 0; i < 3; i++) {
    const sec = new THREE.Group(), end = i === 0 ? 1 : i === 2 ? -1 : 0, half = SL / 2 - 0.22, rings = [];
    if (end < 0) for (let k = 8; k >= 1; k--) { const t = k / 8; rings.push({ z: -half - 0.0 + (1 - Math.sin(t * PI / 2)) * 0 - t * 1.9 + 1.9 - 0.0, p: prof(W * (1 - 0.36 * Math.pow(t, 2.4)), -t) }); }
    rings.push({ z: end < 0 ? -half + 1.9 : -half, p: prof(W) }, { z: end > 0 ? half - 1.9 : half, p: prof(W) });
    if (end > 0) for (let k = 1; k <= 8; k++) { const t = k / 8; rings.push({ z: half - 1.9 + t * 1.9, p: prof(W * (1 - 0.36 * Math.pow(t, 2.4)), t) }); }
    const cap = end ? [end] : [], [sk, lo, wi, up, rf] = loft(rings, [[0, 1], [1, 2], [2, 3], [3, 4], [4, 6]], cap);
    [[sk, dark], [lo, teal], [wi, glass], [up, cream], [rf, roof]].forEach(([geo, m]) => { const ms = new THREE.Mesh(geo, m); ms.castShadow = m !== glass; ms.receiveShadow = true; sec.add(ms); });
    // window pillars, door frames, a gold line under the glass
    const p = new PL.Parts(), z0 = end < 0 ? -half + 2.1 : -half + 0.1, z1 = end > 0 ? half - 2.1 : half - 0.1;
    for (const s of [-1, 1]) { for (let z = z0; z <= z1 + 0.01; z += (z1 - z0) / 5) p.box(s * (W + 0.002), 1.12, z, 0.05, 1.42, 0.1, 0x1a2026); p.box(s * (W + 0.006), 1.06, (z0 + z1) / 2, 0.02, 0.06, z1 - z0, 0xd8a848); }
    // inside: floor, seats in pairs, poles, a lit ceiling
    p.box(0, 0.36, 0, 2.2, 0.05, SL - (end ? 1.6 : 0.5), 0x4a4e54); for (let z = z0 + 0.6; z < z1 - 0.3; z += 1.45) for (const s of [-1, 1]) { if (Math.abs(z - (z0 + z1) / 2) < 0.8) continue; p.box(s * 0.78, 0.62, z, 0.8, 0.12, 0.46, 0x0d5a64).box(s * 0.78, 0.74, z - 0.24, 0.8, 0.6, 0.08, 0x0d5a64).box(s * 0.78, 0.41, z, 0.1, 0.2, 0.1, 0x9aa0a6); }
    for (let z = z0 + 1.2; z < z1; z += 1.9) for (const s of [-0.32, 0.32]) p.cyl(s, 0.4, z, 0.02, 0.02, 2.4, 0xe8c020, 6);
    // underframe, wheels, roof boxes
    p.box(0, 0.14, 0, 2.0, 0.2, SL - 1.2, 0x1c2024); for (const w of [-1.6, 1.6]) for (const s of [-0.72, 0.72]) p.add(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 16).rotateZ(PI / 2), 0x4a4e54, s, 0.38, w); p.box(0, 3.2, 0, 1.3, 0.24, SL * 0.42, 0xb8bab8).box(0, 3.2, -SL * 0.32, 1.0, 0.18, 1.2, 0xa8aaa8);
    p.mesh(S.std({ roughness: 0.55 }), sec);
    const cl = new THREE.Mesh(new THREE.PlaneGeometry(1.5, SL - (end ? 3 : 1)), lit); cl.rotation.x = PI / 2; cl.position.y = 2.94; sec.add(cl);
    // sliding doors, both sides: two leaves each
    const doors = []; for (const s of [-1, 1]) for (const d of [-1, 1]) { const lf = new THREE.Group(), zc = (z0 + z1) / 2; const pl = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.78, 0.66), cream), gw = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.5, 0.58), glass); pl.position.y = 0.74; gw.position.y = 1.88; const fr = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.1, 0.66), cream); fr.position.y = 2.66; lf.add(pl, gw, fr); lf.position.set(s * (W + 0.035), 0, zc + d * 0.335); lf.userData = { s, d, z: zc + d * 0.335 }; sec.add(lf); doors.push(lf); }
    sec.userData.doors = doors;
    if (end) {
      const bl = new THREE.Mesh(new THREE.PlaneGeometry(0.84, 0.17), new THREE.MeshBasicMaterial({ map: LB.textTex(['1  Metro Avenue'], { w: 512, h: 98, bg: '#0a0c08', fg: '#ffb43a', size: 58 }) })); bl.position.set(0, 2.62, end * (half - 0.14)); bl.rotation.set(end > 0 ? -0.45 : 0.45, end > 0 ? 0 : PI, 0); sec.add(bl); sec.userData.blind = bl;
      const mk = (c, x, y) => { const l = LB.glowSprite(c, 0.7, 0.9); l.position.set(x, y, end * (half + 0.12)); sec.add(l); return l; }; sec.userData.head = [mk(0xfff4dc, -0.55, 0.82), mk(0xfff4dc, 0.55, 0.82)]; sec.userData.tail = [mk(0xff2418, -0.62, 0.98), mk(0xff2418, 0.62, 0.98)]; sec.userData.end = end;
    }
    g.add(sec); secs.push(sec);
  }
  // the folded rubber between the sections: it sits on the joint and turns half as much as the two cars do
  const fold = LB.merge([0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => [new THREE.BoxGeometry(k % 2 ? 2.34 : 2.16, k % 2 ? 2.78 : 2.64, 0.13), k % 2 ? 0x2c3036 : 0x1c1f24, 0, 1.72, (k - 4) * 0.125])), fm = S.std({ roughness: 0.95 }), folds = [0, 1].map(() => { const m = new THREE.Mesh(fold, fm); g.add(m); return m; });
  G.add(g);
  const T = { g, glass, secs, folds, name, dir: 1, P: TR.PN, s: 0, v: 0, dwell: 14, open: 0, rects: [], prox: [], people: [], at: null, ahead: (u, q) => pAt(T.P, T.s + TR.HALF + u, q) };
  for (let i = 0; i < 3; i++) { const r = { x1: 0, x2: 0, z1: 0, z2: 0, on: true, fl: -1 }; C.colliders.push(r); T.rects.push(r); const d = { hidden: false, path: true, x: 0, z: 0, h: 0, v: 0, m: { W: 2.4, L: 4 }, tram: T, lead: i === 1 }; LB.Drivers.push(d); T.prox.push(d); }
  for (let i = 0; i < (MOBILE ? 4 : 9); i++) { const p = LB.People.add({ x: 0, z: 0, h: 0, sit: true, noUmb: true, dress: R() < 0.4 }); if (p) T.people.push({ p, sec: i % 3, l: new THREE.Vector3((i % 2 ? 1 : -1) * 0.78, 0.18, [-2.1, 0.75, 2.2][Math.floor(i / 3) % 3]) }); }
  return T;
}
const TV = { a: null }, Q1 = {}, Q2 = {}, JT = [{}, {}, {}, {}];
function tramPlace(T, dt) {
  const flip = T.dir > 0 ? 1 : -1;                                     // the tram never turns round: it has a cab at each end
  // both ends of every section lie on the track, so neighbours always meet at the joint
  for (let k = 0; k < 4; k++) pAt(T.P, T.s + flip * (1.5 - k) * TR.SEC, JT[k]); let h0 = 0;
  T.secs.forEach((sec, i) => {
    const A = JT[i], B = JT[i + 1], x = (A.x + B.x) / 2, z = (A.z + B.z) / 2, h = Math.atan2(A.x - B.x, A.z - B.z); if (i) { const f = T.folds[i - 1]; f.position.set(A.x, 0.07, A.z); f.rotation.y = h0 + wrap(h - h0) / 2; } h0 = h;
    sec.position.set(x, 0.07, z); sec.rotation.y = h; const r = T.rects[i], ex = Math.abs(Math.cos(h)) * 1.25 + Math.abs(Math.sin(h)) * TR.SEC / 2, ez = Math.abs(Math.cos(h)) * TR.SEC / 2 + Math.abs(Math.sin(h)) * 1.25; r.x1 = x - ex; r.x2 = x + ex; r.z1 = z - ez; r.z2 = z + ez; r.on = !T.riding;
    const d = T.prox[i]; d.x = x; d.z = z; d.h = h; d.v = T.v;
    const pl = T.at ? T.at.sd * (Math.cos(h) > 0 ? 1 : -1) : 0; sec.userData.doors.forEach((lf) => { const u = lf.userData; lf.position.z = u.z + (u.s === pl ? u.d * 0.6 * T.open : 0); });
    if (sec.userData.end) { const lead = sec.userData.end === flip; sec.userData.head.forEach((l) => { l.visible = lead; }); sec.userData.tail.forEach((l) => { l.visible = !lead; }); }
  });
  T.x = T.secs[1].position.x; T.z = T.secs[1].position.z;
  if (camNear(T.x, T.z, 120)) T.people.forEach((q) => { const sec = T.secs[q.sec], v = TV.a.copy(q.l).applyEuler(sec.rotation).add(sec.position); q.p.x = v.x; q.p.y = v.y; q.p.z = v.z; q.p.h = sec.rotation.y; q.p.hidden = false; }); else T.people.forEach((q) => { q.p.hidden = true; });
}
function tramStops(T) { return TR.stops.filter((e) => (T.dir > 0 ? e.sd > 0 : e.sd < 0)).map((e) => ({ e, s: sAtZ(T.P, e.z) })).sort((a, b) => a.s - b.s); }
function tramStep(T, dt) {
  if (T.dwell > 0) {
    T.dwell -= dt; T.v = 0; T.by = null; T.open = clamp(Math.min(T.dwell - 0.6, (T.dw0 || 14) - T.dwell) * 1.2, 0, 1);
    if (T.dwell <= 0) { T.open = 0; if (T.next == null) turn(T); LB.Snd && LB.Snd.tone && camNear(T.x, T.z, 60) && (LB.Snd.tone(988, 0.5, 0.05), LB.Snd.tone(1175, 0.6, 0.04, 'sine', 0.12)); T.at = null; const l = T.list; T.tgt = l[T.i]; }
    tramPlace(T, dt); return;
  }
  const nose = T.s + TR.HALF, o = pAt(T.P, nose, Q1), nx = o.x, nz = o.z, dx = o.dx, dz = o.dz; let room = T.tgt.s - T.s;
  const red = TM.signalStop(nx, nz, dx, dz) - 0.6; if (red > -1) room = Math.min(room, red);
  // wait outside the terminus until the other tram has left it
  const hold = T.dir > 0 ? sAtZ(T.P, -540) : sAtZ(T.P, -246), oth = TR.trams.find((q) => q !== T); if (oth && nose < hold + 1 && hold - nose < 60 && (T.dir > 0 ? oth.z < -545 && !(oth.dir < 0 && oth.x < -3.5 && oth.z > -556) : oth.z > -252)) room = Math.min(room, hold - nose);
  T.cross = Math.abs(T.P === TR.PN ? nz + 226 : nz + 566) < 24; T.h = Math.atan2(dx, dz); const hit = TM.clear(T, (u, q) => pAt(T.P, T.s + u, q), 2.4, TR.HALF * 2, 34, { mine: T.riding }), line = TM.signalStop(nx, nz, dx, dz, true) - 0.6; if (TM.boxed(T, line, hit, 20)) room = Math.min(room, Math.max(0, line));
  if (room < hit - 2.2) T.by = null; else room = hit - 2.2; TM.unlock(T, dt);
  const curve = (Math.abs(T.P === TR.PN ? T.z + 226 : T.z + 566) < 30) ? 4.2 : 10, want = room <= 0.03 ? 0 : Math.min(curve, Math.sqrt(2 * 0.95 * Math.max(0, room)));
  T.v = Math.max(0, T.v + clamp(want - T.v, -3.2 * dt, 1.05 * dt)); T.s += T.v * dt;
  if (T.tgt.s - T.s < 0.12 && T.v < 0.5) { T.s = T.tgt.s; T.at = T.tgt.e; T.i++; T.next = T.i < T.list.length ? T.i : null; T.dw0 = T.dwell = T.next == null ? 16 : 11; if (T.next == null) T.last = T.at; }
  tramPlace(T, dt);
}
function turn(T) {   // change ends: same place, the other track's path
  const z = T.z, d = T.dir; T.dir = -d; T.P = T.dir > 0 ? TR.PN : TR.PS; T.s = sAtZ(T.P, z); T.list = tramStops(T).filter((q) => q.s > T.s + 5); T.i = 0; T.next = 0;
  T.secs.forEach((s) => { if (s.userData.blind) { const m = s.userData.blind.material, old = m.map; m.map = LB.textTex([T.dir > 0 ? '1  Metro Arena' : '1  Castle Gate'], { w: 512, h: 98, bg: '#0a0c08', fg: '#ffb43a', size: 58 }); m.needsUpdate = true; old && old.dispose(); } });
}
const tramEta = (e) => { let best = 999; TR.trams.forEach((T) => { if (T.at === e) { best = 0; return; } const run = (d) => d / 6.2; let t; const wantN = e.sd > 0; if ((T.dir > 0) === wantN && (wantN ? T.z > e.z + 2 : T.z < e.z - 2)) t = run(Math.abs(T.z - e.z)); else { const endZ = T.dir > 0 ? TR.ZN : TR.ZS; t = run(Math.abs(T.z - endZ)) + 25 + run(Math.abs(e.z - endZ)); if ((T.dir > 0) === wantN) t += run(392) + 25; } best = Math.min(best, t); }); return best; };
let tbT = 0;
function tramBoards(dt) {
  if ((tbT -= dt) > 0) return; tbT = 2; TR.stops.forEach((e) => { if (!camNear(e.x, e.z, 45)) return; const t = tramEta(e), tx = t < 1 ? 'At stop' : t < 25 ? 'Due' : Math.max(1, Math.round(t / 60)) + ' min', key = tx; if (e.key === key) return; e.key = key; const m = e.board.material, old = m.map; m.map = LB.textTex([(e.sd > 0 ? 'Metro Arena' : 'Castle Gate') + '   ' + tx], { w: 512, h: 160, bg: '#0a0c10', fg: '#ffb43a', size: 46 }); m.needsUpdate = true; old && old.dispose(); });
}
function rideTram(T) {
  const eye = new THREE.Vector3(), sec = T.secs[1], side = T.at && T.at.sd < 0 ? 1 : -1;
  C.startRide({ sitting: true, noJoyExit: true, bus: true, exitLabel: '🚏  Get off here', canExit: () => !!T.at && T.dwell > 0.8,
    start() { T.riding = true; T.glass.opacity = 0.14; C.toast('🚋  Welcome aboard the Metro Avenue tram. Drag to look around', 3600); LB.View.start({ eye: () => (sec.updateMatrixWorld(), sec).localToWorld(eye.set(side * 0.62, 1.72, 0.2)), base: () => sec.rotation.y + (T.dir > 0 ? 0 : PI) + (T.dir > 0 ? side : -side) * 0.75, follow: () => ({ x: T.x, y: 1.9, z: T.z, h: sec.rotation.y + (T.dir > 0 ? 0 : PI), d: 25, p: 0.42 }), outYaw: 0.16, pitch: -0.04, inLabel: '🪟 Seat', text: () => '🚋 Tram 1 · ' + (T.at ? T.at.st.name + ' · doors open' : 'next: ' + (T.tgt ? T.tgt.e.st.name : '')) }); },
    step() { const v = sec.localToWorld(eye.set(side * 0.7, 0.3, 0.2)), P = C.player; P.x = v.x; P.z = v.z; P.y = v.y; P.heading = sec.rotation.y; P.fl = 0; if ((LB.View._t = (LB.View._t || 0) + 1) % 15 === 0) LB.View.text(); },
    exit() { T.riding = false; T.glass.opacity = 0.55; LB.View.stop(); const e = T.at || TR.stops[0], P = C.player; P.x = e.x; P.z = T.at ? clamp(T.z, e.z - 6, e.z + 6) : e.z; P.y = 0.24; P.fl = 0; C.collide(P); C.toast('🚏  ' + e.st.name, 2000); } });
}

/* ════════════════════ THE CABLE CAR AND THE MOUNTAIN CAFÉ ════════════════════ */
const CB = { A: [160, -186], B: [326, -411], H: 126, off: 2.7, V: 5.2, PX: { x0: 316, x1: 362, z0: -440, z1: -400 } };
const cbL = Math.hypot(CB.B[0] - CB.A[0], CB.B[1] - CB.A[1]), cbU = [(CB.B[0] - CB.A[0]) / cbL, (CB.B[1] - CB.A[1]) / cbL], cbYaw = Math.atan2(cbU[0], cbU[1]);
const segD = (x, z) => { const t = clamp(((x - CB.A[0]) * cbU[0] + (z - CB.A[1]) * cbU[1]), 0, cbL); return Math.hypot(x - CB.A[0] - cbU[0] * t, z - CB.A[1] - cbU[1] * t); };
const rectD = (x, z) => { const p = CB.PX; return Math.hypot(Math.max(p.x0 - x, x - p.x1, 0), Math.max(p.z0 - z, z - p.z1, 0)); };
// the hilltop is levelled for the terrace, and the trees are cleared under the cable (the ground is shaped at load, before init)
(window.TOWN_SITES = window.TOWN_SITES || []).push({
  active, flat(x, z, h) { const d = rectD(x, z); return d > 46 ? h : lerp(CB.H - 1.4, h, smooth(3, 46, d)); },
  near(x, z, r) { return rectD(x, z) < 5 + r || segD(x, z) < 7 + r * 0.5; }, grass(x, z) { const d = rectD(x, z); return d < 34 ? 0.7 * (1 - smooth(16, 34, d)) : 0; },
});
const ropeY = (d) => { const T = CB.tw; d = clamp(d, 0, cbL); let i = 0; while (i < T.length - 2 && d > T[i + 1][0]) i++; const a = T[i], b = T[i + 1], L = b[0] - a[0], t = (d - a[0]) / L; return lerp(a[1], b[1], t) - 4 * L * 0.018 * t * (1 - t) * (L > 25 ? 1 : 0); };
function cablePlan() {
  // supports along the line: [distance, rope height]; the two stations hold the rope level
  const ter = (d) => TownWorld.terrainH(CB.A[0] + cbU[0] * d, CB.A[1] + cbU[1] * d), T = [[0, 4.6], [13, 4.6]];
  [34, 88, 142, 190, 232].forEach((d) => T.push([d, Math.max(ter(d), 0) + 15])); T.push([cbL - 13, CB.H + 4.6], [cbL, CB.H + 4.6]);
  // keep the cabins clear of the slope between supports
  for (let it = 0; it < 6; it++) for (let i = 2; i < T.length - 3; i++) for (let d = T[i][0]; d < T[i + 1][0]; d += 4) { CB.tw = T; const gap = ropeY(d) - Math.max(0, ter(d)); if (gap < 10.5) { if (i + 1 < T.length - 2) T[i + 1][1] += (10.5 - gap) * 0.7; if (i > 1) T[i][1] += (10.5 - gap) * 0.7; } }
  CB.tw = T; CB.ter = ter;
}
// one lap: up the right-hand rope, round the wheel, down the other, round the bottom wheel. Fast on the rope, a crawl in the stations.
function cabPose(q, o) {   // q: distance round the lap
  const r = CB.off, arc = PI * r; let d, lat, turnA = 0; q = ((q % CB.lap) + CB.lap) % CB.lap;
  if (q < cbL) { d = q; lat = r; } else if (q < cbL + arc) { const a = (q - cbL) / r; d = cbL + Math.sin(a) * r; lat = Math.cos(a) * r; turnA = a; } else if (q < 2 * cbL + arc) { d = 2 * cbL + arc - q; lat = -r; turnA = PI; } else { const a = (q - 2 * cbL - arc) / r; d = -Math.sin(a) * r; lat = -Math.cos(a) * r; turnA = PI + a; }
  const nx = -cbU[1], nz = cbU[0];                                    // to the right of the way up
  o.x = CB.A[0] + cbU[0] * d + nx * lat; o.z = CB.A[1] + cbU[1] * d + nz * lat; o.y = ropeY(d); o.h = cbYaw - turnA; o.d = d; o.st = d < 9 ? 0 : d > cbL - 9 ? 1 : -1; return o;
}
function cableTimes() {
  CB.lap = 2 * cbL + 2 * PI * CB.off; const o = {}, T = [0], n = Math.ceil(CB.lap / 0.5); CB.dq = CB.lap / n;
  for (let i = 0; i < n; i++) { cabPose((i + 0.5) * CB.dq, o); const e = Math.min(o.d, cbL - o.d), v = lerp(0.55, CB.V, smooth(6, 26, e)); T.push(T[i] + CB.dq / v); }
  CB.T = T; CB.per = T[n];
}
const qAt = (t) => { t = ((t % CB.per) + CB.per) % CB.per; const T = CB.T; let lo = 0, hi = T.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; } return (lo + (t - T[lo]) / (T[hi] - T[lo])) * CB.dq; };
function superRing(r, n) { const out = [], N = 32; for (let i = 0; i <= N; i++) { const a = i / N * PI * 2, c = Math.cos(a), s = Math.sin(a); out.push([Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * r * 0.88, Math.sign(s) * Math.pow(Math.abs(s), 2 / n) * r]); } return out; }
function podBand(levels) { const pos = [], idx = [], N = 33; levels.forEach(([y, r]) => superRing(r, 3.6).forEach(([x, z]) => pos.push(x, y, z))); for (let i = 0; i < levels.length - 1; i++) for (let j = 0; j < N - 1; j++) { const k = i * N + j; idx.push(k, k + N, k + 1, k + 1, k + N, k + N + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
const FLOOR = -3.72;                                                   // cabin floor below the rope
function buildCable() {
  cablePlan(); cableTimes(); const nx = -cbU[1], nz = cbU[0], at = (d, l) => [CB.A[0] + cbU[0] * d + nx * l, CB.A[1] + cbU[1] * d + nz * l];
  // ropes
  const rp = []; [-1, 1].forEach((sd) => { const pts = []; for (let d = 0; d <= cbL; d += 3) { const [x, z] = at(d, sd * CB.off); pts.push(new THREE.Vector3(x, ropeY(d), z)); } rp.push([new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 160, 0.045, 5), 0x3a3e44]); });
  const steel = S.std({ metalness: 0.5, roughness: 0.45 }); const rm = new THREE.Mesh(LB.merge(rp), steel); rm.frustumCulled = false; G.add(rm);
  // towers: a tapered steel tube with a crossarm, sheave wheels, a ladder and a concrete foot
  const p = new PL.Parts();
  CB.tw.slice(2, -2).forEach(([d, y]) => { const [x, z] = at(d, 0), g0 = Math.max(CB.ter(d), -0.5) - 2, H = y + 1.0 - g0; p.cyl(x, g0, z, 0.36, 0.62, H, 0x9aa4a8, 16).cyl(x, g0 + 1, z, 1.4, 1.6, 1.4, 0xa8a49a, 16); p.box(x, y + 0.72, z, CB.off * 2 + 1.0, 0.34, 0.44, 0x8a9498, Math.atan2(-nz, nx)); [-1, 1].forEach((s) => { for (let k = -3; k <= 3; k++) { const [wx, wz] = at(d + k * 0.5, s * CB.off); p.add(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 12).rotateZ(PI / 2).rotateY(cbYaw), 0x2a2e34, wx, y - 0.2 + 0.0, wz); } const [bx, bz] = at(d, s * CB.off); p.box(bx, y - 0.02, bz, 0.12, 0.12, 3.6, 0x6a7478, cbYaw).box(bx, y, bz, 0.12, 0.8, 0.12, 0x6a7478); }); for (let h = 1; h < H - 1.5; h += 0.5) p.box(x + cbU[0] * -0.55, g0 + h, z - cbU[1] * 0.55, 0.4, 0.04, 0.04, 0xc8a020, Math.atan2(-nz, nx)); });
  // the two stations: a raised platform, the big wheel, a curved white canopy on slim legs, glass wind screens
  const cano = [], glassP = [], lamps = [];
  [[0, 0], [cbL, CB.H]].forEach(([d0, y], si) => {
    const s = si ? -1 : 1, c = at(d0 + s * 2, 0); const bx = (d, l, yy, w, h, dp, col) => { const [x, z] = at(d0 + s * d, l); p.box(x, yy, z, w, h, dp, col, cbYaw); };
    if (!si) bx(1.5, 0, 0, 13, 0.16, 17, 0xb4b0a6); bx(9.6, 0, y + 0.16, 13, 0.02, 0.3, 0xe0b020);
    { const [x, z] = at(d0, 0); p.cyl(x, y + 4.42, z, CB.off, CB.off, 0.16, 0x3a7a5a, 40).cyl(x, y + 4.3, z, 0.5, 0.5, 0.5, 0x2a2e34, 16).cyl(x, y, z, 0.42, 0.55, 4.4, 0xd8d6ce, 18).cyl(x, y + 4.6, z, 0.9, 0.7, 1.0, 0xe8e6de, 18); }
    // canopy: a shallow barrel over the wheel
    const W = 10.4, L = 15, g = new THREE.CylinderGeometry(9, 9, L, 28, 1, true, -0.62, 1.24); g.rotateX(-PI / 2); g.translate(0, -9 + 1.9, 0); g.rotateY(cbYaw); const [cx, cz] = at(d0 + s * 2.4, 0); cano.push([g, 0xf2f0ea, cx, y + 5.6, cz]);
    [-1, 1].forEach((l) => [-3.8, 8.4].forEach((d) => { const [x, z] = at(d0 + s * d, l * 4.95); p.cyl(x, y, z, 0.11, 0.13, 6.1, 0xd0cec6, 12); PL.col(x - 0.16, z - 0.16, x + 0.16, z + 0.16, { soft: true }); lamps.push([x, y + 5.4, z]); }));
    { const [x, z] = at(d0 - s * 4.9, 0); glassP.push([new THREE.BoxGeometry(9.6, 3.2, 0.06), 0xffffff, x, y + 1.8, z, 0, cbYaw, 0]); p.box(x, y + 0.16, z, 9.8, 0.12, 0.14, 0x8a9498, cbYaw).box(x, y + 3.4, z, 9.8, 0.12, 0.14, 0x8a9498, cbYaw); }
    const sg = PL.sign([si ? '🚠  Eagle Point · 126 m' : '🚠  Mountain Cable Car', si ? 'Down to town · every 16 seconds' : 'To Eagle Point & the Summit Café'], { w: 1024, h: 260, bg: '#1d4a3a', fg: '#ffffff', size: 82, small: 0.52 }, 6.2, 1.55); { const [x, z] = at(d0 + s * -5.05, 0); sg.position.set(x, y + 4.6, z); sg.rotation.y = cbYaw + (si ? 0 : PI); G.add(sg); }
    CB['b' + si] = at(d0 + s * 1.5, si ? -CB.off - 1.7 : CB.off + 1.7); CB['c' + si] = c;
  });
  p.mesh(S.std({ roughness: 0.55, metalness: 0.25 }), G); const cn = new THREE.Mesh(LB.merge(cano), S.env(S.std({ side: THREE.DoubleSide, roughness: 0.4 }))); cn.castShadow = true; G.add(cn);
  G.add(new THREE.Mesh(LB.merge(glassP), S.env(new THREE.MeshStandardMaterial({ color: 0xc8dce4, transparent: true, opacity: 0.24, metalness: 0.4, roughness: 0.05 }))));
  S.lamps(G, lamps);
  // the cabins, all drawn in three calls: painted shell, glass, and seats with the hanger
  const N = CB.N = Math.max(8, Math.round(CB.per / 16)), shell = podBand([[-3.86, 0.7], [-3.8, 1.02], [-3.5, 1.12], [-2.95, 1.17]]), top = podBand([[-1.62, 1.13], [-1.42, 1.06], [-1.32, 0.8], [-1.28, 0.02]]), gl = podBand([[-2.95, 1.17], [-2.3, 1.18], [-1.62, 1.13]]);
  const mer = (gs) => { let n = 0, m = 0; gs.forEach((g) => { n += g.attributes.position.count; m += g.index.count; }); const P = new Float32Array(n * 3), Nn = new Float32Array(n * 3), I = []; let o = 0; gs.forEach((g) => { P.set(g.attributes.position.array, o * 3); Nn.set(g.attributes.normal.array, o * 3); for (let i = 0; i < g.index.count; i++) I.push(g.index.getX(i) + o); o += g.attributes.position.count; }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); g.setIndex(I); return g; };
  const fit = new PL.Parts(); fit.box(0, FLOOR, 0, 1.7, 0.05, 1.95, 0x3a3e44); [-1, 1].forEach((s) => { fit.box(0, FLOOR + 0.42, s * 0.8, 1.5, 0.07, 0.4, 0x8a5a34).box(0, FLOOR + 0.05, s * 0.86, 1.4, 0.37, 0.1, 0x4a4e54).box(0, FLOOR + 0.5, s * 0.99, 1.4, 0.5, 0.06, 0x8a5a34); [-1, 1].forEach((k) => fit.box(k * 0.98, -2.95, s * 0.52, 0.05, 1.35, 0.07, 0x20262c)); });
  fit.box(0, -1.3, 0, 0.5, 0.12, 0.9, 0x5a6066).box(-0.22, -1.25, 0, 0.12, 1.15, 0.14, 0x5a6066).box(-0.1, -0.14, 0, 0.3, 0.14, 0.7, 0x5a6066);
  const im = (g, m, sh) => { const q = new THREE.InstancedMesh(g, m, N); q.frustumCulled = false; q.castShadow = !!sh; G.add(q); return q; };
  CB.im = [im(mer([shell, top]), S.env(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.3, roughness: 0.3, side: THREE.DoubleSide })), true), im(LB.merge(fit.p), S.std({ roughness: 0.6 }), true), im(gl, S.env(new THREE.MeshStandardMaterial({ color: 0x9fc4d4, metalness: 0.6, roughness: 0.04, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false })))];
  const cols = [0xc8322a, 0xe8a020, 0x1f6fa8, 0x2f8a5a, 0xf0ece0], cc = new THREE.Color(); for (let i = 0; i < N; i++) CB.im[0].setColorAt(i, cc.set(cols[i % cols.length]));
  CB.cabs = []; for (let i = 0; i < N; i++) { const cb = { i, o: {}, people: [] }; CB.cabs.push(cb); if (i % 3 === 1 && !MOBILE) for (let k = 0; k < 2; k++) { const q = LB.People.add({ x: 0, z: 0, h: 0, sit: true, noUmb: true, dress: k === 1 }); if (q) cb.people.push({ q, k }); } }
  summit();
}
const M4 = {}, CBV = {};
function cableStep(dt, t) {
  if (!CB.im) return; const nowS = Date.now() / 1000 + (TN._ff || 0), near = camNear(240, -300, 700); if (!near && !CB.riding) return;
  const { M, q, v, e, one } = M4; CB.cabs.forEach((c) => { cabPose(qAt(nowS + c.i * CB.per / CB.N), c.o); const o = c.o, sw = o.st < 0 ? Math.sin(t / 900 + c.i * 2.1) * 0.022 : 0; M.compose(v.set(o.x, o.y, o.z), q.setFromEuler(e.set(sw, o.h, sw * 0.6)), one); CB.im.forEach((m) => m.setMatrixAt(c.i, M));
    c.people.forEach(({ q: p, k }) => { p.x = o.x + Math.sin(o.h) * (k ? 0.68 : -0.68); p.z = o.z + Math.cos(o.h) * (k ? 0.68 : -0.68); p.y = o.y + FLOOR - 0.02; p.h = o.h + (k ? PI : 0); }); });
  CB.im.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
}
function rideCab(c, from) {
  const eye = new THREE.Vector3(), o = c.o, fr = from ? PI : 0;
  C.startRide({ sitting: true, noJoyExit: true, cable: true, exitLabel: '🚶  Step out here', canExit: () => o.st >= 0 && (o.st !== from || CB.left),
    start() { CB.riding = c; CB.left = false; CB.im[2].material.opacity = 0.12; C.toast(from ? '🚠  Down to town. Watch the city come up to meet you' : '🚠  Up to Eagle Point. Drag to look around', 3600);
      LB.View.start({ eye: () => eye.set(o.x, o.y + FLOOR + 1.62, o.z), base: () => o.h, follow: () => ({ x: o.x, y: o.y + FLOOR + 1.2, z: o.z, h: o.h + fr, d: 13, high: true }), yaw: from ? -0.8 : 0.9, pitch: -0.12, inLabel: '🪟 Cabin', text: () => '🚠 ' + (o.st >= 0 ? (o.st ? 'Eagle Point' : 'Valley station') + ' · doors open' : Math.max(0, Math.round(o.y + FLOOR)) + ' m up') }); },
    step() { const P = C.player; P.x = o.x; P.z = o.z; P.y = o.y + FLOOR + 0.05; P.heading = o.h; P.fl = 0; if (o.st < 0) CB.left = true; if ((LB.View._t = (LB.View._t || 0) + 1) % 12 === 0) LB.View.text(); },
    exit() { CB.riding = null; CB.im[2].material.opacity = 0.3; LB.View.stop(); const k = o.st === 1 || (o.st < 0 && o.d > cbL / 2) ? 1 : 0, b = CB['b' + k], P = C.player; P.x = b[0]; P.z = b[1]; P.y = k ? CB.H : 0.16; P.heading = cbYaw + (k ? 0 : PI); P.fl = 0; C.collide(P); C.toast(k ? '⛰️  Eagle Point, 126 m above town. Hot chocolate is on the terrace' : '🚠  Valley station', 3200); } });
}
function summit() {
  const X = CB.PX, H = CB.H, p = new PL.Parts(), w = new PL.Parts(), cx = (X.x0 + X.x1) / 2, cz = (X.z0 + X.z1) / 2, W = X.x1 - X.x0, D = X.z1 - X.z0;
  // the terrace: stone flags on a dry-stone retaining wall that runs down into the hill
  const flag = PL.cvTex(512, 512, (g) => { g.fillStyle = '#8f877a'; g.fillRect(0, 0, 512, 512); for (let r = 0; r < 8; r++) for (let c = 0; c < 6; c++) { const v = 150 + R() * 46; g.fillStyle = `rgb(${v},${v * 0.95},${v * 0.86})`; g.fillRect(c * 86 + (r % 2) * 40 + 2, r * 64 + 2, 82, 60); } for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${R() < 0.5 ? 0 : 255},${R() < 0.5 ? 0 : 255},0,.03)`; g.fillRect(R() * 512, R() * 512, 3, 3); } }, [W / 5, D / 5]);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ map: flag, roughness: 0.92 })); top.rotation.x = -PI / 2; top.position.set(cx, H, cz); top.receiveShadow = true; G.add(top);
  const st = PL.cvTex(512, 256, (g) => { g.fillStyle = '#5a5248'; g.fillRect(0, 0, 512, 256); for (let r = 0; r < 9; r++) { let x = -R() * 30; while (x < 512) { const w2 = 26 + R() * 46, v = 118 + R() * 60; g.fillStyle = `rgb(${v},${v * 0.94},${v * 0.84})`; g.beginPath(); g.roundRect ? g.roundRect(x + 2, r * 29 + 2, w2 - 3, 26, 7) : g.rect(x + 2, r * 29 + 2, w2 - 3, 26); g.fill(); x += w2; } } });
  st.wrapS = st.wrapT = THREE.RepeatWrapping; const wm = new THREE.MeshStandardMaterial({ map: st, roughness: 0.95 });
  const wall = (x, z, L, ry) => { const g = new THREE.PlaneGeometry(L, 9), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * L / 7, u.getY(i) * 2.6); const m = new THREE.Mesh(g, wm); m.position.set(x, H - 4.5, z); m.rotation.y = ry; G.add(m); }; wall(cx, X.z1, W, 0); wall(cx, X.z0, W, PI); wall(X.x0, cz, D, -PI / 2); wall(X.x1, cz, D, PI / 2);
  // glass balustrade with a timber rail, open where the cabins come in
  const gl = [], gap = (x, z) => segD(x, z) < 5.6; const rail = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 2), ry = Math.atan2(-(z1 - z0), x1 - x0); for (let i = 0; i < n; i++) { const a = (i + 0.5) / n, x = lerp(x0, x1, a), z = lerp(z0, z1, a); if (gap(x, z)) continue; gl.push([new THREE.BoxGeometry(L / n - 0.08, 0.9, 0.03), 0xffffff, x, H + 0.55, z, 0, ry, 0]); p.box(x, H + 1.02, z, L / n + 0.02, 0.07, 0.12, 0x8a5a34, ry).cyl(lerp(x0, x1, i / n), H, lerp(z0, z1, i / n), 0.035, 0.035, 1.02, 0x3a4046, 8); } };
  rail(X.x0, X.z1, X.x1, X.z1); rail(X.x1, X.z0, X.x0, X.z0); rail(X.x0, X.z0, X.x0, X.z1); rail(X.x1, X.z1, X.x1, X.z0);
  PL.col(X.x0 - 2, X.z0 - 2, X.x0 + 0.1, X.z1 + 2); PL.col(X.x1 - 0.1, X.z0 - 2, X.x1 + 2, X.z1 + 2); PL.col(X.x0, X.z0 - 2, X.x1, X.z0 + 0.1); PL.col(X.x0, X.z1 - 0.1, X.x1, X.z1 + 2);
  // the Summit Café: a timber and stone chalet, open to the terrace on its west side
  const bx0 = X.x1 - 13.5, bx1 = X.x1 - 1.5, bz0 = X.z0 + 3, bz1 = X.z1 - 6, bz = (bz0 + bz1) / 2, bl = bz1 - bz0, wood = 0x7a4e2c, dk = 0x4e3220;
  p.box((bx0 + bx1) / 2, H, bz, bx1 - bx0, 0.05, bl, 0x9a6e44); p.box(bx1, H, bz, 0.35, 3.3, bl, 0xa39a8c).box((bx0 + bx1) / 2, H, bz0, bx1 - bx0, 3.3, 0.35, 0xa39a8c).box((bx0 + bx1) / 2, H, bz1, bx1 - bx0, 3.3, 0.35, 0xa39a8c);
  for (let i = 0; i <= 8; i++) { const z = lerp(bz0, bz1, i / 8); p.box(bx0, H, z, 0.26, 3.3, 0.26, dk); } p.box(bx0, H + 3.1, bz, 0.34, 0.34, bl + 0.4, dk);
  const rfW = 8.1; [-1, 1].forEach((s) => w.add(new THREE.BoxGeometry(rfW, 0.22, bl + 3.2), 0x54402f, (bx0 + bx1) / 2 + s * 3.65 - 0.4, H + 4.66, bz, 0, 0, -s * 0.38)); w.box((bx0 + bx1) / 2 - 0.4, H + 6.08, bz, 0.5, 0.18, bl + 3.3, 0x3a2c20);
  [bz0 - 0.1, bz1 + 0.1].forEach((z) => { const sh = new THREE.Shape(); sh.moveTo(-6.2, 0); sh.lineTo(6.2, 0); sh.lineTo(0, 2.5); const g = new THREE.ShapeGeometry(sh); [0, PI].forEach((ry) => w.add(g.clone(), wood, (bx0 + bx1) / 2, H + 3.25, z, 0, ry, 0)); });
  p.box(bx1 - 2.2, H, bz1 - 3, 1.3, 7.4, 1.3, 0x8d8478).box(bx1 - 2.2, H + 7.4, bz1 - 3, 1.6, 0.2, 1.6, 0x5a544c);   // chimney with a hearth inside
  p.box(bx1 - 3.05, H, bz1 - 3, 0.5, 1.5, 2.6, 0x7a7268).box(bx1 - 3.32, H + 0.12, bz1 - 3, 0.1, 0.9, 1.4, 0x120c08); const fire = PL.glow(0xff8a30, 1.7, 0.9); fire.position.set(bx1 - 3.45, H + 0.5, bz1 - 3); G.add(fire); CB.fire = fire;
  // the counter, a pastry case, the coffee machine, a blackboard
  p.box(bx1 - 3.4, H, bz0 + 4.6, 0.8, 1.08, 6.2, wood).box(bx1 - 3.4, H + 1.08, bz0 + 4.6, 0.95, 0.06, 6.4, 0xd8cfc0).box(bx1 - 3.4, H + 1.14, bz0 + 2.8, 0.6, 0.46, 0.9, 0xb8bcc0).box(bx1 - 3.6, H + 1.42, bz0 + 2.8, 0.2, 0.08, 0.7, 0x20242a); gl.push([new THREE.BoxGeometry(0.7, 0.55, 1.9), 0xffffff, bx1 - 3.4, H + 1.42, bz0 + 5.4]);
  for (let k = 0; k < 10; k++) p.add(new THREE.SphereGeometry(0.09, 8, 6), RPc([0xc88a4a, 0x8a4a2a, 0xe8c890, 0xb85a6a]), bx1 - 3.4 + (k % 2 ? 0.16 : -0.16), H + 1.24, bz0 + 4.7 + k * 0.16, 0, 0, 0, 1, 0.7, 1.2);
  p.box(bx1 - 0.35, H + 1.2, bz0 + 4.6, 0.3, 0.06, 5.6, wood).box(bx1 - 0.35, H + 1.75, bz0 + 4.6, 0.3, 0.06, 5.6, wood); for (let k = 0; k < 22; k++) p.cyl(bx1 - 0.36, H + (k % 2 ? 1.26 : 1.81), bz0 + 1.95 + k * 0.25, 0.05, 0.045, 0.13, RPc([0xf4f0e6, 0xd8cfc0, 0x4a7a8a, 0xb85a3a]), 10);
  const bb = PL.sign(['Summit Café', 'Hot chocolate 4 · Coffee 3', 'Apple strudel 5 · Cheese toastie 6'], { w: 768, h: 384, bg: '#20261f', fg: '#f4eeda', size: 74 }, 3.2, 1.6); bb.position.set(bx1 - 0.2, H + 2.55, bz0 + 4.6); bb.rotation.y = -PI / 2; G.add(bb);
  const nm = PL.sign(['☕  SUMMIT CAFÉ'], { w: 1024, h: 150, bg: '#3a2416', fg: '#f4e4c0', size: 92 }, 4.8, 0.7); nm.position.set(bx0 - 0.2, H + 2.78, bz); nm.rotation.y = -PI / 2; G.add(nm);
  PL.col(bx1 - 0.3, bz0, bx1 + 0.3, bz1); PL.col(bx0, bz0 - 0.2, bx1, bz0 + 0.2); PL.col(bx0, bz1 - 0.2, bx1, bz1 + 0.2); PL.col(bx1 - 3.9, bz0 + 1.4, bx1 - 2.9, bz0 + 7.8, { soft: true }); PL.col(bx1 - 3.3, bz1 - 4.4, bx1 - 0.3, bz1 - 1.6);
  // tables: some indoors by the fire, most out on the terrace under parasols
  CB.seats = []; const table = (x, z, par) => { p.cyl(x, H, z, 0.32, 0.36, 0.05, 0x2c3034, 16).cyl(x, H, z, 0.04, 0.04, 0.72, 0x2c3034, 8).cyl(x, H + 0.72, z, 0.55, 0.55, 0.04, 0xa87848, 24); [0, PI / 2, PI, -PI / 2].forEach((a, i) => { if (i % 2 && !par) return; const sx = x + Math.sin(a) * 0.98, sz = z + Math.cos(a) * 0.98, h = a + PI; p.box(sx, H + 0.42, sz, 0.42, 0.05, 0.42, wood, h).box(sx - Math.sin(h) * 0.2, H + 0.47, sz - Math.cos(h) * 0.2, 0.42, 0.45, 0.05, wood, h); [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]].forEach(([a2, b2]) => p.box(sx + a2, H, sz + b2, 0.035, 0.42, 0.035, 0x2c3034)); CB.seats.push({ x: sx, z: sz, h }); }); PL.col(x - 0.4, z - 0.4, x + 0.4, z + 0.4, { soft: true });
    if (par) { p.cyl(x, H + 0.72, z, 0.03, 0.03, 1.9, 0xd8d4ca, 8); w.add(new THREE.ConeGeometry(1.5, 0.55, 12, 1, true), RPc([0xb8322c, 0x2f6a4a, 0xf0e6d0]), x, H + 2.6, z); } };
  function RPc(a) { return a[Math.floor(R() * a.length)]; }
  [[X.x0 + 4, X.z0 + 5], [X.x0 + 4, X.z0 + 11], [X.x0 + 10, X.z0 + 5], [X.x0 + 10, X.z0 + 11], [X.x0 + 17, X.z0 + 5], [X.x0 + 23, X.z1 - 4], [X.x0 + 29, X.z1 - 4]].forEach(([x, z]) => table(x, z, true)); [[bx0 + 2.6, bz0 + 3], [bx0 + 2.6, bz0 + 8.5], [bx0 + 2.6, bz1 - 7], [bx0 + 4.8, bz1 - 3]].forEach(([x, z]) => table(x, z, false));
  // two brass telescopes on the west rail, planters, a flag, a summit cairn
  CB.scopes = [[X.x0 + 1.0, X.z0 + 8, -PI / 2 + 0.3], [X.x0 + 1.0, X.z0 + 16, -PI / 2 + 0.75]]; CB.scopes.forEach(([x, z, h]) => { p.cyl(x, H, z, 0.06, 0.22, 1.25, 0x3a4046, 12); p.add(new THREE.CylinderGeometry(0.1, 0.13, 0.62, 14).rotateX(PI / 2).rotateY(h), 0xc89a3a, x, H + 1.36, z); });
  for (let i = 0; i < 5; i++) { const x = X.x0 + 6 + i * 6.4, z = X.z0 + 0.9; p.box(x, H, z, 1.8, 0.5, 0.6, 0x6a5038); for (let k = 0; k < 6; k++) w.add(new THREE.IcosahedronGeometry(0.2, 1), RPc([0xd8486a, 0xe8b838, 0xf0e8f0, 0x7a4aa8, 0x3f6f3a]), x - 0.7 + k * 0.28, H + 0.6 + (k % 2) * 0.07, z); }
  for (let k = 0; k < 14; k++) { const ly = k < 6 ? 0 : k < 10 ? 1 : k < 13 ? 2 : 3, a = k * 2.4, r = [0.62, 0.36, 0.17, 0][ly]; w.add(PL.blob([0.4, 0.33, 0.26, 0.2][ly], k), [0x8d8577, 0x7e776b, 0x9a9284][k % 3], X.x0 + 20 + Math.cos(a) * r, H + [0.2, 0.58, 0.92, 1.18][ly], X.z1 - 10 + Math.sin(a) * r, 0, 0, 0, 1, 0.72, 1); } PL.col(X.x0 + 19, X.z1 - 11, X.x0 + 21, X.z1 - 9);
  const cs = PL.sign(['Eagle Point', '126 m'], { w: 384, h: 220, bg: '#5a3a20', fg: '#f4e4c0', size: 58 }, 1.1, 0.62); cs.position.set(X.x0 + 20, H + 0.62, X.z1 - 8.9); G.add(cs);
  p.mesh(S.std({ roughness: 0.7 }), G); const wmsh = w.mesh(S.std({ roughness: 0.85, side: THREE.DoubleSide }), G);
  G.add(new THREE.Mesh(LB.merge(gl), S.env(new THREE.MeshStandardMaterial({ color: 0xc8dce4, transparent: true, opacity: 0.22, metalness: 0.4, roughness: 0.05 }))));
  S.lamps(G, [[bx0 + 2, H + 2.9, bz0 + 4], [bx0 + 2, H + 2.9, bz1 - 6], [bx0 + 7, H + 2.9, bz], [X.x0 + 12, H + 2.8, X.z0 + 1], [X.x0 + 26, H + 2.8, X.z1 - 1]]);
  // guests and the barista
  const used = [1, 4, 9, 14, 22]; used.forEach((i) => { const s = CB.seats[i]; if (!s) return; const q = LB.People.add({ x: s.x, z: s.z, h: s.h, sit: true, dress: i % 2 === 0 }); if (q) { q.y = H - 0.03; s.taken = true; } }); const b = LB.People.add({ x: bx1 - 1.9, z: bz0 + 4.6, h: -PI / 2, noUmb: true, cols: { shirt: 0x2f4a3a, pants: 0x20242a } }); if (b) b.y = H;
  const wk = LB.People.add({ x: X.x0 + 1.6, z: X.z0 + 24, h: -PI / 2 + 0.3 }); if (wk) wk.y = H; CB.counter = [bx1 - 4.6, bz0 + 4.6];
}
function sitHere(s, y, msg) {
  const P = C.player; C.startRide({ sitting: true, noJoyExit: true, exitLabel: '🧍  Stand up', start() { P.x = s.x; P.z = s.z; P.heading = s.h; P.y = y; P.fl = 0; if (msg) C.toast(msg, 2600); }, step() { P.x = s.x; P.z = s.z; P.y = y; P.heading = s.h; }, exit() { P.x = s.x - Math.sin(s.h) * 0.7; P.z = s.z - Math.cos(s.h) * 0.7; P.y = y; C.collide(P); } });
}
TN.sitHere = sitHere;
function scope(s) {
  const eye = new THREE.Vector3(s[0] - 0.4, CB.H + 1.5, s[1]);
  C.startRide({ sitting: false, noJoyExit: true, exitLabel: '🔭  Step back', start() { LB.View.start({ eye: () => eye, base: () => s[2], pitch: -0.2, inLabel: '🔭 Scope', text: () => '🔭 Eagle Point telescope · drag to look' }); window.TOWN_FOV = 15; C.toast('🔭  Can you find the castle, the zoo and the airport?', 3200); }, step() {}, exit() { window.TOWN_FOV = 0; LB.View.stop(); } });
}
const onTop = (x, z) => x > CB.PX.x0 - 0.5 && x < CB.PX.x1 + 0.5 && z > CB.PX.z0 - 0.5 && z < CB.PX.z1 + 0.5;
function cafeMenu() {
  const buy = (n, t, msg) => async () => { if (await S.pay(n, t)) { C.toast(msg, 3000); S.bell && S.bell(); } };
  S.card('☕  Summit Café', ['Open every day, whatever the weather. Everything is made up here on the mountain.'], [['🍫 Hot chocolate · 4 🪙', buy(4, 'Hot chocolate 🍫', '🍫  Whipped cream, marshmallows, and that view')], ['☕ Coffee · 3 🪙', buy(3, 'Coffee ☕', '☕  Strong, hot, and 126 metres up')], ['🥧 Apple strudel · 5 🪙', buy(5, 'Apple strudel 🥧', '🥧  Still warm, with vanilla sauce')], ['🧀 Cheese toastie · 6 🪙', buy(6, 'Cheese toastie 🧀', '🧀  Crisp outside, molten inside')], ['Not now', null]]);
}

/* ════════════════════ THE HELI TAXI ════════════════════ */
const HT = { pads: [], at: 2, a: null, fare: 12, rpm: 0 };
function buildHeli() {
  const h = TM.helipad, y0 = TM.AP.y;
  HT.pads = [
    { name: 'Harbour Tower', e: '🏙', p: [h.x, h.y, h.z], desk: [-13.4, -413, PI / 2], out: [-12.2, -413, PI / 2], roof: true },
    { name: 'Metro General Hospital', e: '🏥', p: [83.5, 24.5, -708], desk: [70.6, -641.4, 0], out: [70.6, -639.6, 0], roof: true },
    { name: 'Seaside Airport', e: '✈', p: [-384, y0 + 0.02, -322], desk: [-374.5, -322, PI / 2], out: [-372.8, -322, PI / 2], roof: false },
  ];
  const a = TM._dev.buildAircraft('heli'); HT.a = a; G.add(a.g); a.g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  [-1, 1].forEach((s) => { const d = PL.sign(['HELI TAXI'], { w: 512, h: 96, bg: '#c62b2b', fg: '#ffffff', size: 66 }, 1.7, 0.32); d.position.set(s * 1.23, 0.02, 0.2); d.rotation.y = s * PI / 2; a.body.add(d); });
  const pt = new PL.Parts(), p = HT.pads[2].p; pt.cyl(p[0], y0 - 0.02, p[2], 7.5, 7.5, 0.05, 0x3a3d42, 40).mesh(S.std({ roughness: 0.9 }), G);
  const Hm = new THREE.Mesh(new THREE.CircleGeometry(6.8, 40), new THREE.MeshStandardMaterial({ map: PL.cvTex(256, 256, (g) => { g.fillStyle = '#3a3d42'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#f2d21a'; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 116, 0, 7); g.stroke(); g.fillStyle = '#fff'; g.font = '800 150px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', 128, 136); }), roughness: 0.9 })); Hm.rotation.x = -PI / 2; Hm.position.set(p[0], y0 + 0.045, p[2]); Hm.receiveShadow = true; G.add(Hm);
  const dk = new PL.Parts(); HT.pads.forEach((q) => { const [x, z, h] = q.desk, y = PL.ground(x, z), sx = Math.sin(h), sz = Math.cos(h); dk.box(x, y, z, 0.9, 1.05, 0.55, 0x2a3440, h).box(x, y + 1.05, z, 1.0, 0.05, 0.65, 0xd8d4cc, h).cyl(x - sz * 0.7, y, z + sx * 0.7, 0.05, 0.05, 2.9, 0x8a9096, 10); const s = PL.sign(['🚁  Heli Taxi', q.name], { w: 640, h: 240, bg: '#c62b2b', fg: '#ffffff', size: 70 }, 1.6, 0.6); s.position.set(x + sx * 0.06, y + 2.55, z + sz * 0.06); s.rotation.y = h; G.add(s); const s2 = s.clone(); s2.position.set(x - sx * 0.06, y + 2.55, z - sz * 0.06); s2.rotation.y = h + PI; G.add(s2); PL.col(x - 0.5, z - 0.5, x + 0.5, z + 0.5, { soft: true }); }); dk.mesh(S.std({ roughness: 0.6 }), G);
  park(HT.at);
}
function park(i) { const p = HT.pads[i].p, a = HT.a; HT.at = i; a.g.position.set(p[0], p[1], p[2]); a.g.rotation.set(0, [PI, PI, PI / 2 + PI][i], 0, 'YXZ'); HT.yaw = a.g.rotation.y; }
const LEGS = { '0-2': [[-70, 178, -416], [-190, 130, -400], [-320, 70, -350]], '2-0': [[-330, 60, -350], [-200, 130, -396], [-80, 182, -412]], '0-1': [[-6, 190, -450], [8, 170, -560], [50, 90, -660]], '1-0': [[50, 80, -650], [4, 170, -560], [-4, 192, -450]], '1-2': [[20, 100, -650], [-120, 120, -560], [-290, 80, -390]], '2-1': [[-300, 90, -400], [-110, 125, -560], [30, 90, -650]] };
function heliMenu(i) {
  const go = (j) => async () => { if (await S.pay(HT.fare, 'Heli taxi 🚁')) flyTo(i, j); };
  S.card('🚁  Heli Taxi · ' + HT.pads[i].name, ['Where to? ' + HT.fare + ' coins, about a minute door to door.' + (HT.pads[i].roof ? ' The lift takes you up to the pad.' : '')], HT.pads.map((q, j) => (j === i ? null : [q.e + '  ' + q.name + ' · ' + HT.fare + ' 🪙', go(j)])).filter(Boolean).concat(i === 2 && TM.flyMine ? [['🕹  Fly one yourself · free', () => { if (!TM.flyMine('heli')) C.toast('🚁  Your helicopter is out just now', 2200); }]] : [], [['Not now', null]]));
}
function flyTo(i, j) {
  const A = HT.pads[i].p, B = HT.pads[j].p, V = (p) => new THREE.Vector3(p[0], p[1], p[2]), mid = LEGS[i + '-' + j].map(V), up = V([A[0], A[1] + 26, A[2]]), ov = V([B[0], B[1] + 20, B[2]]), crv = new THREE.CatmullRomCurve3([up].concat(mid, [ov]), false, 'centripetal'), len = crv.getLength(), a = HT.a, eye = new THREE.Vector3(), tan = new THREE.Vector3();
  let ph = 0, t = 0, s = 0, v = 0, bank = 0, pit = 0, done = false; const T1 = 5;
  PL.fadeGo('', () => {
    park(i); let yaw = HT.yaw; HT.busy = true;
    C.startRide({ sitting: true, noJoyExit: true, heli: true, exitLabel: '🚪  Step out', canExit: () => done,
      start() { C.toast('🚁  Seatbelts on. Next stop: ' + HT.pads[j].name, 3400); LB.View.start({ eye: () => (a.g.updateMatrixWorld(), a.body).localToWorld(eye.set(0.42, 0.66, 1.72)), base: () => a.g.rotation.y, follow: () => ({ x: a.g.position.x, y: a.g.position.y + 1.4, z: a.g.position.z, h: HT.yaw, d: 17, high: true }), pitch: -0.12, inLabel: '🪟 Seat', text: () => '🚁 To ' + HT.pads[j].name + (done ? ' · landed' : ph === 0 ? ' · starting up' : ' · ' + Math.round(a.g.position.y) + ' m · ' + Math.round(v * 3.6) + ' km/h') }); },
      step(dt) {
        dt = Math.min(dt || 0.016, 0.05); t += dt; const P = C.player, g = a.g;
        if (ph === 0) { HT.rpm = Math.min(1, HT.rpm + dt * 0.32); if (HT.rpm >= 1) { ph = 1; t = 0; } }
        else if (ph === 1) { const k = clamp(t / T1, 0, 1), u = k * k * (3 - 2 * k); g.position.y = lerp(A[1], up.y, u); crv.getTangentAt(0.02, tan); yaw += wrap(Math.atan2(tan.x, tan.z) - yaw) * Math.min(1, dt * 1.1 * k); if (k >= 1) { ph = 2; } }
        else if (ph === 2) { const left = len - s, want = Math.min(38, Math.sqrt(2 * 5.2 * Math.max(0.02, left)) + 0.3); v += clamp(want - v, -8 * dt, 6 * dt); s = Math.min(len, s + v * dt); const u = s / len; crv.getPointAt(u, g.position); crv.getTangentAt(clamp(u + 0.02, 0, 1), tan); const dh = Math.hypot(tan.x, tan.z) > 0.15 ? wrap(Math.atan2(tan.x, tan.z) - yaw) : 0; yaw += dh * Math.min(1, dt * 1.4); bank += (clamp(-dh * 1.2, -0.35, 0.35) * Math.min(1, v / 20) - bank) * Math.min(1, dt * 1.6); pit += ((left > 60 ? 0.1 : -0.09) * Math.min(1, v / 18) - pit) * Math.min(1, dt * 1.2); if (left < 0.4) { ph = 3; t = 0; v = 0; } }
        else if (ph === 3) { const k = clamp(t / 5, 0, 1), u = k * k * (3 - 2 * k); g.position.set(B[0], lerp(ov.y, B[1], u), B[2]); bank *= 1 - Math.min(1, dt * 3); pit *= 1 - Math.min(1, dt * 3); if (k >= 1) { ph = 4; done = true; HT.at = j; C.toast('🚁  Landed at ' + HT.pads[j].name, 2600); } }
        else HT.rpm = Math.max(0.12, HT.rpm - dt * 0.2);
        HT.yaw = yaw; g.rotation.set(pit, yaw, bank, 'YXZ'); P.x = g.position.x; P.z = g.position.z; P.y = g.position.y; P.heading = yaw; P.fl = 0; if ((LB.View._t = (LB.View._t || 0) + 1) % 12 === 0) LB.View.text();
      },
      exit() { LB.View.stop(); HT.busy = false; const ok = done, q = HT.pads[ok ? j : i]; park(ok ? j : i); const P = C.player; P.x = q.out[0]; P.z = q.out[1]; P.y = PL.ground(P.x, P.z); P.heading = q.out[2]; P.fl = 0; C.collide(P); if (ok && q.roof) C.toast('🛗  The lift brings you down to the street', 2400); } });
  });
}
const wrap = (a) => { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; };
function heliStep(dt, t) {
  const a = HT.a; if (!a) return; if (!HT.busy) HT.rpm = Math.max(0, HT.rpm - dt * 0.12); a.spin.forEach((s) => { s.m.rotation[s.axis] += HT.rpm * 26 * s.k * dt; }); a.disc.material.opacity = HT.rpm > 0.6 ? (HT.rpm - 0.6) * 0.3 : 0;
  if (HT.busy && LB.Snd && LB.Snd.tone && (HT.st = (HT.st || 0) - dt) < 0) { HT.st = 0.16; LB.Snd.tone(58 + HT.rpm * 26, 0.12, 0.035 * HT.rpm, 'triangle'); }
}

/* ════════════════════ GROUND, PROMPTS, INIT ════════════════════ */
function ground(x, z) {
  if (onTop(x, z)) return CB.H;
  const d = (x - CB.A[0]) * cbU[0] + (z - CB.A[1]) * cbU[1], l = -(x - CB.A[0]) * cbU[1] + (z - CB.A[1]) * cbU[0]; if (d > -7 && d < 10 && Math.abs(l) < 6.5) return 0.16;
  if (Math.abs(x) > 6.2 && Math.abs(x) < 9.8 && z < -190 && z > -602) for (const e of TR.stops) if (Math.sign(x) === e.sd && Math.abs(z - e.z) < 7.6) return 0.24;
  return null;
}
function candidates() {
  const P = C.player; if (C.ride || !P.out || (C.KIT && C.KIT.inShop)) return null;
  for (const T of TR.trams) if (T.at && T.dwell > 1 && Math.abs(P.x - T.at.x) < 2.4 && Math.abs(P.z - T.at.z) < 9) { const nx = T.next != null && T.list[T.i] ? T.list[T.i].e.st.name : (T.dir > 0 ? 'Castle Gate line' : 'Metro Arena line'); return { label: '🚋  Board the tram · next stop ' + nx, run: () => rideTram(T) }; }
  if (Math.abs(P.x) < 11 && P.z < -190) for (const e of TR.stops) if (Math.abs(P.x - e.x) < 2 && Math.abs(P.z - e.z) < 7.4) { const t = tramEta(e); return { label: '🚋  Next tram ' + (t < 25 ? 'arriving' : 'in ' + (t < 90 ? Math.round(t / 10) * 10 + ' s' : Math.round(t / 60) + ' min')), run: () => C.toast('🚋  Trams run up and down Metro Avenue every few minutes. Free to ride', 2800) }; }
  for (const k of [0, 1]) { const b = CB['b' + k]; if (b && Math.hypot(P.x - b[0], P.z - b[1]) < 3.6 && (k ? onTop(P.x, P.z) : true)) { const c = CB.cabs.filter((q) => q.o.st === k).sort((m, n) => Math.hypot(m.o.x - P.x, m.o.z - P.z) - Math.hypot(n.o.x - P.x, n.o.z - P.z))[0]; if (c) return { label: k ? '🚠  Ride the cable car down' : '🚠  Ride the cable car up', run: () => rideCab(c, k) }; return { label: '🚠  Next cabin in a moment', run: () => C.toast('🚠  A cabin comes through every 16 seconds', 2000) }; } }
  if (onTop(P.x, P.z)) {
    if (CB.counter && Math.hypot(P.x - CB.counter[0], P.z - CB.counter[1]) < 2.6) return { label: '☕  Order at the Summit Café', run: cafeMenu };
    for (const s of CB.scopes) if (Math.hypot(P.x - s[0], P.z - s[1]) < 1.7) return { label: '🔭  Look through the telescope', run: () => scope(s) };
    let best = null, bd = 1.1; CB.seats.forEach((s) => { if (s.taken) return; const d = Math.hypot(P.x - s.x, P.z - s.z); if (d < bd) { bd = d; best = s; } }); if (best) return { label: '🪑  Sit down', run: () => sitHere(best, CB.H, '⛰️  What a view') };
  }
  for (let i = 0; i < HT.pads.length; i++) { const d = HT.pads[i].desk; if (Math.hypot(P.x - d[0], P.z - d[1]) < 2.3) return { label: '🚁  Heli taxi', run: () => heliMenu(i) }; }
  if (HT.a && !HT.busy) { const g = HT.a.g.position; if (Math.hypot(P.x - g.x, P.z - g.z) < 9 && Math.abs((P.y || 0) - g.y) < 4) return { label: '🚁  Heli taxi', run: () => heliMenu(HT.at) }; }   // the red helicopter itself, not only its desk
  return null;
}
TN.init = async function (api) {
  C = api; THREE = api.THREE; if (!active() || !window.TownSouth || !TownSouth.lib || !window.TownPlaces || !window.TownLife || !window.TownWorld) return;
  S = TownSouth.lib(); LB = TownLife.lib(); PL = TownPlaces.lib(); TM = window.TownMetro; TV.a = new THREE.Vector3(); Object.assign(M4, { M: new THREE.Matrix4(), q: new THREE.Quaternion(), v: new THREE.Vector3(), e: new THREE.Euler(0, 0, 0, 'YXZ'), one: new THREE.Vector3(1, 1, 1) });
  G = new THREE.Group(); G.name = 'lines'; C.scene.add(G); TN.G = G; const tryB = (n, f) => { try { f(); } catch (e) { console.warn('[lines] ' + n, e); } };
  tryB('tracks', () => { tramPaths(); buildTracks(); buildStops(); });
  tryB('trams', () => { for (let i = 0; i < 2; i++) { const T = tramModel('Tram ' + (i + 1)); if (i) { T.dir = -1; T.P = TR.PS; } T.s = sAtZ(T.P, i ? TR.ZN : TR.ZS); T.list = tramStops(T).filter((q) => q.s > T.s + 5); T.i = 0; T.next = 0; T.at = TR.stops.find((e) => e.z === (i ? TR.ZN : TR.ZS)); T.dw0 = T.dwell = 10 + i * 6; TR.trams.push(T); tramPlace(T, 0); } });
  tryB('cable', buildCable); tryB('heli', buildHeli);
  const L = window.TownLife, og = L.extraGround; L.extraGround = (x, z) => { const h = ground(x, z); if (h != null) return h; return og ? og(x, z) : null; };
  const tele = (n, x, z, y) => { TownSouth.teleAdd(n, x, z, y); if (window.TownMap) (TownMap.extraPlaces = TownMap.extraPlaces || []).push({ name: n, x, z }); };
  tele('🚋 Tram · Castle Gate', -8, -194, PI); if (CB.b0) tele('🚠 Cable car', CB.b0[0] - cbU[0] * 3, CB.b0[1] - cbU[1] * 3, cbYaw); tele('🚁 Heli taxi · Harbour Tower', -11.6, -411, -PI / 2);
  C.candidateHooks.unshift(() => { try { return candidates(); } catch (e) { return null; } });
  let nt = 0; C.frameHooks.push((dt, t) => { try { dt = Math.min(dt || 0.016, 0.1); const city = camNear(0, -400, 620); TR.trams.forEach((T) => { if (city || T.riding) tramStep(T, dt); }); if (city) tramBoards(dt); cableStep(dt, t || performance.now()); heliStep(dt, t); if (CB.fire) CB.fire.material.opacity = 0.7 + 0.25 * Math.sin(performance.now() / 90) * Math.sin(performance.now() / 37); if ((nt -= dt) < 0) { nt = 1.5; const k = S.dark ? S.dark() : 0; NIGHT.forEach((n) => { n.m.emissiveIntensity = (n.base || 0) + k * n.k; }); } } catch (e) { if (!TN._e) { TN._e = 1; console.warn('[lines] step', e); } } });
  Object.assign(TN, { TR, CB, HT, flyTo, rideCab, rideTram, scope }); window.__lines = TN;
};
})();
