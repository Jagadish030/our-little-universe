/* ════════════════════════════════════════════════════════════════════════
   TOWN COSMOS — the real sky, seen from the town, from orbit and from the Moon.

   • Stars: all 5,044 you can see with the naked eye, in their true places,
     colours and brightness, turning through the night. The sky over the town is
     tonight's sky, for the date and the hour.
   • The planets where they really are tonight.
   • Earth, Moon and Sun drawn from NASA's own maps by following each line of
     sight, so they stay sharp from ten kilometres up to the distance of the Moon:
     clouds, sun on the sea, city lights, the blue rim of the air.

   Stars and constellation lines: d3-celestial, © 2015 Olaf Frohn (BSD-3).
   Maps: NASA Visible Earth and NASA CGI Moon Kit.
   ════════════════════════════════════════════════════════════════════════ */
window.TownCosmos = {};
TownIsles.def((TI, C) => {
'use strict';
const CO = window.TownCosmos, THREE = C.THREE, PI = Math.PI, TAU = PI * 2, RAD = PI / 180, PH = TI.PH, LITE = TI.LITE, clamp = C.clamp, { smooth, lerp } = TI, { LOGV, LOGF } = TI.GLSL, U = TownWorld.U, DIR = 'Assets/Town/space/';
const v3 = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);
CO.DIR = DIR; CO.R = 1900; CO.LAT = 17 * RAD;
const url = (f) => DIR + f; CO.url = url;

/* ════════════════════ pictures, loaded when first wanted ════════════════════ */
const T = {}, tex = (k, f, wrap) => T[k] || (T[k] = (() => { const t = new THREE.Texture(); t.wrapS = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = 8; t.ok = new Promise((r) => { new THREE.ImageLoader().load(url(f), (im) => { t.image = im; t.needsUpdate = true; r(t); }, null, () => r(null)); }); return t; })());
CO.tex = { earth: () => tex('earth', PH ? 'earth2k.webp' : 'earth.webp', true), night: () => tex('night', 'earth-night.webp', true), moon: () => tex('moon', 'moon.webp', true) };

/* ════════════════════ time and place ════════════════════ */
/* the hour comes from the town, the date too (or from the address line in tests) */
const now = () => { const TP = window.TownPlus, h = TP && TP.Clock ? TP.Clock.hour() : 21, d = TP && TP.Clock ? String(TP.Clock.date()) : ''; let t = Date.parse(d + 'T00:00:00Z'); if (!t) { const q = new Date(); t = Date.UTC(q.getFullYear(), q.getMonth(), q.getDate()); } return { h, day: t / 864e5 - 10957.5 }; };   // days since the start of 2000
CO.now = now;
const sunRA = (d) => { const g = (357.529 + 0.98560028 * d) * RAD, L = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD; return Math.atan2(Math.cos(23.44 * RAD) * Math.sin(L), Math.cos(L)); };
const EQ = new THREE.Matrix4(), EQi = new THREE.Matrix4();
/* from the fixed stars to our horizon: east is +x, up is +y, north is −z */
CO.turn = () => { const n = now(), L = sunRA(n.day) + (n.h - 12) / 24 * TAU, s = Math.sin(L), c = Math.cos(L), sp = Math.sin(CO.LAT), cp = Math.cos(CO.LAT); EQ.set(-s, c, 0, 0, cp * c, cp * s, sp, 0, sp * c, sp * s, -cp, 0, 0, 0, 0, 1); EQi.copy(EQ).transpose(); return EQ; };
CO.eq = (ra, de, out) => { const a = ra * RAD, d = de * RAD; return (out || v3()).set(Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)); };
CO.EQ = EQ; CO.EQi = EQi;

/* ════════════════════ the stars ════════════════════ */
const bv = (b) => { const k = clamp((b + 0.35) / 2.1, 0, 1), P = [[0.62, 0.74, 1], [0.8, 0.88, 1], [1, 0.98, 0.95], [1, 0.87, 0.68], [1, 0.72, 0.46]], i = Math.min(3, Math.floor(k * 4)), f = k * 4 - i; return [0, 1, 2].map((j) => lerp(P[i][j], P[i + 1][j], f)); };
const SU = CO.SU = { uK: { value: 0 }, uTw: { value: 1 }, uT: U.uTime, uPx: { value: 1 }, uHz: { value: 1 }, uZ: { value: 1 }, uDk: { value: 0 } };
let loading = null; CO.stars = null; CO.S = null; CO.cons = []; CO.names = new Map();
CO.load = () => loading || (loading = (async () => {
  const [b, j] = await Promise.all([fetch(url('stars.bin')).then((r) => r.arrayBuffer()), fetch(url('stars.json')).then((r) => r.json())]), a = new Int16Array(b), n = a.length / 4, pos = new Float32Array(n * 3), col = new Float32Array(n * 4), q = v3(), S = CO.S = { n, dir: pos, mag: new Float32Array(n) };
  for (let i = 0; i < n; i++) { CO.eq(a[i * 4] / 180, a[i * 4 + 1] / 360, q); pos[i * 3] = q.x; pos[i * 3 + 1] = q.y; pos[i * 3 + 2] = q.z; const c = bv(a[i * 4 + 3] / 1000); S.mag[i] = a[i * 4 + 2] / 1000; col.set([c[0], c[1], c[2], S.mag[i]], i * 4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aC', new THREE.BufferAttribute(col, 4));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: SU, extensions: { fragDepth: true },
    vertexShader: LOGV + `attribute vec4 aC; uniform float uK, uTw, uT, uPx, uHz, uZ, uDk; varying vec3 vC;
      void main(){ vec4 w = modelMatrix * vec4( position * ${CO.R.toFixed(1)}, 1.0 ); vec3 d = normalize( w.xyz - cameraPosition ); gl_Position = projectionMatrix * viewMatrix * w;
        float f = pow( 2.512, 1.6 - aC.w ); float sz = ( 2.1 + 2.0 * pow( f, 0.4 ) ) * uPx * uZ * ( 1.0 + 0.3 * uDk ); gl_PointSize = clamp( sz, 2.2 * uPx, 17.0 * uPx );
        float al = clamp( 0.42 + f * 1.25, 0.0, 1.9 ); float air = mix( 1.0, smoothstep( -0.01, 0.22, d.y ), uHz );
        float tw = 1.0 + uTw * ( 1.0 - 0.7 * d.y ) * 0.34 * ( sin( uT * ( 5.0 + fract( aC.w * 91.7 ) * 6.0 ) + position.x * 900.0 ) * sin( uT * 3.1 + position.z * 700.0 ) );
        vC = aC.rgb * ( al + uDk * ( 0.42 + 0.7 * f ) ) * air * tw * uK;
        #include <logdepthbuf_vertex>
        gl_Position.z = gl_Position.w * 0.999999; }`,
    fragmentShader: LOGF + `varying vec3 vC; void main(){
        #include <logdepthbuf_fragment>
        vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot( p, p ); if ( r > 1.0 ) discard; float k = exp( -r * 4.2 ); gl_FragColor = vec4( vC * ( k + 0.9 * exp( -r * 22.0 ) ), 1.0 ); }` });
  const P = CO.stars = new THREE.Points(g, m); P.frustumCulled = false; P.matrixAutoUpdate = false; P.renderOrder = 61; P.visible = false; C.scene.add(P); j.names.forEach(([i, s]) => CO.names.set(i, s)); CO.cons = j.cons; if (U.uStarK) U.uStarK.value = 0.16; return CO;
})().catch((e) => { loading = null; console.warn('[cosmos] stars', e); return null; }));

/* where the planets are: short orbital elements, good to a fraction of a degree */
const PLAN = [['Mercury', 48.3313, 3.24587e-5, 7.0047, 5e-8, 29.1241, 1.01444e-5, 0.387098, 0.205635, 168.6562, 4.0923344368, '#d9c9b4', -0.2], ['Venus', 76.6799, 2.4659e-5, 3.3946, 2.75e-8, 54.891, 1.38374e-5, 0.72333, 0.006773, 48.0052, 1.6021302244, '#fff4dc', -4.2], ['Mars', 49.5574, 2.11081e-5, 1.8497, -1.78e-8, 286.5016, 2.92961e-5, 1.523688, 0.093405, 18.6021, 0.5240207766, '#ff9a62', -0.4], ['Jupiter', 100.4542, 2.76854e-5, 1.303, -1.557e-7, 273.8777, 1.64505e-5, 5.20256, 0.048498, 19.895, 0.0830853001, '#ffeccb', -2.3], ['Saturn', 113.6634, 2.3898e-5, 2.4886, -1.081e-7, 339.3939, 2.97661e-5, 9.55475, 0.055546, 316.967, 0.0334442282, '#f6dfae', 0.5]];
CO.planets = () => { const n = now(), d = n.day + 1.5 + (n.h - 5.5) / 24, ec = (23.4393 - 3.563e-7 * d) * RAD, ws = (282.9404 + 4.70935e-5 * d) * RAD, es = 0.016709, Ms = (356.047 + 0.9856002585 * d) * RAD, Es = Ms + es * Math.sin(Ms) * (1 + es * Math.cos(Ms)), xv = Math.cos(Es) - es, yv = Math.sqrt(1 - es * es) * Math.sin(Es), ls = Math.atan2(yv, xv) + ws, rs = Math.hypot(xv, yv), xs = rs * Math.cos(ls), ys = rs * Math.sin(ls);
  return PLAN.map((p) => { const N = (p[1] + p[2] * d) * RAD, i = (p[3] + p[4] * d) * RAD, w = (p[5] + p[6] * d) * RAD, a = p[7], e = p[8], M = (p[9] + p[10] * d) * RAD; let E = M + e * Math.sin(M) * (1 + e * Math.cos(M)); for (let k = 0; k < 4; k++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); const x = a * (Math.cos(E) - e), y = a * Math.sqrt(1 - e * e) * Math.sin(E), v = Math.atan2(y, x) + w, r = Math.hypot(x, y), X = r * (Math.cos(N) * Math.cos(v) - Math.sin(N) * Math.sin(v) * Math.cos(i)) + xs, Y = r * (Math.sin(N) * Math.cos(v) + Math.cos(N) * Math.sin(v) * Math.cos(i)) + ys, Z = r * Math.sin(v) * Math.sin(i), Ye = Y * Math.cos(ec) - Z * Math.sin(ec), Ze = Y * Math.sin(ec) + Z * Math.cos(ec); return { n: p[0], col: p[11], mag: p[12], d: v3(X, Ye, Ze).normalize(), au: Math.hypot(X, Y, Z) }; }); };
let PM = null; const planetDots = () => {   // five steady lights among the stars
  if (PM) return PM; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(15), 3)); const c = new Float32Array(20), q = new THREE.Color(); PLAN.forEach((p, i) => { q.set(p[11]); c.set([q.r, q.g, q.b, Math.max(-1.6, p[12])], i * 4); }); g.setAttribute('aC', new THREE.BufferAttribute(c, 4)); PM = new THREE.Points(g, CO.stars.material); PM.frustumCulled = false; PM.matrixAutoUpdate = false; PM.renderOrder = 61; C.scene.add(PM); PM.t = -1; return PM; };

/* ════════════════════ Earth, Moon and Sun, by following each line of sight ════════════════════ */
const D = CO.dome = { on: false, m: null, U: null, k: 0 };
const M3 = () => new THREE.Matrix3();
CO.make = () => {
  if (D.m) return D; const u = D.U = { uS: { value: v3(0.5, 0.5, 0.7).normalize() }, uE: { value: v3(0, -1.07, 0) }, uEr: { value: M3() }, uEon: { value: 1 }, uM: { value: v3(0, 0, 60) }, uMr: { value: M3() }, uMon: { value: 0 }, uAir: { value: 0 }, uAirZ: { value: new THREE.Color(0x2e6fd0) }, uAirH: { value: new THREE.Color(0xbcd8f2) }, uT: U.uTime, tE: { value: CO.tex.earth() }, tN: { value: CO.tex.night() }, tM: { value: CO.tex.moon() }, uSun: { value: 1 }, uExp: { value: 1 } };
  const O1 = PH || LITE ? 4 : 6;
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: u, extensions: { fragDepth: true, derivatives: true },
    vertexShader: LOGV + 'varying vec3 vD; void main(){ vec4 w = modelMatrix * vec4( position, 1.0 ); vD = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w;\n#include <logdepthbuf_vertex>\n gl_Position.z = gl_Position.w * 0.9999985; }',
    fragmentShader: `#define MOON 1\n` + LOGF + `
      precision highp float; varying vec3 vD; uniform vec3 uS, uE, uM, uAirZ, uAirH; uniform mat3 uEr, uMr; uniform float uEon, uMon, uAir, uT, uSun, uExp; uniform sampler2D tE, tN, tM;
      float h3( vec3 p ){ p = fract( p * 0.3183099 + 0.1 ); p *= 17.0; return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) ); }
      float n3( vec3 x ){ vec3 i = floor( x ), f = fract( x ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( h3( i ), h3( i + vec3( 1, 0, 0 ) ), f.x ), mix( h3( i + vec3( 0, 1, 0 ) ), h3( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( h3( i + vec3( 0, 0, 1 ) ), h3( i + vec3( 1, 0, 1 ) ), f.x ), mix( h3( i + vec3( 0, 1, 1 ) ), h3( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
      vec2 ll( vec3 q ){ return vec2( atan( -q.z, q.x ) / 6.2831853 + 0.5, asin( clamp( q.y, -1.0, 1.0 ) ) / 3.14159265 + 0.5 ); }
      vec3 eq( sampler2D t, vec2 u ){ vec2 a = u, b = vec2( fract( u.x + 0.5 ) - 0.5, u.y ); float da = fwidth( a.x ), db = fwidth( b.x ); return da <= db + 1e-6 ? texture2D( t, a ).rgb : texture2D( t, b ).rgb; }   // no seam in the Pacific
      float clouds( vec3 q ){ vec3 w = q * 2.7 + vec3( uT * 0.0012, 0.0, 0.0 ); vec3 r = vec3( n3( w * 1.3 + 7.1 ), n3( w * 1.3 + 3.7 ), n3( w * 1.3 + 1.9 ) ) - 0.5; w += r * 1.5; float s = 0.0, a = 0.5; for ( int i = 0; i < ${O1}; i++ ){ s += a * n3( w ); w = w * 2.17 + r * 0.6 + 1.7; a *= 0.53; }
        float l = abs( q.y ), band = 0.055 * cos( q.y * 15.0 ) + 0.07 * smoothstep( 0.55, 0.9, l ); return smoothstep( 0.53, 0.76, s + band ); }
      void main(){
        #include <logdepthbuf_fragment>
        vec3 d = normalize( vD ); vec3 c = vec3( 0.0 ); float al = 0.0; float block = 0.0;
        /* the Earth */
        if ( uEon > 0.5 ) {
          float b = dot( d, uE ), cc = dot( uE, uE ) - 1.0, det = b * b - cc;
          if ( det > 0.0 && b > 0.0 ) {
            float t = b - sqrt( det ); vec3 n = normalize( d * t - uE ), q = uEr * n; vec2 uv = ll( q ); float mu = dot( n, uS ), day = smoothstep( -0.06, 0.2, mu );
            vec3 g = eq( tE, uv ); float sea = smoothstep( 0.02, 0.10, g.b - g.r ) * ( 1.0 - smoothstep( 0.35, 0.6, g.g ) ); g = pow( g, vec3( 0.84 ) ) * vec3( 1.16, 1.17, 1.24 ); if ( uE.y < 0.0 && dot( uE, uE ) < 1.07 ) { float tk = t, dk = 1.0 - smoothstep( 0.02, 0.16, tk ); if ( dk > 0.01 ) { float r1 = n3( q * 420.0 ), r2 = n3( q * 1500.0 + 3.0 ), r3 = n3( q * 5200.0 + 7.0 ) * ( 1.0 - smoothstep( 0.01, 0.05, tk ) ) + 0.5 * smoothstep( 0.01, 0.05, tk ); float rd = 1.0 - abs( n3( q * 800.0 + 11.0 ) * 2.0 - 1.0 ); g *= mix( 1.0, 0.62 + 0.3 * r1 + 0.28 * r2 + 0.22 * r3 + 0.12 * rd, dk * ( 1.0 - sea * 0.85 ) ); } } g = mix( vec3( dot( g, vec3( 0.3, 0.55, 0.15 ) ) ), g, 1.18 );
            float cl = clouds( q ), sh = clouds( normalize( q + ( uEr * uS ) * 0.0035 ) );
            vec3 h = normalize( uS - d ); float sp = pow( max( dot( n, h ), 0.0 ), 90.0 ) * sea;
            vec3 lit = g * ( 1.0 - 0.45 * sh ) + vec3( 1.0, 0.9, 0.72 ) * sp * 0.75 * ( 1.0 - cl );
            lit = mix( lit, vec3( 0.97, 0.985, 1.0 ) * ( 0.82 + 0.18 * cl ), cl * 0.93 );
            vec3 tint = mix( vec3( 1.0, 0.46, 0.24 ), vec3( 1.0 ), smoothstep( -0.02, 0.34, mu ) );
            c = lit * tint * day * ( 0.36 + 0.92 * clamp( mu, 0.0, 1.0 ) );
            vec3 cit = eq( tN, uv ); cit = max( cit - vec3( 0.05, 0.055, 0.13 ), 0.0 ); cit *= 0.28 + 2.3 * smoothstep( 0.45, 0.95, n3( q * 1500.0 ) * 0.6 + n3( q * 620.0 ) * 0.55 ); c += cit * vec3( 1.5, 1.12, 0.66 ) * 1.7 * ( 1.0 - smoothstep( -0.16, 0.06, mu ) ) * ( 1.0 - cl * 0.82 );
            c += vec3( 0.012, 0.018, 0.034 ) * ( 1.0 - day );
            float f = 1.0 - max( dot( n, -d ), 0.0 ); vec3 rim = mix( vec3( 1.0, 0.5, 0.25 ), vec3( 0.33, 0.6, 1.0 ), smoothstep( -0.05, 0.3, mu ) );
            c = mix( c, rim * ( 0.25 + 0.75 * clamp( mu + 0.2, 0.0, 1.0 ) ), pow( f, 4.2 ) * 0.8 * smoothstep( -0.16, 0.16, mu ) );
            al = 1.0; block = 1.0;
          } else {   // looking past it, through the air
            float bb = max( b, 0.0 ), h = sqrt( max( dot( uE, uE ) - bb * bb, 0.0 ) ) - 1.0; vec3 n = normalize( d * bb - uE ); float mu = dot( n, uS ), k = smoothstep( -0.24, 0.18, mu );
            float g = exp( -h / 0.0042 ), g2 = exp( -h / 0.0135 ); vec3 a = mix( vec3( 1.0, 0.36, 0.12 ), vec3( 0.46, 0.72, 1.0 ), smoothstep( -0.1, 0.22, mu ) );
            float fw = pow( max( dot( d, uS ), 0.0 ), 24.0 ); c += a * g * k * 0.95 + vec3( 0.14, 0.34, 1.0 ) * g2 * k * 0.42 + vec3( 1.0, 0.66, 0.36 ) * g * fw * 1.4; c += vec3( 0.2, 0.55, 0.3 ) * exp( -abs( h - 0.0155 ) / 0.0016 ) * 0.05 * ( 1.0 - k );   // airglow on the night side
            al = clamp( g * k, 0.0, 1.0 ); block = clamp( g * 0.9, 0.0, 1.0 );
          }
        }
        /* the Moon */
        if ( uMon > 0.5 && block < 0.99 ) {
          float b = dot( d, uM ), det = b * b - dot( uM, uM ) + 1.0;
          if ( det > 0.0 && b > 0.0 ) { vec3 n = normalize( d * ( b - sqrt( det ) ) - uM ), q = uMr * n; float mu = dot( n, uS ); vec3 g = eq( tM, ll( q ) ); g = pow( g, vec3( 0.92 ) ) * 1.18;
            float bump = ( n3( q * 90.0 ) + 0.5 * n3( q * 210.0 ) - 0.75 ) * 0.22; float li = smoothstep( -0.03, 0.09, mu + bump * 0.4 ) * pow( clamp( mu, 0.0, 1.0 ), 0.55 ); vec3 mc = g * ( li + 0.02 ) * ( 1.0 + bump * 0.6 );
            float e = clamp( sqrt( det ) * 26.0, 0.0, 1.0 ); c = mix( c, mc, e * ( 1.0 - block ) ); al = max( al, e ); block = max( block, e ); }
        }
        /* the Sun: no air, so a hard white disc, with the glare of a lens */
        float s = dot( d, uS ); float disc = smoothstep( 0.99996, 0.999972, s ); float gl = pow( max( s, 0.0 ), 5000.0 ) * 0.9 + pow( max( s, 0.0 ), 420.0 ) * 0.26 + pow( max( s, 0.0 ), 36.0 ) * 0.045;
        c += vec3( 1.0, 0.97, 0.9 ) * ( disc * 3.0 + gl ) * ( 1.0 - block ) * uSun;
        /* still inside the air: the blue thins out as we climb */
        if ( uAir > 0.001 ) { float hz = pow( 1.0 - clamp( d.y, 0.0, 1.0 ), 5.0 ); vec3 a = mix( uAirZ, uAirH, hz ) + vec3( 1.0, 0.92, 0.75 ) * pow( max( s, 0.0 ), 9.0 ) * 0.4; float k = clamp( uAir * ( 0.75 + 1.4 * hz ), 0.0, 1.0 ); c = mix( c, a, k ); al = max( al, k ); }
        gl_FragColor = vec4( c * uExp, al );
      }` });
  D.m = new THREE.Mesh(new THREE.SphereGeometry(CO.R, 32, 20), m); D.m.frustumCulled = false; D.m.renderOrder = 62; D.m.visible = false; C.scene.add(D.m); return D;
};
/* put us above a place on Earth: latitude, longitude, the way we travel, the height in kilometres */
const n_ = v3(), N_ = v3(), E_ = v3(), f_ = v3(), r_ = v3();
CO.over = (lat, lon, head, km) => { const a = lat * RAD, o = lon * RAD, h = head * RAD, u = D.U; n_.set(Math.cos(a) * Math.cos(o), Math.sin(a), -Math.cos(a) * Math.sin(o)); N_.set(-Math.sin(a) * Math.cos(o), Math.cos(a), Math.sin(a) * Math.sin(o)); E_.set(-Math.sin(o), 0, -Math.cos(o)); f_.copy(N_).multiplyScalar(Math.cos(h)).addScaledVector(E_, Math.sin(h)); r_.crossVectors(f_, n_); u.uEr.value.set(r_.x, n_.x, -f_.x, r_.y, n_.y, -f_.y, r_.z, n_.z, -f_.z); u.uE.value.set(0, -(1 + km / 6371), 0); };
/* a round the world trip: where are we s seconds in, on an orbit tilted like the space station's */
CO.orbit = (s, period, inc, lon0, out) => { const i = (inc == null ? 51.6 : inc) * RAD, a = s / period * TAU, la = Math.asin(Math.sin(i) * Math.sin(a)), lo = Math.atan2(Math.cos(i) * Math.sin(a), Math.cos(a)) / RAD + (lon0 || 0) - s / period * 23; out = out || {}; out.lat = la / RAD; out.lon = ((lo + 540) % 360 + 360) % 360 - 180; out.head = Math.atan2(Math.cos(i), Math.sin(i) * Math.cos(a)) / RAD; return out; };
const NEAR = [[17.4, 78.5, 'India'], [28, 84, 'the Himalaya'], [7.5, 80.7, 'Sri Lanka'], [25, 55, 'Arabia'], [30, 31, 'the Nile'], [23, 10, 'the Sahara'], [42, 12.5, 'Italy'], [47, 2, 'France'], [54, -2, 'Britain'], [40, -4, 'Spain'], [62, 15, 'Scandinavia'], [50, 30, 'Eastern Europe'], [55, 70, 'the Urals'], [47, 88, 'Mongolia'], [32, 110, 'China'], [37, 138, 'Japan'], [14, 101, 'Thailand'], [-2, 112, 'Borneo'], [13, 122, 'the Philippines'], [-25, 134, 'Australia'], [-42, 172, 'New Zealand'], [-6, 143, 'New Guinea'], [0, 24, 'the Congo'], [-2, 36, 'Kilimanjaro'], [-19, 46.5, 'Madagascar'], [-30, 24, 'South Africa'], [7, -1, 'West Africa'], [-8, -60, 'the Amazon'], [-25, -52, 'Brazil'], [-33, -70, 'the Andes'], [-46, -71, 'Patagonia'], [5, -73, 'Colombia'], [20, -99, 'Mexico'], [21, -78, 'the Caribbean'], [36, -112, 'the Grand Canyon'], [39, -95, 'the Great Plains'], [41, -75, 'New York'], [52, -106, 'Canada'], [62, -150, 'Alaska'], [65, -40, 'Greenland'], [64, -19, 'Iceland'], [20, -156, 'Hawaii'], [50, 157, 'Kamchatka'], [4, 73, 'the Maldives']];
CO.place = (la, lo) => { let b = null, bd = 1e9; for (const p of NEAR) { const dl = ((p[1] - lo + 540) % 360) - 180, d = Math.hypot(p[0] - la, dl * Math.cos(la * RAD)); if (d < bd) { bd = d; b = p; } } if (bd < 12) return b[2]; const L = lo; return la < -52 ? 'the Southern Ocean' : L > 28 && L < 100 && la < 25 ? 'the Indian Ocean' : L > -70 && L < 15 ? (la > 0 ? 'the North Atlantic' : 'the South Atlantic') : bd < 24 ? 'near ' + b[2] : la > 0 ? 'the North Pacific' : 'the South Pacific'; };

/* ════════════════════ switching between the town's sky and open space ════════════════════ */
CO.space = false; const SQ = new THREE.Matrix4();
CO.enter = () => { CO.make(); CO.load(); CO.space = true; };
CO.leave = () => { CO.space = false; if (D.m) D.m.visible = false; };
CO.mod = [];   // others may dim the stars (clouds, an eclipse, a telescope)
CO.pre = () => {   // right before each picture is drawn
  const cam = C.camera; if (!CO.stars) return; const out = C.ENV.k > 0.02 && C.player.out && !C.KIT.inShop && !(window.TownPlus && TownPlus.Home && TownPlus.Home.inside), P = CO.stars; SU.uPx.value = C.renderer.getPixelRatio() * clamp(C.renderer.domElement.clientHeight / 760, 0.75, 1.5);
  if (CO.space) { SU.uK.value = CO.starK == null ? 1 : CO.starK; SU.uTw.value = 0; SU.uHz.value = 0; SQ.makeRotationFromEuler(new THREE.Euler(0.6, 1.1, 0.35)); P.matrix.copy(SQ).setPosition(cam.position); P.matrixWorldNeedsUpdate = true; P.visible = SU.uK.value > 0.01; if (PM) PM.visible = false; if (D.m) { D.m.visible = true; D.m.position.copy(cam.position); D.m.updateMatrixWorld(); } return; }
  const n = U.uNight.value, wk = window.TownPlus && TownPlus.Weather ? TownPlus.Weather.k : { cloud: 0.35, fog: 0 }; let k = out ? Math.pow(n, 1.6) * (1 - clamp((wk.cloud - 0.35) / 0.5, 0, 1)) * (1 - 0.9 * wk.fog) : 0; for (const f of CO.mod) k = f(k); SU.uK.value = k; SU.uTw.value = 1; SU.uHz.value = 1; P.visible = k > 0.012; if (!P.visible) { if (PM) PM.visible = false; return; }
  CO.turn(); P.matrix.copy(EQ).setPosition(cam.position); P.matrixWorldNeedsUpdate = true; if (U.uGal) U.uGal.value.copy(GAL).transformDirection(EQ); if (U.uGc) U.uGc.value.copy(GCD).transformDirection(EQ);
  const q = planetDots(), day = Math.floor(now().day * 8); if (q.t !== day) { q.t = day; const a = q.geometry.attributes.position; CO.PL = CO.planets(); CO.PL.forEach((p, i) => a.setXYZ(i, p.d.x, p.d.y, p.d.z)); a.needsUpdate = true; } q.matrix.copy(P.matrix); q.matrixWorldNeedsUpdate = true; q.visible = true;
};
const GAL = CO.eq(192.86, 27.13), GCD = CO.eq(266.4, -28.94);
/* the town needs its real stars only once it gets dark */
C.slowHooks.push(() => { if (!loading && C.player.out && U.uNight.value > 0.05) CO.load(); });
{ const r = C.renderer, orig = r.render; r.render = function (s, c) { if (s === C.scene && c === C.camera && r.getRenderTarget() === null) { try { CO.pre(); } catch (e) { if (!CO._e) { CO._e = 1; console.warn('[cosmos]', e); } } } return orig.call(this, s, c); }; }
});
