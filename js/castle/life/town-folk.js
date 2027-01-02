/* ════════════════════════════════════════════════════════════════════════
   TOWN FOLK — real people for the whole town.
   Twenty-four people with real faces, hair and clothes, and forty movements
   for each. Everybody in town keeps their simple, cheap body in the distance;
   whoever comes near you gets a real one: they walk with their weight, look
   at you, blink, chat, sit, sip and wave.
   People, movements and birds: Microsoft Rocketbox, MIT licence.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
'use strict';
const TF = window.TownFolk = { on: false }, DIR = 'Assets/Town/folk/', PI = Math.PI, TAU = PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
let C, THREE, LB, PH, LITE, MV = null;
/* who there is: f/m, and a simple description for the ones the town uses at random */
const W = ['female-adult-01', 'female-adult-03', 'female-adult-05', 'female-adult-09', 'female-adult-13', 'female-adult-15', 'female-adult-17', 'business-female-01', 'business-female-02', 'medical-female-02', 'chef-female-01'], M = ['male-adult-01', 'male-adult-03', 'male-adult-05', 'male-adult-08', 'male-adult-11', 'male-adult-17', 'business-male-04', 'business-male-05', 'business-male-06', 'wood-male-01', 'gardener-male-01'], KID = ['female-child-01', 'male-child-01'];
/* everyone who has a name */
TF.CAST = { Tara: 'female-child-01', 'Grandma Leela': 'business-female-02', 'Postmaster Dev': 'business-male-04', 'Mayor Asha': 'business-female-01', Mia: 'female-adult-13', Rohan: 'male-adult-08', Luca: 'male-adult-11', Anaya: 'female-adult-09', Vikram: 'business-male-05', Sara: 'female-adult-17', Meera: 'female-adult-03', Arjun: 'male-adult-17', Chotu: 'male-adult-01', Hari: 'wood-male-01', 'Captain Ravi': 'male-adult-05', Nila: 'female-adult-05', Kavya: 'chef-female-01', Priya: 'female-adult-15', Kabir: 'business-male-06', Gopal: 'gardener-male-01', 'Dr. Nandini': 'medical-female-02', 'Grandpa Raghav': 'male-adult-03', Pihu: 'female-child-01', Aarav: 'male-child-01' };
TF.KEEPER = { cafe: 'Mia', bakery: 'Rohan', pizza: 'Luca', books: 'Anaya', cinema: 'Vikram', icecream: 'Sara', flowers: 'Meera', toys: 'Arjun', snack: 'Chotu', farm: 'Hari', fishmarket: 'Captain Ravi', market: 'Nila' };
TF.cast = (av, shop) => { const n = TF.KEEPER[shop]; if (n && av && av.userData) { av.userData.model = TF.CAST[n]; av.userData.name = n; } return av; };
const STREET = { f: W.slice(0, 8), m: M.slice(0, 9) }, sexOf = (n) => (/female/.test(n) ? 'f' : 'm'), isKid = (n) => /child/.test(n);
TF.women = W; TF.men = M; TF.kids = KID;
const now = () => performance.now() / 1000;

/* ════════════════════ movements ════════════════════ */
const CLIP = {};
async function moves() {
  const buf = await (await fetch(DIR + 'moves.bin')).arrayBuffer(), n = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), D = new Int16Array(buf, 4 + n);
  MV = { H, D, names: new Set(Object.keys(H.clips)) };
}
/* unpacked only when somebody first needs it */
function clip(name) {
  if (CLIP[name]) return CLIP[name]; const c = MV.H.clips[name], D = MV.D; if (!c) return null; let t = c.at, nk = c.k.reduce((a, b) => a + b, 0), q = c.at + nk + c.pk; const p = q + nk * 4, tr = [];
  MV.H.bones.forEach((b, i) => { const k = c.k[i]; if (!k) return; const T = new Float32Array(k), V = new Float32Array(k * 4); for (let j = 0; j < k; j++) T[j] = D[t + j] / c.fps; for (let j = 0; j < k * 4; j++) V[j] = D[q + j] / 32767; t += k; q += k * 4; tr.push(new THREE.QuaternionKeyframeTrack(b + '.quaternion', T, V)); });
  const T = new Float32Array(c.pk), V = new Float32Array(c.pk * 3); for (let j = 0; j < c.pk; j++) T[j] = D[t + j] / c.fps; for (let j = 0; j < c.pk * 3; j++) V[j] = D[p + j] / 10000; tr.push(new THREE.VectorKeyframeTrack('Rp.position', T, V));
  const a = new THREE.AnimationClip(name, (c.n - 1) / c.fps, tr); a.once = !!c.once; a.sp = c.sp || 0; return (CLIP[name] = a);
}

/* ════════════════════ bodies ════════════════════ */
const SRC = {};
const small = (t, n) => { const im = t && t.image; if (!im || !(im.width > n)) return t; const cv = document.createElement('canvas'); cv.width = cv.height = n; const g = cv.getContext('2d', { willReadFrequently: false }); g.drawImage(im, 0, 0, n, n); t.image = cv; t.needsUpdate = true; if (im.close) im.close(); return t; };
function source(name) {
  return SRC[name] || (SRC[name] = (async () => {
    if (!MV) await (TF._mv = TF._mv || moves()); await C.ensureGLB(); const f = await C.loadGLB(DIR + name + '.glb'), S = f.scene; let hip = 0.92;
    S.traverse((o) => { if (o.isBone && o.name === 'Bip01') hip = o.position.y; if (!o.isMesh) return; const m0 = o.material, hair = m0.name === 'hair', glass = m0.name === 'glass', map = m0.map; if (map) { map.encoding = THREE.LinearEncoding; if (PH) small(map, m0.name === 'head' ? 512 : hair ? 256 : 512); map.anisotropy = PH ? 2 : 4; }
      const q = { map, emissiveMap: map || null, emissive: 0x000000, skinning: true, side: hair || glass ? THREE.DoubleSide : THREE.FrontSide, alphaTest: hair || glass ? 0.4 : 0 }; o.material = PH || LITE ? new THREE.MeshLambertMaterial(q) : new THREE.MeshStandardMaterial(Object.assign(q, { roughness: hair ? 0.62 : m0.name === 'head' ? 0.58 : 0.84, metalness: 0 })); o.material.name = m0.name; if (hair && !PH) o.material.alphaToCoverage = true; o.castShadow = !PH; o.receiveShadow = !PH; o.frustumCulled = false; o._keep = true; });
    return { S, hip, name, sex: sexOf(name), kid: isKid(name) };
  })().catch((e) => { delete SRC[name]; throw e; }));
}
let Q, E;
class Folk {
  constructor(src) {
    this.src = src; this.sex = src.sex; this.g = new THREE.Group(); const i = (this.inst = THREE.SkeletonUtils.clone(src.S)); this.g.add(i); this.rp = new THREE.Object3D(); this.rp.name = 'Rp'; i.add(this.rp); this.B = {}; this.M = []; i.traverse((o) => { if (o.isBone) this.B[o.name.replace(/^Bip0\d_?/, '') || 'root'] = o; if (o.isMesh) { o.material = o.material.clone(); this.M.push(o.material); } o._keep = true; });
    this.mx = new THREE.AnimationMixer(i); this.acts = {}; this.cur = null; this.k = src.hip / 0.92; this.v = 0; this.t = Math.random() * 50; this.bl = 1 + Math.random() * 4; this.idleT = 0; this.over = null; this.talkT = 0; this.lx = this.ly = 0; this.hq = null; this.rest = {}; this.rp0 = {}; ['MJaw'].forEach((n) => { if (this.B[n]) this.rest[n] = this.B[n].quaternion.clone(); });
    const sh = new THREE.Mesh(C.unitPlane, C.blobMat); sh.rotation.x = -PI / 2; sh.position.y = 0.02; sh.scale.set(0.95, 0.95, 1); if (PH || LITE) this.g.add(sh); this.free = false;
  }
  has(n) { return MV.names.has(this.sex + '_' + n) || MV.names.has((this.sex === 'f' ? 'm_' : 'f_') + n); }
  act(n) { let a = this.acts[n]; if (a) return a; const c = clip(this.sex + '_' + n) || clip((this.sex === 'f' ? 'm_' : 'f_') + n); if (!c) return null; a = this.acts[n] = this.mx.clipAction(c); if (c.once) { a.setLoop(THREE.LoopOnce); a.clampWhenFinished = true; } return a; }
  play(n, fade, from) { if (this.cur === n) return this.acts[n]; const a = this.act(n), o = this.cur && this.acts[this.cur]; if (!a) return null; fade = fade == null ? 0.32 : fade; a.reset(); a.enabled = true; a.setEffectiveWeight(1); if (from === 'phase' && o) a.time = (o.time / o.getClip().duration) * a.getClip().duration; else if (!a.getClip().once) a.time = Math.random() * a.getClip().duration * 0.8; a.play(); if (o && o !== a) { if (fade > 0.01) o.crossFadeTo(a, fade, false); else o.stop(); } this.cur = n; return a; }
  /* something particular to do for a while: wave, clap, drink… */
  do(n, sec) { const a = this.play(n, 0.28); if (!a) return; this.over = { n, till: now() + (sec || (a.getClip().once ? a.getClip().duration - 0.25 : 4)) }; }
  talk(sec) { this.talkT = now() + sec; }
  /* v: how fast they go; o: {sit, act, look: Vector3} */
  step(dt, v, o) {
    const T = now(); this.t += dt; this.v += (v - this.v) * Math.min(1, dt * 9); const V = this.v / this.k / (this.sc || 1); let want, rate = 1; if (this.over && (T > this.over.till || V > 0.5)) this.over = null;
    if (V > 0.14) { const run = V > 2.05, w = run ? 'run_neutral_01' : V > 1.36 ? 'walk_fast_01' : V > 0.84 ? 'walk_neutral_01' : 'walk_stroll_01', c = clip(this.sex + '_' + w); want = w; rate = clamp(V / (c.sp || 1.2), 0.55, 1.6); }
    else if (this.over) want = this.over.n; else if (o.act && this.has(o.act)) want = o.act;
    else if (o.sit) { const talk = T < this.talkT; want = o.table ? (talk ? 'sit_table_idle_relaxed_01' : 'sit_table_idle_neutral_01') : talk ? 'sit_chair_idle_neutral_01' : 'sit_chair_breathe_01'; }
    else if (T < this.talkT) { if (T > this.idleT || !/talk/.test(this.idle || '')) { this.idleT = T + 3 + Math.random() * 4; this.idle = ['gestic_talk_neutral_01', 'gestic_talk_neutral_02', 'gestic_talk_relaxed_01', 'gestic_talk_excited_01'][Math.random() * 4 | 0]; } want = this.idle; }
    else if (o.listen) want = 'gestic_listen_neutral_01';
    else { if (T > this.idleT || /talk/.test(this.idle || '')) { this.idleT = T + 7 + Math.random() * 12; this.idle = ['idle_neutral_01', 'idle_neutral_03', 'idle_breathe_01', 'idle_breathe_01', 'idle_look_around_01', 'idle_waiting_01'][Math.random() * 6 | 0]; } want = this.idle; }
    const wk = /walk|run/, a = this.play(want, wk.test(want) !== wk.test(this.cur || '') ? 0.24 : 0.4, wk.test(want) && wk.test(this.cur || '') ? 'phase' : null) || this.acts[this.cur]; if (a) a.timeScale = wk.test(this.cur) ? rate : 1;
    { const w = (o.lit || 0) * (TownWorld.U && TownWorld.U.uNight ? TownWorld.U.uNight.value : 0) * 0.34; if (Math.abs(w - (this.lw || 0)) > 0.004) { this.lw = w; for (const m of this.M) if (m.emissiveMap) m.emissive.setRGB(w, w * 0.76, w * 0.5); } }   // warm lamplight indoors
    this.mx.update(dt); if (o.carry || this.cw > 0.01) this.carry(dt, o.carry); const R = this.B.root; R.position.copy(this.rp.position).multiplyScalar(this.k);
    this.face(dt, T, o);
  }
  /* a tray in the right hand: the arm stays bent and the tray stays level, however they walk */
  carry(dt, on) {
    if (!this.cq) { const a = this.act('drink_idle'); this.cq = []; if (a) a.getClip().tracks.forEach((t) => { const m = t.name.match(/(R_(?:Clavicle|UpperArm|Forearm|Hand|Finger\w*))\.quaternion$/); if (m && this.B[m[1]]) this.cq.push([this.B[m[1]], new THREE.Quaternion().fromArray(t.values, 0)]); }); }
    this.cw = (this.cw || 0) + ((on ? 1 : 0) - (this.cw || 0)) * Math.min(1, dt * 6); for (const [b, q] of this.cq) b.quaternion.slerp(q, this.cw); const h = this.held; if (h && h.userData.level && h.parent) { this.g.updateMatrixWorld(true); h.parent.getWorldQuaternion(Q[0]).invert(); this.g.getWorldQuaternion(Q[1]); h.quaternion.copy(Q[0]).multiply(Q[1]); h.parent.getWorldPosition(V1); V2b.set(0.02, 0.05, 0.13).applyQuaternion(Q[1]).add(V1); h.position.copy(h.parent.worldToLocal(V2b)); }
  }
  /* eyes, mouth, and a head that turns to whoever it is talking to */
  face(dt, T, o) {
    const h = this.B.Head; if (h) { if (!this.hq) { this.hq = { b: h.quaternion.clone(), w: new THREE.Quaternion() }; } if (!h.quaternion.equals(this.hq.w)) this.hq.b.copy(h.quaternion); let yw = 0, pt = 0; if (o.look) { V1.copy(o.look); this.g.worldToLocal(V1); const hy = this.k * 1.56, d = Math.hypot(V1.x, V1.z); yw = Math.atan2(V1.x, V1.z); pt = Math.atan2(V1.y - hy, d); if (Math.abs(yw) > 1.75) yw = pt = 0; } const e = Math.min(1, dt * 3.6); this.lx += (clamp(yw, -1.05, 1.05) - this.lx) * e; this.ly += (clamp(pt, -0.45, 0.4) - this.ly) * e;
      if (Math.abs(this.lx) + Math.abs(this.ly) > 0.004) { Q[0].setFromRotationMatrix(M4.copy(this.g.matrixWorld).invert().multiply(h.parent.matrixWorld)); Q[1].copy(Q[0]).invert(); Q[2].setFromEuler(E.set(-this.ly, this.lx, 0, 'YXZ')); h.quaternion.copy(Q[1]).multiply(Q[2]).multiply(Q[0]).multiply(this.hq.b); } else h.quaternion.copy(this.hq.b); this.hq.w.copy(h.quaternion); }
    if (this.far) return; this.bl -= dt; let b = 0; if (this.bl < 0) { b = Math.sin(clamp(-this.bl / 0.16, 0, 1) * PI); if (this.bl < -0.16) this.bl = Math.random() < 0.15 ? 0.12 : 2 + Math.random() * 4; } if (o.act === 'sleep') b = 1; for (const n of LIDS) { const q = this.B[n]; if (q && q._b !== b) { q._b = b; const p = this.rp0[n] || (this.rp0[n] = q.position.clone()); q.position.set(p.x - 0.0105 * b, p.y + 0.0015 * b, p.z); } }
    const sp = T < this.talkT ? Math.max(0, Math.sin(this.t * 13) * 0.5 + Math.sin(this.t * 7.3) * 0.5 + 0.18) * (Math.sin(this.t * 1.9) > -0.6 ? 1 : 0) : 0; this.jw = (this.jw || 0) + (sp - (this.jw || 0)) * Math.min(1, dt * 18); this.turn('MJaw', this.jw * 0.1);
  }
  turn(n, a) { const b = this.B[n]; if (!b) return; if (Math.abs((b._a || 0) - a) < 0.002) return; b._a = a; b.quaternion.copy(this.rest[n]).multiply(Q[3].setFromAxisAngle(AX, a)); }
}
let V1, V2, V2b, M4, AX; const LIDS = ['LEyeBlinkTop', 'REyeBlinkTop'];

/* ════════════════════ who gets a real body ════════════════════ */
const POOL = {}, ACT = [], AV = new Set(); let NMAX = 10, R1 = 26, MODELS = 14; const loaded = new Set(), wait = new Set();
const inUse = (n) => ACT.reduce((a, b) => a + (b.f.src.name === n ? 1 : 0), 0);
function pick(sex, kid, seed) {
  if (kid) return KID[seed % 2]; const L = STREET[sex]; let best = null, bs = 1e9; for (let i = 0; i < L.length; i++) { const n = L[(i + seed) % L.length], s = inUse(n) * 10 + (loaded.has(n) ? 0 : loaded.size >= MODELS ? 1000 : 4) + i * 0.6; if (s < bs) { bs = s; best = n; } } return best;
}
const hash = (o) => o._fh || (o._fh = 1 + (Math.random() * 9973 | 0));
/* a stand-in body made by the castle: remember what it was meant to look like */
TF.onCitizen = (av, o) => { if (av && av.userData) { av.userData.lookO = o || {}; if (TF.on) AV.add(av); else (TF.early = TF.early || []).push(av); } return av; };
TF.name = (av, model) => { if (av && av.userData) av.userData.model = model; };
const seen = (o) => { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p.isScene) return true; } return false; };
const modelOf = (h) => { if (h.p) { const p = h.p; if (p.model) return p.model; if (!p._m || (!loaded.has(p._m) && loaded.size >= MODELS)) p._m = pick(p.dress ? 'f' : hash(p) % 5 < 2 ? 'f' : 'm', (p.s || 1) < 0.8, hash(p)); return p._m; } const u = h.av.userData; if (u.model) return u.model; const o = u.lookO || {}; return (u._m = u._m || pick(o.skirt || o.style === 'long' || o.style === 'bun' ? 'f' : 'm', (h.av.scale.x || 1) < 0.8, hash(u))); };
function bind(h, f) {
  h.f = f; f.free = false; f.v = 0; f.over = null; f.talkT = 0; f.lx = f.ly = 0; ACT.push(h);
  if (h.p) { h.p.real = f; const s = (h.p.s || 1) * (f.src.kid ? 1 / 0.75 : 1); f.sc = clamp(s, 0.85, 1.12); f.g.scale.setScalar(f.sc); f.g.position.set(h.p.x, (h.p.y || 0) + (h.p.up || 0), h.p.z); f.g.rotation.y = h.p.h || 0; C.scene.add(f.g); if (h.p.hold) hold(f, h.p.hold); }
  else { const av = h.av, u = av.userData; u.folk = f; h.hid = []; av.children.forEach((c) => { if (c.isSprite || c === f.g || !c.visible || c.userData.tag) return; h.hid.push(c); c.visible = false; }); f.sc = 1; f.g.scale.setScalar(1 / (av.scale.x || 1) * (f.src.kid ? clamp(av.scale.x / 0.75, 0.8, 1.15) : 1)); f.g.position.set(0, 0, 0); f.g.rotation.y = 0; av.add(f.g); av.getWorldPosition(h.wp = h.wp || new THREE.Vector3()); h.wl = h.wp.clone(); }
}
function unbind(h) { const f = h.f; if (!f) return; const i = ACT.indexOf(h); if (i >= 0) ACT.splice(i, 1); if (f.held) { f.held.parent && f.held.parent.remove(f.held); f.held = null; } if (f.g.parent) f.g.parent.remove(f.g); if (h.p) h.p.real = null; else { h.av.userData.folk = null; h.hid.forEach((c) => (c.visible = true)); } h.f = null; (POOL[f.src.name] = POOL[f.src.name] || []).push(f); }
/* a thing in the right hand */
function hold(f, o) { const b = f.B.R_Hand; if (!b) return; if (f.held && f.held.parent) f.held.parent.remove(f.held); f.held = o; if (!o) return; b.add(o); const k = 1 / (f.sc || 1); o.scale.setScalar((o.userData.s || 1) * k); o.position.set(...(o.userData.at || [0.09, 0.03, 0])); o.rotation.set(...(o.userData.rot || [0, 0, PI / 2])); }
TF.hold = (p, o) => { p.hold = o; if (p.real) hold(p.real, o); };
let tick = 0; const CAND = [], hosts = new Map();
const hostOf = (k, mk) => { let h = hosts.get(k); if (!h) hosts.set(k, (h = mk())); return h; };
function choose() {
  const cam = C.camera.position, P = C.player; CAND.length = 0; if (!P.out && !(C.KIT && C.KIT.inShop) && !TF.indoors) { while (ACT.length) unbind(ACT[0]); return; } C.camera.getWorldDirection(V2);
  const add = (h, x, y, z, pr) => { const dx = x - cam.x, dy = y + 1 - cam.y, dz = z - cam.z, d = Math.hypot(dx, dy, dz); if (d > R1 * (h.f ? 1.18 : 1)) return; const fr = (dx * V2.x + dy * V2.y + dz * V2.z) / (d || 1); h.d = d + (fr < 0.2 && d > 5 ? 14 : 0) - (h.f ? 2 : 0) - (pr || 0); CAND.push(h); };
  if (LB && LB.People) for (const p of LB.People.list) { if (p.hidden || p.noReal) continue; const dx = p.x - cam.x, dz = p.z - cam.z; if (dx * dx + dz * dz > R1 * R1 * 1.5) continue; add(hostOf(p, () => ({ p })), p.x, p.y || 0, p.z, p.model ? 8 : 0); }
  AV.forEach((av) => { if (!seen(av)) return; av.getWorldPosition(V1); add(hostOf(av, () => ({ av })), V1.x, V1.y, V1.z, av.userData.model ? 5 : 0); });
  CAND.sort((a, b) => a.d - b.d); CAND.length = Math.min(CAND.length, NMAX); for (let i = ACT.length - 1; i >= 0; i--) if (!CAND.includes(ACT[i])) unbind(ACT[i]);
  let n = 0; for (const h of CAND) { if (h.f) continue; const m = modelOf(h); if (!m) continue; const pool = POOL[m]; if (pool && pool.length) { bind(h, pool.pop()); if (++n >= 2) break; continue; } if (!loaded.has(m)) { if (!wait.has(m) && wait.size < 2) { wait.add(m); source(m).then(() => loaded.add(m)).catch((e) => console.warn('[folk]', m, e)).finally(() => wait.delete(m)); } continue; } if (inUse(m) > (PH ? 1 : 2)) { if (h.p && !h.p.model) h.p._m = null; continue; } if (n) continue; n++; SRC[m].then((s) => { if (!h.f && CAND.includes(h)) bind(h, new Folk(s)); }); }
}
const EM = { wave: 'wave_01', heart: 'wave_01', kiss: 'wave_01', clap: 'claphands_01', cheer: 'claphands_01', dance: 'dancing_neutral', laugh: 'gestic_laugh_low', hug: 'gestic_talk_excited_01' };
TF.bubble = (av, text) => { const f = av && (av.userData ? av.userData.folk : av.real); if (f) f.talk(clamp(String(text).length * 0.06, 1.2, 6)); };
const ME = {};
function step(dt) {
  tick -= dt; if (tick <= 0) { tick = 0.22; choose(); } const cam = C.camera.position, P = C.player, near2 = 5.5 * 5.5; ME.v.set(P.x, (P.y || 0) + 1.55, P.z); let i = 0;
  for (const h of ACT) { const f = h.f; i++; let v, o = OP; o.sit = o.act = o.look = o.listen = o.table = o.carry = o.lit = null;
    if (h.p) { const p = h.p, g = f.g; if (p.hidden) { g.visible = false; continue; } g.visible = true; g.position.set(p.x, (p.y || 0) + (p.up || 0) + (p.sit ? p.sitY || 0 : 0), p.z); let d = (p.h || 0) - g.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); g.rotation.y += d * Math.min(1, dt * 11); v = p.sit ? 0 : p.speed || 0; o.sit = p.sit; o.act = p.act; o.table = p.table; o.carry = p.carry; o.lit = p.lit; o.look = p.look === 'me' ? ME.v : p.look || (!p.noLook && p.near !== false && (p.x - P.x) ** 2 + (p.z - P.z) ** 2 < near2 ? ME.v : null); if (p.talk && now() < p.talk) f.talkT = p.talk; if (p.listen) o.listen = 1; if (p.em) { f.do(p.em[0], p.em[1]); p.em = null; } }
    else { const u = h.av.userData; h.av.getWorldPosition(h.wp); const s = Math.hypot(h.wp.x - h.wl.x, h.wp.z - h.wl.z) / Math.max(dt, 0.001); h.wl.copy(h.wp); v = s > 8 ? 0 : s; h.vs = (h.vs || 0) + (v - (h.vs || 0)) * Math.min(1, dt * 10); v = u.sit > 0.5 || u.pose === 'sit' ? 0 : h.vs; o.sit = u.sit > 0.5; o.look = (h.wp.x - P.x) ** 2 + (h.wp.z - P.z) ** 2 < near2 ? ME.v : null; if (u.em && u.em !== h.em) { h.em = u.em; if (EM[u.em.id]) f.do(EM[u.em.id], Math.min(4, u.em.dur || 3)); } if (!u.em) h.em = null; for (const c of h.hid) if (c.visible) c.visible = false; }
    f.g.getWorldPosition(V1); const d = V1.distanceTo(cam); f.far = d > 14; V1.sub(cam); const vis = d < 4 || V1.dot(V2) > -2, every = d > 18 ? 3 : d > 11 ? 2 : 1; f.ac = (f.ac || 0) + dt; if (f.cur && (!vis || (TF.fr + i) % every)) continue; f.step(Math.min(f.ac, 0.12), v, o); f.ac = 0;
  } TF.fr++;
}
const OP = {}; TF.fr = 0;
/* one real person of your own, not part of the crowd */
TF.make = async (model) => { const s = await source(model); loaded.add(model); return new Folk(s); };
TF.active = ACT; TF.source = source; TF.state = () => ({ on: TF.on, act: ACT.length, loaded: [...loaded], av: AV.size, crowd: LB && LB.People ? LB.People.list.length : 0 });
/* a person of the town with a name and a face: a member of the crowd until you come near */
TF.add = (o) => { const w = sexOf(o.model) === 'f'; return LB.People.add(Object.assign({ dress: false, s: isKid(o.model) ? 0.74 : 1, cols: w ? { shirt: 0xb08a90, pants: 0x3a4660 } : { shirt: 0x5a6a80, pants: 0x3a3832 } }, o)); };
TF.init = (api) => {
  C = api; THREE = api.THREE; if (/[?&]folk=0/.test(location.search)) return; LB = window.TownLife && TownLife.lib ? TownLife.lib() : null; if (!LB || !LB.People || !C.ensureGLB) return;
  PH = !!(window.TownPerf && TownPerf.mobile); LITE = !!(window.TownPerf && TownPerf.lite); V1 = new THREE.Vector3(); V2 = new THREE.Vector3(); V2b = new THREE.Vector3(); M4 = new THREE.Matrix4(); AX = new THREE.Vector3(0, 0, 1); Q = [0, 1, 2, 3].map(() => new THREE.Quaternion()); E = new THREE.Euler(); ME.v = new THREE.Vector3();
  NMAX = LITE ? 3 : PH ? 5 : 12; R1 = LITE ? 13 : PH ? 17 : 30; MODELS = LITE ? 4 : PH ? 7 : 16; (TF.early || []).forEach((a) => AV.add(a)); TF.on = true; TF.AX = AX;
  const sb = C.showTextBubble; if (sb) C.showTextBubble = function (av, t) { TF.bubble(av, t); return sb.apply(this, arguments); };
  C.frameHooks.push((dt) => { try { step(Math.min(dt, 0.1)); } catch (e) { if (!TF._e) { TF._e = 1; console.warn('[folk] frame', e); } } });
};
})();
