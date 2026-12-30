/* ─── The page of a special day made on the site ───
   our-day.html?d=<id>. The name, date and letter are the row in special_days,
   the look and the photos come from js/special-photos.js; both are scrambled
   and only open for the two of you. Before its date only the one who made it
   gets in. */
(async () => {
    'use strict';
    const S = window.SpecialDays, M = window.SpecialPhotos, id = new URLSearchParams(location.search).get('d') || '', main = document.getElementById('page');
    const el = (tag, cls = '', text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const nice = (k) => new Date(k + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    if (!(await M.ready())) { M.note('This page is just for the two of us.', 'Sign in on our website first, then open it from there.'); return; }
    let d, page;
    try {
        const { data, error } = await M.client().from(S.TABLE).select('*').eq('id', id).maybeSingle(); if (error) throw error; if (!data) { M.note('This day is not here any more.', 'It may have been removed.'); return; }
        const me = Number(localStorage.getItem('ourLittleUniverseIdentity')); if (!S.isOpen(data) && me !== Number(data.author || 1)) { M.note('A surprise is on the way.', `It opens on ${nice(data.unlock_date)}.`); return; }
        d = { ...data, title: await M.text(data.title), blurb: await M.text(data.blurb), message: await M.text(data.message) }; page = await M.day(id);
    } catch (e) { console.error('our day', e); M.note('This page could not be opened.', 'Check your connection, then open it again.'); return; }

    document.title = d.title; document.body.dataset.look = page.look; const photos = page.photos, TILT = [-1.4, 1.1, -.6, 1.5, -1.1, .7];
    const ratio = (x) => { const r = x.w > 0 && x.h > 0 ? x.w / x.h : 1; return Math.min(2.2, Math.max(.5, r)); };
    const urls = new Map(), url = (x) => { if (!urls.has(x.p)) { const p = M.open(x.p); p.catch(() => urls.delete(x.p)); urls.set(x.p, p); } return urls.get(x.p); };

    /* a photo is fetched when it is about to come into sight */
    const near = 'IntersectionObserver' in window ? new IntersectionObserver((l) => l.forEach((x) => { if (x.isIntersecting) { near.unobserve(x.target); x.target._load(); } }), { rootMargin: '900px' }) : null;
    function print(x, i) {
        const b = el('button', 'print'), im = el('img'), n = ratio(x); b.type = 'button'; b.style.setProperty('--ar', n); b.style.setProperty('--n', n); b.style.setProperty('--r', TILT[i % TILT.length] + 'deg'); b.setAttribute('aria-label', x.cap ? `See the photo larger: ${x.cap}` : 'See the photo larger'); im.alt = ''; b.append(im); if (x.cap) b.append(el('span', '', x.cap));
        b._load = async () => { try { im.src = await url(x); await im.decode(); im.classList.add('is-here'); } catch (e) { console.warn('our day photo', e); const t = el('em', '', 'This photo did not come. Tap to try again.'); im.replaceWith(t); b._again = () => { b._again = null; t.replaceWith(im); b._load(); }; } };
        b.addEventListener('click', () => (b._again ? b._again() : view(i, b))); if (near) near.observe(b); else b._load(); return b;
    }

    const first = el('section', 'first' + (photos.length ? ' has-photo' : '')), head = el('header'); if (photos.length) first.append(print(photos[0], 0)); else { const e = el('span', 'big', d.emoji); e.setAttribute('aria-hidden', 'true'); head.append(e); }
    head.append(el('h1', '', d.title), el('p', 'date', nice(d.unlock_date))); if (d.blurb) head.append(el('p', 'line', d.blurb)); first.append(head); main.append(first);
    if (d.message) { const l = el('section', 'letter'); l.append(el('p', '', d.message), el('p', '', Number(d.author) === 2 ? 'M' : 'J')); main.append(l); }
    if (photos.length > 1) { const s = el('section', 'photos'); photos.slice(1).forEach((x, i) => s.append(print(x, i + 1))); main.append(s); }
    const foot = el('footer'), now = S.today(), nx = S.next(d, now), back = el('a', '', 'Back to our little universe'); back.href = 'index.html';
    const n = nx && nx > now ? S.daysTo(nx, now) : 0; if (!S.isOpen(d)) foot.append(el('p', '', 'Only you can see this until the day comes.')); else if (d.every_year && n) foot.append(el('p', '', n === 1 ? 'It comes round again tomorrow.' : `It comes round again in ${n} days.`)); foot.append(back); main.append(foot);

    /* ── one photo, large ── */
    const I = (p) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${p}"/></svg>`, box = el('div', 'view'), big = el('img'), cap = el('p'), key = (c, label, p, run) => { const b = el('button', c); b.type = 'button'; b.setAttribute('aria-label', label); b.innerHTML = I(p); b.addEventListener('click', run); return b; };
    let at = -1, from = null; const x = key('v-x', 'Close', 'M6 6l12 12M18 6L6 18', () => history.back()), l = key('v-l', 'Photo before', 'M14.500 5.500L8 12l6.500 6.500', () => step(-1)), r = key('v-r', 'Next photo', 'M9.500 5.500L16 12l-6.500 6.500', () => step(1));
    box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', 'Photo'); box.append(big, cap, x, l, r); document.body.append(box);
    async function put(i) { at = i; cap.textContent = photos[i].cap || ''; big.alt = photos[i].cap || ''; l.hidden = !i; r.hidden = i === photos.length - 1; try { const u = await url(photos[i]); if (at === i) big.src = u; } catch (e) { if (at === i) { big.removeAttribute('src'); cap.textContent = 'This photo did not come. Check your connection.'; } } if (photos[i + 1]) url(photos[i + 1]).catch(() => {}); }
    function step(n) { const i = at + n; if (at < 0 || i < 0 || i >= photos.length) return; put(i); }
    function view(i, b) { from = b; big.removeAttribute('src'); box.hidden = false; main.inert = true; document.documentElement.classList.add('is-viewing'); history.pushState({ photo: 1 }, ''); put(i); x.focus({ preventScroll: true }); }
    addEventListener('popstate', () => { if (box.hidden) return; box.hidden = true; at = -1; main.inert = false; document.documentElement.classList.remove('is-viewing'); if (from) from.focus({ preventScroll: true }); });
    addEventListener('keydown', (e) => { if (box.hidden) return; if (e.key === 'Escape') { e.preventDefault(); history.back(); } if (e.key === 'ArrowLeft') step(-1); if (e.key === 'ArrowRight') step(1); if (e.key === 'Tab') { const f = [x, l, r].filter((b) => !b.hidden), i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); } });
    let sx = null, sy = 0; box.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; }); box.addEventListener('pointerup', (e) => { if (sx == null) return; const dx = e.clientX - sx, dy = e.clientY - sy; sx = null; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3) step(dx < 0 ? 1 : -1); }); box.addEventListener('pointercancel', () => { sx = null; });

    /* ── unwrapping it ── */
    const wrap = el('button', 'wrap'), tag = el('span', 'tag'), em = el('span', '', d.emoji); wrap.type = 'button'; em.setAttribute('aria-hidden', 'true'); tag.append(em, el('strong', '', d.title), el('small', '', `From ${Number(d.author) === 2 ? 'M' : 'J'}`), el('u', '', 'Tap to open')); wrap.append(el('i'), el('i'), el('b'), tag);
    main.hidden = false; main.inert = true; document.documentElement.classList.add('is-shut'); document.body.append(wrap); wrap.focus({ preventScroll: true });
    wrap.addEventListener('click', () => { if (wrap.classList.contains('is-open')) return; wrap.classList.add('is-open'); main.inert = false; document.documentElement.classList.remove('is-shut'); if (navigator.vibrate) try { navigator.vibrate(12); } catch (e) { /* fine */ } setTimeout(() => wrap.remove(), matchMedia('(prefers-reduced-motion: reduce)').matches ? 60 : 1500); });
})();
