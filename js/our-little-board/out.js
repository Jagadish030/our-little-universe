/* ─── Our Little Board: pictures of a board, and watching how it was made ───
   The board's surface is painted on a canvas and the pieces are drawn over it
   by the browser itself, so a picture looks the same as the board. All of it
   happens on this device. */
OurBoard.createOut = function createOut(d) {
    'use strict';
    const P = OurBoard, W = P.pieces, { el, sleep, clamp } = P, dataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(blob); });
    const { pic } = P;
    let css = '', faces = null; const kept = new Map();
    function styles() { if (!css) { const s = [...document.styleSheets].find((x) => /css\/our-little-board\.css/.test(x.href || '')); css = [...s.cssRules].map((r) => r.cssText).filter((t) => !/^@(media|keyframes)/.test(t)).join('\n'); } return css; }
    async function fonts(text) {
        if (!faces) { const t = (await Promise.all([...document.querySelectorAll('link[href*="fonts.googleapis.com/css"]')].map((l) => fetch(l.href).then((r) => r.text()).catch(() => '')))).join('\n'); if (!t) return ''; faces = [...t.matchAll(/@font-face\s*{([^}]*)}/g)].map((m) => { const g = (k) => ((m[1].match(new RegExp(k + ':\\s*([^;]+)')) || [])[1] || '').trim(); return { css: m[1], family: g('font-family').replace(/['"]/g, ''), url: (m[1].match(/url\(([^)]+)\)/) || [])[1], range: g('unicode-range').split(',').map((r) => r.trim().replace(/^U\+/i, '').split('-').map((x) => parseInt(x.replace(/\?/g, '0'), 16))).filter((r) => r[0] >= 0) }; }); }
        const codes = [...new Set([...text].map((c) => c.codePointAt(0)))], need = faces.filter((f) => f.url && text.includes(f.family) && (!f.range.length || codes.some((c) => f.range.some(([a, b]) => c >= a && c <= (b || a))))); let out = ''; for (const f of need) { try { if (!kept.has(f.url)) kept.set(f.url, await dataUrl(await (await fetch(f.url.replace(/['"]/g, ''))).blob())); out += `@font-face{${f.css.replace(f.url, kept.get(f.url))}}\n`; } catch (e) { /* the next best hand */ } } return out;
    }
    async function surface(g, b, k) {
        const L = P.LOOKS[b.look] || P.LOOKS.cork, w = b.w * k, h = b.h * k; g.fillStyle = L.base; g.fillRect(0, 0, w, h); if (!L.tile) return; const im = await pic(`${P.DIR + L.tile}.webp`); if (!L.at) { const q = Math.max(w / im.width, h / im.height); g.drawImage(im, (w - im.width * q) / 2, (h - im.height * q) / 2, im.width * q, im.height * q); return; } const a = L.at * k, x0 = (w - a) / 2 % a - a, y0 = (h - a) / 2 % a - a; for (let y = y0; y < h; y += a) for (let x = x0; x < w; x += a) g.drawImage(im, x, y, a + .6, a + .6);
    }
    /* all a picture needs from the living board, read in one go: the slow part can wait, even until another board is up */
    function take(bd) {
        const b = bd.board(), box = bd.world.lastChild, dr = bd.trim(); return { b: { key: b.key, look: b.look, w: b.w, h: b.h }, copy: box.cloneNode(true), live: [...box.querySelectorAll('img')].map((s) => ({ s, z: parseFloat((s.style.transform.match(/scale\(([\d.]+)/) || [])[1]) || 1, w: s.offsetWidth || s.clientWidth || 100, h: s.offsetHeight })), dr: dr && JSON.parse(JSON.stringify(dr)) };
    }
    /* the whole board, `wide` pixels across */
    async function canvas({ b, copy, live, dr }, wide, whole) {
        const k = wide / b.w, c = el('canvas'); c.width = Math.round(b.w * k); c.height = Math.round(b.h * k); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; const L = P.LOOKS[b.look] || P.LOOKS.cork; await surface(g, b, k);
        copy.querySelectorAll('.pw-slot,.pw-lost').forEach((x) => { const p = x.closest('.pw-piece'); if (p && x.classList.contains('pw-slot')) p.style.display = 'none'; }); copy.querySelectorAll('[contenteditable]').forEach((x) => x.removeAttribute('contenteditable')); copy.querySelectorAll('.is-sel,.is-editing,.is-up,.is-from').forEach((x) => x.classList.remove('is-sel', 'is-editing', 'is-up', 'is-from'));
        /* every picture is made just as large as it will be seen */
        const ims = [...copy.querySelectorAll('img')]; for (let i = 0; i < ims.length; i++) { const o = live[i], s = o && o.s, im = ims[i]; if (!s || !s.complete || !s.naturalWidth) { im.removeAttribute('src'); im.style.visibility = 'hidden'; continue; } const z = o.z, box = o.w, boxH = o.h || box, want = Math.max(box, boxH * s.naturalWidth / s.naturalHeight) * k * z * 1.1, q = Math.min(1, want / s.naturalWidth), t = el('canvas'); t.width = Math.max(1, Math.round(s.naturalWidth * q)); t.height = Math.max(1, Math.round(s.naturalHeight * q)); const tg = t.getContext('2d'); tg.imageSmoothingQuality = 'high'; tg.drawImage(s, 0, 0, t.width, t.height); im.src = await dataUrl(await blobOf(t, 'image/webp', .9)); t.width = 0; }
        for (const im of copy.querySelectorAll('image')) { const h = im.getAttribute('href'); if (!h) continue; try { const s = await pic(h), z = Math.max(24, Math.round(im.getAttribute('width') * k * 1.5)), t = el('canvas'); t.width = t.height = z; t.getContext('2d').drawImage(s, 0, 0, z, z); im.setAttribute('href', t.toDataURL('image/webp', .9)); } catch (e) { im.remove(); } }
        const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), fo = document.createElementNS(NS, 'foreignObject'), root = el('div'); svg.setAttribute('width', c.width); svg.setAttribute('height', c.height); svg.setAttribute('viewBox', `0 0 ${b.w} ${b.h}`); fo.setAttribute('width', b.w); fo.setAttribute('height', b.h); root.id = 'ourLittleBoardOverlay'; root.className = L.dark ? 'is-dark-board is-picture' : 'is-picture'; root.setAttribute('style', `position:relative;inset:auto;display:block;width:${b.w}px;height:${b.h}px;overflow:hidden;background:none`); root.append(W.pen.need(copy), copy); fo.append(root); svg.append(fo);
        let xml = new XMLSerializer().serializeToString(svg).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, ''); const safe = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'), f = await fonts(copy.textContent + ' abcdefghijklmnopqrstuvwxyzABC0123 ' + copy.innerHTML.replace(/data:[^"']+/g, '') + ' Quicksand Caveat'); xml = xml.replace(/(<foreignObject[^>]*>)/, (m) => `<style>${safe(f + styles())}</style>${m}`);
        const im = new Image(); await new Promise((ok, no) => { im.onload = ok; im.onerror = () => no(new Error('The picture could not be made')); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml); }); await im.decode().catch(() => {}); const t = el('canvas'); t.width = c.width; t.height = c.height; const tg = t.getContext('2d'); tg.drawImage(im, 0, 0); await sleep(80); tg.clearRect(0, 0, t.width, t.height); tg.drawImage(im, 0, 0, c.width, c.height); g.drawImage(t, 0, 0); t.width = 0; const T = P.trim, F = T.frameOf(dr, b.look), hung = T.has(dr); if (!whole || !(F || hung)) { if (hung) { g.save(); g.scale(k, k); await T.paint(g, b.key, b.w, b.h, dr); g.restore(); } return c; } return framed(c, b, k, F || T.themeFrame(b.look), hung && dr);
    }
    /* with a frame of its own, or with lights, the picture shows all of it; what hangs over the edge gets a little wall around it */
    async function framed(c, b, k, F, hung) {
        const T = P.trim, m = F.e + (hung ? 64 : 0), o = el('canvas'); o.width = Math.round((b.w + m * 2) * k); o.height = Math.round((b.h + m * 2) * k); const g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.scale(k, k);
        if (hung) { g.fillStyle = '#eadcc6'; g.fillRect(0, 0, b.w + m * 2, b.h + m * 2); try { const im = await pic(P.DIR + 'wall.webp'), a = 620; g.globalCompositeOperation = 'multiply'; for (let y = 0; y < b.h + m * 2; y += a) for (let x = 0; x < b.w + m * 2; x += a) g.drawImage(im, x, y, a, a * im.height / im.width); } catch (e) { /* plain wall */ } g.globalCompositeOperation = 'source-over'; g.save(); g.shadowColor = 'rgba(50,28,14,.5)'; g.shadowBlur = 40 * k; g.shadowOffsetY = 18 * k; g.fillStyle = '#6b4a30'; g.fillRect(m - F.e, m - F.e, b.w + F.e * 2, b.h + F.e * 2); g.restore(); }
        g.translate(m, m); await T.paintFrame(g, b.w, b.h, F); g.drawImage(c, 0, 0, b.w, b.h); c.width = 0; if (hung) await T.paint(g, b.key, b.w, b.h, hung); return o;
    }
    const blobOf = (c, type, q) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('The picture could not be made'))), type, q));
    async function snapshot(taken) { const c = await canvas(taken, 520); return blobOf(c, 'image/webp', .8); }
    async function picture(bd) { const b = bd.board(), k = Math.min(1, 3000 / b.w * 1.2), wide = Math.round(b.w * (k < 1 ? k : Math.min(2, 3200 / b.w))), L = P.LOOKS[b.look], c = await canvas(take(bd), wide, true), blob = await blobOf(c, 'image/jpeg', .93); c.width = 0; const a = el('a'), u = URL.createObjectURL(blob); a.href = u; a.download = P.When.file(b.key) + '.jpg'; a.hidden = true; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 6e4); return L; }

    /* ── watching it come together: the pieces in the order you made them ── */
    let play = null;
    async function watch(bd, onEnd) {
        stop(); const list = bd.real().filter((x) => x.k !== 'slot').sort((a, b) => a.t - b.t), n = list.length; if (!n) return false; bd.hush(true); const me = play = { on: true, wait: false, end: onEnd }, nodes = list.map((x) => bd.node(x.id)), each = clamp(16000 / n, 110, 620); me.done = () => { nodes.forEach((x) => { x.style.visibility = ''; x.getAnimations && x.getAnimations().forEach((a) => a.cancel()); }); nodes.forEach((x, i) => { if (list[i].k === 'ink') W.pen.put(x, list[i].d); }); bd.hush(false); }; nodes.forEach((x) => { x.style.visibility = 'hidden'; }); await bd.fit(300); await sleep(350);
        const rest = async (ms) => { const t0 = performance.now(); let left = ms; while (me.on && left > 0) { await sleep(Math.min(40, left)); if (!me.wait) left = ms - (performance.now() - t0 - (me.held || 0)); else { const h = performance.now(); while (me.wait && me.on) await sleep(60); me.held = (me.held || 0) + performance.now() - h; } } me.held = 0; };
        for (let i = 0; i < n && me.on; i++) {
            const it = list[i], x = nodes[i]; x.style.visibility = ''; d.onStep(i + 1, n);
            if (it.k === 'ink' && W.pen.isFill(it.d)) { if (!P.calm()) x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420 }); await rest(each); continue; }
            if (it.k === 'ink') { const [kind, col, size, pts] = it.d, m = pts.length / 3, ms = clamp(m * 9, 120, each * 1.4), t0 = performance.now(); while (me.on) { const t = clamp((performance.now() - t0) / ms, 0, 1); x.setAttribute('d', W.pen.shape([kind, col, size, pts.slice(0, Math.max(1, Math.ceil(m * t)) * 3)])); if (t >= 1) break; await new Promise((r) => requestAnimationFrame(r)); } while (me.wait && me.on) await sleep(60); continue; }
            if (!P.calm()) { if (it.k === 'thread') x.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 }); else x.firstChild.animate([{ transform: 'translateY(-26px) scale(1.22)', opacity: 0 }, { transform: 'scale(.985)', opacity: 1, offset: .72 }, { transform: 'none', opacity: 1 }], { duration: Math.min(420, each * 1.3), easing: 'cubic-bezier(.2,.75,.3,1)' }); } await rest(each);
        }
        if (me.on) await rest(900); if (play === me) stop(); return true;
    }
    function stop() { const p = play; if (!p) return; play = null; p.on = false; p.done(); if (p.end) p.end(); }
    return { take, snapshot, picture, canvas, watch, stop, pause() { if (play) play.wait = !play.wait; return !!(play && play.wait); }, playing: () => !!play };
};
