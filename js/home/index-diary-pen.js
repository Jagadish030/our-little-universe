/* ─── Drawing on a diary page ───
   One drawing for each page, kept as lines and not as a picture, so it stays
   sharp at any size. The highlighter lies under the writing, the pen on top.
   It is stored among the page's texts, so the passcode covers it too. */
window.createOluDiaryPen = function createOluDiaryPen(d) {
    'use strict';
    const NS = 'http://www.w3.org/2000/svg', clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const PENS = ['#3a2c24', '#26406b', '#a3323f', '#33613f', '#b8662a', '#8a8078', '#fffaf1'], MARKS = ['#f4d24a', '#f3a56b', '#f08fa0', '#9fce7c', '#86c3dc', '#d9c2a0'], SIZES = { pen: [1.3, 2.4, 4.6], mark: [9, 14, 21], rub: [7, 12, 20] };
    /* a stroke is [kind, colour, size, [x, y, width, x, y, width...]], in tenths of a page unit */
    const parse = (t) => { try { const o = JSON.parse(t); return Array.isArray(o.s) ? o.s.filter((x) => Array.isArray(x) && Array.isArray(x[3]) && x[3].length >= 3) : []; } catch (e) { return []; } };
    const pack = (l) => (l.length ? JSON.stringify({ v: 1, s: l }) : '');
    const f = (n) => +n.toFixed(2);

    function shape([kind, , size, p]) {
        const n = p.length / 3, at = (i) => [p[i * 3] / 10, p[i * 3 + 1] / 10, p[i * 3 + 2] / 10];
        if (kind === 'mark') { const [x, y] = at(0); if (n === 1) return `M${x} ${y}h.1`; let s = `M${x} ${y}`; for (let i = 1; i < n - 1; i++) { const a = at(i), b = at(i + 1); s += `Q${a[0]} ${a[1]} ${f((a[0] + b[0]) / 2)} ${f((a[1] + b[1]) / 2)}`; } const z = at(n - 1); return s + `L${z[0]} ${z[1]}`; }
        if (n === 1) { const [x, y, w] = at(0), r = Math.max(w, size) * .62; return `M${f(x - r)} ${y}a${f(r)} ${f(r)} 0 1 0 ${f(r * 2)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-r * 2)} 0z`; }
        /* ink: an outline whose width follows the hand */
        const L = [], R = []; for (let i = 0; i < n; i++) { const a = at(Math.max(0, i - 1)), b = at(Math.min(n - 1, i + 1)), c = at(i), dx = b[0] - a[0], dy = b[1] - a[1], k = Math.hypot(dx, dy) || 1, w = c[2] / 2; L.push([c[0] - dy / k * w, c[1] + dx / k * w]); R.push([c[0] + dy / k * w, c[1] - dx / k * w]); }
        const line = (q) => { let s = ''; for (let i = 1; i < q.length - 1; i++) s += `Q${f(q[i][0])} ${f(q[i][1])} ${f((q[i][0] + q[i + 1][0]) / 2)} ${f((q[i][1] + q[i + 1][1]) / 2)}`; const z = q[q.length - 1]; return s + `L${f(z[0])} ${f(z[1])}`; }; R.reverse();
        const e = at(n - 1)[2] / 2, b = at(0)[2] / 2; return `M${f(L[0][0])} ${f(L[0][1])}${line(L)}A${f(e)} ${f(e)} 0 0 0 ${f(R[0][0])} ${f(R[0][1])}${line(R)}A${f(b)} ${f(b)} 0 0 0 ${f(L[0][0])} ${f(L[0][1])}z`;
    }
    function pathOf(s) { const e = document.createElementNS(NS, 'path'); if (s[0] === 'mark') { e.setAttribute('fill', 'none'); e.setAttribute('stroke', s[1]); e.setAttribute('stroke-width', s[2]); e.setAttribute('stroke-linecap', 'butt'); e.setAttribute('stroke-linejoin', 'round'); e.setAttribute('opacity', '.62'); } else e.setAttribute('fill', s[1]); e.setAttribute('d', shape(s)); return e; }
    const lowest = (l) => l.reduce((m, s) => { for (let i = 1; i < s[3].length; i += 3) m = Math.max(m, s[3][i] / 10); return m; }, 0);

    /* the hand that holds the pen; shared by both open pages */
    const hold = { on: false, kind: 'pen', pen: 0, mark: 0, size: { pen: 1, mark: 1, rub: 1 } };

    /* put a drawing on a page: `o` gives its paper, its units and how to save */
    function lay(o) {
        const under = document.createElementNS(NS, 'svg'), over = document.createElementNS(NS, 'svg'); let list = [], past = [], pad = null;
        [under, over].forEach((s, i) => { s.setAttribute('class', 'dy-ink-layer ' + (i ? 'is-pen' : 'is-mark')); s.setAttribute('aria-hidden', 'true'); }); o.paper.insertBefore(under, o.paper.firstChild); o.paper.append(over);
        /* a fixed window on the page; lines further down simply reach out of it */
        [under, over].forEach((s) => s.setAttribute('viewBox', '0 0 340 100'));
        const put = (s) => { const e = pathOf(s); e._s = s; (s[0] === 'mark' ? under : over).append(e); return e; };
        function show(l) { list = l; under.replaceChildren(); over.replaceChildren(); list.forEach(put); }
        const save = () => o.save(pack(list), list), step = () => { past.push(list.slice()); if (past.length > 60) past.shift(); d.ready(); };
        function start() {
            if (pad) return; pad = document.createElement('div'); pad.className = 'dy-draw'; pad.setAttribute('aria-label', 'Draw here'); o.paper.append(pad); const touch = new Map(); let s = null, el = null, raf = 0, last = null, rubbed = false, two = null;
            const xy = (e) => { const r = o.paper.getBoundingClientRect(), k = o.unit(); return [(e.clientX - r.left) / k, (e.clientY - r.top) / k]; };
            const redraw = () => { raf = 0; if (el && s) el.setAttribute('d', shape(s)); };
            function add(e) {
                const [x, y] = xy(e), p = s[3], size = s[2]; if (last) { const far = Math.hypot(x - last.x, y - last.y); if (far < (s[0] === 'mark' ? 1.6 : .7)) return; const fast = far / Math.max(4, e.timeStamp - last.t), want = s[0] === 'mark' ? size : size * (e.pointerType === 'pen' && e.pressure ? .45 + e.pressure * 1.2 : clamp(1.22 - fast * 1.5, .55, 1.18)); last = { x: last.x + (x - last.x) * .72, y: last.y + (y - last.y) * .72, t: e.timeStamp, w: last.w + (want - last.w) * .28 }; } else last = { x, y, t: e.timeStamp, w: s[0] === 'mark' ? size : size * .7 };
                p.push(Math.round(last.x * 10), Math.round(last.y * 10), Math.round(last.w * 10));
            }
            function rub(e) { const [x, y] = xy(e), r = SIZES.rub[hold.size.rub], hit = list.filter((q) => { const p = q[3], w = r + q[2] / 2; for (let i = 0; i < p.length; i += 3) { const ax = p[i] / 10, ay = p[i + 1] / 10, bx = i + 3 < p.length ? p[i + 3] / 10 : ax, by = i + 3 < p.length ? p[i + 4] / 10 : ay, dx = bx - ax, dy = by - ay, t = dx || dy ? clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1) : 0; if (Math.hypot(x - ax - t * dx, y - ay - t * dy) < w) return true; } return false; }); if (!hit.length) return; if (!rubbed) { step(); rubbed = true; } list = list.filter((q) => !hit.includes(q)); [...under.children, ...over.children].forEach((c) => { if (hit.includes(c._s)) c.remove(); }); d.haptic(4); }
            pad.addEventListener('pointerdown', (e) => {
                if (e.button) return; e.preventDefault(); e.stopPropagation(); try { pad.setPointerCapture(e.pointerId); } catch (x) { /* fine without */ } touch.set(e.pointerId, e.clientY);
                if (touch.size > 1) { if (el) { el.remove(); el = s = null; } two = { y: [...touch.values()].reduce((a, b) => a + b, 0) / touch.size, top: o.scroll.scrollTop }; return; }
                last = null; if (hold.kind === 'rub') { rubbed = false; rub(e); return; } s = [hold.kind, (hold.kind === 'pen' ? PENS : MARKS)[hold[hold.kind]], SIZES[hold.kind][hold.size[hold.kind]], []]; add(e); el = put(s);
            });
            pad.addEventListener('pointermove', (e) => {
                if (!touch.has(e.pointerId)) return; touch.set(e.pointerId, e.clientY); if (two) { if (touch.size > 1) o.scroll.scrollTop = two.top - ([...touch.values()].reduce((a, b) => a + b, 0) / touch.size - two.y); return; }
                const l = e.getCoalescedEvents ? e.getCoalescedEvents() : []; if (hold.kind === 'rub') { rub(e); return; } if (!s) return; (l.length ? l : [e]).forEach(add); if (!raf) raf = requestAnimationFrame(redraw);
            });
            const end = (e) => {
                if (!touch.delete(e.pointerId)) return; if (two) { if (!touch.size) two = null; return; } if (hold.kind === 'rub') { if (rubbed) save(); rubbed = false; return; } if (!s) return; cancelAnimationFrame(raf); raf = 0; const p = s[3], n = p.length / 3;
                /* a highlight that was meant to be straight becomes straight; ink ends in a point */
                if (s[0] === 'mark' && n > 3) { const x0 = p[0], y0 = p[1], x1 = p[p.length - 3], y1 = p[p.length - 2], k = Math.hypot(x1 - x0, y1 - y0); let off = 0; for (let i = 0; i < p.length; i += 3) off = Math.max(off, Math.abs((x1 - x0) * (y0 - p[i + 1]) - (x0 - p[i]) * (y1 - y0)) / Math.max(1, k)); if (k > 300 && off < 58) { const flat = Math.abs(y1 - y0) < k * .07, y = Math.round((y0 + y1) / 2); s[3] = [x0, flat ? y : y0, p[2], x1, flat ? y : y1, p[2]]; } }
                else if (n > 5) for (let i = 0; i < 4; i++) p[p.length - 1 - i * 3] = Math.round(p[p.length - 1 - i * 3] * (.4 + i * .17));
                el.setAttribute('d', shape(s)); step(); list = list.concat([s]); s = el = null; save();
            };
            pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', (e) => { if (!touch.delete(e.pointerId)) return; if (el) el.remove(); s = el = null; if (rubbed) save(); if (!touch.size) two = null; }); pad.addEventListener('contextmenu', (e) => e.preventDefault());
        }
        function stop() { if (pad) { pad.remove(); pad = null; } past = []; }
        return { show, start, stop, undo() { if (!past.length) return false; show(past.pop()); save(); return true; }, can: () => past.length > 0, lowest: () => lowest(list), any: () => list.length > 0, front() { o.paper.append(over); if (pad) o.paper.append(pad); } };
    }
    return { lay, parse, pack, hold, PENS, MARKS, SIZES, shape, pathOf };
};
