    /* ═══════════════════════════════════════════════════════════════
       "Just Us" — private, login-gated photo section.
       This is UI ONLY. The real access control lives in Supabase:
       Row Level Security policies on secure_photos and on the
       secure-photos storage bucket, both scoped to
       auth.email() IN (the two allowed addresses) — enforced by
       Postgres itself, not by anything in this script. Even if every
       line here were deleted, the data underneath stays locked. This
       module just reflects whether a valid session exists and gives
       the two of you a way to create one. Wrapped in try/catch and
       fully self-contained (its own Supabase client) so a failure
       here can't affect the rest of the site. ═══════════════════════ */
    (function secureSection() {
        try {
            const SUPABASE_URL = 'https://cctlzqlchijwrxrxnmmm.supabase.co';
            const SUPABASE_ANON_KEY =
                'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNjdGx6cWxjaGlqd3J4cnhubW1tIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5MDg1NTksImV4cCI6MjA5OTQ4NDU1OX0.5cEM69NsRjiN2d1XqzFcqVmSp8Db0AqxRr6wLJmm5Yc';
            if (!window.supabase) { console.warn('secureSection: Supabase JS not loaded.'); return; }
            const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
                // persistSession stays true so a same-tab page refresh
                // doesn't force a re-login mid-visit — but the storage
                // it persists TO matters: localStorage (the default)
                // survives closing and reopening the site entirely, which
                // is exactly what shouldn't happen here. sessionStorage
                // is scoped to this tab's lifetime — cleared the moment
                // the tab/app is closed — so closing and reopening always
                // lands back on the passcode screen, while a plain reload
                // of the still-open tab does not.
                auth: { persistSession: true, autoRefreshToken: true, storageKey: 'sb-just-us-auth',
                    storage: window.sessionStorage }
            });

            const ALLOWED = ['kavisetti2001@gmail.com', 'lalithamalavika@gmail.com'];
            const BUCKET = 'secure-photos';
            const IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes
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

            /* ═══════════════════ End-to-end encryption ═══════════════════
               Everything content-bearing here — photo/video/voice bytes,
               captions, replies, the secret-reveal hint text, and the
               secret-reveal passcode hash — is encrypted client-side
               with AES-GCM, same as the rest of the site now. The actual
               crypto primitives and the one shared key live in the main
               script (see its own header comment, right after the
               Supabase client setup) and are exposed on window so this
               separate, self-contained script block shares that one key
               rather than keeping its own — Just Us used to have its own
               separate vault/passphrase before the site-wide one existed;
               that's gone now, in favor of the one set up during device
               registration, ahead of the password screen. */
            const vaultEncryptBytes = window.vaultEncryptBytes;
            const vaultDecryptBytes = window.vaultDecryptBytes;
            const vaultEncryptText = window.vaultEncryptText;
            const vaultDecryptText = window.vaultDecryptText;
            const decryptToObjectUrl = window.decryptToObjectUrl;
            const mimeFromPath = window.mimeFromPath;
            // Encrypts whichever of these fields are present, leaving the
            // structural ones (filter_id, is_secret) alone — the shared
            // shape used right before every insert into secure_photos.
            async function encryptExtraFields(extra) {
                return {
                    ...extra,
                    caption: await vaultEncryptText(extra.caption),
                    secret_password_hash: await vaultEncryptText(extra.secret_password_hash),
                    overlay_text: await vaultEncryptText(extra.overlay_text)
                };
            }

            // Row ids whose "✨ so-and-so revealed this!" badge rendered
            // during THIS visit to the section — flushed (marked seen in
            // the database, downgrading them to the plain permanent
            // "secret reveal" tag from then on) the moment the visit
            // ends, by flushRevealAcks() below. That's what makes the
            // badge "shows on the entrance right after a reveal, gone by
            // the next entrance" rather than tied to any fixed delay.
            let pendingRevealAcks = new Set();
            async function flushRevealAcks() {
                if (!pendingRevealAcks.size) return;
                const ids = Array.from(pendingRevealAcks);
                pendingRevealAcks.clear();
                try {
                    await sb.from('secure_photos').update({ reveal_seen_by_uploader: true }).in('id', ids);
                } catch (err) { console.error('secureSection: could not flush reveal acknowledgements', err); }
            }
            const UNDO_WINDOW_MS = 6000;
            // showToast is exposed on window by the main script specifically
            // so standalone script blocks like this one can use the site's
            // own aesthetic toast instead of falling back to window.alert().
            const toast = (msg, opts) => { if (typeof window.showToast === 'function') window.showToast(msg, opts); };

            const $ = (id) => document.getElementById(id);
            const wall = $('secureWall');
            const lockScreen = $('secureLockScreen');
            const galleryScreen = $('secureGalleryScreen');
            const identityRow = $('secureIdentityRow');
            const emailInput = $('secureEmailInput');
            const passwordInput = $('securePasswordInput');
            const confirmInput = $('secureConfirmInput');
            const errorMsg = $('secureErrorMsg');
            const authForm = $('secureAuthForm');
            const submitBtn = $('secureSubmitBtn');
            const toggleModeBtn = $('secureToggleModeBtn');
            const forgotBtn = $('secureForgotBtn');
            const uploadInput = $('secureUploadInput');
            const uploadStatus = $('secureUploadStatus');
            const photoRow = $('securePhotoRow');
            const emptyMsg = $('secureEmptyMsg');
            const favFilterBtn = $('secureFavFilterBtn');
            const sortBtn = $('secureSortBtn');
            const hisBtn = $('secureHisBtn');
            const herBtn = $('secureHerBtn');
            const logoutBtn = $('secureLogoutBtn');
            const closeBtn = $('secureSectionCloseBtn');
            const openBtn = $('navDockMoreSecure');

            // "Add memory" popup (caption + filter + quality + secret-reveal)
            const addModal = $('secureAddModal');
            const addModalTitle = $('secureAddModalTitle');
            const addModalClose = $('secureAddModalClose');
            const addPreviewImg = $('secureAddPreviewImg');
            const addPreviewVideo = $('secureAddPreviewVideo');
            const addVignette = $('secureAddVignette');
            const addCaptionInput = $('secureAddCaptionInput');
            const addFilterRow = $('secureAddFilterRow');
            const addQualityToggle = $('secureQualityToggle');
            const addSecretToggle = $('secureSecretToggle');
            const addSecretField = $('secureSecretField');
            const addSecretPasswordInput = $('secureSecretPasswordInput');
            const addSecretConfirmInput = $('secureSecretConfirmInput');
            const addSecretHintInput = $('secureSecretHintInput');
            const addErrorEl = $('secureAddError');
            const addConfirmBtn = $('secureAddConfirmBtn');
            const addCancelBtn = $('secureAddCancelBtn');
            const addStatus = $('secureAddStatus');

            // Enter-passcode popup (for revealing a secret photo/video)
            const passcodeOverlay = $('securePasscodeOverlay');
            const passcodeCloseBtn = $('securePasscodeCloseBtn');
            const passcodeHintEl = $('securePasscodeHint');
            const passcodeInput = $('securePasscodeInput');
            const passcodeErrorEl = $('securePasscodeError');
            const passcodeCancelBtn = $('securePasscodeCancelBtn');
            const passcodeSubmitBtn = $('securePasscodeSubmitBtn');

            if (!wall || !authForm) return;

            // Every other "wall" section on the site hides its siblings
            // the same way when it opens — replicated here by ID rather
            // than reaching into the main script's closure (this module
            // is deliberately standalone, see the header note above).
            const OTHER_WALL_IDS = ['notesWall', 'doodlesWall', 'moodsWall', 'capsulesWall', 'bucketWall',
                'constellationWall', 'gamesWall', 'specialDaysWall'
            ];

            let signUpMode = false;
            let currentUserEmail = null;
            // Filter/sort state for the toolbar's Favorites/Sort/His/Her
            // controls — client-side on top of the same loadPhotos() query.
            let favoritesOnly = false;
            let sortMode = 'latest'; // 'latest' | 'oldest' | 'shuffle'
            let personFilter = null; // null | one of ALLOWED
            const HIS_EMAIL = ALLOWED[0]; // kavisetti2001@gmail.com — J / Jaggu
            const HER_EMAIL = ALLOWED[1]; // lalithamalavika@gmail.com — M / Malavika
            // Friendly display names, matching the sign-in screen's own
            // "Jaggu" / "Malavika" identity buttons — used so the
            // secret-reveal checkbox (and the reveal-status badges below)
            // can name the actual person instead of a generic placeholder.
            const DISPLAY_NAME_BY_EMAIL = { [HIS_EMAIL]: 'Jaggu', [HER_EMAIL]: 'Malavika' };
            function otherPersonName() {
                const other = currentUserEmail === HIS_EMAIL ? HER_EMAIL :
                    (currentUserEmail === HER_EMAIL ? HIS_EMAIL : null);
                return (other && DISPLAY_NAME_BY_EMAIL[other]) || 'the other person';
            }
            function nameForKey(key) { return key === 'j' ? DISPLAY_NAME_BY_EMAIL[HIS_EMAIL] : (key === 'm' ?
                DISPLAY_NAME_BY_EMAIL[HER_EMAIL] : 'they'); }
            // Maps a signed-in email to the short key used by the
            // secret-reveal columns (revealed_by_j / revealed_by_m).
            function keyForEmail(email) {
                if (email === HIS_EMAIL) return 'j';
                if (email === HER_EMAIL) return 'm';
                return null;
            }

            /* ───────────── passcode hashing ─────────────
               The passcode itself is never stored — only a SHA-256 hash of
               it, computed client-side via the Web Crypto API (available
               on every modern browser over https). This is a "don't ask
               the same person twice" mechanism between the two of you,
               not a defense against a determined attacker with database
               access — same trust model as everything else in this
               section (see the header note up top). */
            async function sha256Hex(text) {
                const bytes = new TextEncoder().encode(text);
                const digest = await crypto.subtle.digest('SHA-256', bytes);
                return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
            }

            /* ───────────── filters for the "Add memory" popup ─────────────
               Same filter recipes (and the same Black & White / Golden
               Hour pair) as the main memory wall's own upload popup, so
               a "Golden Hour" photo looks the same whichever wall it's
               added from. The filter is baked into the actual image/video
               pixels before upload (via canvas) rather than applied live
               with CSS, so it survives downloads, signed URLs, anywhere
               the file ends up — not just inside this page. */
            const SECURE_FILTERS = [
                { key: 'none', label: 'As it is', css: 'none' },
                { key: 'bw', label: 'Black & White', css: 'grayscale(1) contrast(1.12)' },
                { key: 'goldenhour', label: 'Golden Hour',
                    css: 'sepia(0.2) saturate(1.3) contrast(1.08) brightness(1.05) hue-rotate(-6deg)', vignette: true },
                { key: 'vintage', label: 'Vintage', css: 'sepia(0.5) contrast(1.05) brightness(0.96) saturate(1.15)',
                    vignette: true },
                { key: 'cool', label: 'Cool Tone', css: 'saturate(1.05) hue-rotate(-6deg) brightness(1.03) contrast(1.03)' },
                { key: 'bright', label: 'Bright & Airy', css: 'brightness(1.14) saturate(0.88) contrast(0.94)' },
                { key: 'dramatic', label: 'Dramatic', css: 'contrast(1.32) saturate(1.18) brightness(0.9)' },
                { key: 'faded', label: 'Faded', css: 'contrast(0.82) brightness(1.1) saturate(0.7)' },
            ];
            function getSecureFilter(key) { return SECURE_FILTERS.find(f => f.key === key) || SECURE_FILTERS[0]; }

            function fileToImage(file) {
                return new Promise((resolve, reject) => {
                    const img = new Image();
                    const url = URL.createObjectURL(file);
                    img.onload = () => resolve({ img, url });
                    img.onerror = reject;
                    img.src = url;
                });
            }
            // Grabs a single frame from a video file to use as the source
            // for the filter-chip thumbnails in the Add-memory popup —
            // the live preview player shows the real video with the
            // filter applied via CSS, this frame is only for the small
            // filter swatches.
            function videoPosterImage(file) {
                return new Promise((resolve, reject) => {
                    const video = document.createElement('video');
                    video.muted = true;
                    video.playsInline = true;
                    video.preload = 'auto';
                    const url = URL.createObjectURL(file);
                    video.src = url;
                    let settled = false;
                    function finish() {
                        if (settled) return;
                        settled = true;
                        try {
                            const canvas = document.createElement('canvas');
                            canvas.width = video.videoWidth || 320;
                            canvas.height = video.videoHeight || 240;
                            canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
                            URL.revokeObjectURL(url);
                            const img = new Image();
                            img.onload = () => resolve({ img, url: null });
                            img.onerror = reject;
                            img.src = canvas.toDataURL('image/jpeg', .82);
                        } catch (e) { URL.revokeObjectURL(url); reject(e); }
                    }
                    video.addEventListener('loadeddata', () => {
                        try { video.currentTime = Math.min(0.2, (video.duration || 1) / 3); } catch (e) { finish(); }
                    });
                    video.addEventListener('seeked', finish);
                    video.addEventListener('error', () => { URL.revokeObjectURL(url); reject(new Error(
                        'Could not read video frame.')); });
                    setTimeout(finish, 1500); // safety net if 'seeked' never fires on some browsers
                });
            }
            function drawWithFilter(ctx, img, w, h, filterCss, withVignette) {
                ctx.filter = filterCss || 'none';
                ctx.drawImage(img, 0, 0, w, h);
                ctx.filter = 'none';
                if (withVignette) {
                    const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(
                        w, h) * 0.7);
                    grad.addColorStop(0, 'rgba(0,0,0,0)');
                    grad.addColorStop(1, 'rgba(60,40,20,0.18)');
                    ctx.fillStyle = grad;
                    ctx.fillRect(0, 0, w, h);
                }
            }
            const SECURE_MAX_DIMENSION = 1920;
            const SECURE_JPEG_QUALITY = 0.85;
            const SECURE_JPEG_QUALITY_HIGH = 0.95;
            // Bakes the chosen filter into the actual photo pixels (and
            // downsizes it, unless "upload original quality" is ticked)
            // via an offscreen canvas — this is the "compress automatically
            // unless the tickbox is checked" step for photos.
            async function processPhotoFile(file, filterKey, keepOriginal) {
                const { img, url } = await fileToImage(file);
                let w = img.naturalWidth,
                    h = img.naturalHeight;
                if (!keepOriginal && Math.max(w, h) > SECURE_MAX_DIMENSION) {
                    const scale = SECURE_MAX_DIMENSION / Math.max(w, h);
                    w = Math.round(w * scale);
                    h = Math.round(h * scale);
                }
                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                const filter = getSecureFilter(filterKey);
                drawWithFilter(ctx, img, w, h, filter.css, filter.vignette);
                URL.revokeObjectURL(url);
                const quality = keepOriginal ? SECURE_JPEG_QUALITY_HIGH : SECURE_JPEG_QUALITY;
                return new Promise(resolve => canvas.toBlob(b => resolve(b), 'image/jpeg', quality));
            }
            function makeFilterThumb(posterImg, filterKey) {
                const size = 52;
                const canvas = document.createElement('canvas');
                canvas.width = size;
                canvas.height = size;
                const ctx = canvas.getContext('2d');
                const scale = Math.max(size / posterImg.naturalWidth, size / posterImg.naturalHeight);
                const dw = posterImg.naturalWidth * scale,
                    dh = posterImg.naturalHeight * scale;
                ctx.save();
                ctx.translate((size - dw) / 2, (size - dh) / 2);
                const filter = getSecureFilter(filterKey);
                ctx.filter = filter.css || 'none';
                ctx.drawImage(posterImg, 0, 0, dw, dh);
                ctx.restore();
                return canvas.toDataURL('image/jpeg', 0.82);
            }
            // Decides the initial revealed_by_j / revealed_by_m values for
            // a new row: a non-secret upload is visible to both right
            // away; a secret one starts revealed only for whoever just
            // added it — the other person has to enter the passcode once.
            function revealedFieldsForUpload(isSecret) {
                const uploaderKey = keyForEmail(currentUserEmail);
                if (!isSecret || !uploaderKey) return { revealed_by_j: true, revealed_by_m: true };
                return { revealed_by_j: uploaderKey === 'j', revealed_by_m: uploaderKey === 'm' };
            }

            function showError(msg) {
                errorMsg.textContent = msg;
                errorMsg.classList.toggle('hidden', !msg);
            }

            function pickIdentity(btn) {
                identityRow.querySelectorAll('.secure-identity-btn').forEach(b => b.classList.toggle('active', b === btn));
                emailInput.value = btn.dataset.email;
                submitBtn.disabled = false;
                showError('');
            }
            identityRow.querySelectorAll('.secure-identity-btn').forEach(btn => {
                btn.addEventListener('click', () => pickIdentity(btn));
            });

            function setSignUpMode(on) {
                signUpMode = on;
                confirmInput.classList.toggle('hidden', !on);
                submitBtn.textContent = on ? 'Create account' : 'Sign in';
                toggleModeBtn.textContent = on ? 'Already have an account? Sign in' : 'First time here? Create your account';
                showError('');
            }
            toggleModeBtn.addEventListener('click', () => setSignUpMode(!signUpMode));

            forgotBtn.addEventListener('click', async () => {
                if (!emailInput.value) { showError('Pick who you are first.'); return; }
                showError('');
                const { error } = await sb.auth.resetPasswordForEmail(emailInput.value);
                showError(error ? error.message : 'Password reset email sent — check your inbox.');
            });

            authForm.addEventListener('submit', async (e) => {
                e.preventDefault();
                const email = emailInput.value;
                const password = passwordInput.value;
                if (!ALLOWED.includes(email)) { showError('Pick who you are first.'); return; }
                if (!password || password.length < 8) { showError('Password needs to be at least 8 characters.'); return; }
                submitBtn.disabled = true;
                showError('');
                try {
                    if (signUpMode) {
                        if (password !== confirmInput.value) { showError("Passwords don't match."); return; }
                        const { error } = await sb.auth.signUp({ email, password });
                        if (error) { showError(error.message); return; }
                        showError('Account created — check your email to confirm it, then sign in.');
                        setSignUpMode(false);
                    } else {
                        const { error } = await sb.auth.signInWithPassword({ email, password });
                        if (error) { showError(error.message); return; }
                        passwordInput.value = '';
                        await enterVaultGate();
                    }
                } finally {
                    submitBtn.disabled = false;
                }
            });

            // Chat belongs in here only while this section is unlocked: it
            // reads this class for its bubble, and closes on the event.
            function setChatAllowed(yes) {
                document.body.classList.toggle('secure-locked', !yes);
                if (!yes) document.dispatchEvent(new CustomEvent('olu:justus-locked'));
            }

            function openWall() {
                OTHER_WALL_IDS.forEach(id => { const el = document.getElementById(id); if (el) el.classList.add('hidden'); });
                // Full takeover: nothing else from the site should be
                // visible or reachable while this is open. The nav dock
                // is fixed-position and would otherwise float on top of
                // (or peek from behind) this section regardless of
                // scroll position, so it's explicitly hidden too.
                const navDock = document.getElementById('navDockWrap');
                if (navDock) navDock.classList.add('secure-hide-behind');
                document.body.classList.add('secure-section-open');
                setChatAllowed(false); // until enterGallery() says it's unlocked
                wall.classList.remove('hidden');
                wall.scrollTop = 0;
                // Shares the main site's back-button/screen-stack system
                // (see its own header comment) instead of pushing a
                // separate, unrelated history entry — that used to mean
                // closing something else on top of this (chat, say) via
                // its own history.back() would blindly trip this
                // section's popstate listener too and close it as well.
                // One shared stack means only the actual top screen
                // reacts to a given back. Falls back to the old
                // standalone behavior if that shared stack isn't
                // available for any reason (this section is meant to
                // survive the rest of the site failing).
                if (typeof window.openBackable === 'function') window.openBackable('justUs', closeWallUI);
                else { usingFallbackHistory = true; history.pushState({ secureSection: true }, ''); }
                sb.auth.getSession().then(({ data }) => {
                    if (data && data.session) enterVaultGate();
                    else showLockScreen();
                });
            }
            // The actual "hide this screen" work, and nothing else — this
            // is the contract window.openBackable's onClose expects (no
            // history manipulation of its own; see the main script's note
            // above openBackable for why).
            function closeWallUI() {
                wall.classList.add('hidden');
                showPrivacyShield();
                const navDock = document.getElementById('navDockWrap');
                if (navDock) navDock.classList.remove('secure-hide-behind');
                document.body.classList.remove('secure-section-open', 'secure-locked');
                flushRevealAcks();
            }
            let usingFallbackHistory = false;
            function closeWall() {
                if (typeof window.backableClose === 'function') window.backableClose('justUs');
                else closeWallUI();
            }
            if (openBtn) openBtn.addEventListener('click', openWall);
            closeBtn.addEventListener('click', closeWall);
            // Fallback-only: device/browser back button closes it too,
            // same as the ✕ — but only wired up when the shared stack
            // isn't available, since that stack already covers this via
            // closeWallUI as its onClose.
            window.addEventListener('popstate', () => {
                if (usingFallbackHistory && !wall.classList.contains('hidden')) closeWallUI();
            });

            function showLockScreen() {
                setChatAllowed(false);
                lockScreen.classList.remove('hidden');
                galleryScreen.classList.add('hidden');
                passwordInput.value = ''; confirmInput.value = '';
                showError('');
                showPrivacyShield();
                // Signed out: nothing private stays on the page, not even hidden.
                loads++; shown = []; hung.clear(); photoRow.replaceChildren();
                if (kit) kit.open.forget(TABLE);
            }

            // The encryption vault itself is set up once, site-wide,
            // during device registration (see the main script) — well
            // before Just Us is even reachable, since that registration
            // sits in front of the site's own password screen. By the
            // time someone gets here the key should already be cached;
            // this just guards the (should-be-unreachable) case where it
            // isn't, rather than silently trying to render undecryptable
            // content.
            function enterVaultGate() {
                if (typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey()) {
                    return enterGallery();
                }
                showError('Encryption isn\u2019t set up on this device yet — reload the site and complete ' +
                    'the registration screen first.');
                return Promise.resolve();
            }

            function showPrivacyShield() { galleryScreen.classList.add('privacy-locked'); closeOpened(); }
            function revealPrivacyShield() { galleryScreen.classList.remove('privacy-locked'); }
            // Listens on the whole wall, not just the shield's own hint box —
            // that box is only as tall as the gallery's actual content
            // (often much shorter than the screen), so a shield-only
            // listener only caught double-taps in that small top area.
            // This works anywhere on screen while the shield is up.
            let lastShieldTap = 0;
            wall.addEventListener('dblclick', (e) => {
                if (!galleryScreen.classList.contains('privacy-locked')) return;
                // Without this, the same double-tap that reveals the
                // gallery also lands as a click on whatever card/button is
                // now sitting underneath it (a "ghost click" straight
                // through to content that was blurred a moment ago).
                e.preventDefault();
                e.stopPropagation();
                revealPrivacyShield();
            });
            wall.addEventListener('touchend', (e) => {
                if (!galleryScreen.classList.contains('privacy-locked')) return;
                const now = Date.now();
                if (now - lastShieldTap < 350) {
                    e.preventDefault();
                    e.stopPropagation();
                    revealPrivacyShield();
                }
                lastShieldTap = now;
            });
            // Re-cover if the tab/app is backgrounded while this section is
            // open, same reasoning as the idle auto-lock further below.
            document.addEventListener('visibilitychange', () => {
                if (document.hidden && !wall.classList.contains('hidden')) showPrivacyShield();
            });

            async function enterGallery() {
                lockScreen.classList.add('hidden');
                galleryScreen.classList.remove('hidden');
                setChatAllowed(true);
                // secure_photos.uploaded_by is NOT NULL in Supabase — grab the
                // signed-in email now so uploads below can actually satisfy it.
                const { data: sessData } = await sb.auth.getSession();
                currentUserEmail = (sessData && sessData.session && sessData.session.user) ?
                    sessData.session.user.email : null;
                showPrivacyShield();
                await loadPhotos();
            }

            logoutBtn.addEventListener('click', async () => {
                flushRevealAcks();
                await sb.auth.signOut();
                showLockScreen();
            });

            const SORT_LABELS = { latest: 'Sort: Latest', oldest: 'Sort: Oldest', shuffle: 'Sort: Shuffle' };
            const SORT_CYCLE = ['latest', 'oldest', 'shuffle'];
            favFilterBtn.addEventListener('click', () => {
                favoritesOnly = !favoritesOnly;
                favFilterBtn.classList.toggle('active', favoritesOnly);
                favFilterBtn.textContent = favoritesOnly ? '♥ Favorites' : '♡ Favorites';
                loadPhotos();
            });
            sortBtn.addEventListener('click', () => {
                sortMode = SORT_CYCLE[(SORT_CYCLE.indexOf(sortMode) + 1) % SORT_CYCLE.length];
                sortBtn.textContent = SORT_LABELS[sortMode];
                sortBtn.classList.toggle('active', sortMode !== 'latest');
                loadPhotos();
            });
            hisBtn.addEventListener('click', () => {
                personFilter = (personFilter === HIS_EMAIL) ? null : HIS_EMAIL;
                hisBtn.classList.toggle('active', personFilter === HIS_EMAIL);
                herBtn.classList.remove('active');
                loadPhotos();
            });
            herBtn.addEventListener('click', () => {
                personFilter = (personFilter === HER_EMAIL) ? null : HER_EMAIL;
                herBtn.classList.toggle('active', personFilter === HER_EMAIL);
                hisBtn.classList.remove('active');
                loadPhotos();
            });

            // Mirrors window.resolveDecryptedText's philosophy (see the
            // main script's own copy of that comment) but for media
            // bytes rather than text: only attempt decryption if the
            // vault key is actually loaded, and fall back to the raw
            // (signed) URL if decryption fails — a row that was
            // uploaded before this was encrypted, or a session where the
            // passphrase hasn't been entered yet, should still show its
            // photo rather than silently vanishing from the gallery.
            async function resolveSecureMediaUrl(url, mimeType) {
                if (!url) return url;
                if (typeof window.getSiteVaultKey !== 'function' || !window.getSiteVaultKey()) return url;
                try {
                    return await decryptToObjectUrl(url, mimeType);
                } catch (err) {
                    return url;
                }
            }
            async function loadPhotos() {
                if (!C) { toast('This section needs the page to finish loading. Reload and try again.', { type: 'error' }); return; }
                const run = ++loads; photoRow.innerHTML = '';
                let query = sb.from('secure_photos').select('*');
                if (favoritesOnly) query = query.eq('favorite', true);
                if (personFilter) query = query.eq('uploaded_by', personFilter);
                query = query.order('created_at', { ascending: sortMode === 'oldest' });
                const { data, error } = await query;
                if (error) { toast('Could not load photos: ' + error.message, { type: 'error' }); return; }
                let rows = (data || []).filter((r) => !goingAway.has(r.id));
                if (sortMode === 'shuffle') {
                    for (let i = rows.length - 1; i > 0; i--) {
                        const j = Math.floor(Math.random() * (i + 1));
                        [rows[i], rows[j]] = [rows[j], rows[i]];
                    }
                }
                const filtered = favoritesOnly || personFilter;
                emptyMsg.textContent = (filtered && !rows.length) ?
                    'Nothing matches these filters yet.' : 'No photos yet — add your first one.';
                emptyMsg.classList.toggle('hidden', !!rows.length);
                const opened = await mapWithConcurrency(rows, 6, async (row) => {
                    try {
                        // Text fields first — decrypted in place so
                        // everything downstream (buildSecureCard, the
                        // lock-state badge, attemptUnlock's passcode
                        // comparison) just sees plaintext, same as before
                        // encryption existed. Uses the same safe,
                        // falls-back-to-raw-on-failure helper every other
                        // feature uses — a row that isn't actually
                        // encrypted yet (or a session where the vault key
                        // hasn't been loaded) shouldn't make the whole
                        // gallery disappear.
                        row.caption = await window.resolveDecryptedText(row.caption);
                        for (const k of ['reply_text', 'author_reply_text', 'reaction', 'author_reaction']) row[k] = await window.resolveDecryptedText(row[k]);
                        row.overlay_text = await window.resolveDecryptedText(row.overlay_text);
                        row.secret_password_hash = await window.resolveDecryptedText(row.secret_password_hash);

                        const isVideo = row.media_type === 'video';
                        // _signedUrl ends up holding a decrypted blob: URL,
                        // not the remote signed URL — the lightbox and
                        // "save to device" both just read this property
                        // and need no changes, since they already treat
                        // it as an opaque src. Same fallback philosophy as
                        // the text fields above: try to decrypt, but a row
                        // that isn't (yet) encrypted just shows as-is
                        // rather than vanishing. Cached by path so a
                        // reload doesn't redo this for an already-resolved
                        // file.
                        row._signedUrl = await window.resolveCachedMediaUrl(row.storage_path, async () => {
                            const { data: signed } = await sb.storage.from(BUCKET).createSignedUrl(row.storage_path, SIGNED_URL_TTL);
                            return signed ? await resolveSecureMediaUrl(signed.signedUrl, mimeFromPath(row.storage_path, isVideo)) : null;
                        }) || '';
                        return row;
                    } catch (err) {
                        // One bad row (a missing file, a signing hiccup) should
                        // never take the rest of the gallery down with it —
                        // this is what used to make only the newest photo ever
                        // show up: an uncaught error here silently broke the
                        // whole loop after the first item.
                        console.error('secureSection: could not open a photo row', row && row.id, err);
                        return null;
                    }
                });
                if (run !== loads) return; // a newer load has begun, or you signed out
                shown = opened.filter(Boolean).map(fromColumns);
                hung.clear();
                photoRow.replaceChildren(...shown.map((row) => {
                    try { return buildSecureCard(row); } catch (err) { console.error('secureSection: could not draw a card', row.id, err); return ''; }
                }));
                kit.open.sync();
            }

            /* ───────────── the photos: the same cards as everywhere else ─────────────
               The look of a card (and of an opened one) is borrowed from the
               main page. The data never is: everything below reads and writes
               through this section's own signed-in client and its own bucket. */
            const kit = window.oluCardTools || null;
            const numFor = (email) => (email === HER_EMAIL ? 2 : 1);
            const TABLE = 'secure_photos';
            // The card kit speaks of reply / reply_audio_path; this table
            // calls the same things reply_text / reply_voice_path.
            const COLUMNS = { reply: 'reply_text', author_reply: 'author_reply_text', reply_audio_path: 'reply_voice_path',
                author_reply_audio_path: 'author_reply_voice_path', reaction_audio_path: 'reaction_voice_path',
                author_reaction_audio_path: 'author_reaction_voice_path' };
            function toColumns(patch) {
                const out = {};
                for (const [k, v] of Object.entries(patch)) if (!k.endsWith('_audio_url')) out[COLUMNS[k] || k] = v;
                return out;
            }
            function fromColumns(row) {
                row.author = numFor(row.uploaded_by);
                for (const [name, col] of Object.entries(COLUMNS)) row[name] = row[col] || null;
                for (const who of ['', 'author_']) for (const what of ['reply', 'reaction']) row[who + what + '_audio_url'] = row[who + what + '_audio_path'];
                return row;
            }
            const voiceUrl = (url, path) => window.resolveCachedMediaUrl(path, async () => {
                const { data: signed } = await sb.storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_TTL);
                return signed ? resolveSecureMediaUrl(signed.signedUrl, 'audio/webm') : null;
            });
            const C = kit && window.createOluCards({
                ...kit, supabase: sb, showToast: toast, voiceBucket: BUCKET, columns: toColumns,
                myAuthorNum: () => numFor(currentUserEmail), otherAuthorNum: () => 3 - numFor(currentUserEmail),
                resolvePlayableAudioUrl: voiceUrl,
                storeVoice: async (r) => {
                    const path = `voice-${crypto.randomUUID()}.${r.ext}`;
                    const up = await window.vaultEncryptBlobForUpload(r.blob, r.type);
                    const { error } = await sb.storage.from(BUCKET).upload(path, up.blob, { contentType: up.contentType });
                    if (error) throw error;
                    return { url: path, path };
                }
            });
            let shown = [], loads = 0;
            const hung = new Map(), goingAway = new Set();
            const redraw = (row) => { const c = hung.get(String(row.id)); if (c) c.draw(); };

            const fav = {
                get: (row) => !!row.favorite,
                set: async (row, on) => {
                    row.favorite = on;
                    const ok = await C.save(TABLE, row, { favorite: on });
                    if (!ok) { row.favorite = !on; toast('That favorite was not saved. Check your connection.', { type: 'error' }); }
                    redraw(row);
                    return ok;
                }
            };
            const voice = {
                get: (row) => (row.voice_path ? { url: row.voice_path, path: row.voice_path } : null),
                put: (row, v) => { row.voice_path = v ? v.path : null; },
                set: (row, v) => { voice.put(row, v); return C.save(TABLE, row, { voice_path: row.voice_path }); }
            };
            const mediaEl = (row, big) => {
                const { h } = C;
                if (row.media_type !== 'video') return h('img', { src: row._signedUrl, alt: 'A private photo', ...(big ? {} : { loading: 'lazy', decoding: 'async' }) });
                const v = h('video', big ? { src: row._signedUrl, controls: true, playsinline: true, loop: true } : { src: row._signedUrl, playsinline: true, preload: 'metadata' });
                if (big) v.play().catch(() => {}); else v.muted = true;
                return v;
            };
            const dateOf = (row) => (C.fmtDate(row.created_at));
            const spec = {
                table: TABLE, kit: C, name: 'Private photo', secure: true, fav, voice, list: () => shown.filter((r) => !r.__locked), changed: redraw,
                el: (row) => { const c = hung.get(String(row.id)); return c && c.el.isConnected ? c.el : null; },
                face: (el) => el.querySelector('.face'),
                front: (row) => C.h('div', { class: 'oc-polaroid' }, mediaEl(row, true), C.h('p', { class: 'oc-strip', text: dateOf(row) })),
                print: () => C.h('span', { class: 'oc-tape', 'aria-hidden': 'true' }),
                back: (row) => ({ lines: [row.caption, dateOf(row)], sign: row.author }),
                about: (row) => `Added by ${nameForKey(row.author === 2 ? 'm' : 'j')}, ${dateOf(row)}`,
                caption: { max: 200, get: (row) => row.caption, save: (row, v) => { row.caption = v; return C.save(TABLE, row, { caption: v }); } },
                full: (row) => { if (row.media_type !== 'video') kit.open.full(row._signedUrl); },
                tools: (row) => [row.media_type === 'video' ? null : { icon: 'expand', label: 'Full size', fn: () => kit.open.full(row._signedUrl) }],
                more: (row) => [{ icon: 'download', label: 'Save to this device', fn: () => saveMediaToDevice(row) },
                    { icon: 'bin', label: 'Delete it', danger: true, fn: () => { kit.open.away(); softDeletePhoto(row); } }]
            };
            // Everything opened from here goes at once when the section is
            // covered or locked: the open card, its full-size picture, any
            // voice still playing and the small emoji row.
            function closeOpened() {
                if (!kit) return;
                C.closeQuick();
                kit.voice.stop();
                if (kit.open.isOpen(TABLE)) kit.open.closeNow();
            }

            function buildSecureCard(row) {
                const { h } = C, key = keyForEmail(currentUserEmail), mine = row.uploaded_by === currentUserEmail;
                // Secret-reveal: locked for anyone but the uploader until
                // they've entered the correct passcode once — after that,
                // revealed_by_<them> flips true in the database forever,
                // so it never asks that viewer again.
                const locked = row.__locked = !!row.is_secret && !mine && !(key && row['revealed_by_' + key]);
                const media = h('div', { class: 'secure-media-wrap' + (locked ? ' secure-locked' : '') }, mediaEl(row)), layers = [];
                if (locked) layers.push(h('div', { class: 'secure-locked-layer' },
                    h('button', { type: 'button', class: 'locked-remove-btn', 'aria-label': 'Delete this photo', html: kit.icon('close'), onclick: (e) => { e.stopPropagation(); softDeletePhoto(row); } }),
                    h('span', { class: 'secure-locked-icon', html: kit.icon('lock') }), h('span', { class: 'secure-locked-hint', text: row.overlay_text || 'enter the passcode to reveal' }),
                    h('button', { type: 'button', class: 'secure-locked-unlock-btn', text: 'Enter passcode', onclick: (e) => { e.stopPropagation(); openPasscodeOverlay(row); } })));
                // Only the person who hid it sees a badge, and only while it
                // still says something: waiting, or just revealed.
                if (row.is_secret && mine) {
                    const other = key === 'j' ? 'm' : 'j', seen = !!row['revealed_by_' + other];
                    if (!seen || !row.reveal_seen_by_uploader) {
                        const text = h('span', { class: 'secure-secret-badge-text', text: seen ? `✨ ${nameForKey(other)} revealed this!` : `🔒 waiting for ${nameForKey(other)}` });
                        layers.push(h('div', { class: 'secure-secret-badge secure-secret-badge--' + (seen ? 'revealed-new' : 'pending') }, text));
                        // Acknowledged when this section is left, see flushRevealAcks().
                        if (seen) pendingRevealAcks.add(row.id);
                        // A long name slides back and forth instead of being cut.
                        requestAnimationFrame(() => requestAnimationFrame(() => {
                            const over = text.parentElement ? text.scrollWidth - text.parentElement.clientWidth : 0;
                            if (over <= 4) return;
                            text.style.setProperty('--marquee-shift', `-${over}px`);
                            text.style.setProperty('--marquee-duration', Math.max(2.5, Math.min(7, over / 18 + 2)) + 's');
                            text.classList.add('secure-secret-badge-marquee');
                        }));
                    }
                }
                const open = () => { if (row.__locked) openPasscodeOverlay(row); else kit.open.show(spec, row); };
                if (!locked && row.media_type === 'video') layers.push(h('button', { type: 'button', class: 'secure-video-play-badge', 'aria-label': 'Play the video', html: kit.icon('play'), onclick: (e) => { e.stopPropagation(); open(); } }));
                const c = C.polaroid(TABLE, row, {
                    media, layers, can: () => !row.__locked, waiting: 'a secret, tap to unlock', caption: () => row.caption || '', date: dateOf(row), fav, open,
                    voice: () => C.voiceSrc(row.voice_path, row.voice_path), label: () => (row.__locked ? 'Locked. Enter the passcode to reveal it' : `Open the photo${row.caption ? ': ' + row.caption : ''}`)
                });
                if (locked) {
                    c.card.addEventListener('click', (e) => { if (!e.target.closest('button')) openPasscodeOverlay(row); });
                    c.card.addEventListener('keydown', (e) => { if (e.target === c.card && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openPasscodeOverlay(row); } });
                }
                hung.set(String(row.id), c);
                return c.el;
            }

            // Fetches the actual file (never just opens the signed URL in a
            // new tab, which on many mobile browsers *views* an image/video
            // rather than saving it) and forces a real download via a
            // temporary <a download> link.
            async function saveMediaToDevice(row) {
                try {
                    const res = await fetch(row._signedUrl);
                    if (!res.ok) throw new Error('Download failed');
                    const blob = await res.blob();
                    const ext = row.media_type === 'video' ? (row.storage_path.split('.').pop() || 'webm') :
                        (row.storage_path.split('.').pop() || 'jpg');
                    const filename = `just-us-${row.id}.${ext}`;
                    const blobUrl = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = blobUrl;
                    a.download = filename;
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
                } catch (err) {
                    toast('Could not save that to your device.', { type: 'error' });
                }
            }

            // The row goes first and only then its files, so a photo can
            // never be left here without its picture.
            function softDeletePhoto(row) {
                goingAway.add(row.id);
                shown = shown.filter((r) => r !== row);
                const c = hung.get(String(row.id));
                if (c) c.el.remove();
                emptyMsg.classList.toggle('hidden', shown.length > 0);
                const timer = setTimeout(async () => {
                    const { error } = await sb.from(TABLE).delete().eq('id', row.id);
                    goingAway.delete(row.id);
                    if (error) { toast('That photo could not be deleted. It is still here.', { type: 'error' }); loadPhotos(); return; }
                    const files = [row.storage_path, row.voice_path, row.reply_audio_path, row.author_reply_audio_path,
                        row.reaction_audio_path, row.author_reaction_audio_path].filter(Boolean);
                    await sb.storage.from(BUCKET).remove(files);
                }, UNDO_WINDOW_MS);
                toast('Photo deleted.', {
                    actionLabel: 'Undo', duration: UNDO_WINDOW_MS, onAction: () => {
                        clearTimeout(timer);
                        goingAway.delete(row.id);
                        loadPhotos();
                    }
                });
            }

            uploadInput.addEventListener('change', async () => {
                const files = Array.from(uploadInput.files || []);
                uploadInput.value = '';
                if (!files.length) return;
                for (let i = 0; i < files.length; i++) {
                    await openAddModal(files[i], 'photo', files.length > 1 ? { index: i + 1, total: files.length } :
                        null);
                }
                await loadPhotos();
            });

            /* ───────────── video upload: 10s cap, then the same
               "Add memory" popup as photos (caption / filter / quality /
               secret-reveal) — no separate compress-or-original choice
               screen any more, that decision now lives in the popup's own
               "upload original quality" tickbox. ───────────── */
            const videoUploadInput = $('secureUploadVideoInput');
            const MAX_VIDEO_SECONDS = 10;

            videoUploadInput.addEventListener('change', () => {
                const file = videoUploadInput.files && videoUploadInput.files[0];
                videoUploadInput.value = '';
                if (!file) return;
                const probe = document.createElement('video');
                probe.preload = 'metadata';
                const probeUrl = URL.createObjectURL(file);
                probe.src = probeUrl;
                probe.addEventListener('loadedmetadata', async () => {
                    const duration = probe.duration;
                    URL.revokeObjectURL(probeUrl);
                    if (!isFinite(duration) || duration > MAX_VIDEO_SECONDS + 0.5) {
                        toast(`Videos need to be ${MAX_VIDEO_SECONDS} seconds or under — trim it and try again.`, {
                            type: 'error'
                        });
                        return;
                    }
                    await openAddModal(file, 'video');
                    await loadPhotos();
                });
                probe.addEventListener('error', () => {
                    URL.revokeObjectURL(probeUrl);
                    toast('Could not read that video file.', { type: 'error' });
                });
            });

            // Re-encodes the clip through a <canvas> at a smaller frame
            // size and a modest bitrate — a lightweight, dependency-free
            // way to shrink file size in-browser (no ffmpeg.wasm), and
            // also how a filter gets baked into video pixels (ctx.filter
            // on every drawn frame). Audio is preserved via
            // HTMLMediaElement.captureStream() where the browser supports
            // it; if not, the re-encoded clip is silent (a console note is
            // left, but the upload still succeeds).
            //   opts.filterCss   — CSS filter() string to bake in, or 'none'
            //   opts.keepOriginal — true keeps the source resolution and
            //                       uses a higher bitrate; false caps the
            //                       width at 640px (the old "compress" size)
            function compressVideo(file, opts) {
                opts = opts || {};
                const filterCss = opts.filterCss || 'none';
                const keepOriginal = !!opts.keepOriginal;
                return new Promise((resolve, reject) => {
                    const video = document.createElement('video');
                    video.muted = false;
                    video.playsInline = true;
                    const url = URL.createObjectURL(file);
                    video.src = url;
                    video.addEventListener('loadedmetadata', () => {
                        const srcW = video.videoWidth || 640;
                        const srcH = video.videoHeight || 360;
                        const targetW = keepOriginal ? srcW : Math.min(640, srcW);
                        const targetH = Math.round(srcH * (targetW / srcW)) || 360;
                        const canvas = document.createElement('canvas');
                        canvas.width = targetW;
                        canvas.height = targetH;
                        const ctx = canvas.getContext('2d');
                        const canvasStream = canvas.captureStream(24);
                        let combined = canvasStream;
                        try {
                            if (video.captureStream) {
                                const audioTracks = video.captureStream().getAudioTracks();
                                if (audioTracks.length) combined = new MediaStream([...canvasStream.getVideoTracks(), ...
                                    audioTracks
                                ]);
                            }
                        } catch (e) { console.warn('secureSection: audio capture unavailable, compressing video-only.', e); }
                        let recorder;
                        const bitrate = keepOriginal ? 2500000 : 900000;
                        try {
                            recorder = new MediaRecorder(combined, { mimeType: 'video/webm;codecs=vp8,opus',
                                videoBitsPerSecond: bitrate });
                        } catch (e) { recorder = new MediaRecorder(combined); }
                        const chunks = [];
                        recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
                        recorder.onstop = () => { URL.revokeObjectURL(url); resolve(new Blob(chunks, { type: 'video/webm' })); };
                        recorder.onerror = (e) => { URL.revokeObjectURL(url); reject(e); };
                        video.currentTime = 0;
                        video.play().then(() => {
                            recorder.start();
                            (function draw() {
                                if (video.paused || video.ended) { recorder.stop(); return; }
                                ctx.filter = filterCss;
                                ctx.drawImage(video, 0, 0, targetW, targetH);
                                ctx.filter = 'none';
                                requestAnimationFrame(draw);
                            })();
                        }).catch((e) => { URL.revokeObjectURL(url); reject(e); });
                    });
                    video.addEventListener('error', () => { URL.revokeObjectURL(url); reject(new Error('Could not load video.')); });
                });
            }

            // Shared insert step for both photo and video uploads: writes
            // the row with caption / filter / secret-reveal fields, rolling
            // back the just-uploaded file from storage if the insert fails.
            async function insertSecureRow(path, mediaType, extra) {
                const revealFields = revealedFieldsForUpload(extra.is_secret);
                // caption/secret_password_hash/overlay_text arrive already
                // encrypted (encryptExtraFields ran before this was
                // called) — filter_id/is_secret stay plain, see the vault
                // module's header comment for why.
                const { error: insErr } = await sb.from('secure_photos').insert({
                    storage_path: path,
                    media_type: mediaType,
                    uploaded_by: currentUserEmail || 'unknown',
                    caption: extra.caption,
                    filter_id: extra.filter_id,
                    is_secret: extra.is_secret,
                    secret_password_hash: extra.secret_password_hash,
                    overlay_text: extra.overlay_text,
                    ...revealFields
                });
                if (insErr) {
                    toast(`Could not save ${mediaType}: ` + insErr.message, { type: 'error' });
                    await sb.storage.from(BUCKET).remove([path]);
                    return false;
                }
                return true;
            }

            // Bakes the chosen filter (unless "none") and applies the
            // compress-by-default rule, then encrypts the result and
            // uploads + inserts. contentType is always
            // application/octet-stream now — the stored bytes are
            // ciphertext, so the original media type isn't meaningful
            // metadata to advertise on the object any more; decryption
            // is what decides how to actually display it.
            async function finalizePhotoUpload(file, filterKey, keepOriginal, extra) {
                let plainBlob, ext;
                if (filterKey === 'none' && keepOriginal) {
                    plainBlob = file;
                    ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
                } else {
                    plainBlob = await processPhotoFile(file, filterKey, keepOriginal);
                    ext = 'jpg';
                }
                const plainBytes = new Uint8Array(await plainBlob.arrayBuffer());
                const encBytes = await vaultEncryptBytes(plainBytes);
                const uploadBlob = new Blob([encBytes], { type: 'application/octet-stream' });
                const path = `${crypto.randomUUID()}.${ext}`;
                const { error: upErr } = await sb.storage.from(BUCKET).upload(path, uploadBlob, {
                    upsert: false, contentType: 'application/octet-stream'
                });
                if (upErr) { toast('Upload failed: ' + upErr.message, { type: 'error' }); return false; }
                return insertSecureRow(path, 'photo', await encryptExtraFields(extra));
            }

            // Same idea for video: only re-encodes through the canvas path
            // (compressVideo) when a filter needs baking in or the
            // "original quality" box wasn't ticked — a plain original
            // upload with no filter skips re-encoding entirely. Either
            // way, the final bytes get encrypted before they ever reach
            // Supabase, same as photos.
            async function finalizeVideoUpload(file, filterKey, keepOriginal, extra) {
                const filter = getSecureFilter(filterKey);
                let plainBlob, ext;
                if (filterKey === 'none' && keepOriginal) {
                    plainBlob = file;
                    ext = (file.name.split('.').pop() || 'mp4').toLowerCase();
                } else {
                    plainBlob = await compressVideo(file, { filterCss: filter.css, keepOriginal });
                    ext = 'webm';
                }
                const plainBytes = new Uint8Array(await plainBlob.arrayBuffer());
                const encBytes = await vaultEncryptBytes(plainBytes);
                const uploadBlob = new Blob([encBytes], { type: 'application/octet-stream' });
                const path = `${crypto.randomUUID()}.${ext}`;
                const { error: upErr } = await sb.storage.from(BUCKET).upload(path, uploadBlob, {
                    upsert: false, contentType: 'application/octet-stream'
                });
                if (upErr) { toast('Upload failed: ' + upErr.message, { type: 'error' }); return false; }
                return insertSecureRow(path, 'video', await encryptExtraFields(extra));
            }

            /* ───────────── "Add memory" popup ───────────── */
            let addSelectedFilter = 'none';
            let addPosterImg = null;

            function showAddError(msg) {
                addErrorEl.textContent = msg || '';
                addErrorEl.classList.toggle('hidden', !msg);
            }

            function resetAddModalFields() {
                addCaptionInput.value = '';
                addQualityToggle.checked = false;
                addSecretToggle.checked = false;
                addSecretField.classList.add('hidden');
                addSecretPasswordInput.value = '';
                addSecretConfirmInput.value = '';
                addSecretHintInput.value = '';
                showAddError('');
                addStatus.classList.add('hidden');
                addSelectedFilter = 'none';
                const nameEl = $('secureSecretToggleName');
                if (nameEl) nameEl.textContent = otherPersonName();
            }

            addSecretToggle.addEventListener('change', () => {
                addSecretField.classList.toggle('hidden', !addSecretToggle.checked);
            });

            function applyLivePreviewFilter() {
                const filter = getSecureFilter(addSelectedFilter);
                const target = addPreviewImg.classList.contains('hidden') ? addPreviewVideo : addPreviewImg;
                target.style.filter = filter.css || 'none';
                addVignette.classList.toggle('active', !!filter.vignette);
            }

            function buildAddFilterRow() {
                addFilterRow.innerHTML = '';
                SECURE_FILTERS.forEach((f) => {
                    const chip = document.createElement('button');
                    chip.type = 'button';
                    chip.className = 'secure-add-filter-chip' + (f.key === addSelectedFilter ? ' active' : '');
                    const swatch = document.createElement('div');
                    swatch.className = 'swatch';
                    if (addPosterImg) swatch.style.backgroundImage = `url(${makeFilterThumb(addPosterImg, f.key)})`;
                    const label = document.createElement('span');
                    label.textContent = f.label;
                    chip.appendChild(swatch);
                    chip.appendChild(label);
                    chip.addEventListener('click', () => {
                        addSelectedFilter = f.key;
                        Array.from(addFilterRow.children).forEach((c) => c.classList.remove('active'));
                        chip.classList.add('active');
                        applyLivePreviewFilter();
                    });
                    addFilterRow.appendChild(chip);
                });
            }

            // Shows the popup for exactly one file and resolves once the
            // user has either added it or cancelled — callers await this
            // per-file so a multi-photo selection shows the popup once per
            // photo, in order.
            function openAddModal(file, mediaType, progressLabel) {
                return new Promise((resolve) => {
                    resetAddModalFields();
                    addModalTitle.textContent = mediaType === 'video'
                        ? 'Add this video'
                        : (progressLabel ? `Add this photo (${progressLabel.index} of ${progressLabel.total})` :
                            'Add this photo');

                    const previewUrl = URL.createObjectURL(file);
                    if (mediaType === 'video') {
                        addPreviewImg.classList.add('hidden');
                        addPreviewImg.removeAttribute('src');
                        addPreviewVideo.classList.remove('hidden');
                        addPreviewVideo.src = previewUrl;
                        addPreviewVideo.muted = true;
                        addPreviewVideo.play().catch(() => {});
                    } else {
                        addPreviewVideo.classList.add('hidden');
                        addPreviewVideo.pause();
                        addPreviewVideo.removeAttribute('src');
                        addPreviewImg.classList.remove('hidden');
                        addPreviewImg.src = previewUrl;
                    }

                    addModal.classList.remove('hidden');

                    addPosterImg = null;
                    (mediaType === 'video' ? videoPosterImage(file) : fileToImage(file))
                        .then(({ img }) => { addPosterImg = img; })
                        .catch((e) => console.warn('secureSection: could not build filter previews.', e))
                        .finally(() => {
                            buildAddFilterRow();
                            applyLivePreviewFilter();
                        });

                    function cleanup() {
                        addModal.classList.add('hidden');
                        URL.revokeObjectURL(previewUrl);
                        addPreviewVideo.pause();
                        addConfirmBtn.removeEventListener('click', onConfirm);
                        addCancelBtn.removeEventListener('click', onCancel);
                        addModalClose.removeEventListener('click', onCancel);
                    }
                    function onCancel() { cleanup(); resolve(false); }
                    async function onConfirm() {
                        showAddError('');
                        const caption = addCaptionInput.value.trim();
                        const keepOriginal = addQualityToggle.checked;
                        const isSecret = addSecretToggle.checked;
                        let secretHash = null,
                            overlayText = null;
                        if (isSecret) {
                            const pass = addSecretPasswordInput.value;
                            const confirmPass = addSecretConfirmInput.value;
                            if (!pass || pass.length < 4) { showAddError(
                                'Set a passcode of at least 4 characters.'); return; }
                            if (pass !== confirmPass) { showAddError('Passcodes don\u2019t match.'); return; }
                            overlayText = addSecretHintInput.value.trim() || null;
                            secretHash = await sha256Hex(pass);
                        }
                        addConfirmBtn.disabled = true;
                        addCancelBtn.disabled = true;
                        addStatus.textContent = 'Uploading…';
                        addStatus.classList.remove('hidden');
                        try {
                            const extra = {
                                caption: caption || null,
                                filter_id: addSelectedFilter,
                                is_secret: isSecret,
                                secret_password_hash: secretHash,
                                overlay_text: overlayText
                            };
                            const ok = mediaType === 'video'
                                ? await finalizeVideoUpload(file, addSelectedFilter, keepOriginal, extra)
                                : await finalizePhotoUpload(file, addSelectedFilter, keepOriginal, extra);
                            if (ok) toast(mediaType === 'video' ? 'Video added.' : 'Photo added.');
                            cleanup();
                            resolve(true);
                        } catch (err) {
                            console.error('secureSection: upload failed', err);
                            showAddError('Something went wrong — try again.');
                            addStatus.classList.add('hidden');
                        } finally {
                            addConfirmBtn.disabled = false;
                            addCancelBtn.disabled = false;
                        }
                    }

                    addConfirmBtn.addEventListener('click', onConfirm);
                    addCancelBtn.addEventListener('click', onCancel);
                    addModalClose.addEventListener('click', onCancel);
                });
            }

            /* ───────────── enter-passcode popup ───────────── */
            let pendingUnlockRow = null;

            function showPasscodeError(msg) {
                passcodeErrorEl.textContent = msg || '';
                passcodeErrorEl.classList.toggle('hidden', !msg);
            }

            function openPasscodeOverlay(row) {
                pendingUnlockRow = row;
                passcodeHintEl.textContent = row.overlay_text ? row.overlay_text : 'Enter the passcode to reveal this.';
                passcodeInput.value = '';
                showPasscodeError('');
                passcodeOverlay.classList.remove('hidden');
                setTimeout(() => passcodeInput.focus(), 50);
            }
            function closePasscodeOverlay() {
                passcodeOverlay.classList.add('hidden');
                pendingUnlockRow = null;
            }
            passcodeCancelBtn.addEventListener('click', closePasscodeOverlay);
            passcodeCloseBtn.addEventListener('click', closePasscodeOverlay);
            passcodeOverlay.addEventListener('click', (e) => { if (e.target === passcodeOverlay) closePasscodeOverlay(); });
            passcodeInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') attemptUnlock(); });
            passcodeSubmitBtn.addEventListener('click', attemptUnlock);

            async function attemptUnlock() {
                if (!pendingUnlockRow) return;
                const row = pendingUnlockRow;
                const entered = passcodeInput.value;
                if (!entered) { showPasscodeError('Enter a passcode.'); return; }
                passcodeSubmitBtn.disabled = true;
                try {
                    const hash = await sha256Hex(entered);
                    if (hash !== row.secret_password_hash) {
                        showPasscodeError('That passcode is not correct.');
                        return;
                    }
                    const viewerKey = keyForEmail(currentUserEmail);
                    if (!viewerKey) { showPasscodeError('Could not verify who you are.'); return; }
                    const field = 'revealed_by_' + viewerKey;
                    // Also flips reveal_seen_by_uploader back to false in the
                    // same update — this is the "a reveal just happened and
                    // the person who set it up hasn't seen that yet" flag
                    // that drives their "✨ revealed!" badge below.
                    const { error } = await sb.from('secure_photos').update({ [field]: true,
                        reveal_seen_by_uploader: false }).eq('id', row.id);
                    if (error) { showPasscodeError('Could not save — try again.'); return; }
                    row[field] = true;
                    row.reveal_seen_by_uploader = false;
                    closePasscodeOverlay();
                    toast('Unlocked 🔓');
                    await loadPhotos();
                } finally {
                    passcodeSubmitBtn.disabled = false;
                }
            }


            /* ───────────── inactivity auto-lock ─────────────
               Tracked site-wide (not just while this section is open)
               so a session left open on a shared computer doesn't stay
               valid indefinitely just because the tab was idle
               elsewhere on the site. */
            let idleTimer = null;
            function resetIdleTimer() {
                if (idleTimer) clearTimeout(idleTimer);
                idleTimer = setTimeout(async () => {
                    const { data } = await sb.auth.getSession();
                    if (data && data.session) {
                        if (!wall.classList.contains('hidden')) flushRevealAcks();
                        await sb.auth.signOut();
                        if (!wall.classList.contains('hidden')) showLockScreen();
                    }
                }, IDLE_TIMEOUT_MS);
            }
            ['mousemove', 'keydown', 'touchstart', 'click', 'scroll'].forEach(ev => {
                document.addEventListener(ev, resetIdleTimer, { passive: true });
            });
            resetIdleTimer();

            sb.auth.onAuthStateChange((_event, session) => {
                if (!session && !wall.classList.contains('hidden')) showLockScreen();
            });
        } catch (err) {
            console.error('Secure section failed to initialize (core site unaffected):', err);
        }
    })();
    