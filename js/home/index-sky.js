/* ─── Memory Constellation ───
   Every polaroid is a star, joined in the order you pinned them, under
   tonight's moon. Touch a star for a small photo; touch that to open it. */
window.createOluSky = function createOluSky(d) {
    'use strict';
    const { box, cards, photos, waiting, open, haptic } = d;
    const { h, calm } = cards, NS = 'http://www.w3.org/2000/svg';
    let near = null, was = '', pointer = '', sizeT = 0;
    /* the same "random" number for the same star every time */
    const rnd = (seed) => { let n = 2166136261; for (const c of String(seed)) n = Math.imul(n ^ c.charCodeAt(0), 16777619); n ^= n >>> 13; n = Math.imul(n, 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
    const svg = (t, a, ...kids) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); e.append(...kids); return e; };

    /* how much of the moon is lit tonight: 0 new, .5 full, 1 new again */
    const moonAge = (t) => { const p = ((t / 864e5 - 10962.76) / 29.530588853) % 1; return p < 0 ? p + 1 : p; };
    function moon() {
        const p = moonAge(Date.now()), r = 17, k = Math.cos(p * 2 * Math.PI) * r, right = p < .5, name = p < .03 || p > .97 ? 'new moon' : p < .22 ? 'thin moon' : p < .28 ? 'half moon' : p < .47 ? 'growing moon' : p < .53 ? 'full moon' : p < .72 ? 'shrinking moon' : p < .78 ? 'half moon' : 'thin moon';
        const lit = `M0 ${-r}A${r} ${r} 0 0 ${right ? 1 : 0} 0 ${r}A${Math.abs(k)} ${r} 0 0 ${(k > 0) === right ? 0 : 1} 0 ${-r}Z`;
        return svg('svg', { class: 'sky-moon', viewBox: '-26 -26 52 52', role: 'img', 'aria-label': `Tonight: ${name}` }, svg('circle', { r, class: 'sky-moon-dark' }), svg('path', { d: lit, class: 'sky-moon-lit' }));
    }

    /* the far, small stars: one picture, drawn once */
    function dust(w, hh) {
        const c = document.createElement('canvas'), k = Math.min(2, devicePixelRatio || 1); c.width = w * k; c.height = hh * k; c.className = 'sky-dust'; const x = c.getContext('2d'); x.scale(k, k);
        for (let i = 0; i < Math.round(w * hh / 1500); i++) { const a = rnd('x' + i), b = rnd('y' + i), s = rnd('s' + i); x.globalAlpha = .18 + s * s * .6; x.fillStyle = s > .8 ? '#ffe9c4' : '#dfe9f5'; x.beginPath(); x.arc(a * w, b * hh * .94, .4 + s * .9, 0, 7); x.fill(); } return c;
    }

    /* a gentle winding road from the first memory to the newest */
    function places(list, w) {
        const per = Math.max(3, Math.min(8, Math.floor((w - 40) / 92))), rows = Math.ceil(list.length / per), top = 128, rowH = Math.max(104, Math.min(150, (380 - top) / rows)), gap = (w - 72) / (per - 1), l = list.map((p, i) => { const row = Math.floor(i / per), c = i % per, col = row % 2 ? per - 1 - c : c; return { x: 36 + col * gap + (rnd(p.id + 'x') - .5) * gap * .38, y: top + row * rowH + (rnd(p.id + 'y') - .5) * Math.min(58, rowH * .56), turn: col === (row % 2 ? 0 : per - 1) && i < list.length - 1 }; });
        return { l, height: Math.max(380, top + (rows - 1) * rowH + 96) };
    }

    const when = (p) => new Date(p.created_at || Date.now());
    function draw(again) {
        const list = photos().slice().sort((a, b) => when(a) - when(b)), w = box.clientWidth; if (!w) return; const key = w + '|' + list.map((p) => [p.id, p.favorite, waiting(p)].join()).join(); if (again && key === was) return; const fresh = !again || !was; was = key; shut(); box.replaceChildren();
        if (!list.length) { box.style.height = '380px'; box.append(dust(w, 380), moon(), h('p', { class: 'constellation-empty', text: 'Pin a memory and your first star comes out.' })); return; }
        const { l, height } = places(list, w); box.style.height = height + 'px'; const lines = svg('svg', { class: 'sky-lines' + (fresh && !calm() ? ' is-drawing' : ''), viewBox: `0 0 ${w} ${height}`, 'aria-hidden': 'true' });
        for (let i = 1; i < l.length; i++) { const a = l[i - 1], b = l[i], d = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / d, uy = (b.y - a.y) / d, L = Math.max(1, d - 24); lines.append(svg('line', { x1: a.x + ux * 12, y1: a.y + uy * 12, x2: b.x - ux * 12, y2: b.y - uy * 12, style: `--l:${L.toFixed(0)};--i:${i}` })); }
        const stars = h('div', { class: 'sky-stars', role: 'list', 'aria-label': 'Your memories, the oldest first' }); let month = '';
        list.forEach((p, i) => {
            const d = when(p), m = d.toLocaleDateString(undefined, { month: 'short', year: 'numeric' }), locked = waiting(p), s = 7 + rnd(p.id + 's') * 5 + (p.favorite ? 4 : 0), label = locked ? 'A star that is still waiting' : `${p.caption || 'A memory'}, ${p.date || ''}`;
            const b = h('button', { type: 'button', class: 'sky-star' + (p.favorite ? ' is-fav' : '') + (locked ? ' is-waiting' : ''), style: `left:${l[i].x}px;top:${l[i].y}px;--s:${s.toFixed(1)}px;--i:${i};--d:${(rnd(p.id + 'd') * 5).toFixed(2)}s`, 'aria-label': label }, h('i'));
            b.addEventListener('pointerdown', (e) => { pointer = e.pointerType; }); b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') peek(p, b, l[i]); });
            b.addEventListener('focus', () => { if (pointer !== 'touch' && b.matches(':focus-visible')) peek(p, b, l[i]); });
            b.addEventListener('click', (e) => { const here = near && near.p === p; if (e.detail === 0 || (here && pointer !== 'touch') || (here && near.ready)) { go(p); return; } haptic(8); peek(p, b, l[i]); });
            const item = h('div', { role: 'listitem' }, b); if (m !== month) { month = m; item.append(h('span', { class: 'sky-month', style: `left:${Math.max(34, Math.min(w - 34, l[i].x))}px;top:${l[i].y + (l[i].turn ? -34 : 17)}px`, text: m })); } stars.append(item);
        });
        box.append(dust(w, height), moon(), lines, stars); if (fresh && !calm()) box.classList.add('is-new'); setTimeout(() => box.classList.remove('is-new'), 2600);
    }
    function go(p) { if (waiting(p)) return; haptic(10); open(p); }

    /* the small photo beside a star */
    function peek(p, star, at) {
        if (near && near.p === p) return; shut(); const locked = waiting(p), card = h(locked ? 'div' : 'button', { class: 'sky-peek' + (locked ? ' is-waiting' : ''), ...(locked ? {} : { type: 'button', tabindex: -1, 'aria-label': 'Open this memory' }) }, locked ? null : h('img', { src: p.src, alt: '' }), h('b', { text: locked ? 'Still waiting for its day' : (p.caption || 'A memory') }), locked ? null : h('span', { text: p.date || '' }));
        if (!locked) card.addEventListener('click', () => go(p)); box.append(card); star.classList.add('on'); const w = card.offsetWidth, hh = card.offsetHeight, below = at.y - hh - 20 < 6, left = Math.max(8, Math.min(box.clientWidth - w - 8, at.x - w / 2));
        card.style.left = left + 'px'; card.style.top = (below ? at.y + 20 : at.y - hh - 20) + 'px'; card.style.transformOrigin = `${at.x - left}px ${below ? 0 : hh}px`; const mine = near = { p, star, card, ready: false }; setTimeout(() => { mine.ready = true; }, 250);
        if (!calm()) card.animate([{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1.15)' });
    }
    function shut() { if (!near) return; near.card.remove(); near.star.classList.remove('on'); near = null; }
    box.addEventListener('click', (e) => { if (near && !e.target.closest('.sky-star, .sky-peek')) shut(); }); box.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') shut(); });
    addEventListener('resize', () => { clearTimeout(sizeT); sizeT = setTimeout(() => { if (box.offsetParent) draw(true); }, 160); });
    return { draw: () => draw(false), sync: () => { if (box.offsetParent) draw(true); } };
};
