/* ─── Our Little Board: the board you touch ───
   One board on the wall: moving and zooming around it, picking pieces up,
   the corner dot, two fingers, drawing, thread, undo and redo.
   d: { root, stage, me, store, on… } from app.js */
OurBoard.createBoard = function createBoard(d) {
    'use strict';
    const P = OurBoard, W = P.pieces, { el, clamp, haptic } = P, stage = d.stage;
    const world = el('div', 'pw-world', '<div class="pw-frame"><i></i><i></i><i></i><i></i></div><div class="pw-face"></div><div class="pw-dim"></div><div class="pw-trim" aria-hidden="true"></div><div class="pw-pieces"></div>'), layer = world.lastChild, face = world.children[1], trimBox = world.children[3], T = P.trim, S = P.shapes, ring = el('div', 'pw-ring', `<button type="button" class="pw-dot" aria-label="Drag to resize and turn. Arrow keys work too">${P.icon('turn')}</button>`), dot = ring.firstChild;
    const ink = W.sv('svg', { class: 'pw-ink' }), ties = W.sv('svg', { class: 'pw-ties' }); stage.append(world); d.root.append(ring, W.pen.store); ring.hidden = true;
    let b = null, nodes = new Map(), cam = { x: 0, y: 0, s: 1 }, fitS = 1, sel = null, mode = '', past = [], next = [], group = null, still = false, threadFrom = null, editing = null;
    const none = new Map(), items = () => (b ? b.items : none), look = () => P.LOOKS[(b && b.look) || 'cork'] || P.LOOKS.cork, alive = (it) => it && !it.del;
    /* the board's own frame, lights and garlands are one quiet piece called `dress` */
    const trim = () => { const it = items().get('dress'); return alive(it) ? it : null; };
    const env = { look, news: (k) => d.store.news(k), media: (it) => d.store.media(it), snap: (k) => d.store.snapOf(k), snapUrl: (p) => d.store.snapUrl(p), mmss: (s) => (window.oluVoice ? window.oluVoice.mmss(s) : '') };
    const hang = { oak: 34, walnut: 34, steel: 20, hem: 12, card: 10, brass: 16, snow: 14 };

    /* ══ the camera ══ */
    const area = (k) => { const r = d.root.getBoundingClientRect(), i = d.insets(k); return { w: r.width, h: r.height, l: i.l, t: i.t, iw: r.width - i.l - i.r, ih: r.height - i.t - i.b, left: r.left, top: r.top }; };
    const edge = () => { const F = T.frameOf(trim()); return F ? F.e : T.wide(trim(), hang[look().edge] || 0); };
    /* while you write the keyboard covers a part, but the board keeps its size */
    let held = 0, thawT = 0; const thaw = () => { clearTimeout(thawT); thawT = setTimeout(() => { if (editing || !held) return; held = 0; resize(); }, 700); };
    function fitCam() { const a = area(); if (held) a.ih += held - a.h; const e = edge(), [w, h] = [b.w + e * 2, b.h + e * 2], s = Math.min(a.iw / w, a.ih / h); return { s, x: a.l + (a.iw - b.w * s) / 2, y: a.t + (a.ih - b.h * s) / 2 }; }
    const most = () => Math.max(fitS * 5, 2.6), isFit = () => Math.abs(cam.s - fitS) < fitS * .02;
    let quiet = 0; function rest() { if (d.root.classList.contains('is-moving')) { quiet = setTimeout(rest, 180); return; } world._live = false; world.style.willChange = ''; grain(); near(); }
    /* a thin line is caught as easily from far away as from close by */
    let nearAt = 0; const near = () => { if (Math.abs(cam.s - nearAt) < nearAt * .06) return; nearAt = cam.s; layer.style.setProperty('--near', (20 / cam.s).toFixed(1) + 'px'); };
    function put() {
        world.style.transform = `translate(${cam.x}px,${cam.y}px) scale(${cam.s})`; ringAt(); if (mode === 'thread') world.style.setProperty('--z', cam.s.toFixed(4)); d.onCam(cam, isFit());
        if (!world._live) { world._live = true; world.style.willChange = 'transform'; } clearTimeout(quiet); quiet = setTimeout(rest, 180);       // sharp again once it rests
    }
    function hem(c) { const a = area(), p = .5, w = b.w * c.s, h = b.h * c.s, f = fitCam(); if (c.s <= f.s * 1.001) return f; const k = (v, size, from, room) => (size <= room ? from + (room - size) / 2 + clamp(v - (from + (room - size) / 2), -room * .12, room * .12) : clamp(v, from + room * (1 - p * .75) - size, from + room * p * .75)); return { s: c.s, x: k(c.x, w, a.l, a.iw), y: k(c.y, h, a.t, a.ih) }; }
    const toWorld = (x, y) => { const a = d.root.getBoundingClientRect(); return [(x - a.left - cam.x) / cam.s, (y - a.top - cam.y) / cam.s]; }, toScreen = (x, y) => [x * cam.s + cam.x, y * cam.s + cam.y];
    let fly = 0, goal = null;
    function glide(to, ms = 420, done) {
        cancelAnimationFrame(fly); goal = null; const a = { ...cam }, t0 = performance.now(); if (P.calm() || ms <= 0) { cam = { ...to }; put(); if (done) done(); return Promise.resolve(); }
        /* zoom evenly and keep the same point steady, so it feels like walking closer */
        goal = to; const la = Math.log(a.s), lz = Math.log(to.s), same = Math.abs(to.s - a.s) < 1e-4, fx = same ? 0 : (to.x - a.x * to.s / a.s) / (1 - to.s / a.s), fy = same ? 0 : (to.y - a.y * to.s / a.s) / (1 - to.s / a.s);
        return new Promise((ok) => { const run = (now) => { const t = clamp((now - t0) / ms, 0, 1), e = 1 - (1 - t) ** 3.2; if (same) cam = { s: a.s, x: a.x + (to.x - a.x) * e, y: a.y + (to.y - a.y) * e }; else { const s = Math.exp(la + (lz - la) * e), k = s / a.s; cam = { s, x: fx + (a.x - fx) * k, y: fy + (a.y - fy) * k }; } if (t >= 1) { cam = { ...to }; goal = null; } put(); if (t < 1) fly = requestAnimationFrame(run); else { if (done) done(); ok(); } }; fly = requestAnimationFrame(run); });
    }
    const zoomAt = (k, sx, sy, soft) => { const s = clamp(cam.s * k, fitS * (soft ? .7 : 1), most()), q = s / cam.s, c = { s, x: sx - (sx - cam.x) * q, y: sy - (sy - cam.y) * q }; cam = soft ? c : hem(c); put(); };
    const fit = (ms = 420) => { fitS = fitCam().s; return glide(fitCam(), ms); };
    function zoomBy(k) { const a = area(), s = clamp(cam.s * k, fitS, most()), q = s / cam.s, x = a.l + a.iw / 2, y = a.t + a.ih / 2; glide(hem({ s, x: x - (x - cam.x) * q, y: y - (y - cam.y) * q }), 240); }
    function camOn(x, y, w, h, share = .82) { const a = area(), s = clamp(Math.min(a.iw * share / w, a.ih * share / h), fitS, most()); return { s, x: a.l + a.iw / 2 - x * s, y: a.t + a.ih / 2 - y * s }; }
    const goTo = (it, ms = 420) => { const n = nodes.get(it.id); if (n) return glide(hem(camOn(it.x, it.y, n.offsetWidth, n.offsetHeight)), ms); return Promise.resolve(); };
    function resize() { if (!b) return; if (editing) { if (Math.abs(area().w - editing.wide) < 2) { seeEdit(); return; } held = 0; editing.free = true; } const was = fitS, flat = isFit(); fitS = fitCam().s; if (flat) { cam = fitCam(); put(); } else { cam = hem({ ...cam, s: clamp(cam.s * fitS / was, fitS, most()) }); put(); } }

    /* ══ the board itself ══ */
    function dress(first) {
        const L = look(), e = edge(), f = world.firstChild, F = T.frameOf(trim()); world.dataset.look = b.look || 'cork'; world.dataset.edge = L.edge; world.style.width = b.w + 'px'; world.style.height = b.h + 'px'; world.style.setProperty('--e', e + 'px'); world.style.setProperty('--dim', L.dim);
        face.style.background = L.base; face._u = ''; if (!first) grain(); f.dataset.edge = F ? (F.kind === 'wood' ? F.id : 'own') : L.edge; world.classList.toggle('has-frame', !!F); world.classList.toggle('no-frame', !!F && !F.e);
        const kind = F ? (F.kind === 'wood' ? F.id : '') : L.edge, own = F && F.e && F.kind !== 'wood' ? T.strips(F) : '', wood = kind === 'oak' || kind === 'walnut' ? `url(${P.DIR + kind}.webp)` : own; [...f.children].forEach((x, i) => { const side = i % 2, len = (side ? b.h : b.w) + e * 2; x.style.width = len + 'px'; x.style.height = e + 'px'; x.style.backgroundImage = wood; x.style.backgroundSize = wood && !own ? `${T.plank(e)}px ${e}px` : ''; x.style.filter = own ? `brightness(${T.LIGHT[i]})` : ''; x.style.clipPath = wood ? `polygon(0 0,100% 0,calc(100% - ${e}px) 100%,${e}px 100%)` : ''; x.style.transform = [`translate(${-e}px,${-e}px)`, `translate(${b.w + e}px,${-e}px) rotate(90deg)`, `translate(${b.w + e}px,${b.h + e}px) rotate(180deg)`, `translate(${-e}px,${b.h + e}px) rotate(-90deg)`][i]; });
        for (const s of [ink, ties]) { s.setAttribute('viewBox', `0 0 ${b.w} ${b.h}`); s.setAttribute('width', b.w); s.setAttribute('height', b.h); } d.root.classList.toggle('is-dark-board', !!L.dark); T.dress(trimBox, b.key, b.w, b.h, trim());
    }
    /* a new frame may be wider than the old one */
    function redress() { if (!b) return; const flat = isFit(); dress(); if (flat && !grab) { fitS = fitCam().s; cam = fitCam(); } put(); }
    /* a fine weave seen from far away turns into stripes, so from there the
       board wears a smaller copy of its tile, halved as often as needed */
    const mips = new Map(), made = new Map();
    function mip(tile, n) { const id = tile + n; if (!mips.has(id)) mips.set(id, (async () => { let im = new Image(); im.src = `${P.DIR + tile}.webp`; await im.decode(); for (let i = 0; i < n; i++) { const c = el('canvas'); c.width = im.width / 2; c.height = im.height / 2; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); im = c; } const blob = await new Promise((ok) => im.toBlob(ok, 'image/webp', .94)); const m = { u: URL.createObjectURL(blob), w: im.width }; made.set(id, m.u); return m; })()); return mips.get(id); }
    const stepOf = (L, s) => clamp(Math.floor(Math.log2((L.px || 1024) / (L.at * s * (devicePixelRatio || 1))) + .15), 0, 4);
    /* everything the board behind `B` is painted with, fetched before it is shown, so nothing changes under a moving board */
    async function warm(B) {
        const L = P.LOOKS[B.look] || P.LOOKS.cork, it = B.items.get('dress'), F = T.frameOf(alive(it) ? it : null), e = F ? F.e : T.wide(alive(it) ? it : null, hang[L.edge] || 0), a = area(B.key), [w, h] = P.When.size(B.key), wood = F ? (F.kind === 'wood' ? F.id : '') : /^(oak|walnut)$/.test(L.edge) ? L.edge : '', l = wood ? [P.pic(`${P.DIR + wood}.webp`)] : [];
        if (L.tile) { const n = L.at ? stepOf(L, Math.min(a.iw / (w + e * 2), a.ih / (h + e * 2))) : 0; l.push(n < 1 ? P.pic(`${P.DIR + L.tile}.webp`).then((im) => im.decode()) : mip(L.tile, n)); } await Promise.allSettled(l);
    }
    async function grain() {
        const L = look(), f = face; if (!b || !L.tile) return; const name = `${P.DIR + L.tile}.webp`, put = (u) => { if (look() !== L || f._u === u) return; f._u = u; f.style.background = `${L.base} url(${u}) center/${L.at ? L.at + 'px' : 'cover'}`; }; if (!L.at) { put(name); return; }
        const n = stepOf(L, cam.s); if (n < 1) { put(name); return; } if (made.has(L.tile + n)) { put(made.get(L.tile + n)); return; } if (!f._u) put(name); try { const m = await mip(L.tile, n); if (b) put(m.u); } catch (e) { put(name); }
    }
    function patches() { const kids = P.When.inside(b.key); if (!kids.length) return []; const week = b.key[0] === 'm', n = kids.length; return kids.map((k, i) => ({ id: 'p:' + k, k: 'patch', of: k, z: +(1 + i * .01).toFixed(2), t: 0, ...(week ? { w: 300, x: b.w / 2 + (i - (n - 1) / 2) * 334, y: b.h - 196 + (i % 2 ? 10 : -8), r: [-1.6, 1.2, -.8, 1.5, -1.2][i % 5] } : { w: 430, x: b.w / 2 + (i % 4 - 1.5) * 502, y: b.h / 2 + (Math.floor(i / 4) - 1) * 470 + 30, r: [-1.2, .9, -.7, 1.3, 1, -1.1][i % 6] }) })); }
    function show(board) {
        drop(); quit(); past = []; next = []; b = board; [b.w, b.h] = P.When.size(b.key); nodes.clear(); layer.replaceChildren(ties, ink); ties.replaceChildren(); ink.replaceChildren(); dress(true); patches().forEach((p) => { if (!items().has(p.id)) items().set(p.id, { ...p, own: true }); }); [...items().values()].forEach((it) => alive(it) && draw(it)); tieAll(); pile(); cancelAnimationFrame(fly); goal = null; cam = fitCam(); fitS = cam.s; put(); grain(); changed();
    }
    function draw(it) {
        if (it.k === 'dress') return null;
        if (it.k === 'ink') { let e = nodes.get(it.id); if (!e) { e = W.pen.pathOf(it.d); e._it = it; nodes.set(it.id, e); if (W.pen.isFill(it.d)) { const s = e._own = W.sv('svg', { class: 'pw-ink is-pour' }); s.append(e); layer.append(s); return e; } const after = [...ink.children].find((x) => x._it.t > it.t); ink.insertBefore(e, after || null); } return e; }
        if (it.k === 'thread') { let g = nodes.get(it.id); if (!g) { g = W.sv('g', { class: 'pw-tie' }); g._it = it; g.dataset.id = it.id; nodes.set(it.id, g); ties.append(g); } return g; }
        let n = nodes.get(it.id); if (n) { n._it = it; W.paint(n, it, env); return n; } n = W.build(it, env); if (!still) { n.tabIndex = 0; n.setAttribute('role', 'group'); } nodes.set(it.id, n); layer.append(n); return n;
    }
    function tieAll() { items().forEach((it) => { if (it.k === 'thread' && alive(it)) tie(it); }); }
    function tie(it) { const g = nodes.get(it.id) || draw(it), A = items().get(it.a), B = items().get(it.b), ok = alive(A) && alive(B) && nodes.get(it.a) && nodes.get(it.b); g.style.display = ok ? '' : 'none'; if (ok) W.thread(g, it, W.knot(A, nodes.get(it.a)), W.knot(B, nodes.get(it.b))); }
    const tiesOf = (id) => [...items().values()].filter((x) => x.k === 'thread' && alive(x) && (x.a === id || x.b === id));
    const retie = (id) => tiesOf(id).forEach(tie);
    const real = () => [...items().values()].filter((x) => alive(x) && x.k !== 'patch' && x.k !== 'dress'), top = () => Math.floor(Math.max(9, ...[...items().values()].filter((x) => alive(x) && x.z).map((x) => x.z)));

    /* ══ what lies over what ══
       `z` is a height and may be a fraction, so one piece can slip between two
       others without touching them. The page gets whole numbers, in order. */
    const zOf = (x) => (x.z == null ? 1 : x.z);
    const heap = () => [...items().values()].filter((x) => alive(x) && x.x != null && x.k !== 'ink' && x.k !== 'thread' && nodes.get(x.id)).sort((p, q) => zOf(p) - zOf(q) || (p.t || 0) - (q.t || 0) || (p.id < q.id ? -1 : 1));
    /* paint in a drawing has a height too: what is put up later lies on it. The lines themselves are always on top */
    const pile = (l = heap()) => { const set = (s, v) => { if (s.zIndex !== String(v)) s.zIndex = v; }; l.forEach((x, i) => set(nodes.get(x.id).style, i * 2 + 2)); nodes.forEach((n) => { if (n._own) set(n._own.style, l.filter((x) => zOf(x) <= zOf(n._it)).length * 2 + 1); }); };
    /* do two pieces, turned as they are, really cover each other a little? */
    const corners = (it) => { const n = nodes.get(it.id), w = n.offsetWidth / 2 - 3, h = n.offsetHeight / 2 - 3, a = (it.r || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => [it.x + x * c - y * s, it.y + x * s + y * c]); };
    const covers = (p, q) => { for (const l of [p, q]) for (let i = 0; i < 2; i++) { const nx = l[i + 1][1] - l[i][1], ny = l[i][0] - l[i + 1][0], on = (m) => m.map((v) => v[0] * nx + v[1] * ny), a = on(p), z = on(q); if (Math.max(...a) <= Math.min(...z) || Math.max(...z) <= Math.min(...a)) return false; } return true; };
    /* only the pieces that touch this one count as its layers, lowest first */
    const layersOf = (it, l = heap()) => { const me = corners(it); return l.filter((x) => x === it || covers(me, corners(x))); };
    /* the whole pile with this piece moved to place `to` among its layers */
    function moveIn(it, l, near, to) { const rest = l.filter((x) => x !== it), n = near.filter((x) => x !== it), from = near.indexOf(it); if (to === from) return l; rest.splice(to > from ? rest.indexOf(n[to - 1]) + 1 : rest.indexOf(n[to]), 0, it); return rest; }
    /* and the new heights that make it so; nearly always just this one */
    function heights(it, l) {
        const i = l.indexOf(it), a = l[i - 1], c = l[i + 1], za = a ? zOf(a) : 0, zc = c ? zOf(c) : 0; if (!a && !c) return []; if (!c) return [[it.id, { z: Math.floor(za) + 1 }]]; if (!a) return [[it.id, { z: Math.ceil(zc) - 1 }]];
        const whole = Math.floor(za) + 1, m = whole < zc ? whole : (za + zc) / 2; if (m > za && m < zc) return [[it.id, { z: m }]]; return l.slice(i).map((x, k) => [x.id, { z: Math.floor(za) + 1 + k }]);
    }
    function layerBy(id, by) { const it = items().get(id), l = heap(), near = layersOf(it, l), at = near.indexOf(it), to = clamp(at + by, 0, near.length - 1); if (to !== at) change(heights(it, moveIn(it, l, near, to))); return [to, near.length]; }

    /* ══ changes: the only way anything on the board is altered ══
       list of [id, what]; what is a whole new piece, a few new values, or
       null to take it away. Everything can be taken back. */
    function change(list, { undo = true, tag = '', say = true } = {}) {
        const step = [], sent = [];
        for (const [id, what] of list) {
            const old = items().get(id), m = Math.max(Date.now(), ((old && old.m) || 0) + 1);
            if (what === null) { if (!alive(old)) continue; step.push([id, { ...old }, null]); const gone = { id, del: 1, m, ...(old.p && !old.b ? { p: old.p } : {}) }; items().set(id, gone); strip(id); sent.push(gone); if (old.k === 'patch') { const p = patches().find((x) => x.id === id); if (p) { items().set(id, { ...p, own: true, m }); draw(items().get(id)); } } }
            else if (!alive(old)) { const it = { ...what, id, m }; step.push([id, null, { ...it }]); items().set(id, it); draw(it); if (it.k === 'thread') tie(it); retie(id); sent.push(it); }
            else { const a = {}, z = {}; for (const k in what) if (JSON.stringify(old[k]) !== JSON.stringify(what[k])) { a[k] = old[k]; z[k] = what[k]; } if (!Object.keys(z).length) continue; for (const k in z) if (z[k] === undefined) delete old[k]; else old[k] = z[k]; delete old.own; old.m = m; step.push([id, a, z]); if (old.k === 'thread') tie(old); else if (old.k === 'ink') { const n = nodes.get(id); if (n && z.d) W.pen.put(n, old.d); } else { draw(old); retie(id); } sent.push(old); }
        }
        if (!sent.length) return; if (sent.some((x) => x.id === 'dress')) redress(); pile(); if (mode === 'thread') knobs(); if (undo) { const last = past[past.length - 1]; if (tag && last && last.tag === tag) step.forEach(([id, a, z]) => { const s = last.find((x) => x[0] === id); if (!s || !s[2] || !z) last.push([id, a, z]); else { for (const k in z) { if (s[1] && !(k in s[1])) s[1][k] = a[k]; s[2][k] = z[k]; } } }); else { step.tag = tag; past.push(step); if (past.length > 80) past.shift(); } next = []; }
        if (say) d.store.touched(b, sent); if (sel) { const it = items().get(sel); if (!alive(it)) drop(); else { d.tools(it, nodes.get(sel)); ringAt(); } } changed();
    }
    function strip(id) { const n = nodes.get(id); if (!n) return; nodes.delete(id); if (editing && editing.id === id) editing = null; (n._own || n).remove(); }
    function travel(from, to, back) { const s = from.pop(); if (!s) return false; endEdit(); const l = (back ? s.slice().reverse() : s).map(([id, a, z]) => { const v = back ? a : z; return [id, v && { ...v }]; }); change(l, { undo: false }); to.push(s); s.tag = ''; haptic(6); changed(); return true; }
    const undo = () => travel(past, next, true), redo = () => travel(next, past, false);
    const changed = () => { if (mode === 'pick') M.changed(); d.onChange({ undo: past.length > 0, redo: next.length > 0, empty: !real().length, board: b }); };

    /* news from the other phone, or from the database */
    function sync(ids) { if (!b) return; if (ids.includes('dress')) redress(); ids.forEach((id) => { const it = items().get(id); if (id === 'dress' || M.holds(id)) return; if (editing && editing.id === id && alive(it)) return; if (grab && grab.it && grab.it.id === id) return; const n = nodes.get(id); if (!alive(it)) { strip(id); if (sel === id) drop(); retie(id); return; } if (it.k === 'ink') { if (!n) draw(it); else W.pen.put(n, it.d); return; } if (it.k === 'thread') { draw(it); tie(it); return; } const isNew = !n, m = draw(it); if (isNew) settle(m); retie(id); }); pile(); if (mode === 'thread') knobs(); changed(); if (sel) { d.tools(items().get(sel), nodes.get(sel)); ringAt(); } }
    function far(id, v) { const n = b && nodes.get(id), it = b && items().get(id); if (!n || !alive(it) || (grab && grab.it === it) || M.holds(id) || it.k === 'ink' || it.k === 'thread') return; n.classList.add('is-far'); clearTimeout(n._far); n._far = setTimeout(() => n.classList.remove('is-far'), 400); Object.assign(it, v); W.paint(n, it, env); retie(id); if (mode === 'thread') knobs(); }
    function settle(n) { if (P.calm() || !n) return; const q = n.firstChild; q.animate([{ transform: 'scale(1.14)', opacity: 0 }, { transform: 'scale(.985)', opacity: 1, offset: .7 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: 'cubic-bezier(.2,.8,.3,1)' }); }

    /* put something new where you are looking */
    function view() { const a = area(), [x, y] = [(a.l + a.iw / 2 - cam.x) / cam.s, (a.t + a.ih / 2 - cam.y) / cam.s]; return { x: clamp(x, 60, b.w - 60), y: clamp(y, 60, b.h - 60), w: Math.min(a.iw / cam.s, b.w) }; }
    function widthFor(share, min, max) { return Math.round(clamp(view().w * share, min, max)); }
    /* the emptiest place near the middle of what you see */
    function room(w, h) {
        const v = view(), a = area(), vw = Math.min(v.w, b.w), vh = Math.min(a.ih / cam.s, b.h), l = [...items().values()].filter((x) => alive(x) && x.x != null && nodes.get(x.id)).map((x) => { const n = nodes.get(x.id), t = Math.abs((x.r || 0) * Math.PI / 180), q = n.offsetWidth, z = n.offsetHeight; return [x.x, x.y, (q * Math.cos(t) + z * Math.sin(t)) / 2, (z * Math.cos(t) + q * Math.sin(t)) / 2]; }); let best = null;
        for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const x = v.x + i / 4 * Math.max(0, vw - w - 30) / 2, y = v.y + j / 4 * Math.max(0, vh - h - 30) / 2; if (x - w / 2 < 0 || x + w / 2 > b.w || y - h / 2 < 0 || y + h / 2 > b.h) continue; let c = Math.hypot(i, j) * .012; for (const [X, Y, W2, H2] of l) { const ox = Math.min(x + w / 2, X + W2) - Math.max(x - w / 2, X - W2), oy = Math.min(y + h / 2, Y + H2) - Math.max(y - h / 2, Y - H2); if (ox > 0 && oy > 0) c += ox * oy / (w * h); } if (!best || c < best[0]) best = [c, x, y]; }
        return best ? [Math.round(best[1]), Math.round(best[2])] : [Math.round(v.x), Math.round(v.y)];
    }
    function add(what, { pick = true, at, undo: u = true } = {}) { if (!b) return null; const id = P.newId(), s = at || (what.x != null ? [what.x, what.y] : room(what.w || what.mw * .6 || 200, (what.k === 'voice' ? .64 : what.k === 'sticker' ? (P.things.get(what.s) || { ar: 1 }).ar : what.ar || 1) * (what.w || what.fs || 200))), it = { r: 0, x: Math.round(s[0]), y: Math.round(s[1]), z: top() + 1, t: Date.now(), by: d.me(), ...what, id }; change([[id, it]], { undo: u }); settle(nodes.get(id)); haptic(8); if (pick) select(id); return items().get(id); }
    function addMany(l) { if (!b) return []; const list = l.map((x, i) => { const id = x.id || P.newId(); return [id, { r: 0, z: top() + 1 + i, t: Date.now() + i, by: d.me(), ...x, id }]; }); change(list); list.forEach(([id], i) => { const n = nodes.get(id); if (n && n.firstChild && n.classList.contains('pw-piece')) setTimeout(() => settle(n), i * 45); }); return list.map((x) => x[0]); }

    /* ══ choosing a piece ══ */
    let menuT = 0; const menuSoon = (id) => { clearTimeout(menuT); menuT = setTimeout(() => { if (sel !== id || editing || mode) return; if (touch.size) { menuSoon(id); return; } d.tools(items().get(id), nodes.get(id)); ringAt(); }, 270); };
    function select(id, quiet) { if (sel === id) { ringAt(); return; } drop(); const it = items().get(id); if (!alive(it) || it.k === 'ink') return; sel = id; const n = nodes.get(id); n.classList.add('is-sel'); ring.hidden = it.k === 'thread'; ring.classList.toggle('is-locked', !!it.lock); if (!quiet) d.tools(it, n); ringAt(); }
    function drop() { endEdit(); clearTimeout(menuT); if (!sel) return; const n = nodes.get(sel); if (n) n.classList.remove('is-sel'); sel = null; ring.hidden = true; d.tools(null); }
    function ringAt() { if (mode === 'pick') { M.draw(); return; } if (!sel) return; const n = nodes.get(sel), it = items().get(sel); if (!n || !it) return; if (it.k === 'thread') { if (n._mid) { const [x, y] = toScreen(...n._mid); d.toolsAt({ x, y, h: 20 }); } return; } ring.classList.toggle('is-locked', !!it.lock); const [x, y] = toScreen(it.x, it.y), w = n.offsetWidth * cam.s, h = n.offsetHeight * cam.s, p = 7; ring.style.width = w + p * 2 + 'px'; ring.style.height = h + p * 2 + 'px'; const m = Math.min(w, h); ring.style.setProperty('--d', clamp(13 + m * .22, 17, 32).toFixed(1) + 'px'); ring.style.setProperty('--o', clamp((90 - m) * .09, 0, 6).toFixed(1) + 'px'); ring.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${it.r || 0}deg)`; const a = (it.r || 0) * Math.PI / 180, bh = Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a)); d.toolsAt({ x, y, h: bh / 2 + p }); }

    /* ══ writing on a piece ══ */
    const boxOf = (n, it) => n.querySelector(it.k === 'photo' ? '.pw-cap' : it.k === 'list' ? '.pw-li' : '.pw-t');
    function edit(id, x, y, target) {
        const it = items().get(id), n = nodes.get(id); if (!it || it.lock || still) return; if (editing && editing.id === id && !target) return; if (sel !== id) select(id); if (it.k === 'photo') { n.classList.add('is-capping'); W.paint(n, it, env); }
        const t = target || boxOf(n, it); if (!t) return; const a = area(), word = it.k === 'photo' || (it.k !== 'list' && parseFloat(getComputedStyle(t).fontSize) * cam.s < 12); clearTimeout(thawT); held = held || a.h; editing = { id, box: t, word, home: { ...(goal || cam) }, wide: a.w }; n.classList.add('is-editing'); if (word) editing.n = ++round; else if (it.k === 'list') n.querySelectorAll('.pw-li').forEach((q) => P.editable(q, true)); else P.editable(t, true); ring.classList.add('is-soft'); d.word(it, word ? P.read(t) : null); if (!word) P.caret(t, x, y); d.onEdit(true); setTimeout(seeEdit, 60);
    }
    function typed(tag) { if (!editing) return; const it = items().get(editing.id), n = nodes.get(editing.id); if (!it) return; const t = editing.box, said = editing.said != null ? editing.said : P.read(t); if (it.k === 'list') { change([[it.id, { rows: [...n.querySelectorAll('.pw-row')].map((r) => [r.classList.contains('is-done') ? 1 : 0, P.read(r.lastChild).replace(/\n/g, ' ')]) }]], { tag }); } else if (it.k === 'photo') change([[it.id, { cap: said.replace(/\n/g, ' ').slice(0, 160) || undefined }]], { tag }); else change([[it.id, { s: said.slice(0, 4000) }]], { tag }); ringAt(); seeEdit(); }
    let typing = 0; const soon = () => { ringAt(); clearTimeout(typing); const tag = 'type:' + (editing && editing.id + editing.n); typing = setTimeout(() => typed(tag), 350); };
    let round = 0;
    /* words written in the box above the keyboard show on the piece at once */
    const wordIn = (v) => { if (!editing || !editing.word) return; editing.said = v; P.write(editing.box, v); soon(); };
    layer.addEventListener('focusin', () => { if (editing && !editing.n) editing.n = ++round; }); layer.addEventListener('input', soon);
    function endEdit() {
        if (!editing) return; clearTimeout(typing); const e = editing, it = items().get(e.id), n = nodes.get(e.id); if (alive(it)) typed('type:' + e.id + e.n); editing = null; if (n) { n.classList.remove('is-editing', 'is-capping'); n.querySelectorAll('[contenteditable]').forEach((x) => { P.editable(x, false); if (x === document.activeElement) x.blur(); }); } ring.classList.remove('is-soft'); d.word(null); d.onEdit(false); thaw();
        if (alive(it)) { if (it.k === 'text' && !(it.s || '').trim()) { const fresh = past.length && past[past.length - 1].some((s) => s[0] === it.id && s[1] === null); change([[it.id, null]], { undo: !fresh }); if (fresh) past.pop(); changed(); } else if (it.k === 'list') { const l = W.rows(it).filter((r) => r[1].trim()); if (l.length && l.length < it.rows.length) change([[it.id, { rows: l }]], { undo: false }); n.querySelector('.pw-rows')._k = ''; W.paint(n, it, env); } else W.paint(n, it, env); ringAt(); }
        const h = e.home, c = goal || cam; if (b && !e.free && Math.abs(h.s - c.s) / h.s + Math.abs(h.x - c.x) + Math.abs(h.y - c.y) > 1) glide(h, 300);        // back to what you were looking at
    }
    layer.addEventListener('keydown', (e) => {
        if (!editing) return; const it = items().get(editing.id); if (e.key === 'Enter' && it.k === 'photo') { e.preventDefault(); endEdit(); } if (it.k !== 'list') return; const li = e.target.closest('.pw-li'); if (!li) return; const r = li.parentNode;
        if (e.key === 'Enter') { e.preventDefault(); if (!P.read(li).trim() && !r.nextSibling && r.previousSibling) { endEdit(); return; } const m = W.row([0, '']); r.after(m); P.editable(m.lastChild, true); editing.box = m.lastChild; P.caret(m.lastChild); soon(); }
        else if (e.key === 'Backspace' && !P.read(li) && r.parentNode.children.length > 1) { e.preventDefault(); const to = (r.previousSibling || r.nextSibling).lastChild; r.remove(); editing.box = to; P.caret(to); soon(); }
    });
    layer.addEventListener('beforeinput', (e) => { if (e.inputType !== 'insertParagraph' || !editing) return; const it = items().get(editing.id), li = e.target.closest && e.target.closest('.pw-li'); if (it.k === 'photo') { e.preventDefault(); endEdit(); } else if (li) { e.preventDefault(); const m = W.row([0, '']); li.parentNode.after(m); P.editable(m.lastChild, true); editing.box = m.lastChild; P.caret(m.lastChild); soon(); } });
    /* keep what you are writing above the keyboard */
    function seeEdit() {
        if (!editing || editing.free) return; const n = nodes.get(editing.id), it = items().get(editing.id); if (!n || !it) return; const a = area(), U = a.t + (editing.word ? 6 : 58), D = a.h - d.low(), c0 = goal || cam;
        if (it.k === 'list' && !editing.seen) { editing.seen = true; const fs = parseFloat(getComputedStyle(editing.box).fontSize) * cam.s, k = clamp(cam.s * 14 / fs, cam.s, Math.max(cam.s, a.iw * .94 / n.offsetWidth)); if (fs < 11 && k > cam.s * 1.05) { glide({ s: k, x: a.l + a.iw / 2 - it.x * k, y: U - (it.y - n.offsetHeight / 2) * k + 6 }, 300); setTimeout(seeEdit, 330); return; } }
        /* where things will be once the board is at rest */
        const at = (r) => { const f = (v, o, z) => (v - o - cam[z]) / cam.s * c0.s + c0[z]; return { l: f(r.left, a.left, 'x'), r: f(r.right, a.left, 'x'), t: f(r.top, a.top, 'y'), b: f(r.bottom, a.top, 'y') }; }, p = at(n.getBoundingClientRect()), q = at(editing.box.getBoundingClientRect()), s = getSelection(), k = !editing.word && s.rangeCount ? s.getRangeAt(0).getBoundingClientRect() : null, line = k && k.height ? at(k) : q;
        const into = (lo, hi, from, to) => (hi - lo > to - from ? null : lo < from ? from - lo : hi > to ? to - hi : 0); let dy = into(Math.min(p.t, q.t), Math.max(p.b, q.b), U, D); if (dy == null) dy = into(line.t, line.b, U, D) || 0; const dx = into(p.l, p.r, 8, a.w - 8) || 0;
        if (Math.abs(dx) + Math.abs(dy) > 3) glide({ s: c0.s, x: c0.x + dx, y: c0.y + dy }, 240);
    }

    /* ══ hands ══ */
    const touch = new Map(); let grab = null, hold = 0, slide = 0, lastTap = { t: 0, x: 0, y: 0 }, sendAt = 0, heldAt = -1e4;
    const pt = (e) => { const r = stage.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }, mid = () => { const l = [...touch.values()]; return { x: (l[0].x + l[1].x) / 2, y: (l[0].y + l[1].y) / 2, d: Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y), a: Math.atan2(l[1].y - l[0].y, l[1].x - l[0].x) }; };
    const pieceAt = (e) => { const n = e.target.closest && e.target.closest('.pw-piece,.pw-tie'); return n && n._it && items().get(n._it.id); };
    const snap = (r) => { let v = ((r % 360) + 540) % 360 - 180; for (const q of [-180, -135, -90, -45, 0, 45, 90, 135, 180]) if (Math.abs(v - q) < (q % 90 ? 1.8 : 3.200)) return q === -180 ? 180 : q; return +v.toFixed(1); };
    const moved = (it) => { const now = performance.now(); if (now - sendAt > 110) { sendAt = now; d.store.moving(b, it); } };
    const live = (it) => { const n = nodes.get(it.id); W.place(n, it); retie(it.id); ringAt(); moved(it); };
    const scaled = (it, o, k) => { if (it.k === 'text') { const f = clamp(o.fs * k, 9, 420); it.fs = +f.toFixed(1); it.mw = Math.round(o.mw * f / o.fs); } else it.w = Math.round(clamp(o.w * k, it.k === 'patch' ? 140 : 22, b.w * 1.05)); };
    /* a careful finger is led to where the piece sits straight */
    const spread = (it, n = nodes.get(it.id)) => { const a = (it.r || 0) * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), w = n.offsetWidth / 2, h = n.offsetHeight / 2; return { x: it.x, y: it.y, w: w * c + h * s, h: w * s + h * c }; };
    const lead = (it, e) => { const q = guide.snap(spread(it), new Set([it.id]), guide.slow(e)); it.x = Math.round(it.x + q[0]); it.y = Math.round(it.y + q[1]); };
    const keep = (it) => ({ x: it.x, y: it.y, r: it.r || 0, w: it.w, fs: it.fs, mw: it.mw });
    function commit(it, o) { guide.clear(); const v = keep(it), now = {}; for (const k in o) { if (v[k] !== o[k]) now[k] = v[k]; it[k] = o[k]; if (o[k] === undefined) delete it[k]; } it.r = o.r; if (Object.keys(now).length) change([[it.id, now]]); else W.paint(nodes.get(it.id), it, env); }
    const undoGrab = () => { guide.clear(); if (!grab) return; if (grab.many) { M.cancel(); return; } if (grab.long) { d.layers(null); d.onTouch(); } if (grab.kind === 'layer') { letGo(grab, false); return; } if (grab.kind === 'tie') { untie(grab); return; } if (grab.o && grab.it) { Object.assign(grab.it, grab.o); W.paint(nodes.get(grab.it.id), grab.it, env); retie(grab.it.id); ringAt(); } if (grab.node) grab.node.classList.remove('is-up'); if (grab.path) grab.path.remove(); };

    /* one finger catches a piece, the second may land anywhere: together they
       size, turn and carry it, and when one lifts the piece stays with the
       other. Two fingers that come down at once still zoom the board, unless
       the piece is the chosen one or both lie on the same small piece */
    function caught(e) {
        if (editing) return null;
        const g = grab, ok = (it) => it && !it.lock && it.k !== 'thread', q = pieceAt(e); if (mode) return null; if (g && (g.kind === 'piece' || g.kind === 'layer') && ok(g.it)) { const same = q === g.it && g.node.offsetWidth * cam.s < area().w * .45; if (g.go || g.long || sel === g.it.id || same || e.timeStamp - g.t > 140) return g.it; }
        return sel && q && q.id === sel && ok(q) && !(g && g.go) ? q : null;
    }
    function both(it, o) {
        const g = grab; if (g && g.kind === 'layer') letGo(g, g.to !== g.at); if (g && g.long) d.onTouch(); const m = mid(), n = nodes.get(it.id); grab = { kind: 'both', it, node: n, o, a: keep(it), m, p: toWorldS(m.x, m.y) }; stage.classList.remove('is-panning'); d.onDrag(true); n.classList.add('is-up'); if (sel !== it.id) select(it.id); haptic(6);
    }
    /* a finger left: go on with the ones that are still there */
    function fewer(g, e) { if (touch.size > 1) { const m = mid(); g.a = keep(g.it); g.m = m; g.p = toWorldS(m.x, m.y); return; } const [id, p] = [...touch][0]; grab = { kind: 'piece', id, it: g.it, node: g.node, o: g.o, a: keep(g.it), x: p.x, y: p.y, t: e.timeStamp, go: true }; }

    stage.addEventListener('pointerdown', (e) => {
        if (!b || still) return; if (e.button === 2) return; if (editing && editing.box.contains(e.target)) return; if (editing && nodes.get(editing.id).contains(e.target) && e.target.closest('.pw-li,.pw-t,.pw-cap')) { const li = e.target.closest('.pw-li'); if (li) editing.box = li; return; }
        e.preventDefault(); if (document.activeElement && document.activeElement !== document.body && !editing) document.activeElement.blur(); cancelAnimationFrame(slide); cancelAnimationFrame(fly); goal = null; if (!(grab && grab.long)) d.onTouch(); touch.set(e.pointerId, pt(e)); d.root.classList.add('is-gripped'); try { stage.setPointerCapture(e.pointerId); } catch (x) { /* fine without */ }
        if (mode === 'pick') { const p = pt(e); if (touch.size > 2) return; if (touch.size === 2) { grab = M.two(e, p) || { kind: 'pinch', m: mid(), c: { ...cam } }; return; } grab = M.down(e, p); return; }
        if (touch.size === 2) { clearTimeout(hold); const it = caught(e); if (it) { both(it, grab && grab.it === it && grab.o ? grab.o : keep(it)); return; } if (grab && grab.long) return; undoGrab(); if (editing) editing.free = true; grab = { kind: 'pinch', m: mid(), c: { ...cam } }; return; } if (touch.size > 2) return;
        /* while you write, a finger only moves the board; a tap beside the piece ends it */
        let it = editing ? null : pieceAt(e), near = false; if (!it && !editing && !mode && sel && e.pointerType === 'touch') { const c = items().get(sel), r = c && c.k !== 'thread' && nodes.get(sel).getBoundingClientRect(); if (r && Math.max(r.left - e.clientX, e.clientX - r.right, r.top - e.clientY, e.clientY - r.bottom) < 20) { it = c; near = true; } }        // a small chosen piece is easy to catch
        const p = pt(e), n = it && nodes.get(it.id); grab = { kind: 'pan', near, writing: !!editing, id: e.pointerId, x: p.x, y: p.y, c: { ...cam }, t: e.timeStamp, target: e.target, cx: e.clientX, cy: e.clientY, trail: [[e.timeStamp, p.x, p.y]] };
        if (mode === 'draw') { drawStart(e, p); return; }
        if (mode === 'thread') { const f = knotNear(e.clientX, e.clientY); if (f) { grab.kind = 'tie'; grab.it = f; grab.node = nodes.get(f.id); } return; }
        if (it) { grab.it = it; grab.node = n; if (!it.lock && it.k !== 'thread') { grab.kind = 'piece'; grab.o = keep(it); } if (it.k !== 'thread') { const g = grab; hold = setTimeout(() => { if (grab !== g || g.go) return; g.long = true; if (it.lock) { haptic(14); drop(); } else lift(g); if (it.k !== 'patch') g.gap = d.react(it, n, g); }, 420); } }
    });
    /* ── hold a piece, then slide up or down: it moves through the pieces it
       touches while you watch, and stays where you let go. The reactions stand
       on the other side: sliding onto one and letting go picks it. Lifting the
       finger always closes both ── */
    function lift(g) {
        const l = heap(), near = layersOf(g.it, l); g.kind = 'layer'; g.heap = l; g.near = near; g.at = g.to = near.indexOf(g.it); g.y0 = g.y; g.step = clamp(210 / near.length, 13, 34); haptic(14); endEdit(); d.onDrag(true); select(g.it.id, true); ring.classList.add('is-layer'); g.node.classList.add('is-layer');
        const r = g.node.getBoundingClientRect(), s = stage.getBoundingClientRect(); d.layers({ n: near.length, at: g.at, x: g.x, y: g.y, l: r.left - s.left, r: r.right - s.left });
    }
    /* one hold does both, as often as you like: up or down moves the layers,
       and a reaction answers whenever the finger comes to it. The way the finger
       went last decides, and past half way to the reactions a layer never starts
       to move, so going across changes nothing by accident */
    function heldMove(g, e, p) {
        if (g.ax == null) { g.ax = g.x; g.ay = g.y; } const dx = Math.abs(p.x - g.ax), dy = Math.abs(p.y - g.ay);
        if (Math.hypot(dx, dy) > 8) { const way = dx > dy * (g.way === 'up' ? 1.3 : 1) || g.way !== 'up' && (p.x - g.x) / g.gap > .5 ? 'side' : 'up'; if (way === 'up' && g.way !== 'up' && g.kind === 'layer') g.y0 = g.ay + (g.to - g.at) * g.step; g.way = way; g.ax = p.x; g.ay = p.y; }
        const o = g.it.k !== 'patch' && (g.over || g.way === 'side' || Math.abs(p.x - g.x) > 40) ? d.reactAt(e.clientX, e.clientY) : null; if (o !== g.over) { if (o) haptic(6); g.over = o; }
        if (o) { g.way = ''; g.ax = p.x; g.ay = p.y; } else if (g.way === 'up' && g.kind === 'layer') layerMove(g, p.y);
    }
    function layerMove(g, y) {
        const n = g.near.length; if (n < 2) return; const raw = g.at + (g.y0 - y) / g.step, to = clamp(Math.round(raw), 0, n - 1); if (raw > n - .5) g.y0 = y + (n - 1 - g.at) * g.step; else if (raw < -.5) g.y0 = y - g.at * g.step;        // past the end: turning round answers at once
        if (to === g.to) return; g.to = to; haptic(6); pile(moveIn(g.it, g.heap, g.near, to)); d.layers({ to });
    }
    function letGo(g, ok) {
        ring.classList.remove('is-layer'); g.node.classList.remove('is-layer'); d.layers(null); drop(); d.onDrag(false); const it = items().get(g.it.id); if (!alive(it)) return;
        const now = (l) => l.map((x) => items().get(x.id)).filter((x) => alive(x) && nodes.get(x.id)), l = ok && g.to !== g.at ? heights(it, moveIn(it, now(g.heap), now(g.near), g.to)) : []; if (l.length) { change(l); haptic(8); } else pile();
    }
    const toWorldS = (x, y) => [(x - cam.x) / cam.s, (y - cam.y) / cam.s];
    stage.addEventListener('pointermove', (e) => {
        if (!touch.has(e.pointerId) || !grab) return; const p = pt(e); touch.set(e.pointerId, p); const g = grab;
        if (g.many) { M.move(g, e, p); return; }
        if (g.kind === 'pinch' && touch.size > 1) { const m = mid(), k = clamp(g.c.s * m.d / Math.max(20, g.m.d), fitS * .72, most() * 1.1) / g.c.s; cam = { s: g.c.s * k, x: m.x - (g.m.x - g.c.x) * k, y: m.y - (g.m.y - g.c.y) * k }; put(); return; }
        if (g.kind === 'both' && touch.size > 1) { const m = mid(), q = toWorldS(m.x, m.y), k = m.d / Math.max(20, g.m.d), t = m.a - g.m.a, dx = g.a.x - g.p[0], dy = g.a.y - g.p[1], c = Math.cos(t), s = Math.sin(t); scaled(g.it, g.a, k); const r = snap(g.a.r + t * 180 / Math.PI), z = g.it.k === 'text' ? g.it.fs / g.a.fs : g.it.w / g.a.w; g.it.r = r; g.it.x = Math.round(clamp(q[0] + (dx * c - dy * s) * z, -10, b.w + 10)); g.it.y = Math.round(clamp(q[1] + (dx * s + dy * c) * z, -10, b.h + 10)); W.paint(g.node, g.it, env); lead(g.it, e); live(g.it); return; }
        if (g.kind === 'draw') { drawMove(e); return; } if (g.long) { if (e.pointerId === g.id) heldMove(g, e, p); return; } const dx = p.x - g.x, dy = p.y - g.y; if (!g.go) { if (Math.hypot(dx, dy) < (e.pointerType === 'mouse' ? 3 : 8)) return; g.go = true; clearTimeout(hold); if (g.kind === 'tie') tieStart(g); else if (g.kind === 'piece') { g.node.classList.add('is-up'); d.onDrag(true); if (sel !== g.it.id) select(g.it.id); } else { stage.classList.add('is-panning'); if (editing) editing.free = true; } }
        if (g.kind === 'tie') { tieMove(g, e, p); return; }
        if (g.kind === 'piece') { const o = g.a || g.o; g.it.x = Math.round(clamp(o.x + dx / cam.s, -10, b.w + 10)); g.it.y = Math.round(clamp(o.y + dy / cam.s, -10, b.h + 10)); lead(g.it, e); live(g.it); }
        else { g.trail.push([e.timeStamp, p.x, p.y]); if (g.trail.length > 6) g.trail.shift(); cam = hem({ s: g.c.s, x: g.c.x + dx, y: g.c.y + dy }); put(); }
    });
    function up(e) {
        if (!touch.delete(e.pointerId)) return; clearTimeout(hold); const g = grab; stage.classList.remove('is-panning'); if (!g) return; if (g.many) { M.up(g, e, touch.size); if (!touch.size || g.two) { grab = null; touch.clear(); } return; }
        if (g.kind === 'pinch') { if (touch.size < 2) { grab = null; touch.clear(); if (cam.s < fitS * 1.05) glide(fitCam(), 260); else { const c = hem({ ...cam, s: Math.min(cam.s, most()) }); if (Math.abs(c.x - cam.x) + Math.abs(c.y - cam.y) > 1 || c.s !== cam.s) glide(c, 220); } } return; }
        if (g.kind === 'both') { if (touch.size) { fewer(g, e); return; } grab = null; g.node.classList.remove('is-up'); commit(g.it, g.o); d.onDrag(false); return; } if (touch.size) return; grab = null; if (g.long && !g.go && !g.over && e.timeStamp - g.t < 380) { if (g.kind === 'layer') letGo(g, false); else d.layers(null); d.onTouch(); g.node.classList.remove('is-up'); g.near = false; tap(g, e); return; } /* a short tap that only looked long because the phone was busy */ if (g.long) { heldAt = performance.now(); if (g.kind === 'layer') letGo(g, true); else d.layers(null); if (g.over) g.over.click(); else d.onTouch(); return; } if (g.kind === 'tie' && g.go) { tieEnd(g); return; }
        if (g.kind === 'draw') { drawEnd(); return; }
        if (g.kind === 'piece') g.node.classList.remove('is-up'); if (g.go) { if (g.kind === 'piece') { commit(g.it, g.o); d.onDrag(false); haptic(4); } else { const l = g.trail, a = l[0], z = l[l.length - 1], dt = z[0] - a[0]; if (dt > 0 && dt < 140 && e.timeStamp - z[0] < 60) coast((z[1] - a[1]) / dt, (z[2] - a[2]) / dt); } return; } tap(g, e);
    }
    /* while a finger is down the buttons let the second one through */
    const free = () => { if (!touch.size) d.root.classList.remove('is-gripped'); };
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', (e) => { if (!touch.has(e.pointerId)) return; clearTimeout(hold); touch.delete(e.pointerId); if (touch.size && grab && grab.kind === 'both') { fewer(grab, e); return; } if (!touch.size) { undoGrab(); grab = null; stage.classList.remove('is-panning'); d.onDrag(false); } });
    function coast(vx, vy) { if (P.calm() || Math.hypot(vx, vy) < .15) return; let t = performance.now(); const run = (now) => { const dt = Math.min(32, now - t); t = now; const c = hem({ s: cam.s, x: cam.x + vx * dt, y: cam.y + vy * dt }), f = Math.exp(-dt / 210); if (c.x === cam.x && c.y === cam.y) return; cam = c; put(); vx *= f; vy *= f; if (Math.hypot(vx, vy) > .02) slide = requestAnimationFrame(run); }; slide = requestAnimationFrame(run); }
    function tap(g, e) {
        if (g.writing) { if (!editing) return; const n = nodes.get(editing.id), own = n && n.contains(g.target); if (own && g.target.closest('.pw-tick')) g.it = items().get(editing.id); else { if (!own) drop(); return; } }
        if ((e.shiftKey || e.ctrlKey || e.metaKey) && !mode && g.it && g.it.k !== 'thread') { const l = [sel, g.it.id].filter(Boolean); setMode('pick', l); d.onMode('pick'); return; }
        const it = g.near ? null : g.it, now = e.timeStamp, twice = again(e) && (lastTap.id ? true : !it), was = lastTap.id, own = it && !/^(patch|slot|thread)$/.test(it.k) && !g.target.closest('.pw-tick,.pw-go,.pw-re'); lastTap = { t: twice || (it && !own) ? -1e4 : now, x: g.cx, y: g.cy, id: it && it.id, touch: e.pointerType !== 'mouse' };
        if (twice && was && !mode) { visit(was); return; }
        if (mode === 'thread') { if (it) threadPick(it); return; }
        if (!it) { if (sel) { drop(); return; } if (twice) { if (cam.s > fitS * 1.3) fit(); else { const k = 2.5, x = g.x, y = g.y; glide(hem({ s: fitS * k, x: x - (x - cam.x) * k, y: y - (y - cam.y) * k }), 320); } } d.onEmpty(); return; }
        if (it.k === 'patch') { d.open(it.of, it); return; } if (it.k === 'slot') { if (g.target.closest('.pw-slot')) { select(it.id); d.fill(it); } return; }
        const t = g.target.closest('.pw-tick'); if (t && !it.lock) { endEdit(); const n = nodes.get(it.id), i = [...n.querySelectorAll('.pw-tick')].indexOf(t), l = W.rows(it); if (l[i]) { l[i][0] = l[i][0] ? 0 : 1; change([[it.id, { rows: l }]]); haptic(l[i][0] ? 12 : 5); } return; }
        if (g.target.closest('.pw-go')) { d.play(it); return; } if (g.target.closest('.pw-re')) { drop(); d.react(it, nodes.get(it.id)); return; }
        if (sel === it.id && !it.lock && (it.k === 'text' || it.k === 'note' || it.k === 'list')) { edit(it.id, g.cx, g.cy, it.k === 'list' ? g.target.closest('.pw-li') || undefined : undefined); return; }
        if (sel === it.id && it.k === 'photo' && g.target.closest('.pw-cap')) { edit(it.id, g.cx, g.cy); return; } endEdit(); if (e.pointerType === 'mouse' || sel === it.id) select(it.id); else { select(it.id, true); menuSoon(it.id); }
    }
    /* a quick second tap at the same place. By then the first one has chosen the piece, so the finger may land on its corner dot, or on words that just began to be written: it still means the same */
    const again = (e) => { const t = lastTap.touch; return e.timeStamp - lastTap.t < (t ? 420 : 340) && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < (t ? 34 : 24); };
    function visit(id) { const it = items().get(id); clearTimeout(menuT); lastTap.t = -1e4; drop(); if (!alive(it) || !nodes.get(id)) return; const n = nodes.get(id), to = hem(camOn(it.x, it.y, n.offsetWidth, n.offsetHeight)); haptic(5); if (cam.s > fitS * 1.02 && Math.abs(Math.log(cam.s / to.s)) < .06 && Math.hypot(cam.x - to.x, cam.y - to.y) < 40) fit(360); else glide(to, 420); }
    let mute = 0; d.root.addEventListener('pointerdown', (e) => { if (!b || still || mode || !lastTap.id || !e.isPrimary || e.button || touch.size || !again(e) || !(editing ? editing.id === lastTap.id : e.target.closest('.pw-ring,.pw-tools'))) return; e.preventDefault(); e.stopPropagation(); mute = performance.now() + 400; endEdit(); visit(lastTap.id); }, true);
    d.root.addEventListener('click', (e) => { if (performance.now() < mute && e.isTrusted) { e.preventDefault(); e.stopPropagation(); } }, true);
    /* the right button of a mouse; some touch screens send the same after a long press, and that one is not a wish for reactions */
    stage.addEventListener('contextmenu', (e) => { if (editing && editing.box.contains(e.target)) return; e.preventDefault(); if (e.pointerType === 'touch' || e.pointerType === 'pen' || performance.now() - heldAt < 1000) return; const it = b && !still && pieceAt(e); if (it && it.k !== 'patch' && it.k !== 'thread' && mode === '' && !touch.size) { drop(); d.react(it, nodes.get(it.id)); } });
    let wheelEnd = 0; stage.addEventListener('wheel', (e) => { if (!b || still) return; e.preventDefault(); cancelAnimationFrame(fly); goal = null; if (editing) editing.free = true; cancelAnimationFrame(slide); d.onTouch(); const p = pt(e), u = e.deltaMode ? 30 : 1; if (!e.ctrlKey && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.3)) { cam = hem({ s: cam.s, x: cam.x - (e.deltaX || e.deltaY) * u, y: cam.y }); put(); return; } zoomAt(Math.exp(-clamp(e.deltaY * u, -120, 120) * (e.ctrlKey ? .009 : .0022)), p.x, p.y, true); clearTimeout(wheelEnd); wheelEnd = setTimeout(() => { if (cam.s < fitS * 1.04) fit(240); else { const c = hem(cam); if (Math.abs(c.x - cam.x) + Math.abs(c.y - cam.y) > 1) glide(c, 200); } }, 140); }, { passive: false });

    /* the one dot: bigger, smaller and round */
    stage.addEventListener('pointerup', free); stage.addEventListener('pointercancel', free);
    dot.addEventListener('pointerdown', (e) => {
        if (touch.size) return; if (mode === 'pick') { if (!e.button) { e.preventDefault(); e.stopPropagation(); M.dot(e, dot); } return; } const it = sel && items().get(sel); if (!it || it.lock || e.button) return; e.preventDefault(); e.stopPropagation(); endEdit(); try { dot.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } const n = nodes.get(sel), [cx, cy] = toScreen(it.x, it.y), at = (q) => { const p = pt(q); return [Math.hypot(p.x - cx, p.y - cy), Math.atan2(p.y - cy, p.x - cx)]; }, [d0, a0] = at(e), o = keep(it); let was = o.r; grab = { kind: 'dot', it, node: n, o }; d.onDrag(true); n.classList.add('is-up');
        const mv = (q) => { const [r, a] = at(q); scaled(it, o, clamp(r / Math.max(8, d0), .05, 40)); const s = snap(o.r + (a - a0) * 180 / Math.PI); if (s % 90 === 0 && was % 90 !== 0) haptic(5); was = s; it.r = s; W.paint(n, it, env); live(it); };
        const end = () => { dot.removeEventListener('pointermove', mv); dot.removeEventListener('pointerup', end); dot.removeEventListener('pointercancel', end); grab = null; n.classList.remove('is-up'); commit(it, o); d.onDrag(false); }; dot.addEventListener('pointermove', mv); dot.addEventListener('pointerup', end); dot.addEventListener('pointercancel', end);
    });
    dot.addEventListener('keydown', (e) => { if (mode === 'pick') return; const it = sel && items().get(sel), k = { ArrowUp: [1.05, 0], ArrowDown: [.95, 0], ArrowLeft: [1, -3], ArrowRight: [1, 3] }[e.key]; if (!k || !it || it.lock) return; e.preventDefault(); e.stopPropagation(); const o = keep(it); scaled(it, o, k[0]); it.r = +(o.r + k[1]).toFixed(1); commit(it, o); });

    /* ══ drawing ══ */
    const H = { kind: 'pen', pen: 0, mark: 0, chalk: 0, crayon: 0, brush: 0, glitter: 0, own: {}, size: { pen: 1, mark: 1, chalk: 1, crayon: 1, brush: 1, glitter: 1, rub: 1 }, shape: '', fill: ['none', '#d9777f', '#fffaf0'], line: true, dash: '', paint: ['solid', '#d9777f', '#fffaf0'] }, colours = (k) => (k === 'pen' ? pens() : k === 'mark' ? W.pen.MARKS : W.pen.COLOURS[k] || []), colourNow = () => (H[H.kind] < 0 ? H.own[H.kind] : colours(H.kind)[H[H.kind]]), pens = () => (look().dark ? ['#f6f1e4', '#f3c9c4', '#f4e2a4', '#bfe0c4', '#b9d9ea', '#f0b98a', '#2b2420'] : ['#3a2c24', '#26406b', '#a3323f', '#33613f', '#c9772b', '#8a8078', '#fffaf1']); let last = null, rubbed = null, raf = 0;
    const sizeNow = () => W.pen.SIZES[H.kind][H.size[H.kind]] / cam.s * 1.15;
    function drawStart(e, p) { grab.kind = 'draw'; if (H.kind === 'pour') { grab.pour = toWorldS(p.x, p.y); return; } if (H.kind === 'rub') { rubbed = []; rub(p); return; } if (H.shape) { grab.from = toWorldS(p.x, p.y); grab.far = 0; return; } last = null; grab.s = [H.kind, colourNow(), +sizeNow().toFixed(2), []]; ptAdd(e); grab.path = W.pen.pathOf(grab.s); grab.path._it = { t: Infinity }; ink.append(grab.path); }
    function ptAdd(e) { const p = pt(e), [x, y] = toWorldS(p.x, p.y), s = grab.s, size = s[2], u = 1 / cam.s, pen = s[0] === 'pen'; if (last) { const f = Math.hypot(x - last.x, y - last.y); if (f < (pen ? 1.1 : 2.4) * u) return; const fast = f / u / Math.max(4, e.timeStamp - last.t), want = pen ? size * (e.pointerType === 'pen' && e.pressure ? .45 + e.pressure * 1.2 : clamp(1.22 - fast * .5, .55, 1.18)) : size; last = { x: last.x + (x - last.x) * .7, y: last.y + (y - last.y) * .7, t: e.timeStamp, w: last.w + (want - last.w) * .28 }; } else last = { x, y, t: e.timeStamp, w: pen ? size * .7 : size }; s[3].push(Math.round(last.x * 10), Math.round(last.y * 10), Math.round(last.w * 10)); }
    function rub(p) { const [x, y] = toWorldS(p.x, p.y), r = W.pen.SIZES.rub[H.size.rub] / cam.s; items().forEach((it) => { if (it.k === 'shape' && !it.del && !it.lock && !rubbed.includes(it.id) && S.touches(it, x, y, r)) { rubbed.push(it.id); const n = nodes.get(it.id); if (n) n.style.opacity = .12; haptic(4); return; } if (it.k !== 'ink' || it.del || rubbed.includes(it.id) || W.pen.isFill(it.d)) return; const q = it.d[3], w = r + it.d[2] / 2; for (let i = 0; i < q.length; i += 3) { const ax = q[i] / 10, ay = q[i + 1] / 10, m = i + 3 < q.length, bx = m ? q[i + 3] / 10 : ax, by = m ? q[i + 4] / 10 : ay, dx = bx - ax, dy = by - ay, t = dx || dy ? clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1) : 0; if (Math.hypot(x - ax - t * dx, y - ay - t * dy) < w) { rubbed.push(it.id); const n = nodes.get(it.id); if (n) n.style.opacity = .12; haptic(4); break; } } }); }
    function drawMove(e) { if (H.kind === 'pour') return; if (H.kind === 'rub') { rub(pt(e)); return; } if (grab.from) { shapeMove(e); return; } const l = e.getCoalescedEvents ? e.getCoalescedEvents() : []; (l.length ? l : [e]).forEach(ptAdd); if (!raf) raf = requestAnimationFrame(() => { raf = 0; if (grab && grab.path) W.pen.put(grab.path, grab.s); }); }
    const thin = (q, eps) => { const n = q.length / 3; if (n < 4) return q; const on = new Uint8Array(n); on[0] = on[n - 1] = 1; const go = [[0, n - 1]]; while (go.length) { const [a, z] = go.pop(); let far = 0, at = -1; const ax = q[a * 3], ay = q[a * 3 + 1], dx = q[z * 3] - ax, dy = q[z * 3 + 1] - ay, len = Math.hypot(dx, dy) || 1; for (let i = a + 1; i < z; i++) { const v = Math.abs(dx * (ay - q[i * 3 + 1]) - (ax - q[i * 3]) * dy) / len; if (v > far) { far = v; at = i; } } if (far > eps) { on[at] = 1; go.push([a, at], [at, z]); } } const o = []; for (let i = 0; i < n; i++) if (on[i] || i % 6 === 0) o.push(q[i * 3], q[i * 3 + 1], q[i * 3 + 2]); return o; };
    /* ── a shape: drag from one corner to the other. Close to its own proportions it takes them, and with
       Shift it always does; a line goes from end to end. Just a tap puts one down at a good size ── */
    function shapeAt(g, x1, y1, own) {
        const f = H.shape, u = 1 / cam.s, [x0, y0] = g.from, size = +sizeNow().toFixed(2), can = S.fills(f), fl = can && H.fill[0] !== 'none' ? H.fill.slice() : undefined, ln = H.line || !fl ? [H.kind, colourNow(), size, ...(H.dash && S.CLEAN[H.kind] ? [H.dash] : [])] : undefined, it = { k: 'shape', f, r: 0, ...(ln ? { ln } : {}), ...(fl ? { fl } : {}) }; let w, h;
        if (S.isLine(f)) { const a = snap(Math.atan2(y1 - y0, x1 - x0) * 180 / Math.PI), t = a * Math.PI / 180; w = Math.max(size * 2, Math.hypot(x1 - x0, y1 - y0)); h = Math.min(S.high(f, size, u), Math.max(size * 1.4, w * .9)); Object.assign(it, { r: a, x: x0 + Math.cos(t) * w / 2, y: y0 + Math.sin(t) * w / 2 }); g.own = a % 45 === 0; }
        else { const q = S.natural(f), least = Math.max(size * 1.6, 10 * u); w = Math.max(least, Math.abs(x1 - x0)); h = Math.max(least, Math.abs(y1 - y0)); g.own = own || Math.abs(Math.log(h / w / q)) < .13; if (g.own) { w = Math.max(w, h / q); h = w * q; } Object.assign(it, { x: x0 + (x1 < x0 ? -w : w) / 2, y: y0 + (y1 < y0 ? -h : h) / 2 }); }
        w = Math.round(w); return { ...it, x: Math.round(it.x), y: Math.round(it.y), w, u: w, ar: +(h / w).toFixed(5) };
    }
    function shapeMove(e) {
        const g = grab, p = pt(e), [x, y] = toWorldS(p.x, p.y); g.far = Math.max(g.far, Math.hypot(p.x - g.x, p.y - g.y)); if (g.far < 9) return; const was = g.own; g.made = shapeAt(g, x, y, e.shiftKey); if (g.own && was === false) haptic(5); if (raf) return;
        raf = requestAnimationFrame(() => { raf = 0; if (grab !== g || !g.made) return; const it = { ...g.made, id: 'new', t: 0 }; if (!g.path) { g.path = W.build(it, env); g.path.style.zIndex = 99999; g.path.style.pointerEvents = 'none'; layer.append(g.path); } else W.paint(g.path, it, env); });
    }
    function shapeEnd(g) {
        cancelAnimationFrame(raf); raf = 0; if (g.path) g.path.remove(); let it = g.made; const tapped = !it; if (tapped) { const [x, y] = g.from, line = S.isLine(H.shape), w = widthFor(line ? .42 : .26, 70, line ? 520 : 320); it = shapeAt({ from: [x - w / 2, y] }, x + w / 2, y + w * (S.natural(H.shape) || 0), true); if (line) it.r = 0; it.x = Math.round(x); it.y = Math.round(y); }
        const id = P.newId(); change([[id, { ...it, z: top() + 1, t: Date.now(), by: d.me() }]]); haptic(8); if (tapped) settle(nodes.get(id));
    }
    /* ── paint poured into a drawing ── */
    const jar = P.createPour({ items, size: () => [b.w, b.h], scale: () => cam.s });
    function pourAt([x, y]) {
        const [kind, c1, c2] = H.paint, old = jar.under(x, y), none = kind === 'none', d_ = (p) => ['fill:' + kind + ':' + c2, c1, 20, p], pop = (id) => { const n = nodes.get(id); if (n && !P.calm()) n.animate([{ opacity: .15 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' }); haptic(10); };
        if (none) { const s = old ? null : jar.shapeAt(x, y); if (old) { change([[old.id, null]]); haptic(8); } else if (s && s.fl && !s.lock) { change([[s.id, { fl: undefined, ...(s.ln ? {} : { ln: ['pen', pens()[0], +(s.u * .02).toFixed(1)] }) }]]); haptic(8); } else d.say('There is no paint there.'); return; }
        const got = jar.find(x, y); if (got && got.shape) { if (got.shape.lock) { d.say('That shape is locked.'); return; } change([[got.shape.id, { fl: [kind, c1, c2] }]]); pop(got.shape.id); return; }
        if (!got) { if (old) { change([[old.id, { d: d_(old.d[3]) }]]); pop(old.id); } else d.say('That is not closed yet. Join its ends, then tap inside it.'); return; }
        const same = old && Math.abs(Math.log(jar.areaOf(old) / got.area)) < .16, id = same ? old.id : P.newId(); if (same) { change([[id, { d: d_(got.p) }]]); pop(id); return; }
        /* over what is there already, but under the things that lie inside the figure */
        const l = heap(), i = l.findIndex((p) => p.k !== 'patch' && corners(p).every((c) => jar.holds({ d: d_(got.p) }, ...c))), z = i < 0 ? top() + 1 : i ? (zOf(l[i - 1]) + zOf(l[i])) / 2 : zOf(l[0]) - 1; change([[id, { k: 'ink', d: d_(got.p), z, t: Date.now(), by: d.me() }]]); pop(id);
    }
    let stroke = null;
    function drawEnd() { if (H.kind === 'pour') { if (stroke && stroke.pour) pourAt(stroke.pour); return; } if (H.kind === 'rub') { const l = rubbed || []; rubbed = null; if (!l.length && stroke && stroke.x != null) { const f = jar.under(...toWorldS(stroke.x, stroke.y)); if (f) l.push(f.id); } if (l.length) change([...l, ...new Set(l.flatMap((id) => tiesOf(id).map((x) => x.id)))].map((id) => [id, null])); return; } const g = stroke; if (g && g.from) { shapeEnd(g); return; } if (!g || !g.path) return; cancelAnimationFrame(raf); raf = 0; const s = g.s, p = s[3], n = p.length / 3; if (s[0] === 'pen' && n > 5) for (let i = 0; i < 4; i++) p[p.length - 1 - i * 3] = Math.round(p[p.length - 1 - i * 3] * (.4 + i * .17)); if (s[0] === 'mark' && n > 3) { const k = Math.hypot(p[p.length - 3] - p[0], p[p.length - 2] - p[1]); let off = 0; for (let i = 0; i < p.length; i += 3) off = Math.max(off, Math.abs((p[p.length - 3] - p[0]) * (p[1] - p[i + 1]) - (p[0] - p[i]) * (p[p.length - 2] - p[1])) / Math.max(1, k)); if (k > 600 / cam.s && off < 90 / cam.s) s[3] = [p[0], p[1], p[2], p[p.length - 3], p[p.length - 2], p[2]]; } s[3] = thin(s[3], 3.500 / cam.s); g.path.remove(); change([[P.newId(), { k: 'ink', d: s, t: Date.now(), by: d.me() }]]); }
    stage.addEventListener('pointerup', () => { stroke = null; }); stage.addEventListener('pointerdown', () => { stroke = grab; }, false);

    /* ══ thread ══ */
    /* the mode stays on until you close it: drag from the top of one piece to
       another, or tap both */
    const knobBox = W.sv('g', { class: 'pw-knobs' }), knotOf = (it) => W.knot(it, nodes.get(it.id)), tieable = () => [...items().values()].filter((x) => alive(x) && x.x != null && x.k !== 'ink' && nodes.get(x.id));
    function knobs() { if (mode !== 'thread' || !b) { knobBox.remove(); return; } world.style.setProperty('--z', cam.s.toFixed(4)); const l = tieable(), have = knobBox.children; while (have.length > l.length) knobBox.lastChild.remove(); l.forEach((it, i) => { const k = knotOf(it), c = have[i] || knobBox.appendChild(W.sv('circle', { r: 9 })); c.setAttribute('cx', k.x.toFixed(1)); c.setAttribute('cy', k.y.toFixed(1)); c._id = it.id; c.classList.toggle('is-on', it.id === threadFrom); }); if (knobBox.parentNode !== ties || ties.lastChild !== knobBox) ties.append(knobBox); }
    /* the piece under a finger; a knob close by comes first, also when its piece is half hidden */
    function knotNear(cx, cy, not) { const r = stage.getBoundingClientRect(), x = cx - r.left, y = cy - r.top; let best = null, far = 24; for (const it of tieable()) { if (it.id === not) continue; const k = knotOf(it), [sx, sy] = toScreen(k.x, k.y), q = Math.hypot(sx - x, sy - y); if (q < far) { far = q; best = it; } } if (best) return best; for (const e of document.elementsFromPoint(cx, cy)) { const n = e.closest && e.closest('.pw-piece'); if (n && layer.contains(n) && n._it.id !== not) { const it = items().get(n._it.id); if (alive(it)) return it; } } return null; }
    const mark = (id, cls, on) => { const n = id && nodes.get(id); if (n) n.classList.toggle(cls, on); }, from = (id) => { mark(threadFrom, 'is-from', false); threadFrom = id; mark(id, 'is-from', !!id); knobs(); };
    function join(a, z) { if (tiesOf(a).some((x) => x.a === z || x.b === z)) { d.say('These two are joined already.'); return null; } const id = P.newId(); change([[id, { k: 'thread', a, b: z, c: d.threadColour(), t: Date.now(), by: d.me() }]]); haptic(12); return nodes.get(id); }
    function threadPick(it) {
        if (!threadFrom) { from(it.id); haptic(8); d.onThread(1); return; } if (threadFrom === it.id) { from(null); d.onThread(2); return; } const a = threadFrom; from(null); const g = join(a, it.id); d.onThread(2);
        if (g && !P.calm()) g.querySelectorAll('.y,.tw').forEach((p) => { const n = p.getTotalLength(); if (p.classList.contains('tw')) p.animate([{ opacity: 0 }, { opacity: 0, offset: .8 }, { opacity: 1 }], 620); else p.animate([{ strokeDasharray: n, strokeDashoffset: n }, { strokeDasharray: n, strokeDashoffset: 0 }], { duration: 520, easing: 'ease-out' }); });
    }
    function tieStart(g) { from(g.it.id); g.tie = W.sv('g', { class: 'pw-tie is-loose' }); ties.append(g.tie); haptic(8); d.onThread(3); }
    function tieMove(g, e, p) { const to = knotNear(e.clientX, e.clientY, g.it.id), A = knotOf(g.it); if ((to && to.id) !== g.over) { mark(g.over, 'is-to', false); g.over = to && to.id; mark(g.over, 'is-to', true); if (to) haptic(8); } const [x, y] = toWorldS(p.x, p.y); W.thread(g.tie, { c: d.threadColour() }, A, to ? knotOf(to) : { x, y, r: 0, s: 32, key: 'pin-red' }); }
    function untie(g) { if (g.tie) g.tie.remove(); mark(g.over, 'is-to', false); if (g.go) { from(null); d.onThread(2); } }
    function tieEnd(g) { const over = g.over; untie(g); if (over && alive(items().get(over))) join(g.it.id, over); }
    function quit() { if (mode === 'pick') { M.stop(); ring.hidden = true; } const was = mode, flat = was === 'draw' && b && isFit(); from(null); mode = ''; stage.dataset.mode = ''; knobBox.remove(); if (flat) fit(240); }
    function setMode(m, first) { drop(); const flat = b && isFit(); quit(); mode = m; stage.dataset.mode = m; if (flat && m === 'draw') fit(240); if (m === 'thread') { from(first || null); knobs(); } if (m === 'pick') M.start(first || []); }

    /* ══ several at once, and the lines that help ══ */
    const guide = P.createGuide({ root: d.root, items: () => heap(), box: (it) => spread(it), cam: () => cam, size: () => [b.w, b.h] });
    const M = P.createMany({ root: d.root, items, node: (id) => nodes.get(id), mode: () => mode, corners, covers, toScreen, toWorld: (x, y) => toWorldS(x, y), cam: () => cam, size: () => [b.w, b.h], ring, env, pieceAt, fillAt: (x, y) => jar.under(x, y), keep, scaled, snapTurn: (r, one) => (one ? snap(r) : +r.toFixed(1)), retie, tiesOf, change, top, mid: () => mid(), pt, guide, me: d.me, say: d.say, onPick: d.onPick, busy: (v) => d.onDrag(v) });

    /* ══ what the tools do ══ */
    const act = {
        remove(id) { const it = items().get(id), l = [[id, null], ...tiesOf(id).map((x) => [x.id, null])], n = nodes.get(id); if (!it) return; drop(); if (n && n.firstChild && !P.calm() && it.k !== 'thread') { const c = n.cloneNode(true); c.style.pointerEvents = 'none'; layer.append(c); c.firstChild.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(40px) rotate(6deg) scale(.86)', opacity: 0 }], { duration: 260, easing: 'ease-in', fill: 'forwards' }).finished.finally(() => c.remove()); } change(l); },
        copy(id) { const it = items().get(id), o = { ...it }; for (const k of ['id', 'm', 're', 'own', 'del', 'lock']) delete o[k]; if (it.k === 'photo' || it.k === 'voice') delete o.t; add({ ...o, t: Date.now(), by: it.k === 'voice' ? it.by : d.me(), x: clamp(it.x + 34, 20, b.w - 20), y: clamp(it.y + 34, 20, b.h - 20), z: top() + 1 }); },
        layer: layerBy, set(id, v, o) { change([[id, v]], o); }
    };
    function keys(e) {
        if (!b || still) return false; const cmd = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(); if (editing) { if (e.key === 'Escape') { endEdit(); return true; } return false; }
        if (cmd && k === 'z') { e.shiftKey ? redo() : undo(); return true; } if (cmd && k === 'y') { redo(); return true; } if (e.key === '0' && !cmd) { fit(); return true; } if ((e.key === '+' || e.key === '=') && !cmd) { zoomBy(1.3); return true; } if (e.key === '-' && !cmd) { zoomBy(1 / 1.3); return true; }
        if (e.key === 'Escape' && (sel || mode)) { if (mode) { const m = mode; quit(); d.onMode(m); } else drop(); return true; }
        if (cmd && k === 'a' && !e.target.closest('input,textarea')) { if (mode !== 'pick') { setMode('pick'); d.onMode('pick'); } M.all(); return true; }
        if (mode === 'pick') { const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (e.key === 'Delete' || e.key === 'Backspace') { d.dropMany(); return true; } if (cmd && k === 'd') { M.copy(); return true; } if (by && M.size()) { const q = e.shiftKey ? 24 : 4; M.nudge(by[0] * q, by[1] * q); return true; } return false; }
        if (!sel) { const n = document.activeElement && document.activeElement.closest('.pw-piece'); if (n && (e.key === 'Enter' || e.key === ' ')) { const it = items().get(n.dataset.id); if (it.k === 'patch') d.open(it.of, it); else select(it.id); return true; } return false; } const it = items().get(sel);
        if (e.key === 'Delete' || e.key === 'Backspace') { if (!it.lock && it.k !== 'patch') act.remove(sel); return true; } if (cmd && k === 'd') { if (it.k !== 'patch' && it.k !== 'thread') act.copy(sel); return true; } if (e.key === 'Enter' && !e.target.closest('.pw-tools')) { if (it.k === 'slot') d.fill(it); else if (it.k === 'patch') d.open(it.of, it); else if (it.k === 'voice') d.play(it); else edit(sel); return true; }
        if ((e.key === ']' || e.key === '[') && !cmd && !it.lock && it.k !== 'thread' && !e.target.closest('.pw-tools')) { const [to, n] = layerBy(sel, e.key === ']' ? 1 : -1); d.say(n < 2 ? 'Nothing is over or under it.' : `Layer ${to + 1} of ${n}`); return true; }
        const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (by && !it.lock && it.x != null && !e.target.closest('.pw-tools,.pw-dot')) { const q = e.shiftKey ? 24 : 4; change([[sel, { x: it.x + by[0] * q, y: it.y + by[1] * q }]], { tag: 'key:' + sel }); return true; } return false;
    }
    return {
        show, warm, sync, far, select, drop, edit, endEdit, add, addMany, room, change, undo, redo, fit, fitCam, glide, goTo, camOn, resize, zoomBy, setMode, quit, wordIn, act, keys, view, widthFor, env, world, H, pens, colours, colourNow, real, trim, many: M, guide, tiesOf, dress, put, area, layersOf: (id) => layersOf(items().get(id)).map((x) => x.id), knotAt: (id) => { const k = knotOf(items().get(id)); return toScreen(k.x, k.y); },
        board: () => b, node: (id) => nodes.get(id), get sel() { return sel; }, get mode() { return mode; }, get cam() { return cam; }, set cam(c) { cam = c; put(); }, get fitS() { return fitS; }, sizeNow, isFit: () => isFit(), busy: () => !!grab || !!editing, editing: () => !!editing,
        setLook(id) { b.look = id; b.lookAt = Math.max(Date.now(), (b.lookAt || 0) + 1); dress(); items().forEach((it) => { if (alive(it) && nodes.get(it.id) && it.k !== 'ink') draw(it); }); tieAll(); d.store.touched(b, []); if (isFit()) fit(0); changed(); }, relook() { dress(); items().forEach((it) => { if (alive(it) && it.k !== 'ink') draw(it); }); tieAll(); },
        repatch() { items().forEach((it) => { if (it.k === 'patch' && nodes.get(it.id)) draw(it); }); }, hush(on) { still = on; if (on) drop(); }, layers: { ink, ties, layer }, toScreen, sees(it) { const n = nodes.get(it.id); if (!n) return true; const a = area(), [x, y] = it.x != null ? toScreen(it.x, it.y) : [a.w / 2, a.h / 2]; return x > 0 && x < a.w && y > 60 && y < a.h - 60; },
        /* bring a piece above whatever covers the lower part of the screen */
        showAbove(it) { const n = nodes.get(it.id); if (!n) return; const a = area(), y = toScreen(it.x, it.y)[1], h = spread(it).h * cam.s, lo = a.t + a.ih; if (y + h > lo || y - h < 60) glide({ ...cam, y: cam.y + clamp(a.t + a.ih / 2 - y, -1e4, 1e4) }, 260); },
        repaint() { items().forEach((it) => { if (alive(it) && it.k === 'text' && nodes.get(it.id)) { nodes.get(it.id)._arc = ''; W.paint(nodes.get(it.id), it, env); } }); ringAt(); }, close() { drop(); quit(); cancelAnimationFrame(fly); goal = null; held = 0; b = null; nodes.clear(); layer.replaceChildren(); }
    };
};
