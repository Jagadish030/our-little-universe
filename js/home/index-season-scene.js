/* ─── The scenes behind the page ───
   One canvas, behind everything, drawing whichever theme is chosen in
   Settings. It only watches the class on #seasonalLayer, so whoever changes
   the theme does not need to know about it. Normal ("none") has no scene and
   nothing here runs. It rests when the tab is hidden, while the lock screen
   is up, and while one of you draws or plays. */
(function () {
    'use strict';
    const A = window.OluSeasonArt, layer = document.getElementById('seasonalLayer'), site = document.getElementById('siteContent');
    if (!A || !layer || !site) return;
    const { TAU, R, pick, make } = A;
    const calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    const NAMES = ['rain', 'snow', 'blossom', 'autumn', 'bubbles', 'stars', 'night', 'festival', 'fireflies', 'fireworks', 'aura'];
    const cv = document.createElement('canvas'); cv.id = 'seasonalFxCanvas'; cv.width = cv.height = 1; cv.setAttribute('aria-hidden', 'true');
    layer.after(cv);
    const X = cv.getContext('2d'); if (!X) return;

    /* the full screen height, address bar or not: a bar that hides while you
       scroll must not wipe and restart the drawing */
    const ruler = document.createElement('i');
    ruler.style.cssText = 'position:fixed;top:0;left:0;width:0;height:100vh;height:100lvh;visibility:hidden;pointer-events:none;';
    document.body.appendChild(ruler);

    let W = 0, H = 0, K = 1, dark = false, small = false, name = '', scene = null, raf = 0, last = 0, clock = 0;
    const put = (s, x, y, turn, sx, sy, a) => {
        if (a <= .004) return; const c = Math.cos(turn) * K, n = Math.sin(turn) * K;
        X.setTransform(c * sx, n * sx, -n * sy, c * sy, x * K, y * K); X.globalAlpha = a > 1 ? 1 : a; X.drawImage(s.c, -s.w / 2, -s.h / 2, s.w, s.h);
    };
    const flat = () => { X.setTransform(K, 0, 0, K, 0, 0); X.globalAlpha = 1; };
    const list = (n, f) => Array.from({ length: n }, (_, i) => f(i)), some = (big, little) => (small ? little : big);
    const soft = (r, stops) => make(r * 2, r * 2, K, (x) => A.glow(x, r, stops));
    /* how strongly something may show at x: quieter behind the words in the middle */
    const aside = (x, low = .55) => { const d = Math.abs(x / W - .5) * 2, e = Math.max(0, Math.min(1, (d - .28) / .4)); return low + (1 - low) * e; };

    /* ── monsoon ── */
    function rain() {
        const ink = dark ? '178,208,228' : '92,122,148';
        const streak = (l, w, a) => make(w + 2, l, K, (x) => { x.fillStyle = A.linear(x, 0, -l / 2, 0, l / 2, [[0, `rgba(${ink},0)`], [.8, `rgba(${ink},${a})`], [1, `rgba(${ink},${a * .5})`]]); x.beginPath(); x.ellipse(0, 0, w / 2, l / 2, 0, 0, TAU); x.fill(); });
        const kinds = [streak(18, 1, .4), streak(30, 1.3, .5), streak(46, 1.7, .52)], lean = .17;
        const fall = list(some(92, 40), (i) => { const d = i % 7 === 0 ? 2 : i % 3 === 0 ? 1 : 0; return { d, x: R(-60, W + 160), y: R(-60, H), v: [520, 760, 1050][d] * R(.9, 1.1) }; });
        /* beads on the window: they sit, gather, then run */
        const bead = make(24, 26, K, (x) => {
            x.beginPath(); x.moveTo(0, -11); x.bezierCurveTo(6, -5, 9, 0, 9, 4); x.arc(0, 4, 9, 0, Math.PI); x.bezierCurveTo(-9, 0, -6, -5, 0, -11); x.closePath();
            x.fillStyle = A.linear(x, 0, -10, 0, 13, dark ? [[0, 'rgba(20,34,48,.5)'], [.55, 'rgba(120,150,172,.22)'], [1, 'rgba(228,242,250,.62)']] : [[0, 'rgba(74,100,124,.42)'], [.55, 'rgba(150,176,196,.24)'], [1, 'rgba(255,255,255,.9)']]); x.fill();
            x.strokeStyle = dark ? 'rgba(210,230,242,.3)' : 'rgba(76,104,130,.34)'; x.lineWidth = .8; x.stroke();
            x.fillStyle = 'rgba(255,255,255,.95)'; x.beginPath(); x.ellipse(-3.4, -.5, 1.5, 2.5, .35, 0, TAU); x.fill();
        });
        const fresh = (b, y) => Object.assign(b, { x: R(0, W), y, s: R(.2, .5), v: 0, wait: R(1, 14), wob: R(0, 9), tail: [] });
        const beads = list(some(24, 11), () => fresh({}, R(0, H * .9)));
        let next = R(3, 5), bolt = null, flash = 0;
        function strike() {
            const side = Math.random() < .5, pts = [], arms = []; let x = side ? R(W * .05, W * .24) : R(W * .76, W * .95), y = -6; const end = H * R(.3, .5);
            while (y < end) { pts.push([x, y]); if (pts.length > 3 && Math.random() < .2) { const arm = [[x, y]]; let ax = x, ay = y; const d = Math.random() < .5 ? -1 : 1; for (let i = 0; i < 6; i++) { ax += d * R(5, 15); ay += R(8, 18); arm.push([ax, ay]); } arms.push(arm); } x += R(-13, 13); y += R(9, 20); }
            bolt = { t: 0, pts, arms, seen: Math.random() < .7 };
        }
        /* one soft double flicker, never more than two in a second */
        const glare = (t) => (t < .07 ? t / .07 * .75 : t < .17 ? .75 - (t - .07) / .1 * .6 : t < .24 ? .15 + (t - .17) / .07 * .85 : t < 1 ? Math.pow(1 - (t - .24) / .76, 2.4) : 0);
        return { fps: 60, draw(dt) {
            if ((next -= dt) < 0) { strike(); next = R(7, 12); }
            flash = 0;
            if (bolt) {
                bolt.t += dt; flash = glare(bolt.t); if (bolt.t > 1) bolt = null;
                if (flash > .01) {
                    flat(); const g = X.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `rgba(${dark ? '206,224,248' : '255,255,255'},${(dark ? .36 : .8) * flash})`); g.addColorStop(1, `rgba(${dark ? '206,224,248' : '255,255,255'},${(dark ? .1 : .3) * flash})`); X.fillStyle = g; X.fillRect(0, 0, W, H);
                    if (bolt && bolt.seen && bolt.t < .5) { X.lineJoin = X.lineCap = 'round'; const line = (p, w, c) => { X.strokeStyle = c; X.lineWidth = w; X.beginPath(); p.forEach(([a, b], i) => (i ? X.lineTo(a, b) : X.moveTo(a, b))); X.stroke(); }; const glowing = dark ? '170,205,255' : '120,150,205', core = dark ? '255,255,255' : '250,252,255';
                        for (const [w, a] of [[9, .1], [4.5, .24]]) line(bolt.pts, w, `rgba(${glowing},${a * flash})`); bolt.arms.forEach((p) => line(p, 2.4, `rgba(${glowing},${.3 * flash})`)); line(bolt.pts, 1.7, `rgba(${core},${.95 * flash})`); bolt.arms.forEach((p) => line(p, .8, `rgba(${core},${.7 * flash})`)); }
                }
            }
            for (const p of fall) { p.y += p.v * dt; p.x -= p.v * lean * dt; if (p.y > H + 40) { p.y = -50; p.x = R(0, W + H * lean + 40); } put(kinds[p.d], p.x, p.y, lean, 1, 1, aside(p.x, .6) * (1 + flash * .5)); }
            for (const b of beads) {
                if (b.wait > 0) { b.wait -= dt; b.s += dt * .006; } else {
                    b.v += ((Math.sin(b.y * .045 + b.wob) > .3 ? 26 : 125) - b.v) * Math.min(1, dt * 3); b.y += b.v * dt; b.x += Math.sin(b.y * .06 + b.wob) * dt * 9;
                    if (!b.tail.length || b.y - b.tail[b.tail.length - 1].y > 15) b.tail.push({ x: b.x, y: b.y - 6, a: 1, s: R(.09, .2) * (b.s + .5) });
                    if (b.y > H + 20) fresh(b, R(0, H * .6));
                }
                b.tail = b.tail.filter((q) => (q.a -= dt * .4) > 0); for (const q of b.tail) put(bead, q.x, q.y, 0, q.s, q.s * .95, q.a * .7);
                put(bead, b.x, b.y, 0, b.s, b.s * (1 + Math.min(.35, b.v / 420)), aside(b.x, .5) * .9);
            }
        } };
    }

    /* ── snow ── */
    function snow() {
        const far = soft(5, [[0, 'rgba(255,255,255,.9)'], [.4, 'rgba(255,255,255,.55)'], [1, 'rgba(255,255,255,0)']]), near = soft(9, [[0, 'rgba(255,255,255,1)'], [.45, 'rgba(255,255,255,.85)'], [.7, dark ? 'rgba(235,244,255,.3)' : 'rgba(196,216,236,.5)'], [1, 'rgba(255,255,255,0)']]);
        const crystals = [0, 1, 2].map((k) => make(20, 20, K, (x) => { if (!dark) A.crystal(x, 18.6, 'rgba(120,158,190,.4)', k); A.crystal(x, 18, dark ? 'rgba(240,248,255,.95)' : 'rgba(255,255,255,1)', k); }));
        const n = some(74, 34), stars = some(14, 6);
        const flakes = list(n, (i) => { const d = i < stars ? 3 : i % 5 === 0 ? 2 : i % 2; return { d, x: R(0, W), y: R(-10, H), s: d === 3 ? R(.55, .85) : d === 2 ? R(.5, .75) : d ? R(.7, 1) : R(.4, .65), v: [16, 25, 38, 27][d] * R(.85, 1.2), p: R(0, TAU), q: R(.35, .8), r: R(-.5, .5), k: i % 3 }; });
        return { fps: 60, draw(dt, t) {
            const wind = Math.sin(t * .13) * 9 + Math.sin(t * .37 + 2) * 5;
            for (const f of flakes) {
                f.y += f.v * dt; f.x += (wind * (.4 + f.d * .25) + Math.sin(t * f.q + f.p) * 11) * dt;
                if (f.y > H + 14) { f.y = -14; f.x = R(0, W); } if (f.x < -14) f.x = W + 12; else if (f.x > W + 14) f.x = -12;
                if (f.d === 3) put(crystals[f.k], f.x, f.y, t * f.r + f.p, f.s * (.62 + .38 * Math.abs(Math.cos(t * f.q * .7 + f.p))), f.s, aside(f.x, .6) * .95); else put(f.d === 2 ? near : far, f.x, f.y, 0, f.s, f.s, [.6, .8, .85][f.d] * aside(f.x, .65));
            }
        } };
    }

    /* ── things that fall and turn over in the wind ── */
    function falling(items, { gust, sink, sway }) {
        const reset = (p, y) => Object.assign(p, { x: R(-W * .08, W), y, p: R(0, TAU), q: R(.5, 1), turn: R(0, TAU), spin: R(-.55, .55), flip: R(0, TAU), fs: R(1.1, 2.1) });
        items.forEach((p) => reset(p, R(-20, H)));
        return (dt, t) => {
            const wind = gust * (.5 + .5 * Math.sin(t * .21)) + gust * 1.1 * Math.pow(Math.max(0, Math.sin(t * .47 + 1.3)), 6);
            for (const p of items) {
                const flat01 = Math.abs(Math.cos(p.flip)), near = .6 + p.d * .35;   // lying flat it floats, on edge it slips down
                p.flip += p.fs * dt * (1 + wind * .012); p.turn += p.spin * dt + Math.cos(t * p.q + p.p) * dt * .5;
                p.y += sink * near * (1.25 - flat01 * .5) * dt; p.x += (wind * near + Math.cos(t * p.q + p.p) * sway * (.5 + flat01 * .5)) * dt;
                if (p.y > H + 24) reset(p, -24); if (p.x > W + 26) p.x = -24; else if (p.x < -30) p.x = W + 24;
                const c = Math.cos(p.flip), a = p.a * aside(p.x, .6), w = (c < 0 ? -1 : 1) * Math.max(.16, Math.abs(c));
                put(p.pic, p.x, p.y, p.turn, w * p.s, p.s, a); if (p.lit) { const shine = Math.pow(Math.max(0, Math.sin(p.flip * 1 + .5)), 5); if (shine > .03) put(p.lit, p.x, p.y, p.turn, w * p.s, p.s, a * shine * .8); }
            }
        };
    }
    const blurry = (w, h, px, draw) => { const sharp = make(w, h, K, draw); return make(w + px * 4, h + px * 4, K, (x) => { x.filter = `blur(${px * K}px)`; x.drawImage(sharp.c, -w / 2, -h / 2, w, h); }); };
    function blossom() {
        const inks = [['#fff3f6', '#f49ab8'], ['#ffe9ef', '#ee7fa3'], ['#fffafb', '#f7b3c8']];
        const nearby = inks.map(([a, b]) => make(20, 20, K, (x) => A.petal(x, 18, a, b))), away = inks.map(([a, b]) => blurry(14, 14, .9, (x) => A.petal(x, 12, a, b))), whole = make(22, 22, K, (x) => A.flower(x, 20));
        const items = list(some(30, 14), (i) => { const d = i % 3; return i < some(3, 1) ? { d: 1, pic: whole, s: R(.7, .9), a: .92 } : d === 0 ? { d, pic: pick(away), s: R(.6, .85), a: .62 } : { d, pic: pick(nearby), s: d === 2 ? R(.75, .95) : R(.5, .72), a: .94 }; });
        return { fps: 60, draw: falling(items, { gust: 24, sink: 34, sway: 26 }) };
    }
    function autumn() {
        const pics = []; for (let k = 0; k < 3; k++) for (const c of A.LEAF_COLOURS.slice(k % 2, 3 + k)) pics.push([make(24, 24, K, (x) => A.leaf(x, 22, k, c)), make(24, 24, K, (x) => { A.leaf(x, 22, k, ['#fff0bd', '#ffc766']); })]);
        const items = list(some(22, 10), (i) => { const d = i % 3, [pic, lit] = pick(pics); return { d, pic, lit, s: [.46, .62, .82][d] * R(.92, 1.08), a: d ? .95 : .72 }; }), tumble = falling(items, { gust: 20, sink: 40, sway: 38 });
        const ink = dark ? '190,210,220' : '110,118,122', thread = make(3, 24, K, (x) => { x.fillStyle = A.linear(x, 0, -12, 0, 12, [[0, `rgba(${ink},0)`], [1, `rgba(${ink},.42)`]]); x.fillRect(-.6, -12, 1.2, 24); });
        const drizzle = list(some(34, 14), () => ({ x: R(0, W), y: R(0, H), v: R(330, 460) }));
        return { fps: 60, draw(dt, t) { for (const p of drizzle) { p.y += p.v * dt; p.x -= p.v * .12 * dt; if (p.y > H + 20) { p.y = -20; p.x = R(0, W + 90); } put(thread, p.x, p.y, .12, 1, 1, aside(p.x, .5) * .8); } tumble(dt, t); } };
    }

    /* ── bubbles ── */
    function bubbles() {
        const pics = list(4, (i) => make(48, 48, K, (x) => { if (!dark) A.glow(x, 24, [[0, 'rgba(120,170,196,.0)'], [.8, 'rgba(120,170,196,.1)'], [1, 'rgba(120,170,196,0)']]); A.bubble(x, 46, i * 1.7); }));
        const drop = soft(3, [[0, 'rgba(255,255,255,.95)'], [.5, dark ? 'rgba(190,226,240,.7)' : 'rgba(126,180,204,.8)'], [1, 'rgba(150,200,220,0)']]);
        const reset = (b, y) => Object.assign(b, { x: R(W * .02, W * .98), y, s: R(14, 42) / 46, v: R(26, 52), p: R(0, TAU), q: R(.5, .9), pic: pick(pics), end: Math.random() < .5 ? R(H * .06, H * .5) : -60 });
        const all = list(some(18, 8), () => reset({}, R(0, H + 200))), pops = [];
        const burst = (b) => { pops.push({ x: b.x, y: b.y, r: b.s * 22, t: 0, bits: list(8, (i) => ({ a: i * TAU / 8 + R(-.3, .3), v: R(26, 62), s: R(.4, .95) })) }); reset(b, H + R(30, 160)); };
        return { fps: 60,
            touch(x, y) { const b = all.find((q) => Math.hypot(q.x - x, q.y - y) < q.s * 23 + 5); if (b) burst(b); return !!b; },
            draw(dt, t) {
                for (const b of all) { b.y -= b.v * (.7 + b.s * .4) * dt; const x = b.x += Math.sin(t * b.q + b.p) * 13 * dt; if (b.y < b.end) { if (b.end > 0) burst(b); else reset(b, H + R(30, 120)); continue; } const w = 1 + Math.sin(t * 2.1 + b.p) * .025; put(b.pic, x, b.y, Math.sin(t * .3 + b.p) * .3, b.s * w, b.s / w, aside(x, .6)); }
                for (let i = pops.length; i--;) { const p = pops[i]; p.t += dt; const u = p.t / .5; if (u >= 1) { pops.splice(i, 1); continue; } flat(); if (u < .5) { X.strokeStyle = `rgba(${dark ? '225,242,250' : '120,172,198'},${(1 - u * 2) * .7})`; X.lineWidth = 1.2 * (1 - u); X.setLineDash([4, 3 + u * 14]); X.beginPath(); X.arc(p.x, p.y, p.r * (1 + u * .5), 0, TAU); X.stroke(); X.setLineDash([]); } for (const d of p.bits) { const e = 1 - Math.pow(1 - u, 2); put(drop, p.x + Math.cos(d.a) * (p.r + d.v * .4 * e), p.y + Math.sin(d.a) * (p.r + d.v * .4 * e) + 26 * u * u, 0, d.s, d.s, 1 - u); } }
            } };
    }

    /* ── birthday ── */
    function stars() {
        const pics = A.BALLOONS.map((c) => make(40, 46, K, (x) => { x.translate(0, -2); A.balloon(x, 40, c); })), box = make(26, 26, K, (x) => { x.translate(0, 1); A.gift(x, 24); });
        const glint = make(18, 18, K, (x) => A.sparkle(x, 17, dark ? '#fff6d8' : '#f0b84a', dark ? 'rgba(255,226,150,.35)' : 'rgba(255,205,110,.35)'));
        const papers = A.FOIL.flatMap((c) => [make(10, 7, K, (x) => { x.fillStyle = A.linear(x, -4, -2, 4, 2, [[0, c[0]], [.5, c[1]], [1, c[0]]]); x.fillRect(-4, -2.4, 8, 4.8); }), make(10, 24, K, (x) => A.ribbon(x, 22, c))]);
        const n = some(8, 4), side = (i) => (i % 2 ? R(.82, .97) : R(.03, .18)) * W, size = some([.8, 1.12], [.6, .78]);
        const air = list(n, (i) => ({ i, x: side(i), y: H * (.12 + i / n) + R(-30, 30), s: R(...size), v: R(8, 13), p: R(0, TAU), pic: pics[i % pics.length], gift: i % 4 === 1 }));
        const bits = list(some(34, 15), () => ({ d: (Math.random() * 3) | 0, pic: pick(papers), s: R(.62, 1), a: .95 })), flutter = falling(bits, { gust: 12, sink: 44, sway: 24 });
        const twinkles = list(some(18, 9), () => ({ x: R(0, W), y: R(0, H * .9), s: R(.4, .95), p: R(0, TAU), q: R(.6, 1.3) }));
        return { fps: 60, draw(dt, t) {
            for (const s of twinkles) { const a = Math.pow(.5 + .5 * Math.sin(t * s.q + s.p), 3); if (a > .02) put(glint, s.x, s.y, 0, s.s * (.6 + a * .4), s.s * (.6 + a * .4), a * .85 * aside(s.x, .5)); }
            flutter(dt, t);
            for (const b of air) {
                b.y -= b.v * dt; if (b.y < -90) { b.y = H + 90; b.x = side(b.i); } const sway = Math.sin(t * .55 + b.p), x = b.x + sway * 9, lean = Math.cos(t * .55 + b.p) * .09, top = b.y + 23 * b.s, len = b.gift ? 34 * b.s : 44 * b.s, ex = x - Math.cos(t * .55 + b.p - .9) * 6;
                flat(); X.strokeStyle = dark ? 'rgba(255,244,228,.4)' : 'rgba(140,104,88,.45)'; X.lineWidth = .9; X.beginPath(); X.moveTo(x - Math.sin(lean) * 22 * b.s, top); X.bezierCurveTo(x + 5 * sway, top + len * .35, ex - 6 * sway, top + len * .65, ex, top + len); X.stroke();
                if (b.gift) put(box, ex, top + len + 11 * b.s, -lean * 1.4, b.s, b.s, .95); put(b.pic, x, b.y, lean, b.s, b.s, .94);
            }
        } };
    }

    /* ── night ── */
    function night() {
        const back = make(W, H, K, (x) => {
            x.translate(-W / 2, -H / 2); const N = A.noise(3), tint = dark ? ['255,255,255', '255,240,214', '205,224,255'] : ['255,255,255', '255,250,235', '255,255,255'];
            if (dark) for (let i = 0; i < 26; i++) { const p = i / 25, cx = W * (.02 + p * .96), cy = H * (.78 - p * .66) + (N(p * 6, 2) - .5) * 90, r = R(80, 170) * some(1, .6); x.fillStyle = A.radial(x, cx, cy, r, [[0, `rgba(150,176,226,${.035 + N(p * 9, 7) * .035})`], [1, 'rgba(150,176,226,0)']]); x.fillRect(cx - r, cy - r, r * 2, r * 2); }
            const count = Math.round(W * H / (dark ? 5200 : 9500)); for (let i = 0; i < count; i++) { const milky = Math.random() < .4, p = Math.random(), sx = milky ? W * p : R(0, W), sy = milky ? H * (.8 - p * .66) + (Math.random() + Math.random() - 1) * 130 : R(0, H), fade = 1 - Math.pow(Math.min(1, sy / H), dark ? 2.6 : 1.5) * .85; x.fillStyle = `rgba(${pick(tint)},${R(.25, .85) * fade * (dark ? 1 : .95)})`; A.disc(x, sx, sy, Math.random() < .12 ? R(.8, 1.2) : R(.4, .8)); }
        });
        const star = soft(9, dark ? [[0, 'rgba(255,255,255,1)'], [.13, 'rgba(255,252,240,.95)'], [.3, 'rgba(206,224,255,.28)'], [1, 'rgba(180,206,255,0)']] : [[0, 'rgba(255,255,255,1)'], [.16, 'rgba(255,255,255,1)'], [.34, 'rgba(255,255,255,.4)'], [1, 'rgba(255,255,255,0)']]);
        const bright = list(some(34, 16), () => ({ x: R(0, W), y: Math.pow(Math.random(), 1.35) * H * (dark ? .92 : .7), s: Math.random() < .2 ? R(.8, 1.1) : R(.35, .7), p: R(0, TAU), q: R(.35, 1) }));
        const size = small ? 46 : Math.max(62, Math.min(88, W * .062)), moon = A.moon(size, A.moonPhase(Date.now()), K, dark), mx = small ? W - 42 : W * .92 - size * .5, my = small ? 40 : Math.max(size * .75, H * .07 + size * .5);
        const halo = make(size * 4, size * 4, .5, (x) => { const full = .35 + .65 * (1 - Math.abs(A.moonPhase(Date.now()) - .5) * 2); A.glow(x, size * 2, dark ? [[0, `rgba(226,234,252,${.3 * full})`], [.28, `rgba(206,220,250,${.2 * full})`], [.6, `rgba(180,202,246,${.06 * full})`], [1, 'rgba(180,202,246,0)']] : [[0, `rgba(255,255,255,${.6 * full})`], [.3, `rgba(255,253,246,${.38 * full})`], [1, 'rgba(255,253,246,0)']]); });
        let wait = R(3, 7), shot = null;
        return { get fps() { return shot ? 60 : 24; }, draw(dt, t) {
            put(back, W / 2, H / 2, 0, 1, 1, 1);
            for (const s of bright) { if (Math.hypot(s.x - mx, s.y - my) < size * .7) continue; const a = .42 + .58 * Math.pow(.5 + .5 * Math.sin(t * s.q + s.p), 2); put(star, s.x, s.y, 0, s.s * (.85 + a * .15), s.s * (.85 + a * .15), a * aside(s.x, .7)); }
            put(halo, mx, my, 0, 1, 1, .9 + .1 * Math.sin(t * .4)); put(moon, mx, my, -.3, 1, 1, dark ? 1 : .95);
            if (!shot && (wait -= dt) < 0) { const left = Math.random() < .5; /* down either side, never across the title */ shot = { t: 0, x: (left ? R(.2, .3) : R(.7, .8)) * W, y: R(.04, .34) * H, a: left ? Math.PI - R(.4, .75) : R(.4, .75), d: R(190, 300) * some(1, .55), l: R(.8, 1.2) }; wait = R(7, 15); }
            if (shot) { shot.t += dt / shot.l; if (shot.t >= 1) shot = null; else { const u = 1 - Math.pow(1 - shot.t, 2), hx = shot.x + Math.cos(shot.a) * shot.d * u, hy = shot.y + Math.sin(shot.a) * shot.d * u, tail = 100 * Math.sin(shot.t * Math.PI) * some(1, .7), a = Math.sin(Math.min(1, shot.t * 1.4) * Math.PI) || 0; if (a > 0 && tail > 1) { flat(); const tx = hx - Math.cos(shot.a) * tail, ty = hy - Math.sin(shot.a) * tail, g = X.createLinearGradient(tx, ty, hx, hy); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, `rgba(255,255,255,${.9 * a})`); X.strokeStyle = g; X.lineWidth = 1.5; X.lineCap = 'round'; X.beginPath(); X.moveTo(tx, ty); X.lineTo(hx, hy); X.stroke(); put(star, hx, hy, 0, .8, .8, a); } } }
        } };
    }

    /* ── fireflies ── */
    function fireflies() {
        const fly = soft(16, dark ? [[0, 'rgba(255,255,226,1)'], [.09, 'rgba(250,250,170,.95)'], [.2, 'rgba(226,236,110,.4)'], [.5, 'rgba(200,222,90,.1)'], [1, 'rgba(200,222,90,0)']] : [[0, 'rgba(255,255,236,1)'], [.1, 'rgba(255,240,140,1)'], [.2, 'rgba(255,190,44,.8)'], [.5, 'rgba(250,166,36,.28)'], [1, 'rgba(250,166,36,0)']]);
        const tall = some(58, 44), grass = make(W, tall, K, (x) => { x.translate(-W / 2, tall / 2); x.lineCap = 'round'; for (let i = 0; i < W / 3.2; i++) { const gx = R(-10, W + 10), away = .5 + .5 * Math.abs(gx / W - .5) * 2, h = R(.25, 1) * tall * .92 * away, b = R(-9, 9); x.strokeStyle = dark ? `rgba(${pick(['18,28,20', '26,38,26', '12,20,16'])},${R(.4, .8)})` : `rgba(${pick(['112,116,72', '134,126,78', '96,106,70'])},${R(.14, .34)})`; x.lineWidth = R(.7, 1.7); x.beginPath(); x.moveTo(gx, 1); x.quadraticCurveTo(gx + b * .2, -h * .6, gx + b, -h); x.stroke(); } });
        const flies = list(some(30, 14), () => ({ x: R(0, W), y: R(H * .16, H * .97), a: R(0, TAU), s: R(.42, .95), v: R(9, 20), t: R(0, 6), life: R(3.6, 6.4), p: R(0, TAU) }));
        return { fps: 40, draw(dt, t) {
            put(grass, W / 2, H - tall / 2, 0, 1, 1, 1);
            for (const f of flies) {
                f.a += (Math.sin(t * .7 + f.p) + Math.sin(t * 1.9 + f.p * 2) * .6) * dt * 1.1; f.x += Math.cos(f.a) * f.v * dt; f.y += (Math.sin(f.a) * f.v * .7 - 2) * dt;
                if (f.x < -16) f.x = W + 14; else if (f.x > W + 16) f.x = -14; if (f.y < H * .06 || f.y > H + 6) f.a = -f.a, f.y = Math.max(H * .06, Math.min(H + 6, f.y));
                f.t += dt; const u = (f.t % f.life) / f.life, glow = u < .12 ? u / .12 : u < .45 ? 1 - Math.pow((u - .12) / .33, 1.6) : 0; put(fly, f.x, f.y, 0, f.s * (.8 + glow * .2), f.s * (.8 + glow * .2), (.12 + glow * .88) * aside(f.x, .6));
            }
        } };
    }

    /* ── festival ── */
    function festival() {
        const swags = some(Math.max(4, Math.round(W / 270)), 3), step = W / swags, drop = some(30, 20), r = some(6.4, 5), kinds = [make(r * 2.3, r * 2.3, K, (x) => A.marigold(x, r)), make(r * 2.3, r * 2.3, K, (x) => A.marigold(x, r, '#e8961c', '#ffd95e'))], leaf = make(10, 22, K, (x) => A.mango(x, 21));
        const deep = drop + 78, garland = make(W, deep, K, (x) => {
            x.translate(-W / 2, -deep / 2); const set = (s, a, b, t = 0, k = 1) => { x.save(); x.translate(a, b); x.rotate(t); x.scale(k, k); x.drawImage(s.c, -s.w / 2, -s.h / 2, s.w, s.h); x.restore(); };
            for (let i = 0; i < swags; i++) { let prev = null, n = 0; for (let p = 0; p <= 1; p += .004) { const gx = (i + p) * step, gy = 3 + Math.sin(p * Math.PI) * drop; if (!prev || Math.hypot(gx - prev[0], gy - prev[1]) > r * 1.72) { set(kinds[(n++ >> 1) % 2], gx, gy, R(0, TAU), R(.94, 1.06)); prev = [gx, gy]; } } }
            for (let i = 0; i <= swags; i++) { const gx = i * step, long = some(4, 3); for (const d of [-1, 0, 1]) set(leaf, gx + d * 7, 11, -d * .45, some(1, .8)); for (let q = 0; q < long; q++) set(kinds[q % 2], gx, 6 + q * r * 1.75, R(0, TAU), 1 - q * .06); }
        });
        const lamp = make(44, 40, K, (x) => { x.translate(0, 4); A.diya(x, 40); }), fire = make(12, 24, K, (x) => A.flame(x, 20)), halo = soft(46, dark ? [[0, 'rgba(255,190,96,.42)'], [.35, 'rgba(255,160,70,.16)'], [1, 'rgba(255,150,60,0)']] : [[0, 'rgba(255,196,96,.5)'], [.4, 'rgba(255,176,84,.18)'], [1, 'rgba(255,170,80,0)']]);
        const leafs = [['#ffcf5c', '#ee9421'], ['#ffb648', '#dd6d12']].map(([a, b]) => make(13, 13, K, (x) => A.petal(x, 12, a, b)));
        const S = some(1, .74), hang = some([[.045, 142], [.15, 92], [.85, 92], [.955, 142]], [[.93, 62]]).map(([p, l], i) => ({ x: p * W, l, p: i * 1.7 })), floor = small ? [] : [.035, .1, .165, .835, .9, .965].map((p, i) => ({ x: p * W, y: H - 24, p: i * 2.3 }));
        const petals = list(some(16, 8), (i) => ({ d: i % 3, pic: pick(leafs), s: R(.6, .9), a: .9 })), drift = falling(petals, { gust: 9, sink: 24, sway: 20 }), mote = soft(5, [[0, 'rgba(255,240,196,1)'], [.3, 'rgba(255,196,92,.7)'], [1, 'rgba(255,170,70,0)']]), motes = list(some(18, 9), () => ({ x: R(0, W), y: R(0, H), v: R(7, 16), p: R(0, TAU), s: R(.4, .8) }));
        function light(x, y, turn, t, p, k) { const f = Math.sin(t * 9 + p) * .5 + Math.sin(t * 15.7 + p * 3) * .3 + Math.sin(t * 4.1 + p) * .2, c = Math.cos(turn), s = Math.sin(turn), wx = 8.4 * k, wy = -12 * k, fx = x + wx * c - wy * s, fy = y + wx * s + wy * c; put(halo, fx, fy, 0, k * (1 + f * .05), k * (1 + f * .05), .88 + f * .12); put(lamp, x, y, turn, k, k, 1); put(fire, fx, fy - f * .5, turn * .4 + f * .06, k * .8 * (1 - f * .06), k * .8 * (1 + f * .1), .97); }
        return { fps: 40, draw(dt, t) {
            for (const m of motes) { m.y -= m.v * dt; m.x += Math.sin(t * .8 + m.p) * 7 * dt; if (m.y < -8) { m.y = H + 8; m.x = R(0, W); } put(mote, m.x, m.y, 0, m.s, m.s, (.45 + .55 * Math.sin(t * 2 + m.p)) * aside(m.x, .5)); }
            drift(dt, t);
            for (const h of hang) { const turn = Math.sin(t * .8 + h.p) * .035, x = h.x + Math.sin(turn) * -h.l, y = Math.cos(turn) * h.l; flat(); X.strokeStyle = dark ? 'rgba(226,186,112,.75)' : 'rgba(176,122,52,.75)'; X.lineWidth = 1; X.beginPath(); X.moveTo(h.x, 0); X.lineTo(x, y - 30 * S); X.moveTo(x - 18 * S, y - 1); X.lineTo(x, y - 30 * S); X.lineTo(x + 19 * S, y - 2); X.stroke(); light(x, y, turn, t, h.p, S); }
            for (const f of floor) light(f.x, f.y, 0, t, f.p, .95);
            put(garland, W / 2, deep / 2, 0, 1, 1, 1);
        } };
    }

    /* ── fireworks ── */
    function fireworks() {
        const inks = dark ? ['255,214,130', '255,150,150', '150,226,214', '255,186,120', '255,240,214', '255,128,150'] : ['222,140,28', '214,72,92', '34,146,140', '232,108,48', '196,120,36', '206,62,104'];
        const sparks = inks.map((c) => soft(5, [[0, dark ? 'rgba(255,255,255,1)' : `rgba(${c},1)`], [.2, dark ? 'rgba(255,252,240,.95)' : `rgba(${c},1)`], [.36, `rgba(${c},${dark ? .75 : .7})`], [1, `rgba(${c},0)`]])), bloom = inks.map((c) => make(160, 160, .5, (x) => A.glow(x, 80, [[0, `rgba(${c},${dark ? .3 : .2})`], [.4, `rgba(${c},.09)`], [1, `rgba(${c},0)`]])));
        const up = [], out = [], lights = []; let wait = .3; const size = some(1, .62);
        const launch = () => { const p = Math.random(), x = W * (p < .43 ? R(.07, .27) : p < .86 ? R(.73, .93) : R(.36, .64)), y = H * (p < .86 ? R(.12, .46) : R(.05, .1)); up.push({ x: x + R(-26, 26), y: H + 8, tx: x, ty: y, t: 0, l: R(1, 1.35), c: (Math.random() * inks.length) | 0 }); };
        const burst = (r) => {
            const kind = Math.random(), n = some(74, 40), other = (Math.random() * inks.length) | 0, big = R(118, 168) * size, tilt = R(0, TAU), squash = R(.35, .8);
            lights.push({ x: r.tx, y: r.ty, c: r.c, t: 0 });
            for (let i = 0; i < n; i++) { let a, v, z = 1; if (kind < .24) { a = i * TAU / n; v = big; z = squash; } else { a = R(0, TAU); v = big * Math.sqrt(1 - Math.pow(R(-1, 1), 2)) * R(.86, 1.06); } const cx = Math.cos(a) * v, cy = Math.sin(a) * v * z, willow = kind > .78; out.push({ x: r.tx, y: r.ty, vx: z < 1 ? cx * Math.cos(tilt) - cy * Math.sin(tilt) : cx, vy: z < 1 ? cx * Math.sin(tilt) + cy * Math.cos(tilt) : cy, t: 0, l: willow ? R(1.7, 2.5) : R(1.15, 1.75), g: willow ? 34 : 46, drag: willow ? 1.5 : 1.9, c: i % 4 === 0 ? other : r.c, s: R(.5, .85), w: R(0, TAU), hx: r.tx, hy: r.ty, kx: r.tx, ky: r.ty }); }
        };
        return { get fps() { return 60; }, draw(dt, t) {
            if ((wait -= dt) < 0) { launch(); wait = Math.random() < .22 ? .3 : R(1, 1.9) * some(1, 1.35); }
            X.globalCompositeOperation = dark ? 'lighter' : 'source-over';
            for (let i = lights.length; i--;) { const l = lights[i]; l.t += dt; if (l.t > .8) { lights.splice(i, 1); continue; } const s = size * (1.1 + l.t); put(bloom[l.c], l.x, l.y, 0, s, s, Math.pow(1 - l.t / .8, 2)); }
            for (let i = up.length; i--;) { const r = up[i]; r.t += dt / r.l; if (r.t >= 1) { burst(r); up.splice(i, 1); continue; } for (let k = 0; k < 7; k++) { const u = Math.max(0, r.t - k * .016), e = 1 - Math.pow(1 - u, 2.1); put(sparks[r.c], r.x + (r.tx - r.x) * e + Math.sin(u * 26 + r.x) * 1.1, r.y + (r.ty - r.y) * e, 0, .62 - k * .07, .62 - k * .07, (.85 - k * .11) * Math.min(1, (1 - r.t) * 3 + .3)); } }
            for (let i = out.length; i--;) {
                const p = out[i]; p.t += dt; const u = p.t / p.l; if (u >= 1) { out[i] = out[out.length - 1]; out.pop(); continue; }
                const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; const e = Math.min(1, dt * 11); p.hx += (p.x - p.hx) * e; p.hy += (p.y - p.hy) * e; p.kx += (p.hx - p.kx) * e; p.ky += (p.hy - p.ky) * e;
                const a = Math.pow(1 - u, 1.25) * (u > .5 ? .62 + .38 * Math.sin(t * 24 + p.w) : 1) * aside(p.x, .6), s = p.s * (1 - u * .45); put(sparks[p.c], p.kx, p.ky, 0, s * .5, s * .5, a * .3); put(sparks[p.c], p.hx, p.hy, 0, s * .72, s * .72, a * .5); put(sparks[p.c], p.x, p.y, 0, s, s, a);
            }
            X.globalCompositeOperation = 'source-over';
        } };
    }

    /* ── aura ── the same northern lights as before, but painted tiny and
       stretched: the page no longer has to repaint a whole screen of colour */
    function aura() {
        const bands = [[.9, .6, .15, .05, '70,230,180', .38, .65, 0, .3, 0, .1], [.8, .55, .55, 0, '150,110,240', .34, .6, 1, .7, 0, .15], [.75, .5, .88, .12, '70,150,245', .3, .6, .5, .2, .2, 0]];
        return { fps: 12, draw(dt, t) {
            const e = calm ? 0 : .5 - .5 * Math.cos(t * TAU / 18), w = W * 2, h = H * 2;
            X.setTransform(K, 0, 0, K, 0, 0); X.globalAlpha = 1; let g = X.createRadialGradient(0, 0, 0, 0, 0, 1);
            const oval = (cx, cy, rx, ry, c, a, end) => { X.setTransform(K * rx, 0, 0, K * ry, cx * K, cy * K); g = X.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(${c},${a})`); g.addColorStop(end, `rgba(${c},0)`); X.fillStyle = g; X.fillRect((-cx - 9) / rx, (-cy - 9) / ry, (W + 18) / rx, (H + 18) / ry); };
            oval(W * .5, H * .3, W * .7071, H * .9899, '168,85,247', .1, .6);
            for (const [rx, ry, cx, cy, c, a, end, x0, x1, y0, y1] of bands.slice().reverse()) oval(cx * w - W * (x0 + (x1 - x0) * e), cy * h - H * (y0 + (y1 - y0) * e), rx * w, ry * h, c, a, end);
        } };
    }

    const MAKE = { rain, snow, blossom, autumn, bubbles, stars, night, festival, fireflies, fireworks, aura };

    /* ── running it ── */
    const resting = () => document.hidden || site.classList.contains('hidden') || document.body.classList.contains('gm-playing') || document.body.classList.contains('doodle-drawing');
    function fit() {
        const w = window.innerWidth, h = ruler.offsetHeight || window.innerHeight; if (w === W && h === H && cv.width > 1) return false;
        W = w; H = h; small = w <= 600; return true;
    }
    function paint(dt) { X.setTransform(1, 0, 0, 1, 0, 0); X.clearRect(0, 0, cv.width, cv.height); scene.draw(dt, clock); }
    function frame(now) {
        raf = 0; if (!scene) return; if (resting()) { last = 0; return; }
        raf = requestAnimationFrame(frame); const gap = now - last; if (last && gap < 1000 / scene.fps - 3) return;
        const dt = last ? Math.min(gap / 1000, .06) : .016; last = now; clock += dt; paint(dt);
    }
    const wake = () => { if (scene && !calm && !raf && !resting()) { last = 0; raf = requestAnimationFrame(frame); } };
    function build() {
        fit(); dark = document.body.classList.contains('dark-mode'); const dpr = window.devicePixelRatio || 1; K = name === 'aura' ? .125 : Math.min(dpr, small ? 2 : 1.5);
        cv.width = Math.max(1, Math.round(W * K)); cv.height = Math.max(1, Math.round(H * K)); scene = null;
        try { scene = MAKE[name](); } catch (err) { console.error('The theme could not be drawn:', err); cv.style.display = 'none'; return; }
        cv.style.display = 'block'; if (calm) { clock = 4; paint(.016); } else wake();
    }
    function sync() {
        const now = NAMES.find((n) => layer.classList.contains(n)) || ''; if (now === name) return; name = now;
        if (!name) { scene = null; if (raf) cancelAnimationFrame(raf); raf = 0; cv.style.display = 'none'; cv.width = cv.height = 1; return; }
        build();
    }
    let later = 0; window.addEventListener('resize', () => { clearTimeout(later); later = setTimeout(() => { if (name && fit()) build(); }, 180); }, { passive: true });
    document.addEventListener('visibilitychange', wake);
    new MutationObserver(sync).observe(layer, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(() => { if (name && document.body.classList.contains('dark-mode') !== dark) build(); else wake(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    new MutationObserver(wake).observe(site, { attributes: true, attributeFilter: ['class'] });
    /* a bubble pops when you tap it, unless there is a button or a card there */
    document.addEventListener('click', (e) => { if (scene && scene.touch && site.contains(e.target) && !e.target.closest('button,a,input,textarea,select,label,[role="button"],[role="dialog"],[contenteditable],.polaroid,.on-this-day')) scene.touch(e.clientX, e.clientY); });
    sync();
    window.OluSeason = { info: () => ({ name, running: !!raf, w: cv.width, h: cv.height, fps: scene ? scene.fps : 0 }), test: { touch: (x, y) => !!(scene && scene.touch && scene.touch(x, y)), at: (n) => { for (let i = 0; i < n * 60; i++) { clock += 1 / 60; if (scene) paint(1 / 60); } }, time: () => { const a = performance.now(); for (let i = 0; i < 60; i++) { clock += 1 / 60; paint(1 / 60); } X.getImageData(0, 0, 1, 1); return (performance.now() - a) / 60; } } };
})();
