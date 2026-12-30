/* ─── Chat toolkit ───
   Small building blocks the chat (index-chat.js) is made from: spring
   animations, icons, emoji helpers, safe text formatting, wallpapers, the
   photo viewer, the voice player and the heart effects.
   Nothing in here talks to the database. */
(function () {
    'use strict';

    /* ── Motion ── */
    const calmQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const isCalm = () => calmQuery.matches;

    /* A real damped spring turned into a CSS linear() curve. zeta below 1
       overshoots a little; closer to 1 settles without a bounce. */
    function springCurve(zeta, fallback) {
        const supported = window.CSS && CSS.supports && CSS.supports('transition-timing-function', 'linear(0, 1)');
        if (!supported) return fallback;
        const omega = 6.2 / zeta;
        const wd = omega * Math.sqrt(1 - zeta * zeta);
        const pts = [];
        for (let i = 0; i <= 36; i++) {
            const t = i / 36;
            const x = 1 - Math.exp(-zeta * omega * t) * (Math.cos(wd * t) + (zeta * omega / wd) * Math.sin(wd * t));
            pts.push(i === 36 ? '1' : x.toFixed(4));
        }
        return `linear(${pts.join(', ')})`;
    }
    const EASE = {
        spring: springCurve(0.62, 'cubic-bezier(.34, 1.4, .64, 1)'),
        soft: springCurve(0.86, 'cubic-bezier(.22, 1, .36, 1)'),
        out: 'cubic-bezier(.22, 1, .36, 1)',
        in: 'cubic-bezier(.5, 0, .75, 0)'
    };
    document.documentElement.style.setProperty('--chat-spring', EASE.spring);
    document.documentElement.style.setProperty('--chat-soft', EASE.soft);

    /* Runs an animation and always resolves, even if it is cancelled, the
       tab is hidden, or the browser rejects one of the options. */
    function animate(el, frames, options) {
        if (!el || !el.animate || isCalm() || document.hidden) return Promise.resolve();
        let anim;
        try { anim = el.animate(frames, options); } catch (err) {
            try {
                const { composite, ...rest } = options;
                anim = el.animate(frames, { ...rest, easing: EASE.out });
            } catch (err2) { return Promise.resolve(); }
        }
        const total = (options.duration || 0) + (options.delay || 0) + 120;
        return Promise.race([
            anim.finished.catch(() => {}),
            new Promise((resolve) => setTimeout(resolve, total))
        ]);
    }

    /* ── Icons: one matching line set ── */
    const svg = (body, extra) =>
        `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra || ''}>${body}</svg>`;
    const ICONS = {
        search: svg('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>'),
        more: svg('<circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/>'),
        close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
        photo: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="4"/><circle cx="9" cy="10" r="1.6"/><path d="m5 17 4.6-4.2a1.6 1.6 0 0 1 2.2.1L16 17m-2-2.2 1.5-1.4a1.6 1.6 0 0 1 2.2 0l2.6 2.6"/>'),
        send: svg('<path d="M12 19V5M5.5 11.5 12 5l6.5 6.5"/>', ' stroke-width="2.4"'),
        down: svg('<path d="M12 5v14M5.5 12.5 12 19l6.5-6.5"/>'),
        up: svg('<path d="m6 14.5 6-6 6 6"/>'),
        downSmall: svg('<path d="m6 9.5 6 6 6-6"/>'),
        reply: svg('<path d="M9 7 4 12l5 5M4.5 12H14a6 6 0 0 1 6 6v.5"/>'),
        copy: svg('<rect x="8.5" y="8.5" width="11" height="11" rx="3"/><path d="M15.5 5.5a2 2 0 0 0-2-2h-7a3 3 0 0 0-3 3v7a2 2 0 0 0 2 2"/>'),
        edit: svg('<path d="M14.5 5.5 18.5 9.5M4.5 19.5l.9-4L16 4.9a1.8 1.8 0 0 1 2.6 0l.5.5a1.8 1.8 0 0 1 0 2.6L8.5 18.6z"/>'),
        pin: svg('<path d="M9 4h6l-.7 5.2 3.2 3.3v1.7H6.5v-1.7l3.2-3.3zM12 14.5V20"/>'),
        select: svg('<circle cx="12" cy="12" r="8.2"/><path d="m8.5 12.2 2.4 2.4 4.7-5"/>'),
        trash: svg('<path d="M5 7h14M9.5 7V5.2A1.2 1.2 0 0 1 10.700 4h2.600a1.200 1.200 0 0 1 1.200 1.200V7M7 7l.8 11.200A2 2 0 0 0 9.800 20h4.400a2 2 0 0 0 2-1.800L17 7"/>'),
        save: svg('<path d="M12 4v11M7.500 11 12 15.500 16.500 11M5 19.500h14"/>'),
        retry: svg('<path d="M19.500 12a7.500 7.500 0 1 1-2.300-5.400M19.500 4v4h-4"/>'),
        plus: svg('<path d="M12 5.500v13M5.500 12h13"/>'),
        check: svg('<path d="m5.500 12.500 4.200 4.200L18.500 7.500"/>'),
        smile: svg('<circle cx="12" cy="12" r="8.300"/><path d="M8.500 14.200a4.200 4.200 0 0 0 7 0M9.200 9.800v.1M14.800 9.800v.1"/>'),
        clock: svg('<circle cx="12" cy="12" r="8"/><path d="M12 7.500V12l3 2"/>'),
        tick: svg('<path d="m5.500 12.500 4.200 4.200L18.500 7.500"/>'),
        ticks: '<svg viewBox="0 0 30 24" width="19" height="15" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 12.500 4.200 4.200L16 7.500M13.500 16l.8.700L23.500 7.500"/></svg>',
        play: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M8 5.500v13a1 1 0 0 0 1.530.850l10.500-6.500a1 1 0 0 0 0-1.700l-10.500-6.500A1 1 0 0 0 8 5.500z"/></svg>',
        pause: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.200"/><rect x="14" y="5" width="4" height="14" rx="1.200"/></svg>'
    };

    /* ── Text ── */
    const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    const escapeHtml = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);

    function markMatches(text, query, active) {
        if (!query) return escapeHtml(text);
        const lower = text.toLowerCase(), q = query.toLowerCase();
        // Some letters change length when lower-cased; skip marking then.
        if (lower.length !== text.length) return escapeHtml(text);
        let out = '', from = 0, at;
        while ((at = lower.indexOf(q, from)) !== -1) {
            out += escapeHtml(text.slice(from, at)) +
                `<mark class="chat-search-hit${active ? ' active' : ''}">${escapeHtml(text.slice(at, at + q.length))}</mark>`;
            from = at + q.length;
        }
        return out + escapeHtml(text.slice(from));
    }

    /* Message text → safe HTML with tappable web links. */
    function formatText(text, query, active) {
        const urls = /\b(?:https?:\/\/|www\.)[^\s<>"']+/gi;
        let out = '', from = 0, m;
        while ((m = urls.exec(text))) {
            const shown = m[0].replace(/[.,!?;:)\]]+$/, '');
            const href = /^www\./i.test(shown) ? 'https://' + shown : shown;
            out += markMatches(text.slice(from, m.index), query, active);
            out += `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${markMatches(shown, query, active)}</a>`;
            from = m.index + shown.length;
            urls.lastIndex = from;
        }
        return out + markMatches(text.slice(from), query, active);
    }

    /* ── Emoji ── */
    const splitter = window.Intl && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
    const graphemes = (s) => splitter ? Array.from(splitter.segment(s), (x) => x.segment) : Array.from(s);
    const EMOJI_RE = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|[0-9#*]\uFE0F?\u20E3|[\u2661\u2665])/u;
    const isEmoji = (g) => EMOJI_RE.test(g);
    /* 1, 2 or 3 when the whole message is just that many emojis, else 0. */
    function emojiOnlyCount(text) {
        const t = String(text || '').replace(/\s+/g, '');
        if (!t || t.length > 40) return 0;
        const g = graphemes(t);
        return g.length <= 3 && g.every(isEmoji) ? g.length : 0;
    }
    const lastEmojiIn = (text) => graphemes(String(text || '').trim()).filter(isEmoji).pop() || null;

    const EMOJI_GROUPS = [
        ['Love', '❤️ 🩷 🧡 💛 💚 🩵 💙 🤎 🖤 🤍 💕 💞 💓 💗 💖 💘 💝 💌 💋 💍 🌹 🫶 😍 🥰 😘 😙 😚 😻'],
        ['Faces', '😂 🤣 😊 😇 🙂 😉 😌 😋 😜 🤪 😝 🤗 🤭 🤫 🤔 😏 😒 🙄 😬 😴 🤤 😷 🤒 🥵 🥶 🥴 😎 🤓 🥳 😮 😲 😳 🥺 😢 😭 😤 😠 😡 🤯 😱 😈 💀 👻'],
        ['Hands', '👍 👎 👏 🙌 🙏 🤝 💪 👌 🤌 ✌️ 🤞 🤟 🤙 👋 🫡 🫠 👀 💃 🕺'],
        ['Fun', '🔥 ✨ 🎉 🎊 🎂 🎁 🎈 ⭐ 🌟 💫 🌙 ☀️ 🌈 ⚡ ❄️ 🌸 🌻 🌷 🍀 🐶 🐱 🐰 🐻 🐼 🦋 🐧'],
        ['Food & places', '🍕 🍔 🍟 🌮 🍜 🍚 🥘 🍦 🍩 🍫 🍓 🥭 🍉 ☕ 🧋 🥂 🍿 🎬 🎮 🎧 🎵 ✈️ 🚗 🏖️ 🏔️ 🏡']
    ].map(([name, list]) => [name, list.split(' ')]);

    /* Emoji grid + "type your own" box. onPick(emoji, buttonElement). */
    function emojiPanel(recent, onPick) {
        const el = document.createElement('div');
        el.className = 'chat-emoji-panel';
        const groups = (recent.length ? [['Recent', recent.slice(0, 14)]] : []).concat(EMOJI_GROUPS);
        el.innerHTML = `
            <label class="chat-emoji-own"><span>Any other emoji</span>
                <input type="text" inputmode="text" autocomplete="off" aria-label="Type any emoji from your keyboard" placeholder="Type it here"></label>
            <div class="chat-emoji-scroll">${groups.map(([name, list]) =>
                `<div class="chat-emoji-group"><h4>${escapeHtml(name)}</h4><div class="chat-emoji-grid">${list.map((e) =>
                    `<button type="button" data-emoji="${escapeHtml(e)}" aria-label="${escapeHtml(e)}">${escapeHtml(e)}</button>`).join('')}</div></div>`).join('')}</div>`;
        el.addEventListener('click', (e) => {
            const b = e.target.closest('[data-emoji]');
            if (b) onPick(b.dataset.emoji, b);
        });
        const input = el.querySelector('input');
        input.addEventListener('input', () => {
            const picked = lastEmojiIn(input.value);
            if (!picked) return;
            input.value = '';
            onPick(picked, input);
        });
        return el;
    }

    /* ── Wallpapers: flat colours with a small hand-drawn pattern ── */
    const tile = (size, body) =>
        `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}' viewBox='0 0 ${size} ${size}'>${body}</svg>`)}")`;
    const heart = (x, y, s, c, r) =>
        `<path transform='translate(${x} ${y}) rotate(${r || 0}) scale(${s})' fill='${c}' d='M0 4C-6-3-12 3-7 9L0 16 7 9C12 3 6-3 0 4Z'/>`;
    const WALLPAPERS = {
        hearts: { name: 'Little hearts', light: ['#FBEDEA', '#F1D3D2'], dark: ['#2B2226', '#3B2D33'],
            art: (c) => tile(88, heart(20, 12, .9, c, -12) + heart(64, 50, 1.2, c, 14)) },
        gingham: { name: 'Picnic', light: ['#FCF4E6', '#F0D9B8'], dark: ['#26221E', '#352D25'],
            art: (c) => tile(44, `<g fill='${c}' fill-opacity='.45'><rect width='22' height='44'/><rect width='44' height='22'/></g>`) },
        leaves: { name: 'Garden', light: ['#EFF3E8', '#CDD9C2'], dark: ['#1F2722', '#2D3930'],
            art: (c) => tile(92, `<g fill='none' stroke='${c}' stroke-width='2.4' stroke-linecap='round'><path d='M20 44C20 26 32 16 46 14 46 32 36 42 20 44Zm0 0L36 26'/><path d='M62 84C54 72 58 58 70 50 78 62 76 76 62 84Zm0 0L68 62'/></g>`) },
        letters: { name: 'Love letters', light: ['#F8EEDF', '#E4CFAF'], dark: ['#272320', '#393129'],
            art: (c) => tile(104, `<g fill='none' stroke='${c}' stroke-width='2.4' stroke-linejoin='round'><path d='M12 20h36v24H12zM12 20l18 14 18-14'/><path transform='rotate(-10 78 78)' d='M60 66h36v24H60zM60 66l18 14 18-14'/></g>` + heart(78, 18, .8, c, 10)) },
        stars: { name: 'Night sky', light: ['#E4EBF0', '#BCCBD6'], dark: ['#16202A', '#33475A'],
            art: (c) => tile(96, `<g fill='${c}'><circle cx='14' cy='20' r='2'/><circle cx='70' cy='14' r='1.5'/><circle cx='46' cy='52' r='2.4'/><circle cx='86' cy='66' r='1.8'/><circle cx='22' cy='80' r='1.6'/><path d='M66 40l2.400 6.600 6.600 2.400-6.600 2.400L66 58l-2.400-6.600L57 49l6.600-2.400z'/></g>`) },
        waves: { name: 'Seaside', light: ['#E6F1EF', '#BFDAD6'], dark: ['#18272A', '#28403F'],
            art: (c) => tile(80, `<path d='M0 20q10-10 20 0t20 0 20 0 20 0M0 60q10-10 20 0t20 0 20 0 20 0' fill='none' stroke='${c}' stroke-width='2.600' stroke-linecap='round'/>`) },
        dots: { name: 'Peach dots', light: ['#FDEFE3', '#F3CDB0'], dark: ['#2A211C', '#46352A'],
            art: (c) => tile(48, `<g fill='${c}'><circle cx='12' cy='12' r='3.400'/><circle cx='36' cy='36' r='3.400'/></g>`) }
    };
    function wallpaperStyle(id, dark) {
        const w = WALLPAPERS[id];
        if (!w) return null;
        const [base, ink] = dark ? w.dark : w.light;
        return { color: base, image: w.art(ink) };
    }

    /* ── Hearts ── */
    function heartPop(target) {
        if (isCalm() || !target) return;
        const r = target.getBoundingClientRect();
        const el = document.createElement('div');
        el.className = 'chat-heart-pop';
        el.textContent = '❤️';
        el.style.left = r.left + r.width / 2 + 'px';
        el.style.top = r.top + r.height / 2 + 'px';
        document.body.appendChild(el);
        animate(el, [
            { transform: 'translate(-50%,-50%) scale(0) rotate(-14deg)', opacity: 0 },
            { transform: 'translate(-50%,-50%) scale(1.25) rotate(4deg)', opacity: 1, offset: .32 },
            { transform: 'translate(-50%,-50%) scale(1) rotate(0)', opacity: 1, offset: .6 },
            { transform: 'translate(-50%,-85%) scale(.7)', opacity: 0 }
        ], { duration: 720, easing: 'ease-out' }).then(() => el.remove());
    }

    const LOVE_RE = /\b(?:i\s*(?:love|luv|❤️?)\s*(?:you|u|ya)|ily|love\s+(?:you|u)\s+(?:so|too|more|baby|jaan))\b|😘😘|❤️❤️/i;
    const saysLove = (text) => LOVE_RE.test(text || '');
    function heartBurst(target) {
        if (isCalm() || !target || document.hidden) return;
        const r = target.getBoundingClientRect();
        const box = document.createElement('div');
        box.className = 'chat-heart-burst';
        box.setAttribute('aria-hidden', 'true');
        document.body.appendChild(box);
        const all = ['❤️', '💕', '🌸', '💗'];
        const runs = [];
        for (let i = 0; i < 14; i++) {
            const h = document.createElement('span');
            h.textContent = all[i % all.length];
            h.style.left = r.left + r.width * (.15 + Math.random() * .7) + 'px';
            h.style.top = r.top + r.height / 2 + 'px';
            h.style.fontSize = 13 + Math.random() * 15 + 'px';
            box.appendChild(h);
            const dx = (Math.random() - .5) * 150, dy = -90 - Math.random() * 150, spin = (Math.random() - .5) * 70;
            runs.push(animate(h, [
                { transform: 'translate(-50%,-50%) scale(0)', opacity: 0 },
                { transform: `translate(calc(-50% + ${dx * .45}px), calc(-50% + ${dy * .5}px)) scale(1.1) rotate(${spin / 2}deg)`, opacity: 1, offset: .35 },
                { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.8) rotate(${spin}deg)`, opacity: 0 }
            ], { duration: 1100 + Math.random() * 600, delay: i * 28, easing: 'cubic-bezier(.2,.7,.4,1)', fill: 'both' }));
        }
        Promise.all(runs).then(() => box.remove());
    }

    /* ── Photos ── */
    /* Makes a sharp but lighter copy before sending. Anything the browser
       cannot redraw (or animated GIFs) goes out exactly as it was. */
    async function preparePhoto(file) {
        const plainExt = (file.name && /\.([a-z0-9]{2,5})$/i.exec(file.name) || [])[1];
        const original = { blob: file, type: file.type || 'image/jpeg', ext: (plainExt || 'jpg').toLowerCase(), w: 0, h: 0 };
        let bmp;
        try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (err) { return original; }
        original.w = bmp.width;
        original.h = bmp.height;
        if (/gif$/i.test(file.type)) { bmp.close(); return original; }
        const scale = Math.min(1, 2048 / Math.max(bmp.width, bmp.height));
        const w = Math.max(1, Math.round(bmp.width * scale)), h = Math.max(1, Math.round(bmp.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(bmp, 0, 0, w, h);
        bmp.close();
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', .9));
        if (!blob) return original;
        if (scale === 1 && blob.size >= file.size && /jpe?g|png|webp/i.test(file.type)) return original;
        return { blob, type: 'image/jpeg', ext: 'jpg', w, h };
    }
    /* The size travels in the file name so the bubble never jumps. */
    function sizeFromPath(path) {
        const m = /-(\d{1,5})x(\d{1,5})\.\w+$/.exec(path || '');
        return m && +m[1] && +m[2] ? { w: +m[1], h: +m[2] } : null;
    }

    /* Full-screen photo: grows out of its bubble, pinch or double-tap to
       zoom, swipe down to put it back. Returns { close }. */
    function openPhotoViewer({ src, from, name, host, onClosed, onMessage }) {
        const el = document.createElement('div');
        el.className = 'chat-viewer';
        el.setAttribute('role', 'dialog');
        el.setAttribute('aria-modal', 'true');
        el.setAttribute('aria-label', 'Photo');
        el.innerHTML = `<div class="chat-viewer-back"></div><img alt="Photo" draggable="false">
            <div class="chat-viewer-bar"><button type="button" data-v="save" aria-label="Save photo">${ICONS.save}</button>
            <button type="button" data-v="close" aria-label="Close photo">${ICONS.close}</button></div>`;
        const img = el.querySelector('img'), back = el.querySelector('.chat-viewer-back'), bar = el.querySelector('.chat-viewer-bar');
        img.src = src;
        (host || document.body).appendChild(el);
        let scale = 1, tx = 0, ty = 0, closed = false;
        const apply = () => { img.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`; };
        const thumbFrame = () => {
            if (!from || !from.isConnected) return null;
            const t = from.getBoundingClientRect(), f = img.getBoundingClientRect();
            if (!t.width || !f.width) return null;
            return { t, f };
        };
        function grow() {
            const k = thumbFrame();
            animate(back, [{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' });
            animate(bar, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 80, easing: 'ease-out', fill: 'backwards' });
            if (!k) { animate(img, [{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: EASE.out }); return; }
            const s = Math.max(k.t.width / k.f.width, k.t.height / k.f.height);
            const dx = k.t.left + k.t.width / 2 - (k.f.left + k.f.width / 2), dy = k.t.top + k.t.height / 2 - (k.f.top + k.f.height / 2);
            animate(img, [{ transform: `translate(${dx}px, ${dy}px) scale(${s})`, borderRadius: '26px' }, { transform: 'none', borderRadius: '0px' }],
                { duration: 420, easing: EASE.soft });
        }
        if (img.decode) img.decode().then(grow, grow); else grow();

        async function close() {
            if (closed) return;
            closed = true;
            el.style.pointerEvents = 'none';
            const cur = img.style.transform || 'none';
            const alpha = getComputedStyle(back).opacity;
            const done = [animate(back, [{ opacity: alpha }, { opacity: 0 }], { duration: 240, fill: 'forwards' }),
                animate(bar, [{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' })];
            const zoomed = scale;
            img.style.transform = '';
            const k = thumbFrame();
            if (k && zoomed <= 3) {
                const s = Math.max(k.t.width / k.f.width, k.t.height / k.f.height);
                const dx = k.t.left + k.t.width / 2 - (k.f.left + k.f.width / 2), dy = k.t.top + k.t.height / 2 - (k.f.top + k.f.height / 2);
                done.push(animate(img, [{ transform: cur }, { transform: `translate(${dx}px, ${dy}px) scale(${s})`, borderRadius: '26px', opacity: .9 }],
                    { duration: 300, easing: EASE.out, fill: 'forwards' }));
            } else done.push(animate(img, [{ transform: cur, opacity: 1 }, { transform: cur, opacity: 0 }], { duration: 200, fill: 'forwards' }));
            await Promise.all(done);
            el.remove();
            if (onClosed) onClosed();
        }

        const pts = new Map();
        let start = null, lastTap = 0, moved = false;
        const mid = () => { const p = [...pts.values()]; return { x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2, d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) }; };
        const begin = () => {
            const p = [...pts.values()];
            start = p.length >= 2 ? { ...mid(), scale, tx, ty, two: true } : p.length ? { x: p[0].x, y: p[0].y, scale, tx, ty, two: false } : null;
        };
        img.addEventListener('pointerdown', (e) => {
            pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
            try { img.setPointerCapture(e.pointerId); } catch (err) {}
            moved = false;
            img.style.transition = 'none';
            begin();
        });
        img.addEventListener('pointermove', (e) => {
            if (!pts.has(e.pointerId) || !start) return;
            pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (start.two && pts.size >= 2) {
                const m = mid();
                scale = Math.max(.8, Math.min(5, start.scale * m.d / Math.max(1, start.d)));
                tx = start.tx + m.x - start.x;
                ty = start.ty + m.y - start.y;
                moved = true;
            } else {
                const dx = e.clientX - start.x, dy = e.clientY - start.y;
                if (Math.hypot(dx, dy) > 6) moved = true;
                if (!moved) return;
                tx = start.tx + (scale > 1.02 ? dx : dx * .35);
                ty = start.ty + dy;
                if (scale <= 1.02) back.style.opacity = String(Math.max(.25, 1 - Math.abs(ty) / 420));
            }
            apply();
        });
        const settle = () => {
            img.style.transition = isCalm() ? 'none' : 'transform .32s var(--chat-soft)';
            if (scale < 1.02) { scale = 1; tx = 0; ty = 0; }
            const lim = (size, win) => Math.max(0, (size * scale - win) / 2 + 30);
            tx = Math.max(-lim(img.offsetWidth, innerWidth), Math.min(lim(img.offsetWidth, innerWidth), tx));
            ty = Math.max(-lim(img.offsetHeight, innerHeight), Math.min(lim(img.offsetHeight, innerHeight), ty));
            if (scale === 1) { tx = 0; ty = 0; }
            back.style.opacity = '';
            apply();
        };
        const lift = (e) => {
            if (!pts.delete(e.pointerId)) return;
            if (pts.size) { begin(); return; }
            if (scale <= 1.02 && Math.abs(ty) > 90) { close(); return; }
            if (!moved && e.type === 'pointerup') {
                const now = Date.now();
                if (now - lastTap < 300) {
                    if (scale > 1) scale = 1;
                    else {
                        const r = img.getBoundingClientRect();
                        scale = 2.5;
                        tx = (r.left + r.width / 2 - e.clientX) * 1.5;
                        ty = (r.top + r.height / 2 - e.clientY) * 1.5;
                    }
                    lastTap = 0;
                } else lastTap = now;
            }
            settle();
        };
        img.addEventListener('pointerup', lift);
        img.addEventListener('pointercancel', lift);
        el.addEventListener('wheel', (e) => {
            e.preventDefault();
            scale = Math.max(1, Math.min(5, scale * (e.deltaY < 0 ? 1.15 : .87)));
            settle();
        }, { passive: false });
        el.addEventListener('click', async (e) => {
            const b = e.target.closest('[data-v]');
            if (!b) { if (e.target === back || e.target === el) close(); return; }
            if (b.dataset.v === 'close') { close(); return; }
            savePhoto(src, name).then(() => onMessage && onMessage('Photo saved ♡'), () => onMessage && onMessage("Couldn't save that photo.", true));
        });
        el.querySelector('[data-v="close"]').focus({ preventScroll: true });
        return { close };
    }
    async function savePhoto(src, name) {
        const res = await fetch(src);
        if (!res.ok) throw new Error('photo not available');
        const url = URL.createObjectURL(await res.blob());
        const a = document.createElement('a');
        a.href = url;
        a.download = name || 'our-photo.jpg';
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
    }

    /* ── Voice notes: waveform, tap to jump, speed ── */
    const BARS = 34;
    const flatBars = () => Array.from({ length: BARS }, (_, i) => .3 + .22 * Math.abs(Math.sin(i * 1.7)));
    async function readWave(url) {
        const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        if (!Ctx) return null;
        const data = await (await fetch(url)).arrayBuffer();
        const buf = await new Ctx(1, 1, 44100).decodeAudioData(data);
        const ch = buf.getChannelData(0), step = Math.max(1, Math.floor(ch.length / BARS)), peaks = [];
        for (let i = 0; i < BARS; i++) {
            let max = 0;
            for (let j = i * step; j < (i + 1) * step && j < ch.length; j += 16) max = Math.max(max, Math.abs(ch[j]));
            peaks.push(max);
        }
        const top = Math.max(...peaks, .01);
        return { peaks: peaks.map((p) => Math.max(.1, p / top)), duration: buf.duration };
    }
    const clock = (s) => !isFinite(s) || s < 0 ? '0:00' : `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

    /* getUrl() resolves to something playable; claim(audio) lets the rest of
       the site pause whatever else is playing. */
    function voicePlayer({ getUrl, claim }) {
        const el = document.createElement('div');
        el.className = 'chat-voice';
        el.innerHTML = `<button type="button" class="chat-voice-play" aria-label="Play voice message">${ICONS.play}</button>
            <div class="chat-voice-wave" role="slider" tabindex="0" aria-label="Voice message position" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">${flatBars().map((h) => `<i style="--h:${h.toFixed(2)}"></i>`).join('')}</div>
            <span class="chat-voice-time">0:00</span>
            <button type="button" class="chat-voice-speed" aria-label="Playback speed, 1 times">1×</button>`;
        const play = el.querySelector('.chat-voice-play'), wave = el.querySelector('.chat-voice-wave'),
            time = el.querySelector('.chat-voice-time'), speed = el.querySelector('.chat-voice-speed');
        const bars = [...wave.children];
        const audio = new Audio();
        audio.preload = 'metadata';
        let ready = null, duration = 0, raf = 0;
        const total = () => isFinite(audio.duration) && audio.duration > 0 ? audio.duration : duration;
        const paint = () => {
            const t = total(), p = t ? Math.min(1, audio.currentTime / t) : 0;
            bars.forEach((b, i) => b.classList.toggle('on', p > 0 && i / BARS <= p));
            time.textContent = clock(audio.paused && !audio.currentTime ? t : audio.currentTime);
            wave.setAttribute('aria-valuenow', String(Math.round(p * 100)));
            wave.setAttribute('aria-valuetext', `${clock(audio.currentTime)} of ${clock(t)}`);
        };
        const loop = () => { paint(); raf = audio.paused ? 0 : requestAnimationFrame(loop); };
        const icon = () => {
            play.innerHTML = audio.paused ? ICONS.play : ICONS.pause;
            play.setAttribute('aria-label', audio.paused ? 'Play voice message' : 'Pause voice message');
            el.classList.toggle('playing', !audio.paused);
        };
        function prepare() {
            if (ready) return ready;
            ready = (async () => {
                const url = await getUrl();
                if (!url) throw new Error('voice message not available');
                audio.src = url;
                readWave(url).then((w) => {
                    if (!w) return;
                    duration = w.duration;
                    bars.forEach((b, i) => b.style.setProperty('--h', w.peaks[i].toFixed(2)));
                    paint();
                }).catch(() => {});
            })();
            ready.catch(() => { ready = null; });
            return ready;
        }
        play.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (!audio.paused) { audio.pause(); return; }
            try {
                await prepare();
                if (claim) claim(audio);
                await audio.play();
                el.classList.remove('broken');
            } catch (err) {
                if (err && err.name === 'AbortError') return;
                el.classList.add('broken');
                time.textContent = 'Unavailable';
            }
        });
        const jump = (p) => {
            prepare().then(() => {
                const t = total();
                if (!t) return;
                audio.currentTime = Math.max(0, Math.min(t - .05, p * t));
                paint();
            }).catch(() => {});
        };
        wave.addEventListener('click', (e) => {
            e.stopPropagation();
            const r = wave.getBoundingClientRect();
            jump((e.clientX - r.left) / r.width);
        });
        wave.addEventListener('keydown', (e) => {
            const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
            if (!d || !total()) return;
            e.preventDefault();
            jump((audio.currentTime + d * 2) / total());
        });
        speed.addEventListener('click', (e) => {
            e.stopPropagation();
            const next = { 1: 1.5, 1.5: 2, 2: 1 }[audio.playbackRate] || 1;
            audio.defaultPlaybackRate = next;
            audio.playbackRate = next;
            speed.textContent = next + '×';
            speed.setAttribute('aria-label', `Playback speed, ${next} times`);
        });
        audio.addEventListener('play', () => { icon(); if (!raf) loop(); });
        audio.addEventListener('pause', () => { icon(); paint(); });
        audio.addEventListener('ended', () => { audio.currentTime = 0; icon(); paint(); });
        audio.addEventListener('loadedmetadata', paint);
        el.prepareVoice = () => { prepare().catch(() => {}); };
        el.stopVoice = () => audio.pause();
        return el;
    }

    window.OluChatKit = {
        EASE, ICONS, WALLPAPERS, animate, isCalm, escapeHtml, formatText, emojiOnlyCount, emojiPanel, lastEmojiIn,
        wallpaperStyle, heartPop, heartBurst, saysLove, preparePhoto, sizeFromPath, openPhotoViewer, savePhoto, voicePlayer
    };
})();
