/* The night: sky, far city, water and fireworks, all drawn live.
   Heights run from 0 (bottom of the screen) to 1 (top); widths use the same unit. */
(() => {
    'use strict';
    const QUAD = `#version 300 es
    in vec2 a; out vec2 v; void main(){ v = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }`;
    const HEAD = `#version 300 es
    precision highp float; in vec2 v; out vec4 o;
    float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.3; a *= .5; } return s; }
    `;
    const SMOKE = HEAD + `
    uniform vec4 puff[12]; uniform vec4 lamp[6]; uniform vec3 lampC[6]; uniform float asp, time;
    void main(){ vec2 p = vec2(v.x * asp, v.y); float n = fbm(p * 7. + vec2(-time * .05, time * .02)), m = fbm(p * 19. + n * 2.); float d = 0.;
        for (int i = 0; i < 12; i++) { vec2 q = p - puff[i].xy; float r = puff[i].z; q.y *= 1.25; d += puff[i].w * exp(-dot(q, q) / (r * r)) * smoothstep(.22, .8, n * .75 + m * .35); }
        d = 1. - exp(-d); vec3 l = vec3(.012, .013, .016); for (int i = 0; i < 6; i++) { vec2 q = p - lamp[i].xy; l += lampC[i] * lamp[i].w * .016 / (dot(q, q) + .012); }
        o = vec4(l * d, d); }`;
    const FADE = HEAD + `uniform sampler2D t; uniform vec3 k; void main(){ o = vec4(max(texture(t, v).rgb * k - .00002, 0.), 1.); }`;
    const STAR_V = `#version 300 es
    in vec2 a; in vec4 s; in vec4 c; uniform float asp; out vec2 q; out vec3 col; out float len;
    void main(){ vec2 d = s.zw - s.xy; float l = length(d); vec2 u = l > 1e-6 ? d / l : vec2(1, 0), n = vec2(-u.y, u.x); float w = c.w * 2.6; vec2 m = mix(s.xy, s.zw, a.x * .5 + .5) + u * a.x * w + n * a.y * w;
        q = vec2(a.x * (l * .5 + w), a.y * w) / c.w; len = l * .5 / c.w; col = c.rgb; gl_Position = vec4(m.x / asp * 2. - 1., m.y * 2. - 1., 0., 1.); }`;
    const STAR_F = `#version 300 es
    precision highp float; in vec2 q; in vec3 col; in float len; out vec4 o;
    void main(){ float x = max(abs(q.x) - len, 0.), r = x * x + q.y * q.y; o = vec4(col * exp(-r * 1.35) / (1. + len * .55), 1.); }`;
    const SCENE = HEAD + `
    uniform sampler2D trail, smoke, city, words; uniform float asp, time, h, wordsA, cityH; uniform vec4 wordsR; uniform vec4 lamp[6]; uniform vec3 lampC[6];
    void main(){ if (v.y < h - .012) { o = vec4(0); return; } float x = v.x * asp, y = v.y, t = max(y - h, 0.) / (1. - h); vec2 p = vec2(x, y);
        vec3 c = mix(vec3(.0165, .0255, .042), vec3(.0035, .0068, .0145), smoothstep(0., .75, t));
        c += vec3(.125, .066, .027) * exp(-t * 11.) * (.65 + .55 * noise(vec2(x * 3., 2.))) + vec3(.02, .019, .02) * exp(-t * 3.2);
        /* stars, fewer near the city's glow */
        vec2 g = p * 105.; vec2 id = floor(g); float s = hash(id + 3.); if (s > .935) { vec2 f = fract(g) - .5 - (vec2(hash(id + 9.), hash(id + 17.)) - .5) * .7; float b = pow(hash(id + 27.), 5.); c += mix(vec3(1., .86, .7), vec3(.75, .86, 1.), hash(id + 41.)) * (b * 1.5 + .06) * exp(-dot(f, f) * mix(150., 46., b)) * smoothstep(.04, .5, t) * (.78 + .22 * sin(time * (1. + 3. * hash(id + 5.)) + s * 900.)); }
        float cl = smoothstep(.44, .86, fbm(vec2(x * 2.1 + time * .006, t * 4.6 + 3.))); vec3 lit = vec3(.02, .015, .012) * exp(-t * 2.2);
        for (int i = 0; i < 6; i++) { vec2 q = p - lamp[i].xy; lit += lampC[i] * lamp[i].w * .0045 / (dot(q, q) + .06); }
        c = c * (1. - cl * .35) + lit * (cl * .95 + .13);
        vec4 m = texture(smoke, v); c = c * (1. - m.a * .55) + m.rgb;
        c += texture(trail, v).rgb * (1. - m.a * .25);
        vec2 w = (p - wordsR.xy) / wordsR.zw + .5; if (wordsA > 0. && w.x > 0. && w.x < 1. && w.y > 0. && w.y < 1.) c += texture(words, vec2(w.x, w.y)).a * wordsA * vec3(1.5, 1.12, .74);
        float cy = (y - h) / cityH; if (cy < 1.) { vec4 k = texture(city, vec2(v.x, max(cy, 0.))); vec3 l = k.rgb; c = mix(c, c * .16 + vec3(.0035, .0045, .0062) + lit * .12, k.a) + l * l * 2.1; }
        o = vec4(c, 1.); }`;
    const WATER = HEAD + `
    uniform sampler2D scene; uniform float asp, time, h;
    vec2 slope(vec2 p){ float e = .35; float a = noise(p), b = noise(p + vec2(e, 0)), c = noise(p + vec2(0, e)); return vec2(b - a, c - a) / e; }
    void main(){ if (v.y >= h) { o = texture(scene, v); return; } float d = h - v.y, x = v.x * asp - asp * .5, z = 1. / (d + .016); vec2 p = vec2(x * z, z);
        vec2 n = slope(p * 2.1 + vec2(time * .16, time * .55)) * .55 + slope(p * vec2(5.2, 6.8) + vec2(-time * .5, time * 1.3)) * .42 + slope(p * vec2(13., 19.) + vec2(time * 1.1, time * 2.1)) * .24 * smoothstep(.0, .12, d);
        vec3 c = vec3(0); float j = hash(v * 913. + fract(time)), W = 0.;
        for (int i = 0; i < 8; i++) { float k = (float(i) + j) / 8. - .5, w = 1. - abs(k); float yy = h + max(d + (n.y * .62 + k * .85) * (d * .8 + .012), .0015), xx = v.x + (n.x * (.012 + d * .19) + k * .006) / asp; c += texture(scene, vec2(xx, min(yy, .998))).rgb * w * step(yy, 1.02); W += w; }
        c /= W; float f = clamp(mix(.24, .8, exp(-d * 10.)) + n.y * .3, .05, 1.);
        c = c * f + vec3(.0022, .0052, .0085) * (1. - f) * 1.4; c *= mix(1., .62, smoothstep(.0, h, d)); o = vec4(c + vec3(.05, .03, .014) * exp(-d * 130.) * .35, 1.); }`;
    const DOWN = HEAD + `uniform sampler2D t; uniform vec2 px; uniform float first; vec3 s(vec2 d){ vec3 c = texture(t, v + d * px).rgb; return first > .5 ? min(c, 14.) * smoothstep(.02, .9, max(c.r, max(c.g, c.b))) : c; }
    void main(){ o = vec4((s(vec2(0)) * 4. + s(vec2(-1, -1)) + s(vec2(1, -1)) + s(vec2(-1, 1)) + s(vec2(1, 1))) / 8., 1.); }`;
    const UP = HEAD + `uniform sampler2D t; uniform vec2 px; uniform float k; vec3 s(float a, float b){ return texture(t, v + vec2(a, b) * px).rgb; }
    void main(){ o = vec4((s(-1., 0.) * 2. + s(1., 0.) * 2. + s(0., 1.) * 2. + s(0., -1.) * 2. + s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.) + s(0., 0.) * 4.) / 16. * k, 1.); }`;
    const LAST = HEAD + `uniform sampler2D t, b; uniform float time, dim, asp;
    void main(){ vec3 c = texture(t, v).rgb + texture(b, v).rgb * .2; vec2 q = v - .5; c *= 1. - dot(q, q) * .55; c *= dim; c *= 1.22; c = (c * (2.51 * c + .03)) / (c * (2.43 * c + .59) + .14); c = pow(clamp(c, 0., 1.), vec3(1. / 2.2)); c += (hash(v * 1733. + fract(time * 7.)) - .5) * .016; o = vec4(c, 1.); }`;

    window.createNight = function (canvas, { calm = false, onLift = () => { }, onBurst = () => { } } = {}) {
        const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' }); if (!gl) return null;
        const half = gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'), F = half ? [gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT] : [gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE];
        const prog = (vs, fs) => { const p = gl.createProgram(); [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([k, s]) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n.replace('[0]', '')] = gl.getUniformLocation(p, n); } return { p, u }; };
        const P = { smoke: prog(QUAD, SMOKE), fade: prog(QUAD, FADE), star: prog(STAR_V, STAR_F), scene: prog(QUAD, SCENE), water: prog(QUAD, WATER), down: prog(QUAD, DOWN), up: prog(QUAD, UP), last: prog(QUAD, LAST) };
        const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const flat = gl.createVertexArray(); gl.bindVertexArray(flat); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        const MAX = 9000, inst = new Float32Array(MAX * 8), ibuf = gl.createBuffer(), stars = gl.createVertexArray(); gl.bindVertexArray(stars); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, ibuf); gl.bufferData(gl.ARRAY_BUFFER, inst.byteLength, gl.DYNAMIC_DRAW);
        [['s', 0], ['c', 16]].forEach(([n, off]) => { const l = gl.getAttribLocation(P.star.p, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 4, gl.FLOAT, false, 32, off); gl.vertexAttribDivisor(l, 1); }); gl.bindVertexArray(null);

        let W = 1, H = 1, asp = .5, h = .34, q = 1, T = {}, cw = 0, ch = 0; const cityH = .1;
        const tex = (w, hh, f = F, d = null) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, f[0], w, hh, 0, f[1], f[2], d); for (const [a, b] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, b); return t; };
        const target = (w, hh) => { w = Math.max(2, Math.round(w)); hh = Math.max(2, Math.round(hh)); const t = tex(w, hh), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT); return { t, f, w, h: hh }; };
        const free = (x) => { if (x) { gl.deleteTexture(x.t); gl.deleteFramebuffer(x.f); } };
        const image = (t, c) => { gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); };

        /* the far shore: small and hazy, so the eye takes it for a real town */
        function paintCity() {
            const w = Math.min(2048, Math.max(900, Math.round(W * 1.2))), hh = Math.round(w / asp * cityH), c = document.createElement('canvas'); c.width = w; c.height = hh; const g = c.getContext('2d'), u = w / asp; let seed = 11; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
            const hill = (base, amp, a, k) => { g.fillStyle = `rgba(0,0,0,${a})`; g.beginPath(); g.moveTo(0, hh); for (let x = 0; x <= w; x += 4) { const t = x / u * 5 + k; g.lineTo(x, hh - u * (base + amp * (Math.sin(t * 1.1) * .5 + Math.sin(t * 2.7 + 1) * .25 + Math.sin(t * 6.1) * .08 + .5))); } g.lineTo(w, hh); g.fill(); }; hill(.02, .032, .5, 0); hill(.008, .02, .8, 4);
            const dots = []; for (let layer = 0; layer < 2; layer++) { for (let x = -.01; x < asp;) { const bw = .006 + r() * .012, centre = Math.exp(-(((x / asp - .64) / .22) ** 2)), bh = (.006 + r() * r() * .02 + centre * r() * .034) * (layer ? .75 : 1); if (r() > .22) { g.fillStyle = `rgba(0,0,0,${layer ? .95 : .72})`; g.fillRect(x * u, hh - bh * u, bw * u, bh * u); if (r() > .8) g.fillRect((x + bw / 2) * u - .5, hh - (bh + .008) * u, 1, .008 * u); for (let i = 0, n = bw * bh * 90000 * (.25 + r() * .5); i < n; i++) dots.push([x + r() * bw, r() * bh * .96, r() < .72 ? [255, 190, 112] : r() < .6 ? [255, 232, 200] : [180, 210, 235], .16 + r() * r() * .6, .55]); if (bh > .034 && r() > .4) dots.push([x + bw / 2, bh + .008, [255, 42, 26], .9, 1]); } x += bw * (.7 + r() * .7); } }
            for (let x = 0; x < asp; x += .004 + r() * .009) dots.push([x, .0014 + r() * .0028, r() < .8 ? [255, 170, 82] : [255, 236, 205], .55 + r() * .45, 1 + r() * .5]);
            for (let i = 0; i < 46 * asp / .5; i++) dots.push([r() * asp, .008 + r() * .024, [255, 186, 110], .12 + r() * .3, .6]);
            g.globalCompositeOperation = 'source-over'; dots.forEach(([x, y, k, a, s]) => { const z = Math.max(.55, s * u / 900); g.fillStyle = `rgba(${k},${a})`; g.beginPath(); g.arc(x * u, hh - y * u, z, 0, 7); g.fill(); }); return c;
        }
        const words = document.createElement('canvas'); words.width = 1024; words.height = 512; const wg = words.getContext('2d'); let wText = '', wA = 0, wGoal = 0, wBox = [0, 0, 1, 1];
        T.city = tex(2, 2, [gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE]); T.words = tex(2, 2, [gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE]);
        /* numbers hung in the sky, so the water shows them too */
        function say(text, size = 1) { if (text) { wGoal = 1; if (text !== wText) { wg.clearRect(0, 0, 1024, 512); let f = 400; wg.font = `${f}px "Foil", serif`; f = Math.min(400, f * 940 / wg.measureText(text).width); wg.font = `${f}px "Foil", serif`; wg.textAlign = 'center'; wg.textBaseline = 'alphabetic'; wg.shadowColor = 'rgba(255,255,255,.35)'; wg.shadowBlur = 16; wg.fillStyle = '#fff'; const part = text.split(':'); if (part.length === 3) part.forEach((n, i) => { const x = 170 + i * 342; wg.font = '250px "Foil", serif'; wg.fillText(n, x, 300); wg.font = '54px "Text", serif'; wg.fillText(['hours', 'minutes', 'seconds'][i], x, 392); }); else wg.fillText(text, 512, 256 + f * .34); image(T.words, words); } if (text.length < 3) wA = 1.5; const w = Math.min(asp * .9, .74) * size; wBox = [asp / 2, h + (1 - h) * .5, w, w / 2]; } else wGoal = 0; wText = text || wText; }

        function size() { cw = canvas.clientWidth; ch = canvas.clientHeight; const d = Math.min(window.devicePixelRatio || 1, 1.6) * q, k = Math.min(1, Math.sqrt(1700000 / (cw * ch * d * d))); W = Math.round(cw * d * k); H = Math.round(ch * d * k); canvas.width = W; canvas.height = H; asp = W / H; h = asp > 1 ? .3 : .35;
            ['a', 'b', 'smoke', 'scene', 'full'].forEach((n) => free(T[n])); (T.mips || []).forEach(free); T.a = target(W, H); T.b = target(W, H); T.smoke = target(W / 4, H / 4); T.scene = target(W, H); T.full = target(W, H); T.mips = [2, 4, 8, 16, 32, 64].map((n) => target(W / n, H / n)); image(T.city, paintCity()); }

        /* ══ fireworks ══ */
        const L = [], shells = [], later = [], puffs = [], lamps = []; const R = Math.random, near = () => Math.min(asp * .44, .25);
        const COL = { gold: [1, .56, .17], pale: [1, .8, .5], white: [1, .93, .82], red: [1, .13, .07], rose: [1, .28, .27], green: [.3, 1, .34], teal: [.16, .82, .78], blue: [.2, .42, 1], ember: [1, .32, .06] };
        const add = (x, y, vx, vy, c, max, o = {}) => { if (L.length < MAX - 60) L.push({ x, y, px: x, py: y, vx, vy, c, max, age: 0, drag: 1.9, g: .055, w: .00135, i: 1, ...o }); };
        const dir = () => { const z = R() * 2 - 1, a = R() * Math.PI * 2, s = Math.sqrt(1 - z * z); return [s * Math.cos(a), s * Math.sin(a), z]; };
        function lamp(x, y, c, p) { lamps.push({ x, y, c, p, t: 0 }); puffs.push({ x, y, r: .04, a: .5 * p, t: 0 }); if (puffs.length > 12) puffs.shift(); if (lamps.length > 14) lamps.shift(); }
        const KINDS = {
            peony(x, y, s, a, b) { const n = 130 * Math.min(1.25, .55 + s * .5), v = near() * 1.75 * s; for (let i = 0; i < n; i++) { const d = dir(), k = v * (.9 + R() * .14); add(x, y, d[0] * k, d[1] * k, a, 1.5 + R() * .7, { c2: b, i: 1.15 + d[2] * .25 }); } if (s > .7) for (let i = 0; i < 34; i++) { const d = dir(), k = v * .42; add(x, y, d[0] * k, d[1] * k, COL.white, 1.1 + R() * .4, { i: .9 }); } },
            chrys(x, y, s, a, b) { const n = 105, v = near() * 1.95 * s; for (let i = 0; i < n; i++) { const d = dir(), k = v * (.93 + R() * .1); add(x, y, d[0] * k, d[1] * k, a, 1.9 + R() * .8, { c2: b, shed: 15, sc: COL.gold, i: 1 }); } },
            willow(x, y, s) { const n = 84, v = near() * 1.75 * s; for (let i = 0; i < n; i++) { const d = dir(), k = v * (.62 + R() * .42); add(x, y, d[0] * k, d[1] * k + .025, COL.gold, 3.3 + R() * 1.5, { drag: 1.35, g: .058, shed: 24, sc: COL.ember, long: 1, i: .85 }); } },
            glitter(x, y, s) { const n = 210, v = near() * 1.7 * s; for (let i = 0; i < n; i++) { const d = dir(), k = v * (.35 + R() * .68); add(x, y, d[0] * k, d[1] * k, COL.pale, 2.1 + R() * 1.7, { blink: 1, g: .04, i: 1.5, w: .0012 }); } },
        };
        function burst(x, y, kind, s, a, b) { const c = COL[a] || COL.gold, d = COL[b] || c; KINDS[kind](x, y, s, c, d); for (let i = 0; i < 12; i++) { const k = dir(); add(x, y, k[0] * .03, k[1] * .03, COL.white, .16, { i: 7 * s, w: .004 }); } lamp(x, y, kind === 'willow' ? COL.gold : kind === 'glitter' ? COL.pale : c, .55 + s * .6); onBurst({ x: x / asp * 2 - 1, s, kind }); }
        function launch(o = {}) { const s = o.s || .7 + R() * .4, x = (o.x == null ? .16 + R() * .68 : o.x) * asp, y = o.y == null ? h + (1 - h) * (.42 + R() * .4) : o.y, t = o.t || 1.15 + (y - h) * .9, x0 = x + (R() - .5) * .06 * asp; const d = y - h; shells.push({ x0, x, y, t, age: 0, d, o: { kind: o.kind || ['peony', 'chrys', 'willow', 'glitter', 'peony', 'chrys'][R() * 6 | 0], s, a: o.a || ['gold', 'red', 'white', 'teal', 'rose', 'blue', 'pale'][R() * 7 | 0], b: o.b }, px: x0, py: h }); onLift({ x: x / asp * 2 - 1, t, s }); }
        /* a word written in stars: they fly out of one burst and hold their place */
        function write(text, y = .7, hold = 3.4, size = 1) {
            const c = document.createElement('canvas'), w = 900, hh = 300; c.width = w; c.height = hh; const g = c.getContext('2d', { willReadFrequently: true }); let f = 240; g.font = `italic ${f}px "Text", Georgia, serif`; f = Math.min(230, f * 860 / g.measureText(text).width); g.font = `italic ${f}px "Text", Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fff'; g.fillText(text, w / 2, hh / 2); const D = g.getImageData(0, 0, w, hh).data, pts = [], gap = Math.max(5.6, f / 26);
            /* stars sit on the middle line of each stroke, so small words stay sharp */
            const inkAt = (a, b) => a >= 0 && b >= 0 && a < w && b < hh && D[((b | 0) * w + (a | 0)) * 4 + 3] > 110, deep = (a, b) => { let r = 0; for (; r < 12; r += .5) for (let k = 0; k < 10; k++) if (!inkAt(a + Math.cos(k * .628) * r, b + Math.sin(k * .628) * r)) return r; return r; }, cand = []; for (let b = 1; b < hh; b += 1.5) for (let a = 1; a < w; a += 1.5) if (inkAt(a, b)) { const d = deep(a, b); cand.push([a, b, d + R() * .4]); }
            cand.sort((p, q) => q[2] - p[2]); for (const c2 of cand) { if (pts.length >= 1000) break; if (!pts.some((p) => (p[0] - c2[0]) ** 2 + (p[1] - c2[1]) ** 2 < gap * gap)) pts.push(c2); }
            const ww = Math.min(asp * .9, .95) * size, k = ww / w, X = asp / 2, Y = h + (1 - h) * y; pts.forEach(([a, b]) => add(X, Y, 0, 0, R() < .75 ? COL.pale : COL.white, hold + .7 + R() * 1.3, { tx: X + (a - w / 2) * k, ty: Y - (b - hh / 2) * k, hold: hold + R() * .4, i: .8, w: .00098 * Math.min(1.5, .72 + asp * .5), late: R() * .25 })); lamp(X, Y, COL.gold, 1.3); onBurst({ x: 0, s: 1.1, kind: 'glitter' });
        }
        const after = (s, f) => later.push({ t: s, f });

        function step(dt) {
            for (let i = later.length - 1; i >= 0; i--) if ((later[i].t -= dt) <= 0) later.splice(i, 1)[0].f();
            for (let i = shells.length - 1; i >= 0; i--) { const s = shells[i]; s.age += dt; const u = Math.min(1, s.age / s.t), e = 1 - (1 - u) * (1 - u), x = s.x0 + (s.x - s.x0) * u + Math.sin(s.age * 21) * .0006, y = h + s.d * e; add(s.px, s.py, 0, 0, COL.pale, dt * 1.01, { x, y, i: 1.1 * (1 - u * .72), still: 1, w: .0013 }); if (R() < dt * 70) add(x, y, (R() - .5) * .02, -.02 - R() * .03, COL.gold, .25 + R() * .4, { i: .5, w: .0009 }); s.px = x; s.py = y; if (u >= 1) { shells.splice(i, 1); burst(s.x, s.y, s.o.kind, s.o.s, s.o.a, s.o.b); } }
            let n = 0; for (let i = 0; i < L.length; i++) { const p = L[i]; p.age += dt; if (p.still) { if (p.done) continue; p.done = 1; } else {
                if (p.age > p.max || p.y < h + .003) continue; p.px = p.x; p.py = p.y;
                if (p.tx != null && p.age < p.hold) { if (p.age > p.late) { const k = 1 - Math.exp(-dt * 4.2); p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; } } else { const k = Math.exp(-p.drag * dt); p.vx = p.vx * k + .006 * dt; p.vy = p.vy * k - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
                if (p.shed && R() < p.shed * dt * (p.age < p.max * .8 ? 1 : .4)) add(p.x, p.y, p.vx * .15 + (R() - .5) * .008, p.vy * .15 + (R() - .5) * .008, p.sc, p.long ? .7 + R() * 1.1 : .3 + R() * .5, { g: .022, i: .34, w: .00085 }); }
                L[n++] = p; } L.length = n;
            for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i]; p.t += dt; p.x += .011 * dt; p.y -= .003 * dt; if (p.t > 11) puffs.splice(i, 1); } for (let i = lamps.length - 1; i >= 0; i--) { lamps[i].t += dt; if (lamps[i].t > 4) lamps.splice(i, 1); }
            if (wA !== wGoal) wA += (wGoal - wA) * (1 - Math.exp(-dt * (wGoal ? 5 : 3))); if (wGoal === 0 && wA < .004) wA = 0;
        }
        const glow = (l) => l.p * Math.min(1, l.t * 14) * Math.exp(-l.t * 1.9) * (calm ? .45 : 1);

        /* ══ drawing ══ */
        const go = (p, to) => { gl.useProgram(p.p); gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, to ? to.w : W, to ? to.h : H); return p.u; }, use = (u, i, t) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u, i); }, rect = () => { gl.bindVertexArray(flat); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
        const pA = new Float32Array(48), lA = new Float32Array(24), lC = new Float32Array(18); let time = 0, eye = 1, dim = 1, dimGoal = 1;
        function draw(dt) {
            pA.fill(0); puffs.forEach((p, i) => { pA[i * 4] = p.x; pA[i * 4 + 1] = p.y; pA[i * 4 + 2] = near() * (.35 + Math.min(1, p.t * .5) * .5 + p.t * .05); pA[i * 4 + 3] = p.a * Math.min(1, p.t * 2.5) * Math.exp(-p.t * .33); });
            for (let i = 0; i < 12; i++) if (!pA[i * 4 + 2]) pA[i * 4 + 2] = 1; lA.fill(0); lC.fill(0); lamps.slice().sort((a, b) => glow(b) - glow(a)).slice(0, 6).forEach((l, i) => { lA.set([l.x, l.y, 0, glow(l)], i * 4); lC.set(l.c, i * 3); });
            gl.disable(gl.BLEND); let u = go(P.smoke, T.smoke); gl.uniform4fv(u.puff, pA); gl.uniform4fv(u.lamp, lA); gl.uniform3fv(u.lampC, lC); gl.uniform1f(u.asp, asp); gl.uniform1f(u.time, time); rect();
            u = go(P.fade, T.b); use(u.t, 0, T.a.t); gl.uniform3f(u.k, Math.exp(-dt * 3.1), Math.exp(-dt * 3.9), Math.exp(-dt * 4.8)); rect();
            let n = 0; const min = .72 / H; for (let i = 0; i < L.length && n < MAX; i++) { const p = L[i], u_ = p.age / p.max; let b = p.i * 34 * dt; if (!p.still) { b *= u_ < .6 ? 1 : Math.pow(1 - (u_ - .6) / .4, 1.5); if (p.blink && u_ > .22) b *= R() < .24 ? 3.4 : .1; else if (u_ > .7) b *= .45 + R() * .9; if (p.tx != null) b *= p.age < p.hold ? (.55 + R() * .55) * Math.min(1, .12 + p.age * .75) : 1; } if (b < .0008) continue; const c = p.c2 && u_ > .45 ? p.c2 : p.c, hot = p.age < .13 && !p.still ? .5 : 0, w = Math.max(p.w, min), k = n * 8; b *= (p.w / w) ** .7; inst[k] = p.px; inst[k + 1] = p.py; inst[k + 2] = p.x; inst[k + 3] = p.y; inst[k + 4] = (c[0] + hot) * b; inst[k + 5] = (c[1] + hot) * b; inst[k + 6] = (c[2] + hot) * b; inst[k + 7] = w; n++; }
            if (n) { u = go(P.star, T.b); gl.uniform1f(u.asp, asp); gl.bindVertexArray(stars); gl.bindBuffer(gl.ARRAY_BUFFER, ibuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst, 0, n * 8); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n); gl.disable(gl.BLEND); } [T.a, T.b] = [T.b, T.a];
            u = go(P.scene, T.scene); use(u.trail, 0, T.a.t); use(u.smoke, 1, T.smoke.t); use(u.city, 2, T.city); use(u.words, 3, T.words); gl.uniform1f(u.asp, asp); gl.uniform1f(u.time, time); gl.uniform1f(u.h, h); gl.uniform1f(u.cityH, cityH); gl.uniform1f(u.wordsA, wA); gl.uniform4fv(u.wordsR, wBox); gl.uniform4fv(u.lamp, lA); gl.uniform3fv(u.lampC, lC); rect();
            u = go(P.water, T.full); use(u.scene, 0, T.scene.t); gl.uniform1f(u.asp, asp); gl.uniform1f(u.time, time); gl.uniform1f(u.h, h); rect();
            const M = T.mips; let from = T.full; M.forEach((m, i) => { u = go(P.down, m); use(u.t, 0, from.t); gl.uniform2f(u.px, 1 / from.w, 1 / from.h); gl.uniform1f(u.first, i ? 0 : 1); rect(); from = m; }); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = M.length - 1; i > 0; i--) { u = go(P.up, M[i - 1]); use(u.t, 0, M[i].t); gl.uniform2f(u.px, 1 / M[i].w, 1 / M[i].h); gl.uniform1f(u.k, .85); rect(); } gl.disable(gl.BLEND);
            dim += (dimGoal - dim) * (1 - Math.exp(-dt * 1.6)); const many = lamps.reduce((a, l) => a + glow(l), 0) * .3 + L.length / 5200; eye += (1 / (1 + Math.max(0, many - .75) * .95) - eye) * (1 - Math.exp(-dt * 5)); /* the eye closes a little when much burns at once */ u = go(P.last, null); use(u.t, 0, T.full.t); use(u.b, 1, M[0].t); gl.uniform1f(u.time, time); gl.uniform1f(u.dim, dim * eye); gl.uniform1f(u.asp, asp); rect();
        }
        let raf = 0, was = 0, slow = 0, fine = 0, skip = false, odd = 0, dead = false; const hooks = [];
        function frame(now) { raf = requestAnimationFrame(frame); if (dead) return; if (skip && (odd ^= 1)) return; const gone = (now - was) / 1000; was = now; const dt = Math.min(.05, Math.max(.001, gone)); time += dt; if (canvas.clientWidth !== cw || Math.abs(canvas.clientHeight - ch) > 2) { size(); if (wGoal) say(wText); } step(dt); draw(dt);
            let r = 0, g = 0, b = 0; for (const l of lamps) { const k = glow(l); r += l.c[0] * k; g += l.c[1] * k; b += l.c[2] * k; } hooks.forEach((f) => f(r, g, b, dt));
            /* a phone that cannot keep up gets fewer pixels, never fewer stars */
            if (!skip && gone < .5) { if (gone > .03) slow++; else fine++; if (slow + fine > 90) { if (slow > 55 && q > .5) { q *= .8; size(); } slow = fine = 0; } } }
        canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); dead = true; }); canvas.addEventListener('webglcontextrestored', () => location.reload());
        const run = () => { cancelAnimationFrame(raf); was = performance.now(); raf = requestAnimationFrame(frame); }; document.addEventListener('visibilitychange', () => (document.hidden ? cancelAnimationFrame(raf) : run()));
        size(); run();
        return { launch, write, say, after, onLight: (f) => hooks.push(f), dim: (v) => { dimGoal = v; }, rest: (v) => { skip = v; }, clear: () => { later.length = 0; }, at: (px, py) => ({ x: px / cw, y: Math.max(h + .16, 1 - py / ch) }), get horizon() { return h; }, get count() { return L.length; }, get quality() { return q; } };
    };
})();
