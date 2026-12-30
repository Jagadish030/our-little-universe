/* ─── Our Bucket List ───
   Ticking a wish asks for a photo of it, and that photo joins your
   polaroids. Nothing is thrown away without a few seconds to undo it. */
window.createOluWishes = function createOluWishes(d) {
    'use strict';
    const { list, form, input, bar, supabase, cards: C, icon, showToast, haptic } = d, { h } = C, TABLE = 'bucket_list', leaving = new Set();
    let wishes = [], loaded = false, sheet = null, pins = 0;
    const seen = () => 'seen_by_' + C.LETTER(C.me()).toLowerCase(), sorry = (what, again) => showToast(`${what} Check your connection.`, { type: 'error', duration: 8000, ...(again ? { actionLabel: 'Try again', onAction: again } : {}) });
    async function write(it, patch) { try { const { error } = await supabase.from(TABLE).update(patch).eq('id', it.id); if (error) throw error; return true; } catch (e) { console.error('wish', e); return false; } }
    const photoOf = (it) => (it.memory_id ? d.photos().find((p) => String(p.id) === String(it.memory_id)) : null);

    /* ── the list: what is still to do, then what you have done ── */
    function draw(just) {
        const l = wishes.filter((w) => !leaving.has(w.id)), done = l.filter((w) => w.completed).sort((a, b) => String(b.completed_at || b.created_at).localeCompare(String(a.completed_at || a.created_at))), todo = l.filter((w) => !w.completed);
        list.replaceChildren(...todo.map((w) => row(w, just)), ...(done.length ? [h('li', { class: 'wish-done-h', role: 'presentation' }, h('span', { text: 'Done together' }))] : []), ...done.map((w) => row(w, just)));
        if (!l.length) list.append(h('li', { class: 'wish-none', text: loaded ? 'No wishes yet. What would you love to do together?' : 'Opening your list' }));
        bar.classList.toggle('hidden', !l.length); bar.querySelector('span').textContent = `${done.length} of ${l.length} done`; bar.querySelector('i').style.width = (l.length ? done.length / l.length * 100 : 0) + '%';
    }
    function row(it, just) {
        const p = photoOf(it), by = C.LETTER(it.author || 1), when = it.completed && it.completed_at ? 'Done ' + C.fmtDate(it.completed_at) : `${by}'s wish, ${C.fmtDate(it.created_at)}`;
        const tick = h('button', { type: 'button', class: 'wish-tick', role: 'checkbox', 'aria-checked': String(!!it.completed), 'aria-label': `${it.completed ? 'Done' : 'Not done yet'}: ${it.item}`, html: icon('check'), onclick: () => (it.completed ? untick(it) : ask(it)) });
        const li = h('li', { class: 'wish' + (it.completed ? ' is-done' : '') + (just === it.id ? ' is-just' : ''), 'data-id': it.id }, tick, h('div', { class: 'wish-words' }, h('p', { text: it.item }), h('small', { text: when })),
            p && !d.waiting(p) ? h('button', { type: 'button', class: 'wish-photo', 'aria-label': 'Open the photo of this wish', onclick: () => d.openMemory(p) }, h('img', { src: p.src, alt: '', loading: 'lazy' })) : null, h('button', { type: 'button', class: 'wish-bin', 'aria-label': 'Remove this wish: ' + it.item, title: 'Remove', html: icon('close'), onclick: () => remove(it) }));
        d.wireNewItemCloud(li, it, { seenField: seen(), scope: 'bucket', onMarkSeen: () => { it[seen()] = true; if (supabase) supabase.from(TABLE).update({ [seen()]: true }).eq('id', it.id).then(() => {}); } }); return li;
    }

    async function load() {
        if (!supabase) return; try {
            const { data, error } = await supabase.from(TABLE).select('*').order('created_at', { ascending: false }); if (error) throw error; const next = [];
            for (const r of data || []) { try { r.item = await window.resolveDecryptedText(r.item); next.push(r); } catch (e) { console.error('Could not open a wish', r && r.id, e); } } wishes = next; loaded = true; draw();
        } catch (e) { console.error(e); sorry('Your bucket list could not be opened.', load); }
    }
    let adding = false;
    form.addEventListener('submit', async (e) => {
        e.preventDefault(); const text = input.value.trim(); if (!supabase || adding || !text) return; adding = true; haptic(12); const who = Number(d.author());
        try { const { data, error } = await supabase.from(TABLE).insert({ item: C.vaultReady() ? await window.vaultEncryptText(text) : text, author: who, seen_by_j: who === 1, seen_by_m: who === 2 }).select().single(); if (error) throw error; if (!wishes.some((w) => w.id === data.id)) wishes.unshift({ ...data, item: text }); if (input.value.trim() === text) input.value = ''; draw(data.id); }
        catch (err) { console.error(err); sorry('That wish was not added. Your words are still in the box.'); } adding = false;
    });

    function remove(it) {
        leaving.add(it.id); draw(); haptic(8); const t = setTimeout(async () => { try { const { error } = await supabase.from(TABLE).delete().eq('id', it.id); if (error) throw error; wishes = wishes.filter((w) => w.id !== it.id); leaving.delete(it.id); } catch (e) { console.error(e); leaving.delete(it.id); draw(); sorry('That wish could not be removed, so it is back on the list.'); } }, 6000);
        showToast('Wish removed.', { actionLabel: 'Undo', duration: 5600, onAction: () => { clearTimeout(t); leaving.delete(it.id); draw(it.id); } });
    }
    async function untick(it) { const was = [it.completed, it.completed_at, it.memory_id]; Object.assign(it, { completed: false, completed_at: null, memory_id: null }); haptic(8); draw(it.id); if (!await write(it, { completed: false, completed_at: null, memory_id: null })) { [it.completed, it.completed_at, it.memory_id] = was; draw(); sorry('That was not saved.'); } }
    async function finish(it, memory) {
        const patch = { completed: true, completed_at: new Date().toISOString(), memory_id: memory ? memory.id : null }; Object.assign(it, patch); draw(it.id); party(it);
        const put = async () => { if (await write(it, patch)) return true; if (!memory) { Object.assign(it, { completed: false, completed_at: null }); draw(); } sorry('The tick was not saved.', async () => { Object.assign(it, patch); draw(); await put(); }); return false; }; return put();
    }

    /* paper hearts and confetti, once, from the wish itself */
    function party(it) {
        haptic([20, 40, 20, 40, 30]); const li = list.querySelector(`[data-id="${it.id}"]`); if (!li) return; li.scrollIntoView({ block: 'center', behavior: C.calm() ? 'auto' : 'smooth' }); if (C.calm()) return;
        setTimeout(() => { const now = list.querySelector(`[data-id="${it.id}"]`); if (!now) return; const r = now.getBoundingClientRect(), cols = ['#d98a93', '#a8b89c', '#e7c07a', '#f3d9cf', '#bd5866']; for (let i = 0; i < 30; i++) { const s = h('span', { class: 'wish-bit' + (i % 4 ? '' : ' is-heart'), 'aria-hidden': 'true', html: i % 4 ? '' : icon('heart-full') }); s.style.cssText = `left:${r.left + 24 + Math.random() * (r.width - 48)}px;top:${r.top + r.height / 2}px;--c:${cols[i % 5]}`; document.body.append(s); const x = (Math.random() - .5) * 150, up = 70 + Math.random() * 110, z = Math.random() * 720 - 360;
            s.animate([{ transform: 'translate(0,0) rotate(0) scale(.4)', opacity: 1 }, { transform: `translate(${x * .7}px,${-up}px) rotate(${z * .5}deg) scale(1)`, opacity: 1, offset: .32, easing: 'cubic-bezier(.4,0,.7,.6)' }, { transform: `translate(${x}px,${120 + Math.random() * 120}px) rotate(${z}deg) scale(.9)`, opacity: 0 }], { duration: 1500 + Math.random() * 700, delay: i * 9, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'backwards' }).onfinish = () => s.remove(); } }, 320);
    }

    /* ── "you did it": a photo, or just the tick ── */
    function ask(it) {
        if (sheet) return; haptic(10); let file = null, url = '', busy = false; const was = document.activeElement, pick = h('input', { type: 'file', accept: 'image/*', class: 'hidden', onchange: () => { const f = pick.files[0]; pick.value = ''; if (f) show(f); } }), body = h('div', { class: 'ws-body' });
        const root = h('div', { class: 'ws', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'You did it', onclick: (e) => { if (e.target === root && !busy) shut(); } }, h('div', { class: 'ws-card' }, h('button', { type: 'button', class: 'ws-x', 'aria-label': 'Close', html: icon('close'), onclick: () => { if (!busy) shut(); } }), body, pick)), shut = () => d.backableClose('wish');
        function first() { body.replaceChildren(h('h3', { text: 'You did it!' }), h('p', { class: 'ws-wish', text: it.item }), h('p', { class: 'ws-ask', text: 'Do you have a photo of it? It joins your polaroids.' }), h('button', { type: 'button', class: 'add-btn ws-main', html: icon('image'), onclick: () => pick.click() }, h('span', { text: 'Add a photo' })), h('button', { type: 'button', class: 'quiet-btn', onclick: () => { shut(); finish(it, null); } }, h('span', { text: 'Just tick it off' }))); }
        function show(f) {
            file = f; if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(f); const cap = h('textarea', { class: 'ws-cap', rows: 2, maxlength: 120, 'aria-label': 'Caption' }); cap.value = it.item.slice(0, 120); const note = h('p', { class: 'ws-note', role: 'status' }), main = h('button', { type: 'button', class: 'add-btn ws-main', html: icon('pin'), onclick: go }, h('span', { text: 'Pin it to our wall' })), other = h('button', { type: 'button', class: 'quiet-btn', onclick: () => pick.click() }, h('span', { text: 'Choose another photo' }));
            const img = h('img', { src: url, alt: 'The photo you chose' }); img.addEventListener('error', () => { note.textContent = 'That picture could not be opened. Try another one.'; main.disabled = true; }); body.replaceChildren(h('div', { class: 'ws-print' }, h('span', { class: 'oc-tape', 'aria-hidden': 'true' }), img, cap), note, main, other); if (!C.calm()) body.firstChild.animate([{ transform: 'translateY(-30px) rotate(-5deg)', opacity: 0 }, { transform: 'rotate(-1.5deg)', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
            async function go() {
                if (busy) return; busy = true; main.disabled = other.disabled = cap.disabled = true; note.textContent = 'Pinning your photo'; let m = null; const n = ++pins;
                try { m = await d.pin(file, cap.value.trim()); } catch (e) { console.error('Could not pin the photo of a wish', e); } busy = false; if (n !== pins) return;
                if (!m) { main.disabled = other.disabled = cap.disabled = false; note.textContent = 'The photo was not uploaded. It is still here, so check your connection and try again.'; return; } if (sheet === root) shut(); if (await finish(it, m)) showToast('Pinned with your polaroids.', { actionLabel: 'See it', duration: 6000, onAction: () => d.openMemory(m) });
            }
        }
        const key = (e) => { if (e.key === 'Escape' && !busy) { e.preventDefault(); e.stopPropagation(); shut(); } else if (e.key === 'Tab') { const f = Array.from(root.querySelectorAll('button, textarea')).filter((x) => !x.disabled), i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } };
        first(); document.body.append(root); sheet = root; document.addEventListener('keydown', key, true); d.openBackable('wish', () => { document.removeEventListener('keydown', key, true); sheet = null; root.classList.add('leaving'); setTimeout(() => { root.remove(); if (url) URL.revokeObjectURL(url); }, 200); if (was && was.isConnected) was.focus({ preventScroll: true }); }); root.querySelector('.ws-main').focus({ preventScroll: true });
    }
    return { load, draw };
};
