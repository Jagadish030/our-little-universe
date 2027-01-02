/* ════════════════════════════════════════════════════════════════════════
   TOWN SOUTH — Southside, a new district south of the castle, across the
   railway and the river.

   • Castle Road runs from the ring road, over a level crossing on the Circle
     Line and a steel arch bridge across the river; Southside Avenue and
     Riverside Drive branch off it.
   • Along the avenue: the university, the library, the museum & art gallery
     (hung with your own photos), the church and the temple, the primary
     school, a park with a playground and a dog park, the pet shop and the vet,
     and two streets of family homes, some of them for sale.
   • Across the river: the sports centre (gym and bowling), basketball and
     tennis courts and an outdoor heated lido.

   With Graphics Off nothing here is built and the town is exactly as before.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
'use strict';
const TS = window.TownSouth = {};
let C, THREE, LB, PL, TM, TPl;
const PI = Math.PI, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
let seed = 4242; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), RR = (a, b) => a + R() * (b - a), RP = (a) => a[Math.floor(R() * a.length)];
const MOBILE = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
const active = () => !!(window.TownRail && TownRail.active && TownRail.active());
TS.active = active;

/* ── small helpers ── */
const DECKS = [];        // { x0, x1, z0, z1, y(x, z) } — bridges you walk and drive over
TS.deck = (x, z) => { for (const p of POOLS) if (p.floor && x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) return p.floor(x, z); let y = 0; for (const d of DECKS) if (x > d.x0 && x < d.x1 && z > d.z0 && z < d.z1) y = Math.max(y, d.y(x, z)); return y; };
const POOLS = [];        // { x0, x1, z0, z1, depth }
const hour = () => LB.hour(), dark = () => LB.dark() * (window.TOWN_GRID == null ? 1 : window.TOWN_GRID), weekend = () => LB.weekend();
const solids = [];       // tall boxes for the suits to land on and climb
const cvTex = (w, h, draw, rep) => PL.cvTex(w, h, draw, rep);
const col = (x1, z1, x2, z2, o) => PL.col(x1, z1, x2, z2, o);
const std = (o) => LB.std(o), env = (m) => LB.envMat(m);
const MAT = {};
function mats() {
  MAT.v = std(); MAT.vg = env(std({ metalness: 0.55, roughness: 0.3 })); MAT.vm = std({ roughness: 0.85, metalness: 0 });
  MAT.glass = env(new THREE.MeshStandardMaterial({ color: 0x9fb8c6, metalness: 0.7, roughness: 0.08, transparent: true, opacity: 0.55 }));
  MAT.lampOn = new THREE.MeshStandardMaterial({ color: 0xfff2d8, emissive: 0xffe2b0, emissiveIntensity: 0 });
}
const NIGHT_MATS = [];   // materials whose glow follows the dark
const night = (m, k) => { NIGHT_MATS.push({ m, k: k || 1 }); return m; };

/* ── a street: asphalt with real-size markings, kerbs, pavements and lamps ── */
const ROADTEX = {};
function roadTex(lanes) {
  if (ROADTEX[lanes]) return ROADTEX[lanes];
  const t = cvTex(256, 512, (g, w, h) => {
    PL.noiseFill(g, w, h, '#3b3d42', 0.09, 9000);
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(20,20,22,.18)'; g.fillRect(Math.random() * w, Math.random() * h, 2 + Math.random() * 30, 1 + Math.random() * 3); }
    g.fillStyle = '#e9e6dc'; g.fillRect(10, 0, 5, h); g.fillRect(w - 15, 0, 5, h);                     // edge lines
    g.fillStyle = '#e8c64a'; if (lanes) { g.fillRect(w / 2 - 6, 0, 4, h); g.fillRect(w / 2 + 2, 0, 4, h); } else for (let y = 0; y < h; y += 128) g.fillRect(w / 2 - 3, y, 6, 64);   // centre line
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; ROADTEX[lanes] = t; return t;
}
const PAVE = {};
function paveTex() {
  if (PAVE.t) return PAVE.t;
  PAVE.t = cvTex(256, 256, (g, w, h) => { PL.noiseFill(g, w, h, '#b9b3a6', 0.06, 4000); g.strokeStyle = 'rgba(90,84,74,.45)'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); } for (let j = 0; j < 4; j++) for (let i = 0; i <= 4; i++) { const x = i * 64 + (j % 2 ? 32 : 0); g.beginPath(); g.moveTo(x, j * 64); g.lineTo(x, j * 64 + 64); g.stroke(); } });
  PAVE.t.wrapS = PAVE.t.wrapT = THREE.RepeatWrapping; return PAVE.t;
}
// a flat ribbon from a to b, built in world space so its ends can sit at different heights (ramps)
function strip(g, ax, az, bx, bz, w, map, y, repU, repV, mat, yb) {
  const L = Math.hypot(bx - ax, bz - az) || 1, nx = -(bz - az) / L * w / 2, nz = (bx - ax) / L * w / 2, y2 = yb == null ? y : yb;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([ax - nx, y, az - nz, ax + nx, y, az + nz, bx - nx, y2, bz - nz, bx + nx, y2, bz + nz], 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, repU, 0, 0, repV, repU, repV], 2)); geo.setIndex([0, 2, 1, 1, 2, 3]); geo.computeVertexNormals();
  if (geo.attributes.normal.getY(0) < 0) geo.setIndex([0, 1, 2, 1, 3, 2]), geo.computeVertexNormals();
  const m = mat || new THREE.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0 }); if (!mat && map) { map.wrapS = map.wrapT = THREE.RepeatWrapping; }
  const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; g.add(mesh); return mesh;
}
let BASEY = 0;   // the height of the ground being built on (the Bayside deck stands 1.2 m above the sea)
const LAMPS = [];
function lampPost(pt, x, z, ry) {   // a modern street lamp: tapered pole, slim arm, flat LED head
  pt.cyl(x, 0, z, 0.09, 0.14, 7.6, 0x3a3f46, 10).box(x, 0, z, 0.5, 0.35, 0.5, 0x3a3f46);
  const ax = Math.sin(ry), az = Math.cos(ry); pt.add(new THREE.BoxGeometry(0.08, 0.08, 1.9), 0x3a3f46, x + ax * 0.95, 7.5, z + az * 0.95, 0, ry, 0);
  pt.add(new THREE.BoxGeometry(0.42, 0.12, 0.9), 0x2c3036, x + ax * 1.85, 7.42, z + az * 1.85, 0, ry, 0);
  LAMPS.push([x + ax * 1.85, 7.3 + BASEY, z + az * 1.85]);
}
function road(g, pts, w, o) {
  o = o || {}; const pt = new PL.Parts(), y = 0.035;
  for (let i = 1; i < pts.length; i++) {
    const [ax, az, ya] = pts[i - 1], [bx, bz, yb] = pts[i], L = Math.hypot(bx - ax, bz - az), dx = (bx - ax) / L, dz = (bz - az) / L, nx = -dz, nz = dx, y0 = (ya || 0) + y, y1 = (yb || 0) + y;
    if (!o.noRoad) strip(g, ax, az, bx, bz, w, roadTex(!!o.double), y0, 1, L / 16, null, y1);
    if (o.walk !== false) [-1, 1].forEach((s) => {
      const off = w / 2 + 1.6; if (o.noSide && o.noSide(s)) return;
      if (!o.noWalk || !o.noWalk(i)) strip(g, ax + nx * off * s, az + nz * off * s, bx + nx * off * s, bz + nz * off * s, 3.2, paveTex(), 0.11 + (ya || 0), 3.2 / 2, L / 2, null, 0.11 + (yb || 0));
      // kerb stones and a lamp every 30 m
      pt.add(new THREE.BoxGeometry(0.22, 0.16, Math.hypot(L, (yb || 0) - (ya || 0))).rotateX(-Math.atan2((yb || 0) - (ya || 0), L)), 0xb7b1a4, ax + dx * L / 2 + nx * (w / 2) * s, 0.08 + ((ya || 0) + (yb || 0)) / 2, az + dz * L / 2 + nz * (w / 2) * s, 0, Math.atan2(dx, dz), 0);
      if (!o.noLamps && !ya && !yb) for (let u = 12 + (s > 0 ? 15 : 0); u < L - 6; u += 30) { const lx = ax + dx * u + nx * (w / 2 + 0.6) * s, lz = az + dz * u + nz * (w / 2 + 0.6) * s; lampPost(pt, lx, lz, Math.atan2(-nx * s, -nz * s)); col(lx - 0.15, lz - 0.15, lx + 0.15, lz + 0.15, { soft: true }); }
    });
  }
  pt.mesh(MAT.v, g);
  if (window.TownMap && !o.noMap) (TownMap.extraRoads = TownMap.extraRoads || []).push({ pts: pts.map((q) => [q[0], q[1]]), w, noCars: !!o.noCars });
}

/* ── façades: painted to the building's real size, with windows that light up at night ── */
function facade(w, h, o) {
  o = o || {}; const PX = 40, W = Math.min(1024, Math.ceil(w * PX)), H = Math.min(1024, Math.ceil(h * PX)), sx = W / w, sy = H / h;
  const draw = (lit) => (g) => {
    if (!lit) {
      const base = o.wall || '#cdbfa6'; PL.noiseFill(g, W, H, base, 0.07, W * H / 14);
      if (o.brick) { g.strokeStyle = 'rgba(70,40,30,.28)'; g.lineWidth = 1; for (let y = 0; y < H; y += 0.075 * sy * 2) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); for (let x = ((y / (0.15 * sy)) | 0) % 2 ? 0 : 0.12 * sx; x < W; x += 0.24 * sx) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 0.15 * sy); g.stroke(); } } }
      if (o.stone) { g.strokeStyle = 'rgba(80,70,60,.22)'; g.lineWidth = 1.5; for (let y = 0; y < H; y += 0.45 * sy) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); for (let x = ((y / (0.45 * sy)) | 0) % 2 ? 0 : 0.5 * sx; x < W; x += 1.0 * sx) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 0.45 * sy); g.stroke(); } } }
      g.fillStyle = o.plinth || 'rgba(0,0,0,.14)'; g.fillRect(0, H - 0.6 * sy, W, 0.6 * sy);
      if (o.band) { g.fillStyle = o.band; for (let f = 1; f < (o.floors || 1); f++) g.fillRect(0, H - f * (h / (o.floors || 1)) * sy - 0.15 * sy, W, 0.18 * sy); }
      g.fillStyle = o.cornice || 'rgba(255,255,255,.35)'; g.fillRect(0, 0, W, 0.35 * sy);
    } else { g.fillStyle = '#000'; g.fillRect(0, 0, W, H); }
    const fl = o.floors || Math.max(1, Math.round(h / 3.6)), bays = o.bays || Math.max(1, Math.round(w / 3.2)), ww = (o.winW || 1.3) * sx, wh = (o.winH || 1.7) * sy;
    for (let f = 0; f < fl; f++) for (let b = 0; b < bays; b++) {
      const cx = (b + 0.5) * W / bays, cy = H - (f + 0.55) * H / fl - 0.15 * sy;
      if (o.door && f === 0 && b === Math.floor(bays / 2)) { if (!lit) { g.fillStyle = o.doorCol || '#3a2a20'; g.fillRect(cx - 0.9 * sx, H - 2.6 * sy, 1.8 * sx, 2.6 * sy - 0.6 * sy); g.fillStyle = 'rgba(255,255,255,.25)'; g.fillRect(cx - 0.9 * sx, H - 2.7 * sy, 1.8 * sx, 0.12 * sy); } else { g.fillStyle = 'rgba(255,214,150,.55)'; g.fillRect(cx - 0.7 * sx, H - 2.4 * sy, 1.4 * sx, 1.2 * sy); } continue; }
      const on = lit && ((b * 7 + f * 13 + (o.seed || 0)) % 10) < (o.litK || 6);
      if (!lit) {
        g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(cx - ww / 2 - 3, cy - wh / 2 - 3, ww + 6, wh + 6);
        const gr = g.createLinearGradient(0, cy - wh / 2, 0, cy + wh / 2); gr.addColorStop(0, o.glassTop || '#7f97a8'); gr.addColorStop(1, o.glassBot || '#2e3c48'); g.fillStyle = gr;
        if (o.arch) { g.beginPath(); g.moveTo(cx - ww / 2, cy + wh / 2); g.lineTo(cx - ww / 2, cy - wh / 2 + ww / 2); g.arc(cx, cy - wh / 2 + ww / 2, ww / 2, PI, 0); g.lineTo(cx + ww / 2, cy + wh / 2); g.closePath(); g.fill(); } else g.fillRect(cx - ww / 2, cy - wh / 2, ww, wh);
        g.strokeStyle = 'rgba(240,240,236,.75)'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx, cy - wh / 2); g.lineTo(cx, cy + wh / 2); g.moveTo(cx - ww / 2, cy); g.lineTo(cx + ww / 2, cy); g.stroke();
        g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(cx - ww / 2 - 4, cy + wh / 2 + 2, ww + 8, 4);
      } else if (on) { g.fillStyle = o.warm === false ? '#cfe2ff' : '#ffd9a0'; g.fillRect(cx - ww / 2, cy - wh / 2, ww, wh); }
    }
  };
  const map = cvTex(W, H, draw(false)), em = cvTex(W, H, draw(true));
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.85, metalness: 0, emissive: 0xffffff, emissiveMap: em, emissiveIntensity: 0 }); night(m, 0.9); return m;
}
// a building on the ground: walls painted to scale on all four sides, a roof, a plinth; a solid you bump into
function building(g, o) {
  const { x, z, w, d, h } = o, side = facade(d, h, Object.assign({}, o.fac, { door: false, seed: 3 })), front = facade(w, h, Object.assign({}, o.fac, { door: o.door !== false })), back = facade(w, h, Object.assign({}, o.fac, { door: false, seed: 7 }));
  const roofM = new THREE.MeshStandardMaterial({ color: o.roofCol || 0x6c6a66, roughness: 0.9 });
  // faces: +x, -x, +y, -y, +z, -z — the front faces +z in the building's own frame
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [side, side, roofM, roofM, front, back]); box.position.y = h / 2; box.castShadow = true; box.receiveShadow = true;
  const bg = new THREE.Group(); bg.position.set(x, 0, z); bg.rotation.y = o.ry || 0; bg.add(box); g.add(bg);
  const pt = new PL.Parts(); pt.box(0, 0, 0, w + 0.4, 0.45, d + 0.4, o.plinthCol || 0x8c877e);
  if (o.roof === 'gable') { const s = new THREE.Shape(); s.moveTo(-w / 2 - 0.5, 0); s.lineTo(0, o.rise || w * 0.32); s.lineTo(w / 2 + 0.5, 0); s.closePath(); const gg = new THREE.ExtrudeGeometry(s, { depth: d + 1, bevelEnabled: false }); gg.translate(0, 0, -(d + 1) / 2); pt.add(gg, o.roofCol || 0x5a3d32, 0, h, 0); }
  else if (o.roof === 'hip') { const gg = new THREE.ConeGeometry(Math.hypot(w, d) / 2 + 0.6, o.rise || 4, 4, 1); gg.rotateY(PI / 4); gg.scale(w / Math.hypot(w, d) * 1.414, 1, d / Math.hypot(w, d) * 1.414); pt.add(gg, o.roofCol || 0x5a3d32, 0, h + (o.rise || 4) / 2, 0); }
  else { pt.box(0, h, 0, w + 0.3, 0.7, d + 0.3, o.parapetCol || 0xb8b2a6); pt.box(0, h + 0.05, 0, w - 0.6, 0.7, d - 0.6, 0x55524d); }
  if (o.canopy !== false && o.door !== false) pt.box(0, 2.9, d / 2 + 1.1, Math.min(6, w * 0.4), 0.18, 2.2, 0x2c3036).box(-Math.min(6, w * 0.4) / 2 + 0.1, 0, d / 2 + 2.05, 0.1, 2.9, 0.1, 0x2c3036).box(Math.min(6, w * 0.4) / 2 - 0.1, 0, d / 2 + 2.05, 0.1, 2.9, 0.1, 0x2c3036);
  if (o.steps !== false && o.door !== false) for (let k = 0; k < 3; k++) pt.box(0, 0, d / 2 + 0.3 + k * 0.35, 4.2, 0.45 - k * 0.15, 0.4, 0xb8b2a6);
  // stone that stands out from the wall, so the light and shade fall on it: corner piers, a course between the floors, window sills and lintels
  { const F = o.fac || {}, fl = F.floors || Math.max(1, Math.round(h / 3.6)), ww = F.winW || 1.3, wh = F.winH || 1.7, c0 = new THREE.Color(F.wall || '#cdbfa6'), tr = F.brick ? 0xd8cbb4 : c0.clone().lerp(new THREE.Color(0xffffff), 0.28).getHex(), sl = F.brick ? 0xcfc2ac : c0.clone().multiplyScalar(0.82).getHex();
    const sw = Math.min(w * 0.6, 14) / 2 + 0.3, sy = o.signY || Math.min(h - 0.8, 4.6), sh = Math.min(w * 0.6, 14) * 0.078 + 0.15;
    [-1, 1].forEach((a) => [-1, 1].forEach((b) => pt.box(a * (w / 2 - 0.2), 0, b * (d / 2 - 0.2), 0.56, h, 0.56, tr)));
    if (o.roof) pt.box(0, h - 0.28, 0, w + 0.3, 0.28, d + 0.3, tr);
    for (let f = 1; f < fl; f++) { const y = f * h / fl - 0.14; if (!(o.sign && y < sy + sh && y + 0.2 > sy - sh)) pt.box(0, y, d / 2, w, 0.2, 0.16, tr); pt.box(0, y, -d / 2, w, 0.2, 0.16, tr).box(w / 2, y, 0, 0.16, 0.2, d, tr).box(-w / 2, y, 0, 0.16, 0.2, d, tr); }
    const row = (len, n, door, put) => { for (let f = 0; f < fl; f++) for (let b = 0; b < n; b++) { if (door && f === 0 && b === Math.floor(n / 2)) continue; put(((b + 0.5) / n - 0.5) * len, (f + 0.55) * h / fl + 0.15); } };
    const bw = F.bays || Math.max(1, Math.round(w / 3.2)), bd = F.bays || Math.max(1, Math.round(d / 3.2)), W1 = Math.min(ww + 0.3, w / bw - 0.1), W2 = Math.min(ww + 0.3, d / bd - 0.1);
    row(w, bw, o.door !== false, (u, y) => { if (o.sign && Math.abs(u) < sw + W1 / 2 && y - wh / 2 < sy + sh && y + wh / 2 + 0.2 > sy - sh) return; pt.box(u, y - wh / 2 - 0.16, d / 2 + 0.05, W1, 0.13, 0.26, sl); if (!F.arch) pt.box(u, y + wh / 2 + 0.03, d / 2 + 0.02, W1, 0.16, 0.14, tr); });
    row(d, bd, false, (u, y) => [-1, 1].forEach((s) => pt.box(s * (w / 2 + 0.05), y - wh / 2 - 0.16, u, 0.26, 0.13, W2, sl))); }
  pt.mesh(MAT.v, bg);
  if (o.sign) { const s = PL.sign([o.sign], { w: 1024, h: 160, bg: o.signBg || '#1f2a36', size: 78 }, Math.min(w * 0.6, 14), Math.min(w * 0.6, 14) * 0.156); s.position.set(0, o.signY || Math.min(h - 0.8, 4.6), d / 2 + 0.06); bg.add(s); }
  // world-space footprint
  const c = Math.abs(Math.cos(o.ry || 0)), sn = Math.abs(Math.sin(o.ry || 0)), hw = (w * c + d * sn) / 2, hd = (w * sn + d * c) / 2;
  col(x - hw, z - hd, x + hw, z + hd, { top: h + BASEY }); solids.push({ x1: x - hw, x2: x + hw, z1: z - hd, z2: z + hd, top: h + BASEY + (o.roof ? 3 : 0.7) });
  const fx = Math.sin(o.ry || 0), fz = Math.cos(o.ry || 0);
  return { g: bg, door: [x + fx * (d / 2 + 1.4), z + fz * (d / 2 + 1.4)], face: Math.atan2(fx, fz), fx, fz };
}
// an entrance: walk up to the door and go in
function entrance(at, label, room, outH) {
  room.out = [at[0], at[1], outH];
  PL.ENTRANCES.push({ x: at[0], z: at[1], r: 2.4, label, run: () => PL.fadeGo('', () => PL.Inside.enter(room)) });
}
function treeRow(g, pts, h) { const pt = new PL.Parts(); pts.forEach(([x, z]) => { PL.treeParts(pt, x, z, h || RR(7, 10)); col(x - 0.3, z - 0.3, x + 0.3, z + 0.3, { soft: true }); }); pt.mesh(MAT.vm, g); }
function lawn(g, x0, z0, x1, z1, y, stripes) {
  const t = cvTex(256, 256, (gg, w, h) => { for (let i = 0; i < 8; i++) { gg.fillStyle = stripes && i % 2 ? '#5d9a4a' : '#67a552'; gg.fillRect(0, i * 32, w, 32); } for (let k = 0; k < 2400; k++) { gg.fillStyle = 'rgba(' + (40 + Math.random() * 40 | 0) + ',' + (90 + Math.random() * 60 | 0) + ',40,.25)'; gg.fillRect(Math.random() * w, Math.random() * h, 1.5, 3); } }, [(x1 - x0) / 20, (z1 - z0) / 20]);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshStandardMaterial({ map: t, roughness: 0.95 })); m.rotation.x = -PI / 2; m.position.set((x0 + x1) / 2, y || 0.02, (z0 + z1) / 2); m.receiveShadow = true; g.add(m); return m;
}
function paving(g, x0, z0, x1, z1, y) { const t = paveTex().clone(); t.needsUpdate = true; t.repeat.set((x1 - x0) / 2, (z1 - z0) / 2); const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 })); m.rotation.x = -PI / 2; m.position.set((x0 + x1) / 2, y || 0.06, (z0 + z1) / 2); m.receiveShadow = true; g.add(m); return m; }
function fence(pt, x0, z0, x1, z1, gaps, colr, hgt, noCol) {   // a painted metal railing round a rectangle; gaps: { N:[a,b], S:..., E:..., W:... } along the side
  const c = colr || 0x2d3a33, H = hgt || 1.2, seg = (ax, az, bx, bz) => { const L = Math.hypot(bx - ax, bz - az); if (L < 0.1) return; const ry = Math.atan2(bx - ax, bz - az); pt.add(new THREE.BoxGeometry(0.05, 0.06, L), c, (ax + bx) / 2, H, (az + bz) / 2, 0, ry, 0); pt.add(new THREE.BoxGeometry(0.05, 0.05, L), c, (ax + bx) / 2, 0.15, (az + bz) / 2, 0, ry, 0); for (let u = 0; u <= L; u += 0.14) pt.add(new THREE.BoxGeometry(0.025, H - 0.15, 0.025), c, ax + (bx - ax) * u / L, 0.15 + (H - 0.15) / 2, az + (bz - az) * u / L); if (!noCol) col(Math.min(ax, bx) - 0.06, Math.min(az, bz) - 0.06, Math.max(ax, bx) + 0.06, Math.max(az, bz) + 0.06); };
  const side = (ax, az, bx, bz, gp) => { if (!gp) { seg(ax, az, bx, bz); return; } const L = Math.hypot(bx - ax, bz - az), t0 = gp[0] / L, t1 = gp[1] / L; seg(ax, az, ax + (bx - ax) * t0, az + (bz - az) * t0); seg(ax + (bx - ax) * t1, az + (bz - az) * t1, bx, bz); };
  gaps = gaps || {}; side(x0, z0, x1, z0, gaps.N); side(x0, z1, x1, z1, gaps.S); side(x0, z0, x0, z1, gaps.W); side(x1, z0, x1, z1, gaps.E);
}

/* ── townsfolk who walk real routes (pavements, park paths, the zoo), with a pause at each end ── */
const Walk = {
  list: [],
  add(path, o) {
    o = o || {}; if (!LB || !LB.People) return null; const k = Math.floor(R() * (path.length - 1)), t = R();
    const p = LB.People.add(Object.assign({ x: path[k][0], z: path[k][1], h: 0, dress: R() < 0.45 }, o.look || {})); if (!p) return null;
    const w = { p, path, i: k, dir: R() < 0.5 ? 1 : -1, t, sp: o.sp || RR(1.05, 1.45), wait: 0, y: o.y, loop: !!o.loop, when: o.when, off: o.off || 0, dwell: o.dwell || [2, 9] };
    this.list.push(w); return w;
  },
  step(dt) {
    const P = C.player, h = hour();
    for (const w of this.list) {
      const p = w.p, on = !w.when || w.when(h); p.hidden = !on || !!(C.KIT && C.KIT.inShop && !w.inside); if (p.hidden) continue;
      const dx0 = p.x - P.x, dz0 = p.z - P.z; if (dx0 * dx0 + dz0 * dz0 > 300 * 300) continue;   // far away: nobody is watching
      if (w.wait > 0) { w.wait -= dt; p.speed = 0; continue; }
      let n = w.i + w.dir; if (n < 0 || n >= w.path.length) { if (w.loop) n = (n + w.path.length) % w.path.length; else { w.dir = -w.dir; w.wait = RR(w.dwell[0], w.dwell[1]); continue; } }
      const a = w.path[w.i], b = w.path[n], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; w.t += w.sp * dt / L;
      if (w.t >= 1) { w.t = 0; w.i = n; if (R() < 0.08) w.wait = RR(1, 4); continue; }
      const nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;   // keep to one side of the path
      p.x = a[0] + (b[0] - a[0]) * w.t + nx * w.off * w.dir; p.z = a[1] + (b[1] - a[1]) * w.t + nz * w.off * w.dir; p.y = w.y != null ? w.y : TS.deck(p.x, p.z);
      p.h = Math.atan2(b[0] - a[0], b[1] - a[1]); p.speed = w.sp;
    }
  },
};
TS.Walk = Walk;

/* ── animals: the kit's animated ones, and hand-built exotics with a real gait ── */
const ANIMALS = [];
const skinTex = (base, v, w, h, extra) => cvTex(w || 256, h || 256, (g, W, H) => { PL.noiseFill(g, W, H, base, v || 0.12, W * H / 6); if (extra) extra(g, W, H); });
function zebraTex() { return cvTex(512, 256, (g, W, H) => { g.fillStyle = '#f1ede4'; g.fillRect(0, 0, W, H); g.fillStyle = '#16161a'; for (let i = 0; i < 26; i++) { const x0 = i * W / 26 + RR(-3, 3); g.beginPath(); for (let y = 0; y <= H; y += 8) g.lineTo(x0 + Math.sin(y / 22 + i) * 7, y); for (let y = H; y >= 0; y -= 8) g.lineTo(x0 + 6 + Math.sin(y / 20 + i * 1.3) * 6 + (y / H) * 3, y); g.fill(); } }); }
function giraffeTex() { return cvTex(512, 512, (g, W, H) => { g.fillStyle = '#efe0bc'; g.fillRect(0, 0, W, H); const pts = []; for (let i = 0; i < 90; i++) pts.push([R() * W, R() * H]); for (let y = 0; y < H; y += 3) for (let x = 0; x < W; x += 3) { let a = 1e9, b = 1e9; for (const q of pts) { const d = (q[0] - x) ** 2 + (q[1] - y) ** 2; if (d < a) { b = a; a = d; } else if (d < b) b = d; } if (Math.sqrt(b) - Math.sqrt(a) > 4.5) { g.fillStyle = 'rgb(' + (150 + R() * 20 | 0) + ',' + (88 + R() * 14 | 0) + ',40)'; g.fillRect(x, y, 3, 3); } } }); }
function ellip(rx, ry, rz, seg) { const g = new THREE.SphereGeometry(1, seg || 18, Math.max(10, (seg || 18) * 0.7 | 0)); g.scale(rx, ry, rz); return g; }
function limbGeo(len, r1, r2) { const g = new THREE.CylinderGeometry(r1, r2, len, 10); g.translate(0, -len / 2, 0); return g; }
/* a tiny sculptor: round-ended limbs melted together into one smooth skin (surface nets over a distance field).
   list: [[x,y,z,r],[x,y,z,r]|null]; k: how softly they blend; colr(x,y,z,n) shades each point; each shape is made once and shared */
const FORM = {}, SKIN = {};
function sculpt(list, k, cell, colr, o) {
  o = o || {}; const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; list.forEach(([p, q]) => [p, q || p].forEach((v) => { for (let i = 0; i < 3; i++) { b[i] = Math.min(b[i], v[i] - v[3]); b[i + 3] = Math.max(b[i + 3], v[i] + v[3]); } })); const pad = k * 0.3 + cell * 2, nx = Math.ceil((b[3] - b[0] + pad * 2) / cell) + 1, ny = Math.ceil((b[4] - b[1] + pad * 2) / cell) + 1, nz = Math.ceil((b[5] - b[2] + pad * 2) / cell) + 1, ox = b[0] - pad, oy = b[1] - pad, oz = b[2] - pad;
  const D = (x, y, z) => { let d = 1e9; for (const [p, q] of list) { let t = 0, r = p[3], px = p[0], py = p[1], pz = p[2]; if (q) { const ax = q[0] - px, ay = q[1] - py, az = q[2] - pz; t = clamp(((x - px) * ax + (y - py) * ay + (z - pz) * az) / (ax * ax + ay * ay + az * az || 1), 0, 1); px += ax * t; py += ay * t; pz += az * t; r += (q[3] - r) * t; } const e = Math.sqrt((x - px) ** 2 + (y - py) ** 2 + (z - pz) ** 2) - r, h = Math.max(k - Math.abs(d - e), 0) / k; d = Math.min(d, e) - h * h * k * 0.25; } if (o.fur) d += o.fur * Math.sin(x * 47 + y * 13) * Math.sin(y * 41 + z * 17) * Math.sin(z * 43 + x * 19); if (o.floor != null) d = Math.max(d, o.floor - y); return d; };
  const F = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), I = (i, j, l) => i + nx * (j + ny * l); for (let l = 0; l < nz; l++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) F[I(i, j, l)] = D(ox + i * cell, oy + j * cell, oz + l * cell);
  const pos = [], ix = [], E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  for (let l = 0; l < nz - 1; l++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const v = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => F[I(i + (c & 1), j + (c >> 1 & 1), l + (c >> 2))]); let m = 0; v.forEach((q, c) => { if (q < 0) m |= 1 << c; }); if (!m || m === 255) continue; let n = 0, X = 0, Y = 0, Z = 0; E.forEach(([s, e]) => { if ((v[s] < 0) === (v[e] < 0)) return; const t = v[s] / (v[s] - v[e]); X += lerp(s & 1, e & 1, t); Y += lerp(s >> 1 & 1, e >> 1 & 1, t); Z += lerp(s >> 2, e >> 2, t); n++; }); id[I(i, j, l)] = pos.length / 3; pos.push(ox + (i + X / n) * cell, oy + (j + Y / n) * cell, oz + (l + Z / n) * cell); }
  const quad = (a, c, d, e, flip) => { if (a < 0 || c < 0 || d < 0 || e < 0) return; if (flip) ix.push(a, d, c, a, e, d); else ix.push(a, c, d, a, d, e); };
  for (let l = 1; l < nz - 1; l++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const s = F[I(i, j, l)] < 0; if (s !== F[I(i + 1, j, l)] < 0) quad(id[I(i, j - 1, l - 1)], id[I(i, j, l - 1)], id[I(i, j, l)], id[I(i, j - 1, l)], !s); if (s !== F[I(i, j + 1, l)] < 0) quad(id[I(i - 1, j, l - 1)], id[I(i - 1, j, l)], id[I(i, j, l)], id[I(i, j, l - 1)], !s); if (s !== F[I(i, j, l + 1)] < 0) quad(id[I(i - 1, j - 1, l)], id[I(i, j - 1, l)], id[I(i, j, l)], id[I(i - 1, j, l)], !s); }
  const N = [], CO = [], UV = [], n = { x: 0, y: 0, z: 0 }, h = cell * 0.35, U = o.uv || 1.2; for (let i = 0; i < pos.length; i += 3) { const x = pos[i], y = pos[i + 1], z = pos[i + 2]; n.x = D(x + h, y, z) - D(x - h, y, z); n.y = D(x, y + h, z) - D(x, y - h, z); n.z = D(x, y, z + h) - D(x, y, z - h); const L = Math.hypot(n.x, n.y, n.z) || 1; n.x /= L; n.y /= L; n.z /= L; N.push(n.x, n.y, n.z); UV.push((z + Math.abs(x) * 0.55) / U, (y + Math.abs(x) * 0.25) / U); const c = colr ? colr(x, y, z, n) : [1, 1, 1]; CO.push(c[0], c[1], c[2]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(CO, 3)); g.setIndex(ix); return g;
}
function glue(list) {   // several shapes into one buffer
  const P = [], N = [], U = [], K = []; list.forEach((q) => { const g = q.index ? q.toNonIndexed() : q, c = g.attributes.color; P.push(...g.attributes.position.array); N.push(...g.attributes.normal.array); U.push(...g.attributes.uv.array); if (c) K.push(...c.array); else for (let i = 0; i < g.attributes.position.count * 3; i++) K.push(1); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); return g;
}
const furTex = (base, v) => skinTex(base, v, 512, 512, (g, W, H) => { for (let i = 0; i < 5200; i++) { const x = R() * W, y = R() * H, l = RR(6, 16); g.strokeStyle = R() < 0.5 ? 'rgba(40,24,10,' + RR(0.05, 0.2) + ')' : 'rgba(255,240,214,' + RR(0.05, 0.2) + ')'; g.lineWidth = RR(0.6, 1.4); g.beginPath(); g.moveTo(x, y); g.lineTo(x - l, y + RR(1, 6)); g.stroke(); } });
// builds one animal of a kind; parts hang off pivots so legs swing, necks bob and tails sway
function makeExotic(kind) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); const o = { g, body, legs: [], kind, spd: 1, ph: R() * 6, target: null, tmo: 0, eat: 0, y0: 0 };
  const M = (c, map, rough) => new THREE.MeshStandardMaterial({ color: c, map: map || null, roughness: rough == null ? 0.85 : rough, metalness: 0 });
  const add = (geo, m, x, y, z, par) => { const me = new THREE.Mesh(geo, m); me.position.set(x || 0, y || 0, z || 0); me.castShadow = true; (par || body).add(me); return me; };
  const piv = (x, y, z, par) => { const p = new THREE.Group(); p.position.set(x, y, z); (par || body).add(p); return p; };
  const mir = (l) => l.concat(l.map(([a, b, r]) => [[-a[0], a[1], a[2], a[3]], b && [-b[0], b[1], b[2], b[3]], r])), SK = (id, make, tint) => SKIN[id] || (SKIN[id] = new THREE.MeshStandardMaterial({ color: tint || 0xffffff, map: make(), vertexColors: true, roughness: 0.92, metalness: 0 }));
  const sc = (id, list, k, cell, colr, opt) => FORM[kind[0] === 'l' && kind[1] === 'i' ? 'lion' + id : kind + id] || (FORM[kind[0] === 'l' && kind[1] === 'i' ? 'lion' + id : kind + id] = sculpt(list, k, cell, colr, opt)), eyeM = SKIN.eye || (SKIN.eye = new THREE.MeshStandardMaterial({ color: 0x120c08, roughness: 0.08, metalness: 0.2 }));
  const eyes = (x, y, z, r, par) => [-1, 1].forEach((s) => add(new THREE.SphereGeometry(r, 10, 8), eyeM, s * x, y, z, par)), wrapT = (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
  const leg = (x, y, z, L, up, lo, m, ph, id, opt) => { const p = piv(x, y, z), kn = piv(0, -L * 0.52, 0, p); add(sc('u' + id, up, 0.06, opt.c, opt.col), m, 0, 0, 0, p); add(sc('l' + id, lo, 0.04, opt.c, opt.cl || opt.col, { floor: -L * 0.48 }), m, 0, 0, 0, kn); if (opt.hoof) add(new THREE.CylinderGeometry(opt.hoof * 0.92, opt.hoof * 1.15, 0.1, 12), opt.hm, 0, -L * 0.48 + 0.05, 0.012, kn); o.legs.push({ p, knee: kn, ph }); return p; };
  const G4 = (xs, zf, zb) => [[-xs, zf], [xs, zf], [-xs, zb], [xs, zb]];
  if (kind === 'elephant') {
    const sk = SK('ele', () => wrapT(skinTex('#a8a29b', 0.14, 512, 512, (gg, W, H) => { for (let i = 0; i < 900; i++) { gg.strokeStyle = 'rgba(52,46,42,' + RR(0.08, 0.3) + ')'; gg.lineWidth = RR(0.6, 1.8); gg.beginPath(); const x = R() * W, y = R() * H, v = R() < 0.35; gg.moveTo(x, y); gg.quadraticCurveTo(x + RR(-12, 12), y + RR(-7, 7), x + (v ? RR(-5, 5) : RR(-34, 34)), y + (v ? RR(-30, 30) : RR(-6, 6))); gg.stroke(); } }))), shade = (x, y, z, n) => { const k = 0.82 + 0.2 * n.y + (y < 1.1 ? -0.08 : 0); return [k * 1.02, k * 0.98, k * 0.94]; };
    add(sc('b', [[[0, 2.3, -0.9, 0.98], [0, 2.3, 0.8, 0.94]], [[0, 2.7, -0.8, 0.78], [0, 2.86, 0.4, 0.76]], [[0, 2.45, -1.35, 0.72], null], [[0, 2.72, 1.1, 0.74], [0, 2.9, 1.75, 0.56]]].concat(mir([[[0.45, 2.2, -1.25, 0.6], [0.62, 1.5, -1.3, 0.38]], [[0.45, 2.3, 1.1, 0.6], [0.62, 1.5, 1.28, 0.38]]])), 0.34, 0.11, shade), sk);
    const nk = piv(0, 2.9, 1.9); o.neck = nk; add(sc('h', [[[0, 0.1, -0.1, 0.6], [0, 0.28, 0.35, 0.52]], [[0, 0.0, 0.55, 0.4], [0, -0.32, 0.98, 0.25]], [[0, -0.36, 0.35, 0.24], [0, -0.62, 0.62, 0.1]]].concat(mir([[[0.2, 0.56, 0.2, 0.3], null], [[0.28, -0.08, 0.5, 0.3], [0.27, -0.3, 0.72, 0.14]]])), 0.2, 0.07, shade), sk, 0, 0, 0, nk);
    if (!FORM.ear) { const s = new THREE.Shape(); s.moveTo(0, 0.62); s.bezierCurveTo(0.4, 0.95, 1.05, 0.78, 1.12, 0.3); s.bezierCurveTo(1.16, -0.1, 0.92, -0.5, 0.62, -0.95); s.bezierCurveTo(0.45, -1.1, 0.3, -0.85, 0.16, -0.62); s.lineTo(0, -0.38); s.closePath(); const g2 = new THREE.ExtrudeGeometry(s, { depth: 0.035, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 18 }), p = g2.attributes.position, u = g2.attributes.uv, c = []; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, p.getZ(i) + Math.sin(x * 2.6) * 0.12 + Math.sin(y * 4 + x * 3) * 0.035 * x); u.setXY(i, x / 2.2, y / 2.2); const k = 0.86 - x * 0.06; c.push(k * 1.03, k * 0.97, k * 0.93); } g2.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g2.computeVertexNormals(); FORM.ear = g2; }
    const em = SKIN.ear || (SKIN.ear = sk.clone()); em.side = THREE.DoubleSide; [-1, 1].forEach((s) => { const h = piv(s * 0.46, 0.26, 0.02, nk), e = add(FORM.ear, em, 0, 0, 0, h); if (s < 0) e.rotation.y = PI; e.scale.setScalar(0.95); h.rotation.y = s * 0.5; (o.ears = o.ears || []).push(h); }); eyes(0.485, 0.06, 0.62, 0.045, nk);
    let par = piv(0, -0.3, 0.98, nk); o.trunk = []; for (let i = 0; i < 9; i++) { const L = 0.29, r = 0.245 - i * 0.019; const sg = FORM['tr' + i] || (FORM['tr' + i] = sculpt([[[0, 0, 0, r], [0, -L, 0, r - 0.019]]], 0.02, r * 0.3, shade)); add(sg, sk, 0, 0, 0, par); if (i % 1.5 < 1 || i > 5) o.trunk.push(par); par = piv(0, -L, 0, par); }
    o.trunk[0].rotation.x = 0.22; const ivory = M(0xefe6cf, null, 0.35), tc = FORM.tusk || (FORM.tusk = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.05, -0.32, 0.22), new THREE.Vector3(0.05, -0.46, 0.62), new THREE.Vector3(-0.02, -0.36, 0.98)]), 18, 0.062, 10)); [-1, 1].forEach((s) => { const t = add(tc, ivory, s * 0.27, -0.34, 0.72, nk); t.scale.x = s; const tip = add(new THREE.SphereGeometry(0.062, 10, 8), ivory, s * 0.25, -0.7, 1.7, nk); tip.scale.z = 1.8; });
    G4(0.66, 1.3, -1.3).forEach(([x, z], i) => leg(x, 2.0, z, 2.0, [[[0, 0.1, 0, 0.44], [0, -1.04, 0, 0.29]]], [[[0, 0, 0, 0.29], [0, -0.72, 0, 0.26]], [[0, -0.86, 0.04, 0.3], null]], sk, i === 0 || i === 3 ? 0 : PI, i < 2 ? 'f' : 'b', { c: 0.08, col: shade }));
    const nail = M(0xd8cfc0, null, 0.6); o.legs.forEach((L) => [-0.17, 0, 0.17].forEach((x) => { const n = add(new THREE.SphereGeometry(0.06, 8, 6), nail, x, -0.89, 0.31 - Math.abs(x) * 0.35, L.knee); n.scale.set(1, 0.9, 0.5); }));
    const tl = piv(0, 2.75, -1.98); add(limbGeo(1.05, 0.055, 0.03), sk, 0, 0, 0, tl); add(ellip(0.05, 0.16, 0.04), M(0x2a2624), 0, -1.1, 0, tl); tl.rotation.x = 0.22; o.tail = tl; o.spd = 0.9; o.scale = RR(0.9, 1.05);
  } else if (kind === 'giraffe' || kind === 'zebra') {
    const z = kind === 'zebra', sk = SK(kind, () => wrapT(z ? zebraTex() : giraffeTex())), dark = M(z ? 0x1a1a1c : 0x5a3a22), hoof = M(0x2a2420, null, 0.5), un = z ? 1.6 : 2.0, T = { uv: un }, shade = (x, y, zz, n) => { const k = 0.9 + 0.12 * n.y; return [k, k * 0.985, k * 0.95]; };
    FORM[kind + 'b'] = FORM[kind + 'b'] || sculpt((z ? [[[0, 1.24, 0.5, 0.31], [0, 1.2, -0.15, 0.33]], [[0, 1.27, -0.6, 0.31], null], [[0, 1.08, 0.1, 0.27], [0, 1.1, -0.35, 0.25]], [[0, 1.35, 0.6, 0.25], [0, 1.52, 0.88, 0.2]]].concat(mir([[[0.13, 1.18, 0.6, 0.2], [0.2, 0.86, 0.68, 0.1]], [[0.14, 1.2, -0.65, 0.22], [0.2, 0.86, -0.72, 0.11]]])) : [[[0, 2.36, 0.6, 0.48], [0, 2.22, -0.2, 0.44]], [[0, 2.16, -0.75, 0.38], null], [[0, 2.72, 0.6, 0.26], [0, 2.3, -0.5, 0.26]], [[0, 2.55, 0.8, 0.36], [0, 2.95, 1.05, 0.25]]].concat(mir([[[0.2, 2.25, 0.75, 0.27], [0.28, 1.7, 0.8, 0.12]], [[0.2, 2.1, -0.76, 0.28], [0.28, 1.7, -0.8, 0.13]]]))), z ? 0.13 : 0.18, z ? 0.05 : 0.07, shade, T); add(FORM[kind + 'b'], sk);
    const nk = piv(0, z ? 1.5 : 2.7, z ? 0.85 : 0.95); o.neck = nk; const NL = z ? 0.75 : 2.6; add(sc('n', z ? [[[0, -0.18, -0.12, 0.25], [0, 0.35, 0, 0.165]], [[0, 0.35, 0, 0.165], [0, NL, 0, 0.125]]] : [[[0, -0.2, -0.06, 0.3], [0, 0.9, 0, 0.2]], [[0, 0.9, 0, 0.2], [0, NL, 0, 0.125]]], 0.1, z ? 0.04 : 0.055, shade, T), sk, 0, 0, 0, nk); nk.rotation.x = z ? 0.75 : 0.28;
    const hd = piv(0, NL, 0, nk); o.head = hd; add(sc('h', z ? [[[0, 0.02, 0, 0.135], [0, 0.0, 0.2, 0.115]], [[0, 0, 0.2, 0.11], [0, -0.035, 0.44, 0.072]], [[0, -0.07, 0.08, 0.09], [0, -0.07, 0.3, 0.06]]] : [[[0, 0.02, 0, 0.135], [0, 0.01, 0.18, 0.115]], [[0, 0, 0.18, 0.11], [0, -0.035, 0.5, 0.062]], [[0, 0.08, 0.1, 0.07], null]], 0.06, 0.03, z ? (x, y, zz, n) => zz > 0.4 ? [0.2, 0.19, 0.19] : shade(x, y, zz, n) : (x, y, zz, n) => zz > 0.44 ? [0.75, 0.66, 0.6] : shade(x, y, zz, n), T), sk, 0, 0, 0, hd); hd.rotation.x = z ? 0.95 : 1.15; eyes(z ? 0.112 : 0.108, 0.045, 0.15, 0.024, hd);
    [-1, 1].forEach((s) => { const e = add(ellip(0.05, 0.13, 0.025, 12), sk.clone(), s * (z ? 0.09 : 0.15), z ? 0.2 : 0.12, -0.03, hd); e.material.vertexColors = false; e.rotation.set(z ? -0.95 : -0.5, 0, -s * (z ? 0.25 : 1.15)); if (z) e.position.set(s * 0.085, 0.14, -0.13); if (!z) { add(new THREE.CylinderGeometry(0.022, 0.03, 0.17, 8), M(0xb98d5a), s * 0.055, 0.18, -0.04, hd).rotation.x = -0.6; add(ellip(0.036, 0.034, 0.036, 10), dark, s * 0.055, 0.25, -0.09, hd); } add(ellip(0.014, 0.012, 0.018, 8), dark, s * 0.035, -0.015, z ? 0.5 : 0.545, hd); });
    { const pr = [], n = z ? 26 : 64; for (let i = 0; i < n; i++) { const t = i / (n - 1), q = new THREE.ConeGeometry(0.022, z ? 0.16 : 0.12, 4); q.rotateX(-PI / 2 - 0.35 + RR(-0.2, 0.2)); q.translate(RR(-0.015, 0.015), lerp(z ? -0.05 : 0.05, NL + 0.05, t), -lerp(z ? 0.2 : 0.22, 0.12, t) - 0.03); pr.push(q); } add(FORM[kind + 'mane'] || (FORM[kind + 'mane'] = glue(pr)), dark, 0, 0, 0, nk); }
    const LL = z ? 1.05 : 2.0, hy = z ? 1.05 : 1.95, xs = z ? 0.19 : 0.28, zs = z ? 0.7 : 0.8, r = z ? 0.055 : 0.065; G4(xs, zs, -zs).forEach(([x, zz], i) => { const fr = i < 2; leg(x, hy, zz, LL, [[[0, 0.02, 0, z ? 0.12 : 0.15], [0, -LL * 0.52, fr ? 0 : -0.03, r * 1.15]]], [[[0, 0, fr ? 0 : -0.03, r * 1.25], [0, -LL * 0.14, 0, r * 0.8]], [[0, -LL * 0.14, 0, r * 0.8], [0, -LL * 0.4, 0, r * 0.72]], [[0, -LL * 0.42, 0.01, r * 0.98], null]], sk, i === 0 || i === 3 ? 0 : PI, fr ? 'f' : 'b', { c: z ? 0.026 : 0.036, col: shade, hoof: r * 1.05, hm: hoof }); });
    const tl = piv(0, z ? 1.42 : 2.36, z ? -0.88 : -1.08); add(limbGeo(z ? 0.5 : 0.85, 0.035, 0.018), sk.clone(), 0, 0, 0, tl).material.vertexColors = false; add(ellip(0.045, 0.19, 0.045), dark, 0, z ? -0.6 : -0.98, 0, tl); tl.rotation.x = 0.2; o.tail = tl; o.spd = z ? 1.3 : 1.1; o.scale = RR(0.92, 1.06);
  } else if (kind === 'lion' || kind === 'lioness') {
    const male = kind === 'lion', fur = SK('lion', () => wrapT(furTex('#cfac7c', 0.13))), mm = SK('mane', () => wrapT(furTex('#8a5c34', 0.3))), nose = M(0x3a2420, null, 0.5), shade = (x, y, z, n) => { const b = clamp(-n.y, 0, 1); const k = 0.9 + 0.08 * n.y; return [k + b * 0.14, k + b * 0.17, k + b * 0.22]; };
    add(sc('b', [[[0, 0.92, 0.45, 0.3], [0, 0.98, -0.1, 0.27]], [[0, 0.98, -0.1, 0.27], [0, 1.0, -0.66, 0.24]], [[0, 0.8, 0.25, 0.24], [0, 0.88, -0.42, 0.18]], [[0, 1.0, 0.5, 0.25], [0, 1.14, 0.86, 0.19]]].concat(mir([[[0.15, 0.98, 0.55, 0.18], [0.2, 0.66, 0.6, 0.11]], [[0.14, 0.94, -0.62, 0.2], [0.2, 0.66, -0.6, 0.12]]])), 0.12, 0.045, shade), fur);
    const nk = piv(0, 1.15, 0.85); o.neck = nk; o.head = nk; add(sc('h', [[[0, -0.04, -0.12, 0.19], [0, 0.06, 0.08, 0.18]], [[0, 0.09, 0.18, 0.17], [0, 0.07, 0.28, 0.13]], [[0, 0.035, 0.32, 0.108], [0, 0.005, 0.4, 0.092]], [[0, -0.075, 0.28, 0.085], [0, -0.09, 0.38, 0.062]]].concat(mir([[[0.09, 0.02, 0.26, 0.085], null], [[0.05, -0.01, 0.415, 0.06], null], [[0.13, 0.24, 0.1, 0.055], [0.14, 0.27, 0.11, 0.04]]])), 0.05, 0.028, (x, y, z, n) => { const q = shade(x, y, z, n); return z > 0.3 && y < 0 ? [1.1, 1.12, 1.16] : Math.abs(Math.abs(x) - 0.05) < 0.02 && z > 0.36 && y > 0.05 ? [q[0] * 0.86, q[1] * 0.82, q[2] * 0.78] : q; }), fur, 0, 0, 0, nk); add(ellip(0.046, 0.026, 0.022, 12), nose, 0, 0.062, 0.49, nk); eyes(0.086, 0.122, 0.338, 0.021, nk);
    if (male) { if (!FORM.mane) { const pr = [sculpt([[[0, 0.06, -0.08, 0.3], null], [[0, -0.2, -0.02, 0.27], [0, -0.42, -0.12, 0.17]], [[0, 0.1, -0.3, 0.24], [0, -0.05, -0.42, 0.2]]], 0.1, 0.05, () => [0.7, 0.66, 0.62])]; for (let i = 0; i < 1500; i++) { const a = R() * PI * 2, t = R(), dir = new THREE.Vector3(Math.cos(a), Math.sin(a) - 0.12, RR(-0.7, 0.5)).normalize(), rr = 0.2 + 0.09 * R(), L = RR(0.14, 0.24) * (dir.y < -0.2 ? 1.3 : 1), q = new THREE.ConeGeometry(RR(0.012, 0.024), L, 3); q.translate(0, L / 2, 0); const d2 = dir.clone().multiplyScalar(0.42).add(new THREE.Vector3(RR(-0.15, 0.15), -0.7, -0.62)).normalize(); q.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d2))); q.translate(dir.x * rr, 0.03 + dir.y * rr - (dir.y < 0 ? 0.1 : 0), -0.08 - t * 0.3 + dir.z * 0.12); const k = RR(0.55, 1.15) * (dir.y < -0.2 ? 0.72 : 1), n = q.attributes.position.count, c = new Float32Array(n * 3); for (let j = 0; j < n; j++) { c[j * 3] = k; c[j * 3 + 1] = k * 0.96; c[j * 3 + 2] = k * 0.92; } q.setAttribute('color', new THREE.BufferAttribute(c, 3)); pr.push(q); } FORM.mane = glue(pr); } add(FORM.mane, mm, 0, 0, 0, nk); }
    G4(0.19, 0.6, -0.6).forEach(([x, z], i) => { const fr = i < 2; leg(x, 0.82, z, 0.82, fr ? [[[0, 0.02, 0, 0.135], [0, -0.43, 0, 0.082]]] : [[[0, 0.04, 0, 0.18], [0, -0.42, 0.05, 0.085]]], (fr ? [[[0, 0, 0, 0.082], [0, -0.32, 0, 0.06]]] : [[[0, 0, 0.05, 0.085], [0, -0.13, -0.09, 0.06]], [[0, -0.13, -0.09, 0.06], [0, -0.33, -0.03, 0.055]]]).concat([[[0, -0.35, 0.01, 0.062], [0, -0.355, 0.1, 0.058]]]), fur, i === 0 || i === 3 ? 0 : PI, fr ? 'f' : 'b', { c: 0.032, col: shade }); });
    const tl = piv(0, 1.06, -0.86); add(limbGeo(0.85, 0.03, 0.02), M(0xc8a474), 0, 0, 0, tl); add(ellip(0.045, 0.11, 0.045), M(0x5a3a22), 0, -0.9, 0, tl); tl.rotation.x = 0.45; o.tail = tl; o.spd = 1.2; o.lazy = 0.7; o.scale = male ? 1.08 : 0.96;
  } else if (kind === 'penguin') {
    const pm = SKIN.pen || (SKIN.pen = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 })), org = M(0xf0a02a, null, 0.6), blk = M(0x1c1d22, null, 0.5);
    add(sc('b', [[[0, 0.2, -0.01, 0.145], [0, 0.45, 0, 0.165]], [[0, 0.45, 0, 0.165], [0, 0.72, 0, 0.085]], [[0, 0.1, -0.14, 0.04], [0, 0.05, -0.21, 0.02]]], 0.06, 0.028, (x, y, z, n) => z > 0.02 + Math.abs(x) * 0.55 && y < 0.64 ? (y > 0.54 ? [1, 0.88, 0.6] : [0.96, 0.95, 0.93]) : [0.1, 0.105, 0.125]), pm);
    const hd = piv(0, 0.78, 0); o.neck = hd; add(sc('h', [[[0, -0.06, 0, 0.082], [0, 0.03, 0.01, 0.094]], [[0, 0.02, 0.08, 0.05], null]], 0.03, 0.022, (x, y, z) => Math.abs(x) > 0.06 && y < 0.03 && z < 0.06 ? [1, 0.72, 0.2] : [0.09, 0.095, 0.115]), pm, 0, 0, 0, hd); add(new THREE.ConeGeometry(0.02, 0.13, 8).rotateX(PI / 2), M(0x2a2420, null, 0.4), 0, 0.012, 0.18, hd); eyes(0.066, 0.045, 0.066, 0.011, hd);
    [-1, 1].forEach((s) => { const w = piv(s * 0.15, 0.6, 0); add(ellip(0.022, 0.19, 0.06).translate(0, -0.18, 0), blk, 0, 0, 0, w); w.rotation.z = s * 0.15; (o.wings = o.wings || []).push(w); const ft = add(ellip(0.055, 0.02, 0.09), org, s * 0.075, 0.03, 0.06); o.legs.push({ p: ft, ph: s > 0 ? 0 : PI, flat: true }); }); o.spd = 0.45; o.waddle = true; o.swims = true; o.scale = RR(0.95, 1.2);
  } else if (kind === 'flamingo') {
    const pk = SKIN.fla || (SKIN.fla = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 })), pc = (x, y, z, n) => { const k = z < -0.12 ? 0.9 : 1; return [0.98, 0.6 * k + 0.06 * n.y, 0.62 * k]; }, lg = M(0xe08a92, null, 0.7), bk = M(0x1e1c1c, null, 0.4);
    add(sc('b', [[[0, 1.08, 0.12, 0.13], [0, 1.05, -0.12, 0.135]], [[0, 1.05, -0.12, 0.12], [0, 0.98, -0.36, 0.035]], [[0, 1.12, 0.18, 0.08], [0, 1.2, 0.27, 0.045]]], 0.05, 0.026, pc), pk); const nk = piv(0, 1.17, 0.25); o.neck = nk; add(sc('n', [[[0, -0.04, -0.02, 0.05], [0, 0.12, 0.1, 0.038]], [[0, 0.12, 0.1, 0.038], [0, 0.3, 0.07, 0.034]], [[0, 0.3, 0.07, 0.034], [0, 0.5, -0.05, 0.032]], [[0, 0.5, -0.05, 0.032], [0, 0.66, 0.0, 0.034]], [[0, 0.68, 0.04, 0.052], [0, 0.66, 0.1, 0.034]]], 0.02, 0.016, pc), pk, 0, 0, 0, nk); const bill = add(new THREE.ConeGeometry(0.026, 0.1, 10), M(0xf2dcd4, null, 0.5), 0, 0.64, 0.15, nk); bill.rotation.x = 1.9; const b2 = add(new THREE.ConeGeometry(0.02, 0.08, 10), bk, 0, 0.595, 0.18, nk); b2.rotation.x = 2.8; eyes(0.044, 0.695, 0.06, 0.009, nk);
    [-1, 1].forEach((s) => { const w = add(ellip(0.03, 0.09, 0.22, 14), M(0xf49aa4, null, 0.8), s * 0.115, 1.09, -0.07); w.rotation.x = -0.18; const p = piv(s * 0.05, 0.95, 0), kn = piv(0, -0.49, 0, p); add(limbGeo(0.49, 0.022, 0.012), lg, 0, 0, 0, p); add(ellip(0.02, 0.025, 0.02, 8), lg, 0, 0, 0, kn); add(limbGeo(0.44, 0.012, 0.011), lg, 0, 0, 0, kn); add(ellip(0.035, 0.008, 0.06, 8), lg, 0, -0.45, 0.03, kn); o.legs.push({ p, knee: kn, ph: s > 0 ? PI : 0 }); }); o.oneLeg = o.legs[1]; o.spd = 0.5; o.wader = true; o.scale = RR(1.0, 1.18);
  } else if (kind === 'bear') {
    const fur = SK('bear', () => wrapT(furTex('#8a6a4e', 0.3))), nose = M(0x1a1614, null, 0.4), shade = (x, y, z, n) => { const k = 0.78 + 0.16 * n.y + (y < 0.35 ? -0.18 : 0) + 0.08 * Math.sin(x * 40 + y * 31) * Math.sin(z * 37); return [k, k * 0.95, k * 0.9]; };
    add(sc('b', [[[0, 1.05, 0.5, 0.47], [0, 1.08, -0.5, 0.5]], [[0, 1.36, 0.48, 0.34], [0, 1.25, 0.0, 0.3]], [[0, 0.98, -0.78, 0.4], null], [[0, 0.86, 0.2, 0.4], [0, 0.88, -0.4, 0.38]], [[0, 1.25, 0.65, 0.38], [0, 1.26, 0.98, 0.26]]].concat(mir([[[0.25, 1.05, 0.6, 0.31], [0.32, 0.62, 0.65, 0.2]], [[0.25, 1.0, -0.6, 0.33], [0.32, 0.62, -0.6, 0.21]]])), 0.18, 0.06, shade, { fur: 0.02 }), fur);
    const nk = piv(0, 1.25, 0.95); o.neck = nk; add(sc('h', [[[0, 0, -0.05, 0.28], [0, 0.06, 0.2, 0.22]], [[0, -0.05, 0.36, 0.125], [0, -0.075, 0.52, 0.095]], [[0, -0.14, 0.34, 0.08], [0, -0.15, 0.46, 0.055]]].concat(mir([[[0.13, -0.04, 0.14, 0.16], null], [[0.19, 0.24, 0.04, 0.075], [0.21, 0.28, 0.05, 0.055]]])), 0.07, 0.038, (x, y, z, n) => z > 0.4 ? [1.05, 0.98, 0.86] : shade(x, y + 1, z, n), { fur: 0.008 }), fur, 0, 0, 0, nk); add(ellip(0.052, 0.036, 0.032, 12), nose, 0, -0.03, 0.605, nk); eyes(0.1, 0.075, 0.375, 0.02, nk);
    G4(0.31, 0.65, -0.6).forEach(([x, z], i) => leg(x, 0.8, z, 0.8, [[[0, 0.04, 0, 0.25], [0, -0.42, 0, 0.17]]], [[[0, 0, 0, 0.17], [0, -0.26, 0, 0.14]], [[0, -0.3, 0.02, 0.135], [0, -0.31, 0.13, 0.11]]], fur, i === 0 || i === 3 ? 0 : PI, i < 2 ? 'f' : 'b', { c: 0.05, col: (x2, y, z2, n) => shade(x2, y + 0.75, z2, n) })); const cl = M(0x2a2420, null, 0.4); o.legs.forEach((L) => [-0.08, -0.03, 0.03, 0.08].forEach((x) => { const c = add(new THREE.ConeGeometry(0.014, 0.08, 6), cl, x, -0.345, 0.255, L.knee); c.rotation.x = 1.9; })); o.spd = 0.8; o.scale = RR(0.95, 1.1);
  }
  body.traverse((m) => { if (m.isMesh) m.receiveShadow = true; });
  if (o.scale) g.scale.setScalar(o.scale);
  o.upd = (dt, t) => {
    const p = g.position, e = o.enc; o.tmo -= dt; o.eat -= dt;
    if (o.tmo <= 0) { o.tmo = RR(4, 11) * (o.lazy ? 2 : 1); o.target = R() < (o.lazy || 0.35) ? null : { x: RR(e.x1 + 2, e.x2 - 2), z: RR(e.z1 + 2, e.z2 - 2) }; if (!o.target && R() < 0.5) o.eat = RR(3, 7); }
    if (o.call && t - o.call.t < 8) o.target = { x: clamp(o.call.x, e.x1 + 1.5, e.x2 - 1.5), z: clamp(o.call.z, e.z1 + 1.5, e.z2 - 1.5) };
    let v = 0;
    if (o.target) { const dx = o.target.x - p.x, dz = o.target.z - p.z, d = Math.hypot(dx, dz); if (d > 0.5) { v = o.spd * Math.min(1, d / 2); p.x += dx / d * v * dt; p.z += dz / d * v * dt; let da = Math.atan2(dx, dz) - g.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); g.rotation.y += da * Math.min(1, dt * 2.5); } else o.target = null; }
    o.v = lerp(o.v || 0, v, Math.min(1, dt * 4)); o.ph += dt * (2.2 + o.v * 3.2); const a = Math.min(0.55, o.v * 0.42);
    o.legs.forEach((L) => { if (L.flat) { L.p.position.z = 0.06 + Math.sin(o.ph + L.ph) * a * 0.25; return; } const s = Math.sin(o.ph + L.ph); L.p.rotation.x = s * a; if (L.knee) L.knee.rotation.x = Math.max(0, -Math.cos(o.ph + L.ph)) * a * 1.2; });
    if (o.waddle) body.rotation.z = Math.sin(o.ph) * 0.12 * Math.min(1, o.v * 3); else body.position.y = Math.abs(Math.sin(o.ph)) * o.v * 0.03;
    if (o.wings) o.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * (0.15 + Math.max(0, Math.sin(o.ph * 0.5)) * 0.25 * Math.min(1, o.v * 2 + (o.swim ? 1 : 0))); });
    const eating = o.eat > 0 && o.v < 0.1;
    if (o.neck) { const base = o.kind === 'giraffe' ? 0.28 : o.kind === 'zebra' ? 0.75 : 0; o.neck.rotation.x = lerp(o.neck.rotation.x, base + (eating ? (o.kind === 'giraffe' ? 0.45 : o.kind === 'zebra' ? 0.85 : 0.5) : Math.sin(t * 0.7 + o.ph) * 0.06), Math.min(1, dt * 2)); }
    if (o.trunk) o.trunk.forEach((s, i) => { s.rotation.x = (i ? 0.12 : 0.25) + Math.sin(t * 1.3 + i * 0.6) * 0.08 + (eating ? 0.12 : 0); s.rotation.z = Math.sin(t * 0.9 + i * 0.5) * 0.06; });
    if (o.ears) o.ears.forEach((ear, i) => { ear.rotation.y = (i ? 1 : -1) * (0.5 + Math.sin(t * 2.1) * 0.18); });
    if (o.tail) o.tail.rotation.z = Math.sin(t * 2.4 + o.ph) * 0.35;
    if (o.oneLeg) { const rest = o.v < 0.05 && Math.sin(t * 0.13 + o.ph) > 0; o.oneLeg.p.rotation.x = lerp(o.oneLeg.p.rotation.x, rest ? -1.1 : o.oneLeg.p.rotation.x, dt * 2); if (o.oneLeg.knee) o.oneLeg.knee.rotation.x = rest ? 2.2 : o.oneLeg.knee.rotation.x; }
    let wy = 0; if (o.swims && o.pool) { const q = o.pool, inP = p.x > q.x1 && p.x < q.x2 && p.z > q.z1 && p.z < q.z2; o.swim = inP; wy = inP ? q.y - 0.38 + Math.sin(t * 2 + o.ph) * 0.03 : 0; if (inP) body.rotation.x = -1.2; else body.rotation.x = 0; }
    p.y = o.swim ? wy : (o.base || 0);
  };
  return o;
}

/* ════════════════════ SOUTHSIDE — the valley between the railway and the river ════════════════════ */
const RIV = [[-120, 230], [-100, 230], [-80, 230], [-60, 230], [-40, 232], [-20, 234], [0, 236], [20, 240], [40, 244], [60, 250], [80, 256], [100, 260], [120, 262], [140, 264], [160, 262], [180, 260], [200, 258], [220, 256], [240, 254], [260, 254], [280, 258], [300, 262], [320, 268]];
const riverZ = (x) => { if (x <= RIV[0][0]) return RIV[0][1]; for (let i = 1; i < RIV.length; i++) if (x <= RIV[i][0]) { const [a, za] = RIV[i - 1], [b, zb] = RIV[i]; return za + (zb - za) * (x - a) / (b - a); } return RIV[RIV.length - 1][1]; };
const zEnd = (x) => riverZ(x) - 28;   // the valley floor stops well short of the river, which runs higher up the hillside
TS.zEnd = zEnd;
const AVE = 141, CR = 34;              // Southside Avenue, and Castle Road which comes down to it
// the ground: flattened from the old town wall to the foot of the hills
(window.TOWN_SITES = window.TOWN_SITES || []).push({
  active,
  flat(x, z, h) { if (x < -104 || x > 330 || z < 96) return h; const dx = Math.max(-100 - x, x - 300, 0), dz = Math.max(z - zEnd(clamp(x, -100, 300)), 0), d = Math.hypot(dx, dz); if (d > 22) return h; return Math.min(h, lerp(-0.05, h, smooth(0, 22, d))); },
  near(x, z, r) { return x > -104 - r && x < 300 + r && z > 100 - r && z < zEnd(clamp(x, -100, 300)) + r; },
  grass(x, z) { if (x < -104 || x > 326 || z < 100) return 0; const dz = z - zEnd(clamp(x, -100, 300)), dx = x - 300; return (dz > -2 && dz < 26) || (dx > -2 && dx < 26 && z < zEnd(300) + 26) ? 0.85 : 0; },
  keepClear(x, z) { return (x > 74 && x < 90 && z > -54 && z < 16) || (x > 26 && x < 90 && z > 0 && z < 16) || (x > 24 && x < 44 && z > 0 && z < 150); },
});

function buildSouth(G) {
  const g = new THREE.Group(); G.add(g); const pt = new PL.Parts(), soft = new PL.Parts();
  // ── the roads ──
  road(g, [[81.5, -52.5], [81.5, 8]], 12, { noSide: (s) => s < 0 });
  road(g, [[81.5, 8], [CR, 8]], 12, { noLamps: false });
  road(g, [[CR, 8], [CR, 116]], 12, {}); road(g, [[CR, 136], [CR, AVE]], 12, {});            // the level crossing fills the gap over the rails
  road(g, [[-104, AVE], [-60, AVE], [CR, AVE], [221, AVE], [296, AVE]], 12, { double: true });
  road(g, [[221, AVE], [221, 214]], 9, {}); road(g, [[268, AVE], [268, 190]], 6, { walk: false, noLamps: true });
  // a turning circle at the end of Willow Close
  { const m = new THREE.Mesh(new THREE.CircleGeometry(10, 40), new THREE.MeshStandardMaterial({ map: (() => { const t = cvTex(256, 256, (gg, w, h) => PL.noiseFill(gg, w, h, '#3b3d42', 0.09, 9000)); return t; })(), roughness: 0.92 })); m.rotation.x = -PI / 2; m.position.set(221, 0.036, 218); m.receiveShadow = true; g.add(m); }
  // street trees along the avenue (in pits, behind the kerb)
  const trees = []; for (let x = -88; x < 290; x += 17) { if (Math.abs(x - CR) < 10 || Math.abs(x - 221) < 9 || Math.abs(x - 268) < 6) continue; trees.push([x, AVE + 7.6]); if (x > 112) trees.push([x + 8, AVE - 7.6]); }
  treeRow(g, trees, 8.5);
  for (let z = 22; z < 112; z += 15) treeRow(g, [[CR - 7.6, z], [CR + 7.6, z === 82 ? 95 : z + 7]], 8);   /* 89 would block the Festival Green gate */

  // ── Southside Primary School ──
  const school = building(g, { x: -71, z: 176, w: 34, d: 14, h: 8.4, ry: PI, fac: { brick: true, wall: '#9a4a36', floors: 2, band: '#d8cbb4', winW: 1.6, winH: 1.8, cornice: '#e8e0d0' }, sign: 'Southside Primary School', signBg: '#24406a' });
  paving(g, -88, 151, -54, 168, 0.05); lawn(g, -88, 184, -54, zEnd(-71) - 2, 0.03);
  // the yard behind: hopscotch, a climbing frame, a fence round it
  { const yd = new PL.Parts(); fence(yd, -90, 184, -52, zEnd(-71) - 2, {}, 0x2a4a3a, 1.8); for (let k = 0; k < 4; k++) yd.box(-78 + k * 1.2, 0, 192, 0.08, 2.2, 0.08, 0x2a6aa8).box(-74 + 0, 2.2, 192, 6, 0.08, 0.08, 0x2a6aa8); yd.box(-75.5, 1.1, 192, 4, 0.08, 1.2, 0x2a6aa8); yd.mesh(MAT.v, g); }
  // the flag at the front gate
  pt.cyl(-56, 0, 158, 0.06, 0.08, 9, 0xdcdcdc, 8);
  TS.flags.push(flag(g, -56, 8.2, 158, 0x2a4a8a));

  // ── Southside University: a portico of columns, a pediment and a lead dome ──
  const uni = building(g, { x: -22, z: 184, w: 44, d: 20, h: 13.5, ry: PI, fac: { stone: true, wall: '#d9d0bf', floors: 3, winW: 1.4, winH: 2.2, arch: true, cornice: '#efe8da' }, door: false, steps: false, canopy: false });
  { const u = new PL.Parts(), fz = 184 - 10; u.box(-22, 0, fz - 3.6, 22, 0.9, 7.2, 0xcfc6b4); for (let k = 0; k < 3; k++) u.box(-22, 0, fz - 7.6 - k * 0.5, 20, 0.9 - k * 0.3, 0.5, 0xc8bfae);
    for (let k = 0; k < 6; k++) { const x = -22 - 9 + k * 3.6; u.cyl(x, 0.9, fz - 6.4, 0.42, 0.48, 9.6, 0xe8e2d4, 16).box(x, 0.9, fz - 6.4, 1.2, 0.3, 1.2, 0xd8d0c0).box(x, 10.4, fz - 6.4, 1.2, 0.35, 1.2, 0xd8d0c0); }
    u.box(-22, 10.7, fz - 3.6, 22.6, 1.2, 7.8, 0xe2dccd); const ped = new THREE.Shape(); ped.moveTo(-11.3, 0); ped.lineTo(0, 3.6); ped.lineTo(11.3, 0); ped.closePath(); u.add(new THREE.ExtrudeGeometry(ped, { depth: 0.8, bevelEnabled: false }), 0xe2dccd, -22, 11.9, fz - 7.5);
    u.cyl(-22, 13.5, 184, 5.2, 5.4, 2.6, 0xd9d0bf, 24); u.add(new THREE.SphereGeometry(5.2, 24, 12, 0, PI * 2, 0, PI / 2), 0x6f8a84, -22, 16.1, 184); u.cyl(-22, 21.2, 184, 0.5, 0.7, 1.4, 0xd9d0bf, 10);
    u.mesh(env(std({ roughness: 0.7 })), g); col(-33, fz - 8, -11, fz, { top: 12 }); solids.push({ x1: -27.5, x2: -16.5, z1: 178.5, z2: 189.5, top: 22 }); }
  const uniSign = PL.sign(['SOUTHSIDE  UNIVERSITY'], { w: 1024, h: 110, bg: '#e2dccd', fg: '#3a3428', size: 64, weight: 600, font: 'Georgia,serif' }, 13, 1.4); uniSign.position.set(-22, 11.3, 166.4); uniSign.rotation.y = PI; g.add(uniSign);
  lawn(g, -44, 151, 0, 164, 0.03, true);

  // ── the civic square: the Library, and the Museum & Gallery closing the view down Castle Road ──
  paving(g, 22, 150, 56, 188, 0.06);
  const lib = building(g, { x: 13, z: 172, w: 20, d: 14, h: 10, ry: PI / 2, fac: { stone: true, wall: '#cfc5b2', floors: 2, winW: 1.5, winH: 2.6, arch: true }, sign: 'Southside Library', signBg: '#2a3a2a', roof: 'hip', roofCol: 0x4f5a5a, rise: 3 });
  const mus = building(g, { x: CR, z: 197, w: 30, d: 18, h: 12, ry: PI, fac: { stone: true, wall: '#e0d8c8', floors: 2, winW: 1.2, winH: 3.2, arch: true, cornice: '#f2ece0' }, door: false, steps: false, canopy: false });
  { const u = new PL.Parts(), fz = 197 - 9; for (let k = 0; k < 4; k++) u.box(CR, 0, fz - 1.2 - k * 0.6, 14, 1.2 - k * 0.3, 0.6, 0xd4ccbc); for (let k = 0; k < 4; k++) { const x = CR - 5.4 + k * 3.6; u.cyl(x, 1.2, fz - 1.1, 0.4, 0.45, 8.6, 0xece6da, 16); } u.box(CR, 9.8, fz - 1.1, 14.6, 1.1, 2.4, 0xe2dccd); u.mesh(env(std({ roughness: 0.7 })), g); }
  const musSign = PL.sign(['MUSEUM  &  ART GALLERY'], { w: 1024, h: 110, bg: '#e2dccd', fg: '#3a3428', size: 60, weight: 600, font: 'Georgia,serif' }, 12, 1.3); musSign.position.set(CR, 10.35, 197 - 9 - 2.33); musSign.rotation.y = PI; g.add(musSign);
  // a bronze statue on a plinth, and a fountain in the middle of the square
  { const u = new PL.Parts(); u.box(CR, 0, 168, 3, 2.4, 3, 0x9a948a).box(CR, 2.4, 168, 2.4, 0.3, 2.4, 0x8a847a); u.mesh(MAT.v, g); const st = statue(); st.position.set(CR, 2.7, 168); st.rotation.y = PI; g.add(st); col(CR - 1.5, 166.5, CR + 1.5, 169.5, { top: 5 }); }
  fountain(g, 44, 178, 3.2);

  // ── St Mary's Church: a stone nave, a tower with a spire, stained glass that glows at night ──
  const church = building(g, { x: 66, z: 192, w: 14, d: 28, h: 9.5, ry: PI, fac: { stone: true, wall: '#bdb4a2', floors: 1, bays: 4, winW: 1.3, winH: 4.4, arch: true, glassTop: '#5a3a8a', glassBot: '#2a5a8a' }, roof: 'gable', roofCol: 0x3f4448, rise: 6.5, door: false, steps: false, canopy: false });
  { const u = new PL.Parts(), tz = 192 - 14 - 3; u.box(66, 0, tz, 6.4, 21, 6.4, 0xb5ac9a).box(66, 21, tz, 6.9, 0.6, 6.9, 0xa8a090); u.add(new THREE.ConeGeometry(4.2, 13, 4).rotateY(PI / 4), 0x3f4448, 66, 28.1, tz); u.cyl(66, 34.6, tz, 0.06, 0.06, 2.2, 0xc8a040, 6).box(66, 35.9, tz, 1.1, 0.12, 0.12, 0xc8a040);
    for (let k = 0; k < 3; k++) u.box(66, 0, tz - 3.4 - k * 0.45, 5, 0.45 - k * 0.15, 0.5, 0xa8a090); u.mesh(MAT.v, g); col(62.8, tz - 3.2, 69.2, tz + 3.2, { top: 34 }); solids.push({ x1: 62.8, x2: 69.2, z1: tz - 3.2, z2: tz + 3.2, top: 34 });
    const door = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 3.6), new THREE.MeshStandardMaterial({ color: 0x4a2e1e, roughness: 0.7 })); door.position.set(66, 1.8, tz - 3.22); door.rotation.y = PI; g.add(door);
    const rose = new THREE.Mesh(new THREE.CircleGeometry(1.4, 24), night(new THREE.MeshStandardMaterial({ map: roseTex(), emissive: 0xffffff, emissiveMap: roseTex(), emissiveIntensity: 0, roughness: 0.3 }), 1.4)); rose.position.set(66, 13.5, tz - 3.23); rose.rotation.y = PI; g.add(rose);
    const clock = new THREE.Mesh(new THREE.CircleGeometry(1.2, 32), new THREE.MeshStandardMaterial({ map: TS.clockTex = clockFace(), roughness: 0.5 })); clock.position.set(66, 17.5, tz - 3.23); clock.rotation.y = PI; g.add(clock); TS.clockMesh = clock; church.door = [66, tz - 5.4]; }

  // ── Shri Ganesh Mandir: a stone platform, a pillared hall and a tall shikhara, lamps at dusk ──
  { const u = new PL.Parts(), tx = 88, tz = 186; u.box(tx, 0, tz, 15, 1.2, 16, 0xc49a64); for (let k = 0; k < 4; k++) u.box(tx, 0, tz - 8 - 0.5 - k * 0.4, 6, 1.2 - k * 0.3, 0.45, 0xbf9660);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const px = tx - 5.4 + i * 3.6, pz = tz - 6.2 + j * 2.6; u.box(px, 1.2, pz, 0.62, 0.4, 0.62, 0xb88a54).cyl(px, 1.6, pz, 0.24, 0.26, 3.4, 0xd4ac76, 8).box(px, 5.0, pz, 0.7, 0.4, 0.7, 0xb88a54); }
    u.box(tx, 5.4, tz - 4.9, 13, 0.6, 3.6, 0xc9a06a); u.box(tx, 1.2, tz + 2, 10, 5.2, 9, 0xd2aa74); u.box(tx, 6.4, tz + 2, 10.4, 0.5, 9.4, 0xc49a64);
    // the shikhara: a square tower whose sides curve inward as it rises, carved in bands, crowned by a ribbed amalaka and a golden kalasha
    { const prof = []; for (let i = 0; i <= 28; i++) { const t = i / 28; prof.push(new THREE.Vector2(6.2 * (1 - 0.8 * Math.pow(t, 1.9)) + (i % 2 ? -0.12 : 0), t * 13.5)); }
      const sg = new THREE.LatheGeometry(prof, 4); sg.rotateY(PI / 4); const sm = new THREE.Mesh(sg, new THREE.MeshStandardMaterial({ map: cvTex(256, 512, (gg, W, H) => { PL.noiseFill(gg, W, H, '#d4ab74', 0.1, 9000); for (let y = 0; y < H; y += 18) { gg.fillStyle = 'rgba(90,60,30,.35)'; gg.fillRect(0, y, W, 3); gg.fillStyle = 'rgba(255,240,210,.25)'; gg.fillRect(0, y + 3, W, 2); } for (let x = 0; x < W; x += 32) { gg.fillStyle = 'rgba(90,60,30,.22)'; gg.fillRect(x, 0, 3, H); } }), roughness: 0.85, flatShading: false }));
      sm.position.set(tx, 6.9, tz + 2); sm.castShadow = true; g.add(sm);
      const am = new THREE.CylinderGeometry(1.5, 1.5, 0.7, 32, 1); { const p = am.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.08 * Math.cos(a * 16), y = p.getY(i); p.setX(i, p.getX(i) * k * (1 - Math.abs(y) * 0.5)); p.setZ(i, p.getZ(i) * k * (1 - Math.abs(y) * 0.5)); } am.computeVertexNormals(); }
      u.add(am, 0xc49a64, tx, 20.75, tz + 2); u.cyl(tx, 21.1, tz + 2, 0.7, 0.9, 0.3, 0xb88a54, 16);
      const kp = []; [[0, 0], [0.42, 0.05], [0.5, 0.3], [0.32, 0.6], [0.18, 0.75], [0.26, 0.85], [0.05, 1.25], [0, 1.3]].forEach(([r2, y]) => kp.push(new THREE.Vector2(r2, y))); const kal = new THREE.Mesh(new THREE.LatheGeometry(kp, 16), env(new THREE.MeshStandardMaterial({ color: 0xd8a830, metalness: 0.9, roughness: 0.25 }))); kal.position.set(tx, 21.4, tz + 2); g.add(kal); }
    u.cyl(tx + 0.35, 21.6, tz + 2, 0.05, 0.05, 3, 0x8a6a40, 6);
    u.mesh(env(std({ roughness: 0.6 })), g); col(tx - 7.5, tz - 8, tx + 7.5, tz + 8, { top: 22 }); solids.push({ x1: tx - 5, x2: tx + 5, z1: tz - 2.5, z2: tz + 6.5, top: 22 });
    TS.flags.push(flag(g, tx + 0.35, 23.6, tz + 2, 0xff7a1a, true));
    const ts = PL.sign(['श्री गणेश मंदिर  ·  Shri Ganesh Mandir'], { w: 1024, h: 110, bg: '#7a2a12', fg: '#ffd98a', size: 50 }, 10, 1.07); ts.position.set(tx, 5.2, tz - 6.75); ts.rotation.y = PI; g.add(ts);
    TS.diyas = []; for (let k = 0; k < 12; k++) TS.diyas.push([tx - 6.5 + k * 1.18, 1.32, tz - 7.6]); }

  // ── the Pet Shop and the Vet, either side of the park ──
  const pets = building(g, { x: 104, z: 160, w: 12, d: 10, h: 4.6, ry: PI, fac: { wall: '#e8d9c0', floors: 1, bays: 3, winW: 2.6, winH: 2.0, door: true }, sign: '🐾 Paws & Claws Pet Shop', signBg: '#2a6a5a', roof: 'gable', roofCol: 0x5a3a2e, rise: 2.4 });
  const vet = building(g, { x: 184, z: 160, w: 12, d: 10, h: 4.6, ry: PI, fac: { wall: '#f0f2f0', floors: 1, bays: 3, winW: 2.6, winH: 2.0 }, sign: '🩺 Southside Vets', signBg: '#2a5a8a', roof: 'gable', roofCol: 0x4a4e56, rise: 2.4 });

  // ── Southside Park: paths, a pond, a playground with a carousel, and a fenced dog park ──
  const PK = { x1: 114, x2: 176, z1: 150, z2: zEnd(145) - 2 }; TS.PK = PK;
  lawn(g, PK.x1, PK.z1, PK.x2, PK.z2, 0.025);
  [[[PK.x1, 160], [PK.x2, 160]], [[145, PK.z1], [145, PK.z2]], [[PK.x1 + 4, PK.z2 - 4], [145, 190], [PK.x2 - 4, PK.z1 + 4]]].forEach((pp) => { for (let i = 1; i < pp.length; i++) strip(g, pp[i - 1][0], pp[i - 1][1], pp[i][0], pp[i][1], 3, paveTex(), 0.045, 1.5, Math.hypot(pp[i][0] - pp[i - 1][0], pp[i][1] - pp[i - 1][1]) / 2); });
  pond(g, 160, 205, 7);
  const ptrees = []; for (let i = 0; i < 18; i++) { const x = RR(PK.x1 + 3, PK.x2 - 3), z = RR(PK.z1 + 14, PK.z2 - 3); if (Math.abs(x - 145) < 4 || (x > 150 && z > 196 && z < 214 && x < 170) || (x < 140 && z < 196)) continue; ptrees.push([x, z]); } treeRow(g, ptrees);
  const PLAY = { x1: 116, x2: 141, z1: 164, z2: 194 }; TS.PLAY = PLAY; playground(g, PLAY);
  const DOG = { x1: 150, x2: 174, z1: 164, z2: 192 }; TS.DOG = DOG; { const u = new PL.Parts(); fence(u, DOG.x1, DOG.z1, DOG.x2, DOG.z2, { N: [10, 13] }, 0x3a3f36, 1.2); for (let k = 0; k < 3; k++) u.box(155 + k * 6, 0, 186, 0.6, 0.5 + k * 0.25, 1.6, 0xd8a03a); u.cyl(170, 0, 168, 0.08, 0.08, 1, 0xc83a2a, 8); u.mesh(MAT.v, g); }
  TELEPORTS.push(['🌳 Southside Park', 145, 156, PI]);

  // ── Willow Close: family homes with gardens and garages, some of them for sale ──
  HOUSES.length = 0; const kinds = ['a', 'b', 'c', 'd'];
  for (let k = 0; k < 4; k++) [-1, 1].forEach((s) => { const z = 160 + k * 18.5, x = 221 + s * 15; if (z + 8 > zEnd(x)) return; HOUSES.push({ i: HOUSES.length, x, z, s, kind: kinds[(k + (s > 0 ? 1 : 0)) % kinds.length], name: (k * 2 + (s > 0 ? 2 : 1)) + ' Willow Close' }); });
  HOUSES.forEach((h) => house(g, h));

  // ── Meadowbrook Farm: crop fields north of the avenue, the farmyard to the south ──
  farm(g);

  pt.mesh(MAT.v, g); soft.mesh(MAT.vm, g);
  // doors you can walk into
  entrance(school.door, '🏫  Go into the school', ROOMS.school, PI);
  entrance([-22, 164.6], '🎓  Go into the university', ROOMS.uni, PI);
  entrance(lib.door, '📚  Go into the library', ROOMS.lib, PI / 2);
  entrance([CR, 185.4], '🖼️  Go into the Museum & Gallery', ROOMS.museum, PI);
  entrance(church.door, '⛪  Go into St Mary\'s', ROOMS.church, PI);
  entrance([88, 176.6], '🛕  Go into the temple', ROOMS.temple, PI);
  entrance(pets.door, '🐾  Go into the pet shop', ROOMS.pets, PI);
  entrance(vet.door, '🩺  Go into the vets', ROOMS.vet, PI);
  TELEPORTS.push(['🏫 School & University', -40, 156, PI], ['🖼️ Museum & Gallery', CR, 176, PI], ['⛪ Church & Temple', 76, 160, PI], ['🏡 Willow Close', 221, 150, 0], ['🚜 Meadowbrook Farm', 268, 150, 0]);
  return g;
}
TS.flags = [];
const TELEPORTS = [];
const HOUSES = [];
const HOUSE_LOOKS = [
  { fac: { brick: true, wall: '#a9533c', band: '#e8e0d0', cornice: '#efe8dc' }, roof: 'gable', roofCol: 0x4a3a34, door: '#1f3a5a', chim: 0x9a4a36 },
  { fac: { wall: '#e9e2d4', band: '#cfc6b6', cornice: '#ffffff' }, roof: 'hip', roofCol: 0x3a3e44, door: '#7a1f2a', chim: 0xd8d0c0 },
  { fac: { stone: true, wall: '#cdb896', cornice: '#efe6d4' }, roof: 'gable', roofCol: 0x6a3a2e, door: '#2a4a2a', chim: 0xb8a482 },
  { fac: { brick: true, wall: '#8e4a38', cornice: '#e8e0d0' }, roof: 'hip', roofCol: 0x3e3530, door: '#2a2a2e', chim: 0x7a3e2e },
  { fac: { wall: '#dfe6e8', band: '#c8d0d2', cornice: '#ffffff' }, roof: 'gable', roofCol: 0x44484e, door: '#3a5a7a', chim: 0xc8ccce },
];
const ROOMS = {};
// a flag that waves
function flag(g, x, y, z, colr, pennant) {
  const geo = new THREE.PlaneGeometry(pennant ? 1.6 : 1.8, pennant ? 0.9 : 1.1, 10, 4); geo.translate(pennant ? 0.8 : 0.9, -0.55, 0);
  if (pennant) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 1.6; p.setY(i, (p.getY(i) + 0.45) * (1 - u * 0.8) - 0.45); } }
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: colr, side: THREE.DoubleSide, roughness: 0.8 })); m.position.set(x, y, z); g.add(m);
  const base = Float32Array.from(geo.attributes.position.array); return { m, base };
}
function statue() {   // a seated figure reading, cast in bronze
  const g = new THREE.Group(), br = env(new THREE.MeshStandardMaterial({ color: 0x6a5232, metalness: 0.85, roughness: 0.38 })), add = (geo, x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(geo, br); m.position.set(x, y, z); m.rotation.set(rx || 0, ry || 0, rz || 0); m.castShadow = true; g.add(m); return m; };
  add(new THREE.BoxGeometry(1.4, 0.5, 0.8), 0, 0.25, 0); add(ellip(0.3, 0.42, 0.22), 0, 1.0, -0.05); add(new THREE.SphereGeometry(0.17, 16, 12), 0, 1.6, 0.02); add(limbGeo(0.5, 0.08, 0.07), -0.14, 0.62, 0.1, -1.45); add(limbGeo(0.5, 0.08, 0.07), 0.14, 0.62, 0.1, -1.45);
  add(limbGeo(0.48, 0.07, 0.06), -0.14, 0.6, 0.55, 0); add(limbGeo(0.48, 0.07, 0.06), 0.14, 0.6, 0.55, 0); add(limbGeo(0.42, 0.05, 0.045), -0.26, 1.25, 0.05, -0.9, 0, 0.3); add(limbGeo(0.42, 0.05, 0.045), 0.26, 1.25, 0.05, -0.9, 0, -0.3); add(new THREE.BoxGeometry(0.36, 0.03, 0.26), 0, 0.95, 0.4, -0.5);
  return g;
}
function fountain(g, x, z, r) {
  const u = new PL.Parts(); u.cyl(x, 0, z, r, r + 0.1, 0.55, 0xb8b0a0, 32).cyl(x, 0.55, z, r - 0.25, r - 0.25, 0.02, 0x8a8478, 32).cyl(x, 0, z, 0.35, 0.45, 1.8, 0xb8b0a0, 12).cyl(x, 1.8, z, 1.1, 0.6, 0.3, 0xb8b0a0, 20); u.mesh(MAT.v, g);
  const wm = env(new THREE.MeshStandardMaterial({ color: 0x5a8aa0, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.85 })), w = new THREE.Mesh(new THREE.CircleGeometry(r - 0.25, 32), wm); w.rotation.x = -PI / 2; w.position.set(x, 0.48, z); g.add(w);
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.12, 1.4, 8, 1, true), new THREE.MeshStandardMaterial({ color: 0xdff2ff, transparent: true, opacity: 0.55, roughness: 0.1 })); jet.position.set(x, 2.8, z); g.add(jet); TS.jets.push(jet);
  col(x - r, z - r, x + r, z + r, { top: 1.5 });
}
TS.jets = [];
function pond(g, x, z, r) {
  const shape = (k) => { const sh = new THREE.Shape(); for (let i = 0; i <= 48; i++) { const a = i / 48 * PI * 2, rr = r * k * (1 + 0.12 * Math.sin(a * 3) + 0.06 * Math.cos(a * 5)), px = x + Math.cos(a) * rr * 1.3, pz = z + Math.sin(a) * rr; i ? sh.lineTo(px, -pz) : sh.moveTo(px, -pz); } return sh; };
  const flatM = (sh, m, y) => { const me = new THREE.Mesh(new THREE.ShapeGeometry(sh), m); me.rotation.x = -PI / 2; me.position.y = y; me.receiveShadow = true; g.add(me); return me; };
  flatM(shape(1.08), new THREE.MeshStandardMaterial({ color: 0x8a7a60, roughness: 1 }), 0.03);
  flatM(shape(0.98), env(new THREE.MeshStandardMaterial({ color: 0x35574f, metalness: 0.35, roughness: 0.05 })), 0.06);
  for (let i = 0; i < 7; i++) { const a = R() * 6.28, d = r * RR(0.2, 0.7); const lp = new THREE.Mesh(new THREE.CircleGeometry(RR(0.25, 0.45), 10), new THREE.MeshStandardMaterial({ color: 0x4a7a3a, roughness: 0.7 })); lp.rotation.x = -PI / 2; lp.position.set(x + Math.cos(a) * d * 1.3, 0.07, z + Math.sin(a) * d); g.add(lp); }
  const reeds = new PL.Parts(); for (let i = 0; i < 40; i++) { const a = R() * 6.28, rr = r * RR(0.98, 1.1); reeds.add(new THREE.CylinderGeometry(0.012, 0.02, RR(0.6, 1.3), 4), 0x5a7a3a, x + Math.cos(a) * rr * 1.3, 0.45, z + Math.sin(a) * rr, RR(-0.15, 0.15), 0, RR(-0.15, 0.15)); } reeds.mesh(MAT.vm, g);
  col(x - r * 1.25, z - r * 0.8, x + r * 1.25, z + r * 0.8, { top: 0.5 });
  PONDS2.push([x, z, r * 1.15]);
}
const PONDS2 = [];
function roseTex() { if (TS._rose) return TS._rose; TS._rose = cvTex(256, 256, (g, W) => { const c = W / 2; g.fillStyle = '#1a1a22'; g.fillRect(0, 0, W, W); const cols = ['#c8283a', '#2a5ac8', '#e8b020', '#3a9a4a', '#8a2ac8']; for (let r = 5; r > 0; r--) for (let k = 0; k < 12; k++) { g.fillStyle = cols[(k + r) % 5]; g.beginPath(); g.moveTo(c, c); g.arc(c, c, r * 24, k / 12 * PI * 2 + 0.04, (k + 1) / 12 * PI * 2 - 0.04); g.fill(); } g.strokeStyle = '#1a1a22'; g.lineWidth = 4; for (let r = 1; r <= 5; r++) { g.beginPath(); g.arc(c, c, r * 24, 0, 7); g.stroke(); } }); return TS._rose; }
function clockFace() { const [cv, g] = C.mkCanvas(128, 128); TS._clk = [cv, g]; const t = C.canvasTex(cv); drawClock(); return t; }
function drawClock() { if (!TS._clk) return; const [cv, g] = TS._clk, h = hour(), W = 128, c = 64; g.fillStyle = '#f2ead6'; g.fillRect(0, 0, W, W); g.strokeStyle = '#2a2420'; g.lineWidth = 5; g.beginPath(); g.arc(c, c, 60, 0, 7); g.stroke(); for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2; g.beginPath(); g.moveTo(c + Math.sin(a) * 48, c - Math.cos(a) * 48); g.lineTo(c + Math.sin(a) * 56, c - Math.cos(a) * 56); g.stroke(); } const hh = (h % 12) / 12 * PI * 2, mm = (h % 1) * PI * 2; g.lineWidth = 6; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.sin(hh) * 30, c - Math.cos(hh) * 30); g.stroke(); g.lineWidth = 3.5; g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.sin(mm) * 46, c - Math.cos(mm) * 46); g.stroke(); if (TS.clockTex) TS.clockTex.needsUpdate = true; }

// a kit model batched in, sized by its longest side
function kAdd(kb, name, x, z, size, ry, y) { const i = C.KIT.info[name]; if (!i || !C.KIT.cache[name]) return false; const s = size / Math.max(i.w, i.h, i.d), o = C.kitOrigin(name, x, z, ry || 0, s); kb.add(name, o[0], (y || 0) - i.y0 * s, o[1], ry || 0, s); return true; }
function kMesh(name, size) { return C.kitHas(name) ? C.kitMeshFor(name, size) : null; }

/* ── the playground: swings, a slide, a climbing dome, a seesaw, a roundabout and a carousel you can ride ── */
const PLAYG = { swings: [], kids: [] };
function playground(g, A) {
  const cx = (A.x1 + A.x2) / 2, cz = (A.z1 + A.z2) / 2;
  const surf = new THREE.Mesh(new THREE.PlaneGeometry(A.x2 - A.x1, A.z2 - A.z1), new THREE.MeshStandardMaterial({ map: skinTex('#8a4a3a', 0.12, 128, 128), roughness: 1 })); surf.rotation.x = -PI / 2; surf.position.set(cx, 0.04, cz); surf.receiveShadow = true; g.add(surf);
  const u = new PL.Parts(), steel = 0x2a6a9a, red = 0xc83a2a, yel = 0xe8b830;
  fence(u, A.x1, A.z1, A.x2, A.z2, { N: [11, 14.5] }, 0x2a4a3a, 1.0);
  // swings: an A-frame with three seats
  const sx = A.x1 + 6, sz = A.z1 + 6; [-1, 1].forEach((s) => { u.add(limbGeo(2.6, 0.06, 0.06).rotateZ(0.22).translate(0, 2.55, 0), steel, sx - 3.4 + 0, 0, sz + s * 0.7); u.add(limbGeo(2.6, 0.06, 0.06).rotateZ(-0.22).translate(0, 2.55, 0), steel, sx + 3.4, 0, sz + s * 0.7); });
  u.add(new THREE.CylinderGeometry(0.07, 0.07, 6.9, 8).rotateZ(PI / 2), steel, sx, 2.55, sz);
  for (let k = 0; k < 3; k++) { const pv = new THREE.Group(); pv.position.set(sx - 2.1 + k * 2.1, 2.5, sz); g.add(pv); const c = new PL.Parts(); [-0.22, 0.22].forEach((o) => c.box(o, -1.95, 0, 0.015, 1.95, 0.015, 0x888888)); c.box(0, -2.0, 0, 0.5, 0.05, 0.22, 0x1a1a1a); c.mesh(MAT.v, pv); PLAYG.swings.push({ pv, ph: R() * 6, amp: 0 }); }
  col(sx - 3.6, sz - 1.2, sx + 3.6, sz + 1.2, { soft: true });
  // slide with a ladder and a little tower
  const tx = A.x2 - 6, tz = A.z1 + 7; [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]].forEach(([a, b]) => u.box(tx + a, 0, tz + b, 0.1, 2.6, 0.1, steel)); u.box(tx, 1.5, tz, 1.4, 0.08, 1.4, yel); u.add(new THREE.ConeGeometry(1.1, 1.0, 4).rotateY(PI / 4), red, tx, 3.1, tz);
  for (let k = 0; k < 6; k++) u.box(tx - 0.75, 0.25 * k, tz + 0.75 + k * 0.08, 0.05, 0.05, 0.6, steel); const sl = new THREE.BoxGeometry(0.7, 0.06, 3.6); sl.rotateX(-0.42); u.add(sl, yel, tx, 0.85, tz - 2.3); [-1, 1].forEach((s) => { const rl = new THREE.BoxGeometry(0.04, 0.2, 3.6); rl.rotateX(-0.42); u.add(rl, yel, tx + s * 0.35, 0.95, tz - 2.3); });
  col(tx - 0.8, tz - 4, tx + 0.8, tz + 0.8, { soft: true });
  // a climbing dome
  const dx = cx, dz = cz + 4; for (let i = 0; i < 8; i++) { const a = i / 8 * PI; u.add(new THREE.TorusGeometry(1.8, 0.035, 6, 24, PI).rotateY(a), red, dx, 0, dz); } u.add(new THREE.TorusGeometry(1.25, 0.035, 6, 24).rotateX(PI / 2), red, dx, 1.25, dz).add(new THREE.TorusGeometry(1.72, 0.035, 6, 28).rotateX(PI / 2), red, dx, 0.5, dz);
  col(dx - 1.8, dz - 1.8, dx + 1.8, dz + 1.8, { soft: true });
  // a seesaw and a roundabout (both move)
  const ssx = A.x1 + 6, ssz = A.z2 - 6; u.box(ssx, 0, ssz, 0.3, 0.5, 0.3, steel); const ss = new THREE.Group(); ss.position.set(ssx, 0.55, ssz); g.add(ss); const sp2 = new PL.Parts(); sp2.box(0, 0, 0, 0.3, 0.06, 4, yel); [-1.8, 1.8].forEach((z) => sp2.box(0, 0.06, z, 0.5, 0.3, 0.06, steel)); sp2.mesh(MAT.v, ss); PLAYG.seesaw = ss;
  const rx = A.x2 - 6, rz = A.z2 - 7; const rb = new THREE.Group(); rb.position.set(rx, 0, rz); g.add(rb); const rp = new PL.Parts(); rp.cyl(0, 0.25, 0, 1.6, 1.6, 0.08, 0xd8d8d8, 28); for (let k = 0; k < 4; k++) { const a = k / 4 * PI * 2; rp.box(Math.cos(a) * 0.75, 0.33, Math.sin(a) * 0.75, 0.04, 0.7, 0.04, red).box(Math.cos(a) * 0.4, 1.0, Math.sin(a) * 0.4, 0.04, 0.04, 0.8, red, -a); } rp.cyl(0, 0, 0, 0.12, 0.12, 1.05, steel, 8); rp.mesh(MAT.v, rb); PLAYG.round = rb; col(rx - 1.6, rz - 1.6, rx + 1.6, rz + 1.6, { soft: true });
  // a sandpit
  { const s2 = new PL.Parts(); s2.box(cx - 5, 0, cz - 4, 4, 0.3, 4, 0x8a6a4a); s2.mesh(MAT.v, g); const sd = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), new THREE.MeshStandardMaterial({ map: skinTex('#d8c08a', 0.12, 64, 64), roughness: 1 })); sd.rotation.x = -PI / 2; sd.position.set(cx - 5, 0.27, cz - 4); g.add(sd); }
  u.mesh(MAT.v, g);
  // the carousel: a striped canopy over prancing horses on brass poles, outside the playground fence
  const kx = A.x1 + 4, kz = A.z2 + 9; const car = new THREE.Group(); car.position.set(kx, 0, kz); g.add(car);
  const cb = new PL.Parts(); cb.cyl(0, 0, 0, 5.4, 5.6, 0.45, 0x8a6a4a, 40).cyl(0, 0, 0, 0.5, 0.5, 4.6, 0xd8b45a, 16); cb.mesh(MAT.v, car);
  const rot = new THREE.Group(); rot.position.y = 0.45; car.add(rot); const cr = new PL.Parts(); cr.cyl(0, 0, 0, 5.0, 5.0, 0.1, 0xe8dcc0, 40);
  for (let k = 0; k < 12; k++) { const a = k / 12 * PI * 2; cr.cyl(Math.cos(a) * 4.0, 0, Math.sin(a) * 4.0, 0.04, 0.04, 3.6, 0xd8b45a, 8); } cr.mesh(env(std({ metalness: 0.6, roughness: 0.3 })), rot);
  const stripes = cvTex(512, 64, (gg, W, H) => { for (let i = 0; i < 16; i++) { gg.fillStyle = i % 2 ? '#f4eee0' : '#c8283a'; gg.fillRect(i * W / 16, 0, W / 16, H); } });
  const can = new THREE.Mesh(new THREE.ConeGeometry(5.8, 2.0, 32, 1, true), new THREE.MeshStandardMaterial({ map: stripes, side: THREE.DoubleSide, roughness: 0.8 })); can.position.y = 4.7; rot.add(can);
  const val = new THREE.Mesh(new THREE.CylinderGeometry(5.8, 5.8, 0.6, 32, 1, true), new THREE.MeshStandardMaterial({ map: stripes, side: THREE.DoubleSide, roughness: 0.8 })); val.position.y = 3.6; rot.add(val);
  PLAYG.carHorses = []; for (let k = 0; k < 6; k++) { const a = k / 6 * PI * 2 + 0.26, h = carouselHorse(k); h.position.set(Math.cos(a) * 4.0, 1.0, Math.sin(a) * 4.0); h.rotation.y = -a; rot.add(h); PLAYG.carHorses.push({ h, ph: k * 1.3 }); }
  const bulbs = []; for (let k = 0; k < 32; k++) { const a = k / 32 * PI * 2; bulbs.push(Math.cos(a) * 5.75, 3.3, Math.sin(a) * 5.75); } const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bulbs, 3));
  const bm = new THREE.PointsMaterial({ color: 0xffd88a, size: 0.28, sizeAttenuation: true, transparent: true, opacity: 0.9 }); rot.add(new THREE.Points(bg, bm)); PLAYG.bulbs = bm;
  PLAYG.car = { g: car, rot, x: kx, z: kz, spin: 0 }; col(kx - 5.4, kz - 5.4, kx + 5.4, kz + 5.4, { top: 5.6 });
}
function carouselHorse(k) {
  const g = new THREE.Group(), cols = [0xf4efe6, 0xd8c0a0, 0x3a2a22, 0xf4efe6, 0x8a5a3a, 0xe8e0d0], m = new THREE.MeshStandardMaterial({ color: cols[k % 6], roughness: 0.4, metalness: 0.1 }), gold = new THREE.MeshStandardMaterial({ color: 0xd8b45a, metalness: 0.8, roughness: 0.3 });
  const add = (geo, mat, x, y, z, rx, ry, rz) => { const me = new THREE.Mesh(geo, mat); me.position.set(x, y, z); me.rotation.set(rx || 0, ry || 0, rz || 0); me.castShadow = true; g.add(me); return me; };
  add(ellip(0.2, 0.24, 0.55), m, 0, 0, 0); add(ellip(0.1, 0.24, 0.12), m, 0, 0.22, 0.42, -0.6); add(ellip(0.09, 0.1, 0.22), m, 0, 0.44, 0.6, 0.3); add(new THREE.BoxGeometry(0.42, 0.06, 0.4), gold, 0, 0.22, -0.05);
  [[-0.1, 0.3, -0.9], [0.1, 0.3, -0.6], [-0.1, -0.35, 0.5], [0.1, -0.35, 0.3]].forEach(([x, z, r]) => add(limbGeo(0.5, 0.045, 0.035), m, x, -0.1, z, r)); return g;
}

/* ── Willow Close: a house on its own lot with a garden, a driveway and a garage ── */
function house(g, h) {
  const face = h.s < 0 ? PI / 2 : -PI / 2, fx = Math.sin(face), lotX = h.x, lotZ = h.z;
  h.face = face; h.forSale = h.i === 2 || h.i === 5;
  const u = new PL.Parts();
  // garden: lawn, hedges round the back and sides, a path to the door, a driveway to the garage
  lawn(g, lotX + (fx > 0 ? -9.5 : -7.2), lotZ - 8.8, lotX + (fx > 0 ? 7.2 : 9.5), lotZ + 8.8, 0.025);
  const hx = h.s < 0 ? lotX - 9.8 : lotX + 9.8; u.box(hx, 0, lotZ, 0.9, 1.3, 17.6, 0x3a5a2a); [lotZ - 9, lotZ + 9].forEach((z) => u.box(lotX - fx * 1.2, 0, z, 16, 1.3, 0.8, 0x3a5a2a));
  col(hx - 0.45, lotZ - 8.8, hx + 0.45, lotZ + 8.8); [lotZ - 9, lotZ + 9].forEach((z) => col(lotX - fx * 1.2 - 8, z - 0.4, lotX - fx * 1.2 + 8, z + 0.4));
  strip(g, lotX + fx * 9.6, lotZ - 2.5, lotX + fx * 4.4, lotZ - 2.5, 1.4, paveTex(), 0.05, 1, 3);
  strip(g, lotX + fx * 9.6, lotZ + 5.2, lotX - fx * 2.5, lotZ + 5.2, 3.4, paveTex(), 0.045, 1.5, 6);
  // the house itself: two storeys, brick or painted render, a tiled roof with a chimney, a porch over the door
  const look = HOUSE_LOOKS[h.i % HOUSE_LOOKS.length], hb = building(g, { x: lotX - fx * 0.8, z: lotZ - 2.5, w: 9, d: 8, h: 6.0, ry: face, fac: Object.assign({ floors: 2, bays: 3, winW: 1.25, winH: 1.45, doorCol: look.door, seed: h.i * 3 }, look.fac), roof: look.roof, roofCol: look.roofCol, rise: look.roof === 'hip' ? 3.2 : 3.4 });
  h.door = hb.door;
  { const ch = new PL.Parts(), cx = lotX - fx * 0.8 - fx * 1.5, cz = lotZ - 2.5 - 2.6; ch.box(cx, 6.0, cz, 0.9, 3.4, 0.9, look.chim).box(cx, 9.4, cz, 1.05, 0.18, 1.05, 0x6a6a6a).cyl(cx - 0.18, 9.58, cz, 0.12, 0.12, 0.35, 0xa8583a, 8).cyl(cx + 0.18, 9.58, cz, 0.12, 0.12, 0.35, 0xa8583a, 8); ch.mesh(MAT.v, g); }
  // the garage, with a roller door that opens for its owner
  const gx = lotX - fx * 1.6, gz = lotZ + 5.2; u.box(gx, 0, gz, 6, 3.0, 4.2, 0xd8d0c0).box(gx, 3.0, gz, 6.3, 0.25, 4.5, 0x5a5a5a);
  col(gx - 3, gz - 2.1, gx + 3, gz + 2.1, { top: 3.2 });
  const door = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.6, 1, 8), new THREE.MeshStandardMaterial({ map: cvTex(64, 128, (gg, W, H) => { for (let i = 0; i < 12; i++) { gg.fillStyle = i % 2 ? '#c8c4bc' : '#dedad2'; gg.fillRect(0, i * H / 12, W, H / 12); } }), roughness: 0.6, metalness: 0.2 }));
  door.position.set(gx + fx * 3.02, 1.3, gz); door.rotation.y = face; g.add(door); h.gdoor = door;
  // a letterbox at the gate, a little lamp by the door
  u.box(lotX + fx * 9.3, 0, lotZ - 4.1, 0.12, 1.1, 0.12, 0x2a2a2a).box(lotX + fx * 9.3, 1.1, lotZ - 4.1, 0.45, 0.35, 0.3, 0xa82a22);
  u.mesh(MAT.v, g);
  const nm = PL.sign([h.name], { w: 512, h: 96, bg: '#f2eee6', fg: '#2a2a2a', size: 44 }, 1.4, 0.26); nm.position.set(lotX + fx * 9.35, 1.0, lotZ - 3.8); nm.rotation.y = face; g.add(nm);
  if (h.forSale) { const sg = new PL.Parts(); sg.box(lotX + fx * 8.4, 0, lotZ - 6, 0.1, 2.2, 0.1, 0xf2f2f2); sg.mesh(MAT.v, g); const s2 = PL.sign(['FOR SALE', '1500 🪙'], { w: 512, h: 256, bg: '#c8283a', fg: '#ffffff', size: 76, small: 0.6 }, 1.3, 0.65); s2.position.set(lotX + fx * 8.4, 2.0, lotZ - 6); s2.rotation.y = face; g.add(s2); h.saleSign = [s2]; }
  // neighbours' cars sit in the driveways of the occupied homes
  if (!h.forSale) { const cars = ['car-suv', 'car-normalcar1', 'car-sedan', 'car-hatchback-sports', 'car-normalcar2']; const cm = kMesh(cars[h.i % cars.length], 4.4); if (cm) { cm.position.set(lotX + fx * 6.2, 0, gz); cm.rotation.y = face + PI; g.add(cm); col(lotX + fx * 6.2 - 1.3, gz - 1.3, lotX + fx * 6.2 + 1.3, gz + 1.3, { soft: true }); } }
}

/* ── Meadowbrook Farm ── */
const FARM = { animals: [], fields: [] };
function farm(g) {
  const kb = new C.KitBatch(), u = new PL.Parts();
  // the fields, north of the avenue: furrows, then rows of crops at different stages
  const furrowT = cvTex(64, 64, (gg, W, H) => { for (let x = 0; x < W; x += 8) { gg.fillStyle = x % 16 ? '#6a4a30' : '#54391f'; gg.fillRect(x, 0, 8, H); } for (let i = 0; i < 300; i++) { gg.fillStyle = 'rgba(30,20,10,.2)'; gg.fillRect(Math.random() * W, Math.random() * H, 2, 2); } });
  const F = [{ x1: 218, x2: 246, crop: 'cr2-wheat4', sz: 1.1 }, { x1: 249, x2: 270, crop: 'cr2-corn4', sz: 2.1 }, { x1: 273, x2: 286, crop: 'cr2-pumpkin3', sz: 0.8 }, { x1: 288, x2: 297, crop: 'cr2-lettuce3', sz: 0.5 }];
  F.forEach((f) => { const t = furrowT.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set((f.x2 - f.x1) / 3.6, 22 / 3.6); const m = new THREE.Mesh(new THREE.PlaneGeometry(f.x2 - f.x1, 22), new THREE.MeshStandardMaterial({ map: t, roughness: 1 })); m.rotation.x = -PI / 2; m.position.set((f.x1 + f.x2) / 2, 0.035, 117); m.receiveShadow = true; g.add(m);
    for (let x = f.x1 + 0.9; x < f.x2 - 0.5; x += f.sz < 1 ? 1.8 : 1.35) for (let z = 107; z < 127.5; z += f.sz < 1 ? 1.6 : 1.15) kAdd(kb, f.crop, x + RR(-0.12, 0.12), z, f.sz * RR(0.85, 1.1), R() * 6.28); FARM.fields.push(f); });
  fence(u, 216, 104, 299, 130, { S: [50, 54] }, 0x7a5a3a, 1.1);
  // the farmyard: a red barn, a silo, the farmhouse, a paddock with cows and horses
  const bx = 284, bz = 168; const barn = building(g, { x: bx, z: bz, w: 14, d: 20, h: 6.5, ry: -PI / 2, fac: { wall: '#9a2e24', floors: 1, bays: 3, winW: 1.0, winH: 1.0, plinth: 'rgba(255,255,255,.4)', cornice: '#f2eee6' }, roof: 'gable', roofCol: 0x3a3a3c, rise: 4.5, door: false, steps: false, canopy: false });
  { const bdoor = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), new THREE.MeshStandardMaterial({ map: cvTex(128, 128, (gg, W, H) => { gg.fillStyle = '#8a2a20'; gg.fillRect(0, 0, W, H); gg.strokeStyle = '#f2eee6'; gg.lineWidth = 8; gg.strokeRect(4, 4, W - 8, H - 8); gg.beginPath(); gg.moveTo(4, 4); gg.lineTo(W - 4, H - 4); gg.moveTo(W - 4, 4); gg.lineTo(4, H - 4); gg.stroke(); }), roughness: 0.8 })); bdoor.position.set(bx - 10.03, 2.5, bz); bdoor.rotation.y = -PI / 2; g.add(bdoor); }
  u.cyl(292, 0, 196, 3.2, 3.2, 15, 0xc8c4b8, 24).add(new THREE.SphereGeometry(3.2, 24, 10, 0, PI * 2, 0, PI / 2), 0x8a8e94, 292, 15, 196); for (let k = 1; k < 7; k++) u.cyl(292, k * 2.1, 196, 3.25, 3.25, 0.12, 0x9a968a, 24);
  col(288.8, 192.8, 295.2, 199.2, { top: 18 }); solids.push({ x1: 288.8, x2: 295.2, z1: 192.8, z2: 199.2, top: 18 });
  building(g, { x: 258, z: 212, w: 12, d: 9, h: 6.2, ry: PI / 2, fac: { wall: '#f0ece2', floors: 2, bays: 4, winW: 1.2, winH: 1.4, doorCol: '#2a4a2a', cornice: '#ffffff' }, roof: 'gable', roofCol: 0x4a3a34, rise: 3.6 });
  { // round straw bales stacked against the barn: combed straw round the side, a rolled spiral on each end
    const straw = (gg, n, fn) => { for (let i = 0; i < n; i++) { gg.strokeStyle = ['#e6cd8c', '#c9a65c', '#d8ba72', '#a98645', '#f0dca4'][i % 5]; gg.lineWidth = 0.6 + Math.random() * 1.3; gg.globalAlpha = 0.35 + Math.random() * 0.5; gg.beginPath(); fn(gg); gg.stroke(); } gg.globalAlpha = 1; };
    const side = cvTex(512, 128, (gg, W, H) => { gg.fillStyle = '#cfae68'; gg.fillRect(0, 0, W, H); straw(gg, 1500, (q) => { const x = Math.random() * W, y = Math.random() * H, l = 14 + Math.random() * 40; q.moveTo(x, y); q.quadraticCurveTo(x + l / 2, y + (Math.random() - 0.5) * 9, x + l, y + (Math.random() - 0.5) * 6); }); gg.strokeStyle = 'rgba(96,70,30,.55)'; gg.lineWidth = 1.6; for (let y = 14; y < H; y += 20) { gg.beginPath(); gg.moveTo(0, y); gg.lineTo(W, y); gg.stroke(); } });
    const end = cvTex(256, 256, (gg, W) => { gg.fillStyle = '#c2a05a'; gg.fillRect(0, 0, W, W); gg.lineCap = 'round'; straw(gg, 1100, (q) => { const r = Math.sqrt(Math.random()) * 124, a = Math.random() * 6.28, b = 0.12 + Math.random() * 0.4; q.arc(128, 128, r + 1, a, a + b); }); gg.strokeStyle = 'rgba(84,58,22,.55)'; gg.lineWidth = 2.4; gg.beginPath(); for (let a = 0; a < 62; a += 0.1) { const r = a * 2; gg.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } gg.stroke(); });
    side.wrapS = THREE.RepeatWrapping; const n = 7, r = 0.78, w = 1.15, gS = new THREE.LatheGeometry([[r - 0.07, -w / 2], [r, -w / 2 + 0.08], [r + 0.012, 0], [r, w / 2 - 0.08], [r - 0.07, w / 2]].map((q) => new THREE.Vector2(q[0], q[1])), 36).rotateX(PI / 2), gE = new THREE.CircleGeometry(r - 0.06, 32);
    const a = new THREE.InstancedMesh(gS, new THREE.MeshStandardMaterial({ map: side, roughness: 1, side: THREE.DoubleSide }), n), b = new THREE.InstancedMesh(gE, new THREE.MeshStandardMaterial({ map: end, roughness: 1 }), n * 2), M = new THREE.Matrix4(), q = new THREE.Quaternion(), E = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
    for (let k = 0; k < n; k++) { const up = k > 3, x = 277 + (up ? k - 4 + 0.5 : k) * 1.6, y = up ? 0.75 + 1.36 : 0.75, z = 177.05 + (k % 3 - 1) * 0.05, t = (k * 2.1) % 6.28; a.setMatrixAt(k, M.compose(v.set(x, y, z), q.setFromEuler(E.set(0, 0, t)), one)); [1, -1].forEach((e, i) => b.setMatrixAt(k * 2 + i, M.compose(v.set(x, y, z + e * (w / 2 - 0.004)), q.setFromEuler(E.set(0, e < 0 ? PI : 0, t, 'YXZ')), one))); }
    [a, b].forEach((m) => { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); }); col(276.2, 176.4, 282.6, 177.7, { top: 1.5 }); }
  const PAD = { x1: 238, x2: 262, z1: 151, z2: 196 }; FARM.PAD = PAD; fence(u, PAD.x1, PAD.z1, PAD.x2, PAD.z2, { E: [18, 22] }, 0x7a5a3a, 1.2);
  u.box(250, 0, 192, 3, 0.6, 1, 0x7a6a5a);
  u.mesh(MAT.v, g); kb.flush(g);
  // the farm shop: a wooden stall at the lane end
  const st = new PL.Parts(); st.box(277, 0, 150, 4, 1.0, 1.6, 0x8a6a4a).box(275.2, 0, 150.6, 0.12, 2.6, 0.12, 0x6a4a3a).box(278.8, 0, 150.6, 0.12, 2.6, 0.12, 0x6a4a3a).box(277, 2.6, 150.3, 4.6, 0.1, 2.2, 0x3a6a3a); st.mesh(MAT.v, g);
  for (let k = 0; k < 5; k++) { const fm = kMesh(['fd-apple', 'fd-carrot', 'fd-tomato', 'fd-pumpkin', 'fd-bread'][k], 0.35); if (fm) { fm.position.set(275.6 + k * 0.7, 1.05, 150); g.add(fm); } }
  const ss = PL.sign(['🧺 Meadowbrook Farm Shop'], { w: 768, h: 110, bg: '#3a6a3a', size: 54 }, 3.6, 0.52); ss.position.set(277, 2.25, 149.15); ss.rotation.y = PI; g.add(ss); col(275, 149.2, 279, 150.8);
  FARM.shop = [277, 147.6];
}

/* ════════════════════ INSIDE: rooms you can walk into ════════════════════ */
let AC = null; function tone(f, d, v, type) { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); const o = AC.createOscillator(), gn = AC.createGain(); o.type = type || 'sine'; o.frequency.value = f; gn.gain.setValueAtTime(v || 0.08, AC.currentTime); gn.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + (d || 1)); o.connect(gn); gn.connect(AC.destination); o.start(); o.stop(AC.currentTime + (d || 1)); } catch (e) {} }
const bell = () => { [880, 1320, 1760, 2640].forEach((f, i) => tone(f, 2.4 - i * 0.4, 0.06 / (i + 1))); };
function card(title, lines, btns) {
  const sh = C.mk('div', 'sheet'); sh.append(C.mk('h3', '', title)); [].concat(lines || []).forEach((l) => sh.append(C.mk('p', 'muted', l)));
  const row = C.mk('div', 'srow'); (btns || [['Close', null]]).forEach(([t, f], i) => row.append(C.btn(t, () => { C.closeOverlay(); if (f) f(); }, 'pbtn' + (i ? ' ghost' : '')))); sh.append(row); C.openOverlay(sh); return sh;
}
const coins = () => (window.TownPlus && TownPlus.Save) ? TownPlus.Save : null;
async function pay(n, why) { const S = coins(); if (!S) return true; return S.tx(-n, why); }
function earn(n, why) { const S = coins(); if (S) S.tx(n, why); }
const here = (r) => PL.Inside.cur === r;
const at = (r, x, z, d) => Math.hypot(C.player.x - (r.IX + x), C.player.z - (r.IZ + z)) < (d || 1.8);
const FACTS = [
  'Octopuses have three hearts and blue blood.', 'A day on Venus is longer than its year.', 'Honey never spoils: pots thousands of years old are still edible.', 'Bananas are berries, but strawberries are not.',
  'The Eiffel Tower grows about 15 cm taller in summer heat.', 'Sea otters hold hands while they sleep so they don\'t drift apart.', 'A group of flamingos is called a flamboyance.', 'Light from the Sun takes about 8 minutes to reach us.',
  'Your heart beats around 100,000 times a day.', 'Wombat droppings are cube-shaped.', 'There are more trees on Earth than stars in the Milky Way.', 'Elephants can recognise themselves in a mirror.',
];
const READS = [
  ['The Lighthouse Keeper', 'Every night she climbed the hundred steps and lit the lamp, not for the ships she could see, but for the ones still far out in the dark.'],
  ['Small Kindnesses', 'He left the porch light on for the neighbour who worked late. Neither of them ever mentioned it. Both of them noticed every night.'],
  ['The Map of Us', 'They drew a map of every place they had been together. The empty corners were not sad: they were just the places they hadn\'t gone yet.'],
  ['Rain on the Roof', 'Some sounds feel like home before you know why. Rain on the roof was one. Your voice from the next room was the other.'],
];
function makeRooms() {
  const T = PL.TX, X = (r, x, z, fn) => fn(r.IX + x, r.IZ + z);
  ROOMS.school = PL.room({ id: 'school', name: 'Southside Primary', emoji: '🏫', w: 14, d: 11, h: 3.4, floorTex: T.wood, wall: 0xf2ead8, hello: 'Year 4 · The Solar System',
    fill(g, r, cl) { const u = new PL.Parts(); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const x = -4.5 + j * 3, z = -1 + i * 2.2; u.box(x, 0.55, z, 1.2, 0.04, 0.55, 0xd8c098).box(x, 0.45, z, 1.1, 0.08, 0.45, 0xb8a07a); [[-0.5, -0.22], [0.5, 0.22], [-0.5, 0.22], [0.5, -0.22]].forEach(([a, b]) => u.box(x + a, 0, z + b, 0.035, 0.55, 0.035, 0x6a6e74)); u.add(LB.rbox(0.36, 0.035, 0.34, 0.015), 0x2a6aa8, x, 0.29, z + 0.68).add(LB.rbox(0.36, 0.2, 0.03, 0.012), 0x2a6aa8, x, 0.5, z + 0.86); [[-0.15, 0.54], [0.15, 0.54], [-0.15, 0.84], [0.15, 0.84]].forEach(([a, b]) => u.box(x + a, 0, z + b, 0.025, b > 0.6 ? 0.55 : 0.29, 0.025, 0x8a8e94)); u.box(x - 0.2, 0.59, z, 0.26, 0.012, 0.2, 0xfaf8f0).box(x + 0.25, 0.59, z - 0.08, 0.2, 0.03, 0.14, RP([0xc85a3a, 0x3a7a9a, 0xe0b040, 0x5a8a4a])).box(x + 0.05, 0.59, z + 0.05, 0.012, 0.01, 0.14, 0xe0a020); cl(x - 0.6, z - 0.3, x + 0.6, z + 0.9); if (R() < 0.75) PL.staffAt(r, x, z + 0.7, PI, { sit: true, s: 0.66, cols: { shirt: RP([0x2a4a8a, 0xc83a2a, 0x3a8a4a, 0xe8b830]) } }); }
      u.box(0, 0.8, -5.1, 5, 1.8, 0.06, 0xf8f8f4).box(3.8, 0, -3.8, 1.6, 0.76, 0.8, 0x8a6a4a); u.mesh(PL.imat(), g); const wb = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.7), new THREE.MeshBasicMaterial({ map: LB.textTex(['The Solar System 🌍', 'Mercury · Venus · Earth · Mars', 'Jupiter · Saturn · Uranus · Neptune'], { w: 1024, h: 360, bg: '#f8f8f4', fg: '#1a3a6a', size: 64, small: 0.6 }) })); wb.position.set(0, 1.7, -5.06); g.add(wb);
      PL.staffAt(r, 2.6, -3.8, 0, { cols: { shirt: 0x6a3a5a } }); } });
  ROOMS.uni = PL.room({ id: 'uni', name: 'Southside University · Great Hall', emoji: '🎓', w: 18, d: 16, h: 6.5, floorTex: T.wood, wall: 0xe8e0d0, hello: 'Lecture: Why the sky is blue',
    fill(g, r, cl) { const u = new PL.Parts(); for (let k = 0; k < 6; k++) { const z = 1 + k * 1.1, y = k * 0.3; [-1, 1].forEach((q) => { u.box(q * 4.9, 0, z, 6.8, y + 0.3, 1.1, 0x7a5a3a).box(q * 4.9, y + 0.3, z + 0.22, 6.4, 0.42, 0.36, 0x5a3a24).box(q * 4.9, y + 0.72, z + 0.42, 6.4, 0.42, 0.05, 0x6a4630).box(q * 4.9, y + 0.95, z - 0.42, 6.4, 0.04, 0.34, 0xa8845c).box(q * 4.9, y + 0.3, z - 0.5, 6.4, 0.65, 0.04, 0x6a4630).box(q * 1.52, y + 0.3, z, 0.05, 0.85, 1.1, 0x5a3a24); for (let s = 0; s < 4; s++) if (R() < 0.6) PL.staffAt(r, q * (2.4 + s * 1.6), z + 0.12, PI, { sit: true, sitY: y + 0.3 }); }); } u.box(0, 0, -4.5, 1, 1.1, 0.7, 0x5a3a24).box(0, 1.6, -7.85, 9, 4, 0.1, 0x1a1a1e); u.mesh(PL.imat(), g); cl(-8.4, 0.4, -1.48, 7.6); cl(1.48, 0.4, 8.4, 7.6);
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 3.6), new THREE.MeshBasicMaterial({ map: LB.textTex(['Why is the sky blue?', 'Sunlight scatters off air molecules —', 'blue light scatters the most.'], { w: 1024, h: 430, bg: '#10203a', fg: '#e8f0ff', size: 66, small: 0.62 }) })); sc.position.set(0, 3.6, -7.78); g.add(sc); PL.staffAt(r, 0, -4.95, 0, {}); } });
  ROOMS.lib = PL.room({ id: 'lib', name: 'Southside Library', emoji: '📚', w: 16, d: 13, h: 4.2, floorTex: T.carpet, wall: 0xeae2d2, hello: 'Quiet please 🤫',
    fill(g, r, cl) { const u = new PL.Parts(); [-7.6, 7.6].forEach((x) => { u.box(x, 0, -1, 0.6, 3.6, 10, 0x5a3a24); cl(x - 0.3, -6, x + 0.3, 4); }); for (let k = 0; k < 3; k++) { u.box(-3 + k * 3, 0, -5.9, 2.6, 3.4, 0.5, 0x5a3a24); cl(-4.3 + k * 3, -6.2, -1.7 + k * 3, -5.6); } [[-3, 0], [3, 0], [0, 2.8]].forEach(([x, z]) => { u.box(x, 0.74, z, 2.2, 0.06, 1.1, 0x8a6a4a).box(x, 0, z, 0.1, 0.74, 0.1, 0x5a3a24); cl(x - 1.1, z - 0.55, x + 1.1, z + 0.55); PL.seatAt(r, x - 0.6, z + 0.9, PI); PL.seatAt(r, x + 0.6, z - 0.9, 0); }); u.mesh(PL.imat(), g);
      const bm = PL.tmat(T.books); [-7.28, 7.28].forEach((x, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.4), bm); m.position.set(x, 1.8, -1); m.rotation.y = i ? -PI / 2 : PI / 2; g.add(m); }); for (let k = 0; k < 3; k++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.4), bm); m.position.set(-3 + k * 3, 1.7, -5.64); g.add(m); }
      PL.staffAt(r, 5.5, 4.2, PI, { cols: { shirt: 0x3a5a4a } }); PL.staffAt(r, -3.6, 0.9, PI, { sit: true }); PL.staffAt(r, 0.6, 2.0, 0, { sit: true }); } });
  ROOMS.museum = PL.room({ id: 'museum', name: 'Museum & Art Gallery', emoji: '🖼️', w: 30, d: 16, h: 5.4, floorTex: T.wood, wall: 0xf4f2ee, hello: 'Exhibition: Our Little Universe', camDist: 5,
    fill(g, r, cl) { const u = new PL.Parts(); MUS.slots = [];
      for (let k = 0; k < 6; k++) { MUS.slots.push({ x: -12.5 + k * 5, z: -7.9, ry: 0 }); MUS.slots.push({ x: -12.5 + k * 5, z: 7.9, ry: PI, skip: Math.abs(-12.5 + k * 5) < 2 }); } MUS.slots.push({ x: -14.9, z: 0, ry: PI / 2 }, { x: 14.9, z: 0, ry: -PI / 2 });
      MUS.slots = MUS.slots.filter((s) => !s.skip); MUS.slots.forEach((s) => { const fr = new THREE.Group(); fr.position.set(s.x, 2.2, s.z); fr.rotation.y = s.ry; g.add(fr); const pic = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), PL.selfLit(new THREE.MeshStandardMaterial({ color: 0xdedad2, roughness: 0.6 }))); pic.position.z = 0.072; fr.add(pic); const bd = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 0.08), PL.imat({ vertexColors: false, color: 0x2a2420, roughness: 0.5 })); bd.position.z = 0.02; fr.add(bd); s.fr = fr; s.pic = pic; s.bd = bd; s.wx = r.IX + s.x + Math.sin(s.ry) * 1.8; s.wz = r.IZ + s.z + Math.cos(s.ry) * 1.8; });
      // exhibits on plinths down the middle, with ropes
      [[-9, 'dino'], [-3, 'vase'], [3, 'bust'], [9, 'ship']].forEach(([x, k]) => { u.box(x, 0, 0, k === 'dino' ? 5 : 1.4, k === 'dino' ? 0.4 : 1.1, k === 'dino' ? 2.2 : 1.4, 0xe8e4dc); cl(x - (k === 'dino' ? 2.7 : 0.9), -1.3, x + (k === 'dino' ? 2.7 : 0.9), 1.3); const ex = exhibit(k); ex.position.set(x, k === 'dino' ? 0.4 : 1.1, 0); g.add(ex); });
      u.box(0, 0, 4.6, 3, 0.45, 0.7, 0x6a4a3a); PL.seatAt(r, -0.7, 4.6, PI, 0.45); PL.seatAt(r, 0.7, 4.6, PI, 0.45); u.mesh(PL.imat(), g); PL.staffAt(r, 13, 5.5, -PI / 2, { cols: { shirt: 0x1a1a22 } });
      MUS.r = r; },
    onEnter() { loadGallery(); }, onLeave() { unloadGallery(); } });
  ROOMS.church = PL.room({ id: 'church', name: 'St Mary\'s Church', emoji: '⛪', w: 12, d: 24, h: 9, floorTex: T.marble, wall: 0xe4dccb, hello: 'All are welcome', camDist: 5,
    fill(g, r, cl) { const u = new PL.Parts(); for (let k = 0; k < 8; k++) [-1, 1].forEach((s) => { const z = -4 + k * 1.6; u.box(s * 3, 0, z, 4, 0.45, 0.5, 0x5a3a24).box(s * 3, 0.45, z + 0.25, 4, 0.55, 0.08, 0x5a3a24); cl(s * 3 - 2, z - 0.3, s * 3 + 2, z + 0.35); PL.seatAt(r, s * 3 - 1, z - 0.35, PI, 0.45); PL.seatAt(r, s * 3 + 1, z - 0.35, PI, 0.45); if (R() < 0.25) PL.staffAt(r, s * 3 + RR(-1.5, 1.5), z - 0.3, PI, { sit: true }); });
      u.box(0, 0, -10.2, 6, 0.5, 2.8, 0xd8d0c0).box(0, 0.5, -10.6, 2.6, 1.05, 1.0, 0xf4f0e8).box(0, 1.55, -10.6, 2.8, 0.05, 1.2, 0xc8283a); cl(-3, -11.6, 3, -8.8); for (let k = 0; k < 9; k++) u.cyl(-2.4 + k * 0.6, 3, -11.85, 0.1, 0.1, 2 + Math.sin(k / 8 * PI) * 2.2, 0xc8b070, 10);
      const carpet = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 18), PL.imat({ vertexColors: false, color: 0x8a1a2a, roughness: 0.9 })); carpet.rotation.x = -PI / 2; carpet.position.set(0, 0.035, 1); g.add(carpet); u.mesh(PL.imat(), g);
      const sg = new THREE.MeshStandardMaterial({ map: roseTex(), emissive: 0xffffff, emissiveMap: roseTex(), emissiveIntensity: 0.9 }); for (let k = 0; k < 4; k++) [-1, 1].forEach((s) => { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 3.4), sg); w.position.set(s * 5.95, 4.4, -7 + k * 5); w.rotation.y = -s * PI / 2; g.add(w); });
      const rw = new THREE.Mesh(new THREE.CircleGeometry(1.8, 32), sg); rw.position.set(0, 6.4, -11.95); g.add(rw); CH.candles = []; CH.g = g; CH.r = r; } });
  ROOMS.temple = PL.room({ id: 'temple', name: 'Shri Ganesh Mandir', emoji: '🛕', w: 12, d: 13, h: 6, floorTex: T.marble, wall: 0xf2e6cc, hello: 'Please leave your shoes at the door 🙏',
    fill(g, r, cl) { const u = new PL.Parts(); [[-4, -2], [4, -2], [-4, 2.5], [4, 2.5]].forEach(([x, z]) => { u.cyl(x, 0, z, 0.32, 0.36, 6, 0xe8d4a8, 12); cl(x - 0.36, z - 0.36, x + 0.36, z + 0.36); });
      u.box(0, 0, -5.6, 4.4, 0.8, 1.6, 0xd8c098).box(0, 0.8, -6.0, 3.4, 3.6, 0.5, 0xc8a060).box(0, 4.4, -5.9, 4.0, 0.6, 1.0, 0xd4a020); const arch = new THREE.TorusGeometry(1.3, 0.12, 8, 24, PI); u.add(arch, 0xd4a020, 0, 2.3, -5.7);
      for (let k = 0; k < 24; k++) { const a = k / 23 * PI; u.add(new THREE.SphereGeometry(0.09, 6, 4), k % 2 ? 0xff8a1a : 0xffc21a, Math.cos(a) * 1.5, 2.3 + Math.sin(a) * 1.5, -5.62); }
      u.cyl(-2.4, 0, -4.4, 0.25, 0.35, 0.1, 0xb88a3a, 12).cyl(2.4, 0, -4.4, 0.25, 0.35, 0.1, 0xb88a3a, 12); cl(-2.3, -6.4, 2.3, -4.7); u.mesh(PL.imat({ metalness: 0.3 }), g);
      const bl = new THREE.Group(); bl.position.set(1.4, 3.4, -3.2); g.add(bl); const bp = new PL.Parts(); bp.box(0, 0.25, 0, 0.02, 0.5, 0.02, 0x8a6a3a).add(new THREE.CylinderGeometry(0.09, 0.18, 0.3, 14, 1, true), 0xd4a020, 0, 0, 0); bp.mesh(PL.imat({ metalness: 0.7, roughness: 0.3 }), bl); TEM.bell = bl;
      const lamp = PL.glow(0xffb050, 2.4, 0.8); lamp.position.set(0, 1.4, -5.1); g.add(lamp); TEM.g = g; TEM.r = r; TEM.diyas = []; } });
  ROOMS.pets = PL.room({ id: 'pets', name: 'Paws & Claws Pet Shop', emoji: '🐾', w: 12, d: 9, h: 3.4, floorTex: T.tile, wall: 0xf2ece0, hello: 'Puppies, fish and treats',
    fill(g, r, cl) { const u = new PL.Parts(); u.box(-5.6, 0, -1, 0.6, 2.2, 6, 0xe8e4dc).box(5.0, 0.9, -3.8, 1.6, 0.05, 0.8, 0x8a6a4a).box(5.0, 0, -3.8, 1.6, 0.9, 0.8, 0x8a6a4a); cl(-5.9, -4, -5.3, 2); cl(4.2, -4.2, 5.8, -3.4); u.mesh(PL.imat(), g);
      const gm = PL.tmat(PL.TX.goods); const sh = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.2), gm); sh.position.set(-5.28, 1.1, -1); sh.rotation.y = PI / 2; g.add(sh);
      // two fish tanks, lit blue, with fish swimming in them
      PET.fish = []; [[-1.5, -4.0], [1.5, -4.0]].forEach(([x, z]) => { const tk = new PL.Parts(); tk.box(x, 0, z, 2.4, 0.9, 0.8, 0x2a2a2e); tk.mesh(PL.imat(), g); const gl = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.0, 0.8), new THREE.MeshStandardMaterial({ color: 0x4aa8d8, transparent: true, opacity: 0.35, emissive: 0x1a5a8a, emissiveIntensity: 0.6, roughness: 0.05 })); gl.position.set(x, 1.4, z); g.add(gl); cl(x - 1.2, z - 0.4, x + 1.2, z + 0.4);
        ['fs-clownfish', 'fs-goldfish', 'fs-bluetang', 'fs-betta'].forEach((n, i) => { const fm = kMesh(n, 0.22); if (fm) { fm.position.set(x, 1.4, z); g.add(fm); PET.fish.push({ m: fm, cx: x, cz: z, ph: R() * 6, sp: RR(0.6, 1.1) }); } }); });
      // a puppy pen
      const pen = new PL.Parts(); fence(pen, 1.5, 0.5, 5.2, 3.6, {}, 0xe8e4dc, 0.7, true); pen.mesh(PL.imat(), g); cl(1.5, 0.5, 5.2, 0.6); cl(1.5, 3.5, 5.2, 3.6); cl(1.5, 0.5, 1.6, 3.6); cl(5.1, 0.5, 5.2, 3.6); PET.pen = { x1: 1.9, x2: 4.8, z1: 0.9, z2: 3.2 };
      PL.staffAt(r, 5.0, -2.8, PI, { cols: { shirt: 0x2a6a5a } }); PET.r = r; },
    onEnter() { petPups(); } });
  ROOMS.vet = PL.room({ id: 'vet', name: 'Southside Vets', emoji: '🩺', w: 11, d: 9, h: 3.2, floorTex: T.tile, wall: 0xf4f6f6, hello: 'Healthy, happy pets',
    fill(g, r, cl) { const u = new PL.Parts(); u.box(-3.5, 0, -3.2, 3, 1.05, 0.8, 0xe8ecef).box(3, 0.85, -2, 1.8, 0.06, 0.9, 0xc8ccd0).box(3, 0, -2, 0.2, 0.85, 0.2, 0x8a8e94).box(-5.2, 0, 1.5, 0.5, 0.45, 3, 0x4a7a9a); cl(-5, -3.6, -2, -2.8); cl(2.1, -2.45, 3.9, -1.55); cl(-5.45, 0, -4.95, 3); u.mesh(PL.imat(), g);
      [[-5.1, 0.6], [-5.1, 1.5], [-5.1, 2.4]].forEach(([x, z]) => PL.seatAt(r, x + 0.2, z, PI / 2, 0.45)); const p = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.0), new THREE.MeshBasicMaterial({ map: LB.textTex(['🐶 🐱 🐰', 'Check-ups · Jabs', 'Grooming'], { w: 512, h: 360, bg: '#e8f4f8', fg: '#2a5a8a', size: 60, small: 0.7 }) })); p.position.set(0, 1.8, -4.45); g.add(p);
      PL.staffAt(r, 3.0, -3.0, 0, { cols: { shirt: 0x2a8a9a } }); PL.staffAt(r, -3.5, -3.8, 0, { cols: { shirt: 0x2a8a9a } }); VET.r = r; } });
}
const MUS = { slots: [], loaded: [] }, CH = {}, TEM = {}, PET = {}, VET = {};
function exhibit(k) {
  const g = new THREE.Group(), bone = PL.imat({ vertexColors: false, color: 0xe2d6bc, roughness: 0.8 }), add = (geo, m, x, y, z, rx, ry, rz) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.set(rx || 0, ry || 0, rz || 0); g.add(me); return me; };
  if (k === 'dino') { for (let i = 0; i < 22; i++) { const t = i / 21, x = -2.2 + t * 4.4, y = 1.6 + Math.sin(t * PI) * 0.5 - (t > 0.8 ? (t - 0.8) * 2 : 0); add(new THREE.SphereGeometry(0.1 - Math.abs(t - 0.45) * 0.08, 8, 6), bone, x, y, 0); if (t > 0.25 && t < 0.65) [-1, 1].forEach((s) => add(new THREE.TorusGeometry(0.4, 0.025, 4, 12, PI * 0.8), bone, x, y - 0.38, s * 0.02, 0, PI / 2, -PI / 2 + s * 0.3)); }
    add(ellip(0.3, 0.22, 0.5), bone, 2.5, 1.85, 0, 0, PI / 2); add(new THREE.BoxGeometry(0.5, 0.08, 0.3), bone, 2.6, 1.68, 0); [[-0.9, 1], [0.8, 1.1]].forEach(([x, h]) => [-1, 1].forEach((s) => { add(limbGeo(h * 0.7, 0.06, 0.04), bone, x, 1.5, s * 0.25, 0.2); add(limbGeo(h * 0.7, 0.05, 0.035), bone, x + 0.15, 0.85, s * 0.25, -0.3); })); }
  else if (k === 'vase') { const pts = []; for (let i = 0; i <= 16; i++) { const t = i / 16; pts.push(new THREE.Vector2(0.18 + Math.sin(t * PI) * 0.22 - (t > 0.8 ? (t - 0.8) * 0.4 : 0), t * 0.9)); } add(new THREE.LatheGeometry(pts, 24), PL.selfLit(new THREE.MeshStandardMaterial({ map: cvTex(256, 128, (gg, W, H) => { gg.fillStyle = '#b8582a'; gg.fillRect(0, 0, W, H); gg.fillStyle = '#1a1210'; gg.fillRect(0, 20, W, 10); gg.fillRect(0, 98, W, 10); for (let i = 0; i < 8; i++) { gg.beginPath(); gg.arc(i * 32 + 16, 64, 12, 0, 7); gg.fill(); } }), roughness: 0.6 })), 0, 0, 0); }
  else if (k === 'bust') { const mb = PL.imat({ vertexColors: false, color: 0xeeeae2, roughness: 0.35 }); add(ellip(0.38, 0.2, 0.22), mb, 0, 0.2, 0); add(new THREE.CylinderGeometry(0.09, 0.11, 0.2, 10), mb, 0, 0.45, 0); add(ellip(0.15, 0.2, 0.17), mb, 0, 0.7, 0.01); add(ellip(0.05, 0.06, 0.05), mb, 0, 0.66, 0.17); }
  else if (k === 'ship') { const wd = PL.imat({ vertexColors: false, color: 0x6a4a2a }), sl = PL.imat({ vertexColors: false, color: 0xf2ece0, side: THREE.DoubleSide }); add(ellip(0.6, 0.18, 0.16), wd, 0, 0.18, 0); [-0.25, 0.15].forEach((x, i) => { add(new THREE.CylinderGeometry(0.012, 0.015, 0.9 - i * 0.15, 6), wd, x, 0.7, 0); add(new THREE.PlaneGeometry(0.35, 0.45 - i * 0.08), sl, x, 0.72, 0, 0, PI / 2); }); }
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; }); return g;
}
// the gallery hangs your own photos (never locked or secret ones), loaded when you walk in and let go when you leave
async function loadGallery() {
  const items = (C.allFrames || []).map((f) => f.item).filter((it) => it && !it.locked && !it.secret && !it.video && it.path); if (!items.length || !C.mediaOf || !C.makeTexture) return;
  const day = Math.floor(Date.now() / 864e5), pick = items.slice().sort((a, b) => ((hashS(a.id + day) - hashS(b.id + day)))), tok = MUS.tok = {};
  for (let i = 0; i < MUS.slots.length && i < pick.length; i++) {
    const s = MUS.slots[i], it = pick[i]; s.item = it;
    try { const url = await C.mediaOf(it); if (!url || MUS.tok !== tok) return; const { tex, aspect } = await C.makeTexture(url, MOBILE ? 512 : 768); if (MUS.tok !== tok) { tex.dispose(); return; }
      s.tex = tex; s.url = url; s.pic.material.map = tex; s.pic.material.color.set(0xffffff); s.pic.material.needsUpdate = true; const W = aspect >= 1 ? 2.6 : 2.6 * aspect, H = aspect >= 1 ? 2.6 / aspect : 2.6; s.pic.scale.set(W, H, 1); s.bd.scale.set(W + 0.24, H + 0.24, 1); } catch (e) {}
  }
}
function unloadGallery() { MUS.tok = null; MUS.slots.forEach((s) => { if (s.tex) { s.tex.dispose(); s.tex = null; } s.pic.material.map = s.art || null; s.pic.material.color.set(s.art ? 0xffffff : 0xdedad2); if (s.art) { s.pic.scale.set(2.2, 1.65, 1); s.bd.scale.set(2.44, 1.89, 1); } s.pic.material.needsUpdate = true; }); }
const hashS = (s) => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
async function petPups() {
  if (PET.pups || !C.KIT.anim.shibainu) return; PET.pups = []; for (let k = 0; k < 2; k++) { const a = C.makeKitAnimal('shibainu'); a.g.scale.setScalar(0.55); a.enc = PET.pen; a.spd *= 0.5; a.g.position.set(RR(PET.pen.x1, PET.pen.x2), 0, RR(PET.pen.z1, PET.pen.z2)); PET.r.g.add(a.g); PET.pups.push(a); }
}

/* ════════════════════ Willow Close: buy a house, furnish it, park in its garage ════════════════════ */
const PRICE = 1500;
const Homes = {
  data() { const S = coins(); const d = (S && S.data && S.data.willow) || {}; return { own: (d.own || []).slice(), items: Object.assign({}, d.items || {}) }; },
  owned(i) { return this.data().own.indexOf(i) > -1; },
  save(d) { const S = coins(); if (S) S.set('willow', d); },
  async buy(h) {
    if (!(await pay(PRICE, 'Bought ' + h.name + ' 🏡'))) return; const d = this.data(); if (d.own.indexOf(h.i) < 0) d.own.push(h.i); this.save(d); this.signs();
    C.toast('🏡  ' + h.name + ' is yours! Walk up to the door to go in', 3800); if (C.floatHearts) C.floatHearts({ x: C.player.x, y: 2.2, z: C.player.z }, 6, 0.6);
  },
  signs() { HOUSES.forEach((h) => { if (h.saleSign) h.saleSign.forEach((m) => { m.visible = !this.owned(h.i); }); }); },
  room() {
    if (this.r) return this.r; const T = PL.TX;
    this.r = PL.room({ id: 'home', name: 'Home', emoji: '🏡', w: 12, d: 10, h: 3.2, floorTex: T.wood, wall: 0xf3e4d6, hello: 'Tap 🛋 Decorate to furnish it',
      fill(g, r, cl) { const win = new THREE.MeshBasicMaterial({ color: 0xbfe0ff }); Homes.win = win; [-3.5, 0, 3.5].forEach((x) => { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.3), win); w.position.set(x, 1.8, -4.97); g.add(w); const fr = new THREE.Mesh(new THREE.PlaneGeometry(1.96, 1.46), PL.imat({ vertexColors: false, color: 0xffffff })); fr.position.set(x, 1.8, -4.98); g.add(fr); });
        const rug = new THREE.Mesh(new THREE.CircleGeometry(1.8, 32), PL.imat({ vertexColors: false, color: 0x8a5a6a, roughness: 1 })); rug.rotation.x = -PI / 2; rug.position.set(0, 0.012, 0); g.add(rug); Homes.furn = new THREE.Group(); g.add(Homes.furn); } });
    return this.r;
  },
  async enter(h) {
    const r = this.room(); this.cur = h; r.out = [h.door[0], h.door[1], h.face]; r.name = h.name; r.shopObj = null;
    const need = (TownPlus.FURN || []).filter((f) => f.p && String(f.n).indexOf('fu') === 0).map((f) => f.n); if (TownPlus.Models) await TownPlus.Models.need(need);
    PL.fadeGo('🏡 ' + h.name, () => { PL.Inside.enter(r); this.layout(); });
  },
  async layout() {
    if (!this.furn || !this.cur) return; while (this.furn.children.length) this.furn.remove(this.furn.children[0]); this.objs = []; if (this.r.seats) this.r.seats.length = 0;
    (this.data().items[this.cur.i] || []).forEach((it, k) => { const f = (TownPlus.FURN || []).find((q) => q.n === it.n); if (!f) return; const m = C.kitHas(it.n) ? C.kitMeshFor(it.n, f.size) : null; if (!m) return; m.position.set(it.x, 0, it.z); m.rotation.y = it.r || 0; this.furn.add(m); this.objs.push({ it, m, k }); if (f.sit) PL.seatAt(this.r, it.x, it.z, (it.r || 0) + (f.n === 'fu3-chair' ? PI : 0)).lift = f.sit; });
  },
  setItems(l) { const d = this.data(); d.items[this.cur.i] = l; this.save(d); this.layout(); },
  decor() {
    const FURN = (TownPlus.FURN || []).filter((f) => f.p && String(f.n).indexOf('fu') === 0), l = (this.data().items[this.cur.i] || []).slice(), S = coins();
    const sh = C.mk('div', 'sheet'); sh.append(C.mk('h3', '', '🛋  Furnish ' + this.cur.name)); sh.append(C.mk('p', 'muted', '🪙 ' + (S ? S.coins : 0) + ' · things appear in front of you; move them with the arrows'));
    if (l.length) { sh.append(C.mk('p', 'muted', 'In the house:')); const row = C.mk('div', 'srow'); l.forEach((it, i) => { const f = FURN.find((q) => q.n === it.n) || { e: '•', name: it.n }; row.append(C.btn(f.e + ' ' + f.name, () => { C.closeOverlay(); this.edit(i); }, 'pbtn ghost')); }); sh.append(row); }
    sh.append(C.mk('p', 'muted', 'Buy something new:')); const row2 = C.mk('div', 'srow'); FURN.forEach((f) => row2.append(C.btn(f.e + ' ' + f.name + ' · ' + f.p + ' 🪙', async () => { C.closeOverlay(); if (!(await pay(f.p, f.name + ' for ' + this.cur.name))) return; const r = this.r, lx = clamp(C.player.x - r.IX + Math.sin(C.player.heading) * 1.6, -5.3, 5.3), lz = clamp(C.player.z - r.IZ + Math.cos(C.player.heading) * 1.6, -4.3, 4.3); const L2 = (this.data().items[this.cur.i] || []).slice(); L2.push({ n: f.n, x: lx, z: lz, r: C.player.heading + PI }); this.setItems(L2); C.toast(f.e + '  ' + f.name + ' delivered!', 2200); }, 'pbtn ghost')));
    sh.append(row2); sh.append(C.btn('Done', () => C.closeOverlay(), 'pbtn')); C.openOverlay(sh);
  },
  edit(i) {
    const self = this, mv = (dx, dz, dr) => { const L = (self.data().items[self.cur.i] || []).slice(), it = L[i]; if (!it) return; it.x = clamp(it.x + dx, -5.4, 5.4); it.z = clamp(it.z + dz, -4.4, 4.4); it.r = (it.r || 0) + (dr || 0); self.setItems(L); };
    const sh = C.mk('div', 'sheet'); sh.append(C.mk('h3', '', 'Move it')); const row = C.mk('div', 'srow');
    [['⬅', () => mv(-0.5, 0)], ['➡', () => mv(0.5, 0)], ['⬆', () => mv(0, -0.5)], ['⬇', () => mv(0, 0.5)], ['⟲', () => mv(0, 0, PI / 4)], ['⟳', () => mv(0, 0, -PI / 4)]].forEach(([t, f]) => row.append(C.btn(t, f, 'pbtn ghost')));
    sh.append(row); sh.append(C.btn('🗑  Take it out', () => { const L = (self.data().items[self.cur.i] || []).slice(); L.splice(i, 1); self.setItems(L); C.closeOverlay(); }, 'pbtn ghost')); sh.append(C.btn('✓  Done', () => C.closeOverlay(), 'pbtn')); C.openOverlay(sh);
  },
  step(dt) {
    HOUSES.forEach((h) => { if (!h.gdoor) return; const mine = this.owned(h.i), d = Math.hypot(C.player.x - h.door[0], C.player.z - (h.door[1] + 7)), open = mine && d < 14; h.go = lerp(h.go || 0, open ? 1 : 0, Math.min(1, dt * 2)); h.gdoor.scale.y = Math.max(0.04, 1 - h.go * 0.96); h.gdoor.position.y = 1.3 + h.go * 1.25; });
    if (this.win && PL.Inside.cur === this.r && C.skyAt) { const s = C.skyAt(hour()); if (s && s.bot) this.win.color.setRGB(s.bot[0] / 255, s.bot[1] / 255, s.bot[2] / 255); }
  },
};
TS.Homes = Homes;

/* ════════════════════ things to do: the buttons that appear when you walk up to something ════════════════════ */
function candidates() {
  const P = C.player, inR = PL.Inside.cur;
  if (inR) {
    if (inR === ROOMS.school && at(inR, 0, -2, 4)) return { label: '✏️  Join the lesson', run: () => card('✏️  Today we learned…', [RP(FACTS)]) };
    if (inR === ROOMS.uni && at(inR, 0, 0, 6)) return { label: '🎓  Attend the lecture', run: () => { const S = coins(), n = S ? S.stat('lectures') : 1; card('🎓  Lecture notes', [RP(FACTS), n % 3 === 0 ? '🎓 You have attended ' + n + ' lectures. Here is a certificate!' : 'Lectures attended: ' + n]); if (n % 3 === 0) earn(10, 'University certificate 🎓'); } };
    if (inR === ROOMS.lib && at(inR, 0, 0, 5)) return { label: '📖  Read a book', run: () => { const b = RP(READS); card('📖  ' + b[0], [b[1]]); } };
    if (inR === ROOMS.museum) { const s = MUS.slots.find((q) => q.tex && Math.hypot(P.x - q.wx, P.z - q.wz) < 2.2); if (s) return { label: '🔍  Look closer', run: () => { const sh = C.mk('div', 'sheet'); const im = document.createElement('img'); im.src = s.url; im.alt = ''; im.style.cssText = 'max-width:100%;max-height:62vh;border-radius:10px;display:block;margin:0 auto'; sh.append(im); sh.append(C.btn('Close', () => C.closeOverlay(), 'pbtn ghost')); C.openOverlay(sh); } }; }
    if (inR === ROOMS.church && at(inR, 0, -8.6, 2.6)) return { label: '🕯️  Light a candle', run: () => { const r = CH.r, c = PL.glow(0xffc070, 0.7, 0.9); c.position.set(RR(-2.2, 2.2), 1.75, -10.4); CH.g.add(c); CH.candles.push(c); if (CH.candles.length > 24) CH.g.remove(CH.candles.shift()); C.toast('🕯️  A little light for someone you love', 2600); } };
    if (inR === ROOMS.temple && at(inR, 1.4, -3.2, 2.2)) return { label: '🔔  Ring the bell', run: () => { bell(); TEM.ring = 1.6; } };
    if (inR === ROOMS.temple && at(inR, 0, -4.4, 2.4)) return { label: '🪔  Light a diya', run: () => { const c = PL.glow(0xffa040, 0.6, 0.9); c.position.set(RR(-1.8, 1.8), 0.95, -4.75); TEM.g.add(c); TEM.diyas.push(c); if (TEM.diyas.length > 21) TEM.g.remove(TEM.diyas.shift()); C.toast('🪔  May your home be full of light', 2600); } };
    if (inR === ROOMS.pets && at(inR, 0, -3, 2.4)) return { label: '🐠  Feed the fish', run: () => { PET.feed = 4; C.toast('🐠  They rush up to the surface!', 2000); } };
    if (inR === ROOMS.pets && at(inR, 5, -2.8, 2.4)) return { label: '🦴  Treats for your pup · 5 🪙', run: async () => { if (!(await pay(5, 'Dog treats 🦴'))) return; const S = coins(); if (S) S.give('treat', 1); C.toast(window.TownPlus && TownPlus.Pet && TownPlus.Pet.o ? '🦴  Biscuit will love these' : '🦴  Treats in your bag for when you meet a dog', 2600); } };
    if (inR === ROOMS.vet && at(inR, 3, -2.5, 2.6)) return { label: '🩺  Check-up for your pup · 15 🪙', run: async () => { const pet = window.TownPlus && TownPlus.Pet && TownPlus.Pet.o; if (!pet) { card('🩺  Southside Vets', ['No pet with you yet. Biscuit the puppy is still out there — Tara in town is looking for him.']); return; } if (!(await pay(15, 'Vet check-up 🩺'))) return; card('🩺  All healthy!', ['Biscuit is in great shape: shiny coat, happy tail, and a clean bill of health. 🐶']); } };
    if (inR === Homes.r && Homes.cur && !C.ride) { const s = Homes.r.seats.find((q) => Math.hypot(P.x - q.x, P.z - q.z) < 1.0); if (s) return { label: '🪑  Sit down', run: () => C.kitSit(s) }; }
    if (inR === Homes.r && Homes.cur) return { label: '🛋  Decorate', run: () => Homes.decor() };
    return null;
  }
  if (!P.out || C.ride) return null;
  for (const h of HOUSES) {
    if (Math.hypot(P.x - h.door[0], P.z - h.door[1]) > 2.6) continue;
    if (Homes.owned(h.i)) return { label: '🏡  Go home · ' + h.name, run: () => Homes.enter(h) };
    if (h.forSale) return { label: '🏡  Buy ' + h.name + ' · ' + PRICE + ' 🪙', run: () => card('🏡  ' + h.name, ['Two floors, a garden with hedges, a garage that opens when you come home. Furnish it any way you like.', 'Price: ' + PRICE + ' 🪙 (you have ' + ((coins() || {}).coins || 0) + ')'], [['Buy it 💞', () => Homes.buy(h)], ['Not now', null]]) };
    return { label: '🔔  Ring the doorbell', run: () => { tone(988, 0.5, 0.07); setTimeout(() => tone(784, 0.8, 0.07), 380); C.toast('🏡  “Hello neighbour! Lovely day, isn’t it?”', 2600); } };
  }
  if (FARM.shop && Math.hypot(P.x - FARM.shop[0], P.z - FARM.shop[1]) < 2.4) return { label: '🧺  Farm shop', run: () => card('🧺  Meadowbrook Farm Shop', ['Picked this morning, a few metres away.'], [['🍎 Apples · 3 🪙', async () => { if (await pay(3, 'Farm apples 🍎')) { coins().give('apple', 1); C.toast('🍎  Crunchy!', 1800); } }], ['🥕 Carrots · 4 🪙', async () => { if (await pay(4, 'Farm carrots 🥕')) { coins().give('carrot', 1); C.toast('🥕  Fresh from the field', 1800); } }], ['Not now', null]]) };
  const K = PLAYG.car; if (K && Math.hypot(P.x - K.x, P.z - K.z) < 7.5) return { label: '🎠  Ride the carousel · 2 🪙', run: async () => { if (await pay(2, 'Carousel ride 🎠')) rideCarousel(); } };
  for (const s of PLAYG.swings) { const w = s.pv.getWorldPosition(new THREE.Vector3()); if (!s.kid && Math.hypot(P.x - w.x, P.z - w.z) < 1.4) return { label: '🧒  Have a swing', run: () => rideSwing(s) }; }
  if (TS.DOG && P.x > TS.DOG.x1 && P.x < TS.DOG.x2 && P.z > TS.DOG.z1 && P.z < TS.DOG.z2) return { label: '🎾  Throw a ball for the dogs', run: () => { const h = P.heading, x = clamp(P.x + Math.sin(h) * 12, TS.DOG.x1 + 2, TS.DOG.x2 - 2), z = clamp(P.z + Math.cos(h) * 12, TS.DOG.z1 + 2, TS.DOG.z2 - 2); DOGS.forEach((d) => { d.call = { x, z, t: performance.now() / 1000 }; d.target = { x, z }; d.tmo = 6; }); C.toast('🎾  Fetch!', 1400); } };
  return null;
}
function rideCarousel() {
  const K = PLAYG.car, seat = PLAYG.carHorses[0].h, v = new THREE.Vector3();
  C.startRide({ sitting: true, noJoyExit: true, exitLabel: '🚶  Hop off', start() { K.riding = true; C.toast('🎠  Round and round… drag to look', 2600); },
    step() { seat.getWorldPosition(v); C.player.x = v.x; C.player.z = v.z; C.player.y = v.y + 0.1; C.player.heading = -(K.rot.rotation.y + PLAYG.carHorses[0].h.rotation.y) + PI; C.player.fl = 0; },
    exit() { K.riding = false; C.player.x = K.x + 6.5; C.player.z = K.z; C.player.y = 0; C.collide(C.player); } });
}
function rideSwing(s) {
  const v = new THREE.Vector3(); s.me = true;
  C.startRide({ sitting: true, noJoyExit: true, exitLabel: '🚶  Jump off', start() { C.toast('🧒  Wheee!', 1600); },
    step() { s.amp = Math.min(0.75, s.amp + 0.004); s.pv.localToWorld(v.set(0, -1.9, 0)); C.player.x = v.x; C.player.z = v.z; C.player.y = v.y - 0.45; C.player.heading = 0; C.player.fl = 0; },
    exit() { s.me = false; s.pv.localToWorld(v.set(0, -1.9, 1.6)); C.player.x = v.x; C.player.z = v.z; C.player.y = 0; C.collide(C.player); } });
}

/* ════════════════════ life: students, dog walkers, kids, the farm ════════════════════ */
const DOGS = [];
async function life() {
  const W = Walk, sideN = AVE - 7.6 - 0.3, sideS = AVE + 7.6 + 0.3, school = (h) => (h > 7.6 && h < 9.1) || (h > 14.9 && h < 16.4), day = (h) => h > 7 && h < 21.5, eve = (h) => h > 6.5 && h < 23;
  for (let k = 0; k < 9; k++) W.add([[CR - 7.6, 20], [CR - 7.6, sideS], [-71, sideS], [-71, 166]], { when: school, look: { s: RR(0.62, 0.72), cols: { shirt: 0x24406a, pants: 0x3a3a44 } }, sp: RR(1.0, 1.3), off: RR(-0.8, 0.8) });
  for (let k = 0; k < 10; k++) W.add([[CR + 7.6, 30], [CR + 7.6, sideS], [-22, sideS], [-22, 164]], { when: (h) => h > 8 && h < 19, sp: RR(1.1, 1.5), off: RR(-0.8, 0.8) });
  for (let k = 0; k < 16; k++) W.add(R() < 0.5 ? [[-90, sideS], [296, sideS]] : [[-90, sideN], [296, sideN]], { when: eve, off: RR(-0.6, 0.6) });
  for (let k = 0; k < 8; k++) W.add([[TS.PK.x1 + 1, 160], [145, 160], [145, TS.PK.z2 - 3], [145, 190], [TS.PK.x2 - 4, TS.PK.z1 + 4]], { when: day, sp: RR(0.9, 1.2), off: RR(-0.5, 0.5) });
  for (let k = 0; k < 6; k++) W.add([[24, 152], [54, 152], [54, 184], [24, 184], [24, 152]], { when: day, loop: true, sp: RR(0.9, 1.2), off: RR(-0.6, 0.6) });
  for (let k = 0; k < 4; k++) W.add([[221 + RP([-6.1, 6.1]), sideS], [221 + RP([-6.1, 6.1]), 212]], { when: eve });
  W.add([[262, 160], [262, 200], [276, 200], [276, 178]], { when: (h) => h > 5.5 && h < 19.5, sp: 0.9 });   // the farmer doing the rounds
  // kids in the school yard at break times, and on the playground after school
  for (let k = 0; k < 10; k++) { const x0 = RR(-88, -56), z0 = RR(188, zEnd(-71) - 4); W.add([[x0, z0], [x0 + RR(-6, 6), z0 + RR(-4, 4)]], { when: (h) => (h > 10.4 && h < 10.8) || (h > 12.2 && h < 13), look: { s: RR(0.6, 0.7) }, sp: RR(1.6, 2.4), dwell: [0.5, 2] }); }
  const A = TS.PLAY; for (let k = 0; k < 7; k++) { const x0 = RR(A.x1 + 2, A.x2 - 2), z0 = RR(A.z1 + 2, A.z2 - 2); W.add([[x0, z0], [clamp(x0 + RR(-7, 7), A.x1 + 1, A.x2 - 1), clamp(z0 + RR(-7, 7), A.z1 + 1, A.z2 - 1)]], { when: (h) => h > 9 && h < 19.5, look: { s: RR(0.58, 0.72) }, sp: RR(1.4, 2.2), dwell: [1, 5] }); }
  PLAYG.swings.slice(0, 2).forEach((s) => { const p = LB.People.add({ x: 0, z: 0, h: 0, sit: true, s: 0.65, noUmb: true }); if (p) s.kid = p; });
  // dogs in the dog park, with their owners watching
  const DOG = TS.DOG; for (const kind of ['husky', 'shibainu', 'shibainu', 'husky']) { if (!C.KIT.anim[kind]) continue; if (!C.KIT_ANIM[kind]) { const bb = new THREE.Box3().setFromObject(C.KIT.anim[kind].scene); C.KIT_ANIM[kind] = [bb.max.y - bb.min.y || 3, 0.7, 2.2]; } const a = C.makeKitAnimal(kind); a.enc = DOG; a.g.position.set(RR(DOG.x1 + 2, DOG.x2 - 2), 0, RR(DOG.z1 + 2, DOG.z2 - 2)); C.castle.town.add(a.g); DOGS.push(a); ANIMALS.push(a); }
  for (let k = 0; k < 3; k++) W.add([[DOG.x1 + 1.5 + k * 6, DOG.z1 + 2], [DOG.x1 + 1.5 + k * 6, DOG.z1 + 2.4]], { when: day, dwell: [8, 20], sp: 0.4 });
  // cows and horses in the paddock
  const PAD = FARM.PAD; [['cow', 4], ['horse', 2]].forEach(([kind, n]) => { if (!C.KIT.anim[kind]) return; for (let k = 0; k < n; k++) { const a = C.makeKitAnimal(kind); a.enc = PAD; a.g.position.set(RR(PAD.x1 + 3, PAD.x2 - 3), 0, RR(PAD.z1 + 3, PAD.z2 - 3)); C.castle.town.add(a.g); ANIMALS.push(a); } });
  // the tractor works up and down the wheat
  const tm = kMesh('car-tractor', 3.6); if (tm) { C.castle.town.add(tm); const pts = []; for (let x = 220; x < 245; x += 3.2) { pts.push([x, 106]); pts.push([x, 128]); } FARM.tractor = { m: tm, pts, s: 0, L: 0 }; let L = 0; FARM.tractor.cum = [0]; for (let i = 1; i < pts.length; i++) { L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); FARM.tractor.cum.push(L); } FARM.tractor.L = L; }
}

/* ════════════════════ the edges, the ground, lamps and the clock ════════════════════ */
function walls() {
  C.colliders.forEach((c) => { if (c.x1 === -190 && c.x2 === 190 && c.z1 === 100 && c.z2 === 102) c.on = false; });   // the old town's south wall comes down
  const W = (x1, z1, x2, z2) => col(x1, z1, x2, z2, { edge: true });
  W(190, 102, 302, 104); W(300, 102, 302, zEnd(300) + 3);                                   // round the farm, below the hills
  for (let x = -112; x < 300; x += 8) { const a = zEnd(Math.max(-100, x)), b = zEnd(Math.min(300, x + 8)); W(x, Math.min(a, b) + 0.6, x + 8, Math.max(a, b) + 2.6); }   // the foot of the hills
  W(-111.2, zEnd(-100), -109.2, 402);                                                      // the sea channel ends at the coast
  window.TOWN_SEA_Z = 400;
}
function hookGround() {
  const L = window.TownLife; if (L && !L.__south) { const prev = L.extraGround; L.extraGround = (x, z) => { const d = TS.deck(x, z); if (d > 0) return d; return prev ? prev(x, z) : null; }; L.__south = true; }
  const M = window.TownMetro; if (M && M.deckY && !M.deckY.__south) { const pd = M.deckY, f = (x, z) => Math.max(pd(x, z), TS.deck(x, z)); f.__south = true; M.deckY = f; }
  window.townDeckAt = TS.deck; window.townWaterY = (x, z) => { for (const p of POOLS) if (x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) return p.surf || 0; return 0; };
  window.townWaterAt = (x, z) => { let d = 0; for (const p of POOLS) if (x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) d = Math.max(d, p.depth); return d; };
  // fishing: the park pond counts as water
  const F = window.TownPlus && TownPlus.Fishing; if (F && !F.__south) { const ow = F.where; F.where = function () { const r = ow.call(this); if (r) return r; const x = C.player.x, z = C.player.z; for (const [px, pz, rr] of PONDS2) { const d = Math.hypot((x - px) / 1.3, z - pz); if (d > rr - 0.5 && d < rr + 4.5) { const k = (d - rr * 0.6) / d; return { kind: 'pond', bx: x + (px - x) * k, bz: z + (pz - z) * k }; } } for (const s of FISH_SPOTS) { const q = s(x, z); if (q) return q; } return null; }; F.__south = true; }
}
const FISH_SPOTS = []; TS.FISH_SPOTS = FISH_SPOTS; TS.POOLS = POOLS; TS.DECKS = DECKS;
const LAMPOBJ = [];
function lamps(G, list) {
  list = list || LAMPS; const tex = (window.TownLife && LB.GLOW) || null, n = list.length; if (!n) return; const pos = new Float32Array(n * 3); list.forEach((l, i) => pos.set(l, i * 3));
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.PointsMaterial({ color: 0xffd9a0, size: 3.2, sizeAttenuation: true, map: tex, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }); const lampPts = new THREE.Points(geo, m); lampPts.frustumCulled = false; G.add(lampPts); LAMPOBJ.push(lampPts);
  // a pool of light on the pavement under each lamp
  const pool = new THREE.InstancedMesh(new THREE.CircleGeometry(7.5, 28), new THREE.MeshBasicMaterial({ map: TownWorld.softGlow ? TownWorld.softGlow() : tex, color: 0xffbe7a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), n); pool.material.userData.noFade = true; pool.renderOrder = 1; const M4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-PI / 2, 0, 0)), one = new THREE.Vector3(1, 1, 1);
  list.forEach((l, i) => { const gy = window.TownRail && TownRail.groundY ? TownRail.groundY(l[0], l[2]) || 0 : 0; pool.setMatrixAt(i, M4.compose(new THREE.Vector3(l[0], Math.max(l[1] - 7.15, gy + 0.09), l[2]), q, one)); }); pool.instanceMatrix.needsUpdate = true; pool.frustumCulled = false; G.add(pool); lampPts.userData.pool = pool;
}
function nightStep() {
  const k = dark(); NIGHT_MATS.forEach((n) => { n.m.emissiveIntensity = k * n.k; });
  LAMPOBJ.forEach((lp) => { lp.material.opacity = k * 0.95; lp.userData.pool.material.opacity = k * 0.85; });
  if (PLAYG.bulbs) PLAYG.bulbs.opacity = 0.35 + k * 0.65;
  drawClock();
}

/* ════════════════════ every frame ════════════════════ */
let V3 = null;
function step(dt, now) {
  V3 = V3 || new THREE.Vector3();
  const t = now / 1000, P = C.player, out = P.out > 0.5 && !(C.KIT && C.KIT.inShop);
  if ((TS._n = (TS._n || 0) + dt) > 1.5) { TS._n = 0; nightStep(); }
  Walk.step(dt); Homes.step(dt);
  const near = (x, z, r) => Math.hypot(C.camera.position.x - x, C.camera.position.z - z) < r;
  if (out && near(100, 180, 320)) {
    ANIMALS.forEach((a) => { const p = a.g.position, vis = near(p.x, p.z, 140); a.g.visible = vis; if (vis) a.upd(dt, t); });
    TS.flags.forEach((f, i) => { if (window.TownWind) { if (!f.w) { f.w = 1; TownWind.flag(f.m); } return; } const p = f.m.geometry.attributes.position, b = f.base; for (let k = 0; k < p.count; k++) { const x = b[k * 3]; p.setZ(k, Math.sin(t * 5 + x * 3 + i) * 0.12 * x); } p.needsUpdate = true; });
    TS.jets.forEach((j) => { j.scale.y = 1 + Math.sin(t * 7) * 0.05; });
    PLAYG.swings.forEach((s, i) => { if (s.kid || s.me) s.amp = Math.min(0.7, s.amp + dt * 0.1); else s.amp *= 1 - dt * 0.3; s.pv.rotation.x = Math.sin(t * 2.2 + s.ph) * s.amp; if (s.kid) { s.pv.localToWorld(V3.set(0, -1.9, 0)); const p = s.kid; p.x = V3.x; p.z = V3.z; p.y = V3.y - 0.35; p.h = 0; const h = hour(); p.hidden = !(h > 9 && h < 19.5); } });
    if (PLAYG.seesaw) PLAYG.seesaw.rotation.x = Math.sin(t * 1.1) * 0.22; if (PLAYG.round) PLAYG.round.rotation.y += dt * 0.8;
    if (PLAYG.car) { const K = PLAYG.car, h = hour(), on = (h > 9 && h < 21) || K.riding; K.spin = lerp(K.spin, on ? 0.45 : 0, dt * 0.5); K.rot.rotation.y += K.spin * dt; PLAYG.carHorses.forEach((c) => { c.h.position.y = 1.0 + Math.sin(K.rot.rotation.y * 3 + c.ph) * 0.35 * (K.spin / 0.45); }); }
    const tr = FARM.tractor; if (tr) { const h = hour(), on = h > 7 && h < 18; if (on) tr.s = (tr.s + dt * 2.2) % tr.L; let i = 1; while (i < tr.cum.length - 1 && tr.cum[i] < tr.s) i++; const a = tr.pts[i - 1], b = tr.pts[i], f = (tr.s - tr.cum[i - 1]) / ((tr.cum[i] - tr.cum[i - 1]) || 1); tr.m.position.set(a[0] + (b[0] - a[0]) * f, 0, a[1] + (b[1] - a[1]) * f); const hd = Math.atan2(b[0] - a[0], b[1] - a[1]); tr.m.rotation.y += Math.atan2(Math.sin(hd - tr.m.rotation.y), Math.cos(hd - tr.m.rotation.y)) * Math.min(1, dt * 3); }
  }
  // inside the rooms
  const r = PL.Inside.cur;
  if (r === ROOMS.pets) { (PET.fish || []).forEach((f) => { f.ph += dt * f.sp; f.m.position.set(f.cx + Math.sin(f.ph) * 0.9, 1.25 + Math.sin(f.ph * 1.7) * 0.18 + (PET.feed > 0 ? 0.2 : 0), f.cz + Math.cos(f.ph * 0.8) * 0.2); f.m.rotation.y = Math.atan2(Math.cos(f.ph) * 0.9, -Math.sin(f.ph * 0.8) * 0.16); }); PET.feed = (PET.feed || 0) - dt; (PET.pups || []).forEach((a) => a.upd(dt, t)); }
  if (r === ROOMS.temple && TEM.bell) { TEM.ring = Math.max(0, (TEM.ring || 0) - dt); TEM.bell.rotation.z = Math.sin(t * 14) * 0.35 * TEM.ring; }
}

/* ════════════════════ INIT ════════════════════ */
TS.XINGS = [{ x: CR, z: 126, hw: 5.6 }];
TS.lib = () => ({ sculpt, glue, MUS, LAMPS, lamps: (G, list) => lamps(G, list), nightMats: NIGHT_MATS, hour, dark, weekend, PLAYG, zEnd, riverZ, AVE, CR, carouselHorse, statue, road, strip, building, facade, entrance, lawn, paving, fence, treeRow, lampPost, flag, fountain, pond, kAdd, kMesh, ellip, limbGeo, skinTex, makeExotic, Walk, ANIMALS, DECKS, POOLS, FISH_SPOTS, TELEPORTS, card, pay, earn, tone, bell, col, cvTex, env, std, night, MAT, solids, setBase: (y) => { BASEY = y; }, MOBILE });
TS.init = async function (api) {
  C = api; THREE = api.THREE; if (!active() || !window.TownLife || !TownLife.lib || !window.TownPlaces || !TownPlaces.lib) return;
  LB = TownLife.lib(); PL = TownPlaces.lib(); TM = window.TownMetro || {}; mats();
  const need = ['car-suv', 'car-normalcar1', 'car-sedan', 'car-hatchback-sports', 'car-normalcar2', 'car-tractor', 'cr2-wheat4', 'cr2-corn4', 'cr2-pumpkin3', 'cr2-lettuce3', 'fd-apple', 'fd-carrot', 'fd-tomato', 'fd-pumpkin', 'fd-bread', 'fs-clownfish', 'fs-goldfish', 'fs-bluetang', 'fs-betta', 'an-cow', 'an-horse', 'an-husky', 'an-shibainu'];
  try { if (window.TownPlus && TownPlus.Models) await TownPlus.Models.need(need); } catch (e) { console.warn('[south] models', e); }
  KINDS_OK = true;
  const G = new THREE.Group(); G.name = 'southside'; C.scene.add(G); TS.G = G;
  try { walls(); } catch (e) { console.warn('[south] walls', e); }
  try { makeRooms(); } catch (e) { console.warn('[south] rooms', e); }
  try { buildSouth(G); } catch (e) { console.warn('[south] build', e); }
  try { Homes.signs(); } catch (e) {}
  try { await life(); } catch (e) { console.warn('[south] life', e); }
  try { lamps(G); nightStep(); } catch (e) { console.warn('[south] lamps', e); }
  hookGround();
  if (window.TownPerf && TownPerf.cull) TownPerf.cull(G, 100, 180, 430);
  C.candidateHooks.unshift(() => { try { return candidates(); } catch (e) { return null; } });
  C.frameHooks.push((dt, now) => { try { step(Math.min(dt || 0.016, 0.1), now || performance.now()); } catch (e) { if (!TS._e) { TS._e = 1; console.warn('[south] step', e); } } });
  // places on the map, and a page in the travel menu
  if (window.TownMap) { const M = TownMap; (M.extraPlaces = M.extraPlaces || []).push(...TELEPORTS.map(([n, x, z]) => ({ name: n, x, z }))); (M.areas = M.areas || []).push({ x0: TS.PK.x1, z0: TS.PK.z1, x1: TS.PK.x2, z1: TS.PK.z2, fill: '#9cc283' }, { x0: 216, z0: 104, x1: 299, z1: 130, fill: '#c8b47a' }); (M.labels = M.labels || []).push(['Southside', 60, 205], ['Willow Close', 221, 232]); }
  TELEPORTS.forEach(([name, x, z, h]) => teleAdd(name, x, z, h));
  const pg = (C.TELE || []).find((t) => t.id === 'playground'); if (pg) { pg.x = 128; pg.z = 160; pg.yaw = 0; pg.label = '🎠  Playground & carousel'; }
  window.__south = TS;
};
let KINDS_OK = false;
function teleAdd(label, x, z, yaw) { try { const TL = C.TELE; if (!TL) return; let i = -1; TL.forEach((t, j) => { if (t.grp === 'Outside') i = j; }); const t = { id: 'ts_' + label.replace(/\W+/g, '').toLowerCase(), grp: 'Outside', label: label.replace(' ', '  '), x, z, yaw: yaw || 0, fl: 0 }; if (TL.some((q) => q.id === t.id)) return; if (i >= 0) TL.splice(i + 1, 0, t); else TL.push(t); } catch (e) {} }
TS.teleAdd = (l, x, z, y) => teleAdd(l, x, z, y);
})();
