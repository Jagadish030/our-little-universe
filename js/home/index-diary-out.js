/* ─── Things that leave the diary ───
   A page as a sharp picture, the whole diary as a PDF book, a page as a sealed
   letter, and the small sounds of paper and brass. Pictures and books are made
   on this device and saved on this device; nothing is sent anywhere for it. */
window.createOluDiaryOut = function createOluDiaryOut(d) {
    'use strict';
    const K = 3.6, W = 340, A5 = 481, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    const el = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
    const dataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
    const save = (blob, name) => { const a = el('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; a.hidden = true; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); };

    /* ── the diary's own styles and the handwriting, so a picture looks the same ── */
    let sheetText = '', faces = null; const kept = new Map();
    function styles() { if (!sheetText) { const s = [...document.styleSheets].find((x) => /css\/diary\.css/.test(x.href || '')); sheetText = [...s.cssRules].map((r) => r.cssText).join('\n'); } return sheetText; }
    async function fontsFor(text) {
        if (!faces) { const link = document.querySelector('link[href*="fonts.googleapis.com/css"]'); if (!link) { faces = []; return ''; } const css = await (await fetch(link.href)).text(); faces = [...css.matchAll(/@font-face\s*{([^}]*)}/g)].map((m) => { const g = (k) => ((m[1].match(new RegExp(k + ':\\s*([^;]+)')) || [])[1] || '').trim(); return { css: m[1], family: g('font-family').replace(/['"]/g, ''), url: (m[1].match(/url\(([^)]+)\)/) || [])[1], range: g('unicode-range').split(',').map((r) => r.trim().replace(/^U\+/i, '').split('-').map((x) => parseInt(x.replace(/\?/g, '0'), 16))).filter((r) => r[0] >= 0) }; }); }
        const codes = new Set([...text].map((c) => c.codePointAt(0))), need = faces.filter((f) => f.url && text.includes(f.family) && (!f.range.length || [...codes].some((c) => f.range.some(([a, b]) => c >= a && c <= (b || a))))); let out = '';
        for (const f of need) { if (!kept.has(f.url)) kept.set(f.url, await dataUrl(await (await fetch(f.url.replace(/['"]/g, ''))).blob())); out += `@font-face{${f.css.replace(f.url, kept.get(f.url))}}\n`; } return out;
    }
    /* one element, drawn exactly as the browser shows it */
    async function draw(node, w, h, vw = w, vh = h) {
        const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), fo = document.createElementNS(NS, 'foreignObject'); svg.setAttribute('width', w); svg.setAttribute('height', h); svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`); fo.setAttribute('width', vw); fo.setAttribute('height', vh); fo.append(node); svg.append(fo);
        let xml = new XMLSerializer().serializeToString(svg).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, ''); const css = styles(), font = await fontsFor(xml + ' Quicksand ' + (xml.includes('dy-label') ? 'Playfair Display' : '')), safe = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); xml = xml.replace(/(<foreignObject[^>]*>)/, (m) => `<style>${safe(font + css)}</style>${m}`);
        const blobs = [...new Set(xml.match(/blob:https?:[^"')\s&<]+/g) || [])]; for (const b of blobs) { let u = ''; try { u = await dataUrl(await (await fetch(b)).blob()); } catch (e) { /* this one stays empty */ } xml = xml.split(b).join(u); }
        const im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error('The picture could not be made')); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml); }); await im.decode().catch(() => {});
        const c = el('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.drawImage(im, 0, 0, w, h); await sleep(60); g.clearRect(0, 0, w, h); g.drawImage(im, 0, 0, w, h); return c;
    }
    const frame = (w, h) => { const b = el('div'); b.id = 'diaryOverlay'; b.setAttribute('style', `position:relative;inset:auto;display:block;width:${w}px;height:${h}px;overflow:hidden;background:none;--u:${K}px;--W:${w}px;--H:${h}px;--grain:${d.root.style.getPropertyValue('--grain') || 'none'}`); return b; };

    /* a long page, divided over sheets where nothing is written, stuck or drawn */
    function sheetsOf(live, H) {
        const paper = live.querySelector('.dy-paper'), top = paper.getBoundingClientRect().top, l = [], range = document.createRange(), body = live.querySelector('.dy-body'), put = (r, k = 0) => { if (r.height > 0 && r.width > 0) l.push([r.top - top + r.height * k, r.bottom - top - r.height * k]); };
        range.selectNodeContents(body); [...range.getClientRects()].forEach((r) => put(r, .16)); live.querySelectorAll('.dy-piece,.dy-ink-layer path').forEach((x) => put(x.getBoundingClientRect())); const end = Math.max(0, ...l.map((x) => x[1])), out = [], M = 26 * K, foot = 8 * K; let from = 0;
        while (out.length < 60) { const most = from + H - (out.length ? M : 0); if (end <= most) { out.push([from, Infinity]); break; } let y = most - foot; const least = from + H * .3; while (y > least && l.some(([a, b]) => a < y && b > y)) y -= 2; if (y <= least) y = most - foot; out.push([from, y]); from = y; } return out.map(([a, b], i) => ({ a, b, shift: i ? a - M : 0 }));
    }
    async function pageCanvas(entry, look, sheets) {
        const shelf = el('div', 'dy-shelf'), w = Math.round(W * K); shelf.style.cssText = `position:fixed;left:-20000px;top:0;width:${w}px;height:${Math.round(A5 * K)}px;--u:${K}px;--W:${w}px;--H:${Math.round(A5 * K)}px`; d.root.append(shelf);
        const copy = { ...entry, images: (entry.images || []).map((x) => ({ ...x })), text_blocks: (entry.text_blocks || []).map((x) => ({ ...x })), _still: true, _u: K, _dirty: new Set() }, s = d.make(copy, look); shelf.append(s.el);
        try {
            if (document.fonts) await Promise.race([document.fonts.ready, sleep(4000)]); s.settle(); const t0 = performance.now(), ims = () => [...s.el.querySelectorAll('img')].filter((i) => !i.closest('.is-lost')); while (performance.now() - t0 < 20000 && ims().some((i) => !(i.src && i.complete && i.naturalWidth))) await sleep(60); await Promise.all(ims().map((i) => i.decode().catch(() => {}))); await sleep(40); s.settle();
            const paper = s.el.querySelector('.dy-paper'), one = Math.round(A5 * K), full = Math.max(one, paper.scrollHeight), h = Math.min(16000, full), page = s.el.cloneNode(true), box = frame(w, sheets ? one : h); page.setAttribute('data-side', 'r'); page.classList.remove('is-still');
            page.querySelectorAll('.dy-h,.dy-star:not(.is-on),.dy-stamp:not(.is-set),.dy-draw').forEach((x) => x.remove()); page.querySelectorAll('.is-empty').forEach((x) => x.classList.remove('is-empty')); page.querySelectorAll('.dy-photo').forEach((x) => x.classList.add('is-here')); page.querySelectorAll('[contenteditable]').forEach((x) => x.removeAttribute('contenteditable'));
            const t = page.querySelector('.dy-title'), q = el('div', 'dy-title'); q.setAttribute('style', t.getAttribute('style') || ''); q.style.lineHeight = q.style.height; q.style.whiteSpace = 'nowrap'; q.style.overflow = 'hidden'; q.textContent = entry.title || ''; t.replaceWith(q); if (!sheets) { box.append(page); return await draw(box, w, h); }
            const top = paper.getBoundingClientRect().top, at = (x) => { const r = x.getBoundingClientRect(); return [r.top - top, r.bottom - top]; }, all = '.dy-piece,.dy-ink-layer path', spots = [...s.el.querySelectorAll(all)].map(at), [bt, bb] = at(s.el.querySelector('.dy-body')), got = [];
            for (const { a, b, shift } of sheetsOf(s.el, one)) { const c = box.cloneNode(false), hold = el('div'), p = page.cloneNode(true); hold.style.cssText = `position:absolute;left:0;top:${-shift}px;width:${w}px;height:${full + one}px;--H:${full + one}px`; p.querySelector('.dy-scroll').style.overflow = 'hidden'; if (a) p.querySelector('.dy-head').style.visibility = 'hidden'; p.querySelectorAll(all).forEach((x, i) => { const [t0, b0] = spots[i]; if (b0 <= a || t0 >= b) x.remove(); }); p.querySelector('.dy-body').style.clipPath = `inset(${Math.max(-200, a - bt)}px -200px ${b === Infinity ? -200 : Math.max(-200, bb - b)}px -200px)`; hold.append(p); c.append(hold); got.push(await draw(c, w, one)); } return got;
        } finally { s.close(); shelf.remove(); }
    }
    async function coverCanvas(front) {
        const w = Math.round(W * K), h = Math.round(A5 * K), vw = front.offsetWidth, vh = Math.round(vw * A5 / W), box = frame(vw, vh), f = front.cloneNode(true); for (const k of ['--u', '--W', '--H']) box.style.setProperty(k, d.root.style.getPropertyValue(k) || getComputedStyle(front).getPropertyValue(k)); for (const k of ['--ca', '--cb', '--rib']) box.style.setProperty(k, d.root.style.getPropertyValue(k)); f.style.borderRadius = '0'; box.append(f); return draw(box, w, h, vw, vh);
    }
    const blobOf = (c, type, q) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('The picture could not be made'))), type, q));
    async function picture(entry, look) { save(await blobOf(await pageCanvas(entry, look), 'image/png'), `diary-${entry.entry_date}.png`); }

    /* ── a PDF written by hand: each page is one sharp picture, A5 wide ── */
    function pdf(l) {
        const enc = new TextEncoder(), parts = [], at = []; let size = 0; const add = (x) => { const u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); size += u.length; }, obj = (n, ...x) => { at[n] = size; add(n + ' 0 obj\n'); x.forEach(add); add('\nendobj\n'); }; add('%PDF-1.4\n'); add(new Uint8Array([37, 226, 227, 207, 211, 10]));
        obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, `<</Type/Pages/Count ${l.length}/Kids[${l.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`);
        l.forEach((p, i) => { const n = 3 + i * 3, w = 419.53, h = +(w * p.h / p.w).toFixed(2), s = `q ${w} 0 0 ${h} 0 0 cm /I Do Q`; obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]/Resources<</XObject<</I ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`); obj(n + 1, `<</Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.jpg.length}>>\nstream\n`, p.jpg, '\nendstream'); obj(n + 2, `<</Length ${s.length}>>\nstream\n${s}\nendstream`); });
        const n = 3 + l.length * 3, x = size; add(`xref\n0 ${n}\n0000000000 65535 f \n`); for (let i = 1; i < n; i++) add(String(at[i]).padStart(10, '0') + ' 00000 n \n'); add(`trailer\n<</Size ${n}/Root 1 0 R>>\nstartxref\n${x}\n%%EOF\n`); return new Blob(parts, { type: 'application/pdf' });
    }
    async function book(pages, look, front, step, alive) {
        const l = [], put = async (c) => { l.push({ w: c.width, h: c.height, jpg: new Uint8Array(await (await blobOf(c, 'image/jpeg', .93)).arrayBuffer()) }); c.width = c.height = 0; }; step(0, pages.length); await put(await coverCanvas(front));
        for (let i = 0; i < pages.length; i++) { if (!alive()) return false; step(i + 1, pages.length); for (const c of await pageCanvas(pages[i], look, true)) await put(c); await sleep(0); } save(pdf(l), `my-diary-${d.today()}.pdf`); return true;
    }

    /* ── a letter: one file that holds the page with its photos and voices ── */
    const HEAD = new TextEncoder().encode('OLULETR1');
    async function seal(entry, look, from) {
        const files = [], images = []; for (const x of entry.images || []) { const url = await d.media(x), b = await (await fetch(url)).blob(); if (!b.size) throw new Error('A photo could not be read'); const o = { ...x, file: files.length }; delete o.path; delete o.url; for (const k in o) if (k[0] === '_') delete o[k]; images.push(o); files.push(b); }
        const st = { ...(entry.page_style || {}) }; delete st.lk; delete st.k; const page = { v: 1, from, entry_date: entry.entry_date, title: entry.title || '', body: entry.body || '', mood: entry.mood || null, images, text_blocks: (entry.text_blocks || []).map((t) => { const o = {}; for (const k in t) if (k[0] !== '_') o[k] = t[k]; return o; }), page_style: st, look: { pageBg: look.pageBg, ink: look.ink, font: look.font, lines: look.lines }, files: files.map((b) => [b.size, b.type]) };
        const head = new TextEncoder().encode(JSON.stringify(page)), n = new Uint8Array(4); new DataView(n.buffer).setUint32(0, head.length); return new Blob([HEAD, n, head, ...files]);
    }
    function unseal(u) {
        if (!HEAD.every((x, i) => u[i] === x)) throw new Error('This letter could not be read'); const n = new DataView(u.buffer, u.byteOffset + 8, 4).getUint32(0), p = JSON.parse(new TextDecoder().decode(u.subarray(12, 12 + n))); let at = 12 + n; const urls = p.files.map(([size, type]) => { const b = URL.createObjectURL(new Blob([u.slice(at, at + size)], { type })); at += size; return b; });
        return { from: p.from === 'M' ? 'M' : 'J', look: { ...d.plain, ...p.look }, urls, entry: { entry_date: String(p.entry_date), title: p.title, body: p.body, mood: p.mood, images: p.images.map((x) => ({ ...x, url: urls[x.file] })), text_blocks: p.text_blocks, page_style: p.page_style, _still: true, _dirty: new Set() }, free: () => urls.forEach((x) => URL.revokeObjectURL(x)) };
    }

    /* ── sounds: paper and brass, made here, silent until asked for ── */
    let ax = null, hiss = null; const want = () => { try { return localStorage.getItem('oluDiarySound') === '1'; } catch (e) { return false; } };
    function sound(name) {
        if (!want()) return; try {
            ax = ax || new (window.AudioContext || window.webkitAudioContext)(); if (ax.state === 'suspended') ax.resume(); if (!hiss) { hiss = ax.createBuffer(1, ax.sampleRate, ax.sampleRate); const b = hiss.getChannelData(0); let q = 0; for (let i = 0; i < b.length; i++) { const v = Math.random() * 2 - 1; q = q * .4 + v * .6; b[i] = q * (Math.random() > .985 ? 1.8 : 1); } }
            const t = ax.currentTime + .01, puff = (at, len, f0, f1, vol, q = .8) => { const s = ax.createBufferSource(), f = ax.createBiquadFilter(), g = ax.createGain(); s.buffer = hiss; s.loop = true; f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(f0, t + at); f.frequency.exponentialRampToValueAtTime(f1, t + at + len); g.gain.setValueAtTime(.0001, t + at); g.gain.exponentialRampToValueAtTime(vol, t + at + len * .3); g.gain.exponentialRampToValueAtTime(.0001, t + at + len); s.connect(f).connect(g).connect(ax.destination); s.start(t + at, Math.random() * .4); s.stop(t + at + len + .05); }, ping = (at, f, len, vol) => { [1, 2.76, 5.4].forEach((k, i) => { const o = ax.createOscillator(), g = ax.createGain(); o.frequency.value = f * k; g.gain.setValueAtTime(vol / (1 + i * 2.2), t + at); g.gain.exponentialRampToValueAtTime(.0001, t + at + len / (1 + i)); o.connect(g).connect(ax.destination); o.start(t + at); o.stop(t + at + len + .02); }); };
            ({ turn() { puff(0, .34, 900, 3400, .11); puff(.2, .3, 3000, 1300, .085); puff(.44, .09, 700, 380, .1, .6); }, paper() { puff(0, .16, 1600, 3200, .06); puff(.15, .14, 2400, 1200, .05); }, open() { puff(0, .5, 260, 620, .1, 1.2); puff(.55, .28, 1100, 2600, .07); puff(.84, .1, 300, 170, .16, .7); }, close() { puff(0, .34, 800, 420, .08); puff(.78, .13, 240, 120, .3, .7); }, clasp() { puff(0, .03, 2600, 1800, .16); ping(.004, 1850, .16, .05); puff(.1, .05, 900, 500, .14); ping(.104, 1240, .22, .045); }, seal() { puff(0, .05, 1900, 700, .22, .6); puff(.07, .04, 2600, 1200, .12); }, tick() { puff(0, .11, 2600, 3600, .05, 1.4); } }[name] || (() => {}))();
        } catch (e) { /* a sound is never worth an error */ }
    }
    return { picture, book, pageCanvas, pdf, seal, unseal, sound, soundOn: want, setSound(on) { try { localStorage.setItem('oluDiarySound', on ? '1' : '0'); } catch (e) { /* fine */ } if (on) sound('turn'); } };
};
