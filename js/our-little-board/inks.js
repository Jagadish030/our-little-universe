/* ─── Our Little Board: chalk, crayon, watercolour and glitter ───
   The diary's pen and highlighter, and four more kinds for the board. A line
   is still only its points, so it stays sharp; its grain is a small tile that
   is painted once for each colour and laid inside the line. */
OurBoard.inks = (base) => {
    'use strict';
    const P = OurBoard, { el, clamp } = P, NS = 'http://www.w3.org/2000/svg', TILE = 240;
    const KINDS = { pen: ['Pen', 'pen'], mark: ['Highlighter', 'mark'], chalk: ['Chalk', 'chalk'], crayon: ['Crayon', 'crayon'], brush: ['Watercolour', 'water'], glitter: ['Glitter', 'glitter'] };
    const SIZES = { ...base.SIZES, chalk: [3.500, 6, 10.500], crayon: [4, 7.500, 12], brush: [10, 18, 32], glitter: [3, 5.500, 9.500] };
    const COLOURS = {
        chalk: ['#fbf8ef', '#f4c9c6', '#f6e3a1', '#bfe0c2', '#b7d8ea', '#f2b98c', '#4a4440'], crayon: ['#b8323c', '#e07b39', '#ecb731', '#4e8f52', '#3a74ab', '#7a4b32', '#33302e'],
        brush: ['#c4586b', '#dd8a4a', '#d9ad3c', '#6f9a63', '#4b8aa8', '#38557f', '#6b5145'], glitter: ['#d6a53c', '#dfa08d', '#c4c9ce', '#b9414b', '#3d8a66', '#3f74ab', '#4a4350']
    };
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const rand = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    /* soft noise that joins at its edges */
    function cloud(n, cells, seed) { const r = rand(seed), g = Float32Array.from({ length: cells * cells }, r), o = new Float32Array(n * n), f = (t) => t * t * (3 - 2 * t); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const X = x / n * cells, Y = y / n * cells, i = Math.floor(X), j = Math.floor(Y), a = f(X - i), b = f(Y - j), at = (p, q) => g[(q % cells) * cells + p % cells]; o[y * n + x] = (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; } return o; }
    const PAINT = {
        /* the paper's tooth takes the chalk in some places and not in others */
        chalk(d, n, c) { const a = cloud(n, 160, 1), b = cloud(n, 80, 2), e = cloud(n, 14, 3), r = rand(4); for (let i = 0; i < n * n; i++) { const v = a[i] * .55 + b[i] * .3 + e[i] * .25 + (r() - .5) * .3, k = clamp((v - .3) * 4.2, 0, 1), l = 1 + (r() - .5) * .1; for (let q = 0; q < 3; q++) d[i * 4 + q] = c[q] * l; d[i * 4 + 3] = 255 * k * .95; } },
        /* wax: streaks one way, thicker in places */
        crayon(d, n, c) { const a = cloud(n, 120, 5), b = cloud(n, 60, 6), e = cloud(n, 10, 7), r = rand(8); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, s = b[y * n + (x + y) % n] * .5 + b[((y * 5) % n) * n + (x + y) % n] * .2, v = a[i] * .42 + s + e[i] * .22 + (r() - .5) * .16, k = clamp((v - .3) * 5, .1, 1), l = .9 + a[i] * .16 + (v > .72 ? .08 : 0); for (let q = 0; q < 3; q++) d[i * 4 + q] = clamp(c[q] * l + (v > .8 ? 14 : 0), 0, 255); d[i * 4 + 3] = 255 * k; } },
        /* water carries the colour about, so it pools and thins */
        brush(d, n, c) { const a = cloud(n, 5, 9), b = cloud(n, 11, 10), e = cloud(n, 110, 11), f = cloud(n, 26, 12); for (let i = 0; i < n * n; i++) { const v = a[i] * .5 + b[i] * .32 + f[i] * .18, k = .34 + v * .4 + (e[i] - .5) * .09; for (let q = 0; q < 3; q++) d[i * 4 + q] = c[q] * (1.060 - v * .16); d[i * 4 + 3] = 255 * clamp(k, .2, .8); } },
        /* tiny flakes, each turned its own way to the light */
        glitter(d, n, c, g) { const r = rand(13); g.fillStyle = `rgb(${c.map((v) => Math.round(v * .7)).join()})`; g.fillRect(0, 0, n, n); for (let i = 0; i < n * n / 9; i++) { const x = r() * n, y = r() * n, s = 1.4 + r() * 2.600, l = r() ** 1.7, k = l < .72 ? .55 + l * .75 : 1; g.fillStyle = `rgb(${c.map((v) => Math.round(l < .72 ? clamp(v * k, 0, 255) : v + (255 - v) * (l - .72) * 2.9)).join()})`; for (const [ox, oy] of [[0, 0], [x > n - 5 ? -n : 0, y > n - 5 ? -n : 0]]) { g.save(); g.translate(x + ox, y + oy); g.rotate(r() * 1.570); g.fillRect(-s / 2, -s / 2, s, s * (.6 + r() * .5)); g.restore(); if (!(x > n - 5 || y > n - 5)) break; } } for (let i = 0; i < 46; i++) { const x = 8 + r() * (n - 16), y = 8 + r() * (n - 16), s = 3 + r() * 4.500; g.fillStyle = 'rgba(255,253,240,.95)'; g.beginPath(); for (let q = 0; q < 8; q++) { const a = q * Math.PI / 4, m = q % 2 ? s * .2 : s; g.lineTo(x + Math.cos(a) * m, y + Math.sin(a) * m); } g.fill(); } return true; }
    };
    /* the tiles, as patterns the lines point to */
    const store = document.createElementNS(NS, 'svg'), made = new Set(); store.setAttribute('width', 0); store.setAttribute('height', 0); store.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden'); store.setAttribute('aria-hidden', 'true');
    function grain(kind, colour) {
        const id = `pwk-${kind}-${colour.slice(1).toLowerCase()}`; if (made.has(id)) return id; made.add(id); const n = kind === 'brush' ? 240 : 480, c = el('canvas'); c.width = c.height = n; const g = c.getContext('2d'), im = g.createImageData(n, n); if (!PAINT[kind](im.data, n, rgb(colour), g)) g.putImageData(im, 0, 0);
        const p = document.createElementNS(NS, 'pattern'), i = document.createElementNS(NS, 'image'); for (const [k, v] of [['id', id], ['width', TILE], ['height', TILE], ['patternUnits', 'userSpaceOnUse']]) p.setAttribute(k, v); i.setAttribute('width', TILE); i.setAttribute('height', TILE); i.setAttribute('href', c.toDataURL('image/webp', .92)); p.append(i); store.append(p); return id;
    }
    /* an edge that is not quite even: grainy for chalk and wax, slow and wet for water */
    function rough(s) {
        const [kind, , size, p] = s, n = p.length / 3; if (n < 2) return base.shape(['pen', '', size * .8, p]); const wet = kind === 'brush', step = wet ? size * .32 : Math.max(1.8, size * .24), amp = { chalk: .16, crayon: .12, brush: .1, glitter: .07 }[kind], q = [];
        const at = (i) => [p[i * 3] / 10, p[i * 3 + 1] / 10, p[i * 3 + 2] / 10], cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
        for (let i = 0; i < n - 1; i++) { const a = at(Math.max(0, i - 1)), b = at(i), c = at(i + 1), d = at(Math.min(n - 1, i + 2)), m = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step)); for (let j = 0; j < m; j++) { const t = j / m; q.push([cr(a[0], b[0], c[0], d[0], t), cr(a[1], b[1], c[1], d[1], t), b[2] + (c[2] - b[2]) * t]); } } q.push(at(n - 1));
        const r = rand(Math.round(p[0] * 7 + p[1] * 13) | 1), L = [], Q = [], N = q.length; let w1 = 0, w2 = 0; for (let i = 0; i < N; i++) { const a = q[Math.max(0, i - 1)], b = q[Math.min(N - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], k = Math.hypot(dx, dy) || 1, f = wet ? .8 : .2; w1 = w1 * f + (r() - .5) * (wet ? .7 : 1.6); w2 = w2 * f + (r() - .5) * (wet ? .7 : 1.6); const h = q[i][2] / 2, u = h * (1 + w1 * amp * 2), v = h * (1 + w2 * amp * 2); L.push([q[i][0] - dy / k * u, q[i][1] + dx / k * u]); Q.push([q[i][0] + dy / k * v, q[i][1] - dx / k * v]); }
        /* round ends */
        const cap = (c, a, b) => { const x = q[c][0], y = q[c][1], a0 = Math.atan2(a[1] - y, a[0] - x), a1 = Math.atan2(b[1] - y, b[0] - x), h = q[c][2] / 2; let d = a0 - a1; while (d < 0) d += Math.PI * 2; const o = []; for (let i = 1; i < 6; i++) { const t = a0 - d * i / 6, m = h * (1 + (r() - .5) * amp * 2); o.push([x + Math.cos(t) * m, y + Math.sin(t) * m]); } return o; };
        const all = [...L, ...cap(N - 1, L[N - 1], Q[N - 1]), ...Q.reverse(), ...cap(0, Q[N - 1], L[0])], f = (v) => +v.toFixed(1); if (!wet) return 'M' + all.map(([x, y]) => `${f(x)} ${f(y)}`).join('L') + 'z';
        let o = `M${f((all[0][0] + all[1][0]) / 2)} ${f((all[0][1] + all[1][1]) / 2)}`; for (let i = 1; i <= all.length; i++) { const a = all[i % all.length], b = all[(i + 1) % all.length]; o += `Q${f(a[0])} ${f(a[1])} ${f((a[0] + b[0]) / 2)} ${f((a[1] + b[1]) / 2)}`; } return o + 'z';
    }
    const own = (s) => !!PAINT[s[0]] && /^#[0-9a-f]{6}$/i.test(s[1]), shape = (s) => (own(s) ? rough(s) : base.shape(s));
    /* the paint inside a drawing (pour.js): rings of points, and what they are filled with */
    const isFill = (s) => typeof s[0] === 'string' && s[0].startsWith('fill:');
    function flood([, , , p]) { let o = ''; for (let i = 0; i < p.length; i += 3) o += (p[i + 2] ? 'L' : (i ? 'Z' : '') + 'M') + p[i] / 10 + ' ' + p[i + 1] / 10; return o + 'Z'; }
    function dress(e, s) { const [, kind, c2] = s[0].split(':'); e.setAttribute('d', flood(s)); e.setAttribute('fill', P.shapes.paintOf([kind, s[1], c2])); e.setAttribute('fill-rule', 'evenodd'); if (kind === 'soft') e.setAttribute('fill-opacity', '.4'); else e.removeAttribute('fill-opacity'); return e; }
    function pathOf(s) {
        if (isFill(s)) return dress(document.createElementNS(NS, 'path'), s); if (!own(s)) return base.pathOf(s); const e = document.createElementNS(NS, 'path'), c = s[1]; e.setAttribute('fill', `url(#${grain(s[0], c)})`); e.setAttribute('fill-rule', 'nonzero');
        /* the wet edge dries darker */
        if (s[0] === 'brush') { e.setAttribute('stroke', c); e.setAttribute('stroke-opacity', '.3'); e.setAttribute('stroke-width', (s[2] * .06).toFixed(2)); e.setAttribute('stroke-linejoin', 'round'); } e.setAttribute('d', shape(s)); return e;
    }
    /* only the tiles and fills that are really used in this copy of a board, for a picture of it */
    const need = (copy) => { const s = store.cloneNode(false), ids = new Set(); copy.querySelectorAll('[fill^="url("],[stroke^="url("]').forEach((e) => { for (const a of ['fill', 'stroke']) { const m = /url\("?#([^")]+)/.exec(e.getAttribute(a) || ''); if (m) ids.add(m[1]); } }); [...store.children].forEach((p) => { if (ids.has(p.id)) s.append(p.cloneNode(true)); }); return s; };
    return { ...base, KINDS, SIZES, COLOURS, shape, pathOf, put(e, s) { if (isFill(s)) dress(e, s); else e.setAttribute('d', shape(s)); }, isFill, own, grain, store, need };
};
