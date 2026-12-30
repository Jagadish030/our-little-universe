/* ═══════════════════════════════════════════════════════════
   Mini games, part 1 of 3: what every game shares.
   Pictures, sounds, petals-and-hearts bursts and small helpers.
   index-games.js (the games room, take-turns and best-score games)
   and index-games-live.js (the live ones) are built on this.
   ═══════════════════════════════════════════════════════════ */
(function () {
    'use strict';
    const C = {
        rose: '#C97883', roseDeep: '#B25060', roseLt: '#F2C6C4', sage: '#7F9670', sageDeep: '#5F7552', sageLt: '#CBD6BD',
        gold: '#D9A866', goldLt: '#F3DDB3', brown: '#6B5344', brownLt: '#8A6250', cream: '#FFF6E8', white: '#FFFDF8',
        sky: '#7FA3B0', skyLt: '#C5D9E0'
    };
    const HEART = 'M0 9.2C-6.6 5-10 1.3-10-3.2-10-6.6-7.5-9-4.6-9-2.7-9-1-8 0-6.3 1-8 2.7-9 4.6-9 7.5-9 10-6.6 10-3.2 10 1.3 6.6 5 0 9.2z';
    const STAR = 'M0-10.5 2.9-3.7 10.2-3.2 4.6 1.6 6.4 8.8 0 5-6.4 8.8-4.6 1.6-10.2-3.2-2.9-3.7z';
    const heart = (x, y, s, f, o) => `<path d="${HEART}" transform="translate(${x} ${y}) scale(${s})" fill="${f}" ${o || ''}/>`;
    const star = (x, y, s, f, o) => `<path d="${STAR}" transform="translate(${x} ${y}) scale(${s})" fill="${f}" stroke="${f}" stroke-width="2.2" stroke-linejoin="round" ${o || ''}/>`;

    /* ─── Pictures ─── one 120×84 scene per game, same flat paper-cut
       look as the Diary / Castle stickers. */
    const A = {
        hockey: `<rect x="24" y="8" width="72" height="68" rx="13" fill="${C.brownLt}"/><rect x="28" y="12" width="64" height="60" rx="10" fill="${C.white}"/>
            <path d="M28 42h64" stroke="${C.roseLt}" stroke-width="2.5"/>${heart(60, 42, 1.05, 'none', `stroke="${C.roseLt}" stroke-width="2"`)}
            <path d="M48 12h24v3a4 4 0 0 1-4 4H52a4 4 0 0 1-4-4zM48 72h24v-3a4 4 0 0 0-4-4H52a4 4 0 0 0-4 4z" fill="${C.goldLt}"/>
            <circle cx="47" cy="29" r="9.5" fill="${C.sageDeep}"/><circle cx="47" cy="27.5" r="9.5" fill="${C.sage}"/><circle cx="47" cy="27" r="4.5" fill="${C.sageLt}"/>
            <circle cx="73" cy="59" r="9.5" fill="${C.roseDeep}"/><circle cx="73" cy="57.5" r="9.5" fill="${C.rose}"/><circle cx="73" cy="57" r="4.5" fill="${C.roseLt}"/>
            <path d="M80 34 66 45" stroke="${C.goldLt}" stroke-width="5" stroke-linecap="round"/><circle cx="62" cy="48" r="5.5" fill="${C.brown}"/><circle cx="62" cy="47.2" r="3" fill="${C.brownLt}"/>`,
        tug: `<path d="M8 68h104" stroke="${C.sageLt}" stroke-width="7" stroke-linecap="round"/><path d="M22 47c18 4 58 4 76 0" stroke="${C.gold}" stroke-width="5" fill="none" stroke-linecap="round"/>
            <path d="M28 48.5l3 3M40 49.5l3 3M74 49.5l3 3M88 48l3 3" stroke="${C.brownLt}" stroke-width="1.6"/>
            <path d="M60 50l-9-6v12zM60 50l9-6v12z" fill="${C.roseDeep}"/><path d="M59 52l-4 11M61 52l4 11" stroke="${C.roseDeep}" stroke-width="3" stroke-linecap="round"/><circle cx="60" cy="50" r="3" fill="${C.roseLt}"/>
            <g transform="rotate(-14 24 50)"><rect x="12" y="28" width="25" height="37" rx="12.5" fill="${C.rose}"/><circle cx="21" cy="41" r="1.8" fill="${C.brown}"/><circle cx="30" cy="41" r="1.8" fill="${C.brown}"/><path d="M23 46q2.5 2.5 5 0" stroke="${C.brown}" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>
            <g transform="rotate(14 96 50)"><rect x="83" y="28" width="25" height="37" rx="12.5" fill="${C.sage}"/><circle cx="90" cy="41" r="1.8" fill="${C.brown}"/><circle cx="99" cy="41" r="1.8" fill="${C.brown}"/><path d="M92 46q2.5 2.5 5 0" stroke="${C.brown}" stroke-width="1.6" fill="none" stroke-linecap="round"/></g>`,
        race: `<rect x="15" y="15" width="41" height="54" rx="10" fill="${C.rose}"/><rect x="64" y="15" width="41" height="54" rx="10" fill="${C.sage}"/>
            <path d="M66 6 45 44h13l-5 33 24-43H63z" fill="${C.goldLt}" stroke="${C.white}" stroke-width="3" stroke-linejoin="round"/>${heart(29, 32, .55, C.roseLt)}${star(92, 54, .5, C.sageLt)}`,
        reflex: `<circle cx="60" cy="43" r="33" fill="${C.white}"/><circle cx="60" cy="43" r="33" fill="none" stroke="${C.roseLt}" stroke-width="4"/>${heart(60, 45, 2, C.rose)}<path d="M50 37c0-3.5 2-5.5 5-5.8" stroke="${C.roseLt}" stroke-width="3" fill="none" stroke-linecap="round"/>
            <path d="M19 27l-7-4M17 43H8M19 59l-7 4M101 27l7-4M103 43h9M101 59l7 4" stroke="${C.gold}" stroke-width="3" stroke-linecap="round"/>`,
        ttt: `<rect x="26" y="8" width="68" height="68" rx="9" fill="${C.white}"/><path d="M49 15c-1 18 1 36 0 54M71 15c1 18-1 36 0 54M33 31c18 1 36-1 54 0M33 53c18-1 36 1 54 0" stroke="${C.brownLt}" stroke-width="2.6" stroke-linecap="round" fill="none"/>
            ${heart(38, 21, .72, C.rose)}${heart(60, 42, .72, C.rose)}${heart(82, 63, .72, C.rose)}${star(82, 21, .68, C.sage)}${star(38, 63, .68, C.sage)}`,
        c4: `<rect x="21" y="13" width="78" height="58" rx="10" fill="${C.sky}"/><path d="M28 71v6M92 71v6" stroke="${C.sky}" stroke-width="7" stroke-linecap="round"/>
            ${[0, 1, 2, 3].map(r => [0, 1, 2, 3, 4].map(c => { const v = { '3,0': 'r', '3,1': 's', '3,2': 'r', '3,3': 's', '2,1': 'r', '2,2': 's', '2,3': 'r', '1,2': 'r', '1,3': 's' }[r + ',' + c]; return `<circle cx="${31.5 + c * 14.25}" cy="${22 + r * 13.3}" r="5.3" fill="${v === 'r' ? C.rose : v === 's' ? C.goldLt : C.white}"/>`; }).join('')).join('')}`,
        dots: `<rect x="26" y="8" width="68" height="68" rx="9" fill="${C.white}"/><rect x="38" y="20" width="22" height="22" fill="${C.roseLt}"/><rect x="60" y="42" width="22" height="22" fill="${C.sageLt}"/>
            <path d="M38 20h22v22H38zM60 42h22v22H60z" fill="none" stroke="${C.brownLt}" stroke-width="2.6" stroke-linejoin="round"/><path d="M60 20h22" stroke="${C.brownLt}" stroke-width="2.6"/>
            ${[0, 1, 2].map(r => [0, 1, 2].map(c => `<circle cx="${38 + c * 22}" cy="${20 + r * 22}" r="3.6" fill="${C.brown}"/>`).join('')).join('')}${heart(49, 31.5, .6, C.rose)}${star(71, 53.5, .55, C.sage)}`,
        wordle: `${'HEART'.split('').map((l, i) => { const f = [C.sage, C.gold, C.brownLt, C.sage, C.rose][i]; return `<g transform="translate(${13.5 + i * 19.3} ${[31, 28, 32, 29, 31][i]}) rotate(${[-5, 3, -2, 4, -3][i]} 8 11)"><rect y="1.5" width="17" height="23" rx="4.5" fill="${C.brown}" opacity=".25"/><rect width="17" height="23" rx="4.5" fill="${f}"/><text x="8.5" y="16.5" text-anchor="middle" font-family="Quicksand,sans-serif" font-weight="700" font-size="13.5" fill="${C.white}">${l}</text></g>`; }).join('')}`,
        memory: `<g transform="rotate(-9 42 42)"><rect x="22" y="15" width="38" height="53" rx="7" fill="${C.white}"/><rect x="26" y="19" width="30" height="45" rx="4" fill="${C.rose}"/>${heart(41, 42, .8, C.roseLt)}</g>
            <g transform="rotate(8 80 43)"><rect x="61" y="15" width="38" height="53" rx="7" fill="${C.white}"/><rect x="65" y="19" width="30" height="34" rx="4" fill="${C.skyLt}"/><circle cx="87" cy="28" r="4.5" fill="${C.goldLt}"/><path d="M65 49l9-12 7 8 5-5 9 9v1a3 3 0 0 1-3 3H68a3 3 0 0 1-3-3z" fill="${C.sage}"/><path d="M71 60h18" stroke="${C.roseLt}" stroke-width="2.6" stroke-linecap="round"/></g>`,
        odd: `${[0, 1, 2].map(r => [0, 1, 2, 3].map(c => `<rect x="${17 + c * 22.3}" y="${9 + r * 22.8}" width="19.5" height="20" rx="5.5" fill="${r === 1 && c === 2 ? '#DDA0A6' : C.rose}"/>`).join('')).join('')}<circle cx="71" cy="42" r="15" fill="none" stroke="${C.white}" stroke-width="7"/><circle cx="71" cy="42" r="15" fill="none" stroke="${C.brown}" stroke-width="3.5"/><path d="M82 53l11 12" stroke="${C.white}" stroke-width="9" stroke-linecap="round"/><path d="M82 53l11 12" stroke="${C.brown}" stroke-width="5" stroke-linecap="round"/>`,
        hearts: `${heart(34, 20, .85, C.rose, 'opacity=".95"')}${heart(83, 15, .65, C.roseDeep)}${heart(62, 31, 1, C.rose)}
            <path d="M37 51c2-15 44-15 46 0" fill="none" stroke="${C.brownLt}" stroke-width="3.5"/><path d="M32 49h56l-6.5 23a5 5 0 0 1-5 4H43.5a5 5 0 0 1-5-4z" fill="${C.gold}"/><path d="M34 57h52M36.5 66h47M47 50l3 25M60 50v25M73 50l-3 25" stroke="${C.brownLt}" stroke-width="1.7" opacity=".6"/><rect x="29" y="46" width="62" height="7" rx="3.5" fill="${C.brownLt}"/>`,
        simon: `<g><path d="M57 39V9a33 33 0 0 0-30 30z" fill="${C.rose}"/><path d="M63 39h30A33 33 0 0 0 63 9z" fill="${C.gold}"/><path d="M57 45H27a33 33 0 0 0 30 30z" fill="${C.sage}"/><path d="M63 45v30a33 33 0 0 0 30-30z" fill="${C.sky}"/><circle cx="60" cy="42" r="11.5" fill="${C.white}"/>${heart(60, 43, .55, C.rose)}</g><path d="M100 17c5 3 8 7 9 12M97 23c3 2 5 4.5 6 8" stroke="${C.gold}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
        jar: `<path d="M44 20h32c5 4 9 9 9 16v28a11 11 0 0 1-11 11H46a11 11 0 0 1-11-11V36c0-7 4-12 9-16z" fill="${C.skyLt}" opacity=".8"/><g><rect x="42" y="54" width="17" height="11" rx="2.5" fill="${C.rose}" transform="rotate(-14 50 59)"/><rect x="60" y="58" width="17" height="11" rx="2.5" fill="${C.goldLt}" transform="rotate(9 68 63)"/><rect x="52" y="42" width="17" height="11" rx="2.5" fill="${C.white}" transform="rotate(18 60 47)"/><rect x="43" y="64" width="16" height="9" rx="2.5" fill="${C.sageLt}" transform="rotate(5 50 68)"/></g>
            <rect x="41" y="9" width="38" height="12" rx="4.5" fill="${C.gold}"/><path d="M42 37c0-5 2-8 5-10" stroke="${C.white}" stroke-width="3" fill="none" stroke-linecap="round"/>${heart(95, 25, .7, C.rose)}<path d="M80 34c5 0 9-2 11-5" stroke="${C.roseLt}" stroke-width="2" fill="none" stroke-dasharray="2 4" stroke-linecap="round"/>`,
        pictionary: `<rect x="21" y="11" width="69" height="55" rx="7" fill="${C.brownLt}"/><rect x="25.5" y="15.5" width="60" height="46" rx="3.5" fill="${C.white}"/><circle cx="40" cy="28" r="5.5" fill="${C.goldLt}"/><path d="M32 56V42l11-9 11 9v14z" fill="${C.roseLt}"/><path d="M29 43l14-12 14 12" stroke="${C.rose}" stroke-width="3.5" fill="none" stroke-linejoin="round" stroke-linecap="round"/><path d="M60 56c8-1 11-6 15-13" stroke="${C.sage}" stroke-width="3" fill="none" stroke-linecap="round"/>
            <g transform="rotate(38 86 40)"><rect x="81" y="13" width="9.5" height="35" rx="2" fill="${C.gold}"/><rect x="81" y="9" width="9.5" height="8" rx="3" fill="${C.rose}"/><path d="M81 48h9.5l-4.75 10z" fill="${C.cream}"/><path d="M84 54.5h3.5L85.75 58z" fill="${C.brown}"/></g><path d="M36 66l-6 11M75 66l6 11" stroke="${C.brownLt}" stroke-width="4" stroke-linecap="round"/>`,
        archery: `<circle cx="52" cy="42" r="32" fill="${C.white}"/><circle cx="52" cy="42" r="28" fill="${C.rose}"/><circle cx="52" cy="42" r="21" fill="${C.white}"/><circle cx="52" cy="42" r="14" fill="${C.rose}"/><circle cx="52" cy="42" r="6.5" fill="${C.goldLt}"/><path d="M53 41 100 17" stroke="${C.brown}" stroke-width="3.5" stroke-linecap="round"/><path d="M92 14l9 3-2 9 11-6-1-9z" fill="${C.sage}"/>`
    };
    const art = (name, cls) => `<svg class="gm-art${cls ? ' ' + cls : ''}" viewBox="0 0 120 84" aria-hidden="true">${A[name]}</svg>`;

    /* ─── Sounds ─── small plucks made on the spot, nothing to download. */
    const SOUND_KEY = 'ourLittleUniverseGameSound';
    let ac = null, soundOn = localStorage.getItem(SOUND_KEY) !== 'off';
    function wake() {
        if (!soundOn) return null;
        try {
            if (!ac) ac = new (window.AudioContext || window.webkitAudioContext)();
            if (ac.state === 'suspended') ac.resume();
        } catch (e) { ac = null; }
        return ac;
    }
    function tone(freq, at, len, vol, type, to) {
        const c = wake();
        if (!c) return;
        const t = c.currentTime + (at || 0), o = c.createOscillator(), g = c.createGain();
        o.type = type || 'triangle';
        o.frequency.setValueAtTime(freq, t);
        if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
        g.gain.setValueAtTime(.0001, t);
        g.gain.exponentialRampToValueAtTime(vol || .12, t + .008);
        g.gain.exponentialRampToValueAtTime(.0001, t + len);
        o.connect(g).connect(c.destination);
        o.start(t);
        o.stop(t + len + .02);
    }
    const SCALE = [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];
    const sound = {
        get on() { return soundOn; },
        set(v) { soundOn = v; localStorage.setItem(SOUND_KEY, v ? 'on' : 'off'); if (v) sound.place(1); },
        note: (i, len) => tone(SCALE[i % SCALE.length] * (1 + Math.floor(i / SCALE.length)), 0, len || .35, .13),
        pitch: (f, len) => tone(f, 0, len || .3, .13),
        place: who => tone(Number(who) === 2 ? 523.25 : 392, 0, .16, .12, 'sine'),
        tap: () => tone(620, 0, .06, .06, 'sine'),
        drop: () => { tone(300, 0, .12, .13, 'sine', 150); tone(210, .11, .08, .06, 'sine', 140); },
        flip: () => tone(480, 0, .08, .06, 'sine', 700),
        good: i => { const n = Math.min(i || 0, 6); tone(SCALE[n + 1], 0, .18, .11); tone(SCALE[n + 3], .07, .24, .11); },
        bad: () => { tone(220, 0, .22, .11, 'sine', 150); tone(165, .1, .28, .1, 'sine', 110); },
        tick: last => tone(last ? 880 : 587.33, 0, last ? .34 : .1, .1, 'sine'),
        hit: v => tone(260 + 500 * (v || .3), 0, .05, .04 + .1 * (v || .3), 'square', 180),
        wall: () => tone(170, 0, .05, .06, 'sine', 120),
        win: () => [0, 2, 4, 5, 7].forEach((n, i) => tone(SCALE[n], i * .1, .42, .12)),
        lose: () => [4, 2, 0].forEach((n, i) => tone(SCALE[n] / 2, i * .16, .4, .1, 'sine')),
        draw: () => [2, 2].forEach((n, i) => tone(SCALE[n], i * .16, .3, .1, 'sine'))
    };

    /* ─── Bursts ─── one canvas over the game; only runs while something
       is in the air. Petals and hearts in the page's own colors. */
    const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function makeFx(host) {
        const cv = document.createElement('canvas');
        cv.className = 'gm-fx';
        cv.setAttribute('aria-hidden', 'true');
        host.appendChild(cv);
        const x = cv.getContext('2d'), path = new Path2D(HEART);
        let bits = [], raf = 0, last = 0;
        function size() {
            const r = Math.min(window.devicePixelRatio || 1, 2);
            cv.width = Math.max(1, host.clientWidth * r);
            cv.height = Math.max(1, host.clientHeight * r);
            x.setTransform(r, 0, 0, r, 0, 0);
        }
        function step(ts) {
            const dt = Math.min(.04, (ts - (last || ts)) / 1000);
            last = ts;
            x.clearRect(0, 0, host.clientWidth, host.clientHeight);
            bits = bits.filter(b => (b.life -= dt) > 0);
            bits.forEach(b => {
                b.vy += b.g * dt;
                b.vx *= 1 - 1.6 * dt;
                b.vy *= 1 - .9 * dt;
                b.x += b.vx * dt + Math.sin(b.life * 5 + b.r) * 14 * dt;
                b.y += b.vy * dt;
                b.r += b.vr * dt;
                x.save();
                x.globalAlpha = Math.min(1, b.life * 2);
                x.translate(b.x, b.y);
                x.rotate(b.r);
                x.fillStyle = b.c;
                if (b.heart) { x.scale(b.s / 10, b.s / 10); x.fill(path); }
                else { x.scale(1, .35 + .65 * Math.abs(Math.cos(b.r * 1.7))); x.beginPath(); x.ellipse(0, 0, b.s, b.s * .62, 0, 0, 7); x.fill(); }
                x.restore();
            });
            if (bits.length) raf = requestAnimationFrame(step);
            else { raf = 0; last = 0; x.clearRect(0, 0, host.clientWidth, host.clientHeight); }
        }
        function spray(px, py, n, power, colors) {
            if (calm()) return;
            if (!raf) size();
            for (let i = 0; i < n; i++) {
                const a = Math.random() * Math.PI * 2, v = power * (.35 + Math.random() * .8);
                bits.push({ x: px, y: py, vx: Math.cos(a) * v, vy: Math.sin(a) * v - power * .35, g: 420, r: Math.random() * 6, vr: (Math.random() - .5) * 7,
                    s: 4 + Math.random() * 5, life: .9 + Math.random() * 1.1, heart: Math.random() < .4, c: colors[i % colors.length] });
            }
            if (!raf) raf = requestAnimationFrame(step);
        }
        const at = el => { const a = host.getBoundingClientRect(), b = el.getBoundingClientRect(); return [b.left - a.left + b.width / 2, b.top - a.top + b.height / 2]; };
        return {
            spray, at,
            clear() { bits = []; },
            party(who) {
                const w = host.clientWidth, cs = Number(who) === 2 ? [C.sage, C.sageLt, C.gold, C.cream] : Number(who) === 1 ? [C.rose, C.roseLt, C.gold, C.cream] : [C.rose, C.sage, C.gold, C.roseLt];
                spray(w * .5, 190, 46, 430, cs);
                setTimeout(() => spray(w * .2, 240, 22, 330, cs), 180);
                setTimeout(() => spray(w * .8, 240, 22, 330, cs), 320);
            },
            stop() { cancelAnimationFrame(raf); raf = 0; bits = []; cv.remove(); }
        };
    }

    /* ─── Small helpers ─── */
    /* adoptNode: an element still belonging to a template has no clock, so an
       animation started on it would never begin and leave it invisible. */
    const h = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return document.adoptNode(t.content.firstElementChild); };
    const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const pick = a => a[Math.floor(Math.random() * a.length)];
    const letter = n => Number(n) === 2 ? 'M' : 'J';
    const other = n => Number(n) === 2 ? 1 : 2;
    /* Animate only when the person hasn't asked for less motion. */
    const move = (el, frames, opts) => (calm() || !el.animate) ? null : el.animate(frames, Object.assign({ easing: 'cubic-bezier(.2,.8,.2,1)', duration: 260 }, opts));

    window.OluGamesKit = { C, HEART, STAR, heart, star, art, sound, makeFx, h, shuffle, pick, letter, other, move, calm };
})();
