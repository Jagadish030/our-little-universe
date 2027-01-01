/* Living Portrait: the control panel, cropping, saving and choosing from our photos. */
import { clamp } from './base.js';
import { STYLES, SCRIPTS } from './styles.js';
import { MOTIONS, TOUCHES } from './effects.js';
import { DEFAULTS, DUOS, INKS, INKS_P, BGS, BGS_P, daysInOrder, coarse, lookPatch, byHand as setByHand } from './looks.js';
import { buildCapture } from './capture.js';

const P = {
  undo: 'M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3', redo: 'm15 14 5-5-5-5M20 9H10a6 6 0 0 0 0 12h3', compare: 'M12 3v18M5 6h5v12H5zM14 6h5v12h-5', zoom: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4M11 8v6M8 11h6',
  photos: 'M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15.5 9.500h.01', plus: 'M12 5v14M5 12h14', play: 'M8 5l11 7-11 7z', pause: 'M8 5v14M16 5v14', mute: 'M4 9v6h4l5 4V5L8 9zM17 9l4 6M21 9l-4 6', sound: 'M4 9v6h4l5 4V5L8 9zM16.5 8.5a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12',
  looks: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z', style: 'M5 19 11 5h2l6 14M7.5 14h9', motion: 'M3 8c3-3 6 3 9 0s6 3 9 0M3 15c3-3 6 3 9 0s6 3 9 0', touch: 'M9 12V5a1.5 1.5 0 0 1 3 0v6M12 10a1.5 1.5 0 0 1 3 0v1a1.5 1.5 0 0 1 3 0v4a6 6 0 0 1-6 6c-3 0-4-2-7-7a1.5 1.5 0 0 1 2.500-1.500L9 14',
  light: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2', colour: 'M12 3s6.500 6.800 6.500 11.200a6.500 6.500 0 0 1-13 0C5.500 9.800 12 3 12 3z', photo: 'M6 2v16h16M2 6h16v16', together: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20a6.500 6.500 0 0 1 13 0M16 4.500a3.500 3.500 0 0 1 0 6.500M18 14.500a6.500 6.500 0 0 1 3.500 5.500'
};
export const icon = (n) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n]}"/></svg>`;
const TABS = [['looks', 'Looks'], ['style', 'Style'], ['motion', 'Motion'], ['touch', 'Touch'], ['light', 'Light'], ['colour', 'Colour'], ['photo', 'Photo'], ['together', 'Together']];

export function h(tag, props, ...kids) {
  const e = document.createElement(tag); for (const k in props || {}) { const v = props[k]; if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'list' && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  kids.flat().forEach((c) => { if (c != null && c !== false) e.append(c); }); return e;
}

export function buildPanels(app, { $, stage, LOOKS, DAYS }) {
  let open = null, live = [], job = 0, fresh = false; const body = $('panelBody');
  app.cropping = null;

  /* ── building blocks: each one knows how to show the current setting ── */
  const sync = (fn) => { live.push(fn); fn(); };
  const slider = (label, key, min, max, step) => { const i = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), oninput: () => app.change({ [key]: parseFloat(i.value) }, true) }); sync(() => { i.value = String(app.look[key]); }); return h('label', { class: 'field' }, h('span', { class: 'lbl' }, label), i); };
  const toggle = (label, key) => { const b = h('button', { type: 'button', class: 'sw', role: 'switch', onclick: () => app.change({ [key]: !app.look[key] }) }, label, h('i')); sync(() => b.setAttribute('aria-checked', String(!!app.look[key]))); return b; };
  const chips = (map, key, label, after) => h('div', { class: 'chips', role: 'group', 'aria-label': label }, Object.keys(map).map((k) => { const b = h('button', { type: 'button', class: 'chip', onclick: () => { app.change({ [key]: k }); if (after) after(k); } }, typeof map[k] === 'string' ? map[k] : map[k].name); sync(() => b.setAttribute('aria-pressed', String(app.look[key] === k))); return b; }));
  const text = (label, key, max, hintText, long) => { const i = h(long ? 'textarea' : 'input', { class: 'txt', maxlength: String(max), placeholder: hintText || '', autocomplete: 'off', oninput: () => app.change({ [key]: i.value.trim() || !(key in DEFAULTS) ? i.value : DEFAULTS[key] }, true) }); i.value = app.look[key]; live.push(() => { if (document.activeElement !== i) i.value = app.look[key]; }); return h('label', { class: 'field' }, h('span', { class: 'lbl' }, label), i); };
  const swatches = (label, list, key) => {
    const set = h('div', { class: 'dots', role: 'group', 'aria-label': label }, list.map(([n, c]) => { const b = h('button', { type: 'button', class: 'dot', 'aria-label': n, title: n, style: '--c:' + c, onclick: () => app.change({ [key]: c }) }); sync(() => b.setAttribute('aria-pressed', String(app.look[key].toLowerCase() === c))); return b; }));
    const c = h('input', { type: 'color', 'aria-label': label + ': any colour', oninput: () => app.change({ [key]: c.value }, true) }); sync(() => { c.value = app.look[key]; }); set.append(h('span', { class: 'pick' }, 'Any colour', c)); return h('div', { class: 'field' }, h('span', { class: 'lbl' }, label), set);
  };
  const when = (test, ...kids) => { const d = h('div', null, kids); sync(() => d.classList.toggle('is-hidden', !test())); return d; };
  const group = (t) => h('h3', { class: 'group' }, t), note = (t) => h('p', { class: 'note' }, t);
  const button = (t, fn, cls) => h('button', { type: 'button', class: 'pill' + (cls ? ' ' + cls : ''), onclick: fn }, t);

  /* cards with a small drawing of this very photo */
  let pending = [];
  const card = (name, patch, on, go) => { const c = h('canvas', { width: 168, height: 210, 'aria-hidden': 'true' }), b = h('button', { type: 'button', class: 'card', onclick: go }, c, name); sync(() => b.setAttribute('aria-pressed', String(on()))); pending.push([c, patch]); return b; };
  async function drawCards() { const my = ++job, list = pending; for (const [c, p] of list) { await new Promise((r) => setTimeout(r, 12)); if (my !== job || !c.isConnected) return; try { await app.preview(c, p); } catch (e) { /* the name still says what it is */ } } }
  app.refreshPreviews = () => { if (open && pending.length) drawCards(); };

  /* type anything and the portrait is drawn with it, straight away */
  function ownText() {
    const now = () => (app.look.charset === 'words' || app.look.charset === 'custom' ? app.look.charset : null);
    const i = h('input', { class: 'txt', maxlength: '200', placeholder: 'A name, words, numbers or emoji', autocomplete: 'off', oninput: () => { const was = now(), k = was || 'words'; if (!was && !i.value.trim()) return; app.change({ charset: k, [k]: i.value.trim() ? i.value : DEFAULTS[k] }, true); if (!was) app.refresh(); } });
    sync(() => { if (document.activeElement !== i) i.value = now() ? app.look[now()] : ''; });
    const order = h('div', { class: 'chips', role: 'group', 'aria-label': 'How your text is used' }, [['In order', 'words'], ['Mixed up', 'custom']].map(([n, k]) => { const b = h('button', { type: 'button', class: 'chip', onclick: () => app.change({ charset: k, [k]: i.value.trim() ? i.value : app.look[k] }) }, n); sync(() => b.setAttribute('aria-pressed', String(app.look.charset === k))); return b; }));
    return h('div', { class: 'own' }, h('label', { class: 'field' }, h('span', { class: 'lbl' }, 'Type anything to draw the portrait with it'), i), when(() => !!now(), order));
  }

  const pages = {
    looks() {
      const mine = setByHand(app.look).length > 0; if (!mine) fresh = false;
      const ways = mine && h('div', { class: 'field' }, h('span', { class: 'lbl' }, fresh ? 'A look brings its own style and replaces yours' : 'A look changes the colours and keeps your style'), h('div', { class: 'chips', role: 'group', 'aria-label': 'What a look changes' }, [['Keep my style', false], ['Use the look’s style', true]].map(([n, v]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(fresh === v), onclick: () => { fresh = v; const at = body.scrollTop; show('looks'); body.scrollTop = at; } }, n))));
      const mkCard = (set) => (id) => card(set[id].name, { ...lookPatch(id, app.look, fresh), motion: 'none' }, () => app.look.look === id, () => { app.useLook(id, fresh); if (fresh) { fresh = false; show('looks'); } }); return [ways, h('div', { class: 'cards' }, Object.keys(LOOKS).map(mkCard(LOOKS))), group('Special days'), h('div', { class: 'cards' }, daysInOrder().map(mkCard(DAYS)))];
    },
    style() {
      const OWN = ['words', 'custom', 'letter', 'script'], pickStyle = (id) => { app.change({ charset: id }); if (OWN.includes(id)) body.scrollTop = 0; };
      return [when(() => app.look.duo === 'two', note('“Two of us” draws each person with a name, so the style is set in Together.')), when(() => app.look.duo !== 'two', ownText()),
        when(() => app.look.charset === 'letter', text('Your letter or song', 'letter', 4000, 'Write it here', true), note('Use the zoom button on the portrait to read it.')), when(() => app.look.charset === 'script', chips(SCRIPTS, 'script', 'Language')),
        h('div', { class: 'cards' }, Object.keys(STYLES).map((id) => card(STYLES[id].name, { charset: id }, () => app.look.charset === id, () => pickStyle(id)))),
        slider('Number of characters', 'cols', 60, 240, 2), slider('Soft shading behind the characters', 'wash', 0, 0.7, 0.02)];
    },
    motion() {
      const songRow = h('div', { class: 'row' }); const song = () => { songRow.textContent = ''; const s = app.snd.songState(); songRow.append(button(s ? 'Change song' : 'Choose a song', () => { $('songFile').value = ''; $('songFile').click(); })); if (s) songRow.append(button(s.playing ? 'Pause song' : 'Play song', async () => { await app.snd.toggleSong(); app.refresh(); }), button('Stop song', () => { app.snd.stopSong(); app.refresh(); })); }; sync(song);
      return [chips(MOTIONS, 'motion', 'Motion'), when(() => app.look.motion === 'music', chips(app.video && !app.video.srcObject ? { song: 'A song', clip: 'This clip', mic: 'Microphone' } : { song: 'A song', mic: 'Microphone' }, 'source', 'Listen to'), when(() => app.look.source === 'song', songRow)),
        when(() => app.look.motion === 'voice', note('Blow gently or speak near your microphone. The sound is only listened to, never kept.')), when(() => app.look.motion === 'explode', note('Tap the portrait to break it from that spot.')), when(() => app.look.motion === 'depth', note(coarse ? 'Tilt your phone or drag a finger to look around.' : 'Move your cursor to look around.')),
        when(() => app.look.motion !== 'none', slider('Speed', 'speed', 0.3, 2.5, 0.05), slider('Strength', 'amount', 0.3, 1.8, 0.05), when(() => app.look.motion === 'petals', toggle('Confetti instead of petals', 'confetti')))];
    },
    touch() {
      return [chips(TOUCHES, 'touch', 'Touch effect'), when(() => app.look.touch === 'secret', text('Hidden message', 'secret', 60, 'I love you')), when(() => app.look.touch === 'paint', h('div', { class: 'row' }, button('Clear the paint', () => { app.field.clearPaint(); app.kick(); }))),
        when(() => app.look.touch !== 'off', slider('Size', 'reach', 0.06, 0.32, 0.01), when(() => !['torch', 'paint', 'secret'].includes(app.look.touch), slider('Strength', 'strength', 0.3, 2, 0.05)), when(() => ['repel', 'pull', 'swirl', 'scatter', 'dust'].includes(app.look.touch), slider('Bounce', 'bounce', 0, 1, 0.05)), toggle('Move on its own when nobody touches it', 'auto'))];
    },
    light() { return [slider('Contrast', 'contrast', 0.5, 1.8, 0.02), slider('Brightness', 'brightness', -0.3, 0.3, 0.01), slider('Sharpness', 'detail', 0, 2, 0.05), toggle('Remove the background', 'cutout'), toggle('Swap light and dark', 'invert'), when(() => !app.look.paper, slider('Glow', 'glow', 0, 2, 0.05)), slider('Old screen lines', 'scan', 0, 1, 0.05)]; },
    colour() {
      return [toggle('Original colours', 'colorful'), when(() => app.look.colorful, slider('Colour richness', 'richness', 0.4, 2, 0.05)), when(() => app.look.charset === 'emoji', note('Emoji keep their own colours.')), toggle('Paper mode (dark ink on light)', 'paper'),
        when(() => !app.look.colorful, when(() => !app.look.paper, swatches('Ink', INKS, 'ink')), when(() => app.look.paper, swatches('Ink', INKS_P, 'inkP')), toggle('Blend into a second colour', 'gradient'), when(() => app.look.gradient, swatches('Second colour', INKS, 'ink2'))),
        when(() => !app.look.paper, swatches('Background', BGS, 'bg')), when(() => app.look.paper, swatches('Background', BGS_P, 'bgP'))];
    },
    photo() { return app.cropping ? cropPage() : [h('div', { class: 'row' }, !(app.item && app.item.kind === 'camera') && button('Crop and rotate', startCrop, 'primary'), !app.video && button('Focus on the face', app.focusFace), app.item && app.item.edit && button('Use the whole photo', () => { app.setEdit(undefined); show('photo'); })), h('div', { class: 'row' }, button('Reset all settings', () => { const l = app.look; app.change({ ...DEFAULTS, words: l.words, letter: l.letter, custom: l.custom, secret: l.secret, nameA: l.nameA, nameB: l.nameB }); app.toast('Settings reset', { label: 'Undo', fn: app.undo }); }), app.item && app.item.kind !== 'camera' && button('Remove this portrait', () => app.remove(app.item.id), 'danger'))]; },
    together() {
      if (app.video) return [note('These modes use two photos. Open a photo first, then come back here.')];
      const pick = h('div', { class: 'mini' }); sync(() => { pick.textContent = ''; const now = app.partnerItem(); app.others().forEach((it, i) => { const b = app.thumb(it, 'thumb', i); b.setAttribute('aria-label', 'Use photo ' + (i + 1)); b.setAttribute('aria-current', String(it === now)); b.onclick = () => app.change({ partner: it.id }); pick.append(b); }); });
      const row = h('div', { class: 'row' }); sync(() => { row.textContent = ''; const s = app.snd.songState(); row.append(button(s ? 'Change song' : 'Add a song', () => { $('songFile').value = ''; $('songFile').click(); })); if (s) row.append(button(s.playing ? 'Pause song' : 'Play song', async () => { await app.snd.toggleSong(); app.refresh(); })); });
      const solo = !app.others().length, about = { none: 'Bring two photos into one portrait.', morph: 'One face slowly becomes the other.', two: 'Two people side by side, each made of a name.', thennow: 'Drag the line to move between an old photo and a new one.', slideshow: 'Your photos change into each other, one by one.' }, line = note(''); sync(() => { line.textContent = about[app.look.duo]; });
      return [chips(DUOS, 'duo', 'Together', () => show('together')), line, solo && h('div', null, note('Add one more photo to use these.'), h('div', { class: 'row' }, button('Choose a photo', app.choose), button('Pick from our photos', ours))), !solo && when(() => ['morph', 'two', 'thennow'].includes(app.look.duo), h('span', { class: 'lbl note' }, 'Second photo'), pick),
        when(() => app.look.duo === 'two', text('Name that draws the first person', 'nameA', 24, 'A name'), text('Name that draws the second person', 'nameB', 24, 'A name')), when(() => app.look.duo === 'slideshow', slider('Seconds for each photo', 'every', 2, 12, 0.5), row)];
    },
    save: savePage
  };
  function show(id) {
    if (id !== 'photo' && app.cropping) app.endCrop(); const same = open === id, at = body.scrollTop; open = id; live = []; pending = []; job++; body.textContent = ''; $('panel').classList.toggle('is-hidden', !id);
    $('tabs').querySelectorAll('button').forEach((b) => { const on = b.dataset.tab === id, T = $('tabs'); b.setAttribute('aria-expanded', String(on)); if (on) T.scrollLeft = b.offsetLeft - T.offsetLeft - (T.clientWidth - b.offsetWidth) / 2; }); app.panel = id; $('panel').classList.toggle('saving', id === 'save'); stage.classList.toggle('saving', id === 'save'); if (id !== 'save') dropSample(); if (!id) return; app.hideHint(); $('panelTitle').textContent = id === 'save' ? 'Save and share' : TABS.find((t) => t[0] === id)[1]; body.append(...pages[id]().filter(Boolean)); body.scrollTop = same ? at : 0; if (pending.length) drawCards();
  }
  app.openPanel = show; app.refresh = () => { live.forEach((f) => f()); };
  $('panelClose').onclick = () => { const id = open; show(null); const b = $('tabs').querySelector(`[data-tab="${id}"]`); (b || $('saveBtn')).focus({ preventScroll: true }); };
  TABS.forEach(([id, name]) => { const b = h('button', { type: 'button', 'data-tab': id, 'aria-controls': 'panel', 'aria-expanded': 'false', onclick: () => show(open === id ? null : id) }); b.innerHTML = icon(id); b.append(name); $('tabs').append(b); });
  $('saveBtn').onclick = () => show(open === 'save' ? null : 'save');
  $('songFile').onchange = async () => { const f = $('songFile').files[0]; if (!f) return; try { await app.snd.playSong(f); app.refresh(); } catch (e) { app.toast('That song couldn’t be played. Try an MP3.'); } };

  /* ── crop and rotate ── */
  let C = null; const cv = $('cropper');
  async function startCrop() { const it = app.item, my = it; let src; try { src = app.video ? app.video : await app.raw(it); } catch (e) { return app.toast('That photo couldn’t be opened.'); } if (app.item !== my) return; const e = it.edit || { x: 0, y: 0, w: 1, h: 1, rot: 0, flip: false }; C = { src, e: { ...e }, ratio: 0 }; app.cropping = C; stage.classList.add('cropping'); turn(); cv.classList.remove('is-hidden'); show('photo'); requestAnimationFrame(paintCrop); }
  function turn() { C.full = app.edited(C.src, { x: 0, y: 0, w: 1, h: 1, rot: C.e.rot, flip: C.e.flip }, 1200); }
  app.endCrop = () => { if (!C) return; C = null; app.cropping = null; stage.classList.remove('cropping'); cv.classList.add('is-hidden'); app.kick(); if (open === 'photo') show('photo'); };
  function box() { const w = stage.clientWidth, H = stage.clientHeight, s = Math.min((w - 44) / C.full.width, (H - 44) / C.full.height); return { s, w: C.full.width * s, h: C.full.height * s, x: (w - C.full.width * s) / 2, y: (H - C.full.height * s) / 2 }; }
  function paintCrop() {
    if (!C) return; const d = Math.min(3, window.devicePixelRatio || 1), w = stage.clientWidth, H = stage.clientHeight; cv.width = w * d; cv.height = H * d; const x = cv.getContext('2d'), b = box(), e = C.e; x.scale(d, d); x.imageSmoothingQuality = 'high'; x.drawImage(C.full, b.x, b.y, b.w, b.h); x.fillStyle = 'rgba(8,7,9,.68)'; const X = b.x + e.x * b.w, Y = b.y + e.y * b.h, W = e.w * b.w, K = e.h * b.h; x.beginPath(); x.rect(b.x, b.y, b.w, b.h); x.rect(X, Y, W, K); x.fill('evenodd');
    x.strokeStyle = '#f1ece6'; x.lineWidth = 1.5; x.strokeRect(X, Y, W, K); x.lineWidth = 4; x.lineCap = 'round'; [[X, Y, 1, 1], [X + W, Y, -1, 1], [X, Y + K, 1, -1], [X + W, Y + K, -1, -1]].forEach(([p, q, i, j]) => { x.beginPath(); x.moveTo(p + 20 * i, q); x.lineTo(p, q); x.lineTo(p, q + 20 * j); x.stroke(); });
  }
  app.onsize = () => { if (C) paintCrop(); };
  let grab = null;
  cv.addEventListener('pointerdown', (ev) => { if (!C) return; ev.stopPropagation(); try { cv.setPointerCapture(ev.pointerId); } catch (x) {} const r = cv.getBoundingClientRect(), b = box(), e = C.e, px = (ev.clientX - r.left - b.x) / b.w, py = (ev.clientY - r.top - b.y) / b.h; let best = 38, at = null; [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([i, j]) => { const d = Math.hypot((px - e.x - i * e.w) * b.w, (py - e.y - j * e.h) * b.h); if (d < best) { best = d; at = [i, j]; } }); if (!at && (px < e.x || py < e.y || px > e.x + e.w || py > e.y + e.h)) return; grab = { id: ev.pointerId, at, px, py, e: { ...e } }; });
  cv.addEventListener('pointermove', (ev) => {
    if (!C || !grab || ev.pointerId !== grab.id) return; ev.stopPropagation(); const r = cv.getBoundingClientRect(), b = box(), dx = (ev.clientX - r.left - b.x) / b.w - grab.px, dy = (ev.clientY - r.top - b.y) / b.h - grab.py, g = grab.e, e = C.e;
    if (!grab.at) { e.x = clamp(g.x + dx, 0, 1 - e.w); e.y = clamp(g.y + dy, 0, 1 - e.h); }
    else { const [i, j] = grab.at, fx = i ? g.x : g.x + g.w, fy = j ? g.y : g.y + g.h, mw = i ? 1 - fx : fx, mh = j ? 1 - fy : fy; let w = clamp(g.w + (i ? dx : -dx), 0.08, mw), k = clamp(g.h + (j ? dy : -dy), 0.08, mh); if (C.ratio) { const q = C.ratio * C.full.height / C.full.width; k = w / q; if (k > mh) { k = mh; w = k * q; } } e.w = w; e.h = k; e.x = i ? fx : fx - w; e.y = j ? fy : fy - k; }
    paintCrop();
  });
  ['pointerup', 'pointercancel'].forEach((k) => cv.addEventListener(k, (ev) => { ev.stopPropagation(); grab = null; }));
  function setRatio(r) { C.ratio = r; if (r) { const q = r * C.full.height / C.full.width, e = C.e, cx = e.x + e.w / 2, cy = e.y + e.h / 2; let w = Math.min(1, Math.max(e.w, e.h * q)), k = w / q; if (k > 1) { k = 1; w = q; } e.w = w; e.h = k; e.x = clamp(cx - w / 2, 0, 1 - w); e.y = clamp(cy - k / 2, 0, 1 - k); } show('photo'); paintCrop(); }
  function cropPage() {
    return [h('div', { class: 'chips', role: 'group', 'aria-label': 'Shape' }, [['Free', 0], ['Square', 1], ['4:5', 0.8], ['3:4', 0.75], ['9:16', 0.5625]].map(([n, r]) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(C.ratio === r), onclick: () => setRatio(r) }, n))),
      h('div', { class: 'row' }, button('Rotate', () => { const e = C.e; C.e = { x: 1 - e.y - e.h, y: e.x, w: e.h, h: e.w, rot: (e.rot + (e.flip ? 3 : 1)) % 4, flip: e.flip }; C.ratio = 0; turn(); show('photo'); paintCrop(); }), button('Flip', () => { C.e.flip = !C.e.flip; C.e.x = 1 - C.e.x - C.e.w; turn(); paintCrop(); })),
      h('div', { class: 'row' }, button('Cancel', app.endCrop), button('Use this crop', () => { const e = C.e, whole = e.w > 0.995 && e.h > 0.995 && !e.rot && !e.flip; app.endCrop(); app.setEdit(whole ? undefined : e); show('photo'); }, 'primary'))];
  }

  /* ── save and share: choose what, see it, change it, then one clear button ── */
  const S = { kind: 'picture', format: 'picture', long: 3840, secs: 8, how: '', what: 'effect', title: '', line: '', page: '', light: false };
  const shareable = coarse && !!navigator.canShare, clipOf = () => (app.video && !app.video.srcObject ? app.video : null);
  const KINDS = { picture: 'Picture', video: 'Video', gif: 'GIF', page: 'Web page', text: 'Text' }, GIF_SECS = 5;
  const shapeOf = () => (S.kind === 'picture' || !app.out.FORMATS[S.format].text ? S.format : 'picture'), long = () => (S.kind === 'video' ? (coarse ? 1280 : 1920) : S.kind === 'gif' ? 520 : S.long);
  function again(fn) { const a = document.activeElement, k = a && a.dataset ? a.dataset.k : null; fn(); show('save'); const b = k && body.querySelector(`[data-k="${k}"]`); if (b) b.focus({ preventScroll: true }); }
  const choice = (label, key, list) => h('div', { class: 'field' }, h('span', { class: 'lbl' }, label), h('div', { class: 'chips', role: 'group', 'aria-label': label }, list.map(([n, v]) => h('button', { type: 'button', class: 'chip', 'data-k': key + v, 'aria-pressed': String(S[key] === v), onclick: () => again(() => { S[key] = v; }) }, n))));
  const line = (label, key, ph) => { const i = h('input', { class: 'txt', maxlength: '60', placeholder: ph, autocomplete: 'off', oninput: () => { S[key] = i.value; if (key !== 'page') sample(350); } }); i.value = S[key]; return h('label', { class: 'field' }, h('span', { class: 'lbl' }, label), i); };
  function shapes() {
    const F = app.out.FORMATS, now = shapeOf(), W = app.field.W * 1.1 || 4, H = app.field.H + app.field.W * 0.1 || 5;
    return h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Shape'), h('div', { class: S.kind === 'picture' ? 'shapes' : 'shapes five', role: 'group', 'aria-label': 'Shape' }, Object.keys(F).filter((k) => S.kind === 'picture' || !F[k].text).map((k) => { const a = (F[k].w || W) / (F[k].h || H), o = h('i', { style: `width:${Math.round(26 * Math.min(1, a))}px;height:${Math.round(26 / (a > 1 ? a : 1))}px` }); return h('button', { type: 'button', class: 'shape', 'data-k': 'shape' + k, 'aria-pressed': String(now === k), onclick: () => again(() => { S.format = k; }) }, h('span', { class: 'fig' }, o), F[k].name); })));
  }
  /* the small sample beside the summary is drawn by the same code that writes the file */
  const pic = h('canvas', { class: 'sample', role: 'img', 'aria-label': 'What will be saved' }); let sampleT = 0, sampleNo = 0, sampleR = null;
  const sample = (wait) => { clearTimeout(sampleT); sampleT = setTimeout(drawSample, wait || 30); };
  const dropSample = () => { clearTimeout(sampleT); sampleNo++; if (sampleR) { sampleR.dispose(); sampleR = null; } };
  async function drawSample() {
    const my = ++sampleNo; if (open !== 'save' || app.working || !app.field.frame) return; const box = 280;
    try {
      let c; if (S.kind === 'text') { const L = app.asLetters(S.light, 64).split('\n'), wide = Math.max(...L.map((t) => t.length)), many = L.length; c = h('canvas', { width: 520, height: 640 }); const x = c.getContext('2d'); x.fillStyle = S.light ? '#fff' : '#111b21'; x.fillRect(0, 0, 520, 640); x.fillStyle = S.light ? '#111' : '#eee'; x.textBaseline = 'top'; let z = 20; x.font = z + 'px Consolas,Menlo,"Roboto Mono",monospace'; const w = Math.max(...L.slice(0, many).map((t) => x.measureText(t).width), wide); z = Math.min(z * 488 / w, 608 / many / 1.18); x.font = z + 'px Consolas,Menlo,"Roboto Mono",monospace'; const left = (520 - w * z / 20) / 2, top = (640 - many * z * 1.18) / 2; L.forEach((t, i) => x.fillText(t, left, top + i * z * 1.18)); }
      else { if (!sampleR) sampleR = app.out.renderer(); c = await app.out.drawStill(app.field, res(), { ...S, format: S.kind === 'page' ? 'picture' : shapeOf(), long: 640, what: S.kind === 'picture' ? S.what : 'effect' }, sampleR); }
      if (my !== sampleNo || open !== 'save') return; const k = box / Math.max(c.width / 0.8, c.height); pic.width = Math.round(c.width * k); pic.height = Math.round(c.height * k); const x = pic.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, pic.width, pic.height);
    } catch (e) { if (window.console) console.error(e); }
  }
  /* what the file will carry, in words */
  function facts() {
    const l = app.look, two = l.duo === 'two' && !app.video, dl = h('dl', { class: 'facts' }), row = (a, b) => dl.append(h('dt', null, a), h('dd', null, b)); row('Style', two ? 'Names' : STYLES[l.charset].name);
    if (S.kind !== 'text') { row('Touch', TOUCHES[l.touch]); row('Motion', MOTIONS[l.motion]); if (l.duo !== 'none' && !app.video) row('Together', DUOS[l.duo]); }
    let file = ''; if (['picture', 'video', 'gif'].includes(S.kind) && app.field.n) { const L = app.out.layout(app.field, shapeOf(), long()); file = L.w + ' × ' + L.h; }
    row('File', { picture: 'PNG, ' + file, video: 'Video, ' + file, gif: 'GIF, ' + file, page: 'One HTML file', text: 'Plain text' }[S.kind]); return dl;
  }
  /* by hand unless there is nothing to play with */
  const how = () => S.how || (app.out.lively(app.look) || (app.item && app.item.kind === 'camera') ? 'live' : 'auto'), byHand = () => (S.kind === 'picture' || S.kind === 'video') && how() === 'live';
  function about() {
    if (byHand()) return S.kind === 'picture' ? (coarse ? 'Play with the portrait with one finger and tap the button with another.' : 'Move the mouse over the portrait and press Space.') + ' The picture is that exact moment.' : (coarse ? 'Tap to start, then play with the portrait.' : 'Press Space to start, then play with the portrait.') + ' Everything you do is recorded, up to a minute.';
    const l = app.look, clip = !!app.video, plan = S.kind === 'text' ? app.out.textPlan({ ...l, duo: clip ? 'none' : l.duo }) : null, song = l.motion === 'music' || l.motion === 'voice';
    if (S.kind === 'picture') return ''; if (S.kind === 'text') return plan.swap ? 'These characters have different widths, so the text uses plain letters to keep the face in shape.' : 'Text can’t move, so it keeps the style only.';
    if (S.kind === 'page') return (clip ? 'A page holds this one moment of your clip. Choose Video to keep it moving. ' : 'Opens in any browser, even offline, and answers to touch like it does here. ') + (l.motion === 'music' && l.source === 'mic' ? 'Tap it once to turn on the microphone, and it moves to music nearby. ' : l.motion === 'music' ? 'The song stays here; the page moves to a steady beat. ' : l.motion === 'voice' ? 'Tap it once to turn on the microphone, then blow or speak. Nothing it hears is kept. ' : '') + 'It holds the drawn characters, not your photo.';
    return (S.kind === 'gif' ? GIF_SECS + ' seconds that repeat. ' : clipOf() ? 'The whole clip, with its sound. ' : '') + (l.touch !== 'off' ? 'The touch effect plays by itself.' : l.motion === 'none' && !clip && !['morph', 'slideshow', 'thennow'].includes(l.duo) ? 'Nothing moves yet. Pick something in Motion or Touch first.' : '') + (usesMic(l) ? (app.snd.micOn() ? ' First it listens to you, then it makes the ' + (S.kind === 'gif' ? 'GIF' : 'video') + '.' : ' The microphone is off, so it ' + (l.motion === 'voice' ? 'breathes by itself.' : 'moves to a steady beat.')) : song && !app.snd.songState() && !clip ? ' No song is playing, so it moves to a steady beat.' : '');
  }
  function savePage() {
    if (S.kind === 'video' && !app.out.canRecord()) S.kind = 'gif'; const K = S.kind, F = app.out.FORMATS, moving = app.out.lively(app.look), hand = byHand(), said = about(), own = app.item && app.item.kind !== 'camera'; if (K === 'video') app.out.Film.wake(app.field);
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'What to save' }, Object.keys(KINDS).filter((k) => k !== 'video' || app.out.canRecord()).map((k) => h('button', { type: 'button', 'data-k': 'kind' + k, 'aria-pressed': String(K === k), onclick: () => again(() => { S.kind = k; }) }, KINDS[k])));
    const top = h('div', { class: 'save-top' }, h('div', { class: 'sample-box' }, pic)), told = h('div', { class: 'told' }); top.append(told); sync(() => { told.textContent = ''; told.append(facts()); sample(); });
    const word = K === 'page' ? 'web page' : K === 'gif' ? 'GIF' : K, foot = h('div', { class: 'save-foot' }, hand ? button('Open capture', () => app.startCapture(K), 'primary') : K === 'text' ? [button('Copy text', () => copy(S.light), 'primary'), button('Download', () => make(false))] : shareable ? [button('Share ' + word, () => make(true), 'primary'), button('Download', () => make(false))] : button('Download ' + word, () => make(false), 'primary'));
    const ways = (K === 'picture' || K === 'video') && h('div', { class: 'chips ways2', role: 'group', 'aria-label': 'How to make it' }, [['Touch and capture', 'live'], ['Automatic', 'auto']].map(([n, v]) => h('button', { type: 'button', class: 'chip', 'data-k': 'how' + v, 'aria-pressed': String(how() === v), onclick: () => again(() => { S.how = v; }) }, n)));
    return [seg, ways, top, said && note(said),
      ['picture', 'video', 'gif'].includes(K) && shapes(), K === 'picture' && F[S.format].text && h('div', null, line('Big line', 'title', 'Two of us'), line('Small line', 'line', 'A date or a few words')),
      K === 'picture' && !hand && moving && choice('Show', 'what', [['With effect', 'effect'], ['As on screen', 'now'], ['Plain', 'plain']]), K === 'picture' && choice('Size', 'long', [['4K', 3840], ['HD', 1920]]),
      K === 'video' && !hand && !clipOf() && choice('Length', 'secs', [['5 seconds', 5], ['8 seconds', 8], ['15 seconds', 15]]), K === 'page' && line('Page name', 'page', 'Living Portrait'), K === 'text' && choice('Paste it into', 'light', [['A dark chat', false], ['A light chat', true]]),
      K === 'picture' && !hand && own && h('div', { class: 'both' }, button('Keep for both of us', both), note('Adds it, encrypted, to our Photobooth pictures.')), foot];
  }
  const res = () => { const l = app.look; return { ...l, ink: l.paper ? l.inkP : l.ink, bgHex: l.paper ? l.bgP : l.bg }; };
  const DONE = { saved: 'Saved to your downloads', shared: 'Shared' };
  async function run(msg, fn) { if (app.working) return; if (!app.field.frame) return app.toast('Wait for the portrait to finish drawing.'); app.working = true; app.busy(msg); await new Promise((r) => setTimeout(r, 40)); try { const r = await fn(); if (DONE[r]) app.toast(DONE[r]); } catch (e) { app.toast(e && e.friendly ? e.message : 'That didn’t work. Try again, or choose HD.'); if (window.console) console.error(e); } finally { app.working = false; app.busy(''); sample(200); if (app.redraw) { app.redraw = false; app.queue(); } } }
  /* phones only allow the share sheet straight after a tap, so a finished file waits for one */
  const hand = async (blob, name, share) => { if (share && navigator.userActivation && !navigator.userActivation.isActive) { app.toast('It’s ready.', { label: 'Share or save', fn: () => app.out.deliver(blob, name, true).then((r) => { if (DONE[r]) app.toast(DONE[r]); }) }); return ''; } return app.out.deliver(blob, name, share); };
  const make = (share) => ({ picture, video, gif, page, text: letters })[S.kind](share);
  const picture = (share) => run('Saving your picture…', async () => hand(await app.out.saveStill(app.field, res(), S), 'living-portrait.png', share));
  const page = (share) => run('Making the page…', async () => hand(await app.out.asPage(app.field, res(), { title: S.page, ...await app.pageFrames() }), 'living-portrait.html', share));
  const letters = () => run('Writing…', async () => app.out.deliver(new Blob(['\ufeff' + app.asLetters(S.light, 120)], { type: 'text/plain;charset=utf-8' }), 'living-portrait.txt'));
  const both = () => run('Keeping it for both of us…', async () => { const why = await app.lib.signIn(); if (why) throw Object.assign(new Error(why), { friendly: true }); const b = await app.out.saveStill(app.field, res(), { ...S, long: 1920 }); await app.lib.keepForUs(b, S.title.trim() || 'Living Portrait'); app.toast('Kept with our Photobooth pictures'); });
  function copy(onLight) { let t; try { t = app.asLetters(onLight, 64); } catch (e) { return app.toast('Wait for the portrait to finish drawing.'); } const old = () => { const a = h('textarea', { style: 'position:fixed;opacity:0' }); a.value = t; document.body.append(a); a.select(); const ok = document.execCommand('copy'); a.remove(); return ok; }; (navigator.clipboard ? navigator.clipboard.writeText(t).then(() => true, old) : Promise.resolve(old())).then((ok) => app.toast(ok ? 'Copied. Paste it anywhere that uses a typewriter font.' : 'Copying is blocked here. Use Download instead.')); }
  /* follows the live drawing for some seconds; stops cleanly if the page is hidden */
  const follow = (secs, label, each) => new Promise((ok, no) => { let start = 0; const end = (e) => { app.hooks.delete(hook); app.onhide = null; clearTimeout(guard); if (e) no(e); else ok(); }, guard = setTimeout(() => end(), (secs + 25) * 1000), hook = (t, L) => { if (!start) start = t; const q = (t - start) / 1000; try { each(t, L); } catch (e) { return end(e); } app.busy(label + ' ' + Math.max(0, Math.ceil(secs - q)) + 's'); if (q >= secs) end(); }; app.onhide = () => end(Object.assign(new Error('Recording stopped because the page was left.'), { friendly: true })); app.hooks.add(hook); app.kick(); });
  /* the sound that goes into a recording: the clip's own, or the song that is playing */
  app.soundFor = async () => {
    const v = clipOf(); let track = null, was = true; try { if (v) { was = v.muted; await app.snd.wireClip(v); app.snd.clipSpeaker(v, !was); v.muted = false; } if (v || app.snd.songState()) { await app.snd.wake(); track = app.snd.audioTrack(); } } catch (e) { track = null; }
    return { v, track, undo() { if (v && app.video === v) { v.muted = was; app.snd.clipSpeaker(v, true); v.play().catch(() => {}); } } };
  };
  buildCapture(app, { $, S, res, shareable, formatOf: () => (app.out.FORMATS[S.format].text ? 'picture' : S.format) });
  const usesMic = (l) => l.motion === 'voice' || (l.motion === 'music' && l.source === 'mic');
  /* blow or speak: the portrait listens first, for as long as the video will be, and the video is then made from what it heard */
  async function heardNow(secs) {
    const l = app.look; if (!usesMic(l) || !app.snd.micOn()) return null; const list = []; let top = 0, from = 0;
    await follow(secs, l.motion === 'voice' ? 'Blow or speak now' : 'Play your music now', (t) => { if (!from) from = t; const s = app.field.sound; top = Math.max(top, s.level); list.push([(t - from) / 1000, { ...s, bands: s.bands.slice() }]); });
    if (top < 0.12 || list.length < 2) return null; let i = 0; return (s, sec) => { if (sec < list[i][0]) i = 0; while (i + 1 < list.length && list[i + 1][0] <= sec) i++; Object.assign(s, list[i][1], { bands: list[i][1].bands.slice() }); };   // a silent room gets the made-up breath
  }
  /* a live camera can't be played twice, so it is filmed as it happens */
  async function filmedLive(secs) {
    const film = await app.out.Film.make(app.field, { format: shapeOf(), long: long(), fps: 30, live: true }); if (!film) return null;
    try { let from = 0; app.startTake(secs); await follow(secs, 'Recording', (t, L) => { if (!from) from = t; if (film.behind < 5) film.draw(L, (t - from) * 1000); }); app.endTake(); app.busy('Finishing the video…'); return await film.stop(secs * 1e6); } catch (e) { app.endTake(); film.close(); if (e && e.friendly) throw e; if (window.console) console.warn(e); return null; }
  }
  /* made picture by picture, so a slow phone takes longer but never drops a frame */
  async function filmed(secs) {
    if (app.video && app.video.srcObject) return filmedLive(secs); const flat = app.flat();   // without a graphics card every picture takes long
    const buffer = await app.soundBuffer(secs).catch(() => null), clip = !!clipOf(), film = await app.out.Film.make(app.field, { format: shapeOf(), long: flat ? Math.min(960, long()) : long(), fps: flat ? 15 : clip ? 30 : 60, buffer }); if (!film) return null;
    try {
      const ear = await heardNow(secs) || (app.look.motion === 'music' && !usesMic(app.look) && buffer && app.snd.reader(buffer)); if (buffer) await film.sound(buffer); const fps = film.fps; await app.play(secs, fps, async (L, i, n) => { film.draw(L, i * 1e6 / fps); if (film.behind > 4) await film.room(); if (!(i % 6)) app.busy('Making the video… ' + Math.round(i / n * 100) + '%'); }, ear);
      app.busy('Finishing the video…'); return await film.stop(secs * 1e6);
    } catch (e) { film.close(); if (e && e.friendly) throw e; if (window.console) console.warn(e); return null; }
  }
  const video = (share) => run('Getting ready…', async () => {
    const clip = clipOf(), secs = clip && isFinite(clip.duration) ? clip.duration : S.secs, ready = await filmed(secs); if (ready) return await hand(ready.blob, 'living-portrait.' + ready.ext, share);
    /* browsers without a video encoder of their own record the screen as it plays */
    const { v, track, undo } = await app.soundFor(); let r = null; try {
      for (let go = 0; go < 2; go++) {
        r = new app.out.Recorder(app.field, res(), shapeOf(), long(), track); await r.warm(res()); if (v) { v.pause(); await new Promise((q) => { v.addEventListener('seeked', q, { once: true }); setTimeout(q, 1500); v.currentTime = 0; }); await v.play().catch(async () => { v.muted = true; await v.play(); }); } app.startTake(secs); r.start(); await follow(secs, 'Recording', (t, L) => r.draw(L)); app.busy('Finishing the video…'); const d = await r.stop(); r = null; app.endTake();
        if (!go && (!d.blob.size || await app.out.lengthOf(d.blob) < secs * 0.6)) { app.busy('One more try…'); continue; } if (!d.blob.size) throw new Error('empty'); return await hand(d.blob, 'living-portrait.' + d.ext, share);
      }
    } finally { app.endTake(); if (r) r.close(); undo(); }
  });
  const gif = (share) => run('Getting ready…', async () => { const g = new app.out.GifMaker(app.field, shapeOf()); try { if (app.video && app.video.srcObject) { let at = -1e9; app.startTake(GIF_SECS); await follow(GIF_SECS, 'Recording', (t, L) => { if (t - at < 78) return; at = t; g.draw(L); }); app.endTake(); } else { const ear = await heardNow(GIF_SECS) || (app.look.motion === 'music' && !usesMic(app.look) && await app.soundBuffer(GIF_SECS).then((b) => b && app.snd.reader(b)).catch(() => null)); await app.play(GIF_SECS, 12.5, (L, i, n) => { g.draw(L); app.busy('Making the GIF… ' + Math.round(i / n * 50) + '%'); }, ear); } const b = await g.encode(8, (k) => app.busy('Making the GIF… ' + Math.round(50 + k * 50) + '%')); return await hand(b, 'living-portrait.gif', share); } finally { app.endTake(); g.close(); } });

  /* ── our photos ── */
  const D = $('ours'), grid = $('oursGrid'); let chosen = new Set(), turnNo = 0, watch = null; const small = new Map();
  Object.entries(app.lib.ALBUMS).forEach(([id, n]) => $('oursTabs').append(h('button', { type: 'button', class: 'chip', 'data-album': id, 'aria-pressed': 'false', onclick: () => fill(id) }, n)));
  const count = () => { const n = chosen.size, b = $('oursAdd'); b.disabled = !n; b.textContent = n ? 'Add ' + n + (n === 1 ? ' photo' : ' photos') : 'Choose photos'; };
  async function ours() { chosen = new Set(); count(); if (!D.open) { if (D.showModal) D.showModal(); else D.setAttribute('open', ''); } grid.textContent = ''; $('oursTabs').classList.add('is-hidden'); $('oursNote').textContent = 'Opening our photos…'; const my = ++turnNo, why = await app.lib.signIn(); if (my !== turnNo || !D.open) return; if (why) { $('oursNote').textContent = why; return; } $('oursTabs').classList.remove('is-hidden'); fill('memories'); }
  app.ours = ours; $('oursBtn').onclick = ours;
  async function fill(id) {
    const my = ++turnNo; if (watch) watch.disconnect(); $('oursTabs').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.album === id))); grid.textContent = ''; $('oursNote').textContent = 'Loading…'; let list; try { list = await app.lib.album(id); } catch (e) { if (my === turnNo) $('oursNote').textContent = 'These photos couldn’t be loaded. Check your connection and try again.'; return; } if (my !== turnNo) return; $('oursNote').textContent = list.length ? '' : 'There are no pictures here yet.';
    const wait = []; let busyN = 0; const next = () => { while (busyN < 4 && wait.length) { const [b, p] = wait.shift(); if (!b.isConnected) continue; busyN++; const key = p.url || p.bucket + '/' + p.path; (small.has(key) ? Promise.resolve(small.get(key)) : p.thumb ? Promise.resolve(p.thumb) : app.lib.smallPicture(p)).then((u) => { small.set(key, u); const m = h('img', { alt: '' }); m.onerror = () => b.classList.add('bad'); m.src = u; b.append(m); }).catch(() => b.classList.add('bad')).finally(() => { busyN--; next(); }); } };
    watch = new IntersectionObserver((es) => { es.forEach((e) => { if (e.isIntersecting) { watch.unobserve(e.target); wait.push([e.target, e.target._p]); } }); next(); }, { root: grid, rootMargin: '200px' });
    list.forEach((p) => { const has = () => Array.from(chosen).find((q) => (q.url || q.path) === (p.url || p.path)), b = h('button', { type: 'button', class: 'ours-pic', 'aria-label': p.name, 'aria-pressed': String(!!has()), onclick: () => { const q = has(); if (q) chosen.delete(q); else chosen.add(p); b.setAttribute('aria-pressed', String(!q)); count(); } }); b._p = p; grid.append(b); watch.observe(b); });
  }
  const shut = () => { turnNo++; if (watch) watch.disconnect(); if (D.close) D.close(); else D.removeAttribute('open'); }; $('oursClose').onclick = shut; D.addEventListener('close', () => { turnNo++; }); D.addEventListener('click', (e) => { if (e.target === D) shut(); });
  $('oursAdd').onclick = async () => { const b = $('oursAdd'), list = Array.from(chosen); b.disabled = true; b.textContent = 'Opening…'; const got = []; for (const p of list) { try { const x = await app.lib.fetchPicture(p); got.push(new File([x], p.name + '.jpg', { type: x.type || 'image/webp' })); } catch (e) { /* counted below */ } } shut(); if (got.length) await app.add(got); if (got.length < list.length) app.toast(got.length ? 'Some photos couldn’t be opened.' : 'Those photos couldn’t be opened. Try again.'); };
}
