/* ─── The opened card ───
   A polaroid, note, doodle or Just Us photo lifts off its wall and opens
   here: the card itself on one side, everything said about it on the
   other, and one bar at the bottom to write, react or speak.
   Each wall hands over a small description of itself (see `show`). */
window.createOluOpenCard = function createOluOpenCard(d) {
    'use strict';
    const { icon, showToast, haptic, voice: V } = d, NAME = 'card', EASE = 'cubic-bezier(.2,.8,.2,1)';
    const drafts = new Map(); // words typed but not sent, kept until the page closes
    let o = null; // the open card

    const wide = () => innerWidth >= 860;
    const same = (a, b) => a && b && String(a.id) === String(b.id);
    const draftKey = () => o.spec.table + ':' + o.it.id + (o.editing ? ':edit' : '');

    /* spec: { table, kit, list(), el(it), face(el), front(it), size(it), photo, back(it), caption, voice, fav, tools(it), more(it), about(it), changed(it), shown(it), full(it), secure, print } */
    function show(spec, it, { from, write, soft } = {}) {
        if (o) closeNow(); const C = spec.kit, h = C.h; C.closeQuick(); V.stop();
        const btn = (cls, ic, name, fn) => h('button', { type: 'button', class: cls, 'aria-label': name, title: name, html: icon(ic), onclick: (e) => { e.stopPropagation(); fn(e); } });
        o = { spec, C, h, btn, it, was: document.activeElement, editing: false, busy: false, turned: false };
        o.stage = h('div', { class: 'oc-stage' }); o.side = h('div', { class: 'oc-side' }); o.words = h('div', { class: 'oc-words' }); o.foot = h('div', { class: 'oc-foot' }); o.side.append(o.words); o.tools = h('div', { class: 'oc-tools' });
        o.fav = btn('oc-ic oc-fav', 'heart', 'Favorite', toggleFav); o.moreBtn = btn('oc-ic', 'more', 'More', menu); o.x = btn('oc-ic oc-x', 'close', 'Close', close);
        o.scroll = h('div', { class: 'oc-scroll' }, o.stage, o.side); o.page = h('div', { class: 'oc-page' }, h('div', { class: 'oc-sheet' }), o.scroll, o.foot, h('div', { class: 'oc-top' }, o.fav, o.moreBtn, o.x));
        o.prev = btn('oc-nav oc-prev', 'back', 'The one before', () => go(-1)); o.next = btn('oc-nav oc-next', 'back', 'The next one', () => go(1));
        o.root = h('div', { class: 'oc' + (spec.secure ? ' is-secure' : '') + ' oc-' + spec.table.replace(/_/g, '-'), role: 'dialog', 'aria-modal': 'true', 'aria-label': spec.name, onclick: (e) => { if (e.target === e.currentTarget || e.target.classList.contains('oc-dim')) close(); } }, h('div', { class: 'oc-dim' }), o.page, o.prev, o.next);
        document.body.append(o.root); document.documentElement.classList.add('oc-open'); bar(); draw(); fitView(); wire(); d.openBackable(NAME, gone); if (spec.shown) spec.shown(it);
        lift(from || spec.el(it), soft); if (write) setTimeout(() => o && o.input.focus({ preventScroll: true }), C.calm() ? 0 : 420); else o.x.focus({ preventScroll: true });
    }

    /* ═════ what it shows ═════ */
    function draw() { drawPrint(); drawWords(); drawTop(); keepDraft(); }
    function drawTop() {
        const on = !!o.spec.fav.get(o.it); o.fav.innerHTML = icon(on ? 'heart-full' : 'heart'); o.fav.classList.toggle('on', on); o.fav.setAttribute('aria-pressed', String(on));
        const l = o.spec.list(), i = l.findIndex((x) => same(x, o.it)); o.prev.classList.toggle('is-off', i <= 0); o.next.classList.toggle('is-off', i < 0 || i >= l.length - 1);
    }
    function drawPrint() {
        const { h, it, spec } = o, b = spec.back(it); o.turned = false;
        const back = h('div', { class: 'oc-rear' + (b.paper ? ' paper plain ' + b.paper : ''), 'aria-hidden': 'true' }, h('div', { class: 'oc-hand' }, written(b.lines)), b.sign ? h('div', { class: 'oc-sign', html: d.sigAvatarHTML(b.sign, 54) || '' }, d.hasSignature(b.sign) ? null : o.C.LETTER(b.sign)) : null);
        o.front = h('div', { class: 'oc-face' }, spec.front(it)); o.rear = back; o.flip = h('div', { class: 'oc-flip' }, o.front, back); o.print = h('div', { class: 'oc-print' }, o.flip, spec.print ? spec.print(it) : null);
        o.media = o.front.querySelector('img, video'); if (o.media) { o.media.draggable = false; const again = () => { if (o && o.media) fit(); }; o.media.addEventListener('load', again); o.media.addEventListener('loadedmetadata', again); }
        o.stage.replaceChildren(o.print, o.tools); drawTools(); fit();
    }
    /* the back is written out word by word */
    function written(lines) {
        const { h } = o; let n = 0; const all = lines.filter(Boolean).map((t) => h('p', null, String(t).split(/(\s+)/).map((w) => (w.trim() ? h('span', { style: `--l:${n++}`, text: w }) : w))));
        all.forEach((p) => p.style.setProperty('--n', Math.max(1, n))); return all;
    }
    function drawTools() {
        const tool = (ic, name, fn, cls) => o.h('button', { type: 'button', class: 'oc-tool' + (cls ? ' ' + cls : ''), html: icon(ic), onclick: (e) => { e.stopPropagation(); fn(); } }, o.h('span', { text: name }));
        o.tools.classList.remove('is-papers'); const papers = o.spec.paper && o.spec.paper.get ? tool('palette', 'Paper', pickPaper) : null;
        o.turnBtn = tool('turn', 'Turn over', turn); o.tools.replaceChildren(o.turnBtn, ...(papers ? [papers] : []), ...(o.spec.tools ? o.spec.tools(o.it).filter(Boolean).map((t) => tool(t.icon, t.label, t.fn)) : []));
    }
    /* another paper for a note or a doodle; the card wears it at once */
    function pickPaper() {
        const c = o, { h, C, it, spec } = c, row = h('div', { class: 'paper-row', role: 'group', 'aria-label': 'Choose the paper' });
        C.paperRow(row, (k) => { C.wear(c.front.firstElementChild, k); C.wear(c.rear, k); spec.paper.set(it, k).then(() => { if (o !== c || !same(c.it, it)) return; const now = spec.paper.get(it); C.wear(c.front.firstElementChild, now); C.wear(c.rear, now); }); }, spec.paper.get(it));
        const ok = h('button', { type: 'button', class: 'oc-tool', html: icon('check'), onclick: (e) => { e.stopPropagation(); drawTools(); const b = c.tools.children[1]; if (b) b.focus({ preventScroll: true }); } }, h('span', { text: 'Done' })); c.tools.classList.add('is-papers'); c.tools.replaceChildren(row, ok); (row.querySelector('.on') || ok).focus({ preventScroll: true });
    }
    /* the picture is as large as the space allows, and never blown up far past its own size */
    function fit() {
        if (!o || !o.media) return; const s = o.spec.size ? o.spec.size(o.it) : null, m = o.media, nw = m.naturalWidth || m.videoWidth || (o.hint && o.hint[0]) || (s && s[0]) || 800, nh = m.naturalHeight || m.videoHeight || (o.hint && o.hint[1]) || (s && s[1]) || 600, st = getComputedStyle(o.stage), box = o.front.firstElementChild, pad = getComputedStyle(box), frameW = parseFloat(pad.paddingLeft) + parseFloat(pad.paddingRight), frameH = box.offsetHeight - m.offsetHeight;
        const roomW = o.stage.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight) - frameW, roomH = (wide() ? o.stage.clientHeight - parseFloat(st.paddingTop) - parseFloat(st.paddingBottom) - 62 : innerHeight * .47) - frameH;
        const k = Math.min(roomW / nw, roomH / nh, Math.max(1.8, 420 / nw)); m.style.width = Math.max(80, Math.floor(nw * k)) + 'px'; m.style.height = Math.max(60, Math.floor(nh * k)) + 'px';
    }

    function drawWords(fresh) {
        const { h, C, it, spec } = o, kids = [], about = spec.about ? spec.about(it) : ''; if (o.capEdit) return;
        kids.push(h('p', { class: 'oc-when', text: about }));
        if (spec.caption) {
            const text = String(spec.caption.get(it) || '').trim(), can = !spec.caption.can || spec.caption.can(it);
            if (can) kids.push(h('button', { type: 'button', class: 'oc-cap' + (text ? '' : ' is-empty'), 'aria-label': text ? 'Change the caption: ' + text : 'Add a caption', onclick: editCaption }, h('span', { text: text || 'Add a caption' }), h('span', { class: 'oc-pen', html: icon('pencil') }))); else if (text) kids.push(h('p', { class: 'oc-cap', text }));
        }
        if (spec.voice) {
            const voiced = spec.voice.set && (!spec.voice.can || spec.voice.can(it)), v = spec.voice.get(it), src = v && v.url ? C.voiceSrc(v.url, v.path) : null;
            if (src) kids.push(V.bar(src, { who: 0, label: 'the voice caption', onRemove: voiced ? () => dropVoice('caption', v) : null })); else if (voiced) kids.push(h('button', { type: 'button', class: 'oc-addvoice', html: icon('mic'), onclick: () => record('caption') }, h('span', { text: 'Add a voice caption' })));
        }
        const choose = (r, from) => react(spec.table, it, r, from), rx = C.marks(spec.table, it, true, choose); if (rx.children.length) { kids.push(rx); const mine = rx.querySelector('.can-hold'); if (mine) rx.append(h('button', { type: 'button', class: 'oc-rx-off', html: icon('close'), onclick: () => react(spec.table, it, C.get(it, C.me(), 'reaction')) }, h('span', { text: 'Remove' }))); if (mine && !mine.classList.contains('has-voice')) kids.push(h('p', { class: 'oc-hint', text: 'Hold your emoji and speak to put your voice on it.' })); }
        const list = C.replies(it); kids.push(h('div', { class: 'oc-replies', role: 'list', 'aria-label': 'Replies' }, list.length ? list.map((w) => reply(w, fresh === w)) : h('p', { class: 'oc-none', text: 'No replies yet. Write the first one below.' })));
        o.words.replaceChildren(...kids);
    }
    function reply(w, fresh) {
        const { h, C, it } = o, mine = w === C.me(), text = String(C.get(it, w, 'reply') || '').trim(), url = C.get(it, w, 'reply_audio_url'), v = url ? { url, path: C.get(it, w, 'reply_audio_path') } : null, src = v && C.voiceSrc(v.url, v.path);
        const bub = h('div', { class: 'oc-bub' }, text ? (mine ? h('button', { type: 'button', class: 'oc-say', 'aria-label': 'Change your reply: ' + text, onclick: editReply }, h('span', { text }), h('span', { class: 'oc-pen', html: icon('pencil') })) : h('p', { class: 'oc-say', text })) : null, src ? V.bar(src, { who: w, label: mine ? 'your voice reply' : `the voice reply from ${C.LETTER(w)}`, onRemove: mine ? () => dropVoice('reply', v) : null }) : null);
        return h('div', { class: `oc-reply who-is-${w}${mine ? ' is-mine' : ''}${fresh ? ' is-fresh' : ''}`, role: 'listitem' }, C.badge('oc-badge', w), bub);
    }

    /* ═════ the bar ═════ */
    function bar() {
        const { h, btn } = o; o.input = h('textarea', { class: 'oc-input', rows: 1, maxlength: 600, 'aria-label': 'Your reply', enterkeyhint: 'enter' }); o.sendBtn = btn('oc-send', 'send', 'Send', send); o.micBtn = btn('oc-mic', 'mic', 'Record a voice reply', () => record('reply'));
        o.emo = btn('oc-emo', 'smile', 'React', () => { const C = o.C, table = o.spec.table, it = o.it; C.quick(o.emo, { now: C.get(it, C.me(), 'reaction'), choose: (r, from) => react(table, it, r, from) }); });
        o.note = h('div', { class: 'oc-editing hidden' }, h('span', { text: 'Changing your reply' }), h('button', { type: 'button', text: 'Cancel', onclick: stopEdit })); o.barEl = h('div', { class: 'oc-bar' }, o.emo, o.input, o.micBtn, o.sendBtn); o.foot.replaceChildren(o.note, o.barEl);
        o.input.addEventListener('input', () => { drafts.set(draftKey(), o.input.value); grow(); }); o.input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer: fine)').matches) { e.preventDefault(); send(); } });
    }
    function grow() { const t = o.input; t.style.height = 'auto'; t.style.height = Math.min(132, t.scrollHeight + 2) + 'px'; o.barEl.classList.toggle('has-text', !!t.value.trim() || o.editing); }
    function keepDraft() { o.input.value = drafts.get(draftKey()) || ''; o.input.placeholder = o.C.hasReply(o.it, o.C.me()) && String(o.C.get(o.it, o.C.me(), 'reply') || '').trim() ? 'Add to your reply' : 'Write a reply'; o.note.classList.toggle('hidden', !o.editing); grow(); }
    function editReply() { if (o.busy || o.rec) return; o.editing = true; if (!drafts.get(draftKey())) drafts.set(draftKey(), String(o.C.get(o.it, o.C.me(), 'reply') || '')); keepDraft(); o.input.focus({ preventScroll: true }); o.input.setSelectionRange(o.input.value.length, o.input.value.length); }
    function stopEdit() { drafts.delete(draftKey()); o.editing = false; keepDraft(); }
    async function send() {
        const c = o, { C, it, spec } = c, text = c.input.value.trim(), old = String(C.get(it, C.me(), 'reply') || '').trim(); if (c.busy || (!text && !c.editing)) return; const key = draftKey(), next = c.editing ? text : old ? old + '\n' + text : text;
        c.busy = true; c.sendBtn.disabled = true; c.barEl.classList.add('is-busy'); const patch = C.set(it, C.me(), { reply: next }), ok = await C.save(spec.table, it, patch); c.busy = false; c.sendBtn.disabled = false; c.barEl.classList.remove('is-busy');
        if (!ok) { C.set(it, C.me(), { reply: old }); showToast('Your reply was not sent. Your words are still here, so check your connection and send again.', { type: 'error', duration: 8000 }); return; }
        drafts.delete(key); haptic(12); spec.changed(it); if (o !== c || !same(o.it, it)) return; c.editing = false; keepDraft(); drawWords(next ? C.me() : 0); const mine = c.words.querySelector('.oc-reply.is-mine'); if (mine) mine.scrollIntoView({ block: 'nearest', behavior: C.calm() ? 'auto' : 'smooth' });
    }
    async function react(table, it, r, from) {
        const c = o, C = c.C; await C.react(table, it, r, (now) => { c.spec.changed(it); if (o !== c || !same(o.it, it)) return; drawWords(); if (now) { const to = c.words.querySelector(`.rx-chip[data-who="${C.me()}"]`); if (to) { to.scrollIntoView({ block: 'nearest' }); C.fly(now, from, to); } } });
    }

    /* ── changing the caption: right where it stands, saved as you type ── */
    function editCaption() {
        const c = o, { C, h, it, spec } = c, at = c.words.querySelector('.oc-cap'); if (!at || c.capEdit) return; const t = h('textarea', { class: 'oc-cap-edit', maxlength: spec.caption.max || 200, rows: 1, 'aria-label': 'Caption', placeholder: 'Write a caption' }); t.value = spec.caption.get(it) || '';
        const size = () => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 2 + 'px'; }; C.autosave(t, async (v) => { const ok = await spec.caption.save(it, v.trim()); spec.changed(it); return ok; }, 'The caption');
        const done = h('button', { type: 'button', class: 'oc-done', text: 'Done', onclick: () => t.blur() }), box = h('div', { class: 'oc-cap-box' }, t, done); c.capEdit = t; at.replaceWith(box); size(); t.focus({ preventScroll: true }); t.setSelectionRange(t.value.length, t.value.length);
        t.addEventListener('input', size); t.addEventListener('blur', () => setTimeout(() => { if (t.classList.contains('not-saved')) return; if (c.capEdit === t) c.capEdit = null; if (o === c && same(o.it, it)) { drawWords(); const back = c.flip.querySelector('.oc-hand'); if (back) { back.replaceChildren(...written(spec.back(it).lines)); } } }, 0)); t.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); t.blur(); } if (e.key === 'Escape') { e.stopPropagation(); t.blur(); } });
    }

    /* ── voices ── */
    async function putVoice(c, it, kind, v) {
        if (kind === 'caption') return c.spec.voice.set(it, v); const C = c.C, patch = C.set(it, C.me(), { reply_audio_url: v ? v.url : null, reply_audio_path: v ? v.path : null }); return C.save(c.spec.table, it, patch);
    }
    const voiceNow = (c, it, kind) => { if (kind === 'caption') { const v = c.spec.voice.get(it); return v && v.url ? { url: v.url, path: v.path } : null; } const C = c.C, url = C.get(it, C.me(), 'reply_audio_url'); return url ? { url, path: C.get(it, C.me(), 'reply_audio_path') } : null; };
    function redraw(c, it, fresh) { c.spec.changed(it); if (o === c && same(o.it, it)) drawWords(fresh); }
    /* the old file is only thrown away once it is too late to change your mind */
    async function swapVoice(c, it, kind, v, said) {
        const old = voiceNow(c, it, kind); if (!await putVoice(c, it, kind, v)) { await undoLocal(c, it, kind, old); redraw(c, it); return false; } redraw(c, it, kind === 'reply' && v ? c.C.me() : 0); let back = false;
        const t = old && setTimeout(() => { if (!back) c.C.dropFile(old.path); }, 6500); showToast(said, old ? { actionLabel: 'Undo', duration: 5500, onAction: async () => { back = true; clearTimeout(t); if (await putVoice(c, it, kind, old)) { if (v) c.C.dropFile(v.path); } else showToast('That was not brought back. Check your connection.', { type: 'error' }); redraw(c, it); } } : {}); return true;
    }
    async function undoLocal(c, it, kind, old) { if (kind === 'caption') c.spec.voice.put(it, old); else c.C.set(it, c.C.me(), { reply_audio_url: old ? old.url : null, reply_audio_path: old ? old.path : null }); }
    async function dropVoice(kind) { const c = o, it = c.it; if (!await swapVoice(c, it, kind, null, kind === 'caption' ? 'Voice caption removed.' : 'Voice reply removed.')) showToast('That voice was not removed. Check your connection.', { type: 'error' }); }
    async function record(kind) {
        const c = o, { h, C, it } = c; if (c.rec || c.busy) return; c.rec = true; c.micBtn.classList.add('is-busy'); const s = await V.capture({ max: 120, onEnd: () => end(true) }); c.micBtn.classList.remove('is-busy'); if (!s) { c.rec = null; return; } if (o !== c || !same(c.it, it)) { s.stop(); c.rec = null; return; }
        c.rec = s; haptic(12); const wave = h('div', { class: 'oc-live', 'aria-hidden': 'true' }), time = h('b', { class: 'oc-time', text: '0:00' }), lv = []; for (let i = 0; i < 28; i++) { const x = h('i'); lv.push(x); wave.append(x); } const hist = new Array(28).fill(.08);
        const box = h('div', { class: 'oc-bar oc-rec', role: 'status', 'aria-label': kind === 'caption' ? 'Recording a voice caption' : 'Recording a voice reply' }, c.btn('oc-ic', 'close', 'Throw it away', () => end(false)), h('span', { class: 'oc-dot' }), time, wave, h('button', { type: 'button', class: 'oc-keep', html: icon('check'), onclick: () => end(true) }, h('span', { text: 'Save' }))); c.barEl.replaceWith(box); c.note.classList.add('hidden');
        let last = 0, raf = 0; const run = (t) => { if (c.rec !== s) return; if (t - last > 70) { last = t; hist.push(Math.max(.08, s.level())); hist.shift(); lv.forEach((x, i) => { x.style.transform = `scaleY(${hist[i].toFixed(2)})`; }); time.textContent = V.mmss(s.secs()); } raf = requestAnimationFrame(run); }; raf = requestAnimationFrame(run);
        async function end(keep) {
            if (c.rec !== s) return; c.rec = 'saving'; c.endRec = null; cancelAnimationFrame(raf); const r = await s.stop(), restore = () => { c.rec = null; box.replaceWith(c.barEl); if (o === c) keepDraft(); };
            if (!keep) { restore(); return; } if (r.secs < .6 || r.blob.size < 500) { restore(); showToast('That was too short to save. Try once more.'); return; } box.classList.add('is-saving'); time.textContent = 'Saving';
            const put = async () => { try { const v = await C.storeVoice(r); if (await swapVoice(c, it, kind, v, kind === 'caption' ? 'Voice caption saved.' : 'Voice reply saved.')) { haptic(12); return true; } C.dropFile(v.path); } catch (e) { console.error('voice', e); } showToast('Your voice was not saved. It is still here for a moment.', { type: 'error', actionLabel: 'Try again', duration: 12000, onAction: put }); return false; };
            await put(); restore();
        } c.endRec = end;
    }

    /* ═════ turning it over, favorite, more ═════ */
    function turn() {
        o.turned = !o.turned; haptic(8); o.flip.classList.toggle('is-turned', o.turned); o.rear.setAttribute('aria-hidden', String(!o.turned)); o.front.setAttribute('aria-hidden', String(o.turned)); o.turnBtn.querySelector('span').textContent = o.turned ? 'Turn back' : 'Turn over'; if (o.turned && o.media && o.media.pause) o.media.pause();
    }
    async function toggleFav() { const c = o, it = c.it, on = !c.spec.fav.get(it); const p = c.spec.fav.set(it, on); if (on) { c.C.hearts(c.fav); haptic(10); } drawTop(); if (!await p && o === c) drawTop(); }
    function menu() {
        const c = o, { h } = c; if (c.menu) { c.menu(); return; } const list = c.spec.more(c.it).filter(Boolean), box = h('div', { class: 'oc-menu', role: 'menu' }, list.map((m) => (m.el ? m.el(() => shut()) : h('button', { type: 'button', role: 'menuitem', class: m.danger ? 'is-danger' : '', html: icon(m.icon), onclick: () => { shut(); m.fn(); } }, h('span', { text: m.label })))));
        const out = (e) => { if (!box.contains(e.target) && !c.moreBtn.contains(e.target)) { e.stopPropagation(); shut(); } }; function shut() { if (!c.menu) return; c.menu = null; document.removeEventListener('pointerdown', out, true); c.moreBtn.setAttribute('aria-expanded', 'false'); box.classList.add('leaving'); setTimeout(() => box.remove(), 150); }
        c.menu = shut; c.moreBtn.setAttribute('aria-expanded', 'true'); c.page.append(box); document.addEventListener('pointerdown', out, true); const first = box.querySelector('button'); if (first && !matchMedia('(pointer: coarse)').matches) first.focus({ preventScroll: true });
    }
    /* the picture alone, as large as the screen */
    function full(src, isVideo) {
        const h = o.h, c = o; let box = null; const shut = () => d.backableClose('cardFull'); const m = h(isVideo ? 'video' : 'img', { src, alt: '', ...(isVideo ? { controls: true, playsinline: true, loop: true } : {}) });
        box = h('div', { class: 'oc-full' + (c.spec.secure ? ' is-secure' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Full size', onclick: (e) => { if (e.target !== m || !isVideo) shut(); } }, m, c.btn('oc-ic oc-full-x', 'close', 'Close', shut)); document.body.append(box); c.full = shut; const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); } else if (e.key === 'Tab' && !isVideo) e.preventDefault(); }; document.addEventListener('keydown', key, true);
        d.openBackable('cardFull', () => { c.full = null; document.removeEventListener('keydown', key, true); if (isVideo) m.pause(); box.classList.add('leaving'); setTimeout(() => box.remove(), 180); if (o === c) c.x.focus({ preventScroll: true }); }); box.querySelector('button').focus({ preventScroll: true });
    }

    /* ═════ moving ═════ */
    const faceOf = (el) => (el && el.isConnected ? (o.spec.face ? o.spec.face(el) : el) : null);
    function hide(el) { if (o.hidden && o.hidden !== el) o.hidden.style.visibility = ''; o.hidden = el || null; if (el) el.style.visibility = 'hidden'; }
    /* the card itself travels, both ways (index-card-flight.js); `from` is how open it is when it starts */
    const PIC = '.photo-frame img, .photo-frame video, .doodle-image', PIN = ':scope > .pin, :scope > .push-pin';
    function flight(c, el, to) {
        const face = el && el.isConnected ? (c.spec.face ? c.spec.face(el) : el) : null, box = c.front && c.front.firstElementChild; if (!face || !box) return null;
        const at = face.getBoundingClientRect(), pr = c.print.getBoundingClientRect(); if (!at.width || !pr.width || at.bottom < 0 || at.top > innerHeight) return null;
        const pic = face.querySelector(PIC), seen = pic && OluFlight.natural(pic)[0] && pic.offsetWidth ? pic : null, old = c.fly; el.style.animationPlayState = 'paused';
        const f = OluFlight.fly({ wall: { el, face, media: seen, win: seen && seen.closest('.photo-frame, .doodle-image-wrap'), pin: el.querySelector(PIN) }, open: { box, media: seen ? c.media : null, pin: c.print.querySelector(':scope > .oc-tape, :scope > .push-pin'), rear: c.rear }, from: old ? old.k() : 1 - to, to, turned: c.turned && !old, z: (parseInt(getComputedStyle(c.root).zIndex, 10) || 1250) + 1 });
        if (!f) { el.style.animationPlayState = ''; return null; } if (old) old.drop(); c.fly = f; c.print.style.visibility = 'hidden';
        return f.done.then(() => c.fly === f, () => false).then((mine) => { if (mine) c.fly = null; return { mine, land() { el.style.animationPlayState = ''; f.land(); } }; });
    }
    function lift(el, soft) {
        const c = o; hide(el); if (c.C.calm()) return; if (soft) { rise(c); return; }
        /* the wall's picture stands in until the large one has arrived, so nothing jumps */
        const pic = el && faceOf(el) && faceOf(el).querySelector(PIC), n = OluFlight.natural(pic); if (c.media && n[0] && !OluFlight.natural(c.media)[0]) { c.hint = n; const src = pic.currentSrc || pic.src; if (pic.tagName === 'IMG' && src) { c.media.style.background = `url("${src}") center / 100% 100% no-repeat`; c.media.addEventListener('load', () => { c.media.style.background = ''; }, { once: true }); } fit(); }
        const f = flight(c, el, 1); if (!f) { rise(c); return; } f.then((end) => { if (!end.mine) return; c.print.style.visibility = ''; end.land(); });
    }
    function rise(c) { c.print.animate([{ transform: 'translateY(18px) scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: EASE }); }
    let going = false;
    function go(n, fromX) {
        const c = o, l = c.spec.list(), i = l.findIndex((x) => same(x, c.it)), next = i < 0 ? null : l[i + n]; if (going || c.rec || !next) { if (fromX) c.print.animate([{ transform: `translateX(${fromX}px) rotate(${fromX / 40}deg)` }, { transform: 'none' }], { duration: 260, easing: EASE }); return; }
        if (c.capEdit) c.capEdit.blur(); c.capEdit = null; if (c.menu) c.menu(); c.C.closeQuick(); V.stop(); haptic(6); const swap = () => { c.hint = null; c.it = next; c.editing = false; c.scroll.scrollTop = c.words.scrollTop = 0; draw(); const el = c.spec.el(next); if (el) el.scrollIntoView({ block: 'center', behavior: 'auto' }); hide(el); if (c.spec.shown) c.spec.shown(next); };
        if (c.C.calm()) { swap(); return; } going = true; const w = innerWidth, d1 = -n;
        c.words.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 150, fill: 'forwards' }); c.print.animate([{ transform: `translateX(${fromX || 0}px) rotate(${(fromX || 0) / 40}deg)`, opacity: 1 }, { transform: `translateX(${d1 * Math.min(w * .6, 420)}px) rotate(${d1 * 9}deg)`, opacity: 0 }], { duration: 190, easing: 'ease-in', fill: 'forwards' }).finished.catch(() => {}).then(() => {
            going = false; if (o !== c) return; swap(); c.words.getAnimations().forEach((a) => a.cancel()); c.words.animate([{ opacity: 0, transform: `translateX(${n * 16}px)` }, { opacity: 1, transform: 'none' }], { duration: 280, easing: EASE });
            c.print.animate([{ transform: `translateX(${n * Math.min(w * .5, 340)}px) rotate(${n * 7}deg)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 340, easing: EASE });
        });
    }
    function wire() {
        const c = o; let p = null, sw = false; c.scroll.addEventListener('scroll', () => c.page.classList.toggle('is-down', c.scroll.scrollTop > 24), { passive: true });
        c.scroll.addEventListener('pointerdown', (e) => { sw = false; if (e.button || !e.isPrimary || c.rec || c.capEdit || e.target.closest('textarea, input, video, [data-noswipe], .can-hold') || (e.pointerType === 'mouse' && !e.target.closest('.oc-print'))) { p = null; return; } p = { x: e.clientX, y: e.clientY, on: false, id: e.pointerId }; });
        c.scroll.addEventListener('pointermove', (e) => { if (!p || e.pointerId !== p.id) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; if (!p.on) { if (Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.4) { if (Math.abs(dy) > 16) p = null; return; } p.on = sw = true; } c.print.style.transform = `translateX(${dx}px) rotate(${dx / 40}deg)`; });
        const end = (e) => { if (!p || e.pointerId !== p.id) return; const dx = e.clientX - p.x, on = p.on; p = null; c.print.style.transform = ''; if (!on) return; if (Math.abs(dx) > 64 && e.type === 'pointerup') go(dx < 0 ? 1 : -1, dx); else if (!c.C.calm()) c.print.animate([{ transform: `translateX(${dx}px) rotate(${dx / 40}deg)` }, { transform: 'none' }], { duration: 260, easing: EASE }); };
        addEventListener('pointerup', end); addEventListener('pointercancel', end);
        c.scroll.addEventListener('click', (e) => { if (sw) { sw = false; e.preventDefault(); e.stopPropagation(); return; } if (e.target.closest('.oc-face') && !e.target.closest('button, video')) { if (c.spec.full) c.spec.full(c.it); } else if (e.target.closest('.oc-rear')) turn(); }, true);
        const key = (e) => {
            if (o !== c || c.full || document.querySelector('.view, .qr, .lt-stage')) return; const typing = /^(TEXTAREA|INPUT)$/.test(e.target.tagName);
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (c.menu) c.menu(); else if (c.rec && c.endRec) c.endRec(false); else if (c.editing) stopEdit(); else close(); }
            else if (!typing && e.key === 'ArrowLeft') go(-1); else if (!typing && e.key === 'ArrowRight') go(1);
            else if (e.key === 'Tab') { const f = Array.from(c.root.querySelectorAll('button, textarea, input, video[controls], [tabindex="0"]')).filter((x) => !x.disabled && x.checkVisibility && x.checkVisibility({ visibilityProperty: true }) && !x.closest('[aria-hidden="true"]')); if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } }
        }; document.addEventListener('keydown', key, true); const size = () => { fitView(); fit(); }; addEventListener('resize', size); const vv = window.visualViewport; if (vv) { vv.addEventListener('resize', fitView); vv.addEventListener('scroll', fitView); }
        c.unwire = () => { removeEventListener('pointerup', end); removeEventListener('pointercancel', end); document.removeEventListener('keydown', key, true); removeEventListener('resize', size); if (vv) { vv.removeEventListener('resize', fitView); vv.removeEventListener('scroll', fitView); } };
    }
    /* stays above a phone's keyboard */
    function fitView() { const vv = window.visualViewport; if (!o || !vv) return; const kb = innerHeight - vv.height * vv.scale > 80 && vv.scale < 1.05; o.root.style.setProperty('--vh', kb ? vv.height + 'px' : ''); o.root.style.setProperty('--vt', kb ? vv.offsetTop + 'px' : ''); o.root.classList.toggle('has-kb', kb); }

    /* ═════ closing ═════ */
    function close() { if (o) d.backableClose(NAME); }
    /* it was taken off the wall: the print drops away instead of flying back */
    function away() { if (o) { o.away = true; close(); } }
    /* at once and without a trace, for when Just Us locks */
    function closeNow() { if (!o) return; o.quick = true; if (o.full) o.full(); d.backableClose(NAME); }
    function gone() {
        const c = o; if (!c) return; if (c.capEdit) c.capEdit.blur(); if (c.rec && c.endRec) { c.endRec(false); if (!c.quick) showToast('The recording was stopped and not kept.'); } if (c.menu) c.menu(); c.C.closeQuick(); V.stop(); c.unwire(); if (c.media && c.media.pause) c.media.pause(); document.documentElement.classList.remove('oc-open');
        const el = c.spec.el(c.it); o = null;
        const done = () => { c.root.remove(); if (c.hidden) c.hidden.style.visibility = ''; const f = !c.quick && el && el.querySelector('[tabindex="0"]'); if (f && !o) f.focus({ preventScroll: true }); };
        if (el && el !== c.hidden) { if (c.hidden) c.hidden.style.visibility = ''; c.hidden = el; el.style.visibility = 'hidden'; }
        if (c.quick || c.C.calm()) { if (c.fly) c.fly.drop(); done(); return; } const f = c.away ? null : flight(c, el, 0); if (!f && c.fly) { c.fly.drop(); c.fly = null; c.print.style.visibility = ''; } c.root.classList.add('is-closing');
        if (f) { f.then((end) => { done(); end.land(); haptic(5); }); return; }
        c.print.animate(c.away ? [{ transform: 'none', opacity: 1 }, { transform: 'translateY(90px) rotate(7deg)', opacity: 0 }] : [{ transform: 'none', opacity: 1 }, { transform: 'translateY(26px) scale(.95)', opacity: 0 }], { duration: c.away ? 300 : 240, easing: 'ease-in', fill: 'forwards' }); setTimeout(done, c.away ? 300 : 240);
    }
    /* the lists were read again, or the other person just wrote something */
    function sync() {
        if (!o) return; const now = o.spec.list().find((x) => same(x, o.it)); if (now && now !== o.it) { o.it = now; } const el = o.spec.el(o.it); if (el && el !== o.hidden) hide(el); if (!o.capEdit && !V.recording()) drawWords(); drawTop();
    }
    return { show, close, away, closeNow, sync, full, isOpen: (table) => !!o && (!table || o.spec.table === table), item: () => o && o.it, forget: (table) => { for (const k of Array.from(drafts.keys())) if (k.startsWith(table + ':')) drafts.delete(k); } };
};
