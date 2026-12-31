/* ─── Our Little Board: what a piece looks like ───
   A piece is a few words: what it is, where its middle lies, how wide it is
   and how it is turned. Everything is in board units; the board as a whole is
   moved and zoomed, never the pieces one by one. Nothing here is saved. */
OurBoard.pieces = (() => {
    'use strict';
    const P = OurBoard, { el, clamp } = P, pct = (v) => (v * 100).toFixed(2) + '%';
    const seed = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), h | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

    /* ── outlines, as points on a box of width 1 and height `ar` ── */
    const poly = (l, ar) => `polygon(${l.map(([x, y]) => `${pct(x)} ${pct(y / ar)}`).join(',')})`;
    const HEART = (() => { const l = []; for (let i = 0; i < 180; i++) { const t = i / 180 * Math.PI * 2; l.push([(16 * Math.sin(t) ** 3) / 32.200 + .5, .443 - (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 32.200 - .075]); } const y0 = Math.min(...l.map((p) => p[1])); return l.map(([x, y]) => [x, y - y0]); })(), HEART_AR = +Math.max(...HEART.map((p) => p[1])).toFixed(4);
    function torn(id, ar, inset, rough) {
        const r = seed(id), l = [], side = (n, f) => { let w = 0; for (let i = 0; i < n; i++) { w = w * .55 + (r() - .5) * rough; l.push(f(i / n, inset + Math.abs(w) + r() * rough * .35)); } }, nx = 34, ny = Math.max(12, Math.round(34 * ar));
        side(nx, (t, d) => [inset + t * (1 - inset * 2), d]); side(ny, (t, d) => [1 - d, inset + t * (ar - inset * 2)]); side(nx, (t, d) => [1 - inset - t * (1 - inset * 2), ar - d]); side(ny, (t, d) => [d, ar - inset - t * (ar - inset * 2)]); return poly(l, ar);
    }
    function perforated(ar) {
        const n = 13, m = Math.max(4, Math.round(n * ar)), l = [], a = 1 / n, b = ar / m, R = a * .29, bite = (cx, cy, from) => { for (let i = 0; i <= 5; i++) { const t = from - i / 5 * Math.PI; l.push([cx + Math.cos(t) * R, cy + Math.sin(t) * R]); } };
        for (let i = 0; i < n; i++) { l.push([i * a + a * .2, 0]); bite((i + .5) * a, 0, Math.PI); } for (let i = 0; i < m; i++) bite(1, (i + .5) * b, Math.PI * 1.5); for (let i = n - 1; i >= 0; i--) bite((i + .5) * a, ar, 0); for (let i = m - 1; i >= 0; i--) bite(0, (i + .5) * b, Math.PI * .5);
        const fix = l.map(([x, y]) => [clamp(x, 0, 1), clamp(y, 0, ar)]); return poly(fix, ar);
    }
    /* the soft shadow of an odd shape, drawn once and very small: a live filter would be worked out again at every zoom */
    const shades = new Map();
    function shade(clip, ar, w) {
        const id = clip + '|' + Math.round(Math.log(w) * 8); if (shades.has(id)) return shades.get(id); const N = 140, k = N / w, e = 16 * k, c = el('canvas'), g = c.getContext('2d'); c.width = Math.ceil(N + e * 2); c.height = Math.ceil(N * ar + e * 2); const at = 4000;
        g.translate(-at, 0); for (const [y, blur, a] of [[5, 13, .44], [1.5, 4, .46]]) { g.shadowOffsetX = at; g.shadowOffsetY = y * k; g.shadowBlur = blur * k; g.shadowColor = `rgba(46,24,10,${a})`; const p = new Path2D(); for (const m of clip.matchAll(/(-?[\d.]+)% (-?[\d.]+)%/g)) p.lineTo(e + m[1] / 100 * N, e + m[2] / 100 * N * ar); p.closePath(); g.fillStyle = '#000'; g.fill(p); }
        const u = c.toDataURL('image/webp', .9); if (shades.size > 160) shades.clear(); shades.set(id, u); return u;
    }
    /* ── more outlines ── */
    const TAU = Math.PI * 2, ring_ = (n, f) => Array.from({ length: n }, (_, i) => f(i / n * TAU));
    /* laid on a box of width 1; its own height comes with it */
    const boxed = (l) => { const x = l.map((p) => p[0]), y = l.map((p) => p[1]), x0 = Math.min(...x), y0 = Math.min(...y), w = Math.max(...x) - x0, h = Math.max(...y) - y0; return { pts: l.map((p) => [(p[0] - x0) / w, (p[1] - y0) / w]), ar: +(h / w).toFixed(4) }; };
    /* round petals side by side: d is how far out they sit, q how large they are */
    const petals = (n, d, q) => boxed(ring_(n * 22, (t) => { const u = TAU / n, f = ((t + u / 2) % u + u) % u - u / 2, r = d * Math.cos(f) + Math.sqrt(Math.max(0, q * q - (d * Math.sin(f)) ** 2)); return [Math.sin(t) * r, -Math.cos(t) * r]; }));
    /* straight sides with soft corners */
    const soft = (l, r) => boxed(l.flatMap((p, i) => { const q = l[(i + l.length - 1) % l.length], z = l[(i + 1) % l.length], to = (m) => { const k = Math.min(r / Math.hypot(m[0] - p[0], m[1] - p[1]), .5); return [p[0] + (m[0] - p[0]) * k, p[1] + (m[1] - p[1]) * k]; }, A = to(q), B = to(z); return Array.from({ length: 9 }, (_, j) => { const t = j / 8, c = 1 - t; return [c * c * A[0] + 2 * c * t * p[0] + t * t * B[0], c * c * A[1] + 2 * c * t * p[1] + t * t * B[1]]; }); }));
    const FORMS = {
        heart: { pts: HEART, ar: HEART_AR }, flower: petals(6, .31, .19), clover: petals(4, .27, .23), scallop: petals(14, .41, .105),
        star: soft(ring_(10, (t) => { const r = Math.round(t / TAU * 10) % 2 ? .3 : .5; return [Math.sin(t) * r, -Math.cos(t) * r]; }), .1), hexagon: soft(ring_(6, (t) => [Math.sin(t) * .5, -Math.cos(t) * .5]), .1),
        pebble: boxed(ring_(110, (t) => { const r = .5 * (1 + .075 * Math.sin(2 * t + .7) + .05 * Math.sin(3 * t + 2.2)); return [Math.sin(t) * r, -Math.cos(t) * r * .94]; }))
    };
    /* these follow the photo: any height will do */
    const bite = (cx, cy, r, from, turn, n = 9) => Array.from({ length: n }, (_, i) => { const t = from + turn * i / (n - 1); return [cx + Math.cos(t) * r, cy + Math.sin(t) * r]; });
    const label = (ar, r = .11) => { const H = Math.PI / 2; r = Math.min(r, ar * .3); return poly([...bite(0, 0, r, H, -H), ...bite(1, 0, r, Math.PI, -H), ...bite(1, ar, r, -H, -H), ...bite(0, ar, r, 0, -H)], ar); };
    const ticket = (ar, r = .075) => { const c = .025, H = Math.PI; r = Math.min(r, ar * .2); return poly([[c, 0], [1 - c, 0], [1, c], ...bite(1, ar / 2, r, -H / 2, -H, 15), [1, ar - c], [1 - c, ar], [c, ar], [0, ar - c], ...bite(0, ar / 2, r, H / 2, -H, 15), [0, c]], ar); };

    /* how a photo is cut: name, room around it (left, top, right, bottom) as a share of its width */
    const SHAPES = { print: ['White border', .045, .045, .045, .045], polaroid: ['Polaroid', .06, .06, .06, .2], plain: ['No border', 0, 0, 0, 0], round: ['Soft corners', .04, .04, .04, .04], film: ['Film', .125, .03, .125, .03], torn: ['Torn paper', .03, .03, .03, .03], stamp: ['Stamp', .065, .065, .065, .065], ticket: ['Ticket', .04, .04, .04, .04], label: ['Old label', .04, .04, .04, .04], arch: ['Arch', .04, .04, .04, .04], oval: ['Oval', .035, .035, .035, .035], petal: ['Petal', .035, .035, .035, .035], circle: ['Circle', .035, .035, .035, .035], heart: ['Heart', .035, .035, .035, .035], flower: ['Flower', .035, .035, .035, .035], clover: ['Clover', .035, .035, .035, .035], scallop: ['Scalloped', .035, .035, .035, .035], star: ['Star', .035, .035, .035, .035], hexagon: ['Hexagon', .035, .035, .035, .035], pebble: ['Pebble', .035, .035, .035, .035], cut: ['Cut out', 0, 0, 0, 0] };
    /* the edge around it: name, paper, a plain colour to show it by */
    const RIMS = { '': ['White', '', '#fffdf8'], cream: ['Cream', '#f1e3c8'], kraft: ['Kraft', '#c69d70'], gold: ['Gold', 'linear-gradient(135deg, #f1dca6, #b98d45 34%, #ecd296 54%, #a87c38 80%, #dcbc7b)'], rose: ['Rose', '#e9b9b6'], sage: ['Sage', '#b4c3a2'], sky: ['Sky', '#b3cbd9'], black: ['Black', '#2b2422'], none: ['None', 'none'] };
    /* the light in it */
    const TONES = { '': ['As it is', ''], warm: ['Warm', 'sepia(.18) saturate(1.14)'], golden: ['Golden hour', 'sepia(.32) saturate(1.3) hue-rotate(-8deg) brightness(.98)'], fresh: ['Fresh', 'saturate(1.18) contrast(1.04) brightness(1.02)'], cool: ['Cool', 'saturate(.88) hue-rotate(9deg) brightness(1.04)'], faded: ['Faded', 'contrast(.84) saturate(.72) brightness(1.07)'], sepia: ['Sepia', 'sepia(.72) contrast(.96) brightness(.98)'], mono: ['Black and white', 'grayscale(1) contrast(1.08)'], noir: ['Deep black', 'grayscale(1) contrast(1.38) brightness(.93)'] };
    const rimOf = (v) => (P.isHex(v) ? ['Your colour', v, v] : RIMS[v] || RIMS['']);
    const LOOSE = { torn: 1, stamp: 1, ticket: 1, label: 1 }, shapeOf = (it) => (SHAPES[it.shape] ? it.shape : 'print'), fixed = (s) => (s === 'circle' ? 1 : FORMS[s] ? FORMS[s].ar : 0);
    /* how wide the edge is, next to how wide it comes: 1 is as it comes. Film has its holes there, so it keeps its own */
    const EDGE = [.2, 4], edged_ = (s) => !/^(plain|cut|film)$/.test(s);
    const sides = (s, rim, ew) => { const [, L, T, R, B] = rim === 'none' && s !== 'polaroid' && s !== 'film' ? [0, 0, 0, 0, 0] : SHAPES[s], k = edged_(s) && ew > 0 ? clamp(ew, EDGE[0], EDGE[1]) : 1; return k === 1 ? [L, T, R, B] : [L * k, T * k, R * k, s === 'polaroid' ? B + L * (k - 1) : B * k]; };
    const arOf = (it) => fixed(it.shape) || it.ar || 1;
    /* a photo in shares of its width: the room around the picture, how wide and high the picture is, how high all of it is */
    function geo(it) {
        const s = shapeOf(it), bare = it.rim === 'none' && s !== 'polaroid' && s !== 'film', [L, T, R, B] = sides(s, it.rim, it.ew), ar = arOf(it), inner = 1 - L - R, whole = !!(fixed(s) || LOOSE[s]), hIn = whole ? ar - T - B : ar * inner; return { s, L, T, R, B, ar, inner, hIn, all: whole ? ar : hIn + T + B, r: hIn / inner, bare };
    }
    /* the `ar` that gives a picture of this height to its width */
    const arFor = (shape, rim, r, ew) => { if (!LOOSE[shape]) return r; const [L, T, R, B] = sides(shape, rim, ew); return r * (1 - L - R) + T + B; };
    /* a picture that is turned, [degrees, mirrored, its own height to its width], and still covers a window of w by h.
       `fit` says where its spare part lies and how close it is; w and h come back as its own size, x and y as
       how far the middle of the window is from its middle, along its own sides */
    function cover(w, h, [deg, , r], fit) { const a = deg * Math.PI / 180, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), bw = w * c + h * s, bh = w * s + h * c, [fx, fy, z] = fit || [50, 50, 1], W1 = Math.max(bw, bh / r) * z, H1 = W1 * r; return { w: W1, h: H1, x: (fx - 50) / 100 * (W1 - bw), y: (fy - 50) / 100 * (H1 - bh) }; }
    const cutOf = (it, s, ar, tag = '') => (FORMS[s] ? poly(FORMS[s].pts, FORMS[s].ar) : s === 'torn' ? (tag ? torn(it.id + 'i', ar, .004, .02) : torn(it.id, ar, 0, .02)) : s === 'stamp' ? (tag ? '' : perforated(ar)) : s === 'ticket' ? ticket(ar) : s === 'label' ? label(ar) : '');
    const roundOf = (s, w, ar, d = 0) => { const p = (v) => Math.max(0, v - d).toFixed(1) + 'px'; return s === 'circle' || s === 'oval' ? '50%' : s === 'round' ? p(w * .1) : s === 'arch' ? `${p(w / 2)} ${p(w / 2)} ${p(w * .02)} ${p(w * .02)}` : s === 'petal' ? `${p(Math.min(1, ar) * w * .46)} ${p(w * .05)}` : ''; };
    /* the holes along a strip of film, always a whole number of them */
    const holes = (w, h) => { const n = Math.max(3, Math.round(h / (w * .1))), a = h / n, x = w * .125, svg = encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 16" preserveAspectRatio="none"><rect x="5.500" y="3.600" width="9" height="8.800" rx="1.800" fill="#e9dfcd"/></svg>'), u = `url("data:image/svg+xml,${svg}")`; return `${u} 0 0 / ${x.toFixed(2)}px ${a.toFixed(2)}px repeat-y, ${u} 100% 0 / ${x.toFixed(2)}px ${a.toFixed(2)}px repeat-y, #1f1a18`; };

    /* ── voices are little cassettes ── */
    const REEL = '<svg class="pw-reel" viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="#f4ecdd"/><circle cx="20" cy="20" r="18" fill="none" stroke="#2b211c" stroke-opacity=".35"/><g fill="#3a2c25">' + [0, 60, 120, 180, 240, 300].map((a) => `<rect x="18" y="4" width="4" height="7" rx="1.200" transform="rotate(${a} 20 20)"/>`).join('') + '</g><circle cx="20" cy="20" r="6" fill="#3a2c25"/></svg>';
    const CASSETTE = `<div class="pw-cas"><i class="pw-scr"></i><i class="pw-scr"></i><i class="pw-scr"></i><i class="pw-scr"></i><div class="pw-lab"><span class="pw-say"></span><b class="pw-len"></b><div class="pw-win">${REEL}<i class="pw-roll"></i>${REEL}</div><button type="button" class="pw-go" aria-label="Play this voice"><svg class="p" viewBox="0 0 24 24"><path d="M8.500 5.600v12.800a1 1 0 0 0 1.500.860l10.400-6.400a1 1 0 0 0 0-1.720L10 4.740a1 1 0 0 0-1.500.860z"/></svg><svg class="s" viewBox="0 0 24 24"><path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z"/></svg></button></div><div class="pw-foot"><i></i><i></i></div></div>`;

    /* ── an emoji with a white edge, like a sticker cut from its sheet ── */
    const edged = new Map();
    function edge(s) {
        if (!edged.has(s)) edged.set(s, new Promise((ok) => {
            const N = 420, F = 290, R = 17, mk = () => { const c = el('canvas'); c.width = c.height = N; return c; }, a = mk(), g = a.getContext('2d', { willReadFrequently: true }); g.font = `${F}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const m = g.measureText(s), dy = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2; g.fillText(s, N / 2, N / 2 + dy);
            const w = mk(), q = w.getContext('2d'); q.drawImage(a, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#fffdf8'; q.fillRect(0, 0, N, N); const o = mk(), h = o.getContext('2d'); for (const k of [R, R * .55]) for (let i = 0; i < 28; i++) h.drawImage(w, Math.cos(i / 28 * Math.PI * 2) * k, Math.sin(i / 28 * Math.PI * 2) * k); h.drawImage(a, 0, 0); o.toBlob((b) => ok(b ? URL.createObjectURL(b) : ''), 'image/webp', .92);
        }));
        return edged.get(s);
    }
    const rows = (it) => (Array.isArray(it.rows) && it.rows.length ? it.rows.map((r) => [r[0] ? 1 : 0, String(r[1] || '')]) : [[0, '']]);
    const names = { photo: 'Photo', text: 'Writing', note: 'Sticky note', list: 'List', emoji: 'Emoji', sticker: 'Sticker', voice: 'Voice', shape: 'Shape', slot: 'Place for a photo', patch: 'Board' };
    const fits = P.fit;

    /* env: media(it) → address, look() → the look of the board, snap(key) → pictures of a smaller board, still */
    function build(it, env) {
        const n = el('div', 'pw-piece pw-' + it.k); n._it = it; n.dataset.id = it.id; const box = el('div', 'pw-in'); n.append(box);
        if (it.k === 'photo') { box.innerHTML = '<i class="pw-shd"></i><div class="pw-paper"><div class="pw-im"><img alt="" draggable="false"></div><div class="pw-cap"></div></div>'; const im = box.querySelector('img'); im.addEventListener('load', () => n.classList.add('is-here')); im.addEventListener('error', () => { if (im.src) lost(n); }); env.media(it).then((u) => { if (u) im.src = u; else lost(n); }, () => lost(n)); }
        else if (it.k === 'slot') box.innerHTML = `<div class="pw-place">${P.icon('photo')}<span></span></div>`;
        else if (it.k === 'text') box.innerHTML = '<div class="pw-t"></div>';
        else if (it.k === 'note') box.innerHTML = '<div class="pw-sheet-of"><div class="pw-t"></div><div class="pw-by"></div></div>';
        else if (it.k === 'list') box.innerHTML = '<div class="pw-card"><div class="pw-rows"></div><div class="pw-by"></div></div>';
        else if (it.k === 'emoji') box.innerHTML = '<span class="pw-e"></span>';
        else if (it.k === 'sticker') { const im = el('img', 'pw-st'), t = P.things.get(it.s); im.alt = ''; im.draggable = false; if (t && t.solid) im.classList.add('is-solid'); if (t && t.ar < .2) im.classList.add('is-tape'); box.append(im); P.things.picture(it.s).then((u) => { im.src = u; }, () => lost(n)); }
        else if (it.k === 'voice') { box.innerHTML = CASSETTE; n.dataset.vk = 'patch:' + it.p; const t = box.querySelector('.pw-len'), len = env.mmss(it.secs || 0); t.textContent = len; n._time = { set textContent(v) { t.textContent = v || len; } }; n._bars = []; }
        else if (it.k === 'shape') n.setAttribute('data-f', it.f);
        else if (it.k === 'patch') box.innerHTML = '<div class="pw-patch"><div class="pw-quilt"></div><span class="pw-date"></span></div>';
        paint(n, it, env); return n;
    }
    const lost = (n) => { if (n.classList.contains('is-lost')) return; n.classList.add('is-lost', 'is-here'); const s = el('span', 'pw-lost'); s.textContent = 'This photo is not here any more'; (n.querySelector('.pw-im') || n).append(s); };
    function place(n, it) { n.style.transform = `translate(${it.x}px,${it.y}px) translate(-50%,-50%) rotate(${it.r || 0}deg)`; }
    const auto = (it, env) => it.color || (it.look === 'high' ? (P.dark(it.ec) ? '#fff6e8' : '#3b2c24') : it.look === 'strip' ? '#3b2c24' : it.k === 'note' || it.k === 'list' ? (P.dark(it.paper) ? '#fff6e8' : '#3b2c24') : env.look().ink);

    /* ── ways to dress up words ── : name, the second colour it starts with, how it is drawn.
       Only shadows and backgrounds, so a saved picture shows the same */
    const round_ = (n, r, c) => ring_(n, (t) => `${(Math.cos(t) * r).toFixed(3)}em ${(Math.sin(t) * r).toFixed(3)}em 0 ${c}`).join();
    const WORDS = {
        plain: ['Plain'], outline: ['Outline', (ink) => (P.dark(ink) ? '#fffaf0' : '#4a2a24'), (c) => `${round_(20, .07, c)},0 .1em .1em rgba(40,20,8,.34)`], high: ['Highlighter', () => '#f8dc72'], shadow: ['Soft shadow', () => '#2a1810', (c) => `.04em .06em .07em ${P.fade(c, .52)}`],
        block: ['Block shadow', (ink) => (P.dark(ink) ? '#e3ad9c' : '#7d3340'), (c) => Array.from({ length: 9 }, (_, i) => `${((i + 1) * .011).toFixed(3)}em ${((i + 1) * .011).toFixed(3)}em 0 ${c}`).join()], glow: ['Glow', () => '#ffc766', (c) => `0 0 .04em ${P.fade('#ffffff', .75)},0 0 .13em ${c},0 0 .32em ${c},0 0 .66em ${c}`], label: ['Label tape'], strip: ['Paper strip']
    };
    const second = (it, ink) => (P.isHex(it.ec) ? it.ec : WORDS[it.look] && WORDS[it.look][1] ? WORDS[it.look][1](ink) : ''), bendable = (it) => !/^(high|label|strip)$/.test(it.look || '');
    /* letters as they are seen: a sign that joins the one before stays with it */
    const cutter = window.Intl && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null, letters = (s) => (cutter ? [...cutter.segment(s)].map((x) => x.segment) : [...s]); let ruler = null;
    /* words on a curve: arc goes from -100, a smile, to 100, nearly a circle */
    function bend(n, it, t, size, sh) {
        const inn = n.firstChild, on = !!it.arc && bendable(it) && (it.s || '').trim().length > 1; let a = n.querySelector('.pw-arc'); n.classList.toggle('has-arc', on); if (!on) { if (a) { a.remove(); inn.style.height = ''; n._arc = ''; } return; }
        const fam = t.style.fontFamily, text = it.s.replace(/\s+/g, ' ').trim(), k = [text, fam, size, it.arc, sh, t.style.color].join('|'); if (!a) { a = el('div', 'pw-arc'); a.setAttribute('aria-hidden', 'true'); inn.append(a); n._arc = ''; }
        if (n._arc !== k) {
            n._arc = k; ruler = ruler || el('canvas').getContext('2d'); ruler.font = `600 ${size}px ${fam}`; const L = ruler.measureText(text).width, th = clamp(it.arc, -100, 100) / 100 * 5.300, up = th > 0, R = L / Math.abs(th), mid = R + size * (up ? .32 : .16), l = []; let pre = '', was = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
            for (const g of letters(text)) { pre += g; const w = ruler.measureText(pre).width, f = ((was + w) / 2 - L / 2) / R * 1, x = Math.sin(f) * mid, y = up ? -Math.cos(f) * mid : Math.cos(f) * mid, r = up ? f : -f, hw = (w - was) / 2 + size * .05, hh = size * .56, bx = Math.abs(hw * Math.cos(r)) + Math.abs(hh * Math.sin(r)), by = Math.abs(hw * Math.sin(r)) + Math.abs(hh * Math.cos(r)); was = w; x0 = Math.min(x0, x - bx); x1 = Math.max(x1, x + bx); y0 = Math.min(y0, y - by); y1 = Math.max(y1, y + by); l.push([g, x, y, r]); }
            const layer = (cls) => { const b = el('div', cls); b.append(...l.filter((q) => q[0] !== ' ').map(([g, x, y, r]) => { const s = el('span'); s.textContent = g; s.style.transform = `translate(${(x - x0).toFixed(1)}px,${(y - y0).toFixed(1)}px) translate(-50%,-50%) rotate(${r.toFixed(4)}rad)`; return s; })); return b; }, back = sh ? [layer('pw-arc-sh')] : []; if (back[0]) back[0].style.textShadow = sh; a.replaceChildren(...back, layer('')); a.style.cssText = `font-family:${fam.replace(/"/g, "'")};font-size:${size}px;color:${t.style.color}`; n._box = [x1 - x0, y1 - y0];
        }
        n.style.width = n._box[0].toFixed(1) + 'px'; n.style.maxWidth = 'none'; inn.style.height = n._box[1].toFixed(1) + 'px';
    }

    /* when it was written and by whom, small at the bottom of a note or a list.
       `ft` says what of it to show: nothing written there is both, d the date, w who, n neither */
    const FOOT = [['', 'Date and letter'], ['d', 'Only the date'], ['w', 'Only the letter'], ['n', 'Neither']];
    function foot(n, it, size) {
        const f = n.querySelector('.pw-by'), day = it.t > 0 && !/^[wn]$/.test(it.ft || ''), who = (it.by === 1 || it.by === 2) && !/^[dn]$/.test(it.ft || ''), sig = [day && it.t, who && it.by].join(); f.hidden = !day && !who; f.style.fontSize = size.toFixed(2) + 'px'; f.classList.toggle('is-pale', P.dark(it.paper)); if (f._sig !== sig) { f._sig = sig; const a = el('span'), b = el('b', 'is-' + (it.by === 2 ? 'M' : 'J')); if (day) a.textContent = P.When.date(it.t); b.textContent = it.by === 2 ? 'M' : 'J'; b.title = 'From ' + b.textContent; f.replaceChildren(a, ...(who ? [b] : [])); } return !f.hidden;
    }

    function paint(n, it, env) {
        place(n, it); n.classList.toggle('is-locked', !!it.lock); n.setAttribute('aria-label', (names[it.k] || 'Piece') + (it.lock ? ', locked' : '')); const q = (s) => n.querySelector(s), st = n.style;
        if (it.k === 'text') {
            const t = q('.pw-t'), look = WORDS[it.look] ? it.look : 'plain'; st.width = 'max-content'; st.maxWidth = it.mw + 'px'; t.className = 'pw-t is-' + look; t.style.fontFamily = look === 'label' ? "'Quicksand', sans-serif" : it.font || "'Caveat', cursive"; t.style.fontSize = (it.fs * (look === 'label' ? .72 : fits(it.font || 'Caveat'))).toFixed(2) + 'px'; t.style.textAlign = it.al || 'center'; t.style.color = look === 'label' ? '' : auto(it, env);
            t.style.setProperty('--lab', { '#3b2c24': '#33261f', '#26406b': '#27456f', '#a3323f': '#a32f3c', '#33613f': '#2f5e40', '#c9772b': '#c4742b', '#f6f1e4': '#ece3cf' }[it.color] || (P.isHex(it.color) ? it.color : '#a32f3c')); t.classList.toggle('is-pale', P.isHex(it.color) && !P.dark(it.color) && it.color !== '#c9772b'); const c2 = second({ ...it, look }, P.isHex(t.style.color) ? t.style.color : auto(it, env)), sh = WORDS[look][2] ? WORDS[look][2](c2) : ''; t.style.textShadow = sh; t.style.setProperty('--hi', c2 || 'transparent'); n.firstChild.style.textAlign = it.al || 'center'; t.classList.toggle('is-chalk', look === 'plain' && env.look() === P.LOOKS.slate); if (t !== document.activeElement && P.read(t) !== (it.s || '')) P.write(t, it.s); t.style.clipPath = look === 'strip' ? torn(it.id, .22, 0, .012) : ''; bend(n, it, t, parseFloat(t.style.fontSize), sh);
        } else st.width = it.w + 'px';
        if (it.k === 'photo') {
            const { s, L, T, ar, inner, hIn, all, r, bare } = geo(it), pap = q('.pw-paper'), im = q('.pw-im'), pic = q('img'), cap = q('.pw-cap'), rim = rimOf(it.rim);
            n._ar = all; box(pap, 0, 0, it.w, it.w * all); box(im, it.w * L, it.w * T, it.w * inner, it.w * hIn); n.dataset.shape = s;
            pap.style.borderRadius = roundOf(s, it.w, all); im.style.borderRadius = roundOf(s, it.w * inner, r, s === 'circle' || s === 'oval' ? 0 : it.w * L * .4); pap.style.clipPath = cutOf(it, s, ar); im.style.clipPath = cutOf(it, s, r, 'i'); n.classList.toggle('is-clipped', !!pap.style.clipPath);
            pap.style.background = s === 'film' ? holes(it.w, it.w * all) : bare || s === 'plain' || s === 'cut' ? 'none' : rim[1]; const tone = TONES[it.tone] ? TONES[it.tone][1] : ''; if (pic.style.filter !== tone) pic.style.filter = tone;
            const sh = q('.pw-shd'); sh.hidden = !pap.style.clipPath; if (!sh.hidden) sh.style.backgroundImage = `url(${shade(pap.style.clipPath, ar, it.w)})`;
            const [fx, fy, fz] = it.fit || [50, 50, 1], tn = s !== 'cut' && it.turn; if (tn) { const c = cover(it.w * inner, it.w * hIn, tn, it.fit); pic.style.cssText = `width:${c.w.toFixed(2)}px;height:${c.h.toFixed(2)}px;left:${((it.w * inner - c.w) / 2).toFixed(2)}px;top:${((it.w * hIn - c.h) / 2).toFixed(2)}px;object-fit:fill;transform-origin:50% 50%;transform:rotate(${tn[0]}deg) translate(${(-c.x).toFixed(2)}px,${(-c.y).toFixed(2)}px)${tn[1] ? ' scaleX(-1)' : ''}${tone ? ';filter:' + tone : ''}`; n._turned = true; } else { if (n._turned) { n._turned = false; pic.style.cssText = tone ? 'filter:' + tone : ''; } pic.style.objectPosition = `${fx}% ${fy}%`; pic.style.transform = fz > 1 ? `scale(${fz})` : ''; pic.style.transformOrigin = `${fx}% ${fy}%`; } pic.alt = it.cap || 'Photo';
            const roomy = s === 'polaroid', free = !roomy && s !== 'cut'; cap.style.cssText = roomy ? `left:${it.w * .05}px;width:${it.w * .9}px;top:${it.w * (T + hIn) + it.w * .02}px;height:${it.w * .16}px;line-height:${it.w * .16}px;font-size:${it.w * .098}px;color:${P.dark(rim[2] || rim[1]) ? '#f6f1e4' : '#3b2c24'}` : `left:0;width:${it.w}px;top:${it.w * all + it.w * .025}px;min-height:${it.w * .1}px;line-height:1.1;font-size:${clamp(it.w * .088, 15, 44)}px;color:${env.look().ink}`; pap.style.overflow = 'visible'; const home = free ? n.firstChild : pap; if (cap.parentNode !== home) home.append(cap); cap.classList.toggle('is-under', free); if (cap !== document.activeElement && P.read(cap) !== (it.cap || '')) P.write(cap, it.cap); cap.hidden = !it.cap && !n.classList.contains('is-capping');
            n.firstChild.style.height = it.w * all + 'px';
        } else if (it.k === 'slot') { const s = q('.pw-place'), ar = arOf(it); s.style.height = it.w * ar + 'px'; s.style.fontSize = it.w * .1 + 'px'; s.style.clipPath = ''; s.style.borderRadius = roundOf(it.shape, it.w, ar) || it.w * .03 + 'px'; s.style.color = env.look().ink; s.lastChild.textContent = it.s || 'Add a photo'; }
        else if (it.k === 'note') { const s = q('.pw-sheet-of'), t = q('.pw-t'), c = P.paperOf(it.paper, 0), low = foot(n, it, it.w * .078); s.style.setProperty('--np', c); s.style.minHeight = it.w * .94 + 'px'; s.style.padding = `${it.w * .1}px ${it.w * .09}px ${it.w * (low ? .16 : .11)}px`; t.style.fontFamily = it.font || "'Caveat', cursive"; t.style.fontSize = (it.w * .112 * (it.fk || 1) * fits(it.font || 'Caveat')).toFixed(2) + 'px'; t.style.color = auto(it, env); t.style.minHeight = it.w * (low ? .65 : .7) + 'px'; if (t !== document.activeElement && P.read(t) !== (it.s || '')) P.write(t, it.s); }
        else if (it.k === 'list') { const c = q('.pw-card'), b = q('.pw-rows'), fs = it.w * .082; foot(n, it, it.w * .072); c.style.setProperty('--np', P.paperOf(it.paper, 5)); c.style.setProperty('--f', fs + 'px'); b.style.fontFamily = it.font || "'Patrick Hand', cursive"; b.style.fontSize = (fs * 1.05 * fits(it.font || 'Patrick')).toFixed(2) + 'px'; b.style.color = auto(it, env); if (!b.contains(document.activeElement)) { const l = rows(it), k = JSON.stringify(l); if (b._k !== k) { b._k = k; b.replaceChildren(...l.map(row)); } } }
        else if (it.k === 'emoji') { const s = q('.pw-e'); if (it.edge) { if (n._e !== it.s) { n._e = it.s; const im = el('img', 'pw-st'); im.alt = it.s; im.draggable = false; s.replaceChildren(im); edge(it.s).then((u) => { if (u) im.src = u; else s.textContent = it.s; }); } s.style.fontSize = ''; } else { n._e = ''; s.textContent = it.s; s.style.fontSize = it.w * .8 + 'px'; } s.style.height = it.w + 'px'; s.style.lineHeight = it.w * 1.02 + 'px'; }
        else if (it.k === 'voice') { const c = q('.pw-cas'), k = it.w / 240; c.style.transform = `scale(${k})`; n.firstChild.style.height = 154 * k + 'px'; c.style.setProperty('--lab', P.paperOf(it.paper, 5)); c.style.setProperty('--ink', P.dark(it.paper) ? '#fff6e8' : '#3b2c24'); q('.pw-say').textContent = it.s || (it.by === 2 ? 'From M' : 'From J'); }
        else if (it.k === 'shape') { P.shapes.paint(n, it); n.setAttribute('aria-label', ((P.shapes.DEFS[it.f] || {}).n || 'Shape') + (it.lock ? ', locked' : '')); }
        else if (it.k === 'patch') quilt(n, it, env);
        hold(n, it); badges(n, it);
    }
    const box = (e, x, y, w, h) => { e.style.left = x + 'px'; e.style.top = y + 'px'; e.style.width = w + 'px'; e.style.height = h + 'px'; };
    function row(r) {
        const e = el('div', 'pw-row' + (r[0] ? ' is-done' : ''), '<button type="button" class="pw-tick"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="b" d="M5.200 4.700c4.500-.5 9-.5 13.800-.1.500 4.700.5 9.300 0 14.300-4.700.5-9.300.5-14 0-.4-4.700-.4-9.400.2-14.200z"/><path class="t" d="M6.800 12.400c1.500 1.400 2.700 3 3.700 4.900C13 12 16 7.400 21.200 3"/></svg></button><div class="pw-li"></div>'); e.firstChild.setAttribute('aria-label', r[0] ? 'Done. Tap to undo' : 'Tick it off'); P.write(e.lastChild, r[1]); return e;
    }
    /* a pin, a piece of tape or a clip on the top edge */
    const holdable = (it) => it.k === 'photo' && it.shape !== 'cut' || it.k === 'note' || it.k === 'list';
    function hold(n, it) {
        const h = holdable(it) ? it.hold || '' : '', was = n._hold; if (was !== h) { n._hold = h; n.querySelectorAll('.pw-hold').forEach((x) => x.remove()); if (h) { const r = seed(it.id), key = h === 'pin' ? P.PINS[Math.floor(r() * 4)] : h === 'clip' ? 'clip' : P.TAPES[Math.floor(r() * P.TAPES.length)], im = el('img', 'pw-hold is-' + h); n._pin = key; im.alt = ''; im.draggable = false; P.things.picture(key).then((u) => { im.src = u; }, () => im.remove()); im.style.setProperty('--t', (h === 'tape' ? r() * 7 - 3.500 : h === 'clip' ? 4 : 0) + 'deg'); im.style.left = h === 'clip' ? (it.k === 'photo' && fixed(it.shape) ? '44%' : '16%') : 50 + (r() - .5) * 6 + '%'; n.append(im); } }
        const im = n.querySelector('.pw-hold'); if (im) { const w = it.w; im.style.width = (h === 'pin' ? clamp(w * .15, 26, 46) : h === 'clip' ? clamp(w * .1, 18, 30) : clamp(w * .36, 60, 130)) + 'px'; im.style.top = h === 'heart' ? '6%' : (it.shape === 'heart' && it.k === 'photo' ? w * .13 : h === 'clip' ? -w * .04 : h === 'pin' ? clamp(w * .035, 4, 12) : 0) + 'px'; }
    }
    function badges(n, it) {
        const re = it.re || {}, l = [1, 2].filter((w) => re[w]), k = l.map((w) => w + re[w]).join(); if (n._re === k) return; n._re = k; let b = n.querySelector('.pw-re'); if (!l.length) { if (b) b.remove(); return; } if (!b) { b = el('div', 'pw-re'); n.append(b); } b.replaceChildren(...l.map((w) => { const s = el('span'); s.textContent = re[w]; s.title = 'From ' + (w === 2 ? 'M' : 'J'); return s; }));
    }

    /* ── a week on the month board, a month on the year board ── */
    const CLOTH = ['#d9a08b', '#8fa98c', '#e3c07c', '#92b0bb', '#cf8e92', '#c9b190', '#7f9bb0', '#d8a76a'];
    async function quilt(n, it, env) {
        const p = n.querySelector('.pw-patch'), key = it.of, kids = key[0] === 'm' ? P.When.inside(key) : [], r = seed(key); p.style.height = it.w * .8 + 'px'; p.style.setProperty('--f', it.w + 'px'); p.style.setProperty('--cl', CLOTH[Math.floor(r() * CLOTH.length)]); p.querySelector('.pw-date').textContent = P.When.short(key); const now = P.When.now(key[0]); n.classList.toggle('is-now', key === now); n.classList.toggle('is-later', key.slice(1) > now.slice(1)); n.setAttribute('aria-label', 'Open ' + P.When.title(key));
        n.classList.toggle('has-new', !!(env.news && env.news(key))); const own = env.snap(key), l = kids.length ? [own, ...kids.map(env.snap)] : [own], sig = l.join(); if (n._sig === sig) return; n._sig = sig; const q = p.querySelector('.pw-quilt'), some = l.some(Boolean); n.classList.toggle('is-empty', !some); q.classList.toggle('is-many', !!kids.length && some); if (!some) { q.replaceChildren(); return; }
        const cells = kids.length ? l.slice(0, 6) : l; while (kids.length && cells.length < 6) cells.push(''); const turn = Math.floor(r() * 8);
        q.replaceChildren(...cells.map((path, i) => { const c = el('i', 'pw-cell'); c.style.setProperty('--cl', CLOTH[(turn + i * 3) % 8]); if (path) { const im = el('img'); im.alt = ''; im.draggable = false; env.snapUrl(path).then((u) => { if (u) im.src = u; else im.remove(); }, () => im.remove()); c.append(im); } return c; }));
    }

    /* ── a thread between two pieces: it hangs a little and has a twist ── */
    const NS = 'http://www.w3.org/2000/svg', sv = (t, a) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
    /* the ends are held by pins: the piece's own one, or a small red one */
    function knot(it, n) { const h = n.offsetHeight, w = n.offsetWidth, a = (it.r || 0) * Math.PI / 180, pin = n._hold === 'pin' && n.querySelector('.pw-hold'), x = pin ? (parseFloat(pin.style.left) / 100 - .5) * w : 0, y = -h / 2 + (pin ? parseFloat(pin.style.top) : Math.min(14, h * .06) + (it.k === 'photo' && it.shape === 'heart' ? h * .16 : 0)); return { x: it.x + Math.cos(a) * x - Math.sin(a) * y, y: it.y + Math.sin(a) * x + Math.cos(a) * y, r: it.r || 0, s: pin ? parseFloat(pin.style.width) : 32, key: pin ? n._pin : 'pin-red' }; }
    function thread(g, it, A, B) {
        const { x: ax, y: ay } = A, { x: bx, y: by } = B, far = Math.hypot(bx - ax, by - ay), sag = far * .13 + 12, d = `M${ax.toFixed(1)} ${ay.toFixed(1)}C${(ax + (bx - ax) * .28).toFixed(1)} ${(ay + (by - ay) * .28 + sag * 1.25).toFixed(1)} ${(ax + (bx - ax) * .72).toFixed(1)} ${(ay + (by - ay) * .72 + sag * 1.25).toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;
        if (!g.firstChild) { g.append(sv('path', { class: 'hit' }), sv('path', { class: 'sh', transform: 'translate(2 5)' }), sv('path', { class: 'y' }), sv('path', { class: 'tw' })); for (let i = 0; i < 2; i++) g.append(sv('image', { class: 'kn' })); }
        g.querySelectorAll('path').forEach((p) => p.setAttribute('d', d)); g.style.setProperty('--c', it.c || '#b3262e'); g.querySelectorAll('.kn').forEach((im, i) => { const q = i ? B : A, s = q.s; im.setAttribute('transform', `translate(${q.x.toFixed(1)} ${q.y.toFixed(1)}) rotate(${q.r})`); if (im._s !== s) { im._s = s; for (const [k, v] of [['width', s], ['height', s], ['x', -s / 2], ['y', -s / 2]]) im.setAttribute(k, v); } if (im._k !== q.key) { im._k = q.key; P.things.picture(q.key).then((u) => im.setAttribute('href', u), () => {}); } }); g._mid = [(ax + bx) / 2, (ay + by) / 2 + sag * .95];
    }
    const pen = P.inks(window.createOluDiaryPen({ haptic: P.haptic, ready() {} }));
    return { FOOT, build, paint, place, row, rows, thread, knot, badges, SHAPES, RIMS, rimOf, TONES, WORDS, second, bendable, auto, geo, arFor, EDGE, edged: edged_, cover, fixed, arOf, holdable, HEART_AR, pen, sv, names, edge, seed, CLOTH };
})();
