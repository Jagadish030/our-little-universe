/* ─── What the diary is made of ───
   Leather, linen, velvet, kraft, paper grain and the wooden desk are painted
   once, the first time they are needed, as small seamless tiles of light and
   shade. The colour comes from CSS underneath, so one tile suits every cover.
   Also here: the icons, the mood faces, and the paper and cover sets. */
window.oluDiaryCraft = (() => {
    'use strict';

    /* ── seamless noise ── */
    function maker(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
    function noise(cx, cy, seed) {
        const r = maker(seed), g = Array.from({ length: cx * cy }, r), f = (t) => t * t * (3 - 2 * t);
        return (x, y) => {                     // x and y run from 0 to 1 over the tile
            const X = x * cx, Y = y * cy, i = Math.floor(X), j = Math.floor(Y), a = f(X - i), b = f(Y - j), at = (p, q) => g[((q % cy + cy) % cy) * cx + ((p % cx + cx) % cx)];
            return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
        };
    }
    /* light falling from the top left on a bumpy surface: dark and light, with nothing in between */
    function light(w, h, height, strength, most = 150) {
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d'), im = g.createImageData(w, h), H = new Float32Array(w * h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) H[y * w + x] = height(x / w, y / h, x, y);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const v = (H[((y + 1) % h) * w + ((x + 1) % w)] - H[((y - 1 + h) % h) * w + ((x - 1 + w) % w)]) * strength, o = (y * w + x) * 4;
            im.data[o] = im.data[o + 1] = im.data[o + 2] = v > 0 ? 255 : 0; im.data[o + 3] = Math.min(most, Math.abs(v) * 255);
        }
        g.putImageData(im, 0, 0); return c;
    }
    const paints = {
        leather() {
            const n = 26, r = maker(7), pts = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pts.push([(i + .15 + r() * .7) / n, (j + .15 + r() * .7) / n]);
            const big = noise(4, 4, 3);
            return light(300, 300, (x, y) => {
                const i = Math.floor(x * n), j = Math.floor(y * n); let a = 9, b = 9;
                for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const k = pts[((j + q + n) % n) * n + ((i + p + n) % n)]; let dx = Math.abs(k[0] - x), dy = Math.abs(k[1] - y); if (dx > .5) dx = 1 - dx; if (dy > .5) dy = 1 - dy; const d = Math.hypot(dx, dy) * n; if (d < a) { b = a; a = d; } else if (d < b) b = d; }
                return Math.min(1, (b - a) * 2.6) * .8 + big(x, y) * .3;
            }, .3, 95);
        },
        linen() { const a = noise(6, 90, 11), b = noise(90, 6, 12); return light(240, 240, (x, y, X, Y) => ((X + Y) % 4 < 2 ? Math.abs(Math.sin(X * Math.PI / 4)) * (.6 + a(x, y) * .6) : Math.abs(Math.sin(Y * Math.PI / 4)) * (.6 + b(x, y) * .6)), .26, 90); },
        velvet() { const nap = noise(3, 4, 21), fine = noise(120, 120, 22), mid = noise(12, 18, 23); return light(360, 360, (x, y) => nap(x, y) * 5 + mid(x, y) * .8 + fine(x, y) * .32, .32, 80); },
        kraft() { const a = noise(110, 110, 31), b = noise(14, 60, 32), c = noise(60, 14, 33); return light(256, 256, (x, y) => a(x, y) * .7 + (b(x, y) > .8 ? .5 : 0) + (c(x, y) > .82 ? .5 : 0), .2, 70); },
        paper() { const a = noise(128, 128, 41), b = noise(40, 40, 42), c = noise(5, 5, 43); return light(256, 256, (x, y) => a(x, y) * .5 + b(x, y) * .5 + c(x, y) * .5, .075, 26); },
        wood() {
            const long = noise(3, 40, 51), fine = noise(5, 220, 52), wave = noise(3, 6, 53);
            const c = light(900, 600, (x, y, X, Y) => { const v = y + wave(x, y) * .05, ring = Math.sin((long(x, v) * 5 + v * 16) * Math.PI * 2) * .5 + .5; return ring * .55 + fine(x, v) * .5 + (Y % 150 < 2 ? -1.4 : 0); }, .34, 88);
            return c;
        }
    };
    const made = new Map();
    /* a tile as an address CSS can use; painted on first use, then kept */
    function tile(name) {
        if (!paints[name]) return Promise.resolve('');
        if (!made.has(name)) made.set(name, new Promise((ok) => setTimeout(() => { try { paints[name]().toBlob((b) => ok(b ? URL.createObjectURL(b) : ''), 'image/png'); } catch (e) { ok(''); } }, 0)));
        return made.get(name);
    }

    /* ── icons: one weight, one corner, drawn for this ── */
    const I = {
        close: 'M6 6l12 12M18 6L6 18', back: 'M14.500 5.500L8 12l6.500 6.500', next: 'M9.500 5.500L16 12l-6.500 6.500',
        list: 'M4.500 6.500h2M4.500 12h2M4.500 17.500h2M10 6.500h9.500M10 12h9.500M10 17.500h6.500',
        photo: 'M5.500 5h13A1.500 1.500 0 0 1 20 6.500v11a1.500 1.500 0 0 1-1.500 1.500h-13A1.500 1.500 0 0 1 4 17.500v-11A1.500 1.500 0 0 1 5.500 5zM4.300 16.500l4.400-4.600 3.400 3.500 2.700-2.700 4.900 4.900M15.500 9.200a.9.9 0 1 0 .01 0',
        text: 'M5 7.500V5.500h14v2M12 5.500v13M9.200 18.500h5.600',
        voice: 'M12 3.800a2.900 2.900 0 0 1 2.900 2.900v4.800a2.900 2.900 0 0 1-5.800 0V6.700A2.900 2.900 0 0 1 12 3.800zM5.800 11.200a6.200 6.200 0 0 0 12.400 0M12 17.400v3M9 20.400h6',
        look: 'M4 19.800c2.500.6 5.200 0 5.600-2.400a2.500 2.500 0 0 0-4.500-1.900c-.7 1.300 0 2.900-1.100 4.300zM9.300 14.100C11.500 9.700 15 5.800 19.900 3.800c-1.300 5-4.700 8.900-8.900 11.700',
        lock: 'M6.500 10.500h11a1.200 1.200 0 0 1 1.200 1.200v6.900a1.200 1.200 0 0 1-1.200 1.200h-11a1.200 1.200 0 0 1-1.200-1.200v-6.900a1.200 1.200 0 0 1 1.200-1.200zM8.200 10.500V8a3.800 3.800 0 0 1 7.600 0v2.500M12 14v2.300',
        pen: 'M4.500 19.500l1.100-4.300L15.900 4.900a1.900 1.900 0 0 1 2.700 0l.5.500a1.900 1.900 0 0 1 0 2.700L8.800 18.400zM14.300 6.500l3.200 3.200',
        star: 'M12 4.200l2.300 4.900 5.300.7-3.900 3.700 1 5.300L12 16.200l-4.700 2.600 1-5.300-3.900-3.700 5.300-.7z',
        search: 'M10.800 4.800a6 6 0 1 0 .01 0M15.200 15.200l4.300 4.300',
        bin: 'M5 7h14M9.500 7V4.800h5V7M7 7l.8 12.200h8.400L17 7M10.300 10.500l.2 5.500M13.700 10.500l-.2 5.500',
        frame: 'M4.500 4.500h15v15h-15zM7.500 7.500h9v6.500h-9z',
        around: 'M4 5.500h16M4 18.500h16M4 9.800h4M4 14.200h4M11 9h9v6h-9z', over: 'M4 5.500h16M4 9.800h16M4 14.200h16M4 18.500h16M8.500 7.800h7v8.400h-7z',
        front: 'M8.500 8.500h11v11h-11zM5 14.500H4.500v-10h10V5', big: 'M9 4.500H4.500V9M15 4.500h4.500V9M9 19.500H4.500V15M15 19.500h4.500V15',
        left: 'M4.500 6.500h15M4.500 12h9M4.500 17.500h12', center: 'M4.500 6.500h15M7.500 12h9M6 17.500h12', right: 'M4.500 6.500h15M10.500 12h9M7.500 17.500h12',
        turn: 'M7 17L17 7M7 11.500V17h5.500M17 12.500V7h-5.500', move: 'M12 3.800v16.400M3.800 12h16.400M9.500 6.300L12 3.800l2.500 2.500M9.500 17.700l2.500 2.500 2.500-2.500M6.300 9.500L3.800 12l2.500 2.500M17.700 9.500l2.500 2.500-2.500 2.500', check: 'M5 12.500l4.500 4.500L19 7.500', wide: 'M8 8l-4 4 4 4M16 8l4 4-4 4M4.500 12h15', stop: 'M7.500 7.500h9v9h-9z',
    };
    Object.assign(I, {
        plus: 'M12 5v14M5 12h14', caption: 'M5 4.500h14v9.500H5zM7 18.200c1.300-1.200 2.300-1.200 3.300 0s2 1.200 3.300 0 2-1.200 3.400 0', crop: 'M7 3.500V17h13.500M3.500 7H17v13.500', stack: 'M8.500 8.500h11v11h-11zM6 16.200l-1.700-10L14.800 4.500l.4 1.700',
        copy: 'M8.500 8.500h11v11h-11zM15.500 8.500v-4h-11v11h4', send: 'M4 6h16v12H4zM4.300 6.500l7.700 6.300 7.700-6.300', save: 'M12 4v10.500M7.500 10.300L12 14.800l4.500-4.500M5 19.500h14', undo: 'M8.500 5.500L4.500 9.500l4 4M5 9.500h8.500a5 5 0 0 1 0 10H10',
        mark: 'M8.700 14.600l-1.200 4 4-1.200M8.700 14.600L16.600 4.900l3.400 3-8.500 9.500zM4 21h9', rub: 'M9.200 19.500L4.600 15a1.500 1.500 0 0 1 0-2.100l8-8a1.500 1.500 0 0 1 2.100 0l4.700 4.700a1.500 1.500 0 0 1 0 2.100l-7.800 7.800zM8.600 9l6.700 6.700M9 19.500h11',
        finger: 'M7.200 19.200c1.200-2.200 1.600-4.300 1.600-6.900a3.200 3.200 0 0 1 6.400 0c0 2.900-.3 5.200-1.200 7.700M12 12.200c0 3-.5 5.500-1.800 8M5.300 15.800c.3-1.100.4-2.200.4-3.500a6.300 6.300 0 0 1 11.400-3.700M18.200 11.300c.2 2.700 0 4.900-.5 7.200M6.300 6.700a8.500 8.500 0 0 1 9.700-2.200', todo: 'M4.500 5.500h5v5h-5zM4.500 14h5v5h-5zM5.700 8l1.200 1.100L10.500 4.500M13 8h6.500M13 16.500h6.500',
        flower: 'M12 10.200a1.900 1.900 0 1 0 .01 0M12 10c-2-1.600-2.500-5.500 0-6.500 2.500 1 2 4.900 0 6.500zM13.800 11.500c.9-2.400 4.400-4.100 6.200-2-.2 2.700-4 3.500-6.200 2zM13.200 13.700c2.600-.1 5.300 2.700 4 5.100-2.600.8-4.600-2.600-4-5.100zM10.800 13.700c.6 2.500-1.400 5.900-4 5.100-1.300-2.400 1.400-5.200 4-5.100zM10.200 11.500c-2.200 1.500-6 .7-6.200-2 1.800-2.100 5.300-.4 6.200 2z',
    });
    const icon = (n, cls = '') => `<svg class="dy-i ${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n]}"/></svg>`;

    /* ── moods: the emoji is what is saved; the drawing is in index-faces.js ── */
    const MOODS = window.OluFaces.list, mood = window.OluFaces.get;
    const face = (m, cls = '') => window.OluFaces.ink({ s: m.face || '', f: '', w: '', water: '', more: '', ...m }, cls);

    /* ── sets chosen to go together ── */
    const PAPERS = [
        { name: 'Ivory', bg: '#fffaf1', ink: '#4a3a2c' }, { name: 'White', bg: '#fbfbf8', ink: '#26344d' }, { name: 'Blush', bg: '#fcefeb', ink: '#6b2f3c' },
        { name: 'Sage', bg: '#f0f3e6', ink: '#33452f' }, { name: 'Kraft', bg: '#dcc29c', ink: '#3d2815' }, { name: 'Night', bg: '#2c2825', ink: '#f0e3cb' },
    ];
    const COVERS = [
        { name: 'Wine', a: '#7a3344', b: '#3d1521', ribbon: '#d98a93' }, { name: 'Rose', a: '#d59aa6', b: '#a3617d', ribbon: '#fff0f5' }, { name: 'Sage', a: '#7f9a77', b: '#40573b', ribbon: '#e8d9a8' },
        { name: 'Navy', a: '#2c4262', b: '#101c30', ribbon: '#d9b36a' }, { name: 'Honey', a: '#d39a4e', b: '#8a5a2b', ribbon: '#fff3d6' }, { name: 'Cocoa', a: '#6b4a35', b: '#33211a', ribbon: '#c96a5b' },
    ];
    const MATERIALS = [['leather', 'Leather'], ['linen', 'Linen'], ['velvet', 'Velvet'], ['kraft', 'Kraft'], ['smooth', 'Smooth']];
    const FONTS = [
        ["'Caveat', cursive", 'Flowing script'], ["'Patrick Hand', cursive", 'Neat handwriting'], ['Georgia, serif', 'Printed serif'], ["'Courier New', monospace", 'Typewriter'],
        ["'Permanent Marker', cursive", 'Bold marker'], ["'Kalam', cursive", 'Casual pen'], ["'Amatic SC', cursive", 'Tall & sketchy'], ["'Playfair Display', serif", 'Elegant serif'],
        ["'Pacifico', cursive", 'Playful script'], ["'Architects Daughter', cursive", 'Sketchbook'], ["'Dancing Script', cursive", 'Fancy script'], ["'Special Elite', cursive", 'Vintage typewriter'],
    ];
    /* handwriting fonts are drawn at very different sizes; this evens them out so a line holds about the same */
    const FIT = { Caveat: 1.08, Patrick: .92, Georgia: .78, Courier: .76, Permanent: .8, Kalam: .84, Amatic: 1.2, Playfair: .8, Pacifico: .78, Architects: .82, Dancing: .98, Special: .8 };
    const fit = (font) => { const k = Object.keys(FIT).find((x) => (font || '').includes(x)); return k ? FIT[k] : 1; };
    const INKS = ['#4a3a2c', '#26344d', '#8c2f3f', '#33563a', '#b3692a', '#fffaf1'];

    /* what the light is like now */
    function hour() { const h = new Date().getHours(); return document.body.classList.contains('dark-mode') || h >= 20 || h < 5 ? 'night' : h < 11 ? 'morning' : h < 17 ? 'day' : 'dusk'; }
    return { tile, icon, MOODS, mood, face, PAPERS, COVERS, MATERIALS, FONTS, fit, INKS, hour };
})();
