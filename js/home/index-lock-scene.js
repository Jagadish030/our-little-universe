/* ─── The lock screen's sky, lock, greeting and guard ───
   A morning, day, evening or night scene painted for that hour. At night the
   bright stars stand where they really are over South India at this minute,
   beside tonight's real moon. Nothing here can unlock anything: the password
   check stays in index-app.js. */
window.createOluLock = function createOluLock(d) {
    'use strict';
    const { gate, form, input, calm, me, db } = d;
    /* the looks to choose from; each one's styles hang on data-look */
    const LOOKS = { normal: { burst: 520, fade: 720, done: 1300 }, sky: { burst: 840, fade: 1420, done: 1980 } }, KEY = 'ourLittleUniverseLock', UNSENT = 'olu_lock_look_unsent', known = (k) => Object.prototype.hasOwnProperty.call(LOOKS, k);
    /* the moving ones live in index-lock-themes.js, fetched only when chosen; each with its own line of welcome */
    const SCENES = { rain: 'warm inside, rain outside', shore: '', lantern: 'one light for every letter', thread: 'two ends of the same thread', blossom: 'it blooms when you come home' }; Object.keys(SCENES).forEach((k) => { LOOKS[k] = { burst: 500, fade: 1350, done: 1900 }; });
    const isScene = () => gate.dataset.look in SCENES; let scene = null, asked = null;
    const fetchScenes = () => asked || (asked = new Promise((yes, no) => { if (window.createOluScene) return yes(); const s = document.createElement('script'); s.src = 'js/home/index-lock-themes.js'; s.onload = yes; s.onerror = () => { asked = null; s.remove(); no(); }; document.head.append(s); }));
    function setScene() {
        const want = open() && isScene() ? gate.dataset.look : ''; if (scene && scene.look !== want) { scene.stop(); scene = null; } if (!want || scene) return;
        fetchScenes().then(() => { if (!scene && open() && isScene()) scene = window.createOluScene({ gate, form, look: gate.dataset.look, calm }); }).catch(() => {}); // without it the plain colours stay, and the lock works the same
    }
    const chosen = () => (known(localStorage.getItem(KEY)) ? localStorage.getItem(KEY) : 'sky');
    const wear = (look) => { gate.dataset.look = look; gate.classList.toggle('is-scene', look in SCENES); }; wear(chosen());
    const $ = (id) => document.getElementById(id), DIR = 'Assets/lock/', NAMES = { 1: 'Jaggu', 2: 'Malavika' };
    const el = (cls, tag = 'div') => { const e = document.createElement(tag); e.className = cls; return e; };
    const KEPT = { willReadFrequently: true }; // kept in memory: a phone may drop graphics-card drawings when the page is put away
    let sky = null, shown = '', clock = 0;

    const partOfDay = (t = new Date()) => { const h = t.getHours() + t.getMinutes() / 60; return h >= 5 && h < 9.5 ? 'morning' : h >= 9.5 && h < 16.5 ? 'day' : h >= 16.5 && h < 18.8 ? 'evening' : 'night'; };
    function greeting(t = new Date()) {
        const h = t.getHours(), who = NAMES[me()] || 'love';
        return h < 4 ? `Still awake, ${who}?` : h < 12 ? `Good morning, ${who}` : h < 17 ? `Good afternoon, ${who}` : `Good evening, ${who}`;
    }

    /* bright stars: right ascension (hours), declination (degrees), brightness, and w for the warm ones */
    const STARS = `6.752 -16.72 -1.46|6.399 -52.7 -.74|14.261 19.18 -.05 w|14.66 -60.83 -.27|18.616 38.78 .03|5.278 46 .08 w|5.242 -8.2 .13|7.655 5.22 .34|5.919 7.41 .5 w|1.629 -57.24 .46|14.064 -60.37 .61|19.846 8.87 .77|12.443 -63.1 .76|4.599 16.51 .86 w|16.49 -26.43 .96 w|13.42 -11.16 .97|7.755 28.03 1.14 w|22.961 -29.62 1.16|20.69 45.28 1.25|12.795 -59.69 1.25|10.139 11.97 1.39|6.977 -28.97 1.5|7.577 31.89 1.58|12.519 -57.11 1.63 w|17.56 -37.1 1.62|5.419 6.35 1.64|5.438 28.61 1.65|5.604 -1.2 1.69|5.679 -1.94 1.74|5.533 -.3 2.23|5.796 -9.67 2.06|12.9 55.96 1.77|11.062 61.75 1.79 w|11.031 56.38 2.37|11.897 53.69 2.44|12.257 57.03 3.31|13.399 54.93 2.23|13.792 49.31 1.86|3.405 49.86 1.79|7.14 -26.39 1.83|6.378 -17.96 1.98|7.402 -29.3 2.45|2.53 89.26 1.98|6.629 16.4 1.93|17.622 -43 1.86|18.403 -34.38 1.85|18.921 -26.3 2.05|18.35 -29.83 2.7|18.466 -25.42 2.81|19.043 -29.88 2.6|18.761 -26.99 3.17|19.116 -27.67 3.32|18.097 -30.42 2.98|16.006 -22.62 2.3|16.091 -19.81 2.6|15.981 -26.11 2.89|16.598 -28.22 2.82|16.836 -34.29 2.29|16.864 -38.05 3|17.708 -39.03 2.41|17.513 -37.3 2.7|16.91 -42.36 3.6|17.203 -43.24 3.33|17.793 -40.13 3|2.12 23.46 2 w|.727 -17.99 2.04|.14 29.09 2.06|1.162 35.62 2.07 w|2.065 42.33 2.1 w|.675 56.54 2.24 w|.153 59.15 2.28|.945 60.72 2.15|1.43 60.24 2.68|1.907 63.67 3.35|23.079 15.21 2.49|23.063 28.08 2.42 w|.22 15.18 2.83|21.736 9.88 2.38 w|11.818 14.57 2.14|10.333 19.84 2.08 w|11.235 20.52 2.56|11.237 15.43 3.33|10.122 16.76 3.5|10.278 23.42 3.43|9.764 23.77 2.98|9.46 -8.66 1.99 w|3.136 40.96 2.1|3.791 24.11 2.87|3.747 24.11 3.7|3.763 24.37 3.87|3.772 23.95 4.1|3.819 24.05 3.6|17.582 12.56 2.08|17.943 51.49 2.24 w|14.845 74.16 2.07 w|20.37 40.26 2.23|19.512 27.96 3.05 w|20.77 33.97 2.48|19.75 45.13 2.87|15.578 26.71 2.22|3.038 4.09 2.53 w|5.992 44.95 1.9|5.995 37.21 2.65|4.95 33.17 2.69|14.848 -16.04 2.75|15.283 -9.38 2.61|14.75 27.07 2.35 w|13.911 18.4 2.68|5.586 9.93 3.39|5.627 21.14 2.97|4.478 15.87 3.4|4.33 15.63 3.65|4.382 17.54 3.76|4.477 19.18 3.53|8.375 -59.51 1.86 w|9.22 -69.72 1.67|9.133 -43.43 2.2 w|8.06 -40 2.25|8.159 -47.34 1.8|22.137 -46.96 1.73|20.427 -56.74 1.94|.438 -42.31 2.4 w|12.252 -58.75 2.8|12.263 -17.54 2.58|12.573 -23.4 2.65|12.498 -16.52 2.94|12.169 -22.62 3`;
    const R = Math.PI / 180, LAT = 17 * R;
    /* where each star is now: height above the horizon and compass direction */
    function overhead(ms) {
        const days = ms / 864e5 - 10957.5, lon = -new Date(ms).getTimezoneOffset() / 4, lst = 280.46061837 + 360.98564736629 * days + lon;
        return STARS.split('|').map((s) => { const [ra, dec, mag, w] = s.split(' '), H = (lst - ra * 15) * R, D = dec * R, alt = Math.asin(Math.sin(D) * Math.sin(LAT) + Math.cos(D) * Math.cos(LAT) * Math.cos(H));
            return { alt, az: Math.atan2(-Math.sin(H) * Math.cos(D), Math.sin(D) * Math.cos(LAT) - Math.cos(D) * Math.cos(H) * Math.sin(LAT)), mag: +mag, w: !!w }; }).filter((s) => s.alt > .05);
    }
    /* looking up at 42 degrees: flat place on the screen, up is positive */
    function onScreen(s, az0) { const a0 = 42 * R, da = s.az - az0, c = Math.sin(a0) * Math.sin(s.alt) + Math.cos(a0) * Math.cos(s.alt) * Math.cos(da); if (c < -.2) return null; const k = 2 / (1 + c); return [k * Math.cos(s.alt) * Math.sin(da), k * (Math.cos(a0) * Math.sin(s.alt) - Math.sin(a0) * Math.cos(s.alt) * Math.cos(da))]; }

    function drawStars() {
        const w = gate.clientWidth, h = gate.clientHeight; if (!w || !h || !sky) return;
        const c = sky.querySelector('.lk-stars'), dpr = Math.min(2, devicePixelRatio || 1), x = c.getContext('2d', KEPT); c.width = w * dpr; c.height = h * dpr; x.scale(dpr, dpr); sky.querySelectorAll('.lk-twinkle').forEach((e) => e.remove());
        const all = overhead(Date.now()), f = h * .5, floor = h * .76, list = (az) => all.map((s) => { const p = onScreen(s, az); return p && { x: w / 2 + p[0] * f, y: h * .4 - p[1] * f, s }; }).filter((p) => p && p.x > 6 && p.x < w - 6 && p.y > 6 && p.y < floor);
        /* face the way where tonight's sky is richest */
        let best = [], score = -1; for (let a = 0; a < 360; a += 15) { const l = list(a * R), n = l.reduce((t, p) => t + Math.pow(1.7, 3 - p.s.mag), 0); if (n > score) { score = n; best = l; } }
        /* the faint ones, the same every night */
        let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        for (let i = 0; i < w * h / 1500; i++) { const px = rnd() * w, py = Math.pow(rnd(), 1.15) * floor, b = rnd(); x.globalAlpha = (.12 + b * b * .5) * (1 - Math.pow(py / floor, 3)); x.fillStyle = b > .82 ? '#ffe9cb' : '#e2ecf7'; x.beginPath(); x.arc(px, py, .35 + b * .55, 0, 7); x.fill(); }
        best.sort((a, b) => a.s.mag - b.s.mag).forEach((p, i) => {
            const r = Math.max(.75, 2.15 - p.s.mag * .42), dim = 1 - .6 * Math.pow(p.y / floor, 4), col = p.s.w ? '255,214,170' : '232,241,255'; x.globalAlpha = dim;
            const g = x.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 5); g.addColorStop(0, `rgba(${col},.5)`); g.addColorStop(.3, `rgba(${col},.14)`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.beginPath(); x.arc(p.x, p.y, r * 5, 0, 7); x.fill();
            x.fillStyle = `rgb(${col})`; x.beginPath(); x.arc(p.x, p.y, r, 0, 7); x.fill();
            if (i < 7 && !calm) { const t = el('lk-twinkle', 'i'); t.style.cssText = `left:${p.x.toFixed(1)}px;top:${p.y.toFixed(1)}px;--c:${col};--r:${(r * 7).toFixed(1)}px;animation-duration:${2.6 + i * .7}s;animation-delay:-${i * 1.3}s`; c.after(t); }
        }); x.globalAlpha = 1;
    }

    /* tonight's moon: 0 new, .5 full. Shaded as a ball, with its real dark seas */
    const moonAge = (t) => { const p = ((t / 864e5 - 10962.76) / 29.530588853) % 1; return p < 0 ? p + 1 : p; };
    const SEAS = [[-.32, .5, .33, .27, .5], [.27, .43, .19, .17, .55], [.45, .14, .24, .19, .6], [.62, .29, .1, .08, .5], [.68, -.05, .13, .19, .42], [.5, -.24, .12, .11, .4], [-.58, .16, .27, .42, .42], [-.24, -.34, .23, .17, .38], [-.52, -.4, .12, .12, .42], [.03, .18, .11, .09, .28], [0, .83, .5, .06, .26]];
    function drawMoon() {
        const c = sky.querySelector('.lk-moon'), n = 224, x = c.getContext('2d', KEPT), im = x.createImageData(n, n), p = moonAge(Date.now()), a = p * 2 * Math.PI; c.width = c.height = n;
        const grid = Array.from({ length: 1024 }, (_, i) => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); }), nz = (u, v) => { const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g), q = (a1, b1) => grid[((a1 & 31) * 32 + (b1 & 31)) & 1023]; return (q(i, j) * (1 - s) + q(i + 1, j) * s) * (1 - t) + (q(i, j + 1) * (1 - s) + q(i + 1, j + 1) * s) * t; };
        const fb = (u, v) => nz(u, v) * .5 + nz(u * 2.1 + 5, v * 2.1) * .27 + nz(u * 4.3, v * 4.3 + 9) * .15 + nz(u * 9.1, v * 9.1) * .08, lx = Math.sin(a), lz = -Math.cos(a), r = n / 2 - 2;
        for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
            const u = (i + .5 - n / 2) / r, v = -(j + .5 - n / 2) / r, q = u * u + v * v; if (q > 1.03) continue; const z = Math.sqrt(Math.max(0, 1 - q)), k = (j * n + i) * 4;
            const wx = u + (fb(u * 5 + 20, v * 5 + 20) - .5) * .28, wy = v + (fb(u * 5 + 50, v * 5 + 7) - .5) * .28; let sea = 0; for (const [sx, sy, rx, ry, dk] of SEAS) { const e = Math.hypot((wx - sx) / rx, (wy - sy) / ry); sea = Math.max(sea, dk * Math.min(1, Math.max(0, (1.12 - e) / .34))); }
            const ty = Math.hypot(u + .13, v + .68), ray = Math.max(0, 1 - ty / .75) * Math.pow(fb(Math.atan2(v + .68, u + .13) * 6 + 40, 3), 2) * .5, lit = Math.min(1, Math.max(0, (u * lx + z * lz) * 3.2 + .12)), al = (.8 + fb(u * 9 + 11, v * 9 + 3) * .34 + ray) * (1 - sea * .62) * lit * (.82 + .18 * z), edge = Math.min(1, Math.max(0, (1 - Math.sqrt(q)) * r + .5)), ash = .045 * (1 - lit);
            im.data[k] = 255 * Math.min(1, al + ash); im.data[k + 1] = 246 * Math.min(1, al * .985 + ash * 1.1); im.data[k + 2] = 226 * Math.min(1, al * .95 + ash * 1.5); im.data[k + 3] = 255 * edge * Math.min(1, lit * 1.4 + .32);
        }
        x.putImageData(im, 0, 0); const lit = (1 - Math.cos(a)) / 2; c.parentNode.style.setProperty('--lit', lit.toFixed(2)); c.parentNode.classList.toggle('is-new', lit < .02);
    }

    function paint() {
        setScene(); if (gate.dataset.look !== 'sky') { if (isScene()) $('vaultMessage').textContent = greeting(); if (sky) { sky.remove(); sky = null; } shown = ''; delete gate.dataset.time; return; }
        const part = partOfDay(); $('vaultMessage').textContent = greeting();
        if (part === shown && sky) { if (part === 'night') drawStars(); return; }
        shown = part; gate.dataset.time = part; if (!sky) { sky = el('lk-sky'); sky.setAttribute('aria-hidden', 'true'); gate.prepend(sky); }
        const back = el('lk-back'), hills = el('lk-hills'), src = `${DIR}${part}.webp`, i = new Image(); i.onload = () => { back.style.backgroundImage = `url("${src}")`; back.classList.add('is-in'); }; i.src = src; hills.style.backgroundImage = `url("${DIR}${part}-hills.webp")`; sky.replaceChildren(back);
        const p = moonAge(Date.now());
        if (part === 'night' || (part === 'evening' && p > .06 && p < .5)) { const m = el('lk-moonlight'); m.append(el('lk-moon', 'canvas')); sky.append(m); drawMoon(); }
        if (part === 'night') { back.after(el('lk-stars', 'canvas')); if (!calm) sky.append(el('lk-shooting', 'i')); drawStars(); }
        sky.append(hills);
    }
    function start() {
        const word = d.welcomes[Math.floor(Math.random() * d.welcomes.length)], old = gate.dataset.look === 'normal';
        $('vaultMessage').textContent = old ? word : greeting(); $('vaultWelcome').textContent = old ? 'this space is just for the two of us 🤍' : isScene() ? SCENES[gate.dataset.look] : word;
        if (gate.dataset.look === 'sky') document.querySelectorAll('#vaultLock img[data-src]').forEach((i) => { i.src = i.dataset.src; i.removeAttribute('data-src'); }); paint(); wait(); clearInterval(clock); clock = setInterval(() => { if (!document.hidden) paint(); }, 60000);
        const due = +(localStorage.getItem(DUE) || 0); if (due) tell(due);
    }
    function stop() { if (gate.dataset.look !== chosen()) { wear(chosen()); mark(); } setScene(); clearInterval(clock); clock = 0; clearInterval(ticking); eye(false); caps(false); }
    const open = () => !gate.classList.contains('hidden'); let was = false;
    const look = () => { const now = open(); if (now === was) return; was = now; if (now) { start(); if (!gate.classList.contains('is-preview')) ask(); } else stop(); };
    new MutationObserver(look).observe(gate, { attributes: true, attributeFilter: ['class'] });
    let sizeT = 0, wide = innerWidth; addEventListener('resize', () => { if (!was || shown !== 'night' || innerWidth === wide) return; wide = innerWidth; clearTimeout(sizeT); sizeT = setTimeout(drawStars, 250); });

    /* show the password, and a word about Caps Lock */
    const eyeBtn = $('passEye'), capsNote = $('passCaps');
    function eye(on) { input.type = on ? 'text' : 'password'; eyeBtn.setAttribute('aria-pressed', on); eyeBtn.setAttribute('aria-label', on ? 'Hide the password' : 'Show the password'); eyeBtn.querySelector('use').setAttribute('href', on ? '#i-eye-off' : '#i-eye'); }
    eyeBtn.addEventListener('pointerdown', (e) => e.preventDefault()); // keeps the keyboard up
    eyeBtn.addEventListener('click', () => { const at = input.selectionStart; eye(input.type === 'password'); try { input.setSelectionRange(at, at); } catch (e) {} });
    const caps = (on) => { capsNote.hidden = !on; };
    ['keydown', 'keyup'].forEach((t) => input.addEventListener(t, (e) => { if (e.getModifierState) caps(e.key === 'CapsLock' && t === 'keydown' ? !e.getModifierState('CapsLock') && !/Mac/.test(navigator.platform) || e.getModifierState('CapsLock') : e.getModifierState('CapsLock')); }));
    input.addEventListener('blur', () => caps(false));

    /* the pause after five wrong tries, counted down */
    let ticking = 0; const says = $('passError');
    function wait() { clearInterval(ticking); const step = () => { const s = Math.ceil((d.pausedUntil() - Date.now()) / 1000); if (s <= 0) { clearInterval(ticking); if (form.classList.contains('is-paused')) says.textContent = ''; form.classList.remove('is-paused'); return; } form.classList.add('is-paused'); says.textContent = `take a breath, love. Try again in ${s > 59 ? Math.floor(s / 60) + 'm ' + String(s % 60).padStart(2, '0') : s}s`; }; step(); if (form.classList.contains('is-paused')) ticking = setInterval(step, 1000); }

    /* ── choosing a look, and seeing it open without locking anything ── */
    function choose(look) { if (!known(look)) return; localStorage.setItem(KEY, look); wear(look); if (isScene()) fetchScenes().catch(() => {}); send(look); }
    /* You both have the same lock screen: the choice is kept on the shared settings row. One made without internet is sent later. */
    let sending = null;
    async function send(look) { localStorage.setItem(UNSENT, look); if (!db || sending === look) return; sending = look; try { const { error } = await db.from('site_settings').update({ lock_look: look }).eq('id', 1); if (!error && localStorage.getItem(UNSENT) === look) localStorage.removeItem(UNSENT); } catch (e) {} if (sending === look) sending = null; }
    function shared(look) {
        const mine = localStorage.getItem(UNSENT); if (mine && known(mine)) { send(mine); return; } if (!known(look) || look === chosen()) return; localStorage.setItem(KEY, look);
        if (!open()) { wear(look); mark(); if (isScene()) fetchScenes().catch(() => {}); } // a lock screen that is showing is never swapped in front of you: stop() puts the new one on, for the next time
    }
    async function ask() { if (!db) return; try { const { data, error } = await db.from('site_settings').select('lock_look').eq('id', 1).maybeSingle(); if (!error && data) shared(data.lock_look); } catch (e) {} }
    /* nothing chosen on this device yet: ask what you two have, but never wait long for it */
    const ready = () => (known(localStorage.getItem(KEY)) ? Promise.resolve() : Promise.race([ask(), new Promise((r) => setTimeout(r, 1500))]));
    let showing = null, endShow = () => {};
    async function preview() {
        if (open() || showing) return; const run = showing = {}, nap = (ms) => new Promise((r) => setTimeout(r, ms)), T = LOOKS[gate.dataset.look], type = (n) => { input.value = '\u2022'.repeat(n); input.dispatchEvent(new Event('input')); };
        const end = () => { if (showing !== run) return; showing = null; gate.classList.add('hidden', 'unlocking'); gate.classList.remove('is-preview'); form.classList.add('unlocked'); form.inert = false; type(0); gate.removeEventListener('click', end); removeEventListener('keydown', esc, true); $('lockPreviewBtn').focus({ preventScroll: true }); };
        const esc = (e) => { if (e.key === 'Tab') { e.preventDefault(); return; } if (e.key !== 'Escape' && e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); e.stopImmediatePropagation(); end(); };
        endShow = end; form.inert = true; form.classList.remove('unlocked', 'shake'); type(0); gate.classList.add('is-preview'); gate.classList.remove('unlocking', 'hidden'); gate.addEventListener('click', end); addEventListener('keydown', esc, true);
        await nap(1500); for (let i = 1; i <= 7; i++) { if (showing !== run) return; type(i); await nap(190); } await nap(350); if (showing !== run) return;
        form.classList.add('unlocked'); setTimeout(() => showing === run && d.celebrate(), T.burst); await nap(T.fade); if (showing !== run) return; gate.classList.add('unlocking'); await nap(T.done - T.fade); end();
    }
    const picks = [...document.querySelectorAll('#lockPicker button')];
    function mark() { picks.forEach((b) => { const on = b.dataset.lock === chosen(); b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); }); }
    (function picker() {
        const row = $('lockPicker'), panel = $('settingsPanel'); let shut = true;
        picks.forEach((b) => b.addEventListener('click', () => { choose(b.dataset.lock); mark(); d.haptic(10); })); mark();
        /* the chosen one is in sight when Settings opens */
        new MutationObserver(() => { const now = panel.classList.contains('hidden'); if (shut && !now) { const a = row.querySelector('.active'); if (a) row.scrollLeft = a.offsetLeft - row.offsetLeft - (row.clientWidth - a.offsetWidth) / 2; } shut = now; }).observe(panel, { attributes: true, attributeFilter: ['class'] });
        $('lockPreviewBtn').addEventListener('click', preview);
    })();

    /* five wrong tries: both of you get to know. If there is no internet it is told later. */
    const DUE = 'olu_lock_alert_due', SEEN = 'olu_lock_alert_seen';
    const device = () => { const u = navigator.userAgent, on = /iPhone/.test(u) ? 'an iPhone' : /iPad/.test(u) ? 'an iPad' : /Android/.test(u) ? 'an Android phone' : /Windows/.test(u) ? 'a Windows computer' : /Mac/.test(u) ? 'a Mac' : /Linux/.test(u) ? 'a Linux computer' : 'a device'; return on; };
    async function tell(tries) { if (!db) return; localStorage.setItem(DUE, tries); try { const { error } = await db.functions.invoke('send-lock-alert', { body: { tries, device: device(), who: Number(me()) || null } }); if (!error) localStorage.removeItem(DUE); } catch (e) {} }
    function wrong(n) { eye(false); if (n >= 5 && n % 5 === 0) tell(n); if (n >= 5) wait(); }

    /* once inside: a card about tries made since you last looked */
    async function news() {
        if (!db) return; const since = localStorage.getItem(SEEN) || new Date(Date.now() - 7 * 864e5).toISOString();
        const { data, error } = await db.from('lock_alerts').select('*').gt('created_at', since).order('created_at', { ascending: false }).limit(5); if (error || !data || !data.length || $('lockNews')) return;
        const a = data[0], t = new Date(a.created_at), today = t.toDateString() === new Date().toDateString(), when = (today ? 'today' : 'on ' + t.toLocaleDateString(undefined, { day: 'numeric', month: 'long' })) + ' at ' + t.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
        const box = el('lock-news'); box.id = 'lockNews'; box.setAttribute('role', 'status'); box.innerHTML = '<svg class="ic" aria-hidden="true"><use href="#i-lock"/></svg><div><b></b><p></p></div><button type="button">Okay</button>';
        box.querySelector('b').textContent = `${Number(a.tries) || 5} wrong tries at our lock`; box.querySelector('p').textContent = `It was ${when}, on ${a.device || 'a device'}${NAMES[a.who] ? ' that ' + NAMES[a.who] + ' uses' : ''}.${data.length > 1 ? ' It happened ' + data.length + ' times.' : ''} The lock stayed shut.`;
        box.querySelector('button').onclick = () => { localStorage.setItem(SEEN, a.created_at); box.classList.add('is-going'); setTimeout(() => box.remove(), 260); }; document.body.append(box);
    }
    look();
    return { wrong, news, shared, ready, scene: () => scene && scene.info(), times: () => LOOKS[gate.dataset.look], endPreview: () => { if (showing) endShow(); } };
};
