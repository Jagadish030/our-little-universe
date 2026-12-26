/* Magic Wand: everything the hand makes. A flowering vine, a night sky, the small wet
   details of fogged glass, and the BTS cards. It only draws; index-app.js says when.
   Petals, leaves, stars and cards are painted once and then reused, so a full screen stays quick. */
(function () {
    'use strict';
    const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a), pick = (a) => a[Math.random() * a.length | 0];
    const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
    const out = (t) => 1 - Math.pow(1 - clamp(t), 3), inOut = (t) => (t = clamp(t)) < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const spring = (t) => (t = clamp(t)) === 1 ? 1 : 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
    function sheet(w, h) { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h || w); return c; }
    function round(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }

    window.createOluWandMagic = function ({ ctx, view, calm }) {
        const unit = () => clamp(Math.min(view.w, view.h) / 400, .85, 1.9);

        /* ═══════════ petals ═══════════ */
        const PETAL = 128; // painted size of one petal, base at the bottom middle
        const SHAPES = { // half a petal each, from the base (0,0) up to the tip (0,-1); the other half is its mirror
            sakura: (c, m) => { c.bezierCurveTo(m * .16, -.12, m * .46, -.42, m * .4, -.76); c.quadraticCurveTo(m * .34, -.98, m * .12, -1); c.lineTo(0, -.88); },
            cosmos: (c, m) => { c.bezierCurveTo(m * .1, -.2, m * .4, -.5, m * .37, -.86); c.lineTo(m * .27, -.97); c.lineTo(m * .16, -.92); c.lineTo(0, -1); },
            daisy: (c, m) => { c.bezierCurveTo(m * .1, -.2, m * .19, -.55, m * .15, -.88); c.quadraticCurveTo(m * .1, -1, 0, -1); },
            rose: (c, m) => { c.bezierCurveTo(m * .4, -.06, m * .74, -.42, m * .56, -.8); c.bezierCurveTo(m * .44, -1, m * .16, -1, 0, -.95); },
            poppy: (c, m) => { c.bezierCurveTo(m * .3, -.04, m * .68, -.44, m * .6, -.74); c.bezierCurveTo(m * .52, -1, m * .26, -.92, 0, -1); },
            small: (c, m) => { c.bezierCurveTo(m * .2, -.1, m * .54, -.44, m * .48, -.7); c.bezierCurveTo(m * .42, -.98, m * .14, -1, 0, -1); }
        };
        function paintPetal(shape, [deep, mid, edge], veins) {
            const c = sheet(PETAL * 1.3, PETAL), x = c.getContext('2d'), h = PETAL * .92;
            x.translate(c.width / 2, PETAL * .97);
            const path = () => { x.beginPath(); x.moveTo(0, 0); SHAPES[shape](x, 1); x.moveTo(0, 0); SHAPES[shape](x, -1); x.closePath(); };
            x.save();
            x.scale(h, h);
            const g = x.createLinearGradient(0, 0, 0, -1);
            g.addColorStop(0, deep); g.addColorStop(.42, mid); g.addColorStop(1, edge);
            x.fillStyle = g;
            x.shadowColor = 'rgba(70,20,25,.42)'; x.shadowBlur = 5; x.shadowOffsetY = 1.5;
            path(); x.fill();
            x.shadowColor = 'transparent';
            path(); x.clip();
            if (veins) {
                x.strokeStyle = veins; x.lineWidth = .012; x.lineCap = 'round';
                for (const k of [-.7, -.35, 0, .35, .7]) { x.beginPath(); x.moveTo(0, -.04); x.quadraticCurveTo(k * .5, -.45, k * .42, -.86 + Math.abs(k) * .16); x.stroke(); }
            }
            const l = x.createRadialGradient(-.16, -.72, 0, -.16, -.72, .5); // the light falls from the upper left
            l.addColorStop(0, 'rgba(255,255,255,.4)'); l.addColorStop(1, 'rgba(255,255,255,0)');
            x.fillStyle = l; x.fillRect(-1, -1.1, 2, 1.2);
            x.restore();
            x.save(); x.scale(h, h); path(); x.strokeStyle = 'rgba(255,255,255,.34)'; x.lineWidth = .014; x.stroke(); x.restore();
            return c;
        }
        function dome(x, r, a, b, dots) { // a pollen heart
            const g = x.createRadialGradient(-r * .3, -r * .35, r * .1, 0, 0, r);
            g.addColorStop(0, a); g.addColorStop(1, b);
            x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fill();
            for (let i = 0; i < dots; i++) { const t = i * 2.39996, d = r * .94 * Math.sqrt((i + .5) / dots); x.fillStyle = i % 3 ? 'rgba(255,240,190,.75)' : 'rgba(120,60,10,.45)'; x.beginPath(); x.arc(Math.cos(t) * d, Math.sin(t) * d, r * .085, 0, TAU); x.fill(); }
        }
        function stamens(x, r, n, thread, tip) {
            for (let i = 0; i < n; i++) { const a = i / n * TAU + (i % 2) * .1, d = r * (i % 2 ? 1 : .72); x.strokeStyle = thread; x.lineWidth = r * .06; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a) * d, Math.sin(a) * d); x.stroke(); x.fillStyle = tip; x.beginPath(); x.arc(Math.cos(a) * d, Math.sin(a) * d, r * .13, 0, TAU); x.fill(); }
        }
        const KINDS = {
            rose: { size: 1.12, tones: [['#A92A44', '#D9596D', '#F2939B'], ['#D86A62', '#F09A88', '#FBC9B6'], ['#D9A58E', '#F6DACB', '#FFF4EA']], shape: 'rose', rings: [[5, 1, 0], [5, .82, .6], [4, .62, .2], [3, .44, .9]], heart: (x, r, t) => { x.lineCap = 'round'; for (let i = 0; i < 3; i++) { x.strokeStyle = i % 2 ? t[1] : t[0]; x.lineWidth = r * .09; x.beginPath(); x.arc(0, 0, r * (.23 - i * .07), i * 2, i * 2 + 4.1); x.stroke(); } } },
            sakura: { size: .92, tones: [['#E2637F', '#F9BFCB', '#FFE9EC'], ['#DF7F8F', '#FBD3D6', '#FFF6F4']], shape: 'sakura', veins: 'rgba(214,92,120,.32)', rings: [[5, 1, 0]], heart: (x, r) => { x.fillStyle = '#C94565'; x.beginPath(); x.arc(0, 0, r * .1, 0, TAU); x.fill(); stamens(x, r * .42, 14, 'rgba(190,60,90,.65)', '#F7C04A'); } },
            cosmos: { size: 1.02, tones: [['#C23F66', '#EE86A2', '#FBC0CE'], ['#E7B7A8', '#FFF3EC', '#FFFFFF'], ['#C9402F', '#EF7A5B', '#F9B08C']], shape: 'cosmos', veins: 'rgba(150,40,70,.2)', rings: [[8, 1, 0]], heart: (x, r) => dome(x, r * .22, '#FFD95C', '#D98A12', 22) },
            daisy: { size: .96, tones: [['#DCE3D2', '#FFFFFF', '#FFFFFF'], ['#F0CC6A', '#FFF1C4', '#FFFBEC']], shape: 'daisy', rings: [[13, 1, 0], [13, .86, .24]], heart: (x, r) => dome(x, r * .27, '#FFDF62', '#E09A1A', 30) },
            poppy: { size: 1.06, tones: [['#7F1620', '#E1483F', '#F98766'], ['#D98C2B', '#F9BC55', '#FFDF9A']], shape: 'poppy', veins: 'rgba(110,15,20,.24)', rings: [[4, 1, 0], [3, .74, .5]], heart: (x, r) => { stamens(x, r * .34, 22, 'rgba(45,25,30,.8)', '#2E1D22'); dome(x, r * .13, '#A9BF7E', '#5E7A42', 0); } },
            small: { size: .56, tones: [['#4F8FC2', '#8FC3E6', '#CBE6F6'], ['#E8A73B', '#FFD777', '#FFF0C2'], ['#E8859A', '#F8BEC6', '#FFE6E6']], shape: 'small', rings: [[5, 1, 0]], heart: (x, r) => { x.fillStyle = '#FFF7E0'; x.beginPath(); x.arc(0, 0, r * .22, 0, TAU); x.fill(); x.fillStyle = '#E9A21F'; x.beginPath(); x.arc(0, 0, r * .13, 0, TAU); x.fill(); } }
        };
        const BIG = ['rose', 'sakura', 'cosmos', 'daisy', 'poppy', 'sakura', 'rose'], painted = {};
        function flower(kind, tone) { // painted the first time it is needed
            const key = kind + tone;
            if (painted[key]) return painted[key];
            const K = KINDS[kind], colours = K.tones[tone], petal = paintPetal(K.shape, colours, K.veins), R = 96;
            const heart = sheet(R * 2), hx = heart.getContext('2d');
            hx.translate(R, R); K.heart(hx, R, colours);
            const f = { K, petal, heart, colours, whole: null };
            const whole = sheet(R * 2.3), wx = whole.getContext('2d');
            wx.translate(whole.width / 2, whole.height / 2);
            opening(wx, f, R, 1);
            f.whole = whole;
            return painted[key] = f;
        }
        // a flower part way open: each ring of petals unfolds, one petal after the next
        function opening(c, f, r, t) {
            f.K.rings.forEach(([n, s, turn], ring) => {
                for (let i = 0; i < n; i++) {
                    const p = t >= 1 ? 1 : spring((t * 1.75 - ring * .16 - (i / n) * .42) / .72);
                    if (p <= 0.02) continue;
                    c.save();
                    c.rotate((i + turn) / n * TAU + (1 - p) * .9);
                    const h = r * s * p, w = h * 1.3 * (.55 + .45 * p);
                    c.drawImage(f.petal, -w / 2, -h * .97, w, h);
                    c.restore();
                }
            });
            const q = t >= 1 ? 1 : spring(t * 2.4);
            if (q > 0) c.drawImage(f.heart, -r * q, -r * q, r * 2 * q, r * 2 * q);
        }
        let leaves = null;
        function leaf(i) {
            if (!leaves) leaves = [['#3F6B3F', '#6E9E57', '#A5C97F'], ['#4B7650', '#82AC6B', '#BDD79A']].map(([a, b, d]) => {
                const c = sheet(64, 110), x = c.getContext('2d');
                x.translate(32, 106);
                const g = x.createLinearGradient(-22, 0, 22, -90);
                g.addColorStop(0, a); g.addColorStop(.55, b); g.addColorStop(1, d);
                x.fillStyle = g; x.shadowColor = 'rgba(20,35,15,.4)'; x.shadowBlur = 4; x.shadowOffsetY = 1;
                x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(-34, -28, -26, -74, 0, -100); x.bezierCurveTo(26, -74, 34, -28, 0, 0); x.fill();
                x.shadowColor = 'transparent'; x.strokeStyle = 'rgba(235,248,210,.55)'; x.lineWidth = 1.6; x.lineCap = 'round';
                x.beginPath(); x.moveTo(0, -2); x.quadraticCurveTo(2, -50, 0, -92); x.stroke();
                x.lineWidth = .9; for (const y of [24, 42, 60]) for (const m of [-1, 1]) { x.beginPath(); x.moveTo(0, -y); x.quadraticCurveTo(m * 9, -y - 6, m * 15, -y - 16); x.stroke(); }
                return c;
            });
            return leaves[i & 1];
        }

        /* ═══════════ the vine ═══════════ */
        let vines = [], growing = null, petals = [], fading = [], lastFall = 0, tick = 0;
        const flowers = {
            get any() { return vines.length > 0; },
            // the finger moved to here
            grow(x, y, now) {
                const u = unit();
                if (!growing) {
                    growing = { pts: [{ x, y }], len: 0, nextLeaf: rnd(12, 20) * u, nextBloom: rnd(4, 9) * u, side: Math.random() < .5 ? 1 : -1, parts: [], done: [], from: 0, u };
                    vines.push(growing);
                    return;
                }
                const g = growing, a = g.pts[g.pts.length - 1], d = Math.hypot(x - a.x, y - a.y);
                if (d < 4 * u) return; // a resting finger grows nothing
                const steps = Math.min(40, Math.ceil(d / (7 * u))), ang = Math.atan2(y - a.y, x - a.x);
                const b4 = g.pts[g.pts.length - 2], inA = b4 ? Math.atan2(a.y - b4.y, a.x - b4.x) : ang;
                const bend = d * .33; // follow the curve the finger was making, not straight corners
                const c1 = { x: a.x + Math.cos(inA) * bend, y: a.y + Math.sin(inA) * bend }, c2 = { x: x - Math.cos(ang) * bend, y: y - Math.sin(ang) * bend };
                for (let i = 1; i <= steps; i++) {
                    const t = i / steps, m = 1 - t;
                    const px = m * m * m * a.x + 3 * m * m * t * c1.x + 3 * m * t * t * c2.x + t * t * t * x, py = m * m * m * a.y + 3 * m * m * t * c1.y + 3 * m * t * t * c2.y + t * t * t * y;
                    const q = g.pts[g.pts.length - 1], step = Math.hypot(px - q.x, py - q.y), way = Math.atan2(py - q.y, px - q.x);
                    g.pts.push({ x: px, y: py });
                    g.len += step;
                    if (g.len >= g.nextLeaf) {
                        g.nextLeaf = g.len + rnd(15, 24) * u;
                        g.side = -g.side;
                        g.parts.push({ leaf: Math.random() < .5 ? 0 : 1, x: px, y: py, turn: way + Math.PI / 2 + g.side * rnd(.75, 1.25), size: rnd(15, 25) * u, born: now + t * 60, seed: Math.random() * 9 });
                    }
                    if (g.len >= g.nextBloom) {
                        const big = !g.lastSmall || Math.random() < .55, kind = big ? pick(BIG.filter((k) => k !== g.last)) : 'small';
                        g.lastSmall = big;
                        if (big) g.last = kind; // never the same flower twice in a row
                        g.nextBloom = g.len + (big ? rnd(23, 31) : rnd(30, 40)) * u;
                        const off = (big ? rnd(0, 6) : rnd(7, 13)) * u * -g.side;
                        g.parts.push({ f: flower(kind, Math.random() * KINDS[kind].tones.length | 0), x: px - Math.sin(way) * off, y: py + Math.cos(way) * off, turn: rnd(0, TAU), size: rnd(18, 27) * KINDS[kind].size * u, born: now + 40 + t * 80, seed: Math.random() * 9, lean: 0, push: 0, dust: false });
                    }
                }
                while (g.pts.length - g.from > 26) { // the settled part becomes one ready-made line
                    const p = new Path2D(), s = g.pts;
                    p.moveTo(s[g.from].x, s[g.from].y);
                    for (let i = g.from + 1; i <= g.from + 20; i++) p.quadraticCurveTo(s[i].x, s[i].y, (s[i].x + s[i + 1].x) / 2, (s[i].y + s[i + 1].y) / 2);
                    g.done.push(p); g.from += 20;
                }
            },
            // the finger stopped pointing: the vine ends in a little curl
            rest(now) {
                const g = growing;
                growing = null;
                if (!g || g.pts.length < 6) { if (g && !g.parts.length) vines = vines.filter((v) => v !== g); return; }
                const a = g.pts[g.pts.length - 4], b = g.pts[g.pts.length - 1];
                g.curl = { x: b.x, y: b.y, way: Math.atan2(b.y - a.y, b.x - a.x), side: g.side, born: now };
            },
            // an open hand: a gust from the palm takes everything
            blow(from, now, brief = 1) {
                growing = null;
                if (!vines.length) return;
                const u = unit(), many = vines.reduce((n, v) => n + v.parts.length, 0), each = calm ? 1 : many > 90 ? 3 : many > 45 ? 4 : 6;
                for (const v of vines) {
                    for (const p of v.parts) {
                        if (p.born > now) continue;
                        const dx = p.x - from.x, dy = p.y - from.y, d = Math.hypot(dx, dy) || 1, wait = Math.min(420, d * .7 / u);
                        const push = (260 + 240 / (1 + d / (140 * u))) * u;
                        const send = (img, w, h, whole) => petals.push({ img, w, h, whole, x: p.x + rnd(-6, 6) * u, y: p.y + rnd(-6, 6) * u, vx: dx / d * push * rnd(.5, 1.1) + rnd(-70, 70) * u, vy: dy / d * push * rnd(.4, .9) - rnd(60, 210) * u, turn: rnd(0, TAU), spin: rnd(-4, 4), flip: rnd(0, TAU), flap: rnd(4, 9), born: now + wait * brief, life: rnd(1500, 2700) * brief });
                        if (p.f) { const h = p.size * .95; for (let i = 0; i < each; i++) send(p.f.petal, h * 1.3, h, false); if (Math.random() < .3) send(p.f.whole, p.size * 2.3, p.size * 2.3, true); }
                        else send(leaf(p.leaf), p.size * .58, p.size, false);
                    }
                    v.gone = now; v.gust = from; fading.push(v);
                }
                vines = [];
                if (petals.length > 700) petals.splice(0, petals.length - 700);
            },
            clear() { vines = []; growing = null; petals = []; fading = []; },
            draw(now, dt, tip) {
                tick = now;
                fading = fading.filter((v) => now - v.gone < 520);
                for (const v of fading) vineLine(v, now, 1 - (now - v.gone) / 520);
                for (const v of vines) vineLine(v, now, 1);
                // leaves first, so the flowers sit on top of them
                for (const v of fading) for (const p of v.parts) { const wait = Math.min(420, Math.hypot(p.x - v.gust.x, p.y - v.gust.y) * .7 / v.u); if (now - v.gone < wait) part(p, now, dt, null); }
                for (const v of vines) for (const p of v.parts) if (!p.f) part(p, now, dt, tip);
                for (const v of vines) for (const p of v.parts) if (p.f) part(p, now, dt, tip);
                const count = vines.reduce((n, v) => n + v.parts.length, 0);
                if (!calm && count > 8 && now - lastFall > 1500) { // now and then one petal lets go
                    lastFall = now + rnd(0, 900);
                    const p = pick(pick(vines).parts);
                    if (p && p.f && now - p.born > 1500) { const u = unit(), h = p.size * .7; petals.push({ img: p.f.petal, w: h * 1.3, h, x: p.x, y: p.y, vx: rnd(-14, 14) * u, vy: 12 * u, turn: rnd(0, TAU), spin: rnd(-1, 1), flip: 0, flap: rnd(2, 4), born: now, life: 3800, soft: true }); }
                }
                drift(now, dt);
            }
        };
        function vineLine(v, now, a) {
            const u = v.u, s = v.pts, live = new Path2D();
            if (s.length < 2) return;
            live.moveTo(s[v.from].x, s[v.from].y);
            for (let i = v.from + 1; i < s.length - 1; i++) live.quadraticCurveTo(s[i].x, s[i].y, (s[i].x + s[i + 1].x) / 2, (s[i].y + s[i + 1].y) / 2);
            live.lineTo(s[s.length - 1].x, s[s.length - 1].y);
            if (v.curl) {
                const c = v.curl, grow = out((now - c.born) / 520), n = Math.ceil(26 * grow);
                let x = c.x, y = c.y, w = c.way;
                for (let i = 0; i < n; i++) { w += c.side * (.1 + i * .017); const st = 3.1 * u * (1 - i / 40); x += Math.cos(w) * st; y += Math.sin(w) * st; live.lineTo(x, y); }
            }
            ctx.save();
            ctx.lineCap = ctx.lineJoin = 'round';
            ctx.globalAlpha = a;
            for (const [w, colour, dx, dy] of [[4.6, 'rgba(25,40,20,.22)', 0, 1.4], [3, '#55804C', 0, 0], [1.1, '#A9CB86', -.6, -.6]]) {
                ctx.strokeStyle = colour; ctx.lineWidth = w * u; ctx.translate(dx * u, dy * u);
                for (const p of v.done) ctx.stroke(p);
                ctx.stroke(live);
                ctx.translate(-dx * u, -dy * u);
            }
            ctx.restore();
        }
        function part(p, now, dt, tip) {
            const age = now - p.born;
            if (age <= 0) return;
            const breeze = calm ? 0 : Math.sin(now * .0013 + p.x * .012 + p.seed) * .055 + Math.sin(now * .0031 + p.seed * 3) * .02;
            if (!p.f) {
                const g = spring(age / 480);
                ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.turn + breeze * 1.6 + (1 - g) * .8); ctx.scale(g * (.6 + .4 * g), g);
                ctx.drawImage(leaf(p.leaf), -p.size * .29, -p.size * .96, p.size * .58, p.size);
                ctx.restore();
                return;
            }
            if (tip && !calm) { // flowers lean out of the way of a passing hand
                const dx = p.x - tip.x, dy = p.y - tip.y, d = Math.hypot(dx, dy), near = 62 * unit();
                if (d < near && age > 900) p.push += clamp(tip.vx / 900, -1, 1) * (1 - d / near) * dt * 26;
            }
            p.push += (-p.lean * 90 - p.push * 7) * dt; p.lean = clamp(p.lean + p.push * dt, -.7, .7);
            const t = age / 780;
            ctx.save();
            ctx.translate(p.x + p.lean * p.size * .7, p.y); ctx.rotate(p.turn + breeze + p.lean);
            if (t < 1) opening(ctx, p.f, p.size, t);
            else { const w = p.size * 2.3; ctx.drawImage(p.f.whole, -w / 2, -w / 2, w, w); }
            ctx.restore();
            if (!p.dust && t > .45) { p.dust = true; if (!calm) for (let i = 0; i < 4; i++) mote(p.x, p.y, { v: 34, life: rnd(500, 900), size: rnd(1.2, 2.4), colour: 'gold', lift: -14 }); }
        }
        function drift(now, dt) {
            petals = petals.filter((p) => now - p.born < p.life && p.y < view.h + 60);
            const u = unit();
            for (const p of petals) {
                const t = (now - p.born) / p.life;
                if (t < 0) continue;
                p.vx *= 1 - (p.soft ? .3 : 1.5) * dt; p.vy += ((p.soft ? 26 : 150) * u - p.vy * (p.soft ? .9 : 1.1)) * dt * 1.2;
                p.x += (p.vx + Math.sin(now * .004 + p.flip) * 26 * u) * dt; p.y += p.vy * dt;
                p.turn += p.spin * dt; p.flip += p.flap * dt;
                ctx.save();
                ctx.globalAlpha = clamp((1 - t) * 3.2) * (p.soft ? clamp(t * 8) : 1);
                ctx.translate(p.x, p.y); ctx.rotate(p.turn);
                if (!p.whole) { const f = Math.cos(p.flip); ctx.scale(Math.abs(f) < .14 ? .14 * (f < 0 ? -1 : 1) : f, 1); }
                ctx.drawImage(p.img, -p.w / 2, -p.h / 2, p.w, p.h);
                ctx.restore();
            }
        }

        /* ═══════════ light: glows, motes, sparkles ═══════════ */
        const COLOURS = { white: '255,255,255', warm: '255,226,178', blue: '188,214,255', gold: '255,204,102', rose: '255,170,176' }, glows = {}, starSheets = {};
        function glow(colour) {
            if (glows[colour]) return glows[colour];
            const c = sheet(64), x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32), k = COLOURS[colour];
            g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.12, `rgba(${k},.95)`); g.addColorStop(.34, `rgba(${k},.3)`); g.addColorStop(1, `rgba(${k},0)`);
            x.fillStyle = g; x.fillRect(0, 0, 64, 64);
            return glows[colour] = c;
        }
        function star(colour) { // a bright core, a soft halo and long thin rays
            if (starSheets[colour]) return starSheets[colour];
            const S = 256, h = S / 2, c = sheet(S), x = c.getContext('2d'), k = COLOURS[colour];
            x.translate(h, h); x.globalCompositeOperation = 'lighter';
            let g = x.createRadialGradient(0, 0, 0, 0, 0, h * .8);
            g.addColorStop(0, `rgba(${k},.6)`); g.addColorStop(.22, `rgba(${k},.2)`); g.addColorStop(1, `rgba(${k},0)`);
            x.fillStyle = g; x.fillRect(-h, -h, S, S);
            for (let i = 0; i < 8; i++) {
                const long = i % 2 === 0 ? h * .96 : h * .42, wide = i % 2 === 0 ? h * .042 : h * .03;
                x.save(); x.rotate(i * Math.PI / 4);
                g = x.createLinearGradient(0, 0, 0, -long); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.3, `rgba(${k},.6)`); g.addColorStop(1, `rgba(${k},0)`);
                x.fillStyle = g; x.beginPath(); x.moveTo(-wide, 0); x.quadraticCurveTo(-wide * .2, -long * .3, 0, -long); x.quadraticCurveTo(wide * .2, -long * .3, wide, 0); x.fill(); x.restore();
            }
            g = x.createRadialGradient(0, 0, 0, 0, 0, h * .16); g.addColorStop(0, '#fff'); g.addColorStop(.45, 'rgba(255,255,255,.95)'); g.addColorStop(1, `rgba(${k},0)`);
            x.fillStyle = g; x.beginPath(); x.arc(0, 0, h * .16, 0, TAU); x.fill();
            return starSheets[colour] = c;
        }
        let motes = [];
        function mote(x, y, o) { const a = rnd(0, TAU), v = rnd(.3, 1) * (o.v || 0) * unit(); motes.push({ x, y, vx: Math.cos(a) * v + (o.vx || 0), vy: Math.sin(a) * v + (o.vy || 0), lift: (o.lift || 0) * unit(), size: o.size * unit(), life: o.life, born: tick, img: glow(o.colour), drag: o.drag || 2 }); if (motes.length > 420) motes.shift(); }
        function drawMotes(now, dt) {
            if (!motes.length) return;
            motes = motes.filter((m) => now - m.born < m.life);
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            for (const m of motes) {
                const t = clamp((now - m.born) / m.life), s = m.size * 5 * (1 - t * .5);
                m.vx *= 1 - m.drag * dt; m.vy = m.vy * (1 - m.drag * dt) + m.lift * dt; m.x += m.vx * dt; m.y += m.vy * dt;
                ctx.globalAlpha = (1 - t) * clamp(t * 12 + .3);
                ctx.drawImage(m.img, m.x - s / 2, m.y - s / 2, s, s);
            }
            ctx.restore();
        }

        /* ═══════════ the night sky ═══════════ */
        let sky = [], shots = [], night = 0, dust = null, lit = 0, litAt = 0, allLitAt = 0, tipWas = null;
        const TINTS = ['white', 'blue', 'warm', 'white', 'blue'];
        const stars = {
            get any() { return sky.length > 0; },
            add(x, y, now) {
                const n = sky.length;
                sky.push({ x, y, born: now, tint: TINTS[n % TINTS.length], size: rnd(.88, 1.2), seed: rnd(0, 9), litAt: 0 });
                tick = now;
                if (!calm) for (let i = 0; i < 14; i++) mote(x, y, { v: 120, life: rnd(450, 950), size: rnd(.9, 2), colour: pick(['white', 'blue', 'warm']), drag: 3 });
            },
            light(now) { // one more star, oldest first, while the fist is held
                if (lit >= sky.length || now - litAt < 210) return;
                litAt = now; tick = now;
                const s = sky[lit++];
                s.litAt = now;
                if (!calm) for (let i = 0; i < 9; i++) mote(s.x, s.y, { v: 90, life: rnd(400, 800), size: rnd(1, 2.1), colour: 'gold', drag: 3 });
                if (lit === sky.length) allLitAt = now;
            },
            dim() { lit = 0; allLitAt = 0; sky.forEach((s) => { s.litAt = 0; }); },
            get lit() { return lit; },
            wish(now) { // off they go, one after another, all the same way
                if (!sky.length) return;
                const way = pick([-.62, -.42, Math.PI + .42, Math.PI + .62]) + rnd(-.1, .1), dx = Math.cos(way), dy = Math.sin(way);
                const order = [...sky].sort((a, b) => (b.x * dx + b.y * dy) - (a.x * dx + a.y * dy));
                order.forEach((s, i) => shots.push({ x: s.x, y: s.y, x0: s.x, y0: s.y, dx, dy, v: rnd(150, 230) * unit(), born: now + Math.min(70, 900 / order.length) * i, tint: s.litAt ? 'gold' : s.tint, size: s.size }));
                sky = []; lit = 0; allLitAt = 0;
            },
            clear() { sky = []; shots = []; lit = 0; allLitAt = 0; night = 0; motes = []; tipWas = null; },
            draw(now, dt, tip, hold) {
                tick = now;
                const u = unit(), W = view.w, H = view.h;
                night += (1 - night) * Math.min(1, dt * 1.6);
                backdrop(now, W, H);
                ctx.save();
                ctx.lineCap = 'round';
                for (let i = 1; i < sky.length; i++) { // lines draw themselves from the last star to the new one
                    const a = sky[i - 1], b = sky[i], t = inOut((now - b.born) / 520), d = Math.hypot(b.x - a.x, b.y - a.y) || 1, gap = Math.min(d * .28, 13 * u);
                    if (t <= 0) continue;
                    const ux = (b.x - a.x) / d, uy = (b.y - a.y) / d, x1 = a.x + ux * gap, y1 = a.y + uy * gap, len = (d - gap * 2) * t, on = a.litAt && b.litAt ? out((now - b.litAt) / 420) : 0;
                    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 + ux * len, y1 + uy * len);
                    ctx.strokeStyle = 'rgba(170,200,255,.16)'; ctx.lineWidth = 6 * u; ctx.stroke();
                    ctx.strokeStyle = 'rgba(222,234,255,.72)'; ctx.lineWidth = 1.3 * u; ctx.stroke();
                    if (on) {
                        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 + ux * (d - gap * 2) * on, y1 + uy * (d - gap * 2) * on);
                        ctx.strokeStyle = 'rgba(255,196,92,.24)'; ctx.lineWidth = 9 * u; ctx.stroke(); ctx.strokeStyle = 'rgba(255,226,160,.95)'; ctx.lineWidth = 1.9 * u; ctx.stroke();
                    }
                }
                ctx.globalCompositeOperation = 'lighter';
                if (!calm && sky.length > 1) { // a small light keeps walking along the lines
                    const legs = sky.length - 1, w = (now * .00055) % (legs + 2.5), i = Math.floor(w);
                    if (i < legs && now - sky[i + 1].born > 700) { const f = inOut(w - i), a = sky[i], b = sky[i + 1], s = 20 * u; ctx.globalAlpha = .85 * Math.sin(Math.PI * (w - i)); ctx.drawImage(glow(lit ? 'gold' : 'white'), a.x + (b.x - a.x) * f - s / 2, a.y + (b.y - a.y) * f - s / 2, s, s); ctx.globalAlpha = 1; }
                }
                const cheer = allLitAt ? Math.sin(clamp((now - allLitAt - 200) / 900) * Math.PI) : 0;
                for (const s of sky) {
                    const age = now - s.born, g = spring(age / 460), on = s.litAt ? out((now - s.litAt) / 380) : 0, flash = s.litAt ? Math.max(0, 1 - (now - s.litAt) / 420) : 0;
                    const tw = calm ? 1 : .88 + .12 * Math.sin(now * .0036 + s.seed * 5) * Math.sin(now * .0021 + s.seed);
                    const size = (62 + 26 * on + 34 * flash + 16 * cheer) * s.size * g * tw * u;
                    if (age < 700) { const r = out(age / 700); ctx.globalAlpha = (1 - r) * .8; ctx.strokeStyle = '#E4EEFF'; ctx.lineWidth = 1.6 * u; ctx.beginPath(); ctx.arc(s.x, s.y, (8 + 40 * r) * u, 0, TAU); ctx.stroke(); }
                    ctx.globalAlpha = 1;
                    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(calm ? 0 : Math.sin(now * .0006 + s.seed) * .07 + flash * .5);
                    ctx.drawImage(star(s.tint), -size / 2, -size / 2, size, size);
                    if (on) { ctx.globalAlpha = on; ctx.drawImage(star('gold'), -size * .55, -size * .55, size * 1.1, size * 1.1); }
                    ctx.restore();
                }
                shooting(now, dt, u);
                ctx.restore();
                if (tip) finger(now, tip, hold, u);
                else tipWas = null;
            }
        };
        function backdrop(now, W, H) { // evening falls over the camera, with a few faint far stars
            const g = ctx.createLinearGradient(0, 0, 0, H);
            g.addColorStop(0, `rgba(9,18,42,${.62 * night})`); g.addColorStop(.55, `rgba(12,24,50,${.36 * night})`); g.addColorStop(1, `rgba(10,18,38,${.5 * night})`);
            ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
            if (!dust) dust = Array.from({ length: 90 }, () => ({ x: Math.random(), y: Math.pow(Math.random(), 1.4) * .92, s: rnd(2.2, 5.6), p: rnd(0, 9), v: rnd(.6, 2.2), c: pick(['white', 'blue', 'warm']) }));
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            const u = unit();
            for (const d of dust) { ctx.globalAlpha = night * (.28 + .4 * (calm ? .5 : .5 + .5 * Math.sin(now * .001 * d.v + d.p))) * (1 - d.y * .5); const s = d.s * u * 1.5; ctx.drawImage(glow(d.c), d.x * W - s / 2, d.y * H - s / 2, s, s); }
            ctx.restore();
        }
        function finger(now, tip, hold, u) { // stardust follows the finger; holding still gathers it into a new star
            if (!calm && tipWas) { const d = Math.hypot(tip.x - tipWas.x, tip.y - tipWas.y); if (d > 5 * u && Math.random() < .75) mote(tip.x, tip.y, { v: 14, life: rnd(350, 800), size: rnd(.7, 1.6), colour: pick(['white', 'blue']), lift: 22 }); }
            tipWas = { x: tip.x, y: tip.y };
            ctx.save(); ctx.globalCompositeOperation = 'lighter';
            const s = (26 + 26 * hold) * u;
            ctx.globalAlpha = .75; ctx.drawImage(glow('white'), tip.x - s / 2, tip.y - s / 2, s, s);
            if (hold > 0 && hold < 1) {
                const r = 27 * u * (1 - hold * .62);
                ctx.globalAlpha = 1; ctx.lineCap = 'round'; ctx.lineWidth = 2.2 * u; ctx.strokeStyle = 'rgba(230,240,255,.95)';
                ctx.beginPath(); ctx.arc(tip.x, tip.y, r, -Math.PI / 2, -Math.PI / 2 + TAU * hold); ctx.stroke();
                for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + now * .007, e = r + 7 * u * (1 - hold); ctx.drawImage(glow('blue'), tip.x + Math.cos(a) * e - 4 * u, tip.y + Math.sin(a) * e - 4 * u, 8 * u, 8 * u); }
            }
            ctx.restore();
        }
        function shooting(now, dt, u) {
            shots = shots.filter((s) => s.x > -400 && s.x < view.w + 400 && s.y > -400 && s.y < view.h + 400 && now - s.born < 2600);
            for (const s of shots) {
                const age = (now - s.born) / 1000, img = star(s.tint);
                if (age < 0) { const z = 62 * s.size * u; ctx.globalAlpha = 1; ctx.drawImage(img, s.x - z / 2, s.y - z / 2, z, z); continue; }
                s.v += 1500 * u * dt; s.x += s.dx * s.v * dt; s.y += s.dy * s.v * dt + 40 * age * dt;
                const len = Math.min(s.v * .3, 280 * u, Math.hypot(s.x - s.x0, s.y - s.y0)), tx = s.x - s.dx * len, ty = s.y - s.dy * len, w = 4.4 * u * s.size, k = COLOURS[s.tint === 'gold' ? 'gold' : s.tint];
                if (len > 2) {
                    const g = ctx.createLinearGradient(s.x, s.y, tx, ty);
                    g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(.2, `rgba(${k},.62)`); g.addColorStop(1, `rgba(${k},0)`);
                    ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(s.x - s.dy * w / 2, s.y + s.dx * w / 2); ctx.lineTo(tx, ty); ctx.lineTo(s.x + s.dy * w / 2, s.y - s.dx * w / 2); ctx.arc(s.x, s.y, w / 2, 0, TAU); ctx.fill();
                }
                const z = 66 * s.size * u; ctx.globalAlpha = 1; ctx.drawImage(img, s.x - z / 2, s.y - z / 2, z, z);
                if (!calm && Math.random() < .7) mote(s.x, s.y, { v: 26, life: rnd(500, 1100), size: rnd(.7, 1.7), colour: s.tint, lift: 34, vx: s.dx * s.v * .12, vy: s.dy * s.v * .12 });
            }
        }

        /* ═══════════ wet glass ═══════════ */
        let beads = null, patches = [], drops = [], puffs = [], puffSheet = null;
        const glass = {
            // tiny beads of water, laid into the fog itself
            bead(c) {
                if (!beads) {
                    const T = 256, s = sheet(T), x = s.getContext('2d');
                    for (let i = 0; i < 620; i++) {
                        const r = Math.pow(Math.random(), 3.2) * 2.7 + .45, px = rnd(3, T - 3), py = rnd(3, T - 3);
                        x.fillStyle = 'rgba(52,72,98,.3)'; x.beginPath(); x.arc(px, py + r * .22, r, 0, TAU); x.fill();
                        x.fillStyle = 'rgba(236,243,250,.5)'; x.beginPath(); x.arc(px, py - r * .1, r * .84, 0, TAU); x.fill();
                        if (r > 1.1) { x.fillStyle = 'rgba(255,255,255,.95)'; x.beginPath(); x.arc(px - r * .32, py - r * .4, r * .28, 0, TAU); x.fill(); }
                    }
                    beads = s;
                }
                return c.createPattern(beads, 'repeat');
            },
            // one of a few soft shapes a breath leaves on glass: cloudy, never a clean circle
            patch() {
                if (patches.length < 5) {
                    const S = 176, G = 9, c = sheet(S), x = c.getContext('2d'), d = x.createImageData(S, S), grid = [1, 2].map((k) => Array.from({ length: (G * k + 2) ** 2 }, Math.random)), ease = (t) => t * t * (3 - 2 * t);
                    const noise = (o, u, v) => { const n = G * (o + 1) + 2, a = u * G * (o + 1), b = v * G * (o + 1), i = a | 0, j = b | 0, p = ease(a - i), q = ease(b - j), g = grid[o]; return (g[j * n + i] * (1 - p) + g[j * n + i + 1] * p) * (1 - q) + (g[(j + 1) * n + i] * (1 - p) + g[(j + 1) * n + i + 1] * p) * q; };
                    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
                        const u = i / S, v = j / S, far = Math.hypot(u - .5, v - .5) * 2, n = noise(0, u * .5, v * .5) * .62 + noise(1, u * .6, v * .6) * .38;
                        const k = ease(clamp((1 - far - (n - .32) * .72 * clamp(far * 1.6)) / .62)) * clamp((1 - far) * 7);
                        d.data.set([255, 255, 255, k * k * 255], (j * S + i) * 4);
                    }
                    x.putImageData(d, 0, 0);
                    patches.push(c);
                    return c;
                }
                return pick(patches);
            },
            breath(x, y, reach, now) { // warm air leaving the mouth
                if (calm || (puffs.length && now - puffs[puffs.length - 1].born < 130)) return;
                const a = rnd(0, TAU);
                puffs.push({ x, y, dx: Math.cos(a), dy: Math.sin(a) * .8, reach: reach * rnd(.35, .8), turn: rnd(0, TAU), born: now, life: rnd(700, 1150) });
            },
            drip(x, y, wide, now) { // a stroke gathers water at its lowest point, and it runs
                if (calm || drops.length >= 6) return;
                const u = unit();
                drops.push({ x, y, y0: y, r: clamp(wide * .17, 2.6 * u, 6 * u), v: 0, far: rnd(46, 130) * u, born: now + rnd(350, 1200), still: 0, seed: rnd(0, 9) });
            },
            clear() { drops = []; puffs = []; },
            run(now, dt, cut) { // moves the drops; cut(path, width) wipes the fog behind them
                const u = unit();
                drops = drops.filter((d) => !d.still || now - d.still < 5200);
                for (const d of drops) {
                    if (now < d.born || d.still) continue;
                    const pull = Math.sin(now * .0043 + d.seed * 4) * .5 + .5; // water sticks, then lets go
                    d.v += ((14 + 150 * pull * pull) * u - d.v) * Math.min(1, dt * 5);
                    const x = d.x, y = d.y;
                    d.y += d.v * dt; d.x += Math.sin(d.y * .06 / u + d.seed) * 5 * u * dt;
                    cut((c) => { c.moveTo(x, y); c.lineTo(d.x, d.y); }, d.r * 1.25);
                    if (d.y - d.y0 > d.far || d.y > view.h) d.still = now;
                }
            },
            draw(now, video, cover) {
                if (puffs.length) {
                    if (!puffSheet) { puffSheet = sheet(160); const x = puffSheet.getContext('2d'); for (let i = 0; i < 16; i++) { const a = rnd(0, TAU), d = rnd(0, 34), r = rnd(24, 44), px = 80 + Math.cos(a) * d, py = 80 + Math.sin(a) * d, g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(240,246,252,.2)'); g.addColorStop(1, 'rgba(240,246,252,0)'); x.fillStyle = g; x.fillRect(0, 0, 160, 160); } }
                    puffs = puffs.filter((p) => now - p.born < p.life);
                    for (const p of puffs) { const t = (now - p.born) / p.life, e = out(t), s = p.reach * (.5 + 1.5 * e); ctx.save(); ctx.globalAlpha = .2 * Math.sin(Math.PI * t); ctx.translate(p.x + p.dx * p.reach * e, p.y + p.dy * p.reach * e); ctx.rotate(p.turn + t * .7); ctx.drawImage(puffSheet, -s, -s, s * 2, s * 2); ctx.restore(); }
                }
                for (const d of drops) {
                    if (now < d.born) continue;
                    const r = d.r * out((now - d.born) / 300), tall = r * (1 + clamp(d.v / 260, 0, .5) * (d.still ? 0 : 1)), a = d.still ? clamp((5200 - (now - d.still)) / 900) : 1;
                    ctx.save(); ctx.globalAlpha = a; ctx.translate(d.x, d.y);
                    ctx.beginPath(); ctx.moveTo(0, -tall * 1.7); ctx.bezierCurveTo(r * .5, -tall * .8, r, -tall * .3, r, r * .15); ctx.arc(0, r * .15, r, 0, Math.PI); ctx.bezierCurveTo(-r, -tall * .3, -r * .5, -tall * .8, 0, -tall * 1.7); ctx.closePath();
                    ctx.save(); ctx.clip();
                    if (cover && video.readyState >= 2) { const z = .16, w = cover.dispW * z, h = cover.dispH * z; ctx.save(); ctx.scale(1, -1); ctx.drawImage(video, -w / 2, -h / 2, w, h); ctx.restore(); } // the room, upside down, as a real drop shows it
                    const g = ctx.createLinearGradient(0, -tall, 0, r * 1.2); g.addColorStop(0, 'rgba(20,34,52,.24)'); g.addColorStop(.6, 'rgba(255,255,255,.04)'); g.addColorStop(1, 'rgba(255,255,255,.55)');
                    ctx.fillStyle = g; ctx.fillRect(-r * 2, -tall * 2, r * 4, tall * 4); ctx.restore();
                    ctx.strokeStyle = 'rgba(20,32,48,.24)'; ctx.lineWidth = Math.max(.6, r * .13); ctx.stroke();
                    ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.beginPath(); ctx.ellipse(-r * .34, -r * .3, r * .2, r * .3, .4, 0, TAU); ctx.fill();
                    ctx.restore();
                }
            }
        };

        /* ═══════════ BTS cards ═══════════ */
        const TIER = { normal: { rim: '#FFFDF9', inside: ['#F7E4DA', '#EBC9BD'], text: '#A8475A', bits: ['#F2A7A7', '#FFFDF9', '#E9738A', '#F7D9A8'], light: 'rose' }, rare: { rim: '#6F9DB4', inside: ['#DCEBF1', '#93B9CA'], text: '#2F5B70', bits: ['#7FB0C8', '#FFFDF9', '#CBE3EC', '#F2A7A7'], light: 'blue' }, ultra: { rim: '#E2B04C', inside: ['#FFF3CF', '#E6B95B'], text: '#7A5310', bits: ['#FFD36B', '#FFF6DC', '#E2A83A', '#F2A7A7'], light: 'gold' } };
        const CW = 300, CH = 420;
        function paintCard(img, tier, label) {
            const c = sheet(CW + 40, CH + 40), x = c.getContext('2d'), T = TIER[tier];
            x.translate(20, 20);
            x.shadowColor = 'rgba(30,14,10,.55)'; x.shadowBlur = 16; x.shadowOffsetY = 6; round(x, 0, 0, CW, CH, 26); x.fillStyle = T.rim; x.fill(); x.shadowColor = 'transparent';
            if (tier !== 'normal') { const g = x.createLinearGradient(0, 0, CW, CH); [0, .3, .5, .7, 1].forEach((s, i) => g.addColorStop(s, i % 2 ? 'rgba(255,255,255,.65)' : 'rgba(255,255,255,0)')); x.fillStyle = g; x.fill(); }
            const p = 13, w = CW - p * 2, h = CH - p * 2 - 44;
            round(x, p, p, w, h, 16); const g = x.createRadialGradient(CW / 2, h * .4, 20, CW / 2, h * .5, h * .8); g.addColorStop(0, T.inside[0]); g.addColorStop(1, T.inside[1]); x.fillStyle = g; x.fill();
            x.save(); x.clip();
            x.globalAlpha = .4; x.fillStyle = '#fff'; for (let i = 0; i < 12; i += 2) { x.beginPath(); x.moveTo(CW / 2, h * .56); x.arc(CW / 2, h * .56, 420, i / 12 * TAU, (i + 1) / 12 * TAU); x.fill(); } x.globalAlpha = 1;
            if (img && img.naturalWidth) { // whole, never squashed: it stands on the bottom edge
                const k = Math.min((w + 6) / img.naturalWidth, (h - 14) / img.naturalHeight), z = Math.max(k, Math.min(k * 1.35, (h * .82) / img.naturalHeight)), iw = img.naturalWidth * z, ih = img.naturalHeight * z;
                x.imageSmoothingQuality = 'high'; x.drawImage(img, CW / 2 - iw / 2, p + h - ih, iw, ih);
            }
            x.restore();
            x.fillStyle = tier === 'normal' ? T.text : tier === 'rare' ? '#fff' : '#5A3B08'; x.font = '700 31px Caveat, cursive'; x.textAlign = 'center'; x.fillText(label, CW / 2, CH - 20);
            return c;
        }
        let bits = [], ghost = null, trail = 0;
        function heart(c, s) { c.beginPath(); c.moveTo(0, s * .9); c.bezierCurveTo(-s * 1.5, -s * .1, -s * .7, -s * 1.1, 0, -s * .35); c.bezierCurveTo(s * .7, -s * 1.1, s * 1.5, -s * .1, 0, s * .9); c.fill(); }
        // a card held at an angle: yaw turns it, the light slides across as it turns
        function drawCard(card, x, y, w, tilt, yaw, alpha, tier, now) {
            const h = w * CH / CW, k = w / CW, f = Math.cos(yaw), wide = Math.max(.05, Math.abs(f));
            ctx.save();
            ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.rotate(tilt); ctx.transform(wide, Math.sin(yaw) * .1, 0, 1, 0, 0);
            if (f >= 0) ctx.drawImage(card, -w / 2 - 20 * k, -h / 2 - 20 * k, w + 40 * k, h + 40 * k);
            else { round(ctx, -w / 2, -h / 2, w, h, 26 * k); ctx.fillStyle = TIER[tier].rim; ctx.fill(); round(ctx, -w / 2 + 10 * k, -h / 2 + 10 * k, w - 20 * k, h - 20 * k, 18 * k); ctx.fillStyle = TIER[tier].text; ctx.fill(); ctx.fillStyle = TIER[tier].rim; heart(ctx, 44 * k); }
            round(ctx, -w / 2, -h / 2, w, h, 26 * k); ctx.clip();
            const s = tier === 'normal' ? .28 : tier === 'rare' ? .5 : .68, at = ((now * (tier === 'ultra' ? .0006 : .0004) + yaw * .5) % 1.6 + 1.6) % 1.6 - .3; // the shine
            const g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2), stop = (o, a) => { if (o > 0 && o < 1) g.addColorStop(o, `rgba(255,255,255,${a})`); };
            g.addColorStop(0, 'rgba(255,255,255,0)'); stop(at - .16, 0); stop(at, s); stop(at + .05, s * .4); stop(at + .16, 0); g.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = g; ctx.fillRect(-w / 2, -h / 2, w, h);
            ctx.restore();
        }
        function burst(x, y, tier, n) {
            const u = unit(), T = TIER[tier];
            for (let i = 0; i < n; i++) { const a = rnd(0, TAU), v = rnd(120, 420) * u; bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 130 * u, turn: rnd(0, TAU), spin: rnd(-7, 7), flip: rnd(0, TAU), size: rnd(4, 9) * u, colour: pick(T.bits), kind: i % 3, born: tick, life: rnd(1100, 2000) }); }
            for (let i = 0; i < n / 2; i++) mote(x, y, { v: 260, life: rnd(500, 1200), size: rnd(1.2, 3), colour: T.light, drag: 2.4 });
        }
        const cards = {
            paint: paintCard,
            arrive(x, y, tier, now) { tick = now; if (!calm) for (let i = 0; i < 18; i++) mote(x, y, { v: 190, life: rnd(400, 900), size: rnd(1, 2.4), colour: TIER[tier].light, drag: 3 }); },
            // the loose card, flying about
            draw(s, now, alpha) {
                const u = unit(), age = now - s.spawnedAt, g = spring(age / 520), sp = Math.hypot(s.vx, s.vy), left = clamp((s.expiresAt - now) / s.tier.duration);
                const w = s.size * .82 * g, yaw = (1 - out(age / 700)) * TAU + (calm ? 0 : Math.sin(now * .0034 + s.spawnedAt) * .5 + clamp(s.vx / 900, -.5, .5)), tilt = clamp(s.vx / 1400, -.32, .32) + (calm ? 0 : Math.sin(now * .005) * .05);
                const bob = calm ? 0 : Math.sin(now * .006) * 3 * u, late = left < .3 && !s.missedAt ? .72 + .28 * Math.sin(now * .022) : 1;
                if (!calm && !s.missedAt && now - trail > (s.tier.key === 'normal' ? 60 : 28) && sp > 60) { trail = now; mote(s.x - s.vx * .06 + rnd(-10, 10) * u, s.y - s.vy * .06 + rnd(-10, 10) * u, { v: 12, life: rnd(450, 850), size: rnd(.9, 2), colour: TIER[s.tier.key].light, lift: 20 }); }
                const z = w * 2.5; ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = alpha * (s.tier.key === 'normal' ? .14 : .3); ctx.drawImage(glow(TIER[s.tier.key].light), s.x - z / 2, s.y - z / 2, z, z); ctx.restore();
                const fall = s.missedAt ? out((now - s.missedAt) / 900) : 0;
                drawCard(s.card, s.x, s.y + bob + fall * 90 * u, w * (1 - fall * .35), tilt + fall * .5, yaw + fall * 2.2, alpha * late, s.tier.key, now);
                if (!s.missedAt && age > 500) { // how long it stays
                    const bw = w * .74, by = s.y + bob + w * .7 + 12 * u, th = 4.5 * u;
                    ctx.save(); ctx.lineCap = 'round'; ctx.lineWidth = th; ctx.strokeStyle = 'rgba(30,18,14,.45)'; ctx.beginPath(); ctx.moveTo(s.x - bw / 2, by); ctx.lineTo(s.x + bw / 2, by); ctx.stroke();
                    ctx.strokeStyle = left < .3 ? '#F0705F' : '#FFFDF9'; ctx.lineWidth = th * .62; ctx.beginPath(); ctx.moveTo(s.x - bw / 2, by); ctx.lineTo(s.x - bw / 2 + bw * left, by); ctx.stroke(); ctx.restore();
                }
            },
            palm(p, size, near, now) { // the open hand, ready; it brightens as a card comes within reach
                const u = unit(), r = size * (.5 - .06 * near) * (1 + (calm ? 0 : .03 * Math.sin(now * .006)));
                ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = .22 + .5 * near; const z = r * 3; ctx.drawImage(glow(near > .5 ? 'gold' : 'warm'), p.x - z / 2, p.y - z / 2, z, z); ctx.restore();
                ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(calm ? 0 : now * .0007); ctx.lineCap = 'round'; ctx.lineWidth = (2 + 1.6 * near) * u; ctx.strokeStyle = near > .5 ? '#FFD98A' : 'rgba(255,253,249,.88)';
                for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(0, 0, r, i * TAU / 4 + .24, (i + 1) * TAU / 4 - .24); ctx.stroke(); }
                ctx.restore();
            },
            caught(s, from, now) { ghost = { s, x: s.x, y: s.y, w: s.size * .82, at: now }; tick = now; if (!calm) burst(from.x, from.y, s.tier.key, s.tier.key === 'ultra' ? 70 : s.tier.key === 'rare' ? 46 : 30); },
            missed(s, now) { tick = now; if (!calm) for (let i = 0; i < 16; i++) mote(s.x, s.y, { v: 70, life: rnd(600, 1200), size: rnd(1, 2.2), colour: 'white', lift: 60 }); },
            // the moment after: the card comes forward, turns once, then tucks itself away with the others
            show(lines, tier, t, now) {
                const u = unit(), cx = view.w / 2, cy = view.h * .36, big = Math.min(view.w * .44, view.h * .27, 260);
                const a = t < .1 ? t / .1 : t > .86 ? (1 - t) / .14 : 1;
                if (ghost && tier) {
                    const g = ghost, come = inOut(t / .24), go = inOut((t - .8) / .2), tx = cx, ty = view.h - 236;
                    let x = g.x + (cx - g.x) * come, y = g.y + (cy - g.y) * come - Math.sin(come * Math.PI) * 30 * u, w = g.w + (big - g.w) * come;
                    x += (tx - x) * go; y += (ty - y) * go; w *= 1 - .82 * go;
                    if (tier !== 'normal' && come >= 1 && !go) { const T = COLOURS[TIER[tier].light]; ctx.save(); ctx.translate(x, y); ctx.rotate(calm ? 0 : now * .0004); ctx.globalCompositeOperation = 'lighter'; const L = big * 1.5, gr = ctx.createRadialGradient(0, 0, big * .3, 0, 0, L); gr.addColorStop(0, `rgba(${T},.4)`); gr.addColorStop(1, `rgba(${T},0)`); ctx.fillStyle = gr; ctx.globalAlpha = a; for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, L, i * TAU / 12, i * TAU / 12 + .24); ctx.fill(); } ctx.restore(); }
                    drawCard(g.s.card, x, y, w, Math.sin(now * .003) * .03 * (1 - go), (1 - come) * TAU, 1 - Math.max(0, (go - .7) / .3), tier, now);
                }
                ctx.save(); ctx.globalAlpha = clamp(a); ctx.textAlign = 'center'; ctx.lineJoin = 'round';
                const ty = ghost && tier ? cy + big * .7 + 44 * u : view.h * .34, z = spring(t / .2);
                ctx.translate(cx, ty); ctx.scale(.7 + .3 * z, .7 + .3 * z);
                ctx.font = `700 ${Math.round(38 * u)}px Caveat, cursive`; ctx.strokeStyle = 'rgba(38,22,18,.72)'; ctx.lineWidth = 7 * u; ctx.strokeText(lines[0], 0, 0); ctx.fillStyle = '#FFFDF9'; ctx.fillText(lines[0], 0, 0);
                if (lines[1]) { ctx.font = `700 ${Math.round(15 * u)}px Quicksand, sans-serif`; ctx.lineWidth = 5 * u; ctx.strokeText(lines[1], 0, 24 * u); ctx.fillStyle = tier === 'ultra' ? '#FFD98A' : tier === 'rare' ? '#BFE0EE' : '#FBD9D2'; ctx.fillText(lines[1], 0, 24 * u); }
                ctx.restore();
            },
            confetti(now, dt) {
                bits = bits.filter((b) => now - b.born < b.life);
                const u = unit();
                for (const b of bits) {
                    const t = (now - b.born) / b.life;
                    b.vx *= 1 - 1.6 * dt; b.vy += (520 * u - b.vy * 1.5) * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.turn += b.spin * dt; b.flip += 9 * dt;
                    ctx.save(); ctx.globalAlpha = clamp((1 - t) * 3); ctx.translate(b.x, b.y); ctx.rotate(b.turn); ctx.fillStyle = b.colour;
                    if (b.kind === 0) heart(ctx, b.size * .9); else { ctx.scale(1, Math.cos(b.flip)); ctx.fillRect(-b.size / 2, -b.size * .32, b.size, b.size * .64); }
                    ctx.restore();
                }
            },
            clear() { bits = []; ghost = null; }
        };

        /* the wand's own light, on the fingertip, and faint lines that show the hand is seen */
        const BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [0, 17, 18, 19, 20], [5, 9, 13, 17]];
        function guide(pts, tip, pose) {
            const u = unit();
            ctx.save(); ctx.lineCap = ctx.lineJoin = 'round';
            ctx.beginPath();
            for (const b of BONES) { ctx.moveTo(pts[b[0]].x, pts[b[0]].y); for (let i = 1; i < b.length; i++) ctx.lineTo(pts[b[i]].x, pts[b[i]].y); }
            ctx.strokeStyle = 'rgba(255,250,242,.34)'; ctx.lineWidth = 1.5 * u; ctx.stroke();
            ctx.fillStyle = 'rgba(255,250,242,.6)'; ctx.beginPath();
            for (const i of [4, 8, 12, 16, 20]) { ctx.moveTo(pts[i].x + 2.4 * u, pts[i].y); ctx.arc(pts[i].x, pts[i].y, 2.4 * u, 0, TAU); }
            ctx.fill();
            if (pose === 'point') { ctx.globalCompositeOperation = 'lighter'; const s = 34 * u; ctx.globalAlpha = .9; ctx.drawImage(glow('rose'), tip.x - s / 2, tip.y - s / 2, s, s); }
            ctx.restore();
        }
        // everything that is painted once, painted a little at a time before it is needed, so nothing stutters the first time
        const jobs = { flowers: [() => leaf(0), ...Object.keys(KINDS).flatMap((k) => KINDS[k].tones.map((t, i) => () => flower(k, i)))], constellation: Object.keys(COLOURS).flatMap((k) => [() => glow(k), () => star(k)]), fog: [() => glass.bead(ctx), ...Array.from({ length: 5 }, () => () => glass.patch())], bts: Object.keys(COLOURS).map((k) => () => glow(k)) };
        function ready(mode) {
            const job = (jobs[mode] || []).shift();
            if (!job) return;
            job();
            setTimeout(() => ready(mode), 40);
        }
        return { ready, flowers, stars, glass, cards, guide, motes: drawMotes, clearMotes() { motes = []; }, unit, get busy() { return petals.length + motes.length + shots.length + bits.length > 0; } };
    };
})();
