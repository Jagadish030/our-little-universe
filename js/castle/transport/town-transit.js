/* town-transit.js — getting about: the Airport Express on a viaduct across the bay (with dolphins),
   later the tram, the cable car and the heli taxi. Needs town-south (TownSouth.lib) and town-places. */
(function () {
'use strict';
const TT = window.TownTransit = {};
let C = null, THREE = null, S = null, LB = null, PL = null, G = null;
const PI = Math.PI, R = Math.random, RR = (a, b) => a + R() * (b - a), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const active = () => !!(window.TownRail && TownRail.active && TownRail.active());
const now = () => Date.now() / 1000 + (TT._ff || 0);
const camNear = (x, z, r) => { const c = C.camera.position; return (c.x - x) * (c.x - x) + (c.z - z) * (c.z - z) < r * r; };

/* ── a path of straights joined by 90° arcs, with lookups by distance ── */
function makePath(raw, rad) {
  const out = [], add = (x, z) => { const l = out[out.length - 1]; if (!l || Math.hypot(l[0] - x, l[1] - z) > 0.05) out.push([x, z]); };
  const line = (a, b) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 2)); for (let i = 0; i <= n; i++) add(lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n)); };
  const unit = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  let cur = raw[0];
  for (let i = 1; i < raw.length - 1; i++) {
    const p1 = raw[i], u1 = unit(raw[i - 1], p1), u2 = unit(p1, raw[i + 1]), A = [p1[0] - u1[0] * rad, p1[1] - u1[1] * rad], c = [A[0] + u2[0] * rad, A[1] + u2[1] * rad];
    line(cur, A); const n = Math.ceil(rad * PI / 2 / 1.5);
    for (let k = 1; k <= n; k++) { const t = k / n * PI / 2; add(c[0] - u2[0] * rad * Math.cos(t) + u1[0] * rad * Math.sin(t), c[1] - u2[1] * rad * Math.cos(t) + u1[1] * rad * Math.sin(t)); }
    cur = [p1[0] + u2[0] * rad, p1[1] + u2[1] * rad];
  }
  line(cur, raw[raw.length - 1]);
  const cum = [0]; for (let i = 1; i < out.length; i++) cum.push(cum[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
  const P = { pts: out, cum, len: cum[cum.length - 1] }, hv = out.map((p, i) => { const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)]; return Math.atan2(b[0] - a[0], b[1] - a[1]); });   // the direction at every point, blended in between, so nothing steps round a bend
  // o.x/o.z the point, o.hx/o.hz the unit direction, o.h the heading (sin h → x), o.nx/o.nz the left-hand side
  P.at = (s, o) => { o = o || {}; s = clamp(s, 0, P.len); let lo = 0, hi = cum.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (cum[m] <= s) lo = m; else hi = m; } const a = out[lo], b = out[hi], seg = (cum[hi] - cum[lo]) || 1, t = (s - cum[lo]) / seg; o.x = lerp(a[0], b[0], t); o.z = lerp(a[1], b[1], t); const dh = hv[hi] - hv[lo]; o.h = hv[lo] + Math.atan2(Math.sin(dh), Math.cos(dh)) * t; o.hx = Math.sin(o.h); o.hz = Math.cos(o.h); o.nx = o.hz; o.nz = -o.hx; return o; };
  return P;
}
/* sweep a cross-section of flat faces [o0, y0, o1, y1] (o = offset to the left) along the path. Faces point to the
   left of their direction of travel: up for a left-going face, out for a downward face on the left side */
function sweep(P, s0, s1, segs, o) {
  o = o || {}; const step = o.step || 2, ss = []; for (let s = s0; s < s1 - 0.01; s += step) ss.push(s); ss.push(s1);
  const pos = [], uv = [], idx = [], q = {};
  segs.forEach(([a, ya, b, yb]) => {
    const base = pos.length / 3, sl = Math.hypot(b - a, yb - ya);
    ss.forEach((s) => { P.at(s, q); pos.push(q.x + q.nx * a, ya, q.z + q.nz * a, q.x + q.nx * b, yb, q.z + q.nz * b); uv.push(s / (o.tu || 4), 0, s / (o.tu || 4), sl / (o.tv || 4)); });
    for (let i = 0; i < ss.length - 1; i++) { const k = base + i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function canvasTex(w, h, draw, rep) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } t.anisotropy = 4; return t; }
function noise(g, W, H, base, amt, n) { g.fillStyle = base; g.fillRect(0, 0, W, H); for (let i = 0; i < n; i++) { const v = (R() - 0.5) * amt * 255; g.fillStyle = 'rgba(' + (v > 0 ? '255,255,255,' : '0,0,0,') + Math.abs(v / 255) + ')'; g.fillRect(R() * W, R() * H, 1 + R() * 2, 1 + R() * 2); } }

/* ════════════════════ THE AIRPORT EXPRESS ════════════════════ */
const YD = 14.4, YR = YD + 0.62, PY = YR + 1.1;                  // deck top, rail top, platform and train floor
const TRK = 3.4, CAR_L = 23, NOSE = 4.6;                          // track offset from the centre line, car length, nose length
const EXP = { trains: [], stations: [], night: [], up: null, hidden: [] };
const STN = [
  { id: 'town', name: 'Harbour', long: 'Harbour · Airport Express', x: -110, z0: -32.4, z1: -102, exit: [-110, -30.4, 0], exitLabel: '🛗  Lift down to the beach', upLabel: '🛗  Lift up to the Airport Express ✈' },
  { id: 'air', name: 'Seaside International', long: 'Seaside International ✈', x: -345, z0: -462, z1: -532, exit: [-362.5, -464, -PI / 2], exitLabel: '🛗  Lift down to the terminal', upLabel: '🛗  Lift up to the Airport Express 🚆' },
];
const inPlat = (st, x, z, m) => { m = m || 0; return x > st.x - 1.95 - m && x < st.x + 1.95 + m && z < st.z0 + m && z > st.z1 - m; };

function buildViaduct() {
  const P = EXP.P = makePath([[-110, -28], [-110, -170], [-345, -170], [-345, -544]], 45);
  EXP.sTown = 38; EXP.sAir = P.len - 39; EXP.t0 = 10; EXP.t1 = P.len - 8;   // where trains stop, where the rails end
  const L = P.len;
  // concrete: deck, cantilevers, a trapezoid box girder and the parapets
  const conc = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (g, W, H) => { noise(g, W, H, '#a19d95', 0.06, 9000); g.fillStyle = 'rgba(0,0,0,.05)'; for (let i = 0; i < 6; i++) g.fillRect(0, R() * H, W, 1); }, null), roughness: 0.92 });
  conc.map.wrapS = conc.map.wrapT = THREE.RepeatWrapping;
  const d1 = YD - 0.35, d2 = YD - 0.7, d3 = YD - 2.6;
  const girder = sweep(P, -2, L + 2, [
    [-6, YD, 6, YD], [6, YD, 6, d1], [-6, d1, -6, YD], [6, d1, 3.6, d2], [-3.6, d2, -6, d1], [3.6, d2, 2.8, d3], [-2.8, d3, -3.6, d2], [2.8, d3, -2.8, d3],
    // parapets
    [6, YD + 1.1, 6, YD], [5.75, YD + 1.1, 6, YD + 1.1], [5.75, YD, 5.75, YD + 1.1], [-6, YD, -6, YD + 1.1], [-6, YD + 1.1, -5.75, YD + 1.1], [-5.75, YD + 1.1, -5.75, YD],
  ], { step: 3, tu: 6, tv: 6 });
  const gm = new THREE.Mesh(girder, S.env(conc)); gm.receiveShadow = true; G.add(gm);
  // the ends of the deck
  const endP = new PL.Parts(); [[-110, -27.5, 0], [-345, -544.5, 0]].forEach(([x, z]) => endP.box(x, YD - 2.6, z, 12, 3.7, 1, 0xb0aca4)); endP.mesh(S.std({ roughness: 0.9 }), G);
  // a blue LED line along the outside of both parapets, for the night
  const led = new THREE.MeshStandardMaterial({ color: 0x0a1a28, emissive: 0x2a9aff, emissiveIntensity: 0, roughness: 0.4 }); EXP.night.push({ m: led, k: 1.4 });
  G.add(new THREE.Mesh(sweep(P, 0, L, [[6.02, YD + 0.92, 6.02, YD + 0.84], [-6.02, YD + 0.84, -6.02, YD + 0.92]], { step: 4 }), led));
  // ballast, sleepers and rails on both tracks
  const ballast = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (g, W, H) => { noise(g, W, H, '#7d766c', 0.5, 26000); }, null), roughness: 1 }); ballast.map.wrapS = ballast.map.wrapT = THREE.RepeatWrapping;
  const bseg = []; [TRK, -TRK].forEach((c) => bseg.push([c - 1.9, YD, c - 1.4, YD + 0.28], [c - 1.4, YD + 0.28, c + 1.4, YD + 0.28], [c + 1.4, YD + 0.28, c + 1.9, YD]));
  G.add(new THREE.Mesh(sweep(P, EXP.t0 - 3, EXP.t1 + 3, bseg, { step: 3, tu: 3, tv: 3 }), ballast));
  const rseg = []; [TRK, -TRK].forEach((c) => [-0.7175, 0.7175].forEach((r) => { const x = c + r; rseg.push([x - 0.036, YR, x + 0.036, YR], [x + 0.036, YR, x + 0.036, YR - 0.16], [x - 0.036, YR - 0.16, x - 0.036, YR]); }));
  G.add(new THREE.Mesh(sweep(P, EXP.t0, EXP.t1, rseg, { step: 3 }), S.env(new THREE.MeshStandardMaterial({ color: 0x9a9ea4, metalness: 0.85, roughness: 0.32 }))));
  const nSl = Math.floor((EXP.t1 - EXP.t0) / 0.65), sl = new THREE.InstancedMesh(new THREE.BoxGeometry(2.5, 0.18, 0.26), new THREE.MeshStandardMaterial({ color: 0x9a968e, roughness: 0.95 }), nSl * 2);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3(), o = {}; let n = 0;
  for (let i = 0; i < nSl; i++) { P.at(EXP.t0 + i * 0.65, o); q.setFromEuler(e.set(0, o.h, 0)); [TRK, -TRK].forEach((c) => sl.setMatrixAt(n++, M.compose(v.set(o.x + o.nx * c, YD + 0.37, o.z + o.nz * c), q, one))); }
  sl.instanceMatrix.needsUpdate = true; G.add(sl);
  // buffer stops at both ends of each track
  const bf = new PL.Parts(); [[EXP.t0, 1], [EXP.t1, -1]].forEach(([s, d]) => { P.at(s, o); [TRK, -TRK].forEach((c) => { const x = o.x + o.nx * c, z = o.z + o.nz * c; bf.box(x, YR - 0.1, z - d * 0.4, 2.6, 1.1, 0.5, 0xc8302a).box(x - 0.6, YR + 0.4, z, 0.3, 0.3, 0.6, 0xf2d22a).box(x + 0.6, YR + 0.4, z, 0.3, 0.3, 0.6, 0xf2d22a); }); }); bf.mesh(S.std(), G);
  // the piers: oval columns with a hammerhead cap, a dark band of weed at the tide line
  const pp = new PL.Parts(), col = new THREE.CylinderGeometry(1.0, 1.15, 1, 20); col.scale(1.7, 1, 1);
  for (let s = 6; s < L - 4; s += 30) {
    P.at(s, o); if (o.x < -330 && Math.abs(o.z + 451) < 14) continue;   // over the Harbour Bridge
    if (o.x > -120 && o.z < -82 && o.z > -98) continue;                // clear of the marina pier
    if (s < 10) {   // the lift comes down here: a frame of two slim columns either side of it instead
      [-4.6, 4.6].forEach((c) => { const h2 = d3 + 1.9 + 8; pp.add(new THREE.CylinderGeometry(0.62, 0.7, h2, 18), 0xaaa69e, o.x + c, -8 + h2 / 2, o.z); S.col(o.x + c - 0.7, o.z - 0.7, o.x + c + 0.7, o.z + 0.7, { ymin: -30, ymax: 8 }); });
      continue;
    }
    const hgt = d3 - 1.2 + 8, cg = col.clone(); cg.scale(1, hgt, 1);
    pp.add(cg, 0xaaa69e, o.x, -8 + hgt / 2, o.z, 0, o.h + PI / 2, 0); pp.add(new THREE.CylinderGeometry(1.05, 1.2, 1.4, 20).scale(1.7, 1, 1), 0x3a463a, o.x, 0.05, o.z, 0, o.h + PI / 2, 0);
    pp.add(new THREE.BoxGeometry(7.4, 1.2, 2.6), 0xb4b0a8, o.x, d3 - 0.6, o.z, 0, o.h, 0);
    S.col(o.x - 1.6, o.z - 1.6, o.x + 1.6, o.z + 1.6, { ymin: -30, ymax: 8 });
  }
  pp.mesh(S.std({ roughness: 0.9 }), G);
  // overhead line: portal frames, a contact wire over each track and a sagging catenary above it
  const ol = new PL.Parts(), wire = [];
  const portal = []; for (let s = 4; s < L - 2; s += 45) portal.push(s); portal.push(L - 6);
  portal.forEach((s) => { P.at(s, o); [5.4, -5.4].forEach((c) => ol.add(new THREE.BoxGeometry(0.32, 7.3, 0.32), 0x6a7078, o.x + o.nx * c, YD + 3.65, o.z + o.nz * c, 0, o.h, 0)); ol.add(new THREE.BoxGeometry(11.2, 0.36, 0.36), 0x6a7078, o.x, YD + 7.15, o.z, 0, o.h, 0); [TRK, -TRK].forEach((c) => ol.add(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 6), 0x50565c, o.x + o.nx * c, YD + 6.35, o.z + o.nz * c)); });
  ol.mesh(S.std({ metalness: 0.5, roughness: 0.45 }), G);
  const p1 = {}, p2 = {};
  for (let i = 0; i < portal.length - 1; i++) { const a = portal[i], b = portal[i + 1], n2 = 8; for (let k = 0; k < n2; k++) { const s1 = lerp(a, b, k / n2), s2 = lerp(a, b, (k + 1) / n2); P.at(s1, p1); P.at(s2, p2); const y1 = YR + 6.35 - Math.sin(k / n2 * PI) * 0.55, y2 = YR + 6.35 - Math.sin((k + 1) / n2 * PI) * 0.55; [TRK, -TRK].forEach((c) => { wire.push(p1.x + p1.nx * c, YR + 5.3, p1.z + p1.nz * c, p2.x + p2.nx * c, YR + 5.3, p2.z + p2.nz * c, p1.x + p1.nx * c, y1, p1.z + p1.nz * c, p2.x + p2.nx * c, y2, p2.z + p2.nz * c); if (k % 2 === 0) wire.push(p1.x + p1.nx * c, YR + 5.3, p1.z + p1.nz * c, p1.x + p1.nx * c, y1, p1.z + p1.nz * c); }); } }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wire, 3)); G.add(new THREE.LineSegments(wg, new THREE.LineBasicMaterial({ color: 0x2a2e32 })));
  // the map draws it like the other lines
  const xs = [], zs = []; for (let s = 0; s <= L; s += 4) { P.at(s, o); xs.push(o.x); zs.push(o.z); } window.TOWN_EXTRA_TRACKS = (window.TOWN_EXTRA_TRACKS || []).concat([{ x: xs, z: zs, n: xs.length, closed: false }]);
}

/* ── the two stations: an island platform under a glass vault, a lift down to the ground ── */
function buildStations() {
  const glass = S.env(new THREE.MeshStandardMaterial({ color: 0xbfd8e6, metalness: 0.3, roughness: 0.05, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }));
  const pave = new THREE.MeshStandardMaterial({ map: canvasTex(256, 256, (g, W, H) => { noise(g, W, H, '#8d8982', 0.08, 6000); g.strokeStyle = 'rgba(60,60,60,.25)'; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, H); g.stroke(); g.beginPath(); g.moveTo(0, i * 64); g.lineTo(W, i * 64); g.stroke(); } }, null), roughness: 0.85 });
  pave.map.wrapS = pave.map.wrapT = THREE.RepeatWrapping;
  STN.forEach((st) => {
    const g = new THREE.Group(); G.add(g); st.g = g; const len = st.z0 - st.z1, zc = (st.z0 + st.z1) / 2, x = st.x;
    // the platform: a concrete body, paving on top, white coping and yellow tactile strips at the edges
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.9, PY - YD, len), S.std({ vertexColors: false, color: 0xa8a49c, roughness: 0.9 })); body.position.set(x, (PY + YD) / 2 - 0.01, zc); g.add(body);
    const tp = new THREE.Mesh(new THREE.PlaneGeometry(3.3, len), pave.clone()); tp.material.map = pave.map.clone(); tp.material.map.needsUpdate = true; tp.material.map.repeat.set(3.3 / 2, len / 2); tp.rotation.x = -PI / 2; tp.position.set(x, PY + 0.01, zc); g.add(tp);
    const ed = new PL.Parts(); [-1, 1].forEach((s2) => { ed.box(x + s2 * 1.8, PY - 0.04, zc, 0.32, 0.06, len, 0xc4c0b8); ed.box(x + s2 * 1.5, PY - 0.03, zc, 0.3, 0.05, len, 0xe8c22a); });
    // the glass vault on tree columns, with aluminium ribs
    for (let z = st.z0 - 9; z > st.z1 + 3; z -= 14) { ed.cyl(x, PY, z, 0.13, 0.16, 3.2, 0xd8dce0, 10); [-1, 1].forEach((s2) => ed.add(new THREE.CylinderGeometry(0.06, 0.08, 1.9, 8), 0xd8dce0, x + s2 * 0.75, PY + 3.7, z, 0, 0, -s2 * 0.75)); S.col(x - 0.2, z - 0.2, x + 0.2, z + 0.2, { ymin: 10, ymax: 40 }); }
    const vl = len - 8, vz = st.z1 + 1 + vl / 2;
    const vault = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, vl, 24, 1, true, -0.72, 1.44), glass); vault.rotation.x = -PI / 2; vault.position.set(x, PY + 1.0, vz); g.add(vault);
    for (let z = vz - vl / 2; z <= vz + vl / 2 + 0.01; z += 2.5) ed.add(new THREE.TorusGeometry(3.2, 0.045, 5, 18, 1.44).rotateZ(PI / 2 - 0.72), 0xdfe3e6, x, PY + 1.0, z);
    [-1, 1].forEach((s2) => ed.box(x + s2 * 2.1, PY + 3.32, vz, 0.12, 0.14, vl, 0xdfe3e6));
    // benches, bins, a help point
    for (let k = 0; k < 3; k++) { const z = st.z0 - 16 - k * 18; ed.box(x, PY, z, 0.5, 0.45, 2.0, 0x5a6068).box(x, PY + 0.45, z, 0.55, 0.06, 2.0, 0x8a6a4a); S.col(x - 0.3, z - 1.0, x + 0.3, z + 1.0, { ymin: 10, ymax: 40, soft: true }); }
    ed.box(x + 0.6, PY, st.z0 - 26, 0.4, 0.9, 0.4, 0x3a4048).box(x - 0.5, PY, st.z0 - 44, 0.3, 1.5, 0.25, 0xc8302a);
    // the lift: a glass shaft from the ground (or the sea pier) up through the platform, with a lift car
    const zl = st.z0 - 2, gy = st.id === 'air' ? -1.5 : -0.6, sh = PY + 3.2 - gy;
    [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]].forEach(([a, b]) => ed.box(x + a, gy, zl + b, 0.12, sh, 0.12, 0x3a4048));
    ed.box(x, PY + 3.2, zl, 2.6, 0.3, 2.6, 0x3a4048);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(2.36, sh, 2.36), glass); shaft.position.set(x, gy + sh / 2, zl); g.add(shaft);
    const car = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.4, 2.0), S.std({ vertexColors: false, color: 0xc8ccd0, metalness: 0.6, roughness: 0.3 })); car.position.set(x, PY + 1.2, zl); g.add(car); st.lift = { car, y0: gy + 1.2 + (st.id === 'air' ? 2.7 : 0.6), y1: PY + 1.2 };
    S.col(x - 1.3, zl - 1.3, x + 1.3, zl + 1.3, { ymin: 10, ymax: 40 });
    if (st.id === 'air') {
      // a low pier from the lift across to the island's edge
      ed.box((x - 1.2 + -360) / 2, 0.9, zl, -360 - (x - 1.2), 0.3, 3.2, 0x8a6a4a);
      for (let xx = x - 3; xx > -360; xx -= 4) [-1.5, 1.5].forEach((b) => ed.cyl(xx, -3, zl + b, 0.15, 0.17, 4.2, 0x5a4030, 6));
      [-1.6, 1.6].forEach((b) => ed.box((x - 1.2 + -360) / 2, 1.2, zl + b, -360 - (x - 1.2), 1.0, 0.08, 0xd8dce0));
    } else S.col(x - 1.3, zl - 1.3, x + 1.3, zl + 1.3, { ymin: -30, ymax: 8 });
    // platform walls you can't walk through (only up here)
    S.col(x - 2.2, st.z1 - 0.3, x - 1.95, st.z0 + 0.3, { ymin: 10, ymax: 40 }); S.col(x + 1.95, st.z1 - 0.3, x + 2.2, st.z0 + 0.3, { ymin: 10, ymax: 40 });
    S.col(x - 2.2, st.z1 - 0.4, x + 2.2, st.z1, { ymin: 10, ymax: 40 }); S.col(x - 2.2, st.z0, x + 2.2, st.z0 + 0.4, { ymin: 10, ymax: 40 });
    ed.mesh(S.std({ metalness: 0.3, roughness: 0.5 }), g);
    // name boards facing the tracks, and a departures board under the vault
    const nameTex = LB.textTex([st.name], { w: 1024, h: 160, bg: '#12305a', fg: '#ffffff', size: 92 });
    for (let z = st.z0 - 12; z > st.z1 + 4; z -= 22) [-1, 1].forEach((s2) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.44), new THREE.MeshBasicMaterial({ map: nameTex })); p.position.set(x + s2 * 0.12, PY + 2.45, z); p.rotation.y = s2 * PI / 2; g.add(p); });
    const bd = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.62), new THREE.MeshBasicMaterial({ map: LB.textTex(['…'], { w: 640, h: 200 }), side: THREE.DoubleSide })); bd.position.set(x, PY + 2.55, st.z0 - 7); g.add(bd); st.board = bd;
    // light under the vault at night
    const lm = new THREE.MeshStandardMaterial({ color: 0xf4f2ea, emissive: 0xfff0d0, emissiveIntensity: 0 }); EXP.night.push({ m: lm, k: 1.6 });
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, vl - 2), lm); strip.position.set(x, PY + 3.0, vz); g.add(strip);
    st.lamps = []; for (let z = st.z0 - 6; z > st.z1 + 2; z -= 8) st.lamps.push([x, PY + 2.9, z]);
    // waiting passengers with their luggage
    for (let k = 0; k < 4; k++) { const p = LB.People.add({ x: x + RR(-1.1, 1.1), z: RR(st.z1 + 6, st.z0 - 8), h: R() < 0.5 ? 0 : PI, cols: { shirt: [0x2a4a7a, 0x7a2a3a, 0xe8e4dc, 0x3a5a3a][k] } }); if (p) { p.y = PY; p.speed = 0; } }
    // ground: a sign where the lift comes down
    const sg = PL.sign(['✈  Airport Express', st.id === 'air' ? 'Lift to platform · to Harbour' : 'Lift to platform · trains to the airport'], { w: 768, h: 200, bg: '#12305a', size: 54 }, 2.4, 0.62);
    sg.position.set(st.exit[0] + (st.id === 'air' ? -0.2 : 1.8), (st.id === 'air' ? 1.2 : 0) + 2.3, st.exit[1] + (st.id === 'air' ? 1.8 : 0.2)); sg.rotation.y = st.id === 'air' ? PI / 2 : 0; G.add(sg);
  });
  // glow points for the platform lights
  const list = [].concat(...STN.map((st) => st.lamps)), pos = new Float32Array(list.length * 3); list.forEach((l, i) => pos.set(l, i * 3));
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  EXP.glow = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xfff0d0, size: 2.2, map: LB.GLOW || null, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); EXP.glow.frustumCulled = false; G.add(EXP.glow);
}

/* ── the trains: two-car units with a streamlined nose at each end, a real interior and a pantograph ── */
function liveryTex(lit) {
  return canvasTex(1024, 256, (g, W, H) => {
    const yW0 = Math.round((3.85 - 3.05) / 2.85 * H), yW1 = Math.round((3.85 - 1.95) / 2.85 * H), px = W / CAR_L;
    if (lit) { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#ffe8c4'; for (let x = 0.8; x < CAR_L - 0.8; x += 2.2) g.fillRect(x * px + 4, yW0 + 6, 2.2 * px - 10, yW1 - yW0 - 12); return; }
    g.fillStyle = '#f2f4f6'; g.fillRect(0, 0, W, H);
    const gr = g.createLinearGradient(0, yW0, 0, yW1); gr.addColorStop(0, '#2c3c4c'); gr.addColorStop(0.5, '#141c26'); gr.addColorStop(1, '#202c38'); g.fillStyle = gr; g.fillRect(0, yW0, W, yW1 - yW0);
    g.fillStyle = 'rgba(255,255,255,.08)'; for (let x = 0; x < W; x += 90) { g.beginPath(); g.moveTo(x, yW0); g.lineTo(x + 40, yW0); g.lineTo(x + 10, yW1); g.lineTo(x - 30, yW1); g.fill(); }
    g.fillStyle = '#5a6470'; for (let x = 0.8; x < CAR_L; x += 2.2) g.fillRect(x * px - 2, yW0, 4, yW1 - yW0);
    g.fillStyle = '#0b8fa8'; g.fillRect(0, yW1 + 4, W, 16); g.fillStyle = '#12305a'; g.fillRect(0, yW1 + 22, W, 5); g.fillRect(0, yW0 - 7, W, 3);
    // doors
    [0.24, 0.7].forEach((u) => { const x0 = u * W - 30, w = 60; g.fillStyle = '#0b8fa8'; g.fillRect(x0, yW0 - 3, w, H - yW0 - 12); g.fillStyle = '#1a2430'; g.fillRect(x0 + 6, yW0 + 6, 21, yW1 - yW0 - 18); g.fillRect(x0 + 33, yW0 + 6, 21, yW1 - yW0 - 18); g.strokeStyle = '#0a3a48'; g.lineWidth = 2; g.strokeRect(x0, yW0 - 3, w, H - yW0 - 12); g.beginPath(); g.moveTo(x0 + 30, yW0 - 3); g.lineTo(x0 + 30, H - 15); g.stroke(); });
    g.fillStyle = '#12305a'; g.font = '800 30px Quicksand, system-ui, sans-serif'; g.textBaseline = 'middle'; g.fillText('AIRPORT EXPRESS  ✈', 0.33 * W, yW1 + 46);
    g.fillStyle = '#3a4048'; g.fillRect(0, H - 12, W, 12);
  });
}
function makeCarProto() {
  const W = 2.9, H = 2.85, L = CAR_L;
  const geo = new THREE.BoxGeometry(W, H, L, 6, 8, 46); geo.translate(0, 1.0 + H / 2, 0);
  const p = geo.attributes.position, cols = [];
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i); const z = p.getZ(i), x0 = x;
    if (y > 3.849) y += 0.14 * (1 - (x0 / 1.45) * (x0 / 1.45));
    if (y > 3.25) { const k = (Math.min(y, 3.85) - 3.25) / 0.6; x *= 1 - 0.2 * k * k; }
    if (y > 1.95) x *= 1 - 0.035 * ((y - 1.95) / 1.9);
    let dark = false;
    const zs = L / 2 - NOSE; if (z > zs) { const t = (z - zs) / NOSE; x *= 1 - 0.44 * t * t; const yr = (y - 1.0) * (1 - 0.6 * Math.pow(t, 1.5)); y = 1.0 + yr; if (yr > 1.0 && t > 0.1 && t < 0.86) dark = true; if (t > 0.97 && yr > 0.55) dark = true; }
    p.setX(i, x); p.setY(i, y); const c = dark ? 0.07 : 1; cols.push(c, c, dark ? 0.09 : 1);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3)); geo.computeVertexNormals();
  const side = S.env(new THREE.MeshStandardMaterial({ map: liveryTex(false), emissiveMap: liveryTex(true), emissive: 0xffffff, emissiveIntensity: 0, vertexColors: true, metalness: 0.35, roughness: 0.3 }));
  const roof = S.env(new THREE.MeshStandardMaterial({ color: 0xe8ecef, vertexColors: true, metalness: 0.35, roughness: 0.32 })), under = new THREE.MeshStandardMaterial({ color: 0x2a2e34, roughness: 0.8 });
  EXP.night.push({ m: side, k: 0.9 });
  // inside: walls with the windows open, a lit ceiling, a blue floor, gangway doors at the ends
  const Li = L - NOSE - 0.6, wallT = canvasTex(1024, 256, (g, W2, H2) => { g.fillStyle = '#d8d4cc'; g.fillRect(0, 0, W2, H2); g.clearRect(0, H2 * 0.15, W2, H2 * 0.48); g.fillStyle = '#c8c4bc'; for (let x = 0; x < W2; x += W2 / (Li / 2.2)) g.fillRect(x - 3, H2 * 0.15, 6, H2 * 0.48); g.fillStyle = '#3a4a66'; g.fillRect(0, H2 * 0.63, W2, 6); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, H2 * 0.66, W2, 3); g.fillRect(0, H2 * 0.13, W2, 3); });
  const endT = canvasTex(128, 128, (g, W2, H2) => { g.fillStyle = '#e8e4dc'; g.fillRect(0, 0, W2, H2); g.fillStyle = '#9aa0a8'; g.fillRect(W2 * 0.3, H2 * 0.08, W2 * 0.4, H2 * 0.92); g.fillStyle = '#3a4450'; g.fillRect(W2 * 0.38, H2 * 0.16, W2 * 0.24, H2 * 0.3); });
  const ceilM = new THREE.MeshStandardMaterial({ color: 0xf4f2ee, emissive: 0xfff4e0, emissiveIntensity: 0.25, side: THREE.BackSide }); EXP.night.push({ m: ceilM, k: 0.6, base: 0.25 });
  const inMats = [new THREE.MeshStandardMaterial({ map: wallT, transparent: true, alphaTest: 0.5, side: THREE.BackSide }), null, ceilM, new THREE.MeshStandardMaterial({ color: 0x3a4a6a, roughness: 0.9, side: THREE.BackSide }), new THREE.MeshStandardMaterial({ map: endT, side: THREE.BackSide }), null];
  inMats[1] = inMats[0]; inMats[5] = inMats[4];
  const inGeo = new THREE.BoxGeometry(W - 0.16, 2.3, Li); inGeo.translate(0, 1.12 + 1.15, -NOSE / 2);
  // seats, two by two with an aisle, in bays
  const sp = new PL.Parts(); for (let z = -L / 2 + 1.4; z < L / 2 - NOSE - 1.0; z += 1.75) { const f = Math.round((z + L) / 1.75) % 2 ? 1 : -1; [-1.05, -0.55, 0.55, 1.05].forEach((x) => { sp.box(x, 1.12, z, 0.46, 0.44, 0.46, 0x26468a).box(x, 1.56, z + f * 0.22, 0.46, 0.62, 0.1, 0x26468a).box(x, 2.18, z + f * 0.22, 0.4, 0.12, 0.12, 0xe8e4dc); }); }
  for (let z = -L / 2 + 2; z < L / 2 - NOSE - 1; z += 3.5) [-0.3, 0.3].forEach((x) => sp.cyl(x, 1.12, z, 0.025, 0.025, 2.2, 0xd8dce0, 6));
  const seatGeo = LB.merge(sp.p);
  // bogies and wheels under each end
  const bp = new PL.Parts(); [-7.8, 7.8 - 1.2].forEach((bz) => { bp.box(0, 0.32, bz, 2.3, 0.5, 2.8, 0x2a2e34); [-1.1, 1.1].forEach((wz) => [-0.72, 0.72].forEach((wx) => bp.add(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 16).rotateZ(PI / 2), 0x3a3e44, wx, 0.42, bz + wz))); });
  bp.box(0, 0.55, 0, 2.7, 0.45, L - 9, 0x3a4048);
  const bogieGeo = LB.merge(bp.p);
  // pantograph: a diamond reaching the wire
  const pg = new PL.Parts(); pg.box(0, 4.0, 0, 1.2, 0.12, 1.4, 0x4a5058); pg.add(new THREE.BoxGeometry(0.06, 1.0, 0.06), 0x8a9096, 0, 4.55, -0.25, 0.6, 0, 0); pg.add(new THREE.BoxGeometry(0.06, 0.9, 0.06), 0x8a9096, 0, 4.95, -0.05, -0.65, 0, 0); pg.box(0, 5.22, 0, 1.9, 0.06, 0.12, 0x3a4048);
  const pantoGeo = LB.merge(pg.p);
  return { geo, mats: [side, side, roof, under, roof, roof], inGeo, inMats, seatGeo, bogieGeo, pantoGeo };
}
function makeCar(proto, panto) {
  const g = new THREE.Group();
  const sh = new THREE.Mesh(proto.geo, proto.mats); sh.castShadow = true; g.add(sh);
  g.add(new THREE.Mesh(proto.inGeo, proto.inMats));
  g.add(new THREE.Mesh(proto.seatGeo, S.std({ roughness: 0.8 })));
  g.add(new THREE.Mesh(proto.bogieGeo, S.std({ roughness: 0.7 })));
  if (panto) { const pm = new THREE.Mesh(proto.pantoGeo, S.std({ metalness: 0.6 })); pm.position.z = -4; g.add(pm); }
  // lamps on the nose: white when leading, red when trailing
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.05), new THREE.MeshBasicMaterial({ color: 0xfffbe8 })), tail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.12, 0.05), new THREE.MeshBasicMaterial({ color: 0xff2a2a }));
  const hl = new THREE.Group(), tl = new THREE.Group(); [-0.5, 0.5].forEach((x) => { const a = head.clone(); a.position.set(x, 1.38, CAR_L / 2 - 0.06); hl.add(a); const b = tail.clone(); b.position.set(x, 1.2, CAR_L / 2 - 0.06); tl.add(b); });
  if (LB.GLOW) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: LB.GLOW, color: 0xfff4d8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); sp.scale.set(2.2, 2.2, 1); sp.position.set(0, 1.4, CAR_L / 2 + 0.3); hl.add(sp); }
  g.add(hl, tl); g.userData = { hl, tl }; return g;
}
function buildTrains() {
  const proto = makeCarProto(), foldGeo = LB.merge([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((k) => [new THREE.BoxGeometry(k % 2 ? 2.56 : 2.4, k % 2 ? 2.62 : 2.5, 0.16), k % 2 ? 0x2c3036 : 0x1a1d22, 0, 2.36, (k - 5) * 0.15])), foldMat = S.std({ roughness: 0.95 });   // the folding gangway between the two cars
  for (let k = 0; k < 2; k++) { const a = makeCar(proto, false), b = makeCar(proto, true); G.add(a, b); const fold = new THREE.Mesh(foldGeo, foldMat); G.add(fold); EXP.trains.push({ k, cars: [a, b], fold, off: k === 0 ? TRK : -TRK, st: {} }); }
}
// where a train is: a timetable everyone can compute, so it never drifts
const DW = 40, ACC = 0.6, VMAX = 12;
function trainState(k, o) {
  const D = EXP.sAir - EXP.sTown, RUN = D / VMAX + VMAX / ACC, PER = 2 * (DW + RUN), t = (((now() + k * PER / 2) % PER) + PER) % PER;
  const prof = (u) => { const ta = VMAX / ACC; if (u < ta) return [0.5 * ACC * u * u, ACC * u]; if (u < RUN - ta) return [0.5 * ACC * ta * ta + VMAX * (u - ta), VMAX]; const r = RUN - u; return [D - 0.5 * ACC * r * r, ACC * r]; };
  o.at = null; o.v = 0;
  if (t < DW) { o.s = EXP.sTown; o.at = STN[0]; o.left = DW - t; o.dir = 1; }
  else if (t < DW + RUN) { const [d, v] = prof(t - DW); o.s = EXP.sTown + d; o.v = v; o.dir = 1; o.eta = RUN - (t - DW); o.to = STN[1]; }
  else if (t < 2 * DW + RUN) { o.s = EXP.sAir; o.at = STN[1]; o.left = 2 * DW + RUN - t; o.dir = -1; }
  else { const [d, v] = prof(t - 2 * DW - RUN); o.s = EXP.sAir - d; o.v = v; o.dir = -1; o.eta = RUN - (t - 2 * DW - RUN); o.to = STN[0]; }
  o.next = (st) => { if (o.at === st) return 0; const toTown = st === STN[0]; if (o.at) return o.left + RUN; if ((o.dir < 0) === toTown) return o.eta; return o.eta + DW + RUN; };
  return o;
}
const TQ = {};
const TR2 = {}, railAt = (s, off, o) => { const P = EXP.P, c = clamp(s, 0, P.len); P.at(c, o); o.x += o.nx * off + o.hx * (s - c); o.z += o.nz * off + o.hz * (s - c); return o; };
function placeTrain(T) {
  const st = trainState(T.k, T.st); railAt(st.s, T.off, TQ); T.fold.position.set(TQ.x, YR, TQ.z); T.fold.rotation.y = TQ.h;
  T.cars.forEach((car, i) => { const s = st.s + (i === 0 ? 12 : -12); railAt(s + 8, T.off, TQ); railAt(s - 8, T.off, TR2); car.position.set((TQ.x + TR2.x) / 2, YR, (TQ.z + TR2.z) / 2); car.rotation.y = Math.atan2(TQ.x - TR2.x, TQ.z - TR2.z) + (i === 0 ? 0 : PI);   /* on its two bogies */ const lead = (i === 0) === (st.dir > 0); car.userData.hl.visible = lead; car.userData.tl.visible = !lead; });
  return st;
}

/* ── dolphins that race the train across the bay ── */
const DOL = { list: [], splash: [] };
function buildDolphins() {
  for (let i = 0; i < 5; i++) { const m = C.kitHas('sea-dolphin') ? C.kitMeshFor('sea-dolphin', RR(3.0, 3.8)) : null; if (!m) continue; m.visible = false; G.add(m); DOL.list.push({ m, ph: i * 1.3 + R(), lat: 34 + i * 5 + RR(-1, 1), al: (i - 2) * 8, sp: RR(1.4, 1.8), was: false }); }
  const st = canvasTex(64, 64, (g, W, H) => { const gr = g.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(0.6, 'rgba(235,245,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); });
  for (let i = 0; i < 8; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: st, transparent: true, depthWrite: false, opacity: 0 })); sp.visible = false; G.add(sp); DOL.splash.push({ sp, t: 9 }); }
}
function splashAt(x, z) { const s = DOL.splash.find((q) => q.t > 0.9) || DOL.splash[0]; if (!s) return; s.t = 0; s.sp.position.set(x, 0.4, z); s.sp.visible = true; }
const DQ = {}, deep = (x, z) => { const q = window.TownSea && TownSea.isSea; return !q || [[0, 0], [9, 0], [-9, 0], [0, 9], [0, -9]].every(([a, b]) => q(x + a, z + b)); };   // open water all round, never the beach or the runway
function dolphinStep(dt, T) {
  DOL.splash.forEach((s) => { if (s.t > 0.9) { s.sp.visible = false; return; } s.t += dt; const k = s.t / 0.9; s.sp.scale.set(1.5 + k * 3.5, 0.8 + k * 2.2, 1); s.sp.material.opacity = 0.85 * (1 - k); });
  const st = T && T.st, sea = st && st.v > 3 && st.s > 95 && st.s < EXP.P.len - 120;
  if (!sea || !camNear(-230, -300, 520)) { DOL.list.forEach((d) => { d.m.visible = false; }); return; }
  const dir = st.dir, P = EXP.P;
  DOL.list.forEach((d) => {
    d.ph += dt * d.sp; P.at(st.s + dir * (20 + d.al + Math.sin(d.ph * 0.31) * 4), DQ); const side = dir;   // left of travel
    const x = DQ.x + DQ.nx * side * d.lat, z = DQ.z + DQ.nz * side * d.lat, u = Math.sin(d.ph), air = u > 0.25; if (!deep(x, z)) { d.m.visible = false; d.was = air; return; }
    if (air !== d.was) { splashAt(x, z); d.was = air; }
    const h = air ? (u - 0.25) / 0.75 : 0; d.m.visible = air || u > -0.2; d.m.position.set(x, air ? -0.5 + 2.6 * Math.sqrt(h) : -0.9, z);
    d.m.rotation.set(-Math.cos(d.ph) * 0.8, DQ.h + (dir < 0 ? PI : 0), 0, 'YXZ');
  });
}

/* ── going up and down, boarding, riding ── */
function hideUnder(st) { EXP.hidden.forEach((r) => { r.on = true; }); EXP.hidden = []; if (!st) return; C.colliders.forEach((r) => { if (r.on && r.ymin == null && r.x2 > st.x - 2 && r.x1 < st.x + 2 && r.z1 < st.z0 && r.z2 > st.z1) { r.on = false; EXP.hidden.push(r); } }); }
function setUp(st) { EXP.up = st; hideUnder(st); }
function liftTo(st, up) {
  const P = C.player; if (C.ride) return;
  PL.fadeGo('', () => { if (up) { setUp(st); P.x = st.x; P.z = st.z0 - 5.2; P.y = PY; P.heading = PI; } else { setUp(null); P.x = st.exit[0]; P.z = st.exit[1]; P.heading = st.exit[2]; P.y = st.id === 'air' ? 1.2 : 0; } P.fl = 0; C.collide(P); S.tone(880, 0.12, 0.04); });
}
function board(T) {
  const P = C.player, st0 = T.st.at; if (!st0) return; const eye = new THREE.Vector3(), q = {};
  setUp(null); EXP.riding = T; let said = 0, arrived = false;
  C.startRide({ sitting: true, noJoyExit: true, exitLabel: '🚶  Get off here', canExit: () => !!T.st.at && T.st.left > 1.5,
    start() { S.tone(660, 0.12, 0.05); setTimeout(() => S.tone(523, 0.18, 0.05), 160); C.toast('🚆  Welcome aboard the Airport Express to ' + (st0 === STN[0] ? STN[1].name : STN[0].name) + ' — window seat, drag to look around', 4600);
      LB.View.start({ eye: () => { const car = T.cars[0], side = T.st.dir >= 0 ? 1 : -1; car.updateMatrixWorld(); return car.localToWorld(eye.set(side * 0.98, 2.36, 0.9)); }, base: () => T.cars[0].rotation.y + (T.st.dir < 0 ? PI : 0) + 1.25, follow: () => { railAt(T.st.s, T.off, q); return { x: q.x, y: YR + 2.2, z: q.z, h: q.h + (T.st.dir < 0 ? PI : 0), d: 44, high: true }; }, pitch: -0.08, inLabel: '🪟 Window',
        text: () => { const s2 = T.st; return '✈ Airport Express · ' + (s2.at ? s2.at.name + (s2.left > 1.5 ? ' · doors open' : ' · doors closing') : 'next: ' + s2.to.name + ' · ' + Math.round(s2.v * 3.6) + ' km/h'); } }); },
    step() {
      const st = T.st, car = T.cars[0], v = car.localToWorld(eye.set((st.dir >= 0 ? 1 : -1) * 1.05, 1.12, 0.9)); P.x = v.x; P.z = v.z; P.y = v.y; P.heading = car.rotation.y; P.fl = 0;
      if ((LB.View._t = (LB.View._t || 0) + 1) % 12 === 0) LB.View.text();
      if (!st.at && st.v > 10 && said === 0 && st.s > 120 && st.s < EXP.P.len - 160) { said = 1; C.toast('🐬  Look out to sea — dolphins are racing the train!', 3800); }
      if (st.at && st.at !== st0 && !arrived) { arrived = true; S.tone(523, 0.16, 0.05); setTimeout(() => S.tone(660, 0.2, 0.05), 180); C.toast('✈  ' + st.at.long + ' — doors open. Tap “Get off here”', 4000); }
      if (!st.at) arrived = false;
    },
    exit() {   // step out onto the platform beside the door
      LB.View.stop(); EXP.riding = null; const st = T.st.at || st0; setUp(st); EXP.P.at(T.st.s + 12, q); P.x = st.x + (q.nx < 0 ? 1 : -1) * Math.sign(T.off) * 1.2; P.z = clamp(q.z, st.z1 + 1, st.z0 - 5); P.y = PY; P.fl = 0; C.collide(P);
    },
  });
}
function candidates() {
  const P = C.player; if (C.ride || !P.out || (C.KIT && C.KIT.inShop)) return null;
  if (EXP.up) {
    const st = EXP.up, zl = st.z0 - 2;
    if (Math.abs(P.x - st.x) < 1.6 && Math.abs(P.z - (zl - 1.9)) < 1.6) return { label: st.exitLabel, run: () => liftTo(st, false) };
    const here = EXP.trains.find((T) => T.st.at === st && T.st.left > 3);
    if (here) { const side = (P.x - st.x) * (here.off > 0 ? -1 : 1); return { label: '🚆  Board the Airport Express to ' + (st === STN[0] ? STN[1].name : STN[0].name) + (side < -0.5 ? ' (across the platform)' : ''), run: () => board(here) }; }
    const wait = Math.min(...EXP.trains.map((T) => T.st.next ? T.st.next(st) : 999)); return { label: '🕑  Next train in ' + (wait > 90 ? Math.round(wait / 60) + ' min' : Math.max(5, Math.round(wait / 5) * 5) + ' s'), run: () => C.toast('✈  Trains every few minutes. Stand on the platform; you can board when the doors open', 3000) };
  }
  for (const st of STN) if (Math.hypot(P.x - st.exit[0], P.z - st.exit[1]) < 2.6) return { label: st.upLabel, run: () => liftTo(st, true) };
  return null;
}
function boardText(st) {
  const mins = EXP.trains.map((T) => T.st.next ? T.st.next(st) : 999).sort((a, b) => a - b), dest = st === STN[0] ? STN[1].name : STN[0].name, f = (s) => (s < 50 ? (s < 3 ? 'Now' : 'Due') : Math.round(s / 60) + ' min');
  const at = EXP.trains.find((T) => T.st.at === st); return ['✈ ' + dest, at ? 'Boarding · doors open' : 'Next ' + f(mins[0]) + '  ·  then ' + f(mins[1])];
}
let boardT = 0;
function expressStep(dt) {
  const P = C.player; EXP.trains.forEach(placeTrain);
  // drift off a platform (teleport, map, taxi): you are no longer up there
  if (EXP.up && !C.ride && !inPlat(EXP.up, P.x, P.z, 3)) setUp(null);
  // lifts glide to where you are
  STN.forEach((st) => { const tgt = EXP.up === st ? st.lift.y1 : st.lift.y0; st.lift.car.position.y += (tgt - st.lift.car.position.y) * Math.min(1, dt * 0.8); });
  if ((boardT -= dt) < 0) { boardT = 2; STN.forEach((st) => { if (!camNear(st.x, (st.z0 + st.z1) / 2, 160)) return; const old = st.board.material.map; st.board.material.map = LB.textTex(boardText(st), { w: 640, h: 200, bg: '#0a1020', fg: '#ffd27a', size: 62, small: 0.7 }); st.board.material.needsUpdate = true; if (old) old.dispose(); }); }
  // the dolphins follow the train you're on, or the one nearest you
  let T = C.ride && EXP.riding ? EXP.riding : null; if (!T) { let bd = 1e9; EXP.trains.forEach((t) => { const c = t.cars[0].position, d = (c.x - C.camera.position.x) ** 2 + (c.z - C.camera.position.z) ** 2; if (d < bd) { bd = d; T = t; } }); }
  dolphinStep(dt, T);
}
function expressNight() { const k = S.dark ? S.dark() : 0; EXP.night.forEach((n) => { n.m.emissiveIntensity = (n.base || 0) + k * n.k; }); if (EXP.glow) EXP.glow.material.opacity = k * 0.9; }
function hookGround() {
  const L = window.TownLife; if (L) { const og = L.extraGround; L.extraGround = (x, z) => { const u = EXP.up; if (u && inPlat(u, x, z, 0.6)) return PY; return og ? og(x, z) : null; }; }
  const od = window.townDeckAt; window.townDeckAt = (x, z) => { const u = EXP.up; if (u && inPlat(u, x, z, 0.6)) return PY; return od ? od(x, z) : 0; };
}

/* ════════════════════ INIT ════════════════════ */
TT.init = async function (api) {
  C = api; THREE = api.THREE; if (!active() || !window.TownSouth || !TownSouth.lib || !window.TownPlaces || !window.TownLife) return;
  S = TownSouth.lib(); LB = TownLife.lib(); PL = TownPlaces.lib();
  G = new THREE.Group(); G.name = 'transit'; C.scene.add(G); TT.G = G;
  try { await TownPlus.Models.need(['sea-dolphin']); } catch (e) {}
  const tryB = (n, f) => { try { f(); } catch (e) { console.warn('[transit] ' + n, e); } };
  tryB('viaduct', buildViaduct); tryB('stations', buildStations); tryB('trains', buildTrains); tryB('dolphins', buildDolphins); tryB('ground', hookGround);
  TownSouth.teleAdd('✈ Airport Express · Harbour', STN[0].exit[0], STN[0].exit[1] + 3, PI); TownSouth.teleAdd('✈ Airport Express · Airport', STN[1].exit[0] - 2, STN[1].exit[1], PI / 2);
  if (window.TownMap) { (TownMap.extraPlaces = TownMap.extraPlaces || []).push({ name: '✈ Airport Express · Harbour', x: STN[0].exit[0], z: STN[0].exit[1] }, { name: '✈ Airport Express · Airport', x: STN[1].exit[0], z: STN[1].exit[1] }); }
  C.candidateHooks.unshift(() => { try { return candidates(); } catch (e) { return null; } });
  let nt = 0;
  C.frameHooks.push((dt, t) => { try { dt = Math.min(dt || 0.016, 0.1); if (!C.ride) EXP.riding = null; expressStep(dt); if ((nt -= dt) < 0) { nt = 1.5; expressNight(); } } catch (e) { if (!TT._e) { TT._e = 1; console.warn('[transit] step', e); } } });
  TT.EXP = EXP; window.__transit = TT;
};
})();
