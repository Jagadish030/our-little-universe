/* ─── Love notes ───
   Written on paper you choose, sealed in an envelope and pinned to the wall.
   A note from the other person stays sealed until it is opened. */
window.createOluNotes = function createOluNotes(d) {
    'use strict';
    const C = d.cards, L = window.OluLetters, Drafts = window.OluBoard.Drafts, { h, me, them, LETTER } = C, { icon, showToast, haptic, supabase } = d;
    const TABLE = 'love_notes', MAX = 1500, $ = (id) => document.getElementById(id);
    const PAPERS = [['cream', 'Cream'], ['blush', 'Blush'], ['sage', 'Sage'], ['sky', 'Sky'], ['honey', 'Honey'], ['lined', 'Lined'], ['grid', 'Squared'], ['floral', 'Petals'], ['kraft', 'Kraft']];
    const wall = $('notesWall'), grid = $('notesGrid'), form = $('noteForm'), input = $('noteInput'), sendBtn = $('noteSendBtn'), count = $('noteCount'), papers = $('notePapers'), toggle = $('noteAuthorToggle'), mic = $('voiceRecordBtn'), recLine = $('voiceStatus'), recTime = $('voiceTimer'), voiceBox = $('noteVoice'), today = $('notesToday'), favBtn = $('notesFavFilterBtn');
    const later = C.schedule({ toggle: $('noteScheduleToggle'), field: $('noteScheduleField'), date: $('noteScheduleDate'), hint: $('noteScheduleHint') });
    let items = [], phase = 'idle', query = '', sort = 'newest', favOnly = false, order = null, author = localStorage.getItem(d.authorKey) === '2' ? 2 : 1, paper = 'cream', voice = null, sending = false, cid = null, recorder = null;
    const cards = new Map();

    /* ── who may see what ── */
    const mine = (n) => Number(n.author || 1) === me(), seenKey = (who) => 'seen_by_' + LETTER(who).toLowerCase();
    const isSealed = (n) => !mine(n) && !n[seenKey(me())];
    const kind = (n) => (C.isLocked(n) ? 'locked' : isSealed(n) ? 'sealed' : 'note');
    const words = (n) => String(n.message || '').replace(/^🎤\s*/, '') || (n.audio_url ? 'Voice note' : '');

    /* ── loading ── */
    async function read(row) { const locked = C.isLocked(row), kept = locked ? row.message : null; if (locked) row.message = ''; await C.openRow(row); if (locked) row.waiting = kept; row.favorite = !!row.is_favorite; return row; }
    async function load() {
        if (!supabase) return; if (phase === 'idle' || phase === 'error') { phase = 'loading'; render(); }
        try {
            const { data, error } = await supabase.from(TABLE).select('*').order('created_at', { ascending: false }); if (error) throw error;
            const rows = []; for (const r of data || []) { try { rows.push(await read(r)); } catch (e) { console.error('Could not open a note', r && r.id, e); } }
            const was = new Map(items.map((n) => [n.id, n])); items = rows.filter((r) => !leaving.has(r.id)).map((r) => (was.has(r.id) ? merge(was.get(r.id), r) : r)); phase = 'ready'; render();
        } catch (e) { console.error('Could not load love notes:', e); if (phase !== 'ready') { phase = 'error'; render(); } else showToast('Could not refresh the notes.', { type: 'error' }); }
    }
    const merge = (old, row) => { for (const [k, v] of Object.entries(row)) if (v !== undefined) old[k] = v; return old; };
    async function came(p) {
        if (phase !== 'ready') return; if (p.eventType === 'DELETE') { const id = p.old && p.old.id; if (id && !leaving.has(id)) { items = items.filter((n) => n.id !== id); render(); } return; }
        const raw = p.new; if (!raw || !raw.id || leaving.has(raw.id) || (sending && raw.client_id && raw.client_id === cid)) return; const row = await read({ ...raw }), old = items.find((n) => n.id === row.id);
        if (!old) { items.unshift(row); items.sort((a, b) => (a.created_at < b.created_at ? 1 : -1)); render(); const c = cards.get(row.id); if (c && !wall.classList.contains('hidden')) arrive(c.el); return; }
        const theirs = C.get(old, them(), 'reaction'); merge(old, row); const c = cards.get(old.id); render(); if (c && C.get(old, them(), 'reaction') && C.get(old, them(), 'reaction') !== theirs) C.pop(c.el.querySelector(`.rx-chip[data-who="${them()}"]`));
    }
    function arrive(el) { if (!C.calm()) el.animate([{ transform: 'translateY(-70px) rotate(7deg)', opacity: 0 }, { transform: `translateY(4px) rotate(-2deg)`, opacity: 1, offset: .7 }, { transform: 'rotate(var(--nt))', opacity: 1 }], { duration: 620, easing: 'cubic-bezier(.3,.7,.3,1)' }); }
    if (supabase) supabase.channel('love-notes-wall').on('postgres_changes', { event: '*', schema: 'public', table: TABLE }, came).subscribe();
    /* a waiting note opens by itself when its day comes */
    let dayWas = C.dayKey(); setInterval(() => { if (C.dayKey() === dayWas) return; dayWas = C.dayKey(); if (phase === 'ready') load(); }, 30000);

    /* ── the wall ── */
    function visible() {
        let l = items.slice(); if (favOnly) l = l.filter((n) => n.favorite); const q = query.trim().toLowerCase();
        if (q) l = l.filter((n) => kind(n) === 'note' && `${words(n)} ${n.reply || ''} ${n.author_reply || ''}`.toLowerCase().includes(q));
        if (sort === 'oldest') l.reverse(); if (sort === 'shuffle') { if (!order) order = C.shuffled(items.map((n) => n.id)); const at = (n) => { const i = order.indexOf(n.id); return i < 0 ? -1 : i; }; l.sort((a, b) => at(a) - at(b)); }
        return l.sort((a, b) => (b.pinned_at ? 1 : 0) - (a.pinned_at ? 1 : 0));
    }
    function render() {
        if (phase === 'loading') { grid.replaceChildren(...[0, 1, 2].map(() => h('div', { class: 'note-wrap', 'aria-hidden': 'true' }, h('div', { class: 'skeleton skeleton-note' })))); return; }
        if (phase === 'error') { grid.replaceChildren(h('div', { class: 'wall-say' }, h('p', { text: 'The notes could not be loaded. Check your connection.' }), h('button', { type: 'button', class: 'tool-btn', text: 'Try again', onclick: load }))); return; }
        const list = visible(), all = new Set(items.map((n) => n.id)); for (const id of Array.from(cards.keys())) if (!all.has(id)) cards.delete(id); onThisDay();
        if (!list.length) { grid.replaceChildren(h('div', { class: 'wall-say' }, h('p', { text: query.trim() ? 'No note matches that search.' : favOnly ? 'No favorite notes yet. Tap the heart on one to keep it here.' : 'No notes yet. Write the first one above.' }))); return; }
        C.arrange(grid, list.map((n) => { let c = cards.get(n.id); if (!c || c.kind !== kind(n) || c.n !== n) { const fresh = card(n); if (c && c.el.parentNode) c.el.replaceWith(fresh.el); cards.set(n.id, c = fresh); } else c.refresh(); return c.el; }));
    }
    function card(n) { return kind(n) === 'note' ? noteCard(n) : envCard(n); }

    /* an envelope: from the other person and not opened yet, or waiting for its day */
    function envCard(n) {
        const k = kind(n), who = Number(n.author || 1), el = h('div', { class: 'note-wrap note-env-wrap is-' + k, 'data-id': n.id }); el.style.setProperty('--nt', C.tilt(n.id).toFixed(1) + 'deg');
        const env = L.envelope(who, true), b = h('button', { type: 'button', class: 'note-env', 'aria-label': k === 'sealed' ? `A new note from ${LETTER(who)}. Open it` : `A note from ${LETTER(who)} that opens ${C.opensOn(n.unlock_date)}` }, env); el.append(b);
        if (k === 'sealed') { el.append(h('p', { class: 'env-say' }, h('b', { text: `New from ${LETTER(who)}` }), h('span', { text: 'Tap to open it' }))); b.onclick = () => openSealed(n, el); }
        else {
            const when = h('b', {}); when.innerHTML = icon('lock'); when.append(' Opens ' + C.opensOn(n.unlock_date)); el.append(h('p', { class: 'env-say' }, when, n.unlock_hint ? h('span', { text: n.unlock_hint }) : null));
            b.onclick = () => { if (!C.calm()) env.animate([{ transform: 'none' }, { transform: 'rotate(-2.5deg)' }, { transform: 'rotate(2.5deg)' }, { transform: 'none' }], { duration: 320 }); showToast(`This note opens ${C.opensOn(n.unlock_date)}.`); };
            if (mine(n)) el.append(h('button', { type: 'button', class: 'note-remove', 'aria-label': 'Remove this waiting note', html: icon('close'), onclick: () => remove(n) }));
        }
        return { el, n, kind: k, refresh() {} };
    }
    let opening = false;
    async function openSealed(n, el) {
        if (opening) return; opening = true; const env = el.querySelector('.env'), from = env.getBoundingClientRect(); el.style.visibility = 'hidden'; const patch = { [seenKey(me())]: true, seen_at: new Date().toISOString() };
        try {
            await L.open({ who: Number(n.author || 1), text: words(n), paper: n.paper, from, cracked: () => haptic(14), opened: () => read1(n) }); if (!reader) read1(n);
            Object.assign(n, patch); C.save(TABLE, n, patch).then((ok) => { if (!ok) setTimeout(() => C.save(TABLE, n, patch), 6000); }); render();
        } finally { opening = false; el.style.visibility = ''; }
    }

    function noteCard(n) {
        const who = Number(n.author || 1), el = h('div', { class: 'note-wrap', 'data-id': n.id }), pp = 'pp-' + (PAPERS.some((p) => p[0] === n.paper) ? n.paper : 'cream'); el.style.setProperty('--nt', C.tilt(n.id).toFixed(1) + 'deg');
        const flip = h('div', { class: 'note-flip', tabindex: 0, role: 'button', 'aria-label': 'Turn the note over to react or reply' }), text = words(n), long = text.length > 150 || text.split('\n').length > 6;
        const fav = h('button', { type: 'button', class: 'note-fav', 'aria-label': 'Favorite' }), msg = h('div', { class: 'note-message' + (long ? ' is-long' : ''), text }), slot = h('div', { class: 'rx-slot' }), foot = h('div', { class: 'note-footer-row' });
        const front = h('div', { class: `note-face note-front paper ${pp}` }, fav, h('button', { type: 'button', class: 'note-remove', 'aria-label': 'Remove note', html: icon('close'), onclick: (e) => { e.stopPropagation(); remove(n); } }), msg,
            long ? h('button', { type: 'button', class: 'note-more', text: 'Read it all', onclick: (e) => { e.stopPropagation(); read1(n); } }) : null, n.audio_url ? h('div', { class: 'note-voice', onclick: (e) => e.stopPropagation() }, d.buildVoicePlayer(n.audio_url, 'caption', n.audio_path)) : null, slot, C.badge('note-author-badge', who), foot);
        const open = (reply) => { flip.classList.add('flipped'); panels.classList.toggle('showing-reply', !!reply); };
        const drawFront = () => {
            fav.innerHTML = icon(n.favorite ? 'heart-full' : 'heart'); fav.classList.toggle('on', n.favorite); fav.setAttribute('aria-pressed', String(n.favorite)); slot.replaceChildren(C.strip(TABLE, n, () => open(false))); el.classList.toggle('is-pinned', !!n.pinned_at);
            const pin = el.querySelector('.push-pin'); if (n.pinned_at && !pin) el.append(L.pin()); if (!n.pinned_at && pin) pin.remove(); pinBtn.setAttribute('aria-pressed', String(!!n.pinned_at)); pinBtn.title = n.pinned_at ? 'Take it off the top' : 'Pin it to the top'; pinBtn.setAttribute('aria-label', pinBtn.title);
            foot.replaceChildren(...[them(), me()].map((w) => (C.get(n, w, 'reply_audio_url') ? C.voiceBtn(C.get(n, w, 'reply_audio_url'), C.get(n, w, 'reply_audio_path'), `Play the voice reply from ${LETTER(w)}`) : null)).filter(Boolean));
            const seen = mine(n) && n[seenKey(them())]; if (seen) foot.append(h('span', { class: 'note-seen', title: n.seen_at ? `${LETTER(them())} opened it on ${C.fmtDate(n.seen_at)}` : `${LETTER(them())} has read it`, html: icon('heart-full') }, 'Seen'));
            foot.append(h('span', { class: 'note-date', text: C.fmtDate(n.created_at) }));
        };
        const changed = () => drawFront(), pick = C.picker(TABLE, n, 'note-reaction-picker', (r) => { changed(); if (r) C.pop(slot.querySelector(`.rx-chip[data-who="${me()}"]`)); }), theirs = C.theirReply(n), reply = C.replyBox(TABLE, n, 'note-reply-input', changed), vr = C.voiceReply(TABLE, n, 'note-reply-voice', changed);
        const pinBtn = h('button', { type: 'button', class: 'card-act', html: icon('pin'), onclick: (e) => { e.stopPropagation(); pinNote(n); } });
        const panels = h('div', { class: 'back-panels' }, h('div', { class: 'back-panels-track' },
            h('div', { class: 'back-panel back-panel-main' }, theirs.el, reply.el, pick.el, h('div', { class: 'card-acts' }, h('button', { type: 'button', class: 'note-flip-back-btn', html: icon('back'), 'aria-label': 'Back to the note', onclick: (e) => { e.stopPropagation(); close(); } }, 'Back'), pinBtn, h('button', { type: 'button', class: 'card-act', html: icon('mic'), 'aria-label': 'Voice reply', title: 'Voice reply', onclick: (e) => { e.stopPropagation(); panels.classList.add('showing-reply'); } }))),
            h('div', { class: 'back-panel back-panel-reply' }, h('div', { class: 'voice-reply-solo' }, vr.mic, h('span', { class: 'voice-reply-hint', text: 'Record a voice reply' })), vr.box, h('div', { class: 'card-acts' }, h('button', { type: 'button', class: 'note-flip-back-btn', html: icon('back'), onclick: (e) => { e.stopPropagation(); panels.classList.remove('showing-reply'); } }, 'Back')))));
        const back = h('div', { class: `note-face note-back paper plain ${pp}` }, panels); flip.append(front, back); el.append(flip);
        const close = () => { flip.classList.remove('flipped'); panels.classList.remove('showing-reply'); }, turn = () => (flip.classList.contains('flipped') ? close() : open(false));
        flip.addEventListener('click', (e) => { if (!e.target.closest('button,textarea,input,.voice-attachment,.voice-player,.rx-chip,.note-reaction-picker,.their-reply')) turn(); }); flip.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === flip) { e.preventDefault(); turn(); } });
        fav.addEventListener('click', async (e) => { e.stopPropagation(); n.favorite = !n.favorite; drawFront(); if (n.favorite) { C.hearts(fav); haptic(10); } if (await C.saveOrSay(TABLE, n, { is_favorite: n.favorite }, 'That favorite') && favOnly) render(); });
        drawFront(); return { el, n, kind: 'note', open, reply: reply.el, refresh() { drawFront(); pick.sync(); theirs.sync(); reply.sync(); vr.sync(); } };
    }

    async function pinNote(n) {
        const on = !n.pinned_at, was = items.filter((x) => x.pinned_at && x !== n), old = n.pinned_at, olds = was.map((x) => x.pinned_at); n.pinned_at = on ? new Date().toISOString() : null; was.forEach((x) => { x.pinned_at = null; }); haptic(10); render();
        const ok = await C.save(TABLE, n, { pinned_at: n.pinned_at }); if (!ok) { n.pinned_at = old; was.forEach((x, i) => { x.pinned_at = olds[i]; }); render(); showToast('The pin was not saved. Check your connection.', { type: 'error' }); return; }
        if (on) for (const x of was) await C.save(TABLE, x, { pinned_at: null }); showToast(on ? 'Pinned to the top.' : 'Taken off the top.');
    }

    /* ── taking a note down, with time to change your mind ── */
    const leaving = new Map();
    function remove(n) {
        if (leaving.has(n.id)) return; items = items.filter((x) => x !== n); render();
        const back = () => { clearTimeout(leaving.get(n.id)); leaving.delete(n.id); items.push(n); items.sort((a, b) => (a.created_at < b.created_at ? 1 : -1)); render(); };
        leaving.set(n.id, setTimeout(async () => {
            const { error } = await supabase.from(TABLE).delete().eq('id', n.id).then((r) => r, (e) => ({ error: e })); if (error) { console.error(error); back(); showToast('That note could not be removed. It is back on the wall.', { type: 'error' }); return; }
            leaving.delete(n.id); [n.audio_path, n.reply_audio_path, n.reaction_audio_path, n.author_reply_audio_path, n.author_reaction_audio_path].forEach(C.dropFile);
        }, 5000)); showToast('Note removed.', { actionLabel: 'Undo', duration: 5000, onAction: back });
    }

    /* ── reading a whole letter ── */
    let reader = null;
    function read1(n) {
        if (reader) return; const who = Number(n.author || 1), pp = PAPERS.some((p) => p[0] === n.paper) ? n.paper : 'cream', shut = () => d.backableClose('note'), mark = h('div', { class: 'reader-rx' });
        const drawRx = () => { mark.replaceChildren(C.strip(TABLE, n, () => {})); const c = cards.get(n.id); if (c) c.refresh(); }, pick = C.picker(TABLE, n, 'note-reaction-picker', (r) => { drawRx(); if (r) C.pop(mark.querySelector(`.rx-chip[data-who="${me()}"]`)); });
        const x = h('button', { type: 'button', class: 'reader-x', 'aria-label': 'Close the note', html: icon('close'), onclick: shut });
        const sheet = h('div', { class: `reader-sheet paper pp-${pp}` }, x, h('p', { class: 'reader-date', text: C.fmtDate(n.created_at) }), h('div', { class: 'reader-text', text: words(n) }), n.audio_url ? h('div', { class: 'note-voice' }, d.buildVoicePlayer(n.audio_url, 'caption', n.audio_path)) : null, h('div', { class: 'reader-sign', html: d.sigAvatarHTML(who, 44) || '' }, d.hasSignature(who) ? null : LETTER(who)), mark,
            h('div', { class: 'reader-foot' }, pick.el, h('button', { type: 'button', class: 'tool-btn', html: icon('reply'), onclick: () => { shut(); setTimeout(() => openCard(n.id, false, true), 80); } }, 'Write back')));
        reader = h('div', { class: 'reader', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Note from ' + LETTER(who), onclick: (e) => { if (e.target === reader) shut(); } }, sheet); drawRx(); document.body.append(reader); document.documentElement.classList.add('reader-open'); d.openBackable('note', () => { document.removeEventListener('keydown', keys); document.documentElement.classList.remove('reader-open'); const r = reader; reader = null; r.classList.add('leaving'); setTimeout(() => r.remove(), 200); r.querySelectorAll('.voice-player').forEach((p) => p._audio && p._audio.pause()); });
        const keys = (e) => { if (e.key === 'Escape') { e.stopPropagation(); shut(); } }; document.addEventListener('keydown', keys); x.focus({ preventScroll: true });
    }

    /* ── on this day ── */
    function onThisDay() {
        const now = new Date(); let best = null;
        for (const n of items) { if (kind(n) !== 'note' || !n.created_at) continue; const t = new Date(n.created_at), months = (now.getFullYear() - t.getFullYear()) * 12 + now.getMonth() - t.getMonth(); if (t.getDate() !== now.getDate() || months < 1) continue; const score = months % 12 ? months : months * 100; if (!best || score > best.score) best = { n, months, score }; }
        today.classList.toggle('hidden', !best); if (!best) return; const y = best.months / 12, ago = best.months % 12 ? (best.months === 1 ? '1 month' : best.months + ' months') : y === 1 ? '1 year' : y + ' years';
        today.replaceChildren(h('span', { class: 'today-ic', html: icon('letter') }), h('span', { class: 'today-tx' }, h('b', { text: `${ago} ago today, ${LETTER(best.n.author || 1)} wrote` }), h('span', { text: words(best.n) }))); today.onclick = () => read1(best.n);
    }

    /* ── writing ── */
    function setAuthor(k, keep) { author = Number(k) === 2 ? 2 : 1; if (keep) localStorage.setItem(d.authorKey, String(author)); toggle.dataset.author = String(author); toggle.setAttribute('aria-label', `Writing as ${LETTER(author)}. Tap to switch`); }
    toggle.addEventListener('click', () => { setAuthor(author === 1 ? 2 : 1, true); }); setAuthor(author);
    function setPaper(k) { paper = PAPERS.some((p) => p[0] === k) ? k : 'cream'; input.className = 'paper pp-' + paper; papers.querySelectorAll('button').forEach((b) => { const on = b.dataset.paper === paper; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }); }
    PAPERS.forEach(([k, name]) => papers.append(h('button', { type: 'button', class: `paper-pick paper pp-${k}`, 'data-paper': k, 'aria-label': name + ' paper', title: name, onclick: () => { setPaper(k); keep(); } }))); setPaper('cream');
    const fit = () => { input.style.height = 'auto'; input.style.height = Math.min(300, Math.max(96, input.scrollHeight + 2)) + 'px'; const left = MAX - input.value.length; count.textContent = left < 200 ? `${left} letters left` : ''; };
    let keepT = 0; const keepNow = () => { clearTimeout(keepT); const s = later.get(), v = { text: input.value, paper, ...s, cid }; return (v.text.trim() || cid ? Drafts.put('note', v) : Drafts.del('note')).catch?.(() => {}); }, keep = () => { clearTimeout(keepT); keepT = setTimeout(keepNow, 700); };
    input.addEventListener('input', () => { fit(); keep(); }); form.addEventListener('change', keep); document.addEventListener('visibilitychange', () => { if (document.hidden && input.value.trim()) keepNow(); });
    let restored = false; async function restore() { if (restored || !C.vaultReady()) return; restored = true; const v = await Drafts.get('note'); if (!v || input.value.trim()) return; input.value = v.text || ''; cid = v.cid || null; setPaper(v.paper); if (v.date && v.date > C.dayKey()) later.set(v); fit(); }

    /* a recording waits here, so you can listen first and nothing is lost if sending fails */
    const showVoice = () => d.renderVoiceAttachment(voiceBox, voice ? { url: voice.url } : null, () => { URL.revokeObjectURL(voice.url); voice = null; });
    recorder = d.createMiniVoiceRecorder({ button: mic, onBlob: (blob, type, ext) => { voice = { blob, type, ext, url: URL.createObjectURL(blob) }; showVoice(); showToast('Voice added. Listen to it, then send your note.'); haptic(12); }, onState: (on, s) => { recLine.classList.toggle('hidden', !on); recTime.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; } });
    const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('No answer from the server')), ms))]);
    async function store(values) {
        const locked = await C.lockText(values); let { data, error } = await within(supabase.from(TABLE).insert({ ...locked, client_id: cid }).select().single(), 25000);
        if (error && error.code === '23505') ({ data, error } = await within(supabase.from(TABLE).update(locked).eq('client_id', cid).select().single(), 25000)); /* it had arrived after all: bring it up to date */
        if (error) throw error; if (!data) throw new Error('Not stored'); return data;
    }
    form.addEventListener('submit', async (e) => {
        e.preventDefault(); if (sending) return; if (recorder.isRecording()) { showToast('Stop the recording first.'); return; } const text = input.value.trim(), when = later.get(); if (!text && !voice) { input.focus(); showToast('Write a few words first, or record your voice.'); return; } if (!supabase) return;
        if (when.date && when.date <= C.dayKey()) { showToast('Pick a day after today for a note that opens later.', { type: 'error' }); return; } sending = true; sendBtn.disabled = true; sendBtn.classList.add('is-busy'); sendBtn.querySelector('span').textContent = 'Sending...'; haptic(12); if (!cid) { cid = window.OluBoard.uid(); keepNow(); }
        const from = input.getBoundingClientRect(), who = author, pp = paper;
        try {
            if (voice && !voice.path) { const path = `${cid}-${Date.now()}.${voice.ext}`, up = await window.vaultEncryptBlobForUpload(voice.blob, voice.type), bucket = supabase.storage.from(d.voiceBucket), { error } = await within(bucket.upload(path, up.blob, { contentType: up.contentType }), 45000); if (error) throw error; voice.path = path; voice.publicUrl = bucket.getPublicUrl(path).data.publicUrl; }
            const row = await store({ message: text || 'Voice note', author: String(who), paper: pp, unlock_date: when.date, unlock_hint: when.hint, seen_by_j: who === 1, seen_by_m: who === 2, ...(voice ? { audio_url: voice.publicUrl, audio_path: voice.path } : {}) });
            const n = await read(row); let have = items.find((x) => x.id === n.id); if (have) merge(have, n); else { items.unshift(n); have = n; } phase = 'ready';
            input.value = ''; voice = null; showVoice(); later.set(null); cid = null; await Drafts.del('note'); fit(); query = $('notesSearchInput').value = ''; if (favOnly) toggleFav(); render();
            const c = cards.get(have.id); if (c) { c.el.style.visibility = 'hidden'; c.el.scrollIntoView({ block: 'center', behavior: C.calm() ? 'auto' : 'smooth' }); }
            await L.send({ who, text: text || 'Voice note', paper: pp, from, to: () => c && (c.el.querySelector('.env') || c.el).getBoundingClientRect(), stamped: () => haptic(18), landed: () => { if (c) c.el.style.visibility = ''; } }); if (c) c.el.style.visibility = '';
            showToast(when.date ? `Sealed. It opens ${C.opensOn(when.date)}.` : 'Note sent.');
        } catch (err) { console.error('Could not save note:', err); showToast('Your note was not sent. It is still here, so check your connection and send it again.', { type: 'error', duration: 8000 }); }
        finally { sending = false; sendBtn.disabled = false; sendBtn.classList.remove('is-busy'); sendBtn.querySelector('span').textContent = 'Send note'; }
    });

    /* ── finding ── */
    let searchT = 0; $('notesSearchInput').addEventListener('input', (e) => { clearTimeout(searchT); searchT = setTimeout(() => { query = e.target.value; render(); }, 200); });
    $('notesSortSelect').addEventListener('change', (e) => { sort = e.target.value; order = null; render(); });
    function toggleFav() { favOnly = !favOnly; favBtn.classList.toggle('active', favOnly); favBtn.setAttribute('aria-pressed', String(favOnly)); favBtn.querySelector('use').setAttribute('href', favOnly ? '#i-heart-full' : '#i-heart'); }
    favBtn.addEventListener('click', () => { toggleFav(); haptic(8); render(); });

    function openCard(id, reply, write) {
        let tries = 0; const go = () => { const c = cards.get(id) || Array.from(cards.values()).find((x) => String(x.n.id) === String(id)); if (!c) { if (tries++ < 40) setTimeout(go, 200); return; } c.el.scrollIntoView({ behavior: 'smooth', block: 'center' }); if (c.kind === 'note' && (reply || write)) { c.open(false); if (write) setTimeout(() => c.reply.focus({ preventScroll: true }), 420); } c.el.classList.add('deep-link-highlight'); setTimeout(() => c.el.classList.remove('deep-link-highlight'), 2200); }; go();
    }
    return { show() { L.grain(); restore(); fit(); if (phase === 'idle' || phase === 'error') load(); }, refresh() { if (phase === 'ready') load(); }, openCard, readable: () => items.filter((n) => kind(n) === 'note') };
};
