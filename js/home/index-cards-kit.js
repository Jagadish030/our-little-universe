/* ─── What polaroids, love notes, doodles and Just Us have in common ───
   Both of you can react and reply on every card. The older columns
   (reply, reaction, ...) belong to the person who received it; the
   author_ columns belong to the person who made it. Each of you only
   ever changes your own. */
window.createOluCards = function createOluCards(d) {
    'use strict';
    const { icon, showToast, haptic } = d;
    const REACTIONS = ['😂', '💕', '😙', '😢', '😮'];
    const TEXT_KEYS = ['message', 'caption', 'reply', 'reaction', 'unlock_hint', 'author_reply', 'author_reaction', 'reply_text', 'author_reply_text'];
    const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    const vaultReady = () => typeof window.getSiteVaultKey === 'function' && !!window.getSiteVaultKey();

    function h(tag, props, ...kids) {
        const e = document.createElement(tag);
        for (const [k, v] of Object.entries(props || {})) {
            if (v == null || v === false) continue;
            if (k === 'class') e.className = v;
            else if (k === 'text') e.textContent = v;
            else if (k === 'html') e.innerHTML = v; // only ever our own icons
            else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
            else e.setAttribute(k, v === true ? '' : v);
        }
        for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
        return e;
    }

    /* ── dates: always the day on your own calendar ── */
    const dayKey = (t) => { const x = t ? new Date(t) : new Date(); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
    const isLocked = (it) => !!(it.unlock_date && it.unlock_date > dayKey());
    const fmtDate = (t) => (t ? new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');
    /* on a wall the year is only shown when it is not this one */
    const wallDate = (t) => { const x = new Date(t || NaN); return isNaN(x) ? '' : x.toLocaleDateString(undefined, x.getFullYear() === new Date().getFullYear() ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' }); };
    function opensOn(key) {
        const day = new Date(key + 'T00:00:00'), now = new Date(); now.setHours(0, 0, 0, 0);
        const n = Math.round((day - now) / 864e5);
        return n === 1 ? 'tomorrow' : n > 1 && n < 7 ? `in ${n} days` : 'on ' + fmtDate(day);
    }
    /* the same small tilt every time, worked out from the card's own id */
    function tilt(id, max) { let n = 7; for (const c of String(id)) n = (n * 31 + c.charCodeAt(0)) % 997; return ((n / 997) * 2 - 1) * (max || 2.6); }

    /* ── whose is whose ── */
    const LETTER = (who) => (Number(who) === 2 ? 'M' : 'J');
    const pre = (it, who) => (Number(it.author || 1) === Number(who) ? 'author_' : '');
    const get = (it, who, key) => it[pre(it, who) + key];
    const set = (it, who, values) => { const p = pre(it, who), out = {}; for (const [k, v] of Object.entries(values)) { it[p + k] = v; out[p + k] = v; } return out; };
    const me = () => d.myAuthorNum(), them = () => d.otherAuthorNum();

    async function lockText(patch) {
        const out = { ...patch };
        for (const k of TEXT_KEYS) if (k in out) out[k] = out[k] ? (vaultReady() ? await window.vaultEncryptText(out[k]) : out[k]) : null;
        return out;
    }
    async function openRow(row) { for (const k of TEXT_KEYS) if (row[k]) row[k] = await window.resolveDecryptedText(row[k]); return row; }

    /* true only when it is really stored */
    async function save(table, it, patch) {
        if (!d.supabase) return false;
        /* an emoji from the old sticker place moves over whole, and only then leaves it */
        const k = pre(it, 1) + 'reaction', moved = it.fromSticker && Object.keys(patch).some((x) => x.startsWith(k));
        if (moved) patch = { [k]: it[k] || null, [k + '_audio_url']: it[k + '_audio_url'] || null, [k + '_audio_path']: it[k + '_audio_path'] || null, ...patch, mood: null, mood_audio_url: null, mood_audio_path: null };
        try {
            const { error } = await d.supabase.from(table).update(await lockText(d.columns ? d.columns(patch) : patch)).eq('id', it.id);
            if (error) throw error; if (moved) it.fromSticker = false; return true;
        } catch (e) { console.error('Could not save a change', e); return false; }
    }
    const saveOrSay = async (table, it, patch, what) => {
        if (await save(table, it, patch)) return true;
        showToast(`${what} was not saved. Check your connection.`, { type: 'error', actionLabel: 'Try again', duration: 9000, onAction: () => saveOrSay(table, it, patch, what) }); return false;
    };
    const dropFile = (path) => { if (path) d.supabase.storage.from(d.voiceBucket).remove([path]).then(() => {}, () => {}); };

    /* saves what you type a moment after you stop, and at once when you leave the box */
    function autosave(el, write, what) {
        let t = 0, dirty = false;
        const run = async () => {
            clearTimeout(t); if (!dirty) return; dirty = false;
            const ok = await write(el.value); el.classList.toggle('not-saved', !ok);
            if (!ok) { dirty = true; showToast(`${what} is not saved yet. Your words are still here.`, { type: 'error', actionLabel: 'Try again', duration: 9000, onAction: run }); }
        };
        el.addEventListener('input', () => { dirty = true; clearTimeout(t); t = setTimeout(run, 500); });
        el.addEventListener('blur', run); return run;
    }

    /* ── tiny hearts, only ever around the thing you touched ── */
    const busy = () => document.body.classList.contains('doodle-drawing') || document.body.classList.contains('gm-playing');
    function hearts(el, n) {
        if (!el || calm() || busy() || document.hidden) return; const r = el.getBoundingClientRect(); if (!r.width || r.bottom < 0 || r.top > innerHeight) return;
        for (let i = 0; i < (n || 5); i++) {
            const s = h('span', { class: 'tiny-heart', 'aria-hidden': 'true', html: icon('heart-full') }), size = 8 + Math.random() * 7; s.style.cssText = `left:${r.left + r.width / 2 - size / 2}px;top:${r.top + r.height / 2 - size / 2}px;width:${size}px;height:${size}px`;
            document.body.append(s); const x = (Math.random() - .5) * 64, y = -26 - Math.random() * 40;
            s.animate([{ transform: 'scale(.2)', opacity: 0 }, { transform: `translate(${x * .4}px,${y * .4}px) scale(1.1)`, opacity: 1, offset: .3 }, { transform: `translate(${x}px,${y}px) rotate(${x / 2}deg) scale(.7)`, opacity: 0 }], { duration: 800 + Math.random() * 350, delay: i * 45, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'backwards' }).onfinish = () => s.remove();
        }
    }
    function pop(el) { if (!el || calm() || busy()) return; el.animate([{ transform: 'scale(.3)' }, { transform: 'scale(1.35)', offset: .45 }, { transform: 'scale(.92)', offset: .7 }, { transform: 'scale(1)' }], { duration: 480, easing: 'ease-out' }); hearts(el); }

    /* ── voices: where they are kept and how they are played ── */
    const V = d.voice, voiceSrc = (url, path) => (url ? { key: path || url, url: () => d.resolvePlayableAudioUrl(url, path), raw: { url, path } } : null);
    const storeVoice = d.storeVoice || (async (r) => {
        const path = `${crypto.randomUUID()}.${r.ext}`, up = await window.vaultEncryptBlobForUpload(r.blob, r.type), box = d.supabase.storage.from(d.voiceBucket), { error } = await box.upload(path, up.blob, { contentType: up.contentType });
        if (error) throw error; return { url: box.getPublicUrl(path).data.publicUrl, path };
    });

    /* ── reactions: one from each of you, each with its own voice if you like ── */
    const quickList = () => { try { const q = JSON.parse(localStorage.getItem('ourLittleUniverseChatQuickEmojis')); if (Array.isArray(q) && q.length === 5 && q.every((x) => typeof x === 'string' && x)) return q; } catch (e) { /* the usual five */ } return REACTIONS; };
    async function react(table, it, r, changed) {
        const old = get(it, me(), 'reaction') || null, was = { reaction: old, reaction_audio_url: get(it, me(), 'reaction_audio_url') || null, reaction_audio_path: get(it, me(), 'reaction_audio_path') || null }, next = old === r ? null : r;
        const patch = set(it, me(), next ? { reaction: next } : { reaction: null, reaction_audio_url: null, reaction_audio_path: null }); haptic(8); changed(next);
        if (await save(table, it, patch)) { if (!next) takenBack(table, it, was, changed); return true; }
        set(it, me(), was); changed(was.reaction, true); showToast('Your reaction was not saved. Check your connection.', { type: 'error', actionLabel: 'Try again', duration: 9000, onAction: () => react(table, it, r, changed) }); return false;
    }
    /* a reaction that was removed can be put back for a moment, with its voice */
    function takenBack(table, it, was, changed) {
        const who = me(); let back = false; setTimeout(() => { if (!back && was.reaction_audio_path && get(it, who, 'reaction_audio_path') !== was.reaction_audio_path) dropFile(was.reaction_audio_path); }, 7000);
        showToast('Reaction removed.', { actionLabel: 'Undo', duration: 5500, onAction: async () => { back = true; const now = { reaction: get(it, who, 'reaction') || null, reaction_audio_url: get(it, who, 'reaction_audio_url') || null, reaction_audio_path: get(it, who, 'reaction_audio_path') || null }, patch = set(it, who, was); changed(was.reaction, true); if (!await save(table, it, patch)) { set(it, who, now); changed(now.reaction, true); showToast('Your reaction could not be put back. Check your connection.', { type: 'error' }); } } });
    }
    function reactionChip(table, it, who, big, choose) {
        const r = get(it, who, 'reaction'); if (!r) return null; const mine = who === me(), v = () => voiceSrc(get(it, who, 'reaction_audio_url'), get(it, who, 'reaction_audio_path')), has = v();
        const chip = h('span', { class: `rx-chip rx-${who}${big ? ' is-big' : ''}`, 'data-who': who, title: mine ? (has ? 'Tap to hear it. Hold to record it again.' : 'Tap to change or remove it. Hold and speak to put your voice on it.') : `${LETTER(who)} reacted${has ? '. Tap to hear it.' : ''}`, 'aria-label': `${mine ? 'Your' : LETTER(who) + '\'s'} reaction ${r}${has ? ', with a voice' : ''}` }, h('b', { text: r }), h('i', { text: LETTER(who) }));
        if (mine) V.emoji(chip, { get: v, plain: choose ? () => quick(chip, { now: get(it, who, 'reaction'), choose }) : null, store: storeVoice, drop: dropFile, save: (x) => save(table, it, set(it, who, { reaction_audio_url: x ? x.url : null, reaction_audio_path: x ? x.path : null })) });
        else if (has) { chip.classList.add('v-ring', 'has-voice'); chip.dataset.vk = has.key; chip.tabIndex = 0; chip.setAttribute('role', 'button'); const go = (e) => { e.stopPropagation(); e.preventDefault(); V.toggle(has); }; chip.addEventListener('click', go); chip.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') go(e); }); }
        return chip;
    }
    function marks(table, it, big, choose) { const box = h('div', { class: 'rx-strip' }); [them(), me()].forEach((who) => { const c = reactionChip(table, it, who, big, choose); if (c) box.append(c); }); return box; }

    /* ── replies ── */
    const hasReply = (it, who) => !!(String(get(it, who, 'reply') || '').trim() || get(it, who, 'reply_audio_url'));
    const replies = (it) => [Number(it.author || 1) === 1 ? 2 : 1, Number(it.author || 1)].filter((w) => hasReply(it, w));
    /* the small count on the front of a card */
    function count(it, open) {
        const n = replies(it).length; if (!n) return null; const say = `${n === 1 ? '1 reply' : n + ' replies'}. Open to read`;
        return h('button', { type: 'button', class: 'card-count', title: say, 'aria-label': say, html: icon('reply'), onclick: (e) => { e.stopPropagation(); open(); } }, h('b', { text: n }));
    }
    /* every voice on a card plays right here, without opening it */
    function voices(it, caption) {
        const l = []; if (caption) l.push([caption, { who: 0, label: 'Play the voice caption' }]);
        for (const w of replies(it)) { const s = voiceSrc(get(it, w, 'reply_audio_url'), get(it, w, 'reply_audio_path')); if (s) l.push([s, { who: w, letter: LETTER(w), label: `Play the voice reply from ${LETTER(w)}` }]); }
        return l.length ? h('div', { class: 'card-voices' }, l.map(([v, o]) => V.chip(v, { ...o, solo: l.length === 1 }))) : null;
    }

    /* ── quick reactions: a small row of emojis beside whatever you held ── */
    const MORE = '❤️ 💕 💖 💗 💘 💋 😍 🥰 😘 😙 😚 🤗 🥹 😊 😁 😂 🤣 😆 😜 😇 😌 😏 😳 🫣 😮 😯 😢 😭 🥺 😤 😴 🤤 🤭 😎 🤩 🥳 👏 🙌 🙏 👌 ✌️ 🤞 🫶 💪 🔥 ✨ 🌟 🌈 🌸 🌹 🌻 🍫 ☕ 🍕 🎉 🎁'.split(' '); let quickOpen = null;
    function closeQuick() { if (quickOpen) quickOpen(); }
    function quick(anchor, { now, choose, x }) {
        closeQuick(); const bar = h('div', { class: 'qr', role: 'dialog', 'aria-label': 'React' }), five = quickList(), row = h('div', { class: 'qr-row' }), was = document.activeElement;
        const done = (r, from) => { const b = from && from.getBoundingClientRect(); shut(); choose(r, b); };
        const btn = (r, i) => h('button', { type: 'button', class: 'qr-e' + (now === r ? ' on' : ''), style: `--i:${i || 0}`, 'aria-label': (now === r ? 'Remove ' : 'React ') + r, 'aria-pressed': String(now === r), text: r, onclick: (e) => done(r, e.currentTarget) });
        (now && !five.includes(now) ? [now, ...five.slice(0, 5)] : five).forEach((r, i) => row.append(btn(r, i)));
        const own = h('input', { type: 'text', class: 'qr-own', maxlength: 16, placeholder: 'Or use your own keyboard', 'aria-label': 'Any emoji from your keyboard', oninput: () => { const v = Array.from(new Intl.Segmenter().segment(own.value.trim()))[0]; if (v && !/^[\w\s.,!?'"-]$/.test(v.segment)) done(v.segment, own); else if (v) own.value = ''; } });
        row.append(h('button', { type: 'button', class: 'qr-e qr-plus', style: '--i:6', 'aria-label': 'More emojis', html: icon('plus'), onclick: () => { bar.replaceChildren(h('div', { class: 'qr-grid' }, MORE.map((r) => btn(r))), own); bar.classList.add('is-more'); place(); } })); bar.append(row); if (now) { bar.classList.add('has-off'); bar.append(h('button', { type: 'button', class: 'qr-off', html: icon('close'), onclick: () => done(now) }, h('span', { text: 'Remove ' + now }))); } document.body.append(bar);
        const r = anchor.getBoundingClientRect(); function place() { const w = bar.offsetWidth, hh = bar.offsetHeight, mid = x == null ? r.left + r.width / 2 : x; let top = r.top - hh - 10; if (top < 10) top = Math.min(innerHeight - hh - 10, r.top + Math.min(60, r.height / 2)); bar.style.left = Math.max(8, Math.min(innerWidth - w - 8, mid - w / 2)) + 'px'; bar.style.top = Math.max(8, top) + 'px'; } place();
        const out = (e) => { if (!bar.contains(e.target)) { e.stopPropagation(); if (e.cancelable && e.type === 'click') e.preventDefault(); shut(); } }, key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); shut(); if (was && was.focus) was.focus({ preventScroll: true }); } }, resized = () => { if (own.isConnected && document.activeElement === own) place(); else shut(); };
        /* it belongs to its card: once the page (or a list the card is in) scrolls, it goes */
        const spots = []; for (let n = anchor; n; n = n.parentElement) if (n.scrollHeight > n.clientHeight) spots.push([n, n.scrollTop]);
        const away = (e) => { if (!bar.contains(e.target) && document.activeElement !== own && (!anchor.isConnected || spots.some(([n, y]) => Math.abs(n.scrollTop - y) > 6))) shut(); };
        function shut() { if (quickOpen !== shut) return; quickOpen = null; document.removeEventListener('pointerdown', out, true); document.removeEventListener('keydown', key, true); removeEventListener('scroll', away, true); removeEventListener('resize', resized); bar.classList.add('leaving'); setTimeout(() => bar.remove(), 160); }
        quickOpen = shut; setTimeout(() => { if (quickOpen !== shut) return; document.addEventListener('pointerdown', out, true); addEventListener('resize', resized); }, 30); addEventListener('scroll', away, true); document.addEventListener('keydown', key, true); if (!matchMedia('(pointer: coarse)').matches) row.querySelector('button').focus({ preventScroll: true });
    }
    /* the emoji you chose flies to where it will live */
    function fly(r, from, to) {
        if (!to) return; if (calm() || !from) { pop(to); return; } const b = to.getBoundingClientRect(), s = h('span', { class: 'rx-fly', 'aria-hidden': 'true', text: r }); s.style.cssText = `left:${from.left + from.width / 2}px;top:${from.top + from.height / 2}px`; document.body.append(s); to.style.opacity = 0;
        const dx = b.left + b.width / 2 - from.left - from.width / 2, dy = b.top + b.height / 2 - from.top - from.height / 2;
        s.animate([{ transform: 'translate(-50%,-50%) scale(1)' }, { transform: `translate(calc(-50% + ${dx * .5}px),calc(-50% + ${dy * .5 - 34}px)) scale(1.7)`, offset: .5 }, { transform: `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.75)` }], { duration: 430, easing: 'cubic-bezier(.4,.1,.3,1)' }).finished.catch(() => {}).then(() => { s.remove(); to.style.opacity = ''; pop(to); });
    }
    /* hold a card (or right-click it) for quick reactions; a plain tap opens it */
    function holdable(face, { open, react: onReact, now, can }) {
        let t = 0, x = 0, y = 0, held = false; const skip = (e) => e.target.closest('button, a, input, textarea, .can-hold, .rx-chip, .scratch-layer, .locked-layer, .gift, .secure-locked-layer');
        const go = (px) => { held = true; face.classList.remove('is-held'); haptic(14); quick(face, { now: now(), x: px, choose: onReact }); }, off = () => { clearTimeout(t); face.classList.remove('is-held'); };
        face.addEventListener('pointerdown', (e) => { held = false; if (e.button || skip(e) || (can && !can())) return; x = e.clientX; y = e.clientY; face.classList.add('is-held'); clearTimeout(t); t = setTimeout(() => go(x), 420); });
        face.addEventListener('pointermove', (e) => { if (Math.hypot(e.clientX - x, e.clientY - y) > 9) off(); }); ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => face.addEventListener(n, off));
        face.addEventListener('contextmenu', (e) => { if (skip(e) || (can && !can())) return; e.preventDefault(); if (!held) { off(); go(e.clientX); held = false; } });
        face.addEventListener('click', (e) => { if (held) { held = false; e.preventDefault(); e.stopPropagation(); return; } if (skip(e)) return; if (!can || can()) open(); });
        face.addEventListener('keydown', (e) => { if (e.target !== face || (can && !can())) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } else if (e.key === 'r' || e.key === 'R') { e.preventDefault(); onReactKey(); } }); const onReactKey = () => quick(face, { now: now(), choose: onReact });
        face.draggable = false; face.querySelectorAll('img').forEach((i) => { i.draggable = false; });
    }
    /* reacting on the wall itself: the emoji flies onto the card's edge */
    const reactOn = (table, it, draw, slot) => (r, from) => react(table, it, r, (now) => { draw(); if (now) fly(now, from, slot.querySelector(`.rx-chip[data-who="${me()}"]`)); });

    /* ── a polaroid on a wall: the memory wall and Just Us both hang these ──
       o: { media, layers, can(), waiting, caption(), voice(), date, fav: { get, set }, label(), open(write) } */
    /* every print keeps its own colour of tape, on the wall and opened. With no
       caption the date stands in its place, in the looks from css/polaroids.css */
    const tapeOf = (it) => { let n = 7; for (const c of String(it.id)) n = (n * 31 + c.charCodeAt(0)) % 9973; return n % 4; }, tape = (it) => h('span', { class: 'oc-tape tape-' + tapeOf(it), 'aria-hidden': 'true' });
    function polaroid(table, it, o) {
        const fav = h('button', { type: 'button', class: 'fav-heart' }), frame = h('div', { class: 'photo-frame' }, o.media, o.layers), slot = h('div', { class: 'rx-slot' }), cap = h('div', { class: 'cap-preview' }), vox = h('div', { class: 'card-vox' }), foot = h('div', { class: 'card-foot' });
        const card = h('div', { class: 'polaroid', tabindex: 0, role: 'button' }, h('div', { class: 'face front' }, fav, frame, slot, cap, vox, foot)), el = h('div', { class: 'polaroid-wrap tape-' + tapeOf(it), 'data-id': it.id }, h('div', { class: 'pin' }), card); el.style.setProperty('--tilt', tilt(it.id, 3).toFixed(1) + 'deg'); el.style.setProperty('--tr', (tilt(it.id, 5) || -2).toFixed(1) + 'deg');
        const choose = reactOn(table, it, () => draw(), slot);
        function draw() {
            const can = o.can(), on = !!o.fav.get(it); fav.innerHTML = icon(on ? 'heart-full' : 'heart'); fav.classList.toggle('active', on); fav.setAttribute('aria-pressed', String(on)); fav.setAttribute('aria-label', 'Favorite'); card.setAttribute('aria-label', o.label());
            slot.replaceChildren(can ? marks(table, it, false, choose) : ''); const said = can ? o.caption() : o.waiting, say1 = said || o.date; cap.replaceChildren(say1 ? h('span', { text: say1 }) : ''); cap.classList.toggle('is-none', !say1); cap.classList.toggle('is-date', !said); const v = can && voices(it, o.voice()); vox.replaceChildren(v || '');
            foot.replaceChildren(...[h('span', { class: 'card-date', text: o.date }), can ? count(it, () => o.open(false)) : null].filter(Boolean));
        }
        fav.addEventListener('click', async (e) => { e.stopPropagation(); const on = !o.fav.get(it), p = o.fav.set(it, on); if (on) { hearts(fav); haptic(10); } draw(); if (!await p) draw(); });
        const media = frame.querySelector('img, video'); if (media) { const ok = () => { media.classList.add('loaded'); frame.classList.add('loaded'); if (o.loaded) o.loaded(el, frame); }; if (media.tagName === 'VIDEO' ? media.readyState >= 1 : media.complete && media.naturalWidth) ok(); else media.addEventListener(media.tagName === 'VIDEO' ? 'loadedmetadata' : 'load', ok, { once: true }); }
        holdable(card, { open: () => o.open(false), can: o.can, now: () => get(it, me(), 'reaction'), react: choose }); draw(); return { el, card, frame, draw };
    }

    /* ── the papers a love note or a doodle can be on, changed whenever you like ── */
    const PAPERS = [['cream', 'Cream'], ['blush', 'Blush'], ['sage', 'Sage'], ['sky', 'Sky'], ['honey', 'Honey'], ['lined', 'Lined'], ['grid', 'Squared'], ['floral', 'Petals'], ['kraft', 'Kraft']];
    const paperOf = (it) => (PAPERS.some((p) => p[0] === it.paper) ? it.paper : 'cream');
    function wear(el, k) { if (!el) return; PAPERS.forEach(([p]) => el.classList.toggle('pp-' + p, p === k)); }
    /* a row of papers to pick from; `pick` is told the one you chose */
    function paperRow(row, pick, now) {
        const show = (k) => row.querySelectorAll('button').forEach((b) => { const on = b.dataset.paper === k; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
        row.replaceChildren(...PAPERS.map(([k, name]) => h('button', { type: 'button', class: `paper-pick paper pp-${k}`, 'data-paper': k, 'aria-label': name + ' paper', title: name, onclick: (e) => { e.stopPropagation(); show(k); pick(k); } }))); show(now || 'cream'); return show;
    }
    function papers(table, changed) {
        let line = Promise.resolve();
        return { get: paperOf, set(it, k) { const was = paperOf(it); if (k === was) return line; it.paper = k; changed(it); haptic(6); line = line.then(async () => { if (await save(table, it, { paper: k })) return; if (it.paper === k) it.paper = was; changed(it); showToast('The new paper was not saved. Check your connection.', { type: 'error' }); }); return line; } };
    }

    function badge(cls, who) { return h('span', { class: `${cls} author-${who}${d.hasSignature(who) ? ' has-sig' : ''}`, 'aria-label': 'By ' + LETTER(who), title: 'By ' + LETTER(who), html: d.sigAvatarHTML(who, 26) || LETTER(who) }); }

    /* ── keeps a grid in order without ever rebuilding the cards in it ── */
    function arrange(grid, els) { els.forEach((el, i) => { if (grid.children[i] !== el) grid.insertBefore(el, grid.children[i] || null); }); while (grid.children.length > els.length) grid.lastElementChild.remove(); }
    const shuffled = (l) => { const a = l.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

    /* a date and a hint for something that opens later */
    function schedule({ toggle, field, date, hint }) {
        const min = () => { const x = new Date(); x.setDate(x.getDate() + 1); return dayKey(x); };
        const show = () => { field.classList.toggle('hidden', !toggle.checked); date.min = min(); if (toggle.checked && (!date.value || date.value < min())) date.value = min(); };
        toggle.addEventListener('change', show);
        return { get: () => (toggle.checked && date.value ? { date: date.value, hint: hint.value.trim() || null } : { date: null, hint: null }), set: (v) => { toggle.checked = !!(v && v.date); date.value = (v && v.date) || ''; hint.value = (v && v.hint) || ''; show(); }, soon: () => toggle.checked && date.value && date.value < min(), show };
    }

    return { h, calm, vaultReady, dayKey, isLocked, fmtDate, wallDate, opensOn, tilt, LETTER, get, set, me, them, lockText, openRow, save, saveOrSay, autosave, hearts, pop, react, marks, hasReply, replies, count, voices, voiceSrc, storeVoice, quick, closeQuick, fly, holdable, reactOn, polaroid, tape, PAPERS, paperOf, wear, paperRow, papers, badge, arrange, shuffled, schedule, dropFile };
};
