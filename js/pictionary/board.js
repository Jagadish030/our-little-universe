/* Pictionary: the board you touch. Three sheets lie on top of each other: the board itself,
   the finished ink, and the stroke being drawn right now. */
(() => {
'use strict';
const P = window.PictInk, { W, H } = P, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), r1 = (v) => Math.round(v * 10) / 10;

class Board {
  /* o: stage, tool(), can(), send(msg), say(text), onTap(x, y), onPick(colour), onChange(), onStart() */
  constructor(o) {
    Object.assign(this, o); const el = (t, c) => { const e = document.createElement(t); e.className = c; return e; };
    this.padEl = el('div', 'pad'); this.bg = el('canvas', 'sheet-c'); this.inkCv = el('canvas', 'sheet-c'); this.liveCv = el('canvas', 'sheet-c top'); this.liveCv.setAttribute('aria-label', 'Drawing board');
    this.mirrorEl = el('div', 'mirror-line hidden'); this.padEl.append(this.bg, this.inkCv, this.liveCv, this.mirrorEl); this.ring = el('div', 'ring hidden'); this.zoomEl = el('button', 'zoom-chip hidden'); this.zoomEl.type = 'button';
    this.selBar = el('div', 'sel-bar hidden'); for (const [k, t] of [['copy', 'Copy'], ['del', 'Delete'], ['ok', 'Done']]) { const b = el('button', 'btn mini'); b.type = 'button'; b.textContent = t; b.onclick = () => this.selAct(k); this.selBar.append(b); }
    this.stage.prepend(this.padEl, this.ring, this.zoomEl, this.selBar);
    this.ink = new P.Ink(this.inkCv, 2); for (const c of [this.bg, this.liveCv]) { c.width = W * 2; c.height = H * 2; } this.bx = this.bg.getContext('2d'); this.lx = this.liveCv.getContext('2d'); this.bx.setTransform(2, 0, 0, 2, 0, 0); this.lx.setTransform(2, 0, 0, 2, 0, 0);
    for (const c of [this.bg, this.inkCv, this.liveCv]) c.addEventListener('contextrestored', () => { clearTimeout(this.revT); this.revT = setTimeout(() => this.revive(), 30); });
    this.prefix = Math.random().toString(36).slice(2, 7); this.ctr = 1; this.view = { z: 1, x: 0, y: 0 }; this.fingers = new Map(); this.wire(); this.reset();
  }
  reset() {
    this.steps = []; this.future = []; this.snaps = []; this.at = 0; this.cur = this.far = this.sel = this.lasso = this.held = null; this.parts = null; this.out = []; clearTimeout(this.outT); this.outT = null; this.board = ''; this.selBar.classList.add('hidden');
    this.ink.clear(); this.wipe(); this.ground('paper'); this.setZoom(1, 0, 0); this.changed();
  }
  changed() { if (this.onChange) this.onChange(); }
  ground(name) { if (this.board === name) return; this.board = name; P.paintBoard(this.bx, name); }
  /* phones may throw canvases away in the background; paint everything again when that happens */
  revive() { for (const x of [this.bx, this.lx]) x.setTransform(2, 0, 0, 2, 0, 0); this.ink.base(); this.ink.pad = null; const n = this.board; this.board = ''; this.ground(n); this.snaps = []; this.at = 1e9; this.wipe(); this.show(this.steps.length); if (this.sel) this.dropSel(false); }
  wipe() { this.lx.setTransform(2, 0, 0, 2, 0, 0); this.lx.clearRect(0, 0, W, H); this.liveCv.style.opacity = ''; }
  get count() { return this.steps.length; }
  get marks() { let n = 0; for (const s of this.steps) if (s.n !== 'board') n++; return n; }
  id() { return this.prefix + (this.ctr++).toString(36); }

  /* ── showing the first n steps (undo, replay) ── */
  show(n) {
    n = clamp(n, 0, this.steps.length); const name = P.boardOf(this.steps, n), flip = P.isDark(name) !== P.isDark(this.board || 'paper'); this.ground(name); if (flip) { this.snaps = []; this.at = 1e9; }
    if (this.at > n) { let best = null; for (const s of this.snaps) if (s.n <= n && (!best || s.n > best.n)) best = s; if (best) { this.ink.copyFrom(best.c); this.at = best.n; } else { this.ink.clear(); this.at = 0; } }
    for (; this.at < n; this.at++) { this.ink.apply(this.steps[this.at], name); this.remember(this.at + 1); }
  }
  remember(n) { const s = this.steps[n - 1], last = this.snaps.length ? this.snaps[this.snaps.length - 1].n : 0; if (this.snaps.some((q) => q.n === n) || n < last || !(s.n === 'fill' || s.n === 'cut' || n - last >= 14)) return; this.snaps.push({ n, c: this.ink.snapshot() }); if (this.snaps.length > 5) this.snaps.splice(1, 1); }
  forget(n) { this.snaps = this.snaps.filter((s) => s.n <= n); if (this.at > n) this.at = 1e9; }
  add(st) { this.settle(); this.steps.push(st); this.show(this.steps.length); this.changed(); }

  /* ── a stroke that is still growing (yours, or arriving from someone else) ── */
  grow(st) {
    if (!st.p.length) return; this.ink.base(); this.lx.setTransform(2, 0, 0, 2, 0, 0);
    if (st.n === 'erase') { const x = this.ink.x; x.save(); x.globalCompositeOperation = 'destination-out'; P.mark(x, st, this.board, st.drawn || 0); x.restore(); }
    else { this.liveCv.style.opacity = st.o < 1 ? st.o : ''; if (P.whole(st.n)) this.lx.clearRect(0, 0, W, H); P.mark(this.lx, st, this.board, P.whole(st.n) ? 0 : st.drawn || 0); } st.drawn = st.p.length;
  }
  finish(st) { const i = this.steps.indexOf(st); this.wipe(); if (st.n === 'erase') { if (this.at === i) { this.at = i + 1; this.remember(i + 1); } } this.show(this.steps.length); }
  settle() { const st = this.far; if (!st) return; this.far = null; if (st.q) { st.p.push(...st.q); st.q = null; } if (st.n === 'erase') this.grow(st); this.finish(st); }
  drip() { this.dripping = 0; const st = this.far; if (!st) return; if (st.q && st.q.length) { st.p.push(...st.q.splice(0, Math.max(2, Math.ceil(st.q.length / 4)))); this.grow(st); } if (st.q && st.q.length) this.dripping = requestAnimationFrame(() => this.drip()); else if (st.done) this.settle(); }

  /* ── messages from the person drawing ── */
  receive(m) {
    if (m.k === 's') {
      let st = null; for (let i = this.steps.length - 1; i >= 0; i--) if (this.steps[i].id === String(m.id)) { st = this.steps[i]; break; } const pts = P.cleanPoints(m.p);
      if (!st) { this.settle(); st = P.cleanStep(m); if (P.isBrush(st.n) || st.n === 'erase') { this.steps.push(st); this.far = st; st.q = pts; } else { st.p = pts; if (m.e) { this.add(st); return this.check(m); } this.steps.push(st); this.far = st; st.q = pts; } }
      else if (st === this.far) st.q.push(...pts); else { st.p.push(...pts); this.forget(this.steps.indexOf(st)); this.show(this.steps.length); return this.check(m); }
      if (m.e) { st.done = 1; if (document.hidden) this.settle(); } if (this.far && !this.dripping) this.dripping = requestAnimationFrame(() => this.drip()); this.changed(); this.check(m);
    } else if (m.k === 'u') { if (this.far && this.far === this.steps[this.steps.length - 1]) { if (this.far.n === 'erase') this.at = 1e9; this.far = null; this.wipe(); } else this.settle(); this.steps.pop(); this.forget(this.steps.length); this.show(this.steps.length); this.changed(); this.check(m); }
  }
  check(m) { if (typeof m.i === 'number' && m.i !== this.steps.length && this.lost) this.lost(); }
  meta(st) { const o = { id: st.id, n: st.n, c: st.c, w: st.w, o: st.o }; for (const k of ['f', 'm', 's', 't', 'k2', 'a']) if (st[k] !== undefined) o[k] = st[k]; return o; }
  post(st) { for (let i = 0; i < Math.max(1, st.p.length); i += 500) { const last = i + 500 >= st.p.length; this.send({ k: 's', ...this.meta(st), p: st.p.slice(i, i + 500), ...(last ? { e: 1, i: this.steps.length } : {}) }); } }
  pack() { return { open: this.cur && this.steps.includes(this.cur) ? this.cur.id : '', steps: this.steps.map((s) => ({ ...this.meta(s), p: s.p })) }; }
  load(list, open) { this.reset(); const all = (list || []).slice(0, 4000).map((o) => { const s = P.cleanStep(o); s.p = P.cleanPoints(o.p); return s; }), tail = open && all.length && all[all.length - 1].id === open ? all.pop() : null; this.steps = all; this.show(all.length); if (tail) { this.steps.push(tail); this.far = tail; tail.q = []; this.grow(tail); } this.changed(); }

  /* ── doing things yourself ── */
  commit(st) { this.future = []; this.add(st); this.post(st); }
  undo() { if (this.sel || this.lasso) return this.dropSel(false); if (this.cur) return; const st = this.steps[this.steps.length - 1]; if (!st || st.a) return; this.steps.pop(); this.future.push(st); this.forget(this.steps.length); this.show(this.steps.length); this.send({ k: 'u', i: this.steps.length }); this.changed(); }
  redo() { if (this.sel || this.cur) return; const st = this.future.pop(); if (!st) return; this.add(st); this.post(st); this.changed(); }
  clear() { this.dropSel(false); if (this.cur || !this.canClear()) return; this.commit({ id: this.id(), n: 'clear', c: P.INK, w: 1, o: 1, p: [] }); }
  canClear() { const s = this.steps; for (let i = s.length - 1; i >= 0; i--) { if (s[i].n === 'clear') return false; if (s[i].n !== 'board') return true; } return false; }
  setBoard(name, auto) { if (P.boardOf(this.steps) === name) return; this.dropSel(true); const st = { id: this.id(), n: 'board', c: P.INK, w: 1, o: 1, s: name, p: [] }; if (auto) st.a = 1; this.commit(st); }
  spec(n) { const t = this.tool(), st = { id: this.id(), n: n || t.kind, c: t.color, w: r1(t.size), o: t.opacity, p: [] }; if (t.mirror) st.m = 1; if (t.filled && P.isShape(st.n)) st.f = 1; if (st.n === 'sticker') st.s = t.sticker; return st; }
  colorAt(x, y) { const c = P.mk(1, 1), g = c.getContext('2d'), sx = clamp(Math.floor(x * 2), 0, W * 2 - 1), sy = clamp(Math.floor(y * 2), 0, H * 2 - 1); g.drawImage(this.bg, sx, sy, 1, 1, 0, 0, 1, 1); g.drawImage(this.inkCv, sx, sy, 1, 1, 0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return '#' + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase(); }

  /* ── pointer handling ── */
  point(e) { const b = this.padEl.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * W, (e.clientY - b.top) / b.height * H]; }
  px() { return this.padEl.getBoundingClientRect().width / W; }
  wire() {
    const s = this.padEl; s.addEventListener('pointerdown', (e) => this.down(e)); s.addEventListener('pointermove', (e) => this.move(e)); for (const k of ['pointerup', 'pointercancel']) s.addEventListener(k, (e) => this.up(e)); s.addEventListener('contextmenu', (e) => e.preventDefault()); s.addEventListener('pointerleave', () => this.ring.classList.add('hidden'));
    this.stage.addEventListener('wheel', (e) => { if (e.target.closest('.overlay')) return; e.preventDefault(); const b = this.stage.getBoundingClientRect(); this.zoomAt(this.view.z * Math.exp(-clamp(e.deltaY, -60, 60) * 0.006), e.clientX - b.left, e.clientY - b.top); }, { passive: false }); this.zoomEl.onclick = () => this.setZoom(1, 0, 0);
  }
  down(e) {
    if (e.pointerType === 'pen') this.penAt = Date.now(); if (e.pointerType === 'mouse' && e.button > 1) return; e.preventDefault(); if (this.onStart) this.onStart();
    if (e.pointerType === 'touch' && Date.now() - (this.penAt || 0) < 900) return;                     // a palm resting next to the pen
    try { s0(this.padEl, e.pointerId); } catch (x) {} this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.fingers.size === 2) { this.stopCur(); this.pinch = this.span(); this.pan = null; return; } if (this.fingers.size > 2) return;
    this.pinch = null; const p = this.point(e), t = this.tool(), can = this.can(); this.tap = { x: e.clientX, y: e.clientY, p, at: Date.now() };
    if (e.button === 1 || this.space || !can) { this.pan = { x: e.clientX, y: e.clientY }; return; } if (this.cur) return;
    if (t.kind === 'pick') { this.onPick(this.colorAt(p[0], p[1])); this.tap = null; return; } if (p[0] < 0 || p[1] < 0 || p[0] > W || p[1] > H) return;
    if (t.kind === 'move') return this.selDown(p); this.dropSel(true);
    if (t.kind === 'fill') { this.held = { p: [r1(p[0]), r1(p[1])], pid: e.pointerId }; return; }
    const st = this.spec(); st.pid = e.pointerId; st.born = Date.now(); this.last = { x: p[0], y: p[1], t: e.timeStamp, f: 1 }; this.cur = st;
    if (P.isShape(st.n)) st.p = [p.map(r1), p.map(r1)]; else if (st.n === 'sticker') st.p = [p.map(r1)]; else { st.p = [this.weigh(e, p[0], p[1], st)]; this.settle(); this.steps.push(st); this.future = []; this.out = st.p.slice(); this.later(); this.changed(); } this.grow(st);
  }
  /* pen pressure, or speed for a finger or mouse, makes the line thicker and thinner */
  weigh(e, x, y, st) {
    const pt = [r1(x), r1(y)]; if (st.n !== 'pen') return pt; const l = this.last; let f;
    if (e.pointerType === 'pen' && e.pressure > 0) f = 0.4 + e.pressure * 1.2; else { const dt = Math.max(4, e.timeStamp - l.t), v = Math.hypot(x - l.x, y - l.y) / dt; f = clamp(1.18 - v * 0.32, 0.55, 1.18); }
    l.f += (f - l.f) * 0.25; pt.push(Math.round(l.f * 100) / 100); return pt;
  }
  move(e) {
    this.hover(e); const f = this.fingers.get(e.pointerId); if (!f) return; e.preventDefault(); f.x = e.clientX; f.y = e.clientY; if (this.tap && Math.hypot(e.clientX - this.tap.x, e.clientY - this.tap.y) > 9) this.tap = null;
    if (this.pinch && this.fingers.size === 2) { const n = this.span(), b = this.stage.getBoundingClientRect(), o = this.pinch; this.view.x += n.x - o.x; this.view.y += n.y - o.y; this.zoomAt(this.view.z * n.d / Math.max(1, o.d), n.x - b.left, n.y - b.top); this.pinch = n; return; }
    if (this.pan) { this.setZoom(this.view.z, this.view.x + e.clientX - this.pan.x, this.view.y + e.clientY - this.pan.y); this.pan = { x: e.clientX, y: e.clientY }; return; }
    if (this.lasso || (this.sel && this.sel.grab)) return this.selMove(this.point(e)); const st = this.cur; if (!st || st.pid !== e.pointerId) return;
    if (P.isShape(st.n)) { st.p[1] = this.snap(st, this.point(e), e.shiftKey); return this.soon(); } if (st.n === 'sticker') { st.p = [this.point(e).map(r1)]; return this.soon(); }
    const co = e.getCoalescedEvents ? e.getCoalescedEvents() : [], list = co.length ? co : [e], l = this.last; let any = false;
    for (const ev of list) { const q = this.point(ev), x = l.x + (q[0] - l.x) * 0.62, y = l.y + (q[1] - l.y) * 0.62; if (Math.hypot(x - l.x, y - l.y) < 1.1) continue; const pt = this.weigh(ev, x, y, st); l.x = x; l.y = y; l.t = ev.timeStamp; st.p.push(pt); this.out.push(pt); any = true; }
    if (any) { this.grow(st); this.later(); }
  }
  /* nearly a square, circle or level line? Then make it exactly that */
  snap(st, p, exact) {
    const a = st.p[0]; let dx = p[0] - a[0], dy = p[1] - a[1];
    if (st.n === 'line' || st.n === 'arrow') { const t = Math.atan2(dy, dx), n = Math.round(t / (Math.PI / 4)) * Math.PI / 4, d = Math.hypot(dx, dy); if (exact || Math.abs(t - n) < 0.05) { dx = Math.cos(n) * d; dy = Math.sin(n) * d; } }
    else { const m = Math.max(Math.abs(dx), Math.abs(dy)); if (exact || Math.abs(Math.abs(dx) - Math.abs(dy)) < m * 0.09) { dx = Math.sign(dx || 1) * m; dy = Math.sign(dy || 1) * m; } } return [r1(a[0] + dx), r1(a[1] + dy)];
  }
  soon() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; if (this.cur) this.grow(this.cur); }); }
  up(e) {
    if (!this.fingers.delete(e.pointerId)) return; if (this.pinch) { if (this.fingers.size < 2) this.pinch = null; if (this.fingers.size) return; this.tap = null; return; }
    if (this.pan) { this.pan = null; if (this.tap && e.type === 'pointerup' && !this.can() && this.onTap) this.onTap(this.tap.p[0] / W, this.tap.p[1] / H); this.tap = null; return; }
    if (this.held && this.held.pid === e.pointerId) { const h = this.held; this.held = null; if (e.type === 'pointerup' && this.can()) { const st = this.spec('fill'); st.p = [h.p]; st.w = 1; this.commit(st); } return; }
    if (this.lasso || (this.sel && this.sel.grab)) return this.selUp(); this.end(e);
  }
  end(e) {
    const st = this.cur; if (!st || (e && e.pointerId !== st.pid)) return; this.cur = null; const ok = !e || e.type === 'pointerup' || !P.isShape(st.n);
    if (P.isShape(st.n) || st.n === 'sticker') { this.wipe(); const a = st.p[0], b = st.p[st.p.length - 1]; if (ok && (st.n === 'sticker' || Math.hypot(a[0] - b[0], a[1] - b[1]) > 3)) this.commit(st); return; }
    if (e && e.type === 'pointerup') { const q = this.point(e), l = this.last; if (Math.hypot(q[0] - l.x, q[1] - l.y) > 0.8) { const pt = [r1(q[0]), r1(q[1])]; if (st.n === 'pen') pt.push(Math.round(l.f * 100) / 100); st.p.push(pt); this.out.push(pt); if (st.n === 'erase') this.grow(st); } }
    this.flush(st, true); this.finish(st); this.changed();
  }
  /* a second finger landed: that was the start of a pinch, not a line */
  stopCur() { this.held = null; if (this.lasso) { this.lasso = null; this.wipe(); } if (this.sel) this.sel.grab = null; const st = this.cur; if (!st) return; if (Date.now() - st.born > 350 && st.p.length > 12) return this.end(); this.cur = null; this.wipe(); clearTimeout(this.outT); this.outT = null; const i = this.steps.indexOf(st); if (i >= 0) { this.steps.splice(i, 1); if (st.n === 'erase') this.at = 1e9; this.show(this.steps.length); if (st.sent) this.send({ k: 'u', i: this.steps.length }); } this.changed(); }
  later() { if (!this.outT) this.outT = setTimeout(() => this.flush(this.cur), 70); }
  flush(st, last) { clearTimeout(this.outT); this.outT = null; if (!st || (!this.out.length && !last)) return; st.sent = 1; this.send({ k: 's', ...this.meta(st), p: this.out, ...(last ? { e: 1, i: this.steps.length } : {}) }); this.out = []; }

  /* ── move tool: draw around something (or tap it), then drag it or pull its corner ── */
  selDown(p) {
    const s = this.sel; if (s) { const b = this.selBox(), near = 26 / this.px(); if (Math.hypot(p[0] - b.x - b.w, p[1] - b.y - b.h) < near) { s.grab = { size: 1, d: Math.max(8, Math.hypot(p[0] - b.cx, p[1] - b.cy)), z: s.t[2] }; return; } if (p[0] > b.x - 8 && p[0] < b.x + b.w + 8 && p[1] > b.y - 8 && p[1] < b.y + b.h + 8) { s.grab = { x: p[0] - s.t[0], y: p[1] - s.t[1] }; return; } this.dropSel(true); } this.lasso = [p.map(r1)];
  }
  selMove(p) {
    if (this.lasso) { const l = this.lasso[this.lasso.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) < 5) return; this.lasso.push([r1(clamp(p[0], -5, W + 5)), r1(clamp(p[1], -5, H + 5))]); this.lx.clearRect(0, 0, W, H); this.dash(this.lasso, false); return; }
    const s = this.sel, g = s.grab; if (g.size) { const b = P.boxOf(s.p); s.t[2] = clamp(g.z * Math.hypot(p[0] - b.cx - s.t[0], p[1] - b.cy - s.t[1]) / g.d, 0.15, 6); } else { s.t[0] = p[0] - g.x; s.t[1] = p[1] - g.y; } this.drawSel();
  }
  selUp() { if (this.sel) { this.sel.grab = null; return; } let p = this.lasso; this.lasso = null; this.wipe(); const b = P.boxOf(p); if (b.w < 14 && b.h < 14) p = this.around(p[0]); if (p && p.length > 140) { const k = p.length / 140; p = Array.from({ length: 140 }, (_, i) => p[Math.floor(i * k)]); } if (p && p.length > 2 && this.pickUp(p)) return; this.say('Draw a loop around something to move it'); }
  /* the smallest thing under a tap */
  around(q) {
    let best = null; for (let i = this.steps.length - 1; i >= 0; i--) { const s = this.steps[i]; if (s.n === 'clear') break; if (!s.p.length || ['fill', 'cut', 'erase', 'board'].includes(s.n)) continue; const b = P.boxOf(s.p), m = s.n === 'sticker' ? P.stickerSize(s.w) * 0.62 : s.w * (s.n === 'spray' ? 1.9 : 0.8) + 4; if (q[0] < b.x - m || q[0] > b.x + b.w + m || q[1] < b.y - m || q[1] > b.y + b.h + m) continue; const area = (b.w + m * 2) * (b.h + m * 2); if (!best || area < best.area) best = { area, r: [[b.x - m, b.y - m], [b.x + b.w + m, b.y - m], [b.x + b.w + m, b.y + b.h + m], [b.x - m, b.y + b.h + m]].map((v) => v.map(r1)) }; } return best && best.r;
  }
  pickUp(p) {
    const base = this.ink.snapshot(), piece = P.lift(this.ink, p), t = P.mk(80, 60), x = t.getContext('2d', { willReadFrequently: true }); x.drawImage(piece, 0, 0, 80, 60); const d = x.getImageData(0, 0, 80, 60).data; let any = false; for (let i = 3; i < d.length; i += 4) if (d[i] > 3) { any = true; break; }
    if (!any) { this.ink.copyFrom(base); return false; } this.sel = { p, base, piece, t: [0, 0, 1], grab: null, k2: 0 }; this.selBar.classList.remove('hidden'); this.drawSel(); return true;
  }
  selBox() { const s = this.sel, b = P.boxOf(s.p), w = b.w * s.t[2], h = b.h * s.t[2], cx = b.cx + s.t[0], cy = b.cy + s.t[1]; return { x: cx - w / 2, y: cy - h / 2, w, h, cx, cy }; }
  dash(p, close) { const x = this.lx, u = 1 / this.px(); x.save(); x.beginPath(); p.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]))); if (close) x.closePath(); x.lineWidth = 3 * u; x.strokeStyle = 'rgba(255,255,255,.85)'; x.stroke(); x.setLineDash([7 * u, 5 * u]); x.lineWidth = 1.6 * u; x.strokeStyle = '#D66A48'; x.stroke(); x.restore(); }
  drawSel() { const s = this.sel, x = this.lx, b = this.selBox(), u = 1 / this.px(); this.lx.clearRect(0, 0, W, H); P.drop(x, s.piece, s.p, s.t); this.dash([[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]], true); x.save(); x.fillStyle = '#fff'; x.strokeStyle = '#D66A48'; x.lineWidth = 2.5 * u; x.beginPath(); x.arc(b.x + b.w, b.y + b.h, 9 * u, 0, 7); x.fill(); x.stroke(); x.restore(); }
  dropSel(keep) {
    if (this.lasso) { this.lasso = null; this.wipe(); } const s = this.sel; if (!s) return; this.sel = null; this.selBar.classList.add('hidden'); this.wipe(); this.ink.copyFrom(s.base);
    if (keep && this.can() && (s.k2 || s.t[0] || s.t[1] || s.t[2] !== 1)) { const st = { id: this.id(), n: 'cut', c: P.INK, w: 1, o: 1, p: s.p, t: [r1(s.t[0]), r1(s.t[1]), Math.round(s.t[2] * 1000) / 1000] }; if (s.k2) st.k2 = 1; this.commit(st); }
  }
  selAct(k) { const s = this.sel; if (!s) return; if (k === 'del') { s.t = [0, 0, 0]; s.k2 = 0; return this.dropSel(true); } if (k === 'ok') return this.dropSel(true); const b = this.selBox(), p = s.p, t = s.t.slice(); if (s.k2 || t[0] || t[1] || t[2] !== 1) this.dropSel(true); else { this.sel = null; this.wipe(); this.ink.copyFrom(s.base); } this.sel = { p, base: this.ink.snapshot(), piece: s.piece, t: [t[0] + (b.x + b.w + 34 < W ? 34 : -34), t[1] + (b.y + b.h + 34 < H ? 34 : -34), t[2]], grab: null, k2: 1 }; this.sel.p = p; this.selBar.classList.remove('hidden'); this.lifted(); this.drawSel(); }
  /* a copy of something already moved has to be lifted from where it lies now */
  lifted() { const s = this.sel, last = this.steps[this.steps.length - 1]; if (!last || last.n !== 'cut' || last.p !== s.p) return; const b = P.boxOf(s.p), t = last.t, q = s.p.map((v) => [r1((v[0] - b.cx) * t[2] + b.cx + t[0]), r1((v[1] - b.cy) * t[2] + b.cy + t[1])]); s.p = q; s.piece = P.lift(this.ink, q, true); s.t = [s.t[0] - t[0], s.t[1] - t[1], 1]; }

  /* ── zoom: only for you, nobody else's view moves ── */
  span() { const [a, b] = Array.from(this.fingers.values()); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) }; }
  zoomAt(z, x, y) { const v = this.view, n = clamp(z, 1, 6), k = n / v.z; this.setZoom(n, x - (x - v.x) * k, y - (y - v.y) * k); }
  setZoom(z, x, y) { if (z < 1.03) { z = 1; x = y = 0; } const w = this.stage.clientWidth, h = this.stage.clientHeight; this.view = { z, x: clamp(x, w - w * z, 0), y: clamp(y, h - h * z, 0) }; this.padEl.style.transform = z === 1 ? '' : `translate(${this.view.x}px,${this.view.y}px) scale(${z})`; this.zoomEl.classList.toggle('hidden', z === 1); this.zoomEl.textContent = Math.round(z * 100) + '% ✕'; this.zoomEl.setAttribute('aria-label', 'Zoomed to ' + Math.round(z * 100) + ' percent. Tap to see the whole board'); if (this.sel) this.drawSel(); }
  /* the size of your brush, shown around the cursor or in the middle while you slide */
  brushPx(t) { const k = t.kind === 'erase' ? 1 : t.kind === 'spray' ? 3.6 : t.kind === 'sticker' ? 0 : 1; return Math.max(3, (k ? t.size * k : P.stickerSize(t.size)) * this.px()); }
  hover(e) { const t = this.tool(); if (e.pointerType === 'touch' || !this.can() || ['fill', 'move', 'pick'].includes(t.kind)) { this.ring.classList.add('hidden'); return; } const b = this.stage.getBoundingClientRect(); this.placeRing(e.clientX - b.left, e.clientY - b.top, t); }
  placeRing(x, y, t) { const d = this.brushPx(t); this.ring.style.cssText = `width:${d}px;height:${d}px;transform:translate(${x - d / 2}px,${y - d / 2}px)`; this.ring.classList.remove('hidden'); }
  peekSize() { this.placeRing(this.stage.clientWidth / 2, this.stage.clientHeight / 2, this.tool()); this.ring.classList.add('peek'); clearTimeout(this.peekT); this.peekT = setTimeout(() => { this.ring.classList.remove('peek'); this.ring.classList.add('hidden'); }, 700); }
}
const s0 = (el, id) => el.setPointerCapture(id);
window.PictBoard = Board;
})();
