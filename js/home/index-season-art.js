/* ─── What the themes are made of ───
   Every petal, leaf, lamp and balloon is painted here once, small, and then
   only copied around the screen. Used by the scenes behind the page and by
   the cursor trails. Each painter draws centred on 0,0. */
(function (root) {
    'use strict';
    const TAU = Math.PI * 2, R = (a, b) => a + Math.random() * (b - a), pick = (l) => l[(Math.random() * l.length) | 0];

    function surface(w, h) {
        if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
        const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
    }
    /* a picture of w by h page pixels, k times as sharp */
    function make(w, h, k, draw) {
        const c = surface(Math.ceil(w * k), Math.ceil(h * k)), x = c.getContext('2d');
        x.scale(k, k); x.translate(w / 2, h / 2); draw(x); return { c, w, h };
    }
    const radial = (x, cx, cy, r, stops) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); stops.forEach(([p, c]) => g.addColorStop(p, c)); return g; };
    const linear = (x, x0, y0, x1, y1, stops) => { const g = x.createLinearGradient(x0, y0, x1, y1); stops.forEach(([p, c]) => g.addColorStop(p, c)); return g; };
    const disc = (x, cx, cy, r) => { x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill(); };

    const glow = (x, r, stops) => { x.fillStyle = radial(x, 0, 0, r, stops); disc(x, 0, 0, r); };

    /* ── blossom ── */
    /* A loose petal is a slim leaf, pointed at both ends and a little bent. It has
       no notch at the tip: that small, a notched petal looks like a heart. */
    function petalPath(x, s) {
        x.beginPath(); x.moveTo(-s * .03, s * .5);
        x.bezierCurveTo(s * .3, s * .3, s * .36, -s * .2, s * .05, -s * .5);
        x.bezierCurveTo(-s * .25, -s * .27, -s * .31, s * .2, -s * .03, s * .5); x.closePath();
    }
    /* one of the five on a whole flower: wide, with a round tip */
    function bloomPath(x, s) {
        x.beginPath(); x.moveTo(0, s * .5);
        x.bezierCurveTo(s * .34, s * .32, s * .5, -s * .5, 0, -s * .5);
        x.bezierCurveTo(-s * .5, -s * .5, -s * .34, s * .32, 0, s * .5); x.closePath();
    }
    function petal(x, s, tip = '#fff0f4', base = '#f48fb0', path = petalPath) {
        path(x, s); x.fillStyle = linear(x, s * .06, -s * .5, -s * .04, s * .5, path === petalPath ? [[0, tip], [.8, base], [1, base]] : [[0, tip], [.55, '#fcc4d5'], [1, base]]); x.fill();
        x.save(); x.clip();
        x.fillStyle = radial(x, -s * .1, -s * .16, s * .36, [[0, 'rgba(255,255,255,.5)'], [1, 'rgba(255,255,255,0)']]); x.fillRect(-s, -s, s * 2, s * 2);
        x.strokeStyle = 'rgba(150,50,60,.24)'; x.lineWidth = s * .03; x.beginPath(); x.moveTo(-s * .03, s * .5); x.quadraticCurveTo(s * .07, 0, s * .045, -s * .36); x.stroke();
        x.restore();
    }
    function flower(x, s) {
        for (let i = 0; i < 5; i++) { x.save(); x.rotate(i * TAU / 5); x.translate(0, -s * .25); petal(x, s * .5, undefined, undefined, bloomPath); x.restore(); }
        x.strokeStyle = '#d2587f'; x.lineWidth = s * .016; x.fillStyle = '#f3c04e';
        for (let i = 0; i < 9; i++) { const a = i * TAU / 9 + .2, r = s * (i % 2 ? .13 : .17); x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a) * r, Math.sin(a) * r); x.stroke(); disc(x, Math.cos(a) * r, Math.sin(a) * r, s * .022); }
    }

    /* ── autumn ── */
    const MAPLE = [[0, -.5], [.07, -.32], [.19, -.38], [.16, -.17], [.27, -.22], [.31, -.29], [.36, -.19], [.5, -.17], [.41, -.05], [.45, .02], [.24, .13], [.27, .22], [.03, .19]];
    function maplePath(x, s) { x.beginPath(); MAPLE.forEach(([a, b], i) => (i ? x.lineTo(a * s, b * s) : x.moveTo(a * s, b * s))); MAPLE.slice().reverse().forEach(([a, b]) => x.lineTo(-a * s, b * s)); x.closePath(); }
    /* a plain pointed leaf with a softly toothed edge, the same on both sides */
    const BIRCH = (() => { const l = [[0, -.5]]; for (let i = 1; i <= 7; i++) { const p = i / 8, w = Math.pow(Math.sin(Math.pow(p, .82) * Math.PI), .9) * .29, y = -.5 + p * .86; l.push([w + .018, y - .012], [w * .97, y + .022]); } l.push([0, .36]); return l; })();
    function birchPath(x, s) { x.beginPath(); BIRCH.forEach(([a, b], i) => (i ? x.lineTo(a * s, b * s) : x.moveTo(a * s, b * s))); BIRCH.slice().reverse().forEach(([a, b]) => x.lineTo(-a * s, b * s)); x.closePath(); }
    function oakPath(x, s) { x.beginPath(); x.moveTo(0, s * .34); for (const d of [1, -1]) { const y = [.24, .08, -.1, -.28], w = [.2, .3, .29, .2]; const l = d > 0 ? [0, 1, 2, 3] : [3, 2, 1, 0]; for (const i of l) { const a = y[i] + (d > 0 ? .06 : -.08), b = y[i] - (d > 0 ? .08 : -.06); x.bezierCurveTo(d * w[i] * s * 1.35, a * s, d * w[i] * s * 1.35, b * s, d * .1 * s, b * s); } if (d > 0) x.bezierCurveTo(s * .12, -s * .54, -s * .12, -s * .54, -s * .1, -s * .36); } x.closePath(); }
    const LEAVES = [maplePath, birchPath, oakPath], LEAF_COLOURS = [['#e9853f', '#b8401f'], ['#f0b548', '#cf7a22'], ['#d2582f', '#8e2a1c'], ['#e6a13a', '#a9561f'], ['#c56a35', '#7d3a20']];
    function leaf(x, s, kind = 0, [light, deep] = LEAF_COLOURS[0]) {
        x.strokeStyle = deep; x.lineWidth = s * .045; x.lineCap = 'round'; x.beginPath(); x.moveTo(0, s * .18); x.quadraticCurveTo(s * .03, s * .36, s * .08, s * .49); x.stroke();
        LEAVES[kind](x, s); x.fillStyle = linear(x, -s * .3, -s * .45, s * .25, s * .4, [[0, light], [1, deep]]); x.lineJoin = 'round'; x.fill(); x.save(); x.clip();
        x.fillStyle = radial(x, -s * .16, -s * .22, s * .4, [[0, 'rgba(255,232,170,.5)'], [1, 'rgba(255,232,170,0)']]); x.fillRect(-s, -s, s * 2, s * 2);
        x.strokeStyle = 'rgba(80,28,12,.34)'; x.lineWidth = s * .022; x.beginPath(); x.moveTo(0, s * .34); x.lineTo(0, -s * .44); x.stroke();
        for (const [y, e, u] of kind ? [[.18, .26, .04], [.02, .3, -.12], [-.14, .24, -.27]] : [[.16, .22, .18], [.14, .44, -.14], [.0, .2, -.3]]) for (const d of [1, -1]) { x.beginPath(); x.moveTo(0, y * s); x.lineTo(d * e * s, u * s); x.stroke(); }
        x.restore();
    }

    /* ── snow ── */
    function crystal(x, s, colour, kind = 0) {
        x.strokeStyle = colour; x.lineCap = 'round'; x.lineWidth = Math.max(.7, s * .062);
        for (let i = 0; i < 6; i++) {
            x.save(); x.rotate(i * TAU / 6); x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -s * .47);
            for (const [y, l] of kind === 1 ? [[.2, .13], [.33, .1]] : kind === 2 ? [[.3, .17]] : [[.16, .09], [.27, .14], [.38, .08]]) for (const d of [1, -1]) { x.moveTo(0, -s * y); x.lineTo(d * s * l * .87, -s * (y + l * .5)); }
            x.stroke(); x.restore();
        }
        if (kind === 2) { x.beginPath(); for (let i = 0; i <= 6; i++) { const a = i * TAU / 6 + TAU / 12; x.lineTo(Math.cos(a) * s * .15, Math.sin(a) * s * .15); } x.stroke(); }
    }

    /* ── light ── */
    function sparkle(x, s, core, halo) {
        if (halo) glow(x, s * .5, [[0, halo], [1, 'rgba(255,255,255,0)']]);
        x.fillStyle = core; x.beginPath(); const a = s * .5, b = s * .055; x.moveTo(0, -a); for (let i = 0; i < 4; i++) { const p = i * Math.PI / 2 - Math.PI / 2, q = p + Math.PI / 4, n = p + Math.PI / 2, k = i % 2 ? a * .72 : a, k2 = i % 2 ? a : a * .72; x.quadraticCurveTo(Math.cos(q) * b * .6 + Math.cos(p) * b, Math.sin(q) * b * .6 + Math.sin(p) * b, Math.cos(q) * b * 1.5, Math.sin(q) * b * 1.5); x.quadraticCurveTo(Math.cos(q) * b * .6 + Math.cos(n) * b, Math.sin(q) * b * .6 + Math.sin(n) * b, Math.cos(n) * k2, Math.sin(n) * k2); void k; } x.closePath(); x.fill();
    }
    function flamePath(x, s) { x.beginPath(); x.moveTo(0, -s * .5); x.bezierCurveTo(s * .08, -s * .24, s * .25, -s * .02, s * .2, s * .22); x.bezierCurveTo(s * .15, s * .46, -s * .15, s * .46, -s * .2, s * .22); x.bezierCurveTo(-s * .24, 0, -s * .06, -s * .2, 0, -s * .5); x.closePath(); }
    function flame(x, s) {
        flamePath(x, s); x.fillStyle = linear(x, 0, -s * .5, 0, s * .42, [[0, 'rgba(255,150,40,.85)'], [.35, '#ffb23e'], [.75, '#ffd877'], [1, '#f59a3c']]); x.fill();
        x.save(); x.translate(0, s * .12); flamePath(x, s * .56); x.fillStyle = linear(x, 0, -s * .28, 0, s * .22, [[0, 'rgba(255,246,205,.7)'], [.5, '#fffbe8'], [1, '#ffe39a']]); x.fill(); x.restore();
    }

    /* ── festival ── */
    function diya(x, s) {       // the clay lamp; its flame is drawn apart, so it can move
        x.beginPath(); x.moveTo(-s * .48, -s * .07); x.bezierCurveTo(-s * .4, s * .36, s * .4, s * .36, s * .5, -s * .11); x.bezierCurveTo(s * .25, s * .03, -s * .25, s * .05, -s * .48, -s * .07); x.closePath();
        x.fillStyle = linear(x, 0, -s * .1, 0, s * .3, [[0, '#d9743d'], [.5, '#b44f28'], [1, '#7d3019']]); x.fill(); x.save(); x.clip();
        x.fillStyle = radial(x, -s * .2, s * .02, s * .34, [[0, 'rgba(255,205,140,.55)'], [1, 'rgba(255,205,140,0)']]); x.fillRect(-s, -s, s * 2, s * 2);
        x.fillStyle = '#f7cf6b'; for (let i = -3; i <= 3; i++) disc(x, i * s * .105, s * (.115 - i * i * .0085), s * .021);
        x.strokeStyle = 'rgba(247,207,107,.85)'; x.lineWidth = s * .018; x.beginPath(); x.moveTo(-s * .4, s * .06); x.quadraticCurveTo(0, s * .32, s * .42, s * .03); x.stroke(); x.restore();
        x.fillStyle = '#8a3a1d'; x.beginPath(); x.ellipse(0, -s * .065, s * .47, s * .075, -.03, 0, TAU); x.fill(); x.fillStyle = '#f0a744'; x.beginPath(); x.ellipse(0, -s * .055, s * .4, s * .048, -.03, 0, TAU); x.fill();
        x.strokeStyle = '#fff1cf'; x.lineWidth = s * .035; x.lineCap = 'round'; x.beginPath(); x.moveTo(s * .16, -s * .05); x.lineTo(s * .21, -s * .15); x.stroke();
    }
    function marigold(x, r, deep = '#d9690f', light = '#ffb52e') {
        for (let ring = 0; ring < 4; ring++) {
            const q = r * (1 - ring * .24), n = 13 - ring * 2, w = q * TAU / n * .62; x.fillStyle = radial(x, 0, 0, q, [[0, deep], [.65, light], [1, ring ? '#ffc954' : light]]);
            for (let i = 0; i < n; i++) { const a = i * TAU / n + ring * .37; x.save(); x.rotate(a); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(-w, -q * .5, -w * .9, -q * 1.04, 0, -q * .92); x.bezierCurveTo(w * .9, -q * 1.04, w, -q * .5, 0, 0); x.fill(); x.restore(); }
            x.strokeStyle = 'rgba(150,62,6,.2)'; x.lineWidth = r * .04; x.beginPath(); x.arc(0, 0, q * .7, 0, TAU); x.stroke();
        }
        x.fillStyle = deep; disc(x, 0, 0, r * .12);
    }
    function mango(x, s) { x.beginPath(); x.moveTo(0, -s * .5); x.bezierCurveTo(s * .26, -s * .2, s * .16, s * .3, 0, s * .5); x.bezierCurveTo(-s * .16, s * .3, -s * .26, -s * .2, 0, -s * .5); x.fillStyle = linear(x, -s * .2, 0, s * .2, 0, [[0, '#7fa24a'], [1, '#4c7431']]); x.fill(); x.strokeStyle = 'rgba(235,245,200,.5)'; x.lineWidth = s * .03; x.beginPath(); x.moveTo(0, -s * .45); x.lineTo(0, s * .42); x.stroke(); }

    /* ── birthday ── */
    const BALLOONS = [['#f7b3bd', '#d4576d'], ['#fbdc9a', '#d99a35'], ['#a9d8d3', '#4a9a97'], ['#fcc9a6', '#dd7a4d'], ['#fdeee2', '#d9b9a2']];
    function balloon(x, s, [light, deep]) {
        x.beginPath(); x.moveTo(0, s * .5); x.bezierCurveTo(-s * .2, s * .42, -s * .42, s * .14, -s * .42, -s * .1); x.bezierCurveTo(-s * .42, -s * .36, -s * .23, -s * .5, 0, -s * .5); x.bezierCurveTo(s * .23, -s * .5, s * .42, -s * .36, s * .42, -s * .1); x.bezierCurveTo(s * .42, s * .14, s * .2, s * .42, 0, s * .5); x.closePath();
        const g = x.createRadialGradient(-s * .14, -s * .22, s * .03, 0, -s * .04, s * .56); g.addColorStop(0, light); g.addColorStop(.45, light); g.addColorStop(1, deep); x.fillStyle = g; x.fill(); x.save(); x.clip();
        x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = s * .035; x.beginPath(); x.arc(0, -s * .06, s * .37, .35, 1.35); x.stroke();
        x.translate(-s * .19, -s * .27); x.rotate(-.55); x.fillStyle = radial(x, 0, 0, s * .13, [[0, 'rgba(255,255,255,.95)'], [.5, 'rgba(255,255,255,.6)'], [1, 'rgba(255,255,255,0)']]); x.scale(.62, 1); disc(x, 0, 0, s * .13); x.restore();
        x.fillStyle = deep; x.beginPath(); x.moveTo(0, s * .48); x.lineTo(s * .055, s * .56); x.lineTo(-s * .055, s * .56); x.closePath(); x.fill();
    }
    function gift(x, s, paper = ['#fbeee4', '#e7c9bb'], bow = ['#e88a97', '#b9475c']) {
        x.fillStyle = linear(x, 0, -s * .1, 0, s * .46, [[0, paper[0]], [1, paper[1]]]); x.beginPath(); x.roundRect ? x.roundRect(-s * .36, -s * .06, s * .72, s * .52, s * .04) : x.rect(-s * .36, -s * .06, s * .72, s * .52); x.fill();
        x.fillStyle = paper[0]; x.beginPath(); x.roundRect ? x.roundRect(-s * .42, -s * .17, s * .84, s * .17, s * .035) : x.rect(-s * .42, -s * .17, s * .84, s * .17); x.fill(); x.fillStyle = 'rgba(120,60,50,.14)'; x.fillRect(-s * .36, 0, s * .72, s * .035);
        x.fillStyle = linear(x, -s * .08, 0, s * .08, 0, [[0, bow[0]], [1, bow[1]]]); x.fillRect(-s * .07, -s * .17, s * .14, s * .63);
        for (const d of [1, -1]) { x.beginPath(); x.moveTo(0, -s * .17); x.bezierCurveTo(d * s * .1, -s * .5, d * s * .42, -s * .48, d * s * .32, -s * .27); x.bezierCurveTo(d * s * .26, -s * .17, d * s * .1, -s * .16, 0, -s * .17); x.fillStyle = linear(x, 0, -s * .45, 0, -s * .15, [[0, bow[0]], [1, bow[1]]]); x.fill(); x.fillStyle = 'rgba(90,20,35,.28)'; x.beginPath(); x.ellipse(d * s * .19, -s * .28, s * .07, s * .035, -d * .5, 0, TAU); x.fill(); }
        x.fillStyle = bow[1]; disc(x, 0, -s * .19, s * .055);
    }
    const FOIL = [['#ffe9b0', '#d9a441'], ['#ffd0d6', '#d4667c'], ['#c9ece6', '#54a59c'], ['#ffdcc2', '#e08a5b'], ['#fffaf2', '#d8c3b0']];
    function ribbon(x, s, [light, deep]) {
        x.lineCap = 'round'; for (let i = 0; i < 14; i++) { const p = i / 14, q = (i + 1.15) / 14, f = (t) => [Math.sin(t * Math.PI * 3.4) * s * .17, -s * .5 + t * s]; const a = f(p), b = f(q); x.strokeStyle = Math.cos((p + q) * Math.PI * 1.7) > 0 ? light : deep; x.lineWidth = s * .13; x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.stroke(); }
    }

    /* ── bubbles ── clear in the middle, colour only where the film is seen edge on */
    function bubble(x, s, turn = 0) {
        const r = s * .47; x.fillStyle = radial(x, 0, 0, r, [[0, 'rgba(255,255,255,.02)'], [.7, 'rgba(255,255,255,.05)'], [.9, 'rgba(226,242,248,.24)'], [1, 'rgba(255,255,255,.42)']]); disc(x, 0, 0, r);
        const bands = ['255,170,190', '255,214,140', '160,226,206', '150,206,240', '255,190,170']; x.lineCap = 'round';
        bands.forEach((c, i) => { const a = turn + i * TAU / bands.length; for (let k = 0; k < 3; k++) { x.strokeStyle = `rgba(${c},${[.34, .3, .5][k]})`; x.lineWidth = s * [.1, .06, .024][k]; x.beginPath(); x.arc(0, 0, r - s * [.055, .035, .014][k], a - .34, a + 1.2); x.stroke(); } });
        x.strokeStyle = 'rgba(110,150,175,.32)'; x.lineWidth = Math.max(.5, s * .012); x.beginPath(); x.arc(0, 0, r, 0, TAU); x.stroke();
        x.save(); x.translate(-s * .19, -s * .22); x.rotate(-.75); x.scale(1.5, .72); x.fillStyle = radial(x, 0, 0, s * .1, [[0, 'rgba(255,255,255,1)'], [.45, 'rgba(255,255,255,.75)'], [1, 'rgba(255,255,255,0)']]); disc(x, 0, 0, s * .1); x.restore();
        x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = s * .03; x.beginPath(); x.arc(0, 0, r * .76, .5, 1.15); x.stroke(); x.fillStyle = 'rgba(255,255,255,.9)'; disc(x, s * .23, s * .12, s * .018);
    }

    /* ── the moon ── lit from where the sun really is tonight */
    const MARIA = [[-.34, -.34, .3, .6], [.12, -.36, .24, .55], [.36, -.16, .22, .5], [.52, .06, .17, .42], [.42, .26, .15, .36], [-.56, .02, .32, .5], [-.3, .22, .22, .42], [-.08, .1, .14, .22], [.74, -.26, .1, .5]], CRATERS = [[-.12, .7, .075, .5], [-.24, .02, .05, .45], [-.46, .03, .035, .4], [.3, .62, .05, .2], [.1, .5, .06, .16], [-.4, .55, .055, .18], [.55, .5, .05, .2], [-.6, -.42, .035, .35]];
    function noise(seed) {
        const h = (i, j) => { let n = (i * 374761393 + j * 668265263 + seed * 69069) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }, f = (t) => t * t * (3 - 2 * t);
        const one = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = f(x - i), v = f(y - j); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };
        return (x, y) => one(x, y) * .5 + one(x * 2.1, y * 2.1) * .27 + one(x * 4.3, y * 4.3) * .15 + one(x * 8.7, y * 8.7) * .08;
    }
    /* phase: 0 new, .5 full, .75 half on the other side */
    function moon(size, phase, k, dark) {
        const n = Math.round(size * k), c = surface(n, n), x = c.getContext('2d'), im = x.createImageData(n, n), D = im.data, N = noise(7), sun = phase * TAU, sx = Math.sin(sun), sz = -Math.cos(sun);
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
            const u = (i + .5) / n * 2 - 1, v = (j + .5) / n * 2 - 1, d = u * u + v * v, r = Math.sqrt(d); if (r > 1) continue; const z = Math.sqrt(1 - d);
            let a = .94 + (N(u * 7 + 20, v * 7 + 20) - .5) * .2; const wob = (N(u * 3.2 + 9, v * 3.2 + 4) - .5) * .5;
            let sea = 0; for (const [mx, my, mr, ms] of MARIA) { const q = Math.hypot(u - mx, (v - my) * 1.08) / mr + wob; if (q < 1.15) sea = Math.max(sea, ms * Math.min(1, (1.15 - q) * 2.6)); } a -= sea * .5;
            for (const [cx, cy, cr, cs] of CRATERS) { const q = Math.hypot(u - cx, v - cy) / cr; if (q < 1) a += cs * (q > .72 ? .3 : -.12); else if (cs > .38 && q < 7) { const ang = Math.atan2(v - cy, u - cx); a += cs * .17 * Math.pow(Math.max(0, Math.sin(ang * 5 + cx * 9) * Math.sin(ang * 3.3 + 1)), 2) * (1 - q / 7); } }
            const lit = u * sx + z * sz + (a - .8) * .07, day = Math.max(0, Math.min(1, (lit + .04) / .24)), L = Math.min(1.06, a * (.84 + .2 * z)) * day, edge = Math.min(1, (1 - r) * n * .5), o = (j * n + i) * 4;
            if (dark) { const e = .1 * a; D[o] = Math.min(255, 255 * (L * .99 + e * .55)); D[o + 1] = Math.min(255, 255 * (L * .955 + e * .68)); D[o + 2] = Math.min(255, 255 * (L * .86 + e)); D[o + 3] = 255 * edge * (.5 + .5 * day); }
            else { D[o] = Math.min(255, 255 * (.3 + a * .7)); D[o + 1] = Math.min(255, 250 * (.29 + a * .7)); D[o + 2] = Math.min(255, 238 * (.29 + a * .7)); D[o + 3] = 255 * edge * (.1 + .9 * day); }     // by day the dark side is sky
        }
        x.putImageData(im, 0, 0); return { c, w: size, h: size };
    }
    /* how old the moon is tonight, 0 to 1 */
    const moonPhase = (now) => { const cycle = 29.53058867, age = (((now - Date.UTC(2000, 0, 6, 18, 14)) / 864e5) % cycle + cycle) % cycle; return age / cycle; };

    root.OluSeasonArt = { TAU, R, pick, make, surface, radial, linear, disc, glow, petal, flower, leaf, LEAVES, LEAF_COLOURS, crystal, sparkle, flame, diya, marigold, mango, balloon, BALLOONS, gift, FOIL, ribbon, bubble, moon, moonPhase, noise };
})(typeof self !== 'undefined' ? self : window);
