/* Living Portrait: touch and capture. One finger plays with the portrait, another taps the button
   (Space on a computer), and that exact moment becomes the picture. A video records everything you do. */
import { h, icon } from './panels.js';
import { coarse } from './looks.js';

const MOST = 12, LONGEST = 60;

export function buildCapture(app, { $, S, res, formatOf, shareable }) {
  const bar = $('capbar'), shutter = $('shutter'), note = $('capNote'), last = $('capLast'), D = $('shot');
  let mode = 'picture', rec = null, wires = null, ready = false, live = null, turn = 0, shots = [], chosen = null, owed = false, pressedAt = 0;

  /* ── the bar ── */
  const clock = (s) => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  function tell() {
    const film = mode === 'video'; bar.classList.toggle('film', film); bar.classList.toggle('rolling', !!live);
    shutter.disabled = film && !ready && !live; shutter.setAttribute('aria-label', !film ? 'Take the picture' : live ? 'Stop recording' : 'Start recording');
    $('capKinds').querySelectorAll('button').forEach((b) => { b.setAttribute('aria-pressed', String(b.dataset.kind === mode)); b.disabled = !!live; b.classList.toggle('is-hidden', b.dataset.kind === 'video' && !app.out.canRecord()); });
    $('capDone').disabled = !!live; last.classList.toggle('is-hidden', !shots.length); last.disabled = !!live;
    note.textContent = live ? clock(live.secs) + (coarse ? '  Play with the portrait. Tap to stop.' : '  Play with the portrait. Press Space to stop.')
      : film ? (ready ? (coarse ? 'Tap the button to start, then play with the portrait' : 'Press Space to start, then play with the portrait') : 'Getting ready…')
        : coarse ? 'Play with one finger, tap with another' : 'Move the mouse over the portrait, press Space to take it';
  }
  function setMode(m) { if (live) return; mode = m; drop(); tell(); if (m === 'video') load(); }
  [['picture', 'Picture'], ['video', 'Video']].forEach(([k, n]) => $('capKinds').append(h('button', { type: 'button', 'data-kind': k, onclick: () => setMode(k) }, n)));

  app.startCapture = (kind) => {
    if (!app.field.frame || app.working) return app.toast('Wait for the portrait to finish drawing.');
    app.capturing = true; document.body.classList.add('capturing'); app.openPanel(null); app.hideHint(); $('toast').classList.remove('show'); app.unzoom(); bar.classList.remove('is-hidden'); setMode(kind === 'video' && app.out.canRecord() ? 'video' : 'picture'); shutter.focus({ preventScroll: true }); app.kick();
  };
  /* leaving = the portrait itself is being closed */
  app.endCapture = (leaving) => {
    if (leaving) { shots.forEach(forget); shots = []; chosen = null; if (D.open) D.close(); }
    if (!app.capturing) return; owed = false; if (live) { app.hooks.delete(live.hook); if (live.kept) live.kept.end(); app.pace = 0; live = null; app.onhide = null; app.working = false; } drop();
    app.capturing = false; document.body.classList.remove('capturing'); bar.classList.add('is-hidden'); app.letGo();
    if (!leaving) { app.queue(); const n = shots.filter((s) => !s.saved).length; if (n) app.toast(n === 1 ? 'One capture isn’t saved yet.' : n + ' captures aren’t saved yet.', { label: 'See ' + (n === 1 ? 'it' : 'them'), fn: () => review(shots.filter((s) => !s.saved).pop()) }); $('saveBtn').focus({ preventScroll: true }); }
  };
  $('capDone').onclick = () => app.endCapture(); last.onclick = () => review(shots[shots.length - 1]);

  /* ── the button: it answers the moment it is pressed, because a second finger never makes a "click" ── */
  function press() {
    const now = performance.now(); if (now - pressedAt < 260 || shutter.disabled || D.open) return; pressedAt = now;
    if (mode === 'picture') snap(); else if (live) stop(); else roll();
  }
  shutter.addEventListener('pointerdown', (e) => { if (e.button > 0) return; e.preventDefault(); press(); });
  shutter.addEventListener('click', (e) => { if (e.detail === 0) press(); });
  bar.addEventListener('contextmenu', (e) => e.preventDefault());
  const space = (e) => {
    if (!app.capturing || D.open || $('ours').open || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape' && e.type === 'keydown') { e.preventDefault(); if (live) stop(); else app.endCapture(); return; }
    if (e.key !== ' ' && !(e.key === 'Enter' && e.target === shutter)) return; if (e.target.closest && e.target.closest('button') && e.target !== shutter) return;
    e.preventDefault(); if (e.type === 'keydown' && !e.repeat) press();
  };
  document.addEventListener('keydown', space); document.addEventListener('keyup', space);

  const roomFor = () => { if (shots.length < MOST) return true; const old = shots.findIndex((s) => s.saved); if (old >= 0) { forget(shots.splice(old, 1)[0]); return true; } app.toast('That’s ' + MOST + ' captures. Save or delete some first.', { label: 'See them', fn: () => review(shots[shots.length - 1]) }); return false; };
  function forget(s) { if (s.url) URL.revokeObjectURL(s.url); s.url = null; s.blobs = null; }
  function add(s) { shots.push(s); chosen = s; last.innerHTML = icon(s.kind === 'video' ? 'play' : 'photos'); last.setAttribute('aria-label', 'See your captures, ' + shots.length); if (app.touching()) owed = true; else setTimeout(() => { if (app.capturing && !app.touching() && !D.open) review(s); else owed = true; }, 320); tell(); }
  app.onlift = () => { if (owed && app.capturing && !live && !app.touching()) { owed = false; setTimeout(() => { if (app.capturing && !D.open && chosen) review(chosen); }, 180); } };

  /* ── a picture: everything on the portrait is copied at once, and drawn large later ── */
  function snap() {
    if (!roomFor()) return; const look = res(), s = { kind: 'picture', look, f: app.out.freeze(app.field, look), format: S.format, blobs: {}, saved: false };
    const st = $('stage'); st.classList.remove('flash'); void st.offsetWidth; st.classList.add('flash'); if (navigator.vibrate) try { navigator.vibrate(15); } catch (e) { /* not allowed here */ } add(s);
  }

  /* ── a video: the encoder is woken before the button can be pressed, so no moment is lost ── */
  function drop() { turn++; ready = false; if (rec) { rec.close(); rec = null; } if (wires) { wires.undo(); wires = null; } }
  async function load() {
    const my = ++turn; try {
      const w = await app.soundFor(); if (my !== turn) return w.undo(); wires = w; const film = await app.out.Film.make(app.field, { format: formatOf('video'), long: coarse ? 1280 : 1920, fps: coarse ? 30 : 60, live: true, track: w.track }); if (my !== turn) { if (film) film.close(); return; } if (film) { rec = film; ready = true; return tell(); }
      const r = new app.out.Recorder(app.field, res(), formatOf('video'), coarse ? 1280 : 1920, w.track, coarse ? 6e6 : 9e6); rec = r; await r.warm(res()); if (my !== turn) return; ready = true;
    } catch (e) { if (my !== turn) return; drop(); app.toast('Recording isn’t available right now. Try again.'); mode = 'picture'; if (window.console) console.error(e); } tell();
  }
  function roll() {
    if (!roomFor() || !rec) return; const my = { secs: 0, from: 0, drawn: 0, shown: -1, hook: null, count: 0, gap: 0, kept: rec.room ? app.remember() : null }; my.hook = (t, L) => {
      if (!my.from) my.from = t; if (my.kept) my.kept.mark(t); my.secs = (t - my.from) / 1000; if (t - my.drawn >= (coarse ? 24 : 12)) { if (my.drawn) my.gap = Math.max(my.gap, t - my.drawn); my.drawn = t; my.count++; try { if (!rec.room) rec.draw(L); else if (rec.behind < 5) rec.draw(L, my.secs * 1e6); } catch (e) { return stop(); } } const s = Math.floor(my.secs); if (s !== my.shown) { my.shown = s; tell(); } if (my.secs >= LONGEST) stop();
    };
    live = my; app.working = true; app.pace = coarse ? 28 : 0;   /* no more pictures on the screen than in the video, so a phone keeps up */ app.onhide = () => stop(); if (rec.room) rec.listen(); else rec.start(); app.hooks.add(my.hook); app.kick(); tell();
  }
  /* this device couldn't keep up: the same touches are played again, picture by picture, with the sound that was recorded */
  async function smooth(my, r, fps, here) {
    app.busy('Making it smooth…'); const film = await app.out.Film.make(app.field, { format: formatOf('video'), long: coarse ? 1280 : 1920, fps }); if (!film) return null; const t0 = performance.now();
    try {
      await app.play(my.secs, fps, async (L, i, n) => {
        if (!here()) throw new Error('closed'); film.draw(L, i * 1e6 / fps); if (film.behind > 4) await film.room(); const k = (i + 1) / n; if (!(i % 6)) app.busy('Making it smooth… ' + Math.round(k * 100) + '%');
        if (i === 30 && (performance.now() - t0) / k > 100000) throw new Error('too slow');
      }, null, my.kept); film.audio = r.audio; film.snds = r.snds; film.ac = r.ac; return await film.stop(my.secs * 1e6);
    } catch (e) { film.close(); if (window.console) console.warn(e); return null; }   // the first recording is still there
  }
  async function stop() {
    const my = live, r = rec; if (!my || my.ending) return; my.ending = true; if (my.secs < 0.7 && !document.hidden) await new Promise((q) => setTimeout(q, 700 - my.secs * 1000)); if (live !== my) return;
    app.hooks.delete(my.hook); if (my.kept) my.kept.end(); app.pace = 0; app.onhide = null; live = null; rec = null; ready = false; tell(); app.busy('Finishing the video…'); const at = ++turn;
    try { let d = await r.stop(my.secs * 1e6); if (at !== turn) return; const fps = coarse || app.video ? 30 : 60; if (my.kept && my.kept.can && (my.count < my.secs * fps * 0.8 || my.gap > 150)) d = await smooth(my, r, fps, () => at === turn) || d; if (at !== turn) return; if (!d.blob.size) throw new Error('empty'); add({ kind: 'video', blob: d.blob, ext: d.ext, url: URL.createObjectURL(d.blob), saved: false }); }
    catch (e) { if (at === turn) app.toast('That video couldn’t be kept. Try once more.'); if (window.console) console.error(e); }
    finally { app.working = false; app.busy(''); if (wires) { wires.undo(); wires = null; } if (app.capturing && at === turn && mode === 'video') load(); }
  }

  /* ── look at it, then save it ── */
  const view = $('shotView'), strip = $('shotStrip'), shapes = $('shotShapes'), foot = $('shotFoot'), said = $('shotNote'); let drawNo = 0;
  const shut = () => { if (D.close) D.close(); else D.removeAttribute('open'); }; $('shotClose').onclick = shut; D.addEventListener('click', (e) => { if (e.target === D) shut(); });
  D.addEventListener('close', () => { drawNo++; view.textContent = ''; if (app.capturing) shutter.focus({ preventScroll: true }); app.kick(); });
  const still = (s, long) => app.out.drawStill(s.f, s.look, { format: s.format, long, what: 'effect', title: S.title, line: S.line });
  const png = (s) => s.blobs[s.format] || (s.blobs[s.format] = still(s, S.long).then((c) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('blob'))), 'image/png'))).catch((e) => { if (s.blobs) delete s.blobs[s.format]; throw e; }));
  function review(s) { if (!s) return; owed = false; chosen = s; app.letGo(); if (!D.open) { if (D.showModal) D.showModal(); else D.setAttribute('open', ''); } paint(); }
  async function paint() {
    const s = chosen, my = ++drawNo; if (!s) return shut(); const film = s.kind === 'video', word = film ? 'video' : 'picture'; $('shotTitle').textContent = film ? 'Your video' : 'Your picture'; said.textContent = '';
    strip.textContent = ''; strip.classList.toggle('is-hidden', shots.length < 2); if (shots.length > 1) shots.forEach((q, i) => strip.append(h('button', { type: 'button', class: 'chip', 'aria-pressed': String(q === s), onclick: () => { chosen = q; paint(); } }, (q.kind === 'video' ? 'Video ' : 'Picture ') + (i + 1))));
    shapes.textContent = ''; shapes.classList.toggle('is-hidden', film); if (!film) Object.entries(app.out.FORMATS).filter(([k, F]) => !F.text || s.format === k || S.title || S.line).forEach(([k, F]) => shapes.append(h('button', { type: 'button', class: 'chip', 'aria-pressed': String(s.format === k), onclick: () => { s.format = k; s.saved = false; paint(); } }, F.name)));
    const btn = (t, fn, cls) => h('button', { type: 'button', class: 'pill' + (cls ? ' ' + cls : ''), onclick: fn }, t), own = app.item && app.item.kind !== 'camera'; foot.textContent = '';
    foot.append(...(shareable ? [btn('Share ' + word, () => keep(s, true), 'primary'), btn('Download', () => keep(s, false))] : [btn('Download ' + word, () => keep(s, false), 'primary')]), ...(!film && own ? [btn('Keep for both of us', () => both(s))] : []), btn('Delete', () => { const i = shots.indexOf(s); shots.splice(i, 1); forget(s); chosen = shots[Math.min(i, shots.length - 1)] || null; tell(); paint(); }, 'danger'));
    if (film) { const v = h('video', { controls: true, loop: true, playsinline: true, 'aria-label': 'Your video' }); v.muted = true; v.src = s.url; view.textContent = ''; view.append(v); v.play().catch(() => {}); return; }
    try { const c = await still(s, 1100); if (my !== drawNo) return; c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Your picture'); view.textContent = ''; view.append(c); } catch (e) { if (my === drawNo) said.textContent = 'This picture couldn’t be drawn. Try again.'; if (window.console) console.error(e); }
  }
  async function act(msg, fn) { const b = Array.from(foot.children); b.forEach((x) => { x.disabled = true; }); said.textContent = msg; await new Promise((r) => setTimeout(r, 30)); try { said.textContent = await fn(); } catch (e) { said.textContent = e && e.friendly ? e.message : 'That didn’t work. Try again.'; if (window.console) console.error(e); } finally { b.forEach((x) => { x.disabled = false; }); } }
  const keep = (s, share) => act('Getting it ready…', async () => {
    const blob = s.blob || await png(s); if (share && navigator.userActivation && !navigator.userActivation.isActive) return 'It’s ready. Tap Share once more.';
    const r = await app.out.deliver(blob, 'living-portrait.' + (s.ext || 'png'), share); if (r === 'saved' || r === 'shared') s.saved = true; return r === 'saved' ? 'Saved to your downloads.' : r === 'shared' ? 'Shared.' : '';
  });
  const both = (s) => act('Keeping it for both of us…', async () => { const why = await app.lib.signIn(); if (why) throw Object.assign(new Error(why), { friendly: true }); const c = await still(s, 1920), b = await new Promise((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error('blob'))), 'image/png')); await app.lib.keepForUs(b, S.title.trim() || 'Living Portrait'); s.saved = true; return 'Kept with our Photobooth pictures.'; });
}
