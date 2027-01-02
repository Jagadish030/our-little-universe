/* ════════════════════════════════════════════════════════════════════════
   🔎 TOWN DETAIL: a street of houses is one big shape, with every flower, picket and window bar inside it.
   The parts of each big still shape are put in order of size once, in quiet moments; after that only as much
   of it is drawn as you could make out from where you stand. Close by, everything is there.
   It follows the same rule as loose small things (TownPerf.small). Off with ?nodetail.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
'use strict';
const TF = window.TownFlow; if (!TF || !(TF.join || TF.phone) || /[?&]nodetail/.test(location.search)) return;
const THREE = window.THREE, TD = window.TownDetail = { list: [], on: true }, MIN = 4000, LO = 0.02, K = Math.log(1.22), BINS = 30;   // sizes from 2 cm to about 7 m
let C = null, T = 0, next = 6, busy = false; const B3 = new THREE.Box3(), now = () => performance.now();

function can(o) {
  if (o._dt || !o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || !o.material || o.material.transparent || o.material.isShaderMaterial || o.userData.noDetail || Object.prototype.hasOwnProperty.call(o, 'onBeforeRender')) return false;
  const g = o.geometry, p = g && g.attributes && g.attributes.position; if (!p || p.isInterleavedBufferAttribute || p.normalized || p.version > 1 || p.usage !== THREE.StaticDrawUsage || g.index && g.index.usage !== THREE.StaticDrawUsage) return false;
  if (g.morphAttributes && Object.keys(g.morphAttributes).length || g.groups && g.groups.length > 1 || g.drawRange.start || g.drawRange.count !== Infinity && !g._dt) return false;
  return (g.index ? g.index.count : p.count) >= MIN * 3;
}
/* corners in the same place belong together; parts that touch nowhere are parts of their own */
function* sortParts(g) {
  const p = g.attributes.position, n = p.count, I = g.index, ni = I ? I.count : n, A = p.array, w = p.itemSize, par = new Int32Array(n), raw = p.array instanceof Float32Array;
  let size = 1; while (size < n * 2) size <<= 1; const tab = new Int32Array(size).fill(-1), mask = size - 1, X = raw ? (i) => A[i * w] : (i) => p.getX(i), Y = raw ? (i) => A[i * w + 1] : (i) => p.getY(i), Z = raw ? (i) => A[i * w + 2] : (i) => p.getZ(i);
  const q = 1 / (raw ? 0.0005 : 1e-9);
  for (let i = 0; i < n; i++) {
    const x = X(i), y = Y(i), z = Z(i), a = raw ? Math.round(x * q) : x, b = raw ? Math.round(y * q) : y, c = raw ? Math.round(z * q) : z; let h = (Math.imul(a * (raw ? 1 : 1e5) | 0, 73856093) ^ Math.imul(b * (raw ? 1 : 1e5) | 0, 19349663) ^ Math.imul(c * (raw ? 1 : 1e5) | 0, 83492791)) & mask; par[i] = i;
    for (;;) { const j = tab[h]; if (j < 0) { tab[h] = i; break; } if (raw ? Math.round(X(j) * q) === a && Math.round(Y(j) * q) === b && Math.round(Z(j) * q) === c : X(j) === x && Y(j) === y && Z(j) === z) { par[i] = j; break; } h = (h + 1) & mask; }
    if (i % 3000 === 2999) yield;
  }
  const root = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; }, at = I ? I.array : null, ix = (k) => at ? at[k] : k;
  for (let t = 0; t < ni; t += 3) { const a = root(ix(t)), b = root(ix(t + 1)); if (a !== b) par[b] = a; const c = root(ix(t + 2)), a2 = root(a); if (c !== a2) par[c] = a2; if (t % 9000 === 8997) yield; }
  const lo = new Float32Array(n * 3).fill(1e9), hi = new Float32Array(n * 3).fill(-1e9);
  for (let i = 0; i < n; i++) { const r = root(i) * 3, x = X(i), y = Y(i), z = Z(i); if (x < lo[r]) lo[r] = x; if (y < lo[r + 1]) lo[r + 1] = y; if (z < lo[r + 2]) lo[r + 2] = z; if (x > hi[r]) hi[r] = x; if (y > hi[r + 1]) hi[r + 1] = y; if (z > hi[r + 2]) hi[r + 2] = z; if (i % 6000 === 5999) yield; }
  const nt = ni / 3 | 0, bin = new Uint8Array(nt), cnt = new Int32Array(BINS);
  for (let t = 0; t < nt; t++) { const r = root(ix(t * 3)) * 3, s = Math.hypot(hi[r] - lo[r], hi[r + 1] - lo[r + 1], hi[r + 2] - lo[r + 2]) / 2, b = Math.max(0, Math.min(BINS - 1, Math.ceil(Math.log(Math.max(s, 1e-4) / LO) / K))); bin[t] = b; cnt[b]++; if (t % 6000 === 5999) yield; }
  let small = 0; const lim = Math.ceil(Math.log(0.6 / LO) / K); for (let b = 0; b <= lim; b++) small += cnt[b]; if (small < nt * 0.2 || small < 1500) return null;   // nearly all of it is large: nothing to gain
  const start = new Int32Array(BINS + 1); let s = 0; for (let b = BINS - 1; b >= 0; b--) { start[b] = s; s += cnt[b]; } const cum = Array.from({ length: BINS }, (_, b) => (start[b] + cnt[b]) * 3), out = n > 65535 ? new Uint32Array(nt * 3) : new Uint16Array(nt * 3), pos = start.slice();
  for (let t = 0; t < nt; t++) { const d = pos[bin[t]]++ * 3, k = t * 3; out[d] = ix(k); out[d + 1] = ix(k + 1); out[d + 2] = ix(k + 2); if (t % 9000 === 8999) yield; }
  return { cum, out, n: nt * 3 };
}
function* look() {
  const st = [C.scene], found = []; let n = 0; const cam = C.camera.position;
  while (st.length) { const o = st.pop(); if (++n % 500 === 0) yield; if (!o.visible) continue; for (const c of o.children) st.push(c); if (!can(o)) continue; const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const e = o.matrixWorld.elements, s = g.boundingSphere.center; found.push([Math.hypot(e[0] * s.x + e[4] * s.y + e[8] * s.z + e[12] - cam.x, e[2] * s.x + e[6] * s.y + e[10] * s.z + e[14] - cam.z), o]); }
  found.sort((a, b) => a[0] - b[0]); let took = 0;
  for (const [, o] of found) {
    if (!o.parent || !can(o)) continue; const g = o.geometry; o._dt = true;
    if (!g._dt) { const v = g.attributes.position.version, I = g.index, r = yield* sortParts(g); g._dt = r || 1; if (!r) continue; if (g.attributes.position.version !== v || g.index !== I || g.drawRange.count !== Infinity) { g._dt = 1; continue; } const a = new THREE.BufferAttribute(r.out, 1); if (I && I.onUploadCallback) a.onUploadCallback = I.onUploadCallback; g.setIndex(a); r.out = null; if (!g.boundingBox) g.computeBoundingBox(); took++; yield; }
    if (g._dt !== 1) { TD.list.push({ o, g }); }
    if (took >= (TF.phone ? 3 : 8)) return;
  }
}
/* how much of each is worth drawing from here */
TD.step = (dt) => {
  if (!C || !TD.on) return; T += dt; next -= dt; if (next < 0 && !busy && !TF.busy()) { busy = true; TF.later(look).then(() => { busy = false; next = 4; }); }
  if (T < 0.2) return; T = 0; const cam = C.camera.position, P = window.TownPerf, lim = (P && P.small ? P.small() : 0.0062) * (C.camera.fov || 60) / 60 * (P && P.wide || 1); let gone = 0;
  for (const q of TD.list) { q.g._near = 1e9; } for (const q of TD.list) { if (!q.o.parent) { gone++; continue; } if (q.g.drawRange.start) continue; B3.copy(q.g.boundingBox).applyMatrix4(q.o.matrixWorld); q.g._near = Math.min(q.g._near, B3.distanceToPoint(cam) / (q.k || (q.k = Math.max(1e-6, q.o.matrixWorld.getMaxScaleOnAxis())))); }
  for (const q of TD.list) { const g = q.g, r = g._near * lim, D = g._dt; if (g._near > 1e8) continue; const b = Math.floor(Math.log(Math.max(r, LO * 0.5) / LO) / K); const want = b < 1 ? D.n : D.cum[Math.min(b, BINS - 1)]; if (g.drawRange.count !== want) g.drawRange.count = want; }
  if (gone > 20) TD.list = TD.list.filter((q) => q.o.parent);
};
/* another camera (the map's picture, a photo from far away) wants everything */
TD.aside = () => { const l = TD.list.map((q) => [q.g, q.g.drawRange.count]); l.forEach(([g]) => { g.drawRange.count = Infinity; }); return () => l.forEach(([g, n]) => { g.drawRange.count = n; }); };
TD.init = (api) => { C = api; C.frameHooks.push((dt) => { try { TD.step(Math.min(dt, 0.1)); } catch (e) { if (!TD._e) { TD._e = 1; TD.on = false; TD.aside(); console.warn('[detail]', e); } } }); };
TD.saved = () => TD.list.reduce((s, q) => s + Math.max(0, q.g._dt.n - q.g.drawRange.count) / 3, 0);
TD._dev = { sortParts, can };
})();
