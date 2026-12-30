/* ─── The photos and words of the two first Special Days ───
   The words are in the special_pages table, one row for each page.
   They are kept in private storage, scrambled with the site's own key,
   so only the two of you can open them. A page asks for a photo by its
   old address (Assets/1.jpeg) and gets the private one. The files
   themselves are not part of the website. */
window.SpecialPhotos = (() => {
    'use strict';
    const URL_ = 'https://cctlzqlchijwrxrxnmmm.supabase.co', KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNjdGx6cWxjaGlqd3J4cnhubW1tIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5MDg1NTksImV4cCI6MjA5OTQ4NDU1OX0.5cEM69NsRjiN2d1XqzFcqVmSp8Db0AqxRr6wLJmm5Yc';
    const BUCKET = 'special-day-photos', MIME = { jpeg: 'image/jpeg', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
    const LOVE = ['1.png', '2.jpg', '3.png', '4.jpg', '5.jpg', '6.png', '7.webp', '8.png', '9.jpg', '10.png', '11.jpg'];
    const FOLDERS = { '': [...Array.from({ length: 16 }, (_, i) => `${i + 1}.jpeg`), 'Fav.jpeg'], 'With-Love': LOVE, 'With-Love/display': [1, 2, 3, 4, 5, 6, 8, 9, 10, 11].map((n) => `${n}.webp`) };
    const LIST = Object.entries(FOLDERS).flatMap(([f, names]) => names.map((n) => (f ? f + '/' : '') + n));
    let db = null, key = null; const opened = new Map();
    function client() {
        if (!db && window.supabase && window.supabase.createClient) db = window.supabase.createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'sb-site-auth', storage: window.localStorage } });
        return db;
    }
    async function vault() {
        if (key) return key; const raw = localStorage.getItem('site-vault-key'); if (!raw) return null;
        return (key = await crypto.subtle.importKey('raw', Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']));
    }
    async function ready() { try { const c = client(); if (!c || !(await vault())) return false; const { data } = await c.auth.getSession(); return !!(data && data.session); } catch (e) { return false; } }
    const mime = (p) => MIME[p.split('.').pop().toLowerCase()] || 'image/jpeg';

    async function fetchPrivate(path) {
        const { data, error } = await client().storage.from(BUCKET).download(path); if (error) throw error;
        const u = new Uint8Array(await data.arrayBuffer());
        return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, key, u.slice(12)));
    }
    /* an address an <img> can show */
    function src(old) {
        if (!opened.has(old)) opened.set(old, (async () => {
            if (!/^Assets\//.test(old) || !(await ready())) return old;
            try { const p = old.slice(7); return URL.createObjectURL(new Blob([await fetchPrivate(p)], { type: mime(p) })); } catch (e) { console.warn('special photo', old, e); opened.delete(old); return old; }
        })());
        return opened.get(old);
    }
    /* which photos are already private */
    async function have() {
        const out = new Set();
        for (const f of Object.keys(FOLDERS)) { const { data, error } = await client().storage.from(BUCKET).list(f, { limit: 1000 }); if (error) throw error; for (const x of data || []) if (x.id) out.add((f ? f + '/' : '') + x.name); }
        return out;
    }
    const seal = async (text) => {
        const iv = crypto.getRandomValues(new Uint8Array(12)), box = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text)));
        let out = ''; for (const b of [...iv, ...box]) out += String.fromCharCode(b); return btoa(out);
    };
    const unseal = async (raw) => { const u = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)); return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.slice(0, 12) }, key, u.slice(12))); };
    /* what is written on a page; null, with a note on the screen, when it can't be opened here */
    async function words(page) {
        try {
            if (!(await ready())) return note('This page is just for the two of us.', 'Sign in on our website first, then open it from there.');
            const { data, error } = await client().from('special_pages').select('words').eq('page', page).single(); if (error) throw error;
            if (!data.words.startsWith('{')) return JSON.parse(await unseal(data.words));
            /* the first time it is still plain: scramble it, and store that only if it opens again */
            const all = JSON.parse(data.words);
            try { const shut = await seal(data.words); if (await unseal(shut) === data.words) await client().from('special_pages').update({ words: shut }).eq('page', page); } catch (e) { console.warn('special page', e); }
            return all;
        } catch (e) { console.error('special page', e); return note('This page could not be opened.', 'Check your connection, then open it again.'); }
    }
    function note(title, text) {
        const box = document.createElement('div'), h = document.createElement('h1'), p = document.createElement('p'), a = document.createElement('a');
        box.style.cssText = "position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;background:#fdf3e7;color:#6B5344;font:500 1rem/1.5 'Quicksand','Nunito',sans-serif"; h.style.cssText = 'margin:0;font-size:1.5rem;line-height:1.25'; p.style.margin = '0'; a.style.cssText = 'color:#a8465a;font-weight:700;padding:12px';
        h.textContent = title; p.textContent = text; a.href = 'index.html'; a.textContent = 'Back to our little universe'; box.append(h, p, a); document.body.append(box); return null;
    }
    /* ── a day made on the site: its look and photos are one scrambled row, `day-<id>`, in the same table,
       and the photos are in the same private storage under days/<id>/ ── */
    const rowOf = (id) => 'day-' + id, DAY = 'days/';
    async function day(id) {
        const { data, error } = await client().from('special_pages').select('words').eq('page', rowOf(id)).maybeSingle(); if (error) throw error; if (!data) return { look: '', photos: [] };
        const o = JSON.parse(await unseal(data.words)); return { look: String(o.look || ''), photos: (Array.isArray(o.photos) ? o.photos : []).filter((x) => x && typeof x.p === 'string' && x.p.startsWith(DAY)) };
    }
    async function saveDay(id, o) { if (!(await vault())) throw new Error('The site is locked'); const { error } = await client().from('special_pages').upsert({ page: rowOf(id), words: await seal(JSON.stringify({ v: 1, ...o })), updated_at: new Date().toISOString() }, { onConflict: 'page' }); if (error) throw error; }
    async function dropDay(id) { const { error } = await client().from('special_pages').delete().eq('page', rowOf(id)); if (error) throw error; }
    async function add(id, blob) {
        if (!(await vault())) throw new Error('The site is locked'); const iv = crypto.getRandomValues(new Uint8Array(12)), box = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, await blob.arrayBuffer()), path = `${DAY}${id}/${crypto.randomUUID()}.webp`;
        const { error } = await client().storage.from(BUCKET).upload(path, new Blob([iv, box], { type: 'application/octet-stream' }), { contentType: 'application/octet-stream', cacheControl: '31536000', upsert: false }); if (error) throw error; return path;
    }
    async function drop(paths) { const l = paths.filter((p) => p && p.startsWith(DAY)); if (!l.length) return; const { error } = await client().storage.from(BUCKET).remove(l); if (error) throw error; }
    async function open(path) { if (!(await vault())) throw new Error('The site is locked'); return URL.createObjectURL(new Blob([await fetchPrivate(path)], { type: mime(path) })); }
    return { words, day, saveDay, dropDay, add, drop, open, note, rowOf, text: async (raw) => { try { return raw ? await unseal(raw) : ''; } catch (e) { return raw; } }, client, BUCKET, LIST, use(c) { db = c; }, ready, src, have };
})();
