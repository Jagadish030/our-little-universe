/* ═══════════════════════════════════════════════════════════════════════════
   OUR CASTLE · an airstrip on every island

   290 metres of runway beside each island, on a bank of rock in the shallows,
   with a causeway to the beach. The strips themselves are always there (they
   are light: a few hundred triangles each), so you can see them from the air;
   the clubhouse, the boulders and the rest come with the island.
     · markings are drawn by the graphics chip, sharp from any distance
     · edge lights, threshold lights and four glide-path lights a side that
       turn from white to red with your height, like the real ones
     · a wind sock that follows the town's wind, a helipad, a stand for the
       Skyhawk, a radio to call it over
   Landing itself is the flying model in town-metro.js; this file tells it where
   the ground is and helps you find the runway.
   ═══════════════════════════════════════════════════════════════════════════ */
(() => {
'use strict';
const TI = window.TownIsles; if (!TI || !TI.def) return;
const S = window.TownStrips = { list: [], dest: null }, PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const HL = 145, HW = 15, Y = 2.5, AX = 30, AZ = 26, CW = 3.1;   // half length, half width with shoulders, height, apron edge, apron half length, causeway half width
/* where each one lies: middle, heading, and the point of the shore the causeway runs to (checked: deep enough water, no boat lanes, nothing tall under the approaches) */
const SITES = {
  honey: [-1125, 598, 6.109, -1073.7, 607, 'thatch', 0x8a5a3a], lantern: [-1402, 48, 5.149, -1387.9, 78.8, 'kawara', 0x5a3424], private: [-537, 769, 4.538, -542.8, 802.4, 'thatch', 0x7a5236],
  volcano: [-1072, -703, 7.505, -1053.9, -752, 'thatch', 0x5a4030], jungle: [-1347, -274, 7.712, -1338.5, -306.4, 'thatch', 0x6a4a30], waterpark: [-888, 86, 4.974, -879.7, 119.2, 'gloss', 0x2f86a8],
  snow: [-1768, -960, 6.283, -1733.6, -960, 'gloss', 0x5a3a2c], racing: [-1571, 919, 6.37, -1537.6, 916.4, 'gloss', 0xb8342c], space: [-1557, 356, 2.967, -1590.4, 349.9, 'gloss', 0x3c4652], camp: [-1933, -253, 6.807, -1903.2, -270.4, 'gloss', 0x3f5a44],
};
let C, THREE, CR, M;
const local = (s, x, z) => { const dx = x - s.x, dz = z - s.z; return [dx * s.c - dz * s.n, dx * s.n + dz * s.c]; };
const world = (s, lx, lz) => [s.x + lx * s.c + lz * s.n, s.z - lx * s.n + lz * s.c];
/* how high the strip is here, or null */
function top(s, x, z) {
  const dx = x - s.x, dz = z - s.z; if (dx * dx + dz * dz > 24500) return null; const lz = dx * s.n + dz * s.c, lx = (dx * s.c - dz * s.n) * s.side; if (Math.abs(lx) <= HW && Math.abs(lz) <= HL) return Y; const q = lz - s.cz;
  if (lx > 0 && lx <= AX && Math.abs(q) <= AZ) return Y; if (lx > AX && lx <= s.end && Math.abs(q) <= CW) return ramp(s, lx); return null;
}
const ramp = (s, lx) => lerp(Y, s.yEnd, smooth(AX + 2, s.end, lx));
S.at = (x, z) => { for (const s of S.list) if (top(s, x, z) != null) return s; return null; };
S.height = (x, z) => { for (const s of S.list) { const y = top(s, x, z); if (y != null) return y; } return 0; };

/* ── the bank: tarmac on top, rock down into the sea ── */
function outline(s) { const e = s.end + 1, z = s.cz; return [[-HW, -HL], [HW, -HL], [HW, z - AZ], [AX, z - AZ], [AX, z - CW], [e, z - CW], [e, z + CW], [AX, z + CW], [AX, z + AZ], [HW, z + AZ], [HW, HL], [-HW, HL]]; }
function bank(s) {
  const o = outline(s), pts = []; for (let i = 0; i < o.length; i++) { const a = o[i], b = o[(i + 1) % o.length], p = o[(i + o.length - 1) % o.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 4)), nx = (b[1] - a[1]) / L, nz = -(b[0] - a[0]) / L, Lp = Math.hypot(a[0] - p[0], a[1] - p[1]), px = (a[1] - p[1]) / Lp, pz = -(a[0] - p[0]) / Lp; for (let k = 0; k < n; k++) { const t = k / n, c = k ? [nx, nz] : [nx + px, nz + pz]; pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t), c[0], c[1]]); } }
  const D = [0, 0.7, 2.4, 4.8, 9], H = [0, -0.28, -1.5, -3.2, -6.6], P = [], Cc = [], I = [], R = TI.rnd(s.i * 31 + 7), W = D.length, k0 = new THREE.Color(0xb4aa9a), kw = new THREE.Color(0x5a5a46), c = new THREE.Color();
  pts.forEach((p) => D.forEach((d, j) => { const q = j > 1 ? (R() - 0.5) * 1.1 : 0, x = p[0] + p[2] * (d + q), z = p[1] + p[3] * (d + q), y = (p[0] > AX ? ramp(s, p[0]) : Y) - 0.02 + H[j] + (j > 1 ? (R() - 0.5) * 0.5 : 0); P.push(x * s.side, y, z); c.copy(k0).multiplyScalar(0.72 + R() * 0.5); if (y < 0.55) c.lerp(kw, smooth(0.7, -0.2, y)); Cc.push(c.r, c.g, c.b); }));
  const n = pts.length; for (let i = 0; i < n; i++) for (let j = 0; j < W - 1; j++) { const a = i * W + j, b = ((i + 1) % n) * W + j; if (s.side < 0) I.push(a, a + 1, b, b, a + 1, b + 1); else I.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); g.setIndex(I); const f = g.toNonIndexed(); f.computeVertexNormals(); { const p = f.attributes.position, u = []; for (let i = 0; i < p.count; i++) u.push((p.getX(i) + p.getY(i) * 0.7) * 0.16, (p.getZ(i) + p.getY(i) * 0.7) * 0.16); f.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); } s.edge = pts; return f;
}
function tarmac(s) {
  const P = [], U = [], Z = [], q = (x0, x1, z0, z1, n, sl) => { for (let i = 0; i < n; i++) { const a = lerp(x0, x1, i / n), b = lerp(x0, x1, (i + 1) / n), ya = sl ? ramp(s, a) : Y, yb = sl ? ramp(s, b) : Y, v = [[a, ya, z0], [a, ya, z1], [b, yb, z1], [b, yb, z0]], o = s.side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]; o.forEach((k) => { const w = v[k]; P.push(w[0] * s.side, w[1], w[2]); U.push(w[0], w[2]); Z.push(w[2] - s.cz); }); } };
  q(-HW, HW, -HL, HL, 1); q(HW, AX, s.cz - AZ, s.cz + AZ, 1); q(AX, s.end + 1, s.cz - CW, s.cz + CW, 8, true); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(Z, 1)); g.computeVertexNormals(); return g;
}
function tarMat() {
  const [cv, g] = C.mkCanvas(256, 256); g.fillStyle = '#55575a'; g.fillRect(0, 0, 256, 256); const R = TI.rnd(41); for (let i = 0; i < 15000; i++) { const v = 52 + R() * 74 | 0; g.fillStyle = 'rgba(' + v + ',' + v + ',' + (v + 2) + ',' + (0.15 + R() * 0.5) + ')'; g.fillRect(R() * 256, R() * 256, 1 + R() * 1.4, 1 + R() * 1.4); } const t = C.canvasTex(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  const m = TownLife.lib().envMat(new THREE.MeshStandardMaterial({ map: t, roughness: 0.92 })); m.envMapIntensity = 0.22; if (M.wetMats) M.wetMats.push(m);
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aQ; varying vec3 vR;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvR = vec3( uv, aQ );');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vR;
float sN( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); vec4 h = fract( sin( vec4( dot( i, vec2( 12.99, 78.23 ) ), dot( i + vec2( 1, 0 ), vec2( 12.99, 78.23 ) ), dot( i + vec2( 0, 1 ), vec2( 12.99, 78.23 ) ), dot( i + 1.0, vec2( 12.99, 78.23 ) ) ) ) * 43758.5 ); return mix( mix( h.x, h.y, f.x ), mix( h.z, h.w, f.x ), f.y ); }
float bx( float v, float a, float b, float w ) { return smoothstep( a - w, a + w, v ) * ( 1.0 - smoothstep( b - w, b + w, v ) ); }`)
      .replace('#include <map_fragment>', `
  { vec2 p = vR.xy; float q = vR.z, ax = abs( p.x ), az = abs( p.y ), wx = fwidth( p.x ) * 0.7 + 0.004, wz = fwidth( p.y ) * 0.7 + 0.004;
    vec3 t = texture2D( map, p * 0.31 ).rgb * mix( vec3( 1.0 ), texture2D( map, p * 0.043 ).rgb * 2.6, 0.55 ); float far = clamp( ( wx + wz ) * 4.0, 0.0, 1.0 ); t = mix( t, vec3( 0.335, 0.34, 0.35 ), far * 0.7 );
    t *= 0.86 + 0.28 * sN( p * 0.11 ); float onR = step( ax, ${HW}.0 ) * step( az, ${HL}.5 );
    t *= mix( 1.0, 1.16, onR * smoothstep( 10.9, 11.2, ax ) ) ;                                   // paler shoulders
    float cr = abs( sN( p * vec2( 0.5, 0.13 ) + 7.0 + sN( p * 2.7 ) * 0.09 ) - 0.5 ) + 0.03 * smoothstep( 0.45, 0.6, sN( p * 0.17 + 3.0 ) ); t *= 1.0 - 0.2 * ( 1.0 - smoothstep( 0.0, 0.007 + wx * 0.05, cr ) ) * ( 1.0 - far );   // tarred cracks
    float jn = min( abs( fract( p.y / 7.5 ) - 0.5 ), abs( fract( p.x / 5.5 + 0.5 ) - 0.5 ) ); t *= 1.0 - 0.16 * ( 1.0 - smoothstep( 0.0, 0.004 + wx * 0.1, jn ) ) * ( 1.0 - far );
    float rub = onR * exp( - pow( ( ax - 1.3 ) / 0.75, 2.0 ) ) * bx( az, 52.0, 112.0, 14.0 ) * ( 0.55 + 0.45 * sN( p * vec2( 5.0, 0.16 ) ) ); t *= 1.0 - 0.62 * rub;
    float w = 0.0, y = 0.0;
    if ( onR > 0.5 ) {
      w = bx( ax, 10.3, 10.62, wx );
      w = max( w, bx( ax, - 1.0, 0.17, wx ) * bx( mod( az, 20.0 ), 0.0, 12.0, wz ) * ( 1.0 - step( 110.0, az ) ) );
      w = max( w, bx( az, 133.5, 142.0, wz ) * bx( mod( ax - 0.75, 1.62 ), 0.0, 0.86, wx ) * step( 0.75, ax ) * step( ax, 10.0 ) );
      w = max( w, bx( az, 142.8, 143.6, wz ) * step( ax, 10.6 ) );
      w = max( w, bx( az, 76.0, 90.0, wz ) * bx( ax, 3.0, 5.2, wx ) );
    }
    if ( p.x > 2.0 && p.x < ${AX}.0 && abs( q ) < ${AZ}.0 ) {
      float wq = fwidth( q ) * 0.7 + 0.004; y = bx( abs( q ), - 1.0, 0.09, wq ) * bx( p.x, 3.0, 21.6, wx );
      if ( p.x > 11.0 ) { y = max( y, bx( abs( p.x - 21.5 ), - 1.0, 0.09, wx ) * bx( q, 0.0, 14.0, wq ) ); y = max( y, bx( abs( q - 14.0 ), - 1.0, 0.1, wq ) * bx( abs( p.x - 21.5 ), - 1.0, 1.6, wx ) );
        y = max( y, bx( abs( abs( p.x - 12.6 ) - 0.22 ), 0.0, 0.07, wx ) * step( abs( q ), 5.0 ) * mix( 1.0, step( 0.5, fract( q ) ), step( p.x, 12.6 ) ) );
        vec2 h = vec2( p.x - 21.5, q + 16.0 ); float r = length( h ); w = max( w, bx( r, 5.0, 5.4, wx ) ); w = max( w, max( bx( abs( h.x ), 1.0, 1.5, wx ) * step( abs( h.y ), 2.1 ), bx( abs( h.y ), - 1.0, 0.25, wq ) * step( abs( h.x ), 1.2 ) ) );
        y = max( y, bx( p.x, 29.3, 29.45, wx ) * step( 3.4, abs( q ) ) ); y = max( y, bx( abs( q ), 25.3, 25.45, wq ) ); } }
    if ( p.x > ${AX}.0 ) w = bx( abs( q ), 2.62, 2.74, fwidth( q ) * 0.7 + 0.004 );
    float wear = 0.62 + 0.38 * smoothstep( 0.2, 0.55, sN( p * 2.2 ) ); wear = mix( wear, 0.82, far );
    t = mix( t, vec3( 0.93, 0.93, 0.9 ), w * wear ); t = mix( t, vec3( 0.95, 0.7, 0.1 ), y * wear ); diffuseColor.rgb *= t; }`);
  };
  m.customProgramCacheKey = () => 'strip-tar'; return m;
}
/* the numbers, as flat pictures a hair above the tarmac */
function numbers() {
  const [cv, g] = C.mkCanvas(1024, 256); g.fillStyle = '#ededE6'; g.font = '800 250px "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < 10; i++) { g.save(); g.translate(51 + i * 102.4, 136); g.scale(0.62, 1); g.fillText(String(i), 0, 0); g.restore(); }
  const tx = C.canvasTex(cv), P = [], U = [], N = []; tx.anisotropy = 8;
  S.list.forEach((s) => [1, -1].forEach((e) => { const n = s.no[e > 0 ? 0 : 1]; String(n).padStart(2, '0').split('').forEach((d, i) => { const w = 1.7, h = 4.1, cx = (i ? 1 : -1) * 2.1, z0 = -e * 122; const pt = (u, v) => { const lx = -e * (cx + u * w), lz = z0 + e * v * h, p = world(s, lx, lz); return [p[0], Y + 0.012, p[1]]; }; const a = pt(-1, -1), b = pt(1, -1), c = pt(1, 1), q = pt(-1, 1), u0 = +d / 10 + 0.006, u1 = u0 + 0.088; [[a, u0, 0], [b, u1, 0], [c, u1, 1], [a, u0, 0], [c, u1, 1], [q, u0, 1]].forEach(([v, uu, vv]) => { P.push(...v); U.push(uu, vv); N.push(0, 1, 0); }); }); }));
  const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); ge.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); ge.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  const m = new THREE.Mesh(ge, new THREE.MeshLambertMaterial({ map: tx, transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, depthWrite: false })); m.receiveShadow = true; m.renderOrder = 1; m._keep = true; return m;
}
/* every light on every strip in one draw: they grow with distance so a runway shows from far away */
function lights() {
  const P = [], K = [], A = [], put = (s, lx, y, lz, col, thr, dx, dz, k) => { const p = world(s, lx, lz); P.push(p[0], Y + y, p[1]); K.push(col[0], col[1], col[2], k || 1); const c = s.c, n = s.n; A.push(dx * c + dz * n, -dx * n + dz * c, thr); };
  const wh = [1, 0.93, 0.74], gr = [0.15, 1, 0.45], rd = [1, 0.14, 0.08], bl = [0.2, 0.45, 1];
  S.list.forEach((s) => { for (let z = -140; z <= 140; z += 20) [-1, 1].forEach((q) => { if (q === s.side && Math.abs(z - s.cz) < 5) return; put(s, q * 11.6, 0.32, z, wh, 0, 0, 0); }); [-1, 1].forEach((e) => { for (let i = -5; i <= 5; i++) { put(s, i * 2, 0.24, e * 144.2, gr, 0, 0, e, 1.1); put(s, i * 2, 0.24, e * 143.9, rd, 0, 0, -e, 0.9); } for (let i = 0; i < 4; i++) put(s, e * (13.0 + i * 0.62), 0.62, e * 84, wh, 0.05 + i * 0.012, 0, e, 1.5); }); for (let z = -24; z <= 24; z += 8) put(s, s.side * 29.6, 0.3, s.cz + z, bl, 0, 0, 0, 0.7); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(K, 4)); g.setAttribute('aA', new THREE.Float32BufferAttribute(A, 3));
  const U = TownWorld.U, m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uNight: U.uNight, uPx: { value: 1 }, uFar: { value: 2300 } }, vertexShader: `attribute vec4 aK; attribute vec3 aA; uniform float uNight, uPx, uFar; varying vec4 vC;
void main() { vec3 d = cameraPosition - position; float L = length( d ), h = length( d.xz ), on = 1.0; vec2 n = d.xz / max( h, 0.01 ); vec3 c = aK.rgb; float nt = mix( 0.2, 1.0, uNight );
  if ( dot( aA.xy, aA.xy ) > 0.5 ) on = smoothstep( 0.0, 0.25, dot( n, aA.xy ) );
  if ( aA.z > 0.0 ) { float el = d.y / max( h, 1.0 ); c = mix( vec3( 1.0, 0.07, 0.04 ), vec3( 1.0, 0.97, 0.9 ), smoothstep( aA.z - 0.0015, aA.z + 0.0015, el ) ); nt = mix( 0.95, 1.0, uNight ); }
  on *= 1.0 - smoothstep( uFar * 0.72, uFar, L ); vC = vec4( c, on * nt ); vec4 mv = modelViewMatrix * vec4( position, 1.0 ); gl_Position = projectionMatrix * mv; gl_Position.z -= 0.0006 * gl_Position.w; gl_PointSize = uPx * aK.a * clamp( 520.0 / L, 3.2 + 1.6 * uNight, 34.0 ); if ( on < 0.01 ) gl_PointSize = 0.0; }`, fragmentShader: `varying vec4 vC; void main() { float r = length( gl_PointCoord - 0.5 ) * 2.0; float a = smoothstep( 1.0, 0.0, r ); a = a * a * 0.55 + smoothstep( 0.42, 0.2, r ); gl_FragColor = vec4( mix( vC.rgb, vec3( 1.0 ), smoothstep( 0.3, 0.0, r ) * 0.55 ), a * vC.a ); }` });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 44; p._keep = true; S.lm = m; return p;
}

/* ── what comes with the island ── */
function details(I, s) {
  // no tree or bush may stand on the path or the tarmac
  { const hit = (o) => { const l = local(s, o.x, o.z), lx = l[0] * s.side, q = Math.abs(l[1] - s.cz); return lx > AX - 2 && lx < s.end + 6 && q < 5 || lx > 0 && lx < AX + 1.5 && q < AZ + 1.5; }; for (const k in I.flora.L) { const L = I.flora.L[k].filter((t) => !hit(t)); if (L.length) I.flora.L[k] = L; else delete I.flora.L[k]; } I.solids = I.solids.filter((q) => !(q.y1 > 50 && (q.r || q.hw) < 1 && hit(q))); }
  const G = new THREE.Group(), PH = TI.PH || TI.LITE; I.G.add(G); s.G = G; const K = new TI.Kit(I, s.x, 0, s.z, s.h, G), D = new TI.Kit(I, s.x, 0, s.z, s.h, I.D), sd = s.side, X = (v) => v * sd, cz = s.cz, F = TI.F || {}, F2 = window.TownFurnish || {}, rk = s.site[5], wc = s.site[6];
  // small lamps in the ground: housings under every light
  for (let z = -140; z <= 140; z += 20) [-1, 1].forEach((q) => { if (q === sd && Math.abs(z - cz) < 5) return; D.cyl('metal', q * 11.6, Y, z, 0.1, 0.14, 0.2, 0xd8a020, 10); D.cyl('v', q * 11.6, Y + 0.2, z, 0.07, 0.08, 0.14, 0xf4f0e4, 10); });
  [-1, 1].forEach((e) => { for (let i = 0; i < 4; i++) { const x = e * (13.0 + i * 0.62), z = e * 84; K.rb('vs', x, Y + 0.6, z, 0.44, 0.3, 0.5, 0.05, 0xe8872a); K.cyl('metal', x, Y, z, 0.03, 0.03, 0.46, 0x9aa0a4, 8); K.cyl('metal', x, Y + 0.56, z + e * 0.24, 0.0, 0.0, 0.01, 0xffffff, 6); } });
  // the clubhouse: timber posts, a counter with the radio, a map of the strip, a bench in the shade
  K.at(X(26.2), Y, cz - 6.2, sd > 0 ? -PI / 2 : PI / 2, () => {
    const w = 2.1, d = 1.9, H = 2.75; K.box('planks', 0, 0, 0, w * 2 + 0.3, 0.14, d * 2 + 0.3, 0xd8c4a4, 0, 1.6); K.deck(0, 0, w + 0.15, d + 0.15, 0.14); [[-w, -d], [w, -d], [-w, d], [w, d]].forEach(([x, z]) => { K.box('dark', x, 0.14, z, 0.17, H, 0.17, 0xffffff); K.post(x, z, 0.12, { y1: K.ty + 3 }); });
    K.box('planks', 0, 0.14, -d, w * 2, H - 0.1, 0.09, new THREE.Color(wc).lerp(new THREE.Color(0xffffff), 0.35).getHex(), 0, 1.6); [-1, 1].forEach((q) => K.box('planks', q * w, 0.14, -d * 0.45, 0.09, H - 0.1, d * 1.1, new THREE.Color(wc).lerp(new THREE.Color(0xffffff), 0.35).getHex(), 0, 1.6)); K.solid(0, -d, w, 0.1, { y1: 3 }); [-1, 1].forEach((q) => K.solid(q * w, -d * 0.45, 0.1, d * 0.55, { y1: 3 }));
    [[0, H + 0.02, d, w * 2 + 0.2, 0.2, 0.14], [0, H + 0.02, -d, w * 2 + 0.2, 0.2, 0.14]].forEach(([x, y, z, a, b, c]) => K.box('dark', x, y, z, a, b, c, 0xffffff)); [-1, 1].forEach((q) => K.box('dark', q * w, H + 0.02, 0, 0.14, 0.2, d * 2, 0xffffff));
    K.add(rk === 'gloss' ? 'vs' : rk, TI.roof({ w: w + 0.6, d: d + 0.6, h: 1.15, rw: 0.9, th: rk === 'thatch' ? 0.26 : 0.09, lift: rk === 'kawara' ? 0.22 : 0, bow: rk === 'kawara' ? 0.35 : 0, k: 1.6 }), rk === 'gloss' ? wc : 0xffffff, 0, H + 0.24, 0); if (I.id === 'snow') K.add('vs', TI.roof({ w: w + 0.52, d: d + 0.52, h: 1.1, rw: 0.86, th: 0.05, k: 2 }), 0xf6fafd, 0, H + 0.36, 0);
    K.rb('teak', 1.15, 0.62, -d + 0.42, 1.5, 0.95, 0.5, 0.03, 0xffffff); K.rb('v', 1.15, 1.12, -d + 0.42, 1.62, 0.06, 0.62, 0.02, 0xe9e2d2); K.solid(1.15, -d + 0.42, 0.78, 0.3, { y1: 1.1 });   // the counter
    K.rb('gloss', 0.95, 1.32, -d + 0.36, 0.5, 0.3, 0.26, 0.03, 0x2b3a30); K.rb('metal', 0.95, 1.36, -d + 0.5, 0.3, 0.1, 0.01, 0.004, 0x9fd8b0); [-0.17, -0.06, 0.06, 0.17].forEach((q, i) => K.cyl('metal', 0.95 + q, 1.2, -d + 0.5, 0.02, 0.02, 0.03, [0xd8d8d8, 0xd8d8d8, 0xc8382a, 0xd8d8d8][i], 10)); K.ln('metal', [1.16, 1.46, -d + 0.3], [1.34, 2.3, -d + 0.26], 0.008, 0xc8ccd0); K.add('v', TI.rope([0.72, 1.24, -d + 0.5], [0.52, 1.18, -d + 0.66], 0.05, 0.008), 0x181818); K.rb('v', 0.5, 1.19, -d + 0.68, 0.07, 0.05, 0.13, 0.015, 0x1c1c1c); K.rb('v', 1.55, 1.17, -d + 0.45, 0.3, 0.03, 0.22, 0.008, 0x8a2a2a); K.rb('v', 1.55, 1.19, -d + 0.45, 0.27, 0.02, 0.2, 0.004, 0xf8f4e8); K.cyl('gloss', 1.86, 1.15, -d + 0.5, 0.042, 0.036, 0.1, 0xf4f0e4, 14);
    K.rb('teak', -1.05, 0.58, -d + 0.5, 1.7, 0.07, 0.46, 0.02, 0xffffff); K.rb('teak', -1.05, 0.95, -d + 0.2, 1.7, 0.42, 0.05, 0.02, 0xffffff, -0.12); [-0.7, 0.7].forEach((q) => K.box('dark', -1.05 + q, 0.14, -d + 0.5, 0.08, 0.42, 0.4, 0xffffff)); [-1.45, -0.65].forEach((q) => K.seat(q, 0.14, -d + 0.52, 0, { r: 1.1, lift: 0.46, label: '🪑  Sit in the shade' }));
    const nm = TI.board(I, I.name + ' Airstrip', 3.6, 0.5, { bg: rk === 'gloss' ? '#1f3044' : '#4a3526' }); nm.position.set(0, H + 0.12, d + 0.16); K.g.updateMatrixWorld(true); const hold = new THREE.Group(); hold.position.set(K.o.x, K.o.y, K.o.z); hold.rotation.y = K.o.a; hold.add(nm); K.g.add(hold);
    { const [cv, g] = C.mkCanvas(512, 340); g.fillStyle = '#e9e2cc'; g.fillRect(0, 0, 512, 340); g.fillStyle = '#a9cbd6'; g.fillRect(16, 60, 480, 264); g.save(); g.translate(256, 192); const m = 0.88 * 240 / (I.R + 40); g.beginPath(); for (let i = 0; i <= 90; i++) { const a = i / 90 * PI * 2, p = TI.shore(I, a, 0), x = (p[0] - (I.x + s.x) / 2) * m * 0.62, y = (p[1] - (I.z + s.z) / 2) * m * 0.62; g[i ? 'lineTo' : 'moveTo'](x, y); } g.fillStyle = '#c3cf9c'; g.fill(); g.strokeStyle = '#8f8a5a'; g.lineWidth = 2; g.stroke(); g.strokeStyle = '#3c3f44'; g.lineWidth = 9; g.beginPath(); [[-HL], [HL]].forEach(([q], i) => { const p = world(s, 0, q); g[i ? 'lineTo' : 'moveTo']((p[0] - (I.x + s.x) / 2) * m * 0.62, (p[1] - (I.z + s.z) / 2) * m * 0.62); }); g.stroke(); g.restore(); g.fillStyle = '#2b2a26'; g.font = '700 26px Georgia, serif'; g.textAlign = 'center'; g.fillText('Runway ' + s.name + '   290 m', 256, 40); const q = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.9), new THREE.MeshLambertMaterial({ map: C.canvasTex(cv) })); q.position.set(-1.05, 1.85, -d + 0.06); hold.add(q); K.rb('dark', -1.05, 1.85, -d + 0.05, 1.46, 1.0, 0.02, 0.008, 0xffffff); }
    K.lamp(0, 2.5, 0, 7, 0xffd9a0, 1.1); K.cyl('dark', 0, H - 0.42, 0, 0.012, 0.012, 0.42, 0xffffff, 6); K.cyl('lampGlass', 0, H - 0.62, 0, 0.09, 0.13, 0.2, 0xffffff, 14); K.cyl('metal', 0, H - 0.42, 0, 0.03, 0.15, 0.06, 0x2c2c2c, 14);
    if (F2.pot || (F && F.pot)) { const pot = F2.pot || F.pot; try { pot(K, -w - 0.6, 0, d - 0.2, 1.3, I.id === 'snow' ? 'spruceA' : 'azalea'); pot(K, w + 0.6, 0, d - 0.2, 1.3, I.id === 'snow' ? 'spruceA' : 'azaleaW'); } catch (e) {} }
  });
  // the wind sock on its mast
  { const x = X(26.4), z = cz + 23.4; K.cyl('metal', x, Y, z, 0.05, 0.08, 6.2, 0xf0f0ec, 12); [0, 1, 2].forEach((i) => K.cyl('vs', x, Y + 0.6 + i * 1.5, z, 0.075, 0.08, 0.7, 0xd8442a, 12)); K.post(x, z, 0.12, { y1: Y + 5 }); K.box('v', x, Y, z, 0.6, 0.12, 0.6, 0xb8b2a6); K.add('metal', new THREE.TorusGeometry(0.42, 0.02, 8, 28), 0xc8ccd0, x, Y + 6.16, z, PI / 2);
    const par0 = new THREE.Group(), p = world(s, x, z); par0.position.set(p[0], Y + 6.1, p[1]); G.add(par0); let par = par0; s.sock = []; for (let i = 0; i < 5; i++) { const a = 0.42 - i * 0.05, g = new THREE.CylinderGeometry(a - 0.05, a, 0.62, 16, 1, true); g.rotateZ(-PI / 2); g.translate(0.31, 0, 0); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: i % 2 ? 0xfaf6ee : 0xe8602a, side: THREE.DoubleSide })), q = new THREE.Group(); q.add(m); if (i) q.position.x = 0.62; m.castShadow = true; par.add(q); s.sock.push(q); par = q; } }
  // chocks, cones and tie-downs at the stand; a fire trolley; lamps along the apron and the causeway
  [[17.4, 7.6], [17.4, 20.4], [25.6, 20.4]].forEach(([x, z]) => { D.cyl('v', X(x), Y, cz + z, 0.03, 0.15, 0.46, 0xe8602a, 14); D.box('v', X(x), Y, cz + z, 0.36, 0.03, 0.36, 0x2a2a2a); D.cyl('v', X(x), Y + 0.2, cz + z, 0.088, 0.105, 0.1, 0xfaf6ee, 14); }); [[-3.2, 0.6], [3.2, 0.6], [0, -3.4]].forEach(([x, z]) => { D.add('metal', new THREE.TorusGeometry(0.09, 0.016, 6, 16), 0x9aa0a4, X(21.5) + x, Y + 0.06, cz + 13 + z); }); [-1.1, 1.1].forEach((x) => [0.36, -0.36].forEach((z) => D.rb('vs', X(21.5) + x, Y + 0.07, cz + 13.2 + z, 0.3, 0.14, 0.12, 0.03, 0xe8b02a)));
  K.at(X(28.4), Y, cz + 9.5, sd > 0 ? -PI / 2 : PI / 2, () => { K.cyl('gloss', 0, 0.22, 0, 0.17, 0.17, 0.86, 0xc22a22, 18); K.add('gloss', new THREE.SphereGeometry(0.17, 18, 8, 0, PI * 2, 0, PI / 2), 0xc22a22, 0, 1.08, 0); K.cyl('metal', 0, 1.22, 0, 0.03, 0.03, 0.1, 0xd8dce0, 10); [-0.24, 0.24].forEach((q) => { K.add('v', new THREE.CylinderGeometry(0.17, 0.17, 0.07, 20), 0x1c1c1c, q, 0.17, -0.1, 0, 0, PI / 2); K.add('metal', new THREE.CylinderGeometry(0.08, 0.08, 0.075, 14), 0xc8ccd0, q, 0.17, -0.1, 0, 0, PI / 2); }); K.add('v', new THREE.TorusGeometry(0.16, 0.018, 7, 24), 0x1a1a1a, 0, 0.75, 0.19); K.post(0, 0, 0.3, { y1: Y + 1.2 }); });
  const lampAt = (x, z, y) => { K.cyl('metal', x, y, z, 0.035, 0.06, 3.1, 0x2c3236, 10); K.cyl('metal', x, y, z, 0.1, 0.13, 0.12, 0x2c3236, 12); K.cyl('metal', x, y + 3.3, z, 0.05, 0.19, 0.07, 0x2c3236, 16); K.cyl('lampGlass', x, y + 3.08, z, 0.1, 0.13, 0.22, 0xffffff, 14); K.lamp(x, y + 3.1, z, 9, 0xffdcaa, 1.0); K.post(x, z, 0.1, { y1: y + 3 }); };
  lampAt(X(29.3), cz + 4.2, Y); lampAt(X(29.3), cz - 24.6, Y); lampAt(X(29.3), cz + 19.5, Y);
  { const L = s.end - AX, n = Math.max(2, Math.round(L / 3.2)); [-1, 1].forEach((q) => { let pv = null; for (let i = 0; i <= n; i++) { const x = AX + 0.4 + i * (L - 3) / n, y = ramp(s, x), z = cz + q * 2.92; K.cyl('dark', X(x), y - 0.2, z, 0.075, 0.09, 1.12, 0xffffff, 9); K.cyl('v', X(x), y + 0.92, z, 0.09, 0.09, 0.05, 0xe8e2d4, 9); K.post(X(x), z, 0.1, { y1: y + 1 }); if (pv) [0.78, 0.44].forEach((h) => K.add('v', TI.rope([X(pv[0]), pv[1] + h, z], [X(x), y + h, z], 0.07, 0.02), 0xd8c8a4)); pv = [x, y]; } }); { const x = AX + 0.4, y = ramp(s, x) + 0.55; K.add('gloss', new THREE.TorusGeometry(0.26, 0.07, 10, 26), 0xf26a2a, X(x), y, cz - 3.06); } }
  // the sign where the path meets the beach
  { const x = s.end - 1.0, y = s.yEnd, sg = TI.board(I, '✈  Airstrip', 1.7, 0.42, { bg: '#1f3a5a' }); K.cyl('dark', X(x), y - 0.3, cz + 3.6, 0.06, 0.07, 2.3, 0xffffff, 10); K.post(X(x), cz + 3.6, 0.12, { y1: y + 2 }); const g2 = new THREE.Group(); g2.position.set(X(x), y + 1.75, cz + 3.6); g2.rotation.y = sd > 0 ? PI / 2 : -PI / 2; sg.position.z = 0.09; g2.add(sg); K.g.add(g2); }
  // the rocks along the water's edge
  { const R = TI.rnd(s.i * 77 + 3), g = new THREE.IcosahedronGeometry(1, PH ? 1 : 2), p = g.attributes.position, h = (x, y, z) => Math.sin(x * 3.1 + 1.3) * Math.sin(y * 2.7 + 0.4) * Math.sin(z * 3.4 + 2.2); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.86 + 0.24 * h(x, y, z) + 0.1 * h(z * 2.3, x * 2.1, y * 2.6); const f = Math.max(Math.abs(x), Math.abs(y * 1.05), Math.abs(z)); const q = k * lerp(1, 0.8 / f, 0.5); p.setXYZ(i, x * q, y * q, z * q); } g.computeVertexNormals(); const col = []; for (let i = 0; i < p.count; i++) { const v = 0.8 + 0.25 * h(p.getX(i) * 4, p.getY(i) * 4, p.getZ(i) * 4); col.push(v, v, v * 0.97); } g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const uv = g.attributes.uv; if (uv) for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) * 0.6 + p.getY(i) * 0.3, p.getZ(i) * 0.6 + p.getY(i) * 0.4); const E = s.edge.filter((e) => e[0] < s.end - 9), per = PH ? 2 : 5, im = new THREE.InstancedMesh(g, S.boulder = S.boulder || new THREE.MeshLambertMaterial({ vertexColors: true, map: S.rockM.map }), E.length * per), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), cc = new THREE.Color(); let n = 0; E.forEach((e) => { for (let k = 0; k < per; k++) { const d = 1.1 + R() * 4.2, t = (R() - 0.5) * 4, lx = e[0] + e[2] * d - e[3] * t, lz = e[1] + e[3] * d + e[2] * t; if (top(s, ...world(s, lx * sd, lz)) != null) continue; const y = Y - 0.35 - d * 0.62, r = 0.4 + R() * 0.62, w = world(s, lx * sd, lz); im.setMatrixAt(n, m4.compose(v.set(w[0], y, w[1]), q4.setFromEuler(e4.set(R() * 6, R() * 6, R() * 6)), sc.set(r * (0.9 + R() * 0.5), r * (0.7 + R() * 0.4), r * (0.9 + R() * 0.4)))); const b = 0.72 + R() * 0.5, wet = y < 0.45 ? 0.62 : 1; im.setColorAt(n, cc.setRGB(b * wet, b * wet * 0.98, b * wet * 0.93)); n++; } }); im.count = n; im.castShadow = !PH; im.receiveShadow = true; im.frustumCulled = false; I.D.add(im); }
  K.done(); D.done();
  { const st = world(s, X(21.5), cz + 13), rd = world(s, X(25.2), cz - 7.3), P = C.player; s.stand = st; I.cands.push((p) => { const d = Math.hypot(p.x - rd[0], p.z - rd[1]); if (d > 1.9 || Math.abs(p.y - Y) > 1) return null; const a = hawk(); if (!a || a.player || a.type && Math.hypot(a.pos.x - st[0], a.pos.z - st[1]) < 30) return null; return { label: '📻  Radio for the Skyhawk', d: d * 0.3, run: () => { bring(a, s); C.toast('📻  “Skyhawk to ' + I.name + ', on my way.” It is on the stand, ready when you are', 4200); } }; }); void P; }
  const wv = {}; I.fx.push(() => { if (!s.sock || !G.visible) return; const W = window.TownWind ? TownWind.at(s.x, s.z, wv) : { x: 2, z: 0 }, sp = Math.hypot(W.x || 0, W.z || 0), t = performance.now() / 1000, a = Math.atan2(-(W.z || 0), W.x || 1), up = clamp(sp / 9, 0, 1); s.sock.forEach((q, i) => q.rotation.set(0, i ? Math.sin(t * 3 + i) * 0.05 * up : a, i ? -(1 - up) * 0.22 + Math.sin(t * 5 + i * 1.4) * 0.08 * up : -(1 - up) * 1.05)); });
}

/* ── the Skyhawk ── */
const dev = () => M && M._dev, hawk = () => { const d = dev(); return d && d.OPS.list.find((a) => a.type === 'skyhawk'); };
/* the far-away tidying of town-isles.js must never leave the plane you fly half hidden */
function show(a) { try { if (TI.tiny) TI.tiny.back(); } catch (e) {} a.g.traverse((o) => { o._keep = true; if (o.layers.mask === 0) o.layers.mask = 1; }); }
function bring(a, s) { show(a); s.stand = s.stand || world(s, 21.5 * s.side, s.cz + 13); a.pos.set(s.stand[0], Y, s.stand[1]); a.yaw = s.h + (s.cz > 0 ? PI : 0); a.pitch = a.roll = 0; a.v = 0; a.vy = 0; a.rpm = 0.2; a.ground = true; a.gearT = a.gearK = 1; a.leftAt = performance.now(); }
/* take the controls, lined up on a runway: on this island's strip if you are on it, otherwise at the airport */
S.fly = (to) => {
  const d = dev(), a = hawk(); if (!a || a.player || C.ride) { C.toast('The Skyhawk is out just now. Try again in a moment', 2400); return; } S.dest = to || null; AP2.on = false; show(a); const P = C.player, here = S.at(P.x, P.z) || S.list.find((s) => s.I.near(P.x, P.z) && s !== to && s.I.dist(P.x, P.z) < 30), A = M.AP;
  if (here && here !== to) { const h = to ? Math.atan2(to.x - here.x, to.z - here.z) : here.h, e = Math.cos(h - here.h) >= 0 ? 1 : -1, p = world(here, 0, -e * 138); a.pos.set(p[0], Y, p[1]); a.yaw = here.h + (e > 0 ? 0 : PI); }
  else { const busy = d.OPS.rw && d.OPS.rw !== a; if (busy) { a.pos.set(A.rwX + A.rwW / 2 + 16, A.y, A.links[3]); a.yaw = -PI / 2; } else { d.OPS.rw = a; S.hold = a; a.pos.set(A.rwX, A.y, A.rwS - 330); a.yaw = PI; } if (busy) setTimeout(() => C.toast('🛬  Another plane has the runway. Wait here at the line, then turn onto it', 5000), 700); }
  a.pitch = a.roll = 0; a.leftAt = 0; P.fl = 0; P.x = a.pos.x + 3; P.z = a.pos.z; P.y = a.pos.y; d.takeControl(a);
};
/* what the pilot needs to know about the runway ahead */
S.runways = () => { const A = M && M.AP, l = S.list.map((s) => ({ s, name: s.I.name, x: s.x, z: s.z, h: s.h, hl: HL, y: Y, no: s.no })); if (A) l.push({ s: null, name: 'Seaside International', x: A.rwX, z: (A.rwN + A.rwS) / 2, h: 0, hl: (A.rwS - A.rwN) / 2, y: A.y, no: [18, 36] }); return l; };
let rws = null;
S.guide = (a) => {
  rws = rws || S.runways(); let b = null, bs = 1e9; const dst = S.dest; for (const r of rws) { const dx = r.x - a.pos.x, dz = r.z - a.pos.z, d = Math.hypot(dx, dz), of = Math.abs(wrapA(Math.atan2(dx, dz) - a.yaw)), sc = dst && r.s === dst ? -1 : d * (1 + of * 1.3); if (sc < bs) { bs = sc; b = r; } } if (!b) return ''; if (dst && b.s === dst && a.ground && a.v < 2.5 && S.at(a.pos.x, a.pos.z) === dst) S.dest = null;
  const u = [Math.sin(b.h), Math.cos(b.h)], along = (a.pos.x - b.x) * u[0] + (a.pos.z - b.z) * u[1], e = along > 0 ? -1 : 1, run = -along * e;   // e: the way you would be landing
  if (a.ground) return dst ? '✈ ' + b.name + ': full power, lift the nose at ' + Math.round(a.T.vr * 1.944) + ' kt' : ''; if (Math.abs(along) < b.hl) return Math.abs((a.pos.x - b.x) * u[1] - (a.pos.z - b.z) * u[0]) < 24 ? '🛬 Over ' + b.name + (a.pos.y - b.y < 14 ? ': power off, nose gently up' : '') : '✈ ' + b.name;
  const aim = Math.max(1, run - b.hl + Math.min(60, b.hl * 0.42)), side = ((a.pos.x - b.x) * u[1] - (a.pos.z - b.z) * u[0]) * e, dist = Math.hypot(a.pos.x - b.x, a.pos.z - b.z), hd = wrapA((e > 0 ? b.h : b.h + PI) - a.yaw), no = e > 0 ? b.no[0] : b.no[1], km = dist > 950 ? (dist / 1000).toFixed(1) + ' km' : Math.round(dist / 10) * 10 + ' m', head = '🛬 ' + b.name + ' ' + String(no).padStart(2, '0') + ' · ' + km;
  if (Math.abs(side) < 20 + aim * 0.14 && Math.abs(hd) < 0.6 && dist < 2600) { const el = Math.atan2(a.pos.y - b.y, aim), lr = side + Math.tan(wrapA(a.yaw - (e > 0 ? b.h : b.h + PI))) * aim * 0.6; return head + (el > 0.098 ? ' · a little high' : el < 0.045 ? ' · too low, add power' : ' · good height') + (Math.abs(lr) < 9 + aim * 0.03 ? ', lined up' : lr > 0 ? ', drift right' : ', drift left'); }
  // not on the line yet: head for a point well out on the approach
  const px = b.x - u[0] * e * (b.hl + 620), pz = b.z - u[1] * e * (b.hl + 620), near = run < b.hl + 700, tb = wrapA(Math.atan2((near ? b.x - u[0] * e * (b.hl + 60) : px) - a.pos.x, (near ? b.z - u[1] * e * (b.hl + 60) : pz) - a.pos.z) - a.yaw), dg = Math.round(Math.abs(tb) * 180 / PI / 5) * 5; return head + (dg < 8 ? ' · straight ahead' : ' · turn ' + (tb < 0 ? 'right ' : 'left ') + dg + '°');
};
/* ── the co-pilot: flies to the runway you chose (or the nearest) and lands there. It works the same controls as you do,
   so it obeys the same physics; move the stick and the aircraft is yours again ── */
const AP2 = S.co = { on: false, ph: '', e: 1, r: null };
S.coToggle = (a) => {
  if (AP2.on) { AP2.on = false; C.toast('👐  You have control', 1800); return; } rws = rws || S.runways(); let r = S.dest && rws.find((q) => q.s === S.dest); const on = rws.find((q) => { const dx = a.pos.x - q.x, dz = a.pos.z - q.z; return Math.abs(dx * Math.sin(q.h) + dz * Math.cos(q.h)) < q.hl && Math.abs(dx * Math.cos(q.h) - dz * Math.sin(q.h)) < 14; });
  if (a.ground && a.v < 12 && !on) { C.toast('Turn onto the runway first, then your co-pilot can take it', 3000); return; } if (a.ground && (!r || r === on)) { C.toast('Choose an island first: phone → Flights & airport', 3200); return; }
  if (!r) { let d = 1e9; rws.forEach((q) => { const k = Math.hypot(q.x - a.pos.x, q.z - a.pos.z); if (k < d) { d = k; r = q; } }); } Object.assign(AP2, { on: true, ph: a.ground ? 'go' : 'nav', r, e: 0, t: 0 }); if (a.ground) { const q = wrapA(on.h - a.yaw); AP2.hd = Math.abs(q) < PI / 2 ? on.h : on.h + PI; } C.toast('🧑‍✈️  Co-pilot has control: ' + r.name + '. Move the stick to take over', 3600);
};
S.auto = (a, dt, mx, my, PIL) => {
  if (!AP2.on) return null; if (Math.abs(mx) > 0.35 || Math.abs(my) > 0.35) { AP2.on = false; PIL.up = PIL.down = PIL.brake = false; C.toast('👐  You have control', 1800); return null; }
  const r = AP2.r, V = a.v, u = [Math.sin(r.h), Math.cos(r.h)], dx = a.pos.x - r.x, dz = a.pos.z - r.z, al = dx * u[0] + dz * u[1], sd = dx * u[1] - dz * u[0], hgt = a.pos.y - r.y, OUT = r.hl + 1250; let X = 0, Yk = 0, vt = 99; PIL.brake = false;
  const bank = (hh, m) => { const T = -clamp(wrapA(hh - a.yaw) * 1.3, -m, m); return clamp(T / 0.95 + (T - a.roll) * 1.6, -1, 1); }, climb = (g) => clamp((g - a.gam) * 5 - (a.pitch - a.gam - 0.06) * 0.6, -1, 1), GA = window.TownHeroes && TownHeroes.groundAt;
  if (AP2.ph === 'go') { if (a.ground) { X = clamp(-wrapA(AP2.hd - a.yaw) * 3, -1, 1); if (V > a.T.vr * 1.08) Yk = 0.6; } else { Yk = climb(0.12); if (a.pos.y > 45) AP2.ph = 'nav'; } }
  else if (AP2.ph === 'nav') {
    if (!AP2.e) { const k = [1, -1].map((e) => { const x = r.x - u[0] * e * OUT, z = r.z - u[1] * e * OUT; let hi = 0; if (GA) for (let q = 0; q <= 1; q += 0.1) hi = Math.max(hi, GA(lerp(a.pos.x, x, q), lerp(a.pos.z, z, q))); return [e, Math.hypot(x - a.pos.x, z - a.pos.z) + (x > -330 ? 2500 : 0) + hi * 9 + Math.abs(wrapA(Math.atan2(x - a.pos.x, z - a.pos.z) - a.yaw)) * 160]; }); AP2.e = k[0][1] < k[1][1] ? 1 : -1; }
    const e = AP2.e, wx = r.x - u[0] * e * OUT, wz = r.z - u[1] * e * OUT, d = Math.hypot(wx - a.pos.x, wz - a.pos.z), side = Math.abs(sd); X = bank(Math.atan2(wx - a.pos.x, wz - a.pos.z), 0.55); let alt = 112; if (GA && a.pos.x > -2400) for (const q of [60, 180, 320, 480]) alt = Math.max(alt, GA(a.pos.x + Math.sin(a.yaw) * q, a.pos.z + Math.cos(a.yaw) * q) + 48); Yk = climb(clamp((alt - a.pos.y) * 0.03, -0.12, 0.13)); vt = d < 700 ? 31 : 44; if (d < 330 || (-al * e > r.hl + 900 && side < 160)) AP2.ph = 'fin';
  } else if (AP2.ph === 'fin') {
    const e = AP2.e, line = e > 0 ? r.h : r.h + PI, aim = -al * e - r.hl + 38; X = bank(line - clamp(sd * e / 120, -0.75, 0.75), hgt < 12 ? 0.22 : 0.5); const alt = r.y + clamp(aim * 0.075, 0, 105); let g = clamp((alt - a.pos.y) * 0.03, -0.13, 0.1); if (aim < 900 && hgt < 95) g = clamp(-0.072 + (alt - a.pos.y) * 0.022, -0.13, 0.05); if (hgt < 6.5 && aim < 60) g = -0.022; Yk = climb(g); vt = hgt < 5 && aim < 50 ? 14 : 28.5;
    if (!a.ground && (al * e > r.hl * 0.12 && hgt > 1.2 || aim < 150 && Math.abs(sd) > 9 && hgt < 14)) { AP2.ph = 'again'; C.toast('🧑‍✈️  Not lined up well enough. Going round again', 2600); } if (a.ground) AP2.ph = 'roll';
  } else if (AP2.ph === 'again') { X = bank((AP2.e > 0 ? r.h : r.h + PI), 0.3); Yk = climb(0.12); if (hgt > 70) { AP2.ph = 'nav'; AP2.e = 0; } }
  else { const e = AP2.e, line = e > 0 ? r.h : r.h + PI; X = clamp(-wrapA(line - clamp(sd * e / 40, -0.3, 0.3) - a.yaw) * 3, -1, 1); vt = 0; PIL.brake = true; if (V < 0.4) { AP2.on = false; PIL.brake = false; PIL.up = PIL.down = false; C.toast('🛬  Welcome to ' + r.name, 3200); if (S.dest === r.s) S.dest = null; return [0, 0]; } }
  PIL.up = V < vt - 0.4 && AP2.on; PIL.down = V > vt + 0.4; return [X, Yk];
};
/* a landing that went wrong beside an island: a boat pulls you out and the plane is back on that island's stand */
S.rescue = (a) => { let b = null, d = 1100; for (const s of S.list) { const k = Math.hypot(s.x - a.pos.x, s.z - a.pos.z); if (k < d) { d = k; b = s; } } AP2.on = false; if (!b) return false; const X = b.side; b.stand = b.stand || world(b, 21.5 * X, b.cz + 13); C.endRide(); a.player = false; bring(a, b); const p = world(b, 25 * X, b.cz + 3), P = C.player; P.x = p[0]; P.z = p[1]; P.y = Y; P.swim = false; P.heading = b.h; C.toast('💦  That was a hard one. You and the Skyhawk are safe on ' + b.I.name, 4200); return true; };
S.keep = (a) => { const s = S.at(a.pos.x, a.pos.z); return !!s && Math.hypot(C.player.x - a.pos.x, C.player.z - a.pos.z) < 900; };
S.sheet = (box) => { box.append(C.mk('h3', '', '🏝  Fly to an island')); box.append(C.mk('p', 'sub', 'You start on the runway in the Skyhawk. The line at the bottom tells you where to turn and whether you are high or low. Two white and two red lights beside the runway mean your height is right. The co-pilot button can fly and land for you.')); const row = C.mk('div', 'srow'); S.list.forEach((s) => row.append(C.btn(s.I.emoji + '  ' + s.I.name, () => { C.closeOverlay(); S.fly(s); }, 'pbtn ghost'))); if (S.at(C.player.x, C.player.z) || S.list.some((s) => s.I.dist(C.player.x, C.player.z) < 30)) row.append(C.btn('✈  Back to the airport', () => { C.closeOverlay(); S.fly(null); }, 'pbtn ghost')); box.append(row); };

TI.def((T, api) => {
  C = api; THREE = api.THREE; CR = window.TownCraft; M = window.TownMetro; if (!M || !M.active() || (new URLSearchParams(location.search).get('gfx') || '') === 'classic') return;
  TI.list.forEach((I) => { const q = SITES[I.id]; if (!q || I.main) return; const h = q[2] % (PI * 2), s = { I, i: S.list.length, site: q, x: q[0], z: q[1], h, c: Math.cos(h), n: Math.sin(h), end: AX + 1, yEnd: 1, side: 1 }; const l = local(s, q[3], q[4]); s.side = l[0] < 0 ? -1 : 1; s.cz = Math.round(l[1] * 10) / 10; s.end = Math.abs(l[0]) + 13; const p = world(s, s.end * s.side, s.cz); s.yEnd = I.h(p[0], p[1]) + 0.04; const n = (yaw) => { const v = Math.round((((-yaw + PI) * 180 / PI) % 360 + 360) % 360 / 10); return v || 36; }; s.no = [n(h), n(h + PI)]; if (s.no[0] === s.no[1]) s.no[1] = (s.no[0] + 17) % 36 + 1; s.name = s.no.map((v) => String(v).padStart(2, '0')).sort().join('/'); S.list.push(s); });
  if (!S.list.length) return;
  const bg = new CR.Bag(), tg = []; S.list.forEach((s) => { const g = bank(s), t = tarmac(s); const m4 = new THREE.Matrix4().makeRotationY(s.h); m4.setPosition(s.x, 0, s.z); s.m4 = m4; g.applyMatrix4(m4); t.applyMatrix4(m4); s.g = [g, t]; void bg; });
  const rockM = S.rockM = new THREE.MeshLambertMaterial({ vertexColors: true, map: TI.MATS.rock({ mat: (o) => o }).map, color: 0xa8a49c }), tar = tarMat(); S.list.forEach((s) => { const a = new THREE.Mesh(s.g[0], rockM), b = new THREE.Mesh(s.g[1], tar); [a, b].forEach((m) => { m.receiveShadow = true; m._keep = true; m.matrixAutoUpdate = false; C.scene.add(m); }); tg.push(a, b); delete s.g; }); const nm = numbers(), li = lights(); C.scene.add(nm, li); tg.push(nm, li); S.meshes = tg; S.mat = tar;
  // the walkable decks, the sea and the pilot all learn where the strips are
  S.list.forEach((s) => { const I = s.I, w = (x, z) => world(s, x * s.side, z); I.deck(s.x, s.z, HW, HL, Y, { a: s.h, s: 'stone' }); { const p = w((HW + AX) / 2, s.cz); I.deck(p[0], p[1], (AX - HW) / 2, AZ, Y, { a: s.h, s: 'stone' }); } { const m = (AX + s.end) / 2, p = w(m, s.cz); I.deck(p[0], p[1], (s.end - AX) / 2, CW, (lx) => ramp(s, m + lx * s.side), { a: s.h, s: 'stone' }); }
    const oc = I.clear; I.clear = function (x, z) { const l = local(s, x, z), lx = l[0] * s.side; if (lx > AX - 4 && lx < s.end + 7 && Math.abs(l[1] - s.cz) < 5.4) return true; return oc ? oc.call(this, x, z) : false; }; const ob = I.build; I.build = async function (i) { const r = await ob.call(this, i); try { if (this.breath) await this.breath(true); details(I, s); } catch (e) { console.warn('[strips] ' + I.id, e); } return r; }; });
  TI.list.forEach((I) => { const own = S.list.find((s) => s.I === I), on = I.near, oth = S.list.filter((s) => s.I !== I && Math.abs(s.x - I.x) < I.R + 180 && Math.abs(s.z - I.z) < I.R + 180); if (!own && !oth.length) return; I.near = function (x, z, m) { if (own) { const dx = x - own.x, dz = z - own.z; if (dx * dx + dz * dz < 24500) { const l = local(own, x, z); if (Math.abs(l[0]) < AX + 14 && Math.abs(l[1]) < HL + 12) return true; } } if (!m) for (const s of oth) if (top(s, x, z) != null) return false; return on.call(this, x, z, m); }; });
  { const pd = M.deckY; M.deckY = (x, z) => { let d = pd(x, z); if (x > -400 || x < -2300) return d; for (const s of S.list) { const y = top(s, x, z); if (y != null && y > d) return y; } for (const I of TI.list) if (!I.main && I.ready && Math.abs(x - I.x) < I.R && Math.abs(z - I.z) < I.R) { const g = I.ground(x, z); if (g > d) d = g; break; } return d; }; Object.assign(M.deckY, pd); }
  S.shoal = (x, z) => { let d = 99; for (const s of S.list) { const l = local(s, x, z), lx = l[0] * s.side; if (Math.abs(l[0]) > 120 || Math.abs(l[1]) > 230) continue; const a = Math.hypot(Math.max(0, Math.abs(lx) - HW - 2), Math.max(0, Math.abs(l[1]) - HL - 2)), b = Math.hypot(Math.max(0, Math.abs(lx - AX / 2) - AX / 2 - 2), Math.max(0, Math.abs(l[1] - s.cz) - AZ - 2)); d = Math.min(d, a, b); } return d; };
  C.frameHooks.push(() => { const on = C.player.out > 0.5; if (on !== S.on) { S.on = on; S.meshes.forEach((m) => { m.visible = on; }); } if (!on) return; if (S.lm) S.lm.uniforms.uPx.value = C.renderer.domElement.height / 720 * (C.renderer.domElement.width < C.renderer.domElement.height ? 0.62 : 1); const h = S.hold; if (h && (!h.player || h.pos.y > M.AP.y + 30 || h.pos.x < -640 || h.pos.x > -500)) { const O = dev().OPS; if (O.rw === h) O.rw = null; S.hold = null; } });
});
})();
