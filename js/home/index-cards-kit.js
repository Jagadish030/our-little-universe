/* ─── What love notes and doodles have in common ───
   Both of you can react and reply on every card. The older columns
   (reply, reaction, ...) belong to the person who received it; the
   author_ columns belong to the person who made it. Each of you only
   ever changes your own. */
window.createOluCards = function createOluCards(d) {
    'use strict';
    const { icon, showToast, haptic } = d;
    const REACTIONS = ['😂', '💕', '😙', '😢'];
    const TEXT_KEYS = ['message', 'caption', 'reply', 'reaction', 'unlock_hint', 'author_reply', 'author_reaction'];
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
        try {
            const { error } = await d.supabase.from(table).update(await lockText(patch)).eq('id', it.id);
            if (error) throw error; return true;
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

    /* ── what the front of a card shows about the two of you ── */
    let playing = null;
    async function playOnce(chip, url, path) {
        if (playing) { const same = playing.chip === chip; playing.audio.pause(); playing.chip.classList.remove('sticker-playing'); playing = null; if (same) return; }
        const audio = new Audio(await d.resolvePlayableAudioUrl(url, path)), stop = () => { chip.classList.remove('sticker-playing'); if (playing && playing.audio === audio) playing = null; };
        audio.onended = stop; audio.onerror = stop; playing = { chip, audio }; chip.classList.add('sticker-playing'); audio.play().catch(stop);
    }
    function reactionChip(table, it, who) {
        const r = get(it, who, 'reaction'); if (!r) return null; const mine = who === me(), url = get(it, who, 'reaction_audio_url');
        const chip = h('span', { class: `rx-chip rx-${who}${url ? ' has-voice-sticker' : ''}`, 'data-who': who, title: mine ? 'Your reaction. Hold to add a short sound to it.' : `${LETTER(who)} reacted${url ? '. Tap to hear it.' : ''}` }, h('b', { text: r }), h('i', { text: LETTER(who) }));
        if (mine) d.wireReactionVoiceSticker(chip, {
            getUrl: () => get(it, who, 'reaction_audio_url'), getPath: () => get(it, who, 'reaction_audio_path'),
            onSaved: async (v) => { const old = get(it, who, 'reaction_audio_path'), patch = set(it, who, { reaction_audio_url: v ? v.url : null, reaction_audio_path: v ? v.path : null }); if (await saveOrSay(table, it, patch, 'Your voice sticker') && old && old !== (v && v.path)) dropFile(old); }
        });
        else chip.addEventListener('click', (e) => { if (!url) return; e.stopPropagation(); playOnce(chip, url, get(it, who, 'reaction_audio_path')); });
        return chip;
    }
    const hasReply = (it, who) => !!(String(get(it, who, 'reply') || '').trim() || get(it, who, 'reply_audio_url'));
    /* a strip with the reactions of both and a sign that someone wrote back */
    function strip(table, it, openReplies) {
        const box = h('div', { class: 'rx-strip' }), order = [them(), me()];
        order.forEach((who) => { const c = reactionChip(table, it, who); if (c) box.append(c); });
        const who = order.find((w) => hasReply(it, w));
        if (who) box.append(h('button', { type: 'button', class: `rx-reply rx-${who}`, title: `${LETTER(who)} wrote back`, 'aria-label': `Read the reply from ${LETTER(who)}`, onclick: (e) => { e.stopPropagation(); openReplies(); } }, h('span', { html: icon('reply') }), h('i', { text: LETTER(who) })));
        return box;
    }
    function voiceBtn(url, path, label) {
        const b = h('button', { type: 'button', class: 'caption-voice-play', 'aria-label': label, title: label, html: d.captionPlayIcon }); b.dataset.src = url; if (path) b.dataset.path = path; d.wireCaptionPlayButton(b); return b;
    }

    /* ── the back of a card ── */
    function picker(table, it, cls, changed) {
        const now = () => get(it, me(), 'reaction') || null, box = h('div', { class: cls });
        const choose = async (r) => {
            const old = now(), oldAudio = get(it, me(), 'reaction_audio_path'), next = old === r ? null : r, values = { reaction: next }; if (!next) Object.assign(values, { reaction_audio_url: null, reaction_audio_path: null });
            const patch = set(it, me(), values); haptic(8); sync(); changed(next); if (await saveOrSay(table, it, patch, 'Your reaction') && !next) dropFile(oldAudio);
        };
        REACTIONS.forEach((r) => box.append(h('button', { type: 'button', 'data-reaction': r, 'aria-label': 'React ' + r, text: r, onclick: (e) => { e.stopPropagation(); choose(r); } })));
        const plus = h('span', { class: 'reaction-plus-btn', 'aria-hidden': 'true' }), input = h('input', { type: 'text', class: 'reaction-plus-input', maxlength: 8, 'aria-label': 'Pick your own emoji', title: 'Tap, then use your emoji keyboard. On a computer press Win + . or Control + Command + Space.', onclick: (e) => e.stopPropagation(), oninput: () => { const v = input.value.trim(); input.value = ''; input.blur(); if (v) choose(v); } });
        const wrap = h('span', { class: 'reaction-plus-wrap' }, plus, input); box.append(wrap);
        function sync() { const r = now(), own = !!r && !REACTIONS.includes(r); box.querySelectorAll('[data-reaction]').forEach((b) => { b.classList.toggle('active', b.dataset.reaction === r); b.setAttribute('aria-pressed', String(b.dataset.reaction === r)); }); plus.textContent = own ? r : '+'; wrap.classList.toggle('active', own); }
        sync(); return { el: box, sync };
    }
    function replyBox(table, it, cls, changed) {
        const el = h('textarea', { class: cls, maxlength: 600, placeholder: 'Write a reply...', 'aria-label': 'Your reply', onclick: (e) => e.stopPropagation() }); el.value = get(it, me(), 'reply') || '';
        autosave(el, async (v) => { const patch = set(it, me(), { reply: v }); changed(); return save(table, it, patch); }, 'Your reply');
        return { el, sync() { if (document.activeElement !== el && !el.classList.contains('not-saved')) el.value = get(it, me(), 'reply') || ''; } };
    }
    /* what the other person wrote or said back */
    function theirReply(it) {
        const box = h('div', { class: 'their-reply' }); let was = null;
        function sync() {
            const text = String(get(it, them(), 'reply') || '').trim(), url = get(it, them(), 'reply_audio_url'), key = text + '|' + (url || ''); if (key === was) return; was = key;
            box.textContent = ''; box.classList.toggle('hidden', !text && !url); if (!text && !url) return;
            box.append(h('i', { class: 'who who-' + them(), text: LETTER(them()) }), h('div', null, text ? h('p', { text }) : null)); if (url) box.lastChild.append(d.buildVoicePlayer(url, 'reply', get(it, them(), 'reply_audio_path')));
        }
        sync(); return { el: box, sync };
    }
    function voiceReply(table, it, cls, changed) {
        const mic = h('button', { type: 'button', class: 'mini-mic-btn', 'aria-label': 'Record a voice reply' }), box = h('div', { class: 'voice-attachment hidden ' + cls }); let shown = null;
        const put = (v) => { const patch = set(it, me(), { reply_audio_url: v ? v.url : null, reply_audio_path: v ? v.path : null }); changed(); return saveOrSay(table, it, patch, 'Your voice reply'); };
        function sync() {
            const url = get(it, me(), 'reply_audio_url') || null; if (url === shown) return; shown = url; const path = get(it, me(), 'reply_audio_path');
            d.renderVoiceAttachment(box, url ? { url, path } : null, (v) => {
                shown = null; d.removeVoiceWithUndo(box, v, { label: 'Voice reply removed.', onConfirmRemove: async () => { if (await put(null)) dropFile(v.path); else sync(); }, onRestore: () => sync() });
            });
        }
        d.createMiniVoiceRecorder({ button: mic, onSaved: async (v) => { const old = get(it, me(), 'reply_audio_path'); if (await put(v)) { if (old && old !== v.path) dropFile(old); showToast('Voice reply saved.'); haptic(12); } sync(); } });
        sync(); return { mic, box, sync };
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

    return { h, calm, vaultReady, dayKey, isLocked, fmtDate, opensOn, tilt, LETTER, get, set, me, them, lockText, openRow, save, saveOrSay, autosave, hearts, pop, strip, hasReply, voiceBtn, picker, replyBox, theirReply, voiceReply, badge, arrange, shuffled, schedule, dropFile };
};
