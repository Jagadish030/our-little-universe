/* ─── Special Days ───
   Add a day, change it, and open it once its date has come. Until then
   only the one who made it can see what it is. A day gets a page of its own
   (our-day.html) from the photos, the letter and the look chosen here; the
   first two days have pages made by hand. The dates are worked out in
   js/special-days.js, which the castle and the gallery use too. */
window.createOluSpecialDays = function createOluSpecialDays(d) {
    'use strict';
    const { list, addBtn, supabase, cards: C, icon, showToast, haptic } = d, { h } = C, S = window.SpecialDays, M = window.SpecialPhotos, MOST = 16, TEXTS = ['title', 'blurb', 'message'], leaving = new Set();
    const EMOJI = ['💞', '🎂', '🎀', '🎉', '🌸', '💌', '✈️', '🏡'];
    const LOOKS = [['linen', 'Linen'], ['petal', 'Petal'], ['sage', 'Sage'], ['night', 'Night']];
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
        const act = !page || !known ? null : h('a', { class: 'sd-open', href: page, target: '_blank', rel: 'noopener', 'aria-label': open ? `Open ${it.title}` : `See how ${it.title} will look`, text: open ? 'open ✨' : 'see it' });
        return h('li', { class: 'special-day-item' + (open ? '' : ' locked') + (now ? ' is-today' : ''), 'data-id': it.id },
            h('span', { class: 'sd-emoji', 'aria-hidden': 'true', text: known ? it.emoji : '🔒' }),
            h('div', { class: 'sd-info' }, h('p', { class: 'sd-title', text: known ? it.title : 'A surprise is on the way' }), known && it.blurb ? h('p', { class: 'sd-blurb', text: it.blurb }) : null,
                h('p', { class: 'sd-when', text: when }), !open && known ? h('p', { class: 'sd-when', text: 'Only you can see what it is until then.' }) : null),
            h('div', { class: 'sd-acts' }, act, known && live ? h('button', { type: 'button', class: 'sd-edit', 'aria-label': `Change ${it.title}`, title: 'Change this day', html: icon('pencil'), onclick: () => edit(it) }) : null));
    }

    async function load() {
        if (!supabase) { draw(); return; }
        try {
            const { data, error } = await supabase.from(S.TABLE).select('*'); if (error) throw error; const got = []; M.use(supabase);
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
    /* small enough for the free storage, large enough to stay sharp on a full screen */
    async function ready(file) {
        const im = new Image(), u = URL.createObjectURL(file);
        try {
            im.src = u; await im.decode(); const k = Math.min(1, 2000 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
            const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); const blob = await new Promise((ok) => c.toBlob(ok, 'image/webp', .88)); if (!blob) throw new Error('no picture'); return { blob, w: c.width, h: c.height };
        } finally { URL.revokeObjectURL(u); }
    }
    /* the photos of a day, with a line under each, in the order they will be on its page */
    function album(from, told) {
        let l = from.map((x) => ({ ...x })); const gone = [], fresh = new Set(), box = h('ul', { class: 'sd-photos' }), pick = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true }), add = h('button', { type: 'button', class: 'sd-add-photo', onclick: () => pick.click() });
        const tool = (name, label, off, run) => { const b = h('button', { type: 'button', 'aria-label': label, title: label, html: icon(name), onclick: run }); b.disabled = off; return b; };
        const swap = (i, to) => { [l[i], l[to]] = [l[to], l[i]]; paint(); const b = box.children[to].querySelector(to < i ? '.sd-up' : '.sd-down'); (b.disabled ? box.children[to].querySelector('input') : b).focus({ preventScroll: true }); box.children[to].scrollIntoView({ block: 'nearest' }); };
        function paint() {
            box.replaceChildren(...l.map((x, i) => {
                const im = h('img', { alt: '' }), cap = h('input', { type: 'text', maxlength: 140, placeholder: 'A line under it (optional)', 'aria-label': `Line under photo ${i + 1}` }), up = tool('back', 'Earlier on the page', !i, () => swap(i, i - 1)), down = tool('back', 'Later on the page', i === l.length - 1, () => swap(i, i + 1));
                if (!x.url) x.url = x.blob ? Promise.resolve(URL.createObjectURL(x.blob)) : M.open(x.p); x.url.then((u) => { im.src = u; }, () => { x.url = null; im.alt = 'This photo could not be shown just now'; });
                cap.value = x.cap || ''; cap.addEventListener('input', () => { x.cap = cap.value; }); up.classList.add('sd-up'); down.classList.add('sd-down');
                return h('li', {}, h('span', { class: 'sd-thumb' }, im, i ? null : h('b', { text: 'cover' })), h('div', {}, cap, h('span', { class: 'sd-tools' }, up, down, tool('bin', `Take photo ${i + 1} off`, false, () => { l.splice(i, 1); if (x.p) gone.push(x.p); paint(); told(); }))));
            }));
            add.textContent = l.length ? 'Add more photos' : 'Choose photos'; add.disabled = l.length >= MOST;
        }
        pick.addEventListener('change', async () => {
            const files = [...pick.files]; pick.value = ''; let bad = 0; const over = Math.max(0, l.length + files.length - MOST); add.disabled = true; add.textContent = 'Getting them ready';
            for (const f of files.slice(0, files.length - over)) try { l.push({ ...(await ready(f)), cap: '' }); } catch (e) { bad++; } paint(); told(bad ? `${bad === 1 ? 'One photo' : bad + ' photos'} could not be opened. A photo saved as JPG or PNG always works.` : over ? `A day holds ${MOST} photos, so ${over} did not fit.` : '');
        });
        paint();
        return { el: h('div', { class: 'sd-album', role: 'group', 'aria-label': 'Photos' }, box, add, pick), get: () => l, count: () => l.length,
            /* sends what is new; one that is already there is not sent again when a try failed half way */
            async send(id, step) { const wait = l.filter((x) => !x.p); for (let i = 0; i < wait.length; i++) { step(i + 1, wait.length); wait[i].p = await M.add(id, wait[i].blob); fresh.add(wait[i].p); } return l.map((x) => ({ p: x.p, w: x.w, h: x.h, cap: (x.cap || '').trim() })); },
            /* after saving: files taken off go for good. Left without saving: files sent for nothing go */
            tidy(saved) { const out = saved ? gone : [...fresh]; if (!saved) l.forEach((x) => { if (fresh.has(x.p)) delete x.p; }); if (out.length) M.drop(out).catch((e) => console.error('special day files', e)); } };
    }

    function edit(it) {
        if (sheet) return; haptic(10);
        const from = it || draft || { emoji: EMOJI[0], title: '', blurb: '', message: '', unlock_date: '', every_year: true, look: '', photos: [], id: crypto.randomUUID() }, id = from.id, hand = !!it && !!S.page(it) && !S.made(it);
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
        /* what its page will have; a page made by hand keeps its own */
        let pics = null, look = '', stuck = false; const looks = h('div', { class: 'sd-looks', role: 'group', 'aria-label': 'Look of the page' }), slot = h('div', { class: 'sd-slot' }), tag = (t) => h('p', { class: 'sd-tag', text: t });
        const dye = () => looks.replaceChildren(...LOOKS.map(([k, name]) => h('button', { type: 'button', class: 'is-' + k + (k === look ? ' active' : ''), 'aria-pressed': String(k === look), onclick: () => { look = k; dye(); } }, h('i', {}), h('span', { text: name }))));
        const fill = (o) => { look = LOOKS.some((x) => x[0] === o.look) ? o.look : LOOKS[0][0]; dye(); pics = album(o.photos || [], (t) => { note.textContent = t || ''; }); slot.replaceChildren(tag(`Photos (up to ${MOST})`), pics.el, tag('Look of the page'), looks); };
        function fetchPage() { stuck = false; slot.replaceChildren(h('p', { class: 'sd-says', text: 'Getting its photos' })); M.day(id).then(fill, (e) => { console.error('special day', e); stuck = true; slot.replaceChildren(h('p', { class: 'sd-says', text: 'Its photos could not be loaded just now. They are safe, and the rest can still be changed.' }), h('button', { type: 'button', class: 'sd-add-photo', text: 'Try again', onclick: fetchPage })); }); }
        const bin = it ? h('button', { type: 'button', class: 'sd-remove', text: 'Remove this day', onclick: () => { done = true; shut(); remove(it); } }) : null;
        const form = h('form', { class: 'ws-body sd-form', novalidate: true }, h('h3', { text: it ? 'Change this day' : 'A new special day' }), field('Name of the day', title), field('Date', date),
            h('label', { class: 'later-row sd-yearly' }, yearly, h('span', { text: 'Comes back every year' })), says,
            h('div', { class: 'sd-emojis', role: 'group', 'aria-label': 'Emoji' }, picks, own), field('A short line under the name (optional)', blurb),
            hand ? h('p', { class: 'sd-says', text: 'This day has a page made by hand, and it stays as it is. Here you can change its name, date and line.' }) : [field('A letter on its page (optional)', message), slot], note, save, bin);
        if (!hand) { if (it) fetchPage(); else fill(from); }
        const values = () => ({ emoji, title: title.value.trim(), blurb: blurb.value.trim(), message: message.value.trim(), unlock_date: date.value, every_year: yearly.checked, ...(pics ? { look, photos: pics.get(), id } : { id }) });
        form.addEventListener('input', () => { note.textContent = ''; });
        form.addEventListener('submit', async (e) => {
            e.preventDefault(); if (busy) return; const v = values(), miss = !v.title ? [title, 'Give the day a name.'] : !v.unlock_date || date.validity.badInput ? [date, 'Choose a date.'] : null;
            if (miss) { note.textContent = miss[1]; miss[0].focus(); return; }
            if (!hand && !pics && !stuck) { note.textContent = 'Its photos are still coming. One moment.'; return; }
            busy = true; save.disabled = true; note.textContent = ''; const said = save.textContent;
            try {
                const out = { emoji: v.emoji, title: v.title, blurb: v.blurb, message: v.message, unlock_date: v.unlock_date, every_year: v.every_year };
                if (pics) {
                    const photos = await pics.send(id, (i, n) => { save.textContent = `Saving photo ${i} of ${n}`; }), full = photos.length > 0 || !!v.message; save.textContent = 'Saving';
                    if (full) await M.saveDay(id, { look, photos }); else if (it && S.made(it)) await M.dropDay(id); out.page = full ? S.OURS : null;
                }
                for (const k of TEXTS) out[k] = v[k] ? (C.vaultReady() ? await window.vaultEncryptText(v[k]) : v[k]) : null;
                const q = it ? supabase.from(S.TABLE).update(out).eq('id', it.id) : supabase.from(S.TABLE).insert({ ...out, id, author: Number(C.me()) });
                const { data, error } = await q.select().single(); if (error) throw error;
                days = days.filter((x) => x.id !== data.id).concat({ ...data, title: v.title, blurb: v.blurb, message: v.message }); done = true; if (pics) pics.tidy(true); draw(); haptic(12); if (sheet && sheet.contains(form)) shut();
                showToast(it ? 'Your changes are saved.' : v.unlock_date > S.today() ? `Added. It opens on ${nice(v.unlock_date)}.` : 'Your special day is added.');
            } catch (err) { console.error('special day', err); note.textContent = 'This was not saved. Your words are still here, so check your connection and try again.'; }
            busy = false; save.disabled = false; save.textContent = said;
        });
        /* closed by accident: a new day is still there when you come back */
        const shut = show(it ? `Change ${it.title}` : 'A new special day', form, () => { if (busy) { /* it finishes by itself */ return; } if (!done && pics) pics.tidy(false); if (!it) draft = done ? null : values(); });
        title.focus({ preventScroll: true });
    }
    function remove(it) {
        leaving.add(it.id); draw(); haptic(8);
        const t = setTimeout(async () => {
            try { const { error } = await supabase.from(S.TABLE).delete().eq('id', it.id); if (error) throw error; days = days.filter((x) => x.id !== it.id); leaving.delete(it.id); if (S.made(it)) M.day(it.id).then(async (o) => { await M.drop(o.photos.map((x) => x.p)); await M.dropDay(it.id); }).catch((e) => console.error('special day files', e)); }
            catch (e) { console.error(e); leaving.delete(it.id); draw(); sorry('That day was not removed.'); }
        }, 6000);
        showToast('Special day removed.', { actionLabel: 'Undo', duration: 5600, onAction: () => { clearTimeout(t); leaving.delete(it.id); draw(); } });
    }
    addBtn.addEventListener('click', () => edit(null));
    return { load, draw };
};
