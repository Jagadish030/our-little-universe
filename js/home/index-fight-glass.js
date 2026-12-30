/* ─── The glass of the fight screen ───
   A love note waits behind frosted glass. Every blow cracks the glass and
   clears the frost around it; the last one lets the pieces fall. */
window.createOluGlass = function createOluGlass(d) {
    'use strict';
    const { pane, stage, cracks, haptic, calm, audio } = d, NS = 'http://www.w3.org/2000/svg';
    const frost = pane.querySelector('canvas'), hint = pane.querySelector('.glass-hint'), count = pane.querySelector('.glass-tap-counter');
    let level = null, taps = 0, broken = false, holes = [], falling = 0, noise = null;
    const box = () => pane.getBoundingClientRect();

    /* frost: fine grain, whiter at the edges. The grain is made once. */
    function grain() {
        if (noise) return noise;
        noise = document.createElement('canvas'); noise.width = noise.height = 180; const x = noise.getContext('2d'), im = x.createImageData(180, 180);
        for (let i = 0; i < im.data.length; i += 4) { const v = Math.random(); im.data[i] = 236 + v * 19; im.data[i + 1] = 243 + v * 12; im.data[i + 2] = 247 + v * 8; im.data[i + 3] = 150 + Math.random() * 90; }
        x.putImageData(im, 0, 0); return noise;
    }
    function paintFrost() {
        const w = pane.clientWidth, h = pane.clientHeight; if (!w) return; const k = Math.min(2, devicePixelRatio || 1), p = level ? taps / level.taps : 0, x = frost.getContext('2d');
        if (frost.width !== Math.round(w * k)) { frost.width = Math.round(w * k); frost.height = Math.round(h * k); }
        x.setTransform(k, 0, 0, k, 0, 0); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, w, h);
        x.globalAlpha = .66 * (1 - p * .72); x.fillStyle = x.createPattern(grain(), 'repeat'); x.fillRect(0, 0, w, h);
        x.globalAlpha = .5 * (1 - p * .6); const edge = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .3, w / 2, h / 2, Math.hypot(w, h) * .56); edge.addColorStop(0, 'rgba(255,255,255,0)'); edge.addColorStop(1, 'rgba(255,255,255,.95)'); x.fillStyle = edge; x.fillRect(0, 0, w, h);
        x.globalCompositeOperation = 'destination-out'; x.globalAlpha = 1;
        for (const o of holes) { const g = x.createRadialGradient(o.x * w, o.y * h, 0, o.x * w, o.y * h, o.r); g.addColorStop(0, 'rgba(0,0,0,.62)'); g.addColorStop(.55, 'rgba(0,0,0,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(o.x * w - o.r, o.y * h - o.r, o.r * 2, o.r * 2); }
        stage.style.setProperty('--blur', (7.5 * Math.pow(1 - p, 1.35) + .35).toFixed(2) + 'px');
    }

    /* one blow: jagged lines from where it was hit, tied by broken rings */
    function crack(px, py) {
        const w = pane.clientWidth, h = pane.clientHeight, x = px * w, y = py * h, p = taps / level.taps, arms = 4 + Math.round(level.force * .8 + p + Math.random()), turn = Math.random() * 6.28, reach = (34 + p * 78) * (.8 + level.force * .14);
        const rays = Array.from({ length: arms }, (_, i) => { const a = turn + (i + Math.random() * .6) / arms * 6.28, len = reach * (.4 + Math.random() * Math.random() * 1.9), pts = [[x, y]]; for (let k = 1; k <= 4; k++) { const dir = a + (Math.random() - .5) * .34, q = pts[k - 1]; pts.push([q[0] + Math.cos(dir) * len / 4, q[1] + Math.sin(dir) * len / 4]); } return pts; });
        const f = (q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1); let line = rays.map((r) => 'M' + r.map(f).join('L')).join('');
        for (const ring of [1, 2]) rays.forEach((r, i) => { if (Math.random() < (ring === 1 ? .5 : .22)) line += `M${f(r[ring])}L${f(rays[(i + 1) % arms][ring])}`; });
        const g = document.createElementNS(NS, 'g'); g.style.transformOrigin = `${x}px ${y}px`; for (const cls of ['crack-dark', 'crack-light']) { const e = document.createElementNS(NS, 'path'); e.setAttribute('class', cls); e.setAttribute('d', line); g.append(e); } cracks.append(g);
        holes.push({ x: px, y: py, r: reach * (1 + Math.random() * .35) });
    }

    function hit(px, py) {
        if (broken || !level) return; taps++; crack(px, py); paintFrost(); haptic(8); d.tapSound(level.force);
        if (!calm()) { pane.style.setProperty('--shake', level.force); pane.classList.remove('cracking'); void pane.offsetWidth; pane.classList.add('cracking'); }
        hint.hidden = true; count.textContent = `${taps}/${level.taps}`; count.classList.add('visible');
        if (taps < level.taps) return;
        broken = true; count.classList.remove('visible'); const mine = ++falling;
        setTimeout(() => { if (mine !== falling) return; shatter(px, py); pane.classList.add('broken'); stage.classList.remove('is-sealed'); haptic([45, 30, 22, 45, 14, 60, 8]); d.onBroken(); }, 170);
    }

    /* the pieces: cut along rings and rays from the last blow, each with its
       own weight, spin and glint. One canvas over the page, gone afterwards. */
    function shatter(px, py) {
        sound(); if (calm()) return;
        const r = box(), k = Math.min(2, devicePixelRatio || 1), c = document.createElement('canvas'), W = innerWidth, H = innerHeight, dark = document.body.classList.contains('dark-mode');
        c.className = 'glass-fall'; c.width = W * k; c.height = H * k; document.body.append(c); const x = c.getContext('2d'); x.scale(k, k);
        const ox = r.left + px * r.width, oy = r.top + py * r.height, arms = 13, far = Math.hypot(Math.max(px, 1 - px) * r.width, Math.max(py, 1 - py) * r.height) + 12, rings = [0, .13, .32, .6, 1.05].map((q) => q * far);
        const at = rings.map((q, i) => Array.from({ length: arms }, (_, j) => { const a = (j + (i % 2 ? .5 : 0) + (Math.random() - .5) * .55) / arms * 6.283, l = q * (1 + (i && i < 4 ? (Math.random() - .5) * .36 : .3 * (i === 4))); return [ox + Math.cos(a) * l, oy + Math.sin(a) * l]; }));
        /* keep a piece inside the pane */
        const clip = (poly) => { for (const [axis, lim, sign] of [[0, r.left, 1], [0, r.right, -1], [1, r.top, 1], [1, r.bottom, -1]]) { const out = []; poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length], ia = (a[axis] - lim) * sign >= 0, ib = (b[axis] - lim) * sign >= 0; if (ia) out.push(a); if (ia !== ib) { const t = (lim - a[axis]) / (b[axis] - a[axis]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } }); poly = out; if (poly.length < 3) return null; } return poly; };
        const bits = [];
        for (let i = 0; i < 4; i++) for (let j = 0; j < arms; j++) { const a = at[i][j], b = at[i][(j + 1) % arms], e = at[i + 1][(j + 1) % arms], f = at[i + 1][j]; for (const tri of i ? (Math.random() < .55 ? [[a, b, e, f]] : [[a, b, e], [a, e, f]]) : [[a, e, f]]) { const poly = clip(tri); if (!poly) continue; const cx = poly.reduce((s, q) => s + q[0], 0) / poly.length, cy = poly.reduce((s, q) => s + q[1], 0) / poly.length, dx = cx - ox, dy = cy - oy, l = Math.hypot(dx, dy) || 1, push = 150 * (1 - Math.min(1, l / far)) + 26;
            bits.push({ p: poly.map((q) => [q[0] - cx, q[1] - cy]), x: cx, y: cy, vx: dx / l * push + (Math.random() - .5) * 46, vy: dy / l * push * .7 - 40 * Math.random(), g: 1500 + Math.random() * 500, spin: (Math.random() - .5) * 5, flip: 2 + Math.random() * 5.5, tilt: Math.random() * 6.28, wait: l / far * .11 + Math.random() * .09, shade: Math.random() }); } }
        for (let i = 0; i < 46; i++) { const a = Math.random() * 6.28, v = 60 + Math.random() * 260; bits.push({ dust: .6 + Math.random() * 1.5, x: ox + (Math.random() - .5) * r.width * .7, y: oy + (Math.random() - .5) * r.height * .6, vx: Math.cos(a) * v * .6, vy: Math.sin(a) * v * .5 - 60, g: 1250, wait: Math.random() * .12, shade: Math.random() }); }
        const t0 = performance.now(), tone = dark ? [150, 172, 186] : [178, 202, 214];
        (function frame(now) {
            const t = (now - t0) / 1000; x.clearRect(0, 0, W, H); let left = 0;
            for (const b of bits) { const s = Math.max(0, t - b.wait), X = b.x + b.vx * s, Y = b.y + b.vy * s + b.g * s * s / 2; if (Y > H + 90) continue; left++;
                if (b.dust) { x.globalAlpha = .75 * (.4 + b.shade * .6); x.fillStyle = '#f4fafc'; x.fillRect(X, Y, b.dust, b.dust); continue; }
                const sway = Math.cos(b.flip * s), a = b.spin * s, ca = Math.cos(a), sa = Math.sin(a), ct = Math.cos(b.tilt), st = Math.sin(b.tilt);
                /* turn about an axis lying in the glass, then spin */
                const pts = b.p.map(([u, v]) => { const m = u * ct + v * st, n = (-u * st + v * ct) * sway, q = m * ct - n * st, w = m * st + n * ct; return [X + q * ca - w * sa, Y + q * sa + w * ca]; });
                const glint = s ? Math.pow(Math.max(0, Math.sin(b.flip * s + b.shade * 6)), 14) : 0; x.beginPath(); pts.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]))); x.closePath();
                x.globalAlpha = .34 + b.shade * .26 + glint * .4; x.fillStyle = glint > .25 ? '#fbfeff' : `rgb(${tone.map((v) => Math.min(255, v + b.shade * 48 | 0)).join()})`; x.fill(); x.globalAlpha = .85; x.lineWidth = 1; x.strokeStyle = 'rgba(255,255,255,.9)'; x.stroke(); x.globalAlpha = .35; x.lineWidth = .6; x.strokeStyle = '#4b626f'; x.stroke(); }
            if (left && t < 2.4 && c.isConnected) requestAnimationFrame(frame); else c.remove();
        })(t0);
    }

    /* a soft break and small pieces ringing as they land */
    function sound() {
        try {
            const a = audio(), now = a.currentTime, out = a.createGain(); out.gain.value = .55; out.connect(a.destination);
            const len = a.sampleRate * .5, buf = a.createBuffer(1, len, a.sampleRate), ch = buf.getChannelData(0); for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
            const n = a.createBufferSource(), hp = a.createBiquadFilter(), g = a.createGain(); n.buffer = buf; hp.type = 'highpass'; hp.frequency.value = 2100; g.gain.value = .2; n.connect(hp); hp.connect(g); g.connect(out); n.start(now);
            for (let i = 0; i < 22; i++) { const late = i > 9, t = now + (late ? .42 + Math.random() * .75 : Math.random() * .16), o = a.createOscillator(), v = a.createGain(), hz = 2300 + Math.random() * 4300; o.type = 'sine'; o.frequency.value = hz; v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime((late ? .035 : .06) * (.4 + Math.random() * .6), t + .003); v.gain.exponentialRampToValueAtTime(.0001, t + .1 + Math.random() * .28); o.connect(v); v.connect(out); o.start(t); o.stop(t + .42); }
        } catch (e) { /* no sound here: the rest still works */ }
    }

    pane.addEventListener('click', (e) => { const r = box(); hit((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); });
    pane.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); hit(.15 + Math.random() * .7, .15 + Math.random() * .7); });
    addEventListener('resize', () => { if (level && !broken && pane.clientWidth) { cracks.setAttribute('viewBox', cracks.dataset.box); paintFrost(); } });

    return {
        broken: () => broken,
        set(l) {
            falling++; level = l; taps = 0; broken = false; holes = []; cracks.innerHTML = ''; pane.classList.remove('cracking', 'broken'); stage.classList.add('is-sealed'); hint.hidden = false; count.textContent = ''; count.classList.remove('visible');
            pane.setAttribute('aria-label', `Glass. Tap it ${l.taps} times to break it`); const b = `0 0 ${pane.clientWidth} ${pane.clientHeight}`; cracks.setAttribute('viewBox', b); cracks.dataset.box = b; paintFrost();
        },
        clear() { falling++; level = null; document.querySelectorAll('.glass-fall').forEach((c) => c.remove()); },
    };
};
