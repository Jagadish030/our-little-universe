/* ─── Letters, ribbons and pins ───
   The moving paper of the site: a note that folds, goes into its envelope
   and is sealed with wax; the same envelope opening again; the ribbon on a
   doodle that waits for its day; a doodle being pinned up; a relay page
   being passed on. Everything can be skipped with a tap, and none of it
   runs for someone who asked their device for less motion. */
(() => {
'use strict';
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden;
const el = (cls, html) => { const e = document.createElement('div'); e.className = cls; if (html) e.innerHTML = html; return e; };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const LOOK = {
    1: { out: ['#FBF2E4', '#EAD9C0'], edge: '#C9B08E', lining: '#A9505D', wax: ['#C9515F', '#8F2838', '#5E1522'] },
    2: { out: ['#FAE7DF', '#E9C9BF'], edge: '#C99E92', lining: '#6C8468', wax: ['#7F9A74', '#4E6A4B', '#2C4230'] }
};

/* fibres and specks, painted once and laid over every sheet of paper */
function grain() {
    if (document.getElementById('ltDefs')) return;
    const c = document.createElement('canvas'); c.width = c.height = 160; const x = c.getContext('2d'), img = x.createImageData(160, 160);
    for (let i = 0; i < img.data.length; i += 4) { const v = Math.random(); img.data[i] = v > .5 ? 255 : 92; img.data[i + 1] = v > .5 ? 250 : 66; img.data[i + 2] = v > .5 ? 238 : 44; img.data[i + 3] = Math.random() * 17; }
    x.putImageData(img, 0, 0);
    for (let i = 0; i < 46; i++) { x.strokeStyle = `rgba(${Math.random() > .5 ? '120,88,60' : '255,252,244'},${.05 + Math.random() * .1})`; x.lineWidth = .6; const a = Math.random() * 160, b = Math.random() * 160; x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + Math.random() * 14 - 7, b + Math.random() * 14 - 7, a + Math.random() * 24 - 12, b + Math.random() * 24 - 12); x.stroke(); }
    const url = c.toDataURL('image/png'); document.documentElement.style.setProperty('--paper-grain', `url(${url})`);
    const grad = (id, [a, b]) => `<linearGradient id="${id}" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>`;
    const wax = (id, [a, b, c2]) => `<radialGradient id="${id}" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c2}"/></radialGradient>`;
    const holder = el('', `<svg id="ltDefs" width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false"><defs>
      <pattern id="ltGrain" width="160" height="160" patternUnits="userSpaceOnUse"><image href="${url}" width="160" height="160"/></pattern>
      <pattern id="ltLining" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(12)"><g fill="none" stroke="#F3D9A8" stroke-width=".9" stroke-linecap="round" opacity=".62"><path d="M5 11c-2-2-4-1-4 1s2 3 4 5c2-2 4-3 4-5s-2-3-4-1z"/><path d="M16 2v5M13.5 4.500h5"/></g><circle cx="16" cy="16" r=".9" fill="#F3D9A8" opacity=".7"/></pattern>
      <pattern id="ltHearts" width="30" height="30" patternUnits="userSpaceOnUse" patternTransform="rotate(-14)"><path d="M8 11c-2.600-2.400-5-1.200-5 1.200 0 2.200 2.400 3.600 5 5.800 2.600-2.200 5-3.600 5-5.800 0-2.400-2.400-3.600-5-1.200z" fill="#C88A74" opacity=".34"/><circle cx="22" cy="24" r="1.300" fill="#C9A15F" opacity=".5"/><circle cx="23" cy="6" r=".9" fill="#C9A15F" opacity=".5"/></pattern>
      ${grad('ltOut1', LOOK[1].out)}${grad('ltOut2', LOOK[2].out)}${wax('ltWax1', LOOK[1].wax)}${wax('ltWax2', LOOK[2].wax)}
      <linearGradient id="ltGift" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FBEDE2"/><stop offset="1" stop-color="#EBCDBE"/></linearGradient>
      <linearGradient id="ltSatin" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E58C98"/><stop offset=".32" stop-color="#C75768"/><stop offset=".55" stop-color="#EDA5AE"/><stop offset="1" stop-color="#9C3546"/></linearGradient>
      <linearGradient id="ltSatinV" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9C3546"/><stop offset=".25" stop-color="#C75768"/><stop offset=".52" stop-color="#EFABB3"/><stop offset=".78" stop-color="#C75768"/><stop offset="1" stop-color="#8E2D3E"/></linearGradient>
      <filter id="ltSoft" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="1.100"/></filter>
    </defs></svg>`); document.body.append(holder.firstElementChild);
}

/* ── the envelope, seen from its sealed side (320 × 214 units) ── */
const BLOB = 'M32 3.500c6 0 9 1.600 13.500 3.400 5 2 9.600 5.200 11.800 10 1.700 3.800 3.900 7.600 3.700 12.300-.2 5.600 1.100 10-1.700 15.200-2.300 4.300-5.400 8.700-9.900 11.300-4.800 2.800-9.900 4.900-16 4.800-5.900 0-11.700-.6-16.500-3.900C12.400 53.500 7.500 50 5.300 44.600 3.500 40 2.900 35.600 3 30.900c.2-5.500 2-10 4.700-14.600C10.400 11.700 14.600 8 19.400 6 23.300 4.400 27.300 3.500 32 3.500z';
function seal(who, letter) {
    return `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="${BLOB}" fill="#2A0A0E" opacity=".34" transform="translate(1.400 2.800)" filter="url(#ltSoft)"/><path d="${BLOB}" fill="url(#ltWax${who})"/><path d="${BLOB}" fill="none" stroke="#fff" stroke-opacity=".2" stroke-width="1.200" transform="translate(1.300 1.200) scale(.96)"/>
      <circle cx="32" cy="32" r="19.500" fill="#000" opacity=".16"/><path d="M13 34a19.500 19.500 0 0 1 36-13" fill="none" stroke="#000" stroke-opacity=".32" stroke-width="1.700"/><path d="M51 30a19.500 19.500 0 0 1-36 11.500" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="1.500"/>
      <g font-family="Caveat, cursive" font-weight="700" font-size="27" text-anchor="middle"><text x="31" y="40" fill="#000" opacity=".42">${letter}</text><text x="32.700" y="41.700" fill="#fff" opacity=".38">${letter}</text><text x="31.900" y="40.900" fill="${LOOK[who].wax[0]}">${letter}</text></g>
      <ellipse cx="20" cy="13.500" rx="8" ry="2.600" fill="#fff" opacity=".42" transform="rotate(-27 20 13.500)" filter="url(#ltSoft)"/></svg>`;
}
function envelope(who, small) {
    grain(); who = Number(who) === 2 ? 2 : 1; const L = LOOK[who], fill = `url(#ltOut${who})`, g = (d, extra) => `<path d="${d}" fill="${fill}"${extra || ''}/><path d="${d}" fill="url(#ltGrain)"/>`;
    const e = el('env' + (small ? ' env-small' : ''), `
      <svg class="env-in" viewBox="0 0 320 214" aria-hidden="true"><rect width="320" height="214" rx="5" fill="${L.lining}"/><rect width="320" height="214" rx="5" fill="url(#ltLining)"/><path d="M0 0h320v60H0z" fill="#000" opacity=".12"/></svg>
      <div class="env-slot"></div>
      <svg class="env-pocket" viewBox="0 0 320 214" aria-hidden="true">${g('M0 3 151 108q6 5 0 10L0 214z', ` stroke="${L.edge}" stroke-opacity=".45" stroke-width=".8"`)}${g('M320 3 169 108q-6 5 0 10l151 96z', ` stroke="${L.edge}" stroke-opacity=".45" stroke-width=".8"`)}<path d="M4 212 146 97q14-10 28 0l142 115z" fill="#4A2A18" opacity=".26" filter="url(#ltSoft)"/>${g('M0 209.500 146 100q14-10 28 0l146 109.500q-1 4.500-5 4.500H5q-4 0-5-4.500z')}<path d="M1 208.500 146 100q14-10 28 0l145 108.500" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1"/></svg>
      <div class="env-flap"><svg class="env-flap-in" viewBox="0 0 320 136" aria-hidden="true"><path d="M3 0h314L176 122q-16 13-32 0z" fill="${L.lining}"/><path d="M3 0h314L176 122q-16 13-32 0z" fill="url(#ltLining)"/><path d="M3 0h314L176 122q-16 13-32 0z" fill="none" stroke="${L.out[0]}" stroke-width="5"/></svg>
      <svg class="env-flap-out" viewBox="0 0 320 136" aria-hidden="true"><path d="M4 4h312L176 126q-16 13-32 0z" fill="#4A2A18" opacity=".3" filter="url(#ltSoft)"/>${g('M0 5q0-5 5-5h310q5 0 5 5L176 122q-16 13-32 0z')}<path d="M1 6 144 121q16 13 32 0L319 6" fill="none" stroke="${L.edge}" stroke-opacity=".6" stroke-width="1"/><path d="M2 4.500 145 119.500q15 12 30 0L318 4.500" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width=".8"/></svg></div>
      <div class="env-seal">${seal(who, who === 2 ? 'M' : 'J')}</div>`);
    return e;
}

/* ── a letter that folds in three ── */
function sheet(o, w, p) {
    const s = el('lt-sheet'); s.style.cssText = `width:${w}px;height:${p * 3}px`; s.panels = {};
    for (const [name, i] of [['mid', 1], ['bot', 2], ['top', 0]]) {
        const f = el('lt-fold lt-' + name); f.style.cssText = `top:${p * i}px;height:${p}px`; const front = el('lt-face paper pp-' + (o.paper || 'cream')), back = el('lt-face lt-rev paper pp-' + (o.paper || 'cream') + ' plain');
        const t = el('lt-words'); t.style.cssText = `top:${-p * i}px;height:${p * 3}px;font-size:${Math.round(w * .068)}px`; t.textContent = o.text || ''; front.style.backgroundPositionY = back.style.backgroundPositionY = -p * i + 'px'; const shade = el('lt-shade'); front.append(t, shade); f.append(front, back); s.append(f); s.panels[name] = f; f.shade = shade;
    }
    return s;
}
const FOLD = { bot: 'perspective(1100px) rotateX(179.5deg)', top: 'perspective(1100px) rotateX(-179.5deg)', flat: 'perspective(1100px) rotateX(0deg)' };

function scene(label) {
    const st = el('lt-stage'); st.setAttribute('role', 'dialog'); st.setAttribute('aria-label', label); st.tabIndex = -1; document.body.append(st); st.focus({ preventScroll: true });
    const live = new Set(); let fast = false;
    const s = {
        st, get fast() { return fast; },
        go(e, frames, ms, ease, opt) { const a = e.animate(frames, { duration: fast ? 1 : ms, easing: ease || 'cubic-bezier(.45,.05,.25,1)', fill: 'forwards', ...opt, ...(fast ? { delay: 0 } : {}) }); live.add(a); return a.finished.then(() => live.delete(a), () => {}); },
        rest(ms) { return new Promise((r) => { if (fast) return r(); const t = setTimeout(r, ms); s.cut = () => { clearTimeout(t); r(); }; }); },
        skip() { if (fast) return; fast = true; live.forEach((a) => { try { a.finish(); } catch (e) { /* endless ones */ } }); if (s.cut) s.cut(); },
        end() { document.removeEventListener('keydown', key, true); st.remove(); }
    };
    const key = (e) => { if (['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); e.stopPropagation(); s.skip(); } }; document.addEventListener('keydown', key, true); st.addEventListener('click', () => s.skip());
    return s;
}
const size = () => { const W = Math.min(innerWidth * .8, 350, (innerHeight - 60) * .62), H = W * 214 / 320; return { W, H, w: W * .9, p: H * .74 }; };

/* the note folds, slips into its envelope, is sealed, and flies to the wall.
   o: who, text, paper, from (where it was written), to() (where it lands), landed() */
async function send(o) {
    if (calm()) { if (o.landed) o.landed(); return; }
    grain(); const s = scene('Sending your note'), { W, H, w, p } = size(), box = el('lt-box'), env = envelope(o.who), sh = sheet(o, w, p), slot = env.querySelector('.env-slot'), flap = env.querySelector('.env-flap'), wax = env.querySelector('.env-seal');
    try {
        box.style.cssText = `width:${W}px;height:${H}px;top:${Math.min(innerHeight - H * .62 - 16, innerHeight / 2 + H * .75)}px`; box.append(env); s.st.append(box); slot.append(sh);
        /* the flap itself is never faded: that would flatten it and show the wrong side */ const parts = [env.querySelector('.env-in'), env.querySelector('.env-pocket'), ...flap.children], b = box.getBoundingClientRect(), up = -(b.top + H / 2 - innerHeight / 2), into = H * .06; parts.forEach((x) => { x.style.opacity = 0; }); wax.style.opacity = 0;
        flap.style.transform = 'perspective(900px) rotateX(180deg)'; flap.classList.add('is-open'); sh.style.left = (W - w) / 2 + 'px'; sh.style.top = H / 2 - p * 1.5 + 'px';
        const f = o.from || { left: b.left, top: innerHeight, width: W, height: 80 }, dx = f.left + f.width / 2 - (b.left + W / 2), dy = f.top + f.height / 2 - (b.top + H / 2);
        s.go(s.st, [{ backgroundColor: 'rgba(58,36,32,0)' }, { backgroundColor: 'rgba(58,36,32,.5)' }], 380);
        await s.go(sh, [{ transform: `translate(${dx}px,${dy}px) scale(${Math.min(1.1, f.width / w)},${Math.min(1, f.height / (p * 3))})`, opacity: .2 }, { opacity: 1, offset: .4 }, { transform: `translate(0,${up}px) scale(1)`, opacity: 1 }], 560, 'cubic-bezier(.2,.8,.25,1)');
        await s.rest(260);
        const { bot, top } = sh.panels; bot.style.zIndex = 2; top.style.zIndex = 3;
        s.go(bot.shade, [{ opacity: 0 }, { opacity: .5 }], 460); const one = s.go(bot, [{ transform: FOLD.flat }, { transform: FOLD.bot }], 560); await s.rest(330);
        s.go(top.shade, [{ opacity: 0 }, { opacity: .5 }], 460); await Promise.all([one, s.go(top, [{ transform: FOLD.flat }, { transform: FOLD.top }], 560)]);
        const lift = -H * 1.02; parts.forEach((x) => s.go(x, [{ opacity: 0 }, { opacity: 1 }], 320)); s.go(box, [{ transform: 'translateY(46px)' }, { transform: 'none' }], 460, 'cubic-bezier(.2,.8,.25,1)');
        await s.go(sh, [{ transform: `translate(0,${up}px)` }, { transform: `translate(0,${lift}px)` }], 420);
        await s.go(sh, [{ transform: `translate(0,${lift}px)` }, { transform: `translate(0,${into}px)` }], 640, 'cubic-bezier(.5,0,.3,1)');
        const shut = s.go(flap, [{ transform: 'perspective(900px) rotateX(180deg)' }, { transform: 'perspective(900px) rotateX(0deg)' }], 520, 'cubic-bezier(.5,0,.4,1)'); await s.rest(250); flap.classList.remove('is-open'); await shut;
        await s.go(wax, [{ transform: 'translate(-50%,-50%) scale(2.3) rotate(-16deg)', opacity: 0 }, { opacity: 1, offset: .35 }, { transform: 'translate(-50%,-50%) scale(.93) rotate(-4deg)', opacity: 1, offset: .72 }, { transform: 'translate(-50%,-50%) scale(1) rotate(-4deg)', opacity: 1 }], 420, 'cubic-bezier(.5,0,.6,1)');
        if (o.stamped) o.stamped(); s.go(env, [{ transform: 'scale(1)' }, { transform: 'scale(.975)', offset: .3 }, { transform: 'scale(1)' }], 240); await s.rest(300);
        const t = (o.to && o.to()) || { left: innerWidth / 2 - 60, top: innerHeight, width: 120, height: 80 }, tx = t.left + t.width / 2 - (b.left + W / 2), ty = Math.max(-b.top, Math.min(innerHeight + 40, t.top + t.height / 2) - (b.top + H / 2)), k = Math.max(.2, Math.min(1, t.width / W));
        s.go(s.st, [{ backgroundColor: 'rgba(58,36,32,.5)' }, { backgroundColor: 'rgba(58,36,32,0)' }], 700);
        await s.go(box, [{ transform: 'none' }, { transform: 'translateY(8px) scale(1.02)', offset: .14 }, { transform: `translate(${tx * .45}px,${Math.min(ty * .35, 0) - H * .7}px) rotate(${tx < 0 ? -7 : 7}deg) scale(${(1 + k) / 2})`, offset: .55 }, { transform: `translate(${tx}px,${ty}px) rotate(-1deg) scale(${k})` }], 900, 'cubic-bezier(.45,.1,.3,1)');
        if (o.landed) o.landed(); await s.go(box, [{ opacity: 1 }, { opacity: 0 }], 220);
    } catch (e) { console.warn('letter', e); if (o.landed) o.landed(); } finally { s.end(); }
}

/* the wax breaks, the flap opens, the letter rises and unfolds.
   o: who, text, paper, from (the sealed envelope on the wall) */
async function open(o) {
    if (calm()) return; grain(); const s = scene('Opening a note'), { W, H, w, p } = size(), box = el('lt-box'), env = envelope(o.who), sh = sheet(o, w, p), flap = env.querySelector('.env-flap'), wax = env.querySelector('.env-seal');
    try {
        box.style.cssText = `width:${W}px;height:${H}px;top:${innerHeight / 2 + H * .12}px`; env.querySelector('.env-slot').append(sh); box.append(env); s.st.append(box); sh.style.left = (W - w) / 2 + 'px'; sh.style.top = H / 2 - p * 1.5 + 'px';
        const { bot, top } = sh.panels; bot.style.transform = FOLD.bot; top.style.transform = FOLD.top; bot.style.zIndex = 2; top.style.zIndex = 3; bot.shade.style.opacity = top.shade.style.opacity = .5; const into = H * .06; sh.style.transform = `translateY(${into}px)`;
        const b = box.getBoundingClientRect(), f = o.from || b, dx = f.left + f.width / 2 - (b.left + W / 2), dy = f.top + f.height / 2 - (b.top + H / 2);
        s.go(s.st, [{ backgroundColor: 'rgba(58,36,32,0)' }, { backgroundColor: 'rgba(58,36,32,.55)' }], 420);
        await s.go(box, [{ transform: `translate(${dx}px,${dy}px) scale(${f.width / W})` }, { transform: `translate(${dx * .4}px,${dy * .4 - 30}px) rotate(-4deg) scale(${(1 + f.width / W) / 2})`, offset: .5 }, { transform: 'none' }], 640, 'cubic-bezier(.3,.7,.25,1)');
        await s.rest(180); const L = wax.cloneNode(true), R = wax.cloneNode(true); L.style.clipPath = 'polygon(0 0,54% 0,44% 22%,56% 41%,43% 63%,54% 82%,47% 100%,0 100%)'; R.style.clipPath = 'polygon(54% 0,100% 0,100% 100%,47% 100%,54% 82%,43% 63%,56% 41%,44% 22%)';
        await s.go(wax, [{ transform: 'translate(-50%,-50%) scale(1)' }, { transform: 'translate(-51%,-50%) scale(.95) rotate(-3deg)' }, { transform: 'translate(-49%,-50%) scale(1.03) rotate(3deg)' }, { transform: 'translate(-50%,-50%) scale(1)' }], 260); wax.after(L, R); wax.remove(); if (o.cracked) o.cracked();
        const fall = 'translate(-50%,-50%)'; s.go(L, [{ transform: fall, opacity: 1 }, { transform: `translate(-92%,-40%) rotate(-24deg)`, opacity: 1, offset: .4 }, { transform: 'translate(-120%,120%) rotate(-70deg)', opacity: 0 }], 760, 'ease-in'); s.go(R, [{ transform: fall, opacity: 1 }, { transform: `translate(-8%,-40%) rotate(20deg)`, opacity: 1, offset: .4 }, { transform: 'translate(24%,130%) rotate(64deg)', opacity: 0 }], 760, 'ease-in');
        await s.rest(160); const lift = s.go(flap, [{ transform: 'perspective(900px) rotateX(0deg)' }, { transform: 'perspective(900px) rotateX(180deg)' }], 620); await s.rest(330); flap.classList.add('is-open'); await lift;
        const high = -H * 1.04; await s.go(sh, [{ transform: `translateY(${into}px)` }, { transform: `translateY(${high}px)` }], 700, 'cubic-bezier(.4,0,.2,1)');
        env.querySelector('.env-slot').classList.add('on-top'); const mid = innerHeight / 2 - (b.top + H / 2);
        for (const x of [env.querySelector('.env-in'), env.querySelector('.env-pocket'), flap]) { x.style.translate = '0 0'; s.go(x, [{ translate: '0 0' }, { translate: '0 70px' }], 460, 'ease-in'); (x === flap ? Array.from(flap.children) : [x]).forEach((y) => s.go(y, [{ opacity: 1 }, { opacity: 0 }], 460, 'ease-in')); }
        const settle = s.go(sh, [{ transform: `translateY(${high}px)` }, { transform: `translateY(${mid}px)` }], 520, 'cubic-bezier(.3,.7,.3,1)');
        await s.rest(180); s.go(top.shade, [{ opacity: .5 }, { opacity: 0 }], 520); s.go(top, [{ transform: FOLD.top }, { transform: FOLD.flat }], 600); await s.rest(260); s.go(bot.shade, [{ opacity: .5 }, { opacity: 0 }], 520);
        await Promise.all([settle, s.go(bot, [{ transform: FOLD.bot }, { transform: FOLD.flat }], 600)]); await s.rest(120); if (o.opened) o.opened();
        s.go(s.st, [{ backgroundColor: 'rgba(58,36,32,.55)' }, { backgroundColor: 'rgba(58,36,32,0)' }], 260); await s.go(sh, [{ opacity: 1 }, { opacity: 0 }], 260);
    } catch (e) { console.warn('letter', e); if (o.opened) o.opened(); } finally { s.end(); }
}

/* ── a present with a satin ribbon, for a doodle that waits for its day ── */
const BOW = `<svg class="gift-bow" viewBox="0 0 120 86" aria-hidden="true"><g class="bow-tails"><path d="M57 40C50 54 38 62 26 80l12-3 5 8c8-14 17-24 20-40z" fill="url(#ltSatinV)"/><path d="M63 40c7 14 19 22 31 40l-12-3-5 8c-8-14-17-24-20-40z" fill="url(#ltSatinV)"/></g>
  <g class="bow-l"><path d="M58 36C44 12 20 2 9 12-1 22 8 46 24 49c12 2 26-6 34-13z" fill="url(#ltSatin)"/><path d="M56 35C42 24 26 20 20 25c-5 5 0 15 9 16 10 1 20-3 27-6z" fill="#7E2434" opacity=".72"/><path d="M56 34C40 18 22 9 14 16" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.800" stroke-linecap="round"/></g>
  <g class="bow-r"><path d="M62 36C76 12 100 2 111 12c10 10 1 34-15 37-12 2-26-6-34-13z" fill="url(#ltSatin)"/><path d="M64 35c14-11 30-15 36-10 5 5 0 15-9 16-10 1-20-3-27-6z" fill="#7E2434" opacity=".72"/><path d="M64 34c16-16 34-25 42-18" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.800" stroke-linecap="round"/></g>
  <g class="bow-knot"><rect x="51" y="26" width="18" height="19" rx="6" fill="url(#ltSatinV)"/><path d="M55 29c2 5 2 9 0 14M65 29c-2 5-2 9 0 14" stroke="#7E2434" stroke-opacity=".5" fill="none"/></g></svg>`;
function gift(note, hint, ready) {
    grain(); const paper = '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="100" fill="url(#ltGift)"/></svg><svg class="gp-dots" aria-hidden="true"><rect width="100%" height="100%" fill="url(#ltHearts)"/><rect width="100%" height="100%" fill="url(#ltGrain)"/></svg>';
    const g = el('gift' + (ready ? ' is-ready' : ''), `<div class="gift-half gift-lh"><div>${paper}</div></div><div class="gift-half gift-rh"><div>${paper}</div></div><div class="gift-v"></div><div class="gift-h"></div>${BOW}`), tag = el('gift-tag'), a = document.createElement('b'); a.textContent = note; tag.append(a); if (hint) { const b = document.createElement('span'); b.textContent = hint; tag.append(b); } g.append(tag); return g;
}
async function untie(g) {
    if (calm()) { g.remove(); return; } const q = (c) => g.querySelector(c), go = (e, f, ms, ease, delay) => e.animate(f, { duration: ms, easing: ease || 'cubic-bezier(.45,.05,.3,1)', delay: delay || 0, fill: 'forwards' }).finished.catch(() => {}); g.classList.add('untying');
    go(q('.gift-tag'), [{ opacity: 1 }, { opacity: 0, transform: 'translateX(-50%) translateY(14px) rotate(7deg)' }], 360);
    await go(q('.bow-tails'), [{ transform: 'none' }, { transform: 'translateY(9px) scaleY(1.12)', offset: .5 }, { transform: 'translateY(4px) scaleY(1.05)' }], 330);
    go(q('.bow-tails'), [{ transform: 'translateY(4px) scaleY(1.05)', opacity: 1 }, { transform: 'translateY(52px) scaleY(1.3)', opacity: 0 }], 620, 'ease-in'); go(q('.bow-l'), [{ transform: 'none' }, { transform: 'scale(.62,.5) rotate(-12deg)', offset: .6 }, { transform: 'scale(.05,.2)', opacity: 0 }], 560); await go(q('.bow-r'), [{ transform: 'none' }, { transform: 'scale(.7,.55) rotate(10deg)', offset: .6 }, { transform: 'scale(.05,.2)', opacity: 0 }], 640);
    go(q('.bow-knot'), [{ transform: 'none', opacity: 1 }, { transform: 'scale(1.500,.3)', opacity: 0 }], 200); go(q('.gift-h'), [{ transform: 'none' }, { transform: 'translateX(104%) skewX(-8deg)' }], 520, 'cubic-bezier(.6,0,.7,1)'); await go(q('.gift-v'), [{ transform: 'none' }, { transform: 'translateY(104%) skewY(3deg)' }], 560, 'cubic-bezier(.6,0,.7,1)', 90);
    go(q('.gift-lh'), [{ transform: 'perspective(700px) rotateY(0deg)', filter: 'brightness(1)' }, { transform: 'perspective(700px) rotateY(-112deg)', filter: 'brightness(.72)', opacity: 1, offset: .8 }, { transform: 'perspective(700px) rotateY(-124deg)', opacity: 0 }], 820); await go(q('.gift-rh'), [{ transform: 'perspective(700px) rotateY(0deg)', filter: 'brightness(1)' }, { transform: 'perspective(700px) rotateY(112deg)', filter: 'brightness(.72)', opacity: 1, offset: .8 }, { transform: 'perspective(700px) rotateY(124deg)', opacity: 0 }], 820, '', 70); g.remove();
}

/* ── a new doodle drops onto the wall and is pinned ── */
const PIN = '<svg viewBox="0 0 24 28" aria-hidden="true"><ellipse cx="14.500" cy="24" rx="6" ry="1.800" fill="#3A1C14" opacity=".28" filter="url(#ltSoft)"/><path d="M12 17v8" stroke="#B9B2A8" stroke-width="1.700" stroke-linecap="round"/><path d="M12 17v8" stroke="#fff" stroke-width=".5"/><ellipse cx="12" cy="16" rx="6.200" ry="2.700" fill="#8F2838"/><path d="M8.600 7.500h6.800l1 7.500H7.600z" fill="#B23F50"/><path d="M9.700 8 9 15h1.700l.5-7z" fill="#fff" opacity=".3"/><ellipse cx="12" cy="6.800" rx="7" ry="4" fill="#C9515F"/><ellipse cx="12" cy="5.800" rx="7" ry="4" fill="#DC7583"/><ellipse cx="9.800" cy="4.700" rx="2.600" ry="1.100" fill="#fff" opacity=".55"/></svg>';
function pin() { grain(); const p = el('push-pin', PIN); p.setAttribute('aria-hidden', 'true'); return p; }
async function pinUp(card, p) {
    if (calm()) return; const end = (a) => a.finished.catch(() => {}); if (p) p.style.opacity = 0; card.style.zIndex = 5;
    await end(card.animate([{ transform: 'translateY(-150px) rotate(9deg) scale(1.16)', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'translateY(5px) rotate(-2.500deg) scale(.985)', offset: .78 }, { transform: 'rotate(2deg)' }], { duration: 620, easing: 'cubic-bezier(.3,.6,.35,1)' }));
    if (p) { p.style.opacity = ''; await end(p.animate([{ transform: 'translate(-50%,-64px) scale(1.700)', opacity: 0 }, { opacity: 1, offset: .4 }, { transform: 'translate(-50%,3px) scale(.94)', offset: .82 }, { transform: 'translate(-50%,0)' }], { duration: 330, easing: 'cubic-bezier(.5,0,.8,.6)' })); if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) { /* not allowed */ } }
    card.style.transformOrigin = '50% 0'; await end(card.animate([{ transform: 'rotate(2deg)' }, { transform: 'rotate(-3.200deg)' }, { transform: 'rotate(2deg)' }, { transform: 'rotate(-1deg)' }, { transform: 'rotate(0)' }], { duration: 900, easing: 'ease-in-out' })); card.style.zIndex = card.style.transformOrigin = '';
}

/* ── the relay page slides over to the other person, or in from them ── */
async function slide(stage, canvas, out) {
    if (calm()) return; const page = el('relay-page'), c = document.createElement('canvas'); c.width = 800; c.height = 600; c.getContext('2d').drawImage(canvas, 0, 0, 800, 600); page.append(c); stage.append(page); stage.classList.add('is-sliding');
    const far = 'translateX(112%) rotate(7deg)', home = 'translateX(0) rotate(0)'; try { await page.animate(out ? [{ transform: home }, { transform: 'translateX(-4%) rotate(-1.500deg)', offset: .22 }, { transform: far }] : [{ transform: 'translateX(-112%) rotate(-7deg)' }, { transform: 'translateX(2%) rotate(.8deg)', offset: .8 }, { transform: home }], { duration: 760, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'forwards' }).finished; } catch (e) { /* closed meanwhile */ } page.remove(); stage.classList.remove('is-sliding');
}

window.OluLetters = { envelope, send, open, gift, untie, pin, pinUp, slide, grain, wait };
})();
