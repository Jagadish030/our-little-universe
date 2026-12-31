/* ─── Our Little Board: several pieces at once ───
   Tap pieces to choose them, or draw a box around them, then move, size, turn,
   copy or take them down together. All of it is one step to undo.
   h: what board.js lends */
OurBoard.createMany = function createMany(h) {
    'use strict';
    const P = OurBoard, W = P.pieces, { clamp, haptic } = P, sv = W.sv, on = new Set(), svg = sv('svg', { class: 'pw-marks', 'aria-hidden': 'true' }); h.root.append(svg); let frame = null, g = null;
    const items = h.items, can = (it) => it && !it.del && !it.lock && !it.own && !/^(patch|thread|dress)$/.test(it.k) && h.node(it.id), active = () => h.mode() === 'pick';
    /* the corners of a piece as it lies, or the box around a drawing */
    function shape(it) { if (it.k !== 'ink') return h.corners(it); const p = it.d[3], e = it.d[2] / 2; let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 3) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } a = a / 10 - e; b = b / 10 - e; c = c / 10 + e; d = d / 10 + e; return [[a, b], [c, b], [c, d], [a, d]]; }
    const list = () => [...on].map((id) => items().get(id)).filter(can);
    function bounds() { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; list().forEach((it) => shape(it).forEach(([x, y]) => { a = Math.min(a, x); c = Math.max(c, x); b = Math.min(b, y); d = Math.max(d, y); })); return a > c ? null : { x: (a + c) / 2, y: (b + d) / 2, w: (c - a) / 2, h: (d - b) / 2 }; }
    function draw() {
        if (!active()) { svg.replaceChildren(); return; } const l = list(), kids = []; for (const it of l) if (!(g && g.go && it.k === 'ink')) kids.push(sv('path', { class: 'p', d: 'M' + shape(it).map((p) => h.toScreen(...p).map((v) => v.toFixed(1)).join(' ')).join('L') + 'z' })); if (g && g.box) { const { x, y, x1, y1 } = g.box; kids.push(sv('rect', { class: 'q', x: Math.min(x, x1), y: Math.min(y, y1), width: Math.abs(x1 - x), height: Math.abs(y1 - y), rx: 4 })); } svg.replaceChildren(...kids); ring();
    }
    function ring() { const r = h.ring; if (!active()) return; const l = list(); r.hidden = !l.length || !!(g && g.box); if (r.hidden) return; const f = g && g.b0 ? g : null, b = f ? null : bounds(), c = h.cam(), k = f ? f.k : 1, x = f ? f.at[0] : b.x, y = f ? f.at[1] : b.y, w = (f ? f.b0.w * k : b.w) * 2 * c.s + 18, hgt = (f ? f.b0.h * k : b.h) * 2 * c.s + 18, [sx, sy] = h.toScreen(x, y); r.classList.remove('is-locked'); r.style.width = w + 'px'; r.style.height = hgt + 'px'; r.style.setProperty('--d', '30px'); r.style.setProperty('--o', '0px'); r.style.transform = `translate(${sx}px,${sy}px) translate(-50%,-50%) rotate(${f ? f.turn : 0}rad)`; }
    const paint = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(draw); };
    function changed() { [...on].forEach((id) => { if (!can(items().get(id))) on.delete(id); }); if (active()) { draw(); h.onPick(on.size); } }
    function toggle(id, v) { if (v == null) v = !on.has(id); const it = items().get(id); for (const x of [id, ...(it ? kin(it) : [])]) if (v) on.add(x); else on.delete(x); haptic(6); changed(); }
    function start(ids = []) { on.clear(); ids.forEach((id) => { if (can(items().get(id))) on.add(id); }); changed(); }
    const stop = () => { on.clear(); g = null; svg.replaceChildren(); };
    /* a drawing under the finger */
    function inkAt(x, y) { let best = null, far = 14 / h.cam().s; items().forEach((it) => { if (it.k !== 'ink' || it.del || W.pen.isFill(it.d)) return; const q = it.d[3], w = it.d[2] / 2; for (let i = 0; i < q.length; i += 3) { const ax = q[i] / 10, ay = q[i + 1] / 10, m = i + 3 < q.length, bx = m ? q[i + 3] / 10 : ax, by = m ? q[i + 4] / 10 : ay, dx = bx - ax, dy = by - ay, t = dx || dy ? clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1) : 0, f = Math.hypot(x - ax - t * dx, y - ay - t * dy) - w; if (f < far) { far = f; best = it; } } }); return best || h.fillAt(x, y); }
    /* a drawing and the paint in it are chosen together */
    function kin(it) { if (it.k !== 'ink') return []; const box = (x) => { const [[a, b], , [c, d]] = shape(x); return [a, b, c, d]; }, mine = box(it), fill = W.pen.isFill(it.d), l = []; items().forEach((x) => { if (x === it || !can(x) || x.k !== 'ink' || W.pen.isFill(x.d) === fill) return; const [i, o] = fill ? [box(x), mine] : [mine, box(x)], m = Math.max(o[2] - o[0], o[3] - o[1]) * .12 + 6; if (fill ? i[0] > o[0] - m && i[1] > o[1] - m && i[2] < o[2] + m && i[3] < o[3] + m : o[0] > i[0] - m && o[1] > i[1] - m && o[2] < i[2] + m && o[3] < i[3] + m) l.push(x.id); }); return l; }
    const at = (e, p) => { const q = h.pieceAt(e), it = q && q.k !== 'thread' ? q : null; return it || inkAt(...h.toWorld(p.x, p.y)); }, inside = (p) => { const b = bounds(); if (!b) return false; const [x, y] = h.toWorld(p.x, p.y); return Math.abs(x - b.x) < b.w && Math.abs(y - b.y) < b.h; };

    /* ── moving, sizing and turning all of them around their middle ── */
    function lift(o = {}) {
        const b0 = bounds(); if (!b0) return null; let lo = .05, hi = 20; const keep = new Map(); list().forEach((it) => { if (it.k === 'ink') { keep.set(it.id, { d: it.d }); lo = Math.max(lo, 1.5 / it.d[2]); hi = Math.min(hi, 160 / it.d[2]); } else { const k = h.keep(it); keep.set(it.id, k); if (it.k === 'text') { lo = Math.max(lo, 9 / it.fs); hi = Math.min(hi, 420 / it.fs); } else { lo = Math.max(lo, 22 / it.w); hi = Math.min(hi, h.size()[0] * 1.05 / it.w); } h.node(it.id).classList.add('is-up'); } });
        return Object.assign(g, { b0, keep, k: 1, turn: 0, at: [b0.x, b0.y], lo: Math.min(1, lo), hi: Math.max(1, hi), go: true }, o);
    }
    function apply(x, y, k, turn, about = [g.b0.x, g.b0.y], e) {
        const [bw, bh] = h.size(), c = Math.cos(turn), s = Math.sin(turn); k = clamp(k, g.lo, g.hi); let ox = g.b0.x - about[0], oy = g.b0.y - about[1], cx = x + (ox * c - oy * s) * k, cy = y + (ox * s + oy * c) * k; cx = clamp(cx, -10, bw + 10); cy = clamp(cy, -10, bh + 10);
        if (e) { const w = (Math.abs(g.b0.w * c) + Math.abs(g.b0.h * s)) * k, hh = (Math.abs(g.b0.w * s) + Math.abs(g.b0.h * c)) * k, q = h.guide.snap({ x: cx, y: cy, w, h: hh }, on, h.guide.slow(e)); cx += q[0]; cy += q[1]; } g.at = [cx, cy]; g.k = k; g.turn = turn;
        g.keep.forEach((o, id) => { const it = items().get(id), n = h.node(id); if (!it || !n) return; if (it.k === 'ink') { n.setAttribute('transform', `translate(${cx} ${cy}) rotate(${turn * 180 / Math.PI}) scale(${k}) translate(${-g.b0.x} ${-g.b0.y})`); return; } const dx = o.x - g.b0.x, dy = o.y - g.b0.y; h.scaled(it, o, k); it.x = Math.round(cx + (dx * c - dy * s) * k); it.y = Math.round(cy + (dx * s + dy * c) * k); it.r = turn ? h.snapTurn(o.r + turn * 180 / Math.PI, list().length < 2) : o.r; W.paint(n, it, h.env); h.retie(id); }); draw();
    }
    function settle(ok) {
        const o = g; h.guide.clear(); if (!o || !o.keep) { g = null; draw(); return; } const out = [], c = Math.cos(o.turn), s = Math.sin(o.turn); o.keep.forEach((was, id) => { const it = items().get(id), n = h.node(id); if (!it || it.del || !n) return; if (it.k === 'ink') { n.removeAttribute('transform'); if (!ok) return; const [kind, col, size, p] = was.d, q = p.slice(); for (let i = 0; i < q.length; i += 3) { const dx = p[i] / 10 - o.b0.x, dy = p[i + 1] / 10 - o.b0.y; q[i] = Math.round((o.at[0] + (dx * c - dy * s) * o.k) * 10); q[i + 1] = Math.round((o.at[1] + (dx * s + dy * c) * o.k) * 10); q[i + 2] = W.pen.isFill(was.d) ? p[i + 2] : Math.max(1, Math.round(p[i + 2] * o.k)); } out.push([id, { d: [kind, col, +(size * o.k).toFixed(2), q] }]); return; }
            n.classList.remove('is-up'); const now = h.keep(it), v = {}; for (const k in was) { if (now[k] !== was[k]) v[k] = now[k]; if (was[k] === undefined) delete it[k]; else it[k] = was[k]; } if (ok && Object.keys(v).length) out.push([id, v]); else { W.paint(n, it, h.env); h.retie(id); } });
        g = null; if (out.length) h.change(out); draw();
    }

    /* ── hands: called by the board while this mode is on ── */
    function down(e, p) { const it = at(e, p); return (g = { many: true, it, x: p.x, y: p.y, id: e.pointerId, hold: (it && on.has(it.id)) || (!it && inside(p)) }); }
    function move(q, e, p) {
        if (!g) return; const dx = p.x - g.x, dy = p.y - g.y; if (g.two) { const m = h.mid(), [x, y] = h.toWorld(m.x, m.y); apply(x, y, m.d / Math.max(20, g.two.d), m.a - g.two.a, g.p, e); return; } if (!g.go && Math.hypot(dx, dy) < (e.pointerType === 'mouse' ? 3 : 8)) return;
        if (!g.go && !g.box) { if (g.it && !g.hold && can(g.it)) { on.add(g.it.id); g.hold = true; h.onPick(on.size); } if (g.hold) { lift(); h.busy(true); } else { g.box = { x: g.x, y: g.y, x1: p.x, y1: p.y, was: new Set(on) }; haptic(5); } }
        if (g.box) { Object.assign(g.box, { x1: p.x, y1: p.y }); const [a, b] = h.toWorld(Math.min(g.x, p.x), Math.min(g.y, p.y)), [c, d] = h.toWorld(Math.max(g.x, p.x), Math.max(g.y, p.y)), r = [[a, b], [c, b], [c, d], [a, d]], n = on.size; on.clear(); g.box.was.forEach((id) => on.add(id)); items().forEach((it) => { if (can(it) && h.covers(r, shape(it))) on.add(it.id); }); if (on.size !== n) { haptic(4); h.onPick(on.size); } draw(); return; }
        const s = h.cam().s; apply(g.b0.x + dx / s, g.b0.y + dy / s, g.k, g.turn, undefined, e);
    }
    /* a second finger: with one of them on something chosen they size, turn and carry it all */
    function two(e, p) { const was = g, grip = (was && was.hold) || on.size && (inside(p) || (() => { const it = at(e, p); return it && on.has(it.id); })()); if (!grip || !on.size) { if (g) settle(false); g = null; draw(); return null; } if (g && g.keep) settle(true); const m = h.mid(); g = { many: true, hold: true }; lift({ two: m, p: h.toWorld(m.x, m.y) }); h.busy(true); return g; }
    function up(q, e, left) {
        if (!g) return; if (g.two) { settle(true); h.busy(false); return; } if (left) return; if (g.box) { g = null; draw(); h.onPick(on.size); return; } if (g.go) { settle(true); h.busy(false); haptic(4); return; }
        const it = g.it; g = null; if (!it) return; if (it.lock) { h.say('This one is locked. Unlock it first.'); return; } if (!can(it)) { h.say('The small boards stay where they are.'); return; } toggle(it.id);
    }
    const cancel = () => { if (g) { settle(false); h.busy(false); } };
    /* the corner dot */
    function dot(e, el) {
        const b = bounds(); if (!b) return; g = { many: true, hold: true }; lift(); h.busy(true); const [cx, cy] = h.toScreen(b.x, b.y), q = (v) => { const p = h.pt(v); return [Math.hypot(p.x - cx, p.y - cy), Math.atan2(p.y - cy, p.x - cx)]; }, [d0, a0] = q(e); try { el.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
        const mv = (v) => { const [r, a] = q(v); let t = a - a0; const n = Math.round(t / (Math.PI / 4)) * Math.PI / 4; if (Math.abs(t - n) < .055) t = n; apply(b.x, b.y, r / Math.max(8, d0), t); }, end = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', end); el.removeEventListener('pointercancel', end); settle(true); h.busy(false); }; el.addEventListener('pointermove', mv); el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    }

    /* ── all of them ── */
    const all = () => { items().forEach((it) => { if (can(it)) on.add(it.id); }); haptic(6); changed(); return on.size; };
    function remove() { const l = [...on], ties = new Set(l.flatMap((id) => h.tiesOf(id).map((t) => t.id))); if (!l.length) return 0; on.clear(); h.change([...ties, ...l].map((id) => [id, null])); changed(); return l.length; }
    function copy() {
        const l = list().sort((a, z) => (a.z || 0) - (z.z || 0)), ids = new Map(), out = []; if (!l.length) return 0; let z = h.top(); l.forEach((it, i) => { const id = P.newId(), o = { ...it }; for (const k of ['id', 'm', 're', 'own', 'del', 'lock']) delete o[k]; ids.set(it.id, id); if (it.k === 'ink') { o.d = [it.d[0], it.d[1], it.d[2], it.d[3].map((v, j) => (j % 3 === 2 ? v : v + 400))]; if (o.z) o.z = ++z; } else { o.x = it.x + 40; o.y = it.y + 40; o.z = ++z; } out.push([id, { ...o, t: Date.now() + i, by: it.k === 'voice' ? it.by : h.me() }]); });
        items().forEach((t) => { if (t.k === 'thread' && !t.del && ids.has(t.a) && ids.has(t.b)) out.push([P.newId(), { k: 'thread', a: ids.get(t.a), b: ids.get(t.b), c: t.c, t: Date.now(), by: h.me() }]); }); h.change(out); on.clear(); ids.forEach((id) => on.add(id)); haptic(10); changed(); return l.length;
    }
    function nudge(dx, dy) { const l = list(); h.change(l.map((it) => [it.id, it.k === 'ink' ? { d: [it.d[0], it.d[1], it.d[2], it.d[3].map((v, j) => v + (j % 3 === 0 ? dx * 10 : j % 3 === 1 ? dy * 10 : 0))] } : { x: it.x + dx, y: it.y + dy }]), { tag: 'nudge' }); draw(); }
    return { start, stop, toggle, all, remove, copy, nudge, down, move, up, two, cancel, dot, draw, paint, changed, has: (id) => on.has(id), size: () => on.size, ids: () => [...on], holds: (id) => !!(g && g.keep && g.keep.has(id)), bounds };
};
