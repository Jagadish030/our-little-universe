/* ════════════════════════════════════════════════════════════════════════
   🧺 TOWN BATCH: small still things of one material are drawn in one go.
   The things themselves stay in the town exactly as they were (every plug-in can still find, move, hide or
   tap them); only their drawing is shared. Each one is looked at several times a second, and the moment it
   moves, hides or changes it leaves the shared drawing and is drawn by itself again.
   Off with ?nobatch. Needs the library in js/vendor, which leaves out anything marked _bt.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
'use strict';
const TF = window.TownFlow; if (!TF || !TF.join || /[?&]nobatch/.test(location.search)) return;
const THREE = window.THREE, TB = window.TownBatch = { list: [], on: true }, CELL = 80, NEAR = 400, FAR = 470, MAXV = 6000, CLS = [1, 5];
let C = null, root = null, ticks = 0, busy = false, next = 1; const N3 = new THREE.Matrix3(), unit = (s) => { const A = s.array; return !s.normalized ? 1 : A instanceof Int16Array ? 1 / 32767 : A instanceof Uint16Array ? 1 / 65535 : A instanceof Int8Array ? 1 / 127 : A instanceof Uint8Array || A instanceof Uint8ClampedArray ? 1 / 255 : 1; };   // packed models keep their corners as whole numbers
const OKA = { position: 1, normal: 1, uv: 1, uv2: 1, color: 1 }, now = () => performance.now();

function okMat(m) {
  if (!m || Array.isArray(m) || m.transparent || m.wireframe || !(m.isMeshLambertMaterial || m.isMeshStandardMaterial || m.isMeshBasicMaterial || m.isMeshPhongMaterial) || m.skinning || m.morphTargets) return false;
  if (m._bk === undefined) { const own = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile'); m._bk = !own || (Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') && /^craft-/.test(String(m.customProgramCacheKey()))) ? 1 : 0; }   // those shaders work from the place in the world, so they look the same
  return m._bk === 1;
}
function okObj(o) {
  if (o._nb || o._bt || !o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || !o.frustumCulled || o.renderOrder || o.userData.noBatch || !okMat(o.material) || Object.prototype.hasOwnProperty.call(o, 'onBeforeRender')) return false;
  const g = o.geometry; if (!g || !g.attributes || !g.attributes.position || !g.attributes.normal || g.morphAttributes && Object.keys(g.morphAttributes).length || g.drawRange.start || g.drawRange.count !== Infinity) return false; if (g.attributes.position.count > MAXV) return false;
  for (const k in g.attributes) if (!OKA[k]) return false;
  if (o.layers.mask !== 1 && !(o.layers.mask === 0 && o._sm === 1 && o._mask === 1)) return false; return true;
}
const snap = (e) => [e[0], e[2], e[5], e[8], e[12], e[13], e[14]], same = (s, e) => s[0] === e[0] && s[1] === e[2] && s[2] === e[5] && s[3] === e[8] && s[4] === e[12] && s[5] === e[13] && s[6] === e[14];
const sig = (g) => Object.keys(g.attributes).filter((k) => OKA[k]).sort().map((k) => k + g.attributes[k].itemSize).join();
function rootOf(o) { let p = o.parent; while (p && p !== C.scene && !p._tog && !p._sleepy) p = p.parent; return p || null; }
function skipRoot(o) { return o === root || o._noBatch || (window.TownIsles && TownIsles.list || []).some((I) => I.G === o || I.D === o) || o === C.me3d; }

/* many copies of one shape (trees, lamps, windows): left out while all of them are behind you or too small to see */
const IL = TB.inst = [], M4 = new THREE.Matrix4(), PM = new THREE.Matrix4(), FR = new THREE.Frustum(), SP = new THREE.Sphere();
function inst(o, t) {
  if (o._il || o._nb || !o.count || !o.geometry || !o.geometry.attributes.position || o.material && o.material._bk === undefined && !okMat(o.material) && o.material.isShaderMaterial) return; const v = o.instanceMatrix.version, e = o.matrixWorld.elements;
  if (!o._iv || o._iv[0] !== v || o._iv[1] !== o.count || !same(o._iv[2], e)) { if (o._iv && ++o._ic > 2) { o._nb = true; return; } o._ic = o._ic || 0; o._iv = [v, o.count, snap(e), t]; return; } if (t - o._iv[3] < 3500) return;
  const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const bs = g.boundingSphere, a = o.instanceMatrix.array, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; let r = 0;
  for (let i = 0; i < o.count; i++) { M4.fromArray(a, i * 16).premultiply(o.matrixWorld); SP.copy(bs).applyMatrix4(M4); if (!(SP.radius > 0)) continue; r = Math.max(r, SP.radius); const c = SP.center; lo[0] = Math.min(lo[0], c.x); lo[1] = Math.min(lo[1], c.y); lo[2] = Math.min(lo[2], c.z); hi[0] = Math.max(hi[0], c.x); hi[1] = Math.max(hi[1], c.y); hi[2] = Math.max(hi[2], c.z); }
  if (!(r > 0)) return; r *= 1.15; o._il = true; IL.push({ o, v, n: o.count, e: o._iv[2], lo, hi, r, s: new THREE.Sphere(new THREE.Vector3((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2), Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + r + 1) });
}
function instStep(c, lim) {   // runs as the picture is drawn, with the camera that draws it: rides, planes and seats each bring their own
  const cam = c.getWorldPosition(CP); PM.copy(c.projectionMatrix); PM.elements[0] *= 0.94; PM.elements[5] *= 0.94; M4.copy(c.matrixWorld).invert().premultiply(PM);
  FR.setFromProjectionMatrix(M4);
  for (let i = IL.length - 1; i >= 0; i--) {
    const q = IL[i], o = q.o; if (o.instanceMatrix.version !== q.v || o.count !== q.n || !o.parent || !same(q.e, o.matrixWorld.elements)) { IL.splice(i, 1); o._il = false; o._bt = false; if ((o._ic = (o._ic || 0) + 1) > 2) o._nb = true; o._iv = null; continue; }
    const dx = Math.max(q.lo[0] - cam.x, 0, cam.x - q.hi[0]), dy = Math.max(q.lo[1] - cam.y, 0, cam.y - q.hi[1]), dz = Math.max(q.lo[2] - cam.z, 0, cam.z - q.hi[2]); o._bt = Math.sqrt(dx * dx + dy * dy + dz * dz) * lim > q.r || !FR.intersectsSphere(q.s);
  }
}

/* look for still things nearby, a slice at a time, and join them */
function* gather() {
  const cam = C.camera.position, groups = new Map(), st = [...C.scene.children].filter((o) => o.visible && !skipRoot(o)), t = now(); let n = 0;
  while (st.length) {
    const o = st.pop(); if (++n % 400 === 0) yield; if (!o.visible) continue; for (const c of o.children) st.push(c); if (o.isInstancedMesh) { inst(o, t); continue; } if (!okObj(o)) continue;
    const e = o.matrixWorld.elements; if (Math.hypot(e[12] - cam.x, e[14] - cam.z) > NEAR || Math.abs(e[13] - cam.y) > 400) { continue; }
    if (!o._bs || !same(o._bs, e)) { if (o._bs && ++o._bm > 1) o._nb = true; o._bm = o._bm || 0; o._bs = snap(e); o._bn = t; continue; } if (t - o._bn < 3500) continue;
    const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const r = g.boundingSphere.radius * Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10])); if (!(r < 30)) continue; const top = rootOf(o); if (!top) continue;
    let c = 0; while (c < CLS.length && r > CLS[c]) c++; const k = o.material.uuid + '|' + Math.floor(e[12] / CELL) + ',' + Math.floor(e[14] / CELL) + ',' + Math.floor(e[13] / 30) + '|' + c + '|' + (o.receiveShadow ? 1 : 0) + top.id + sig(g); let q = groups.get(k); if (!q) groups.set(k, (q = { mat: o.material, top, rec: o.receiveShadow, L: [], v: 0, r: 0 })); q.L.push(o); q.v += g.attributes.position.count; q.r = Math.max(q.r, r);
  }
  for (const q of groups.values()) { if (q.L.length < 2) continue; let part = [], v = 0; for (const o of q.L) { const c = o.geometry.attributes.position.count; if (v + c > 60000) { yield* join(q, part, v); part = []; v = 0; } part.push(o); v += c; } if (part.length > 1) yield* join(q, part, v); yield; }
}
function* join(q, L, nv) {
  const first = L[0].geometry.attributes, has = Object.keys(first).filter((k) => OKA[k]); let ni = 0; L.forEach((o) => { ni += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; });
  const P = new Float32Array(nv * 3), N = new Int8Array(nv * 4), ix = new Uint16Array(ni), uv = {}, mem = []; has.forEach((k) => { if (k === 'uv' || k === 'uv2' || k === 'color') uv[k] = new Float32Array(nv * first[k].itemSize); }); let v = 0, i = 0, done = 0;
  for (const o of L) {
    if (!okObj(o) || !same(o._bs, o.matrixWorld.elements)) continue; const g = o.geometry, A = g.attributes, p = A.position, n = A.normal, e = o.matrixWorld.elements, c = p.count; N3.getNormalMatrix(o.matrixWorld); const m = N3.elements, pu = unit(p), flip = o.matrixWorld.determinant() < 0; if (flip) continue;
    for (let a = 0; a < c; a++) {
      let x = p.getX(a) * pu, y = p.getY(a) * pu, z = p.getZ(a) * pu; const j = (v + a) * 3; P[j] = e[0] * x + e[4] * y + e[8] * z + e[12]; P[j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; P[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      x = n.getX(a); y = n.getY(a); z = n.getZ(a); const X = m[0] * x + m[3] * y + m[6] * z, Y = m[1] * x + m[4] * y + m[7] * z, Z = m[2] * x + m[5] * y + m[8] * z, l = 127 / (Math.sqrt(X * X + Y * Y + Z * Z) || 1), b = (v + a) * 4; N[b] = X * l; N[b + 1] = Y * l; N[b + 2] = Z * l;
    }
    for (const k in uv) { const s = A[k], w = s.itemSize, T = uv[k], f = unit(s); for (let a = 0; a < c; a++) { const j = (v + a) * w; T[j] = s.getX(a) * f; T[j + 1] = s.getY(a) * f; if (w > 2) T[j + 2] = s.getZ(a) * f; if (w > 3) T[j + 3] = s.getW(a) * f; } }
    const s0 = i, I = g.index; if (I) for (let a = 0; a < I.count; a++) ix[i++] = v + I.getX(a); else for (let a = 0; a < c; a++) ix[i++] = v + a;
    mem.push({ o, s: s0, n: i - s0, g, pv: p.version, par: o.parent, e: o._bs }); v += c; if ((done += c) > 2500) { done = 0; yield; }
  }
  if (mem.length < 2) return; const G = new THREE.BufferGeometry();
  const add = (k, arr, w, norm) => { const a = new THREE.BufferAttribute(arr, w, norm); G.setAttribute(k, a); return a; }; add('position', P, 3);
  add('normal', N, 4, true); for (const k in uv) { const w = first[k].itemSize; let T = uv[k]; if (k === 'color') { let big = false; for (let a = 0; a < T.length; a++) if (T[a] > 1) { big = true; break; } if (!big) { const U = new Uint8Array(T.length); for (let a = 0; a < T.length; a++) U[a] = T[a] * 255 + 0.5; add(k, U, w, true); continue; } } add(k, T, w, false); }
  G.setIndex(new THREE.BufferAttribute(i === ni ? ix : ix.slice(0, i), 1)); { const A = P.subarray(0, v * 3), c = new THREE.Vector3(), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let a = 0; a < A.length; a++) { const w = a % 3; if (A[a] < lo[w]) lo[w] = A[a]; if (A[a] > hi[w]) hi[w] = A[a]; } c.set((lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2); G.boundingSphere = new THREE.Sphere(c, Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2); }
  if (!(G.boundingSphere.radius < CELL * 2)) { G.dispose(); mem.forEach((d) => { d.o._nb = true; }); return; }   // a joined piece never reaches beyond its own square of town: if the sums say so, leave it alone
  // everything may have taken a few pictures: only those that still stand as they did are handed over
  const B = new THREE.Mesh(G, q.mat); B.receiveShadow = q.rec; B.matrixAutoUpdate = false; B._sm = 0; B._nb = true; B.userData.noSnow = true; B.raycast = () => {}; const S = G.boundingSphere, b = { m: B, mem, top: q.top, r: q.r, at: 0, live: mem.length, x: S.center.x, y: S.center.y, z: S.center.z, R: S.radius, mat: q.mat }; root.add(B);
  mem.forEach((d) => { const why = changed(d, b); if (why) leave(b, d, why); else { d.o._bt = true; if (d.o.layers.mask === 0) d.o.layers.mask = 1; } }); if (b.live < 2) drops(b); else TB.list.push(b);
}
function changed(d, b) {
  const o = d.o; if (o.parent !== d.par || o.geometry !== d.g || o.material !== b.mat || !same(d.e, o.matrixWorld.elements)) return 1; if (d.g.attributes.position.version !== d.pv) return 1; let p = o; while (p && p !== b.top) { if (!p.visible) return p; p = p.parent; } return p ? 0 : 1;
}
function leave(b, d, why) {
  if (d.out) return; d.out = true; b.live--; d.o._bt = false; d.o._bs = null; if (why === 1) { if ((d.o._bl = (d.o._bl || 0) + 1) > 1) d.o._nb = true; } else if (why === d.o) { if ((d.o._bh = (d.o._bh || 0) + 1) > 2) d.o._nb = true; } else if (why && why !== 2) why._tog = true;   // a whole room or floor was hidden: next time it gets its own
  if (why !== 2) { const ix = b.m.geometry.index; if (ix.array) { ix.array.fill(0, d.s, d.s + d.n); ix.needsUpdate = true; } }
}
function drops(b) { b.mem.forEach((d) => leave(b, d, 2)); root.remove(b.m); b.m.geometry.dispose(); b.dead = true; }

const CP = new THREE.Vector3(), limNow = () => (window.TownPerf && (TownPerf.lim || TownPerf.small && TownPerf.small()) || 0.0062) * (C.camera.fov || 60) / 60 * (window.TownPerf && TownPerf.wide || 1);
TB.step = (dt) => {
  if (!C || !TB.on) return; const cam = C.camera.position, lim = limNow(); ticks++; let dead = 0;
  for (let i = 0; i < TB.list.length; i++) {
    const b = TB.list[i]; if (b.dead) { dead++; continue; } let p = b.top, v = true; while (p) { if (!p.visible) { v = false; break; } p = p.parent; if (!p) break; } const d = Math.hypot(b.x - cam.x, b.y - cam.y, b.z - cam.z); b.m.visible = v && (d - b.R) * lim < b.r;
    if (d > FAR + b.R) { drops(b); continue; }
    if (v) for (let k = (ticks + i) % 6; k < b.mem.length; k += 6) { const q = b.mem[k]; if (q.out) continue; const w = changed(q, b); if (w) leave(b, q, w); } if (b.live < 2) drops(b);
  }
  if (dead) TB.list = TB.list.filter((b) => !b.dead);
  next -= dt; if (next < 0 && !busy && !TF.busy()) { busy = true; TF.later(gather).then(() => { busy = false; next = 3; }); }
};
/* another camera wants the town as it really is: joined drawings step aside, then come back */
TB.aside = () => { const l = [], v = root ? root.visible : true; if (root) root.visible = false; IL.forEach((q) => { if (q.o._bt) { q.o._bt = false; l.push(q.o); } }); TB.list.forEach((b) => { if (!b.dead) b.mem.forEach((d) => { if (!d.out && d.o._bt) { d.o._bt = false; l.push(d.o); } }); }); return () => { if (root) root.visible = v; l.forEach((o) => { o._bt = true; }); }; };
TB.init = (api) => { C = api; root = new THREE.Group(); root.name = 'batches'; root.matrixAutoUpdate = false; C.scene.add(root); const was = C.scene.onBeforeRender; C.scene.onBeforeRender = function (r, s, cam) { if (TB.on && cam === C.camera && IL.length) { try { instStep(cam, limNow()); } catch (e) { if (!TB._f) { TB._f = 1; console.warn('[batch]', e); } } } return was && was.apply(this, arguments); }; C.frameHooks.push((dt) => { try { TB.step(Math.min(dt, 0.1)); } catch (e) { if (!TB._e) { TB._e = 1; TB.on = false; TB.list.forEach((b) => { if (!b.dead) drops(b); }); IL.forEach((q) => { q.o._bt = false; }); console.warn('[batch]', e); } } }); };
TB.saved = () => TB.list.reduce((s, b) => s + (b.m.visible ? b.live - 1 : 0), 0);
})();
