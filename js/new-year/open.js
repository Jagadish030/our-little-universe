/* ─── The New Year card of 2027, one of the Special Days ───
   Its words and its picture are one scrambled file, data/new-year-2027.sealed.
   The key to it is in the special_pages table, so only the two of you can open
   it. Before its date only the one who made it gets in. */
window.openCard = async () => {
    'use strict';
    const S = window.SpecialDays, M = window.SpecialPhotos, PAGE = 'new-year-2027.html', bytes = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
    if (!(await M.ready())) return M.note('This page is just for the two of us.', 'Sign in on our website first, then open it from there.');
    try {
        const { data, error } = await M.client().from(S.TABLE).select('unlock_date,author').eq('page', PAGE).limit(1); if (error) throw error; const day = data && data[0]; if (!day) return M.note('This day is not here any more.', 'It may have been removed.');
        if (!S.isOpen(day) && Number(localStorage.getItem('ourLittleUniverseIdentity')) !== Number(day.author || 1)) return M.note('A surprise is on the way.', `It opens on ${new Date(day.unlock_date + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}.`);
        const own = await M.words(PAGE); if (!own) return null;
        const res = await fetch('data/new-year-2027.sealed', { cache: 'no-cache' }); if (!res.ok) throw new Error('card ' + res.status); const box = new Uint8Array(await res.arrayBuffer()), key = await crypto.subtle.importKey('raw', bytes(own.key), { name: 'AES-GCM' }, false, ['decrypt']);
        const W = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.slice(0, 12) }, key, box.slice(12)))); W.photo = URL.createObjectURL(new Blob([bytes(W.picture)], { type: 'image/jpeg' })); delete W.picture; return W;
    } catch (e) { console.error('new year', e); return M.note('This page could not be opened.', 'Check your connection, then open it again.'); }
};
