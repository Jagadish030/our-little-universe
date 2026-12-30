/* ─── What follows the cursor in each theme ───
   One canvas in front of the page, for a mouse only: phones and people who
   asked for less motion never get it. Everything keeps the small size the
   trails always had. The canvas is put away the moment the last piece has
   faded, so a resting cursor costs nothing. Normal keeps its own hearts (in
   index-app.js) and Aura has its own flowing colour (index-seasonal-effects.js). */
(function () {
    'use strict';
    const A = window.OluSeasonArt, layer = document.getElementById('seasonalLayer'), site = document.getElementById('siteContent');
    if (!A || !layer || !site || !window.matchMedia || !matchMedia('(hover: hover) and (pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const { TAU, R, pick, make } = A;
    const cv = document.createElement('canvas'); cv.id = 'seasonTrail'; cv.setAttribute('aria-hidden', 'true'); cv.style.display = 'none'; site.insertBefore(cv, site.firstChild);
    const X = cv.getContext('2d'); if (!X) return;
    let K = 1, W = 0, H = 0, name = '', dark = false, kit = null, bits = [], raf = 0, last = 0, born = 0, px = null, py = 0, box = null;

    const put = (s, x, y, turn, sx, sy, a) => {
        if (a <= .004) return; const c = Math.cos(turn) * K, n = Math.sin(turn) * K; X.setTransform(c * sx, n * sx, -n * sy, c * sy, x * K, y * K); X.globalAlpha = a > 1 ? 1 : a; X.drawImage(s.c, -s.w / 2, -s.h / 2, s.w, s.h);
    };
    const soft = (r, stops) => make(r * 2, r * 2, K, (x) => A.glow(x, r, stops)), out = (u) => 1 - Math.pow(1 - u, 2), hump = (u, p = .18) => (u < p ? u / p : 1 - (u - p) / (1 - p));
    const spark = (c, core) => soft(4.5, [[0, core || '#fff'], [.22, core || '#fff'], [.4, `rgba(${c},.8)`], [1, `rgba(${c},0)`]]);
    /* pieces that flutter down from the cursor: petals, leaves, foil */
    const flutter = (pics, size, down) => ({ every: 130, add(x, y) { bits.push({ x, y, t: 0, l: R(1.45, 1.8), pic: pick(pics), s: R(...size), dx: R(-22, 22), turn: R(0, TAU), spin: R(-2.2, 2.2), flip: R(0, TAU), fs: R(3, 5.5) }); }, draw(b, u) { put(b.pic, b.x + b.dx * u + Math.sin(u * 5 + b.flip) * 5, b.y + down * (u * .55 + u * u * .45), b.turn + b.spin * u, b.s * Math.max(.18, Math.abs(Math.cos(b.flip + b.fs * u))), b.s, Math.min(1, (1 - u) * 1.9)); } });
    /* tiny embers, thrown off as the cursor moves */
    const embers = (pics, { n = 1, up = .4, fall = 74, tap = 0, speed = 46 } = {}) => {
        const add = (x, y, count, power) => { for (let i = 0; i < count; i++) { const a = R(0, TAU), v = R(.35, 1.3) * speed * power; bits.push({ x, y, t: 0, l: R(.42, .82), pic: pick(pics), s: R(.42, .95), vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * up, w: R(0, TAU) }); } };
        return { every: 22, tap: tap && ((x, y) => add(x, y, tap, 2.6)), add: (x, y, far) => add(x, y, Math.min(3, n + (far / 40 | 0)), 1), draw(b, u, dt) { b.vy += fall * dt; b.x += b.vx * dt; b.y += b.vy * dt; const s = b.s * (1 - u * .5); put(b.pic, b.x, b.y, 0, s, s, (1 - u) * (.72 + .28 * Math.sin(b.t * 34 + b.w))); } };
    };
    const KIT = {
        rain() {        // a ring of water has a bright side and a dark side
            const lit = dark ? '214,234,246' : '255,255,255', deep = dark ? '96,146,176' : '86,124,154';
            return { every: 160, add(x, y) { bits.push({ x, y, t: 0, l: .95 }); }, draw(b, u) {
                X.setTransform(K, 0, 0, K, 0, 0); X.globalAlpha = 1;
                for (let i = 0; i < 3; i++) { const p = u - i * .13; if (p <= 0) continue; const r = out(p) * 32, a = Math.pow(1 - u, 1.4) * [.75, .45, .25][i]; X.lineWidth = 1.5 - p * .7; X.strokeStyle = `rgba(${deep},${a})`; X.beginPath(); X.ellipse(b.x, b.y, r, r * .82, 0, 0, TAU); X.stroke(); X.strokeStyle = `rgba(${lit},${a})`; X.beginPath(); X.ellipse(b.x, b.y - .9, r * .97, r * .79, 0, Math.PI * 1.05, Math.PI * 1.95); X.stroke(); }
            } };
        },
        snow() { const c = dark ? 'rgba(240,248,255,.98)' : 'rgba(112,156,192,.95)', pics = [0, 1, 2].map((k) => make(18, 18, K, (x) => { A.glow(x, 9, [[0, dark ? 'rgba(210,232,255,.3)' : 'rgba(255,255,255,.75)'], [1, 'rgba(255,255,255,0)']]); A.crystal(x, 15, c, k); })); return { every: 130, add(x, y) { bits.push({ x, y, t: 0, l: 1.8, pic: pick(pics), s: R(.6, 1), dx: R(-15, 15), turn: R(0, 1), spin: R(-1.4, 1.4) }); }, draw(b, u) { put(b.pic, b.x + b.dx * u + Math.sin(u * 6 + b.turn * 6) * 3, b.y + 46 * u, b.turn + b.spin * u, b.s, b.s, Math.min(1, (1 - u) * 1.7)); } }; },
        blossom: () => flutter([['#fff3f6', '#f49ab8'], ['#ffe9ef', '#ee7fa3']].map(([a, b]) => make(13, 13, K, (x) => A.petal(x, 12, a, b))), [.8, 1], 46),
        autumn: () => flutter(A.LEAF_COLOURS.slice(0, 4).map((c, i) => make(14, 14, K, (x) => A.leaf(x, 13, i % 3, c))), [.82, 1], 50),
        stars: () => flutter(A.FOIL.flatMap((c) => [make(6, 14, K, (x) => A.ribbon(x, 13, c)), make(8, 5, K, (x) => { x.fillStyle = A.linear(x, -3, -2, 3, 2, [[0, c[0]], [.5, c[1]], [1, c[0]]]); x.fillRect(-3.2, -1.9, 6.4, 3.8); })]), [.85, 1.05], 48),
        night() { const pic = make(18, 18, K, (x) => A.sparkle(x, 17, dark ? '#fff8e2' : '#6f8fc6', dark ? 'rgba(190,214,255,.4)' : 'rgba(255,255,255,.7)')), edge = make(18, 18, K, (x) => A.sparkle(x, 17.8, 'rgba(72,100,156,.95)')); return { every: 130, add(x, y) { bits.push({ x, y, t: 0, l: 1.1, s: R(.55, .95), turn: R(-.3, .3) }); }, draw(b, u) { const s = b.s * (.45 + .55 * out(Math.min(1, u * 2.5))); if (!dark) put(edge, b.x, b.y - 16 * u, b.turn + u * .4, s, s, hump(u, .25)); put(pic, b.x, b.y - 16 * u, b.turn + u * .4, s * (dark ? 1 : .8), s * (dark ? 1 : .8), hump(u, .25)); } }; },
        fireflies() { const pic = soft(11, dark ? [[0, 'rgba(255,255,226,1)'], [.14, 'rgba(250,250,170,.95)'], [.3, 'rgba(226,236,110,.4)'], [1, 'rgba(200,222,90,0)']] : [[0, 'rgba(255,255,236,1)'], [.13, 'rgba(255,236,130,1)'], [.3, 'rgba(255,200,60,.6)'], [1, 'rgba(255,184,48,0)']]); return { every: 130, add(x, y) { bits.push({ x, y, t: 0, l: 1.6, pic, s: R(.65, 1), dx: R(-13, 13), p: R(0, TAU) }); }, draw(b, u) { put(pic, b.x + Math.sin(u * 4 + b.p) * b.dx, b.y - 24 * u, 0, b.s, b.s, hump(u, .15) * (.62 + .38 * Math.cos(u * 11))); } }; },
        bubbles() { const pics = [0, 1.7, 3.4].map((a) => make(24, 24, K, (x) => A.bubble(x, 22, a))); return { every: 130, add(x, y) { bits.push({ x: x + R(-4, 4), y, t: 0, l: R(1.1, 1.4), pic: pick(pics), s: R(8, 21) / 22, dx: R(-9, 9), pop: Math.random() < .5 }); }, draw(b, u) { const x = b.x + Math.sin(u * 5 + b.dx) * 5, y = b.y - 62 * out(u); if (u < .82) put(b.pic, x, y, 0, b.s * (.7 + .3 * out(Math.min(1, u * 5))), b.s * (.7 + .3 * out(Math.min(1, u * 5))), .95); else { const p = (u - .82) / .18; X.setTransform(K, 0, 0, K, 0, 0); X.globalAlpha = 1 - p; X.strokeStyle = dark ? 'rgba(226,242,250,.8)' : 'rgba(116,168,194,.9)'; X.lineWidth = 1; X.setLineDash([2, 3 + p * 5]); X.beginPath(); X.arc(x, y, b.s * 11 * (1 + p * .5), 0, TAU); X.stroke(); X.setLineDash([]); } } }; },
        festival: () => embers(dark ? [spark('255,184,84'), spark('255,140,60', '#fff1c4'), spark('255,214,120')] : [spark('240,140,30', '#ffb93c'), spark('224,96,32', '#ff9a3c'), spark('236,170,40', '#ffd257')], { up: .9, fall: 20, speed: 34 }),
        fireworks: () => embers(dark ? [spark('255,206,110'), spark('255,170,110', '#fff3d6'), spark('240,140,150'), spark('244,204,130')] : [spark('226,150,34', '#f0a52c'), spark('226,96,66', '#ee7a4c'), spark('206,82,104', '#dd6a80')], { tap: 18 }),
        clear: () => embers([spark(dark ? '255,220,150' : '238,170,60', dark ? '#fff6dc' : '#ffc95e')], { up: .5, fall: 12, speed: 22 })     // "My weather" under an open sky
    };
    const NAMES = ['rain', 'snow', 'blossom', 'autumn', 'bubbles', 'stars', 'night', 'festival', 'fireflies', 'fireworks'];
    const which = () => NAMES.find((n) => layer.classList.contains(n)) || (layer.classList.contains('weather') ? 'clear' : '');

    function size() { K = Math.min(window.devicePixelRatio || 1, 1.5); W = window.innerWidth; H = window.innerHeight; cv.width = Math.round(W * K); cv.height = Math.round(H * K); box = null; }
    function sync() { const n = which(), d = document.body.classList.contains('dark-mode'); if (n === name && d === dark) return; name = n; dark = d; kit = null; rest(); px = null; }
    function rest() { bits = []; if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; cv.style.display = 'none'; }
    function frame(now) {
        if (!bits.length || document.hidden) return rest();
        raf = requestAnimationFrame(frame); const gap = now - last; if (last && gap < 13) return; const dt = last ? Math.min(.05, gap / 1000) : .016; last = now;
        X.setTransform(1, 0, 0, 1, 0, 0); if (box) X.clearRect(box[0], box[1], box[2] - box[0], box[3] - box[1]);     // only where the trail was
        let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
        bits = bits.filter((b) => { b.t += dt; const u = b.t / b.l; if (u >= 1) return false; kit.draw(b, u, dt); x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x); y1 = Math.max(y1, b.y); return true; });
        const m = 84; box = bits.length ? [Math.floor((x0 - m) * K), Math.floor((y0 - m) * K), Math.ceil((x1 + m) * K), Math.ceil((y1 + m) * K)] : [0, 0, cv.width, cv.height];
    }
    function start() { if (raf) return; if (cv.style.display !== 'block') { if (W !== window.innerWidth || H !== window.innerHeight || cv.width < 2) size(); else { X.setTransform(1, 0, 0, 1, 0, 0); X.clearRect(0, 0, cv.width, cv.height); } cv.style.display = 'block'; box = null; } raf = requestAnimationFrame(frame); }
    const quiet = () => !name || site.classList.contains('hidden') || document.body.classList.contains('gm-playing') || document.body.classList.contains('doodle-drawing');
    const ready = () => { if (!cv.width || W !== window.innerWidth || H !== window.innerHeight) size(); if (!kit) kit = KIT[name](); };
    window.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch' || quiet()) return; const now = performance.now(), far = px === null ? 0 : Math.hypot(e.clientX - px, e.clientY - py); if (px === null) { px = e.clientX; py = e.clientY; return; }
        if (now - born < (kit ? kit.every : 0)) return; born = now; px = e.clientX; py = e.clientY; if (!far) return;
        ready(); kit.add(e.clientX, e.clientY, far); if (bits.length > 200) bits.splice(0, bits.length - 200); start();
    }, { passive: true });
    window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' || quiet()) return; ready(); if (kit.tap) { kit.tap(e.clientX, e.clientY); start(); } }, { passive: true });
    window.addEventListener('resize', () => { rest(); W = 0; }, { passive: true });
    new MutationObserver(sync).observe(layer, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    sync();
    window.OluTrail = { info: () => ({ name, bits: bits.length, running: !!raf, shown: cv.style.display }) };
})();
