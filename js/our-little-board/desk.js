/* ─── Our Little Board: the two low sheets, and what is new ───
   Decorate: the theme, the frame, lights and what hangs along the edges.
   Words: how a piece of writing looks. Both leave the board in sight, so you
   see each change where it happens. */
OurBoard.createDesk = function createDesk(h) {
    'use strict';
    const P = OurBoard, W = P.pieces, T = P.trim, { el, haptic, icon: I } = P, { board, sheet, colour, when } = h; let tab = 'theme', side = 0, wtab = 'style', again_ = null;
    const chip = (label, on, run, cls = '') => { const b = el('button', cls + (on ? ' is-on' : '')); b.type = 'button'; b.textContent = label; b.setAttribute('aria-pressed', String(!!on)); b.addEventListener('click', () => { haptic(5); run(); }); return b; }, row = (cls, l) => { const r = el('div', cls); r.append(...l); return r; }, head = (t) => { const x = el('h3'); x.textContent = t; return x; }, soft = (t) => { const p = el('p', 'pw-soft'); p.textContent = t; return p; };
    const tile = (label, on, run, art) => { const b = el('button', on ? 'is-on' : ''); b.type = 'button'; b.setAttribute('aria-pressed', String(!!on)); const s = el('span'); s.textContent = label; b.append(art, s); b.addEventListener('click', () => { haptic(8); run(); }); return b; };
    /* a line to slide along, with its number at the end */
    function slider({ label, min, max, step = 1, value, say = String, run, done }) { const r = el('div', 'pw-slide', '<input type="range"><output></output>'), i = r.firstChild, o = r.lastChild, put = () => { o.textContent = say(+i.value); i.style.setProperty('--v', (i.value - min) / (max - min) * 100 + '%'); }; Object.assign(i, { min, max, step, value }); i.setAttribute('aria-label', label); put(); i.addEventListener('input', () => { put(); run(+i.value); }); if (done) i.addEventListener('change', () => done()); return r; }
    /* round colours in a row, and one that opens every colour */
    function swatches(l, now, pick, title, any) {
        const own = P.isHex(now) && !l.some((x) => x[0] === now), r = row('pw-sw', l.map(([v, c, n]) => { const b = el('button', 'pw-ink' + (now === v ? ' is-on' : '')); b.type = 'button'; b.title = n; b.setAttribute('aria-label', n); b.style.setProperty('--c', c); b.addEventListener('click', () => { haptic(5); pick(v); }); return b; }));
        const b = el('button', 'pw-ink is-any' + (own ? ' is-on' : '')); b.type = 'button'; b.title = 'Any colour'; b.setAttribute('aria-label', 'Any colour'); if (own) b.style.setProperty('--c', now); b.addEventListener('click', () => colour.pick({ title, value: own ? now : any || (l.find((x) => x[0] === now) || l[1] || l[0])[1], onInput: (c) => pick(c, true), onDone: () => pick(null) })); r.append(b); return r;
    }

    /* ══ Decorate ══ */
    const trim = () => board.trim() || {}, put = (v, tag) => { const t = board.trim(); board.change([['dress', t ? v : { k: 'dress', x: 0, y: 0, t: Date.now(), by: h.me(), ...v }]], tag ? { tag } : {}); };
    function decorate(to) {
        if (to) tab = to; sheet('Decorate', null, (b) => {
            const chips = el('div', 'pw-chips'), hold = el('div'); b.append(chips, hold); const show = (same) => { const y = same ? b.scrollTop : 0, sc = same && hold.querySelector('.pw-tiles') ? hold.querySelector('.pw-tiles').scrollLeft : 0; chips.replaceChildren(...[['theme', 'Theme'], ['frame', 'Frame'], ['lights', 'Lights'], ['edges', 'Edges']].map(([k, n]) => chip(n, tab === k, () => { tab = k; show(); }))); hold.replaceChildren(); ({ theme, frame, lights: () => along(hold, 'lt', T.LIGHTS, show), edges: () => along(hold, 'dc', T.EDGES, show) })[tab](hold, show); b.scrollTop = y; const l = hold.querySelector('.pw-tiles'); if (l) l.scrollLeft = sc; }; show(); again_ = show;
        }); if (tab === 'frame' && again_) again_(true);        // now the board has the size it keeps while the sheet is open
    }
    function theme(b, again) {
        const g = el('div', 'pw-looks pw-tiles'), all = Object.entries(P.LOOKS); all.forEach(([id, L], n) => { const on = board.board().look === id, i = el('i'); i.style.background = `${L.base} url(${P.DIR}looks.webp) 0 ${n / (all.length - 1) * 100}%/100% ${all.length * 100}%`; const x = tile(L.name, on, () => { board.setLook(id); again(true); }, i); x.dataset.edge = L.edge; x.dataset.look = id; g.append(x); }); b.append(g, soft(`You both see the same theme, frame and lights. Each week, month and year has its own.`));
    }
    /* each picture is the real corner of your board, as large as you see it above the sheet, so a frame is as thick here as there */
    function frame(b, again) {
        const d = trim(), now = T.FRAMES[d.f] ? d.f || '' : '', look = board.board().look, L = P.LOOKS[look], g = el('div', 'pw-tiles is-frames'), art = []; Object.entries(T.FRAMES).forEach(([id, [name]]) => { const c = el('canvas'); art.push([id, c]); g.append(tile(name, now === id, () => { put(id ? { f: id, ...(id === 'paint' && !d.fc ? { fc: '#fdfcf9' } : {}) } : { f: undefined }); again(true); }, c)); });
        async function corner(id, c) {
            const t = trim(), f = id ? T.frameOf({ f: id, fc: t.fc || (id === 'paint' ? '#fdfcf9' : ''), fw: t.fw, fe: t.fe }) : T.themeFrame(look, t), e = f && f.e ? f.e : 0, wide = c.clientWidth || 104, high = Math.round(wide * .72), q = Math.min(3, devicePixelRatio || 1), k = board.fitS * q, B = board.board(), o = el('canvas'); o.width = Math.round(wide * q); o.height = Math.round(high * q); const x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.scale(k, k); x.translate(e, e); x.fillStyle = L.base; x.fillRect(0, 0, B.w, B.h);
            if (L.tile) try { const im = await P.pic(`${P.DIR + L.tile}.webp`); if (L.at) { const a = L.at, r = a * im.height / im.width; for (let y = 0; y * k < o.height; y += r) for (let u = 0; u * k < o.width; u += a) x.drawImage(im, u, y, a + .6, r + .6); } else { const m = Math.max(B.w / im.width, B.h / im.height); x.drawImage(im, (B.w - im.width * m) / 2, (B.h - im.height * m) / 2, im.width * m, im.height * m); } } catch (m) { /* the plain colour is fine */ }
            await T.paintFrame(x, B.w, B.h, f); c.width = o.width; c.height = o.height; c.getContext('2d').drawImage(o, 0, 0);
        }
        let soon = 0; const all = () => art.forEach(([id, c]) => corner(id, c)), live = () => { clearTimeout(soon); soon = setTimeout(() => { if (g.isConnected) all(); }, 60); }; b.append(g); all();
        if (now !== 'none') { const e = now ? T.frameOf(d).e : T.themeFrame(look, d).e; b.append(head('How thick'), slider({ label: 'How thick the frame is', min: T.THICK[0], max: T.THICK[1], value: e, run: (v) => { put({ fe: v }, 'fe'); live(); } }), soft('These are corners of your board, just as thick as you will see them.')); }
        if (now === 'paint') b.append(head('Its colour'), swatches(T.PAINTS.map(([c, n]) => [c, c, n]), d.fc || '#fdfcf9', (c, on) => { if (c) put({ fc: c }, on ? 'fc' : ''); if (!on) again(true); }, 'Colour of the frame'));
    }
    /* lights and garlands: first which side, then what hangs there */
    function along(b, field, KINDS, again) {
        const d = trim(), on = [0, 1, 2, 3].map((i) => (d[field] || [])[i] || ''), names = ['All round', 'Top', 'Right', 'Bottom', 'Left'], now = side ? on[side - 1] : on.every((x) => x === on[0]) ? on[0] : null, set = (k) => { const l = side ? on.map((x, i) => (i === side - 1 ? k : x)) : [k, k, k, k]; put({ [field]: l.some(Boolean) ? l : undefined }); again(true); };
        b.append(row('pw-seg pw-sides', names.map((n, i) => chip(n, side === i, () => { side = i; again(true); }, i && on[i - 1] ? 'has' : '')))); const g = el('div', 'pw-tiles'), none = el('i', 'pw-none'); g.append(tile('Nothing', now === '', () => set(''), none)); Object.entries(KINDS).forEach(([k, n]) => { const i = el('i'); T.sample(k, d.tone).then((c) => i.append(c), () => {}); g.append(tile(n, now === k, () => set(k), i)); }); b.append(g);
        if (field === 'lt') b.append(head('Their light'), row('pw-seg', [...Object.entries(T.TONES).map(([k, [n]]) => chip(n, (T.TONES[d.tone] ? d.tone : 'warm') === k, () => { put({ tone: k }); again(true); })), el('u'), chip('Twinkling', !d.still, () => { put({ still: d.still ? undefined : 1 }); again(true); })]));
    }

    /* ══ Words ══ */
    function words(id, to) {
        wtab = to || wtab; const cur = () => board.board() && board.board().items.get(id), set = (v, tag) => board.act.set(id, v, tag ? { tag: tag + id } : {}); sheet('Your words', id, (b) => {
            const chips = el('div', 'pw-chips'), hold = el('div'); b.append(chips, hold); const show = (same) => { const it = cur(); if (!it || it.del) return; const y = same ? b.scrollTop : 0; chips.replaceChildren(...[['style', 'Style'], ['font', 'Handwriting'], ['colour', 'Colour'], ['curve', 'Curve']].map(([k, n]) => chip(n, wtab === k, () => { wtab = k; show(); }))); hold.replaceChildren(); const L = P.LOOKS[board.board().look], look = W.WORDS[it.look] ? it.look : 'plain';
                if (wtab === 'style') { const g = el('div', 'pw-tiles is-words'); Object.entries(W.WORDS).forEach(([k, [n]]) => { const i = el('i'); i.style.background = L.base; const s = W.build({ ...it, id: 'w' + k, x: 0, y: 0, r: 0, s: 'Love', fs: k === 'label' ? 36 : 40, mw: 300, look: k, ec: k === look ? it.ec : undefined, arc: 0, lock: 0, re: undefined }, board.env); i.append(s); g.append(tile(n, look === k, () => { set({ look: k, ...(k === look ? {} : { ec: undefined }) }); show(true); }, i)); }); hold.append(g); }
                if (wtab === 'font') { const g = el('div', 'pw-fonts'), f0 = it.font || "'Caveat', cursive"; if (look === 'label') hold.append(soft('Label tape has its own printed letters.')); P.FONTS.forEach(([f, n]) => { const x = chip(n, f0 === f, () => { h.lastFont(f); set({ font: f }); show(true); }); x.style.fontFamily = f; x.style.fontSize = 1.42 * P.fit(f) + 'rem'; g.append(x); }); hold.append(g); }
                if (wtab === 'colour') { const pick = (key, tag) => (c, live) => { if (c !== null) set({ [key]: c || undefined }, live ? tag : ''); if (!live) show(true); }; hold.append(head(look === 'label' ? 'The tape' : 'The words'), swatches(P.INKS.map(([c, n]) => [c, c || W.auto({ ...it, color: '' }, board.env), n]), it.color || '', pick('color', 'col'), 'Colour of the words')); const two = { outline: 'The outline', high: 'The marker', shadow: 'The shadow', block: 'The block behind', glow: 'The glow' }[look]; if (two) { const base = W.second({ ...it, look, ec: '' }, W.auto(it, board.env)); hold.append(head(two), swatches([['', base, 'To suit the words'], ...[['#fffaf0', 'White'], ['#f8dc72', 'Yellow'], ['#f6b7ab', 'Pink'], ['#bfe0c2', 'Mint'], ['#b7d8ea', 'Sky'], ['#7d3340', 'Wine'], ['#33261f', 'Dark']].filter((x) => x[0] !== base).map(([c, n]) => [c, c, n])], it.ec || '', pick('ec', 'ec'), two)); } }
                if (wtab === 'curve') { if (!W.bendable(it)) { hold.append(soft('The highlighter, label tape and paper strips stay straight. Choose another style to curve the words.')); return; } const r = el('div', 'pw-curve', `<svg viewBox="0 0 48 24"><path d="M6 6C16 21 32 21 42 6"/></svg><input type="range" min="-100" max="100" step="1" aria-label="Curve of the words"><svg viewBox="0 0 48 24"><path d="M6 19C16 4 32 4 42 19"/></svg>`), i = r.children[1], z = chip('Straight', !it.arc, () => { set({ arc: undefined }); show(true); }); i.value = it.arc || 0; i.addEventListener('input', () => { let v = +i.value; if (Math.abs(v) < 5) { if (v) haptic(3); v = 0; } z.classList.toggle('is-on', !v); set({ arc: v || undefined }, 'arc'); }); hold.append(r, row('pw-seg is-mid', [z])); if ((it.s || '').includes('\n')) hold.append(soft('On a curve the words stand in one line.')); }
                b.scrollTop = y; }; show();
        });
    }
    return { decorate, words, swatches, slider };
};

/* ─── what the other one put up since you last looked ───
   Kept only on this device: for each board, how new the newest thing was. */
OurBoard.createNews = function createNews(h) {
    'use strict';
    const P = OurBoard, { el } = P, NAME = 'oluBoardSeen', { board, store, me } = h; let all = null, list = [], at = -1; try { all = JSON.parse(localStorage.getItem(NAME)); } catch (e) { /* begin again */ } if (!all || !(all.from > 0) || !all.k) { all = { from: Date.now(), k: {} }; keep(); }
    function keep() { const l = Object.entries(all.k); if (l.length > 90) all.k = Object.fromEntries(l.sort((a, z) => z[1][1] - a[1][1]).slice(0, 70)); try { localStorage.setItem(NAME, JSON.stringify(all)); } catch (e) { /* only for this visit */ } }
    const seen = (k) => all.k[k] || [all.from, all.from], theirs = (it) => it.by && it.by !== me(), chip = h.chip;
    /* did the other one change this board after you left it? */
    const has = (k) => { const r = store.row(k); return !!r && !!r.by && r.by !== me() && r.at > seen(k)[1]; };
    function mark(b) { if (!b) return; let t = seen(b.key)[0]; board.real().forEach((it) => { if (theirs(it) && it.t > t) t = it.t; }); const r = store.row(b.key); all.k[b.key] = [t, Math.max(Date.now(), (r && r.at) || 0)]; keep(); }
    const glow = (id, on) => { const n = board.node(id); if (n) n.classList.toggle('is-new', on); };
    function paint() { list = list.filter((id) => { const it = board.board() && board.board().items.get(id); return it && !it.del; }); if (!list.length) { chip.hidden = true; at = -1; return; } const n = list.length; chip.hidden = false; chip.firstChild.lastChild.textContent = at >= 0 ? `${at + 1} of ${n} from ${h.name()}` : `${n} new from ${h.name()}`; chip.firstChild.title = at < 0 ? 'Show me' : at < n - 1 ? 'Show the next one' : 'See the whole board'; }
    function add(ids) { let ink = 0; ids.forEach((id) => { const it = board.board().items.get(id); if (!it || it.del || !theirs(it) || /^(thread|dress)$/.test(it.k) || list.includes(id)) return; if (it.k === 'ink') { glow(id, true); if (ink++) return; } list.push(id); glow(id, true); }); paint(); }
    function opened() { clear(); const b = board.board(), t = seen(b.key)[0]; add(board.real().filter((it) => theirs(it) && it.t > t).sort((a, z) => a.t - z.t).map((it) => it.id)); return list.length; }
    function clear() { h.root.querySelectorAll('.is-new').forEach((n) => n.classList.remove('is-new')); list = []; at = -1; chip.hidden = true; }
    function touched(id) { const n = board.node(id); if (!n || !n.classList.contains('is-new')) return; n.classList.remove('is-new'); const i = list.indexOf(id); if (at < 0 && i >= 0) { list.splice(i, 1); paint(); } }
    chip.firstChild.addEventListener('click', () => { at++; if (at >= list.length) { clear(); board.fit(); return; } const it = board.board().items.get(list[at]); if (!it) { paint(); return; } if (it.x != null) board.goTo(it); else board.fit(); paint(); }); chip.lastChild.addEventListener('click', clear);
    return { has, mark, opened, add, clear, touched, count: () => list.length };
};
