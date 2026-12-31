/* ─── Our Little Board: the small things everything else uses ───
   Weeks, months and years; the looks of a board; icons; plain text. */
window.OurBoard = (() => {
    'use strict';
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), rand = (a, b) => a + Math.random() * (b - a);
    const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
    const haptic = (ms) => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* no buzz here */ } };
    const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    const newId = () => { const a = crypto.getRandomValues(new Uint8Array(7)); return [...a].map((x) => (x % 36).toString(36)).join('') + (Date.now() % 1679616).toString(36); };

    /* ── weeks, months, years ──
       A week starts on Monday and belongs to the month that holds its
       Thursday, so every week lies in exactly one month.
       Keys: w2026-12-28 (its Monday), m2026-12, y2026. */
    const pad = (n) => String(n).padStart(2, '0'), day = (y, m, d) => new Date(y, m, d, 12), iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, plus = (d, n) => day(d.getFullYear(), d.getMonth(), d.getDate() + n);
    const monday = (d) => plus(d, -((d.getDay() + 6) % 7)), from = (key) => { const [y, m, d] = key.slice(1).split('-').map(Number); return day(y, (m || 1) - 1, d || 1); };
    const keyOf = (type, d = new Date()) => (type === 'w' ? 'w' + iso(monday(d)) : type === 'm' ? `m${d.getFullYear()}-${pad(d.getMonth() + 1)}` : 'y' + d.getFullYear());
    const ways = new Map(), say = (d, o) => { const k = JSON.stringify(o); if (!ways.has(k)) ways.set(k, new Intl.DateTimeFormat('en-GB', o)); return ways.get(k).format(d); }, dm = (d) => say(d, { day: 'numeric', month: 'short' });
    const SIZE = { w: [1500, 1200], m: [1750, 1400], y: [2100, 1680] };
    const When = {
        now: (type) => When.up(keyOf('w'), type),
        /* the month and the year a board lies in */
        up(key, type) { if (key[0] === type) return key; const d = key[0] === 'w' ? plus(from(key), 3) : from(key); return keyOf(type, d); },
        step(key, n) { const d = from(key); return key[0] === 'w' ? keyOf('w', plus(d, 7 * n)) : key[0] === 'm' ? keyOf('m', day(d.getFullYear(), d.getMonth() + n, 1)) : 'y' + (d.getFullYear() + n); },
        inside(key) { const d = from(key), l = []; if (key[0] === 'y') for (let i = 0; i < 12; i++) l.push(`m${d.getFullYear()}-${pad(i + 1)}`); if (key[0] === 'm') for (let x = monday(d); l.length < 6; x = plus(x, 7)) { const t = plus(x, 3); if (t.getMonth() === d.getMonth() && t.getFullYear() === d.getFullYear()) l.push('w' + iso(x)); else if (l.length) break; } return l; },
        days: (key) => Array.from({ length: 7 }, (_, i) => plus(from(key), i)),
        title(key) { const d = from(key); return key[0] === 'w' ? `${d.getMonth() === plus(d, 6).getMonth() ? d.getDate() : dm(d)} to ${dm(plus(d, 6))}` : key[0] === 'm' ? say(d, { month: 'long', year: 'numeric' }) : String(d.getFullYear()); },
        short(key) { const d = from(key); return key[0] === 'w' ? `${d.getDate()} to ${dm(plus(d, 6))}` : key[0] === 'm' ? say(d, { month: 'long' }) : String(d.getFullYear()); },
        near(key) { const n = When.now(key[0]); if (key === n) return key[0] === 'w' ? 'This week' : key[0] === 'm' ? 'This month' : 'This year'; if (key === When.step(n, -1)) return key[0] === 'w' ? 'Last week' : key[0] === 'm' ? 'Last month' : 'Last year'; return key[0] === 'w' ? String(plus(from(key), 3).getFullYear()) : ''; },
        file: (key) => `our little board ${key[0] === 'w' ? 'week of ' + say(from(key), { day: 'numeric', month: 'long', year: 'numeric' }) : When.title(key)}`,
        size: (key) => SIZE[key[0]], date: (t) => dm(new Date(t)), ok: (key) => /^(w\d{4}-\d\d-\d\d|m\d{4}-\d\d|y\d{4})$/.test(key)
    };

    /* ── the looks ──
       `tile` is a seamless picture and `at` how wide one tile lies on the
       board; `edge` is what goes around it; `hold` is how a photo is held. */
    const DIR = 'Assets/our-little-board/', INK = '#3b2c24', CHALK = '#f6f1e4';
    /* their order here is also the order of the small pictures in looks.webp */
    /* `dim` is how much darker it gets in dark mode; a white board stays white */
    const LOOKS = {
        cork: { name: 'Corkboard', tile: 'cork', px: 768, at: 430, base: '#c0935f', edge: 'oak', hold: 'pin', ink: INK, dim: .3 },
        white: { name: 'Whiteboard', base: '#f8f9f8', edge: 'steel', hold: 'tape', ink: '#26344d', dim: 0 },
        pure: { name: 'Pure white', base: '#ffffff', edge: 'snow', hold: 'tape', ink: INK, dim: 0 },
        journal: { name: 'Dotted journal', tile: 'journal', px: 800, at: 400, base: '#fcf8ef', edge: 'snow', hold: 'tape', ink: INK, dim: .3 },
        petal: { name: 'Petal paper', tile: 'petal', px: 1200, at: 860, base: '#f6eee0', edge: 'card', hold: 'tape', ink: INK, dim: .3 },
        linen: { name: 'Linen', tile: 'linen', px: 660, at: 400, base: '#e6dac6', edge: 'hem', hold: 'tape', ink: INK, dim: .3 },
        kraft: { name: 'Kraft paper', tile: 'kraft', px: 760, at: 560, base: '#cfa97c', edge: 'card', hold: 'tape', ink: '#33210f', dim: .3 },
        slate: { name: 'Chalkboard', tile: 'slate', px: 1024, at: 900, base: '#2f3b36', edge: 'walnut', hold: 'tape', ink: CHALK, dark: true, dim: .16 },
        night: { name: 'Night sky', tile: 'night', at: 0, base: '#101a30', edge: 'brass', hold: 'tape', ink: CHALK, dark: true, dim: .08 },
        velvet: { name: 'Rose velvet', tile: 'velvet', px: 900, at: 1100, base: '#a05a64', edge: 'brass', hold: 'pin', ink: '#fff3e6', dark: true, dim: .2 },
        denim: { name: 'Denim', tile: 'denim', px: 800, at: 460, base: '#486382', edge: 'hem', hold: 'pin', ink: CHALK, dark: true, dim: .2 },
        sage: { name: 'Sage felt', tile: 'sage', px: 800, at: 620, base: '#9aa98a', edge: 'oak', hold: 'pin', ink: '#2c3324', dim: .3 },
        marble: { name: 'Marble', tile: 'marble', at: 0, base: '#f1ede6', edge: 'brass', hold: 'tape', ink: INK, dim: .3 },
        picnic: { name: 'Picnic cloth', tile: 'picnic', px: 660, at: 560, base: '#dcaaa8', edge: 'hem', hold: 'tape', ink: '#3b1c20', dim: .3 },
        album: { name: 'Black album', tile: 'album', px: 800, at: 620, base: '#2f2a28', edge: 'card', hold: 'tape', ink: CHALK, dark: true, dim: .08 },
        sky: { name: 'Morning sky', tile: 'sky', at: 0, base: '#aed0e6', edge: 'snow', hold: 'tape', ink: '#22384f', dim: .3 },
        sunset: { name: 'Sunset', tile: 'sunset', at: 0, base: '#efb48a', edge: 'brass', hold: 'tape', ink: '#3a211b', dim: .26 },
        beach: { name: 'Beach', tile: 'beach', at: 0, base: '#ead7b7', edge: 'oak', hold: 'pin', ink: '#3b2c24', dim: .3 },
        plaster: { name: 'Rose plaster', tile: 'plaster', px: 900, at: 1000, base: '#dcb1a6', edge: 'oak', hold: 'tape', ink: '#3d2420', dim: .3 },
        silk: { name: 'Champagne silk', tile: 'silk', at: 0, base: '#ecdcc2', edge: 'brass', hold: 'pin', ink: INK, dim: .3 },
        table: { name: 'Walnut table', tile: 'table', px: 1200, at: 1150, base: '#6d4833', edge: 'walnut', hold: 'tape', ink: CHALK, dark: true, dim: .16 },
        leather: { name: 'Green leather', tile: 'leather', px: 900, at: 620, base: '#32503f', edge: 'hem', hold: 'pin', ink: '#f7ecd6', dark: true, dim: .16 }
    };
    const PINS = ['pin-red', 'pin-cream', 'pin-green', 'pin-blue'];
    const INKS = [['', 'To suit the board'], ['#3b2c24', 'Brown'], ['#26406b', 'Blue'], ['#a3323f', 'Red'], ['#33613f', 'Green'], ['#c9772b', 'Amber'], ['#f6f1e4', 'Cream']];
    const PAPERS = [['butter', '#fbe79a', 'Butter'], ['rose', '#f9ccc6', 'Rose'], ['mint', '#cfe6c4', 'Mint'], ['sky', '#c6e0ea', 'Sky'], ['peach', '#fbd2a6', 'Peach'], ['cream', '#fff9ea', 'Cream']];
    const THREADS = [['#b3262e', 'Red'], ['#e8d9bd', 'Cream'], ['#2f5a78', 'Blue'], ['#c08a34', 'Gold']];
    const TAPES = ['stripe', 'check', 'linen', 'leafy', 'dotty', 'gingham', 'petals', 'hearts'];

    /* ── icons: the diary's own set, and a few more in the same hand ── */
    const MORE = {
        crop: 'M7.500 3.500v13h13M3.500 7.500h13v13',
        smile: 'M12 4a8 8 0 1 0 .01 0M9 10v.6M15 10v.6M8.600 13.800c1.800 2.500 5 2.500 6.800 0', sticker: 'M5.500 4.500h13v8.200l-6 6.800h-7zM18.300 12.800h-5.800v6.500M8.500 9.300v.4M12.500 9.300v.4M8.700 12.300c.8.9 1.800 1.100 2.800.8',
        note: 'M4.800 4.800h14.400v9.400l-5 5H4.800zM19 14.300h-4.900v4.800M8 9h8M8 12.500h4.500', cut: 'M7.200 14.300a2.600 2.600 0 1 0 .01 0M16.800 14.300a2.600 2.600 0 1 0 .01 0M8.700 14.800L15.800 4M15.300 14.800L8.200 4', thread: 'M5 6.500a1.500 1.500 0 1 0 .01 0M19 6.500a1.500 1.500 0 1 0 .01 0M5.800 9c1.500 7 10.900 7 12.400 0',
        layout: 'M4.500 4.500h8v9h-8zM15.500 4.500h4v6h-4zM15.500 13.500h4v6h-4zM4.500 16.500h8v3h-8z', brush: 'M4.500 5.500h15v5h-15zM12 10.500v3.500M10 14h4v5.500h-4z', watch: 'M12 4.500a7.500 7.500 0 1 0 .01 0M10.200 9v6l4.800-3z', space: 'M4.500 7c0-3.300 15-3.300 15 0v10c0 3.300-15 3.300-15 0zM4.500 7c0 3.300 15 3.300 15 0M4.500 12c0 3.300 15 3.300 15 0',
        undo: 'M4.800 6.800v6.200H11M5.200 12.600C7.300 9.600 10.300 8.200 13.400 8.500c3.500.4 5.800 3 6.600 7.300', redo: 'M19.200 6.800v6.200H13M18.800 12.600C16.700 9.600 13.700 8.200 10.600 8.500c-3.500.4-5.800 3-6.600 7.300', dots: 'M6 11a1 1 0 1 0 .01 0M12 11a1 1 0 1 0 .01 0M18 11a1 1 0 1 0 .01 0', fit: 'M9 4.500H4.500V9M15 4.500h4.500V9M9 19.500H4.500V15M15 19.500h4.500V15M9 9h6v6H9z', pin: 'M9 4h6l-.8 5.200c1.800.9 2.800 2.300 3 4.300H6.800c.2-2 1.200-3.400 3-4.300zM12 13.500V20', hand: 'M7 19.500c-1.600-2.300-3.500-5-2.800-6.300.8-1.200 2.300.3 3.300 1.600V6.500a1.300 1.300 0 0 1 2.600 0V11 5a1.300 1.300 0 0 1 2.600 0v6-5a1.300 1.300 0 0 1 2.600 0v6-3.500a1.300 1.300 0 0 1 2.600 0V14c0 3-1 4.300-1.800 5.500z', behind: 'M4.500 4.500h11v11h-11zM18.500 9h1v10.500H9v-1', shape: 'M8.500 4.500a4 4 0 1 0 .01 0M13 13h6.500v6.500H13zM16.500 4l3.500 6h-7z', minus: 'M5 12h14', unlock: 'M6.500 10.500h11a1.200 1.200 0 0 1 1.200 1.200v6.900a1.200 1.200 0 0 1-1.200 1.200h-11a1.200 1.200 0 0 1-1.200-1.200v-6.900a1.200 1.200 0 0 1 1.200-1.200zM8.200 10.500V8a3.800 3.800 0 0 1 7.400-1.200M12 14v2.300', wall: 'M4.500 5h6.500v8H4.500zM13 7.500h6.500v8H13zM6 16h5v3.500H6z', type: 'M5 7.500h14v9H5zM8 14l2-4.500L12 14M8.700 12.600h2.600M14 9.500V14h2.500'
    };
    Object.assign(MORE, {
        pick: 'M4.500 8V4.500H8M16 4.500h3.500V8M19.500 16v3.500H16M8 19.500H4.500V16M8.500 12l2.500 2.700 4.700-5.400', swap: 'M4.800 8.500h13.700M15 4.800l3.700 3.700L15 12.200M19.200 15.500H5.500M9 11.800l-3.700 3.700L9 19.200', week: 'M5 6.500h14v13H5zM5 10.500h14M9 4.500v3.500M15 4.500v3.500', guides: 'M12 3.500v17M3.500 12h17M6 6h3v3H6zM15 15h3v3h-3z',
        chalk: 'M6 14.700L15.500 5.200l3 3L9 17.700zM4.500 20.300h7', crayon: 'M5 19l1.200-4.500L15.500 5.200l3.300 3.300-9.300 9.300zM6.200 14.500l3.300 3.300M13.300 7.400l3.300 3.300', water: 'M19.500 4.500c-4 2-7.500 5-9.500 8l2.200 2.200c3-2 6-5.700 7.300-10.200zM9.300 13.300c-2.300.2-3.300 1.700-3.300 3.700 0 1.300-.8 2-1.800 2.300 3.800 1 7.800.2 7.800-3.500', glitter: 'M10 4.500c.6 3.800 1.700 4.900 5.500 5.500-3.800.6-4.900 1.700-5.500 5.500-.6-3.800-1.700-4.900-5.500-5.500 3.800-.6 4.900-1.700 5.500-5.500zM17 14c.3 1.900.9 2.500 2.800 2.800-1.900.3-2.500.9-2.800 2.800-.3-1.900-.9-2.500-2.800-2.800 1.900-.3 2.500-.9 2.800-2.800z',
        fill: 'M10.500 4.500l7.500 7.500-6.700 6.700a1.500 1.500 0 0 1-2.100 0L4.300 13.800a1.500 1.500 0 0 1 0-2.100zM4 12.500h13.500M19.800 15.500c1 1.500 1.500 2.300 1.500 3a1.500 1.500 0 0 1-3 0c0-.7.500-1.500 1.500-3z', turnL: 'M4.500 5v5h5M5 9.700A8 8 0 1 1 4.300 14', turnR: 'M19.500 5v5h-5M19 9.700A8 8 0 1 0 19.700 14', flip: 'M12 3.500v2.500M12 9v2.500M12 14.500V17M12 19.500v1M9 6.500L3.500 17.500H9zM15 6.500l5.500 11H15z',
        dropper: 'M13.500 7.500l3 3M11.800 9.200l-6.500 6.500-.8 3.800 3.800-.8 6.500-6.500M13 6.500l1.800-1.800c1.800-1.800 5.300 1.600 3.500 3.500L16.500 10'
    });
    const C = window.oluDiaryCraft, icon = (n) => (MORE[n] ? `<svg class="dy-i" viewBox="0 0 24 24" aria-hidden="true"><path d="${MORE[n]}"/></svg>` : C.icon(n));

    /* a picture, once */
    const pics = new Map(), pic = (src) => { if (!pics.has(src)) { const im = new Image(), p = new Promise((ok, no) => { im.onload = () => ok(im); im.onerror = () => no(new Error('picture')); }); im.src = src; p.catch(() => pics.delete(src)); pics.set(src, p); } return pics.get(src); };
    /* more ways to write, only on the board; fetched the first time the board is opened */
    const MORE_FONTS = [["'Great Vibes', cursive", 'Wedding script', 1.02], ["'Sacramento', cursive", 'Fine script', 1.12], ["'Satisfy', cursive", 'Brush script', .92], ["'Lobster', cursive", 'Bold script', .84], ["'Homemade Apple', cursive", 'Old letter', .66], ["'Shadows Into Light', cursive", 'Soft hand', .96], ["'Reenie Beanie', cursive", 'Quick note', 1.18], ["'Rock Salt', cursive", 'Rough pen', .56], ["'Abril Fatface', serif", 'Magazine title', .78], ["'Cinzel', serif", 'Stone letters', .72], ["'Fredoka', sans-serif", 'Round and soft', .8], ["'Limelight', cursive", 'Old cinema', .72]];
    if (!document.getElementById('pwFonts')) { const l = el('link'); l.id = 'pwFonts'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Great+Vibes&family=Sacramento&family=Satisfy&family=Lobster&family=Homemade+Apple&family=Shadows+Into+Light&family=Reenie+Beanie&family=Rock+Salt&family=Abril+Fatface&family=Cinzel:wght@600&family=Fredoka:wght@600&family=Limelight&display=swap'; document.head.append(l); }

    const FONTS = [...C.FONTS, ...MORE_FONTS], fit = (f) => { const m = MORE_FONTS.find((x) => x[0] === f); return m ? m[2] : C.fit(f); };
    /* any colour at all: #rrggbb, and whether light writing is wanted on it */
    const isHex = (c) => /^#[0-9a-f]{6}$/i.test(c || ''), dark = (c) => isHex(c) && parseInt(c.slice(1, 3), 16) * .3 + parseInt(c.slice(3, 5), 16) * .59 + parseInt(c.slice(5), 16) * .11 < 138, fade = (c, a) => `rgba(${[1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)).join()},${a})`;
    const paperOf = (v, i) => (isHex(v) ? v : (PAPERS.find((p) => p[0] === v) || PAPERS[i])[1]);

    /* ── plain text in an editable box ── */
    function read(box) { let s = ''; (function walk(n) { n.childNodes.forEach((c) => { if (c.nodeType === 3) s += c.data; else if (c.nodeName === 'BR') s += '\n'; else { if (/^(DIV|P|LI)$/.test(c.nodeName) && s && !s.endsWith('\n')) s += '\n'; walk(c); } }); })(box); return s.replace(/\u00a0/g, ' ').replace(/\n$/, ''); }
    const write = (box, s) => { box.textContent = s ? (s.endsWith('\n') ? s + '\n' : s) : ''; };
    function editable(box, on) {
        if (!on) { box.removeAttribute('contenteditable'); box.removeAttribute('role'); return; }
        box.contentEditable = 'plaintext-only'; if (box.contentEditable !== 'plaintext-only') box.contentEditable = 'true'; box.setAttribute('role', 'textbox'); box.setAttribute('aria-multiline', 'true'); box.spellcheck = true;
        if (box._wired) return; box._wired = true; box.addEventListener('paste', (e) => { const t = e.clipboardData && e.clipboardData.getData('text/plain'); e.stopPropagation(); if (t == null) return; e.preventDefault(); document.execCommand('insertText', false, t); }); box.addEventListener('drop', (e) => e.preventDefault());
    }
    function caret(box, x, y) {
        box.focus({ preventScroll: true }); let r = null; try { if (x != null) { if (document.caretRangeFromPoint) r = document.caretRangeFromPoint(x, y); else if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(x, y); if (p) { r = document.createRange(); r.setStart(p.offsetNode, p.offset); } } } } catch (e) { r = null; }
        const s = getSelection(); if (!r || !box.contains(r.startContainer)) { r = document.createRange(); r.selectNodeContents(box); r.collapse(false); } r.collapse(x != null); s.removeAllRanges(); s.addRange(r);
    }
    return { clamp, sleep, rand, el, haptic, calm, newId, When, LOOKS, DIR, PINS, TAPES, INKS, PAPERS, THREADS, pic, FONTS, fit, isHex, dark, fade, paperOf, icon, read, write, editable, caret, craft: C, things: window.oluDiaryThings };
})();
