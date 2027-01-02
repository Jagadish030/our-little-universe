/* ═══════════════════════════════════════════════════════════════════════════════════════════════════
   town-rail.js — the railway for Our Little Castle

   • The Circle Line: a double-track electrified ring round the whole town. It now swings round the back
     of the castle instead of running through it. Seven island-platform stations with canopies, benches,
     lamps and live departure boards.
   • The Mountain Line: an express route that leaves Town Station, runs past the Fairground (Sky Wheel and
     balloons), loops round the balloon field, climbs out through a rock cutting and vanishes into a
     twin-bore tunnel in the hills, coming back out on the other track.
   • Trains: two electric units, a heritage steam train with a puffing chimney, a four-car express and a
     long freight. They brake for stations, curves, each other and for you if you stand on the line.
   • Junctions, crossovers, a depot with sidings and an engine shed, a level crossing on the avenue with
     barriers and flashing lights, signals, overhead wires and masts.
   • Riding: walk onto a platform when a train is in and board. You sit in a real seat by the window. Drag
     to look around, or switch to the outside view. There are announcements and doors that slide open.

   A plug-in like town.js and town-world.js: it attaches to CASTLE_API. With Graphics set to Off the old
   little train comes back exactly as it was.
   ═══════════════════════════════════════════════════════════════════════════════════════════════════ */
(function () {
'use strict';
const TR = window.TownRail = {};
let C = null, THREE = null;
const PI = Math.PI, lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
let seed = 1; const R = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }, RR = (a, b) => a + (b - a) * R(), RP = (a) => a[Math.floor(R() * a.length)];
TR.active = () => { const W = window.TownWorld; return !!(W && W.GFX && W.GFX.want !== 'classic'); };
const ULTRA = () => !!(window.TownWorld && TownWorld.GFX && TownWorld.GFX.want === 'ultra');

/* heights above the ground (metres) */
const H = { ballast: 0.27, sleeper: 0.36, rail: 0.5, plat: 1.1, floor: 1.5, wire: 5.6 };

/* ════════════════════ TRACK GEOMETRY: straights, curves and smooth links, sampled every half metre ════════════════════ */
const STEP = 0.5;
class Turtle {
  constructor(x, z, h) { this.p = []; this.x = x; this.z = z; this.h = h; this.len = 0; this.marks = {}; }
  pt() { this.p.push([this.x, this.z]); }
  mv(d, h) { this.x += Math.sin(h) * d; this.z += Math.cos(h) * d; this.len += d; }
  line(L) { const n = Math.max(1, Math.ceil(L / STEP)); for (let i = 0; i < n; i++) { this.pt(); this.mv(L / n, this.h); } return this; }
  arc(r, a) { const n = Math.max(2, Math.ceil(Math.abs(a) * r / STEP)), da = a / n, ch = 2 * r * Math.sin(Math.abs(da) / 2); for (let i = 0; i < n; i++) { this.pt(); this.mv(ch, this.h + da / 2); this.h += da; } return this; }
  to(x, z, h, k) {   // a smooth Hermite link to a target position and heading
    const d = Math.hypot(x - this.x, z - this.z) * (k || 1), x0 = this.x, z0 = this.z, h0 = this.h, N = 300; let px = x0, pz = z0;
    for (let i = 1; i <= N; i++) {
      const t = i / N, t2 = t * t, t3 = t2 * t, a = 2 * t3 - 3 * t2 + 1, b = t3 - 2 * t2 + t, c = -2 * t3 + 3 * t2, e = t3 - t2;
      const nx = a * x0 + b * Math.sin(h0) * d + c * x + e * Math.sin(h) * d, nz = a * z0 + b * Math.cos(h0) * d + c * z + e * Math.cos(h) * d;
      this.p.push([px, pz]); this.len += Math.hypot(nx - px, nz - pz); px = nx; pz = nz;
    }
    this.x = x; this.z = z; this.h = h; return this;
  }
  mark(k) { this.marks[k] = this.len; return this; }
  end() { this.pt(); return this.p; }
}
function resample(pts, closed, step) {
  const n0 = pts.length, cum = [0];
  for (let i = 1; i < n0 + (closed ? 1 : 0); i++) { const a = pts[i - 1], b = pts[i % n0]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const L = cum[cum.length - 1], n = Math.max(2, Math.round(L / step)), ds = closed ? L / n : L / (n - 1);
  const X = new Float32Array(n), Z = new Float32Array(n), Hh = new Float32Array(n); let j = 0;
  for (let i = 0; i < n; i++) {
    const s = i * ds; while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const a = pts[j], b = pts[(j + 1) % n0], seg = cum[j + 1] - cum[j], f = seg > 1e-6 ? clamp((s - cum[j]) / seg, 0, 1) : 0; X[i] = a[0] + (b[0] - a[0]) * f; Z[i] = a[1] + (b[1] - a[1]) * f;
  }
  for (let i = 0; i < n; i++) { const a = closed ? (i - 1 + n) % n : Math.max(0, i - 1), b = closed ? (i + 1) % n : Math.min(n - 1, i + 1); Hh[i] = Math.atan2(X[b] - X[a], Z[b] - Z[a]); }
  return { n, ds, L, closed, x: X, z: Z, h: Hh };
}
function mkTrack(name, pts, closed, o) { const T = resample(pts, closed, STEP); T.name = name; T.o = o || {}; T.hid = new Uint8Array(T.n); T.trains = []; T.vis = [0, closed ? T.n : T.n - 1]; return T; }
function tIdx(T, s) { let u = s / T.ds; if (T.closed) { u %= T.n; if (u < 0) u += T.n; } else u = clamp(u, 0, T.n - 1.0001); return u; }
function tAt(T, s, o) {
  const u = tIdx(T, s), i = Math.floor(u), f = u - i, j = T.closed ? (i + 1) % T.n : Math.min(i + 1, T.n - 1);
  o.x = T.x[i] + (T.x[j] - T.x[i]) * f; o.z = T.z[i] + (T.z[j] - T.z[i]) * f; o.h = T.h[i] + wrapA(T.h[j] - T.h[i]) * f; o.y = 0; return o;
}
function tNear(T, x, z, i0, i1) { let b = 1e18, bi = 0; for (let i = i0 || 0; i < (i1 == null ? T.n : i1); i++) { const d = (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2; if (d < b) { b = d; bi = i; } } return { s: bi * T.ds, d: Math.sqrt(b), i: bi }; }
const fwd = (T, a, b) => (T.closed ? (((b - a) % T.L) + T.L) % T.L : b - a);

/* ════════════════════ THE NETWORK ════════════════════ */
const LP = { W: -99, E: 106, N: -140, S: 126, R: 30 }, PORTAL = -340;
const CIRCLE_ST = [
  { id: 'town', name: 'Town Station', emoji: '🚉', col: '#3f5f86', x: 106, z: -78, shift: 2.0 },
  { id: 'gardens', name: 'Castle Gardens', emoji: '🌷', col: '#8a4a6a', x: -25, z: 126, shift: 0 },
  { id: 'beach', name: 'Beach Halt', emoji: '🏖', col: '#2a7a9a', x: -99, z: 40, shift: -2.0 },
  { id: 'harbour', name: 'Harbour Station', emoji: '⚓', col: '#245a7a', x: -99, z: -78, shift: -2.0 },
];
const XING = { x: 0, z: LP.N, hw: 5.6 };   // the avenue's level crossing
const XINGS = [XING];   // and any more that districts ask for (TownSouth's Castle Road), added at build time
const addXings = () => { if (XINGS.length > 1) return; const xs = (window.TownSouth && TownSouth.active && TownSouth.active() && TownSouth.XINGS) || []; xs.forEach((q) => XINGS.push({ x: q.x, z: q.z, hw: q.hw || 5.6 })); };
const NET = (() => {
  const net = { extra: [], stations: [] };
  const L = LP, side = L.S - L.N - 2 * L.R, top = L.E - L.W - 2 * L.R;
  // the Circle Line's centreline, clockwise seen from above: down the east side first
  const cl = new Turtle(L.E, L.N + L.R, 0).line(side).arc(L.R, -PI / 2).line(top).arc(L.R, -PI / 2).line(side).arc(L.R, -PI / 2).line(top).arc(L.R, -PI / 2);
  const CL = resample(cl.p, true, STEP); net.CL = CL;
  const ST = CIRCLE_ST.map((o) => Object.assign({}, o)), PH = 40;
  ST.forEach((st) => { const nn = tNear(CL, st.x, st.z); st.ci = nn.i; st.cs = nn.s; st.h = CL.h[nn.i]; st.cx = CL.x[nn.i] + Math.cos(st.h) * st.shift; st.cz = CL.z[nn.i] - Math.sin(st.h) * st.shift; });
  // the two tracks spread apart round each island platform
  const off = (i, base, sg) => { const s = i * CL.ds; let best = 0, tgt = base; for (const st of ST) { let d = Math.abs(s - st.cs); d = Math.min(d, CL.L - d); const r = 1 - smooth(PH + 6, PH + 38, d); if (r > best) { best = r; tgt = st.shift + sg * 4.6; } } return lerp(base, tgt, best); };
  const outer = [], inner = [];
  for (let i = 0; i < CL.n; i++) { const nx = Math.cos(CL.h[i]), nz = -Math.sin(CL.h[i]), a = off(i, 2, 1), b = off(i, -2, -1); outer.push([CL.x[i] + nx * a, CL.z[i] + nz * a]); inner.push([CL.x[i] + nx * b, CL.z[i] + nz * b]); }
  inner.reverse();
  net.outer = mkTrack('outer', outer, true, { line: 'circle', masts: true, zone: () => 12.5 });
  net.inner = mkTrack('inner', inner, true, { line: 'circle', masts: true, zone: () => 12.5 });
  ST.forEach((st) => net.stations.push({ id: st.id, name: st.name, emoji: st.emoji, col: st.col, cx: st.cx, cz: st.cz, h: st.h, pw: 6.0, pl: 2 * PH, type: 'island', line: 'circle', tracks: [net.outer, net.inner] }));
  // the Mountain Line: one long one-way loop, most of it out of town and through the tunnel
  const ml = new Turtle(122, PORTAL, 0).line(70 - PORTAL).arc(46, PI).line(270).arc(40, PI / 2).line(6).arc(40, -PI / 2).line(-280 - PORTAL).mark('in').line(160).arc(30, PI).to(122, PORTAL, 0, 1.1);
  const MT = net.mountain = mkTrack('mountain', ml.p, true, { line: 'mountain', masts: true, zone: (x, z, hid) => (hid ? 28 : z > -215 ? 15 : 24) });
  MT.sIn = ml.marks.in * MT.L / ml.len; for (let i = 0; i < MT.n; i++) MT.hid[i] = i * MT.ds > MT.sIn + 0.01 ? 1 : 0; MT.vis = [0, Math.floor(MT.sIn / MT.ds)];
  net.stations.push({ id: 'mtown', name: 'Town Station', emoji: '🚉', col: '#3f5f86', cx: 117.5, cz: -88, h: 0, pw: 5.8, pl: 78, type: 'side', line: 'mountain', tracks: [MT], hut: true });
  net.stations.push({ id: 'fair', name: 'Fairground', emoji: '🎡', col: '#c0563c', cx: 126.1, cz: 27, h: 0, pw: 5.0, pl: 78, type: 'side', line: 'mountain', tracks: [MT], hut: true });
  // crossovers, a link from the Mountain Line onto the Circle, and the depot's sidings
  const ex = (t, o) => net.extra.push(mkTrack('x' + net.extra.length, t.end(), false, o || {}));
  ex(new Turtle(-62, L.N - 2, PI / 2).to(-36, L.N + 2, PI / 2));
  ex(new Turtle(70, L.S + 2, -PI / 2).to(46, L.S - 2, -PI / 2));
  ex(new Turtle(122, -45, 0).to(112.6, -15, 0, 1.0));
  [200, 193, 186].forEach((x, k) => ex(new Turtle(214, 40 - k * 16, PI).to(x, -30 - k * 16, PI, 1.0).line(146 - k * 16), { wood: true, buffer: true, siding: k }));
  net.vis = [net.outer, net.inner, MT].concat(net.extra);
  return net;
})();
TR.NET = NET;

/* ── where the tracks are: a coarse distance map for cutting the hills, a fine one for walking on the ballast ── */
let RA = null;
function raster() {
  if (RA) return RA;
  const A = { x0: -150, z0: PORTAL - 12, cs: 3 }; A.nx = Math.ceil((272 - A.x0) / A.cs) + 1; A.nz = Math.ceil((176 - A.z0) / A.cs) + 1; A.D = new Float32Array(A.nx * A.nz).fill(99);
  const F = { x0: -128, z0: PORTAL - 6, cs: 1 }; F.nx = Math.ceil((240 - F.x0) / F.cs) + 1; F.nz = Math.ceil((156 - F.z0) / F.cs) + 1; F.D = new Float32Array(F.nx * F.nz).fill(9);
  const rc = Math.ceil(50 / A.cs);
  NET.vis.forEach((T) => {
    for (let i = T.vis[0]; i <= T.vis[1] && i < T.n; i++) {
      const x = T.x[i], z = T.z[i];
      if (i % 4 === 0) {
        const ci = Math.round((x - A.x0) / A.cs), cj = Math.round((z - A.z0) / A.cs);
        for (let j = Math.max(0, cj - rc); j <= Math.min(A.nz - 1, cj + rc); j++) { const cz = A.z0 + j * A.cs; for (let k = Math.max(0, ci - rc); k <= Math.min(A.nx - 1, ci + rc); k++) { const cx = A.x0 + k * A.cs; if (cz < PORTAL - 4 && cx > 40 && cx < 220) continue; const d = Math.hypot(cx - x, cz - z), q = j * A.nx + k; if (d < A.D[q]) A.D[q] = d; } }
      }
      const ci = Math.round((x - F.x0) / F.cs), cj = Math.round((z - F.z0) / F.cs);
      for (let j = Math.max(0, cj - 3); j <= Math.min(F.nz - 1, cj + 3); j++) for (let k = Math.max(0, ci - 3); k <= Math.min(F.nx - 1, ci + 3); k++) { const d = Math.hypot(F.x0 + k * F.cs - x, F.z0 + j * F.cs - z), q = j * F.nx + k; if (d < F.D[q]) F.D[q] = d; }
    }
  });
  RA = { A, F }; return RA;
}
function distA(x, z) {
  if (x > 40 && x < 220 && z < PORTAL) return 99;
  const A = raster().A, fx = (x - A.x0) / A.cs, fz = (z - A.z0) / A.cs; if (fx < 0 || fz < 0 || fx >= A.nx - 1 || fz >= A.nz - 1) return 99;
  const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, D = A.D, q = j * A.nx + i;
  return (D[q] * (1 - u) + D[q + 1] * u) * (1 - v) + (D[q + A.nx] * (1 - u) + D[q + A.nx + 1] * u) * v;
}
function distF(x, z) { const F = raster().F, i = Math.round((x - F.x0) / F.cs), j = Math.round((z - F.z0) / F.cs); if (i < 0 || j < 0 || i >= F.nx || j >= F.nz) return 9; return F.D[j * F.nx + i]; }
/* called by town-world.js: the hills are cut away where the line runs, with rock walls sloping up from the ballast */
TR.flat = (x, z, h) => { if (!TR.active()) return h; const tgt = -0.45; if (h <= tgt) return h; const d = distA(x, z); if (d > 55) return h; const w = 1 - smooth(9.5, 9.5 + Math.max(4, (h - tgt) * 1.4 + 3), d); return lerp(h, tgt, w); };
TR.near = (x, z, m) => TR.active() && distA(x, z) < m;
TR.extraZ = [PORTAL - 0.6, PORTAL + 0.6, PORTAL + 2.4, PORTAL + 5, PORTAL - 3, PORTAL + 9, PORTAL + 14];
/* keep the town's own trees off the line */
if (window.TownPlus) { const prev = TownPlus.noTree; TownPlus.noTree = (x, z) => !!(prev && prev(x, z)) || TR.near(x, z, 7); }

/* ════════════════════ a tiny geometry kit: everything merged into a few meshes ════════════════════ */
let BOX, IDM, _v, _c, _nm, _p, _q, _e, _s;
const GCACHE = {};
function M(x, y, z, rx, ry, rz, sx, sy, sz) { return new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx || 0, ry || 0, rz || 0)), _s.set(sx == null ? 1 : sx, sy == null ? 1 : sy, sz == null ? 1 : sz)); }
class GB {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.s = []; this.i = []; this.vc = 0; }
  add(geo, mat, color, slide, uvc) {
    const P = geo.attributes.position, N = geo.attributes.normal, CA = geo.attributes.color, UV = geo.attributes.uv, nm = _nm.getNormalMatrix(mat), c = _c.set(color == null ? 0xffffff : color);
    for (let k = 0; k < P.count; k++) {
      _v.fromBufferAttribute(P, k).applyMatrix4(mat); this.p.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(N, k).applyMatrix3(nm).normalize(); this.n.push(_v.x, _v.y, _v.z);
      if (CA) this.c.push(CA.getX(k) * c.r, CA.getY(k) * c.g, CA.getZ(k) * c.b); else this.c.push(c.r, c.g, c.b);
      if (uvc && UV) this.u.push(UV.getX(k) * uvc[0] + (uvc[2] || 0), UV.getY(k) * uvc[1] + (uvc[3] || 0)); else this.u.push(0.004, 0.004);
      this.s.push(slide ? slide[0] : 0, slide ? slide[1] : 0);
    }
    if (geo.index) { const ix = geo.index.array; for (let k = 0; k < ix.length; k++) this.i.push(ix[k] + this.vc); } else for (let k = 0; k < P.count; k++) this.i.push(k + this.vc);
    this.vc += P.count; return this;
  }
  box(x, y, z, sx, sy, sz, col, rx, ry, rz, sl) { return this.add(BOX, M(x, y, z, rx, ry, rz, sx, sy, sz), col, sl); }
  cyl(x, y, z, r, h, col, rx, ry, rz, seg, r2) { const k = 'c' + (seg || 12) + '_' + (r2 == null ? 1 : (r2 / r).toFixed(3)); const g = GCACHE[k] || (GCACHE[k] = new THREE.CylinderGeometry(r2 == null ? 1 : r2 / r, 1, 1, seg || 12)); return this.add(g, M(x, y, z, rx, ry, rz, r, h, r), col); }
  sph(x, y, z, sx, sy, sz, col, seg) { const k = 's' + (seg || 10); const g = GCACHE[k] || (GCACHE[k] = new THREE.SphereGeometry(1, seg || 10, Math.max(6, (seg || 10) * 0.6 | 0))); return this.add(g, M(x, y, z, 0, 0, 0, sx, sy, sz), col); }
  rod(a, b, t, col) { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), L = d.length(); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.clone().normalize()); return this.add(BOX, new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new THREE.Vector3(t, t, L)), col); }
  plane(x, y, z, w, h, col, rx, ry, rz) { const g = GCACHE.pl || (GCACHE.pl = new THREE.PlaneGeometry(1, 1)); return this.add(g, M(x, y, z, rx, ry, rz, w, h, 1), col, null, [1, 1]); }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aSlide', new THREE.Float32BufferAttribute(this.s, 2));
    g.setIndex(this.vc > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1)); g.computeBoundingSphere(); return g;
  }
}
/* a surface swept along a profile: profile points (x, y) listed clockwise, swept from za to zb */
function sweepGeo(prof, za, zb, closed) {
  const n = prof.length, pos = [], idx = [];
  [za, zb].forEach((z) => prof.forEach(([x, y]) => pos.push(x, y, z)));
  const m = closed ? n : n - 1; for (let k = 0; k < m; k++) { const a = k, b = (k + 1) % n, c = k + n, d = (k + 1) % n + n; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/* a profile swept along a stretch of track: rows every `step` samples, (w, y) = sideways offset and height */
function trackSweep(T, i0, i1, step, prof, closed, colFn) {
  const n = prof.length, pos = [], col = [], idx = []; let rows = 0;
  for (let i = i0; ; i += step) {
    const ii = Math.min(i, i1), q = T.closed ? ii % T.n : ii, x = T.x[q], z = T.z[q], h = T.h[q], nx = Math.cos(h), nz = -Math.sin(h);
    prof.forEach(([w, y], k) => { pos.push(x + nx * w, y, z + nz * w); const c = colFn ? colFn(k, x, z) : [1, 1, 1]; col.push(c[0], c[1], c[2]); }); rows++;
    if (ii >= i1) break;
  }
  const m = closed ? n : n - 1;
  for (let r = 0; r < rows - 1; r++) for (let k = 0; k < m; k++) { const a = r * n + k, b = r * n + (k + 1) % n, c = a + n, d = b + n; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function wedgeGeo(w, len, h) {   // a ramp: full height at z = 0 sloping to nothing at z = len
  const x = w / 2, P = [[-x, 0, 0], [x, 0, 0], [x, h, 0], [-x, h, 0], [-x, 0, len], [x, 0, len]], F = [[0, 2, 1], [0, 3, 2], [3, 4, 5], [3, 5, 2], [0, 4, 3], [1, 2, 5], [0, 1, 5], [0, 5, 4]];
  const pos = []; F.forEach((f) => f.forEach((k) => pos.push(...P[k]))); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
function glowTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv);
}
function puffTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
  for (let i = 0; i < 9; i++) { const x = 32 + (Math.random() - 0.5) * 18, y = 32 + (Math.random() - 0.5) * 18, r = 12 + Math.random() * 12, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }
  return new THREE.CanvasTexture(cv);
}
function gravelTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d'); g.fillStyle = '#8d877d'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) { const v = 90 + Math.random() * 110 | 0, w = 2 + Math.random() * 4; g.fillStyle = `rgb(${v},${v - 6 + Math.random() * 8 | 0},${v - 14 + Math.random() * 10 | 0})`; g.beginPath(); g.ellipse(Math.random() * 256, Math.random() * 256, w, w * (0.5 + Math.random() * 0.5), Math.random() * 3, 0, 6.3); g.fill(); }
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 4, 4);   // a white corner: parts merged into the same mesh sample it and keep their own colour
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t;
}
function ribTex() {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 8; const g = cv.getContext('2d');
  for (let x = 0; x < 64; x++) { const v = 200 + 55 * Math.sin(x / 64 * PI * 2 * 4); g.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`; g.fillRect(x, 0, 1, 8); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

/* ════════════════════ MATERIALS ════════════════════ */
const MAT = {};
function envOf() { const W = window.TownWorld, P = W && W.parts && W.parts.Paint; return P ? P.env : null; }
function regEnv(m) { const W = window.TownWorld, P = W && W.parts && W.parts.Paint; if (P && P.mats) P.mats.set({}, m); return m; }
function nightK() { const W = window.TownWorld; return W && W.U ? W.U.uNight.value : 0; }
function doorMat(base) {
  const m = base.clone(); const u = { uOpenL: { value: 0 }, uOpenR: { value: 0 } }; m.userData.door = u;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uOpenL = u.uOpenL; sh.uniforms.uOpenR = u.uOpenR;
    sh.vertexShader = 'attribute vec2 aSlide;\nuniform float uOpenL;\nuniform float uOpenR;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nif (aSlide.x != 0.0) { float o = aSlide.y > 0.0 ? uOpenL : uOpenR; transformed.x += aSlide.y * 0.05 * min(o * 5.0, 1.0); transformed.z += aSlide.x * 0.64 * smoothstep(0.12, 1.0, o); }');
  };
  m.customProgramCacheKey = () => 'tr-door'; regEnv(m); return m;
}
function makeMats() {
  const env = envOf();
  MAT.paint = regEnv(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.2, envMap: env, envMapIntensity: 0.9 }));
  MAT.glass = regEnv(new THREE.MeshStandardMaterial({ color: 0x223442, roughness: 0.05, metalness: 0.9, envMap: env, transparent: true, opacity: 0.5, depthWrite: false }));
  MAT.steel = regEnv(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.75, envMap: env }));
  MAT.wheel = regEnv(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.7, envMap: env }));
  MAT.lights = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  MAT.ground = new THREE.MeshLambertMaterial({ vertexColors: true, map: gravelTex() });
  MAT.lam = new THREE.MeshLambertMaterial({ vertexColors: true });
  MAT.sign = (tex) => new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
  MAT.tunnel = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  MAT.box = regEnv(new THREE.MeshStandardMaterial({ vertexColors: true, map: ribTex(), roughness: 0.55, metalness: 0.35, envMap: env }));
  MAT.wire = new THREE.LineBasicMaterial({ color: 0x2b2d31 });
}
function interiorMat() { const m = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x000000 }); m.userData.base = 1; return m; }

/* ════════════════════ ROLLING STOCK ════════════════════ */
const K = { HW: 1.45, BB: 1.05, FL: H.floor, WS: 2.3, WT: 3.4, EV: 3.62, RT: 4.12 };
const STY = {
  rose: { body: 0xf3eee4, low: 0xb92d46, stripe: 0xe7a23a, band: 0x1b1e25, roof: 0x9aa0a8, mask: 0x15171c, seat: 0xb3384f, floor: 0x5d6270, wall: 0xe9e4da, line: 'Rose Line', em: '🌹', tone: [659, 523] },
  ocean: { body: 0xf6f7f9, low: 0x1f5fae, stripe: 0x3fc6e2, band: 0x191d25, roof: 0xa6acb4, mask: 0x111318, seat: 0x2c5fa8, floor: 0x585e6a, wall: 0xe6e9ee, line: 'Ocean Line', em: '🌊', tone: [587, 740] },
  garden: { body: 0xf1ecd9, low: 0x2f7a4a, stripe: 0xd9b23c, band: 0x1c231f, roof: 0x9ca39b, mask: 0x161a17, seat: 0x3d7a4f, floor: 0x5f6458, wall: 0xebe6d6, line: 'Garden Line', em: '🌷', tone: [698, 880] },
  express: { body: 0xf6f7f9, low: 0xe9ebee, stripe: 0xcf2a37, band: 0x15171c, roof: 0xc6cbd1, mask: 0x0e1014, seat: 0x5c3474, floor: 0x4e525c, wall: 0xece9f0, line: 'Mountain Express', em: '⛰', ribbon: true, tone: [440, 554, 659] },
  heritage: { body: 0xefe2c2, low: 0x6e1c27, stripe: 0xc9a24a, band: 0xefe2c2, roof: 0x3f3f40, mask: 0x000000, seat: 0x7a3a2a, floor: 0x5a4030, wall: 0xc9a77a, line: 'Heritage Steam', em: '🚂', heritage: true },
};
const SKIN = [0xf1c7a5, 0xd9a07a, 0xa86b45, 0x6b4128, 0xf5d5b8, 0xc68a5e], CLOTH = [0x2f4f7f, 0x7f2f3f, 0x3f6f4f, 0xd9b44a, 0x444444, 0xe8e2d6, 0x8a5aa0, 0xd9773a, 0x5aa0c8, 0x9a3a2a, 0x222833], HAIR = [0x2b1d14, 0x5a3a22, 0x111111, 0xc9a25a, 0x8a5a3a, 0xb0b0b0];
function person(gb, x, y, z, f, seated) {   // a little low-poly traveller; f = which way they face along z
  const sk = RP(SKIN), top = RP(CLOTH), bot = RP(CLOTH), hr = RP(HAIR);
  if (seated) {
    gb.box(x, y + 0.3, z - f * 0.1, 0.36, 0.52, 0.22, top, -f * 0.08);
    [-1, 1].forEach((s) => { gb.box(x + s * 0.09, y + 0.07, z + f * 0.14, 0.14, 0.13, 0.42, bot); gb.box(x + s * 0.09, y - 0.22, z + f * 0.34, 0.12, 0.44, 0.13, bot); gb.box(x + s * 0.09, y - 0.44, z + f * 0.39, 0.12, 0.07, 0.24, 0x2a2420); gb.box(x + s * 0.23, y + 0.3, z - f * 0.02, 0.09, 0.42, 0.1, top, f * 0.35); });
    gb.sph(x, y + 0.72, z - f * 0.11, 0.11, 0.13, 0.115, sk, 8); gb.sph(x, y + 0.77, z - f * 0.13, 0.115, 0.1, 0.12, hr, 8);
  } else {
    [-1, 1].forEach((s) => { gb.box(x + s * 0.09, y + 0.42, z, 0.13, 0.84, 0.14, bot); gb.box(x + s * 0.24, y + 1.12, z, 0.09, 0.56, 0.1, top); });
    gb.box(x, y + 1.15, z, 0.38, 0.62, 0.22, top); gb.sph(x, y + 1.6, z, 0.11, 0.13, 0.115, sk, 8); gb.sph(x, y + 1.66, z - f * 0.02, 0.118, 0.1, 0.122, hr, 8);
  }
}
function roof(gb, za, zb, col, hw, ev, rt, nseg, capA, capB) {
  const pts = []; for (let k = 0; k <= nseg; k++) { const a = PI * k / nseg; pts.push([-Math.cos(a) * hw, ev + Math.sin(a) * (rt - ev)]); }
  gb.add(sweepGeo(pts, za, zb, false), IDM, col);
  const sh = new THREE.Shape(); sh.moveTo(pts[0][0], pts[0][1]); pts.forEach(([x, y]) => sh.lineTo(x, y)); const cap = new THREE.ShapeGeometry(sh);
  if (capB !== false) gb.add(cap, M(0, 0, zb), col); if (capA !== false) gb.add(cap, M(0, 0, za, 0, PI, 0), col);
}
function bogie(car, gb, bz, r, axles) {
  const ax = axles || 2, sp = ax === 3 ? 1.65 : 2.5, yc = H.rail + r;
  gb.box(0, yc + 0.06, bz, 1.9, 0.22, sp + 0.4, 0x23252a); [-1, 1].forEach((s) => { gb.box(s * 1.0, yc - 0.06, bz, 0.12, 0.42, sp + 0.6, 0x23252a); gb.cyl(s * 1.0, yc + 0.17, bz - 0.5, 0.11, 0.25, 0x3a3d44, 0, 0, 0, 8); gb.cyl(s * 1.0, yc + 0.17, bz + 0.5, 0.11, 0.25, 0x3a3d44, 0, 0, 0, 8); });
  for (let k = 0; k < ax; k++) { const az = bz + (k - (ax - 1) / 2) * sp / Math.max(1, ax - 1) * (ax === 3 ? 2 : 1); [-1, 1].forEach((s) => { gb.box(s * 1.06, yc, az, 0.18, 0.22, 0.32, 0x30333a); car.wheels.push([s * 0.72, yc, az, r]); }); }
}
function newCar(kind, len, b) { return { kind, len, b, wheels: [], seats: [], doors: [], pass: false, cab: false, rods: null, smoke: null, flip: false, dist: 0, g: null }; }
function finishCar(car, parts, mats) {
  const g = new THREE.Group(); car.g = g; car.mesh = {};
  const sh = ULTRA();
  if (parts.gb && parts.gb.vc) { const m = new THREE.Mesh(parts.gb.build(), mats.body); m.castShadow = sh; m.receiveShadow = sh; g.add(m); car.mesh.body = m; }
  if (parts.gl && parts.gl.vc) { const m = new THREE.Mesh(parts.gl.build(), MAT.glass); m.renderOrder = 2; g.add(m); car.mesh.glass = m; }
  if (parts.gi && parts.gi.vc) { const m = new THREE.Mesh(parts.gi.build(), mats.int); m.receiveShadow = sh; g.add(m); car.mesh.int = m; }
  if (parts.li && parts.li.vc) { const m = new THREE.Mesh(parts.li.build(), MAT.lights); g.add(m); car.mesh.lights = m; }
  if (parts.gc && parts.gc.vc) { const m = new THREE.Mesh(parts.gc.build(), MAT.box); m.castShadow = sh; g.add(m); car.mesh.boxes = m; }
  return car;
}
/* a passenger carriage: electric unit, express or heritage coach; the cab, if any, is at the +z end */
function carriage(sty, L, o, mats) {
  const { HW, BB, FL, WS, WT, EV, RT } = K, her = !!sty.heritage, nose = o.cab === 'bullet' ? 6.5 : 0, cabL = o.cab === 'emu' ? 2.3 : o.cab === 'bullet' ? 1.4 : 0;
  const car = newCar(o.cab ? 'cab' : 'coach', L, L / 2 - 2.7), gb = new GB(), gl = new GB(), gi = new GB(), li = new GB(); car.pass = true; car.cab = !!o.cab; car.sty = sty;
  const zA = -L / 2, zB = L / 2 - nose, pA = zA + 0.35, pB = zB - (cabL || 0.35), DW = her ? 0.95 : 1.35, rev = (z) => Math.min(z, pB);
  const dz = her ? [pA + 0.85, pB - 0.85] : [lerp(pA, pB, 0.21), lerp(pA, pB, 0.79)]; car.doors = dz.slice();
  const segs = []; let z0 = zA; dz.forEach((d) => { segs.push([z0, d - DW / 2]); z0 = d + DW / 2; }); segs.push([z0, zB]);
  [1, -1].forEach((sx) => {
    const xo = sx * (HW - 0.03), xs = sx * (HW + 0.004), xi = sx * (HW - 0.085);
    segs.forEach(([a, b]) => {
      if (b - a < 0.02) return; const c = (a + b) / 2, l = b - a;
      gb.box(xo, (BB + 1.42) / 2, c, 0.06, 1.42 - BB, l, sty.low); gb.box(xo, (1.42 + WS) / 2, c, 0.06, WS - 1.42, l, her ? sty.low : sty.body);
      gb.box(xs, her ? WS - 0.06 : 2.02, c, 0.012, her ? 0.035 : 0.15, l, sty.stripe); if (her) gb.box(xs, WT + 0.06, c, 0.012, 0.035, l, sty.stripe);
      gi.box(xi, (FL + WS) / 2, rev(c), 0.03, WS - FL, Math.max(0.01, Math.min(l, pB - a)), sty.wall);
      // windows along the passenger saloon; the cab part gets a solid panel with a small cab window
      const wa = a, wb = Math.min(b, pB);
      if (wb - wa > 0.6) {
        const pw = her ? 0.2 : sty.ribbon ? 0.1 : 0.2, ww0 = her ? 1.05 : sty.ribbon ? 2.2 : 1.5, len = wb - wa, n = Math.max(1, Math.round((len - pw) / (ww0 + pw))), ww = (len - pw * (n + 1)) / n;
        for (let k = 0; k <= n; k++) { const zc = wa + pw / 2 + k * (ww + pw); gb.box(xo, (WS + WT) / 2, zc, 0.06, WT - WS, pw, sty.band); }
        for (let k = 0; k < n; k++) { const zc = wa + pw + ww / 2 + k * (ww + pw); gl.plane(sx * (HW + 0.002), (WS + WT) / 2, zc, ww, WT - WS, 0xffffff, 0, sx * PI / 2, 0); gi.box(xi, WS - 0.02, zc, 0.12, 0.04, ww, 0x9a9fa7); }
      }
      if (b > pB + 0.05) { const cb = (Math.max(a, pB) + b) / 2, cl = b - Math.max(a, pB); gb.box(xo, (WS + WT) / 2, cb, 0.06, WT - WS, cl, sty.body); gb.box(xs, (WS + WT) / 2 + 0.1, Math.max(a, pB) + Math.min(cl, 1.1) / 2 + 0.15, 0.01, 0.7, Math.min(cl, 1.1) * 0.7, sty.mask); }
    });
    gb.box(xo, (WT + EV) / 2, (zA + zB) / 2, 0.06, EV - WT, zB - zA, sty.body); gi.box(xi, (WT + 3.62) / 2, (pA + pB) / 2, 0.03, 3.62 - WT, pB - pA, sty.wall);
    if (sty.ribbon) gb.box(xs, WT + 0.05, (zA + zB) / 2, 0.01, 0.05, zB - zA, sty.stripe);
    dz.forEach((d) => {
      [-1, 1].forEach((dir) => {
        const lz = d + dir * DW / 4, sl = her ? null : [dir, sx], lw = DW / 2 - 0.015;
        gb.box(sx * HW, (BB + WT) / 2 + 0.02, lz, 0.05, WT - BB + 0.04, lw, her ? sty.low : sty.body, 0, 0, 0, sl);
        gb.box(sx * (HW + 0.027), (WS + 0.05 + WT - 0.12) / 2, lz, 0.01, WT - 0.12 - WS - 0.05, lw - 0.14, 0x1d222b, 0, 0, 0, sl);
        gb.box(sx * (HW + 0.027), her ? WS - 0.06 : 2.02, lz, 0.01, her ? 0.035 : 0.15, lw, sty.stripe, 0, 0, 0, sl);
        gb.box(sx * (HW + 0.027), (BB + WT) / 2, d + dir * 0.012, 0.012, WT - BB, 0.025, 0x15161a, 0, 0, 0, sl);
      });
      gb.box(sx * (HW + 0.07), BB + 0.06, d, 0.2, 0.06, DW + 0.1, 0x2a2c30); [-1, 1].forEach((e) => gb.box(xo, (BB + WT) / 2, d + e * (DW / 2 + 0.03), 0.08, WT - BB, 0.06, sty.band));
      if (!her) { gi.cyl(sx * 0.42, (FL + 3.62) / 2, d, 0.022, 3.62 - FL, 0xe3c341, 0, 0, 0, 6); li.box(sx * (HW - 0.12), WT + 0.12, d, 0.02, 0.06, 0.5, 0xff6a3a); }
    });
  });
  // floor, ceiling, light strips, racks and rails
  gb.box(0, BB + 0.02, (zA + zB) / 2, 2 * HW - 0.02, 0.04, zB - zA, 0x2a2c30);
  gi.box(0, FL - 0.04, (pA + pB) / 2, 2 * HW - 0.1, 0.08, pB - pA + 0.6, sty.floor); gi.box(0, 3.66, (pA + pB) / 2, 2 * HW - 0.16, 0.05, pB - pA, her ? 0xd9c49a : 0xf2f0ea);
  [-0.62, 0.62].forEach((x) => li.box(x, 3.625, (pA + pB) / 2, her ? 0.1 : 0.14, 0.03, pB - pA - 0.6, 0xfff4da));
  [-1, 1].forEach((sx) => { gi.box(sx * (HW - 0.34), 3.3, (pA + pB) / 2, 0.42, 0.03, pB - pA - 0.4, her ? 0x8a6a4a : 0xb9bec6); if (!her) gi.cyl(sx * 0.36, 3.3, (pA + pB) / 2, 0.018, pB - pA, 0xc9cdd3, PI / 2, 0, 0, 6); });
  // seats in facing bays between the doors
  const bays = []; let b0 = pA + 0.1; dz.forEach((d) => { bays.push([b0, d - DW / 2 - 0.45]); b0 = d + DW / 2 + 0.45; }); bays.push([b0, pB - 0.15]);
  const pitch = her ? 1.0 : 0.95;
  bays.forEach(([a, b]) => {
    const n = Math.floor((b - a) / pitch); if (n < 1) return; const o0 = a + (b - a - n * pitch) / 2 + pitch / 2;
    for (let r = 0; r < n; r++) {
      const z = o0 + r * pitch, f = r % 2 === 0 ? 1 : -1;
      [-1.06, -0.56, 0.56, 1.06].forEach((x) => {
        gi.box(x, FL + 0.44, z, 0.46, 0.11, 0.46, sty.seat); gi.box(x, FL + 0.86, z - f * 0.24, 0.46, 0.72, 0.09, sty.seat, -f * 0.1);
        if (!her) gi.box(x, FL + 1.18, z - f * 0.275, 0.4, 0.13, 0.1, 0xf2efe8, -f * 0.1); gi.box(x, FL + 0.2, z, 0.08, 0.38, 0.3, 0x55595f);
        const seat = { x, z, f, win: Math.abs(x) > 0.8, taken: false }; car.seats.push(seat);
        if (o.people && R() < o.people) { seat.taken = true; person(gi, x, FL + 0.5, z, f, true); }
      });
    }
  });
  // ends: gangways between cars, inner end walls with a door and an info screen
  const endWall = (z, s) => {
    gb.box(0, (BB + EV) / 2, z, 2 * HW, EV - BB, 0.06, sty.body); gb.box(0, (FL + 3.55) / 2, z + s * 0.22, 1.25, 3.55 - FL + 0.1, 0.42, 0x2b2b2e);
    gi.box(0, (FL + 3.64) / 2, z - s * 0.05, 2 * HW - 0.12, 3.64 - FL, 0.03, sty.wall); gi.box(0, FL + 1.0, z - s * 0.07, 0.82, 2.0, 0.02, her ? 0x6a4a30 : 0x8a8f96); gi.box(0, FL + 1.45, z - s * 0.08, 0.5, 0.7, 0.01, 0x1e2430);
    if (!her) li.box(0, 3.18, z - s * 0.08, 0.72, 0.15, 0.01, 0xffa940); gb.box(0, 1.05, z + s * 0.16, 0.3, 0.25, 0.32, 0x2a2a2a);
  };
  endWall(zA, -1); if (!o.cab) endWall(zB, 1);
  else gi.box(0, (FL + 3.64) / 2, pB, 2 * HW - 0.12, 3.64 - FL, 0.04, sty.wall);
  // roof
  if (her) { roof(gb, zA, zB, sty.roof, HW, EV, EV + 0.32, 8); gb.box(0, EV + 0.48, (zA + zB) / 2, 1.3, 0.34, zB - zA - 1.2, sty.low); for (let z = zA + 1.2; z < zB - 1; z += 1.1) [-1, 1].forEach((s) => gb.box(s * 0.655, EV + 0.48, z, 0.01, 0.16, 0.6, 0xe8d79a)); roof(gb, zA + 0.6, zB - 0.6, sty.roof, 0.72, EV + 0.64, EV + 0.82, 6); }
  else {
    roof(gb, zA, o.cab === 'emu' ? zB - 0.25 : zB, sty.roof, HW, EV, RT, 10, true, !nose);
    if (!o.cab || o.cab === 'bullet') [-L / 4, L / 4].forEach((z) => { if (z < zB - 1) gb.box(0, RT + 0.1, z, 1.3, 0.22, 2.0, 0x9ea4ab); });
  }
  // pantograph reaching up to the overhead wire
  if (o.panto) {
    const zp = o.cab ? zA + 3.2 : 0; gb.box(0, RT + 0.08, zp, 1.0, 0.1, 1.5, 0x55595f); [-0.4, 0.4].forEach((x) => [-0.6, 0.6].forEach((z) => gb.cyl(x, RT + 0.02, zp + z, 0.06, 0.2, 0x9a3a22, 0, 0, 0, 6)));
    const kn = [0, RT + 0.95, zp + 0.75], hd = [0, H.wire - 0.08, zp - 0.15]; gb.rod([0.25, RT + 0.18, zp - 0.55], kn, 0.06, 0x3a3d44); gb.rod([-0.25, RT + 0.18, zp - 0.55], kn, 0.06, 0x3a3d44); gb.rod(kn, hd, 0.045, 0x3a3d44);
    gb.box(0, H.wire - 0.06, zp - 0.15, 1.7, 0.05, 0.22, 0x2a2a2a); [-1, 1].forEach((s) => gb.box(s * 0.92, H.wire - 0.12, zp - 0.15, 0.24, 0.04, 0.2, 0x2a2a2a, 0, 0, -s * 0.5));
  }
  // underframe kit and bogies
  for (let z = -car.b + 2.4; z < car.b - 2.4; z += RR(1.6, 2.4)) gb.box(RR(-0.4, 0.4), 0.84, z, RR(0.8, 1.6), RR(0.3, 0.42), RR(0.9, 1.5), RP([0x2a2c30, 0x34373c, 0x1f2125]));
  bogie(car, gb, -car.b, 0.42); bogie(car, gb, car.b, 0.42);
  // the cab
  if (o.cab === 'emu') {
    const zf = zB;
    gb.box(0, (BB + WS) / 2, zf - 0.03, 2 * HW, WS - BB, 0.06, sty.low); gb.box(0, 2.02, zf + 0.005, 2 * HW - 0.1, 0.15, 0.012, sty.stripe);
    gb.box(0, (WS + 3.92) / 2 - 0.02, zf - 0.21, 2 * HW - 0.02, 3.92 - WS, 0.06, sty.mask, -0.24);
    gl.plane(0, 3.0, zf - 0.16, 2.24, 1.22, 0xffffff, -0.24, 0, 0);
    gb.box(0, 3.95, zf - 0.47, 2 * HW - 0.04, 0.1, 0.62, sty.body, 0.32);
    [-1, 1].forEach((s) => { li.box(s * 0.86, 1.86, zf + 0.01, 0.34, 0.15, 0.02, 0xfffbe6); li.box(s * 1.2, 1.86, zf + 0.01, 0.12, 0.15, 0.02, 0xff2a2a); gb.box(s * 0.5, 2.62, zf - 0.08, 0.035, 0.62, 0.03, 0x111111, -0.24, 0, s * 0.45); });
    li.box(0, 3.72, zf - 0.33, 1.4, 0.18, 0.02, 0xffb02e, -0.24); gb.box(0, 0.95, zf + 0.25, 0.32, 0.3, 0.5, 0x222222); gb.box(0, 0.78, zf - 0.05, 2.5, 0.3, 0.12, 0x2a2c30);
    gi.box(0, FL + 0.55, zf - 0.6, 2.2, 1.0, 0.55, 0x2b2e35); gi.box(0.45, FL + 0.5, zf - 1.35, 0.5, 0.5, 0.5, 0x333740);
    car.head = [[0.86, 1.86, zf + 0.15], [-0.86, 1.86, zf + 0.15]]; car.tail = [[1.2, 1.86, zf + 0.1], [-1.2, 1.86, zf + 0.1]];
  } else if (o.cab === 'bullet') {
    const prof = [[0, BB], [-HW + 0.15, BB], [-HW, BB + 0.35], [-HW, EV - 0.1], [-HW + 0.28, EV + 0.24], [-HW * 0.55, RT - 0.04], [0, RT], [HW * 0.55, RT - 0.04], [HW - 0.28, EV + 0.24], [HW, EV - 0.1], [HW, BB + 0.35], [HW - 0.15, BB]];
    const NR = 16, pos = [], col = [], idx = [], cc = new THREE.Color();
    for (let r = 0; r <= NR; r++) {
      const t = r / NR, tt = Math.pow(t, 0.9), wx = (1 - 0.62 * Math.pow(t, 2.0)) * (1 - 0.3 * Math.pow(t, 5)), yB = BB + 0.12 * t, yT = RT - (RT - 1.75) * Math.pow(t, 1.55), z = zB + tt * nose;
      prof.forEach(([x, y]) => {
        const yy = yB + (y - BB) / (RT - BB) * (yT - yB); pos.push(x * wx, yy, z);
        let c = sty.body; const rel = (yy - yB) / Math.max(0.01, yT - yB);
        if (yy < BB + 0.3) c = 0x2a2c30; else if (yy > 1.6 && yy < 1.8 && t < 0.8) c = sty.stripe; if (t > 0.1 && t < 0.5 && rel > 0.62 && Math.abs(x) < HW * 0.98) c = sty.mask;
        cc.set(c); col.push(cc.r, cc.g, cc.b);
      });
    }
    const n = prof.length; for (let r = 0; r < NR; r++) for (let k = 0; k < n; k++) { const a = r * n + k, b = r * n + (k + 1) % n, c = a + n, d = b + n; idx.push(a, c, b, b, c, d); }
    const tip = pos.length / 3; pos.push(0, BB + 0.3, zB + nose + 0.05); col.push(1, 1, 1); for (let k = 0; k < n; k++) idx.push(tip, NR * n + (k + 1) % n, NR * n + k);
    const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); ng.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); ng.setIndex(idx); ng.computeVertexNormals(); gb.add(ng, IDM, 0xffffff);
    const hz = zB + nose * 0.84, hy = 1.55; [-1, 1].forEach((s) => { li.box(s * 0.42, hy, hz, 0.26, 0.09, 0.05, 0xfffbe6, 0, s * 0.5, 0); li.box(s * 0.62, hy - 0.02, hz - 0.35, 0.12, 0.06, 0.05, 0xff2a2a, 0, s * 0.7, 0); });
    gi.box(0, FL + 0.5, zB + 0.6, 2.0, 0.9, 1.0, 0x2b2e35);
    car.head = [[0.42, hy, hz + 0.2], [-0.42, hy, hz + 0.2]]; car.tail = [[0.62, hy, hz - 0.2], [-0.62, hy, hz - 0.2]];
  }
  return finishCar(car, { gb, gl, gi, li }, mats);
}
/* a diesel freight loco, cab at the front */
function diesel(L, mats, sty) {
  const car = newCar('diesel', L, L / 2 - 3.2), gb = new GB(), li = new GB(), gl = new GB(), body = sty.body, stripe = sty.stripe;
  gb.box(0, 1.38, 0, 2.95, 0.3, L - 0.5, 0x26282c); [-1, 1].forEach((s) => { gb.box(s * 1.42, 1.98, 0, 0.04, 0.04, L - 1.6, 0xe8c547); for (let z = -L / 2 + 0.9; z < L / 2 - 0.6; z += 1.5) gb.box(s * 1.42, 1.75, z, 0.04, 0.5, 0.04, 0xe8c547); });
  const hz0 = -L / 2 + 0.8, hz1 = L / 2 - 4.7, hc = (hz0 + hz1) / 2, hl = hz1 - hz0;
  gb.box(0, 2.9, hc, 2.2, 2.7, hl, body); gb.box(0, 4.28, hc, 2.0, 0.08, hl, sty.roof); [-1, 1].forEach((s) => { gb.box(s * 1.105, 2.1, hc, 0.012, 0.22, hl, stripe); gb.box(s * 1.106, 3.15, hz0 + 2.2, 0.01, 1.4, 3.0, 0x1b1d21); for (let z = hz0 + 0.8; z < hz1; z += 1.25) gb.box(s * 1.106, 2.9, z, 0.01, 2.3, 0.025, 0x1e2024); });
  [hz0 + 1.6, hz0 + 3.3].forEach((z) => { gb.cyl(0, 4.34, z, 0.55, 0.1, 0x2a2c30, 0, 0, 0, 14); gb.cyl(0, 4.36, z, 0.45, 0.06, 0x111214, 0, 0, 0, 14); }); gb.box(0, 4.42, hz1 - 2.2, 0.45, 0.25, 0.7, 0x161616);
  const cz = L / 2 - 3.25; gb.box(0, 2.95, cz, 2.9, 2.8, 2.9, body); roof(gb, cz - 1.45, cz + 1.45, sty.roof, 1.45, 4.35, 4.6, 6);
  [-1, 1].forEach((s) => { gb.box(s * 1.455, 3.5, cz - 0.3, 0.01, 0.75, 1.2, 0x1a1f26); gb.box(s * 1.455, 2.1, cz, 0.012, 0.22, 2.9, stripe); gb.box(s * 0.6, 3.6, cz + 1.455, 1.0, 0.75, 0.01, 0x1a1f26); });
  gl.plane(0.6, 3.6, cz + 1.462, 0.95, 0.7, 0xffffff); gl.plane(-0.6, 3.6, cz + 1.462, 0.95, 0.7, 0xffffff);
  const nz = L / 2 - 1.05; gb.box(0, 2.3, nz, 2.1, 1.5, 1.3, body); gb.box(0, 2.1, nz + 0.655, 2.1, 0.22, 0.01, stripe); li.box(0, 2.75, nz + 0.66, 0.5, 0.22, 0.02, 0xfffbe6); [-1, 1].forEach((s) => li.box(s * 0.7, 1.75, nz + 0.66, 0.16, 0.16, 0.02, 0xff2a2a));
  li.box(0, 3.25, -L / 2 + 0.79, 0.5, 0.2, 0.02, 0xff2a2a); gb.box(0, 0.98, 0, 2.3, 0.72, 5.2, 0x2a2c30); gb.box(0, 0.85, L / 2 - 0.15, 2.6, 0.4, 0.15, 0x2a2c30, 0.3);
  [-1, 1].forEach((e) => gb.box(0, 1.15, e * (L / 2 + 0.1), 0.32, 0.28, 0.4, 0x1a1a1a));
  bogie(car, gb, -car.b, 0.5, 3); bogie(car, gb, car.b, 0.5, 3);
  car.head = [[0, 2.75, nz + 0.8]]; car.tail = [[0.7, 1.75, -L / 2]];
  return finishCar(car, { gb, gl, li }, mats);
}
/* freight wagons */
const BOXCOLS = [0x2f6db5, 0xc2402f, 0x2e8a5a, 0xe1a02a, 0x7a7f87, 0x8a3a6a, 0x1f8a9a, 0xd9662a, 0xe8e2d2];
function wagon(type, L, mats) {
  const car = newCar('wagon', L, L / 2 - 2.0), gb = new GB(), gc = new GB(), li = new GB();
  gb.box(0, 1.25, 0, 2.6, 0.3, L - 0.4, 0x3a3532); [-1, 1].forEach((s) => gb.box(s * 1.3, 1.15, 0, 0.12, 0.4, L - 0.5, 0x2e2a28)); [-1, 1].forEach((e) => gb.box(0, 1.15, e * (L / 2), 0.3, 0.25, 0.4, 0x1a1a1a));
  if (type === 'box') {
    const n = L > 13 ? (R() < 0.5 ? 2 : 1) : 1, cl = n === 2 ? 6.05 : 12.1; for (let k = 0; k < n; k++) { const z = n === 2 ? (k - 0.5) * 6.2 : 0, c = RP(BOXCOLS); gc.add(BOX, M(0, 1.4 + 1.3, z, 0, 0, 0, 2.44, 2.59, cl), c, null, [Math.round(cl * 1.6), 1]); gb.box(0, 2.7, z + cl / 2 + 0.005, 2.3, 2.4, 0.01, 0x2a2a2a); }
  } else if (type === 'tank') {
    const c = RP([0x1d1d1f, 0xc9ccd1, 0xe8e6e0, 0x3a4a5a]); gb.cyl(0, 2.6, 0, 1.3, L - 2.6, c, PI / 2, 0, 0, 20); [-1, 1].forEach((e) => gb.sph(0, 2.6, e * (L / 2 - 1.3), 1.3, 1.3, 0.45, c, 16)); gb.cyl(0, 3.95, 0, 0.42, 0.3, c, 0, 0, 0, 12); gb.box(0, 4.08, 0, 1.4, 0.05, 0.8, 0x777777);
    [-1, 1].forEach((s) => gb.box(s * 1.05, 1.62, 0, 0.3, 0.05, L - 1, 0x4a4a4a));
  } else if (type === 'hopper') {
    const c = RP([0x6a4a3a, 0x4a5a6a, 0x8a3a2a, 0x5a6a4a]); gb.box(0, 3.0, 0, 2.9, 1.9, L - 1.0, c); [-1, 1].forEach((e) => gb.box(0, 1.85, e * (L / 4), 2.4, 0.9, L / 2 - 1.6, c, e * 0.0));
    for (let z = -L / 2 + 1; z < L / 2 - 0.8; z += 1.1) [-1, 1].forEach((s) => gb.box(s * 1.46, 3.0, z, 0.05, 1.9, 0.12, 0x2a2a2a)); gb.box(0, 3.92, 0, 2.7, 0.12, L - 1.3, 0x3a2e24);
  } else {   // covered van
    const c = RP([0x8a3a2a, 0x5a4a3a, 0x3a5a7a]); gb.box(0, 2.75, 0, 2.9, 2.6, L - 0.6, c); roof(gb, -L / 2 + 0.3, L / 2 - 0.3, 0x6a6a6a, 1.46, 4.05, 4.35, 6); [-1, 1].forEach((s) => { gb.box(s * 1.455, 2.75, 0, 0.01, 2.3, 2.6, 0x2a2a2a); gb.box(s * 1.46, 2.75, 0, 0.01, 2.2, 2.4, c); });
  }
  bogie(car, gb, -car.b, 0.42); bogie(car, gb, car.b, 0.42);
  return finishCar(car, { gb, gc, li }, mats);
}
/* the steam locomotive, its tender and the puffing chimney */
function steamLoco(mats) {
  const car = newCar('steam', 11.6, 1.9), gb = new GB(), li = new GB(), G = 0x1e4d33, BR = 0xc9a14a, BK = 0x1a1a1c, RD = 0xa8232a;
  gb.box(0, 1.3, 0.6, 1.5, 0.5, 10.4, BK); [-1, 1].forEach((s) => { gb.box(s * 1.28, 1.78, 0.9, 0.5, 0.05, 8.8, BK); gb.box(s * 1.52, 1.68, 0.9, 0.03, 0.2, 8.8, RD); });
  gb.cyl(0, 2.68, 1.1, 0.82, 5.6, G, PI / 2, 0, 0, 22); [-1.4, 0.2, 1.8, 3.4].forEach((z) => gb.cyl(0, 2.68, z, 0.835, 0.07, BR, PI / 2, 0, 0, 22));
  gb.cyl(0, 2.68, 4.3, 0.86, 0.85, BK, PI / 2, 0, 0, 22); gb.cyl(0, 2.68, 4.74, 0.76, 0.06, 0x232325, PI / 2, 0, 0, 22); gb.cyl(0, 2.68, 4.79, 0.06, 0.1, BR, PI / 2, 0, 0, 8);
  gb.cyl(0, 3.78, 4.3, 0.23, 0.8, BK, 0, 0, 0, 14, 0.27); gb.cyl(0, 4.2, 4.3, 0.31, 0.1, BK, 0, 0, 0, 14);
  gb.sph(0, 3.42, 1.9, 0.42, 0.42, 0.52, BR, 14); gb.sph(0, 3.4, 3.2, 0.3, 0.32, 0.36, G, 12); gb.cyl(0, 3.55, 0.0, 0.08, 0.3, BR, 0, 0, 0, 8); gb.cyl(0.18, 3.55, 0.0, 0.08, 0.3, BR, 0, 0, 0, 8);
  gb.box(0, 2.85, -2.75, 2.6, 2.7, 2.2, G); gb.box(0, 3.25, -1.64, 2.0, 1.6, 0.02, 0x0b0b0c); [-1, 1].forEach((s) => { gb.box(s * 1.31, 3.25, -2.75, 0.02, 0.8, 1.0, 0x0b0b0c); gb.box(s * 1.312, 2.0, -2.75, 0.02, 0.06, 2.2, BR); gb.cyl(s * 0.6, 3.35, -1.63, 0.24, 0.02, 0x0f1418, PI / 2, 0, 0, 12); });
  roof(gb, -3.95, -1.55, BK, 1.42, 4.05, 4.3, 6); gb.box(0, 2.7, -3.84, 2.2, 2.1, 0.02, 0x0a0a0a); gb.cyl(0, 4.1, -1.7, 0.05, 0.35, BR, 0, 0, 0, 8);
  gb.box(0, 1.32, 5.25, 2.6, 0.45, 0.16, RD); [-1, 1].forEach((s) => { gb.cyl(s * 0.85, 1.36, 5.5, 0.08, 0.36, BK, PI / 2, 0, 0, 8); gb.cyl(s * 0.85, 1.36, 5.68, 0.19, 0.04, BK, PI / 2, 0, 0, 12); gb.cyl(s * 1.05, 1.48, 3.55, 0.34, 1.25, BK, PI / 2, 0, 0, 14); gb.box(s * 0.95, 1.55, 2.7, 0.06, 0.06, 1.4, 0x8a8f96); });
  [-1, 1].forEach((s) => li.box(s * 0.62, 1.78, 5.36, 0.2, 0.22, 0.12, 0xfff1c8)); li.box(0, 1.95, -1.66, 0.5, 0.25, 0.02, 0xff7a2a);
  [-1.4, 0.35, 2.1].forEach((z) => [-1, 1].forEach((s) => { car.wheels.push([s * 0.72, H.rail + 0.78, z, 0.78, 1]); gb.box(s * 1.0, 1.95, z, 0.32, 0.06, 1.7, BK); })); [-1, 1].forEach((s) => car.wheels.push([s * 0.72, H.rail + 0.45, 4.25, 0.45]));
  car.head = [[0.62, 1.78, 5.5], [-0.62, 1.78, 5.5]]; car.tail = [[0.62, 1.78, -4.0]]; car.smoke = [0, 4.3, 4.3];
  finishCar(car, { gb, li }, mats);
  // coupling and connecting rods that turn with the wheels
  const rm = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.8, roughness: 0.35, envMap: envOf() }); regEnv(rm); car.rods = [];
  [-1, 1].forEach((s, k) => { const side = new THREE.Mesh(BOX, rm), main = new THREE.Mesh(BOX, rm); side.scale.set(0.07, 0.12, 3.75); main.scale.set(0.06, 0.1, 2.3); car.g.add(side); car.g.add(main); car.rods.push({ side, main, s, ph: k * PI / 2 }); });
  return car;
}
function tender(mats) {
  const car = newCar('tender', 7.2, 2.0), gb = new GB(), li = new GB(), G = 0x1e4d33, BK = 0x1a1a1c;
  gb.box(0, 1.3, 0, 2.4, 0.4, 7.0, BK); gb.box(0, 2.5, 0, 2.6, 2.0, 6.6, G); [-1, 1].forEach((s) => { gb.box(s * 1.302, 2.5, 0, 0.01, 1.7, 6.3, 0xc9a14a); gb.box(s * 1.305, 2.5, 0, 0.01, 1.6, 6.2, G); });
  gb.box(0, 3.5, 0.9, 2.3, 0.1, 4.6, 0x141414); for (let i = 0; i < 70; i++) { const z = RR(-1.3, 3.1), x = RR(-1.0, 1.0), hh = 0.35 * (1 - Math.abs(x) / 1.2); gb.box(x, 3.55 + RR(0, hh), z, RR(0.15, 0.32), RR(0.12, 0.25), RR(0.15, 0.32), RP([0x0e0e0e, 0x1a1a1a, 0x232323, 0x2c2c2c]), RR(0, 3), RR(0, 3), RR(0, 3)); }
  gb.box(0, 3.6, -2.4, 2.6, 0.2, 1.8, G); gb.cyl(0, 3.8, -2.4, 0.3, 0.2, BK, 0, 0, 0, 10); li.box(0.6, 1.78, -3.5, 0.2, 0.22, 0.12, 0xff3a2a);
  [-2.2, 0, 2.2].forEach((z) => [-1, 1].forEach((s) => car.wheels.push([s * 0.72, H.rail + 0.48, z, 0.48]))); car.tail = [[0.6, 1.78, -3.6]];
  return finishCar(car, { gb, li }, mats);
}

/* ════════════════════ TRAINS: timetables, braking, doors ════════════════════ */
const TRAINS = [];
class Train {
  constructor(o) {
    Object.assign(this, { v: 0, state: 'run', dwell: 0, dwellT: 0, si: 0, doors: 0, doorSide: 0, horn: 0, visible: true, seen: 0, ann: 0, tunnel: false, lastHorn: 0 }, o);
    this.gap = 0.55; this.len = this.cars.reduce((a, c) => a + c.len, 0) + this.gap * (this.cars.length - 1);
    let back = 0; this.cars.forEach((c) => { c.back = back + c.len / 2; back += c.len + this.gap; }); this.T.trains.push(this); TRAINS.push(this);
    this.cars.forEach((c) => C.castle.town.add(c.g));
  }
  stopTarget(st) { return st.s + this.len / 2; }
  limitAt(s) { const T = this.T; return T.limB[Math.floor(tIdx(T, s))]; }
  step(dt) {
    const T = this.T; this.horn = Math.max(0, this.horn - dt);
    if (this.state === 'dwell') {
      this.dwell -= dt; this.dwellT += dt; this.v = 0;
      const want = this.dwellT > 1.3 && this.dwell > 3.4 ? 1 : 0; this.doors = clamp(this.doors + (want ? dt / 1.6 : -dt / 1.8), 0, 1);
      if (this.dwell <= 0 && this.doors <= 0) { this.state = 'run'; this.si = (this.si + 1) % this.stops.length; this.departed = true; if (this.onDepart) this.onDepart(this); }
      return;
    }
    let want = Math.min(this.vmax, this.limitAt(this.s));
    // the whole train keeps to the slowest curve it is on
    for (let d = 0; d <= this.len; d += 6) { const l = T.lim[Math.floor(tIdx(T, this.s - d))]; if (l < want) want = l; }
    let stopAt = -1;
    if (this.stops.length) { const st = this.stops[this.si], tg = this.stopTarget(st); let rem = fwd(T, this.s, tg); if (rem > T.L - 2) rem = 0; stopAt = rem; want = Math.min(want, Math.sqrt(2 * this.dec * 0.85 * Math.max(0, rem)) + 0.12); }
    if (this.lead) { let gap = fwd(T, this.s, this.lead.s - this.lead.len) - 22; if (gap > T.L - 50) gap = -1; want = Math.min(want, gap < 0 ? 0 : Math.sqrt(2 * this.dec * gap)); }
    const ob = this.obstacle(); if (ob >= 0) { want = Math.min(want, Math.sqrt(2 * this.dec * Math.max(0, ob - 7))); if (this.v > 1.5 && performance.now() - this.lastHorn > 5000) { this.lastHorn = performance.now(); this.horn = 1.2; AUD.horn(this, 1.1); } }
    const a = want > this.v ? this.acc : -this.dec * (want < this.v - 2 ? 1.25 : 1); this.v = want > this.v ? Math.min(want, this.v + a * dt) : Math.max(want, this.v + a * dt); if (this.v < 0) this.v = 0;
    const step = this.v * dt;
    if (stopAt >= 0 && step >= stopAt && stopAt < 3) { this.s += stopAt; this.v = 0; this.state = 'dwell'; this.dwell = this.dwellTime; this.dwellT = 0; this.doorSide = this.stops[this.si].side; if (this.onArrive) this.onArrive(this); }
    else this.s += step;
    if (T.closed) this.s = ((this.s % T.L) + T.L) % T.L;
    this.tunnel = !!(T.sIn && this.s - this.len > T.sIn + 25);
  }
  obstacle() {   // you, or your sweetheart, standing on the line ahead
    if (!C.player.out) return -1; const T = this.T, look = this.v * this.v / (2 * this.dec) + 30, tmp = this._ob || (this._ob = {}); tAt(T, this.s, tmp);
    const who = [[C.player.x, C.player.z]]; (C.remotes ? [...C.remotes.values()] : []).forEach((r) => { if (r && r.x != null) who.push([r.x, r.z]); });
    if (RIDE.train === this) return -1;
    if (!who.some(([x, z]) => Math.hypot(x - tmp.x, z - tmp.z) < look + 10)) return -1;
    for (let d = 2; d < look; d += 3) { tAt(T, this.s + d, tmp); for (const [x, z] of who) if (Math.hypot(x - tmp.x, z - tmp.z) < 1.9) return d; }
    return -1;
  }
  atStation() { return this.state === 'dwell' ? this.stops[this.si] : null; }
  nextStop() { return this.stops.length ? this.stops[this.si] : null; }
}
function prepLimits(T) {
  T.lim = new Float32Array(T.n); T.limB = new Float32Array(T.n); const w = 8;
  for (let i = 0; i < T.n; i++) {
    const a = T.closed ? (i - w + T.n) % T.n : Math.max(0, i - w), b = T.closed ? (i + w) % T.n : Math.min(T.n - 1, i + w), dh = Math.abs(wrapA(T.h[b] - T.h[a])), r = dh > 1e-4 ? (2 * w * T.ds) / dh : 1e5;
    T.lim[i] = Math.min(Math.sqrt(1.05 * r), T.o.zone ? T.o.zone(T.x[i], T.z[i], T.hid[i]) : 12);
  }
  T.limB.set(T.lim); const dec = 0.75;
  for (let pass = 0; pass < 2; pass++) for (let k = T.n - 1; k >= 0; k--) { const j = (k + 1) % T.n; const v = Math.sqrt(T.limB[j] * T.limB[j] + 2 * dec * T.ds); if (v < T.limB[k]) T.limB[k] = v; }
}
const _pa = {}, _pb = {};
function placeCar(train, car, t) {
  const T = train.T, sc = train.s - car.back; tAt(T, sc + car.b, _pa); tAt(T, sc - car.b, _pb);
  const x = (_pa.x + _pb.x) / 2, z = (_pa.z + _pb.z) / 2, h = Math.atan2(_pa.x - _pb.x, _pa.z - _pb.z);
  car.g.position.set(x, 0, z); car.g.rotation.set(0, h + (car.flip ? PI : 0), Math.sin(t * 1.7 + car.back) * 0.006 * Math.min(1, train.v / 10), 'YXZ'); car.h = h;
  car.dist += train.v * (car.flip ? -1 : 1) * (t - (car.lastT || t)); car.lastT = t; car.g.updateMatrixWorld(true);
}

/* ════════════════════ SOUND: chimes, horns, the clatter of the rails ════════════════════ */
const AUD = {
  ctx() { const a = C && C.actx; return a && a.state === 'running' ? a : null; },
  tone(f, dur, vol, type, delay, slide) { const a = this.ctx(); if (!a) return; const t = a.currentTime + (delay || 0), o = a.createOscillator(), g = a.createGain(); o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.linearRampToValueAtTime(f * slide, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.03); g.gain.setValueAtTime(vol, t + Math.max(0.04, dur - 0.08)); g.gain.exponentialRampToValueAtTime(0.0005, t + dur + 0.12); o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.2); },
  noise(dur, freq, q, vol, delay) { const a = this.ctx(); if (!a) return; if (!this.nb) { const b = a.createBuffer(1, a.sampleRate, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.nb = b; } const t = a.currentTime + (delay || 0), s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = this.nb; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + dur); s.connect(f); f.connect(g); g.connect(a.destination); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05); },
  near(train) { const c = C.camera.position, tmp = {}; tAt(train.T, train.s - train.len / 2, tmp); return Math.hypot(c.x - tmp.x, c.z - tmp.z); },
  horn(train, len) {
    const on = RIDE.train === train, d = on ? 30 : this.near(train); if (d > 160) return; const v = (on ? 0.035 : 0.06) * clamp(1 - d / 160, 0, 1);
    if (train.kind === 'steam') { this.tone(740, len, v * 0.8, 'triangle'); this.tone(880, len, v * 0.5, 'sine'); this.noise(len, 2400, 2, v * 0.4); }
    else if (train.kind === 'freight') { [233, 294, 349].forEach((f) => this.tone(f, len, v * 0.45, 'sawtooth')); }
    else (train.sty.tone || [660, 520]).forEach((f, i) => this.tone(f, len * 0.45, v * 0.6, 'square', i * len * 0.5));
  },
  chime(notes) { notes.forEach((f, i) => this.tone(f, 0.5, 0.045, 'sine', i * 0.32)); },
  rumble(level) {
    const a = this.ctx(); if (!a) return;
    if (!this.rn) { const b = a.createBuffer(1, a.sampleRate * 2, a.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = (l + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = l * 3.5; } const s = a.createBufferSource(); s.buffer = b; s.loop = true; const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 320; const g = a.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(a.destination); s.start(); this.rn = { g, f }; }
    this.rn.g.gain.setTargetAtTime(level, a.currentTime, 0.25);
  },
};

/* ════════════════════ RIDING: a real seat by the window ════════════════════ */
const RIDE = { train: null, car: null, seat: null, view: 'seat', yaw: 0, pitch: -0.04, drag: null, clack: 0, chip: null, warned: false };
function seatWorld(car, seat, out) { return car.g.localToWorld(out.set(seat.x, H.floor + 1.2, seat.z)); }
function carYaw(car) { return car.g.rotation.y; }
function board(train, car) {
  if (C.ride) return; const pc = new THREE.Vector3();
  const facing = (s) => s.f * (car.flip ? -1 : 1) > 0;
  let best = null, bd = 1e9; car.seats.forEach((s) => { if (s.taken) return; car.g.localToWorld(pc.set(s.x, 0, s.z)); const nearDoor = car.doors.some((dz) => Math.abs(dz - s.z) < 1.9), d = Math.hypot(pc.x - C.player.x, pc.z - C.player.z) + (s.win ? 0 : 3) + (facing(s) ? 0 : 1.5) + (nearDoor ? 6 : 0); if (d < bd) { bd = d; best = s; } });
  if (!best) { C.toast('🚆  This carriage is full, try the next one', 2400); return; }
  RIDE.train = train; RIDE.car = car; RIDE.seat = best; RIDE.view = 'seat'; RIDE.yaw = 0.5 * (best.x > 0 ? 1 : -1) * (best.f > 0 ? 1 : -1); RIDE.pitch = -0.04; best.taken = true;
  const tmp = new THREE.Vector3();
  C.startRide({ sitting: true, noJoyExit: true, exitLabel: '🚪  Doors closed', rail: true,
    canExit: () => { const st = train.atStation(); return !!(st && train.doors > 0.6 && !st.noAlight); },
    start() { const ns = train.nextStop(); C.toast(train.sty.em + '  Welcome aboard the ' + train.sty.line + (ns && !train.atStation() ? '. Next stop: ' + ns.st.name : '') + ' · drag to look around', 4200); showChip(true); },
    step() { seatWorld(car, best, tmp); placeRider(); },
    exit() {
      best.taken = false; const st = train.atStation(); RIDE.train = null; RIDE.car = null; showChip(false); C.camGoal = { dist: 5.8, pitch: 0.2 };
      // step out of the nearest door onto the platform
      const sd = train.doorSide * (car.flip ? -1 : 1); let bz = car.doors[0], bdz = 1e9; car.doors.forEach((d) => { if (Math.abs(d - best.z) < bdz) { bdz = Math.abs(d - best.z); bz = d; } });
      car.g.localToWorld(tmp.set(sd * (K.HW + 1.0), 0, bz)); C.player.x = tmp.x; C.player.z = tmp.z; C.player.y = H.plat; C.player.heading = carYaw(car) + sd * PI / 2; C.collide(C.player);
      if (st) C.toast(st.st.emoji + '  ' + st.st.name, 2200);
    } });
}
function placeRider() {
  const r = RIDE; if (!r.train || !C.ride || !C.ride.rail) return; const p = C.player, v = r._v || (r._v = new THREE.Vector3());
  r.car.g.localToWorld(v.set(r.seat.x, H.floor + 0.15, r.seat.z)); p.x = v.x; p.z = v.z; p.y = v.y; p.fl = 0;
  p.heading = carYaw(r.car) + (r.seat.f > 0 ? 0 : PI); p.speed = 0; const me = C.me3d; if (me) { me.position.set(p.x, p.y, p.z); me.rotation.y = p.heading; }
}
function showChip(on) {
  if (!RIDE.chip) {
    const d = document.createElement('div'); d.className = 'ol-chip'; d.style.cssText = 'position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 12px);transform:translateX(-50%);z-index:40;display:none;align-items:center;gap:10px;padding:7px 8px 7px 14px;border-radius:20px;background:rgba(18,23,46,.62);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);color:#fff;font:600 13px/1.25 system-ui,-apple-system,"Segoe UI",sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.25);max-width:92vw;white-space:nowrap';
    const t = document.createElement('span'); const b = document.createElement('button'); b.style.cssText = 'border:0;border-radius:14px;padding:5px 10px;background:rgba(255,255,255,.18);color:#fff;font:600 12px system-ui,sans-serif;cursor:pointer';
    b.onclick = (e) => { e.stopPropagation(); RIDE.view = RIDE.view === 'seat' ? 'out' : 'seat'; if (RIDE.view === 'out') { RIDE.oy = 0.5; RIDE.op = 0; RIDE.ch = {}; C.camGoal = { yaw: carYaw(RIDE.car) + PI - 0.6, dist: 8, pitch: 0.28 }; } updChip(); };
    d.append(t, b); document.body.append(d); RIDE.chip = { d, t, b };
  }
  RIDE.chip.d.style.display = on ? 'flex' : 'none'; if (on) updChip();
}
function updChip() {
  const r = RIDE, c = r.chip; if (!c || !r.train) return; const tr = r.train, st = tr.atStation(), ns = tr.nextStop();
  let txt = tr.sty.em + ' ' + tr.sty.line + ' · ';
  if (st) txt += (tr.doors > 0.3 ? 'Doors open · ' : '') + st.st.name; else if (tr.tunnel) txt += 'In the mountain tunnel'; else if (ns) { const d = fwd(tr.T, tr.s, tr.stopTarget(ns)), eta = Math.max(5, d / 9); txt += 'Next: ' + ns.st.name + ' · ' + (eta < 60 ? Math.round(eta / 5) * 5 + 's' : Math.round(eta / 60) + ' min'); }
  c.t.textContent = txt; TownPlus.dockBtn(c.b, r.view === 'seat' ? '🎥 Outside' : '🪟 Seat');
}

/* ════════════════════ BUILDING IT ALL ════════════════════ */
const STN = [], CELLS = [], DYN = { glow: null, signals: [], xing: null };
function buildTracks() {
  const cells = new Map(), cellOf = (x, z) => { const k = Math.floor(x / 110) + ',' + Math.floor(z / 110); let c = cells.get(k); if (!c) { c = { b: new GB(), g: new GB(), r: new GB() }; cells.set(k, c); } return c; };
  const sl = ULTRA() ? 0.62 : 0.8, wires = [], cBal = new THREE.Color(), rnd = () => 0.86 + Math.random() * 0.22;
  const BAL = [[-2.3, -0.02], [-1.55, H.ballast], [1.55, H.ballast], [2.3, -0.02]];
  const RAIL = [[-0.036, 0.5], [0.036, 0.5], [0.038, 0.466], [0.011, 0.45], [0.011, 0.385], [0.07, 0.366], [0.07, 0.355], [-0.07, 0.355], [-0.07, 0.366], [-0.011, 0.385], [-0.011, 0.45], [-0.038, 0.466]];
  const zones = NET.stations.map((st) => ({ x: st.cx, z: st.cz, r: st.pl / 2 + 4 }));
  const inZone = (x, z) => zones.some((q) => Math.abs(x - q.x) < 9 && Math.abs(z - q.z) < q.r || Math.abs(z - q.z) < 9 && Math.abs(x - q.x) < q.r) || XINGS.some((X) => Math.abs(x - X.x) < 9 && Math.abs(z - X.z) < 9);
  NET.vis.forEach((T) => {
    const i0 = T.vis[0], i1 = T.vis[1], wood = !!T.o.wood, RUN = 120;
    for (let a = i0; a < i1; a += RUN) {
      const b = Math.min(i1, a + RUN), mid = T.closed ? (a + b) / 2 % T.n | 0 : (a + b) / 2 | 0, cell = cellOf(T.x[mid], T.z[mid]);
      cell.b.add(trackSweep(T, a, b, 2, BAL, false, (k) => { const v = rnd() * (k === 1 || k === 2 ? 1 : 0.82); cBal.setRGB(v, v * 0.98, v * 0.95); return [cBal.r, cBal.g, cBal.b]; }), IDM, 0xffffff, null, [1, 1]);
      // the ballast gets the gravel texture: give its vertices real UVs
      const gb = cell.b, nv = gb.u.length / 2, rows = Math.floor((b - a) / 2) + 1 + ((b - a) % 2 ? 1 : 0), per = BAL.length;
      for (let r = 0, base = nv - rows * per; r < rows; r++) for (let k = 0; k < per; k++) { const q = (base + r * per + k) * 2; gb.u[q] = BAL[k][0] / 1.6; gb.u[q + 1] = (a + r * 2) * T.ds / 1.6; }
      [-0.7175, 0.7175].forEach((o) => cell.r.add(trackSweep(T, a, b, 2, RAIL.map(([x, y]) => [x + o, y]), true, (k) => (k < 2 ? [1, 1, 1] : [0.62, 0.5, 0.42])), IDM, 0xffffff));
    }
    const tmp = {}, len = (i1 - i0) * T.ds;
    for (let s = i0 * T.ds + sl / 2; s < i0 * T.ds + len; s += sl) { tAt(T, s, tmp); const c = cellOf(tmp.x, tmp.z); c.g.box(tmp.x, 0.31, tmp.z, wood ? 2.6 : 2.5, 0.15, wood ? 0.22 : 0.24, wood ? (0x5a4636 + ((Math.random() * 18) | 0) * 0x10101) : 0xa9a59c, 0, tmp.h, 0); }
    if (T.o.buffer) { tAt(T, (i1 - 2) * T.ds, tmp); const c = cellOf(tmp.x, tmp.z), nx = Math.cos(tmp.h), nz = -Math.sin(tmp.h), fx = Math.sin(tmp.h), fz = Math.cos(tmp.h); [-0.72, 0.72].forEach((o) => c.g.box(tmp.x + nx * o, 0.9, tmp.z + nz * o, 0.15, 1.0, 0.15, 0xb02a2a, 0, tmp.h, 0)); c.g.box(tmp.x + fx * 0.1, 1.25, tmp.z + fz * 0.1, 2.4, 0.4, 0.3, 0xd23a2a, 0, tmp.h, 0); [-0.85, 0.85].forEach((o) => c.g.cyl(tmp.x + nx * o - fx * 0.2, 1.2, tmp.z + nz * o - fz * 0.2, 0.17, 0.4, 0x1a1a1a, PI / 2, tmp.h, 0, 8)); }
    // overhead line: masts every ~48 m and the wires between
    if (T.o.masts) {
      const pts = []; let k = 0;
      for (let s = i0 * T.ds + 10; s < i0 * T.ds + len; s += 48) { tAt(T, s, tmp); if (inZone(tmp.x, tmp.z)) continue; pts.push({ s, x: tmp.x, z: tmp.z, h: tmp.h }); }
      pts.forEach((p, n) => {
        const nx = Math.cos(p.h), nz = -Math.sin(p.h), mx = p.x + nx * 2.85, mz = p.z + nz * 2.85, c = cellOf(mx, mz), G = 0x8a9099;
        c.g.box(mx, 3.4, mz, 0.24, 6.8, 0.08, G, 0, p.h, 0); c.g.box(mx, 3.4, mz, 0.08, 6.8, 0.24, G, 0, p.h, 0); c.g.box(mx, 0.15, mz, 0.6, 0.3, 0.6, 0xa8a49a, 0, p.h, 0);
        c.g.rod([mx, 6.4, mz], [p.x - nx * 0.4, 6.4, p.z - nz * 0.4], 0.07, G); c.g.rod([mx, 5.75, mz], [p.x + nx * 0.2, 6.35, p.z + nz * 0.2], 0.05, G); c.g.rod([p.x, 6.4, p.z], [p.x + nx * 0.25 * (n % 2 ? 1 : -1), H.wire + 0.02, p.z + nz * 0.25 * (n % 2 ? 1 : -1)], 0.035, G);
        c.g.cyl(mx - nx * 0.3, 6.4, mz - nz * 0.3, 0.07, 0.25, 0x8a4a2a, 0, 0, PI / 2, 6);
        p.zz = (n % 2 ? 1 : -1) * 0.22;
      });
      for (let n = 0; n + 1 < pts.length || (T.closed && n < pts.length && pts.length > 2); n++) {
        const A = pts[n], B = pts[(n + 1) % pts.length]; if (!B || (n + 1 >= pts.length && !T.closed)) break; let span = fwd(T, A.s, B.s); if (!T.closed) span = B.s - A.s; if (span <= 0 || span > 200) continue;
        let prevC = null, prevM = null;
        for (let f = 0; f <= 1.0001; f += 1 / Math.max(2, Math.round(span / 6))) {
          tAt(T, A.s + span * f, tmp); const nx = Math.cos(tmp.h), nz = -Math.sin(tmp.h), zz = lerp(A.zz, B.zz, f), cw = [tmp.x + nx * zz, H.wire, tmp.z + nz * zz], mw = [tmp.x, 6.4 - 0.45 * 4 * f * (1 - f), tmp.z];
          if (prevC) { wires.push(...prevC, ...cw, ...prevM, ...mw); } if (f > 0.01 && f < 0.99) wires.push(...cw, ...mw); prevC = cw; prevM = mw;
        }
      }
    }
  });
  const T = C.castle.town;
  cells.forEach((c) => {
    if (c.b.vc) { const m = new THREE.Mesh(c.b.build(), MAT.ground); m.receiveShadow = true; T.add(m); CELLS.push(m); }
    if (c.g.vc) { const m = new THREE.Mesh(c.g.build(), MAT.lam); m.receiveShadow = true; m.castShadow = ULTRA(); T.add(m); CELLS.push(m); }
    if (c.r.vc) { const m = new THREE.Mesh(c.r.build(), MAT.steel); m.receiveShadow = true; T.add(m); CELLS.push(m); }
  });
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); const wl = new THREE.LineSegments(wg, MAT.wire); wl.frustumCulled = false; T.add(wl); TR.wires = wl;
}
/* stations: platforms, canopies, benches, lamps, signs and a live departure board */
function axisFrame(st) { st.ax = Math.sin(st.h); st.az = Math.cos(st.h); st.nx = Math.cos(st.h); st.nz = -Math.sin(st.h); }
function toWorld(st, w, u) { return [st.cx + st.nx * w + st.ax * u, st.cz + st.nz * w + st.az * u]; }
function aabb(st, w1, w2, u1, u2) { const P = [toWorld(st, w1, u1), toWorld(st, w2, u1), toWorld(st, w1, u2), toWorld(st, w2, u2)]; return { x1: Math.min(...P.map((p) => p[0])), x2: Math.max(...P.map((p) => p[0])), z1: Math.min(...P.map((p) => p[1])), z2: Math.max(...P.map((p) => p[1])), on: true, fl: -1, soft: true }; }
function buildStations() {
  const T = C.castle.town;
  NET.stations.forEach((st) => {
    axisFrame(st); STN.push(st); st.stops = [];
    st.tracks.forEach((tk) => {
      const near = tNear(tk, st.cx, st.cz, tk.vis[0], Math.min(tk.n, tk.vis[1] + 1)), p = {}; tAt(tk, near.s, p); const side = Math.sign((st.cx - p.x) * Math.cos(p.h) + (st.cz - p.z) * -Math.sin(p.h)) || 1;
      const w = (p.x - st.cx) * st.nx + (p.z - st.cz) * st.nz; st.stops.push({ st, T: tk, s: near.s, side, w });
    });
    st.edges = st.type === 'island' ? [-1, 1] : [Math.sign(st.stops[0].w)];
    const gb = new GB(), li = new GB(), sg = new GB(), { pw, pl } = st, hp = H.plat, col = new THREE.Color(st.col).getHex();
    gb.box(0, hp / 2, 0, pw, hp, pl, 0xbdb6aa); gb.box(0, hp + 0.004, 0, pw - 0.9, 0.008, pl - 0.4, 0xc9c2b6);
    [-1, 1].forEach((sx) => { const edge = st.edges.indexOf(sx) >= 0; if (edge) { gb.box(sx * (pw / 2 - 0.18), hp + 0.025, 0, 0.36, 0.05, pl, 0xe6e0d2); gb.box(sx * (pw / 2 - 0.62), hp + 0.012, 0, 0.42, 0.012, pl - 0.6, 0xf2c230); } else { const gw = st.id === 'fair' ? 3.1 : 0;   /* a gate onto the theme park's steps */ for (let u = -pl / 2 + 1; u < pl / 2; u += 2.5) if (Math.abs(u) > gw) gb.box(sx * (pw / 2 - 0.1), hp + 0.6, u, 0.05, 1.2, 0.05, 0x3d4a45); const rl = (pl / 2 - 1) - gw; (gw ? [-1, 1] : [0]).forEach((s) => { const c = s * (gw + rl / 2), l = s ? rl : pl - 2; gb.box(sx * (pw / 2 - 0.1), hp + 1.15, c, 0.04, 0.06, l, 0x3d4a45); gb.box(sx * (pw / 2 - 0.1), hp + 0.6, c, 0.03, 0.04, l, 0x3d4a45); if (s) gb.box(sx * (pw / 2 - 0.1), hp + 0.62, s * gw, 0.09, 1.3, 0.09, 0x3d4a45); }); } });
    const ramp = wedgeGeo(3.0, 9, hp); gb.add(ramp, M(0, 0, pl / 2), 0xb3ac9f); gb.add(ramp, M(0, 0, -pl / 2, 0, PI, 0), 0xb3ac9f);
    [-1, 1].forEach((e) => [-1.5, 1.5].forEach((x) => { gb.rod([x, hp + 1.0, e * pl / 2], [x, 1.0, e * (pl / 2 + 9)], 0.05, 0x8a9099); for (let k = 0; k <= 3; k++) { const u = e * (pl / 2 + k * 3), y = hp * (1 - k / 3); gb.box(x, y + 0.5, u, 0.05, 1.0, 0.05, 0x8a9099); } }));
    // canopy
    const cl = Math.round(pl * 0.7), cw = st.type === 'island' ? pw + 0.4 : pw + 0.2, cxo = st.type === 'island' ? 0 : -st.edges[0] * 0.9, colX = st.type === 'island' ? 0 : -st.edges[0] * (pw / 2 - 0.8), CY = 4.75;
    for (let u = -cl / 2 + 2; u <= cl / 2 - 2; u += 7) { gb.cyl(colX, (hp + CY) / 2, u, 0.11, CY - hp, 0x2f4a42, 0, 0, 0, 10); gb.rod([colX, CY - 0.6, u], [colX - 1.6, CY - 0.05, u], 0.08, 0x2f4a42); gb.rod([colX, CY - 0.6, u], [colX + 1.6, CY - 0.05, u], 0.08, 0x2f4a42); }
    [-1, 1].forEach((s) => { const w2 = cw / 2; gb.box(cxo + s * w2 / 2, CY + 0.06 - s * 0.0, 0, w2 + 0.02, 0.12, cl, 0xe8e6e0, 0, 0, s * 0.07); gb.box(cxo + s * (w2 - 0.02), CY + 0.18, 0, 0.06, 0.38, cl, col); li.box(cxo + s * (w2 * 0.45), CY - 0.06, 0, 0.12, 0.03, cl - 1, 0xfff4d6); });
    // benches, bins, a ticket machine, lamps at the ends
    for (let u = -cl / 2 + 5.5; u < cl / 2 - 3; u += 7) { const bx = colX + (st.type === 'island' ? 0.75 : st.edges[0] * 0.6); [bx, st.type === 'island' ? -0.75 : bx].slice(0, st.type === 'island' ? 2 : 1).forEach((x, k) => { const f = st.type === 'island' ? (k ? -1 : 1) : st.edges[0]; gb.box(x, hp + 0.45, u, 0.45, 0.05, 1.7, 0x8a5a3a); gb.box(x - f * 0.2, hp + 0.72, u, 0.05, 0.45, 1.7, 0x8a5a3a); [-0.7, 0.7].forEach((d) => gb.box(x, hp + 0.22, u + d, 0.4, 0.44, 0.06, 0x2a2c30)); }); gb.cyl(colX, hp + 0.45, u + 1.8, 0.2, 0.9, 0x3a4a44, 0, 0, 0, 10); }
    gb.box(colX + (st.type === 'island' ? 0 : st.edges[0] * 0.2), hp + 0.85, -cl / 2 - 1.5, 0.6, 1.7, 0.45, 0x2a5aa0); li.box(colX + (st.type === 'island' ? 0 : st.edges[0] * 0.2), hp + 1.25, -cl / 2 - 1.27, 0.4, 0.3, 0.01, 0x9fd4ff);
    st.lamps = [];
    [-1, 1].forEach((e) => { const u = e * (pl / 2 - 2.5); gb.cyl(colX, hp + 2.2, u, 0.06, 4.4, 0x2f4a42, 0, 0, 0, 8); gb.box(colX, hp + 4.45, u, 0.5, 0.14, 0.3, 0x2f4a42); li.box(colX, hp + 4.36, u, 0.38, 0.03, 0.22, 0xfff0cc); st.lamps.push([colX, hp + 4.3, u]); });
    if (st.hut) { const hx = colX + st.edges[0] * 0.5, hu = cl / 2 + 3.5; gb.box(hx, hp + 1.4, hu, 2.6, 2.8, 4.0, 0x9a5a44); gb.box(hx, hp + 2.88, hu, 2.9, 0.16, 4.3, 0x3a3a3c); [-1, 1].forEach((s) => gb.box(hx + s * 1.305, hp + 1.6, hu, 0.01, 0.9, 2.2, 0x1e2a33)); gb.box(hx, hp + 1.1, hu - 2.005, 0.9, 2.0, 0.01, 0x3a2a20); }
    // a few people waiting
    const nP = st.type === 'island' && window.TownLife ? 0 : 2 + Math.floor(R() * 5); for (let k = 0; k < nP; k++) { const u = RR(-pl / 2 + 6, pl / 2 - 6), w = st.type === 'island' ? RR(-1.6, 1.6) : colX + st.edges[0] * RR(0.6, 1.8); person(gb, w, hp, u, R() < 0.5 ? 1 : -1, false); }
    // name boards at both ends, facing the tracks, and hanging signs under the canopy
    const tex = C.signTex(st.emoji + '  ' + st.name, '', 600, 150, st.col);
    [-1, 1].forEach((e) => { const u = e * (pl / 2 - 6); st.edges.forEach((sx) => { const x = sx * (pw / 2 - 0.9); gb.box(x, hp + 1.2, u - 1.3, 0.08, 2.4, 0.08, 0x2f4a42); gb.box(x, hp + 1.2, u + 1.3, 0.08, 2.4, 0.08, 0x2f4a42); gb.box(x - sx * 0.02, hp + 2.2, u, 0.06, 0.82, 2.9, 0x2f4a42); sg.plane(x + sx * 0.012, hp + 2.2, u, 2.8, 0.72, 0xffffff, 0, sx * PI / 2, 0); sg.plane(x - sx * 0.056, hp + 2.2, u, 2.8, 0.72, 0xffffff, 0, -sx * PI / 2, 0); }); });   // the name on both faces
    [-1, 1].forEach((e) => { const u = e * cl * 0.3; gb.rod([cxo - 0.6, CY - 0.05, u], [cxo - 0.6, CY - 0.55, u], 0.03, 0x2f4a42); gb.rod([cxo + 0.6, CY - 0.05, u], [cxo + 0.6, CY - 0.55, u], 0.03, 0x2f4a42); sg.plane(cxo, CY - 0.82, u + 0.02, 1.9, 0.5, 0xffffff, 0, 0, 0); sg.plane(cxo, CY - 0.82, u - 0.02, 1.9, 0.5, 0xffffff, 0, PI, 0); });
    const g = new THREE.Group(); g.position.set(st.cx, 0, st.cz); g.rotation.y = st.h; T.add(g); st.g = g;
    const m = new THREE.Mesh(gb.build(), MAT.lam); m.receiveShadow = true; m.castShadow = ULTRA(); g.add(m);
    g.add(new THREE.Mesh(li.build(), MAT.lights)); g.add(new THREE.Mesh(sg.build(), MAT.sign(tex)));
    // the departure board
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 200; st.board = { cv, ctx: cv.getContext('2d'), tex: new THREE.CanvasTexture(cv), t: -9 }; st.board.tex.anisotropy = 4;
    const bm = new THREE.MeshBasicMaterial({ map: st.board.tex, toneMapped: false }), bg = new GB(); bg.plane(cxo, CY - 1.0, 0.03, 2.3, 0.9, 0xffffff, 0, 0, 0); bg.plane(cxo, CY - 1.0, -0.03, 2.3, 0.9, 0xffffff, 0, PI, 0);
    const bfr = new GB(); bfr.box(cxo, CY - 1.0, 0, 2.42, 1.02, 0.05, 0x1a1c20); bfr.rod([cxo - 0.9, CY - 0.05, 0], [cxo - 0.9, CY - 0.5, 0], 0.03, 0x2f4a42); bfr.rod([cxo + 0.9, CY - 0.05, 0], [cxo + 0.9, CY - 0.5, 0], 0.03, 0x2f4a42); g.add(new THREE.Mesh(bfr.build(), MAT.lam));
    st.boardMesh = new THREE.Mesh(bg.build(), bm); g.add(st.boardMesh); drawBoard(st);
    if (st.type === 'island') try { stationExtras(st, g, cl, CY, cxo); } catch (e) { console.warn('[rail] station extras', e); }
    // keep people off the platform edges; walk up the ramps at the ends
    st.edges.forEach((sx) => C.colliders.push(aabb(st, sx * (pw / 2) - 0.06, sx * (pw / 2) + 0.06, -pl / 2, pl / 2)));
    if (st.type === 'side') { const bs = -st.edges[0]; const gw = st.id === 'fair' ? 3.1 : 0; if (gw) C.colliders.push(aabb(st, bs * (pw / 2) - 0.06, bs * (pw / 2) + 0.06, -pl / 2, -gw), aabb(st, bs * (pw / 2) - 0.06, bs * (pw / 2) + 0.06, gw, pl / 2)); else C.colliders.push(aabb(st, bs * (pw / 2) - 0.06, bs * (pw / 2) + 0.06, -pl / 2, pl / 2)); }
    [-1, 1].forEach((e) => { C.colliders.push(aabb(st, 1.5, pw / 2, e * pl / 2 - 0.06, e * pl / 2 + 0.06)); C.colliders.push(aabb(st, -pw / 2, -1.5, e * pl / 2 - 0.06, e * pl / 2 + 0.06)); });
  });
}
/* the finishing touches a real island platform has: tactile paving and a painted warning along both edges, a glass
   waiting room, platform numbers, a two-faced clock, CCTV, help points, a line map and a vending machine */
const XTEX = {};
function xtex(name, w, h, draw) { if (XTEX[name]) return XTEX[name]; const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping; XTEX[name] = t; return t; }
function stationExtras(st, g, cl, CY, cxo) {
  const { pw, pl } = st, hp = H.plat, gb = new GB(), gl = new GB();
  const tact = xtex('tactile', 64, 64, (c, w, h) => { c.fillStyle = '#e8b81e'; c.fillRect(0, 0, w, h); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const cx = 8 + x * 16, cy = 8 + y * 16, gr = c.createRadialGradient(cx - 1.5, cy - 1.5, 0.5, cx, cy, 5.5); gr.addColorStop(0, '#fff0a8'); gr.addColorStop(0.6, '#e0ad16'); gr.addColorStop(1, '#a87e0c'); c.fillStyle = gr; c.beginPath(); c.arc(cx, cy, 5.2, 0, 7); c.fill(); } });
  const gap = xtex('gap', 512, 64, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.92)'; c.font = '700 42px system-ui,"Segoe UI",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('MIND THE GAP', w / 2, h / 2 + 2); });
  const tm = new THREE.MeshLambertMaterial({ map: tact, polygonOffset: true, polygonOffsetFactor: -2 }), gm = new THREE.MeshLambertMaterial({ map: gap, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
  [-1, 1].forEach((sx) => {
    const tg = new THREE.PlaneGeometry(0.6, pl - 1.2), uv = tg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * (pl - 1.2) / 0.6); uv.needsUpdate = true;
    const t = new THREE.Mesh(tg, tm); t.rotation.x = -PI / 2; t.position.set(sx * (pw / 2 - 0.85), hp + 0.03, 0); t.receiveShadow = true; g.add(t);
    for (let u = -pl / 2 + 8; u < pl / 2 - 6; u += 18) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.33), gm); m.rotation.set(-PI / 2, 0, sx > 0 ? PI / 2 : -PI / 2); m.position.set(sx * (pw / 2 - 1.35), hp + 0.032, u); g.add(m); }
  });
  // a glass waiting room in the middle of the platform, with benches inside
  const L = 7.2, W2 = 2.2, Hh = 2.6;
  gb.box(0, hp + 0.06, 0, W2 + 0.2, 0.12, L + 0.2, 0x5c6068); gb.box(0, hp + Hh + 0.08, 0, W2 + 0.5, 0.16, L + 0.5, 0x2f4a42);
  [-1, 1].forEach((e) => { gb.box(-W2 / 2, hp + Hh / 2, e * L / 2, 0.08, Hh, 0.08, 0x2f4a42); gb.box(W2 / 2, hp + Hh / 2, e * L / 2, 0.08, Hh, 0.08, 0x2f4a42); gl.box(0, hp + Hh / 2 + 0.06, e * L / 2, W2, Hh - 0.1, 0.03, 0xffffff); });
  gl.box(0, hp + Hh / 2 + 0.06, 0, 0.03, Hh - 0.1, L - 0.2, 0xffffff);
  [-1, 1].forEach((sx) => { gl.box(sx * W2 / 2, hp + Hh / 2 + 0.06, -L / 4 - 0.9, 0.03, Hh - 0.1, L / 2 - 1.8, 0xffffff); gl.box(sx * W2 / 2, hp + Hh / 2 + 0.06, L / 4 + 0.9, 0.03, Hh - 0.1, L / 2 - 1.8, 0xffffff); gb.box(sx * 0.62, hp + 0.47, 0, 0.42, 0.06, L - 1.2, 0x7a5a3c); gb.box(sx * 0.92, hp + 0.78, 0, 0.06, 0.5, L - 1.2, 0x7a5a3c); for (let k = -1; k <= 1; k++) gb.box(sx * 0.62, hp + 0.23, k * (L / 2 - 1), 0.36, 0.42, 0.08, 0x2f3236); });
  // a two-faced station clock hanging from the canopy; it keeps real time
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const ctex = new THREE.CanvasTexture(cv); st.clock = { cv, tex: ctex, m: -1 }; drawClock(st);
  const cm = new THREE.MeshBasicMaterial({ map: ctex, toneMapped: false }); [-1, 1].forEach((sx) => { const f = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32), cm); f.position.set(cxo + sx * 0.065, CY - 0.95, cl * 0.42); f.rotation.y = sx * PI / 2; g.add(f); });
  gb.cyl(cxo, CY - 0.95, cl * 0.42, 0.47, 0.12, 0x1d2024, 0, 0, PI / 2, 32); gb.rod([cxo, CY - 0.05, cl * 0.42], [cxo, CY - 0.48, cl * 0.42], 0.03, 0x2f4a42);
  // platform numbers, CCTV on the canopy, help points, a vending machine and the line map
  const num = (n) => xtex('pn' + n, 128, 128, (c) => { c.fillStyle = '#1d3e72'; c.fillRect(0, 0, 128, 128); c.fillStyle = '#fff'; c.font = '700 92px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), 64, 70); });
  [-1, 1].forEach((sx, k) => { [-0.36, 0.36].forEach((uu) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.55), new THREE.MeshBasicMaterial({ map: num(k + 1), toneMapped: false })); m.position.set(cxo + sx * 1.36, CY - 0.45, cl * uu); m.rotation.y = sx * PI / 2; g.add(m); gb.box(cxo + sx * 1.33, CY - 0.45, cl * uu, 0.04, 0.6, 0.6, 0x1d2024); gb.rod([cxo + sx * 1.33, CY - 0.05, cl * uu], [cxo + sx * 1.33, CY - 0.15, cl * uu], 0.02, 0x2f4a42); }); });
  for (const uu of [-0.45, 0.05, 0.45]) [-1, 1].forEach((sx) => { const u = cl * uu, x = cxo + sx * 0.25; gb.box(x, CY - 0.35, u, 0.16, 0.14, 0.22, 0xe8e8e4); gb.cyl(x, CY - 0.35, u + 0.14, 0.05, 0.06, 0x1a1a1a, PI / 2, 0, 0, 10); gb.rod([x, CY - 0.05, u], [x, CY - 0.27, u], 0.015, 0x8a9099); });
  [-1, 1].forEach((e) => { const u = e * (cl / 2 - 4); gb.box(0, hp + 0.75, u, 0.32, 1.5, 0.22, 0x1d5fb8); gb.box(0, hp + 1.3, u + 0.115, 0.2, 0.2, 0.01, 0xf2f2f2); gb.cyl(0, hp + 1.05, u + 0.12, 0.05, 0.02, 0x2ad46a, PI / 2, 0, 0, 10); });
  gb.box(0, hp + 0.95, -cl / 2 + 9, 0.9, 1.9, 0.8, 0xb82a2a); gl.box(0, hp + 1.15, -cl / 2 + 9 + 0.41, 0.66, 1.1, 0.01, 0xffffff);
  const map = xtex('linemap', 512, 256, (c) => { c.fillStyle = '#f4f2ec'; c.fillRect(0, 0, 512, 256); c.fillStyle = '#1d3e72'; c.fillRect(0, 0, 512, 40); c.fillStyle = '#fff'; c.font = '700 22px system-ui,sans-serif'; c.fillText('Circle Line', 14, 28); c.strokeStyle = '#c03a4a'; c.lineWidth = 10; c.lineJoin = 'round'; c.strokeRect(70, 70, 372, 150); const S = [[442, 110, 'Town Station'], [300, 220, 'Castle Gardens'], [70, 175, 'Beach Halt'], [70, 105, 'Harbour Station']]; c.font = '600 16px system-ui,sans-serif'; S.forEach(([x, y, n]) => { c.fillStyle = '#fff'; c.strokeStyle = '#222'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); c.stroke(); c.fillStyle = '#222'; c.textAlign = x > 400 ? 'right' : x < 100 ? 'left' : 'center'; c.fillText(n, x > 400 ? x - 16 : x < 100 ? x + 16 : x, y + (y > 200 ? -16 : 5)); }); c.textAlign = 'left'; c.font = '500 13px system-ui,sans-serif'; c.fillStyle = '#555'; c.fillText('Change at Harbour Station for the Airport Express', 14, 250); });
  [-1, 1].forEach((sx) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.9), new THREE.MeshLambertMaterial({ map })); m.position.set(sx * 0.68, hp + 1.6, cl / 2 - 9); m.rotation.y = sx * PI / 2; g.add(m); });
  gb.box(0, hp + 1.6, cl / 2 - 9, 1.3, 1.0, 1.95, 0x2f4a42); gb.box(0, hp + 0.55, cl / 2 - 9, 0.2, 1.1, 0.2, 0x2f4a42);
  const m = new THREE.Mesh(gb.build(), MAT.lam); m.castShadow = ULTRA(); m.receiveShadow = true; g.add(m);
  g.add(new THREE.Mesh(gl.build(), new THREE.MeshStandardMaterial({ vertexColors: true, color: 0xcfe4ee, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.1, depthWrite: false })));
  // the waiting room's glass is real; walk in through the gaps in its long sides
  [-1, 1].forEach((e) => C.colliders.push(aabb(st, -1.1, 1.1, e * L / 2 - 0.08, e * L / 2 + 0.08))); C.colliders.push(aabb(st, -0.05, 0.05, -L / 2, L / 2));
  C.colliders.push(aabb(st, -0.45, 0.45, -cl / 2 + 8.6, -cl / 2 + 9.4)); C.colliders.push(aabb(st, -0.7, 0.7, cl / 2 - 9.15, cl / 2 - 8.85));
}
function drawClock(st) {
  const d = new Date(), k = d.getHours() * 60 + d.getMinutes(); if (st.clock.m === k) return; st.clock.m = k; const c = st.clock.cv.getContext('2d');
  c.fillStyle = '#fbfaf6'; c.beginPath(); c.arc(64, 64, 62, 0, 7); c.fill(); c.strokeStyle = '#1d2024';
  for (let i = 0; i < 60; i++) { const a = i / 60 * PI * 2, r0 = i % 5 ? 54 : 46; c.lineWidth = i % 5 ? 2 : 5; c.beginPath(); c.moveTo(64 + Math.sin(a) * r0, 64 - Math.cos(a) * r0); c.lineTo(64 + Math.sin(a) * 58, 64 - Math.cos(a) * 58); c.stroke(); }
  const hand = (a, len, w) => { c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(64, 64); c.lineTo(64 + Math.sin(a) * len, 64 - Math.cos(a) * len); c.stroke(); };
  hand(((d.getHours() % 12) + d.getMinutes() / 60) / 12 * PI * 2, 30, 7); hand(d.getMinutes() / 60 * PI * 2, 46, 5); c.fillStyle = '#c03a4a'; c.beginPath(); c.arc(64, 64, 4, 0, 7); c.fill();
  st.clock.tex.needsUpdate = true;
}
function etaText(sec) { return sec < 45 ? 'Due' : Math.max(1, Math.round(sec / 60)) + ' min'; }
function drawBoard(st) {
  const b = st.board, g = b.ctx; g.fillStyle = '#0d0f14'; g.fillRect(0, 0, 512, 200); g.fillStyle = st.col; g.fillRect(0, 0, 512, 44);
  g.fillStyle = '#fff'; g.font = '600 24px system-ui,"Segoe UI",sans-serif'; g.textBaseline = 'middle'; g.fillText(st.emoji + ' ' + st.name, 14, 23);
  const d = new Date(); g.textAlign = 'right'; g.fillText(String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'), 498, 23); g.textAlign = 'left';
  const rows = [];
  TRAINS.forEach((tr) => {
    if (!tr.pass) return; const stop = tr.stops.find((s) => s.st === st); if (!stop) return;
    if (tr.atStation() && tr.atStation().st === st) { rows.push({ t: -1, tr, txt: 'Boarding now' }); return; }
    let dist = fwd(tr.T, tr.s, tr.stopTarget(stop)), nst = 0; const k0 = tr.si; for (let k = 0; k < tr.stops.length; k++) { const s2 = tr.stops[(k0 + k) % tr.stops.length]; if (s2 === stop) break; nst++; }
    const avg = tr.T.o.line === 'mountain' ? 14 : 8.5; rows.push({ t: dist / avg + nst * tr.dwellTime, tr });
  });
  rows.sort((a, b) => a.t - b.t);
  g.font = '500 21px ui-monospace,Consolas,monospace';
  rows.slice(0, 4).forEach((r, i) => {
    const y = 70 + i * 34, tr = r.tr, nx = tr.stops[(tr.stops.findIndex((s) => s.st === st) + 1) % tr.stops.length];
    g.fillStyle = '#ffb627'; g.fillText((tr.sty.line || '').padEnd(17).slice(0, 17), 14, y); g.fillStyle = '#ffd98a'; g.fillText(('→ ' + (nx ? nx.st.name : '')).slice(0, 17), 226, y);
    g.textAlign = 'right'; g.fillStyle = r.t < 0 ? '#7dff9a' : '#ffb627'; g.fillText(r.txt || etaText(r.t), 498, y); g.textAlign = 'left';
  });
  if (!rows.length) { g.fillStyle = '#ffb627'; g.fillText('No trains at the moment', 14, 90); }
  b.tex.needsUpdate = true;
}
/* the twin-bore tunnel through the hill, with a stone portal and lights inside */
function buildTunnel() {
  const T = NET.mountain, gb = new GB(), prof = [[2.75, 0], [2.85, 2.6], [2.5, 4.4], [1.6, 5.6], [0, 6.1], [-1.6, 5.6], [-2.5, 4.4], [-2.85, 2.6], [-2.75, 0]];
  const i0 = Math.floor(T.sIn / T.ds) - 4, i1 = T.n + 4;
  const g = trackSweep(T, i0, i1, 6, prof, false, () => { const v = 0.1 + Math.random() * 0.06; return [v, v, v * 1.05]; }); gb.add(g, IDM, 0xffffff);
  gb.add(trackSweep(T, i0, i1, 6, [[-2.8, 0.06], [2.8, 0.06]], false, () => [0.02, 0.02, 0.02]), IDM, 0xffffff);
  const tmp = {}; for (let s = T.sIn + 12; s < T.L + 4; s += 22) { tAt(T, s, tmp); const nx = Math.cos(tmp.h), nz = -Math.sin(tmp.h); gb.box(tmp.x + nx * 2.7, 3.4, tmp.z + nz * 2.7, 0.12, 0.18, 0.5, 0xffe0a0, 0, tmp.h, 0); gb.box(tmp.x - nx * 2.7, 3.4, tmp.z - nz * 2.7, 0.12, 0.18, 0.5, 0xffe0a0, 0, tmp.h, 0); }
  const m = new THREE.Mesh(gb.build(), MAT.tunnel); C.castle.town.add(m); TR.tube = m;
  // the portal face: stone with two arches and darker voussoirs
  const sh = new THREE.Shape(); sh.moveTo(-14, -1); sh.lineTo(14, -1); sh.lineTo(14, 12.5); sh.lineTo(-14, 12.5); sh.lineTo(-14, -1);
  [-3, 3].forEach((x) => { const hole = new THREE.Path(); hole.moveTo(x - 2.85, -1); hole.lineTo(x - 2.85, 3.3); hole.absarc(x, 3.3, 2.85, PI, 0, true); hole.lineTo(x + 2.85, -1); hole.lineTo(x - 2.85, -1); sh.holes.push(hole); });
  const face = new THREE.ExtrudeGeometry(sh, { depth: 2.2, bevelEnabled: false, curveSegments: 14 }), pg = new GB(); pg.add(face, M(125, 0, PORTAL - 1.6), 0x8f887c);
  [-3, 3].forEach((x) => { const ring = new THREE.Shape(); ring.absarc(0, 0, 3.5, 0, PI, false); ring.lineTo(-2.85, 0); ring.absarc(0, 0, 2.85, PI, 0, true); ring.lineTo(3.5, 0); pg.add(new THREE.ExtrudeGeometry(ring, { depth: 0.25, bevelEnabled: false, curveSegments: 14 }), M(125 + x, 3.3, PORTAL + 0.6), 0x6e675d); pg.box(125 + x, 6.55, PORTAL + 0.75, 0.9, 0.9, 0.3, 0x7a7266); });
  pg.box(125, 12.6, PORTAL - 0.4, 28.6, 0.5, 2.8, 0x7b746a); [-1, 1].forEach((s) => pg.box(125 + s * 16.5, 4.5, PORTAL + 3.0, 1.4, 9, 7.5, 0x8a8377, 0, s * 0.5, 0));
  pg.box(125, 9.2, PORTAL + 0.7, 5.0, 1.2, 0.12, 0x5a544c);
  const pm = new THREE.Mesh(pg.build(), MAT.lam); pm.receiveShadow = true; C.castle.town.add(pm);
  const ptex = C.signTex('MOUNTAIN TUNNEL', '', 512, 110, '#4a443c', '#e8dcc0'), pl = new GB(); pl.plane(125, 9.2, PORTAL + 0.77, 4.7, 1.0, 0xffffff); C.castle.town.add(new THREE.Mesh(pl.build(), MAT.sign(ptex)));
}
/* the level crossing where the Circle Line crosses the avenue */
function buildCrossing() { addXings(); DYN.xings = []; XINGS.forEach((X) => { try { buildOneCrossing(X); } catch (e) { console.warn('[rail] crossing', e); } }); DYN.xing = DYN.xings[0]; }
function buildOneCrossing(XING) {
  const gb = new GB(), T = new THREE.Group(), z0 = XING.z, hw = XING.hw; T.position.x = XING.x; C.castle.town.add(T);
  XING.s = {}; const ti = [NET.outer, NET.inner].map((tk) => { const n = tNear(tk, XING.x, XING.z); XING.s[tk.name] = n.s; const p = {}; tAt(tk, n.s, p); return p.z; });
  ti.forEach((z) => { gb.box(0, 0.445, z, hw * 2, 0.06, 1.25, 0x2a2b2e); [-1, 1].forEach((s) => gb.box(0, 0.445, z + s * 1.45, hw * 2, 0.06, 1.2, 0x2a2b2e)); });
  const zmin = Math.min(...ti) - 3.2, zmax = Math.max(...ti) + 3.2; XING.z1 = zmin; XING.z2 = zmax;
  [zmin - 1.4, zmax + 1.4].forEach((z) => { for (let x = -hw; x < hw; x += 0.6) gb.box(x + 0.3, 0.02, z, 0.36, 0.01, 0.4, 0xf4f1e6); });
  const arms = [], lamps = [];
  [[-1, zmin - 0.8], [1, zmax + 0.8]].forEach(([side, z]) => [-1, 1].forEach((sx) => {
    const x = sx * (hw + 0.5); gb.cyl(x, 0.9, z, 0.09, 1.8, 0xeeeeee, 0, 0, 0, 8); gb.box(x, 0.5, z, 0.4, 1.0, 0.3, 0xd8d8d0);
    gb.cyl(x, 1.9, z + side * 0.6, 0.07, 3.8, 0xf2f2f2, 0, 0, 0, 8); [-1, 1].forEach((d) => gb.box(x, 3.5, z + side * 0.6, 0.06, 0.18, 1.3, 0xffffff, d * 0.78, 0, 0)); gb.box(x, 2.75, z + side * 0.6, 0.9, 0.32, 0.12, 0x1a1a1a);
    [-0.25, 0.25].forEach((d, k) => lamps.push([x + d, 2.75, z + side * 0.6 + side * 0.08, k]));
    const piv = new THREE.Group(); piv.position.set(x, 1.0, z); T.add(piv); const ag = new GB(), L = hw - 0.3;
    for (let k = 0; k < 8; k++) ag.box(-sx * (k + 0.5) * L / 8, 0, 0, L / 8, 0.12, 0.1, k % 2 ? 0xd22a2a : 0xffffff); ag.box(0, 0, 0, 0.3, 0.3, 0.25, 0x333333);
    const am = new THREE.Mesh(ag.build(), MAT.lam); piv.add(am); arms.push({ piv, sx, up: 1 });
  }));
  const m = new THREE.Mesh(gb.build(), MAT.lam); T.add(m);
  const lm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ toneMapped: false }), lamps.length); const mm = new THREE.Matrix4();
  lamps.forEach((l, i) => { lm.setMatrixAt(i, mm.makeTranslation(l[0], l[1], l[2])); lm.setColorAt(i, new THREE.Color(0x330000)); }); lm.instanceMatrix.needsUpdate = true; T.add(lm);
  DYN.xings.push({ X: XING, arms, lamps, lm, down: 0, k: 0 });
}
/* the depot: an engine shed over the sidings, a few wagons and a shunter resting */
function buildDepot(mats) {
  const gb = new GB(), x0 = 181, x1 = 205, z0 = -178, z1 = -132, H2 = 7.5, BR = 0x9a4a3a;
  [x0, x1].forEach((x) => gb.box(x, H2 / 2, (z0 + z1) / 2, 0.5, H2, z1 - z0, BR)); gb.box((x0 + x1) / 2, H2 / 2, z0, x1 - x0, H2, 0.5, BR);
  const doors = [186, 193, 200]; let px = x0; doors.concat([x1 + 2.6]).forEach((dx) => { const a = px, b = Math.min(x1, dx - 2.6); if (b > a) gb.box((a + b) / 2, H2 / 2, z1, b - a, H2, 0.5, BR); px = dx + 2.6; }); doors.forEach((dx) => gb.box(dx, H2 - 0.75, z1, 5.2, 1.5, 0.5, BR));
  for (let z = z0; z <= z1; z += 5.75) [x0, x1].forEach((x) => gb.box(x + (x === x0 ? -0.3 : 0.3), H2 / 2, z, 0.3, H2, 0.6, 0x7a3a2e));
  [-1, 1].forEach((s) => gb.box((x0 + x1) / 2 + s * 6.3, H2 + 1.75, (z0 + z1) / 2, 13.4, 0.25, z1 - z0 + 1, 0x4a4d52, 0, 0, s * -0.5));
  gb.box((x0 + x1) / 2, H2 + 3.6, (z0 + z1) / 2, 2.4, 0.9, z1 - z0 - 4, 0x3a3d42); for (let z = z0 + 6; z < z1 - 4; z += 9) gb.cyl((x0 + x1) / 2, H2 + 4.6, z, 0.35, 1.4, 0x2a2a2a, 0, 0, 0, 8);
  [[-1, z0], [1, z1]].forEach(([e, z]) => { const sh = new THREE.Shape(); sh.moveTo(-12.5, 0); sh.lineTo(12.5, 0); sh.lineTo(0, 3.6); sh.lineTo(-12.5, 0); gb.add(new THREE.ShapeGeometry(sh), M((x0 + x1) / 2, H2, z + e * 0.2, 0, e > 0 ? 0 : PI, 0), BR); });
  const tex = C.signTex('🚂  RAILWAY DEPOT', '', 520, 110, '#3a2a22'); const sg = new GB(); sg.plane((x0 + x1) / 2, H2 + 1.2, z1 + 0.27, 7.5, 1.6, 0xffffff);
  const m = new THREE.Mesh(gb.build(), MAT.lam); m.receiveShadow = true; m.castShadow = ULTRA(); C.castle.town.add(m); C.castle.town.add(new THREE.Mesh(sg.build(), MAT.sign(tex)));
  C.colliders.push({ x1: x0 - 0.4, x2: x0 + 0.4, z1: z0, z2: z1, on: true, fl: -1 }, { x1: x1 - 0.4, x2: x1 + 0.4, z1: z0, z2: z1, on: true, fl: -1 }, { x1: x0, x2: x1, z1: z0 - 0.4, z2: z0 + 0.4, on: true, fl: -1 });
  // resting stock on the sidings
  const park = (car, T, s) => { const a = {}, b = {}; tAt(T, s + car.b, a); tAt(T, s - car.b, b); car.g.position.set((a.x + b.x) / 2, 0, (a.z + b.z) / 2); car.g.rotation.y = Math.atan2(a.x - b.x, a.z - b.z) + (car.flip ? PI : 0); C.castle.town.add(car.g); car.g.updateMatrixWorld(true); PARKED.push(car); };
  const sd = NET.extra.filter((t) => t.o.siding != null), ul = ULTRA();
  const pm = { body: MAT.paint, int: interiorMat() };
  if (sd[0]) { park(carriage(STY.ocean, 15.5, { cab: 'emu', panto: true, people: 0 }, pm), sd[0], sd[0].L - 10); if (ul) { const c2 = carriage(STY.ocean, 15.5, { cab: 'emu', people: 0 }, pm); c2.flip = true; park(c2, sd[0], sd[0].L - 26.2); } }
  if (sd[1]) { park(diesel(14, pm, { body: 0xd9a02a, stripe: 0x1a1a1a, roof: 0x3a3d42 }), sd[1], sd[1].L - 9); if (ul) { park(wagon('box', 14, pm), sd[1], sd[1].L - 24.5); park(wagon('hopper', 11, pm), sd[1], sd[1].L - 37.5); } }
  if (sd[2] && ul) { park(wagon('tank', 12, pm), sd[2], sd[2].L - 8); park(wagon('tank', 12, pm), sd[2], sd[2].L - 20.6); park(wagon('van', 12, pm), sd[2], sd[2].L - 33.2); }
}
const PARKED = [];
/* a glazed footbridge over the tracks at Town Station (to look at) */
function buildFootbridge() {
  const gb = new GB(), z = -98, y = 7.4, xa = 97.5, xb = 121, G = 0x2f4a42;
  gb.box((xa + xb) / 2, y, z, xb - xa, 0.3, 2.8, 0x8a8f96); [-1, 1].forEach((s) => { gb.box((xa + xb) / 2, y + 1.2, z + s * 1.4, xb - xa, 0.12, 0.1, G); gb.box((xa + xb) / 2, y + 0.2, z + s * 1.4, xb - xa, 0.12, 0.1, G); for (let x = xa; x <= xb; x += 1.5) gb.box(x, y + 1.25, z + s * 1.4, 0.08, 2.5, 0.08, G); gb.box((xa + xb) / 2, y + 1.6, z + s * 1.41, xb - xa, 1.9, 0.02, 0x6f8a99); });
  const rg = new GB(), bl = xb - xa; roof(rg, -bl / 2, bl / 2, 0x5a6066, 1.55, y + 2.6, y + 3.1, 6); gb.add(rg.build(), M((xa + xb) / 2, 0, z, 0, PI / 2, 0), 0xffffff);
  [[99.2, 1], [108, 1], [117.5, -1]].forEach(([x, d]) => { const y1 = x < 100 ? 0 : H.plat; gb.rod([x, y - 0.3, z + d * 1.4], [x, y1 + 0.2, z + d * 11], 0.5, 0x8a8f96); for (let k = 1; k < 14; k++) { const f = k / 14; gb.box(x, lerp(y, y1, f) + 0.05, z + d * lerp(1.4, 11, f), 1.3, 0.06, 0.35, 0x9a9fa6); } gb.box(x, y / 2, z, 0.4, y, 0.4, G); });
  [xa, xb].forEach((x) => gb.box(x, y / 2, z, 0.5, y, 0.5, G));
  const m = new THREE.Mesh(gb.build(), MAT.lam); m.castShadow = ULTRA(); m.receiveShadow = true; C.castle.town.add(m);
}

/* things the old town put where the new railway runs: move them to the side */
function clearWay() {
  // the harbour signpost stood on what is now Harbour Station's platform; two avenue benches sat on the level crossing
  const moves = [[-96, -80, -88.4, -80, 0.05], [3.2, -140, 3.2, -153.5, 0.6], [-3.2, -140, -3.2, -153.5, 0.6]];
  const shift = (o, dx, dz) => { o.position.x += dx; o.position.z += dz; };
  const bb = new THREE.Box3(), cx = new THREE.Vector3();
  moves.forEach(([x, z, nx, nz, tol]) => {
    const dx = nx - x, dz = nz - z;
    C.castle.town.children.forEach((o) => { if (o.isInstancedMesh) return; let px = o.position.x, pz = o.position.z; if (!o.isGroup && o.geometry) { bb.setFromObject(o); bb.getCenter(cx); if (bb.max.x - bb.min.x > 6 || bb.max.z - bb.min.z > 6) return; px = cx.x; pz = cx.z; } if (Math.abs(px - x) < tol && Math.abs(pz - z) < (tol > 0.1 ? 1.3 : tol)) shift(o, dx, dz); });
    C.colliders.forEach((r) => { const rx = (r.x1 + r.x2) / 2, rz = (r.z1 + r.z2) / 2; if (Math.abs(rx - x) < Math.max(tol, 0.05) && Math.abs(rz - z) < (tol > 0.1 ? 1.3 : 0.05) && r.x2 - r.x1 < 4 && r.z2 - r.z1 < 4) { r.x1 += dx; r.x2 += dx; r.z1 += dz; r.z2 += dz; } });
  });
}

/* ════════════════════ THE TRAINS THEMSELVES ════════════════════ */
let WHEELS = null, SMOKE = null, GLOWP = null;
function buildTrains() {
  const mk = (sty) => ({ body: doorMat(MAT.paint), int: interiorMat() });
  const add = (o) => { const t = new Train(o); return t; };
  const circleStops = (T) => { const st = STN.filter((s) => s.line === 'circle').map((s) => s.stops.find((q) => q.T === T)); st.sort((a, b) => a.s - b.s); return st; };
  const mtStops = STN.filter((s) => s.line === 'mountain').map((s) => s.stops[0]).sort((a, b) => a.s - b.s);
  const emu = (sty, n, people) => { const m = mk(sty), cars = []; for (let k = 0; k < n; k++) { const cab = k === 0 || k === n - 1; const c = carriage(sty, cab ? 16 : 15.5, { cab: cab ? 'emu' : null, panto: k === 1 || n === 2 && k === 0, people }, m); if (k === n - 1 && n > 1) c.flip = true; cars.push(c); } return { cars, m }; };
  const placeAt = (T, frac) => T.L * frac;
  // Circle, outer track (clockwise): the Rose Line and the heritage steam train
  let o = emu(STY.rose, 3, 0.32); const rose = add({ T: NET.outer, cars: o.cars, mats: o.m, sty: STY.rose, kind: 'emu', pass: true, stops: circleStops(NET.outer), vmax: 12.5, acc: 0.85, dec: 0.95, dwellTime: 16, s: placeAt(NET.outer, 0.04) });
  const sm = mk(STY.heritage), loco = steamLoco(sm), tend = tender(sm), hc1 = carriage(STY.heritage, 13.5, { heritage: true, people: 0.4 }, sm), hc2 = carriage(STY.heritage, 13.5, { heritage: true, people: 0.4 }, sm);
  const steam = add({ T: NET.outer, cars: [loco, tend, hc1, hc2], mats: sm, sty: STY.heritage, kind: 'steam', pass: true, stops: circleStops(NET.outer), vmax: 9.5, acc: 0.5, dec: 0.8, dwellTime: 18, s: placeAt(NET.outer, 0.55) });
  // Circle, inner track (anticlockwise): the Ocean Line and the little Garden Line
  o = emu(STY.ocean, 3, 0.3); const ocean = add({ T: NET.inner, cars: o.cars, mats: o.m, sty: STY.ocean, kind: 'emu', pass: true, stops: circleStops(NET.inner), vmax: 12.5, acc: 0.85, dec: 0.95, dwellTime: 16, s: placeAt(NET.inner, 0.28) });
  o = emu(STY.garden, 2, 0.28); const garden = add({ T: NET.inner, cars: o.cars, mats: o.m, sty: STY.garden, kind: 'emu', pass: true, stops: circleStops(NET.inner), vmax: 12, acc: 0.9, dec: 1.0, dwellTime: 15, s: placeAt(NET.inner, 0.78) });
  // the Mountain Line: the express (waiting at Town Station) and a long freight in the tunnel
  const em = mk(STY.express), ex = [carriage(STY.express, 19, { cab: 'bullet', people: 0.3 }, em), carriage(STY.express, 17, { panto: true, people: 0.35 }, em), carriage(STY.express, 17, { people: 0.35 }, em), carriage(STY.express, 19, { cab: 'bullet', people: 0.3 }, em)]; ex[3].flip = true;
  const express = add({ T: NET.mountain, cars: ex, mats: em, sty: STY.express, kind: 'express', pass: true, stops: mtStops, vmax: 26, acc: 0.7, dec: 0.85, dwellTime: 22, s: 0 });
  express.s = express.stopTarget(mtStops[0]); express.state = 'dwell'; express.dwell = 14; express.dwellT = 2; express.doorSide = mtStops[0].side; express.doors = 1;
  const fm = mk({}), fsty = { line: 'Freight', em: '🚛' }, fr = [diesel(17, fm, { body: 0x2f6b4f, stripe: 0xf2c230, roof: 0x3a3d42 }), wagon('box', 14, fm), wagon('tank', 12, fm), wagon('tank', 12, fm), wagon('hopper', 11, fm), wagon('box', 14, fm), wagon('van', 12, fm), wagon('box', 14, fm)];
  const freight = add({ T: NET.mountain, cars: fr, mats: fm, sty: fsty, kind: 'freight', pass: false, stops: [], vmax: 18, acc: 0.32, dec: 0.6, dwellTime: 0, s: NET.mountain.sIn + 230 });
  TR.trains = { rose, steam, ocean, garden, express, freight };
  // who follows whom on each track
  [NET.outer, NET.inner, NET.mountain].forEach((T) => { prepLimits(T); T.trains.forEach((t) => { let best = null, bd = 1e9; T.trains.forEach((o2) => { if (o2 === t) return; const d = fwd(T, t.s, o2.s); if (d < bd) { bd = d; best = o2; } }); t.lead = best; }); });
  // start each train on its correct next stop
  TRAINS.forEach((t) => { if (!t.stops.length || t.state === 'dwell') return; let best = 0, bd = 1e9; t.stops.forEach((st, i) => { const d = fwd(t.T, t.s, t.stopTarget(st)); if (d < bd) { bd = d; best = i; } }); t.si = best; });
  // all the wheels in one instanced mesh
  let nW = 0; TRAINS.forEach((t) => t.cars.forEach((c) => { nW += c.wheels.length; })); PARKED.forEach((c) => { nW += c.wheels.length; });
  const wg = new GB(); wg.cyl(0, 0, 0, 1, 0.3, 0x2c2c2e, 0, 0, PI / 2, 18); wg.cyl(0, 0, 0, 0.82, 0.32, 0x3c3d40, 0, 0, PI / 2, 18); wg.cyl(0, 0, 0, 0.28, 0.42, 0x6a6d72, 0, 0, PI / 2, 10); wg.cyl(0, 0, 0, 1.07, 0.06, 0x232325, 0, 0, PI / 2, 18);
  WHEELS = new THREE.InstancedMesh(wg.build(), MAT.wheel, Math.max(1, nW)); WHEELS.frustumCulled = false; WHEELS.castShadow = false; C.castle.town.add(WHEELS);
  const wc = new THREE.Color(); for (let i = 0; i < nW; i++) WHEELS.setColorAt(i, wc.set(0xffffff));
  // steam: a soft cloud of smoke from the chimney
  const NS = 90, sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NS * 3), 3)); sg.setAttribute('aSize', new THREE.Float32BufferAttribute(new Float32Array(NS), 1)); sg.setAttribute('aAlpha', new THREE.Float32BufferAttribute(new Float32Array(NS), 1)); sg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(NS * 3).fill(1), 3));
  SMOKE = new THREE.Points(sg, fxMat(puffTex(), THREE.NormalBlending)); SMOKE.frustumCulled = false; SMOKE.userData.p = Array.from({ length: NS }, () => ({ life: 0 })); SMOKE.userData.i = 0; C.castle.town.add(SMOKE);
  // glowing headlights, tail lights, lamps and signals at night
  const NG = 160, gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(NG * 3), 3)); gg.setAttribute('aSize', new THREE.Float32BufferAttribute(new Float32Array(NG), 1)); gg.setAttribute('aAlpha', new THREE.Float32BufferAttribute(new Float32Array(NG), 1)); gg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(NG * 3), 3));
  GLOWP = new THREE.Points(gg, fxMat(glowTex(), THREE.AdditiveBlending)); GLOWP.frustumCulled = false; GLOWP.renderOrder = 5; C.castle.town.add(GLOWP);
  // announcements for whoever is riding
  TRAINS.forEach((t) => {
    t.onArrive = (tr) => { if (RIDE.train === tr) { const st = tr.atStation(); AUD.chime([784, 659]); C.toast(st.st.emoji + '  ' + st.st.name + (st.noAlight ? '' : ' · tap “Get off” to leave, or stay on to ride round'), 3800); } if (tr.pass && AUD.near(tr) < 60) AUD.chime([784, 659]); };
    t.onDepart = (tr) => { if (AUD.near(tr) < 140 || RIDE.train === tr) AUD.horn(tr, tr.kind === 'steam' ? 1.1 : 0.5); if (RIDE.train === tr) { const ns = tr.nextStop(); AUD.chime([659, 784, 988]); C.toast('🔔  The next stop is ' + ns.st.name, 3200); tr.ann = 0; } };
  });
}
function fxMat(tex, blend) {
  return new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, uScale: { value: 400 } }, transparent: true, depthWrite: false, blending: blend, vertexColors: true,
    vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nattribute float aSize;\nattribute float aAlpha;\nuniform float uScale;\nvarying float vA;\nvarying vec3 vC;\nvoid main(){ vA = aAlpha; vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale / max(0.5, -mv.z); gl_Position = projectionMatrix * mv;\n#include <logdepthbuf_vertex>\n}',
    fragmentShader: '#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform sampler2D map;\nvarying float vA;\nvarying vec3 vC;\nvoid main(){\n#include <logdepthbuf_fragment>\nvec4 t = texture2D(map, gl_PointCoord); if (t.a * vA < 0.004) discard; gl_FragColor = vec4(vC, t.a * vA);\n}',
  });
}

/* ════════════════════ EVERY FRAME ════════════════════ */
let tAcc = 0, slowAcc = 0, boardAcc = 0;
function frame(dt) {
  dt = Math.min(dt, 0.1); tAcc += dt; const t = tAcc, cam = C.camera.position, night = nightK(), out = C.castle.town.visible;
  TRAINS.forEach((tr) => tr.step(dt));
  if (!out && !RIDE.train) return;
  // place every car, its wheels, rods and lights
  let wi = 0; const wm = WHEELS, M4 = frame.m || (frame.m = new THREE.Matrix4()), L4 = frame.l || (frame.l = new THREE.Matrix4()), q = frame.q || (frame.q = new THREE.Quaternion()), X = frame.x || (frame.x = new THREE.Vector3(1, 0, 0)), pv = frame.p || (frame.p = new THREE.Vector3()), sv = frame.s || (frame.s = new THREE.Vector3()), wc = frame.c || (frame.c = new THREE.Color());
  const gl = GLOWP.geometry.attributes, gp = gl.position.array, gs = gl.aSize.array, ga = gl.aAlpha.array, gcol = gl.color.array; let gi = 0;
  const glow = (x, y, z, size, a, r, g, b) => { if (gi >= gs.length) return; gp[gi * 3] = x; gp[gi * 3 + 1] = y; gp[gi * 3 + 2] = z; gs[gi] = size; ga[gi] = a; gcol[gi * 3] = r; gcol[gi * 3 + 1] = g; gcol[gi * 3 + 2] = b; gi++; };
  const lightsOn = 0.25 + 0.75 * night;
  TRAINS.forEach((tr) => {
    const riding = RIDE.train === tr;
    tr.cars.forEach((car, ci) => {
      placeCar(tr, car, t); const d = Math.hypot(car.g.position.x - cam.x, car.g.position.z - cam.z);
      const hiddenNow = tr.T.sIn && (() => { const sc = tr.s - car.back; const u = ((sc % tr.T.L) + tr.T.L) % tr.T.L; return u > tr.T.sIn + car.len / 2 + 2; })();
      car.g.visible = d < 900 && (riding || !hiddenNow); if (car.mesh.int) car.mesh.int.visible = riding || d < 75; if (car.mesh.glass) car.mesh.glass.visible = riding || d < 320;
      if (!car.g.visible) return;
      if (d < 260 || riding) car.wheels.forEach((w) => { const ang = car.dist / w[3]; q.setFromAxisAngle(X, ang); L4.compose(pv.set(w[0], w[1], w[2]), q, sv.set(w[3], w[3], w[3])); M4.multiplyMatrices(car.g.matrixWorld, L4); wm.setMatrixAt(wi, M4); wm.setColorAt(wi, wc.set(w[4] ? 0xa83a3a : 0xffffff)); wi++; });
      if (car.rods && d < 160) car.rods.forEach((r) => { const ang = car.dist / 0.78 + r.ph, rc = 0.32, cy = Math.sin(ang) * rc, cz = Math.cos(ang) * rc; r.side.position.set(r.s * 0.9, H.rail + 0.78 + cy, 0.35 + cz); const ch = [r.s * 0.95, H.rail + 0.95, 2.85 + cz * 0.98], pin = [r.s * 0.95, H.rail + 0.78 + cy, 0.35 + cz]; r.main.position.set(ch[0], (ch[1] + pin[1]) / 2, (ch[2] + pin[2]) / 2); r.main.rotation.set(Math.atan2(-(ch[1] - pin[1]), ch[2] - pin[2]), 0, 0); r.main.scale.z = Math.hypot(ch[1] - pin[1], ch[2] - pin[2]); });
      // head and tail lights: white at the front of the train, red at the back
      const front = ci === 0, back = ci === tr.cars.length - 1;
      if ((front || back) && d < 700) { const list = front ? car.head : car.tail; if (list) list.forEach((p) => { car.g.localToWorld(pv.set(p[0], p[1], p[2])); if (front) glow(pv.x, pv.y, pv.z, 0.9 + 1.2 * night, 0.2 + 0.7 * night, 1, 0.95, 0.82); else glow(pv.x, pv.y, pv.z, 0.6 + 0.6 * night, 0.2 + 0.65 * night, 1, 0.15, 0.1); }); }
      if (car.mesh.int) { const m = car.mesh.int.material, tun = tr.tunnel || (tr.T.sIn && tr.s > tr.T.sIn + 6), k = Math.max(night, tun ? 1 : 0); m.emissive.setRGB(0.14 + 0.24 * k, 0.135 + 0.22 * k, 0.12 + 0.16 * k); m.color.setScalar(tun ? 0.62 : lerp(0.86, 0.7, night)); }
    });
    if (tr.mats && tr.mats.body && tr.mats.body.userData.door) { const u = tr.mats.body.userData.door, sd = tr.doorSide; u.uOpenL.value = sd > 0 ? tr.doors : 0; u.uOpenR.value = sd < 0 ? tr.doors : 0; }
  });
  // cars facing backwards in the train open the opposite side: give them their own sense of left and right
  PARKED.forEach((car) => { const d = Math.hypot(car.g.position.x - cam.x, car.g.position.z - cam.z); car.g.visible = d < 700; if (car.mesh.int) car.mesh.int.visible = d < 60; if (d < 220) car.wheels.forEach((w) => { L4.compose(pv.set(w[0], w[1], w[2]), q.set(0, 0, 0, 1), sv.set(w[3], w[3], w[3])); M4.multiplyMatrices(car.g.matrixWorld, L4); wm.setMatrixAt(wi, M4); wm.setColorAt(wi, wc.set(0xffffff)); wi++; }); });
  wm.count = wi; wm.instanceMatrix.needsUpdate = true; if (wm.instanceColor) wm.instanceColor.needsUpdate = true;
  MAT.lights.color.setScalar(lightsOn * 0.55 + 0.5); MAT.glass.opacity = lerp(0.52, 0.26, night);
  // steam
  const st = TR.trains.steam, loco = st.cars[0], sp = SMOKE.userData.p, sa = SMOKE.geometry.attributes;
  if (loco.g.visible && Math.hypot(loco.g.position.x - cam.x, loco.g.position.z - cam.z) < 300) {
    const rate = 4 + st.v * 3.2 + (st.state === 'dwell' ? 2 : 0); SMOKE.userData.acc = (SMOKE.userData.acc || 0) + rate * dt;
    while (SMOKE.userData.acc > 1) { SMOKE.userData.acc -= 1; const p = sp[SMOKE.userData.i++ % sp.length]; loco.g.localToWorld(pv.set(0, 4.35, 4.3)); p.x = pv.x; p.y = pv.y; p.z = pv.z; const f = Math.sin(loco.h), g2 = Math.cos(loco.h); p.vx = -f * st.v * 0.35 + RR(-0.3, 0.3); p.vz = -g2 * st.v * 0.35 + RR(-0.3, 0.3); p.vy = 1.6 + RR(0, 0.8) + st.v * 0.05; p.life = 1; p.max = RR(3.5, 5.5); p.s0 = RR(1.0, 1.6); p.g = RR(0.78, 0.95); }
    const chuff = st.v > 0.4 ? Math.floor(loco.dist / (PI * 0.78 / 2)) : -1; if (chuff !== loco.lastChuff && chuff >= 0) { loco.lastChuff = chuff; const dd = RIDE.train === st ? 20 : Math.hypot(loco.g.position.x - cam.x, loco.g.position.z - cam.z); if (dd < 110) AUD.noise(0.16, 900, 1.2, 0.05 * (1 - dd / 110)); }
  }
  const pa = sa.position.array, ps = sa.aSize.array, pal = sa.aAlpha.array, pc = sa.color.array;
  sp.forEach((p, i) => { if (p.life > 0) { p.life -= dt / p.max; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy *= 1 - dt * 0.25; const W = window.TownWind, wk = dt * 0.4; p.vx += ((W ? W.x * 0.8 : 0) - p.vx) * wk; p.vz += ((W ? W.z * 0.8 : 0) - p.vz) * wk; } const k = Math.max(0, p.life); pa[i * 3] = p.x || 0; pa[i * 3 + 1] = p.y || -50; pa[i * 3 + 2] = p.z || 0; ps[i] = (p.s0 || 1) * (1 + (1 - k) * 4.5); pal[i] = k > 0 ? Math.min(1, k * 1.6) * 0.75 : 0; const c = (p.g || 0.9) * lerp(1, 0.45, night); pc[i * 3] = c; pc[i * 3 + 1] = c; pc[i * 3 + 2] = c * 1.02; });
  sa.position.needsUpdate = sa.aSize.needsUpdate = sa.aAlpha.needsUpdate = sa.color.needsUpdate = true;
  // level crossing: barriers come down and lights flash while a Circle train is near
  (DYN.xings || []).forEach((X2) => { const XING = X2.X;
    let busy = false; [NET.outer, NET.inner].forEach((T) => T.trains.forEach((tr) => { const tmp = {}; for (let d = -10; d <= tr.len + 10; d += 8) { tAt(T, tr.s - tr.len + d, tmp); if (Math.hypot(tmp.x - XING.x, tmp.z - XING.z) < 9) busy = true; } const dHead = fwd(T, tr.s, XING.s[T.name]); if (dHead < 70 && tr.v > 0.5) busy = true; }));
    X2.k = clamp(X2.k + (busy ? dt / 3.5 : -dt / 4), 0, 1); const ang = smooth(0.25, 1, X2.k) * (PI / 2 - 0.08);
    X2.arms.forEach((a) => { a.piv.rotation.set(0, 0, -a.sx * (PI / 2 - 0.08 - ang)); });
    const flash = X2.k > 0.02 ? Math.floor(t * 2.2) % 2 : -1, c2 = frame.c2 || (frame.c2 = new THREE.Color());
    X2.lamps.forEach((l, i) => { const on = flash === l[3]; X2.lm.setColorAt(i, c2.set(on ? 0xff2a1a : 0x3a0806)); if (on) glow(l[0] + XING.x, l[1], l[2], 0.9 + night, 0.8, 1, 0.2, 0.1); }); X2.lm.instanceColor.needsUpdate = true;
    if (flash >= 0 && Math.floor(t * 4.4) !== X2.bell) { X2.bell = Math.floor(t * 4.4); const dd = Math.hypot(cam.x - XING.x, cam.z - XING.z); if (dd < 70) AUD.tone(1480, 0.08, 0.03 * (1 - dd / 70), 'triangle'); }
    XING.busy = X2.k > 0.3; XING.warn = X2.k > 0.02;
    // townsfolk on the avenue wait at the barriers instead of walking through a train
    if (X2.k > 0.05 && C.TOWN.npcs) C.TOWN.npcs.forEach((n) => {
      const a = n.av; if (!a || Math.abs(a.position.x - XING.x) > XING.hw + 1) return; const z = a.position.z, lo = XING.z1 - 1.6, hi = XING.z2 + 1.6;
      const side = z < (XING.z1 + XING.z2) / 2 ? lo : hi; if (z > lo && z < hi) a.position.z = side;
      if (n.tz != null && ((side === lo && n.tz > lo) || (side === hi && n.tz < hi))) { n.tz = side + (side === lo ? -0.5 : 0.5); }
    });
  });
  // station lamps
  if (night > 0.05) STN.forEach((s) => s.lamps.forEach((l) => { const [x, z] = toWorld(s, l[0], l[2]); if (Math.hypot(x - cam.x, z - cam.z) < 400) glow(x, l[1], z, 2.2, 0.6 * night, 1, 0.9, 0.7); }));
  for (let i = gi; i < gs.length; i++) ga[i] = 0;
  gl.position.needsUpdate = gl.aSize.needsUpdate = gl.aAlpha.needsUpdate = gl.color.needsUpdate = true;
  const sc = C.renderer.domElement.height / (2 * Math.tan(C.camera.fov * PI / 360)); SMOKE.material.uniforms.uScale.value = sc; GLOWP.material.uniforms.uScale.value = sc;
  // sounds of the rails
  let lvl = 0; if (RIDE.train) { lvl = 0.012 + 0.05 * Math.min(1, RIDE.train.v / 14); RIDE.clack += RIDE.train.v * dt; if (RIDE.clack > 18) { RIDE.clack = 0; AUD.noise(0.07, 1400, 1.5, 0.02 + 0.03 * Math.min(1, RIDE.train.v / 14)); AUD.noise(0.07, 1300, 1.5, 0.018, 0.13); } }
  else TRAINS.forEach((tr) => { if (tr.v < 0.5) return; const d = AUD.near(tr); if (d < 70) lvl = Math.max(lvl, 0.07 * (1 - d / 70) * Math.min(1, tr.v / 12)); });
  if (lvl > 0 || AUD.rn) AUD.rumble(lvl);
  placeRider();
  slowAcc += dt; if (slowAcc > 0.5) { slowAcc = 0; slow(); }
  if (RIDE.train && C.ride && C.ride.rail) { const tr = RIDE.train, st2 = tr.atStation(); C.ride.exitLabel = st2 && !st2.noAlight ? '🚪  Get off at ' + st2.st.name : '🚪  Doors closed'; }
}
let boardT = 0;
function slow() {
  const cam = C.camera.position;
  STN.forEach((s) => { const near = Math.hypot(s.cx - cam.x, s.cz - cam.z) < 140; s.boardMesh.visible = near; if (near && s.clock) drawClock(s); if (near && performance.now() - s.board.t > 1800) { s.board.t = performance.now(); drawBoard(s); } });
  updChip();
  if (RIDE.train) { const tr = RIDE.train, ns = tr.nextStop(); if (ns && tr.state === 'run') { const d = fwd(tr.T, tr.s, tr.stopTarget(ns)); if (d < 160 && tr.ann !== ns) { tr.ann = ns; const sd = ns.side * (RIDE.car.flip ? -1 : 1) * (RIDE.seat.f > 0 ? 1 : -1); AUD.chime([988, 784]); C.toast('🔔  Arriving at ' + ns.st.name + ' · doors on the ' + (sd > 0 ? 'left' : 'right'), 3400); } }
    if (tr.T.sIn) { const inT = tr.s > tr.T.sIn + 10 && tr.s < tr.T.L - 5; if (inT !== RIDE.inTunnel) { RIDE.inTunnel = inT; C.toast(inT ? '⛰  Into the mountain tunnel…' : '☀️  Out into the hills again', 2600); } } }
  // trains are solid when you are walking about near them
  colliderPool();
}
const POOL = [];
function colliderPool() {
  if (!POOL.length) for (let i = 0; i < 24; i++) { const r = { x1: 0, x2: 0, z1: 0, z2: 0, on: false, fl: -1, soft: true }; POOL.push(r); C.colliders.push(r); }
  let k = 0; const p = C.player;
  if (!RIDE.train && p.out) TRAINS.forEach((tr) => tr.cars.forEach((car) => {
    if (k >= POOL.length || !car.g.visible) return; const x = car.g.position.x, z = car.g.position.z; if (Math.hypot(x - p.x, z - p.z) > car.len / 2 + 12) return;
    const h = car.h, fx = Math.sin(h), fz = Math.cos(h); for (let j = -1; j <= 1 && k < POOL.length; j++) { const cx = x + fx * j * car.len / 3, cz = z + fz * j * car.len / 3, hl = car.len / 6 + 0.1, ex = Math.abs(fx) * hl + Math.abs(fz) * 1.45, ez = Math.abs(fz) * hl + Math.abs(fx) * 1.45; const r = POOL[k++]; r.x1 = cx - ex; r.x2 = cx + ex; r.z1 = cz - ez; r.z2 = cz + ez; r.on = true; }
  }));
  for (; k < POOL.length; k++) POOL[k].on = false;
}
/* the boarding prompt: on a platform with a train in */
function candidate() {
  if (C.ride || !C.player.out || C.KIT.inShop) return null; const p = C.player;
  let best = null, bd = 7;
  TRAINS.forEach((tr) => {
    if (!tr.pass) return; const st = tr.atStation(); if (!st || tr.doors < 0.5) return;
    tr.cars.forEach((car) => { if (!car.pass || !car.seats.length) return; car.doors.forEach((dz) => { const v = car.g.localToWorld(new THREE.Vector3(0, 0, dz)), d = Math.hypot(v.x - p.x, v.z - p.z); if (d < bd) { bd = d; best = { tr, car, st }; } }); });
  });
  if (!best) return null; const ns = best.tr.stops[(best.tr.si + 1) % best.tr.stops.length];
  return { label: '🚆  Board the ' + best.tr.sty.line + ' → ' + ns.st.name, run: () => board(best.tr, best.car) };
}
/* where you stand: up on the platforms, up the ramps, on the ballast */
TR.xings = XINGS;
TR.groundY = (x, z) => {
  if (!STN.length || (C.KIT && C.KIT.inShop) || (window.__town && __town.Home && __town.Home.inside)) return 0;
  for (let i = 0; i < STN.length; i++) {
    const st = STN[i], dx = x - st.cx, dz = z - st.cz, u = dx * st.ax + dz * st.az, w = dx * st.nx + dz * st.nz;
    if (Math.abs(u) > st.pl / 2 + 9.5 || Math.abs(w) > st.pw / 2 + 0.3) continue;
    if (Math.abs(w) <= st.pw / 2 && Math.abs(u) <= st.pl / 2) return H.plat;
    const ru = Math.abs(u) - st.pl / 2; if (ru > 0 && ru < 9 && Math.abs(w) <= 1.5) return H.plat * (1 - ru / 9);
  }
  for (const X of XINGS) if (X.z1 != null && Math.abs(x - X.x) < X.hw + 0.5 && z > X.z1 - 1.8 && z < X.z2 + 1.8) { const e = Math.max(0, Math.max(X.z1 - z, z - X.z2)); return 0.5 * (1 - e / 1.8); }
  const d = distF(x, z); return d < 1.9 ? 0.3 : d < 2.6 ? 0.3 * (2.6 - d) / 0.7 : 0;
};

/* ════════════════════ the seat-view camera and dragging to look around ════════════════════ */
function hookCamera() {
  const r = C.renderer, orig = r.render, cv = r.domElement, inTunnel = () => { const t = RIDE.train, T = t.T, i = Math.floor(tIdx(T, t.s - RIDE.car.back)); return !!T.hid[i]; };   // from outside there is nothing to see in a tunnel, so you look out of your window until it ends
  r.render = function (scene, camera) {
    if (scene === C.scene && camera === C.camera && r.getRenderTarget() === null && RIDE.train && (RIDE.view === 'seat' || inTunnel()) && C.ride && C.ride.rail) {
      try {
        const car = RIDE.car, s = RIDE.seat, v = hookCamera.v || (hookCamera.v = new THREE.Vector3()), tr = RIDE.train;
        car.g.localToWorld(v.set(s.x * 0.7, H.floor + 1.2 + Math.sin(tAcc * 9) * 0.004 * Math.min(1, tr.v / 10), s.z + s.f * 0.05));
        const yaw = carYaw(car) + (s.f > 0 ? 0 : PI) + RIDE.yaw, pit = RIDE.pitch; camera.position.copy(v);
        camera.lookAt(v.x + Math.sin(yaw) * Math.cos(pit), v.y + Math.sin(pit), v.z + Math.cos(yaw) * Math.cos(pit));
        if (C.me3d) C.me3d.visible = false;
      } catch (e) {}
    } else if (RIDE.train && RIDE.view === 'out' && scene === C.scene && camera === C.camera && r.getRenderTarget() === null) {
      if (C.me3d) C.me3d.visible = true; try { const g = RIDE.car.g, tr = RIDE.train; if (window.TownChase) window.TownChase(camera, RIDE.ch || (RIDE.ch = {}), { x: g.position.x, y: g.position.y + 2.2, z: g.position.z, h: RIDE.car.h != null ? RIDE.car.h : carYaw(RIDE.car), d: 27, high: false }, RIDE.oy, RIDE.op); } catch (e) {}
    }
    return orig.call(this, scene, camera);
  };
  let last = null;
  cv.addEventListener('pointerdown', (e) => { if (RIDE.train) last = [e.clientX, e.clientY]; });
  window.addEventListener('pointermove', (e) => { if (!last || !RIDE.train) return; if (RIDE.view === 'out') { RIDE.oy -= (e.clientX - last[0]) * 0.0055; RIDE.op = clamp(RIDE.op - (e.clientY - last[1]) * 0.004, -0.9, 0.6); last = [e.clientX, e.clientY]; return; } RIDE.yaw -= (e.clientX - last[0]) * 0.0055; RIDE.pitch = clamp(RIDE.pitch - (e.clientY - last[1]) * 0.004, -0.7, 0.6); last = [e.clientX, e.clientY]; });
  window.addEventListener('pointerup', () => { last = null; }); window.addEventListener('pointercancel', () => { last = null; });
}

/* ════════════════════ the network map and timetable ════════════════════ */
function openMap() {
  const sheet = C.mk('div', 'sheet glass'); sheet.append(C.mk('h2', '', '🚆  Trains & stations'));
  sheet.append(C.mk('p', 'sub', 'Walk onto any platform when a train is in and board. You get a seat by the window. Drag to look around while you ride.'));
  const cv = document.createElement('canvas'), W = 560, Hh = 520; cv.width = W * 2; cv.height = Hh * 2; cv.style.cssText = 'width:100%;max-width:560px;aspect-ratio:560/520;border-radius:14px;background:#eef3ea;display:block;margin:6px auto 10px';
  const g = cv.getContext('2d'), x0 = -125, x1 = 240, z0 = -360, z1 = 150, k = Math.min(W * 2 / (x1 - x0), Hh * 2 / (z1 - z0)), P = (x, z) => [(x - x0) * k, (z - z0) * k];
  const draw = () => {
    g.clearRect(0, 0, cv.width, cv.height); g.fillStyle = '#9fd0ea'; const [sx] = P(-112.4, 0); g.fillRect(0, 0, sx, cv.height); g.fillStyle = '#c9b48a'; g.fillRect(...P(-18, -20), 36 * k, 128 * k);
    g.lineCap = 'round'; g.lineJoin = 'round';
    const line = (T, col, w, dash) => { g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); for (let i = T.vis[0]; i <= T.vis[1]; i += 6) { const q = T.closed ? i % T.n : i, [a, b] = P(T.x[q], T.z[q]); i === T.vis[0] ? g.moveTo(a, b) : g.lineTo(a, b); } if (T.closed && T.vis[1] >= T.n - 1) g.closePath(); g.stroke(); g.setLineDash([]); };
    NET.extra.forEach((T) => line(T, '#8a8f96', 3)); line(NET.mountain, '#cf2a37', 7); line(NET.outer, '#b92d46', 6); line(NET.inner, '#1f5fae', 6);
    const [px, pz] = P(125, PORTAL); g.fillStyle = '#5a544c'; g.fillRect(px - 24, pz - 10, 48, 12); g.fillStyle = '#333'; g.font = '600 22px system-ui'; g.fillText('⛰ tunnel', px - 46, pz - 18);
    STN.forEach((s) => { const [a, b] = P(s.cx, s.cz); g.fillStyle = '#fff'; g.strokeStyle = '#222'; g.lineWidth = 3; g.beginPath(); g.arc(a, b, 11, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#222'; g.font = '600 21px system-ui,"Segoe UI Emoji"'; g.fillText(s.emoji + ' ' + s.name, a + 15, b + 7); });
    TRAINS.forEach((tr) => { if (tr.tunnel) return; const tmp = {}; tAt(tr.T, tr.s - tr.len / 2, tmp); const [a, b] = P(tmp.x, tmp.z); g.font = '30px "Segoe UI Emoji",system-ui'; g.fillText(tr.kind === 'steam' ? '🚂' : tr.kind === 'freight' ? '🚛' : tr.kind === 'express' ? '🚄' : '🚆', a - 15, b + 10); });
    const [ma, mb] = P(C.player.x, C.player.z); g.fillStyle = '#e0457b'; g.beginPath(); g.arc(ma, mb, 9, 0, 7); g.fill();
  };
  draw(); const iv = setInterval(() => { if (!document.body.contains(cv)) { clearInterval(iv); return; } draw(); }, 1000); sheet.append(cv);
  const lines = C.mk('p', 'sub', '🌹 Rose Line & 🚂 Heritage Steam run clockwise round the Circle · 🌊 Ocean Line & 🌷 Garden Line run the other way · 🚄 the Mountain Express runs from Town Station past the Fairground and through the tunnel in the hills · 🚛 freight trains share its tracks.'); sheet.append(lines);
  const row = C.mk('div', 'srow'); STN.filter((s) => s.id !== 'mtown').forEach((s) => row.append(C.btn(s.emoji + '  ' + s.name, () => { C.closeOverlay(); goStation(s); }, 'pbtn ghost'))); sheet.append(row);
  sheet.append(C.btn('Done', C.closeOverlay, 'pbtn')); C.openOverlay(sheet);
}
function goStation(s) {
  if (C.ride) C.endRide(); const [x, z] = toWorld(s, 0, s.pl / 2 + 11); const p = C.player; if (C.KIT.inShop) try { C.kitLeave(); } catch (e) {}
  p.x = x; p.z = z; p.y = 0; p.fl = 0; p.heading = Math.atan2(s.cx - x, s.cz - z); C.collide(p); C.camGoal = { yaw: p.heading + PI, dist: 6, pitch: 0.22 }; C.toast(s.emoji + '  ' + s.name, 2000);
}

/* ════════════════════ START ════════════════════ */
TR.init = async function (api) {
  C = api; THREE = api.THREE; if (!TR.active()) return;
  BOX = new THREE.BoxGeometry(1, 1, 1); IDM = new THREE.Matrix4(); _v = new THREE.Vector3(); _c = new THREE.Color(); _nm = new THREE.Matrix3(); _p = new THREE.Vector3(); _q = new THREE.Quaternion(); _e = new THREE.Euler(); _s = new THREE.Vector3();
  seed = 9091; const step = (name, fn) => { try { fn(); } catch (e) { console.warn('[rail] ' + name, e); } };
  const before = new Set(C.castle.town.children);
  step('clear', clearWay);
  step('mats', makeMats);
  step('tracks', buildTracks);
  step('stations', buildStations);
  step('tunnel', buildTunnel);
  step('crossing', buildCrossing);
  step('depot', () => buildDepot());
  step('footbridge', buildFootbridge);
  step('trains', buildTrains);
  if (!TRAINS.length) return;
  TR.own = C.castle.town.children.filter((c) => !before.has(c));
  hookCamera();
  C.frameHooks.push((dt) => { try { frame(dt); } catch (e) { if (!TR._e) { TR._e = 1; console.warn('[rail] frame', e); } } });
  C.candidateHooks.push(() => { try { return candidate(); } catch (e) { return null; } });
  C.menuExtras.push(() => ({ label: '🚆  Trains & stations', run: openMap }));
  // the minimap shows the new Circle Line and the Mountain Line
  try {
    Object.assign(C.LOOP, { W: LP.W, E: LP.E, N: LP.N, S: LP.S, R: LP.R });
    const MP = window.TownPlus && TownPlus.Map; if (MP && MP.build) { MP.build(); const g = MP.base.getContext('2d'); g.strokeStyle = '#a0303a'; g.lineWidth = 3; g.setLineDash([]); g.beginPath(); const T = NET.mountain; for (let i = 0; i <= T.vis[1]; i += 4) { const [a, b] = MP.w2m(T.x[i], T.z[i]); i ? g.lineTo(a, b) : g.moveTo(a, b); } g.stroke(); g.strokeStyle = '#8a8f96'; g.lineWidth = 1.5; NET.extra.forEach((t) => { g.beginPath(); for (let i = 0; i < t.n; i += 4) { const [a, b] = MP.w2m(t.x[i], t.z[i]); i ? g.lineTo(a, b) : g.moveTo(a, b); } g.stroke(); }); }
  } catch (e) { console.warn('[rail] map', e); }
  // a spot in the menu's list of places
  try { const T = C.TELE; let at = -1; T.forEach((t, j) => { if (t.grp === 'Outside') at = j; }); const s = STN.find((q) => q.id === 'town'); if (at >= 0 && s) { const [x, z] = toWorld(s, 0, -(s.pl / 2 + 11)); T.splice(at + 1, 0, { id: 'tr_station', grp: 'Outside', label: '🚉  Town Station', x, z, yaw: 0, fl: 0 }); } } catch (e) {}
  TR.sim = (sec) => { for (let t = 0; t < sec; t += 0.05) TRAINS.forEach((tr) => tr.step(0.05)); };
  window.__rail = TR; TR.DYN = DYN; TR.RIDE = RIDE; TR.STN = STN; TR.TRAINS = TRAINS;
};
})();
