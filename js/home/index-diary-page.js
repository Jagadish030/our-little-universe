/* ─── One page of the diary ───
   A page is always 340 units wide, whatever the screen, and --u is how big a
   unit is on this one. So the words break in the same places and everything
   stays exactly where it was put, on a phone and on a computer.

   The writing is one piece of text. Photos, extra text and voices are pieces
   that lie anywhere on the page. A piece either has the writing go around it
   or simply lies on top. Going around works line by line: for every line the
   pieces touch, two empty floats take up the room they need. */
window.createOluDiaryPage = function createOluDiaryPage(d) {
    'use strict';
    const C = d.craft, W = 340, LEFT = 27, WIDE = 290, TOP = 92, LINE = 30;
    const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), num = (v, or) => (isFinite(v) && v !== null && v !== '' ? +v : or);

    /* what a piece is, and its words for the search and the contents */
    const kindOf = (it) => it.kind || (it.text != null ? 'text' : 'photo');
    const rowsOf = (it) => { try { const l = JSON.parse(it.text); if (Array.isArray(l) && l.length) return l.map((r) => [r[0] ? 1 : 0, String(r[1] || '')]); } catch (e) { /* a new list */ } return [[0, '']]; };
    const words = (t) => (!t.kind ? t.text || '' : t.kind === 'list' ? rowsOf(t).map((r) => r[1]).join(', ') : '');
    const EDIT = '.dy-t,.dy-title,.dy-li,.dy-line', newId = () => Math.random().toString(36).slice(2, 8);

    /* ── saved shapes: pages from before used shares of the page and a scale ── */
    function tidy(entry) {
        entry.images = (entry.images || []).map((x, i) => {
            const it = typeof x === 'string' ? { url: x } : x;
            it.w = clamp(num(it.w, 108 * num(it.scale, 1.1)), 40, 330); it.x = num(it.x, num(it.xr, .3 + (i % 2) * .4) * W); it.y = num(it.y, num(it.yr, .6) * 500); it.rot = num(it.rot, 0);
            delete it.xr; delete it.yr; delete it.scale; if (!it.ar) it.ar = it.kind === 'voice' ? .23 : 1; return it;
        });
        entry.text_blocks = (entry.text_blocks || []).filter(Boolean).map((t) => {
            if (t.kind) return t;
            t.size = clamp(num(t.size, 21 * num(t.scale, 1)), 10, 72); t.w = clamp(num(t.w, 150), 50, 330); t.x = num(t.x, num(t.xr, .5) * W); t.y = num(t.y, num(t.yr, .4) * 500); t.rot = num(t.rot, 0);
            delete t.xr; delete t.yr; delete t.scale; return t;
        });
        return entry;
    }

    /* ── plain text in and out of an editable box ── */
    function raw(box) {
        let s = '';
        (function walk(n) { n.childNodes.forEach((c) => { if (c.nodeType === 3) s += c.data; else if (c.nodeName === 'BR') s += '\n'; else { if (/^(DIV|P|LI)$/.test(c.nodeName) && s && !s.endsWith('\n')) s += '\n'; walk(c); } }); })(box);
        return s.replace(/\u00a0/g, ' ');
    }
    const read = (box) => raw(box).replace(/\n$/, '');
    function write(box, s) { box.textContent = s ? (s.endsWith('\n') ? s + '\n' : s) : ''; }
    function editable(box) {
        box.contentEditable = 'plaintext-only'; if (box.contentEditable !== 'plaintext-only') box.contentEditable = 'true';
        box.spellcheck = true; box.setAttribute('role', 'textbox'); box.setAttribute('aria-multiline', 'true');
        box.addEventListener('paste', (e) => { const t = (e.clipboardData || {}).getData && e.clipboardData.getData('text/plain'); if (t == null) return; e.preventDefault(); document.execCommand('insertText', false, t); });
        box.addEventListener('drop', (e) => e.preventDefault());
    }
    function caretAt(box, x, y) {
        box.focus({ preventScroll: true }); let r = null;
        try { if (document.caretRangeFromPoint) r = document.caretRangeFromPoint(x, y); else if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(x, y); if (p) { r = document.createRange(); r.setStart(p.offsetNode, p.offset); } } } catch (e) { r = null; }
        const s = getSelection(); if (!r || !box.contains(r.startContainer)) { r = document.createRange(); r.selectNodeContents(box); r.collapse(false); } r.collapse(true); s.removeAllRanges(); s.addRange(r);
    }

    /* ── the little bar over the piece you are working on ── */
    const bar = el('div', 'dy-tools'); bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Change this piece'); bar.hidden = true; d.host.append(bar);
    let sel = null;                                          // { sheet, it, node }
    function place() {
        if (!sel || bar.hidden) return;
        const r = sel.node.getBoundingClientRect(), s = sel.sheet.scroll.getBoundingClientRect(), w = bar.offsetWidth, h = bar.offsetHeight;
        const up = r.top - h - 16, top = up > 6 ? up : Math.min(innerHeight - h - 8, r.bottom + 24);
        bar.style.transform = `translate(${Math.round(clamp(r.left + r.width / 2 - w / 2, 6, innerWidth - w - 6))}px,${Math.round(clamp(top, 6, innerHeight - h - 6))}px)`; bar.classList.toggle('is-away', r.bottom < s.top || r.top > s.bottom);
    }
    function tool(ic, label, run, on) { const b = el('button', 'dy-tool' + (on ? ' is-on' : ''), ic); b.type = 'button'; b.title = label; b.setAttribute('aria-label', label); b.addEventListener('pointerdown', (e) => e.stopPropagation()); b.addEventListener('click', (e) => { e.stopPropagation(); run(b); }); return b; }
    const FRAMES = [['tape', 'Taped down'], ['print', 'White border'], ['plain', 'No border'], ['round', 'Circle']];
    function fillBar() {
        if (!sel) return; const { sheet, it, node } = sel, kind = kindOf(it), I = C.icon, redo = () => { sheet.paint(node, it); sheet.flow(); sheet.save(it); fillBar(); place(); };
        const l = [];
        if (kind === 'photo') {
            l.push(tool(I('frame'), 'Border', (b) => OluLists.pop(b, { label: 'Border', value: it.frame || 'tape', options: FRAMES, pick: (v) => { it.frame = v; redo(); } })));
            l.push(tool(I('caption'), 'Write a line under it', () => sheet.caption(it, node), !!it.line)); l.push(tool(I('crop'), 'Crop', () => sheet.crop(it, node), !!it.crop));
            l.push(tool(I('stack'), 'Stack of photos', (b) => { const n = sheet.stackable(it), o = [['add', 'Add photos here']]; if (n) o.push(['all', n === 1 ? 'Stack with the other photo' : `Stack with the other ${n} photos`]); if (it.st) o.push(['spread', 'Lay them out again']); OluLists.pop(b, { label: 'Stack', value: '', options: o, pick: (v) => (v === 'add' ? d.morePhotos(sheet, it) : v === 'all' ? sheet.stack(it) : sheet.spread(it)) }); }, !!it.st));
            l.push(tool(I('big'), 'See it large', () => d.big(it, node)));
        }
        if (kind === 'text' || kind === 'list') {
            l.push(tool('<b>Aa</b>', 'Handwriting', (b) => OluLists.pop(b, { label: 'Handwriting', value: it.font, options: C.FONTS.map(([v, n]) => [v, n, `font-family:${v};font-size:1.08rem`]), pick: (v) => { it.font = v; redo(); } })));
            if (kind === 'text') { const next = { left: 'center', center: 'right', right: 'left' }, al = it.align || 'center'; l.push(tool(I(al), 'Line up: ' + al, () => { it.align = next[al]; redo(); })); }
            const dots = el('span', 'dy-inks'); C.INKS.forEach((c, i) => { const b = tool('', ['Brown', 'Blue', 'Red', 'Green', 'Amber', 'Cream'][i] + ' ink', () => { it.color = c; redo(); }, it.color === c); b.className = 'dy-ink' + (it.color === c ? ' is-on' : ''); b.style.setProperty('--c', c); dots.append(b); }); l.push(dots);
        }
        l.push(tool(I(it.over ? 'over' : 'around'), it.over ? 'Lies on top of your writing. Tap so the writing goes around it' : 'Your writing goes around it. Tap so it lies on top', () => { it.over = !it.over; redo(); d.say(it.over ? 'It lies on top of your writing now.' : 'Your writing goes around it now.'); }, !it.over));
        if (kind === 'title') { if (it.moved) { const b = tool('Put back', 'Put the title back at the top', () => sheet.titleHome()); b.classList.add('is-word'); l.push(b); }; bar.replaceChildren(...l); return; }
        if (kind === 'sticker') l.push(tool(I('copy'), 'One more like this', () => sheet.add({ kind: 'sticker', text: it.text, w: it.w, rot: -(it.rot || 0), over: it.over, x: clamp(it.x + 24, 20, W - 20), y: it.y + 24 })));
        if (kind === 'mine') l.push(tool(I('copy'), 'One more like this', () => d.again(it)));
        if (sheet.count() > 1) l.push(tool(I('front'), 'Bring to the front', () => { sheet.toFront(it, node); }));
        const x = tool(I('bin'), 'Remove', () => sheet.remove(it, node)); x.classList.add('is-bin'); l.push(x); bar.replaceChildren(...l);
    }
    function select(sheet, it, node) {
        if (sel && sel.node === node) { place(); return; } drop(); sel = { sheet, it, node }; node.classList.add('is-sel'); bar.hidden = false; fillBar(); place();
    }
    function drop() { if (!sel) return; const s = sel; sel = null; s.node.classList.remove('is-sel'); bar.hidden = true; const t = s.node.querySelector('.dy-t'); if (t) { if (t === document.activeElement) t.blur(); if (!s.it.text && s.node.isConnected) s.sheet.remove(s.it, s.node, true); } if (s.node._tidy) s.node._tidy(); }
    addEventListener('resize', place);
    /* the Move button for the page's own writing */
    const lifter = el('button', 'dy-lifter', C.icon('move') + '<span></span>'); lifter.type = 'button'; lifter.hidden = true; d.host.append(lifter); const hush = () => { lifter.hidden = true; };
    lifter.addEventListener('pointerdown', (e) => e.preventDefault()); lifter.addEventListener('click', () => { if (lifter._run) lifter._run(); });

    function make(entry, look) {
        tidy(entry);
        const page = el('article', 'dy-page'), scroll = el('div', 'dy-scroll'), paper = el('div', 'dy-paper'), head = el('header', 'dy-head'), title = el('input', 'dy-title'), flow = el('div', 'dy-flow'), room = el('div', 'dy-room'), body = el('div', 'dy-body'), layer = el('div', 'dy-pieces');
        const date = el('time', 'dy-date'), star = el('button', 'dy-star', C.icon('star')), stamp = el('button', 'dy-stamp'), nodes = new Map(), HOME = { kind: 'title', x: 131, y: 61, w: 208, size: 28, rot: 0, over: false }, was = (entry.page_style || {}).title, name = { ...HOME, ...(was || {}), moved: !!was }; star.type = stamp.type = 'button';
        title.type = 'text'; title.maxLength = 80; title.placeholder = 'Dear diary'; title.setAttribute('aria-label', 'Title'); title.autocomplete = 'off'; body.setAttribute('aria-label', 'Your writing'); body.dataset.hint = entry._still ? '' : d.things.question(entry.entry_date); if (entry._still) title.placeholder = '';
        head.append(date, star, stamp); flow.append(room, body); paper.append(head, flow, layer); scroll.append(paper); page.append(scroll);
        const u = () => entry._u || d.unit(), still = !!entry._still, read_ = !!entry._bad || still, S = { el: page, scroll, entry, body, title };
        editable(body); if (read_) { body.contentEditable = 'false'; title.disabled = true; page.classList.add(still ? 'is-still' : 'is-bad'); }

        /* ── the room the pieces need, line by line ── */
        function flowNow() {
            const lines = [], pad = 7;
            nodes.forEach((node, it) => {
                if (it.over) return; const a = (it.rot || 0) * Math.PI / 180, w = it.w, h = node.offsetHeight / u(), bw = Math.abs(w * Math.cos(a)) + Math.abs(h * Math.sin(a)) + pad * 2, bh = Math.abs(w * Math.sin(a)) + Math.abs(h * Math.cos(a));
                const x0 = it.x - bw / 2 - LEFT, x1 = x0 + bw, y0 = it.y - bh / 2 - TOP - 1, y1 = y0 + bh + 2; if (x1 < 0 || x0 > WIDE) return;
                for (let i = Math.max(0, Math.floor((y0 + 5) / LINE)); i < Math.ceil((y1 - 6) / LINE); i++) (lines[i] = lines[i] || []).push([Math.max(0, x0), Math.min(WIDE, x1)]);
            });
            const out = []; let last = null;
            for (let i = 0; i < lines.length; i++) {
                let L = 0, R = 0;
                if (lines[i]) {
                    let at = 0, best = [0, 0]; lines[i].sort((p, q) => p[0] - q[0]).concat([[WIDE, WIDE]]).forEach(([p, q]) => { if (p - at > best[1] - best[0]) best = [at, p]; at = Math.max(at, q); });
                    if (best[1] - best[0] < 80) { L = WIDE; R = 0; } else { L = Math.round(best[0]); R = Math.round(WIDE - best[1]); }
                }
                if (last && last.L === L && last.R === R) last.n++; else out.push(last = { L, R, n: 1 });
            }
            const key = out.map((o) => `${o.L},${o.R},${o.n}`).join(';');
            if (key !== room._key) { room._key = key; room.replaceChildren(...out.flatMap((o) => { const a = el('i', 'dy-l'), b = el('i', 'dy-r'); a.style.cssText = `width:calc(var(--u)*${o.L});height:calc(var(--u)*${o.n * LINE})`; b.style.cssText = `width:calc(var(--u)*${o.R});height:calc(var(--u)*${o.n * LINE})`; return [a, b]; })); }
            tall();
        }
        function tall() {
            const k = u(); let low = TOP + body.offsetHeight / k + 76; nodes.forEach((n, it) => { low = Math.max(low, it.y + n.offsetHeight / k / 2 + 46); }); low = Math.max(low, ink.lowest() + 40);
            paper.style.height = `max(100%, calc(var(--u)*${Math.ceil(low)}))`; body.classList.toggle('is-empty', !body.textContent && !(entry.text_blocks || []).some((t) => t.kind !== 'sticker'));
        }
        let soon = 0; const flowSoon = () => { if (!soon) soon = requestAnimationFrame(() => { soon = 0; if (page.isConnected) flowNow(); }); };

        /* ── drawing the pieces ── */
        const listOf = (it) => (it === name ? 'page_style' : it.text != null ? 'text_blocks' : 'images');
        function paint(node, it) {
            node.style.left = `calc(var(--u)*${it.x})`; node.style.top = `calc(var(--u)*${it.y})`; node.style.width = `calc(var(--u)*${it.w})`; node.style.setProperty('--rot', (it.rot || 0) + 'deg'); node.classList.toggle('is-over', !!it.over);
            if (it === name) { title.style.fontSize = `calc(var(--u)*${it.size}*var(--fit))`; title.style.height = `calc(var(--u)*${(it.size * 1.5).toFixed(1)})`; }
            else if (it.kind === 'sticker') node.style.setProperty('--ar', (1 / (d.things.get(it.text) || { ar: 1 }).ar).toFixed(4));
            else if (it.kind === 'mine') node.style.setProperty('--ar', (1 / it.ar).toFixed(4));
            else if (listOf(it) === 'text_blocks') { const t = node.querySelector('.dy-t,.dy-todo'); t.style.fontFamily = it.font || ''; t.style.fontSize = `calc(var(--u)*${(it.size * C.fit(it.font)).toFixed(2)})`; t.style.textAlign = it.kind ? '' : it.align || 'center'; t.style.color = it.color || ''; }
            else if (it.kind !== 'voice') { node.dataset.frame = it.frame || 'tape'; node.style.setProperty('--ar', (it.frame === 'round' ? 1 : 1 / it.ar).toFixed(4)); const c = it.crop, pc = (v) => (v * 100).toFixed(2) + '%'; node.querySelector(':scope > img').style.objectViewBox = c ? `inset(${pc(c.y)} ${pc(1 - c.x - c.w)} ${pc(1 - c.y - c.h)} ${pc(c.x)})` : ''; fitLine(node, it); }
        }
        function build(it, fresh) {
            const kind = kindOf(it), node = el('div', 'dy-piece dy-' + (kind === 'title' ? 'name' : kind === 'mine' ? 'sticker dy-mine' : kind)); node._it = it; if (fresh) { node.classList.add('is-new'); setTimeout(() => node.classList.remove('is-new'), 900); }
            if (kind === 'title') node.append(title);
            else if (kind === 'photo') {
                const im = el('img'), mates = matesOf(it); im.alt = 'Photo on this page'; im.draggable = false; if (mates.length) { node.classList.add('is-stack'); mates.slice(0, 2).reverse().forEach((m, i, l) => { const b = el('span', 'dy-behind'), q = el('img'); q.alt = ''; q.draggable = false; b.style.setProperty('--k', l.length - i); b.append(q); node.append(b); d.media(m).then((url) => { if (url) q.src = url; }, () => {}); }); } node.append(im, el('i', 'dy-tape'), el('i', 'dy-tape dy-tape2'));
                im.addEventListener('load', () => { node.classList.add('is-here'); if (im.naturalWidth && it.frame !== 'round') { const c = it.crop, ar = im.naturalHeight / im.naturalWidth * (c ? c.h / c.w : 1); if (Math.abs(ar - it.ar) > .01) { it.ar = +ar.toFixed(4); paint(node, it); flowSoon(); } } });
                const lost = () => { if (node.classList.contains('is-lost')) return; node.classList.add('is-lost'); node.append(el('span', 'dy-lost', 'This photo could not be loaded')); }; im.addEventListener('error', lost); d.media(it).then((url) => { if (url) im.src = url; }, lost); if (it.line) lineOf(node, it);
            } else if (kind === 'voice') {
                const bars = it.bars && it.bars.length ? it.bars : Array.from({ length: 24 }, (_, i) => .3 + Math.abs(Math.sin(i * 1.7)) * .6);
                node.innerHTML = `<button type="button" class="dy-v-go" aria-label="Play this voice"><svg class="p" viewBox="0 0 24 24"><path d="M8.500 5.600v12.800a1 1 0 0 0 1.500.860l10.400-6.400a1 1 0 0 0 0-1.720L10 4.740a1 1 0 0 0-1.500.860z"/></svg><svg class="s" viewBox="0 0 24 24"><path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z"/></svg></button><span class="dy-v-wave">${bars.map((b) => `<i style="--h:${clamp(b, .1, 1).toFixed(2)}"></i>`).join('')}</span><span class="dy-v-time"></span>`;
                node.dataset.vk = 'diary:' + (it.path || it.url); node._bars = [...node.querySelectorAll('.dy-v-wave i')]; const t = node.querySelector('.dy-v-time'); const len = d.voice().mmss(it.secs || 0); t.textContent = len; node._time = { set textContent(v) { t.textContent = v || len; } };
                node.querySelector('button').addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play(it); } });
            } else if (kind === 'sticker') { const im = el('img', 'dy-stuck'), th = d.things.get(it.text); im.alt = th ? th.name : 'Sticker'; im.draggable = false; node.dataset.set = th && th.solid ? 'solid' : th && th.ar < .3 ? 'tape' : ''; node.append(im); d.things.picture(it.text).then((url) => { im.src = url; }, () => {}); }
            else if (kind === 'mine') { const im = el('img', 'dy-stuck'); im.alt = 'Your sticker'; im.draggable = false; node.append(im); const lost = () => { if (node.classList.contains('is-lost')) return; node.classList.add('is-lost'); im.hidden = true; node.style.minHeight = 'calc(var(--u)*60)'; node.append(el('span', 'dy-lost', 'This sticker could not be loaded')); }; d.media(it).then((url) => { if (url) im.src = url; }, lost); }
            else if (kind === 'list') todo(node, it);
            else {
                const t = el('div', 'dy-t'); editable(t); write(t, it.text); t.dataset.hint = 'Type here'; t.setAttribute('aria-label', 'Text on this page'); t.addEventListener('input', () => { it.text = read(t); hug(it, node, t); flowSoon(); save(it); place(); }); t.addEventListener('focus', () => select(S, it, node)); node.append(t);
            }
            const turn = el('button', 'dy-h dy-h-turn', C.icon('turn')); turn.type = 'button'; turn.setAttribute('aria-label', 'Drag to resize and turn. Arrow keys work too'); node.append(turn); twist(turn, it, node);
            if (still && (kind === 'photo' || kind === 'voice')) node.addEventListener('click', (e) => { if (kind === 'voice') { if (e.target.closest('.dy-v-go')) play(it); } else if (it.st) flick(it, node); else d.big(it, node); });
            else if (read_) node.style.pointerEvents = 'none'; else drag(node, it); nodes.set(it, node); layer.append(node); paint(node, it); return node;
        }
        /* ── a line of handwriting under a photo ── */
        function fitLine(node, it) { const t = node.querySelector('.dy-line'); if (!t) return; const k = it.w / 160, top = it.frame === 'print' ? 15 : 17; let s = clamp(top * k, 9, 26); t.style.fontSize = `calc(var(--u)*${s.toFixed(1)}*var(--fit))`; if (it.frame === 'print' && page.isConnected) for (let i = 0; i < 8 && s > 7 && t.scrollWidth > t.clientWidth + 1; i++) { s *= .9; t.style.fontSize = `calc(var(--u)*${s.toFixed(1)}*var(--fit))`; } }
        function lineOf(node, it) {
            let t = node.querySelector('.dy-line'); if (t) return t; t = el('div', 'dy-line'); if (!read_) editable(t); write(t, it.line || ''); t.dataset.hint = 'Write here'; t.setAttribute('aria-label', 'A line under this photo'); node.append(t);
            t.addEventListener('input', () => { const s = read(t).replace(/\n/g, ' ').slice(0, 120); if (s) it.line = s; else delete it.line; fitLine(node, it); flowSoon(); save(it); place(); }); t.addEventListener('focus', () => select(S, it, node)); t.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); t.blur(); } }); t.addEventListener('blur', () => { if (!it.line) { t.remove(); flowSoon(); } else if (read(t) !== it.line) write(t, it.line); }); return t;
        }
        S.caption = (it, node) => { const t = lineOf(node, it); fitLine(node, it); flowNow(); t.focus({ preventScroll: true }); const s = getSelection(), g = document.createRange(); g.selectNodeContents(t); g.collapse(false); s.removeAllRanges(); s.addRange(g); place(); };
        S.crop = async (it, node) => { const c = await d.crop(it); if (c === undefined || !page.isConnected) return; const im = node.querySelector(':scope > img'), nat = im.naturalWidth ? im.naturalHeight / im.naturalWidth : it.ar; if (c) it.crop = c; else delete it.crop; it.ar = +(nat * (c ? c.h / c.w : 1)).toFixed(4); paint(node, it); flowNow(); save(it); select(S, it, node); fillBar(); place(); };

        /* ── a stack of photos: they share one place, and the first of them is on top ── */
        const matesOf = (it) => (it.st ? entry.images.filter((x) => x.st === it.st && x !== it) : []), SHARE = ['x', 'y', 'w', 'rot', 'over', 'frame'], lone = (x) => !x.kind && x.text == null;
        function renew(st, pick) {
            [...nodes].forEach(([o, n]) => { if (o.st === st) { if (sel && sel.node === n) { sel = null; bar.hidden = true; } nodes.delete(o); n.remove(); } }); const l = entry.images.filter((x) => x.st === st); if (!l.length) return null; if (l.length === 1) delete l[0].st; const n = build(l[0]); if (page.isConnected) flowNow(); if (pick) select(S, l[0], n); return n;
        }
        const share = (it) => matesOf(it).forEach((m) => SHARE.forEach((k) => { if (it[k] === undefined) delete m[k]; else m[k] = it[k]; }));
        let flicking = false;
        async function flick(it, node) {
            if (flicking) return; const mates = matesOf(it); if (!mates.length) return; flicking = true; share(it); const im = node.querySelector(':scope > img'), extra = node.querySelectorAll('.dy-tape,.dy-line'), was = sel && sel.node === node; d.haptic(5); d.sound('paper');
            if (!d.calm()) { extra.forEach((x) => { x.style.opacity = 0; }); const a = im.animate([{ transform: 'none', easing: 'cubic-bezier(.3,0,.3,1)' }, { transform: 'translate(68%,-7%) rotate(12deg)', easing: 'cubic-bezier(.4,0,.2,1)' }], { duration: 230, fill: 'forwards' }); await a.finished.catch(() => {}); im.style.zIndex = -1; await im.animate([{ transform: 'translate(68%,-7%) rotate(12deg)' }, { transform: 'translate(2%,1%) rotate(4deg)' }], { duration: 230, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'forwards' }).finished.catch(() => {}); }
            entry.images = entry.images.filter((x) => x !== it); const at = entry.images.indexOf(mates[mates.length - 1]); entry.images.splice(at + 1, 0, it); if (!page.isConnected) { flicking = false; save(it); return; }
            const top = mates[0]; nodes.delete(it); if (was) { sel = null; bar.hidden = true; } const n = build(top); n.style.visibility = 'hidden'; const q = n.querySelector(':scope > img'); await Promise.race([new Promise((r) => { const go = () => (q.naturalWidth ? r() : requestAnimationFrame(go)); go(); }), new Promise((r) => setTimeout(r, 900))]); await q.decode().catch(() => {}); q.style.transition = 'none'; n.classList.add('is-here'); n.style.visibility = ''; node.remove(); flowNow(); flicking = false; save(top); if (was && !sel) select(S, top, n);
        }
        S.stackable = (it) => entry.images.filter((x) => lone(x) && x !== it && !(it.st && x.st === it.st)).length;
        const memory = () => { const l = entry.images.slice(), o = l.map((x) => ({ ...x })); return () => { entry.images = l; l.forEach((x, i) => { Object.keys(x).forEach((k) => delete x[k]); Object.assign(x, o[i]); }); if (page.isConnected) { drop(); [...nodes].forEach(([a, n]) => { if (lone(a) && a !== name) { nodes.delete(a); n.remove(); } }); photos(); flowNow(); } save(l[0]); }; };
        const photos = () => entry.images.forEach((x) => { if (lone(x) && !(x.st && entry.images.find((y) => y.st === x.st) !== x)) build(x); });
        S.stack = (it) => { const back = memory(), st = it.st || newId(), l = entry.images.filter((x) => lone(x) && x !== it); it.st = st; l.forEach((x) => { x.st = st; }); entry.images = entry.images.filter((x) => !lone(x)).concat([it], l); share(it); [...nodes].forEach(([o, n]) => { if (l.includes(o)) { nodes.delete(o); n.remove(); } }); renew(st, true); save(it); d.haptic(10); d.say('Tap the stack to flick through it.', { undo: back }); };
        S.spread = (it) => { const back = memory(), l = [it, ...matesOf(it)], st = it.st; share(it); [...nodes].forEach(([o, n]) => { if (o.st === st) { nodes.delete(o); n.remove(); } }); drop(); l.forEach((x) => delete x.st); build(it); l.slice(1).forEach((x, i) => { x.rot = i % 2 ? 3 : -3; x.x = clamp(i % 2 ? W * .3 : W * .7, x.w / 2 + 6, W - x.w / 2 - 6); x.y = Math.round(freeSpot(x)); build(x, true); }); flowNow(); save(it); d.say('Each photo is on its own again.', { undo: back }); };
        S.addTo = (it, one) => { if (!entry.images.includes(it)) { S.add(one); return; } const st = it.st || newId(); it.st = one.st = st; SHARE.forEach((k) => { if (it[k] !== undefined) one[k] = it[k]; }); const l = entry.images.slice(), first = l.findIndex((x) => x.st === st); l.splice(first, 0, one); entry.images = l; renew(st, true); save(one); };

        /* ── a list with boxes to tick ── */
        function todo(node, it) {
            const box = el('div', 'dy-todo'); let rows = rowsOf(it); node.append(box); const keepIt = () => { it.text = rows.some((r) => r[1].trim()) ? JSON.stringify(rows) : ''; save(it); };
            function line(r) {
                const e = el('div', 'dy-do' + (r[0] ? ' is-done' : ''), '<button type="button" class="dy-tick"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="b" d="M5.200 4.700c4.500-.5 9-.5 13.800-.1.500 4.700.5 9.300 0 14.300-4.700.5-9.300.5-14 0-.4-4.700-.4-9.400.2-14.200z"/><path class="t" d="M6.800 12.400c1.500 1.400 2.700 3 3.700 4.900C13 12 16 7.400 21.200 3"/></svg></button>'), b = e.firstChild, t = el('div', 'dy-li'); if (!read_) editable(t); write(t, r[1]); t.dataset.hint = 'To do'; t.setAttribute('aria-label', 'Something to do'); e.append(t); e._r = r;
                const face = () => { e.classList.toggle('is-done', !!r[0]); b.setAttribute('aria-label', r[0] ? 'Done. Tap to undo' : 'Tick it off'); b.setAttribute('aria-pressed', String(!!r[0])); }; face(); e._tick = () => { r[0] = r[0] ? 0 : 1; face(); d.haptic(r[0] ? 12 : 6); if (r[0]) d.sound('tick'); keepIt(); }; b.addEventListener('keydown', (x) => { if (x.key === 'Enter' || x.key === ' ') { x.preventDefault(); e._tick(); } });
                const after = () => { if (!r[1].trim() && e === box.lastChild && rows.length > 1) { t.blur(); drop(); return; } const n = [0, ''], at = rows.indexOf(r) + 1; rows.splice(at, 0, n); const m = line(n); e.after(m); m.lastChild.focus({ preventScroll: true }); flowNow(); keepIt(); }, away = () => { if (rows.length < 2 || read(t)) return false; const p = e.previousSibling || e.nextSibling; rows = rows.filter((x) => x !== r); e.remove(); const q = p.lastChild; q.focus({ preventScroll: true }); const s = getSelection(), g = document.createRange(); g.selectNodeContents(q); g.collapse(false); s.removeAllRanges(); s.addRange(g); flowNow(); keepIt(); return true; };
                t.addEventListener('beforeinput', (x) => { if (x.inputType === 'insertParagraph' || x.inputType === 'insertLineBreak') { x.preventDefault(); after(); } else if (x.inputType === 'deleteContentBackward' && away()) x.preventDefault(); }); t.addEventListener('keydown', (x) => { if (x.key === 'Enter') { x.preventDefault(); after(); } else if (x.key === 'Backspace' && away()) x.preventDefault(); });
                t.addEventListener('input', () => { r[1] = read(t).replace(/\n/g, ' '); flowSoon(); keepIt(); place(); }); t.addEventListener('focus', () => select(S, it, node)); return e;
            }
            rows.forEach((r) => box.append(line(r)));
            node._tidy = () => { if (!node.isConnected) return; const full = rows.filter((r) => r[1].trim()); if (!full.length) { S.remove(it, node, true); return; } if (full.length < rows.length) { rows = full; [...box.children].forEach((e) => { if (!rows.includes(e._r)) e.remove(); }); flowNow(); keepIt(); } };
        }
        S.addList = () => { const n = S.add({ kind: 'list', text: '', w: 190, size: 20, rot: 0, font: { ...S.look, ...(entry.page_style || {}) }.font }); n.querySelector('.dy-li').focus({ preventScroll: true }); };
        const play = (it) => d.voice().toggle({ key: 'diary:' + (it.path || it.url), url: () => d.media(it) });
        function save(it) { if (read_ || !it) return; if (it.st) share(it); if (it === name) { it.moved = true; const { x, y, w, size, rot, over } = it; entry.page_style = { ...(entry.page_style || {}), title: { x, y, w, size, rot, over: !!over } }; } d.changed(entry, listOf(it)); }
        /* added text is as wide as its words, and only starts a new line at the edge of the page */
        function hug(it, node, t) {
            t.style.width = 'max-content'; t.style.maxWidth = `calc(var(--u)*${Math.max(296, it.w)})`; const w = clamp(Math.ceil(t.offsetWidth / u()) + 3, 44, 330), by = (w - it.w) / 2 * ({ left: 1, right: -1 }[it.align] || 0), a = (it.rot || 0) * Math.PI / 180; t.style.width = t.style.maxWidth = '';
            it.w = w; it.x += by * Math.cos(a); it.y += by * Math.sin(a); if (Math.abs(it.rot || 0) < 20 && w < W - 12) it.x = clamp(it.x, w / 2 + 6, W - w / 2 - 6); paint(node, it);
        }

        /* ── moving, resizing and turning ── */
        const LIMITS = { photo: [44, 330], voice: [120, 300], text: [44, 330], title: [110, 330], sticker: [22, 330], mine: [22, 330], list: [90, 330] };
        const size = (it, w) => { const n = clamp(w, ...LIMITS[kindOf(it)]); if (it.size) { const s = clamp(it.size * n / it.w, 10, 72); it.w = n; it.size = s; } else it.w = n; };
        const level = (r) => { r = ((r + 180) % 360 + 360) % 360 - 180; for (const s of [0, 90, -90, 180, -180]) if (Math.abs(r - s) < 3) return s; return r; };
        function drag(node, it) {
            const touch = new Map(); let st = null, tick = 0;
            const spread = () => { const [a, b] = [...touch.values()]; return { len: Math.hypot(b.x - a.x, b.y - a.y), ang: Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; };
            node.addEventListener('pointerdown', (e) => {
                if (e.button || e.target.closest('.dy-h')) return; const t = e.target.closest(EDIT) || node.querySelector('.dy-t,.dy-title'); if (t && t === document.activeElement && t.contains(e.target) && e.pointerType === 'mouse') { e.stopPropagation(); return; }
                e.stopPropagation(); if (!(t && t === document.activeElement)) e.preventDefault(); try { node.setPointerCapture(e.pointerId); } catch (x) { /* fine without */ } touch.set(e.pointerId, { x: e.clientX, y: e.clientY });
                if (touch.size === 1) st = { x: e.clientX, y: e.clientY, ix: it.x, iy: it.y, top: scroll.scrollTop, moved: false, was: node.classList.contains('is-sel'), at: e.target };
                else if (touch.size === 2) { st.moved = true; st.two = { ...spread(), w: it.w, rot: it.rot || 0, ix: it.x, iy: it.y }; }
            });
            node.addEventListener('pointermove', (e) => {
                if (!st || !touch.has(e.pointerId)) return; touch.set(e.pointerId, { x: e.clientX, y: e.clientY }); const k = u();
                if (st.two && touch.size === 2) { const n = spread(), t = st.two; it.w = t.w; if (it.size && t.size) it.size = t.size; t.size = it.size; size(it, t.w * n.len / Math.max(20, t.len)); it.rot = level(t.rot + n.ang - t.ang); it.x = clamp(t.ix + (n.x - t.x) / k, 0, W); it.y = Math.max(10, t.iy + (n.y - t.y) / k); paint(node, it); flowSoon(); return; }
                if (st.two) return; const dx = e.clientX - st.x, dy = e.clientY - st.y; if (!st.moved) { if (Math.hypot(dx, dy) < 6) return; st.moved = true; node.classList.add('is-lift'); page.classList.add('is-moving'); if (sel && sel.node !== node) drop(); bar.classList.add('is-away'); if (document.activeElement && page.contains(document.activeElement)) document.activeElement.blur(); }
                st.px = e.clientX; st.py = e.clientY; follow(); cancelAnimationFrame(tick); edge();
            });
            function follow() { const k = u(); it.x = clamp(st.ix + (st.px - st.x) / k, 0, W); it.y = Math.max(10, st.iy + (st.py - st.y + scroll.scrollTop - st.top) / k); paint(node, it); flowSoon(); }
            /* near the top or bottom the page moves along with the piece */
            function edge() { if (!st || !st.moved || st.two) return; const r = scroll.getBoundingClientRect(), up = r.top + 46 - st.py, down = st.py - (r.bottom - 46), by = up > 0 ? -Math.min(9, up / 5) : down > 0 ? Math.min(9, down / 5) : 0; if (!by) return; if (by > 0) paper.style.height = `calc(var(--u)*${Math.ceil(it.y + node.offsetHeight / u() / 2 + 60)})`; const was = scroll.scrollTop; scroll.scrollTop += by; if (scroll.scrollTop !== was) follow(); tick = requestAnimationFrame(edge); }
            const up = (e) => {
                if (!touch.delete(e.pointerId) || !st) return; if (touch.size) return; cancelAnimationFrame(tick); const s = st; st = null; node.classList.remove('is-lift'); page.classList.remove('is-moving'); bar.classList.remove('is-away');
                if (s.moved) { it.x = +it.x.toFixed(1); it.y = +it.y.toFixed(1); it.w = +it.w.toFixed(1); it.rot = +(it.rot || 0).toFixed(1); paint(node, it); flowNow(); save(it); select(S, it, node); place(); d.haptic(6); return; }
                if (e.type === 'pointercancel') return; if (it.kind === 'voice' && s.at.closest('.dy-v-go')) { d.haptic(6); play(it); return; } const box = s.at.closest('.dy-tick'); if (box) { box.parentNode._tick(); return; }
                const t = s.at.closest(EDIT) || node.querySelector('.dy-t,.dy-title') || (it.kind === 'list' ? node.querySelector('.dy-do:last-child .dy-li') : null); if (t) { select(S, it, node); if (t === title) { if (t !== document.activeElement) { t.focus({ preventScroll: true }); t.setSelectionRange(t.value.length, t.value.length); } } else caretAt(t, e.clientX, e.clientY); return; } if (document.activeElement && page.contains(document.activeElement)) document.activeElement.blur();
                select(S, it, node); if (it.st) flick(it, node); else if (s.was && !it.kind) d.big(it, node);
            };
            node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up); node.addEventListener('dragstart', (e) => e.preventDefault());
            node.addEventListener('contextmenu', (e) => { if (!e.target.closest(EDIT)) e.preventDefault(); });
        }
        function twist(h, it, node) {
            let s = null; h.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); h.setPointerCapture(e.pointerId); const r = node.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; s = { x, y, len: Math.max(12, Math.hypot(e.clientX - x, e.clientY - y)), ang: Math.atan2(e.clientY - y, e.clientX - x), w: it.w, size: it.size, rot: it.rot || 0 }; bar.classList.add('is-away'); });
            h.addEventListener('pointermove', (e) => { if (!s) return; it.w = s.w; if (s.size) it.size = s.size; size(it, s.w * Math.hypot(e.clientX - s.x, e.clientY - s.y) / s.len); it.rot = level(s.rot + (Math.atan2(e.clientY - s.y, e.clientX - s.x) - s.ang) * 180 / Math.PI); paint(node, it); flowSoon(); });
            const end = () => { if (!s) return; s = null; it.w = +it.w.toFixed(1); it.rot = +it.rot.toFixed(1); if (it.size) it.size = +it.size.toFixed(1); bar.classList.remove('is-away'); flowNow(); save(it); place(); }; h.addEventListener('pointerup', end); h.addEventListener('pointercancel', end);
            h.addEventListener('keydown', (e) => { const by = { ArrowUp: [1.06, 0], ArrowDown: [.94, 0], ArrowLeft: [1, -5], ArrowRight: [1, 5] }[e.key]; if (!by) return; e.preventDefault(); e.stopPropagation(); size(it, it.w * by[0]); it.rot = (it.rot || 0) + by[1]; paint(node, it); flowNow(); save(it); place(); });
        }
        /* ── things the bar at the bottom adds ── */
        const middle = () => (scroll.scrollTop + scroll.clientHeight * .5) / u();
        /* the nearest height, from the middle of the screen outwards, where it covers nothing */
        function freeSpot(it) {
            const high = (it.kind === 'voice' ? 46 : it.kind === 'sticker' ? it.w * (d.things.get(it.text) || { ar: 1 }).ar : it.kind === 'list' ? 60 : it.text != null ? 40 : it.w * it.ar) + 16, from = Math.max(TOP + 30 + high / 2, middle()), taken = [...nodes].map(([o, n]) => { const h = n.offsetHeight / u(); return [o.x - o.w / 2, o.x + o.w / 2, o.y - h / 2, o.y + h / 2]; });
            const free = (y) => !taken.some((t) => it.x + it.w / 2 > t[0] && it.x - it.w / 2 < t[1] && y + high / 2 > t[2] && y - high / 2 < t[3]); for (let d = 0; d < 1400; d += 15) { if (free(from + d)) return from + d; if (from - d >= TOP + 30 + high / 2 && free(from - d)) return from - d; } return from;
        }
        S.add = (it) => {
            const k = listOf(it); it.x = it.x || W / 2; it.y = it.y || Math.round(freeSpot(it)); entry[k] = (entry[k] || []).concat([it]); const node = build(it, true); requestAnimationFrame(() => { if (page.isConnected) { flowNow(); const a = node.getBoundingClientRect(), b = scroll.getBoundingClientRect(); if (a.bottom > b.bottom - 20 || a.top < b.top + 20) scroll.scrollBy({ top: a.top + a.height / 2 - b.top - b.height / 2, behavior: d.calm() ? 'instant' : 'smooth' }); if (sel && sel.node === node) place(); } }); save(it); select(S, it, node); return node;
        };
        S.addText = () => { const node = S.add({ text: '', w: 160, size: 22, rot: 0, font: S.look.font, align: 'center' }); node.querySelector('.dy-t').focus({ preventScroll: true }); };
        S.remove = (it, node, quiet) => {
            if (it === name) return; const mates = matesOf(it), st = it.st; const k = listOf(it), at = entry[k].indexOf(it); if (at < 0) return; if (sel && sel.node === node) { sel = null; bar.hidden = true; } entry[k] = entry[k].filter((x) => x !== it); nodes.delete(it); node.classList.remove('is-sel'); node.classList.add('is-gone'); setTimeout(() => node.remove(), 260); if (st) renew(st, true); flowNow(); d.changed(entry, k); if (quiet) return;
            if (it.kind === 'voice') d.voice().stop(); d.removed(entry, it, { voice: 'Voice', photo: 'Photo', text: 'Text', list: 'List' }[kindOf(it)] || (d.things.get(it.text) || {}).name || 'Sticker', () => { entry[k] = entry[k].slice(); entry[k].splice(at, 0, it); if (st) { it.st = st; mates.forEach((m) => { m.st = st; }); } if (page.isConnected) { if (st) renew(st); else build(it); flowNow(); } save(it); });
        };
        S.toFront = (it, node) => { const k = listOf(it); const l = [it, ...matesOf(it)]; entry[k] = entry[k].filter((x) => !l.includes(x)).concat(l); layer.append(node); save(it); };
        S.count = () => nodes.size - 1; S.paint = paint; S.flow = flowNow; S.save = save;
        S.nudge = (it, node, dx, dy) => { it.x = clamp(it.x + dx, 0, W); it.y = Math.max(10, it.y + dy); paint(node, it); flowNow(); save(it); place(); };

        /* ── drawing ── */
        let inks = (entry.text_blocks || []).filter((x) => x.kind === 'ink');
        const ink = d.pen.lay({ paper, scroll, unit: u, save(text) { const o = text ? [{ kind: 'ink', text }] : []; entry.text_blocks = entry.text_blocks.filter((x) => !inks.includes(x)).concat(o); inks = o; tall(); d.changed(entry, 'text_blocks'); } });
        S.draw = (on) => { if (read_) return; page.classList.toggle('is-inking', on); if (on) { hush(); drop(); if (page.contains(document.activeElement)) document.activeElement.blur(); ink.start(); } else ink.stop(); }; S.undoInk = () => ink.undo(); S.canUndo = () => ink.can();

        /* ── the page itself ── */
        S.dress = (look_) => {
            S.look = look_; const p = entry.page_style || {}, lines = p.lines || look_.lines, font = p.font || look_.font; page.style.setProperty('--paper', p.pageBg || look_.pageBg); page.style.setProperty('--ink', p.ink || look_.ink); page.style.setProperty('--hand', font); page.style.setProperty('--fit', C.fit(font)); page.dataset.lines = lines; if (page.isConnected) flowNow();
        };
        S.head = (stamped) => {
            const [y, m, dd] = entry.entry_date.split('-').map(Number), t = new Date(y, m - 1, dd), mo = C.mood(entry.mood); date.dateTime = entry.entry_date; date.textContent = t.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
            star.classList.toggle('is-on', !!entry.is_favorite); star.setAttribute('aria-pressed', String(!!entry.is_favorite)); star.setAttribute('aria-label', 'Favourite page'); star.title = entry.is_favorite ? 'One of your favourites' : 'Make this a favourite';
            stamp.classList.toggle('is-set', !!(mo || entry.mood)); stamp.innerHTML = mo ? C.face(mo) : entry.mood ? '' : C.face({ face: 'M8.300 10v.8M15.700 10v.8M9 14.900h6' }); if (!mo && entry.mood) stamp.textContent = entry.mood; stamp.style.setProperty('--tone', mo ? mo.tone : 'currentColor'); stamp.setAttribute('aria-label', mo ? `Mood: ${mo.name}. Change it` : 'Stamp your mood'); stamp.title = mo ? mo.name : 'Stamp your mood'; if (stamped) { stamp.classList.remove('is-hit'); void stamp.offsetWidth; stamp.classList.add('is-hit'); }
        };
        title.value = entry.title || ''; write(body, entry.body); build(name); (entry.images || []).forEach((x) => { if (x.kind) build(x); }); photos(); (entry.text_blocks || []).forEach((x) => { if (x.kind !== 'ink') build(x); }); ink.show(inks.flatMap((x) => d.pen.parse(x.text))); S.dress(look); S.head();
        title.addEventListener('input', () => { entry.title = title.value; d.changed(entry, 'title'); }); title.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); caretAt(body, 0, 0); } });
        body.addEventListener('input', () => { hush(); entry.body = read(body); tall(); d.changed(entry, 'body'); }); body.addEventListener('focus', drop); title.addEventListener('focus', () => { hush(); select(S, name, title.parentNode); });
        star.addEventListener('click', () => { if (read_) return; entry.is_favorite = !entry.is_favorite; S.head(); star.classList.add('is-hit'); setTimeout(() => star.classList.remove('is-hit'), 500); d.haptic(8); d.changed(entry, 'is_favorite'); }); stamp.addEventListener('click', () => { if (!read_) d.mood(S, stamp); });
        S.titleHome = () => { const at = { ...name }; Object.assign(name, HOME, { moved: false }); const p = { ...(entry.page_style || {}) }; delete p.title; entry.page_style = p; paint(title.parentNode, name); flowNow(); d.changed(entry, 'page_style'); drop(); d.say('The title is back at the top.', { undo: () => { Object.assign(name, at); if (page.isConnected) { paint(title.parentNode, name); flowNow(); } save(name); } }); };

        /* ── lifting the page's own writing ──
           Tap your writing and a Move button appears. It turns the paragraph,
           or just the words you marked, into a piece that goes anywhere. */
        function marked() {
            const s = getSelection(); if (!s.rangeCount || !body.contains(s.anchorNode) || !body.contains(s.focusNode)) return null; const r = s.getRangeAt(0), g = document.createRange(), all = raw(body); g.selectNodeContents(body); g.setEnd(r.startContainer, r.startOffset); let a = raw(g.cloneContents()).length, b = a + raw(r.cloneContents()).length; const some = b > a && all.slice(a, b).trim();
            if (!some) { a = all.lastIndexOf('\n', a - 1) + 1; b = all.indexOf('\n', a); if (b < 0) b = all.length; } while (a < b && /\s/.test(all[a])) a++; while (b > a && /\s/.test(all[b - 1])) b--; return b > a ? { a, b, all, some: !!some } : null;
        }
        /* where those letters stand now */
        function rectOf(a, b) { const g = document.createRange(), w = document.createTreeWalker(body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); let n, at = 0, set = false; while ((n = w.nextNode())) { if (n.nodeType === 1) { if (n.nodeName === 'BR') at++; continue; } if (!set && at + n.length >= a) { g.setStart(n, Math.max(0, a - at)); set = true; } if (set && at + n.length >= b) { g.setEnd(n, Math.max(0, b - at)); break; } at += n.length; } return set ? g.getBoundingClientRect() : body.getBoundingClientRect(); }
        function offer() { if (read_ || !page.isConnected || document.activeElement !== body) return; const m = marked(); if (!m) { hush(); return; } lifter.lastChild.textContent = m.some ? 'Move these words' : 'Move this'; lifter.hidden = false; lifter._run = lift; const r = rectOf(m.a, m.b), h = lifter.offsetHeight, s = scroll.getBoundingClientRect(), touch = matchMedia('(pointer: coarse)').matches, up = r.top - h - 10, down = r.bottom + 12; const top = (m.some && touch) || up < Math.max(s.top + 4, flow.getBoundingClientRect().top - 8) ? down : up; lifter.style.transform = `translate(${Math.round(clamp(r.left + r.width / 2 - lifter.offsetWidth / 2, 6, innerWidth - lifter.offsetWidth - 6))}px,${Math.round(clamp(top, 6, innerHeight - h - 6))}px)`; }
        function lift() {
            const m = marked(); if (!m) return; hush(); const r = rectOf(m.a, m.b), o = paper.getBoundingClientRect(), k = u(), was = entry.body, look_ = { ...S.look, ...(entry.page_style || {}) }, text = m.all.slice(m.a, m.b); let before = m.all.slice(0, m.a), after = m.all.slice(m.b);
            if (m.some) { if (/\s$/.test(before) && /^[ \t]/.test(after)) after = after.slice(1); } else if (/\n\s*$/.test(before) || !before.trim()) after = after.replace(/^[ \t]*\n/, '');
            entry.body = (before + after).replace(/\n$/, ''); write(body, entry.body); body.blur(); d.changed(entry, 'body');
            const it = { text, x: (r.left + r.width / 2 - o.left) / k, y: (r.top + r.height / 2 - o.top) / k, w: clamp(r.width / k + 4, 44, 320), size: 21, rot: 0, font: look_.font, align: 'left' }, node = S.add(it); d.haptic(10);
            d.say('Drag it anywhere. Your other writing goes around it.', { undo: () => { entry.text_blocks = entry.text_blocks.filter((x) => x !== it); nodes.delete(it); if (sel && sel.it === it) { sel = null; bar.hidden = true; } node.remove(); entry.body = was; write(body, was); if (page.isConnected) flowNow(); d.changed(entry, 'body'); save(it); } });
        }
        body.addEventListener('pointerup', () => setTimeout(offer, 30)); body.addEventListener('keyup', (e) => { if (e.shiftKey || e.key === 'Shift') offer(); }); body.addEventListener('blur', () => setTimeout(() => { if (document.activeElement !== body) hush(); }, 0));
        /* tapping bare paper: put the piece down, or go on writing */
        paper.addEventListener('pointerdown', (e) => { S._bare = e.target === paper || e.target === flow || e.target === layer; S._had = !!sel; if (S._bare && sel) drop(); });
        paper.addEventListener('click', (e) => { if (!S._bare || S._had || read_ || page.classList.contains('is-turning')) return; const r = body.getBoundingClientRect(); if (e.clientY > r.bottom - 4) { body.focus({ preventScroll: true }); const s = getSelection(), g = document.createRange(); g.selectNodeContents(body); g.collapse(false); s.removeAllRanges(); s.addRange(g); } else if (e.clientY > r.top) caretAt(body, e.clientX, e.clientY); });
        scroll.addEventListener('scroll', () => { hush(); place(); }, { passive: true });
        S.settle = () => { nodes.forEach((n, it) => { if (it.line) fitLine(n, it); }); flowNow(); }; S.close = () => { ink.stop(); hush(); if (sel && sel.sheet === S) drop(); cancelAnimationFrame(soon); soon = 0; page.remove(); };
        return S;
    }
    /* keys for the piece in hand */
    function key(e) {
        if (!sel) return false; const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) || document.activeElement.isContentEditable;
        if (e.key === 'Escape') { drop(); return true; } if (typing || document.activeElement.closest('.dy-h')) return false;
        if (e.key === 'Delete' || e.key === 'Backspace') { sel.sheet.remove(sel.it, sel.node); return true; } const by = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] }[e.key]; if (by) { sel.sheet.nudge(sel.it, sel.node, ...by); return true; } return false;
    }
    return { make, tidy, words, drop() { hush(); drop(); }, key, place, holding: () => !!sel, units: W };
};
