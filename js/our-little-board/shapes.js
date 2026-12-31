/* ─── Our Little Board: shapes, and what they can be filled with ───
   A shape is a piece like any other: it can be moved, turned, sized, copied
   and joined with thread. It keeps only its name, its line and its fill:
     f   which shape            u   how wide it was drawn (its own units)
     ln  [pen, colour, size, dashes]      fl  [fill, colour, second colour]
   It is drawn from those each time, so it stays sharp at any size. */
OurBoard.shapes = (() => {
    'use strict';
    const P = OurBoard, { clamp } = P, TAU = Math.PI * 2, NS = 'http://www.w3.org/2000/svg', pen = () => P.pieces.pen;
    const sv = (t, a = {}, kids = []) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); e.append(...kids); return e; };

    /* ══ outlines ══ : lists of points. `c` is a closed line, `o` one that is never filled */
    const ring = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * TAU)), closed = (p, more) => ({ p, c: 1, ...more }), open = (p) => ({ p });
    const oval = (x, y, a, b = a, n = 64) => ring(n, (t) => [x + Math.sin(t) * a, y - Math.cos(t) * b]);
    const sided = (n, turn = 0) => ring(n, (t) => [Math.sin(t + turn), -Math.cos(t + turn)]), spiky = (n, k) => ring(n * 2, (t) => { const r = Math.round(t / TAU * n * 2) % 2 ? k : 1; return [Math.sin(t) * r, -Math.cos(t) * r]; });
    /* the outside of a few circles that lie over each other, seen from the middle; `floor` cuts it flat below */
    const cloud = (l, floor = 1e9, n = 200) => ring(n, (t) => { const s = Math.sin(t), c = -Math.cos(t); let r = 0; for (const [x, y, q] of l) { const d = x * s + y * c, h = q * q - (x * c - y * s) ** 2; if (h >= 0) r = Math.max(r, d + Math.sqrt(h)); } if (c > 0) r = Math.min(r, floor / c); return [s * r, c * r]; });
    const petals = (n, d, q) => cloud(ring(n, (t) => [Math.sin(t) * d, -Math.cos(t) * d, q]), 1e9, n * 26);
    /* M, L, Q, C and Z with whole coordinates, as points */
    function path(d) {
        const out = []; let cur = null, m; const re = /([MLQCZ])([^MLQCZ]*)/g; while ((m = re.exec(d))) {
            const v = (m[2].match(/-?[\d.]+/g) || []).map(Number); if (m[1] === 'M') { cur = open([[v[0], v[1]]]); out.push(cur); } else if (m[1] === 'Z') cur.c = 1; else if (m[1] === 'L') for (let i = 0; i < v.length; i += 2) cur.p.push([v[i], v[i + 1]]);
            else { const [a, b] = cur.p[cur.p.length - 1], N = 22; for (let i = 1; i <= N; i++) { const t = i / N, k = 1 - t; cur.p.push(m[1] === 'Q' ? [0, 1].map((j) => k * k * (j ? b : a) + 2 * k * t * v[j] + t * t * v[j + 2]) : [0, 1].map((j) => k ** 3 * (j ? b : a) + 3 * k * k * t * v[j] + 3 * k * t * t * v[j + 2] + t ** 3 * v[j + 4])); } }
        } return out.map((s) => { if (s.c) { const a = s.p[0], z = s.p[s.p.length - 1]; if (Math.hypot(a[0] - z[0], a[1] - z[1]) < 1e-6) s.p.pop(); } return s; });
    }
    const crescent = () => { const R = 50, r = 41, X = 21, Y = -9, D = Math.hypot(X, Y), a = Math.atan2(Y, X), k = Math.acos((D * D + R * R - r * r) / (2 * D * R)), q = Math.acos((D * D + r * r - R * R) / (2 * D * r)), l = []; for (let i = 0; i <= 90; i++) { const t = a + k + (TAU - 2 * k) * i / 90; l.push([Math.cos(t) * R, Math.sin(t) * R]); } for (let i = 1; i < 70; i++) { const t = a + Math.PI + q - 2 * q * i / 70 + 0; l.push([X + Math.cos(t + 0) * r, Y + Math.sin(t) * r]); } return l; };
    const heart = () => ring(150, (t) => [16 * Math.sin(t) ** 3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]);
    const spiral = () => Array.from({ length: 170 }, (_, i) => { const t = i / 169 * TAU * 3.1, r = 2 + t * 2.45; return [Math.cos(t) * r, Math.sin(t) * r]; }), endless = () => ring(150, (t) => { const k = 1 + Math.sin(t) ** 2; return [Math.cos(t) / k, Math.sin(t) * Math.cos(t) * 1.15 / k]; });

    /* name, group, its lines. Straight ones are drawn from one end to the other and make themselves from (long, high, line) */
    const L = {
        line: ['Line', (w, h, e) => [open([[e, h / 2], [w - e, h / 2]])], (s) => s], arrow: ['Arrow', (w, h, e) => [open([[e, h / 2], [w - e, h / 2]]), open([[w - e - (h / 2 - e), e], [w - e, h / 2], [w - e - (h / 2 - e), h - e]])], (s, u) => s * 4 + 12 * u], both: ['Both ways', (w, h, e) => { const q = h / 2 - e; return [open([[e, h / 2], [w - e, h / 2]]), open([[w - e - q, e], [w - e, h / 2], [w - e - q, h - e]]), open([[e + q, e], [e, h / 2], [e + q, h - e]])]; }, (s, u) => s * 4 + 12 * u],
        wave: ['Wave', (w, h, e) => { const n = Math.max(1, Math.round(w / (h * 2.1))), m = n * 22; return [open(Array.from({ length: m + 1 }, (_, i) => [e + i / m * (w - e * 2), h / 2 - Math.sin(i / m * n * TAU) * (h / 2 - e)]))]; }, (s, u) => s * 2.6 + 12 * u], zigzag: ['Zigzag', (w, h, e) => { const n = Math.max(2, Math.round(w / (h * .8))); return [open(Array.from({ length: n + 1 }, (_, i) => [e + i / n * (w - e * 2), i % 2 ? h - e : e]))]; }, (s, u) => s * 2.6 + 14 * u],
        loops: ['Loops', (w, h, e) => { const n = Math.max(1, Math.round(w / (h * .72))), r = h / 2 - e, m = n * 34, x0 = e + r, x1 = w - e - r; return [open(Array.from({ length: m + 1 }, (_, i) => { const t = i / m; return [x0 + (x1 - x0) * t - Math.cos(t * n * TAU) * r * .82, h / 2 + Math.sin(t * n * TAU) * r]; }))]; }, (s, u) => s * 3 + 18 * u]
    };
    const box = {
        curve: ['Curved arrow', 0, () => path('M4 70C10 24 52 4 95 40M66 45L96 41L92 11')], spiral: ['Spiral', 0, () => [open(spiral())]], brace: ['Bracket', 0, () => path('M22 0C2 2 18 46 2 50C18 54 2 98 22 100')], tick: ['Tick', 0, () => path('M4 54L36 88L96 10')], cross: ['Cross', 0, () => path('M6 6L94 94M94 6L6 94')],
        circle: ['Circle', 1, () => [closed(oval(0, 0, 1, 1, 96))]], square: ['Square', 1, () => path('M0 0L100 0L100 100L0 100Z')], round: ['Soft square', 1, () => path('M20 0L80 0Q100 0 100 20L100 80Q100 100 80 100L20 100Q0 100 0 80L0 20Q0 0 20 0Z')], triangle: ['Triangle', 1, () => [closed(sided(3))]], corner: ['Corner', 1, () => path('M0 0L100 100L0 100Z')], diamond: ['Diamond', 1, () => path('M40 0L80 50L40 100L0 50Z')],
        five: ['Pentagon', 1, () => [closed(sided(5))]], six: ['Hexagon', 1, () => [closed(sided(6, TAU / 12))]], eight: ['Octagon', 1, () => [closed(sided(8, TAU / 16))]], slant: ['Slanted', 1, () => path('M26 0L100 0L74 58L0 58Z')], half: ['Half circle', 1, () => [closed(Array.from({ length: 61 }, (_, i) => [-Math.cos(i / 60 * Math.PI), -Math.sin(i / 60 * Math.PI)]))]], arch: ['Arch', 1, () => path('M0 120L0 50C0 20 20 0 45 0C70 0 90 20 90 50L90 120Z')], plus: ['Plus', 1, () => path('M34 0L66 0L66 34L100 34L100 66L66 66L66 100L34 100L34 66L0 66L0 34L34 34Z')], thick: ['Block arrow', 1, () => path('M0 24L56 24L56 0L100 42L56 84L56 60L0 60Z')],
        heart: ['Heart', 2, () => [closed(heart())]], star: ['Star', 2, () => [closed(spiky(5, .45))]], spark: ['Sparkle', 2, () => path('M50 0Q55 45 100 50Q55 55 50 100Q45 55 0 50Q45 45 50 0Z')], star6: ['Six-point star', 2, () => [closed(spiky(6, .58))]], sun: ['Sun', 2, () => [closed(oval(0, 0, 27)), ...ring(12, (t) => open([[Math.sin(t) * 35, -Math.cos(t) * 35], [Math.sin(t) * 50, -Math.cos(t) * 50]]))]], moon: ['Moon', 2, () => [closed(crescent())]], cloud: ['Cloud', 2, () => [closed(cloud([[-.02, -.02, .3], [-.36, .1, .19], [.37, .08, .21], [-.17, -.17, .23], [.19, -.14, .22]], .28))]],
        flower: ['Flower', 2, () => [closed(petals(5, .3, .21)), closed(oval(0, 0, .13), { o: 1 })]], daisy: ['Daisy', 2, () => [closed(petals(9, .37, .135)), closed(oval(0, 0, .15), { o: 1 })]], clover: ['Clover', 2, () => [closed(petals(4, .27, .23))]], tulip: ['Tulip', 2, () => path('M50 56C24 56 20 28 25 6L40 22L50 3L60 22L75 6C80 28 76 56 50 56ZM50 100C34 100 24 88 22 72C38 74 50 84 50 100ZM50 100C66 100 76 88 78 72C62 74 50 84 50 100ZM50 56L50 100')], leaf: ['Leaf', 2, () => path('M4 96C0 40 40 4 96 4C98 60 62 100 4 96ZM4 96C30 66 52 44 74 27')], butterfly: ['Butterfly', 2, () => path('M50 42C40 8 4 0 4 27C4 47 30 53 48 51C26 53 12 63 18 79C24 93 46 85 50 59C54 85 76 93 82 79C88 63 74 53 52 51C70 53 96 47 96 27C96 0 60 8 50 42ZM50 42C48 28 43 19 36 13M50 42C52 28 57 19 64 13')],
        drop: ['Drop', 2, () => path('M50 0C60 24 84 44 84 68C84 88 69 100 50 100C31 100 16 88 16 68C16 44 40 24 50 0Z')], bow: ['Bow', 2, () => path('M50 40C34 10 6 6 4 22C2 38 2 58 8 64C24 70 42 58 50 46C58 58 76 70 92 64C98 58 98 38 96 22C94 6 66 10 50 40ZM45 50C40 70 30 82 17 92M55 50C60 70 70 82 83 92')], balloon: ['Balloon', 2, () => path('M50 0C78 0 92 20 92 42C92 66 68 84 54 90L60 98L40 98L46 90C32 84 8 66 8 42C8 20 22 0 50 0ZM50 98C62 112 38 126 50 142')], crown: ['Crown', 2, () => path('M5 88L0 26L27 52L50 4L73 52L100 26L95 88ZM6 74L94 74')], bolt: ['Lightning', 2, () => path('M58 0L12 58L44 58L34 104L88 38L54 38L74 0Z')],
        endless: ['Forever', 2, () => [closed(endless())]], paw: ['Paw', 2, () => [closed(cloud([[0, .02, .25], [-.15, .14, .17], [.15, .14, .17]])), closed(oval(-.36, -.14, .105, .14)), closed(oval(-.14, -.4, .11, .155)), closed(oval(.14, -.4, .11, .155)), closed(oval(.36, -.14, .105, .14))]], house: ['House', 2, () => path('M50 4L98 44L86 44L86 94L14 94L14 44L2 44ZM40 94L40 64L60 64L60 94')], plane: ['Paper plane', 2, () => path('M2 46L98 4L66 92L44 58ZM98 4L44 58')], note: ['Music', 2, () => [closed(oval(22, 84, 20, 14)), ...path('M42 82L42 4C58 12 76 20 70 46')]],
        say: ['Speech bubble', 3, () => path('M50 4C80 4 98 18 98 38C98 58 80 72 50 72C44 72 38 71 33 70L12 88L18 62C8 56 2 48 2 38C2 18 20 4 50 4Z')], card: ['Square bubble', 3, () => path('M12 4L88 4Q98 4 98 14L98 56Q98 66 88 66L42 66L20 86L24 66L12 66Q2 66 2 56L2 14Q2 4 12 4Z')], think: ['Thought', 3, () => [closed(cloud([[0, 0, .3], [-.33, .03, .2], [.34, .02, .21], [-.16, -.16, .22], [.18, -.15, .22], [-.15, .15, .2], [.17, .15, .2]])), closed(oval(-.33, .42, .07, .06)), closed(oval(-.46, .56, .04, .035))]], burst: ['Burst', 3, () => [closed(spiky(14, .76))]], ribbon: ['Ribbon', 3, () => path('M18 22L2 22L10 38L2 54L28 54L28 44L18 44ZM82 22L98 22L90 38L98 54L72 54L72 44L82 44ZM18 8L82 8L82 44L18 44Z')], tag: ['Tag', 3, () => [...path('M24 4L94 4Q98 4 98 8L98 54Q98 58 94 58L24 58L2 31Z'), closed(oval(20, 31, 5), { o: 1 })]]
    };
    const GROUPS = ['Lines and arrows', 'Simple shapes', 'Lovely shapes', 'For words'], DEFS = {};
    for (const [k, [n, make, high]] of Object.entries(L)) DEFS[k] = { n, g: 0, line: 1, make, high };
    for (const [k, [n, g, make]] of Object.entries(box)) DEFS[k] = { n, g, make };
    /* the box shapes are laid once on a box of 1 by 1 and remember how high they like to be */
    function def(k) {
        const D = DEFS[k] || DEFS.circle; if (D.line || D.s) return D; const s = D.make(), all = s.flatMap((x) => x.p), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0; D.s = s.map((x) => ({ ...x, p: x.p.map(([x1, y1]) => [(x1 - x0) / w, (y1 - y0) / h]) })); D.ar = +(h / w).toFixed(4); D.fills = s.some((x) => x.c && !x.o); return D;
    }
    const fills = (k) => !!def(k).fills, isLine = (k) => !!def(k).line, natural = (k) => def(k).ar || 0, high = (k, size, u) => def(k).high(size, u);
    /* where its lines run, in its own units, with room for the line itself */
    function lines(it) {
        const D = def(it.f), w = it.u || it.w, h = w * it.ar, e = it.ln ? Math.min(it.ln[2] / 2, w * .3, h * (D.line ? .5 : .3)) : 0; return D.line ? D.make(w, h, e) : D.s.map((s) => ({ ...s, p: s.p.map(([x, y]) => [e + x * (w - e * 2), e + y * (h - e * 2)]) }));
    }

    /* ══ fills ══ : name, whether it has a second colour */
    const FILLS = { none: ['No fill'], solid: ['Colour'], soft: ['See-through'], glitter: ['Glitter'], sequin: ['Sequins'], shine: ['Metal shine'], fade: ['Two colours', 1], glow: ['Glow', 1], brush: ['Watercolour'], crayon: ['Crayon'], chalk: ['Chalk'], felt: ['Felt'], hearts: ['Little hearts', 1], starry: ['Night stars', 1], blooms: ['Little flowers', 1], dots: ['Dots', 1], stripe: ['Stripes', 1], check: ['Checks', 1], waves: ['Waves', 1] };
    /* these are painted as a small tile, which takes a moment */
    const SLOW = { glitter: 1, sequin: 1, brush: 1, crayon: 1, chalk: 1, felt: 1 }, made = new Set(), hex = (c, d) => (P.isHex(c) ? c.toLowerCase() : d), mix = (a, b, t) => { const f = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), p = f(a), q = f(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
    const d2 = (p, z = 1) => p.map(([x, y], i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + y.toFixed(1)).join('') + (z ? 'Z' : '');
    const small = (k, x, y, s, turn = 0) => { const D = def(k), c = Math.cos(turn), q = Math.sin(turn); return d2(D.s[0].p.map(([a, b]) => { const u = (a - .5) * s, v = (b - .5) * s * D.ar; return [x + u * c - v * q, y + u * q + v * c]; })); };
    const TILES = {
        hearts: [46, 46, (a) => [['path', { d: small('heart', 12, 13, 15, -.2) + small('heart', 35, 36, 15, .2), fill: a }]]], starry: [92, 92, (a) => [['path', { d: [[14, 18, 11], [56, 10, 6], [80, 34, 13], [34, 46, 7], [62, 62, 10], [14, 72, 8], [84, 80, 6], [42, 84, 12]].map(([x, y, s], i) => small(i % 3 ? 'spark' : 'star', x, y, s, i * .4)).join(''), fill: a }], ...[[30, 26], [70, 48], [24, 58], [50, 34], [70, 88], [6, 44], [90, 8], [30, 88]].map(([x, y]) => ['circle', { cx: x, cy: y, r: 1.1, fill: a }])]],
        blooms: [52, 52, (a, b) => [[13, 14], [39, 40]].flatMap(([x, y], i) => [['path', { d: small('flower', x, y, 19, i * .5), fill: a }], ['circle', { cx: x, cy: y, r: 2.7, fill: mix(a, b, .72) }]])], dots: [26, 26, (a) => [['circle', { cx: 6.5, cy: 6.5, r: 4.1, fill: a }], ['circle', { cx: 19.5, cy: 19.5, r: 4.1, fill: a }]]],
        stripe: [22, 22, (a) => [['rect', { width: 11, height: 22, fill: a }]], 'rotate(45)'], check: [28, 28, (a) => [['rect', { width: 14, height: 28, fill: a, 'fill-opacity': .5 }], ['rect', { width: 28, height: 14, fill: a, 'fill-opacity': .5 }]]], waves: [40, 18, (a) => [['path', { d: 'M-10 9Q0 0 10 9T30 9T50 9', fill: 'none', stroke: a, 'stroke-width': 4 }]]]
    };
    const rnd = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const PAINT = {
        /* rows of small round plates, each catching the light its own way */
        sequin(g, n, c) { const r = rnd(21), w = n / 10, h = w * .72, rows = Math.round(n / h / 2) * 2, hh = n / rows, tone = Array.from({ length: rows * 10 }, r); g.fillStyle = mix(c, '#1c0d06', .5); g.fillRect(0, 0, n, n); for (let y = -1; y <= rows + 1; y++) for (let x = -1; x <= 10; x++) { const Y = ((y % rows) + rows) % rows, v = tone[Y * 10 + ((x + 10) % 10)], X = x * w + (Y % 2 ? w / 2 : 0) + w / 2, q = g.createLinearGradient(X - w * .4, y * hh - w * .5, X + w * .35, y * hh + w * .5); q.addColorStop(0, mix(c, '#ffffff', .25 + v * .6)); q.addColorStop(.42, mix(c, '#ffffff', v * .22)); q.addColorStop(1, mix(c, '#1c0d06', .22 + v * .2)); g.fillStyle = q; g.beginPath(); g.arc(X, y * hh, w * .56, 0, TAU); g.fill(); g.strokeStyle = 'rgba(30,12,4,.28)'; g.lineWidth = n / 480; g.stroke(); g.fillStyle = 'rgba(30,12,4,.4)'; g.beginPath(); g.arc(X, y * hh - w * .34, w * .045, 0, TAU); g.fill(); } },
        /* pressed wool: short hairs, every way at once */
        felt(g, n, c) { const r = rnd(33); g.fillStyle = c; g.fillRect(0, 0, n, n); for (let i = 0; i < 5200; i++) { const x = r() * n, y = r() * n, a = r() * TAU, l = 6 + r() * 15, up = r() < .5; g.strokeStyle = mix(c, up ? '#ffffff' : '#1c0d06', .1 + r() * .2); g.globalAlpha = .5; g.lineWidth = .7 + r(); for (const ox of x > n - 22 ? [0, -n] : x < 22 ? [0, n] : [0]) for (const oy of y > n - 22 ? [0, -n] : y < 22 ? [0, n] : [0]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.quadraticCurveTo(x + ox + Math.cos(a + .5) * l * .5, y + oy + Math.sin(a + .5) * l * .5, x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); } } g.globalAlpha = 1; }
    };
    /* the paint for a fill, made the first time it is asked for */
    function paintOf([kind, c1, c2]) {
        if (!FILLS[kind]) kind = 'solid'; const a = hex(c1, '#d9777f'), b = hex(c2, '#fffaf0'); if (kind === 'solid' || kind === 'soft') return a; if (pen().COLOURS[kind]) return `url(#${pen().grain(kind, a)})`;
        const id = `pwf-${kind}-${a.slice(1)}${FILLS[kind][1] ? '-' + b.slice(1) : ''}`, url = `url(#${id})`; if (made.has(id)) return url; made.add(id); const stops = (l) => l.map(([p, c]) => sv('stop', { offset: p, 'stop-color': c })); let e;
        if (kind === 'fade') e = sv('linearGradient', { id, x1: .1, y1: 0, x2: .9, y2: 1 }, stops([[.04, a], [.96, b]])); else if (kind === 'glow') e = sv('radialGradient', { id, cx: .5, cy: .5, r: .62 }, stops([[0, b], [.18, mix(b, a, .12)], [1, a]]));
        else if (kind === 'shine') e = sv('linearGradient', { id, x1: 0, y1: 0, x2: 1, y2: 1 }, stops([[0, mix(a, '#ffffff', .5)], [.16, a], [.3, mix(a, '#2a1408', .3)], [.44, mix(a, '#ffffff', .72)], [.54, mix(a, '#ffffff', .2)], [.7, mix(a, '#2a1408', .34)], [.86, mix(a, '#ffffff', .42)], [1, mix(a, '#2a1408', .16)]]));
        else if (PAINT[kind]) { const n = 480, c = P.el('canvas'); c.width = c.height = n; PAINT[kind](c.getContext('2d'), n, a); e = sv('pattern', { id, width: 200, height: 200, patternUnits: 'userSpaceOnUse' }, [sv('image', { width: 200, height: 200, href: c.toDataURL('image/webp', .92) })]); }
        else { const [w, h, kids, turn] = TILES[kind] || TILES.dots; e = sv('pattern', { id, width: w, height: h, patternUnits: 'userSpaceOnUse', ...(turn ? { patternTransform: turn } : {}) }, [sv('rect', { width: w, height: h, fill: b }), ...kids(a, b).map(([t, o]) => sv(t, o))]); }
        pen().store.append(e); return url;
    }

    /* ══ drawing one ══ */
    /* chalk, crayon and water follow many points; the corners stay where they are */
    function dense(s, step) { const l = s.c ? [...s.p, s.p[0]] : s.p, o = []; for (let i = 0; i < l.length - 1; i++) { const [a, b] = l[i], [c, e] = l[i + 1], n = Math.max(1, Math.round(Math.hypot(c - a, e - b) / step)); for (let j = 0; j < n; j++) o.push([a + (c - a) * j / n, b + (e - b) * j / n]); } o.push(l[l.length - 1]); if (s.c) o.push(o[1]); return o; }
    const CLEAN = { pen: 1, mark: 1, glitter: 1 };
    function parts(it, hit) {
        const l = lines(it), out = [], shut = l.filter((s) => s.c && !s.o), all = l.map((s) => d2(s.p, s.c || 0)).join('');
        if (it.fl && it.fl[0] !== 'none' && FILLS[it.fl[0]] && shut.length) { const e = sv('path', { class: 'f', d: shut.map((s) => d2(s.p)).join(''), fill: paintOf(it.fl) }); if (it.fl[0] === 'soft') e.setAttribute('fill-opacity', .4); out.push(e); }
        if (it.ln) {
            const [kind, c, size, dash] = it.ln, col = hex(c, '#3a2c24'); if (CLEAN[kind]) { const e = sv('path', { d: all, fill: 'none', stroke: kind === 'glitter' ? `url(#${pen().grain('glitter', col)})` : col, 'stroke-width': size, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }); if (kind === 'mark') e.setAttribute('opacity', .62); if (dash) e.setAttribute('stroke-dasharray', dash === 'dot' ? `.1 ${(size * 2.1).toFixed(1)}` : `${(size * 2.4).toFixed(1)} ${(size * 2.3).toFixed(1)}`); out.push(e); }
            else for (const s of l) out.push(pen().pathOf([kind, col, size, dense(s, Math.max(3, size * .8)).flatMap(([x, y]) => [Math.round(x * 10), Math.round(y * 10), Math.round(size * 10)])]));
        }
        /* a finger needs more than a thin line; the empty middle of a shape lets it through to what lies there */
        if (hit) out.push(sv('path', { class: 'h', d: all })); return out;
    }
    const board_ = (it) => { const w = it.u || it.w; return `0 0 ${w} ${+(w * it.ar).toFixed(2)}`; };
    function paint(n, it) {
        const inn = n.firstChild; let s = inn.firstChild; if (!s) { s = sv('svg', { class: 'pw-sv', preserveAspectRatio: 'none', 'aria-hidden': 'true' }); inn.append(s); } inn.style.height = it.w * it.ar + 'px'; const sig = JSON.stringify([it.f, it.u, it.ar, it.ln, it.fl]); if (n._shape === sig) return; n._shape = sig; s.setAttribute('viewBox', board_(it)); s.replaceChildren(...parts(it, true));
    }
    /* a still picture of one, for the lists */
    function sample(it, cls = '') { return sv('svg', { class: 'pw-sv ' + cls, viewBox: board_(it), 'aria-hidden': 'true' }, parts(it)); }
    const plain = (k, w = 40, line = 2.4) => { const D = def(k), ar = D.line ? (k === 'line' ? .1 : .3) : D.ar, u = ar > 1 ? w / ar : w; return sv('svg', { class: 'pw-sh', viewBox: `${-(w - u) / 2} ${-(w - u * ar) / 2} ${w} ${w}`, 'aria-hidden': 'true' }, [sv('path', { d: lines({ f: k, w: u, u, ar, ln: ['pen', '', line] }).map((s) => d2(s.p, s.c || 0)).join(''), 'stroke-width': line })]); };

    /* its lines where they lie on the board, and whether a dot is inside them */
    function outline(it) { const k = it.w / (it.u || it.w), a = (it.r || 0) * Math.PI / 180, c = Math.cos(a), n = Math.sin(a), w = it.u || it.w; return lines(it).map((s) => ({ ...s, p: s.p.map(([x, y]) => { const X = (x - w / 2) * k, Y = (y - w * it.ar / 2) * k; return [it.x + X * c - Y * n, it.y + X * n + Y * c]; }) })); }
    const within = (it, x, y) => outline(it).some((s) => { if (!s.c || s.o) return false; let inn = false; s.p.forEach(([ax, ay], i) => { const [bx, by] = s.p[(i + 1) % s.p.length]; if ((ay > y) !== (by > y) && x < ax + (y - ay) / (by - ay) * (bx - ax)) inn = !inn; }); return inn; });
    /* does a round eraser touch it? */
    function touches(it, x, y, r) {
        const k = (it.u || it.w) / it.w, a = -(it.r || 0) * Math.PI / 180, dx = x - it.x, dy = y - it.y, w = it.u || it.w, X = (dx * Math.cos(a) - dy * Math.sin(a)) * k + w / 2, Y = (dx * Math.sin(a) + dy * Math.cos(a)) * k + w * it.ar / 2, far = r * k + (it.ln ? it.ln[2] / 2 : 0), full = it.fl && it.fl[0] !== 'none'; if (X < -far || Y < -far || X > w + far || Y > w * it.ar + far) return false;
        return lines(it).some((s) => { const l = s.c ? [...s.p, s.p[0]] : s.p; let inside = false; for (let i = 0; i < l.length - 1; i++) { const [ax, ay] = l[i], [bx, by] = l[i + 1], ex = bx - ax, ey = by - ay, t = ex || ey ? clamp(((X - ax) * ex + (Y - ay) * ey) / (ex * ex + ey * ey), 0, 1) : 0; if (Math.hypot(X - ax - t * ex, Y - ay - t * ey) < far) return true; if ((ay > Y) !== (by > Y) && X < ax + (Y - ay) / (by - ay) * ex) inside = !inside; } return full && s.c && !s.o && inside; });
    }
    return { DEFS, GROUPS, FILLS, SLOW, CLEAN, fills, isLine, natural, high, paint, sample, plain, touches, outline, within, paintOf };
})();

/* ─── the low sheet for shapes ───
   Which one, what is in it, and its line. The same sheet serves the pen, for
   the next shape you draw, and a shape that is already on the board.
   h: { board, sheet, shut, colour, swatches, after } */
OurBoard.createShaper = function createShaper(h) {
    'use strict';
    const P = OurBoard, S = P.shapes, W = P.pieces, { el, clamp, haptic } = P, { board, sheet, swatches } = h, H = board.H; let tab = 'shape';
    const chip = (label, on, run) => { const b = el('button', on ? 'is-on' : ''); b.type = 'button'; b.textContent = label; b.setAttribute('aria-pressed', String(!!on)); b.addEventListener('click', () => { haptic(5); run(); }); return b; }, row = (cls, l) => { const r = el('div', cls); r.append(...l); return r; }, head = (t) => { const x = el('h3'); x.textContent = t; return x; };
    const tile = (label, on, run, art) => { const b = el('button', on ? 'is-on' : ''); b.type = 'button'; b.setAttribute('aria-pressed', String(!!on)); const i = el('i'), s = el('span'); s.textContent = label; i.append(art); b.append(i, s); b.addEventListener('click', () => { haptic(8); run(); }); return b; };
    const PAINTS = [['#fffaf0', 'White'], ['#f8dc72', 'Yellow'], ['#e5a13f', 'Honey'], ['#e98b73', 'Coral'], ['#f6b7ab', 'Pink'], ['#d9777f', 'Rose'], ['#a3323f', 'Red'], ['#a9cf98', 'Mint'], ['#4e8f52', 'Green'], ['#a9d3e6', 'Sky'], ['#3a74ab', 'Blue'], ['#26406b', 'Navy'], ['#d6a53c', 'Gold'], ['#c4c9ce', 'Silver'], ['#7a4b32', 'Brown'], ['#2b2422', 'Black']].map(([c, n]) => [c, c, n]);

    /* `pour` is the same list of fills, for the paint you pour into your own drawings */
    function open(id, to, pour) {
        tab = to || tab; const real = () => board.board() && board.board().items.get(id);
        /* what it is about now, read the same way from a piece or from the pen */
        const now = () => { if (pour) return { f: 'circle', u: 150, w: 150, ar: 1, fl: H.paint }; if (id) { const it = real(); return it && !it.del ? it : null; } const f = H.shape || 'heart'; return { f, u: 150, w: 150, ar: S.isLine(f) ? .2 : S.natural(f), ln: H.line === false && S.fills(f) ? undefined : [H.kind, board.colourNow(), 4, H.dash], fl: H.fill }; };
        const set = (v, tag) => { if (pour) { H.paint = v.fl; h.after(); return; } if (id) { board.act.set(id, v, tag ? { tag: tag + id } : {}); return; } if ('f' in v) H.shape = v.f; if (v.fl) H.fill = v.fl; if ('fl' in v && !v.fl) H.fill = ['none', H.fill[1], H.fill[2]]; if ('ln' in v) { if (!v.ln) H.line = false; else { H.line = true; H.dash = v.ln[3]; if (v.ln[0] !== H.kind) H.kind = v.ln[0]; else if (v.ln[1] !== board.colourNow()) { H.own[H.kind] = v.ln[1]; H[H.kind] = -1; } } } };
        if (!id && !pour && !W.pen.KINDS[H.kind]) H.kind = 'pen';
        sheet(pour ? 'Fill' : 'Shapes', id || null, (b) => {
            const chips = el('div', 'pw-chips'), hold = el('div'); if (pour) { const p = el('p', 'pw-soft is-top'); p.textContent = 'Choose one, then tap inside what you have drawn. Its lines have to close around that place.'; b.append(p); chips.hidden = true; } b.append(chips, hold);
            const show = (same) => {
                const it = now(); if (!it) return; const y = same ? b.scrollTop : 0, can = S.fills(it.f); if (tab === 'fill' && !can) tab = 'shape'; chips.replaceChildren(...[['shape', 'Shape'], ...(can ? [['fill', 'Fill']] : []), ['line', 'Line']].map(([k, n]) => chip(n, tab === k, () => { tab = k; show(); }))); hold.replaceChildren(); ({ shape, fill, line })[tab](it); b.scrollTop = y;
            };
            function shape(it) {
                if (!id) hold.append(row('pw-seg', [chip('Draw freely by hand', !H.shape, () => { H.shape = ''; h.shut(); h.after(); })])); const own = S.isLine(it.f);
                S.GROUPS.forEach((name, g) => { const l = Object.entries(S.DEFS).filter(([k, D]) => D.g === g && (!id || !!D.line === own)); if (!l.length) return; hold.append(head(name), row('pw-tiles is-shapes', l.map(([k, D]) => tile(D.n, (id || H.shape) && it.f === k, () => { if (id) { const was = now(); set({ f: k, ...(D.line ? {} : { ar: +(S.natural(k) * was.ar / S.natural(was.f)).toFixed(4) }), ...(!S.fills(k) && !was.ln ? { ln: ['pen', board.pens()[0], +(was.u * .02).toFixed(1)] } : {}) }); show(true); } else { set({ f: k }); h.shut(); h.after(); } }, S.plain(k))))); });
            }
            function fill(it) {
                const cur = it.fl || ['none'], kind = S.FILLS[cur[0]] ? cur[0] : 'none', c1 = cur[1] || '#d9777f', c2 = cur[2] || '#fffaf0', use = (k, a, z, tag) => { const none = k === 'none'; set({ fl: none && id ? undefined : [k, a, z], ...(none && !now().ln ? { ln: ['pen', board.pens()[0], +((it.u || 150) * .02).toFixed(1)] } : {}) }, tag); };
                const g = row('pw-tiles is-fills', []), later = []; hold.append(g); Object.entries(S.FILLS).forEach(([k, [name]]) => { const n = pour && k === 'none' ? 'Take it out' : name; const slot = el('span', 'pw-fill'), put = () => slot.replaceChildren(S.sample({ f: it.f, u: 120, w: 120, ar: clamp(S.natural(it.f), .4, 1.6), ln: k === 'none' ? ['pen', '#8a7565', 2.5, 'dash'] : undefined, fl: [k, c1, c2] })); if (S.SLOW[k]) later.push(put); else put(); g.append(tile(n, kind === k, () => { use(k, c1, c2); show(true); }, slot)); });
                (function go() { const f = later.shift(); if (f) setTimeout(() => { if (!g.isConnected) return; f(); go(); }, 0); })();
                if (kind === 'none') return; let live_ = null; const pick = (n) => (c, live) => { if (c) live_ = c; if (live && S.SLOW[kind]) return; if (live_) use(kind, n === 1 ? live_ : now().fl[1] || c1, n === 2 ? live_ : now().fl[2] || c2, live ? 'fl' + n : ''); if (!live) show(true); };
                const two = S.FILLS[kind][1]; hold.append(head(two ? 'First colour' : 'Its colour'), swatches(PAINTS, c1, pick(1), 'Colour of the fill')); if (two) hold.append(head('Second colour'), swatches(PAINTS, c2, pick(2), 'Second colour of the fill'));
            }
            function line(it) {
                const ln = it.ln, can = S.fills(it.f), base = ln || ['pen', board.pens()[0], +(it.u * .02).toFixed(1)], k = base[0]; hold.append(row('pw-seg pw-lines', [...(can ? [chip('No line', !ln, () => { set({ ln: undefined, ...(!it.fl || it.fl[0] === 'none' ? { fl: ['solid', (it.fl || [])[1] || '#d9777f', (it.fl || [])[2] || '#fffaf0'] } : {}) }); show(true); })] : []), ...Object.entries(W.pen.KINDS).map(([q, [n]]) => chip(n, ln && k === q, () => { const l = [q, id ? (q === k ? base[1] : (W.pen.COLOURS[q] || (q === 'mark' ? W.pen.MARKS : board.pens()))[0]) : base[1], base[2]]; if (S.CLEAN[q] && base[3]) l.push(base[3]); set({ ln: l }); show(true); }))])); if (!ln) return;
                let live_ = null; const paint = (c, live) => { if (c) live_ = c; if (live && S.SLOW[k]) return; if (live_) { const o = now().ln.slice(); o[1] = live_; set({ ln: o }, live ? 'lnc' : ''); } if (!live) show(true); }, own = (k === 'pen' ? board.pens() : k === 'mark' ? W.pen.MARKS : W.pen.COLOURS[k]).map((c, i) => [c, c, 'Colour ' + (i + 1)]); hold.append(head('Its colour'), swatches(own, base[1], paint, 'Colour of the line'));
                /* how thick it is on the board, whatever size the shape has now */
                if (id) { const q = it.w / it.u, top = Math.max(40, base[2] * q * 1.2), r = h.slider({ label: 'How thick', min: 1, max: top, step: .5, value: base[2] * q, say: (v) => String(Math.round(v)), run: (v) => { const o = now().ln.slice(); o[2] = +(v / q).toFixed(2); set({ ln: o }, 'lnw'); } }); hold.append(head('How thick'), r); }
                if (S.CLEAN[k]) hold.append(head('How it runs'), row('pw-seg', [['', 'Whole'], ['dash', 'Dashes'], ['dot', 'Dots']].map(([v, n]) => chip(n, (base[3] || '') === v, () => { const o = now().ln.slice(0, 3); if (v) o.push(v); set({ ln: o }); show(true); }))));
            }
            show();
        });
    }
    return { open, PAINTS };
};
