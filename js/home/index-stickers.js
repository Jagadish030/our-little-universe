/* ─── Your own stickers ───
   Pictures you add yourself, for Our Little Board and the diary alike.
   Each one is made small here, scrambled like every other photo, and kept on
   one shelf in the private folder of Our Little Board. A board or a page that uses one
   gets its own small copy, under its own lock, so deleting a sticker from the
   shelf never leaves a hole anywhere. Its name holds what the shelf needs:
   my:<when>-<height in thousandths of its width>-<chance>.webp */
window.oluMyStickers = (() => {
    'use strict';
    const BOX = 'patchwork', DIR = 'stickers', KEY = /^my:([a-z0-9]{8})-(\d{2,5})-([a-z0-9]{8})\.webp$/, MOST = 800;
    const sb = () => window.mainSupabaseClient, C = () => window.oluDiaryCraft, el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const mk = (w, h) => { const c = el('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }, pen = (c, read) => { const g = c.getContext('2d', read ? { willReadFrequently: true } : undefined); g.imageSmoothingQuality = 'high'; return g; };
    const within = (ms, p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('The connection is slow')), ms))]), ask = async (q, ms = 20000) => { const { data, error } = await within(ms, q); if (error) throw new Error(error.message || 'Not saved'); return data; };
    const file = (key) => `${DIR}/${key.slice(3)}`;
    const arOf = (key) => { const m = KEY.exec(key || ''); return m ? clamp(+m[2] / 1000, .05, 20) : 1; };

    /* ── kept on this device too, still scrambled, so each is fetched once ── */
    let dbp = null; const idb = () => dbp || (dbp = new Promise((ok, no) => { const r = indexedDB.open('oluStickers', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }));
    const local = async (how, ...a) => { try { const db = await idb(); return await new Promise((ok, no) => { const t = db.transaction('files', how === 'get' ? 'readonly' : 'readwrite'), r = t.objectStore('files')[how](...a); r.onsuccess = () => ok(r.result); r.onerror = t.onabort = () => no(r.error); }); } catch (e) { return undefined; } };
    const urls = new Map(), addressOf = (u8) => URL.createObjectURL(new Blob([u8], { type: 'image/webp' }));
    function picture(key) {
        if (!KEY.test(key)) return Promise.reject(new Error('unknown sticker')); if (urls.has(key)) return urls.get(key);
        const p = (async () => { const have = await local('get', key); if (have) { try { return addressOf(await window.vaultDecryptBytes(new Uint8Array(have))); } catch (e) { /* another key: fetch it again */ } } const { signedUrl } = await ask(sb().storage.from(BOX).createSignedUrl(file(key), 600)), r = await within(45000, fetch(signedUrl)); if (!r.ok) throw new Error('sticker ' + r.status); const raw = await r.arrayBuffer(), u = await window.vaultDecryptBytes(new Uint8Array(raw)); local('put', raw, key); return addressOf(u); })();
        p.catch(() => urls.delete(key)); urls.set(key, p); return p;
    }
    const take = async (key) => ({ blob: await (await fetch(await picture(key))).blob(), ar: arOf(key) });
    async function session() { const { data } = await within(15000, sb().auth.getSession()); if (!data || !data.session) throw new Error('signed out'); if (!window.getSiteVaultKey || !window.getSiteVaultKey()) throw new Error('locked'); }
    /* newest first */
    async function list() { await session(); const l = await ask(sb().storage.from(BOX).list(DIR, { limit: 1000, sortBy: { column: 'name', order: 'desc' } })); return (l || []).map((f) => 'my:' + f.name).filter((k) => KEY.test(k)).sort().reverse(); }
    async function keep(blob, ar) {
        await session(); const key = `my:${Date.now().toString(36).padStart(8, '0')}-${clamp(Math.round(ar * 1000), 50, 20000)}-${[...crypto.getRandomValues(new Uint8Array(8))].map((x) => (x % 36).toString(36)).join('')}.webp`, s = await window.vaultEncryptBlobForUpload(blob, 'image/webp');
        await ask(sb().storage.from(BOX).upload(file(key), s.blob, { contentType: s.contentType, cacheControl: '31536000', upsert: false }), 90000); urls.set(key, Promise.resolve(URL.createObjectURL(blob))); s.blob.arrayBuffer().then((b) => local('put', b, key)); return key;
    }
    async function remove(key) { await session(); await ask(sb().storage.from(BOX).remove([file(key)])); urls.delete(key); local('delete', key); }

    /* ══ from any picture to a sticker ══ */
    async function read(f) { let im; try { im = await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch (e) { im = new Image(); const u = URL.createObjectURL(f); im.src = u; await im.decode(); setTimeout(() => URL.revokeObjectURL(u), 1e4); } const w = im.width || 600, h = im.height || 600, k = Math.min(1, 1200 / Math.max(w, h)), c = mk(w * k, h * k); pen(c, true).drawImage(im, 0, 0, c.width, c.height); if (im.close) im.close(); return c; }
    const clearShare = (c) => { const D = pen(c, true).getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < D.length; i += 4) if (D[i] < 40) n++; return n / (D.length / 4); };
    /* cut the empty edge away and make it no larger than it will ever be seen */
    function trim(c) { const w = c.width, h = c.height, D = pen(c, true).getImageData(0, 0, w, h).data; let x0 = w, y0 = h, x1 = -1, y1 = -1; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (D[(y * w + x) * 4 + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (x1 < 0) return null; const p = 2, W = x1 - x0 + 1, H = y1 - y0 + 1, k = Math.min(1, (MOST - 4) / Math.max(W, H)), o = mk(W * k + p * 2, H * k + p * 2); pen(o).drawImage(c, x0, y0, W, H, p, p, W * k, H * k); return o; }
    /* a plain background, as most stickers from the web have: found along the edge and taken away from there inwards */
    function peel(c) {
        const w = c.width, h = c.height, g = pen(c, true), im = g.getImageData(0, 0, w, h), D = im.data, rim = []; for (let x = 0; x < w; x += 2) rim.push(x, (h - 1) * w + x); for (let y = 0; y < h; y += 2) rim.push(y * w, y * w + w - 1);
        const mid = [0, 1, 2].map((k) => { const l = rim.map((i) => D[i * 4 + k]).sort((a, b) => a - b); return l[l.length >> 1]; }), off = (i) => Math.max(Math.abs(D[i * 4] - mid[0]), Math.abs(D[i * 4 + 1] - mid[1]), Math.abs(D[i * 4 + 2] - mid[2])); if (rim.filter((i) => off(i) < 26).length < rim.length * .88) return null;
        const out = new Uint8Array(w * h), q = []; for (const i of rim) if (!out[i] && off(i) < 30) { out[i] = 1; q.push(i); } while (q.length) { const i = q.pop(), x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < out.length && !out[j] && off(j) < 30) { out[j] = 1; q.push(j); } }
        let n = 0; for (const v of out) n += v; if (n < w * h * .04 || n > w * h * .985) return null;
        /* the pixels next to it are half background: work out how much, and take that colour out of them */
        for (let i = 0; i < out.length; i++) { if (out[i]) { D[i * 4 + 3] = 0; continue; } const x = i % w, near = (x && out[i - 1]) || (x < w - 1 && out[i + 1]) || (i >= w && out[i - w]) || (i < out.length - w && out[i + w]); if (!near) continue; const a = clamp(off(i) / 96, .12, 1); for (let k = 0; k < 3; k++) D[i * 4 + k] = clamp((D[i * 4 + k] - mid[k] * (1 - a)) / a, 0, 255); D[i * 4 + 3] = Math.round(a * 255); }
        const o = mk(w, h); pen(o, true).putImageData(im, 0, 0); return o;
    }
    /* a white border that follows its shape */
    function edged(c) { const e = Math.max(c.width, c.height) * .024, s = mk(c.width, c.height), z = pen(s), o = mk(c.width + e * 2.4, c.height + e * 2.4), q = pen(o), at = e * 1.2; z.drawImage(c, 0, 0); z.globalCompositeOperation = 'source-in'; z.fillStyle = '#fffdf8'; z.fillRect(0, 0, s.width, s.height); for (const f of [1, .6]) for (let i = 0; i < 40; i++) q.drawImage(s, at + Math.cos(i / 20 * Math.PI) * e * f, at + Math.sin(i / 20 * Math.PI) * e * f); q.drawImage(c, at, at); return o; }
    function rounded(c, share = .05) { const o = mk(c.width, c.height), g = pen(o), r = Math.min(c.width, c.height) * share; g.beginPath(); g.roundRect(0, 0, c.width, c.height, r); g.clip(); g.drawImage(c, 0, 0); return o; }
    const blobOf = async (c) => { let q = .9, b = null; for (let i = 0; i < 4; i++, q -= .1) { b = await new Promise((ok) => c.toBlob(ok, 'image/webp', q)); if (b && b.size < 14e4) break; } if (!b) throw new Error('no picture'); return b; };

    /* drawing around it by hand: the board's own scissors, fetched when needed */
    const script = (n) => new Promise((ok, no) => { const s = el('script'); s.src = `js/our-little-board/${n}.js`; s.onload = ok; s.onerror = () => { s.remove(); no(new Error(n)); }; document.head.append(s); });
    async function scissors(c) { if (!window.OurBoard) await script('kit'); if (!window.OurBoard.createCut) await script('cut'); const box = el('div', 'st-cut'); box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Draw around your sticker'); box.hidden = true; document.body.append(box); const cut = window.OurBoard.createCut({ box }); closing = () => cut.close(); try { return await cut.open(await new Promise((ok) => c.toBlob(ok, 'image/png'))); } finally { closing = null; box.remove(); } }

    /* ── a picture with nothing cut away yet: you choose how it should look ── */
    let closing = null; const onKey = (e) => { if (e.key !== 'Escape' || !closing) return; e.preventDefault(); e.stopImmediatePropagation(); closing(); }; addEventListener('keydown', onKey, true); addEventListener('popstate', () => { if (closing) closing(); });
    function choose(photo, of) {
        const cut = peel(photo), small = trim(photo), body = cut && trim(cut), l = []; if (body) l.push(['Cut out', body], ['Cut out, white edge', trim(edged(body))]); const r = rounded(small); l.push(['Whole picture', r]); if (!body) l.push(['With a white edge', trim(edged(r))]);
        const root = el('div', 'st-ask' + (document.body.classList.contains('dark-mode') ? ' is-evening' : ''), `<div class="st-card" role="dialog" aria-modal="true" aria-label="Your sticker"><h2>Your sticker</h2><div class="st-picks"></div><div class="st-row"><button type="button" class="st-btn" data-s="draw">Draw around it</button><button type="button" class="st-btn" data-s="no">Cancel</button></div></div>`), g = root.querySelector('.st-picks'); if (of) root.querySelector('h2').textContent = 'Your sticker, ' + of;
        return new Promise((ok) => {
            const back = document.activeElement, end = (v) => { closing = null; root.remove(); if (back && back.isConnected) back.focus({ preventScroll: true, focusVisible: false }); ok(v); }; closing = () => end(null);
            l.forEach(([name, c]) => { const b = el('button', '', '<i></i><span></span>'); b.type = 'button'; b.lastChild.textContent = name; b.firstChild.append(c); b.addEventListener('click', () => end(c)); g.append(b); });
            root.addEventListener('click', async (e) => { const s = e.target === root ? 'no' : (e.target.closest('[data-s]') || { dataset: {} }).dataset.s; if (s === 'no') end(null); if (s === 'draw') { root.hidden = true; let r2 = null; try { r2 = await scissors(photo); } catch (x) { console.error('sticker scissors', x); } if (r2) { closing = null; root.remove(); ok(r2); } else { root.hidden = false; closing = () => end(null); } } });
            root.addEventListener('keydown', (e) => { if (e.key !== 'Tab') return; const q = [...root.querySelectorAll('button')], a = q[0], z = q[q.length - 1], f = document.activeElement; if (e.shiftKey ? f === a : f === z) { e.preventDefault(); (e.shiftKey ? z : a).focus(); } }); document.body.append(root); g.firstChild.focus({ preventScroll: true, focusVisible: false });
        });
    }
    async function make(f, of) { const c = await read(f); let v; if (clearShare(c) > .03) v = trim(c); else v = await choose(c, of); if (!v) return null; return v.blob ? { blob: v.blob, ar: v.ar } : { blob: await blobOf(v), ar: v.height / v.width }; }

    /* o: say(text), wait(text or ''), done(names) */
    const input = el('input'); input.type = 'file'; input.accept = 'image/*'; input.multiple = true; input.hidden = true; input.id = 'myStickerFile'; document.body.append(input); let now = null;
    input.addEventListener('change', async () => {
        const l = [...input.files].slice(0, 24), o = now; now = null; input.value = ''; if (!l.length || !o) return; const made = []; let bad = 0, lost = 0;
        for (let i = 0; i < l.length; i++) { let s = null; try { s = await make(l[i], l.length > 1 ? `${i + 1} of ${l.length}` : ''); } catch (e) { console.error('sticker', e); bad++; continue; } if (!s) continue; o.wait(l.length > 1 ? `Adding sticker ${i + 1} of ${l.length}` : 'Adding your sticker'); try { made.push(await keep(s.blob, s.ar)); } catch (e) { console.error('sticker', e); lost++; } o.wait(''); }
        if (made.length) o.done(made); if (lost) o.say(lost > 1 ? `${lost} stickers were not saved. Check your connection.` : 'Your sticker was not saved. Check your connection.'); else if (bad) o.say('That picture could not be opened. Try a PNG, JPG or WebP.');
    });
    function add(o) { now = o; input.click(); }

    /* ── the shelf: a plus, then yours, newest first ── */
    function shelf(box, o) {
        const g = el('div', o.grid + ' st-shelf'), foot = el('p', 'st-foot'), tidy = el('button', 'st-tidy', 'Delete some'); tidy.type = 'button'; let off = false, seen = null;
        const plus = el('button', 'st-plus', C().icon('plus') + '<span>Add yours</span>'); plus.type = 'button'; plus.addEventListener('click', o.add); g.append(plus); box.replaceChildren(g, foot); foot.textContent = 'Getting your stickers';
        const face = () => { const n = g.querySelectorAll('.st-one').length; foot.textContent = off ? 'Tap a sticker twice to delete it. Boards and diary pages keep theirs.' : n ? 'You both see this shelf.' : 'Add a picture from your device. A plain background can be taken away for you. You both see this shelf.'; if (n) foot.append(tidy); tidy.textContent = off ? 'Done' : 'Delete some'; g.classList.toggle('is-tidy', off); g.querySelectorAll('.is-sure').forEach((x) => x.classList.remove('is-sure')); };
        tidy.addEventListener('click', () => { off = !off; face(); });
        const one = (key) => { const b = el('button', 'st-one'); b.type = 'button'; b.setAttribute('aria-label', 'Your sticker'); b._key = key; b.addEventListener('click', async () => { if (!off) { o.pick(key); return; } if (!b.classList.contains('is-sure')) { g.querySelectorAll('.is-sure').forEach((x) => x.classList.remove('is-sure')); b.classList.add('is-sure'); return; } b.disabled = true; try { await remove(key); b.remove(); if (!g.querySelector('.st-one')) off = false; face(); } catch (e) { console.error('sticker', e); b.disabled = false; o.say('It was not deleted. Check your connection.'); } }); return b; };
        seen = new IntersectionObserver((l) => l.forEach((x) => { if (!x.isIntersecting) return; seen.unobserve(x.target); picture(x.target._key).then((u) => { const im = el('img'); im.alt = ''; im.src = u; x.target.append(im); }, () => x.target.classList.add('is-lost')); }), { rootMargin: '160px' });
        list().then((l) => { if (!g.isConnected) return; l.forEach((k) => { const b = one(k); g.append(b); seen.observe(b); }); face(); }, (e) => { console.error('stickers', e); foot.textContent = 'Your stickers could not be loaded. Check your connection.'; });
    }
    return { take, picture, list, add, shelf, remove, make: { read, peel, trim, edged, clearShare }, file, BOX };
})();
