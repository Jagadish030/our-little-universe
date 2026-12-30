/* ─── Finding things in the chat ───
   One list, used twice: the results under the search bar, and the page of
   pinned messages. It can be narrowed to photos, voices, links or one person. */
window.createOluChatFind = function createOluChatFind(d) {
    'use strict';
    const { K, me, partnerName, preview, hasPhoto, hasVoice, photoUrl, voice, isOld } = d, { ICONS, escapeHtml, formatText } = K;
    const TALK = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5.500 5h13A1.500 1.500 0 0 1 20 6.500v9a1.500 1.500 0 0 1-1.500 1.500H11l-4.500 3.500V17h-1A1.500 1.500 0 0 1 4 15.500v-9A1.500 1.500 0 0 1 5.500 5Z"/></svg>';
    const LINK = /\b(?:https?:\/\/|www\.)[^\s<>"']/i, STEP = 60;
    const KINDS = [['all', 'All', () => true], ['photo', 'Photos', hasPhoto], ['voice', 'Voice', hasVoice], ['link', 'Links', (m) => LINK.test(m.content_text || '')]];
    const make = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
    const month = (t) => new Date(t).toLocaleDateString([], { month: 'long', year: 'numeric' });
    const when = (t) => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short' }) + ', ' + new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    /* the day an unpinned message is deleted for good */
    const goes = (t) => { const x = new Date(t); x.setMonth(x.getMonth() + 1); return x.toLocaleDateString([], { day: 'numeric', month: 'short' }); };

    /* long messages are cut so that the word you looked for is in sight */
    function cut(text, q) {
        if (text.length < 260) return text; const at = q ? text.toLowerCase().indexOf(q.toLowerCase()) : 0; if (at < 160) return text; const from = text.indexOf(' ', at - 70); return '… ' + text.slice(from > 0 && from < at ? from + 1 : at - 70);
    }

    /* o: { empty(q, kind), onGo(m), onPin(m, on) } */
    return function list(o) {
        const el = make('div', 'chat-find-box'), chips = make('div', 'chat-find-chips'), body = make('div', 'chat-find-list'); el.append(chips, body); chips.setAttribute('role', 'group'); chips.setAttribute('aria-label', 'Show only');
        let rows = [], q = '', kind = 'all', who = '', shown = [], drawn = 0, lastMonth = '', busy = false;
        const seen = new IntersectionObserver((l) => l.forEach((e) => {
            if (!e.isIntersecting) return; seen.unobserve(e.target); const t = e.target;
            if (t === more) { draw(); return; } if (t.prepareVoice) { t.prepareVoice(); return; }
            photoUrl(t._m).then((url) => { if (!url) { t.classList.add('gone'); return; } const i = make('img'); i.alt = ''; i.draggable = false; i.onload = () => t.classList.add('ready'); i.onerror = () => { i.remove(); t.classList.add('gone'); }; i.src = url; t.append(i); });
        }), { rootMargin: '400px 0px' });
        const more = make('div', 'chat-find-more');

        const chip = (label, on, act) => { const b = make('button', 'chat-find-chip' + (on ? ' on' : '')); b.type = 'button'; b.textContent = label; b.setAttribute('aria-pressed', String(on)); b.addEventListener('click', act); return b; };
        function paintChips() {
            chips.replaceChildren(...KINDS.filter(([k, , f]) => k === 'all' || k === kind || rows.some(f)).map(([k, label]) => chip(label, k === kind, () => { kind = k; paint(); })),
                make('i'), ...[[me(), 'You'], [d.partner(), partnerName()]].map(([w, label]) => chip(label, who === w, () => { who = who === w ? '' : w; paint(); })));
        }
        function pinBtn(m) {
            const b = make('button', 'chat-find-act', ICONS.pin + `<span>${m.pinned ? 'Unpin' : isOld(m) ? 'Keep it' : 'Pin'}</span>`); b.type = 'button'; b.classList.toggle('on', !!m.pinned);
            b.addEventListener('click', async () => { b.disabled = true; await o.onPin(m, !m.pinned, () => { if (!el.isConnected) return; if (!rows.includes(m)) rows.push(m); paint(); }); if (!el.isConnected) return; if (o.pinnedOnly && !m.pinned) { rows = rows.filter((x) => x !== m); paint(); } else { const at = b.closest('.chat-find-item, .chat-find-cell'); if (at) at.replaceWith(item(m)); } }); return b;
        }
        function photo(m, cls) { const p = make('button', 'chat-find-photo ' + cls); p.type = 'button'; p._m = m; p.setAttribute('aria-label', `Open the photo from ${m.sender === me() ? 'you' : partnerName()}, ${when(m.created_at)}`); p.addEventListener('click', () => o.onPhoto(m, p)); seen.observe(p); return p; }
        function item(m) {
            const leaving = !m.pinned && isOld(m), it = make('article', 'chat-find-item' + (m.sender === me() ? ' mine' : '')), head = make('div', 'chat-find-head', `<b>${escapeHtml(m.sender === me() ? 'You' : partnerName())}</b><time>${escapeHtml(when(m.created_at))}</time>`); it.append(head);
            const row = make('div', 'chat-find-row'), words = make('div', 'chat-find-words'); if (hasPhoto(m)) row.append(photo(m, 'small')); row.append(words); it.append(row);
            if (hasVoice(m)) { const v = voice(m); words.append(v); seen.observe(v); }
            if (m.content_text) { const p = make('p', '', formatText(cut(m.content_text, q), q, false)); words.append(p); } else if (!hasVoice(m) && !hasPhoto(m)) words.append(make('p', 'soft', escapeHtml(preview(m))));
            if (leaving) words.append(make('small', '', `Goes for good on ${escapeHtml(goes(m.created_at))}`));
            const foot = make('div', 'chat-find-foot'); foot.append(pinBtn(m));
            if (!leaving) { const g = make('button', 'chat-find-act', TALK + '<span>Show in chat</span>'); g.type = 'button'; g.addEventListener('click', () => o.onGo(m)); foot.append(g); }
            it.append(foot); return it;
        }
        function draw() {
            if (busy) return; busy = true; more.remove(); const grid = kind === 'photo' && !q;
            for (const m of shown.slice(drawn, drawn + STEP)) {
                const mm = month(m.created_at); if (mm !== lastMonth) { lastMonth = mm; body.append(make('h4', '', escapeHtml(mm))); if (grid) body.append(make('div', 'chat-find-grid')); }
                if (grid) body.lastElementChild.append(photo(m, 'cell')); else body.append(item(m));
            }
            drawn = Math.min(shown.length, drawn + STEP); if (drawn < shown.length) { body.append(more); seen.observe(more); } busy = false;
        }
        function paint() {
            const t = q.toLowerCase(), f = (KINDS.find((x) => x[0] === kind) || KINDS[0])[2];
            shown = rows.filter((m) => f(m) && (!who || m.sender === who) && (!t || (m.content_text || '').toLowerCase().includes(t))).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
            paintChips(); body.querySelectorAll('.chat-voice').forEach((v) => v.stopVoice && v.stopVoice()); body.replaceChildren(); body.scrollTop = 0; drawn = 0; lastMonth = '';
            if (shown.length) draw(); else body.append(make('p', 'chat-list-empty', escapeHtml(o.empty(q, kind, who)))); if (o.onCount) o.onCount(shown.length);
        }
        return { el, get shown() { return shown; }, set(l) { rows = l; paint(); }, find(text) { q = text.trim(); paint(); }, reset() { q = ''; kind = 'all'; who = ''; },
            stop() { seen.disconnect(); body.querySelectorAll('.chat-voice').forEach((v) => v.stopVoice && v.stopVoice()); } };
    };
};
