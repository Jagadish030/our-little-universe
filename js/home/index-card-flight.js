/* ─── How a card leaves its wall and goes back ───
   The card on the wall and the open one are the same thing at two sizes.
   So one card moves between them: its paper and its picture change shape
   together, always as one piece, and only the small writing fades.
   k is how open the card is: 0 on the wall, 1 fully open. A flight can
   start from any k, so closing halfway simply turns the card around. */
window.OluFlight = (() => {
    'use strict';
    const N = 48, num = parseFloat, mix = (a, b, k) => a + (b - a) * k, step = (k, a, b) => Math.max(0, Math.min(1, (k - a) / (b - a)));
    /* a spring that never overshoots: leaves gently, arrives softly */
    const W = 7.6, tail = 1 - (1 + W) * Math.exp(-W), ease = (t) => (1 - (1 + W * t) * Math.exp(-W * t)) / tail;
    const mid = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
    function size(el) { const s = getComputedStyle(el), w = num(s.width), h = num(s.height); if (!(w > 0) || s.boxSizing !== 'border-box') return [el.offsetWidth, el.offsetHeight]; return [w, h]; }
    function turnOf(el) {
        let a = 0; for (let n = el; n && n !== document.body; n = n.parentElement) { const s = getComputedStyle(n), m = s.transform && s.transform !== 'none' ? new DOMMatrixReadOnly(s.transform) : null; if (m && m.is2D) a += Math.atan2(m.b, m.a) * 180 / Math.PI; a += num(s.rotate) || 0; }
        return a;
    }
    const natural = (m) => (m ? [m.naturalWidth || m.videoWidth || 0, m.naturalHeight || m.videoHeight || 0] : [0, 0]);
    /* where the whole picture lies, also when its window shows only part of it */
    function whole(m) {
        const [w, h] = [m.offsetWidth, m.offsetHeight], [nw, nh] = natural(m); if (!nw || !nh) return { w, h, x: 0, y: 0 }; const s = getComputedStyle(m); if (s.objectFit !== 'cover' && s.objectFit !== 'contain') return { w, h, x: 0, y: 0 };
        const k = Math[s.objectFit === 'cover' ? 'max' : 'min'](w / nw, h / nh), at = s.objectPosition.split(' ').map((v) => num(v) / 100), off = (room, q) => room * ((Number.isFinite(q) ? q : .5) - .5); return { w: nw * k, h: nh * k, x: off(w - nw * k, at[0]), y: off(h - nh * k, at[1]) };
    }
    /* everything about a card, measured from its middle as if it hung straight */
    function measure(face, media, win, pin) {
        const a = turnOf(face), r = -a * Math.PI / 180, c = mid(face), [w, h] = size(face), rel = (n) => { const [x, y] = mid(n), dx = x - c[0], dy = y - c[1]; return [dx * Math.cos(r) - dy * Math.sin(r), dx * Math.sin(r) + dy * Math.cos(r)]; }, g = { a, x: c[0], y: c[1], w, h, rel };
        if (media && win) { const [x, y] = rel(win), [mx, my] = rel(media), p = whole(media); g.win = { x, y, w: win.offsetWidth, h: win.offsetHeight }; g.pic = { x: mx + p.x, y: my + p.y, w: p.w, h: p.h }; }
        if (pin && pin.offsetWidth) { const [x, y] = rel(pin); g.pin = { x, y, w: pin.offsetWidth, h: pin.offsetHeight, a: turnOf(pin) - a }; }
        return g;
    }
    const LOOK = ['backgroundColor', 'backgroundImage', 'backgroundSize', 'backgroundPosition', 'backgroundRepeat', 'boxShadow', 'borderRadius', 'filter', 'clipPath', 'opacity'];
    const box = (w, h, cls) => { const e = document.createElement('div'); if (cls) e.className = cls; e.style.cssText = `position:absolute;left:${-w / 2}px;top:${-h / 2}px;width:${w}px;height:${h}px`; return e; };
    function sheet(el, w, h) { const e = box(w, h), s = getComputedStyle(el); LOOK.forEach((k) => { e.style[k] = s[k]; }); return e; }
    function tack(el, g) { const e = sheet(el, g.w, g.h); if (el.firstElementChild) e.append(el.firstElementChild.cloneNode(true)); return e; }
    /* the same picture, ready to be drawn at once */
    function shot(media, w, h) {
        let e; if (media.tagName === 'VIDEO') { e = document.createElement('canvas'); try { e.width = media.videoWidth; e.height = media.videoHeight; e.getContext('2d').drawImage(media, 0, 0); } catch { /* an empty frame then */ } } else { e = new Image(); e.decoding = 'sync'; e.src = media.currentSrc || media.src; }
        e.style.cssText = `position:absolute;left:0;top:0;width:${w}px;height:${h}px;max-width:none;max-height:none`; return e;
    }
    const bare = (e) => { e.style.setProperty('background', 'none', 'important'); e.style.setProperty('box-shadow', 'none', 'important'); e.style.setProperty('border-color', 'transparent', 'important'); };

    /* o: { wall: { el, face, media, win, pin }, open: { print, box, media, pin, rear }, from, to, turned, z } */
    function fly(o) {
        const { wall, open } = o, A = measure(wall.face, wall.media, wall.win, wall.pin), B = measure(open.box, open.media, open.media, open.pin); if (!A.w || !B.w) return null;
        const sky = document.createElement('div'), mover = box(0, 0), flip = box(0, 0), front = box(0, 0), tracks = [], ms = o.to ? 560 : 540, ks = Array.from({ length: N + 1 }, (_, i) => mix(o.from, o.to, ease(i / N)));
        sky.className = 'oc-fly'; sky.style.zIndex = o.z; sky.setAttribute('aria-hidden', 'true'); sky.append(mover); mover.append(flip); flip.append(front);
        const track = (el, f) => { el.style.willChange = 'transform, opacity'; tracks.push([el, ks.map((k, i) => f(k, i / N))]); }, at = (k, n, p) => mix(A[n][p], B[n][p], k), W = (k) => mix(A.w, B.w, k), H = (k) => mix(A.h, B.h, k);
        track(mover, (k) => ({ transform: `translate(${mix(A.x, B.x, k)}px,${mix(A.y, B.y, k) - 4 * k * (1 - k) * 12}px) rotate(${mix(A.a, 0, k)}deg)` }));
        /* the paper: both looks lie exactly on each other */
        const pB = sheet(open.box, B.w, B.h), pA = sheet(wall.face, A.w, A.h); front.append(pB, pA); track(pB, (k) => ({ transform: `scale(${W(k) / B.w},${H(k) / B.h})`, opacity: step(k, 0, .3) })); track(pA, (k) => ({ transform: `scale(${W(k) / A.w},${H(k) / A.h})`, opacity: 1 - step(k, .3, .85) }));
        /* the writing on the open card goes first and stays inside the paper */
        const inkBox = box(B.w, B.h), ink = open.box.cloneNode(true); inkBox.style.overflow = 'hidden'; bare(ink); ink.style.position = 'absolute'; ink.style.inset = '0'; ink.style.width = B.w + 'px'; ink.style.height = B.h + 'px'; ink.style.maxHeight = 'none'; ink.style.margin = '0'; ink.style.overflow = 'hidden'; ink.style.transformOrigin = '50% 0'; ink.querySelectorAll('img, video').forEach((m, i) => { const s = open.box.querySelectorAll('img, video')[i], e = document.createElement('div'); e.style.cssText = `width:${s.offsetWidth}px;height:${s.offsetHeight}px`; if (s === open.media) m.replaceWith(e); }); ink.querySelectorAll(':scope > div').forEach((d) => { if (open.media) bare(d); }); inkBox.append(ink); front.append(inkBox);
        track(inkBox, (k) => ({ transform: `scale(${W(k) / B.w},${H(k) / B.h})`, opacity: step(k, .62, .97) })); track(ink, (k) => ({ transform: `scale(1,${(W(k) / B.w) / (H(k) / B.h)})` }));
        /* the picture in its window */
        if (A.win && B.win) {
            const src = natural(open.media)[0] ? open.media : wall.media, w = box(B.win.w, B.win.h), pic = shot(src, B.pic.w, B.pic.h), bg = getComputedStyle(wall.win).backgroundColor; w.style.overflow = 'hidden'; w.style.backgroundColor = bg; pic.style.left = (B.win.w - B.pic.w) / 2 + 'px'; pic.style.top = (B.win.h - B.pic.h) / 2 + 'px'; const f = getComputedStyle(wall.face).filter; if (f && f !== 'none') w.style.filter = f; w.append(pic); front.append(w);
            track(w, (k) => ({ transform: `translate(${at(k, 'win', 'x')}px,${at(k, 'win', 'y')}px) scale(${at(k, 'win', 'w') / B.win.w},${at(k, 'win', 'h') / B.win.h})` }));
            track(pic, (k) => { const sx = at(k, 'win', 'w') / B.win.w, sy = at(k, 'win', 'h') / B.win.h; return { transform: `translate(${(at(k, 'pic', 'x') - at(k, 'win', 'x')) / sx}px,${(at(k, 'pic', 'y') - at(k, 'win', 'y')) / sy}px) scale(${at(k, 'pic', 'w') / B.pic.w / sx},${at(k, 'pic', 'h') / B.pic.h / sy})` }; });
        }
        /* everything written on the wall's card */
        const [ew, eh] = size(wall.el), [rx, ry] = A.rel(wall.el), small = box(ew, eh, 'fly-twin'), twin = wall.el.cloneNode(true), pick = (sel) => twin.querySelector(sel); twin.removeAttribute('data-id'); twin.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id')); twin.style.height = '100%';
        const face2 = pick('.face, .note-face, .doodle-face') || twin, win2 = pick('.photo-frame, .doodle-image-wrap'); bare(face2); if (win2 && A.win && B.win) { bare(win2); win2.classList.remove('is-loading'); win2.querySelectorAll('img, video').forEach((m) => { m.style.setProperty('visibility', 'hidden', 'important'); }); } twin.querySelectorAll('video').forEach((v) => { v.removeAttribute('src'); v.removeAttribute('autoplay'); }); const pin2 = pick('.pin, .push-pin'); if (pin2 && A.pin) pin2.style.setProperty('visibility', 'hidden', 'important');
        small.append(twin); const hem = box(A.w, A.h), inner = box(0, 0); hem.style.clipPath = 'inset(-60px -60px 0)'; inner.style.left = '50%'; inner.style.top = '0'; small.style.top = `${A.h / 2 - eh / 2 + ry}px`; small.style.left = `${rx - ew / 2}px`; inner.append(small); hem.append(inner); front.append(hem);
        track(hem, (k) => ({ transform: `scale(${W(k) / A.w},${H(k) / A.h})`, opacity: 1 - step(k, .03, .3) })); track(inner, (k) => ({ transform: `scale(1,${(W(k) / A.w) / (H(k) / A.h)})` }));
        /* tape or pin */
        if (A.pin && B.pin) {
            const tB = tack(open.pin, B.pin), tA = tack(wall.pin, A.pin), oB = num(tB.style.opacity) || 1, oA = num(tA.style.opacity) || 1, put = (k, g) => `translate(${at(k, 'pin', 'x')}px,${at(k, 'pin', 'y')}px) rotate(${at(k, 'pin', 'a')}deg) scale(${at(k, 'pin', 'w') / g.w},${at(k, 'pin', 'h') / g.h})`; front.append(tB, tA);
            track(tB, (k) => ({ transform: put(k, B.pin), opacity: oB * step(k, .1, .5) })); track(tA, (k) => ({ transform: put(k, A.pin), opacity: oA * (1 - step(k, .4, .8)) }));
        } else if (A.pin || B.pin) { const g = A.pin || B.pin, t = tack(A.pin ? wall.pin : open.pin, g), top = g.y + (A.pin ? A : B).h / 2; front.append(t); track(t, (k) => { const s = W(k) / (A.pin ? A : B).w; return { transform: `translate(${g.x * s}px,${-H(k) / 2 + top * s}px) rotate(${g.a}deg) scale(${s})`, opacity: A.pin ? 1 - step(k, .2, .7) : step(k, .3, .8) }; }); }
        /* closed while its back was showing: it turns over on the way */
        if (o.turned && open.rear) {
            const rear = open.rear.cloneNode(true), rb = box(B.w, B.h); rear.style.position = 'absolute'; rear.style.inset = '0'; rear.style.transform = 'none'; rear.style.backfaceVisibility = 'visible'; rear.querySelectorAll('span').forEach((s) => { s.style.clipPath = 'none'; }); rb.append(rear); flip.append(rb); /* seen from the edge, one side takes over from the other */
            const e = (t) => { const q = step(t, 0, .6); return q * q * (3 - 2 * q); };
            track(rb, (k, t) => ({ transform: `scale(${-W(k) / B.w},${H(k) / B.h})`, opacity: e(t) < .5 ? 1 : 0 })); track(front, (k, t) => ({ opacity: e(t) < .5 ? 0 : 1 })); track(flip, (k, t) => ({ transform: `perspective(1500px) rotateY(${180 * (1 - e(t))}deg)` }));
        }
        document.body.append(sky); ink.scrollTop = open.box.scrollTop;
        const run = tracks.map(([el, f]) => el.animate(f, { duration: ms, easing: 'linear', fill: 'both' }));
        /* opening waits until everything has been drawn once, so the first photo never stutters on its way */
        if (o.to) { run.forEach((r) => r.pause()); let off = false; const go = () => { if (off) return; off = true; run.forEach((r) => r.play()); }; requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(go))); setTimeout(go, 180); }
        /* a page in the background holds its animations, so a clock ends it too */
        const done = Promise.race([Promise.all(run.map((r) => r.finished)), new Promise((r) => setTimeout(r, ms + (o.to ? 450 : 250)))]).catch(() => {});
        return {
            sky, done, k: () => { const t = Math.max(0, Math.min(1, (Number(run[0].currentTime) || 0) / ms)) * N, i = Math.floor(t); return i >= N ? ks[N] : mix(ks[i], ks[i + 1], t - i); },
            /* the real card is back underneath, so the last trace melts into it */
            land() { let went = false; const off = () => { if (went) return; went = true; sky.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 90, fill: 'forwards' }); setTimeout(() => sky.remove(), 100); }; requestAnimationFrame(() => requestAnimationFrame(off)); setTimeout(off, 120); }, drop: () => sky.remove()
        };
    }
    return { fly, natural };
})();
