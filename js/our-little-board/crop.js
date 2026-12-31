/* ─── Our Little Board: cropping a photo, and choosing its shape ───
   The photo itself is never cut. A crop is only which part of it shows, so it
   can be opened again later and changed, or put back as it was. The same goes
   for turning it: `turn` is [degrees, mirrored, its own height to its width],
   and a photo that was never turned has none. */
OurBoard.createCrop = function createCrop(d) {
    'use strict';
    const P = OurBoard, W = P.pieces, { el, clamp, haptic } = P, box = d.box, MOST = 8; let now = null;
    const RATIOS = [['orig', 'Original'], ['free', 'Free'], ['1', 'Square'], ['1.25', '4 : 5'], ['1.3333', '3 : 4'], ['1.7778', '9 : 16'], ['0.75', '4 : 3'], ['0.5625', '16 : 9']];
    const row = (cls, l) => { const r = el('div', cls); r.append(...l); return r; }, btn = (cls, label, on, run) => { const b = el('button', cls + (on ? ' is-on' : '')); b.type = 'button'; b.setAttribute('aria-pressed', String(!!on)); if (label) b.append(document.createTextNode(label)); b.addEventListener('click', run); return b; };

    /* gives the new { shape, rim, ew, tone, ar, fit, turn }, or null when nothing is to change */
    async function open(it, tab, ready) {
        close(); const me = now = () => { me.off = true; now = null; }, src = await d.env.media(it), pic = new Image(); pic.src = src; await pic.decode(); if (me.off) return null; const W0 = pic.naturalWidth, H0 = pic.naturalHeight, R0 = H0 / W0; ready();
        const first = W.geo(it), s = { shape: first.s, rim: it.rim || '', ew: it.ew || 1, tone: it.tone || '', r: W.fixed(first.s) ? it.ar || R0 : first.r, lock: 'free' }; let fit = [...(it.fit || [50, 50, 1])], win = { x: 0, y: 0, w: 1, h: 1 }, alive = true, raf = 0, fly = 0;
        /* the picture: where its middle is, how large, and how it is turned: quarters, the few degrees on top, and whether it is mirrored */
        const deg0 = it.turn ? it.turn[0] : 0; let im = { x: 0, y: 0, s: 1 }, quarter = Math.round(deg0 / 90), fine = +(deg0 - quarter * 90).toFixed(1), flip = it.turn && it.turn[1] ? 1 : 0, turning = 0;
        const angle = () => quarter * 90 + fine + turning, turnOf = (a = quarter * 90 + fine) => { const d = +((((a % 360) + 540) % 360) - 180).toFixed(2); return d || flip ? [d, flip, +R0.toFixed(5)] : undefined; }, lying = () => (quarter % 2 ? 1 / R0 : R0);
        box.innerHTML = `<div class="pw-crop-in"><header><button type="button" class="pw-btn" data-c="no">Cancel</button><button type="button" class="pw-btn" data-c="reset">${P.icon('undo')}<span>Start again</span></button><button type="button" class="pw-btn is-main" data-c="ok">Done</button></header>
            <div class="pw-crop-area" tabindex="0" role="group" aria-label="The photo. Drag to move it, scroll or pinch to zoom. The arrow keys and plus and minus work too"><img class="pw-crop-all" alt="" draggable="false"><div class="pw-crop-piece"></div><div class="pw-crop-win"><i></i><i></i><i></i><i></i>${['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((h) => `<b data-h="${h}"></b>`).join('')}</div></div>
            <div class="pw-crop-turn"><button type="button" class="pw-round" data-c="left" aria-label="Turn a quarter to the left" title="Turn left">${P.icon('turnL')}</button><label class="pw-dial"><output>0°</output><input type="range" min="-45" max="45" step=".5" aria-label="Tilt the photo"></label><button type="button" class="pw-round" data-c="right" aria-label="Turn a quarter to the right" title="Turn right">${P.icon('turnR')}</button><button type="button" class="pw-round" data-c="flip" aria-label="Mirror the photo" title="Mirror">${P.icon('flip')}</button></div>
            <div class="pw-crop-zoom is-zoom"><button type="button" class="pw-round" data-c="out" aria-label="Smaller">${P.icon('minus')}</button><input type="range" min="0" max="1000" step="1" aria-label="Zoom the photo"><button type="button" class="pw-round" data-c="in" aria-label="Larger">${P.icon('plus')}</button></div>
            <div class="pw-crop-zoom is-edge"><span>Edge</span><input type="range" min="0" max="1000" step="1" aria-label="How thick the edge is"><output></output></div>
            <div class="pw-crop-row"></div><div class="pw-crop-tabs" role="tablist"><button type="button" role="tab" data-t="crop">Crop</button><button type="button" role="tab" data-t="shape">Shape</button><button type="button" role="tab" data-t="style">Style</button></div></div>`; box.hidden = false;
        const $ = (q) => box.querySelector(q), area = $('.pw-crop-area'), all = $('.pw-crop-all'), holder = $('.pw-crop-piece'), frame = $('.pw-crop-win'), range = $('.is-zoom input'), dial = $('.pw-dial input'), edge = $('.is-edge input'), opts = $('.pw-crop-row'); all.src = src; all.style.width = W0 + 'px'; all.style.height = H0 + 'px'; area.focus({ preventScroll: true, focusVisible: false });
        const like = (more) => { const { cap, re, hold, lock, fit: f, ...o } = it; return { ...o, x: 0, y: 0, r: 0, shape: s.shape, rim: s.rim, ew: s.ew, tone: s.tone, ar: W.fixed(s.shape) ? s.r : W.arFor(s.shape, s.rim, s.r, s.ew), fit, turn: turnOf(angle()), ...(s.shape === 'polaroid' && cap ? { cap } : {}), ...more }; };
        const shown = like({ w: 200 }), node = W.build(shown, d.env); node.classList.add('is-here'); holder.append(node);

        /* the picture under its window, always filling it. A turned picture has to hold the window's four corners,
           so all of this is measured along its own sides: `out` goes from the board's directions to those, `back` returns */
        const cs = () => { const a = angle() * Math.PI / 180; return [Math.cos(a), Math.sin(a)]; }, out = (x, y) => { const [c, n] = cs(); return [x * c + y * n, y * c - x * n]; }, back = (x, y) => { const [c, n] = cs(); return [x * c - y * n, x * n + y * c]; };
        const span = (w = win) => { const [c, n] = cs().map(Math.abs); return [w.w * c + w.h * n, w.w * n + w.h * c]; }, mid = (w = win) => [w.x + w.w / 2, w.y + w.h / 2], least = (w = win) => { const [a, b] = span(w); return Math.max(a / W0, b / H0); }, zoomNow = () => im.s / least();
        const offset = (w = win) => { const [x, y] = mid(w); return out(x - im.x, y - im.y); }, putAt = (dx, dy, w = win) => { const [x, y] = mid(w), [a, b] = back(dx, dy); im.x = x - a; im.y = y - b; }, spare = (w = win, k = im.s) => { const [a, b] = span(w); return [W0 * k - a, H0 * k - b]; };
        const hem = () => { im.s = clamp(im.s, least(), least() * MOST); const [dx, dy] = offset(), [a, b] = spare().map((v) => Math.max(0, v / 2)); putAt(clamp(dx, -a, a), clamp(dy, -b, b)); };
        const share = (v, q) => (q < .5 ? 50 : clamp(50 + v / q * 100, 0, 100)), read = () => { const [dx, dy] = offset(), [a, b] = spare(); fit = [share(dx, a), share(dy, b), clamp(zoomNow(), 1, MOST)]; };
        const inside = (w) => { const [dx, dy] = offset(w), [a, b] = spare(w); return Math.abs(dx) <= a / 2 + .05 && Math.abs(dy) <= b / 2 + .05; };
        /* where the window lies when it is at rest, and the picture under it */
        function rest() {
            const a = area.getBoundingClientRect(), p = a.height < 240 ? 12 : a.width < 600 ? 24 : 34, g = W.geo(like({ w: 1 })), w = Math.min(a.width - p * 2, (a.height - p * 2) / g.all), x = (a.width - w) / 2 + w * g.L, y = (a.height - w * g.all) / 2 + w * g.T, q = { x, y, w: w * g.inner, h: w * g.hIn }, k = least(q) * clamp(fit[2], 1, MOST), [sx, sy] = spare(q, k), [mx, my] = mid(q), [bx, by] = back((fit[0] - 50) / 100 * sx, (fit[1] - 50) / 100 * sy); return [q, { s: k, x: mx - bx, y: my - by }];
        }
        function draw() {
            raf = 0; if (!alive) return; read(); const g = W.geo(like({ w: 1, ar: W.fixed(s.shape) ? s.r : W.arFor(s.shape, s.rim, win.h / win.w, s.ew) })), w = win.w / g.inner; Object.assign(shown, like({ w, ar: W.fixed(s.shape) ? s.r : W.arFor(s.shape, s.rim, win.h / win.w, s.ew) }), { x: win.x - w * g.L + w / 2, y: win.y - w * g.T + w * g.all / 2 }); if (!shown.cap) delete shown.cap; W.paint(node, shown, d.env);
            all.style.transform = `translate(${im.x}px,${im.y}px) rotate(${angle()}deg) scale(${flip ? -im.s : im.s},${im.s}) translate(${-W0 / 2}px,${-H0 / 2}px)`; frame.style.transform = `translate(${win.x}px,${win.y}px)`; frame.style.width = win.w + 'px'; frame.style.height = win.h + 'px'; const v = Math.round(Math.log(fit[2]) / Math.log(MOST) * 1000); if (+range.value !== v) range.value = v; range.style.setProperty('--v', v / 10 + '%'); if (+dial.value !== fine) dial.value = fine; dial.previousElementSibling.textContent = (fine > 0 ? '+' : '') + fine + '°'; dial.parentNode.style.setProperty('--t', fine);
        }
        const later = () => { if (!raf) raf = requestAnimationFrame(draw); };
        function settle(ms = 240) {
            cancelAnimationFrame(fly); const from = turning, now0 = [{ ...win }, { ...im }]; turning = 0; const [w1, i1] = rest(), [w0, i0] = now0; if (ms <= 0 || P.calm()) { win = w1; im = i1; draw(); return; } turning = from;
            const t0 = performance.now(), mix = (a, z, e) => { const o = {}; for (const k in z) o[k] = a[k] + (z[k] - a[k]) * e; return o; }, run = (n) => { if (!alive) return; const t = clamp((n - t0) / ms, 0, 1), e = 1 - (1 - t) ** 3; turning = from * (1 - e); win = mix(w0, w1, e); im = mix(i0, i1, e); hem(); if (t >= 1) { turning = 0; win = w1; im = i1; } const f = fit; draw(); if (t >= 1) fit = f; if (t < 1) fly = requestAnimationFrame(run); }; fly = requestAnimationFrame(run);
        }
        /* a new window, the same middle of the picture and the same closeness */
        function reframe(z) { const [dx, dy] = offset().map((v) => v / im.s), k = clamp(z || fit[2], 1, MOST), [q] = rest(), [a, b] = spare(q, least(q) * k), c = least(q) * k; fit = [share(dx * c, a), share(dy * c, b), k]; settle(0); }
        /* a hand stops what still glides; `calm` is how the picture was before the dial was touched, so turning it back brings that back */
        let calm = null; const still = () => { cancelAnimationFrame(fly); if (turning) { turning = 0; hem(); } calm = null; };
        /* a quarter turn takes the window with it, unless its form is fixed. A shape such as 3 : 4 becomes 4 : 3 */
        function quarterBy(d) {
            still(); read(); const f = !!W.fixed(s.shape), [dx, dy] = offset().map((v) => v / im.s); quarter += d; if (!f) { s.r = 1 / s.r; if (s.lock !== 'free' && s.lock !== 'orig') { const o = RATIOS.find(([k]) => +k && Math.abs(+k - s.r) < .01); s.lock = o ? o[0] : 'free'; } } else { const [q] = rest(), c = least(q) * fit[2], [a, b] = spare(q, c); fit = [share(dx * c, a), share(dy * c, b), fit[2]]; }
            turning = -d * 90; settle(300); options(true); haptic(8);
        }
        function mirror() { still(); read(); flip ^= 1; quarter = -quarter; fine = -fine || 0; fit[0] = 100 - fit[0]; settle(0); haptic(8); }
        function tilt(v) { if (Math.abs(v) < 1.2) v = 0; if (v === fine) return; if (!calm) { still(); const [dx, dy] = offset(); calm = { s: im.s, dx: dx / im.s, dy: dy / im.s }; } if (!v) haptic(5); fine = v; im.s = Math.max(calm.s, least()); putAt(calm.dx * im.s, calm.dy * im.s); hem(); later(); }
        function zoomTo(z, px = win.x + win.w / 2, py = win.y + win.h / 2) { still(); const n = least() * clamp(z, 1, MOST), k = n / im.s; im = { s: n, x: px - (px - im.x) * k, y: py - (py - im.y) * k }; hem(); later(); }

        /* ── hands ── */
        const touch = new Map(); let g = null; const pt = (e) => { const r = area.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }, pair = () => { const [a, b] = [...touch.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }; };
        const begin = () => { const l = [...touch.values()]; g = l.length > 1 ? { two: pair(), im: { ...im } } : l.length ? { p: l[0], im: { ...im } } : null; frame.classList.toggle('is-moving', !!g); };
        area.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); area.focus({ preventScroll: true, focusVisible: false }); still(); try { area.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } const h = e.target.dataset.h; touch.set(e.pointerId, pt(e)); if (h && touch.size === 1) { const q = pt(e); g = { h, id: e.pointerId, p: q, k: win.h / win.w, off: [(/w/.test(h) ? win.x : /e/.test(h) ? win.x + win.w : q.x) - q.x, (/n/.test(h) ? win.y : /s/.test(h) ? win.y + win.h : q.y) - q.y] }; frame.classList.add('is-moving'); return; } if (g && g.h) return; begin(); });
        area.addEventListener('pointermove', (e) => {
            if (!touch.has(e.pointerId) || !g) return; const p = pt(e); touch.set(e.pointerId, p); if (g.h) { if (e.pointerId === g.id) { g.p = p; pull(p); reach(); } return; }
            if (g.two) { const m = pair(), s1 = clamp(g.im.s * m.d / g.two.d, least(), least() * MOST), k = s1 / g.im.s; im = { s: s1, x: m.x - (g.two.x - g.im.x) * k, y: m.y - (g.two.y - g.im.y) * k }; } else { im.x = g.im.x + p.x - g.p.x; im.y = g.im.y + p.y - g.p.y; } calm = null; hem(); later();
        });
        const up = (e) => { if (!touch.delete(e.pointerId)) return; if (g && g.h) { if (e.pointerId !== g.id) return; g = null; touch.clear(); frame.classList.remove('is-moving'); if (!W.fixed(s.shape)) s.r = win.h / win.w; read(); settle(); return; } begin(); if (!g) read(); }; area.addEventListener('pointerup', up); area.addEventListener('pointercancel', up);
        /* a corner or a side is pulled: the window changes, the picture stays. A corner goes any way you like; when the
           form is held, every corner and side keeps it. Gives whether the finger was followed all the way */
        function pull(p) {
            const h = g.h, min = 56, W_ = /w/.test(h), E = /e/.test(h), N = /n/.test(h), S = /s/.test(h), x1 = p.x + g.off[0], y1 = p.y + g.off[1], a = { ...win }, fits = (q) => inside(q) && im.s / least(q) <= MOST;
            const far = (from, to) => { if (fits(to)) return [to, true]; let lo = 0, hi = 1, best = from; for (let i = 0; i < 14; i++) { const t = (lo + hi) / 2, q = { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t, w: from.w + (to.w - from.w) * t, h: from.h + (to.h - from.h) * t }; if (fits(q)) { lo = t; best = q; } else hi = t; } return [best, false]; };
            if (s.lock !== 'free' || W.fixed(s.shape)) {
                const k = g.k, dw = W_ ? a.x + a.w - x1 : E ? x1 - a.x : -1e9, dh = N ? a.y + a.h - y1 : S ? y1 - a.y : -1e9, w = Math.max(dw, dh / k, min, min / k), hh = w * k, q = { x: W_ ? a.x + a.w - w : E ? a.x : a.x + (a.w - w) / 2, y: N ? a.y + a.h - hh : S ? a.y : a.y + (a.h - hh) / 2, w, h: hh }, [r, ok] = far(a, q); win = r; later(); return ok;
            }
            const wide = (q) => (W_ ? { ...q, x: Math.min(x1, a.x + a.w - min), w: Math.max(min, a.x + a.w - x1) } : E ? { ...q, w: Math.max(min, x1 - a.x) } : q), high = (q) => (N ? { ...q, y: Math.min(y1, a.y + a.h - min), h: Math.max(min, a.y + a.h - y1) } : S ? { ...q, h: Math.max(min, y1 - a.y) } : q);
            /* where the photo ends it stops, but still slides along the other way */
            let [q, ok] = far(a, high(wide(a))); if (!ok) { [q] = far(q, wide(q)); [q] = far(q, high(q)); } win = q; later(); return ok;
        }
        /* pulled to the side of the screen while there is more photo beyond it: everything draws back to make room */
        let more = 0; function reach() {
            if (more) return; const step = () => {
                more = 0; if (!alive || !g || !g.h) return; const a = area.getBoundingClientRect(), h = g.h, p = g.p, m = 16, k = .985, over = (/w/.test(h) && p.x < m) || (/e/.test(h) && p.x > a.width - m) || (/n/.test(h) && p.y < m) || (/s/.test(h) && p.y > a.height - m); if (!over) return;
                const [c, n] = cs().map(Math.abs), seen = Math.max((W0 * c + H0 * n) * im.s / a.width, (W0 * n + H0 * c) * im.s / a.height); if (seen < .8 || Math.min(win.w, win.h) * k < 57 || !pull(p)) return;
                const ax = /w/.test(h) ? win.x + win.w : /e/.test(h) ? win.x : win.x + win.w / 2, ay = /n/.test(h) ? win.y + win.h : /s/.test(h) ? win.y : win.y + win.h / 2; im = { s: im.s * k, x: ax + (im.x - ax) * k, y: ay + (im.y - ay) * k }; win = { x: ax + (win.x - ax) * k, y: ay + (win.y - ay) * k, w: win.w * k, h: win.h * k }; pull(p); more = requestAnimationFrame(step);
            }; more = requestAnimationFrame(step);
        }
        let wheelT = 0; box.onwheel = (e) => { if (e.target.closest('.pw-crop-row')) { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { const o = e.target.closest('.pw-crop-row > *'); if (o && o.scrollWidth > o.clientWidth) { e.preventDefault(); o.scrollLeft += e.deltaY * (e.deltaMode ? 30 : 1); } } return; } e.preventDefault(); const u = e.deltaMode ? 30 : 1, on = e.target.closest('.pw-crop-area'), p = on ? pt(e) : {}; zoomTo(zoomNow() * Math.exp(-clamp(e.deltaY * u, -120, 120) * (e.ctrlKey ? .009 : .0018)), p.x, p.y); frame.classList.add('is-moving'); clearTimeout(wheelT); wheelT = setTimeout(() => { if (!g) frame.classList.remove('is-moving'); }, 350); };
        range.addEventListener('input', () => zoomTo(MOST ** (range.value / 1000))); dial.addEventListener('input', () => tilt(+dial.value)); dial.addEventListener('dblclick', () => tilt(0));
        /* a hand slides the marks along, from wherever it takes hold; the keys work on the slider inside */
        let grip = null; const wheel = dial.parentNode; wheel.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); dial.focus({ preventScroll: true, focusVisible: false }); try { wheel.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } grip = { id: e.pointerId, x: e.clientX, v: fine }; frame.classList.add('is-moving'); }); wheel.addEventListener('pointermove', (e) => { if (grip && e.pointerId === grip.id) tilt(clamp(Math.round((grip.v - (e.clientX - grip.x) / 4.5) * 2) / 2, -45, 45)); }); for (const k of ['pointerup', 'pointercancel']) wheel.addEventListener(k, () => { grip = null; frame.classList.remove('is-moving'); });
        /* the edge: as it comes is in the middle */
        const [E0, E1] = W.EDGE, ends = () => { const v = +edge.value; edge.style.setProperty('--v', v / 10 + '%'); $('.is-edge output').textContent = Math.round(s.ew * 100) + '%'; }, setEdge = () => { edge.value = s.ew < 1 ? 500 - 500 * Math.log(s.ew) / Math.log(E0) : 500 + 500 * Math.log(s.ew) / Math.log(E1); ends(); }; edge.addEventListener('input', () => { const v = +edge.value / 500 - 1; s.ew = Math.abs(v) < .05 ? 1 : +(v < 0 ? E0 ** -v : E1 ** v).toFixed(3); ends(); still(); read(); reframe(); });
        area.addEventListener('keydown', (e) => { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], q = e.shiftKey ? 30 : 8; if (m) { e.preventDefault(); still(); im.x += m[0] * q; im.y += m[1] * q; hem(); later(); } else if (e.key === '+' || e.key === '=') zoomTo(zoomNow() * 1.15); else if (e.key === '-') zoomTo(zoomNow() / 1.15); });

        /* ── what can be chosen ── */
        const thumb = (more, w) => { const o = like({ ...more, w, id: it.id + 't' }); delete o.cap; o.ar = W.fixed(o.shape) ? s.r : W.arFor(o.shape, o.rim, s.r, s.ew); const q = W.geo(o); if (q.all > 1.1) o.w = w * 1.1 / q.all; o.x = 0; o.y = 0; const n = W.build(o, d.env); n.classList.add('is-here'); const h = el('span', 'pw-crop-th'); h.append(n); return h; };
        function choose(o, z) { still(); read(); Object.assign(s, o); reframe(z); options(true); haptic(6); }
        function options(same) {
            const keep = same && opts.firstChild ? opts.firstChild.scrollLeft : 0; box.dataset.tab = tab; const f = !!W.fixed(s.shape); frame.classList.toggle('is-fixed', tab !== 'crop'); frame.classList.toggle('is-formed', f); box.classList.toggle('has-edge', tab === 'style' && W.edged(s.shape) && (s.rim !== 'none' || s.shape === 'polaroid')); setEdge(); box.querySelectorAll('[data-t]').forEach((t) => { const on = t.dataset.t === tab; t.classList.toggle('is-on', on); t.setAttribute('aria-selected', String(on)); });
            if (tab === 'crop') opts.replaceChildren(f ? el('p', 'pw-crop-say', `${W.SHAPES[s.shape][0]} keeps its own form. Pull a corner to come closer, or drag and zoom the photo.`) : row('pw-crop-chips', RATIOS.map(([k, n]) => btn('', n, s.lock === k, () => (k === 'free' ? choose({ lock: 'free' }) : choose({ lock: k, r: k === 'orig' ? lying() : +k }, k === 'orig' ? 1 : 0))))));
            if (tab === 'shape') opts.replaceChildren(row('pw-crop-list', Object.entries(W.SHAPES).filter(([k]) => k !== 'cut').map(([k, v]) => { const b = btn('', '', s.shape === k, () => choose({ shape: k })); b.append(thumb({ shape: k }, 58), Object.assign(el('em'), { textContent: v[0] })); return b; })));
            if (tab === 'style') { const none = s.shape === 'plain' || s.shape === 'film', tones = row('pw-crop-list is-tones', Object.entries(W.TONES).map(([k, [n, css]]) => { const b = btn('', '', s.tone === k, () => { s.tone = k; draw(); options(true); }), i = new Image(); i.src = src; i.alt = ''; i.style.filter = css; b.append(i, Object.assign(el('em'), { textContent: n })); return b; })); const rims = none ? el('p', 'pw-crop-say', s.shape === 'film' ? 'Film has its own edge.' : 'Choose a shape with an edge to colour it.') : row('pw-crop-list is-rims', Object.entries(W.RIMS).filter(([k]) => k !== 'none' || s.shape !== 'polaroid').map(([k, [n, css, c]]) => { const b = btn('', '', s.rim === k, () => choose({ rim: k })), i = el('i', k === 'none' ? 'is-none' : ''); i.style.background = c || css; b.append(i, Object.assign(el('em'), { textContent: n })); return b; }).concat((() => { const own = P.isHex(s.rim), b = btn('', '', own, () => d.colour.pick({ title: 'Colour of the edge', value: own ? s.rim : '#c69d70', onInput: (c) => { if (!alive) return; s.rim = c; reframe(); }, onDone: () => { if (alive) options(true); } })), i = el('i', 'is-any'); if (own) i.style.setProperty('--c', s.rim); b.append(i, Object.assign(el('em'), { textContent: 'Any' })); return b; })())); const w = el('div', 'pw-crop-two'); w.append(rims, tones); const old = [...opts.querySelectorAll('.pw-crop-list')].map((x) => x.scrollLeft); opts.replaceChildren(w); if (same) [...opts.querySelectorAll('.pw-crop-list')].forEach((x, i) => { x.scrollLeft = old[i + (none && old.length > 1 ? 1 : 0)] || 0; }); }
            else if (same && opts.firstChild) opts.firstChild.scrollLeft = keep; else { const on = opts.querySelector('.is-on'), l = opts.firstChild; if (on && l.scrollWidth > l.clientWidth) l.scrollLeft = on.offsetLeft - l.clientWidth / 2 + on.offsetWidth / 2; }
        }
        options(); settle(0); const sized = () => settle(0); addEventListener('resize', sized);
        return new Promise((yes) => {
            const end = (v) => { if (!alive) return; alive = false; now = null; still(); cancelAnimationFrame(raf); cancelAnimationFrame(more); removeEventListener('resize', sized); box.onclick = box.onwheel = null; box.hidden = true; box.replaceChildren(); yes(v); }; now = () => end(null);
            box.onclick = (e) => {
                const t = e.target.closest('[data-t]'), b = e.target.closest('[data-c]'); if (t && t.dataset.t !== tab) { still(); tab = t.dataset.t; read(); options(); settle(0); return; } if (!b) return; const c = b.dataset.c; if (c === 'no') end(null); if (c === 'in') zoomTo(zoomNow() * 1.2); if (c === 'out') zoomTo(zoomNow() / 1.2);
                if (c === 'left' || c === 'right') quarterBy(c === 'left' ? -1 : 1); if (c === 'flip') mirror();
                if (c === 'reset') { still(); quarter = fine = flip = 0; Object.assign(s, { shape: s.shape, rim: '', ew: 1, tone: '', r: R0, lock: 'free' }); fit = [50, 50, 1]; options(true); settle(); haptic(6); }
                if (c === 'ok') { if (turning) { still(); settle(0); } if (raf) { cancelAnimationFrame(raf); draw(); } read(); const f = [+fit[0].toFixed(2), +fit[1].toFixed(2), +fit[2].toFixed(3)]; end({ shape: s.shape, rim: s.rim || undefined, ew: s.ew === 1 ? undefined : s.ew, tone: s.tone || undefined, ar: +(W.fixed(s.shape) ? s.r : W.arFor(s.shape, s.rim, s.r, s.ew)).toFixed(4), turn: turnOf(), fit: f[0] === 50 && f[1] === 50 && f[2] === 1 ? undefined : f }); }
            };
        });
    }
    const close = () => { if (!now) return false; now(); return true; };
    return { open, close, isOpen: () => !!now };
};
