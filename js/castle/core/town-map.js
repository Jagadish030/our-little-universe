/* town-map.js — a proper map of the whole town for Our Little Castle.
   Shaded relief, the sea, rivers and the lake, every building, the roads, the railway, Metro City and the airport.
   Drag to pan, pinch or scroll to zoom. Tap anywhere (or on a place) to pick a destination, then
   "Guide me" draws a walking route on the map and on the ground ahead of you, with an arrow and the distance left.
   Indoors the castle keeps its own little museum map. */
(function () {
'use strict';
const TMAP = window.TownMap = {};
let C = null, THREE = null;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const PI = Math.PI;

// the part of the world the map covers (metres). North is up: north is -z (Metro City's North Street is at z -516), east is +x.
const B = { x0: -2040, x1: 580, z0: -1200, z1: 1080 };
const G = 4;                                            // relief and routing grid: one cell every 4 m
const GW = Math.round((B.x1 - B.x0) / G), GH = Math.round((B.z1 - B.z0) / G);
const KM = 1;                                           // base raster: 1 px per metre
const RW = (B.x1 - B.x0) * KM, RH = (B.z1 - B.z0) * KM;
const rx = (x) => (x - B.x0) * KM, ry = (z) => (z - B.z0) * KM;

TMAP.active = () => !!(C && window.TownWorld && TownWorld.terrainH);

/* ════════════════════ the world, sampled once ════════════════════ */
const W = { H: null, deck: null, water: null, isle: null, ready: false, busy: false };
const metro = () => window.TownMetro && TownMetro.active && TownMetro.active() ? TownMetro : null;
const deckAt = (x, z) => { const m = metro(); return m && m.deckY ? m.deckY(x, z) : 0; };
const waterAt = (x, z) => (window.TownLand && TownLand.waterAt ? TownLand.waterAt(x, z) > -1e6 : false);
const isSea = (x, z) => x < C.SEA_X2 && deckAt(x, z) <= 0;
let sampling = null, onProg = null;   // one preparation, shared by the start-up timer and an early tap on the map
function sampleWorld(progress) { if (progress) onProg = progress; return sampling || (sampling = doSample().catch((e) => { sampling = null; W.busy = false; throw e; })); }
async function doSample() {
  W.busy = true;
  const H = new Float32Array(GW * GH), D = new Uint8Array(GW * GH), WA = new Uint8Array(GW * GH), IS = new Uint8Array(GW * GH), th = TownWorld.terrainH, OUT = -820, IL = (window.TownIsles && TownIsles.list) || [];
  let t0 = performance.now();
  for (let j = 0; j < GH; j++) {
    const z = B.z1 - (j + 0.5) * G;
    for (let i = 0; i < GW; i++) { const x = B.x0 + (i + 0.5) * G, k = j * GW + i; { let on = 0; for (let q = 0; q < IL.length; q++) if (IL[q].near(x, z) && IL[q].land(x, z)) { on = 1; WA[k] = 0; IS[k] = q + 1; H[k] = IL[q].h(x, z); } if (on) continue; } if (x < OUT || (z > 480 && x < C.SEA_X2)) { WA[k] = 2; continue; } H[k] = th(x, z); D[k] = deckAt(x, z) > 0 ? 1 : 0; WA[k] = isSea(x, z) ? 2 : waterAt(x, z) ? 1 : 0; }
    if (performance.now() - t0 > 24) { if (onProg) onProg(j / GH); await new Promise((r) => setTimeout(r, 0)); t0 = performance.now(); }
  }
  W.isle = IS; W.over = Uint8Array.from(IS, (q) => (q && !IL[q - 1].main ? q : 0)); W.H = H; W.deck = D; W.water = WA; W.ready = true; W.busy = false;
}

/* ════════════════════ the base map, drawn once ════════════════════ */
let BASE = null;
function drawBase() {
  const cv = document.createElement('canvas'); cv.width = RW; cv.height = RH; const g = cv.getContext('2d');
  // relief: a small image, one pixel per cell, smoothed up to full size
  const small = document.createElement('canvas'); small.width = GW; small.height = GH; const sg = small.getContext('2d'), img = sg.createImageData(GW, GH), px = img.data;
  const H = W.H, sea = C.SEA_X2;
  const col = (h) => { // a quiet topographic palette: meadow, upland, rock, snow
    const stops = [[-1, [168, 196, 128]], [6, [160, 192, 120]], [40, [136, 172, 102]], [110, [122, 150, 96]], [180, [150, 146, 120]], [260, [170, 164, 150]], [330, [236, 236, 236]]];
    for (let s = 1; s < stops.length; s++) if (h < stops[s][0]) { const a = stops[s - 1], b = stops[s], t = (h - a[0]) / (b[0] - a[0]); return [lerp(a[1][0], b[1][0], t), lerp(a[1][1], b[1][1], t), lerp(a[1][2], b[1][2], t)]; }
    return stops[stops.length - 1][1];
  };
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const k = j * GW + i, x = B.x0 + (i + 0.5) * G, o = k * 4; let c;
    if (W.isle[k]) { const I = TownIsles.list[W.isle[k] - 1], z = B.z1 - (j + 0.5) * G, s = clamp((H[k] - 0.9) / 0.9, 0, 1), P = I.mapCol || [142, 178, 98], sl = ((H[k + 1] || 0) - (H[k - 1] || 0) + (H[k + GW] || 0) - (H[k - GW] || 0)) / (4 * G), q = s > 0 && s < 1 ? 1 : clamp(1 - sl * 0.9, 0.6, 1.25); c = I.mapWet && I.mapWet(x, z) ? [98, 156, 196] : [lerp(236, P[0], s) * q, lerp(222, P[1], s) * q, lerp(182, P[2], s) * q]; }
    else if (W.water[k] === 2) { const d = clamp((sea - x) / 260, 0, 1); c = [lerp(96, 52, d), lerp(160, 112, d), lerp(196, 162, d)]; }
    else if (W.water[k] === 1) c = [92, 156, 196];
    else if (W.deck[k]) { const M = metro() && TownMetro.MAP, zc = B.z1 - (j + 0.5) * G; c = M && x >= M.ISLAND.x0 && x <= M.ISLAND.x1 && zc >= M.ISLAND.z0 && zc <= M.ISLAND.z1 ? [150, 182, 112] : [190, 190, 182]; }
    else {
      const h = H[k]; c = col(h);
      if (x < sea + 9) c = [226, 212, 168];   // the beach
      // hill shading, lit from the north-west
      const hl = H[k - (i > 0 ? 1 : 0)], hr = H[k + (i < GW - 1 ? 1 : 0)], hu = H[k - (j > 0 ? GW : 0)], hd = H[k + (j < GH - 1 ? GW : 0)];
      const dx = (hr - hl) / (2 * G), dz = (hd - hu) / (2 * G), sh = clamp(1 - (dx * 0.9 + dz * 0.9) * 0.9, 0.55, 1.3);
      c = [c[0] * sh, c[1] * sh, c[2] * sh];
    }
    px[o] = c[0]; px[o + 1] = c[1]; px[o + 2] = c[2]; px[o + 3] = 255;
  }
  sg.putImageData(img, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.save(); g.translate(0, RH); g.scale(1, -1); g.drawImage(small, 0, 0, RW, RH); g.restore();   // sampled with +z first, drawn north-up
  // contour lines every 20 m on the hills
  g.strokeStyle = 'rgba(90,80,60,.16)'; g.lineWidth = 1;
  for (let j = 0; j < GH - 1; j++) for (let i = 0; i < GW - 1; i++) { const k = j * GW + i; if (W.water[k]) continue; const a = Math.floor(H[k] / 20), b = Math.floor(H[k + 1] / 20), c2 = Math.floor(H[k + GW] / 20); if (H[k] < 3) continue; if (a !== b) { g.beginPath(); g.moveTo((i + 1) * G * KM, RH - j * G * KM); g.lineTo((i + 1) * G * KM, RH - (j + 1) * G * KM); g.stroke(); } if (a !== c2) { g.beginPath(); g.moveTo(i * G * KM, RH - (j + 1) * G * KM); g.lineTo((i + 1) * G * KM, RH - (j + 1) * G * KM); g.stroke(); } }
  const T = C.TOWN, M = metro() && TownMetro.MAP;
  // the town's own ground: flat streets and lawns
  const road = (pts, w, casing) => { g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, z], n) => (n ? g.lineTo(rx(x), ry(z)) : g.moveTo(rx(x), ry(z)))); g.strokeStyle = casing || '#9a968e'; g.lineWidth = (w + 2) * KM; g.stroke(); g.strokeStyle = '#f6f3ec'; g.lineWidth = w * KM; g.stroke(); };
  const rect = (x1, z1, x2, z2, fill, stroke) => { g.beginPath(); g.rect(rx(Math.min(x1, x2)), ry(Math.min(z1, z2)), Math.abs(x2 - x1) * KM, Math.abs(z2 - z1) * KM); if (fill) { g.fillStyle = fill; g.fill(); } if (stroke) { g.strokeStyle = stroke; g.lineWidth = 1; g.stroke(); } };
  rect(T.bounds.x1, T.bounds.z1, T.bounds.x2, T.bounds.z2, null, null);
  if (T.zoo) rect(T.zoo.x1, T.zoo.z1, T.zoo.x2, T.zoo.z2, 'rgba(150,170,100,.9)');
  if (T.play) rect(T.play.x1, T.play.z1, T.play.x2, T.play.z2, 'rgba(214,190,150,.9)');
  if (T.ring) { const r = T.ring; road([[r.x1, r.z1], [r.x2, r.z1], [r.x2, r.z2], [r.x1, r.z2], [r.x1, r.z1]], T.roadW || 9); }
  road([[0, -60], [0, -214]], 8); road([[0, -20], [0, -60]], 6);
  g.beginPath(); g.arc(rx(0), ry(-38), 18 * KM, 0, 7); g.fillStyle = '#ece4d4'; g.fill(); g.beginPath(); g.arc(rx(0), ry(-38), 5 * KM, 0, 7); g.fillStyle = '#7fbfdc'; g.fill();
  // Metro City: streets, the park and the bridge
  if (M) {
    const Cy = M.CITY, z0 = M.ND ? M.ND.z0 : Cy.z0; rect(Cy.x0 - 2, z0 - 2, Cy.x1 + 2, Cy.z1 + 4, '#d9d4c8');
    const pk = M.park(); if (pk) rect(pk.x1, pk.z1, pk.x2, pk.z2, '#9cc283');
    (TMAP.areas || []).forEach((a) => rect(a.x0, a.z0, a.x1, a.z1, a.fill));
    (TMAP.extraRoads || []).forEach((r) => road(r.pts, r.w, r.casing));
    M.STREETS_X.forEach(([a, b]) => { const r = M.XRANGE ? M.XRANGE(a) : [Cy.z0, Cy.z1]; road([[(a + b) / 2, r[0]], [(a + b) / 2, r[1]]], b - a); });
    M.STREETS_Z.forEach(([a, b]) => { const r = M.ZRANGE ? M.ZRANGE(a) : [Cy.x0, Cy.x1]; road([[r[0], (a + b) / 2], [r[1], (a + b) / 2]], b - a); });
    road([[M.BRIDGE.x0, M.BRIDGE.z], [M.ISLAND.x1, M.BRIDGE.z]], M.BRIDGE.w, '#6d6a66');
    // the airport
    const AP = M.AP; rect(AP.rwX - AP.rwW / 2, AP.rwN, AP.rwX + AP.rwW / 2, AP.rwS, '#55585d');
    g.strokeStyle = '#f2f2ee'; g.lineWidth = 1.5; g.setLineDash([24, 18]); g.beginPath(); g.moveTo(rx(AP.rwX), ry(AP.rwN + 30)); g.lineTo(rx(AP.rwX), ry(AP.rwS - 30)); g.stroke(); g.setLineDash([]);
    [AP.rwN + 8, AP.rwS - 8].forEach((z) => { for (let k = -3; k <= 3; k++) rect(AP.rwX + k * 4.6 - 1, z - 14, AP.rwX + k * 4.6 + 1, z + 14, '#f2f2ee'); });
    rect(AP.twX - AP.twW / 2, AP.rwN + 10, AP.twX + AP.twW / 2, AP.rwS - 10, '#6b6e72');
    AP.links.forEach((z) => rect(AP.rwX, z - AP.twW / 2, AP.twX, z + AP.twW / 2, '#6b6e72'));
    rect(AP.apron.x0, AP.apron.z0, AP.apron.x1, AP.apron.z1, '#8a8d90'); rect(AP.ga.x0, AP.ga.z0, AP.ga.x1, AP.ga.z1, '#8a8d90');
    road([[-372, AP.term.z0 - 10], [-372, M.BRIDGE.z]], 20, '#6d6a66'); rect(-404, -440, -362, -400, '#b8b8b2');
  }
  // the railway: grey ballast with a fine dashed sleeper line
  const R = window.TownRail && TownRail.NET;
  if (R) {
    const tracks = [R.outer, R.inner, R.mountain].concat(R.extra || [], window.TOWN_EXTRA_TRACKS || []).filter((t) => t && t.x && t.n);
    tracks.forEach((t) => { g.beginPath(); for (let i = 0; i < t.n; i++) { const x = rx(t.x[i]), y = ry(t.z[i]); i ? g.lineTo(x, y) : g.moveTo(x, y); } if (t.closed) g.closePath(); g.strokeStyle = 'rgba(86,84,80,.85)'; g.lineWidth = 3; g.stroke(); g.strokeStyle = 'rgba(250,248,240,.9)'; g.lineWidth = 1.2; g.setLineDash([3, 4]); g.stroke(); g.setLineDash([]); });
  }
  // every building and wall, from what the town itself treats as solid
  g.fillStyle = '#c6bba8'; g.strokeStyle = 'rgba(110,98,80,.75)'; g.lineWidth = 1;
  C.colliders.forEach((r) => { if (!r.on || r.soft || r.moving || (r.fl !== -1 && (r.fl || 0) !== 0)) return; const w = r.x2 - r.x1, d = r.z2 - r.z1; if (w < 1.2 && d < 1.2) return; if (w > 400 || d > 400) return; if (Math.max(w, d) > 60 && Math.min(w, d) < 2.6) return; if (r.x2 < C.SEA_X2 + 1) return; g.beginPath(); g.rect(rx(r.x1), ry(r.z1), w * KM, d * KM); g.fill(); if (w > 2 && d > 2) g.stroke(); });
  if (M) { g.fillStyle = '#b9b3a8'; M.SOLIDS.forEach((b) => { if (b.top < 3) return; const sh = clamp(b.top / 260, 0, 1); g.fillStyle = `rgb(${190 - sh * 60},${184 - sh * 60},${172 - sh * 50})`; g.beginPath(); g.rect(rx(b.x1), ry(b.z1), (b.x2 - b.x1) * KM, (b.z2 - b.z1) * KM); g.fill(); g.stroke(); }); }
  // street names, set along each street
  if (M) { g.font = '600 9px Quicksand,system-ui,sans-serif'; g.fillStyle = 'rgba(70,64,56,.9)'; g.textAlign = 'center'; g.textBaseline = 'middle';
    M.STREETS_Z.forEach(([a, b, n]) => { if (!n) return; const r = M.ZRANGE ? M.ZRANGE(a) : [M.CITY.x0, M.CITY.x1]; [r[0] + 26, (r[0] + r[1]) / 2 + 40].forEach((x) => { if (x > r[1] - 10) return; g.fillText(n, rx(x), ry((a + b) / 2)); }); });
    M.STREETS_X.forEach(([a, b, n]) => { if (!n) return; const r = M.XRANGE ? M.XRANGE(a) : [M.CITY.z0, M.CITY.z1]; [-262, -412, -566].forEach((z) => { if (z < r[0] || z > r[1]) return; g.save(); g.translate(rx((a + b) / 2), ry(z)); g.rotate(-PI / 2); g.fillText(n, 0, 0); g.restore(); }); });
    g.fillText('Harbour Bridge', rx(-230), ry(M.BRIDGE.z) ); g.fillText('Main Street', rx(0) + 0.5, ry(-150)); }
  (TMAP.labels || []).forEach(([t, x, z]) => { g.font = '700 10px Quicksand,system-ui,sans-serif'; g.fillStyle = 'rgba(60,52,44,.92)'; g.fillText(t, rx(x), ry(z)); });
  // water names
  const wlabel = (t, x, z, size, rot) => { g.save(); g.translate(rx(x), ry(z)); g.rotate(rot || 0); g.font = `italic 600 ${size}px Georgia, serif`; g.fillStyle = 'rgba(30,70,110,.75)'; g.textAlign = 'center'; g.fillText(t, 0, 0); g.restore(); };
  ((window.TownIsles && TownIsles.list) || []).forEach((I) => { const K = I.dock; if (K && K.p) { g.strokeStyle = '#8a6a48'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(rx(K.p[0]), ry(K.p[1])); g.lineTo(rx(K.p[0] + Math.sin(K.h) * K.L), ry(K.p[1] + Math.cos(K.h) * K.L)); g.stroke(); } });
  wlabel('The Sea', C.SEA_X2 - 180, -60, 26); wlabel('The Open Sea', -1080, -360, 34); if (window.TownLand && TownLand.active && TownLand.active()) { wlabel('Silver River', 120, -800, 15, -0.1); wlabel('Willow River', 330, 300, 15, 0.05); wlabel('Mirror Lake', 330, -822, 15); }
  BASE = cv;
}

/* ════════════════════ places you can pick ════════════════════ */
function places() {
  const out = [];
  C.TELE.forEach((t) => { if (t.grp !== 'Outside') return; out.push({ name: t.label.replace(/\s+/g, ' ').trim(), x: t.x, z: t.z, tele: t }); });
  const R = window.TownRail; if (R && R.STN) { const seen = new Set(); R.STN.forEach((s) => { if (!s.name || seen.has(s.name)) return; seen.add(s.name); if (!out.some((p) => p.name.includes(s.name))) out.push({ name: '🚉 ' + s.name, x: s.cx, z: s.cz, small: true }); }); }
  const M = metro() && TownMetro.MAP; if (M) { const pk = M.park(); if (pk) out.push({ name: '🌳 Metro Square park', x: (pk.x1 + pk.x2) / 2, z: (pk.z1 + pk.z2) / 2, small: true }); out.push({ name: '🌉 Harbour Bridge', x: -230, z: M.BRIDGE.z, small: true }); (TownMetro.STOPS || []).forEach((st) => out.push({ name: '🚏 ' + st.name, x: st.sx, z: st.sz, small: true })); }
  (TMAP.extraPlaces || []).forEach((p) => out.push(Object.assign({}, p)));
  const my = C.TOWN && C.TOWN.myCar; if (my && C.player.out) out.push({ name: '🚗 Your car', x: my.v.g.position.x, z: my.v.g.position.z, small: true, car: true });
  // two scripts can list the same place: keep the first of any that share a name and stand close together
  const key = (p) => p.name.replace(/[^\p{L}\p{N} ]/gu, '').replace(/\s+/g, ' ').trim().toLowerCase().replace(/^the /, ''); return out.filter((p, i) => p.car || !out.some((q, j) => j < i && key(q) === key(p) && Math.hypot(q.x - p.x, q.z - p.z) < 80));
}

/* ════════════════════ routing on foot (and by car) ════════════════════ */
let GRID = null, gridT = 0;
function buildGrid() {
  const now = performance.now(); if (GRID && now - gridT < 15000) return GRID; gridT = now;
  const N = GW * GH, blk = new Uint8Array(N);
  for (let k = 0; k < N; k++) { if (W.isle[k]) continue; if (W.water[k] === 2) blk[k] = 1; else if (!W.deck[k] && W.H[k] > 1.6) blk[k] = 1; }   // the sea, and hills nobody can walk up
  const mark = (x1, z1, x2, z2) => { const i1 = Math.max(0, Math.floor((x1 - B.x0) / G)), i2 = Math.min(GW - 1, Math.floor((x2 - B.x0) / G)), j1 = Math.max(0, Math.floor((B.z1 - z2) / G)), j2 = Math.min(GH - 1, Math.floor((B.z1 - z1) / G)); for (let j = j1; j <= j2; j++) for (let i = i1; i <= i2; i++) blk[j * GW + i] = 1; };
  C.colliders.forEach((r) => { if (!r.on || (r.fl !== -1 && (r.fl || 0) !== 0)) return; const w = r.x2 - r.x1, d = r.z2 - r.z1; if (w < 1.2 && d < 1.2) return; if (C.TOWN.myCar && r === C.TOWN.myCar.v.rect) return; mark(r.x1 + 0.3, r.z1 + 0.3, r.x2 - 0.3, r.z2 - 0.3); });
  // a narrow bridge: its walls would fill whole squares, so the middle is kept open and the squares beside it closed
  (TMAP.bridges || []).forEach((p) => { const on = new Set(); for (let n = 1; n < p.length; n++) { const [ax, az] = p[n - 1], [bx, bz] = p[n], L = Math.ceil(Math.hypot(bx - ax, bz - az) * 4); for (let s = 0; s <= L; s++) { const [i, j] = cellOf(ax + (bx - ax) * s / L, az + (bz - az) * s / L); on.add(j * GW + i); } }
    on.forEach((k) => { for (const d of [-1, 1]) if (!on.has(k + d)) blk[k + d] = 1; }); on.forEach((k) => { blk[k] = 0; }); });
  GRID = blk; return blk;
}
const cellOf = (x, z) => [clamp(Math.floor((x - B.x0) / G), 0, GW - 1), clamp(Math.floor((B.z1 - z) / G), 0, GH - 1)];
const cellXZ = (i, j) => [B.x0 + (i + 0.5) * G, B.z1 - (j + 0.5) * G];
function freeNear(blk, i, j, r) { if (!blk[j * GW + i]) return [i, j]; for (let rr = 1; rr <= r; rr++) for (let dj = -rr; dj <= rr; dj++) for (let di = -rr; di <= rr; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== rr) continue; const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= GW || b >= GH) continue; if (!blk[b * GW + a]) return [a, b]; } return null; }
function route(x0, z0, x1, z1) {
  const blk = buildGrid(); let s = cellOf(x0, z0), e = cellOf(x1, z1);
  s = freeNear(blk, s[0], s[1], 4); e = freeNear(blk, e[0], e[1], 8); if (!s || !e || W.over[s[1] * GW + s[0]] !== W.over[e[1] * GW + e[0]]) return null;
  const N = GW * GH, gS = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const heap = [], push = (k, f) => { heap.push([f, k]); let n = heap.length - 1; while (n > 0) { const p = (n - 1) >> 1; if (heap[p][0] <= heap[n][0]) break; [heap[p], heap[n]] = [heap[n], heap[p]]; n = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let n = 0; for (;;) { const l = 2 * n + 1, r = l + 1; let m = n; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === n) break; [heap[m], heap[n]] = [heap[n], heap[m]]; n = m; } } return top; };
  const sk = s[1] * GW + s[0], ek = e[1] * GW + e[0], ei = e[0], ej = e[1]; gS[sk] = 0; push(sk, 0);
  const nb = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
  let found = false, iter = 0;
  while (heap.length && iter++ < 400000) {
    const [, k] = pop(); if (closed[k]) continue; closed[k] = 1; if (k === ek) { found = true; break; }
    const i = k % GW, j = (k / GW) | 0;
    for (const [di, dj, c] of nb) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= GW || b >= GH) continue; const nk = b * GW + a; if (blk[nk] || closed[nk]) continue; if (di && dj && (blk[j * GW + a] || blk[b * GW + i])) continue;
      const g2 = gS[k] + c * (W.water[nk] === 1 ? 6 : 1); if (g2 < gS[nk]) { gS[nk] = g2; from[nk] = k; const h = Math.hypot(a - ei, b - ej); push(nk, g2 + h); } }
  }
  if (!found) return null;
  const cells = []; for (let k = ek; k !== -1; k = from[k]) cells.push(k); cells.reverse();
  // pull the string tight: keep only the corners you can't see past
  const los = (ka, kb) => { let i0 = ka % GW, j0 = (ka / GW) | 0; const i1 = kb % GW, j1 = (kb / GW) | 0, n = Math.max(Math.abs(i1 - i0), Math.abs(j1 - j0)) * 2; for (let t = 1; t < n; t++) { const i = Math.round(lerp(i0, i1, t / n)), j = Math.round(lerp(j0, j1, t / n)); if (blk[j * GW + i]) return false; } return true; };
  const pts = [cells[0]]; let a = 0; for (let n = 2; n < cells.length; n++) { if (!los(cells[a], cells[n])) { a = n - 1; pts.push(cells[a]); } } pts.push(cells[cells.length - 1]);
  const out = pts.map((k) => cellXZ(k % GW, (k / GW) | 0)); out[0] = [x0, z0]; out[out.length - 1] = [x1, z1];
  return out;
}
const pathLen = (p) => { let L = 0; for (let n = 1; n < p.length; n++) L += Math.hypot(p[n][0] - p[n - 1][0], p[n][1] - p[n - 1][1]); return L; };

/* ════════════════════ the road network, for anything that drives (taxis, emergency vehicles) ════════════════════ */
// nodes are junctions, edges are pieces of road with their width; routes keep to the right-hand lane
let ROADS = null;
function roads() {
  const nx = (TMAP.extraRoads || []).length; if (ROADS && ROADS.nx === nx) return ROADS; const N = [], E = [], key = (x, z) => Math.round(x * 2) + ',' + Math.round(z * 2), idx = new Map();
  const node = (x, z) => { const k = key(x, z); if (idx.has(k)) return idx.get(k); N.push([x, z]); idx.set(k, N.length - 1); return N.length - 1; };
  const lane = (w) => (w > 18 ? 4.2 : w > 12 ? 2.8 : 2.2);
  // a straight road through a list of stops along it (each becomes a junction)
  const way = (pts, w) => { for (let i = 1; i < pts.length; i++) { const a = node(pts[i - 1][0], pts[i - 1][1]), b = node(pts[i][0], pts[i][1]); if (a !== b) E.push({ a, b, off: lane(w) }); } };
  const T = C.TOWN, r = T.ring;
  if (r) { const xs = [r.x1, 0, r.x2]; way([[r.x1, r.z1], [0, r.z1], [r.x2, r.z1], [r.x2, r.z2], [0, r.z2], [r.x1, r.z2], [r.x1, r.z1]], T.roadW || 9); way([[0, -20], [0, r.z2], [0, r.z1]], 8); }
  const M = metro() && TownMetro.MAP;
  if (M) {
    const XC = M.STREETS_X.map(([a, b]) => [(a + b) / 2, b - a, a]), ZC = M.STREETS_Z.map(([a, b]) => [(a + b) / 2, b - a, a]);
    // north-south streets: through every cross street they meet
    XC.forEach(([x, w, a]) => { const rg = M.XRANGE(a), zs = ZC.map(([z]) => z).filter((z) => z >= rg[0] - 1 && z <= rg[1] + 1); if (a === M.AV) zs.push(rg[1]); zs.sort((p, q) => p - q); way(zs.map((z) => [x, z]), w); });
    if (r) way([[0, M.XRANGE(M.AV)[1]], [0, r.z1]], 8);
    // east-west streets: through every north-south street they meet
    ZC.forEach(([z, w, a]) => { const rg = M.ZRANGE(a), xs = XC.filter(([x, , xa]) => { const zr = M.XRANGE(xa); return z >= zr[0] - 1 && z <= zr[1] + 1; }).map(([x]) => x); if (a === M.HARB) xs.push(M.BRIDGE.x0); else xs.push(rg[0] + 3); xs.push(rg[1] - 3); xs.sort((p, q) => p - q); way(xs.map((x) => [x, z]), w); });
    // the bridge and the island road to the terminal
    (TMAP.extraRoads || []).forEach((rd) => { if (!rd.noCars) way(rd.pts, rd.w); });
    const iz = M.AP && M.AP.term ? M.AP.term.z0 - 6 : -800; way([[M.BRIDGE.x0, M.BRIDGE.z], [M.ISLAND.x1, M.BRIDGE.z], [-372, M.BRIDGE.z], [-372, (M.BRIDGE.z + iz) / 2], [-372, iz]], 16);
  }
  // loose ends (a level crossing, a side road meeting an avenue) join the nearest road, so everything that drives can get everywhere
  (TMAP.extraRoads || []).forEach((rd) => { if (rd.noCars) return; [rd.pts[0], rd.pts[rd.pts.length - 1]].forEach(([x, z]) => {
    const me = node(x, z), mine = E.filter((e) => e.a === me || e.b === me); if (mine.length > 1) return; let bd = 24, hit = null;
    E.forEach((e) => { if (e.a === me || e.b === me) return; const A = N[e.a], Bn = N[e.b], vx = Bn[0] - A[0], vz = Bn[1] - A[1], L2 = vx * vx + vz * vz || 1, t = clamp(((x - A[0]) * vx + (z - A[1]) * vz) / L2, 0, 1), px = A[0] + vx * t, pz = A[1] + vz * t, d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; hit = { e, px, pz }; } });
    if (!hit) return; const k = node(hit.px, hit.pz), e = hit.e; if (k !== e.a && k !== e.b) { E.push({ a: k, b: e.b, off: e.off }); e.b = k; } if (k !== me) E.push({ a: me, b: k, off: mine[0] ? mine[0].off : 2.2 });
  }); });
  ROADS = { nx, N, E, adj: N.map(() => []) }; E.forEach((e, i) => { const L = Math.hypot(N[e.a][0] - N[e.b][0], N[e.a][1] - N[e.b][1]); e.L = L; ROADS.adj[e.a].push([e.b, L, i]); ROADS.adj[e.b].push([e.a, L, i]); });
  return ROADS;
}
function onRoad(x, z) {   // the nearest point on any road: [x, z, edge index, t]
  const R = roads(); let best = null, bd = Infinity;
  R.E.forEach((e, i) => { const A = R.N[e.a], Bn = R.N[e.b], vx = Bn[0] - A[0], vz = Bn[1] - A[1], L2 = vx * vx + vz * vz || 1, t = clamp(((x - A[0]) * vx + (z - A[1]) * vz) / L2, 0, 1), px = A[0] + vx * t, pz = A[1] + vz * t, d = Math.hypot(px - x, pz - z); if (d < bd) { bd = d; best = [px, pz, i, t, d]; } });
  return best;
}
TMAP.nearRoad = (x, z, max) => { const p = onRoad(x, z); return p && p[4] < (max || 90) ? [p[0], p[1]] : null; };
TMAP.routeCar = (x0, z0, x1, z1) => {
  const R = roads(), s = onRoad(x0, z0), e = onRoad(x1, z1); if (!s || !e) return null;
  const es = R.E[s[2]], ee = R.E[e[2]];
  if (s[2] === e[2]) return [[s[0], s[1], es.off], [e[0], e[1], es.off]];
  // Dijkstra from both ends of the start edge to both ends of the end edge
  const n = R.N.length, dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  const d0 = (k) => Math.hypot(R.N[k][0] - s[0], R.N[k][1] - s[1]); dist[es.a] = d0(es.a); dist[es.b] = d0(es.b);
  for (;;) { let u = -1, bd = Infinity; for (let k = 0; k < n; k++) if (!done[k] && dist[k] < bd) { bd = dist[k]; u = k; } if (u < 0) break; done[u] = 1; for (const [v, L] of R.adj[u]) if (dist[u] + L < dist[v]) { dist[v] = dist[u] + L; prev[v] = u; } }
  const tail = (k) => dist[k] + Math.hypot(R.N[k][0] - e[0], R.N[k][1] - e[1]); const end = tail(ee.a) < tail(ee.b) ? ee.a : ee.b; if (!isFinite(dist[end])) return null;
  const chain = []; for (let k = end; k !== -1; k = prev[k]) chain.push(k); chain.reverse();
  const offOf = (a, b) => { const i = R.adj[a].find((q) => q[0] === b); return i ? R.E[i[2]].off : 2.6; };
  const out = [[s[0], s[1], es.off]]; chain.forEach((k, i) => { const nx = chain[i + 1]; out.push([R.N[k][0], R.N[k][1], nx != null ? Math.max(offOf(k, nx), i ? offOf(chain[i - 1], k) : es.off) : ee.off]); }); out.push([e[0], e[1], ee.off]);
  // drop points that double back on themselves at the ends
  const clean = [out[0]]; for (let i = 1; i < out.length; i++) { const p = out[i], q = clean[clean.length - 1]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.5) clean.push(p); }
  if (clean.length > 2) { const [a, b, c] = clean; if ((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0) clean.splice(1, 1); }
  if (clean.length > 2) { const L = clean.length, a = clean[L - 3], b = clean[L - 2], c = clean[L - 1]; if ((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]) < 0) clean.splice(L - 2, 1); }
  return clean;
};

/* ════════════════════ the map screen ════════════════════ */
const V = { cx: 0, cz: -60, s: 1.1, el: null, cv: null, g: null, dest: null, path: null, open: false, sel: null };
const css = `
.tmap{position:fixed;inset:0;z-index:60;display:none;background:rgba(8,11,26,.72);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);font-family:Quicksand,system-ui,sans-serif;color:#fff}
.tmap.on{display:block}
.tmap canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab}
.tmap .tm-bar{position:absolute;top:12px;left:12px;right:12px;display:flex;align-items:center;gap:8px;pointer-events:none}
.tmap .tm-bar h2{margin:0 auto 0 0;padding:0 14px;border-radius:12px;background:rgba(18,23,46,.88);font:700 16px/42px Quicksand,system-ui,sans-serif;white-space:nowrap}
.tmap button{pointer-events:auto;border:0;border-radius:12px;min-width:42px;height:42px;padding:0 12px;background:rgba(18,23,46,.78);color:#fff;font:600 15px Quicksand,system-ui,sans-serif;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}
.tmap button:focus-visible{outline:2px solid #ffd7a8;outline-offset:2px}
.tmap .tm-card{position:absolute;left:50%;bottom:16px;transform:translateX(-50%);width:min(440px,calc(100% - 24px));display:none;flex-direction:column;gap:10px;padding:14px 16px;border-radius:18px;background:rgba(18,23,46,.88);box-shadow:0 6px 24px rgba(0,0,0,.35)}
.tmap .tm-card.on{display:flex}
.tmap .tm-card b{font-size:17px}
.tmap .tm-card .tm-sub{opacity:.8;font-size:14px}
.tmap .tm-card .tm-row{display:flex;gap:8px;flex-wrap:wrap}
.tmap .tm-card .tm-row button{flex:1}
.tmap .tm-card .tm-go{background:#f3f5fb;color:#161c36}
.tmap .tm-hint{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);padding:8px 14px;border-radius:999px;background:rgba(18,23,46,.7);font-size:13px;white-space:nowrap}
.tguide{position:fixed;left:50%;top:60px;transform:translateX(-50%);z-index:30;display:none;align-items:center;gap:10px;padding:6px 8px 6px 10px;border-radius:999px;background:rgba(18,23,46,.66);color:#fff;font:600 14px Quicksand,system-ui,sans-serif;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);white-space:nowrap}
.tguide .tm-ar{width:28px;height:28px;border-radius:50%;background:#2fb6e8;display:grid;place-items:center;font-size:17px;transition:transform .15s linear}
.tguide button{border:0;border-radius:999px;width:28px;height:28px;background:rgba(255,255,255,.18);color:#fff;cursor:pointer;font-size:13px}
`;
function ui() {
  if (V.el) return; const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  const el = document.createElement('div'); el.className = 'tmap'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Town map');
  const cv = document.createElement('canvas'); el.append(cv);
  const bar = document.createElement('div'); bar.className = 'tm-bar'; const h = document.createElement('h2'); h.textContent = '🗺  Our town';
  const b = (t, lab, f) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = t; x.setAttribute('aria-label', lab); x.onclick = (e) => { e.stopPropagation(); f(); }; return x; };
  bar.append(h, b('＋', 'Zoom in', () => zoomAt(innerWidth / 2, innerHeight / 2, 1.5)), b('－', 'Zoom out', () => zoomAt(innerWidth / 2, innerHeight / 2, 1 / 1.5)), b('◎', 'Centre on me', () => { V.cx = C.player.x; V.cz = C.player.z; draw(); }), b('✕', 'Close map', close));
  el.append(bar);
  const card = document.createElement('div'); card.className = 'tm-card'; card.innerHTML = '<b></b><div class="tm-sub"></div><div class="tm-row"></div>'; el.append(card);
  const hint = document.createElement('div'); hint.className = 'tm-hint'; hint.textContent = 'Tap anywhere to pick where to go'; el.append(hint);
  document.body.append(el); V.el = el; V.cv = cv; V.g = cv.getContext('2d'); V.card = card; V.hint = hint;
  // pan, zoom, pinch, tap
  const pts = new Map(); let moved = 0, pinch = null;
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; if (pts.size === 2) { const [a, c] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - c[0], a[1] - c[1]), s: V.s }; } });
  cv.addEventListener('pointermove', (e) => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2 && pinch) { const [a, c] = [...pts.values()], d = Math.hypot(a[0] - c[0], a[1] - c[1]); const k = clamp(pinch.s * d / pinch.d, 0.18, 8) / V.s; zoomAt((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, k); moved += 10; return; }
    moved += Math.abs(dx) + Math.abs(dy); V.cx -= dx / V.s; V.cz -= dy / V.s; draw(); });
  const up = (e) => { if (!pts.has(e.pointerId)) return; pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (moved < 8 && pts.size === 0) tap(e.clientX, e.clientY); };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', (e) => { pts.delete(e.pointerId); pinch = null; });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  window.addEventListener('keydown', (e) => { if (V.open && e.key === 'Escape') close(); });
  window.addEventListener('resize', () => { if (V.open) draw(); });
}
const toScreen = (x, z) => [innerWidth / 2 + (x - V.cx) * V.s, innerHeight / 2 + (z - V.cz) * V.s];
const toWorld = (sx, sy) => [V.cx + (sx - innerWidth / 2) / V.s, V.cz + (sy - innerHeight / 2) / V.s];
function zoomAt(sx, sy, k) { const [wx, wz] = toWorld(sx, sy); V.s = clamp(V.s * k, 0.18, 8); V.cx = wx - (sx - innerWidth / 2) / V.s; V.cz = wz - (sy - innerHeight / 2) / V.s; draw(); }
function tap(sx, sy) {
  let best = null, bd = 24; V.places.forEach((p) => { const [px, py] = toScreen(p.x, p.z), d = Math.hypot(px - sx, py - sy); if (d < bd) { bd = d; best = p; } });
  const [wx, wz] = best ? [best.x, best.z] : toWorld(sx, sy);
  if (wx < B.x0 || wx > B.x1 || wz < B.z0 || wz > B.z1) return;
  const ic = cellOf(wx, wz), isle = W.over && W.over[ic[1] * GW + ic[0]]; V.sel = { isle: isle ? TownIsles.list[isle - 1].name : '', name: best ? best.name : '📍 Dropped pin', x: wx, z: wz, tele: best && best.tele, car: best && best.car };
  V.selPath = route(C.player.x, C.player.z, wx, wz);
  showCard(); draw();
}
function showCard() {
  const s = V.sel, card = V.card; if (!s) { card.classList.remove('on'); V.hint.style.display = ''; return; }
  V.hint.style.display = 'none'; card.classList.add('on');
  const L = V.selPath ? pathLen(V.selPath) : Math.hypot(s.x - C.player.x, s.z - C.player.z);
  const fmt = (m) => (m < 1000 ? Math.round(m / 10) * 10 + ' m' : (m / 1000).toFixed(1) + ' km'), mins = (m, v) => Math.max(1, Math.round(m / v / 60)) + ' min';
  card.querySelector('b').textContent = s.name;
  card.querySelector('.tm-sub').textContent = V.selPath ? fmt(L) + ' · 🚶 ' + mins(L, 1.6) + ' · 🚗 ' + mins(L, 11) : s.isle ? 'Across the sea: take the water taxi, the yacht or your own boat, or go there at once' : 'No way there on foot from here' + (s.tele ? ', but you can jump there' : '');
  const row = card.querySelector('.tm-row'); row.textContent = '';
  const btn = (t, f, cls) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; if (cls) b.className = cls; b.onclick = (e) => { e.stopPropagation(); f(); }; row.append(b); };
  if (V.taxi && !s.isle && window.TownLife && TownLife.taxiTo) btn('🚕 Taxi there', () => { const ok = TownLife.taxiTo(s.name, s.x, s.z); V.taxi = false; close(); }, 'tm-go');
  else if (s.car && window.TownLife) btn('🧭 Guide me to it', () => { startGuide(s, V.selPath || [[C.player.x, C.player.z], [s.x, s.z]]); close(); }, 'tm-go');
  else if (V.selPath) btn('🧭 Guide me', () => { startGuide(s, V.selPath); close(); }, 'tm-go');
  if (!V.taxi && window.TownLife && TownLife.taxiTo && C.player.out && !s.car && !s.isle && L > 120) btn('🚕 Taxi', () => { TownLife.taxiTo(s.name, s.x, s.z); close(); });
  btn('✨ Go there', () => { stopGuide(); jump(s); close(); });
  btn('Clear', () => { V.sel = null; V.selPath = null; showCard(); draw(); });
}
function jump(s) {
  if (C.ride) C.endRide();
  if (s.tele) { C.teleport(s.tele); return; }
  let [x, z] = [s.x, s.z]; const blk = buildGrid(), c = cellOf(x, z), f = freeNear(blk, c[0], c[1], 10); if (f) [x, z] = cellXZ(f[0], f[1]);
  C.teleport({ id: 'map_pin', grp: 'Outside', label: '📍  Pin', x, z, yaw: C.player.heading || 0, fl: 0 });
}
function open(opts) {
  ui(); V.open = true; V.taxi = !!(opts && opts.taxi); V.el.classList.add('on'); V.cx = C.player.x; V.cz = C.player.z; V.places = places(); V.hint.textContent = V.taxi ? '🚕 Tap where the taxi should take you' : 'Tap anywhere to pick where to go';
  if (!BASE) {
    V.g.fillStyle = '#1a1c20'; const loading = (f) => { V.cv.width = innerWidth * devicePixelRatio; V.cv.height = innerHeight * devicePixelRatio; const g = V.g; g.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); g.fillStyle = 'rgba(20,22,26,.9)'; g.fillRect(0, 0, innerWidth, innerHeight); g.fillStyle = '#fff'; g.font = '600 16px Quicksand,system-ui,sans-serif'; g.textAlign = 'center'; g.fillText('Drawing the map… ' + Math.round(f * 100) + '%', innerWidth / 2, innerHeight / 2); };
    loading(0); sampleWorld((f) => { if (V.open && !BASE) loading(f); }).then(() => { if (!BASE) drawBase(); if (V.open) draw(); }).catch((e) => console.warn('[map]', e)); return;
  }
  draw(); clearInterval(V.iv); V.iv = setInterval(() => { if (V.open) draw(); }, 250);
}
function close() { V.open = false; clearInterval(V.iv); if (V.el) V.el.classList.remove('on'); }
/* where you stand, and what you look at, when you choose a place from the list: [x, z, look at x, look at z] */
const ARR = {
  zoo: [-207, 167, -230, 167], tw_wheel: [150, -62, 176, -50], tr_station: [109.6, -117, 109, -90], tw_beach: [-112, 2, -118, 60], mc_air: [-372, -645, -400, -645], tp_metroarena: [0, -629, 0, -680], tp_metrogeneralhospital: [60, -624, 92, -662],
  tp_northsidepark: [37, -528, 37, -590], tp_nightmarket: [-41, -525, -39, -570], ts_schooluniversity: [-29, 152, -46, 190], ts_churchtemple: [74, 150, 78, 200], ts_willowclose: [221, 150, 221, 200], ts_baysideaquarium: [-168, 146, -178, 118],
  ts_baysidelinks: [-216, 330, -270, 330], ts_airportexpressairport: [-366, -468, -348, -476], ts_tramcastlegate: [-10, -184, -8, -200], ts_helitaxiharbourtower: [-18, -411, -40, -411], ts_sunnyfieldpark: [131, 27, 165, 27], ts_festivalgreen: [44, 88, 70, 88],
  ts_seafronttower: [-76, -575, -110, -575], ts_jkmcafe: [8, 324, 8, 345], ts_ourgarden: [-44, 351, -20, 351], ts_sunflowervalley: [-73, 294, -50, 320], ts_marigoldquay: [-256, 40, -282, -8],
};
TMAP.arrive = (t) => {
  if (!t || t.grp !== 'Outside') return null; const a = ARR[t.id]; if (a) return Object.assign({}, t, { x: a[0], z: a[1], yaw: Math.atan2(a[0] - a[2], a[1] - a[3]) });
  const I = (window.TownIsles && TownIsles.list || []).find((q) => Math.hypot(q.x - t.x, q.z - t.z) < Math.max(q.rx || 0, q.rz || 0) + 90); return I ? Object.assign({}, t, { yaw: Math.atan2(t.x - I.x, t.z - I.z) }) : null;   // an island: the land ahead of you, not the sea
};
let asked = false;   // the round mini map uses the same picture, drawn once in a quiet moment
TMAP.mini = () => { if (!BASE && !asked && W.ready) { asked = true; const go = () => { if (BASE) return; if ((C.player.speed || 0) > 0.5 || C.ride) { setTimeout(go, 1200); if (++waits < 8) return; } try { drawBase(); } catch (e) { console.warn('[map]', e); } }; setTimeout(go, 600); } return BASE ? { cv: BASE, x0: B.x0, z0: B.z0, w: B.x1 - B.x0, h: B.z1 - B.z0 } : null; }; let waits = 0;
TMAP.open = (o) => open(o); TMAP.close = close;
function draw() {
  if (!V.open || !BASE) return; const cv = V.cv, dpr = Math.min(2, devicePixelRatio || 1), Wd = innerWidth, Ht = innerHeight;
  if (cv.width !== Math.round(Wd * dpr) || cv.height !== Math.round(Ht * dpr)) { cv.width = Math.round(Wd * dpr); cv.height = Math.round(Ht * dpr); }
  const g = V.g; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = '#3470a2'; g.fillRect(0, 0, Wd, Ht); { const e = Math.max(0, toScreen(C.SEA_X2, 0)[0]); if (e < Wd) { g.fillStyle = '#7d9b66'; g.fillRect(e, 0, Wd - e, Ht); } }
  // the base map, placed and scaled
  const [ox, oy] = toScreen(B.x0, B.z0); g.imageSmoothingEnabled = true; g.drawImage(BASE, ox, oy, RW / KM * V.s, RH / KM * V.s);
  // places
  const big = V.s > 0.55;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const boxes = [], hitB = (b) => boxes.some((o) => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
  g.font = '700 13px Quicksand,system-ui,sans-serif';
  V.places.slice().sort((a, b) => (a.small ? 1 : 0) - (b.small ? 1 : 0)).forEach((p) => { if (p.small && !big) return; const [x, y] = toScreen(p.x, p.z); if (x < -60 || y < -30 || x > Wd + 60 || y > Ht + 30) return;
    g.beginPath(); g.arc(x, y, 5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#2b2a30'; g.stroke();
    const t = p.name, w = g.measureText(t).width + 12; let bx = [x - w / 2, y - 27, x + w / 2, y - 5]; if (hitB(bx)) { bx = [x - w / 2, y + 7, x + w / 2, y + 29]; if (hitB(bx)) return; }
    boxes.push(bx); g.fillStyle = 'rgba(18,23,46,.8)'; g.beginPath(); if (g.roundRect) g.roundRect(bx[0], bx[1], w, 22, 11); else g.rect(bx[0], bx[1], w, 22); g.fill(); g.fillStyle = '#fff'; g.fillText(t, x, bx[1] + 11.5); });
  // the route being looked at, and the one being followed
  const line = (p, col) => { if (!p) return; g.beginPath(); p.forEach(([x, z], n) => { const [sx, sy] = toScreen(x, z); n ? g.lineTo(sx, sy) : g.moveTo(sx, sy); }); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = 8; g.stroke(); g.strokeStyle = col; g.lineWidth = 5; g.stroke(); };
  if (GUIDE.on) line(GUIDE.path.slice(GUIDE.wp - 1 < 0 ? 0 : GUIDE.wp - 1), '#2fb6e8');
  if (V.sel) { line(V.selPath, '#d9774a'); const [x, y] = toScreen(V.sel.x, V.sel.z); g.fillStyle = '#d9774a'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - 12, y - 16, x - 10, y - 30, x, y - 30); g.bezierCurveTo(x + 10, y - 30, x + 12, y - 16, x, y); g.fill(); g.stroke(); g.beginPath(); g.arc(x, y - 21, 4, 0, 7); g.fillStyle = '#fff'; g.fill(); }
  // you, and whoever else is out in town
  const dot = (x, z, h, col, me) => { const [sx, sy] = toScreen(x, z); g.save(); g.translate(sx, sy); g.rotate(PI - h); g.fillStyle = col; g.beginPath(); g.moveTo(0, -17); g.lineTo(7, -6); g.lineTo(-7, -6); g.closePath(); g.fill(); g.restore(); g.beginPath(); g.arc(sx, sy, me ? 9 : 7, 0, 7); g.fillStyle = col; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); };
  (C.remotes || []).forEach((r) => { if (r && r.x != null) dot(r.x, r.z, r.h || 0, (r.av && r.av.userData && r.av.userData.who) === 'M' ? '#e0566f' : '#2aa198', false); });
  dot(C.player.x, C.player.z, C.player.heading || 0, C.me === 'M' ? '#e0566f' : '#2aa198', true);
  // north arrow and scale bar
  g.fillStyle = 'rgba(18,23,46,.78)'; g.beginPath(); g.arc(Wd - 34, Ht - 96, 20, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = '700 13px Quicksand,system-ui,sans-serif'; g.fillText('N', Wd - 34, Ht - 90); g.beginPath(); g.moveTo(Wd - 34, Ht - 113); g.lineTo(Wd - 40, Ht - 101); g.lineTo(Wd - 28, Ht - 101); g.fill();
  const nice = [10, 20, 50, 100, 200, 500, 1000]; let m = nice[0]; for (const n of nice) if (n * V.s < 130) m = n; const bw = m * V.s;
  g.fillStyle = 'rgba(18,23,46,.78)'; g.fillRect(Wd - bw - 30, Ht - 60, bw + 20, 26); g.fillStyle = '#fff'; g.fillRect(Wd - bw - 20, Ht - 42, bw, 3); g.fillText(m >= 1000 ? m / 1000 + ' km' : m + ' m', Wd - bw / 2 - 20, Ht - 51);
}

/* ════════════════════ guiding you there ════════════════════ */
const GUIDE = { on: false, path: null, wp: 1, dest: null, chips: null, el: null, t: 0, off: 0 };
function guideUi() {
  if (GUIDE.el) return; ui();
  const el = document.createElement('div'); el.className = 'tguide'; el.innerHTML = '<span class="tm-ar" aria-hidden="true">↑</span><span class="tm-tx"></span>';
  const x = document.createElement('button'); x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', 'Stop guiding'); x.onclick = (e) => { e.stopPropagation(); stopGuide(); }; el.append(x);
  el.querySelector('.tm-tx').addEventListener('click', () => open()); document.body.append(el); GUIDE.el = el;
  // glowing chevrons laid on the ground ahead of you, like a sat-nav
  const sh = new THREE.Shape(); sh.moveTo(-0.9, -0.55); sh.lineTo(0, 0.45); sh.lineTo(0.9, -0.55); sh.lineTo(0.9, -0.05); sh.lineTo(0, 0.95); sh.lineTo(-0.9, -0.05); sh.closePath();
  const geo = new THREE.ShapeGeometry(sh); geo.rotateX(-PI / 2);
  const mat = new THREE.MeshBasicMaterial({ color: 0x35c2f0, transparent: true, opacity: 0.8, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const im = new THREE.InstancedMesh(geo, mat, 36); im.frustumCulled = false; im.count = 0; im.renderOrder = 3; C.scene.add(im); GUIDE.chips = im; GUIDE.M = new THREE.Matrix4(); GUIDE.q = new THREE.Quaternion(); GUIDE.e = new THREE.Euler(); GUIDE.v = new THREE.Vector3(); GUIDE.one = new THREE.Vector3(1, 1, 1);
}
function startGuide(dest, path) { guideUi(); GUIDE.on = true; GUIDE.dest = dest; GUIDE.path = path; GUIDE.wp = 1; GUIDE.off = 0; GUIDE.el.style.display = 'flex'; V.sel = null; V.selPath = null; showCard(); C.toast('🧭  Follow the blue arrows to ' + dest.name.replace(/^\S+\s/, ''), 3000); }
function stopGuide() { GUIDE.on = false; if (GUIDE.el) GUIDE.el.style.display = 'none'; if (GUIDE.chips) GUIDE.chips.count = 0; }
TMAP.stopGuide = () => stopGuide();
TMAP.guideTo = (x, z, name, o) => { const car = o && o.car; if (!W.ready && !car) return false; const p = car ? (TMAP.routeCar(C.player.x, C.player.z, x, z) || []).map((q) => [q[0], q[1]]) : route(C.player.x, C.player.z, x, z); if (car && p.length < 2) return false; GUIDE.car = !!car; if (!p) return false; startGuide({ name: name || '📍 Pin', x, z }, p); return true; };
function guideStep(dt) {
  if (!GUIDE.on) return; const P = C.player, path = GUIDE.path;
  if (!P.out) { GUIDE.el.style.display = 'none'; GUIDE.chips.count = 0; return; } GUIDE.el.style.display = 'flex';
  // move on past waypoints you have reached (or cut past)
  while (GUIDE.wp < path.length - 1 && Math.hypot(path[GUIDE.wp][0] - P.x, path[GUIDE.wp][1] - P.z) < 7) GUIDE.wp++;
  for (let n = GUIDE.wp + 1; n < Math.min(path.length, GUIDE.wp + 4); n++) if (Math.hypot(path[n][0] - P.x, path[n][1] - P.z) < Math.hypot(path[GUIDE.wp][0] - P.x, path[GUIDE.wp][1] - P.z) - 8) GUIDE.wp = n;
  const end = path[path.length - 1], left = Math.hypot(end[0] - P.x, end[1] - P.z);
  if (left < 8) { C.toast('📍  You have arrived: ' + GUIDE.dest.name.replace(/^\S+\s/, ''), 3200); stopGuide(); return; }
  // wandered off? find a new way from here (not too often)
  GUIDE.t += dt; const a = path[GUIDE.wp - 1], b = path[GUIDE.wp];
  const segD = (() => { const vx = b[0] - a[0], vz = b[1] - a[1], L2 = vx * vx + vz * vz || 1, t = clamp(((P.x - a[0]) * vx + (P.z - a[1]) * vz) / L2, 0, 1); return Math.hypot(a[0] + vx * t - P.x, a[1] + vz * t - P.z); })();
  if (segD > 28 && GUIDE.t > 2) { GUIDE.t = 0; const np = GUIDE.car ? TMAP.routeCar(P.x, P.z, end[0], end[1]) : route(P.x, P.z, end[0], end[1]); if (np && np.length > 1) { GUIDE.path = np; GUIDE.wp = 1; } }
  // distance left along the route, and the arrow toward the next corner relative to where the camera looks
  let L = Math.hypot(b[0] - P.x, b[1] - P.z); for (let n = GUIDE.wp + 1; n < GUIDE.path.length; n++) L += Math.hypot(GUIDE.path[n][0] - GUIDE.path[n - 1][0], GUIDE.path[n][1] - GUIDE.path[n - 1][1]);
  const cam = C.camera, fw = GUIDE.v; cam.getWorldDirection(fw); const want = Math.atan2(b[0] - P.x, b[1] - P.z), look = Math.atan2(fw.x, fw.z); let rel = want - look; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
  GUIDE.el.querySelector('.tm-ar').style.transform = `rotate(${-rel}rad)`;
  GUIDE.el.querySelector('.tm-tx').textContent = GUIDE.dest.name + ' · ' + (L < 1000 ? Math.round(L / 5) * 5 + ' m' : (L / 1000).toFixed(1) + ' km');
  // chevrons every 5 m along the next 160 m of the route
  const im = GUIDE.chips; let n = 0, carry = 3; const t = performance.now() / 1000;
  let px = P.x, pz = P.z;
  for (let w = GUIDE.wp; w < GUIDE.path.length && n < 36; w++) {
    const q = GUIDE.path[w], vx = q[0] - px, vz = q[1] - pz, L2 = Math.hypot(vx, vz); if (L2 < 0.01) continue; const h = Math.atan2(vx, vz);
    for (let d = carry; d < L2 && n < 36; d += 5) { const x = px + vx / L2 * d, z = pz + vz / L2 * d, y = deckAt(x, z) + 0.24; const s = 1 + 0.12 * Math.sin(t * 4 - n * 0.6);
      GUIDE.M.compose(GUIDE.v.set(x, y, z), GUIDE.q.setFromEuler(GUIDE.e.set(0, h, 0)), GUIDE.one.set(s, 1, s)); im.setMatrixAt(n++, GUIDE.M); carry = d + 5; }
    carry -= L2; carry = Math.max(0, carry); px = q[0]; pz = q[1];
  }
  im.count = n; im.instanceMatrix.needsUpdate = true; GUIDE.chips.material.opacity = 0.55 + 0.25 * Math.sin(t * 3);
}

/* ════════════════════ start up ════════════════════ */
TMAP.init = async function (api) {
  C = api; THREE = api.THREE; if (!TMAP.active()) return;
  // outdoors, the map button opens this map; indoors it stays the castle's own
  const btn = document.getElementById('mapBtn');
  if (btn) btn.addEventListener('click', (e) => { if (!C.player.out || (C.KIT && C.KIT.inShop)) return; e.stopImmediatePropagation(); e.preventDefault(); const sm = document.getElementById('map'); if (sm) sm.classList.add('hidden'); if (V.open) close(); else open(); }, true);
  C.menuExtras.push(() => ({ label: '🗺  Town map & directions', top: 1, run: () => { if (C.closeOverlay) C.closeOverlay(); open(); } }));
  C.frameHooks.push((dt) => { try { guideStep(dt); } catch (e) { if (!TMAP._e) { TMAP._e = 1; console.warn('[map] guide', e); } } });
  // sample the world quietly in the background so the map opens at once
  setTimeout(() => { sampleWorld().then(() => { if (!BASE) drawBase(); }).catch((e) => console.warn('[map]', e)); }, 4000);
  window.__map = TMAP; TMAP._dev = { V, GUIDE, route, W, places, roads };
};
})();
