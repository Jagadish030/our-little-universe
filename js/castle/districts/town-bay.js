/* ════════════════════════════════════════════════════════════════════════
   TOWN BAY — Bayside, a quay of reclaimed land in the sea beside the beach,
   joined to Southside Avenue by a causeway.

   • Bayside Zoo: a savanna with giraffes and zebras, elephants, lions,
     penguins, flamingos, bears, wolves, deer and a petting farm, behind
     low walls and glass; feed the animals, read about them.
   • The Aquarium, with a walk-through tunnel under sharks, rays and turtles.
   • The sports centre (gym and bowling), an outdoor lido you can swim in,
     basketball and tennis you can play, an ice rink that opens in winter.
   • Bayside Links: a driving range and a putting green.
   • The boardwalk: hoopla, a helter-skelter, ice cream and candy floss, and
     a long pier out to sea for fishing.

   It needs TownSouth (its building kit); with Graphics Off nothing is built.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
'use strict';
const TB = window.TownBay = {};
let C, THREE, LB, PL, S;
const PI = Math.PI, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t;
let seed = 777; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), RR = (a, b) => a + R() * (b - a), RP = (a) => a[Math.floor(R() * a.length)];
const active = () => !!(window.TownSouth && TownSouth.active && TownSouth.active());
TB.active = active;
const Y = 1.2;                                            // the deck stands 1.2 m above the sea
const BAY = { x0: -330, x1: -118, z0: 108, z1: 400 };    // the quay
const PIER = { x0: -164, x1: -156, z0: 398, z1: 520 };
const AVE = 141, HR = -200;                               // the avenue comes across the causeway; Harbourside Road runs north–south
TB.BAY = BAY;
const ZOO = { x0: -326, x1: -210, z0: 114, z1: 300 };
const ENCL = [];
const BIRDS = [];
let G, BC;                                                // world-level group, and the deck-level group (at y = 1.2)
const near = (x, z, r) => Math.hypot(C.player.x - x, C.player.z - z) < r;
const camNear = (x, z, r) => Math.hypot(C.camera.position.x - x, C.camera.position.z - z) < r;

/* ── the deck: a concrete slab with a rock-armoured sea wall, railings round the edge ── */
function deck() {
  const sm = new THREE.MeshStandardMaterial({ map: S.skinTex('#8f8a80', 0.1, 256, 256), roughness: 0.95 }), none = new THREE.MeshBasicMaterial({ visible: false });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(BAY.x1 - BAY.x0, 5.2, BAY.z1 - BAY.z0), [sm, sm, none, none, sm, sm]);
  slab.position.set((BAY.x0 + BAY.x1) / 2, Y - 2.6, (BAY.z0 + BAY.z1) / 2); slab.receiveShadow = true; G.add(slab);
  const shp = new THREE.Shape(); shp.moveTo(BAY.x0, -BAY.z0); shp.lineTo(BAY.x1, -BAY.z0); shp.lineTo(BAY.x1, -BAY.z1); shp.lineTo(BAY.x0, -BAY.z1); shp.closePath(); const LH = LIDO_HOLE, hole = new THREE.Path(); hole.moveTo(LH.x0, -LH.z0); hole.lineTo(LH.x0, -LH.z1); hole.lineTo(LH.x1, -LH.z1); hole.lineTo(LH.x1, -LH.z0); hole.closePath(); shp.holes.push(hole);
  const tg = new THREE.ShapeGeometry(shp); { const p = tg.attributes.position, uv = tg.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 6, p.getY(i) / 6); }
  const top = new THREE.Mesh(tg, new THREE.MeshStandardMaterial({ map: (() => { const t = S.cvTex(256, 256, (g, w, h) => { PL.noiseFill(g, w, h, '#b8b2a6', 0.07, 5000); g.strokeStyle = 'rgba(80,76,70,.35)'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })(), roughness: 0.9 }));
  top.rotation.x = -PI / 2; top.position.set(0, Y + 0.005, 0); top.receiveShadow = true; G.add(top);
  // rock armour along the sea edges
  const rocks = [], rk = (x, z) => rocks.push([x, z, RR(1.1, 2.0), R() * 6, R() * 6]);
  for (let x = BAY.x0 - 1; x < BAY.x1; x += 2.2) { if (Math.abs(x + 200) > 10.5) rk(x, BAY.z0 - 1.4); rk(x + 1.1, BAY.z1 + 1.4); }
  for (let z = BAY.z0; z < BAY.z1; z += 2.2) { if (Math.abs(z - 364) > 4.2) rk(BAY.x0 - 1.4, z); if (z > 200 || z < 128) rk(BAY.x1 + 1.4, z + 1.1); }
  const im = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x77736c, roughness: 1, flatShading: true }), rocks.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  rocks.forEach(([x, z, s, a, b], i) => { M.compose(new THREE.Vector3(x, -0.4, z), q.setFromEuler(e.set(a, b, 0)), new THREE.Vector3(s, s * 0.8, s)); im.setMatrixAt(i, M); }); im.instanceMatrix.needsUpdate = true; im.receiveShadow = true; G.add(im);
  // a steel railing round the edge, with gaps for the causeway and the pier
  const u = new PL.Parts(), rail = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az); if (L < 0.5) return; const ry = Math.atan2(bx - ax, bz - az); u.add(new THREE.CylinderGeometry(0.04, 0.04, L, 6).rotateX(PI / 2), 0xd8dade, (ax + bx) / 2, 1.1, (az + bz) / 2, 0, ry, 0); u.add(new THREE.CylinderGeometry(0.025, 0.025, L, 6).rotateX(PI / 2), 0xd8dade, (ax + bx) / 2, 0.55, (az + bz) / 2, 0, ry, 0); for (let k = 0; k <= L; k += 2.5) u.cyl(ax + (bx - ax) * k / L, 0, az + (bz - az) * k / L, 0.04, 0.05, 1.12, 0xd8dade, 6); S.col(Math.min(ax, bx) - 0.15, Math.min(az, bz) - 0.15, Math.max(ax, bx) + 0.15, Math.max(az, bz) + 0.15, { edge: true }); };
  const e2 = 0.5; rail(BAY.x0 + e2, BAY.z0 + e2, -209.2, BAY.z0 + e2); rail(-190.8, BAY.z0 + e2, BAY.x1 - e2, BAY.z0 + e2);   /* the gap: the causeway to Harbour Works */ rail(BAY.x0 + e2, BAY.z0 + e2, BAY.x0 + e2, 361.2); rail(BAY.x0 + e2, 366.8, BAY.x0 + e2, BAY.z1 - e2);   /* the gap: the dive jetty */
  rail(BAY.x0 + e2, BAY.z1 - e2, PIER.x0, BAY.z1 - e2); rail(PIER.x1, BAY.z1 - e2, BAY.x1 - e2, BAY.z1 - e2);
  rail(BAY.x1 - e2, BAY.z0 + e2, BAY.x1 - e2, AVE - 9.4); rail(BAY.x1 - e2, AVE + 9.4, BAY.x1 - e2, BAY.z1 - e2);
  u.mesh(env(S.std({ metalness: 0.6, roughness: 0.3 })), BC);
  S.DECKS.push({ x0: BAY.x0, x1: BAY.x1, z0: BAY.z0, z1: BAY.z1, y: () => Y }, { x0: -118.5, x1: -103, z0: AVE - 9.4, z1: AVE + 9.4, y: (x) => Y * clamp((-103 - x) / 15, 0, 1) });
  // the causeway: a sloped slab from the beach up onto the quay, road and pavements on top
  const cw = new THREE.Mesh(new THREE.BoxGeometry(15, 1, 18.8), new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 0.95 })); cw.position.set(-110.5, 0, AVE); cw.rotation.z = -Math.atan2(Y, 15); cw.position.y = Y / 2 - 0.55; G.add(cw);
  S.road(G, [[-103, AVE, 0], [-118.5, AVE, Y]], 12, { noLamps: true, noMap: true });
  S.road(BC, [[-118.5, AVE], [HR, AVE]], 12, { double: true });
  S.road(BC, [[HR, 112], [HR, AVE], [HR, 392]], 12, {});
  if (window.TownMap) (TownMap.extraRoads = TownMap.extraRoads || []).push({ pts: [[-104, AVE], [-118.5, AVE]], w: 12 });
}
const env = (m) => LB.envMat(m);

/* ── the zoo ── */
function acacia(pt, x, z, h) {
  if (window.TownLook && TownLook.on) { for (let k = 0; k < 6; k++) R(); (pt.t = pt.t || []).push({ k: 'acacia', x, z, h: h * 1.02 }); return; } pt.add(new THREE.CylinderGeometry(0.16, 0.28, h * 0.7, 7), 0x5a4232, x, h * 0.35, z, 0.08, 0, -0.06); for (let k = 0; k < 4; k++) { const a = k / 4 * PI * 2 + R(); pt.add(new THREE.CylinderGeometry(0.06, 0.1, h * 0.35, 5), 0x5a4232, x + Math.cos(a) * 0.5, h * 0.72, z + Math.sin(a) * 0.5, Math.sin(a) * 0.7, 0, -Math.cos(a) * 0.7); } const cg = PL.blob(1, R() * 9); cg.scale(h * 0.62, h * 0.14, h * 0.55); pt.add(cg, RP([0x4a6a2a, 0x557530, 0x3f5f26]), x, h * 0.88, z); }
function rock(pt, x, z, s, c) {   // a weathered boulder: broad lumps, then ledges, then grain
  const g = new THREE.IcosahedronGeometry(1, 7), p = g.attributes.position, nn = g.attributes.normal, v = new THREE.Vector3(), a = x * 1.7 + z, e = 0.02, H = (q) => { const l = Math.sin(q.x * 2.3 + a) * Math.sin(q.y * 2.9 + a * 1.3) * Math.sin(q.z * 2.1 - a), m = Math.sin(q.x * 6.1 + q.y * 3 + a) * Math.sin(q.z * 5.3 - q.y * 4), st = Math.abs(Math.sin((q.y + q.x * 0.25 + l * 0.2) * 7)); return 1 + 0.3 * l + 0.07 * m - 0.07 * st * st + 0.018 * Math.sin(q.x * 23 + a) * Math.sin(q.y * 27) * Math.sin(q.z * 21); }, at = (q) => q.clone().normalize().multiplyScalar(H(q.clone().normalize()) * s).multiply(new THREE.Vector3(1.1, 0.72, 0.95));
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); const t = new THREE.Vector3(v.y, v.z, -v.x).cross(v).normalize(), b = v.clone().cross(t), q = at(v), n = at(v.clone().addScaledVector(t, e)).sub(q).cross(at(v.clone().addScaledVector(b, e)).sub(q)).normalize(); if (n.dot(v) < 0) n.negate(); p.setXYZ(i, q.x, q.y, q.z); nn.setXYZ(i, n.x, n.y, n.z); }
  pt.add(g, c || 0x8a8070, x, s * 0.28, z, 0, 0, 0);
}
function water(g, x0, z0, x1, z1, y, round) {
  const geo = round ? new THREE.CircleGeometry(1, 40) : new THREE.PlaneGeometry(1, 1), m = new THREE.Mesh(geo, env(new THREE.MeshStandardMaterial({ color: 0x3a6a72, metalness: 0.3, roughness: 0.06, transparent: true, opacity: 0.92 })));
  m.rotation.x = -PI / 2; m.scale.set(round ? (x1 - x0) / 2 : x1 - x0, round ? (z1 - z0) / 2 : z1 - z0, 1); m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); g.add(m); return m;
}
function ground(g, x0, z0, x1, z1, colr, v) { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshStandardMaterial({ map: S.skinTex(colr, v || 0.14, 128, 128), roughness: 1 })); m.material.map.wrapS = m.material.map.wrapT = THREE.RepeatWrapping; m.material.map.repeat.set((x1 - x0) / 12, (z1 - z0) / 12); m.rotation.x = -PI / 2; m.position.set((x0 + x1) / 2, 0.03, (z0 + z1) / 2); m.receiveShadow = true; g.add(m); return m; }
// an enclosure: its own ground, a low stone wall with glass above, a sign with a fact; animals live inside
function enclosure(o) {
  (TB.ENC = TB.ENC || []).push(o);
  const g = BC, u = new PL.Parts(), { x0, x1, z0, z1 } = o; ground(g, x0, z0, x1, z1, o.ground || '#8a9a5a');
  const glass = new THREE.MeshStandardMaterial({ color: 0xcfe4ee, transparent: true, opacity: 0.2, roughness: 0.05, metalness: 0.3, side: THREE.DoubleSide, depthWrite: false });
  const side = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az), ry = Math.atan2(bx - ax, bz - az); u.add(new THREE.BoxGeometry(0.45, 0.9, L), 0x9a9286, (ax + bx) / 2, 0.45, (az + bz) / 2, 0, ry, 0); if (o.glass !== false) { const gm = new THREE.Mesh(new THREE.PlaneGeometry(L, 1.3), glass); gm.position.set((ax + bx) / 2, 1.55, (az + bz) / 2); gm.rotation.y = ry + PI / 2; g.add(gm); for (let k = 0; k <= L; k += 2.4) u.box(ax + (bx - ax) * k / L, 0.9, az + (bz - az) * k / L, 0.06, 1.3, 0.06, 0x3a3e44); } else u.add(new THREE.BoxGeometry(0.08, 0.08, L), 0x5a4a3a, (ax + bx) / 2, 1.3, (az + bz) / 2, 0, ry, 0); S.col(Math.min(ax, bx) - 0.25, Math.min(az, bz) - 0.25, Math.max(ax, bx) + 0.25, Math.max(az, bz) + 0.25); };
  side(x0, z0, x1, z0); side(x0, z1, x1, z1); side(x0, z0, x0, z1); side(x1, z0, x1, z1);
  (o.rocks || []).forEach(([x, z, s]) => rock(u, x, z, s, o.rockCol)); (o.trees || []).forEach(([x, z, h]) => (o.acacia ? acacia(u, x, z, h) : PL.treeParts(u, x, z, h)));
  (o.pools || []).forEach((p) => { water(g, p[0], p[1], p[2], p[3], 0.06, p[4]); });
  u.mesh(LB.std ? env(S.std({ roughness: 0.85 })) : S.MAT.v, g);
  const sx = o.signAt ? o.signAt[0] : (x0 + x1) / 2, sz = o.signAt ? o.signAt[1] : z1 + 0.6, sp = new PL.Parts(); sp.box(sx, 0, sz, 0.08, 1.2, 0.08, 0x3a3e44); sp.mesh(S.MAT.v, g);
  const sg = PL.sign([o.emoji + '  ' + o.name, o.fact], { w: 1024, h: 230, bg: '#24382a', size: 64, small: 0.5, fg: '#f2efe4' }, 2.6, 0.58); sg.position.set(sx, 1.6, sz + 0.05); sg.rotation.y = o.signRy || 0; g.add(sg);
  const e = { name: o.name, emoji: o.emoji, fact: o.fact, x0, x1, z0, z1, animals: [], feed: o.feed || '🥕' }; ENCL.push(e); return e;
}
function zoo() {
  const Z = ZOO, g = BC;
  // paths through the zoo, and lawn everywhere else
  S.lawn(g, Z.x0, Z.z0, Z.x1, Z.z1, 0.02);
  const paths = [[[-211, 167], [-234, 167]], [[-212, 174], [-326, 174]], [[-234, 167], [-234, 296]], [[-276, 174], [-276, 296]], [[-212, 244], [-326, 244]], [[-212, 296], [-326, 296]]];
  paths.forEach((pp) => S.strip(g, pp[0][0], pp[0][1], pp[1][0], pp[1][1], 4, PL.TX.pave, 0.04, 2, Math.hypot(pp[1][0] - pp[0][0], pp[1][1] - pp[0][1]) / 4));
  // the gate on Harbourside Road
  const u = new PL.Parts(); [[-210.6, 162.5], [-210.6, 171.5]].forEach(([x, z]) => u.box(x, 0, z, 1.4, 6.2, 1.4, 0x6a5a4a)); u.box(-210.6, 6.2, 167, 1.6, 1.3, 11, 0x4a3a2e); u.mesh(S.MAT.v, g);
  const gs = PL.sign(['🦒  BAYSIDE ZOO'], { w: 1024, h: 150, bg: '#2a4a2a', fg: '#f4e8c8', size: 86 }, 8.5, 1.25); gs.position.set(-209.75, 6.85, 167); gs.rotation.y = PI / 2; g.add(gs);
  S.col(-211.4, Z.z0, -209.8, 161.8); S.col(-211.4, 172.2, -209.8, Z.z1); S.col(Z.x0, Z.z1 - 0.4, Z.x1, Z.z1 + 0.4); S.col(Z.x0, Z.z0 - 0.4, Z.x1, Z.z0 + 0.4); S.col(Z.x0 - 0.4, Z.z0, Z.x0 + 0.4, Z.z1);
  { const hp = new PL.Parts(); for (let z = Z.z0; z < Z.z1; z += 1.2) if (z < 161.5 || z > 172.5) hp.box(-210.6, 0, z, 0.9, 1.6, 1.25, 0x3a5a2a); for (let x = Z.x0; x < Z.x1; x += 1.2) { hp.box(x, 0, Z.z1, 1.25, 1.6, 0.9, 0x3a5a2a); hp.box(x, 0, Z.z0, 1.25, 1.6, 0.9, 0x3a5a2a); } for (let z = Z.z0; z < Z.z1; z += 1.2) hp.box(Z.x0, 0, z, 0.9, 1.6, 1.25, 0x3a5a2a); hp.mesh(S.MAT.vm, g); }
  // the enclosures
  const sav = enclosure({ name: 'African Savanna', emoji: '🦒', fact: 'A giraffe\'s tongue is about 50 cm long — and dark, so it doesn\'t sunburn.', x0: -322, x1: -238, z0: 118, z1: 156, ground: '#b8a46a', acacia: true, trees: [[-300, 128, 7.5], [-262, 146, 8], [-312, 150, 6.5], [-248, 124, 7]], rocks: [[-286, 150, 1.6], [-252, 136, 1.2]], pools: [[-282, 124, -268, 134, true]], signAt: [-280, 157.4], signRy: PI });
  const ele = enclosure({ name: 'Elephants', emoji: '🐘', fact: 'Elephants greet each other by twining trunks, a bit like a hug.', x0: -322, x1: -282, z0: 178, z1: 240, ground: '#a8946a', rocks: [[-316, 232, 2.2], [-292, 182, 1.6]], trees: [[-300, 230, 9]], pools: [[-318, 196, -300, 214, true]], signAt: [-302, 176.6], signRy: PI });
  const lion = enclosure({ name: 'Lions', emoji: '🦁', fact: 'A lion\'s roar can be heard 8 km away. They sleep up to 20 hours a day.', x0: -272, x1: -238, z0: 178, z1: 210, ground: '#b8a070', rocks: [[-262, 196, 3.2], [-248, 186, 2], [-266, 184, 1.4]], acacia: true, trees: [[-244, 204, 6.5]], signAt: [-255, 176.6], signRy: PI });
  const peng = enclosure({ name: 'Penguins', emoji: '🐧', fact: 'Penguins can drink sea water: a gland above their eyes filters out the salt.', x0: -272, x1: -248, z0: 214, z1: 240, ground: '#e8ecee', rockCol: 0xdfe6ea, rocks: [[-252, 236, 1.8], [-268, 218, 1.4]], pools: [[-270, 222, -256, 236]], signAt: [-260, 241.4] });
  const flam = enclosure({ name: 'Flamingos', emoji: '🦩', fact: 'Flamingos are pink because of the shrimp and algae they eat.', x0: -230, x1: -212, z0: 214, z1: 240, ground: '#9ab06a', pools: [[-228, 218, -216, 236, true]], signAt: [-221, 241.4] });
  const bear = enclosure({ name: 'Brown Bears', emoji: '🐻', fact: 'A bear\'s sense of smell is about 2,000 times better than ours.', x0: -322, x1: -282, z0: 248, z1: 292, ground: '#7a8a4a', rocks: [[-316, 286, 2.6], [-290, 254, 1.8]], trees: [[-312, 256, 10], [-296, 284, 11], [-318, 272, 9]], pools: [[-306, 262, -292, 276, true]], signAt: [-302, 246.6], signRy: PI, glass: true });
  const wolf = enclosure({ name: 'Grey Wolves', emoji: '🐺', fact: 'Wolves howl to find each other — a howl carries for kilometres.', x0: -272, x1: -240, z0: 248, z1: 292, ground: '#6a7a42', trees: [[-266, 256, 11], [-250, 270, 12], [-262, 286, 10], [-246, 252, 9]], rocks: [[-256, 262, 1.6]], signAt: [-256, 246.6], signRy: PI });
  const deer = enclosure({ name: 'Deer Meadow', emoji: '🦌', fact: 'A stag grows a whole new set of antlers every year.', x0: -232, x1: -212, z0: 248, z1: 292, ground: '#8aa45a', trees: [[-226, 284, 9]], signAt: [-222, 246.6], signRy: PI, glass: false });
  const farm = enclosure({ name: 'Petting Farm', emoji: '🦙', fact: 'Alpacas hum when they are content — come and say hello.', x0: -232, x1: -212, z0: 178, z1: 208, ground: '#b8a878', signAt: [-222, 176.6], signRy: PI, glass: false });
  // the penguins' rocks are snow-white and their pool is cold; the bears get a den
  const den = new PL.Parts(); den.add(new THREE.SphereGeometry(4, 16, 10, 0, PI * 2, 0, PI / 2), 0x6a6050, -314, 0, 284); den.mesh(S.MAT.v, g);
  return { sav, ele, lion, peng, flam, bear, wolf, deer, farm };
}
async function zooAnimals(E) {
  const add = (enc, kind, n, o) => { for (let k = 0; k < n; k++) { const a = S.makeExotic(kind); a.enc = { x1: enc.x0 + 1, x2: enc.x1 - 1, z1: enc.z0 + 1, z2: enc.z1 - 1 }; a.base = Y; a.g.position.set(RR(enc.x0 + 3, enc.x1 - 3), Y, RR(enc.z0 + 3, enc.z1 - 3)); a.g.rotation.y = R() * 6; Object.assign(a, o || {}); G.add(a.g); enc.animals.push(a); ZA.push(a); } };
  add(E.sav, 'giraffe', 3); add(E.sav, 'zebra', 5); add(E.ele, 'elephant', 3); add(E.lion, 'lion', 1); add(E.lion, 'lioness', 2); add(E.bear, 'bear', 2);
  add(E.peng, 'penguin', 9, { pool: { x1: -270, x2: -256, z1: 222, z2: 236, y: Y + 0.06 } }); add(E.flam, 'flamingo', 9);
  E.peng.animals.forEach((a) => { if (R() < 0.5) a.g.position.set(RR(-269, -257), Y, RR(223, 235)); });
  const kit = (enc, kind, n, h) => { if (!C.KIT.anim[kind]) return; if (!C.KIT_ANIM[kind]) { const bb = new THREE.Box3().setFromObject(C.KIT.anim[kind].scene); C.KIT_ANIM[kind] = [bb.max.y - bb.min.y || 3, h, 1.3]; } for (let k = 0; k < n; k++) { const a = C.makeKitAnimal(kind); a.enc = { x1: enc.x0 + 1, x2: enc.x1 - 1, z1: enc.z0 + 1, z2: enc.z1 - 1 }; a.g.position.set(RR(enc.x0 + 2, enc.x1 - 2), Y, RR(enc.z0 + 2, enc.z1 - 2)); G.add(a.g); enc.animals.push(a); ZA.push(a); } };
  kit(E.wolf, 'wolf', 4, 0.85); kit(E.deer, 'deer', 3, 1.7); kit(E.deer, 'stag', 1, 2.0); kit(E.farm, 'alpaca', 3, 1.8); kit(E.farm, 'donkey', 2, 1.4);
}
const ZA = [];
const LIDO_HOLE = { x0: -154, x1: -129, z0: 158, z1: 172 };

/* ── the Aquarium: a long glass-fronted hall on the avenue ── */
const AQ = {};
function aquarium() {
  const b = S.building(BC, { x: -163, z: 121, w: 60, d: 18, h: 9, ry: 0, fac: { wall: '#e6ecef', floors: 2, bays: 14, winW: 3.2, winH: 3.0, glassTop: '#7fb2c8', glassBot: '#1f4a5e', cornice: '#ffffff', warm: false }, door: false, steps: false, canopy: false });
  // a curved glass entrance like a breaking wave, and the name in big letters
  const wave = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 12, 32, 1, true, -PI / 2, PI), env(new THREE.MeshStandardMaterial({ color: 0x9fc8d8, metalness: 0.6, roughness: 0.08, transparent: true, opacity: 0.55, side: THREE.DoubleSide })));
  wave.rotation.z = PI / 2; wave.position.set(-163, 0, 130); wave.scale.set(1, 1, 0.5); BC.add(wave);
  const fr = new PL.Parts(); for (let k = 0; k <= 6; k++) { const a = -PI / 2 + k / 6 * PI; fr.add(new THREE.TorusGeometry(6, 0.06, 6, 24, PI).rotateY(PI / 2), 0x3a4a54, -163 - 6 + k * 2, 0, 130); } fr.mesh(env(S.std({ metalness: 0.7, roughness: 0.3 })), BC);
  S.col(-169.5, 129.8, -156.5, 133.2, { top: 7 });
  const sg = PL.sign(['🐠  BAYSIDE AQUARIUM'], { w: 1024, h: 140, bg: '#0f3a52', fg: '#e8f6ff', size: 84 }, 16, 2.2); sg.position.set(-163, 7.4, 130.08); BC.add(sg);
  AQ.door = [-163, 134.2];
}

/* ── sports: the centre, an outdoor lido, basketball, tennis, an ice rink, golf ── */
const SP = {};
function court(x0, z0, x1, z1, colr, lines) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshStandardMaterial({ map: S.cvTex(512, 512 * (z1 - z0) / (x1 - x0) | 0, (g, W, H) => { PL.noiseFill(g, W, H, colr, 0.05, 6000); g.strokeStyle = '#f4f2ec'; g.lineWidth = 4; lines(g, W, H); }), roughness: 0.8 }));
  m.rotation.x = -PI / 2; m.position.set((x0 + x1) / 2, 0.04, (z0 + z1) / 2); m.receiveShadow = true; BC.add(m); return m;
}
function sports() {
  // the sports centre: gym upstairs, bowling downstairs
  const sc = S.building(BC, { x: -176, z: 167, w: 28, d: 26, h: 10, ry: -PI / 2, fac: { wall: '#b9c6cf', floors: 2, bays: 7, winW: 2.9, winH: 2.7, cornice: '#f2f5f7', band: '#2a6f9a', glassTop: '#8ec0d4', glassBot: '#23506a', warm: false }, sign: '🏋️ Bayside Sports Centre · 🎳 Bowling', signBg: '#1f3a5a' });
  SP.door = sc.door;
  // the lido: a 25 m pool with a beach-entry shallow end, loungers, a lifeguard chair
  const L = SP.lido = { x0: -154, x1: -129, z0: 158, z1: 172, surf: Y - 0.1 };
  S.paving(BC, -158, 150, -124, 158, 0.05); S.paving(BC, -158, 172, -124, 184, 0.05); S.paving(BC, -158, 158, -154, 172, 0.05); S.paving(BC, -129, 158, -124, 172, 0.05);
  const pool = new THREE.Mesh(new THREE.BoxGeometry(L.x1 - L.x0, 2.2, L.z1 - L.z0), [0, 1, 2, 3, 4, 5].map(() => new THREE.MeshStandardMaterial({ map: S.cvTex(128, 128, (g, W, H) => { g.fillStyle = '#4ab8d8'; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i <= 8; i++) { g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16, H); g.moveTo(0, i * 16); g.lineTo(W, i * 16); g.stroke(); } }), side: THREE.BackSide, roughness: 0.3 })));
  pool.material.forEach((m) => { m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; m.map.repeat.set(8, 3); }); pool.position.set((L.x0 + L.x1) / 2, -1.0, (L.z0 + L.z1) / 2); BC.add(pool);
  const wm = new THREE.Mesh(new THREE.PlaneGeometry(L.x1 - L.x0, L.z1 - L.z0), env(new THREE.MeshStandardMaterial({ color: 0x3ab0d8, metalness: 0.2, roughness: 0.04, transparent: true, opacity: 0.72 }))); wm.rotation.x = -PI / 2; wm.position.set((L.x0 + L.x1) / 2, -0.1, (L.z0 + L.z1) / 2); BC.add(wm); SP.water = wm;
  // the floor slopes from the beach entry (east end) down to 2 m at the deep end
  const depth = (x) => clamp((L.x1 - x) / 6, 0, 1) * 1.0 + clamp((L.x1 - 6 - x) / 13, 0, 1) * 1.0;
  S.POOLS.push({ x0: L.x0, x1: L.x1, z0: L.z0, z1: L.z1, depth: 1.6, surf: L.surf, floor: (x) => L.surf - Math.max(0.02, depth(x)) });
  window.townWaterAt = ((prev) => (x, z) => { if (x > L.x0 && x < L.x1 && z > L.z0 && z < L.z1) return depth(x); return prev ? prev(x, z) : 0; })(window.townWaterAt);
  const lu = new PL.Parts(); for (let k = 0; k < 8; k++) { const x = -154 + k * 3.2; lu.box(x, 0, 176, 0.8, 0.35, 2.0, 0xf2f2ee).box(x, 0.35, 176.6, 0.8, 0.5, 0.5, 0xf2f2ee, 0, -0.6); lu.cyl(x + 1.2, 0, 178.6, 0.03, 0.03, 2.4, 0xdcdcdc, 6); lu.add(new THREE.ConeGeometry(1.3, 0.5, 10, 1, true), k % 2 ? 0x2a7ab8 : 0xf2f2ee, x + 1.2, 2.4, 178.6); }
  lu.box(-142, 0, 153.5, 0.9, 2.2, 0.9, 0xf2f2ee).box(-142, 2.2, 153.5, 1.0, 0.1, 1.0, 0xc83a2a); lu.mesh(S.MAT.v, BC);
  // basketball: a full court with two hoops
  court(-194, 190, -166, 206, '#c07a4a', (g, W, H) => { g.strokeRect(6, 6, W - 12, H - 12); g.beginPath(); g.moveTo(W / 2, 6); g.lineTo(W / 2, H - 6); g.stroke(); g.beginPath(); g.arc(W / 2, H / 2, H * 0.12, 0, 7); g.stroke(); [0, 1].forEach((s) => { const x = s ? W - 6 : 6, d = s ? -1 : 1; g.strokeRect(s ? W - 6 - W * 0.2 : 6, H * 0.33, W * 0.2, H * 0.34); g.beginPath(); g.arc(x, H / 2, W * 0.24, -PI / 2, PI / 2, s === 1); g.stroke(); }); });
  SP.hoops = []; [[-192.6, 1], [-167.4, -1]].forEach(([x, d]) => { const hp = new PL.Parts(); hp.box(x - d * 1.2, 0, 198, 0.16, 3.4, 0.16, 0x2a2a2e).box(x - d * 0.6, 3.4, 198, 1.2, 0.1, 0.1, 0x2a2a2e).box(x, 2.85, 198, 0.06, 1.05, 1.8, 0xf4f4f4); hp.add(new THREE.TorusGeometry(0.23, 0.02, 6, 20).rotateX(PI / 2), 0xe85a1a, x + d * 0.3, 3.05, 198); hp.mesh(S.MAT.v, BC); SP.hoops.push({ x: x + d * 0.3, y: Y + 3.05, z: 198, d }); S.col(x - d * 1.2 - 0.1, 197.9, x - d * 1.2 + 0.1, 198.1); });
  // tennis: a hard court with a net
  court(-160, 188, -124, 208, '#2f6a52', (g, W, H) => { const sx = W / 36, sz = H / 20, x0 = (W - 23.77 * sx) / 2, z0 = (H - 10.97 * sz) / 2; g.fillStyle = '#3a5a9a'; g.fillRect(x0, z0, 23.77 * sx, 10.97 * sz); g.strokeRect(x0, z0, 23.77 * sx, 10.97 * sz); g.strokeRect(x0, z0 + 1.37 * sz, 23.77 * sx, 8.23 * sz); g.beginPath(); g.moveTo(x0 + 5.49 * sx, z0 + 1.37 * sz); g.lineTo(x0 + 5.49 * sx, z0 + 9.6 * sz); g.moveTo(x0 + 18.28 * sx, z0 + 1.37 * sz); g.lineTo(x0 + 18.28 * sx, z0 + 9.6 * sz); g.moveTo(x0 + 5.49 * sx, H / 2); g.lineTo(x0 + 18.28 * sx, H / 2); g.stroke(); });
  { const n = new PL.Parts(); n.box(-142, 0, 191.9, 0.08, 1.07, 0.08, 0x2a2a2e).box(-142, 0, 204.1, 0.08, 1.07, 0.08, 0x2a2a2e).box(-142, 0.98, 198, 0.03, 0.08, 12.2, 0xf4f4f4); n.mesh(S.MAT.v, BC); const net = new THREE.Mesh(new THREE.PlaneGeometry(12.2, 0.92), new THREE.MeshStandardMaterial({ map: S.cvTex(256, 32, (g, W, H) => { g.strokeStyle = '#222'; for (let i = 0; i < W; i += 4) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, H); g.stroke(); } for (let i = 0; i < H; i += 4) { g.beginPath(); g.moveTo(0, i); g.lineTo(W, i); g.stroke(); } }), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide })); net.position.set(-142, 0.52, 198); net.rotation.y = PI / 2; BC.add(net); S.col(-142.1, 191.8, -141.9, 204.2); }
  { const fnc = new PL.Parts(); S.fence(fnc, -160.5, 187.5, -123.5, 208.5, { W: [9, 11] }, 0x2a4a3a, 3.2); S.fence(fnc, -194.5, 189.5, -165.5, 206.5, { E: [7, 9] }, 0x2a4a3a, 1.2); fnc.mesh(S.MAT.v, BC); }
  // the ice rink: boards, floodlights, and a skate hut; ice from mid-November to February
  const RK = SP.rink = { x0: -192, x1: -162, z0: 216, z1: 242 };
  SP.ice = court(RK.x0, RK.z0, RK.x1, RK.z1, '#dfeef6', (g, W, H) => { g.strokeStyle = 'rgba(200,40,40,.6)'; g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke(); g.strokeStyle = 'rgba(40,80,200,.5)'; g.beginPath(); g.moveTo(W * 0.3, 0); g.lineTo(W * 0.3, H); g.moveTo(W * 0.7, 0); g.lineTo(W * 0.7, H); g.stroke(); g.beginPath(); g.arc(W / 2, H / 2, H * 0.15, 0, 7); g.stroke(); });
  SP.ice.material.roughness = 0.08; SP.ice.material.metalness = 0.1; SP.ice.material = env(SP.ice.material);
  { const bd = new PL.Parts(); S.fence(bd, RK.x0 - 0.3, RK.z0 - 0.3, RK.x1 + 0.3, RK.z1 + 0.3, { E: [11, 15] }, 0xf4f4f4, 1.1); [[RK.x0 - 1, RK.z0 - 1], [RK.x1 + 1, RK.z0 - 1], [RK.x0 - 1, RK.z1 + 1], [RK.x1 + 1, RK.z1 + 1]].forEach(([x, z]) => { bd.cyl(x, 0, z, 0.1, 0.14, 9, 0x5a5e64, 8).box(x, 9, z, 1.2, 0.5, 0.4, 0x2a2a2e); SP.flood = (SP.flood || []).concat([[x, Y + 9, z]]); }); bd.box(-157, 0, 229, 4, 2.8, 6, 0x8a5a3a); bd.add(new THREE.ConeGeometry(4.2, 1.6, 4).rotateY(PI / 4), 0x4a3a34, -157, 3.6, 229); bd.mesh(S.MAT.v, BC); S.col(-159, 226, -155, 232, { top: 4 }); }
  const rs = PL.sign(['⛸  Bayside Ice Rink'], { w: 768, h: 110, bg: '#1f3a6a', size: 58 }, 4.2, 0.6); rs.position.set(-159.0, 2.2, 229); rs.rotation.y = -PI / 2; BC.add(rs);
  // the putting green: nine holes on a rolling green
  const PG = SP.green = { x0: -156, x1: -126, z0: 214, z1: 246, holes: [] };
  const gm = new THREE.Mesh(new THREE.PlaneGeometry(PG.x1 - PG.x0, PG.z1 - PG.z0), new THREE.MeshStandardMaterial({ map: S.cvTex(256, 256, (g, W, H) => { for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#4a8a3a' : '#529440'; g.fillRect(0, i * 16, W, 16); } for (let k = 0; k < 3000; k++) { g.fillStyle = 'rgba(30,70,20,.25)'; g.fillRect(Math.random() * W, Math.random() * H, 1, 2); } }), roughness: 0.9 })); gm.rotation.x = -PI / 2; gm.position.set((PG.x0 + PG.x1) / 2, 0.045, (PG.z0 + PG.z1) / 2); gm.receiveShadow = true; BC.add(gm);
  const hp = new PL.Parts(); [[-152, 218], [-140, 220], [-130, 218], [-150, 230], [-139, 231], [-130, 232], [-152, 242], [-140, 240], [-129, 243]].forEach(([x, z], i) => { PG.holes.push({ x, z, n: i + 1 }); const hole = new THREE.Mesh(new THREE.CircleGeometry(0.11, 16), new THREE.MeshBasicMaterial({ color: 0x0a0a0a })); hole.rotation.x = -PI / 2; hole.position.set(x, 0.05, z); BC.add(hole); hp.cyl(x, 0.05, z, 0.012, 0.012, 1.6, 0xf2f2f2, 6); const fl = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.26), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xe82a2a : 0xf2d22a, side: THREE.DoubleSide })); fl.position.set(x + 0.2, 1.5, z); BC.add(fl); });
  hp.mesh(S.MAT.v, BC);
  // Bayside Links: a driving range out over the grass towards the sea wall, with distance boards
  const DR = SP.range = { x0: -326, x1: -209.5, z0: 316, z1: 396, tee: -214 };
  S.lawn(BC, DR.x0, DR.z0, DR.x1, DR.z1, 0.02, true);
  const tp = new PL.Parts(); for (let k = 0; k < 7; k++) { const z = 324 + k * 10; tp.box(DR.tee, 0, z, 2.2, 0.08, 1.6, 0x2a6a3a).box(DR.tee + 1.6, 0, z + 0.9, 0.06, 1.2, 0.06, 0xf2f2f2); } tp.box(DR.tee + 3.5, 0, 356, 0.4, 3.2, 76, 0x5a4a3a); tp.box(DR.tee + 3.5, 3.2, 356, 3.4, 0.2, 76, 0x3a4a3a);
  [[50, 0xf2d22a], [100, 0xe82a2a], [150, 0x2a6ae8]].forEach(([d, c]) => { const x = DR.tee - d * 0.75; if (x < DR.x0 + 4) return; tp.cyl(x, 0, 351, 0.1, 0.1, 3.2, 0xf2f2f2, 6); const s = PL.sign([d * 0.75 + ' m'], { w: 256, h: 128, bg: '#' + c.toString(16).padStart(6, '0'), size: 70 }, 1.6, 0.8); s.position.set(x, 3.4, 351.06); s.rotation.y = PI / 2; BC.add(s); const ring = new THREE.Mesh(new THREE.RingGeometry(5.5, 6.2, 40), new THREE.MeshBasicMaterial({ color: c })); ring.rotation.x = -PI / 2; ring.position.set(x, 0.06, 351); BC.add(ring); });
  tp.mesh(S.MAT.v, BC); S.col(DR.tee + 3.2, 318, DR.tee + 3.8, 394);
  S.lawn(BC, -326, 302, -209.5, 316, 0.02);
  const club = SP.club = S.building(BC, { x: -226, z: 309, w: 14, d: 7, h: 4.2, ry: 0, fac: { wall: '#f2ece0', floors: 1, bays: 4, winW: 2.2, winH: 2.0 }, sign: '⛳ Bayside Links', signBg: '#2a5a3a', roof: 'hip', roofCol: 0x3a4a3a, rise: 2 });
}

/* ── palms, gardens and a car park so the quay isn't a bare slab ── */
function palm(pt, fr, x, z, h) {
  if (window.TownLook && TownLook.on) { for (let k = 0; k < 29; k++) R(); (pt.t = pt.t || []).push({ k: 'palm', x, z, h: h * 1.2 }); S.col(x - 0.25, z - 0.25, x + 0.25, z + 0.25, { soft: true }); return; }
  const lean = RR(-0.25, 0.25), lz = RR(-0.25, 0.25); let px = x, pz = z, py = 0; const n = 7;
  for (let i = 0; i < n; i++) { const t = i / n, seg = h / n, r = 0.2 - t * 0.07; const nx = px + lean * seg * t * 1.4, nz = pz + lz * seg * t * 1.4; pt.add(new THREE.CylinderGeometry(r * 0.92, r, seg * 1.02, 8), i % 2 ? 0x8a7458 : 0x7a6448, (px + nx) / 2, py + seg / 2, (pz + nz) / 2, lz * t, 0, -lean * t); px = nx; pz = nz; py += seg; }
  for (let k = 0; k < 9; k++) { const a = k / 9 * PI * 2 + R() * 0.3, L = RR(2.6, 3.6), geo = new THREE.PlaneGeometry(0.7, L, 1, 6); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const v = (p.getY(i) + L / 2) / L; p.setZ(i, -v * v * 1.6); p.setX(i, p.getX(i) * (1 - v * 0.7)); } geo.translate(0, L / 2, 0); geo.rotateX(-1.15); geo.rotateY(a); fr.add(geo, RP([0x3f7a2e, 0x4a8a36, 0x37702a]), px, py - 0.1, pz); }
  S.col(x - 0.25, z - 0.25, x + 0.25, z + 0.25, { soft: true });
}
function gardens() {
  const pt = new PL.Parts(), fr = new PL.Parts();
  // the car park, with marked bays and a few cars
  const CP = { x0: -194, x1: -150, z0: 252, z1: 298 }; const am = new THREE.Mesh(new THREE.PlaneGeometry(CP.x1 - CP.x0, CP.z1 - CP.z0), new THREE.MeshStandardMaterial({ map: S.cvTex(512, 512, (g, W, H) => { PL.noiseFill(g, W, H, '#45474c', 0.1, 14000); g.fillStyle = '#e8e6dc'; const sx = W / 44, sz = H / 46; for (let r = 0; r < 4; r++) { const z0 = (2 + r * 11) * sz; for (let k = 0; k <= 16; k++) g.fillRect((2 + k * 2.5) * sx, z0, 3, 5 * sz); g.fillRect(2 * sx, z0 + (r % 2 ? 0 : 5 * sz), 40 * sx, 3); } }), roughness: 0.9 }));
  am.rotation.x = -PI / 2; am.position.set((CP.x0 + CP.x1) / 2, 0.04, (CP.z0 + CP.z1) / 2); am.receiveShadow = true; BC.add(am);
  const kb = new C.KitBatch(), cars = ['car-suv', 'car-normalcar1', 'car-sedan', 'car-hatchback-sports', 'car-normalcar2', 'car-van', 'car-taxi'];
  for (let r = 0; r < 4; r++) for (let k = 0; k < 16; k++) if (R() < 0.55) { const x = CP.x0 + 2 + k * 2.5 + 1.25, z = CP.z0 + 2 + r * 11 + 2.5, nm = RP(cars), i = C.KIT.info[nm]; if (!i || !C.KIT.cache[nm]) continue; const s = 4.3 / Math.max(i.w, i.h, i.d), o = C.kitOrigin(nm, x, z, r % 2 ? 0 : PI, s); kb.add(nm, o[0], Y - i.y0 * s, o[1], r % 2 ? 0 : PI, s); S.col(x - 0.9, z - 2.1, x + 0.9, z + 2.1, { soft: true }); }
  kb.flush(G);
  // Bayside Gardens: lawn, palms, a path
  S.lawn(BC, -146, 250, -122, 300, 0.03); S.strip(BC, -134, 250, -134, 300, 2.4, PL.TX.pave, 0.05, 1.2, 25);
  for (let z = 254; z < 298; z += 7) { palm(pt, fr, -141 + RR(-1, 1), z, RR(6, 8.5)); palm(pt, fr, -127 + RR(-1, 1), z + 3.5, RR(6, 8.5)); }
  // palms along Harbourside Road and the avenue across the quay
  for (let z = 186; z < 392; z += 14) if (z < 296 || z > 316) palm(pt, fr, HR + 9.4, z === 200 ? 208 : z, RR(7, 9));   /* 200 would stand on the basketball court */
  for (let x = -124; x > -194; x -= 14) if (Math.abs(x + 163) > 10) palm(pt, fr, x, AVE + 9.4, RR(7, 9));
  pt.mesh(S.MAT.v, BC); const fm = fr.mesh(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 }), BC);
  TB.palms = fm;
}

/* ── the boardwalk and the pier ── */
const BW = { stalls: [] };
function boardwalk() {
  const X0 = -196, X1 = -124, Z0 = 306, Z1 = 396;
  const planks = (w, h, rep) => { const t = S.cvTex(256, 256, (g, W, H) => { for (let i = 0; i < 16; i++) { const c = 140 + Math.random() * 30; g.fillStyle = 'rgb(' + c + ',' + (c * 0.78 | 0) + ',' + (c * 0.58 | 0) + ')'; g.fillRect(0, i * 16, W, 15); g.fillStyle = 'rgba(40,25,15,.6)'; g.fillRect(0, i * 16 + 15, W, 1); for (let k = 0; k < 3; k++) g.fillRect(Math.random() * W, i * 16, 1, 15); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); return t; };
  const bw = new THREE.Mesh(new THREE.PlaneGeometry(X1 - X0, Z1 - Z0), new THREE.MeshStandardMaterial({ map: planks(0, 0, [(X1 - X0) / 4, (Z1 - Z0) / 4]), roughness: 0.85 })); bw.rotation.x = -PI / 2; bw.position.set((X0 + X1) / 2, 0.05, (Z0 + Z1) / 2); bw.receiveShadow = true; BC.add(bw);
  // the pier: timber deck on piles, railings, lamps, and a café at the end
  const pd = new THREE.Mesh(new THREE.BoxGeometry(PIER.x1 - PIER.x0, 0.35, PIER.z1 - PIER.z0), [0, 1, 2, 3, 4, 5].map((i) => new THREE.MeshStandardMaterial({ map: i === 2 ? planks(0, 0, [2, 30]) : null, color: i === 2 ? 0xffffff : 0x6a5040, roughness: 0.85 }))); pd.position.set((PIER.x0 + PIER.x1) / 2, Y - 0.17, (PIER.z0 + PIER.z1) / 2); pd.receiveShadow = true; G.add(pd);
  const pp = new PL.Parts(); for (let z = PIER.z0 + 4; z < PIER.z1; z += 6) [PIER.x0 + 0.4, PIER.x1 - 0.4].forEach((x) => pp.cyl(x, -4, z, 0.22, 0.25, 4.9, 0x4a3a2e, 8));
  [PIER.x0 + 0.15, PIER.x1 - 0.15].forEach((x) => { pp.box(x, Y + 1.0, (PIER.z0 + PIER.z1) / 2 + 1, 0.1, 0.1, PIER.z1 - PIER.z0 - 2, 0xe8e4dc); for (let z = PIER.z0 + 2; z < PIER.z1; z += 2) pp.box(x, Y, z, 0.08, 1.0, 0.08, 0xe8e4dc); S.col(x - 0.15, PIER.z0 + 1, x + 0.15, PIER.z1); });
  pp.box((PIER.x0 + PIER.x1) / 2, Y + 1.0, PIER.z1 - 0.1, PIER.x1 - PIER.x0, 0.1, 0.1, 0xe8e4dc); S.col(PIER.x0, PIER.z1 - 0.3, PIER.x1, PIER.z1 + 0.2);
  pp.mesh(S.MAT.v, G); S.DECKS.push({ x0: PIER.x0, x1: PIER.x1, z0: PIER.z0, z1: PIER.z1, y: () => Y });
  for (let z = PIER.z0 + 12; z < PIER.z1 - 6; z += 24) [PIER.x0 + 0.5, PIER.x1 - 0.5].forEach((x, i) => { const lp = new PL.Parts(); S.setBase(Y); S.lampPost(lp, x, z, i ? -PI / 2 : PI / 2); S.setBase(0); lp.mesh(S.MAT.v, BC); });
  S.FISH_SPOTS.push((x, z) => (x > PIER.x0 && x < PIER.x1 && z > PIER.z0 + 20 && z < PIER.z1 ? { kind: 'sea', bx: x < (PIER.x0 + PIER.x1) / 2 ? PIER.x0 - 5 : PIER.x1 + 5, bz: z } : null));
  const cafe = S.building(BC, { x: -160, z: 513, w: 7.6, d: 5, h: 3.4, ry: PI, fac: { wall: '#f2f0ea', floors: 1, bays: 3, winW: 1.6, winH: 1.6 }, sign: '☕ Pier End Café', signBg: '#1f4a6a', roof: 'hip', roofCol: 0x2a5a7a, rise: 1.6 });
  BW.cafe = cafe.door;
  // stalls along the boardwalk: hoopla, ice cream, candy floss, coconut shy
  const stall = (x, z, name, cols, ry) => { const u = new PL.Parts(); u.box(x, 0, z, 3.4, 1.0, 1.8, 0xf2ece0).box(x - 1.6, 0, z + 0.8, 0.1, 2.6, 0.1, 0xdcdcdc).box(x + 1.6, 0, z + 0.8, 0.1, 2.6, 0.1, 0xdcdcdc).box(x - 1.6, 0, z - 0.8, 0.1, 2.6, 0.1, 0xdcdcdc).box(x + 1.6, 0, z - 0.8, 0.1, 2.6, 0.1, 0xdcdcdc); u.mesh(S.MAT.v, BC);
    const st = S.cvTex(256, 64, (g, W, H) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? cols[0] : cols[1]; g.fillRect(i * W / 8, 0, W / 8, H); } }); const aw = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.5, 2.4), new THREE.MeshStandardMaterial({ map: st, roughness: 0.8 })); aw.position.set(x, 2.85, z); aw.rotation.y = ry || 0; BC.add(aw);
    const s = PL.sign([name], { w: 512, h: 96, bg: '#2a2a3a', size: 48 }, 3.2, 0.6); s.position.set(x, 2.25, z + 1.22); s.rotation.y = ry || 0; BC.add(s); S.col(x - 1.7, z - 0.9, x + 1.7, z + 0.9, { top: 3.2 }); BW.stalls.push({ x, z: z + 2, name }); };
  stall(-188, 320, '⭕ Hoopla', ['#c8283a', '#f4f0e0']); stall(-180, 320, '🍦 Ice Cream', ['#e87aa0', '#f4f0e0']); stall(-172, 320, '🍭 Candy Floss', ['#7aa0e8', '#f4f0e0']); stall(-164, 320, '🥥 Coconut Shy', ['#3a8a4a', '#f4f0e0']);
  // hoopla pegs on the hoopla counter
  const hp = new PL.Parts(); for (let k = 0; k < 6; k++) hp.cyl(-189.3 + (k % 3) * 0.65, 1.0, 319.6 + Math.floor(k / 3) * 0.5, 0.03, 0.03, 0.4, 0xd8b45a, 6); hp.mesh(S.MAT.v, BC);
  // the helter-skelter: a striped tower with a slide spiralling round it
  const hx = -140, hz = 352; BW.hs = { x: hx, z: hz }; const tw = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.8, 13, 24), new THREE.MeshStandardMaterial({ map: S.cvTex(256, 256, (g, W, H) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#c8283a' : '#f4f0e0'; g.fillRect(0, i * H / 8, W, H / 8); } }), roughness: 0.7 })); tw.position.set(hx, 6.5, hz); tw.castShadow = true; BC.add(tw);
  const tp = new THREE.Mesh(new THREE.ConeGeometry(3.2, 3.4, 24), new THREE.MeshStandardMaterial({ map: S.cvTex(256, 32, (g, W, H) => { for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? '#2a5ac8' : '#f4f0e0'; g.fillRect(i * W / 12, 0, W / 12, H); } }), roughness: 0.7 })); tp.position.set(hx, 14.7, hz); BC.add(tp);
  const sl = []; for (let i = 0; i <= 120; i++) { const t = i / 120, a = t * PI * 2 * 3.2, r = 3.4; sl.push(new THREE.Vector3(hx + Math.cos(a) * r, 12 * (1 - t) + 0.5, hz + Math.sin(a) * r)); } const curve = new THREE.CatmullRomCurve3(sl); BW.slide = curve;
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 240, 0.55, 8, false), new THREE.MeshStandardMaterial({ color: 0xf2d22a, roughness: 0.4, side: THREE.DoubleSide })); tube.scale.set(1, 1, 1); BC.add(tube); const tm = tube.geometry.attributes.position; for (let i = 0; i < tm.count; i++) { const y = tm.getY(i); } S.col(hx - 3.9, hz - 3.9, hx + 3.9, hz + 3.9, { top: 16 });
  // benches, bunting and lamps
  const bu = new PL.Parts(); for (let x = -192; x < -126; x += 9) { bu.box(x, 0, 372, 1.8, 0.45, 0.5, 0x6a4a3a).box(x, 0.45, 372.25, 1.8, 0.5, 0.06, 0x6a4a3a); S.col(x - 0.9, 371.7, x + 0.9, 372.3, { soft: true }); } bu.mesh(S.MAT.v, BC);
  const bunt = []; for (let k = 0; k < 4; k++) for (let i = 0; i < 24; i++) bunt.push([-194 + i * 3, 4.2 - Math.sin(i / 23 * PI) * 0.6, 312 + k * 20]); const flags = new THREE.InstancedMesh(new THREE.ConeGeometry(0.22, 0.45, 3).rotateX(PI), new THREE.MeshStandardMaterial({ roughness: 0.8 }), bunt.length); const M = new THREE.Matrix4(), cc = new THREE.Color(); bunt.forEach(([x, y, z], i) => { flags.setMatrixAt(i, M.makeTranslation(x, y, z)); flags.setColorAt(i, cc.set(RP([0xc8283a, 0x2a5ac8, 0xf2d22a, 0x3a9a4a, 0xf4f0e0]))); }); flags.instanceMatrix.needsUpdate = true; BC.add(flags);
  const lp = new PL.Parts(); S.setBase(Y); for (let x = -190; x < -126; x += 16) [310, 392].forEach((z, i) => S.lampPost(lp, x, z, i ? PI : 0)); S.setBase(0); lp.mesh(S.MAT.v, BC);
}

/* ════════════════════ INSIDE: the aquarium tunnel, the gym, the bowling alley ════════════════════ */
const ROOMS = {}, AQR = { fish: [], big: [], jelly: [] }, GYM = {}, BOWL = {};
const AQ_MODELS = ['fs-shark', 'sea-manta', 'sea-dolphin', 'fs-tuna', 'fs-bluetang', 'fs-clownfish', 'fs-butterflyfish', 'fs-lionfish', 'fs-puffer', 'fs-sunfish', 'fs-redsnapper', 'fs-koi'];
function makeRooms() {
  const T = PL.TX;
  const sand = S.cvTex(256, 256, (g, W, H) => { PL.noiseFill(g, W, H, '#c8b48a', 0.16, 12000); for (let i = 0; i < 30; i++) { g.strokeStyle = 'rgba(255,255,255,.08)'; g.beginPath(); g.ellipse(Math.random() * W, Math.random() * H, 30, 8, Math.random(), 0, 7); g.stroke(); } }, [8, 16]);
  const deep = S.cvTex(256, 256, (g, W, H) => { const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#2a7aa8'); gr.addColorStop(1, '#06243a'); g.fillStyle = gr; g.fillRect(0, 0, W, H); g.strokeStyle = 'rgba(180,230,255,.12)'; g.lineWidth = 3; for (let i = 0; i < 40; i++) { g.beginPath(); const x = Math.random() * W, y = Math.random() * H * 0.5; g.moveTo(x, y); g.bezierCurveTo(x + 20, y + 10, x - 10, y + 25, x + 15, y + 40); g.stroke(); } }, [3, 1]);
  ROOMS.aqua = PL.room({ id: 'aqua', name: 'Bayside Aquarium', emoji: '🐠', w: 16, d: 44, h: 8, floorTex: sand, wallTex: deep, ceil: 0x0a3a58, lampCol: 0x9fd8ff, hello: 'Walk through the tunnel', camDist: 3.6,
    fill(g, r, cl) {
      // the tunnel: a glass arch with steel ribs over a walkway, from the entrance hall to the dolphin window
      const tl = 32, z0 = 16, z1 = -16, gl = PL.selfLit(new THREE.MeshStandardMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.16, roughness: 0.02, metalness: 0.4, side: THREE.DoubleSide, depthWrite: false }));
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(2.9, 2.9, tl, 40, 1, true, -PI / 2, PI), gl); tube.rotation.set(-PI / 2, 0, 0); g.add(tube);
      const u = new PL.Parts(); for (let z = z1; z <= z0; z += 3.2) u.add(new THREE.TorusGeometry(2.92, 0.05, 6, 32, PI), 0x3a4a54, 0, 0, z); u.box(0, 0, 0, 3.2, 0.06, tl, 0x2a2a30); [-1.65, 1.65].forEach((x) => { u.box(x, 0, 0, 0.12, 0.3, tl, 0x1a1a20); cl(x - 0.15, z1, x + 0.15, z0); }); u.mesh(PL.imat({ metalness: 0.5 }), g);
      // the entrance hall and the end hall, walled off from the water
      cl(-8, z0 - 0.2, -1.7, z0 + 0.2); cl(1.7, z0 - 0.2, 8, z0 + 0.2); cl(-8, z1 - 0.2, -1.7, z1 + 0.2); cl(1.7, z1 - 0.2, 8, z1 + 0.2);
      const hallM = PL.imat({ vertexColors: false, color: 0x1a2a36, roughness: 0.8 }); [[0, z0 + 3, 16, 6], [0, z1 - 3, 16, 6]].forEach(([x, z, w, d]) => { const f = new THREE.Mesh(new THREE.PlaneGeometry(w, d), hallM); f.rotation.x = -PI / 2; f.position.set(x, 0.02, z); g.add(f); });
      const wallM = PL.imat({ vertexColors: false, color: 0x101820, roughness: 0.9 }); [z0, z1].forEach((z, i) => [[-4.9, 6.4], [4.9, 6.4]].forEach(([x, w]) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 8), wallM); m.position.set(x, 4, z + (i ? -0.05 : 0.05)); m.rotation.y = i ? PI : 0; g.add(m); }));
      [z0, z1].forEach((z, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 5), wallM); m.position.set(0, 5.5, z + (i ? -0.05 : 0.05)); m.rotation.y = i ? PI : 0; g.add(m); });
      // the sand of the sea floor, coral, rocks and kelp round the tunnel
      const sf = new THREE.Mesh(new THREE.PlaneGeometry(16, 44), PL.tmat(sand, { roughness: 1 })); sf.rotation.x = -PI / 2; sf.position.y = 0.012; g.add(sf);
      const cp = new PL.Parts(); for (let i = 0; i < 70; i++) { const x = (R() < 0.5 ? -1 : 1) * RR(3.3, 7.6), z = RR(z1 + 1, z0 - 1), k = R(); if (k < 0.3) { const b = PL.blob(RR(0.25, 0.6), R() * 9); b.scale(1, RR(0.5, 0.8), 1); cp.add(b, RP([0xb8705a, 0xa86a72, 0xb89a62, 0x7a6286, 0x6a8a7a]), x, 0.15, z); } else if (k < 0.55) { const n = 3 + (R() * 4 | 0), c = RP([0xc89a6a, 0xa8606a, 0xd8c8b0]); for (let j = 0; j < n; j++) cp.add(new THREE.CylinderGeometry(0.02, 0.05, RR(0.4, 1.1), 5), c, x + RR(-0.25, 0.25), 0.35, z + RR(-0.25, 0.25), RR(-0.5, 0.5), 0, RR(-0.5, 0.5)); } else { const d = new THREE.DodecahedronGeometry(RR(0.4, 1.1), 1); d.scale(1, 0.6, 1); cp.add(d, RP([0x5a5650, 0x6a645a, 0x4a4844]), x, 0.15, z, R(), R(), 0); } }
      cp.mesh(PL.imat({ roughness: 0.7 }), g);
      AQR.kelp = []; const km = PL.selfLit(new THREE.MeshStandardMaterial({ color: 0x3a7a3a, side: THREE.DoubleSide, roughness: 0.7, transparent: true, opacity: 0.9 })); for (let i = 0; i < 26; i++) { const kg = new THREE.PlaneGeometry(0.35, RR(3, 6.5), 1, 8); kg.translate(0, kg.parameters.height / 2, 0); const k = new THREE.Mesh(kg, km); k.position.set((R() < 0.5 ? -1 : 1) * RR(3.8, 7.5), 0, RR(z1 + 1, z0 - 1)); k.rotation.y = R() * PI; g.add(k); AQR.kelp.push({ k, base: Float32Array.from(kg.attributes.position.array), ph: R() * 6 }); }
      // light falling from the surface
      const shaft = new THREE.MeshBasicMaterial({ color: 0x9fe0ff, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); for (let i = 0; i < 8; i++) { const s = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 9), shaft); s.position.set(RR(-6, 6), 4, RR(z1, z0)); s.rotation.set(0, R() * PI, 0.25); g.add(s); }
      // jellyfish in a round tank in the entrance hall, and the dolphin window at the far end
      const jt = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 3.4, 32, 1, true), PL.selfLit(new THREE.MeshStandardMaterial({ color: 0x1a3a6a, transparent: true, opacity: 0.35, emissive: 0x1a2a6a, emissiveIntensity: 0.6, side: THREE.DoubleSide, depthWrite: false }))); jt.position.set(-5, 2.1, z0 + 3.2); g.add(jt); cl(-6.4, z0 + 1.8, -3.6, z0 + 4.6);
      for (let i = 0; i < 7; i++) { const jg = new THREE.Group(), bell = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 8, 0, PI * 2, 0, PI / 2), new THREE.MeshBasicMaterial({ color: 0xffa0e0, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })); jg.add(bell); for (let k = 0; k < 6; k++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.004, 0.7, 3), bell.material); t.position.set(Math.cos(k) * 0.12, -0.35, Math.sin(k) * 0.12); jg.add(t); } jg.position.set(-5 + RR(-0.8, 0.8), RR(1, 3.4), z0 + 3.2 + RR(-0.8, 0.8)); g.add(jg); AQR.jelly.push({ g: jg, b: bell, ph: R() * 6, y0: jg.position.y }); }
      const win = new THREE.Mesh(new THREE.PlaneGeometry(14, 6), PL.selfLit(new THREE.MeshStandardMaterial({ map: deep, transparent: true, opacity: 0.85 }))); win.position.set(0, 3.2, z1 - 5.9); g.add(win); AQR.end = { z: z1 - 9 };
      const bench = new PL.Parts(); bench.box(0, 0, z1 - 3.4, 5, 0.45, 0.6, 0x2a2a30); bench.mesh(PL.imat(), g); PL.seatAt(r, -1, z1 - 3.4, PI, 0.45); PL.seatAt(r, 1, z1 - 3.4, PI, 0.45);
      const info = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.3), new THREE.MeshBasicMaterial({ map: LB.textTex(['🦈 Sharks · 🐢 Turtles · 🐬 Dolphins', 'Look up: the rays glide over the tunnel'], { w: 1024, h: 420, bg: '#0a2232', fg: '#cfefff', size: 56, small: 0.75 }) })); info.position.set(4.6, 1.8, z0 + 0.12); g.add(info);
      AQR.r = r; AQR.z0 = z0; AQR.z1 = z1;
    }, onEnter() { aquaFill(); } });
  ROOMS.gym = PL.room({ id: 'gym', name: 'Bayside Gym', emoji: '🏋️', w: 16, d: 12, h: 4, floorTex: T.carpet, wall: 0xe8ecef, hello: 'Treadmills, weights and a view of the sea',
    fill(g, r, cl) { const u = new PL.Parts(); GYM.mills = []; for (let k = 0; k < 4; k++) { const x = -6 + k * 2.6, z = -4; u.box(x, 0, z, 0.9, 0.22, 2.0, 0x2a2a2e).box(x - 0.4, 0, z - 0.85, 0.06, 1.3, 0.06, 0x8a8e94).box(x + 0.4, 0, z - 0.85, 0.06, 1.3, 0.06, 0x8a8e94).box(x, 1.25, z - 0.9, 0.9, 0.35, 0.2, 0x3a3e44); cl(x - 0.5, z - 1.1, x + 0.5, z + 1.0); GYM.mills.push([x, z + 0.3]); }
      u.box(4, 0.45, 1, 0.45, 0.1, 1.6, 0x2a2a2e).box(4, 0, 1, 0.3, 0.45, 0.3, 0x5a5e64).box(4, 1.15, 0.4, 1.8, 0.05, 0.05, 0xc8ccd0); cl(3.6, 0.1, 4.4, 1.9); for (let k = 0; k < 6; k++) u.box(6.6, 0.3 + (k % 3) * 0.3, -3 + Math.floor(k / 3) * 0.6, 0.5, 0.12, 0.2, 0x3a3e44); u.box(6.6, 0, -2.7, 0.6, 0.95, 1.4, 0x8a8e94); cl(6.2, -3.5, 7.0, -1.9); u.mesh(PL.imat(), g);
      const mir = new THREE.Mesh(new THREE.PlaneGeometry(10, 2.4), env(PL.selfLit(new THREE.MeshStandardMaterial({ color: 0xd8e2ea, metalness: 0.95, roughness: 0.05 })))); mir.position.set(-1, 1.6, -5.95); g.add(mir);
      GYM.r = r; PL.staffAt(r, -3.4, -3.7, PI, {}); PL.staffAt(r, 4, 1.6, -PI / 2, { sit: true }); } });
  ROOMS.bowl = PL.room({ id: 'bowl', name: 'Bayside Bowl', emoji: '🎳', w: 12, d: 30, h: 4.2, floorTex: T.carpet, wall: 0x2a2440, lampCol: 0xffd8f0, hello: 'Lane 1 is yours', camDist: 4.6,
    fill(g, r, cl) { const lane = S.cvTex(128, 512, (gg, W, H) => { for (let i = 0; i < 16; i++) { const c = 200 + Math.random() * 30; gg.fillStyle = 'rgb(' + c + ',' + (c * 0.82 | 0) + ',' + (c * 0.6 | 0) + ')'; gg.fillRect(i * 8, 0, 8, H); } gg.fillStyle = '#5a3a2a'; for (let k = 0; k < 7; k++) gg.fillRect(W / 2 - 30 + k * 10, H * 0.78, 3, 12); });
      BOWL.lanes = []; [-2.4, 2.4].forEach((x, li) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 19), PL.tmat(lane, { roughness: 0.2 })); m.rotation.x = -PI / 2; m.position.set(x, 0.03, -3.5); g.add(m); const gt = new PL.Parts(); [-0.68, 0.68].forEach((o) => gt.box(x + o, 0, -3.5, 0.24, 0.02, 19, 0x1a1a20)); gt.box(x, 0, -13.5, 2.2, 0.9, 0.3, 0x1a1a20).box(x + 1.1, 0, 8, 0.4, 0.7, 3, 0x3a3a4a); gt.mesh(PL.imat(), g); cl(x - 0.9, -14, x + 0.9, 5.9);
        const pins = []; const pg = new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.055, 0.1], [0.06, 0.18], [0.035, 0.27], [0.025, 0.31], [0.04, 0.36], [0.03, 0.39], [0, 0.4]].map(([a, b]) => new THREE.Vector2(a, b)), 12); pg.scale(1.5, 1.5, 1.5); const pm = PL.selfLit(new THREE.MeshStandardMaterial({ color: 0xf6f4ee, roughness: 0.3 }));
        let k = 0; for (let row = 0; row < 4; row++) for (let i = 0; i <= row; i++) { const p = new THREE.Mesh(pg, pm); p.position.set(x + (i - row / 2) * 0.3, 0.03, -12 - row * 0.26); g.add(p); pins.push({ m: p, x0: p.position.x, z0: p.position.z, down: false, t: 0, k: k++ }); }
        const ball = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 12), PL.selfLit(new THREE.MeshStandardMaterial({ color: li ? 0x2a6ae8 : 0xc8283a, roughness: 0.15, metalness: 0.2 }))); ball.position.set(x + 1.1, 0.8, 7); g.add(ball); BOWL.lanes.push({ x, pins, ball }); });
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(4, 1.2), new THREE.MeshBasicMaterial({ map: BOWL.tex = LB.textTex(['🎳  Lane 1', 'Tap “Bowl” to play'], { w: 1024, h: 300, bg: '#120a20', fg: '#ffd8f0', size: 80, small: 0.6 }) })); sc.position.set(-2.4, 3.1, 6.4); sc.rotation.y = PI; g.add(sc); BOWL.sc = sc;
      const neon = new THREE.Mesh(new THREE.PlaneGeometry(10, 0.12), new THREE.MeshBasicMaterial({ color: 0xff5ac8 })); neon.position.set(0, 3.6, -14.9); g.add(neon);
      BOWL.r = r; PL.staffAt(r, 2.4, 6.6, PI, { cols: { shirt: 0x5a2a7a } }); PL.staffAt(r, 4.2, 7.4, PI, { sit: true }); } });
}
async function aquaFill() {
  if (AQR.filled) return; AQR.filled = true; try { await TownPlus.Models.need(AQ_MODELS); } catch (e) {}
  const g = AQR.r.g, mk = (n, s) => (C.kitHas(n) ? C.kitMeshFor(n, s) : null);
  // schools of reef fish weaving round the tunnel
  const kinds = [['fs-bluetang', 0.32], ['fs-clownfish', 0.22], ['fs-butterflyfish', 0.28], ['fs-lionfish', 0.4], ['fs-puffer', 0.35], ['fs-redsnapper', 0.5], ['fs-koi', 0.45]];
  for (let i = 0; i < 34; i++) { const [n, s] = kinds[i % kinds.length], m = mk(n, s * RR(0.9, 1.2)); if (!m) continue; g.add(m); AQR.fish.push({ m, r: RR(3.4, 7.2), y: RR(0.8, 6.5), z: RR(AQR.z1 + 2, AQR.z0 - 2), ph: R() * 6, sp: RR(0.25, 0.5) * (R() < 0.5 ? 1 : -1), side: R() < 0.5 ? -1 : 1 }); }
  // sharks circling, a manta ray gliding over the glass, turtles paddling, a big sunfish
  [['fs-shark', 2.6, 3], ['fs-tuna', 1.1, 4], ['sea-manta', 2.8, 1], ['fs-sunfish', 1.4, 1]].forEach(([n, s, c]) => { for (let k = 0; k < c; k++) { const m = mk(n, s); if (!m) continue; g.add(m); AQR.big.push({ m, n, ph: k / c * PI * 2 + R(), sp: n === 'fs-shark' ? 0.09 : n === 'sea-manta' ? 0.05 : 0.07, y: n === 'sea-manta' ? 3.6 : RR(1.6, 5.2), rx: n === 'sea-manta' ? 1.2 : RR(4.6, 6.8) }); } });
  for (let k = 0; k < 2; k++) { const t = turtle(); g.add(t); AQR.big.push({ m: t, n: 'turtle', ph: k * PI + 0.4, sp: 0.05, y: RR(2.5, 4.5), rx: 5.6 }); }
  for (let k = 0; k < 2; k++) { const m = mk('sea-dolphin', 2.3); if (!m) continue; g.add(m); AQR.big.push({ m, n: 'dolphin', ph: k * PI, sp: 0.35, y: 3, rx: 5, end: true }); }
}
function turtle() {
  const g = new THREE.Group(), sh = PL.selfLit(new THREE.MeshStandardMaterial({ map: S.cvTex(128, 128, (gg, W, H) => { gg.fillStyle = '#5a4a2a'; gg.fillRect(0, 0, W, H); gg.strokeStyle = '#3a2e1a'; gg.lineWidth = 3; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { gg.beginPath(); for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2; gg.lineTo(i * 28 + 14 + Math.cos(a) * 14, j * 28 + 14 + Math.sin(a) * 14); } gg.closePath(); gg.stroke(); } }), roughness: 0.6 })), sk = PL.selfLit(new THREE.MeshStandardMaterial({ color: 0x7a8a5a, roughness: 0.8 }));
  const s = new THREE.Mesh(S.ellip(0.55, 0.2, 0.7), sh); g.add(s); const hd = new THREE.Mesh(S.ellip(0.13, 0.11, 0.17), sk); hd.position.set(0, 0.02, 0.78); g.add(hd);
  g.userData.fl = []; [[-1, 0.3], [1, 0.3], [-1, -0.45], [1, -0.45]].forEach(([s2, z], i) => { const f = new THREE.Mesh(S.ellip(i < 2 ? 0.45 : 0.2, 0.04, 0.15), sk); f.position.set(s2 * 0.5, -0.02, z); g.add(f); g.userData.fl.push(f); }); return g;
}

/* ── a tap-meter for the games: a needle sweeps the bar, tap when it is in the green ── */
function meter(title, o) {
  o = o || {}; return new Promise((res) => {
    const box = document.createElement('div'); box.className = 'tb-meter'; box.innerHTML = '<div class="tb-mt"></div><div class="tb-bar"><div class="tb-sweet"></div><div class="tb-needle"></div></div><div class="tb-row"><button type="button" class="tb-tap">Tap!</button><button type="button" class="tb-x">✕</button></div>';
    box.querySelector('.tb-mt').textContent = title; const sw = box.querySelector('.tb-sweet'), nd = box.querySelector('.tb-needle'), zone = o.zone || 0.18; sw.style.left = (50 - zone * 50) + '%'; sw.style.width = (zone * 100) + '%';
    document.body.append(box); let t = R() * 3, raf = 0, done = false; const sp = o.speed || 1.4, t0 = performance.now();
    const loop = () => { t = (performance.now() - t0) / 1000 * sp + 0.3; const v = Math.sin(t * PI) ; nd.style.left = (50 + v * 48) + '%'; raf = requestAnimationFrame(loop); }; loop();
    const fin = (val) => { if (done) return; done = true; cancelAnimationFrame(raf); window.removeEventListener('keydown', kd, true); box.remove(); res(val); };
    const kd = (e) => { if (e.code === 'Space' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); fin(Math.sin(t * PI)); } else if (e.key === 'Escape') fin(null); };
    window.addEventListener('keydown', kd, true); box.querySelector('.tb-tap').onclick = (e) => { e.stopPropagation(); fin(Math.sin(t * PI)); }; box.querySelector('.tb-x').onclick = (e) => { e.stopPropagation(); fin(null); };
  });
}
const CSS = `.tb-meter{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 96px);transform:translateX(-50%);z-index:40;width:min(420px,88vw);padding:12px 14px;border-radius:16px;background:rgba(18,23,46,.88);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);color:#f2f4fb;font:600 14px Quicksand,system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.35)}
.tb-mt{text-align:center;margin-bottom:8px}.tb-bar{position:relative;height:18px;border-radius:9px;background:rgba(198,211,255,.2)}.tb-sweet{position:absolute;top:0;bottom:0;background:#4ac86a;border-radius:6px}
.tb-needle{position:absolute;top:-5px;width:4px;height:28px;margin-left:-2px;border-radius:2px;background:#fff;box-shadow:0 0 6px rgba(0,0,0,.6)}.tb-row{display:flex;gap:10px;margin-top:10px}.tb-tap{flex:1;padding:12px;border:0;border-radius:12px;background:#f3f5fb;color:#161c36;font:700 17px Quicksand,system-ui,sans-serif}.tb-x{padding:12px 16px;border:0;border-radius:12px;background:rgba(255,255,255,.14);color:#fff;font:700 15px system-ui}`;

/* ── a ball that flies along an arc (basketball, tennis, golf), drawn on the deck ── */
const BALLS = [];
function fly(from, to, peak, secs, o) {
  o = o || {}; const m = o.mesh || new THREE.Mesh(new THREE.SphereGeometry(o.r || 0.12, 14, 10), new THREE.MeshStandardMaterial({ color: o.color || 0xe8702a, roughness: 0.6 })); if (!m.parent) C.scene.add(m);
  return new Promise((res) => BALLS.push({ m, from: from.clone(), to: to.clone(), peak, T: secs, t: 0, res, keep: o.keep, bounce: o.bounce }));
}
function ballStep(dt) { for (let i = BALLS.length - 1; i >= 0; i--) { const b = BALLS[i]; b.t += dt / b.T; const t = Math.min(1, b.t); b.m.position.lerpVectors(b.from, b.to, t); b.m.position.y += Math.sin(t * PI) * b.peak; b.m.rotation.x += dt * 8; if (t >= 1) { BALLS.splice(i, 1); if (!b.keep) setTimeout(() => { if (b.m.parent) b.m.parent.remove(b.m); }, 900); b.res(b.m); } } }

/* ════════════════════ games ════════════════════ */
let PLAYING = false;
const busy = () => { if (PLAYING) return true; PLAYING = true; return false; };
async function basketball(h) {
  if (busy()) return; let made = 0; const P = C.player, ball = new THREE.Mesh(new THREE.SphereGeometry(0.12, 16, 12), new THREE.MeshStandardMaterial({ map: S.cvTex(64, 64, (g, W, H) => { g.fillStyle = '#d8661a'; g.fillRect(0, 0, W, H); g.strokeStyle = '#2a1a10'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.stroke(); }), roughness: 0.7 }));
  try { for (let k = 0; k < 5; k++) { const e = await meter('🏀  Shot ' + (k + 1) + ' of 5 · made ' + made, { speed: 1.3 + k * 0.15, zone: 0.2 }); if (e == null) break; const hit = Math.abs(e) < 0.12 || (Math.abs(e) < 0.24 && R() < 0.5);
    const from = new THREE.Vector3(P.x, (P.y || Y) + 2.0, P.z), rim = new THREE.Vector3(h.x, h.y, h.z), to = hit ? rim.clone().setY(h.y - 0.1) : rim.clone().add(new THREE.Vector3(e * 0.8, 0.15, e * 0.6));
    await fly(from, to, 2.2, 1.0, { mesh: ball, keep: true }); if (hit) { made++; S.tone(523, 0.15, 0.05); await fly(to, new THREE.Vector3(h.x, Y + 0.12, h.z), 0, 0.4, { mesh: ball, keep: true }); } else { S.tone(180, 0.2, 0.05, 'square'); await fly(to, new THREE.Vector3(to.x - h.d * 1.5, Y + 0.12, to.z + e * 2), 0.8, 0.6, { mesh: ball, keep: true }); } }
  } finally { if (ball.parent) ball.parent.remove(ball); PLAYING = false; }
  S.card('🏀  ' + made + ' of 5 baskets', [made >= 4 ? 'Nothing but net! 🔥' : made >= 2 ? 'Nice shooting.' : 'Keep practising — the hoop is not going anywhere.', made ? '+' + made + ' 🪙' : '']); if (made) S.earn(made, 'Basketball: ' + made + ' baskets 🏀');
}
async function tennis() {
  if (busy()) return; let me = 0, them = 0; const P = C.player, op = SP.opp, ball = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshStandardMaterial({ color: 0xd8f02a, roughness: 0.6 }));
  try { while (me < 3 && them < 3) { let rally = 0, live = true;
      while (live) { const opPos = new THREE.Vector3(op.p.x, Y + 1.0, op.p.z), mePos = new THREE.Vector3(P.x, Y + 1.0, P.z + RR(-1, 1)); await fly(opPos, mePos, 1.4, 0.9 - Math.min(0.3, rally * 0.04), { mesh: ball, keep: true });
        const e = await meter('🎾  ' + me + ' – ' + them + ' · return it!', { speed: 1.6 + rally * 0.18, zone: Math.max(0.12, 0.26 - rally * 0.02) }); if (e == null) { live = false; them = 3; break; }
        if (Math.abs(e) > 0.22) { S.tone(160, 0.25, 0.05, 'square'); them++; live = false; break; } S.tone(660, 0.08, 0.05);
        const tgt = new THREE.Vector3(op.p.x + RR(-0.5, 0.5), Y + 1.0, op.p.z + RR(-3, 3)); await fly(mePos, tgt, 1.6, 0.8, { mesh: ball, keep: true }); rally++;
        if (R() < 0.12 + rally * 0.07) { me++; live = false; S.tone(784, 0.15, 0.05); } } }
  } finally { if (ball.parent) ball.parent.remove(ball); PLAYING = false; }
  S.card('🎾  ' + (me > them ? 'Game, set and match!' : 'Close one'), ['Final score ' + me + ' – ' + them, me > them ? '+5 🪙' : 'Ask for a rematch any time.']); if (me > them) S.earn(5, 'Won a tennis match 🎾');
}
async function bowling() {
  if (busy()) return; const L = BOWL.lanes[0], P = C.player; let total = 0;
  const reset = () => L.pins.forEach((p) => { p.down = false; p.t = 0; p.m.position.set(p.x0, 0.03, p.z0); p.m.rotation.set(0, 0, 0); p.m.visible = true; });
  const score = (t, n) => { const tx = LB.textTex(['🎳  Frame ' + n + ' of 3', 'Score ' + t], { w: 1024, h: 300, bg: '#120a20', fg: '#ffd8f0', size: 80, small: 0.6 }); BOWL.sc.material.map = tx; BOWL.sc.material.needsUpdate = true; };
  try { for (let fr = 1; fr <= 3; fr++) { reset(); let left = 10; for (let roll = 0; roll < 2 && left > 0; roll++) {
        const aim = await meter('🎳  Frame ' + fr + ' · aim', { speed: 1.2, zone: 0.16 }); if (aim == null) return; const pow = await meter('🎳  Frame ' + fr + ' · power', { speed: 1.6, zone: 0.24 }); if (pow == null) return;
        const lx = clamp(aim * 0.6, -0.5, 0.5), b = L.ball, from = new THREE.Vector3(L.x, 0.11, 5), to = new THREE.Vector3(L.x + lx, 0.11, -12.2);
        b.position.copy(from); const T = 1.6 + Math.abs(pow) * 0.8; for (let t = 0; t < 1; t += 1 / 60) { await new Promise((r2) => setTimeout(r2, T * 1000 / 60)); b.position.lerpVectors(from, to, t); b.rotation.x -= 0.3; }
        // pins near the ball's line fall, and knock their neighbours
        const strength = 1 - Math.abs(pow) * 0.6; let n = 0; L.pins.forEach((p) => { if (p.down) return; const d = Math.abs(p.x0 - (L.x + lx)); const k = d < 0.12 ? 1 : d < 0.42 ? strength * (0.95 - d) : d < 0.6 ? strength * 0.3 : 0.04; if (R() < k) { p.down = true; p.dir = Math.sign(p.x0 - (L.x + lx)) || (R() < 0.5 ? 1 : -1); n++; } });
        left -= n; total += n; S.tone(n >= 7 ? 880 : 440, 0.3, 0.05); b.position.set(L.x + 1.1, 0.8, 7);
        C.toast(left === 0 ? (roll === 0 ? '🎳  STRIKE!' : '🎳  Spare!') : '🎳  ' + n + ' down', 1800); score(total, fr); await new Promise((r2) => setTimeout(r2, 1200));
        L.pins.forEach((p) => { if (p.down) p.m.visible = false; }); } }
  } finally { PLAYING = false; reset(); }
  S.card('🎳  You scored ' + total, [total >= 25 ? 'A bowling legend.' : total >= 15 ? 'Solid bowling!' : 'The gutter is a harsh mistress.', '+' + Math.floor(total / 5) + ' 🪙']); if (total >= 5) S.earn(Math.floor(total / 5), 'Bowling score ' + total + ' 🎳');
}
async function drive() {
  if (busy()) return; const P = C.player;
  try { const e = await meter('🏌️  Power', { speed: 1.5, zone: 0.14 }); if (e == null) return; const d = Math.round(45 + (1 - Math.min(1, Math.abs(e))) * 120 + RR(-6, 6)), side = e * 18;
    const from = new THREE.Vector3(P.x - 0.6, Y + 0.1, P.z), to = new THREE.Vector3(Math.max(SP.range.x0 + 4, P.x - d), Y + 0.06, P.z + side); S.tone(1200, 0.06, 0.05, 'triangle');
    await fly(from, to, Math.min(30, d * 0.22), 1.2 + d / 80, { color: 0xffffff, r: 0.08 });
    const S2 = TownPlus.Save, best = Math.max(d, (S2 && S2.stats && S2.stats.drive) || 0); if (S2) { S2.stats.drive = best; S2.savePlayer && S2.savePlayer(); } C.toast('🏌️  ' + d + ' m' + (d >= best ? ' · your best!' : ' · best ' + best + ' m'), 2600);
  } finally { PLAYING = false; }
}
async function putt(hole) {
  if (busy()) return; const P = C.player;
  try { const a = await meter('⛳  Hole ' + hole.n + ' · line', { speed: 1.1, zone: 0.16 }); if (a == null) return; const p = await meter('⛳  Hole ' + hole.n + ' · pace', { speed: 1.4, zone: 0.2 }); if (p == null) return;
    const dx = hole.x - P.x, dz = hole.z - P.z, dist = Math.hypot(dx, dz), ang = Math.atan2(dx, dz) + a * 0.22, roll = dist * (1 + p * 0.45), ex = P.x + Math.sin(ang) * roll, ez = P.z + Math.cos(ang) * roll;
    const miss = Math.abs(Math.sin(a * 0.22) * dist), sunk = miss < 0.16 && p > -0.35 && p < 0.5; const end = sunk ? new THREE.Vector3(hole.x, Y + 0.02, hole.z) : new THREE.Vector3(ex, Y + 0.09, ez);
    await fly(new THREE.Vector3(P.x + Math.sin(ang) * 0.5, Y + 0.09, P.z + Math.cos(ang) * 0.5), end, 0, 0.8 + roll / 4, { color: 0xffffff, r: 0.045 });
    if (sunk) { S.tone(988, 0.2, 0.06); C.toast('⛳  In the hole! 🎉', 2200); const S2 = TownPlus.Save; if (S2) S2.stat('putts'); } else C.toast('⛳  ' + (p > 0.3 ? 'Too firm' : p < -0.3 ? 'Too soft' : 'Just missed') + '…', 1800);
  } finally { PLAYING = false; }
}
async function hoopla() {
  if (busy()) return; try { if (!(await S.pay(2, 'Hoopla ⭕'))) return; const e = await meter('⭕  Throw the ring', { speed: 1.7, zone: 0.12 }); if (e == null) return;
    if (Math.abs(e) < 0.1) { S.tone(880, 0.3, 0.06); const S2 = TownPlus.Save; if (S2) S2.give('teddy', 1); S.card('⭕  Ringer!', ['You won a teddy bear 🧸 (it\'s in your bag).']); } else C.toast('⭕  Bounced off the peg… so close!', 2000);
  } finally { PLAYING = false; }
}
async function coconut() {
  if (busy()) return; try { if (!(await S.pay(1, 'Coconut shy 🥥'))) return; const e = await meter('🥥  Throw!', { speed: 1.9, zone: 0.14 }); if (e == null) return;
    if (Math.abs(e) < 0.12) { S.tone(330, 0.2, 0.07, 'square'); C.toast('🥥  THUNK — down it goes! You keep the coconut', 2600); const S2 = TownPlus.Save; if (S2) S2.give('coconut', 1); } else C.toast('🥥  Whoosh, just over the top', 1800);
  } finally { PLAYING = false; }
}
function helterSkelter() {
  const P = C.player, c = BW.slide, v = new THREE.Vector3(); let t = 0, phase = 'up', up = 0;
  C.startRide({ sitting: true, noJoyExit: true, locked: true, start() { C.toast('🌀  Up the stairs inside the tower…', 1800); },
    step(dt) { dt = Math.min(dt || 0.016, 0.05); if (phase === 'up') { up += dt / 2.2; P.x = BW.hs.x + 2.6; P.z = BW.hs.z; P.y = Y + up * 12.5; if (up >= 1) { phase = 'down'; C.toast('🌀  Wheeeee!', 1500); S.tone(660, 0.4, 0.04); } return; }
      t = Math.min(1, t + dt * (0.12 + t * 0.12)); c.getPointAt(t, v); const n = c.getPointAt(Math.min(1, t + 0.01)); P.x = v.x; P.z = v.z; P.y = v.y + Y - 0.25; P.heading = Math.atan2(n.x - v.x, n.z - v.z); P.fl = 0; if (t >= 1) { C.ride.locked = false; C.endRide(); } },
    exit() { P.x = BW.hs.x + 5.5; P.z = BW.hs.z + 3; P.y = Y; C.collide(P); } });
}
async function workout() { if (busy()) return; try { C.toast('🏃  Running… keep going!', 2200); await new Promise((r2) => setTimeout(r2, 2600)); const S2 = TownPlus.Save, n = S2 ? S2.stat('gym') : 1; S.card('💪  Workout done', [RP(['5 km on the treadmill.', 'Three sets of squats.', 'A rowing sprint.']), n % 5 === 0 ? 'That\'s ' + n + ' workouts — you\'re getting fitter!' : 'Workouts: ' + n]); } finally { PLAYING = false; } }

/* ════════════════════ walking up to things ════════════════════ */
function candidates() {
  const P = C.player, inR = PL.Inside.cur; if (PLAYING) return null;
  if (inR) {
    if (inR === ROOMS.bowl && Math.hypot(P.x - (inR.IX - 2.4), P.z - (inR.IZ + 6)) < 2.4) return { label: '🎳  Bowl a game (3 frames)', run: bowling };
    if (inR === ROOMS.gym && (GYM.mills || []).some(([x, z]) => Math.hypot(P.x - (inR.IX + x), P.z - (inR.IZ + z + 1.3)) < 1.6)) return { label: '🏃  Treadmill workout', run: workout };
    if (inR === ROOMS.aqua && Math.abs(P.z - inR.IZ) < 15) return { label: '🐠  What\'s swimming here?', run: () => S.card('🐠  The tunnel', ['Blacktip reef sharks circle the tunnel — they\'re shy, and eat fish, not people.', 'The manta ray is a gentle filter-feeder with the biggest brain of any fish.', 'Green sea turtles can hold their breath for hours while they sleep.']) };
    return null;
  }
  if (!P.out || C.ride) return null; const x = P.x, z = P.z; if (x > -118 || z < 108) return null;
  for (const h of SP.hoops || []) if (Math.hypot(x - (h.x + h.d * 4.6), z - h.z) < 2.6) return { label: '🏀  Shoot hoops', run: () => basketball(h) };
  if (SP.opp && x > -160 && x < -150 && z > 191 && z < 205) return { label: '🎾  Play tennis', run: tennis };
  if (x > SP.range.tee - 2 && x < SP.range.tee + 2 && z > 318 && z < 392) return { label: '🏌️  Hit a drive', run: drive };
  const G2 = SP.green; if (G2 && x > G2.x0 && x < G2.x1 && z > G2.z0 && z < G2.z1) { let best = null, bd = 1e9; G2.holes.forEach((h) => { const d = Math.hypot(x - h.x, z - h.z); if (d < bd) { bd = d; best = h; } }); if (best && bd > 0.8 && bd < 9) return { label: '⛳  Putt for hole ' + best.n + ' (' + bd.toFixed(1) + ' m)', run: () => putt(best) }; }
  for (const s of BW.stalls) if (Math.hypot(x - s.x, z - s.z) < 2.2) {
    if (s.name.indexOf('Hoopla') > -1) return { label: '⭕  Hoopla · 2 🪙', run: hoopla };
    if (s.name.indexOf('Coconut') > -1) return { label: '🥥  Coconut shy · 1 🪙', run: coconut };
    if (s.name.indexOf('Ice') > -1) return { label: '🍦  An ice cream · 2 🪙', run: async () => { if (await S.pay(2, 'Ice cream 🍦')) C.toast('🍦  ' + RP(['Mint choc chip', 'Strawberry swirl', 'Salted caramel', 'Mango sorbet']) + ' — perfect.', 2400); } };
    if (s.name.indexOf('Candy') > -1) return { label: '🍭  Candy floss · 2 🪙', run: async () => { if (await S.pay(2, 'Candy floss 🍭')) C.toast('🍭  A pink cloud on a stick', 2200); } };
  }
  if (BW.hs && Math.hypot(x - (BW.hs.x + 3.0), z - BW.hs.z) < 3.2) return { label: '🌀  Helter-skelter · 1 🪙', run: async () => { if (await S.pay(1, 'Helter-skelter 🌀')) helterSkelter(); } };
  if (BW.cafe && Math.hypot(x - BW.cafe[0], z - BW.cafe[1]) < 2.4) return { label: '☕  A hot chocolate · 3 🪙', run: async () => { if (await S.pay(3, 'Pier End Café ☕')) C.toast('☕  Hot chocolate with a view of the sea', 2600); } };
  // feeding: stand at an enclosure's wall
  for (const e of ENCL) { const dx = Math.max(e.x0 - x, 0, x - e.x1), dz = Math.max(e.z0 - z, 0, z - e.z1), d = Math.hypot(dx, dz); if (d > 0.2 && d < 2.6 && e.animals.length) return { label: e.feed + '  Feed the ' + e.name.toLowerCase(), run: () => { const t = performance.now() / 1000; e.animals.forEach((a) => { a.call = { x, z, t }; a.target = { x: clamp(x, e.x0 + 1.5, e.x1 - 1.5), z: clamp(z, e.z0 + 1.5, e.z1 - 1.5) }; a.tmo = 8; a.fed = t; }); C.toast(e.emoji + '  ' + e.fact, 4200); } }; }
  return null;
}

/* ════════════════════ life: visitors, players, skaters, swimmers ════════════════════ */
const ICE = () => { const d = new Date(), m = d.getMonth(), day = d.getDate(); return m === 11 || m === 0 || m === 1 || (m === 10 && day >= 15); };
function life() {
  const W = S.Walk, day = (h) => h > 9 && h < 18.5, eve = (h) => h > 8 && h < 22.5;
  for (let k = 0; k < 18; k++) W.add(RP([[[-211, 167], [-234, 167], [-234, 296], [-276, 296], [-276, 174], [-322, 174]], [[-212, 244], [-322, 244]], [[-234, 174], [-276, 174], [-276, 296]]]), { when: day, sp: RR(0.8, 1.2), off: RR(-1.2, 1.2) });
  for (let k = 0; k < 3; k++) W.add([[-212, 244], [-322, 244]], { when: day, look: { cols: { shirt: 0x3a5a2a, pants: 0x4a3a2a } }, sp: 0.8, dwell: [6, 14] });
  for (let k = 0; k < 14; k++) W.add([[-192, RR(312, 390)], [-128, RR(312, 390)]], { when: eve, off: RR(-1, 1) });
  for (let k = 0; k < 6; k++) W.add([[-160, 401], [-160 + RR(-2.6, 2.6), RR(440, 508)]], { when: eve, sp: RR(0.8, 1.1), dwell: [10, 40] });
  for (let k = 0; k < 8; k++) W.add([[-122, RR(150, 160)], [-122, RR(255, 300)], [-196, RR(255, 300)]], { when: eve });
  // swimmers in the lido, players on the courts, skaters going round the rink
  const L = SP.lido; for (let k = 0; k < 4; k++) W.add([[L.x0 + 1.5, RR(L.z0 + 1, L.z1 - 1)], [L.x1 - 8, RR(L.z0 + 1, L.z1 - 1)]], { when: (h) => h > 7 && h < 20, y: L.surf - 1.25, sp: 0.6, dwell: [1, 4], look: { cols: { shirt: RP([0x2a6ae8, 0xe82a5a, 0x1a1a22]) } } });
  for (let k = 0; k < 3; k++) W.add([[RR(-190, -170), RR(192, 204)], [RR(-190, -170), RR(192, 204)]], { when: (h) => h > 10 && h < 20, sp: RR(1.8, 2.6), dwell: [0.5, 2] });
  const op = LB.People.add({ x: -128, z: 198, h: -PI / 2, cols: { shirt: 0xf4f4f4, pants: 0xf4f4f4 } }); if (op) { op.y = Y; SP.opp = { p: op, z0: 198 }; }
  const RK = SP.rink, cx = (RK.x0 + RK.x1) / 2, cz = (RK.z0 + RK.z1) / 2, loop = []; for (let i = 0; i <= 24; i++) { const a = i / 24 * PI * 2; loop.push([cx + Math.cos(a) * 11, cz + Math.sin(a) * 8]); }
  SP.skaters = []; for (let k = 0; k < 10; k++) { const w = W.add(loop, { loop: true, when: (h) => ICE() && h > 10 && h < 22, sp: RR(2.0, 3.2), off: RR(-2.5, 2.5), look: { cols: { shirt: RP([0xc8283a, 0x2a5ac8, 0xf4f4f4, 0x2a8a5a]) } } }); if (w) SP.skaters.push(w); }
  for (let k = 0; k < 5; k++) { const p = LB.People.add({ x: SP.range.tee + 0.6, z: 324 + k * 10 + 1, h: -PI / 2 }); if (p) p.y = Y; }
}

/* ════════════════════ every frame ════════════════════ */
let VV = null;
function step(dt, now) {
  const t = now / 1000, P = C.player; VV = VV || new THREE.Vector3(); ballStep(dt);
  const inR = PL.Inside.cur;
  if (inR === ROOMS.aqua) {
    AQR.fish.forEach((f) => { f.ph += dt * f.sp; const a = f.ph; f.m.position.set(f.side * (3.2 + (f.r - 3.2) * (0.5 + 0.5 * Math.sin(a * 0.7))), f.y + Math.sin(a * 1.3) * 0.4, f.z + Math.sin(a) * 4); f.m.rotation.y = Math.atan2(f.side * Math.cos(a * 0.7) * 0.3, Math.cos(a) * 4 * Math.sign(f.sp)); });
    AQR.big.forEach((b) => { b.ph += dt * b.sp; const a = b.ph; if (b.end) { b.m.position.set(Math.sin(a) * b.rx, b.y + Math.sin(a * 2) * 1.2, AQR.z1 - 9 + Math.cos(a) * 1.5); b.m.rotation.set(Math.cos(a * 2) * 0.4, Math.atan2(Math.cos(a), -Math.sin(a) * 0.3), 0); } else { const L2 = (AQR.z0 - AQR.z1) / 2 - 2; b.m.position.set(Math.cos(a) * b.rx, b.y + Math.sin(a * 1.7) * 0.5, Math.sin(a) * L2); b.m.rotation.y = Math.atan2(-Math.sin(a) * b.rx, Math.cos(a) * L2); if (b.n === 'sea-manta') { b.m.position.x = Math.cos(a) * 1.5; b.m.rotation.z = Math.sin(t * 1.2) * 0.25; } if (b.n === 'turtle') b.m.userData.fl.forEach((f, i) => { f.rotation.z = Math.sin(t * 2 + i) * 0.4; }); } });
    AQR.jelly.forEach((j) => { j.ph += dt; const s = 1 + Math.sin(j.ph * 2.2) * 0.15; j.b.scale.set(s, 1 / s, s); j.g.position.y = j.y0 + Math.sin(j.ph * 0.5) * 0.6; j.b.material.color.setHSL((t * 0.03 + j.ph * 0.01) % 1, 0.7, 0.7); });
    (AQR.kelp || []).forEach((k) => { const p = k.k.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const y = k.base[i * 3 + 1]; p.setX(i, k.base[i * 3] + Math.sin(t * 0.8 + y * 0.5 + k.ph) * y * 0.06); } p.needsUpdate = true; });
  }
  if (inR || !P.out) return;
  if (!camNear(-222, 254, 340)) return;
  ZA.forEach((a) => { const p = a.g.position, vis = camNear(p.x, p.z, 150); a.g.visible = vis; if (vis) { a.upd(dt, t); if (a.g.position.y < Y - 0.5 && !a.swim) a.g.position.y = Y; } });
  if (SP.water) SP.water.material.opacity = 0.7 + Math.sin(t) * 0.03;
  // the tennis coach shuffles along the baseline
  if (SP.opp) { const o = SP.opp.p; o.z = SP.opp.z0 + Math.sin(t * 0.9) * 3.2; o.speed = Math.abs(Math.cos(t * 0.9)) * 2.4; o.h = -PI / 2; }
  // the ice: you glide when you skate on it
  const RK = SP.rink, on = ICE() && x_in(P.x, P.z, RK) && !C.ride; if (SP.ice) SP.ice.material.color.setHex(ICE() ? 0xffffff : 0x9aa4aa);
  const sk = SP.sk || (SP.sk = { px: P.x, pz: P.z, gx: 0, gz: 0, on: false });
  if (on) { const vx = (P.x - sk.px) / Math.max(dt, 1e-3), vz = (P.z - sk.pz) / Math.max(dt, 1e-3); if (Math.hypot(vx, vz) > 0.4) { sk.gx = lerp(sk.gx, vx, Math.min(1, dt * 1.5)); sk.gz = lerp(sk.gz, vz, Math.min(1, dt * 1.5)); } P.x += sk.gx * dt * 0.75; P.z += sk.gz * dt * 0.75; sk.gx *= 1 - dt * 0.55; sk.gz *= 1 - dt * 0.55; C.collide(P); if (!sk.on) C.toast('⛸  You\'re on the ice — glide!', 2000); }
  else { sk.gx = sk.gz = 0; } sk.on = on; sk.px = P.x; sk.pz = P.z;
}
const x_in = (x, z, r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;

/* ════════════════════ INIT ════════════════════ */
TB.init = async function (api) {
  C = api; THREE = api.THREE; if (!active() || !window.TownSouth || !TownSouth.lib || !TownSouth.G) return;
  S = TownSouth.lib(); LB = TownLife.lib(); PL = TownPlaces.lib();
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  try { await TownPlus.Models.need(['an-wolf', 'an-deer', 'an-stag', 'an-alpaca', 'an-donkey', 'car-van', 'car-taxi']); } catch (e) {}
  G = new THREE.Group(); G.name = 'bayside'; C.scene.add(G); BC = new THREE.Group(); BC.position.y = Y; G.add(BC); TB.G = G;
  const n0 = S.LAMPS.length; S.setBase(Y);
  const tryB = (n, f) => { try { f(); } catch (e) { console.warn('[bay] ' + n, e); } };
  tryB('deck', deck); let E = null; tryB('zoo', () => { E = zoo(); }); tryB('aquarium', aquarium); tryB('sports', sports); tryB('boardwalk', boardwalk); tryB('gardens', gardens); tryB('rooms', makeRooms);
  S.setBase(0);
  if (E) try { await zooAnimals(E); } catch (e) { console.warn('[bay] animals', e); }
  tryB('life', life);
  tryB('lamps', () => S.lamps(G, S.LAMPS.slice(n0)));
  // doors
  const ent = (at, label, room, h) => { room.out = [at[0], at[1], h]; PL.ENTRANCES.push({ x: at[0], z: at[1], r: 2.4, label, run: () => PL.fadeGo('', () => PL.Inside.enter(room)) }); };
  if (ROOMS.aqua && AQ.door) ent(AQ.door, '🐠  Go into the aquarium', ROOMS.aqua, 0);
  if (ROOMS.gym && SP.door) ent([SP.door[0], SP.door[1] - 4], '🏋️  Go into the gym', ROOMS.gym, -PI / 2);
  if (ROOMS.bowl && SP.door) ent([SP.door[0], SP.door[1] + 4], '🎳  Go bowling', ROOMS.bowl, -PI / 2);
  // the old west sea wall goes on a little, and the zoo's old travel spot now points here
  S.col(-192, 102, -190, 108.4, { edge: true });
  const zt = (C.TELE || []).find((q) => q.id === 'zoo'); if (zt) { zt.x = -204; zt.z = 167; zt.yaw = -PI / 2; zt.label = '🦁  Bayside Zoo'; }
  [['🐠 Bayside Aquarium', -163, 137, PI], ['🏀 Bayside Sports', -188, 198, PI / 2], ['⛳ Bayside Links', -212, 330, -PI / 2], ['🎡 The boardwalk & pier', -160, 330, 0]].forEach(([l, x, z, y]) => TownSouth.teleAdd(l, x, z, y));
  if (window.TownMap) { const M = TownMap; (M.areas = M.areas || []).push({ x0: BAY.x0, z0: BAY.z0, x1: BAY.x1, z1: BAY.z1, fill: '#cfc8b8' }, { x0: ZOO.x0, z0: ZOO.z0, x1: ZOO.x1, z1: ZOO.z1, fill: '#a8c07a' }, { x0: SP.range.x0, z0: SP.range.z0, x1: SP.range.x1, z1: SP.range.z1, fill: '#8cc070' }, { x0: PIER.x0, z0: PIER.z0, x1: PIER.x1, z1: PIER.z1, fill: '#9a7a5a' });
    (M.extraPlaces = M.extraPlaces || []).push({ name: '🦁 Bayside Zoo', x: -206, z: 167 }, { name: '🐠 Aquarium', x: -163, z: 136 }, { name: '🏀 Sports & lido', x: -176, z: 186 }, { name: '⛳ Golf', x: -212, z: 330 }, { name: '🎡 Boardwalk & pier', x: -160, z: 350 }); (M.labels = M.labels || []).push(['Bayside', -224, 104]); }
  if (window.TownPerf && TownPerf.cull) TownPerf.cull(G, -222, 300, 460);
  C.candidateHooks.unshift(() => { try { return candidates(); } catch (e) { return null; } });
  C.frameHooks.push((dt, now) => { try { step(Math.min(dt || 0.016, 0.1), now || performance.now()); } catch (e) { if (!TB._e) { TB._e = 1; console.warn('[bay] step', e); } } });
  window.__bay = TB;
};
})();
