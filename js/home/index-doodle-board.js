/* ─── The drawing board of the Doodles wall ───
   Brushes, shapes, fill, stickers and zoom come from the Pictionary board
   (js/pictionary/ink.js, board.js, tools.js), which is loaded the first
   time a board is opened. This file adds what doodles need on top of it:
   two people drawing at once, a photo under the drawing, drafts that keep
   themselves, live drawing over a private channel, and the replay.

   A drawing is a list of steps. Every step carries its place in the list
   (k), so both devices always end up with exactly the same picture, however
   the messages arrived, and undo can take back your own last step only. */
(() => {
'use strict';
const KIT = ['js/pictionary/ink.js', 'js/pictionary/board.js', 'js/pictionary/tools.js'];
let kit = null, P = null, DoodleBoard = null;
const addScript = (src) => new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = src; s.async = false; s.onload = ok;
    s.onerror = () => { s.remove(); no(new Error('Could not load ' + src)); }; document.head.append(s);
});
function loadKit() {
    if (!kit) kit = KIT.reduce((p, src) => p.then(() => addScript(src)), Promise.resolve()).then(define).catch((e) => { kit = null; throw e; });
    return kit;
}
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const after = (a, b) => a.k > b.k || (a.k === b.k && a.id > b.id);
const sortSteps = (l) => l.sort((a, b) => (after(a, b) ? 1 : -1));
function cleanStep(o) { const s = P.cleanStep(o); s.p = P.cleanPoints(o.p); s.k = Math.max(0, Number(o.k) || 0); s.by = Number(o.by) === 2 ? 2 : 1; if (o.lock) s.lock = 1; if (o.a) s.a = 1; return s; }
const loadImg = (src) => new Promise((ok) => { if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

/* a photo under the drawing: whole picture, with its own colours softly filling the sides */
function drawPhoto(x, img) {
    const { W, H } = P, iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height; if (!iw || !ih) return;
    const fit = (w, h, cover) => { const k = (cover ? Math.max : Math.min)(w / iw, h / ih); return [(w - iw * k) / 2, (h - ih * k) / 2, iw * k, ih * k]; };
    const s = P.mk(28, 21), sx = s.getContext('2d'); sx.drawImage(img, ...fit(28, 21, true));
    x.save(); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, W, H); x.fillStyle = 'rgba(255,250,242,.28)'; x.fillRect(0, 0, W, H); x.drawImage(img, ...fit(W, H, false)); x.restore();
}

function define() {
    P = window.PictInk; const Base = window.PictBoard, { W, H } = P;
    DoodleBoard = class extends Base {
        /* o adds: me() → 1 or 2 */
        constructor(o) {
            super(o); this.fars = new Map();
            this.farCv = document.createElement('canvas'); this.farCv.className = 'sheet-c'; this.farCv.width = W * 2; this.farCv.height = H * 2; this.inkCv.after(this.farCv);
            this.fx = this.farCv.getContext('2d'); this.fx.setTransform(2, 0, 0, 2, 0, 0);
        }
        reset() { this.gone = new Set(); this.clock = 0; this.photo = null; this.photoImg = null; this.photoAt = 0; if (this.fars) { this.fars.clear(); this.wipeFar(); } super.reset(); this.sheet = uid(); this.born = Date.now(); }
        revive() { this.gkey = ''; this.fx.setTransform(2, 0, 0, 2, 0, 0); this.wipeFar(); super.revive(); }
        ground(name) { const key = name + '|' + (this.photoImg ? this.photoAt : 0); this.board = name; if (this.gkey === key) return; this.gkey = key; P.paintBoard(this.bx, name); if (this.photoImg) drawPhoto(this.bx, this.photoImg); }
        async setPhoto(src, at, quiet) {
            const img = await loadImg(src); if (src && !img) return false;
            this.photo = src || null; this.photoImg = img; this.photoAt = at || Date.now(); this.ground(this.board || 'paper');
            if (!quiet) this.send({ k: 'photo', photo: this.photo, at: this.photoAt }); this.changed(); return true;
        }

        /* ── steps in one fixed order ── */
        spec(n) { const st = super.spec(n); this.stamp(st); return st; }
        stamp(st) { if (!st.k) { st.k = ++this.clock; st.by = this.me(); } return st; }
        meta(st) { const o = super.meta(st); o.k = st.k; o.by = st.by; if (st.lock) o.lock = 1; return o; }
        commit(st) { this.stamp(st); super.commit(st); }
        add(st) { this.place(st); this.changed(); }
        place(st) {
            let i = this.steps.length; while (i > 0 && after(this.steps[i - 1], st)) i--;
            this.steps.splice(i, 0, st); if (i < this.steps.length - 1) this.forget(i); this.paint();
        }
        paint() { if (this.sel) this.sel.stale = 1; else this.show(this.steps.length); }
        rebuild() { this.snaps = []; this.at = 1e9; this.show(this.steps.length); }
        erasing() { if (this.cur && this.cur.n === 'erase') return true; if (this.fars) for (const s of this.fars.values()) if (s.n === 'erase') return true; return false; }
        remember(n) { if (!this.erasing()) super.remember(n); }
        /* a stroke joins the list only once it is finished */
        down(e) { super.down(e); const i = this.cur ? this.steps.indexOf(this.cur) : -1; if (i >= 0) this.steps.splice(i, 1); }
        finish(st) { this.wipe(); if (st.n === 'erase') this.at = 1e9; this.place(st); }
        settle() {}
        stopCur() {
            const st = this.cur; super.stopCur(); if (!st || this.cur || this.steps.includes(st)) return;
            if (st.n === 'erase') this.rebuild(); if (st.sent) this.send({ k: 'x', id: st.id });
        }
        dropSel(keep) { const s = this.sel; super.dropSel(keep); if (s && s.stale) this.rebuild(); }
        flush(st, last) {
            clearTimeout(this.outT); this.outT = null; if (!st || (!this.out.length && !last)) return; st.sent = 1;
            this.send({ k: 's', s: this.meta(st), p: this.out, ...(last ? { e: 1, len: st.p.length } : {}) }); this.out = [];
        }
        post(st) { for (let i = 0; i < Math.max(1, st.p.length); i += 500) this.send({ k: 's', s: this.meta(st), p: st.p.slice(i, i + 500), ...(i + 500 >= st.p.length ? { e: 1, len: st.p.length } : {}) }); }

        /* ── undo and redo: only what you drew yourself ── */
        mine() { for (let i = this.steps.length - 1; i >= 0; i--) { const s = this.steps[i]; if (s.by === this.me() && !s.lock && !s.a) return i; } return -1; }
        undo() {
            if (this.sel || this.lasso) return this.dropSel(false); if (this.cur) return; const i = this.mine();
            if (i < 0) { if (this.steps.length) this.say('Nothing of yours left to undo'); return; }
            const [st] = this.steps.splice(i, 1); this.gone.add(st.id); this.future.push(st); this.forget(i); this.paint(); this.send({ k: 'x', id: st.id }); this.changed();
        }
        redo() { if (this.sel || this.cur) return; const st = this.future.pop(); if (!st) return; const n = { ...st, id: this.id(), mem: undefined, drawn: 0 }; this.add(n); this.post(n); this.changed(); }

        /* ── strokes arriving from the other person ── */
        wipeFar() { if (!this.fx) return; this.fx.clearRect(0, 0, W, H); this.farCv.style.opacity = ''; }
        growFar(st) {
            if (!st.p.length) return;
            if (st.n === 'erase') { this.ink.base(); const x = this.ink.x; x.save(); x.globalCompositeOperation = 'destination-out'; P.mark(x, st, this.board, st.drawn || 0); x.restore(); }
            else { this.farCv.style.opacity = st.o < 1 ? st.o : ''; if (P.whole(st.n)) this.fx.clearRect(0, 0, W, H); P.mark(this.fx, st, this.board, P.whole(st.n) ? 0 : st.drawn || 0); } st.drawn = st.p.length;
        }
        receive(m) {
            const id = String((m.k === 's' ? m.s && m.s.id : m.id) || ''); if (!id) return;
            if (m.k === 's') {
                if (this.gone.has(id) || this.steps.some((s) => s.id === id)) return; let st = this.fars.get(id);
                if (!st) { st = cleanStep({ ...m.s, p: [] }); this.clock = Math.max(this.clock, st.k); this.fars.set(id, st); }
                st.p.push(...P.cleanPoints(m.p));
                if (!m.e) return this.growFar(st);
                this.fars.delete(id); this.wipeFar(); if (st.n === 'erase') this.at = 1e9;
                if (typeof m.len === 'number' && m.len !== st.p.length) { this.paint(); if (this.lost) this.lost(); return; }
                this.place(st); this.changed();
            } else if (m.k === 'x') {
                this.gone.add(id); const f = this.fars.get(id), i = this.steps.findIndex((s) => s.id === id);
                if (f) { this.fars.delete(id); this.wipeFar(); if (f.n === 'erase') this.rebuild(); }
                if (i >= 0) { this.steps.splice(i, 1); this.forget(i); this.paint(); } this.changed();
            }
        }

        /* ── the whole drawing as data ── */
        get empty() { return !this.photo && !this.steps.length; }
        doc() { return { v: 1, sheet: this.sheet, born: this.born, photo: this.photo, photoAt: this.photoAt, steps: this.steps.map((s) => ({ ...this.meta(s), p: s.p })), gone: Array.from(this.gone).slice(-600) }; }
        async loadDoc(d, lock) {
            this.reset(); if (d) {
                if (d.sheet) this.sheet = String(d.sheet); if (d.born) this.born = Number(d.born) || this.born; (d.gone || []).forEach((g) => this.gone.add(String(g)));
                if (d.photo) await this.setPhoto(d.photo, d.photoAt, true);
                this.steps = sortSteps((d.steps || []).slice(0, 6000).map(cleanStep)); if (lock) this.steps.forEach((s) => { s.lock = 1; });
                this.clock = this.steps.reduce((m, s) => Math.max(m, s.k), 0); this.rebuild();
            } this.changed();
        }
        /* joins two versions of a drawing; nothing either of you drew is lost */
        async mergeDoc(d) {
            (d.gone || []).forEach((g) => this.gone.add(String(g))); const have = new Set(this.steps.map((s) => s.id));
            const more = (d.steps || []).map(cleanStep).filter((s) => !have.has(s.id)); this.steps = sortSteps(this.steps.concat(more).filter((s) => !this.gone.has(s.id)));
            this.clock = this.steps.reduce((m, s) => Math.max(m, s.k), this.clock); for (const id of Array.from(this.fars.keys())) if (this.steps.some((s) => s.id === id)) this.fars.delete(id); this.wipeFar();
            if (d.photoAt && d.photoAt > this.photoAt) await this.setPhoto(d.photo, d.photoAt, true); if (this.sel) this.sel.stale = 1; else this.rebuild(); this.changed();
        }
        /* a page was pinned: start the next one, keeping whatever was drawn in the meantime */
        async turnPage(have, sheet) {
            if (this.cur) this.end(); const had = new Set(have), d = this.doc(), born = Date.now();
            await this.loadDoc({ steps: d.steps.filter((s) => !had.has(s.id) && s.n !== 'board'), sheet: sheet || uid(), born, gone: d.gone });
        }
        mark() { let h = this.photoAt % 1e9; for (const s of this.steps) for (let i = 0; i < s.id.length; i++) h = (Math.imul(h, 31) + s.id.charCodeAt(i)) | 0; return h; }
        /* is there really something to see? (a rubbed-out page counts as empty) */
        hasInk() {
            if (this.photo) return true; if (!this.steps.some((s) => !['erase', 'board', 'clear', 'cut'].includes(s.n))) return false;
            const c = P.mk(200, 150), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(this.inkCv, 0, 0, 200, 150); const d = x.getImageData(0, 0, 200, 150).data;
            for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return true; return false;
        }
    };
}

/* ── a finished picture of any size ── */
const useful = (steps) => { let from = 0; for (let i = steps.length - 1; i > 0; i--) if (steps[i].n === 'clear') { from = i + 1; break; } return steps.slice(from); };
async function picture(doc, scale) {
    await loadKit(); const { W, H } = P, all = doc.steps.map(cleanStep), board = P.boardOf(all), ink = new P.Ink(P.mk(1, 1), scale);
    for (const s of useful(all)) ink.apply(s, board);
    const out = P.mk(W * scale, H * scale), x = out.getContext('2d'); x.setTransform(scale, 0, 0, scale, 0, 0); P.paintBoard(x, board); const img = await loadImg(doc.photo); if (img) drawPhoto(x, img); x.drawImage(ink.cv, 0, 0, W, H); return out;
}
/* WebP where the browser can write it, otherwise JPEG: both far smaller than PNG */
async function toBlob(canvas, q) {
    const make = (type) => new Promise((ok) => canvas.toBlob(ok, type, q)); let b = await make('image/webp'); if (!b || b.type !== 'image/webp') b = await make('image/jpeg');
    if (!b) throw new Error('The picture could not be made'); return b;
}
async function shrink(src, max, q) {
    const img = src instanceof HTMLImageElement ? src : await loadImg(src); if (!img || !img.naturalWidth) return null;
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const x = c.getContext('2d'); x.fillStyle = '#FFFDF7'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, c.width, c.height); return toBlob(c, q);
}
const dataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });

/* ── watching a doodle being drawn again ── */
async function player(host, doc, on) {
    await loadKit(); const { W, H } = P, S = 2, all = doc.steps.map(cleanStep), board = P.boardOf(all), steps = useful(all).filter((s) => s.n !== 'board');
    const cv = [0, 1, 2].map(() => { const c = document.createElement('canvas'); c.className = 'dp-c'; return c; }), pen = document.createElement('span'); pen.className = 'dp-pen'; host.append(...cv, pen);
    const [bg, inkCv, live] = cv; bg.width = live.width = W * S; bg.height = live.height = H * S; const bx = bg.getContext('2d'), lx = live.getContext('2d'); bx.setTransform(S, 0, 0, S, 0, 0); lx.setTransform(S, 0, 0, S, 0, 0);
    P.paintBoard(bx, board); const img = await loadImg(doc.photo); if (img) drawPhoto(bx, img); const ink = new P.Ink(inkCv, S);
    const free = (s) => P.isBrush(s.n) || s.n === 'erase', weight = steps.map((s) => (free(s) ? Math.max(8, Math.min(420, s.p.length)) : s.n === 'fill' ? 12 : 16)), total = weight.reduce((a, b) => a + b, 0) || 1, ms = Math.max(3500, Math.min(26000, total * 13));
    let i = 0, inStep = 0, playing = false, raf = 0, last = 0, spent = 0, rate = 1;
    const wipe = () => { lx.clearRect(0, 0, W, H); live.style.opacity = ''; };
    const part = (s, q) => {
        if (!free(s)) { if (P.isShape(s.n) && s.p.length > 1) { const a = s.p[0], b = s.p[s.p.length - 1], t = { ...s, p: [a, [a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]] }; wipe(); live.style.opacity = s.o < 1 ? s.o : ''; P.mark(lx, t, board, 0); return t.p[1]; } return s.p[0]; }
        const n = Math.max(1, Math.round(s.p.length * q)), from = s.shown || 0; if (n <= from) return s.p[n - 1]; const t = Object.assign(s.half || (s.half = { ...s, p: [] }), { p: s.p.slice(0, n) });
        if (s.n === 'erase') { ink.base(); ink.x.save(); ink.x.globalCompositeOperation = 'destination-out'; P.mark(ink.x, t, board, from); ink.x.restore(); }
        else { live.style.opacity = s.o < 1 ? s.o : ''; if (P.whole(s.n)) lx.clearRect(0, 0, W, H); P.mark(lx, t, board, P.whole(s.n) ? 0 : from); } s.shown = n; return s.p[n - 1];
    };
    const endStep = (s) => { wipe(); s.shown = 0; s.half = null; ink.apply(s, board); };
    const at = (p) => { pen.style.display = p ? '' : 'none'; if (p) { pen.style.left = p[0] / W * 100 + '%'; pen.style.top = p[1] / H * 100 + '%'; } };
    const tell = () => on && on({ at: Math.min(1, spent / total), playing, done: i >= steps.length });
    function go(amount) { while (amount > 0 && i < steps.length) { const left = weight[i] - inStep; if (amount >= left) { endStep(steps[i]); amount -= left; spent += left; i++; inStep = 0; } else { inStep += amount; spent += amount; at(part(steps[i], inStep / weight[i])); amount = 0; } } if (i >= steps.length) { at(null); playing = false; } }
    function tick(t) { if (!playing) return; const dt = Math.min(80, t - last); last = t; go(dt / ms * total * rate); tell(); if (playing) raf = requestAnimationFrame(tick); }
    const api = {
        play() { if (playing) return; if (i >= steps.length) api.seek(0); playing = true; last = performance.now(); raf = requestAnimationFrame(tick); tell(); },
        pause() { playing = false; cancelAnimationFrame(raf); tell(); }, toggle() { if (playing) api.pause(); else api.play(); },
        seek(q) { wipe(); ink.clear(); steps.forEach((s) => { s.shown = 0; s.half = null; }); i = inStep = spent = 0; at(null); go(Math.max(0, Math.min(1, q)) * total); tell(); },
        speed(v) { rate = v; },
        stop() { playing = false; cancelAnimationFrame(raf); cv.forEach((c) => { c.width = c.height = 1; c.remove(); }); pen.remove(); }
    }; at(null); tell(); return api;
}

/* ── drafts: kept on this device, locked with your passphrase like everything else ── */
const ready = () => typeof window.getSiteVaultKey === 'function' && !!window.getSiteVaultKey();
const Drafts = {
    db: null,
    open() { return this.db || (this.db = new Promise((ok, no) => { const r = indexedDB.open('oluDoodles', 1); r.onupgradeneeded = () => r.result.createObjectStore('drafts'); r.onsuccess = () => ok(r.result); r.onerror = () => { this.db = null; no(r.error); }; })); },
    async run(mode, fn) { const db = await this.open(); return new Promise((ok, no) => { const t = db.transaction('drafts', mode), q = fn(t.objectStore('drafts')); t.oncomplete = () => ok(q.result); t.onerror = () => no(t.error); }); },
    async put(k, v) { if (!ready()) return false; const s = await window.vaultEncryptText(JSON.stringify(v)); await this.run('readwrite', (o) => o.put(s, k)); return true; },
    async get(k) { try { const s = await this.run('readonly', (o) => o.get(k)); return s ? JSON.parse(await window.vaultDecryptText(s)) : null; } catch (e) { return null; } },
    async del(k) { try { await this.run('readwrite', (o) => o.delete(k)); } catch (e) { /* nothing was kept */ } }
};

/* ── drawing together: a private channel, and every message locked as well ── */
const PIECE = 60000;
/* o: supabase, board(), me, pinned(sheet), onState({ status, others }), onCursor(x, y | null), onNew(), say */
function live(o) {
    const sid = uid().slice(0, 8), parts = new Map(); let ch = null, open = false, others = 0, whos = [], out = Promise.resolve(), inn = Promise.resolve(), sumT = 0, stopped = false;
    const tell = (status) => o.onState({ status, others, whos });
    async function raw(text) {
        const c = await window.vaultEncryptText(text); if (!ch || !open) return;
        if (c.length <= PIECE) { await ch.send({ type: 'broadcast', event: 'm', payload: { f: sid, c } }); return; }
        const g = uid().slice(0, 8), n = Math.ceil(c.length / PIECE); for (let i = 0; i < n; i++) await ch.send({ type: 'broadcast', event: 'm', payload: { f: sid, g, i, n, c: c.slice(i * PIECE, (i + 1) * PIECE) } });
    }
    function send(m) { if (!open || !others || !ready()) return; const text = JSON.stringify(m); out = out.then(() => raw(text)).catch((e) => console.warn('duet send', e)); if (m.k === 's' || m.k === 'x' || m.k === 'photo') sum(); }
    /* once things are quiet, compare; if anything got lost on the way, send the drawing again */
    function sum() { clearTimeout(sumT); sumT = setTimeout(() => { const b = o.board(); if (!b.cur && !b.fars.size) send({ k: 'sum', h: b.mark() }); }, 1800); }
    const hello = () => send({ k: 'hi' }), state = () => { if (!o.board().empty) send({ k: 'state', doc: o.board().doc() }); };
    async function got(m) {
        const b = o.board(); if (stopped) return;
        if (m.k === 's' || m.k === 'x') b.receive(m);
        else if (m.k === 'photo') { if (m.at > b.photoAt) await b.setPhoto(m.photo, m.at, true); }
        else if (m.k === 'at') o.onCursor(Number(m.x), Number(m.y)); else if (m.k === 'off') o.onCursor(null);
        else if (m.k === 'hi') state(); else if (m.k === 'sum') { if (!b.cur && !b.fars.size && m.h !== b.mark()) { hello(); state(); } }
        else if (m.k === 'new') { if (m.old === b.sheet || b.empty) { await b.turnPage(m.have || [], m.sheet); if (!b.empty) state(); } o.onNew(m); }
        else if (m.k === 'state' && m.doc) {
            const d = m.doc; if (o.pinned(d.sheet)) return; if (o.pinned(b.sheet)) await b.loadDoc(null);
            if (b.empty && !b.gone.size) await b.loadDoc(d); else { const same = d.sheet === b.sheet; await b.mergeDoc(d); if (!same && String(d.sheet) < b.sheet) { b.sheet = String(d.sheet); b.born = d.born; } }
        }
    }
    async function receive(p) {
        if (!p || !p.c || p.f === sid) return; let c = String(p.c);
        if (p.g) { const key = p.f + p.g, l = parts.get(key) || []; l[p.i] = c; parts.set(key, l); if (l.filter(Boolean).length < p.n) return; parts.delete(key); c = l.join(''); if (parts.size > 20) parts.clear(); }
        let m; try { m = JSON.parse(await window.vaultDecryptText(c)); } catch (e) { return; } await got(m);
    }
    async function start() {
        if (!o.supabase || !ready()) { tell('off'); return; } tell('joining');
        try { await o.supabase.realtime.setAuth(); } catch (e) { /* the channel answers with an error if we are signed out */ } if (stopped) return;
        ch = o.supabase.channel('duet-doodle-live', { config: { private: true, broadcast: { self: false }, presence: { key: sid } } });
        ch.on('broadcast', { event: 'm' }, ({ payload }) => { inn = inn.then(() => receive(payload)).catch((e) => console.warn('duet', e)); });
        ch.on('presence', { event: 'sync' }, () => {
            let n = 0; whos = []; Object.entries(ch.presenceState()).forEach(([k, l]) => { if (k !== sid && l.length) { n++; whos.push(Number(l[0].who)); } }); const more = n > others; others = n; if (!n) o.onCursor(null); tell('on'); if (more) hello();
        });
        ch.subscribe((s) => { if (stopped) return; if (s === 'SUBSCRIBED') { open = true; ch.track({ who: o.me }); tell('on'); } else { open = false; others = 0; whos = []; tell(s === 'CLOSED' ? 'off' : 'lost'); } });
    }
    let lastAt = 0;
    return {
        start, send, hello, get others() { return others; },
        cursor(x, y) { const t = performance.now(); if (x === null) { send({ k: 'off' }); return; } if (t - lastAt < 90) return; lastAt = t; send({ k: 'at', x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 }); },
        async stop() { stopped = true; clearTimeout(sumT); const c = ch; ch = null; open = false; others = 0; if (c) { try { await o.supabase.removeChannel(c); } catch (e) { /* already gone */ } } }
    };
}

window.OluBoard = { loadKit, make: (o) => new DoodleBoard(o), tools: (o) => window.PictTools.build(o), picture, toBlob, shrink, dataUrl, loadImg, player, Drafts, live, ready, uid, get P() { return P; } };
})();
