/* ════════════════════════════════════════════════════════════════════════
   TOWN LOOK — the light, the snow and the trees.

   • A filmic curve for everything outdoors: bright paving, lawns and snow roll
     off softly instead of burning out to flat white. Indoors nothing changes.
   • Snow that settles on whatever faces the sky (materials marked SNOWY).
   • Trees with real foliage: leaf clusters on branching trunks, boughs of
     needles, palms with feathered fronds. Close up they are full 3D; far away
     each one becomes a light picture of itself, so there can be thousands.

   Loaded straight after three.js, before any material is compiled.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
'use strict';
const TL = window.TownLook = { on: false };
const Q = new URLSearchParams(location.search), PI = Math.PI;
const want = Q.get('gfx') || (() => { try { return localStorage.getItem('world-gfx') || ''; } catch (e) { return ''; } })();
if (!window.THREE || THREE.REVISION !== '128') return;

/* ── one number carries two things to every shader: whole part = film curve (0..100), fraction = snow depth ── */
const LIB = THREE.ShaderLib;
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
vec3 CustomToneMapping( vec3 color ) {
  float k = floor( toneMappingExposure ) / 100.0; if ( k < 0.005 ) return color;
  vec3 c = max( color, vec3( 0.0 ) ), x = max( c - 0.5, vec3( 0.0 ) );
  vec3 s = min( c, vec3( 0.5 ) ) + x / ( 1.0 + x * 1.75 );
  s = mix( s, s * s * ( 3.0 - 2.0 * s ), 0.22 );
  float l = dot( s, vec3( 0.2126, 0.7152, 0.0722 ) );
  s = mix( vec3( l ), s, 0.9 );
  return mix( color, s, k );
}`);
// flat pictures (signs, screens, glows) keep their exact colours
['basic', 'sprite', 'points', 'dashed'].forEach((n) => { if (LIB[n]) LIB[n].fragmentShader = LIB[n].fragmentShader.replace('#include <tonemapping_fragment>', ''); });
// snow
const SNOW_V = `#include <project_vertex>
#ifdef SNOWY
  { vec4 sp = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    sp = instanceMatrix * sp;
  #endif
  vSnP = ( modelMatrix * sp ).xyz; vSnN = inverseTransformDirection( normalize( transformedNormal ), viewMatrix ); }
#endif`;
const GRASS_FN = `
#if defined( GRASSY ) || defined( SNOWY )
float gh( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1030 ) ); p += dot( p, p.yx + 33.33 ); return fract( ( p.x + p.y ) * p.x * 7.0 ); }
float gn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( gh( i ), gh( i + vec2( 1.0, 0.0 ) ), f.x ), mix( gh( i + vec2( 0.0, 1.0 ) ), gh( i + vec2( 1.0, 1.0 ) ), f.x ), f.y ); }
#endif
`;
const SNOW_F = `#include <color_fragment>
#ifdef GRASSY
  { vec2 q = vSnP.xz; float d = distance( vSnP, cameraPosition ), a = gn( q * 0.031 ), b = gn( q * 0.19 + 7.0 ), c = d < 60.0 ? mix( gn( q * vec2( 3.1, 2.7 ) ), 0.5, smoothstep( 18.0, 60.0, d ) ) : 0.5, e = d < 22.0 ? mix( gn( q * 17.0 ), 0.5, smoothstep( 6.0, 22.0, d ) ) : 0.5;
    diffuseColor.rgb *= 0.62 + 0.22 * a + 0.17 * b + 0.2 * c + 0.28 * e;
    diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1.32, 1.06, 0.7 ), smoothstep( 0.45, 0.85, a * 0.55 + b * 0.5 ) * 0.55 );
    float g = dot( diffuseColor.rgb, vec3( 0.3, 0.6, 0.1 ) ); diffuseColor.rgb = mix( vec3( g ), diffuseColor.rgb, 0.84 ); }
#endif
#if defined( SNOWY ) && defined( TONE_MAPPING )
  { float sn = fract( toneMappingExposure ) * 1.03;
    if ( sn > 0.01 ) {
      vec2 q = vSnP.xz; float n = sin( q.x * 0.31 + sin( q.y * 0.23 ) * 1.7 ) * sin( q.y * 0.37 + sin( q.x * 0.19 ) * 1.3 ) * 0.5 + sin( q.x * 1.9 + q.y * 0.7 ) * sin( q.y * 2.3 - q.x * 0.5 ) * 0.2;
      float sd = distance( vSnP, cameraPosition ), fine = sd < 16.0 ? mix( gn( q * 13.0 ), 0.5, smoothstep( 3.0, 16.0, sd ) ) : 0.5;   // soft grain close by, none further off: hard squares here crawled as the view turned
      #ifdef GRASSY
      float cov = smoothstep( -0.02, 0.24, vSnN.y + n * 0.06 )
      #else
      float cov = smoothstep( 0.38, 0.8, vSnN.y + n * 0.12 )
      #endif
      * smoothstep( 0.0, 0.55, sn * 1.5 - 0.28 - n * 0.42 );
      #if defined( FLOWERS ) && defined( USE_COLOR )
      cov *= 0.72 * smoothstep( 0.8, 1.0, vColor.r ) * smoothstep( 0.2, 0.75, gn( q * 9.0 + vSnP.y * 7.0 ) );   // only a dusting on top of blossoms: a whole white card read as broken bits
      #endif
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.70, 0.735, 0.79 ) * ( 0.965 + fine * 0.05 + n * 0.03 ), cov * 0.96 );
    } }
#endif`;
['lambert', 'standard', 'physical', 'phong'].forEach((n) => {
  const s = LIB[n]; if (!s) return;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n#ifdef SNOWY\nvarying vec3 vSnP; varying vec3 vSnN;\n#endif').replace('#include <project_vertex>', SNOW_V);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n#ifdef SNOWY\nvarying vec3 vSnP; varying vec3 vSnN;\n#endif' + GRASS_FN).replace('#include <color_fragment>', SNOW_F);
});
let REN = null; TL.film = 0; TL.snow = 0;
TL.attach = (renderer) => { REN = renderer; if (want === 'classic') return; renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 0; TL.on = !!renderer.capabilities.isWebGL2; };
TL.day = 1; TL.indoors = null;
TL.setLight = (k, day) => { TL.film = k; if (day != null) TL.day = day; if (REN && REN.toneMapping === THREE.CustomToneMapping) REN.toneMappingExposure = Math.floor(k * 100) + (k > 0.5 && !(TL.indoors && TL.indoors()) ? Math.min(0.97, TL.snow * 0.97) : 0); };
// mark a material (or everything under an object that faces the sky) as somewhere snow can lie
TL.snowy = (m) => { if (!m || Array.isArray(m) || !(m.isMeshLambertMaterial || m.isMeshStandardMaterial || m.isMeshPhongMaterial) || m.transparent) return; if (m.defines && m.defines.SNOWY) return; m.defines = Object.assign({}, m.defines || {}, { SNOWY: 1 }); m.needsUpdate = true; };

/* ════════════════════ FOLIAGE ════════════════════ */
let sd = 7; const R = () => { sd = (sd * 16807) % 2147483647; return (sd - 1) / 2147483646; }, RR = (a, b) => a + R() * (b - a);
const F = { ready: false, kinds: {}, uni: { uT: { value: 0 }, uSeasonC: { value: new THREE.Color(1, 1, 1) }, uSeasonC2: { value: new THREE.Color(1, 1, 1) }, uSeasonK: { value: 0 } } };
TL.F = F;

/* ── after everything is built: find the lawns, roofs and pavements ── */
const AVG = new Map(), AHEAD = new Map();
// reading a picture back from the graphics chip is slow, so all of them are shrunk onto one sheet and read once
function ahead(im) { const q = AHEAD.get(im); if (q) return q; readAll([im]); return AHEAD.get(im); }
function readAll(list) {
  const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S * 4; for (let i = 0; i < list.length; i += S * S) { const part = list.slice(i, i + S * S), g = cv.getContext('2d'); g.clearRect(0, 0, S * 4, S * 4); part.forEach((im, k) => { try { g.drawImage(im, (k % S) * 4, (k / S | 0) * 4, 4, 4); } catch (e) {} }); const D = g.getImageData(0, 0, S * 4, S * 4).data; part.forEach((im, k) => { const o = new Uint8ClampedArray(64); for (let y = 0; y < 4; y++) { const a = (((k / S | 0) * 4 + y) * S * 4 + (k % S) * 4) * 4; o.set(D.subarray(a, a + 16), y * 16); } AHEAD.set(im, o); }); }
}
function avg(m) {   // the average colour of a material
  const c = m.color.clone(), im = m.map && m.map.image; if (!im || !(im.width > 0)) return c; let a = AVG.get(im);
  if (!a) { a = new THREE.Color(1, 1, 1); try { const d = ahead(im); let r = 0, gg = 0, b = 0; for (let i = 0; i < 64; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; } a.setRGB(r / 4080, gg / 4080, b / 4080); } catch (e) {} AVG.set(im, a); }
  return c.multiply(a);
}
TL.sweep = (C) => {
  if (!TL.on) return; const bb = new THREE.Box3(), wet = new Set((window.TownMetro && TownMetro.wetMats) || []), seen = new Set(), sz = new THREE.Vector3(); C.scene.updateMatrixWorld(true);
  { const all = new Set(); C.scene.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh) [].concat(o.material || []).forEach((m) => { const im = m && m.map && m.map.image; if (im && im.width > 0 && !m.transparent) all.add(im); }); }); try { readAll([...all]); } catch (e) {} }
  C.scene.traverse((o) => {
    if (!o.isMesh || o.isSkinnedMesh || o.userData.noSnow || !o.geometry || !o.material) return; const L = Array.isArray(o.material) ? o.material : [o.material]; if (L.every((m) => seen.has(m))) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); bb.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).getSize(sz); if (bb.max.y < -3 || Math.max(sz.x, sz.z) < 9 && !o.isInstancedMesh) return; const flat = sz.y < 0.7 && sz.x * sz.z > 60;
    L.forEach((m) => { if (seen.has(m) || !m || m.transparent || m.userData.noSnow || !(m.isMeshLambertMaterial || m.isMeshStandardMaterial)) return; if (wet.has(m)) { seen.add(m); return; }
      const c = avg(m), lum = c.r * 0.3 + c.g * 0.6 + c.b * 0.1; if (flat && !m.vertexColors && lum < 0.36 && Math.abs(c.r - c.b) < 0.08) { seen.add(m); return; }   // roads are ploughed
      seen.add(m); TL.snowy(m); if (flat && !m.vertexColors && c.g > c.r * 1.12 && c.g > c.b * 1.2) { m.defines.GRASSY = 1; m.needsUpdate = true; } });
  });
  const LM = window.TownWorld && TownWorld.parts && TownWorld.parts.Land && TownWorld.parts.Land.mesh; if (LM && LM.material) { TL.snowy(LM.material); LM.material.defines.GRASSY = 1; }
  AHEAD.clear(); AVG.clear();
};

// the leaf atlas: [0,.5]x[.5,1] leaves · [.5,1]x[.5,1] needles · [0,.5]x[0,.5] palm frond · right bottom: bark (brown | birch)
function leafAtlas() {
  const N = 1024, H = 512, cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'); sd = 99;
  const leaf = (x, y, a, l, w, v) => {
    g.save(); g.translate(x, y); g.rotate(a); const c = v * 255 | 0; g.fillStyle = `rgb(${c},${c},${c})`; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.25, -w, l * 0.7, -w * 0.8, l, 0); g.bezierCurveTo(l * 0.7, w * 0.8, l * 0.25, w, 0, 0); g.fill();
    const d = Math.min(255, c * 1.16) | 0; g.fillStyle = `rgba(${d},${d},${d},.8)`; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(l * 0.25, -w, l * 0.7, -w * 0.8, l, 0); g.lineTo(0, 0); g.fill(); g.restore();
  };
  // leaves: a spray of twigs, darker behind, lighter in front
  const cell = (ox, oy, f) => { g.save(); g.beginPath(); g.rect(ox, oy, H, H); g.clip(); g.translate(ox, oy); f(); g.restore(); };
  cell(0, 0, () => {
    for (let pass = 0; pass < 3; pass++) for (let t = 0; t < 13; t++) {
      const a = t / 13 * PI * 2 + RR(-0.2, 0.2) + pass, L = RR(110, 205) * (1 - pass * 0.17), sx = 256 + Math.cos(a) * 16, sy = 256 + Math.sin(a) * 16;
      if (!pass) { g.strokeStyle = 'rgb(84,72,58)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(256, 256); g.lineTo(256 + Math.cos(a) * L * 0.8, 256 + Math.sin(a) * L * 0.8); g.stroke(); }
      for (let i = 2; i < 10; i++) { const u = i / 9, x = sx + Math.cos(a) * L * u, y = sy + Math.sin(a) * L * u, s = i % 2 ? 1 : -1; leaf(x, y, a + s * RR(0.5, 1.2), RR(30, 48), RR(10, 15), 0.42 + pass * 0.17 + RR(-0.08, 0.14)); }
      leaf(sx + Math.cos(a) * L, sy + Math.sin(a) * L, a + RR(-0.3, 0.3), 44, 14, 0.55 + pass * 0.15);
    }
    for (let i = 0; i < 26; i++) { const a = i * 2.4, d = 4 + i * 2.2; leaf(256 + Math.cos(a) * d, 256 + Math.sin(a) * d, a + RR(-0.9, 0.9), RR(34, 50), RR(11, 15), 0.6 + RR(-0.1, 0.25)); }
  });
  // needles: a bough growing from the left edge to the right
  cell(H, 0, () => {
    const twig = (x, y, a, L, dens, v) => { g.strokeStyle = 'rgb(92,70,50)'; g.lineWidth = Math.max(1.5, L / 60); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke(); const n = L * dens; for (let i = 0; i < n; i++) { const u = i / n, px = x + Math.cos(a) * L * u, py = y + Math.sin(a) * L * u, s = i % 2 ? 1 : -1, c = (v + RR(-0.12, 0.16)) * 255 | 0, l = RR(13, 22) * (1 - u * 0.35); g.strokeStyle = `rgb(${c},${c},${c})`; g.lineWidth = 2.6; g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(a + s * 0.75) * l, py + Math.sin(a + s * 0.75) * l); g.stroke(); } };
    for (let pass = 0; pass < 2; pass++) for (let i = 1; i < 15; i++) { const u = i / 15, x = 8 + u * 460, w = Math.sin(Math.min(1, u * 1.25 + 0.12) * PI * 0.62) * (1 - u * u * 0.75), L = 225 * w * RR(0.8, 1.05); for (const s of [-1, 1]) { const a = s * RR(0.75, 0.98); twig(x, 256, a, L, 0.55, 0.42 + pass * 0.2); if (L > 70) { twig(x + Math.cos(a) * L * 0.45, 256 + Math.sin(a) * L * 0.45, a - s * 0.6, L * 0.42, 0.5, 0.5 + pass * 0.2); twig(x + Math.cos(a) * L * 0.3, 256 + Math.sin(a) * L * 0.3, a + s * 0.55, L * 0.32, 0.5, 0.46 + pass * 0.2); } } }
    twig(4, 256, 0, 494, 0.6, 0.66);
  });
  // palm frond: long narrow leaflets, both sides of a stem
  cell(0, H, () => { g.strokeStyle = 'rgb(150,140,90)'; g.lineWidth = 7; g.beginPath(); g.moveTo(0, 256); g.lineTo(500, 256); g.stroke(); for (let i = 0; i < 62; i++) { const u = i / 62, x = 20 + u * 470, L = 215 * Math.pow(Math.sin(Math.min(1, u * 1.05 + 0.1) * PI * 0.86 + 0.25), 0.7); if (!(L > 0)) continue; for (const s of [-1, 1]) leaf(x, 256, s * RR(0.85, 1.05) * (1 - u * 0.5), L, 8, RR(0.55, 0.9)); } leaf(480, 256, 0, 30, 7, 0.8); });
  // bark
  cell(H, H, () => {
    g.fillStyle = 'rgb(112,88,66)'; g.fillRect(0, 0, 256, H); g.fillStyle = 'rgb(214,205,184)'; g.fillRect(256, 0, 256, H);
    for (let i = 0; i < 900; i++) { const x = R() * 256, y = R() * H, l = RR(18, 90), v = R(); g.strokeStyle = v < 0.6 ? 'rgba(52,38,26,.5)' : 'rgba(165,136,106,.4)'; g.lineWidth = RR(1, 4); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + RR(-6, 6), y + l / 2, x + RR(-4, 4), y + l); g.stroke(); }
    g.save(); g.beginPath(); g.rect(256, 0, 256, H); g.clip(); for (let i = 0; i < 120; i++) { g.fillStyle = 'rgba(48,40,32,' + RR(0.3, 0.85) + ')'; g.fillRect(256 + R() * 256, R() * H, RR(10, 60), RR(1.5, 6)); } g.restore();
  });
  // bleed the colour past the edges of every leaf so nothing gets a dark halo in the distance
  const im = g.getImageData(0, 0, N, N).data, out = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const s = (y * N + x) * 4, d = ((N - 1 - y) * N + x) * 4, a = im[s + 3]; if (a > 8) { out[d] = im[s]; out[d + 1] = im[s + 1]; out[d + 2] = im[s + 2]; } else out[d] = out[d + 1] = out[d + 2] = 150; out[d + 3] = a; }
  const t = new THREE.DataTexture(out, N, N, THREE.RGBAFormat); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/* ── a small geometry builder: position, normal, uv, shade ── */
class Geo {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  v(p, n, u, v, c) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.u.push(u, v); this.c.push(c, c, c); return this.p.length / 3 - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeBoundingBox(); g.computeBoundingSphere(); return g; }
  // a tapering limb through a list of [x, y, z, r]
  limb(pts, sides, birch) {
    const u0 = birch ? 0.77 : 0.52, uw = 0.21; let prev = null, len = 0;
    pts.forEach((q, k) => {
      const nx = pts[Math.min(k + 1, pts.length - 1)], pv = pts[Math.max(k - 1, 0)], d = new THREE.Vector3(nx[0] - pv[0], nx[1] - pv[1], nx[2] - pv[2]).normalize(), s = new THREE.Vector3(1, 0, 0.01).cross(d).normalize(), t = d.clone().cross(s), ring = [];
      if (k) len += Math.hypot(q[0] - pv[0], q[1] - pv[1], q[2] - pv[2]);
      for (let j = 0; j <= sides; j++) { const a = j / sides * PI * 2, c = Math.cos(a), sn = Math.sin(a), n = [s.x * c + t.x * sn, s.y * c + t.y * sn, s.z * c + t.z * sn], r = q[3] * (k === 0 ? 1 + 0.22 * Math.abs(Math.sin(a * 2.5)) : 1); ring.push(this.v([q[0] + n[0] * r, q[1] + n[1] * r, q[2] + n[2] * r], n, u0 + uw * j / sides, 0.03 + 0.44 * ((len * 2.2) % 1.0), 0.62 + 0.38 * Math.min(1, 1.6 - q[1] * 1.6))); }
      if (prev) for (let j = 0; j < sides; j++) this.quad(prev[j], prev[j + 1], ring[j + 1], ring[j]); prev = ring;
    });
  }
  // one card of leaves at p, facing roughly outward; its corners are lit as part of a round canopy
  card(p, size, ctr, shade, face) {
    const f = face || new THREE.Vector3(RR(-1, 1), RR(-0.4, 1), RR(-1, 1)).normalize(), up = Math.abs(f.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), s = up.cross(f).normalize(), t = f.clone().cross(s), a = R() * PI * 2, ca = Math.cos(a), sa = Math.sin(a), id = [];
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y]) => { const xx = (x * ca - y * sa) * size, yy = (x * sa + y * ca) * size, q = [p[0] + s.x * xx + t.x * yy, p[1] + s.y * xx + t.y * yy, p[2] + s.z * xx + t.z * yy], n = new THREE.Vector3(q[0] - ctr[0], (q[1] - ctr[1]) * 1.15 + 0.06, q[2] - ctr[2]).normalize(); id.push(this.v(q, [n.x, n.y, n.z], (x * 0.5 + 0.5) * 0.5, 0.5 + (y * 0.5 + 0.5) * 0.5, shade)); });
    this.quad(id[0], id[1], id[2], id[3]);
  }
}
/* every tree is built one unit tall and scaled to its height */
function broad(o) {
  sd = o.seed; const g = new Geo(), cy = o.cy || 0.66, th = o.trunk || 0.42, blobs = [];
  const lx = RR(-0.03, 0.03), lz = RR(-0.03, 0.03), top = [lx, th, lz]; g.limb([[0, -0.03, 0, o.r * 1.35], [lx * 0.2, 0.05, lz * 0.2, o.r], [lx * 0.6, th * 0.5, lz * 0.6, o.r * 0.82], [lx, th, lz, o.r * 0.66], [lx * 1.4, th + 0.2, lz * 1.4, o.r * 0.3]], 7, o.birch);
  for (let i = 0; i < o.n; i++) { const a = i / o.n * PI * 2 + RR(-0.3, 0.3), lv = i % 2, d = o.w * RR(0.5, 0.72) * (lv ? 0.72 : 1), y = cy + (lv ? RR(0.06, 0.16) : RR(-0.12, 0.02)) * (o.flat || 1); blobs.push([Math.cos(a) * d + lx, y, Math.sin(a) * d + lz, o.b * RR(0.85, 1.12)]); }
  blobs.push([lx, 1 - o.b * (o.flat || 1) * 0.9, lz, o.b]);
  blobs.forEach((b, i) => { if (i % 2 === 0 || i === blobs.length - 1) g.limb([[top[0], th * (0.86 + 0.1 * (i % 3)), top[2], o.r * 0.42], [(top[0] + b[0]) / 2, (th + b[1]) / 2 + 0.02, (top[2] + b[2]) / 2, o.r * 0.28], [b[0], b[1], b[2], o.r * 0.1]], 4, o.birch); });
  const ctr = [lx, cy - 0.08, lz], ext = o.w + o.b;
  blobs.forEach((b) => { const n = Math.round(o.cards / blobs.length); for (let k = 0; k < n; k++) { const y = 1 - 2 * (k + 0.5) / n, rr = Math.sqrt(1 - y * y), a = k * 2.39996 + b[0] * 40, d = b[3] * RR(0.5, 0.98), dir = new THREE.Vector3(Math.cos(a) * rr, y, Math.sin(a) * rr), p = [b[0] + dir.x * d, b[1] + dir.y * d * (o.flat || 0.85), b[2] + dir.z * d];
    const out = Math.min(1, Math.hypot((p[0] - ctr[0]) / ext, (p[1] - ctr[1]) / (1 - ctr[1]) * 0.9, (p[2] - ctr[2]) / ext)), sh = 0.42 + 0.44 * out + 0.2 * Math.max(0, Math.min(1, (p[1] - (cy - 0.15)) / 0.4)); dir.x += RR(-0.6, 0.6); dir.y += RR(-0.3, 0.6); dir.z += RR(-0.6, 0.6); g.card(p, o.s * RR(0.8, 1.2), ctr, Math.min(1.06, sh), dir.normalize()); } });
  return g.build();
}
function pine(o) {
  sd = o.seed; const g = new Geo(); g.limb([[0, -0.03, 0, 0.026], [0, 0.4, 0, 0.018], [0, 0.96, 0, 0.004]], 6);
  const L = o.levels; for (let k = 0; k < L; k++) { const t = k / (L - 1), y = o.y0 + (0.95 - o.y0) * Math.pow(t, 0.92), len = (o.w * Math.pow(1 - t, 0.85) + 0.035) * RR(0.9, 1.1), n = t > 0.8 ? 5 : t > 0.45 ? 6 : 8;
    for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + k * 1.1 + RR(-0.15, 0.15), dx = Math.cos(a), dz = Math.sin(a), l = len * RR(0.85, 1.1), w = l * 0.6, dr = l * (0.95 - t * 0.9) * RR(0.8, 1.2), s = 0.5 + 0.5 * t, sx = -dz, sz = dx, id = [];
      // two pieces, so each bough bends down and lifts at the tip
      [[0, y, 0.02, 0.45], [0.55, y - dr * 0.62, 0.52, 0.85], [1, y - dr * 0.85, 1, 1.04]].forEach(([u, yy, uu, c]) => { const nrm = new THREE.Vector3(dx * 0.75, 0.75, dz * 0.75).normalize(); for (const q of [-1, 1]) id.push(g.v([dx * l * u + sx * w * q, yy - Math.abs(q) * 0.012, dz * l * u + sz * w * q], [nrm.x + sx * q * 0.3, nrm.y, nrm.z + sz * q * 0.3], 0.5 + uu * 0.5, 0.75 + q * 0.245, c * (0.55 + s * 0.45))); });
      g.quad(id[0], id[2], id[3], id[1]); g.quad(id[2], id[4], id[5], id[3]); } }
  for (let i = 0; i < 2; i++) { const a = i * PI / 2, dx = Math.cos(a) * 0.035, dz = Math.sin(a) * 0.035, n = [0, 1, 0], id = [g.v([-dx, 0.84, -dz], n, 0.52, 0.52, 1), g.v([dx, 0.84, dz], n, 0.52, 0.98, 1), g.v([dx, 1.0, dz], n, 1, 0.98, 1), g.v([-dx, 1.0, -dz], n, 1, 0.52, 1)]; g.quad(id[0], id[1], id[2], id[3]); }
  return g.build();
}
function palmGeo(o) {
  sd = o.seed; const g = new Geo(), pts = [], n = 8, bx = RR(0.05, 0.12), bz = RR(-0.06, 0.06); for (let i = 0; i <= n; i++) { const t = i / n; pts.push([bx * t * t, -0.02 + t * 0.84, bz * t * t, (i === 0 ? 0.034 : 0.022 - t * 0.007) * (i % 2 ? 1.08 : 1)]); } g.limb(pts, 7);
  const c = pts[n], N = 15; for (let i = 0; i < N; i++) { const a = i / N * PI * 2 + RR(-0.12, 0.12), hi = i % 3, L = RR(0.32, 0.4), dx = Math.cos(a), dz = Math.sin(a), up = [0.62, 0.3, 0.02][hi], S = 5, id = []; for (let k = 0; k <= S; k++) { const u = k / S, y = c[1] + 0.01 + L * (up * u - (0.55 + up * 0.75) * u * u), w = 0.105 * L / 0.36, fold = 0.35; for (const q of [-1, 1]) id.push(g.v([c[0] + dx * L * (u - 0.16 * u * u) - dz * w * q, y - fold * w * u, c[2] + dz * L * (u - 0.16 * u * u) + dx * w * q], [dx * 0.4 - dz * q * 0.35, 0.85, dz * 0.4 + dx * q * 0.35], u * 0.5, 0.25 + q * 0.245, 0.6 + 0.42 * u + 0.08 * (2 - hi) * u)); } for (let k = 0; k < S; k++) g.quad(id[k * 2], id[k * 2 + 2], id[k * 2 + 3], id[k * 2 + 1]); }
  return g.build();
}
function bushGeo(o) { sd = o.seed; const g = new Geo(), ctr = [0, 0.15, 0]; for (let k = 0; k < 30; k++) { const y = (k + 0.5) / 30, rr = Math.sqrt(1 - y * y), a = k * 2.39996, d = RR(0.72, 0.98); g.card([Math.cos(a) * rr * 0.5 * d, 0.06 + y * 0.72 * d, Math.sin(a) * rr * 0.5 * d], RR(0.2, 0.27), ctr, 0.5 + 0.5 * y, new THREE.Vector3(Math.cos(a) * rr + RR(-0.4, 0.4), y + RR(-0.2, 0.4), Math.sin(a) * rr + RR(-0.4, 0.4)).normalize()); } return g.build(); }

const DEF = {
  oak: () => broad({ seed: 11, r: 0.034, n: 7, w: 0.33, b: 0.2, s: 0.155, cards: 92, trunk: 0.36, cy: 0.62 }),
  maple: () => broad({ seed: 23, r: 0.027, n: 6, w: 0.25, b: 0.19, s: 0.14, cards: 84, trunk: 0.38, cy: 0.64 }),
  lime: () => broad({ seed: 57, r: 0.028, n: 6, w: 0.22, b: 0.2, s: 0.145, cards: 84, trunk: 0.34, cy: 0.6 }),
  birch: () => broad({ seed: 71, r: 0.018, n: 6, w: 0.16, b: 0.15, s: 0.115, cards: 78, trunk: 0.5, cy: 0.66, birch: true }),
  acacia: () => broad({ seed: 91, r: 0.026, n: 8, w: 0.62, b: 0.24, s: 0.17, cards: 96, trunk: 0.62, cy: 0.86, flat: 0.3 }),
  pine: () => pine({ seed: 31, levels: 16, y0: 0.15, w: 0.24 }), fir: () => pine({ seed: 47, levels: 17, y0: 0.11, w: 0.185 }),
  palm: () => palmGeo({ seed: 5 }), bush: () => bushGeo({ seed: 13 }),
};
const NAMES = Object.keys(DEF), CONIFER = { pine: 1, fir: 1 }, BROAD = ['oak', 'maple', 'lime', 'maple', 'birch'];
TL.BROAD = BROAD;

/* ── the shared leaf material ── */
function leafMat(map, size, depth) {
  if (depth) { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.4, side: THREE.DoubleSide }); return m; }
  const m = new THREE.MeshLambertMaterial({ map, vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.25 }); m.alphaToCoverage = true; m.defines = { SNOWY: 1 };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, F.uni, window.TownWind ? TownWind.U : { uWV: { value: { x: 0.35, y: 0.1 } }, uWP: { value: 0 }, uWF: { value: 0 } }); s.uniforms.uTS = { value: size };
    s.vertexShader = '#undef DOUBLE_SIDED\nuniform float uT; uniform vec2 uWV; uniform float uWP; uniform float uWF; varying vec3 vTint; varying float vRnd;\n#ifndef USE_INSTANCING_COLOR\nattribute vec3 tint;\n#endif\n' + s.vertexShader.replace('#include <color_vertex>', `vColor = color;
      #ifdef USE_INSTANCING_COLOR
        vTint = instanceColor;
      #else
        vTint = tint;
      #endif`).replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        { vec3 o = vec3( instanceMatrix[3][0], 0.0, instanceMatrix[3][2] ); vRnd = fract( o.x * 0.137 + o.z * 0.091 ); float ws = length( uWV ), h = position.y * position.y; vec2 wd = uWV / max( ws, 0.001 );
          float al = dot( o.xz, wd ), g0 = 0.5 + 0.5 * sin( al * 0.045 - uWP * 0.9 + 1.3 * sin( dot( o.xz, vec2( -wd.y, wd.x ) ) * 0.021 + uWP * 0.13 ) ), gst = ws * ( 0.62 + 0.52 * g0 * g0 );
          float sway = gst * ( 0.034 + 0.022 * sin( uWF * 0.62 + vRnd * 6.28 ) ) * h, fl = gst * 0.0075 * h; vec3 lean = vec3( wd.x * sway, 0.0, wd.y * sway );
          vec3 ax = normalize( instanceMatrix[0].xyz ), az = normalize( instanceMatrix[2].xyz );
          transformed.x += dot( ax, lean ) + sin( uWF * 1.9 + position.z * 9.0 + o.x ) * fl; transformed.z += dot( az, lean ) + sin( uWF * 2.3 + position.x * 9.0 + o.z ) * fl; transformed.y -= sway * sway * 0.6 + sin( uWF * 2.7 + position.x * 7.0 + position.z * 5.0 ) * fl * 0.5; }
      #else
        vRnd = fract( tint.r * 37.0 + tint.g * 91.0 );
      #endif`);
    s.fragmentShader = '#undef DOUBLE_SIDED\nuniform vec2 uTS; uniform vec3 uSeasonC; uniform vec3 uSeasonC2; uniform float uSeasonK; varying vec3 vTint; varying float vRnd;\n' + s.fragmentShader.replace('#include <color_fragment>', `
      { float bark = smoothstep( 0.035, 0.08, diffuseColor.r - diffuseColor.b ), lum = diffuseColor.g;
        float broad = step( vTint.b * 1.9, vTint.g ) ; vec3 tn = mix( vTint, mix( uSeasonC, uSeasonC2, vRnd ), uSeasonK * broad * smoothstep( 0.0, 0.35, uSeasonK * 1.35 - vRnd * 0.35 ) );
        tn *= mix( vec3( 0.86, 0.92, 1.02 ), vec3( 1.2, 1.1, 0.82 ), smoothstep( 0.35, 0.95, lum ) );
        diffuseColor.rgb *= vColor * mix( tn, vec3( 1.0 ), bark ); }`).replace('#include <alphatest_fragment>', `
      { vec2 px = vUv * uTS, dx = dFdx( px ), dy = dFdy( px ); float lod = max( 0.0, 0.5 * log2( max( dot( dx, dx ), dot( dy, dy ) ) ) );
        diffuseColor.a *= 1.0 + min( lod, 6.0 ) * 0.24; diffuseColor.a = clamp( ( diffuseColor.a - 0.5 ) / max( fwidth( diffuseColor.a ), 0.0001 ) + 0.5, 0.0, 1.0 ); if ( diffuseColor.a < 0.2 ) discard; }`);
  };
  m.customProgramCacheKey = () => 'flora'; return m;
}

/* ── pictures of each tree for the distance: from the side and from above ── */
function bake() {
  const r = REN, W = 2048, H = 768, cw = W / NAMES.length | 0, rt = new THREE.WebGLRenderTarget(W, H, { format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true }); rt.texture.anisotropy = 4;
  const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, 0, 0.01, 10), bg = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), new THREE.MeshBasicMaterial({ color: 0x969696, opacity: 0, blending: THREE.NoBlending, depthWrite: false, depthTest: false, toneMapped: false })); bg.renderOrder = -5; sc.add(bg);
  const mat = new THREE.MeshBasicMaterial({ map: F.tex, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide, toneMapped: false }), auto = r.autoClear, prev = r.getRenderTarget(), sh = r.shadowMap.enabled; r.autoClear = false; r.shadowMap.enabled = false; rt.scissorTest = true;
  NAMES.forEach((n, i) => {
    const K = F.kinds[n], m = new THREE.Mesh(K.geo, mat); sc.add(m); const w = K.r; cam.left = -w; cam.right = w; cam.bottom = 0; cam.top = K.h; cam.position.set(0, 0, 5); cam.rotation.set(0, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); bg.position.set(0, 0.5, -3); bg.rotation.set(0, 0, 0);
    rt.viewport.set(i * cw, 0, cw, 512); rt.scissor.set(i * cw, 0, cw, 512); r.setRenderTarget(rt); r.clear(); r.render(sc, cam);
    cam.bottom = -w; cam.top = w; cam.position.set(0, 5, 0); cam.rotation.set(-PI / 2, 0, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); bg.position.set(0, -3, 0); bg.rotation.set(-PI / 2, 0, 0);
    rt.viewport.set(i * cw, 512, cw, 256); rt.scissor.set(i * cw, 512, cw, 256); r.setRenderTarget(rt); r.clear(); r.render(sc, cam); sc.remove(m);
    K.cell = [(i * cw + 1.5) / W, (i * cw + cw - 1.5) / W];
  });
  rt.scissorTest = false; rt.viewport.set(0, 0, W, H); r.setRenderTarget(prev); r.autoClear = auto; r.shadowMap.enabled = sh; return rt.texture;
}
F.build = () => {
  if (F.ready || !TL.on) return F.ready; F.ready = true;
  F.tex = leafAtlas(); NAMES.forEach((n) => { const geo = DEF[n](), bb = geo.boundingBox; F.kinds[n] = { geo, h: Math.max(1, bb.max.y), r: Math.max(-bb.min.x, bb.max.x, -bb.min.z, bb.max.z) }; });
  F.mat = leafMat(F.tex, new THREE.Vector2(1024, 1024)); F.dep = leafMat(F.tex, null, true); F.shade = shadeMat(); F.far = leafMat(bake(), new THREE.Vector2(2048, 768)); return true;
};

// a soft pool of shade under each tree, so it stands on the ground even beyond the real shadows
function shadeMat() { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const g = cv.getContext('2d'), r = g.createRadialGradient(64, 64, 6, 64, 64, 63); r.addColorStop(0, 'rgba(12,18,10,.95)'); r.addColorStop(0.55, 'rgba(12,18,10,.7)'); r.addColorStop(1, 'rgba(12,18,10,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(cv); return new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }); }
function shadeGeo(list) {
  const P = [], U = [], I = []; let n = 0; list.forEach((t) => { if (t.y > 0.4 || t.y < -0.4 || t.k === 'bush' && t.h > 3) return; const w = F.kinds[t.k].r * t.h * t.w * 1.02, l = w * 1.35, cx = t.x + t.h * 0.1, cz = t.z + t.h * 0.05; [[-l, -w], [l, -w], [l, w], [-l, w]].forEach(([a, b], i) => { P.push(cx + a * 0.92 - b * 0.38, t.y + 0.085, cz + a * 0.38 + b * 0.92); U.push(i === 1 || i === 2 ? 1 : 0, i > 1 ? 1 : 0); }); I.push(n, n + 2, n + 1, n, n + 3, n + 2); n += 4; });
  if (!n) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeBoundingSphere(); return g;
}

/* ── planting: list of { k: kind, x, y, z, h: height, ry, c: colour, w: width factor } ── */
const PLOTS = []; F.PLOTS = PLOTS;
const tintFor = (k, rnd) => { const c = new THREE.Color(); if (CONIFER[k]) c.setHSL(0.3 + rnd() * 0.08, 0.3 + rnd() * 0.12, 0.24 + rnd() * 0.08); else if (k === 'palm') c.setHSL(0.24 + rnd() * 0.05, 0.42, 0.27 + rnd() * 0.06); else if (k === 'acacia') c.setHSL(0.19 + rnd() * 0.04, 0.38, 0.27 + rnd() * 0.05); else c.setHSL(0.215 + rnd() * 0.075, 0.38 + rnd() * 0.16, 0.24 + rnd() * 0.09); return c; };
function farGeo(list) {
  const P = [], N = [], UV = [], T = [], CL = [], I = []; let n = 0; const add = (p, nn, u, v, c, s) => { P.push(p[0], p[1], p[2]); N.push(nn[0], nn[1], nn[2]); UV.push(u, v); T.push(c.r, c.g, c.b); CL.push(s, s, s); };
  list.forEach((t) => {
    const K = F.kinds[t.k], w = K.r * t.h * t.w, h = K.h * t.h, [u0, u1] = K.cell, V = 512 / 768;
    for (let a = 0; a < 2; a++) { const an = t.ry + a * PI / 2, dx = Math.cos(an), dz = -Math.sin(an); add([t.x - dx * w, t.y, t.z - dz * w], [-dx * 0.75, 0.25, -dz * 0.75], u0, 0.002, t.c, 0.8); add([t.x + dx * w, t.y, t.z + dz * w], [dx * 0.75, 0.25, dz * 0.75], u1, 0.002, t.c, 0.8); add([t.x + dx * w, t.y + h, t.z + dz * w], [dx * 0.55, 0.85, dz * 0.55], u1, V - 0.002, t.c, 1); add([t.x - dx * w, t.y + h, t.z - dz * w], [-dx * 0.55, 0.85, -dz * 0.55], u0, V - 0.002, t.c, 1); I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4; }
    const yy = t.y + h * (CONIFER[t.k] ? 0.34 : t.k === 'bush' ? 0.6 : t.k === 'palm' ? 0.8 : t.k === 'acacia' ? 0.9 : 0.66), c = Math.cos(t.ry), s = Math.sin(t.ry); [[-1, 1], [1, 1], [1, -1], [-1, -1]].forEach(([x, z], i) => { add([t.x + (x * c + z * s) * w, yy, t.z + (-x * s + z * c) * w], [0, 1, 0], x < 0 ? u0 : u1, i < 2 ? V + 0.003 : 0.998, t.c, 1); }); I.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
  });
  const g = new THREE.BufferGeometry(); [['position', P, 3], ['normal', N, 3], ['uv', UV, 2], ['tint', T, 3], ['color', CL, 3]].forEach(([k, a, s]) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s))); g.setIndex(n > 65000 ? new THREE.Uint32BufferAttribute(I, 1) : I); g.computeBoundingSphere(); return g;
}
F.far3 = (list, parent) => { const m = new THREE.Mesh(farGeo(list), F.far); parent.add(m); return m; };   // only ever seen from far away
// plant a list under a parent. Returns a group; near trees are 3D, distant ones pictures
F.plant = (list, parent, o) => {
  if (!F.build() || !list.length) return null; o = o || {}; const G = new THREE.Group(), CELL = o.cell || 90, bins = new Map(); let s2 = 1234 + list.length; const rnd = () => { s2 = (s2 * 16807) % 2147483647; return s2 / 2147483647; };
  list.forEach((t) => { t = Object.assign({ y: 0, h: 7, w: 1, ry: rnd() * 6.28 }, t); if (!F.kinds[t.k]) t.k = 'oak'; t.c = t.c ? new THREE.Color(t.c) : tintFor(t.k, rnd); if (CONIFER[t.k]) t.c.b = Math.max(t.c.b, t.c.g / 1.85);   /* evergreens stay green in autumn */ const b = Math.floor(t.x / CELL) + ',' + Math.floor(t.z / CELL); let a = bins.get(b); if (!a) bins.set(b, a = []); a.push(t); });
  bins.forEach((a) => {
    const by = {}, near = new THREE.Group(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(); a.forEach((t) => (by[t.k] = by[t.k] || []).push(t));
    const far = new THREE.Mesh(farGeo(a), F.far), bs = far.geometry.boundingSphere;
    Object.keys(by).forEach((k) => {
      const src = F.kinds[k].geo, g = new THREE.BufferGeometry(); Object.keys(src.attributes).forEach((n) => g.setAttribute(n, src.attributes[n])); g.setIndex(src.index); g.boundingSphere = bs.clone();
      const im = new THREE.InstancedMesh(g, F.mat, by[k].length); by[k].forEach((t, i) => { M.compose(p.set(t.x, t.y, t.z), q.setFromEuler(e.set(0, t.ry, 0)), s.set(t.h * t.w, t.h, t.h * t.w)); im.setMatrixAt(i, M); im.setColorAt(i, t.c); }); im.castShadow = !o.noShadow; im.receiveShadow = false; im.customDepthMaterial = F.dep; near.add(im);
    });
    near.visible = false; G.add(near, far); { const sg = shadeGeo(a); if (sg) { const m = new THREE.Mesh(sg, F.shade); m.renderOrder = -1; G.add(m); } } PLOTS.push({ near, far, c: bs.center.clone(), r: bs.radius, G });
  });
  G.userData.flora = true; (parent || o.scene).add(G); return G;
};
const wp = new THREE.Vector3(); let lt = 0;
TL.step = (dt, now, cam) => {
  F.uni.uT.value = now / 1000; if (F.shade) F.shade.opacity = 0.12 + 0.3 * TL.day; lt += dt; if (lt < 0.25 || !cam) return; lt = 0;
  const P = window.TownPerf, base = want === 'off' ? 24 : P && P.mode && P.mode() === 'saver' ? 26 : P && P.level >= 2 ? 34 : want === 'high' ? 55 : 72;
  for (const q of PLOTS) { wp.copy(q.c); if (!q.moved) { q.G.updateWorldMatrix(true, false); q.wm = q.G.matrixWorld; q.moved = 1; } wp.applyMatrix4(q.wm); const d = Math.max(0, wp.distanceTo(cam.position) - q.r), on = q.near.visible ? d < base + 8 : d < base; if (on !== q.near.visible) { q.near.visible = on; q.far.visible = !on; } }
};
// the seasons call this: c, c2 = the colours leaves turn to, k = how far
TL.season = (c, c2, k) => { F.uni.uSeasonC.value.set(c); F.uni.uSeasonC2.value.set(c2); F.uni.uSeasonK.value = k; };
})();
