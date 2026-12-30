/* ─── Our Little Board: thin lines that help a piece sit straight ───
   While a piece is moved slowly a line shows when it is level with another
   one, with the middle of the board, or on a slanting line through either.
   The line only shows it: the piece stays exactly under the finger. Who likes
   a little pull towards the lines can choose that, or no lines at all.
   h: { root, items, box(it), cam(), size(), look } from board.js */
OurBoard.createGuide = function createGuide(h) {
    'use strict';
    const P = OurBoard, sv = P.pieces.sv, svg = sv('svg', { class: 'pw-guides', 'aria-hidden': 'true' }); h.root.append(svg);
    let near = [], was = '', how = 'show'; try { how = { 0: 'off', snap: 'snap' }[localStorage.getItem('oluPatchGuides')] || 'show'; } catch (e) { /* show */ }
    const PX = 3;
    function clear() { near = []; if (was) { was = ''; svg.replaceChildren(); } }
    /* the few closest pieces are enough; with all of them it would always stick somewhere */
    function around(me, skip) { const l = []; h.items().forEach((it) => { if (skip.has(it.id)) return; const b = h.box(it); if (b) l.push([Math.hypot(b.x - me.x, b.y - me.y), b]); }); return l.sort((a, z) => a[0] - z[0]).slice(0, 6).map((x) => x[1]); }
    /* me: { x, y, w, h } with half its width and height; slow: is the finger careful now?
       answers how far to shift, and shows the lines */
    function snap(me, skip, slow) {
        if (how === 'off' || !slow) { clear(); return [0, 0]; }
        const s = h.cam().s, tol = PX / s, [W, H] = h.size(), l = near = around(me, skip), lines = [], best = (list) => { let o = null; for (const c of list) if (Math.abs(c[0]) < tol && (!o || Math.abs(c[0]) < Math.abs(o[0]) - .01)) o = c; return o; };
        const X = [[W / 2 - me.x, W / 2, null]], Y = [[H / 2 - me.y, H / 2, null]]; for (const b of l) { X.push([b.x - me.x, b.x, b], [b.x - b.w - (me.x - me.w), b.x - b.w, b], [b.x + b.w - (me.x + me.w), b.x + b.w, b]); Y.push([b.y - me.y, b.y, b], [b.y - b.h - (me.y - me.h), b.y - b.h, b], [b.y + b.h - (me.y + me.h), b.y + b.h, b]); }
        const bx = best(X), by = best(Y); let dx = bx ? bx[0] : 0, dy = by ? by[0] : 0, slant = null;
        if (!bx && !by) {
            const D = []; for (const [k, c] of [[H / W, 0], [-H / W, H]]) { const n = Math.hypot(k, 1); D.push([(k * me.x - me.y + c) / n, k, c, n, null]); } for (const b of l.slice(0, 4)) if (Math.hypot(b.x - me.x, b.y - me.y) < W * .6) for (const k of [1, -1]) D.push([(k * me.x - me.y + b.y - k * b.x) / Math.SQRT2, k, b.y - k * b.x, Math.SQRT2, b]);
            slant = best(D); if (slant) { const [q, k, , n] = slant; dx = -q * k / n; dy = q / n; }
        }
        const x = me.x + dx, y = me.y + dy, over = 16 / s; if (bx) { const b = bx[2], a = b ? Math.min(b.y - b.h, y - me.h) - over : 0, z = b ? Math.max(b.y + b.h, y + me.h) + over : H; lines.push([bx[1], a, bx[1], z]); } if (by) { const b = by[2], a = b ? Math.min(b.x - b.w, x - me.w) - over : 0, z = b ? Math.max(b.x + b.w, x + me.w) + over : W; lines.push([a, by[1], z, by[1]]); }
        if (slant) { const b = slant[4], k = slant[1]; if (!b) lines.push(k > 0 ? [0, 0, W, H] : [0, H, W, 0]); else { const e = Math.max(me.w, me.h) * .8 + over, d = Math.sign(x - b.x) || 1, q = Math.max(b.w, b.h) * .8 + over; lines.push([b.x - d * q * .7, b.y - d * q * .7 * k, x + d * e * .7, y + d * e * .7 * k]); } }
        const exact = Math.max(Math.abs(dx), Math.abs(dy)) * s < 1; show(lines, how === 'snap' || exact); return how === 'snap' ? [dx, dy] : [0, 0];
    }
    function show(lines, full) {
        const c = h.cam(), f = (v) => v.toFixed(1), k = lines.map((l) => l.map(Math.round).join()).join('|'), key = lines.map((l) => (l[0] === l[2] ? 'x' + l[0] : l[1] === l[3] ? 'y' + l[1] : 'd' + Math.sign((l[3] - l[1]) / (l[2] - l[0])))).join(); svg.classList.toggle('is-full', !!full); if (k + c.x + c.y + c.s === was) return; if (key && key !== svg._key && how === 'snap') P.haptic(4); svg._key = key; was = lines.length ? k + c.x + c.y + c.s : '';
        svg.replaceChildren(...lines.flatMap(([a, b, x, y]) => { const d = `M${f(a * c.s + c.x)} ${f(b * c.s + c.y)}L${f(x * c.s + c.x)} ${f(y * c.s + c.y)}`; return [sv('path', { d, class: 'b' }), sv('path', { d, class: 'a' })]; }));
    }
    /* how fast the finger goes: only a careful one is helped */
    const pace = { t: 0, x: 0, y: 0, v: 0 }; function slow(e) { const dt = Math.max(1, e.timeStamp - pace.t), v = Math.hypot(e.clientX - pace.x, e.clientY - pace.y) / dt; pace.v = dt > 200 ? 0 : pace.v * .6 + v * .4; pace.t = e.timeStamp; pace.x = e.clientX; pace.y = e.clientY; return pace.v < .38 && !e.altKey; }
    return { snap, clear, slow, mode: () => how, isOn: () => how !== 'off', set(v) { how = v; clear(); try { localStorage.setItem('oluPatchGuides', v === 'off' ? '0' : v); } catch (e) { /* this time only */ } }, svg };
};
