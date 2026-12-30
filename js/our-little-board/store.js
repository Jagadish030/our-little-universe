/* ─── Our Little Board: keeping it ───
   One scrambled row for each board, one private folder for its photos and
   voices. Pieces are merged one by one, the newest change to a piece wins, so
   both of you can work on the same board at once. Between two open phones the
   changes travel on a private channel; the database is written a little after
   you stop. A piece taken away stays as a small mark until its file is gone. */
OurBoard.createStore = function createStore(d) {
    'use strict';
    const P = OurBoard, sb = d.supabase, TABLE = 'patchwork_boards', BUCKET = 'patchwork', DAY = 864e5, { sleep } = P;
    const boards = new Map(), index = new Map(), urls = new Map(), key_ = () => typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
    const within = (ms, p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('The connection is slow')), ms))]), ask = async (q, ms = 20000) => { const { data, error } = await within(ms, q); if (error) throw Object.assign(new Error(error.message || 'Not saved'), { code: error.code }); return data; };

    /* ── this device: files stay scrambled here too ── */
    let dbp = null; const idb = () => dbp || (dbp = new Promise((ok, no) => { const r = indexedDB.open('oluPatchwork', 1); r.onupgradeneeded = () => { r.result.createObjectStore('files').createIndex('at', 'at'); r.result.createObjectStore('drafts'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
    const local = async (store, how, ...a) => { try { const db = await idb(); return await new Promise((ok, no) => { const t = db.transaction(store, how === 'get' || how === 'getAllKeys' ? 'readonly' : 'readwrite'), r = t.objectStore(store)[how](...a); r.onsuccess = () => ok(r.result); r.onerror = t.onabort = () => no(r.error); }); } catch (e) { return undefined; } };
    async function trim() { const l = await local('files', 'getAllKeys'); if (!l || l.length < 420) return; try { const db = await idb(), t = db.transaction('files', 'readwrite'), q = t.objectStore('files').index('at').openCursor(); let n = l.length - 340; q.onsuccess = () => { const c = q.result; if (c && n-- > 0) { c.delete(); c.continue(); } }; } catch (e) { /* next time */ } }

    /* ── photos and voices ── */
    const typeOf = (p) => (/\.webp$/.test(p) ? 'image/webp' : /\.png$/.test(p) ? 'image/png' : /\.m4a$/.test(p) ? 'audio/mp4' : /\.ogg$/.test(p) ? 'audio/ogg' : /\.webm$/.test(p) ? 'audio/webm' : 'image/jpeg');
    async function smaller(blob) { try { const im = await createImageBitmap(blob), k = Math.min(1, 1600 / Math.max(im.width, im.height)); if (k === 1 && blob.size < 7e5) { im.close(); return blob; } const c = P.el('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); im.close(); return await new Promise((ok) => c.toBlob((b) => ok(b || blob), 'image/webp', .86)); } catch (e) { return blob; } }
    function open(bucket, path) {
        const id = bucket + '/' + path; if (urls.has(id)) return urls.get(id);
        const p = (async () => {
            const have = await local('files', 'get', id); if (have) { try { const u = await window.vaultDecryptBytes(new Uint8Array(have.buf)); local('files', 'put', { ...have, at: Date.now() }, id); return URL.createObjectURL(new Blob([u], { type: have.type })); } catch (e) { /* another key: fetch it again */ } }
            const { signedUrl } = await ask(sb.storage.from(bucket).createSignedUrl(path, 600)), r = await within(45000, fetch(signedUrl)); if (!r.ok) throw new Error('file ' + r.status); const raw = new Uint8Array(await r.arrayBuffer()); let plain = raw; try { plain = await window.vaultDecryptBytes(raw); } catch (e) { if (bucket === BUCKET) throw e; /* an old photo from before the site was scrambled */ }
            let blob = new Blob([plain], { type: typeOf(path) }); if (bucket !== BUCKET) blob = await smaller(blob); const sealed = await window.vaultEncryptBlobForUpload(blob, blob.type); if (key_()) local('files', 'put', { at: Date.now(), type: blob.type, buf: await sealed.blob.arrayBuffer() }, id); return URL.createObjectURL(blob);
        })(); p.catch(() => urls.delete(id)); urls.set(id, p); return p;
    }
    const media = (it) => (it.p ? open(it.b || BUCKET, it.p) : Promise.reject(new Error('no file')));
    async function upload(blob, folder, ext) {
        if (!key_()) throw new Error('The site is locked'); await d.fresh(); const path = `${folder}/${crypto.randomUUID()}.${ext}`, s = await window.vaultEncryptBlobForUpload(blob, blob.type); await ask(sb.storage.from(BUCKET).upload(path, s.blob, { contentType: s.contentType, cacheControl: '31536000', upsert: false }), 90000); urls.set(BUCKET + '/' + path, Promise.resolve(URL.createObjectURL(blob))); local('files', 'put', { at: Date.now(), type: blob.type, buf: await s.blob.arrayBuffer() }, BUCKET + '/' + path); return path;
    }
    async function removeFiles(l) { if (!l.length) return; await ask(sb.storage.from(BUCKET).remove(l)); l.forEach((p) => { const id = BUCKET + '/' + p, u = urls.get(id); urls.delete(id); if (u) u.then((x) => URL.revokeObjectURL(x), () => {}); local('files', 'delete', id); }); }

    /* ── one board ── */
    const blank = (key) => ({ key, items: new Map(), look: P.When && key[0] === 'w' ? 'cork' : key[0] === 'm' ? 'linen' : 'kraft', lookAt: 0, rev: 0, dirty: false });
    const pack = (b) => JSON.stringify({ v: 1, look: [b.look, b.lookAt], it: [...b.items.values()].filter((x) => !x.own).map((x) => { const o = {}; for (const k in x) if (k[0] !== '_') o[k] = x[k]; return o; }) });
    const sane = (x) => x && typeof x.id === 'string' && x.id.length < 40 && x.m > 0 && (x.del || (typeof x.k === 'string' && (x.k === 'ink' ? Array.isArray(x.d) && Array.isArray(x.d[3]) : x.k === 'thread' ? x.a && x.b : isFinite(x.x) && isFinite(x.y))));
    const readDoc = async (text) => { const t = await window.vaultDecryptText(text), o = JSON.parse(t); if (!o || !Array.isArray(o.it)) throw new Error('This board could not be read'); return o; };
    /* the newest change to each piece wins; answers with what is different now */
    function merge(b, doc) { const l = []; for (const x of doc.it) { if (!sane(x)) continue; const o = b.items.get(x.id); if (o && !o.own && o.m >= x.m) continue; b.items.set(x.id, x); l.push(x.id); } if (doc.look && doc.look[1] > b.lookAt && P.LOOKS[doc.look[0]]) { [b.look, b.lookAt] = doc.look; l.look = true; } return l; }
    const newest = (b) => { let m = b.lookAt || 0; b.items.forEach((x) => { if (!x.own && x.m > m) m = x.m; }); return m; };
    async function session() { await d.fresh(); const { data } = await within(15000, sb.auth.getSession()); if (!data || !data.session) throw new Error('You are signed out'); if (!key_()) throw new Error('The site is locked'); }
    async function pull(b) { const row = await ask(sb.from(TABLE).select('key,doc,rev,snap_path,updated_by,updated_at').eq('key', b.key).maybeSingle()); b.at = Date.now(); if (!row) return []; b.rev = row.rev; note(row); return row.doc ? merge(b, await readDoc(row.doc)) : []; }
    /* a board read before is there at once, and what changed since comes in behind it */
    const loading = new Map(); let age = 0;
    function get(key) {
        const b = boards.get(key); if (b) { if (!(Date.now() - b.at < 6e4 && channelUp)) freshen(b); return Promise.resolve(b); }
        if (!loading.has(key)) { const p = read(key).finally(() => { if (loading.get(key) === p) loading.delete(key); }); loading.set(key, p); } return loading.get(key);
    }
    async function freshen(b, again = 0) {
        b.at = Date.now(); const mine = age;
        try { await session(); const l = await pull(b); if (mine !== age) return; if (b._old) { b._old = false; sweep(b); } if (l.length || l.look) { copy(b); d.onNews(b, l, true); } } catch (e) { b.at = 0; if (b._old && mine === age) { if (!again) d.onOld(b); if (again < 6) setTimeout(() => { if (b._old && mine === age) freshen(b, again + 1); }, 5000 * (again + 1)); } }
    }
    /* each board you saw stays on this device, scrambled, so it is there the moment you open it. A copy
       from the device never decides what is thrown away (_old), and one from long ago is not used:
       marks of removed pieces last 60 days */
    async function copy(b) { if (!key_() || !b.rev) return; try { const doc = await window.vaultEncryptText(pack(b)); if (key_()) await local('drafts', 'put', { at: Date.now(), rev: b.rev, doc }, 'seen:' + b.key); } catch (e) { /* it is read from the database then */ } }
    async function fromHere(key) { const c = await local('drafts', 'get', 'seen:' + key); if (!c || !c.doc || Date.now() - c.at > 30 * DAY) return null; try { const b = blank(key); merge(b, await readDoc(c.doc)); b.rev = c.rev; b._old = true; return b; } catch (e) { local('drafts', 'delete', 'seen:' + key); return null; } }
    async function read(key) {
        const mine = age; let b = await fromHere(key); if (!b) { await session(); b = blank(key); await pull(b); copy(b); } if (mine === age) boards.set(key, b);
        const draft = await local('drafts', 'get', key); if (draft) { try { const l = merge(b, await readDoc(draft)); if (l.length || l.look) { b.dirty = true; later(b, 400); } else local('drafts', 'delete', key); } catch (e) { local('drafts', 'delete', key); } }
        if (b._old) freshen(b); else sweep(b); return b;
    }
    /* a file whose piece was taken away a while ago, on any device */
    async function sweep(b, all) {
        if (b._old) return;
        const used = new Set(), gone = []; b.items.forEach((x) => { if (!x.del && x.p && !x.b) used.add(x.p); }); b.items.forEach((x) => { if (x.del && x.p && (all || Date.now() - x.m > DAY / 2)) gone.push(x); }); const old = [...b.items.values()].filter((x) => x.del && !x.p && Date.now() - x.m > 60 * DAY); old.forEach((x) => { b.items.delete(x.id); b.dirty = true; }); if (!gone.length) return;
        try { const l = [...new Set(gone.map((x) => x.p))].filter((p) => !used.has(p)); if (l.length) await removeFiles(l); gone.forEach((x) => { delete x.p; }); b.dirty = true; later(b, 1200); } catch (e) { console.error('our little board files', e); }
    }

    /* ── saving: a little after the last change, and never over someone's newer work ── */
    const tell = (s) => d.onState(s); let fails = 0;
    function later(b, ms = 2500) { clearTimeout(b._t); b._t = setTimeout(() => save(b), ms); }
    function touched(b, l) { b.dirty = true; b._v = (b._v || 0) + 1; tell('wait'); send('c', { k: b.key, it: l, look: l.length ? undefined : [b.look, b.lookAt] }); clearTimeout(b._d); b._d = setTimeout(() => draft(b), 700); later(b); }
    async function draft(b) { if (b.dirty && key_()) try { await local('drafts', 'put', await window.vaultEncryptText(pack(b)), b.key); } catch (e) { /* the next save has it */ } }
    function save(b) { if (b._saving) return b._saving.then(() => (b.dirty ? save(b) : true)); clearTimeout(b._t); if (!b.dirty) return Promise.resolve(true); b._saving = write(b).finally(() => { b._saving = null; }); return b._saving; }
    async function write(b) {
        tell('saving'); const v = b._v; b.dirty = false;
        try {
            await session();
            for (let i = 0; i < 6; i++) {
                const doc = await window.vaultEncryptText(pack(b)), row = { doc, rev: b.rev + 1, updated_by: d.me(), updated_at: new Date().toISOString() }; let ok = false;
                if (b.rev) ok = (await ask(sb.from(TABLE).update(row).eq('key', b.key).eq('rev', b.rev).select('rev'))).length > 0; else try { await ask(sb.from(TABLE).insert({ key: b.key, ...row }).select('rev')); ok = true; } catch (e) { if (e.code !== '23505') throw e; }
                if (ok) { b.rev++; const n = index.get(b.key) || {}; index.set(b.key, { ...n, rev: b.rev, by: d.me(), at: Date.parse(row.updated_at) }); break; }
                const l = await pull(b); if (l.length || l.look) d.onNews(b, l); if (i === 5) throw new Error('Too busy'); await sleep(60 + Math.random() * 200);
            }
            fails = 0; if (b._v === v && !b.dirty) { clearTimeout(b._d); await local('drafts', 'delete', b.key); tell('saved'); copy(b); } return true;
        } catch (e) { console.error('our little board save', e); b.dirty = true; draft(b); tell('failed'); fails++; later(b, Math.min(60000, 4000 * 2 ** Math.min(4, fails))); return false; }
    }
    const flush = () => Promise.all([...boards.values()].filter((b) => b.dirty || b._saving).map(save));
    const dirty = () => [...boards.values()].some((b) => b.dirty || b._saving);

    /* ── the small picture of each board; its name says which state it shows ── */
    function note(row) { const o = index.get(row.key) || {}; index.set(row.key, { ...o, rev: row.rev, snap: row.snap_path || '', by: +row.updated_by || 0, at: Date.parse(row.updated_at) || 0 }); }
    async function list() { await session(); (await ask(sb.from(TABLE).select('key,rev,snap_path,updated_by,updated_at'))).forEach(note); }
    const snapOf = (key) => (index.get(key) || {}).snap || '', stamp = (b) => newest(b).toString(36);
    const stale = (b) => { const s = snapOf(b.key); return b.rev > 0 && !s.includes('.' + stamp(b) + '.'); };
    async function putSnap(b, blob, mark = stamp(b)) {
        const was = snapOf(b.key), path = `snap/${b.key}.${mark}.webp`; if (was === path) return; if (blob) { const s = await window.vaultEncryptBlobForUpload(blob, blob.type); await ask(sb.storage.from(BUCKET).upload(path, s.blob, { contentType: s.contentType, cacheControl: '31536000', upsert: true }), 40000); urls.set(BUCKET + '/' + path, Promise.resolve(URL.createObjectURL(blob))); local('files', 'put', { at: Date.now(), type: blob.type, buf: await s.blob.arrayBuffer() }, BUCKET + '/' + path); }
        await ask(sb.from(TABLE).update({ snap_path: blob ? path : null }).eq('key', b.key).select('key')); index.set(b.key, { ...index.get(b.key), snap: blob ? path : '' }); send('s', { k: b.key, p: blob ? path : '', w: d.me() }); if (was) removeFiles([was]).catch(() => {}); trim();
    }

    /* ── live ── */
    let ch = null, channelUp = false, here = {}, seq = 0; const sid = P.newId();
    async function join() {
        if (ch || !sb.channel) return; const c = ch = sb.channel('olu-patchwork', { config: { private: true, broadcast: { self: false }, presence: { key: sid } } });
        c.on('broadcast', { event: 'p' }, async ({ payload: p }) => { try { const o = JSON.parse(await window.vaultDecryptText(p.x)); hear(o); } catch (e) { /* not for this key */ } }).on('presence', { event: 'sync' }, () => { here = {}; Object.values(c.presenceState()).flat().forEach((x) => { if (x.sid !== sid && x.who !== d.me()) here[x.who] = x.k; }); d.onHere(here); });
        try { await sb.realtime.setAuth(); } catch (e) { /* the channel tells */ } if (ch !== c) return; c.subscribe((s) => { const was = channelUp; channelUp = s === 'SUBSCRIBED'; if (channelUp) { look(shown); if (!was && seq++) refresh(); } });
    }
    let shown = ''; const look = (k) => { shown = k || ''; if (ch && channelUp) ch.track({ who: d.me(), sid, k: shown }).catch(() => {}); };
    const leave = () => { const c = ch; ch = null; channelUp = false; here = {}; seq = 0; if (c) sb.removeChannel(c); };
    async function send(t, o) { if (!ch || !channelUp || !key_()) return; if (t !== 's' && !Object.keys(here).length) return; try { const x = await window.vaultEncryptText(JSON.stringify({ t, ...o })); if (ch) ch.send({ type: 'broadcast', event: 'p', payload: { x } }); } catch (e) { /* the database has it */ } }
    const moving = (b, it) => { if (Object.values(here).includes(b.key)) send('m', { k: b.key, id: it.id, v: { x: it.x, y: it.y, r: it.r || 0, ...(it.w ? { w: it.w } : {}), ...(it.fs ? { fs: it.fs, mw: it.mw } : {}) } }); };
    function hear(o) { if (!o || !P.When.ok(o.k)) return; const b = boards.get(o.k); if (o.t === 's') { index.set(o.k, { ...index.get(o.k), snap: /^snap\/[\w.-]+$/.test(o.p) ? o.p : '', ...(o.w === 1 || o.w === 2 ? { by: o.w, at: Date.now() } : {}) }); d.onSnap(o.k); return; } if (!b) return; if (o.t === 'm') { d.onFar(b, o.id, o.v); return; } if (o.t === 'c') { const l = merge(b, { it: Array.isArray(o.it) ? o.it : [], look: o.look }); if (l.length || l.look) d.onNews(b, l); } }
    async function refresh() { const b = shown && boards.get(shown); if (!b) return; try { await session(); const row = await ask(sb.from(TABLE).select('rev').eq('key', b.key).maybeSingle()); if (row && row.rev !== b.rev) { const l = await pull(b); if (l.length || l.look) d.onNews(b, l); } } catch (e) { /* it tries again later */ } }

    /* ── how much room is used, for the whole site ── */
    async function space() { await session(); const r = await ask(sb.rpc('olu_space')), o = Array.isArray(r) ? r[0] : r; return { files: +o.files || 0, db: +o.db || 0, ours: +o.patchwork || 0 }; }
    function forget() { if (dirty()) return; age++; loading.clear(); boards.clear(); }
    return { BUCKET, get, touched, moving, save, flush, dirty, media, open, upload, list, snapOf, snapUrl: (p) => open(BUCKET, p), stale, stamp, putSnap, join, leave, look, here: () => here, refresh, sweep, space, forget, has: (k) => index.has(k), row: (k) => index.get(k), news: (k) => d.news(k) };
};
