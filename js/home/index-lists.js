/* ═══════════════════════════════════════════════════════════
   The lists you choose from. One look for every section, instead of the
   phone's own grey list:
     OluLists.menu(el, pick)     the sort button on a wall (.photo-sort-menu)
     OluLists.pop(anchor, {...}) a longer list that opens beside its button
     OluLists.dress(select)      gives a <select> that second kind of list
   ═══════════════════════════════════════════════════════════ */
window.OluLists = (() => {
    const RING = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
    // Arrow keys walk through the choices.
    function walk(e, items) {
        if (!RING.includes(e.key)) return;
        e.preventDefault();
        const at = items.indexOf(document.activeElement), n = items.length;
        items[e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : (at + (e.key === 'ArrowDown' ? 1 : n - 1) + (at < 0 && e.key === 'ArrowUp' ? 1 : 0)) % n].focus();
    }

    function menu(el, pick) {
        const btn = el.querySelector('.photo-sort-trigger'), label = btn.querySelector('span'), items = [...el.querySelectorAll('.photo-sort-option')];
        const show = (on) => {
            el.classList.toggle('open', on);
            btn.setAttribute('aria-expanded', String(on));
            // No room before the dock? Open upwards instead.
            if (on) el.classList.toggle('up', btn.getBoundingClientRect().bottom + 150 > innerHeight - 90);
        };
        btn.addEventListener('click', () => show(!el.classList.contains('open')));
        items.forEach((item) => item.addEventListener('click', () => {
            items.forEach((i) => { i.classList.toggle('active', i === item); i.setAttribute('aria-checked', String(i === item)); });
            label.textContent = item.textContent;
            show(false);
            btn.focus({ preventScroll: true });
            pick(item.dataset.sort);
        }));
        el.addEventListener('keydown', (e) => {
            if (!el.classList.contains('open')) return;
            if (e.key === 'Escape') { e.stopPropagation(); show(false); btn.focus({ preventScroll: true }); } else walk(e, items);
        });
        document.addEventListener('click', (e) => { if (!el.contains(e.target)) show(false); });
    }

    let shutPop = null;
    /* options: [value, label, inline style] */
    function pop(anchor, { label, options, value, pick }) {
        if (shutPop) { const same = shutPop.anchor === anchor; shutPop(); if (same) return; }
        const box = document.createElement('div');
        box.className = 'olu-list';
        box.setAttribute('role', 'listbox');
        box.setAttribute('aria-label', label);
        const items = options.map(([v, text, style]) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'photo-sort-option' + (v === value ? ' active' : '');
            b.setAttribute('role', 'option');
            b.setAttribute('aria-selected', String(v === value));
            if (style) b.style.cssText = style;
            b.textContent = text;
            b.addEventListener('click', () => { shut(true); pick(v); });
            box.append(b);
            return b;
        });
        document.body.append(box);
        const r = anchor.getBoundingClientRect(), below = innerHeight - r.bottom - 20, above = r.top - 20, up = below < Math.min(box.scrollHeight, 280) && above > below;
        box.style.maxHeight = Math.min(340, up ? above : below) + 'px';
        box.style.left = Math.max(10, Math.min(innerWidth - box.offsetWidth - 10, r.right - box.offsetWidth)) + 'px';
        box.style.top = (up ? r.top - 8 - box.offsetHeight : r.bottom + 8) + 'px';
        const now = items.find((b) => b.classList.contains('active')) || items[0];
        box.scrollTop = now.offsetTop - box.clientHeight / 2 + 21;
        now.focus({ preventScroll: true });
        anchor.setAttribute('aria-expanded', 'true');

        const out = (e) => { if (!box.contains(e.target) && !anchor.contains(e.target)) shut(); }, away = (e) => { if (!box.contains(e.target)) shut(); };
        const key = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(true); } else if (e.key === 'Tab') shut(true); else walk(e, items); };
        function shut(back) {
            if (shutPop !== shut) return;
            shutPop = null;
            document.removeEventListener('pointerdown', out, true);
            document.removeEventListener('keydown', key, true);
            removeEventListener('scroll', away, true);
            removeEventListener('resize', shut);
            anchor.setAttribute('aria-expanded', 'false');
            box.remove();
            if (back === true && anchor.isConnected) anchor.focus({ preventScroll: true });
        }
        shut.anchor = anchor;
        shutPop = shut;
        document.addEventListener('pointerdown', out, true);
        document.addEventListener('keydown', key, true);
        addEventListener('scroll', away, true);
        addEventListener('resize', shut);
    }

    /* The <select> stays and keeps the value; only its list is replaced.
       Call select.syncList() after setting its value by hand. */
    function dress(select, style = () => '') {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'olu-list-btn';
        btn.setAttribute('aria-haspopup', 'listbox');
        btn.setAttribute('aria-expanded', 'false');
        const name = select.getAttribute('aria-label') || 'Choose';
        select.syncList = () => {
            const o = select.selectedOptions[0];
            btn.textContent = o ? o.textContent : '';
            btn.style.cssText = o ? style(o.value) : '';
            btn.setAttribute('aria-label', name + ': ' + btn.textContent);
        };
        select.hidden = true;
        select.after(btn);
        select.syncList();
        btn.addEventListener('click', () => pop(btn, {
            label: name, value: select.value, options: [...select.options].map((o) => [o.value, o.textContent, style(o.value)]),
            pick: (v) => { select.value = v; select.syncList(); select.dispatchEvent(new Event('change', { bubbles: true })); },
        }));
    }
    return { menu, pop, dress };
})();
