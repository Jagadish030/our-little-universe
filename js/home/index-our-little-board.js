/* ─── Our Little Board: the door ───
   The board is fetched quietly once the home page has settled, so it is ready
   when you tap. Tapped earlier than that, its wall shows at once and the board
   comes onto it. The files are in js/our-little-board. */
window.ourLittleBoard = (() => {
    'use strict';
    const FILES = ['kit', 'inks', 'pieces', 'shapes', 'pour', 'trim', 'colour', 'guide', 'many', 'board', 'store', 'layouts', 'out', 'cut', 'crop', 'desk', 'app'], NAME = 'our-little-board', btn = document.getElementById('ourLittleBoardOpenBtn'); let files = null, app = null, wanted = false;
    /* asked for all together, run in this order */
    const script = (n) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = `js/our-little-board/${n}.js`; s.async = false; s.onload = ok; s.onerror = () => { s.remove(); no(new Error(n)); }; document.head.append(s); });
    const style = () => new Promise((ok, no) => { if (document.querySelector('link[href="css/our-little-board.css"]')) { ok(); return; } const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/our-little-board.css'; l.onload = ok; l.onerror = () => { l.remove(); no(new Error('css')); }; document.head.append(l); });
    const fetchAll = () => files || (files = Promise.all([style(), ...FILES.map(script)]).catch((e) => { files = null; throw e; }));
    const load = async () => { if (!app) { await fetchAll(); if (!app) app = window.OurBoard.start(window.ourBoardTools); } return app; };

    /* the wall, there from the first moment; back or the cross still leave */
    function door(leave) {
        const e = document.createElement('div'), dark = document.body.classList.contains('dark-mode'); e.className = 'olb-door' + (dark ? ' is-dark' : ''); e.setAttribute('role', 'status'); e.innerHTML = '<button type="button" aria-label="Close Our Little Board"><svg class="ic" aria-hidden="true"><use href="#i-close"/></svg></button><p>Opening the board</p>';
        e.firstChild.addEventListener('click', leave); document.body.append(e); return e;
    }
    async function open() {
        const d = window.ourBoardTools; if (wanted || !d) return; if (!d.me()) { d.showIdentityPicker(); return; } if (app) { app.open(); return; }
        wanted = true; let left = false; const wall = door(() => d.backableClose(NAME)); d.openBackable(NAME, () => { if (app && app.isOpen()) app.away(); else { left = true; wall.remove(); } });
        try { await load(); if (!left) app.open(true); } catch (e) { console.error('our little board', e); if (!left) { d.backableClose(NAME); d.showToast('Our Little Board could not be opened. Check your connection.', { type: 'error' }); } } finally { wanted = false; wall.remove(); }
    }
    if (btn) { btn.addEventListener('click', open); btn.addEventListener('pointerdown', () => { fetchAll().catch(() => {}); }, { passive: true }); }

    /* the quiet part: only inside the site, when nothing else is going on, and not where data is being saved */
    const idle = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 6000 }) : (f) => setTimeout(f, 300), site = document.getElementById('siteContent');
    function ahead() { if (app || files) return; if (document.hidden || !site || site.classList.contains('hidden')) { setTimeout(ahead, 3000); return; } idle(() => fetchAll().then(() => idle(() => { load().catch(() => {}); }), () => {})); }
    if (!(navigator.connection && navigator.connection.saveData)) { const soon = () => setTimeout(ahead, 2500); if (document.readyState === 'complete') soon(); else addEventListener('load', soon, { once: true }); }
    return { open, app: () => app };
})();
