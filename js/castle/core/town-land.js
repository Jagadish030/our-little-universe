/* town-land.js — rivers, a mountain lake, waterfalls, stone bridges and two big hills for the castle's 3D world.
   It shapes the ground through a hook that town-world.js calls while it builds its hills, then lays the water
   on top. Nothing here touches the town itself: the rivers keep well clear of the town walls and the railway,
   and with the 3D world switched off (gfx=off) none of it is built. */
(function () {
'use strict';
const TL = window.TownLand = {};
let C = null, THREE = null;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const PI = Math.PI;
const Q = new URLSearchParams(location.search);
TL.active = () => !(window.TownWorld && TownWorld.GFX && TownWorld.GFX.want === 'classic') && (Q.get('gfx') || '') !== 'classic';

/* ════════════════════ THE PLAN ════════════════════ */
// each river: waypoints [x, z, water level, half-width]; the water runs from the first point to the last
const RIVERS = [
  { name: 'Silver Gorge', pts: [[980, -700, 122, 6], [860, -735, 96, 7], [760, -760, 75, 8], [640, -785, 73.2, 9], [540, -805, 72, 9], [455, -818, 70.6, 10], [395, -820, 70.05, 12]] },
  { name: 'Silver River', pts: [[262, -834, 70, 12], [252, -837, 69.6, 11], [246, -839, 47, 11], [236, -842, 45.6, 12], [190, -850, 43, 13], [140, -832, 39, 14], [60, -802, 33, 15], [-20, -814, 21, 16], [-80, -810, 7, 17], [-104, -808, 0.9, 18], [-114, -808, 0.2, 20]], falls: [1, 2] },
  { name: 'Willow River', pts: [[950, 360, 150, 7], [830, 345, 118, 8], [720, 330, 100, 10], [620, 312, 94, 11], [535, 302, 89.4, 12], [478, 300, 88, 13], [470, 300, 87.6, 13], [462, 299, 58, 13], [452, 298, 56.6, 14], [420, 295, 51, 14], [380, 290, 37, 15], [330, 285, 25, 16], [250, 270, 20, 17], [120, 280, 16.5, 18], [20, 258, 12.5, 19], [-60, 250, 5.5, 20], [-104, 251, 0.9, 21], [-114, 251, 0.2, 22]], falls: [6, 7] },
];
const LAKE = { x: 330, z: -822, rx: 78, rz: 52, level: 70, depth: 7 };
// two big rounded hills that rise out of the existing slopes (well clear of the town and the railway)
const HILLS = [{ x: 330, z: 175, r: 120, h: 78 }, { x: 345, z: -430, r: 150, h: 96 }];

/* ── the rivers as fine polylines, bucketed on a grid so the ground can ask "how far is the water?" quickly ── */
const CELL = 40, GRID = new Map(); let SAMPLES = null;
function catmull(p0, p1, p2, p3, t) { const t2 = t * t, t3 = t2 * t; return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3); }
function buildSamples() {
  SAMPLES = RIVERS.map((rv, ri) => {
    const P = rv.pts, out = [];
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)];
      const L = Math.hypot(c[0] - b[0], c[1] - b[1]), n = Math.max(1, Math.ceil(L / 3)), fall = rv.falls && rv.falls[0] === i;
      for (let k = 0; k < n; k++) {
        const t = k / n, x = catmull(a[0], b[0], c[0], d[0], t), z = catmull(a[1], b[1], c[1], d[1], t);
        // the level eases between waypoints; over a fall it tips over the lip and drops hard
        const tl = fall ? Math.pow(t, 0.55) : smooth(0, 1, t), y = lerp(b[2], c[2], tl), w = lerp(b[3], c[3], t);
        out.push({ x, z, y, w, fall: fall ? 1 : 0 });
      }
    }
    const e = P[P.length - 1]; out.push({ x: e[0], z: e[1], y: e[2], w: e[3], fall: 0 });
    let s = 0; out.forEach((p, i) => { if (i) s += Math.hypot(p.x - out[i - 1].x, p.z - out[i - 1].z); p.s = s; });
    out.forEach((p, i) => { if (i < out.length - 1) { const q = out[i + 1], r = Math.max(p.w, q.w) + 70, x0 = Math.floor((Math.min(p.x, q.x) - r) / CELL), x1 = Math.floor((Math.max(p.x, q.x) + r) / CELL), z0 = Math.floor((Math.min(p.z, q.z) - r) / CELL), z1 = Math.floor((Math.max(p.z, q.z) + r) / CELL); for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) { const k = gx + ',' + gz; let l = GRID.get(k); if (!l) GRID.set(k, l = []); l.push(ri * 100000 + i); } } });
    return out;
  });
}
// the nearest river point: distance from the centre line, the water level and half-width there
const NR = { d: 1e9, y: 0, w: 0, fall: 0 };
function nearest(x, z) {
  if (!SAMPLES) buildSamples(); NR.d = 1e9; const l = GRID.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)); if (!l) return NR;
  for (let j = 0; j < l.length; j++) {
    const ri = (l[j] / 100000) | 0, i = l[j] % 100000, S = SAMPLES[ri], a = S[i], b = S[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz || 1, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / L2, 0, 1), px = a.x + dx * t, pz = a.z + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < NR.d) { NR.d = d; NR.x = px; NR.z = pz; NR.y = lerp(a.y, b.y, t); NR.w = lerp(a.w, b.w, t); NR.fall = a.fall; }
  }
  return NR;
}
function lakeR(x, z) { const dx = (x - LAKE.x) / LAKE.rx, dz = (z - LAKE.z) / LAKE.rz; return Math.sqrt(dx * dx + dz * dz); }

/* ── the ground hook: hills rise, then rivers and the lake cut their beds and raise their banks ── */
TL.shape = (x, z, h) => {
  for (let i = 0; i < HILLS.length; i++) { const H = HILLS[i], d = Math.hypot(x - H.x, z - H.z); if (d < H.r) { const t = 1 - d / H.r; h += H.h * t * t * (3 - 2 * t) * (0.86 + 0.14 * Math.cos(x * 0.031 + z * 0.023)); } }
  // the lake: a bowl with a flat shelf and a rim kept just above the water
  const lr = lakeR(x, z);
  if (lr < 1.9) {
    const bed = LAKE.level - LAKE.depth * (1 - smooth(0.55, 1.0, lr)) - 1.2, rim = LAKE.level + 0.8;
    if (lr < 1) h = Math.min(h, lerp(bed, LAKE.level - 1.2, smooth(0.8, 1, lr)));
    else { const k = smooth(1, 1.9, lr); h = lerp(Math.max(rim, Math.min(h, rim + (h - rim) * k)), h, k); }
  }
  const n = nearest(x, z);
  if (n.d < n.w + 75) {
    const w = n.w, bed = n.y - 2.6 - (n.fall ? 1.5 : 0);
    if (n.d < w) { const t = n.d / w; h = Math.min(h, lerp(bed, n.y - 0.9, t * t)); }
    else {
      // banks: a gentle rise out of the water that steepens into the hillside; never lower than the water itself
      const bank = n.y + 0.5 + (n.d - w) * 0.35, k = smooth(w, w + 70, n.d);
      const cut = Math.min(h, bank + (h - bank) * smooth(w + 6, w + 75, n.d)); h = lerp(Math.max(cut, n.y + 0.45), h, k * k);
    }
  }
  return h;
};
TL.river = (x, z) => { const n = nearest(x, z); return { d: n.d, y: n.y, w: n.w, x: n.x, z: n.z }; };   // the closest point of a river
TL.near = (x, z, m) => { if (!TL.active()) return false; const n = nearest(x, z); return n.d < n.w + m || lakeR(x, z) < 1 + m / LAKE.rz; };
TL.waterAt = (x, z) => { if (!TL.active()) return -Infinity; if (lakeR(x, z) < 1) return LAKE.level; const n = nearest(x, z); return n.d < n.w ? n.y : -Infinity; };
// finer terrain rows and columns round the water, so banks and falls stay crisp
TL.extraZ = () => { const o = []; for (let z = -900; z <= -748; z += 6) o.push(z); for (let z = 236; z <= 372; z += 6) o.push(z); return o; };
TL.extraX = () => { const o = []; for (let x = 228; x <= 270; x += 3) o.push(x); for (let x = 440; x <= 492; x += 3) o.push(x); for (let x = 270; x <= 420; x += 7) o.push(x); return o; };

/* ════════════════════ THE WATER ════════════════════ */
function waterMat() {
  const P = window.TownWorld && TownWorld.parts && TownWorld.parts.Paint;
  const m = new THREE.MeshStandardMaterial({ color: 0x173f49, roughness: 0.16, metalness: 0.0, transparent: true, opacity: 0.9, vertexColors: false });
  if (P && P.env) { m.envMap = P.env; m.envMapIntensity = 0.75; if (P.mats && P.mats.set) P.mats.set(m, m); }
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uT = TL.time;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFlow; varying vec3 vFlow; varying vec3 vWp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = aFlow;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uT; varying vec3 vFlow; varying vec3 vWp;
float wh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float wn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(wh(i), wh(i + vec2(1, 0)), f.x), mix(wh(i + vec2(0, 1)), wh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { // ripples carried along by the current: two layers of noise scrolling downstream
    vec2 fl = vFlow.xy; float sp = 0.6 + vFlow.z * 4.0;
    vec2 p = vWp.xz * 0.35 - fl * uT * sp, q = vWp.xz * 0.9 - fl * uT * sp * 1.7 + vec2(13.1, 7.7);
    float e = 0.15; vec2 g = vec2(wn(p + vec2(e, 0.0)) - wn(p - vec2(e, 0.0)), wn(p + vec2(0.0, e)) - wn(p - vec2(0.0, e))) + 0.5 * vec2(wn(q + vec2(e, 0.0)) - wn(q - vec2(e, 0.0)), wn(q + vec2(0.0, e)) - wn(q - vec2(0.0, e)));
    vec3 nW = normalize(vec3(-g.x * 0.35, 1.0, -g.y * 0.35));
    normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
  { // white water on the falls and rapids, a lighter shallow edge along the banks
    float foam = vFlow.z; float n1 = wn(vWp.xz * 1.3 - vFlow.xy * uT * 6.0) * wn(vWp.xz * 3.1 + vec2(uT * 0.7));
    float f = smoothstep(0.25, 0.9, foam * (0.65 + 0.7 * n1));
    float st = wn(vec2((vWp.x + vWp.z) * 0.9, vWp.y * 0.35 + uT * 4.5)) * 0.6 + wn(vec2((vWp.x - vWp.z) * 2.3, vWp.y * 0.8 + uT * 7.0)) * 0.4;
    vec3 white = mix(vec3(0.7, 0.79, 0.83), vec3(0.97, 0.98, 0.99), smoothstep(0.25, 0.75, st));
    diffuseColor.rgb = mix(diffuseColor.rgb, white, f); diffuseColor.a = mix(diffuseColor.a, 0.8 + 0.18 * st, f); }`);
  };
  m.customProgramCacheKey = () => 'land-water';
  return m;
}
TL.time = { value: 0 };
function riverMesh(S) {
  // a ribbon down the middle of the bed, a little wider than the channel so it meets the banks
  const P = [], N = [], F = [], I = [];
  for (let i = 0; i < S.length; i++) {
    const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], p = S[i];
    let tx = b.x - a.x, tz = b.z - a.z; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
    const nx = -tz, nz = tx, w = p.w + 1.6, dy = (b.y - a.y) / Math.max(0.5, Math.hypot(b.x - a.x, b.z - a.z));
    const foam = clamp(-dy * 2.2, 0, 1), across = 3;
    for (let k = 0; k <= across; k++) { const u = k / across * 2 - 1; P.push(p.x + nx * w * u, p.y + 0.02 - Math.abs(u) * 0.05, p.z + nz * w * u); N.push(0, 1, 0); F.push(tx, tz, Math.max(foam, Math.pow(Math.abs(u), 6) * 0.35)); }
  }
  const R = 4; for (let i = 0; i < S.length - 1; i++) for (let k = 0; k < R - 1; k++) { const a = i * R + k, b = a + 1, c = a + R, d = c + 1; I.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aFlow', new THREE.Float32BufferAttribute(F, 3)); g.setIndex(I); g.computeBoundingSphere();
  return g;
}
function lakeMesh() {
  const g = new THREE.CircleGeometry(1, 64); g.rotateX(-PI / 2); const p = g.attributes.position, F = [];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setXYZ(i, LAKE.x + x * (LAKE.rx + 1.5), LAKE.level + 0.02, LAKE.z + z * (LAKE.rz + 1.5)); F.push(-0.35, -0.1, Math.pow(Math.hypot(x, z), 8) * 0.3); }
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(F, 3)); g.computeBoundingSphere(); return g;
}
function glowTex() { const G = window.TownWorld && TownWorld.glow && TownWorld.glow(); if (G) return G; const [cv, g] = C.mkCanvas(64, 64), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return C.canvasTex(cv); }
function mist() {
  // spray at the foot of each fall: soft sprites drifting up and fading, over and over
  const spots = []; RIVERS.forEach((rv) => { if (!rv.falls) return; const b = rv.pts[rv.falls[1]]; spots.push([b[0] - 4, b[2], b[1], b[3]]); });
  const N = 90 * spots.length, P = new Float32Array(N * 3), seeds = []; for (let i = 0; i < N; i++) seeds.push([Math.random(), Math.random(), Math.random()]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 7, map: glowTex(), color: 0xeef6ff, transparent: true, opacity: 0.32, depthWrite: false })); pts.frustumCulled = false; C.scene.add(pts);
  return (t) => { for (let i = 0; i < N; i++) { const s = spots[Math.floor(i / 90)], sd = seeds[i], life = (t * 0.25 + sd[0]) % 1; P[i * 3] = s[0] + (sd[1] - 0.5) * s[3] * 1.6 - life * 6; P[i * 3 + 1] = s[1] + 0.5 + life * 9; P[i * 3 + 2] = s[2] + (sd[2] - 0.5) * s[3] * 1.8; } g.attributes.position.needsUpdate = true; };
}
/* ── stone arch bridges where the old footpaths cross ── */
function bridges() {
  const parts = [], sites = [{ ri: 1, s: 0.62 }, { ri: 2, s: 0.74 }, { ri: 2, s: 0.47 }];
  const stone = new THREE.MeshStandardMaterial({ color: 0x9c9588, roughness: 0.92 }), geos = [];
  sites.forEach(({ ri, s }) => {
    const S = SAMPLES[ri], i = Math.floor(s * (S.length - 2)), a = S[i], b = S[i + 1], ang = Math.atan2(b.x - a.x, b.z - a.z), span = a.w * 2 + 8, top = a.y + Math.max(4, a.w * 0.45);
    // an arch barrel built from a half-ring, with spandrel walls and a parapet each side
    const g = new THREE.Group(); g.position.set(a.x, 0, a.z); g.rotation.y = ang;
    const shape = new THREE.Shape(), R = span / 2, base = a.y - 3, rise = top - base - 1.4; shape.moveTo(-R - 4, base); shape.lineTo(-R, base); shape.absellipse(0, base, R, rise, PI, 0, true, 0); shape.lineTo(R + 4, base); shape.lineTo(R + 4, top + 0.8); shape.lineTo(-R - 4, top + 0.8); shape.closePath();
    const eg = new THREE.ExtrudeGeometry(shape, { depth: 4.2, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.15, bevelSegments: 2, curveSegments: 24 }); eg.translate(0, 0, -2.1);
    const m = new THREE.Mesh(eg, stone); g.add(m);
    [-1, 1].forEach((sd) => { const pg = new THREE.BoxGeometry(span + 8, 0.9, 0.45); const pm = new THREE.Mesh(pg, stone); pm.position.set(0, top + 1.25, sd * 1.9); g.add(pm); });
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); C.scene.add(g); geos.push(g);
  });
  return geos;
}

/* ════════════════════ INIT ════════════════════ */
TL.init = async function (api) {
  C = api; THREE = api.THREE;
  if (!TL.active() || !window.TownWorld || !TownWorld.terrainH) return;
  if (!SAMPLES) buildSamples();
  const mat = waterMat();
  SAMPLES.forEach((S) => { const m = new THREE.Mesh(riverMesh(S), mat); m.receiveShadow = true; m.renderOrder = 1; C.scene.add(m); });
  const lk = new THREE.Mesh(lakeMesh(), mat); lk.renderOrder = 1; C.scene.add(lk);
  let mistStep = null; try { mistStep = mist(); } catch (e) { console.warn('[land] mist', e); }
  try { bridges(); } catch (e) { console.warn('[land] bridges', e); }
  C.frameHooks.push((dt) => { TL.time.value += Math.min(dt, 0.1); if (mistStep) mistStep(TL.time.value); });
  // places to go: a lookout over the falls (you can only reach it flying, so it sits in the hero and flight menus' reach)
  TL.spots = { falls: [236, -842], willowFalls: [462, 299], lake: [LAKE.x, LAKE.z] };
  window.__land = TL;
};
})();
