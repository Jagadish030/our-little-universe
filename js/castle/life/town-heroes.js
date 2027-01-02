/* ═══════════════════════════════════════════════════════════════════════════
   town-heroes.js — two hero suits for the castle town (a plug-in, like town-world.js)

   · The Armour Suit: crimson-and-gold powered armour. Fly with boot and palm
     thrusters, fire repulsor blasts from the palms, land on rooftops.
   · The Web Suit: a red-and-blue spandex suit. Swing on webs between tall
     buildings, zip to ledges, crawl up walls, leap huge distances.

   Both suits are generated for the avatar you are wearing: a smooth, muscled
   body is grown from the avatar's own skeleton (a signed-distance body turned
   into a mesh) and skinned to its bones, so every walk, run and emote still
   plays. Wear one from the Hero Lab pods in the plaza or from the menu.
   Everything here only adds: take the suit off and the town is as it was.
   ═══════════════════════════════════════════════════════════════════════════ */
(() => {
'use strict';
const TH = window.TownHeroes = {};
let C = null, THREE = null;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const PI = Math.PI;
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const MOBILE = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || /Android|iPhone|iPad/i.test(navigator.userAgent);

/* ════════════════════ SIGNED DISTANCE BODY ════════════════════ */
// tiny vector helpers on plain arrays (fast, no allocation in the hot loops)
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = (a) => Math.sqrt(dot(a, a));
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
function smin(a, b, k) { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return lerp(b, a, h) - k * h * (1 - h); }
function smax(a, b, k) { return -smin(-a, -b, k); }

// primitives: each returns a function (x, y, z) → distance, plus a bounding box for fast rejection
function capsule(a, b, r1, r2, sx, sz) {   // round cone from a (radius r1) to b (radius r2); sx/sz squash the cross-section
  sx = sx || 1; sz = sz || 1;
  const A = [a[0] / sx, a[1], a[2] / sz], B = [b[0] / sx, b[1], b[2] / sz], ba = sub(B, A), l2 = dot(ba, ba), L = Math.sqrt(l2), rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2, sc = Math.min(sx, sz);
  const pad = Math.max(r1, r2) * Math.max(sx, sz, 1) + 0.08;
  const bb = [Math.min(a[0], b[0]) - pad, Math.min(a[1], b[1]) - pad, Math.min(a[2], b[2]) - pad, Math.max(a[0], b[0]) + pad, Math.max(a[1], b[1]) + pad, Math.max(a[2], b[2]) + pad];
  const f = (x, y, z) => {   // iq's exact round cone
    const px = x / sx - A[0], py = y - A[1], pz = z / sz - A[2];
    const y2 = px * ba[0] + py * ba[1] + pz * ba[2], ux = px * l2 - ba[0] * y2, uy = py * l2 - ba[1] * y2, uz = pz * l2 - ba[2] * y2;
    const x2 = ux * ux + uy * uy + uz * uz, z2 = (y2 - l2) * (y2 - l2), yy = y2 * y2, k = Math.sign(rr) * rr * rr * x2;
    let d;
    if (Math.sign(y2 - l2) * a2 * z2 > k) d = Math.sqrt(x2 + z2) * il2 - r2;
    else if (Math.sign(y2) * a2 * yy < k) d = Math.sqrt(x2 + yy) * il2 - r1;
    else d = (Math.sqrt(x2 * a2 * il2) + y2 * rr) * il2 - r1;
    return d * sc;
  };
  f.bb = bb; return f;
}
function ellipsoid(c, r) {   // r = [rx, ry, rz]
  const pad = Math.max(r[0], r[1], r[2]) + 0.08, bb = [c[0] - pad, c[1] - pad, c[2] - pad, c[0] + pad, c[1] + pad, c[2] + pad];
  const f = (x, y, z) => {
    const px = (x - c[0]) / r[0], py = (y - c[1]) / r[1], pz = (z - c[2]) / r[2], k0 = Math.sqrt(px * px + py * py + pz * pz);
    const qx = px / r[0], qy = py / r[1], qz = pz / r[2], k1 = Math.sqrt(qx * qx + qy * qy + qz * qz) || 1e-6;
    return k0 * (k0 - 1) / k1;
  };
  f.bb = bb; return f;
}
function roundBox(c, h, r, rotY) {   // box of half-size h with rounded edges r, optional yaw
  const cs = Math.cos(rotY || 0), sn = Math.sin(rotY || 0), pad = Math.max(h[0], h[1], h[2]) * 1.5 + r + 0.08;
  const f = (x, y, z) => {
    let px = x - c[0], py = y - c[1], pz = z - c[2]; const rx = cs * px - sn * pz, rz = sn * px + cs * pz; px = rx; pz = rz;
    const qx = Math.abs(px) - h[0] + r, qy = Math.abs(py) - h[1] + r, qz = Math.abs(pz) - h[2] + r;
    return Math.sqrt(Math.max(qx, 0) ** 2 + Math.max(qy, 0) ** 2 + Math.max(qz, 0) ** 2) + Math.min(Math.max(qx, qy, qz), 0) - r;
  };
  f.bb = [c[0] - pad, c[1] - pad, c[2] - pad, c[0] + pad, c[1] + pad, c[2] + pad]; return f;
}
// a soft union of many shapes, with per-shape blend radius; subtractions carve after
function blend(items, cuts) {
  return (x, y, z) => {
    let d = 1e9;
    for (let i = 0; i < items.length; i++) {
      const it = items[i], b = it.f.bb;
      if (x < b[0] || y < b[1] || z < b[2] || x > b[3] || y > b[4] || z > b[5]) { continue; }
      const di = it.f(x, y, z); d = it.k ? smin(d, di, it.k) : Math.min(d, di);
    }
    if (cuts) for (let i = 0; i < cuts.length; i++) { const c = cuts[i], b = c.f.bb; if (x < b[0] || y < b[1] || z < b[2] || x > b[3] || y > b[4] || z > b[5]) continue; d = smax(d, -c.f(x, y, z), c.k || 0.004); }
    return d;
  };
}

/* ── naive surface nets: a smooth closed mesh from a distance field ── */
function surfaceNets(f, bb, h) {
  const nx = Math.ceil((bb[3] - bb[0]) / h) + 1, ny = Math.ceil((bb[4] - bb[1]) / h) + 1, nz = Math.ceil((bb[5] - bb[2]) / h) + 1;
  const F = new Float32Array(nx * ny * nz), I = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[I(i, j, k)] = f(bb[0] + i * h, bb[1] + j * h, bb[2] + k * h);
  const vid = new Int32Array(nx * ny * nz).fill(-1), P = [];
  const E = [[0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 1, 1], [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1], [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (let e = 0; e < 12; e++) {
      const q = E[e], a = F[I(i + q[0], j + q[1], k + q[2])], b = F[I(i + q[3], j + q[4], k + q[5])];
      if ((a < 0) !== (b < 0)) { const t = a / (a - b); sx += q[0] + (q[3] - q[0]) * t; sy += q[1] + (q[4] - q[1]) * t; sz += q[2] + (q[5] - q[2]) * t; n++; }
    }
    if (!n) continue;
    vid[I(i, j, k)] = P.length / 3; P.push(bb[0] + (i + sx / n) * h, bb[1] + (j + sy / n) * h, bb[2] + (k + sz / n) * h);
  }
  const idx = [];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const v0 = F[I(i, j, k)], in0 = v0 < 0;
    if (in0 !== (F[I(i + 1, j, k)] < 0)) quad(vid[I(i, j - 1, k - 1)], vid[I(i, j, k - 1)], vid[I(i, j, k)], vid[I(i, j - 1, k)], !in0);
    if (in0 !== (F[I(i, j + 1, k)] < 0)) quad(vid[I(i - 1, j, k - 1)], vid[I(i - 1, j, k)], vid[I(i, j, k)], vid[I(i, j, k - 1)], !in0);
    if (in0 !== (F[I(i, j, k + 1)] < 0)) quad(vid[I(i - 1, j - 1, k)], vid[I(i, j - 1, k)], vid[I(i, j, k)], vid[I(i - 1, j, k)], !in0);
  }
  // relax once toward the true surface and take normals from the field's gradient
  const N = new Float32Array(P.length), e = h * 0.5;
  for (let v = 0; v < P.length; v += 3) {
    let x = P[v], y = P[v + 1], z = P[v + 2];
    for (let it = 0; it < 2; it++) {
      const d = f(x, y, z), gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), gl = Math.hypot(gx, gy, gz) || 1;
      const s = Math.max(-h * 0.5, Math.min(h * 0.5, d)); x -= gx / gl * s; y -= gy / gl * s; z -= gz / gl * s;
      if (it === 1) { N[v] = gx / gl; N[v + 1] = gy / gl; N[v + 2] = gz / gl; }
    }
    P[v] = x; P[v + 1] = y; P[v + 2] = z;
  }
  return { pos: new Float32Array(P), nor: N, idx };
}

/* ── the avatar's skeleton in its bind pose ── */
function bindInfo(av) {
  const u = av.userData; if (!u.real || !u.model) return null;
  let body = null, head = null, eyes = null; u.model.traverse((o) => { if (o.isSkinnedMesh) { if (o.name === 'Body_Mesh') body = o; else if (o.name === 'Head_Mesh') head = o; else if (o.name === 'Eye_Mesh') eyes = o; } });
  if (!body || !body.skeleton) return null;
  const sk = body.skeleton, bi = body.bindMatrix.clone().invert(), M = new THREE.Matrix4(), v = new THREE.Vector3(), J = {}, IDX = {};
  sk.bones.forEach((b, i) => { M.copy(sk.boneInverses[i]).invert().premultiply(bi); v.setFromMatrixPosition(M); J[b.name] = [v.x, v.y, v.z]; IDX[b.name] = i; });
  return { body, head, eyes, sk, J, IDX, who: u.who };
}

/* ── body proportions grown around the joints ── */
function bodyShapes(J, female, armour) {
  const s = [], S = (f, k) => s.push({ f, k: k == null ? 0.035 : k });
  const g = (n) => J[n], o = (n, d) => add(J[n], d);
  const A = armour ? 1.1 : 1.0, ad = armour ? 0.01 : 0;   // armour is bulkier
  const W = armour ? 0.94 : 1.0;   // …but keeps a narrow waist
  const hip = g('Hips'), sp = g('Spine'), sp1 = g('Spine1'), sp2 = g('Spine2'), nk = g('Neck'), hd = g('Head');
  // torso
  S(ellipsoid(o('Hips', [0, 0.0, -0.005]), [female ? 0.165 : 0.148, 0.11, female ? 0.112 : 0.1].map((r) => r * W + ad * 0.6)), 0.08);
  S(capsule(o('Hips', [0, -0.02, 0]), sp1, (female ? 0.122 : 0.13) * W + ad * 0.6, (female ? 0.112 : 0.132) * W + ad * 0.6, 1.15, 0.8), 0.09);
  S(ellipsoid(o('Spine2', [0, -0.01, 0.005]), [(female ? 0.145 : 0.172) * A + ad, (female ? 0.15 : 0.16) * A, (female ? 0.105 : 0.118) * A + ad]), 0.07);
  S(ellipsoid(o('Spine2', [0, 0.035, -0.045]), [(female ? 0.15 : 0.185) * A + ad, 0.12 * A, 0.085 * A + ad]), 0.06);   // upper back / lats
  if (female) { S(ellipsoid(o('Spine2', [0.068, -0.02, 0.078]), [0.062, 0.058, 0.06]), 0.04); S(ellipsoid(o('Spine2', [-0.068, -0.02, 0.078]), [0.062, 0.058, 0.06]), 0.04); }
  else { S(ellipsoid(o('Spine2', [0.072, 0.02, 0.07]), [0.078 * A, 0.058 * A, 0.05 * A + ad]), 0.045); S(ellipsoid(o('Spine2', [-0.072, 0.02, 0.07]), [0.078 * A, 0.058 * A, 0.05 * A + ad]), 0.045); }
  // neck & traps
  S(capsule(o('Neck', [0, -0.03, -0.005]), o('Head', [0, 0.03, 0.005]), (female ? 0.052 : 0.06) * A, (female ? 0.047 : 0.055) * A, 1, 1.05), 0.04);
  ['Left', 'Right'].forEach((L) => {
    const sh = g(L + 'Arm'), el = g(L + 'ForeArm'), wr = g(L + 'Hand'), up = g(L + 'UpLeg'), kn = g(L + 'Leg'), an = g(L + 'Foot'), toe = g(L + 'ToeBase'), sg = Math.sign(sh[0]) || 1;
    S(capsule(o('Neck', [0, -0.045, -0.015]), add(sh, [-sg * 0.03, -0.012, -0.012]), (female ? 0.042 : 0.05) * A, (female ? 0.04 : 0.048) * A), 0.06);   // trapezius
    S(ellipsoid(add(sh, [sg * 0.008, 0.004, 0.004]), [(female ? 0.058 : 0.072) * A + ad, (female ? 0.058 : 0.07) * A + ad, (female ? 0.056 : 0.068) * A + ad]), 0.05);   // deltoid
    const armL = len(sub(el, sh)), foreL = len(sub(wr, el));
    S(capsule(sh, el, (female ? 0.047 : 0.056) * A + ad, (female ? 0.036 : 0.042) * A + ad), 0.035);
    S(ellipsoid(add(mix3(sh, el, 0.48), [0, 0.006, 0.014]), [armL * 0.3, (female ? 0.036 : 0.046) * A + ad, (female ? 0.036 : 0.046) * A + ad]), 0.03);   // biceps
    S(ellipsoid(add(mix3(sh, el, 0.5), [0, 0.0, -0.016]), [armL * 0.32, (female ? 0.034 : 0.042) * A + ad, (female ? 0.032 : 0.04) * A + ad]), 0.03);   // triceps
    S(capsule(el, wr, (female ? 0.037 : 0.044) * A + ad, (female ? 0.026 : 0.03) * A + ad, 1, 1), 0.03);
    S(ellipsoid(add(mix3(el, wr, 0.28), [0, 0.004, 0]), [foreL * 0.3, (female ? 0.036 : 0.044) * A + ad, (female ? 0.034 : 0.042) * A + ad]), 0.03);   // forearm muscle
    // legs
    S(ellipsoid(add(up, [sg * 0.01, -0.035, -0.07]), [(female ? 0.095 : 0.085) * A, (female ? 0.09 : 0.08) * A, (female ? 0.075 : 0.065) * A]), 0.06);   // glute
    S(capsule(add(up, [sg * 0.006, 0.02, 0]), kn, (female ? 0.096 : 0.092) * A + ad, (female ? 0.052 : 0.055) * A + ad), 0.05);
    S(ellipsoid(add(mix3(up, kn, 0.45), [sg * 0.008, 0, 0.022]), [(female ? 0.07 : 0.072) * A + ad, len(sub(kn, up)) * 0.32, (female ? 0.064 : 0.066) * A + ad]), 0.04);   // quads
    S(capsule(kn, add(an, [0, 0.03, 0]), (female ? 0.05 : 0.053) * A + ad, (female ? 0.032 : 0.034) * A + ad), 0.035);
    S(ellipsoid(add(mix3(kn, an, 0.3), [0, 0, -0.028]), [(female ? 0.044 : 0.048) * A + ad, len(sub(an, kn)) * 0.22, (female ? 0.042 : 0.046) * A + ad]), 0.03);   // calf
    if (armour) {
      // armoured boots and plates over the joints
      const fwd = sub(toe, an); S(capsule(add(an, [0, -0.02, -0.015]), add(toe, [0, -0.035, 0.03]), 0.058, 0.048, 1.15, 1), 0.04);
      S(capsule(add(an, [0, 0.0, -0.02]), add(an, [0, 0.16, -0.01]), 0.058, 0.054, 1.05, 1.1), 0.04);
      S(ellipsoid(add(kn, [0, 0.01, 0.045]), [0.052, 0.06, 0.035]), 0.02);   // knee cap
      S(ellipsoid(add(el, [sg * 0.01, 0, -0.035]), [0.04, 0.042, 0.03]), 0.015);   // elbow cop
      S(ellipsoid(add(sh, [sg * 0.03, 0.03, 0]), [0.085, 0.06, 0.085]), 0.03);   // pauldron
      S(capsule(mix3(el, wr, 0.15), mix3(el, wr, 0.95), 0.05, 0.043, 1, 1), 0.012);   // gauntlet
      void fwd;
    }
  });
  const cuts = [];
  if (armour) {
    S(ellipsoid(o('Spine2', [0, 0.0, 0.03]), [0.19, 0.17, 0.13]), 0.03);   // chest plate
    S(ellipsoid(o('Spine1', [0, -0.03, 0.03]), [0.12, 0.1, 0.1]), 0.03);   // ab plate
    S(ellipsoid(o('Spine2', [0.075, 0.02, 0.09]), [0.085, 0.065, 0.055]), 0.02); S(ellipsoid(o('Spine2', [-0.075, 0.02, 0.09]), [0.085, 0.065, 0.055]), 0.02);   // pectoral plates
    cuts.push({ f: ellipsoid(o('Spine2', [0, -0.005, 0.165]), [0.05, 0.05, 0.03]), k: 0.006 });   // the reactor's socket
  }
  return { shapes: s, cuts };
}
function helmetShapes(J) {   // a rigid helmet grown round the head joint
  const hd = J.Head, top = add(hd, [0, 0.105, 0.0]), s = [];
  s.push({ f: ellipsoid(add(hd, [0, 0.1, -0.005]), [0.112, 0.13, 0.132]), k: 0 });
  s.push({ f: ellipsoid(add(hd, [0, 0.045, 0.045]), [0.098, 0.1, 0.1]), k: 0.03 });   // face mass
  s.push({ f: capsule(add(hd, [0, -0.01, 0.075]), add(hd, [0, 0.07, 0.11]), 0.06, 0.07, 1.25, 0.7), k: 0.04 });   // jaw and faceplate
  s.push({ f: capsule(add(hd, [0, -0.035, -0.01]), add(hd, [0, 0.02, -0.02]), 0.07, 0.085, 1.1, 1), k: 0.04 });   // neck seal
  void top;
  return { shapes: s, cuts: [] };
}

/* ── skin weights: every vertex follows the nearest bones, blended across the joints ── */
const SEGS = [['Hips', 'Spine'], ['Spine', 'Spine1'], ['Spine1', 'Spine2'], ['Spine2', 'Neck'], ['Neck', 'Head'], ['Head', null],
  ['LeftShoulder', 'LeftArm'], ['LeftArm', 'LeftForeArm'], ['LeftForeArm', 'LeftHand'], ['LeftHand', 'LeftHandMiddle1'],
  ['RightShoulder', 'RightArm'], ['RightArm', 'RightForeArm'], ['RightForeArm', 'RightHand'], ['RightHand', 'RightHandMiddle1'],
  ['LeftUpLeg', 'LeftLeg'], ['LeftLeg', 'LeftFoot'], ['LeftFoot', 'LeftToeBase'], ['LeftToeBase', null],
  ['RightUpLeg', 'RightLeg'], ['RightLeg', 'RightFoot'], ['RightFoot', 'RightToeBase'], ['RightToeBase', null]];
const GROUP = { Hips: 'torso', Spine: 'torso', Spine1: 'torso', Spine2: 'torso', LeftShoulder: 'torso', RightShoulder: 'torso', Neck: 'head', Head: 'head', LeftHand: 'LeftForeArm', RightHand: 'RightForeArm', LeftToeBase: 'LeftFoot', RightToeBase: 'RightFoot' };
function skinWeights(pos, info, rigid) {
  const n = pos.length / 3, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), gap = new Float32Array(n), J = info.J;
  const segs = SEGS.filter((s) => J[s[0]]).map((s) => { const a = J[s[0]], b = s[1] && J[s[1]] ? J[s[1]] : add(a, s[0] === 'Head' ? [0, 0.15, 0] : [0, -0.02, 0.06]); return { i: info.IDX[s[0]], a, b, name: s[0] }; });
  const hipY = J.Hips[1], shX = Math.abs(J.LeftArm[0]);
  for (let v = 0; v < n; v++) {
    const p = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
    if (rigid != null) { si[v * 4] = rigid; sw[v * 4] = 1; continue; }
    const ds = [];
    segs.forEach((s) => {
      // keep the torso off the arm bones and the legs off each other
      const ax = Math.abs(p[0]);
      if (/Arm|Hand/.test(s.name) && !/Shoulder/.test(s.name) && ax < shX - 0.04) return;
      if (/Shoulder/.test(s.name) && ax < shX * 0.35) return;
      if (/Leg|Foot|Toe/.test(s.name) && ((s.name.startsWith('Left') ? 1 : -1) * Math.sign(J.LeftUpLeg[0]) * p[0] < -0.03 || p[1] > hipY + 0.02)) return;
      const ba = sub(s.b, s.a), t = clamp(dot(sub(p, s.a), ba) / dot(ba, ba), 0, 1), d = len(sub(p, add(s.a, mul(ba, t))));
      ds.push([s.i, d]);
    });
    ds.sort((a, b) => a[1] - b[1]); const top = ds.slice(0, 4), d0 = top[0][1];
    let tot = 0; const w = top.map(([i, d]) => { const x = Math.max(0, 1 - (d - d0) / 0.06); const ww = x * x * (3 - 2 * x); tot += ww; return ww; });
    const grp = {}; for (let k = 0; k < 4; k++) { if (k < top.length) { si[v * 4 + k] = top[k][0]; sw[v * 4 + k] = w[k] / tot; const gname = GROUP[info.sk.bones[top[k][0]].name] || info.sk.bones[top[k][0]].name; grp[gname] = (grp[gname] || 0) + w[k] / tot; } }
    gap[v] = 1 - Math.max(...Object.values(grp));
  }
  return { si, sw, gap };
}

/* ════════════════════ SUIT MATERIAL ════════════════════ */
// one physically based material, painted procedurally from the bind-pose position of each point
const SUIT_GLSL = `
uniform float uKind; uniform float uTime; uniform float uThrust; uniform float uReact; uniform float uPalm;
uniform vec3 uChest; uniform vec3 uBack; uniform vec3 uFace; uniform vec3 uEyeL; uniform vec3 uEyeR; uniform vec4 uLand; uniform vec4 uLand2;
varying vec3 vB; varying float vGap; varying float vPart;
float lineAA(float d, float w){ float fw = fwidth(d) * 1.2 + 1e-5; return 1.0 - smoothstep(w - fw, w + fw, abs(d)); }
float webPolar(vec2 q, float spokes, float ringStep, float w){
  float r = length(q), a = atan(q.x, q.y);
  float seg = 6.2831853 / spokes, as = mod(a + seg * 0.5, seg) - seg * 0.5;
  float spoke = lineAA(r * sin(as), w);
  float rr = r * cos(as) + abs(sin(as)) * r * 0.18; float ring = lineAA((fract(rr / ringStep + 0.5) - 0.5) * ringStep, w) * step(ringStep * 0.6, r);
  return max(spoke, ring);
}
float webLimb(float along, float around, float rad, float w, float step1){
  // threads running down the limb, crossed by gently sagging rings
  float seg = 6.2831853 / 8.0, as = mod(around + seg * 0.5, seg) - seg * 0.5;
  float lon = lineAA(as * rad, w);
  float sag = (1.0 - cos(as * 8.0 * 0.5 * 2.0)) * 0.006;
  float ring = lineAA((fract((along + sag) / step1 + 0.5) - 0.5) * step1, w);
  return max(lon, ring);
}
`;
function suitMaterial(kind, info, J) {
  const armour = kind === 'armour';
  const mat = armour ? new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.85, roughness: 0.28, clearcoat: 0.9, clearcoatRoughness: 0.12 })
    : new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.0, roughness: 0.62, sheen: new THREE.Color(0.22, 0.2, 0.24) });
  mat.skinning = true;
  const eyeL = J.LeftEye || add(J.Head, [0.032, 0.07, 0.085]), eyeR = J.RightEye || add(J.Head, [-0.032, 0.07, 0.085]);
  const U = {
    uKind: { value: armour ? 1 : 0 }, uTime: { value: 0 }, uThrust: { value: 0 }, uReact: { value: 1 }, uPalm: { value: 0.2 },
    uChest: { value: new THREE.Vector3(...add(J.Spine2, [0, -0.005, 0.14])) }, uBack: { value: new THREE.Vector3(...add(J.Spine2, [0, 0, -0.12])) },
    uFace: { value: new THREE.Vector3(...mix3(eyeL, eyeR, 0.5)) }, uEyeL: { value: new THREE.Vector3(...eyeL) }, uEyeR: { value: new THREE.Vector3(...eyeR) },
    uLand: { value: new THREE.Vector4(J.Hips[1], J.LeftLeg[1], J.Neck[1], Math.abs(J.LeftArm[0])) },   // hip y, knee y, neck y, shoulder x
    uLand2: { value: new THREE.Vector4(J.LeftFoot[1], Math.abs(J.LeftHand[0]), J.LeftArm[1], J.Spine1[1]) },   // ankle y, wrist x, shoulder y, belly y
  };
  mat.userData.U = U;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGap; attribute float aPart; varying vec3 vB; varying float vGap; varying float vPart;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvB = position; vGap = aGap; vPart = aPart;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + SUIT_GLSL)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', 'vec4 diffuseColor = vec4( diffuse, opacity );\n vec3 SC = vec3(1.0); float SRo = -1.0; float SMo = -1.0; vec3 SEm = vec3(0.0);\n' + (armour ? ARMOUR_PAINT : WEB_PAINT) + '\n diffuseColor.rgb *= SC;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += SEm;')
      .replace('#include <lights_physical_fragment>', 'if (SRo >= 0.0) roughnessFactor = SRo; if (SMo >= 0.0) metalnessFactor = SMo;\n#include <lights_physical_fragment>');
  };
  mat.customProgramCacheKey = () => 'suit-' + kind;
  return mat;
}
// the web suit: red over the chest, shoulders, arm tops, inner legs and boots; blue elsewhere; black webbing over the red
const WEB_PAINT = `
  vec3 B = vB; float hipY = uLand.x, kneeY = uLand.y, neckY = uLand.z, shX = uLand.w, ankY = uLand2.x, wrX = uLand2.y, shY = uLand2.z, bellyY = uLand2.w;
  vec3 red = vec3(0.62, 0.035, 0.05), blue = vec3(0.04, 0.09, 0.32), ink = vec3(0.015, 0.012, 0.02);
  float ax = abs(B.x), isArm = step(shX - 0.03, ax) * step(hipY + 0.15, B.y), isHead = step(neckY + 0.06, B.y) * (1.0 - isArm), isLeg = step(B.y, hipY - 0.02) * (1.0 - isArm);
  float redM = 0.0, web = 0.0;
  if (isHead > 0.5) {
    redM = 1.0; vec2 q = vec2(B.x, B.y - uFace.y); web = webPolar(q * vec2(1.0, 0.95), 12.0, 0.03, 0.0008) * step(0.0, B.z + 0.02);
    web = max(web, webPolar(vec2(B.x, B.y - uFace.y - 0.02), 12.0, 0.034, 0.0008) * step(B.z, 0.0));
    // the big mirrored eye lenses with black rims
    for (int i = 0; i < 2; i++) {
      vec3 e = i == 0 ? uEyeL : uEyeR; float sg = sign(e.x);
      vec2 d = vec2(B.x - (e.x + sg * 0.012), B.y - (e.y + 0.004)); float ca = cos(0.5 * sg), sa = sin(0.5 * sg); d = vec2(ca * d.x - sa * d.y, sa * d.x + ca * d.y);
      d.y *= (d.y < 0.0 ? 1.6 : 1.1); float r = length(d / vec2(0.027, 0.021));
      if (B.z > e.z - 0.05) { if (r < 1.0) { SC = vec3(0.95, 0.97, 1.0); SRo = 0.12; SMo = 0.25; SEm = vec3(0.16, 0.17, 0.18); web = 0.0; redM = 2.0; } else if (r < 1.3) { SC = ink; SRo = 0.35; web = 0.0; redM = 2.0; } }
    }
  } else if (isArm > 0.5) {
    float sgn = sign(B.x), along = ax - shX; vec2 c = vec2(B.y - shY, B.z);
    float around = atan(c.y, c.x);
    float hand = step(wrX - 0.01, ax);
    redM = hand > 0.5 ? 1.0 : smoothstep(-0.25, 0.25, c.x / max(length(c), 1e-4)) ;
    redM = step(0.5, redM);
    web = webLimb(along, around, 0.045, 0.0009, 0.055);
    if (hand > 0.5) web = webPolar(vec2(ax - wrX - 0.05, B.z) * 1.0, 10.0, 0.02, 0.0006);
  } else if (isLeg > 0.5) {
    float sgn = sign(B.x); vec2 c = vec2(ax - 0.09, B.z); float around = atan(c.y, c.x);
    float inner = smoothstep(0.02, -0.02, ax - 0.075 + (hipY - B.y) * 0.02);
    float boot = step(B.y, kneeY - 0.05 + 0.03 * sin(B.x * 40.0 + 1.0) * 0.0);
    redM = max(step(0.5, inner), boot);
    web = webLimb(B.y, around, 0.06, 0.0009, 0.065);
  } else {
    // torso: red down the middle and over the shoulders, blue sides
    float topK = smoothstep(shY - 0.13, shY - 0.02, B.y);
    float halfW = mix(0.085, 0.2, topK) + 0.03 * smoothstep(bellyY - 0.05, bellyY + 0.12, B.y);
    redM = step(ax, halfW) * step(hipY - 0.06, B.y);
    vec2 q = B.z > 0.0 ? vec2(B.x, B.y - uChest.y) : vec2(B.x, B.y - uBack.y);
    web = webPolar(q, 14.0, 0.05, 0.0009);
    // a slim belt of red at the waist joins the legs
    redM = max(redM, step(abs(B.y - (hipY - 0.03)), 0.0) );
  }
  if (redM < 1.5) {
    SC = mix(blue, red, redM); web *= step(0.5, redM);
    SC = mix(SC, ink, web * 0.85); SRo = mix(0.58, 0.3, web);
    // woven fabric: a fine hex grain in the colour
    vec2 gq = B.xy * 900.0 + B.z * 600.0; float grain = sin(gq.x) * sin(gq.y * 0.866 + gq.x * 0.5);
    SC *= 0.94 + 0.06 * grain; SC *= 1.0 - vGap * 0.15;
  }
`;
// the armour: candy crimson with gold, dark flexible joints, panel lines, glowing reactor, palms and eyes
const ARMOUR_PAINT = `
  vec3 B = vB; float hipY = uLand.x, kneeY = uLand.y, neckY = uLand.z, shX = uLand.w, ankY = uLand2.x, wrX = uLand2.y, shY = uLand2.z, bellyY = uLand2.w;
  vec3 red = vec3(0.66, 0.035, 0.035), gold = vec3(0.92, 0.66, 0.26), dark = vec3(0.07, 0.07, 0.08);
  float ax = abs(B.x), isArm = step(shX - 0.03, ax) * step(hipY + 0.15, B.y), isLeg = step(B.y, hipY - 0.02) * (1.0 - isArm);
  vec3 col = red; float rough = 0.22, metal = 0.85;
  float panel = 0.0;
  if (vPart > 0.5) {
    // helmet: gold faceplate, crimson shell, glowing eye slits
    vec3 d = B - uFace; float front = smoothstep(0.02, 0.06, B.z - uFace.z + 0.09);
    float plate = front * step(abs(d.x), 0.062 + 0.02 * smoothstep(-0.06, -0.1, d.y)) * step(d.y, 0.05) * step(-0.115, d.y);
    col = mix(red, gold, plate);
    panel = max(panel, lineAA(abs(d.x) - (0.062 + 0.02 * smoothstep(-0.06, -0.1, d.y)), 0.0012) * front * step(d.y, 0.05) * step(-0.115, d.y));
    panel = max(panel, lineAA(d.y - 0.05, 0.0012) * front * step(abs(d.x), 0.08));
    panel = max(panel, lineAA(d.y + 0.045, 0.001) * front * step(abs(d.x), 0.03));   // mouth line
    for (int i = 0; i < 2; i++) {
      vec3 e = i == 0 ? uEyeL : uEyeR; float sg = sign(e.x);
      vec2 q = vec2(B.x - e.x - sg * 0.004, B.y - e.y + 0.002); q.y += q.x * sg * 0.28;
      float slit = step(abs(q.x), 0.024) * step(abs(q.y), 0.0065 - abs(q.x) * 0.06);
      if (slit > 0.5 && B.z > e.z - 0.02) { col = vec3(0.85, 0.95, 1.0); SEm = vec3(0.75, 0.92, 1.0) * 2.4; rough = 0.2; metal = 0.0; }
    }
  } else if (isArm > 0.5) {
    float hand = step(wrX - 0.005, ax); vec2 c = vec2(B.y - shY, B.z); float up = c.x / max(length(c), 1e-4);
    col = mix(gold, red, smoothstep(-0.35, -0.1, up));
    if (hand > 0.5) { col = red; float palm = smoothstep(0.004, -0.004, B.y - shY + 0.004); vec2 pc = vec2(ax - wrX - 0.045, B.z); float pr = length(pc);
      if (palm > 0.5 && pr < 0.02) { col = vec3(0.7, 0.8, 0.9); SEm = vec3(0.55, 0.85, 1.0) * (0.25 + uPalm * 5.0) * smoothstep(0.02, 0.004, pr); metal = 0.4; }
      else if (palm > 0.5) col = mix(dark, red, 0.25); }
    panel = max(panel, lineAA(fract((ax - shX) / 0.09) - 0.5, 0.012) * 0.7);
  } else if (isLeg > 0.5) {
    float inner = smoothstep(0.02, -0.02, ax - 0.07);
    col = mix(red, gold, inner * step(kneeY + 0.06, B.y));
    panel = max(panel, lineAA(B.y - (kneeY + 0.08), 0.0012)); panel = max(panel, lineAA(B.y - (kneeY - 0.07), 0.0012)); panel = max(panel, lineAA(B.y - (ankY + 0.18), 0.0012));
    if (B.y < ankY - 0.03) { float sole = smoothstep(0.012, 0.0, B.y - 0.012); col = mix(col, dark, sole); SEm = vec3(1.0, 0.75, 0.45) * uThrust * 3.0 * sole; }
  } else {
    // torso: gold abdomen, crimson chest, reactor
    float abs1 = step(B.y, uChest.y - 0.1) * step(hipY + 0.03, B.y) * step(ax, 0.11) * step(0.0, B.z);
    col = mix(red, gold, abs1);
    panel = max(panel, lineAA(B.y - (uChest.y - 0.1), 0.0012) * step(0.0, B.z)); panel = max(panel, lineAA(ax - 0.11, 0.0012) * step(B.y, uChest.y - 0.1) * step(hipY + 0.03, B.y) * step(0.0, B.z));
    panel = max(panel, lineAA(fract((B.y - hipY) / 0.045) - 0.5, 0.03) * abs1 * 0.8);
    panel = max(panel, lineAA(B.y - (hipY + 0.03), 0.0014));
    panel = max(panel, lineAA(abs(B.x) - 0.002, 0.0012) * step(uChest.y + 0.04, B.y) * step(0.0, B.z) * 0.6);
    vec2 rq = vec2(B.x - uChest.x, B.y - uChest.y); float rr = length(rq);
    if (B.z > 0.0 && rr < 0.056) {
      float ring = smoothstep(0.05, 0.047, rr) * (1.0 - smoothstep(0.038, 0.035, rr)); float core = smoothstep(0.024, 0.016, rr);
      float spokes = step(0.5, fract(atan(rq.x, rq.y) * 1.5915 + 0.25)) * step(0.024, rr) * step(rr, 0.037);
      col = mix(vec3(0.75, 0.78, 0.82), vec3(0.85, 0.95, 1.0), core); metal = 0.6; rough = 0.25;
      SEm = vec3(0.55, 0.85, 1.0) * uReact * (core * 3.5 + ring * 1.6 + spokes * 0.8);
      if (rr > 0.05) { col = dark; SEm = vec3(0.0); }
    }
  }
  col = mix(col, dark, smoothstep(0.25, 0.55, vGap) * (1.0 - vPart));
  rough = mix(rough, 0.6, smoothstep(0.25, 0.55, vGap) * (1.0 - vPart));
  col = mix(col, col * 0.12, panel);
  SC = col; SRo = rough; SMo = metal;
`;

/* ════════════════════ BUILDING A SUIT FOR AN AVATAR ════════════════════ */
const CACHE = {};
function buildSuitGeometry(info, kind) {
  const key = info.who + ':' + kind; if (CACHE[key]) return CACHE[key];
  const t0 = performance.now(), J = info.J, female = info.who === 'M', armour = kind === 'armour';
  const { shapes, cuts } = bodyShapes(J, female, armour);
  const f = blend(shapes, cuts);
  // bounds: everything except the hands (the avatar's own hands wear the gloves)
  const wx = Math.abs(J.LeftHand[0]) + (armour ? 0.02 : 0.012), topY = J.Head[1] + (armour ? 0.0 : 0.055);
  const fc = (x, y, z) => { let d = f(x, y, z); if (Math.abs(x) > wx) d = Math.max(d, Math.abs(x) - wx); if (!armour && y < J.LeftFoot[1] + 0.03) d = Math.max(d, J.LeftFoot[1] + 0.03 - y); if (y > topY) d = Math.max(d, y - topY); return d; };
  const bb = [-wx - 0.02, armour ? -0.02 : J.LeftFoot[1] - 0.01, -0.26, wx + 0.02, topY + 0.02, 0.28];
  const h = armour ? 0.0125 : 0.0115;
  const m = surfaceNets(fc, bb, h);
  const sk = skinWeights(m.pos, info, null);
  let pos = m.pos, nor = m.nor, idx = m.idx, si = sk.si, sw = sk.sw, gap = sk.gap, part = new Float32Array(pos.length / 3);
  if (armour) {   // the helmet, rigid on the head bone
    const hs = helmetShapes(J), hf = blend(hs.shapes, hs.cuts), hb = [J.Head[0] - 0.16, J.Head[1] - 0.09, J.Head[2] - 0.18, J.Head[0] + 0.16, J.Head[1] + 0.26, J.Head[2] + 0.2];
    const hm = surfaceNets(hf, hb, 0.0075), hk = skinWeights(hm.pos, info, info.IDX.Head), o = pos.length / 3;
    const cat = (A, Bv, T) => { const r = new T(A.length + Bv.length); r.set(A); r.set(Bv, A.length); return r; };
    pos = cat(pos, hm.pos, Float32Array); nor = cat(nor, hm.nor, Float32Array); si = cat(si, hk.si, Uint16Array); sw = cat(sw, hk.sw, Float32Array); gap = cat(gap, new Float32Array(hm.pos.length / 3), Float32Array);
    part = cat(part, new Float32Array(hm.pos.length / 3).fill(1), Float32Array); idx = idx.concat(hm.idx.map((i) => i + o));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  g.setAttribute('aGap', new THREE.BufferAttribute(gap, 1)); g.setAttribute('aPart', new THREE.BufferAttribute(part, 1));
  g.setIndex(pos.length / 3 > 65000 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1));
  g.computeBoundingSphere(); g.boundingSphere.radius += 0.6;
  CACHE[key] = g; TH.lastBuildMs = performance.now() - t0; TH.lastVerts = pos.length / 3;
  return g;
}

// reflections: the town's sky probe when the 3D world is on, otherwise a soft studio sky of our own
const paint = () => { const P = window.TownWorld && TownWorld.parts && TownWorld.parts.Paint; return P && P.mats && P.env ? P : null; };
let ownEnv = null;
function envFor(mat) {
  const P = paint();
  if (P) { P.mats.set(mat, mat); mat.envMap = P.env; mat.envMapIntensity = 1; return; }
  if (!ownEnv) {
    const sc = new THREE.Scene(), g = new THREE.SphereGeometry(50, 32, 16), col = [], pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) / 50, c = y > 0 ? [0.55 + 0.3 * y, 0.68 + 0.2 * y, 0.9] : [0.35, 0.33, 0.3]; col.push(...c); }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); sc.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
    const pm = new THREE.PMREMGenerator(C.renderer); ownEnv = pm.fromScene(sc, 0, 0.1, 100).texture; pm.dispose();
  }
  mat.envMap = ownEnv; mat.envMapIntensity = 0.9;
}
const HIDE_WEB = /look|shoes|hair|glasses|Eyelash|EyeAO|Teeth|Tongue/i, HIDE_ARM = /look|shoes|hair|glasses|Eyelash|EyeAO|Teeth|Tongue|Head_Mesh|Eye_Mesh/i;
function wear(av, kind) {
  if (!av || !av.userData) return false;
  strip(av);
  if (!kind) return true;
  const info = bindInfo(av); if (!info) return false;
  const u = av.userData, geo = buildSuitGeometry(info, kind), mat = suitMaterial(kind, info, info.J);
  const suit = new THREE.SkinnedMesh(geo, mat); suit.name = 'HeroSuit'; suit.frustumCulled = false; suit.castShadow = true;
  info.body.parent.add(suit); suit.bind(info.sk, info.body.bindMatrix);
  const saved = []; const hide = kind === 'armour' ? HIDE_ARM : HIDE_WEB;
  u.model.traverse((o) => {
    if (!o.isMesh || o === suit) return;
    saved.push([o, o.visible, o.material]);
    if (hide.test(o.name)) o.visible = false;
    else if (o.name === 'Body_Mesh' || o.name === 'Head_Mesh') o.material = mat;   // gloves, boots and the mask share the suit's paint
    else if (o.name === 'Eye_Mesh') o.material = new THREE.MeshStandardMaterial({ color: 0xf2f5fa, metalness: 0.2, roughness: 0.12, emissive: 0x2a2c30, skinning: true });
  });
  u.suit = { kind, mesh: suit, mat, saved, info };
  envFor(mat);
  return true;
}
function strip(av) {
  const u = av && av.userData; if (!u || !u.suit) return;
  u.suit.saved.forEach(([o, vis, m]) => { o.visible = vis; o.material = m; });
  if (u.suit.mesh.parent) u.suit.mesh.parent.remove(u.suit.mesh); try { const P = paint(); if (P) P.mats.delete(u.suit.mat); } catch (e) {} u.suit.mat.dispose(); u.suit = null;
  // hand the body back to the normal walk / run / idle: the suit's flying, floating and wall poses must not linger
  u.act = null; av.rotation.set(0, av.rotation.y, 0, 'XYZ');
  if (av === C.me3d) { for (const n in W) W[n] = 0; bodyTouched = false; av.rotation.set(0, C.player.heading || 0, 0, 'XYZ'); }
}

/* ════════════════════ HOW HIGH IS THE WORLD HERE? ════════════════════ */
// the hills come from the 3D world's terrain; the town (roofs, towers, trees, the castle) is read once from above
// into a height map, so suits can land on roofs, bump into walls and climb them
const HM = { ok: false, x0: -206, z0: -226, x1: 214, z1: 136, res: 0.5, w: 0, h: 0, d: null };
const SOLIDS = [];       // tall boxes other plug-ins add (city towers, airport buildings): { x1, x2, z1, z2, top }
const TOWERS = [];       // everything tall enough to swing from or climb
TH.addSolids = (list) => { list.forEach((b) => { SOLIDS.push(b); if (b.top > 8) TOWERS.push(b); }); };
const BOX = { cx: 0, cz: -55, hx: 196, hz: 162 };
const inTownBox = (x, z) => Math.abs(x - BOX.cx) < BOX.hx - 2 && Math.abs(z - BOX.cz) < BOX.hz - 2;
function terrain(x, z) {
  const TW = window.TownWorld; if (TW && TW.terrainH) { const h = TW.terrainH(x, z); return x < C.SEA_X2 ? Math.max(h, 0) : h; }
  return 0;
}
function hmRaw(x, z) {
  if (!HM.ok) return -99; const fx = (x - HM.x0) / HM.res, fz = (z - HM.z0) / HM.res;
  if (fx < 0 || fz < 0 || fx >= HM.w - 1 || fz >= HM.h - 1) return -99;
  const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, w = HM.w, d = HM.d;
  const a = d[j * w + i], b = d[j * w + i + 1], c = d[(j + 1) * w + i], e = d[(j + 1) * w + i + 1];
  // bilinear, but never smear a roof edge into a long ramp: take the nearest when the corners disagree a lot
  const mx = Math.max(a, b, c, e), mn = Math.min(a, b, c, e);
  if (mx - mn > 1.2) return d[Math.round(fz) * w + Math.round(fx)];
  return lerp(lerp(a, b, tx), lerp(c, e, tx), tz);
}
function groundAt(x, z) {
  if (HM.wait && !HM.ok) { const P = C.player; if (C.ride || ST.kind || (P.y || 0) > 8) { const f = HM.wait; HM.wait = null; f(); } }   // phones measure the roofs the first time someone flies or wears a suit
  let g = inTownBox(x, z) ? 0 : terrain(x, z);
  if (x < C.SEA_X2) g = Math.max(g, 0);
  const h = hmRaw(x, z); if (h > g) g = h;
  if (window.TownMetro && TownMetro.deckY && x < 0) { const dk = TownMetro.deckY(x, z); if (dk > g) g = dk; }
  if (window.TownLand && TownLand.waterAt && (x > 200 || z < -700 || z > 200)) { const wl = TownLand.waterAt(x, z); if (wl > g) g = wl; }   // stand on rivers and the lake rather than sink into them
  for (let i = 0; i < SOLIDS.length; i++) { const b = SOLIDS[i]; if (x > b.x1 && x < b.x2 && z > b.z1 && z < b.z2 && b.top > g) g = b.top; }
  return g;
}
TH.groundAt = groundAt;
/* seen from high above, strip by strip, so neither the picture nor the memory of a phone chokes on the whole town at once */
function* buildHeightMap() {
  const PHONE = !!(window.TownFlow && TownFlow.phone), STRIPS = 12, held = (g) => !!(g && g._listeners && g._listeners.dispose && g._listeners.dispose.length);
  const R = C.renderer, sc = C.scene, W = Math.round((HM.x1 - HM.x0) / HM.res), H = Math.round((HM.z1 - HM.z0) / HM.res);
  const cx = (HM.x0 + HM.x1) / 2, cz = (HM.z0 + HM.z1) / 2, alt = 12000;
  const cam = new THREE.PerspectiveCamera(2 * Math.atan((HM.z1 - HM.z0) / 2 / alt) * 180 / PI, W / H, alt - 600, alt + 60);
  cam.position.set(cx, alt, cz); cam.up.set(0, 0, -1); cam.lookAt(cx, 0, cz); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, extensions: { fragDepth: true },
    vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying float vY;
void main(){
#include <begin_vertex>
  vec4 wp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  wp = instanceMatrix * wp;
#endif
  wp = modelMatrix * wp; vY = wp.y;
#include <project_vertex>
#include <logdepthbuf_vertex>
}`,
    fragmentShader: `#include <logdepthbuf_pars_fragment>
varying float vY;
void main(){
#include <logdepthbuf_fragment>
  float v = clamp((vY + 20.0) / 400.0, 0.0, 0.99999); vec3 e = fract(v * vec3(1.0, 255.0, 65025.0)); e.xy -= e.yz / 255.0; gl_FragColor = vec4(e, 1.0); }` });
  // only solid, still things: no sky, sea, hills, people, trains, particles or glass sheets bigger than the town
  const pxAll = new Uint8Array(W * H * 4);
  for (let strip = 0; strip < STRIPS; strip++) {
  const j0 = Math.round(strip * H / STRIPS), j1 = Math.round((strip + 1) * H / STRIPS), sh = j1 - j0; cam.setViewOffset(W, H, 0, H - j1, W, sh); cam.updateProjectionMatrix();
  const hidden = [], had = new Set(), fresh = new Set(), far = [], back = [window.TownBatch && TownBatch.aside && TownBatch.aside(), window.TownDetail && TownDetail.aside(), PHONE && window.TownPerf && TownPerf.showAll && TownPerf.showAll()].filter(Boolean);   // phones: everything that was left out for speed takes part
  const skip = new Set(); if (C.me3d) skip.add(C.me3d); C.remotes && C.remotes.forEach((r) => r.av && skip.add(r.av));
  try { (window.__rail && window.__rail.TRAINS || []).forEach((t) => t.cars.forEach((c) => skip.add(c.g))); } catch (e) {}
  sc.traverse((o) => {
    if (!o.visible) return; if (PHONE && o._sm === 1 && o.layers.mask === 0) { far.push(o); o.layers.mask = o._mask; }
    let off = skip.has(o) || o.isPoints || o.isSprite || o.isLine || o.isSkinnedMesh;
    if (!off && o.isMesh) { const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const s = new THREE.Vector3(); o.getWorldScale(s); if (g.boundingSphere && g.boundingSphere.radius * Math.max(s.x, s.y, s.z) > 1500) off = true; if (o.material && (o.material.transparent && o.material.opacity < 0.5)) off = true; if (o.material && o.material.isShaderMaterial && !o.isInstancedMesh && o.material.depthWrite === false) off = true; }
    if (off) { hidden.push(o); o.visible = false; } else if (PHONE && o.geometry) (held(o.geometry) ? had : fresh).add(o.geometry);
  });
  const rt = new THREE.WebGLRenderTarget(W, sh, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const fog = sc.fog, bg = sc.background, ov = sc.overrideMaterial, cc = R.getClearColor(new THREE.Color()), ca = R.getClearAlpha();
  sc.fog = null; sc.background = null; sc.overrideMaterial = mat; R.setClearColor(0x000000, 0);
  // the 3D world wraps render(): call the original so post effects don't run
  const render = R.render;
  try { R.setRenderTarget(rt); R.clear(); render.call(R, sc, cam); } finally { R.setRenderTarget(null); sc.fog = fog; sc.background = bg; sc.overrideMaterial = ov; R.setClearColor(cc, ca); hidden.forEach((o) => { o.visible = true; }); far.forEach((o) => { o.layers.mask = 0; }); back.forEach((f) => f()); }
  const part = new Uint8Array(W * sh * 4); R.readRenderTargetPixels(rt, 0, 0, W, sh, part); pxAll.set(part, j0 * W * 4); rt.dispose(); fresh.forEach((g) => { if (held(g)) g.dispose(); });
  yield;
  }
  const px = pxAll; mat.dispose();
  const raw = new Float32Array(W * H);
  // the camera looks down with "up" = -z, so image rows run from z1 (bottom row 0) to z0
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = ((j) * W + i) * 4; const a = px[k + 3];
    const v = a ? px[k] / 255 + px[k + 1] / 65025 + px[k + 2] / 16581375 : 0;
    const y = a ? v * 400 - 20 : 0; const z = HM.z1 - (j + 0.5) * HM.res, row = Math.round((z - HM.z0) / HM.res);
    if (row >= 0 && row < H) raw[row * W + i] = Math.max(0, y); if (i === W - 1) yield;
  }
  // open by one cell: lamp posts, flag poles and thin wires drop out; walls and roofs stay
  const er = new Float32Array(W * H), d = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let m = 1e9; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const ii = clamp(i + a, 0, W - 1), jj = clamp(j + b, 0, H - 1); m = Math.min(m, raw[jj * W + ii]); } er[j * W + i] = m; if (i === W - 1) yield; }
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { let m = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const ii = clamp(i + a, 0, W - 1), jj = clamp(j + b, 0, H - 1); m = Math.max(m, er[jj * W + ii]); } d[j * W + i] = Math.min(m, raw[j * W + i] + 0.01); if (i === W - 1) yield; }
  HM.w = W; HM.h = H; HM.d = d; HM.ok = true;
  // tall things in town (houses, the castle, towers, the wheel): 3 m cells of the height map that stand above 7 m
  const CS = 3;
  for (let z = HM.z0; z < HM.z1 - CS; z += CS) for (let x = HM.x0; x < HM.x1 - CS; x += CS) {
    if (x === HM.x0) yield;
    let top = 0, n = 0; for (let b = 0; b < 6; b++) for (let a = 0; a < 6; a++) { const h = hmRaw(x + (a + 0.5) * CS / 6, z + (b + 0.5) * CS / 6); if (h > 7) n++; top = Math.max(top, h); }
    if (top > 7 && n >= 12) TOWERS.push({ x1: x, x2: x + CS, z1: z, z2: z + CS, top, town: true });
  }
}

/* ════════════════════ INPUT ════════════════════ */
const IN = { up: false, down: false, fire: false, zip: false, boost: false, fireT0: 0 };
const isTyping = (e) => e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
function keyFor(e, on) {
  if (!ST.kind || isTyping(e) || C.overlayOpen) return;
  if (C.player.out < 0.5 && ST.mode === 'off') return;   // indoors the suit is just clothes
  const k = e.code;
  if (k === 'Space') { if (on && !e.repeat) jumpPress(); IN.up = on; e.preventDefault(); e.stopImmediatePropagation(); }
  else if (k === 'KeyC' || k === 'ControlLeft' || k === 'ControlRight') { IN.down = on; if (on) e.preventDefault(); }
  else if (k === 'KeyF') { if (on && !IN.fire) firePress(); else if (!on && IN.fire) fireRelease(); IN.fire = on; e.preventDefault(); }
  else if (k === 'KeyQ') { if (on && !e.repeat) zipPress(); }
  else if (k === 'KeyX') { if (on && !e.repeat) landPress(); }
}

/* ════════════════════ THE SUIT'S STATE ════════════════════ */
const ST = { kind: null, mode: 'off', vel: null, anchor: null, rope: 0, wall: null, zip: null, aimT: 0, aimDir: null, aimHand: 1, beamT: 0, thrust: 0, land: 0, bank: 0, pitch: 0, t: 0, lastG: 0, uni: 0, webHand: 1, climbPh: 0, reveal: 1 };
const G = 22;
const isArmour = () => ST.kind === 'armour';
TH.aloft = () => !!ST.kind && ST.mode !== 'off' && C.player.y > 4;
TH.state = () => ({ kind: ST.kind, mode: ST.mode, y: C.player.y, v: ST.vel ? ST.vel.length() : 0 });

function startCtl(mode) {
  const P = C.player;
  if (!C.ride || !C.ride.hero) {
    const sp = P.speed || 0; ST.vel.set(Math.sin(P.heading) * sp, 0, Math.cos(P.heading) * sp);
    C.startRide({ hero: true, noJoyExit: true, sitting: false, canExit: () => false, step: ctlStep, exit: ctlExit });
  }
  setMode(mode);
}
function ctlExit() { ST.mode = 'off'; ST.anchor = null; ST.zip = null; ST.wall = null; FX.web.visible = false; resetBody(); }
function setMode(m) {
  const was = ST.mode; ST.mode = m; ST.t = 0;
  if (m === 'fly' && was !== 'fly') { C.camGoal = { dist: 6.8, pitch: 0.16 }; }
  if (m === 'swing' && was !== 'swing') { C.camGoal = { dist: 7.2, pitch: 0.12 }; }
  if (m === 'ground' && (was === 'fly' || was === 'swing')) { C.camGoal = { dist: 5.8, pitch: 0.2 }; }
}
// back to the town's own walking when standing in the streets
function handBack() {
  const P = C.player;
  if (!inTownBox(P.x, P.z) || hmRaw(P.x, P.z) > 0.6) return false;
  P.y = 0; ST.mode = 'off'; C.endRide(); return true;
}

function wish(mx, my) {   // joystick / WASD → a world direction, relative to the camera
  const sy = Math.sin(C.camYaw), cy = Math.cos(C.camYaw);
  return [-sy * my + cy * mx, -cy * my - sy * mx];
}
const camFwd = () => { const v = new THREE.Vector3(); C.camera.getWorldDirection(v); return v; };

function ctlStep(dt, mx, my) {
  dt = Math.min(dt, 0.05); ST.t += dt;
  const P = C.player, V = ST.vel, [wx, wz] = wish(mx, my), wl = Math.hypot(wx, wz), boost = IN.boost || !!(C.keys.ShiftLeft || C.keys.ShiftRight);
  const g0 = groundAt(P.x, P.z);
  switch (ST.mode) {
    case 'fly': {
      const maxH = boost ? 78 : 17, up = (IN.up ? 1 : 0) - (IN.down ? 1 : 0), vmax = boost ? 26 : 12;
      const tx = wx * maxH, tz = wz * maxH, ty = up * vmax;
      const kh = 1 - Math.exp(-dt * (boost ? 1.3 : 2.4)), kv = 1 - Math.exp(-dt * 3.0);
      const ax = (tx - V.x) * kh / dt, az = (tz - V.z) * kh / dt;
      V.x += (tx - V.x) * kh; V.z += (tz - V.z) * kh; V.y += (ty - V.y) * kv;
      ST.thrust = clamp(0.45 + Math.hypot(ax, az) / 30 + Math.max(0, up) * 0.4 + (boost && wl > 0.2 ? 0.5 : 0), 0, 1.6);
      // banking into turns, pitching into speed
      const hs = Math.hypot(V.x, V.z), side = (ax * V.z - az * V.x) / Math.max(hs, 1);
      ST.bank += (clamp(-side / 22, -0.9, 0.9) - ST.bank) * (1 - Math.exp(-dt * 4));
      ST.pitch += (clamp(hs / 26, 0, 1) * (boost ? 1.45 : 1.15) - ST.pitch) * (1 - Math.exp(-dt * 3));
      moveWithCollisions(dt, true);
      const g = groundAt(P.x, P.z);
      if (hs > 1.5) turnTo(Math.atan2(V.x, V.z), dt, 5); else turnTo(C.camYaw + PI, dt, 3);
      if (P.y - g < 0.25 && IN.down && hs < 6) { P.y = g; V.set(0, 0, 0); ST.thrust = 0; setMode('ground'); landFx(false); if (handBack()) return; }
      P.y = Math.min(P.y, 1800);
      break;
    }
    case 'swing': {
      V.y -= G * dt; V.x += wx * 6 * dt; V.z += wz * 6 * dt;
      if (IN.up) V.y += 6 * dt;   // pump
      P.x += V.x * dt; P.y += V.y * dt; P.z += V.z * dt;
      const A = ST.anchor, dx = P.x - A.x, dy = P.y + 1.2 - A.y, dz = P.z - A.z, L = Math.hypot(dx, dy, dz);
      ST.rope = Math.max(6, ST.rope - dt * 2.5);   // reel in a little: swings speed up
      if (L > ST.rope) { const k = ST.rope / L; P.x = A.x + dx * k; P.y = A.y + dy * k - 1.2; P.z = A.z + dz * k; const nx = dx / L, ny = dy / L, nz = dz / L, r = V.x * nx + V.y * ny + V.z * nz; if (r > 0) { V.x -= nx * r; V.y -= ny * r; V.z -= nz * r; } }
      const g = groundAt(P.x, P.z);
      if (P.y < g) { if (g - (P.y - V.y * dt) > 1.2) { wallHit(); } else { P.y = g; if (V.y < 0) V.y = 0; } }
      const hs = Math.hypot(V.x, V.z); if (hs > 1) turnTo(Math.atan2(V.x, V.z), dt, 6);
      if (!IN.fire) release(); else if (A.y < P.y + 1) release();
      break;
    }
    case 'zip': {
      const Z = ST.zip, dx = Z.x - P.x, dy = Z.y - P.y, dz = Z.z - P.z, L = Math.hypot(dx, dy, dz), sp = 34;
      if (L < 1.1 || ST.t > 4) { P.x = Z.x; P.y = Z.y; P.z = Z.z; V.set(dx / L * 3, 2, dz / L * 3); setMode('ground'); ST.land = 0.5; webSfx(0.4); break; }
      V.set(dx / L * sp, dy / L * sp, dz / L * sp); P.x += V.x * dt; P.y += V.y * dt; P.z += V.z * dt; turnTo(Math.atan2(dx, dz), dt, 8);
      break;
    }
    case 'wall': {
      const Wn = ST.wall, tx = -Wn.z, tz = Wn.x, sp = boost ? 7 : 3.6;
      // forward on the stick climbs, sideways crawls along the wall
      const fwd = -(wx * Wn.x + wz * Wn.z), lat = wx * tx + wz * tz;
      P.y += fwd * sp * dt; P.x += tx * lat * sp * dt; P.z += tz * lat * sp * dt;
      ST.climbPh += (Math.abs(fwd) + Math.abs(lat)) * dt * 5;
      const inside = groundAt(P.x - Wn.x * 0.75, P.z - Wn.z * 0.75);
      turnTo(Math.atan2(-Wn.x, -Wn.z), dt, 10);
      if (inside < P.y + 0.2) {   // reached the top (or slid off the side)
        if (inside > groundAt(P.x, P.z) + 1.5 || inside > P.y - 1.4) { P.x -= Wn.x * 1.0; P.z -= Wn.z * 1.0; P.y = groundAt(P.x, P.z); V.set(0, 0, 0); setMode('ground'); ST.land = 0.35; }
        else { V.set(Wn.x * 2, 0, Wn.z * 2); setMode('air'); }
        break;
      }
      const g = groundAt(P.x, P.z); if (P.y <= g + 0.02 && fwd < 0) { P.y = g; setMode('ground'); if (handBack()) return; }
      P.y = Math.max(P.y, g);
      break;
    }
    case 'air': {
      V.y -= G * dt; V.x += wx * 7 * dt; V.z += wz * 7 * dt;
      const hs = Math.hypot(V.x, V.z); if (hs > 26) { V.x *= 26 / hs; V.z *= 26 / hs; }
      moveWithCollisions(dt, false);
      if (hs > 1) turnTo(Math.atan2(V.x, V.z), dt, 4);
      const g = groundAt(P.x, P.z);
      if (P.y <= g + 0.001) { const hard = V.y < -16; P.y = g; V.y = 0; setMode('ground'); landFx(hard); if (hard) ST.land = 0.9; if (handBack()) return; }
      break;
    }
    case 'ground': default: {
      const sp = boost ? (isArmour() ? 7.5 : 12) : (isArmour() ? 4.2 : 6.5);
      const k = 1 - Math.exp(-dt * 10); V.x += (wx * sp - V.x) * k; V.z += (wz * sp - V.z) * k; V.y = 0;
      if (ST.land > 0) { ST.land -= dt; V.x *= 0.2; V.z *= 0.2; }
      const nx = P.x + V.x * dt, nz = P.z + V.z * dt, gN = groundAt(nx, nz);
      if (gN > P.y + 0.7) {   // a wall
        if (!isArmour() && wl > 0.3 && gN > P.y + 1.6) { attachWall(nx, nz); break; }
        const gx = groundAt(nx, P.z), gz = groundAt(P.x, nz);
        if (gx <= P.y + 0.7) P.x = nx; else if (gz <= P.y + 0.7) P.z = nz; V.x *= 0.3; V.z *= 0.3;
      } else { P.x = nx; P.z = nz; }
      const g = groundAt(P.x, P.z);
      if (g < P.y - 0.6) { setMode('air'); break; }
      P.y += (g - P.y) * Math.min(1, dt * 18);
      const hs = Math.hypot(V.x, V.z); if (hs > 0.4) turnTo(Math.atan2(V.x, V.z), dt, 12);
      P.speed = hs; ST.walkSp = hs;
      if (handBack()) return;
      break;
    }
  }
  P.fl = 0;
}
function turnTo(h, dt, rate) { const P = C.player; P.heading += wrapA(h - P.heading) * Math.min(1, dt * rate); }
function moveWithCollisions(dt, flying) {
  const P = C.player, V = ST.vel, nx = P.x + V.x * dt, ny = P.y + V.y * dt, nz = P.z + V.z * dt, g = groundAt(nx, nz);
  if (ny >= g - 0.05 || g - P.y < 0.9) { P.x = nx; P.z = nz; P.y = Math.max(ny, g); if (P.y === g && V.y < 0) V.y = 0; return; }
  // something tall in the way: slide along it if we can, otherwise stop and bounce a little
  if (!flying && !isArmour() && g > ny + 1.5) { attachWall(nx, nz); return; }
  const gx = groundAt(nx, P.z), gz = groundAt(P.x, nz);
  if (gx <= ny + 0.3) { P.x = nx; V.z *= -0.15; } else if (gz <= ny + 0.3) { P.z = nz; V.x *= -0.15; } else { const hs = Math.hypot(V.x, V.z); V.x *= -0.2; V.z *= -0.2; if (hs > 12) { bump(hs); } }
  P.y = Math.max(ny, groundAt(P.x, P.z));
}
function wallHit() { const P = C.player, V = ST.vel; if (!isArmour()) { attachWall(P.x + V.x * 0.05, P.z + V.z * 0.05); return; } V.multiplyScalar(-0.2); }
function attachWall(nx, nz) {
  const P = C.player, gx = groundAt(nx, P.z), gz = groundAt(P.x, nz);
  let n;
  if (gx > P.y + 1.2 && (gz <= P.y + 1.2 || Math.abs(nx - P.x) >= Math.abs(nz - P.z))) n = { x: -Math.sign(nx - P.x) || 1, z: 0 };
  else n = { x: 0, z: -Math.sign(nz - P.z) || 1 };
  // snap close to the wall face
  for (let i = 0; i < 12; i++) { if (groundAt(P.x - n.x * 0.1, P.z - n.z * 0.1) > P.y + 0.5) break; P.x -= n.x * 0.1; P.z -= n.z * 0.1; }
  ST.wall = n; ST.vel.set(0, 0, 0); setMode('wall'); if (!C.ride || !C.ride.hero) startCtl('wall');
}
function bump(sp) { shake(Math.min(1, sp / 40)); sfxNoise(0.25, 300, 0.7, 0.35, 'lowpass'); sparks(C.player.x, C.player.y + 1, C.player.z, 30, 0xffb060); }
function release() {
  const V = ST.vel, hs = Math.hypot(V.x, V.z) || 1; V.x += V.x / hs * 3; V.z += V.z / hs * 3; V.y = Math.max(V.y, 0) + 5.5;
  ST.anchor = null; FX.web.visible = false; setMode('air');
}

/* ── the buttons: jump / take off, fire / web, zip, land ── */
function jumpPress() {
  const P = C.player;
  if (isArmour()) {
    if (ST.mode === 'fly') return;   // held: climbing
    startCtl('fly'); ST.vel.y = Math.max(ST.vel.y, 7); ST.thrust = 1.2; thrustSfx(1); toastOnce('fly', '🚀 Flying! Space up · C down · Shift for full thrust · F to fire · X to land');
    return;
  }
  if (ST.mode === 'swing') { release(); ST.vel.y += 4; return; }
  if (ST.mode === 'wall') { const n = ST.wall; ST.vel.set(n.x * 7, 8, n.z * 7); setMode('air'); return; }
  if (ST.mode === 'air' || ST.mode === 'zip') return;
  const sp = Math.min(P.speed || Math.hypot(ST.vel.x, ST.vel.z) || 0, 12);
  startCtl('air'); ST.vel.set(Math.sin(P.heading) * sp * 1.15, 11.5, Math.cos(P.heading) * sp * 1.15); webSfx(0.15, 220);
}
function landPress() { if (ST.mode === 'fly') { IN.down = true; setTimeout(() => { IN.down = false; }, 900); } }
function firePress() {
  IN.fireT0 = performance.now();
  if (isArmour()) { repulsor(); return; }
  // web: grab something tall ahead and swing
  const P = C.player, f = camFwd(), hs = Math.hypot(f.x, f.z) || 1, dir = [f.x / hs, f.z / hs];
  const a = findAnchor(P, dir);
  if (!a) { webShot(); toastOnce('noweb', '🕸 Nothing tall enough to swing from here — head for the tall buildings'); return; }
  ST.anchor = a; const dx = P.x - a.x, dy = P.y + 1.2 - a.y, dz = P.z - a.z; ST.rope = Math.hypot(dx, dy, dz) * 0.92; ST.webHand = -ST.webHand;
  if (!C.ride || !C.ride.hero) startCtl('swing'); else setMode('swing');
  if (ST.vel.y < 0) ST.vel.y *= 0.5; webSfx(0.35); toastOnce('swing', '🕸 Hold F (or 🕸) to swing · let go to fly · Q to zip to a ledge · Space to jump');
}
function fireRelease() { ST.uni = 0; }
function zipPress() {
  if (isArmour()) return;
  const P = C.player, f = camFwd(), hs = Math.hypot(f.x, f.z) || 1, dir = [f.x / hs, f.z / hs];
  const z = findLedge(P, dir); if (!z) { toastOnce('nozip', '🕸 No ledge in sight to zip to'); return; }
  ST.zip = z; ST.webHand = -ST.webHand; if (!C.ride || !C.ride.hero) startCtl('zip'); else setMode('zip'); webSfx(0.4);
}
function findAnchor(P, dir) {
  let best = null, bs = -1e9;
  const ix = P.x + dir[0] * 20, iz = P.z + dir[1] * 20;
  TOWERS.forEach((b) => {
    if (b.top < P.y + 5) return;
    const ax = clamp(ix, b.x1, b.x2), az = clamp(iz, b.z1, b.z2), dx = ax - P.x, dz = az - P.z, d = Math.hypot(dx, dz);
    if (d < 3 || d > 55) return; const al = (dx * dir[0] + dz * dir[1]) / d; if (al < 0.15) return;
    const ay = Math.min(b.top - 0.3, P.y + 14 + d * 0.35);
    if (ay < P.y + 5) return;
    const sc = al * 2.2 - Math.abs(d - 20) / 18 + Math.min(ay - P.y, 26) / 22;
    if (sc > bs) { bs = sc; best = new THREE.Vector3(ax, ay, az); }
  });
  return best;
}
function findLedge(P, dir) {
  let best = null, bs = -1e9;
  TOWERS.forEach((b) => {
    const cx = clamp(P.x + dir[0] * 25, b.x1 + 0.6, b.x2 - 0.6), cz = clamp(P.z + dir[1] * 25, b.z1 + 0.6, b.z2 - 0.6), dx = cx - P.x, dz = cz - P.z, d = Math.hypot(dx, dz);
    if (d < 2 || d > 70 || b.top < P.y - 2) return; const al = (dx * dir[0] + dz * dir[1]) / d; if (al < 0.4) return;
    const top = groundAt(cx, cz); if (top - P.y > 120) return;
    const sc = al * 3 - d / 40; if (sc > bs) { bs = sc; best = { x: cx, y: top + 0.02, z: cz }; }
  });
  return best;
}

/* ════════════════════ REPULSORS ════════════════════ */
function repulsor() {
  const P = C.player, f = camFwd(); ST.aimDir = f.clone(); ST.aimT = 0.55; ST.aimHand = -ST.aimHand;
  // from the palm, out along where the camera looks
  const hand = boneOf(C.me3d, ST.aimHand > 0 ? 'RightHand' : 'LeftHand'), o = new THREE.Vector3();
  if (hand) hand.getWorldPosition(o); else o.set(P.x, P.y + 1.4, P.z);
  const hit = rayHit(o, f, 260);
  beam(o, hit.p, 0.05, 0.22); flash(o, 1.2, 0x9fe8ff); flash(hit.p, hit.what ? 5 : 3.2, 0xbfefff); sparks(hit.p.x, hit.p.y, hit.p.z, hit.what ? 90 : 45, 0x9fe6ff);
  shake(0.12); zapSfx();
  ST.palmK = 1;
  if (hit.what && hit.what.boom) hit.what.boom();
}
function rayHit(o, d, max) {
  const p = o.clone(); let best = null, bd = max;
  DRONES.forEach((dr) => { if (!dr.alive) return; const oc = dr.g.position.clone().sub(o), t = oc.dot(d); if (t < 0 || t > bd) return; const q = o.clone().addScaledVector(d, t); if (q.distanceTo(dr.g.position) < 0.9) { bd = t; best = dr; } });
  for (let t = 1; t < bd; t += t < 30 ? 0.5 : 1.5) { p.copy(o).addScaledVector(d, t); if (p.y < groundAt(p.x, p.z)) { bd = t; best = null; break; } }
  return { p: o.clone().addScaledVector(d, bd), what: best };
}

/* ════════════════════ EFFECTS: beams, flames, sparks, webs ════════════════════ */
const LOGV = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', LOGVM = '\n#include <logdepthbuf_vertex>\n', LOGF = '#include <logdepthbuf_pars_fragment>\n', LOGFM = '\n#include <logdepthbuf_fragment>\n';
const FX = { beams: [], flashes: [], web: null };
let SPK = null, SHAKE = 0;
function fxBuild() {
  const scene = C.scene;
  // a soft glowing beam (fresnel falloff), reused from a small pool
  const bg = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true); bg.translate(0, 0.5, 0);
  FX.beamMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, extensions: { fragDepth: true }, uniforms: { uA: { value: 1 }, uCol: { value: new THREE.Color(0x7fd8ff) } },
    vertexShader: LOGV + 'varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv;' + LOGVM + '}',
    fragmentShader: LOGF + 'uniform float uA; uniform vec3 uCol; varying vec3 vN; varying vec3 vV; void main(){' + LOGFM + ' float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.6); vec3 c = mix(uCol, vec3(1.0), f * f); gl_FragColor = vec4(c * uA * (0.25 + 1.5 * f), 1.0); }' });
  for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(bg, FX.beamMat()); m.visible = false; m.frustumCulled = false; scene.add(m); FX.beams.push({ m, t: 0, life: 0.2 }); }
  // glows: camera-facing sprites
  const glow = (window.TownWorld && TownWorld.glow && TownWorld.glow()) || (() => { const [cv, g] = C.mkCanvas(64, 64), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return C.canvasTex(cv); })();
  FX.glowTex = glow;
  for (let i = 0; i < 10; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xaeeaff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.visible = false; scene.add(s); FX.flashes.push({ s, t: 0, life: 0.25, size: 1 }); }
  // thruster flames: cones from the boots and palms
  const fg = new THREE.ConeGeometry(1, 1, 14, 6, true); fg.translate(0, 0.5, 0); fg.rotateX(PI);   // the wide nozzle end at 0, the tip at -1
  FX.flameMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, extensions: { fragDepth: true }, uniforms: { uT: { value: 0 }, uA: { value: 0 } },
    vertexShader: LOGV + 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv;' + LOGVM + '}',
    fragmentShader: LOGF + 'uniform float uT; uniform float uA; varying vec2 vUv; varying vec3 vN; varying vec3 vV; float h(float n){ return fract(sin(n) * 43758.5); } void main(){' + LOGFM + ' float y = 1.0 - vUv.y; float fl = 0.75 + 0.25 * sin(uT * 60.0 + y * 20.0) * h(floor(uT * 30.0)); float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.2); vec3 c = mix(vec3(1.0, 0.55, 0.25), vec3(0.75, 0.9, 1.0), smoothstep(0.2, 0.9, y)); c = mix(c, vec3(1.0), smoothstep(0.75, 1.0, y) * f); float a = smoothstep(0.0, 0.6, y) * f * fl * uA; gl_FragColor = vec4(c * a * 1.8, 1.0); }' });
  FX.flames = []; for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(fg, FX.flameMat); m.visible = false; m.frustumCulled = false; scene.add(m); FX.flames.push(m); }
  FX.flameGlow = []; for (let i = 0; i < 2; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffc890, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); s.visible = false; scene.add(s); FX.flameGlow.push(s); }
  // sparks
  const N = 700, pg = new THREE.BufferGeometry(), pos = new Float32Array(N * 3), col = new Float32Array(N * 3), al = new Float32Array(N);
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(col, 3)); pg.setAttribute('aA', new THREE.BufferAttribute(al, 1));
  const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, extensions: { fragDepth: true },
    vertexShader: LOGV + 'attribute float aA; varying float vA; varying vec3 vC; void main(){ vA = aA; vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = clamp(60.0 / -mv.z, 1.5, 14.0) * (0.4 + aA); gl_Position = projectionMatrix * mv;' + LOGVM + '}',
    fragmentShader: LOGF + 'varying float vA; varying vec3 vC; void main(){' + LOGFM + ' vec2 q = gl_PointCoord - 0.5; float r = length(q); if (r > 0.5) discard; gl_FragColor = vec4(vC * vA * smoothstep(0.5, 0.0, r) * 2.0, 1.0); }' });
  const pts = new THREE.Points(pg, pm); pts.frustumCulled = false; scene.add(pts);
  SPK = { pts, pos, col, al, vel: new Float32Array(N * 3), life: new Float32Array(N), N, i: 0 };
  // the web line
  const wg = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true); wg.translate(0, 0.5, 0);
  FX.web = new THREE.Mesh(wg, new THREE.MeshStandardMaterial({ color: 0xe8ecf0, roughness: 0.5, emissive: 0x30343a })); FX.web.visible = false; FX.web.frustumCulled = false; scene.add(FX.web);
  FX.splat = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffffff, transparent: true, depthWrite: false, opacity: 0.85 })); FX.splat.visible = false; FX.splat.scale.set(1.2, 1.2, 1); scene.add(FX.splat);
  // wind streaks at high speed
  const sg = new THREE.BufferGeometry(), sp = new Float32Array(60 * 2 * 3); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  FX.streaks = new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })); FX.streaks.frustumCulled = false; scene.add(FX.streaks);
  FX.streakP = Array.from({ length: 60 }, () => new THREE.Vector3(1e5, 0, 0));
}
function beam(a, b, r, life) {
  const B = FX.beams.find((x) => x.t <= 0) || FX.beams[0], d = b.clone().sub(a), L = d.length();
  B.m.position.copy(a); B.m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); B.m.scale.set(r, L, r); B.m.visible = true; B.t = life; B.life = life; B.r = r;
  return B;
}
function flash(p, size, color) { const F = FX.flashes.find((x) => x.t <= 0) || FX.flashes[0]; F.s.position.copy(p); F.s.material.color.set(color || 0xffffff); F.size = size; F.t = F.life = 0.28; F.s.visible = true; }
function sparks(x, y, z, n, color) {
  if (!SPK) return; const c = new THREE.Color(color || 0xffc080);
  for (let k = 0; k < n; k++) { const i = SPK.i = (SPK.i + 1) % SPK.N, th = Math.random() * PI * 2, ph = Math.acos(Math.random() * 2 - 1), s = 3 + Math.random() * 11;
    SPK.pos.set([x, y, z], i * 3); SPK.vel.set([Math.sin(ph) * Math.cos(th) * s, Math.abs(Math.cos(ph)) * s * 0.8 + 1, Math.sin(ph) * Math.sin(th) * s], i * 3); SPK.life[i] = 0.4 + Math.random() * 0.6; const w = Math.random() < 0.3 ? 1 : 0; SPK.col.set([lerp(c.r, 1, w), lerp(c.g, 1, w), lerp(c.b, 1, w)], i * 3); }
}
function shake(k) { SHAKE = Math.max(SHAKE, k); }
function landFx(hard) { const P = C.player; sparks(P.x, P.y + 0.05, P.z, hard ? 70 : 18, 0xd8cbb0); if (hard) { shake(0.5); sfxNoise(0.4, 220, 0.6, 0.5, 'lowpass'); flash(new THREE.Vector3(P.x, P.y + 0.2, P.z), 3, 0xffe0c0); } else sfxNoise(0.15, 500, 0.6, 0.2, 'lowpass'); }
function webShot() { const P = C.player, f = camFwd(), hand = boneOf(C.me3d, ST.webHand > 0 ? 'RightHand' : 'LeftHand'), o = new THREE.Vector3(); if (hand) hand.getWorldPosition(o); else o.set(P.x, P.y + 1.3, P.z); const h = rayHit(o, f, 40); const b = beam(o, h.p, 0.01, 0.35); b.m.material.uniforms.uCol.value.set(0xffffff); webSfx(0.25); }

function fxStep(dt) {
  const t = performance.now() / 1000;
  FX.beams.forEach((B) => { if (B.t <= 0) { B.m.visible = false; return; } B.t -= dt; const k = Math.max(0, B.t / B.life); B.m.material.uniforms.uA.value = k; B.m.scale.x = B.m.scale.z = B.r * (0.6 + 0.6 * k); if (B.t <= 0) { B.m.visible = false; B.m.material.uniforms.uCol.value.set(0x7fd8ff); } });
  FX.flashes.forEach((F) => { if (F.t <= 0) { F.s.visible = false; return; } F.t -= dt; const k = Math.max(0, F.t / F.life); F.s.scale.setScalar(F.size * (1.4 - k * 0.6)); F.s.material.opacity = k; if (F.t <= 0) F.s.visible = false; });
  if (SPK) { let any = false; for (let i = 0; i < SPK.N; i++) { if (SPK.life[i] <= 0) { if (SPK.al[i]) { SPK.al[i] = 0; any = true; } continue; } any = true; SPK.life[i] -= dt; SPK.vel[i * 3 + 1] -= 14 * dt; for (let a = 0; a < 3; a++) SPK.pos[i * 3 + a] += SPK.vel[i * 3 + a] * dt; SPK.al[i] = Math.max(0, Math.min(1, SPK.life[i] * 2)); }
    if (any) { const g = SPK.pts.geometry; g.attributes.position.needsUpdate = true; g.attributes.aA.needsUpdate = true; g.attributes.color.needsUpdate = true; } }
  FX.flameMat.uniforms.uT.value = t;
  // flames: boots always when flying; palms when hovering
  const av = C.me3d, flying = ST.mode === 'fly' && isArmour();
  FX.flameMat.uniforms.uA.value += ((flying ? 1 : 0) - FX.flameMat.uniforms.uA.value) * Math.min(1, dt * 8);
  const on = FX.flameMat.uniforms.uA.value > 0.02 && av;
  const parts = [['LeftFoot', 0], ['RightFoot', 1], ['LeftHand', 2], ['RightHand', 3]];
  parts.forEach(([n, i]) => {
    const m = FX.flames[i]; if (!on) { m.visible = false; return; } const b = boneOf(av, n); if (!b) { m.visible = false; return; }
    b.getWorldPosition(m.position); const down = new THREE.Vector3(0, -1, 0).applyQuaternion(av.quaternion);
    const hover = 1 - clamp(ST.pitch, 0, 1);
    let L = (0.4 + ST.thrust * 0.7) * (i < 2 ? 1 : 0.5 * hover + 0.12), r = i < 2 ? 0.07 : 0.045;
    if (i < 2) m.position.addScaledVector(down, 0.06); else m.position.addScaledVector(down, 0.02);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), down); m.scale.set(r * (0.9 + Math.random() * 0.2), L * (0.85 + Math.random() * 0.3), r); m.visible = L > 0.1;
    if (i < 2) { const s = FX.flameGlow[i]; s.visible = true; s.position.copy(m.position).addScaledVector(down, L * 0.35); s.scale.setScalar(0.3 + ST.thrust * 0.35); s.material.opacity = FX.flameMat.uniforms.uA.value * 0.45; }
  });
  if (!on) FX.flameGlow.forEach((s) => { s.visible = false; });
  // the web
  const A = ST.mode === 'swing' ? ST.anchor : ST.mode === 'zip' && ST.zip ? new THREE.Vector3(ST.zip.x, ST.zip.y, ST.zip.z) : null;
  if (A && av) { const hb = boneOf(av, ST.webHand > 0 ? 'RightHand' : 'LeftHand'), o = new THREE.Vector3(); if (hb) hb.getWorldPosition(o); else o.set(C.player.x, C.player.y + 1.6, C.player.z); const d = A.clone().sub(o), L = d.length(); FX.web.position.copy(o); FX.web.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.divideScalar(L)); FX.web.scale.set(0.014, L, 0.014); FX.web.visible = true; FX.splat.position.copy(A); FX.splat.visible = true; }
  else { FX.web.visible = false; FX.splat.visible = false; }
  // speed streaks
  const sp = ST.vel ? ST.vel.length() : 0, so = clamp((sp - 18) / 40, 0, 0.6) * (ST.mode !== 'off' ? 1 : 0);
  FX.streaks.material.opacity += (so - FX.streaks.material.opacity) * Math.min(1, dt * 4);
  if (FX.streaks.material.opacity > 0.01) {
    const cam = C.camera.position, arr = FX.streaks.geometry.attributes.position.array, V = ST.vel, vn = V.clone().normalize();
    FX.streakP.forEach((p, i) => { if (p.distanceTo(cam) > 26 || p.clone().sub(cam).dot(vn) < -6) { p.set(cam.x + vn.x * 22 + (Math.random() - 0.5) * 26, cam.y + vn.y * 22 + (Math.random() - 0.5) * 16, cam.z + vn.z * 22 + (Math.random() - 0.5) * 26); } const e = p.clone().addScaledVector(vn, -Math.min(4, sp * 0.06)); arr.set([p.x, p.y, p.z, e.x, e.y, e.z], i * 6); });
    FX.streaks.geometry.attributes.position.needsUpdate = true; FX.streaks.visible = true;
  } else FX.streaks.visible = false;
}

/* ════════════════════ SOUND ════════════════════ */
const AU = { noise: null, thr: null };
function au() { const a = C.actx; if (!a || !C.prefs || !C.prefs.music) return null; if (!AU.noise) { AU.noise = a.createBuffer(1, a.sampleRate * 2, a.sampleRate); const d = AU.noise.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = 0.97 * b + 0.03 * w; d[i] = w * 0.5 + b * 4; } } return a; }
function sfxNoise(vol, freq, q, dur, type) { const a = au(); if (!a) return; const t = a.currentTime, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = AU.noise; f.type = type || 'lowpass'; f.frequency.value = freq; f.Q.value = q || 0.7; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0006, t + dur); s.connect(f); f.connect(g); g.connect(a.destination); s.start(t, Math.random()); s.stop(t + dur + 0.05); }
function zapSfx() { const a = au(); if (!a) return; const t = a.currentTime, o = a.createOscillator(), g = a.createGain(), f = a.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(1500, t + 0.07); o.frequency.exponentialRampToValueAtTime(120, t + 0.32); f.type = 'lowpass'; f.frequency.value = 2600; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.35); o.connect(f); f.connect(g); g.connect(a.destination); o.start(t); o.stop(t + 0.4); sfxNoise(0.3, 1800, 0.9, 0.25, 'bandpass'); }
function webSfx(vol, f0) { const a = au(); if (!a) return; const t = a.currentTime, s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = AU.noise; f.type = 'bandpass'; f.Q.value = 3; f.frequency.setValueAtTime(f0 || 3200, t); f.frequency.exponentialRampToValueAtTime(700, t + 0.18); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.2); s.connect(f); f.connect(g); g.connect(a.destination); s.start(t, Math.random()); s.stop(t + 0.25); }
function thrustSfx(k) {
  const a = au(); if (!a) { return; }
  if (!AU.thr) { const s = a.createBufferSource(), f = a.createBiquadFilter(), f2 = a.createBiquadFilter(), g = a.createGain(); s.buffer = AU.noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 700; f2.type = 'peaking'; f2.frequency.value = 2400; f2.gain.value = 8; g.gain.value = 0; s.connect(f); f.connect(f2); f2.connect(g); g.connect(a.destination); s.start(); AU.thr = { s, f, g }; }
  const T = AU.thr, t = a.currentTime; T.g.gain.setTargetAtTime(0.05 + 0.2 * k, t, 0.12); T.f.frequency.setTargetAtTime(500 + 1600 * k, t, 0.15);
}
function thrustOff() { if (AU.thr && C.actx) AU.thr.g.gain.setTargetAtTime(0, C.actx.currentTime, 0.2); }

/* ════════════════════ POSING THE BODY ════════════════════ */
let QA, QB, QC, VA, VB, VC, MA;
function boneOf(av, name) { const u = av && av.userData; if (!u || !u.model) return null; u.bones = u.bones || {}; if (!(name in u.bones)) u.bones[name] = u.model.getObjectByName(name) || null; return u.bones[name]; }
// turn a bone (minimally) so that it points along a world direction; k blends with the animation
function aim(av, name, dir, k) {
  const b = boneOf(av, name); if (!b || !b.parent || k <= 0.001) return;
  b.parent.updateWorldMatrix(true, false); b.updateMatrixWorld(true);
  b.getWorldQuaternion(QA); VA.set(0, 1, 0).applyQuaternion(QA).normalize(); VB.copy(dir).normalize();
  QB.setFromUnitVectors(VA, VB).multiply(QA);           // new world orientation
  b.parent.getWorldQuaternion(QC).invert(); QC.multiply(QB);
  b.quaternion.slerp(QC, clamp(k, 0, 1)); b.updateMatrixWorld(true);
}
const local = (av, x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(av.quaternion);
const W = { fly: 0, hover: 0, swing: 0, air: 0, wall: 0, land: 0, aim: 0 };
let bodyTouched = false;
function resetBody() { const av = C.me3d; if (av && bodyTouched) { av.rotation.set(0, C.player.heading, 0, 'XYZ'); bodyTouched = false; } }
function poseStep(dt) {
  const av = C.me3d; if (!av || !ST.kind || !av.userData.suit) return;
  const u = av.userData, P = C.player, m = ST.mode, V = ST.vel, k = 1 - Math.exp(-dt * 7);
  const hs = Math.hypot(V.x, V.z);
  const tgt = { fly: m === 'fly' ? clamp(ST.pitch, 0, 1) : 0, hover: m === 'fly' ? 1 - clamp(ST.pitch, 0, 1) : 0, swing: m === 'swing' || m === 'zip' ? 1 : 0, air: m === 'air' ? 1 : 0, wall: m === 'wall' ? 1 : 0, land: ST.land > 0 && m === 'ground' ? 1 : 0, aim: ST.aimT > 0 ? 1 : 0 };
  for (const n in W) W[n] += (tgt[n] - W[n]) * (n === 'aim' ? 1 - Math.exp(-dt * 16) : k);
  ST.aimT = Math.max(0, ST.aimT - dt);
  // which clip plays underneath
  u.act = m === 'off' ? null : (m === 'ground' ? (ST.walkSp > 5 ? 'run' : ST.walkSp > 0.5 ? 'walk' : 'idle') : (m === 'wall' ? 'idle' : 'floating'));
  if (m === 'off' && !bodyTouched && W.aim < 0.01) return;
  // whole-body orientation: pitch into flight, bank into turns, hang from the web, cling to walls
  let pitch = 0, roll = 0;
  if (m === 'fly') { pitch = ST.pitch * 1.25; roll = ST.bank; }
  else if (m === 'air') { pitch = clamp(-V.y / 30, -0.4, 0.6) + clamp(hs / 30, 0, 0.5); }
  else if (m === 'wall') { pitch = 0.2; }
  const Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, P.heading, roll, 'YXZ'));
  if (m === 'swing' || m === 'zip') {   // hang along the rope, facing the way we move
    const A = m === 'swing' ? ST.anchor : new THREE.Vector3(ST.zip.x, ST.zip.y + 3, ST.zip.z);
    if (A) { const up = A.clone().sub(new THREE.Vector3(P.x, P.y + 1, P.z)).normalize(), fw = new THREE.Vector3(Math.sin(P.heading), 0, Math.cos(P.heading)); fw.addScaledVector(up, -fw.dot(up)).normalize(); const x = new THREE.Vector3().crossVectors(up, fw); MA.makeBasis(x, up, fw); const Qs = new THREE.Quaternion().setFromRotationMatrix(MA); Q.slerp(Qs, 0.85); }
  }
  if (m !== 'off' || bodyTouched) {
    const hip = new THREE.Vector3(0, 0.98, 0);
    av.quaternion.copy(Q); av.position.set(P.x, P.y, P.z).add(hip).sub(hip.clone().applyQuaternion(Q)); bodyTouched = m !== 'off';
    if (m === 'off') av.rotation.set(0, P.heading, 0, 'XYZ');
  }
  av.updateMatrixWorld(true);
  const t = performance.now() / 1000;
  // forward flight: arms back along the body, palms down, legs long
  if (W.fly > 0.01) { aim(av, 'LeftArm', local(av, 0.3, -0.85, -0.42), W.fly); aim(av, 'LeftForeArm', local(av, 0.18, -0.9, -0.4), W.fly); aim(av, 'RightArm', local(av, -0.3, -0.85, -0.42), W.fly); aim(av, 'RightForeArm', local(av, -0.18, -0.9, -0.4), W.fly);
    aim(av, 'LeftUpLeg', local(av, 0.04, -1, -0.05), W.fly); aim(av, 'LeftLeg', local(av, 0.02, -1, -0.2), W.fly); aim(av, 'RightUpLeg', local(av, -0.04, -1, -0.05), W.fly); aim(av, 'RightLeg', local(av, -0.02, -1, -0.22), W.fly); aim(av, 'LeftFoot', local(av, 0, -0.6, -1), W.fly); aim(av, 'RightFoot', local(av, 0, -0.6, -1), W.fly); }
  // hovering: arms out and down, palms pushing, knees soft
  if (W.hover > 0.01) { const b = Math.sin(t * 2.2) * 0.04; aim(av, 'LeftArm', local(av, 0.62, -0.78, 0.08), W.hover); aim(av, 'LeftForeArm', local(av, 0.55, -0.83, 0.1 + b), W.hover); aim(av, 'RightArm', local(av, -0.62, -0.78, 0.08), W.hover); aim(av, 'RightForeArm', local(av, -0.55, -0.83, 0.1 - b), W.hover);
    aim(av, 'LeftUpLeg', local(av, 0.09, -1, 0.06), W.hover); aim(av, 'LeftLeg', local(av, 0.05, -1, -0.14), W.hover); aim(av, 'RightUpLeg', local(av, -0.09, -1, 0.02), W.hover); aim(av, 'RightLeg', local(av, -0.05, -1, -0.2), W.hover); }
  // swinging: one arm up the web, knees tucked
  if (W.swing > 0.01) {
    const A = m === 'swing' ? ST.anchor : ST.zip ? new THREE.Vector3(ST.zip.x, ST.zip.y, ST.zip.z) : null, R = ST.webHand > 0 ? 'Right' : 'Left', L2 = ST.webHand > 0 ? 'Left' : 'Right', sg = ST.webHand > 0 ? -1 : 1;
    if (A) { const sh = boneOf(av, R + 'Arm'), o = new THREE.Vector3(); if (sh) sh.getWorldPosition(o); const d = A.clone().sub(o).normalize(); aim(av, R + 'Arm', d, W.swing); aim(av, R + 'ForeArm', d, W.swing); }
    aim(av, L2 + 'Arm', local(av, -sg * 0.7, -0.4, -0.45), W.swing); aim(av, L2 + 'ForeArm', local(av, -sg * 0.4, -0.3, 0.3), W.swing);
    aim(av, 'LeftUpLeg', local(av, 0.12, -0.5, 0.8), W.swing); aim(av, 'LeftLeg', local(av, 0.05, -1, -0.1), W.swing); aim(av, 'RightUpLeg', local(av, -0.1, -0.85, 0.3), W.swing); aim(av, 'RightLeg', local(av, -0.04, -0.85, -0.5), W.swing);
  }
  // in the air: arms out for balance, one leg forward
  if (W.air > 0.01) { aim(av, 'LeftArm', local(av, 0.85, -0.1, 0.3), W.air); aim(av, 'LeftForeArm', local(av, 0.7, 0.2, 0.5), W.air); aim(av, 'RightArm', local(av, -0.85, -0.05, 0.2), W.air); aim(av, 'RightForeArm', local(av, -0.7, 0.25, 0.45), W.air);
    aim(av, 'LeftUpLeg', local(av, 0.1, -0.7, 0.6), W.air); aim(av, 'LeftLeg', local(av, 0.04, -1, -0.15), W.air); aim(av, 'RightUpLeg', local(av, -0.1, -0.95, -0.2), W.air); aim(av, 'RightLeg', local(av, -0.04, -0.8, -0.6), W.air); }
  // on a wall: hands and feet on the face, reaching up in turn
  if (W.wall > 0.01) { const ph = ST.climbPh, a = Math.sin(ph), b = Math.sin(ph + PI);
    aim(av, 'LeftArm', local(av, 0.5, 0.45 + 0.4 * a, 0.75), W.wall); aim(av, 'LeftForeArm', local(av, 0.25, 0.5 + 0.4 * a, 0.85), W.wall); aim(av, 'RightArm', local(av, -0.5, 0.45 + 0.4 * b, 0.75), W.wall); aim(av, 'RightForeArm', local(av, -0.25, 0.5 + 0.4 * b, 0.85), W.wall);
    aim(av, 'LeftUpLeg', local(av, 0.45, -0.35 + 0.25 * b, 0.8), W.wall); aim(av, 'LeftLeg', local(av, 0.15, -1, 0.1), W.wall); aim(av, 'RightUpLeg', local(av, -0.45, -0.35 + 0.25 * a, 0.8), W.wall); aim(av, 'RightLeg', local(av, -0.15, -1, 0.1), W.wall); }
  // a superhero landing: one knee down, one fist on the ground
  if (W.land > 0.01) { aim(av, 'LeftUpLeg', local(av, 0.15, -0.25, 1), W.land); aim(av, 'LeftLeg', local(av, 0.05, -1, -0.1), W.land); aim(av, 'RightUpLeg', local(av, -0.15, -0.9, -0.2), W.land); aim(av, 'RightLeg', local(av, -0.05, -0.15, -1), W.land);
    aim(av, 'RightArm', local(av, -0.3, -0.85, 0.35), W.land); aim(av, 'RightForeArm', local(av, -0.1, -1, 0.1), W.land); aim(av, 'LeftArm', local(av, 0.85, 0.05, -0.4), W.land); aim(av, 'LeftForeArm', local(av, 0.7, 0.3, -0.5), W.land); }
  // aiming a repulsor: the arm straight out at the target, palm open
  if (W.aim > 0.01 && ST.aimDir) { const R = ST.aimHand > 0 ? 'Right' : 'Left'; aim(av, R + 'Arm', ST.aimDir, W.aim); aim(av, R + 'ForeArm', ST.aimDir, W.aim); aim(av, R + 'Hand', VC.set(0, 1, 0).applyQuaternion(av.quaternion).addScaledVector(ST.aimDir, 0.2), W.aim * 0.9); }
  // suit glow
  const U = u.suit.mat.userData.U; ST.palmK = Math.max(0, (ST.palmK || 0) - dt * 3);
  U.uThrust.value = isArmour() && m === 'fly' ? ST.thrust : 0; U.uPalm.value = Math.max(ST.palmK || 0, isArmour() && m === 'fly' ? 0.35 * W.hover : 0); U.uTime.value = t;
}

/* ════════════════════ TRAINING DRONES (something to aim at) ════════════════════ */
const DRONES = [];

/* ════════════════════ PUTTING A SUIT ON ════════════════════ */
const toastOnce = (() => { const seen = {}; return (id, msg) => { if (seen[id]) return; seen[id] = 1; C.toast(msg); }; })();
function suitUp(kind) {
  if (kind && HM.wait && !HM.ok) { const f = HM.wait; HM.wait = null; f(); }
  if (kind && !(C.me3d && C.me3d.userData.real)) { C.toast('🦸 Suits need the realistic avatars — switch them on in the avatar menu'); return false; }
  if (ST.mode !== 'off' && C.ride && C.ride.hero) C.endRide();
  thrustOff();
  const ok = wear(C.me3d, kind); if (!ok) { C.toast('🦸 This avatar can’t wear a suit yet'); return false; }
  ST.kind = kind || null; ST.reveal = 0;
  if (kind) { C.toast(kind === 'armour' ? '🦾 Armour Suit on · Space to fly · F to fire repulsors' : '🕸 Web Suit on · Space to leap · F to swing · Q to zip · run into walls to climb'); try { C.sendEvent('hero', { k: kind }); } catch (e) {} sfxNoise(0.25, 900, 1, 0.6, 'bandpass'); }
  else { C.toast('👕 Back in your own clothes'); try { C.sendEvent('hero', { k: '' }); } catch (e) {} }
  hud(); return true;
}
TH.wear = suitUp; TH.kind = () => ST.kind;

/* ════════════════════ ON-SCREEN CONTROLS ════════════════════ */
let HUD = null;
function hud() {
  if (!HUD) {
    HUD = document.createElement('div'); HUD.id = 'heroHud';
    const css = document.createElement('style'); css.textContent = `
#heroHud{position:fixed;right:84px;bottom:22px;z-index:30;display:none;gap:10px;align-items:flex-end;font-family:Quicksand,system-ui,sans-serif;user-select:none;-webkit-user-select:none;touch-action:none}
#heroHud.on{display:flex}
#heroHud .col{display:flex;flex-direction:column;gap:10px}
#heroHud button{width:58px;height:58px;border-radius:50%;border:1px solid rgba(255,255,255,.35);background:rgba(18,23,46,.55);color:#fff;font-size:22px;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);box-shadow:0 4px 14px rgba(0,0,0,.25);touch-action:none}
#heroHud button.big{width:72px;height:72px;font-size:28px;background:rgba(170,30,40,.7)}
#heroHud.web button.big{background:rgba(30,60,150,.7)}
#heroHud button.on{background:rgba(143,171,255,.75)}
#heroChip{position:fixed;left:50%;top:64px;transform:translateX(-50%);z-index:30;display:none;padding:6px 14px;border-radius:999px;background:rgba(18,23,46,.6);color:#fff;font:600 13px Quicksand,system-ui,sans-serif;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);pointer-events:none;white-space:nowrap}
@media (pointer:fine){#heroHud button{width:48px;height:48px;font-size:18px}#heroHud button.big{width:58px;height:58px;font-size:22px}}
@media (max-width:760px){#heroChip{top:calc(env(safe-area-inset-top,0px) + 102px);left:138px;right:8px;transform:none;text-align:center;overflow:hidden;text-overflow:ellipsis;font-size:12.5px}}`;
    document.head.appendChild(css);
    const mk = (txt, cls, down, up) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = txt; if (cls) b.className = cls; b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture(e.pointerId); } catch (er) {} down && down(); }); const end = (e) => { up && up(); }; ['pointerup', 'pointercancel'].forEach((ev) => b.addEventListener(ev, end)); b.addEventListener('contextmenu', (e) => e.preventDefault()); return b; };
    const c1 = document.createElement('div'), c2 = document.createElement('div'); c1.className = c2.className = 'col';
    HUD.up = mk('⬆', '', () => { IN.up = true; jumpPress(); }, () => { IN.up = false; });
    HUD.down = mk('⬇', '', () => { IN.down = true; }, () => { IN.down = false; });
    HUD.boost = mk('⚡', '', () => { IN.boost = !IN.boost; HUD.boost.classList.toggle('on', IN.boost); });
    HUD.fire = mk('💥', 'big', () => { IN.fire = true; firePress(); }, () => { IN.fire = false; fireRelease(); });
    HUD.zip = mk('🪝', '', () => zipPress());
    HUD.off = mk('✖', '', () => suitUp(null)); HUD.off.title = 'Take the suit off';
    c1.append(HUD.boost, HUD.zip, HUD.off); c2.append(HUD.up, HUD.fire, HUD.down); HUD.append(c1, c2); document.body.appendChild(HUD);
    HUD.chip = document.createElement('div'); HUD.chip.id = 'heroChip'; document.body.appendChild(HUD.chip);
  }
  HUD.classList.toggle('on', !!ST.kind); HUD.classList.toggle('web', ST.kind === 'web');
  if (ST.kind) { HUD.fire.textContent = ST.kind === 'armour' ? '💥' : '🕸'; HUD.zip.style.display = ST.kind === 'web' ? '' : 'none'; HUD.down.style.display = ST.kind === 'armour' ? '' : 'none'; }
  HUD.chip.style.display = 'none';
}
function hudStep() {
  if (!HUD || !ST.kind) return;
  const hide = C.overlayOpen || C.player.out < 0.5 && ST.mode === 'off';
  HUD.style.visibility = hide ? 'hidden' : 'visible';
  const P = C.player, sp = ST.vel ? Math.hypot(ST.vel.x, ST.vel.y, ST.vel.z) : 0, alt = Math.max(0, P.y - (inTownBox(P.x, P.z) ? 0 : terrain(P.x, P.z)));
  if (ST.mode === 'fly' || ST.mode === 'swing' || (ST.mode === 'air' && P.y > 3)) { HUD.chip.style.display = 'block'; HUD.chip.textContent = (isArmour() ? '🦾 ' : '🕸 ') + Math.round(sp * 3.6) + ' km/h · ' + Math.round(alt) + ' m up' + (ST.mode === 'fly' && (IN.boost || C.keys.ShiftLeft) ? ' · full thrust' : ''); }
  else HUD.chip.style.display = 'none';
}

/* ════════════════════ INIT ════════════════════ */
TH._dev = { bindInfo, buildSuitGeometry, wear, strip, HM, TOWERS, ST, groundAt, findAnchor, IN, sim: (sec, mx, my) => { for (let t = 0; t < sec; t += 0.033) { if (C.ride && C.ride.hero) ctlStep(0.033, mx || 0, my || 0); } }, jumpPress, firePress, fireRelease, zipPress };
TH.init = async function (api) {
  C = api; THREE = api.THREE; ST.vel = new THREE.Vector3();
  QA = new THREE.Quaternion(); QB = new THREE.Quaternion(); QC = new THREE.Quaternion(); VA = new THREE.Vector3(); VB = new THREE.Vector3(); VC = new THREE.Vector3(); MA = new THREE.Matrix4();
  try { fxBuild(); } catch (e) { console.warn('[heroes] fx', e); }
  const tryHM = () => { if (window.TownFlow) { TownFlow.later(buildHeightMap, TownFlow.phone ? { ms: 14 } : null); return; } try { for (const q of buildHeightMap()) void q; } catch (e) { console.warn('[heroes] height map', e); } };
  if (window.TownFlow && TownFlow.phone) HM.wait = tryHM; else setTimeout(tryHM, 1200);
  window.addEventListener('keydown', (e) => keyFor(e, true), true);
  window.addEventListener('keyup', (e) => keyFor(e, false), true);
  window.addEventListener('blur', () => { IN.up = IN.down = IN.fire = false; });
  C.menuExtras.push(() => ({ label: '🦸  Hero suits', run: openSuits }));
  C.frameHooks.push((dt) => {
    dt = Math.min(dt, 0.1);
    try {
      if (ST.kind && C.me3d && !C.me3d.userData.suit && C.me3d.userData.real) wear(C.me3d, ST.kind);   // the avatar was rebuilt (new outfit…)
      if (ST.mode !== 'off' && !(C.ride && C.ride.hero)) ctlExit();
      if (ST.mode === 'off' && bodyTouched) resetBody();
      poseStep(dt); fxStep(dt); hudStep();
      if (isArmour()) { if (ST.mode === 'fly') thrustSfx(clamp(ST.thrust, 0, 1.4)); else thrustOff(); }
      if (SHAKE > 0.001) { SHAKE *= Math.exp(-dt * 6); const c = C.camera; c.position.x += (Math.random() - 0.5) * SHAKE * 0.5; c.position.y += (Math.random() - 0.5) * SHAKE * 0.5; c.position.z += (Math.random() - 0.5) * SHAKE * 0.5; }
      if (ST.mode === 'swing' && Math.random() < dt * 2) webSfx(0.05, 900);
    } catch (e) { if (!TH._err) { TH._err = 1; console.warn('[heroes] frame', e); } }
  });
  // while airborne the castle's roof mustn't count as "inside"
  C.priorityHooks.unshift(() => (ST.mode === 'fly' || ST.mode === 'swing' || ST.mode === 'zip' ? { hidden: true } : null));
  // partner's suit
  try {
    C.liveEvents.hero = (p) => { const r = C.remotes.get(p.c); if (!r) return; r.heroKind = p.k || null; if (r.av && r.av.userData.real) wear(r.av, r.heroKind); };
    C.slowHooks.push(() => { C.remotes.forEach((r) => { if (r.heroKind && r.av && r.av.userData.real && !r.av.userData.suit) wear(r.av, r.heroKind); }); if (ST.kind && Math.random() < 0.15) { try { C.sendEvent('hero', { k: ST.kind }); } catch (e) {} } });
  } catch (e) {}
  buildLab();
  window.__heroes = TH;
};

/* ════════════════════ THE HERO LAB: two suit pods in the plaza ════════════════════ */
function openSuits() {
  const sheet = C.mk('div', 'sheet glass'); sheet.append(C.mk('h2', '', '🦸  Hero suits'));
  sheet.append(C.mk('p', 'sub', 'Suits work outdoors. Armour: Space to take off and climb, C to sink, Shift for full thrust, F to fire, X to land. Web: Space to leap, hold F to swing, Q to zip to a ledge, run into a wall to climb it. On a phone, use the round buttons.'));
  const row = (t, k, cls) => sheet.append(C.btn(t, () => { C.closeOverlay(); setTimeout(() => suitUp(k), 30); }, cls || 'pbtn ghost'));
  row('🦾  Armour Suit — fly and fire repulsors', 'armour'); row('🕸  Web Suit — swing, zip and climb', 'web'); if (ST.kind) row('👕  Take the suit off', null);
  sheet.append(C.btn('Done', C.closeOverlay, 'pbtn')); C.openOverlay(sheet);
}
const LAB = { x: 0, z: 0, pods: [] };
function buildLab() {
  /* placed later */
}

})();
