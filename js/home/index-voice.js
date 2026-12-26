/* ─── Voice on the cards ───
   Playing: one clip at a time. Anything on the page that carries the
   same data-vk (a small button on a card, the long bar on an opened
   card, an emoji with a sound) shows the same progress.
   Recording: one recorder for replies, captions and voice emojis. */
window.createOluVoice = function createOluVoice(d) {
    'use strict';
    const { showToast, haptic } = d;
    const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    const PLAY = '<svg class="v-i v-i-play" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.6v12.8a1 1 0 0 0 1.5.86l10.4-6.4a1 1 0 0 0 0-1.72L10 4.74a1 1 0 0 0-1.5.86z"/></svg><svg class="v-i v-i-pause" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4.4" height="14" rx="1.6"/><rect x="13.600" y="5" width="4.4" height="14" rx="1.6"/></svg>';
    const mmss = (s) => (isFinite(s) && s >= 0 ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');
    function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; }

    /* ── how long a clip is and what it looks like ── */
    const BARS = 40, known = new Map(), ready = new Map();
    function look(key, url) {
        if (!known.has(key)) known.set(key, (async () => {
            const raw = await (await fetch(url)).arrayBuffer(), Off = window.OfflineAudioContext || window.webkitOfflineAudioContext, ctx = new Off(1, 1, 44100);
            const buf = await new Promise((ok, no) => { const p = ctx.decodeAudioData(raw, ok, no); if (p && p.then) p.then(ok, no); }), x = buf.getChannelData(0), step = Math.max(1, Math.floor(x.length / BARS)), bars = [];
            for (let i = 0; i < BARS; i++) { let sum = 0, n = 0; for (let j = i * step; j < Math.min(x.length, (i + 1) * step); j += 8) { sum += x[j] * x[j]; n++; } bars.push(Math.sqrt(sum / Math.max(1, n))); }
            const top = Math.max(...bars, .0001), info = { dur: buf.duration, bars: bars.map((b) => Math.max(.12, Math.pow(b / top, .7))) }; ready.set(key, info); return info;
        })().catch((e) => { known.delete(key); throw e; }));
        return known.get(key);
    }

    /* ── playing ── */
    const audio = new Audio(); audio.preload = 'auto';
    let cur = null, rate = 1;
    const length = () => { const k = cur && ready.get(cur.key); return k ? k.dur : isFinite(audio.duration) ? audio.duration : 0; };
    function paint(key) {
        const mine = cur && cur.key === key, on = mine && !audio.paused && !audio.ended, dur = mine ? length() : 0, p = mine && dur ? Math.min(1, audio.currentTime / dur) : 0, info = ready.get(key);
        document.querySelectorAll('[data-vk]').forEach((e) => {
            if (e.dataset.vk !== key) return;
            e.classList.toggle('is-playing', !!on); e.classList.toggle('is-loading', !!(mine && cur.loading)); e.classList.toggle('is-part', !!(mine && p > 0)); e.style.setProperty('--p', p.toFixed(4));
            if (e._time) e._time.textContent = mine && dur ? mmss(on || p ? dur - audio.currentTime : dur) : info ? mmss(info.dur) : '';
            if (e._bars) { const till = p * e._bars.length; e._bars.forEach((b, i) => b.classList.toggle('on', i < till)); }
            if (e._slide) e._slide.setAttribute('aria-valuenow', Math.round(p * 100));
        });
    }
    ['play', 'pause', 'ended', 'timeupdate'].forEach((n) => audio.addEventListener(n, () => { if (cur) { if (n === 'ended') { const k = cur.key; cur = null; paint(k); } else paint(cur.key); } }));
    audio.addEventListener('error', () => { if (cur && audio.src) lost(); });
    function lost() { const k = cur && cur.key; cur = null; if (k) { paint(k); showToast('That voice could not be played. Check your connection.', { type: 'error' }); } }
    function stop() { if (!cur) return; const k = cur.key; cur = null; audio.pause(); paint(k); }
    /* tap once to play, again to pause; `at` (0 to 1) starts from there */
    async function toggle(src, at) {
        if (cur && cur.key === src.key && !cur.loading) {
            if (at != null) { audio.currentTime = at * length(); if (audio.paused) audio.play().catch(lost); }
            else if (audio.paused) { d.claim(audio); audio.play().catch(lost); } else audio.pause(); return;
        }
        if (cur && cur.key === src.key) return; stop(); const c = cur = { key: src.key, loading: true }; d.claim(audio); paint(src.key); let url = null;
        try { url = await src.url(); } catch (e) { console.error('voice', e); } if (cur !== c) return; if (!url) { lost(); return; }
        audio.src = url; audio.playbackRate = audio.defaultPlaybackRate = rate; c.loading = false;
        const shape = look(src.key, url).catch(() => null); if (at) { await shape; if (cur !== c) return; audio.currentTime = at * length(); }
        audio.play().then(() => { if (cur === c) paint(src.key); }, () => { if (cur === c) lost(); }); shape.then(() => { if (cur === c) paint(src.key); });
    }

    /* the small round button on the front of a card: it stretches open while
       it plays and shrinks back after. A card's only voice stays open and
       shows how long it is, read once the card comes into view. */
    const seen = 'IntersectionObserver' in window ? new IntersectionObserver((l) => l.forEach((x) => { if (!x.isIntersecting) return; seen.unobserve(x.target); if (x.target._measure) x.target._measure(); }), { rootMargin: '120px' }) : null;
    function chip(src, { who, letter, label, solo }) {
        const b = el('button', 'vc vc-' + (who || 0) + (solo ? ' is-solo' : ''), `<span class="vc-lb">${letter ? '' : d.icon('mic')}</span><span class="vc-ic">${PLAY}</span><span class="vc-wave" aria-hidden="true">${'<i></i>'.repeat(7)}</span><span class="vc-time"></span>`);
        b.type = 'button'; b.dataset.vk = src.key; b.setAttribute('aria-label', label); b.title = label; if (letter) b.firstChild.textContent = letter; b._bars = [...b.querySelectorAll('.vc-wave i')]; b._time = b.lastChild;
        b.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); haptic(6); toggle(src); });
        if ((cur && cur.key === src.key) || ready.has(src.key)) requestAnimationFrame(() => paint(src.key)); else if (solo && seen) { b._measure = async () => { try { await look(src.key, await src.url()); paint(src.key); } catch (e) { /* it still plays, only without its length */ } }; seen.observe(b); }
        return b;
    }
    /* the long bar on an opened card: drag along the wave to move, tap the speed to change it */
    const SPEEDS = [1, 1.5, 2, .25, .5];
    function bar(src, { who, label, onRemove }) {
        const b = el('div', 'vb' + (who ? ' vb-' + who : ' vb-0')), go = el('button', 'vb-go', PLAY), wave = el('div', 'vb-wave'), time = el('span', 'vb-time'), speed = el('button', 'vb-speed'); b.dataset.vk = src.key; b.dataset.noswipe = '';
        go.type = speed.type = 'button'; go.setAttribute('aria-label', 'Play ' + label); wave.setAttribute('role', 'slider'); wave.tabIndex = 0; wave.setAttribute('aria-label', 'Where in ' + label); wave.setAttribute('aria-valuemin', 0); wave.setAttribute('aria-valuemax', 100); wave.setAttribute('aria-valuenow', 0);
        b._bars = []; for (let i = 0; i < BARS; i++) { const x = el('i'); b._bars.push(x); wave.append(x); } b._time = time; b._slide = wave;
        const say = () => { speed.textContent = rate + 'x'; speed.setAttribute('aria-label', `Speed ${rate}. Tap to change`); }; say(); b._speed = say;
        go.addEventListener('click', (e) => { e.stopPropagation(); haptic(6); toggle(src); });
        speed.addEventListener('click', (e) => { e.stopPropagation(); rate = SPEEDS[(SPEEDS.indexOf(rate) + 1) % SPEEDS.length]; audio.playbackRate = audio.defaultPlaybackRate = rate; document.querySelectorAll('.vb').forEach((x) => x._speed && x._speed()); });
        const at = (e) => { const r = wave.getBoundingClientRect(); return Math.min(.995, Math.max(0, (e.clientX - r.left) / r.width)); }; let drag = false;
        wave.addEventListener('pointerdown', (e) => { if (e.button) return; e.stopPropagation(); drag = true; try { wave.setPointerCapture(e.pointerId); } catch (x) { /* fine without */ } toggle(src, at(e)); });
        wave.addEventListener('pointermove', (e) => { if (drag && cur && cur.key === src.key && !cur.loading) { audio.currentTime = at(e) * length(); paint(src.key); } });
        ['pointerup', 'pointercancel'].forEach((n) => wave.addEventListener(n, () => { drag = false; }));
        wave.addEventListener('keydown', (e) => { const by = { ArrowLeft: -2, ArrowRight: 2 }[e.key]; if (!by) return; e.preventDefault(); e.stopPropagation(); if (cur && cur.key === src.key) { audio.currentTime = Math.max(0, Math.min(length() - .1, audio.currentTime + by)); paint(src.key); } else toggle(src); });
        b.append(go, wave, time, speed); if (onRemove) { const x = el('button', 'vb-x', d.icon('close')); x.type = 'button'; x.setAttribute('aria-label', 'Remove ' + label); x.title = 'Remove'; x.addEventListener('click', (e) => { e.stopPropagation(); if (cur && cur.key === src.key) stop(); onRemove(); }); b.append(x); }
        const shape = (k) => b._bars.forEach((x, i) => x.style.setProperty('--h', k.bars[i])); b.classList.add('is-new');
        (async () => { try { const k = await (ready.get(src.key) || look(src.key, await src.url())); shape(k); b.classList.remove('is-new'); paint(src.key); } catch (e) { b.classList.remove('is-new'); } })(); return b;
    }

    /* ── recording ── */
    async function capture({ max = 120, onEnd } = {}) {
        if (!window.MediaRecorder || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { showToast('Voice recording is not supported in this browser.', { type: 'error' }); return null; }
        stop(); d.claim(audio); let stream; try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { showToast('Microphone access is needed to record your voice.', { type: 'error' }); return null; }
        const free = () => { stream.getTracks().forEach((t) => t.stop()); if (ctx) ctx.close().catch(() => {}); ctx = null; }; let ctx = null, an = null, buf = null, rec, over = null;
        try { ctx = new (window.AudioContext || window.webkitAudioContext)(); an = ctx.createAnalyser(); an.fftSize = 512; buf = new Uint8Array(an.fftSize); ctx.createMediaStreamSource(stream).connect(an); } catch (e) { an = null; }
        try { const mime = d.pickMime(); rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream); } catch (e) { free(); showToast('Recording could not start. Try again.', { type: 'error' }); return null; }
        const parts = [], t0 = Date.now(); rec.ondataavailable = (e) => { if (e.data && e.data.size) parts.push(e.data); };
        const done = new Promise((ok) => { rec.onstop = () => { const type = rec.mimeType || 'audio/webm', secs = (over || Date.now()) - t0; free(); ok({ blob: new Blob(parts, { type }), type, ext: type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm', secs: secs / 1000 }); }; });
        rec.start(); const cap = setTimeout(() => { if (onEnd) onEnd(); else s.stop(); }, max * 1000);
        const s = {
            secs: () => (Date.now() - t0) / 1000, max,
            level() { if (!an) return .3; an.getByteTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v - 128)); return Math.min(1, m / 70); },
            stop() { clearTimeout(cap); if (!over) { over = Date.now(); if (rec.state !== 'inactive') rec.stop(); } return done; }
        }; return s;
    }

    /* ── a voice on an emoji ──
       Hold and speak, let go to keep it, slide away to throw it out.
       Tap to hear it, tap twice to take it off again. */
    const HOLD = 380, MOST = 9; let live = null;
    function emoji(x, o) {
        if (x._voiceOn) { x._voiceOn(); return; }
        const mark = () => { const v = o.get(); x.classList.toggle('has-voice', !!v); if (v) { x.dataset.vk = v.key; if (cur && cur.key === v.key) requestAnimationFrame(() => paint(v.key)); } else { delete x.dataset.vk; x.classList.remove('is-playing', 'is-part'); } }; x._voiceOn = mark; mark(); x.classList.add('v-ring', 'can-hold');
        let st = '', timer = 0, sx = 0, sy = 0, last = 0, ses = null, want = false, away = false, tip = null, tick = 0;
        const put = (html) => { if (!tip) { tip = el('div', 'v-tip'); tip.setAttribute('role', 'status'); document.body.append(tip); const r = x.getBoundingClientRect(); tip._r = r; } tip.innerHTML = html; const r = tip._r, w = tip.offsetWidth; tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px'; const up = r.top - tip.offsetHeight - 12; tip.style.top = (up < 8 ? r.bottom + 12 : up) + 'px'; };
        const clear = () => { cancelAnimationFrame(tick); if (tip) { const t = tip; tip = null; t.classList.add('leaving'); setTimeout(() => t.remove(), 180); } x.classList.remove('is-rec', 'is-away', 'is-saving', 'is-pressed'); x.style.removeProperty('--rec'); if (live === x) live = null; st = ''; };
        async function begin() {
            st = 'wait'; want = true; live = x; haptic(12); put('<b>Getting the microphone ready...</b>'); const got = await capture({ max: MOST, onEnd: () => finish(true) }); if (!got) { clear(); return; }
            if (!want) { got.stop(); clear(); showToast('The microphone is ready now. Hold the emoji again while you speak.'); return; }
            ses = got; st = 'rec'; away = false; haptic(10); x.classList.remove('is-pressed'); x.classList.add('is-rec'); put('<span class="v-live"><i></i><i></i><i></i><i></i><i></i></span><b class="v-left"></b><span class="v-say">Let go to keep it</span>');
            const run = () => { if (st !== 'rec' || !tip) return; const l = ses.level(), t = ses.secs(); x.style.setProperty('--rec', Math.min(1, t / MOST).toFixed(3)); tip.querySelectorAll('.v-live i').forEach((b, i) => { b.style.transform = `scaleY(${(.2 + l * [.6, .9, 1, .8, .5][i]).toFixed(2)})`; }); tip.querySelector('.v-left').textContent = Math.max(0, Math.ceil(MOST - t)) + 's left'; tick = requestAnimationFrame(run); }; run();
        }
        async function finish(keep) {
            if (st !== 'rec') return; st = 'save'; cancelAnimationFrame(tick); const s = ses; ses = null; x.classList.remove('is-rec', 'is-away'); const r = await s.stop();
            if (!keep) { clear(); haptic(8); showToast('Nothing was kept.'); return; } if (r.secs < .5 || r.blob.size < 500) { clear(); showToast('That was very short. Hold the emoji for as long as you speak.'); return; }
            x.classList.add('is-saving'); put('<b>Saving...</b>');
            const send = async () => { const old = o.get(); try { const v = await o.store(r); if (!await o.save(v)) throw new Error('not saved'); if (old) o.drop(old.raw.path); mark(); haptic(15); showToast('Your voice is on the emoji.'); return true; } catch (e) { console.error('voice emoji', e); showToast('Your voice was not saved. Check your connection.', { type: 'error', actionLabel: 'Try again', duration: 10000, onAction: send }); return false; } };
            await send(); clear();
        }
        async function take() {
            const v = o.get(); if (!v) return; stop(); haptic(12); if (!await o.save(null)) { mark(); showToast('That was not saved. Check your connection.', { type: 'error' }); return; } mark(); let back = false;
            const t = setTimeout(() => { if (!back) o.drop(v.raw.path); }, 6500); showToast('Voice taken off the emoji.', { actionLabel: 'Undo', duration: 5500, onAction: async () => { back = true; clearTimeout(t); await o.save(v.raw); mark(); } });
        }
        function tap() { const v = o.get(), now = Date.now(); if (v && now - last < 340) { last = 0; take(); return; } last = now; if (v) toggle(v); else if (o.plain) o.plain(); else showToast('Hold your emoji and speak to put your voice on it.'); }
        const move = (e) => { const far = Math.hypot(e.clientX - sx, e.clientY - sy); if (st === 'press' && far > 10) { clearTimeout(timer); st = ''; x.classList.remove('is-pressed'); off(); } else if (st === 'rec') { const a = far > 80; if (a !== away) { away = a; x.classList.toggle('is-away', a); if (tip) { tip.classList.toggle('is-away', a); tip.querySelector('.v-say').textContent = a ? 'Let go to throw it away' : 'Let go to keep it'; } haptic(6); } } };
        /* letting go somewhere else on the card must not open the card */
        const swallow = () => { const no = (e) => { e.stopPropagation(); e.preventDefault(); }; addEventListener('click', no, { capture: true, once: true }); setTimeout(() => removeEventListener('click', no, true), 60); };
        const up = (e) => { off(); clearTimeout(timer); x.classList.remove('is-pressed'); if (e.type === 'pointerup' && !x.contains(document.elementFromPoint(e.clientX, e.clientY))) swallow(); if (st === 'press') { st = ''; if (e.type === 'pointerup') tap(); } else if (st === 'wait') want = false; else if (st === 'rec') finish(!away); };
        const off = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
        x.addEventListener('pointerdown', (e) => { if (e.button) return; e.stopPropagation(); if (st || (live && live !== x)) return; st = 'press'; sx = e.clientX; sy = e.clientY; x.classList.add('is-pressed'); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); timer = setTimeout(begin, HOLD); });
        x.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); }); x.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); });
        x.tabIndex = 0; x.setAttribute('role', 'button'); x.addEventListener('keydown', (e) => { if (e.key !== 'Enter' && e.key !== ' ') return; e.preventDefault(); e.stopPropagation(); const v = o.get(); if (v) toggle(v); else if (o.plain) o.plain(); });
    }

    return { chip, bar, toggle, stop, capture, emoji, recording: () => !!live, mmss, calm, paint };
};
