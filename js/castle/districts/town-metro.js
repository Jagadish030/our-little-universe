/* ═══════════════════════════════════════════════════════════════════════════
   town-metro.js — Metro City and Seaside International Airport (a plug-in, like town-world.js)

   · Metro City: a downtown of glass skyscrapers just north of the town, up the
     avenue through a new gate in the town wall. Streets, traffic, parks, a
     supertall spire and a twisting tower — and plenty to swing from.
   · Seaside International: an airport on reclaimed land in the bay, joined to
     the city by a cable-stayed bridge. Airliners, a turboprop, a business jet,
     a light aircraft and a helicopter come and go on a real schedule: push back,
     taxi, take off, fly a loop of the coast and mountains, land and park.
     Board a flight as a passenger, or take the Skyhawk or the helicopter up yourself.
   Everything here only adds, and only when the 3D world is switched on.
   ═══════════════════════════════════════════════════════════════════════════ */
(() => {
'use strict';
const TM = window.TownMetro = {};
let C = null, THREE = null;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const PI = Math.PI;
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
let seed = 1;
const R = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const RR = (a, b) => a + R() * (b - a);
const RP = (a) => a[Math.floor(R() * a.length)];
const Q = new URLSearchParams(location.search);
TM.active = () => !(window.TownWorld && TownWorld.GFX && TownWorld.GFX.want === 'classic') && (Q.get('gfx') || '') !== 'classic';

/* ════════════════════ THE PLAN (known before the 3D world builds its hills) ════════════════════ */
const CITY = { x0: -100, x1: 106, z0: -522, z1: -214 };
const ISLAND = { x0: -770, x1: -360, z0: -1160, z1: -40, deck: 1.2 };
const BRIDGE = { z: -451, x0: -100, x1: -360, w: 16, clear: 14 };
TM.CITY = CITY; TM.ISLAND = ISLAND;
// the hills give way to the city (a flat site with a gentle green bank round it); the east edge stays clear of the railway cutting
// along the top of North Street the hillside stands back behind a footpath and a stone retaining wall
// the North District beyond North Street: the arena, the hospital, Market Square and Central Park (built by town-places.js)
const ND = { x0: -100, x1: 106, z0: -740, z1: -522 }; TM.ND = ND;
const NWALL = { z: ND.z0 - 7.7, top: 3.8, x0: CITY.x0 - 2, x1: CITY.x1 + 2 }; TM.NWALL = NWALL;
const SITE = { x0: CITY.x0, x1: CITY.x1, z0: ND.z0, z1: CITY.z1 };   // everything flat: the city and the district
TM.flat = (x, z, h) => {
  const dx = Math.max(SITE.x0 - x, x - SITE.x1, 0), dz = Math.max(SITE.z0 - z, z - SITE.z1, 0);
  let g;   // never raise the ground (the railway cutting and the town floor stay where they are), only bring hills down
  if (x > CITY.x1 + 2 && z < -228 && z > NWALL.z) { const d = Math.hypot(Math.max(x - CITY.x1, 0), dz); g = Math.min(h, lerp(-0.05, h, smooth(0, 9, d))); }
  else { const d = Math.hypot(dx, dz); g = d > 60 ? h : Math.min(h, lerp(-0.05, h, smooth(0, 60, d))); }
  if (z < ND.z0 && x > NWALL.x0 - 12 && x < NWALL.x1 + 12) {
    const band = z > NWALL.z ? -0.05 : Math.max(NWALL.top, lerp(NWALL.top, h, smooth(0, 55, NWALL.z - z)));
    g = lerp(band, g, smooth(0, 12, Math.max(NWALL.x0 - x, x - NWALL.x1, 0)));
  }
  return g;
};
TM.near = (x, z, r) => x > SITE.x0 - r - 4 && x < SITE.x1 + r + 4 && z > NWALL.z - r - 4 && z < SITE.z1 + r + 4;
// walking height on the bridge and the airport island (the castle adds this to the ground)
function deckY(x, z) {
  if (x <= ISLAND.x1 + 0.5 && x >= ISLAND.x0 && z >= ISLAND.z0 && z <= ISLAND.z1) return ISLAND.deck;
  if (Math.abs(z - BRIDGE.z) < BRIDGE.w / 2 + 0.6 && x < BRIDGE.x0 + 0.5 && x > ISLAND.x1 - 0.5) return bridgeY(x);
  return 0;
}
function bridgeY(x) {   // a gentle arch over the water: ramps at each end, 14 m clear in the middle
  const L = BRIDGE.x0 - ISLAND.x1, t = clamp((BRIDGE.x0 - x) / L, 0, 1), up = smooth(0, 0.3, t) * (1 - smooth(0.7, 1, t));
  return lerp(lerp(0.15, ISLAND.deck, t), BRIDGE.clear, up) + Math.sin(t * PI) * 1.2 * up;
}
TM.deckY = deckY;
TM.extraZ = () => { const o = [NWALL.z + 0.25, NWALL.z - 0.3, NWALL.z - 3]; for (let z = ND.z0 - 66; z < CITY.z1; z += 7) o.push(z); return o; };   // finer terrain rows over the city site
(function hookGround() {   // TownRail already lends the castle a ground-height function: add ours to it
  const tryHook = () => {
    if (!window.TownRail || !TownRail.groundY || TownRail.groundY.__metro) return !!(window.TownRail && TownRail.groundY && TownRail.groundY.__metro);
    const og = TownRail.groundY; const f = (x, z) => Math.max(og(x, z), TM.active() ? deckY(x, z) : 0); f.__metro = true; TownRail.groundY = f; return true;
  };
  if (!tryHook()) { const iv = setInterval(() => { if (tryHook()) clearInterval(iv); }, 200); setTimeout(() => clearInterval(iv), 60000); }
})();

/* ════════════════════ GEOMETRY HELPERS ════════════════════ */
function roundRect(w, d, r, seg) {   // a rounded rectangle footprint, centred, counter-clockwise
  r = Math.min(r, w / 2 - 0.01, d / 2 - 0.01); seg = seg || 4; const pts = [];
  const corner = (cx, cz, a0) => { for (let i = 0; i <= seg; i++) { const a = a0 + (i / seg) * PI / 2; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); } };
  if (r <= 0.02) return [[w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2], [-w / 2, -d / 2]];
  corner(w / 2 - r, -d / 2 + r, -PI / 2); corner(w / 2 - r, d / 2 - r, 0); corner(-w / 2 + r, d / 2 - r, PI / 2); corner(-w / 2 + r, -d / 2 + r, PI);
  return pts;
}
function ellipsePts(rx, rz, n) { const p = []; for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2; p.push([Math.cos(a) * rx, Math.sin(a) * rz]); } return p; }
function chamfer(w, d, c) { return [[w / 2, -d / 2 + c], [w / 2, d / 2 - c], [w / 2 - c, d / 2], [-w / 2 + c, d / 2], [-w / 2, d / 2 - c], [-w / 2, -d / 2 + c], [-w / 2 + c, -d / 2], [w / 2 - c, -d / 2]]; }
const xform = (pts, cx, cz, rot) => { const c = Math.cos(rot || 0), s = Math.sin(rot || 0); return pts.map(([x, z]) => [cx + c * x - s * z, cz + s * x + c * z]); };
function signedArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const [x1, z1] = p[i], [x2, z2] = p[(i + 1) % p.length]; a += x1 * z2 - x2 * z1; } return a / 2; }

// a growing buffer of triangles with per-vertex colour and two facade attributes
class Builder {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.s = []; this.k = []; }
  tri(a, b, c, uva, uvb, uvc, col, style, seedV) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    this.p.push(...a, ...b, ...c); this.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz); this.uv.push(...uva, ...uvb, ...uvc);
    for (let i = 0; i < 3; i++) { this.c.push(col[0], col[1], col[2]); this.s.push(style); this.k.push(seedV); }
  }
  quad(a, b, c, d, ua, ub, uc, ud, col, style, sd) { this.tri(a, b, c, ua, ub, uc, col, style, sd); this.tri(a, c, d, ua, uc, ud, col, style, sd); }
  // vertical walls round a footprint from y0 to y1; u runs along the perimeter in metres, v is height in metres
  walls(pts, y0, y1, col, style, sd, smoothN) {
    if (signedArea(pts) < 0) pts = pts.slice().reverse();
    let u = 0; const n = pts.length;
    for (let i = 0; i < n; i++) {
      const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % n], L = Math.hypot(x2 - x1, z2 - z1);
      this.quad([x1, y0, z1], [x1, y1, z1], [x2, y1, z2], [x2, y0, z2], [u, y0], [u, y1], [u + L, y1], [u + L, y0], col, style, sd);
      u += L;
    }
  }
  cap(pts, y, col, style, sd, down) {
    if (signedArea(pts) < 0) pts = pts.slice().reverse();
    const v2 = pts.map(([x, z]) => new THREE.Vector2(x, z)), tris = THREE.ShapeUtils.triangulateShape(v2, []);
    tris.forEach(([a, b, c]) => { let A = [pts[a][0], y, pts[a][1]], B = [pts[b][0], y, pts[b][1]], Cc = [pts[c][0], y, pts[c][1]];
      const ny = (B[2] - A[2]) * (Cc[0] - A[0]) - (B[0] - A[0]) * (Cc[2] - A[2]); if ((ny < 0) !== !!down) { const t2 = B; B = Cc; Cc = t2; }
      this.tri(A, B, Cc, [A[0], A[2]], [B[0], B[2]], [Cc[0], Cc[2]], col, style, sd); });
  }
  box(cx, y0, cz, w, h, d, col, style, sd, rot) { const pts = xform(roundRect(w, d, 0), cx, cz, rot); this.walls(pts, y0, y0 + h, col, style, sd); this.cap(pts, y0 + h, col, style, sd); }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aStyle', new THREE.Float32BufferAttribute(this.s, 1)); g.setAttribute('aSeed', new THREE.Float32BufferAttribute(this.k, 1));
    g.computeBoundingSphere(); return g;
  }
}
function mergeParts(parts) {   // [geometry, colour, x, y, z, rx, ry, rz, sx, sy, sz] → one vertex-coloured geometry
  const M = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), out = [];
  let n = 0; parts.forEach((pt) => { const g = pt[0].index ? pt[0].toNonIndexed() : pt[0].clone(); if (!g.attributes.normal) g.computeVertexNormals(); M.compose(p.set(pt[2] || 0, pt[3] || 0, pt[4] || 0), q.setFromEuler(e.set(pt[5] || 0, pt[6] || 0, pt[7] || 0)), s.set(pt[8] || 1, pt[9] || pt[8] || 1, pt[10] || pt[8] || 1)); g.applyMatrix4(M); out.push([g, pt[1]]); n += g.attributes.position.count; });
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), Cc = new Float32Array(n * 3), col = new THREE.Color(); let o = 0;
  out.forEach(([g, c]) => { col.set(c == null ? 0xffffff : c); const pa = g.attributes.position.array, na = g.attributes.normal.array; P.set(pa, o * 3); N.set(na, o * 3); for (let i = 0; i < pa.length / 3; i++) { Cc[(o + i) * 3] = col.r; Cc[(o + i) * 3 + 1] = col.g; Cc[(o + i) * 3 + 2] = col.b; } o += pa.length / 3; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(Cc, 3)); g.computeBoundingSphere(); return g;
}
const paint = () => { const P = window.TownWorld && TownWorld.parts && TownWorld.parts.Paint; return P && P.mats && P.env ? P : null; };
function envMat(m) { const P = paint(); if (P) { P.mats.set(m, m); m.envMap = P.env; m.envMapIntensity = 1; } return m; }
const LOGV = '#include <common>\n#include <logdepthbuf_pars_vertex>\n', LOGVM = '\n#include <logdepthbuf_vertex>\n', LOGF = '#include <logdepthbuf_pars_fragment>\n', LOGFM = '\n#include <logdepthbuf_fragment>\n';
const NIGHT = { value: 0 };
const carPaint = (m) => (window.TownCraft && TownCraft.paint ? TownCraft.paint(m) : m);

/* ── the facade material: glass curtain walls, punched stone, ribbon windows, roofs and shopfronts, all from one shader ── */
// styles: 0 glass curtain wall · 1 stone with punched windows · 2 ribbon windows · 3 roof / plain · 4 shopfront lobby · 5 dark glass crown · 6 brick
function facadeMat() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.6 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = NIGHT; const names = window.TownCraft && TownCraft.shopNames ? TownCraft.shopNames() : null; if (names) sh.uniforms.uNames = { value: names };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aStyle; attribute float aSeed; varying float vStyle; varying float vSeed; varying vec2 vFU; varying vec3 vWP; varying vec3 vWNf;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvFU = uv; vStyle = aStyle; vSeed = aSeed; vWNf = mat3(modelMatrix) * normal;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
${names ? '#define SHOPNAMES\nuniform sampler2D uNames;' : ''}
uniform float uNight; varying float vStyle; varying float vSeed; varying vec2 vFU; varying vec3 vWP;
varying vec3 vWNf;
float fh1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float fbx(float a, float b, float x, float w){ w = max(w * 0.75, 1e-5); return clamp((x - a) / w * 0.5 + 0.5, 0.0, 1.0) * (1.0 - clamp((x - b) / w * 0.5 + 0.5, 0.0, 1.0)); }`)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `vec4 diffuseColor = vec4( diffuse, opacity );
  float FR = -1.0, FM = -1.0; vec3 FE = vec3(0.0);
  vec3 tint = vColor; int st = int(vStyle + 0.5);
  float fw = 0.0;
  vec2 aa = max(fwidth(vFU), vec2(1e-4)); vec3 vd = vWP - cameraPosition; vec3 wn = normalize(vWNf), wt = vec3(-wn.z, 0.0, wn.x); vec3 rl = vec3(dot(vd, wt), vd.y, max(-dot(vd, wn), 0.001)); float dist = length(vd), fres = pow(1.0 - clamp(rl.z / dist, 0.0, 1.0), 3.0);
  if (st == 0 || st == 5) {          // glass curtain wall: slim fins every 1.5 m, a spandrel at each floor, every pane tilted a hair
    vec2 sz = vec2(1.5, 3.8), q = vFU / sz, f = fract(q), cell = floor(q), w = aa / sz;
    float mull = 1.0 - fbx(0.035, 0.965, f.x, w.x), span = 1.0 - fbx(0.2, 0.975, f.y, w.y), glass = (1.0 - mull) * (1.0 - span);
    float rnd = fh1(cell + vSeed * 13.1), big = fh1(floor(cell / vec2(4.0, 3.0)) + vSeed);
    vec3 gcol = tint * (0.55 + 0.16 * rnd + 0.12 * big) + vec3(0.06, 0.075, 0.09);
    float blind = step(0.72, fh1(cell * 1.7 + vSeed)) * step(0.45 + 0.4 * fh1(cell + 5.0), f.y);
    gcol = mix(gcol, gcol * 0.6 + vec3(0.24, 0.24, 0.23), blind * 0.45);
    vec3 frame = tint * 0.42 + vec3(0.2, 0.21, 0.22), spand = tint * 0.4 + vec3(0.05, 0.06, 0.07);
    diffuseColor.rgb = mix(mix(spand, frame, mull * 0.8), gcol, glass);
    FR = mix(0.32, 0.04 + 0.05 * rnd, glass); FM = mix(0.55, 0.9, glass);
    float lit = step(0.6, fh1(cell * vec2(0.7, 1.0) + vSeed)) * step(4.5, vFU.y) * (st == 0 ? 1.0 : 0.3); float ceilL = smoothstep(0.55, 0.95, f.y);
    FE = glass * (lit * uNight * mix(vec3(1.0, 0.76, 0.46), vec3(0.86, 0.92, 1.0), step(0.7, fh1(cell.yy + vSeed))) * (0.28 + 0.4 * fh1(cell + 3.3) + 0.35 * ceilL) + vec3(0.03, 0.05, 0.08) * uNight);
  } else if (st == 1 || st == 6) {   // stone or brick, with framed windows set back into the wall
    vec2 sz = vec2(st == 6 ? 2.6 : 3.0, 3.6), q = vFU / sz, f = fract(q), cell = floor(q), w = aa / sz; float up = step(4.5, vFU.y);
    vec2 par = rl.xy / rl.z * 0.16 / sz;                                          // the reveal: looking at an angle you see the side of the opening
    float hole = fbx(0.22, 0.78, f.x, w.x) * fbx(0.25, 0.85, f.y, w.y) * up;
    vec2 g = f + clamp(par, vec2(-0.12), vec2(0.12)); float inn = fbx(0.22, 0.78, g.x, w.x) * fbx(0.25, 0.85, g.y, w.y) * hole;
    float fr = 1.0 - fbx(0.24, 0.76, g.x, w.x) * fbx(0.27, 0.83, g.y, w.y) * (1.0 - fbx(0.49, 0.51, g.x, w.x)) * (1.0 - fbx(0.62, 0.635, g.y, w.y));
    float sill = fbx(0.19, 0.81, f.x, w.x) * fbx(0.205, 0.25, f.y, w.y) * up, head = fbx(0.2, 0.8, f.x, w.x) * fbx(0.85, 0.9, f.y, w.y) * up;
    float grime = fh1(floor(vFU * vec2(1.3, 0.7))) * 0.05; vec3 wall = tint * (0.93 + 0.05 * fh1(floor(vFU * vec2(4.0, 6.0))) - grime);
    if (st == 6) { vec2 b = vFU / vec2(0.24, 0.075); b.x += step(1.0, mod(floor(b.y), 2.0)) * 0.5; vec2 bf = fract(b); float near = clamp(1.4 - aa.y * 14.0, 0.0, 1.0); wall *= mix(1.0, mix(0.74, 1.04, step(0.06, bf.x) * step(0.14, bf.y)) * (0.88 + 0.24 * fh1(floor(b))), near); wall *= 0.97; }
    else { vec2 b = vFU / vec2(1.5, 0.9); b.x += step(1.0, mod(floor(b.y), 2.0)) * 0.5; vec2 bf = fract(b), bw = aa / vec2(1.5, 0.9); wall *= mix(0.86, 1.0, fbx(0.012, 0.988, bf.x, bw.x) * fbx(0.02, 0.98, bf.y, bw.y)) * (0.96 + 0.08 * fh1(floor(b) + 2.0)); }
    float strc = fbx(0.0, 0.055, f.y, w.y) * up; wall *= 1.0 + 0.1 * strc; wall *= 1.0 - 0.16 * smoothstep(0.06, 0.0, abs(f.y - 0.075)) * up;
    float h = fh1(cell + vSeed * 3.0), curt = step(0.45, h) * max(step(abs(g.x - 0.5), 0.26) * step(0.17 + 0.05 * h, abs(g.x - 0.5)), step(0.82, h) * step(0.83 - (h - 0.82) * 2.2, g.y));
    vec3 pane = mix(vec3(0.17, 0.21, 0.25), vec3(0.42, 0.47, 0.52), smoothstep(0.25, 0.85, g.y) * 0.6 + 0.25 * fh1(cell + 8.0)); pane = mix(pane, vec3(0.62, 0.59, 0.53), curt * 0.7);
    vec3 fc = fh1(vec2(vSeed, 4.0)) > 0.5 ? vec3(0.78, 0.77, 0.74) : vec3(0.16, 0.18, 0.2);
    vec3 op = mix(wall * 0.5, mix(pane, fc, fr), inn);
    diffuseColor.rgb = mix(wall, op, hole); diffuseColor.rgb = mix(diffuseColor.rgb, wall * 1.14 + 0.02, max(sill, head * 0.6)); diffuseColor.rgb *= 1.0 - 0.28 * hole * inn * smoothstep(0.72, 0.85, f.y);
    float gl = inn * (1.0 - fr); FR = mix(0.88, 0.07, gl); FM = mix(0.0, 0.78 * (1.0 - curt * 0.7), gl);
    float lit = step(0.5, fh1(cell + vSeed * 7.0)); FE = gl * lit * uNight * mix(vec3(1.0, 0.74, 0.42), vec3(1.0, 0.88, 0.68), h) * (0.5 + 0.3 * h) * (1.0 - 0.35 * curt);
  } else if (st == 2) {              // ribbon windows: bands of glass between concrete
    vec2 sz = vec2(1.8, 3.6), q = vFU / sz, f = fract(q), cell = floor(q), w = aa / sz; float up = step(4.5, vFU.y);
    vec2 g = f + clamp(rl.xy / rl.z * 0.14 / sz, vec2(-0.1), vec2(0.1));
    float band = fbx(0.36, 0.92, f.y, w.y) * up, inn = fbx(0.36, 0.92, g.y, w.y) * band, mull = 1.0 - fbx(0.025, 0.975, g.x, w.x) * fbx(0.39, 0.9, g.y, w.y), glass = inn * (1.0 - mull);
    float h = fh1(cell + vSeed), bl = step(0.55, h) * step(0.92 - (h - 0.55) * 0.9, g.y);
    vec3 conc = tint * (0.93 + 0.06 * fh1(floor(vFU * vec2(0.55, 1.1)))) * mix(0.9, 1.0, fbx(0.01, 0.99, fract(vFU.x / 3.6), aa.x / 3.6));
    vec3 pane = mix(tint * 0.3 + vec3(0.12, 0.16, 0.2), vec3(0.6, 0.6, 0.57), bl * 0.6);
    diffuseColor.rgb = mix(conc, mix(conc * 0.5, mix(pane, vec3(0.2, 0.21, 0.22), mull), inn), band);
    FR = mix(0.8, 0.06, glass); FM = mix(0.02, 0.85 * (1.0 - bl * 0.6), glass);
    float lit = step(0.55, fh1(vec2(floor(q.x / 3.0), cell.y) + vSeed)); FE = glass * lit * uNight * vec3(0.95, 0.9, 0.78) * (0.42 + 0.3 * smoothstep(0.6, 0.9, g.y));
  } else if (st == 4) {              // shopfront: you can see into a room behind the glass
    vec2 sz = vec2(4.0, 5.2), q = vFU / sz, f = fract(q), cell = floor(q), w = aa / sz; float id = fh1(cell + vSeed);
    float glass = fbx(0.045, 0.955, f.x, w.x) * fbx(0.09, 0.7, f.y, w.y), door = step(0.62, fh1(cell + vSeed + 4.0)); glass *= 1.0 - fbx(0.655, 0.67, f.x, w.x) * door; glass *= 1.0 - fbx(0.5, 0.512, f.y, w.y) * 0.8;
    vec3 p0 = vec3(f.x * 4.0, f.y * 5.2, 0.0), inv = 1.0 / (rl + vec3(1e-4)); vec3 lo = vec3(0.0, 0.42, 0.0), hi = vec3(4.0, 3.7, 5.0);
    vec3 tb = max((lo - p0) * inv, (hi - p0) * inv); float tt = min(tb.x, min(tb.y, tb.z)); vec3 hp = p0 + rl * max(tt, 0.0);
    vec3 warm = mix(vec3(0.92, 0.72, 0.48), vec3(0.8, 0.86, 0.92), step(0.55, id)), room;
    if (tt == tb.y) room = rl.y > 0.0 ? warm * (0.75 + 0.6 * step(0.4, fract(hp.x)) * step(fract(hp.x), 0.6) * step(0.3, fract(hp.z * 0.7))) : mix(vec3(0.42, 0.3, 0.2), vec3(0.55), step(0.5, id)) * (0.8 + 0.12 * step(0.5, fract(hp.x * 2.0)));
    else { float u = tt == tb.z ? hp.x : hp.z, sh = fract(hp.y / 0.62), it = floor(u * 4.5), good = step(0.06, sh) * step(sh, 0.32 + 0.5 * fh1(vec2(it, floor(hp.y / 0.62)) + id)) * step(hp.y, 2.7); float r3 = fh1(vec2(it, floor(hp.y / 0.62) + 3.0) + id); vec3 gc = mix(vec3(0.62, 0.56, 0.46), 0.5 + 0.34 * cos(6.283 * (floor(r3 * 5.0) / 5.0 + id + vec3(0.0, 0.33, 0.67))), 0.55) * (0.7 + 0.4 * r3); float shop = step(0.3, fract(id * 7.3)); room = mix(warm * 0.66, gc * 0.8, good * 0.9 * shop); room *= 1.0 - 0.35 * step(sh, 0.06) * step(hp.y, 2.8) * shop; room = mix(room, mix(warm * vec3(0.5, 0.36, 0.26), warm * 0.75, smoothstep(0.9, 1.0, hp.y)), 1.0 - shop); }
    room *= mix(1.0, 0.45, clamp(hp.z / 5.0, 0.0, 1.0));
    float fas = fbx(0.735, 0.955, f.y, w.y) * fbx(0.02, 0.98, f.x, w.x); vec3 fcol = mix(vec3(0.12, 0.13, 0.15), 0.27 + 0.17 * cos(6.283 * (id * 1.7 + vec3(0.0, 0.3, 0.62))), step(0.35, fract(id * 3.7)) * 0.75);
    float lt = fas * fbx(0.8, 0.89, f.y, w.y) * fbx(0.2, 0.8, f.x, w.x), gx = f.x * 4.0 / 0.24; lt *= step(0.28, fract(gx)) * step(0.12, fh1(vec2(floor(gx), id))) * (1.0 - 0.75 * step(0.42, abs(fract(gx) - 0.64) * 2.2) * step(fract((f.y - 0.8) / 0.09 * 1.5 + 0.2), 0.45));
    float legible = clamp(1.6 - aa.x * 14.0, 0.0, 1.0);
    #ifdef SHOPNAMES
    { vec2 nq = vec2((f.x - 0.09) / 0.82, (f.y - 0.755) / 0.158); vec3 ud = dFdx(vWP) * dFdx(vFU.x) + dFdy(vWP) * dFdy(vFU.x); if (dot(ud, vec3(wn.z, 0.0, -wn.x)) < 0.0) nq.x = 1.0 - nq.x; float k = floor(id * 31.99); vec2 nu = (vec2(mod(k, 4.0), 7.0 - floor(k / 4.0)) + clamp(nq, 0.004, 0.996)) / vec2(4.0, 8.0); float in01 = step(0.0, nq.x) * step(nq.x, 1.0) * step(0.0, nq.y) * step(nq.y, 1.0);
      #if __VERSION__ >= 300
      lt = textureLod(uNames, nu, clamp(log2(max(aa.x * 156.0, 1.0)), 0.0, 4.0)).r * in01;
      #else
      lt = texture2D(uNames, nu).r * in01;
      #endif
      legible = 1.0; }
    #endif
    vec3 fr4 = tint * 0.45 + 0.05; diffuseColor.rgb = mix(fr4, vec3(0.1, 0.12, 0.14), glass); diffuseColor.rgb = mix(diffuseColor.rgb, fcol, fas); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93, 0.91, 0.85), lt * mix(0.35, 1.0, legible));
    FR = mix(0.5, 0.05, glass); FM = mix(0.1, 0.55, glass);
    FE = glass * room * (0.42 + 0.42 * uNight) * (1.0 - fres * 0.8) + lt * vec3(1.0, 0.92, 0.78) * 0.75 * uNight + fas * fcol * 0.25 * uNight;
  } else {                           // roofs, parapets and plant: weathered concrete and gravel
    float n = fh1(floor(vWP.xz * 1.5)) * 0.08 + fh1(floor(vWP.xz * 7.0)) * 0.05;
    diffuseColor.rgb = tint * (0.9 + n); FR = 0.9; FM = 0.0;
  }`)
      .replace('#include <color_fragment>', '')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += FE;')
      .replace('#include <lights_physical_fragment>', 'if (FR >= 0.0) roughnessFactor = FR; if (FM >= 0.0) metalnessFactor = FM;\n#include <lights_physical_fragment>');
  };
  m.customProgramCacheKey = () => 'metro-facade';
  return envMat(m);
}

/* ════════════════════ METRO CITY ════════════════════ */
// wide streets: two traffic lanes and a parking lane each side; Metro Avenue is a boulevard with a planted median
const AV = -10, HARB = -459, STAD = -626;
const STREETS_X = [[-10, 10, 'Metro Avenue'], [-80, -64, 'West Street'], [64, 80, 'East Street']];
const STREETS_Z = [[-234, -218, 'Front Street'], [-308, -292, 'Second Street'], [-383, -367, 'Third Street'], [-459, -443, 'Harbour Road'], [-524, -508, 'North Street'], [-626, -610, 'Stadium Road']];
const BLOCKS_X = [[-100, -80], [-64, -10], [10, 64], [80, 106]], BLOCKS_Z = [[-292, -234], [-367, -308], [-443, -383], [-508, -459]];
const XRANGE = (a) => [STAD, CITY.z1 + (a === AV ? 28 : 0)];                 // how far each north-south street runs
const ZRANGE = (a) => [a === HARB ? BRIDGE.x0 - 6 : CITY.x0, CITY.x1];       // and each east-west street
const LANE = (w) => (w > 18 ? 4.2 : 2.8);                                   // keep-right lane offset from the centre line
// the bus stops (town-life.js runs the buses; the parking bays leave room for them)
const STOPS = [
  { id: 'town', name: 'Castle Town', x: -36, z: -222.4, sx: -36, sz: -216.6, ry: Math.PI },
  { id: 'square', name: 'Metro Square', x: 6.6, z: -336, sx: 11.6, sz: -336, ry: -Math.PI / 2 },
  { id: 'air', name: 'Seaside International', x: -378, z: -610, sx: -380.9, sz: -610, ry: Math.PI / 2, pole: true },
  { id: 'arena', name: 'Arena & Hospital', x: 75.2, z: -592, sx: 81.6, sz: -592, ry: -Math.PI / 2 },
  { id: 'market', name: 'Market Square', x: -75.2, z: -566, sx: -81.6, sz: -566, ry: Math.PI / 2 },
  { id: 'third', name: 'Third Street', x: -75.2, z: -400, sx: -81.6, sz: -400, ry: Math.PI / 2 },
];
TM.STOPS = STOPS; TM.LANE = LANE;
// tram platforms take a few parking bays on Metro Avenue (town-lines.js runs the trams)
const TRAMS = [[-1, -200], [1, -268], [-1, -268], [1, -354], [-1, -334], [1, -412], [-1, -412], [1, -484], [-1, -484], [1, -592]];
TM.wetMats = []; TM.BAYS = []; TM.obstacles = []; TM.yieldAt = null;
const SW = 3.2;   // sidewalk width
const TOWERS = [], SOLIDS = [];
// the height of whatever is built at a spot (balloons and the map use it)
TM.roofAt = (x, z) => { let h = 0; for (const b of SOLIDS) if (x > b.x1 && x < b.x2 && z > b.z1 && z < b.z2 && b.top > h) h = b.top; for (const b of TOWERS) if (x > b.x1 && x < b.x2 && z > b.z1 && z < b.z2 && b.top > h) h = b.top; return h; };
const COL = {
  glass: [[0.32, 0.46, 0.58], [0.25, 0.38, 0.42], [0.4, 0.45, 0.5], [0.42, 0.36, 0.28], [0.22, 0.3, 0.42], [0.5, 0.55, 0.58], [0.3, 0.42, 0.36]],
  stone: [[0.78, 0.74, 0.66], [0.66, 0.62, 0.56], [0.82, 0.8, 0.76], [0.58, 0.55, 0.52], [0.72, 0.66, 0.58]],
  brick: [[0.55, 0.3, 0.24], [0.62, 0.38, 0.3], [0.48, 0.27, 0.22]],
  concrete: [[0.72, 0.72, 0.7], [0.62, 0.63, 0.62], [0.8, 0.79, 0.75]],
  roof: [[0.5, 0.5, 0.49], [0.42, 0.42, 0.42], [0.56, 0.55, 0.52]],
};
// one tower: a podium, one to three shafts stepping back, and a crown
function tower(B, o) {
  const sd = R() * 100, cx = o.x, cz = o.z, rot = o.rot || 0, glassC = o.glass || RP(COL.glass), podC = o.pod || RP(COL.stone), roofC = RP(COL.roof);
  const boxes = [];
  const add = (pts, y0, y1, col, style) => { B.walls(pts, y0, y1, col, style, sd); let x1 = 1e9, x2 = -1e9, z1 = 1e9, z2 = -1e9; pts.forEach(([x, z]) => { x1 = Math.min(x1, x); x2 = Math.max(x2, x); z1 = Math.min(z1, z); z2 = Math.max(z2, z); }); boxes.push({ x1, x2, z1, z2, top: y1 }); return pts; };
  // podium: shops at street level
  let y = 0;
  if (o.podium) { const pp = xform(roundRect(o.podium[0], o.podium[1], o.podium[2] || 0.6, 3), cx, cz, rot); add(pp, 0, 5.2, podC, 4); add(pp, 5.2, o.podium[3], podC, o.podStyle == null ? 1 : o.podStyle); B.cap(pp, o.podium[3], roofC, 3, sd); parapet(B, pp, o.podium[3], podC, sd); y = o.podium[3]; }
  // shafts
  o.shafts.forEach((s, i) => {
    let pts = s.pts || (s.shape === 'round' ? ellipsePts(s.w / 2, s.d / 2, 28) : s.shape === 'chamfer' ? chamfer(s.w, s.d, s.c || 3) : roundRect(s.w, s.d, s.r || 0.5, 5));
    pts = xform(pts, cx + (s.ox || 0), cz + (s.oz || 0), rot + (s.rot || 0));
    const y0 = i === 0 && !o.podium ? 0 : y, y1 = s.h;
    if (i === 0 && !o.podium) { add(pts, 0, 5.2, glassC, 4); add(pts, 5.2, y1, s.col || glassC, s.style == null ? 0 : s.style); }
    else add(pts, y0, y1, s.col || glassC, s.style == null ? 0 : s.style);
    B.cap(pts, y1, roofC, 3, sd); parapet(B, pts, y1, s.col || glassC, sd, s.style === 0 || s.style == null ? 0.9 : 1.1);
    if (i === o.shafts.length - 1) roofPlant(B, pts, y1, sd, o.crown);
    y = y1;
  });
  SOLIDS.push(...boxes); boxes.forEach((b) => { if (b.top > 12) TOWERS.push(b); });
  return boxes;
}
function parapet(B, pts, y, col, sd, h) {   // a low wall round the roof edge
  h = h || 1.0; const inset = pts.map(([x, z], i) => { const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]); const dx = x - c[0], dz = z - c[1], l = Math.hypot(dx, dz) || 1; return [x - dx / l * 0.35, z - dz / l * 0.35]; });
  B.walls(pts, y, y + h, col, 3, sd); B.walls(inset.slice().reverse(), y, y + h, col, 3, sd);
  // the top of the wall
  for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length], c = inset[(i + 1) % pts.length], d = inset[i]; B.quad([a[0], y + h, a[1]], [d[0], y + h, d[1]], [c[0], y + h, c[1]], [b[0], y + h, b[1]], [0, 0], [0, 0], [0, 0], [0, 0], col, 3, sd); }
}
function roofPlant(B, pts, y, sd, crown) {
  const c = pts.reduce((a, p) => [a[0] + p[0] / pts.length, a[1] + p[1] / pts.length], [0, 0]);
  let rad = 1e9; pts.forEach(([x, z]) => { rad = Math.min(rad, Math.hypot(x - c[0], z - c[1])); });
  const g = [0.62, 0.62, 0.6];
  if (crown === 'spire') {
    // a lantern of dark glass, then a needle with a beacon
    const l1 = ellipsePts(rad * 0.7, rad * 0.7, 20).map(([x, z]) => [x + c[0], z + c[1]]); B.walls(l1, y, y + 14, [0.25, 0.32, 0.4], 5, sd); B.cap(l1, y + 14, g, 3, sd);
    const l2 = ellipsePts(rad * 0.38, rad * 0.38, 16).map(([x, z]) => [x + c[0], z + c[1]]); B.walls(l2, y + 14, y + 24, [0.3, 0.36, 0.42], 5, sd); B.cap(l2, y + 24, g, 3, sd);
    BEACONS.push([c[0], y + 24 + 46, c[1]]); NEEDLES.push([c[0], y + 24, c[1], 46, 0.9]);
    TOWERS.push({ x1: c[0] - 1.5, x2: c[0] + 1.5, z1: c[1] - 1.5, z2: c[1] + 1.5, top: y + 60 });
    return;
  }
  if (crown === 'helipad') { HELIPADS.push([c[0], y + 1.2, c[1], rad * 0.8]); return; }
  if (crown === 'antenna') { NEEDLES.push([c[0] + rad * 0.3, y, c[1], 22, 0.35]); NEEDLES.push([c[0] - rad * 0.3, y, c[1] + rad * 0.2, 14, 0.3]); BEACONS.push([c[0] + rad * 0.3, y + 22, c[1]]); }
  // plant: air handlers, a water tank, stair housings
  const n = 2 + Math.floor(R() * 3);
  for (let i = 0; i < n; i++) { const a = R() * PI * 2, d = R() * rad * 0.45, w = RR(2.5, 6), dd = RR(2, 5), h = RR(1.6, 3.6); B.box(c[0] + Math.cos(a) * d, y, c[1] + Math.sin(a) * d, w, h, dd, i === 0 ? [0.7, 0.7, 0.68] : g, 3, sd, R() * PI); }
  if (R() < 0.4) TANKS.push([c[0] + rad * 0.35, y, c[1] - rad * 0.3]);
  if (R() < 0.6) BEACONS.push([c[0], y + 4, c[1]]);
}
const BEACONS = [], NEEDLES = [], HELIPADS = [], TANKS = [];

// the twisting tower: each floor turns a little more than the one below
function twist(B, cx, cz, r, h, turns, col) {
  const sd = R() * 100, n = 24, segs = Math.ceil(h / 4), ring = (j) => { const a0 = (j / segs) * turns, y = (j / segs) * h; return { y, p: Array.from({ length: n }, (_, i) => { const a = (i / n) * PI * 2, rr = r * (1 + 0.32 * Math.pow(Math.abs(Math.cos(a * 2)), 3)) * (1 - 0.18 * j / segs); return [cx + Math.cos(a + a0) * rr, cz + Math.sin(a + a0) * rr]; }) }; };
  let prev = ring(0); const shop = prev.p; B.walls(shop, 0, 5.2, col, 4, sd);
  for (let j = 1; j <= segs; j++) {
    const cur = ring(j); let u = 0;
    for (let i = 0; i < n; i++) { const a = prev.p[i], b = prev.p[(i + 1) % n], c2 = cur.p[(i + 1) % n], d = cur.p[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (j === 1) { const a5 = [a[0], 5.2, a[1]]; void a5; }
      B.quad([a[0], Math.max(prev.y, 5.2), a[1]], [d[0], cur.y, d[1]], [c2[0], cur.y, c2[1]], [b[0], Math.max(prev.y, 5.2), b[1]], [u, Math.max(prev.y, 5.2)], [u, cur.y], [u + L, cur.y], [u + L, Math.max(prev.y, 5.2)], col, 0, sd); u += L; }
    prev = cur;
  }
  B.cap(prev.p, h, [0.5, 0.5, 0.5], 3, sd); parapet(B, prev.p, h, col, sd, 1.4);
  NEEDLES.push([cx, h, cz, 18, 0.45]); BEACONS.push([cx, h + 18, cz]);
  SOLIDS.push({ x1: cx - r * 1.1, x2: cx + r * 1.1, z1: cz - r * 1.1, z2: cz + r * 1.1, top: h }); TOWERS.push({ x1: cx - r, x2: cx + r, z1: cz - r, z2: cz + r, top: h });
}

const City = {
  medTrees: [],
  build() {
    seed = 31337; const B = new Builder(), T = C.scene;
    const inner = (bx, bz) => [bx[0] + (bx[0] <= CITY.x0 ? 1 : SW), bx[1] - (bx[1] >= CITY.x1 ? 1 : SW), bz[0] + (bz[0] <= CITY.z0 ? 1 : SW), bz[1] - SW];
    const plan = [];
    BLOCKS_X.forEach((bx, i) => BLOCKS_Z.forEach((bz, j) => plan.push({ i, j, r: inner(bx, bz) })));
    plan.forEach(({ i, j, r }) => {
      const [x1, x2, z1, z2] = r, w = x2 - x1, d = z2 - z1, cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
      const key = i + ',' + j;
      if (key === '2,1') { this.park = { x1, x2, z1, z2 }; return; }   // Metro Square: a park in the middle of it all
      if (key === '1,1') {   // the Metro Spire: the tallest thing for miles
        this.spire = { x: cx, z: cz, podium: [w - 2, d - 2, 1.5, 14], shafts: [[36, 120], [30, 190], [23, 246]] };
        tower(B, { x: cx, z: cz, podium: [w - 2, d - 2, 1.5, 14], glass: [0.3, 0.42, 0.52], shafts: [{ w: 36, d: 36, r: 6, h: 120 }, { w: 30, d: 30, r: 5, h: 190 }, { w: 23, d: 23, r: 4, h: 246 }], crown: 'spire' });
        return;
      }
      if (key === '2,0') { twist(B, cx + 4, cz, 13, 182, PI / 2, [0.36, 0.5, 0.56]); tower(B, { x: x1 + 9, z: cz, shafts: [{ w: 14, d: d - 6, r: 1, h: 26, style: 1, col: RP(COL.stone) }] }); return; }
      if (key === '1,0') { tower(B, { x: cx - 10, z: cz + 6, glass: [0.34, 0.44, 0.5], shafts: [{ w: 28, d: 24, r: 7, h: 126 }, { w: 22, d: 18, r: 6, h: 140 }], crown: 'antenna' }); tower(B, { x: x2 - 10, z: z1 + 11, shafts: [{ w: 17, d: 18, r: 1, h: 72, style: 1, col: RP(COL.stone) }] }); return; }
      if (key === '1,2') { tower(B, { x: cx + 5, z: cz, shafts: [{ shape: 'round', w: 32, d: 24, h: 152 }], glass: [0.42, 0.48, 0.52], crown: 'helipad' }); tower(B, { x: x1 + 9, z: z2 - 10, shafts: [{ w: 15, d: 17, r: 0.5, h: 58, style: 2, col: RP(COL.concrete) }] }); return; }
      if (key === '2,2') { tower(B, { x: cx - 9, z: cz - 8, shafts: [{ shape: 'chamfer', w: 24, d: 24, c: 5, h: 104 }], glass: [0.45, 0.38, 0.3] }); tower(B, { x: cx + 12, z: cz + 12, shafts: [{ shape: 'round', w: 22, d: 22, h: 134 }], glass: [0.28, 0.36, 0.46], crown: 'antenna' }); return; }
      if (key === '1,3') { tower(B, { x: cx - 11, z: cz, shafts: [{ w: 22, d: 26, r: 3, h: 92 }] }); tower(B, { x: cx + 14, z: cz - 3, shafts: [{ w: 20, d: 22, r: 8, h: 116 }, { w: 15, d: 16, r: 6, h: 124 }] }); return; }
      if (key === '2,3') { tower(B, { x: cx, z: cz, podium: [w - 2, d - 2, 1, 12], shafts: [{ shape: 'chamfer', w: 30, d: 30, c: 7, h: 168 }, { shape: 'chamfer', w: 22, d: 22, c: 5, h: 200 }], glass: [0.34, 0.4, 0.42], crown: 'antenna' }); return; }
      // the narrow edge blocks: older mid-rise stone and brick, packed shoulder to shoulder
      const n = Math.max(1, Math.round(d / 18)), seg = d / n;
      for (let k = 0; k < n; k++) {
        const h = RR(22, i === 0 ? 48 : 64), st = R() < 0.45 ? 6 : R() < 0.5 ? 1 : 2, col = st === 6 ? RP(COL.brick) : st === 1 ? RP(COL.stone) : RP(COL.concrete);
        tower(B, { x: cx, z: z1 + seg * (k + 0.5), shafts: [{ w: w - 1, d: seg - 1.2, r: 0.3, h, style: st, col }], glass: col });
      }
    });
    this.mesh = new THREE.Mesh(B.geometry(), facadeMat()); this.mesh.castShadow = true; this.mesh.receiveShadow = true; T.add(this.mesh);
    this.details(); this.streets(); this.parkBuild();
    // walkers can't pass through the buildings; heroes can land on them and climb them
    SOLIDS.forEach((b) => { if (b.top > 3 && b.x2 - b.x1 > 3) C.colliders.push({ x1: b.x1, x2: b.x2, z1: b.z1, z2: b.z2, on: true, fl: -1, top: b.top }); });
    if (window.TownHeroes && TownHeroes.addSolids) TownHeroes.addSolids(SOLIDS.concat(TOWERS.filter((t) => !SOLIDS.includes(t)).map((t) => Object.assign({}, t, { thin: true }))));
    this.edges();
  },
  details() {
    const parts = [], T = C.scene;
    NEEDLES.forEach(([x, y, z, h, r]) => { parts.push([new THREE.CylinderGeometry(r * 0.25, r, h, 8), 0xb8bcc2, x, y + h / 2, z]); for (let k = 1; k < 4; k++) parts.push([new THREE.CylinderGeometry(r * 1.4 * (1 - k * 0.2), r * 1.4 * (1 - k * 0.2), 0.3, 10), 0x9aa0a6, x, y + h * k / 4, z]); });
    TANKS.forEach(([x, y, z]) => { parts.push([new THREE.CylinderGeometry(2.2, 2.2, 4.2, 14), 0x7a5a40, x, y + 4.6, z], [new THREE.ConeGeometry(2.4, 1.4, 14), 0x5a4232, x, y + 7.4, z]); for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.6; parts.push([new THREE.CylinderGeometry(0.12, 0.12, 2.5, 5), 0x333333, x + Math.cos(a) * 1.8, y + 1.25, z + Math.sin(a) * 1.8]); } });
    HELIPADS.forEach(([x, y, z, r]) => { parts.push([new THREE.CylinderGeometry(r, r, 0.4, 32), 0x3a3d42, x, y - 0.2, z]); });
    if (parts.length) { const m = new THREE.Mesh(mergeParts(parts), envMat(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.4 }))); m.castShadow = true; T.add(m); }
    // helipad markings
    HELIPADS.forEach(([x, y, z, r]) => { const [cv, g] = C.mkCanvas(256, 256); g.strokeStyle = '#f2f2f2'; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.stroke(); g.fillStyle = '#f2f2f2'; g.font = '900 150px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', 128, 136); const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 2, r * 2), new THREE.MeshBasicMaterial({ map: C.canvasTex(cv), transparent: true, depthWrite: false })); m.rotation.x = -PI / 2; m.position.set(x, y + 0.03, z); T.add(m); TM.helipad = TM.helipad || { x, y, z }; });
    // red aviation lights and window-washing gondolas are what make a skyline read as real at night
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(BEACONS.flat(), 3));
    this.beacons = new THREE.Points(bg, new THREE.PointsMaterial({ color: 0xff2a2a, size: 3.2, sizeAttenuation: true, map: TM.glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.beacons.frustumCulled = false; T.add(this.beacons);
  },
  streets() {
    const T = C.scene, asphalt = new THREE.MeshStandardMaterial({ map: asphaltTex(), roughness: 0.92, metalness: 0 }), walk = new THREE.MeshStandardMaterial({ map: paveTex(), roughness: 0.85 });
    asphalt.map.wrapS = asphalt.map.wrapT = THREE.RepeatWrapping; walk.map.wrapS = walk.map.wrapT = THREE.RepeatWrapping; envMat(asphalt); asphalt.envMapIntensity = 0.22; TM.wetMats.push(asphalt);
    const rg = [], wg = [], marks = [], yellow = [], curbs = [], grass = [];
    const rect = (arr, x1, x2, z1, z2, y, uvs) => { const g = new THREE.PlaneGeometry(x2 - x1, z2 - z1); g.rotateX(-PI / 2); g.translate((x1 + x2) / 2, y, (z1 + z2) / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x2 - x1) / (uvs || 8), uv.getY(i) * (z2 - z1) / (uvs || 8)); arr.push(g); };
    // the whole city floor is pavement; roads are laid over it
    rect(wg, CITY.x0 - 2, CITY.x1 + 2, NWALL.z + 0.45, CITY.z1 + 4, 0.03, 4);
    // where the streets cross, and the stretches of kerb between crossings
    const crossX = (a) => { const [z0, z1] = XRANGE(a); return STREETS_Z.filter(([za, zb]) => { const [x0, x1] = ZRANGE(za); return x0 <= a && x1 >= a + 1 && zb >= z0 && za <= z1; }); };
    const crossZ = (za) => { const [x0, x1] = ZRANGE(za); return STREETS_X.filter(([a, b]) => { const [z0, z1] = XRANGE(a); return a >= x0 - 1 && b <= x1 + 1 && za >= z0 - 1 && za <= z1; }); };
    const spans = (lo, hi, cuts) => { const out = []; let p = lo; cuts.slice().sort((u, v) => u[0] - v[0]).forEach(([c0, c1]) => { if (c0 > p) out.push([p, c0]); p = Math.max(p, c1); }); if (hi > p) out.push([p, hi]); return out; };
    const nearStop = (x, z, r) => STOPS.some((s) => Math.hypot(s.x - x, s.z - z) < r) || TRAMS.some(([sd, tz]) => Math.abs(x - sd * 8.8) < 2 && Math.abs(z - tz) < 12.5);
    const bays = TM.BAYS, ticks = (along, x, z, len) => marks.push(along === 'z' ? [x, z, 2.2, 0.12] : [x, z, 0.12, 2.2]);
    STREETS_X.forEach(([a, b, name]) => {
      const [z0, z1] = XRANGE(a), c = (a + b) / 2, w = b - a; rect(rg, a, b, z0, z1, 0.06);
      const cuts = crossX(a).map(([za, zb]) => [za, zb]);
      spans(z0, z1, cuts).forEach(([s0, s1]) => {
        const L = s1 - s0; if (L < 4) return;
        curbs.push([a - 0.15, (s0 + s1) / 2, 0.3, L], [b + 0.15, (s0 + s1) / 2, 0.3, L]);
        for (let z = s0 + 7; z < s1 - 7; z += 9) { if (w > 18) { marks.push([c - 4.2, z, 0.14, 4.5], [c + 4.2, z, 0.14, 4.5]); } else marks.push([c, z, 0.14, 4.5]); }
        // parking lanes along both kerbs: a solid edge line and a painted tick between bays
        [[a + 2.4, a + 1.2, 1], [b - 2.4, b - 1.2, -1]].forEach(([edge, mid, side]) => {
          marks.push([edge, (s0 + s1) / 2, 0.12, Math.max(0, L - 16)]);
          for (let z = s0 + 9; z + 6 < s1 - 9; z += 6) { if (nearStop(mid, z + 3, 15)) continue; ticks('z', mid, z, 6); bays.push({ x: mid, z: z + 3, h: side > 0 ? 0 : PI, street: name, taken: false }); }
        });
        if (w > 18) { const m0 = s0 + (s0 === STAD + 16 ? 60 : 7), m1 = s1 - 7;   /* open at the Arena end, where the trams change tracks */ if (m1 > m0 + 2) { curbs.push([c - 0.85, (m0 + m1) / 2, 0.2, m1 - m0], [c + 0.85, (m0 + m1) / 2, 0.2, m1 - m0]); grass.push([c, (m0 + m1) / 2, 1.5, m1 - m0]); for (let z = m0 + 4; z < m1 - 2; z += 13) { this.medTrees.push([c, z]); C.colliders.push({ x1: c - 0.3, x2: c + 0.3, z1: z - 0.3, z2: z + 0.3, on: true, fl: -1, soft: true }); } } }   // the median is a low kerb with grass: you can step across it anywhere
      });
      // zebra crossings on every side of every crossing
      cuts.forEach(([za, zb]) => { for (let k = 0; k < Math.floor(w / 1.2); k++) { marks.push([a + 0.6 + k * 1.2, za - 2.4, 0.6, 3.4]); if (zb + 2.4 < z1) marks.push([a + 0.6 + k * 1.2, zb + 2.4, 0.6, 3.4]); } });
    });
    STREETS_Z.forEach(([za, zb, name]) => {
      const [x0, x1] = ZRANGE(za), c = (za + zb) / 2; rect(rg, x0, x1, za, zb, 0.065);
      const cuts = crossZ(za).map(([a, b]) => [a, b]);
      spans(x0, x1, cuts).forEach(([s0, s1]) => {
        const L = s1 - s0; if (L < 4) return; const bridgeEnd = za === HARB && s0 < CITY.x0;
        if (!bridgeEnd) curbs.push([(s0 + s1) / 2, za - 0.15, L, 0.3], [(s0 + s1) / 2, zb + 0.15, L, 0.3]);
        for (let x = s0 + 6; x < s1 - 6; x += 9) marks.push([x + 2.25, c, 4.5, 0.14]);
        if (bridgeEnd) return;
        [[za + 2.4, za + 1.2, 1], [zb - 2.4, zb - 1.2, -1]].forEach(([edge, mid, side]) => {
          marks.push([(s0 + s1) / 2, edge, Math.max(0, L - 16), 0.12]);
          for (let x = s0 + 9; x + 6 < s1 - 9; x += 6) { if (nearStop(x + 3, mid, 15)) continue; ticks('x', x, mid, 6); bays.push({ x: x + 3, z: mid, h: side > 0 ? -PI / 2 : PI / 2, street: name, taken: false }); }
        });
      });
      cuts.forEach(([a, b]) => { const w = zb - za; for (let k = 0; k < Math.floor(w / 1.2); k++) { if (a - 2.4 > x0) marks.push([a - 2.4, za + 0.6 + k * 1.2, 3.4, 0.6]); if (b + 2.4 < x1) marks.push([b + 2.4, za + 0.6 + k * 1.2, 3.4, 0.6]); } });
    });
    // a "BUS STOP" box painted at each stop
    STOPS.forEach((s) => { if (s.pole) return; const along = Math.abs(Math.sin(s.ry)) > 0.5 ? 'z' : 'x'; if (along === 'z') { marks.push([s.x + Math.sign(s.sx - s.x) * 1.6, s.z, 0.14, 15], [s.x, s.z - 7.5, 3.2, 0.14], [s.x, s.z + 7.5, 3.2, 0.14]); yellow.push([s.x + Math.sign(s.sx - s.x) * 1.6 - Math.sign(s.sx - s.x) * 0.3, s.z, 0.12, 14]); } else { marks.push([s.x, s.z + Math.sign(s.sz - s.z) * 1.6, 15, 0.14]); yellow.push([s.x, s.z + Math.sign(s.sz - s.z) * 1.3, 14, 0.12]); } });
    const roads = new THREE.Mesh(mergeUV(rg), asphalt); roads.receiveShadow = true; T.add(roads);
    const walks = new THREE.Mesh(mergeUV(wg), walk); walks.receiveShadow = true; T.add(walks);
    const mp = marks.filter((m) => m[2] > 0 && m[3] > 0).map(([x, z, w, d]) => [new THREE.BoxGeometry(w, 0.02, d), 0xf4f4ef, x, 0.075, z]).concat(yellow.map(([x, z, w, d]) => [new THREE.BoxGeometry(w, 0.02, d), 0xf0c020, x, 0.076, z]));
    const mk = new THREE.Mesh(mergeParts(mp), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })); mk.receiveShadow = true; T.add(mk);
    const cb = new THREE.Mesh(mergeParts(curbs.map(([x, z, w, d]) => [new THREE.BoxGeometry(w, 0.16, d), 0xb8b4aa, x, 0.08, z]).concat(grass.map(([x, z, w, d]) => [new THREE.BoxGeometry(w, 0.2, d), 0x5e8f45, x, 0.1, z]))), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })); cb.receiveShadow = true; T.add(cb);
    this.parked(); this.furniture();
  },
  parked() {
    // about a third of the bays have a car in them; they are solid, and a free bay is where you can leave yours
    seed = 2024; const kinds = ['car', 'car', 'suv', 'car', 'suv'], cols = [0xf2f2f0, 0x16181c, 0x9ea3a8, 0x6e1a20, 0x1f3556, 0x2f3a33, 0xb9a988, 0x4b555e, 0xd8d2c4, 0x7a7f86];
    const plan = TM.BAYS.filter(() => R() < 0.32).map((b) => { b.taken = true; return { b, kind: RP(kinds), col: RP(cols) }; });
    const mat = envMat(carPaint(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.4, roughness: 0.3 }))), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
    ['car', 'suv'].forEach((k) => { const list = plan.filter((p) => p.kind === k); if (!list.length) return; const im = new THREE.InstancedMesh(carGeometry(k), mat, list.length); im.castShadow = true; im.receiveShadow = true;
      list.forEach((p, i) => { M.compose(v.set(p.b.x, 0.02, p.b.z), q.setFromEuler(e.set(0, p.b.h, 0)), one); im.setMatrixAt(i, M); im.setColorAt(i, c.set(p.col)); const along = Math.abs(Math.sin(p.b.h)) > 0.5; C.colliders.push(along ? { x1: p.b.x - 2.4, x2: p.b.x + 2.4, z1: p.b.z - 1.0, z2: p.b.z + 1.0, on: true, fl: -1 } : { x1: p.b.x - 1.0, x2: p.b.x + 1.0, z1: p.b.z - 2.4, z2: p.b.z + 2.4, on: true, fl: -1 }); });
      if (im.instanceColor) im.instanceColor.needsUpdate = true; C.scene.add(im); if (window.TownPerf && TownPerf.thin) TownPerf.thin(im); });
  },
  furniture() {
    seed = 777; const T = C.scene, lamps = [], trees = this.medTrees.slice(), lights = [], sig = [], signs = [];
    const inX = (a, z) => STREETS_Z.some(([za, zb]) => z > za - 6 && z < zb + 6 && ZRANGE(za)[0] <= a), inZ = (za, x) => STREETS_X.some(([a, b]) => x > a - 6 && x < b + 6 && XRANGE(a)[0] <= za);
    // street lamps and trees down both sides of every street, set back on the pavement
    STREETS_X.forEach(([a, b]) => { const [z0, z1] = XRANGE(a); for (let z = z0 + 8; z < z1 - 4; z += 24) { if (inX(a, z)) continue; lamps.push([a - 1.0, z, 1], [b + 1.0, z + 12, -1]); if (!inX(a, z + 6)) trees.push([a - 1.9, z + 6]); if (!inX(a, z - 6)) trees.push([b + 1.9, z - 6]); } });
    STREETS_Z.forEach(([za, zb]) => { const [x0, x1] = ZRANGE(za); for (let x = Math.max(x0, CITY.x0) + 8; x < x1 - 4; x += 24) { if (inZ(za, x)) continue; lamps.push([x, za - 1.0, 2], [x + 12, zb + 1.0, -2]); if (!inZ(za, x + 6)) trees.push([x + 6, za - 1.9]); if (!inZ(za, x - 6)) trees.push([x - 6, zb + 1.9]); } });
    for (let i = trees.length - 1; i >= 0; i--) if (STOPS.some((s) => Math.hypot(s.x - trees[i][0], s.z - trees[i][1]) < 8.5 || (s.sx != null && Math.hypot(s.sx - trees[i][0], s.sz - trees[i][1]) < 8.5))) trees.splice(i, 1);   // no tree through a bus shelter
    // signals on two corners of every crossing, and a pair of street-name blades on a third
    STREETS_X.forEach(([sa, sb, nx]) => { const [z0, z1] = XRANGE(sa); STREETS_Z.forEach(([za, zb, nz]) => { const [x0, x1] = ZRANGE(za); if (!(x0 <= sa && x1 >= sb && zb >= z0 && za <= z1)) return; sig.push([sa - 1.2, za - 1.2], [sb + 1.2, Math.min(zb + 1.2, z1 - 0.5)]); signs.push({ x: sb + 1.4, z: za - 1.4, nx, nz }); }); });
    const parts = [];
    lamps.forEach(([x, z, side]) => { const ax = Math.abs(side) === 1 ? Math.sign(side) : 0, az = Math.abs(side) === 2 ? Math.sign(side) : 0;
      parts.push([new THREE.CylinderGeometry(0.08, 0.13, 8, 10), 0x3a3e44, x, 4, z], [new THREE.CylinderGeometry(0.2, 0.24, 0.5, 10), 0x34373c, x, 0.25, z], [new THREE.CylinderGeometry(0.05, 0.05, 2.3, 6), 0x3a3e44, x + ax * 1.1, 8, z + az * 1.1, az ? PI / 2 : 0, 0, ax ? PI / 2 : 0], [new THREE.BoxGeometry(ax ? 0.95 : 0.42, 0.13, az ? 0.95 : 0.42), 0x2a2d31, x + ax * 2.1, 7.93, z + az * 2.1], [new THREE.BoxGeometry(ax ? 0.8 : 0.32, 0.02, az ? 0.8 : 0.32), 0xfff3d6, x + ax * 2.1, 7.86, z + az * 2.1]);
      lights.push([x + ax * 2.1, 7.75, z + az * 2.1]); C.colliders.push({ x1: x - 0.22, x2: x + 0.22, z1: z - 0.22, z2: z + 0.22, on: true, fl: -1, soft: true }); });
    sig.forEach(([x, z]) => { parts.push([new THREE.CylinderGeometry(0.1, 0.12, 4.2, 8), 0x2a2d31, x, 2.1, z], [new THREE.BoxGeometry(0.42, 1.2, 0.36), 0x1e2024, x, 3.7, z], [new THREE.BoxGeometry(0.3, 0.3, 0.12), 0x1e2024, x, 2.4, z + 0.2], [new THREE.BoxGeometry(0.14, 0.24, 0.14), 0xcfcfcf, x + 0.2, 1.1, z]); C.colliders.push({ x1: x - 0.2, x2: x + 0.2, z1: z - 0.2, z2: z + 0.2, on: true, fl: -1, soft: true }); });
    signs.forEach(({ x, z }) => parts.push([new THREE.CylinderGeometry(0.05, 0.06, 3.4, 8), 0x55595f, x, 1.7, z]));
    // benches and bins every so often
    for (let k = 0; k < 36; k++) { const [a, b] = RP(STREETS_X), [z0, z1] = XRANGE(a), z = RR(z0 + 10, z1 - 10); if (inX(a, z)) continue; const x = R() < 0.5 ? a - 2.6 : b + 2.6, sd = x < a ? -1 : 1; parts.push([new THREE.BoxGeometry(0.5, 0.06, 1.8), 0x6a4a32, x, 0.48, z], [new THREE.BoxGeometry(0.06, 0.45, 1.8), 0x6a4a32, x + sd * 0.24, 0.78, z], [new THREE.BoxGeometry(0.46, 0.44, 0.06), 0x2a2a2a, x, 0.22, z - 0.8], [new THREE.BoxGeometry(0.46, 0.44, 0.06), 0x2a2a2a, x, 0.22, z + 0.8], [new THREE.CylinderGeometry(0.26, 0.24, 0.85, 12), 0x3c4a3e, x, 0.43, z + 2.2]); }
    const m = new THREE.Mesh(mergeParts(parts), envMat(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.5, roughness: 0.45 }))); m.castShadow = true; T.add(m);
    // street-name blades: white lettering on green, one texture per street
    const byName = {}; signs.forEach(({ x, z, nx, nz }) => { [[nx, 0, 3.05], [nz, PI / 2, 3.35]].forEach(([nm, ry, y]) => { (byName[nm] = byName[nm] || []).push({ x, z, ry, y }); }); });
    Object.keys(byName).forEach((nm) => { const [cv, g] = C.mkCanvas(512, 96); g.fillStyle = '#1f6b45'; g.fillRect(0, 0, 512, 96); g.strokeStyle = '#f4f4f0'; g.lineWidth = 5; g.strokeRect(6, 6, 500, 84); g.fillStyle = '#f4f4f0'; g.font = '700 52px system-ui,Segoe UI,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(nm, 256, 50);
      const gs = []; byName[nm].forEach(({ x, z, ry, y }) => { const pl = new THREE.PlaneGeometry(2.0, 0.38); pl.rotateY(ry); const off = 1.0; pl.translate(x + (ry ? 0 : off), y, z + (ry ? -off : 0)); gs.push(pl); const back = new THREE.PlaneGeometry(2.0, 0.38); back.rotateY(ry + PI); back.translate(x + (ry ? 0 : off), y, z + (ry ? -off : 0)); gs.push(back); });
      const sm = new THREE.Mesh(mergeUV(gs), new THREE.MeshStandardMaterial({ map: C.canvasTex(cv), roughness: 0.5 })); T.add(sm); });
    // lamp glow (night) and traffic signals (always)
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lights.flat(), 3));
    this.lampGlow = new THREE.Points(lg, new THREE.PointsMaterial({ color: 0xffd9a0, size: 2.4, map: TM.glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); this.lampGlow.frustumCulled = false; T.add(this.lampGlow);
    { const im = new THREE.InstancedMesh(new THREE.CircleGeometry(8, 26), new THREE.MeshBasicMaterial({ map: window.TownWorld && TownWorld.softGlow ? TownWorld.softGlow() : TM.glowTex, color: 0xffbe7a, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), Math.max(1, lights.length)), M = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-PI / 2, 0, 0)), one = new THREE.Vector3(1, 1, 1); im.material.userData.noFade = true; lights.forEach((l, i) => im.setMatrixAt(i, M.compose(new THREE.Vector3(l[0], (TM.deckY ? TM.deckY(l[0], l[2]) : 0) + 0.13, l[2]), q, one))); im.frustumCulled = false; im.visible = false; im.renderOrder = 1; T.add(im); this.lampPools = im; }   // the light each lamp throws on the road
    const sg = new THREE.BufferGeometry(), sp = [], sc = []; sig.forEach(([x, z]) => { sp.push(x, 4.05, z + 0.19, x, 3.7, z + 0.19, x, 3.35, z + 0.19); sc.push(1, 0.1, 0.1, 1, 0.7, 0.1, 0.1, 1, 0.3); });
    sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3)); this.sigCol = sc.slice();
    this.signals = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.9, vertexColors: true, map: TM.glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.signals.frustumCulled = false; T.add(this.signals);
    // street trees
    this.trees = treesMesh(trees.map(([x, z]) => [x, 0, z, RR(0.85, 1.2)])); T.add(this.trees);
    this.lightsList = lights; TM.lampSpots = lights;
  },
  parkBuild() {
    const p = this.park; if (!p) return; const T = C.scene, cx = (p.x1 + p.x2) / 2, cz = (p.z1 + p.z2) / 2;
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(p.x2 - p.x1, p.z2 - p.z1), new THREE.MeshStandardMaterial({ color: 0x5f9a48, roughness: 0.95 })); grass.rotation.x = -PI / 2; grass.position.set(cx, 0.05, cz); grass.receiveShadow = true; T.add(grass);
    const parts = [[new THREE.CylinderGeometry(7, 7.4, 0.7, 40), 0xcfc8ba, cx, 0.35, cz], [new THREE.CylinderGeometry(6.3, 6.3, 0.72, 40), 0x2f6f8f, cx, 0.4, cz], [new THREE.CylinderGeometry(0.6, 0.9, 2.6, 16), 0xcfc8ba, cx, 1.3, cz], [new THREE.CylinderGeometry(2.4, 1.4, 0.4, 24), 0xcfc8ba, cx, 2.6, cz]];
    // crossing paths
    parts.push([new THREE.BoxGeometry(p.x2 - p.x1, 0.06, 3.2), 0xd8d0c0, cx, 0.07, cz], [new THREE.BoxGeometry(3.2, 0.06, p.z2 - p.z1), 0xd8d0c0, cx, 0.07, cz]);
    const m = new THREE.Mesh(mergeParts(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 })); m.receiveShadow = true; T.add(m);
    seed = 99; const tr = []; for (let k = 0; k < 26; k++) { const x = RR(p.x1 + 3, p.x2 - 3), z = RR(p.z1 + 3, p.z2 - 3); if (Math.abs(x - cx) < 3 || Math.abs(z - cz) < 3 || Math.hypot(x - cx, z - cz) < 10) continue; tr.push([x, 0, z, RR(1, 1.5)]); }
    T.add(treesMesh(tr));
    C.colliders.push({ x1: cx - 7.2, x2: cx + 7.2, z1: cz - 7.2, z2: cz + 7.2, on: true, fl: -1, soft: true });
    this.fountain = { x: cx, z: cz };
  },
  edges() {
    // the town and the city are one place now: the town's north wall opens along the whole city front.
    // Only the outside edge stays closed: the retaining wall behind North Street, the hills to the east, the shore to the west.
    const cl = C.colliders, i = cl.findIndex((c) => c.z1 < -211 && c.z2 > -211 && c.z2 < -209 && c.x2 - c.x1 > 300);
    if (i >= 0) { const w = cl[i]; cl.splice(i, 1, Object.assign({}, w, { x2: CITY.x0 - 2 }), Object.assign({}, w, { x1: CITY.x1 + 2 })); this.gate = true; }
    const wall = (x1, z1, x2, z2) => cl.push({ x1, x2, z1, z2, on: true, fl: -1 });
    wall(NWALL.x0, NWALL.z - 0.5, NWALL.x1, NWALL.z + 0.5);                                   // north: the retaining wall
    wall(CITY.x1 + 2, NWALL.z - 0.5, CITY.x1 + 4, -208);                                       // east: the foot of the hills
    wall(CITY.x0 - 4, NWALL.z - 0.5, CITY.x0 - 2, BRIDGE.z - BRIDGE.w / 2 - 0.4); wall(CITY.x0 - 4, BRIDGE.z + BRIDGE.w / 2 + 0.4, CITY.x0 - 2, -208);   // west: the shore, open for the bridge
    this.retainingWall();
  },
  retainingWall() {
    // dressed stone with a concrete coping and a steel railing on top, the hillside rising behind it
    const [cv, g] = C.mkCanvas(256, 128); g.fillStyle = '#8f897e'; g.fillRect(0, 0, 256, 128);
    for (let r = 0; r < 4; r++) for (let k = 0; k < 5; k++) { const x = k * 56 + (r % 2) * 28 - 14, v = 128 + Math.random() * 34 | 0; g.fillStyle = `rgb(${v},${v - 5},${v - 14})`; g.fillRect(x + 2, r * 32 + 2, 52, 28); for (let n = 0; n < 60; n++) { g.fillStyle = `rgba(60,55,50,${Math.random() * 0.18})`; g.fillRect(x + 2 + Math.random() * 52, r * 32 + 2 + Math.random() * 28, 2, 2); } }
    const tex = C.canvasTex(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const L = NWALL.x1 - NWALL.x0, H = NWALL.top + 0.6, geo = new THREE.BoxGeometry(L, H, 1.0), uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * L / 4, uv.getY(i) * H / 2);
    const wm = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 })); wm.position.set((NWALL.x0 + NWALL.x1) / 2, H / 2 - 0.35, NWALL.z); wm.receiveShadow = true; wm.castShadow = true; C.scene.add(wm);
    const parts = [[new THREE.BoxGeometry(L + 0.2, 0.22, 1.25), 0xb9b5ab, (NWALL.x0 + NWALL.x1) / 2, NWALL.top + 0.36, NWALL.z]];
    for (let x = NWALL.x0 + 1; x < NWALL.x1; x += 2.4) parts.push([new THREE.CylinderGeometry(0.03, 0.03, 1.05, 6), 0x4a4f55, x, NWALL.top + 0.98, NWALL.z - 0.2]);
    [0.75, 1.45].forEach((y) => parts.push([new THREE.CylinderGeometry(0.03, 0.03, L, 6), 0x4a4f55, (NWALL.x0 + NWALL.x1) / 2, NWALL.top + y, NWALL.z - 0.2, 0, 0, PI / 2]));
    // weep holes and a planted verge along the foot of the wall
    for (let x = NWALL.x0 + 3; x < NWALL.x1; x += 6) parts.push([new THREE.CylinderGeometry(0.06, 0.06, 0.1, 8), 0x2a2a2a, x, 0.6, NWALL.z + 0.52, PI / 2, 0, 0]);
    parts.push([new THREE.BoxGeometry(L, 0.32, 1.4), 0x4f7a3a, (NWALL.x0 + NWALL.x1) / 2, 0.16, NWALL.z + 1.2]);
    const m = new THREE.Mesh(mergeParts(parts), envMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.2 }))); m.castShadow = true; C.scene.add(m);
  },
};
function mergeUV(arr) { const out = arr.map((g) => (g.index ? g.toNonIndexed() : g)); let n = 0; out.forEach((g) => { n += g.attributes.position.count; }); const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2); let o = 0; out.forEach((g) => { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); U.set(g.attributes.uv.array, o * 2); o += g.attributes.position.count; }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); return g; }
function treesMesh(list) {
  if (window.TownLook && TownLook.on) { const G = new THREE.Group(); TownLook.F.plant(list.map(([x, y, z, s], i) => { R(); R(); R(); R(); R(); return { k: TownLook.BROAD[(i * 7 + 2) % 5], x, y, z, h: 6.9 * s }; }), G); return G; }
  const g = mergeParts([[new THREE.CylinderGeometry(0.16, 0.24, 3, 6), 0x5a4030, 0, 1.5, 0], [new THREE.IcosahedronGeometry(1.9, 1), 0xffffff, 0, 4.2, 0], [new THREE.IcosahedronGeometry(1.35, 1), 0xf0f0f0, 0.9, 3.6, 0.5], [new THREE.IcosahedronGeometry(1.45, 1), 0xe8e8e8, -0.8, 3.9, -0.6], [new THREE.IcosahedronGeometry(1.2, 1), 0xf6f6f6, 0.2, 5.4, -0.2]]);
  const pos = g.attributes.position; for (let i = 0; i < pos.count; i++) { if (pos.getY(i) > 2.4) { const n = Math.sin(pos.getX(i) * 7.1) * Math.cos(pos.getZ(i) * 6.3) * 0.18; pos.setXYZ(i, pos.getX(i) * (1 + n), pos.getY(i) * (1 + n * 0.5), pos.getZ(i) * (1 + n)); } } g.computeVertexNormals();
  const im = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), c = new THREE.Color();
  list.forEach(([x, y, z, s], i) => { M.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(0, R() * 6.3, 0)), new THREE.Vector3(s, s * RR(0.9, 1.15), s)); im.setMatrixAt(i, M); im.setColorAt(i, c.setHSL(RR(0.22, 0.32), RR(0.35, 0.55), RR(0.26, 0.36))); });
  im.castShadow = true; im.receiveShadow = true; return im;
}
function asphaltTex() { const [cv, g] = C.mkCanvas(256, 256); g.fillStyle = '#3b3d40'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 9000; i++) { const v = 40 + Math.random() * 40 | 0; g.fillStyle = `rgba(${v},${v},${v + 4},${Math.random() * 0.5})`; g.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 1.5); } for (let i = 0; i < 5; i++) { const x = Math.random() * 256, y = Math.random() * 256, r = 18 + Math.random() * 40, gr = g.createRadialGradient(x, y, 0, x, y, r), a = (0.04 + Math.random() * 0.05).toFixed(3); gr.addColorStop(0, `rgba(25,25,28,${a})`); gr.addColorStop(1, 'rgba(25,25,28,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); } const t = C.canvasTex(cv); t.anisotropy = 8; return t; }
function paveTex() { const [cv, g] = C.mkCanvas(256, 256); g.fillStyle = '#b9b3a8'; g.fillRect(0, 0, 256, 256); for (let y = 0; y < 256; y += 64) for (let x = 0; x < 256; x += 64) { const v = 172 + Math.random() * 22 | 0; g.fillStyle = `rgb(${v},${v - 4},${v - 12})`; g.fillRect(x + 1.5, y + 1.5, 61, 61); } for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(90,85,80,${Math.random() * 0.2})`; g.fillRect(Math.random() * 256, Math.random() * 256, 1, 1); } return C.canvasTex(cv); }

/* ── traffic: cars and buses run round the city blocks, and stop at red lights ── */
function weld(g) {   // join coincident corners so the body shades smoothly instead of in flat facets
  const p = g.attributes.position, map = new Map(), idx = [], P = [];
  for (let i = 0; i < p.count; i++) { const k = Math.round(p.getX(i) * 1e3) + ',' + Math.round(p.getY(i) * 1e3) + ',' + Math.round(p.getZ(i) * 1e3); let j = map.get(k); if (j === undefined) { j = P.length / 3; map.set(k, j); P.push(p.getX(i), p.getY(i), p.getZ(i)); } idx.push(j); }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); o.setIndex(idx); o.computeVertexNormals(); return o;
}
function carGeometry(kind) {
  if (window.TownCraft && TownCraft.car) return TownCraft.car(kind);
  // a side profile with curved bonnet, screen and boot, extruded and then shaped: the glasshouse leans in,
  // the corners round off in plan, and the whole body is welded so it shades smoothly
  const bus = kind === 'bus', suv = kind === 'suv';
  const sh = new THREE.Shape();
  if (bus) { sh.moveTo(-5.75, 0.45); sh.lineTo(5.6, 0.45); sh.quadraticCurveTo(5.85, 0.5, 5.85, 0.9); sh.lineTo(5.8, 2.7); sh.quadraticCurveTo(5.75, 3.18, 5.3, 3.2); sh.lineTo(-5.4, 3.2); sh.quadraticCurveTo(-5.82, 3.18, -5.84, 2.7); sh.lineTo(-5.86, 0.9); sh.quadraticCurveTo(-5.85, 0.5, -5.75, 0.45); }
  else if (suv) { sh.moveTo(-2.3, 0.36); sh.lineTo(2.25, 0.36); sh.quadraticCurveTo(2.48, 0.42, 2.46, 0.8); sh.quadraticCurveTo(2.42, 1.08, 1.5, 1.18); sh.quadraticCurveTo(1.0, 1.3, 0.72, 1.78); sh.quadraticCurveTo(0.55, 1.88, 0.2, 1.88); sh.lineTo(-1.9, 1.86); sh.quadraticCurveTo(-2.3, 1.84, -2.38, 1.5); sh.lineTo(-2.46, 0.82); sh.quadraticCurveTo(-2.46, 0.4, -2.3, 0.36); }
  else { sh.moveTo(-2.2, 0.32); sh.lineTo(2.18, 0.32); sh.quadraticCurveTo(2.38, 0.36, 2.36, 0.62); sh.quadraticCurveTo(2.3, 0.88, 1.1, 0.98); sh.quadraticCurveTo(0.62, 1.05, 0.3, 1.4); sh.quadraticCurveTo(0.1, 1.48, -0.35, 1.48); sh.lineTo(-1.05, 1.46); sh.quadraticCurveTo(-1.6, 1.42, -2.05, 1.04); sh.quadraticCurveTo(-2.34, 0.96, -2.36, 0.62); sh.quadraticCurveTo(-2.36, 0.36, -2.2, 0.32); }
  const W = bus ? 2.5 : suv ? 1.95 : 1.82, L = bus ? 5.86 : suv ? 2.48 : 2.38, belt = bus ? 2.9 : suv ? 1.2 : 0.98, roof = bus ? 3.2 : suv ? 1.88 : 1.48;
  const shape = (g) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ez = Math.abs(z) / L;
    let k = 1 - (bus ? 0.03 : 0.13) * Math.pow(ez, bus ? 10 : 4); k *= lerp(1, bus ? 0.94 : 0.8, smooth(belt, roof, y)); if (!bus) k *= 1 - 0.04 * smooth(0.3, 0.6, 0.6 - y); p.setX(i, x * k); } };
  const body = new THREE.ExtrudeGeometry(sh, { depth: W - 0.3, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.13, bevelSegments: 4, curveSegments: 10 }); body.translate(0, 0, -(W - 0.3) / 2); body.rotateY(-PI / 2); shape(body);
  const parts = [[weld(body), 0xffffff]];
  // glass: the same profile inset a little, so windows follow the roof and pillars
  if (bus) {
    const band = new THREE.BoxGeometry(W + 0.03, 1.1, 10.8); band.translate(0, 2.2, -0.1); shape(band); parts.push([band, 0x121820]);
    parts.push([new THREE.BoxGeometry(W - 0.2, 1.55, 0.1), 0x121820, 0, 1.95, 5.84], [new THREE.BoxGeometry(W - 0.4, 1.0, 0.1), 0x121820, 0, 2.3, -5.84], [new THREE.BoxGeometry(W - 0.6, 0.3, 0.06), 0xf5a623, 0, 2.95, 5.86]);
    [-1.6, 2.6].forEach((z) => parts.push([new THREE.BoxGeometry(0.05, 2.1, 1.1), 0x1a2028, W / 2 + 0.01, 1.5, z]));
  } else {
    const gl = new THREE.Shape(); if (suv) { gl.moveTo(1.38, 1.22); gl.quadraticCurveTo(0.95, 1.34, 0.7, 1.74); gl.lineTo(-1.85, 1.76); gl.lineTo(-2.22, 1.48); gl.lineTo(-2.2, 1.22); } else { gl.moveTo(1.02, 1.0); gl.quadraticCurveTo(0.58, 1.08, 0.3, 1.36); gl.lineTo(-1.05, 1.4); gl.quadraticCurveTo(-1.5, 1.36, -1.92, 1.04); }
    gl.closePath(); const gg = new THREE.ExtrudeGeometry(gl, { depth: W + 0.03, bevelEnabled: false, curveSegments: 8 }); gg.translate(0, 0, -(W + 0.03) / 2); gg.rotateY(-PI / 2); shape(gg); parts.push([gg, 0x151b23]);
  }
  // wheels with tyres, rims and dark arches
  const wr = bus ? 0.52 : suv ? 0.38 : 0.34, wz = bus ? [3.9, -3.5] : suv ? [1.5, -1.45] : [1.42, -1.38];
  wz.forEach((z) => [-1, 1].forEach((s2) => { const w = new THREE.CylinderGeometry(wr, wr, 0.26, 18); w.rotateZ(PI / 2); parts.push([w, 0x161618, s2 * (W / 2 - 0.12), wr, z]); const h = new THREE.CylinderGeometry(wr * 0.62, wr * 0.62, 0.28, 14); h.rotateZ(PI / 2); parts.push([h, 0xa9adb2, s2 * (W / 2 - 0.1), wr, z]); }));
  // lamps, mirrors, plates
  [-1, 1].forEach((s2) => { parts.push([new THREE.BoxGeometry(0.4, 0.13, 0.08), 0xfff6dd, s2 * (W / 2 - 0.34), bus ? 0.85 : 0.68, L + 0.05], [new THREE.BoxGeometry(0.34, 0.14, 0.08), 0xb81414, s2 * (W / 2 - 0.3), bus ? 0.95 : 0.8, -L - 0.05]);
    if (!bus) parts.push([new THREE.BoxGeometry(0.16, 0.1, 0.2), 0x222222, s2 * (W / 2 + 0.06), belt + 0.05, 0.85]); });
  parts.push([new THREE.BoxGeometry(0.5, 0.12, 0.03), 0xe8e8e0, 0, bus ? 0.7 : 0.48, -L - 0.07]);
  if (kind === 'taxi') parts.push([rbox(0.7, 0.18, 0.3, 0.06), 0xfff2a0, 0, 1.56, -0.4]);
  return mergeParts(parts);
}
const laneAt = (lp, s, o) => { const c = lp.cum; s = ((s % lp.len) + lp.len) % lp.len; let lo = 0, hi = c.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (c[m] <= s) lo = m; else hi = m; } const a = lp.pts[lo], b = lp.pts[hi], t = (s - c[lo]) / ((c[hi] - c[lo]) || 1); o.x = a[0] + (b[0] - a[0]) * t; o.z = a[1] + (b[1] - a[1]) * t; return o; };
const Traffic = {
  build() {
    seed = 4321; const T = C.scene; this.cars = [];
    const XS = STREETS_X.map(([a, b]) => ({ c: (a + b) / 2, w: b - a })), ZS = STREETS_Z.map(([a, b]) => ({ c: (a + b) / 2, w: b - a }));
    const loops = [];
    for (let i = 0; i < XS.length; i++) for (let k = 0; k < XS.length; k++) {
      if (XS[k].c <= XS[i].c) continue; if (XS.some((m) => m.c > XS[i].c && m.c < XS[k].c)) continue;   // neighbouring streets only
      for (let j = 0; j < ZS.length - 1; j++) loops.push({ pts: [[XS[i].c, ZS[j].c], [XS[i].c, ZS[j + 1].c], [XS[k].c, ZS[j + 1].c], [XS[k].c, ZS[j].c]], ws: [XS[i].w, ZS[j + 1].w, XS[k].w, ZS[j].w] });   // round each block on the near side: nobody turns across anybody
    }
    // each block's lane as one smooth line, corners rounded, with the place to stop before each set of lights
    const lane = (L) => {
      const nr = (q) => [-(q.b[1] - q.a[1]) / q.l * q.off, (q.b[0] - q.a[0]) / q.l * q.off], P = L.map((q, k) => { const n0 = nr(L[(k + 3) % 4]), n1 = nr(q); return [q.a[0] + n0[0] + n1[0], q.a[1] + n0[1] + n1[1]]; }), pts = [], r = 7;
      P.forEach((p, k) => { const a = P[(k + 3) % 4], b = P[(k + 1) % 4], d1 = Math.hypot(a[0] - p[0], a[1] - p[1]), d2 = Math.hypot(b[0] - p[0], b[1] - p[1]), A = [p[0] + (a[0] - p[0]) / d1 * r, p[1] + (a[1] - p[1]) / d1 * r], B = [p[0] + (b[0] - p[0]) / d2 * r, p[1] + (b[1] - p[1]) / d2 * r]; for (let i = 0; i <= 12; i++) { const t = i / 12, u = 1 - t; pts.push([u * u * A[0] + 2 * u * t * p[0] + t * t * B[0], u * u * A[1] + 2 * u * t * p[1] + t * t * B[1]]); } });
      pts.push(pts[0].slice()); const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const lp = { segs: L, pts, cum, len: cum[cum.length - 1] }, o = {}; lp.stops = L.map((q) => { const n = nr(q), x = q.b[0] - (q.b[0] - q.a[0]) / q.l * 11 + n[0], z = q.b[1] - (q.b[1] - q.a[1]) / q.l * 11 + n[1]; let bs = 0, bd = 1e9; for (let s = 0; s < lp.len; s += 0.5) { laneAt(lp, s, o); const d = Math.hypot(o.x - x, o.z - z); if (d < bd) { bd = d; bs = s; } } return { s: bs, ew: Math.abs(q.b[0] - q.a[0]) > 1 }; }); return lp;
    };
    this.loops = loops.map(({ pts, ws }) => { const L = []; let len = 0; for (let k = 0; k < 4; k++) { const a = pts[k], b = pts[(k + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]); L.push({ a, b, l, s0: len, off: LANE(ws[k]) }); len += l; } return lane(L); });
    const kinds = ['car', 'car', 'car', 'suv', 'suv', 'taxi', 'car', 'bus', 'car', 'suv'], cols = [0xf2f2f0, 0x16181c, 0x9ea3a8, 0x6e1a20, 0x1f3556, 0x2f3a33, 0xb9a988, 0x4b555e, 0xd8d2c4, 0x7a7f86];
    const geos = {}; ['car', 'suv', 'taxi', 'bus'].forEach((k) => { geos[k] = carGeometry(k); });
    // at most two vehicles a block; how many are out depends on the hour (see step)
    const plan = []; this.loops.forEach((lp, li) => { const n = Math.max(1, Math.round(lp.len / 160)); for (let k = 0; k < n; k++) { const kind = RP(kinds); plan.push({ li, s: (k / n) * lp.len + RR(0, 20), kind, col: kind === 'taxi' ? 0xe9b80f : kind === 'bus' ? 0xb8302a : RP(cols), vmax: RR(9, 12.5), v: 0, rank: R(), L: kind === 'bus' ? 11.8 : 4.8, rect: { x1: 0, x2: 0, z1: 0, z2: 0, on: false, fl: -1 } }); } });
    plan.forEach((p) => C.colliders.push(p.rect));
    this.meshes = {}; const mat = envMat(carPaint(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.3 })));
    ['car', 'suv', 'taxi', 'bus'].forEach((k) => { const n = plan.filter((p) => p.kind === k).length; if (!n) return; const im = new THREE.InstancedMesh(geos[k], mat, n); im.castShadow = true; im.frustumCulled = false; T.add(im); this.meshes[k] = { im, i: 0 }; });
    const c = new THREE.Color();
    plan.forEach((p) => { const m = this.meshes[p.kind]; p.m = m.im; p.idx = m.i++; m.im.setColorAt(p.idx, c.set(p.col)); });
    Object.values(this.meshes).forEach((m) => { if (m.im.instanceColor) m.im.instanceColor.needsUpdate = true; });
    this.cars = plan; this.t = 0; this.M = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.p = new THREE.Vector3(); this.one = new THREE.Vector3(1, 1, 1); this.zero = new THREE.Vector3(0, 0, 0);
  },
  // the lights: east-west traffic goes, then north-south, with amber in between (30 s round)
  phase() { const t = this.t % 30; return t < 13 ? { ew: 'g', ns: 'r' } : t < 15 ? { ew: 'y', ns: 'r' } : t < 28 ? { ew: 'r', ns: 'g' } : { ew: 'r', ns: 'y' }; },
  // how busy the streets are: a quiet city, a little busier at rush hour, nearly empty after midnight
  density() { const h = window.TownPlus && TownPlus.Clock ? TownPlus.Clock.hour() % 24 : new Date().getHours(), we = window.TownPlus && TownPlus.Clock && TownPlus.Clock.weekend() ? 0.8 : 1;
    const d = h < 5 ? 0.2 : h < 7 ? 0.4 : h < 9.5 ? 0.85 : h < 16.5 ? 0.6 : h < 19 ? 0.85 : h < 22 ? 0.45 : 0.3; return d * we; },
  step(dt) {
    this.t += dt; this.tick = (this.tick || 0) + 1; const ph = this.phase();
    const sg = City.signals; if (sg) { const col = sg.geometry.attributes.color, n = col.count / 3, st = ph.ns; for (let i = 0; i < n; i++) { col.setXYZ(i * 3, st === 'r' ? 1 : 0.15, 0.04, 0.03); col.setXYZ(i * 3 + 1, st === 'y' ? 1 : 0.15, st === 'y' ? 0.7 : 0.1, 0.03); col.setXYZ(i * 3 + 2, 0.03, st === 'g' ? 1 : 0.12, st === 'g' ? 0.35 : 0.05); } col.needsUpdate = true; }
    const near = Math.hypot(C.camera.position.x - 3, C.camera.position.z + 430) < 760; if (!near) return;
    const dens = this.density(), touched = new Set(), byLoop = {}, qa = {}, qb = {};
    this.cars.forEach((car) => { car.on = car.rank < dens || (car.on && car.v > 0.5 && car.rank < dens + 0.08); if (car.on) (byLoop[car.li] = byLoop[car.li] || []).push(car); });
    this.cars.forEach((car) => {
      if (!car.on) { if (car.vis !== false) { this.M.compose(this.p.set(0, -50, 0), this.q.identity(), this.zero); car.m.setMatrixAt(car.idx, this.M); touched.add(car.m); car.vis = false; car.rect.on = false; } return; }
      car.vis = true; const lp = this.loops[car.li]; let line = 1e9, st = null; for (const q of lp.stops) { let d = q.s - car.s; if (d < -1.5) d += lp.len; if (d < line) { line = d; st = q; } }
      const light = st.ew ? ph.ew : ph.ns; let stopAt = Infinity; if (light !== 'g' && line < 32 && !(light === 'y' && line < 4)) stopAt = Math.max(0, line);
      let gap = Infinity; (byLoop[car.li] || []).forEach((o) => { if (o === car) return; let d = o.s - car.s; if (d < 0) d += lp.len; d -= (o.L + car.L) / 2; if (d < gap) gap = d; });
      // anything on the road ahead, looking along the very line this car will drive
      let block = Infinity; if (car.x != null) { if ((this.tick + car.idx) & 1 && car.hit != null) car.hit = Math.max(0, car.hit - car.v * dt); else car.hit = TM.clear(car, (u, q) => laneAt(lp, car.s + u, q), 1.9, car.L, 30, { ghost: true }); block = car.hit - 1.3; if (TM.boxed(car, line, car.hit, car.L)) stopAt = Math.min(stopAt, Math.max(0, line)); }
      // a siren behind or near: slow right down and edge over to the kerb
      const yieldNow = TM.yieldAt && car.x != null && TM.yieldAt(car.x, car.z); car.pull = lerp(car.pull || 0, yieldNow ? 1 : 0, Math.min(1, dt * 2));
      const room = Math.min(stopAt, gap - 3, block, yieldNow ? 0 : Infinity); if (room < block) car.by = null; TM.unlock(car, dt);
      if (car.bend == null || (this.tick + car.idx) % 5 === 0) car.bend = TM.bend((u, q) => laneAt(lp, car.s + u, q)); const want = room <= 0 ? 0 : Math.min(car.vmax, car.bend, Math.sqrt(2 * 3.2 * room));
      car.v += clamp(want - car.v, -7 * dt, 2.2 * dt); car.v = Math.max(0, car.v);
      car.s = (car.s + car.v * dt) % lp.len;
      laneAt(lp, car.s + car.L * 0.3, qa); laneAt(lp, car.s - car.L * 0.3, qb); car.h = Math.atan2(qa.x - qb.x, qa.z - qb.z);   // it sits on its two axles, so it swings round a corner the way a car does
      const x = (qa.x + qb.x) / 2 - Math.cos(car.h) * car.pull * 1.3, z = (qa.z + qb.z) / 2 + Math.sin(car.h) * car.pull * 1.3;
      this.M.compose(this.p.set(x, deckY(x, z), z), this.q.setFromEuler(this.e.set(0, car.h, 0)), this.one); car.m.setMatrixAt(car.idx, this.M); touched.add(car.m);
      car.x = x; car.z = z; const ex = Math.abs(Math.sin(car.h)) * car.L / 2 + Math.abs(Math.cos(car.h)) * 1.0, ez = Math.abs(Math.cos(car.h)) * car.L / 2 + Math.abs(Math.sin(car.h)) * 1.0;
      const r = car.rect; r.on = true; r.x1 = x - ex; r.x2 = x + ex; r.z1 = z - ez; r.z2 = z + ez;
    });
    touched.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
  },
};
TM.carShape = carGeometry;

/* ════════════════════ THE BRIDGE: city to airport over the bay ════════════════════ */
const Bridge = {
  build() {
    const T = C.scene, x0 = BRIDGE.x0, x1 = ISLAND.x1, z = BRIDGE.z, hw = BRIDGE.w / 2, parts = [], deckTop = [], N = Math.ceil((x0 - x1) / 4);
    // the deck: road on top, a concrete box girder under it
    const road = new Builder();
    for (let i = 0; i < N; i++) {
      const xa = x0 - i * (x0 - x1) / N, xb = x0 - (i + 1) * (x0 - x1) / N, ya = bridgeY(xa), yb = bridgeY(xb);
      road.quad([xa, ya, z - hw], [xb, yb, z - hw], [xb, yb, z + hw], [xa, ya, z + hw], [0, 0], [1, 0], [1, 1], [0, 1], [1, 1, 1], 0, 0);
      [-1, 1].forEach((s) => { const zz = z + s * hw; road.quad([xa, ya, zz], [xb, yb, zz], [xb, yb - 1.6, zz], [xa, ya - 1.6, zz], [0, 0], [0, 0], [0, 0], [0, 0], [0.7, 0.7, 0.68], 3, 0); });
      road.quad([xa, ya - 1.6, z + hw], [xa, ya - 1.6, z - hw], [xb, yb - 1.6, z - hw], [xb, yb - 1.6, z + hw], [0, 0], [0, 0], [0, 0], [0, 0], [0.55, 0.55, 0.54], 3, 0);
    }
    // fix the winding of the side walls so they face outwards
    const dg = road.geometry(), pos = dg.attributes.position, nor = dg.attributes.normal;
    const asp = new THREE.MeshStandardMaterial({ map: asphaltTex(), roughness: 0.9 }); asp.map.wrapS = asp.map.wrapT = THREE.RepeatWrapping; envMat(asp).envMapIntensity = 0.22; TM.wetMats.push(asp);
    // top: asphalt; the rest: concrete (two meshes from one builder: split by style)
    const top = [], rest = []; for (let i = 0; i < pos.count; i += 3) { (dg.attributes.aStyle.getX(i) === 0 ? top : rest).push(i); }
    const sub = (ids, uvs) => { const g = new THREE.BufferGeometry(), P = [], Nn = [], U = []; ids.forEach((i) => { for (let k = 0; k < 3; k++) { P.push(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k)); Nn.push(nor.getX(i + k), nor.getY(i + k), nor.getZ(i + k)); U.push(pos.getX(i + k) / 8, pos.getZ(i + k) / 8); } }); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); return g; };
    const topM = new THREE.Mesh(sub(top), asp); topM.receiveShadow = true; T.add(topM);
    const restM = new THREE.Mesh(sub(rest), new THREE.MeshStandardMaterial({ color: 0xa8a6a0, roughness: 0.85, side: THREE.DoubleSide })); restM.castShadow = true; T.add(restM);
    // lane lines, kerbs, railings and lamps along the deck
    for (let x = x0 - 3; x > x1 + 3; x -= 9) { const y = bridgeY(x); parts.push([new THREE.BoxGeometry(4.5, 0.03, 0.15), 0xf4f4ef, x, y + 0.03, z, 0, 0, Math.atan2(bridgeY(x - 2) - bridgeY(x + 2), -4)]); }
    for (let x = x0 - 1; x > x1 + 1; x -= 2.5) { const y = bridgeY(x); [-1, 1].forEach((s) => parts.push([new THREE.BoxGeometry(0.08, 1.1, 0.08), 0x8a9096, x, y + 0.55, z + s * (hw - 0.2)])); }
    for (let x = x0; x > x1; x -= 3) { const xb = Math.max(x - 3, x1), ya = bridgeY(x), yb = bridgeY(xb), L = Math.hypot(x - xb, yb - ya), a = Math.atan2(yb - ya, -(x - xb)); [-1, 1].forEach((s) => { parts.push([new THREE.BoxGeometry(L, 0.08, 0.1), 0x9aa0a6, (x + xb) / 2, (ya + yb) / 2 + 1.1, z + s * (hw - 0.2), 0, 0, a], [new THREE.BoxGeometry(L, 0.3, 0.35), 0xb8b4aa, (x + xb) / 2, (ya + yb) / 2 + 0.15, z + s * (hw - 1.4), 0, 0, a]); }); }
    this.lampsList = [];
    for (let x = x0 - 10; x > x1 + 5; x -= 30) { const y = bridgeY(x); [-1, 1].forEach((s) => { parts.push([new THREE.CylinderGeometry(0.09, 0.12, 9, 8), 0x50555a, x, y + 4.5, z + s * (hw - 0.6)], [new THREE.BoxGeometry(0.4, 0.12, 2), 0x30343a, x, y + 9, z + s * (hw - 1.4)]); this.lampsList.push([x, y + 8.85, z + s * (hw - 2.2)]); }); }
    // piers in the water, and one tall A-frame pylon with a fan of stay cables
    const PX = (x0 + x1) / 2, PH = 78;
    for (let x = x0 - 30; x > x1 + 20; x -= 34) { if (Math.abs(x - PX) < 20) continue; const y = bridgeY(x); parts.push([new THREE.CylinderGeometry(1.3, 1.6, y + 6, 14), 0x9c9a94, x, (y - 6) / 2 - 1.6, z]); }
    const py = bridgeY(PX);
    [-1, 1].forEach((s) => { const legB = new THREE.Vector3(PX, -4, z + s * (hw + 3)), legT = new THREE.Vector3(PX, PH, z + s * 1.2), d = legT.clone().sub(legB), L = d.length(), m = legB.clone().add(legT).multiplyScalar(0.5); const g = new THREE.BoxGeometry(2.4, L, 3.2); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); const e = new THREE.Euler().setFromQuaternion(q); parts.push([g, 0xd2cfc6, m.x, m.y, m.z, e.x, e.y, e.z]); });
    parts.push([new THREE.BoxGeometry(2.6, 2.4, hw * 2 + 6), 0xd2cfc6, PX, py - 2.6, z], [new THREE.BoxGeometry(3, 8, 3.2), 0xd2cfc6, PX, PH + 2, z], [new THREE.BoxGeometry(5, 6, hw * 2 + 10), 0x9c9a94, PX, -3, z]);
    const m = new THREE.Mesh(mergeParts(parts), envMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.25 }))); m.castShadow = true; T.add(m);
    const cab = []; for (let k = 1; k <= 11; k++) { [-1, 1].forEach((dir) => { const x = PX + dir * k * 10.5; if (x > x0 - 4 || x < x1 + 4) return; const y = bridgeY(x); [-1, 1].forEach((s) => { cab.push(PX, PH - 2 - k * 2.6, z + s * 1.2, x, y + 0.4, z + s * (hw - 0.4)); }); }); }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(cab, 3)); const cl = new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: 0xe8e8e4 })); T.add(cl);
    BEACONS.push([PX, PH + 6.2, z]);
    // walkers stay on the deck
    C.colliders.push({ x1, x2: x0 + 1, z1: z - hw - 0.6, z2: z - hw + 0.1, on: true, fl: -1 }, { x1, x2: x0 + 1, z1: z + hw - 0.1, z2: z + hw + 0.6, on: true, fl: -1 });
    if (window.TownHeroes && TownHeroes.addSolids) TownHeroes.addSolids([{ x1: PX - 2, x2: PX + 2, z1: z - hw - 4, z2: z + hw + 4, top: PH + 5 }]);
  },
};

/* ════════════════════ SEASIDE INTERNATIONAL ════════════════════ */
const AP = {
  rwX: -560, rwW: 45, rwN: -1110, rwS: -100,          // runway 18/36, north end and south end
  twX: -470, twW: 23,                                   // the parallel taxiway
  links: [-1090, -830, -620, -380, -125],               // taxiway links into the runway
  apron: { x0: -458, x1: -404, z0: -800, z1: -500 },
  term: { x0: -404, x1: -382, z0: -800, z1: -500 },
  stands: [-770, -710, -650, -590],                     // jet-bridge gates (z of each stand's centre line)
  remote: -535,                                          // a stand with stairs for the turboprop
  ga: { x0: -458, x1: -364, z0: -360, z1: -230 },       // general aviation apron: the Skyhawk and the helicopter
  y: ISLAND.deck,
};
TM.AP = AP; TM.flyMine = (type) => { const a = OPS.list.find((p) => p.mine && p.type === type); if (!a || a.player || C.ride) return false; if (a.leftAt) { a.leftAt = 0; resetHome(a); } takeControl(a); return true; };
TM.MAP = { CITY, ND, STREETS_X, STREETS_Z, BLOCKS_X, BLOCKS_Z, XRANGE, ZRANGE, SW, AV, HARB, STAD, BRIDGE, ISLAND, AP, SOLIDS, TOWERS, NWALL, park: () => City.park, spire: () => City.spire };   // for the map and the other plug-ins
TM.phase = () => Traffic.phase();
TM.trafficCars = () => (Traffic.cars || []).filter((c) => c.on && c.x != null);
TM.trafficDensity = () => Traffic.density();
/* ── who is on the road ──
   you, the city's cars, buses, vans, trams and the town's cars, each as a row of circles that knows whose it is.
   clear(): how far the nose can go along its own line before it meets something; `by` is who is in the way */
const AR = [], POOL = [], NEAR = [], cq = {}; let arN = 0, arT = -1;
const ob = (x, z, r, ref, gh) => { const o = POOL[arN] || (POOL[arN] = {}); o.x = x; o.z = z; o.r = r; o.ref = ref; o.gh = gh == null ? null : gh; AR[arN++] = o; };
const row = (x, z, h, L, W, ref) => { const r = W / 2 + 0.1, e = Math.max(0, L / 2 - r), n = e < 0.7 ? 1 : Math.ceil(2 * e / (r * 1.7)) + 1, sx = Math.sin(h), sz = Math.cos(h); for (let k = 0; k < n; k++) { const t = n === 1 ? 0 : -e + 2 * e * k / (n - 1); ob(x + sx * t, z + sz * t, r, ref); } };
TM.around = () => {
  if (arT === Traffic.tick) return AR; arT = Traffic.tick; arN = 0; const P = C.player; ob(P.x, P.z, C.ride && (C.ride.car || C.ride.job) ? 1.6 : 0.6, 'me');
  (TM.Drivers || []).forEach((d) => { if (d.hidden || !d.path) return; row(d.x, d.z, d.h || 0, d.tram ? 8 : d.m.L, d.m.W, d.tram || d); if (d.tram && d.lead && d.v > 1) { const T = d.tram, h = T.h || 0, x = T.cross; for (let u = 1.5; u < 1 + d.v * (x ? 3 : 1.8); u += 2.2) { T.ahead(u, cq); ob(cq.x, cq.z, 1.3, T, x ? 99 : h); } } });   // a moving tram also claims the track just ahead of it
  (Traffic.cars || []).forEach((c) => { if (c.on && c.x != null) row(c.x, c.z, c.h || 0, c.L, 1.9, c); });
  if (C.TOWN && C.TOWN.cars) C.TOWN.cars.forEach((c) => ob(c.pos.x, c.pos.z, 1.2, c));
  AR.length = arN; return AR;
};
TM.clear = (me, at, W, L, max, o) => {
  me.by = null; NEAR.length = 0; const R = (max + L / 2 + 4) ** 2, own = Traffic.cars && me.li != null ? me.li : -1;
  for (const q of TM.around()) { if (q.ref === me || (q.ref === 'me' && o && o.mine) || (me.free > 0 && me.skip && me.skip.includes(q.ref)) || (own >= 0 && q.ref && q.ref.li === own)) continue; const dx = q.x - me.x, dz = q.z - me.z; if (dx * dx + dz * dz > R) continue; if (q.gh != null && (!(o && o.ghost) || (q.gh !== 99 && Math.cos(q.gh - (me.h || 0)) > 0.6))) continue; NEAR.push(q); }
  if (!NEAR.length) return Infinity; const nose = L / 2;
  for (let u = 0.4; u <= max; u += 1.5) {
    at(nose + u - W / 2, cq); let w = null; for (const q of NEAR) { const r = W / 2 + q.r + 0.15, dx = q.x - cq.x, dz = q.z - cq.z; if (dx * dx + dz * dz < r * r) { w = q; break; } } if (!w) continue;
    me.by = w.ref; for (let b = u - 1.2; b < u; b += 0.3) { at(nose + b - W / 2, cq); const r = W / 2 + w.r + 0.15; if ((w.x - cq.x) ** 2 + (w.z - cq.z) ** 2 < r * r) return Math.max(0, b); } return u;
  }
  return Infinity;
};
// how fast the bends ahead can be taken, allowing for the distance left to slow down in
const BA = {}, BB = {};
TM.bend = (at) => { let v = 99, h0 = null; for (let u = 0; u <= 25; u += 5) { at(u, BA); at(u + 1, BB); const h = Math.atan2(BB.x - BA.x, BB.z - BA.z); if (Math.hypot(BB.x - BA.x, BB.z - BA.z) < 0.3) break; if (h0 != null) { const d = Math.abs(wrapA(h - h0)); if (d > 0.08) v = Math.min(v, Math.sqrt(2.3 * 5 / d + 3.4 * Math.max(0, u - 6))); } h0 = h; } return v; };
// never sit across a junction: wait at the line until there is room on the far side
TM.boxed = (me, line, hit, L) => line > -1 && line < 14 && hit > line + 1 && hit < line + 21 + L && me.by && me.by !== 'me' && (me.by.v || 0) < 1.2;
// a ring of vehicles each waiting for the next would wait for ever: one of them goes
TM.unlock = (me, dt) => {
  if (me.free > 0) { me.free -= dt; return; } if (me.v > 0.2 || !me.by || me.by === 'me') { me.lk = 0; return; }
  const ring = []; let q = me.by; while (q && q !== 'me' && q !== me && ring.length < 12) { ring.push(q); q = q.by; }
  me.lk = q === me ? (me.lk || 0) + dt : 0; if (me.lk > 1.5) { me.free = 6; me.skip = ring; me.by = null; me.lk = 0; }
};
// for buses, taxis and trucks: how far ahead is a red light's stop line (Infinity if the way is clear)
TM.signalStop = (x, z, hx, hz, any) => {   // any: the next line whatever the lights say
  if (x < CITY.x0 - 1 || x > CITY.x1 + 1 || z < STAD - 1 || z > CITY.z1 + 1) return Infinity;
  const ph = Traffic.phase(), alongZ = Math.abs(hz) > Math.abs(hx);
  if (alongZ) { if (ph.ns === 'g' && !any) return Infinity; let best = Infinity; STREETS_X.forEach(([a, b]) => { if (x < a || x > b) return; STREETS_Z.forEach(([za, zb]) => { const [x0, x1] = ZRANGE(za); if (x0 > a || x1 < b) return; const edge = hz > 0 ? za : zb, d = (edge - z) * Math.sign(hz) - 4.6; if (d > -0.5 && d < 40 && (any || !(ph.ns === 'y' && d < 5))) best = Math.min(best, Math.max(0, d)); }); }); return best; }
  if (ph.ew === 'g' && !any) return Infinity; let best = Infinity;
  STREETS_Z.forEach(([za, zb]) => { if (z < za || z > zb) return; STREETS_X.forEach(([a, b]) => { const [z0, z1] = XRANGE(a); if (za < z0 - 1 || za > z1) return; const edge = hx > 0 ? a : b, d = (edge - x) * Math.sign(hx) - 4.6; if (d > -0.5 && d < 40 && (any || !(ph.ew === 'y' && d < 5))) best = Math.min(best, Math.max(0, d)); }); }); return best;
};
const Airport = {
  build() {
    const T = C.scene, y = AP.y;
    // the island: grass on a concrete deck, edged with rock armour going down into the sea
    const isl = new THREE.Mesh(new THREE.BoxGeometry(ISLAND.x1 - ISLAND.x0, 6, ISLAND.z1 - ISLAND.z0), new THREE.MeshStandardMaterial({ color: 0x8f8c84, roughness: 0.9 }));
    isl.position.set((ISLAND.x0 + ISLAND.x1) / 2, y - 3, (ISLAND.z0 + ISLAND.z1) / 2); T.add(isl);
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(ISLAND.x1 - ISLAND.x0 - 2, ISLAND.z1 - ISLAND.z0 - 2), new THREE.MeshStandardMaterial({ map: grassTex(), roughness: 0.95 })); grass.material.map.wrapS = grass.material.map.wrapT = THREE.RepeatWrapping; grass.material.map.repeat.set(40, 120);
    grass.rotation.x = -PI / 2; grass.position.set((ISLAND.x0 + ISLAND.x1) / 2, y + 0.01, (ISLAND.z0 + ISLAND.z1) / 2); grass.receiveShadow = true; T.add(grass);
    this.rocks();
    this.pavement(); this.buildings(); this.lights(); this.vehicles();
    // walkers: keep to the island; the whole airfield is yours to wander
    const cl = C.colliders, w = (x1, z1, x2, z2) => cl.push({ x1, x2, z1, z2, on: true, fl: -1 });
    w(ISLAND.x0 - 2, ISLAND.z0 - 2, ISLAND.x1 + 2, ISLAND.z0); w(ISLAND.x0 - 2, ISLAND.z1, ISLAND.x1 + 2, ISLAND.z1 + 2); w(ISLAND.x0 - 2, ISLAND.z0, ISLAND.x0, ISLAND.z1);
    w(ISLAND.x1, ISLAND.z0, ISLAND.x1 + 2, BRIDGE.z - BRIDGE.w / 2 - 0.4); w(ISLAND.x1, BRIDGE.z + BRIDGE.w / 2 + 0.4, ISLAND.x1 + 2, ISLAND.z1);
  },
  rocks() {
    // a ring of tumbled rock armour round the island's edge
    seed = 555; const parts = [], g = new THREE.DodecahedronGeometry(1, 0), x0 = ISLAND.x0, x1 = ISLAND.x1, z0 = ISLAND.z0, z1 = ISLAND.z1;
    const edge = (ax, az, bx, bz, nx, nz) => { const L = Math.hypot(bx - ax, bz - az), n = Math.floor(L / 2.2); for (let i = 0; i < n; i++) { const t = (i + R()) / n, x = lerp(ax, bx, t), z = lerp(az, bz, t); for (let k = 0; k < 2; k++) { const o = RR(0.5, 4), s = RR(0.9, 1.9); parts.push([g, R() < 0.5 ? 0x8a857a : 0x6f6a62, x + nx * o, AP.y - 0.6 - o * 0.55, z + nz * o, R() * 3, R() * 3, R() * 3, s, s * RR(0.6, 1), s]); } } };
    edge(x0, z0, x1, z0, 0, -1); edge(x0, z1, x1, z1, 0, 1); edge(x0, z0, x0, z1, -1, 0);
    edge(x1, z0, x1, BRIDGE.z - 12, 1, 0); edge(x1, BRIDGE.z + 12, x1, z1, 1, 0);
    const m = new THREE.Mesh(mergeParts(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true })); C.scene.add(m);
  },
  pavement() {
    const T = C.scene, y = AP.y;
    // the runway: grooved asphalt with its full set of markings, painted by the shader
    const rw = new THREE.Mesh(new THREE.PlaneGeometry(AP.rwW, AP.rwS - AP.rwN), runwayMat()); rw.rotation.x = -PI / 2; rw.position.set(AP.rwX, y + 0.03, (AP.rwN + AP.rwS) / 2); rw.receiveShadow = true; T.add(rw);
    // taxiway, links, apron and the GA apron
    const tw = new THREE.MeshStandardMaterial({ map: asphaltTex(), roughness: 0.9 }); tw.map.wrapS = tw.map.wrapT = THREE.RepeatWrapping; envMat(tw).envMapIntensity = 0.22; TM.wetMats.push(tw);
    const conc = new THREE.MeshStandardMaterial({ map: concreteTex(), roughness: 0.85 }); conc.map.wrapS = conc.map.wrapT = THREE.RepeatWrapping;
    const slab = (mat, x0, x1, z0, z1, yy, rep) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (x1 - x0) / rep, uv.getY(i) * (z1 - z0) / rep); const m = new THREE.Mesh(g, mat); m.rotation.x = -PI / 2; m.position.set((x0 + x1) / 2, yy, (z0 + z1) / 2); m.receiveShadow = true; T.add(m); };
    slab(tw, AP.twX - AP.twW / 2, AP.twX + AP.twW / 2, AP.rwN + 10, AP.rwS - 15, y + 0.025, 10);
    AP.links.forEach((z) => slab(tw, AP.rwX + AP.rwW / 2 - 1, AP.twX - AP.twW / 2 + 1, z - 11, z + 11, y + 0.024, 10));
    slab(conc, AP.apron.x0, AP.apron.x1, AP.apron.z0, AP.apron.z1, y + 0.027, 6);
    slab(tw, AP.twX + AP.twW / 2 - 1, AP.apron.x0 + 1, AP.apron.z0 + 10, AP.apron.z1 - 10, y + 0.026, 10);
    slab(conc, AP.ga.x0, AP.ga.x1, AP.ga.z0, AP.ga.z1, y + 0.027, 6);
    slab(tw, AP.twX + AP.twW / 2 - 1, AP.ga.x0 + 1, AP.ga.z0 + 20, AP.ga.z1 - 20, y + 0.026, 10);
    // landside road and car park
    slab(tw, -382, -362, AP.term.z0 - 10, BRIDGE.z + BRIDGE.w / 2, y + 0.03, 8);
    slab(tw, -404, -362, -440, -400, y + 0.028, 8);
    // painted lines: taxiway centre lines (yellow), stand lead-ins, car park bays
    const lines = [], Y = y + 0.045;
    const ln = (x0, z0, x1, z1, w, col) => { const L = Math.hypot(x1 - x0, z1 - z0); lines.push([new THREE.BoxGeometry(w, 0.02, L), col, (x0 + x1) / 2, Y, (z0 + z1) / 2, 0, Math.atan2(x1 - x0, z1 - z0), 0]); };
    ln(AP.twX, AP.rwN + 10, AP.twX, AP.rwS - 15, 0.3, 0xf2c21b);
    AP.links.forEach((z) => ln(AP.rwX + AP.rwW / 2 + 2, z, AP.twX, z, 0.3, 0xf2c21b));
    AP.stands.concat([AP.remote]).forEach((z) => { ln(AP.twX, z, AP.apron.x1 - 3, z, 0.3, 0xf2c21b); ln(AP.apron.x1 - 9, z - 6, AP.apron.x1 - 9, z + 6, 0.3, 0xf2c21b); ln(AP.apron.x0 + 2, z - 25, AP.apron.x1 - 2, z - 25, 0.2, 0xe03a2a); });
    [-300, -265].forEach((z) => ln(AP.twX, z, AP.ga.x1 - 8, z, 0.3, 0xf2c21b));
    for (let x = -402; x < -364; x += 2.7) { ln(x, -438, x, -428, 0.12, 0xf0f0f0); ln(x, -412, x, -402, 0.12, 0xf0f0f0); }
    // the helipad on the GA apron
    lines.push([new THREE.CylinderGeometry(9, 9, 0.02, 40), 0x2d4a2d, -380, Y - 0.01, -250]);
    const lm = new THREE.Mesh(mergeParts(lines), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 })); T.add(lm);
    const [cv, g] = C.mkCanvas(256, 256); g.strokeStyle = '#f2f2f2'; g.lineWidth = 10; g.beginPath(); g.arc(128, 128, 112, 0, 7); g.stroke(); g.fillStyle = '#f2f2f2'; g.font = '900 150px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('H', 128, 136);
    const hp = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshBasicMaterial({ map: C.canvasTex(cv), transparent: true, depthWrite: false })); hp.rotation.x = -PI / 2; hp.position.set(-380, Y + 0.01, -250); T.add(hp); const hp2 = hp.clone(); hp2.scale.setScalar(0.86); hp2.position.set(-384, Y + 0.03, -346); T.add(hp2);
    AP.heli = { x: -380, z: -250 }; AP.tours = { x: -384, z: -346 };
  },
  buildings() {
    seed = 2024; const B = new Builder(), y = AP.y, t = AP.term;
    // the terminal: a long glass hall under a gently waving roof
    const tw = [[t.x0, t.z0], [t.x1, t.z0], [t.x1, t.z1], [t.x0, t.z1]];
    B.walls(tw.map(([x, z]) => [x, z]), y, y + 5.2, [0.55, 0.6, 0.64], 4, 3); B.walls(tw, y + 5.2, y + 15, [0.4, 0.52, 0.6], 0, 7);
    const roof = new Builder(), RN = 60;
    for (let i = 0; i < RN; i++) { const za = lerp(t.z0 - 4, t.z1 + 4, i / RN), zb = lerp(t.z0 - 4, t.z1 + 4, (i + 1) / RN), ya = y + 16 + Math.sin(i / RN * PI * 3) * 1.4, yb = y + 16 + Math.sin((i + 1) / RN * PI * 3) * 1.4;
      roof.quad([t.x0 - 6, ya - 1.2, za], [t.x0 - 6, ya - 1.2, zb], [t.x1 + 5, yb, zb], [t.x1 + 5, ya, za], [0, 0], [0, 0], [0, 0], [0, 0], [0.6, 0.62, 0.64], 3, 0);
      roof.quad([t.x0 - 6, ya - 1.2, za], [t.x1 + 5, ya, za], [t.x1 + 5, yb, zb], [t.x0 - 6, ya - 1.2, zb], [0, 0], [0, 0], [0, 0], [0, 0], [0.7, 0.62, 0.5], 3, 0); }
    // the control tower: a tapering shaft and a glass cab
    const TX = -385, TZ = -380; this.tower = { x: TX, z: TZ };
    B.walls(ellipsePts(4.2, 4.2, 20).map(([x, z]) => [x + TX, z + TZ]), y, y + 40, [0.84, 0.82, 0.78], 2, 11); B.walls(ellipsePts(7, 7, 8).map(([x, z]) => [x + TX, z + TZ]), y + 40, y + 41.5, [0.75, 0.74, 0.72], 3, 11);
    B.walls(ellipsePts(6.6, 6.6, 8).map(([x, z]) => [x + TX, z + TZ]), y + 41.5, y + 46, [0.18, 0.3, 0.32], 5, 11); B.walls(ellipsePts(7.4, 7.4, 8).map(([x, z]) => [x + TX, z + TZ]), y + 46, y + 47.2, [0.8, 0.8, 0.78], 3, 11); B.cap(ellipsePts(7.4, 7.4, 8).map(([x, z]) => [x + TX, z + TZ]), y + 47.2, [0.6, 0.6, 0.6], 3, 11);
    B.walls(xform(roundRect(18, 14, 0.5), TX - 16, TZ), y, y + 8, [0.8, 0.78, 0.74], 2, 12); B.cap(xform(roundRect(18, 14, 0.5), TX - 16, TZ), y + 8, [0.5, 0.5, 0.5], 3, 12);
    // hangars with curved roofs and open doors
    this.hangars = [];
    [[-430, -335], [-430, -290]].forEach(([hx, hz], i) => { void i; });
    const hang = (hx, hz, wd, dp) => { B.walls(xform(roundRect(wd, dp, 0.2), hx, hz), y, y + 2, [0.7, 0.72, 0.74], 2, 21); this.hangars.push({ x: hx, z: hz, w: wd, d: dp }); };
    hang(-421, -340, 38, 40);
    // fuel farm and a couple of service sheds
    B.box(-372, y, -150, 18, 7, 26, [0.78, 0.76, 0.7], 6, 31); B.cap(xform(roundRect(18, 26, 0), -372, -150), y + 7, [0.45, 0.45, 0.45], 3, 31);
    const m = new THREE.Mesh(B.geometry(), facadeMat()); m.castShadow = true; m.receiveShadow = true; C.scene.add(m);
    const rm = new THREE.Mesh(roof.geometry(), facadeMat()); rm.material.side = THREE.DoubleSide; rm.castShadow = true; C.scene.add(rm);
    // hangar roofs: corrugated half-barrels
    const hp = [];
    this.hangars.forEach((h) => { const g = new THREE.CylinderGeometry(h.w / 2, h.w / 2, h.d, 32, 1, true, -PI / 2, PI); g.rotateX(PI / 2); const pos = g.attributes.position; for (let i = 0; i < pos.count; i++) { pos.setY(i, pos.getY(i) * 0.62); } g.computeVertexNormals(); hp.push([g, 0xc9ccd0, h.x, y + 2, h.z]);
      const back = new THREE.CircleGeometry(h.w / 2, 32, 0, PI); const bp = back.attributes.position; for (let i = 0; i < bp.count; i++) bp.setY(i, bp.getY(i) * 0.62); hp.push([back, 0xb8bcc0, h.x, y + 2, h.z - h.d / 2 + 0.05, 0, 0, 0]); });
    // fuel tanks, the tower's antennas and its radar mast
    [[-410, -125], [-410, -103], [-392, -125], [-392, -103]].forEach(([x, z]) => { hp.push([new THREE.CylinderGeometry(7, 7, 9, 28), 0xe8e8e4, x, y + 4.5, z], [new THREE.CylinderGeometry(7.1, 7.1, 0.5, 28), 0xb8b8b4, x, y + 9.1, z]); });
    hp.push([new THREE.CylinderGeometry(0.12, 0.12, 8, 6), 0x9aa0a6, TX + 2, y + 51, TZ], [new THREE.CylinderGeometry(0.1, 0.1, 5, 6), 0x9aa0a6, TX - 3, y + 49.5, TZ + 1]);
    hp.push([new THREE.CylinderGeometry(0.5, 0.7, 16, 10), 0xd8d8d4, -370, y + 8, -392]);
    const hm = new THREE.Mesh(mergeParts(hp), envMat(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }))); hm.castShadow = true; C.scene.add(hm);
    // the radar: a slatted reflector spinning on its mast
    const rad = new THREE.Mesh(mergeParts([[new THREE.BoxGeometry(6, 1.4, 0.3), 0xe8e8e4, 0, 0, 0.4], [new THREE.BoxGeometry(0.6, 0.8, 0.8), 0x707070, 0, -0.4, 0]]), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }));
    rad.position.set(-370, y + 16.6, -392); C.scene.add(rad); this.radar = rad;
    // jet bridges: a rotunda at the terminal, a telescoping tunnel to each aircraft door
    const jb = []; this.bridges = [];
    AP.stands.forEach((z) => { const rx = t.x0 - 4, rz = z - 14; jb.push([new THREE.CylinderGeometry(2, 2, 4.4, 16), 0xd8dadc, rx, y + 4, rz], [new THREE.CylinderGeometry(0.4, 0.4, 2, 8), 0x707478, rx, y + 0.9, rz]);
      const dx = -424, dz = z - 2.6, L = Math.hypot(dx - rx, dz - rz), a = Math.atan2(dx - rx, dz - rz);
      jb.push([new THREE.BoxGeometry(3, 3.1, L), 0xe2e4e6, (rx + dx) / 2, y + 4.4, (rz + dz) / 2, 0, a, 0], [new THREE.BoxGeometry(0.25, 2.6, 0.25), 0x45484c, lerp(rx, dx, 0.75), y + 1.6, lerp(rz, dz, 0.75)], [new THREE.BoxGeometry(2.4, 0.5, 0.9), 0x303236, lerp(rx, dx, 0.75), y + 0.4, lerp(rz, dz, 0.75), 0, a, 0]);
      this.bridges.push({ z, rx, rz, dx, dz }); });
    const jm = new THREE.Mesh(mergeParts(jb), envMat(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.4, roughness: 0.45 }))); jm.castShadow = true; C.scene.add(jm);
    // signs: the airport's name over the landside entrance
    const [cv, g] = C.mkCanvas(1024, 128); g.fillStyle = 'rgba(0,0,0,0)'; g.clearRect(0, 0, 1024, 128); g.fillStyle = '#f4f4f4'; g.font = '700 74px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SEASIDE INTERNATIONAL  ✈', 512, 66);
    const sg = new THREE.Mesh(new THREE.PlaneGeometry(40, 5), new THREE.MeshBasicMaterial({ map: C.canvasTex(cv), transparent: true })); sg.position.set(t.x1 + 0.3, y + 11.5, (t.z0 + t.z1) / 2); sg.rotation.y = PI / 2; C.scene.add(sg);
    const [cv2, g2] = C.mkCanvas(512, 128); g2.fillStyle = '#1f3a5a'; g2.fillRect(0, 0, 512, 128); g2.fillStyle = '#fff'; g2.font = '700 56px system-ui,sans-serif'; g2.textAlign = 'center'; g2.textBaseline = 'middle'; g2.fillText('✈  Departures', 256, 66);
    const dp = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.5), new THREE.MeshBasicMaterial({ map: C.canvasTex(cv2) })); dp.position.set(t.x1 + 0.35, y + 4, -645); dp.rotation.y = PI / 2; C.scene.add(dp);
    TM.checkIn = { x: t.x1 + 2.5, z: -645 };
    // solid for walkers and heroes
    const sol = [{ x1: t.x0, x2: t.x1, z1: t.z0, z2: t.z1, top: y + 16 }, { x1: TX - 4.5, x2: TX + 4.5, z1: TZ - 4.5, z2: TZ + 4.5, top: y + 47 }, { x1: TX - 25, x2: TX - 7, z1: TZ - 7, z2: TZ + 7, top: y + 8 }];
    this.hangars.forEach((h) => sol.push({ x1: h.x - h.w / 2, x2: h.x + h.w / 2, z1: h.z - h.d / 2, z2: h.z + h.d / 2, top: y + 2 + h.w * 0.31 }));
    [[-410, -125], [-410, -103], [-392, -125], [-392, -103]].forEach(([x, z]) => sol.push({ x1: x - 6.5, x2: x + 6.5, z1: z - 6.5, z2: z + 6.5, top: y + 9.3 }));
    sol.push({ x1: -381, x2: -363, z1: -163, z2: -137, top: y + 7 });
    sol.forEach((b) => C.colliders.push({ x1: b.x1, x2: b.x2, z1: b.z1, z2: b.z2, on: true, fl: -1 }));
    if (window.TownHeroes && TownHeroes.addSolids) TownHeroes.addSolids(sol.concat([{ x1: ISLAND.x0, x2: ISLAND.x1, z1: ISLAND.z0, z2: ISLAND.z1, top: y }]));
  },
  lights() {
    // runway edge lights, threshold bars, taxiway blues, the approach lights on piers out into the sea, PAPIs
    const P = [], Cc = [], y = AP.y + 0.35, add = (x, yy, z, c) => { P.push(x, yy, z); Cc.push(c[0], c[1], c[2]); };
    for (let z = AP.rwN; z <= AP.rwS; z += 50) { add(AP.rwX - AP.rwW / 2 - 1, y, z, [1, 0.95, 0.85]); add(AP.rwX + AP.rwW / 2 + 1, y, z, [1, 0.95, 0.85]); }
    for (let x = AP.rwX - 20; x <= AP.rwX + 20; x += 4) { add(x, y, AP.rwS + 1, [0.3, 1, 0.4]); add(x, y, AP.rwN - 1, [1, 0.2, 0.15]); }
    for (let z = AP.rwN + 10; z <= AP.rwS - 15; z += 40) { add(AP.twX - AP.twW / 2 - 0.5, y, z, [0.25, 0.4, 1]); add(AP.twX + AP.twW / 2 + 0.5, y, z, [0.25, 0.4, 1]); }
    this.staticLights = new THREE.Points(geoPC(P, Cc), new THREE.PointsMaterial({ size: 2.2, vertexColors: true, map: TM.glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.4 })); this.staticLights.frustumCulled = false; C.scene.add(this.staticLights);
    // the approach light bars on piers south of the runway, over the water
    const ap = [], pier = [];
    for (let k = 1; k <= 14; k++) { const z = AP.rwS + k * 30; if (z > ISLAND.z1 - 2) pier.push([new THREE.CylinderGeometry(0.25, 0.3, 6, 6), 0x8a8a8a, AP.rwX, 0, z], [new THREE.BoxGeometry(10, 0.3, 0.4), 0x8a8a8a, AP.rwX, AP.y + 0.45, z]); for (let x = -3; x <= 3; x++) ap.push([AP.rwX + x * 1.5, AP.y + 0.6, z]); }
    this.rabbit = ap; const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(ap.flat(), 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(ap.length * 3).fill(1), 3));
    this.rabbitPts = new THREE.Points(rg, new THREE.PointsMaterial({ size: 2.6, vertexColors: true, map: TM.glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.rabbitPts.frustumCulled = false; C.scene.add(this.rabbitPts);
    if (pier.length) C.scene.add(new THREE.Mesh(mergeParts(pier), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 })));
    // PAPI: four lights left of the touchdown zone, red/white by the angle you see them from
    this.papi = [0, 1, 2, 3].map((i) => [AP.rwX - AP.rwW / 2 - 12 - i * 9, AP.y + 0.6, AP.rwS - 300]);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(this.papi.flat(), 3)); pg.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12).fill(1), 3));
    this.papiPts = new THREE.Points(pg, new THREE.PointsMaterial({ size: 3.2, vertexColors: true, map: TM.glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.papiPts.frustumCulled = false; C.scene.add(this.papiPts);
    C.scene.add(new THREE.Mesh(mergeParts(this.papi.map(([x, yy, z]) => [new THREE.BoxGeometry(2.4, 1, 1.4), 0xe8e8e8, x, yy - 0.3, z])), new THREE.MeshStandardMaterial({ vertexColors: true })));
    // the windsock
    const ws = new THREE.Group(); ws.position.set(AP.rwX + AP.rwW / 2 + 40, AP.y, AP.rwS - 200); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 7, 8), new THREE.MeshStandardMaterial({ color: 0xe8e8e8 })); pole.position.y = 3.5; ws.add(pole);
    const sockG = new THREE.CylinderGeometry(0.45, 0.22, 3.4, 16, 5, true); sockG.rotateZ(PI / 2); sockG.translate(1.7, 0, 0); const sc = []; const sp = sockG.attributes.position; for (let i = 0; i < sp.count; i++) { const b = Math.floor(sp.getX(i) / 0.68) % 2; sc.push(1, b ? 1 : 0.4, b ? 1 : 0.1); } sockG.setAttribute('color', new THREE.Float32BufferAttribute(sc, 3));
    const sock = new THREE.Mesh(sockG, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.8 })); sock.position.y = 7; ws.add(sock); C.scene.add(ws); this.sock = sock;
  },
  vehicles() {
    // ground support: tugs, baggage trains, fuel bowsers and a stair truck, all with rounded bodies
    const parts = [], Y = AP.y, rb = (w, h, d, r) => rbox(w, h, d, r);
    const cab = (x, z, ry, col) => { parts.push([rb(2.2, 1.6, 2.2, 0.35), col, x, Y + 1.25, z, 0, ry, 0], [rb(2.0, 0.7, 1.8, 0.2), 0x1a222c, x, Y + 1.75, z + Math.cos(ry) * 0.15, 0, ry, 0]); wheels4(x, z, ry, 1.0, 1.3, 0.42); };
    const wheels4 = (x, z, ry, hw, hl, r) => { const c = Math.cos(ry), s2 = Math.sin(ry); [[-hw, -hl], [hw, -hl], [-hw, hl], [hw, hl]].forEach(([a, b]) => { const g = new THREE.CylinderGeometry(r, r, 0.32, 14); g.rotateZ(PI / 2); parts.push([g, 0x18191b, x + c * a + s2 * b, Y + r, z - s2 * a + c * b, 0, ry, 0]); }); };
    AP.stands.forEach((z, i) => {
      // a baggage tug pulling three covered carts
      parts.push([rb(1.9, 1.0, 2.8, 0.3), 0xf2c21b, -449, Y + 0.85, z + 6, 0, 0.2, 0], [rb(1.4, 0.8, 0.9, 0.2), 0x1a222c, -449.2, Y + 1.6, z + 5.4, 0, 0.2, 0]); wheels4(-449, z + 6, 0.2, 0.8, 0.9, 0.32);
      for (let k = 0; k < 3; k++) { const cz = z + 9.6 + k * 3, cx = -451.6 + k * 0.5; parts.push([rb(1.6, 0.25, 2.3, 0.08), 0x4a4f58, cx, Y + 0.6, cz], [rb(1.5, 1.1, 2.1, 0.12), 0x5d6878, cx, Y + 1.3, cz], [rb(1.52, 0.9, 2.0, 0.1), 0x8a1c22, cx + 0.02, Y + 1.25, cz]); wheels4(cx, cz, 0, 0.7, 0.8, 0.25); }
      if (i % 2) {   // a fuel bowser: rounded cab and a polished tank
        const fx = -436, fz = z + 9; cab(fx, fz + 4.1, 0.1, 0xe8e8e4);
        const t = THREE.CapsuleGeometry ? new THREE.CapsuleGeometry(1.15, 4.4, 6, 16) : new THREE.CylinderGeometry(1.15, 1.15, 6.4, 16); t.rotateX(PI / 2); parts.push([t, 0xd8dade, fx - 0.4, Y + 2.0, fz - 0.4, 0, 0.1, 0], [rb(2.4, 0.4, 6.8, 0.1), 0x3a3d42, fx - 0.35, Y + 0.85, fz - 0.4, 0, 0.1, 0]);
        wheels4(fx - 0.4, fz - 1.6, 0.1, 1.0, 1.2, 0.48);
      }
    });
    // a stair truck at the remote stand for the turboprop
    { const sx = AP.apron.x0 + 30, sz = AP.remote + 6; cab(sx, sz + 3, 0.3, 0xf2c21b); for (let k = 0; k < 10; k++) parts.push([rb(1.4, 0.12, 0.5, 0.04), 0xd0d2d4, sx - 0.3 - k * 0.12, Y + 1.2 + k * 0.32, sz - k * 0.32]); [-0.75, 0.75].forEach((o) => { const g = new THREE.CylinderGeometry(0.04, 0.04, 4.6, 6); parts.push([g, 0xd0d2d4, sx + o - 0.85, Y + 3.2, sz - 1.4, 0.78, 0, 0]); }); }
    const m = new THREE.Mesh(mergeParts(parts), envMat(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.45 }))); m.castShadow = true; C.scene.add(m);
    // parked cars in the car park
    seed = 909; const g = carGeometry('car'), list = []; for (let x = -400.6; x < -365; x += 2.7) { if (R() < 0.75) list.push([x, -433, 0]); if (R() < 0.7) list.push([x, -379, PI]); }
    const im = new THREE.InstancedMesh(g, envMat(carPaint(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.4, roughness: 0.3 }))), list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), cols = [0xf4f4f4, 0x1a1c20, 0xa8acb0, 0x8a1c22, 0x1c3e72, 0x5a6670];
    list.forEach(([x, z, r], i) => { M.compose(new THREE.Vector3(x, AP.y, z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r), new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, M); im.setColorAt(i, c.set(RP(cols))); }); im.castShadow = true; C.scene.add(im);
  },
  step(dt, t) {
    if (this.radar) this.radar.rotation.y += dt * 1.6;
    if (this.sock) { this.sock.rotation.y = -0.6 + Math.sin(t * 0.3) * 0.25; this.sock.rotation.z = -0.15 + Math.sin(t * 1.7) * 0.04; }
    const n = NIGHT.value; if (this.staticLights) this.staticLights.material.opacity = 0.25 + 0.75 * n;
    if (this.rabbitPts) { const col = this.rabbitPts.geometry.attributes.color, k = Math.floor((t * 2.2 % 1) * 14); for (let i = 0; i < col.count; i++) { const row = Math.floor(i / 7), on = row === 13 - k ? 1 : 0.15 + 0.35 * n; col.setXYZ(i, on, on, on * 0.95); } col.needsUpdate = true; }
    if (this.papiPts) { const cam = C.camera.position, col = this.papiPts.geometry.attributes.color; this.papi.forEach(([x, y, z], i) => { const d = Math.hypot(cam.x - x, cam.z - z), ang = Math.atan2(cam.y - y, d) * 180 / PI, white = ang > 2.5 + i * 0.33; col.setXYZ(i, 1, white ? 1 : 0.1, white ? 1 : 0.08); }); col.needsUpdate = true; }
  },
};
function rbox(w, h, d, r) {   // a box with rounded edges: an extruded rounded rectangle with a bevel
  r = Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01); const sh = new THREE.Shape(), x = w / 2 - r, y = h / 2 - r;
  sh.moveTo(-x, -h / 2 + r * 0); sh.absarc(x, -y, r, -PI / 2, 0); sh.absarc(x, y, r, 0, PI / 2); sh.absarc(-x, y, r, PI / 2, PI); sh.absarc(-x, -y, r, PI, PI * 1.5);
  const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.01, d - 2 * r), bevelEnabled: true, bevelThickness: r, bevelSize: r * 0.4, bevelSegments: 3, curveSegments: 5 }); g.translate(0, 0, -(d - 2 * r) / 2); return g;
}
function geoPC(P, Cc) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); return g; }
function grassTex() { const [cv, g] = C.mkCanvas(128, 128); g.fillStyle = '#5b7f3f'; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 2500; i++) { const v = Math.random(); g.fillStyle = v < 0.5 ? `rgba(70,110,50,${Math.random() * 0.5})` : `rgba(140,170,90,${Math.random() * 0.4})`; g.fillRect(Math.random() * 128, Math.random() * 128, 1.5, 2); } return C.canvasTex(cv); }
function concreteTex() { const [cv, g] = C.mkCanvas(256, 256); g.fillStyle = '#8e8c86'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 6000; i++) { const v = 110 + Math.random() * 50 | 0; g.fillStyle = `rgba(${v},${v},${v - 4},${Math.random() * 0.35})`; g.fillRect(Math.random() * 256, Math.random() * 256, 1.4, 1.4); } g.strokeStyle = 'rgba(70,70,70,.5)'; g.lineWidth = 1.5; g.strokeRect(0, 0, 256, 256);  return C.canvasTex(cv); }
function runwayMat() {
  const m = new THREE.MeshStandardMaterial({ map: asphaltTex(), roughness: 0.88 }); m.map.wrapS = m.map.wrapT = THREE.RepeatWrapping; envMat(m).envMapIntensity = 0.22; TM.wetMats.push(m);
  const L = AP.rwS - AP.rwN, W = AP.rwW;
  // the numbers at each end, from a canvas
  const [cv, g] = C.mkCanvas(256, 512); g.clearRect(0, 0, 256, 512); g.fillStyle = '#f2f2ee'; g.font = '900 230px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(128, 140); g.fillText('3', -62, 0); g.fillText('6', 62, 0); g.restore(); g.save(); g.translate(128, 372); g.rotate(PI); g.fillText('1', -62, 0); g.fillText('8', 62, 0); g.restore();
  const num = C.canvasTex(cv);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNum = { value: num }; sh.uniforms.uLW = { value: new THREE.Vector2(L, W) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vR;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvR = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vR; uniform sampler2D uNum; uniform vec2 uLW;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  { vec2 m = vec2((vR.x - 0.5) * uLW.y, vR.y * uLW.x);   // x across (metres from centre), y along (metres from the south end)
    float L = uLW.x, W = uLW.y, w = 0.0;
    float edge = step(W * 0.5 - 2.4, abs(m.x)) * step(abs(m.x), W * 0.5 - 1.5);
    float cl = step(abs(m.x), 0.45) * step(fract(m.y / 50.0), 0.6) * step(140.0, m.y) * step(m.y, L - 140.0);
    float keysS = step(6.0, m.y) * step(m.y, 36.0), keysN = step(L - 36.0, m.y) * step(m.y, L - 6.0);
    float keys = (keysS + keysN) * step(abs(m.x), W * 0.5 - 3.0) * step(0.5, fract((m.x + W) / 3.6)) * step(1.8, abs(m.x));
    float aimS = step(300.0, m.y) * step(m.y, 345.0), aimN = step(L - 345.0, m.y) * step(m.y, L - 300.0);
    float aim = (aimS + aimN) * step(5.0, abs(m.x)) * step(abs(m.x), 10.0);
    float tdz = 0.0; for (int i = 1; i < 4; i++) { float a = 150.0 * float(i) + 30.0; tdz += (step(a, m.y) * step(m.y, a + 22.0) + step(L - a - 22.0, m.y) * step(m.y, L - a)) * step(4.5, abs(m.x)) * step(abs(m.x), 6.5 + float(3 - i)); }
    w = max(max(edge, cl), max(keys, max(aim, min(tdz, 1.0))));
    vec4 nb = vec4(0.0); if (m.y > 40.0 && m.y < 82.0) nb = texture2D(uNum, vec2(m.x / 22.0 + 0.5, 0.5 + (m.y - 40.0) / 84.0)); if (m.y > L - 82.0 && m.y < L - 40.0) nb = texture2D(uNum, vec2(m.x / 22.0 + 0.5, (m.y - (L - 82.0)) / 84.0)); w = max(w, nb.a * step(abs(m.x), 11.0));
    float skid = smoothstep(0.0, 1.0, (1.0 - abs(m.x) / 9.0)) * (step(150.0, m.y) * step(m.y, 700.0)) * 0.35;
    diffuseColor.rgb *= 1.0 - skid * 0.6;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.92, 0.9), w * 0.9); }`);
  };
  m.customProgramCacheKey = () => 'metro-runway';
  return m;
}

/* ════════════════════ AIRCRAFT: built from smooth shapes, not boxes ════════════════════ */
// local frame: +z is the nose, +y up, +x the left wing. The origin sits on the ground under the main wheels.
function mergeCol(list) {   // like mergeParts, but a part may bring its own per-vertex colours (colour = null)
  const M = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), out = []; let n = 0;
  list.forEach((pt) => { const g = pt[0].index ? pt[0].toNonIndexed() : pt[0].clone(); if (!g.attributes.normal) g.computeVertexNormals(); M.compose(p.set(pt[2] || 0, pt[3] || 0, pt[4] || 0), q.setFromEuler(e.set(pt[5] || 0, pt[6] || 0, pt[7] || 0)), s.set(pt[8] || 1, pt[9] || pt[8] || 1, pt[10] || pt[8] || 1)); g.applyMatrix4(M); out.push([g, pt[1]]); n += g.attributes.position.count; });
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), Cc = new Float32Array(n * 3), col = new THREE.Color(); let o = 0;
  out.forEach(([g, c]) => { const pa = g.attributes.position.array, cnt = pa.length / 3; P.set(pa, o * 3); N.set(g.attributes.normal.array, o * 3); if (c == null && g.attributes.color) Cc.set(g.attributes.color.array, o * 3); else { col.set(c == null ? 0xffffff : c); for (let i = 0; i < cnt; i++) { Cc[(o + i) * 3] = col.r; Cc[(o + i) * 3 + 1] = col.g; Cc[(o + i) * 3 + 2] = col.b; } } o += cnt; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(Cc, 3)); g.computeBoundingSphere(); return g;
}
// a fuselage: a lathe along z with a rounded nose, a long parallel section and a tail cone that sweeps up
function fuselage(L, R, o) {
  o = o || {}; const nose = o.nose || 2.3 * R, tail = o.tail || 3.2 * R, up = o.up == null ? 0.7 : o.up, N = 64, pts = [];
  for (let i = 0; i <= N; i++) {
    const s = (i / N) * L; let r;
    if (s < nose) { const t = 1 - s / nose; r = R * Math.sqrt(Math.max(0, 1 - t * t * (o.pointy ? 1 : 1))) * (o.pointy ? (1 - t * 0.15) : 1); }
    else if (s > L - tail) { const t = (s - (L - tail)) / tail; r = R * (1 - Math.pow(t, 1.6) * (1 - (o.tipR || 0.12))); }
    else r = R;
    pts.push(new THREE.Vector2(Math.max(r, 0.001), L / 2 - s));
  }
  const g = new THREE.LatheGeometry(pts.reverse(), o.seg || 28); g.rotateX(PI / 2);   // length along z, nose at +z
  const pos = g.attributes.position, col = [], body = new THREE.Color(o.color || 0xf4f4f2), belly = new THREE.Color(o.belly || o.color || 0xd8dadc), stripe = new THREE.Color(o.stripe || 0x8a1c3a);
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i), s = L / 2 - z; let yo = 0;
    if (s > L - tail) { const t = (s - (L - tail)) / tail; yo += t * t * R * up; }
    if (s < nose) { const t = 1 - s / nose; yo -= t * t * R * (o.droop == null ? 0.12 : o.droop); }
    const y0 = pos.getY(i); pos.setY(i, y0 + yo);
    const ry = y0 / R; let c = body;
    if (ry < -0.45 && o.belly) c = belly;
    if (o.stripe && Math.abs(ry - (o.stripeY == null ? -0.05 : o.stripeY)) < (o.stripeW || 0.07) && s > nose * 0.8 && s < L - tail * 0.5) c = stripe;
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  g.userData.centreY = (s) => { let yo = 0; if (s > L - tail) { const t = (s - (L - tail)) / tail; yo += t * t * R * up; } return yo; };
  return g;
}
// a wing (or a tail surface): airfoil sections from root to tip, swept and tapered
function wing(o) {
  const N = o.n || 7, K = 18, side = o.side || 1, pos = [], idx = [];
  const foil = (u) => 5 * (o.thick || 0.12) * (0.2969 * Math.sqrt(u) - 0.126 * u - 0.3516 * u * u + 0.2843 * u * u * u - 0.1036 * u * u * u * u);
  const us = []; for (let k = 0; k < K; k++) { const a = (k / (K - 1)) * PI; us.push((1 - Math.cos(a)) / 2); }
  for (let i = 0; i < N; i++) {
    const f = i / (N - 1), c = lerp(o.root, o.tip, f), sx = (o.x0 || 0) + f * o.span, le = (o.z0 || 0) - Math.tan((o.sweep || 0) * PI / 180) * f * o.span, y = (o.y0 || 0) + Math.tan((o.dihedral || 0) * PI / 180) * f * o.span;
    us.forEach((u) => pos.push(side * sx, y + foil(u) * c + (o.camber || 0.015) * c * Math.sin(u * PI), le - u * c));
    us.slice().reverse().forEach((u) => pos.push(side * sx, y - foil(u) * c * (o.flatBottom ? 0.4 : 1), le - u * c));
  }
  const S = 2 * K;
  for (let i = 0; i < N - 1; i++) for (let k = 0; k < S; k++) { const a = i * S + k, b = i * S + (k + 1) % S, c = (i + 1) * S + k, d = (i + 1) * S + (k + 1) % S; if (side > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c); }
  // close the tip
  const tip = (N - 1) * S; for (let k = 1; k < K - 1; k++) { const a = tip + k, b = tip + k + 1, c = tip + S - 1 - k, d = tip + S - 2 - k; if (side > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function nacelle(len, r, o) {   // a turbofan pod along z, intake at +z
  o = o || {}; const pts = [], N = 22;
  for (let i = 0; i <= N; i++) { const t = i / N; let rr; if (t < 0.08) rr = r * (0.86 + 0.14 * Math.sin(t / 0.08 * PI / 2)); else if (t < 0.45) rr = r; else rr = r * (1 - (t - 0.45) / 0.55 * (1 - (o.aft || 0.72))); pts.push(new THREE.Vector2(rr, len / 2 - t * len)); }
  const g = new THREE.LatheGeometry(pts.reverse(), 24); g.rotateX(PI / 2); return g;
}
function propeller(n, R, chord) {
  const parts = [[new THREE.ConeGeometry(R * 0.16, R * 0.42, 16), 0xd8dadc, 0, 0, 0.12, PI / 2, 0, 0]];
  for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2, b = new THREE.BoxGeometry(chord, R, 0.04); b.translate(0, R / 2 + R * 0.08, 0); b.rotateY(0.45); b.rotateZ(a); parts.push([b, 0x26282c]); }
  return mergeCol(parts);
}
function wheel(r, w) { const g = new THREE.CylinderGeometry(r, r, w, 16); g.rotateZ(PI / 2); return g; }
const AMAT = {};
function airframeMat() { if (!AMAT.a) AMAT.a = envMat(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.32, roughness: 0.3 })); return AMAT.a; }
function decal(text, sub, col, w, h, bg) {
  const [cv, g] = C.mkCanvas(1024, 128); g.clearRect(0, 0, 1024, 128); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, 1024, 128); }
  g.fillStyle = col; g.font = (sub ? '700 66px' : 'italic 800 88px') + ' Georgia,"Times New Roman",serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const tw = g.measureText(text).width; if (tw > 980) { g.save(); g.translate(512, 0); g.scale(980 / tw, 1); g.translate(-512, 0); } g.fillText(text, 512, sub ? 50 : 68); if (tw > 980) g.restore();
  if (sub) { g.font = '600 34px system-ui,sans-serif'; g.fillText(sub, 512, 104); }
  const m = new THREE.MeshStandardMaterial({ map: C.canvasTex(cv), transparent: true, roughness: 0.35, metalness: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}
function logoTex(kind) {
  const [cv, g] = C.mkCanvas(256, 256); g.clearRect(0, 0, 256, 256);
  if (kind === 'rose') { g.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { g.save(); g.translate(128, 128); g.rotate(i * PI * 2 / 5); g.beginPath(); g.ellipse(0, -46, 30, 50, 0, 0, 7); g.fill(); g.restore(); } g.fillStyle = '#e8a0b4'; g.beginPath(); g.arc(128, 128, 26, 0, 7); g.fill(); }
  else if (kind === 'wave') { g.strokeStyle = '#fff'; g.lineWidth = 18; g.lineCap = 'round'; for (let k = 0; k < 3; k++) { g.beginPath(); for (let x = 30; x <= 226; x += 4) g.lineTo(x, 90 + k * 38 + Math.sin(x / 26) * 14); g.stroke(); } }
  else if (kind === 'star') { g.fillStyle = '#e9c46a'; g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 40 : 100, a = i * PI / 5 - PI / 2; g.lineTo(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); } g.fill(); }
  return C.canvasTex(cv);
}
// each type: shape numbers and paint
const TYPES = {
  airliner: { name: 'Rosewood Air', L: 38, R: 2.0, span: 17, root: 7.2, tip: 1.8, sweep: 27, dih: 5.5, wingZ: 1.5, gearH: 3.1, eng: 'fan', tail: '#7a1a34', stripe: 0x9a2346, logo: 'rose', vr: 62, cruise: 95, seats: 162 },
  turboprop: { name: 'Seaside Connect', L: 27, R: 1.45, span: 13.5, root: 2.6, tip: 1.4, sweep: 2, dih: 0, wingZ: 1.2, highWing: true, gearH: 2.2, eng: 'prop', tail: '#1d6f8a', stripe: 0x1d8aa0, logo: 'wave', vr: 48, cruise: 75, seats: 70 },
  bizjet: { name: 'Castle Jet', L: 20, R: 1.05, span: 9.5, root: 3.2, tip: 1.0, sweep: 26, dih: 4, wingZ: -0.8, gearH: 1.6, eng: 'rear', tail: '#2c2f36', stripe: 0xb08a3a, logo: 'star', vr: 55, cruise: 110, seats: 9 },
  skyhawk: { name: 'Skyhawk', L: 8.3, R: 0.62, span: 5.5, root: 1.6, tip: 1.3, sweep: 0, dih: 1.5, wingZ: 0.9, highWing: true, gearH: 1.25, eng: 'single', tail: '#c62b2b', stripe: 0xc62b2b, vr: 29, cruise: 55, seats: 4 },
  heli: { name: 'Castle Air Tours', L: 12.4, R: 1.2, gearH: 1.05, eng: 'heli', tail: '#c62b2b', stripe: 0xc62b2b, cruise: 55, seats: 6 },
};
function buildAircraft(type) {
  const T = TYPES[type], root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const parts = [], wparts = [], gear = [], spin = [], L = T.L, R = T.R, H = T.gearH;
  body.position.set(0, H, 0);
  const lights = [];   // [x, y, z, kind]
  if (type === 'heli') return buildHeli(T, root, body);
  // fuselage and windows
  const fg = fuselage(L, R, { stripe: T.stripe, belly: type === 'airliner' ? 0xd6d8da : null, up: type === 'skyhawk' ? 0.35 : type === 'bizjet' ? 0.55 : 0.75, droop: type === 'skyhawk' ? 0.05 : 0.12, tail: type === 'skyhawk' ? 4.6 : 3.4 * R, nose: type === 'skyhawk' ? 1.2 : type === 'bizjet' ? 3.2 * R : 2.4 * R, stripeY: type === 'skyhawk' ? -0.25 : -0.08, stripeW: type === 'skyhawk' ? 0.1 : 0.06 });
  parts.push([fg, null]);
  const nose = type === 'skyhawk' ? 1.2 : type === 'bizjet' ? 3.2 * R : 2.4 * R;
  if (type !== 'skyhawk') {
    const wy = R * 0.33, wx = Math.sqrt(R * R - wy * wy) + 0.005, step = type === 'bizjet' ? 1.1 : 0.92, s0 = nose + (type === 'bizjet' ? 1.4 : 2.6), s1 = L - 3.6 * R;
    for (let s = s0; s < s1; s += step) { [-1, 1].forEach((sd) => wparts.push([new THREE.BoxGeometry(0.06, type === 'bizjet' ? 0.42 : 0.36, type === 'bizjet' ? 0.5 : 0.26), 0x1a222c, sd * wx, wy, L / 2 - s])); }
    // doors: a slightly darker outline of the front and rear doors on the left side
    [nose + 1.4, L - 3.9 * R].forEach((s) => parts.push([new THREE.BoxGeometry(0.02, 1.85, 0.95), 0xe4e6e8, wx + 0.01, 0.05, L / 2 - s]));
    // cockpit windows
    const cz = L / 2 - nose * 0.62; for (let k = -1; k <= 1; k += 2) parts.push([new THREE.BoxGeometry(0.06, 0.45, 0.9), 0x1a222c, k * R * 0.72, R * 0.48, cz, 0, k * 0.55, k * -0.25]);
    parts.push([new THREE.BoxGeometry(R * 0.9, 0.42, 0.06), 0x1a222c, 0, R * 0.55, cz + 0.55, -0.55, 0, 0]);
  } else {
    // a Skyhawk-style cabin: big windows under the wing, a windscreen
    wparts.push([new THREE.BoxGeometry(R * 2.06, 0.62, 1.7), 0x1a222c, 0, R * 0.42, 0.65], [new THREE.BoxGeometry(R * 1.6, 0.6, 0.05), 0x1a222c, 0, R * 0.55, 1.75, -0.7, 0, 0]);
  }
  // wings
  const wl = wing({ span: T.span, root: T.root, tip: T.tip, sweep: T.sweep, dihedral: T.dih, x0: R * 0.55, y0: T.highWing ? R * 0.92 : -R * 0.55, z0: T.wingZ + T.root / 2, side: 1, thick: type === 'skyhawk' ? 0.14 : 0.12 });
  const wr = wing({ span: T.span, root: T.root, tip: T.tip, sweep: T.sweep, dihedral: T.dih, x0: R * 0.55, y0: T.highWing ? R * 0.92 : -R * 0.55, z0: T.wingZ + T.root / 2, side: -1, thick: type === 'skyhawk' ? 0.14 : 0.12 });
  parts.push([wl, 0xeceeef], [wr, 0xeceeef]);
  const tipX = R * 0.55 + T.span, tipY = (T.highWing ? R * 0.92 : -R * 0.55) + Math.tan(T.dih * PI / 180) * T.span, tipZ = T.wingZ + T.root / 2 - Math.tan(T.sweep * PI / 180) * T.span - T.tip * 0.5;
  if (T.highWing && type === 'skyhawk') [-1, 1].forEach((sd) => parts.push([new THREE.CylinderGeometry(0.035, 0.035, 2.4, 6), 0xd8d8d8, sd * (R + 1.0), 0.05, T.wingZ + 0.3, 0, 0, sd * 0.85]));
  if (type === 'airliner' || type === 'bizjet') [-1, 1].forEach((sd) => { const wg = new THREE.BoxGeometry(0.08, 1.6, 1.1); wg.translate(0, 0.8, 0); parts.push([wg, T.tail === '#2c2f36' ? 0x2c2f36 : 0x7a1a34, sd * tipX, tipY, tipZ - 0.1, 0, 0, sd * -0.18]); });
  // tail: fin and tailplane
  const finCol = new THREE.Color(T.tail).getHex(), finZ = -L / 2 + (type === 'skyhawk' ? 1.4 : 3.2 * R * 0.9), finY = fg.userData.centreY(L - 1.2) + R * 0.3;
  const fin = wing({ span: type === 'skyhawk' ? 1.5 : type === 'turboprop' ? 4.8 : type === 'bizjet' ? 3.2 : 6.6, root: type === 'skyhawk' ? 1.6 : R * 2.6, tip: type === 'skyhawk' ? 0.8 : R * 1.15, sweep: type === 'skyhawk' ? 25 : 38, x0: 0, z0: finZ + R * 1.3, side: 1, thick: 0.11 });
  fin.rotateZ(PI / 2); fin.translate(0, finY, 0); parts.push([fin, finCol]);
  const tTail = type === 'turboprop' || type === 'bizjet', finSpan = type === 'turboprop' ? 4.8 : type === 'bizjet' ? 3.2 : type === 'skyhawk' ? 1.5 : 6.6;
  const hty = tTail ? finY + finSpan * 0.97 : fg.userData.centreY(L - 2.4) + (type === 'skyhawk' ? 0 : -R * 0.1), htz = tTail ? finZ + R * 1.3 - Math.tan(38 * PI / 180) * finSpan - 0.3 : finZ + R * 0.2;
  [-1, 1].forEach((sd) => parts.push([wing({ span: type === 'airliner' ? 5.8 : type === 'turboprop' ? 3.8 : type === 'bizjet' ? 2.8 : 1.6, root: type === 'skyhawk' ? 1.1 : R * 1.6, tip: type === 'skyhawk' ? 0.8 : R * 0.7, sweep: type === 'skyhawk' ? 4 : 30, dihedral: type === 'airliner' ? 6 : 0, x0: tTail ? 0.1 : R * 0.25, y0: hty, z0: htz, side: sd, thick: 0.1 }), tTail ? finCol : 0xeceeef]));
  // engines
  if (T.eng === 'fan') [-1, 1].forEach((sd) => { const ex = sd * (R * 0.55 + T.span * 0.36), ey = -R * 0.55 + Math.tan(T.dih * PI / 180) * T.span * 0.36 - 1.25, ez = T.wingZ + T.root / 2 - Math.tan(T.sweep * PI / 180) * T.span * 0.36 + 2.0;
    parts.push([nacelle(4.6, 1.05), 0xe8eaec, ex, ey, ez], [new THREE.CircleGeometry(0.9, 24), 0x1c1e22, ex, ey, ez + 2.18], [new THREE.ConeGeometry(0.28, 0.7, 16), 0xb8bcc2, ex, ey, ez + 2.35, PI / 2, 0, 0], [new THREE.BoxGeometry(0.32, 1.1, 3.0), 0xd8dadc, ex, ey + 0.95, ez - 0.4]);
    parts.push([new THREE.CylinderGeometry(1.07, 1.07, 0.5, 24, 1, true), new THREE.Color(T.tail).getHex(), ex, ey, ez + 1.4, PI / 2, 0, 0]);
    lights.push([ex, ey, ez + 2.6, 'land']); });
  if (T.eng === 'prop') [-1, 1].forEach((sd) => { const ex = sd * (R * 0.55 + T.span * 0.3), ey = R * 0.92 - 0.25, ez = T.wingZ + T.root / 2 + 0.2;
    parts.push([nacelle(5.2, 0.6, { aft: 0.45 }), 0xe8eaec, ex, ey, ez - 1.6]); const pr = new THREE.Mesh(propeller(6, 1.95, 0.32), airframeMat()); pr.position.set(ex, ey + H, ez + 1.15); root.add(pr); spin.push({ m: pr, axis: 'z', k: 1 }); lights.push([ex, ey - 0.4, ez + 0.5, 'land']); });
  if (T.eng === 'rear') [-1, 1].forEach((sd) => { const ex = sd * (R + 0.75), ey = fg.userData.centreY(L - 4.5) + R * 0.45, ez = -L / 2 + 5.6;
    parts.push([nacelle(3.4, 0.55), 0xe8eaec, ex, ey, ez], [new THREE.CircleGeometry(0.46, 20), 0x1c1e22, ex, ey, ez + 1.62], [new THREE.BoxGeometry(0.75, 0.25, 1.4), 0xd8dadc, sd * (R + 0.3), ey, ez]); });
  if (T.eng === 'single') { parts.push([new THREE.CylinderGeometry(0.5, 0.58, 1.1, 18, 1, true), 0xf0f0f0, 0, -0.02, L / 2 - 0.35, PI / 2, 0, 0], [new THREE.CircleGeometry(0.5, 18), 0x26282c, 0, -0.02, L / 2 + 0.2]); const pr = new THREE.Mesh(propeller(2, 0.95, 0.16), airframeMat()); pr.position.set(0, H - 0.05, L / 2 + 0.25); root.add(pr); spin.push({ m: pr, axis: 'z', k: 1 }); lights.push([R * 0.55 + 2.2, R * 0.85, T.wingZ + 0.9, 'land']); }
  // landing gear: struts and wheels, on pivots so they can fold away
  const gearSet = type === 'airliner' ? [[0, L / 2 - 4.6, 0.55, 2, 'nose'], [-3.1, 0, 0.62, 2, 'main'], [3.1, 0, 0.62, 2, 'main']]
    : type === 'turboprop' ? [[0, L / 2 - 3.0, 0.4, 2, 'nose'], [-1.6, 0, 0.5, 2, 'main'], [1.6, 0, 0.5, 2, 'main']]
      : type === 'bizjet' ? [[0, L / 2 - 2.6, 0.3, 2, 'nose'], [-1.6, 0, 0.36, 1, 'main'], [1.6, 0, 0.36, 1, 'main']]
        : [[0, L / 2 - 1.0, 0.22, 1, 'nose'], [-1.1, 0, 0.27, 1, 'main'], [1.1, 0, 0.27, 1, 'main']];
  gearSet.forEach(([x, z, r, n, kind]) => {
    const g = new THREE.Group(), top = type === 'skyhawk' ? -R * 0.6 : -R * 0.6, len = H + top - r; g.position.set(x, H + top, z); root.add(g);
    const gp = [[new THREE.CylinderGeometry(0.07 + r * 0.12, 0.07 + r * 0.12, len, 8), 0x9aa0a6, 0, -len / 2, 0]];
    for (let k = 0; k < n; k++) { const wx = n === 1 ? 0 : (k ? 0.5 : -0.5) * (r * 1.1 + 0.15); gp.push([wheel(r, r * 0.6), 0x1b1c1e, wx, -len, 0], [wheel(r * 0.55, r * 0.62), 0xc4c8cc, wx, -len, 0]); }
    if (type === 'skyhawk') gp.push([new THREE.SphereGeometry(r * 1.15, 12, 8), 0xf2f2f2, 0, -len, 0, 0, 0, 0, 0.7, 0.9, 1.9]);
    if (type === 'airliner' && kind === 'main') { gp.push([wheel(r, r * 0.6), 0x1b1c1e, -0.45, -len, -1.4], [wheel(r, r * 0.6), 0x1b1c1e, 0.45, -len, -1.4]); }
    const gm = new THREE.Mesh(mergeCol(gp), airframeMat()); g.add(gm); gear.push({ g, kind, x, retract: type !== 'skyhawk' });
  });
  // the fin's logo and the name down the side
  if (T.logo) [-1, 1].forEach((sd) => { const lm = new THREE.Mesh(new THREE.PlaneGeometry(R * 1.9, R * 1.9), new THREE.MeshStandardMaterial({ map: logoTex(T.logo), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); lm.position.set(sd * 0.13, H + finY + finSpan * 0.45, finZ + R * 0.2 - Math.tan(38 * PI / 180) * finSpan * 0.45); lm.rotation.y = sd * PI / 2; root.add(lm); });
  if (type !== 'skyhawk') [-1, 1].forEach((sd) => { const d = decal(T.name, null, '#' + new THREE.Color(T.stripe).getHexString(), L * 0.42, L * 0.0525); d.position.set(sd * (R + 0.012), H + R * 0.6, L * 0.05); d.rotation.y = sd * PI / 2; d.rotation.x = 0; root.add(d); });
  else [-1, 1].forEach((sd) => { const d = decal('N172CT', null, '#333', 2.6, 0.325); d.position.set(sd * (R * 0.9 + 0.01), H + 0.05, -1.8); d.rotation.y = sd * PI / 2; root.add(d); });
  const mesh = new THREE.Mesh(mergeCol(parts), airframeMat()); mesh.castShadow = true; body.add(mesh);
  let winMesh = null; if (wparts.length) { winMesh = new THREE.Mesh(mergeCol(wparts), airframeMat()); body.add(winMesh); }
  // lights: nav red on the left wingtip, green on the right, white tail, red beacons, white strobes
  lights.push([tipX, tipY + H, tipZ, 'red'], [-tipX, tipY + H, tipZ, 'green'], [0, H + finY + 0.2, -L / 2 + 0.3, 'white'], [0, H + R + 0.15, 0, 'beacon'], [0, H - R - 0.1, 0.5, 'beacon'], [tipX, tipY + H, tipZ - 0.4, 'strobe'], [-tipX, tipY + H, tipZ - 0.4, 'strobe']);
  lights.forEach((l) => { if (l[3] === 'land') l[1] += H; });
  const fa = finishAircraft(type, root, body, gear, spin, lights); fa.winMesh = winMesh; return fa;
}
function buildHeli(T, root, body) {
  const parts = [], spin = [], H = T.gearH, R = T.R;
  // a teardrop cabin and a slim tail boom
  const pod = fuselage(5.2, R, { nose: 2.2, tail: 2.6, up: 0.25, droop: 0.0, stripe: 0xc62b2b, stripeY: -0.3, stripeW: 0.12 }); parts.push([pod, null, 0, 0.1, 1.2]);
  parts.push([new THREE.BoxGeometry(R * 1.9, 0.9, 1.6), 0x18202a, 0, 0.35, 2.4], [new THREE.SphereGeometry(R * 0.98, 16, 12, 0, PI * 2, 0, PI / 2), 0x18202a, 0, 0.18, 2.9, PI / 2 - 0.3, 0, 0, 1, 1, 0.9]);
  const boom = new THREE.CylinderGeometry(0.16, 0.42, 6.6, 12); boom.rotateX(PI / 2); parts.push([boom, 0xf4f4f2, 0, 0.55, -3.9]);
  const fin = wing({ span: 1.5, root: 1.2, tip: 0.7, sweep: 35, x0: 0, z0: -6.4, side: 1, thick: 0.1 }); fin.rotateZ(PI / 2); fin.translate(0, 0.6, 0); parts.push([fin, 0xc62b2b]);
  [-1, 1].forEach((sd) => parts.push([wing({ span: 0.9, root: 0.6, tip: 0.45, x0: 0.15, z0: -5.6, y0: 0.5, side: sd, thick: 0.1 }), 0xc62b2b]));
  parts.push([new THREE.CylinderGeometry(0.42, 0.55, 0.6, 14), 0xb8bcc2, 0, R + 0.2, 0.9], [new THREE.CylinderGeometry(0.1, 0.1, 0.6, 8), 0x707478, 0, R + 0.7, 0.9]);
  // skids
  [-1, 1].forEach((sd) => { const sk = new THREE.CylinderGeometry(0.06, 0.06, 4.2, 8); sk.rotateX(PI / 2); parts.push([sk, 0x6a6e72, sd * 1.05, -H + 0.06, 1.0]); [0.2, 2.0].forEach((z) => parts.push([new THREE.CylinderGeometry(0.05, 0.05, 1.1, 6), 0x6a6e72, sd * 0.85, -H + 0.55, z, 0, 0, sd * 0.4])); });
  const mesh = new THREE.Mesh(mergeCol(parts), airframeMat()); mesh.castShadow = true; body.add(mesh);
  // rotors
  const mr = new THREE.Group(); mr.position.set(0, H + R + 1.02, 0.9); root.add(mr);
  const blades = []; for (let i = 0; i < 4; i++) { const b = new THREE.BoxGeometry(0.32, 0.05, 5.3); b.translate(0, 0, 2.75); b.rotateY(i * PI / 2); blades.push([b, 0x2a2c30]); } blades.push([new THREE.CylinderGeometry(0.28, 0.28, 0.25, 12), 0x707478]);
  mr.add(new THREE.Mesh(mergeCol(blades), airframeMat())); spin.push({ m: mr, axis: 'y', k: 1 });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(5.4, 40), new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0, depthWrite: false })); disc.rotation.x = -PI / 2; mr.add(disc);
  const tr = new THREE.Group(); tr.position.set(0.22, H + 0.65, -6.55); root.add(tr);
  const tb = []; for (let i = 0; i < 2; i++) { const b = new THREE.BoxGeometry(0.03, 0.14, 1.05); b.translate(0, 0, 0.5); b.rotateX(i * PI); tb.push([b, 0x2a2c30]); } tr.add(new THREE.Mesh(mergeCol(tb), airframeMat())); spin.push({ m: tr, axis: 'x', k: 4.6 });
  const lights = [[1.0, H + 0.3, 1.2, 'red'], [-1.0, H + 0.3, 1.2, 'green'], [0, H + 1.5, -6.7, 'white'], [0, H + R + 0.2, -0.3, 'beacon'], [0, H - R + 0.1, 2.0, 'land']];
  const a = finishAircraft('heli', root, body, [], spin, lights); a.disc = disc; return a;
}
function finishAircraft(type, root, body, gear, spin, lights) {
  const lp = [], lc = []; lights.forEach(([x, y, z]) => { lp.push(x, y, z); lc.push(0, 0, 0); });
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); lg.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3));
  const pts = new THREE.Points(lg, new THREE.PointsMaterial({ size: type === 'airliner' ? 2.6 : 1.6, vertexColors: true, map: TM.glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); pts.frustumCulled = false; root.add(pts);
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return { type, T: TYPES[type], g: root, body, gear, spin, lights, lpts: pts, gearK: 1, rpm: 0, lightOn: { nav: true, beacon: false, strobe: false, land: false } };
}
function aircraftLights(a, t) {
  const col = a.lpts.geometry.attributes.color, n = NIGHT.value, L = a.lightOn;
  a.lights.forEach((l, i) => {
    let c = [0, 0, 0];
    if (l[3] === 'red' && L.nav) c = [1, 0.08, 0.06]; else if (l[3] === 'green' && L.nav) c = [0.1, 1, 0.3]; else if (l[3] === 'white' && L.nav) c = [0.9, 0.9, 0.9];
    else if (l[3] === 'beacon' && L.beacon) { const k = (t * 1.1 + i * 0.37) % 1 < 0.12 ? 1 : 0; c = [k, k * 0.05, 0]; }
    else if (l[3] === 'strobe' && L.strobe) { const k = (t * 0.9) % 1 < 0.06 ? 1.4 : 0; c = [k, k, k]; }
    else if (l[3] === 'land' && L.land) c = [1.2, 1.15, 1.0];
    const vis = l[3] === 'beacon' || l[3] === 'strobe' ? 1 : 0.35 + 0.65 * n; col.setXYZ(i, c[0] * vis, c[1] * vis, c[2] * vis);
  });
  col.needsUpdate = true;
}

/* ════════════════════ FLIGHT OPERATIONS: a real day at the airport ════════════════════ */
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const OPS = { list: [], rw: null, t: 0, want: [] };   // want: arrivals circling for the runway; they go before departures
const TD_Z = AP.rwS - 260;                     // where wheels meet runway, landing northbound
const FLARE = () => V3(AP.rwX, AP.y + 12, AP.rwS + 30);
function polyLen(P) { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return L; }
function polyAt(P, s, out) {   // a point and heading along a 2D polyline
  let acc = 0; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (acc + l >= s || i === P.length - 1) { const t = l ? clamp((s - acc) / l, 0, 1) : 0; out.x = a[0] + (b[0] - a[0]) * t; out.z = a[1] + (b[1] - a[1]) * t; out.h = Math.atan2(b[0] - a[0], b[1] - a[1]); return out; } acc += l; }
  return out;
}
// a smooth 3D route through waypoints, sampled so we can fly it at a steady speed
function route(pts) {
  const V = pts.map((p) => V3(...p)), curve = new THREE.CatmullRomCurve3(V, false, 'centripetal', 0.5), n = Math.max(60, Math.round(curve.getLength() / 12));
  const S = curve.getSpacedPoints(n); // keep clear of the hills
  S.forEach((p) => { const g = window.TownWorld && TownWorld.terrainH ? TownWorld.terrainH(p.x, p.z) : 0; if (p.y < g + 110 && p.y > 60) p.y = g + 110; });
  const len = []; let L = 0; S.forEach((p, i) => { if (i) L += p.distanceTo(S[i - 1]); len.push(L); });
  return { S, len, L };
}
function routeAt(r, s, out) {
  s = clamp(s, 0, r.L); let lo = 0, hi = r.len.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (r.len[m] < s) lo = m; else hi = m; }
  const a = r.S[lo], b = r.S[hi], t = (s - r.len[lo]) / Math.max(1e-6, r.len[hi] - r.len[lo]); out.copy(a).lerp(b, t); return out;
}
const ROUTES = {
  airliner: [[AP.rwX, 120, -1500], [-520, 300, -2150], [-120, 430, -2380], [480, 520, -1850], [900, 540, -950], [1020, 500, 0], [720, 430, 820], [120, 320, 1320], [-380, 220, 1950], [AP.rwX, 150, 2420]],
  turboprop: [[AP.rwX, 110, -1450], [-820, 240, -1100], [-950, 300, -100], [-900, 280, 1100], [-700, 220, 2000], [AP.rwX, 150, 2420]],
  bizjet: [[AP.rwX, 160, -1650], [-200, 420, -1500], [160, 520, -1050], [400, 560, -500], [600, 520, 300], [300, 420, 1200], [-300, 260, 1900], [AP.rwX, 150, 2420]],
  skyhawk: [[AP.rwX, 90, -1250], [-760, 180, -1300], [-820, 230, -400], [-800, 230, 500], [-700, 160, 1100], [AP.rwX, 110, 1500]],
};
// ground paths (x, z)
const LINEUP = [[AP.twX, AP.links[4]], [AP.rwX + AP.rwW / 2 + 14, AP.links[4]], [AP.rwX + 6, AP.links[4] + 2], [AP.rwX, AP.links[4] - 6], [AP.rwX, AP.links[4] - 22]];
function standPath(a, toStand) {   // from the runway exit to a stand, or from the stand (after pushback) to the runway hold
  const s = a.home.z, xp = a.home.x;
  if (!toStand) { const path = [[AP.twX, s - 16]]; for (let z = s - 16; z < AP.links[4] - 10; z += 40) path.push([AP.twX, z]); path.push([AP.twX, AP.links[4] - 14]); return path.concat(LINEUP.slice()); }
  const ex = a.exit, path = [[AP.rwX, ex + 30], [AP.rwX + 12, ex + 4], [AP.rwX + AP.rwW / 2 + 10, ex], [AP.twX - 6, ex], [AP.twX, ex + Math.sign(s - ex) * 10]];
  path.push([AP.twX, s - Math.sign(s - ex) * 14]);
  if (a.home.kind === 'stand') path.push([AP.twX + 8, s], [xp, s]);
  else path.push([AP.twX + 10, s], [xp, s]);
  return path;
}
function makePlan(a) {
  const T = a.T, s = a.home.z, P = []; if (a.mine) return [{ k: 'park', dur: Infinity }];   // yours: it waits for you and never leaves on its own
  if (a.type === 'heli') {
    const h = TM.helipad || { x: 0, y: 160, z: -340 }, gx = a.home.x, gz = a.home.z;
    P.push({ k: 'park', dur: a.first ? 25 : 70 }, { k: 'heliUp', to: AP.y + 40 }, { k: 'fly', r: route([[gx, AP.y + 40, gz], [-250, 120, -380], [h.x - 60, h.y + 40, h.z + 40], [h.x, h.y + 22, h.z]]), v: 40 },
      { k: 'heliDown', at: [h.x, h.y, h.z] }, { k: 'park', dur: 35 }, { k: 'heliUp', to: h.y + 30 },
      { k: 'fly', r: route([[h.x, h.y + 30, h.z], [60, 160, -140], [40, 110, 120], [-90, 90, 160], [-300, 100, -100], [gx + 40, AP.y + 50, gz + 30], [gx, AP.y + 26, gz]]), v: 42 }, { k: 'heliDown', at: [gx, AP.y, gz] });
    return P;
  }
  P.push({ k: 'park', dur: a.first ? (a.type === 'airliner' ? 55 : 30) : (a.type === 'airliner' ? 110 : 150), board: a.type === 'airliner' });
  if (a.home.kind === 'stand') P.push({ k: 'push', path: [[a.home.x, s], [a.home.x - 17, s], [AP.twX + 4, s - 6], [AP.twX, s - 16]] });
  else P.push({ k: 'taxi', path: [[a.home.x, s], [AP.twX + 10, s], [AP.twX, s + 10]], v: 6 });
  const out = standPath(a, false); if (a.home.kind !== 'stand') out[0] = [AP.twX, s + 10];
  P.push({ k: 'taxi', path: out, v: 9, hold: true });
  P.push({ k: 'takeoff' });
  P.push({ k: 'fly', r: route([[AP.rwX, AP.y + 60, -900]].concat(ROUTES[a.type])), v: T.cruise, climb: true });
  P.push({ k: 'final' });
  P.push({ k: 'land' });
  P.push({ k: 'taxiIn', v: 9 });
  return P;
}
function spawnPlane(type, home, first) {
  const a = buildAircraft(type); C.scene.add(a.g);
  const op = Object.assign(a, { home, first, pos: V3(home.x, AP.y, home.z), yaw: home.yaw, pitch: 0, roll: 0, v: 0, vy: 0, li: 0, lt: 0, s: 0, ground: true, exit: AP.links[1] });
  op.plan = makePlan(op); OPS.list.push(op); placePlane(op); return op;
}
function placePlane(a) {
  a.g.position.copy(a.pos); a.g.rotation.set(-a.pitch, a.yaw, a.roll, 'YXZ');
}
const tmpO = { x: 0, z: 0, h: 0 }; let tmpV = null, tmpV2 = null;
function nextLeg(a) { a.li++; a.lt = 0; a.s = 0; if (a.li >= a.plan.length) { a.first = false; a.plan = makePlan(a); a.li = 0; } const L = a.plan[a.li]; if (L.k === 'fly' && L.r) a.s = 0; }
function opStep(a, dt, t) {
  if (a.player) return;   // someone is flying it
  const L = a.plan[a.li]; a.lt += dt; const T = a.T;
  const lightsGround = () => { a.lightOn.beacon = true; a.lightOn.strobe = false; a.lightOn.land = false; };
  switch (L.k) {
    case 'park': {
      a.v = 0; a.lightOn.beacon = false; a.lightOn.strobe = false; a.lightOn.land = false; a.rpm += (0 - a.rpm) * Math.min(1, dt * 0.5); a.pitch = 0; a.roll = 0;
      const stay = !!L.board && !a.riders && !OPS.list.some((p) => p !== a && p.boarding && !p.riders);   // there is always a flight to catch: this one holds its doors until another is boarding
      a.boarding = !!L.board && (stay || a.lt < L.dur - 10); a.atGate = true;
      if (a.home.kind !== 'stand' && a.type !== 'heli' && a.lt < 3 && a.parkTurn) { a.yaw += wrapA(a.parkTurn - a.yaw) * Math.min(1, dt * 1.2); }
      if (a.lt > L.dur && !a.boarding) { a.atGate = false; a.boarding = false; nextLeg(a); }
      break;
    }
    case 'push': {
      lightsGround(); a.rpm += (0.35 - a.rpm) * Math.min(1, dt * 0.4); const len = polyLen(L.path); a.s = Math.min(len, a.s + dt * 1.8);
      polyAt(L.path, a.s, tmpO); a.pos.x = tmpO.x; a.pos.z = tmpO.z; a.yaw = tmpO.h + PI; a.v = 1.8;
      if (a.s >= len) { a.v = 0; nextLeg(a); }
      break;
    }
    case 'taxi': {
      lightsGround(); a.rpm += (0.4 - a.rpm) * Math.min(1, dt * 0.5);
      const len = polyLen(L.path);
      // at the holding point wait for the runway
      if (L.hold && a.s > len - polyLen(LINEUP) - 2 && !L.cleared) { if ((OPS.rw && OPS.rw !== a) || OPS.want.length) { a.v = Math.max(0, a.v - dt * 4); break; } OPS.rw = a; L.cleared = true; }
      polyAt(L.path, Math.min(len, a.s + 9), tmpO); const turn = Math.abs(wrapA(tmpO.h - a.yaw));
      const want = Math.min(L.v || 9, turn > 0.3 ? 4 : L.v || 9, (len - a.s) * 0.6 + 1.2); a.v += clamp(want - a.v, -3 * dt, 1.6 * dt);
      a.s = Math.min(len, a.s + a.v * dt); polyAt(L.path, a.s, tmpO); a.pos.x = tmpO.x; a.pos.z = tmpO.z; a.yaw += wrapA(tmpO.h - a.yaw) * Math.min(1, dt * 3);
      if (a.s >= len - 0.05) { a.v = 0; nextLeg(a); }
      break;
    }
    case 'takeoff': {
      a.lightOn.strobe = true; a.lightOn.land = true; a.lightOn.beacon = true; a.rpm += (1 - a.rpm) * Math.min(1, dt * 0.8);
      const acc = a.type === 'airliner' ? 3.0 : a.type === 'skyhawk' ? 2.4 : 3.2; a.v += acc * dt; a.yaw += wrapA(PI - a.yaw) * Math.min(1, dt * 2); a.pos.x += (AP.rwX - a.pos.x) * Math.min(1, dt);
      if (a.v > T.vr) a.pitch = Math.min(0.17, a.pitch + dt * 0.1);
      if (a.pitch > 0.1) a.vy = Math.min(a.vy + dt * 4, a.v * Math.sin(a.pitch) * 0.9); a.v = Math.min(a.v, T.vr * 1.35);
      a.pos.z -= a.v * dt; a.pos.y = Math.max(AP.y, a.pos.y + a.vy * dt);
      if (a.pos.y > AP.y + 20 && a.gearK > 0) a.gearT = 0;
      if (a.pos.y > AP.y + 60) { if (OPS.rw === a) OPS.rw = null; nextLeg(a); a.s = 0; }
      break;
    }
    case 'fly': {
      a.lightOn.strobe = true; a.lightOn.beacon = true; a.lightOn.land = a.pos.y < 600 && (L.climb ? a.lt < 25 : true); a.rpm += (0.85 - a.rpm) * Math.min(1, dt * 0.5);
      const v = L.v || 60; a.v += clamp(v - a.v, -3 * dt, 3 * dt); a.s += a.v * dt;
      if (a.type !== 'heli' && L.r.L - a.s < 1800 && !L.asked) {
        // ask for the runway before turning final; if it's busy, fly an orbit and ask again
        if (OPS.rw && OPS.rw !== a || (OPS.want.length && OPS.want[0] !== a)) { if (!OPS.want.includes(a)) OPS.want.push(a); L.r = orbitThen(a, L.r); a.s = 0; }
        else { OPS.rw = a; L.asked = true; OPS.want = OPS.want.filter((p) => p !== a); }
      }
      routeAt(L.r, a.s, tmpV); routeAt(L.r, a.s + Math.max(8, a.v * 0.8), tmpV2);
      const d = tmpV2.clone().sub(tmpV), hd = Math.atan2(d.x, d.z), hz = Math.hypot(d.x, d.z);
      const dy = wrapA(hd - a.yaw); a.yaw += dy * Math.min(1, dt * 2.2);
      const want = Math.atan2(d.y, hz); a.pitch += ((a.type === 'heli' ? -clamp(a.v / 300, 0, 0.12) : want + 0.035) - a.pitch) * Math.min(1, dt * 1.5);
      a.roll += (clamp(dy * (a.type === 'heli' ? 3 : 6), -0.55, 0.55) - a.roll) * Math.min(1, dt * 1.6);
      a.pos.copy(tmpV);
      if (a.type !== 'heli' && a.pos.y > AP.y + 25) a.gearT = 0;
      if (a.s >= L.r.L - 0.5) nextLeg(a);
      break;
    }
    case 'final': {
      // a straight 3° glide down to the flare, gear down, landing lights on
      if (!L.r) { L.r = route([[a.pos.x, a.pos.y, a.pos.z], [AP.rwX, AP.y + 80, AP.rwS + 1400], [AP.rwX, AP.y + 34, AP.rwS + 520], FLARE().toArray()]); a.s = 0; }
      a.lightOn.land = true; a.gearT = 1; a.rpm += (0.55 - a.rpm) * Math.min(1, dt * 0.5);
      const vApp = T.vr * 1.12; a.v += clamp(vApp - a.v, -2 * dt, 2 * dt); a.s += a.v * dt;
      routeAt(L.r, a.s, tmpV); routeAt(L.r, a.s + 20, tmpV2); const d = tmpV2.clone().sub(tmpV);
      const hd = Math.atan2(d.x, d.z), dy = wrapA(hd - a.yaw); a.yaw += dy * Math.min(1, dt * 2); a.roll += (clamp(dy * 5, -0.4, 0.4) - a.roll) * Math.min(1, dt * 2);
      a.pitch += (0.04 - a.pitch) * Math.min(1, dt); a.pos.copy(tmpV);
      if (a.s >= L.r.L - 0.5) { nextLeg(a); a.vy = -3; }
      break;
    }
    case 'land': {
      a.roll *= Math.exp(-dt * 3); a.yaw += wrapA(PI - a.yaw) * Math.min(1, dt * 2); a.pos.x += (AP.rwX - a.pos.x) * Math.min(1, dt * 1.5);
      if (!a.ground) {
        a.pitch += (0.085 - a.pitch) * Math.min(1, dt * 1.5); a.vy += (-1.5 - a.vy) * Math.min(1, dt * 1.6); a.v = Math.max(T.vr * 0.95, a.v - dt * 1.2);
        a.pos.z -= a.v * dt; a.pos.y = Math.max(AP.y, a.pos.y + a.vy * dt); a.rpm += (0.25 - a.rpm) * Math.min(1, dt);
        if (a.pos.y <= AP.y + 0.01) { a.ground = true; a.vy = 0; puff(a); tyreSfx(a); }
      } else {
        a.pitch += (0 - a.pitch) * Math.min(1, dt * 1.4); a.v = Math.max(9, a.v - dt * (a.type === 'skyhawk' ? 3.4 : 4.4)); a.pos.z -= a.v * dt; a.pos.y = AP.y; a.rpm += ((a.v > 30 ? 0.8 : 0.3) - a.rpm) * Math.min(1, dt * 1.5);
        // the first exit we can make at taxi speed
        if (!a.exitPick) { a.exitPick = true; }
        const ex = AP.links.slice(0, 4).filter((z) => z < a.pos.z - 40).sort((x, y) => y - x);
        if (a.v <= 9.5 && ex.length) { a.exit = ex[0]; nextLeg(a); a.exitPick = false; }
        if (a.pos.z < AP.links[0] + 30) { a.exit = AP.links[0]; nextLeg(a); a.exitPick = false; }
      }
      break;
    }
    case 'taxiIn': {
      if (!L.path) { L.path = standPath(a, true); L.path[0] = [a.pos.x, a.pos.z]; a.s = 0; }
      a.lightOn.land = false; a.lightOn.strobe = false;
      if (OPS.rw === a && a.s > 60) OPS.rw = null;
      const len = polyLen(L.path); polyAt(L.path, Math.min(len, a.s + 9), tmpO); const turn = Math.abs(wrapA(tmpO.h - a.yaw));
      const want = Math.min(L.v || 9, turn > 0.3 ? 4 : 9, (len - a.s) * 0.5 + 0.8); a.v += clamp(want - a.v, -3 * dt, 1.6 * dt);
      a.s = Math.min(len, a.s + a.v * dt); polyAt(L.path, a.s, tmpO); a.pos.x = tmpO.x; a.pos.z = tmpO.z; a.yaw += wrapA(tmpO.h - a.yaw) * Math.min(1, dt * 3);
      if (a.s >= len - 0.05) { a.v = 0; if (OPS.rw === a) OPS.rw = null; a.parkTurn = a.home.yaw; nextLeg(a); }
      break;
    }
    case 'heliUp': {
      a.rpm += (1 - a.rpm) * Math.min(1, dt * 0.6); a.lightOn.beacon = true; a.lightOn.strobe = true; a.lightOn.land = true;
      if (a.rpm > 0.9) { a.pos.y += Math.min(4, (L.to - a.pos.y) * 0.8 + 1) * dt; a.ground = false; } if (a.pos.y >= L.to - 0.3) { nextLeg(a); a.v = 0; }
      break;
    }
    case 'heliDown': {
      const [x, y, z] = L.at; a.pos.x += (x - a.pos.x) * Math.min(1, dt * 1.2); a.pos.z += (z - a.pos.z) * Math.min(1, dt * 1.2); a.v *= Math.exp(-dt * 2);
      a.pitch *= Math.exp(-dt * 2); a.roll *= Math.exp(-dt * 2);
      const dh = a.pos.y - y; a.pos.y -= Math.min(4, dh * 0.6 + 0.4) * dt;
      if (a.pos.y <= y + 0.02) { a.pos.y = y; a.ground = true; nextLeg(a); }
      break;
    }
  }
  if (L.k !== 'land') a.ground = a.pos.y <= AP.y + 0.05 && a.type !== 'heli' ? true : a.ground;
}
function orbitThen(a, r) {   // a holding circle, then the rest of the way in
  const RAD = 520, c = V3(a.pos.x + Math.cos(a.yaw) * RAD, Math.max(a.pos.y, 260), a.pos.z - Math.sin(a.yaw) * RAD), pts = [];
  for (let k = 1; k <= 8; k++) { const ang = Math.atan2(a.pos.z - c.z, a.pos.x - c.x) - k * PI / 4; pts.push([c.x + Math.cos(ang) * RAD, c.y, c.z + Math.sin(ang) * RAD]); }
  pts.push(r.S[r.S.length - 1].toArray()); return route([[a.pos.x, a.pos.y, a.pos.z]].concat(pts));
}
function animatePlane(a, dt, t) {
  // gear up/down, spinning props and rotors, lights
  a.gearT = a.gearT == null ? 1 : a.gearT; a.gearK += clamp(a.gearT - a.gearK, -dt * 0.4, dt * 0.4);
  a.gear.forEach((gr) => { if (!gr.retract) return; const k = 1 - a.gearK; gr.g.rotation.x = gr.kind === 'nose' ? -k * 1.65 : 0; gr.g.rotation.z = gr.kind === 'main' ? Math.sign(gr.x) * -k * 1.5 : 0; gr.g.visible = a.gearK > 0.02; });
  const rate = a.type === 'heli' ? 26 : a.type === 'skyhawk' ? 40 : 34; a.spin.forEach((s) => { s.m.rotation[s.axis] += a.rpm * rate * s.k * dt; });
  if (a.disc) a.disc.material.opacity = clamp((a.rpm - 0.4) * 0.35, 0, 0.22);
  placePlane(a); aircraftLights(a, t);
}
function puff(a) { if (window.TownHeroes && TownHeroes._fx) TownHeroes._fx.sparks(a.pos.x, a.pos.y + 0.3, a.pos.z, 20, 0xdddddd); }

/* ── sound: engines you can hear from the ground, a cabin hum when you're aboard ── */
const SND = { on: false };
function sndStep(dt) {
  const a = C.actx; if (!a || !C.prefs || !C.prefs.music) { if (SND.g) SND.g.gain.value = 0; return; }
  if (!SND.on) {
    SND.on = true; const buf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate), d = buf.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { b = 0.985 * b + 0.015 * (Math.random() * 2 - 1); d[i] = b * 5 + (Math.random() * 2 - 1) * 0.12; }
    const s = a.createBufferSource(); s.buffer = buf; s.loop = true; const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; const g = a.createGain(); g.gain.value = 0; s.connect(f); f.connect(g); g.connect(a.destination); s.start();
    const o = a.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 110; const og = a.createGain(); og.gain.value = 0; const of = a.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 900; o.connect(of); of.connect(og); og.connect(a.destination); o.start();
    Object.assign(SND, { s, f, g, o, og });
  }
  const cam = C.camera.position; let loud = 0, pitch = 0, prop = 0;
  OPS.list.forEach((p) => { const d = Math.max(25, p.g.position.distanceTo(cam)), k = (p.type === 'airliner' ? 2.4 : p.type === 'skyhawk' || p.type === 'heli' ? 1.0 : 1.4) * p.rpm * 900 / (d * d); if (k > loud) { loud = k; pitch = p.rpm; prop = p.type === 'turboprop' || p.type === 'skyhawk' || p.type === 'heli' ? 1 : 0; } });
  if (VIEW.on && VIEW.a) { const inside = VIEW.mode === 'seat' || VIEW.mode === 'cockpit'; loud = Math.max(loud, inside ? 0.25 + 0.3 * VIEW.a.rpm : 0.6 * VIEW.a.rpm); pitch = VIEW.a.rpm; prop = VIEW.a.type === 'skyhawk' || VIEW.a.type === 'heli' ? 1 : 0; }
  const t = a.currentTime; loud = Math.min(loud, 0.9);
  SND.g.gain.setTargetAtTime(loud * 0.35, t, 0.2); SND.f.frequency.setTargetAtTime(300 + pitch * 1400, t, 0.3);
  SND.og.gain.setTargetAtTime(loud * 0.05 * prop, t, 0.2); SND.o.frequency.setTargetAtTime(prop ? (VIEW.a && VIEW.a.type === 'heli' ? 18 + pitch * 8 : 60 + pitch * 70) : 110, t, 0.3);
}
function tyreSfx() { const a = C.actx; if (!a || !C.prefs.music) return; const t = a.currentTime, s = a.createBufferSource(), b = a.createBuffer(1, a.sampleRate * 0.5, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / d.length * 6); s.buffer = b; const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1400; const g = a.createGain(); g.gain.value = 0.2; s.connect(f); f.connect(g); g.connect(a.destination); s.start(t); }

/* ════════════════════ RIDING AND FLYING ════════════════════ */
const VIEW = { on: false, a: null, mode: 'seat', yaw: 0, pitch: 0, drag: null };
function hookCamera() {
  const r = C.renderer, orig = r.render; const tmpQ = new THREE.Quaternion(), e = new THREE.Euler();
  r.render = function (scene, camera) {
    if (VIEW.on && VIEW.a && camera === C.camera && scene === C.scene && r.getRenderTarget() === null) {
      const a = VIEW.a, g = a.g; g.updateMatrixWorld(true); if (C.me3d) C.me3d.visible = false; if (a.cockpit) { a.cockpit.g.visible = VIEW.mode === 'cockpit'; cockpitStep(a); } if (a.winMesh && a.player) a.winMesh.visible = VIEW.mode !== 'cockpit';
      if (VIEW.mode === 'seat' || VIEW.mode === 'cockpit') {
        const p = VIEW.mode === 'seat' ? VIEW.seat : VIEW.cockpitPos; const wp = (VIEW.mode === 'seat' ? a.body : g).localToWorld(V3(p.x, p.y, p.z)); camera.position.copy(wp);
        g.getWorldQuaternion(tmpQ); e.set(VIEW.pitch, VIEW.baseYaw + VIEW.yaw, 0, 'YXZ'); camera.quaternion.copy(tmpQ).multiply(new THREE.Quaternion().setFromEuler(e));
        camera.near = 0.14;
      } else {
        // chase camera: behind and above, easing after the aircraft
        const dist = a.type === 'airliner' ? 52 : a.type === 'turboprop' ? 40 : a.type === 'heli' ? 18 : 15, back = V3(0, 0, -1).applyAxisAngle(V3(0, 1, 0), a.yaw + VIEW.yaw), want = a.g.position.clone().addScaledVector(back, dist).add(V3(0, dist * 0.28 + 2 - VIEW.pitch * dist, 0));
        const gmin = (window.TownHeroes && TownHeroes.groundAt ? TownHeroes.groundAt(want.x, want.z) : 0) + 1.5; if (want.y < gmin) want.y = gmin;
        VIEW.cp = VIEW.cp || want.clone(); VIEW.cp.lerp(want, 0.12); camera.position.copy(VIEW.cp); camera.lookAt(a.g.position.x, a.g.position.y + 2, a.g.position.z); camera.near = 0.3;
      }
      camera.far = Math.max(camera.far, 6000); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    }
    return orig.call(r, scene, camera);
  };
  // drag to look around
  const cv = C.renderer.domElement;
  cv.addEventListener('pointerdown', (ev) => { if (!VIEW.on) return; VIEW.drag = { x: ev.clientX, y: ev.clientY, yaw: VIEW.yaw, pitch: VIEW.pitch }; });
  window.addEventListener('pointermove', (ev) => { if (!VIEW.on || !VIEW.drag) return; VIEW.yaw = VIEW.drag.yaw - (ev.clientX - VIEW.drag.x) * 0.005; VIEW.pitch = clamp(VIEW.drag.pitch - (ev.clientY - VIEW.drag.y) * 0.004, -0.8, 0.7); });
  window.addEventListener('pointerup', () => { VIEW.drag = null; });
}
TM.aloft = () => VIEW.on && VIEW.a && VIEW.a.pos.y > AP.y + 6;

/* ── the cabin, built the first time someone boards ── */
function cabinFor(a) {
  if (a.cabin) return a.cabin; const T = a.T, R = T.R, L = T.L, nose = 2.4 * R, z0 = L / 2 - nose - 1.6, z1 = -L / 2 + 3.6 * R, fy = -R * 0.36, g = new THREE.Group(); g.visible = false; a.body.add(g);
  const len = z0 - z1, wy = R * 0.33, step = 0.92;
  // the inner wall: a tube seen from inside, with a window cut every frame
  const tube = new THREE.CylinderGeometry(R - 0.12, R - 0.12, len, 36, 1, true); tube.rotateX(PI / 2); tube.translate(0, 0, (z0 + z1) / 2);
  const wm = new THREE.MeshStandardMaterial({ color: 0xece9e2, roughness: 0.7, side: THREE.BackSide });
  wm.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP;').replace('vec4 diffuseColor = vec4( diffuse, opacity );', `vec4 diffuseColor = vec4( diffuse, opacity );
      float sOff = mod(${(L / 2 - (nose + 2.6)).toFixed(3)} - vLP.z + ${(step / 2).toFixed(3)}, ${step.toFixed(3)}) - ${(step / 2).toFixed(3)};
      vec2 wq = vec2(sOff / 0.15, (vLP.y - ${wy.toFixed(3)}) / 0.2);
      float wr = length(max(abs(wq) - vec2(0.4, 0.4), 0.0));
      if (wr < 0.6 && vLP.z < ${(L / 2 - nose - 2.4).toFixed(3)} && vLP.z > ${(-L / 2 + 3.6 * R + 0.2).toFixed(3)}) discard;
      float frame = smoothstep(1.3, 0.7, wr); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82, 0.8, 0.76), frame * 0.8);
      if (vLP.y < ${(fy + 0.02).toFixed(3)}) diffuseColor.rgb = vec3(0.32, 0.3, 0.36);`); };
  g.add(new THREE.Mesh(tube, wm));
  // floor, bins, ceiling light strips
  const parts = [[new THREE.BoxGeometry(2 * Math.sqrt(R * R - fy * fy) - 0.3, 0.05, len), 0x3a3d52, 0, fy, (z0 + z1) / 2]];
  [-1, 1].forEach((sd) => { parts.push([new THREE.BoxGeometry(0.62, 0.42, len), 0xf2f0ea, sd * (R - 0.55), R * 0.62, (z0 + z1) / 2], [new THREE.BoxGeometry(0.03, 0.04, len), 0xfff6e0, sd * 0.42, R * 0.86, (z0 + z1) / 2]); });
  // seats: three and three, a row every 82 cm
  const seat = mergeCol([[new THREE.BoxGeometry(0.46, 0.12, 0.46), 0x2c3a6a, 0, 0.42, 0], [new THREE.BoxGeometry(0.46, 0.7, 0.1), 0x2c3a6a, 0, 0.78, -0.22, -0.12, 0, 0], [new THREE.BoxGeometry(0.4, 0.12, 0.06), 0xe8e0d0, 0, 1.08, -0.25], [new THREE.BoxGeometry(0.05, 0.22, 0.4), 0x22284a, 0.24, 0.55, 0], [new THREE.BoxGeometry(0.06, 0.42, 0.06), 0x707070, 0, 0.18, 0]]);
  const rows = []; for (let z = z0 - 0.6; z > z1 + 0.8; z -= 0.82) rows.push(z);
  const im = new THREE.InstancedMesh(seat, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), rows.length * 6), M = new THREE.Matrix4(); let i = 0;
  rows.forEach((z) => [-1, 1].forEach((sd) => [0, 1, 2].forEach((k) => { M.makeTranslation(sd * (0.48 + k * 0.5), fy, z); im.setMatrixAt(i++, M); })));
  g.add(im); g.add(new THREE.Mesh(mergeCol(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, emissive: 0x151515 })));
  const lamp = new THREE.PointLight(0xfff1dd, 0.6, 14); lamp.position.set(0, R * 0.7, (z0 + z1) / 2); g.add(lamp);
  // the window seat by the wing, left side
  const row = rows[Math.min(rows.length - 1, Math.round(rows.length * 0.42))], s0w = nose + 2.6, kW = Math.round(((L / 2 - row) - s0w) / step), zW = L / 2 - (s0w + kW * step);
  a.cabin = { g, seat: V3(R - 0.98, wy - 0.06, zW - 0.36) };
  return a.cabin;
}
/* ── the cockpit for the aircraft you fly yourself: a panel with live gauges, a yoke, a cabin tub ── */
function gaugeTex(kind) {
  const [cv, g] = C.mkCanvas(128, 128); g.fillStyle = '#0d0f12'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.strokeStyle = '#9aa0a6'; g.lineWidth = 3; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.stroke();
  g.strokeStyle = '#f2f2f2'; g.lineWidth = 2; for (let i = 0; i < 36; i++) { const a = i / 36 * PI * 2, r0 = i % 3 ? 50 : 44; g.beginPath(); g.moveTo(64 + Math.cos(a) * r0, 64 + Math.sin(a) * r0); g.lineTo(64 + Math.cos(a) * 56, 64 + Math.sin(a) * 56); g.stroke(); }
  if (kind === 'ai') { g.fillStyle = '#3a7bd5'; g.beginPath(); g.arc(64, 64, 42, PI, 0); g.fill(); g.fillStyle = '#7a5230'; g.beginPath(); g.arc(64, 64, 42, 0, PI); g.fill(); g.strokeStyle = '#ffcc33'; g.lineWidth = 4; g.beginPath(); g.moveTo(34, 64); g.lineTo(54, 64); g.moveTo(74, 64); g.lineTo(94, 64); g.stroke(); }
  g.fillStyle = '#ddd'; g.font = '700 14px system-ui,sans-serif'; g.textAlign = 'center'; g.fillText({ asi: 'KNOTS', alt: 'ALT', ai: '', hdg: 'HDG', vsi: 'VS', rpm: 'RPM' }[kind] || '', 64, 92);
  return C.canvasTex(cv);
}
function cockpitFor(a) {
  if (a.cockpit) return a.cockpit; const heli = a.type === 'heli', R = a.T.R, g = new THREE.Group(); g.visible = false; a.body.add(g);
  const pz = heli ? 2.95 : 1.62, py = heli ? 0.02 : -0.06, parts = [];
  parts.push([rbox(1.2, 0.4, 0.12, 0.04), 0x2a2c30, 0, py, pz], [rbox(1.26, 0.07, 0.34, 0.03), 0x141516, 0, py + 0.22, pz - 0.06]);
  [-1, 1].forEach((sd) => parts.push([new THREE.CylinderGeometry(0.025, 0.025, 0.5, 6), 0x2a2c30, sd * R * 0.86, py + 0.45, pz + 0.05, 0.35, 0, 0]));
  // the yoke (or the cyclic stick in the helicopter) in front of the pilot's seat
  if (!heli) parts.push([new THREE.CylinderGeometry(0.02, 0.02, 0.3, 6), 0x222222, 0.3, py - 0.14, pz - 0.2, PI / 2, 0, 0], [new THREE.TorusGeometry(0.11, 0.018, 6, 16, PI), 0x1c1c1c, 0.3, py - 0.1, pz - 0.36, 0, 0, PI]);
  else parts.push([new THREE.CylinderGeometry(0.018, 0.022, 0.55, 6), 0x222222, 0.4, py - 0.45, pz - 0.75, -0.25, 0, 0]);
  // the cabin tub below the window line, seen from inside
  const tub = new THREE.BufferGeometry(), P = [], N = 14, z0 = pz - 2.2, z1 = pz + 0.1, r = R * 0.96, y0 = heli ? 0.1 : 0;
  for (let i = 0; i < N; i++) { const a0 = -PI * (0.02 + 0.96 * i / N), a1 = -PI * (0.02 + 0.96 * (i + 1) / N), x0 = Math.cos(a0) * r, yA = Math.sin(a0) * r + y0, x1 = Math.cos(a1) * r, yB = Math.sin(a1) * r + y0; P.push(x0, yA, z0, x1, yB, z0, x1, yB, z1, x0, yA, z0, x1, yB, z1, x0, yA, z1); }
  tub.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); tub.computeVertexNormals();
  g.add(new THREE.Mesh(tub, new THREE.MeshStandardMaterial({ color: 0x4a4744, roughness: 0.9, side: THREE.DoubleSide })));
  g.add(new THREE.Mesh(mergeParts(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 })));
  // six round instruments with needles that move
  const kinds = ['asi', 'ai', 'alt', 'rpm', 'hdg', 'vsi'], needles = {};
  kinds.forEach((k, i) => { const x = 0.48 - (i % 3) * 0.15, y = py + 0.07 - Math.floor(i / 3) * 0.15; const d = new THREE.Mesh(new THREE.CircleGeometry(0.062, 24), new THREE.MeshBasicMaterial({ map: gaugeTex(k) })); d.position.set(x, y, pz - 0.062); d.rotation.y = PI; g.add(d);
    if (k !== 'ai') { const n = new THREE.Mesh(new THREE.PlaneGeometry(0.008, 0.05), new THREE.MeshBasicMaterial({ color: 0xffffff })); n.geometry.translate(0, 0.022, 0); n.position.set(x, y, pz - 0.064); n.rotation.y = PI; g.add(n); needles[k] = n; } });
  a.cockpit = { g, needles };
  return a.cockpit;
}
function cockpitStep(a) {
  const c = a.cockpit; if (!c || !c.g.visible) return; const N = c.needles, alt = Math.max(0, a.pos.y - AP.y) * 3.28;
  const set = (k, f) => { if (N[k]) N[k].rotation.z = -f * PI * 1.8 + PI * 0.9; };
  set('asi', clamp(a.v * 1.944 / 160, 0, 1)); set('alt', (alt % 1000) / 1000); set('rpm', a.rpm); set('vsi', clamp(((a.vel ? a.vel.y : 0) * 196.85) / 4000 + 0.5, 0, 1)); if (N.hdg) N.hdg.rotation.z = -a.yaw;
}
function board(a) {
  const cab = cabinFor(a); cab.g.visible = true; a.riders = 1; saveCam(); if (a.winMesh) a.winMesh.visible = false;
  VIEW.on = true; VIEW.a = a; VIEW.mode = 'seat'; VIEW.seat = cab.seat; VIEW.baseYaw = -PI / 2 - 0.42; VIEW.yaw = 0; VIEW.pitch = -0.22; VIEW.cp = null;
  C.me3d.visible = false; a.rideT = 0; a.said = {}; const L0 = a.plan[a.li]; if (L0.k === 'park') a.lt = L0.dur - 18;   // doors close soon after you sit down
  C.startRide({ metro: true, sitting: true, noJoyExit: true, step: () => { C.player.x = a.pos.x; C.player.z = a.pos.z; C.player.y = a.pos.y; C.player.fl = 0; },
    canExit: () => a.plan[a.li].k === 'park' && a.lt > 2 && a.rideT > 20, exitLabel: '🚶  Get off at Seaside International', exit: () => unboard(a) });
  C.toast('✈ Welcome aboard ' + a.T.name + ' · drag to look around · the chip at the top switches to the outside view');
  chip(true);
}
function unboard(a) {
  if (a.cabin) a.cabin.g.visible = false; if (a.winMesh) a.winMesh.visible = true; a.riders = 0; VIEW.on = false; VIEW.a = null; C.me3d.visible = true; chip(false);
  const ci = TM.checkIn; C.player.x = ci.x; C.player.z = ci.z; C.player.y = AP.y; C.player.heading = PI / 2; C.collide(C.player); restoreCam();
}
function saveCam() { if (VIEW.near0 == null) { VIEW.near0 = C.camera.near; VIEW.far0 = C.camera.far; } }
function restoreCam() { if (VIEW.near0 != null) { C.camera.near = VIEW.near0; C.camera.far = VIEW.far0; VIEW.near0 = null; C.camera.updateProjectionMatrix(); } }
let CHIP = null;
function chip(on) {
  if (!CHIP) { CHIP = document.createElement('div'); CHIP.className = 'ol-chip'; CHIP.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:31;display:none;align-items:center;gap:10px;padding:7px 8px 7px 16px;border-radius:999px;background:rgba(18,23,46,.62);color:#fff;font:600 14px Quicksand,system-ui,sans-serif;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);white-space:nowrap';
    CHIP.t = document.createElement('span'); CHIP.b = document.createElement('button'); CHIP.b.type = 'button'; CHIP.b.style.cssText = 'border:0;border-radius:999px;padding:5px 12px;background:rgba(255,255,255,.18);color:#fff;font:600 13px Quicksand,system-ui,sans-serif;cursor:pointer';
    CHIP.b.onclick = () => { if (!VIEW.a) return; const p = VIEW.a.player; VIEW.mode = VIEW.mode === 'chase' ? (p ? 'cockpit' : 'seat') : 'chase'; VIEW.baseYaw = VIEW.mode === 'cockpit' ? PI : VIEW.baseYaw; VIEW.yaw = 0; VIEW.pitch = VIEW.mode === 'chase' ? 0 : -0.08; VIEW.cp = null; if (VIEW.a.cabin) VIEW.a.cabin.g.visible = VIEW.mode === 'seat'; if (VIEW.a.winMesh) VIEW.a.winMesh.visible = VIEW.mode !== 'seat'; };
    CHIP.append(CHIP.t, CHIP.b); document.body.appendChild(CHIP); }
  CHIP.style.display = on ? 'flex' : 'none';
}
function chipStep() {
  if (!CHIP || !VIEW.on || !VIEW.a) return; const a = VIEW.a, alt = Math.max(0, a.pos.y - AP.y), kt = a.v * 1.944;
  let phase;
  if (a.player) phase = a.T.name + ' · ' + Math.round(kt) + ' kt · ' + Math.round(alt * 3.28) + ' ft';
  else { const k = a.plan[a.li].k; phase = { park: a.atGate && a.boarding ? 'Boarding at the gate' : 'At the gate', push: 'Pushing back', taxi: 'Taxiing to the runway', takeoff: 'Taking off', fly: alt > 300 ? 'Cruising · ' + Math.round(alt) + ' m' : 'Climbing · ' + Math.round(alt) + ' m', final: 'On final approach', land: 'Landing', taxiIn: 'Taxiing to the gate' }[k] || ''; phase = '✈ ' + a.T.name + ' · ' + phase + (k === 'fly' || k === 'final' ? ' · ' + Math.round(a.v * 3.6) + ' km/h' : ''); }
  CHIP.t.textContent = phase; CHIP.b.textContent = VIEW.mode === 'chase' ? (a.player ? '🎛 Cockpit' : '🪟 Seat') : '🎥 Outside';
  // cabin announcements
  if (!a.player && a.riders) { a.rideT += 1 / 4; const k = a.plan[a.li].k, say = (id, m) => { if (!a.said[id]) { a.said[id] = 1; C.toast(m, 4200); } };
    if (k === 'push') say('push', '🔔 Cabin crew, doors to automatic and cross-check'); if (k === 'takeoff') say('to', '🔔 Cabin crew, seats for take-off'); if (k === 'fly' && alt > 250) say('cr', '🔔 Good afternoon from the flight deck — we’re climbing out over the bay, with the mountains on your left soon');
    if (k === 'final') say('fi', '🔔 Please fasten your seatbelts, we’re beginning our approach into Seaside International'); if (k === 'taxiIn') say('ar', '🔔 Welcome to Seaside International — please stay seated until the seatbelt sign is off'); }
}

/* ── flying it yourself ── */
const PIL = { a: null, thr: 0, brake: false, up: false, down: false, keys: {} };
function pilotKeys(e, on) {
  if (!PIL.a || C.overlayOpen) return; const k = e.code;
  if (['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'KeyC', 'Space', 'KeyV', 'KeyQ', 'KeyE', 'KeyP'].includes(k)) { PIL.keys[k] = on; if (k === 'KeyP' && on && !e.repeat && PIL.a.type !== 'heli' && window.TownStrips) TownStrips.coToggle(PIL.a); if (k === 'KeyV' && on) CHIP && CHIP.b.click(); if (k === 'Space' || k === 'KeyE' && !canLeave()) { e.preventDefault(); e.stopImmediatePropagation(); } }
}
function canLeave() { const a = PIL.a; return a && a.ground && a.v < 2.5; }
function takeControl(a) {
  saveCam(); a.player = true; PIL.a = a; PIL.thr = 0; PIL.up = PIL.down = PIL.brake = false; PIL.keys = {}; a.ground = true; a.v = 0; a.vy = 0; a.vel = V3(0, 0, 0); a.gam = 0; a.lastG = AP.y; a.rpm = 0.25; a.lightOn.beacon = true; a.lightOn.nav = true; a.gearT = 1; a.gearK = 1;
  VIEW.on = true; VIEW.a = a; VIEW.mode = 'chase'; VIEW.yaw = 0; VIEW.pitch = 0; VIEW.cp = null; VIEW.cockpitPos = a.type === 'heli' ? V3(0.4, a.T.gearH + 0.62, 1.95) : V3(0.3, a.T.gearH + 0.42, 0.85); VIEW.baseYaw = PI; cockpitFor(a);
  C.me3d.visible = false;
  C.startRide({ metro: true, sitting: true, noJoyExit: true, step: (dt, mx, my) => pilotStep(a, Math.min(dt, 0.05), mx, my), canExit: canLeave, exitLabel: a.type === 'heli' ? '🚶  Climb out of the helicopter' : '🚶  Climb out of the Skyhawk', exit: () => leaveControl(a) });
  C.toast(document.body.classList.contains('touch') ? (a.type === 'heli' ? '🚁  Hold ⬆ to lift off, ⬇ to come down. Stick forward to fly, left and right to turn' : '🛩  Hold ➕ for power and steer with the stick. At 50 kt push the stick up to take off. 🛑 brakes, and 🧑‍✈️ has the co-pilot fly for you') : a.type === 'heli' ? '🚁 Space to lift · C to sink · stick forward to fly · A/D to turn · V for the cockpit' : '🛩 Shift = more power, Ctrl = less · W/S nose up/down · A/D bank to turn · Space brakes · V switches to the cockpit', 6000);
  chip(true); pilHud(true);
}
function leaveControl(a) {
  a.player = false; if (window.TownStrips && TownStrips.co) { TownStrips.co.on = false; PIL.up = PIL.down = PIL.brake = false; } PIL.a = null; VIEW.on = false; VIEW.a = null; C.me3d.visible = true; if (a.cockpit) a.cockpit.g.visible = false; if (a.winMesh) a.winMesh.visible = true; chip(false); pilHud(false); restoreCam();
  const side = V3(Math.cos(a.yaw), 0, -Math.sin(a.yaw)); C.player.x = a.pos.x + side.x * 4; C.player.z = a.pos.z + side.z * 4; C.player.y = a.pos.y; C.collide(C.player);
  a.leftAt = performance.now();
}
function resetHome(a) {   // put it back on its stand and let the schedule carry on
  a.pos.set(a.home.x, AP.y, a.home.z); a.yaw = a.home.yaw; a.pitch = a.roll = 0; a.v = 0; a.vy = 0; a.rpm = 0; a.ground = true; a.gearT = 1; a.gearK = 1;
  a.first = false; a.plan = makePlan(a); a.li = 0; a.lt = 0; a.s = 0; placePlane(a);
}
function crash(a) {
  const p = a.pos.clone(); if (window.TownHeroes && TownHeroes._fx) { const F = TownHeroes._fx; F.sparks(p.x, p.y + 1, p.z, 160, 0xffa040); F.flash(p.clone().add(V3(0, 2, 0)), 14, 0xffb060); F.shake(1); }
  if (a.type !== 'heli' && window.TownStrips && TownStrips.rescue && TownStrips.rescue(a)) return;
  C.toast('💥 Ouch — that was a hard one. Back to the airport, safe and sound', 3500);
  C.endRide(); a.player = false; resetHome(a); C.player.x = AP.ga.x1 - 6; C.player.z = (AP.ga.z0 + AP.ga.z1) / 2; C.player.y = AP.y;
}

function pilotStep(a, dt, mx, my) {
  const K = PIL.keys, T = a.T; a.lt += dt; if (a.type !== 'heli' && window.TownStrips && TownStrips.auto) { const r = TownStrips.auto(a, dt, mx, my, PIL); if (r) { mx = r[0]; my = r[1]; } }
  if (K.ShiftLeft || K.ShiftRight || PIL.up) PIL.thr = Math.min(1, PIL.thr + dt * 0.5); if (K.ControlLeft || K.ControlRight || K.KeyC || PIL.down) PIL.thr = Math.max(0, PIL.thr - dt * 0.6);
  const gnd = (x, z) => Math.max(window.TownHeroes && TownHeroes.groundAt ? TownHeroes.groundAt(x, z) : 0, deckY(x, z));
  const wet = (x, z) => (window.TownLand && TownLand.waterAt ? TownLand.waterAt(x, z) : -Infinity) > -1e9;
  if (a.type === 'heli') {
    // collective lifts, the stick tilts the rotor, A/D yaw
    const lift = (K.Space || PIL.up ? 1 : 0) - (K.KeyC || PIL.down ? 1 : 0); a.rpm += (1 - a.rpm) * Math.min(1, dt * 0.5);
    a.vel = a.vel || V3(0, 0, 0); const fwd = V3(Math.sin(a.yaw), 0, Math.cos(a.yaw));
    a.pitch += (-my * 0.32 - a.pitch) * Math.min(1, dt * 2); a.roll += (mx * 0.25 - a.roll) * Math.min(1, dt * 2);
    a.yaw -= mx * dt * 0.8 * (a.ground ? 0 : 1);
    const acc = fwd.clone().multiplyScalar(-a.pitch * 30); a.vel.addScaledVector(acc, dt); const hd = Math.abs(my) < 0.05 ? 0.9 : 0.35; a.vel.x *= Math.exp(-dt * hd); a.vel.z *= Math.exp(-dt * hd);
    const fsp = a.vel.x * fwd.x + a.vel.z * fwd.z; if (fsp < -6) { a.vel.x -= fwd.x * (fsp + 6); a.vel.z -= fwd.z * (fsp + 6); }   // it backs up only slowly
    const tvy = a.rpm > 0.9 ? lift * 7 : -2; a.vel.y += (tvy - a.vel.y) * Math.min(1, dt * 1.5);
    a.pos.addScaledVector(a.vel, dt); a.v = Math.hypot(a.vel.x, a.vel.z);
    const g = gnd(a.pos.x, a.pos.z);
    if (a.pos.y <= g) { if (a.vel.y < -7 || a.v > 18) { crash(a); return; } a.pos.y = g; a.vel.y = Math.max(0, a.vel.y); a.ground = true; a.vel.x *= Math.exp(-dt * 4); a.vel.z *= Math.exp(-dt * 4); a.pitch *= 0.8; a.roll *= 0.8; } else a.ground = false;
    a.lightOn.strobe = !a.ground; animatePlane(a, dt, performance.now() / 1000); C.player.x = a.pos.x; C.player.z = a.pos.z; C.player.y = a.pos.y; return;
  }
  // fixed wing: lift, drag, thrust and weight on a point mass with a flight-path angle; the stick asks for pitch,
  // and an angle-of-attack guard keeps a held key from flipping the aircraft (fly too slowly and it still sinks)
  a.rpm += (0.25 + PIL.thr * 0.75 - a.rpm) * Math.min(1, dt * 1.5); a.gam = a.gam || 0; a.vel = a.vel || V3(0, 0, 0);
  const m = 1100, S = 16.2, rho = 1.2, W = m * 9.81, AMAX = 0.24, vr = T.vr;
  let V = Math.max(0, a.v); const qd = 0.5 * rho * V * V;
  // controls: W (or the stick pushed up) raises the nose, S lowers it; A/D bank, and the bank turns the aircraft
  if (!a.ground) {
    a.pitch += my * 0.42 * dt; a.roll += (mx * 0.95 - a.roll) * Math.min(1, dt * 1.4);
    if (Math.abs(mx) < 0.05) a.roll *= Math.exp(-dt * 0.6);
  }
  let alpha = a.pitch - a.gam; const alphaMax = AMAX; alpha = clamp(alpha, -0.12, alphaMax); a.pitch = a.gam + alpha;
  const CL = clamp(0.32 + 4.8 * alpha, -0.3, 1.5), L = CL * qd * S, D = (0.032 + 0.05 * CL * CL) * qd * S + (a.ground ? 0.02 * W : 0);
  const Th = PIL.thr * 3600 * Math.max(0.15, 1 - V / 85);
  V += ((Th - D) / m - 9.81 * Math.sin(a.gam)) * dt;
  const br = (K.Space || PIL.brake) && a.ground ? 5 : 0; if (br) V = Math.max(0, V - br * dt); V = Math.max(0, V);
  if (!a.ground) {
    a.gam += ((L * Math.cos(a.roll) / m - 9.81 * Math.cos(a.gam)) / Math.max(V, 6)) * dt; a.gam = clamp(a.gam, -1.2, 0.9);
    a.yaw -= (L * Math.sin(a.roll) / (m * Math.max(V, 12))) * dt;
    if (V < vr * 0.75) a.pitch -= (vr * 0.75 - V) * 0.02 * dt * 10;   // a stall: the nose drops on its own
  }
  a.v = V; const ch = Math.cos(a.gam);
  a.vel.set(Math.sin(a.yaw) * ch * V, Math.sin(a.gam) * V, Math.cos(a.yaw) * ch * V);
  a.pos.addScaledVector(a.vel, dt);
  const g = gnd(a.pos.x, a.pos.z);
  if (a.pos.y <= g + 0.001) {
    const vs = a.ground ? 0 : a.vel.y, onWater = (a.pos.x < C.SEA_X2 && deckY(a.pos.x, a.pos.z) === 0 && g <= 0.05) || wet(a.pos.x, a.pos.z);
    if (!a.ground && (vs < -5 || Math.abs(a.roll) > 0.5 || a.pitch < -0.15 || onWater)) { crash(a); return; }
    if (a.ground && onWater && V > 1) { crash(a); return; }
    if (a.ground && g - a.lastG > 1.2 && V > 5) { crash(a); return; }   // ran into a wall or a roof edge
    a.pos.y = g; a.ground = true; a.gam = 0; a.roll *= Math.exp(-dt * 6);
    // on the ground: rotate with the stick once fast enough, steer with the nose wheel
    if (my > 0.2 && V > vr * 0.85) a.pitch = Math.min(0.2, a.pitch + dt * 0.3); else a.pitch += (0 - a.pitch) * Math.min(1, dt * 3);
    a.yaw -= mx * dt * clamp(V / 8, 0.25, 0.9) * 0.6;
    if (L > W && a.pitch > 0.08) { a.ground = false; a.gam = 0.02; a.pos.y += 0.05; }
  } else a.ground = false;
  a.lastG = g;
  a.gearT = 1; a.lightOn.strobe = !a.ground; a.lightOn.land = a.pos.y - g < 300;
  animatePlane(a, dt, performance.now() / 1000); C.player.x = a.pos.x; C.player.z = a.pos.z; C.player.y = a.pos.y;
}
let PH = null;
function pilHud(on) {
  if (!PH) {
    PH = document.createElement('div'); PH.style.cssText = 'position:fixed;right:84px;bottom:22px;z-index:31;display:none;gap:10px;align-items:flex-end;user-select:none;-webkit-user-select:none;touch-action:none';
    const mk = (t, down, up) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.style.cssText = 'width:56px;height:56px;border-radius:50%;border:1px solid rgba(255,255,255,.35);background:rgba(18,23,46,.55);color:#fff;font-size:20px;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);touch-action:none'; b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture(e.pointerId); } catch (er) {} down(); }); ['pointerup', 'pointercancel'].forEach((ev) => b.addEventListener(ev, () => up && up())); return b; };
    const col = document.createElement('div'); col.style.cssText = 'display:flex;flex-direction:column;gap:10px';
    PH.up = mk('➕', () => { PIL.up = true; }, () => { PIL.up = false; }); PH.down = mk('➖', () => { PIL.down = true; }, () => { PIL.down = false; }); PH.brake = mk('🛑', () => { PIL.brake = true; }, () => { PIL.brake = false; });
    col.append(PH.up, PH.down); PH.co = mk('🧑‍✈️', () => { if (PIL.a && window.TownStrips) TownStrips.coToggle(PIL.a); }); PH.co.setAttribute('aria-label', 'Co-pilot'); PH.co.title = 'Co-pilot (P)'; const c2 = document.createElement('div'); c2.style.cssText = 'display:flex;flex-direction:column;gap:10px'; c2.append(PH.co, PH.brake); PH.append(c2, col);
    PH.panel = document.createElement('div'); PH.panel.className = 'ol-pil'; PH.panel.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:31;display:none;padding:8px 14px;border-radius:14px;background:rgba(10,14,20,.62);color:#bff3c8;font:600 13px ui-monospace,Consolas,monospace;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);pointer-events:none;white-space:pre-line;width:max-content;max-width:min(92vw,620px);text-align:center';
    document.body.append(PH, PH.panel);
  }
  PH.style.display = on ? 'flex' : 'none'; PH.panel.style.display = on ? 'block' : 'none';
}
function pilHudStep() {
  if (!PH || !PIL.a) return; const a = PIL.a, alt = Math.max(0, a.pos.y - Math.max(0, deckY(a.pos.x, a.pos.z), window.TownHeroes && TownHeroes.groundAt ? TownHeroes.groundAt(a.pos.x, a.pos.z) : 0));
  const hdg = (((-a.yaw + PI) * 180 / PI) % 360 + 360) % 360, vs = (a.vel ? a.vel.y : 0) * 196.85;
  { const co = a.type !== 'heli' && window.TownStrips && TownStrips.list.length; PH.co.style.display = co ? '' : 'none'; if (co) PH.co.style.background = TownStrips.co.on ? 'rgba(42,140,92,.85)' : 'rgba(18,23,46,.55)'; }
  { const b = canLeave() ? '92px' : '18px'; if (PH.panel.style.bottom !== b) PH.panel.style.bottom = b; }   /* leave room for the button that lets you out */
  PH.up.textContent = a.type === 'heli' ? '⬆' : '➕'; PH.down.textContent = a.type === 'heli' ? '⬇' : '➖';
  PH.panel.textContent = (a.type === 'heli' ? 'ROTOR ' + Math.round(a.rpm * 100) + '%' : 'THR ' + Math.round(PIL.thr * 100) + '%') + '   SPD ' + Math.round(a.v * 1.944) + ' kt   ALT ' + Math.round(alt * 3.28) + ' ft   VS ' + Math.round(vs) + ' fpm   HDG ' + String(Math.round(hdg)).padStart(3, '0') + '°' + (a.type !== 'heli' && a.v > 4 && a.v < a.T.vr * 0.82 && !a.ground ? '\n⚠ STALL' : '');
  if (a.type !== 'heli' && window.TownStrips && TownStrips.guide) { const g = TownStrips.guide(a); if (g) PH.panel.textContent += '\n' + g; }
}

/* ════════════════════ INIT ════════════════════ */
TM.init = async function (api) {
  C = api; THREE = api.THREE;
  tmpV = new THREE.Vector3(); tmpV2 = new THREE.Vector3();
  if (!TM.active() || !window.TownWorld || !TownWorld.terrainH) return;
  TM.glowTex = (TownWorld.glow && TownWorld.glow()) || null;
  const step = (n, fn) => { try { fn(); } catch (e) { console.warn('[metro] ' + n, e); } };
  step('city', () => City.build());
  step('traffic', () => Traffic.build());
  step('bridge', () => Bridge.build());
  step('airport', () => Airport.build());
  step('fleet', () => {
    spawnPlane('airliner', { kind: 'stand', x: -419 - TYPES.airliner.L / 2, z: AP.stands[1], yaw: PI / 2 }, true);
    spawnPlane('turboprop', { kind: 'stand', x: -419 - TYPES.turboprop.L / 2, z: AP.stands[3], yaw: PI / 2 }, true).first = true;
    const a3 = spawnPlane('airliner', { kind: 'stand', x: -419 - TYPES.airliner.L / 2, z: AP.stands[0], yaw: PI / 2 }, true); a3.plan[0].dur = 150;
    spawnPlane('bizjet', { kind: 'ga', x: -420, z: -300, yaw: -PI / 2 }, true).plan[0].dur = 110;
    // yours: a Skyhawk and a helicopter that are always there, whatever the timetable does
    [['skyhawk', { kind: 'ga', x: -398, z: -265, yaw: -PI / 2 }], ['heli', { kind: 'heli', x: AP.heli.x, z: AP.heli.z, yaw: -PI / 2 }]].forEach(([k, h]) => { const a = spawnPlane(k, h, true); a.mine = true; a.plan = makePlan(a); });
    spawnPlane('heli', { kind: 'heli', x: AP.tours.x, z: AP.tours.z, yaw: -PI / 2 }, true);   // the tour helicopter keeps flying to the tower and back
  });
  // beacons can only be made once the city and bridge have added theirs
  step('beacons', () => { if (City.beacons) { City.beacons.geometry.setAttribute('position', new THREE.Float32BufferAttribute(BEACONS.flat(), 3)); } });
  hookCamera();
  window.addEventListener('keydown', (e) => pilotKeys(e, true), true); window.addEventListener('keyup', (e) => pilotKeys(e, false), true);
  // boarding, flying, and getting out
  C.candidateHooks.push(() => {
    if (C.ride || !TM.checkIn) return null; const P = C.player;
    if (Math.hypot(P.x - TM.checkIn.x, P.z - TM.checkIn.z) < 7) { const a = OPS.list.find((p) => p.type === 'airliner' && p.boarding); if (a) return { label: '✈  Board ' + a.T.name + ' — a scenic flight round the coast', run: () => board(a) }; const nxt = OPS.list.filter((p) => p.type === 'airliner').map((p) => p.plan[p.li].k); return { label: '✈  No flight boarding just now — next one soon', run: () => C.toast('✈ Flights board every few minutes — the departures board shows ' + nxt.join(' / ')) }; }
    const near = OPS.list.filter((a) => !a.player && a.plan[a.li].k === 'park').map((a) => ({ a, d: Math.hypot(P.x - a.pos.x, P.z - a.pos.z) })).sort((p, q) => p.d - q.d);
    for (const { a, d } of near) { if (a.type === 'airliner' && a.boarding && d < 26) return { label: '✈  Board ' + a.T.name + ' — a scenic flight round the coast', run: () => board(a) }; if ((a.type === 'skyhawk' && d < 9) || (a.type === 'heli' && d < 10)) return { label: a.type === 'heli' ? '🚁  Fly the helicopter' : '🛩  Fly the Skyhawk', run: () => takeControl(a) }; }
    return null;
  });
  C.frameHooks.push((dt) => {
    dt = Math.min(dt, 0.1); const t = performance.now() / 1000; OPS.t += dt;
    const sd = C.sun ? C.sun.position.clone().sub(C.sun.target ? C.sun.target.position : V3(0, 0, 0)).normalize().y : 1; const WU = window.TownWorld && TownWorld.U; NIGHT.value = WU && WU.uNight ? clamp(WU.uNight.value, 0, 1) * (window.TOWN_GRID == null ? 1 : window.TOWN_GRID) : smooth(0.18, -0.08, sd);   // the castle keeps a moon-'sun' up at night, so ask the sky
    try { Traffic.step(dt); } catch (e) { if (!Traffic._e) { Traffic._e = 1; console.warn('[metro] traffic', e); } }
    // rain: the asphalt darkens and turns glossy, so the lights and the sky shine in it
    { const wet = WU && WU.uWet ? WU.uWet.value : 0; if (Math.abs(wet - (TM._wet || 0)) > 0.005) { TM._wet = wet; TM.wetMats.forEach((m) => { m.roughness = lerp(m.userData.r0 || (m.userData.r0 = m.roughness), 0.22, wet); m.color.setScalar(1 - 0.38 * wet); m.envMapIntensity = lerp(m.userData.e0 || (m.userData.e0 = m.envMapIntensity == null ? 1 : m.envMapIntensity), 1.8, wet); }); } }
    // yours come home when you are back at the airport and have left one far away; and arriving by car, you are told how to fly
    if ((OPS.tk = (OPS.tk || 0) + dt) > 1) { OPS.tk = 0; const P = C.player, at = P.x < AP.ga.x1 + 90 && P.x > AP.ga.x0 - 60 && P.z < AP.ga.z1 + 120 && P.z > -820; OPS.list.forEach((a) => { if (!a.mine || a.player) return; const d = Math.hypot(P.x - a.pos.x, P.z - a.pos.z); if (at && a.leftAt && !C.ride && d > 60 && Math.hypot(a.pos.x - a.home.x, a.pos.z - a.home.z) > 40) { a.leftAt = 0; resetHome(a); } if (C.ride && C.ride.car && d < 14 && performance.now() - (OPS.tip || -1e6) > 90000) { OPS.tip = performance.now(); C.toast(a.type === 'heli' ? '🚁  Get out of the car to fly the helicopter' : '🛩  Get out of the car to fly the Skyhawk', 3600); } }); }
    try { Airport.step(dt, t); } catch (e) {}
    OPS.list.forEach((a) => { try { if (!a.player) { if (a.leftAt) { a.rpm += (0 - a.rpm) * Math.min(1, dt * 0.5); a.lightOn.strobe = a.lightOn.land = a.lightOn.beacon = false; placePlane(a); } else opStep(a, dt, t); animatePlane(a, dt, t); } else if (a.leftAt) a.leftAt = 0; } catch (e) { if (!a._e) { a._e = 1; console.warn('[metro] op', e); } } });
    // a plane someone left out on the grass goes home once nobody is near it
    OPS.list.forEach((a) => { if (!a.player && a.leftAt && performance.now() - a.leftAt > 30000 && Math.hypot(C.player.x - a.pos.x, C.player.z - a.pos.z) > 60 && !(window.TownStrips && TownStrips.keep(a))) { a.leftAt = 0; resetHome(a); } });
    if (City.lampGlow) { City.lampGlow.material.opacity = NIGHT.value; City.lampPools.material.opacity = NIGHT.value * 0.85; City.lampPools.visible = NIGHT.value > 0.02; }
    try { sndStep(dt); chipStep(); pilHudStep(); } catch (e) {}
  });
  // places to go
  try {
    const TL = C.TELE, at = (() => { let i = -1; TL.forEach((t, j) => { if (t.grp === 'Outside') i = j; }); return i + 1; })();
    const add = [{ id: 'mc_square', grp: 'Outside', label: '🏙  Metro City', x: 8 + 4, z: -337, yaw: -Math.PI / 2, fl: 0 }, { id: 'mc_air', grp: 'Outside', label: '✈  Seaside International', x: TM.checkIn.x + 3, z: TM.checkIn.z, yaw: -Math.PI / 2, fl: 0 }, { id: 'mc_ga', grp: 'Outside', label: '🛩  Airfield (fly a plane)', x: -372, z: -270, yaw: Math.PI / 2, fl: 0 }];
    if (at > 0) TL.splice(at, 0, ...add); else TL.push(...add);
  } catch (e) {}
  C.menuExtras.push(() => ({ label: '✈  Flights & airport', run: openFlights }));
  window.__metro = TM; TM.OPS = OPS; TM._dev = { City, Airport, OPS, board, takeControl, VIEW, PIL, resetHome, TYPES, buildAircraft, pilotStep,
    ff(sec, dt) { dt = dt || 0.1; let t = performance.now() / 1000; for (let k = 0; k < sec / dt; k++) { t += dt; OPS.list.forEach((a) => { if (!a.player) { opStep(a, dt, t); animatePlane(a, dt, t); } }); } return OPS.list.map((a) => a.type + ':' + a.plan[a.li].k + '@' + a.pos.toArray().map((v) => Math.round(v)).join(',')); } };
};
function openFlights() {
  const sheet = C.mk('div', 'sheet glass'); sheet.append(C.mk('h2', '', '✈  Seaside International'));
  const st = { park: 'at the gate', push: 'pushing back', taxi: 'taxiing out', takeoff: 'taking off', fly: 'in the air', final: 'on approach', land: 'landing', taxiIn: 'taxiing in', heliUp: 'lifting off', heliDown: 'landing' };
  const list = C.mk('div', 'sub'); list.style.cssText = 'font:600 14px ui-monospace,Consolas,monospace;white-space:pre;line-height:1.7;text-align:left';
  const draw = () => { list.textContent = OPS.list.map((a) => (a.type === 'heli' ? '🚁 ' : a.type === 'skyhawk' ? '🛩 ' : '✈ ') + a.T.name.padEnd(18) + (a.player ? 'you’re flying it' : (st[a.plan[a.li].k] || '') + (a.boarding ? ' · BOARDING' : ''))).join('\n'); };
  draw(); const iv = setInterval(() => { if (!document.body.contains(list)) { clearInterval(iv); return; } draw(); }, 1000); sheet.append(list);
  sheet.append(C.mk('p', 'sub', 'Board an airliner at the terminal’s departures door when it says BOARDING, or head to the airfield to fly the Skyhawk or the helicopter yourself. The bridge from Metro City’s Harbour Road walks you straight there.'));
  const row = C.mk('div', 'srow'); [['✈  Terminal', 'mc_air'], ['🛩  Airfield', 'mc_ga'], ['🏙  Metro City', 'mc_square']].forEach(([t, id]) => row.append(C.btn(t, () => { C.closeOverlay(); const tt = C.TELE.find((x) => x.id === id); if (tt) C.teleport(tt); }, 'pbtn ghost'))); sheet.append(row); if (window.TownStrips && TownStrips.list.length) TownStrips.sheet(sheet);
  sheet.append(C.btn('Done', C.closeOverlay, 'pbtn')); C.openOverlay(sheet);
}
})();
