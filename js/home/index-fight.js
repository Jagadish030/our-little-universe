/* ─── In case of a fight ───
   Say who is upset, how much and what is under it; break the glass that has a
   love note behind it; breathe; and make up, which mends the crack in gold.
   Tables: anger_log (mood, peace_j, peace_m) and site_settings
   (break_glass_message for both, glass_notes_j / glass_notes_m for each). */
window.createOluFight = function createOluFight(d) {
    'use strict';
    const { supabase, haptic, showToast, icon, escapeHtml, backableClose, openBackable, isOpen, TABLE, SETTINGS, VOICES } = d, F = window.OluFaces, $ = (id) => document.getElementById(id);
    const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    const modal = $('glassModal'), past = $('angerHistoryModal'), steps = [...modal.querySelectorAll('[data-step]')], reasonBox = $('glassReasonInput'), voiceBox = $('glassReasonVoice'), whoBtns = [...$('glassWhoOptions').children], onBtn = $('glassWhoContinue'), list = $('angerHistoryList'), empty = $('angerHistoryEmpty');
    const FIRST_NOTE = "Hey love. Whatever just happened, it doesn't change us. Let's breathe for a second — I love you more than I'm upset right now, and I'd rather work this out together than win it. Come find me when you're ready? 🤍";
    const LEVELS = [
        { say: 'Mehh', face: '😑', taps: 10, force: 1 }, { say: 'Not that much', face: '🙁', taps: 20, force: 1.35 }, { say: 'Angry', face: '😤', taps: 30, force: 1.7 },
        { say: 'Pichi lestundi nee meeda', face: '🤬', taps: 40, force: 2.2 }, { say: 'Ayipoyindi nee bratuku ayipoyindi kutha chekkesta le neeku', face: '💥', taps: 50, force: 2.8 },
    ];
    const UNDER = ['🥺', '🙄', '😒', '😟', '😞', '🫥', '😕', '😩'];
    const other = (w) => (w === 'M' ? 'J' : 'M'), letter = (w) => (w === 'M' ? 'M' : 'J'), me = () => d.myLetter(), known = () => !!d.getIdentity();
    const lock = async (t) => (t && typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey() ? window.vaultEncryptText(t) : t), unlock = (t) => window.resolveDecryptedText(t);
    const day = (iso) => { const t = new Date(iso); return t.toLocaleDateString(undefined, { day: 'numeric', month: 'long', ...(t.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }); };

    /* ── one fight being written down ──
       Its saves wait for each other, so going back and on again changes the
       same entry, and a slow save can never land on the next fight. */
    const fresh = () => ({ id: null, sent: '', queue: Promise.resolve(true) });
    let entry = fresh(), who = null, clip = null, level = -1, under = new Set(), step = 'who';
    const draft = { text: '', clip: null };   // typed or recorded, not saved yet: it outlives closing the card
    const show = (name) => { step = name; steps.forEach((s) => s.classList.toggle('hidden', s.dataset.step !== name)); modal.querySelector('.glass-card').scrollTop = 0; if (name !== 'breath') breath.stop(); };

    function save(en, patch) {
        en.queue = en.queue.then(async () => {
            const row = { ...patch };
            try {
                row.reason = await lock(row.reason); if (row.mood) row.mood = await lock(row.mood);
                const t = supabase.from(TABLE), { data, error } = en.id ? await t.update(row).eq('id', en.id) : await t.insert(row).select().single();
                if (error) throw error; if (!en.id) en.id = data.id; return true;
            } catch (err) { console.error('Could not log fight entry:', err); return false; }
        });
        return en.queue;
    }
    async function send(mood) {
        if (!supabase || !who) return; const en = entry, reason = reasonBox.value.trim(), voice = clip, patch = { who, reason: reason || null };
        if (voice) { patch.reason_audio_url = voice.url; patch.reason_audio_path = voice.path; } if (mood) patch.mood = mood;
        const same = JSON.stringify(patch); if (en.sent === same) return; en.sent = same;
        if (await save(en, patch)) { if (draft.text.trim() === reason) draft.text = ''; if (draft.clip === voice) draft.clip = null; return; }
        en.sent = ''; draft.text = draft.text || reason; draft.clip = draft.clip || voice;
        showToast('That was not saved. Your words are kept here, so check your connection and tap Continue again.', { type: 'error', duration: 7000 });
    }
    function showClip(c) {
        clip = c;
        d.renderVoiceAttachment(voiceBox, c, async () => {
            const en = entry; clip = null; if (draft.clip === c) draft.clip = null;
            if (en.sent) { en.sent = ''; if (!await save(en, { who, reason: reasonBox.value.trim() || null, reason_audio_url: null, reason_audio_path: null })) { showToast('That voice was not removed. Check your connection.', { type: 'error' }); if (en === entry) showClip(c); return; } }
            if (c.path) supabase.storage.from(VOICES).remove([c.path]).then(() => {}, () => {});
        });
    }
    const recorder = d.createMiniVoiceRecorder({ button: $('glassReasonMic'), onSaved: async ({ url, path }) => {
        const old = clip || draft.clip, c = { url, path }; draft.clip = c; showClip(c);
        if (old && old.path && !entry.sent) supabase.storage.from(VOICES).remove([old.path]).then(() => {}, () => {});   // recorded again: the one before is kept nowhere
        if (!modal.classList.contains('hidden')) showToast('Voice message added!'); haptic(12);
    } });

    function reset() {
        entry = fresh(); who = null; level = -1; under = new Set(); glass.clear(); breath.stop(); reasonBox.value = draft.text; showClip(draft.clip); whoBtns.forEach((b) => { b.classList.remove('active'); b.setAttribute('aria-pressed', 'false'); }); onBtn.disabled = true; paintLevel(); show('who');
    }
    function claim() { document.body.classList.add('fight-open'); if (!isOpen('anger')) openBackable('anger', shut); }
    function shut() { if (recorder.isRecording()) recorder.cancel(); loads++; clearInterval(watching); breath.stop(); glass.clear(); document.body.classList.remove('fight-open'); past.classList.add('hidden'); modal.classList.add('hidden'); d.leaveScope(); }
    function open() { reset(); modal.classList.remove('hidden'); claim(); loadNotes(); stillOpen(); }
    $('breakGlassBtn').addEventListener('click', open);
    document.addEventListener('keydown', (e) => { if (e.key !== 'Escape' || e.defaultPrevented || !document.body.classList.contains('fight-open') || document.querySelector('.expanded-player-overlay:not(.hidden)')) return; backableClose('anger'); });
    for (const [m, x] of [[modal, 'glassModalClose'], [past, 'angerHistoryClose']]) { $(x).addEventListener('click', () => backableClose('anger')); m.addEventListener('click', (e) => { if (e.target === m) backableClose('anger'); }); }

    whoBtns.forEach((b) => b.addEventListener('click', () => { who = b.dataset.who; whoBtns.forEach((x) => { x.classList.toggle('active', x === b); x.setAttribute('aria-pressed', String(x === b)); }); onBtn.disabled = false; haptic(8); }));
    reasonBox.addEventListener('input', () => { if (!entry.id) draft.text = reasonBox.value; });
    onBtn.addEventListener('click', () => { if (!who) return; show('level'); haptic(10); send(); });
    $('glassAngerBack').addEventListener('click', () => show('who'));

    /* ── how angry, and what is under it ── */
    const row = $('glassLevels'), feels = $('glassFeels'), big = $('glassFace'), saying = $('glassSaying'), goBtn = $('glassAngerGo');
    LEVELS.forEach((l, i) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.level = i; b.innerHTML = F.soft(F.get(l.face)); b.setAttribute('role', 'radio'); b.setAttribute('aria-label', l.say); b.addEventListener('click', () => { level = i; paintLevel(true); haptic(6 + i * 5); }); row.append(b); });
    row.addEventListener('keydown', (e) => { const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!by) return; e.preventDefault(); level = Math.max(0, Math.min(LEVELS.length - 1, level + by)); paintLevel(true); row.children[level].focus(); });
    UNDER.forEach((k) => { const m = F.get(k), b = document.createElement('button'); b.type = 'button'; b.dataset.key = k; b.innerHTML = F.soft(m) + `<span>${m.name}</span>`; b.setAttribute('aria-pressed', 'false'); b.addEventListener('click', () => { under.has(k) ? under.delete(k) : under.add(k); b.classList.toggle('is-on', under.has(k)); b.setAttribute('aria-pressed', String(under.has(k))); haptic(6); }); feels.append(b); });
    function paintLevel(move) {
        const l = LEVELS[level], m = l && F.get(l.face); [...row.children].forEach((b, i) => { b.classList.toggle('is-on', i === level); b.setAttribute('aria-checked', String(i === level)); b.tabIndex = i === Math.max(0, level) ? 0 : -1; }); [...feels.children].forEach((b) => { b.classList.toggle('is-on', under.has(b.dataset.key)); b.setAttribute('aria-pressed', String(under.has(b.dataset.key))); });
        goBtn.disabled = !l; row.style.setProperty('--at', Math.max(0, level)); row.classList.toggle('is-set', !!l); saying.textContent = l ? l.say : 'Pick the face that feels right'; saying.classList.toggle('is-empty', !l); big.innerHTML = F.soft(m || F.get('😑')); big.classList.toggle('is-empty', !l); big.style.setProperty('--force', l ? level : 0);
        if (move && !calm()) { big.classList.remove('is-new'); void big.offsetWidth; big.classList.add('is-new'); }
    }
    goBtn.addEventListener('click', () => { const l = LEVELS[level]; if (!l) return; pickNote(); show('glass'); glass.set(l); $('glassPane').focus({ preventScroll: true, focusVisible: false }); haptic(10); send(JSON.stringify({ l: level, u: [...under] })); });

    /* ── the glass, and the note behind it ── */
    const stage = $('glassStage'), paper = $('glassNote'), words = $('glassNoteText'), sign = $('glassNoteSign'), after = $('glassAfter'), title = $('glassTitle'), editBtn = $('glassEditBtn');
    const glass = window.createOluGlass({ pane: $('glassPane'), stage, cracks: $('glassCrack'), haptic, calm, audio: d.audio, tapSound: d.tapSound, onBroken() { paper.removeAttribute('aria-hidden'); stage.classList.add('is-open'); title.textContent = shown && shown.by ? `${shown.by} left this for you` : 'Read this slowly'; after.classList.remove('is-waiting'); setTimeout(() => { if (step === 'glass') $('glassBreatheBtn').focus({ preventScroll: true, focusVisible: false }); }, 60); } });
    let shared = FIRST_NOTE, notes = { J: [], M: [] }, shown = null;
    const mark = (t) => { let n = 7; for (const c of t) n = Math.imul(n, 31) + c.charCodeAt(0) | 0; return n.toString(36); };
    /* a note from the other one, or the first one that is for both: whichever has waited the longest */
    function pickNote() {
        let seen = {}; try { seen = JSON.parse(localStorage.getItem('oluGlassSeen') || '{}'); } catch (e) { /* start over */ }
        const pool = [...notes[other(who)].map((t) => ({ t, by: other(who) })), { t: shared, by: '' }], least = Math.min(...pool.map((n) => seen[mark(n.t)] || 0)), next = pool.filter((n) => (seen[mark(n.t)] || 0) === least);
        shown = next[Math.random() * next.length | 0]; const keep = {}; pool.forEach((n) => { if (seen[mark(n.t)]) keep[mark(n.t)] = seen[mark(n.t)]; }); keep[mark(shown.t)] = Date.now(); try { localStorage.setItem('oluGlassSeen', JSON.stringify(keep)); } catch (e) { /* private window */ }
        paintNote(); paper.setAttribute('aria-hidden', 'true'); stage.classList.remove('is-open'); after.classList.add('is-waiting'); title.textContent = 'Let it out'; editing(false);
    }
    function paintNote() { words.textContent = shown.t; words.style.fontSize = shown.t.length > 320 ? '1.18rem' : shown.t.length > 190 ? '1.32rem' : '1.55rem'; sign.textContent = shown.by ? `with love, ${shown.by}` : ''; editBtn.classList.toggle('hidden', !!shown.by && shown.by !== me()); }
    const form = $('glassEditForm'), box = $('glassNoteInput'), editing = (on) => { form.classList.toggle('hidden', !on); paper.classList.toggle('is-editing', on); after.classList.toggle('is-editing', on); };
    editBtn.addEventListener('click', () => { box.value = shown.t; editing(true); box.focus({ preventScroll: true }); }); $('glassEditCancel').addEventListener('click', () => editing(false));
    form.addEventListener('submit', async (e) => {
        e.preventDefault(); const t = box.value.trim() || FIRST_NOTE, b = form.querySelector('[type=submit]'); if (!supabase || b.disabled) return; b.disabled = true;
        const ok = shown.by ? await saveNotes(shown.by, notes[shown.by].map((n) => (n === shown.t ? t : n))) : await saveShared(t); b.disabled = false; if (!ok) return; shown = { ...shown, t }; paintNote(); editing(false); haptic(10); showToast('Saved for next time 🤍');
    });
    const failed = () => { showToast('That was not saved. Your words are still here, so check your connection and try again.', { type: 'error' }); return false; };
    async function put(patch) { try { const { error } = await supabase.from(SETTINGS).upsert({ id: 1, ...patch }); if (error) throw error; return true; } catch (err) { console.error(err); return failed(); } }
    async function saveShared(t) { if (!await put({ break_glass_message: await lock(t) })) return false; shared = t; return true; }
    async function saveNotes(w, l) { if (!await put({ [w === 'M' ? 'glass_notes_m' : 'glass_notes_j']: l.length ? await lock(JSON.stringify(l)) : null })) return false; notes[w] = l; return true; }
    async function setNotes(data) {
        if (!data) return; if (data.break_glass_message) shared = await unlock(data.break_glass_message) || shared;
        for (const w of ['J', 'M']) { const raw = data['glass_notes_' + w.toLowerCase()]; if (raw === undefined) continue; try { const l = raw ? JSON.parse(await unlock(raw)) : []; notes[w] = Array.isArray(l) ? l.filter((t) => typeof t === 'string' && t.trim()) : []; } catch (e) { /* locked for now: leave what we have */ } }
        if (step === 'notes') paintNotes();
    }
    async function loadNotes() { if (!supabase) return; const { data, error } = await supabase.from(SETTINGS).select('*').eq('id', 1).maybeSingle(); if (!error) await setNotes(data); }

    /* ── writing notes for each other ── */
    const mineBox = $('glassMyNotes'), addForm = $('glassAddNote'), addBox = $('glassAddInput'), theirs = $('glassTheirNotes'); let changing = -1, back = 'who';
    function paintNotes() {
        const w = me(), l = notes[w], n = notes[other(w)].length; $('glassNotesFor').textContent = `When ${other(w)} is upset, one of these waits behind the glass. A different one each time.`;
        theirs.textContent = n ? `${other(w)} has written ${n === 1 ? 'a note' : n + ' notes'} for you. ${n === 1 ? 'It opens' : 'They open'} only behind the glass.` : `${other(w)} has not written one for you yet.`;
        mineBox.innerHTML = ''; l.forEach((t, i) => { const c = document.createElement('div'); c.className = 'glass-mine'; c.innerHTML = `<p>${escapeHtml(t)}</p><button type="button" aria-label="Change this note">${icon('pencil')}</button><button type="button" aria-label="Remove this note">${icon('close')}</button>`; const [ed, rm] = c.querySelectorAll('button'); ed.addEventListener('click', () => { changing = i; addBox.value = t; paintAdd(); addBox.focus(); }); rm.addEventListener('click', () => removeNote(i, t)); mineBox.append(c); }); paintAdd();
    }
    const paintAdd = () => { const full = changing < 0 && notes[me()].length >= 12; $('glassAddBtn').querySelector('span').textContent = changing < 0 ? 'Add this note' : 'Save the change'; $('glassAddBtn').disabled = !addBox.value.trim() || full; $('glassAddCancel').classList.toggle('hidden', changing < 0); addBox.placeholder = full ? 'Twelve notes are waiting already. Remove one to add another.' : 'Something they should hear when they are angry'; };
    addBox.addEventListener('input', paintAdd); $('glassAddCancel').addEventListener('click', () => { changing = -1; addBox.value = ''; paintAdd(); });
    addForm.addEventListener('submit', async (e) => { e.preventDefault(); const t = addBox.value.trim(), b = $('glassAddBtn'), w = me(); if (!t || b.disabled) return; b.disabled = true; const l = [...notes[w]]; if (changing >= 0) l[changing] = t; else l.push(t); if (await saveNotes(w, l)) { changing = -1; addBox.value = ''; haptic(12); } paintNotes(); });
    async function removeNote(i, t) { const w = me(), l = notes[w]; if (!await saveNotes(w, l.filter((x, k) => k !== i))) return; changing = -1; addBox.value = ''; paintNotes(); showToast('Note removed.', { actionLabel: 'Undo', duration: 5000, onAction: async () => { const now = [...notes[w]]; now.splice(i, 0, t); if (await saveNotes(w, now) && step === 'notes') paintNotes(); } }); }
    const openNotes = (from) => { back = from; changing = -1; paintNotes(); show('notes'); };
    $('glassNotesBtn').addEventListener('click', () => openNotes('who')); $('glassWriteBtn').addEventListener('click', () => openNotes('glass')); $('glassNotesBack').addEventListener('click', () => show(back));

    /* ── breathing: a flower that opens while you hold it ── */
    const breath = (() => {
        const btn = $('glassFlower'), say = $('glassBreathSay'), buds = [...$('glassBuds').children], done = $('glassBreathDone'), IN = 4000, KEEP = 1200, OUT = 5600; let run = 0, count = 0, held = false;
        for (let i = 0; i < 10; i++) { const p = document.createElement('i'); p.style.setProperty('--a', i * 36 + 'deg'); p.className = i % 2 ? 'is-inner' : ''; btn.append(p); }
        const wait = (ms) => new Promise((r) => setTimeout(r, ms)), pose = (open, ms) => { btn.style.setProperty('--ms', ms + 'ms'); btn.classList.toggle('is-in', open); };
        const paint = () => { buds.forEach((b, i) => b.classList.toggle('is-on', i < count)); $('glassBuds').setAttribute('aria-label', `${count} of 3 breaths`); done.classList.toggle('hidden', count < 3); };
        async function start() {
            if (held || count >= 3) return; held = true; const mine = ++run, go = () => mine === run; btn.classList.add('is-held');
            while (go() && count < 3) { say.textContent = 'Breathe in'; haptic(14); pose(true, IN); await wait(IN); if (!go()) return; say.textContent = 'Keep it'; await wait(KEEP); if (!go()) return; say.textContent = 'And slowly out'; haptic([10, 60, 10]); pose(false, OUT); await wait(OUT); if (!go()) return; count++; paint(); await wait(350); }
            if (go()) { held = false; btn.classList.remove('is-held'); say.textContent = 'A little softer now?'; haptic(20); }
        }
        function stop(quiet) { if (!held) return; held = false; run++; btn.classList.remove('is-held'); pose(false, 1400); if (!quiet) say.textContent = count ? 'Hold again when you are ready' : 'Hold the flower and breathe'; }
        btn.addEventListener('pointerdown', (e) => { if (e.button > 0) return; try { btn.setPointerCapture(e.pointerId); } catch (x) { /* fine without */ } start(); }); for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) btn.addEventListener(ev, () => stop());
        btn.addEventListener('contextmenu', (e) => e.preventDefault()); btn.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) start(); } }); btn.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') stop(); }); btn.addEventListener('blur', () => stop());
        return { open() { stop(true); count = 0; pose(false, 0); say.textContent = 'Hold the flower and breathe'; paint(); show('breath'); btn.focus({ preventScroll: true, focusVisible: false }); }, stop: () => stop(true) };
    })();
    $('glassBreatheBtn').addEventListener('click', () => { haptic(8); breath.open(); }); $('glassBreathBack').addEventListener('click', () => show('glass')); $('glassBreathDone').addEventListener('click', () => show('glass'));
    $('glassMakeUpBtn').addEventListener('click', async () => { const en = entry; await en.queue; openPast(en.id); });

    /* ── the last fight, if it was never made up ── */
    async function stillOpen() {
        const b = $('glassOpenOne'); b.classList.add('hidden'); if (!supabase) return; const { data, error } = await supabase.from(TABLE).select('*').order('created_at', { ascending: false }).limit(1); const f = !error && data && data[0];
        if (!f || (f.peace_j && f.peace_m) || f.peace_j === undefined || Date.now() - new Date(f.created_at) > 14 * 864e5) return; const theirs_ = f['peace_' + other(me()).toLowerCase()];
        b.querySelector('span').textContent = theirs_ ? `${other(me())} is ready to make up` : `You two have not made up yet${new Date(f.created_at).toDateString() === new Date().toDateString() ? '' : ' since ' + day(f.created_at)}`; b.onclick = () => openPast(f.id); b.classList.remove('hidden');
    }

    /* ── history ── */
    const drafts = new Map(), leaving = new Set(); let loads = 0, watching = 0;
    const say = (t) => { empty.classList.toggle('hidden', !t); if (t) empty.textContent = t; }, NONE = 'Nothing here, and long may it stay that way 🤍';
    async function change(f, patch) {
        try { const r = { ...patch }; for (const k of ['cooldown_text', 'answer_text']) if (r[k]) r[k] = await lock(r[k]); const { error } = await supabase.from(TABLE).update(r).eq('id', f.id); if (error) throw error; Object.assign(f, patch); return true; } catch (err) { console.error('Could not save a cool-off:', err); return false; }
    }
    function openPast(id) { modal.classList.add('hidden'); past.classList.remove('hidden'); claim(); load(id); d.enterScope('fight'); $('breakGlassBtn').classList.remove('is-cracked'); }
    $('angerHistoryBtn').addEventListener('click', () => openPast());
    $('angerHistoryBack').addEventListener('click', () => { past.classList.add('hidden'); modal.classList.remove('hidden'); loads++; clearInterval(watching); d.leaveScope(); if (step === 'who') stillOpen(); });
    async function load(id) {
        const mine = ++loads; clearInterval(watching); list.innerHTML = ''; if (!supabase) { say('Connect Supabase to see fight history.'); return; } say('Opening...');
        const { data, error } = await supabase.from(TABLE).select('*').order('created_at', { ascending: false }); if (mine !== loads) return; if (error) { console.error('Could not load fight history:', error); say('This could not be opened. Check your connection and try again.'); return; }
        const all = (data || []).filter((x) => !leaving.has(x.id));
        await Promise.all(all.map(async (f) => { try { f.reason = await unlock(f.reason); f.cooldown_text = await unlock(f.cooldown_text); f.answer_text = await unlock(f.answer_text); } catch (err) { console.error('Could not decrypt a fight history entry', f && f.id, err); } try { f.feel = f.mood ? JSON.parse(await unlock(f.mood)) : null; } catch (e) { f.feel = null; } }));
        if (mine !== loads) return; say(all.length ? '' : NONE); const cards = new Map(all.map((f) => [f.id, card(f)])); if (id) d.scrollAndOpenCard(list, id);
        /* the other one may tap at the same moment on their phone */
        watching = setInterval(async () => { if (document.hidden || past.classList.contains('hidden')) return; const r = await supabase.from(TABLE).select('id,peace_j,peace_m'); if (r.error || mine !== loads) return; (r.data || []).forEach((n) => { const c = cards.get(n.id); if (c && (!!c.f.peace_j !== !!n.peace_j || !!c.f.peace_m !== !!n.peace_m)) { const was = c.f.peace_j && c.f.peace_m; Object.assign(c.f, { peace_j: n.peace_j, peace_m: n.peace_m }); c.mend(!was); } }); }, 6000);
    }

    /* the crack of one fight: always the same line for the same fight */
    function line(id) {
        let n = 2166136261; for (const c of String(id) + 'olu') n = Math.imul(n ^ c.charCodeAt(0), 16777619); const rnd = () => { n = Math.imul(n ^ n >>> 15, 2246822507) + 0x9E3779B9 | 0; return (n >>> 0) / 4294967296; };
        const pts = [[-4, 14 + rnd() * 20]]; while (pts.at(-1)[0] < 304) { const [x, y] = pts.at(-1); pts.push([x + 15 + rnd() * 25, Math.max(7, Math.min(41, y + (rnd() - .5) * 27))]); } const f = (q) => q.map((v) => v.toFixed(1)).join(' ');
        const arms = []; pts.forEach(([x, y], i) => { if (i && x < 290 && rnd() < .72) { const up = rnd() < .5 ? -1 : 1, a = [x + 8 + rnd() * 16, y + up * (9 + rnd() * 11)]; arms.push(`M${f([x, y])}L${f(a)}${rnd() < .5 ? 'L' + f([a[0] + 3 + rnd() * 12, a[1] + up * (5 + rnd() * 9)]) : ''}`); } });
        return { main: 'M' + pts.map(f).join('L'), arms: arms.join('') };
    }
    function card(f) {
        const w = letter(f.who), o = other(w), l = f.feel && LEVELS[f.feel.l], el = document.createElement('div'); el.className = 'anger-entry'; el.dataset.who = w; el.dataset.id = f.id; const crack = line(f.id), u = ((f.feel && f.feel.u) || []).map(F.get).filter(Boolean);
        el.innerHTML = `<button type="button" class="anger-entry-delete" aria-label="Delete entry">${icon('close')}</button><div class="anger-entry-head">${l ? F.soft(F.get(l.face)) : `<span class="anger-entry-who-badge">${w}</span>`}<div><div class="anger-entry-who">${w} was upset</div><span class="anger-entry-date">${new Date(f.created_at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', ...(new Date(f.created_at).getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) })}</span></div></div>
            ${l ? `<p class="anger-entry-level">${l.say}</p>` : ''}${u.length ? `<div class="anger-entry-under">${u.map((m) => `<span>${F.soft(m)}${m.name}</span>`).join('')}</div>` : ''}${f.reason ? `<p class="anger-entry-reason">${escapeHtml(f.reason)}</p>` : ''}${f.reason_audio_url ? '<div class="voice-attachment anger-entry-reason-voice"></div>' : ''}<div class="anger-entry-reply-area"></div>
            <div class="anger-mend"><svg viewBox="0 0 300 48" preserveAspectRatio="none" aria-hidden="true"><path class="mend-crack" d="${crack.main}${crack.arms}"/><path class="mend-gold" pathLength="1" d="${crack.main}"/><path class="mend-gold is-arm" d="${crack.arms}"/></svg><div class="anger-mend-row"><span></span><button type="button"></button></div></div>`;
        list.append(el);

        /* making up: each taps once, and the crack is filled with gold */
        const box_ = el.querySelector('.anger-mend'), txt = box_.querySelector('span'), btn = box_.querySelector('button');
        function mend(now) {
            const my = 'peace_' + me().toLowerCase(), their = 'peace_' + other(me()).toLowerCase(), both = f.peace_j && f.peace_m; if (f.peace_j === undefined) { box_.classList.add('hidden'); return; }
            box_.classList.toggle('is-mended', !!both); box_.classList.toggle('is-new', !!both && !!now && !calm()); box_.classList.toggle('is-half', !both && !!(f[my] || f[their]));
            btn.classList.toggle('hidden', !!both); btn.classList.toggle('is-quiet', !!f[my]); btn.textContent = f[my] ? 'Take it back' : "We're okay now";
            txt.textContent = both ? `Made up on ${day(f.peace_j > f.peace_m ? f.peace_j : f.peace_m)}` : f[my] ? `Waiting for ${other(me())} to tap too` : f[their] ? `${other(me())} is ready to make up` : '';
            if (both && now) { haptic([12, 60, 12, 60, 30]); chime(); }
        }
        btn.addEventListener('click', async () => {
            if (!known()) { showToast('First choose who is using this device, in Settings.'); return; } const my = 'peace_' + me().toLowerCase(); btn.disabled = true;
            if (await change(f, { [my]: f[my] ? null : new Date().toISOString() })) { haptic(14); mend(true); } else showToast('That was not saved. Check your connection and tap again.', { type: 'error' }); btn.disabled = false;
        });
        mend(false); voices(f, el); answer(f, el, o); remover(f, el); return { f, mend };
    }
    function chime() { try { const a = d.audio(), t = a.currentTime; [523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => { const o = a.createOscillator(), g = a.createGain(), s = t + .25 + i * .2; o.type = 'sine'; o.frequency.value = hz; g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(.07, s + .02); g.gain.exponentialRampToValueAtTime(.0001, s + 1.3); o.connect(g); g.connect(a.destination); o.start(s); o.stop(s + 1.35); }); } catch (e) { /* silent */ } }

    function voices(f, el) {
        const b = el.querySelector('.anger-entry-reason-voice'); if (!b) return;
        (function put(v) { d.renderVoiceAttachment(b, v, (x) => d.removeVoiceWithUndo(b, x, { label: 'Voice message removed.', onConfirmRemove: async () => { if (!await change(f, { reason_audio_url: null, reason_audio_path: null })) { showToast('That voice was not removed. Check your connection.', { type: 'error' }); put(x); return; } if (x.path) supabase.storage.from(VOICES).remove([x.path]).catch(() => {}); }, onRestore: () => put(x) })); })({ url: f.reason_audio_url, path: f.reason_audio_path });
    }

    /* The talk under a fight. First the other one says something to cool you
       off, in words or voice; then you can answer. Each writes only their own
       side. Nothing leaves a box until Send is tapped, so one reply is one
       alert; until then the words wait here. */
    function answer(f, el, o) {
        const area = el.querySelector('.anger-entry-reply-area'), w = letter(f.who), again = () => answer(f, el, o), can = (x) => !known() || me() === x; area.innerHTML = '';
        const add = (html) => { const t = document.createElement('div'); t.innerHTML = html; const e = t.firstElementChild; area.append(e); return e; };
        const side = (from, key, hint) => {
            const T = key + '_text', U = key + '_audio_url', P = key + '_audio_path', id = f.id + key;
            const mic = (button) => d.createMiniVoiceRecorder({ button, onSaved: async ({ url, path }) => { if (!await change(f, { [U]: url, [P]: path })) { showToast('Your voice was not sent. Check your connection and record it again.', { type: 'error' }); return; } showToast('Voice message sent 💛'); haptic(12); again(); } });
            if (f[T] || f[U]) {
                const b = add(`<div class="anger-say" data-from="${from}"><span class="anger-say-from">${from}</span></div>`);
                if (f[T]) { const r = document.createElement('div'); r.className = 'anger-entry-reply-text-row'; r.innerHTML = `<p class="anger-entry-reply-text"></p>${can(from) ? `<button type="button" class="anger-entry-edit-btn" aria-label="Edit this message">${icon('pencil')}</button>` : ''}`; r.firstElementChild.textContent = f[T]; b.append(r); const x = r.querySelector('button'); if (x) x.addEventListener('click', () => write(b, true)); }
                if (f[U]) { const v = document.createElement('div'); v.className = 'voice-attachment'; b.append(v); d.renderVoiceAttachment(v, { url: f[U], path: f[P] }, (c) => d.removeVoiceWithUndo(v, c, { label: 'Voice message removed.', onConfirmRemove: async () => { if (!await change(f, { [U]: null, [P]: null })) showToast('That voice was not removed. Check your connection.', { type: 'error' }); else if (c.path) supabase.storage.from(VOICES).remove([c.path]).catch(() => {}); again(); }, onRestore: again })); if (!can(from)) { const x = v.querySelector('.voice-attachment-remove'); if (x) x.remove(); } }
                else if (can(from)) { const r = document.createElement('div'); r.className = 'anger-entry-add-voice-row'; r.innerHTML = '<button type="button" class="mini-mic-btn" aria-label="Add a voice message"></button><span>add your voice too</span>'; b.append(r); mic(r.firstElementChild); }
                if (!f[T] && can(from)) { const r = document.createElement('button'); r.type = 'button'; r.className = 'anger-add-words'; r.textContent = 'add words too'; r.addEventListener('click', () => write(b, false)); b.append(r); }
                return true;
            }
            if (!can(from)) return false;
            write(add('<div></div>'), false); return false;

            function write(at, editing) {
                const c = document.createElement('div'); c.className = 'anger-entry-reply-form'; const wide = editing || f[U];
                c.innerHTML = `<textarea maxlength="240" rows="2" aria-label="${escapeHtml(hint)}" placeholder="${escapeHtml(hint)}"></textarea><div class="anger-send-row">${wide ? '<button type="button" class="glass-soft-btn anger-edit-cancel">Cancel</button>' : '<button type="button" class="mini-mic-btn" aria-label="Record a voice message"></button>'}<button type="button" class="anger-send${editing ? ' anger-edit-save' : ''}" disabled>${icon(editing ? 'check' : 'send')}<span>${editing ? 'Save' : 'Send'}</span></button></div>`;
                at.replaceWith(c); const t = c.querySelector('textarea'), s = c.querySelector('.anger-send'), ready = () => { s.disabled = !t.value.trim() && !(editing && f[U]); };
                t.value = editing ? f[T] || '' : drafts.get(id) || ''; ready(); t.addEventListener('input', () => { if (!editing) drafts.set(id, t.value); ready(); }); if (wide) { t.focus({ preventScroll: true }); c.querySelector('.anger-edit-cancel').addEventListener('click', again); } else mic(c.querySelector('.mini-mic-btn'));
                s.addEventListener('click', async () => {
                    const v = t.value.trim(); if ((!v && !editing) || !supabase) return; s.disabled = t.disabled = true;
                    if (await change(f, { [T]: v || null })) { drafts.delete(id); haptic(12); if (!editing) showToast('Sent 💛'); again(); return; }
                    t.disabled = false; ready(); showToast(`That was not ${editing ? 'saved' : 'sent'}. Your words are still here, so check your connection and try again.`, { type: 'error', duration: 7000 });
                });
            }
        };
        const calmed = side(o, 'cooldown', 'Say something to help them cool down...');
        if (!calmed) { if (known() && me() === w) add('<p class="anger-entry-wait"></p>').textContent = `${o} can leave you something here.`; return; }
        if (f.answer_text !== undefined) side(w, 'answer', `Answer ${o}...`);
    }
    function remover(f, el) {
        el.querySelector('.anger-entry-delete').addEventListener('click', () => {
            if (!supabase) return; const next = el.nextSibling, was = loads; let undone = false; leaving.add(f.id); el.remove(); if (!list.children.length) say(NONE);
            const putBack = () => { leaving.delete(f.id); if (was !== loads) { if (!past.classList.contains('hidden')) load(); return; } say(''); list.insertBefore(el, next && next.parentNode === list ? next : null); };
            const timer = setTimeout(async () => { if (undone) return; try { const { error } = await supabase.from(TABLE).delete().eq('id', f.id); if (error) throw error; const v = [f.cooldown_audio_path, f.reason_audio_path, f.answer_audio_path].filter(Boolean); if (v.length) supabase.storage.from(VOICES).remove(v).then(() => {}, () => {}); leaving.delete(f.id); drafts.delete(f.id + 'cooldown'); drafts.delete(f.id + 'answer'); } catch (err) { console.error('Could not delete entry:', err); putBack(); showToast('That could not be removed, so it is back in the list.', { type: 'error' }); } }, 5000);
            showToast('Entry removed.', { actionLabel: 'Undo', duration: 5000, onAction: () => { undone = true; clearTimeout(timer); putBack(); } });
        });
    }

    /* once: entries written before everything was encrypted */
    window.migrateAngerLogToEncrypted = async (onProgress) => {
        if (!supabase) return; const { data, error } = await supabase.from(TABLE).select('*'); if (error) { console.error('Could not load fight history to encrypt', error); return; } const rows = data || [];
        const file = async (path) => { if (!path) return; const { data: u } = supabase.storage.from(VOICES).getPublicUrl(path), enc = await window.vaultEncryptBytes(new Uint8Array(await (await fetch(u.publicUrl)).arrayBuffer())), { error: e } = await supabase.storage.from(VOICES).update(path, new Blob([enc], { type: 'application/octet-stream' }), { contentType: 'application/octet-stream' }); if (e) throw e; };
        for (let i = 0; i < rows.length; i++) { const f = rows[i], up = {}; if (onProgress) onProgress(i + 1, rows.length); try { await file(f.reason_audio_path); await file(f.cooldown_audio_path); for (const k of ['reason', 'cooldown_text']) if (f[k]) up[k] = await window.vaultEncryptText(f[k]); if (Object.keys(up).length) await supabase.from(TABLE).update(up).eq('id', f.id); } catch (err) { console.error('Could not encrypt fight history entry', f.id, err); } }
    };

    paintLevel();
    return { setNotes, openHistory(id) { if (!document.body.classList.contains('fight-open')) reset(); openPast(id); } };
};
