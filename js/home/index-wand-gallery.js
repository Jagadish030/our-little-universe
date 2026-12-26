/* ─── Our creations: what you kept from the Magic Wand ───
   The same polaroids and the same opened card as the memory wall, so
   both of you can caption, reply, react and speak on every one. */
window.createOluWandGallery = function createOluWandGallery(d) {
    'use strict';
    const { grid, count, cards: C, icon, showToast, haptic, supabase } = d, { h, LETTER } = C, TABLE = 'magic_wand_creations', BUCKET = 'magic-wand';
    const walls = new Map(), leaving = new Set(); let list = [], turn = 0;
    const isVideo = (c) => c.kind === 'video', mine = (c) => Number(c.author) === C.me(), ext = (c) => (/\.(\w+)$/.exec(c.media_path || '') || [])[1] || (isVideo(c) ? 'webm' : 'png');
    const mime = (c) => (isVideo(c) ? (ext(c) === 'mp4' ? 'video/mp4' : 'video/webm') : ext(c) === 'jpg' ? 'image/jpeg' : 'image/png');

    async function source(c) {
        if (!c.media_path) return c.media_url;
        const out = await d.resolve(c.media_path, async () => {
            const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(c.media_path, d.ttl); if (error || !data || !data.signedUrl) return null;
            if (C.vaultReady()) try { return await window.decryptToObjectUrl(data.signedUrl, mime(c)); } catch (e) { /* kept before encryption: the link itself works */ } return data.signedUrl;
        }).catch(() => null); return out || c.media_url;
    }

    /* ── the wall ── */
    const fav = { get: (c) => !!c.pinned, set: async (c, on) => { c.pinned = on; const ok = await C.save(TABLE, c, { pinned: on }); if (!ok) { c.pinned = !on; showToast('That favorite was not saved. Check your connection.', { type: 'error' }); } changed(c); return ok; } };
    const voice = {
        can: mine, get: (c) => (c.voice_url ? { url: c.voice_url, path: c.voice_path } : null), put: (c, v) => { c.voice_url = v ? v.url : null; c.voice_path = v ? v.path : null; },
        set: (c, v) => { voice.put(c, v); return C.save(TABLE, c, { voice_url: c.voice_url, voice_path: c.voice_path }); }
    };
    function build(c) {
        const media = isVideo(c) ? h('video', { src: c.src, muted: true, playsinline: true, loop: true, preload: 'metadata' }) : h('img', { src: c.src, alt: 'A Magic Wand creation', loading: 'lazy', decoding: 'async' }); if (isVideo(c)) media.muted = true;
        const w = C.polaroid(TABLE, c, { media, layers: isVideo(c) ? [h('span', { class: 'mwg-play', 'aria-hidden': 'true', html: icon('play') })] : [], can: () => true, waiting: '', caption: () => c.caption || '', voice: () => C.voiceSrc(c.voice_url, c.voice_path), date: C.wallDate(c.created_at), fav, label: () => `Open: ${c.caption || (isVideo(c) ? 'a video' : 'a photo')}`, open: (write) => open(c, write) });
        if (isVideo(c)) { w.card.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !C.calm()) media.play().catch(() => {}); }); w.card.addEventListener('pointerleave', () => media.pause()); }
        walls.set(String(c.id), w); return w.el;
    }
    function changed(c) { const w = walls.get(String(c.id)); if (w) w.draw(); }
    const say = (...kids) => { walls.clear(); grid.replaceChildren(h('div', { class: 'mwg-say' }, ...kids)); };
    function draw() {
        const l = list.filter((c) => !leaving.has(c.id)); count.textContent = l.length ? `${l.length} kept` : ''; if (!l.length) { say(h('p', { text: 'Nothing kept yet.' }), h('p', { class: 'mwg-small', text: 'Draw something, then tap Photo or Video to keep it here.' })); return; }
        C.arrange(grid, l.map((c) => { const w = walls.get(String(c.id)); return w ? w.el : build(c); }));
    }
    async function load() {
        const n = ++turn; if (!supabase) return; if (!list.length) say(h('span', { class: 'spinner' }), h('p', { text: 'Opening your creations' }));
        try {
            const { data, error } = await supabase.from(TABLE).select('*').order('created_at', { ascending: false }); if (error) throw error;
            const old = new Map(list.map((c) => [c.id, c])), rows = await d.each(data || [], 6, async (r) => { try { await C.openRow(r); r.src = await source(r); const o = old.get(r.id); if (o && o.src === r.src) return Object.assign(o, r); walls.delete(String(r.id)); return r; } catch (e) { console.error('Could not open a creation', r && r.id, e); return null; } });
            if (n !== turn) return; list = rows.filter(Boolean); draw(); list.forEach(changed);
        } catch (e) { console.error('Could not load the creations', e); if (n !== turn) return; if (list.length) { showToast('Your creations could not be refreshed. Check your connection.', { type: 'error' }); return; } say(h('p', { text: 'Your creations could not be opened.' }), h('p', { class: 'mwg-small', text: 'Check your connection.' }), h('button', { type: 'button', class: 'add-btn', text: 'Try again', onclick: load })); }
    }

    /* ── keeping a new one: true only when it is really stored ── */
    async function keep({ kind, blob, caption }) {
        const e = kind === 'photo' ? 'jpg' : /mp4/.test(blob.type) ? 'mp4' : 'webm', path = `${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${e}`, box = supabase.storage.from(BUCKET), up = await window.vaultEncryptBlobForUpload(blob, kind === 'photo' ? 'image/jpeg' : 'video/' + e), put = await box.upload(path, up.blob, { contentType: up.contentType }); if (put.error) throw put.error;
        const { data, error } = await supabase.from(TABLE).insert({ author: C.me(), kind, media_url: box.getPublicUrl(path).data.publicUrl, media_path: path, caption: caption ? (C.vaultReady() ? await window.vaultEncryptText(caption) : caption) : null }).select().single();
        if (error) { box.remove([path]).then(() => {}, () => {}); throw error; } return data.id;
    }

    /* ── taking one down, with time to change your mind ── */
    function remove(c) {
        leaving.add(c.id); draw(); const t = setTimeout(async () => {
            try { const { error } = await supabase.from(TABLE).delete().eq('id', c.id); if (error) throw error; list = list.filter((x) => x !== c); walls.delete(String(c.id)); leaving.delete(c.id); if (c.media_path) supabase.storage.from(BUCKET).remove([c.media_path]).then(() => {}, () => {}); ['voice_path', 'reply_audio_path', 'reaction_audio_path', 'author_reply_audio_path', 'author_reaction_audio_path'].forEach((k) => C.dropFile(c[k])); }
            catch (e) { console.error('Could not remove a creation', e); leaving.delete(c.id); draw(); showToast('That could not be removed, so it is back.', { type: 'error' }); }
        }, 6000); showToast('Creation removed.', { actionLabel: 'Undo', duration: 5600, onAction: () => { clearTimeout(t); leaving.delete(c.id); draw(); } });
    }
    async function toPhone(c) {
        try { const res = await fetch(c.src); if (!res.ok) throw new Error(res.status); const url = URL.createObjectURL(await res.blob()), a = h('a', { href: url, download: `magic-wand-${c.id}.${ext(c)}` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); }
        catch (e) { console.error(e); showToast('That could not be saved to your phone. Check your connection.', { type: 'error' }); }
    }

    const spec = {
        table: TABLE, kit: C, name: 'Creation', fav, voice, list: () => list.filter((c) => !leaving.has(c.id)), changed,
        el: (c) => { const w = walls.get(String(c.id)); return w && w.el.isConnected ? w.el : null; }, face: (el) => el.querySelector('.face'),
        front: (c) => { const v = isVideo(c) ? h('video', { src: c.src, controls: true, autoplay: !C.calm(), playsinline: true, loop: true, muted: true }) : h('img', { src: c.src, alt: c.caption || 'A Magic Wand creation' }); if (isVideo(c)) v.muted = true; return h('div', { class: 'oc-polaroid' }, v, h('p', { class: 'oc-strip', text: C.fmtDate(c.created_at) })); }, print: () => h('span', { class: 'oc-tape', 'aria-hidden': 'true' }),
        back: (c) => ({ lines: [c.caption, 'Made with the Magic Wand, ' + C.fmtDate(c.created_at)], sign: Number(c.author || 1) }), about: (c) => `Made by ${LETTER(c.author || 1)}, ${C.fmtDate(c.created_at)}`,
        caption: { max: 200, can: mine, get: (c) => c.caption, save: (c, v) => { c.caption = v || null; return C.save(TABLE, c, { caption: c.caption }); } }, full: (c) => d.open.full(c.src, isVideo(c)), tools: (c) => [{ icon: 'expand', label: 'Full size', fn: () => d.open.full(c.src, isVideo(c)) }],
        more: (c) => [{ icon: 'download', label: 'Save to this phone', fn: () => toPhone(c) }, { icon: 'bin', label: 'Remove it', danger: true, fn: () => { d.open.away(); remove(c); } }]
    };
    const open = (c, write) => { haptic(8); d.open.show(spec, c, { write }); };
    return { load, keep, openId: async (id) => { await load(); const c = list.find((x) => x.id === id); if (c) open(c); } };
};
