/* town-places.js — places to go in Metro City, for Our Little Castle.
   Metro North: the Metro Arena (matches with floodlights and a crowd), Metro General Hospital, the fire and police stations,
   Northside Park (boating pond, rowing boats, bandstand, joggers and cyclists), the Night Market, the Arena car park.
   Shops you walk into: Harbour Coffee, Chapter & Verse books, Metro Market, Trattoria Luna, The Regent cinema.
   The Metro Spire: a lobby, lifts, an office floor 100 m up with the real city outside, and the Sky Deck at 246 m.
   The Metro underground: street pavilions, a tiled station, trains through the tunnels between four stations.
   Needs town-metro.js and town-life.js. With Graphics Off nothing here is built. */
(function () {
'use strict';
const P = window.TownPlaces = {};
let C = null, THREE = null, TM = null, LB = null, K = null;
const PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.floor(Math.random() * a.length)];
let seed = 7; const R = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }, RR = (a, b) => a + R() * (b - a), RP = (a) => a[Math.floor(R() * a.length)];
const MOBILE = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || /Android|iPhone|iPad/i.test(navigator.userAgent);
P.active = () => !!(window.TownLife && TownLife.active && TownLife.active() && window.TownMetro && TownMetro.MAP);

/* ── building blocks ── */
class Parts {
  constructor() { this.p = []; }
  box(x, y, z, w, h, d, col, ry, rx) { this.p.push([new THREE.BoxGeometry(w, h, d), col, x, y + h / 2, z, rx || 0, ry || 0, 0]); return this; }
  cyl(x, y, z, r1, r2, h, col, seg) { this.p.push([new THREE.CylinderGeometry(r1, r2, h, seg || 12), col, x, y + h / 2, z]); return this; }
  add(geo, col, x, y, z, rx, ry, rz, sx, sy, sz) { this.p.push([geo, col, x, y, z, rx, ry, rz, sx, sy, sz]); return this; }
  mesh(mat, parent) { if (this.t) { TownLook.F.plant(this.t, parent || C.scene); this.t = null; } if (!this.p.length) return null; const m = new THREE.Mesh(LB.merge(this.p), mat); m.castShadow = true; m.receiveShadow = true; (parent || C.scene).add(m); return m; }
}
const cols = [];
// a tree with a lumpy, many-lobed canopy (smooth shaded) rather than a ball on a stick
function blob(r, sd) { const g = new THREE.SphereGeometry(r, 11, 8), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.16 * Math.sin(x * 4.1 + sd) * Math.cos(z * 3.7 - sd) + 0.1 * Math.sin(y * 5.3 + sd * 2); p.setXYZ(i, x * k, y * k * 0.86, z * k); } g.computeVertexNormals(); return g; }
function treeParts(pt, x, z, h) {
  if (window.TownLook && TownLook.on) { R(); R(); R(); R(); const n = 4 + Math.floor(R() * 3); for (let i = 0; i < n * 6; i++) R(); (pt.t = pt.t || []).push({ k: TownLook.BROAD[Math.abs(Math.round(x * 3 + z * 5)) % 5], x, z, h: h * 1.05 }); return; }
  const lean = RR(-0.06, 0.06), tc = RP([0x4a3828, 0x5a4434, 0x3e3024]); pt.add(new THREE.CylinderGeometry(0.11 * h / 6, 0.2 * h / 6, h * 0.55, 7), tc, x, h * 0.275, z, lean, 0, lean);
  const greens = [0x3d6a2e, 0x46753a, 0x355f2a, 0x507f3c, 0x2f5626], base = RP(greens), n = 4 + Math.floor(R() * 3);
  for (let i = 0; i < n; i++) { const a = R() * PI * 2, d = RR(0.2, 0.55) * h * 0.22, r = RR(0.55, 0.8) * h * 0.24, c = new THREE.Color(base).offsetHSL(RR(-0.02, 0.02), 0, RR(-0.05, 0.05)).getHex(); pt.add(blob(r, R() * 9), c, x + Math.cos(a) * d, h * RR(0.62, 0.82), z + Math.sin(a) * d); }
}
const col = (x1, z1, x2, z2, o) => { const r = Object.assign({ x1: Math.min(x1, x2), x2: Math.max(x1, x2), z1: Math.min(z1, z2), z2: Math.max(z1, z2), on: true, fl: -1 }, o || {}); C.colliders.push(r); cols.push(r); return r; };
function cvTex(w, h, draw, rep) { const [cv, g] = C.mkCanvas(w, h); draw(g, w, h); const t = C.canvasTex(cv); t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; }
// fine speckle on a flat colour: one sheet of specks is made for each density and laid down at a random spot
const SPECK = {};
function speck(d) {
  const key = Math.max(1, Math.round(d * 50)); if (SPECK[key]) return SPECK[key]; const S = 256, [cv, g] = C.mkCanvas(S, S), im = g.createImageData(S, S), D = im.data, n = Math.round(S * S * key / 50);
  for (let i = 0; i < n; i++) { const x = Math.random() * S | 0, y = Math.random() * S | 0, k = Math.random() - 0.5, c = k > 0 ? 255 : 0, a = Math.abs(k) * 510; for (let q = 0; q < 4; q++) { const o = (((y + (q >> 1)) % S) * S + (x + (q & 1)) % S) * 4; D[o] = D[o + 1] = D[o + 2] = c; D[o + 3] = a; } }
  g.putImageData(im, 0, 0); return (SPECK[key] = cv);
}
const noiseFill = (g, w, h, base, v, n) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h); const d = (n || w * h / 10) / (w * h), s = speck(Math.min(0.5, d)), x0 = -(Math.random() * 256 | 0), y0 = -(Math.random() * 256 | 0), a = g.globalAlpha;
  g.globalAlpha = Math.min(1, a * v / 2); for (let y = y0; y < h; y += 256) for (let x = x0; x < w; x += 256) g.drawImage(s, x, y); g.globalAlpha = a;
};
// rooms far away are lit by their own lights: the colour is added back as a soft self-light so they never go black at night
const SELF = { value: 0.3 };
function selfLit(m, u) { u = u || SELF; const prev = m.onBeforeCompile; m.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); sh.uniforms.uSelf = u; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSelf;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uSelf;'); }; m.customProgramCacheKey = () => 'selfLit'; return m; }
const imat = (o) => selfLit(LB.std(o));
const tmat = (map, o) => selfLit(new THREE.MeshStandardMaterial(Object.assign({ map, roughness: 0.7 }, o || {})));
const sign = (lines, o, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: LB.textTex(lines, o), roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0, emissiveMap: null })); m.material.emissiveMap = m.material.map; P.signs.push(m.material); return m; };
P.signs = [];
const glow = (color, size, op) => { const s = LB.glowSprite(color, size, op); return s; };
const ground = (x, z) => (TM.deckY ? TM.deckY(x, z) : 0);
const hour = () => LB.hour(), dark = () => LB.dark() * (window.TOWN_GRID == null ? 1 : window.TOWN_GRID);   /* TOWN_GRID: the power station's main breaker */

/* ── a quick fade between places (lifts, stairs, doors) ── */
let FADE = null;
function fadeGo(text, f) {
  if (!FADE) { FADE = document.createElement('div'); FADE.className = 'tp-fade'; document.body.append(FADE); }
  FADE.textContent = text || ''; FADE.classList.add('on'); setTimeout(() => { try { f(); } catch (e) { console.warn('[places]', e); } setTimeout(() => FADE.classList.remove('on'), 120); }, 380);
}

/* ════════════════════ being inside somewhere ════════════════════ */
// a room counts as a shop for the castle (so rain, lamps, the map and the music all know you are indoors);
// the castle then offers "Sit down" at every seat in it.
let KEEPER = null;
function ensureKeeper() { if (!KEEPER) { KEEPER = C.makeCitizen({ skin: 0xe0b090, shirt: 0x333333, pants: 0x222222, hair: 0x222222 }); KEEPER.visible = false; KEEPER.position.set(0, -50, 0); C.scene.add(KEEPER); } return KEEPER; }
const Inside = {
  cur: null,
  shop(room) {
    ensureKeeper();
    return { id: 'tp_' + room.id, name: room.name, emoji: room.emoji, keeper: '', doorX: room.out ? room.out[0] : 0, int: { g: room.g, IX: room.IX, IZ: 1e9, talkX: 1e9, talkZ: 1e9, seats: room.seats || [], keeper: KEEPER } };
  },
  enter(room, at) {
    if (C.ride) C.endRide(); if (!room.g) room.build(); room.g.visible = true; (room.staff || []).forEach((p) => { p.hidden = false; });
    room.shopObj = room.shopObj || this.shop(room); room.shopObj.int.g = room.g; room.shopObj.int.seats = room.seats || []; K.inShop = room.shopObj; K.cool = performance.now() + 1500;
    const e = at || room.entry; C.player.x = e[0]; C.player.z = e[1]; C.player.y = e[3] || 0; C.player.heading = e[2]; C.player.fl = 0; C.camGoal = { yaw: e[2] + PI, dist: room.camDist || 4.4, pitch: 0.22 };
    this.cur = room; if (room.onEnter) room.onEnter(); C.toast(room.emoji + '  ' + room.name + (room.hello ? ' · ' + room.hello : ''), 2800);
  },
  leave(go) {
    const r = this.cur; if (!r) return; this.cur = null; if (r.g && !r.keep) r.g.visible = false; (r.staff || []).forEach((p) => { p.hidden = true; }); if (K.inShop === r.shopObj) K.inShop = null; K.cool = performance.now() + 1500; if (r.onLeave) r.onLeave();
    if (go !== false && r.out) { const [x, z, h] = r.out; C.player.x = x; C.player.z = z; C.player.y = ground(x, z); C.player.heading = h; C.player.fl = 0; C.camGoal = { yaw: h + PI, dist: 5.6, pitch: 0.2 }; }
  },
  step() {
    const r = this.cur; if (!r) return;
    if (K.inShop !== r.shopObj) { this.cur = null; if (r.g && !r.keep) r.g.visible = false; (r.staff || []).forEach((p) => { p.hidden = true; }); if (r.onLeave) r.onLeave(); return; }   // the castle moved you (a teleport)
    const P2 = C.player; if (r.door && !C.ride && performance.now() > (K.cool || 0) && Math.abs(P2.x - r.door[0]) < r.door[2] && Math.abs(P2.z - r.door[1]) < r.door[3]) fadeGo('', () => this.leave());
  },
};
P.Inside = Inside;
P.lib = () => ({ Parts, blob, treeParts, col, cvTex, noiseFill, SELF, selfLit, imat, tmat, sign, glow, ground, hour, fadeGo, Inside, room, seatAt, staffAt, near, TX, ENTRANCES, Metro, Park, Market, Arena, PLACES });
let ROOMK = 0, SHT = null, PLT = null;
function poolTex() { return PLT || (PLT = cvTex(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 2, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(0.5, 'rgba(255,255,255,.45)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.clearRect(0, 0, 64, 64); g.fillStyle = q; g.fillRect(0, 0, 64, 64); })); }
function shadeTex() { return SHT || (SHT = cvTex(8, 64, (g, w, h) => { g.clearRect(0, 0, w, h); const q = g.createLinearGradient(0, h, 0, 0); q.addColorStop(0, 'rgba(30,20,12,1)'); q.addColorStop(0.35, 'rgba(30,20,12,.42)'); q.addColorStop(1, 'rgba(30,20,12,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); })); }
// an interior far out past the hills: floor, walls, ceiling and lights; the door is on its +z side
function room(o) {
  const k = ROOMK++, IX = 3000 + k * 70, IZ = 3000, w = o.w, d = o.d, h = o.h || 3.6;
  const r = Object.assign({ IX, IZ, seats: [], staff: [], entry: [IX, IZ + d / 2 - 1.8, PI], door: [IX, IZ + d / 2 - 0.35, 1.1, 0.5] }, o);
  r.build = () => {
    const g = new THREE.Group(); g.position.set(IX, 0, IZ); C.scene.add(g); r.g = g;
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(w, d), tmat(o.floorTex, { roughness: o.floorRough == null ? 0.5 : o.floorRough })); fl.rotation.x = -PI / 2; fl.position.y = 0.01; fl.receiveShadow = true; g.add(fl);
    if (o.floorTex.repeat) {}
    const wm = o.wallTex ? tmat(o.wallTex, { side: THREE.BackSide }) : imat({ vertexColors: false, color: o.wall || 0xe8e2d6, side: THREE.BackSide, roughness: 0.85 });
    const shell = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [wm, wm, imat({ vertexColors: false, color: o.ceil || 0xf2f0ea, side: THREE.BackSide }), wm, wm, wm]); shell.position.y = h / 2; g.add(shell);
    // skirting, the door frame and glass door, ceiling lights
    const pt = new Parts(); pt.box(0, 0, -d / 2 + 0.04, w, 0.12, 0.06, 0x3a3430).box(0, 0, d / 2 - 0.04, w, 0.12, 0.06, 0x3a3430).box(-w / 2 + 0.04, 0, 0, 0.06, 0.12, d, 0x3a3430).box(w / 2 - 0.04, 0, 0, 0.06, 0.12, d, 0x3a3430);
    pt.box(-1.15, 0, d / 2 - 0.08, 0.12, 2.5, 0.16, 0x2a2a2c).box(1.15, 0, d / 2 - 0.08, 0.12, 2.5, 0.16, 0x2a2a2c).box(0, 2.5, d / 2 - 0.08, 2.42, 0.14, 0.16, 0x2a2a2c);
    pt.mesh(imat({ roughness: 0.6 }), g);
    const dg = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.45), selfLit(new THREE.MeshStandardMaterial({ color: 0xbcd6e6, transparent: true, opacity: 0.4, roughness: 0.05, metalness: 0.3 }))); dg.position.set(0, 1.25, d / 2 - 0.1); dg.rotation.y = PI; g.add(dg);
    const lm = new THREE.MeshBasicMaterial({ color: o.lampCol || 0xfff4dc }); const lg = new THREE.InstancedMesh(new THREE.CircleGeometry(0.22, 14), lm, 64); let n = 0; const M = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(PI / 2, 0, 0)), one = new THREE.Vector3(1, 1, 1);
    for (let x = -w / 2 + 2; x <= w / 2 - 1.5; x += 3) for (let z = -d / 2 + 2; z <= d / 2 - 1.5; z += 3) if (n < 64) lg.setMatrixAt(n++, M.compose(new THREE.Vector3(x, h - 0.01, z), q, one)); lg.count = n; g.add(lg);
    // depth: a cornice, soft shade where walls meet floor and ceiling, and pools of light under the lamps
    { const cn = new Parts(), cc = o.wainscot || 0xe9e4da; if (!o.dark) { cn.box(0, h - 0.14, -d / 2 + 0.06, w, 0.14, 0.12, cc).box(0, h - 0.14, d / 2 - 0.06, w, 0.14, 0.12, cc).box(-w / 2 + 0.06, h - 0.14, 0, 0.12, 0.14, d, cc).box(w / 2 - 0.06, h - 0.14, 0, 0.12, 0.14, d, cc); cn.mesh(imat({ roughness: 0.8 }), g); }
      const A = shadeTex(), sh = [], put = (x, y, z, rx, ry, rz, sx, sy) => { const q = new THREE.PlaneGeometry(1, 1); q.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(sx, sy, 1))); sh.push(q); };
      const F1 = 1.5, W1 = 1.1, W2 = 1.0; [[0, -d / 2, 0, w], [0, d / 2, PI, w], [-w / 2, 0, PI / 2, d], [w / 2, 0, -PI / 2, d]].forEach(([x, z, ry, L]) => { const nx = Math.sin(ry), nz = Math.cos(ry); put(x + nx * F1 / 2, 0.022, z + nz * F1 / 2, -PI / 2, ry + PI, 0, L, F1); put(x + nx * 0.02, W1 / 2, z + nz * 0.02, 0, ry, 0, L, W1); put(x + nx * 0.02, h - W2 / 2, z + nz * 0.02, 0, ry, PI, L, W2); });
      let nv = 0; const pp = [], uu = [], ii = []; sh.forEach((q) => { pp.push(...q.attributes.position.array); uu.push(...q.attributes.uv.array); [0, 2, 1, 2, 3, 1].forEach((i) => ii.push(i + nv)); nv += 4; }); const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(uu, 2)); sg.setIndex(ii); const sm = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: A, transparent: true, opacity: o.dark ? 0.5 : 0.34, depthWrite: false, side: THREE.DoubleSide })); sm.renderOrder = 1; g.add(sm);
      const pl = new THREE.InstancedMesh(new THREE.CircleGeometry(1.5, 20), new THREE.MeshBasicMaterial({ map: poolTex(), color: o.lampCol || 0xffe9c4, transparent: true, opacity: o.dark ? 0.1 : 0.16, depthWrite: false, blending: THREE.AdditiveBlending }), Math.max(1, n)), fq = new THREE.Quaternion().setFromEuler(new THREE.Euler(-PI / 2, 0, 0)); let k2 = 0; for (let x = -w / 2 + 2; x <= w / 2 - 1.5; x += 3) for (let z = -d / 2 + 2; z <= d / 2 - 1.5; z += 3) if (k2 < 64) pl.setMatrixAt(k2++, M.compose(new THREE.Vector3(x, 0.03, z), fq, one)); pl.count = k2; pl.frustumCulled = false; g.add(pl); }
    // the room's own walls (and a step out past the door so you can't slip out of the world)
    [[-w / 2 - 0.5, -d / 2 - 0.5, -w / 2 + 0.15, d / 2 + 0.5], [w / 2 - 0.15, -d / 2 - 0.5, w / 2 + 0.5, d / 2 + 0.5], [-w / 2, -d / 2 - 0.5, w / 2, -d / 2 + 0.15], [-w / 2, d / 2 - 0.15, -1.1, d / 2 + 0.5], [1.1, d / 2 - 0.15, w / 2, d / 2 + 0.5], [-1.2, d / 2 + 0.2, 1.2, d / 2 + 0.8]].forEach(([a, b, c2, e]) => col(IX + a, IZ + b, IX + c2, IZ + e));
    if (o.fill) o.fill(g, r, (x1, z1, x2, z2) => col(IX + x1, IZ + z1, IX + x2, IZ + z2));
    g.visible = false;
  };
  return r;
}
const seatAt = (r, x, z, h, y) => { const s = { x: r.IX + x, z: r.IZ + z, h, y: y || 0 }; r.seats.push(s); return s; };
const staffAt = (r, x, z, h, o) => { const p = LB.People.add(Object.assign({ x: r.IX + x, z: r.IZ + z, h, hidden: true, lit: 0.45, noUmb: true }, o || {})); if (p) r.staff.push(p); return p; };
const near = (x, z, d) => Math.hypot(C.player.x - x, C.player.z - z) < d;

/* ── textures for rooms ── */
const TX = {};
function textures() {
  TX.wood = cvTex(256, 256, (g, w, h) => { for (let i = 0; i < 8; i++) { const c = 120 + Math.random() * 40; g.fillStyle = `rgb(${c},${c * 0.72},${c * 0.48})`; g.fillRect(0, i * 32, w, 32); for (let k = 0; k < 40; k++) { g.fillStyle = 'rgba(60,35,15,.12)'; g.fillRect(Math.random() * w, i * 32 + Math.random() * 32, 30 + Math.random() * 60, 1); } g.fillStyle = 'rgba(40,24,10,.5)'; g.fillRect(0, i * 32, w, 1); g.fillRect((i * 97) % w, i * 32, 1, 32); } }, [3, 3]);
  TX.marble = cvTex(256, 256, (g, w, h) => { noiseFill(g, w, h, '#e8e4dc', 0.05, 3000); g.strokeStyle = 'rgba(140,130,120,.25)'; for (let i = 0; i < 9; i++) { g.beginPath(); let x = Math.random() * w, y = 0; g.moveTo(x, y); while (y < h) { x += (Math.random() - 0.5) * 30; y += 12; g.lineTo(x, y); } g.stroke(); } g.strokeStyle = 'rgba(90,80,70,.3)'; g.strokeRect(0, 0, w, h); }, [4, 4]);
  TX.carpet = cvTex(128, 128, (g, w, h) => { noiseFill(g, w, h, '#4c535e', 0.045, 3000); }, [6, 6]);
  TX.tile = cvTex(256, 256, (g, w, h) => { g.fillStyle = '#d8d4cc'; g.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const c = 225 + Math.random() * 12; g.fillStyle = `rgb(${c},${c - 2},${c - 6})`; g.fillRect(x * 32 + 1, y * 32 + 1, 30, 30); } }, [6, 6]);
  TX.terr = cvTex(256, 256, (g, w, h) => { for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#2b2b2e' : '#e9e4d8'; g.fillRect(x * 32, y * 32, 32, 32); } }, [5, 5]);
  TX.brickR = cvTex(256, 256, (g, w, h) => { g.fillStyle = '#8f8a82'; g.fillRect(0, 0, w, h); for (let y = 0; y < 16; y++) for (let x = -1; x < 9; x++) { const c = 120 + Math.random() * 40; g.fillStyle = `rgb(${c + 30},${c * 0.45},${c * 0.35})`; g.fillRect(x * 32 + (y % 2) * 16 + 1, y * 16 + 1, 30, 14); } }, [1, 1]);
  TX.subway = cvTex(256, 128, (g, w, h) => { g.fillStyle = '#c9c6bd'; g.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = -1; x < 9; x++) { const c = 236 + Math.random() * 10; g.fillStyle = `rgb(${c},${c},${c - 4})`; g.fillRect(x * 32 + (y % 2) * 16 + 1, y * 16 + 1, 30, 14); } }, [12, 3]);
  TX.concrete = cvTex(256, 256, (g, w, h) => { noiseFill(g, w, h, '#8e8a82', 0.07, 5000); }, [4, 4]);
  TX.asph = cvTex(256, 256, (g, w, h) => { noiseFill(g, w, h, '#3d3f42', 0.12, 9000); }, [10, 10]);
  TX.grass = cvTex(256, 256, (g, w, h) => { g.fillStyle = '#5f8a3e'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const c = Math.random(); g.fillStyle = `rgba(${40 + c * 60},${90 + c * 70},${30 + c * 30},.5)`; g.fillRect(Math.random() * w, Math.random() * h, 1, 3); } }, [8, 8]);
  TX.pave = cvTex(256, 256, (g, w, h) => { g.fillStyle = '#9d978c'; g.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const c = 170 + Math.random() * 25; g.fillStyle = `rgb(${c},${c - 4},${c - 12})`; g.fillRect(x * 32 + 1, y * 32 + 1, 30, 30); } }, [8, 8]);
  TX.books = cvTex(512, 256, (g, w, h) => { g.fillStyle = '#4a3420'; g.fillRect(0, 0, w, h); const shelf = 64; for (let r = 0; r < 4; r++) { let x = 4; while (x < w - 6) { const bw = 6 + Math.random() * 12, bh = 40 + Math.random() * 20; g.fillStyle = `hsl(${[8, 18, 28, 36, 44, 150, 205, 215, 345][Math.floor(Math.random() * 9)] + Math.random() * 10},${14 + Math.random() * 34}%,${16 + Math.random() * 38}%)`; g.fillRect(x, r * shelf + shelf - 4 - bh, bw, bh); g.fillStyle = 'rgba(255,230,180,.35)'; g.fillRect(x + 1, r * shelf + shelf - 4 - bh + 6, bw - 2, 2); x += bw + 1; } g.fillStyle = '#6a4a2c'; g.fillRect(0, r * shelf + shelf - 4, w, 4); } });
  TX.goods = cvTex(1024, 512, (g, w, h) => {   // real-looking shelves: runs of the same packet, bottle, tin or jar, price strips, a shadow under each shelf
    g.fillStyle = '#6f7074'; g.fillRect(0, 0, w, h); const S4 = h / 4, RND = Math.random, pal = [['#b8463a', '#f0e2c8'], ['#d8a441', '#5a3216'], ['#3f6b93', '#f1f1ea'], ['#5d8a56', '#f4efda'], ['#c97f45', '#fff3dc'], ['#efe9dc', '#8a3b32'], ['#6d5077', '#efe2ee'], ['#3a3a3c', '#d9b25e'], ['#d3dbdf', '#33617f'], ['#a9b57c', '#40512c'], ['#e3c7ae', '#7a4a34']];
    for (let r = 0; r < 4; r++) {
      const y1 = (r + 1) * S4 - 16; const sh = g.createLinearGradient(0, r * S4, 0, y1); sh.addColorStop(0, '#2c2d31'); sh.addColorStop(0.45, '#5d5f64'); sh.addColorStop(1, '#85878b'); g.fillStyle = sh; g.fillRect(0, r * S4, w, S4); let x = 4;
      while (x < w - 30) {
        const kind = Math.floor(RND() * 4), [c1, c2] = pick(pal), bw = [30, 20, 25, 38][kind] + RND() * 8, bh = Math.min(S4 - 30, [84, 90, 44, 62][kind] + RND() * 10), n = 3 + Math.floor(RND() * 5);
        for (let k = 0; k < n && x + bw < w - 2; k++, x += bw + 1.5) { const y = y1 - bh; g.fillStyle = c1;
          if (kind === 1) { g.fillRect(x, y + bh * 0.3, bw, bh * 0.7); g.beginPath(); g.moveTo(x, y + bh * 0.3); g.quadraticCurveTo(x + bw * 0.35, y + bh * 0.22, x + bw * 0.35, y + 8); g.lineTo(x + bw * 0.65, y + 8); g.quadraticCurveTo(x + bw * 0.65, y + bh * 0.22, x + bw, y + bh * 0.3); g.fill(); g.fillStyle = c2; g.fillRect(x + bw * 0.3, y, bw * 0.4, 9); g.fillRect(x, y + bh * 0.48, bw, bh * 0.3); g.fillStyle = c1; g.fillRect(x + bw * 0.2, y + bh * 0.58, bw * 0.6, 4); }
          else if (kind === 2) { const two = y - bh - 1 > r * S4 + 8; for (let t = 0; t < (two ? 2 : 1); t++) { const yy = y - t * (bh + 1); g.fillStyle = c1; g.fillRect(x, yy, bw, bh); g.fillStyle = '#c6c9cc'; g.fillRect(x, yy, bw, 4); g.fillRect(x, yy + bh - 4, bw, 4); g.fillStyle = c2; g.beginPath(); g.ellipse(x + bw / 2, yy + bh / 2, bw * 0.34, bh * 0.24, 0, 0, 7); g.fill(); } }
          else { g.fillRect(x, y, bw, bh); g.fillStyle = c2; g.fillRect(x + 3, y + bh * 0.14, bw - 6, bh * 0.2); g.globalAlpha = 0.75; g.beginPath(); g.arc(x + bw / 2, y + bh * 0.62, bw * 0.28, 0, 7); g.fill(); g.globalAlpha = 1; g.fillRect(x + 4, y + bh - 8, bw - 12, 3); }
          const sg = g.createLinearGradient(x, 0, x + bw, 0); sg.addColorStop(0, 'rgba(0,0,0,.34)'); sg.addColorStop(0.3, 'rgba(255,255,255,.16)'); sg.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = sg; g.fillRect(x, kind === 2 ? y1 - bh * 2 : y, bw, y1 - (kind === 2 ? y1 - bh * 2 : y)); }
        x += 3 + RND() * 8;
      }
      g.fillStyle = '#d6d8da'; g.fillRect(0, y1, w, 16); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, y1 + 13, w, 3); for (let k = 12; k < w; k += 58 + RND() * 26) { g.fillStyle = RND() < 0.2 ? '#e9c84a' : '#fbfbf8'; g.fillRect(k, y1 + 2, 30, 10); g.fillStyle = '#333'; g.fillRect(k + 4, y1 + 5, 14, 4); }
    } }, [2.4, 1]);
  TX.windowsW = cvTex(256, 256, (g, w, h) => { g.fillStyle = '#e9e7e2'; g.fillRect(0, 0, w, h); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = '#5a7890'; g.fillRect(x * 64 + 8, y * 64 + 14, 48, 34); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(x * 64 + 8, y * 64 + 14, 48, 6); } }, [1, 1]);
}

/* ════════════════════ shops on the city streets ════════════════════ */
// find the face of the building at a street side: 'W' = the buildings west of West Street (doors face east), 'E' = east of East Street
function face(side, z) {
  const S = TM.MAP.SOLIDS.filter((b) => b.top > 6 && (side === 'W' ? b.x2 > -92 && b.x2 < -80 : b.x1 > 80 && b.x1 < 92) && b.z2 - b.z1 > 8);
  let best = null, bd = 1e9; S.forEach((b) => { const zz = clamp(z, b.z1 + 3.5, b.z2 - 3.5), d = Math.abs(zz - z); if (d < bd) { bd = d; best = [side === 'W' ? b.x2 : b.x1, zz]; } });
  return best || [side === 'W' ? -84 : 84, z];
}
function shopfront(o) {
  // o: { side, z, name, emoji, colour, awning: [c1, c2], room }
  const [fx, fz] = face(o.side, o.z), n = o.side === 'W' ? 1 : -1, ry = n > 0 ? PI / 2 : -PI / 2, g = new THREE.Group(); g.position.set(fx + n * 0.02, 0, fz); g.rotation.y = ry; C.scene.add(g);
  const pt = new Parts(); const W2 = o.w || 7;
  pt.box(0, 0, 0.05, W2 + 0.6, 0.35, 0.3, 0x2a2a2c).box(-W2 / 2 - 0.15, 0, 0.1, 0.3, 4.2, 0.3, o.frame || 0x2a2a2c).box(W2 / 2 + 0.15, 0, 0.1, 0.3, 4.2, 0.3, o.frame || 0x2a2a2c).box(0, 3.35, 0.1, W2 + 0.6, 0.9, 0.32, o.frame || 0x2a2a2c);
  pt.box(-1.3, 0.35, 0.1, 0.1, 2.6, 0.12, 0x1a1a1c).box(1.3, 0.35, 0.1, 0.1, 2.6, 0.12, 0x1a1a1c).box(0, 2.85, 0.1, 2.7, 0.12, 0.12, 0x1a1a1c);
  pt.mesh(LB.envMat(LB.std({ metalness: 0.5, roughness: 0.35 })), g);
  // windows: warm interiors seen through glass
  const win = new THREE.MeshBasicMaterial({ map: cvTex(256, 128, (gg, w, h) => { const gr = gg.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f6e2b8'); gr.addColorStop(1, '#8a6a48'); gg.fillStyle = gr; gg.fillRect(0, 0, w, h); for (let i = 0; i < 14; i++) { gg.fillStyle = `rgba(${60 + Math.random() * 80},${40 + Math.random() * 50},${30 + Math.random() * 40},.6)`; gg.fillRect(Math.random() * w, h * 0.45 + Math.random() * h * 0.5, 10 + Math.random() * 30, 10 + Math.random() * 30); } }) });
  [-1, 1].forEach((s) => { const wq = new THREE.Mesh(new THREE.PlaneGeometry((W2 - 2.8) / 2, 2.5), win); wq.position.set(s * (1.4 + (W2 - 2.8) / 4), 1.6, 0.06); g.add(wq); });
  const door = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5), new THREE.MeshStandardMaterial({ color: 0x9ec0d0, transparent: true, opacity: 0.55, roughness: 0.05, metalness: 0.4 })); door.position.set(0, 1.6, 0.07); g.add(door);
  const sg = sign([o.emoji + '  ' + o.name], { w: 1024, h: 160, bg: o.colour || '#1e2a24', size: 84, font: 'Georgia, serif' }, W2 + 0.4, 0.78); sg.position.set(0, 3.36, 0.27); g.add(sg);
  if (o.awning) { const aw = new THREE.Mesh(new THREE.PlaneGeometry(W2 + 0.4, 1.5), LB.std({ vertexColors: false, side: THREE.DoubleSide, map: cvTex(256, 64, (gg, w, h) => { for (let i = 0; i < 16; i++) { gg.fillStyle = i % 2 ? o.awning[0] : o.awning[1]; gg.fillRect(i * 16, 0, 16, h); } gg.fillStyle = 'rgba(0,0,0,.18)'; gg.fillRect(0, h - 10, w, 10); }), roughness: 0.8 })); aw.position.set(0, 2.85, 0.75); aw.rotation.x = -1.05; g.add(aw); }
  const stand = [fx + n * 1.6, fz]; o.room.out = [fx + n * 1.9, fz, n > 0 ? PI / 2 : -PI / 2];
  ENTRANCES.push({ x: stand[0], z: stand[1], r: 2.3, label: o.emoji + '  Go into ' + o.name, run: () => fadeGo('', () => Inside.enter(o.room)) });
  (window.TownMap && (TownMap.extraPlaces = TownMap.extraPlaces || [])).push({ name: o.emoji + ' ' + o.name, x: stand[0], z: stand[1], small: true });
  return g;
}
const ENTRANCES = [];

/* ── Harbour Coffee ── */
function cafe() {
  return room({ id: 'cafe', name: 'Harbour Coffee', emoji: '☕', hello: 'Mia is at the machine', w: 11, d: 13, h: 3.5, floorTex: TX.wood, wall: 0xd9cbb4, lampCol: 0xffe6b8,
    fill(g, r, cl) {
      const pt = new Parts(), w = 11, d = 13;
      // the counter with the espresso machine, grinder, cake case and a menu board above
      pt.box(-1.5, 0, -4.6, 6.5, 1.05, 0.8, 0x5a3a24).box(-1.5, 1.05, -4.6, 6.7, 0.06, 0.9, 0x2a2420).box(-3.2, 1.11, -4.75, 1.3, 0.55, 0.55, 0xc8ccd0).box(-3.2, 1.66, -4.75, 1.2, 0.08, 0.5, 0x2a2a2c).cyl(-2.3, 1.11, -4.8, 0.12, 0.16, 0.5, 0x2a2a2c).box(0.8, 1.11, -4.6, 1.8, 0.6, 0.7, 0xf2efe8);
      pt.box(-1.5, 0, -5.9, 7.5, 0.9, 0.6, 0x4a3020).box(-1.5, 0.9, -6.1, 7.5, 1.6, 0.2, 0x6a4a30);
      for (let i = 0; i < 8; i++) pt.cyl(-4.6 + i * 0.6, 1.3, -6.0, 0.07, 0.06, 0.14, 0xf2f0ea, 8);
      // tables and chairs, a window bar with stools, plants
      [[-3, 0.5], [0.4, 0.5], [3.6, 0.5], [-3, 3.4], [0.4, 3.4], [3.6, 3.4]].forEach(([x, z]) => { pt.cyl(x, 0, z, 0.05, 0.05, 0.72, 0x2a2a2c, 8).cyl(x, 0.72, z, 0.42, 0.42, 0.04, 0xe8e2d8, 16).cyl(x, 0, z, 0.25, 0.25, 0.03, 0x2a2a2c, 12); [[0, -0.7, 0], [0, 0.7, PI]].forEach(([ox, oz, h]) => { pt.box(x + ox, 0.44, z + oz, 0.42, 0.05, 0.42, 0x6a4a30).box(x + ox, 0.44, z + oz + (oz > 0 ? 0.2 : -0.2), 0.42, 0.45, 0.05, 0x6a4a30); [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]].forEach(([a, b]) => pt.box(x + ox + a, 0, z + oz + b, 0.03, 0.44, 0.03, 0x2a2a2c)); seatAt(r, x + ox, z + oz, h); }); cl(x - 0.45, z - 0.45, x + 0.45, z + 0.45); });
      [[-w / 2 + 0.5, -2], [w / 2 - 0.5, -2.5], [w / 2 - 0.5, d / 2 - 1.4]].forEach(([x, z]) => { void 0; cl(x - 0.3, z - 0.3, x + 0.3, z + 0.3); });
      pt.mesh(imat({ roughness: 0.55 }), g); cl(-4.9, -5.1, 1.9, -4.15); cl(-5.4, -6.3, 2.4, -5.5);
      const menu = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.3), tmat(LB.textTex(['Flat white 3.2  ·  Latte 3.4  ·  Cappuccino 3.3', 'Espresso 2.4  ·  Mocha 3.8  ·  Chai 3.5', 'Croissant 2.6  ·  Cinnamon bun 3.0'], { w: 1024, h: 300, bg: '#1d1d1b', fg: '#f2ead8', size: 46, small: 1, font: 'Georgia, serif' }))); menu.position.set(-1.5, 2.6, -6.38); g.add(menu);
      const pend = new Parts(); [-3, 0.4, 3.6].forEach((x) => [0.5, 3.4].forEach((z) => pend.cyl(x, 2.6, z, 0.02, 0.02, 0.9, 0x1a1a1a, 4).add(new THREE.ConeGeometry(0.25, 0.3, 12, 1, true), 0x1d1d1b, x, 2.5, z))); pend.mesh(imat({ side: THREE.DoubleSide }), g);
      [-3, 0.4, 3.6].forEach((x) => [0.5, 3.4].forEach((z) => { const s = glow(0xffd9a0, 0.9, 0.9); s.material.userData.noFade = true; s.position.set(x, 2.32, z); g.add(s); }));
      staffAt(r, -1.5, -5.2, 0, { cols: { shirt: 0x2a2a2c, pants: 0x1e1e22 }, dress: true }); staffAt(r, 0.4, 1.2, PI, { sit: true, sitY: 0.05 }); staffAt(r, 3.6, 2.7, 0, { sit: true, sitY: 0.05, dress: true });
    },
    talk: { x: 0, z: -3.6, label: '☕  Order a coffee', run: () => coffee() },
  });
}
const DRINKS = ['flat white', 'oat latte', 'cappuccino', 'mocha', 'chai latte', 'hot chocolate', 'iced americano'];
function coffee() { const d = pick(DRINKS); LB.Snd.hiss(1.2, 0.03); setTimeout(() => { C.toast('☕  Here’s your ' + d + '. Find a seat and enjoy it', 3200); try { C.floatHearts(new THREE.Vector3(C.player.x, (C.player.y || 0) + 2, C.player.z), 3, 0.5); } catch (e) {} }, 1300); C.toast('☕  One ' + d + ' coming up…', 1300); }

/* ── Chapter & Verse ── */
const BOOKS = [['The Lighthouse Keeper’s Daughter', 'a quiet novel about a long winter by the sea'], ['Maps of Small Places', 'essays on streets, parks and corner shops'], ['Two Tickets to Lisbon', 'a funny, warm romance on the night train'], ['The Clockmaker’s Garden', 'a mystery that unfolds one hour at a time'], ['Salt & Honey', 'recipes from a harbour kitchen'], ['Under the Same Stars', 'poems for people far apart'], ['A Field Guide to Clouds', 'everything up there, explained beautifully']];
function books() {
  return room({ id: 'books', name: 'Chapter & Verse', emoji: '📚', hello: 'browse as long as you like', w: 12, d: 15, h: 3.8, floorTex: TX.wood, wall: 0x3e4a3a, lampCol: 0xffe2b0,
    fill(g, r, cl) {
      const w = 12, d = 15, bm = tmat(TX.books, { roughness: 0.8 }), pt = new Parts();
      const shelf = (x, z, len, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 2.9), bm); m.position.set(x, 1.5, z); m.rotation.y = ry; g.add(m); };
      shelf(0, -d / 2 + 0.36, w - 1, 0); shelf(-w / 2 + 0.36, -1, d - 5, PI / 2); shelf(w / 2 - 0.36, -1, d - 5, -PI / 2);
      pt.box(0, 0, -d / 2 + 0.2, w - 0.6, 3.1, 0.3, 0x5a3e24).box(-w / 2 + 0.2, 0, -1, 0.3, 3.1, d - 4.6, 0x5a3e24).box(w / 2 - 0.2, 0, -1, 0.3, 3.1, d - 4.6, 0x5a3e24);
      // freestanding double-sided cases, tables of new books, two armchairs and a reading lamp
      [-2.5, 2.5].forEach((x) => { pt.box(x, 0, -2.2, 0.6, 1.9, 4, 0x5a3e24); [-1, 1].forEach((s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.8), bm); m.position.set(x + s * 0.31, 0.98, -2.2); m.rotation.y = s * PI / 2; g.add(m); }); cl(x - 0.35, -4.25, x + 0.35, -0.15); });
      [[0, 1.6], [0, -2.2]].forEach(([x, z]) => { pt.box(x, 0, z, 1.6, 0.8, 1.0, 0x6a4a30); for (let i = 0; i < 10; i++) pt.box(x - 0.6 + (i % 5) * 0.3, 0.8, z - 0.25 + Math.floor(i / 5) * 0.5, 0.22, 0.04 + Math.random() * 0.12, 0.3, pick([0x8a2b2b, 0x2b3a55, 0xe8e4da, 0x3f6f4f, 0xc8a060])); cl(x - 0.85, z - 0.55, x + 0.85, z + 0.55); });
      [[-4.2, 4.2, PI * 0.75], [4.2, 4.2, -PI * 0.75]].forEach(([x, z, h]) => { const ch = new Parts(); ch.box(0, 0.2, 0, 0.9, 0.28, 0.85, 0x7a2a22).box(0, 0.48, -0.38, 0.9, 0.7, 0.18, 0x7a2a22).box(-0.42, 0.48, 0, 0.14, 0.35, 0.85, 0x7a2a22).box(0.42, 0.48, 0, 0.14, 0.35, 0.85, 0x7a2a22); [[-0.38, -0.36], [0.38, -0.36], [-0.38, 0.36], [0.38, 0.36]].forEach(([a, b]) => ch.box(a, 0, b, 0.06, 0.2, 0.06, 0x2a1a10)); const m = ch.mesh(imat({ roughness: 0.85 }), g); m.position.set(x, 0, z); m.rotation.y = h; seatAt(r, x, z, h); });
      pt.cyl(0, 0, 4.6, 0.12, 0.18, 0.05, 0x2a2a2c).cyl(0, 0, 4.6, 0.02, 0.02, 1.5, 0x2a2a2c).add(new THREE.ConeGeometry(0.3, 0.35, 14, 1, true), 0x2f4a32, 0, 1.55, 4.6);
      pt.mesh(imat({ roughness: 0.7, side: THREE.DoubleSide }), g); const lmp = glow(0xffd9a0, 1.2, 0.9); lmp.material.userData.noFade = true; lmp.position.set(0, 1.4, 4.6); g.add(lmp);
      staffAt(r, 4.4, -5.6, -PI / 4, { cols: { shirt: 0x3f6f4f } }); staffAt(r, -2.0, -0.6, PI / 2, { dress: true }); cl(-w / 2, -d / 2, w / 2, -d / 2 + 0.55); cl(-w / 2, -d / 2, -w / 2 + 0.55, 1.4); cl(w / 2 - 0.55, -d / 2, w / 2, 1.4);
    },
    talk: { x: 0, z: -3.4, label: '📖  Browse the shelves', run: () => { const b = pick(BOOKS); C.toast('📖  “' + b[0] + '”: ' + b[1], 4600); } },
  });
}

/* ── Metro Market ── */
const BASKET = ['strawberries', 'fresh bread', 'oat milk', 'pasta', 'tomatoes', 'dark chocolate', 'flowers', 'cheese', 'lemons', 'coffee beans', 'ice cream'];
function market() {
  return room({ id: 'shop', name: 'Metro Market', emoji: '🛒', hello: 'open late, every day', w: 18, d: 22, h: 4.2, floorTex: TX.tile, floorRough: 0.25, wall: 0xf2f0ea, lampCol: 0xffffff,
    fill(g, r, cl) {
      const w = 18, d = 22, gm = tmat(TX.goods, { roughness: 0.6 }), pt = new Parts();
      // aisles of shelving, both faces stocked
      [-5.6, -1.9, 1.9, 5.6].forEach((x) => { pt.box(x, 0, -3, 1.1, 2.0, 10, 0xd6d8da).box(x, 2.0, -3, 1.2, 0.06, 10.1, 0x9aa0a6); [-1, 1].forEach((s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.9), gm); m.position.set(x + s * 0.56, 1.0, -3); m.rotation.y = s * PI / 2; g.add(m); }); cl(x - 0.6, -8.1, x + 0.6, 2.1); });
      // fridges along the back with lit glass doors, fruit and veg crates, two checkouts
      pt.box(0, 0, -d / 2 + 0.6, w - 1, 2.2, 1.0, 0xe8eaec); for (let i = 0; i < 12; i++) { const x = -w / 2 + 1.4 + i * 1.3; const fm = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.8), new THREE.MeshBasicMaterial({ map: TX.goods, color: 0xdff2ff })); { const u = fm.geometry.attributes.uv; for (let q = 0; q < u.count; q++) u.setX(q, u.getX(q) * 0.13 + i * 0.083); } fm.position.set(x, 1.15, -d / 2 + 1.11); g.add(fm); }
      cl(-w / 2, -d / 2, w / 2, -d / 2 + 1.2);
      [-6, -3, 0, 3, 6].forEach((x, i) => { pt.box(x, 0, 4.4, 2.2, 0.75, 1.1, 0x8a6a4a); for (let k = 0; k < 18; k++) pt.add(new THREE.SphereGeometry(0.09, 8, 6), [0xd23a2a, 0xf2b81a, 0x3aa04a, 0xf27a1a, 0x8a2ad2][i], x - 0.9 + (k % 6) * 0.36, 0.84, 4.05 + Math.floor(k / 6) * 0.33); cl(x - 1.15, 3.8, x + 1.15, 5.0); });
      [-4, 2].forEach((x) => { pt.box(x, 0, 7.6, 3.2, 0.9, 0.9, 0x2a2d31).box(x - 0.6, 0.9, 7.6, 1.8, 0.04, 0.6, 0x111111).box(x + 1.2, 0.9, 7.45, 0.35, 0.35, 0.3, 0x3a3d42); cl(x - 1.65, 7.1, x + 1.65, 8.1); });
      for (let i = 0; i < 4; i++) { pt.box(6.8 + (i % 2) * 0.3, 0.15, 8.6 + i * 0.25, 0.6, 0.5, 0.9, 0xb8bcc0); }
      pt.mesh(imat({ roughness: 0.5, metalness: 0.2 }), g);
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(6, 0.9), tmat(LB.textTex(['🍓 Fresh today · 🥖 Bakery · 🧀 Deli'], { w: 1024, h: 150, bg: '#c8302a', size: 64 }))); banner.position.set(0, 3.5, -d / 2 + 0.05); g.add(banner);
      staffAt(r, -4, 8.3, PI, { cols: { shirt: 0xc8302a } }); staffAt(r, 2, 8.3, PI, { cols: { shirt: 0xc8302a }, dress: true });
      for (let i = 0; i < 5; i++) { const sx = RP([-3.75, 0, 3.75]), p = staffAt(r, sx, RR(-7, 1), 0, { dress: R() < 0.5, lit: 0.45 }); if (p) { p.base = p.z; p.k = R() * 6; p.update = (dt) => { p.k += dt * 0.25; p.z = p.base + Math.sin(p.k) * 3; p.h = Math.cos(p.k) > 0 ? PI : 0; p.speed = Math.abs(Math.cos(p.k)) * 0.75; }; } }
    },
    talk: { x: 0, z: 6.6, label: '🛒  Pick up some groceries', run: () => { const items = [pick(BASKET), pick(BASKET), pick(BASKET)].filter((v, i, a) => a.indexOf(v) === i); C.toast('🛒  In the basket: ' + items.join(', ') + '. Pay at the till on your way out', 4000); } },
  });
}

/* ── Trattoria Luna ── */
const DISHES = ['🍝 Spaghetti alle vongole', '🍕 Margherita, wood-fired', '🍝 Truffle tagliatelle', '🥗 Burrata with tomatoes', '🍮 Tiramisu', '🍷 Two glasses of Chianti'];
function bistro() {
  const r = room({ id: 'bistro', name: 'Trattoria Luna', emoji: '🍝', hello: 'table for two?', w: 13, d: 15, h: 3.6, floorTex: TX.terr, floorRough: 0.35, wallTex: TX.brickR, lampCol: 0xffd9a8,
    fill(g, r, cl) {
      const pt = new Parts(), w = 13, d = 15;
      pt.box(0, 0, -d / 2 + 1, 6, 1.1, 1.2, 0x5a3a24).box(0, 1.1, -d / 2 + 1, 6.2, 0.06, 1.3, 0x2a2420).box(-4.6, 0, -d / 2 + 1.3, 2.4, 2.4, 2.0, 0x9a6a4a).box(-4.6, 0.6, -d / 2 + 2.31, 1.0, 0.8, 0.02, 0x1a0a04);
      for (let i = 0; i < 4; i++) for (let k = 0; k < 6; k++) pt.cyl(1.6 + k * 0.25, 1.4 + i * 0.32, -d / 2 + 0.4, 0.04, 0.04, 0.28, [0x3a1a1a, 0x1a3a1a, 0x2a2a1a][(i + k) % 3], 8);
      pt.box(2.2, 1.3, -d / 2 + 0.35, 1.8, 0.04, 0.3, 0x5a3a24).box(2.2, 1.62, -d / 2 + 0.35, 1.8, 0.04, 0.3, 0x5a3a24).box(2.2, 1.94, -d / 2 + 0.35, 1.8, 0.04, 0.3, 0x5a3a24).box(2.2, 2.26, -d / 2 + 0.35, 1.8, 0.04, 0.3, 0x5a3a24);
      r.tables = [];
      [[-3.4, -1.5], [0, -1.5], [3.4, -1.5], [-3.4, 2.0], [0, 2.0], [3.4, 2.0], [-3.4, 5.0], [3.4, 5.0]].forEach(([x, z]) => {
        pt.box(x, 0, z, 0.06, 0.74, 0.06, 0x2a2a2c).box(x, 0.74, z, 1.0, 0.04, 1.0, 0xf6f2ea).box(x, 0.48, z, 1.04, 0.3, 1.04, 0xf6f2ea).cyl(x, 0.78, z, 0.035, 0.035, 0.12, 0xf2ead8, 8);
        const c = glow(0xffc070, 0.35, 0.95); c.material.userData.noFade = true; c.position.set(x, 0.95, z); g.add(c); r.tables.push([x, z, c]);
        [[0, -0.85, 0], [0, 0.85, PI]].forEach(([ox, oz, h]) => { pt.box(x + ox, 0.45, z + oz, 0.44, 0.06, 0.44, 0x3a2418).box(x + ox, 0.45, z + oz + (oz > 0 ? 0.21 : -0.21), 0.44, 0.55, 0.05, 0x3a2418); [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].forEach(([a, b]) => pt.box(x + ox + a, 0, z + oz + b, 0.035, 0.45, 0.035, 0x2a1a10)); const s = seatAt(r, x + ox, z + oz, h); s.table = [x, z]; });
        cl(x - 0.52, z - 0.52, x + 0.52, z + 0.52);
      });
      pt.mesh(imat({ roughness: 0.7 }), g); cl(-3.1, -d / 2, 3.1, -d / 2 + 1.7); cl(-5.9, -d / 2, -3.3, -d / 2 + 2.4);
      // the food you ordered appears on your table
      r.plate = new THREE.Group(); const pl = new Parts(); pl.cyl(0, 0, 0, 0.16, 0.13, 0.03, 0xf8f8f4, 18).add(new THREE.SphereGeometry(0.11, 10, 6, 0, PI * 2, 0, PI / 2), 0xe8b860, 0, 0.03, 0, 0, 0, 0, 1, 0.45, 1).cyl(0.26, 0, 0.05, 0.035, 0.03, 0.2, 0x7a1020, 8); const pm = pl.mesh(imat({ roughness: 0.5 }), r.plate); r.plate.visible = false; g.add(r.plate);
      staffAt(r, 0, -d / 2 + 2, 0, { cols: { shirt: 0xf2f0ea, pants: 0x1a1a1c } }); r.waiter = staffAt(r, 5, 4, -PI / 2, { cols: { shirt: 0x1a1a1c, pants: 0x1a1a1c } });
      staffAt(r, 3.4, -2.35, 0, { sit: true, sitY: 0.05, dress: true }); staffAt(r, 3.4, -0.65, PI, { sit: true, sitY: 0.05 }); staffAt(r, -3.4, 5.85, PI, { sit: true, sitY: 0.05 });
    },
  });
  r.onEnter = () => { r.served = 0; };
  r.tick = (dt) => {   // sit down and the waiter brings you something
    if (!r.g || !C.ride || !C.ride.sitting) { if (r.plate) r.plate.visible = false; r.wait = 0; return; }
    const s = r.seats.find((q) => Math.hypot(q.x - C.player.x, q.z - C.player.z) < 0.4); if (!s || !s.table) return;
    r.wait = (r.wait || 0) + dt; const w = r.waiter; if (w) { const tx = r.IX + s.table[0] + 0.9, tz = r.IZ + s.table[1]; if (r.wait < 6) { const dx = tx - w.x, dz = tz - w.z, dd = Math.hypot(dx, dz); if (dd > 0.2) { w.x += dx / dd * Math.min(dd, dt * 1.1); w.z += dz / dd * Math.min(dd, dt * 1.1); w.h = Math.atan2(dx, dz); w.speed = 1.1; } else { w.speed = 0; w.h = -PI / 2; } } else { w.speed = 0; } }
    if (r.wait > 6 && !r.plate.visible) { r.plate.visible = true; const dx = s.x - (r.IX + s.table[0]), dz = s.z - (r.IZ + s.table[1]); r.plate.position.set(s.table[0] + dx * 0.25, 0.77, s.table[1] + dz * 0.25); C.toast(pick(DISHES) + ' · buon appetito!', 3600); }
  };
  return r;
}

/* ── The Regent cinema ── */
function cinema() {
  const r = room({ id: 'regent', name: 'The Regent', emoji: '🎬', hello: 'the film is about to start', w: 16, d: 20, h: 7.5, floorTex: TX.carpet, floorRough: 0.95, wall: 0x3a1a20, ceil: 0x1a1014, lampCol: 0xffc890, camDist: 3.6,
    fill(g, r, cl) {
      const pt = new Parts(), w = 16, d = 20;
      // stepped rows rising toward the back (the door end), red velvet seats
      r.rows = []; for (let i = 0; i < 7; i++) { const z = -3 + i * 1.6, y = i * 0.36; r.rows.push([z - 0.8, z + 0.8, y]); pt.box(0, 0, z, w - 3.4, y, 1.6, 0x2a1418); for (let k = -5; k <= 5; k++) { if (k === 0) continue; const x = k * 1.15 + (k > 0 ? -0.4 : 0.4); pt.box(x, y + 0.35, z, 0.75, 0.12, 0.6, 0x9a1a24).box(x, y + 0.35, z + 0.3, 0.75, 0.75, 0.12, 0x9a1a24).box(x - 0.4, y, z, 0.06, 0.65, 0.6, 0x1a0a0e); seatAt(r, x, z - 0.05, PI, y); } }
      pt.box(0, 0, -d / 2 + 0.4, w - 1, 1.0, 0.8, 0x1a0a0e);
      [-1, 1].forEach((s) => { for (let i = 0; i < 4; i++) pt.box(s * (w / 2 - 0.15), 1.5, -6 + i * 4, 0.2, 4.5, 0.2, 0xb8924a); });
      pt.mesh(imat({ roughness: 0.9 }), g);
      // the screen, framed by curtains, showing a short film
      const [cv, x] = C.mkCanvas(512, 256); r.film = { cv, x, tex: C.canvasTex(cv), t: 0 };
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(12, 6), new THREE.MeshBasicMaterial({ map: r.film.tex })); scr.position.set(0, 3.9, -d / 2 + 0.12); g.add(scr);
      [-1, 1].forEach((s) => { const cu = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 7), imat({ vertexColors: false, color: 0x7a1018, roughness: 0.9, side: THREE.DoubleSide })); cu.position.set(s * 6.9, 3.6, -d / 2 + 0.2); g.add(cu); });
      const sconce = (x, z) => { const s = glow(0xffb870, 1.1, 0.8); s.material.userData.noFade = true; s.position.set(x, 3.2, z); g.add(s); r.sconces = (r.sconces || []).concat([s]); };
      [-1, 1].forEach((s) => [-6, -2, 2, 6].forEach((z) => sconce(s * (w / 2 - 0.3), z)));
    },
  });
  r.entry = [r.IX + 6.4, r.IZ + 8.2, PI]; r.door = [r.IX, r.IZ + 10 - 0.35, 1.1, 0.5];
  r.ground = (x, z) => { if (!r.rows) return null; const lx = x - r.IX, lz = z - r.IZ; if (Math.abs(lx) > 6.3) return null; for (const [z0, z1, y] of r.rows) if (lz >= z0 && lz < z1) return y; return null; };
  r.tick = (dt) => { if (!r.film) return; filmFrame(r.film, dt); const dim = C.ride && C.ride.sitting ? 1 : 0; r.dim = lerp(r.dim || 0, dim, Math.min(1, dt * 1.5)); SELF.value = lerp(0.3, 0.1, r.dim); (r.sconces || []).forEach((s) => { s.material.opacity = 0.8 - 0.6 * r.dim; }); };
  r.onLeave = () => { SELF.value = 0.3; };
  return r;
}
// a short film, drawn live: dusk over the harbour, a little boat, the lighthouse, two people on the pier, the title, the credits
function filmFrame(f, dt) {
  f.t += dt; f.acc = (f.acc || 0) + dt; if (f.acc < 1 / 20) return; f.acc = 0; const t = f.t % 70, g = f.x, W = 512, H = 256;
  const k = clamp(t / 60, 0, 1), sky = g.createLinearGradient(0, 0, 0, H * 0.62); sky.addColorStop(0, `hsl(${lerp(215, 255, k)},45%,${lerp(46, 14, k)}%)`); sky.addColorStop(1, `hsl(${lerp(28, 330, k)},70%,${lerp(66, 30, k)}%)`); g.fillStyle = sky; g.fillRect(0, 0, W, H);
  const sunY = lerp(70, 190, k); g.fillStyle = 'rgba(255,214,150,.95)'; g.beginPath(); g.arc(360, sunY, 22, 0, 7); g.fill();
  for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${k * 0.8 * ((i * 37) % 10) / 10})`; g.fillRect((i * 97) % W, (i * 53) % 120, 1.5, 1.5); }
  const sea = g.createLinearGradient(0, H * 0.62, 0, H); sea.addColorStop(0, `hsl(215,40%,${lerp(40, 12, k)}%)`); sea.addColorStop(1, `hsl(215,45%,${lerp(24, 6, k)}%)`); g.fillStyle = sea; g.fillRect(0, H * 0.62, W, H * 0.38);
  for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(255,220,170,.35)'; g.fillRect(340 + Math.sin(t * 2 + i) * 18 - 10, H * 0.64 + i * 3.4, 20 + Math.sin(i) * 8, 1.4); }
  g.fillStyle = '#1a1a22'; g.fillRect(60, 110, 14, 50); g.beginPath(); g.moveTo(56, 110); g.lineTo(78, 110); g.lineTo(67, 96); g.fill(); const beam = (Math.sin(t * 1.3) + 1) / 2; g.fillStyle = `rgba(255,240,180,${0.25 + 0.4 * k})`; g.beginPath(); g.moveTo(67, 104); g.lineTo(67 + lerp(-90, 160, beam), 92); g.lineTo(67 + lerp(-90, 160, beam), 116); g.fill();
  const bx = (t * 9) % (W + 80) - 40; g.fillStyle = '#20202a'; g.beginPath(); g.moveTo(bx - 16, 168); g.lineTo(bx + 16, 168); g.lineTo(bx + 11, 175); g.lineTo(bx - 11, 175); g.fill(); g.fillRect(bx - 1, 146, 2, 22); g.beginPath(); g.moveTo(bx + 1, 148); g.lineTo(bx + 12, 166); g.lineTo(bx + 1, 166); g.fill();
  g.fillStyle = '#121218'; g.fillRect(150, 178, 160, 6); for (let i = 0; i < 6; i++) g.fillRect(156 + i * 28, 184, 3, 30); const pp = (x, hgt) => { g.beginPath(); g.arc(x, 178 - hgt - 6, 5, 0, 7); g.fill(); g.fillRect(x - 4, 178 - hgt, 8, hgt); }; pp(240, 20); pp(254, 18);
  if (t > 6 && t < 14) { const a = Math.min(1, (t - 6) / 1.5, (14 - t) / 1.5); g.fillStyle = `rgba(255,255,255,${a})`; g.font = 'italic 600 30px Georgia, serif'; g.textAlign = 'center'; g.fillText('Our Little Universe', W / 2, 70); g.font = '16px Georgia, serif'; g.fillText('a short film', W / 2, 96); }
  if (t > 30 && t < 42) { const hy = 160 - (t - 30) * 6, a = Math.min(1, (42 - t) / 3); g.fillStyle = `rgba(255,120,150,${a})`; g.font = '20px serif'; g.fillText('❤', 247, hy); }
  if (t > 61) { g.fillStyle = 'rgba(0,0,0,.82)'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.font = '600 18px Georgia, serif'; g.textAlign = 'center'; ['Starring two people and a little town', '', 'Filmed on location in Metro City', 'Music by the sea'].forEach((s, i) => g.fillText(s, W / 2, 80 + i * 26 - (t - 61) * 6)); }
  f.tex.needsUpdate = true;
}

/* ════════════════════ the Metro Spire: lobby, lifts, offices and the Sky Deck ════════════════════ */
const SP = { office: 100, deck: 246 };
function lobby() {
  const r = room({ id: 'spire', name: 'Metro Spire', emoji: '🏙', hello: 'lifts to the offices and the Sky Deck', w: 22, d: 16, h: 6, floorTex: TX.marble, floorRough: 0.12, wall: 0xe9e4da, lampCol: 0xffffff,
    fill(g, r, cl) {
      const pt = new Parts(), w = 22, d = 16;
      pt.box(0, 0, -1, 5, 1.1, 1.2, 0xd8d2c6).box(0, 1.1, -1, 5.2, 0.06, 1.4, 0x1a1a1c).box(0, 0, -7.6, 12, 6, 0.4, 0x2a2a2e);
      [-6, 0, 6].forEach((x) => { pt.box(x, 0, -7.35, 2.2, 2.7, 0.06, 0xb8bcc0).box(x, 2.8, -7.35, 0.8, 0.3, 0.05, 0x111111); cl(x - 1.3, -8, x + 1.3, -7.1); });
      [[-8.5, 3], [8.5, 3]].forEach(([x, z]) => { pt.box(x, 0.2, z, 3.2, 0.4, 1.0, 0x3a3d44).box(x, 0.6, z - 0.4, 3.2, 0.6, 0.2, 0x3a3d44); seatAt(r, x - 0.8, z, PI); seatAt(r, x + 0.8, z, PI); cl(x - 1.6, z - 0.55, x + 1.6, z + 0.5); });
      [[-10, -6], [10, -6], [-10, 6.5], [10, 6.5]].forEach(([x, z]) => { void 0; cl(x - 0.45, z - 0.45, x + 0.45, z + 0.45); });
      pt.mesh(LB.envMat(imat({ roughness: 0.3, metalness: 0.3 })), g); cl(-2.6, -1.7, 2.6, -0.3);
      const logo = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.2), new THREE.MeshBasicMaterial({ map: LB.textTex(['METRO SPIRE'], { w: 1024, h: 200, bg: '#2a2a2e', fg: '#d8c08a', size: 120, weight: 300, font: 'Georgia, serif' }) })); logo.position.set(0, 4.3, -7.38); g.add(logo);
      [['Offices · 28', -6], ['Sky Deck · 62', 0], ['Offices · 28', 6]].forEach(([t, x]) => { const s = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.3), new THREE.MeshBasicMaterial({ map: LB.textTex([t], { w: 256, h: 56, bg: '#111', fg: '#ffb43a', size: 30 }) })); s.position.set(x, 3.15, -7.36); g.add(s); });
      staffAt(r, 0, -1.9, 0, { cols: { shirt: 0x1d2a3a } }); for (let i = 0; i < 3; i++) { const p = staffAt(r, RR(-6, 6), RR(1, 5), R() * 6, { dress: R() < 0.5 }); if (p) { const ox = p.x, oz = p.z; p.k = R() * 6; p.update = (dt) => { p.k += dt * 0.18; p.x = ox + Math.sin(p.k) * 3; p.z = oz + Math.sin(p.k * 0.7) * 1.2; p.h = Math.atan2(Math.cos(p.k) * 3, Math.cos(p.k * 0.7) * 0.84); p.speed = 0.9; }; } }
    },
  });
  r.lifts = [[-6, 'office'], [0, 'deck'], [6, 'office']];
  return r;
}
const High = {
  mode: null, off: [], mine: { office: [], deck: [] },
  init() {
    const S = TM.MAP.spire(); this.S = S; const c = [S.x, S.z]; this.c = c; this.h1 = 18; this.h3 = 11.5;
    // the Spire's own collision boxes are switched off while you are up inside it
    this.off = C.colliders.filter((q) => q.fl === -1 && q.x1 >= S.x - 26 && q.x2 <= S.x + 26 && q.z1 >= S.z - 27 && q.z2 <= S.z + 27);
    this.office(); this.deck();
  },
  set(mode) { this.mode = mode; this.off.forEach((q) => { q.on = !mode; }); ['office', 'deck'].forEach((m) => this.mine[m].forEach((q) => { q.on = mode === m; })); if (this.og) this.og.visible = mode === 'office'; },
  ground(x, z) { const [cx, cz] = this.c; if (this.mode === 'office' && Math.abs(x - cx) < this.h1 && Math.abs(z - cz) < this.h1) return SP.office; if (this.mode === 'deck' && Math.abs(x - cx) < this.h3 + 0.3 && Math.abs(z - cz) < this.h3 + 0.3) return SP.deck; return null; },
  office() {
    const [cx, cz] = this.c, y = SP.office, g = new THREE.Group(); g.position.set(cx, y, cz); C.scene.add(g); this.og = g; g.visible = false; const H = 3.6, E = 17.4;
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(E * 2, E * 2), tmat(TX.carpet, { roughness: 0.95 })); fl.rotation.x = -PI / 2; g.add(fl);
    const ce = new THREE.Mesh(new THREE.PlaneGeometry(E * 2, E * 2), imat({ vertexColors: false, color: 0xf0eee8, side: THREE.DoubleSide })); ce.rotation.x = PI / 2; ce.position.y = H; g.add(ce);
    const pt = new Parts();
    // mullions round the glass, a slim sill, the lift core with its doors, desks, a glass meeting room, a kitchen, plants
    for (let i = -E; i <= E; i += 2.9) { pt.box(i, 0, -E, 0.1, H, 0.12, 0x2a2d31).box(i, 0, E, 0.1, H, 0.12, 0x2a2d31).box(-E, 0, i, 0.12, H, 0.1, 0x2a2d31).box(E, 0, i, 0.12, H, 0.1, 0x2a2d31); }
    [[0, -E], [0, E]].forEach(([x, z]) => pt.box(x, 0, z, E * 2, 0.35, 0.3, 0xd8d4cc)); [[-E, 0], [E, 0]].forEach(([x, z]) => pt.box(x, 0, z, 0.3, 0.35, E * 2, 0xd8d4cc));
    pt.box(0, 0, 0, 8, H, 8, 0xd2cdc2); [-1.6, 1.6].forEach((z) => pt.box(4.02, 0, z, 0.04, 2.6, 1.3, 0xb8bcc0));
    const desks = []; for (let gx = -1; gx <= 1; gx += 2) for (let row = 0; row < 3; row++) { const x = gx * 10.5, z = -10 + row * 7.2; desks.push([x, z]); }
    desks.forEach(([x, z]) => { pt.box(x, 0.72, z, 4.8, 0.04, 1.6, 0xe8e4da).box(x - 2.3, 0, z, 0.06, 0.72, 1.5, 0x2a2a2c).box(x + 2.3, 0, z, 0.06, 0.72, 1.5, 0x2a2a2c).box(x, 0.76, z, 0.04, 0.4, 1.5, 0x8a9aa8); [-1.2, 1.2].forEach((ox) => [-0.45, 0.45].forEach((oz) => { pt.box(x + ox, 0.76, z + oz * 1.1, 0.6, 0.36, 0.03, 0x111111).box(x + ox, 0.76, z + oz * 0.85, 0.06, 0.12, 0.06, 0x333333); const sz = z + oz * 2.2; pt.box(x + ox, 0.45, sz, 0.5, 0.08, 0.5, 0x2a2a2e).box(x + ox, 0.5, sz + Math.sign(oz) * 0.24, 0.5, 0.55, 0.06, 0x2a2a2e).cyl(x + ox, 0, sz, 0.03, 0.03, 0.45, 0x555555, 6); const s = { x: cx + x + ox, z: cz + sz, h: oz > 0 ? PI : 0, y }; OFFICE_SEATS.push(s); })); this.mine.office.push(col(cx + x - 2.45, cz + z - 0.85, cx + x + 2.45, cz + z + 0.85, { on: false })); });
    pt.box(10.5, 0, 12.2, 6, 0.95, 0.7, 0x3a3d44).box(10.5, 0.95, 12.2, 6.1, 0.04, 0.8, 0xe8e4da); this.mine.office.push(col(cx + 7.4, cz + 11.8, cx + 13.6, cz + 12.6, { on: false }));
    [[-15.5, 15.5], [15.5, -15.5], [-15.5, -15.5], [15.5, 15.5]].forEach(([x, z]) => { pt.cyl(x, 0, z, 0.35, 0.3, 0.6, 0x2a2a2c, 12).add(new THREE.IcosahedronGeometry(0.6, 1), 0x3f6a3a, x, 1.3, z, 0, 0, 0, 1, 1.5, 1); });
    pt.mesh(imat({ roughness: 0.6 }), g);
    const gm = new THREE.Mesh(new THREE.BoxGeometry(6, H - 0.05, 5), new THREE.MeshStandardMaterial({ color: 0xcfe0ea, transparent: true, opacity: 0.18, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false })); gm.position.set(-10.5, H / 2, 12); g.add(gm);
    this.mine.office.push(col(cx - 4.2, cz - 4.2, cx + 4.2, cz + 4.2, { on: false }), col(cx - E - 1, cz - E - 1, cx + E + 1, cz - E + 0.3, { on: false }), col(cx - E - 1, cz + E - 0.3, cx + E + 1, cz + E + 1, { on: false }), col(cx - E - 1, cz - E, cx - E + 0.3, cz + E, { on: false }), col(cx + E - 0.3, cz - E, cx + E + 1, cz + E, { on: false }));
    const lp = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.2, 0.6), new THREE.MeshBasicMaterial({ color: 0xfafaf6 }), 80); let n = 0; const M = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(PI / 2, 0, 0)), one = new THREE.Vector3(1, 1, 1);
    for (let x = -15; x <= 15; x += 3.6) for (let z = -15; z <= 15; z += 3.6) if (Math.abs(x) > 5 || Math.abs(z) > 5) lp.setMatrixAt(n++, M.compose(new THREE.Vector3(x, H - 0.01, z), q, one)); lp.count = n; g.add(lp);
    this.workers = []; OFFICE_SEATS.forEach((s, i) => { if (i % 3 === 2) return; const p = LB.People.add({ x: s.x, z: s.z, y: SP.office, h: s.h, sit: true, sitY: 0.06, hidden: true, lit: 0.3, noUmb: true }); if (p) this.workers.push(p); });
    this.officeShop = { id: 'tp_office', name: 'Metro Spire · 28th floor', emoji: '🏢', keeper: '', doorX: cx, int: { g, IX: cx, IZ: 1e9, talkX: 1e9, talkZ: 1e9, seats: OFFICE_SEATS, keeper: ensureKeeper() } };
  },
  deck() {
    const [cx, cz] = this.c, y = SP.deck, h = this.h3, pt = new Parts(), g = new THREE.Group(); g.position.set(cx, y, cz); C.scene.add(g); this.dg = g;
    // a glass balustrade on the parapet, a steel rail, telescopes, benches round the lantern, the lift door
    const glass = new THREE.MeshStandardMaterial({ color: 0xcfe4ee, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.2, side: THREE.DoubleSide, depthWrite: false });
    [[0, -h + 0.1, 0], [0, h - 0.1, 0], [-h + 0.1, 0, PI / 2], [h - 0.1, 0, PI / 2]].forEach(([x, z, ry]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * h - 2, 1.3), glass); m.position.set(x, 1.6, z); m.rotation.y = ry; g.add(m); pt.box(x, 2.2, z, ry ? 0.08 : 2 * h - 2, 0.06, ry ? 2 * h - 2 : 0.08, 0xc8ccd0); });
    this.scopes = [[0, -h + 1.2, PI], [0, h - 1.2, 0], [-h + 1.2, 0, -PI / 2], [h - 1.2, 0, PI / 2]];
    this.scopes.forEach(([x, z]) => { pt.cyl(x, 0, z, 0.12, 0.16, 1.1, 0x2a6a8a, 10).box(x, 1.1, z, 0.36, 0.3, 0.5, 0x2a6a8a).cyl(x - 0.08, 1.2, z, 0.06, 0.06, 0.3, 0x111111, 8).cyl(x + 0.08, 1.2, z, 0.06, 0.06, 0.3, 0x111111, 8); });
    [[-6.6, -6.6], [6.6, -6.6], [-6.6, 6.6]].forEach(([x, z]) => { pt.box(x, 0.4, z, 1.8, 0.08, 0.5, 0x8a6a4a, Math.atan2(x, z)); });
    pt.box(8.15, 0, 0, 0.12, 2.6, 1.6, 0x2a2a2e).box(8.2, 0.02, 0, 0.04, 2.4, 1.3, 0xb8bcc0);
    pt.mesh(LB.envMat(LB.std({ metalness: 0.5, roughness: 0.35 })), g);
    const pl = sign(['🏙  Sky Deck · 246 m'], { w: 512, h: 128, bg: '#1d2a3a', size: 52 }, 1.6, 0.4); pl.position.set(8.22, 2.9, 0); pl.rotation.y = PI / 2; g.add(pl);
    this.mine.deck.push(col(cx - h - 1, cz - h - 1, cx + h + 1, cz - h + 0.7, { on: false }), col(cx - h - 1, cz + h - 0.7, cx + h + 1, cz + h + 1, { on: false }), col(cx - h - 1, cz - h, cx - h + 0.7, cz + h, { on: false }), col(cx + h - 0.7, cz - h, cx + h + 1, cz + h, { on: false }));
    this.deckSeats = [[-6.6, -6.6], [6.6, -6.6], [-6.6, 6.6]].map(([x, z]) => ({ x: cx + x * 0.94, z: cz + z * 0.94, h: Math.atan2(x, z), y }));
  },
  // keep clear of the lantern in the middle of the deck
  step() { if (this.mode !== 'deck') return; const P2 = C.player, [cx, cz] = this.c, dx = P2.x - cx, dz = P2.z - cz, d = Math.hypot(dx, dz); if (d < 8.75 && d > 0.01) { P2.x = cx + dx / d * 8.75; P2.z = cz + dz / d * 8.75; } },
  go(where) {
    const [cx, cz] = this.c; LB.Snd.tone(880, 0.5, 0.05, 'sine'); LB.Snd.tone(660, 0.6, 0.04, 'sine', 0.25);
    fadeGo(where === 'lobby' ? '🛗  Ground floor' : where === 'office' ? '🛗  28th floor' : '🛗  62nd floor · Sky Deck', () => {
      if (Inside.cur) Inside.leave(false); if (K.inShop === this.officeShop) K.inShop = null; if (C.ride) C.endRide();
      if (where === 'lobby') { this.set(null); Inside.enter(PLACES.spire, [PLACES.spire.IX + 2.2, PLACES.spire.IZ - 5.8, 0]); return; }
      this.set(where); const P2 = C.player; P2.fl = 0;
      if (where === 'office') { P2.x = cx + 5.5; P2.z = cz; P2.y = SP.office; P2.heading = PI / 2; K.inShop = this.officeShop; K.cool = performance.now() + 1500; this.workers.forEach((p) => { p.hidden = false; }); C.camGoal = { yaw: -PI / 2, dist: 3.4, pitch: 0.2 }; C.toast('🏢  28th floor · 100 m up. Walk to the windows', 3000); }
      else { this.workers.forEach((p) => { p.hidden = true; }); P2.x = cx + 9.6; P2.z = cz + 1.5; P2.y = SP.deck; P2.heading = PI / 2; C.camGoal = { yaw: -PI / 2, dist: 5, pitch: 0.25 }; C.toast('🏙  The Sky Deck: 246 m above Metro City', 3200); }
    });
  },
  tick() {
    if (this.mode === 'office' && K.inShop !== this.officeShop) { this.set(null); this.workers.forEach((p) => { p.hidden = true; }); }   // teleported away
    if (this.mode === 'deck' && (Math.abs(C.player.x - this.c[0]) > 14 || Math.abs(C.player.z - this.c[1]) > 14 || C.player.y < SP.deck - 20)) this.set(null);
  },
  telescope(i) {
    const [cx, cz] = this.c, s = this.scopes[i], eye = new THREE.Vector3(cx + s[0], SP.deck + 1.5, cz + s[1]);
    C.startRide({ sitting: false, noJoyExit: true, exitLabel: '🔭  Step back',
      start() { LB.View.start({ eye: () => eye, base: () => s[2], inLabel: '🔭 Scope', pitch: -0.12, text: () => '🔭 Drag to look around' }); window.TOWN_FOV = 18; },
      step() { C.player.heading = s[2]; },
      exit() { window.TOWN_FOV = 0; LB.View.stop(); } });
  },
};
const OFFICE_SEATS = [];

/* ════════════════════ the Metro underground ════════════════════ */
const LINE = [{ id: 'castle', name: 'Castle Town', want: [-22, -132] }, { id: 'square', name: 'Metro Square', want: [18, -314] }, { id: 'market', name: 'Market Square', want: [-56, -531] }, { id: 'air', name: 'Seaside Airport', want: [-394, -492] }];
const LINE_COL = '#d2462e';
const Metro = {
  free(x, z) { for (let r = 0; r < 30; r += 1.5) for (let a = 0; a < 6.28; a += 0.6) { const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; let ok = true; for (let dx = -4; dx <= 4 && ok; dx += 2) for (let dz = -3; dz <= 3 && ok; dz += 2) if (C.insideWall(px + dx, pz + dz, 0.4)) ok = false; if (ok) return [px, pz]; if (r === 0) break; } return [x, z]; },
  init() {
    this.st = 0; this.dir = 1;
    LINE.forEach((s, i) => { const [x, z] = this.free(s.want[0], s.want[1]); s.x = x; s.z = z; this.pavilion(s, i); });
    this.room = room({ id: 'metro', name: 'Metro', emoji: '🚇', w: 24, d: 96, h: 8, floorTex: TX.concrete, floorRough: 0.6, wallTex: TX.subway, lampCol: 0xf4f8ff, camDist: 4.2, fill: (g, r, cl) => this.build(g, r, cl) });
    this.room.door = null; this.room.entry = [this.room.IX - 1.5, this.room.IZ + 44, PI];
  },
  pavilion(s, i) {
    // a glass pavilion over the stairs, a lit roundel on a pole, the station name
    const g = new THREE.Group(); g.position.set(s.x, ground(s.x, s.z), s.z); C.scene.add(g); const ry = 0; const pt = new Parts();
    pt.box(0, 0, 0, 6.4, 0.25, 4.4, 0x6a6e72).box(0, 3.1, 0, 6.8, 0.3, 4.8, 0x2a2d31); [[-3.1, -2.1], [3.1, -2.1], [-3.1, 2.1], [3.1, 2.1]].forEach(([x, z]) => pt.box(x, 0, z, 0.16, 3.1, 0.16, 0x2a2d31));
    for (let k = 0; k < 8; k++) pt.box(-1.2, 0.25 - k * 0.0, -1.6 + k * 0.42, 2.0, 0.06, 0.42, 0x3a3d42);
    pt.cyl(4.0, 0, 2.6, 0.08, 0.08, 4.2, 0x2a2d31, 8);
    pt.mesh(LB.envMat(LB.std({ metalness: 0.6, roughness: 0.35 })), g);
    const gl = new THREE.MeshStandardMaterial({ color: 0xcfe4ee, transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0.3, side: THREE.DoubleSide, depthWrite: false });
    [[0, -2.1, 6.2, 0], [-3.1, 0, 4.2, PI / 2], [3.1, 0, 4.2, PI / 2]].forEach(([x, z, w2, r2]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w2, 2.8), gl); m.position.set(x, 1.65, z); m.rotation.y = r2; g.add(m); });
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 3.4), new THREE.MeshBasicMaterial({ color: 0x0c0d10 })); hole.rotation.x = -PI / 2; hole.position.set(-1.2, 0.27, 0); g.add(hole);
    const rd = cvTex(128, 128, (gg) => { gg.fillStyle = LINE_COL; gg.beginPath(); gg.arc(64, 64, 60, 0, 7); gg.fill(); gg.fillStyle = '#fff'; gg.beginPath(); gg.arc(64, 64, 40, 0, 7); gg.fill(); gg.fillStyle = '#1d3e72'; gg.fillRect(4, 50, 120, 28); gg.fillStyle = '#fff'; gg.font = '800 22px system-ui,sans-serif'; gg.textAlign = 'center'; gg.textBaseline = 'middle'; gg.fillText('METRO', 64, 65); });
    const ro = new THREE.Mesh(new THREE.CircleGeometry(0.55, 24), new THREE.MeshStandardMaterial({ map: rd, emissive: 0xffffff, emissiveMap: rd, emissiveIntensity: 0.5, side: THREE.DoubleSide })); ro.position.set(4.0, 4.6, 2.6); g.add(ro);
    const nm = sign(['Ⓜ  ' + s.name], { w: 1024, h: 140, bg: '#1d3e72', size: 70 }, 5.4, 0.72); nm.position.set(0, 3.4, 2.42); g.add(nm);
    // a tall totem you can see from streets away: a slim column with a big lit roundel on top, glowing at night
    const tp = new Parts(); tp.box(-5.2, 0, 1.4, 0.5, 7.2, 0.5, 0x23262b).box(-5.2, 0, 1.4, 0.9, 0.35, 0.9, 0x3a3d42); tp.mesh(LB.envMat(LB.std({ metalness: 0.5, roughness: 0.35 })), g);
    const big = new THREE.Mesh(new THREE.CircleGeometry(1.25, 40), new THREE.MeshStandardMaterial({ map: rd, emissive: 0xffffff, emissiveMap: rd, emissiveIntensity: 0.55, side: THREE.DoubleSide })); big.position.set(-5.2, 8.35, 1.4); g.add(big);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.27, 0.07, 8, 40), LB.envMat(LB.std({ vertexColors: false, color: 0x23262b, metalness: 0.6, roughness: 0.3 }))); rim.position.copy(big.position); g.add(rim);
    const halo = glow(0xffb0a0, 5.5, 0.0); halo.position.set(-5.2, 8.35, 1.4); g.add(halo); this.halos = this.halos || []; this.halos.push({ m: big, halo });
    col(s.x - 5.5, s.z + 1.1, s.x - 4.9, s.z + 1.7);
    s.totem = [s.x - 5.2, s.z + 1.4];
    col(s.x - 3.25, s.z - 2.3, s.x + 3.25, s.z - 1.95); col(s.x - 3.25, s.z - 2.3, s.x - 2.95, s.z + 2.25); col(s.x + 2.95, s.z - 2.3, s.x + 3.25, s.z + 2.25); col(s.x + 3.9, s.z + 2.5, s.x + 4.1, s.z + 2.7, { soft: true });
    ENTRANCES.push({ x: s.x - 1.2, z: s.z + 0.6, r: 2.0, label: '🚇  Go down to ' + s.name + ' station', run: () => this.enter(i) });
    (window.TownMap && (TownMap.extraPlaces = TownMap.extraPlaces || [])).push({ name: 'Ⓜ ' + s.name, x: s.x, z: s.z + 3, small: true });
  },
  nightGlow() { const k = dark(); (this.halos || []).forEach((h) => { h.m.material.emissiveIntensity = 0.55 + k * 0.9; h.halo.material.opacity = k * 0.5; }); },
  finder() {
    const sheet = C.mk('div', 'sheet'); sheet.append(C.mk('h3', '', '🚇 The underground metro'));
    sheet.append(C.mk('p', 'muted', 'Look for the tall red-and-blue Ⓜ signs: walk into the glass entrance and tap "Go down". Pick a station and I\'ll guide you to its entrance.'));
    const P0 = C.player, list = LINE.map((s, i) => ({ s, i, d: Math.hypot(P0.x - s.x, P0.z - s.z) })).sort((a, b) => a.d - b.d), row = C.mk('div', 'srow');
    list.forEach(({ s, d }, k) => row.append(C.btn('Ⓜ  ' + s.name + ' · ' + (d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km') + (k === 0 ? '  (nearest)' : ''), () => { C.closeOverlay(); if (window.TownMap && TownMap.guideTo && TownMap.guideTo(s.x - 1.2, s.z + 3.2, 'Ⓜ ' + s.name)) C.toast('🚇  Follow the arrows to ' + s.name + ' station', 2600); else C.toast('🚇  ' + s.name + ' is ' + Math.round(d) + ' m away', 2600); }, 'pbtn' + (k ? ' ghost' : ''))));
    sheet.append(row); C.openOverlay(sheet);
  },
  build(g, r, cl) {
    // an island platform between two tracks, tiled walls, a vaulted roof, benches, a departures board, escalators up to the way out
    const W = 24, D = 96, pt = new Parts();
    const plat = new THREE.Mesh(new THREE.BoxGeometry(8, 1.1, D - 6), tmat(TX.concrete)); plat.position.set(0, 0.55, 0); g.add(plat);
    pt.box(-3.9, 1.1, 0, 0.3, 0.012, D - 6, 0xf2d21a).box(3.9, 1.1, 0, 0.3, 0.012, D - 6, 0xf2d21a);
    [-7.5, 7.5].forEach((x) => { pt.box(x, 0, 0, 3.4, 0.12, D, 0x2a2622); [-0.72, 0.72].forEach((o) => pt.box(x + o, 0.12, 0, 0.08, 0.16, D, 0x8a8a8a)); for (let z = -D / 2; z < D / 2; z += 0.7) pt.box(x, 0.05, z, 2.4, 0.1, 0.22, 0x4a3a2a); });
    for (let z = -36; z <= 36; z += 12) { pt.box(-1.6, 1.52, z, 1.9, 0.05, 0.45, 0x8a6a4a).box(-1.6, 1.62, z - 0.23, 1.9, 0.42, 0.04, 0x8a6a4a); [-0.85, 0.85].forEach((o) => pt.box(-1.6 + o, 1.1, z, 0.06, 0.42, 0.42, 0x2a2d31)); cl(-2.55, z - 0.3, -0.65, z + 0.3); }
    for (let z = -30; z <= 30; z += 15) { pt.box(0, 1.1, z, 0.5, 6.9, 0.5, 0xc9c6bd); cl(-0.3, z - 0.3, 0.3, z + 0.3); }
    pt.box(1.5, 1.1, 42.5, 2.6, 0.1, 5, 0x55595f).box(1.5, 1.1, 40, 2.6, 3.5, 0.2, 0x3a3d42);
    pt.mesh(imat({ roughness: 0.7 }), g);
    const vault = new THREE.Mesh(new THREE.CylinderGeometry(12, 12, D, 32, 1, true, -PI / 2, PI), imat({ vertexColors: false, color: 0xe8e6e0, side: THREE.BackSide, roughness: 0.8 })); vault.rotation.x = -PI / 2; vault.scale.set(1, 1, 0.33); vault.position.y = 4; g.add(vault);
    // tunnel mouths at both ends
    [-D / 2 + 0.05, D / 2 - 0.05].forEach((z, k) => [-7.5, 7.5].forEach((x) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 5), new THREE.MeshBasicMaterial({ color: 0x050506 })); m.position.set(x, 2.5, z); m.rotation.y = k ? PI : 0; g.add(m); }));
    // station names along the walls (redrawn for each stop) and a departures board
    this.names = []; [-1, 1].forEach((s) => [-30, -10, 10, 30].forEach((z) => { const [cv, x] = C.mkCanvas(512, 128), tex = C.canvasTex(cv), m = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.9), new THREE.MeshBasicMaterial({ map: tex })); m.position.set(s * (W / 2 - 0.06), 3.4, z); m.rotation.y = -s * PI / 2; g.add(m); this.names.push({ x, tex }); }));
    const [bcv, bx] = C.mkCanvas(512, 160); this.board = { x: bx, tex: C.canvasTex(bcv) }; const bm = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.8), new THREE.MeshBasicMaterial({ map: this.board.tex })); bm.position.set(0, 4.2, 15.26); g.add(bm); bm.rotation.y = 0;
    const bm2 = bm.clone(); bm2.position.z = 14.74; bm2.rotation.y = PI; g.add(bm2);
    const wo = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.5), new THREE.MeshBasicMaterial({ map: LB.textTex(['⬆  Way out'], { w: 512, h: 100, bg: '#1d3e72', size: 56 }) })); wo.position.set(1.5, 5.0, 39.88); wo.rotation.y = PI; g.add(wo);
    // the train: four cars, silver with the line colour, sliding doors
    this.train = this.makeTrain(); g.add(this.train.g); this.train.g.position.set(7.5, 0, -400); this.T = { z: -400, v: 0, state: 'away', t: 8, side: 7.5, dwell: 0 };
    // tunnels beyond each end, with a light every 10 m
    const tl = new THREE.InstancedMesh(new THREE.BoxGeometry(0.25, 0.12, 0.5), new THREE.MeshBasicMaterial({ color: 0xfff2c8 }), 240); let n = 0; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1);
    const tube = new Parts(); [[-560, -D / 2], [D / 2, 560]].forEach(([z0, z1]) => { [-7.5, 7.5].forEach((x) => { tube.box(x - 2.45, 0, (z0 + z1) / 2, 0.1, 4.6, z1 - z0, 0x2a2826).box(x + 2.45, 0, (z0 + z1) / 2, 0.1, 4.6, z1 - z0, 0x2a2826).box(x, 4.6, (z0 + z1) / 2, 5, 0.1, z1 - z0, 0x232120).box(x, 0, (z0 + z1) / 2, 4.8, 0.08, z1 - z0, 0x1d1b19); [-0.72, 0.72].forEach((o) => tube.box(x + o, 0.12, (z0 + z1) / 2, 0.08, 0.16, z1 - z0, 0x6a6a6a)); for (let z = z0; z < z1; z += 10) if (n < 240) tl.setMatrixAt(n++, M.compose(new THREE.Vector3(x + 2.3, 3.2, z), q, one)); }); });
    tube.mesh(LB.std({ roughness: 0.9 }), g); tl.count = n; g.add(tl);
    this.waiting = []; for (let i = 0; i < 8; i++) { const p = staffAt(r, RR(-3, 3), RR(-35, 35), RP([PI / 2, -PI / 2]), { dress: R() < 0.5, y: 1.1 }); if (p) this.waiting.push(p); }
    cl(-12, -48, -4.05, 48); cl(4.05, -48, 12, 48); cl(-4, -48, 4, -44.8); cl(-4, 44.8, 4, 48); cl(0.2, 39.9, 2.8, 45);
    r.ground = (x, z) => (Math.abs(x - r.IX) < 4.1 && Math.abs(z - r.IZ) < 45 ? 1.1 : null);
  },
  makeTrain() {
    const g = new THREE.Group(), L1 = 15.6, Wd = 2.8, Hd = 3.4, cars = 4, body = new Parts(), doors = [];
    const sil = LB.envMat(LB.std({ vertexColors: false, color: 0xc8ccd0, metalness: 0.7, roughness: 0.3 })), glass = new THREE.MeshStandardMaterial({ color: 0x223040, metalness: 0.8, roughness: 0.1, transparent: true, opacity: 0.55 });
    for (let c = 0; c < cars; c++) { const z = -c * (L1 + 0.6); const m = new THREE.Mesh(LB.rbox(Wd, Hd, L1, 0.35), sil); m.position.set(0, 0.5 + Hd / 2, z); g.add(m);
      [-1, 1].forEach((s) => { const st = new THREE.Mesh(new THREE.PlaneGeometry(L1 - 0.6, 0.3), new THREE.MeshBasicMaterial({ color: LINE_COL })); st.position.set(s * (Wd / 2 + 0.01), 1.25, z); st.rotation.y = s * PI / 2; g.add(st); const wb = new THREE.Mesh(new THREE.PlaneGeometry(L1 - 1, 1.0), glass); wb.position.set(s * (Wd / 2 + 0.012), 2.35, z); wb.rotation.y = s * PI / 2; g.add(wb);
        [-L1 / 4, L1 / 4].forEach((o) => [-0.35, 0.35].forEach((dz) => { const d = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 2.3), sil); d.position.set(s * (Wd / 2 + 0.02), 1.7, z + o + dz); d.rotation.y = s * PI / 2; d.userData.z0 = z + o + dz; d.userData.dir = Math.sign(dz); g.add(d); doors.push(d); })); });
      for (let k = -6; k <= 6; k += 1.1) [-1, 1].forEach((s) => body.box(s * 0.95, 0.95, z + k, 0.7, 0.12, 0.5, 0x1d3e72).box(s * 1.25, 1.1, z + k, 0.1, 0.6, 0.5, 0x1d3e72));
      body.box(0, 0.62, z, Wd - 0.2, 0.04, L1 - 0.2, 0x4a4d52).box(0, 3.62, z, Wd - 0.2, 0.04, L1 - 0.2, 0xf2f2f0); for (let k = -6; k <= 6; k += 3) body.cyl(0, 0.62, z + k, 0.025, 0.025, 3, 0xe8c020, 6); }
    const ins = body.mesh(imat({ roughness: 0.6 }), g); const front = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.2), glass); front.position.set(0, 2.5, L1 / 2 + 0.02); g.add(front);
    [-1, 1].forEach((s) => { const h = LB.glowSprite(0xfff4dc, 0.6, 1); h.position.set(s * 0.9, 1.1, L1 / 2 + 0.1); g.add(h); });
    return { g, doors, L: cars * (L1 + 0.6), seat: new THREE.Vector3(0.95, 2.05, -L1 - 0.6 - 2) };
  },
  draw(i) {
    const s = LINE[i]; this.names.forEach((n) => { const x = n.x; x.fillStyle = '#fff'; x.fillRect(0, 0, 512, 128); x.fillStyle = LINE_COL; x.beginPath(); x.arc(64, 64, 56, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(64, 64, 36, 0, 7); x.fill(); x.fillStyle = '#1d3e72'; x.fillRect(16, 48, 480, 32); x.fillStyle = '#fff'; x.font = '800 26px system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s.name.toUpperCase(), 256, 65); n.tex.needsUpdate = true; });
  },
  boardDraw() {
    const b = this.board; if (!b) return; const x = b.x, T = this.T, nx = this.nextIdx(); x.fillStyle = '#0b0b0d'; x.fillRect(0, 0, 512, 160); x.fillStyle = '#ffb43a'; x.font = '700 40px monospace'; x.textAlign = 'left'; x.textBaseline = 'middle';
    x.fillText('1  ' + (nx != null ? LINE[nx].name : ''), 16, 48); x.textAlign = 'right'; x.fillText(T.state === 'dwell' ? 'Now' : T.state === 'in' ? '1 min' : Math.max(1, Math.ceil(T.t / 60)) + ' min', 496, 48); x.textAlign = 'left'; x.font = '600 28px monospace'; x.fillStyle = '#d9a040'; x.fillText(new Date().toTimeString().slice(0, 5) + '  Stand clear of the doors', 16, 118); b.tex.needsUpdate = true;
  },
  nextIdx() { let n = this.st + this.dir; if (n < 0 || n >= LINE.length) { this.dir = -this.dir; n = this.st + this.dir; } return n; },
  enter(i) { fadeGo('🚇  ' + LINE[i].name, () => { this.st = i; this.room.name = LINE[i].name + ' station'; Inside.enter(this.room); this.draw(i); this.T.state = 'away'; this.T.t = rnd(6, 14); this.T.z = -400; this.room.shopObj.name = this.room.name; }); },
  exit() { const s = LINE[this.st]; this.room.out = [s.x - 1.2, s.z + 3.4, 0]; fadeGo('⬆  ' + s.name, () => Inside.leave()); },
  step(dt) {
    if (!this.room || Inside.cur !== this.room || !this.train) return; const T = this.T, tr = this.train, stop = 36;   // the train's nose stops near the far end of the platform
    if (T.state === 'away') { T.t -= dt; if (T.t <= 0) { T.state = 'in'; T.z = -300; T.v = 16; } }
    else if (T.state === 'in') { const left = stop - T.z; T.v = Math.min(16, Math.sqrt(2 * 1.1 * Math.max(0, left)) + 0.15); T.z += T.v * dt; if (left < 0.05) { T.z = stop; T.state = 'dwell'; T.dwell = 18; LB.Snd.tone(784, 0.25, 0.04); LB.Snd.tone(988, 0.35, 0.04, 'sine', 0.22); } }
    else if (T.state === 'dwell') { T.dwell -= dt; if (T.dwell <= 0) { T.state = 'out'; T.v = 0; LB.Snd.tone(988, 0.2, 0.04); LB.Snd.tone(784, 0.3, 0.04, 'sine', 0.2); } }
    else if (T.state === 'out') { T.v = Math.min(18, T.v + 1.2 * dt); T.z += T.v * dt; if (this.riding) { if (T.z > 500) T.z -= 920; this.ride += T.v * dt; if (this.ride > 520 && T.z < 0) { this.arrive(); } } else if (T.z > 560) { T.state = 'away'; T.t = rnd(30, 50); T.z = -400; } }
    const open = T.state === 'dwell' ? clamp(Math.min(18 - T.dwell, T.dwell) * 1.5, 0, 1) : 0; tr.doors.forEach((d) => { d.position.z = d.userData.z0 + d.userData.dir * 0.6 * open; });
    tr.g.position.z = T.z; tr.g.visible = T.state !== 'away';
    if ((this._b = (this._b || 0) + dt) > 1) { this._b = 0; this.boardDraw(); }
  },
  arrive() { this.st = this.nextIdx(); this.draw(this.st); this.room.name = LINE[this.st].name + ' station'; if (this.room.shopObj) this.room.shopObj.name = this.room.name; this.T.state = 'in'; this.ride = 0; },
  candidate() {
    if (!this.room || Inside.cur !== this.room || C.ride) return null; const P2 = C.player, r = this.room;
    if (this.T.state === 'dwell' && this.T.dwell > 1.5 && Math.abs(P2.x - (r.IX + 3.6)) < 1.4) return { label: '🚇  Board the train to ' + LINE[this.nextIdx()].name, run: () => this.board2() };
    if (P2.z > r.IZ + 38.5 && Math.abs(P2.x - (r.IX + 1.5)) < 2.2) return { label: '⬆  Way out to ' + LINE[this.st].name, run: () => this.exit() };
    return null;
  },
  board2() {
    const self = this, tr = this.train, eye = new THREE.Vector3(), r = this.room;
    C.startRide({ sitting: true, noJoyExit: true, metro: true, exitLabel: '🚶  Get off here', canExit: () => self.T.state === 'dwell' && self.T.dwell > 1,
      start() { self.riding = true; self.ride = 0; (self.waiting || []).forEach((p) => { p.hidden = true; }); LB.View.start({ eye: () => tr.g.localToWorld(eye.copy(tr.seat)).add(r.g.position).sub(r.g.position), base: () => -PI / 2, inLabel: '🪟 Seat', pitch: -0.05, text: () => '🚇 Line 1 · ' + (self.T.state === 'dwell' ? LINE[self.st].name : self.T.state === 'in' ? 'arriving at ' + LINE[self.st].name : 'next: ' + LINE[self.nextIdx()].name) }); },
      step() { const v = tr.g.localToWorld(eye.copy(tr.seat)); C.player.x = v.x; C.player.z = v.z; C.player.y = v.y - 1.3; C.player.heading = 0; C.player.fl = 0; if ((LB.View._t = (LB.View._t || 0) + 1) % 15 === 0) LB.View.text(); },
      exit() { self.riding = false; LB.View.stop(); (self.waiting || []).forEach((p) => { p.hidden = false; }); C.player.x = r.IX + 3.0; C.player.z = r.IZ + self.T.z - 10; C.player.y = 1.1; C.player.heading = -PI / 2; C.toast('🚇  ' + LINE[self.st].name, 2200); } });
  },
};
P.Metro = Metro;

/* ════════════════════ Metro North ════════════════════ */
const ARENA = { x: 0, z: -684, rxi: 37, rzi: 25, rxo: 53, rzo: 47, tiers: 14, rise: 1.0 };
const Arena = {
  build() {
    const A = ARENA, T = C.scene;
    // the pitch: mown stripes, white lines, goals
    const pitch = new THREE.Mesh(new THREE.PlaneGeometry(66, 42), new THREE.MeshStandardMaterial({ map: cvTex(1024, 640, (g, w, h) => { for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#4f8a36' : '#5a9a3e'; g.fillRect(i * w / 16, 0, w / 16, h); } g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 5; const m = 48; g.strokeRect(m, m, w - 2 * m, h - 2 * m); g.beginPath(); g.moveTo(w / 2, m); g.lineTo(w / 2, h - m); g.stroke(); g.beginPath(); g.arc(w / 2, h / 2, 70, 0, 7); g.stroke(); [m, w - m].forEach((x, k) => { g.strokeRect(k ? x - 130 : x, h / 2 - 160, 130, 320); g.strokeRect(k ? x - 50 : x, h / 2 - 70, 50, 140); }); }), roughness: 0.95 }));
    pitch.rotation.x = -PI / 2; pitch.position.set(A.x, 0.04, A.z); pitch.receiveShadow = true; T.add(pitch); pitch.material.emissive = new THREE.Color(0xffffff); pitch.material.emissiveMap = pitch.material.map; pitch.material.emissiveIntensity = 0; this.pitch = pitch;
    const pt = new Parts(); [-1, 1].forEach((s) => { const x = A.x + s * 30.5; pt.box(x, 0, A.z - 3.6, 0.12, 2.44, 0.12, 0xffffff).box(x, 0, A.z + 3.6, 0.12, 2.44, 0.12, 0xffffff).box(x, 2.38, A.z, 0.12, 0.12, 7.3, 0xffffff); });
    pt.mesh(LB.std({ roughness: 0.4 }));
    const net = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }); [-1, 1].forEach((s) => { const n = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.4, 7.2), net); n.position.set(A.x + s * 31.3, 1.2, A.z); T.add(n); });
    // the bowl: tiers of seats rising all the way round, with a gap at the south gate
    const segs = 72, pos = [], colr = [], cc = new THREE.Color(), gate = (a) => Math.abs(Math.atan2(Math.sin(a - PI / 2), Math.cos(a - PI / 2))) < 0.16;
    const P3 = (a, u, y) => [A.x + lerp(A.rxi, A.rxo, u) * Math.cos(a), y, A.z + lerp(A.rzi, A.rzo, u) * Math.sin(a)];
    const quad = (a, b, c, d, cl) => { [a, b, c, a, c, d].forEach((p) => pos.push(...p)); for (let i = 0; i < 6; i++) colr.push(cl.r, cl.g, cl.b); };
    for (let s = 0; s < segs; s++) { const a0 = s / segs * PI * 2, a1 = (s + 1) / segs * PI * 2; if (gate((a0 + a1) / 2)) continue; const team = Math.floor(s / (segs / 4)) % 2;
      for (let k = 0; k < A.tiers; k++) { const u0 = k / A.tiers, u1 = (k + 1) / A.tiers, y0 = A.rise + k * 1.0, y1 = y0 + 1.0;
        cc.set(k % 5 === 4 ? 0x2a2d31 : team ? 0x1d4fa0 : 0xd8dade); if ((s + k) % 7 === 0) cc.offsetHSL(0, 0, -0.05);
        quad(P3(a0, u0, y0), P3(a1, u0, y0), P3(a1, u1, y0), P3(a0, u1, y0), cc); const rc = cc.clone().multiplyScalar(0.7); quad(P3(a0, u1, y0), P3(a1, u1, y0), P3(a1, u1, y1), P3(a0, u1, y1), rc); }
      quad(P3(a0, 0, 0), P3(a1, 0, 0), P3(a1, 0, A.rise), P3(a0, 0, A.rise), new THREE.Color(0x1d4fa0)); }
    const yT = A.rise + A.tiers, facT = cvTex(512, 256, (g, w, h) => { noiseFill(g, w, h, '#d6d2ca', 0.06, 4000); g.fillStyle = '#2a3440'; g.fillRect(0, h * 0.62, w, h * 0.2); for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(160,200,230,.35)'; g.fillRect(i * 64 + 6, h * 0.64, 52, h * 0.16); } g.fillStyle = '#eeeae2'; for (let i = 0; i < 8; i++) g.fillRect(i * 64, 0, 10, h); g.fillStyle = 'rgba(0,0,0,.18)'; for (let i = 0; i < 8; i++) g.fillRect(i * 64 + 10, 0, 3, h); g.fillStyle = '#1d4fa0'; g.fillRect(0, 0, w, 10); }, [18, 1]);
    const fac = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, yT + 3, 96, 1, true, 0.16, PI * 2 - 0.32), new THREE.MeshStandardMaterial({ map: facT, roughness: 0.75, side: THREE.DoubleSide })); fac.scale.set(A.rxo, 1, A.rzo); fac.position.set(A.x, (yT + 3) / 2, A.z); fac.castShadow = true; fac.receiveShadow = true; T.add(fac);
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3)); bg.computeVertexNormals();
    this.floodU = { value: 0 }; const bowl = new THREE.Mesh(bg, selfLit(LB.std({ roughness: 0.75, side: THREE.DoubleSide }), this.floodU)); bowl.castShadow = true; bowl.receiveShadow = true; T.add(bowl);
    // the roof: a translucent canopy ring on slender masts
    const rpos = [], ry = A.rise + A.tiers + 6; for (let s = 0; s < segs; s++) { const a0 = s / segs * PI * 2, a1 = (s + 1) / segs * PI * 2; if (gate((a0 + a1) / 2)) continue; const p = (a, u, y) => P3(a, u, y); [p(a0, 0.45, ry - 1), p(a1, 0.45, ry - 1), p(a1, 1.06, ry), p(a0, 0.45, ry - 1), p(a1, 1.06, ry), p(a0, 1.06, ry)].forEach((q) => rpos.push(...q)); }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rpos, 3)); rg.computeVertexNormals(); const roof = new THREE.Mesh(rg, new THREE.MeshStandardMaterial({ color: 0xe8ecef, transparent: true, opacity: 0.72, roughness: 0.4, side: THREE.DoubleSide })); T.add(roof);
    const mp = new Parts(); for (let s = 0; s < 24; s++) { const a = (s + 0.5) / 24 * PI * 2; if (gate(a)) continue; const q = P3(a, 1.03, 0); mp.cyl(q[0], 0, q[2], 0.22, 0.3, ry + 1.2, 0xd8dade, 8); }
    // floodlight masts at the four corners
    this.flood = []; [[1, 1], [-1, 1], [1, -1], [-1, -1]].forEach(([sx, sz]) => { const x = A.x + sx * 50, z = A.z + sz * 44; mp.cyl(x, 0, z, 0.5, 0.8, 36, 0x9aa0a6, 10).box(x, 35, z, 5, 3, 0.6, 0x55595f, Math.atan2(-sx, -sz)); const l = glow(0xf4f8ff, 14, 0); l.material.userData.noFade = true; l.position.set(x - sx * 0.6, 36.5, z - sz * 0.6); T.add(l); this.flood.push(l); col(x - 0.8, z - 0.8, x + 0.8, z + 0.8); });
    mp.mesh(LB.envMat(LB.std({ metalness: 0.5, roughness: 0.4 })));
    // the big screen over the north stand, and the name over the gate
    const [cv, x] = C.mkCanvas(512, 200); this.score = { cv, x, tex: C.canvasTex(cv) }; const scr = new THREE.Mesh(new THREE.PlaneGeometry(13, 5), new THREE.MeshBasicMaterial({ map: this.score.tex })); scr.position.set(A.x, A.rise + A.tiers + 6, A.z - A.rzo + 0.5); T.add(scr); const scrB = new THREE.Mesh(new THREE.BoxGeometry(13.6, 5.6, 0.6), LB.std({ vertexColors: false, color: 0x1a1a1c })); scrB.position.set(A.x, A.rise + A.tiers + 6, A.z - A.rzo + 0.1); T.add(scrB);
    const nm = sign(['METRO ARENA'], { w: 1024, h: 160, bg: '#1d2a3a', fg: '#ffffff', size: 110, weight: 800 }, 14, 2.2); nm.position.set(A.x, 13.5, A.z + A.rzo + 0.4); T.add(nm);
    const gp = new Parts(); gp.box(A.x - 8, 0, A.z + A.rzo, 0.8, 13, 1, 0xb8b4ac).box(A.x + 8, 0, A.z + A.rzo, 0.8, 13, 1, 0xb8b4ac).box(A.x, 12, A.z + A.rzo, 17, 1.6, 1, 0xb8b4ac); gp.mesh(LB.std({ roughness: 0.7 }));
    // walls of the bowl (round the outside, open at the gate)
    for (let s = 0; s < 64; s++) { const a = (s + 0.5) / 64 * PI * 2; if (gate(a)) continue; const q = P3(a, 1, 0), w = 5.2; col(q[0] - w / 2, q[2] - w / 2, q[0] + w / 2, q[2] + w / 2, { soft: true, arena: true }); }
    // the crowd: thousands of fans as points on the tiers
    this.crowd();
    // players, a referee and a ball
    this.players = []; const kits = [[0x1d4fa0, 0xf2f2f2], [0xc8302a, 0x1a1a1c]];
    for (let t = 0; t < 2; t++) for (let i = 0; i < 7; i++) { const p = LB.People.add({ x: A.x, z: A.z, h: 0, run: true, hidden: true, noUmb: true, cols: { shirt: kits[t][0], pants: kits[t][1] } }); if (p) { p.team = t; p.home = [A.x + (t ? 1 : -1) * (6 + (i % 4) * 6), A.z + ((i % 3) - 1) * 10]; p.x = p.home[0]; p.z = p.home[1]; this.players.push(p); } }
    this.ref = LB.People.add({ x: A.x, z: A.z + 6, h: 0, run: true, hidden: true, cols: { shirt: 0xf2d21a, pants: 0x1a1a1c } });
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), LB.std({ vertexColors: false, color: 0xffffff, roughness: 0.5 })); this.ball.position.set(A.x, 0.16, A.z); this.ball.visible = false; T.add(this.ball); this.b = { x: A.x, z: A.z, vx: 0, vz: 0 }; this.goals = [0, 0]; this.clock = 0;
    TELE('🏟  Metro Arena', A.x, A.z + A.rzo + 6, PI);
  },
  crowd() {
    const A = ARENA, n = MOBILE ? 1800 : 3600, pos = new Float32Array(n * 3), col2 = new Float32Array(n * 3), rank = new Float32Array(n), c = new THREE.Color(), pal = [0x1d4fa0, 0xf2f2f2, 0xc8302a, 0x2a2a2e, 0xe8c070, 0x3f6f4f];
    for (let i = 0; i < n; i++) { let a; do { a = Math.random() * PI * 2; } while (Math.abs(Math.atan2(Math.sin(a - PI / 2), Math.cos(a - PI / 2))) < 0.2); const k = Math.floor(Math.random() * A.tiers), u = (k + 0.5) / A.tiers; pos[i * 3] = A.x + lerp(A.rxi, A.rxo, u) * Math.cos(a); pos[i * 3 + 1] = A.rise + k + 0.55; pos[i * 3 + 2] = A.z + lerp(A.rzi, A.rzo, u) * Math.sin(a); c.set(pick(pal)).toArray(col2, i * 3); rank[i] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col2, 3)); g.setAttribute('aRank', new THREE.BufferAttribute(rank, 1));
    this.cu = { uFill: { value: 0 }, uT: { value: 0 }, uCheer: { value: 0 }, uScale: { value: innerHeight / 2 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.cu, vertexColors: true, transparent: false,
      vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nattribute float aRank; uniform float uFill, uT, uCheer, uScale; varying vec3 vC; varying float vK;\nvoid main(){ vC = color; vK = step(aRank, uFill); vec3 p = position; p.y += (abs(sin(uT * 6.0 + aRank * 40.0)) * 0.25 * uCheer) + sin(uT * 1.3 + aRank * 30.0) * 0.03; vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_PointSize = vK * 0.62 * uScale / -mv.z; gl_Position = projectionMatrix * mv;\n#include <logdepthbuf_vertex>\n}',
      fragmentShader: '#include <common>\n#include <logdepthbuf_pars_fragment>\nvarying vec3 vC; varying float vK;\nvoid main(){ if (vK < 0.5) discard; vec2 q = gl_PointCoord - 0.5; if (q.x * q.x * 3.0 + q.y * q.y > 0.25) discard; gl_FragColor = vec4(vC * (q.y < -0.18 ? 1.25 : 0.85), 1.0);\n#include <logdepthbuf_fragment>\n}' });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; C.scene.add(pts); this.pts = pts;
  },
  // matches: Saturday and Sunday afternoons, and evening kick-offs
  match() { const h = hour(), slots = [[19.5, 21.5]]; if (LB.weekend()) slots.push([15, 17]); for (const [a, b] of slots) { if (h >= a - 0.5 && h < a) return 'fill'; if (h >= a && h < b) return 'on'; } return null; },
  ground(x, z) { const A = ARENA, dx = (x - A.x), dz = (z - A.z), a = Math.atan2(dz / ((A.rzi + A.rzo) / 2), dx / ((A.rxi + A.rxo) / 2)); const ri = Math.hypot(A.rxi * Math.cos(a), A.rzi * Math.sin(a)), ro = Math.hypot(A.rxo * Math.cos(a), A.rzo * Math.sin(a)), d = Math.hypot(dx, dz); if (d < ri || d > ro + 0.3) return null; if (Math.abs(Math.atan2(Math.sin(a - PI / 2), Math.cos(a - PI / 2))) < 0.16) return null; const u = clamp((d - ri) / (ro - ri), 0, 0.999); return A.rise + Math.floor(u * A.tiers); },
  step(dt, now) {
    const A = ARENA, m = this.match(), P2 = C.player, nearA = Math.hypot(P2.x - A.x, P2.z - A.z) < 220; this.cu.uT.value = now / 1000; this.cu.uScale.value = innerHeight * C.renderer.getPixelRatio() / 2 / Math.tan(C.camera.fov * PI / 360);
    const want = m === 'on' ? 0.92 : m === 'fill' ? 0.45 : 0; this.cu.uFill.value += (want - this.cu.uFill.value) * Math.min(1, dt * 0.2); this.cu.uCheer.value = Math.max(0, this.cu.uCheer.value - dt * 0.4) ; this.pts.visible = this.cu.uFill.value > 0.01;
    const fl = m && dark() > 0.25 ? 1 : 0; this.flood.forEach((l) => { l.material.opacity += (fl - l.material.opacity) * Math.min(1, dt); }); const fk = this.flood[0].material.opacity; this.pitch.material.emissiveIntensity = 0.62 * fk; this.floodU.value = 0.42 * fk; this.players.forEach((p) => { p.lit = 0.45 * fk; }); if (this.ref) this.ref.lit = 0.45 * fk;
    if (window.TownLife) TownLife.crowd = nearA ? (m === 'on' ? 0.05 + this.cu.uCheer.value * 0.12 : m ? 0.02 : 0) * clamp(1 - Math.hypot(P2.x - A.x, P2.z - A.z) / 220, 0, 1) : 0;
    const playing = m === 'on'; this.players.forEach((p) => { p.hidden = !playing || !nearA; }); if (this.ref) this.ref.hidden = !playing || !nearA; this.ball.visible = playing && nearA;
    if (!playing) { this.goals = [0, 0]; this.clock = 0; } else if (nearA) this.play(dt);
    if ((this._s = (this._s || 0) + dt) > 1 && nearA) { this._s = 0; this.board(m); }
  },
  play(dt) {
    const A = ARENA, b = this.b; this.clock += dt;
    // the nearest player of each side chases the ball; the rest hold their shape, shifted toward play
    let best = [null, null], bd = [1e9, 1e9]; this.players.forEach((p) => { const d = Math.hypot(p.x - b.x, p.z - b.z); if (d < bd[p.team]) { bd[p.team] = d; best[p.team] = p; } });
    this.players.forEach((p) => { const chase = best[p.team] === p, tx = chase ? b.x : p.home[0] + (b.x - A.x) * 0.45, tz = chase ? b.z : p.home[1] + (b.z - A.z) * 0.35, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz), v = d > 0.6 ? Math.min(chase ? 5.6 : 3.6, d * 1.6) : 0; if (d > 0.01) { p.x += dx / d * v * dt; p.z += dz / d * v * dt; p.h = Math.atan2(dx, dz); } p.speed = v;
      if (chase && d < 0.7 && Math.hypot(b.vx, b.vz) < 9) { const goalX = A.x + (p.team ? -31 : 31), aim = Math.atan2(A.z + rnd(-6, 6) - b.z, goalX - b.x), pw = Math.abs(goalX - b.x) < 22 && Math.random() < 0.35 ? 17 : rnd(6, 11); b.vx = Math.cos(aim) * pw + rnd(-2, 2); b.vz = Math.sin(aim) * pw + rnd(-3, 3); } });
    if (this.ref) { const dx = b.x - 6 - this.ref.x, dz = b.z + 8 - this.ref.z, d = Math.hypot(dx, dz); const v = d > 2 ? 3 : 0; if (d > 0.01) { this.ref.x += dx / d * v * dt; this.ref.z += dz / d * v * dt; this.ref.h = Math.atan2(b.x - this.ref.x, b.z - this.ref.z); } this.ref.speed = v; }
    b.x += b.vx * dt; b.z += b.vz * dt; const f = Math.pow(0.55, dt); b.vx *= f; b.vz *= f;
    if (Math.abs(b.z - A.z) > 20) { b.vz = -b.vz * 0.6; b.z = A.z + Math.sign(b.z - A.z) * 20; }
    if (Math.abs(b.x - A.x) > 31) { if (Math.abs(b.z - A.z) < 3.4) { const t = b.x > A.x ? 0 : 1; this.goals[t]++; this.cu.uCheer.value = 1; if (Math.hypot(C.player.x - A.x, C.player.z - A.z) < 90) C.toast('⚽  GOAL! ' + (t ? 'Harbour United' : 'Metro FC') + ' · ' + this.goals[0] + '–' + this.goals[1], 3200); } b.x = A.x; b.z = A.z; b.vx = b.vz = 0; this.players.forEach((p) => { p.x = p.home[0]; p.z = p.home[1]; }); }
    this.ball.position.set(b.x, 0.16 + Math.min(1.2, Math.hypot(b.vx, b.vz) * 0.05), b.z); this.ball.rotation.x += b.vz * dt * 3; this.ball.rotation.z -= b.vx * dt * 3;
  },
  board(m) { const x = this.score.x; x.fillStyle = '#08090c'; x.fillRect(0, 0, 512, 200); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.font = '700 30px system-ui,sans-serif';
    if (m === 'on') { x.fillText('METRO FC', 128, 54); x.fillText('HARBOUR UTD', 384, 54); x.font = '800 84px monospace'; x.fillStyle = '#ffd34a'; x.fillText(this.goals[0] + ' – ' + this.goals[1], 256, 128); x.font = '600 28px monospace'; x.fillStyle = '#9aa3ad'; x.fillText(Math.min(90, Math.floor(this.clock / 80 * 90)) + '′', 256, 182); }
    else { x.fillText('METRO ARENA', 256, 60); x.font = '600 26px system-ui,sans-serif'; x.fillStyle = '#ffd34a'; x.fillText(m === 'fill' ? 'Kick-off soon · welcome!' : 'Next match: 7:30 pm', 256, 120); x.fillStyle = '#9aa3ad'; x.fillText('Weekends 3 pm · Every evening 7:30 pm', 256, 162); }
    this.score.tex.needsUpdate = true; },
};

/* ── Metro General Hospital, the fire station, the police station ── */
function civic() {
  const pt = new Parts(), win = (x, y, z, w, h, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), FAC); m.position.set(x, y, z); m.rotation.y = ry; C.scene.add(m); };
  const FAC = new THREE.MeshStandardMaterial({ map: TX.windowsW, roughness: 0.5, metalness: 0.1 }); TX.windowsW.wrapS = TX.windowsW.wrapT = THREE.RepeatWrapping;
  // hospital: a tall ward block, a low glazed entrance wing, the A&E canopy, a helipad
  const hx0 = 63, hx1 = 104, hz0 = -734, hz1 = -644;
  const ward = new THREE.Mesh(new THREE.BoxGeometry(hx1 - hx0, 24, 52), [FAC, FAC, LB.std({ vertexColors: false, color: 0xd8d6d0 }), FAC, FAC, FAC].map((m) => m)); ward.position.set((hx0 + hx1) / 2, 12, hz0 + 26); C.scene.add(ward); ward.castShadow = true;
  ward.material.forEach((m) => { if (m.map) { m.map = TX.windowsW.clone(); m.map.needsUpdate = true; m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; m.map.repeat.set(10, 6); } });
  pt.box((hx0 + hx1) / 2, 0, hz0 + 70, hx1 - hx0, 8, 36, 0xe9e7e2).box((hx0 + hx1) / 2, 8, hz0 + 70, hx1 - hx0 + 0.4, 0.5, 36.4, 0x9aa0a6);
  pt.box(72, 0, hz1 + 2, 0.4, 4.4, 0.4, 0x9aa0a6).box(88, 0, hz1 + 2, 0.4, 4.4, 0.4, 0x9aa0a6).box(80, 4.4, hz1 - 2, 18, 0.35, 9, 0xe9e7e2);
  pt.cyl((hx0 + hx1) / 2, 24, hz0 + 26, 9, 9, 0.4, 0x3a3d42, 32);
  pt.mesh(LB.envMat(LB.std({ roughness: 0.6 })));
  // the entrance wing: a band of windows round it, a blue line along the top
  { const gw = (w, h, x, z, ry, n) => { const m = FAC.clone(); m.map = TX.windowsW.clone(); m.map.needsUpdate = true; m.map.repeat.set(n, 1.5); const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.position.set(x, 4.0, z); q.rotation.y = ry; C.scene.add(q); }; gw(33, 5.6, hx0 - 0.03, hz0 + 70.4, -PI / 2, 7); gw(33, 5.6, hx1 + 0.03, hz0 + 70.4, PI / 2, 7); gw(7.4, 5.6, hx0 + 4.4, hz1 + 0.03, 0, 2);
    const bl = new Parts(); bl.box((hx0 + hx1) / 2, 7.5, hz0 + 70, hx1 - hx0 + 0.24, 0.42, 36.24, 0x1d4fa0).box((hx0 + hx1) / 2, 0, hz0 + 70, hx1 - hx0 + 0.3, 0.5, 36.3, 0x8a9096); bl.mesh(LB.std({ roughness: 0.6 })); }
  const atrium = new THREE.Mesh(new THREE.PlaneGeometry(16, 7), new THREE.MeshStandardMaterial({ color: 0x9ec0d0, metalness: 0.5, roughness: 0.08, transparent: true, opacity: 0.8 })); atrium.position.set(96, 3.6, hz1 + 0.02); C.scene.add(atrium);
  const hs = sign(['METRO GENERAL HOSPITAL'], { w: 1024, h: 128, bg: '#ffffff', fg: '#1d4fa0', size: 70, weight: 800 }, 18, 2.2); hs.position.set((hx0 + hx1) / 2, 6.4, hz1 + 0.05); C.scene.add(hs);
  const ae = sign(['🚑  A&E · EMERGENCY'], { w: 1024, h: 128, bg: '#c8201e', size: 70, weight: 800 }, 8, 1.0); ae.position.set(80, 5.0, hz1 + 2.6); C.scene.add(ae);
  const H = new THREE.Mesh(new THREE.CircleGeometry(7.5, 32), new THREE.MeshStandardMaterial({ map: cvTex(256, 256, (g) => { g.fillStyle = '#3a3d42'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#f2d21a'; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 110, 0, 7); g.stroke(); g.fillStyle = '#fff'; g.font = '800 150px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', 128, 136); }) })); H.rotation.x = -PI / 2; H.position.set((hx0 + hx1) / 2, 24.45, hz0 + 26); C.scene.add(H);
  const cross = sign(['✚'], { w: 128, h: 128, bg: '#ffffff', fg: '#c8201e', size: 110 }, 3, 3); cross.position.set(hx0 - 0.05, 18, hz0 + 26); cross.rotation.y = -PI / 2; C.scene.add(cross);
  col(hx0, hz0, hx1, hz0 + 52); col(hx0, hz0 + 52, hx1, hz1); col(71.6, hz1 + 1.6, 72.4, hz1 + 2.4); col(87.6, hz1 + 1.6, 88.4, hz1 + 2.4);
  // fire station: red brick, three bays onto East Street, a drill tower
  const fx0 = 82, fx1 = 105, fz0 = -608, fz1 = -572, brick = new THREE.MeshStandardMaterial({ map: TX.brickR.clone(), roughness: 0.9 }); brick.map.needsUpdate = true; brick.map.wrapS = brick.map.wrapT = THREE.RepeatWrapping; brick.map.repeat.set(6, 3);
  const fs = new THREE.Mesh(new THREE.BoxGeometry(fx1 - fx0, 9, fz1 - fz0), brick); fs.position.set((fx0 + fx1) / 2, 4.5, (fz0 + fz1) / 2); fs.castShadow = true; C.scene.add(fs);
  const tw = new THREE.Mesh(new THREE.BoxGeometry(4, 18, 4), brick); tw.position.set(fx1 - 2.5, 9, fz0 + 2.5); C.scene.add(tw);
  const fp = new Parts(); fp.box((fx0 + fx1) / 2, 9, (fz0 + fz1) / 2, fx1 - fx0 + 0.4, 0.5, fz1 - fz0 + 0.4, 0xe8e4da).box(fx0 - 0.1, 5.6, (fz0 + fz1) / 2, 0.3, 0.4, fz1 - fz0, 0xe8e4da); fp.mesh(LB.std({ roughness: 0.6 }));
  this.bays = []; [-598, -590, -582].forEach((z) => { const d = new THREE.Mesh(new THREE.PlaneGeometry(5, 4.8), new THREE.MeshStandardMaterial({ map: cvTex(128, 128, (g) => { g.fillStyle = '#d8dadc'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 16; i++) { g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, i * 8, 128, 2); } }), metalness: 0.4, roughness: 0.4 })); d.position.set(fx0 - 0.03, 2.4, z); d.rotation.y = -PI / 2; C.scene.add(d); const fr = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.2), new THREE.MeshBasicMaterial({ color: 0x0c0c0e })); fr.position.set(fx0 - 0.02, 2.6, z); fr.rotation.y = -PI / 2; C.scene.add(fr); this.bays.push({ d, z }); });
  const fsg = sign(['FIRE STATION'], { w: 1024, h: 128, bg: '#b01818', size: 84, weight: 800 }, 12, 1.3); fsg.position.set(fx0 - 0.08, 7.3, (fz0 + fz1) / 2); fsg.rotation.y = -PI / 2; C.scene.add(fsg);
  col(fx0, fz0, fx1, fz1);
  // police: a crisp three-storey block with a blue band and lamp, a carport on East Street
  const px0 = 90, px1 = 105, pz0 = -566, pz1 = -527, pm = [FAC, FAC, LB.std({ vertexColors: false, color: 0xd8d6d0 }), FAC, FAC, FAC];
  const ps = new THREE.Mesh(new THREE.BoxGeometry(px1 - px0, 12, pz1 - pz0), pm.map((m) => { if (!m.map) return m; const c = m.clone(); c.map = TX.windowsW.clone(); c.map.needsUpdate = true; c.map.wrapS = c.map.wrapT = THREE.RepeatWrapping; c.map.repeat.set(4, 3); return c; })); ps.position.set((px0 + px1) / 2, 6, (pz0 + pz1) / 2); ps.castShadow = true; C.scene.add(ps);
  const pp = new Parts(); pp.box(px0 - 0.1, 8.6, (pz0 + pz1) / 2, 0.3, 1.0, pz1 - pz0, 0x1a3fa0).box(85.5, 3.2, -546, 9, 0.3, 8, 0x55595f); [[81.6, -549.6], [81.6, -542.4]].forEach(([x, z]) => pp.box(x, 0, z, 0.25, 3.2, 0.25, 0x55595f)); pp.box(px0 - 0.6, 9.2, -540, 0.5, 0.5, 0.5, 0x1a3fa0); pp.mesh(LB.std({ roughness: 0.5 }));
  const lamp = glow(0x3060ff, 1.6, 0.9); lamp.position.set(px0 - 0.9, 9.5, -540); C.scene.add(lamp); this.blue = lamp;
  const psg = sign(['POLICE'], { w: 512, h: 128, bg: '#1a3fa0', size: 90, weight: 800 }, 6, 1.3); psg.position.set(px0 - 0.08, 10.8, (pz0 + pz1) / 2); psg.rotation.y = -PI / 2; C.scene.add(psg);
  col(px0, pz0, px1, pz1); col(81.4, -549.8, 81.8, -549.4); col(81.4, -542.6, 81.8, -542.2);
  TELE('🏥  Metro General Hospital', 80, -626, PI);
}
function civicStep(dt, now) {
  const E = window.TownLife && TownLife.Emerg; if (!E || !this.bays) return; const u = E.units.find((q) => q.k === 'fire'); if (!u) return;
  const open = (u.state !== 'home' && Math.hypot(u.car.x - 92, u.car.z + 590) < 30) || (u.state === 'home' && now > u.next - 4000) ? 1 : 0;
  this.bays.forEach((b) => { const want = b.z === -590 ? open : 0; b.d.scale.y += (Math.max(0.04, 1 - want) - b.d.scale.y) * Math.min(1, dt * 2); b.d.position.y = 4.8 - 2.4 * b.d.scale.y; });
  if (this.blue) this.blue.material.opacity = 0.5 + 0.4 * Math.sin(now / 400);
}

/* ── Northside Park: lawns, a boating pond, a bandstand, joggers and cyclists ── */
const PARK = { x0: 12, x1: 62, z0: -606, z1: -528, px: 37, pz: -575, rx: 12, rz: 16 };
const Park = {
  build() {
    const K2 = PARK, T = C.scene;
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(K2.x1 - K2.x0, K2.z1 - K2.z0), new THREE.MeshStandardMaterial({ map: TX.grass, roughness: 0.95 })); lawn.rotation.x = -PI / 2; lawn.position.set((K2.x0 + K2.x1) / 2, 0.05, (K2.z0 + K2.z1) / 2); lawn.receiveShadow = true; T.add(lawn);
    // a gravel loop round the pond, and paths to the corners
    const path = new THREE.Mesh(new THREE.RingGeometry(1, 1.085, 72), new THREE.MeshStandardMaterial({ color: 0xb4a88e, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 })); path.rotation.x = -PI / 2; path.scale.set(K2.rx + 6, K2.rz + 6, 1); path.position.set(K2.px, 0.07, K2.pz); T.add(path);
    // the pond, with a stone edge
    const water = new THREE.Mesh(new THREE.CircleGeometry(1, 64), LB.envMat(new THREE.MeshStandardMaterial({ color: 0x23423f, roughness: 0.1, metalness: 0.12, envMapIntensity: 0.7 }))); water.rotation.x = -PI / 2; water.scale.set(K2.rx, K2.rz, 1); water.position.set(K2.px, 0.12, K2.pz); T.add(water); this.water = water;
    const ell = (rx, rz, path2) => { const s2 = path2 || new THREE.Shape(); for (let i = 0; i <= 72; i++) { const a = i / 72 * PI * 2; i ? s2.lineTo(Math.cos(a) * rx, Math.sin(a) * rz) : s2.moveTo(Math.cos(a) * rx, Math.sin(a) * rz); } return s2; };
    const rs = ell(K2.rx + 0.55, K2.rz + 0.55); rs.holes.push(ell(K2.rx - 0.05, K2.rz - 0.05, new THREE.Path())); const rg2 = new THREE.ExtrudeGeometry(rs, { depth: 0.28, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1, curveSegments: 4 }); rg2.rotateX(-PI / 2);
    const rim = new THREE.Mesh(rg2, LB.std({ vertexColors: false, color: 0xa39a8c, roughness: 0.92 })); rim.position.set(K2.px, 0, K2.pz); rim.receiveShadow = true; T.add(rim);
    // a jetty, rowing boats, ducks
    const jp = new Parts(); jp.box(K2.px + K2.rx + 0.4, 0.15, K2.pz, 3.4, 0.12, 1.6, 0x8a6a4a); for (let i = 0; i < 3; i++) jp.cyl(K2.px + K2.rx - 0.8 + i * 1.2, 0, K2.pz + 0.75, 0.06, 0.06, 0.4, 0x5a4030, 6); jp.mesh(LB.std({ roughness: 0.85 }));
    const boatGeo = (() => { const s = new THREE.Shape(); s.moveTo(0, 1.6); s.quadraticCurveTo(0.65, 0.6, 0.6, -1.2); s.lineTo(-0.6, -1.2); s.quadraticCurveTo(-0.65, 0.6, 0, 1.6); const g = new THREE.ExtrudeGeometry(s, { depth: 0.38, bevelEnabled: false }); g.rotateX(-PI / 2); return g; })();
    this.boats = []; const bc = [0x2a5a8a, 0xc8302a, 0x3f6f4f, 0xe8e2d0];
    for (let i = 0; i < 4; i++) { const g = new THREE.Group(), hull = new THREE.Mesh(boatGeo, LB.envMat(LB.std({ vertexColors: false, color: bc[i], roughness: 0.4 }))); g.add(hull); const seat = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 0.3), LB.std({ vertexColors: false, color: 0x8a6a4a })); seat.position.set(0, 0.3, 0); g.add(seat); [-1, 1].forEach((s) => { const oar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 2, 5), LB.std({ vertexColors: false, color: 0x8a6a4a })); oar.rotation.z = PI / 2 - s * 0.25; oar.position.set(s * 0.95, 0.35, 0); g.add(oar); g.userData['oar' + s] = oar; });
      g.position.set(K2.px + Math.cos(i * 1.6) * 6, 0.12, K2.pz + Math.sin(i * 1.6) * 9); T.add(g); const rower = i === 0 ? null : LB.People.add({ x: g.position.x, z: g.position.z, y: 0.12, sit: true, sitY: 0.3, noUmb: true }); this.boats.push({ g, a: i * 1.6, k: 0.5 + i * 0.13, rower, home: i === 0 }); }
    this.boats[0].g.position.set(K2.px + K2.rx - 1.2, 0.12, K2.pz + 2.2); this.boats[0].g.rotation.y = PI;
    this.ducks = new THREE.InstancedMesh(LB.merge([[new THREE.SphereGeometry(0.16, 8, 6), 0x6a5a3a, 0, 0.1, 0, 0, 0, 0, 1, 0.7, 1.4], [new THREE.SphereGeometry(0.08, 8, 6), 0x2a5a2a, 0, 0.22, 0.18]]), LB.std({ roughness: 0.8 }), 7); T.add(this.ducks);
    // the bandstand
    const bs = new Parts(), bx = 22, bz = -540; bs.cyl(bx, 0, bz, 4.2, 4.4, 0.8, 0xe8e4da, 8); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + PI / 8; bs.cyl(bx + Math.cos(a) * 3.8, 0.8, bz + Math.sin(a) * 3.8, 0.09, 0.09, 3, 0x2f5a3a, 8); } bs.add(new THREE.ConeGeometry(4.8, 1.8, 8), 0x2f5a3a, bx, 4.7, bz, 0, PI / 8, 0).cyl(bx, 5.6, bz, 0.08, 0.02, 0.8, 0xd8c08a, 6);
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + PI / 8, a2 = (i + 1) / 8 * PI * 2 + PI / 8; if (i === 1) continue; bs.box(bx + Math.cos((a + a2) / 2) * 3.8, 0.8, bz + Math.sin((a + a2) / 2) * 3.8, 2.9, 0.06, 0.05, 0x2f5a3a, -(a + a2) / 2 + PI / 2).box(bx + Math.cos((a + a2) / 2) * 3.8, 1.75, bz + Math.sin((a + a2) / 2) * 3.8, 2.9, 0.05, 0.05, 0x2f5a3a, -(a + a2) / 2 + PI / 2); }
    bs.mesh(LB.envMat(LB.std({ roughness: 0.6 }))); this.band = { x: bx, z: bz, ps: [] }; for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2; const p = LB.People.add({ x: bx + Math.cos(a) * 1.6, z: bz + Math.sin(a) * 1.6, y: 0.8, h: Math.atan2(-Math.cos(a), -Math.sin(a)), sit: true, sitY: 0.05, hidden: true, cols: { shirt: 0x7a1a24, pants: 0x1a1a1c } }); if (p) this.band.ps.push(p); }
    // trees, benches, lamps along the paths
    seed = 404; const tr = new Parts(), bn = new Parts(); for (let i = 0; i < 26; i++) { let x, z; do { x = RR(K2.x0 + 2, K2.x1 - 2); z = RR(K2.z0 + 2, K2.z1 - 2); } while (((x - K2.px) / (K2.rx + 8)) ** 2 + ((z - K2.pz) / (K2.rz + 8)) ** 2 < 1 || Math.hypot(x - bx, z - bz) < 7); const h = RR(6, 9.5); treeParts(tr, x, z, h); col(x - 0.3, z - 0.3, x + 0.3, z + 0.3, { soft: true }); }
    tr.mesh(LB.std({ roughness: 0.9 }));
    this.benches = []; for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2 + 0.2, x = K2.px + Math.cos(a) * (K2.rx + 8.6), z = K2.pz + Math.sin(a) * (K2.rz + 8.6), h = Math.atan2(K2.px - x, K2.pz - z); bn.box(x, 0.45, z, 1.6, 0.06, 0.45, 0x8a6a4a, h).box(x - Math.sin(h) * 0.22, 0.5, z - Math.cos(h) * 0.22, 1.6, 0.45, 0.05, 0x8a6a4a, h); this.benches.push({ x, z, h, y: 0 }); }
    bn.mesh(LB.std({ roughness: 0.8 }));
    // joggers and cyclists on the loop
    this.runners = []; for (let i = 0; i < 6; i++) { const p = LB.People.add({ x: K2.px, z: K2.pz, h: 0, run: i < 4, dress: i % 2 === 1, noUmb: true, cols: i < 4 ? { shirt: RP([0xe8562a, 0x2aa198, 0xf2f2f2, 0x1d4fa0]), pants: 0x1a1a1c } : null }); if (p) { p.k = i * 1.05; p.v = i < 4 ? rnd(2.6, 3.2) : 4.6; p.bike = i >= 4; this.runners.push(p); } }
    const bike = LB.merge([[new THREE.TorusGeometry(0.33, 0.03, 6, 18), 0x1a1a1a, 0, 0.35, 0.55, 0, PI / 2, 0], [new THREE.TorusGeometry(0.33, 0.03, 6, 18), 0x1a1a1a, 0, 0.35, -0.5, 0, PI / 2, 0], [new THREE.BoxGeometry(0.05, 0.05, 1.0), 0xc8302a, 0, 0.62, 0, 0.25], [new THREE.BoxGeometry(0.05, 0.5, 0.05), 0xc8302a, 0, 0.55, -0.2, 0.3], [new THREE.BoxGeometry(0.22, 0.05, 0.1), 0x1a1a1a, 0, 0.84, -0.25], [new THREE.BoxGeometry(0.5, 0.04, 0.04), 0x2a2a2a, 0, 1.0, 0.5]]);
    this.bikes = new THREE.InstancedMesh(bike, LB.std({ metalness: 0.5, roughness: 0.4 }), 2); this.bikes.frustumCulled = false; T.add(this.bikes);
    TELE('🌳  Northside Park', K2.px, K2.z1 + 2, PI);
  },
  // walking on the water is not allowed: you are nudged back to the bank
  keepOut() { const K2 = PARK, P2 = C.player; if (C.ride) return; const dx = (P2.x - K2.px) / (K2.rx + 0.5), dz = (P2.z - K2.pz) / (K2.rz + 0.5), d = Math.hypot(dx, dz); if (d < 1 && d > 0.001) { P2.x = K2.px + dx / d * (K2.rx + 0.5); P2.z = K2.pz + dz / d * (K2.rz + 0.5); } },
  step(dt, now) {
    const K2 = PARK, t = now / 1000, h = hour(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    this.keepOut();
    this.boats.forEach((b, i) => { if (b.home) { if (!b.mine) { b.g.position.y = 0.12 + Math.sin(t * 1.2) * 0.02; } return; } b.a += dt * 0.05 * b.k; const x = K2.px + Math.cos(b.a) * (K2.rx - 3.4) * (0.6 + 0.3 * Math.sin(b.a * 0.7 + i)), z = K2.pz + Math.sin(b.a) * (K2.rz - 3.6) * (0.6 + 0.3 * Math.cos(b.a * 0.5 + i)); const hd = Math.atan2(x - b.g.position.x, z - b.g.position.z); b.g.position.set(x, 0.12 + Math.sin(t * 1.5 + i) * 0.02, z); b.g.rotation.y = hd; [-1, 1].forEach((s) => { b.g.userData['oar' + s].rotation.x = Math.sin(t * 2.4 + i) * 0.5; }); if (b.rower) { b.rower.x = x; b.rower.z = z; b.rower.h = hd + PI; b.rower.y = 0.12; } });
    for (let i = 0; i < 7; i++) { const a = t * 0.07 + i * 0.9, x = K2.px + Math.cos(a) * (K2.rx - 1.6 - (i % 3)), z = K2.pz + Math.sin(a * 1.1) * (K2.rz - 2 - (i % 4)); this.ducks.setMatrixAt(i, M.compose(v.set(x, 0.12, z), q.setFromEuler(e.set(0, a + PI / 2, 0)), one)); } this.ducks.instanceMatrix.needsUpdate = true;
    const out = h > 6 && h < 21.5 && LB.wet() < 0.5; let bi = 0;
    this.runners.forEach((p) => { p.hidden = !out; if (!out) return; p.k += dt * p.v / (K2.rx + 6 + K2.rz + 6) * 2; const rx = K2.rx + 6.3 + (p.bike ? 0.5 : 0), rz = K2.rz + 6.3 + (p.bike ? 0.5 : 0), x = K2.px + Math.cos(p.k) * rx, z = K2.pz + Math.sin(p.k) * rz, hd = Math.atan2(-Math.sin(p.k) * rx, Math.cos(p.k) * rz); p.x = x; p.z = z; p.h = hd; p.speed = p.v;
      if (p.bike) { p.sit = true; p.sitY = 0.62; p.speed = 0; this.bikes.setMatrixAt(bi++, M.compose(v.set(x, 0, z), q.setFromEuler(e.set(0, hd, 0)), one)); } });
    this.bikes.count = bi; this.bikes.instanceMatrix.needsUpdate = true;
    const play = h >= 17 && h < 20.5 && LB.wet() < 0.4; this.band.ps.forEach((p) => { p.hidden = !play; }); 
    if (play && Math.hypot(C.player.x - this.band.x, C.player.z - this.band.z) < 40 && (this._n = (this._n || 0) - dt) < 0) { this._n = 0.42; const sc = [392, 440, 494, 523, 587, 659, 587, 523]; this._i = ((this._i || 0) + 1) % 32; const f = sc[[0, 2, 4, 2, 5, 4, 2, 0, 1, 3, 5, 3, 6, 5, 3, 1][this._i % 16]]; LB.Snd.tone(f, 0.38, 0.025, 'triangle'); if (this._i % 4 === 0) LB.Snd.tone(f / 2, 0.8, 0.02, 'sine'); }
  },
  candidate() {
    const P2 = C.player, b = this.boats[0]; if (C.ride) return null;
    if (Math.hypot(P2.x - (PARK.px + PARK.rx + 1.2), P2.z - PARK.pz) < 2.4 && !b.mine) return { label: '🚣  Take a rowing boat out on the pond', run: () => this.row() };
    for (const s of this.benches) if (Math.hypot(P2.x - s.x, P2.z - s.z) < 1.2) return { label: '🪑  Sit on the bench', run: () => C.kitSit(s) };
    return null;
  },
  row() {
    const b = this.boats[0], K2 = PARK, self = this; let sp = 0, hd = b.g.rotation.y; b.mine = true;
    C.startRide({ sitting: true, noJoyExit: true, boat: true, exitLabel: '🚶  Step onto the jetty', canExit: () => Math.hypot(b.g.position.x - (K2.px + K2.rx - 1.2), b.g.position.z - (K2.pz + 2.2)) < 3,
      start() { C.toast('🚣  ↑ row · ← → turn. Come back to the jetty to get out', 3600); },
      step(dt, mx, my) { dt = Math.min(dt, 0.05); sp += (my * 1.8 - sp) * Math.min(1, dt * 1.2); hd -= mx * 0.9 * dt; let x = b.g.position.x + Math.sin(hd) * sp * dt, z = b.g.position.z + Math.cos(hd) * sp * dt; const ex = (x - K2.px) / (K2.rx - 1.4), ez = (z - K2.pz) / (K2.rz - 1.4), d = Math.hypot(ex, ez); if (d > 1) { x = K2.px + ex / d * (K2.rx - 1.4); z = K2.pz + ez / d * (K2.rz - 1.4); sp *= 0.5; }
        const t = performance.now() / 1000; b.g.position.set(x, 0.12 + Math.sin(t * 1.4) * 0.02, z); b.g.rotation.y = hd; [-1, 1].forEach((s) => { b.g.userData['oar' + s].rotation.x = Math.sin(t * 3) * 0.6 * Math.min(1, Math.abs(sp)); }); C.player.x = x; C.player.z = z; C.player.y = 0.42; C.player.heading = hd; C.player.fl = 0; },
      exit() { b.mine = false; b.g.position.set(K2.px + K2.rx - 1.2, 0.12, K2.pz + 2.2); b.g.rotation.y = PI; C.player.x = K2.px + K2.rx + 1.4; C.player.z = K2.pz; C.player.y = 0; } });
  },
};

/* ── the Night Market in Market Square ── */
const MKT = { x0: -62, x1: -12, z0: -606, z1: -536 };
const FOODS = ['🍜 a bowl of ramen', '🌮 two street tacos', '🥟 steamed dumplings', '🍢 yakitori skewers', '🧇 a warm waffle', '🥤 fresh lemonade', '🍡 mochi', '🌯 a falafel wrap'];
const Market = {
  build() {
    const T = C.scene, pt = new Parts(), K2 = MKT, cx = (K2.x0 + K2.x1) / 2;
    const sq = new THREE.Mesh(new THREE.PlaneGeometry(K2.x1 - K2.x0 + 4, K2.z1 - K2.z0 + 12), new THREE.MeshStandardMaterial({ map: TX.pave, roughness: 0.8 })); sq.rotation.x = -PI / 2; sq.position.set(cx, 0.04, (K2.z0 + K2.z1) / 2 + 4); sq.receiveShadow = true; T.add(sq);
    this.stalls = []; const cols2 = [['#c8302a', '#f2ead8'], ['#1d4fa0', '#f2ead8'], ['#2f6a3a', '#f2ead8'], ['#e8a020', '#3a2a20']];
    const awn = cols2.map((c) => new THREE.MeshStandardMaterial({ map: cvTex(128, 64, (g) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? c[0] : c[1]; g.fillRect(i * 16, 0, 16, 64); } }), roughness: 0.8, side: THREE.DoubleSide }));
    for (let row = 0; row < 2; row++) for (let i = 0; i < 7; i++) {
      const x = cx + (row ? 6.5 : -6.5), z = K2.z0 + 6 + i * 9.4, f = row ? -1 : 1;   // stalls face the central aisle
      pt.box(x, 0, z, 2.4, 1.0, 3.6, 0x6a4a30).box(x + f * 0.1, 1.0, z, 2.5, 0.06, 3.7, 0x3a2a20); [[-1.2, -1.75], [1.2, -1.75], [-1.2, 1.75], [1.2, 1.75]].forEach(([a, b]) => pt.box(x + a, 0, z + b, 0.08, 2.7, 0.08, 0x2a2a2c));
      for (let k = 0; k < 8; k++) pt.box(x + f * 0.5 + (k % 2) * 0.3 * -f, 1.06, z - 1.4 + Math.floor(k / 2) * 0.9, 0.5, 0.18, 0.6, pick([0xd23a2a, 0xf2b81a, 0xe8e0c8, 0x8a4a2a, 0x3aa04a]));
      const a = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.0), awn[(row * 7 + i) % 4]); a.position.set(x + f * 0.25, 2.85, z); a.rotation.set(-PI / 2 + 0.25 * -f, 0, 0); a.rotation.order = 'YXZ'; a.rotation.y = PI / 2; a.rotation.x = -PI / 2 + f * 0.25; T.add(a);
      col(x - 1.25, z - 1.85, x + 1.25, z + 1.85); const v = LB.People.add({ x: x - f * 0.6, z, h: f > 0 ? PI / 2 : -PI / 2, hidden: true, dress: R() < 0.5, lit: 0 }); this.stalls.push({ x: x + f * 1.9, z, v });
    }
    pt.mesh(LB.std({ roughness: 0.7 }));
    // festoon lights zig-zagging over the aisle
    const pts2 = []; for (let i = 0; i < 8; i++) { const z0 = K2.z0 + 2 + i * 8.8, z1 = z0 + 8.8; for (let k = 0; k <= 20; k++) { const t = k / 20, x = lerp(cx - 5.2, cx + 5.2, i % 2 ? 1 - t : t), z = lerp(z0, z1, t), sag = Math.sin(t * PI) * 0.9; pts2.push(x, 4.2 - sag, z); } }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts2, 3)); this.bulbs = new THREE.Points(lg, new THREE.PointsMaterial({ color: 0xffd28a, size: 0.55, map: LB.GLOW, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); T.add(this.bulbs);
    const wire = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0x222222 })); T.add(wire);
    const nm = sign(['🏮  NIGHT MARKET · from 5 pm'], { w: 1024, h: 140, bg: '#2a1a14', fg: '#ffd28a', size: 70, font: 'Georgia, serif' }, 9, 1.2); nm.position.set(cx, 4.6, K2.z1 + 1.5); T.add(nm); const pp = new Parts(); pp.box(cx - 4.6, 0, K2.z1 + 1.5, 0.15, 5.2, 0.15, 0x2a2a2c).box(cx + 4.6, 0, K2.z1 + 1.5, 0.15, 5.2, 0.15, 0x2a2a2c); pp.mesh(LB.std());
    // evening crowds browsing
    this.crowd = []; for (let i = 0; i < (MOBILE ? 20 : 34); i++) { const p = LB.People.add({ x: cx + RR(-3.5, 3.5), z: RR(K2.z0 + 3, K2.z1 - 3), h: 0, hidden: true, dress: R() < 0.5 }); if (p) { p.tx = p.x; p.tz = p.z; p.wait = R() * 4; this.crowd.push(p); } }
    TELE('🏮  Night Market', cx, K2.z1 + 4, PI);
  },
  step(dt) {
    const h = hour(), on = h >= 17 || h < 0.5, n = dark(); this.bulbs.material.opacity = on ? 0.35 + 0.65 * n : 0; this.bulbs.visible = on;
    this.stalls.forEach((s) => { s.v.hidden = !on; }); const K2 = MKT, cx = (K2.x0 + K2.x1) / 2;
    this.crowd.forEach((p) => { p.hidden = !on; if (!on) return; if (p.wait > 0) { p.wait -= dt; p.speed = 0; return; } const dx = p.tx - p.x, dz = p.tz - p.z, d = Math.hypot(dx, dz); if (d < 0.3) { p.wait = rnd(1, 6); const s = pick(this.stalls); p.tx = s.x + rnd(-0.4, 0.4); p.tz = s.z + rnd(-1, 1); p.h = Math.atan2(cx - p.x, 0) ; return; } const v = 1.0; p.x += dx / d * v * dt; p.z += dz / d * v * dt; p.h = Math.atan2(dx, dz); p.speed = v; });
    if (window.TownLife) TownLife.murmur = on && Math.hypot(C.player.x - cx, C.player.z - (K2.z0 + K2.z1) / 2) < 60 ? 0.035 : 0;
  },
  candidate() { const P2 = C.player, h = hour(); if (!(h >= 17 || h < 0.5)) return null; for (const s of this.stalls) if (Math.hypot(P2.x - s.x, P2.z - s.z) < 1.8) return { label: '🍢  Get some street food', run: () => { const f = pick(FOODS); C.toast('😋  You got ' + f + '. Delicious', 3000); try { C.floatHearts(new THREE.Vector3(P2.x, 2, P2.z), 3, 0.5); } catch (e) {} } }; return null; },
};

/* ── the Arena car park ── */
function carPark() {
  const x0 = -98, x1 = -60, z0 = -734, z1 = -636, T = C.scene;
  const lot = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshStandardMaterial({ map: cvTex(512, 1024, (g, w, h) => { noiseFill(g, w, h, '#3d3f42', 0.1, 20000); g.strokeStyle = 'rgba(240,240,235,.85)'; g.lineWidth = 3; const sx = w / (x1 - x0), sz = h / (z1 - z0); [[x0 + 2, x0 + 7.2], [x0 + 17, x0 + 22.2], [x1 - 22.2, x1 - 17], [x1 - 7.2, x1 - 2]].forEach(([a, b]) => { for (let z = 4; z < z1 - z0 - 4; z += 2.7) { g.beginPath(); g.moveTo((a - x0) * sx, z * sz); g.lineTo((b - x0) * sx, z * sz); g.stroke(); } }); }), roughness: 0.85 })); lot.rotation.x = -PI / 2; lot.position.set((x0 + x1) / 2, 0.05, (z0 + z1) / 2); lot.receiveShadow = true; T.add(lot);
  if (TM.BAYS) { [[x0 + 4.6, PI / 2], [x0 + 19.6, -PI / 2], [x1 - 19.6, PI / 2], [x1 - 4.6, -PI / 2]].forEach(([x, h]) => { for (let z = z0 + 5.35; z < z1 - 4; z += 2.7) TM.BAYS.push({ x, z, h, street: 'the Arena car park', taken: false }); }); }
  // a few cars already parked, a pay machine, the sign
  seed = 77; const geo = TM.carShape ? TM.carShape('car') : null; if (geo) { const bays = TM.BAYS.filter((b) => b.street === 'the Arena car park'), n = Math.floor(bays.length * 0.3), im = new THREE.InstancedMesh(geo, LB.envMat((window.TownCraft && TownCraft.paint ? TownCraft.paint : (q) => q)(LB.std({ metalness: 0.55, roughness: 0.3 }))), n), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), c = new THREE.Color(); for (let i = 0; i < n; i++) { const b = bays[Math.floor(R() * bays.length)]; if (b.taken) continue; b.taken = true; im.setMatrixAt(i, M.compose(v.set(b.x, 0.02, b.z), q.setFromEuler(e.set(0, b.h, 0)), one)); im.setColorAt(i, c.set(RP([0xf2f2f0, 0x16181c, 0x9ea3a8, 0x6e1a20, 0x1f3556, 0x4b555e]))); col(b.x - 2.4, b.z - 1, b.x + 2.4, b.z + 1); } im.castShadow = true; T.add(im); if (window.TownPerf && TownPerf.thin) TownPerf.thin(im); }
  const ps = sign(['🅿️  Arena car park · free after 6 pm'], { w: 1024, h: 128, bg: '#1d4fa0', size: 60 }, 7, 0.9); ps.position.set(-79, 3.4, z1 - 0.2); ps.rotation.y = 0; T.add(ps); const pp = new Parts(); pp.box(-82.6, 0, z1 - 0.3, 0.12, 3.9, 0.12, 0x55595f).box(-75.4, 0, z1 - 0.3, 0.12, 3.9, 0.12, 0x55595f).box(-66, 0, z1 - 2, 0.6, 1.5, 0.5, 0x2a2d31); pp.mesh(LB.std());
  (window.TownMap && (TownMap.labels = TownMap.labels || [])).push(['🅿 Arena car park', -79, -686]);
}

/* ── house numbers on the city's buildings: odd on one side of each street, even on the other ── */
function houseNumbers() {
  const atlas = cvTex(1024, 1024, (g) => { for (let n = 0; n < 100; n++) { const x = (n % 10) * 102.4, y = Math.floor(n / 10) * 102.4; g.fillStyle = '#1d3e72'; g.fillRect(x + 6, y + 22, 90, 58); g.strokeStyle = '#e8e4da'; g.lineWidth = 4; g.strokeRect(x + 10, y + 26, 82, 50); g.fillStyle = '#fff'; g.font = '700 40px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n + 1), x + 51, y + 52); } });
  const pt = new Parts(), MP = TM.MAP, plate = (n, x, z, ry) => { n = clamp(n, 1, 100) - 1; const g = new THREE.PlaneGeometry(0.42, 0.27), uv = g.attributes.uv, cx = (n % 10) / 10, cy = 1 - (Math.floor(n / 10) + 1) / 10; for (let i = 0; i < uv.count; i++) uv.setXY(i, cx + (0.06 + uv.getX(i) * 0.88) / 10, cy + (0.22 + uv.getY(i) * 0.56) / 10); pt.add(g, 0xffffff, x, 2.6, z, 0, ry, 0); };
  const B2 = MP.SOLIDS.filter((b) => b.top > 6 && b.x2 - b.x1 > 6 && b.z2 - b.z1 > 6);
  MP.STREETS_Z.forEach(([a, b]) => { const n1 = B2.filter((q) => Math.abs(q.z2 - a) < 7).sort((p, q) => p.x1 - q.x1), s1 = B2.filter((q) => Math.abs(q.z1 - b) < 7).sort((p, q) => p.x1 - q.x1);
    n1.forEach((q, i) => plate(1 + i * 2, (q.x1 + q.x2) / 2 + 2.2, q.z2 + 0.03, 0)); s1.forEach((q, i) => plate(2 + i * 2, (q.x1 + q.x2) / 2 + 2.2, q.z1 - 0.03, PI)); });
  MP.STREETS_X.forEach(([a, b]) => { const w1 = B2.filter((q) => Math.abs(q.x2 - a) < 7).sort((p, q) => q.z1 - p.z1), e1 = B2.filter((q) => Math.abs(q.x1 - b) < 7).sort((p, q) => q.z1 - p.z1);
    w1.forEach((q, i) => plate(1 + i * 2, q.x2 + 0.03, (q.z1 + q.z2) / 2 - 2.2, PI / 2)); e1.forEach((q, i) => plate(2 + i * 2, q.x1 - 0.03, (q.z1 + q.z2) / 2 - 2.2, -PI / 2)); });
  const m = pt.mesh(new THREE.MeshStandardMaterial({ map: atlas, roughness: 0.5, transparent: true, alphaTest: 0.05, polygonOffset: true, polygonOffsetFactor: -2 })); if (m) { m.castShadow = false; m.receiveShadow = false; }
}

/* ── the shopping streets get proper street-level life too ── */
function TELE(label, x, z, yaw) { try { const TL = C.TELE, at = (() => { let i = -1; TL.forEach((t, j) => { if (t.grp === 'Outside') i = j; }); return i + 1; })(); const t = { id: 'tp_' + label.replace(/\W+/g, '').toLowerCase(), grp: 'Outside', label, x, z, yaw: yaw || 0, fl: 0 }; if (at > 0) TL.splice(at, 0, t); else TL.push(t); } catch (e) {} }

/* ════════════════════ styles ════════════════════ */
function css() { const s = document.createElement('style'); s.textContent = `
.tp-fade{position:fixed;inset:0;z-index:70;background:#0c0c10;color:#fff;display:grid;place-items:center;font:600 18px Quicksand,system-ui,sans-serif;opacity:0;pointer-events:none;transition:opacity .35s ease}
.tp-fade.on{opacity:1;pointer-events:auto}
@media (prefers-reduced-motion: reduce){.tp-fade{transition:none}}`; document.head.append(s); }

/* ════════════════════ start up ════════════════════ */
const PLACES = {};
P.init = async function (api) {
  C = api; THREE = api.THREE; TM = window.TownMetro; K = C.KIT; if (!P.active()) return; LB = TownLife.lib();
  css(); textures();
  const tryB = (n, f) => { try { f(); } catch (e) { console.warn('[places] ' + n, e); } };
  // the map learns the new places
  if (window.TownMap) { TownMap.areas = (TownMap.areas || []).concat([{ x0: PARK.x0, z0: PARK.z0, x1: PARK.x1, z1: PARK.z1, fill: '#9cc283' }, { x0: MKT.x0, z0: MKT.z0, x1: MKT.x1, z1: MKT.z1 + 6, fill: '#d8cdb8' }, { x0: -98, z0: -734, x1: -60, z1: -636, fill: '#8a8d90' }, { x0: -53, z0: -731, x1: 53, z1: -637, fill: '#c9c3b6' }, { x0: -33, z0: -705, x1: 33, z1: -663, fill: '#6fa04e' }, { x0: 63, z0: -734, x1: 104, z1: -644, fill: '#c6bba8' }]); TownMap.labels = (TownMap.labels || []).concat([['🚒 Fire station', 93, -590], ['🚓 Police', 97, -547], ['🫧 Car wash', -90, -538]]); }
  tryB('shops', () => {
    PLACES.cafe = cafe(); PLACES.books = books(); PLACES.shop = market(); PLACES.bistro = bistro(); PLACES.regent = cinema(); PLACES.spire = lobby();
    shopfront({ side: 'W', z: -246, name: 'Harbour Coffee', emoji: '☕', colour: '#1e2a24', awning: ['#1e3a2e', '#e8dcc0'], room: PLACES.cafe });
    shopfront({ side: 'W', z: -322, name: 'Chapter & Verse', emoji: '📚', colour: '#2a2438', awning: ['#3a2f4a', '#e8dcc0'], room: PLACES.books });
    shopfront({ side: 'E', z: -262, name: 'Metro Market', emoji: '🛒', colour: '#c8302a', w: 9, room: PLACES.shop });
    shopfront({ side: 'E', z: -336, name: 'Trattoria Luna', emoji: '🍝', colour: '#3a1e1a', awning: ['#7a1e22', '#f2ead8'], room: PLACES.bistro });
    const cg = shopfront({ side: 'E', z: -412, name: 'The Regent', emoji: '🎬', colour: '#1a1014', w: 9, room: PLACES.regent }); marquee(cg);
    // the Spire's doors face Metro Avenue
    const S = TM.MAP.spire(), sx = S.x + S.podium[0] / 2, g = new THREE.Group(); g.position.set(sx + 0.05, 0, S.z); g.rotation.y = PI / 2; C.scene.add(g);
    const fp = new Parts(); fp.box(0, 0, 0.1, 8.6, 0.3, 0.4, 0x2a2a2e).box(-4.2, 0, 0.2, 0.3, 5.6, 0.4, 0x2a2a2e).box(4.2, 0, 0.2, 0.3, 5.6, 0.4, 0x2a2a2e).box(0, 5.3, 1.6, 9.6, 0.3, 3.4, 0x2a2a2e); fp.mesh(LB.envMat(LB.std({ metalness: 0.6, roughness: 0.3 })), g);
    const dg = new THREE.Mesh(new THREE.PlaneGeometry(8, 5), new THREE.MeshStandardMaterial({ color: 0x9ec0d0, transparent: true, opacity: 0.65, roughness: 0.05, metalness: 0.4 })); dg.position.set(0, 2.6, 0.12); g.add(dg);
    const ss = sign(['METRO SPIRE · Sky Deck 246 m'], { w: 1024, h: 128, bg: '#2a2a2e', fg: '#d8c08a', size: 64, font: 'Georgia, serif' }, 8, 1); ss.position.set(0, 4.6, 0.3); g.add(ss);
    PLACES.spire.out = [sx + 2.4, S.z, PI / 2]; ENTRANCES.push({ x: sx + 1.8, z: S.z, r: 3, label: '🏙  Go into the Metro Spire', run: () => fadeGo('', () => Inside.enter(PLACES.spire)) });
    if (window.TownMap) (TownMap.extraPlaces = TownMap.extraPlaces || []).push({ name: '🏙 Metro Spire · Sky Deck', x: sx + 2, z: S.z });
  });
  tryB('high', () => High.init());
  tryB('metro', () => Metro.init());
  tryB('arena', () => Arena.build()); tryB('civic', () => civic.call(PLACES)); tryB('park', () => Park.build()); tryB('market', () => Market.build()); tryB('carpark', () => carPark()); tryB('numbers', () => houseNumbers());
  // ground you can stand on: cinema rows, the metro platform, office and deck floors, arena tiers, the bandstand
  const og = TownLife.extraGround; TownLife.extraGround = (x, z) => { const h = High.ground(x, z); if (h != null) return h; const cr = Inside.cur; if (cr && cr.ground) { const g = cr.ground(x, z); if (g != null) return g; } if (Math.abs(z - ARENA.z) < 50 && Math.abs(x - ARENA.x) < 56) { const a = Arena.ground(x, z); if (a != null) return a; } if (Math.hypot(x - 22, z + 540) < 4.3) return 0.8; return og ? og(x, z) : null; };
  // the castle's own little things: doors to walk through and buttons to press
  C.candidateHooks.push(() => {
    if (C.ride) return null; const P2 = C.player;
    const cr = Inside.cur; if (cr) { if (cr.talk && Math.hypot(P2.x - (cr.IX + cr.talk.x), P2.z - (cr.IZ + cr.talk.z)) < 2.2) return { label: cr.talk.label, run: cr.talk.run };
      if (cr === PLACES.spire) for (const [x, w] of cr.lifts) if (Math.hypot(P2.x - (cr.IX + x), P2.z - (cr.IZ - 6.6)) < 1.8) return { label: w === 'deck' ? '🛗  Lift to the Sky Deck · 246 m' : '🛗  Lift to the offices · 28th floor', run: () => High.go(w) };
      if (cr === Metro.room) return Metro.candidate(); return null; }
    if (High.mode === 'office') { if (Math.hypot(P2.x - (High.c[0] + 4.6), P2.z - (High.c[1] - 1.6)) < 1.3) return { label: '🛗  Lift down to the lobby', run: () => High.go('lobby') }; if (Math.hypot(P2.x - (High.c[0] + 4.6), P2.z - (High.c[1] + 1.6)) < 1.3) return { label: '🛗  Lift up to the Sky Deck', run: () => High.go('deck') }; return null; }
    if (High.mode === 'deck') { if (Math.hypot(P2.x - (High.c[0] + 9.2), P2.z - High.c[1]) < 2.2) return { label: '🛗  Lift down to the lobby', run: () => High.go('lobby') }; for (let i = 0; i < High.scopes.length; i++) { const s = High.scopes[i]; if (Math.hypot(P2.x - (High.c[0] + s[0]), P2.z - (High.c[1] + s[1])) < 1.5) return { label: '🔭  Look through the telescope', run: () => High.telescope(i) }; } for (const s of High.deckSeats) if (Math.hypot(P2.x - s.x, P2.z - s.z) < 1.1) return { label: '🪑  Sit and take in the view', run: () => C.kitSit(s) }; return null; }
    if (!P2.out || K.inShop) return null;
    for (const e of ENTRANCES) if (Math.hypot(P2.x - e.x, P2.z - e.z) < e.r) return { label: e.label, run: e.run };
    const a = Arena.ground(P2.x, P2.z); if (a != null && a > 1) { const A = ARENA; return { label: '🪑  Sit in the stands', run: () => C.kitSit({ x: P2.x, z: P2.z, h: Math.atan2(A.x - P2.x, A.z - P2.z), y: a }) }; }
    return Park.candidate() || Market.candidate();
  });
  C.menuExtras.push(() => (C.player.out && !K.inShop ? { label: '🚇  Find the underground metro', run: () => Metro.finder() } : null));
  C.frameHooks.push((dt, now) => {
    dt = Math.min(dt || 0.016, 0.1); now = now || performance.now(); const st = (n, f) => { try { f(); } catch (e) { if (!P['_e' + n]) { P['_e' + n] = 1; console.warn('[places] ' + n, e); } } };
    st('inside', () => Inside.step()); st('high', () => { High.tick(); High.step(); }); st('metro', () => Metro.step(dt));
    const cr = Inside.cur; if (cr && cr.tick) st('room', () => cr.tick(dt));
    if (C.player.out && !K.inShop) { st('arena', () => Arena.step(dt, now)); st('civic', () => civicStep.call(PLACES, dt, now)); st('park', () => Park.step(dt, now)); st('market', () => Market.step(dt)); }
    if ((P._sg = (P._sg || 0) + dt) > 2) { P._sg = 0; const k = dark() > 0.3 ? 0.9 : 0; P.signs.forEach((m) => { m.emissiveIntensity = k; }); st('mglow', () => Metro.nightGlow()); }
  });
  window.__places = P; P._dev = { Inside, High, Metro, Arena, Park, Market, PLACES, ENTRANCES };
};
// the cinema's marquee: a lit canopy of chasing bulbs and the film's name
function marquee(g) {
  const pt = new Parts(); pt.box(0, 3.9, 1.3, 9.6, 1.4, 2.4, 0x1a1014).box(0, 3.85, 1.3, 9.8, 0.12, 2.6, 0xb8924a); pt.mesh(LB.envMat(LB.std({ metalness: 0.5, roughness: 0.4 })), g);
  const t = sign(['NOW SHOWING · OUR LITTLE UNIVERSE · 7 & 9 PM'], { w: 1024, h: 120, bg: '#f6efe0', fg: '#1a1014', size: 52, weight: 800 }, 9.2, 0.9); t.position.set(0, 4.6, 2.52); g.add(t);
  const n = 44, pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const u = i / (n - 1); pos[i * 3] = -4.7 + u * 9.4; pos[i * 3 + 1] = i % 2 ? 4.0 : 5.2; pos[i * 3 + 2] = 2.56; }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); const m = new THREE.PointsMaterial({ color: 0xffd890, size: 0.32, map: LB.GLOW, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }); const pts = new THREE.Points(bg, m); g.add(pts);
  C.frameHooks.push(() => { const k = Math.floor(performance.now() / 160) % 3; m.opacity = 0.6 + 0.4 * (k === 0 ? 1 : 0.5); m.size = 0.28 + 0.06 * k; });
}
})();
