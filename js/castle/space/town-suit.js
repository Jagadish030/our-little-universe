/* ════════════════════════════════════════════════════════════════════════
   TOWN SUIT — the two of you in space suits.
   The suit is a statue from NASA 3D Resources; it gets a skeleton here, so it
   can walk, hop, float and sit like you do. Your partner's suit moves with them.
   ════════════════════════════════════════════════════════════════════════ */
TownIsles.def((TI, C) => {
'use strict';
const THREE = C.THREE, PI = Math.PI, TAU = PI * 2, PH = TI.PH, LITE = TI.LITE, clamp = C.clamp, { smooth, lerp } = TI, CO = window.TownCosmos, v3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
const K = 0.0258, Y0 = 37.15, SU = window.TownSuit = {}; const u = (x, y, z) => v3(x * K, (y + Y0) * K, z * K);
/* name, parent, start, end: +Y of a bone runs from start to end */
const J = [['Hips', null, [0, -9, 3.4], [0, -3, 3.4]], ['Spine', 'Hips', [0, -3, 3.4], [0, 7, 3.4]], ['Spine2', 'Spine', [0, 7, 3.4], [0, 23, 3.4]], ['Neck', 'Spine2', [0, 23, 3], [0, 26, 3]], ['Head', 'Neck', [0, 27, 3], [0, 36, 3]]];
[['Left', 1], ['Right', -1]].forEach(([s, e]) => J.push([s + 'Arm', 'Spine2', [11 * e, 18, 3.6], [21.5 * e, 17, 3.8]], [s + 'ForeArm', s + 'Arm', [21.5 * e, 17, 3.8], [29.6 * e, 15.6, 4.4]], [s + 'Hand', s + 'ForeArm', [29.6 * e, 15.6, 4.4], [34.4 * e, 13.6, 4.6]], [s + 'UpLeg', 'Hips', [6.4 * e, -10, 3.6], [7.4 * e, -21.5, 4]], [s + 'Leg', s + 'UpLeg', [7.4 * e, -21.5, 4], [8.2 * e, -32, 3.2]], [s + 'Foot', s + 'Leg', [8.2 * e, -32, 3.2], [9.4 * e, -35, 11]]));
const ID = {}; J.forEach((j, i) => { ID[j[0]] = i; });
function weigh(x, y, z) {   // two bones share each point; the pack and the helmet stay stiff
  const e = x >= 0 ? 'Left' : 'Right', a = Math.abs(x), two = (p, q, k) => [ID[p], ID[q], clamp(k, 0, 1)]; const S = (lo, hi, v) => smooth(lo, hi, v);
  if (z > -0.4 && ((y > 12.4 && a > 9.5 && y < 23.5) || a > 13.8)) { if (a > 26) return two(e + 'ForeArm', e + 'Hand', S(28.6, 30.6, a)); if (a > 16) return two(e + 'Arm', e + 'ForeArm', S(19.4, 23.6, a)); return two('Spine2', e + 'Arm', S(9.4, 13.4, a)); }
  if (z < -1.1 && y > -15) return two('Spine2', 'Spine2', 0); if (y > 9) return two('Spine2', 'Spine2', 0);
  if (y > -5) return y > 2 ? two('Spine', 'Spine2', S(2, 9, y)) : two('Hips', 'Spine', S(-7, 1, y)); if (y > -17) return two('Hips', e + 'UpLeg', S(-8, -14.5, y) * S(0, 2.4, a)); if (y > -28) return two(e + 'UpLeg', e + 'Leg', S(-18.6, -24.4, y)); return two(e + 'Leg', e + 'Foot', S(-29.6, -33, y));
}
let base = null; const load = SU.load = () => base || (base = CO.glb('astronaut').then((s) => { s.updateMatrixWorld(true); const L = []; s.traverse((m) => { if (!m.isMesh) return; const g = m.geometry.clone(), P = m.geometry.attributes.position, n = P.count, O = new Float32Array(n * 3), N0 = m.geometry.attributes.normal, N = new Float32Array(n * 3), I = new Uint16Array(n * 4), W = new Float32Array(n * 4), v = v3(), nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld); for (let i = 0; i < n; i++) { v.set(P.getX(i), P.getY(i), P.getZ(i)).applyMatrix4(m.matrixWorld); const w = weigh(v.x, v.y, v.z); I[i * 4] = w[0]; I[i * 4 + 1] = w[1]; W[i * 4] = 1 - w[2]; W[i * 4 + 1] = w[2]; O[i * 3] = v.x * K; O[i * 3 + 1] = (v.y + Y0) * K; O[i * 3 + 2] = v.z * K; if (N0) { v.set(N0.getX(i), N0.getY(i), N0.getZ(i)).applyMatrix3(nm).normalize(); N.set([v.x, v.y, v.z], i * 3); } } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(O, 3)); q.setAttribute('normal', new THREE.BufferAttribute(N, 3)); const uv = m.geometry.attributes.uv; if (uv) { const T = new Float32Array(n * 2); for (let i = 0; i < n; i++) { T[i * 2] = uv.getX(i); T[i * 2 + 1] = uv.getY(i); } q.setAttribute('uv', new THREE.BufferAttribute(T, 2)); } q.setAttribute('skinIndex', new THREE.BufferAttribute(I, 4)); q.setAttribute('skinWeight', new THREE.BufferAttribute(W, 4)); if (g.index) q.setIndex(g.index.clone()); if (!N0) q.computeVertexNormals(); const a = m.material.clone(); a.skinning = true; /* no blue sky in the cloth: it is lit by the sun and by what is under it */ a.envMap = null; a.emissive = new THREE.Color(0xffffff); a.emissiveMap = a.map || null; a.emissiveIntensity = 0.055; if (a.metalness) a.metalness = 0.05; L.push([q, a]); }); return L; }));
/* a suit of your own. band: the colour round the arms and legs that tells you two apart */
SU.make = async (band) => {
  const L = await load(), av = new THREE.Group(), model = new THREE.Group(), B = [], wp = [], wq = [], q = new THREE.Quaternion(), UP = v3(0, 1, 0); av.add(model);
  J.forEach(([n, p, a, b], i) => { const o = new THREE.Bone(); o.name = n; B.push(o); const s = u(...a), d = u(...b).sub(s).normalize(); wp.push(s); wq.push(new THREE.Quaternion().setFromUnitVectors(UP, d)); if (p) { const k = ID[p]; q.copy(wq[k]).invert(); o.position.copy(s).sub(wp[k]).applyQuaternion(q); o.quaternion.copy(q).multiply(wq[i]); B[k].add(o); } else { o.position.copy(s); o.quaternion.copy(wq[i]); } });
  model.add(B[0]); av.updateMatrixWorld(true); const sk = new THREE.Skeleton(B); L.forEach(([g, m]) => { const s = new THREE.SkinnedMesh(g, m); model.add(s); s.bind(sk, new THREE.Matrix4()); s.frustumCulled = false; s._keep = true; s.castShadow = !PH; s.receiveShadow = !PH; });
  /* stripes, like the ones that told the first moon walkers apart */
  if (band != null) { const m = new THREE.MeshLambertMaterial({ color: band, side: THREE.DoubleSide }), ring = (n, r, h, y) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20, 1, true), m); o.position.y = y; B[ID[n]].add(o); }; ['Left', 'Right'].forEach((s) => { ring(s + 'Arm', 0.091, 0.045, 0.135); ring(s + 'UpLeg', 0.142, 0.05, 0.19); }); }
  av.userData.model = model; av.userData.suit = true; av.userData.rest = B.map((b) => b.quaternion.clone()); av.userData.B = B; av.rotation.order = 'YXZ'; return av;
};
const rest = (av) => av.userData.B.forEach((b, i) => b.quaternion.copy(av.userData.rest[i]));
const S2 = [['Left', 1], ['Right', -1]], aim = (av, n, x, y, z, k) => TI.aim(av, n, x, y, z, k == null ? 1 : k);
/* the slow lope of one sixth gravity. ph: stride, v: 0..1, air: 0..1, lean */
SU.walk = (av, ph, v, air, lean) => {
  rest(av); av.updateMatrixWorld(true); const le = (lean == null ? 0.1 + v * 0.24 : lean) * (1 - air * 0.4); aim(av, 'Spine', 0, Math.cos(le), Math.sin(le)); aim(av, 'Spine2', 0, Math.cos(le * 1.2), Math.sin(le * 1.2)); const br = Math.sin(performance.now() / 900) * 0.02;
  S2.forEach(([s, e]) => { const p = ph + (e > 0 ? 0 : PI), sw = Math.sin(p) * 0.62 * v * (1 - air * 0.5) + air * (e > 0 ? 0.42 : -0.05), kn = 0.12 + Math.max(0, Math.cos(p + 0.5)) * 0.95 * v + air * (e > 0 ? 0.5 : 0.75), a = sw + 0.04; aim(av, s + 'UpLeg', 0.1 * e, -Math.cos(a), Math.sin(a)); aim(av, s + 'Leg', 0.05 * e, -Math.cos(a - kn), Math.sin(a - kn)); aim(av, s + 'Foot', 0.14 * e, -0.3 - air * 0.45 + Math.max(0, Math.sin(p)) * 0.25 * v, 1); const ar = -Math.sin(p) * 0.5 * v + 0.2 + air * 0.5 + br, el = 0.85 + v * 0.25; aim(av, s + 'Arm', (0.42 + air * 0.3) * e, -Math.cos(ar), Math.sin(ar)); aim(av, s + 'ForeArm', (0.2 + air * 0.2) * e, -Math.cos(ar + el), Math.sin(ar + el)); aim(av, s + 'Hand', 0.02 * e, -Math.cos(ar + el), Math.sin(ar + el)); });
};
/* how a body rests when nothing pulls on it. rch: reaching ahead with the hands 0..1 */
SU.float = (av, t, rch, plain) => {
  if (!plain) rest(av); av.updateMatrixWorld(true); const w = Math.sin(t * 0.7) * 0.05, w2 = Math.sin(t * 0.53 + 1) * 0.05; rch = rch || 0; aim(av, 'Spine2', 0, 1, 0.1 + w * 0.4);
  S2.forEach(([s, e]) => { const q = e > 0 ? w : w2; aim(av, s + 'UpLeg', 0.16 * e, -1, 0.42 + q); aim(av, s + 'Leg', 0.08 * e, -1, -0.62 + q * 1.4); aim(av, s + 'Foot', 0.1 * e, -1, 0.5); aim(av, s + 'Arm', lerp(0.75, 0.35, rch) * e, lerp(-0.42, 0.25, rch) + q, lerp(0.62, 1, rch)); aim(av, s + 'ForeArm', lerp(0.12, 0.1, rch) * e, lerp(0.12, 0.3, rch) + q, 1); aim(av, s + 'Hand', 0, lerp(0, 0.3, rch), 1); });
};
SU.wave = (av, t) => { aim(av, 'RightArm', -0.7, 0.75, 0.15); aim(av, 'RightForeArm', -0.25 + Math.sin(t * 6) * 0.45, 1, 0.12); aim(av, 'RightHand', -0.25 + Math.sin(t * 6) * 0.45, 1, 0.12); };

/* ════════════════════ mine and theirs ════════════════════ */
const band = (w) => (w === 'M' ? 0xb3202c : 0x2a6fb0); SU.mine = null; let mk = null;
SU.wear = async (on) => { SU.on = on; if (on && !mk) mk = SU.make(band(C.me)).then((a) => { a.visible = false; C.scene.add(a); SU.mine = a; }); if (on) await mk; if (SU.mine) SU.mine.visible = !!SU.on; };
/* they tell us how they move; we hear it a few times a second */
const OF = v3(), T = SU.theirs = new Map(); TI.live.suit = (m) => { let q = T.get(m.c); if (!q) T.set(m.c, (q = { q: new THREE.Quaternion(), qt: new THREE.Quaternion(), ph: 0, v: 0, a: 0 })); q.m = m.m; q.t = performance.now(); if (m.q) q.qt.set(m.q[0], m.q[1], m.q[2], m.q[3]); q.vt = m.v || 0; q.at = m.a || 0; q.w = m.w; if (m.m !== 'in' && !q.av && !q.mk && m.m) { q.mk = true; const r = C.remotes.get(m.c); SU.make(band(r ? r.av.userData.who : m.w)).then((a) => { q.av = a; a.visible = false; C.scene.add(a); }); } };
let lt = 0; SU.tell = (mode, o) => { const n = performance.now(); if (mode === SU.mode && n - lt < 190) return; if (!mode && !SU.mode) return; lt = n; SU.mode = mode; TI.tell('suit', Object.assign({ m: mode, w: C.me }, o)); };
C.frameHooks.push((dt) => {
  if (!T.size) return; const now = performance.now(); T.forEach((q, c) => {
    const r = C.remotes.get(c); if (!r || !q.m || now - q.t > 4000) { if (q.av) q.av.visible = false; q.on = false; if (!r) { if (q.av) C.scene.remove(q.av); T.delete(c); } return; } q.v += ((q.vt || 0) - q.v) * Math.min(1, dt * 5); q.a += ((q.at || 0) - q.a) * Math.min(1, dt * 6); q.q.slerp(q.qt, Math.min(1, dt * 6)); q.on = true;
    if (q.m === 'in') { if (q.av) q.av.visible = false; const av = r.av; av.rotation.order = 'YXZ'; av.quaternion.copy(q.q); OF.set(0, 0.92, 0).applyQuaternion(q.q); av.position.set(r.x - OF.x, (r.y || 0) - OF.y, r.z - OF.z); av.updateMatrixWorld(true); SU.float(av, now / 1000 + 2, q.v, true); return; }
    r.av.visible = false; if (!q.av) return; q.av.visible = Math.hypot(r.x - C.player.x, r.z - C.player.z) < 900 && (Math.abs(r.x) > 4000) === (Math.abs(C.player.x) > 4000); q.av.position.set(r.x, r.y || 0, r.z);
    if (q.m === 'moon') { q.av.rotation.set(0, r.h, 0); q.ph += dt * (3.4 + q.v * 3) * (q.v > 0.05 ? 1 : 0); SU.walk(q.av, q.ph, q.v, q.a); } else if (q.m === 'buggy') { q.av.quaternion.copy(q.q); SU.sit(q.av); } else { q.av.quaternion.copy(q.q); OF.set(0, 0.98, 0).applyQuaternion(q.q); q.av.position.sub(OF); SU.float(q.av, now / 1000 + 2, q.v); } });
});
/* sitting, hands on the stick */
SU.sit = (av, st) => { rest(av); av.updateMatrixWorld(true); aim(av, 'Spine2', 0, 1, -0.05); S2.forEach(([s, e]) => { aim(av, s + 'UpLeg', 0.16 * e, 0.12, 1); aim(av, s + 'Leg', 0.06 * e, -1, 0.42); aim(av, s + 'Foot', 0.1 * e, -0.1, 1); aim(av, s + 'Arm', 0.34 * e, -0.9, 0.42); aim(av, s + 'ForeArm', (0.02 + (st || 0) * 0.2) * e, 0.05, 1); aim(av, s + 'Hand', 0, -0.05, 1); }); };
SU.hip = 0.72;
});
