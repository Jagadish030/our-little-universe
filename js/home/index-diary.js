    (function diaryModule() {
        try {
            // Same project the rest of the site already uses (see the main
            // script's own SUPABASE_URL/SUPABASE_ANON_KEY near the top of
            // the file) — this was previously reading window.__OLU_...__
            // globals that nothing ever set, so the diary's Supabase client
            // was always null and nothing it wrote ever reached the
            // database. That's why entries (and photos) never actually
            // persisted, even though they appeared to work during a single
            // browser session (kept alive only in memory).
            //
            // This reuses the MAIN script's actual client object (exposed
            // as window.mainSupabaseClient right after it's created) rather
            // than creating a second, separate client of its own — a
            // second createClient() call pointed at the same storageKey
            // is exactly what triggers Supabase's own "Multiple
            // GoTrueClient instances... undefined behavior" warning: two
            // independent clients both trying to read/refresh/write the
            // one session in localStorage race each other, and requests
            // can go out carrying whichever copy of the token just lost
            // that race. Falls back to null if the main script hasn't run
            // yet or failed for some reason, matching the previous
            // (also null-safe) behavior.
            const sb = window.mainSupabaseClient || null;

            const $ = (id) => document.getElementById(id);
            const overlay = $('diaryOverlay');
            if (!overlay) return;

            // Self-contained module, so it needs its own copy of this
            // (matches Just Us's escapeHtmlLocal) — anywhere user-entered
            // text (a title, a mood, anything typed) gets built into an
            // innerHTML string via concatenation rather than set via
            // .textContent, it has to go through this first.
            function escapeHtmlLocal(s) {
                return (s || '').replace(/[&<>"']/g, c => ({
                    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
                } [c]));
            }
            const ENTRIES_TABLE = 'diary_entries';
            const SETTINGS_TABLE = 'diary_settings';
            const IMAGES_BUCKET = 'diary-images';
            // Matches Just Us's own SIGNED_URL_TTL / the main script's —
            // this module is self-contained (own script block/closure,
            // see the RESIZE_ROTATE_ICON_SVG comment below), so it keeps
            // its own copy rather than reaching across script blocks.
            const SIGNED_URL_TTL = 3600;
            // See the main script's own copy of this comment — same
            // purpose, kept local since this module is self-contained.
            async function mapWithConcurrency(items, limit, mapper) {
                const results = new Array(items.length);
                let nextIndex = 0;
                async function worker() {
                    while (nextIndex < items.length) {
                        const current = nextIndex++;
                        results[current] = await mapper(items[current], current);
                    }
                }
                await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
                return results;
            }
            // Every stored image now carries a `path` (storage object
            // path) alongside its legacy `url` (permanent public URL,
            // kept only as a fallback for rows saved before this
            // existed). This resolves whichever one actually works right
            // now into a URL fit to hand to <img>/decryptToObjectUrl:
            // a fresh signed URL when there's a path, else the raw
            // legacy url.
            async function resolveDiaryStorageUrl(path, fallbackUrl) {
                if (path && sb) {
                    try {
                        const { data: signed } = await sb.storage.from(IMAGES_BUCKET).createSignedUrl(path, SIGNED_URL_TTL);
                        if (signed && signed.signedUrl) return signed.signedUrl;
                    } catch (err) { /* fall through to the legacy url below */ }
                }
                return fallbackUrl || null;
            }
            const MOODS = ['😊', '😢', '😍', '😴', '😤', '🥳', '😌', '🤔'];
            const LINES_PATTERNS = {
                none: 'none',
                // 34px repeat — matches .diary-page-body's line-height
                // exactly (see the comment there), so each ruled line
                // actually falls under a line of text instead of
                // drifting from it.
                ruled: 'repeating-linear-gradient(180deg, transparent 0 33px, rgba(0,0,0,.09) 33px 34px)',
                grid: 'repeating-linear-gradient(180deg, transparent 0 27px, rgba(0,0,0,.07) 27px 28px), repeating-linear-gradient(90deg, transparent 0 27px, rgba(0,0,0,.07) 27px 28px)',
                dots: 'radial-gradient(circle, rgba(0,0,0,.14) 1px, transparent 1.2px)',
            };
            const LINES_SIZE = { none: 'auto', ruled: 'auto', grid: 'auto', dots: '18px 18px' };
            const TEXTURE_PATTERNS = {
                none: 'none',
                leather: 'repeating-linear-gradient(120deg, rgba(0,0,0,.10) 0 2px, transparent 2px 7px), repeating-linear-gradient(30deg, rgba(255,255,255,.06) 0 2px, transparent 2px 7px)',
                linen: 'repeating-linear-gradient(0deg, rgba(255,255,255,.08) 0 1px, transparent 1px 3px), repeating-linear-gradient(90deg, rgba(0,0,0,.07) 0 1px, transparent 1px 3px)',
                kraft: 'radial-gradient(circle at 20% 30%, rgba(0,0,0,.1) 0 2%, transparent 3%), radial-gradient(circle at 70% 60%, rgba(0,0,0,.09) 0 2%, transparent 3%), radial-gradient(circle at 40% 85%, rgba(255,255,255,.08) 0 3%, transparent 4%), radial-gradient(circle at 85% 20%, rgba(0,0,0,.08) 0 2%, transparent 3%)',
            };
            const QUICK_THEMES = {
                wine: { coverA: '#6b3f4d', coverB: '#2c1a22', ribbon: '#d98a93', pageBg: '#fffaf1', ink: '#4a3a2c' },
                blush: { coverA: '#e8b4c8', coverB: '#a3617d', ribbon: '#fff0f5', pageBg: '#fff8fa', ink: '#6b3a4a' },
                sage: { coverA: '#8fa885', coverB: '#465c40', ribbon: '#e8d9a8', pageBg: '#f7f6ee', ink: '#3a4a34' },
                midnight: { coverA: '#3b3a6b', coverB: '#12121c', ribbon: '#9b8ad9', pageBg: '#eeeaf9', ink: '#2c2a44' },
                honey: { coverA: '#e8c07d', coverB: '#8a5a2b', ribbon: '#fff3d6', pageBg: '#fffaf0', ink: '#5c3d1a' },
            };
            const DESIGN_DEFAULTS = {
                monogram: 'J', title: 'My Diary', subtitle: 'every day, a little page',
                coverA: '#6b3f4d', coverB: '#2c1a22', ribbon: '#d98a93', texture: 'none', coverPhoto: '',
                pageBg: '#fffaf1', ink: '#4a3a2c', font: "'Caveat', cursive", lines: 'ruled',
            };

            const state = {
                author: localStorage.getItem('ourLittleUniverseDiaryAuthor') || 'J',
                entries: [],
                design: { J: { ...DESIGN_DEFAULTS }, M: { ...DESIGN_DEFAULTS, monogram: 'M' } },
                settingsRow: { J: null, M: null },
                currentIndex: -1,
                unlockedAuthors: new Set(),
                view: 'cover',
                loaded: false,
                activeSlot: 'a',
                flipping: false,
            };

            function showToast(msg) {
                const t = $('diaryToast');
                t.textContent = msg;
                t.classList.add('show');
                clearTimeout(t._timer);
                t._timer = setTimeout(() => t.classList.remove('show'), 2200);
            }
            function todayISO() {
                const d = new Date();
                return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
            }
            function formatDateShort(iso) {
                const [y, m, d] = iso.split('-').map(Number);
                return new Date(y, m - 1, d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
            }
            function formatDateLong(iso) {
                const [y, m, d] = iso.split('-').map(Number);
                return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
            }
            async function sha256Hex(text) {
                if (!window.crypto || !window.crypto.subtle) return null;
                const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
                return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
            }

            /* ================= DATA ================= */
            async function loadSettings(author) {
                if (state.settingsRow[author]) return state.settingsRow[author];
                let row = null;
                if (sb) {
                    try {
                        const { data } = await sb.from(SETTINGS_TABLE).select('*').eq('author', author).maybeSingle();
                        row = data || null;
                    } catch (e) { /* offline-safe */ }
                }
                if (row) {
                    let coverPhoto = await resolveDiaryStorageUrl(row.cover_photo_path, row.cover_photo_url) ||
                        DESIGN_DEFAULTS.coverPhoto;
                    if (coverPhoto && typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey()) {
                        try { coverPhoto = await window.decryptToObjectUrl(coverPhoto, 'image/jpeg'); }
                        catch (err) { /* not (yet) encrypted — leave the raw URL as-is */ }
                    }
                    state.design[author] = {
                        monogram: row.monogram || DESIGN_DEFAULTS.monogram,
                        title: row.cover_title || DESIGN_DEFAULTS.title,
                        subtitle: row.cover_subtitle || DESIGN_DEFAULTS.subtitle,
                        coverA: row.cover_color_a || DESIGN_DEFAULTS.coverA,
                        coverB: row.cover_color_b || DESIGN_DEFAULTS.coverB,
                        ribbon: row.ribbon_color || DESIGN_DEFAULTS.ribbon,
                        texture: row.cover_texture || DESIGN_DEFAULTS.texture,
                        coverPhoto,
                        // Kept separate from coverPhoto (which — once
                        // decrypted above, or once a fresh upload's local
                        // blob preview is showing — is never something to
                        // persist back) so saveDesign always writes the
                        // real, reusable url/path rather than
                        // accidentally overwriting them with a throwaway
                        // blob: URL on some unrelated design change.
                        coverPhotoUrl: row.cover_photo_url || null,
                        coverPhotoPath: row.cover_photo_path || null,
                        pageBg: row.page_bg || DESIGN_DEFAULTS.pageBg,
                        ink: row.ink_color || DESIGN_DEFAULTS.ink,
                        font: row.font_family || DESIGN_DEFAULTS.font,
                        lines: row.page_lines || DESIGN_DEFAULTS.lines,
                    };
                }
                state.settingsRow[author] = row || { author, has_lock: false, passcode_hash: null, hint: '' };
                return state.settingsRow[author];
            }
            async function saveDesign(author) {
                const d = state.design[author];
                const row = {
                    author, monogram: d.monogram, cover_title: d.title, cover_subtitle: d.subtitle,
                    cover_color_a: d.coverA, cover_color_b: d.coverB, ribbon_color: d.ribbon, cover_texture: d.texture,
                    cover_photo_url: d.coverPhotoUrl || null,
                    cover_photo_path: d.coverPhotoPath || null,
                    page_bg: d.pageBg, ink_color: d.ink, font_family: d.font, page_lines: d.lines,
                };
                if (state.settingsRow[author]) {
                    row.has_lock = !!state.settingsRow[author].has_lock;
                    row.passcode_hash = state.settingsRow[author].passcode_hash || null;
                    row.hint = state.settingsRow[author].hint || '';
                }
                state.settingsRow[author] = { ...state.settingsRow[author], ...row };
                if (!sb) return;
                try { await sb.from(SETTINGS_TABLE).upsert(row, { onConflict: 'author' }); } catch (e) {}
            }
            async function saveSettingsField(author, patch) {
                state.settingsRow[author] = { ...state.settingsRow[author], ...patch };
                if (!sb) return;
                const row = { author, ...state.settingsRow[author] };
                try { await sb.from(SETTINGS_TABLE).upsert(row, { onConflict: 'author' }); } catch (e) {}
            }
            async function loadEntries() {
                if (!sb) { state.entries = []; state.loaded = true; return; }
                try {
                    const { data, error } = await sb.from(ENTRIES_TABLE).select('*').order('entry_date', { ascending: true });
                    if (error) throw error;
                    const rows = data || [];
                    const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                    const results = await mapWithConcurrency(rows, 6, async (row) => {
                        try {
                            row.title = await window.resolveDecryptedText(row.title);
                            row.body = await window.resolveDecryptedText(row.body);
                            row.mood = await window.resolveDecryptedText(row.mood);
                            if (Array.isArray(row.images)) {
                                row.images = await Promise.all(row.images.map(async (raw) => {
                                    // Legacy rows stored a bare url string;
                                    // current rows store {url, path, xr,
                                    // yr, scale, rot} — normalize to the
                                    // object shape first so path (if any)
                                    // survives alongside the rest.
                                    const obj = typeof raw === 'string' ? { url: raw } : { ...raw };
                                    if (obj.path && window.resolveCachedMediaUrl) {
                                        obj._displayUrl = await window.resolveCachedMediaUrl(obj.path, async () => {
                                            const sourceUrl = await resolveDiaryStorageUrl(obj.path, obj.url);
                                            if (vaultReady && sourceUrl) {
                                                try { return await window.decryptToObjectUrl(sourceUrl, 'image/jpeg'); }
                                                catch (imgErr) { return sourceUrl; }
                                            }
                                            return sourceUrl;
                                        }) || obj.url;
                                    } else {
                                        const sourceUrl = await resolveDiaryStorageUrl(obj.path, obj.url);
                                        if (vaultReady && sourceUrl) {
                                            try { obj._displayUrl = await window.decryptToObjectUrl(sourceUrl, 'image/jpeg'); }
                                            catch (imgErr) { obj._displayUrl = sourceUrl; }
                                        } else {
                                            obj._displayUrl = sourceUrl;
                                        }
                                    }
                                    return obj;
                                }));
                            }
                            if (Array.isArray(row.text_blocks)) {
                                await Promise.all(row.text_blocks.map(async (tb) => {
                                    if (tb && tb.text) tb.text = await window.resolveDecryptedText(tb.text);
                                }));
                            }
                            return row;
                        } catch (rowErr) {
                            console.error('Could not decrypt a diary entry', row && row.id, rowErr);
                            return null;
                        }
                    });
                    state.entries = results.filter(Boolean);
                } catch (e) { state.entries = []; showToast("Couldn't load entries — check your connection."); }
                state.loaded = true;
            }
            // A handful of patch keys carry real text content — encrypt
            // those transparently (including inside the images/text_blocks
            // arrays) so every saveEntryField() call site — title, body,
            // mood, adding a photo, moving a text block — doesn't need to
            // know or care about encryption itself.
            // Strips _displayUrl (a render-only signed/decrypted URL,
            // regenerated fresh every load — see loadEntries) before
            // anything with an `images` patch reaches the database.
            // Runs unconditionally, ahead of the vault-ready check below,
            // since this transient field should never be persisted
            // either way.
            function sanitizeImagesForSave(images) {
                return images.map((it) => {
                    if (typeof it === 'string') return it;
                    const { _displayUrl, ...clean } = it;
                    return clean;
                });
            }
            async function encryptEntryPatch(patch) {
                if ('images' in patch && Array.isArray(patch.images)) {
                    patch = { ...patch, images: sanitizeImagesForSave(patch.images) };
                }
                if (typeof window.getSiteVaultKey !== 'function' || !window.getSiteVaultKey()) return patch;
                const out = { ...patch };
                if ('title' in out) out.title = await window.vaultEncryptText(out.title);
                if ('body' in out) out.body = await window.vaultEncryptText(out.body);
                if ('mood' in out) out.mood = await window.vaultEncryptText(out.mood);
                if ('text_blocks' in out && Array.isArray(out.text_blocks)) {
                    const blocks = [];
                    for (const tb of out.text_blocks) {
                        if (tb && tb.text) blocks.push({ ...tb, text: await window.vaultEncryptText(tb.text) });
                        else blocks.push(tb);
                    }
                    out.text_blocks = blocks;
                }
                return out;
            }
            async function saveEntryField(entry, patch) {
                Object.assign(entry, patch);
                if (!sb) return;
                try {
                    const encryptedPatch = await encryptEntryPatch(patch);
                    if (entry.id) {
                        await sb.from(ENTRIES_TABLE).update(encryptedPatch).eq('id', entry.id);
                    } else {
                        const payload = await encryptEntryPatch({ author: state.author, entry_date: entry.entry_date,
                            title: entry.title || '', body: entry.body || '', mood: entry.mood || null,
                            images: entry.images || [], ...patch });
                        const { data, error } = await sb.from(ENTRIES_TABLE).insert(payload).select().maybeSingle();
                        if (error) throw error;
                        if (data) entry.id = data.id;
                    }
                } catch (e) { showToast("Couldn't save — check your connection."); }
            }

            // One-time migration for diary entries written before
            // encryption existed. There's nothing in this table as of
            // this writing, but future-proofed the same as every other
            // feature in case that changes before setup actually runs.
            async function migrateDiaryToEncrypted(onProgress) {
                if (!sb) return;
                const { data: rows, error } = await sb.from(ENTRIES_TABLE).select('*');
                if (error) { console.error('Could not load diary entries to encrypt', error); return; }
                const list = rows || [];
                for (let i = 0; i < list.length; i++) {
                    const row = list[i];
                    if (onProgress) onProgress(i + 1, list.length);
                    try {
                        async function encryptStoredFile(url) {
                            if (!url || typeof url !== 'string') return url;
                            const marker = `/${IMAGES_BUCKET}/`;
                            const idx = url.indexOf(marker);
                            if (idx === -1) return url;
                            const path = decodeURIComponent(url.slice(idx + marker.length).split('?')[0]);
                            const res = await fetch(url);
                            const plainBytes = new Uint8Array(await res.arrayBuffer());
                            const encBytes = await window.vaultEncryptBytes(plainBytes);
                            const { error: upErr } = await sb.storage.from(IMAGES_BUCKET).update(path, new Blob([
                                encBytes], { type: 'application/octet-stream' }), { contentType:
                                'application/octet-stream' });
                            if (upErr) throw upErr;
                            return url;
                        }
                        if (Array.isArray(row.images)) {
                            for (const url of row.images) await encryptStoredFile(url);
                        }
                        const updates = {};
                        if (row.title) updates.title = await window.vaultEncryptText(row.title);
                        if (row.body) updates.body = await window.vaultEncryptText(row.body);
                        if (row.mood) updates.mood = await window.vaultEncryptText(row.mood);
                        if (Array.isArray(row.text_blocks) && row.text_blocks.length) {
                            const blocks = [];
                            for (const tb of row.text_blocks) {
                                if (tb && tb.text) blocks.push({ ...tb, text: await window.vaultEncryptText(tb.text) });
                                else blocks.push(tb);
                            }
                            updates.text_blocks = blocks;
                        }
                        if (Object.keys(updates).length) {
                            await sb.from(ENTRIES_TABLE).update(updates).eq('id', row.id);
                        }
                    } catch (err) { console.error('Could not encrypt diary entry', row.id, err); }
                }
            }
            window.migrateDiaryToEncrypted = migrateDiaryToEncrypted;
            async function deleteEntry(entry) {
                state.entries = state.entries.filter(e => e !== entry);
                if (sb && entry.id) { try { await sb.from(ENTRIES_TABLE).delete().eq('id', entry.id); } catch (e) {} }
            }

            /* ================= VIEW SWITCHING ================= */
            function showView(name) {
                state.view = name;
                // Re-lock whenever navigating back to the cover — a
                // passcode unlock used to last until the page reloaded,
                // no matter how many times you closed and reopened the
                // diary in between. This makes the unlock last only for
                // as long as you're actually inside it.
                if (name === 'cover') state.unlockedAuthors.delete(state.author);
                ['Cover', 'Toc', 'Book'].forEach(v => $('diaryView' + v).classList.toggle('active', v.toLowerCase() === name));
            }
            function authorEntries() {
                return state.entries.filter(e => e.author === state.author).sort((a, b) => a.entry_date.localeCompare(b.entry_date));
            }

            /* ================= COVER ================= */
            function renderCover() {
                const d = state.design[state.author];
                $('diaryCoverMonogram').textContent = d.monogram || state.author;
                $('diaryCoverTitle').textContent = d.title || DESIGN_DEFAULTS.title;
                $('diaryCoverSubtitle').textContent = d.subtitle || DESIGN_DEFAULTS.subtitle;
                $('diaryCoverFace').style.setProperty('--diary-cover-a', d.coverA);
                $('diaryCoverFace').style.setProperty('--diary-cover-b', d.coverB);
                $('diaryCoverFace').style.setProperty('--diary-cover-texture', TEXTURE_PATTERNS[d.texture] || 'none');
                $('diaryCoverFace').style.setProperty('--diary-cover-photo', d.coverPhoto ? `url("${d.coverPhoto}")` : 'none');
                $('diaryCoverFace').classList.toggle('has-cover-photo', !!d.coverPhoto);
                $('diaryCoverRibbon').style.setProperty('--diary-ribbon', d.ribbon);
                $('diaryAuthorToggle').querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.author === state.author));
            }

            /* ================= TABLE OF CONTENTS ================= */
            let tocSearchTerm = '';
            let tocFavOnly = false;
            function computeStreak(entries) {
                // Longest run of consecutive calendar days ending at the
                // most recent entry — a simple, honest "current streak".
                if (!entries.length) return 0;
                const dates = entries.map(e => e.entry_date).sort().reverse();
                let streak = 1;
                let cursor = new Date(dates[0] + 'T00:00:00');
                for (let i = 1; i < dates.length; i++) {
                    const prev = new Date(cursor); prev.setDate(prev.getDate() - 1);
                    const d = new Date(dates[i] + 'T00:00:00');
                    if (d.getTime() === prev.getTime()) { streak++; cursor = d; }
                    else if (d.getTime() === cursor.getTime()) { continue; }
                    else break;
                }
                return streak;
            }
            function renderToc() {
                const list = $('diaryTocList');
                const entries = authorEntries();
                const statsEl = $('diaryTocStats');
                if (statsEl) {
                    if (!entries.length) statsEl.textContent = '';
                    else {
                        const streak = computeStreak(entries);
                        statsEl.textContent = entries.length + (entries.length === 1 ? ' page' : ' pages') +
                            (streak > 1 ? ' · ' + streak + '-day streak' : '');
                    }
                }
                if (!entries.length) {
                    list.innerHTML = '<p class="diary-toc-empty">No entries yet — tap the + button to write your first page.</p>';
                    return;
                }
                const term = tocSearchTerm.trim().toLowerCase();
                const visible = [];
                entries.forEach((entry, i) => {
                    if (tocFavOnly && !entry.is_favorite) return;
                    if (term) {
                        const hay = ((entry.title || '') + ' ' + (entry.body || '')).toLowerCase();
                        if (!hay.includes(term)) return;
                    }
                    visible.push({ entry, i });
                });
                if (!visible.length) {
                    list.innerHTML = '<p class="diary-toc-empty">No pages match that search.</p>';
                    return;
                }
                list.innerHTML = '';
                visible.slice().reverse().forEach(({ entry, i }) => {
                    const row = document.createElement('button');
                    row.type = 'button';
                    row.className = 'diary-toc-row';
                    const title = (entry.title || '').trim();
                    row.innerHTML =
                        '<span class="diary-toc-row-main">' +
                        '<span class="diary-toc-date">' + formatDateShort(entry.entry_date) + '</span>' +
                        '<span class="diary-toc-entry-title' + (title ? '' : ' is-untitled') + '">' + escapeHtmlLocal(
                            title || 'Dear diary') + '</span>' +
                        (entry.mood ? '<span class="diary-toc-mood">' + escapeHtmlLocal(entry.mood) + '</span>' : '') +
                        (entry.is_favorite ? '<span class="diary-toc-row-fav">★</span>' : '') +
                        '</span>' +
                        '<button type="button" class="diary-toc-delete" data-idx="' + i + '">🗑</button>';
                    row.addEventListener('click', (e) => {
                        if (e.target.closest('.diary-toc-delete')) return;
                        e.stopPropagation();
                        openBookAt(i);
                    });
                    list.appendChild(row);
                });
            }
            const tocSearchInput = $('diaryTocSearch');
            if (tocSearchInput) tocSearchInput.addEventListener('input', (e) => { tocSearchTerm = e.target.value; renderToc(); });
            const tocFavFilterBtn = $('diaryTocFavFilter');
            if (tocFavFilterBtn) tocFavFilterBtn.addEventListener('click', () => {
                tocFavOnly = !tocFavOnly;
                tocFavFilterBtn.classList.toggle('active', tocFavOnly);
                renderToc();
            });
            $('diaryTocList').addEventListener('click', (e) => {
                const btn = e.target.closest('.diary-toc-delete');
                if (!btn) return;
                e.stopPropagation();
                const idx = Number(btn.dataset.idx);
                if (!btn.classList.contains('confirming')) {
                    btn.classList.add('confirming');
                    btn.textContent = 'Delete?';
                    clearTimeout(btn._t);
                    btn._t = setTimeout(() => { btn.classList.remove('confirming'); btn.textContent = '🗑'; }, 2600);
                    return;
                }
                const entries = authorEntries();
                const entry = entries[idx];
                if (!entry) return;
                deleteEntry(entry);
                renderToc();
                showToast('Entry deleted.');
            });

            /* ================= BOOK ================= */
            function moodRowHtml() { return MOODS.map(m => '<button type="button" data-mood="' + m + '">' + m + '</button>').join(''); }
            function currentEntries() { return authorEntries(); }

            function fillPageEl(pageEl, entry) {
                const d = state.design[state.author];
                // A page can override any of the Pages-section look
                // fields for itself (entry.page_style) — anything it
                // doesn't set falls back to the diary-wide default, so
                // untouched pages look exactly as before.
                const p = entry.page_style || {};
                const lines = p.lines || d.lines;
                pageEl.style.setProperty('--diary-page-bg', p.pageBg || d.pageBg);
                pageEl.style.setProperty('--diary-ink', p.ink || d.ink);
                pageEl.style.setProperty('--diary-font', p.font || d.font);
                // Ruled pages need the pattern on .diary-page-body itself
                // (see the comment there on why); every other style
                // needs it on .diary-page-canvas instead, since that's
                // the layer actually visible when the body is hidden.
                // Only one of the two ever gets a real value at a time,
                // so the two layers never stack and double-darken lines.
                const isRuledStyle = lines === 'ruled';
                pageEl.style.setProperty('--diary-page-lines-img', isRuledStyle ? (LINES_PATTERNS[lines] || 'none') : 'none');
                pageEl.style.setProperty('--diary-page-lines-size', isRuledStyle ? (LINES_SIZE[lines] || 'auto') : 'auto');
                pageEl.style.setProperty('--diary-canvas-lines-img', isRuledStyle ? 'none' : (LINES_PATTERNS[lines] || 'none'));
                pageEl.style.setProperty('--diary-canvas-lines-size', isRuledStyle ? 'auto' : (LINES_SIZE[lines] || 'auto'));
                pageEl.querySelector('[data-f="date"]').textContent = formatDateLong(entry.entry_date);
                pageEl.querySelector('[data-f="title"]').value = entry.title || '';
                const favBtn = pageEl.querySelector('[data-f="fav"]');
                favBtn.textContent = entry.is_favorite ? '★' : '☆';
                favBtn.classList.toggle('active', !!entry.is_favorite);
                const moodsEl = pageEl.querySelector('[data-f="moods"]');
                moodsEl.innerHTML = moodRowHtml();
                moodsEl.querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.mood === entry.mood));
                // Ruled pages keep the single plain textarea they've
                // always had — free-floating text blocks only apply to
                // blank/grid/dots, where there's no printed line for
                // continuous writing to fight against anyway.
                const isRuled = lines === 'ruled';
                const bodyEl = pageEl.querySelector('[data-f="body"]');
                const addTextBtn = pageEl.querySelector('[data-f="addtext"]');
                bodyEl.style.display = isRuled ? '' : 'none';
                addTextBtn.style.display = isRuled ? 'none' : '';
                bodyEl.value = entry.body || '';
                if (!isRuled) renderPageTextBlocks(pageEl, entry);
                else pageEl.querySelectorAll('.diary-text-block').forEach(el => el.remove());
                renderPageImages(pageEl, entry);
            }

            /* ================= PAGE IMAGES: drag / resize / rotate =================
               entry.images holds objects {url, path, xr, yr, scale, rot}
               (path added once buckets went private — see
               resolveDiaryStorageUrl above) — plus, for entries saved
               before any of this existed, bare legacy URL strings.
               normalizeEntryImages() upgrades legacy strings to objects
               and fills in a staggered default position for anything
               missing one (so several new photos don't stack exactly on
               top of each other), in place, so it only has to happen
               once. */
            function normalizeEntryImages(entry) {
                entry.images = (entry.images || []).map((it, i) => {
                    const obj = typeof it === 'string' ? { url: it } : it;
                    if (obj.xr === undefined) obj.xr = .22 + (i % 3) * .16;
                    if (obj.yr === undefined) obj.yr = .58 + Math.floor(i / 3) * .001;
                    if (obj.scale === undefined) obj.scale = .55;
                    if (obj.rot === undefined) obj.rot = (i % 2 ? -6 : 6);
                    return obj;
                });
                return entry.images;
            }
            function imgChipTransform(it) {
                return `translate(-50%,-50%) scale(${it.scale || 1}) rotate(${it.rot || 0}deg)`;
            }
            /* Sets the transform AND --el-scale together — the ✕/handle
               controls counter-scale against --el-scale (see
               .diary-img-ctrl CSS) so they stay a constant, tappable
               size regardless of how small the photo itself gets
               shrunk. Without this, shrinking a photo shrank its
               controls right along with it, to the point they could
               become too small to tap — no way back to enlarge it. */
            function applyImgChipTransform(chip, it) {
                chip.style.transform = imgChipTransform(it);
                chip.style.setProperty('--el-scale', it.scale || 1);
            }
            // Same handle icon as the photobooth's sticker/text resize
            // handle — defined again here since this file's diary code
            // runs in a separate <script> block/closure from photobooth.
            const RESIZE_ROTATE_ICON_SVG = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M6 18L18 6"/><path d="M6 12v6h6"/><path d="M18 12V6h-6"/></svg>';
            let imagesSaveTimer = null;
            function debouncedSaveImages(entry) {
                clearTimeout(imagesSaveTimer);
                imagesSaveTimer = setTimeout(() => saveEntryField(entry, { images: entry.images }), 500);
            }
            function renderPageImages(pageEl, entry) {
                const canvas = pageEl.querySelector('[data-f="canvas"]');
                canvas.innerHTML = '';
                normalizeEntryImages(entry).forEach((it) => {
                    const chip = document.createElement('div');
                    chip.className = 'diary-page-image-chip';
                    chip.style.left = (it.xr * 100) + '%';
                    chip.style.top = (it.yr * 100) + '%';
                    applyImgChipTransform(chip, it);

                    const img = document.createElement('img');
                    img.src = it._displayUrl || it.url;
                    img.draggable = false;
                    chip.appendChild(img);

                    const remove = document.createElement('button');
                    remove.type = 'button'; remove.className = 'diary-img-remove diary-img-ctrl'; remove.textContent = '✕';
                    remove.setAttribute('aria-label', 'Remove photo');
                    chip.appendChild(remove);

                    // One handle, dragged freehand, does both resize
                    // (distance from center) and rotate (angle around
                    // center) in a single gesture instead of separate
                    // tap-to-step buttons.
                    const handle = document.createElement('button');
                    handle.type = 'button'; handle.className = 'diary-img-handle diary-img-ctrl';
                    handle.innerHTML = RESIZE_ROTATE_ICON_SVG;
                    handle.setAttribute('aria-label', 'Drag to resize and rotate');
                    chip.appendChild(handle);

                    remove.addEventListener('click', (e) => {
                        e.stopPropagation();
                        entry.images = entry.images.filter(x => x !== it);
                        renderPageImages(pageEl, entry);
                        saveEntryField(entry, { images: entry.images });
                    });
                    wireImageResizeRotateHandle(handle, chip, it, entry);

                    wireImageChipDrag(chip, it, entry);
                    canvas.appendChild(chip);
                });
            }
            function wireImageResizeRotateHandle(handle, chip, it, entry) {
                let active = false, cx = 0, cy = 0, r0 = 1, a0 = 0, scale0 = 1, rot0 = 0;
                handle.addEventListener('pointerdown', (e) => {
                    e.stopPropagation();
                    handle.setPointerCapture(e.pointerId);
                    const rect = chip.getBoundingClientRect();
                    cx = rect.left + rect.width / 2;
                    cy = rect.top + rect.height / 2;
                    r0 = Math.max(1, Math.hypot(e.clientX - cx, e.clientY - cy));
                    a0 = Math.atan2(e.clientY - cy, e.clientX - cx);
                    scale0 = it.scale || 1;
                    rot0 = it.rot || 0;
                    active = true;
                });
                handle.addEventListener('pointermove', (e) => {
                    if (!active) return;
                    e.stopPropagation();
                    const r1 = Math.hypot(e.clientX - cx, e.clientY - cy);
                    const a1 = Math.atan2(e.clientY - cy, e.clientX - cx);
                    it.scale = Math.max(.2, Math.min(3, scale0 * (r1 / r0)));
                    it.rot = (rot0 + (a1 - a0) * 180 / Math.PI + 360) % 360;
                    applyImgChipTransform(chip, it);
                });
                function release(e) { if (!active) return; active = false; debouncedSaveImages(entry); }
                handle.addEventListener('pointerup', release);
                handle.addEventListener('pointercancel', release);
            }
            function wireImageChipDrag(chip, it, entry) {
                let dragging = false, startX = 0, startY = 0, moved = false;
                chip.addEventListener('pointerdown', (e) => {
                    if (e.target.closest('.diary-img-ctrl')) return;
                    chip.setPointerCapture(e.pointerId);
                    chip.parentElement.querySelectorAll('.diary-page-image-chip').forEach(c => c.classList.remove('selected'));
                    chip.classList.add('selected');
                    dragging = true; moved = false;
                    startX = e.clientX; startY = e.clientY;
                });
                chip.addEventListener('pointermove', (e) => {
                    if (!dragging) return;
                    const wrapRect = chip.parentElement.getBoundingClientRect();
                    const dx = e.clientX - startX, dy = e.clientY - startY;
                    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) moved = true;
                    startX = e.clientX; startY = e.clientY;
                    it.xr = Math.max(0, Math.min(1, it.xr + dx / wrapRect.width));
                    it.yr = Math.max(0, Math.min(1, it.yr + dy / wrapRect.height));
                    chip.style.left = (it.xr * 100) + '%';
                    chip.style.top = (it.yr * 100) + '%';
                });
                function release(e) {
                    if (!dragging) return;
                    dragging = false;
                    if (moved) { debouncedSaveImages(entry); return; }
                    // A plain tap (no drag) opens it full-screen — the
                    // image was already marked .selected on
                    // pointerdown, so its ✕/resize-rotate controls are
                    // right there once the lightbox is closed again.
                    openLightbox(it._displayUrl || it.url);
                }
                chip.addEventListener('pointerup', release);
                chip.addEventListener('pointercancel', release);
            }

            /* ================= PAGE TEXT BLOCKS (blank/grid/dots only) =================
               Freely positioned, resized, rotated pieces of text, each
               with its own font — the "whole page under your control"
               layout, as opposed to the ruled pages' single continuous
               textarea. Mirrors the image-chip system above (same
               drag/resize-rotate mechanics), with a contenteditable
               div for the text itself and a small font <select> in
               place of that system's image. */
            function normalizeEntryTextBlocks(entry) {
                entry.text_blocks = entry.text_blocks || [];
                return entry.text_blocks;
            }
            function textBlockTransform(tb) {
                return `translate(-50%,-50%) scale(${tb.scale || 1}) rotate(${tb.rot || 0}deg)`;
            }
            function applyTextBlockTransform(chip, tb) {
                chip.style.transform = textBlockTransform(tb);
                chip.style.setProperty('--el-scale', tb.scale || 1);
            }
            let textBlocksSaveTimer = null;
            function debouncedSaveTextBlocks(entry) {
                clearTimeout(textBlocksSaveTimer);
                textBlocksSaveTimer = setTimeout(() => saveEntryField(entry, { text_blocks: entry.text_blocks }),
                    500);
            }
            const TEXT_BLOCK_FONTS = [
                ["'Caveat', cursive", 'Flowing script'],
                ["'Patrick Hand', cursive", 'Neat handwriting'],
                ['Georgia, serif', 'Printed serif'],
                ["'Courier New', monospace", 'Typewriter'],
                ["'Permanent Marker', cursive", 'Bold marker'],
                ["'Kalam', cursive", 'Casual pen'],
                ["'Amatic SC', cursive", 'Tall & sketchy'],
                ["'Playfair Display', serif", 'Elegant serif'],
                ["'Pacifico', cursive", 'Playful script'],
                ["'Architects Daughter', cursive", 'Sketchbook'],
                ["'Dancing Script', cursive", 'Fancy script'],
                ["'Special Elite', cursive", 'Vintage typewriter'],
            ];
            function renderPageTextBlocks(pageEl, entry) {
                const canvas = pageEl.querySelector('[data-f="canvas"]');
                canvas.querySelectorAll('.diary-text-block').forEach(el => el.remove());
                normalizeEntryTextBlocks(entry).forEach((tb) => {
                    const chip = document.createElement('div');
                    chip.className = 'diary-text-block';
                    chip.style.left = (tb.xr * 100) + '%';
                    chip.style.top = (tb.yr * 100) + '%';
                    applyTextBlockTransform(chip, tb);

                    const content = document.createElement('div');
                    content.className = 'diary-text-block-content';
                    content.contentEditable = 'true';
                    content.style.fontFamily = tb.font || "'Caveat', cursive";
                    content.textContent = tb.text || '';
                    content.setAttribute('data-placeholder', 'Type something…');
                    // Deliberately does NOT stop propagation here anymore —
                    // that used to swallow every pointerdown that started on
                    // the text itself (i.e. almost the entire block), which
                    // left no draggable surface once you'd typed something.
                    // wireTextBlockDrag below now tells a tap-to-place-caret
                    // apart from a press-and-drag by movement distance, so
                    // dragging works from anywhere on the block, including
                    // the text, while a plain tap still just places the
                    // caret normally.
                    content.addEventListener('input', () => {
                        tb.text = content.textContent;
                        debouncedSaveTextBlocks(entry);
                    });
                    chip.appendChild(content);

                    const remove = document.createElement('button');
                    remove.type = 'button'; remove.className = 'diary-text-remove diary-text-ctrl'; remove.textContent = '✕';
                    remove.setAttribute('aria-label', 'Remove text');
                    chip.appendChild(remove);

                    const handle = document.createElement('button');
                    handle.type = 'button'; handle.className = 'diary-text-handle diary-text-ctrl';
                    handle.innerHTML = RESIZE_ROTATE_ICON_SVG;
                    handle.setAttribute('aria-label', 'Drag to resize and rotate');
                    chip.appendChild(handle);

                    // A wrapper with a fixed "Aa" label on top of an
                    // otherwise-invisible native <select> — showing
                    // which font is actually selected (its name, which
                    // can be long) ate into the limited space on a
                    // small block and wasn't that useful at a glance
                    // anyway. The select underneath is still fully
                    // functional (opacity:0 only hides the CLOSED box;
                    // the opened options list is native OS chrome and
                    // renders regardless), so tapping it still opens
                    // the real font picker.
                    const fontWrap = document.createElement('div');
                    fontWrap.className = 'diary-text-font-select';
                    fontWrap.innerHTML = '<span class="diary-text-font-label" aria-hidden="true">Aa</span>';
                    const fontSelect = document.createElement('select');
                    fontSelect.className = 'diary-text-font-select-input';
                    fontSelect.setAttribute('aria-label', 'Font for this text');
                    fontSelect.innerHTML = TEXT_BLOCK_FONTS.map(([val, label]) =>
                        `<option value="${val}">${label}</option>`).join('');
                    fontSelect.value = tb.font || "'Caveat', cursive";
                    fontSelect.addEventListener('pointerdown', (e) => e.stopPropagation());
                    fontSelect.addEventListener('click', (e) => e.stopPropagation());
                    fontSelect.addEventListener('change', (e) => {
                        tb.font = e.target.value;
                        content.style.fontFamily = tb.font;
                        debouncedSaveTextBlocks(entry);
                    });
                    fontWrap.appendChild(fontSelect);
                    chip.appendChild(fontWrap);

                    remove.addEventListener('click', (e) => {
                        e.stopPropagation();
                        entry.text_blocks = entry.text_blocks.filter(x => x !== tb);
                        renderPageTextBlocks(pageEl, entry);
                        saveEntryField(entry, { text_blocks: entry.text_blocks });
                    });
                    wireTextBlockResizeRotateHandle(handle, chip, tb, entry);
                    wireTextBlockDrag(chip, tb, entry, content);
                    canvas.appendChild(chip);
                });
            }
            function wireTextBlockResizeRotateHandle(handle, chip, tb, entry) {
                let active = false, cx = 0, cy = 0, r0 = 1, a0 = 0, scale0 = 1, rot0 = 0;
                handle.addEventListener('pointerdown', (e) => {
                    e.stopPropagation();
                    handle.setPointerCapture(e.pointerId);
                    const rect = chip.getBoundingClientRect();
                    cx = rect.left + rect.width / 2;
                    cy = rect.top + rect.height / 2;
                    r0 = Math.max(1, Math.hypot(e.clientX - cx, e.clientY - cy));
                    a0 = Math.atan2(e.clientY - cy, e.clientX - cx);
                    scale0 = tb.scale || 1;
                    rot0 = tb.rot || 0;
                    active = true;
                });
                handle.addEventListener('pointermove', (e) => {
                    if (!active) return;
                    e.stopPropagation();
                    const r1 = Math.hypot(e.clientX - cx, e.clientY - cy);
                    const a1 = Math.atan2(e.clientY - cy, e.clientX - cx);
                    tb.scale = Math.max(.4, Math.min(4, scale0 * (r1 / r0)));
                    tb.rot = (rot0 + (a1 - a0) * 180 / Math.PI + 360) % 360;
                    applyTextBlockTransform(chip, tb);
                });
                function release(e) { if (!active) return; active = false; debouncedSaveTextBlocks(entry); }
                handle.addEventListener('pointerup', release);
                handle.addEventListener('pointercancel', release);
            }
            // Places the caret in a contenteditable at a specific screen
            // point, falling back to just focusing it (caret at whatever
            // the browser defaults to) if the point-to-caret APIs aren't
            // available.
            function focusTextBlockAt(content, x, y) {
                content.focus();
                try {
                    let range = null;
                    if (document.caretRangeFromPoint) {
                        range = document.caretRangeFromPoint(x, y);
                    } else if (document.caretPositionFromPoint) {
                        const pos = document.caretPositionFromPoint(x, y);
                        if (pos && pos.offsetNode) {
                            range = document.createRange();
                            range.setStart(pos.offsetNode, pos.offset);
                        }
                    }
                    if (range) {
                        const sel = window.getSelection();
                        range.collapse(true);
                        sel.removeAllRanges();
                        sel.addRange(range);
                    }
                } catch (err) { /* focused is good enough on its own */ }
            }
            function wireTextBlockDrag(chip, tb, entry, content) {
                // Mirrors the photo-chip drag exactly (capture the
                // pointer immediately on pointerdown, always track it —
                // no branching, no deferred capture) because that's the
                // version that's actually reliable. An earlier attempt
                // delayed capture until a movement threshold was crossed
                // so the browser's native caret placement could still
                // happen on a plain tap, but competing with native
                // text-selection drag on a contenteditable sometimes
                // left the block "stuck" following the cursor with no
                // pointerup ever arriving to release it.
                //
                // Caret placement is now handled entirely by us instead:
                // a tap (little/no movement) on an *already-selected*
                // block's text enters edit mode and drops the caret
                // exactly where tapped; a tap on a not-yet-selected
                // block just selects it (shows its controls) without
                // opening the keyboard. Dragging always works from
                // anywhere on the block, including directly on the text.
                let dragging = false, startX = 0, startY = 0, moved = false;
                let tapEditIntent = false, tapX = 0, tapY = 0;
                chip.addEventListener('pointerdown', (e) => {
                    if (e.target.closest('.diary-text-ctrl, .diary-text-font-select')) return;
                    e.preventDefault();
                    chip.setPointerCapture(e.pointerId);
                    const wasSelected = chip.classList.contains('selected');
                    const targetIsContent = !!e.target.closest('.diary-text-block-content');
                    chip.parentElement.querySelectorAll('.diary-text-block').forEach(c => c.classList.remove('selected'));
                    chip.classList.add('selected');
                    dragging = true; moved = false;
                    startX = e.clientX; startY = e.clientY;
                    tapEditIntent = wasSelected && targetIsContent;
                    tapX = e.clientX; tapY = e.clientY;
                });
                chip.addEventListener('pointermove', (e) => {
                    if (!dragging) return;
                    const wrapRect = chip.parentElement.getBoundingClientRect();
                    const dx = e.clientX - startX, dy = e.clientY - startY;
                    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) moved = true;
                    startX = e.clientX; startY = e.clientY;
                    if (!moved) return;
                    tb.xr = Math.max(0, Math.min(1, tb.xr + dx / wrapRect.width));
                    tb.yr = Math.max(0, Math.min(1, tb.yr + dy / wrapRect.height));
                    chip.style.left = (tb.xr * 100) + '%';
                    chip.style.top = (tb.yr * 100) + '%';
                });
                function release(e) {
                    if (!dragging) return;
                    dragging = false;
                    if (moved) { debouncedSaveTextBlocks(entry); return; }
                    if (tapEditIntent) focusTextBlockAt(content, tapX, tapY);
                }
                chip.addEventListener('pointerup', release);
                chip.addEventListener('pointercancel', release);
            }

            function wirePageEl(pageEl) {
                // Tapping anywhere on the page that isn't a photo or
                // text block deselects whatever was selected, hiding
                // its ✕/resize-rotate controls again — they should only
                // show while you're actually working on that one.
                pageEl.addEventListener('pointerdown', (e) => {
                    if (e.target.closest('.diary-page-image-chip, .diary-text-block')) return;
                    pageEl.querySelectorAll('.diary-page-image-chip.selected, .diary-text-block.selected').forEach(c => c
                        .classList.remove('selected'));
                });
                pageEl.querySelector('[data-f="title"]').addEventListener('input', (e) => {
                    const entry = currentEntries()[state.currentIndex];
                    if (entry) debouncedSave(entry, { title: e.target.value });
                });
                pageEl.querySelector('[data-f="body"]').addEventListener('input', (e) => {
                    const entry = currentEntries()[state.currentIndex];
                    if (entry) debouncedSave(entry, { body: e.target.value });
                });
                pageEl.querySelector('[data-f="moods"]').addEventListener('click', (e) => {
                    const btn = e.target.closest('button[data-mood]');
                    if (!btn) return;
                    e.stopPropagation();
                    const entry = currentEntries()[state.currentIndex];
                    if (!entry) return;
                    const mood = entry.mood === btn.dataset.mood ? null : btn.dataset.mood;
                    saveEntryField(entry, { mood });
                    fillPageEl(pageEl, entry);
                    renderToc();
                });
                pageEl.querySelector('[data-f="addimg"]').addEventListener('click', (e) => { e.stopPropagation(); $('diaryImageInput').click(); });
                pageEl.querySelector('[data-f="addtext"]').addEventListener('click', (e) => {
                    e.stopPropagation();
                    const entry = currentEntries()[state.currentIndex];
                    if (!entry) return;
                    const d = state.design[state.author];
                    const p = entry.page_style || {};
                    const blocks = normalizeEntryTextBlocks(entry);
                    const tb = {
                        text: '', xr: 0.5, yr: 0.15 + (blocks.length % 5) * 0.14, scale: 1, rot: 0,
                        font: p.font || d.font || "'Caveat', cursive",
                    };
                    blocks.push(tb);
                    renderPageTextBlocks(pageEl, entry);
                    saveEntryField(entry, { text_blocks: blocks });
                    // Focus the new block for immediate typing.
                    const chip = [...pageEl.querySelectorAll('.diary-text-block')].pop();
                    if (chip) {
                        chip.classList.add('selected');
                        const editable = chip.querySelector('.diary-text-block-content');
                        if (editable) { editable.focus(); }
                    }
                });
                pageEl.querySelector('[data-f="fav"]').addEventListener('click', (e) => {
                    e.stopPropagation();
                    const entry = currentEntries()[state.currentIndex];
                    if (!entry) return;
                    const is_favorite = !entry.is_favorite;
                    saveEntryField(entry, { is_favorite });
                    fillPageEl(pageEl, entry);
                    renderToc();
                });
            }
            wirePageEl($('diaryPageA'));
            wirePageEl($('diaryPageB'));

            function renderBook() {
                const entries = currentEntries();
                if (state.currentIndex < 0 || state.currentIndex >= entries.length) return;
                const activeEl = $('diaryPage' + state.activeSlot.toUpperCase());
                fillPageEl(activeEl, entries[state.currentIndex]);
                $('diaryPageCount').textContent = (state.currentIndex + 1) + ' / ' + entries.length;
                $('diaryPrevPageBtn').disabled = state.currentIndex <= 0;
                $('diaryNextPageBtn').disabled = state.currentIndex >= entries.length - 1;
            }

            function turnTo(index, direction) {
                const entries = currentEntries();
                if (index < 0 || index >= entries.length || state.flipping) return;
                state.flipping = true;
                const outEl = $('diaryPage' + state.activeSlot.toUpperCase());
                const nextSlot = state.activeSlot === 'a' ? 'b' : 'a';
                const inEl = $('diaryPage' + nextSlot.toUpperCase());
                fillPageEl(inEl, entries[index]);
                inEl.classList.remove('diary-page-incoming');
                inEl.classList.add(direction === 'next' ? 'flip-in-from-next' : 'flip-in-from-prev');
                inEl.style.zIndex = '3';
                outEl.style.zIndex = '2';
                // force layout so the starting transform is committed before animating
                void inEl.offsetWidth;
                requestAnimationFrame(() => {
                    outEl.classList.add(direction === 'next' ? 'flip-out-next' : 'flip-out-prev');
                    inEl.classList.remove('flip-in-from-next', 'flip-in-from-prev');
                });
                setTimeout(() => {
                    outEl.classList.remove('flip-out-next', 'flip-out-prev');
                    outEl.classList.add('diary-page-incoming');
                    outEl.style.zIndex = '';
                    inEl.style.zIndex = '';
                    state.activeSlot = nextSlot;
                    state.currentIndex = index;
                    $('diaryPageCount').textContent = (state.currentIndex + 1) + ' / ' + entries.length;
                    $('diaryPrevPageBtn').disabled = state.currentIndex <= 0;
                    $('diaryNextPageBtn').disabled = state.currentIndex >= entries.length - 1;
                    state.flipping = false;
                }, 440);
            }

            function openBookAt(index) {
                showView('book');
                state.currentIndex = index;
                state.activeSlot = 'a';
                $('diaryPageA').classList.remove('diary-page-incoming', 'flip-out-next', 'flip-out-prev', 'flip-in-from-next', 'flip-in-from-prev');
                $('diaryPageB').classList.add('diary-page-incoming');
                $('diaryPageB').classList.remove('flip-out-next', 'flip-out-prev', 'flip-in-from-next', 'flip-in-from-prev');
                renderBook();
            }

            async function createEntry(dateISO) {
                const entries = currentEntries();
                const existing = entries.findIndex(e => e.entry_date === dateISO);
                if (existing >= 0) { openBookAt(existing); return; }
                const entry = { author: state.author, entry_date: dateISO, title: '', body: '', mood: null, images: [], is_favorite: false };
                await saveEntryField(entry, {});
                state.entries.push(entry);
                const sorted = currentEntries();
                openBookAt(sorted.findIndex(e => e === entry));
                renderToc();
            }

            let saveTimer = null;
            function debouncedSave(entry, patch) {
                Object.assign(entry, patch);
                clearTimeout(saveTimer);
                saveTimer = setTimeout(() => { saveEntryField(entry, patch); renderToc(); }, 500);
            }

            /* ================= IMAGES ================= */
            $('diaryImageInput').addEventListener('change', async (e) => {
                const file = e.target.files && e.target.files[0];
                e.target.value = '';
                if (!file || !sb) return;
                const entry = currentEntries()[state.currentIndex];
                if (!entry) return;
                showToast('Adding photo…');
                try {
                    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
                    const path = state.author + '/' + Date.now() + '.' + ext;
                    const { blob: uploadBlob, contentType } = await window.vaultEncryptBlobForUpload(file, file.type ||
                        'image/jpeg');
                    const { error: upErr } = await sb.storage.from(IMAGES_BUCKET).upload(path, uploadBlob, { upsert:
                        true, contentType });
                    if (upErr) throw upErr;
                    const { data: pub } = sb.storage.from(IMAGES_BUCKET).getPublicUrl(path);
                    // We already have the plaintext bytes right here — no
                    // need for a round trip (signed URL + decrypt) to
                    // show what was just added.
                    const images = (entry.images || []).concat([{
                        url: pub && pub.publicUrl, path, _displayUrl: URL.createObjectURL(file)
                    }]);
                    await saveEntryField(entry, { images });
                    fillPageEl($('diaryPage' + state.activeSlot.toUpperCase()), entry);
                    showToast('Photo added.');
                } catch (err) {
                    console.error('Diary photo upload failed:', err);
                    // Surface the actual reason when we have one (e.g. a
                    // missing storage bucket, which is the most likely
                    // cause — see 45_diary_images_bucket_fix.sql) instead
                    // of only ever showing the same generic message.
                    const reason = err && err.message ? `: ${err.message}` : '.';
                    showToast(`Couldn't upload that photo${reason}`);
                }
            });
            function openLightbox(url) { $('diaryLightboxImg').src = url; $('diaryLightbox').classList.remove('hidden'); }
            $('diaryLightboxClose').addEventListener('click', (e) => { e.stopPropagation(); $('diaryLightbox').classList.add('hidden'); });

            /* ================= NAVIGATION WIRING ================= */
            $('diaryCoverFace').addEventListener('click', async () => {
                const settings = await loadSettings(state.author);
                if (settings.has_lock && !state.unlockedAuthors.has(state.author)) {
                    $('diaryLockHint').textContent = settings.hint ? ('Hint: ' + settings.hint) : '';
                    $('diaryLockInput').value = '';
                    $('diaryLockBackdrop').classList.remove('hidden');
                    return;
                }
                renderToc();
                showView('toc');
            });
            $('diaryAuthorToggle').addEventListener('click', async (e) => {
                const btn = e.target.closest('button[data-author]');
                if (!btn) return;
                e.stopPropagation();
                state.author = btn.dataset.author;
                localStorage.setItem('ourLittleUniverseDiaryAuthor', state.author);
                await loadSettings(state.author);
                renderCover();
            });
            $('diaryTocBackBtn').addEventListener('click', (e) => { e.stopPropagation(); showView('cover'); });
            $('diaryBookTocBtn').addEventListener('click', (e) => { e.stopPropagation(); renderToc(); showView('toc'); });
            $('diaryTocAddBtn').addEventListener('click', (e) => { e.stopPropagation(); createEntry(todayISO()); });
            $('diaryPrevPageBtn').addEventListener('click', (e) => { e.stopPropagation(); turnTo(state.currentIndex - 1, 'prev'); });
            $('diaryNextPageBtn').addEventListener('click', (e) => { e.stopPropagation(); turnTo(state.currentIndex + 1, 'next'); });

            function closeDiary() {
                overlay.classList.add('hidden');
                document.body.style.overflow = state._prevBodyOverflow || '';
                document.documentElement.style.overflow = state._prevHtmlOverflow || '';
                // Re-lock on close too, same reasoning as showView('cover')
                // above — closing the whole diary section shouldn't leave
                // it silently unlocked for whoever opens it next.
                state.unlockedAuthors.clear();
                // If a photo was left open in the full-screen lightbox
                // (opened by tapping a diary photo) and the diary got
                // closed some other way — back gesture, etc. — without
                // that lightbox's own close button being tapped first,
                // it stayed visibly open (it's a position:fixed overlay
                // with a very high z-index) and would immediately show
                // that same stale photo full-screen again the next time
                // the diary opened, on top of the cover, until manually
                // dismissed. Resetting it here whenever the diary closes
                // means it can never be left in that state.
                $('diaryLightbox')?.classList.add('hidden');
            }
            [$('diaryCloseBtn'), $('diaryTocCloseBtn'), $('diaryBookCloseBtn')].forEach(b => b.addEventListener('click', (e) => { e.stopPropagation(); closeDiary(); }));

            /* ================= LOCK (unlock to read) ================= */
            $('diaryLockCancelBtn').addEventListener('click', (e) => { e.stopPropagation(); $('diaryLockBackdrop').classList.add('hidden'); });
            $('diaryLockUnlockBtn').addEventListener('click', async (e) => {
                e.stopPropagation();
                const settings = await loadSettings(state.author);
                const entered = await sha256Hex($('diaryLockInput').value.trim());
                if (entered && entered === settings.passcode_hash) {
                    state.unlockedAuthors.add(state.author);
                    $('diaryLockBackdrop').classList.add('hidden');
                    renderToc();
                    showView('toc');
                } else { showToast('Incorrect passcode.'); }
            });
            // Pressing Enter/Return/Go on a physical or on-screen keyboard
            // submits the passcode too — these fields aren't inside a
            // <form>, so nothing does this by default without it.
            $('diaryLockInput').addEventListener('keydown', (e) => {
                if (e.key === 'Enter') { e.preventDefault(); $('diaryLockUnlockBtn').click(); }
            });

            /* ================= CUSTOMIZE (look + privacy) ================= */
            function refreshPrivacyStatus() {
                const s = state.settingsRow[state.author];
                $('diaryPrivacyStatus').textContent = (s && s.has_lock) ? 'Passcode is set' : 'No passcode set';
                $('diaryPrivacyEditPanel').classList.add('hidden');
                $('diaryPrivacyPin1').value = '';
                $('diaryPrivacyPin2').value = '';
                $('diaryPrivacyHint').value = (s && s.hint) || '';
            }
            /* Per-page vs diary-wide customize popover.
               mode 'diary' (opened from the cover or table-of-contents
               🎨 buttons) edits the shared defaults in state.design —
               exactly as before.
               mode 'page' (opened from the 🎨 button while an actual
               page is open) edits only that entry's page_style
               override, and hides the Cover/Quick themes/Privacy
               sections since those aren't page-specific. */
            let designPopoverMode = 'diary';
            let designPopoverEntry = null;

            async function openDesignPopover(mode) {
                mode = mode || 'diary';
                await loadSettings(state.author);
                const d = state.design[state.author];
                if (mode === 'page') {
                    designPopoverEntry = currentEntries()[state.currentIndex];
                    if (!designPopoverEntry) mode = 'diary'; // no page open — fall back
                }
                designPopoverMode = mode;
                const isPage = mode === 'page';
                $('diaryDesignHeading').textContent = isPage ? 'Customize this page' : 'Customize your diary';
                $('diaryDesignPageHint').classList.toggle('hidden', !isPage);
                $('diaryDesignQuickThemesSection').classList.toggle('hidden', isPage);
                $('diaryDesignCoverSection').classList.toggle('hidden', isPage);
                $('diaryDesignPrivacySection').classList.toggle('hidden', isPage);
                $('diaryDesignPagesLabel').textContent = isPage ? 'This page' : 'Pages';

                $('diaryDesignMonogram').value = d.monogram;
                $('diaryDesignTitle').value = d.title;
                $('diaryDesignSubtitle').value = d.subtitle;
                $('diaryDesignCoverA').value = d.coverA;
                $('diaryDesignCoverB').value = d.coverB;
                $('diaryDesignRibbon').value = d.ribbon;

                const p = isPage ? (designPopoverEntry.page_style || {}) : {};
                $('diaryDesignPageBg').value = p.pageBg || d.pageBg;
                $('diaryDesignInk').value = p.ink || d.ink;
                $('diaryDesignFont').value = p.font || d.font;
                const activeLines = p.lines || d.lines;
                $('diaryDesignLines').querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.lines === activeLines));
                $('diaryDesignTexture').querySelectorAll('button').forEach(b => b.classList.toggle('active', b.dataset.texture === (d.texture || 'none')));
                if (!isPage) refreshPrivacyStatus();
                $('diaryDesignBackdrop').classList.remove('hidden');
            }
            $('diaryDesignBtn').addEventListener('click', (e) => { e.stopPropagation(); openDesignPopover('diary'); });
            $('diaryTocDesignBtn').addEventListener('click', (e) => { e.stopPropagation(); openDesignPopover('diary'); });
            $('diaryBookDesignBtn').addEventListener('click', (e) => { e.stopPropagation(); openDesignPopover('page'); });
            function livePreviewCurrentPage() {
                const slotEl = $('diaryPage' + state.activeSlot.toUpperCase());
                if (slotEl && designPopoverEntry) fillPageEl(slotEl, designPopoverEntry);
            }
            function applyDesignLive() {
                if (designPopoverMode === 'page' && designPopoverEntry) {
                    const p = designPopoverEntry.page_style = designPopoverEntry.page_style || {};
                    p.pageBg = $('diaryDesignPageBg').value;
                    p.ink = $('diaryDesignInk').value;
                    p.font = $('diaryDesignFont').value;
                    livePreviewCurrentPage();
                    return;
                }
                const d = state.design[state.author];
                d.monogram = $('diaryDesignMonogram').value || DESIGN_DEFAULTS.monogram;
                d.title = $('diaryDesignTitle').value || DESIGN_DEFAULTS.title;
                d.subtitle = $('diaryDesignSubtitle').value || DESIGN_DEFAULTS.subtitle;
                d.coverA = $('diaryDesignCoverA').value;
                d.coverB = $('diaryDesignCoverB').value;
                d.ribbon = $('diaryDesignRibbon').value;
                d.pageBg = $('diaryDesignPageBg').value;
                d.ink = $('diaryDesignInk').value;
                d.font = $('diaryDesignFont').value;
                renderCover();
                if (state.view === 'book') renderBook();
            }
            ['diaryDesignMonogram', 'diaryDesignTitle', 'diaryDesignSubtitle', 'diaryDesignCoverA', 'diaryDesignCoverB', 'diaryDesignRibbon', 'diaryDesignPageBg', 'diaryDesignInk', 'diaryDesignFont']
                .forEach(id => $(id).addEventListener('input', applyDesignLive));
            $('diaryDesignFont').addEventListener('change', applyDesignLive);
            $('diaryDesignLines').addEventListener('click', (e) => {
                const btn = e.target.closest('button[data-lines]');
                if (!btn) return;
                e.stopPropagation();
                $('diaryDesignLines').querySelectorAll('button').forEach(b => b.classList.toggle('active', b === btn));
                if (designPopoverMode === 'page' && designPopoverEntry) {
                    const p = designPopoverEntry.page_style = designPopoverEntry.page_style || {};
                    p.lines = btn.dataset.lines;
                    livePreviewCurrentPage();
                    return;
                }
                state.design[state.author].lines = btn.dataset.lines;
                if (state.view === 'book') renderBook();
            });
            $('diaryDesignTexture').addEventListener('click', (e) => {
                const btn = e.target.closest('button[data-texture]');
                if (!btn) return;
                e.stopPropagation();
                state.design[state.author].texture = btn.dataset.texture;
                $('diaryDesignTexture').querySelectorAll('button').forEach(b => b.classList.toggle('active', b === btn));
                renderCover();
            });
            $('diaryCoverPhotoUploadBtn').addEventListener('click', (e) => { e.stopPropagation(); $('diaryCoverPhotoInput').click(); });
            $('diaryCoverPhotoInput').addEventListener('change', async (e) => {
                const file = e.target.files && e.target.files[0];
                e.target.value = '';
                if (!file || !sb) { if (!sb) showToast("Couldn't upload — not connected."); return; }
                showToast('Uploading cover photo…');
                try {
                    const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
                    const path = state.author + '/cover-' + Date.now() + '.' + ext;
                    const { blob: uploadBlob, contentType } = await window.vaultEncryptBlobForUpload(file, file.type ||
                        'image/jpeg');
                    const { error: upErr } = await sb.storage.from(IMAGES_BUCKET).upload(path, uploadBlob, { upsert:
                        true, contentType });
                    if (upErr) throw upErr;
                    const { data: pub } = sb.storage.from(IMAGES_BUCKET).getPublicUrl(path);
                    // We already have the plaintext bytes right here —
                    // no need for a round trip (signed URL + decrypt) to
                    // show what was just uploaded.
                    state.design[state.author].coverPhoto = URL.createObjectURL(file);
                    state.design[state.author].coverPhotoUrl = pub && pub.publicUrl;
                    state.design[state.author].coverPhotoPath = path;
                    renderCover();
                    saveDesign(state.author);
                    showToast('Cover photo added.');
                } catch (err) {
                    console.error('Cover photo upload failed:', err);
                    showToast("Couldn't upload that photo" + (err && err.message ? `: ${err.message}` : '.'));
                }
            });
            $('diaryCoverPhotoRemoveBtn').addEventListener('click', (e) => {
                e.stopPropagation();
                state.design[state.author].coverPhoto = '';
                state.design[state.author].coverPhotoUrl = null;
                state.design[state.author].coverPhotoPath = null;
                renderCover();
                saveDesign(state.author);
                showToast('Cover photo removed.');
            });
            $('diaryQuickThemes').addEventListener('click', (e) => {
                const btn = e.target.closest('button[data-theme]');
                if (!btn) return;
                e.stopPropagation();
                const preset = QUICK_THEMES[btn.dataset.theme];
                if (!preset) return;
                Object.assign(state.design[state.author], preset);
                openDesignPopover('diary');
                renderCover();
                if (state.view === 'book') renderBook();
            });
            $('diaryDesignResetBtn').addEventListener('click', (e) => {
                e.stopPropagation();
                if (designPopoverMode === 'page' && designPopoverEntry) {
                    // Clears this page's override so it falls back to
                    // the diary-wide default, rather than resetting
                    // every page's look.
                    designPopoverEntry.page_style = null;
                    openDesignPopover('page');
                    livePreviewCurrentPage();
                    return;
                }
                state.design[state.author] = { ...DESIGN_DEFAULTS, monogram: state.author };
                openDesignPopover('diary');
                applyDesignLive();
            });
            function closeDesignPopover() {
                $('diaryDesignBackdrop').classList.add('hidden');
                if (designPopoverMode === 'page' && designPopoverEntry) {
                    saveEntryField(designPopoverEntry, { page_style: designPopoverEntry.page_style || null });
                    designPopoverEntry = null;
                } else {
                    saveDesign(state.author);
                }
            }
            $('diaryDesignDoneBtn').addEventListener('click', (e) => { e.stopPropagation(); closeDesignPopover(); });
            $('diaryDesignCloseBtn').addEventListener('click', (e) => { e.stopPropagation(); closeDesignPopover(); });

            $('diaryPrivacyEditBtn').addEventListener('click', (e) => { e.stopPropagation(); $('diaryPrivacyEditPanel').classList.toggle('hidden'); });
            $('diaryPrivacyCancelBtn').addEventListener('click', (e) => { e.stopPropagation(); refreshPrivacyStatus(); });
            $('diaryPrivacySaveBtn').addEventListener('click', async (e) => {
                e.stopPropagation();
                const p1 = $('diaryPrivacyPin1').value.trim();
                const p2 = $('diaryPrivacyPin2').value.trim();
                if (!p1 && !p2) {
                    await saveSettingsField(state.author, { has_lock: false, passcode_hash: null, hint: '' });
                    showToast('Passcode removed.');
                    refreshPrivacyStatus();
                    return;
                }
                if (!/^\d{4,6}$/.test(p1)) { showToast('Passcode must be 4–6 digits.'); return; }
                if (p1 !== p2) { showToast("Passcodes don't match."); return; }
                const hash = await sha256Hex(p1);
                await saveSettingsField(state.author, { has_lock: true, passcode_hash: hash, hint: $('diaryPrivacyHint').value.trim() });
                showToast('Passcode set.');
                refreshPrivacyStatus();
            });
            // Same Enter-to-submit convenience as the unlock field above.
            [$('diaryPrivacyPin1'), $('diaryPrivacyPin2'), $('diaryPrivacyHint')].forEach(el => {
                el.addEventListener('keydown', (e) => {
                    if (e.key === 'Enter') { e.preventDefault(); $('diaryPrivacySaveBtn').click(); }
                });
            });

            document.querySelectorAll('.diary-popover-backdrop').forEach(bd => {
                bd.addEventListener('click', (e) => { if (e.target === bd) bd.classList.add('hidden'); });
            });

            /* ================= PUBLIC ENTRY POINT ================= */
            // See the main script's own copy of this comment — same
            // purpose (a backgrounded tab's frozen refresh timer can
            // leave this module's own separate client holding an
            // expired token by the time the diary's opened), kept local
            // since this module is self-contained.
            async function ensureFreshSession() {
                if (!sb) return;
                try { await sb.auth.getSession(); }
                catch (err) { console.error('Could not refresh diary session:', err); }
            }
            async function openDiary() {
                state._prevBodyOverflow = document.body.style.overflow;
                state._prevHtmlOverflow = document.documentElement.style.overflow;
                document.body.style.overflow = 'hidden';
                document.documentElement.style.overflow = 'hidden';
                overlay.classList.remove('hidden');
                await ensureFreshSession();
                if (!state.loaded) await loadEntries();
                await loadSettings(state.author);
                renderCover();
                showView('cover');
            }
            window.openDiary = openDiary;
            const openBtn = $('diaryOpenBtn');
            if (openBtn) openBtn.addEventListener('click', openDiary);

            /* ================= KEEP POPOVERS ABOVE THE KEYBOARD =================
               Every diary popover (the lock-passcode sheet, and the
               design/privacy settings sheet) is a fixed, bottom-anchored
               sheet. On mobile, the on-screen keyboard shrinks the
               visible area without shrinking window.innerHeight, so a
               plain inset:0 sheet ends up sitting partly *behind* the
               keyboard instead of above it — exactly what was hiding the
               passcode field while typing. Same fix the chat panel
               already uses elsewhere on this page: constrain the
               backdrop's own height to visualViewport's height so its
               bottom-anchored card lifts to sit right above the
               keyboard instead of underneath it. */
            (function keepDiaryPopoversAboveKeyboard() {
                const backdrops = Array.from(document.querySelectorAll('.diary-popover-backdrop'));
                if (!backdrops.length) return;
                function update() {
                    const vv = window.visualViewport;
                    const visibleH = vv ? vv.height : window.innerHeight;
                    const keyboardOpen = visibleH < window.innerHeight - 80;
                    backdrops.forEach(bd => {
                        if (bd.classList.contains('hidden')) return;
                        bd.style.height = keyboardOpen ? visibleH + 'px' : '';
                    });
                    if (keyboardOpen) {
                        const active = document.activeElement;
                        if (active && active.closest('.diary-popover-card')) {
                            setTimeout(() => active.scrollIntoView({ block: 'center' }), 60);
                        }
                    }
                }
                if (window.visualViewport) {
                    window.visualViewport.addEventListener('resize', update);
                    window.visualViewport.addEventListener('scroll', update);
                }
                backdrops.forEach(bd => {
                    bd.addEventListener('focusin', () => setTimeout(update, 80));
                    bd.addEventListener('focusout', () => setTimeout(update, 350));
                });
            })();

            if (!sb) console.warn('diary: Supabase client not available — entries will not persist.');
        } catch (err) {
            console.error('Diary module failed to initialize (core site unaffected):', err);
        }
    })();
    