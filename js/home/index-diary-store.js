/* ─── The diary's memory ───
   Loading, saving, the safety copy on this device, the lock, and files.

   Three rules:
   1. Nothing says "saved" before the database has said so. Until then the
      words are also kept on this device, scrambled, and tried again.
   2. If the diary could not be loaded, it stays closed. It never opens empty.
   3. What is removed is really removed: the file goes as well as the page. */
window.createOluDiaryStore = function createOluDiaryStore(d) {
    'use strict';
    const { sb, lock, onStatus } = d;
    const PAGES = 'diary_entries', LOOKS = 'diary_settings', BOX = 'diary-images', FIELDS = ['title', 'body', 'mood', 'images', 'text_blocks', 'page_style', 'is_favorite'];
    const DRAFT = 'oluDiaryDraft:', GONE = 'oluDiaryGone';
    const PLAIN = { monogram: '', title: 'My Diary', subtitle: 'every day, a little page', coverA: '#7a3344', coverB: '#3d1521', ribbon: '#d98a93', texture: 'leather', pageBg: '#fffaf1', ink: '#4a3a2c', font: "'Caveat', cursive", lines: 'ruled', coverPath: null, coverUrl: null };
    const S = { who: null, row: null, look: null, pages: [], key: null, env: null, open: false };
    let raw = [], session = 0;
    const check = ({ data, error }) => { if (error) throw Object.assign(new Error(error.message || 'failed'), { code: error.code }); return data; };
    const within = (ms, p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('It took too long')), ms))]);
    const vault = () => typeof window.getSiteVaultKey === 'function' && !!window.getSiteVaultKey();
    const keep = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }, drop: (k) => { try { localStorage.removeItem(k); } catch (e) { /* nothing to do */ } } };

    /* ── words: the diary's own lock inside, the site's encryption outside ── */
    async function hide(s, key = S.key) { if (!s) return null; const t = key ? await lock.sealText(key, s) : s; return vault() ? window.vaultEncryptText(t) : t; }
    async function show(s) { if (!s) return ''; const t = await window.resolveDecryptedText(s); if (!lock.isSealed(t)) return t || ''; if (!S.key) throw new Error('locked'); return lock.openText(S.key, t); }

    /* ── files ── */
    const urls = new Map();
    const typeOf = (path) => { const x = (path.split('.').pop() || '').toLowerCase(); return ({ m4a: 'audio/mp4', ogg: 'audio/ogg', weba: 'audio/webm' })[x] || (/\/voice-/.test(path) ? 'audio/webm' : window.mimeFromPath ? window.mimeFromPath(path) : 'image/jpeg'); };
    async function bytesOf(it) {
        let url = it.url; if (it.path) url = check(await within(20000, sb.storage.from(BOX).createSignedUrl(it.path, 3600))).signedUrl; if (!url) throw new Error('no address');
        const res = await within(60000, fetch(url)); if (!res.ok) throw new Error('file ' + res.status); let u = new Uint8Array(await res.arrayBuffer());
        if (vault()) { try { u = await window.vaultDecryptBytes(u); } catch (e) { /* from before the site was encrypted */ } }
        if (lock.isSealedFile(u)) { if (!S.key) throw new Error('locked'); u = await lock.openFile(S.key, u); } return u;
    }
    function media(it) {
        const id = it.path || it.url; if (!id) return Promise.resolve(''); if (urls.has(id)) return urls.get(id); const mine = session;
        const p = bytesOf(it).then((u) => { if (mine !== session) return ''; return URL.createObjectURL(new Blob([u], { type: typeOf(id) })); }); urls.set(id, p); p.catch(() => urls.delete(id)); return p;
    }
    async function upload(blob, name, key = S.key) {
        let u = new Uint8Array(await blob.arrayBuffer()); if (key) u = await lock.sealFile(key, u); const type = blob.type || 'application/octet-stream';
        const { blob: out, contentType } = await window.vaultEncryptBlobForUpload(new Blob([u], { type: key ? 'application/octet-stream' : type }), key ? 'application/octet-stream' : type), dot = name.lastIndexOf('.'), path = `${S.who}/${name.slice(0, dot)}-${Date.now()}${Math.random().toString(36).slice(2, 6)}${name.slice(dot)}`;
        check(await within(120000, sb.storage.from(BOX).upload(path, out, { contentType, upsert: false }))); return path;
    }
    /* the list of files on their way out survives a closed tab, and is finished next time */
    const gone = () => { try { return JSON.parse(keep.get(GONE)) || []; } catch (e) { return []; } }, setGone = (l) => (l.length ? keep.set(GONE, JSON.stringify(l)) : keep.drop(GONE));
    const markGone = (paths) => setGone([...new Set(gone().concat(paths.filter(Boolean)))]), unmark = (paths) => setGone(gone().filter((x) => !paths.includes(x)));
    async function dropFiles(paths) { const l = paths.filter(Boolean); if (!l.length) return true; markGone(l); try { check(await within(30000, sb.storage.from(BOX).remove(l))); unmark(l); l.forEach((p) => { const u = urls.get(p); urls.delete(p); if (u) u.then((x) => URL.revokeObjectURL(x), () => {}); }); return true; } catch (e) { console.error('diary file', e); return false; } }
    const pathsOf = (p) => (p.images || []).map((x) => (typeof x === 'string' ? x : x.path || x.url)).filter(Boolean);
    const inUse = () => { const l = raw.concat(S.pages).flatMap(pathsOf).concat(S.look ? [S.look.coverPath, S.look.coverUrl] : []).filter(Boolean); return (path) => l.some((x) => x === path || x.includes(path)); };
    /* files of this diary that no page and no cover shows any more */
    async function leftovers() {
        const all = check(await within(20000, sb.storage.from(BOX).list(S.who, { limit: 1000 }))) || [], used = inUse(), old = Date.now() - 36e5;
        return all.filter((f) => f.name && f.id !== null && !(f.created_at && new Date(f.created_at) > old)).map((f) => ({ path: S.who + '/' + f.name, size: f.metadata && f.metadata.size || 0 })).filter((f) => !used(f.path));
    }

    /* ── opening ── */
    function lookOf(row, who) {
        const L = { ...PLAIN, monogram: who }; if (!row) return L; const set = (k, v) => { if (v) L[k] = v; };
        set('monogram', row.monogram); set('title', row.cover_title); set('subtitle', row.cover_subtitle); set('coverA', row.cover_color_a); set('coverB', row.cover_color_b); set('ribbon', row.ribbon_color); set('texture', row.cover_texture === 'none' ? 'leather' : row.cover_texture);
        set('pageBg', row.page_bg); set('ink', row.ink_color); set('font', row.font_family); set('lines', row.page_lines); L.coverPath = row.cover_photo_path || null; L.coverUrl = row.cover_photo_url || null; return L;
    }
    async function fetchAll(who) {
        /* signed out, the database answers with nothing at all, which must not look like an empty diary */
        const { data } = await within(15000, sb.auth.getSession()); if (!data || !data.session) throw new Error('signed out');
        const [a, b] = await Promise.all([within(20000, sb.from(LOOKS).select('*').eq('author', who).maybeSingle()), within(30000, sb.from(PAGES).select('*').eq('author', who).order('entry_date', { ascending: true }))]);
        return [check(a), check(b) || []];
    }
    /* what the cover needs; nothing is read yet, locked pages stay scrambled */
    async function visit(who) {
        const [row, rows] = await fetchAll(who); forget(); S.who = who; S.row = row; raw = rows; S.look = lookOf(row, who);
        S.env = lock.kind(row) === 'true' ? row.passcode_hash : (rows.find((p) => p.page_style && lock.isEnv(p.page_style.lk)) || { page_style: {} }).page_style.lk || null; return S;
    }
    const lockKind = () => (S.env ? 'true' : lock.kind(S.row));
    async function tryPass(pass) { if (lockKind() === 'old') return lock.matchesOld(S.row.passcode_hash, pass.trim()); const k = await lock.open(S.env, pass, S.who); if (!k) return false; S.key = k; return true; }
    /* the fingerprint way in, on this device only */
    const FINGER = 'oluDiaryFinger:', finger = (who = S.who, env = S.env) => { try { const f = JSON.parse(keep.get(FINGER + who)); return f && env && f.name === lock.nameOf(env) ? f : null; } catch (e) { return null; } };
    async function fingerOn(pass) { const f = await lock.makeFinger(S.env, pass, S.who); if (!f) return false; if (!keep.set(FINGER + S.who, JSON.stringify(f))) throw new Error('There is no room left on this device'); return true; }
    async function fingerOpen(signal) { const w = S.who, k = await lock.openFinger(finger(), w, signal); if (!k || S.who !== w || (signal && signal.aborted)) return false; S.key = k; return true; }
    const fingerOff = () => keep.drop(FINGER + S.who);
    const byDate = () => S.pages.sort((a, b) => a.entry_date.localeCompare(b.entry_date));
    async function read(row) {
        const p = { ...row, _dirty: new Set(), images: row.images || [], text_blocks: (row.text_blocks || []).map((t) => ({ ...t })) }; p.images = p.images.map((x) => (x && x.line ? { ...x } : x));
        try { [p.title, p.body, p.mood] = [await show(row.title), await show(row.body), (await show(row.mood)) || null]; for (const t of p.text_blocks) t.text = await show(t.text); for (const x of p.images) if (x && x.line) x.line = await show(x.line); } catch (e) { console.error('diary page', row.entry_date, e); p._bad = true; p.title = ''; p.body = 'This page could not be opened. It is still stored and nothing on it will be changed.'; p.text_blocks = []; p.images = []; }
        return p;
    }
    async function openUp() {
        S.pages = []; for (const r of raw) S.pages.push(await read(r)); S.open = true; await bringDrafts(); byDate(); tidyUp(); return S.pages;
    }
    /* quietly, after opening: finish deletions and any half-done locking */
    async function tidyUp() {
        const mine = session, used = inUse(), wait = gone().filter((p) => p.startsWith(S.who + '/')); unmark(wait.filter(used)); const l = wait.filter((p) => !used(p)); if (l.length) await dropFiles(l);
        if (S.key) for (const p of S.pages.slice()) { if (mine !== session) return; if (!p._bad && p.id && !sealed(p)) { try { await reseal(p, S.key); } catch (e) { console.error('diary reseal', e); } } }
    }
    function forget() { session++; urls.forEach((p) => p.then((u) => u && URL.revokeObjectURL(u), () => {})); urls.clear(); S.pages.forEach((p) => clearTimeout(p._t)); Object.assign(S, { row: null, pages: [], key: null, env: null, open: false }); raw = []; }

    /* ── saving ── */
    const blank = (p) => !(p.title || '').trim() && !(p.body || '').trim() && !p.mood && !p.is_favorite && !(p.images || []).length && !(p.text_blocks || []).some((t) => (t.text || '').trim());
    const clean = (l) => (l || []).map((x) => { if (typeof x === 'string') return x; const o = {}; for (const k in x) if (k[0] !== '_') o[k] = x[k]; return o; });
    const style = (p, env = S.env, key = S.key) => { const s = { ...(p.page_style || {}) }; delete s.lk; delete s.k; if (key && env) { s.lk = env; s.k = lock.nameOf(env); } return Object.keys(s).length ? s : null; };
    const sealed = (p) => p.page_style && p.page_style.k === lock.nameOf(S.env) && p.page_style.lk === S.env;
    async function pack(p, fields, key = S.key, env = S.env) {
        const o = {}; for (const f of fields) {
            if (f === 'title' || f === 'body' || f === 'mood') o[f] = await hide(p[f], key); else if (f === 'images') { o.images = clean(p.images); for (const x of o.images) if (x && x.line) x.line = await hide(x.line, key); }
            else if (f === 'text_blocks') { o.text_blocks = []; for (const t of clean(p.text_blocks)) if ((t.text || '').trim()) o.text_blocks.push({ ...t, text: await hide(t.text, key) }); }
            else if (f === 'page_style') o.page_style = style(p, env, key); else o[f] = !!p[f];
        } o.updated_at = new Date().toISOString(); return o;
    }
    const say = () => { const l = S.pages.filter((p) => p._dirty.size && !(blank(p) && !p.id)); onStatus(l.some((p) => p._failed) ? 'kept' : l.length || S.pages.some((p) => p._busy) ? 'saving' : 'saved'); };
    function changed(p, field) { if (p._bad || p._dead) return; p._dirty.add(field); if (S.key && p.page_style && !p.page_style.k) p._dirty.add('page_style'); p._failed = false; draft(p); clearTimeout(p._t); p._t = setTimeout(() => push(p), 700); say(); }
    /* one save at a time for each page; whatever changed meanwhile goes next */
    function push(p) {
        clearTimeout(p._t); if (p._busy) { p._again = true; return p._busy; } if (p._dead || !p._dirty.size || (!p.id && blank(p))) { say(); return Promise.resolve(true); }
        const mine = session; p._busy = (async () => {
            const fields = [...p._dirty]; p._dirty.clear(); let ok = false;
            try {
                if (p.id) { const o = await pack(p, fields), got = check(await within(30000, sb.from(PAGES).update(o).eq('id', p.id).select('id'))); if (!got || !got.length) throw new Error('The page was not found'); p.updated_at = o.updated_at; }
                else {
                    const o = { author: S.who, entry_date: p.entry_date, ...await pack(p, FIELDS) }; let got;
                    try { got = check(await within(30000, sb.from(PAGES).insert(o).select('id').single())); }
                    catch (e) { if (e.code !== '23505') throw e;     // written on another device today: put the two together
                        const there = check(await within(20000, sb.from(PAGES).select('*').eq('author', S.who).eq('entry_date', p.entry_date).single())), was = await read(there); if (was._bad) throw e;
                        p.id = there.id; p.body = [was.body, p.body].filter(Boolean).join('\n\n'); p.title = was.title || p.title; p.mood = p.mood || was.mood; p.images = was.images.concat(p.images); p.text_blocks = was.text_blocks.concat(p.text_blocks); FIELDS.forEach((f) => p._dirty.add(f)); p._again = true; p._merged = true; got = there; }
                    p.id = got.id; p.updated_at = o.updated_at; if (p._dead) check(await sb.from(PAGES).delete().eq('id', p.id));
                }
                ok = true; p._failed = false; p._wait = 0;
            } catch (e) { console.error('diary save', e); if (mine === session) { fields.forEach((f) => p._dirty.add(f)); p._failed = true; p._wait = Math.min(60000, (p._wait || 2000) * 2); p._t = setTimeout(() => push(p), p._wait); } }
            p._busy = null; if (mine !== session) return ok; draft(p); say(); if (ok && (p._again || p._dirty.size)) { p._again = false; return push(p); } p._again = false; return ok;
        })(); return p._busy;
    }
    async function flush() { const l = await Promise.all(S.pages.map(push)); return l.every(Boolean); }
    addEventListener('online', () => S.pages.forEach((p) => { if (p._dirty.size) push(p); }));

    /* ── the safety copy on this device ── */
    async function draft(p) {
        const at = DRAFT + S.who + ':' + p.entry_date; if (p._dw) { p._dagain = true; return; } p._dw = true;
        const mine = session, key = S.key;
        do { p._dagain = false; const l = [...p._dirty]; if (p._dead || (!l.length && !p._busy)) { keep.drop(at); continue; } if (!l.length || (!p.id && blank(p))) { if (!p._busy) keep.drop(at); continue; }
            const f = {}; l.forEach((k) => { f[k] = k === 'images' || k === 'text_blocks' ? clean(p[k]) : p[k]; }); if (!p.id) FIELDS.forEach((k) => { if (!(k in f)) f[k] = p[k]; });
            try { const t = await hide(JSON.stringify({ id: p.id || null, date: p.entry_date, base: p.updated_at || null, f }), key); if (mine === session && p._dirty.size && !p._dead) keep.set(at, t); } catch (e) { /* the save itself goes on */ }
        } while (p._dagain); p._dw = false;
    }
    async function bringDrafts() {
        const names = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(DRAFT + S.who + ':')) names.push(k); } } catch (e) { return; }
        for (const k of names) {
            let x; try { x = JSON.parse(await show(keep.get(k))); } catch (e) { continue; }
            let p = S.pages.find((q) => q.entry_date === x.date); if (p && p._bad) continue; const f = x.f || {};
            if (p) { const moved = (p.updated_at || null) !== x.base; if (moved && 'body' in f && p.body && f.body && f.body !== p.body) f.body = f.body.includes(p.body) ? f.body : p.body.includes(f.body) ? p.body : p.body + '\n\n' + f.body; Object.assign(p, f); }
            else { p = fresh(x.date); Object.assign(p, f); if (blank(p)) { keep.drop(k); continue; } S.pages.push(p); FIELDS.forEach((n) => p._dirty.add(n)); }
            Object.keys(f).forEach((n) => p._dirty.add(n)); p._back = true; p._t = setTimeout(() => push(p), 300);
        }
    }

    /* ── pages ── */
    const fresh = (date) => ({ author: S.who, entry_date: date, title: '', body: '', mood: null, images: [], text_blocks: [], page_style: null, is_favorite: false, _dirty: new Set() });
    const at = (date) => S.pages.find((p) => p.entry_date === date);
    function pageFor(date) { let p = at(date); if (!p) { p = fresh(date); S.pages.push(p); byDate(); } return p; }
    function forgetBlank(keepOne) { S.pages = S.pages.filter((p) => p === keepOne || p.id || p._busy || !blank(p)); }
    async function remove(p) {
        clearTimeout(p._t); p._dead = true; if (p._busy) await p._busy; const files = pathsOf(p).filter((x) => x.startsWith(S.who + '/'));
        try { if (p.id) check(await within(30000, sb.from(PAGES).delete().eq('id', p.id))); } catch (e) { p._dead = false; if (!S.pages.includes(p)) { S.pages.push(p); byDate(); } throw e; }
        S.pages = S.pages.filter((x) => x !== p); raw = raw.filter((x) => x.id !== p.id); keep.drop(DRAFT + S.who + ':' + p.entry_date); await dropFiles(files);
    }

    /* ── the look, saved without ever touching the lock ── */
    const COLS = { monogram: 'monogram', title: 'cover_title', subtitle: 'cover_subtitle', coverA: 'cover_color_a', coverB: 'cover_color_b', ribbon: 'ribbon_color', texture: 'cover_texture', pageBg: 'page_bg', ink: 'ink_color', font: 'font_family', lines: 'page_lines', coverPath: 'cover_photo_path', coverUrl: 'cover_photo_url' };
    let lookT = 0, lookDirty = new Set(), lookJob = Promise.resolve(true);
    function setLook(patch) { Object.assign(S.look, patch); Object.keys(patch).forEach((k) => lookDirty.add(k)); clearTimeout(lookT); lookT = setTimeout(saveLook, 500); }
    function saveLook() { clearTimeout(lookT); if (!lookDirty.size) return lookJob; const l = [...lookDirty], who = S.who, o = { author: who }; lookDirty = new Set(); l.forEach((k) => { o[COLS[k]] = S.look[k]; }); return (lookJob = lookJob.then(async () => { try { check(await within(20000, sb.from(LOOKS).upsert(o, { onConflict: 'author' }))); return true; } catch (e) { console.error('diary look', e); if (S.who === who) l.forEach((k) => lookDirty.add(k)); onStatus('look-failed'); return false; } })); }

    /* ── the lock ── */
    async function putLock(o) { check(await within(20000, sb.from(LOOKS).upsert({ author: S.who, ...o }, { onConflict: 'author' }))); const now = check(await within(20000, sb.from(LOOKS).select('has_lock,passcode_hash,hint').eq('author', S.who).maybeSingle())); if (!now || (now.passcode_hash || null) !== (o.passcode_hash || null)) throw new Error('The lock was not saved'); S.row = { ...(S.row || {}), author: S.who, ...o }; }
    /* write one page again, words and files, with this key (or with none) */
    /* while it works, ordinary saves of this page wait their turn */
    async function reseal(p, key, env = S.env) {
        while (p._busy) await p._busy; clearTimeout(p._t); const job = resealNow(p, key, env); p._busy = job.catch(() => false); try { await job; } finally { p._busy = null; if (p._dirty.size) push(p); }
    }
    async function resealNow(p, key, env) {
        const olds = [], news = [], redo = !(p.page_style && p.page_style.k && p.page_style.k === (key ? lock.nameOf(env) : ''));
        const images = [], moved = []; let o;
        try {
        for (const it of p.images) { if (redo && it.path) { const u = await bytesOf(it), dot = it.path.lastIndexOf('.'); const path = await upload(new Blob([u], { type: typeOf(it.path) }), (it.kind === 'voice' ? 'voice' : 'photo') + it.path.slice(dot), key); news.push(path); olds.push(it.path); moved.push([it, path]); images.push({ ...it, path, url: undefined }); } else images.push(it); }
        o = await pack({ ...p, images }, FIELDS, key, env); const got = check(await within(30000, sb.from(PAGES).update(o).eq('id', p.id).select('id'))); if (!got || !got.length) throw new Error('The page was not saved');
        } catch (e) {
            /* the new copies are only thrown away once the database shows that the page does not use them */
            if (news.length) { try { const row = check(await within(20000, sb.from(PAGES).select('images').eq('id', p.id).maybeSingle())); if (row && !news.some((x) => pathsOf(row).includes(x))) await dropFiles(news); } catch (x) { /* they show up among the leftovers */ } }
            throw e;
        }
        moved.forEach(([it, path]) => { it.path = path; delete it.url; }); markGone(moved.filter(([it]) => !p.images.includes(it)).map((x) => x[1]));     // taken off the page meanwhile: decided at the next opening
        p.page_style = o.page_style; p.updated_at = o.updated_at; await dropFiles(olds);
    }
    async function lockUp(pass, hint, step = () => {}) {
        if (!await flush()) throw new Error('Some writing is not saved yet'); if (S.pages.some((p) => p._bad)) throw new Error('One page could not be opened');
        const { env, key } = await lock.create(pass, S.who); await putLock({ has_lock: true, passcode_hash: env, hint: hint || '' }); S.env = env; S.key = key; let left = 0; const l = S.pages.filter((p) => p.id);
        for (let i = 0; i < l.length; i++) { step(i + 1, l.length); try { await reseal(l[i], key); } catch (e) { console.error('diary lock', e); left++; } } return left;
    }
    async function changePass(was, now, hint) { const env = await lock.change(S.env, was, now, S.who); if (!env) return false; if (!await flush()) throw new Error('Some writing is not saved yet'); await putLock({ has_lock: true, passcode_hash: env, hint: hint || '' }); S.env = env; for (const p of S.pages) if (p.id && !p._bad) { try { await reseal(p, S.key); } catch (e) { console.error('diary lock', e); } } return true; }
    async function takeOff(pass, step = () => {}) {
        if (lockKind() === 'old') { if (!await lock.matchesOld(S.row.passcode_hash, pass.trim())) return false; await putLock({ has_lock: false, passcode_hash: null, hint: '' }); return true; }
        if (!await lock.open(S.env, pass, S.who)) return false; if (!await flush()) throw new Error('Some writing is not saved yet'); if (S.pages.some((p) => p._bad)) throw new Error('One page could not be opened');
        const l = S.pages.filter((p) => p.id); for (let i = 0; i < l.length; i++) { step(i + 1, l.length); if (l[i].page_style && l[i].page_style.k) await reseal(l[i], null, null); } await putLock({ has_lock: false, passcode_hash: null, hint: '' }); S.env = null; S.key = null; fingerOff(); return true;
    }

    /* ── letters: a sent page is one file for the other person ──
       It lies in its own folder, behind the site's encryption but not behind
       the diary's passcode, because the other person has to be able to read it. */
    const LETTER = /^(\d{4}-\d\d-\d\d)-(\d+)[a-z0-9]*\.(new|read)$/;
    async function letters(to) { const l = check(await within(20000, sb.storage.from(BOX).list('letters/' + to, { limit: 1000 }))) || []; return l.map((f) => { const m = LETTER.exec(f.name || ''); return m && { path: `letters/${to}/${f.name}`, to, date: m[1], sent: +m[2], isNew: m[3] === 'new' }; }).filter(Boolean).sort((a, b) => b.sent - a.sent); }
    async function sendLetter(blob, date, to) { if (!vault()) throw new Error('The site is locked'); const { blob: out, contentType } = await window.vaultEncryptBlobForUpload(blob, 'application/octet-stream'), path = `letters/${to}/${date}-${Date.now()}${Math.random().toString(36).slice(2, 6).replace(/[^a-z]/g, 'x').replace(/^/, 'k')}.new`; check(await within(180000, sb.storage.from(BOX).upload(path, out, { contentType, upsert: false }))); return path; }
    async function readLetter(x) { const url = check(await within(20000, sb.storage.from(BOX).createSignedUrl(x.path, 3600))).signedUrl, res = await within(120000, fetch(url)); if (!res.ok) throw new Error('letter ' + res.status); return window.vaultDecryptBytes(new Uint8Array(await res.arrayBuffer())); }
    async function openedLetter(x) { if (!x.isNew) return; const path = x.path.replace(/new$/, 'read'); check(await within(20000, sb.storage.from(BOX).move(x.path, path))); x.path = path; x.isNew = false; }
    async function dropLetter(x) { check(await within(20000, sb.storage.from(BOX).remove([x.path]))); }

    /* for the site's very first set-up only: put old unprotected rows behind the site's encryption */
    async function migrate(onProgress) {
        if (!sb || !vault()) return; const rows = check(await sb.from(PAGES).select('*')) || [];
        const plain = async (s) => { if (!s) return false; try { await window.vaultDecryptBytes(window.base64ToBytes(s)); return false; } catch (e) { return true; } };
        for (let i = 0; i < rows.length; i++) { if (onProgress) onProgress(i + 1, rows.length); const r = rows[i], o = {}; for (const f of ['title', 'body', 'mood']) if (await plain(r[f])) o[f] = await window.vaultEncryptText(r[f]); if (Array.isArray(r.text_blocks) && r.text_blocks.length) { o.text_blocks = []; for (const t of r.text_blocks) o.text_blocks.push(t && await plain(t.text) ? { ...t, text: await window.vaultEncryptText(t.text) } : t); } if (Object.keys(o).length) check(await sb.from(PAGES).update(o).eq('id', r.id)); }
    }
    return { S, PLAIN, visit, lockKind, tryPass, openUp, forget, media, upload, dropFiles, markGone, unmark, leftovers, changed, push, flush, blank, at, pageFor, forgetBlank, remove, setLook, saveLook, lockUp, changePass, takeOff, finger, fingerOn, fingerOpen, fingerOff, letters, sendLetter, readLetter, openedLetter, dropLetter, migrate, dirty: () => S.pages.some((p) => p._dirty.size && !(blank(p) && !p.id)) };
};
