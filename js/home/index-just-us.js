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
            // This module is standalone (see header note) so it can't reach
            // the main script's createMiniVoiceRecorder/MIC_SVG closure —
            // that's why these mic buttons were rendering blank. Local copy
            // of the same icons so they match the rest of the site.
            const MIC_SVG = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3z"/><path d="M19 11a1 1 0 0 0-2 0 5 5 0 0 1-10 0 1 1 0 0 0-2 0 7 7 0 0 0 6 6.92V20H9a1 1 0 0 0 0 2h6a1 1 0 0 0 0-2h-2v-2.08A7 7 0 0 0 19 11z"/></svg>';
            const STOP_SVG = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';
            // Same shape as the main script's own LEFT_ARROW_SVG/
            // RIGHT_ARROW_SVG, for the reply-slide tab arrows below —
            // local copy for the same reason as MIC_SVG/STOP_SVG above.
            const LEFT_ARROW_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
            const RIGHT_ARROW_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>';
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
            const lightbox = $('secureLightbox');
            const lightboxImg = $('secureLightboxImg');
            const lightboxVideo = $('secureLightboxVideo');
            const lightboxClose = $('secureLightboxClose');
            const lightboxDelete = $('secureLightboxDelete');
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
            let currentLightboxRow = null;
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

            function escapeHtmlLocal(s) {
                return (s || '').replace(/[&<>"']/g, c => ({
                    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
                } [c]));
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
                lightbox.classList.add('hidden');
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

            function showPrivacyShield() { galleryScreen.classList.add('privacy-locked'); }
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

            /* ───────────── photos, styled + wired exactly like the
               memory wall's own Polaroids (same classes, same flip/
               swipe behaviour, same hover/tilt CSS — all of that is
               already wired site-wide by class selector, so reusing
               the classes is what makes it "just work" here too). */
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
                photoRow.innerHTML = '';
                let query = sb.from('secure_photos').select('*');
                if (favoritesOnly) query = query.eq('favorite', true);
                if (personFilter) query = query.eq('uploaded_by', personFilter);
                query = query.order('created_at', { ascending: sortMode === 'oldest' });
                const { data, error } = await query;
                if (error) { toast('Could not load photos: ' + error.message, { type: 'error' }); return; }
                let rows = data || [];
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
                const cards = await mapWithConcurrency(rows, 6, async (row) => {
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
                        row.reply_text = await window.resolveDecryptedText(row.reply_text);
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
                        if (row.voice_path) {
                            row._voiceUrl = await window.resolveCachedMediaUrl(row.voice_path, async () => {
                                const { data: vsigned } = await sb.storage.from(BUCKET).createSignedUrl(row.voice_path, SIGNED_URL_TTL);
                                return vsigned ? await resolveSecureMediaUrl(vsigned.signedUrl, 'audio/webm') : null;
                            });
                        }
                        if (row.reply_voice_path) {
                            row._replyVoiceUrl = await window.resolveCachedMediaUrl(row.reply_voice_path, async () => {
                                const { data: rvsigned } = await sb.storage.from(BUCKET).createSignedUrl(row.reply_voice_path,
                                    SIGNED_URL_TTL);
                                return rvsigned ? await resolveSecureMediaUrl(rvsigned.signedUrl, 'audio/webm') : null;
                            });
                        }
                        return buildSecureCard(row);
                    } catch (err) {
                        // One bad row (a missing file, a signing hiccup) should
                        // never take the rest of the gallery down with it —
                        // this is what used to make only the newest photo ever
                        // show up: an uncaught error here silently broke the
                        // whole loop after the first item.
                        console.error('secureSection: could not render a photo row', row && row.id, err);
                        return null;
                    }
                });
                cards.filter(Boolean).forEach((card) => photoRow.appendChild(card));
            }

            function wireTap(el, fn) {
                if (!el) return;
                el.addEventListener('click', (e) => { e.stopPropagation(); fn(e); });
            }

            function buildSecureCard(row) {
                const wrap = document.createElement('div');
                wrap.className = 'polaroid-wrap';
                wrap.dataset.id = row.id;
                wrap.style.setProperty('--tilt', (Math.random() * 6 - 3).toFixed(2) + 'deg');
                const dateLabel = row.created_at ? new Date(row.created_at).toLocaleDateString(undefined,
                    { month: 'short', day: 'numeric', year: 'numeric' }) : '';
                const isVideo = row.media_type === 'video';
                // Secret-reveal: locked for anyone but the uploader until
                // they've entered the correct passcode once — after that,
                // revealed_by_<them> flips true in the database forever,
                // so it never asks that viewer again.
                const viewerKey = keyForEmail(currentUserEmail);
                const isLocked = !!row.is_secret && row.uploaded_by !== currentUserEmail &&
                    !(viewerKey && row['revealed_by_' + viewerKey]);
                row.__locked = isLocked;
                // Secret-reveal status badge — only shown for the two
                // states that are actually still "live": still waiting on
                // the other person, or freshly revealed and not yet
                // acknowledged. Once resolved (revealed AND acknowledged
                // for the uploader; immediately for the person who just
                // unlocked it themselves) the card goes back to looking
                // like any other photo — no permanent marker, by design:
                // "default look... once I know the revealer has
                // revealed" was the point, not a lasting tag.
                let secretBadgeHtml = '';
                if (row.is_secret && !isLocked) {
                    const iAmUploader = row.uploaded_by === currentUserEmail;
                    if (iAmUploader) {
                        const uploaderKey = keyForEmail(row.uploaded_by);
                        const otherKey = uploaderKey === 'j' ? 'm' : 'j';
                        const otherRevealed = !!row['revealed_by_' + otherKey];
                        if (!otherRevealed) {
                            secretBadgeHtml = `<div class="secure-secret-badge secure-secret-badge--pending"><span class="secure-secret-badge-text">🔒 waiting for ${escapeHtmlLocal(nameForKey(otherKey))}</span></div>`;
                        } else if (!row.reveal_seen_by_uploader) {
                            secretBadgeHtml = `<div class="secure-secret-badge secure-secret-badge--revealed-new"><span class="secure-secret-badge-text">✨ ${escapeHtmlLocal(nameForKey(otherKey))} revealed this!</span></div>`;
                        }
                    }
                }
                const mediaHtml = isVideo
                    ? `<video src="${escapeHtmlLocal(row._signedUrl)}" muted playsinline preload="metadata"></video>`
                    : `<img src="${escapeHtmlLocal(row._signedUrl)}" alt="A private photo" loading="lazy" decoding="async">`;
                const lockLayerHtml = isLocked ? `
                        <div class="secure-locked-layer">
                          <span class="secure-locked-icon">🔒</span>
                          <span class="secure-locked-hint">${row.overlay_text ? escapeHtmlLocal(row.overlay_text) : 'enter the passcode to reveal'}</span>
                          <button type="button" class="secure-locked-unlock-btn" aria-label="Enter passcode">Enter passcode</button>
                        </div>` : '';
                wrap.innerHTML = `
                  <div class="pin"></div>
                  <div class="polaroid" tabindex="0" role="button" aria-label="${isLocked ? 'Locked — enter passcode to reveal' : 'Flip photo to see the note'}">
                    <div class="face front">
                      <button class="fav-heart" type="button" aria-label="Toggle favorite">${row.favorite ? '♥' : '♡'}</button>
                      <div class="photo-frame">
                        <div class="secure-media-wrap${isLocked ? ' secure-locked' : ''}">${mediaHtml}</div>
                        ${lockLayerHtml}
                        ${secretBadgeHtml}
                        ${(!isLocked && isVideo) ? `<button type="button" class="secure-video-play-badge" aria-label="Play video"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></button>` : ''}
                        ${!isLocked ? `<button class="expand-btn" type="button" aria-label="View full size"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3H3v6M15 3h6v6M9 21H3v-6M15 21h6v-6"/></svg></button>` : ''}
                      </div>
                      <div class="cap-preview-row">
                        ${(!isLocked && row.voice_path) ? `<button type="button" class="caption-voice-play secure-voice-preview-play" aria-label="Play voice caption">▶</button>` : ''}
                        <div class="cap-preview">${isLocked ? '🔒 secret — tap to unlock' : (row.caption ? escapeHtmlLocal(row.caption) : 'tap to add a caption…')}</div>
                      </div>
                    </div>
                    <div class="face back">
                      <div class="back-panels secure-back-panels${isLocked ? ' secure-back-panels-flat' : ''}">
                        ${isLocked ? `
                        <p class="secure-locked-back-msg">🔒 This note stays hidden until the passcode is entered.</p>
                        <button class="flip-back-btn" type="button" aria-label="Flip back to photo">‹ back to photo</button>
                        <button type="button" class="secure-locked-unlock-btn secure-locked-unlock-btn-back">Enter passcode</button>
                        <div class="back-footer">
                          <span>${dateLabel}</span>
                          <div class="secure-back-footer-actions">
                            <button class="unpin secure-remove-btn" type="button">remove</button>
                          </div>
                        </div>` : `
                        <div class="back-panels-track">
                          <div class="back-panel back-panel-main">
                            <textarea class="secure-caption-textarea" maxlength="200" placeholder="Add a caption..." aria-label="Write a note for this photo">${escapeHtmlLocal(row.caption || '')}</textarea>
                            <button class="flip-back-btn" type="button" aria-label="Flip back to photo">‹ back to photo</button>
                            <div class="dual-mic-row secure-mic-row">
                              <div class="dual-mic-item">
                                <button type="button" class="mini-mic-btn secure-mic-btn" aria-label="Record a voice caption"></button>
                                <span class="dual-mic-label">voice caption</span>
                              </div>
                            </div>
                            <div class="voice-attachment secure-voice-attach${row.voice_path ? '' : ' hidden'}"></div>
                            <div class="back-footer">
                              <span>${dateLabel}</span>
                              <div class="secure-back-footer-actions">
                                <button class="secure-save-btn" type="button" aria-label="Save to device" title="Save to device"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0l-4-4m4 4l4-4M5 19h14"/></svg></button>
                                <button class="unpin secure-remove-btn" type="button">remove</button>
                              </div>
                            </div>
                            <button type="button" class="tab-arrow-btn tab-arrow-next" aria-label="View reply">${RIGHT_ARROW_SVG}</button>
                          </div>
                          <div class="back-panel back-panel-reply">
                            <button type="button" class="tab-arrow-btn tab-arrow-prev" aria-label="Back">${LEFT_ARROW_SVG}</button>
                            <textarea class="secure-reply-textarea" maxlength="200" placeholder="Write a reply..." aria-label="Write a reply to this photo">${escapeHtmlLocal(row.reply_text || '')}</textarea>
                            <div class="dual-mic-row secure-mic-row">
                              <div class="dual-mic-item">
                                <button type="button" class="mini-mic-btn secure-reply-mic-btn" aria-label="Record a voice reply"></button>
                                <span class="dual-mic-label">voice reply</span>
                              </div>
                            </div>
                            <div class="voice-attachment secure-reply-voice-attach${row.reply_voice_path ? '' : ' hidden'}"></div>
                          </div>
                        </div>`}
                      </div>
                    </div>
                  </div>
                `;
                const card = wrap.querySelector('.polaroid');
                const backPanels = wrap.querySelector('.back-panels');
                const replyTabBtn = wrap.querySelector('.tab-arrow-next');
                const backTabBtn = wrap.querySelector('.tab-arrow-prev');
                const textarea = wrap.querySelector('.secure-caption-textarea');
                const replyTextarea = wrap.querySelector('.secure-reply-textarea');
                const flipBackBtn = wrap.querySelector('.flip-back-btn');
                const favBtn = wrap.querySelector('.fav-heart');
                const expandBtn = wrap.querySelector('.expand-btn');
                const playBadge = wrap.querySelector('.secure-video-play-badge');
                const micBtn = wrap.querySelector('.secure-mic-btn');
                if (micBtn) micBtn.innerHTML = MIC_SVG;
                const replyMicBtn = wrap.querySelector('.secure-reply-mic-btn');
                if (replyMicBtn) replyMicBtn.innerHTML = MIC_SVG;
                const voiceBox = wrap.querySelector('.secure-voice-attach');
                const replyVoiceBox = wrap.querySelector('.secure-reply-voice-attach');
                const removeBtn = wrap.querySelector('.secure-remove-btn');
                const previewPlayBtn = wrap.querySelector('.secure-voice-preview-play');
                const capPreview = wrap.querySelector('.cap-preview');
                const photoMedia = wrap.querySelector('.photo-frame img, .photo-frame video');
                const photoFrame = wrap.querySelector('.photo-frame');
                // Secret badge text (a name can push "waiting for X" or
                // "X revealed this!" past the badge's available width)
                // scrolls back and forth to show the full message instead
                // of clipping it with an ellipsis — but only when it
                // actually doesn't fit, so short text like the plain
                // "secret reveal" tag just sits still. Measuring has to
                // wait a frame for layout to settle now that this card is
                // actually in the DOM.
                const secretBadgeTextEl = wrap.querySelector('.secure-secret-badge-text');
                if (secretBadgeTextEl) {
                    requestAnimationFrame(() => {
                        const container = secretBadgeTextEl.parentElement;
                        if (!container) return;
                        const overflowPx = secretBadgeTextEl.scrollWidth - container.clientWidth;
                        if (overflowPx > 4) {
                            secretBadgeTextEl.style.setProperty('--marquee-shift', `-${overflowPx}px`);
                            const duration = Math.max(2.5, Math.min(7, overflowPx / 18 + 2));
                            secretBadgeTextEl.style.setProperty('--marquee-duration', duration + 's');
                            secretBadgeTextEl.classList.add('secure-secret-badge-marquee');
                        }
                    });
                }

                const unlockBtns = wrap.querySelectorAll('.secure-locked-unlock-btn');
                unlockBtns.forEach(btn => wireTap(btn, () => openPasscodeOverlay(row)));

                // The bright "revealed!" badge is acknowledged (and
                // downgrades to the plain permanent tag) the moment this
                // whole section is left — see flushRevealAcks(), called
                // from closeWallUI/logout/the idle auto-lock — rather
                // than on any fixed delay. That's what makes it "shows
                // once on the entrance right after the reveal, gone by
                // the next entrance" instead of racing an arbitrary
                // timer against how long the visit happens to last.
                if (wrap.querySelector('.secure-secret-badge--revealed-new')) {
                    pendingRevealAcks.add(row.id);
                }
                if (photoMedia) {
                    const markLoaded = () => { photoMedia.classList.add('loaded'); if (photoFrame) photoFrame.classList.add(
                        'loaded'); };
                    if (isVideo) {
                        if (photoMedia.readyState >= 1) markLoaded(); else photoMedia.addEventListener('loadedmetadata',
                            markLoaded);
                    } else {
                        if (photoMedia.complete) markLoaded(); else photoMedia.addEventListener('load', markLoaded);
                    }
                }

                function flip(e) {
                    // Was checking e.target against the button elements by
                    // exact reference — but mic/expand buttons render an
                    // inline <svg> icon, so tapping the icon itself makes
                    // e.target the <svg>, not the <button>, and this check
                    // missed it: the card flipped away mid-tap, right as
                    // you tried to start a recording.
                    if (e.target.closest && e.target.closest('button, textarea, .voice-attachment')) return;
                    card.classList.toggle('flipped');
                    // Unflipping straight back to the front shouldn't leave
                    // the reply slide sitting mid-track for next time it's
                    // opened — same reset the memory wall's own cards do.
                    if (!card.classList.contains('flipped') && backPanels) backPanels.classList.remove('showing-reply');
                }
                card.addEventListener('click', flip);
                card.addEventListener('keydown', (e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && e.target === card) { e.preventDefault(); card.classList.toggle(
                        'flipped'); if (!card.classList.contains('flipped') && backPanels) backPanels.classList.remove(
                        'showing-reply'); }
                });
                wireTap(flipBackBtn, () => card.classList.remove('flipped'));
                wireTap(replyTabBtn, () => backPanels && backPanels.classList.add('showing-reply'));
                wireTap(backTabBtn, () => backPanels && backPanels.classList.remove('showing-reply'));

                wireTap(favBtn, async () => {
                    row.favorite = !row.favorite;
                    favBtn.textContent = row.favorite ? '♥' : '♡';
                    await sb.from('secure_photos').update({ favorite: row.favorite }).eq('id', row.id);
                });

                wireTap(expandBtn, () => openLightbox(row));
                wireTap(playBadge, () => openLightbox(row));

                // Caption box, mic row and voice attachment only exist in
                // the DOM when the card isn't locked (see markup above) —
                // guard every reference to them.
                if (textarea) {
                    textarea.addEventListener('click', (e) => e.stopPropagation());
                    let saveTimer = null;
                    textarea.addEventListener('input', () => {
                        capPreview.textContent = textarea.value || 'tap to add a caption…';
                        clearTimeout(saveTimer);
                        saveTimer = setTimeout(async () => {
                            row.caption = textarea.value; // kept plaintext in memory for display
                            const encrypted = await vaultEncryptText(textarea.value);
                            await sb.from('secure_photos').update({ caption: encrypted }).eq('id', row.id);
                        }, 500);
                    });
                }
                // Same autosave pattern for the reply slide — nothing on
                // the front face previews it, so no capPreview-equivalent
                // to keep in sync here.
                if (replyTextarea) {
                    replyTextarea.addEventListener('click', (e) => e.stopPropagation());
                    let replySaveTimer = null;
                    replyTextarea.addEventListener('input', () => {
                        clearTimeout(replySaveTimer);
                        replySaveTimer = setTimeout(async () => {
                            row.reply_text = replyTextarea.value;
                            const encrypted = await vaultEncryptText(replyTextarea.value);
                            await sb.from('secure_photos').update({ reply_text: encrypted }).eq('id', row.id);
                        }, 500);
                    });
                }

                function renderVoice() {
                    if (!voiceBox) return;
                    voiceBox.innerHTML = '';
                    if (!row.voice_path || !row._voiceUrl) { voiceBox.classList.add('hidden'); return; }
                    voiceBox.classList.remove('hidden');
                    let audio = null;
                    const playBtn = document.createElement('button');
                    playBtn.type = 'button';
                    playBtn.className = 'secure-voice-mini-btn';
                    playBtn.textContent = '▶ voice caption';
                    playBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        if (!audio) audio = new Audio(row._voiceUrl);
                        if (audio.paused) { audio.play(); playBtn.textContent = '⏸ playing…'; } else { audio.pause();
                            playBtn.textContent = '▶ voice caption'; }
                        audio.onended = () => { playBtn.textContent = '▶ voice caption'; };
                    });
                    const rmBtn = document.createElement('button');
                    rmBtn.type = 'button';
                    rmBtn.className = 'voice-attachment-remove';
                    rmBtn.setAttribute('aria-label', 'Remove voice caption');
                    rmBtn.textContent = '✕';
                    rmBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        if (audio) audio.pause();
                        const oldPath = row.voice_path;
                        row.voice_path = null; row._voiceUrl = null;
                        renderVoice();
                        if (previewPlayBtn) previewPlayBtn.remove();
                        let undone = false;
                        toast('Voice caption removed.', {
                            actionLabel: 'Undo', duration: UNDO_WINDOW_MS, onAction: () => {
                                undone = true;
                                row.voice_path = oldPath;
                                sb.storage.from(BUCKET).createSignedUrl(oldPath, SIGNED_URL_TTL).then(({ data }) => {
                                    row._voiceUrl = data ? data.signedUrl : null;
                                    renderVoice();
                                });
                            }
                        });
                        setTimeout(async () => {
                            if (undone) return;
                            await sb.storage.from(BUCKET).remove([oldPath]);
                            await sb.from('secure_photos').update({ voice_path: null }).eq('id', row.id);
                        }, UNDO_WINDOW_MS);
                    });
                    voiceBox.appendChild(playBtn);
                    voiceBox.appendChild(rmBtn);
                }
                renderVoice();

                function renderReplyVoice() {
                    if (!replyVoiceBox) return;
                    replyVoiceBox.innerHTML = '';
                    if (!row.reply_voice_path || !row._replyVoiceUrl) { replyVoiceBox.classList.add('hidden'); return; }
                    replyVoiceBox.classList.remove('hidden');
                    let audio = null;
                    const playBtn = document.createElement('button');
                    playBtn.type = 'button';
                    playBtn.className = 'secure-voice-mini-btn';
                    playBtn.textContent = '▶ voice reply';
                    playBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        if (!audio) audio = new Audio(row._replyVoiceUrl);
                        if (audio.paused) { audio.play(); playBtn.textContent = '⏸ playing…'; } else { audio.pause();
                            playBtn.textContent = '▶ voice reply'; }
                        audio.onended = () => { playBtn.textContent = '▶ voice reply'; };
                    });
                    const rmBtn = document.createElement('button');
                    rmBtn.type = 'button';
                    rmBtn.className = 'voice-attachment-remove';
                    rmBtn.setAttribute('aria-label', 'Remove voice reply');
                    rmBtn.textContent = '✕';
                    rmBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        if (audio) audio.pause();
                        const oldPath = row.reply_voice_path;
                        row.reply_voice_path = null; row._replyVoiceUrl = null;
                        renderReplyVoice();
                        let undone = false;
                        toast('Voice reply removed.', {
                            actionLabel: 'Undo', duration: UNDO_WINDOW_MS, onAction: () => {
                                undone = true;
                                row.reply_voice_path = oldPath;
                                sb.storage.from(BUCKET).createSignedUrl(oldPath, SIGNED_URL_TTL).then(({ data }) => {
                                    row._replyVoiceUrl = data ? data.signedUrl : null;
                                    renderReplyVoice();
                                });
                            }
                        });
                        setTimeout(async () => {
                            if (undone) return;
                            await sb.storage.from(BUCKET).remove([oldPath]);
                            await sb.from('secure_photos').update({ reply_voice_path: null }).eq('id', row.id);
                        }, UNDO_WINDOW_MS);
                    });
                    replyVoiceBox.appendChild(playBtn);
                    replyVoiceBox.appendChild(rmBtn);
                }
                renderReplyVoice();

                if (previewPlayBtn) {
                    let pAudio = null;
                    previewPlayBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        if (!row._voiceUrl) return;
                        if (!pAudio) pAudio = new Audio(row._voiceUrl);
                        if (pAudio.paused) pAudio.play(); else pAudio.pause();
                    });
                }

                let mediaRecorder = null, chunks = [];
                if (micBtn) micBtn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    if (micBtn.classList.contains('recording')) { mediaRecorder && mediaRecorder.stop(); return; }
                    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
                        toast('Voice recording is not supported on this device.', { type: 'error' }); return;
                    }
                    let stream;
                    try {
                        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                    } catch (err) {
                        toast('Microphone access was denied.', { type: 'error' });
                        return;
                    }
                    try {
                        chunks = [];
                        mediaRecorder = new MediaRecorder(stream);
                        mediaRecorder.ondataavailable = (ev) => { if (ev.data.size) chunks.push(ev.data); };
                        mediaRecorder.onerror = () => {
                            toast('Recording failed — please try again.', { type: 'error' });
                            micBtn.classList.remove('recording');
                            micBtn.innerHTML = MIC_SVG;
                            stream.getTracks().forEach(t => t.stop());
                        };
                        mediaRecorder.onstop = async () => {
                            micBtn.classList.remove('recording');
                            micBtn.innerHTML = MIC_SVG;
                            stream.getTracks().forEach(t => t.stop());
                            const blob = new Blob(chunks, { type: 'audio/webm' });
                            if (blob.size < 500) {
                                toast('That recording was too short to save.', { type: 'error' });
                                return;
                            }
                            const plainBytes = new Uint8Array(await blob.arrayBuffer());
                            const encBytes = await vaultEncryptBytes(plainBytes);
                            const uploadBlob = new Blob([encBytes], { type: 'application/octet-stream' });
                            const path = `voice-${crypto.randomUUID()}.webm`;
                            const { error: upErr } = await sb.storage.from(BUCKET).upload(path, uploadBlob, {
                                contentType: 'application/octet-stream' });
                            if (upErr) { toast('Could not save voice caption: ' + upErr.message, { type: 'error' }); return; }
                            const previousPath = row.voice_path;
                            const { error: updErr } = await sb.from('secure_photos').update({ voice_path: path }).eq(
                                'id', row.id);
                            if (updErr) {
                                toast('Could not save voice caption: ' + updErr.message, { type: 'error' });
                                await sb.storage.from(BUCKET).remove([path]);
                                return;
                            }
                            row.voice_path = path;
                            if (previousPath) await sb.storage.from(BUCKET).remove([previousPath]);
                            const { data: signed } = await sb.storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_TTL);
                            row._voiceUrl = signed ? await resolveSecureMediaUrl(signed.signedUrl, 'audio/webm') : null;
                            renderVoice();
                        };
                        mediaRecorder.start();
                        micBtn.classList.add('recording');
                        micBtn.innerHTML = STOP_SVG;
                    } catch (err) {
                        toast('Could not start recording — please try again.', { type: 'error' });
                        stream.getTracks().forEach(t => t.stop());
                    }
                });

                // Same recorder logic, aimed at the reply slide's own mic
                // button and its own row column — kept as a separate
                // block (rather than one shared helper) for the same
                // reason the main site keeps its caption/reply mics
                // separate: each needs its own closure over which button,
                // which storage column, and which render function to
                // refresh afterwards.
                let replyMediaRecorder = null, replyChunks = [];
                if (replyMicBtn) replyMicBtn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    if (replyMicBtn.classList.contains('recording')) { replyMediaRecorder && replyMediaRecorder.stop(); return; }
                    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
                        toast('Voice recording is not supported on this device.', { type: 'error' }); return;
                    }
                    let stream;
                    try {
                        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                    } catch (err) {
                        toast('Microphone access was denied.', { type: 'error' });
                        return;
                    }
                    try {
                        replyChunks = [];
                        replyMediaRecorder = new MediaRecorder(stream);
                        replyMediaRecorder.ondataavailable = (ev) => { if (ev.data.size) replyChunks.push(ev.data); };
                        replyMediaRecorder.onerror = () => {
                            toast('Recording failed — please try again.', { type: 'error' });
                            replyMicBtn.classList.remove('recording');
                            replyMicBtn.innerHTML = MIC_SVG;
                            stream.getTracks().forEach(t => t.stop());
                        };
                        replyMediaRecorder.onstop = async () => {
                            replyMicBtn.classList.remove('recording');
                            replyMicBtn.innerHTML = MIC_SVG;
                            stream.getTracks().forEach(t => t.stop());
                            const blob = new Blob(replyChunks, { type: 'audio/webm' });
                            if (blob.size < 500) {
                                toast('That recording was too short to save.', { type: 'error' });
                                return;
                            }
                            const plainBytes = new Uint8Array(await blob.arrayBuffer());
                            const encBytes = await vaultEncryptBytes(plainBytes);
                            const uploadBlob = new Blob([encBytes], { type: 'application/octet-stream' });
                            const path = `voice-${crypto.randomUUID()}.webm`;
                            const { error: upErr } = await sb.storage.from(BUCKET).upload(path, uploadBlob, {
                                contentType: 'application/octet-stream' });
                            if (upErr) { toast('Could not save voice reply: ' + upErr.message, { type: 'error' }); return; }
                            const previousPath = row.reply_voice_path;
                            const { error: updErr } = await sb.from('secure_photos').update({ reply_voice_path: path })
                                .eq('id', row.id);
                            if (updErr) {
                                toast('Could not save voice reply: ' + updErr.message, { type: 'error' });
                                await sb.storage.from(BUCKET).remove([path]);
                                return;
                            }
                            row.reply_voice_path = path;
                            if (previousPath) await sb.storage.from(BUCKET).remove([previousPath]);
                            const { data: signed } = await sb.storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_TTL);
                            row._replyVoiceUrl = signed ? await resolveSecureMediaUrl(signed.signedUrl, 'audio/webm') : null;
                            renderReplyVoice();
                        };
                        replyMediaRecorder.start();
                        replyMicBtn.classList.add('recording');
                        replyMicBtn.innerHTML = STOP_SVG;
                    } catch (err) {
                        toast('Could not start recording — please try again.', { type: 'error' });
                        stream.getTracks().forEach(t => t.stop());
                    }
                });

                wireTap(removeBtn, () => softDeletePhoto(row, wrap));

                const saveBtn = wrap.querySelector('.secure-save-btn');
                wireTap(saveBtn, () => saveMediaToDevice(row, saveBtn));

                return wrap;
            }

            // Fetches the actual file (never just opens the signed URL in a
            // new tab, which on many mobile browsers *views* an image/video
            // rather than saving it) and forces a real download via a
            // temporary <a download> link.
            async function saveMediaToDevice(row, btn) {
                if (btn) btn.classList.add('saving');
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
                } finally {
                    if (btn) btn.classList.remove('saving');
                }
            }

            function softDeletePhoto(row, wrap) {
                if (wrap && wrap.parentNode) wrap.remove();
                emptyMsg.classList.toggle('hidden', photoRow.children.length > 0);
                let undone = false;
                toast('Photo deleted.', {
                    actionLabel: 'Undo', duration: UNDO_WINDOW_MS, onAction: () => {
                        undone = true;
                        loadPhotos();
                    }
                });
                setTimeout(async () => {
                    if (undone) return;
                    await sb.storage.from(BUCKET).remove([row.storage_path]);
                    if (row.voice_path) await sb.storage.from(BUCKET).remove([row.voice_path]);
                    await sb.from('secure_photos').delete().eq('id', row.id);
                }, UNDO_WINDOW_MS);
            }

            function openLightbox(row) {
                // Safety net: the expand/play buttons are never rendered
                // for a locked secret card in the first place, but guard
                // here too in case anything else ever calls this directly.
                if (row.__locked) { openPasscodeOverlay(row); return; }
                currentLightboxRow = row;
                if (row.media_type === 'video') {
                    lightboxImg.classList.add('hidden');
                    lightboxImg.removeAttribute('src');
                    lightboxVideo.classList.remove('hidden');
                    lightboxVideo.src = row._signedUrl;
                    lightboxVideo.currentTime = 0;
                    // Tapping a video should drop straight into fullscreen
                    // playback, not just open a paused viewer that needs a
                    // second tap — this call happens inside the click
                    // handler's own call stack, so it still counts as a
                    // user gesture and isn't blocked by autoplay policy.
                    lightboxVideo.play().catch(() => {});
                } else {
                    lightboxVideo.classList.add('hidden');
                    lightboxVideo.pause();
                    lightboxVideo.removeAttribute('src');
                    lightboxImg.classList.remove('hidden');
                    lightboxImg.src = row._signedUrl;
                }
                lightbox.classList.remove('hidden');
            }
            function closeLightbox() {
                lightbox.classList.add('hidden');
                lightboxVideo.pause();
            }
            lightboxClose.addEventListener('click', closeLightbox);
            lightbox.addEventListener('click', (e) => { if (e.target === lightbox) closeLightbox(); });
            lightboxDelete.addEventListener('click', () => {
                if (!currentLightboxRow) return;
                const row = currentLightboxRow;
                closeLightbox();
                const wrap = photoRow.querySelector(`[data-id="${row.id}"]`);
                softDeletePhoto(row, wrap);
            });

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
    