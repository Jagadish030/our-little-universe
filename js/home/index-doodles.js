/* ─── Doodles ───
   One drawing table for all three ways of drawing (on your own, together
   live, or taking turns), the wall of finished doodles, and the full-size
   view where a doodle can be watched being drawn again. */
window.createOluDoodles = function createOluDoodles(d) {
    'use strict';
    const C = d.cards, L = window.OluLetters, B = window.OluBoard, Drafts = B.Drafts, { h, me, them, LETTER } = C, { icon, showToast, haptic, supabase } = d;
    const TABLE = 'doodles', BUCKET = 'doodles', RELAY = 'relay_doodle_state', $ = (id) => document.getElementById(id);
    const chooser = $('doodleModeChooser'), studio = $('doodleStudio'), form = $('doodleForm'), area = $('doodlesGalleryArea'), grid = $('doodlesGrid'), label = $('doodlesGridLabel'), favBtn = $('doodlesFavFilterBtn');
    const table = $('doodleTable'), stage = $('doodleStage'), toolBox = $('doodleTools'), cover = $('doodleCover'), coverText = $('doodleCoverText'), coverIcon = $('doodleCoverIcon'), fullBtn = $('doodleFullBtn'), statusEl = $('doodleStatus'), toggle = $('doodleAuthorToggle');
    const caption = $('doodleCaption'), mic = $('doodleCaptionMic'), voiceBox = $('doodleCaptionVoice'), photoBtn = $('doodlePhotoBtn'), photoOff = $('doodlePhotoOff'), laterBox = $('doodleLater'), pinBtn = $('doodleSubmitBtn'), relayRow = $('relayRow'), passBtn = $('relayPassBtn'), freshBtn = $('relayStartOverBtn');
    const MODES = {
        solo: { name: 'Solo', label: 'Solo doodles', doing: 'drawing a solo doodle', icon: 'palette', cover: 'Double tap to start drawing', pin: 'Pin this doodle' },
        duet: { name: 'Duet', label: 'Duet doodles', doing: 'drawing in Duet doodles', icon: 'duet', cover: 'Double tap to start drawing together', pin: 'Pin this doodle' },
        relay: { name: 'Relay', label: 'Relay doodles', doing: 'taking their turn in Relay doodles', icon: 'relay', cover: 'Double tap to start drawing', pin: 'Finish and pin it' }
    };

    /* ── files: everything goes up locked, and is opened here again ── */
    async function signed(path) { const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, d.signedUrlTtl); if (error || !data || !data.signedUrl) throw error || new Error('No address for that file'); return data.signedUrl; }
    async function openFile(path, mime) { const url = await signed(path); if (!C.vaultReady()) return url; try { return await window.decryptToObjectUrl(url, mime); } catch (e) { return url; /* kept from before everything was locked */ } }
    const picUrl = (path) => d.resolveCachedMediaUrl(path, () => openFile(path, window.mimeFromPath(path)).catch(() => null));
    const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('No answer from the server')), ms))]);
    async function putFile(path, blob) { const up = await window.vaultEncryptBlobForUpload(blob, blob.type || 'application/octet-stream'), bucket = supabase.storage.from(BUCKET), { error } = await within(bucket.upload(path, up.blob, { contentType: up.contentType }), 60000); if (error) throw error; return bucket.getPublicUrl(path).data.publicUrl; }
    async function pack(o) { const b = new Blob([JSON.stringify(o)]); return window.CompressionStream ? new Response(b.stream().pipeThrough(new CompressionStream('gzip'))).blob() : b; }
    async function unpack(path) {
        const url = await openFile(path, 'application/octet-stream'), buf = await (await fetch(url)).arrayBuffer(), u = new Uint8Array(buf); if (url.startsWith('blob:')) URL.revokeObjectURL(url);
        const text = u[0] === 0x1f && u[1] === 0x8b ? await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text() : new TextDecoder().decode(u); return JSON.parse(text);
    }
    function small(cv, max) { const k = Math.min(1, max / cv.width), c = document.createElement('canvas'); c.width = Math.round(cv.width * k); c.height = Math.round(cv.height * k); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, c.width, c.height); return c; }

    /* ═════════ the drawing table ═════════ */
    let mode = null, openId = 0, board = null, tools = null, live = null, drawing = false, busy = false, voice = null, author = localStorage.getItem(d.authorKey) === '2' ? 2 : 1, relay = null, relayBase = '', full = false, kitReady = false, loadingDoc = false;
    const pinnedHere = new Set(), later = C.schedule({ toggle: $('doodleScheduleToggle'), field: $('doodleScheduleField'), date: $('doodleScheduleDate'), hint: $('doodleScheduleHint') });
    const isPinned = (sheet) => pinnedHere.has(sheet) || items.some((x) => x.client_id === sheet), myTurn = () => !!relay && Number(relay.turn || 1) === me();
    const canDraw = () => drawing && !busy && !loadingDoc && (mode !== 'relay' || myTurn());

    async function ensureBoard() {
        await B.loadKit(); if (board) return;
        const cursor = h('span', { class: 'duet-heart hidden', 'aria-hidden': 'true', html: icon('heart-full') }, h('i', {}));
        board = B.make({
            stage, me, can: canDraw, say: (t) => showToast(t), tool: () => (tools ? tools.current() : { kind: 'pen', color: '#2B2B2B', size: 7, opacity: 1 }), send: (m) => { if (live) live.send(m); },
            onTap: () => {}, onPick: (c) => tools.picked(c), onStart: () => { if (tools) { tools.close(); if (canDraw()) tools.used(); } }, onChange: () => { if (tools) tools.sync(); changed(); }
        });
        board.lost = () => { if (live) live.hello(); }; board.padEl.append(cursor); board.heart = cursor;
        stage.addEventListener('pointermove', (e) => { if (!live || !canDraw()) return; const p = board.point(e); live.cursor(p[0] / 800, p[1] / 600); }); stage.addEventListener('pointerleave', () => { if (live) live.cursor(null); });
        tools = B.tools({ h, box: toolBox, board: () => board, say: (t) => showToast(t), stickersOn: () => true, blocked: () => false, pale: () => (document.body.classList.contains('dark-mode') ? '#F7EBEE' : '#4A3B36') }); kitReady = true;
    }
    /* the wheel still scrolls the page, unless the drawing is open full screen */
    stage.addEventListener('wheel', (e) => { if (!full && !e.ctrlKey) e.stopImmediatePropagation(); }, { capture: true });

    function setDrawing(on) {
        if (on && mode === 'relay' && !myTurn()) return; drawing = on; if (!on && board) { board.dropSel(true); if (tools) tools.close(); }
        document.body.classList.toggle('doodle-drawing', on || full); cover.classList.toggle('hidden', on); if (tools) tools.sync();
    }
    let lastTap = 0; const start = () => { if (!mode || loadingDoc) return; if (!kitReady) { openMode(mode); return; } if (mode === 'relay' && !myTurn()) { showToast(relay ? `It is ${LETTER(them())}'s turn. You will see it here as soon as they pass it on.` : 'The relay is still loading.'); return; } haptic(10); setDrawing(true); };
    cover.addEventListener('click', (e) => { if (e.detail === 0 || !kitReady || Date.now() - lastTap < 420) { lastTap = 0; start(); } else lastTap = Date.now(); });
    document.addEventListener('pointerdown', (e) => { if (drawing && !full && !e.target.closest('#doodleStudio, .toast, .undo-toast, [role=dialog]')) setDrawing(false); });
    const sayCover = (text, ic) => { coverText.textContent = text; coverIcon.innerHTML = icon(ic || MODES[mode].icon); };

    /* ── full screen: the same table, moved to the top of the page ── */
    const home = document.createComment('doodle table'); let savedScroll = 0;
    function goFull() {
        if (full || !mode) return; full = true; savedScroll = window.scrollY; table.before(home); document.body.append(table); table.classList.add('is-full'); document.documentElement.classList.add('doodle-full'); document.body.classList.add('doodle-drawing'); placeFull(); fullBtn.innerHTML = icon('shrink'); fullBtn.setAttribute('aria-label', 'Leave full screen'); fullBtn.title = 'Leave full screen';
        if (board) board.setZoom(1, 0, 0); d.openBackable('doodleFull', () => {
            full = false; home.replaceWith(table); table.classList.remove('is-full', 'side'); document.documentElement.classList.remove('doodle-full'); fullBtn.innerHTML = icon('expand'); fullBtn.setAttribute('aria-label', 'Full screen'); fullBtn.title = 'Full screen'; document.body.classList.toggle('doodle-drawing', drawing); window.scrollTo(0, savedScroll); if (board) board.setZoom(1, 0, 0); if (tools) tools.close();
        });
    }
    const placeFull = () => { if (full) { table.classList.toggle('side', innerWidth > innerHeight * 1.15); if (board) board.setZoom(1, 0, 0); } }; addEventListener('resize', placeFull);
    const leaveFull = () => { if (full) d.backableClose('doodleFull'); }; fullBtn.innerHTML = icon('expand'); fullBtn.addEventListener('click', (e) => { e.stopPropagation(); if (full) leaveFull(); else { goFull(); if (kitReady && !loadingDoc && (mode !== 'relay' || myTurn())) setDrawing(true); } });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && full && !e.defaultPrevented && !(board && (board.sel || board.lasso)) && toolBox.querySelector('.tray.hidden')) { e.stopPropagation(); leaveFull(); } });

    /* ── drafts: whatever you leave unfinished is still there next time ── */
    let keepT = 0; const key = () => mode + '-' + me();
    function changed() {
        if (!board || loadingDoc || !mode) return; photoOff.classList.toggle('hidden', !board.photo || (mode === 'relay' && relayLocked())); photoBtn.querySelector('span').textContent = board.photo ? 'Change the photo' : 'Draw on a photo'; clearTimeout(keepT); keepT = setTimeout(keep, 1200);
    }
    const relayLocked = () => board.steps.some((s) => s.lock) || !!relayBase;
    function keep() {
        clearTimeout(keepT); if (!board || !mode || loadingDoc || busy) return Promise.resolve(); const k = key(), doc = board.doc(), when = later.get(), text = caption.value;
        if (mode === 'relay') { if (!myTurn()) return Promise.resolve(); doc.steps = doc.steps.filter((s) => !s.lock); if (relayBase) doc.photo = null; }
        const nothing = !doc.steps.length && !doc.photo && !text.trim() && !voice; return (nothing ? Drafts.del(k) : Drafts.put(k, { doc, base: relayBase, caption: text, voice, ...when })).catch((e) => console.warn('draft', e));
    }
    document.addEventListener('visibilitychange', () => { if (document.hidden && mode) keep(); }); addEventListener('pagehide', () => { if (mode) keep(); }); caption.addEventListener('input', changed); laterBox.addEventListener('change', changed);
    function fillForm(v) { caption.value = (v && v.caption) || ''; voice = (v && v.voice) || null; showVoice(); later.set(v && v.date && v.date > C.dayKey() ? v : null); }

    const showVoice = () => d.renderVoiceAttachment(voiceBox, voice ? { url: voice.url, path: voice.path } : null, (v) => { voice = null; C.dropFile(v && v.path); changed(); });
    d.createMiniVoiceRecorder({ button: mic, onSaved: async (v) => { voice = v; showVoice(); changed(); showToast('Voice caption added. Pin the doodle to keep it.'); haptic(12); } });
    function setAuthor(k, save) { author = Number(k) === 2 ? 2 : 1; if (save) localStorage.setItem(d.authorKey, String(author)); toggle.dataset.author = String(author); toggle.setAttribute('aria-label', `By ${LETTER(author)}. Tap to switch`); } toggle.addEventListener('click', () => setAuthor(author === 1 ? 2 : 1, true)); setAuthor(author);

    /* ── opening one of the three ── */
    async function openMode(m) {
        if (m === 'relay' && !d.getIdentity()) { d.showIdentityPicker(); return; } const id = ++openId, M = MODES[m]; mode = m; loadingDoc = true; chooser.classList.add('hidden'); studio.classList.remove('hidden'); area.classList.remove('hidden'); studio.dataset.mode = m; $('doodleModeName').textContent = M.name; label.textContent = M.label; pinBtn.querySelector('span').textContent = M.pin;
        toggle.classList.toggle('hidden', m === 'relay'); laterBox.classList.toggle('hidden', m !== 'solo'); relayRow.classList.toggle('hidden', m !== 'relay'); d.setMyActivity(M.doing); setDrawing(false); status(m === 'solo' ? '' : 'Connecting...'); sayCover('Getting the paper ready...'); cover.classList.add('is-waiting'); fillForm(null); shuffleOrder = null; render(); if (phase === 'idle' || phase === 'error') load();
        try { await ensureBoard(); } catch (e) { console.error(e); if (id !== openId) return; loadingDoc = false; cover.classList.remove('is-waiting'); sayCover('The drawing tools did not load. Double tap to try again.', 'refresh'); return; }
        if (id !== openId) return; await board.loadDoc(null); if (m === 'relay') { watchRelay(); await loadRelay(id); return; }
        const v = await Drafts.get(key()); if (id !== openId) return; fillForm(v); if (v && v.doc && !isPinned(v.doc.sheet)) await board.loadDoc(v.doc); if (id !== openId) return; loadingDoc = false; cover.classList.remove('is-waiting'); sayCover(M.cover); changed(); if (m === 'duet') startDuet();
    }
    function closeMode() { if (!mode) return; keep(); openId++; setDrawing(false); leaveFull(); if (live) { live.stop(); live = null; } if (board) board.heart.classList.add('hidden'); mode = null; studio.classList.add('hidden'); area.classList.add('hidden'); if (tools) tools.close(); if (board) { loadingDoc = true; board.loadDoc(null); } }
    const status = (t, on) => { statusEl.textContent = t; statusEl.classList.toggle('hidden', !t); statusEl.classList.toggle('live', !!on); };

    /* ── duet ── */
    let heartT = 0;
    function startDuet() {
        if (live) live.stop(); const other = LETTER(them());
        live = B.live({
            supabase, board: () => board, me: me(), pinned: isPinned, say: (t) => showToast(t),
            onState: ({ status: s, others, whos }) => { if (mode !== 'duet') return; if (s === 'on' && others) status(whos.includes(them()) || !whos.length ? `${other} is here. You both see every line as it is drawn.` : 'Open on another device too', true); else status({ on: `Waiting for ${other}. You can start drawing already.`, joining: 'Connecting...', lost: 'Connection lost. Your drawing is safe, trying again...', off: 'Not connected. Your drawing is still kept here.' }[s] || ''); },
            onCursor: (x, y) => { const c = board.heart; clearTimeout(heartT); if (x === null) { c.classList.add('hidden'); return; } c.querySelector('i').textContent = other; c.className = 'duet-heart who-' + them(); c.style.left = x * 100 + '%'; c.style.top = y * 100 + '%'; heartT = setTimeout(() => c.classList.add('hidden'), 4000); },
            onNew: (m) => { if (m.old) pinnedHere.add(m.old); fillForm(null); showToast(`${other} pinned your duet. Here is a new page.`); load(); }
        }); live.start();
    }

    /* ── relay: one page, one person at a time ── */
    let relayCh = null; const baseOf = (r) => (r ? r.steps_path || r.storage_path || r.sheet || '' : '');
    function watchRelay() { if (relayCh || !supabase) return; relayCh = supabase.channel('relay-doodle-live').on('postgres_changes', { event: '*', schema: 'public', table: RELAY, filter: 'id=eq.1' }, () => { if (mode === 'relay' && !busy) loadRelay(openId, true); }).subscribe(); }
    async function readRelay() { const { data, error } = await within(supabase.from(RELAY).select('*').eq('id', 1).maybeSingle(), 20000); if (error) throw error; if (data) return data; const row = { id: 1, image_url: null, turn: me() }, made = await supabase.from(RELAY).upsert(row); if (made.error) throw made.error; return row; }
    async function loadRelay(id, arrived) {
        try {
            const row = await readRelay(); if (id !== openId || mode !== 'relay') return; const same = arrived && relay && baseOf(row) === relayBase && Number(row.turn) === Number(relay.turn); if (same) { relay = row; return; } /* nothing about the page changed, so your lines stay */
            const was = relay; if (drawing) await keep(); loadingDoc = true; let doc = null; if (row.steps_path) doc = await unpack(row.steps_path); else if (row.storage_path || row.image_url) { const url = row.storage_path ? await picUrl(row.storage_path) : row.image_url; if (!url) throw new Error('The page could not be opened'); const blob = await B.shrink(url, 1600, .92); doc = { steps: [], photo: blob ? await B.dataUrl(blob) : null, photoAt: 1 }; }
            if (id !== openId) return; relay = row; relayBase = baseOf(row); if (doc) { doc.gone = []; if (row.sheet) doc.sheet = row.sheet; } await board.loadDoc(doc, true); let v = null; if (myTurn()) { v = await Drafts.get(key()); if (id !== openId) return; if (v && v.base === relayBase && v.doc && !isPinned(v.doc.sheet)) { v.doc.sheet = board.sheet; if (relayBase) { v.doc.photo = null; v.doc.photoAt = 0; } await board.mergeDoc(v.doc); } } fillForm(v);
            loadingDoc = false; showRelay(); if (arrived && was && myTurn() && Number(was.turn) !== me()) { cover.classList.add('hidden'); await L.slide(stage, flat(), false); if (!drawing) cover.classList.remove('hidden'); showToast(`${LETTER(them())} passed the page to you.`); haptic(16); }
        } catch (e) { console.error('Could not load the relay', e); if (id !== openId) return; loadingDoc = false; cover.classList.remove('is-waiting'); if (!relay) { kitReady = false; sayCover('The relay page did not load. Double tap to try again.', 'refresh'); status('Not connected'); kitReady = !!board; retryRelay = true; } else showToast('The relay page could not be refreshed.', { type: 'error' }); }
    }
    let retryRelay = false; cover.addEventListener('click', () => { if (retryRelay && mode === 'relay') { retryRelay = false; cover.classList.add('is-waiting'); sayCover('Getting the paper ready...'); loadRelay(openId); } });
    const flat = () => { const c = document.createElement('canvas'); c.width = 1600; c.height = 1200; const x = c.getContext('2d'); x.drawImage(board.bg, 0, 0, 1600, 1200); x.drawImage(board.inkCv, 0, 0, 1600, 1200); return c; };
    function showRelay() {
        const mine = myTurn(), begun = !!relayBase, other = LETTER(them()); cover.classList.remove('is-waiting'); if (!mine) setDrawing(false); status(mine ? (begun ? `Your turn. Add your part, then pass it to ${other}.` : `A clean page. Start something for ${other} to continue.`) : `${other} has the page now. You will see it here when they pass it on.`, mine);
        sayCover(mine ? MODES.relay.cover : `It is ${other}'s turn`, mine ? 'relay' : 'hourglass'); passBtn.disabled = pinBtn.disabled = freshBtn.disabled = !mine; freshBtn.classList.toggle('hidden', !begun && !board.steps.length); passBtn.querySelector('span').textContent = 'Pass it to ' + other; photoBtn.disabled = !mine || begun; tools.sync(); changed();
    }
    const RELAY_BLANK = { image_url: null, storage_path: null, steps_path: null, sheet: null };
    /* only the person whose turn it is can move the relay on */
    async function moveRelay(values) { const { data, error } = await within(supabase.from(RELAY).update({ ...values, updated_at: new Date().toISOString() }).eq('id', 1).eq('turn', me()).select(), 25000); if (error) throw error; return data && data[0]; }
    const lateRelay = async () => { showToast('The page had already moved on. Here is the newest one.', { type: 'error' }); await loadRelay(openId); };
    const setBusy = (on, btn, text) => { busy = on; [pinBtn, passBtn, freshBtn, photoBtn].forEach((b) => { b.disabled = on; }); form.classList.toggle('is-busy', on); if (btn) { const s = btn.querySelector('span'); if (on) { btn.dataset.was = s.textContent; s.textContent = text; } else if (btn.dataset.was) s.textContent = btn.dataset.was; } };
    passBtn.addEventListener('click', async () => {
        if (busy || loadingDoc || mode !== 'relay' || !myTurn()) return; board.dropSel(true); if (!board.steps.some((s) => !s.lock && !['board', 'clear'].includes(s.n)) && !(board.photo && !relayBase)) { showToast('Add something of your own first, then pass it on.'); return; }
        const id = openId; keep(); setDrawing(false); setBusy(true, passBtn, 'Passing it on...'); haptic(15); let moved = null, late = false; const next = them();
        try { const doc = board.doc(), cv = await B.picture(doc, 2), base = `relay-${Date.now()}-${B.uid().slice(0, 8)}`, blob = await B.toBlob(cv, .92), pic = `${base}.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`, steps = `${base}.steps`; doc.gone = []; const [url] = await Promise.all([putFile(pic, blob), putFile(steps, await pack(doc))]); moved = await moveRelay({ image_url: url, storage_path: pic, steps_path: steps, sheet: doc.sheet, turn: next, last_editor: me() }); late = !moved; }
        catch (e) { console.error(e); showToast('It was not passed on. Your drawing is safe here, so check your connection and try again.', { type: 'error', duration: 8000 }); }
        setBusy(false, passBtn); if (id !== openId) return; if (moved) { await Drafts.del(key()); cover.classList.add('hidden'); await L.slide(stage, flat(), true); cover.classList.remove('hidden'); relay = moved; relayBase = baseOf(moved); board.steps.forEach((s) => { s.lock = 1; }); fillForm(null); showToast(`Passed to ${LETTER(next)}.`); } showRelay(); if (late) await lateRelay();
    });
    let sure = 0; const unsure = () => { clearTimeout(sure); sure = 0; freshBtn.querySelector('span').textContent = 'Start a clean page'; freshBtn.classList.remove('is-sure'); };
    freshBtn.addEventListener('click', async () => {
        if (busy || !myTurn()) return; if (!sure) { freshBtn.querySelector('span').textContent = 'Tap again to start clean'; freshBtn.classList.add('is-sure'); sure = setTimeout(unsure, 3500); return; } unsure(); const old = relay, mine = board.doc(); setBusy(true); let ok = false;
        try { ok = !!(await moveRelay({ ...RELAY_BLANK, last_editor: null, turn: me() })); } catch (e) { console.error(e); } setBusy(false); if (!ok) { showToast('That did not work. The page is still there.', { type: 'error' }); showRelay(); return; }
        await Drafts.del(key()); relay = { ...relay, ...RELAY_BLANK }; relayBase = ''; await board.loadDoc(null); fillForm(null); showRelay();
        showToast('A clean page. The old one was put away.', { actionLabel: 'Undo', duration: 9000, onAction: async () => { try { const row = await moveRelay({ image_url: old.image_url, storage_path: old.storage_path, steps_path: old.steps_path || null, sheet: old.sheet || null, last_editor: old.last_editor, turn: me() }); if (!row) throw new Error('moved on'); mine.steps = mine.steps.filter((s) => !s.lock); if (baseOf(old)) mine.photo = null; await Drafts.put('relay-' + me(), { doc: mine, base: baseOf(old) }); if (mode === 'relay') await loadRelay(openId); } catch (e) { showToast('The old page could not be brought back, because the relay has moved on.', { type: 'error' }); } } });
    });

    /* ── pinning ── */
    form.addEventListener('submit', async (e) => {
        e.preventDefault(); if (busy || loadingDoc || !mode || !board) return; if (!supabase) return; if (mode === 'relay' && !myTurn()) { showToast(`It is ${LETTER(them())}'s turn, so only they can finish it now.`); return; } board.dropSel(true); if (board.cur) board.end();
        if (!board.hasInk()) { showToast('The page is still empty. Draw something first.'); return; } const when = mode === 'solo' ? later.get() : { date: null, hint: null }; if (when.date && when.date <= C.dayKey()) { showToast('Pick a day after today for a doodle that opens later.', { type: 'error' }); return; }
        const id = openId, m = mode, who = m === 'relay' ? me() : author, doc = board.doc(), sheet = doc.sheet, have = doc.steps.map((s) => s.id), text = caption.value.trim(), v = voice; keep(); setBusy(true, pinBtn, 'Pinning...'); haptic(15); let it = null;
        try {
            const cv = await B.picture(doc, 2), [blob, tiny] = await Promise.all([B.toBlob(cv, .92), B.toBlob(small(cv, 640), .82)]), base = `${Date.now()}-${B.uid()}`, ext = (b) => (b.type === 'image/webp' ? 'webp' : 'jpg'), pic = `${base}.${ext(blob)}`, thumb = `${base}-s.${ext(tiny)}`, steps = `${base}.steps`;
            const [url] = await Promise.all([putFile(pic, blob), putFile(thumb, tiny), putFile(steps, await pack({ v: 1, photo: doc.photo, steps: doc.steps }))]);
            const row = await C.lockText({ caption: text || null, unlock_hint: when.hint }), values = { ...row, image_url: url, storage_path: pic, thumb_path: thumb, replay_path: steps, voice_url: v ? v.url : null, voice_path: v ? v.path : null, author: who, mode: m, seen_by_j: who === 1, seen_by_m: who === 2, unlock_date: when.date };
            let { data, error } = await within(supabase.from(TABLE).insert({ ...values, client_id: sheet }).select().single(), 25000); if (error && error.code === '23505') ({ data, error } = await within(supabase.from(TABLE).update(values).eq('client_id', sheet).select().single(), 25000)); if (error) throw error; if (!data) throw new Error('Not stored'); it = await C.openRow(data);
        } catch (err) { console.error('Could not pin the doodle', err); showToast('Your doodle was not pinned. It is safe here, so check your connection and try again.', { type: 'error', duration: 8000 }); setBusy(false, pinBtn); if (id === openId && m === 'relay') showRelay(); return; }
        pinnedHere.add(sheet); await Drafts.del(m + '-' + me()); let moved = true; if (m === 'relay') { try { const row = await moveRelay({ ...RELAY_BLANK, last_editor: null, turn: me() }); moved = !!row; if (row && id === openId) { relay = row; relayBase = ''; } } catch (err) { moved = false; } }
        setBusy(false, pinBtn); if (id === openId) { setDrawing(false); leaveFull(); if (m === 'relay') await board.loadDoc(null); else { await board.turnPage(have, B.uid()); if (live) live.send({ k: 'new', old: sheet, have, sheet: board.sheet }); } fillForm(null); if (m === 'relay') { showRelay(); if (!moved) showToast('Pinned, but the relay page could not be cleared yet.', { type: 'error' }); } keep(); }
        const old = items.find((x) => x.id === it.id); if (old) Object.assign(old, it); else items.unshift(it); if (id !== openId) return; query = $('doodlesSearchInput').value = ''; if (favOnly) flipFav(); render(); const c = cards.get(it.id); if (moved) showToast(when.date ? `Wrapped up. It opens ${C.opensOn(when.date)}.` : 'Doodle pinned.'); if (c) { c.el.scrollIntoView({ block: 'center', behavior: C.calm() ? 'auto' : 'smooth' }); await L.wait(C.calm() ? 0 : 320); await L.pinUp(c.el, c.pin); }
    });

    /* ── a photo under the drawing ── */
    async function usePhoto(src) { const ok = await (async () => { try { const blob = await B.shrink(src, 1400, .84); return blob && board.setPhoto(await B.dataUrl(blob)); } catch (e) { console.error(e); return false; } })(); showToast(ok ? 'The photo is under your drawing now.' : 'That photo could not be used.', ok ? {} : { type: 'error' }); }
    const pickFile = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', tabindex: -1, 'aria-hidden': 'true', onchange: async () => { const f = pickFile.files[0]; pickFile.value = ''; if (!f) return; closePicker(); const url = URL.createObjectURL(f); await usePhoto(url); URL.revokeObjectURL(url); } }); studio.append(pickFile);
    let picker = null; const closePicker = () => { if (picker) d.backableClose('doodlePhoto'); };
    photoBtn.addEventListener('click', () => {
        if (!board || loadingDoc || busy || picker) return; const list = d.photos().filter((p) => p.src && !/\.(mp4|webm|mov|m4v)$/i.test(p.path || '')).slice().reverse(), gridEl = h('div', { class: 'pick-grid' }); let shown = 0;
        const more = () => { list.slice(shown, shown + 30).forEach((p) => gridEl.append(h('button', { type: 'button', 'aria-label': 'Draw on: ' + (p.caption || 'photo'), onclick: async () => { closePicker(); let src = p.src, own = ''; if (!src.startsWith('blob:') && !src.startsWith('data:')) { try { own = src = URL.createObjectURL(await (await fetch(src)).blob()); } catch (e) { /* shown as it is */ } } await usePhoto(src); if (own) URL.revokeObjectURL(own); } }, h('img', { src: p.src, alt: '', loading: 'lazy', decoding: 'async' })))); shown += 30; moreBtn.classList.toggle('hidden', shown >= list.length); }, moreBtn = h('button', { type: 'button', class: 'tool-btn', text: 'Show more photos', onclick: () => more() });
        picker = h('div', { class: 'pick', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Choose a photo to draw on', onclick: (e) => { if (e.target === picker) closePicker(); } }, h('div', { class: 'pick-card' }, h('div', { class: 'pick-head' }, h('b', { text: 'Choose a photo to draw on' }), h('button', { type: 'button', class: 'reader-x', 'aria-label': 'Close', html: icon('close'), onclick: closePicker })), h('button', { type: 'button', class: 'tool-btn pick-own', html: icon('image'), onclick: () => pickFile.click() }, 'From this device'), list.length ? gridEl : h('p', { text: 'No photos have loaded on the page yet.' }), moreBtn)); more(); document.body.append(picker);
        const esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); closePicker(); } }; document.addEventListener('keydown', esc, true); d.openBackable('doodlePhoto', () => { document.removeEventListener('keydown', esc, true); if (picker) picker.remove(); picker = null; });
    });
    photoOff.addEventListener('click', () => { if (board && !busy) { board.setPhoto(null); showToast('Photo removed. Your drawing is still there.'); } });

    /* ═════════ the wall ═════════ */
    let items = [], phase = 'idle', query = '', sort = 'newest', favOnly = false, shuffleOrder = null; const cards = new Map(), leaving = new Map(), seenKey = (who) => 'seen_by_' + LETTER(who).toLowerCase(), modeOf = (x) => (MODES[x.mode] ? x.mode : 'solo'), mine = (x) => Number(x.author || 1) === me();
    const isGift = (x) => !!x.unlock_date && !C.isLocked(x) && !mine(x) && !x[seenKey(me())], merge = (old, row) => { for (const [k, v] of Object.entries(row)) if (v !== undefined) old[k] = v; };
    async function load() {
        if (!supabase) return; if (phase !== 'ready') { phase = 'loading'; render(); }
        try { const { data, error } = await supabase.from(TABLE).select('*').order('created_at', { ascending: false }); if (error) throw error; const rows = []; for (const r of data || []) { try { rows.push(await C.openRow(r)); } catch (e) { console.error('Could not open a doodle', r && r.id, e); } } const was = new Map(items.map((x) => [x.id, x])); items = rows.filter((r) => !leaving.has(r.id)).map((r) => { const o = was.get(r.id); if (!o) return r; merge(o, r); return o; }); phase = 'ready'; render(); badges(); clearTimeout(thumbT); thumbT = setTimeout(makeThumbs, 9000); }
        catch (e) { console.error('Could not load doodles:', e); if (phase !== 'ready') { phase = 'error'; render(); } else showToast('Could not refresh the doodles.', { type: 'error' }); }
    }
    async function came(p) {
        if (phase !== 'ready') return; if (p.eventType === 'DELETE') { const id = p.old && p.old.id; if (id && !leaving.has(id)) { items = items.filter((x) => x.id !== id); render(); badges(); } return; } const raw = p.new; if (!raw || !raw.id || leaving.has(raw.id) || (busy && board && raw.client_id === board.sheet)) return; const row = await C.openRow({ ...raw }), old = items.find((x) => x.id === row.id);
        if (!old) { items.unshift(row); items.sort((a, b) => (a.created_at < b.created_at ? 1 : -1)); render(); badges(); const c = cards.get(row.id); if (c && c.el.isConnected && !drawing) L.pinUp(c.el, c.pin); return; }
        const was = C.get(old, them(), 'reaction'); merge(old, row); const c = cards.get(old.id), now = C.get(old, them(), 'reaction'); if (c) c.refresh(); if (c && now && now !== was) C.pop(c.el.querySelector(`.rx-chip[data-who="${them()}"]`));
    }
    if (supabase) supabase.channel('doodles-wall').on('postgres_changes', { event: '*', schema: 'public', table: TABLE }, came).subscribe();
    let dayWas = C.dayKey(); setInterval(() => { if (C.dayKey() !== dayWas) { dayWas = C.dayKey(); if (phase === 'ready') { cards.clear(); render(); badges(); } } }, 30000);
    function badges() { for (const [m, id] of [['solo', 'doodleSoloModeCloud'], ['duet', 'doodleDuetModeCloud'], ['relay', 'doodleRelayModeCloud']]) { const el = $(id); if (el) el.classList.toggle('show', !!d.getIdentity() && items.some((x) => modeOf(x) === m && !mine(x) && !x[seenKey(me())] && !C.isLocked(x) && x.created_at > d.launchAt)); } }
    function visible() {
        let l = items.filter((x) => modeOf(x) === mode); if (favOnly) l = l.filter((x) => x.favorite); const q = query.trim().toLowerCase(); if (q) l = l.filter((x) => !C.isLocked(x) && !isGift(x) && `${x.caption || ''} ${x.reply || ''} ${x.author_reply || ''}`.toLowerCase().includes(q)); if (sort === 'oldest') l.reverse();
        if (sort === 'shuffle') { if (!shuffleOrder) shuffleOrder = C.shuffled(items.map((x) => x.id)); l.sort((a, b) => shuffleOrder.indexOf(a.id) - shuffleOrder.indexOf(b.id)); } return l;
    }
    function render() {
        if (!mode) return; if (phase === 'loading' || phase === 'idle') { grid.replaceChildren(...[0, 1, 2].map(() => h('div', { class: 'doodle-wrap', 'aria-hidden': 'true' }, h('div', { class: 'skeleton skeleton-doodle' })))); return; }
        if (phase === 'error') { grid.replaceChildren(h('div', { class: 'wall-say' }, h('p', { text: 'The doodles could not be loaded. Check your connection.' }), h('button', { type: 'button', class: 'tool-btn', text: 'Try again', onclick: load }))); return; }
        const all = new Set(items.map((x) => x.id)); for (const id of Array.from(cards.keys())) if (!all.has(id)) cards.delete(id); const list = visible(); if (!list.length) { grid.replaceChildren(h('div', { class: 'wall-say' }, h('p', { text: query.trim() ? 'No doodle matches that search.' : favOnly ? 'No favorite doodles here yet. Tap the heart on one to keep it.' : { solo: 'No solo doodles yet. Draw the first one above.', duet: 'No duet doodles yet. Draw the first one together above.', relay: 'No finished relay pages yet. Start one above and pass it on.' }[mode] }))); return; }
        C.arrange(grid, list.map((x) => { let c = cards.get(x.id); if (!c || c.x !== x) cards.set(x.id, c = card(x)); else c.refresh(); return c.el; }));
    }
    const near = 'IntersectionObserver' in window ? new IntersectionObserver((l) => l.forEach((e) => { if (e.isIntersecting) { near.unobserve(e.target); e.target._load(); } }), { rootMargin: '400px' }) : null;

    function card(x) {
        const who = Number(x.author || 1), locked = C.isLocked(x), el = h('div', { class: 'doodle-wrap' + (locked ? ' is-locked' : ''), 'data-id': x.id }), pin = L.pin(); el.style.setProperty('--nt', C.tilt(x.id, 2.2).toFixed(1) + 'deg'); const out = h('button', { type: 'button', class: 'doodle-remove', 'aria-label': 'Remove doodle', html: icon('close'), onclick: (e) => { e.stopPropagation(); remove(x); } });
        if (locked) { const g = L.gift('Opens ' + C.opensOn(x.unlock_date), x.unlock_hint || ''); g.addEventListener('click', () => { if (!C.calm()) g.querySelector('.gift-bow').animate([{ rotate: '0deg' }, { rotate: '-5deg' }, { rotate: '5deg' }, { rotate: '0deg' }], { duration: 340 }); showToast(`This doodle opens ${C.opensOn(x.unlock_date)}.`); }); el.append(h('div', { class: 'doodle-face doodle-front' }, out, h('div', { class: 'doodle-image-wrap' }, g), h('div', { class: 'doodle-caption-preview', text: mine(x) ? 'Your surprise is waiting' : `A surprise from ${LETTER(who)}` }), h('div', { class: 'doodle-foot' }, C.badge('doodle-author-badge', who), h('span', { class: 'doodle-date', text: C.fmtDate(x.created_at) }))), pin); return { el, x, pin, refresh() {} }; }
        const flip = h('div', { class: 'doodle-flip', tabindex: 0, role: 'button', 'aria-label': 'Turn the doodle over to react or reply' }), fav = h('button', { type: 'button', class: 'doodle-fav', 'aria-label': 'Favorite' }), img = h('img', { class: 'doodle-image', alt: 'Doodle' + (x.caption && !isGift(x) ? ': ' + x.caption : ''), decoding: 'async' }), slot = h('div', { class: 'rx-slot' }), frame = h('div', { class: 'doodle-image-wrap is-loading' }, img), cap = h('div', { class: 'doodle-caption-preview' }), foot = h('div', { class: 'doodle-foot' });
        img.onload = () => frame.classList.remove('is-loading'); frame._load = async () => { const url = (await picUrl(x.thumb_path || x.storage_path)) || (x.thumb_path && await picUrl(x.storage_path)) || x.image_url; if (url) img.src = url; }; img.onerror = () => { frame.classList.remove('is-loading'); frame.classList.add('is-missing'); }; if (near) near.observe(frame); else frame._load(); let gift = null;
        const frameButtons = () => { frame.append(h('button', { type: 'button', class: 'frame-btn frame-big', 'aria-label': 'See it full size', title: 'See it full size', html: icon('expand'), onclick: (e) => { e.stopPropagation(); view(x); } })); if (x.replay_path) frame.append(h('button', { type: 'button', class: 'frame-btn frame-play', 'aria-label': 'Watch it being drawn', title: 'Watch it being drawn', html: icon('play'), onclick: (e) => { e.stopPropagation(); view(x, true); } })); };
        if (isGift(x)) { gift = L.gift(`From ${LETTER(who)}, for today`, 'Tap to open it', true); gift.addEventListener('click', async (e) => { e.stopPropagation(); if (gift.dataset.on) return; gift.dataset.on = 1; haptic(14); await L.untie(gift); gift = null; const patch = { [seenKey(me())]: true }; Object.assign(x, patch); frameButtons(); drawFront(); badges(); C.hearts(frame, 7); if (!await C.save(TABLE, x, patch)) setTimeout(() => C.save(TABLE, x, patch), 6000); }); frame.append(gift); }
        else {
            frameButtons();
            d.wireNewItemCloud(el, x, { seenField: seenKey(me()), scope: 'doodles', onMarkSeen: () => { const patch = { [seenKey(me())]: true }; Object.assign(x, patch); C.save(TABLE, x, patch); badges(); } });
        }
        const drawFront = () => {
            fav.innerHTML = icon(x.favorite ? 'heart-full' : 'heart'); fav.classList.toggle('on', !!x.favorite); fav.setAttribute('aria-pressed', String(!!x.favorite)); cap.textContent = gift ? 'A surprise for you' : x.caption || ''; cap.classList.toggle('hidden', !cap.textContent); slot.replaceChildren(gift ? '' : C.strip(TABLE, x, () => open()));
            foot.replaceChildren(...[C.badge('doodle-author-badge', who), x.voice_url && !gift ? C.voiceBtn(x.voice_url, x.voice_path, 'Play the voice caption') : null, ...[them(), me()].map((w) => (C.get(x, w, 'reply_audio_url') ? C.voiceBtn(C.get(x, w, 'reply_audio_url'), C.get(x, w, 'reply_audio_path'), `Play the voice reply from ${LETTER(w)}`) : null)), h('span', { class: 'doodle-date', text: C.fmtDate(x.created_at) })].filter(Boolean));
        };
        const changedFront = () => drawFront(), open = () => { if (!gift) flip.classList.add('flipped'); }, close = () => { flip.classList.remove('flipped'); panels.classList.remove('showing-reply'); }, turn = () => (flip.classList.contains('flipped') ? close() : open());
        const pick = C.picker(TABLE, x, 'doodle-reaction-picker', (r) => { changedFront(); if (r) C.pop(slot.querySelector(`.rx-chip[data-who="${me()}"]`)); }), theirs = C.theirReply(x), reply = C.replyBox(TABLE, x, 'doodle-reply-input', changedFront), vr = C.voiceReply(TABLE, x, 'doodle-reply-voice', changedFront); let capEdit = null;
        if (mine(x) || modeOf(x) !== 'solo') { capEdit = h('textarea', { class: 'doodle-caption-edit', maxlength: 200, rows: 1, placeholder: 'Add a caption...', 'aria-label': 'Caption', onclick: (e) => e.stopPropagation() }); capEdit.value = x.caption || ''; C.autosave(capEdit, (v) => { x.caption = v; drawFront(); return C.save(TABLE, x, { caption: v }); }, 'The caption'); }
        const act = (ic, name, fn) => h('button', { type: 'button', class: 'card-act', html: icon(ic), 'aria-label': name, title: name, onclick: (e) => { e.stopPropagation(); fn(); } }), backBtn = (fn) => h('button', { type: 'button', class: 'note-flip-back-btn', html: icon('back'), onclick: (e) => { e.stopPropagation(); fn(); } }, 'Back');
        const panels = h('div', { class: 'back-panels' }, h('div', { class: 'back-panels-track' }, h('div', { class: 'back-panel back-panel-main' }, capEdit, theirs.el, reply.el, pick.el, h('div', { class: 'card-acts' }, backBtn(close), act('download', 'Save the picture', () => download(x)), act('mic', 'Voice reply', () => panels.classList.add('showing-reply')))), h('div', { class: 'back-panel back-panel-reply' }, h('div', { class: 'voice-reply-solo' }, vr.mic, h('span', { class: 'voice-reply-hint', text: 'Record a voice reply' })), vr.box, h('div', { class: 'card-acts' }, backBtn(() => panels.classList.remove('showing-reply'))))));
        flip.append(h('div', { class: 'doodle-face doodle-front' }, fav, out, frame, slot, cap, foot), h('div', { class: 'doodle-face doodle-back' }, panels)); el.append(flip, pin);
        flip.addEventListener('click', (e) => { if (!gift && !e.target.closest('button,textarea,input,.voice-attachment,.voice-player,.rx-chip,.doodle-reaction-picker,.their-reply')) turn(); }); flip.addEventListener('keydown', (e) => { if (!gift && (e.key === 'Enter' || e.key === ' ') && e.target === flip) { e.preventDefault(); turn(); } });
        fav.addEventListener('click', async (e) => { e.stopPropagation(); x.favorite = !x.favorite; drawFront(); if (x.favorite) { C.hearts(fav); haptic(10); } if (await C.saveOrSay(TABLE, x, { favorite: x.favorite }, 'That favorite') && favOnly) render(); });
        drawFront(); return { el, x, pin, open, reply: reply.el, refresh() { drawFront(); pick.sync(); theirs.sync(); reply.sync(); vr.sync(); if (capEdit && document.activeElement !== capEdit && !capEdit.classList.contains('not-saved')) capEdit.value = x.caption || ''; } };
    }

    /* the row goes first and only then its files, so a doodle can never lose its picture */
    function remove(x) {
        if (leaving.has(x.id)) return; items = items.filter((y) => y !== x); render(); const back = () => { clearTimeout(leaving.get(x.id)); leaving.delete(x.id); items.push(x); items.sort((a, b) => (a.created_at < b.created_at ? 1 : -1)); render(); };
        leaving.set(x.id, setTimeout(async () => { const { error } = await supabase.from(TABLE).delete().eq('id', x.id).then((r) => r, (e) => ({ error: e })); if (error) { console.error(error); back(); showToast('That doodle could not be removed. It is back on the wall.', { type: 'error' }); return; } leaving.delete(x.id); badges(); const files = [x.storage_path, x.thumb_path, x.replay_path].filter(Boolean); if (files.length) supabase.storage.from(BUCKET).remove(files).then(() => {}, () => {}); [x.voice_path, x.reply_audio_path, x.reaction_audio_path, x.author_reply_audio_path, x.author_reaction_audio_path].forEach(C.dropFile); }, 5000)); showToast('Doodle removed.', { actionLabel: 'Undo', duration: 5000, onAction: back });
    }
    async function download(x) {
        try { const url = (await picUrl(x.storage_path)) || x.image_url, i = await B.loadImg(url); let blob = await (await fetch(url)).blob(); if (i && blob.type !== 'image/png') { const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); blob = await new Promise((ok) => c.toBlob(ok, 'image/png')) || blob; } const a = h('a', { href: URL.createObjectURL(blob), download: `doodle-${C.dayKey(x.created_at)}.png` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); showToast('Picture saved.'); } catch (e) { console.error(e); showToast('The picture could not be saved.', { type: 'error' }); }
    }

    /* small copies of the older pictures, made quietly so the wall opens fast; the originals are never touched */
    let thumbT = 0, thumbing = false;
    async function makeThumbs() {
        if (thumbing || !C.vaultReady() || document.hidden || drawing || !mode) return; thumbing = true; let fails = 0;
        try { for (const x of items.slice()) { if (x.thumb_path || !x.storage_path || C.isLocked(x) || leaving.has(x.id)) continue; if (!mode || drawing || document.hidden || fails > 2) break; try { const url = await picUrl(x.storage_path), blob = url && await B.shrink(url, 640, .82); if (!blob) { fails++; continue; } const path = `${Date.now()}-${B.uid()}-s.${blob.type === 'image/webp' ? 'webp' : 'jpg'}`; await putFile(path, blob); const { data, error } = await supabase.from(TABLE).update({ thumb_path: path }).eq('id', x.id).is('thumb_path', null).select('id'); if (!error && data && data.length) x.thumb_path = path; else if (!error) supabase.storage.from(BUCKET).remove([path]).then(() => {}, () => {}); else fails++; } catch (e) { fails++; console.warn('small copy', e); } await L.wait(700); } } finally { thumbing = false; }
    }

    /* ── the full-size view ── */
    let viewer = null;
    function view(first, replay) {
        if (viewer) return; const list = visible().filter((x) => !C.isLocked(x) && !isGift(x)); let at = Math.max(0, list.indexOf(first)), play = null, token = 0; const shut = () => d.backableClose('doodleView');
        const pic = h('div', { class: 'view-pic' }), img = h('img', { alt: '' }), say = h('p', { class: 'view-cap' }), sub = h('p', { class: 'view-sub' }), btn = (ic, name, cls, fn) => h('button', { type: 'button', class: 'view-btn ' + cls, 'aria-label': name, title: name, html: icon(ic), onclick: fn }), prev = btn('back', 'Previous doodle', 'view-prev', () => go(-1)), next = btn('back', 'Next doodle', 'view-next', () => go(1));
        const toggleBtn = btn('pause', 'Pause', '', () => play && play.toggle()), seek = h('input', { type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Where in the drawing', oninput: () => { const to = seek.value / 1000; if (play) { play.pause(); play.seek(to); } } }), speed = h('button', { type: 'button', class: 'view-speed', text: '1x', 'aria-label': 'Speed', onclick: () => { const v = { '1x': 2, '2x': 4, '4x': .5, '0.5x': 1 }[speed.textContent]; speed.textContent = v + 'x'; if (play) play.speed(v); } }), bar = h('div', { class: 'view-bar hidden' }, toggleBtn, seek, speed);
        const watch = h('button', { type: 'button', class: 'tool-btn', html: icon('replay'), onclick: () => (play ? stop() : watchIt()) }, h('span', { text: 'Watch it being drawn' })), save = h('button', { type: 'button', class: 'tool-btn', html: icon('download'), onclick: () => download(list[at]) }, 'Save');
        pic.append(img); viewer = h('div', { class: 'view', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Doodle', onclick: (e) => { if (e.target === viewer || e.target.classList.contains('view-mid')) shut(); } }, btn('close', 'Close', 'view-x', shut), prev, next, h('div', { class: 'view-mid' }, pic, bar, say, sub, h('div', { class: 'view-acts' }, watch, save))); document.body.append(viewer); document.documentElement.classList.add('reader-open');
        function stop() { token++; if (play) play.stop(); play = null; pic.classList.remove('is-playing'); bar.classList.add('hidden'); watch.querySelector('span').textContent = 'Watch it being drawn'; watch.disabled = false; }
        async function watchIt() {
            const x = list[at], id = ++token; watch.disabled = true; watch.querySelector('span').textContent = 'Getting it ready...'; try { const doc = await unpack(x.replay_path); if (id !== token) return; const p = await B.player(pic, doc, (s) => { if (!play && s.at) return; seek.value = Math.round(s.at * 1000); toggleBtn.innerHTML = icon(s.playing ? 'pause' : 'play'); toggleBtn.setAttribute('aria-label', s.playing ? 'Pause' : 'Play'); }); if (id !== token) { p.stop(); return; } play = p; speed.textContent = '1x'; pic.classList.add('is-playing'); bar.classList.remove('hidden'); watch.disabled = false; watch.querySelector('span').textContent = 'Show the finished doodle'; play.play(); } catch (e) { console.error(e); if (id === token) { stop(); showToast('That replay could not be opened.', { type: 'error' }); } }
        }
        async function show(replayNow) { stop(); const x = list[at]; img.removeAttribute('src'); pic.classList.add('is-loading'); const w = Number(x.author || 1); say.textContent = x.caption || ''; sub.textContent = `${{ solo: 'By', duet: 'Drawn together, pinned by', relay: 'A relay, finished by' }[modeOf(x)]} ${LETTER(w)} on ${C.fmtDate(x.created_at)}`; img.alt = x.caption || 'Doodle'; watch.classList.toggle('hidden', !x.replay_path); prev.classList.toggle('hidden', at === 0); next.classList.toggle('hidden', at === list.length - 1); if (replayNow && x.replay_path) watchIt(); const tiny = x.thumb_path && await picUrl(x.thumb_path); if (at !== list.indexOf(x) || !viewer) return; if (tiny) img.src = tiny; const big = await picUrl(x.storage_path) || x.image_url; if (at === list.indexOf(x) && viewer && big) { img.src = big; pic.classList.remove('is-loading'); } }
        function go(n) { const t = at + n; if (t < 0 || t >= list.length) return; at = t; if (!C.calm()) pic.animate([{ transform: `translateX(${n * 40}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 220, easing: 'ease-out' }); show(); }
        let sx = null, sy = 0; pic.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; }); viewer.addEventListener('pointerup', (e) => { if (sx === null) return; const dx = e.clientX - sx, dy = e.clientY - sy; sx = null; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1); }); img.draggable = false;
        const keys = (e) => { if (e.key === 'Escape') { e.stopPropagation(); shut(); } else if (e.target !== seek && e.key === 'ArrowLeft') go(-1); else if (e.target !== seek && e.key === 'ArrowRight') go(1); }; document.addEventListener('keydown', keys, true); d.openBackable('doodleView', () => { stop(); document.removeEventListener('keydown', keys, true); document.documentElement.classList.remove('reader-open'); const v = viewer; viewer = null; v.classList.add('leaving'); setTimeout(() => v.remove(), 200); }); viewer.querySelector('.view-x').focus({ preventScroll: true }); show(replay);
    }

    /* ── finding ── */
    let searchT = 0; $('doodlesSearchInput').addEventListener('input', (e) => { clearTimeout(searchT); searchT = setTimeout(() => { query = e.target.value; render(); }, 200); }); $('doodlesSortSelect').addEventListener('change', (e) => { sort = e.target.value; shuffleOrder = null; render(); });
    function flipFav() { favOnly = !favOnly; favBtn.classList.toggle('active', favOnly); favBtn.setAttribute('aria-pressed', String(favOnly)); favBtn.querySelector('use').setAttribute('href', favOnly ? '#i-heart-full' : '#i-heart'); } favBtn.addEventListener('click', () => { flipFav(); haptic(8); render(); });
    $('chooseDoodleSolo').addEventListener('click', () => openMode('solo')); $('chooseDoodleDuet').addEventListener('click', () => openMode('duet')); $('chooseDoodleRelay').addEventListener('click', () => openMode('relay')); $('doodleBackBtn').addEventListener('click', () => choose());

    function choose() { closeMode(); chooser.classList.remove('hidden'); badges(); if (d.isOpen()) d.setMyActivity(d.idleActivity); }
    async function openCard(id, reply) { if (phase !== 'ready') await load(); const x = items.find((y) => String(y.id) === String(id)); if (!x) return; if (mode !== modeOf(x)) openMode(modeOf(x)); let tries = 0; const go = () => { const c = cards.get(x.id); if (!c || !c.el.isConnected) { if (tries++ < 40) setTimeout(go, 150); return; } c.el.scrollIntoView({ behavior: 'smooth', block: 'center' }); if (reply && c.open) c.open(); c.el.classList.add('deep-link-highlight'); setTimeout(() => c.el.classList.remove('deep-link-highlight'), 2200); }; setTimeout(go, 60); }
    return { show() { choose(); if (phase === 'idle' || phase === 'error') load(); }, choose, hide: closeMode, viewOpen: () => !!mode, refresh() { if (phase === 'ready') load(); }, badges, openCard };
};
