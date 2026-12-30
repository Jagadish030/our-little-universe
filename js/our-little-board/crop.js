/* ─── Our Little Board: cropping a photo, and choosing its shape ───
   The photo itself is never cut. A crop is only which part of it shows, so it
   can be opened again later and changed, or put back as it was. */
OurBoard.createCrop = function createCrop(d) {
    'use strict';
    const P = OurBoard, W = P.pieces, { el, clamp, haptic } = P, box = d.box, MOST = 8; let now = null;
    const RATIOS = [['orig', 'Original'], ['free', 'Free'], ['1', 'Square'], ['1.25', '4 : 5'], ['1.3333', '3 : 4'], ['1.7778', '9 : 16'], ['0.75', '4 : 3'], ['0.5625', '16 : 9']];
    const row = (cls, l) => { const r = el('div', cls); r.append(...l); return r; }, btn = (cls, label, on, run) => { const b = el('button', cls + (on ? ' is-on' : '')); b.type = 'button'; b.setAttribute('aria-pressed', String(!!on)); if (label) b.append(document.createTextNode(label)); b.addEventListener('click', run); return b; };

    /* gives the new { shape, rim, tone, ar, fit }, or null when nothing is to change */
    async function open(it, tab, ready) {
        close(); const me = now = () => { me.off = true; now = null; }, src = await d.env.media(it), pic = new Image(); pic.src = src; await pic.decode(); if (me.off) return null; const W0 = pic.naturalWidth, H0 = pic.naturalHeight, R0 = H0 / W0; ready();
        const first = W.geo(it), s = { shape: first.s, rim: it.rim || '', tone: it.tone || '', r: W.fixed(first.s) ? it.ar || R0 : first.r, lock: '' }; let fit = [...(it.fit || [50, 50, 1])], win = { x: 0, y: 0, w: 1, h: 1 }, im = { x: 0, y: 0, s: 1 }, alive = true, raf = 0, fly = 0;
        s.lock = Math.abs(s.r - R0) < .012 ? 'orig' : 'free';
        box.innerHTML = `<div class="pw-crop-in"><header><button type="button" class="pw-btn" data-c="no">Cancel</button><button type="button" class="pw-btn" data-c="reset">${P.icon('undo')}<span>Start again</span></button><button type="button" class="pw-btn is-main" data-c="ok">Done</button></header>
            <div class="pw-crop-area" tabindex="0" role="group" aria-label="The photo. Drag to move it, scroll or pinch to zoom. The arrow keys and plus and minus work too"><img class="pw-crop-all" alt="" draggable="false"><div class="pw-crop-piece"></div><div class="pw-crop-win"><i></i><i></i><i></i><i></i>${['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((h) => `<b data-h="${h}"></b>`).join('')}</div></div>
            <div class="pw-crop-zoom"><button type="button" class="pw-round" data-c="out" aria-label="Smaller">${P.icon('minus')}</button><input type="range" min="0" max="1000" step="1" aria-label="Zoom the photo"><button type="button" class="pw-round" data-c="in" aria-label="Larger">${P.icon('plus')}</button></div>
            <div class="pw-crop-row"></div><div class="pw-crop-tabs" role="tablist"><button type="button" role="tab" data-t="crop">Crop</button><button type="button" role="tab" data-t="shape">Shape</button><button type="button" role="tab" data-t="style">Style</button></div></div>`; box.hidden = false;
        const $ = (q) => box.querySelector(q), area = $('.pw-crop-area'), all = $('.pw-crop-all'), holder = $('.pw-crop-piece'), frame = $('.pw-crop-win'), range = $('input'), opts = $('.pw-crop-row'); all.src = src; all.style.width = W0 + 'px'; all.style.height = H0 + 'px'; area.focus({ preventScroll: true, focusVisible: false });
        const like = (more) => { const { cap, re, hold, lock, fit: f, ...o } = it; return { ...o, x: 0, y: 0, r: 0, shape: s.shape, rim: s.rim, tone: s.tone, ar: W.fixed(s.shape) ? s.r : W.arFor(s.shape, s.rim, s.r), fit, ...(s.shape === 'polaroid' && cap ? { cap } : {}), ...more }; };
        const shown = like({ w: 200 }), node = W.build(shown, d.env); node.classList.add('is-here'); holder.append(node);

        /* the picture under its window, always filling it */
        const least = (w = win) => Math.max(w.w / W0, w.h / H0), zoomNow = () => im.s / least();
        const hem = () => { im.s = clamp(im.s, least(), least() * MOST); im.x = clamp(im.x, win.x + win.w - W0 * im.s, win.x); im.y = clamp(im.y, win.y + win.h - H0 * im.s, win.y); };
        const read = () => { const f = (a, w, n) => { const q = n * im.s - w; return q < .5 ? 50 : clamp(a / q * 100, 0, 100); }; fit = [f(win.x - im.x, win.w, W0), f(win.y - im.y, win.h, H0), zoomNow()]; };
        /* where the window lies when it is at rest, and the picture under it */
        function rest() {
            const a = area.getBoundingClientRect(), p = a.height < 240 ? 8 : a.width < 600 ? 18 : 30, g = W.geo(like({ w: 1 })), w = Math.min(a.width - p * 2, (a.height - p * 2) / g.all), x = (a.width - w) / 2 + w * g.L, y = (a.height - w * g.all) / 2 + w * g.T, q = { x, y, w: w * g.inner, h: w * g.hIn }, k = least(q) * clamp(fit[2], 1, MOST); return [q, { s: k, x: q.x + fit[0] / 100 * (q.w - W0 * k), y: q.y + fit[1] / 100 * (q.h - H0 * k) }];
        }
        function draw() {
            raf = 0; if (!alive) return; read(); const g = W.geo(like({ w: 1, ar: W.fixed(s.shape) ? s.r : W.arFor(s.shape, s.rim, win.h / win.w) })), w = win.w / g.inner; Object.assign(shown, like({ w, ar: W.fixed(s.shape) ? s.r : W.arFor(s.shape, s.rim, win.h / win.w) }), { x: win.x - w * g.L + w / 2, y: win.y - w * g.T + w * g.all / 2 }); if (!shown.cap) delete shown.cap; W.paint(node, shown, d.env);
            all.style.transform = `translate(${im.x}px,${im.y}px) scale(${im.s})`; frame.style.transform = `translate(${win.x}px,${win.y}px)`; frame.style.width = win.w + 'px'; frame.style.height = win.h + 'px'; const v = Math.round(Math.log(fit[2]) / Math.log(MOST) * 1000); if (+range.value !== v) range.value = v; range.style.setProperty('--v', v / 10 + '%');
        }
        const later = () => { if (!raf) raf = requestAnimationFrame(draw); };
        function settle(ms = 240) {
            cancelAnimationFrame(fly); const [w1, i1] = rest(), w0 = { ...win }, i0 = { ...im }; if (ms <= 0 || P.calm()) { win = w1; im = i1; draw(); return; }
            const t0 = performance.now(), mix = (a, z, e) => { const o = {}; for (const k in z) o[k] = a[k] + (z[k] - a[k]) * e; return o; }, run = (n) => { if (!alive) return; const t = clamp((n - t0) / ms, 0, 1), e = 1 - (1 - t) ** 3; win = mix(w0, w1, e); im = mix(i0, i1, e); hem(); if (t >= 1) { win = w1; im = i1; } draw(); if (t < 1) fly = requestAnimationFrame(run); }; fly = requestAnimationFrame(run);
        }
        /* a new window, the same middle of the picture and the same closeness */
        function reframe(z) { const cx = (win.x + win.w / 2 - im.x) / (W0 * im.s), cy = (win.y + win.h / 2 - im.y) / (H0 * im.s), k = z || fit[2]; const [q] = rest(), c = least(q) * clamp(k, 1, MOST), f = (m, n, w) => { const spare = n * c - w; return spare < .5 ? 50 : clamp((m * n * c - w / 2) / spare, 0, 1) * 100; }; fit = [f(cx, W0, q.w), f(cy, H0, q.h), clamp(k, 1, MOST)]; settle(0); }
        const still = () => { cancelAnimationFrame(fly); };
        function zoomTo(z, px = win.x + win.w / 2, py = win.y + win.h / 2) { still(); const n = least() * clamp(z, 1, MOST), k = n / im.s; im = { s: n, x: px - (px - im.x) * k, y: py - (py - im.y) * k }; hem(); later(); }

        /* ── hands ── */
        const touch = new Map(); let g = null; const pt = (e) => { const r = area.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }, pair = () => { const [a, b] = [...touch.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)) }; };
        const begin = () => { const l = [...touch.values()]; g = l.length > 1 ? { two: pair(), im: { ...im } } : l.length ? { p: l[0], im: { ...im } } : null; frame.classList.toggle('is-moving', !!g); };
        area.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); area.focus({ preventScroll: true, focusVisible: false }); still(); try { area.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } const h = e.target.dataset.h; touch.set(e.pointerId, pt(e)); if (h && touch.size === 1) { g = { h, id: e.pointerId, p: pt(e), win: { ...win } }; frame.classList.add('is-moving'); return; } if (g && g.h) return; begin(); });
        area.addEventListener('pointermove', (e) => {
            if (!touch.has(e.pointerId) || !g) return; const p = pt(e); touch.set(e.pointerId, p); if (g.h) { if (e.pointerId === g.id) pull(p); return; }
            if (g.two) { const m = pair(), s1 = clamp(g.im.s * m.d / g.two.d, least(), least() * MOST), k = s1 / g.im.s; im = { s: s1, x: m.x - (g.two.x - g.im.x) * k, y: m.y - (g.two.y - g.im.y) * k }; } else { im.x = g.im.x + p.x - g.p.x; im.y = g.im.y + p.y - g.p.y; } hem(); later();
        });
        const up = (e) => { if (!touch.delete(e.pointerId)) return; if (g && g.h) { if (e.pointerId !== g.id) return; g = null; touch.clear(); frame.classList.remove('is-moving'); s.r = win.h / win.w; read(); if (s.lock === 'orig' && Math.abs(s.r - R0) > .012) s.lock = 'free'; settle(); return; } begin(); if (!g) read(); }; area.addEventListener('pointerup', up); area.addEventListener('pointercancel', up);
        /* a corner or a side is pulled: the window changes, the picture stays */
        function pull(p) {
            const a = g.win, h = g.h, L0 = im.x, T0 = im.y, R1 = im.x + W0 * im.s, B1 = im.y + H0 * im.s, dx = p.x - g.p.x, dy = p.y - g.p.y, min = 56; let l = a.x, t = a.y, r = a.x + a.w, b = a.y + a.h;
            if (/w/.test(h)) l = clamp(l + dx, L0, r - min); if (/e/.test(h)) r = clamp(r + dx, l + min, R1); if (/n/.test(h)) t = clamp(t + dy, T0, b - min); if (/s/.test(h)) b = clamp(b + dy, t + min, B1);
            if (s.lock !== 'free' && h.length === 2) { const k = s.r, room = Math.min(/w/.test(h) ? a.x + a.w - L0 : R1 - a.x, (/n/.test(h) ? a.y + a.h - T0 : B1 - a.y) / k), w = clamp(Math.max(r - l, (b - t) / k), Math.max(min, min / k), room); if (/w/.test(h)) l = r - w; else r = l + w; if (/n/.test(h)) t = b - w * k; else b = t + w * k; }
            const q = { x: l, y: t, w: r - l, h: b - t }; if (im.s / least(q) > MOST) return; win = q; later();
        }
        let wheelT = 0; box.onwheel = (e) => { if (e.target.closest('.pw-crop-row')) { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { const o = e.target.closest('.pw-crop-row > *'); if (o && o.scrollWidth > o.clientWidth) { e.preventDefault(); o.scrollLeft += e.deltaY * (e.deltaMode ? 30 : 1); } } return; } e.preventDefault(); const u = e.deltaMode ? 30 : 1, on = e.target.closest('.pw-crop-area'), p = on ? pt(e) : {}; zoomTo(zoomNow() * Math.exp(-clamp(e.deltaY * u, -120, 120) * (e.ctrlKey ? .009 : .0018)), p.x, p.y); frame.classList.add('is-moving'); clearTimeout(wheelT); wheelT = setTimeout(() => { if (!g) frame.classList.remove('is-moving'); }, 350); };
        range.addEventListener('input', () => zoomTo(MOST ** (range.value / 1000)));
        area.addEventListener('keydown', (e) => { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], q = e.shiftKey ? 30 : 8; if (m) { e.preventDefault(); still(); im.x += m[0] * q; im.y += m[1] * q; hem(); later(); } else if (e.key === '+' || e.key === '=') zoomTo(zoomNow() * 1.15); else if (e.key === '-') zoomTo(zoomNow() / 1.15); });

        /* ── what can be chosen ── */
        const thumb = (more, w) => { const o = like({ ...more, w, id: it.id + 't' }); delete o.cap; o.ar = W.fixed(o.shape) ? s.r : W.arFor(o.shape, o.rim, s.r); const q = W.geo(o); if (q.all > 1.1) o.w = w * 1.1 / q.all; o.x = 0; o.y = 0; const n = W.build(o, d.env); n.classList.add('is-here'); const h = el('span', 'pw-crop-th'); h.append(n); return h; };
        function choose(o, z) { Object.assign(s, o); reframe(z); options(true); haptic(6); }
        function options(same) {
            const keep = same && opts.firstChild ? opts.firstChild.scrollLeft : 0; box.dataset.tab = tab; const f = !!W.fixed(s.shape); frame.classList.toggle('is-fixed', f || tab !== 'crop'); frame.classList.toggle('is-locked', s.lock !== 'free'); box.querySelectorAll('[data-t]').forEach((t) => { const on = t.dataset.t === tab; t.classList.toggle('is-on', on); t.setAttribute('aria-selected', String(on)); });
            if (tab === 'crop') opts.replaceChildren(f ? el('p', 'pw-crop-say', `${W.SHAPES[s.shape][0]} keeps its own form. Drag and zoom the photo until it fits.`) : row('pw-crop-chips', RATIOS.map(([k, n]) => btn('', n, s.lock === k, () => (k === 'free' ? choose({ lock: 'free' }) : choose({ lock: k, r: k === 'orig' ? R0 : +k }, k === 'orig' ? 1 : 0))))));
            if (tab === 'shape') opts.replaceChildren(row('pw-crop-list', Object.entries(W.SHAPES).filter(([k]) => k !== 'cut').map(([k, v]) => { const b = btn('', '', s.shape === k, () => choose({ shape: k })); b.append(thumb({ shape: k }, 58), Object.assign(el('em'), { textContent: v[0] })); return b; })));
            if (tab === 'style') { const none = s.shape === 'plain' || s.shape === 'film', tones = row('pw-crop-list is-tones', Object.entries(W.TONES).map(([k, [n, css]]) => { const b = btn('', '', s.tone === k, () => { s.tone = k; draw(); options(true); }), i = new Image(); i.src = src; i.alt = ''; i.style.filter = css; b.append(i, Object.assign(el('em'), { textContent: n })); return b; })); const rims = none ? el('p', 'pw-crop-say', s.shape === 'film' ? 'Film has its own edge.' : 'Choose a shape with an edge to colour it.') : row('pw-crop-list is-rims', Object.entries(W.RIMS).filter(([k]) => k !== 'none' || s.shape !== 'polaroid').map(([k, [n, css, c]]) => { const b = btn('', '', s.rim === k, () => choose({ rim: k })), i = el('i', k === 'none' ? 'is-none' : ''); i.style.background = c || css; b.append(i, Object.assign(el('em'), { textContent: n })); return b; }).concat((() => { const own = P.isHex(s.rim), b = btn('', '', own, () => d.colour.pick({ title: 'Colour of the edge', value: own ? s.rim : '#c69d70', onInput: (c) => { if (!alive) return; s.rim = c; reframe(); }, onDone: () => { if (alive) options(true); } })), i = el('i', 'is-any'); if (own) i.style.setProperty('--c', s.rim); b.append(i, Object.assign(el('em'), { textContent: 'Any' })); return b; })())); const w = el('div', 'pw-crop-two'); w.append(rims, tones); const old = [...opts.querySelectorAll('.pw-crop-list')].map((x) => x.scrollLeft); opts.replaceChildren(w); if (same) [...opts.querySelectorAll('.pw-crop-list')].forEach((x, i) => { x.scrollLeft = old[i + (none && old.length > 1 ? 1 : 0)] || 0; }); }
            else if (same && opts.firstChild) opts.firstChild.scrollLeft = keep; else { const on = opts.querySelector('.is-on'), l = opts.firstChild; if (on && l.scrollWidth > l.clientWidth) l.scrollLeft = on.offsetLeft - l.clientWidth / 2 + on.offsetWidth / 2; }
        }
        options(); settle(0); const sized = () => settle(0); addEventListener('resize', sized);
        return new Promise((yes) => {
            const end = (v) => { if (!alive) return; alive = false; now = null; still(); cancelAnimationFrame(raf); removeEventListener('resize', sized); box.onclick = box.onwheel = null; box.hidden = true; box.replaceChildren(); yes(v); }; now = () => end(null);
            box.onclick = (e) => {
                const t = e.target.closest('[data-t]'), b = e.target.closest('[data-c]'); if (t && t.dataset.t !== tab) { tab = t.dataset.t; read(); options(); settle(0); return; } if (!b) return; const c = b.dataset.c; if (c === 'no') end(null); if (c === 'in') zoomTo(zoomNow() * 1.2); if (c === 'out') zoomTo(zoomNow() / 1.2);
                if (c === 'reset') { Object.assign(s, { shape: s.shape, rim: '', tone: '', r: R0, lock: 'orig' }); fit = [50, 50, 1]; options(true); settle(); haptic(6); }
                if (c === 'ok') { if (raf) { cancelAnimationFrame(raf); draw(); } read(); const f = [+fit[0].toFixed(2), +fit[1].toFixed(2), +fit[2].toFixed(3)]; end({ shape: s.shape, rim: s.rim || undefined, tone: s.tone || undefined, ar: +(W.fixed(s.shape) ? s.r : W.arFor(s.shape, s.rim, s.r)).toFixed(4), fit: f[0] === 50 && f[1] === 50 && f[2] === 1 ? undefined : f }); }
            };
        });
    }
    const close = () => { if (!now) return false; now(); return true; };
    return { open, close, isOpen: () => !!now };
};
