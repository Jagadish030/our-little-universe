/* ─── Our Little Board: the door ───
   The board itself is only fetched the first time it is opened, so the home
   page stays as light as it was. The files are in js/our-little-board. */
window.ourLittleBoard = (() => {
    'use strict';
    const FILES = ['kit', 'inks', 'pieces', 'trim', 'colour', 'guide', 'many', 'board', 'store', 'layouts', 'out', 'cut', 'crop', 'desk', 'app'], btn = document.getElementById('ourLittleBoardOpenBtn'); let ready = null, app = null, wanted = false;
    const script = (n) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = `js/our-little-board/${n}.js`; s.async = false; s.onload = ok; s.onerror = () => { s.remove(); no(new Error(n)); }; document.head.append(s); });
    const style = () => new Promise((ok, no) => { if (document.querySelector('link[href="css/our-little-board.css"]')) { ok(); return; } const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'css/our-little-board.css'; l.onload = ok; l.onerror = () => { l.remove(); no(new Error('css')); }; document.head.append(l); });
    const load = () => ready || (ready = (async () => { const css = style(); css.catch(() => {}); for (const n of FILES) if (!(n === 'kit' && window.OurBoard)) await script(n); await css; app = window.OurBoard.start(window.ourBoardTools); return app; })().catch((e) => { ready = null; throw e; }));
    async function open() {
        const d = window.ourBoardTools; if (wanted || !d) return; if (!d.me()) { d.showIdentityPicker(); return; } wanted = true; if (btn) btn.setAttribute('aria-busy', 'true');
        try { (await load()).open(); } catch (e) { console.error('our little board', e); d.showToast('Our Little Board could not be opened. Check your connection.', { type: 'error' }); } finally { wanted = false; if (btn) btn.removeAttribute('aria-busy'); }
    }
    if (btn) { btn.addEventListener('click', open); btn.addEventListener('pointerenter', () => { style().catch(() => {}); }, { once: true }); }
    return { open, app: () => app };
})();
