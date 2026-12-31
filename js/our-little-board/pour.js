/* ─── Our Little Board: filling what you have drawn ───
   A tap inside a drawing finds the lines around it, also when several lines
   make the figure together or its ends do not quite meet, and gives the room
   between them as a line of its own. That fill lies under the pen lines and is
   kept as points, [`fill:<which>:<second colour>`, colour, size, points], where
   a third number of 0 begins a new ring (a hole has one too).
   h: { items, size, scale } */
OurBoard.createPour = function createPour(h) {
    'use strict';
    const P = OurBoard, S = P.shapes, { el } = P, is = (it) => !!it && it.k === 'ink' && /^fill:/.test(it.d[0]);

    /* the lines in one part of the board, as dots, and how far every dot is from the nearest one */
    function look(x0, y0, w, hgt, most) {
        const q = most / Math.max(w, hgt), W = Math.max(8, Math.round(w * q)), H = Math.max(8, Math.round(hgt * q)), N = W * H, make = () => { const c = el('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.scale(q, q); g.translate(-x0, -y0); g.lineCap = g.lineJoin = 'round'; return g; }, ink = make(), form = make(), thin = 1.7 / q;
        h.items().forEach((it) => {
            if (it.del) return; if (it.k === 'shape') { const k = it.ln ? it.ln[2] * it.w / it.u : 0; form.lineWidth = Math.max(thin, k); for (const s of S.outline(it)) { form.beginPath(); s.p.forEach(([x, y], i) => (i ? form.lineTo(x, y) : form.moveTo(x, y))); if (s.c) form.closePath(); form.stroke(); } return; }
            if (it.k !== 'ink' || is(it)) return; const p = it.d[3]; for (let i = 0; i < p.length; i += 3) { const j = i + 3 < p.length ? i + 3 : i, ax = p[i] / 10, ay = p[i + 1] / 10, bx = p[j] / 10, by = p[j + 1] / 10; if (Math.max(ax, bx) < x0 - 40 || Math.min(ax, bx) > x0 + w + 40 || Math.max(ay, by) < y0 - 40 || Math.min(ay, by) > y0 + hgt + 40) continue; ink.lineWidth = Math.max(thin, p[i + 2] / 10); ink.beginPath(); ink.moveTo(ax, ay); ink.lineTo(bx + (j === i ? .01 : 0), by); ink.stroke(); }
        });
        const a = ink.getImageData(0, 0, W, H).data, b = form.getImageData(0, 0, W, H).data, wall = new Uint8Array(N), d = new Float32Array(N); for (let i = 0; i < N; i++) { wall[i] = a[i * 4 + 3] > 90 ? 1 : b[i * 4 + 3] > 90 ? 2 : 0; d[i] = wall[i] ? 0 : 1e6; }
        const R = Math.SQRT2; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; let v = d[i]; if (!v) continue; if (x) v = Math.min(v, d[i - 1] + 1); if (y) { v = Math.min(v, d[i - W] + 1); if (x) v = Math.min(v, d[i - W - 1] + R); if (x < W - 1) v = Math.min(v, d[i - W + 1] + R); } d[i] = v; }
        for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) { const i = y * W + x; let v = d[i]; if (!v) continue; if (x < W - 1) v = Math.min(v, d[i + 1] + 1); if (y < H - 1) { v = Math.min(v, d[i + W] + 1); if (x < W - 1) v = Math.min(v, d[i + W + 1] + R); if (x) v = Math.min(v, d[i + W - 1] + R); } d[i] = v; }
        return { q, W, H, N, x0, y0, wall, d };
    }
    /* the room around a dot, if lines close it. `r` is half of the widest opening that still counts as closed */
    function room(m, x, y, r) {
        const { W, H, N, d, wall } = m, X = Math.round((x - m.x0) * m.q), Y = Math.round((y - m.y0) * m.q); if (X < 1 || Y < 1 || X >= W - 1 || Y >= H - 1) return null; const mark = new Uint8Array(N), queue = new Int32Array(N); let from = 0, to = 0, seed = -1; const s0 = Y * W + X;
        /* near a line there is less space than `r`: walk to where there is enough, without crossing it */
        if (d[s0] > r) seed = s0; else { const seen = new Set([s0]), l = [s0]; for (let i = 0; i < l.length && i < 6000; i++) { const c = l[i]; if (d[c] > r) { seed = c; break; } for (const n of [c - 1, c + 1, c - W, c + W]) if (n >= 0 && n < N && !seen.has(n) && (d[n] > 0 || (!d[s0] && i < 60))) { seen.add(n); l.push(n); } } } if (seed < 0) return null;
        mark[seed] = 1; queue[to++] = seed; while (from < to) { const c = queue[from++], cx = c % W; if (cx === 0 || cx === W - 1 || c < W || c >= N - W) return null; for (const n of [c - 1, c + 1, c - W, c + W]) if (!mark[n] && d[n] > r) { mark[n] = 1; queue[to++] = n; } }
        /* what is left, corners and the opening too, goes to whichever side is nearer; so do the lines themselves, down to their middle. Lines of a shape stay clear */
        for (let i = 0; i < N; i++) if (!mark[i] && (d[i] > r || i < W || i >= N - W || i % W === 0 || i % W === W - 1)) { mark[i] = 2; queue[to++] = i; }
        const later = []; let lined = 0; const spread = (ok) => { from = 0; while (from < to) { const c = queue[from++], v = mark[c]; for (const n of [c - 1, c + 1, c - W, c + W]) if (n >= 0 && n < N && !mark[n]) { if (ok(n)) { mark[n] = v; queue[to++] = n; if (v === 1 && wall[n] === 1) lined++; } } } };
        spread((n) => !wall[n]); for (let i = 0; i < to; i++) { const c = queue[i]; if (mark[c] && ((c > 0 && !mark[c - 1]) || (c < N - 1 && !mark[c + 1]) || (c >= W && !mark[c - W]) || (c < N - W && !mark[c + W]))) later.push(c); } later.forEach((c, i) => { queue[i] = c; }); to = later.length; spread((n) => wall[n] === 1);
        let area = 0; for (let i = 0; i < N; i++) if (mark[i] === 1) area++; return { m, mark, area: area / m.q / m.q, lined };
    }
    /* its edge, as rings of few points */
    function rings({ m, mark }) {
        const { W, H } = m, inn = (x, y) => x >= 0 && y >= 0 && x < W && y < H && mark[y * W + x] === 1, seen = new Uint8Array(W * H), out = [], D = [[1, 0], [0, 1], [-1, 0], [0, -1]], right = [[0, 0], [-1, 0], [-1, -1], [0, -1]], left = [[0, -1], [0, 0], [-1, 0], [-1, -1]];
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
            if (!inn(x, y) || inn(x, y - 1) || seen[y * W + x]) continue; let vx = x, vy = y, k = 0, p = []; do { if (k === 0) seen[vy * W + vx] = 1; p.push([vx + D[k][0] / 2, vy + D[k][1] / 2]); vx += D[k][0]; vy += D[k][1]; if (inn(vx + left[k][0], vy + left[k][1])) k = (k + 3) % 4; else if (!inn(vx + right[k][0], vy + right[k][1])) k = (k + 1) % 4; } while ((vx !== x || vy !== y || k !== 0) && p.length < 4e5);
            let a = 0; for (let i = 0; i < p.length; i++) { const c = p[i], e = p[(i + 1) % p.length]; a += c[0] * e[1] - e[0] * c[1]; } if (Math.abs(a) / 2 < 14) continue;
            /* straight across an opening, instead of wherever the two sides happened to meet */
            const near = p.filter(([u, v]) => m.d[Math.min(H - 1, Math.floor(v)) * W + Math.min(W - 1, Math.floor(u))] < 2.300); if (near.length > 8) p = near;
            for (let t = 0; t < 3; t++) p = p.map((c, i) => { const b = p[(i + p.length - 1) % p.length], e = p[(i + 1) % p.length]; return [(b[0] + c[0] * 2 + e[0]) / 4, (b[1] + c[1] * 2 + e[1]) / 4]; });
            out.push(few(p, .45).map(([u, v]) => [u / m.q + m.x0, v / m.q + m.y0]));
        } return out;
    }
    function few(p, e) {
        const n = p.length; if (n < 8) return p; const keep = new Uint8Array(n); let far = 0, at = 0; for (let i = 1; i < n; i++) { const d = Math.hypot(p[i][0] - p[0][0], p[i][1] - p[0][1]); if (d > far) { far = d; at = i; } } keep[0] = keep[at] = 1; const l = [[0, at], [at, n]];
        while (l.length) { const [a, b] = l.pop(), A = p[a], B = p[b % n], dx = B[0] - A[0], dy = B[1] - A[1], k = Math.hypot(dx, dy) || 1; let m = 0, j = -1; for (let i = a + 1; i < b; i++) { const d = Math.abs((p[i][0] - A[0]) * dy - (p[i][1] - A[1]) * dx) / k; if (d > m) { m = d; j = i; } } if (m > e) { keep[j] = 1; l.push([a, j], [j, b]); } } return p.filter((x, i) => keep[i]);
    }
    /* the points as they are kept, and back */
    const pack = (l) => l.flatMap((r) => r.flatMap(([x, y], i) => [Math.round(x * 10), Math.round(y * 10), i ? 1 : 0]));
    function holds(it, x, y) { const p = it.d[3]; let inn = false, s = 0; const edge = (a, b) => { const ax = p[a] / 10, ay = p[a + 1] / 10, bx = p[b] / 10, by = p[b + 1] / 10; if ((ay > y) !== (by > y) && x < ax + (y - ay) / (by - ay) * (bx - ax)) inn = !inn; }; for (let i = 0; i < p.length; i += 3) { if (!p[i + 2]) s = i; const last = i + 3 >= p.length || !p[i + 5]; edge(i, last ? s : i + 3); } return inn; }
    function areaOf(it) { const p = it.d[3]; let a = 0, s = 0; for (let i = 0; i < p.length; i += 3) { if (!p[i + 2]) s = i; const j = i + 3 >= p.length || !p[i + 5] ? s : i + 3; a += p[i] * p[j + 1] - p[j] * p[i + 1]; } return Math.abs(a) / 200; }
    /* the fill on top under a dot */
    const under = (x, y) => { let best = null; h.items().forEach((it) => { if (is(it) && !it.del && holds(it, x, y) && (!best || it.t > best.t)) best = it; }); return best; };
    const shapeAt = (x, y) => { let best = null; h.items().forEach((it) => { if (it.k === 'shape' && !it.del && S.fills(it.f) && S.within(it, x, y) && (!best || (it.z || 0) > (best.z || 0))) best = it; }); return best; };

    /* what a tap means: { shape } to fill a whole shape, { p, area } for a room between lines, or null when it is open */
    function find(x, y) {
        const [bw, bh] = h.size(), s = h.scale(), maps = [], near = (i) => { if (!maps[i]) { const r = [170, 460][i] / s; maps[i] = i > 1 || r * 2 > Math.max(bw, bh) ? look(0, 0, bw, bh, 1000) : look(x - r, y - r, r * 2, r * 2, 620); } return maps[i]; }; let got = null, step = 0;
        for (const gap of [0, 3, 7, 12, 19]) { step++; let r = null; for (let i = 0; i < 3 && !r; i++) { const m = near(i); r = room(m, x, y, Math.max(.5, gap / s * m.q)); if (r && r.area * m.q * m.q < 30) r = null; } if (r && (!got || (step < 4 && r.area < got.area / 4))) got = r; if (got && step > 2) break; }
        if (!got) return null; if (!got.lined) { const it = shapeAt(x, y); if (it) return { shape: it }; } const p = pack(rings(got)); return p.length > 8 ? { p, area: got.area } : null;
    }
    return { is, find, under, areaOf, shapeAt, holds };
};
