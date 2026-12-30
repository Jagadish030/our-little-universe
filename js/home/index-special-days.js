/* ─── Special Days ───
   Add a day, change it, and open it once its date has come. Until then
   only the one who made it can see what it is. The dates are worked out
   in js/special-days.js, which the castle uses too. */
window.createOluSpecialDays = function createOluSpecialDays(d) {
    'use strict';
    const { list, addBtn, supabase, cards: C, icon, showToast, haptic } = d, { h } = C, S = window.SpecialDays, TEXTS = ['title', 'blurb', 'message'], leaving = new Set();
    const EMOJI = ['💞', '🎂', '🎀', '🎉', '🌸', '💌', '✈️', '🏡'];
    let days = [], sheet = null, live = false, draft = null;
    const sorry = (what, again) => showToast(`${what} Check your connection.`, { type: 'error', duration: 8000, ...(again ? { actionLabel: 'Try again', onAction: again } : {}) });
    /* a device that has not said who it is yet is shown no surprises */
    const mine = (it) => !!d.getIdentity() && Number(it.author || 1) === Number(C.me());
    const nice = (key, year) => new Date(key + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'long', ...(year ? { year: 'numeric' } : {}) });
    function away(key) { const n = S.daysTo(key); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`; }

    /* ── the list ── */
    function draw() {
        const l = S.sort(days.filter((x) => !leaving.has(x.id)));
        list.replaceChildren(...l.map(row));
        if (!l.length) list.append(h('li', { class: 'wish-none', text: live ? 'No special days yet. Which one comes first?' : 'Your special days could not be opened just now.' }));
    }
    function row(it) {
        const open = S.isOpen(it), known = open || mine(it), next = S.next(it), now = next === S.today(), page = S.page(it);
        const when = !open ? `Opens on ${nice(it.unlock_date, true)}, ${away(it.unlock_date)}` : now ? (it.every_year ? 'Today, and every year' : 'Today') : next ? `Every year on ${nice(it.unlock_date)}, ${away(next)}` : nice(it.unlock_date, true);
        const act = !open ? null : page ? h('a', { class: 'sd-open', href: page, target: '_blank', rel: 'noopener', 'aria-label': `Open ${it.title}`, text: 'open ✨' })
            : it.message ? h('button', { type: 'button', class: 'sd-open', 'aria-label': `Open ${it.title}`, text: 'open ✨', onclick: () => read(it) }) : null;
        return h('li', { class: 'special-day-item' + (open ? '' : ' locked') + (now ? ' is-today' : ''), 'data-id': it.id },
            h('span', { class: 'sd-emoji', 'aria-hidden': 'true', text: known ? it.emoji : '🔒' }),
            h('div', { class: 'sd-info' }, h('p', { class: 'sd-title', text: known ? it.title : 'A surprise is on the way' }), known && it.blurb ? h('p', { class: 'sd-blurb', text: it.blurb }) : null,
                h('p', { class: 'sd-when', text: when }), !open && known ? h('p', { class: 'sd-when', text: 'Only you can see what it is until then.' }) : null),
            h('div', { class: 'sd-acts' }, act, known && live ? h('button', { type: 'button', class: 'sd-edit', 'aria-label': `Change ${it.title}`, title: 'Change this day', html: icon('pencil'), onclick: () => edit(it) }) : null));
    }

    async function load() {
        if (!supabase) { draw(); return; }
        try {
            const { data, error } = await supabase.from(S.TABLE).select('*'); if (error) throw error; const got = [];
            for (const r of data || []) {
                /* what is still a surprise for you is not even opened here */
                try { if (S.isOpen(r) || mine(r)) for (const k of TEXTS) if (r[k]) r[k] = await window.resolveDecryptedText(r[k]); got.push(r); } catch (e) { console.error('Could not open a special day', r && r.id, e); }
            }
            days = got; if (!live) { live = true; listen(); }
        } catch (e) {
            console.error('special days', e);
            sorry('Your special days could not be loaded.', load);
        }
        addBtn.classList.toggle('hidden', !live); draw();
    }
    function listen() {
        supabase.channel('extras-' + S.TABLE).on('postgres_changes', { event: '*', schema: 'public', table: S.TABLE }, () => { if (d.showing()) load(); }).subscribe();
    }

    /* ── one sheet for reading and for writing ── */
    function show(label, body, onShut) {
        const was = document.activeElement, shut = () => d.backableClose('specialday');
        const root = h('div', { class: 'ws', role: 'dialog', 'aria-modal': 'true', 'aria-label': label }, h('div', { class: 'ws-card' }, h('button', { type: 'button', class: 'ws-x', 'aria-label': 'Close', html: icon('close'), onclick: shut }), body));
        /* a drag that began in the text and ended outside must not close it */
        let down = null; root.addEventListener('pointerdown', (e) => { down = e.target; }); root.addEventListener('click', (e) => { if (e.target === root && down === root) shut(); });
        const key = (e) => {
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); return; } if (e.key !== 'Tab') return;
            const f = [...root.querySelectorAll('button, input, textarea')].filter((x) => !x.disabled && x.offsetParent), i = f.indexOf(document.activeElement);
            if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
        };
        document.body.append(root); sheet = root; document.addEventListener('keydown', key, true);
        d.openBackable('specialday', () => {
            document.removeEventListener('keydown', key, true); sheet = null; if (onShut) onShut(); root.classList.add('leaving'); setTimeout(() => root.remove(), 200);
            if (was && was.isConnected) was.focus({ preventScroll: true });
        });
        return shut;
    }
    function read(it) {
        if (sheet) return; haptic(10);
        show(it.title, h('div', { class: 'ws-body' }, h('span', { class: 'sd-big', 'aria-hidden': 'true', text: it.emoji }), h('h3', { text: it.title }), h('p', { class: 'sd-letter', text: it.message }), h('p', { class: 'ws-ask', text: `From ${C.LETTER(it.author || 1)}` })));
        sheet.querySelector('.ws-x').focus({ preventScroll: true });
    }

    function edit(it) {
        if (sheet) return; haptic(10);
        const from = it || draft || { emoji: EMOJI[0], title: '', blurb: '', message: '', unlock_date: '', every_year: true };
        let emoji = from.emoji || EMOJI[0], busy = false, done = false;
        const field = (label, el) => h('label', { class: 'sd-field' }, h('span', { text: label }), el);
        const date = h('input', { type: 'date', required: true, max: '2099-12-31' }), title = h('input', { type: 'text', maxlength: 60, required: true }), blurb = h('input', { type: 'text', maxlength: 120 });
        const message = h('textarea', { rows: 5, maxlength: 4000 }), yearly = h('input', { type: 'checkbox' }), own = h('input', { type: 'text', class: 'sd-own', maxlength: 16, 'aria-label': 'Your own emoji', placeholder: '+' });
        date.value = from.unlock_date || ''; title.value = from.title || ''; blurb.value = from.blurb || ''; message.value = from.message || ''; yearly.checked = !!from.every_year;
        const picks = EMOJI.map((x) => h('button', { type: 'button', text: x, 'aria-label': x, onclick: () => { emoji = x; own.value = ''; mark(); } }));
        const mark = () => { picks.forEach((b) => { const on = b.textContent === emoji; b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on)); }); own.classList.toggle('active', !EMOJI.includes(emoji)); };
        if (!EMOJI.includes(emoji)) own.value = emoji; own.addEventListener('input', () => { emoji = own.value.trim() || EMOJI[0]; mark(); }); mark();
        const says = h('p', { class: 'sd-says', role: 'status' }), note = h('p', { class: 'ws-note', role: 'alert' });
        const tell = () => {
            const k = date.value, every = yearly.checked ? ' It comes back every year.' : '';
            says.textContent = !k ? '' : k > S.today() ? `It opens on ${nice(k, true)}. Until then ${C.LETTER(C.them())} only sees that a surprise is on the way.${every}` : `This date has come, so it is open straight away.${every}`;
        };
        date.addEventListener('input', tell); yearly.addEventListener('change', tell); tell();
        const save = h('button', { type: 'submit', class: 'add-btn ws-main', text: it ? 'Save changes' : 'Add this day' });
        const bin = it ? h('button', { type: 'button', class: 'sd-remove', text: 'Remove this day', onclick: () => { done = true; shut(); remove(it); } }) : null;
        const form = h('form', { class: 'ws-body sd-form', novalidate: true }, h('h3', { text: it ? 'Change this day' : 'A new special day' }), field('Name of the day', title), field('Date', date),
            h('label', { class: 'later-row sd-yearly' }, yearly, h('span', { text: 'Comes back every year' })), says,
            h('div', { class: 'sd-emojis', role: 'group', 'aria-label': 'Emoji' }, picks, own), field('A short line under the name (optional)', blurb),
            it && S.page(it) ? null : field('A message to open on the day (optional)', message), note, save, bin);
        const values = () => ({ emoji, title: title.value.trim(), blurb: blurb.value.trim(), message: message.value.trim(), unlock_date: date.value, every_year: yearly.checked });
        form.addEventListener('input', () => { note.textContent = ''; });
        form.addEventListener('submit', async (e) => {
            e.preventDefault(); if (busy) return; const v = values(), miss = !v.title ? [title, 'Give the day a name.'] : !v.unlock_date || date.validity.badInput ? [date, 'Choose a date.'] : null;
            if (miss) { note.textContent = miss[1]; miss[0].focus(); return; }
            busy = true; save.disabled = true; note.textContent = '';
            try {
                const out = { ...v }; for (const k of TEXTS) out[k] = v[k] ? (C.vaultReady() ? await window.vaultEncryptText(v[k]) : v[k]) : null;
                const q = it ? supabase.from(S.TABLE).update(out).eq('id', it.id) : supabase.from(S.TABLE).insert({ ...out, author: Number(C.me()) });
                const { data, error } = await q.select().single(); if (error) throw error;
                days = days.filter((x) => x.id !== data.id).concat({ ...data, ...v }); done = true; draw(); haptic(12); if (sheet && sheet.contains(form)) shut();
                showToast(it ? 'Your changes are saved.' : v.unlock_date > S.today() ? `Added. It opens on ${nice(v.unlock_date)}.` : 'Your special day is added.');
            } catch (err) { console.error('special day', err); note.textContent = 'This was not saved. Your words are still here, so check your connection and try again.'; }
            busy = false; save.disabled = false;
        });
        /* closed by accident: a new day is still there when you come back */
        const shut = show(it ? `Change ${it.title}` : 'A new special day', form, () => { if (!it) draft = done ? null : values(); });
        title.focus({ preventScroll: true });
    }
    function remove(it) {
        leaving.add(it.id); draw(); haptic(8);
        const t = setTimeout(async () => {
            try { const { error } = await supabase.from(S.TABLE).delete().eq('id', it.id); if (error) throw error; days = days.filter((x) => x.id !== it.id); leaving.delete(it.id); }
            catch (e) { console.error(e); leaving.delete(it.id); draw(); sorry('That day was not removed.'); }
        }, 6000);
        showToast('Special day removed.', { actionLabel: 'Undo', duration: 5600, onAction: () => { clearTimeout(t); leaving.delete(it.id); draw(); } });
    }
    addBtn.addEventListener('click', () => edit(null));
    return { load, draw };
};
