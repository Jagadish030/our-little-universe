/* ════════════════════════════════════════════════════════════════════════════════════════════
   town-world.js — the big wide world around Our Little Castle
   a real sky (the sun follows the clock, clouds drift, stars and the Milky Way at night), an ocean
   with rolling waves to the horizon, hills, forests and snowy mountains, a far-off city, glossy cars,
   long shadows, and things to do: the Sky Wheel, a hot air balloon, a lighthouse, a beach, dolphins,
   birds, planes and fireworks.
   It only adds to the town: castle.html hands it CASTLE_API (see TownWorld.init). Everything is
   wrapped so a failure here leaves the castle exactly as it was. Graphics: Ultra / High / Off.
   ════════════════════════════════════════════════════════════════════════════════════════════ */
(function () {
'use strict';
const TW = window.TownWorld = {};
let C = null, THREE = null;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const LS = (k, d) => { try { const v = localStorage.getItem('world-' + k); return v == null ? d : v; } catch (e) { return d; } };
const LSset = (k, v) => { try { localStorage.setItem('world-' + k, v); } catch (e) {} };
const Q = new URLSearchParams(location.search);
const MOBILE = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || /Android|iPhone|iPad/i.test(navigator.userAgent);

/* ── seeded randomness, so both of you see the same hills and the same trees ── */
let seed = 1337;
const R = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const RR = (a, b) => a + R() * (b - a);
const RP = (a) => a[Math.floor(R() * a.length)];
const h2 = (x, z) => { const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return s - Math.floor(s); };
const vnoise = (x, z) => { const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz); const a = h2(ix, iz), b = h2(ix + 1, iz), c = h2(ix, iz + 1), d = h2(ix + 1, iz + 1); return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz; };
const fbm = (x, z, o) => { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < (o || 5); i++) { s += a * vnoise(x * f, z * f); n += a; a *= 0.5; f *= 2.03; } return s / n; };
const ridge = (x, z, o) => { let s = 0, a = 0.5, f = 1, n = 0; for (let i = 0; i < (o || 5); i++) { const v = 1 - Math.abs(vnoise(x * f, z * f) * 2 - 1); s += a * v * v; n += a; a *= 0.5; f *= 2.1; } return s / n; };

/* ── quality: ultra (desktop default), high (phones), off (the town as it was) ── */
const BEST = MOBILE || (window.TownPerf && TownPerf.gpu && TownPerf.gpu.tier < 2) ? 'high' : 'ultra';   // good graphics from the start, matched to the chip; the menu can always raise it
const GFX = { want: Q.get('gfx') || LS('gfx', BEST), post: false, bigShadows: false, guard: !Q.get('gfx') };
if (['ultra', 'high', 'off', 'classic'].indexOf(GFX.want) < 0)   // off: the whole town with the effects switched off · classic: the first, small town
  GFX.want = BEST;
const ULTRA = () => GFX.want === 'ultra';
TW.GFX = GFX;

/* ── shared state ── */
const U = {   // uniforms shared by the sky, ocean, ground, terrain and clouds
  uTime: { value: 0 }, uSunDir: { value: null }, uLightDir: { value: null }, uSunCol: { value: null }, uZenith: { value: null }, uHorizon: { value: null },
  uSunVis: { value: 1 }, uCover: { value: 0.4 }, uGrey: { value: 0 }, uNight: { value: 0 }, uWind: { value: null }, uCloudLit: { value: null }, uCloudShade: { value: null },
  uWet: { value: 0 }, uFlash: { value: 0 }, uCamPos: { value: null }, uStarK: { value: 1 }, uGal: { value: null }, uGc: { value: null }, uMilk: { value: 1 }, uDisc: { value: 1 }, uMist: { value: 0 }, uMistC: { value: null },
};
const S = { hour: 12, e: 1, dayK: 1, out: 0, fogCol: null, hemiSave: null, sunSave: null, sunColSave: null, tickers: [], slow: [], t0: performance.now() };
TW.U = U; TW.S = S;

/* ════════════════════ GLSL ════════════════════ */
const GL_NOISE = `
float tw_h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float tw_n(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(tw_h(i), tw_h(i+vec2(1.0,0.0)), u.x), mix(tw_h(i+vec2(0.0,1.0)), tw_h(i+vec2(1.0,1.0)), u.x), u.y); }
float tw_fbm(vec2 p, int oct){ float s = 0.0, a = 0.5; mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 6; i++){ if (i >= oct) break; s += a * tw_n(p); p = m * p; a *= 0.5; } return s; }
`;
const GL_SKY_U = `
uniform vec3 uSunDir; uniform vec3 uLightDir; uniform vec3 uSunCol; uniform vec3 uZenith; uniform vec3 uHorizon;
uniform float uSunVis; uniform float uCover; uniform float uGrey; uniform float uNight; uniform vec2 uWind; uniform float uTime;
uniform vec3 uCloudLit; uniform vec3 uCloudShade; uniform float uFlash; uniform float uStarK; uniform vec3 uGal; uniform vec3 uGc; uniform float uMilk; uniform float uDisc; uniform float uMist; uniform vec3 uMistC;
`;
const GL_SKY_F = `
vec3 tw_sky(vec3 d){
  float y = max(d.y, 0.0);
  float hz = pow(1.0 - y, 4.0);
  vec3 c = mix(uZenith, uHorizon, hz);
  float sd = max(dot(d, uSunDir), 0.0);
  c += uSunCol * (pow(sd, 5.0) * 0.38 * (0.35 + 0.65 * hz) + pow(sd, 48.0) * 0.32) * (1.0 - uGrey * 0.75);
  return c;
}
float tw_cloudDens(vec2 p, int oct){
  float n = tw_fbm(p * 0.00055 + uWind, oct);
  return smoothstep(1.0 - uCover, 1.0 - uCover + 0.32, n + 0.12 * uCover);
}
`;
const GL_LOGV_P = `#include <common>\n#include <logdepthbuf_pars_vertex>\n`, GL_LOGV = `\n#include <logdepthbuf_vertex>\n`;
const GL_LOGF_P = `#include <logdepthbuf_pars_fragment>\n`, GL_LOGF = `\n#include <logdepthbuf_fragment>\n`;
const CLOUD_H = 1500.0;

/* ════════════════════ SKY ════════════════════ */
const PAL = [   // by the sun's height (sin of elevation): zenith, horizon, sun light
  [-0.40, '#01030a', '#070c1c', '#000000'],
  [-0.16, '#060b24', '#141d44', '#1a1430'],
  [-0.06, '#18224f', '#7a4d74', '#c0506a'],
  [-0.01, '#283a78', '#e47a6a', '#ff6a3c'],
  [0.05, '#3c62a8', '#ffb07a', '#ff9a4c'],
  [0.14, '#3f7cc8', '#f6d0ac', '#ffcf94'],
  [0.32, '#2e73d4', '#bcdaf2', '#fff0d6'],
  [1.00, '#1d5fc6', '#a6cdee', '#fff8ec'],
];
const PALC = PAL.map((p) => [p[0], new THREE_Color(p[1]), new THREE_Color(p[2]), new THREE_Color(p[3])]);
function THREE_Color(h) { return { h, c: null }; }   // filled in once THREE is known
function palAt(e, z, h, s) {
  let i = 0; while (i < PALC.length - 2 && e > PALC[i + 1][0]) i++;
  const a = PALC[i], b = PALC[i + 1], k = clamp((e - a[0]) / (b[0] - a[0]), 0, 1), kk = k * k * (3 - 2 * k);
  z.copy(a[1].c).lerp(b[1].c, kk); h.copy(a[2].c).lerp(b[2].c, kk); s.copy(a[3].c).lerp(b[3].c, kk);
}
const Sky = {
  mesh: null,
  build() {
    PALC.forEach((p) => { for (let j = 1; j < 4; j++) p[j].c = new THREE.Color(p[j].h); });
    U.uSunDir.value = new THREE.Vector3(0, 1, 0); U.uLightDir.value = new THREE.Vector3(0, 1, 0); U.uSunCol.value = new THREE.Color(1, 1, 1);
    U.uZenith.value = new THREE.Color(0x2e73d4); U.uHorizon.value = new THREE.Color(0xbcdaf2); U.uWind.value = new THREE.Vector2(0, 0);
    U.uCloudLit.value = new THREE.Color(1, 1, 1); U.uCloudShade.value = new THREE.Color(0.6, 0.65, 0.72); U.uCamPos.value = new THREE.Vector3(); U.uMistC.value = new THREE.Color(1, 1, 1); U.uGal.value = new THREE.Vector3(0.35, 0.55, 0.76).normalize(); U.uGc.value = new THREE.Vector3(0.9, -0.3, -0.3).normalize();
    S.fogCol = new THREE.Color(); S.tz = new THREE.Color(); S.th = new THREE.Color(); S.ts = new THREE.Color(); S.grey = new THREE.Color();
    const oct = ULTRA() ? 5 : 3;
    const mat = new THREE.ShaderMaterial({
      uniforms: U, side: THREE.BackSide, depthWrite: false, fog: false, extensions: { fragDepth: true },
      vertexShader: GL_LOGV_P + `varying vec3 vDir; void main(){ vDir = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); ` + GL_LOGV + ` gl_Position.z = gl_Position.w * 0.9999995; }`,   // always behind everything, so it can be drawn last and only where nothing covers it
      fragmentShader: GL_LOGF_P + GL_NOISE + GL_SKY_U + GL_SKY_F + `
      varying vec3 vDir;
      void main(){
        ` + GL_LOGF + `
        vec3 d = normalize(vDir);
        vec3 c = tw_sky(d);
        float sd = dot(d, uSunDir);
        // the sun itself, and its bright halo
        c += uSunCol * (smoothstep(0.99955, 0.99975, sd) * 2.2 + pow(max(sd, 0.0), 900.0) * 0.6) * uSunVis * uDisc;
        // night: stars, twinkling, and the Milky Way
        if (uNight > 0.01 && d.y > -0.02) {
          vec3 p = d * 220.0; vec3 cell = floor(p); vec3 f = fract(p) - 0.5;
          float hsh = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
          float star = step(0.985, hsh) * smoothstep(0.26, 0.0, length(f)) * (0.55 + 0.45 * sin(uTime * (1.5 + hsh * 4.0) + hsh * 50.0));
          vec3 mw = uGal; float band = exp(-pow(dot(d, mw), 2.0) * 22.0);
          float neb = tw_fbm(d.xz * 7.0 / (0.35 + d.y) + d.y * 3.0, 4);
          vec3 milk = vec3(0.55, 0.6, 0.85) * band * (0.25 + 0.75 * neb) * 0.22;
          if (uMilk > 1.01) {   // far from every lamp: the bright heart of the galaxy, and the dark dust in front of it
            float gb = dot(d, mw), gc = dot(d, uGc), al = atan(dot(d, cross(mw, uGc)), gc), hrt = smoothstep(-0.7, 1.0, gc);
            vec2 rg = vec2(cos(al), sin(al)); float n1 = tw_fbm(rg * (3.4 + gb * 5.0) + 9.0, 5), n2 = tw_fbm(rg * (6.2 + gb * 9.0) + n1 * 0.9 + 4.0, 5);
            float bd = exp(-gb * gb * mix(46.0, 15.0, hrt)) * (0.32 + 1.0 * hrt * hrt), ln = smoothstep(0.36, 0.74, n2) * exp(-pow(gb + 0.03 * rg.y, 2.0) * mix(300.0, 90.0, hrt));
            vec3 mk = mix(vec3(0.5, 0.6, 0.86), vec3(0.95, 0.8, 0.66), hrt * hrt * exp(-gb * gb * 30.0)) * bd * (0.35 + 0.95 * n1) * (1.0 - 0.86 * ln) * 0.82 + vec3(0.8, 0.86, 1.0) * step(0.93, fract(hsh * 71.7)) * smoothstep(0.3, 0.0, length(f)) * bd * 0.16;
            milk = mix(milk, mk, uMilk - 1.0);
          }
          c += (vec3(star) * uStarK * mix(vec3(1.0, 0.85, 0.7), vec3(0.75, 0.85, 1.0), hsh) + milk) * uNight * (1.0 - uCover * 0.8) * smoothstep(0.0, 0.15, d.y);
        }
        // clouds: a layer high above, lit by the sun from the side it faces
        if (d.y > 0.0) {
          vec2 p = cameraPosition.xz + d.xz * (` + CLOUD_H.toFixed(1) + ` / max(d.y, 0.035));
          float dens = tw_cloudDens(p, ` + oct + `);
          if (dens > 0.001) {
            float dl = tw_cloudDens(p + uLightDir.xz * 260.0, ` + Math.max(2, oct - 2) + `);
            float lit = clamp(0.62 + (dens - dl) * 1.4, 0.0, 1.0);
            vec3 cc = mix(uCloudShade, uCloudLit, lit);
            cc += uSunCol * pow(max(sd, 0.0), 10.0) * (1.0 - dens) * 0.9 * uSunVis;     // silver lining
            float fade = smoothstep(0.0, 0.16, d.y);
            c = mix(c, cc + uFlash * 0.6, dens * fade * 0.96);
          }
        }
        if (uMist > 0.01) c = mix(c, uMistC, uMist * (0.5 + 0.5 * exp(-max(d.y, 0.0) * 2.6)));   // a foggy day has no blue in it
        c += uFlash * 0.25;
        gl_FragColor = vec4(c, 1.0);
      }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(2000, 48, 24), mat); this.mesh.renderOrder = 60; this.mesh.frustumCulled = false; this.mesh.visible = false; C.scene.add(this.mesh);
    // hide the painted sky and the flat cloud cards; town.js may still tint them, harmlessly
    try { if (C.castle.sky) C.castle.sky.material.visible = false; } catch (e) {}
    C.scene.children.forEach((o) => { if (o.isMesh && o.renderOrder === -9 && o.geometry === C.unitPlane) o.material.visible = false; });
    C.camera.far = 2600; C.camera.updateProjectionMatrix();
  },
  /* where the sun is right now: it rises in the east (+x), crosses the southern sky and sets over the sea (-x) */
  sunAt(h, out) {
    const a = (h - 6) / 12 * Math.PI, tilt = 0.5; out.set(Math.cos(a), Math.sin(a) * Math.cos(tilt), -Math.sin(a) * Math.sin(tilt) * 0.85).normalize(); return out;
  },
  update() {
    const TP = window.TownPlus, wk = TP && TP.Weather ? TP.Weather.k : { grey: 0, cloud: 0.35, rain: 0, snow: 0, fog: 0, light: 1 };
    S.hour = TP && TP.Clock ? TP.Clock.hour() : 12;
    const sd = this.sunAt(S.hour, U.uSunDir.value), e = sd.y; S.e = e;
    palAt(e, U.uZenith.value, U.uHorizon.value, U.uSunCol.value);
    const gr = clamp(wk.grey || 0, 0, 1), bright = clamp(e * 2.6 + 0.45, 0.05, 1);
    S.grey.setRGB(0.62, 0.66, 0.71).multiplyScalar(bright);
    U.uZenith.value.lerp(S.grey, gr * 0.85); U.uHorizon.value.lerp(S.grey.multiplyScalar(1.08), gr * 0.8);
    U.uGrey.value = gr; U.uNight.value = smooth(0.02, -0.14, e);
    U.uSunVis.value = smooth(-0.035, 0.015, e) * (1 - gr * 0.9);
    const cl = clamp(((wk.cloud == null ? 0.35 : wk.cloud) - 0.35) / 0.65, 0, 1); U.uCover.value = lerp(0.36, 0.97, cl);
    U.uWet.value = clamp((wk.rain || 0) * 1.1, 0, 1);
    U.uFlash.value = TP && TP.Weather ? (TP.Weather.flash || 0) : 0;
    // the light that casts shadows: the sun by day, the moon (high in the opposite sky) by night
    if (e > -0.06) U.uLightDir.value.copy(sd);
    else {   // the moon, where town.js draws it: rising over the sea in the evening
      const h = S.hour, ma = (h >= 18 || h < 6) ? (((h + 6) % 24) / 12) : 0.5, el = Math.sin(Math.PI * ma) * 0.9 + 0.12;
      U.uLightDir.value.set(-Math.cos(Math.PI * ma) * Math.cos(el), Math.max(0.3, Math.sin(el)), -0.47).normalize();
    }
    // cloud colours: white by day, peach at sunset, slate at night
    const day = smooth(-0.1, 0.2, e);
    U.uCloudLit.value.setRGB(1, 1, 1).lerp(U.uSunCol.value, 0.55 * (1 - smooth(0.05, 0.35, e))).multiplyScalar(lerp(0.13, 1.0, day) * (1 - gr * 0.42));
    U.uCloudShade.value.copy(U.uZenith.value).lerp(U.uHorizon.value, 0.5).multiplyScalar(0.78).lerp(S.grey, 0.4 + gr * 0.3);
    if (gr > 0.5) U.uCloudLit.value.lerp(U.uCloudShade.value, (gr - 0.5) * 0.8);
    S.dayK = day;
    // the Moon in front of the Sun: a deep blue noon, and a sunset all the way round
    const E = window.TownSkies ? TownSkies.dark : 0; if (E > 0.002) { const n = 1 - 0.955 * E; U.uZenith.value.multiplyScalar(n * n); S.grey.setRGB(0.36, 0.2, 0.15); U.uHorizon.value.multiplyScalar(1 - 0.8 * E).lerp(S.grey, 0.6 * E * E); U.uSunCol.value.multiplyScalar(1 - 0.94 * E); U.uSunVis.value *= 1 - E; U.uNight.value = Math.max(U.uNight.value, 0.72 * E * E); U.uCloudLit.value.multiplyScalar(1 - 0.86 * E); U.uCloudShade.value.multiplyScalar(1 - 0.86 * E); S.dayK = day * (1 - 0.8 * E); }
  },
  horizonIn(dir, out) {   // the sky colour at the horizon in a given direction (same maths as the shader)
    const sd = Math.max(dir.x * U.uSunDir.value.x + dir.z * U.uSunDir.value.z, 0), k = (Math.pow(sd, 5) * 0.38 + Math.pow(sd, 48) * 0.32) * (1 - U.uGrey.value * 0.75);
    out.copy(U.uHorizon.value); out.r += U.uSunCol.value.r * k; out.g += U.uSunCol.value.g * k; out.b += U.uSunCol.value.b * k; return out;
  },
};

/* ════════════════════ OCEAN ════════════════════ */
function normalMapTex(size) {   // a tileable ripple normal map, made once
  const N = size, hgt = new Float32Array(N * N), per = (x, z, p) => { const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz), w = (a) => ((a % p) + p) % p; const a = h2(w(ix), w(iz)), b = h2(w(ix + 1), w(iz)), c = h2(w(ix), w(iz + 1)), d = h2(w(ix + 1), w(iz + 1)); return a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz; };
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { let s = 0, a = 1, n = 0; for (let o = 0; o < 5; o++) { const p = 4 << o; s += a * per(x / N * p, z / N * p, p); n += a; a *= 0.5; } hgt[z * N + x] = s / n; }
  const cv = document.createElement('canvas'); cv.width = cv.height = N; const g = cv.getContext('2d'), img = g.createImageData(N, N);
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
    const L = hgt[z * N + ((x - 1 + N) % N)], Rr = hgt[z * N + ((x + 1) % N)], D = hgt[((z - 1 + N) % N) * N + x], Uu = hgt[((z + 1) % N) * N + x];
    let nx = (L - Rr) * 9, nz = (D - Uu) * 9, ny = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (z * N + x) * 4; img.data[i] = (nx * 0.5 + 0.5) * 255; img.data[i + 1] = (nz * 0.5 + 0.5) * 255; img.data[i + 2] = ny * 255; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.generateMipmaps = true; return t;
}
function axisSamples(a0, a1, dense0, dense1, step, growth) {   // dense spacing inside [dense0, dense1], growing outside
  const out = []; let x = Math.max(a0, dense0); while (x <= Math.min(a1, dense1)) { out.push(x); x += step; }
  let s = step; x = out[out.length - 1]; while (x < a1) { s *= growth; x = Math.min(a1, x + s); out.push(x); }
  s = step; x = out[0]; const pre = []; while (x > a0) { s *= growth; x = Math.max(a0, x - s); pre.push(x); }
  return pre.reverse().concat(out);
}
function gridGeo(xs, zs, yfn) {
  const nx = xs.length, nz = zs.length, pos = new Float32Array(nx * nz * 3), idx = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = (j * nx + i) * 3; pos[k] = xs[i]; pos[k + 1] = yfn ? yfn(xs[i], zs[j]) : 0; pos[k + 2] = zs[j]; }
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(nx * nz > 65000 ? new THREE.Uint32BufferAttribute(idx, 1) : new THREE.Uint16BufferAttribute(idx, 1)); return g;
}
const ISLE = { x: -160, z: 45, r: 12 };
const Ocean = {
  mesh: null,
  build() {
    const SX = C.SEA_X2, ul = ULTRA();
    // a sheet of water that travels with the camera: fine close by, coarser with distance, so the waves are just as good far out at sea
    const st = this.step = ul ? 2.0 : MOBILE ? 3.2 : 2.6, hw = ul ? 130 : MOBILE ? 84 : 105, ax = axisSamples(-2700, 2700, -hw, hw, st, 1.115), geo = gridGeo(ax, ax), gp = geo.attributes.position, sp = new Float32Array(gp.count), n = ax.length;
    const gap = (i) => Math.max(i ? ax[i] - ax[i - 1] : 0, i < n - 1 ? ax[i + 1] - ax[i] : 0); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) sp[j * n + i] = Math.max(gap(i), gap(j)); geo.setAttribute('aGap', new THREE.BufferAttribute(sp, 1)); geo.computeBoundingSphere();
    U.uOc = { value: new THREE.Vector2(0, 0) }; U.uQuay = { value: new THREE.Vector4(-275, 2, 47, 64) };   // Marigold Quay: centre and half sizes; no waves run under it
    U.uSea = window.TownWind ? TownWind.U.uSea : { value: 1 }; U.uWV = window.TownWind ? TownWind.U.uWV : { value: { x: 0.4, y: 0.1 } };
    { const px = new Uint8Array([255, 255, 255, 255]), dt = new THREE.DataTexture(px, 1, 1, THREE.RGBAFormat); dt.needsUpdate = true; U.uDepth = { value: dt }; U.uDR = { value: new THREE.Vector4(0, 0, 1, 1) }; }
    U.uNormal = { value: normalMapTex(256) }; U.uShore = { value: SX }; U.uIsle = { value: new THREE.Vector3(ISLE.x, ISLE.z, ISLE.r) };
    U.uDeep = { value: new THREE.Color(0x0b3554) }; U.uShallow = { value: new THREE.Color(0x1fa3b0) }; U.uSand = { value: new THREE.Color(0xd8c48e) };
    U.uOFogCol = { value: new THREE.Color() }; U.uOFog = { value: new THREE.Vector2(160, 1500) };
    const mat = new THREE.ShaderMaterial({
      uniforms: U, fog: false, extensions: { fragDepth: true, derivatives: true },
      vertexShader: GL_LOGV_P + `
        uniform float uTime; uniform float uShore; uniform float uSea; uniform vec2 uOc; uniform sampler2D uDepth; uniform vec4 uDR; uniform vec4 uQuay; attribute float aGap;
        varying vec3 vW; varying vec3 vN; varying float vCrest; varying float vShoreD;
        vec3 gw(vec2 p, vec2 dir, float amp, float wl, float spd, float q, inout vec3 T, inout vec3 B){
          float k = 6.2831853 / wl; vec2 d = normalize(dir); float f = k * (dot(d, p) - spd * uTime); float a = amp;
          T += vec3(-d.x*d.x*q*a*k*sin(f), d.x*a*k*cos(f), -d.x*d.y*q*a*k*sin(f));
          B += vec3(-d.x*d.y*q*a*k*sin(f), d.y*a*k*cos(f), -d.y*d.y*q*a*k*sin(f));
          return vec3(q*a*d.x*cos(f), a*sin(f), q*a*d.y*cos(f));
        }
        void main(){
          vec3 p = position; p.xz += uOc; p.x = min(p.x, uShore + 6.0); float sd = uShore - p.x;
          vec2 duv = (p.xz - uDR.xy) / uDR.zw; if (duv.x > 0.0 && duv.x < 1.0 && duv.y > 0.0 && duv.y < 1.0) { float dm = texture2D(uDepth, duv).r; if (dm < 0.995) sd = min(sd, dm * dm * 160.0); }
          vShoreD = sd; float k = smoothstep(0.0, 70.0, sd) * (0.55 + 0.45 * smoothstep(80.0, 600.0, sd)) * uSea; float qk; { vec2 qd = max(abs(p.xz - uQuay.xy) - uQuay.zw, 0.0); qk = smoothstep(1.0, 40.0, length(qd)); k *= qk * 0.94 + 0.06; }
          vec3 T = vec3(1.0, 0.0, 0.0), B = vec3(0.0, 0.0, 1.0), off = vec3(0.0);
          off += gw(p.xz, vec2(1.0, 0.25), 0.42*k*smoothstep(23.0, 10.1, aGap), 46.0, 7.0, 0.55, T, B);
          off += gw(p.xz, vec2(0.75, -0.65), 0.24*k*smoothstep(13.5, 5.9, aGap), 27.0, 5.2, 0.5, T, B);
          off += gw(p.xz, vec2(0.5, 0.9), 0.14*k*smoothstep(7.5, 3.3, aGap), 15.0, 3.9, 0.45, T, B);
          off += gw(p.xz, vec2(1.0, 0.55), 0.07*k*smoothstep(4.2, 1.9, aGap), 8.5, 2.9, 0.4, T, B);
          p += off; p.y -= 0.55 * (1.0 - qk); vCrest = clamp(off.y / (0.6 * max(k, 0.05)), 0.0, 1.0);
          vN = normalize(cross(B, T));
          vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
          ` + GL_LOGV + `
        }`,
      fragmentShader: GL_LOGF_P + GL_NOISE + GL_SKY_U + GL_SKY_F + `
        uniform sampler2D uNormal; uniform sampler2D uDepth; uniform vec4 uDR; uniform vec4 uQuay; uniform vec3 uDeep; uniform vec3 uShallow; uniform vec3 uSand; uniform vec3 uIsle; uniform vec3 uOFogCol; uniform vec2 uOFog; uniform float uSea; uniform vec2 uWV;
        varying vec3 vW; varying vec3 vN; varying float vCrest; varying float vShoreD;
        void main(){
          ` + GL_LOGF + `
          if (abs(vW.x - uQuay.x) < uQuay.z - 0.7 && abs(vW.z - uQuay.y) < uQuay.w - 0.7) discard;
          vec3 toC = cameraPosition - vW; float dist = length(toC); vec3 V = toC / dist;
          vec2 uv = vW.xz;
          vec3 n1 = texture2D(uNormal, uv / 31.0 + uTime * vec2(0.012, 0.004)).xyz * 2.0 - 1.0;
          vec3 n2 = texture2D(uNormal, uv / 11.0 + uTime * vec2(-0.016, 0.013)).xyz * 2.0 - 1.0;
          vec3 n3 = texture2D(uNormal, uv / 140.0 + uTime * vec2(0.003, -0.006)).xyz * 2.0 - 1.0;
          float det = mix(1.0, 0.12, smoothstep(50.0, 700.0, dist));
          vec2 dn = (n1.xy * 0.55 + n2.xy * 0.4) * det + n3.xy * 0.45 * mix(1.0, 0.3, smoothstep(300.0, 1800.0, dist));
          vec3 N = normalize(vN + vec3(dn.x, 0.0, dn.y) * 0.42);
          float ndv = max(dot(N, V), 0.0);
          float fres = 0.02 + 0.98 * pow(1.0 - ndv, 5.0);
          vec3 Rf = reflect(-V, N); Rf.y = abs(Rf.y) + 0.02; Rf = normalize(Rf);
          vec3 refl = tw_sky(Rf);
          if (Rf.y > 0.0) { vec2 cp = vW.xz + Rf.xz * (1500.0 / max(Rf.y, 0.05)); float cd = tw_cloudDens(cp, 3); refl = mix(refl, mix(uCloudShade, uCloudLit, 0.7), cd * 0.8 * smoothstep(0.0, 0.2, Rf.y)); }
          float dk = smoothstep(0.0, 75.0, vShoreD);
          vec3 body = mix(uShallow, uDeep, dk);
          float iD = length(vW.xz - uIsle.xy) - uIsle.z;
          body = mix(mix(uSand * 0.9, uShallow * 1.15, smoothstep(0.0, 9.0, vShoreD)), body, smoothstep(0.0, 14.0, vShoreD));
          body = mix(uShallow * 1.2, body, smoothstep(0.0, 10.0, iD));
          vec2 lq = (vW.xz - uDR.xy) / uDR.zw; vec4 lg = vec4(0.0); if (lq.x > 0.0 && lq.x < 1.0 && lq.y > 0.0 && lq.y < 1.0) lg = texture2D(uDepth, lq);
          { float hd = texture2D(uNormal, uv / 31.0 + 0.3).x * 0.6 + texture2D(uNormal, uv / 11.0).y * 0.4, reef = smoothstep(0.52, 0.66, hd) * smoothstep(6.0, 16.0, vShoreD);   // a bright lagoon over white sand, with darker coral heads
            vec3 la = mix(vec3(0.42, 0.93, 0.86), vec3(0.05, 0.62, 0.70), smoothstep(1.0, 17.0, vShoreD)); la = mix(la, vec3(0.03, 0.33, 0.40), reef * 0.55); la = mix(uSand * 1.05, la, smoothstep(0.0, 2.6, vShoreD)); body = mix(body, la * 1.12, lg.g); }
          float amb = 0.18 + 0.82 * max(dot(vec3(0.0, 1.0, 0.0), uLightDir), 0.0) * (1.0 - uNight * 0.85);
          vec3 lightC = mix(uHorizon, vec3(1.0), 0.5) * amb;
          float sss = pow(max(dot(V, -uLightDir) * 0.5 + 0.5, 0.0), 3.0) * vCrest * 0.45;
          vec3 col = body * lightC + uShallow * sss * uSunVis;
          col = mix(col, refl, fres * (0.75 + 0.25 * det));
          float s = max(dot(Rf, uLightDir), 0.0);
          vec3 lc = mix(vec3(0.75, 0.82, 1.0) * 0.35, uSunCol, smoothstep(-0.06, 0.04, uSunDir.y));
          float vis = max(uSunVis, uNight * 0.6 * (1.0 - uCover));
          col += lc * (pow(s, 1400.0) * 9.0 + pow(s, 160.0) * 0.9 + pow(s, 24.0) * 0.08) * vis;
          // foam: rolling white lines on the beach, round the island, and on the tallest crests out at sea
          float tn = texture2D(uNormal, uv / 6.0 + uTime * 0.02).z;
          float band = sin(vShoreD * 1.35 - uTime * 1.6 + tn * 3.0) * 0.5 + 0.5;
          float foam = smoothstep(5.5, 0.4, vShoreD) * smoothstep(0.62, 0.95, band + n2.x * 0.35);
          foam += smoothstep(1.3, 0.0, vShoreD) * 0.85;
          float ib = sin(iD * 1.6 - uTime * 1.9 + tn * 3.0) * 0.5 + 0.5;
          foam += smoothstep(3.5, 0.2, iD) * smoothstep(0.55, 0.95, ib) + smoothstep(0.9, 0.0, iD) * 0.8;
          // broken flecks of white on the tallest crests: two drifting noises multiplied, so they never read as a sheet
          float wc = texture2D(uNormal, uv / 7.0 + uTime * vec2(0.021, 0.008)).x * texture2D(uNormal, uv / 2.7 - uTime * vec2(0.013, 0.017)).y;
          float gale = smoothstep(0.75, 1.9, uSea);
          foam += smoothstep(0.93 - 0.33 * gale, 1.0, vCrest) * smoothstep(0.34 - 0.05 * gale, 0.5 - 0.09 * gale, wc) * (0.35 + 0.65 * gale) * max(det, 0.55 * gale);
          foam += gale * smoothstep(0.62, 0.86, texture2D(uNormal, vec2(dot(uv, normalize(uWV + 1e-4)) / 46.0, dot(uv, normalize(vec2(-uWV.y, uWV.x) + 1e-4)) / 7.0) + uTime * 0.004).x) * 0.16 * det;   // streaks of blown foam lying along a gale
          // cat's paws: darker, ruffled patches racing along under the gusts
          float paw = texture2D(uNormal, uv / 210.0 - uWV * uTime * 0.012).x; col *= 1.0 - 0.16 * smoothstep(0.52, 0.72, paw) * smoothstep(0.2, 1.0, length(uWV)) * smoothstep(900.0, 200.0, dist);
          foam = clamp(foam, 0.0, 1.0);
          col = mix(col, vec3(0.96, 0.98, 1.0) * mix(lightC, vec3(amb), 0.72) * 1.05, foam * 0.92);
          if (lg.b > 0.01 && uNight > 0.2) { float pk = texture2D(uNormal, uv / 1.3 + uTime * 0.03).x * texture2D(uNormal, uv / 0.7 - uTime * 0.02).y; col += vec3(0.05, 0.62, 1.0) * uNight * lg.b * (0.35 + 1.3 * smoothstep(0.16, 0.42, pk)) * (smoothstep(0.30, 0.52, pk) * 0.3 + foam * 0.55 + smoothstep(0.6, 1.0, band) * smoothstep(9.0, 1.0, vShoreD) * 0.3); }   // plankton that glows where the waves break
          col += uFlash * 0.35;
          // haze toward the horizon, coloured like the sky in that direction
          float fk = smoothstep(uOFog.x, uOFog.y, dist);
          vec3 hd = normalize(vec3(-V.x, 0.0, -V.z));
          col = mix(col, mix(uOFogCol, tw_sky(vec3(hd.x, 0.02, hd.z)), 0.55), fk);
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 40; C.scene.add(this.mesh);   // after the land: water hidden by quays, hulls and floors costs nothing
    // retire the old flat sea and foam strip (their positions and the swimming logic stay exactly as they were)
    C.castle.town.traverse((o) => {
      if (!o.isMesh || !o.geometry || !o.geometry.parameters) return; const p = o.geometry.parameters;
      if (o.material && o.material.isMeshPhongMaterial && o.material.vertexColors && p.width && p.width > 60 && o.position.x < -100) o.material.visible = false;
      if (o.material && o.material.isMeshBasicMaterial && p.width === 1.4 && o.position.x < -100) o.material.visible = false;
      if (o.material && o.material.isMeshLambertMaterial && p.width === 9 && p.height > 200 && o.position.x < -100) o.material.visible = false;   // the old sand strip: replaced below
    });
  },
};

/* ════════════════════ GROUND, ROADS, BEACH ════════════════════ */
function patchGround(mat, opts) {   // macro colour variation, cloud shadows, rain darkening, and no grass under the sea
  if (mat.userData.twPatched) return; mat.userData.twPatched = true;
  const oct = ULTRA() ? 4 : 3;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uSunDir: U.uSunDir, uLightDir: U.uLightDir, uCover: U.uCover, uWind: U.uWind, uSunVis: U.uSunVis, uWet: U.uWet, uTime: U.uTime });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTwW;').replace('#include <fog_vertex>', '#include <fog_vertex>\n vTwW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#ifdef USE_INSTANCING\n vTwW = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTwW; uniform vec3 uSunDir; uniform vec3 uLightDir; uniform float uCover; uniform vec2 uWind; uniform float uSunVis; uniform float uWet; uniform float uTime;\n' + GL_NOISE + `
      float tw_cd(vec2 p){ float n = tw_fbm(p * 0.00055 + uWind, ${oct}); return smoothstep(1.0 - uCover, 1.0 - uCover + 0.32, n + 0.12 * uCover); }`)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + (opts.under ? ' if (vTwW.x < ' + (C.SEA_X2 - 0.4).toFixed(2) + ') discard;\n' : '') + (opts.macro ? `
        { float mv = tw_fbm(vTwW.xz * 0.018, 4); float mv2 = tw_n(vTwW.xz * 0.11);
          vec3 tint = mix(vec3(0.66, 0.74, 0.56), vec3(0.92, 0.9, 0.68), mv); tint = mix(tint, tint * vec3(0.92, 1.0, 0.9), mv2 * 0.5);
          diffuseColor.rgb *= tint; }` : '') + `
        diffuseColor.rgb *= 1.0 - uWet * ${opts.road ? '0.32' : '0.18'};`)
      .replace('#include <fog_fragment>', `
        { vec2 cp = vTwW.xz + uLightDir.xz / max(uLightDir.y, 0.25) * (1500.0 - vTwW.y);
          float cs = tw_cd(cp); gl_FragColor.rgb *= 1.0 - cs * 0.42 * uSunVis; }
        #include <fog_fragment>`);
  };
  mat.needsUpdate = true;
}
function sandTex() {
  const [cv, g] = C.mkCanvas(256, 256); g.fillStyle = '#d6bd86'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) { const s = Math.random(); g.fillStyle = s < 0.4 ? 'rgba(255,248,225,.35)' : s < 0.8 ? 'rgba(186,160,110,.28)' : 'rgba(140,120,90,.3)'; g.fillRect(Math.random() * 256, Math.random() * 256, 1 + Math.random(), 1 + Math.random()); }
  g.strokeStyle = 'rgba(170,140,95,.18)'; g.lineWidth = 2; for (let y = 6; y < 256; y += 14) { g.beginPath(); for (let x = 0; x <= 256; x += 8) g.lineTo(x, y + Math.sin(x * 0.07 + y) * 3); g.stroke(); }
  const t = C.canvasTex(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
const Ground = {
  build() {
    const T = C.castle.town;
    T.traverse((o) => {
      if (!o.isMesh || !o.material || Array.isArray(o.material)) return; const p = o.geometry && o.geometry.parameters, m = o.material;
      if (p && p.width === 900 && p.height === 900) patchGround(m, { under: true, macro: true });
      else if (m.isMeshLambertMaterial && m.map && m.map.image && C.asphaltTex && m.map.image === C.asphaltTex.image) patchGround(m, { road: true });
      else if (m.isMeshLambertMaterial && m.map && m.map.image && C.grassTex && m.map.image === C.grassTex.image) patchGround(m, { macro: true });
    });
    // a long beach running up and down the coast, wet and dark where the waves reach
    const SX = C.SEA_X2, g = new THREE.PlaneGeometry(9.4, 3000, 10, 1); g.rotateX(-Math.PI / 2); const pos = g.attributes.position, col = new Float32Array(pos.count * 3), uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) + 4.7, wet = smooth(2.6, 0, x); const c = lerp(1, 0.72, wet); col[i * 3] = c; col[i * 3 + 1] = c * lerp(1, 0.97, wet); col[i * 3 + 2] = c * lerp(1, 0.93, wet); uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 1300); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const sm = new THREE.MeshLambertMaterial({ map: sandTex(), vertexColors: true }); patchGround(sm, {});
    const sand = new THREE.Mesh(g, sm); sand.position.set(SX + 4.7 - 0.25, 0.021, -55); sand.receiveShadow = true; T.add(sand);
  },
};

/* ════════════════════ HILLS, FORESTS, MOUNTAINS, A FAR-OFF CITY ════════════════════ */
const BOX = { cx: 0, cz: -55, hx: 196, hz: 162 };
const CITY = { x: 60, z: -900, r: 230 };
function townDist(x, z) { const dx = Math.abs(x - BOX.cx) - BOX.hx, dz = Math.abs(z - BOX.cz) - BOX.hz; return Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0); }
function terrainH(x, z) {
  const d = townDist(x, z); if (d < 4) return -0.6;
  const coast = smooth(C.SEA_X2 + 6, C.SEA_X2 + 70, x);
  const hills = smooth(4, 140, d) * (8 + 34 * fbm(x / 170 + 3.1, z / 170 - 1.7, 4));
  const mt = smooth(170, 520, d) * (40 + 330 * ridge(x / 420 + 7.3, z / 420 + 2.9, 5)) * (0.55 + 0.45 * fbm(x / 900, z / 900, 2));
  const cm = Math.exp(-((x - CITY.x) ** 2 + (z - CITY.z) ** 2) / (CITY.r * CITY.r));
  let h = (hills + mt * (1 - cm * 0.97)) * coast - 0.6 * (1 - smooth(4, 14, d));
  if (window.TownLand && TownLand.shape && TownLand.active()) h = TownLand.shape(x, z, h);   // rivers, the lake and the big hills
  if (window.TownRail && TownRail.flat) h = TownRail.flat(x, z, h);   // the railway cuts its way through the hills
  if (window.TownMetro && TownMetro.flat && TownMetro.active()) h = TownMetro.flat(x, z, h);   // Metro City sits on a flat site
  for (const p of (window.TOWN_SITES || [])) if (p.active()) h = p.flat(x, z, h);   // new districts flatten their own ground
  return h;
}
function siteGrass(x, z) { let k = 0; for (const p of (window.TOWN_SITES || [])) if (p.grass && p.active()) k = Math.max(k, p.grass(x, z)); return k; }   // banks a district cut into, kept green
function siteNear(x, z, r) { for (const p of (window.TOWN_SITES || [])) if (p.active() && p.near(x, z, r)) return true; return false;
}
const Land = {
  build() {
    const ul = ULTRA(), SX = C.SEA_X2;
    let xs = axisSamples(SX + 3, 2300, -260, 260, ul ? 6 : 10, ul ? 1.09 : 1.13); if (window.TownLand && TownLand.extraX && TownLand.active()) xs = xs.concat(TownLand.extraX()).sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 0.4); let zs = axisSamples(-2300, 2300, -290, 190, ul ? 6 : 10, ul ? 1.09 : 1.13);
    if (window.TownLand && TownLand.extraZ && TownLand.active()) zs = zs.concat(TownLand.extraZ()).sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 0.4);
    if (window.TownMetro && TownMetro.extraZ && TownMetro.active()) zs = zs.concat(TownMetro.extraZ()).sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 0.4);
    if (window.TownRail && TownRail.extraZ) { zs = zs.concat(TownRail.extraZ).sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 0.4); }   // a crisp rock face round the tunnel mouth
    for (const p of (window.TOWN_SITES || [])) if (p.active() && p.extraZ) { const old = zs; zs = zs.concat(p.extraZ().filter((v) => !old.some((q) => Math.abs(q - v) < 3))).sort((a, b) => a - b); }
    const geo = gridGeo(xs, zs, terrainH); geo.computeVertexNormals(); geo.computeBoundingSphere();
    const pos = geo.attributes.position, nor = geo.attributes.normal, col = new Float32Array(pos.count * 3), c = new THREE.Color();
    const grass = new THREE.Color(0x6fa95a), grass2 = new THREE.Color(0x86b55a), dry = new THREE.Color(0xa7a160), forest = new THREE.Color(0x355f2e), rock = new THREE.Color(0x7d776c), rock2 = new THREE.Color(0x5e5a55), snow = new THREE.Color(0xf3f6fb);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), ny = nor.getY(i), n = fbm(x / 60, z / 60, 3), f = fbm(x / 230 + 9, z / 230, 3);
      c.copy(grass).lerp(grass2, n); c.lerp(dry, smooth(40, 140, y) * 0.5 * fbm(x / 120, z / 120, 2)); c.lerp(forest, smooth(0.5, 0.62, f) * smooth(6, 20, y) * (1 - smooth(150, 220, y)));
      const steep = smooth(0.82, 0.62, ny) * (1 - siteGrass(x, z)); c.lerp(rock, Math.max(steep, smooth(150, 240, y + n * 40))); c.lerp(rock2, steep * 0.4 * n);
      c.lerp(snow, smooth(205, 260, y + n * 50 - (1 - ny) * 60));
      for (const p of (window.TOWN_SITES || [])) if (p.tint && p.active()) p.tint(x, z, c);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true }); patchGround(mat, {});
    const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.receiveShadow = true; C.scene.add(m); this.mesh = m;
    this.forests(); this.turbines(); this.city();
  },
  // the wooded hills: full trees at the edge of town, pictures of trees beyond
  forestsLeafy(pines, rounds, c) {
    const near = [], bins = new Map(), pos = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); let i = 0;
    const put = (t, conifer) => { t.m.decompose(pos, q, s); i++; const o = { k: conifer ? (i % 3 ? 'pine' : 'fir') : TownLook.BROAD[i % 5], x: pos.x, y: pos.y, z: pos.z, h: (conifer ? 9.2 : 7.4) * s.y, w: conifer ? 1.15 : 1, ry: i * 1.7, c: conifer ? new THREE.Color().copy(t.c).multiplyScalar(1.05) : null }; if (townDist(pos.x, pos.z) < 55) { near.push(o); return; } const b = Math.floor((Math.atan2(pos.z - BOX.cz, pos.x - BOX.cx) + Math.PI) / (Math.PI * 2) * 10) % 10; if (!bins.has(b)) bins.set(b, []); o.c = o.c || new THREE.Color().setHSL(0.21 + (i % 17) / 17 * 0.08, 0.42, 0.22 + (i % 13) / 13 * 0.08); bins.get(b).push(o); };
    pines.forEach((t) => put(t, true)); rounds.forEach((t) => put(t, false));
    const g = new THREE.Group(); C.scene.add(g); (this.forest = this.forest || []).push(g); TownLook.F.plant(near, g, { cell: 110, noShadow: true }); bins.forEach((l) => TownLook.F.far3(l, g));
  },
  forests() {
    seed = 4242; const ul = ULTRA(), leafy = window.TownLook && TownLook.on, N = leafy ? (MOBILE ? 2600 : 5200) : ul ? 4200 : 1600, NR = leafy ? (MOBILE ? 1100 : 2200) : ul ? 1400 : 600;
    const seg = ul ? 7 : 6;
    const pine = mergeParts([[new THREE.CylinderGeometry(0.25, 0.35, 2.2, 4, 1, true), 0x5a4030, 0, 1.1, 0], [new THREE.ConeGeometry(2.2, 4.4, seg, 1, true), 0xffffff, 0, 3.6, 0], [new THREE.ConeGeometry(1.7, 3.6, seg, 1, true), 0xf2f2f2, 0, 5.6, 0], [new THREE.ConeGeometry(1.1, 2.8, seg, 1, true), 0xe6e6e6, 0, 7.4, 0]]);
    const round = mergeParts([[new THREE.CylinderGeometry(0.25, 0.35, 2.6, 4, 1, true), 0x5a4030, 0, 1.3, 0], [new THREE.IcosahedronGeometry(2.4, ul ? 1 : 0), 0xffffff, 0, 4.4, 0], [new THREE.IcosahedronGeometry(1.7, 0), 0xeeeeee, 1.2, 3.8, 0.6], [new THREE.IcosahedronGeometry(1.8, 0), 0xf4f4f4, -1.0, 4.0, -0.7]]);
    // collect first, then split into sectors so the trees behind the camera are skipped
    const pines = [], rounds = [], M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
    const pi = { setMatrixAt: (i, m) => { pines[i] = { m: m.clone() }; }, setColorAt: (i, cc) => { pines[i].c = cc.clone(); } }, ri = { setMatrixAt: (i, m) => { rounds[i] = { m: m.clone() }; }, setColorAt: (i, cc) => { rounds[i].c = cc.clone(); } };
    let np = 0, nr = 0, guard = 0;
    while ((np < N || nr < NR) && guard++ < (leafy ? 60000 : 90000)) {
      const a = R() * Math.PI * 2, dd = 8 + Math.pow(R(), 1.7) * 900, x = BOX.cx + Math.cos(a) * (BOX.hx + dd), z = BOX.cz + Math.sin(a) * (BOX.hz + dd);
      if (x < C.SEA_X2 + 14) continue; const d = townDist(x, z); if (d < 8) continue; if (window.TownRail && TownRail.near(x, z, 9)) continue; if (window.TownMetro && TownMetro.near && TownMetro.active() && TownMetro.near(x, z, 8)) continue; if (window.TownLand && TownLand.near && TownLand.active() && TownLand.near(x, z, 4)) continue; if (siteNear(x, z, 6)) continue;
      const y = terrainH(x, z), f = fbm(x / 230 + 9, z / 230, 3); if (y < 0.5 || y > 175) continue;
      const dens = smooth(0.42, 0.6, f) + (d < 60 ? 0.1 : 0); if (R() > dens) continue;
      const sl = Math.abs(terrainH(x + 3, z) - y) + Math.abs(terrainH(x, z + 3) - y); if (sl > 4.5) continue;
      const sc = RR(0.75, 1.5) * (1 + smooth(60, 600, d) * 0.6);
      M.compose(p.set(x, y - 0.3, z), q.setFromEuler(e.set(RR(-0.05, 0.05), R() * 6.28, RR(-0.05, 0.05))), s.set(sc, sc * RR(0.9, 1.25), sc));
      if (y < (leafy ? 110 : 70) && nr < NR && R() < (leafy ? 0.5 : 0.35)) { ri.setMatrixAt(nr, M); ri.setColorAt(nr, c.setHSL(RR(0.2, 0.3), RR(0.35, 0.55), RR(0.28, 0.4))); nr++; }
      else if (np < N) { pi.setMatrixAt(np, M); pi.setColorAt(np, c.setHSL(RR(0.28, 0.36), RR(0.3, 0.5), RR(0.17, 0.27))); np++; }
    }
    if (window.TownLook && TownLook.on && TownLook.F.build()) { this.forestsLeafy(pines, rounds); return; }
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true }), SECT = 10, tp = new THREE.Vector3(), inv = new THREE.Matrix4();
    [[pines, pine], [rounds, round]].forEach(([list, geo]) => {
      const bins = Array.from({ length: SECT }, () => []);
      list.forEach((t) => { tp.setFromMatrixPosition(t.m); const a = Math.atan2(tp.z - BOX.cz, tp.x - BOX.cx); bins[Math.floor(((a + Math.PI) / (Math.PI * 2)) * SECT) % SECT].push(t); });
      bins.forEach((b) => {
        if (!b.length) return; const ctr = new THREE.Vector3(); b.forEach((t) => ctr.add(tp.setFromMatrixPosition(t.m))); ctr.divideScalar(b.length);
        let rad = 0; b.forEach((t) => { rad = Math.max(rad, tp.setFromMatrixPosition(t.m).distanceTo(ctr)); });
        const g = geo.clone(); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), rad + 20);
        const im = new THREE.InstancedMesh(g, mat, b.length); im.position.copy(ctr); inv.makeTranslation(-ctr.x, -ctr.y, -ctr.z);
        b.forEach((t, i) => { im.setMatrixAt(i, M.multiplyMatrices(inv, t.m)); im.setColorAt(i, t.c); });
        im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.frustumCulled = true; C.scene.add(im); (this.forest = this.forest || []).push(im);
      });
    });
  },
  turbines() {
    seed = 777; const spots = []; let guard = 0;
    while (spots.length < 9 && guard++ < 4000) { const x = RR(120, 600), z = RR(-700, 350); const d = townDist(x, z); if (d < 70 || d > 330) continue; if (window.TownRail && TownRail.near(x, z, 45)) continue; if (window.TownMetro && TownMetro.near && TownMetro.active() && TownMetro.near(x, z, 70)) continue; if (window.TownLand && TownLand.near && TownLand.active() && TownLand.near(x, z, 45)) continue; if (siteNear(x, z, 50)) continue; const y = terrainH(x, z); if (y < 20 || y > 140) continue; if (spots.some((s) => Math.hypot(s[0] - x, s[2] - z) < 60)) continue; spots.push([x, y, z]); }
    const parts = []; spots.forEach(([x, y, z]) => { parts.push([new THREE.CylinderGeometry(0.9, 1.8, 52, 10), 0xf2f2f2, x, y + 26, z], [new THREE.BoxGeometry(2.4, 2.4, 6), 0xeeeeee, x, y + 52.5, z]); });
    const tw = new THREE.Mesh(mergeParts(parts), new THREE.MeshLambertMaterial({ vertexColors: true })); C.scene.add(tw);
    const bl = () => { const b = new THREE.BoxGeometry(0.5, 23, 1.5); b.translate(0, 11.8, 0); return b; };
    const fix = mergeParts([[bl(), 0xf7f7f7, 0, 0, 0], [bl(), 0xf7f7f7, 0, 0, 0, 0, 0, Math.PI * 2 / 3], [bl(), 0xf7f7f7, 0, 0, 0, 0, 0, -Math.PI * 2 / 3], [new THREE.SphereGeometry(1.2, 10, 8), 0xdddddd, 0, 0, 0]]);
    const im = new THREE.InstancedMesh(fix, new THREE.MeshLambertMaterial({ vertexColors: true }), spots.length); im.frustumCulled = false; C.scene.add(im);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), yaw = spots.map((sp) => Math.atan2(-sp[0], -55 - sp[2]) + 0.3), ph = spots.map(() => R() * 6);
    S.tickers.push((dt, t) => { spots.forEach((sp, i) => { M.compose(p.set(sp[0] + Math.sin(yaw[i]) * 3.2, sp[1] + 52.5, sp[2] + Math.cos(yaw[i]) * 3.2), q.setFromEuler(e.set(0, yaw[i], t * 1.3 + ph[i], 'YXZ')), s); im.setMatrixAt(i, M); }); im.instanceMatrix.needsUpdate = true; });
    // a red light on top of each, blinking at night
    this.tLights = spots.map((sp) => [sp[0], sp[1] + 54.2, sp[2]]);
  },
  city() {
    if (window.TownMetro && TownMetro.active && TownMetro.active()) return;   // Metro City stands here now: no far-off box skyline
    seed = 9001; const ul = ULTRA(), N = ul ? 120 : 70, pos = [], M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    const geo = new THREE.BoxGeometry(1, 1, 1); geo.translate(0, 0.5, 0);
    U.uCity = { value: 0 };
    const mat = new THREE.ShaderMaterial({
      uniforms: Object.assign({ uCityN: U.uNight, uCityFog: { value: new THREE.Color() }, uCityHz: U.uHorizon, uCitySun: U.uLightDir }, {}), extensions: { fragDepth: true }, fog: false,
      vertexShader: GL_LOGV_P + `varying vec3 vW; varying vec3 vNl; varying vec3 vS; void main(){ vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vNl = normalize(mat3(modelMatrix * instanceMatrix) * normal);
        vS = vec3(instanceMatrix[0][0], instanceMatrix[1][1], instanceMatrix[2][2]); gl_Position = projectionMatrix * viewMatrix * w; ` + GL_LOGV + `}`,
      fragmentShader: GL_LOGF_P + `uniform float uCityN; uniform vec3 uCityFog; uniform vec3 uCityHz; uniform vec3 uCitySun; varying vec3 vW; varying vec3 vNl; varying vec3 vS;
        float hh(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
        void main(){ ` + GL_LOGF + `
          float side = abs(vNl.y) < 0.5 ? 1.0 : 0.0;
          vec2 g = vec2(abs(vNl.x) > 0.5 ? vW.z : vW.x, vW.y);
          vec2 cell = floor(g / vec2(3.2, 3.6)); vec2 f = fract(g / vec2(3.2, 3.6));
          float win = step(0.18, f.x) * step(f.x, 0.82) * step(0.25, f.y) * step(f.y, 0.85) * side;
          float lit = step(0.55, hh(cell + floor(vW.xz / 40.0)));
          float dif = 0.55 + 0.45 * max(dot(vNl, normalize(uCitySun)), 0.0);
          vec3 base = mix(vec3(0.55, 0.6, 0.68), vec3(0.72, 0.74, 0.78), hh(floor(vW.xz / 30.0))) * dif * (1.0 - uCityN * 0.85);
          vec3 glass = mix(uCityHz * 0.9, vec3(0.2, 0.26, 0.34), 0.35) * dif * (1.0 - uCityN * 0.8);
          vec3 col = mix(base, glass, win * 0.85);
          col += win * lit * uCityN * vec3(1.0, 0.82, 0.5) * 1.3;
          float dist = length(cameraPosition - vW);
          col = mix(col, uCityFog, smoothstep(120.0, 1500.0, dist) * mix(0.9, 0.6, uCityN));
          gl_FragColor = vec4(col, 1.0); }`,
    });
    const im = new THREE.InstancedMesh(geo, mat, N); im.frustumCulled = false; let n = 0, guard = 0; this.cityTops = [];
    while (n < N && guard++ < 3000) {
      const a = R() * 6.28, rr = Math.sqrt(R()) * CITY.r * 0.62, x = CITY.x + Math.cos(a) * rr * 1.5, z = CITY.z + Math.sin(a) * rr * 0.7, y = terrainH(x, z);
      const core = 1 - rr / (CITY.r * 0.62), hgt = RR(25, 60) + core * core * RR(60, 230), w = RR(14, 32), dpt = RR(14, 32);
      M.compose(p.set(x, y - 1, z), q.identity(), s.set(w, hgt, dpt)); im.setMatrixAt(n++, M); if (hgt > 150) this.cityTops.push([x, y + hgt + 2, z]);
    }
    im.count = n; im.instanceMatrix.needsUpdate = true; C.scene.add(im); this.cityMat = mat;
  },
};
function mergeParts(parts) {   // [geometry, colour|null, x, y, z, rx, ry, rz, sx, sy, sz] → one vertex-coloured geometry
  const geos = []; const M = new THREE.Matrix4(), e = new THREE.Euler(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  parts.forEach((pt) => {
    let g = pt[0].index ? pt[0].toNonIndexed() : pt[0].clone(); if (!g.attributes.normal) g.computeVertexNormals();
    M.compose(p.set(pt[2] || 0, pt[3] || 0, pt[4] || 0), q.setFromEuler(e.set(pt[5] || 0, pt[6] || 0, pt[7] || 0)), s.set(pt[8] || 1, pt[9] || pt[8] || 1, pt[10] || pt[8] || 1)); g.applyMatrix4(M);
    if (pt[1] != null) { const c = new THREE.Color(pt[1]), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
    else if (!g.attributes.color) { const n = g.attributes.position.count, a = new Float32Array(n * 3).fill(1); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); }
    geos.push(g);
  });
  let n = 0; geos.forEach((g) => { n += g.attributes.position.count; });
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), Cc = new Float32Array(n * 3); let o = 0;
  geos.forEach((g) => { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); Cc.set(g.attributes.color.array, o * 3); o += g.attributes.position.count; g.dispose(); });
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('color', new THREE.BufferAttribute(Cc, 3)); out.computeBoundingSphere(); return out;
}
const vcLam = () => new THREE.MeshLambertMaterial({ vertexColors: true });
function glowTex(inner, outer) { const [cv, g] = C.mkCanvas(64, 64), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, inner || 'rgba(255,255,255,1)'); gr.addColorStop(0.25, outer || 'rgba(255,240,210,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); }
let GLOW = null;
const addSprite = (color, size, op) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: op == null ? 1 : op, fog: false })); s.scale.set(size, size, 1); return s; };
function hit(x1, z1, x2, z2) { return C.colliders.some((r) => r.fl === -1 && r.x2 > x1 && r.x1 < x2 && r.z2 > z1 && r.z1 < z2 && !(r.x2 - r.x1 > 100 || r.z2 - r.z1 > 100)); }
const solid = (x1, z1, x2, z2, soft) => C.colliders.push({ x1, x2, z1, z2, on: true, fl: -1, soft: !!soft });

/* ════════════════════ BLINKING LIGHTS (turbines, towers, the city) ════════════════════ */
const Blinks = {
  build() {
    const pts = [].concat(Land.tLights || [], Land.cityTops || []); if (!pts.length) return;
    const g = new THREE.BufferGeometry(), p = new Float32Array(pts.length * 3); pts.forEach((v, i) => p.set(v, i * 3)); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xff3b30, size: 7, map: GLOW, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, sizeAttenuation: true }));
    this.pts.frustumCulled = false; C.scene.add(this.pts);
    S.tickers.push((dt, t) => { const on = (t % 1.6) < 0.25; this.pts.material.opacity = on ? 0.35 + 0.65 * U.uNight.value : 0.05; });
  },
};

/* ════════════════════ THE SKY WHEEL (a Ferris wheel you can ride) ════════════════════ */
const WHEEL = { x: 162, z: -40, y: 22, R: 19, n: 16, spd: Math.PI * 2 / 100 };
const Wheel = {
  ang: 0, riding: null,
  build() {
    if (hit(WHEEL.x - 8, WHEEL.z - 21, WHEEL.x + 8, WHEEL.z + 21)) { console.info('[world] wheel spot taken'); return; }
    const W = WHEEL, T = C.castle.town, steel = 0xf4f1ec, dark = 0x40404a;
    // the rotating wheel: two rims, inner rings, spokes and the cross ties that carry the cabins
    const parts = [];
    [-1.5, 1.5].forEach((ox) => {
      parts.push([new THREE.TorusGeometry(W.R, 0.24, 6, 96), steel, ox, 0, 0, 0, Math.PI / 2, 0], [new THREE.TorusGeometry(W.R * 0.64, 0.16, 6, 72), steel, ox, 0, 0, 0, Math.PI / 2, 0], [new THREE.TorusGeometry(W.R * 0.3, 0.14, 6, 48), steel, ox, 0, 0, 0, Math.PI / 2, 0]);
      for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2; parts.push([new THREE.CylinderGeometry(0.07, 0.07, W.R, 4), steel, ox, Math.cos(a) * W.R / 2, Math.sin(a) * W.R / 2, a, 0, 0]); }
    });
    // the cabins hang outboard, on the town side of the wheel, from arms that reach out past the west rim: nothing between you and the view
    for (let i = 0; i < W.n; i++) { const a = i / W.n * Math.PI * 2; parts.push([new THREE.CylinderGeometry(0.13, 0.13, 5.2, 6), steel, -0.95, Math.cos(a) * W.R, Math.sin(a) * W.R, 0, 0, Math.PI / 2]); }
    for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * Math.PI * 2, r = W.R * 0.64; parts.push([new THREE.CylinderGeometry(0.07, 0.07, 3.0, 4), steel, 0, Math.cos(a) * r, Math.sin(a) * r, 0, 0, Math.PI / 2]); }
    parts.push([new THREE.CylinderGeometry(1.1, 1.1, 4.2, 16), 0xd94b6a, 0, 0, 0, 0, 0, Math.PI / 2], [new THREE.CylinderGeometry(0.5, 0.5, 5.2, 10), dark, 0, 0, 0, 0, 0, Math.PI / 2]);
    const wheel = new THREE.Mesh(mergeParts(parts), vcLam()); wheel.castShadow = true;
    const wg = new THREE.Group(); wg.position.set(W.x, W.y, W.z); wg.add(wheel); T.add(wg); this.wg = wg;
    // bulbs on the rims, chasing colours at night
    const bp = []; [-1.5, 1.5].forEach((ox) => { for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; bp.push(ox, Math.cos(a) * (W.R + 0.32), Math.sin(a) * (W.R + 0.32)); } for (let i = 0; i < 32; i++) { const a = i / 32 * Math.PI * 2; bp.push(ox * 1.02, Math.cos(a) * W.R * 0.64, Math.sin(a) * W.R * 0.64); } });
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); const bc = new Float32Array(bp.length); bg.setAttribute('color', new THREE.BufferAttribute(bc, 3));
    this.bulbs = new THREE.Points(bg, new THREE.PointsMaterial({ size: 3.2, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); this.bulbs.frustumCulled = false; wg.add(this.bulbs);
    // legs: two A-frames, braced, and the axle housing
    const lp = []; [-1, 1].forEach((sx) => { [-1, 1].forEach((sz) => { const bx = W.x + sx * 5.5, bz = W.z + sz * 13, tx = W.x + sx * 2.1, tz = W.z, len = Math.hypot(bx - tx, W.y, bz - tz); const mid = [(bx + tx) / 2, W.y / 2, (bz + tz) / 2]; const g = new THREE.CylinderGeometry(0.32, 0.5, len, 8); const dir = new THREE.Vector3(tx - bx, W.y, tz - bz).normalize(); const qq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); g.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(qq)); lp.push([g, steel, mid[0], mid[1], mid[2]]); lp.push([new THREE.BoxGeometry(1.6, 0.5, 1.6), 0x9a948a, bx, 0.25, bz]); solid(bx - 0.6, bz - 0.6, bx + 0.6, bz + 0.6, true); });
      for (let k = 1; k < 4; k++) { const y = W.y * k / 4, half = 13 * (1 - k / 4) + 0.3; lp.push([new THREE.CylinderGeometry(0.12, 0.12, half * 2, 5), steel, W.x + sx * (5.5 - 3.4 * k / 4), y, W.z, Math.PI / 2, 0, 0]); } });
    lp.push([new THREE.CylinderGeometry(0.7, 0.7, 6.2, 12), dark, W.x, W.y, W.z, 0, 0, Math.PI / 2]);
    // the boarding deck, steps, a ticket booth and a pretty sign
    lp.push([new THREE.BoxGeometry(9, 0.16, 7), 0x8a6a50, W.x, 0.08, W.z], [new THREE.BoxGeometry(2.4, 0.08, 7), 0xb08a68, W.x - 5.6, 0.04, W.z]);
    for (let i = 0; i < 9; i++) lp.push([new THREE.BoxGeometry(0.1, 1, 0.1), 0xe8e2d6, W.x + 4.4, 0.6, W.z - 3.4 + i * 0.85]);
    lp.push([new THREE.BoxGeometry(0.08, 0.08, 7), 0xe8e2d6, W.x + 4.4, 1.1, W.z]);
    lp.push([new THREE.BoxGeometry(2.4, 2.6, 2.4), 0xf6e9da, W.x - 6.5, 1.3, W.z + 6], [new THREE.BoxGeometry(2.9, 0.3, 2.9), 0xd94b6a, W.x - 6.5, 2.75, W.z + 6], [new THREE.BoxGeometry(1.4, 1, 0.08), 0x2c3e50, W.x - 7.72, 1.6, W.z + 6, 0, Math.PI / 2, 0]);
    solid(W.x - 7.8, W.z + 4.7, W.x - 5.2, W.z + 7.3, false);
    const legs = new THREE.Mesh(mergeParts(lp), vcLam()); legs.castShadow = true; legs.receiveShadow = true; T.add(legs);
    const sign = new THREE.Mesh(C.unitPlane, new THREE.MeshBasicMaterial({ map: C.signTex('🎡  The Sky Wheel', 'ride to the top of the world', 620, 190, '#7a2f4a'), side: THREE.DoubleSide }));
    sign.scale.set(5.6, 1.72, 1); sign.position.set(W.x - 8.2, 3.6, W.z - 5.4); sign.rotation.y = -Math.PI / 2; T.add(sign);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.6, 6), new THREE.MeshLambertMaterial({ color: 0x40404a })); post.position.set(W.x - 8.2, 1.3, W.z - 5.4); T.add(post);
    // the cabins: enclosed glass gondolas, a painted roof and tub, steel frame and benches inside. They always hang straight down.
    const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg || 28);
    const shell = mergeParts([[lathe([[1.36, 0], [1.3, 0.16], [1.08, 0.32], [0.62, 0.44], [0.01, 0.49]]), 0xffffff, 0, -1.46, 0],
      [lathe([[0.01, 0], [0.72, 0.04], [1.12, 0.17], [1.31, 0.4], [1.37, 0.62]]), 0xffffff, 0, -3.98, 0]]);
    const fp = [[new THREE.CylinderGeometry(0.06, 0.06, 1.0, 8), 0x8d9196, 0, -0.5, 0], [new THREE.CylinderGeometry(0.075, 0.075, 2.3, 10), 0x8d9196, 0, -0.98, 0, 0, 0, Math.PI / 2],
      [new THREE.CylinderGeometry(1.4, 1.4, 0.1, 32), 0xe2e4e6, 0, -1.48, 0], [new THREE.CylinderGeometry(1.39, 1.39, 0.1, 32), 0xe2e4e6, 0, -3.37, 0],
      [new THREE.CylinderGeometry(1.25, 1.25, 0.06, 28), 0x6e5d4b, 0, -3.72, 0], [new THREE.TorusGeometry(1.29, 0.028, 6, 40), 0xb9bdc2, 0, -2.86, 0, Math.PI / 2, 0, 0]];
    for (let k = 0; k < 10; k++) { const a = (k + 0.5) / 10 * Math.PI * 2; fp.push([new THREE.CylinderGeometry(0.035, 0.035, 1.92, 6), 0xd9dbde, Math.cos(a) * 1.355, -2.42, Math.sin(a) * 1.355]); }
    [1].forEach((sx) => { fp.push([new THREE.BoxGeometry(0.46, 0.07, 1.5), 0x8a6a4c, sx * 0.76, -3.24, 0], [new THREE.BoxGeometry(0.06, 0.5, 1.5), 0x8a6a4c, sx * 1.0, -2.96, 0], [new THREE.BoxGeometry(0.36, 0.45, 0.06), 0x6d7075, sx * 0.76, -3.47, 0.62], [new THREE.BoxGeometry(0.36, 0.45, 0.06), 0x6d7075, sx * 0.76, -3.47, -0.62]); });
    const inst = (geo, mat) => { const m = new THREE.InstancedMesh(geo, mat, W.n); m.frustumCulled = false; T.add(m); return m; };
    const im = inst(shell, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.15 })); im.castShadow = true; this.cabs = im;
    this.frames = inst(mergeParts(fp), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.4 })); this.frames.castShadow = true;
    this.glass = inst(new THREE.CylinderGeometry(1.34, 1.34, 1.9, 30, 1, true).translate(0, -2.42, 0), new THREE.MeshStandardMaterial({ color: 0xc4dbe6, transparent: true, opacity: 0.16, roughness: 0.04, metalness: 0.2, depthWrite: false, side: THREE.DoubleSide }));
    this.glass.renderOrder = 2;
    const cols = [0xb23a3a, 0x2f5f8a, 0xd9a13a, 0x3d7a55, 0x6d4a8a, 0xe9e5dc, 0xc0662f, 0x2f7f86]; const c = new THREE.Color(); for (let i = 0; i < W.n; i++) im.setColorAt(i, c.set(cols[i % cols.length])); im.instanceColor.needsUpdate = true;
    this.M = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.p = new THREE.Vector3(); this.s = new THREE.Vector3(1, 1, 1);
    S.tickers.push((dt, t) => this.step(dt, t));
    C.candidateHooks.push(() => { if (!C.player.out || C.ride) return null; if (Math.hypot(C.player.x - (W.x - 5.4), C.player.z - W.z) < 4.2) return { label: '🎡  Ride the Sky Wheel', run: () => this.ride() }; return null; });
    this.ok = true;
  },
  cabAt(i, out) { const W = WHEEL, a = i / W.n * Math.PI * 2 + this.ang; out.set(W.x - 3.4, W.y + Math.cos(a) * W.R, W.z + Math.sin(a) * W.R); return out; },
  step(dt, t) {
    const W = WHEEL; this.ang += dt * W.spd; this.wg.rotation.x = this.ang;
    for (let i = 0; i < W.n; i++) { this.cabAt(i, this.p); const sw = Math.sin(t * 0.8 + i) * 0.03; this.q.setFromAxisAngle(this.ax || (this.ax = new THREE.Vector3(1, 0, 0)), sw); this.M.compose(this.p, this.q, this.s); this.cabs.setMatrixAt(i, this.M); this.frames.setMatrixAt(i, i === this.ridIdx ? (this.Z0 || (this.Z0 = new THREE.Matrix4().makeScale(0, 0, 0))) : this.M); this.glass.setMatrixAt(i, this.M); }   // your own cabin's window bars step aside so the view is clear
    this.cabs.instanceMatrix.needsUpdate = true; this.frames.instanceMatrix.needsUpdate = true; this.glass.instanceMatrix.needsUpdate = true;
    const n = U.uNight.value * (window.TOWN_GRID == null ? 1 : window.TOWN_GRID), col = this.bulbs.geometry.attributes.color, a = col.array, cnt = col.count, cc = this.tmpC || (this.tmpC = new THREE.Color());
    if (n > 0.05 || !this._dayDone) { for (let i = 0; i < cnt; i++) { const h = ((i / cnt) * 3 + t * 0.15) % 1, pulse = 0.55 + 0.45 * Math.sin(t * 3 - i * 0.35); cc.setHSL(h, 1.0, 0.62); const k = lerp(0.12, 1.6, n) * (n > 0.05 ? 0.55 + 0.45 * pulse : 1); a[i * 3] = Math.min(1, lerp(0.9, cc.r, n) * k); a[i * 3 + 1] = Math.min(1, lerp(0.85, cc.g, n) * k); a[i * 3 + 2] = Math.min(1, lerp(0.7, cc.b, n) * k); } col.needsUpdate = true; this._dayDone = n <= 0.05; }
  },
  ride() {
    const W = WHEEL; let best = 0, by = 1e9; for (let i = 0; i < W.n; i++) { this.cabAt(i, this.p); if (this.p.y < by) { by = this.p.y; best = i; } }
    const idx = best, start = this.ang, tmp = new THREE.Vector3(), eye = new THREE.Vector3(), self = this; let top = false; this.ridIdx = idx;
    C.startRide({ sitting: true, exitLabel: '🧍  Step off the wheel',
      start() { C.toast('🎡  Up we go… drag to look around', 2600); C.camGoal = { yaw: Math.PI / 2, dist: 14, pitch: 0.1 };
        rvStart({ base: -Math.PI / 2, pitch: -0.14, inLabel: '🪟 Cabin', eye: () => { self.cabAt(idx, eye); return eye.set(eye.x + 0.35, eye.y - 3.64 + 1.3, eye.z); },
          text: () => '🎡 Sky Wheel · ' + Math.round(Math.max(0, tmp.y - 3.6)) + ' m up', out: () => { C.camGoal = { yaw: Math.PI / 2, dist: 14, pitch: 0.1 }; } }); },
      step: () => { this.cabAt(idx, tmp); C.player.x = tmp.x; C.player.z = tmp.z; C.player.y = tmp.y - 3.64; C.player.heading = -Math.PI / 2; C.player.fl = 0;
        const turned = this.ang - start; if (!top && turned > Math.PI * 0.95) { top = true; C.toast('✨  Top of the world, together', 3000); try { C.floatHearts(new THREE.Vector3(tmp.x, tmp.y + 1, tmp.z)); } catch (e) {} }
        if (turned > Math.PI * 2 + 0.05) C.endRide(); },
      exit() { rvStop(); self.ridIdx = -1; C.player.y = 0; C.player.x = W.x - 6.2; C.player.z = W.z; C.player.heading = -Math.PI / 2; C.collide(C.player); } });
  },
};

/* ════════════════════ RIDE VIEWS: look out of the cabin or basket, drag to look around ════════════════════ */
const RV = { on: false, mode: 'in', yaw: 0, pitch: 0, base: 0, eye: null, chip: null };
function rvHook() {
  if (RV.hooked) return; RV.hooked = true;
  const r = C.renderer, orig = r.render, cv = r.domElement;
  r.render = function (scene, camera) {
    if (RV.on && RV.mode === 'in' && RV.eye && scene === C.scene && camera === C.camera && r.getRenderTarget() === null) {
      try { const e = RV.eye(), yaw = RV.base + RV.yaw, pt = RV.pitch; camera.position.copy(e); camera.lookAt(e.x + Math.sin(yaw) * Math.cos(pt), e.y + Math.sin(pt), e.z + Math.cos(yaw) * Math.cos(pt)); camera.updateMatrixWorld(true); if (C.me3d) C.me3d.visible = false; } catch (e) {}
    }
    return orig.call(this, scene, camera);
  };
  let last = null;
  cv.addEventListener('pointerdown', (e) => { if (RV.on && RV.mode === 'in') last = [e.clientX, e.clientY]; });
  window.addEventListener('pointermove', (e) => { if (!last || !RV.on || RV.mode !== 'in') return; RV.yaw -= (e.clientX - last[0]) * 0.0055; RV.pitch = clamp(RV.pitch - (e.clientY - last[1]) * 0.004, -1.0, 0.7); last = [e.clientX, e.clientY]; });
  window.addEventListener('pointerup', () => { last = null; }); window.addEventListener('pointercancel', () => { last = null; });
}
function rvChip() {
  if (RV.chip) return RV.chip;
  const ch = document.createElement('div'); ch.className = 'ol-chip'; ch.style.cssText = 'position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:31;display:none;align-items:center;gap:8px;padding:7px 8px 7px 16px;border-radius:999px;background:rgba(18,23,46,.62);color:#fff;font:600 14px Quicksand,system-ui,sans-serif;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);white-space:nowrap';
  const bs = 'border:0;border-radius:999px;padding:5px 12px;background:rgba(255,255,255,.18);color:#fff;font:600 13px Quicksand,system-ui,sans-serif;cursor:pointer';
  ch.t = document.createElement('span'); ch.x = document.createElement('span'); ch.x.style.cssText = 'display:flex;gap:6px';
  ch.v = document.createElement('button'); ch.v.type = 'button'; ch.v.style.cssText = bs; ch.bs = bs;
  ch.v.onclick = (e) => { e.stopPropagation(); RV.mode = RV.mode === 'in' ? 'out' : 'in'; if (RV.mode === 'out') { if (C.me3d) C.me3d.visible = true; if (RV.cfg.out) RV.cfg.out(); } rvText(); };
  ch.append(ch.t, ch.x, ch.v); document.body.appendChild(ch); RV.chip = ch; return ch;
}
function rvText() { const ch = RV.chip; if (!ch || !RV.on) return; ch.t.textContent = RV.cfg.text ? RV.cfg.text() : ''; TownPlus.dockBtn(ch.v, RV.mode === 'in' ? '🎥 Outside' : RV.cfg.inLabel); (RV.btns || []).forEach((b) => { const tx = b.cfg.label(); b.style.display = tx ? '' : 'none'; if (tx && b.textContent !== tx) b.textContent = tx; }); }
function rvStart(cfg) {
  rvHook(); const ch = rvChip(); RV.cfg = cfg; RV.on = true; RV.mode = 'in'; RV.base = cfg.base; RV.yaw = 0; RV.pitch = cfg.pitch || 0; RV.eye = cfg.eye;
  ch.x.textContent = ''; RV.btns = (cfg.btns || []).map((bc) => { const b = document.createElement('button'); b.type = 'button'; b.style.cssText = ch.bs; b.cfg = bc; b.onclick = (e) => { e.stopPropagation(); bc.run(); rvText(); }; ch.x.append(b); return b; });
  ch.style.display = 'flex'; rvText(); clearInterval(RV.iv); RV.iv = setInterval(rvText, 250);
}
function rvStop() { clearInterval(RV.iv); RV.on = false; RV.eye = null; if (RV.chip) RV.chip.style.display = 'none'; if (C.me3d) C.me3d.visible = true; }

/* ════════════════════ HOT AIR BALLOONS (one you can fly, more drifting far away) ════════════════════ */
const FIELD = { x: 168, z: 62 };
const GORES = 24;
function balloonTex(cols) {
  // one gore per column: ripstop panels, darker load tapes on every seam, horizontal tapes, the crown darker with heat
  const [cv, g] = C.mkCanvas(1536, 768), gw = 1536 / GORES;
  for (let i = 0; i < GORES; i++) { g.fillStyle = cols[i % cols.length]; g.fillRect(i * gw, 0, gw + 1, 768); }
  for (let y = 0; y < 768; y += 3) { g.fillStyle = `rgba(0,0,0,${0.015 + Math.random() * 0.02})`; g.fillRect(0, y, 1536, 1); }   // the fabric's fine weave
  g.fillStyle = 'rgba(40,30,25,.38)'; for (let i = 0; i < GORES; i++) g.fillRect(i * gw - 1.5, 0, 3, 768);
  [0.18, 0.34, 0.5, 0.66, 0.8].forEach((v) => { g.fillStyle = 'rgba(40,30,25,.22)'; g.fillRect(0, (1 - v) * 768, 1536, 2.5); });
  const sh = g.createLinearGradient(0, 0, 0, 768); sh.addColorStop(0, 'rgba(0,0,0,.28)'); sh.addColorStop(0.12, 'rgba(0,0,0,.06)'); sh.addColorStop(0.3, 'rgba(0,0,0,0)'); sh.addColorStop(0.92, 'rgba(0,0,0,.06)'); sh.addColorStop(1, 'rgba(20,10,5,.35)'); g.fillStyle = sh; g.fillRect(0, 0, 1536, 768);
  const t = C.canvasTex(cv); t.anisotropy = 8; return t;
}
let WICKER = null;
function wickerTex() {
  if (WICKER) return WICKER; const [cv, g] = C.mkCanvas(128, 128); g.fillStyle = '#7a5530'; g.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 8) for (let x = 0; x < 128; x += 16) { const o = (y / 8) % 2 ? 8 : 0, gr = g.createLinearGradient(0, y, 0, y + 8); gr.addColorStop(0, '#a77a45'); gr.addColorStop(0.5, '#c79a5e'); gr.addColorStop(1, '#8a6034'); g.fillStyle = gr; g.fillRect(x + o + 1, y + 1, 14, 6.5); }
  g.fillStyle = 'rgba(60,38,18,.75)'; for (let x = 0; x < 128; x += 16) { g.fillRect(x, 0, 2, 128); g.fillRect(x + 8, 0, 1, 128); }
  WICKER = C.canvasTex(cv); WICKER.wrapS = WICKER.wrapT = THREE.RepeatWrapping; return WICKER;
}
function roundRect(w, d, r) { const s = new THREE.Shape(), x = -w / 2, y = -d / 2; s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d); s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s; }
function makeBalloon(cols, s) {
  // the "natural shape" envelope: 24 gores that bulge between their load tapes
  const prof = [[1.15, 0], [1.6, 0.9], [2.6, 2.2], [4.3, 4.3], [6.1, 6.8], [7.4, 9.3], [7.95, 11.5], [7.8, 13.4], [7.0, 15.2], [5.4, 16.7], [3.2, 17.6], [1.2, 17.95], [0.01, 18.0]].map(([r, y]) => new THREE.Vector2(r, y));
  const eg = new THREE.LatheGeometry(prof, GORES * 4), ep = eg.attributes.position;
  for (let i = 0; i < ep.count; i++) { const x = ep.getX(i), y = ep.getY(i), z = ep.getZ(i), a = Math.atan2(z, x), f = ((a / (Math.PI * 2)) * GORES % 1 + 1) % 1, k = 1 + 0.028 * Math.sin(Math.PI * f) * smooth(0.5, 4, y) * smooth(18, 15, y); ep.setXYZ(i, x * k, y, z * k); }
  eg.computeVertexNormals();
  const env = new THREE.Mesh(eg, new THREE.MeshStandardMaterial({ map: balloonTex(cols), side: THREE.DoubleSide, roughness: 0.72, metalness: 0 })); env.position.y = 4.3; env.castShadow = true;
  const g = new THREE.Group(); g.add(env);
  // the basket: woven walls with a hole in the middle, a leather-padded rim and a floor
  const outer = roundRect(1.7, 1.4, 0.22), inner = roundRect(1.56, 1.26, 0.16); outer.holes.push(inner);
  const walls = new THREE.ExtrudeGeometry(outer, { depth: 1.1, bevelEnabled: false, curveSegments: 6 }); walls.rotateX(-Math.PI / 2);
  const wt = wickerTex(), bk = new THREE.Mesh(walls, new THREE.MeshStandardMaterial({ map: wt, roughness: 0.9 })); bk.castShadow = true; g.add(bk);
  const rimS = roundRect(1.78, 1.48, 0.26); rimS.holes.push(roundRect(1.5, 1.2, 0.14)); const rim = new THREE.ExtrudeGeometry(rimS, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.03, bevelSegments: 2, curveSegments: 6 }); rim.rotateX(-Math.PI / 2); rim.translate(0, 1.08, 0);
  const parts = [[rim, 0x4a3020], [new THREE.BoxGeometry(1.55, 0.05, 1.25), 0x5c4128, 0, 0.04, 0]];
  // burner frame on four padded uprights, twin coiled burners, fuel cylinders in the corners
  [[-0.72, -0.57], [0.72, -0.57], [-0.72, 0.57], [0.72, 0.57]].forEach(([x, z]) => { const p0 = new THREE.Vector3(x, 1.15, z), p1 = new THREE.Vector3(x * 0.55, 3.15, z * 0.55), L = p0.distanceTo(p1), gg = new THREE.CylinderGeometry(0.045, 0.045, L, 8); gg.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize()))); parts.push([gg, 0x2b2b30, (p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2]);
    parts.push([new THREE.CylinderGeometry(0.16, 0.16, 0.85, 14), 0xb7bbbf, x * 0.78, 0.5, z * 0.72], [new THREE.CylinderGeometry(0.1, 0.1, 0.06, 10), 0x30343a, x * 0.78, 0.96, z * 0.72]); });
  parts.push([new THREE.BoxGeometry(0.86, 0.06, 0.06), 0x9a9ea3, 0, 3.15, 0.31], [new THREE.BoxGeometry(0.86, 0.06, 0.06), 0x9a9ea3, 0, 3.15, -0.31], [new THREE.BoxGeometry(0.06, 0.06, 0.68), 0x9a9ea3, 0.4, 3.15, 0], [new THREE.BoxGeometry(0.06, 0.06, 0.68), 0x9a9ea3, -0.4, 3.15, 0]);
  [-0.17, 0.17].forEach((x) => { for (let k = 0; k < 4; k++) parts.push([new THREE.TorusGeometry(0.14, 0.03, 6, 14), 0xc9cdd1, x, 3.25 + k * 0.07, 0, Math.PI / 2, 0, 0]); parts.push([new THREE.CylinderGeometry(0.06, 0.09, 0.22, 10), 0x55585c, x, 3.62, 0]); });
  // load cables from the frame up to the envelope's mouth
  for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2, p0 = new THREE.Vector3(Math.cos(a) * 0.5, 3.15, Math.sin(a) * 0.4), p1 = new THREE.Vector3(Math.cos(a) * 1.15, 4.32, Math.sin(a) * 1.15), L = p0.distanceTo(p1), gg = new THREE.CylinderGeometry(0.012, 0.012, L, 4); gg.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.clone().sub(p0).normalize()))); parts.push([gg, 0x3a3a3a, (p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2]); }
  parts.push([new THREE.TorusGeometry(1.15, 0.035, 6, 32), 0x3a3a3a, 0, 4.32, 0, Math.PI / 2, 0, 0]);
  const hw = new THREE.Mesh(mergeParts(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 })); hw.castShadow = true; g.add(hw);
  const fl = addSprite(0xffa040, 1.8, 0); fl.position.y = 4.0; g.add(fl); g.userData.flame = fl;
  const fl2 = addSprite(0x6aa8ff, 0.6, 0); fl2.position.y = 3.72; g.add(fl2); g.userData.flame2 = fl2;
  g.scale.setScalar(s || 1); return g;
}
const Balloons = {
  list: [], mine: null, flying: false,
  build() {
    const T = C.castle.town;
    // (people and other small movers walking across the field at load time don't count as something built there)
    if (!C.colliders.some((r) => r.fl === -1 && r.x2 > FIELD.x - 11 && r.x1 < FIELD.x + 11 && r.z2 > FIELD.z - 11 && r.z1 < FIELD.z + 11 && !(r.x2 - r.x1 > 100 || r.z2 - r.z1 > 100) && (r.x2 - r.x1 > 1.2 || r.z2 - r.z1 > 1.2))) {
      const pad = new THREE.Mesh(new THREE.CircleGeometry(7, 40), new THREE.MeshLambertMaterial({ color: 0xd9cfb4 })); pad.rotation.x = -Math.PI / 2; pad.position.set(FIELD.x, 0.03, FIELD.z); pad.receiveShadow = true; T.add(pad);
      const ring = new THREE.Mesh(new THREE.RingGeometry(6.4, 7, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 })); ring.rotation.x = -Math.PI / 2; ring.position.set(FIELD.x, 0.04, FIELD.z); T.add(ring);
      const b = makeBalloon(['#e8505b', '#f9d56e', '#f3ecc2', '#14b1ab'], 1); b.position.set(FIELD.x, 0, FIELD.z); T.add(b); this.mine = b;
      const sign = new THREE.Mesh(C.unitPlane, new THREE.MeshBasicMaterial({ map: C.signTex('🎈  Balloon Flights', 'float over the whole town', 620, 190, '#245a7a'), side: THREE.DoubleSide })); sign.scale.set(5, 1.53, 1); sign.position.set(FIELD.x - 9.5, 2.6, FIELD.z - 6); sign.rotation.y = -Math.PI / 2; T.add(sign);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.8, 6), new THREE.MeshLambertMaterial({ color: 0x40404a })); post.position.set(FIELD.x - 9.5, 0.9, FIELD.z - 6); T.add(post);
      solid(FIELD.x - 1.1, FIELD.z - 1.1, FIELD.x + 1.1, FIELD.z + 1.1, true);
      C.candidateHooks.push(() => { if (!C.player.out || C.ride || this.flying) return null; if (Math.hypot(C.player.x - FIELD.x, C.player.z - FIELD.z) < 5.6) return { label: '🎈  Fly the hot air balloon', run: () => this.fly() }; return null; });
    }
    // far-off balloons drifting round the valley
    const sets = [['#ff6b6b', '#ffd93d', '#6bcB77', '#4d96ff'], ['#9b5de5', '#f15bb5', '#fee440'], ['#00bbf9', '#ffffff', '#00f5d4'], ['#ff924c', '#ffca3a', '#c5ca30'], ['#f72585', '#7209b7', '#4cc9f0'], ['#e63946', '#f1faee', '#457b9d']];
    seed = 55; for (let i = 0; i < (ULTRA() ? 6 : 4); i++) { const g = makeBalloon(sets[i % sets.length], RR(1.1, 1.6)); C.scene.add(g); this.list.push({ g, r: RR(260, 520), a: R() * 6.28, sp: RR(0.004, 0.009) * (R() < 0.5 ? 1 : -1), y: RR(110, 230), ph: R() * 6 }); }
    S.tickers.push((dt, t) => this.step(dt, t));
  },
  step(dt, t) {
    this.list.forEach((b) => { b.a += b.sp * dt; b.g.position.set(30 + Math.cos(b.a) * b.r, b.y + Math.sin(t * 0.2 + b.ph) * 6, -70 + Math.sin(b.a) * b.r * 0.8); b.g.rotation.y = t * 0.05 + b.ph; const f = b.g.userData.flame; f.material.opacity = (Math.sin(t * 0.7 + b.ph * 3) > 0.7 ? 1 : 0) * (0.4 + 0.6 * U.uNight.value); });
    if (this.mine && !this.flying) { this.mine.position.y = Math.max(0, Math.sin(t * 0.9) * 0.05); this.mine.rotation.y = Math.sin(t * 0.13) * 0.2; const f = this.mine.userData.flame; f.material.opacity = Math.sin(t * 1.3) > 0.85 ? 0.9 : 0; f.scale.setScalar(1.4 + Math.random() * 0.5); }
  },
  fly() {
    // a real balloon only goes up and down: the wind steers it, and the wind turns with height.
    // The pilot holds the height you ask for (↑ climb · ↓ descend), burning when the air inside cools.
    const b = this.mine; if (!b) return; this.flying = true;
    const st = { x: FIELD.x, z: FIELD.z, y: 0, vy: 0, heat: 0.5, A: 70, land: false, landed: false, flame: 0, h: 0, said: 0 };
    const isWater = (x, z) => (x < C.SEA_X2 && !(window.TownMetro && TownMetro.deckY && TownMetro.deckY(x, z) > 0)) || (window.TownLand && TownLand.waterAt ? TownLand.waterAt(x, z) > -1e6 : false);
    const gnd = (x, z) => Math.max(0, terrainH(x, z), window.TownMetro && TownMetro.deckY ? TownMetro.deckY(x, z) : 0, window.TownMetro && TownMetro.roofAt && TownMetro.active && TownMetro.active() ? TownMetro.roofAt(x, z) : 0);
    const CX = -60, CZ = -380;
    const wind = (alt, x, z) => { const a = 0.9 + alt * 0.0105, sp = Math.min(7.5, 1.0 + alt * 0.028) * smooth(0, 12, alt); let wx = Math.sin(a) * sp, wz = Math.cos(a) * sp;
      const dx = x - CX, dz = z - CZ, d = Math.hypot(dx, dz); if (d > 620) { const k = smooth(620, 860, d); wx = lerp(wx, -dx / d * sp * 1.3, k); wz = lerp(wz, -dz / d * sp * 1.3, k); } return [wx, wz]; };
    const compass = (wx, wz) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(((Math.atan2(wx, wz) / (Math.PI * 2)) * 8 + 8)) % 8];
    const eye = new THREE.Vector3(), base = Math.atan2(0 - FIELD.x, -60 - FIELD.z);
    C.startRide({ sitting: false, locked: false, noJoyExit: true, exitLabel: '🧺  Step out',
      start() { C.toast('🎈  ↑ climb · ↓ descend · the wind turns with height: climb or sink to steer', 6000); C.camGoal = { dist: 18, pitch: 0.28 };
        rvStart({ base, pitch: -0.1, inLabel: '🧺 Basket', eye: () => eye.set(st.x - Math.sin(base) * 0.35, st.y + 1.62, st.z - Math.cos(base) * 0.35),
          text: () => { const agl = Math.max(0, st.y - gnd(st.x, st.z)), [wx, wz] = wind(st.y, st.x, st.z), sp = Math.hypot(wx, wz); return '🎈 ' + Math.round(agl) + ' m' + (sp > 0.3 ? ' · drifting ' + compass(wx, wz) + ' ' + Math.round(sp * 3.6) + ' km/h' : '') + (st.landed ? ' · landed' : st.land ? ' · landing' : st.vy > 0.4 ? ' · climbing' : st.vy < -0.4 ? ' · descending' : ''); },
          out: () => { C.camGoal = { dist: 18, pitch: 0.28 }; },
          btns: [{ label: () => (st.landed ? '🔥 Take off' : '⬆ Climb'), run: () => { st.land = false; st.landed = false; st.A = Math.min(450, Math.max(st.A, st.y) + 30); } },
            { label: () => (st.landed ? '' : '⬇ Lower'), run: () => { st.A = Math.max(gnd(st.x, st.z) + 8, Math.min(st.A, st.y) - 30); } },
            { label: () => (st.landed || st.land ? '' : '🪂 Land'), run: () => { if (isWater(st.x, st.z)) { C.toast('🌊  Not over the water: drift over land first', 2600); return; } st.land = true; } }] }); },
      canExit: () => st.landed,
      step: (dt, mx, my) => {
        dt = Math.min(dt, 0.1); const g = gnd(st.x, st.z), agl = st.y - g;
        if (my > 0.3) { st.land = false; st.landed = false; st.A = Math.min(450, Math.max(st.A, st.y) + 12 * my * dt); }
        else if (my < -0.3) st.A = Math.max(g + 3, Math.min(st.A, st.y + 4) - 9 * -my * dt);
        if (st.land) { st.A = g; if (isWater(st.x, st.z)) { st.land = false; st.A = g + 25; C.toast('🌊  Over water: climbing again', 2200); } }
        // the pilot keeps well clear of rising ground and buildings unless landing, then aims for a gentle vertical speed toward the asked height
        if (!st.land && !st.landed) { const ahead = Math.max(g, gnd(st.x + 40, st.z), gnd(st.x - 40, st.z), gnd(st.x, st.z + 40), gnd(st.x, st.z - 40)); if (st.A < ahead + 25) st.A = ahead + 25; }
        let tv = clamp((st.A - st.y) * 0.1, st.land ? (agl > 30 ? -2.6 : agl > 8 ? -1.4 : -0.55) : -3, 3.2);
        const want = 0.5 + tv / 12, dh = clamp((want - st.heat) * 0.7, -0.05, 0.12) * dt; st.heat = clamp(st.heat + dh, 0.2, 0.95);
        st.flame = dh > 0.004 * dt ? 1 : Math.max(0, st.flame - dt * 3);
        st.vy += ((st.heat - 0.5) * 12 - st.vy) * Math.min(1, dt * 0.45);
        if (!st.landed) {
          st.y += st.vy * dt;
          const [wx, wz] = wind(st.y, st.x, st.z), drag = agl < 2 ? 0.2 : 1; st.x += wx * dt * drag; st.z += wz * dt * drag;
          if (st.y <= g) { st.y = g; if (st.vy < 0) st.vy = 0; if (st.land || st.A <= g + 0.5) { st.landed = true; st.land = false; st.heat = 0.45; C.toast('🧺  Gentle landing! Step out when you are ready', 3200); } else st.A = Math.max(st.A, g + 25); }
        } else { st.y = g; st.vy = 0; }
        b.position.set(st.x, st.y, st.z); st.h += dt * 0.02; b.rotation.y = Math.sin(st.h) * 0.6;
        const f = b.userData.flame; f.material.opacity = st.flame; f.scale.setScalar(st.flame ? 1.7 + Math.random() * 0.9 : 1); if (b.userData.flame2) b.userData.flame2.material.opacity = st.landed ? 0.3 : 0.7;
        C.player.x = st.x; C.player.z = st.z; C.player.y = st.y + 0.08; C.player.heading = base; C.player.fl = 0;
        if (st.said === 0 && agl > 40) { st.said = 1; C.toast('🌅  The whole town, the sea and the city… drag to look around', 3400); }
      },
      exit: () => { rvStop(); this.flying = false; const lx = st.x, lz = st.z; b.position.set(FIELD.x, 0, FIELD.z); b.rotation.y = 0; b.userData.flame.material.opacity = 0; if (b.userData.flame2) b.userData.flame2.material.opacity = 0;
        C.player.y = 0; if (Math.hypot(lx - FIELD.x, lz - FIELD.z) < 12) { C.player.x = FIELD.x - 4; C.player.z = FIELD.z; } else { C.player.x = lx + 2.5; C.player.z = lz; C.toast('🚚  The ground crew packs the balloon up and drives it back to the field', 3600); } C.collide(C.player); } });
  },
};

/* ════════════════════ THE LIGHTHOUSE ISLAND ════════════════════ */
const Lighthouse = {
  build() {
    const I = ISLE, T = C.castle.town;
    const rock = new THREE.IcosahedronGeometry(1, 3); const rp = rock.attributes.position; seed = 31;
    for (let i = 0; i < rp.count; i++) { const x = rp.getX(i), y = rp.getY(i), z = rp.getZ(i), n = 0.75 + 0.45 * fbm(x * 2 + 5, z * 2 + y * 2, 3); rp.setXYZ(i, x * I.r * n, Math.max(-0.6, y) * 5.2 * n, z * I.r * n); }
    rock.computeVertexNormals(); const rc = new Float32Array(rp.count * 3), cc = new THREE.Color();
    for (let i = 0; i < rp.count; i++) { const y = rp.getY(i); cc.set(0x6d655c).lerp(new THREE.Color(0x8a8274), fbm(rp.getX(i) / 3, rp.getZ(i) / 3, 2)); if (y > 3.6) cc.lerp(new THREE.Color(0x5f8f43), smooth(3.6, 4.6, y)); if (y < 0.6) cc.lerp(new THREE.Color(0x3d3a33), 0.6); rc.set([cc.r, cc.g, cc.b], i * 3); }
    rock.setAttribute('color', new THREE.BufferAttribute(rc, 3));
    const rm = new THREE.Mesh(rock, vcLam()); rm.position.set(I.x, -0.8, I.z); rm.castShadow = rm.receiveShadow = true; T.add(rm);
    const top = 4.1;
    const [cv, g] = C.mkCanvas(64, 256); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#c8283a' : '#f8f4ec'; g.fillRect(0, i * 32, 64, 32); } const st = C.canvasTex(cv);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 2.3, 21, 24, 1, false), new THREE.MeshLambertMaterial({ map: st })); tower.position.set(I.x, top + 10.5, I.z); tower.castShadow = true; T.add(tower);
    const lp = [[new THREE.CylinderGeometry(2.4, 2.4, 0.35, 24), 0x2e2e34, 0, top + 21.1, 0], [new THREE.CylinderGeometry(2.45, 2.45, 0.9, 24, 1, true), 0x2e2e34, 0, top + 21.75, 0], [new THREE.CylinderGeometry(1.25, 1.25, 0.25, 16), 0x2e2e34, 0, top + 21.4, 0],
      [new THREE.ConeGeometry(1.6, 1.8, 16), 0xc8283a, 0, top + 25.0, 0], [new THREE.SphereGeometry(0.3, 8, 6), 0x2e2e34, 0, top + 26.0, 0],
      [new THREE.BoxGeometry(4, 2.4, 3), 0xf8f4ec, 4.6, top + 1.2, 1.5], [new THREE.ConeGeometry(2.9, 1.6, 4), 0x7a3b2e, 4.6, top + 3.2, 1.5, 0, Math.PI / 4, 0], [new THREE.BoxGeometry(0.9, 1.5, 0.06), 0x5a3a24, 2.58, top + 0.75, 1.5, 0, Math.PI / 2, 0]];
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; lp.push([new THREE.CylinderGeometry(0.06, 0.06, 2.2, 4), 0x2e2e34, Math.cos(a) * 1.2, top + 23.2, Math.sin(a) * 1.2]); }
    const lm = new THREE.Mesh(mergeParts(lp), vcLam()); lm.position.set(I.x, 0, I.z); lm.castShadow = true; T.add(lm);
    const glass = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 2.1, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xfff2c0, transparent: true, opacity: 0.55, side: THREE.DoubleSide })); glass.position.set(I.x, top + 23.2, I.z); T.add(glass); this.glass = glass;
    // the beam: two long soft cones sweeping round
    const bm = new THREE.ShaderMaterial({ uniforms: { uO: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      vertexShader: 'varying vec3 vN, vV; varying float vT; void main() { vT = length( position ) / 120.0; vec4 mv = modelViewMatrix * vec4( position, 1.0 ); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uO; varying vec3 vN, vV; varying float vT; void main() { float e = pow( abs( dot( normalize( vN ), normalize( vV ) ) ), 2.4 ), l = pow( 1.0 - clamp( vT, 0.0, 1.0 ), 2.0 ), n = smoothstep( 6.0, 60.0, length( vV ) ); gl_FragColor = vec4( vec3( 1.0, 0.94, 0.8 ) * e * l * n * uO, 1.0 ); }' });   // light in the air: no edges, and it thins out with distance
    const beam = new THREE.Group(); beam.position.set(I.x, top + 23.2, I.z); T.add(beam);
    [0, Math.PI].forEach((r) => { const cg = new THREE.ConeGeometry(7, 120, 40, 8, true); cg.translate(0, -60, 0); cg.rotateZ(Math.PI / 2); const m = new THREE.Mesh(cg, bm); m.rotation.y = r; m.rotation.z = -0.04; beam.add(m); });
    this.beam = beam; this.bm = bm; this.lamp = addSprite(0xfff1c4, 9, 0); this.lamp.position.set(I.x, top + 23.2, I.z); T.add(this.lamp);
    solid(I.x - I.r * 0.85, I.z - I.r * 0.85, I.x + I.r * 0.85, I.z + I.r * 0.85, false);
    S.tickers.push((dt, t) => {
      const TP = window.TownPlus, fog = TP && TP.Weather ? TP.Weather.k.fog : 0, k = clamp(Math.max(U.uNight.value * 1.2, smooth(0.12, -0.02, S.e), fog * 0.8, U.uGrey.value * 0.5), 0, 1);
      this.beam.rotation.y = t * 0.9; this.bm.uniforms.uO.value = 0.42 * k; this.beam.visible = k > 0.02; this.lamp.material.opacity = 0.25 + 0.75 * k; this.lamp.scale.setScalar(6 + 5 * k * (0.7 + 0.3 * Math.abs(Math.cos(t * 0.9)))); this.glass.material.opacity = 0.35 + 0.5 * k;
    });
  },
};

/* ════════════════════ THE BEACH: parasols, towels, a lifeguard tower, surfboards ════════════════════ */
const Beach = {
  build() {
    const SX = C.SEA_X2, T = C.castle.town, parts = []; seed = 808; const cols = [0xff5a7a, 0x5ac8fa, 0xffd84d, 0x7ed957, 0xff9a3c, 0xc77dff];
    const tryPut = (x, z, r) => !hit(x - r, z - r, x + r, z + r) && !(z > -108 && z < -72);
    const spots = []; for (let z = -196; z < 92; z += RR(9, 15)) { const x = SX + RR(3.2, 6.2); if (tryPut(x, z, 1.6)) spots.push([x, z]); }
    const tops = [];
    spots.forEach(([x, z], i) => {
      const c = RP(cols); parts.push([new THREE.CylinderGeometry(0.05, 0.05, 2.6, 5), 0xf0f0f0, x, 1.3, z, RR(-0.08, 0.08), 0, RR(-0.08, 0.08)]);
      tops.push([x, 2.55, z, c]);
      parts.push([new THREE.BoxGeometry(0.9, 0.03, 1.9), RP([0xffffff, 0xff8fab, 0x8ecae6, 0xffe066, 0xb9fbc0]), x + 1.1, 0.04, z + RR(-0.4, 0.4), 0, RR(-0.3, 0.3), 0]);
      if (R() < 0.5) parts.push([new THREE.BoxGeometry(0.9, 0.03, 1.9), RP([0xffffff, 0xff8fab, 0x8ecae6, 0xffe066]), x - 0.9, 0.04, z + RR(-0.4, 0.4), 0, RR(-0.3, 0.3), 0]);
      if (R() < 0.35) parts.push([new THREE.SphereGeometry(0.3, 10, 8), RP([0xff5a5a, 0xffffff, 0x5a8aff]), x + RR(-2, 2), 0.3, z + RR(1, 2.5)]);
      if (R() < 0.3) { parts.push([new THREE.BoxGeometry(0.5, 0.08, 2.1), RP(cols), x + 2.2, 1.0, z - 1.2, 0, 0, 1.45]); }
      solid(x - 0.12, z - 0.12, x + 0.12, z + 0.12, true);
    });
    // a lifeguard tower
    const lx = SX + 5.4, lz = 22; if (tryPut(lx, lz, 1.8)) { [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]].forEach(([a, b]) => parts.push([new THREE.CylinderGeometry(0.09, 0.09, 2.6, 5), 0xf4f1ec, lx + a, 1.3, lz + b]));
      parts.push([new THREE.BoxGeometry(2.0, 0.14, 2.0), 0xf4f1ec, lx, 2.6, lz], [new THREE.BoxGeometry(1.8, 1.0, 1.8), 0xd94b4b, lx, 3.2, lz], [new THREE.BoxGeometry(1.86, 0.5, 1.86), 0xffffff, lx, 3.2, lz], [new THREE.BoxGeometry(2.4, 0.12, 2.4), 0xd94b4b, lx, 4.25, lz], [new THREE.BoxGeometry(0.6, 0.06, 2.4), 0xf4f1ec, lx - 1.3, 1.3, lz, 0, 0, -0.95]);
      parts.push([new THREE.CylinderGeometry(0.03, 0.03, 2.2, 4), 0xdddddd, lx + 0.9, 5.3, lz + 0.9], [new THREE.BoxGeometry(0.02, 0.6, 0.9), 0xff3b30, lx + 0.9, 6.0, lz + 1.35]); solid(lx - 1, lz - 1, lx + 1, lz + 1, true); }
    // beach volleyball
    const vx = SX + 4.6, vz = 62; if (tryPut(vx, vz, 4.5)) { parts.push([new THREE.CylinderGeometry(0.06, 0.06, 2.5, 5), 0xf4f1ec, vx, 1.25, vz - 4], [new THREE.CylinderGeometry(0.06, 0.06, 2.5, 5), 0xf4f1ec, vx, 1.25, vz + 4], [new THREE.BoxGeometry(0.02, 0.9, 8), 0x2b2b2b, vx, 1.95, vz], [new THREE.BoxGeometry(0.03, 0.07, 8), 0xffffff, vx, 2.42, vz], [new THREE.SphereGeometry(0.22, 10, 8), 0xfff3b0, vx + 2.2, 0.22, vz + 1.5]); }
    const m = new THREE.Mesh(mergeParts(parts), vcLam()); m.castShadow = true; T.add(m);
    // parasol canopies: striped cones
    const [cv, g] = C.mkCanvas(256, 8); for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#ff5a7a'; g.fillRect(i * 16, 0, 16, 8); } const ct = C.canvasTex(cv);
    const cg = new THREE.ConeGeometry(1.5, 0.55, 16, 1, true); const im = new THREE.InstancedMesh(cg, new THREE.MeshLambertMaterial({ map: ct, side: THREE.DoubleSide }), tops.length); const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(1, 1, 1), c = new THREE.Color();
    tops.forEach((tp, i) => { M.compose(p.set(tp[0], tp[1], tp[2]), q.setFromEuler(e.set(RR(-0.1, 0.1), R() * 6, RR(-0.1, 0.1))), s); im.setMatrixAt(i, M); im.setColorAt(i, c.set(tp[3]).lerp(new THREE.Color(1, 1, 1), 0.3)); });
    im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; im.castShadow = true; im.frustumCulled = false; T.add(im);
  },
};

/* ════════════════════ BIRDS: gulls over the harbour, a flock over the town ════════════════════ */
const Birds = {
  build() {
    const ul = ULTRA(), NG = ul ? 16 : 9, NF = ul ? 28 : 14, N = NG + NF;
    const pos = [], wing = [], col = [];
    const tri = (a, b, c, w, cl) => { [a, b, c].forEach((v, i) => { pos.push(v[0], v[1], v[2]); wing.push(w[i]); col.push(cl[0], cl[1], cl[2]); }); };
    const W = [0.95, 0.95, 0.92], D = [0.35, 0.38, 0.42];
    tri([0, 0, 0.5], [-0.12, 0, -0.4], [0.12, 0, -0.4], [0, 0, 0], W);                            // body
    tri([0, 0, 0.2], [-0.9, 0, -0.05], [0, 0, -0.2], [0, 0.7, 0], W); tri([-0.9, 0, -0.05], [-1.5, 0, -0.25], [-0.45, 0, -0.15], [0.7, 1, 0.85], D);
    tri([0, 0, 0.2], [0, 0, -0.2], [0.9, 0, -0.05], [0, 0, 0.7], W); tri([0.9, 0, -0.05], [0.45, 0, -0.15], [1.5, 0, -0.25], [0.7, 0.85, 1], D);
    const g = new THREE.InstancedBufferGeometry ? new THREE.BufferGeometry() : new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aWing', new THREE.Float32BufferAttribute(wing, 1)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    const ph = new Float32Array(N); for (let i = 0; i < N; i++) ph[i] = Math.random() * 6.28; g.setAttribute('aPhase', new THREE.InstancedBufferAttribute(ph, 1));
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    mat.onBeforeCompile = (sh) => { sh.uniforms.uTime = U.uTime; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aWing; attribute float aPhase; uniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n float fl = sin(uTime * (aPhase > 3.14 ? 7.0 : 9.0) + aPhase * 3.0); transformed.y += fl * aWing * 0.55; transformed.x *= 1.0 - abs(fl) * aWing * 0.12;'); };
    const im = new THREE.InstancedMesh(g, mat, N); im.frustumCulled = false; C.scene.add(im); this.im = im;
    // gulls are white with grey tips; town birds are small and dark
    const cc = new THREE.Color(); for (let i = 0; i < N; i++) im.setColorAt(i, i < NG ? cc.setRGB(1, 1, 1) : cc.setRGB(0.18, 0.18, 0.2)); im.instanceColor.needsUpdate = true;
    seed = 99; this.b = []; for (let i = 0; i < N; i++) { const gull = i < NG; this.b.push({ gull, cx: gull ? RR(-150, -105) : RR(-60, 80), cz: gull ? RR(-130, 20) : RR(-160, -30), r: gull ? RR(12, 40) : RR(25, 60), y: gull ? RR(9, 26) : RR(26, 46), sp: (gull ? RR(0.18, 0.32) : RR(0.25, 0.4)) * (R() < 0.5 ? 1 : -1), a: R() * 6.28, s: gull ? RR(0.9, 1.2) : RR(0.45, 0.6), drift: R() * 6.28 }); }
    this.M = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.p = new THREE.Vector3(); this.sc = new THREE.Vector3();
    S.tickers.push((dt, t) => this.step(dt, t));
  },
  step(dt, t) {
    const night = U.uNight.value; this.im.visible = night < 0.85;
    if (!this.im.visible) return;
    this.b.forEach((b, i) => {
      b.a += b.sp * dt; b.cx += Math.sin(t * 0.05 + b.drift) * dt * (b.gull ? 0.5 : 1.5); b.cz += Math.cos(t * 0.04 + b.drift) * dt * (b.gull ? 0.5 : 1.5);
      if (!b.gull) { b.cx = clamp(b.cx, -80, 100); b.cz = clamp(b.cz, -190, -20); }
      const x = b.cx + Math.cos(b.a) * b.r, z = b.cz + Math.sin(b.a) * b.r, y = b.y + Math.sin(t * 0.5 + b.drift) * 2.5, hd = Math.atan2(-Math.sin(b.a) * Math.sign(b.sp), Math.cos(b.a) * Math.sign(b.sp));
      this.M.compose(this.p.set(x, y, z), this.q.setFromEuler(this.e.set(0, hd, -Math.sign(b.sp) * 0.35)), this.sc.setScalar(b.s)); this.im.setMatrixAt(i, this.M);
    });
    this.im.instanceMatrix.needsUpdate = true;
  },
};

/* ════════════════════ DOLPHINS ════════════════════ */
const Dolphins = {
  build() {
    const prof = [[0.01, -1.15], [0.1, -1.05], [0.2, -0.88], [0.3, -0.55], [0.36, -0.15], [0.35, 0.25], [0.28, 0.65], [0.17, 0.95], [0.08, 1.15], [0.01, 1.22]].map(([r, y]) => new THREE.Vector2(r, y));
    const body = new THREE.LatheGeometry(prof, 14); body.rotateX(Math.PI / 2); body.scale(1, 0.85, 1);
    const fin = new THREE.BufferGeometry(); fin.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.25, 0.15, 0, 0.25, -0.35, 0, 0.62, -0.45, 0, 0.25, 0.15, 0, 0.62, -0.45, 0, 0.25, -0.35], 3)); fin.computeVertexNormals();
    const tail = new THREE.BufferGeometry(); tail.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -1.1, -0.42, 0, -1.4, -0.3, 0, -1.25, 0, 0, -1.1, 0.3, 0, -1.25, 0.42, 0, -1.4, 0, 0, -1.1, -0.3, 0, -1.25, -0.42, 0, -1.4, 0, 0, -1.1, 0.42, 0, -1.4, 0.3, 0, -1.25], 3)); tail.computeVertexNormals();
    const snout = new THREE.ConeGeometry(0.08, 0.3, 8); snout.rotateX(Math.PI / 2);
    const geo = mergeParts([[body, 0x5b6b7c, 0, 0, 0], [fin, 0x4d5c6c, 0, 0, 0], [tail, 0x4d5c6c, 0, 0, 0], [snout, 0x6b7b8c, 0, -0.05, 1.32]]);
    const p = geo.attributes.position, n = geo.attributes.normal, c = geo.attributes.color; for (let i = 0; i < p.count; i++) { if (n.getY(i) < -0.3) { c.setXYZ(i, 0.82, 0.85, 0.88); } }
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    this.d = []; for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(geo, mat); m.scale.setScalar(1.15); m.visible = false; C.scene.add(m); this.d.push(m); }
    const sg = new THREE.BufferGeometry(), sp = new Float32Array(120 * 3); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.spl = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, transparent: true, opacity: 0.9, depthWrite: false, map: GLOW })); this.spl.frustumCulled = false; C.scene.add(this.spl);
    this.sv = new Float32Array(120 * 3); this.sl = new Float32Array(120); this.si = 0; this.next = 4; this.jumps = [];
    S.tickers.push((dt, t) => this.step(dt, t));
  },
  splash(x, z) { for (let k = 0; k < 18; k++) { const i = this.si++ % 120; this.spl.geometry.attributes.position.array.set([x, 0.1, z], i * 3); const a = Math.random() * 6.28, s = Math.random() * 2.2; this.sv.set([Math.cos(a) * s, 2.5 + Math.random() * 2.5, Math.sin(a) * s], i * 3); this.sl[i] = 1; } },
  step(dt, t) {
    const pl = C.player, near = pl.out && pl.x < -40 && U.uNight.value < 0.9;
    if (near && (this.next -= dt) <= 0 && !this.jumps.length) {
      this.next = RR(7, 16); const cz = clamp(pl.z + RR(-40, 40), -190, 80), cx = C.SEA_X2 - RR(22, 60), dir = R() < 0.5 ? 1 : -1;
      if (Math.hypot(cx - ISLE.x, cz - ISLE.z) > 20) this.d.forEach((m, i) => this.jumps.push({ m, x: cx + RR(-2, 2) - i * 1.2, z: cz + i * 3 * dir, dir, t: -i * 0.45 - (i === 2 ? RR(0, 0.6) : 0), n: 0 }));
    }
    this.jumps = this.jumps.filter((j) => {
      j.t += dt; if (j.t < 0) return true; const D = 1.5, k = j.t / D; if (k >= 1) { j.n++; if (j.n >= 2) { j.m.visible = false; return false; } j.t = -0.9; j.z += 9 * j.dir; this.splash(j.x, j.z); return true; }
      if (k < 0.04 && !j.sp) { j.sp = 1; this.splash(j.x, j.z - 4.5 * j.dir); } if (k > 0.96) j.sp = 0;
      const z = j.z - 4.5 * j.dir + 9 * k * j.dir, y = -0.4 + 4.4 * k * (1 - k) * 2.1; j.m.visible = true; j.m.position.set(j.x, y, z); j.m.rotation.set(-(1 - 2 * k) * 1.1, j.dir > 0 ? 0 : Math.PI, 0, 'YXZ'); return true;
    });
    const a = this.spl.geometry.attributes.position.array; let any = false;
    for (let i = 0; i < 120; i++) { if (this.sl[i] <= 0) { a[i * 3 + 1] = -50; continue; } any = true; this.sl[i] -= dt * 1.1; this.sv[i * 3 + 1] -= 9.8 * dt; a[i * 3] += this.sv[i * 3] * dt; a[i * 3 + 1] += this.sv[i * 3 + 1] * dt; a[i * 3 + 2] += this.sv[i * 3 + 2] * dt; if (a[i * 3 + 1] < 0) this.sl[i] = 0; }
    this.spl.visible = any; if (any) this.spl.geometry.attributes.position.needsUpdate = true;
  },
};

/* ════════════════════ A PLANE CROSSING THE SKY, WITH CONTRAILS ════════════════════ */
const Plane = {
  build() {
    const sweep = (g, k) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - Math.abs(p.getX(i)) * k); g.computeVertexNormals(); return g; };
    const geo = mergeParts([[new THREE.CylinderGeometry(1.6, 1.6, 26, 12), 0xf7f7f7, 0, 0, 0, Math.PI / 2, 0, 0], [new THREE.SphereGeometry(1.6, 12, 8), 0xf7f7f7, 0, 0, 13, 0, 0, 0, 1, 1, 1.5], [new THREE.ConeGeometry(1.6, 6, 12), 0xf7f7f7, 0, 0.3, -16, -Math.PI / 2],
      [sweep(new THREE.BoxGeometry(34, 0.35, 5), 0.35), 0xeeeeee, 0, -0.5, 1], [sweep(new THREE.BoxGeometry(11, 0.25, 2.6), 0.4), 0xeeeeee, 0, 0.6, -15.5], [new THREE.BoxGeometry(0.35, 6, 4), 0xd94b6a, 0, 3.4, -16.2, -0.35, 0, 0],
      [new THREE.CylinderGeometry(0.9, 0.8, 4, 10), 0x9aa0a8, -7, -1.6, 2, Math.PI / 2, 0, 0], [new THREE.CylinderGeometry(0.9, 0.8, 4, 10), 0x9aa0a8, 7, -1.6, 2, Math.PI / 2, 0, 0], [new THREE.BoxGeometry(0.3, 0.6, 22), 0xd94b6a, 0, 0.2, 0.5, 0, 0, 0, 1, 1, 1]]);
    this.m = new THREE.Mesh(geo, vcLam()); this.m.visible = false; C.scene.add(this.m);
    this.lights = [addSprite(0xff3030, 3, 1), addSprite(0x30ff60, 3, 1), addSprite(0xffffff, 4, 1)]; this.lights[0].position.set(-17, -0.4, -4); this.lights[1].position.set(17, -0.4, -4); this.lights[2].position.set(0, 2, -18); this.lights.forEach((l) => this.m.add(l));
    const NP = 90; this.NP = NP; this.hist = [];
    const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(NP * 2 * 2 * 3), 3)); tg.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(NP * 2 * 2), 1));
    const idx = []; for (let s = 0; s < 2; s++) for (let i = 0; i < NP - 1; i++) { const a = (s * NP + i) * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } tg.setIndex(idx);
    this.trail = new THREE.Mesh(tg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, extensions: { fragDepth: true }, uniforms: { uOp: { value: 0.6 } },
      vertexShader: GL_LOGV_P + 'attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); ' + GL_LOGV + '}',
      fragmentShader: GL_LOGF_P + 'uniform float uOp; varying float vA; void main(){ ' + GL_LOGF + ' gl_FragColor = vec4(vec3(1.0), vA * uOp); }' }));
    this.trail.frustumCulled = false; this.trail.visible = false; C.scene.add(this.trail);
    this.next = 6; this.on = false; S.tickers.push((dt, t) => this.step(dt, t));
  },
  step(dt, t) {
    if (!this.on) { if ((this.next -= dt) > 0) return; this.on = true; const a = Math.random() * 6.28; this.dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); this.pos = new THREE.Vector3(30, 340 + Math.random() * 120, -70).addScaledVector(this.dir, -1400); this.hist.length = 0; this.m.visible = true; this.trail.visible = true; this.m.rotation.set(0, Math.atan2(this.dir.x, this.dir.z), 0); }
    this.pos.addScaledVector(this.dir, 72 * dt); this.m.position.copy(this.pos);
    const blink = (t % 1.2) < 0.12; this.lights[2].material.opacity = blink ? 1 : 0; this.lights[0].material.opacity = this.lights[1].material.opacity = 0.4 + 0.6 * U.uNight.value;
    const side = new THREE.Vector3(this.dir.z, 0, -this.dir.x);
    if (!this._acc || (this._acc += dt) > 0.25) { this._acc = 0.0001; this.hist.unshift([this.pos.clone().addScaledVector(side, 7).addScaledVector(this.dir, -1), this.pos.clone().addScaledVector(side, -7).addScaledVector(this.dir, -1)]); if (this.hist.length > this.NP) this.hist.pop(); }
    const P = this.trail.geometry.attributes.position.array, A = this.trail.geometry.attributes.aA.array, NP = this.NP;
    for (let s = 0; s < 2; s++) for (let i = 0; i < NP; i++) { const h = this.hist[Math.min(i, this.hist.length - 1)]; if (!h) continue; const p = h[s], age = i / NP, w = 0.6 + age * 7, o = (s * NP + i) * 2; P.set([p.x - side.x * w, p.y + 0.3, p.z - side.z * w], o * 3); P.set([p.x + side.x * w, p.y + 0.3, p.z + side.z * w], (o + 1) * 3); const al = i === 0 ? 0 : (1 - age) * (1 - age) * (i < 3 ? i / 3 : 1); A[o] = al; A[o + 1] = al; }
    this.trail.geometry.attributes.position.needsUpdate = true; this.trail.geometry.attributes.aA.needsUpdate = true;
    this.trail.material.uniforms.uOp.value = 0.55 * (1 - U.uNight.value) * (1 - U.uGrey.value * 0.8);
    if (this.pos.distanceTo(new THREE.Vector3(30, this.pos.y, -70)) > 1500) { this.on = false; this.m.visible = false; this.trail.visible = false; this.next = 35 + Math.random() * 50; }
  },
};

/* ════════════════════ FIREWORKS (hearts too) ════════════════════ */
const Fireworks = {
  build() {
    const N = ULTRA() ? 5000 : 2200; this.N = N;
    const g = new THREE.BufferGeometry(); this.pos = new Float32Array(N * 3); this.col = new Float32Array(N * 3); this.al = new Float32Array(N); this.sz = new Float32Array(N);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.col, 3)); g.setAttribute('aA', new THREE.BufferAttribute(this.al, 1)); g.setAttribute('aS', new THREE.BufferAttribute(this.sz, 1));
    this.pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, extensions: { fragDepth: true }, uniforms: { uScale: { value: 800 } },
      vertexShader: GL_LOGV_P + 'attribute float aA; attribute float aS; attribute vec3 color; varying vec3 vC; varying float vA; uniform float uScale; void main(){ vC = color; vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aS * uScale / max(-mv.z, 1.0); gl_Position = projectionMatrix * mv; ' + GL_LOGV + '}',
      fragmentShader: GL_LOGF_P + 'varying vec3 vC; varying float vA; void main(){ ' + GL_LOGF + ' vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard; float k = smoothstep(0.5, 0.0, r); gl_FragColor = vec4(vC * (k * 1.4 + pow(k, 6.0)), vA * k); }' }));
    this.pts.frustumCulled = false; C.scene.add(this.pts);
    this.vel = new Float32Array(N * 3); this.life = new Float32Array(N); this.max = new Float32Array(N); this.kind = new Uint8Array(N); this.base = new Float32Array(N * 3); this.cursor = 0; this.shells = []; this.show = 0; this.auto = 0;
    if (ULTRA()) { this.flash = new THREE.PointLight(0xffffff, 0, 420, 1.2); this.flash.position.set(-150, 90, -40); C.scene.add(this.flash); }
    S.tickers.push((dt, t) => this.step(dt, t));
    C.menuExtras.push(() => ({ label: '🎆  Fireworks over the sea', run: () => { this.show = 45; C.toast('🎆  A fireworks show, just for you two. Look over the sea!', 3400); } }));
  },
  emit(x, y, z, vx, vy, vz, c, life, size, kind) { const i = this.cursor; this.cursor = (this.cursor + 1) % this.N; this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3); this.base.set([c.r, c.g, c.b], i * 3); this.life[i] = life; this.max[i] = life; this.sz[i] = size; this.kind[i] = kind || 0; },
  launch(special) {
    const x = RR(-240, -170), z = clamp(C.player.z + RR(-80, 60), -190, 80); if (Math.hypot(x - ISLE.x, z - ISLE.z) < 18) return;
    const types = ['peony', 'peony', 'ring', 'willow', 'heart', 'crackle', 'palm']; const type = special || RP(types);
    this.shells.push({ x, y: 1, z, vy: RR(40, 50), fuse: RR(1.4, 1.9), type, hue: Math.random() });
    this.sound('launch', x, z);
  },
  burst(s) {
    const c = new THREE.Color(), c2 = new THREE.Color(), n = s.type === 'heart' ? 180 : s.type === 'willow' ? 160 : 220, sp = RR(22, 30);
    c.setHSL(s.hue, 0.9, 0.62); c2.setHSL((s.hue + 0.12) % 1, 0.95, 0.65);
    const cam = C.camera.position, to = new THREE.Vector3(cam.x - s.x, 0, cam.z - s.z).normalize(), right = new THREE.Vector3(to.z, 0, -to.x);
    for (let i = 0; i < n; i++) {
      let vx, vy, vz, col = i % 3 ? c : c2, life = RR(1.7, 2.6), size = 2.3, kind = 0;
      if (s.type === 'heart') { const t = i / n * Math.PI * 2, hx = 16 * Math.pow(Math.sin(t), 3), hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t), k = sp / 11; vx = right.x * hx * k; vz = right.z * hx * k; vy = hy * k + 2; col = c.setHSL(0.95, 0.85, 0.65); life = 2.6; size = 2.6; kind = 3; }
      else if (s.type === 'ring') { const t = i / n * Math.PI * 2; vx = (right.x * Math.cos(t)) * sp; vz = (right.z * Math.cos(t)) * sp; vy = Math.sin(t) * sp; }
      else { const u = Math.random() * 2 - 1, th = Math.random() * 6.28, r = Math.sqrt(1 - u * u), m = sp * (s.type === 'palm' ? RR(0.5, 1.1) : RR(0.86, 1.0)); vx = r * Math.cos(th) * m; vy = u * m; vz = r * Math.sin(th) * m; }
      if (s.type === 'willow') { col = c.setRGB(1, 0.75, 0.35); life = RR(3.2, 4.2); kind = 1; size = 1.9; }
      if (s.type === 'crackle') { kind = 2; col = c.setRGB(1, 0.95, 0.8); }
      this.emit(s.x, s.y, s.z, vx, vy, vz, col, life, size, kind);
    }
    if (this.flash) { this.flash.color.copy(c); this.flash.position.set(s.x, s.y, s.z); this.flash.intensity = 2.4; }
    this.sound('boom', s.x, s.z);
  },
  sound(kind, x, z) {
    const a = C.actx; if (!a || a.state !== 'running' || !C.player.out) return;
    try {
      const d = Math.hypot(C.player.x - x, C.player.z - z), when = a.currentTime + (kind === 'boom' ? d / 343 : 0), vol = clamp(70 / (d + 30), 0.05, 0.9) * (kind === 'boom' ? 0.6 : 0.12);
      const len = kind === 'boom' ? 1.4 : 1.1, buf = a.createBuffer(1, a.sampleRate * len, a.sampleRate), ch = buf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) { const t = i / a.sampleRate; ch[i] = (Math.random() * 2 - 1) * (kind === 'boom' ? Math.exp(-t * 4) : Math.exp(-t * 2.5) * Math.min(1, t * 8)); }
      const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = buf; f.type = kind === 'boom' ? 'lowpass' : 'bandpass'; f.frequency.value = kind === 'boom' ? 420 : 2400; f.Q.value = kind === 'boom' ? 0.6 : 2; g.gain.value = vol;
      s.connect(f); f.connect(g); g.connect(a.destination); s.start(when);
    } catch (e) {}
  },
  wants(dt) {
    const TP = window.TownPlus, h = S.hour, night = U.uNight.value > 0.6, md = TP && TP.Clock ? TP.Clock.md() : '';
    const special = md === '02-23' || md === '02-14' || md === '12-31' || md === '01-01', weekend = TP && TP.Clock ? (TP.Clock.day() === 5 || TP.Clock.day() === 6) : false;
    if (this.show > 0) { this.show -= dt; return this.show < 6 ? 0.18 : 1.4; }
    if (!night || !C.player.out || (TP && TP.Weather && TP.Weather.k.rain > 0.4)) return 0;
    if (special) return 1.8; if (weekend && h >= 20 && h < 23.5) return 3.2; return 40;
  },
  step(dt, t) {
    const every = this.wants(dt); if (every > 0 && (this.auto -= dt) <= 0) { this.auto = every * RR(0.6, 1.4); const md = window.TownPlus && TownPlus.Clock ? TownPlus.Clock.md() : ''; this.launch(md === '02-23' || md === '02-14' ? (R() < 0.45 ? 'heart' : null) : null); if (this.show > 0 && this.show < 6) for (let k = 0; k < 3; k++) this.launch(); }
    this.shells = this.shells.filter((s) => { s.fuse -= dt; s.vy -= 9.8 * dt * 0.6; s.y += s.vy * dt; const tc = new THREE.Color(1, 0.8, 0.5); this.emit(s.x + RR(-0.2, 0.2), s.y, s.z + RR(-0.2, 0.2), RR(-0.5, 0.5), -2, RR(-0.5, 0.5), tc, 0.5, 0.9, 1); if (s.fuse <= 0) { this.burst(s); return false; } return true; });
    const N = this.N, P = this.pos, V = this.vel; let live = 0;
    for (let i = 0; i < N; i++) {
      if (this.life[i] <= 0) { if (this.al[i] !== 0) { this.al[i] = 0; } continue; } live++;
      const k = this.kind[i], drag = k === 1 ? 0.965 : k === 3 ? 0.955 : 0.975, grav = k === 1 ? 4.5 : k === 3 ? 2.2 : 6.5;
      this.life[i] -= dt; V[i * 3] *= Math.pow(drag, dt * 60); V[i * 3 + 1] = V[i * 3 + 1] * Math.pow(drag, dt * 60) - grav * dt; V[i * 3 + 2] *= Math.pow(drag, dt * 60);
      P[i * 3] += V[i * 3] * dt; P[i * 3 + 1] += V[i * 3 + 1] * dt; P[i * 3 + 2] += V[i * 3 + 2] * dt;
      const f = clamp(this.life[i] / this.max[i], 0, 1); let a = Math.min(1, f * 1.6); if (k === 2) a *= Math.random() < 0.5 ? 1 : 0.1;
      this.al[i] = a; const w = k === 1 ? f : 1; this.col[i * 3] = this.base[i * 3] * (0.6 + 0.4 * w); this.col[i * 3 + 1] = this.base[i * 3 + 1] * (0.5 + 0.5 * w); this.col[i * 3 + 2] = this.base[i * 3 + 2] * (0.4 + 0.6 * w);
    }
    this.pts.visible = live > 0; if (live) { const g = this.pts.geometry; g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.attributes.aA.needsUpdate = true; g.attributes.aS.needsUpdate = true; }
    this.pts.material.uniforms.uScale.value = C.renderer.domElement.height * 0.9;
    if (this.flash) this.flash.intensity *= Math.exp(-dt * 5);
  },
};

/* ════════════════════ FIREFLIES ════════════════════ */
const Fireflies = {
  build() {
    const N = ULTRA() ? 140 : 70; this.N = N; const g = new THREE.BufferGeometry(), p = new Float32Array(N * 3); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.pts = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xd8ff7a, size: 0.32, map: GLOW, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); this.pts.frustumCulled = false; C.scene.add(this.pts);
    this.o = []; for (let i = 0; i < N; i++) this.o.push({ x: RR(-30, 30), y: RR(0.4, 3), z: RR(-30, 30), ph: Math.random() * 6.28, sp: RR(0.3, 0.8) });
    S.tickers.push((dt, t) => this.step(dt, t));
  },
  step(dt, t) {
    const k = U.uNight.value * (C.player.out ? 1 : 0) * (1 - U.uWet.value); this.pts.visible = k > 0.05; if (!this.pts.visible) return;
    const P = this.pts.geometry.attributes.position.array, px = C.player.x, pz = C.player.z;
    this.o.forEach((f, i) => { f.x += Math.sin(t * f.sp + f.ph) * dt * 0.8; f.z += Math.cos(t * f.sp * 0.8 + f.ph) * dt * 0.8; let dx = f.x, dz = f.z; if (dx > 30) f.x -= 60; if (dx < -30) f.x += 60; if (dz > 30) f.z -= 60; if (dz < -30) f.z += 60; P[i * 3] = Math.round(px / 60) * 60 + f.x; P[i * 3 + 1] = f.y + Math.sin(t * 1.3 + f.ph) * 0.4; P[i * 3 + 2] = Math.round(pz / 60) * 60 + f.z; });
    this.pts.material.opacity = k * (0.6 + 0.4 * Math.sin(t * 2.1)); this.pts.geometry.attributes.position.needsUpdate = true;
  },
};

/* ════════════════════ GLOSSY CARS (and boats): real paint that reflects the sky ════════════════════ */
const Paint = {
  env: null, mats: new Map(), last: -9, lastGrey: -1,
  build() {
    this.pmrem = new THREE.PMREMGenerator(C.renderer);
    this.envScene = new THREE.Scene();
    const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), new THREE.ShaderMaterial({ uniforms: U, side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: GL_NOISE + GL_SKY_U + GL_SKY_F + 'varying vec3 vD; void main(){ vec3 d = normalize(vD); vec3 c = tw_sky(d); c += uSunCol * smoothstep(0.995, 0.998, dot(d, uSunDir)) * 3.0 * uSunVis; if (d.y < 0.0) c = mix(c, vec3(0.32, 0.36, 0.3) * (0.3 + 0.7 * (1.0 - uNight)), smoothstep(0.0, -0.15, d.y)); gl_FragColor = vec4(c, 1.0);\n#include <encodings_fragment>\n}' }));
    this.envScene.add(sky);
    this.refresh(true);
    const apply = () => {
      const groups = []; (C.TOWN.cars || []).forEach((c) => c && c.g && groups.push(c.g)); if (C.TOWN.myCar && C.TOWN.myCar.v) groups.push(C.TOWN.myCar.v.g); (C.TOWN.myBoats || []).forEach((b) => b && b.g && groups.push(b.g));
      if (C.TOWN.train && C.TOWN.train.cars) C.TOWN.train.cars.forEach((c) => c && c.g && groups.push(c.g));
      groups.forEach((g) => g.traverse((o) => { if (!o.isMesh || !o.material || Array.isArray(o.material) || !o.material.isMeshLambertMaterial) return; o.material = this.std(o.material); o.castShadow = true; }));
    };
    apply();
  },
  std(m) {
    if (this.mats.has(m)) return this.mats.get(m);
    const s = new THREE.MeshStandardMaterial({ map: m.map || null, color: m.map ? 0xffffff : m.color, vertexColors: !!m.vertexColors, roughness: 0.32, metalness: 0.15, envMap: this.env, envMapIntensity: 1.0, side: m.side, transparent: m.transparent, opacity: m.opacity, alphaTest: m.alphaTest || 0 });
    this.mats.set(m, s); return s;
  },
  refresh(force) {
    if (!force && Math.abs(S.e - this.last) < 0.025 && Math.abs(U.uGrey.value - this.lastGrey) < 0.08) return; this.last = S.e; this.lastGrey = U.uGrey.value;
    try { const rt = this.pmrem.fromScene(this.envScene, 0, 0.1, 200); const old = this.envRT; this.envRT = rt; this.env = rt.texture; this.mats.forEach((s) => { s.envMap = this.env; s.envMapIntensity = lerp(0.35, 1.0, S.dayK); s.needsUpdate = !old; }); if (old) old.dispose(); } catch (e) { console.warn('[world] env', e); }
  },
};

/* ════════════════════ SHADOWS: the sun casts real shadows from buildings and trees (Ultra) ════════════════════ */
const Shadows = {
  on: false, wide: false,
  build() {
    if (GFX.want === 'off') return; this.mid = !ULTRA(); if (this.mid && MOBILE) return;
    const bb = new THREE.Box3(); C.castle.town.updateMatrixWorld(true);
    const mark = (root) => root.traverse((o) => { if (!(o.isMesh || o.isInstancedMesh) || o.isSkinnedMesh || !o.material || Array.isArray(o.material) || o.material.transparent || !o.material.visible) return; const g = o.geometry; if (!g) return; if (!g.boundingBox) g.computeBoundingBox(); bb.copy(g.boundingBox).applyMatrix4(o.matrixWorld); if (bb.max.y - bb.min.y > 0.45) o.castShadow = true; });
    mark(C.castle.town); (C.castle.shells || []).forEach((m) => mark(m));
    this.on = true; GFX.bigShadows = true;
  },
  pre() {
    if (!C.PREM || !C.PREM.shadows) return; const sun = C.sun, out = S.out > 0.5, cam = sun.shadow.camera, want = out && GFX.bigShadows;
    if (this.on && !this.sized && C.PREM.sunSet) { this.sized = true; const px = this.mid ? 1536 : 2048; if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } sun.shadow.mapSize.set(px, px); }
    if (want !== this.wide) { this.wide = want; const r = want ? (this.mid ? 38 : 48) : 7; cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r; cam.near = 0.5; cam.far = want ? 220 : 40; cam.updateProjectionMatrix(); sun.shadow.bias = want ? -0.0004 : -0.0006; sun.shadow.normalBias = want ? 0.05 : 0.03; }
    if (!out) return;
    const p = C.player, L = U.uLightDir.value, px = Math.round(p.x / 2) * 2, pz = Math.round(p.z / 2) * 2;
    const D = this.wide ? 110 : 18; sun.target.position.set(px, p.y, pz); sun.position.set(px + L.x * D, p.y + Math.max(L.y, 0.18) * D, pz + L.z * D); sun.target.updateMatrixWorld();
  },
};

/* ════════════════════ POST: bloom, a filmic grade, sun glare (Ultra, desktop) ════════════════════ */
const Post = {
  on: false, busy: false,
  build() {
    const r = C.renderer; if (!ULTRA() || !r.capabilities.isWebGL2 || !THREE.WebGLMultisampleRenderTarget) return;
    const sz = r.getDrawingBufferSize(new THREE.Vector2()); this.size = sz.clone();
    this.rt = new THREE.WebGLMultisampleRenderTarget(sz.x, sz.y, { format: THREE.RGBAFormat, stencilBuffer: true }); this.rt.samples = 4;
    const mk = (d) => new THREE.WebGLRenderTarget(Math.max(1, sz.x / d | 0), Math.max(1, sz.y / d | 0), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat });
    this.b2 = mk(2); this.q1 = mk(4); this.q2 = mk(4); this.e1 = mk(8); this.e2 = mk(8);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.qs = new THREE.Scene(); this.qs.add(this.quad); this.quad.frustumCulled = false;
    const V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    this.mBright = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, th: { value: 0.72 } }, vertexShader: V, depthTest: false, depthWrite: false,
      fragmentShader: 'uniform sampler2D t; uniform float th; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb; float l = max(c.r, max(c.g, c.b)); float k = smoothstep(th, th + 0.25, l); gl_FragColor = vec4(c * k, 1.0); }' });
    this.mBlur = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, dir: { value: new THREE.Vector2() } }, vertexShader: V, depthTest: false, depthWrite: false,
      fragmentShader: 'uniform sampler2D t; uniform vec2 dir; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb * 0.2270; c += (texture2D(t, vUv + dir * 1.3846).rgb + texture2D(t, vUv - dir * 1.3846).rgb) * 0.3162; c += (texture2D(t, vUv + dir * 3.2308).rgb + texture2D(t, vUv - dir * 3.2308).rgb) * 0.0703; gl_FragColor = vec4(c, 1.0); }' });
    this.mCopy = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: V, depthTest: false, depthWrite: false, fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = texture2D(t, vUv); }' });
    this.mComp = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, b1: { value: null }, b2: { value: null }, br: { value: null }, k: { value: 1 }, sunUV: { value: new THREE.Vector3(0.5, 0.5, 0) }, sunC: { value: new THREE.Color() }, tint: { value: new THREE.Color(1, 1, 1) }, aspect: { value: 1 }, night: { value: 0 } },
      vertexShader: V, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D t; uniform sampler2D b1; uniform sampler2D b2; uniform sampler2D br; uniform float k; uniform vec3 sunUV; uniform vec3 sunC; uniform vec3 tint; uniform float aspect; uniform float night; varying vec2 vUv;
        float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){
          vec3 c = texture2D(t, vUv).rgb;
          vec3 bl = texture2D(b1, vUv).rgb * 0.55 + texture2D(b2, vUv).rgb * 0.85;
          vec3 g = c + bl * mix(0.0, mix(0.32, 0.95, night), k);
          // sun glare and soft lens ghosts, only when the sun is actually visible on screen
          if (sunUV.z > 0.0) {
            float occ = clamp(texture2D(br, sunUV.xy).g * 1.6, 0.0, 1.0) * sunUV.z;
            vec2 d = vUv - sunUV.xy; d.x *= aspect; float r = length(d);
            g += sunC * (exp(-r * 6.0) * 0.32 + exp(-r * 22.0) * 0.35) * occ * k;
            vec2 axis = vec2(0.5) - sunUV.xy;
            for (int i = 1; i < 4; i++) { vec2 gp = sunUV.xy + axis * (float(i) * 0.62); vec2 q = vUv - gp; q.x *= aspect; float rr = length(q); g += sunC * vec3(0.6, 0.8, 1.0) * smoothstep(0.06 + float(i) * 0.02, 0.0, rr) * 0.05 * occ * k; }
          }
          vec3 over = max(g - 0.82, 0.0); vec3 graded = min(g, 0.82) + over / (1.0 + over / 0.18);   // soft shoulder, never above 1
          float l = dot(graded, vec3(0.2126, 0.7152, 0.0722));
          graded = mix(vec3(l), graded, 1.06);                                   // a touch more colour
          graded = graded * tint;
          graded = clamp(graded, 0.0, 1.0); graded = mix(graded, graded * graded * (3.0 - 2.0 * graded), 0.22);    // gentle S-curve
          vec2 vq = vUv - 0.5; float vig = 1.0 - dot(vq, vq) * 0.62;
          graded *= mix(1.0, vig, 0.9);
          vec3 outc = mix(c + bl * 0.0, graded, k);
          outc += (rnd(vUv * 917.0) - 0.5) / 255.0;
          gl_FragColor = vec4(outc, 1.0);
        }` });
    this.on = true; GFX.post = true;
  },
  pass(mat, src, dst, w, h) { if (mat.uniforms.t) mat.uniforms.t.value = src; this.quad.material = mat; C.renderer.setRenderTarget(dst); this.orig.call(C.renderer, this.qs, this.cam); },
  render(scene, camera) {
    const r = C.renderer, sz = r.getDrawingBufferSize(this._v || (this._v = new THREE.Vector2()));
    if (sz.x !== this.size.x || sz.y !== this.size.y) { this.size.copy(sz); this.rt.setSize(sz.x, sz.y); this.b2.setSize(sz.x / 2 | 0, sz.y / 2 | 0); this.q1.setSize(sz.x / 4 | 0, sz.y / 4 | 0); this.q2.setSize(sz.x / 4 | 0, sz.y / 4 | 0); this.e1.setSize(sz.x / 8 | 0, sz.y / 8 | 0); this.e2.setSize(sz.x / 8 | 0, sz.y / 8 | 0); }
    r.setRenderTarget(this.rt); this.orig.call(r, scene, camera);
    this.mBright.uniforms.th.value = lerp(0.9, 0.62, U.uNight.value);
    this.pass(this.mBright, this.rt.texture, this.b2);
    this.pass(this.mCopy, this.b2.texture, this.q1);
    this.mBlur.uniforms.dir.value.set(1 / this.q1.width, 0); this.pass(this.mBlur, this.q1.texture, this.q2);
    this.mBlur.uniforms.dir.value.set(0, 1 / this.q1.height); this.pass(this.mBlur, this.q2.texture, this.q1);
    this.pass(this.mCopy, this.q1.texture, this.e1);
    this.mBlur.uniforms.dir.value.set(1.6 / this.e1.width, 0); this.pass(this.mBlur, this.e1.texture, this.e2);
    this.mBlur.uniforms.dir.value.set(0, 1.6 / this.e1.height); this.pass(this.mBlur, this.e2.texture, this.e1);
    const u = this.mComp.uniforms; u.b1.value = this.q1.texture; u.b2.value = this.e1.texture; u.br.value = this.b2.texture; u.k.value = S.out; u.aspect.value = sz.x / Math.max(1, sz.y); u.night.value = U.uNight.value;
    const sp = (this._sp || (this._sp = new THREE.Vector3())).copy(U.uSunDir.value).multiplyScalar(1500).add(camera.position).project(camera);
    const vis = U.uSunVis.value * (sp.z < 1 && Math.abs(sp.x) < 1.2 && Math.abs(sp.y) < 1.2 ? 1 : 0); u.sunUV.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5, vis); u.sunC.value.copy(U.uSunCol.value);
    const warm = 1 - smooth(0.05, 0.4, S.e); u.tint.value.setRGB(1 + 0.05 * warm - 0.03 * U.uNight.value, 1 + 0.01 * warm, 1 - 0.05 * warm + 0.06 * U.uNight.value);
    this.pass(this.mComp, this.rt.texture, null);
  },
};

/* ════════════════════ the render hook: last word on fog, light and sky, right before each frame ════════════════════ */
const tmpV = { v: null, c: null };
function preRender() {
  const now = performance.now(); U.uTime.value = (now - S.t0) / 1000;
  S.out = clamp(C.ENV.k * (C.KIT.inShop ? 0 : 1) * (window.__town && __town.Home && __town.Home.inside ? 0 : 1), 0, 1);
  if (window.TownLook) TownLook.setLight(S.out, S.dayK * (1 - U.uGrey.value * 0.6));
  Sky.update();
  const room = window.TownPlaces && TownPlaces.Inside && TownPlaces.Inside.cur, vis = C.ENV.k > 0.02 && !room; Sky.mesh.visible = vis; if (Ocean.mesh) Ocean.mesh.visible = vis; if (Land.mesh) Land.mesh.visible = vis;
  Sky.mesh.position.copy(C.camera.position); U.uCamPos.value.copy(C.camera.position);
  { const W = window.TownWind, dt = clamp(U.uTime.value - (S.wt || U.uTime.value), 0, 0.2); S.wt = U.uTime.value; U.uWind.value.x -= dt * (W ? W.x * 0.0009 + 0.0008 : 0.0042) ; U.uWind.value.y -= dt * (W ? W.z * 0.0009 + 0.0003 : 0.0016); }   // the clouds go where the wind goes
  if (U.uOc) { const q = Ocean.step * 4; U.uOc.value.set(Math.round(C.camera.position.x / q) * q, Math.round(C.camera.position.z / q) * q); }
  if (room) {   // inside one of the big interiors: no sunlight through the roof, softer fill, the same film curve as outdoors
    const sun = C.sun, hemi = C.hemi; if (window.TownLook) TownLook.setLight(0.999, 0); S.sunI = sun.intensity; S.hemiI = hemi.intensity; (S.sunC = S.sunC || new THREE.Color()).copy(sun.color); (S.hemiC = S.hemiC || new THREE.Color()).copy(hemi.color); (S.hemiG = S.hemiG || new THREE.Color()).copy(hemi.groundColor); S.saved = true;
    sun.intensity = 0.2; hemi.intensity = room.fillLight || 0.74; hemi.color.setRGB(1, 0.96, 0.9); hemi.groundColor.setRGB(0.62, 0.56, 0.5); if (room.light) room.light(sun, hemi); return;
  }
  if (!vis) return;
  // fog: the horizon colour in the direction you are looking, stretched far on a clear day
  const fog = C.scene.fog, cam = C.camera, v = tmpV.v || (tmpV.v = new THREE.Vector3()), fc = tmpV.c || (tmpV.c = new THREE.Color());
  cam.getWorldDirection(v); v.y = 0; if (v.lengthSq() < 1e-4) v.set(0, 0, -1); v.normalize(); Sky.horizonIn(v, fc);
  const k = C.ENV.k; fog.color.lerp(fc, k); C.scene.background.copy(fog.color);
  const far0 = fog.far, near0 = fog.near, far1 = far0 + Math.pow(clamp(far0 / 380, 0, 1), 2) * 900, near1 = near0 * 1.9;
  fog.far = lerp(far0, far1, k); fog.near = lerp(near0, near1, k);
  const mist = S.mist = window.TownPlus && TownPlus.Weather ? smooth(0.08, 1, TownPlus.Weather.k.fog || 0) * k : 0; U.uMist.value = mist * 0.94;
  if (mist > 0.01) { const f = fog.color, g = (f.r + f.g + f.b) / 3; f.r = lerp(f.r, g * 0.95, 0.72 * mist); f.g = lerp(f.g, g * 0.97, 0.72 * mist); f.b = lerp(f.b, g, 0.72 * mist); C.scene.background.copy(f); fog.near = lerp(fog.near, 1.5, mist); fog.far = lerp(fog.far, 84, mist); } U.uMistC.value.copy(fog.color);
  if (U.uOFogCol) { U.uOFogCol.value.copy(fog.color); U.uOFog.value.set(fog.near * 1.2, Math.max(fog.far * 1.35, lerp(300, 96, mist))); }
  if (Land.cityMat) Land.cityMat.uniforms.uCityFog.value.copy(fog.color);
  // light: richer sun, softer fill, tinted by the time of day (put back after the frame)
  const sun = C.sun, hemi = C.hemi; S.sunI = sun.intensity; S.hemiI = hemi.intensity; S.sunC = S.sunC || new THREE.Color(); S.sunC.copy(sun.color); S.hemiC = S.hemiC || new THREE.Color(); S.hemiC.copy(hemi.color); S.hemiG = S.hemiG || new THREE.Color(); S.hemiG.copy(hemi.groundColor); S.saved = true;
  const day = S.dayK * (1 - U.uGrey.value * 0.6);
  sun.intensity *= lerp(1, lerp(1.0, 1.45, day), k); hemi.intensity *= lerp(1, lerp(1.0, 0.8, day), k); if (TownWorld.flood > 0.01) { const f = TownWorld.flood * (1 - day); hemi.intensity += (1.15 - hemi.intensity) * f; hemi.color.lerp(new THREE.Color(0.9, 0.95, 1), f); hemi.groundColor.lerp(new THREE.Color(0.42, 0.44, 0.46), f); }
  sun.color.lerp(U.uSunCol.value, 0.55 * k * S.dayK);
  hemi.color.lerp(fc.clone().lerp(U.uZenith.value, 0.5).multiplyScalar(1.25), 0.28 * k); hemi.groundColor.lerp(new THREE.Color(0x6f7f55), 0.3 * k);
  Shadows.pre();
}
function postRender() {
  if (!S.saved) return; S.saved = false; const sun = C.sun, hemi = C.hemi;
  sun.intensity = S.sunI; hemi.intensity = S.hemiI; sun.color.copy(S.sunC); hemi.color.copy(S.hemiC); hemi.groundColor.copy(S.hemiG);
}
function hookRender() {
  const r = C.renderer, orig = r.render; Post.orig = orig;
  r.render = function (scene, camera) {
    if (scene !== C.scene || camera !== C.camera || r.getRenderTarget() !== null || Post.busy) return orig.call(r, scene, camera);
    try { preRender(); } catch (e) { if (!TW._e1) { TW._e1 = 1; console.warn('[world] pre', e); } }
    try {
      if (Post.on && GFX.post && S.out > 0.02) { Post.busy = true; Post.render(scene, camera); Post.busy = false; }
      else orig.call(r, scene, camera);
    } catch (e) { Post.busy = false; Post.on = false; console.warn('[world] post off', e); r.setRenderTarget(null); orig.call(r, scene, camera); }
    try { postRender(); } catch (e) {}
  };
}

/* ── keep it smooth: if a frame takes too long outdoors, ease off the heaviest bits (for this visit only) ── */
const Guard = {
  t: 0, low: 0, step(dt) {
    if (!GFX.guard || !ULTRA() || S.out < 0.9) { this.low = 0; return; } const fps = window.__fps || 60;
    if (fps < 24) this.low += dt; else this.low = Math.max(0, this.low - dt * 0.5);
    if (this.low > 8) { this.low = 0; if (GFX.post) { GFX.post = false; C.toast('✨  Graphics eased a little to keep things smooth', 2600); } else if (GFX.bigShadows) { GFX.bigShadows = false; } }
  },
};

/* ── the graphics picker ── */
function openGfx() {
  const sheet = C.mk('div', 'sheet glass'); sheet.append(C.mk('h2', '', '✨  Graphics'));
  sheet.append(C.mk('p', 'sub', 'Ultra has sharp shadows, glow and the richest sky. High is lighter, for phones. Off keeps the whole town and switches the effects off, for the coolest and smoothest ride.'));
  { const g = window.TownPerf && TownPerf.gpu; if (g && g.integrated) sheet.append(C.mk('p', 'sub', '💡  Your browser is drawing this on the power-saving Intel graphics chip. If this computer also has an NVIDIA or AMD card, open Windows Settings, System, Display, Graphics, add your browser there and choose High performance, then restart it. Everything gets much smoother.')); }
  const row = C.mk('div', 'srow');
  [['ultra', '🌋  Ultra'], ['high', '🌤  High'], ['off', '🪶  Off'], ['classic', '🧱  Classic small town']].forEach(([k, l]) => row.append(C.btn(l + (GFX.want === k ? '  ✓' : ''), () => { LSset('gfx', k); C.closeOverlay(); C.toast('Reloading with ' + l.replace(/^\S+\s+/, '') + ' graphics…', 1800); setTimeout(() => location.reload(), 700); }, GFX.want === k ? 'pbtn' : 'pbtn ghost')));
  sheet.append(row); sheet.append(C.btn('Done', C.closeOverlay, 'pbtn ghost')); C.openOverlay(sheet);
}

/* ════════════════════ start ════════════════════ */
TW.init = async function (api) {
  C = api; THREE = api.THREE;
  C.menuExtras.push(() => ({ label: '✨  Graphics: ' + (GFX.want === 'ultra' ? 'Ultra' : GFX.want === 'high' ? 'High' : GFX.want === 'off' ? 'Off' : 'Classic'), run: openGfx }));
  if (GFX.want === 'classic') return;
  GLOW = glowTex();
  const step = (name, fn) => { try { fn(); } catch (e) { console.warn('[world] ' + name, e); } };
  step('sky', () => Sky.build());
  if (!Sky.mesh) return;
  step('ocean', () => Ocean.build());
  step('ground', () => Ground.build());
  step('land', () => Land.build());
  step('blinks', () => Blinks.build());
  step('wheel', () => Wheel.build());
  step('balloons', () => Balloons.build());
  step('lighthouse', () => Lighthouse.build());
  step('beach', () => Beach.build());
  step('birds', () => Birds.build());
  step('dolphins', () => Dolphins.build());
  step('plane', () => Plane.build());
  step('fireworks', () => Fireworks.build());
  step('fireflies', () => Fireflies.build());
  step('shadows', () => Shadows.build());
  step('post', () => Post.build());
  step('update', () => Sky.update());
  step('paint', () => Paint.build());
  hookRender();
  // new places to visit, listed with the other outdoor spots in the menu
  try {
    const T = C.TELE, at = (() => { let i = -1; T.forEach((t, j) => { if (t.grp === 'Outside') i = j; }); return i + 1; })();
    const add = []; if (Wheel.ok) add.push({ id: 'tw_wheel', grp: 'Outside', label: '🎡  The Sky Wheel', x: WHEEL.x - 8, z: WHEEL.z, yaw: -Math.PI / 2, fl: 0 });
    if (Balloons.mine) add.push({ id: 'tw_balloon', grp: 'Outside', label: '🎈  Balloon field', x: FIELD.x - 4, z: FIELD.z + 0.5, yaw: -Math.PI / 2, fl: 0 });
    add.push({ id: 'tw_beach', grp: 'Outside', label: '🏖  Beach & lighthouse', x: C.SEA_X2 + 7, z: 36, yaw: Math.PI / 2, fl: 0 });
    if (at > 0) T.splice(at, 0, ...add);
  } catch (e) { console.warn('[world] tele', e); }
  C.frameHooks.push((dt, now) => { const t = U.uTime.value; dt = Math.min(dt, 0.1); for (let i = 0; i < S.tickers.length; i++) { try { S.tickers[i](dt, t); } catch (e) { if (!S.tickers[i]._e) { S.tickers[i]._e = 1; console.warn('[world] tick', e); } } } Guard.step(dt); });
  C.slowHooks.push(() => { try { if (S.out > 0.5) Paint.refresh(false); } catch (e) {} });
  TW.terrainH = terrainH; TW.glow = () => GLOW; let SOFT = null; TW.softGlow = () => { if (SOFT) return SOFT; const [cv, g] = C.mkCanvas(128, 128), q = g.createRadialGradient(64, 64, 0, 64, 64, 63); [[0, 0.62], [0.2, 0.56], [0.45, 0.33], [0.7, 0.11], [0.88, 0.025], [1, 0]].forEach(([a, o]) => q.addColorStop(a, 'rgba(255,255,255,' + o + ')')); g.fillStyle = q; g.fillRect(0, 0, 128, 128); return (SOFT = C.canvasTex(cv)); };   /* the wide, even pool of light a street lamp throws */
  TW.parts = { Sky, Ocean, Land, Wheel, Balloons, Lighthouse, Beach, Birds, Dolphins, Plane, Fireworks, Fireflies, Paint, Shadows, Post };
  window.__world = TW;
};
})();
