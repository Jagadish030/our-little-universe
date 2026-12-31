/* Paper with torn edges and gold foil, worked out as light on a surface */
window.createPaper = function () {
    'use strict';
    const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false }); if (!gl) return null;
    const V = '#version 300 es\nin vec2 a; out vec2 v; void main(){ v = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }';
    const N = `#version 300 es
    precision highp float; in vec2 v; out vec4 o; uniform vec2 size;
    float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5; } return s; }
    `;
    const PAPER = N + `
    uniform vec3 base, core; uniform float seed, torn; uniform vec3 bulb[64]; uniform int bulbs;
    float fibre(vec2 p){ float s = 0.; for (int k = 0; k < 3; k++) { float a = float(k) * 1.13 + .4; mat2 m = mat2(cos(a), sin(a), -sin(a), cos(a)); vec2 q = m * p * vec2(.045, .62) + float(k) * 31. + fbm(p * .02) * 3.; s += smoothstep(.77, .93, noise(q)); } return s; }
    float tall(vec2 p){ return fbm(p * .11) * 1.5 + fbm(p * .55) * .75 + fibre(p) * .28 + noise(p * 1.7) * .22; }
    float edge(vec2 p){ vec2 q = min(p, size - p); float w = (fbm(p * .035 + seed) - .5) * 9. + (fbm(p * .16 + seed) - .5) * 6. + (noise(p * .9) - .5) * 1.6; float c = 11.; return (q.x < c && q.y < c ? c - length(c - q) : min(q.x, q.y)) - 4.5 + w * torn; }
    void main(){ vec2 p = vec2(v.x, 1. - v.y) * size; float d = edge(p), a = smoothstep(-.5, .6, d); if (a <= 0.) { o = vec4(0); return; } vec2 e = vec2(.8, 0); float h = tall(p + seed), rim = 1. - smoothstep(.6, 2.2 + 3.4 * noise(p * .11), d);
        vec2 n = vec2(h - tall(p + seed + e.xy), h - tall(p + seed + e.yx)) / .8; n += rim * .35 * normalize(p - size * .5);
        vec3 c = base * (.9 + .2 * fbm(p * .012 + seed)) * (1. + (h - 1.3) * .13); c = mix(c, core * (.8 + .3 * noise(p * .8)), rim * (.7 + .3 * noise(p * .3)) * .9);
        float l = 1. + dot(n, normalize(vec2(-.5, -.8))) * .3; c *= l * mix(1.14, .86, p.y / size.y);
        vec3 warm = vec3(0); for (int i = 0; i < bulbs; i++) { vec2 q = bulb[i].xy - p; float r2 = dot(q, q), z = 15.; warm += vec3(1., .52, .17) * bulb[i].z * (z * z / (r2 + z * z)) * (1. + dot(n, q) / sqrt(r2 + z * z) * .7) * 1.25; }
        vec3 al = mix(c, vec3(dot(c, vec3(.34))) * vec3(1.15, 1., .86), .55); c += (al * 1.25 + .006) * (1.3 * warm / (1.3 + warm.r)); o = vec4(pow(max(c, 0.), vec3(1. / 2.2)), 1.) * a; }`;
    const FOIL = N + `
    uniform sampler2D m; uniform vec2 tilt; uniform vec3 fire; uniform float px;
    float M(vec2 u){ return texture(m, u).r; }
    void main(){ float a = texture(m, v).a; vec2 p = v * size, e = 1.3 / size; float h = M(v); vec2 n = vec2(M(v - vec2(e.x, 0)) - M(v + vec2(e.x, 0)), M(v - vec2(0, e.y)) - M(v + vec2(0, e.y))) * 1.1;
        vec2 cr = vec2(fbm(p * .07) - .5, fbm(p * .07 + 40.) - .5) * .55 + vec2(noise(p * .8) - .5, noise(p * .8 + 9.) - .5) * .16; vec2 g = n * 1.7 + cr + tilt; float r = g.x * .75 + g.y * 1.15 + v.x * 1.15 + v.y * .7;
        float s = .5 + .5 * sin(r * 6.2), k = pow(s, 2.2), hi = pow(s, 13.); vec3 c = mix(vec3(.25, .135, .045), vec3(.8, .5, .17), k) + vec3(1., .84, .52) * hi * 1.05; c += fire * (.18 + k * .8);
        float wear = smoothstep(.12, .2, fbm(p * .5) + .08); c = pow(c, vec3(1. / 2.2)); float b = smoothstep(.3, .62, a) * wear;
        /* the dent the press leaves around the letters */
        float dent = clamp((M(v + vec2(0, e.y * 1.7)) - h) * .9, 0., .5) * (1. - b); o = vec4(c * b, b + dent * .65); }`;
    const make = (f) => { const p = gl.createProgram(); [[gl.VERTEX_SHADER, V], [gl.FRAGMENT_SHADER, f]].forEach(([k, s]) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); return { p, u: (n) => gl.getUniformLocation(p, n) }; };
    const A = make(PAPER), B = make(FOIL), b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const lin = (hex) => [1, 3, 5].map((i) => (parseInt(hex.substr(i, 2), 16) / 255) ** 2.2);
    function show(to, w, h) { cv.width = w; cv.height = h; gl.viewport(0, 0, w, h); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); if (to.width !== w || to.height !== h) { to.width = w; to.height = h; } const g = to.getContext('2d'); g.clearRect(0, 0, w, h); g.drawImage(cv, 0, 0); }
    function sheet(to, { base, core, seed = 1, torn = 1, bulbs = [] }) { const r = to.offsetWidth, t = to.offsetHeight; if (!r || !t) return; const k = Math.min(window.devicePixelRatio || 1, 2, 3800 / t); gl.useProgram(A.p); gl.uniform2f(A.u('size'), r, t); gl.uniform3fv(A.u('base'), lin(base)); gl.uniform3fv(A.u('core'), lin(core)); gl.uniform1f(A.u('seed'), seed); gl.uniform1f(A.u('torn'), torn); const l = new Float32Array(192); bulbs.slice(0, 64).forEach((x, i) => l.set(x, i * 3)); gl.uniform3fv(A.u('bulb'), l); gl.uniform1i(A.u('bulbs'), Math.min(64, bulbs.length)); show(to, Math.round(r * k), Math.round(t * k)); }
    const tex = gl.createTexture(); let fw = 0, fh = 0;
    /* the shape of the letters: sharp in one channel, soft in the other for the pressed edge */
    function letters(to, paint) { const k = Math.min(window.devicePixelRatio || 1, 2); fw = Math.round(to.offsetWidth * k); fh = Math.round(to.offsetHeight * k); if (!fw || !fh) return; const one = document.createElement('canvas'); one.width = fw; one.height = fh; const g = one.getContext('2d'); g.fillStyle = '#fff'; g.scale(k, k); paint(g, fw / k, fh / k); const two = document.createElement('canvas'); two.width = fw; two.height = fh; const s = two.getContext('2d', { willReadFrequently: true }); s.fillStyle = '#000'; s.fillRect(0, 0, fw, fh); s.filter = `blur(${1.5 * k}px)`; s.drawImage(one, 0, 0); const D = s.getImageData(0, 0, fw, fh), E = g.getImageData(0, 0, fw, fh); for (let i = 3; i < D.data.length; i += 4) D.data[i] = E.data[i];
        gl.bindTexture(gl.TEXTURE_2D, tex); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, D); [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([a, c]) => gl.texParameteri(gl.TEXTURE_2D, a, c)); }
    function foil(to, tilt, fire) { if (!fw) return; gl.useProgram(B.p); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(B.u('m'), 0); gl.uniform2f(B.u('size'), fw / 2, fh / 2); gl.uniform2f(B.u('tilt'), tilt[0], tilt[1]); gl.uniform3f(B.u('fire'), fire[0], fire[1], fire[2]); show(to, fw, fh); }
    return { sheet, letters, foil };
};
