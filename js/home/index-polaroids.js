/* ─── The memory wall's polaroids ───
   The front shows the picture, its voices and its reactions; a tap opens
   it (index-open-card.js), and holding it gives quick reactions. */
window.createOluPolaroids = function createOluPolaroids(d) {
    'use strict';
    const C = d.cards, { h, LETTER } = C, { icon, showToast, haptic, supabase } = d, TABLE = 'memories', NONE = 'a moment worth keeping ✨';
    const cards = new Map(), hiddenYet = (p) => (p.surprise && !p.revealed) || d.isPhotoLocked(p), can = (p) => !hiddenYet(p);

    const fav = { get: (p) => !!p.favorite, set: async (p, on) => { p.favorite = on; const ok = await C.save(TABLE, p, { is_favorite: on }); if (!ok) { p.favorite = !on; showToast('That favorite was not saved. Check your connection.', { type: 'error' }); } changed(p); if (ok && d.onlyFavorites()) d.render(); return ok; } };
    const voice = {
        get: (p) => (p.voiceUrl ? { url: p.voiceUrl, path: p.voicePath } : null), put: (p, v) => { p.voiceUrl = v ? v.url : null; p.voicePath = v ? v.path : null; },
        set: (p, v) => { voice.put(p, v); return C.save(TABLE, p, { voice_url: p.voiceUrl, voice_path: p.voicePath }); }
    };
    const sticker = {
        get: (p) => p.mood || '', voice: (p) => C.voiceSrc(p.moodAudioUrl, p.moodAudioPath),
        save: (p, v) => { p.moodAudioUrl = v ? v.url : null; p.moodAudioPath = v ? v.path : null; return C.save(TABLE, p, { mood_audio_url: p.moodAudioUrl, mood_audio_path: p.moodAudioPath }); }
    };
    async function setMood(p, m) {
        const was = [p.mood, p.moodAudioUrl, p.moodAudioPath]; p.mood = p.mood === m ? null : m; if (!p.mood) p.moodAudioUrl = p.moodAudioPath = null; haptic(8); changed(p); const patch = p.mood ? { mood: p.mood } : { mood: null, mood_audio_url: null, mood_audio_path: null };
        if (await C.save(TABLE, p, patch)) { if (!p.mood) C.dropFile(was[2]); return; } [p.mood, p.moodAudioUrl, p.moodAudioPath] = was; changed(p); showToast('That sticker was not saved. Check your connection.', { type: 'error' });
    }
    function changed(p) { const c = cards.get(String(p.id)); if (c) c.draw(); }

    function build(p, index, animate) {
        const locked = d.isPhotoLocked(p), scratch = p.surprise && !p.revealed, layers = []; if (scratch) layers.push(h('canvas', { class: 'scratch-layer', 'aria-label': 'Scratch to reveal the surprise' }), h('div', { class: 'scratch-hint' }, h('span', { class: 'scratch-hint-emoji', text: '🎁' }), h('span', { text: p.hintText || 'scratch to reveal' })));
        if (locked) layers.push(h('div', { class: 'locked-layer' }, h('button', { type: 'button', class: 'locked-remove-btn', 'aria-label': 'Remove this scheduled memory', html: icon('close'), onclick: (e) => { e.stopPropagation(); remove(p, 'Scheduled memory removed.'); } }), h('span', { class: 'locked-icon', html: icon('lock') }), h('span', { class: 'locked-text', text: 'unlocks ' + d.formatUnlockLabel(p.unlockDate) }), p.hintText ? h('span', { class: 'locked-hint', text: p.hintText }) : null));
        const c = C.polaroid(TABLE, p, { media: h('img', { src: p.src, alt: 'A memory', loading: 'lazy', decoding: 'async' }), layers, can: () => can(p), waiting: d.isPhotoLocked(p) ? 'something is waiting for its day...' : 'a surprise is waiting...', caption: () => p.caption || '', voice: () => C.voiceSrc(p.voiceUrl, p.voicePath), date: p.date || '', fav, sticker,
            label: () => (d.isPhotoLocked(p) ? 'Scheduled to unlock later' : hiddenYet(p) ? 'Scratch to reveal the surprise' : `Open the memory: ${p.caption || 'a photo'}`), open: (write) => open(p, write), loaded: (el) => { if (p.surprise && !p.revealed) requestAnimationFrame(() => requestAnimationFrame(() => d.initScratchCard(el, p))); } });
        c.el.addEventListener('surprise-revealed', () => setTimeout(() => changed(p), 520)); cards.set(String(p.id), c);
        if (animate) { const pin = c.el.querySelector('.pin'), wait = Math.min(index * .05, .5) + 's'; c.el.classList.add('card-enter'); pin.classList.add('pin-enter'); c.el.style.animationDelay = pin.style.animationDelay = wait; }
        const seen = 'seen_by_' + LETTER(C.me()).toLowerCase(); d.wireNewItemCloud(c.card, p, { seenField: seen, mode: 'visibility', onMarkSeen: () => { p[seen] = true; if (supabase) supabase.from(TABLE).update({ [seen]: true }).eq('id', p.id).then(() => {}); d.markScopeSeen('memories'); } }); return c.el;
    }

    /* ── taking one down, with time to change your mind ── */
    function remove(p, said) {
        const photos = d.photos(), at = photos.findIndex((x) => x.id === p.id); if (at < 0) return; photos.splice(at, 1); leaving.add(p.id); d.render(); const t = setTimeout(async () => { await d.removePhoto(p); leaving.delete(p.id); }, 5000);
        showToast(said || 'Memory removed.', { actionLabel: 'Undo', duration: 5000, onAction: () => { clearTimeout(t); leaving.delete(p.id); const now = d.photos(); if (!now.some((x) => x.id === p.id)) now.splice(Math.min(at, now.length), 0, p); d.render(); } });
    }
    const leaving = new Set();

    /* ── how a polaroid looks and works once it is opened ── */
    const spec = {
        table: TABLE, kit: C, name: 'Memory', fav, voice, list: () => d.list().filter(can), changed, shown: () => d.markScopeSeen('memories'),
        el: (p) => { const c = cards.get(String(p.id)); return c && c.el.isConnected ? c.el : null; }, face: (el) => el.querySelector('.face'),
        front: (p) => h('div', { class: 'oc-polaroid' }, h('img', { src: p.src, alt: p.caption || 'A memory' }), h('p', { class: 'oc-strip', text: p.date || C.fmtDate(p.created_at) })), print: () => h('span', { class: 'oc-tape', 'aria-hidden': 'true' }),
        back: (p) => ({ lines: [p.caption === NONE ? '' : p.caption, p.date || C.fmtDate(p.created_at)], sign: Number(p.author || 1) }), about: (p) => `Pinned by ${LETTER(p.author || 1)}, ${p.date || C.fmtDate(p.created_at)}`,
        caption: { max: 120, get: (p) => p.caption, save: (p, v) => { p.caption = v || NONE; return C.save(TABLE, p, { caption: p.caption }); } }, full: (p) => d.open.full(p.src), tools: (p) => [{ icon: 'expand', label: 'Full size', fn: () => d.open.full(p.src) }],
        more: (p) => [{ el: (shut) => moods(p, shut) }, { icon: 'download', label: 'Save as a polaroid', fn: () => d.download(p).catch((e) => { console.error('Could not create downloadable card:', e); showToast('Could not create that download.', { type: 'error' }); }) }, { icon: 'bin', label: 'Take it down', danger: true, fn: () => { d.open.away(); remove(p); } }]
    };
    function moods(p, shut) {
        const own = p.mood && !d.moods.includes(p.mood), pick = (m) => { shut(); setMood(p, m); }, b = (m) => h('button', { type: 'button', class: 'oc-mood' + (p.mood === m ? ' on' : ''), 'aria-label': `${p.mood === m ? 'Take off' : 'Add'} the sticker ${m}`, 'aria-pressed': String(p.mood === m), text: m, onclick: () => pick(m) });
        return h('div', { class: 'oc-moods', role: 'group', 'aria-label': 'Sticker on the photo' }, h('span', { text: 'Sticker on the photo' }), h('div', {}, d.moods.map(b), own ? b(p.mood) : null, h('button', { type: 'button', class: 'oc-mood', 'aria-label': 'Another sticker', html: icon('plus'), onclick: (e) => { const at = e.currentTarget.closest('.oc-page').querySelector('.oc-tools'); shut(); C.quick(at, { now: p.mood, choose: (m) => setMood(p, m) }); } })));
    }
    const open = (p, write) => { if (can(p)) d.open.show(spec, p, { write }); };
    return { build, open, leaving: (id) => leaving.has(id), clear: () => cards.clear() };
};
