        (function() {
            /* ─── Theme ─── */
            const THEME_KEY = 'ourLittleUniverseTheme';
            if (localStorage.getItem(THEME_KEY) === 'dark') {
                document.body.classList.add('dark-mode');
            }

            /* ─── Custom accent ─── */
            const ACCENT_KEY = 'ourLittleUniverseAccent';
            const savedAccent = localStorage.getItem(ACCENT_KEY);
            if (savedAccent) {
                document.documentElement.style.setProperty('--rose-deep', savedAccent);
            }

            /* ─── Haptic ─── */
            function haptic(pattern) {
                if (navigator.vibrate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                    try { navigator.vibrate(pattern); } catch (e) {}
                }
            }

            /* ─── Reliable tap handling for small nav controls on cards
               (expand icon, "back to photo"/"back" buttons, the slide
               arrows) ─── */
            // Used to juggle pointerdown/pointerup with a movement
            // threshold to make taps feel snappier than a plain click —
            // but the page already disables pinch-zoom (see the viewport
            // meta tag), which is the only thing that ever makes `click`
            // slow on mobile, so there's no delay left to work around.
            // What that extra machinery actually did was misfire on fast,
            // real taps: the split-second position reported by
            // pointerdown vs. pointerup can differ by more than the 8px
            // threshold purely from touch-sampling jitter during a quick
            // tap, so pointerup would bail out without ever calling the
            // handler — and a slower, deliberate press-and-release
            // avoided that same jitter, which is exactly why holding the
            // button down worked while a normal tap didn't. A plain
            // click already gets tap-vs-scroll disambiguation for free
            // from the browser itself (native buttons have never needed
            // more than this), so that's all this does now.
            function wireTapButton(el, handler) {
                if (!el) return;
                el.addEventListener('click', (e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    handler(e);
                });
            }

            /* ─── Back button / gesture support for in-page "sections" ───
               By default a phone's back button (or a laptop trackpad's
               back gesture) navigates away from the whole site. For
               anything that acts like its own screen — the chat panel,
               the magic wand and its gallery/collection/lightbox — that
               should instead just close that screen, the way it would
               in a native app.

               openBackable(name, onClose) pushes a dummy history entry
               when a screen opens. The single popstate listener below
               closes whichever registered screen is topmost. A screen
               closed through its own UI (an X button, tap-outside, etc.)
               must call backableClose(name) rather than hiding itself
               directly, so the history stack and the visible UI never
               drift out of sync — backableClose does the actual
               history.back() for you and your onClose runs from the
               resulting popstate, so write onClose as "hide this
               screen" and nothing more (no confirm()s, no navigation).
               Nested screens (e.g. the BTS collection opened from
               inside the magic wand) just call openBackable again on
               top — one back press closes the innermost one first. */
            let backableStack = [];
            let backablePopInProgress = false;
            function openBackable(name, onClose) {
                backableStack.push({ name, onClose });
                history.pushState({ mwBackable: name, mwDepth: backableStack.length }, '');
            }
            function backableClose(name) {
                const idx = backableStack.findIndex(e => e.name === name);
                if (idx === -1) return; // not currently tracked as open — nothing to sync or hide
                const [entry] = backableStack.splice(idx, 1);
                if (history.state && history.state.mwBackable === name) {
                    backablePopInProgress = true;
                    history.back();
                }
                entry.onClose();
            }
            window.addEventListener('popstate', () => {
                if (backablePopInProgress) { backablePopInProgress = false;
                    return; }
                if (!backableStack.length) return; // nothing of ours open — let the browser navigate normally
                const top = backableStack.pop();
                try { top.onClose(); } catch (err) { console.error('backable close failed:', err); }
            });
            // Exposed so the "Just Us" section — a deliberately separate,
            // self-contained script (see its own header comment) — can
            // share this same stack instead of running its own parallel
            // history.pushState()/popstate pair. Two independent
            // listeners each reacting to every popstate was the actual
            // bug behind "closing chat also closes Just Us": chat's
            // backableClose() calls history.back() to pop its own entry,
            // but a second, unrelated popstate listener has no way to
            // tell that back() was already accounted for, so it closed
            // the wall too. One shared stack means each popstate only
            // ever closes whichever screen is actually on top of it.
            window.openBackable = openBackable;
            window.backableClose = backableClose;

            /* ─── Heart bloom ─── */
            function heartBloom(x, y) {
                if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
                const bloom = document.createElement('span');
                bloom.className = 'heart-bloom';
                const size = 60 + Math.random() * 40;
                bloom.style.width = size + 'px';
                bloom.style.height = size + 'px';
                bloom.style.left = x + 'px';
                bloom.style.top = y + 'px';
                document.body.appendChild(bloom);
                setTimeout(() => bloom.remove(), 1000);
                const speckCount = 4 + Math.floor(Math.random() * 4);
                for (let i = 0; i < speckCount; i++) {
                    const speck = document.createElement('span');
                    speck.className = 'heart-bloom-speck';
                    const angle = Math.random() * Math.PI * 2;
                    const dist = 30 + Math.random() * 60;
                    speck.textContent = ['♥', '♡', '✧', '✦'][Math.floor(Math.random() * 4)];
                    speck.style.fontSize = (0.4 + Math.random() * 0.5) + 'rem';
                    speck.style.left = x + 'px';
                    speck.style.top = y + 'px';
                    speck.style.setProperty('--dx', (Math.cos(angle) * dist) + 'px');
                    speck.style.setProperty('--dy', (Math.sin(angle) * dist - 20) + 'px');
                    speck.style.animationDelay = (Math.random() * 0.15) + 's';
                    document.body.appendChild(speck);
                    setTimeout(() => speck.remove(), 1200);
                }
            }

            /* ─── Toast ─── */
            function showToast(message, options) {
                options = options || {};
                const toast = document.createElement('div');
                toast.className = 'toast' + (options.type === 'error' ? ' error' : '');
                const text = document.createElement('span');
                text.textContent = message;
                toast.appendChild(text);
                let dismissed = false;

                function remove() {
                    if (dismissed) return;
                    dismissed = true;
                    toast.classList.add('leaving');
                    setTimeout(() => toast.remove(), 250);
                }
                if (options.actionLabel && options.onAction) {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.textContent = options.actionLabel;
                    btn.addEventListener('click', () => {
                        options.onAction();
                        remove();
                    });
                    toast.appendChild(btn);
                }
                const container = document.getElementById('toastContainer');
                container.appendChild(toast);
                setTimeout(remove, options.duration || 4000);
                return remove;
            }
            // Exposed on window because a couple of small standalone
            // <script> blocks further down the page (e.g. the "thinking
            // of you" touch-heart button) live outside this closure and
            // can't see this local `showToast` — without this, their own
            // `typeof showToast === 'function'` check fails and they
            // silently fall back to the native blocking window.alert()
            // popup ("This page says... OK") instead of a toast.
            window.showToast = showToast;

            /* ─── Back to top ─── */
            const backToTop = document.getElementById('backToTop');
            let backToTopVisible = false;
            window.addEventListener('scroll', () => {
                const threshold = 600;
                const shouldShow = window.scrollY > threshold;
                if (shouldShow !== backToTopVisible) {
                    backToTopVisible = shouldShow;
                    backToTop.classList.toggle('visible', shouldShow);
                }
            }, { passive: true });
            backToTop.addEventListener('mousedown', () => backToTop.classList.add('pressed'));
            backToTop.addEventListener('mouseup', () => backToTop.classList.remove('pressed'));
            backToTop.addEventListener('mouseleave', () => backToTop.classList.remove('pressed'));
            backToTop.addEventListener('touchstart', () => backToTop.classList.add('pressed'));
            backToTop.addEventListener('touchend', () => {
                backToTop.classList.remove('pressed');
                setTimeout(() => backToTop.classList.remove('pressed'), 100);
            });
            backToTop.addEventListener('touchcancel', () => backToTop.classList.remove('pressed'));
            backToTop.addEventListener('click', () => {
                window.scrollTo({ top: 0, behavior: 'smooth' });
                haptic(10);
                setTimeout(() => backToTop.classList.remove('pressed'), 150);
            });

            /* ─── Backup button + signature/settings icons: only visible at top ─── */
            const backupBtn = document.getElementById('backupBtn');
            const topRightControls = document.getElementById('topRightControls');
            let backupVisible = true;

            function updateBackupVisibility() {
                const atTop = window.scrollY < 50;
                if (atTop !== backupVisible) {
                    backupVisible = atTop;
                    backupBtn.classList.toggle('visible', atTop);
                }
                const unlocked = siteContent && !siteContent.classList.contains('hidden');
                if (topRightControls) topRightControls.classList.toggle('visible', atTop && unlocked);
            }
            window.addEventListener('scroll', updateBackupVisibility, { passive: true });
            window.addEventListener('resize', updateBackupVisibility, { passive: true });
            // Start hidden
            backupBtn.classList.remove('visible');
            if (topRightControls) topRightControls.classList.remove('visible');
            backupVisible = false;
            // Check after a moment
            setTimeout(updateBackupVisibility, 100);

            /* ─── Custom wallpaper ───
               Available in both themes, but each theme keeps its OWN
               wallpaper — switching the glass toggle swaps which one
               (if either) is showing, they never bleed into each
               other. Stored as a downscaled/compressed data URL in
               Supabase (site_settings table) for shared real-time sync
               between both users, and cached locally in localStorage
               for instant 0ms startup. Applied to a dedicated
               position:fixed layer behind everything rather than
               background-attachment:fixed on <body>, which mobile
               browsers visibly jitter/"zoom" during scroll. */
            const WALLPAPER_KEY_GLASS = 'mw_site_wallpaper_glass';
            const WALLPAPER_KEY_NORMAL = 'mw_site_wallpaper_normal';
            const wallpaperBtn = document.getElementById('wallpaperBtn');
            const wallpaperFileInput = document.getElementById('wallpaperFileInput');
            const siteWallpaperLayer = document.getElementById('siteWallpaperLayer');

            function currentWallpaperKey() {
                return document.body.classList.contains('theme-glass') ? WALLPAPER_KEY_GLASS : WALLPAPER_KEY_NORMAL;
            }
            function applyWallpaper(dataUrl) {
                if (!siteWallpaperLayer) return;
                siteWallpaperLayer.style.backgroundImage = dataUrl ? `url("${dataUrl}")` : '';
            }
            function applyThemedWallpaper() {
                applyWallpaper(localStorage.getItem(currentWallpaperKey()));
            }

            async function saveHomepageWallpaperRemote(compressed) {
                if (typeof supabase === 'undefined' || !supabase) return;
                const isGlass = document.body.classList.contains('theme-glass');
                const col = isGlass ? 'wallpaper_glass' : 'wallpaper_normal';
                try {
                    const { error } = await supabase.from('site_settings').upsert({ id: 1, [col]: compressed });
                    if (error) console.error('Could not save wallpaper to Supabase:', error);
                } catch (err) {
                    console.error('Could not save wallpaper to Supabase:', err);
                }
            }

            async function clearHomepageWallpaperRemote() {
                if (typeof supabase === 'undefined' || !supabase) return;
                const isGlass = document.body.classList.contains('theme-glass');
                const col = isGlass ? 'wallpaper_glass' : 'wallpaper_normal';
                try {
                    const { error } = await supabase.from('site_settings').upsert({ id: 1, [col]: null });
                    if (error) console.error('Could not clear wallpaper from Supabase:', error);
                } catch (err) {
                    console.error('Could not clear wallpaper from Supabase:', err);
                }
            }

            // Long-press (or right-click on desktop) clears the
            // wallpaper — no separate remove button needed. The
            // touch-action/user-select/callout CSS on #wallpaperBtn is
            // what stops the hold from also triggering the phone's own
            // text-selection/copy-paste popup.
            function wireWallpaperButton(btn, fileInput, getKey, onApplied, onRemoteSave, onRemoteClear, onDoubleTap) {
                if (!btn || !fileInput) return;
                const clear = () => {
                    localStorage.removeItem(getKey());
                    onApplied(null);
                    if (typeof onRemoteClear === 'function') onRemoteClear();
                    if (typeof showToast === 'function') showToast('Wallpaper removed');
                };
                let pressTimer = null;
                let longPressed = false;
                btn.addEventListener('pointerdown', (e) => {
                    longPressed = false;
                    pressTimer = setTimeout(() => {
                        longPressed = true;
                        haptic(15);
                        clear();
                    }, 550);
                });
                ['pointerup', 'pointerleave', 'pointercancel'].forEach(evt => {
                    btn.addEventListener(evt, () => { if (pressTimer) clearTimeout(pressTimer); });
                });
                btn.addEventListener('contextmenu', (e) => { e.preventDefault();
                    clear(); });
                if (onDoubleTap) {
                    /* Disambiguating single vs double tap: a lone tap
                       normally opens the file picker the instant it's
                       released, which leaves nothing to tell it apart
                       from the first half of a double-tap — so when a
                       double-tap action is wired up, a single tap opens
                       the picker only after a short buffer, and gets
                       cancelled in favor of onDoubleTap() if a second
                       tap lands inside that window. */
                    let tapTimer = null, tapCount = 0;
                    btn.addEventListener('click', () => {
                        if (longPressed) return;
                        tapCount++;
                        if (tapCount === 1) {
                            tapTimer = setTimeout(() => { tapCount = 0; fileInput.click(); }, 320);
                        } else {
                            clearTimeout(tapTimer);
                            tapCount = 0;
                            onDoubleTap();
                        }
                    });
                } else {
                    btn.addEventListener('click', () => {
                        if (longPressed) return; // the long-press already handled it
                        fileInput.click();
                    });
                }
                fileInput.addEventListener('change', () => {
                    const file = fileInput.files && fileInput.files[0];
                    fileInput.value = '';
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = (e) => {
                        const img = new Image();
                        img.onload = () => {
                            // Downscale before storing — a full-res
                            // phone photo would blow past localStorage's
                            // quota in a couple of tries.
                            const maxW = 1600;
                            const scale = Math.min(1, maxW / img.width);
                            const canvas = document.createElement('canvas');
                            canvas.width = Math.round(img.width * scale);
                            canvas.height = Math.round(img.height * scale);
                            const cctx = canvas.getContext('2d');
                            cctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                            const compressed = canvas.toDataURL('image/jpeg', 0.82);
                            try {
                                localStorage.setItem(getKey(), compressed);
                                onApplied(compressed);
                                if (typeof onRemoteSave === 'function') onRemoteSave(compressed);
                                if (typeof showToast === 'function') showToast('Wallpaper set ✓');
                            } catch (err) {
                                console.error('Could not save wallpaper:', err);
                                if (typeof showToast === 'function') showToast(
                                    "That image is too large to save — try a smaller one.", { type: 'error' });
                            }
                        };
                        img.onerror = () => {
                            if (typeof showToast === 'function') showToast("Couldn't read that image.", {
                                type: 'error'
                            });
                        };
                        img.src = e.target.result;
                    };
                    reader.readAsDataURL(file);
                });
            }

            wireWallpaperButton(wallpaperBtn, wallpaperFileInput, currentWallpaperKey, applyThemedWallpaper, saveHomepageWallpaperRemote, clearHomepageWallpaperRemote);

            // Now that both the toggle and the wallpaper machinery
            // exist, apply whichever theme (and its wallpaper, if any)
            // was last chosen.
            applyThemedWallpaper();

            /* ─── Doodle overlay handlers ─── */
            let soloOverlayHandler = null;
            let duetOverlayHandler = null;
            let relayOverlayHandler = null;
            let soloCanvasActivated = false;
            let duetCanvasActivated = false;
            let relayCanvasActivated = false;

            function setupDoodleCanvasOverlay(wrapId, overlayId, canvasId, engineSetup) {
                const wrap = document.getElementById(wrapId);
                const overlay = document.getElementById(overlayId);
                const canvas = document.getElementById(canvasId);
                if (!wrap || !overlay || !canvas) return;
                let tapCount = 0;
                let tapTimer = null;

                function activateCanvas() {
                    overlay.classList.add('hidden');
                    canvas.style.pointerEvents = 'auto';
                    if (engineSetup) engineSetup();
                    if (wrapId === 'doodleCanvasWrap') soloCanvasActivated = true;
                    else if (wrapId === 'relayDoodleCanvasWrap') relayCanvasActivated = true;
                    else duetCanvasActivated = true;
                }

                function deactivateCanvas() {
                    overlay.classList.remove('hidden');
                    canvas.style.pointerEvents = 'none';
                    if (wrapId === 'doodleCanvasWrap') soloCanvasActivated = false;
                    else if (wrapId === 'relayDoodleCanvasWrap') relayCanvasActivated = false;
                    else duetCanvasActivated = false;
                }
                overlay.addEventListener('click', function(e) {
                    e.preventDefault();
                    tapCount++;
                    if (tapTimer) { clearTimeout(tapTimer);
                        tapTimer = null; }
                    if (tapCount >= 2) { tapCount = 0;
                        activateCanvas(); return; }
                    tapTimer = setTimeout(function() { tapCount = 0;
                        tapTimer = null; }, 400);
                });
                return { activateCanvas, deactivateCanvas };
            }

            function resetDoodleCanvasOverlays() {
                if (soloOverlayHandler) soloOverlayHandler.deactivateCanvas();
                if (duetOverlayHandler) duetOverlayHandler.deactivateCanvas();
                if (relayOverlayHandler) relayOverlayHandler.deactivateCanvas();
                soloCanvasActivated = false;
                duetCanvasActivated = false;
                relayCanvasActivated = false;
            }

            /* ─── Custom emoji picker helper ─── */
            function customEmojiPickerHtml(currentValue, fixedList) {
                const isCustom = !!currentValue && !fixedList.includes(currentValue);
                const display = isCustom ? escapeHtml(currentValue) : '+';
                const hint = 'Tap to focus, then use your emoji keyboard. On a computer: press Win + . (Windows) or Control + Command + Space (Mac) once this is focused.';
                return `<span class="reaction-plus-wrap${isCustom ? ' active' : ''}"><span class="reaction-plus-btn" aria-hidden="true">${display}</span><input type="text" class="reaction-plus-input" maxlength="8" aria-label="Pick your own emoji" title="${hint}"></span>`;
            }

            function refreshCustomEmojiVisual(containerEl, fixedList, currentValue) {
                const wrap = containerEl && containerEl.querySelector('.reaction-plus-wrap');
                if (!wrap) return;
                const btn = wrap.querySelector('.reaction-plus-btn');
                const isCustom = !!currentValue && !fixedList.includes(currentValue);
                btn.textContent = isCustom ? currentValue : '+';
                wrap.classList.toggle('active', isCustom);
            }

            const MOODS = ['😂', '💕', '😙', '😢'];
            const LEFT_ARROW_SVG =
                '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
            const RIGHT_ARROW_SVG =
                '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>';
            let currentList = [];
            let showFavoritesOnly = false;
            let searchQuery = '';
            let sortMode = 'oldest';
            let lightboxIndex = 0;

            const garlandEl = document.getElementById('garland');
            const emptyNote = document.getElementById('emptyNote');
            const countNote = document.getElementById('countNote');
            const presenceIndicator = document.getElementById('presenceIndicator');
            const presenceDot = document.getElementById('presenceDot');
            const presenceText = document.getElementById('presenceText');
            const fileInput = document.getElementById('fileInput');
            const heroAddBtn = document.getElementById('heroAddBtn');
            const favFilterBtn = document.getElementById('favFilterBtn');
            const musicBtn = document.getElementById('musicBtn');
            const musicFileInput = document.getElementById('musicFileInput');
            const onThisDay = document.getElementById('onThisDay');
            let otdDone = false;   // the "months ago" card is picked once, before the first paint, so photos never jump down when it appears
            const otdImg = document.getElementById('otdImg');
            const otdCaption = document.getElementById('otdCaption');
            const otdLabel = document.getElementById('otdLabel');
            const otdDismiss = document.getElementById('otdDismiss');
            const seasonalLayer = document.getElementById('seasonalLayer');
            const seasonButtons = document.querySelectorAll('[data-season]');
            const seasonMenu = document.getElementById('seasonMenu');
            const seasonMenuBtn = document.getElementById('seasonMenuBtn');
            const seasonMenuPopover = document.getElementById('seasonMenuPopover');
            const seasonMenuLabel = document.getElementById('seasonMenuLabel');

            const siteTitle = document.getElementById('siteTitle');
            const siteSubtitle = document.getElementById('siteSubtitle');
            const titleEditForm = document.getElementById('titleEditForm');
            const titleInput = document.getElementById('titleInput');
            const subtitleInput = document.getElementById('subtitleInput');
            const cancelTitleBtn = document.getElementById('cancelTitleBtn');

            const searchInput = document.getElementById('searchInput');
            const photoSortMenu = document.getElementById('photoSortMenu');
            const photoSortBtn = document.getElementById('photoSortBtn');
            const photoSortLabel = document.getElementById('photoSortLabel');
            const photoSortOptions = document.querySelectorAll('.photo-sort-option');
            const surpriseBtn = document.getElementById('surpriseBtn');

            const notesToggleBtn = document.getElementById('notesToggleBtn');
            const notesWall = document.getElementById('notesWall');
            const noteForm = document.getElementById('noteForm');
            const noteInput = document.getElementById('noteInput');
            const voiceRecordBtn = document.getElementById('voiceRecordBtn');
            const voiceStatus = document.getElementById('voiceStatus');
            const voiceTimer = document.getElementById('voiceTimer');
            const countdownOverlay = document.getElementById('countdownOverlay');
            const countdownNumber = document.getElementById('countdownNumber');
            const noteAuthorToggle = document.getElementById('noteAuthorToggle');
            const toggleLetter1 = document.getElementById('toggleLetter1');
            const toggleLetter2 = document.getElementById('toggleLetter2');
            const notesGrid = document.getElementById('notesGrid');
            const notesSearchInput = document.getElementById('notesSearchInput');
            const notesSortSelect = document.getElementById('notesSortSelect');
            const notesFavFilterBtn = document.getElementById('notesFavFilterBtn');
            const notesCloseBtn = document.getElementById('notesCloseBtn');

            const milestoneBanner = document.getElementById('milestoneBanner');
            const milestoneTitle = document.getElementById('milestoneTitle');
            const milestoneText = document.getElementById('milestoneText');
            const milestoneClose = document.getElementById('milestoneClose');

            const styleModal = document.getElementById('styleModal');
            const styleModalClose = document.getElementById('styleModalClose');
            const stylePreviews = document.getElementById('stylePreviews');
            const qualityToggle = document.getElementById('qualityToggle');
            const surpriseToggle = document.getElementById('surpriseToggle');
            const scheduleToggle = document.getElementById('scheduleToggle');
            const scheduleField = document.getElementById('scheduleField');
            const scheduleDateInput = document.getElementById('scheduleDateInput');
            const scheduleHintInput = document.getElementById('scheduleHintInput');
            const scheduleCaptionInput = document.getElementById('scheduleCaptionInput');
            const surpriseTextModal = document.getElementById('surpriseTextModal');
            const surpriseHintInput = document.getElementById('surpriseHintInput');
            const surpriseTextInput = document.getElementById('surpriseTextInput');
            const surpriseTextClose = document.getElementById('surpriseTextClose');
            const surpriseTextDone = document.getElementById('surpriseTextDone');
            const toastContainer = document.getElementById('toastContainer');
            const loadingState = document.getElementById('loadingState');
            const themeBtn = document.getElementById('themeBtn');
            const setupBanner = document.getElementById('setupBanner');
            const daysTogetherEl = document.getElementById('daysTogether');

            const passGate = document.getElementById('passGate');
            const passForm = document.getElementById('passForm');
            const passInput = document.getElementById('passInput');
            const passError = document.getElementById('passError');
            const siteContent = document.getElementById('siteContent');
            const vaultMessage = document.getElementById('vaultMessage');
            const vaultStars = document.querySelectorAll('.vault-star');
            const moonPhases = document.querySelectorAll('.moon-phase');
            const vaultLock = document.getElementById('vaultLock');
            const threadHeartPaths = Array.from(document.querySelectorAll('.thread-heart-path'));
            const candleFlames = Array.from(document.querySelectorAll('.candle-flame'));
            const threadHeartLengths = threadHeartPaths.map(p => {
                const len = p.getTotalLength();
                p.style.strokeDasharray = len;
                p.style.strokeDashoffset = len;
                return len;
            });
            const vaultCelebration = document.getElementById('vaultCelebration');

            const lightbox = document.getElementById('lightbox');
            const lightboxImg = document.getElementById('lightboxImg');
            const lightboxCaption = document.getElementById('lightboxCaption');
            const lightboxClose = document.getElementById('lightboxClose');
            const lightboxPrev = document.getElementById('lightboxPrev');
            const lightboxNext = document.getElementById('lightboxNext');

            /* ═══ CONFIG ─── */
            /* PASSWORD_HASH accepts either format:
               - 'pbkdf2$<iterations>$<saltHex>$<hashHex>'  ← stronger (recommended).
                 Make one with tools/make-password-hash.html (runs only on
                 your own computer, nothing is sent anywhere) and paste it here.
               - a plain 64-char SHA-256 hex (the original format, still works). */
            const PASSWORD_HASH = 'f7b38af3b7540ce6d1a89a6c47cdd85f5d884718b9d162818a22bb56443e117e';
            const PASSWORD_LENGTH = 7;

            async function sha256Hex(text) {
                const data = new TextEncoder().encode(text.trim().toLowerCase());
                const hashBuffer = await crypto.subtle.digest('SHA-256', data);
                return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
            }

            const hexToBytes = (hex) => new Uint8Array((hex.match(/../g) || []).map((h) => parseInt(h, 16)));
            function sameHex(a, b) { // constant-time compare
                if (a.length !== b.length) return false;
                let diff = 0;
                for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
                return diff === 0;
            }
            async function passwordMatches(text) {
                if (PASSWORD_HASH.startsWith('pbkdf2$')) {
                    const [, iter, saltHex, hashHex] = PASSWORD_HASH.split('$');
                    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(text.trim().toLowerCase()), 'PBKDF2', false, ['deriveBits']);
                    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: hexToBytes(saltHex), iterations: Number(iter), hash: 'SHA-256' }, key, 256);
                    const got = Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2, '0')).join('');
                    return sameHex(got, hashHex);
                }
                return sameHex(await sha256Hex(text), PASSWORD_HASH);
            }

            /* Wrong-guess cooldown: after 5 wrong tries in a row the gate
               pauses (30s, doubling each further miss, max 10 min). Survives
               refreshes; cleared by the right password. */
            const GATE_FAIL_KEY = 'olu_gate_failures';
            function gateFailState() {
                try { return JSON.parse(localStorage.getItem(GATE_FAIL_KEY)) || { n: 0, until: 0 }; } catch (e) { return { n: 0, until: 0 }; }
            }
            function gateRecordFailure() {
                const st = gateFailState();
                st.n += 1;
                if (st.n >= 5) st.until = Date.now() + Math.min(600000, 30000 * Math.pow(2, st.n - 5));
                try { localStorage.setItem(GATE_FAIL_KEY, JSON.stringify(st)); } catch (e) {}
            }
            function gateClearFailures() { try { localStorage.removeItem(GATE_FAIL_KEY); } catch (e) {} }

            const ANNIVERSARY_DATE = '2025-02-23';
            const NOTE_AUTHOR_1 = 'Me';
            const NOTE_AUTHOR_2 = 'Partner';
            const NOTE_AUTHOR_1_LETTER = 'J';
            const NOTE_AUTHOR_2_LETTER = 'M';

            /* ═══ SUPABASE ─── */
            const SUPABASE_URL = 'https://cctlzqlchijwrxrxnmmm.supabase.co';
            const SUPABASE_ANON_KEY =
                'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNjdGx6cWxjaGlqd3J4cnhubW1tIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5MDg1NTksImV4cCI6MjA5OTQ4NDU1OX0.5cEM69NsRjiN2d1XqzFcqVmSp8Db0AqxRr6wLJmm5Yc';
            const BUCKET = 'photos';
            const TABLE = 'memories';

            // Push notifications — public key only (safe to be visible in
            // the page source, that's how VAPID is designed to work).
            const VAPID_PUBLIC_KEY = 'BNcu8NSKdtSuinS7I2lj5qtpmkqbppPthO62lEBq__VMIX9iIO9N6pmkiCeYdX_-w81UARYTPSMXK9CHW1qDf4Q';

            const isConfigured = SUPABASE_URL.startsWith('http') && SUPABASE_ANON_KEY.length > 20;
            // This used to be a plain anonymous client, with a SEPARATE
            // `siteAuthClient` (below) doing the actual sign-in for
            // registration — meaning every feature's storage/DB calls
            // went out unauthenticated no matter what. Now this IS the
            // authenticated client: same storageKey/localStorage as the
            // registration flow's sign-in uses, so once that sign-in
            // completes, every call made with `supabase` — memories,
            // doodles, chat, magic wand, photobooth, voice notes, site
            // settings/music — carries that session, which private
            // storage buckets' RLS policies can check against.
            const supabase = isConfigured ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
                auth: { persistSession: true, autoRefreshToken: true, storageKey: 'sb-site-auth', storage: window.localStorage }
            }) : null;
            // The diary lives in its own separate <script> block (a
            // different top-level IIFE, so `supabase` above isn't in its
            // lexical scope) but needs this exact same authenticated
            // session — exposed here so it can reuse this one client
            // object instead of creating a second one of its own. Two
            // separate createClient() calls pointed at the same
            // storageKey is exactly the "Multiple GoTrueClient
            // instances... undefined behavior" warning Supabase logs:
            // two independent clients both trying to read/refresh/write
            // the one session in localStorage race each other, and a
            // request can go out carrying whichever copy of the token
            // just lost that race — a very plausible cause of
            // intermittent 400s on file loads, worth closing off even
            // though things are working right now.
            window.mainSupabaseClient = supabase;
            // Signed URLs (private buckets) expire — this is how long a
            // generated one stays valid before it needs to be re-signed.
            // Matches Just Us's own SIGNED_URL_TTL further down the page.
            const SIGNED_URL_TTL = 3600;
            // Runs `mapper` over `items` with at most `limit` in flight at
            // once, preserving result order. Used for the actual per-item
            // fetch + decrypt work (not the lightweight batched
            // signed-url call) — firing dozens of concurrent Web Crypto +
            // fetch operations at once is fine on a desktop but can choke
            // weaker/mobile devices, silently stalling image loads.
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
            // Every image/voice load — including the automatic reload
            // after the tab comes back from being backgrounded — used to
            // re-sign, re-fetch, and re-decrypt every single file from
            // scratch, every time, even when nothing about it had
            // changed. That's the actual reason a resume-reload (and a
            // fresh page load right after a previous one) felt slow: a
            // resolved blob: URL never goes stale on its own, so once a
            // given storage path has been resolved once, it's safe to
            // reuse for the rest of this tab's lifetime — a cache miss
            // only ever happens for a path that's genuinely new. Keyed
            // by storage path (paths are unique across the whole
            // project), so one cache covers every feature.
            const mediaUrlCache = new Map();
            async function resolveCachedMediaUrl(path, resolver) {
                if (!path) return resolver();
                if (mediaUrlCache.has(path)) return mediaUrlCache.get(path);
                const result = await resolver();
                if (result) mediaUrlCache.set(path, result);
                return result;
            }
            window.resolveCachedMediaUrl = resolveCachedMediaUrl;

            if (!isConfigured) setupBanner.classList.add('show');

            /* ═══════════════════ End-to-end encryption (whole site) ═══════════════════
               Every content table/bucket site-wide (memories, notes,
               doodles, chat, the diary, time capsules, the bucket list,
               the anger log, Just Us, etc.) is encrypted client-side with
               AES-GCM before it reaches Supabase. The key is derived
               (PBKDF2) from a passphrase only the two of you know, and
               that passphrase is never sent or stored anywhere
               retrievable — there is deliberately no recovery path, since
               any such path would itself be a way in that doesn't need
               the passphrase. See secure_vault_meta (salt + a verifier
               blob, not the passphrase itself) for the one row this
               relies on.

               What's NOT encrypted: booleans/flags/dates/ids needed for
               queries and sorting, live game/presence state, and
               anything already only a shared password away from public
               view by design. The crypto helpers below are exposed on
               window so every other script block on the page — Just Us
               included — shares this one key rather than each
               maintaining its own. */
            const SITE_VAULT_KEY_CACHE = 'site-vault-key';
            const SITE_DEVICE_REGISTERED_AT_KEY = 'site-device-registered-at';
            const SITE_DEVICE_REG_VALID_MS = 10 * 24 * 60 * 60 * 1000; // 10 days
            const VAULT_PBKDF2_ITERATIONS = 250000;
            const VAULT_VERIFIER_PLAINTEXT = 'site-vault-verified-v1';
            let siteVaultKey = null; // CryptoKey, held in memory only

            function bytesToBase64(bytes) {
                let binary = '';
                const chunk = 0x8000;
                for (let i = 0; i < bytes.length; i += chunk) {
                    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
                }
                return btoa(binary);
            }
            function base64ToBytes(b64) {
                const binary = atob(b64);
                const bytes = new Uint8Array(binary.length);
                for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
                return bytes;
            }
            async function deriveVaultKey(passphrase, saltBytes) {
                const enc = new TextEncoder();
                const baseKey = await crypto.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, [
                    'deriveKey'
                ]);
                return crypto.subtle.deriveKey(
                    { name: 'PBKDF2', salt: saltBytes, iterations: VAULT_PBKDF2_ITERATIONS, hash: 'SHA-256' },
                    baseKey,
                    { name: 'AES-GCM', length: 256 },
                    true,
                    ['encrypt', 'decrypt']
                );
            }
            async function vaultEncryptBytes(bytes) {
                const iv = crypto.getRandomValues(new Uint8Array(12));
                const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, siteVaultKey, bytes);
                const combined = new Uint8Array(iv.length + ciphertext.byteLength);
                combined.set(iv, 0);
                combined.set(new Uint8Array(ciphertext), iv.length);
                return combined;
            }
            async function vaultDecryptBytes(combined) {
                const iv = combined.slice(0, 12);
                const ciphertext = combined.slice(12);
                const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, siteVaultKey, ciphertext);
                return new Uint8Array(plain);
            }
            async function vaultEncryptText(str) {
                if (str === null || str === undefined || str === '') return null;
                const bytes = await vaultEncryptBytes(new TextEncoder().encode(str));
                return bytesToBase64(bytes);
            }
            async function vaultDecryptText(b64) {
                if (!b64) return b64;
                try {
                    const bytes = await vaultDecryptBytes(base64ToBytes(b64));
                    return new TextDecoder().decode(bytes);
                } catch (err) {
                    console.error('vault: could not decrypt a text field', err);
                    return '⚠️ could not decrypt';
                }
            }
            async function decryptToObjectUrl(url, mimeType) {
                const res = await fetch(url);
                const buf = new Uint8Array(await res.arrayBuffer());
                const plainBytes = await vaultDecryptBytes(buf);
                const blob = new Blob([plainBytes], { type: mimeType || 'application/octet-stream' });
                return URL.createObjectURL(blob);
            }
            function mimeFromPath(path, isVideo) {
                const ext = ((path || '').split('.').pop() || '').toLowerCase();
                const map = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
                    gif: 'image/gif', heic: 'image/heic', webm: 'video/webm', mp4: 'video/mp4',
                    mov: 'video/quicktime', m4v: 'video/mp4' };
                return map[ext] || (isVideo ? 'video/mp4' : 'image/jpeg');
            }
            async function makeVaultVerifier() {
                const bytes = await vaultEncryptBytes(new TextEncoder().encode(VAULT_VERIFIER_PLAINTEXT));
                return bytesToBase64(bytes);
            }
            async function checkVaultVerifier(verifierB64) {
                try {
                    const bytes = await vaultDecryptBytes(base64ToBytes(verifierB64));
                    return new TextDecoder().decode(bytes) === VAULT_VERIFIER_PLAINTEXT;
                } catch (err) {
                    return false;
                }
            }
            function cacheVaultKeyLocally(cryptoKey) {
                crypto.subtle.exportKey('raw', cryptoKey).then((raw) => {
                    try { localStorage.setItem(SITE_VAULT_KEY_CACHE, bytesToBase64(new Uint8Array(raw))); }
                    catch (err) { console.warn('vault: could not cache key locally', err); }
                });
            }
            async function loadCachedVaultKey() {
                let raw;
                try { raw = localStorage.getItem(SITE_VAULT_KEY_CACHE); } catch (err) { return null; }
                if (!raw) return null;
                try {
                    const bytes = base64ToBytes(raw);
                    return await crypto.subtle.importKey('raw', bytes, { name: 'AES-GCM' }, true, ['encrypt',
                        'decrypt']);
                } catch (err) {
                    console.error('vault: cached key was invalid', err);
                    return null;
                }
            }
            function clearCachedVaultKey() {
                try { localStorage.removeItem(SITE_VAULT_KEY_CACHE); } catch (err) {}
                siteVaultKey = null;
            }
            // Shared with every other script block on the page — see the
            // header comment above.
            window.getSiteVaultKey = () => siteVaultKey;
            window.vaultEncryptBytes = vaultEncryptBytes;
            // The "encrypt this file/blob before uploading it" steps
            // repeat identically across every feature (read bytes,
            // encrypt, wrap back in an octet-stream Blob) — one shared
            // helper for that, used everywhere instead of retyping it.
            // Returns { blob, contentType } ready to hand straight to
            // supabase.storage upload/update; if the vault isn't ready
            // for any reason, returns the original blob unencrypted
            // rather than blocking the upload outright.
            async function vaultEncryptBlobForUpload(blob, fallbackContentType) {
                if (!siteVaultKey) return { blob, contentType: fallbackContentType || blob.type || 'application/octet-stream' };
                const plainBytes = new Uint8Array(await blob.arrayBuffer());
                const encBytes = await vaultEncryptBytes(plainBytes);
                return { blob: new Blob([encBytes], { type: 'application/octet-stream' }), contentType:
                    'application/octet-stream' };
            }
            window.vaultEncryptBlobForUpload = vaultEncryptBlobForUpload;
            window.vaultDecryptBytes = vaultDecryptBytes;
            window.vaultEncryptText = vaultEncryptText;
            window.vaultDecryptText = vaultDecryptText;
            // Same idea as decryptToObjectUrl's use in
            // resolvePlayableAudioUrl below: during a gradual,
            // feature-by-feature migration to encryption, a given row's
            // text field may simply not be encrypted yet — this tries to
            // decrypt and falls back to the raw value rather than
            // surfacing an error for what's actually just "not migrated
            // yet". Shared site-wide for that reason.
            async function resolveDecryptedText(raw) {
                if (!raw) return raw;
                if (!siteVaultKey) return raw;
                try {
                    const bytes = await vaultDecryptBytes(base64ToBytes(raw));
                    return new TextDecoder().decode(bytes);
                } catch (err) {
                    return raw;
                }
            }
            window.resolveDecryptedText = resolveDecryptedText;
            window.decryptToObjectUrl = decryptToObjectUrl;
            window.mimeFromPath = mimeFromPath;
            window.deriveVaultKey = deriveVaultKey;
            window.checkVaultVerifier = checkVaultVerifier;
            window.bytesToBase64 = bytesToBase64;
            window.base64ToBytes = base64ToBytes;
            window.setSiteVaultKey = (k) => { siteVaultKey = k; };
            window.cacheVaultKeyLocally = cacheVaultKeyLocally;
            window.clearCachedVaultKey = clearCachedVaultKey;
            // Load whatever's cached immediately on every page load — a
            // device that's already registered never touches the
            // registration screen below, but still needs the key loaded
            // into memory before any encrypted content tries to render.
            loadCachedVaultKey().then((cached) => { if (cached) siteVaultKey = cached; });

            /* ═══════════════════ Whole-site device registration ═══════════════════
               Sign in (same two accounts as Just Us) + an emailed code +
               (first time only) choosing the vault passphrase above —
               required once every 10 days per device, ahead of the
               normal password screen. Uses its own Supabase auth client
               with its own storage key so this session is completely
               independent of Just Us's own login, which always asks
               again regardless of this. */
            const siteRegisterGate = document.getElementById('siteRegisterGate');
            // Used to be its own separate client (its own storageKey but
            // never wired to anything else) — now it's just an alias for
            // `supabase` itself, so signing in here IS the authentication
            // every other feature's Supabase calls use, immediately,
            // without needing a page reload in between.
            const siteAuthClient = supabase;

            function isDeviceRegistrationValid() {
                let ts;
                try { ts = localStorage.getItem(SITE_DEVICE_REGISTERED_AT_KEY); } catch (err) { return false; }
                if (!ts) return false;
                const registeredAt = parseInt(ts, 10);
                if (!isFinite(registeredAt)) return false;
                return (Date.now() - registeredAt) < SITE_DEVICE_REG_VALID_MS;
            }
            function markDeviceRegistered() {
                try { localStorage.setItem(SITE_DEVICE_REGISTERED_AT_KEY, String(Date.now())); } catch (err) {}
            }

            if (siteRegisterGate && isConfigured && !isDeviceRegistrationValid()) {
                passGate.classList.add('hidden');
                siteRegisterGate.classList.remove('hidden');
            }

            if (siteRegisterGate && isConfigured) (function siteRegisterFlow() {
                const stepSignin = document.getElementById('siteRegisterStepSignin');
                const stepOtp = document.getElementById('siteRegisterStepOtp');
                const stepVault = document.getElementById('siteRegisterStepVault');
                const identityRow = document.getElementById('siteRegisterIdentityRow');
                const emailInput = document.getElementById('siteRegisterEmailInput');
                const passwordInput = document.getElementById('siteRegisterPasswordInput');
                const signinForm = document.getElementById('siteRegisterSigninForm');
                const signinBtn = document.getElementById('siteRegisterSigninBtn');
                const signinError = document.getElementById('siteRegisterSigninError');
                const otpForm = document.getElementById('siteRegisterOtpForm');
                const otpInput = document.getElementById('siteRegisterOtpInput');
                const otpBtn = document.getElementById('siteRegisterOtpBtn');
                const otpError = document.getElementById('siteRegisterOtpError');
                const otpEmailEl = document.getElementById('siteRegisterOtpEmail');
                const otpResendBtn = document.getElementById('siteRegisterOtpResendBtn');
                const vaultForm = document.getElementById('siteRegisterVaultForm');
                const vaultPassInput = document.getElementById('siteRegisterVaultPassInput');
                const vaultConfirmInput = document.getElementById('siteRegisterVaultConfirmInput');
                const vaultBtn = document.getElementById('siteRegisterVaultBtn');
                const vaultError = document.getElementById('siteRegisterVaultError');
                const vaultProgress = document.getElementById('siteRegisterVaultProgress');
                const vaultTitle = document.getElementById('siteRegisterVaultTitle');
                const vaultSub = document.getElementById('siteRegisterVaultSub');
                if (!signinForm || !otpForm || !vaultForm) return;

                let email = null;
                let vaultMeta = null;

                function showStep(step) {
                    [stepSignin, stepOtp, stepVault].forEach(el => el.classList.add('hidden'));
                    step.classList.remove('hidden');
                }
                function showErr(el, msg) {
                    el.textContent = msg || '';
                    el.classList.toggle('hidden', !msg);
                }

                identityRow.querySelectorAll('button').forEach((btn) => {
                    btn.addEventListener('click', () => {
                        identityRow.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
                        btn.classList.add('active');
                        email = btn.dataset.email;
                        emailInput.value = email;
                        signinBtn.disabled = false;
                    });
                });

                signinForm.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    showErr(signinError, '');
                    if (!email) { showErr(signinError, 'Pick who you are first.'); return; }
                    const password = passwordInput.value;
                    if (!password) { showErr(signinError, 'Enter your password.'); return; }
                    signinBtn.disabled = true;
                    try {
                        const { error } = await siteAuthClient.auth.signInWithPassword({ email, password });
                        if (error) { showErr(signinError, error.message); return; }
                        passwordInput.value = '';
                        const { error: otpErr } = await siteAuthClient.auth.signInWithOtp({ email });
                        if (otpErr) { showErr(signinError, 'Could not send the verification code: ' + otpErr.message); return; }
                        otpEmailEl.textContent = email;
                        showStep(stepOtp);
                        setTimeout(() => otpInput.focus(), 50);
                    } catch (err) {
                        console.error('site register: sign-in failed', err);
                        showErr(signinError, 'Something went wrong — please try again.');
                    } finally {
                        signinBtn.disabled = false;
                    }
                });

                otpForm.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    showErr(otpError, '');
                    const code = otpInput.value.trim();
                    if (!code) { showErr(otpError, 'Enter the code from your email.'); return; }
                    otpBtn.disabled = true;
                    try {
                        const { error } = await siteAuthClient.auth.verifyOtp({ email, token: code, type: 'email' });
                        if (error) { showErr(otpError, 'That code is not right — check your email and try again.'); return; }
                        otpInput.value = '';
                        await proceedToVaultStep();
                    } catch (err) {
                        console.error('site register: OTP verify failed', err);
                        showErr(otpError, 'Something went wrong — please try again.');
                    } finally {
                        otpBtn.disabled = false;
                    }
                });

                otpResendBtn.addEventListener('click', async () => {
                    showErr(otpError, '');
                    otpResendBtn.disabled = true;
                    try {
                        const { error } = await siteAuthClient.auth.signInWithOtp({ email });
                        if (error) showErr(otpError, 'Could not resend: ' + error.message);
                        else showErr(otpError, 'Sent again — check your email.');
                    } finally {
                        setTimeout(() => { otpResendBtn.disabled = false; }, 15000);
                    }
                });

                async function proceedToVaultStep() {
                    if (siteVaultKey) { finishRegistration(); return; }
                    const cached = await loadCachedVaultKey();
                    const { data: meta } = await supabase.from('secure_vault_meta').select('*').eq('id', 1).maybeSingle();
                    vaultMeta = meta || null;
                    if (cached && vaultMeta) {
                        siteVaultKey = cached;
                        const ok = await checkVaultVerifier(vaultMeta.verifier);
                        if (ok) { finishRegistration(); return; }
                        siteVaultKey = null;
                        clearCachedVaultKey();
                    }
                    showStep(stepVault);
                    if (vaultMeta) {
                        vaultTitle.textContent = 'Enter your vault passphrase';
                        vaultSub.textContent = 'The shared passphrase the two of you set up — needed once on this device.';
                        vaultConfirmInput.classList.add('hidden');
                        vaultBtn.textContent = 'Unlock & continue';
                    } else {
                        vaultTitle.textContent = 'Set up end-to-end encryption';
                        vaultSub.textContent = 'Choose a passphrase only the two of you know. It can\u2019t be ' +
                            'recovered if forgotten, so make sure you both have it written down somewhere safe.';
                        vaultConfirmInput.classList.remove('hidden');
                        vaultBtn.textContent = 'Set up & continue';
                    }
                }

                // Runs every feature's one-time migration in turn, only
                // from the vault's very first setup above — this list
                // grows as each feature gets its own encrypt-on-upload
                // and migrateXToEncrypted() added; only call this once
                // everything is actually ready, since (by design) the
                // vault only ever offers this "setup" path once, ever.
                async function runFullSiteMigration() {
                    const steps = [
                        { name: 'memories', fn: window.migrateMemoriesToEncrypted },
                        { name: 'doodles', fn: window.migrateDoodlesToEncrypted },
                        { name: 'notes', fn: window.migrateNotesToEncrypted },
                        { name: 'chat', fn: window.migrateChatToEncrypted },
                        { name: 'time capsules', fn: window.migrateCapsulesToEncrypted },
                        { name: 'bucket list', fn: window.migrateBucketListToEncrypted },
                        { name: 'fight history', fn: window.migrateAngerLogToEncrypted },
                        { name: 'site settings', fn: window.migrateSiteSettingsToEncrypted },
                        { name: 'photobooth', fn: window.migratePhotoboothToEncrypted },
                        { name: 'magic wand', fn: window.migrateMagicWandToEncrypted },
                        { name: 'diary', fn: window.migrateDiaryToEncrypted }
                    ].filter((s) => typeof s.fn === 'function');
                    if (!steps.length) return;
                    vaultProgress.classList.remove('hidden');
                    for (const step of steps) {
                        try {
                            await step.fn((done, total) => {
                                vaultProgress.textContent = `Encrypting ${step.name}… ${done} of ${total}`;
                            });
                        } catch (err) {
                            console.error('site register: migration step failed:', step.name, err);
                        }
                    }
                    vaultProgress.textContent = 'Setup complete — everything is now encrypted.';
                    await new Promise((resolve) => setTimeout(resolve, 1200));
                    vaultProgress.classList.add('hidden');
                }

                vaultForm.addEventListener('submit', async (e) => {
                    e.preventDefault();
                    showErr(vaultError, '');
                    const passphrase = vaultPassInput.value;
                    if (!passphrase || passphrase.length < 6) { showErr(vaultError, 'Use a passphrase of at least 6 characters.'); return; }
                    vaultBtn.disabled = true;
                    try {
                        if (vaultMeta) {
                            const saltBytes = base64ToBytes(vaultMeta.salt);
                            siteVaultKey = await deriveVaultKey(passphrase, saltBytes);
                            const ok = await checkVaultVerifier(vaultMeta.verifier);
                            if (!ok) { siteVaultKey = null; showErr(vaultError, 'That passphrase is not correct.'); return; }
                            cacheVaultKeyLocally(siteVaultKey);
                            finishRegistration();
                        } else {
                            const confirmPass = vaultConfirmInput.value;
                            if (passphrase !== confirmPass) { showErr(vaultError, 'Passphrases don\u2019t match.'); return; }
                            const saltBytes = crypto.getRandomValues(new Uint8Array(16));
                            siteVaultKey = await deriveVaultKey(passphrase, saltBytes);
                            const verifier = await makeVaultVerifier();
                            const { error: insErr } = await supabase.from('secure_vault_meta').insert({
                                id: 1, salt: bytesToBase64(saltBytes), verifier
                            });
                            if (insErr) {
                                // The other person just set this up first,
                                // somewhere else — switch to unlock mode
                                // rather than letting two passphrases exist.
                                siteVaultKey = null;
                                const { data: meta } = await supabase.from('secure_vault_meta').select('*').eq('id', 1)
                                    .maybeSingle();
                                if (meta) {
                                    vaultMeta = meta;
                                    vaultTitle.textContent = 'Enter your vault passphrase';
                                    vaultSub.textContent = 'Looks like this was already set up — enter the passphrase you two agreed on.';
                                    vaultConfirmInput.classList.add('hidden');
                                    vaultBtn.textContent = 'Unlock & continue';
                                    showErr(vaultError, 'Someone already set this up first.');
                                } else {
                                    showErr(vaultError, 'Could not save encryption setup: ' + insErr.message);
                                }
                                return;
                            }
                            cacheVaultKeyLocally(siteVaultKey);
                            await runFullSiteMigration();
                            finishRegistration();
                        }
                    } catch (err) {
                        console.error('site register: vault step failed', err);
                        showErr(vaultError, 'Something went wrong — please try again.');
                        siteVaultKey = null;
                    } finally {
                        vaultBtn.disabled = false;
                    }
                });

                function finishRegistration() {
                    markDeviceRegistered();
                    siteRegisterGate.classList.add('hidden');
                    passGate.classList.remove('hidden');
                }
            })();

            /* ─── Password gate ─── */
            const VAULT_WELCOMES = [
                'our little universe is waiting for you',
                'psst… your memories missed you',
                'a tiny world of us is behind this lock',
                'come in, love — there is magic waiting'
            ];
            vaultMessage.textContent = VAULT_WELCOMES[Math.floor(Math.random() * VAULT_WELCOMES.length)];

            let prevMoonFilled = 0;

            function spawnVaultEffect() {
                if (prefersReducedMotion) return;
                const spark = document.createElement('span');
                spark.className = 'energy-spark';
                vaultLock.appendChild(spark);
                setTimeout(() => spark.remove(), 700);
                const ripple = document.createElement('span');
                ripple.className = 'lock-ripple';
                vaultLock.appendChild(ripple);
                setTimeout(() => ripple.remove(), 750);
            }

            function lightVaultStars() {
                const entered = Math.min(passInput.value.length, PASSWORD_LENGTH);
                const progress = entered / PASSWORD_LENGTH;
                const filled = Math.floor(progress * vaultStars.length);
                const moonFilled = Math.floor(progress * moonPhases.length);
                passForm.classList.toggle('typing', passInput.value.length > 0);
                vaultStars.forEach((star, index) => star.classList.toggle('lit', index < filled));
                moonPhases.forEach((moon, index) => moon.classList.toggle('lit', index < moonFilled));
                vaultLock.style.setProperty('--key-progress', (progress * 151) + 'px');
                threadHeartPaths.forEach((p, i) => {
                    p.style.strokeDashoffset = (threadHeartLengths[i] * (1 - progress)).toFixed(1);
                });
                candleFlames.forEach(f => f.style.setProperty('--lit', progress.toFixed(3)));
                passForm.style.setProperty('--unlock-pct', progress);
                if (moonFilled > prevMoonFilled) spawnVaultEffect();
                prevMoonFilled = moonFilled;
            }
            passInput.addEventListener('input', lightVaultStars);
            const initialGateViewportHeight = window.innerHeight;
            let keyboardCollapseTimer = null;

            function setPassKeyboardOpen(isOpen) {
                clearTimeout(keyboardCollapseTimer);
                if (isOpen) document.body.classList.add('pass-keyboard-open');
                else keyboardCollapseTimer = setTimeout(() => document.body.classList.remove('pass-keyboard-open'), 350);
            }

            function updatePassKeyboardState() {
                const viewport = window.visualViewport;
                const visibleHeight = viewport ? viewport.height : window.innerHeight;
                const keyboardVisible = document.activeElement === passInput && (window.innerHeight - visibleHeight > 120 ||
                    initialGateViewportHeight - visibleHeight > 120);
                setPassKeyboardOpen(Boolean(keyboardVisible));
            }
            passInput.addEventListener('focus', () => setTimeout(updatePassKeyboardState, 80));
            passInput.addEventListener('blur', () => setPassKeyboardOpen(false));
            if (window.visualViewport) window.visualViewport.addEventListener('resize', updatePassKeyboardState);

            function celebrateVaultUnlock() {
                for (let i = 0; i < 14; i++) {
                    const heart = document.createElement('span');
                    heart.textContent = i % 3 === 0 ? '✦' : '♥';
                    heart.style.setProperty('--x', (18 + Math.random() * 64) + '%');
                    heart.style.setProperty('--dx', ((Math.random() - .5) * 110) + 'px');
                    heart.style.setProperty('--s', (.85 + Math.random() * .8) + 'rem');
                    vaultCelebration.appendChild(heart);
                    setTimeout(() => heart.remove(), 900);
                }
            }

            const UNLOCK_SESSION_KEY = 'ourLittleUniverseUnlockedSession';

            function unlockSite({ instant } = {}) {
                sessionStorage.setItem(UNLOCK_SESSION_KEY, '1');
                siteContent.classList.remove('hidden');
                init();
                if (instant) {
                    passGate.classList.add('hidden', 'unlocking');
                    passForm.classList.add('unlocked');
                    return;
                }
                passForm.classList.add('unlocked');
                setTimeout(celebrateVaultUnlock, 520);
                setTimeout(() => passGate.classList.add('unlocking'), 720);
                setTimeout(() => {
                    passGate.classList.add('hidden');
                    requestAnimationFrame(() => {
                        window.scrollBy(0, 1);
                        requestAnimationFrame(() => window.scrollBy(0, -1));
                    });
                }, 1300);
            }

            /* Locking, whether from the lock icon or the secret long-press,
               is a hard reset back to the passcode gate — it clears the
               "unlocked this session" flag (so a refresh won't sneak back
               in) and hides the site content again. Refreshing the page on
               its own never locks it — only this, or actually closing the
               tab/browser (sessionStorage clears on its own then). */
            function lockSite() {
                if (passGate.classList.contains('hidden') === false) return;
                sessionStorage.removeItem(UNLOCK_SESSION_KEY);
                siteContent.classList.add('hidden');
                passForm.classList.remove('unlocked', 'shake');
                passGate.classList.remove('unlocking', 'hidden');
                passInput.value = '';
                passError.textContent = '';
                lightVaultStars();
                prevMoonFilled = 0;
                haptic([15, 40, 15, 40, 15]);
                setTimeout(() => passInput.focus(), 250);
            }

            /* Deferred to the end of this IIFE (not called from here
               directly) — init() and other functions it depends on need
               every const in this script to be defined first. */

            passForm.addEventListener('submit', async(e) => {
                e.preventDefault();
                const waitMs = gateFailState().until - Date.now();
                if (waitMs > 0) {
                    passError.textContent = `take a breath, love — try again in ${Math.ceil(waitMs / 1000)}s ♡`;
                    passInput.value = '';
                    return;
                }
                if (await passwordMatches(passInput.value)) {
                    gateClearFailures();
                    passError.textContent = '';
                    haptic([20, 50, 20]);
                    unlockSite();
                } else {
                    gateRecordFailure();
                    passError.textContent = 'almost, love — try our special word again ♡';
                    passForm.classList.remove('shake');
                    void passForm.offsetWidth;
                    passForm.classList.add('shake');
                    haptic([30, 50, 30, 50, 30]);
                    passInput.value = '';
                    lightVaultStars();
                    passInput.focus();
                }
            });

            const lockToggleBtn = document.getElementById('lockToggleBtn');
            if (lockToggleBtn) lockToggleBtn.addEventListener('click', lockSite);

            /* Secret shortcut: long-pressing "Surprise me" also locks the
               page. The long-press timer suppresses the button's normal
               click so it doesn't also jump to a random photo. */
            let surpriseLongPressTimer = null;
            let surpriseLongPressFired = false;
            surpriseBtn.addEventListener('pointerdown', () => {
                surpriseLongPressFired = false;
                surpriseLongPressTimer = setTimeout(() => {
                    surpriseLongPressFired = true;
                    lockSite();
                }, 650);
            });
            ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => surpriseBtn.addEventListener(ev, () => {
                clearTimeout(surpriseLongPressTimer);
            }));


            /* ─── Days together ─── */
            function renderDaysTogether() {
                if (!ANNIVERSARY_DATE || ANNIVERSARY_DATE === 'YYYY-MM-DD') {
                    daysTogetherEl.style.display = 'none';
                    return;
                }
                const start = new Date(ANNIVERSARY_DATE + 'T00:00:00');
                if (isNaN(start.getTime())) { daysTogetherEl.style.display = 'none'; return; }
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                const days = Math.max(0, Math.round((today - start) / 86400000));
                daysTogetherEl.textContent = `${days.toLocaleString()} days together ✨`;
            }

            /* ─── Burst effects ─── */
            function burstHearts(originEl) {
                const rect = originEl.getBoundingClientRect();
                const cx = rect.left + rect.width / 2;
                const cy = rect.top + rect.height / 2;
                haptic(10);
                heartBloom(cx, cy);
                for (let i = 0; i < 6; i++) {
                    const h = document.createElement('span');
                    h.className = 'burst-heart';
                    h.textContent = '♥';
                    h.style.left = cx + 'px';
                    h.style.top = cy + 'px';
                    h.style.setProperty('--dx', (Math.random() * 100 - 50) + 'px');
                    h.style.animationDelay = (Math.random() * 0.15) + 's';
                    document.body.appendChild(h);
                    setTimeout(() => h.remove(), 1100);
                }
            }

            function burstHeartsBig(originEl) {
                const rect = originEl.getBoundingClientRect();
                const cx = rect.left + rect.width / 2;
                const cy = rect.top + rect.height / 2;
                haptic(15);
                heartBloom(cx, cy);
                for (let i = 0; i < 14; i++) {
                    const h = document.createElement('span');
                    h.className = 'burst-heart-big';
                    h.textContent = '♥';
                    h.style.left = cx + 'px';
                    h.style.top = cy + 'px';
                    h.style.setProperty('--dx', (Math.random() * 160 - 80) + 'px');
                    h.style.animationDelay = (Math.random() * 0.25) + 's';
                    document.body.appendChild(h);
                    setTimeout(() => h.remove(), 1500);
                }
            }

            function burstConfetti(originEl) {
                const rect = originEl.getBoundingClientRect();
                const cx = rect.left + rect.width / 2;
                const cy = rect.top + rect.height / 2;
                haptic([20, 30, 20]);
                heartBloom(cx, cy);
                const colors = ['#ff6f91', '#ffc75f', '#82e0aa', '#7fd8ff', '#c39bff', '#ff9f68', '#ff5d8f'];
                for (let i = 0; i < 40; i++) {
                    const p = document.createElement('span');
                    p.className = 'confetti-piece';
                    const color = colors[i % colors.length];
                    p.style.background = color;
                    const w = 5 + Math.random() * 5;
                    p.style.width = w + 'px';
                    p.style.height = (w * .5 + 3) + 'px';
                    p.style.left = cx + 'px';
                    p.style.top = cy + 'px';
                    const angle = Math.random() * Math.PI * 2;
                    const dist = 60 + Math.random() * 140;
                    p.style.setProperty('--cx', (Math.cos(angle) * dist) + 'px');
                    p.style.setProperty('--cy', (Math.sin(angle) * dist + 60 + Math.random() * 60) + 'px');
                    p.style.setProperty('--crot', (Math.random() * 720 - 360) + 'deg');
                    p.style.animationDelay = (Math.random() * 0.2) + 's';
                    document.body.appendChild(p);
                    setTimeout(() => p.remove(), 1900);
                }
            }

            const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            const supportsHover = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

            /* Swipe left/right on any flip-card's back panel (polaroid,
               note, or doodle) to slide between the caption/reaction page
               and the reply page — same effect as tapping the arrow tabs,
               just via touch. Circular: swipe right on page 1 flips back
               to the front; swipe left on page 2 completes the loop back
               to the front too. Delegated once at the document level so
               it automatically covers every card without per-card wiring. */
            (function setupBackPanelSwipe() {
                const SWIPE_THRESHOLD = 42;
                let startX = 0,
                    startY = 0,
                    activePanel = null;
                document.addEventListener('touchstart', (e) => {
                    const panel = e.target.closest && e.target.closest('.back-panels');
                    if (!panel) { activePanel = null;
                        return; }
                    activePanel = panel;
                    startX = e.touches[0].clientX;
                    startY = e.touches[0].clientY;
                }, { passive: true });
                document.addEventListener('touchend', (e) => {
                    if (!activePanel) return;
                    const panel = activePanel;
                    activePanel = null;
                    const touch = e.changedTouches[0];
                    const dx = touch.clientX - startX;
                    const dy = touch.clientY - startY;
                    if (Math.abs(dx) < SWIPE_THRESHOLD || Math.abs(dx) < Math.abs(dy) * 1.2) return;
                    const onReplyPage = panel.classList.contains('showing-reply');
                    const goingForward = dx < 0;
                    if (goingForward && !onReplyPage) {
                        panel.classList.add('showing-reply');
                    } else if (!goingForward && onReplyPage) {
                        panel.classList.remove('showing-reply');
                    } else {
                        const root = panel.closest('.polaroid, .note-flip, .doodle-flip');
                        if (root) root.classList.remove('flipped');
                        panel.classList.remove('showing-reply');
                    }
                }, { passive: true });
            })();

            /* Swipe left/right on the FRONT of a card flips it to the
               back (and vice versa on the back), as an alternative to
               tapping. Ignores swipes that started on a button/link/input
               so it never steals a normal tap, and ignores swipes inside
               a back panel (setupBackPanelSwipe already owns those). */
            (function setupFrontFaceSwipeFlip() {
                const SWIPE_THRESHOLD = 48;
                let startX = 0,
                    startY = 0,
                    activeCard = null;
                document.addEventListener('touchstart', (e) => {
                    const card = e.target.closest && e.target.closest('.polaroid, .note-flip, .doodle-flip');
                    if (!card || e.target.closest('.back-panels, button, a, input, textarea, .mood-picker') || card
                        .querySelector('.locked-layer, .scratch-layer')) {
                        activeCard = null;
                        return;
                    }
                    activeCard = card;
                    startX = e.touches[0].clientX;
                    startY = e.touches[0].clientY;
                }, { passive: true });
                document.addEventListener('touchend', (e) => {
                    if (!activeCard) return;
                    const card = activeCard;
                    activeCard = null;
                    const touch = e.changedTouches[0];
                    const dx = touch.clientX - startX;
                    const dy = touch.clientY - startY;
                    if (Math.abs(dx) < SWIPE_THRESHOLD || Math.abs(dx) < Math.abs(dy) * 1.2) return;
                    card.classList.toggle('flipped');
                    if (!card.classList.contains('flipped')) {
                        const panel = card.querySelector('.back-panels');
                        if (panel) panel.classList.remove('showing-reply');
                    }
                }, { passive: true });
            })();

            if (supportsHover && !prefersReducedMotion) {
                let lastTrailAt = 0;
                document.addEventListener('mousemove', (e) => {
                    // Bubbles gets its own trail — small rising bubbles
                    // instead of hearts, matching the theme.
                    if (seasonalLayer.classList.contains('bubbles')) {
                        const now = Date.now();
                        if (now - lastTrailAt < 130) return;
                        lastTrailAt = now;
                        const size = 8 + Math.random() * 14;
                        const b = document.createElement('span');
                        b.className = 'bubble-sprite';
                        b.style.position = 'fixed';
                        b.style.width = size + 'px';
                        b.style.height = size + 'px';
                        b.style.left = (e.clientX - size / 2) + 'px';
                        b.style.top = (e.clientY - size / 2) + 'px';
                        b.style.bottom = 'auto';
                        b.style.animation = 'bubbleTrailRise 1.3s ease-out forwards';
                        document.body.appendChild(b);
                        setTimeout(() => b.remove(), 1300);
                        return;
                    }
                    // Only the default heart/flower trail when no theme
                    // is selected — themes with their own cursor trail
                    // (aura, fireworks, rain's ripples, etc.) handle
                    // this themselves, so both were showing together
                    // before this check existed.
                    if (seasonalLayer.classList.length > 1) return;
                    const now = Date.now();
                    if (now - lastTrailAt < 90) return;
                    lastTrailAt = now;
                    const h = document.createElement('span');
                    h.className = 'cursor-trail-heart';
                    h.textContent = Math.random() > 0.5 ? '♥' : '✿';
                    h.style.left = e.clientX + 'px';
                    h.style.top = e.clientY + 'px';
                    document.body.appendChild(h);
                    setTimeout(() => h.remove(), 900);
                });
            }

            function miniClickBurst(x, y) {
                if (prefersReducedMotion) return;
                const count = 2 + Math.floor(Math.random() * 2);
                for (let i = 0; i < count; i++) {
                    const h = document.createElement('span');
                    h.className = 'click-heart';
                    h.textContent = '♥';
                    h.style.left = x + 'px';
                    h.style.top = y + 'px';
                    h.style.setProperty('--cdx', (Math.random() * 40 - 20) + 'px');
                    h.style.animationDelay = (i * 0.05) + 's';
                    document.body.appendChild(h);
                    setTimeout(() => h.remove(), 700);
                }
            }
            document.addEventListener('click', (e) => {
                const target = e.target.closest('button, .polaroid, .note-flip');
                if (!target) return;
                miniClickBurst(e.clientX, e.clientY);
            }, true);

            function playPinChime() {
                try {
                    if (!audioCtx) audioCtx = new(window.AudioContext || window.webkitAudioContext)();
                    if (audioCtx.state === 'suspended') audioCtx.resume();
                    const now = audioCtx.currentTime;
                    const notes = [880, 1318.5];
                    notes.forEach((freq, i) => {
                        const osc = audioCtx.createOscillator();
                        osc.type = 'sine';
                        osc.frequency.value = freq;
                        const g = audioCtx.createGain();
                        g.gain.value = 0;
                        osc.connect(g);
                        g.connect(audioCtx.destination);
                        const start = now + i * 0.12;
                        g.gain.linearRampToValueAtTime(0.09, start + 0.03);
                        g.gain.exponentialRampToValueAtTime(0.0001, start + 0.5);
                        osc.start(start);
                        osc.stop(start + 0.55);
                    });
                } catch (err) { console.error('Could not play pin chime:', err); }
            }

            let glassNoiseBuffer = null;

            function getGlassNoiseBuffer() {
                if (glassNoiseBuffer) return glassNoiseBuffer;
                const bufferSize = audioCtx.sampleRate * 0.25;
                const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
                const data = buffer.getChannelData(0);
                for (let i = 0; i < bufferSize; i++) { data[i] = Math.random() * 2 - 1; }
                glassNoiseBuffer = buffer;
                return buffer;
            }

            function playGlassTapSound(intensity) {
                try {
                    if (!audioCtx) audioCtx = new(window.AudioContext || window.webkitAudioContext)();
                    if (audioCtx.state === 'suspended') audioCtx.resume();
                    const now = audioCtx.currentTime;
                    const noise = audioCtx.createBufferSource();
                    noise.buffer = getGlassNoiseBuffer();
                    const bp = audioCtx.createBiquadFilter();
                    bp.type = 'bandpass';
                    bp.frequency.value = 2600 + Math.random() * 1800;
                    bp.Q.value = 1.1;
                    const ng = audioCtx.createGain();
                    ng.gain.value = 0;
                    noise.connect(bp);
                    bp.connect(ng);
                    ng.connect(audioCtx.destination);
                    ng.gain.linearRampToValueAtTime(0.16 * Math.min(1.4, intensity), now + 0.005);
                    ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
                    noise.start(now);
                    noise.stop(now + 0.13);
                    [1600 + Math.random() * 900, 2500 + Math.random() * 1200].forEach((freq, i) => {
                        const osc = audioCtx.createOscillator();
                        osc.type = 'triangle';
                        osc.frequency.value = freq;
                        const g = audioCtx.createGain();
                        g.gain.value = 0;
                        osc.connect(g);
                        g.connect(audioCtx.destination);
                        const start = now + i * 0.012;
                        g.gain.linearRampToValueAtTime(0.05, start + 0.004);
                        g.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
                        osc.start(start);
                        osc.stop(start + 0.2);
                    });
                } catch (err) { console.error('Could not play glass tap sound:', err); }
            }

            let photos = [];

            async function loadPhotos() {
                if (!supabase) { render(); return; }
                try {
                    const { data, error } = await supabase.from(TABLE).select('*').order('created_at', { ascending: true });
                    if (error) throw error;
                    const partial = []; let resolvedCount = 0, earlyPainted = false;
                    const results = await mapWithConcurrency(data, 8, async (row, rowIdx) => {
                        const out = await (async () => {
                        try {
                            // Image bytes: try to decrypt; fall back to the
                            // raw public URL if that fails — this row may
                            // simply not have been migrated to encryption
                            // yet, not an actual error. Cached by path so a
                            // reload (e.g. after the tab was backgrounded)
                            // doesn't redo this work for a photo that's
                            // already been resolved once this session.
                            let src = row.image_url;
                            if (row.image_path && supabase) {
                                const resolved = await resolveCachedMediaUrl(row.image_path, async () => {
                                    try {
                                        const { data: signed } = await supabase.storage.from(BUCKET)
                                            .createSignedUrl(row.image_path, SIGNED_URL_TTL);
                                        if (!signed || !signed.signedUrl) return null;
                                        let out = signed.signedUrl;
                                        if (typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey()) {
                                            try {
                                                out = await window.decryptToObjectUrl(out, window.mimeFromPath(
                                                    row.image_path, false));
                                            } catch (imgErr) { /* not (yet) encrypted — leave the signed URL as-is */ }
                                        }
                                        return out;
                                    } catch (signErr) { return null; /* fall back to the legacy image_url below */ }
                                });
                                if (resolved) src = resolved;
                            }
                            return {
                                id: row.id,
                                src,
                                caption: await window.resolveDecryptedText(row.caption),
                                date: row.date_label,
                                created_at: row.created_at,
                                path: row.image_path,
                                favorite: !!row.is_favorite,
                                mood: await window.resolveDecryptedText(row.mood),
                                moodAudioUrl: row.mood_audio_url || null,
                                moodAudioPath: row.mood_audio_path || null,
                                surprise: !!row.is_surprise,
                                revealed: row.is_revealed === undefined ? true : !!row.is_revealed,
                                hintText: await window.resolveDecryptedText(row.surprise_hint) || '',
                                unlockDate: row.unlock_date || null,
                                voiceUrl: row.voice_url || null,
                                voicePath: row.voice_path || null,
                                reply: await window.resolveDecryptedText(row.reply) || '',
                                replyAudioUrl: row.reply_audio_url || null,
                                replyAudioPath: row.reply_audio_path || null,
                                author: row.author || 1,
                                seen_by_j: row.seen_by_j,
                                seen_by_m: row.seen_by_m
                            };
                        } catch (rowErr) {
                            // One bad row shouldn't take the whole wall down.
                            console.error('Could not decrypt/render a memory row', row && row.id, rowErr);
                            return null;
                        }
                        })();
                        // Show the first screenful as soon as it is ready instead of waiting for every photo.
                        partial[rowIdx] = out; resolvedCount++;
                        if (!earlyPainted && resolvedCount >= 10 && data.length > 14 && sortMode === 'oldest') {
                            earlyPainted = true;
                            try { photos = partial.filter(Boolean); if (!otdDone) { otdDone = true; maybeShowOnThisDay(); } render(); } catch (e) { console.error('early paint skipped', e); }
                        }
                        return out;
                    });
                    photos = results.filter(Boolean);
                } catch (err) {
                    console.error('Could not load memories from the cloud:', err);
                    showToast('Could not load your memories — check your connection.', { type: 'error' });
                    photos = [];
                }
                if (!otdDone) { otdDone = true; maybeShowOnThisDay(); }
                render();
            }

            // One-time migration for anything uploaded before encryption
            // existed — called only from the site-wide vault's very first
            // setup (see the registration flow near the top of this
            // script), never on a plain page load. One bad row can't
            // stop the rest, same philosophy as loadPhotos()'s own
            // per-row try/catch above.
            async function migrateMemoriesToEncrypted(onProgress) {
                if (!supabase) return;
                const { data: rows, error } = await supabase.from(TABLE).select('*');
                if (error) { console.error('Could not load memories to encrypt', error); return; }
                const list = rows || [];
                for (let i = 0; i < list.length; i++) {
                    const row = list[i];
                    if (onProgress) onProgress(i + 1, list.length);
                    try {
                        await migrateOneMemoryRow(row);
                    } catch (err) {
                        console.error('Could not encrypt memory row', row.id, err);
                    }
                }
            }
            async function migrateOneMemoryRow(row) {
                async function encryptStoredFile(bucket, path) {
                    if (!path) return;
                    const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(path);
                    const res = await fetch(urlData.publicUrl);
                    const plainBytes = new Uint8Array(await res.arrayBuffer());
                    const encBytes = await window.vaultEncryptBytes(plainBytes);
                    const { error: upErr } = await supabase.storage.from(bucket).update(path, new Blob([encBytes], {
                        type: 'application/octet-stream' }), { contentType: 'application/octet-stream' });
                    if (upErr) throw upErr;
                }
                await encryptStoredFile(BUCKET, row.image_path);
                await encryptStoredFile(VOICE_BUCKET, row.voice_path);
                await encryptStoredFile(VOICE_BUCKET, row.reply_audio_path);
                await encryptStoredFile(VOICE_BUCKET, row.mood_audio_path);

                const updates = {};
                if (row.caption) updates.caption = await window.vaultEncryptText(row.caption);
                if (row.surprise_hint) updates.surprise_hint = await window.vaultEncryptText(row.surprise_hint);
                if (row.reply) updates.reply = await window.vaultEncryptText(row.reply);
                if (row.mood) updates.mood = await window.vaultEncryptText(row.mood);
                if (Object.keys(updates).length) {
                    const { error: updErr } = await supabase.from(TABLE).update(updates).eq('id', row.id);
                    if (updErr) throw updErr;
                }
            }
            window.migrateMemoriesToEncrypted = migrateMemoriesToEncrypted;

            async function uploadAndSave(file, isSurprise, customCaption, hintText, unlockDate) {
                const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
                const path = `${crypto.randomUUID()}.${ext}`;
                const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                let uploadBlob = file, uploadContentType = file.type || 'image/jpeg';
                if (vaultReady) {
                    const plainBytes = new Uint8Array(await file.arrayBuffer());
                    const encBytes = await window.vaultEncryptBytes(plainBytes);
                    uploadBlob = new Blob([encBytes], { type: 'application/octet-stream' });
                    uploadContentType = 'application/octet-stream';
                }
                const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, uploadBlob, {
                    cacheControl: '3600', upsert: false, contentType: uploadContentType });
                if (uploadError) throw uploadError;
                const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(path);
                const defaultCaption = isSurprise ? 'Surpriseeee !!!' : 'a moment worth keeping ✨';
                const plainCaption = (customCaption && customCaption.trim()) ? customCaption.trim() : defaultCaption;
                const plainHint = (hintText && hintText.trim()) ? hintText.trim() : null;
                const record = {
                    image_path: path,
                    image_url: urlData.publicUrl,
                    caption: vaultReady ? await window.vaultEncryptText(plainCaption) : plainCaption,
                    date_label: formatToday(),
                    is_favorite: false,
                    is_surprise: !!isSurprise,
                    is_revealed: !isSurprise,
                    surprise_hint: vaultReady ? await window.vaultEncryptText(plainHint) : plainHint,
                    unlock_date: unlockDate || null,
                    author: myAuthorNum(),
                    seen_by_j: myLetter() === 'J',
                    seen_by_m: myLetter() === 'M'
                };
                const { data: inserted, error: insertError } = await supabase.from(TABLE).insert(record).select().single();
                if (insertError) throw insertError;
                return {
                    id: inserted.id,
                    // We already have the plaintext bytes right here — no
                    // need to fetch the file back and decrypt what this
                    // same function just encrypted a moment ago.
                    src: URL.createObjectURL(file),
                    caption: plainCaption,
                    date: inserted.date_label,
                    created_at: inserted.created_at,
                    path: inserted.image_path,
                    favorite: !!inserted.is_favorite,
                    mood: inserted.mood || null,
                    moodAudioUrl: inserted.mood_audio_url || null,
                    moodAudioPath: inserted.mood_audio_path || null,
                    surprise: !!inserted.is_surprise,
                    revealed: !!inserted.is_revealed,
                    hintText: plainHint || '',
                    unlockDate: inserted.unlock_date || null,
                    voiceUrl: inserted.voice_url || null,
                    voicePath: inserted.voice_path || null,
                    reply: inserted.reply || '',
                    replyAudioUrl: inserted.reply_audio_url || null,
                    replyAudioPath: inserted.reply_audio_path || null
                };
            }

            async function saveCaption(photo) {
                if (!supabase) return;
                const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                const value = vaultReady ? await window.vaultEncryptText(photo.caption) : photo.caption;
                const { error } = await supabase.from(TABLE).update({ caption: value }).eq('id', photo.id);
                if (error) { console.error('Could not save this note:', error);
                    showToast('Could not save that note.', { type: 'error' }); }
            }

            async function savePhotoCaptionVoice(photo, voice) {
                if (!supabase) return;
                const oldPath = photo.voicePath;
                photo.voiceUrl = voice ? voice.url : null;
                photo.voicePath = voice ? voice.path : null;
                const { error } = await supabase.from(TABLE).update({ voice_url: photo.voiceUrl, voice_path: photo
                        .voicePath })
                    .eq('id', photo.id);
                if (error) { console.error('Could not save voice caption:', error);
                    showToast('Could not save that voice note.', { type: 'error' }); return; }
                if (oldPath && oldPath !== photo.voicePath) supabase.storage.from(VOICE_BUCKET).remove([oldPath])
                    .catch(() => {});
            }

            async function savePhotoReply(photo) {
                if (!supabase) return;
                const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                const value = vaultReady ? await window.vaultEncryptText(photo.reply) : photo.reply;
                const { error } = await supabase.from(TABLE).update({ reply: value }).eq('id', photo.id);
                if (error) { console.error('Could not save reply:', error);
                    showToast('Could not save that reply.', { type: 'error' }); }
            }

            async function savePhotoReplyVoice(photo, voice) {
                if (!supabase) return;
                const oldPath = photo.replyAudioPath;
                photo.replyAudioUrl = voice ? voice.url : null;
                photo.replyAudioPath = voice ? voice.path : null;
                const { error } = await supabase.from(TABLE).update({ reply_audio_url: photo.replyAudioUrl,
                        reply_audio_path: photo.replyAudioPath })
                    .eq('id', photo.id);
                if (error) { console.error('Could not save voice reply:', error);
                    showToast('Could not save that voice reply.', { type: 'error' }); return; }
                if (oldPath && oldPath !== photo.replyAudioPath) supabase.storage.from(VOICE_BUCKET).remove([oldPath])
                    .catch(() => {});
            }

            async function saveFavorite(photo) {
                if (!supabase) return;
                const { error } = await supabase.from(TABLE).update({ is_favorite: photo.favorite }).eq('id', photo.id);
                if (error) { console.error('Could not save favorite:', error);
                    showToast('Could not save that favorite.', { type: 'error' }); }
            }

            async function savePhotoMood(photo) {
                if (!supabase) return;
                const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                const value = vaultReady ? await window.vaultEncryptText(photo.mood) : photo.mood;
                const { error } = await supabase.from(TABLE).update({ mood: value }).eq('id', photo.id);
                if (error) { console.error('Could not save mood:', error);
                    showToast('Could not save that mood tag.', { type: 'error' }); }
            }

            async function savePhotoMoodAudio(photo, voice) {
                if (!supabase) return;
                const oldPath = photo.moodAudioPath;
                photo.moodAudioUrl = voice ? voice.url : null;
                photo.moodAudioPath = voice ? voice.path : null;
                const { error } = await supabase.from(TABLE).update({ mood_audio_url: photo.moodAudioUrl,
                        mood_audio_path: photo.moodAudioPath })
                    .eq('id', photo.id);
                if (error) { console.error('Could not save voice sticker:', error);
                    showToast('Could not save that voice sticker.', { type: 'error' }); return; }
                if (oldPath && oldPath !== photo.moodAudioPath) supabase.storage.from(VOICE_BUCKET).remove([oldPath])
                    .catch(() => {});
            }

            async function saveSurpriseRevealed(photo) {
                if (!supabase) return;
                const { error } = await supabase.from(TABLE).update({ is_revealed: true }).eq('id', photo.id);
                if (error) { console.error('Could not save reveal state:', error);
                    showToast('Could not save that it was revealed.', { type: 'error' }); }
            }

            function initScratchCard(wrap, photo) {
                const canvas = wrap.querySelector('.scratch-layer');
                const hint = wrap.querySelector('.scratch-hint');
                const frame = wrap.querySelector('.photo-frame');
                if (!canvas || !frame) return;

                function setupCanvas() {
                    const w = frame.clientWidth;
                    const h = frame.clientHeight;
                    if (!w || !h) return;
                    canvas.width = w;
                    canvas.height = h;
                    const ctx = canvas.getContext('2d');
                    const grad = ctx.createLinearGradient(0, 0, w, h);
                    grad.addColorStop(0, '#D4A574');
                    grad.addColorStop(0.55, '#D98A93');
                    grad.addColorStop(1, '#A8B89C');
                    ctx.fillStyle = grad;
                    ctx.fillRect(0, 0, w, h);
                    ctx.fillStyle = 'rgba(255,255,255,0.35)';
                    for (let i = 0; i < 18; i++) {
                        ctx.beginPath();
                        ctx.arc(Math.random() * w, Math.random() * h, Math.random() * 2 + 0.5, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
                setupCanvas();
                let resizeTimer = null;
                window.addEventListener('resize', () => {
                    if (photo.revealed) return;
                    clearTimeout(resizeTimer);
                    resizeTimer = setTimeout(setupCanvas, 200);
                });
                let scratching = false;
                let lastPoint = null;

                function scratchAt(clientX, clientY, pointerType) {
                    const rect = canvas.getBoundingClientRect();
                    const x = clientX - rect.left;
                    const y = clientY - rect.top;
                    const ctx = canvas.getContext('2d');
                    ctx.globalCompositeOperation = 'destination-out';
                    ctx.lineJoin = 'round';
                    ctx.lineCap = 'round';
                    ctx.lineWidth = pointerType === 'touch' ? 42 : 29;
                    ctx.beginPath();
                    if (lastPoint) { ctx.moveTo(lastPoint.x, lastPoint.y);
                        ctx.lineTo(x, y); } else { ctx.moveTo(x, y);
                        ctx.lineTo(x + 0.1, y + 0.1); }
                    ctx.stroke();
                    lastPoint = { x, y };
                }

                function checkProgress() {
                    try {
                        const ctx = canvas.getContext('2d');
                        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
                        const sampleStep = 6;
                        let transparent = 0,
                            total = 0;
                        for (let i = 3; i < data.length; i += 4 * sampleStep) { total++; if (data[i] < 80) transparent++; }
                        if (total > 0 && (transparent / total) >= 0.55) revealSurprise();
                    } catch (err) { console.error('Could not read scratch progress:', err); }
                }

                function revealSurprise() {
                    if (photo.revealed) return;
                    photo.revealed = true;
                    const captionPreview = wrap.querySelector('.cap-preview');
                    if (captionPreview) {
                        captionPreview.classList.add('is-changing');
                        setTimeout(() => {
                            captionPreview.textContent = photo.caption || 'a moment worth keeping ✨';
                            captionPreview.classList.remove('is-changing');
                        }, 220);
                    }
                    canvas.style.opacity = '0';
                    if (hint) hint.style.opacity = '0';
                    setTimeout(() => { canvas.remove();
                        if (hint) hint.remove(); }, 500);
                    burstHeartsBig(frame);
                    haptic([30, 60, 30, 60, 30]);
                    playPinChime();
                    saveSurpriseRevealed(photo);
                }
                canvas.addEventListener('pointerdown', (e) => {
                    scratching = true;
                    lastPoint = null;
                    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
                    e.preventDefault();
                    scratchAt(e.clientX, e.clientY, e.pointerType);
                    if (hint) hint.style.opacity = '0';
                });
                canvas.addEventListener('pointermove', (e) => {
                    if (!scratching) return;
                    e.preventDefault();
                    scratchAt(e.clientX, e.clientY, e.pointerType);
                }, { passive: false });
                const stopScratch = () => {
                    if (!scratching) return;
                    scratching = false;
                    lastPoint = null;
                    checkProgress();
                };
                canvas.addEventListener('pointerup', stopScratch);
                canvas.addEventListener('pointercancel', stopScratch);
                canvas.addEventListener('click', (e) => e.stopPropagation());
            }

            async function removePhoto(photo) {
                if (!supabase) return;
                try {
                    await supabase.storage.from(BUCKET).remove([photo.path]);
                    if (photo.voicePath) await supabase.storage.from(VOICE_BUCKET).remove([photo.voicePath]);
                    if (photo.replyAudioPath) await supabase.storage.from(VOICE_BUCKET).remove([photo
                        .replyAudioPath
                    ]);
                    await supabase.from(TABLE).delete().eq('id', photo.id);
                } catch (err) {
                    console.error('Could not remove this memory:', err);
                    showToast('Could not fully remove that memory — it may reappear.', { type: 'error' });
                }
            }

            /* ─── Love notes ─── */
            const NOTES_TABLE = 'love_notes';
            const VOICE_BUCKET = 'voice-notes';
            const NOTE_REACTIONS = ['😂', '💕', '😙', '😢'];
            let notesLoaded = false;
            let allNotes = [];
            let notesSearchQuery = '';
            let notesSortMode = 'newest';
            let notesShowFavoritesOnly = false;
            let notesSkeletonShown = false;

            const AUTHOR_KEY = 'ourLittleUniverseNoteAuthor';
            let currentNoteAuthor = localStorage.getItem(AUTHOR_KEY) === '2' ? '2' : '1';

            function authorLabel(key) { return key === '2' ? NOTE_AUTHOR_2 : NOTE_AUTHOR_1; }

            function setNoteAuthor(key) {
                currentNoteAuthor = key;
                localStorage.setItem(AUTHOR_KEY, key);
                noteAuthorToggle.setAttribute('data-author', key);
                noteAuthorToggle.setAttribute('aria-label', `Currently posting as ${authorLabel(key)} — tap to switch`);
            }
            toggleLetter1.textContent = NOTE_AUTHOR_1_LETTER;
            toggleLetter2.textContent = NOTE_AUTHOR_2_LETTER;
            setNoteAuthor(currentNoteAuthor);
            noteAuthorToggle.addEventListener('click', () => setNoteAuthor(currentNoteAuthor === '1' ? '2' : '1'));

            async function loadNotes() {
                if (!supabase) return;
                try {
                    const { data, error } = await supabase.from(NOTES_TABLE).select('*').order('created_at', { ascending: false });
                    if (error) throw error;
                    const rows = data || [];
                    allNotes = [];
                    for (const row of rows) {
                        try {
                            row.message = await window.resolveDecryptedText(row.message);
                            row.reply = await window.resolveDecryptedText(row.reply);
                            row.reaction = await window.resolveDecryptedText(row.reaction);
                            allNotes.push({ ...row, favorite: !!row.is_favorite });
                        } catch (rowErr) {
                            console.error('Could not decrypt/render a note row', row && row.id, rowErr);
                        }
                    }
                    notesSkeletonShown = false;
                    renderNotesFiltered();
                } catch (err) {
                    console.error('Could not load love notes:', err);
                    showToast('Could not load love notes.', { type: 'error' });
                }
            }

            // One-time migration for notes created before encryption
            // existed — same pattern as memories/doodles.
            async function migrateNotesToEncrypted(onProgress) {
                if (!supabase) return;
                const { data: rows, error } = await supabase.from(NOTES_TABLE).select('*');
                if (error) { console.error('Could not load notes to encrypt', error); return; }
                const list = rows || [];
                for (let i = 0; i < list.length; i++) {
                    const row = list[i];
                    if (onProgress) onProgress(i + 1, list.length);
                    try {
                        await migrateOneNoteRow(row);
                    } catch (err) {
                        console.error('Could not encrypt note row', row.id, err);
                    }
                }
            }
            async function migrateOneNoteRow(row) {
                async function encryptStoredFile(bucket, path) {
                    if (!path) return;
                    const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(path);
                    const res = await fetch(urlData.publicUrl);
                    const plainBytes = new Uint8Array(await res.arrayBuffer());
                    const encBytes = await window.vaultEncryptBytes(plainBytes);
                    const { error: upErr } = await supabase.storage.from(bucket).update(path, new Blob([encBytes], {
                        type: 'application/octet-stream' }), { contentType: 'application/octet-stream' });
                    if (upErr) throw upErr;
                }
                await encryptStoredFile(VOICE_BUCKET, row.audio_path);
                await encryptStoredFile(VOICE_BUCKET, row.reply_audio_path);
                await encryptStoredFile(VOICE_BUCKET, row.reaction_audio_path);

                const updates = {};
                if (row.message) updates.message = await window.vaultEncryptText(row.message);
                if (row.reply) updates.reply = await window.vaultEncryptText(row.reply);
                if (row.reaction) updates.reaction = await window.vaultEncryptText(row.reaction);
                if (Object.keys(updates).length) {
                    const { error: updErr } = await supabase.from(NOTES_TABLE).update(updates).eq('id', row.id);
                    if (updErr) throw updErr;
                }
            }
            window.migrateNotesToEncrypted = migrateNotesToEncrypted;

            function renderNotesFiltered() {
                let items = notesShowFavoritesOnly ? allNotes.filter(n => n.favorite) : allNotes.slice();
                if (notesSearchQuery.trim()) {
                    const q = notesSearchQuery.trim().toLowerCase();
                    items = items.filter(n => (n.message || '').toLowerCase().includes(q) || (n.reply || '').toLowerCase()
                        .includes(q));
                }
                if (notesSortMode === 'oldest') items = items.slice().reverse();
                else if (notesSortMode === 'shuffle') {
                    items = items.slice();
                    for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));
                        [items[i], items[j]] = [items[j], items[i]]; }
                }
                renderNotes(items);
            }

            async function saveNoteFavorite(note) {
                if (!supabase) return;
                const { error } = await supabase.from(NOTES_TABLE).update({ is_favorite: note.favorite }).eq('id', note.id);
                if (error) { console.error('Could not save note favorite:', error);
                    showToast('Could not save that favorite.', { type: 'error' }); }
            }

            async function saveNoteReply(note) {
                if (!supabase) return;
                const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                const value = vaultReady ? await window.vaultEncryptText(note.reply) : note.reply;
                const { error } = await supabase.from(NOTES_TABLE).update({ reply: value }).eq('id', note.id);
                if (error) { console.error('Could not save reply:', error);
                    showToast('Could not save that reply.', { type: 'error' }); }
            }

            async function saveNoteReaction(note) {
                if (!supabase) return;
                const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                const value = vaultReady ? await window.vaultEncryptText(note.reaction) : note.reaction;
                const { error } = await supabase.from(NOTES_TABLE).update({ reaction: value }).eq('id', note.id);
                if (error) { console.error('Could not save reaction:', error);
                    showToast('Could not save that reaction.', { type: 'error' }); }
            }

            async function saveNoteReactionAudio(note, voice) {
                if (!supabase) return;
                const oldPath = note.reaction_audio_path;
                note.reaction_audio_url = voice ? voice.url : null;
                note.reaction_audio_path = voice ? voice.path : null;
                const { error } = await supabase.from(NOTES_TABLE).update({ reaction_audio_url: note
                        .reaction_audio_url, reaction_audio_path: note.reaction_audio_path })
                    .eq('id', note.id);
                if (error) { console.error('Could not save voice sticker:', error);
                    showToast('Could not save that voice sticker.', { type: 'error' }); return; }
                if (oldPath && oldPath !== note.reaction_audio_path) supabase.storage.from(VOICE_BUCKET).remove([
                    oldPath]).catch(() => {});
            }

            function renderNotes(notes) {
                notesGrid.innerHTML = '';
                if (!notes.length && !notesSkeletonShown && allNotes.length === 0) {
                    notesSkeletonShown = true;
                    for (let i = 0; i < 3; i++) {
                        const skel = document.createElement('div');
                        skel.className = 'note-wrap';
                        skel.innerHTML =
                            `<div class="skeleton skeleton-note"></div><div class="skeleton-text" style="width:80%;margin:8px auto 0;"></div>`;
                        notesGrid.appendChild(skel);
                    }
                    return;
                }
                if (!notes.length) {
                    const empty = document.createElement('p');
                    empty.className = 'empty-note';
                    empty.style.display = 'block';
                    empty.textContent = notesSearchQuery.trim() ? 'no notes match that search' :
                        'no notes yet — leave the first one above';
                    notesGrid.appendChild(empty);
                    return;
                }
                notes.forEach(note => {
                    const wrap = document.createElement('div');
                    wrap.className = 'note-wrap';
                    wrap.dataset.id = note.id;
                    wrap.style.setProperty('--nt', (Math.random() * 6 - 3).toFixed(1) + 'deg');
                    const dateLabel = note.created_at ? new Date(note.created_at).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric'
                    }) : '';
                    const effectiveAuthor = note.author || '1';
                    wrap.innerHTML = `
                <div class="note-flip" tabindex="0" role="button" aria-label="Flip note to reply">
                  <div class="note-face note-front">
                    <button class="note-fav" type="button" aria-label="Toggle favorite">${note.favorite ? '♥' : '♡'}</button>
                    <button class="note-remove" type="button" aria-label="Remove note">✕</button>
                    <div class="note-message">${escapeHtml(note.message)}</div>
                    ${note.audio_url ? `<div class="note-voice"></div>` : ''}
                    ${note.reaction ? `<span class="note-reaction-badge">${escapeHtml(note.reaction)}</span>` : ''}
                    <span class="note-author-badge author-${effectiveAuthor}${hasSignature(effectiveAuthor) ? ' has-sig' : ''}" title="${escapeHtml(authorLabel(effectiveAuthor))}" aria-label="${escapeHtml(authorLabel(effectiveAuthor))}">${sigAvatarHTML(effectiveAuthor, 27) || (effectiveAuthor === '2' ? NOTE_AUTHOR_2_LETTER : NOTE_AUTHOR_1_LETTER)}</span>
                    <div class="note-footer-row">
                      ${note.reply_audio_url ? `<button type="button" class="caption-voice-play note-reply-voice-play" aria-label="Play voice reply" data-src="${escapeHtml(note.reply_audio_url)}" data-path="${escapeHtml(note.reply_audio_path || '')}">${CAPTION_PLAY_ICON}</button>` : ''}
                      <span class="note-date">${dateLabel}</span>
                    </div>
                  </div>
                  <div class="note-face note-back">
                    <div class="back-panels">
                      <div class="back-panels-track">
                        <div class="back-panel back-panel-main">
                          <textarea class="note-reply-input" maxlength="200" placeholder="Write a reply...">${escapeHtml(note.reply || '')}</textarea>
                          <div class="note-reaction-picker">
                            ${NOTE_REACTIONS.map(r => `<button type="button" data-reaction="${r}" class="${note.reaction === r ? 'active' : ''}" aria-label="React ${r}">${r}</button>`).join('')}
                            ${customEmojiPickerHtml(note.reaction, NOTE_REACTIONS)}
                          </div>
                          <button class="note-flip-back-btn" type="button">‹ back</button>
                          <button type="button" class="tab-arrow-btn tab-arrow-next" aria-label="Record a voice reply">${RIGHT_ARROW_SVG}</button>
                        </div>
                        <div class="back-panel back-panel-reply">
                          <button type="button" class="tab-arrow-btn tab-arrow-prev" aria-label="Back">${LEFT_ARROW_SVG}</button>
                          <div class="voice-reply-solo">
                            <button type="button" class="mini-mic-btn note-reply-mic" aria-label="Record a voice reply"></button>
                            <span class="voice-reply-hint">Add a voice reply</span>
                          </div>
                          <div class="voice-attachment note-reply-voice${note.reply_audio_url ? '' : ' hidden'}"></div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              `;
                    const flipEl = wrap.querySelector('.note-flip');
                    const favBtn = wrap.querySelector('.note-fav');
                    const removeBtn = wrap.querySelector('.note-remove');
                    wireNewItemCloud(wrap.querySelector('.note-front'), note, {
                        seenField: `seen_by_${myFieldSuffix()}`,
                        scope: 'notes',
                        onMarkSeen: () => {
                            const col = `seen_by_${myFieldSuffix()}`;
                            note[col] = true;
                            if (supabase) supabase.from(NOTES_TABLE).update({ [col]: true }).eq('id', note.id).then(
                                () => {});
                        }
                    });
                    const audioEl = wrap.querySelector('.note-voice');
                    if (audioEl && note.audio_url) {
                        const player = buildVoicePlayer(note.audio_url, 'caption', note.audio_path);
                        audioEl.appendChild(player);
                    }
                    const backPanels = wrap.querySelector('.back-panels');
                    const replyTabBtn = wrap.querySelector('.tab-arrow-next');
                    const backTabBtn = wrap.querySelector('.tab-arrow-prev');
                    const replyInput = wrap.querySelector('.note-reply-input');
                    const replyMicBtn = wrap.querySelector('.note-reply-mic');
                    const replyVoiceBox = wrap.querySelector('.note-reply-voice');
                    const reactionBtns = wrap.querySelectorAll('.note-reaction-picker button[data-reaction]');
                    const flipBackBtn = wrap.querySelector('.note-flip-back-btn');
                    const initialNoteReactionBadge = wrap.querySelector('.note-reaction-badge');
                    if (initialNoteReactionBadge) {
                        wireReactionVoiceSticker(initialNoteReactionBadge, {
                            getUrl: () => note.reaction_audio_url,
                            getPath: () => note.reaction_audio_path,
                            onSaved: (voice) => saveNoteReactionAudio(note, voice)
                        });
                    }

                    wireTapButton(replyTabBtn, () => backPanels.classList.add('showing-reply'));
                    wireTapButton(backTabBtn, () => backPanels.classList.remove('showing-reply'));

                    function ensureNoteReplyVoiceButton(voiceUrl, voicePath) {
                        ensureTaggedVoiceButton(wrap, { url: voiceUrl, path: voicePath, selector: '.note-reply-voice-play',
                            container: '.note-footer-row', ariaLabel: 'Play voice reply', insertFirst: true });
                    }
                    wireCaptionPlayButton(wrap.querySelector('.note-reply-voice-play'));
                    function renderNoteReplyVoice(voice) {
                        renderVoiceAttachment(replyVoiceBox, voice, (v) => {
                            removeVoiceWithUndo(replyVoiceBox, v, {
                                label: 'Voice reply removed.',
                                onConfirmRemove: async() => {
                                    note.reply_audio_url = null;
                                    note.reply_audio_path = null;
                                    await supabase.from(NOTES_TABLE).update({ reply_audio_url: null,
                                        reply_audio_path: null }).eq('id', note.id);
                                    ensureNoteReplyVoiceButton(null, null);
                                    if (v.path) supabase.storage.from(VOICE_BUCKET).remove([v.path]).catch(() => {});
                                },
                                onRestore: () => { note.reply_audio_url = v.url;
                                    note.reply_audio_path = v.path;
                                    renderNoteReplyVoice(v);
                                    ensureNoteReplyVoiceButton(v.url, v.path); }
                            });
                        });
                    }
                    renderNoteReplyVoice(note.reply_audio_url ? { url: note.reply_audio_url,
                        path: note.reply_audio_path } : null);
                    createMiniVoiceRecorder({
                        button: replyMicBtn,
                        onSaved: async({ url, path }) => {
                            const oldPath = note.reply_audio_path;
                            note.reply_audio_url = url;
                            note.reply_audio_path = path;
                            await supabase.from(NOTES_TABLE).update({ reply_audio_url: url, reply_audio_path: path })
                                .eq('id', note.id);
                            renderNoteReplyVoice({ url, path });
                            ensureNoteReplyVoiceButton(url, path);
                            if (oldPath && oldPath !== path) supabase.storage.from(VOICE_BUCKET).remove([oldPath])
                                .catch(() => {});
                            showToast('Voice reply saved!');
                            haptic(12);
                        }
                    });

                    function flip(e) {
                        if ([removeBtn, favBtn, replyInput, replyMicBtn, flipBackBtn, replyTabBtn,
                                backTabBtn
                            ].includes(e.target)) return;
                        if (e.target.closest && e.target.closest('.note-reaction-picker')) return;
                        if (e.target.closest && e.target.closest('.note-reaction-badge')) return;
                        if (e.target.closest && e.target.closest('.note-voice')) return;
                        if (e.target.closest && e.target.closest('.note-reply-voice')) return;
                        flipEl.classList.toggle('flipped');
                        if (!flipEl.classList.contains('flipped')) backPanels.classList.remove('showing-reply');
                    }
                    flipEl.addEventListener('click', flip);
                    flipEl.addEventListener('keydown', (e) => {
                        if ((e.key === 'Enter' || e.key === ' ') && e.target === flipEl) { e.preventDefault();
                            flipEl.classList.toggle('flipped');
                            if (!flipEl.classList.contains('flipped')) backPanels.classList.remove(
                                'showing-reply'); }
                    });
                    wireTapButton(flipBackBtn, () => flipEl.classList.remove('flipped'));
                    favBtn.addEventListener('click', async(e) => {
                        e.stopPropagation();
                        if (!note.favorite) {
                            const rect = favBtn.getBoundingClientRect();
                            heartBloom(rect.left + rect.width / 2, rect.top + rect.height / 2);
                            haptic(10);
                        }
                        note.favorite = !note.favorite;
                        favBtn.textContent = note.favorite ? '♥' : '♡';
                        await saveNoteFavorite(note);
                        if (notesShowFavoritesOnly) renderNotesFiltered();
                    });
                    if (audioEl) audioEl.addEventListener('click', (e) => e.stopPropagation());
                    removeBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const idx = allNotes.findIndex(n => n.id === note.id);
                        if (idx === -1) return;
                        allNotes.splice(idx, 1);
                        renderNotesFiltered();
                        const UNDO_WINDOW = 5000;
                        let undone = false;
                        const timer = setTimeout(async() => {
                            if (undone) return;
                            try {
                                if (note.audio_path) await supabase.storage.from(VOICE_BUCKET).remove([note
                                    .audio_path
                                ]);
                                if (note.reply_audio_path) await supabase.storage.from(VOICE_BUCKET).remove([note
                                    .reply_audio_path
                                ]);
                                await supabase.from(NOTES_TABLE).delete().eq('id', note.id);
                            } catch (err) {
                                console.error('Could not remove note:', err);
                                showToast('Could not fully remove that note — it may reappear.', { type: 'error' });
                            }
                        }, UNDO_WINDOW);
                        showToast('Note removed.', {
                            actionLabel: 'Undo',
                            duration: UNDO_WINDOW,
                            onAction: () => {
                                undone = true;
                                clearTimeout(timer);
                                allNotes.splice(idx, 0, note);
                                renderNotesFiltered();
                            }
                        });
                    });
                    replyInput.addEventListener('click', (e) => e.stopPropagation());
                    let replyTimer = null;
                    replyInput.addEventListener('input', () => {
                        note.reply = replyInput.value;
                        clearTimeout(replyTimer);
                        replyTimer = setTimeout(() => saveNoteReply(note), 400);
                    });
                    async function applyNoteReaction(r) {
                        note.reaction = (note.reaction === r) ? null : r;
                        reactionBtns.forEach(b => b.classList.toggle('active', b.dataset.reaction === note.reaction));
                        wrap.querySelectorAll('.note-reaction-picker').forEach(el => refreshCustomEmojiVisual(el,
                            NOTE_REACTIONS, note.reaction));
                        let badge = wrap.querySelector('.note-reaction-badge');
                        if (note.reaction) {
                            if (!badge) { badge = document.createElement('span');
                                badge.className = 'note-reaction-badge';
                                wrap.querySelector('.note-front').appendChild(badge); }
                            badge.textContent = note.reaction;
                            wireReactionVoiceSticker(badge, {
                                getUrl: () => note.reaction_audio_url,
                                getPath: () => note.reaction_audio_path,
                                onSaved: (voice) => saveNoteReactionAudio(note, voice)
                            });
                        } else if (badge) {
                            badge.remove();
                            if (note.reaction_audio_url || note.reaction_audio_path) await saveNoteReactionAudio(
                                note, null);
                        }
                        haptic(8);
                        await saveNoteReaction(note);
                    }
                    reactionBtns.forEach(btn => {
                        btn.addEventListener('click', async(e) => {
                            e.stopPropagation();
                            await applyNoteReaction(btn.dataset.reaction);
                        });
                    });
                    const noteCustomEmojiInput = wrap.querySelector('.note-reaction-picker .reaction-plus-input');
                    const noteCustomEmojiBtn = wrap.querySelector('.note-reaction-picker .reaction-plus-btn');
                    if (noteCustomEmojiInput) {
                        noteCustomEmojiInput.addEventListener('click', e => e.stopPropagation());
                        noteCustomEmojiInput.addEventListener('input', async() => {
                            const val = noteCustomEmojiInput.value.trim();
                            noteCustomEmojiInput.value = '';
                            noteCustomEmojiInput.blur();
                            if (val) await applyNoteReaction(val);
                        });
                    }
                    if (noteCustomEmojiBtn) {
                        noteCustomEmojiBtn.addEventListener('click', async(e) => {
                            e.stopPropagation();
                            if (note.reaction) await applyNoteReaction(note.reaction);
                        });
                    }
                    notesGrid.appendChild(wrap);
                });
            }

            notesToggleBtn.addEventListener('click', () => {
                const wasHidden = notesWall.classList.contains('hidden');
                if (wasHidden) {
                    notesWall.classList.remove('hidden');
                    scrollToSection(notesWall);
                    if (!notesLoaded) { notesLoaded = true;
                        loadNotes(); }
                    enterScope('notes');
                    ensureSectionBackable();
                } else {
                    backableClose('section');
                }
            });
            notesCloseBtn.addEventListener('click', () => backableClose('section'));
            notesFavFilterBtn.addEventListener('click', () => {
                notesShowFavoritesOnly = !notesShowFavoritesOnly;
                notesFavFilterBtn.classList.toggle('active', notesShowFavoritesOnly);
                notesFavFilterBtn.textContent = notesShowFavoritesOnly ? '♥ Showing favorites' : '♡ Favorites only';
                haptic(8);
                renderNotesFiltered();
            });
            let notesSearchTimer = null;
            notesSearchInput.addEventListener('input', () => {
                clearTimeout(notesSearchTimer);
                notesSearchTimer = setTimeout(() => {
                    notesSearchQuery = notesSearchInput.value;
                    renderNotesFiltered();
                }, 250);
            });
            notesSortSelect.addEventListener('change', () => {
                notesSortMode = notesSortSelect.value;
                renderNotesFiltered();
            });
            noteForm.addEventListener('submit', async(e) => {
                e.preventDefault();
                const message = noteInput.value.trim();
                if (!message || !supabase) return;
                haptic(12);
                try {
                    const isM = String(currentNoteAuthor) === '2';
                    const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                    await supabase.from(NOTES_TABLE).insert({ message: vaultReady ? await window.vaultEncryptText(
                        message) : message, author: currentNoteAuthor, seen_by_j: !isM,
                        seen_by_m: isM });
                    noteInput.value = '';
                    loadNotes();
                } catch (err) {
                    console.error('Could not save note:', err);
                    showToast('Could not save that note.', { type: 'error' });
                }
            });

            /* ─── Doodles ─── */
            const DOODLES_TABLE = 'doodles';
            const DOODLES_BUCKET = 'doodles';
            const DOODLE_REACTIONS = ['😂', '💕', '😙', '😢'];
            const DOODLE_COLORS = ['#C96A7A', '#F0A9B7', '#6B5344', '#8E7768', '#D3A65A', '#74A9C9', '#487CA7', '#8AAE87',
                '#617A64', '#C576E7', '#FFB51B', '#111111'
            ];
            const doodlesToggleBtn = document.getElementById('doodlesToggleBtn');
            const doodlesWall = document.getElementById('doodlesWall');
            const doodlesCloseBtn = document.getElementById('doodlesCloseBtn');
            const doodleModeChooser = document.getElementById('doodleModeChooser');
            const doodleSoloView = document.getElementById('doodleSoloView');
            const doodleDuetView = document.getElementById('doodleDuetView');
            const doodleRelayView = document.getElementById('doodleRelayView');
            const doodlesGalleryArea = document.getElementById('doodlesGalleryArea');
            const doodlesGridLabel = document.getElementById('doodlesGridLabel');
            const chooseDoodleSolo = document.getElementById('chooseDoodleSolo');
            const chooseDoodleDuet = document.getElementById('chooseDoodleDuet');
            const chooseDoodleRelay = document.getElementById('chooseDoodleRelay');
            const duetPresenceHint = document.getElementById('duetPresenceHint');
            const doodleCaption = document.getElementById('doodleCaption');
            const doodleCaptionMic = document.getElementById('doodleCaptionMic');
            const doodleCaptionVoice = document.getElementById('doodleCaptionVoice');
            const doodleSubmitBtn = document.getElementById('doodleSubmitBtn');
            const doodleScheduleToggle = document.getElementById('doodleScheduleToggle');
            const doodleScheduleField = document.getElementById('doodleScheduleField');
            const doodleScheduleDateInput = document.getElementById('doodleScheduleDateInput');
            const doodleScheduleHintInput = document.getElementById('doodleScheduleHintInput');
            const doodleAuthorToggle = document.getElementById('doodleAuthorToggle');
            const doodleForm = document.getElementById('doodleForm');
            const duetDoodleCaption = document.getElementById('duetDoodleCaption');
            const duetDoodleCaptionMic = document.getElementById('duetDoodleCaptionMic');
            const duetDoodleCaptionVoice = document.getElementById('duetDoodleCaptionVoice');
            const duetDoodleSubmitBtn = document.getElementById('duetDoodleSubmitBtn');
            const duetDoodleAuthorToggle = document.getElementById('duetDoodleAuthorToggle');
            const duetDoodleForm = document.getElementById('duetDoodleForm');
            const doodlesGrid = document.getElementById('doodlesGrid');
            const doodlesSearchInput = document.getElementById('doodlesSearchInput');
            const doodlesSortSelect = document.getElementById('doodlesSortSelect');
            const doodlesFavFilterBtn = document.getElementById('doodlesFavFilterBtn');
            let doodleAuthor = localStorage.getItem('ourLittleUniverseDoodleAuthor') === '2' ? '2' : '1';
            let duetDoodleAuthor = doodleAuthor;
            let doodlesLoaded = false,
                allDoodles = [],
                doodlesSearchQuery = '',
                doodlesSortMode = 'newest',
                doodlesFavoritesOnly = false,
                doodlesRealtimeStarted = false,
                doodlesSkeletonShown = false;
            let currentDoodleMode = 'solo';

            function createDoodleEngine(ids, hooks) {
                hooks = hooks || {};
                const canvas = document.getElementById(ids.canvas);
                const ctx = canvas.getContext('2d', { willReadFrequently: true });
                const swatches = document.getElementById(ids.swatches);
                const colorPicker = document.getElementById(ids.colorPicker);
                const brushSize = document.getElementById(ids.brushSize);
                const brushValue = document.getElementById(ids.brushValue);
                const tools = document.getElementById(ids.tools);
                const undoBtn = document.getElementById(ids.undo);
                const clearBtn = document.getElementById(ids.clear);
                let color = DOODLE_COLORS[0],
                    tool = 'pen',
                    history = [],
                    drawing = false,
                    lastPoint = null,
                    startPoint = null;
                const brushOutline = document.createElement('div');
                brushOutline.className = 'brush-outline';
                if (canvas.parentElement) canvas.parentElement.appendChild(brushOutline);

                function updateBrushOutline(p) {
                    if (tool !== 'pen' && tool !== 'eraser') { brushOutline.style.display = 'none';
                        return; }
                    const size = +brushSize.value;
                    brushOutline.style.display = 'block';
                    brushOutline.style.width = size + 'px';
                    brushOutline.style.height = size + 'px';
                    brushOutline.style.left = p.x + 'px';
                    brushOutline.style.top = p.y + 'px';
                    brushOutline.classList.toggle('eraser', tool === 'eraser');
                }

                function hideBrushOutline() { brushOutline.style.display = 'none'; }

                function fillBackground() {
                    ctx.save();
                    ctx.setTransform(1, 0, 0, 1, 0, 0);
                    ctx.fillStyle = '#FFFDF7';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                    ctx.restore();
                }

                function setupCanvas() {
                    const rect = canvas.getBoundingClientRect();
                    const ratio = Math.min(window.devicePixelRatio || 1, 2);
                    const previous = canvas.width ? canvas.toDataURL() : null;
                    canvas.width = Math.max(1, Math.round(rect.width * ratio));
                    canvas.height = Math.max(1, Math.round(rect.height * ratio));
                    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
                    fillBackground();
                    if (previous) { const img = new Image();
                        img.onload = () => ctx.drawImage(img, 0, 0, rect.width, rect.height);
                        img.src = previous; }
                }

                function pointFor(event) { const r = canvas.getBoundingClientRect(); return { x: event.clientX - r.left,
                        y: event.clientY - r.top }; }

                function normPoint(p) { const r = canvas.getBoundingClientRect(); return { x: r.width ? p.x / r.width : 0,
                        y: r.height ? p.y / r.height : 0 }; }

                function denormPoint(p) { const r = canvas.getBoundingClientRect(); return { x: p.x * r.width, y: p.y * r
                            .height }; }

                function normSize(px) { const r = canvas.getBoundingClientRect(); return r.width ? px / r.width : px; }

                function denormSize(px) { return px * canvas.getBoundingClientRect().width; }

                function snapshot() {
                    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
                    history.push(new ImageData(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height));
                    if (history.length > 500) history.shift();
                }

                function paintSegment(from, to, segColor, segTool, segSizePx) {
                    ctx.save();
                    ctx.lineCap = 'round';
                    ctx.lineJoin = 'round';
                    ctx.lineWidth = segSizePx != null ? segSizePx : +brushSize.value;
                    if ((segTool || tool) === 'eraser') { ctx.globalCompositeOperation = 'destination-out'; } else { ctx
                            .strokeStyle = segColor || color; }
                    ctx.beginPath();
                    ctx.moveTo(from.x, from.y);
                    ctx.lineTo(to.x, to.y);
                    ctx.stroke();
                    ctx.restore();
                }

                function spray(point, sprayColor, sprayRadiusPx) {
                    const radius = sprayRadiusPx != null ? sprayRadiusPx : (+brushSize.value * 2);
                    ctx.save();
                    ctx.fillStyle = sprayColor || color;
                    for (let i = 0; i < 22; i++) { const a = Math.random() * Math.PI * 2,
                            d = Math.random() * radius;
                        ctx.fillRect(point.x + Math.cos(a) * d, point.y + Math.sin(a) * d, 1.2, 1.2); }
                    ctx.restore();
                }

                function fill(point, fillColor) {
                    const ratio = canvas.width / canvas.getBoundingClientRect().width,
                        x = Math.floor(point.x * ratio),
                        y = Math.floor(point.y * ratio);
                    const image = ctx.getImageData(0, 0, canvas.width, canvas.height),
                        data = image.data,
                        width = image.width;
                    if (x < 0 || y < 0 || x >= width || y >= image.height) return;
                    const start = (y * width + x) * 4;
                    const target = [data[start], data[start + 1], data[start + 2], data[start + 3]];
                    const hex = (fillColor || color).replace('#', '');
                    const fillRgba = [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4,
                        6), 16), 255];
                    if (target.every((v, i) => v === fillRgba[i])) return;
                    const matches = (idx) => data[idx] === target[0] && data[idx + 1] === target[1] && data[idx + 2] ===
                        target[2] && data[idx + 3] === target[3];
                    const stack = [
                        [x, y]
                    ];
                    while (stack.length) {
                        const [px, py] = stack.pop();
                        if (px < 0 || py < 0 || px >= width || py >= image.height) continue;
                        const idx = (py * width + px) * 4;
                        if (!matches(idx)) continue;
                        data[idx] = fillRgba[0];
                        data[idx + 1] = fillRgba[1];
                        data[idx + 2] = fillRgba[2];
                        data[idx + 3] = fillRgba[3];
                        stack.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]);
                    }
                    ctx.putImageData(image, 0, 0);
                }

                function setColor(c) { color = c;
                    colorPicker.value = c;
                    swatches.querySelectorAll('.doodle-swatch').forEach(b => b.classList.toggle('active', b.dataset.color ===
                        c)); }
                DOODLE_COLORS.forEach(c => {
                    const b = document.createElement('button');
                    b.type = 'button';
                    b.className = 'doodle-swatch';
                    b.dataset.color = c;
                    b.style.background = c;
                    b.setAttribute('aria-label', `Use ${c}`);
                    b.addEventListener('click', () => setColor(c));
                    swatches.appendChild(b);
                });
                setColor(color);
                colorPicker.addEventListener('input', () => setColor(colorPicker.value));
                brushSize.addEventListener('input', () => brushValue.textContent = brushSize.value);
                tools.addEventListener('click', (e) => {
                    const b = e.target.closest('[data-tool]');
                    if (!b) return;
                    tool = b.dataset.tool;
                    tools.querySelectorAll('[data-tool]').forEach(x => x.classList.toggle('active', x === b));
                    canvas.style.cursor = tool === 'fill' ? 'cell' : 'crosshair';
                    hideBrushOutline();
                });
                canvas.addEventListener('pointerdown', (e) => {
                    e.preventDefault();
                    const p = pointFor(e);
                    canvas.setPointerCapture(e.pointerId);
                    drawing = true;
                    startPoint = p;
                    lastPoint = p;
                    updateBrushOutline(p);
                    if (tool === 'fill') { snapshot();
                        fill(p);
                        if (hooks.onFill) hooks.onFill({ point: normPoint(p), color });
                        drawing = false; return; }
                    snapshot();
                    if (tool === 'pen' || tool === 'eraser') { const to = { x: p.x + .01, y: p.y + .01 };
                        paintSegment(p, to);
                        if (hooks.onSegment) hooks.onSegment({ from: normPoint(p), to: normPoint(to), color, tool,
                            size: normSize(+brushSize.value) }); } else if (tool === 'spray') { spray(p);
                        if (hooks.onSpray) hooks.onSpray({ point: normPoint(p), color, radius: normSize(+brushSize
                                .value * 2) }); }
                });
                canvas.addEventListener('pointermove', (e) => {
                    const p = pointFor(e);
                    updateBrushOutline(p);
                    if (hooks.onHover) hooks.onHover(normPoint(p));
                    if (!drawing) return;
                    if (tool === 'line') {
                        const saved = history[history.length - 1];
                        if (saved) ctx.putImageData(saved, 0, 0);
                        paintSegment(startPoint, p);
                    } else if (tool === 'spray') { spray(p);
                        if (hooks.onSpray) hooks.onSpray({ point: normPoint(p), color, radius: normSize(+brushSize
                                .value * 2) }); } else { paintSegment(lastPoint, p);
                        if (hooks.onSegment) hooks.onSegment({ from: normPoint(lastPoint), to: normPoint(p), color,
                            tool, size: normSize(+brushSize.value) }); }
                    lastPoint = p;
                });
                canvas.addEventListener('pointerup', () => {
                    if (drawing && tool === 'line' && hooks.onSegment) hooks.onSegment({ from: normPoint(startPoint),
                        to: normPoint(lastPoint), color, tool, size: normSize(+brushSize.value) });
                    drawing = false;
                    lastPoint = null;
                    if (hooks.onHoverEnd) hooks.onHoverEnd();
                });
                canvas.addEventListener('pointerleave', () => { hideBrushOutline();
                    if (hooks.onHoverEnd) hooks.onHoverEnd(); });
                canvas.addEventListener('pointercancel', () => { drawing = false;
                    lastPoint = null;
                    hideBrushOutline();
                    if (hooks.onHoverEnd) hooks.onHoverEnd(); });
                undoBtn.addEventListener('click', (e) => { e.preventDefault();
                    e.stopPropagation();
                    const prior = history.pop();
                    if (prior) { ctx.putImageData(prior, 0, 0);
                        lastPoint = null; } });
                clearBtn.addEventListener('click', () => { snapshot();
                    fillBackground();
                    if (hooks.onClear) hooks.onClear(); });

                function exportBlob() {
                    const scale = 3,
                        exportCanvas = document.createElement('canvas');
                    exportCanvas.width = canvas.width * scale;
                    exportCanvas.height = canvas.height * scale;
                    const c2 = exportCanvas.getContext('2d');
                    c2.fillStyle = '#FFFDF7';
                    c2.fillRect(0, 0, exportCanvas.width, exportCanvas.height);
                    c2.drawImage(canvas, 0, 0, exportCanvas.width, exportCanvas.height);
                    return new Promise(resolve => exportCanvas.toBlob(resolve, 'image/png'));
                }

                function reset() { history = [];
                    fillBackground(); }

                function loadImage(url) {
                    return new Promise((resolve) => {
                        const img = new Image();
                        img.crossOrigin = 'anonymous';
                        img.onload = () => {
                            const rect = canvas.getBoundingClientRect();
                            fillBackground();
                            ctx.drawImage(img, 0, 0, rect.width, rect.height);
                            history = [];
                            resolve(true);
                        };
                        img.onerror = () => resolve(false);
                        img.src = url;
                    });
                }
                return {
                    setupCanvas,
                    exportBlob,
                    reset,
                    loadImage,
                    applyRemoteSegment(p) { paintSegment(denormPoint(p.from), denormPoint(p.to), p.color, p.tool,
                            denormSize(p.size)); },
                    applyRemoteSpray(p) { spray(denormPoint(p.point), p.color, denormSize(p.radius)); },
                    applyRemoteFill(p) { fill(denormPoint(p.point), p.color); },
                    applyRemoteClear() { fillBackground(); }
                };
            }

            let duetChannel = null,
                duetChannelReady = false;

            function duetBroadcast(event, payload) { if (duetChannel && duetChannelReady) duetChannel.send({ type: 'broadcast',
                    event, payload }); }

            const duetLoveTrail = document.getElementById('duetLoveTrail');
            let loveTrailHideTimer = null,
                lastLoveTrailSend = 0;

            function sendLoveTrail(p) {
                const now = performance.now();
                if (now - lastLoveTrailSend < 55) return;
                lastLoveTrailSend = now;
                duetBroadcast('pointer', { x: p.x, y: p.y });
            }

            function showLoveTrailDot(payload) {
                duetLoveTrail.style.left = (Math.min(1, Math.max(0, payload.x)) * 100) + '%';
                duetLoveTrail.style.top = (Math.min(1, Math.max(0, payload.y)) * 100) + '%';
                duetLoveTrail.classList.add('visible');
                clearTimeout(loveTrailHideTimer);
                loveTrailHideTimer = setTimeout(() => duetLoveTrail.classList.remove('visible'), 900);
            }

            function hideLoveTrailDot() {
                clearTimeout(loveTrailHideTimer);
                duetLoveTrail.classList.remove('visible');
            }
            const duetEngine = createDoodleEngine({ canvas: 'duetDoodleCanvas', swatches: 'duetDoodleSwatches',
                    colorPicker: 'duetDoodleColorPicker', brushSize: 'duetDoodleBrushSize',
                    brushValue: 'duetDoodleBrushValue', tools: 'duetDoodleTools', undo: 'duetDoodleUndo',
                    clear: 'duetDoodleClear' }, {
                    onSegment: (p) => duetBroadcast('segment', p),
                    onSpray: (p) => duetBroadcast('spray', p),
                    onFill: (p) => duetBroadcast('fill', p),
                    onClear: () => duetBroadcast('clear', {}),
                    onHover: sendLoveTrail,
                    onHoverEnd: () => duetBroadcast('pointer-leave', {})
                });
            const soloEngine = createDoodleEngine({ canvas: 'doodleCanvas', swatches: 'doodleSwatches',
                    colorPicker: 'doodleColorPicker', brushSize: 'doodleBrushSize', brushValue: 'doodleBrushValue',
                    tools: 'doodleTools', undo: 'doodleUndo', clear: 'doodleClear' }, {});
            const relayEngine = createDoodleEngine({ canvas: 'relayDoodleCanvas', swatches: 'relayDoodleSwatches',
                    colorPicker: 'relayDoodleColorPicker', brushSize: 'relayDoodleBrushSize', brushValue:
                    'relayDoodleBrushValue', tools: 'relayDoodleTools', undo: 'relayDoodleUndo', clear:
                    'relayDoodleClear' }, {});

            /* ─── Fullscreen canvas toggle (shared by solo/duet/relay) ─── */
            // Tracks how many doodle-fullscreens are currently stacking the
            // body scroll-lock, and the scroll position to restore once the
            // last one exits.
            let doodleFullscreenLockCount = 0;
            let doodleFullscreenSavedScrollY = 0;

            function lockPageScroll() {
                if (doodleFullscreenLockCount === 0) {
                    doodleFullscreenSavedScrollY = window.scrollY || window.pageYOffset || 0;
                    document.documentElement.classList.add('doodle-fullscreen-lock');
                    document.body.classList.add('doodle-fullscreen-lock');
                    // Belt-and-braces scroll lock: pinning body via position:fixed
                    // stops scroll on every browser, regardless of whether the
                    // page's actual scroll owner is <html> or <body>.
                    document.body.style.top = `-${doodleFullscreenSavedScrollY}px`;
                }
                doodleFullscreenLockCount++;
            }

            function unlockPageScroll() {
                doodleFullscreenLockCount = Math.max(0, doodleFullscreenLockCount - 1);
                if (doodleFullscreenLockCount === 0) {
                    document.documentElement.classList.remove('doodle-fullscreen-lock');
                    document.body.classList.remove('doodle-fullscreen-lock');
                    document.body.style.top = '';
                    window.scrollTo(0, doodleFullscreenSavedScrollY);
                }
            }

            function makeDoodleFullscreenToggle(viewId, btnId, engine) {
                const view = document.getElementById(viewId);
                const btn = document.getElementById(btnId);
                // Remember where this view naturally lives in the DOM so it can
                // be moved back into place when leaving fullscreen.
                const homeParent = view.parentNode;
                const homeNextSibling = view.nextSibling;
                let active = false;

                function forceRepaint() {
                    // Some mobile browsers don't repaint a dynamically-applied
                    // position:fixed until a scroll/paint event forces it —
                    // nudge the scroll position by a hair to force it immediately.
                    void view.offsetHeight;
                }

                function apply() {
                    view.classList.toggle('doodle-fullscreen', active);
                    btn.textContent = active ? '✕ Exit fullscreen' : '⛶';
                    if (active) {
                        // Re-parent onto <body> directly. This is what actually
                        // fixes the "other cards/photos bleed through and
                        // overlap the canvas while scrolling" bug: the doodle
                        // section this view normally lives in has its own
                        // z-index/stacking context, which traps this element's
                        // z-index inside it — so later sections on the page
                        // could still paint on top of it even though it's
                        // position:fixed with a high z-index. Moving it to be a
                        // direct child of <body> escapes that trap entirely.
                        document.body.appendChild(view);
                        lockPageScroll();
                        view.style.position = 'fixed';
                        view.style.top = '0';
                        view.style.left = '0';
                        view.style.right = '0';
                        view.style.bottom = '0';
                        view.style.width = '100%';
                        view.style.zIndex = '980';
                        view.style.background = 'var(--paper)';
                        view.style.overflowY = 'auto';
                        view.style.margin = '0';
                        view.style.padding = 'max(.8rem, env(safe-area-inset-top)) .8rem .8rem';
                        view.style.boxSizing = 'border-box';
                    } else {
                        unlockPageScroll();
                        ['position', 'top', 'left', 'right', 'bottom', 'width', 'zIndex', 'background', 'overflowY',
                            'margin', 'padding', 'boxSizing'
                        ].forEach(prop => { view.style[prop] = ''; });
                        // Move it back to exactly where it started.
                        if (homeNextSibling && homeNextSibling.parentNode === homeParent) {
                            homeParent.insertBefore(view, homeNextSibling);
                        } else {
                            homeParent.appendChild(view);
                        }
                    }
                    requestAnimationFrame(() => {
                        forceRepaint();
                        requestAnimationFrame(() => { engine.setupCanvas();
                            forceRepaint(); });
                    });
                }
                btn.addEventListener('click', () => { active = !active;
                    apply(); });
                return { exit() { if (active) { active = false;
                            apply(); } } };
            }
            const doodleFullscreen = makeDoodleFullscreenToggle('doodleSoloView', 'doodleFullscreenBtn', soloEngine);
            const duetDoodleFullscreen = makeDoodleFullscreenToggle('doodleDuetView', 'duetDoodleFullscreenBtn',
                duetEngine);
            const relayDoodleFullscreen = makeDoodleFullscreenToggle('doodleRelayView', 'relayDoodleFullscreenBtn',
                relayEngine);

            function startDuetChannel() {
                if (!supabase || duetChannel) return;
                duetChannel = supabase.channel('duet-doodle-live', { config: { broadcast: { self: false } } });
                duetChannel.on('broadcast', { event: 'segment' }, ({ payload }) => duetEngine.applyRemoteSegment(payload));
                duetChannel.on('broadcast', { event: 'spray' }, ({ payload }) => duetEngine.applyRemoteSpray(payload));
                duetChannel.on('broadcast', { event: 'fill' }, ({ payload }) => duetEngine.applyRemoteFill(payload));
                duetChannel.on('broadcast', { event: 'clear' }, () => duetEngine.applyRemoteClear());
                duetChannel.on('broadcast', { event: 'pointer' }, ({ payload }) => showLoveTrailDot(payload));
                duetChannel.on('broadcast', { event: 'pointer-leave' }, () => hideLoveTrailDot());
                duetChannel.subscribe((status) => {
                    duetChannelReady = status === 'SUBSCRIBED';
                    if (duetPresenceHint) {
                        duetPresenceHint.textContent = duetChannelReady ?
                            "Live — anything either of you draws shows up instantly for both." :
                            "Connecting...";
                        duetPresenceHint.classList.toggle('live', duetChannelReady);
                    }
                });
            }
            doodleAuthorToggle.addEventListener('click', () => {
                doodleAuthor = doodleAuthor === '1' ? '2' : '1';
                localStorage.setItem('ourLittleUniverseDoodleAuthor', doodleAuthor);
                doodleAuthorToggle.dataset.author = doodleAuthor;
                doodleAuthorToggle.setAttribute('aria-label',
                    `Currently drawing as By ${doodleAuthor === '1' ? 'J' : 'M'} — tap to switch`);
            });
            duetDoodleAuthorToggle.addEventListener('click', () => {
                duetDoodleAuthor = duetDoodleAuthor === '1' ? '2' : '1';
                localStorage.setItem('ourLittleUniverseDoodleAuthor', duetDoodleAuthor);
                duetDoodleAuthorToggle.dataset.author = duetDoodleAuthor;
                duetDoodleAuthorToggle.setAttribute('aria-label',
                    `Currently drawing as By ${duetDoodleAuthor === '1' ? 'J' : 'M'} — tap to switch`);
            });

            async function loadDoodles() {
                if (!supabase) return;
                try {
                    const { data, error } = await supabase.from(DOODLES_TABLE).select('*').order('created_at', { ascending: false });
                    if (error) throw error;
                    const rows = data || [];
                    const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                    const results = await mapWithConcurrency(rows, 6, async (row) => {
                        try {
                            let sourceUrl = row.image_url;
                            if (row.storage_path && supabase) {
                                const resolved = await resolveCachedMediaUrl(row.storage_path, async () => {
                                    try {
                                        const { data: signed } = await supabase.storage.from(DOODLES_BUCKET)
                                            .createSignedUrl(row.storage_path, SIGNED_URL_TTL);
                                        if (!signed || !signed.signedUrl) return null;
                                        let out = signed.signedUrl;
                                        if (vaultReady) {
                                            try { out = await window.decryptToObjectUrl(out, 'image/png'); }
                                            catch (imgErr) { /* not (yet) encrypted — leave the signed URL as-is */ }
                                        }
                                        return out;
                                    } catch (signErr) { return null; /* fall back to the legacy image_url below */ }
                                });
                                row.image_url = resolved || sourceUrl;
                            } else {
                                row.image_url = sourceUrl;
                            }
                            row.caption = await window.resolveDecryptedText(row.caption);
                            row.reply = await window.resolveDecryptedText(row.reply);
                            row.reaction = await window.resolveDecryptedText(row.reaction);
                            row.unlock_hint = await window.resolveDecryptedText(row.unlock_hint);
                            return row;
                        } catch (rowErr) {
                            console.error('Could not decrypt/render a doodle row', row && row.id, rowErr);
                            return null;
                        }
                    });
                    allDoodles = results.filter(Boolean);
                    doodlesSkeletonShown = false;
                    renderDoodlesFiltered();
                    updateDoodleModeBadges();
                } catch (err) {
                    console.error('Could not load doodles:', err);
                    showToast('Could not load doodles. Run the doodles setup SQL first.', { type: 'error' });
                }
            }

            // One-time migration for doodles uploaded before encryption
            // existed — same one-shot pattern as memories, called only
            // from the vault's first-ever setup.
            async function migrateDoodlesToEncrypted(onProgress) {
                if (!supabase) return;
                const { data: rows, error } = await supabase.from(DOODLES_TABLE).select('*');
                if (error) { console.error('Could not load doodles to encrypt', error); return; }
                const list = rows || [];
                for (let i = 0; i < list.length; i++) {
                    const row = list[i];
                    if (onProgress) onProgress(i + 1, list.length);
                    try {
                        await migrateOneDoodleRow(row);
                    } catch (err) {
                        console.error('Could not encrypt doodle row', row.id, err);
                    }
                }
            }
            async function migrateOneDoodleRow(row) {
                async function encryptStoredFile(bucket, path, mimeGuess) {
                    if (!path) return;
                    const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(path);
                    const res = await fetch(urlData.publicUrl);
                    const plainBytes = new Uint8Array(await res.arrayBuffer());
                    const encBytes = await window.vaultEncryptBytes(plainBytes);
                    const { error: upErr } = await supabase.storage.from(bucket).update(path, new Blob([encBytes], {
                        type: 'application/octet-stream' }), { contentType: 'application/octet-stream' });
                    if (upErr) throw upErr;
                }
                await encryptStoredFile(DOODLES_BUCKET, row.storage_path);
                await encryptStoredFile(VOICE_BUCKET, row.voice_path);
                await encryptStoredFile(VOICE_BUCKET, row.reply_audio_path);
                await encryptStoredFile(VOICE_BUCKET, row.reaction_audio_path);

                const updates = {};
                if (row.caption) updates.caption = await window.vaultEncryptText(row.caption);
                if (row.reply) updates.reply = await window.vaultEncryptText(row.reply);
                if (row.reaction) updates.reaction = await window.vaultEncryptText(row.reaction);
                if (row.unlock_hint) updates.unlock_hint = await window.vaultEncryptText(row.unlock_hint);
                if (Object.keys(updates).length) {
                    const { error: updErr } = await supabase.from(DOODLES_TABLE).update(updates).eq('id', row.id);
                    if (updErr) throw updErr;
                }
            }
            window.migrateDoodlesToEncrypted = migrateDoodlesToEncrypted;

            function renderDoodlesFiltered() {
                let items = allDoodles.filter(d => (d.mode || 'solo') === currentDoodleMode);
                if (doodlesFavoritesOnly) items = items.filter(d => d.favorite);
                const q = doodlesSearchQuery.trim().toLowerCase();
                if (q) items = items.filter(d => `${d.caption||''} ${d.reply||''}`.toLowerCase().includes(q));
                if (doodlesSortMode === 'oldest') items.reverse();
                if (doodlesSortMode === 'shuffle') items.sort(() => Math.random() - .5);
                renderDoodles(items);
            }

            async function updateDoodle(d, patch) {
                // A handful of keys carry real text content — encrypt
                // those transparently so every call site above (favorite
                // toggles, reaction picks, caption/reply edits) doesn't
                // need to know or care about encryption itself.
                const textKeys = ['caption', 'reply', 'reaction', 'unlock_hint'];
                const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                let finalPatch = patch;
                if (vaultReady) {
                    finalPatch = { ...patch };
                    for (const key of textKeys) {
                        if (key in finalPatch) finalPatch[key] = await window.vaultEncryptText(finalPatch[key]);
                    }
                }
                const { error } = await supabase.from(DOODLES_TABLE).update(finalPatch).eq('id', d.id);
                if (error) { console.error(error);
                    showToast('Could not save that doodle change.', { type: 'error' }); }
            }
            let knownDoodleIds = null;

            function isDoodleFieldFocused() {
                const active = document.activeElement;
                return !!(active && active.closest && active.closest('.doodle-wrap') && (active.tagName === 'TEXTAREA' ||
                    active.tagName === 'INPUT'));
            }

            function renderDoodles(items) {
                doodlesGrid.innerHTML = '';
                if (!items.length && !doodlesSkeletonShown && allDoodles.length === 0) {
                    doodlesSkeletonShown = true;
                    for (let i = 0; i < 3; i++) {
                        const skel = document.createElement('div');
                        skel.className = 'doodle-wrap';
                        skel.innerHTML =
                            `<div class="skeleton skeleton-doodle"></div><div class="skeleton-text" style="width:60%;margin:8px auto 0;"></div>`;
                        doodlesGrid.appendChild(skel);
                    }
                    return;
                }
                if (!items.length) {
                    const p = document.createElement('p');
                    p.className = 'empty-note';
                    p.style.display = 'block';
                    p.textContent = qOrEmptyDoodles();
                    doodlesGrid.appendChild(p);
                    knownDoodleIds = new Set();
                    return;
                }
                const isFirstRender = knownDoodleIds === null;
                const currentIds = new Set();
                items.forEach(d => {
                    currentIds.add(d.id);
                    const wrap = document.createElement('div');
                    wrap.className = 'doodle-wrap' + ((!isFirstRender && !knownDoodleIds.has(d.id)) ?
                        ' doodle-wrap-enter' : '');
                    wrap.dataset.id = d.id;
                    wrap.style.setProperty('--nt', (Math.random() * 6 - 3).toFixed(1) + 'deg');
                    const author = String(d.author || 1),
                        date = d.created_at ? new Date(d.created_at).toLocaleDateString(undefined, { month: 'short',
                            day: 'numeric' }) : '';
                    const doodleLocked = isDoodleLocked(d);
                    wrap.innerHTML = `
                <div class="doodle-flip" tabindex="0" role="button" aria-label="${doodleLocked ? 'Scheduled to unlock later' : 'Flip doodle'}">
                  <div class="doodle-face doodle-front">
                    <button class="doodle-fav" type="button">${d.favorite ? '♥' : '♡'}</button>
                    <button class="doodle-remove" type="button">✕</button>
                    ${doodleLocked ? `<div class="locked-layer"><button type="button" class="locked-remove-btn" aria-label="Remove this scheduled doodle">✕</button><span class="locked-icon">🔒</span><span class="locked-text">unlocks ${formatUnlockLabel(d.unlock_date)}</span>${d.unlock_hint ? `<span class="locked-hint">${escapeHtml(d.unlock_hint)}</span>` : ''}</div>` : `
                    <div class="doodle-image-wrap">
                      <img class="doodle-image" src="${escapeHtml(d.image_url)}" alt="Doodle${d.caption ? `: ${escapeHtml(d.caption)}` : ''}" loading="lazy" decoding="async">
                      <button class="expand-btn doodle-expand-btn" type="button" aria-label="View full size"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3H3v6M15 3h6v6M9 21H3v-6M15 21h6v-6"/></svg></button>
                    </div>
                    <div class="doodle-caption-preview">${escapeHtml(d.caption || 'A little doodle ✨')}</div>
                    ${d.reaction ? `<span class="doodle-reaction-badge">${escapeHtml(d.reaction)}</span>` : ''}
                    <div class="doodle-author-row">
                      <span class="doodle-author-badge author-${author}${hasSignature(author) ? ' has-sig' : ''}">${sigAvatarHTML(author, 25) || `By ${author === '2' ? 'M' : 'J'}`}</span>
                      ${d.voice_url ? `<button type="button" class="caption-voice-play caption-voice-c" aria-label="Play voice caption" data-src="${escapeHtml(d.voice_url)}" data-path="${escapeHtml(d.voice_path || '')}"><span class="voice-tag">C</span>${CAPTION_PLAY_ICON}</button>` : ''}
                    </div>
                    <div class="doodle-date-row">
                      ${d.reply_audio_url ? `<button type="button" class="caption-voice-play caption-voice-r" aria-label="Play voice reply" data-src="${escapeHtml(d.reply_audio_url)}" data-path="${escapeHtml(d.reply_audio_path || '')}"><span class="voice-tag">R</span>${CAPTION_PLAY_ICON}</button>` : ''}
                      <span class="doodle-date">${date}</span>
                    </div>
                    `}
                  </div>
                  <div class="doodle-face doodle-back">
                    <div class="back-panels">
                      <div class="back-panels-track">
                        <div class="back-panel back-panel-main">
                          <textarea class="doodle-caption-edit" maxlength="120" placeholder="Add a caption...">${escapeHtml(d.caption || '')}</textarea>
                          <div class="doodle-reaction-picker">
                            ${DOODLE_REACTIONS.map(r => `<button type="button" data-reaction="${r}" class="${d.reaction === r ? 'active' : ''}">${r}</button>`).join('')}
                            ${customEmojiPickerHtml(d.reaction, DOODLE_REACTIONS)}
                          </div>
                          <div class="doodle-back-actions">
                            <button class="note-flip-back-btn" type="button">‹ back</button>
                            <button class="doodle-download" type="button">⇩ PNG</button>
                          </div>
                          <button type="button" class="tab-arrow-btn tab-arrow-next" aria-label="View replies">${RIGHT_ARROW_SVG}</button>
                        </div>
                        <div class="back-panel back-panel-reply">
                          <button type="button" class="tab-arrow-btn tab-arrow-prev" aria-label="Back">${LEFT_ARROW_SVG}</button>
                          <div class="voice-input-row">
                            <textarea class="doodle-reply-input" maxlength="200" placeholder="Write a reply...">${escapeHtml(d.reply || '')}</textarea>
                            <button type="button" class="mini-mic-btn doodle-reply-mic" aria-label="Record a voice reply"></button>
                          </div>
                          <div class="voice-attachment doodle-reply-voice${d.reply_audio_url ? '' : ' hidden'}"></div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              `;
                    const flip = wrap.querySelector('.doodle-flip'),
                        image = wrap.querySelector('.doodle-image'),
                        doodleExpandBtn = wrap.querySelector('.doodle-expand-btn'),
                        fav = wrap.querySelector('.doodle-fav'),
                        remove = wrap.querySelector('.doodle-remove'),
                        backPanels = wrap.querySelector('.back-panels'),
                        replyTabBtn = wrap.querySelector('.tab-arrow-next'),
                        backTabBtn = wrap.querySelector('.tab-arrow-prev'),
                        reply = wrap.querySelector('.doodle-reply-input'),
                        replyMicBtn = wrap.querySelector('.doodle-reply-mic'),
                        replyVoiceBox = wrap.querySelector('.doodle-reply-voice'),
                        captionEdit = wrap.querySelector('.doodle-caption-edit'),
                        back = wrap.querySelector('.note-flip-back-btn'),
                        download = wrap.querySelector('.doodle-download');
                    if (!doodleLocked) {
                        wireNewItemCloud(wrap.querySelector('.doodle-front'), d, {
                            seenField: `seen_by_${myFieldSuffix()}`,
                            scope: 'doodles',
                            onMarkSeen: () => {
                                const col = `seen_by_${myFieldSuffix()}`;
                                d[col] = true;
                                updateDoodle(d, { [col]: true });
                            }
                        });
                    }
                    function ensureDoodleCaptionVoiceButton(voiceUrl, voicePath) {
                        ensureTaggedVoiceButton(wrap, { url: voiceUrl, path: voicePath, selector: '.caption-voice-c',
                            container: '.doodle-author-row', tag: 'C', ariaLabel: 'Play voice caption' });
                    }
                    function ensureDoodleReplyVoiceButton(voiceUrl, voicePath) {
                        ensureTaggedVoiceButton(wrap, { url: voiceUrl, path: voicePath, selector: '.caption-voice-r',
                            container: '.doodle-date-row', tag: 'R', ariaLabel: 'Play voice reply',
                            insertFirst: true });
                    }
                    wireCaptionPlayButton(wrap.querySelector('.caption-voice-c'));
                    wireCaptionPlayButton(wrap.querySelector('.caption-voice-r'));
                    const doodleReactionBadge = wrap.querySelector('.doodle-reaction-badge');
                    if (doodleReactionBadge) {
                        wireReactionVoiceSticker(doodleReactionBadge, {
                            getUrl: () => d.reaction_audio_url,
                            getPath: () => d.reaction_audio_path,
                            onSaved: async(voice) => {
                                const oldPath = d.reaction_audio_path;
                                d.reaction_audio_url = voice ? voice.url : null;
                                d.reaction_audio_path = voice ? voice.path : null;
                                await updateDoodle(d, { reaction_audio_url: d.reaction_audio_url,
                                    reaction_audio_path: d.reaction_audio_path });
                                if (oldPath && oldPath !== d.reaction_audio_path) supabase.storage.from(
                                    VOICE_BUCKET).remove([oldPath]).catch(() => {});
                            }
                        });
                    }
                    wireTapButton(replyTabBtn, () => backPanels.classList.add('showing-reply'));
                    wireTapButton(backTabBtn, () => backPanels.classList.remove('showing-reply'));
                    function renderDoodleReplyVoice(voice) {
                        renderVoiceAttachment(replyVoiceBox, voice, (v) => {
                            removeVoiceWithUndo(replyVoiceBox, v, {
                                label: 'Voice reply removed.',
                                onConfirmRemove: async() => {
                                    d.reply_audio_url = null;
                                    d.reply_audio_path = null;
                                    await updateDoodle(d, { reply_audio_url: null, reply_audio_path: null });
                                    ensureDoodleReplyVoiceButton(null, null);
                                    if (v.path) supabase.storage.from(VOICE_BUCKET).remove([v.path]).catch(() => {});
                                },
                                onRestore: () => { d.reply_audio_url = v.url;
                                    d.reply_audio_path = v.path;
                                    renderDoodleReplyVoice(v);
                                    ensureDoodleReplyVoiceButton(v.url, v.path); }
                            });
                        });
                    }
                    renderDoodleReplyVoice(d.reply_audio_url ? { url: d.reply_audio_url, path: d.reply_audio_path } :
                        null);
                    createMiniVoiceRecorder({
                        button: replyMicBtn,
                        onSaved: async({ url, path }) => {
                            const oldPath = d.reply_audio_path;
                            d.reply_audio_url = url;
                            d.reply_audio_path = path;
                            await updateDoodle(d, { reply_audio_url: url, reply_audio_path: path });
                            renderDoodleReplyVoice({ url, path });
                            ensureDoodleReplyVoiceButton(url, path);
                            if (oldPath && oldPath !== path) supabase.storage.from(VOICE_BUCKET).remove([oldPath])
                                .catch(() => {});
                            showToast('Voice reply saved!');
                            haptic(12);
                        }
                    });
                    if (doodleExpandBtn) wireTapButton(doodleExpandBtn, () => {
                        currentList = items.map(x => ({ src: x.image_url, caption: x.caption || 'A little doodle' }));
                        lightboxIndex = items.findIndex(x => x.id === d.id);
                        openLightbox(lightboxIndex, 'doodle');
                    });
                    flip.addEventListener('click', e => { if (doodleLocked) return;
                        if (e.target.closest(
                                'button,textarea,audio,.voice-attachment,.doodle-reaction-badge')) return;
                        flip.classList.toggle('flipped');
                        if (!flip.classList.contains('flipped')) backPanels.classList.remove('showing-reply'); });
                    flip.addEventListener('keydown', e => { if (doodleLocked) return;
                        if ((e.key === 'Enter' || e.key === ' ') && e.target ===
                        flip) { e.preventDefault();
                            flip.classList.toggle('flipped');
                            if (!flip.classList.contains('flipped')) backPanels.classList.remove(
                                'showing-reply'); } });
                    wireTapButton(back, () => flip.classList.remove('flipped'));
                    fav.addEventListener('click', async() => {
                        if (!d.favorite) {
                            const rect = fav.getBoundingClientRect();
                            heartBloom(rect.left + rect.width / 2, rect.top + rect.height / 2);
                            haptic(10);
                        }
                        d.favorite = !d.favorite;
                        fav.textContent = d.favorite ? '♥' : '♡';
                        await updateDoodle(d, { favorite: d.favorite });
                        if (doodlesFavoritesOnly) renderDoodlesFiltered();
                    });
                    let replyTimer;
                    reply.addEventListener('input', () => {
                        d.reply = reply.value;
                        clearTimeout(replyTimer);
                        replyTimer = setTimeout(() => updateDoodle(d, { reply: d.reply }), 400);
                    });
                    reply.addEventListener('blur', flushPendingDoodleReload);
                    let captionTimer;
                    captionEdit.addEventListener('input', () => {
                        d.caption = captionEdit.value;
                        clearTimeout(captionTimer);
                        captionTimer = setTimeout(() => updateDoodle(d, { caption: d.caption || null }), 400);
                    });
                    captionEdit.addEventListener('blur', flushPendingDoodleReload);
                    wrap.querySelectorAll('[data-reaction]').forEach(b => b.addEventListener('click', async() => {
                        d.reaction = d.reaction === b.dataset.reaction ? null : b.dataset.reaction;
                        haptic(8);
                        if (!d.reaction && (d.reaction_audio_url || d.reaction_audio_path)) {
                            const oldPath = d.reaction_audio_path;
                            d.reaction_audio_url = null;
                            d.reaction_audio_path = null;
                            await updateDoodle(d, { reaction: d.reaction, reaction_audio_url: null,
                                reaction_audio_path: null });
                            if (oldPath) supabase.storage.from(VOICE_BUCKET).remove([oldPath]).catch(() => {});
                        } else {
                            await updateDoodle(d, { reaction: d.reaction });
                        }
                        renderDoodlesFiltered();
                    }));
                    const doodleCustomEmojiInput = wrap.querySelector('.doodle-reaction-picker .reaction-plus-input');
                    const doodleCustomEmojiBtn = wrap.querySelector('.doodle-reaction-picker .reaction-plus-btn');
                    if (doodleCustomEmojiInput) {
                        doodleCustomEmojiInput.addEventListener('input', async() => {
                            const val = doodleCustomEmojiInput.value.trim();
                            doodleCustomEmojiInput.value = '';
                            doodleCustomEmojiInput.blur();
                            if (!val) return;
                            d.reaction = d.reaction === val ? null : val;
                            refreshCustomEmojiVisual(wrap.querySelector('.doodle-reaction-picker'),
                                DOODLE_REACTIONS, d.reaction);
                            haptic(8);
                            await updateDoodle(d, { reaction: d.reaction });
                            renderDoodlesFiltered();
                        });
                    }
                    if (doodleCustomEmojiBtn) {
                        doodleCustomEmojiBtn.addEventListener('click', async(e) => {
                            e.stopPropagation();
                            if (!d.reaction) return;
                            d.reaction = null;
                            haptic(8);
                            await updateDoodle(d, { reaction: d.reaction });
                            renderDoodlesFiltered();
                        });
                    }
                    download.addEventListener('click', async() => {
                        try {
                            const blob = await fetch(d.image_url).then(r => r.blob()),
                                a = document.createElement('a');
                            a.href = URL.createObjectURL(blob);
                            a.download = `doodle-${d.id}.png`;
                            a.click();
                            setTimeout(() => URL.revokeObjectURL(a.href), 500);
                        } catch (err) { window.open(d.image_url, '_blank', 'noopener'); }
                    });
                    remove.addEventListener('click', () => {
                        const i = allDoodles.findIndex(x => x.id === d.id);
                        allDoodles.splice(i, 1);
                        renderDoodlesFiltered();
                        const timer = setTimeout(async() => {
                            try {
                                if (d.storage_path) await supabase.storage.from(DOODLES_BUCKET).remove([d
                                    .storage_path
                                ]);
                                if (d.voice_path) await supabase.storage.from(VOICE_BUCKET).remove([d.voice_path]);
                                if (d.reply_audio_path) await supabase.storage.from(VOICE_BUCKET).remove([d
                                    .reply_audio_path
                                ]);
                                await supabase.from(DOODLES_TABLE).delete().eq('id', d.id);
                            } catch (err) { showToast('Could not remove doodle.', { type: 'error' }); }
                        }, 5000);
                        showToast('Doodle removed.', {
                            actionLabel: 'Undo',
                            duration: 5000,
                            onAction: () => { clearTimeout(timer);
                                allDoodles.splice(i, 0, d);
                                renderDoodlesFiltered(); }
                        });
                    });
                    const lockedRemoveBtn = wrap.querySelector('.locked-remove-btn');
                    if (lockedRemoveBtn) lockedRemoveBtn.addEventListener('click', (e) => {
                        e.stopPropagation();
                        const i = allDoodles.findIndex(x => x.id === d.id);
                        allDoodles.splice(i, 1);
                        renderDoodlesFiltered();
                        const timer = setTimeout(async() => {
                            try {
                                if (d.storage_path) await supabase.storage.from(DOODLES_BUCKET).remove([d
                                    .storage_path
                                ]);
                                if (d.voice_path) await supabase.storage.from(VOICE_BUCKET).remove([d.voice_path]);
                                if (d.reply_audio_path) await supabase.storage.from(VOICE_BUCKET).remove([d
                                    .reply_audio_path
                                ]);
                                await supabase.from(DOODLES_TABLE).delete().eq('id', d.id);
                            } catch (err) { showToast('Could not remove doodle.', { type: 'error' }); }
                        }, 5000);
                        showToast('Scheduled doodle removed.', {
                            actionLabel: 'Undo',
                            duration: 5000,
                            onAction: () => { clearTimeout(timer);
                                allDoodles.splice(i, 0, d);
                                renderDoodlesFiltered(); }
                        });
                    });
                    doodlesGrid.appendChild(wrap);
                });
                knownDoodleIds = currentIds;
            }

            function qOrEmptyDoodles() {
                if (doodlesSearchQuery.trim()) return 'no doodles match that search';
                if (currentDoodleMode === 'duet') return 'no duet doodles yet — draw one together!';
                if (currentDoodleMode === 'relay') return 'no finished relay doodles yet — pass one back and forth!';
                return 'no doodles yet — draw one!';
            }

            /* Voice captions for solo/duet/relay doodles — recorded once,
               held here until the piece is actually pinned/finished, then
               attached to the insert. */
            let pendingSoloVoice = null,
                pendingDuetVoice = null,
                pendingRelayVoice = null;

            function clearPendingVoice(which) {
                const map = { solo: [() => pendingSoloVoice = null, doodleCaptionVoice],
                    duet: [() => pendingDuetVoice = null, duetDoodleCaptionVoice],
                    relay: [() => pendingRelayVoice = null, relayCaptionVoice] };
                map[which][0]();
                map[which][1].classList.add('hidden');
                map[which][1].innerHTML = '';
            }

            function setupDoodleVoiceCaption(micBtn, voiceBox, setter) {
                createMiniVoiceRecorder({
                    button: micBtn,
                    onSaved: async({ url, path }) => {
                        setter({ url, path });
                        renderVoiceAttachment(voiceBox, { url, path }, (voice) => {
                            setter(null);
                            if (voice.path) supabase.storage.from(VOICE_BUCKET).remove([voice.path]).catch(() => {});
                        });
                        showToast('Voice caption attached — pin the doodle to save it.');
                        haptic(12);
                    }
                });
            }
            setupDoodleVoiceCaption(doodleCaptionMic, doodleCaptionVoice, v => pendingSoloVoice = v);
            setupDoodleVoiceCaption(duetDoodleCaptionMic, duetDoodleCaptionVoice, v => pendingDuetVoice = v);
            doodleScheduleToggle.addEventListener('change', () => {
                if (doodleScheduleToggle.checked) {
                    doodleScheduleField.classList.remove('hidden');
                    if (!doodleScheduleDateInput.value) {
                        const tomorrow = new Date();
                        tomorrow.setDate(tomorrow.getDate() + 1);
                        doodleScheduleDateInput.value = dateKey(tomorrow);
                    }
                    doodleScheduleDateInput.min = dateKey(new Date());
                } else {
                    doodleScheduleField.classList.add('hidden');
                }
            });

            doodleForm.addEventListener('submit', async e => {
                e.preventDefault();
                if (!supabase) { showToast('Connect Supabase before saving doodles.', { type: 'error' });
                    return; }
                doodleSubmitBtn.disabled = true;
                haptic(15);
                try {
                    const blob = await soloEngine.exportBlob();
                    if (!blob) throw new Error('Could not create PNG');
                    const path = `${Date.now()}-${crypto.randomUUID()}.png`;
                    const { blob: uploadBlob, contentType } = await window.vaultEncryptBlobForUpload(blob, 'image/png');
                    const { error: uploadError } = await supabase.storage.from(DOODLES_BUCKET).upload(path, uploadBlob, {
                        contentType
                    });
                    if (uploadError) throw uploadError;
                    const { data: urlData } = supabase.storage.from(DOODLES_BUCKET).getPublicUrl(path);
                    const vaultReady = !!(typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey());
                    const plainCaption = doodleCaption.value.trim() || null;
                    const plainHint = (doodleScheduleToggle.checked && doodleScheduleHintInput.value.trim()) ?
                        doodleScheduleHintInput.value.trim() : null;
                    const { error } = await supabase.from(DOODLES_TABLE).insert({
                        image_url: urlData.publicUrl,
                        storage_path: path,
                        caption: vaultReady ? await window.vaultEncryptText(plainCaption) : plainCaption,
                        voice_url: pendingSoloVoice ? pendingSoloVoice.url : null,
                        voice_path: pendingSoloVoice ? pendingSoloVoice.path : null,
                        author: Number(doodleAuthor),
                        mode: 'solo',
                        seen_by_j: Number(doodleAuthor) !== 2,
                        seen_by_m: Number(doodleAuthor) === 2,
                        unlock_date: (doodleScheduleToggle.checked && doodleScheduleDateInput.value) ?
                            doodleScheduleDateInput.value : null,
                        unlock_hint: vaultReady ? await window.vaultEncryptText(plainHint) : plainHint
                    });
                    if (error) throw error;
                    doodleCaption.value = '';
                    doodleScheduleToggle.checked = false;
                    doodleScheduleField.classList.add('hidden');
                    doodleScheduleHintInput.value = '';
                    clearPendingVoice('solo');
                    soloEngine.reset();
                    showToast('Doodle pinned!');
                    loadDoodles();
                } catch (err) {
                    console.error(err);
                    showToast('Could not save doodle. Check the doodles bucket and SQL setup.', { type: 'error' });
                } finally { doodleSubmitBtn.disabled = false; }
            });
            duetDoodleForm.addEventListener('submit', async e => {
                e.preventDefault();
                if (!supabase) { showToast('Connect Supabase before saving doodles.', { type: 'error' });
                    return; }
                duetDoodleSubmitBtn.disabled = true;
                haptic(15);
                try {
                    const blob = await duetEngine.exportBlob();
                    if (!blob) throw new Error('Could not create PNG');
                    const path = `${Date.now()}-${crypto.randomUUID()}.png`;
                    const { blob: uploadBlob, contentType } = await window.vaultEncryptBlobForUpload(blob, 'image/png');
                    const { error: uploadError } = await supabase.storage.from(DOODLES_BUCKET).upload(path, uploadBlob, {
                        contentType
                    });
                    if (uploadError) throw uploadError;
                    const { data: urlData } = supabase.storage.from(DOODLES_BUCKET).getPublicUrl(path);
                    const vaultReady = !!(typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey());
                    const plainCaption = duetDoodleCaption.value.trim() || null;
                    const { error } = await supabase.from(DOODLES_TABLE).insert({
                        image_url: urlData.publicUrl,
                        storage_path: path,
                        caption: vaultReady ? await window.vaultEncryptText(plainCaption) : plainCaption,
                        voice_url: pendingDuetVoice ? pendingDuetVoice.url : null,
                        voice_path: pendingDuetVoice ? pendingDuetVoice.path : null,
                        author: Number(duetDoodleAuthor),
                        mode: 'duet',
                        seen_by_j: Number(duetDoodleAuthor) !== 2,
                        seen_by_m: Number(duetDoodleAuthor) === 2
                    });
                    if (error) throw error;
                    duetDoodleCaption.value = '';
                    clearPendingVoice('duet');
                    duetEngine.reset();
                    duetBroadcast('clear', {});
                    showToast('Duet doodle pinned!');
                    loadDoodles();
                } catch (err) {
                    console.error(err);
                    showToast('Could not save doodle. Check the doodles bucket and SQL setup.', { type: 'error' });
                } finally { duetDoodleSubmitBtn.disabled = false; }
            });

            /* ─── Relay Doodle: pass one piece back and forth ─── */
            const RELAY_STATE_TABLE = 'relay_doodle_state';
            const relayStatusHint = document.getElementById('relayStatusHint'),
                relayLockedOverlay = document.getElementById('relayLockedOverlay'),
                relayPassBtn = document.getElementById('relayPassBtn'),
                relayStartOverBtn = document.getElementById('relayStartOverBtn'),
                relayFinishBtn = document.getElementById('relayFinishBtn'),
                relayCaption = document.getElementById('relayCaption'),
                relayCaptionMic = document.getElementById('relayCaptionMic'),
                relayCaptionVoice = document.getElementById('relayCaptionVoice');
            setupDoodleVoiceCaption(relayCaptionMic, relayCaptionVoice, v => pendingRelayVoice = v);
            let relayState = null,
                relayChannelStarted = false,
                relayBusy = false;

            function relayMyTurn() { return relayState && Number(relayState.turn || 1) === Number(getIdentity() ||
                1); }

            function renderRelayStatus() {
                const myLetter = Number(getIdentity()) === 2 ? 'M' : 'J';
                const turnLetter = relayState && Number(relayState.turn || 1) === 2 ? 'M' : 'J';
                const hasPiece = !!(relayState && relayState.image_url);
                const isMyTurn = relayMyTurn();
                relayLockedOverlay.classList.toggle('hidden', isMyTurn);
                if (!getIdentity()) { relayStatusHint.textContent = 'Pick who you are first to join the relay.';
                    return; }
                if (!hasPiece) { relayStatusHint.textContent =
                    "A fresh piece — draw a little, then pass it on. It's " + (isMyTurn ? 'your' : `${turnLetter}'s`) +
                    ' turn.';
                    return; }
                relayStatusHint.textContent = isMyTurn ?
                    `It's your turn — add a little, then pass it back to ${turnLetter === myLetter ? (myLetter ===
                    'J' ? 'M' : 'J') : turnLetter}.` : `Waiting for ${turnLetter} to pass it back to you...`;
            }

            async function loadRelayState() {
                if (!supabase) { renderRelayStatus();
                    return; }
                try {
                    const { data, error } = await supabase.from(RELAY_STATE_TABLE).select('*').eq('id', 1)
                        .maybeSingle();
                    if (error) throw error;
                    if (!data) { const starter = Number(getIdentity()) === 2 ? 2 : 1;
                        await supabase.from(RELAY_STATE_TABLE).upsert({ id: 1, image_url: null, turn: starter });
                        relayState = { id: 1, image_url: null, turn: starter };
                    } else relayState = data;
                    relayEngine.reset();
                    if (relayState.image_url) {
                        // The relay snapshot is now encrypted the same as
                        // any finished doodle (it's real in-progress
                        // artwork, not just game state) — decrypt before
                        // loading it back into the canvas to keep drawing.
                        let displayUrl = relayState.image_url;
                        if (relayState.storage_path && supabase) {
                            try {
                                const { data: signed } = await supabase.storage.from(DOODLES_BUCKET)
                                    .createSignedUrl(relayState.storage_path, SIGNED_URL_TTL);
                                if (signed && signed.signedUrl) displayUrl = signed.signedUrl;
                            } catch (signErr) { /* fall back to the legacy image_url below */ }
                        }
                        if (typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey()) {
                            try { displayUrl = await window.decryptToObjectUrl(displayUrl, 'image/png'); }
                            catch (err) { /* not (yet) encrypted — leave as-is */ }
                        }
                        await relayEngine.loadImage(displayUrl);
                    }
                    renderRelayStatus();
                } catch (e) { console.error('Could not load the relay doodle. Run the games SQL setup first.', e); }
            }

            function startRelayRealtime() {
                if (!supabase || relayChannelStarted) return;
                relayChannelStarted = true;
                supabase.channel('relay-doodle-live').on('postgres_changes', { event: '*', schema: 'public', table:
                    RELAY_STATE_TABLE, filter: 'id=eq.1' }, () => {
                    if (!doodlesWall.classList.contains('hidden') && !doodleRelayView.classList.contains('hidden'))
                        loadRelayState();
                }).subscribe();
            }

            async function uploadRelaySnapshot() {
                const blob = await relayEngine.exportBlob();
                if (!blob) throw new Error('Could not create PNG');
                const path = `relay-${Date.now()}-${crypto.randomUUID()}.png`;
                const { blob: uploadBlob, contentType } = await window.vaultEncryptBlobForUpload(blob, 'image/png');
                const { error: uploadError } = await supabase.storage.from(DOODLES_BUCKET).upload(path, uploadBlob, {
                    contentType
                });
                if (uploadError) throw uploadError;
                const { data: urlData } = supabase.storage.from(DOODLES_BUCKET).getPublicUrl(path);
                return { path, publicUrl: urlData.publicUrl };
            }
            relayPassBtn.addEventListener('click', async() => {
                if (!getIdentity()) { showIdentityPicker();
                    return; }
                if (!relayMyTurn()) { showToast("It's not your turn yet 🤝", { type: 'error' });
                    return; }
                if (!supabase) { showToast('Connect Supabase first.', { type: 'error' });
                    return; }
                if (relayBusy) return;
                relayBusy = true;
                haptic(15);
                try {
                    const { path, publicUrl: imageUrl } = await uploadRelaySnapshot();
                    const nextTurn = Number(getIdentity()) === 2 ? 1 : 2;
                    const { error } = await supabase.from(RELAY_STATE_TABLE).upsert({ id: 1, image_url: imageUrl,
                        storage_path: path, turn: nextTurn, last_editor: Number(getIdentity()), updated_at: new Date().toISOString() });
                    if (error) throw error;
                    relayState = { id: 1, image_url: imageUrl, storage_path: path, turn: nextTurn };
                    renderRelayStatus();
                    showToast(`Passed to ${nextTurn === 2 ? 'M' : 'J'} 🤝`);
                } catch (e) { console.error(e);
                    showToast('Could not pass it on. Check the doodles bucket and SQL setup.', { type: 'error' });
                } finally { relayBusy = false; }
            });
            relayStartOverBtn.addEventListener('click', async() => {
                if (!getIdentity()) { showIdentityPicker();
                    return; }
                if (!supabase) { showToast('Connect Supabase first.', { type: 'error' });
                    return; }
                if (!window.confirm('Start a brand new blank piece? This clears the current in-progress relay drawing (already-finished pieces in the gallery are safe).')) return;
                try {
                    const starter = Number(getIdentity()) === 2 ? 2 : 1;
                    await supabase.from(RELAY_STATE_TABLE).upsert({ id: 1, image_url: null, storage_path: null, turn: starter,
                        last_editor: null, updated_at: new Date().toISOString() });
                    relayState = { id: 1, image_url: null, turn: starter };
                    relayEngine.reset();
                    renderRelayStatus();
                    showToast('Fresh piece started 🤍');
                } catch (e) { console.error(e);
                    showToast('Could not start over.', { type: 'error' }); }
            });
            relayFinishBtn.addEventListener('click', async() => {
                if (!getIdentity()) { showIdentityPicker();
                    return; }
                if (!supabase) { showToast('Connect Supabase before saving doodles.', { type: 'error' });
                    return; }
                if (relayBusy) return;
                relayBusy = true;
                relayFinishBtn.disabled = true;
                haptic(15);
                try {
                    const { path, publicUrl: imageUrl } = await uploadRelaySnapshot();
                    const finisher = Number(getIdentity());
                    const vaultReady = !!(typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey());
                    const plainRelayCaption = relayCaption.value.trim() || null;
                    const { error } = await supabase.from(DOODLES_TABLE).insert({ image_url: imageUrl, storage_path:
                        path, caption: vaultReady ? await window.vaultEncryptText(plainRelayCaption) : plainRelayCaption,
                        voice_url: pendingRelayVoice ?
                        pendingRelayVoice.url : null, voice_path: pendingRelayVoice ? pendingRelayVoice.path : null,
                        author: finisher, mode: 'relay', seen_by_j: finisher !== 2, seen_by_m: finisher === 2 });
                    if (error) throw error;
                    const starter = Number(getIdentity()) === 2 ? 2 : 1;
                    await supabase.from(RELAY_STATE_TABLE).upsert({ id: 1, image_url: null, storage_path: null, turn: starter,
                        last_editor: null, updated_at: new Date().toISOString() });
                    relayState = { id: 1, image_url: null, turn: starter };
                    relayEngine.reset();
                    relayCaption.value = '';
                    clearPendingVoice('relay');
                    renderRelayStatus();
                    showToast('Relay piece pinned! 🎉 A fresh canvas is ready for the next one.');
                    loadDoodles();
                } catch (err) {
                    console.error(err);
                    showToast('Could not save doodle. Check the doodles bucket and SQL setup.', { type: 'error' });
                } finally { relayBusy = false;
                    relayFinishBtn.disabled = false; }
            });

            let doodleViewOpen = false; // true while solo/duet/relay is showing (vs the mode chooser)
            function showDoodleModeChooser() {
                doodleViewOpen = false;
                doodleModeChooser.classList.remove('hidden');
                doodleSoloView.classList.add('hidden');
                doodleDuetView.classList.add('hidden');
                doodleRelayView.classList.add('hidden');
                doodlesGalleryArea.classList.add('hidden');
                if (currentOpenScope === 'doodles') setMyActivity(SCOPE_ACTIVITY_LABELS.doodles);
                resetDoodleCanvasOverlays();
                doodleFullscreen.exit();
                duetDoodleFullscreen.exit();
                relayDoodleFullscreen.exit();
                updateDoodleModeBadges();
            }

            function openDoodleSolo() {
                doodleViewOpen = true;
                doodleModeChooser.classList.add('hidden');
                doodleDuetView.classList.add('hidden');
                doodleRelayView.classList.add('hidden');
                doodleSoloView.classList.remove('hidden');
                doodlesGalleryArea.classList.remove('hidden');
                currentDoodleMode = 'solo';
                doodlesGridLabel.textContent = 'Solo doodles';
                knownDoodleIds = null;
                setMyActivity('drawing a solo doodle');
                resetDoodleCanvasOverlays();
                soloEngine.setupCanvas();
                if (!soloOverlayHandler) {
                    soloOverlayHandler = setupDoodleCanvasOverlay('doodleCanvasWrap', 'doodleCanvasOverlay',
                        'doodleCanvas', () => { soloEngine.setupCanvas(); });
                } else { soloOverlayHandler.deactivateCanvas(); }
                if (!doodlesLoaded) { doodlesLoaded = true;
                    loadDoodles(); } else { renderDoodlesFiltered(); }
            }

            function openDoodleDuet() {
                doodleViewOpen = true;
                doodleModeChooser.classList.add('hidden');
                doodleSoloView.classList.add('hidden');
                doodleRelayView.classList.add('hidden');
                doodleDuetView.classList.remove('hidden');
                doodlesGalleryArea.classList.remove('hidden');
                currentDoodleMode = 'duet';
                doodlesGridLabel.textContent = 'Duet doodles';
                knownDoodleIds = null;
                setMyActivity('drawing in Duet doodles');
                resetDoodleCanvasOverlays();
                duetEngine.setupCanvas();
                if (!duetOverlayHandler) {
                    duetOverlayHandler = setupDoodleCanvasOverlay('duetDoodleCanvasWrap', 'duetDoodleCanvasOverlay',
                        'duetDoodleCanvas', () => { duetEngine.setupCanvas(); });
                } else { duetOverlayHandler.deactivateCanvas(); }
                startDuetChannel();
                if (!doodlesLoaded) { doodlesLoaded = true;
                    loadDoodles(); } else { renderDoodlesFiltered(); }
            }

            function openDoodleRelay() {
                doodleViewOpen = true;
                doodleModeChooser.classList.add('hidden');
                doodleSoloView.classList.add('hidden');
                doodleDuetView.classList.add('hidden');
                doodleRelayView.classList.remove('hidden');
                doodlesGalleryArea.classList.remove('hidden');
                currentDoodleMode = 'relay';
                doodlesGridLabel.textContent = 'Relay doodles';
                knownDoodleIds = null;
                setMyActivity('taking their turn in Relay doodles');
                resetDoodleCanvasOverlays();
                relayEngine.setupCanvas();
                if (!relayOverlayHandler) {
                    relayOverlayHandler = setupDoodleCanvasOverlay('relayDoodleCanvasWrap',
                        'relayDoodleCanvasOverlay', 'relayDoodleCanvas', () => { relayEngine.setupCanvas(); });
                } else { relayOverlayHandler.deactivateCanvas(); }
                startRelayRealtime();
                loadRelayState();
                if (!doodlesLoaded) { doodlesLoaded = true;
                    loadDoodles(); } else { renderDoodlesFiltered(); }
            }
            chooseDoodleSolo.addEventListener('click', openDoodleSolo);
            chooseDoodleDuet.addEventListener('click', openDoodleDuet);
            chooseDoodleRelay.addEventListener('click', openDoodleRelay);
            document.querySelectorAll('.doodle-mode-back').forEach(b => b.addEventListener('click', showDoodleModeChooser));
            doodlesToggleBtn.addEventListener('click', () => {
                const opening = doodlesWall.classList.contains('hidden');
                closeFeatureMenuInstantly();
                if (opening) {
                    doodlesWall.classList.remove('hidden');
                    notesWall.classList.add('hidden');
                    showDoodleModeChooser();
                    scrollToSection(doodlesWall);
                    enterScope('doodles');
                    if (!doodlesLoaded) { doodlesLoaded = true;
                        loadDoodles(); }
                    ensureSectionBackable();
                } else {
                    backableClose('section');
                }
            });
            doodlesCloseBtn.addEventListener('click', () => backableClose('section'));
            notesToggleBtn.addEventListener('click', () => doodlesWall.classList.add('hidden'));
            doodlesFavFilterBtn.addEventListener('click', () => {
                doodlesFavoritesOnly = !doodlesFavoritesOnly;
                doodlesFavFilterBtn.classList.toggle('active', doodlesFavoritesOnly);
                doodlesFavFilterBtn.textContent = doodlesFavoritesOnly ? '♥ Showing favorites' : '♡ Favorites only';
                haptic(8);
                renderDoodlesFiltered();
            });
            let doodleSearchTimer;
            doodlesSearchInput.addEventListener('input', () => {
                clearTimeout(doodleSearchTimer);
                doodleSearchTimer = setTimeout(() => { doodlesSearchQuery = doodlesSearchInput.value;
                    renderDoodlesFiltered(); }, 250);
            });
            doodlesSortSelect.addEventListener('change', () => {
                doodlesSortMode = doodlesSortSelect.value;
                renderDoodlesFiltered();
            });
            let doodlesReloadPending = false;

            function flushPendingDoodleReload() {
                if (doodlesReloadPending) { doodlesReloadPending = false;
                    setTimeout(() => { if (!isDoodleFieldFocused()) loadDoodles(); }, 150); }
            }

            function startDoodlesRealtime() {
                if (!supabase || doodlesRealtimeStarted) return;
                doodlesRealtimeStarted = true;
                supabase.channel('doodles-wall').on('postgres_changes', { event: '*', schema: 'public',
                    table: DOODLES_TABLE }, () => {
                    if (!doodlesLoaded) return;
                    if (isDoodleFieldFocused()) { doodlesReloadPending = true; return; }
                    loadDoodles();
                }).subscribe();
            }
            startDoodlesRealtime();

            /* ─── Extras ─── */
            const MOODS_TABLE = 'daily_moods',
                CAPSULES_TABLE = 'time_capsules',
                BUCKET_LIST_TABLE = 'bucket_list';
            const CALENDAR_MOODS = ['😊', '🥰', '🥴', '😢', '😤', '😴', '🫩'];
            const moodsToggleBtn = document.getElementById('moodsToggleBtn'),
                capsulesToggleBtn = document.getElementById('capsulesToggleBtn'),
                bucketToggleBtn = document.getElementById('bucketToggleBtn'),
                constellationToggleBtn = document.getElementById('constellationToggleBtn'),
                gamesToggleBtn = document.getElementById('gamesToggleBtn');
            const moodsWall = document.getElementById('moodsWall'),
                capsulesWall = document.getElementById('capsulesWall'),
                bucketWall = document.getElementById('bucketWall'),
                constellationWall = document.getElementById('constellationWall'),
                gamesWall = document.getElementById('gamesWall');
            const calendarMoodPicker = document.getElementById('calendarMoodPicker'),
                moodCalendar = document.getElementById('moodCalendar'),
                calendarTitle = document.getElementById('calendarTitle');
            const moodAuthorToggle = document.getElementById('moodAuthorToggle'),
                capsuleAuthorToggle = document.getElementById('capsuleAuthorToggle'),
                bucketAuthorToggle = document.getElementById('bucketAuthorToggle'),
                calendarPrev = document.getElementById('calendarPrev'),
                calendarNext = document.getElementById('calendarNext');
            /* Keeps a centered popover from spilling past the edge of the
               viewport on wide/desktop screens, where the trigger button
               can end up sitting well off-center within its row (e.g.
               the last button in a wrapped row). Measures the popover
               post-layout and nudges it back in bounds via a CSS
               custom property rather than fighting the centering
               transform directly. */
            function keepPopoverInViewport(popoverEl) {
                /* Computed from layout-box geometry (offsetWidth/
                   offsetHeight + the trigger's own rect) instead of the
                   popover's own getBoundingClientRect(). That matters:
                   the popover's rect reflects wherever its opening
                   transition (scale .96→1) has animated to AT THE
                   INSTANT this runs — measuring it right after toggling
                   .open could catch it still mid-transition and
                   undershoot the correction, which is exactly what
                   caused a visible "opens cut off, then snaps into
                   place a beat later" flicker. offsetWidth/offsetHeight
                   aren't affected by transform, so they give the
                   popover's true final size immediately and don't
                   depend on the transition timing at all — so this can
                   run synchronously and the correction is already
                   baked in before the very first paint, with nothing
                   left to visibly snap into place. */
                const anchor = popoverEl.parentElement;
                const anchorRect = anchor.getBoundingClientRect();
                const w = popoverEl.offsetWidth, h = popoverEl.offsetHeight;
                const margin = 12;
                const centerX = anchorRect.left + anchorRect.width / 2;
                const left = centerX - w / 2, right = centerX + w / 2;
                let shift = 0;
                if (left < margin) shift = margin - left;
                else if (right > window.innerWidth - margin) shift = (window.innerWidth - margin) - right;
                popoverEl.style.setProperty('--popover-shift', shift + 'px');

                /* Vertical: this only ever anchored below the trigger
                   (top: calc(100% + gap)), so scrolling the trigger row
                   lower on screen before opening it could push the
                   popover's bottom edge past the visible viewport — cut
                   off exactly like the horizontal overflow, just on the
                   other axis. Pull it back up by however much it
                   overflows the bottom (never past the top either). */
                const gap = 9; // matches `top: calc(100% + .55rem)`
                const top = anchorRect.bottom + gap, bottom = top + h;
                let vshift = 0;
                const bottomOverflow = bottom - (window.innerHeight - margin);
                if (bottomOverflow > 0) {
                    vshift = -bottomOverflow;
                    const newTop = top + vshift;
                    if (newTop < margin) vshift += (margin - newTop);
                }
                popoverEl.style.setProperty('--popover-vshift', vshift + 'px');
            }

            const featureMenu = document.getElementById('featureMenu'),
                featureMenuBtn = document.getElementById('featureMenuBtn'),
                featureMenuPopover = document.getElementById('featureMenuPopover');
            const featureMenuRow = featureMenu.closest('.secondary-row');

            /* "Little things" and "Games & More" live in the same
               .secondary-row, so their spacing-reservation used to each
               blindly set/clear that shared row's marginBottom — whichever
               menu's open/close handler ran last (including the OTHER
               menu's "click outside to close" listener, which fires on
               every click anywhere else on the page) would stomp on the
               other's reservation. That's what made the open popover
               appear to float "fixed" on top of the memories/photos below
               instead of pushing them down: the space it needed had just
               been erased by the other menu's listener a moment earlier.
               Routing both through one shared calculation — the max height
               of whichever of these menus is currently open — fixes that. */
            function updateSharedMenuSpacing() {
                if (!featureMenuRow) return;
                let needed = 0;
                if (featureMenu.classList.contains('open')) {
                    needed = Math.max(needed, featureMenuPopover.scrollHeight + 20);
                }
                if (gamesMoreMenu.classList.contains('open')) {
                    needed = Math.max(needed, gamesMoreMenuPopover.scrollHeight + 20);
                }
                // The photo-sort dropdown lives in this same shared row
                // (see the fixed 172px fallback in CSS via
                // .secondary-row:has(.photo-sort-menu.open)) — routing it
                // through this same calculation means opening it can't
                // have its space reservation silently cleared by this
                // function running afterwards for one of the other two
                // menus, and it gets sized to its real content instead
                // of a guessed constant.
                const sortMenuEl = document.getElementById('photoSortMenu');
                if (sortMenuEl && sortMenuEl.classList.contains('open')) {
                    const sortPopoverEl = sortMenuEl.querySelector('.photo-sort-popover');
                    if (sortPopoverEl) needed = Math.max(needed, sortPopoverEl.scrollHeight + 20);
                }
                featureMenuRow.style.marginBottom = needed ? needed + 'px' : '';
            }
            const updateFeatureMenuSpacing = updateSharedMenuSpacing;
            window.addEventListener('resize', () => { if (featureMenu.classList.contains('open')) {
                    updateFeatureMenuSpacing();
                    keepPopoverInViewport(featureMenuPopover);
                } });
            const capsuleForm = document.getElementById('capsuleForm'),
                capsuleDate = document.getElementById('capsuleDate'),
                capsuleMessage = document.getElementById('capsuleMessage'),
                capsuleList = document.getElementById('capsuleList');
            const capsuleDateDisplay = document.getElementById('capsuleDateDisplay');

            function updateCapsuleDateDisplay() {
                if (capsuleDate.value) {
                    const [y, m, d] = capsuleDate.value.split('-');
                    capsuleDateDisplay.textContent = `${d}-${m}-${y}`;
                    capsuleDateDisplay.classList.add('has-value');
                } else {
                    capsuleDateDisplay.textContent = 'dd - mm - yyyy';
                    capsuleDateDisplay.classList.remove('has-value');
                }
            }
            capsuleDate.addEventListener('input', updateCapsuleDateDisplay);
            capsuleDate.addEventListener('change', updateCapsuleDateDisplay);
            updateCapsuleDateDisplay();
            const bucketForm = document.getElementById('bucketForm'),
                bucketInput = document.getElementById('bucketInput'),
                bucketList = document.getElementById('bucketList'),
                constellationSky = document.getElementById('constellationSky');
            const specialDaysWall = document.getElementById('specialDaysWall'),
                specialDaysToggleBtn = document.getElementById('specialDaysToggleBtn'),
                specialDayList = document.getElementById('specialDayList');
            let selectedCalendarMood = CALENDAR_MOODS[0],
                allMoods = [],
                allCapsules = [],
                allBucketItems = [],
                extrasRealtimeStarted = false;
            let moodAuthor = localStorage.getItem('ourLittleUniverseMoodAuthor') === '2' ? '2' : '1',
                capsuleAuthor = localStorage.getItem('ourLittleUniverseCapsuleAuthor') === '2' ? '2' : '1',
                bucketAuthor = localStorage.getItem('ourLittleUniverseBucketAuthor') === '2' ? '2' : '1';
            let calendarCursor = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
            const extrasWalls = [moodsWall, capsulesWall, bucketWall, constellationWall, gamesWall, specialDaysWall];

            function closeFeatureMenu() {
                featureMenu.classList.remove('open');
                featureMenuBtn.setAttribute('aria-expanded', 'false');
                updateFeatureMenuSpacing();
            }
            featureMenuBtn.addEventListener('click', () => {
                const opening = !featureMenu.classList.contains('open');
                featureMenu.classList.toggle('open', opening);
                featureMenuBtn.setAttribute('aria-expanded', String(opening));
                updateFeatureMenuSpacing();
                if (opening) keepPopoverInViewport(featureMenuPopover);
            });
            featureMenu.addEventListener('click', (e) => { if (e.target.closest('#featureMenuPopover button'))
                    closeFeatureMenu(); });
            document.addEventListener('click', (e) => { if (!featureMenu.contains(e.target)) closeFeatureMenu(); });
            document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeFeatureMenu(); });

            /* "Games & More" — a second, parallel dropdown split out of
               the original "Little things" menu (which had grown too
               long). Same open/close/outside-click/Escape pattern,
               same shared CSS classes, its own IDs. The buttons that
               moved into it (games/magic wand/diary/photobooth/special
               days) keep their own existing click handlers elsewhere
               untouched — only which popover contains the trigger
               button changed, not how the button itself behaves. */
            const gamesMoreMenu = document.getElementById('gamesMoreMenu'),
                gamesMoreMenuBtn = document.getElementById('gamesMoreMenuBtn'),
                gamesMoreMenuPopover = document.getElementById('gamesMoreMenuPopover');
            const gamesMoreMenuRow = gamesMoreMenu.closest('.secondary-row');
            const updateGamesMoreMenuSpacing = updateSharedMenuSpacing;
            function closeGamesMoreMenu() {
                gamesMoreMenu.classList.remove('open');
                gamesMoreMenuBtn.setAttribute('aria-expanded', 'false');
                updateGamesMoreMenuSpacing();
            }
            gamesMoreMenuBtn.addEventListener('click', () => {
                const opening = !gamesMoreMenu.classList.contains('open');
                gamesMoreMenu.classList.toggle('open', opening);
                gamesMoreMenuBtn.setAttribute('aria-expanded', String(opening));
                updateGamesMoreMenuSpacing();
                if (opening) keepPopoverInViewport(gamesMoreMenuPopover);
            });
            gamesMoreMenu.addEventListener('click', (e) => { if (e.target.closest('#gamesMoreMenuPopover button'))
                    closeGamesMoreMenu(); });
            document.addEventListener('click', (e) => { if (!gamesMoreMenu.contains(e.target)) closeGamesMoreMenu(); });
            document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeGamesMoreMenu(); });
            window.addEventListener('resize', () => { if (gamesMoreMenu.classList.contains('open')) {
                    updateGamesMoreMenuSpacing();
                    keepPopoverInViewport(gamesMoreMenuPopover);
                } });

            function closeFeatureMenuInstantly() {
                if (featureMenuRow) {
                    featureMenuRow.style.transition = 'none';
                    featureMenuRow.style.marginBottom = '';
                    void featureMenuRow.offsetHeight;
                    featureMenuRow.style.transition = '';
                }
                featureMenu.classList.remove('open');
                featureMenuBtn.setAttribute('aria-expanded', 'false');
            }

            function scrollToSection(el) {
                if (!el) return;
                requestAnimationFrame(() => {
                    requestAnimationFrame(() => {
                        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    });
                });
            }

            function closeExtras() {
                extrasWalls.forEach(w => w.classList.add('hidden'));
                if (currentOpenScope && currentOpenScope !== 'notes' && currentOpenScope !== 'doodles') leaveScope();
            }

            // Only one of notes / doodles / an "extras" wall is ever
            // visible at once (each opening path already force-hides
            // the others), so a single shared backable slot covers all
            // of them — closing just means "hide whichever of these is
            // currently showing," regardless of which one that is.
            function closeOpenSection() {
                const doodlesWasOpen = !doodlesWall.classList.contains('hidden');
                notesWall.classList.add('hidden');
                doodlesWall.classList.add('hidden');
                if (doodlesWasOpen) resetDoodleCanvasOverlays();
                extrasWalls.forEach(w => w.classList.add('hidden'));
                if (currentOpenScope) leaveScope();
            }
            // Doodles gets one extra level of "back": if a specific
            // view (solo/duet/relay) is open, the first back press
            // just returns to the mode chooser — the whole section
            // only closes on a second press, once the chooser itself
            // is what's showing. Every other "extras" wall closes in
            // one press, same as before.
            function closeOpenSectionOrDoodleView() {
                if (doodleViewOpen) {
                    showDoodleModeChooser();
                    openBackable('section', closeOpenSectionOrDoodleView);
                } else {
                    closeOpenSection();
                }
            }
            function ensureSectionBackable() {
                if (!backableStack.some(e => e.name === 'section')) openBackable('section',
                    closeOpenSectionOrDoodleView);
            }

            function openExtra(wall, scope) {
                closeFeatureMenuInstantly();
                closeExtras();
                notesWall.classList.add('hidden');
                doodlesWall.classList.add('hidden');
                wall.classList.remove('hidden');
                scrollToSection(wall);
                if (scope) enterScope(scope);
                ensureSectionBackable();
            }
            const littleThingsWalls = [doodlesWall, moodsWall, capsulesWall, bucketWall, constellationWall, gamesWall,
                specialDaysWall
            ];

            function openLittleThing(index) {
                const wall = littleThingsWalls[(index + littleThingsWalls.length) % littleThingsWalls.length];
                if (wall === doodlesWall) {
                    if (currentOpenScope && currentOpenScope !== 'doodles') leaveScope();
                    closeExtras();
                    notesWall.classList.add('hidden');
                    doodlesWall.classList.remove('hidden');
                    showDoodleModeChooser();
                    scrollToSection(doodlesWall);
                    if (!doodlesLoaded) { doodlesLoaded = true;
                        loadDoodles(); }
                    enterScope('doodles');
                    ensureSectionBackable();
                } else {
                    let scope = null;
                    if (wall === moodsWall) scope = 'mood';
                    else if (wall === capsulesWall) scope = 'capsules';
                    else if (wall === bucketWall) scope = 'bucket';
                    openExtra(wall, scope);
                    if (wall === moodsWall) loadMoods();
                    if (wall === capsulesWall) loadCapsules();
                    if (wall === bucketWall) loadBucket();
                    if (wall === constellationWall) renderConstellation();
                    if (wall === gamesWall) showGameChooser();
                    if (wall === specialDaysWall) renderSpecialDays();
                }
            }
            littleThingsWalls.forEach((wall, index) => {
                const header = wall.querySelector('.notes-header');
                if (!header) return;
                const nav = document.createElement('div');
                nav.className = 'little-things-nav';
                nav.setAttribute('aria-label', 'Browse Little things');
                nav.innerHTML =
                    '<button type="button" aria-label="Previous Little thing">‹</button><button type="button" aria-label="Next Little thing">›</button>';
                const [previous, next] = nav.querySelectorAll('button');
                previous.addEventListener('click', () => openLittleThing(index - 1));
                next.addEventListener('click', () => openLittleThing(index + 1));
                header.appendChild(nav);
            });
            CALENDAR_MOODS.forEach(m => {
                const b = document.createElement('button');
                b.type = 'button';
                b.textContent = m;
                b.classList.toggle('active', m === selectedCalendarMood);
                b.addEventListener('click', () => {
                    selectedCalendarMood = m;
                    calendarMoodPicker.querySelectorAll('button').forEach(x => x.classList.toggle('active', x
                        .textContent === m));
                });
                calendarMoodPicker.appendChild(b);
            });
            calendarMoodPicker.insertAdjacentHTML('beforeend', customEmojiPickerHtml(null, CALENDAR_MOODS));
            const calendarCustomEmojiInput = calendarMoodPicker.querySelector('.reaction-plus-input');
            const calendarCustomEmojiBtn = calendarMoodPicker.querySelector('.reaction-plus-btn');

            function resetCalendarMoodPicker() {
                selectedCalendarMood = CALENDAR_MOODS[0];
                calendarMoodPicker.querySelectorAll('button').forEach(x => x.classList.toggle('active', x.textContent ===
                    selectedCalendarMood));
                refreshCustomEmojiVisual(calendarMoodPicker, CALENDAR_MOODS, null);
            }
            if (calendarCustomEmojiInput) {
                calendarCustomEmojiInput.addEventListener('input', () => {
                    const val = calendarCustomEmojiInput.value.trim();
                    calendarCustomEmojiInput.value = '';
                    calendarCustomEmojiInput.blur();
                    if (!val) return;
                    selectedCalendarMood = val;
                    calendarMoodPicker.querySelectorAll('button').forEach(x => x.classList.remove('active'));
                    refreshCustomEmojiVisual(calendarMoodPicker, CALENDAR_MOODS, selectedCalendarMood);
                });
            }
            if (calendarCustomEmojiBtn) {
                calendarCustomEmojiBtn.addEventListener('click', () => {
                    const isCustom = selectedCalendarMood && !CALENDAR_MOODS.includes(selectedCalendarMood);
                    if (isCustom) resetCalendarMoodPicker();
                });
            }

            function setExtraAuthor(kind, value) {
                const toggle = kind === 'mood' ? moodAuthorToggle : kind === 'capsule' ? capsuleAuthorToggle :
                    bucketAuthorToggle;
                if (kind === 'mood') { moodAuthor = value;
                    localStorage.setItem('ourLittleUniverseMoodAuthor', value); }
                if (kind === 'capsule') { capsuleAuthor = value;
                    localStorage.setItem('ourLittleUniverseCapsuleAuthor', value); }
                if (kind === 'bucket') { bucketAuthor = value;
                    localStorage.setItem('ourLittleUniverseBucketAuthor', value); }
                toggle.dataset.author = value;
                toggle.setAttribute('aria-label',
                    `Currently posting as By ${value === '2' ? 'M' : 'J'} — tap to switch`);
            }
            [
                ['mood', moodAuthorToggle],
                ['capsule', capsuleAuthorToggle],
                ['bucket', bucketAuthorToggle]
            ].forEach(([kind, toggle]) => {
                toggle.addEventListener('click', () => {
                    const current = kind === 'mood' ? moodAuthor : kind === 'capsule' ? capsuleAuthor :
                        bucketAuthor;
                    setExtraAuthor(kind, current === '1' ? '2' : '1');
                });
                setExtraAuthor(kind, kind === 'mood' ? moodAuthor : kind === 'capsule' ? capsuleAuthor :
                    bucketAuthor);
            });

            function dateKey(d) { return d.toISOString().slice(0, 10); }

            function isPhotoLocked(photo) { return !!(photo.unlockDate && photo.unlockDate > dateKey(new Date())); }
            function isDoodleLocked(d) { return !!(d.unlock_date && d.unlock_date > dateKey(new Date())); }

            function formatUnlockLabel(unlockDate) {
                if (!unlockDate) return '';
                const target = new Date(unlockDate + 'T00:00:00');
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                const days = Math.round((target - today) / 86400000);
                if (days === 1) return 'tomorrow';
                if (days > 1 && days <= 6) return `in ${days} days`;
                return target.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
            }


            /* ─── Period tracker (inside the Mood Calendar) ───
               One shared row in the `period_tracker` table:
                 starts        – days a period really started (confirmed, never in the future)
                 next_override – a day you moved the next mark to that hasn't arrived yet
                 cycle_len / period_len – days between starts / days each period lasts
               Everything on the calendar is derived from that: the next expected start is
               next_override (if you moved it) or last start + cycle length, and the ones after
               it follow every cycle_len days. Moving the mark to a day that has come (or is
               today) confirms it as the new last start, so every later date shifts with it.
               All date maths uses whole-day numbers (UTC midnights), so time zones and
               daylight-saving changes can never move a mark by a day. */
            const PERIOD_TABLE = 'period_tracker',
                PERIOD_CACHE_KEY = 'ourLittleUniversePeriodCache',
                PERIOD_MIN_GAP = 15; // two period starts are never closer than this many days
            const PERIOD_DROP_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6C12 2.6 5.2 10.1 5.2 15a6.8 6.8 0 0013.6 0c0-4.9-6.8-12.4-6.8-12.4z"/></svg>';
            const periodCard = document.getElementById('periodCard'),
                periodTitle = document.getElementById('periodTitle'),
                periodSub = document.getElementById('periodSub'),
                periodBody = document.getElementById('periodBody'),
                periodChip = document.getElementById('periodChip'),
                periodNotice = document.getElementById('periodNotice'),
                periodPanel = document.getElementById('periodPanel');
            let periodData = null, // { starts:[YYYY-MM-DD…], cycle_len, period_len, next_override }
                periodLoaded = false,
                periodOffline = false,
                periodSaving = false,
                periodVersion = 0, // bumps on every successful save, so an old toast's Undo can't wipe out a newer change
                periodPicking = null, // null | 'next' | 'last'
                periodSuggestCycle = 0,
                periodOpen = false; // the options panel under the header

            // This tracker is private to J: M's calendar is the plain mood calendar. (The database enforces it too.)
            const periodAllowed = () => myAuthorNum() === 1;
            const pdPad = (n) => String(n).padStart(2, '0');
            const pdNum = (key) => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
            const pdKey = (num) => new Date(num * 86400000).toISOString().slice(0, 10);
            const pdToday = () => { const n = new Date(); return pdNum(`${n.getFullYear()}-${pdPad(n.getMonth() + 1)}-${pdPad(n.getDate())}`); };
            const pdPretty = (num) => new Date(num * 86400000).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
            const pdClamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

            function periodNorm(row) {
                const ok = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s);
                const starts = [...new Set((row && row.starts || []).map((s) => String(s).slice(0, 10)).filter(ok))].sort();
                const ov = row && row.next_override ? String(row.next_override).slice(0, 10) : null;
                return {
                    starts,
                    cycle_len: pdClamp(Math.round(Number(row && row.cycle_len) || 28), 15, 60),
                    period_len: pdClamp(Math.round(Number(row && row.period_len) || 5), 1, 10),
                    next_override: ov && ok(ov) ? ov : null
                };
            }

            function periodPlan() {
                if (!periodAllowed() || !periodData || !periodData.starts.length) return null;
                const starts = periodData.starts.map(pdNum),
                    last = starts[starts.length - 1];
                let override = periodData.next_override ? pdNum(periodData.next_override) : null;
                if (override != null && override < last + PERIOD_MIN_GAP) override = null; // stale: no longer after the last start
                const cycle = periodData.cycle_len;
                return { starts, last, cycle, len: periodData.period_len, next: override != null ? override : last + cycle, moved: override != null };
            }

            // day key → how that day should look in the visible month
            function periodMarksFor(y, month) {
                const map = new Map(),
                    plan = periodPlan();
                if (!plan) return map;
                const first = pdNum(`${y}-${pdPad(month + 1)}-01`),
                    end = first + new Date(y, month + 1, 0).getDate() - 1,
                    today = pdToday();
                const add = (s, kind) => {
                    for (let i = 0; i < plan.len; i++) {
                        const d = s + i;
                        if (d < first || d > end) continue;
                        const k = pdKey(d);
                        if (map.has(k) && map.get(k).kind === 'confirmed') continue;
                        map.set(k, { kind, start: i === 0, day: i + 1 });
                    }
                };
                plan.starts.forEach((s) => add(s, 'confirmed'));
                add(plan.next, plan.next < today ? 'late' : 'predicted');
                for (let j = 1; j <= 40; j++) {
                    const s = plan.next + j * plan.cycle;
                    if (s > end) break;
                    add(s, 'predicted');
                }
                return map;
            }

            function periodDecorate(button, mark, dayNumber) {
                button.classList.add('period-day', 'period-' + mark.kind);
                let label;
                if (mark.kind === 'confirmed') label = mark.start ? 'Period started' : `Period · day ${mark.day}`;
                else if (mark.kind === 'late') label = mark.start ? 'Expected here — move the mark when it actually starts' : 'Expected window';
                else label = mark.start ? 'Period expected to start' : `Period expected · day ${mark.day}`;
                button.title = label;
                if (mark.start) {
                    button.classList.add('period-start');
                    button.insertAdjacentHTML('beforeend', `<span class="period-drop">${PERIOD_DROP_SVG}</span>`);
                }
                button.insertAdjacentHTML('beforeend', `<span class="period-sr">${label}</span>`);
            }

            function periodCacheWrite() { try { localStorage.setItem(PERIOD_CACHE_KEY, JSON.stringify(periodData)); } catch (e) {} }
            function periodCacheRead() { try { const j = JSON.parse(localStorage.getItem(PERIOD_CACHE_KEY) || 'null'); return j ? periodNorm(j) : null; } catch (e) { return null; } }
            function periodRefresh() { renderPeriodCard(); renderMoodCalendar(); }

            async function loadPeriod() {
                if (!periodAllowed()) { periodData = null; periodLoaded = false; renderPeriodCard(); return; }
                if (!supabase) { periodData = periodCacheRead(); periodOffline = true; periodLoaded = true; periodRefresh(); return; }
                try {
                    const { data, error } = await supabase.from(PERIOD_TABLE).select('*').eq('id', 1).maybeSingle();
                    if (error) throw error;
                    periodData = periodNorm(data || {});
                    periodOffline = false;
                    periodCacheWrite();
                } catch (e) {
                    console.error('Could not load the period tracker:', e);
                    periodData = periodCacheRead();
                    periodOffline = true;
                }
                periodLoaded = true;
                periodRefresh();
            }

            async function periodSave(next) {
                if (!supabase || periodOffline) { showToast('You seem to be offline — the period tracker can\'t be changed right now.', { type: 'error' }); return false; }
                if (periodSaving) return false;
                periodSaving = true;
                renderPeriodCard();
                let ok = false;
                try {
                    const n = periodNorm(next);
                    const { data, error } = await supabase.from(PERIOD_TABLE).upsert({
                        id: 1, starts: n.starts, cycle_len: n.cycle_len, period_len: n.period_len,
                        next_override: n.next_override, updated_by: myAuthorNum()
                    }, { onConflict: 'id' }).select();
                    if (error || !data || !data.length) throw error || new Error('nothing was saved');
                    periodData = periodNorm(data[0]);
                    periodCacheWrite();
                    periodVersion++;
                    ok = true;
                } catch (e) {
                    console.error('Could not save the period tracker:', e);
                    showToast('Could not save that. Please try again.', { type: 'error' });
                }
                periodSaving = false;
                periodRefresh();
                haptic(10);
                return ok;
            }

            function periodValidate(target, d, plan, today) {
                if (target === 'last') {
                    if (d > today) return 'Pick the day the last period actually started — that date is still ahead.';
                    const prev = plan && plan.starts.length > 1 ? plan.starts[plan.starts.length - 2] : null;
                    if (prev != null && d < prev + PERIOD_MIN_GAP) return `That's too close to the start before it (${pdPretty(prev)}).`;
                    return '';
                }
                if (!plan) return '';
                if (d < plan.last + PERIOD_MIN_GAP) return `That's too close to the last period start (${pdPretty(plan.last)}).`;
                if (d > today + 120) return 'That date is too far ahead.';
                return '';
            }

            // target 'next': move/confirm the next mark.  target 'last': correct the last confirmed start.
            async function periodSetStart(target, d) {
                const today = pdToday(),
                    plan = periodPlan(),
                    err = periodValidate(target, d, plan, today);
                if (err) { showToast(err, { type: 'error' }); return false; }
                const before = periodData ? JSON.parse(JSON.stringify(periodData)) : null;
                const nd = periodData ? { ...periodData, starts: [...periodData.starts] } : { starts: [], cycle_len: 28, period_len: 5, next_override: null };
                let suggest = 0;
                if (target === 'last') {
                    if (nd.starts.length) nd.starts[nd.starts.length - 1] = pdKey(d); else nd.starts.push(pdKey(d));
                    if (nd.next_override && pdNum(nd.next_override) < d + PERIOD_MIN_GAP) nd.next_override = null;
                } else if (d <= today) { // it really started: confirm it, and every later date follows from it
                    const gap = plan ? d - plan.last : 0;
                    nd.starts.push(pdKey(d));
                    nd.next_override = null;
                    if (gap >= 18 && gap <= 45 && gap !== nd.cycle_len) suggest = gap;
                } else { // a day that hasn't come yet: just move the expected mark there
                    nd.next_override = pdKey(d);
                }
                nd.starts = nd.starts.slice(-24);
                if (!(await periodSave(nd))) return false;
                periodSuggestCycle = suggest;
                periodOpen = false;
                const savedVersion = periodVersion;
                const np = periodPlan();
                renderPeriodCard();
                const undo = before ? {
                    actionLabel: 'Undo', duration: 7000,
                    onAction: () => {
                        if (periodVersion !== savedVersion) { showToast('That was already replaced by a newer change.'); return; }
                        periodSuggestCycle = 0;
                        periodSave(before);
                    }
                } : { duration: 5000 };
                showToast(target === 'last' ? `Last start set to ${pdPretty(d)} · next expected ${pdPretty(np.next)}` :
                    d <= today ? `Marked ${pdPretty(d)} · next expected ${pdPretty(np.next)}` : `Mark moved to ${pdPretty(d)}`, undo);
                return true;
            }

            function periodStartPick(target) { periodPicking = target; periodOpen = false; periodRefresh(); }
            function periodCancelPick() { if (!periodPicking) return; periodPicking = null; periodRefresh(); }
            async function periodPick(key) {
                const target = periodPicking;
                if (!target || periodSaving) return;
                periodPicking = null;
                renderPeriodCard();
                await periodSetStart(target, pdNum(key));
                renderMoodCalendar();
            }

            function renderPeriodCard() {
                if (!periodCard) return;
                if (!periodAllowed() || !periodLoaded) { periodCard.classList.add('hidden'); return; }
                periodCard.classList.remove('hidden');
                const plan = periodData ? periodPlan() : null,
                    today = pdToday(),
                    off = periodOffline ? ' · offline copy' : '',
                    dis = periodSaving || periodOffline ? ' disabled' : '';
                let title, sub, soon = false, late = false, during = false;
                if (!periodData) { title = 'Couldn\'t load the period tracker'; sub = 'Tap to try again'; }
                else if (!plan) { title = 'Period tracker'; sub = 'Tap to set her last start date'; }
                else {
                    const since = today - plan.last,
                        diff = plan.next - today,
                        moved = plan.moved ? ' · moved by you' : '';
                    if (since >= 0 && since < plan.len) { during = true; soon = true; title = `Period · day ${since + 1} of ${plan.len}`; sub = `Next one expected ${pdPretty(plan.next)}`; }
                    else if (diff > 1) { title = `Next period in ${diff} days`; sub = pdPretty(plan.next) + moved; soon = diff <= 3; }
                    else if (diff === 1) { soon = true; title = 'Next period: tomorrow'; sub = pdPretty(plan.next) + moved; }
                    else if (diff === 0) { soon = true; title = 'Expected today'; sub = 'Mark it when it starts, or move the mark'; }
                    else { soon = true; late = true; const n = -diff; title = `Expected ${n} day${n === 1 ? '' : 's'} ago`; sub = `${pdPretty(plan.next)} · has it started?`; }
                }
                if (periodPicking) periodOpen = false;
                periodCard.classList.toggle('soon', soon && !late);
                periodCard.classList.toggle('late', late);
                periodCard.classList.toggle('open', periodOpen);
                periodChip.setAttribute('aria-expanded', String(periodOpen));
                periodTitle.textContent = title;
                periodSub.textContent = sub + off;

                // slim line under the header: picking instructions, or a one-time cycle suggestion
                let notice = '';
                if (periodPicking) {
                    notice = `<div class="period-pick"><span>${periodPicking === 'last' ? 'Tap the day her last period started' : 'Tap the day it actually started — the dates after it will shift too'}</span><button type="button" class="period-link" data-pa="cancel">Cancel</button></div>`;
                } else if (periodSuggestCycle && plan) {
                    notice = `<div class="period-suggest"><span>That cycle was ${periodSuggestCycle} days.</span><button type="button" class="period-chipbtn" data-pa="suggest"${dis}>Use ${periodSuggestCycle} days</button><button type="button" class="period-x" data-pa="dismiss" aria-label="Dismiss">✕</button></div>`;
                }
                periodNotice.innerHTML = notice;

                // everything else lives in the panel that opens when you tap the header
                const I = {
                    check: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M8 3v4M16 3v4M3.5 10h17M9 15l2 2 4-4"/></svg>',
                    move: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h13M12.5 6.5L18 12l-5.5 5.5"/></svg>'
                };
                let html = '';
                if (!periodData) {
                    html = `<div class="period-tiles single"><button type="button" class="period-tile primary" data-pa="retry">Try again</button></div>`;
                } else if (!plan) {
                    html = `<div class="period-tiles single"><button type="button" class="period-tile primary" data-pa="setup"${dis}>${I.check}Pick the start date</button></div>`;
                } else {
                    html += `<div class="period-tiles${during ? ' single' : ''}">`;
                    if (!during) html += `<button type="button" class="period-tile primary" data-pa="today"${dis}>${I.check}Started today</button>`;
                    html += `<button type="button" class="period-tile" data-pa="move"${dis}>${I.move}Move the mark</button></div>`;
                    html += `<div class="period-group">
                        <div class="period-row"><span>Cycle length</span><span class="period-step"><button type="button" data-pa="cycle-"${dis} aria-label="Shorter cycle">−</button><b>${plan.cycle} days</b><button type="button" data-pa="cycle+"${dis} aria-label="Longer cycle">+</button></span></div>
                        <div class="period-row"><span>Period lasts</span><span class="period-step"><button type="button" data-pa="len-"${dis} aria-label="Fewer days">−</button><b>${plan.len} days</b><button type="button" data-pa="len+"${dis} aria-label="More days">+</button></span></div>
                    </div>`;
                    html += `<div class="period-links"><button type="button" class="period-link" data-pa="fixlast"${dis}>Fix last start date</button>${plan.moved ? `<button type="button" class="period-link" data-pa="resetmark"${dis}>Back to automatic</button>` : ''}${plan.starts.length > 1 ? `<button type="button" class="period-link" data-pa="undo"${dis}>Remove last start</button>` : ''}</div>`;
                    html += `<p class="period-legend"><span class="period-lg"><i class="period-key predicted"></i>expected</span><span class="period-lg"><i class="period-key confirmed"></i>confirmed</span><span class="period-lg"><i class="period-key late"></i>waiting to be confirmed</span></p>`;
                }
                periodBody.innerHTML = html;
                periodPanel.inert = !periodOpen; // closed panel: nothing in it can be tabbed to
                periodPanel.setAttribute('aria-hidden', String(!periodOpen));
            }

            if (periodCard) periodCard.addEventListener('click', async (e) => {
                if (e.target.closest('#periodChip')) {
                    if (periodPicking) return;
                    periodOpen = !periodOpen;
                    return renderPeriodCard();
                }
                const b = e.target.closest('[data-pa]');
                if (!b || b.disabled) return;
                const act = b.dataset.pa,
                    plan = periodPlan();
                if (act === 'cancel') return periodCancelPick();
                if (act === 'retry') return loadPeriod();
                if (act === 'setup' || act === 'fixlast') return periodStartPick('last');
                if (act === 'move') return periodStartPick('next');
                if (act === 'today') { periodOpen = false; return periodSetStart('next', pdToday()); }
                if (act === 'dismiss') { periodSuggestCycle = 0; return renderPeriodCard(); }
                if (!plan) return;
                const base = { ...periodData, starts: [...periodData.starts] };
                if (act === 'suggest') { const v = periodSuggestCycle; periodSuggestCycle = 0; return periodSave({ ...base, cycle_len: v }); }
                if (act === 'cycle-' || act === 'cycle+') return periodSave({ ...base, cycle_len: pdClamp(plan.cycle + (act === 'cycle+' ? 1 : -1), 15, 60) });
                if (act === 'len-' || act === 'len+') return periodSave({ ...base, period_len: pdClamp(plan.len + (act === 'len+' ? 1 : -1), 1, 10) });
                if (act === 'resetmark') return periodSave({ ...base, next_override: null });
                if (act === 'undo' && base.starts.length > 1) { base.starts.pop(); base.next_override = null; periodSuggestCycle = 0; return periodSave(base); }
            });
            document.addEventListener('keydown', (e) => {
                if (e.key !== 'Escape') return;
                if (periodPicking) periodCancelPick();
                else if (periodOpen) { periodOpen = false; renderPeriodCard(); }
            });

            function renderMoodCalendar() {
                const now = new Date(),
                    y = calendarCursor.getFullYear(),
                    month = calendarCursor.getMonth(),
                    first = new Date(y, month, 1),
                    last = new Date(y, month + 1, 0),
                    today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
                calendarTitle.textContent = calendarCursor.toLocaleDateString(undefined, { month: 'long',
                    year: 'numeric' });
                moodCalendar.classList.toggle('period-picking', !!periodPicking);
                const periodMarks = periodMarksFor(y, month);
                moodCalendar.innerHTML = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(x =>
                    `<span class="calendar-weekday">${x}</span>`).join('');
                for (let i = 0; i < first.getDay(); i++) moodCalendar.insertAdjacentHTML('beforeend',
                    '<span class="calendar-day empty"></span>');
                for (let day = 1; day <= last.getDate(); day++) {
                    const key =
                        `${y}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`,
                        entries = allMoods.filter(m => m.mood_date === key),
                        b = document.createElement('button');
                    b.type = 'button';
                    b.className = 'calendar-day' + (key === today ? ' today' : '');
                    b.dataset.date = key;
                    let inner = `${day}`;
                    let dayIsNew = false;
                    if (entries.length) {
                        inner += `<span class="day-moods">`;
                        const sorted = [...entries].sort((a, b) => (a.author || 1) - (b.author || 1));
                        sorted.forEach(e => {
                            inner +=
                                `<span class="day-mood author-${e.author || 1}">${escapeHtml(e.mood)}</span>`;
                            if (Number(e.author || 1) === otherAuthorNum() && e.created_at && e.created_at >
                                lastSeenFor('mood')) dayIsNew = true;
                        });
                        inner += `</span>`;
                    }
                    b.innerHTML = inner;
                    const periodMark = periodMarks.get(key);
                    if (periodMark) periodDecorate(b, periodMark, day);
                    if (dayIsNew) { const tag = document.createElement('span');
                        tag.className = 'new-item-cloud';
                        tag.textContent = 'NEW';
                        b.appendChild(tag); }
                    b.addEventListener('click', () => { if (periodPicking) periodPick(key); else saveCalendarMood(key); });
                    moodCalendar.appendChild(b);
                }
            }

            async function loadMoods() {
                loadPeriod();
                if (!supabase) return;
                try {
                    const { data, error } = await supabase.from(MOODS_TABLE).select('*');
                    if (error) throw error;
                    allMoods = data || [];
                    renderMoodCalendar();
                } catch (e) {
                    console.error(e);
                    showToast('Could not load moods. Run the extras SQL setup first.', { type: 'error' });
                }
            }

            async function saveCalendarMood(mood_date) {
                if (!supabase) return;
                const usedCustomMood = selectedCalendarMood && !CALENDAR_MOODS.includes(selectedCalendarMood);
                const existing = allMoods.find(x => x.mood_date === mood_date && String(x.author || 1) === moodAuthor);
                if (existing && existing.mood === selectedCalendarMood) {
                    const { error } = await supabase.from(MOODS_TABLE).delete().eq('mood_date', mood_date).eq('author',
                        Number(moodAuthor));
                    if (error) { console.error('Could not unpin mood:', error);
                        showToast('Could not unpin that mood.', { type: 'error' }); return; }
                    allMoods = allMoods.filter(x => x !== existing);
                    renderMoodCalendar();
                    if (usedCustomMood) resetCalendarMoodPicker();
                    haptic(10);
                    return;
                }
                const item = { mood_date, mood: selectedCalendarMood, author: Number(moodAuthor) };
                const request = existing ? supabase.from(MOODS_TABLE).update({ mood: item.mood }).eq('mood_date',
                    mood_date).eq('author', item.author) : supabase.from(MOODS_TABLE).insert(item);
                const { error } = await request;
                if (error) { console.error('Could not save mood:', error);
                    showToast('Could not save that mood.', { type: 'error' }); return; }
                const i = allMoods.findIndex(x => x.mood_date === mood_date && String(x.author || 1) === moodAuthor);
                if (i > -1) allMoods[i] = { ...allMoods[i], ...item };
                else allMoods.push(item);
                renderMoodCalendar();
                if (usedCustomMood) resetCalendarMoodPicker();
                haptic(10);
            }
            calendarPrev.addEventListener('click', () => {
                calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() - 1, 1);
                renderMoodCalendar();
            });
            calendarNext.addEventListener('click', () => {
                calendarCursor = new Date(calendarCursor.getFullYear(), calendarCursor.getMonth() + 1, 1);
                renderMoodCalendar();
            });

            function renderCapsules() {
                capsuleList.innerHTML = '';
                if (!allCapsules.length) {
                    capsuleList.innerHTML = '<li class="capsule-item locked">No time capsules yet — seal the first one.</li>';
                    return;
                }
                const today = dateKey(new Date());
                allCapsules.forEach(c => {
                    const unlocked = c.unlock_date <= today,
                        li = document.createElement('li');
                    li.className = 'capsule-item' + (unlocked ? '' : ' locked');
                    const by = `By ${String(c.author||1) === '2' ? 'M' : 'J'}`;
                    li.innerHTML =
                        `${unlocked ? `${escapeHtml(c.message)}<span class="capsule-date">${by} · Opened ${new Date(c.unlock_date + 'T00:00:00').toLocaleDateString()}</span>` : `🔒 ${by}'s capsule · sealed until ${new Date(c.unlock_date + 'T00:00:00').toLocaleDateString()}`}<button class="capsule-remove" type="button" aria-label="Delete this time capsule" title="Delete capsule">✕</button>`;
                    li.querySelector('.capsule-remove').addEventListener('click', async() => {
                        if (!confirm('Delete this time capsule? This cannot be undone.')) return;
                        const { error } = await supabase.from(CAPSULES_TABLE).delete().eq('id', c.id);
                        if (error) { console.error(error);
                            showToast('Could not delete that capsule.', { type: 'error' }); return; }
                        allCapsules = allCapsules.filter(item => item.id !== c.id);
                        renderCapsules();
                        showToast('Time capsule deleted.');
                    });
                    wireNewItemCloud(li, c, {
                        seenField: `seen_by_${myFieldSuffix()}`,
                        scope: 'capsules',
                        onMarkSeen: () => {
                            const col = `seen_by_${myFieldSuffix()}`;
                            c[col] = true;
                            if (supabase) supabase.from(CAPSULES_TABLE).update({ [col]: true }).eq('id', c.id).then(
                                () => {});
                        }
                    });
                    capsuleList.appendChild(li);
                });
            }

            async function loadCapsules() {
                if (!supabase) return;
                try {
                    const { data, error } = await supabase.from(CAPSULES_TABLE).select('*').order('unlock_date', { ascending: true });
                    if (error) throw error;
                    const rows = data || [];
                    allCapsules = [];
                    for (const row of rows) {
                        try {
                            row.message = await window.resolveDecryptedText(row.message);
                            allCapsules.push(row);
                        } catch (rowErr) { console.error('Could not decrypt a time capsule', row && row.id, rowErr); }
                    }
                    renderCapsules();
                } catch (e) {
                    console.error(e);
                    showToast('Could not load time capsules.', { type: 'error' });
                }
            }
            capsuleForm.addEventListener('submit', async e => {
                e.preventDefault();
                if (!supabase) return;
                haptic(12);
                const isM = Number(capsuleAuthor) === 2;
                const plainMessage = capsuleMessage.value.trim();
                const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                const { data, error } = await supabase.from(CAPSULES_TABLE).insert({
                    unlock_date: capsuleDate.value,
                    message: vaultReady ? await window.vaultEncryptText(plainMessage) : plainMessage,
                    author: Number(capsuleAuthor),
                    seen_by_j: !isM,
                    seen_by_m: isM
                }).select().single();
                if (error) { showToast('Could not seal that capsule.', { type: 'error' }); return; }
                // We already know the plaintext we just typed — no need
                // to decrypt what this same request just encrypted.
                allCapsules.push({ ...data, message: plainMessage });
                capsuleMessage.value = '';
                capsuleDate.value = '';
                updateCapsuleDateDisplay();
                renderCapsules();
                showToast('Time capsule sealed ✨');
            });

            function renderBucket() {
                bucketList.innerHTML = '';
                if (!allBucketItems.length) {
                    bucketList.innerHTML = '<li class="bucket-item">No wishes yet — add one above.</li>';
                    return;
                }
                allBucketItems.forEach(item => {
                    const li = document.createElement('li');
                    li.className = 'bucket-item' + (item.completed ? ' done' : '');
                    li.innerHTML =
                        `<input type="checkbox" ${item.completed ? 'checked' : ''} aria-label="Mark completed"><span>${escapeHtml(item.item)}</span><small>By ${String(item.author||1) === '2' ? 'M' : 'J'}</small><button class="bucket-remove" type="button" aria-label="Remove wish">✕</button>`;
                    li.querySelector('input').addEventListener('change', async e => {
                        item.completed = e.target.checked;
                        haptic(10);
                        await supabase.from(BUCKET_LIST_TABLE).update({ completed: item.completed }).eq('id',
                            item.id);
                        renderBucket();
                    });
                    li.querySelector('.bucket-remove').addEventListener('click', async() => {
                        await supabase.from(BUCKET_LIST_TABLE).delete().eq('id', item.id);
                        allBucketItems = allBucketItems.filter(x => x.id !== item.id);
                        renderBucket();
                    });
                    wireNewItemCloud(li, item, {
                        seenField: `seen_by_${myFieldSuffix()}`,
                        scope: 'bucket',
                        onMarkSeen: () => {
                            const col = `seen_by_${myFieldSuffix()}`;
                            item[col] = true;
                            if (supabase) supabase.from(BUCKET_LIST_TABLE).update({ [col]: true }).eq('id', item.id)
                                .then(() => {});
                        }
                    });
                    bucketList.appendChild(li);
                });
            }

            async function loadBucket() {
                if (!supabase) return;
                try {
                    const { data, error } = await supabase.from(BUCKET_LIST_TABLE).select('*').order('created_at', { ascending: false });
                    if (error) throw error;
                    const rows = data || [];
                    allBucketItems = [];
                    for (const row of rows) {
                        try {
                            row.item = await window.resolveDecryptedText(row.item);
                            allBucketItems.push(row);
                        } catch (rowErr) { console.error('Could not decrypt a bucket-list item', row && row.id, rowErr); }
                    }
                    renderBucket();
                } catch (e) {
                    console.error(e);
                    showToast('Could not load your bucket list.', { type: 'error' });
                }
            }
            bucketForm.addEventListener('submit', async e => {
                e.preventDefault();
                if (!supabase) return;
                haptic(12);
                const isM = Number(bucketAuthor) === 2;
                const plainItem = bucketInput.value.trim();
                const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                const { data, error } = await supabase.from(BUCKET_LIST_TABLE).insert({
                    item: vaultReady ? await window.vaultEncryptText(plainItem) : plainItem,
                    author: Number(bucketAuthor),
                    seen_by_j: !isM,
                    seen_by_m: isM
                }).select().single();
                if (error) { showToast('Could not add that wish.', { type: 'error' }); return; }
                allBucketItems.unshift({ ...data, item: plainItem });
                bucketInput.value = '';
                renderBucket();
            });

            // One-time migrations for capsules/bucket-list content
            // created before encryption existed — same one-shot pattern
            // as the other features.
            async function migrateCapsulesToEncrypted(onProgress) {
                if (!supabase) return;
                const { data: rows, error } = await supabase.from(CAPSULES_TABLE).select('*');
                if (error) { console.error('Could not load time capsules to encrypt', error); return; }
                const list = rows || [];
                for (let i = 0; i < list.length; i++) {
                    const row = list[i];
                    if (onProgress) onProgress(i + 1, list.length);
                    try {
                        if (row.message) {
                            await supabase.from(CAPSULES_TABLE).update({ message: await window.vaultEncryptText(
                                row.message) }).eq('id', row.id);
                        }
                    } catch (err) { console.error('Could not encrypt time capsule', row.id, err); }
                }
            }
            window.migrateCapsulesToEncrypted = migrateCapsulesToEncrypted;

            async function migrateBucketListToEncrypted(onProgress) {
                if (!supabase) return;
                const { data: rows, error } = await supabase.from(BUCKET_LIST_TABLE).select('*');
                if (error) { console.error('Could not load bucket-list items to encrypt', error); return; }
                const list = rows || [];
                for (let i = 0; i < list.length; i++) {
                    const row = list[i];
                    if (onProgress) onProgress(i + 1, list.length);
                    try {
                        if (row.item) {
                            await supabase.from(BUCKET_LIST_TABLE).update({ item: await window.vaultEncryptText(
                                row.item) }).eq('id', row.id);
                        }
                    } catch (err) { console.error('Could not encrypt bucket-list item', row.id, err); }
                }
            }
            window.migrateBucketListToEncrypted = migrateBucketListToEncrypted;


            function renderConstellation() {
                constellationSky.innerHTML = '';
                if (!photos.length) {
                    const p = document.createElement('p');
                    p.className = 'constellation-empty';
                    p.textContent = 'Pin some memories first, then your sky will fill with stars ✦';
                    constellationSky.appendChild(p);
                    return;
                }
                photos.forEach((p, i) => {
                    const star = document.createElement('button');
                    star.type = 'button';
                    star.className = 'constellation-star';
                    star.style.left = `${15 + ((i * 37) % 70)}%`;
                    star.style.top = `${20 + ((i * 53) % 65)}%`;
                    star.dataset.label = (p.caption || 'A memory').slice(0, 32);
                    star.setAttribute('aria-label', `Open memory ${i + 1}`);
                    star.addEventListener('click', () => { currentList = photos;
                        haptic(10);
                        openLightbox(i); });
                    constellationSky.appendChild(star);
                });
            }
            moodsToggleBtn.addEventListener('click', () => { periodPicking = null; openExtra(moodsWall, 'mood');
                loadMoods(); });
            capsulesToggleBtn.addEventListener('click', () => { openExtra(capsulesWall, 'capsules');
                loadCapsules(); });
            bucketToggleBtn.addEventListener('click', () => { openExtra(bucketWall, 'bucket');
                loadBucket(); });
            constellationToggleBtn.addEventListener('click', () => { openExtra(constellationWall);
                renderConstellation(); });
            gamesToggleBtn.addEventListener('click', () => { openExtra(gamesWall);
                showGameChooser(); });
            specialDaysToggleBtn.addEventListener('click', () => { openExtra(specialDaysWall);
                renderSpecialDays(); });
            document.querySelectorAll('.extras-close').forEach(b => b.addEventListener('click', closeExtras));
            notesToggleBtn.addEventListener('click', closeExtras);
            doodlesToggleBtn.addEventListener('click', closeExtras);

            const SPECIAL_DAYS = [
                { emoji: '🎀', title: "National Girlfriend's Day", blurb: "A little something made just for this day.",
                    unlockDate: '2026-08-01', href: 'for-you.html' },
                { emoji: '💛', title: 'Happy Birthday Mummy', blurb: "A quiet little something made with love, for a very special day.",
                    unlockDate: '2026-11-14', href: 'with-love.html' }
            ];

            function renderSpecialDays() {
                specialDayList.innerHTML = '';
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                SPECIAL_DAYS.forEach(day => {
                    const unlocked = today >= new Date(day.unlockDate + 'T00:00:00');
                    const li = document.createElement('li');
                    li.className = 'special-day-item' + (unlocked ? '' : ' locked');
                    if (unlocked) {
                        li.innerHTML =
                            `<span class="sd-emoji">${day.emoji}</span><span class="sd-info"><span class="sd-title">${day.title}</span><p class="sd-blurb">${day.blurb}</p></span><a class="sd-open" href="${day.href}" target="_blank" rel="noopener">open ✨</a>`;
                    } else {
                        const dateLabel = new Date(day.unlockDate + 'T00:00:00').toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric'
                        });
                        const longDate = new Date(day.unlockDate + 'T00:00:00').toLocaleDateString(undefined, {
                            month: 'long',
                            day: 'numeric'
                        });
                        li.innerHTML =
                            `<span class="sd-emoji">🔒</span><span class="sd-info"><span class="sd-title">a surprise is on the way</span><p class="sd-blurb">opens on ${longDate}</p></span><span class="sd-open">${dateLabel}</span>`;
                    }
                    specialDayList.appendChild(li);
                });
            }

            function startExtrasRealtime() {
                if (!supabase || extrasRealtimeStarted) return;
                extrasRealtimeStarted = true;
                [MOODS_TABLE, CAPSULES_TABLE, BUCKET_LIST_TABLE].forEach(table => supabase.channel(`extras-${table}`)
                    .on('postgres_changes', { event: '*', schema: 'public', table }, () => {
                        if (!moodsWall.classList.contains('hidden') && table === MOODS_TABLE) loadMoods();
                        if (!capsulesWall.classList.contains('hidden') && table === CAPSULES_TABLE) loadCapsules();
                        if (!bucketWall.classList.contains('hidden') && table === BUCKET_LIST_TABLE) loadBucket();
                    }).subscribe());
                supabase.channel('extras-period').on('postgres_changes', { event: '*', schema: 'public', table: PERIOD_TABLE }, () => {
                    if (!moodsWall.classList.contains('hidden') && !periodSaving && periodAllowed()) loadPeriod();
                }).subscribe();
            }
            startExtrasRealtime();

            /* ─── Games ─── */
            const GAME_SCORES_TABLE = 'game_scores',
                TTT_TABLE = 'tictactoe_game',
                CONNECT4_TABLE = 'connect4_game',
                DOTS_BOXES_TABLE = 'dots_boxes_game';
            const gameChooser = document.getElementById('gameChooser'),
                memoryMatchView = document.getElementById('memoryMatchView'),
                tictactoeView = document.getElementById('tictactoeView'),
                connect4View = document.getElementById('connect4View'),
                dotsBoxesView = document.getElementById('dotsBoxesView'),
                truthDareView = document.getElementById('truthDareView'),
                oddColorView = document.getElementById('oddColorView'),
                catchHeartsView = document.getElementById('catchHeartsView'),
                simonView = document.getElementById('simonView'),
                tugOfWarView = document.getElementById('tugOfWarView'),
                reactionRaceView = document.getElementById('reactionRaceView'),
                airHockeyView = document.getElementById('airHockeyView');
            const allGameViews = [memoryMatchView, tictactoeView, connect4View, dotsBoxesView, truthDareView,
                oddColorView, catchHeartsView, simonView, tugOfWarView, reactionRaceView, airHockeyView
            ];
            const chooseMemoryMatch = document.getElementById('chooseMemoryMatch'),
                chooseTicTacToe = document.getElementById('chooseTicTacToe'),
                chooseConnect4 = document.getElementById('chooseConnect4'),
                chooseDotsBoxes = document.getElementById('chooseDotsBoxes'),
                chooseTruthDare = document.getElementById('chooseTruthDare'),
                chooseOddColor = document.getElementById('chooseOddColor'),
                chooseCatchHearts = document.getElementById('chooseCatchHearts'),
                chooseSimon = document.getElementById('chooseSimon'),
                chooseTugOfWar = document.getElementById('chooseTugOfWar'),
                chooseReactionRace = document.getElementById('chooseReactionRace'),
                chooseAirHockey = document.getElementById('chooseAirHockey');
            const tugStatus = document.getElementById('tugStatus'),
                tugMarker = document.getElementById('tugMarker'),
                tugMashBtn = document.getElementById('tugMashBtn'),
                tugTally = document.getElementById('tugTally'),
                tugStartBtn = document.getElementById('tugStartBtn');
            const raceStatus = document.getElementById('raceStatus'),
                raceFlash = document.getElementById('raceFlash'),
                raceScore = document.getElementById('raceScore'),
                raceStartBtn = document.getElementById('raceStartBtn'),
                raceMatchBanner = document.getElementById('raceMatchBanner'),
                raceNewGameBtn = document.getElementById('raceNewGameBtn');
            const memoryGrid = document.getElementById('memoryGrid'),
                memoryMovesEl = document.getElementById('memoryMoves'),
                memoryTimerEl = document.getElementById('memoryTimer'),
                memoryRestartBtn = document.getElementById('memoryRestartBtn'),
                memoryLeaderboard = document.getElementById('memoryLeaderboard'),
                memoryAuthorToggle = document.getElementById('memoryAuthorToggle');
            const memorySizePicker = document.getElementById('memorySizePicker'),
                memorySizeRow = document.getElementById('memorySizeRow'),
                memoryPlayArea = document.getElementById('memoryPlayArea'),
                memoryChangeSizeBtn = document.getElementById('memoryChangeSizeBtn');
            const tttBoard = document.getElementById('tttBoard'),
                tttStatus = document.getElementById('tttStatus'),
                tttResetBtn = document.getElementById('tttResetBtn'),
                tttAuthorToggle = document.getElementById('tttAuthorToggle');

            function showGameChooser() {
                gameChooser.classList.remove('hidden');
                document.querySelectorAll('#gamesWall .game-view').forEach(v => v.classList.add('hidden'));
            }

            function openMemoryMatch() {
                gameChooser.classList.add('hidden');
                allGameViews.forEach(v => v.classList.add('hidden'));
                memoryMatchView.classList.remove('hidden');
                showMemorySizePicker();
            }

            function openTicTacToe() {
                gameChooser.classList.add('hidden');
                allGameViews.forEach(v => v.classList.add('hidden'));
                tictactoeView.classList.remove('hidden');
                loadTicTacToe();
                startTttRealtime();
            }

            function openConnect4() {
                gameChooser.classList.add('hidden');
                allGameViews.forEach(v => v.classList.add('hidden'));
                connect4View.classList.remove('hidden');
                loadConnect4();
                startConnect4Realtime();
            }

            function openTruthDare() {
                gameChooser.classList.add('hidden');
                allGameViews.forEach(v => v.classList.add('hidden'));
                truthDareView.classList.remove('hidden');
                resetTruthDare();
            }

            function openDotsBoxes() {
                gameChooser.classList.add('hidden');
                allGameViews.forEach(v => v.classList.add('hidden'));
                dotsBoxesView.classList.remove('hidden');
                loadDotsBoxes();
                startDotsBoxesRealtime();
            }

            function openOddColor() {
                gameChooser.classList.add('hidden');
                allGameViews.forEach(v => v.classList.add('hidden'));
                oddColorView.classList.remove('hidden');
                startOddColorGame();
            }

            function openCatchHearts() {
                gameChooser.classList.add('hidden');
                allGameViews.forEach(v => v.classList.add('hidden'));
                catchHeartsView.classList.remove('hidden');
                startCatchHeartsGame();
            }

            function openSimon() {
                gameChooser.classList.add('hidden');
                allGameViews.forEach(v => v.classList.add('hidden'));
                simonView.classList.remove('hidden');
                showSimonSizePicker();
            }

            async function clearMyReadyFlag(table, key) {
                if (!supabase || !getIdentity()) return;
                try {
                    await supabase.from(table).upsert({ id: 1, [key]: false, updated_at: new Date().toISOString() });
                } catch (e) { console.error(e); }
            }

            function openTugOfWar() {
                gameChooser.classList.add('hidden');
                allGameViews.forEach(v => v.classList.add('hidden'));
                tugOfWarView.classList.remove('hidden');
                resetTugOfWar();
                tugChannelInit();
                startTugScoreRealtime();
                startTugStateRealtime();
                loadTugTally();
                clearMyReadyFlag(TUG_STATE_TABLE, Number(getIdentity()) === 2 ? 'm_ready' : 'j_ready').then(
                    loadTugState);
            }

            function openReactionRace() {
                gameChooser.classList.add('hidden');
                allGameViews.forEach(v => v.classList.add('hidden'));
                reactionRaceView.classList.remove('hidden');
                startReactionRaceRealtime();
                clearMyReadyFlag(REACTION_RACE_TABLE, Number(getIdentity()) === 2 ? 'm_ready' : 'j_ready').then(
                    loadReactionRace);
            }

            function openAirHockey() {
                gameChooser.classList.add('hidden');
                allGameViews.forEach(v => v.classList.add('hidden'));
                airHockeyView.classList.remove('hidden');
                resetAirHockey();
                ahChannelInit();
                startAirHockeyScoreRealtime();
                startAirHockeyStateRealtime();
                loadAirHockeyTally();
                clearMyReadyFlag(AH_STATE_TABLE, Number(getIdentity()) === 2 ? 'm_ready' : 'j_ready').then(
                    loadAirHockeyState);
                setupAirHockeyCanvas();
                startAirHockeyVisibilityRecovery();
            }
            chooseMemoryMatch.addEventListener('click', openMemoryMatch);
            chooseTicTacToe.addEventListener('click', openTicTacToe);
            chooseConnect4.addEventListener('click', openConnect4);
            chooseDotsBoxes.addEventListener('click', openDotsBoxes);
            chooseTruthDare.addEventListener('click', openTruthDare);
            chooseOddColor.addEventListener('click', openOddColor);
            chooseCatchHearts.addEventListener('click', openCatchHearts);
            chooseSimon.addEventListener('click', openSimon);
            chooseTugOfWar.addEventListener('click', openTugOfWar);
            chooseReactionRace.addEventListener('click', openReactionRace);
            chooseAirHockey.addEventListener('click', openAirHockey);
            document.getElementById('choosePictionary').addEventListener('click', () => { window.location.href = 'pictionary.html'; });
            document.getElementById('chooseArchery').addEventListener('click', () => { window.location.href = 'archery.html?v=3'; });
            document.querySelectorAll('.game-back-btn').forEach(b => b.addEventListener('click', () => {
                clearInterval(memoryTimerInterval);
                clearTimeout(ocTimeout);
                stopCatchHeartsGame();
                stopSimonSequence();
                resetTugOfWar();
                clearTimeout(raceFlashTimer);
                clearTimeout(raceCountdownTimer);
                stopAirHockey();
                stopAirHockeyVisibilityRecovery();
                const myKey = Number(getIdentity()) === 2 ? 'm_ready' : 'j_ready';
                clearMyReadyFlag(TUG_STATE_TABLE, myKey);
                clearMyReadyFlag(REACTION_RACE_TABLE, myKey);
                clearMyReadyFlag(AH_STATE_TABLE, myKey);
                showGameChooser();
            }));

            /* ─── Tug of War ─── */
            const TUG_TABLE = 'tug_of_war_scores';
            const TUG_STATE_TABLE = 'tug_of_war_state';
            const TUG_MAX = 12;
            let tugRoundMs = 15000;
            let tugChannel = null,
                tugScoreChannel = null,
                tugStateChannel = null,
                tugState = null,
                tugActive = false,
                tugCountingDown = false,
                tugJCount = 0,
                tugMCount = 0,
                tugRoundId = null,
                tugIsInitiator = false,
                tugPendingInitiatorRoundId = null,
                tugEndTimer = null,
                tugCountdownTimer = null,
                tugLastSend = 0,
                tugLaunching = false;
            const tugReadyJ = document.getElementById('tugReadyJ'),
                tugReadyM = document.getElementById('tugReadyM'),
                tugDurationChoices = document.getElementById('tugDurationChoices'),
                tugNewRoundBtn = document.getElementById('tugNewRoundBtn');

            function tugMyLetter() { return Number(getIdentity()) === 2 ? 'M' : 'J'; }

            function tugChannelInit() {
                if (tugChannel || !supabase) return;
                tugChannel = supabase.channel('tug-of-war-live', { config: { broadcast: { self: false } } })
                    .on('broadcast', { event: 'mash' }, ({ payload }) => {
                        if (payload.roundId !== tugRoundId) return;
                        if (payload.user === 'M') tugMCount = payload.count;
                        else tugJCount = payload.count;
                        renderTugMarker();
                    })
                    .subscribe();
            }

            async function loadTugState() {
                if (!supabase) { renderTugReady();
                    return; }
                try {
                    const { data, error } = await supabase.from(TUG_STATE_TABLE).select('*').eq('id', 1)
                        .maybeSingle();
                    if (error) throw error;
                    tugState = data;
                    renderTugReady();
                } catch (e) { console.error(e); }
            }

            function startTugStateRealtime() {
                if (!supabase || tugStateChannel) return;
                tugStateChannel = supabase.channel('tug-of-war-state-live')
                    .on('postgres_changes', { event: '*', schema: 'public', table: TUG_STATE_TABLE, filter:
                        'id=eq.1' }, payload => {
                        const prevRoundId = tugState?.round_id;
                        tugState = payload.new;
                        renderTugReady();
                        if (tugState?.round_id && tugState.round_id !== prevRoundId) startTugCountdown(tugState
                            .round_id);
                    })
                    .subscribe();
            }

            function tugSetDuration(secs) {
                if (tugActive || tugCountingDown) return;
                tugRoundMs = secs * 1000;
                tugDurationChoices.querySelectorAll('button').forEach(b => b.classList.toggle('active', Number(b
                    .dataset.secs) === secs));
            }
            tugDurationChoices.addEventListener('click', (e) => {
                const b = e.target.closest('button');
                if (b) tugSetDuration(Number(b.dataset.secs));
            });

            function renderTugReady() {
                const jReady = !!tugState?.j_ready,
                    mReady = !!tugState?.m_ready;
                tugReadyJ.classList.toggle('ready', jReady);
                tugReadyM.classList.toggle('ready', mReady);
                if (tugActive || tugCountingDown) return;
                const me = tugMyLetter(),
                    partnerLetter = me === 'M' ? 'J' : 'M';
                const myReady = me === 'M' ? mReady : jReady;
                const partnerReady = me === 'M' ? jReady : mReady;

                if (myReady && partnerReady) {
                    tugStartBtn.disabled = true;
                    tugStatus.textContent = 'Both ready — starting!';
                    tryLaunchTugRound();
                } else if (myReady) {
                    tugStartBtn.disabled = true;
                    tugStatus.textContent = `Waiting for ${partnerLetter} to tap "Start round" too...`;
                } else if (partnerReady) {
                    tugStartBtn.disabled = false;
                    tugStatus.textContent = `${partnerLetter} is ready — tap "Start round" to begin!`;
                } else {
                    tugStartBtn.disabled = false;
                    tugStatus.textContent =
                        'Tap "Start round" — you both need to tap it before the rope starts moving.';
                }
            }

            async function tryLaunchTugRound() {
                if (tugLaunching || !supabase) return;
                tugLaunching = true;
                const roundId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
                try {
                    const { data, error } = await supabase.from(TUG_STATE_TABLE).update({ round_id: roundId,
                        j_ready: false, m_ready: false, updated_at: new Date().toISOString() }).eq('id', 1).eq(
                        'j_ready', true).eq('m_ready', true).select();
                    if (error) throw error;
                    if (data && data.length) tugPendingInitiatorRoundId = roundId;
                } catch (e) { console.error(e); } finally { tugLaunching = false; }
            }

            function startTugCountdown(roundId) {
                tugChannelInit();
                tugCountingDown = true;
                tugStartBtn.disabled = true;
                tugJCount = 0;
                tugMCount = 0;
                renderTugMarker();
                tugIsInitiator = (tugPendingInitiatorRoundId === roundId);
                tugPendingInitiatorRoundId = null;
                const steps = ['Get ready… 3', 'Get ready… 2', 'Get ready… 1', 'GO! 🍿'];
                let i = 0;
                clearTimeout(tugCountdownTimer);

                function step() {
                    if (i < steps.length) {
                        tugStatus.textContent = steps[i];
                        haptic(10);
                        i++;
                        tugCountdownTimer = setTimeout(step, 700);
                    } else {
                        tugCountingDown = false;
                        beginTugRound(roundId, tugIsInitiator);
                    }
                }
                step();
            }

            function renderTugMarker() {
                const diff = Math.max(-TUG_MAX, Math.min(TUG_MAX, tugMCount - tugJCount));
                tugMarker.style.left = (50 + (diff / TUG_MAX) * 50) + '%';
            }

            function resetTugOfWar() {
                tugActive = false;
                tugCountingDown = false;
                clearTimeout(tugEndTimer);
                clearTimeout(tugCountdownTimer);
                tugJCount = 0;
                tugMCount = 0;
                tugRoundId = null;
                renderTugMarker();
                tugStartBtn.disabled = false;
                tugStatus.textContent =
                    'Tap "Start round" — you both need to tap it before the rope starts moving.';
            }

            function beginTugRound(roundId, isInitiator) {
                tugRoundId = roundId;
                tugIsInitiator = isInitiator;
                tugJCount = 0;
                tugMCount = 0;
                tugActive = true;
                tugStartBtn.disabled = true;
                tugStatus.textContent = 'Mash now! 🍿';
                renderTugMarker();
                clearTimeout(tugEndTimer);
                tugEndTimer = setTimeout(endTugRound, tugRoundMs);
            }

            function endTugRound() {
                tugActive = false;
                tugStatus.textContent = 'Tallying...';
                const myCount = tugMyLetter() === 'M' ? tugMCount : tugJCount;
                tugChannel?.send({ type: 'broadcast', event: 'mash', payload: { roundId: tugRoundId, user:
                    tugMyLetter(), count: myCount } });
                setTimeout(() => {
                    if (tugJCount === tugMCount) tugStatus.textContent = "It's a tie! 🤝";
                    else { tugStatus.textContent = (tugJCount > tugMCount ? 'J' : 'M') + ' pulled it! 🎉';
                        burstConfetti(tugMarker); }
                    if (tugIsInitiator && supabase) {
                        const winner = tugJCount === tugMCount ? 'tie' : (tugJCount > tugMCount ? 'J' : 'M');
                        supabase.from(TUG_TABLE).insert({ winner, j_count: tugJCount, m_count: tugMCount }).then(
                            () => loadTugTally());
                    }
                    tugStartBtn.disabled = false;
                    setTimeout(() => { if (!tugActive && !tugCountingDown) renderTugReady(); }, 2500);
                }, 500);
            }
            tugStartBtn.addEventListener('click', async() => {
                if (!getIdentity()) { showIdentityPicker();
                    return; }
                if (!supabase) { showToast('Connect Supabase first.', { type: 'error' });
                    return; }
                tugChannelInit();
                startTugStateRealtime();
                const me = tugMyLetter();
                try {
                    await supabase.from(TUG_STATE_TABLE).upsert({ id: 1, [me === 'J' ? 'j_ready' : 'm_ready']: true,
                        updated_at: new Date().toISOString() });
                } catch (e) { console.error(e);
                    showToast('Could not mark you ready. Run the games SQL setup first.', { type: 'error' }); }
            });
            tugNewRoundBtn.addEventListener('click', async() => {
                if (!supabase) { showToast('Connect Supabase first.', { type: 'error' });
                    return; }
                resetTugOfWar();
                try {
                    await supabase.from(TUG_STATE_TABLE).upsert({ id: 1, j_ready: false, m_ready: false, round_id:
                        null, updated_at: new Date().toISOString() });
                    showToast('Fresh round ready — tap Start when you\'re both in 🪢');
                } catch (e) { console.error(e);
                    showToast('Could not reset the round.', { type: 'error' }); }
            });
            tugMashBtn.addEventListener('click', () => {
                if (!getIdentity()) { showIdentityPicker();
                    return; }
                if (!tugActive) { showToast('Start a round first 🪢', { type: 'error' });
                    return; }
                if (tugMyLetter() === 'M') tugMCount++;
                else tugJCount++;
                renderTugMarker();
                haptic(8);
                const now = Date.now();
                if (now - tugLastSend > 60) {
                    tugLastSend = now;
                    tugChannel?.send({ type: 'broadcast', event: 'mash', payload: { roundId: tugRoundId, user:
                        tugMyLetter(), count: tugMyLetter() === 'M' ? tugMCount : tugJCount } });
                }
            });

            async function loadTugTally() {
                if (!supabase) return;
                try {
                    const { data, error } = await supabase.from(TUG_TABLE).select('winner');
                    if (error) throw error;
                    const jWins = (data || []).filter(r => r.winner === 'J').length;
                    const mWins = (data || []).filter(r => r.winner === 'M').length;
                    tugTally.textContent = `J: ${jWins} win${jWins === 1 ? '' : 's'} · M: ${mWins} win${mWins === 1 ? '' : 's'}`;
                } catch (e) { console.error(e); }
            }

            function startTugScoreRealtime() {
                if (!supabase || tugScoreChannel) return;
                tugScoreChannel = supabase.channel('tug-of-war-scores-live')
                    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: TUG_TABLE }, () =>
                        loadTugTally())
                    .subscribe();
            }

            /* ─── Reaction Race ─── */
            const REACTION_RACE_TABLE = 'reaction_race_games';
            const RACE_FLASH_COLORS = ['#e75b5b', '#4fb0e8', '#5fbf7a', '#e8a23f', '#b478e0'];
            let raceGame = null,
                raceFlashTimer = null,
                raceCountdownTimer = null,
                raceLive = false,
                raceChannel = null,
                raceLastScheduledTarget = null,
                raceLaunching = false;
            const raceReadyJ = document.getElementById('raceReadyJ'),
                raceReadyM = document.getElementById('raceReadyM');

            function raceMyLetter() { return Number(getIdentity()) === 2 ? 'M' : 'J'; }

            async function loadReactionRace() {
                if (!supabase) { renderRace();
                    return; }
                try {
                    const { data, error } = await supabase.from(REACTION_RACE_TABLE).select('*').eq('id', 1)
                        .maybeSingle();
                    if (error) throw error;
                    raceGame = data;
                    renderRace();
                } catch (e) { console.error(e); }
            }

            function renderRace() {
                const jWins = raceGame?.j_wins || 0,
                    mWins = raceGame?.m_wins || 0;
                raceScore.textContent = `J: ${jWins} · M: ${mWins}`;
                raceNewGameBtn.disabled = !!raceGame?.round_active;
                raceReadyJ.classList.toggle('ready', !!raceGame?.j_ready);
                raceReadyM.classList.toggle('ready', !!raceGame?.m_ready);

                const me = raceMyLetter(),
                    partnerLetter = me === 'J' ? 'M' : 'J';
                const myReady = me === 'J' ? !!raceGame?.j_ready : !!raceGame?.m_ready;
                const partnerReady = me === 'J' ? !!raceGame?.m_ready : !!raceGame?.j_ready;

                if (raceGame?.match_winner) {
                    raceMatchBanner.style.display = 'block';
                    raceMatchBanner.textContent =
                        `${raceGame.match_winner} won the match! 🏆 Start a new round to play again.`;
                    raceStartBtn.textContent = 'Start new match';
                    raceStartBtn.disabled = false;
                    raceStatus.textContent = 'Tap "Start new match" when you\'re both ready to play again.';
                } else if (raceGame?.round_active) {
                    raceMatchBanner.style.display = 'none';
                    raceStartBtn.textContent = 'Round in progress…';
                    raceStartBtn.disabled = true;
                } else if (myReady && partnerReady) {
                    raceMatchBanner.style.display = 'none';
                    raceStartBtn.textContent = 'Starting…';
                    raceStartBtn.disabled = true;
                    raceStatus.textContent = 'Both ready — starting the round!';
                    tryLaunchRaceRound();
                } else if (myReady) {
                    raceMatchBanner.style.display = 'none';
                    raceStartBtn.textContent = `Waiting for ${partnerLetter}…`;
                    raceStartBtn.disabled = true;
                    raceStatus.textContent = `Waiting for ${partnerLetter} to tap "Start round" too...`;
                } else if (partnerReady) {
                    raceMatchBanner.style.display = 'none';
                    raceStartBtn.textContent = 'Start round';
                    raceStartBtn.disabled = false;
                    raceStatus.textContent = `${partnerLetter} is ready — tap "Start round" to begin!`;
                } else {
                    raceMatchBanner.style.display = 'none';
                    raceStartBtn.textContent = 'Start round';
                    raceStartBtn.disabled = false;
                    raceStatus.textContent =
                        'Tap "Start round" when you\'re ready — you both need to tap it before the flash begins.';
                }

                if (raceGame?.round_active && raceGame.target_at) {
                    if (raceGame.target_at !== raceLastScheduledTarget) {
                        raceLastScheduledTarget = raceGame.target_at;
                        scheduleRaceFlash(raceGame.target_at);
                    }
                } else {
                    raceLastScheduledTarget = null;
                    clearTimeout(raceFlashTimer);
                    clearTimeout(raceCountdownTimer);
                    raceFlash.classList.remove('go');
                    raceFlash.textContent = 'Get ready…';
                    raceFlash.style.background = '';
                }
            }

            async function tryLaunchRaceRound() {
                if (raceLaunching || !supabase) return;
                raceLaunching = true;
                const targetAt = new Date(Date.now() + 2400 + 1500 + Math.random() * 3000).toISOString();
                try {
                    await supabase.from(REACTION_RACE_TABLE).update({ round_active: true, target_at: targetAt,
                        j_ready: false, m_ready: false, round_winner: null, updated_at: new Date().toISOString() })
                        .eq('id', 1).eq('round_active', false).eq('j_ready', true).eq('m_ready', true);
                } catch (e) { console.error(e); } finally { raceLaunching = false; }
            }

            function scheduleRaceFlash(targetAtISO) {
                clearTimeout(raceFlashTimer);
                clearTimeout(raceCountdownTimer);
                raceLive = false;
                raceFlash.classList.remove('go');
                raceFlash.style.background = '';
                const steps = ['Get ready… 3', 'Get ready… 2', 'Get ready… 1'];
                let i = 0;

                function countStep() {
                    if (i < steps.length) {
                        raceFlash.textContent = steps[i];
                        raceStatus.textContent = steps[i];
                        haptic(10);
                        i++;
                        raceCountdownTimer = setTimeout(countStep, 700);
                    } else {
                        raceFlash.textContent = 'Wait for the flash!';
                        raceStatus.textContent = 'Wait for the flash!';
                        const delay = new Date(targetAtISO).getTime() - Date.now();
                        raceFlashTimer = setTimeout(() => {
                            raceLive = true;
                            raceFlash.style.background = RACE_FLASH_COLORS[Math.floor(Math.random() *
                                RACE_FLASH_COLORS.length)];
                            raceFlash.classList.add('go');
                            raceFlash.textContent = 'TAP NOW!';
                        }, Math.max(0, delay));
                    }
                }
                countStep();
            }
            raceNewGameBtn.addEventListener('click', async() => {
                if (!getIdentity()) { showIdentityPicker();
                    return; }
                if (!supabase) { showToast('Connect Supabase first.', { type: 'error' });
                    return; }
                if (raceGame?.round_active) { showToast('Wait for this round to finish first.', { type: 'error' });
                    return; }
                try {
                    await supabase.from(REACTION_RACE_TABLE).upsert({ id: 1, target_at: null, round_active: false,
                        round_winner: null, j_wins: 0, m_wins: 0, match_winner: null, j_ready: false, m_ready: false,
                        updated_at: new Date().toISOString() });
                    showToast('Fresh match — good luck! ⚡');
                } catch (e) { console.error(e);
                    showToast('Could not start a new game.', { type: 'error' }); }
            });
            raceStartBtn.addEventListener('click', async() => {
                if (!getIdentity()) { showIdentityPicker();
                    return; }
                if (!supabase) { showToast('Connect Supabase first.', { type: 'error' });
                    return; }
                const startingFresh = !raceGame || raceGame.match_winner;
                const me = raceMyLetter();
                const patch = { id: 1, [me === 'J' ? 'j_ready' : 'm_ready']: true, updated_at: new Date()
                    .toISOString() };
                if (startingFresh) { patch.j_wins = 0;
                    patch.m_wins = 0;
                    patch.match_winner = null;
                    patch.round_active = false;
                    patch.round_winner = null; }
                try {
                    await supabase.from(REACTION_RACE_TABLE).upsert(patch);
                } catch (e) { console.error(e);
                    showToast('Could not mark you ready. Run the games SQL setup first.', { type: 'error' }); }
            });
            raceFlash.addEventListener('click', async() => {
                if (!getIdentity()) { showIdentityPicker();
                    return; }
                if (!supabase || !raceGame || !raceGame.round_active) return;
                if (!raceLive) { showToast('Too early — wait for the flash! ⏳', { type: 'error' });
                    return; }
                const me = raceMyLetter();
                const jWins = raceGame.j_wins || 0,
                    mWins = raceGame.m_wins || 0;
                const newJ = me === 'J' ? jWins + 1 : jWins;
                const newM = me === 'M' ? mWins + 1 : mWins;
                const matchWinner = newJ >= 3 ? 'J' : (newM >= 3 ? 'M' : null);
                try {
                    const { data, error } = await supabase.from(REACTION_RACE_TABLE).update({ round_active: false,
                            round_winner: me, j_wins: newJ, m_wins: newM, match_winner: matchWinner, updated_at:
                            new Date().toISOString() }).eq('id', 1).eq('round_active', true).select();
                    if (error) throw error;
                    if (data && data.length) {
                        haptic([20, 40, 20]);
                        showToast(matchWinner ? `${me} wins the match! 🏆` : `${me} was faster! ⚡`);
                        if (matchWinner) burstConfetti(raceFlash);
                    }
                } catch (e) { console.error(e); }
            });

            function startReactionRaceRealtime() {
                if (!supabase || raceChannel) return;
                raceChannel = supabase.channel('reaction-race-live')
                    .on('postgres_changes', { event: '*', schema: 'public', table: REACTION_RACE_TABLE, filter:
                        'id=eq.1' }, payload => { raceGame = payload.new;
                        renderRace(); })
                    .subscribe();
            }

            /* ─── Air Hockey ─── */
            const AH_STATE_TABLE = 'air_hockey_state',
                AH_SCORES_TABLE = 'air_hockey_scores';
            const AH_PUCK_R = .045,
                AH_PADDLE_R = .085,
                AH_GOAL_HALF = .16,
                AH_MAX_SPEED = 2.3,
                AH_WIN_SCORE = 5;
            const airHockeyCanvas = document.getElementById('airHockeyCanvas'),
                airHockeyTableWrap = document.getElementById('airHockeyTableWrap'),
                airHockeyStatus = document.getElementById('airHockeyStatus'),
                airHockeyScoreEl = document.getElementById('airHockeyScore'),
                airHockeyStartBtn = document.getElementById('airHockeyStartBtn'),
                airHockeyNewMatchBtn = document.getElementById('airHockeyNewMatchBtn'),
                airHockeyTallyEl = document.getElementById('airHockeyTally'),
                ahReadyJ = document.getElementById('ahReadyJ'),
                ahReadyM = document.getElementById('ahReadyM'),
                ahCountdown = document.getElementById('ahCountdown');
            const ahCtx = airHockeyCanvas.getContext('2d');
            let ahState = null,
                ahChannel = null,
                ahScoreChannel = null,
                ahStateChannel = null,
                ahActive = false,
                ahCountingDown = false,
                ahRAF = null,
                ahLastTs = 0,
                ahLaunching = false,
                ahRoundId = null,
                ahCountdownTimer = null,
                ahPuck = { x: .5, y: .5, vx: 0, vy: 0 },
                ahJPaddle = { x: .5, y: .12, vx: 0, vy: 0, _t: 0 },
                ahMPaddle = { x: .5, y: .88, vx: 0, vy: 0, _t: 0 },
                ahScoreJ = 0,
                ahScoreM = 0,
                ahDragging = false,
                ahLastSend = 0;

            function ahMyLetter() { return Number(getIdentity()) === 2 ? 'M' : 'J'; }

            function ahIsHost() { return Number(getIdentity()) !== 2; }

            function ahFlip() { return Number(getIdentity()) === 1; }

            function ahColors() {
                const cs = getComputedStyle(document.body);
                return { rose: cs.getPropertyValue('--rose-deep').trim() || '#D98A93', sage: cs.getPropertyValue(
                        '--sage').trim() || '#A8B89C', ink: cs.getPropertyValue('--ink').trim() || '#6B5344' };
            }

            function setupAirHockeyCanvas() {
                const ratio = Math.min(window.devicePixelRatio || 1, 2);
                const rect = airHockeyCanvas.getBoundingClientRect();
                airHockeyCanvas.width = Math.max(1, Math.round(rect.width * ratio));
                airHockeyCanvas.height = Math.max(1, Math.round(rect.height * ratio));
                ahCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
                renderAirHockey();
            }
            window.addEventListener('resize', () => { if (!airHockeyView.classList.contains('hidden'))
                setupAirHockeyCanvas(); });

            function ahToScreen(cx, cy) {
                const r = airHockeyCanvas.getBoundingClientRect();
                const sy = ahFlip() ? (1 - cy) : cy;
                return { x: cx * r.width, y: sy * r.height };
            }

            function ahToCanonical(sx, sy) {
                const r = airHockeyCanvas.getBoundingClientRect();
                let cy = r.height ? sy / r.height : .5;
                if (ahFlip()) cy = 1 - cy;
                return { x: r.width ? sx / r.width : .5, y: cy };
            }

            function ahMyHalfClamp(c) {
                const isJ = Number(getIdentity()) === 1;
                const minY = isJ ? AH_PADDLE_R : .5 + .01;
                const maxY = isJ ? .5 - .01 : 1 - AH_PADDLE_R;
                return { x: Math.max(AH_PADDLE_R, Math.min(1 - AH_PADDLE_R, c.x)), y: Math.max(minY, Math.min(maxY,
                    c.y)) };
            }

            function ahPointFromEvent(e) {
                const r = airHockeyCanvas.getBoundingClientRect();
                return { x: e.clientX - r.left, y: e.clientY - r.top };
            }

            const AH_PADDLE_MAX_V = 6; // canonical units/sec — clamps wild spikes from low-framerate touch jumps

            function ahMovePaddleFromEvent(e) {
                if (ahCountingDown) return;
                const p = ahPointFromEvent(e);
                const c = ahMyHalfClamp(ahToCanonical(p.x, p.y));
                const isJ = Number(getIdentity()) === 1;
                const prev = isJ ? ahJPaddle : ahMPaddle;
                const now = performance.now();
                const dt = Math.max((now - (prev._t || now)) / 1000, 1 / 120);
                let vx = (c.x - prev.x) / dt;
                let vy = (c.y - prev.y) / dt;
                // clamp so a big dt gap (e.g. finger lifted then re-placed) doesn't register as a mega-hit
                const vSpeed = Math.hypot(vx, vy);
                if (vSpeed > AH_PADDLE_MAX_V) { vx = vx / vSpeed * AH_PADDLE_MAX_V;
                    vy = vy / vSpeed * AH_PADDLE_MAX_V; }
                const next = { x: c.x, y: c.y, vx, vy, _t: now };
                if (isJ) ahJPaddle = next;
                else ahMPaddle = next;
                ahBroadcastPaddle(next);
            }
            airHockeyCanvas.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                airHockeyCanvas.setPointerCapture(e.pointerId);
                ahDragging = true;
                ahMovePaddleFromEvent(e);
            });
            airHockeyCanvas.addEventListener('pointermove', (e) => { if (ahDragging) ahMovePaddleFromEvent(e); });
            ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => airHockeyCanvas.addEventListener(ev, () => {
                ahDragging = false; }));

            function ahBroadcastPaddle(c) {
                const now = performance.now();
                if (now - ahLastSend < 45) return;
                ahLastSend = now;
                ahChannel?.send({ type: 'broadcast', event: 'paddle', payload: { who: ahMyLetter(), x: c.x, y: c
                    .y, vx: c.vx || 0, vy: c.vy || 0 } });
            }

            let ahLastPuckAt = 0,
                ahVisibilityHandler = null,
                ahWatchdogInterval = null;

            function ahTeardownChannel() {
                if (ahChannel && supabase) { try { supabase.removeChannel(ahChannel); } catch (e) {} }
                ahChannel = null;
            }

            function ahChannelInit() {
                if (ahChannel || !supabase) return;
                ahChannel = supabase.channel('air-hockey-live', { config: { broadcast: { self: false } } })
                    .on('broadcast', { event: 'paddle' }, ({ payload }) => {
                        if (payload.who === ahMyLetter()) return;
                        const remote = { x: payload.x, y: payload.y, vx: payload.vx || 0, vy: payload.vy || 0,
                            _t: performance.now() };
                        if (payload.who === 'J') ahJPaddle = remote;
                        else ahMPaddle = remote;
                    })
                    .on('broadcast', { event: 'puck' }, ({ payload }) => {
                        if (payload.roundId !== ahRoundId || ahIsHost()) return;
                        ahPuck.x = payload.x;
                        ahPuck.y = payload.y;
                        ahPuck.vx = payload.vx;
                        ahPuck.vy = payload.vy;
                        ahScoreJ = payload.j;
                        ahScoreM = payload.m;
                        ahLastPuckAt = Date.now();
                        renderAirHockeyScore();
                    })
                    .on('broadcast', { event: 'goal' }, ({ payload }) => { if (payload.roundId === ahRoundId) haptic([
                        20, 30, 20]); })
                    .on('broadcast', { event: 'matchEnd' }, ({ payload }) => { if (payload.roundId === ahRoundId)
                        ahFinishMatch(payload.winner, payload.j, payload.m, false); })
                    .subscribe((status) => {
                        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
                            ahTeardownChannel();
                            if (ahActive || ahCountingDown) setTimeout(ahChannelInit, 800);
                        }
                    });
            }

            function ahReconnectAll() {
                ahTeardownChannel();
                ahChannelInit();
                loadAirHockeyState();
            }

            function startAirHockeyVisibilityRecovery() {
                if (ahVisibilityHandler) return;
                ahVisibilityHandler = () => {
                    if (document.visibilityState !== 'visible') return;
                    if (airHockeyView.classList.contains('hidden')) return;
                    ahReconnectAll();
                };
                document.addEventListener('visibilitychange', ahVisibilityHandler);
                clearInterval(ahWatchdogInterval);
                ahWatchdogInterval = setInterval(() => {
                    if (!ahActive || ahIsHost() || airHockeyView.classList.contains('hidden')) return;
                    if (ahLastPuckAt && Date.now() - ahLastPuckAt > 4000) { ahLastPuckAt = Date.now();
                        ahReconnectAll(); }
                }, 3000);
            }

            function stopAirHockeyVisibilityRecovery() {
                if (ahVisibilityHandler) { document.removeEventListener('visibilitychange', ahVisibilityHandler);
                    ahVisibilityHandler = null; }
                clearInterval(ahWatchdogInterval);
            }
            airHockeyNewMatchBtn.addEventListener('click', async() => {
                if (!supabase) { showToast('Connect Supabase first.', { type: 'error' });
                    return; }
                resetAirHockey();
                try {
                    await supabase.from(AH_STATE_TABLE).upsert({ id: 1, j_ready: false, m_ready: false, round_id:
                        null, updated_at: new Date().toISOString() });
                    showToast('Fresh match ready — tap Start when you\'re both in 🏒');
                } catch (e) { console.error(e);
                    showToast('Could not reset the match.', { type: 'error' }); }
            });

            async function loadAirHockeyState() {
                if (!supabase) { renderAirHockeyReady();
                    return; }
                try {
                    const { data, error } = await supabase.from(AH_STATE_TABLE).select('*').eq('id', 1)
                        .maybeSingle();
                    if (error) throw error;
                    ahState = data;
                    renderAirHockeyReady();
                } catch (e) { console.error(e); }
            }

            function startAirHockeyStateRealtime() {
                if (!supabase || ahStateChannel) return;
                ahStateChannel = supabase.channel('air-hockey-state-live')
                    .on('postgres_changes', { event: '*', schema: 'public', table: AH_STATE_TABLE, filter:
                        'id=eq.1' }, payload => {
                        const prevRoundId = ahState?.round_id;
                        ahState = payload.new;
                        renderAirHockeyReady();
                        if (ahState?.round_id && ahState.round_id !== prevRoundId) startAirHockeyCountdown(ahState
                            .round_id);
                    })
                    .subscribe();
            }

            function renderAirHockeyReady() {
                const jReady = !!ahState?.j_ready,
                    mReady = !!ahState?.m_ready;
                ahReadyJ.classList.toggle('ready', jReady);
                ahReadyM.classList.toggle('ready', mReady);
                if (ahActive || ahCountingDown) return;
                const me = ahMyLetter(),
                    partnerLetter = me === 'M' ? 'J' : 'M';
                const myReady = me === 'M' ? mReady : jReady;
                const partnerReady = me === 'M' ? jReady : mReady;
                if (myReady && partnerReady) {
                    airHockeyStartBtn.disabled = true;
                    airHockeyStatus.textContent = 'Both ready — dropping the puck!';
                    tryLaunchAirHockey();
                } else if (myReady) {
                    airHockeyStartBtn.disabled = true;
                    airHockeyStatus.textContent = `Waiting for ${partnerLetter} to tap "Start match" too...`;
                } else if (partnerReady) {
                    airHockeyStartBtn.disabled = false;
                    airHockeyStatus.textContent = `${partnerLetter} is ready — tap "Start match" to begin!`;
                } else {
                    airHockeyStartBtn.disabled = false;
                    airHockeyStatus.textContent =
                        'Tap "Start match" — you both need to tap it before the puck drops.';
                }
            }

            async function tryLaunchAirHockey() {
                if (ahLaunching || !supabase) return;
                ahLaunching = true;
                const roundId = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
                try {
                    const { error } = await supabase.from(AH_STATE_TABLE).update({ round_id: roundId, j_ready: false,
                        m_ready: false, updated_at: new Date().toISOString() }).eq('id', 1).eq('j_ready', true).eq(
                        'm_ready', true).select();
                    if (error) throw error;
                } catch (e) { console.error(e); } finally { ahLaunching = false; }
            }

            function startAirHockeyCountdown(roundId) {
                ahChannelInit();
                ahRoundId = roundId;
                ahScoreJ = 0;
                ahScoreM = 0;
                ahJPaddle = { x: .5, y: .12 };
                ahMPaddle = { x: .5, y: .88 };
                ahPuck = { x: .5, y: .5, vx: 0, vy: 0 };
                ahLastPuckAt = Date.now();
                ahCountingDown = true;
                airHockeyStartBtn.disabled = true;
                renderAirHockeyScore();
                renderAirHockey();
                ahCountdown.classList.remove('hidden');
                const steps = ['3', '2', '1', 'GO!'];
                let i = 0;
                clearTimeout(ahCountdownTimer);

                function step() {
                    if (i < steps.length) {
                        ahCountdown.textContent = steps[i];
                        airHockeyStatus.textContent = i < 3 ? `Puck drops in ${3 - i}...` : 'Go! 🏒';
                        haptic(10);
                        i++;
                        ahCountdownTimer = setTimeout(step, 700);
                    } else {
                        ahCountdown.classList.add('hidden');
                        ahCountingDown = false;
                        startAirHockeyRound(roundId);
                    }
                }
                step();
            }

            function startAirHockeyRound(roundId) {
                ahRoundId = roundId;
                ahActive = true;
                airHockeyStartBtn.disabled = true;
                airHockeyStatus.textContent = 'Go! Drag your paddle to defend and strike. First to 5 wins.';
                renderAirHockeyScore();
                if (ahIsHost()) ahLaunchPuck();
                ahStartLoop();
            }

            function ahLaunchPuck() {
                const angle = Math.random() * Math.PI * 2;
                const speed = .55 + Math.random() * .15;
                ahPuck = { x: .5, y: .5, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed || speed };
            }

            function ahStartLoop() {
                cancelAnimationFrame(ahRAF);
                ahLastTs = 0;
                ahRAF = requestAnimationFrame(ahTick);
            }

            function ahTick(ts) {
                if (!ahActive) return;
                if (!ahLastTs) ahLastTs = ts;
                const dt = Math.min(.05, (ts - ahLastTs) / 1000);
                ahLastTs = ts;
                if (ahIsHost()) ahStepPhysics(dt);
                renderAirHockey();
                ahRAF = requestAnimationFrame(ahTick);
            }

            function ahStepPhysics(dt) {
                ahPuck.x += ahPuck.vx * dt;
                ahPuck.y += ahPuck.vy * dt;
                if (ahPuck.x < AH_PUCK_R) { ahPuck.x = AH_PUCK_R;
                    ahPuck.vx = Math.abs(ahPuck.vx); }
                if (ahPuck.x > 1 - AH_PUCK_R) { ahPuck.x = 1 - AH_PUCK_R;
                    ahPuck.vx = -Math.abs(ahPuck.vx); }
                const inGoalX = ahPuck.x > .5 - AH_GOAL_HALF && ahPuck.x < .5 + AH_GOAL_HALF;
                if (ahPuck.y < AH_PUCK_R) {
                    if (inGoalX) { if (ahPuck.y < -AH_PUCK_R * 1.4) { ahHandleGoal('M');
                            return; } } else { ahPuck.y = AH_PUCK_R;
                        ahPuck.vy = Math.abs(ahPuck.vy); }
                }
                if (ahPuck.y > 1 - AH_PUCK_R) {
                    if (inGoalX) { if (ahPuck.y > 1 + AH_PUCK_R * 1.4) { ahHandleGoal('J');
                            return; } } else { ahPuck.y = 1 - AH_PUCK_R;
                        ahPuck.vy = -Math.abs(ahPuck.vy); }
                }
                ahResolvePaddleCollision(ahJPaddle);
                ahResolvePaddleCollision(ahMPaddle);
                const sp = Math.hypot(ahPuck.vx, ahPuck.vy);
                if (sp > AH_MAX_SPEED) { ahPuck.vx = ahPuck.vx / sp * AH_MAX_SPEED;
                    ahPuck.vy = ahPuck.vy / sp * AH_MAX_SPEED; }
                ahBroadcastPuck();
            }

            function ahResolvePaddleCollision(paddle) {
                const dx = ahPuck.x - paddle.x,
                    dy = ahPuck.y - paddle.y;
                const dist = Math.hypot(dx, dy),
                    minDist = AH_PUCK_R + AH_PADDLE_R;
                if (dist > 0 && dist < minDist) {
                    const nx = dx / dist,
                        ny = dy / dist;
                    ahPuck.x = paddle.x + nx * minDist;
                    ahPuck.y = paddle.y + ny * minDist;
                    // How hard the paddle is actually moving right now — a stale (non-moving)
                    // paddle contributes nothing, so resting paddles don't "boost" the puck.
                    const paddleAge = performance.now() - (paddle._t || 0);
                    const paddleVx = paddleAge < 140 ? (paddle.vx || 0) : 0;
                    const paddleVy = paddleAge < 140 ? (paddle.vy || 0) : 0;
                    // Only the component of paddle velocity heading into the puck counts as "force".
                    const punch = Math.max(0, paddleVx * nx + paddleVy * ny);
                    const incomingSpeed = Math.hypot(ahPuck.vx, ahPuck.vy);
                    const baseSpeed = Math.max(incomingSpeed, .55);
                    const speed = Math.min(baseSpeed + punch * .85, AH_MAX_SPEED);
                    ahPuck.vx = nx * speed + (Math.random() - .5) * .06;
                    ahPuck.vy = ny * speed + (Math.random() - .5) * .06;
                    haptic(Math.min(8 + Math.round(punch * 6), 30));
                }
            }

            function ahBroadcastPuck() {
                ahChannel?.send({ type: 'broadcast', event: 'puck', payload: { roundId: ahRoundId, x: ahPuck.x, y:
                    ahPuck.y, vx: ahPuck.vx, vy: ahPuck.vy, j: ahScoreJ, m: ahScoreM } });
            }

            function ahHandleGoal(scorer) {
                if (scorer === 'J') ahScoreJ++;
                else ahScoreM++;
                haptic([20, 30, 20]);
                ahChannel?.send({ type: 'broadcast', event: 'goal', payload: { roundId: ahRoundId } });
                renderAirHockeyScore();
                if (ahScoreJ >= AH_WIN_SCORE || ahScoreM >= AH_WIN_SCORE) {
                    const winner = ahScoreJ > ahScoreM ? 'J' : 'M';
                    ahChannel?.send({ type: 'broadcast', event: 'matchEnd', payload: { roundId: ahRoundId, winner,
                        j: ahScoreJ, m: ahScoreM } });
                    ahFinishMatch(winner, ahScoreJ, ahScoreM, true);
                    return;
                }
                ahPuck = { x: .5, y: .5, vx: 0, vy: 0 };
                setTimeout(() => { if (ahActive) ahLaunchPuck(); }, 700);
            }

            function renderAirHockeyScore() { airHockeyScoreEl.textContent = `J: ${ahScoreJ} · M: ${ahScoreM}`; }

            async function ahFinishMatch(winner, jScore, mScore, isReporter) {
                ahActive = false;
                cancelAnimationFrame(ahRAF);
                airHockeyStatus.textContent = `${winner} won the match! 🎉`;
                renderAirHockeyScore();
                airHockeyStartBtn.disabled = false;
                burstConfetti(airHockeyTableWrap);
                if (isReporter && supabase) {
                    try {
                        await supabase.from(AH_SCORES_TABLE).insert({ winner, j_score: jScore, m_score: mScore });
                        loadAirHockeyTally();
                    } catch (e) { console.error(e); }
                    try {
                        await supabase.from(AH_STATE_TABLE).upsert({ id: 1, j_ready: false, m_ready: false,
                            round_id: null, updated_at: new Date().toISOString() });
                    } catch (e) { console.error(e); }
                }
                setTimeout(() => { if (!ahActive) renderAirHockeyReady(); }, 2500);
            }

            function resetAirHockey() {
                ahActive = false;
                ahCountingDown = false;
                cancelAnimationFrame(ahRAF);
                clearTimeout(ahCountdownTimer);
                ahCountdown.classList.add('hidden');
                ahScoreJ = 0;
                ahScoreM = 0;
                ahPuck = { x: .5, y: .5, vx: 0, vy: 0 };
                ahJPaddle = { x: .5, y: .12 };
                ahMPaddle = { x: .5, y: .88 };
                ahLastPuckAt = 0;
                renderAirHockeyScore();
                airHockeyStartBtn.disabled = false;
                airHockeyStatus.textContent = 'Tap "Start match" — you both need to tap it before the puck drops.';
            }

            function stopAirHockey() {
                ahActive = false;
                ahCountingDown = false;
                cancelAnimationFrame(ahRAF);
                clearTimeout(ahCountdownTimer);
                ahCountdown.classList.add('hidden');
                ahTeardownChannel();
            }
            airHockeyStartBtn.addEventListener('click', async() => {
                if (!getIdentity()) { showIdentityPicker();
                    return; }
                if (!supabase) { showToast('Connect Supabase first.', { type: 'error' });
                    return; }
                ahChannelInit();
                startAirHockeyStateRealtime();
                const me = ahMyLetter();
                try {
                    await supabase.from(AH_STATE_TABLE).upsert({ id: 1, [me === 'J' ? 'j_ready' : 'm_ready']: true,
                        updated_at: new Date().toISOString() });
                } catch (e) { console.error(e);
                    showToast('Could not mark you ready. Run the games SQL setup first.', { type: 'error' }); }
            });

            async function loadAirHockeyTally() {
                if (!supabase) return;
                try {
                    const { data, error } = await supabase.from(AH_SCORES_TABLE).select('winner');
                    if (error) throw error;
                    const jWins = (data || []).filter(r => r.winner === 'J').length;
                    const mWins = (data || []).filter(r => r.winner === 'M').length;
                    airHockeyTallyEl.textContent = `J: ${jWins} win${jWins === 1 ? '' : 's'} · M: ${mWins} win${mWins === 1 ? '' : 's'}`;
                } catch (e) { console.error(e); }
            }

            function startAirHockeyScoreRealtime() {
                if (!supabase || ahScoreChannel) return;
                ahScoreChannel = supabase.channel('air-hockey-scores-live')
                    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: AH_SCORES_TABLE }, () =>
                        loadAirHockeyTally())
                    .subscribe();
            }

            function ahDrawDisc(canon, w, color, label) {
                const p = ahToScreen(canon.x, canon.y);
                ahCtx.beginPath();
                ahCtx.fillStyle = color;
                ahCtx.arc(p.x, p.y, AH_PADDLE_R * w, 0, Math.PI * 2);
                ahCtx.fill();
                ahCtx.fillStyle = 'white';
                ahCtx.font = '700 11px Quicksand, sans-serif';
                ahCtx.textAlign = 'center';
                ahCtx.textBaseline = 'middle';
                ahCtx.fillText(label, p.x, p.y);
            }

            function renderAirHockey() {
                const r = airHockeyCanvas.getBoundingClientRect(),
                    w = r.width,
                    h = r.height;
                if (!w || !h) return;
                const col = ahColors();
                ahCtx.clearRect(0, 0, w, h);
                ahCtx.strokeStyle = 'rgba(107,83,68,.18)';
                ahCtx.lineWidth = 2;
                ahCtx.setLineDash([6, 6]);
                ahCtx.beginPath();
                ahCtx.moveTo(0, h / 2);
                ahCtx.lineTo(w, h / 2);
                ahCtx.stroke();
                ahCtx.beginPath();
                ahCtx.arc(w / 2, h / 2, w * .16, 0, Math.PI * 2);
                ahCtx.stroke();
                ahCtx.setLineDash([]);
                ahCtx.strokeStyle = col.rose;
                ahCtx.lineWidth = 3;
                const goalW = AH_GOAL_HALF * 2 * w;
                ahCtx.beginPath();
                ahCtx.moveTo(w / 2 - goalW / 2, 3);
                ahCtx.lineTo(w / 2 + goalW / 2, 3);
                ahCtx.stroke();
                ahCtx.beginPath();
                ahCtx.moveTo(w / 2 - goalW / 2, h - 3);
                ahCtx.lineTo(w / 2 + goalW / 2, h - 3);
                ahCtx.stroke();
                ahDrawDisc(ahJPaddle, w, col.rose, 'J');
                ahDrawDisc(ahMPaddle, w, col.sage, 'M');
                const pp = ahToScreen(ahPuck.x, ahPuck.y);
                ahCtx.beginPath();
                ahCtx.fillStyle = col.ink;
                ahCtx.arc(pp.x, pp.y, AH_PUCK_R * w, 0, Math.PI * 2);
                ahCtx.fill();
            }

            let memoryAuthor = localStorage.getItem('ourLittleUniverseMemoryAuthor') === '2' ? '2' : '1';

            function setMemoryAuthor(v) {
                memoryAuthor = v;
                localStorage.setItem('ourLittleUniverseMemoryAuthor', v);
                memoryAuthorToggle.dataset.author = v;
                memoryAuthorToggle.setAttribute('aria-label',
                    `Currently playing as By ${v === '2' ? 'M' : 'J'} — tap to switch`);
            }
            memoryAuthorToggle.addEventListener('click', () => setMemoryAuthor(memoryAuthor === '1' ? '2' : '1'));
            setMemoryAuthor(memoryAuthor);
            const MEMORY_SIZES = [2, 4, 6, 8];
            let memoryDeck = [],
                memoryFlippedCards = [],
                memoryBusy = false,
                memoryMoves = 0,
                memoryStartTime = 0,
                memoryTimerInterval = null,
                memoryGridSize = 4,
                memoryTimerStarted = false;

            function showMemorySizePicker() {
                memorySizePicker.classList.remove('hidden');
                memoryPlayArea.classList.add('hidden');
                clearInterval(memoryTimerInterval);
                renderMemorySizePicker();
            }

            function renderMemorySizePicker() {
                const isDesktop = window.innerWidth > 900;
                const sizes = isDesktop ? MEMORY_SIZES : MEMORY_SIZES.filter(s => s <= 6);
                memorySizeRow.innerHTML = '';
                sizes.forEach(size => {
                    const pairsNeeded = (size * size) / 2;
                    const enough = size === 2 || photos.length >= pairsNeeded;
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'memory-size-btn';
                    btn.innerHTML = `${size}×${size}<small>${pairsNeeded} pairs</small>`;
                    if (!enough) btn.disabled = true;
                    btn.addEventListener('click', () => {
                        if (!enough) {
                            showToast(
                                `You don't have enough memories pinned yet for a ${size}×${size} board — pin a few more or pick a smaller size.`,
                                { type: 'error' });
                            return;
                        }
                        memoryGridSize = size;
                        memorySizePicker.classList.add('hidden');
                        memoryPlayArea.classList.remove('hidden');
                        startNewMemoryGame();
                        loadMemoryLeaderboard();
                    });
                    memorySizeRow.appendChild(btn);
                });
            }
            memoryChangeSizeBtn.addEventListener('click', showMemorySizePicker);

            function buildMemoryDeck() {
                const pairsNeeded = (memoryGridSize * memoryGridSize) / 2;
                const shuffledPhotos = [...photos].sort(() => Math.random() - .5).slice(0, pairsNeeded);
                let pairSources;
                if (shuffledPhotos.length >= pairsNeeded) {
                    pairSources = shuffledPhotos.map(p => ({ key: 'p' + p.id, img: p.src }));
                } else {
                    const fallback = ['🌸', '🌙', '⭐', '🍓', '🎈', '🦋'];
                    pairSources = fallback.slice(0, pairsNeeded).map((e, i) => ({ key: 'f' + i, emoji: e }));
                }
                const deck = [...pairSources, ...pairSources].map((c, i) => ({ ...c, uid: i, flipped: false,
                    matched: false }));
                for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));
                    [deck[i], deck[j]] = [deck[j], deck[i]]; }
                return deck;
            }

            function renderMemoryGrid() {
                memoryGrid.style.gridTemplateColumns = `repeat(${memoryGridSize},1fr)`;
                memoryGrid.innerHTML = '';
                memoryDeck.forEach(card => {
                    const el = document.createElement('div');
                    el.className = 'memory-card';
                    el.dataset.uid = card.uid;
                    el.innerHTML =
                        `<div class="memory-card-inner"><div class="memory-card-face memory-card-back">?</div><div class="memory-card-face memory-card-front">${card.img ? `<img src="${escapeHtml(card.img)}" alt="">` : card.emoji}</div></div>`;
                    el.addEventListener('click', () => flipMemoryCard(card.uid));
                    memoryGrid.appendChild(el);
                });
            }

            function updateMemoryCardEl(card) {
                const el = memoryGrid.querySelector(`.memory-card[data-uid="${card.uid}"]`);
                if (!el) return;
                el.classList.toggle('flipped', card.flipped);
                el.classList.toggle('matched', card.matched);
            }

            function startMemoryTimer() {
                memoryStartTime = Date.now();
                clearInterval(memoryTimerInterval);
                memoryTimerInterval = setInterval(() => {
                    const s = Math.floor((Date.now() - memoryStartTime) / 1000);
                    memoryTimerEl.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
                }, 500);
            }

            function startNewMemoryGame() {
                memoryDeck = buildMemoryDeck();
                memoryFlippedCards = [];
                memoryBusy = false;
                memoryMoves = 0;
                memoryTimerStarted = false;
                memoryMovesEl.textContent = '0 moves';
                memoryTimerEl.textContent = '0:00';
                clearInterval(memoryTimerInterval);
                renderMemoryGrid();
            }

            function flipMemoryCard(uid) {
                if (memoryBusy) return;
                const card = memoryDeck.find(c => c.uid === uid);
                if (!card || card.flipped || card.matched) return;
                if (!memoryTimerStarted) { memoryTimerStarted = true;
                    startMemoryTimer(); }
                card.flipped = true;
                updateMemoryCardEl(card);
                memoryFlippedCards.push(card);
                if (memoryFlippedCards.length === 2) {
                    memoryMoves++;
                    memoryMovesEl.textContent = `${memoryMoves} move${memoryMoves === 1 ? '' : 's'}`;
                    memoryBusy = true;
                    const [a, b] = memoryFlippedCards;
                    const isMatch = a.key === b.key;
                    setTimeout(() => {
                        if (isMatch) { a.matched = true;
                            b.matched = true; } else { a.flipped = false;
                            b.flipped = false; }
                        updateMemoryCardEl(a);
                        updateMemoryCardEl(b);
                        memoryFlippedCards = [];
                        memoryBusy = false;
                        if (memoryDeck.every(c => c.matched)) finishMemoryGame();
                    }, isMatch ? 450 : 800);
                }
            }

            async function trimLeaderboard(gameKey, orderColumn, ascending) {
                if (!supabase) return;
                try {
                    const { data, error } = await supabase.from(GAME_SCORES_TABLE).select('id').eq('game', gameKey)
                        .order(orderColumn, { ascending }).range(5, 999);
                    if (error) throw error;
                    if (data && data.length) { await supabase.from(GAME_SCORES_TABLE).delete().in('id', data.map(r =>
                            r.id)); }
                } catch (e) { console.error('Could not trim leaderboard:', e); }
            }

            async function finishMemoryGame() {
                clearInterval(memoryTimerInterval);
                const seconds = Math.floor((Date.now() - memoryStartTime) / 1000);
                showToast(`Cleared the board in ${memoryMoves} moves — nice! 🎉`);
                haptic([20, 40, 20, 40, 20]);
                if (!supabase) return;
                const gameKey = `memory-${memoryGridSize}x${memoryGridSize}`;
                try {
                    await supabase.from(GAME_SCORES_TABLE).insert({ game: gameKey, author: Number(memoryAuthor),
                        moves: memoryMoves, seconds });
                    await trimLeaderboard(gameKey, 'seconds', true);
                    loadMemoryLeaderboard();
                } catch (err) { console.error('Could not save score:', err); }
            }

            async function loadMemoryLeaderboard() {
                if (!supabase) return;
                const gameKey = `memory-${memoryGridSize}x${memoryGridSize}`;
                try {
                    const { data, error } = await supabase.from(GAME_SCORES_TABLE).select('*').eq('game', gameKey)
                        .order('seconds', { ascending: true }).limit(5);
                    if (error) throw error;
                    if (!data || !data.length) {
                        memoryLeaderboard.innerHTML =
                            `No best times yet for ${memoryGridSize}×${memoryGridSize} — be the first!`;
                        return;
                    }
                    memoryLeaderboard.innerHTML =
                        `<b>Best times (${memoryGridSize}×${memoryGridSize})</b><br>` + data.map((s, i) =>
                            `${i + 1}. ${leaderName(s.author)} — ${s.moves} moves, ${Math.floor(s.seconds / 60)}:${String(s.seconds % 60).padStart(2, '0')}`
                            ).join('<br>');
                } catch (e) { console.error('Could not load leaderboard. Run the games SQL setup first.', e); }
            }
            memoryRestartBtn.addEventListener('click', startNewMemoryGame);

            let tttAuthor = localStorage.getItem('ourLittleUniverseTttAuthor') === '2' ? '2' : '1',
                tttBoardState = Array(9).fill(null),
                tttTurn = 1,
                tttWinner = null,
                tttRealtimeStarted = false;

            function setTttAuthor(v) {
                tttAuthor = v;
                localStorage.setItem('ourLittleUniverseTttAuthor', v);
                tttAuthorToggle.dataset.author = v;
                tttAuthorToggle.setAttribute('aria-label',
                    `Currently playing as By ${v === '2' ? 'M' : 'J'} — tap to switch`);
                renderTicTacToe();
            }
            tttAuthorToggle.addEventListener('click', () => setTttAuthor(tttAuthor === '1' ? '2' : '1'));
            setTttAuthor(tttAuthor);

            function checkTttWinner(board) {
                const lines = [
                    [0, 1, 2],
                    [3, 4, 5],
                    [6, 7, 8],
                    [0, 3, 6],
                    [1, 4, 7],
                    [2, 5, 8],
                    [0, 4, 8],
                    [2, 4, 6]
                ];
                for (const [a, b, c] of lines) {
                    if (board[a] && String(board[a]) === String(board[b]) && String(board[a]) === String(board[c]))
                        return board[a];
                }
                if (board.every(v => v)) return 'draw';
                return null;
            }

            async function loadTicTacToe() {
                if (!supabase) return;
                tttStatus.textContent = 'Loading board...';
                try {
                    const { data, error } = await supabase.from(TTT_TABLE).select('*').eq('id', 1).maybeSingle();
                    if (error) throw error;
                    if (data) { tttBoardState = data.board || Array(9).fill(null);
                        tttTurn = data.turn || 1;
                        tttWinner = data.winner || null; } else { tttBoardState = Array(9).fill(null);
                        tttTurn = 1;
                        tttWinner = null; }
                    renderTicTacToe();
                } catch (e) { console.error(e);
                    showToast('Could not load the game. Run the games SQL setup first.', { type: 'error' }); }
            }

            function renderTicTacToe() {
                tttBoard.innerHTML = '';
                tttBoardState.forEach((v, i) => {
                    const cell = document.createElement('button');
                    cell.type = 'button';
                    cell.className = 'ttt-cell';
                    cell.dataset.v = v || '';
                    cell.textContent = String(v) === '1' ? '♥' : String(v) === '2' ? '✦' : '';
                    cell.disabled = !!v || !!tttWinner || Number(tttAuthor) !== Number(tttTurn);
                    cell.addEventListener('click', () => playTttMove(i));
                    tttBoard.appendChild(cell);
                });
                if (tttWinner === 'draw') tttStatus.textContent = "It's a draw! Tap New game to play again.";
                else if (tttWinner) tttStatus.textContent = `${Number(tttWinner) === 2 ? 'M' : 'J'} wins! 🎉`;
                else tttStatus.textContent = Number(tttAuthor) === Number(tttTurn) ? 'Your move ✦' :
                    `Waiting for ${Number(tttTurn) === 2 ? 'M' : 'J'}'s move...`;
            }

            async function playTttMove(i) {
                if (!supabase || tttBoardState[i] || tttWinner || Number(tttAuthor) !== Number(tttTurn)) return;
                const board = [...tttBoardState];
                board[i] = tttAuthor;
                const winner = checkTttWinner(board);
                const nextTurn = Number(tttTurn) === 1 ? 2 : 1;
                const { error } = await supabase.from(TTT_TABLE).upsert({ id: 1, board, turn: winner ? tttTurn : nextTurn,
                    winner: winner || null, updated_at: new Date().toISOString() });
                if (error) { console.error(error);
                    showToast('Could not save your move.', { type: 'error' }); return; }
                tttBoardState = board;
                tttWinner = winner;
                tttTurn = winner ? tttTurn : nextTurn;
                renderTicTacToe();
                if (winner && winner !== 'draw') { burstConfetti(tttBoard);
                    haptic([30, 50, 30]); }
            }
            tttResetBtn.addEventListener('click', async() => {
                if (!supabase) return;
                const board = Array(9).fill(null);
                const { error } = await supabase.from(TTT_TABLE).upsert({ id: 1, board, turn: 1, winner: null,
                    updated_at: new Date().toISOString() });
                if (error) { showToast('Could not start a new game.', { type: 'error' }); return; }
                tttBoardState = board;
                tttTurn = 1;
                tttWinner = null;
                renderTicTacToe();
            });

            function startTttRealtime() {
                if (!supabase || tttRealtimeStarted) return;
                tttRealtimeStarted = true;
                supabase.channel('tictactoe-game').on('postgres_changes', { event: '*', schema: 'public',
                    table: TTT_TABLE }, () => {
                    if (!gamesWall.classList.contains('hidden') && !tictactoeView.classList.contains('hidden'))
                        loadTicTacToe();
                }).subscribe();
            }

            const c4Board = document.getElementById('c4Board'),
                c4Status = document.getElementById('c4Status'),
                c4ResetBtn = document.getElementById('c4ResetBtn'),
                c4AuthorToggle = document.getElementById('c4AuthorToggle');
            const C4_COLS = 7,
                C4_ROWS = 6;
            let c4Author = localStorage.getItem('ourLittleUniverseC4Author') === '2' ? '2' : '1',
                c4BoardState = Array(C4_COLS * C4_ROWS).fill(null),
                c4Turn = 1,
                c4Winner = null,
                c4RealtimeStarted = false,
                c4LastDropIndex = null,
                c4HoverCol = -1;

            function setC4Author(v) {
                c4Author = v;
                localStorage.setItem('ourLittleUniverseC4Author', v);
                c4AuthorToggle.dataset.author = v;
                c4AuthorToggle.setAttribute('aria-label',
                    `Currently playing as By ${v === '2' ? 'M' : 'J'} — tap to switch`);
                renderConnect4();
            }
            c4AuthorToggle.addEventListener('click', () => setC4Author(c4Author === '1' ? '2' : '1'));
            setC4Author(c4Author);

            function c4Index(col, row) { return row * C4_COLS + col; }

            function checkConnect4Winner(board) {
                const get = (c, r) => (c < 0 || c >= C4_COLS || r < 0 || r >= C4_ROWS) ? null : board[c4Index(c, r)];
                const dirs = [
                    [1, 0],
                    [0, 1],
                    [1, 1],
                    [1, -1]
                ];
                for (let c = 0; c < C4_COLS; c++) {
                    for (let r = 0; r < C4_ROWS; r++) {
                        const v = get(c, r);
                        if (!v) continue;
                        for (const [dc, dr] of dirs) {
                            let count = 1;
                            for (let k = 1; k < 4; k++) { if (get(c + dc * k, r + dr * k) === v) count++;
                                else break; }
                            if (count >= 4) return v;
                        }
                    }
                }
                if (board.every(v => v)) return 'draw';
                return null;
            }

            async function loadConnect4() {
                if (!supabase) return;
                c4Status.textContent = 'Loading board...';
                try {
                    const { data, error } = await supabase.from(CONNECT4_TABLE).select('*').eq('id', 1).maybeSingle();
                    if (error) throw error;
                    const total = C4_COLS * C4_ROWS;
                    if (data && Array.isArray(data.board) && data.board.length === total) {
                        c4BoardState = data.board;
                        c4Turn = data.turn || 1;
                        c4Winner = data.winner || null;
                    } else {
                        c4BoardState = Array(total).fill(null);
                        c4Turn = 1;
                        c4Winner = null;
                        if (data) {
                            try {
                                await supabase.from(CONNECT4_TABLE).upsert({ id: 1, board: c4BoardState, turn: 1,
                                    winner: null, updated_at: new Date().toISOString() });
                            } catch (repairErr) { console.error('Could not repair board:', repairErr); }
                        }
                    }
                    c4LastDropIndex = null;
                    renderConnect4();
                } catch (e) {
                    console.error(e);
                    showToast('Could not load Connect 4. Run the games SQL setup first.', { type: 'error' });
                }
            }

            function renderConnect4() {
                c4Board.innerHTML = '';
                for (let row = 0; row < C4_ROWS; row++) {
                    for (let col = 0; col < C4_COLS; col++) {
                        const idx = c4Index(col, row);
                        const v = c4BoardState[idx];
                        const cell = document.createElement('button');
                        cell.type = 'button';
                        cell.className = 'c4-cell' + (idx === c4LastDropIndex ? ' drop' : '') + (col === c4HoverCol &&
                            !c4Winner && Number(c4Author) === Number(c4Turn) && !v ? ' hover-target' : '');
                        cell.dataset.v = v || '';
                        cell.dataset.col = col;
                        cell.disabled = !!c4Winner || Number(c4Author) !== Number(c4Turn);
                        cell.addEventListener('click', () => playConnect4Move(col));
                        // Touch support: tap to play directly, no hover needed
                        cell.addEventListener('touchstart', (e) => {
                            // Let click handle it
                        }, { passive: true });
                        c4Board.appendChild(cell);
                    }
                }
                if (c4Winner === 'draw') c4Status.textContent = "It's a draw! Tap New game to play again.";
                else if (c4Winner) c4Status.textContent = `${Number(c4Winner) === 2 ? 'M' : 'J'} wins! 🎉`;
                else c4Status.textContent = Number(c4Author) === Number(c4Turn) ?
                    'Your move — tap a column ✦' : `Waiting for ${Number(c4Turn) === 2 ? 'M' : 'J'}'s move...`;
            }

            async function playConnect4Move(col) {
                if (!supabase || c4Winner || Number(c4Author) !== Number(c4Turn)) return;
                let targetRow = -1;
                for (let row = C4_ROWS - 1; row >= 0; row--) {
                    if (!c4BoardState[c4Index(col, row)]) { targetRow = row; break; }
                }
                if (targetRow === -1) return;
                const board = [...c4BoardState];
                const idx = c4Index(col, targetRow);
                board[idx] = c4Author;
                const winner = checkConnect4Winner(board);
                const nextTurn = Number(c4Turn) === 1 ? 2 : 1;
                const { error } = await supabase.from(CONNECT4_TABLE).upsert({ id: 1, board, turn: winner ? c4Turn :
                        nextTurn, winner: winner || null, updated_at: new Date().toISOString() });
                if (error) { console.error(error);
                    showToast('Could not save your move.', { type: 'error' }); return; }
                c4BoardState = board;
                c4Winner = winner;
                c4Turn = winner ? c4Turn : nextTurn;
                c4LastDropIndex = idx;
                renderConnect4();
                if (winner && winner !== 'draw') { burstConfetti(c4Board);
                    haptic([30, 50, 30]); }
                c4HoverCol = -1;
                setTimeout(() => { c4LastDropIndex = null;
                    renderConnect4(); }, 600);
            }
            c4ResetBtn.addEventListener('click', async() => {
                if (!supabase) return;
                const board = Array(C4_COLS * C4_ROWS).fill(null);
                const { error } = await supabase.from(CONNECT4_TABLE).upsert({ id: 1, board, turn: 1, winner: null,
                    updated_at: new Date().toISOString() });
                if (error) { showToast('Could not start a new game.', { type: 'error' }); return; }
                c4BoardState = board;
                c4Turn = 1;
                c4Winner = null;
                c4LastDropIndex = null;
                renderConnect4();
            });

            function startConnect4Realtime() {
                if (!supabase || c4RealtimeStarted) return;
                c4RealtimeStarted = true;
                supabase.channel('connect4-game').on('postgres_changes', { event: '*', schema: 'public',
                    table: CONNECT4_TABLE }, () => {
                    if (!gamesWall.classList.contains('hidden') && !connect4View.classList.contains('hidden'))
                        loadConnect4();
                }).subscribe();
            }

            /* ─── Dots and Boxes ─── */
            const dbBoard = document.getElementById('dbBoard'),
                dbStatus = document.getElementById('dbStatus'),
                dbResetBtn = document.getElementById('dbResetBtn'),
                dbAuthorToggle = document.getElementById('dbAuthorToggle');
            const DB_DOTS = 5,
                DB_BOX = DB_DOTS - 1,
                DB_CELL = 54,
                DB_PAD = 12,
                DB_SIZE = DB_BOX * DB_CELL + DB_PAD * 2,
                DB_LINE_COUNT = DB_DOTS * DB_BOX * 2,
                DB_BOX_COUNT = DB_BOX * DB_BOX;
            let dbAuthor = localStorage.getItem('ourLittleUniverseDbAuthor') === '2' ? '2' : '1',
                dbLines = Array(DB_LINE_COUNT).fill(null),
                dbBoxes = Array(DB_BOX_COUNT).fill(null),
                dbTurn = 1,
                dbWinner = null,
                dbRealtimeStarted = false;

            function setDbAuthor(v) {
                dbAuthor = v;
                localStorage.setItem('ourLittleUniverseDbAuthor', v);
                dbAuthorToggle.dataset.author = v;
                dbAuthorToggle.setAttribute('aria-label',
                    `Currently playing as By ${v === '2' ? 'M' : 'J'} — tap to switch`);
                renderDotsBoxes();
            }
            dbAuthorToggle.addEventListener('click', () => setDbAuthor(dbAuthor === '1' ? '2' : '1'));
            setDbAuthor(dbAuthor);

            function dbHIndex(r, c) { return r * DB_BOX + c; }

            function dbVIndex(r, c) { return DB_DOTS * DB_BOX + r * DB_DOTS + c; }

            function dbBoxEdges(br, bc) { return [dbHIndex(br, bc), dbHIndex(br + 1, bc), dbVIndex(br, bc), dbVIndex(
                    br, bc + 1)]; }

            function dbDotX(c) { return DB_PAD + c * DB_CELL; }

            function dbDotY(r) { return DB_PAD + r * DB_CELL; }

            function svgEl(tag, attrs) {
                const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
                Object.entries(attrs || {}).forEach(([k, v]) => el.setAttribute(k, v));
                return el;
            }

            async function loadDotsBoxes() {
                if (!supabase) return;
                dbStatus.textContent = 'Loading board...';
                try {
                    const { data, error } = await supabase.from(DOTS_BOXES_TABLE).select('*').eq('id', 1)
                        .maybeSingle();
                    if (error) throw error;
                    if (data && Array.isArray(data.lines) && data.lines.length === DB_LINE_COUNT && Array.isArray(data
                            .boxes) && data.boxes.length === DB_BOX_COUNT) {
                        dbLines = data.lines;
                        dbBoxes = data.boxes;
                        dbTurn = data.turn || 1;
                        dbWinner = data.winner || null;
                    } else {
                        dbLines = Array(DB_LINE_COUNT).fill(null);
                        dbBoxes = Array(DB_BOX_COUNT).fill(null);
                        dbTurn = 1;
                        dbWinner = null;
                        if (data) {
                            try {
                                await supabase.from(DOTS_BOXES_TABLE).upsert({ id: 1, lines: dbLines, boxes: dbBoxes,
                                    turn: 1, winner: null, updated_at: new Date().toISOString() });
                            } catch (repairErr) { console.error('Could not repair board:', repairErr); }
                        }
                    }
                    renderDotsBoxes();
                } catch (e) {
                    console.error(e);
                    showToast('Could not load Dots and Boxes. Run the games SQL setup first.', { type: 'error' });
                }
            }

            function dbScoreText() {
                let j = 0,
                    m = 0;
                dbBoxes.forEach(v => { if (Number(v) === 1) j++;
                    else if (Number(v) === 2) m++; });
                return `J: ${j} · M: ${m}`;
            }

            function renderDotsBoxes() {
                dbBoard.innerHTML = '';
                const svg = svgEl('svg', { viewBox: `0 0 ${DB_SIZE} ${DB_SIZE}`, 'aria-label':
                    'Dots and Boxes board' });
                const canPlay = !dbWinner && Number(dbAuthor) === Number(dbTurn);

                for (let br = 0; br < DB_BOX; br++) {
                    for (let bc = 0; bc < DB_BOX; bc++) {
                        const idx = br * DB_BOX + bc,
                            owner = dbBoxes[idx];
                        svg.appendChild(svgEl('rect', { class: 'db-box-fill' + (owner ? ` owner-${owner}` : ''),
                            x: dbDotX(bc), y: dbDotY(br), width: DB_CELL, height: DB_CELL, rx: 6 }));
                        const text = svgEl('text', { class: 'db-box-icon' + (owner ? ' shown' : ''),
                            x: dbDotX(bc) + DB_CELL / 2, y: dbDotY(br) + DB_CELL / 2 });
                        text.textContent = Number(owner) === 2 ? '✦' : owner ? '♥' : '';
                        svg.appendChild(text);
                    }
                }
                for (let r = 0; r < DB_DOTS; r++) {
                    for (let c = 0; c < DB_BOX; c++) {
                        const idx = dbHIndex(r, c),
                            owner = dbLines[idx],
                            x1 = dbDotX(c),
                            x2 = dbDotX(c + 1),
                            y = dbDotY(r),
                            clickable = !owner && canPlay;
                        svg.appendChild(svgEl('line', { class: 'db-line-visible' + (owner ? ` owner-${owner}` : ''),
                            x1, y1: y, x2, y2: y }));
                        const hit = svgEl('line', { class: 'db-line-hit' + (clickable ? '' : ' db-disabled'), x1, y1: y,
                            x2, y2: y });
                        if (clickable) hit.addEventListener('click', () => playDotsBoxesMove(idx));
                        svg.appendChild(hit);
                    }
                }
                for (let r = 0; r < DB_BOX; r++) {
                    for (let c = 0; c < DB_DOTS; c++) {
                        const idx = dbVIndex(r, c),
                            owner = dbLines[idx],
                            x = dbDotX(c),
                            y1 = dbDotY(r),
                            y2 = dbDotY(r + 1),
                            clickable = !owner && canPlay;
                        svg.appendChild(svgEl('line', { class: 'db-line-visible' + (owner ? ` owner-${owner}` : ''),
                            x1: x, y1, x2: x, y2 }));
                        const hit = svgEl('line', { class: 'db-line-hit' + (clickable ? '' : ' db-disabled'), x1: x, y1,
                            x2: x, y2 });
                        if (clickable) hit.addEventListener('click', () => playDotsBoxesMove(idx));
                        svg.appendChild(hit);
                    }
                }
                for (let r = 0; r < DB_DOTS; r++)
                    for (let c = 0; c < DB_DOTS; c++)
                        svg.appendChild(svgEl('circle', { class: 'db-dot', cx: dbDotX(c), cy: dbDotY(r), r: 4 }));

                dbBoard.appendChild(svg);

                if (dbWinner === 'draw') dbStatus.textContent = `It's a draw! ${dbScoreText()}`;
                else if (dbWinner) dbStatus.textContent = `${Number(dbWinner) === 2 ? 'M' : 'J'} wins! 🎉 ${dbScoreText()}`;
                else dbStatus.textContent = (Number(dbAuthor) === Number(dbTurn) ? 'Your move — tap a line ✦' :
                    `Waiting for ${Number(dbTurn) === 2 ? 'M' : 'J'}'s move...`) + ' · ' + dbScoreText();
            }

            async function playDotsBoxesMove(lineIdx) {
                if (!supabase || dbWinner || dbLines[lineIdx] || Number(dbAuthor) !== Number(dbTurn)) return;
                const lines = [...dbLines];
                lines[lineIdx] = dbAuthor;
                const boxes = [...dbBoxes];
                let completedAny = false;
                for (let br = 0; br < DB_BOX; br++) {
                    for (let bc = 0; bc < DB_BOX; bc++) {
                        const bIdx = br * DB_BOX + bc;
                        if (boxes[bIdx]) continue;
                        const edges = dbBoxEdges(br, bc);
                        if (edges.includes(lineIdx) && edges.every(e => lines[e])) {
                            boxes[bIdx] = dbAuthor;
                            completedAny = true;
                        }
                    }
                }
                let winner = null;
                if (lines.every(v => v)) {
                    let j = 0,
                        m = 0;
                    boxes.forEach(v => { if (Number(v) === 1) j++;
                        else if (Number(v) === 2) m++; });
                    winner = j === m ? 'draw' : (j > m ? '1' : '2');
                }
                const nextTurn = completedAny && !winner ? dbTurn : (Number(dbTurn) === 1 ? 2 : 1);
                const { error } = await supabase.from(DOTS_BOXES_TABLE).upsert({ id: 1, lines, boxes, turn: nextTurn,
                    winner: winner || null, updated_at: new Date().toISOString() });
                if (error) { console.error(error);
                    showToast('Could not save your move.', { type: 'error' }); return; }
                dbLines = lines;
                dbBoxes = boxes;
                dbTurn = nextTurn;
                dbWinner = winner;
                renderDotsBoxes();
                if (completedAny) haptic(15);
                if (winner && winner !== 'draw') { burstConfetti(dbBoard);
                    haptic([30, 50, 30]); }
            }
            dbResetBtn.addEventListener('click', async() => {
                if (!supabase) return;
                const lines = Array(DB_LINE_COUNT).fill(null),
                    boxes = Array(DB_BOX_COUNT).fill(null);
                const { error } = await supabase.from(DOTS_BOXES_TABLE).upsert({ id: 1, lines, boxes, turn: 1,
                    winner: null, updated_at: new Date().toISOString() });
                if (error) { showToast('Could not start a new game.', { type: 'error' }); return; }
                dbLines = lines;
                dbBoxes = boxes;
                dbTurn = 1;
                dbWinner = null;
                renderDotsBoxes();
            });

            function startDotsBoxesRealtime() {
                if (!supabase || dbRealtimeStarted) return;
                dbRealtimeStarted = true;
                supabase.channel('dots-boxes-game').on('postgres_changes', { event: '*', schema: 'public',
                    table: DOTS_BOXES_TABLE }, () => {
                    if (!gamesWall.classList.contains('hidden') && !dotsBoxesView.classList.contains('hidden'))
                        loadDotsBoxes();
                }).subscribe();
            }

            const TRUTH_PROMPTS = [
                "What's a small thing I do that always makes you smile?",
                "What's a memory of us you replay in your head?",
                "What's something you were nervous to tell me at first?",
                "What's one thing you'd love for us to do more of?",
                "What's a habit of mine you secretly love?",
                "What's the moment you knew you liked me?",
                "What's something you want us to try together someday?",
                "What's a silly fear you've never told me?"
            ];
            const DARE_PROMPTS = [
                "Send your partner a voice note telling them why you love them.",
                "Give your partner a genuine compliment right now.",
                "Recreate your first photo together's pose.",
                "Write a two-line poem about your partner, right now.",
                "Text your partner a memory that always makes you laugh.",
                "Do your best impression of your partner for 10 seconds.",
                "Show Boobs 😂😙",
                "Tell I love you 20 times to your partner."
            ];
            const tdJar = document.getElementById('tdJar'),
                tdJarIcon = document.getElementById('tdJarIcon'),
                tdHint = document.getElementById('tdHint'),
                tdCard = document.getElementById('tdCard'),
                tdType = document.getElementById('tdType'),
                tdPromptText = document.getElementById('tdPromptText'),
                tdPullBtn = document.getElementById('tdPullBtn');
            let tdLastPrompt = null;

            function pullTruthOrDare() {
                tdJar.classList.remove('shaking');
                void tdJar.offsetWidth;
                tdJar.classList.add('shaking');
                haptic(12);
                const isDare = Math.random() < 0.5;
                const pool = isDare ? DARE_PROMPTS : TRUTH_PROMPTS;
                let prompt = pool[Math.floor(Math.random() * pool.length)];
                if (pool.length > 1) { while (prompt === tdLastPrompt) { prompt = pool[Math.floor(Math.random() * pool
                        .length)]; } }
                tdLastPrompt = prompt;
                tdType.textContent = isDare ? 'Dare' : 'Truth';
                tdType.className = 'td-type' + (isDare ? ' dare' : '');
                tdPromptText.textContent = prompt;
                tdCard.classList.remove('hidden');
                void tdCard.offsetWidth;
                tdCard.style.animation = 'none';
                void tdCard.offsetWidth;
                tdCard.style.animation = '';
                tdHint.textContent = 'Tap the jar for another';
            }

            function resetTruthDare() {
                tdCard.classList.add('hidden');
                tdHint.textContent = 'Tap the jar to pull a prompt';
                tdLastPrompt = null;
            }
            tdJar.addEventListener('click', pullTruthOrDare);
            tdPullBtn.addEventListener('click', pullTruthOrDare);

            const ocGrid = document.getElementById('ocGrid'),
                ocScoreEl = document.getElementById('ocScore'),
                ocHint = document.getElementById('ocHint'),
                ocTimerFill = document.getElementById('ocTimerFill'),
                ocGameOver = document.getElementById('ocGameOver'),
                ocFinalScore = document.getElementById('ocFinalScore'),
                ocPlayAgainBtn = document.getElementById('ocPlayAgainBtn'),
                ocLeaderboard = document.getElementById('ocLeaderboard'),
                oddColorAuthorToggle = document.getElementById('oddColorAuthorToggle');
            let oddColorAuthor = localStorage.getItem('ourLittleUniverseOddColorAuthor') === '2' ? '2' : '1',
                ocRound = 0,
                ocScore = 0,
                ocOddIndex = -1,
                ocTimeout = null,
                ocPlaying = false;

            function setOddColorAuthor(v) {
                oddColorAuthor = v;
                localStorage.setItem('ourLittleUniverseOddColorAuthor', v);
                oddColorAuthorToggle.dataset.author = v;
                oddColorAuthorToggle.setAttribute('aria-label',
                    `Currently playing as By ${v === '2' ? 'M' : 'J'} — tap to switch`);
            }
            oddColorAuthorToggle.addEventListener('click', () => setOddColorAuthor(oddColorAuthor === '1' ? '2' : '1'));
            setOddColorAuthor(oddColorAuthor);

            function oddColorGridSize(round) { return Math.min(2 + Math.floor((round - 1) / 2), 6); }

            function oddColorLightnessDiff(round) { return Math.max(5, 20 - round); }

            function oddColorTimeLimit(round) { return Math.max(900, 3000 - round * 130); }

            function startOddColorGame() {
                ocRound = 0;
                ocScore = 0;
                ocPlaying = true;
                ocGameOver.classList.add('hidden');
                ocGrid.classList.remove('hidden');
                ocHint.classList.remove('hidden');
                ocTimerFill.parentElement.classList.remove('hidden');
                ocScoreEl.textContent = 'Score: 0';
                nextOddColorRound();
            }

            function nextOddColorRound() {
                ocRound++;
                ocScoreEl.textContent = `Score: ${ocScore}`;
                const size = oddColorGridSize(ocRound);
                const diff = oddColorLightnessDiff(ocRound);
                const timeLimit = oddColorTimeLimit(ocRound);
                const hue = Math.floor(Math.random() * 360);
                const baseLightness = 42 + Math.random() * 16;
                const direction = Math.random() < 0.5 ? 1 : -1;
                const oddLightness = Math.max(14, Math.min(86, baseLightness + direction * diff));
                const total = size * size;
                ocOddIndex = Math.floor(Math.random() * total);
                ocGrid.style.gridTemplateColumns = `repeat(${size},1fr)`;
                ocGrid.innerHTML = '';
                for (let i = 0; i < total; i++) {
                    const tile = document.createElement('button');
                    tile.type = 'button';
                    tile.className = 'oc-tile';
                    const lightness = i === ocOddIndex ? oddLightness : baseLightness;
                    tile.style.background = `hsl(${hue},62%,${lightness}%)`;
                    tile.addEventListener('click', () => handleOddColorTap(i));
                    ocGrid.appendChild(tile);
                }
                ocTimerFill.style.transition = 'none';
                ocTimerFill.style.width = '100%';
                void ocTimerFill.offsetWidth;
                ocTimerFill.style.transition = `width ${timeLimit}ms linear`;
                requestAnimationFrame(() => { ocTimerFill.style.width = '0%'; });
                clearTimeout(ocTimeout);
                ocTimeout = setTimeout(() => endOddColorGame(), timeLimit);
            }

            function handleOddColorTap(i) {
                if (!ocPlaying) return;
                if (i === ocOddIndex) {
                    ocScore++;
                    haptic(10);
                    clearTimeout(ocTimeout);
                    nextOddColorRound();
                } else {
                    haptic([20, 30, 20]);
                    endOddColorGame();
                }
            }

            async function endOddColorGame() {
                if (!ocPlaying) return;
                ocPlaying = false;
                clearTimeout(ocTimeout);
                ocHint.classList.add('hidden');
                ocTimerFill.parentElement.classList.add('hidden');
                Array.from(ocGrid.children).forEach(tile => { tile.disabled = true; });
                const correctTile = ocGrid.children[ocOddIndex];
                if (correctTile) correctTile.classList.add('oc-reveal');
                ocGameOver.classList.remove('hidden');
                ocFinalScore.textContent = ocScore === 0 ? "Didn't quite get one — tap Play again!" :
                    `You scored ${ocScore}! 🎉`;
                if (!supabase) return;
                try {
                    await supabase.from(GAME_SCORES_TABLE).insert({ game: 'oddcolor', author: Number(oddColorAuthor),
                        moves: ocScore, seconds: 0 });
                    await trimLeaderboard('oddcolor', 'moves', false);
                    loadOddColorLeaderboard();
                } catch (err) { console.error('Could not save odd-color score:', err); }
            }

            async function loadOddColorLeaderboard() {
                if (!supabase) return;
                try {
                    const { data, error } = await supabase.from(GAME_SCORES_TABLE).select('*').eq('game', 'oddcolor')
                        .order('moves', { ascending: false }).limit(5);
                    if (error) throw error;
                    if (!data || !data.length) { ocLeaderboard.innerHTML = 'No scores yet — be the first!'; return; }
                    ocLeaderboard.innerHTML = '<b>Best scores</b><br>' + data.map((s, i) =>
                        `${i + 1}. ${leaderName(s.author)} — ${s.moves}`).join('<br>');
                } catch (e) { console.error('Could not load odd-color leaderboard. Run the games SQL setup first.', e); }
            }
            ocPlayAgainBtn.addEventListener('click', startOddColorGame);

            /* ─── Catch the Hearts ─── */
            const chArena = document.getElementById('chArena'),
                chBasket = document.getElementById('chBasket'),
                chScoreEl = document.getElementById('chScore'),
                chHint = document.getElementById('chHint'),
                chGameOver = document.getElementById('chGameOver'),
                chFinalScore = document.getElementById('chFinalScore'),
                chPlayAgainBtn = document.getElementById('chPlayAgainBtn'),
                chLeaderboard = document.getElementById('chLeaderboard'),
                chAuthorToggle = document.getElementById('chAuthorToggle');
            let chAuthor = localStorage.getItem('ourLittleUniverseChAuthor') === '2' ? '2' : '1',
                chScore = 0,
                chItems = [],
                chRunning = false,
                chRAF = null,
                chLastTs = 0,
                chStartTs = 0,
                chLastSpawn = 0,
                chBasketX = 0;

            function setChAuthor(v) {
                chAuthor = v;
                localStorage.setItem('ourLittleUniverseChAuthor', v);
                chAuthorToggle.dataset.author = v;
                chAuthorToggle.setAttribute('aria-label',
                    `Currently playing as By ${v === '2' ? 'M' : 'J'} — tap to switch`);
            }
            chAuthorToggle.addEventListener('click', () => setChAuthor(chAuthor === '1' ? '2' : '1'));
            setChAuthor(chAuthor);

            function chElapsedSeconds() { return chStartTs ? Math.max(0, (chLastTs - chStartTs) / 1000) : 0; }

            function chSpawnInterval() { return Math.max(380, 1150 - chElapsedSeconds() * 26); }

            function chFallSpeed() { return Math.min(.46, .11 + chElapsedSeconds() * .012); }

            function chBombChance() { return Math.min(.45, .15 + chElapsedSeconds() * .006); }

            function chSetBasketX(clientX) {
                const rect = chArena.getBoundingClientRect();
                const w = chBasket.offsetWidth || 54;
                let x = clientX - rect.left - w / 2;
                x = Math.max(0, Math.min(rect.width - w, x));
                chBasketX = x;
                chBasket.style.left = x + 'px';
            }

            function chPointerMove(e) {
                if (!chRunning) return;
                const point = e.touches ? e.touches[0] : e;
                chSetBasketX(point.clientX);
            }
            chArena.addEventListener('pointerdown', chPointerMove);
            chArena.addEventListener('pointermove', chPointerMove);

            function chSpawnItem() {
                const rect = chArena.getBoundingClientRect();
                const isBomb = Math.random() < chBombChance();
                const size = 30;
                const el = document.createElement('span');
                el.className = 'ch-item';
                el.textContent = isBomb ? '💣' : (Math.random() < .5 ? '💗' : '💖');
                const x = Math.random() * Math.max(1, rect.width - size);
                el.style.left = x + 'px';
                el.style.top = '-30px';
                chArena.appendChild(el);
                chItems.push({ el, x, y: -30, size, isBomb });
            }

            function chUpdateScore() { chScoreEl.textContent = `Score: ${chScore}`; }

            function chLoop(ts) {
                if (!chRunning) return;
                if (!chLastTs) chLastTs = ts;
                if (!chStartTs) chStartTs = ts;
                const dt = ts - chLastTs;
                chLastTs = ts;
                if (ts - chLastSpawn > chSpawnInterval()) { chSpawnItem();
                    chLastSpawn = ts; }
                const rect = chArena.getBoundingClientRect();
                const basketW = chBasket.offsetWidth || 54,
                    basketTop = rect.height - 54,
                    speed = chFallSpeed();
                for (let i = chItems.length - 1; i >= 0; i--) {
                    const it = chItems[i];
                    it.y += speed * dt;
                    it.el.style.top = it.y + 'px';
                    if (it.y + it.size >= basketTop && it.x + it.size > chBasketX && it.x < chBasketX + basketW) {
                        it.el.remove();
                        chItems.splice(i, 1);
                        if (it.isBomb) { finishCatchHearts();
                            return; }
                        chScore++;
                        chUpdateScore();
                        haptic(10);
                        continue;
                    }
                    if (it.y > rect.height) { it.el.remove();
                        chItems.splice(i, 1); }
                }
                chRAF = requestAnimationFrame(chLoop);
            }

            function startCatchHeartsGame() {
                stopCatchHeartsGame();
                chScore = 0;
                chUpdateScore();
                chGameOver.classList.add('hidden');
                chHint.classList.remove('hidden');
                chLastTs = 0;
                chStartTs = 0;
                chLastSpawn = 0;
                chRunning = true;
                requestAnimationFrame(() => {
                    const rect = chArena.getBoundingClientRect();
                    chSetBasketX(rect.left + rect.width / 2);
                    chRAF = requestAnimationFrame(chLoop);
                });
            }

            function stopCatchHeartsGame() {
                chRunning = false;
                if (chRAF) cancelAnimationFrame(chRAF);
                chRAF = null;
                chItems.forEach(it => it.el.remove());
                chItems = [];
            }

            async function finishCatchHearts() {
                stopCatchHeartsGame();
                haptic([20, 30, 20]);
                chGameOver.classList.remove('hidden');
                chFinalScore.textContent = chScore === 0 ? "Caught a bomb! Tap Play again to try once more." :
                    `You caught ${chScore}! 🎉`;
                if (!supabase) return;
                try {
                    await supabase.from(GAME_SCORES_TABLE).insert({ game: 'catchhearts', author: Number(chAuthor),
                        moves: chScore, seconds: 0 });
                    await trimLeaderboard('catchhearts', 'moves', false);
                    loadCatchHeartsLeaderboard();
                } catch (err) { console.error('Could not save catch-the-hearts score:', err); }
            }

            async function loadCatchHeartsLeaderboard() {
                if (!supabase) return;
                try {
                    const { data, error } = await supabase.from(GAME_SCORES_TABLE).select('*').eq('game',
                        'catchhearts').order('moves', { ascending: false }).limit(5);
                    if (error) throw error;
                    if (!data || !data.length) { chLeaderboard.innerHTML = 'No scores yet — be the first!';
                        return; }
                    chLeaderboard.innerHTML = '<b>Best scores</b><br>' + data.map((s, i) =>
                        `${i + 1}. ${leaderName(s.author)} — ${s.moves}`).join('<br>');
                } catch (e) { console.error(
                    'Could not load catch-the-hearts leaderboard. Run the games SQL setup first.', e); }
            }
            chPlayAgainBtn.addEventListener('click', startCatchHeartsGame);

            /* ─── Simon Says ─── */
            const simonSizePicker = document.getElementById('simonSizePicker'),
                simonSizeRow = document.getElementById('simonSizeRow'),
                simonPlayArea = document.getElementById('simonPlayArea'),
                simonChangeSizeBtn = document.getElementById('simonChangeSizeBtn'),
                simonBoardEl = document.getElementById('simonBoard'),
                simonScoreEl = document.getElementById('simonScore'),
                simonHint = document.getElementById('simonHint'),
                simonStartBtn = document.getElementById('simonStartBtn'),
                simonGameOver = document.getElementById('simonGameOver'),
                simonFinalScore = document.getElementById('simonFinalScore'),
                simonPlayAgainBtn = document.getElementById('simonPlayAgainBtn'),
                simonLeaderboard = document.getElementById('simonLeaderboard'),
                simonAuthorToggle = document.getElementById('simonAuthorToggle');
            const SIMON_SIZES = [2, 4, 6];
            let simonAuthor = localStorage.getItem('ourLittleUniverseSimonAuthor') === '2' ? '2' : '1',
                simonSize = 2,
                simonTiles = [],
                simonSequence = [],
                simonPlayerStep = 0,
                simonShowing = false,
                simonPlaying = false,
                simonTimeouts = [];

            function setSimonAuthor(v) {
                simonAuthor = v;
                localStorage.setItem('ourLittleUniverseSimonAuthor', v);
                simonAuthorToggle.dataset.author = v;
                simonAuthorToggle.setAttribute('aria-label',
                    `Currently playing as By ${v === '2' ? 'M' : 'J'} — tap to switch`);
            }
            simonAuthorToggle.addEventListener('click', () => setSimonAuthor(simonAuthor === '1' ? '2' : '1'));
            setSimonAuthor(simonAuthor);

            function simonColorsFor(n) {
                if (n <= 4) return ['var(--rose-deep)', 'var(--gold)', 'var(--sage)', 'var(--lavender)'].slice(0, n);
                const colors = [];
                for (let i = 0; i < n; i++) colors.push(`hsl(${Math.round(i * 360 / n)},62%,55%)`);
                return colors;
            }

            function renderSimonBoard(size) {
                simonBoardEl.innerHTML = '';
                simonBoardEl.style.gridTemplateColumns = `repeat(${size},1fr)`;
                const boardPx = size === 2 ? 220 : size === 4 ? 280 : 320;
                simonBoardEl.style.width = `min(${boardPx}px, 88vw)`;
                const total = size * size,
                    colors = simonColorsFor(total),
                    radius = size === 2 ? '18px' : size === 4 ? '12px' : '8px';
                for (let i = 0; i < total; i++) {
                    const tile = document.createElement('button');
                    tile.type = 'button';
                    tile.className = 'simon-tile';
                    tile.dataset.i = i;
                    tile.style.setProperty('--tile-color', colors[i]);
                    tile.style.borderRadius = radius;
                    tile.disabled = true;
                    tile.addEventListener('click', () => handleSimonTap(i));
                    simonBoardEl.appendChild(tile);
                }
                simonTiles = Array.from(simonBoardEl.children);
            }

            function showSimonSizePicker() {
                stopSimonSequence();
                simonSizePicker.classList.remove('hidden');
                simonPlayArea.classList.add('hidden');
                renderSimonSizePicker();
            }

            function renderSimonSizePicker() {
                simonSizeRow.innerHTML = '';
                SIMON_SIZES.forEach(size => {
                    const btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'memory-size-btn';
                    btn.innerHTML = `${size}×${size}<small>${size === 2 ? 'easy' : size === 4 ? 'harder' : 'hardest'}</small>`;
                    btn.addEventListener('click', () => {
                        simonSize = size;
                        simonSizePicker.classList.add('hidden');
                        simonPlayArea.classList.remove('hidden');
                        renderSimonBoard(size);
                        resetSimonGame();
                        loadSimonLeaderboard();
                    });
                    simonSizeRow.appendChild(btn);
                });
            }
            simonChangeSizeBtn.addEventListener('click', showSimonSizePicker);

            function stopSimonSequence() {
                simonTimeouts.forEach(t => clearTimeout(t));
                simonTimeouts = [];
                simonShowing = false;
                simonPlaying = false;
                simonTiles.forEach(t => { t.disabled = true;
                    t.classList.remove('active', 'wrong'); });
            }

            function resetSimonGame() {
                stopSimonSequence();
                simonSequence = [];
                simonPlayerStep = 0;
                simonScoreEl.textContent = 'Level: 0';
                simonHint.textContent = 'Watch the sequence, then repeat it';
                simonGameOver.classList.add('hidden');
                simonStartBtn.classList.remove('hidden');
            }

            function simonFlash(tile, ms) {
                return new Promise(resolve => {
                    tile.classList.add('active');
                    const t1 = setTimeout(() => {
                        tile.classList.remove('active');
                        const t2 = setTimeout(resolve, 180);
                        simonTimeouts.push(t2);
                    }, ms);
                    simonTimeouts.push(t1);
                });
            }

            function simonSpeedFor(level) {
                const base = simonSize === 2 ? 620 : simonSize === 4 ? 560 : 500,
                    floor = simonSize === 2 ? 320 : simonSize === 4 ? 260 : 200,
                    step = simonSize === 2 ? 12 : simonSize === 4 ? 16 : 20;
                return Math.max(floor, base - level * step);
            }

            async function playSimonSequence() {
                simonShowing = true;
                simonTiles.forEach(t => t.disabled = true);
                simonHint.textContent = 'Watch closely...';
                const speed = simonSpeedFor(simonSequence.length);
                await new Promise(r => { const t = setTimeout(r, 450);
                    simonTimeouts.push(t); });
                for (const i of simonSequence) {
                    if (!simonPlaying) return;
                    await simonFlash(simonTiles[i], speed);
                }
                if (!simonPlaying) return;
                simonShowing = false;
                simonPlayerStep = 0;
                simonTiles.forEach(t => t.disabled = false);
                simonHint.textContent = 'Your turn — repeat it';
            }

            function simonNextRound() {
                simonSequence.push(Math.floor(Math.random() * simonSize * simonSize));
                simonScoreEl.textContent = `Level: ${simonSequence.length}`;
                playSimonSequence();
            }

            function startSimonGame() {
                stopSimonSequence();
                simonSequence = [];
                simonPlayerStep = 0;
                simonPlaying = true;
                simonGameOver.classList.add('hidden');
                simonStartBtn.classList.add('hidden');
                simonNextRound();
            }

            function handleSimonTap(i) {
                if (!simonPlaying || simonShowing) return;
                const tile = simonTiles[i];
                if (simonSequence[simonPlayerStep] === i) {
                    simonFlash(tile, 200);
                    simonPlayerStep++;
                    if (simonPlayerStep === simonSequence.length) {
                        simonTiles.forEach(t => t.disabled = true);
                        const t = setTimeout(() => { if (simonPlaying) simonNextRound(); }, 700);
                        simonTimeouts.push(t);
                    }
                } else {
                    tile.classList.add('wrong');
                    haptic([20, 30, 20]);
                    endSimonGame();
                }
            }

            async function endSimonGame() {
                if (!simonPlaying) return;
                simonPlaying = false;
                simonShowing = false;
                simonTiles.forEach(t => t.disabled = true);
                const finalLevel = Math.max(0, simonSequence.length - 1);
                simonGameOver.classList.remove('hidden');
                simonFinalScore.textContent = finalLevel === 0 ? "Didn't quite get one — tap Play again!" :
                    `You reached level ${finalLevel}! 🎉`;
                if (!supabase) return;
                const gameKey = `simon-${simonSize}x${simonSize}`;
                try {
                    await supabase.from(GAME_SCORES_TABLE).insert({ game: gameKey, author: Number(simonAuthor),
                        moves: finalLevel, seconds: 0 });
                    await trimLeaderboard(gameKey, 'moves', false);
                    loadSimonLeaderboard();
                } catch (err) { console.error('Could not save Simon Says score:', err); }
            }

            async function loadSimonLeaderboard() {
                if (!supabase) return;
                const gameKey = `simon-${simonSize}x${simonSize}`;
                try {
                    const { data, error } = await supabase.from(GAME_SCORES_TABLE).select('*').eq('game', gameKey)
                        .order('moves', { ascending: false }).limit(5);
                    if (error) throw error;
                    if (!data || !data.length) { simonLeaderboard.innerHTML =
                        `No scores yet for ${simonSize}×${simonSize} — be the first!`;
                        return; }
                    simonLeaderboard.innerHTML = `<b>Best levels (${simonSize}×${simonSize})</b><br>` + data.map((s,
                        i) => `${i + 1}. ${leaderName(s.author)} — level ${s.moves}`).join('<br>');
                } catch (e) { console.error('Could not load Simon Says leaderboard. Run the games SQL setup first.',
                    e); }
            }
            simonStartBtn.addEventListener('click', startSimonGame);
            simonPlayAgainBtn.addEventListener('click', startSimonGame);

            /* ─── Break glass ─── */
            const ANGER_LOG_TABLE = 'anger_log';
            const breakGlassBtn = document.getElementById('breakGlassBtn'),
                glassModal = document.getElementById('glassModal'),
                glassModalClose = document.getElementById('glassModalClose'),
                glassWhoStep = document.getElementById('glassWhoStep'),
                glassWhoOptions = document.getElementById('glassWhoOptions'),
                glassReasonInput = document.getElementById('glassReasonInput'),
                glassReasonMic = document.getElementById('glassReasonMic'),
                glassReasonVoice = document.getElementById('glassReasonVoice'),
                glassWhoContinue = document.getElementById('glassWhoContinue'),
                glassAngerChoice = document.getElementById('glassAngerChoice'),
                glassAngerBack = document.getElementById('glassAngerBack'),
                glassPane = document.getElementById('glassPane'),
                glassCrackSvg = document.getElementById('glassCrack'),
                glassHint = document.getElementById('glassHint'),
                glassTapCounter = document.getElementById('glassTapCounter'),
                glassNote = document.getElementById('glassNote'),
                glassNoteText = document.getElementById('glassNoteText'),
                glassEditBtn = document.getElementById('glassEditBtn'),
                glassEditForm = document.getElementById('glassEditForm'),
                glassNoteInput = document.getElementById('glassNoteInput'),
                glassEditCancel = document.getElementById('glassEditCancel'),
                angerHistoryBtn = document.getElementById('angerHistoryBtn'),
                angerHistoryModal = document.getElementById('angerHistoryModal'),
                angerHistoryClose = document.getElementById('angerHistoryClose'),
                angerHistoryBack = document.getElementById('angerHistoryBack'),
                angerHistoryList = document.getElementById('angerHistoryList'),
                angerHistoryEmpty = document.getElementById('angerHistoryEmpty');
            let glassSelectedWho = null;
            let glassCurrentEntryId = null;
            let glassReasonVoiceClip = null;
            const DEFAULT_GLASS_NOTE =
                "Hey love. Whatever just happened, it doesn't change us. Let's breathe for a second — I love you more than I'm upset right now, and I'd rather work this out together than win it. Come find me when you're ready? 🤍";
            const ANGER_LEVELS = [
                { label: '😑 Mehh', taps: 10, intensity: 1 },
                { label: '😕 Not that much', taps: 20, intensity: 1.35 },
                { label: '😠 Angry', taps: 30, intensity: 1.7 },
                { label: '🤬 Pichi lestundi nee meeda', taps: 40, intensity: 2.2 },
                { label: '💥 Ayipoyindi nee bratuku ayipoyindi kutha chekkesta le neeku', taps: 50, intensity: 2.8 }
            ];
            let breakGlassMessage = DEFAULT_GLASS_NOTE,
                glassBroken = false,
                glassTapCount = 0,
                glassLevel = ANGER_LEVELS[0];

            function resetGlass() {
                glassBroken = false;
                glassTapCount = 0;
                glassCurrentEntryId = null;
                glassCrackSvg.innerHTML = '';
                glassPane.classList.remove('cracking', 'broken');
                glassPane.classList.add('hidden');
                glassPane.style.removeProperty('--shake-amt');
                glassHint.style.display = '';
                glassHint.textContent = 'tap the glass to break it';
                glassTapCounter.textContent = '';
                glassTapCounter.classList.remove('visible');
                glassNote.classList.add('hidden');
                glassEditForm.classList.add('hidden');
                glassAngerChoice.classList.add('hidden');
                glassSelectedWho = null;
                glassReasonInput.value = '';
                glassReasonVoiceClip = null;
                renderVoiceAttachment(glassReasonVoice, null, () => {});
                glassWhoOptions.querySelectorAll('.glass-who-btn').forEach(b => b.classList.remove('active'));
                glassWhoContinue.disabled = true;
                glassWhoStep.classList.remove('hidden');
            }
            breakGlassBtn.addEventListener('click', () => {
                resetGlass();
                glassNoteText.textContent = breakGlassMessage;
                glassModal.classList.remove('hidden');
                openBackable('anger', closeAngerFlow);
            });
            glassModalClose.addEventListener('click', () => backableClose('anger'));
            glassModal.addEventListener('click', e => { if (e.target === glassModal) backableClose('anger'); });
            glassWhoOptions.querySelectorAll('.glass-who-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    glassSelectedWho = btn.dataset.who;
                    glassWhoOptions.querySelectorAll('.glass-who-btn').forEach(b => b.classList.toggle('active', b ===
                        btn));
                    glassWhoContinue.disabled = false;
                    haptic(8);
                });
            });
            glassWhoContinue.addEventListener('click', async() => {
                if (!glassSelectedWho) return;
                const reason = glassReasonInput.value.trim();
                glassWhoStep.classList.add('hidden');
                glassAngerChoice.classList.remove('hidden');
                haptic(10);
                if (supabase) {
                    try {
                        const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                        const patch = { who: glassSelectedWho, reason: reason ? (vaultReady ? await window
                            .vaultEncryptText(reason) : reason) : null };
                        if (glassReasonVoiceClip) { patch.reason_audio_url = glassReasonVoiceClip.url;
                            patch.reason_audio_path = glassReasonVoiceClip.path; }
                        if (glassCurrentEntryId) {
                            await supabase.from(ANGER_LOG_TABLE).update(patch).eq('id', glassCurrentEntryId);
                        } else {
                            const { data, error } = await supabase.from(ANGER_LOG_TABLE).insert(patch).select()
                                .single();
                            if (!error && data) glassCurrentEntryId = data.id;
                        }
                    } catch (err) { console.error('Could not log fight entry:', err); }
                }
            });
            createMiniVoiceRecorder({
                button: glassReasonMic,
                onSaved: async({ url, path }) => {
                    glassReasonVoiceClip = { url, path };
                    renderVoiceAttachment(glassReasonVoice, glassReasonVoiceClip, () => {
                        glassReasonVoiceClip = null;
                        renderVoiceAttachment(glassReasonVoice, null, () => {});
                        if (glassCurrentEntryId && supabase) {
                            supabase.from(ANGER_LOG_TABLE).update({ reason_audio_url: null, reason_audio_path: null })
                                .eq('id', glassCurrentEntryId).then(() => {});
                        }
                    });
                    if (glassCurrentEntryId && supabase) {
                        await supabase.from(ANGER_LOG_TABLE).update({ reason_audio_url: url, reason_audio_path: path })
                            .eq('id', glassCurrentEntryId);
                    }
                    showToast('Voice message added!');
                    haptic(12);
                }
            });
            glassAngerBack.addEventListener('click', () => {
                glassAngerChoice.classList.add('hidden');
                glassWhoStep.classList.remove('hidden');
            });
            glassAngerChoice.querySelectorAll('button[data-level]').forEach(btn => {
                btn.addEventListener('click', () => {
                    glassLevel = ANGER_LEVELS[Number(btn.dataset.level)] || ANGER_LEVELS[0];
                    glassTapCount = 0;
                    glassCrackSvg.innerHTML = '';
                    glassPane.classList.remove('cracking', 'broken');
                    glassPane.style.setProperty('--shake-amt', glassLevel.intensity);
                    glassHint.style.display = '';
                    glassHint.textContent = 'tap the glass to break it';
                    glassTapCounter.textContent = '';
                    glassTapCounter.classList.remove('visible');
                    glassAngerChoice.classList.add('hidden');
                    glassPane.classList.remove('hidden');
                    haptic(10);
                });
            });

            function addGlassImpact(x, y) {
                const level = glassLevel;
                const progress = glassTapCount / level.taps;
                const branches = Math.min(8, 2 + Math.round(level.intensity) + Math.round(progress * 2) + (Math.random() <
                    0.5 ? 1 : 0));
                const baseLen = Math.max(8, 280 / level.taps) * (0.85 + level.intensity * 0.4) * (0.55 + progress * 1.7);
                for (let i = 0; i < branches; i++) {
                    const angle = Math.random() * Math.PI * 2;
                    const len = baseLen * 0.6 + Math.random() * baseLen * 0.9;
                    const midAngle = angle + (Math.random() * 0.6 - 0.3);
                    const midLen = len * 0.55;
                    const mx = x + Math.cos(midAngle) * midLen,
                        my = y + Math.sin(midAngle) * midLen;
                    const ex = x + Math.cos(angle) * len,
                        ey = y + Math.sin(angle) * len;
                    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                    path.setAttribute('d', `M${x.toFixed(1)} ${y.toFixed(1)} L${mx.toFixed(1)} ${my.toFixed(1)} L${ex.toFixed(1)} ${ey.toFixed(1)}`);
                    glassCrackSvg.appendChild(path);
                    const totalLen = path.getTotalLength();
                    path.style.strokeDasharray = totalLen;
                    path.style.strokeDashoffset = totalLen;
                    path.style.animation = `crackDraw ${Math.max(.16, .32 / Math.sqrt(level.intensity))}s ease forwards`;
                    path.style.animationDelay = (i * 0.025) + 's';
                }
                const extras = Math.round((level.intensity > 1.5 ? 1.2 : 0.6) + progress * 2.2);
                for (let j = 0; j < extras; j++) {
                    const a2 = Math.random() * Math.PI * 2,
                        len2 = (8 + Math.random() * 12) * (0.8 + level.intensity * 0.3) * (0.6 + progress * 1.4);
                    const path2 = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                    path2.setAttribute('d',
                        `M${x.toFixed(1)} ${y.toFixed(1)} L${(x + Math.cos(a2) * len2).toFixed(1)} ${(y + Math.sin(a2) * len2).toFixed(1)}`
                        );
                    glassCrackSvg.appendChild(path2);
                    const totalLen2 = path2.getTotalLength();
                    path2.style.strokeDasharray = totalLen2;
                    path2.style.strokeDashoffset = totalLen2;
                    path2.style.animation = 'crackDraw .2s ease forwards';
                    path2.style.animationDelay = (0.06 + j * 0.03) + 's';
                }
                const glints = 1 + (Math.random() < 0.5 ? 1 : 0);
                for (let k = 0; k < glints; k++) {
                    const glint = document.createElement('span');
                    glint.className = 'glass-glint';
                    glint.style.left = `${(x / 300 * 100).toFixed(1)}%`;
                    glint.style.top = `${(y / 220 * 100).toFixed(1)}%`;
                    glint.style.animationDelay = (k * 0.08) + 's';
                    glassPane.appendChild(glint);
                    setTimeout(() => glint.remove(), 700);
                }
            }
            glassPane.addEventListener('click', (e) => {
                if (glassBroken) return;
                const rect = glassPane.getBoundingClientRect();
                const vbX = ((e.clientX - rect.left) / rect.width) * 300;
                const vbY = ((e.clientY - rect.top) / rect.height) * 220;
                glassTapCount++;
                addGlassImpact(vbX, vbY);
                haptic(8);
                playGlassTapSound(glassLevel.intensity);
                glassPane.classList.remove('cracking');
                void glassPane.offsetWidth;
                glassPane.classList.add('cracking');
                glassHint.style.display = 'none';
                glassTapCounter.textContent = `${glassTapCount}/${glassLevel.taps}`;
                glassTapCounter.classList.add('visible');
                if (glassTapCount >= glassLevel.taps) {
                    glassBroken = true;
                    haptic([30, 50, 30, 50, 30]);
                    glassTapCounter.classList.remove('visible');
                    setTimeout(() => { glassPane.classList.add('broken');
                        glassNote.classList.remove('hidden'); }, 450);
                }
            });
            glassEditBtn.addEventListener('click', () => { glassNoteInput.value = breakGlassMessage;
                glassEditForm.classList.remove('hidden'); });
            glassEditCancel.addEventListener('click', () => glassEditForm.classList.add('hidden'));
            glassEditForm.addEventListener('submit', async e => {
                e.preventDefault();
                breakGlassMessage = glassNoteInput.value.trim() || DEFAULT_GLASS_NOTE;
                glassNoteText.textContent = breakGlassMessage;
                glassEditForm.classList.add('hidden');
                haptic(10);
                if (!supabase) return;
                try {
                    const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                    await supabase.from(SETTINGS_TABLE).upsert({ id: 1, break_glass_message: vaultReady ? await window
                        .vaultEncryptText(breakGlassMessage) : breakGlassMessage });
                    showToast('Saved for next time 🤍');
                } catch (err) { console.error(err);
                    showToast('Could not save that note.', { type: 'error' }); }
            });

            /* ─── Fight history ─── */
            function angerWhoLabel(who) { return who === 'M' ? 'M' : 'J'; }
            function formatAngerDate(iso) {
                try {
                    const d = new Date(iso);
                    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' · ' + d
                        .toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
                } catch (e) { return ''; }
            }

            // One-time migrations for anger-log entries and the site
            // settings row (feelings, the break-glass note) created
            // before encryption existed.
            async function migrateAngerLogToEncrypted(onProgress) {
                if (!supabase) return;
                const { data: rows, error } = await supabase.from(ANGER_LOG_TABLE).select('*');
                if (error) { console.error('Could not load fight history to encrypt', error); return; }
                const list = rows || [];
                for (let i = 0; i < list.length; i++) {
                    const row = list[i];
                    if (onProgress) onProgress(i + 1, list.length);
                    try {
                        async function encryptStoredFile(path) {
                            if (!path) return;
                            const { data: urlData } = supabase.storage.from(VOICE_BUCKET).getPublicUrl(path);
                            const res = await fetch(urlData.publicUrl);
                            const plainBytes = new Uint8Array(await res.arrayBuffer());
                            const encBytes = await window.vaultEncryptBytes(plainBytes);
                            const { error: upErr } = await supabase.storage.from(VOICE_BUCKET).update(path, new Blob(
                                [encBytes], { type: 'application/octet-stream' }), { contentType:
                                'application/octet-stream' });
                            if (upErr) throw upErr;
                        }
                        await encryptStoredFile(row.reason_audio_path);
                        await encryptStoredFile(row.cooldown_audio_path);
                        const updates = {};
                        if (row.reason) updates.reason = await window.vaultEncryptText(row.reason);
                        if (row.cooldown_text) updates.cooldown_text = await window.vaultEncryptText(row.cooldown_text);
                        if (Object.keys(updates).length) {
                            await supabase.from(ANGER_LOG_TABLE).update(updates).eq('id', row.id);
                        }
                    } catch (err) { console.error('Could not encrypt fight history entry', row.id, err); }
                }
            }
            window.migrateAngerLogToEncrypted = migrateAngerLogToEncrypted;

            async function migrateSiteSettingsToEncrypted() {
                if (!supabase) return;
                const { data: row, error } = await supabase.from(SETTINGS_TABLE).select('*').eq('id', 1).maybeSingle();
                if (error || !row) { if (error) console.error('Could not load site settings to encrypt', error); return; }
                const updates = {};
                if (row.break_glass_message) updates.break_glass_message = await window.vaultEncryptText(
                    row.break_glass_message);
                if (row.feeling_j) updates.feeling_j = await window.vaultEncryptText(row.feeling_j);
                if (row.feeling_m) updates.feeling_m = await window.vaultEncryptText(row.feeling_m);
                if (Object.keys(updates).length) {
                    const { error: updErr } = await supabase.from(SETTINGS_TABLE).update(updates).eq('id', 1);
                    if (updErr) console.error('Could not encrypt site settings', updErr);
                }
            }
            window.migrateSiteSettingsToEncrypted = migrateSiteSettingsToEncrypted;

            async function loadAngerHistory() {
                if (!supabase) { angerHistoryList.innerHTML = '';
                    angerHistoryEmpty.classList.remove('hidden');
                    angerHistoryEmpty.textContent =
                        'Connect Supabase to see fight history.';
                    return; }
                angerHistoryList.innerHTML = '';
                const { data, error } = await supabase.from(ANGER_LOG_TABLE).select('*').order('created_at', {
                    ascending: false });
                if (error) { console.error('Could not load fight history:', error);
                    angerHistoryEmpty.classList.remove('hidden');
                    angerHistoryEmpty.textContent = 'Could not load history.';
                    return; }
                const entries = data || [];
                if (!entries.length) { angerHistoryEmpty.classList.remove('hidden');
                    angerHistoryEmpty.textContent = "Nothing logged yet — hopefully it stays that way 🤍";
                    return; }
                angerHistoryEmpty.classList.add('hidden');
                for (const entry of entries) {
                    try {
                        entry.reason = await window.resolveDecryptedText(entry.reason);
                        entry.cooldown_text = await window.resolveDecryptedText(entry.cooldown_text);
                    } catch (err) { console.error('Could not decrypt a fight history entry', entry && entry.id, err); }
                    renderAngerEntry(entry);
                }
            }
            function renderAngerEntry(entry) {
                const card = document.createElement('div');
                card.className = 'anger-entry';
                card.dataset.id = entry.id;
                const hasReply = !!(entry.cooldown_text || entry.cooldown_audio_url);
                card.innerHTML = `
                <button type="button" class="anger-entry-delete" aria-label="Delete entry">✕</button>
                <div class="anger-entry-head">
                  <div class="anger-entry-who"><span class="anger-entry-who-badge">${angerWhoLabel(entry.who)}</span> ${angerWhoLabel(entry.who)} was upset</div>
                  <span class="anger-entry-date">${formatAngerDate(entry.created_at)}</span>
                </div>
                ${entry.reason ? `<p class="anger-entry-reason">${escapeHtml(entry.reason)}</p>` : ''}
                ${entry.reason_audio_url ? `<div class="voice-attachment anger-entry-reason-voice"></div>` : ''}
                <div class="anger-entry-reply-area"></div>
              `;
                angerHistoryList.appendChild(card);
                const deleteBtn = card.querySelector('.anger-entry-delete');
                const replyArea = card.querySelector('.anger-entry-reply-area');
                const reasonVoiceBox = card.querySelector('.anger-entry-reason-voice');
                function renderReasonVoice(voice) {
                    if (!reasonVoiceBox) return;
                    renderVoiceAttachment(reasonVoiceBox, voice, (v) => {
                        removeVoiceWithUndo(reasonVoiceBox, v, {
                            label: 'Voice message removed.',
                            onConfirmRemove: async() => {
                                entry.reason_audio_url = null;
                                entry.reason_audio_path = null;
                                await supabase.from(ANGER_LOG_TABLE).update({ reason_audio_url: null,
                                    reason_audio_path: null }).eq('id', entry.id);
                                if (v.path) supabase.storage.from(VOICE_BUCKET).remove([v.path]).catch(() => {});
                            },
                            onRestore: () => { entry.reason_audio_url = v.url;
                                entry.reason_audio_path = v.path;
                                renderReasonVoice(v); }
                        });
                    });
                }
                if (reasonVoiceBox) renderReasonVoice({ url: entry.reason_audio_url, path: entry.reason_audio_path });

                function renderReplyArea() {
                    replyArea.innerHTML = '';
                    const otherWho = angerWhoLabel(entry.who) === 'J' ? 'M' : 'J';
                    if (entry.cooldown_text || entry.cooldown_audio_url) {
                        const badge = document.createElement('div');
                        badge.className = 'anger-entry-reply-badge';
                        badge.textContent = `💛 ${otherWho} left something to cool you off`;
                        replyArea.appendChild(badge);
                        if (entry.cooldown_text) {
                            const textRow = document.createElement('div');
                            textRow.className = 'anger-entry-reply-text-row';
                            const p = document.createElement('p');
                            p.className = 'anger-entry-reply-text';
                            p.textContent = entry.cooldown_text;
                            const editBtn = document.createElement('button');
                            editBtn.type = 'button';
                            editBtn.className = 'anger-entry-edit-btn';
                            editBtn.setAttribute('aria-label', 'Edit this message');
                            editBtn.textContent = '✏️';
                            textRow.appendChild(p);
                            textRow.appendChild(editBtn);
                            replyArea.appendChild(textRow);
                            editBtn.addEventListener('click', () => renderEditForm());
                        }
                        if (entry.cooldown_audio_url) {
                            const voiceBox = document.createElement('div');
                            voiceBox.className = 'voice-attachment';
                            replyArea.appendChild(voiceBox);
                            renderVoiceAttachment(voiceBox, { url: entry.cooldown_audio_url, path: entry
                                .cooldown_audio_path }, (voice) => {
                                removeVoiceWithUndo(voiceBox, voice, {
                                    label: 'Voice message removed.',
                                    onConfirmRemove: async() => {
                                        entry.cooldown_audio_url = null;
                                        entry.cooldown_audio_path = null;
                                        await supabase.from(ANGER_LOG_TABLE).update({ cooldown_audio_url: null,
                                            cooldown_audio_path: null }).eq('id', entry.id);
                                        if (voice.path) supabase.storage.from(VOICE_BUCKET).remove([voice.path])
                                            .catch(() => {});
                                        renderReplyArea();
                                    },
                                    onRestore: () => { entry.cooldown_audio_url = voice.url;
                                        entry.cooldown_audio_path = voice.path;
                                        renderReplyArea(); }
                                });
                            });
                        } else {
                            // Text was sent but no voice yet — still offer the mic
                            // so a voice message can be added afterwards.
                            const micRow = document.createElement('div');
                            micRow.className = 'anger-entry-add-voice-row';
                            micRow.innerHTML =
                                '<button type="button" class="mini-mic-btn" aria-label="Add a voice message"></button><span>add a voice message too</span>';
                            replyArea.appendChild(micRow);
                            createMiniVoiceRecorder({
                                button: micRow.querySelector('.mini-mic-btn'),
                                onSaved: async({ url, path }) => {
                                    entry.cooldown_audio_url = url;
                                    entry.cooldown_audio_path = path;
                                    await supabase.from(ANGER_LOG_TABLE).update({ cooldown_audio_url: url,
                                        cooldown_audio_path: path }).eq('id', entry.id);
                                    showToast('Voice message sent 💛');
                                    haptic(12);
                                    renderReplyArea();
                                }
                            });
                        }
                        return;
                    }
                    renderComposeForm();

                    function renderEditForm() {
                        replyArea.innerHTML = '';
                        const form = document.createElement('div');
                        form.className = 'anger-entry-reply-form';
                        form.innerHTML = `
                        <textarea maxlength="240">${escapeHtml(entry.cooldown_text || '')}</textarea>
                        <div class="anger-entry-edit-actions">
                          <button type="button" class="save-title-btn anger-edit-save">Save</button>
                          <button type="button" class="cancel-title-btn anger-edit-cancel">Cancel</button>
                        </div>
                      `;
                        replyArea.appendChild(form);
                        const textarea = form.querySelector('textarea');
                        textarea.focus();
                        form.querySelector('.anger-edit-save').addEventListener('click', async() => {
                            const val = textarea.value.trim();
                            entry.cooldown_text = val || null;
                            const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                            await supabase.from(ANGER_LOG_TABLE).update({ cooldown_text: entry.cooldown_text ?
                                (vaultReady ? await window.vaultEncryptText(entry.cooldown_text) : entry.cooldown_text) :
                                null }).eq('id', entry.id);
                            renderReplyArea();
                        });
                        form.querySelector('.anger-edit-cancel').addEventListener('click', () => renderReplyArea());
                    }

                    function renderComposeForm() {
                        const form = document.createElement('div');
                        form.className = 'anger-entry-reply-form';
                        form.innerHTML = `
                        <textarea maxlength="240" placeholder="Say something to help them cool down..."></textarea>
                        <button type="button" class="mini-mic-btn" aria-label="Record a voice message"></button>
                        <div class="voice-attachment hidden"></div>
                      `;
                        replyArea.appendChild(form);
                        const textarea = form.querySelector('textarea');
                        const micBtn = form.querySelector('.mini-mic-btn');
                        const voiceBox = form.querySelector('.voice-attachment');
                        let saveTimer = null;
                        textarea.addEventListener('input', () => {
                            clearTimeout(saveTimer);
                            saveTimer = setTimeout(async() => {
                                const val = textarea.value.trim();
                                entry.cooldown_text = val || null;
                                const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                                await supabase.from(ANGER_LOG_TABLE).update({ cooldown_text: entry.cooldown_text ?
                                    (vaultReady ? await window.vaultEncryptText(entry.cooldown_text) : entry.cooldown_text) :
                                    null }).eq('id', entry.id);
                                // Intentionally NOT re-rendering here —
                                // doing so on every pause in typing was
                                // destroying and recreating this
                                // textarea mid-sentence, which drops
                                // focus and dismisses the keyboard.
                                // Saving quietly in the background is
                                // enough; the view only switches over
                                // once they're actually done (blur).
                            }, 500);
                        });
                        textarea.addEventListener('blur', async () => {
                            clearTimeout(saveTimer);
                            const val = textarea.value.trim();
                            if (!val) return;
                            entry.cooldown_text = val;
                            const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                            const stored = vaultReady ? await window.vaultEncryptText(val) : val;
                            supabase.from(ANGER_LOG_TABLE).update({ cooldown_text: stored }).eq('id', entry.id).then(
                                () => {
                                    showToast('Sent 💛');
                                    renderReplyArea();
                                });
                        });
                        createMiniVoiceRecorder({
                            button: micBtn,
                            onSaved: async({ url, path }) => {
                                entry.cooldown_audio_url = url;
                                entry.cooldown_audio_path = path;
                                await supabase.from(ANGER_LOG_TABLE).update({ cooldown_audio_url: url,
                                    cooldown_audio_path: path }).eq('id', entry.id);
                                showToast('Voice message sent 💛');
                                haptic(12);
                                renderReplyArea();
                            }
                        });
                    }
                }
                renderReplyArea();

                deleteBtn.addEventListener('click', async() => {
                    if (!supabase) return;
                    card.remove();
                    const UNDO_WINDOW = 5000;
                    let undone = false;
                    const timer = setTimeout(async() => {
                        if (undone) return;
                        try {
                            if (entry.cooldown_audio_path) await supabase.storage.from(VOICE_BUCKET).remove([entry
                                .cooldown_audio_path
                            ]);
                            await supabase.from(ANGER_LOG_TABLE).delete().eq('id', entry.id);
                        } catch (err) { console.error('Could not delete entry:', err); }
                        if (!angerHistoryList.children.length) { angerHistoryEmpty.classList.remove('hidden');
                            angerHistoryEmpty.textContent = "Nothing logged yet — hopefully it stays that way 🤍"; }
                    }, UNDO_WINDOW);
                    showToast('Entry removed.', {
                        actionLabel: 'Undo',
                        duration: UNDO_WINDOW,
                        onAction: () => {
                            undone = true;
                            clearTimeout(timer);
                            angerHistoryEmpty.classList.add('hidden');
                            angerHistoryList.prepend(card);
                        }
                    });
                    if (!angerHistoryList.children.length) { angerHistoryEmpty.classList.remove('hidden');
                        angerHistoryEmpty.textContent = "Nothing logged yet — hopefully it stays that way 🤍"; }
                });
            }
            angerHistoryBtn.addEventListener('click', () => {
                glassModal.classList.add('hidden');
                angerHistoryModal.classList.remove('hidden');
                loadAngerHistory();
                enterScope('fight');
                document.getElementById('breakGlassBtn')?.classList.remove('is-cracked');
            });
            function closeAngerHistory() {
                // "‹ back" — returns to the who's-upset picker underneath.
                angerHistoryModal.classList.add('hidden');
                glassModal.classList.remove('hidden');
                if (currentOpenScope === 'fight') leaveScope();
            }
            function closeAngerFlow() {
                // Device back / "✕" — closes the whole anger-log flow,
                // whichever of its two views (picker or history) is
                // currently showing.
                angerHistoryModal.classList.add('hidden');
                glassModal.classList.add('hidden');
                if (currentOpenScope === 'fight') leaveScope();
            }
            angerHistoryClose.addEventListener('click', () => backableClose('anger'));
            angerHistoryBack.addEventListener('click', closeAngerHistory);
            angerHistoryModal.addEventListener('click', e => { if (e.target === angerHistoryModal) backableClose(
                    'anger'); });

            /* ─── Voice notes ─── */
            const MAX_RECORDING_SECONDS = 120;
            let mediaRecorder = null;
            let audioChunks = [];
            let recordingStream = null;
            let recordingTimerInterval = null;
            let recordingStartedAt = 0;
            let isRecording = false;

            function pickAudioMimeType() {
                const candidates = ['audio/webm', 'audio/mp4', 'audio/ogg'];
                for (const type of candidates) {
                    if (window.MediaRecorder && MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(type)) {
                        return type;
                    }
                }
                return '';
            }

            function updateRecordingTimer() {
                const elapsed = Math.floor((Date.now() - recordingStartedAt) / 1000);
                const m = Math.floor(elapsed / 60);
                const s = elapsed % 60;
                voiceTimer.textContent = `${m}:${String(s).padStart(2, '0')}`;
                if (elapsed >= MAX_RECORDING_SECONDS) stopRecording();
            }
            const MIC_ICON_SVG =
                '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3z"/><path d="M19 11a1 1 0 0 0-2 0 5 5 0 0 1-10 0 1 1 0 0 0-2 0 7 7 0 0 0 6 6.92V20H9a1 1 0 0 0 0 2h6a1 1 0 0 0 0-2h-2v-2.08A7 7 0 0 0 19 11z"/></svg>';
            const STOP_ICON_SVG =
                '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';
            const PLAY_ICON_SVG =
                '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.53.85l10.5-6.5a1 1 0 0 0 0-1.7l-10.5-6.5A1 1 0 0 0 8 5.5z"/></svg>';
            const PAUSE_ICON_SVG =
                '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>';

            function resetRecordButtonUI() {
                voiceRecordBtn.classList.remove('recording');
                voiceRecordBtn.innerHTML = MIC_ICON_SVG;
            }

            async function startRecording() {
                if (!window.MediaRecorder || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                    showToast('Voice recording isn\'t supported in this browser.', { type: 'error' });
                    resetRecordButtonUI();
                    return;
                }
                if (!supabase) { setupBanner.classList.add('show');
                    resetRecordButtonUI(); return; }
                try {
                    recordingStream = await navigator.mediaDevices.getUserMedia({ audio: true });
                } catch (err) {
                    console.error('Microphone access denied:', err);
                    showToast('Microphone access is needed to record a voice note.', { type: 'error' });
                    resetRecordButtonUI();
                    return;
                }
                const mimeType = pickAudioMimeType();
                audioChunks = [];
                mediaRecorder = mimeType ? new MediaRecorder(recordingStream, { mimeType }) : new MediaRecorder(
                    recordingStream);
                mediaRecorder.addEventListener('dataavailable', (e) => { if (e.data && e.data.size > 0) audioChunks.push(e
                        .data); });
                mediaRecorder.addEventListener('stop', onRecordingStopped);
                mediaRecorder.start();
                isRecording = true;
                recordingStartedAt = Date.now();
                voiceRecordBtn.classList.add('recording');
                voiceRecordBtn.innerHTML = STOP_ICON_SVG;
                voiceStatus.classList.remove('hidden');
                voiceTimer.textContent = '0:00';
                recordingTimerInterval = setInterval(updateRecordingTimer, 500);
            }

            function stopRecording() {
                if (!isRecording || !mediaRecorder) return;
                mediaRecorder.stop();
                isRecording = false;
                clearInterval(recordingTimerInterval);
                resetRecordButtonUI();
                voiceStatus.classList.add('hidden');
                if (recordingStream) { recordingStream.getTracks().forEach(t => t.stop());
                    recordingStream = null; }
            }

            async function onRecordingStopped() {
                if (!audioChunks.length) return;
                const mimeType = mediaRecorder.mimeType || 'audio/webm';
                const blob = new Blob(audioChunks, { type: mimeType });
                audioChunks = [];
                if (blob.size < 500) { showToast('That recording was too short to save.', { type: 'error' }); return; }
                const ext = mimeType.includes('mp4') ? 'm4a' : (mimeType.includes('ogg') ? 'ogg' : 'webm');
                const path = `${crypto.randomUUID()}.${ext}`;
                try {
                    let uploadBlob = blob, uploadContentType = mimeType;
                    const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                    if (vaultReady) {
                        const plainBytes = new Uint8Array(await blob.arrayBuffer());
                        const encBytes = await window.vaultEncryptBytes(plainBytes);
                        uploadBlob = new Blob([encBytes], { type: 'application/octet-stream' });
                        uploadContentType = 'application/octet-stream';
                    }
                    const { error: uploadError } = await supabase.storage.from(VOICE_BUCKET).upload(path, uploadBlob, {
                        contentType: uploadContentType });
                    if (uploadError) throw uploadError;
                    const { data: urlData } = supabase.storage.from(VOICE_BUCKET).getPublicUrl(path);
                    const typedLabel = noteInput.value.trim();
                    const message = typedLabel ? `🎤 ${typedLabel}` : '🎤 Voice note';
                    const isM = String(currentNoteAuthor) === '2';
                    await supabase.from(NOTES_TABLE).insert({
                        message: vaultReady ? await window.vaultEncryptText(message) : message,
                        audio_url: urlData.publicUrl,
                        audio_path: path,
                        author: currentNoteAuthor,
                        seen_by_j: !isM,
                        seen_by_m: isM
                    });
                    noteInput.value = '';
                    showToast('Voice note saved!');
                    haptic(15);
                    loadNotes();
                } catch (err) {
                    console.error('Could not save voice note:', err);
                    showToast('Could not save that voice note.', { type: 'error' });
                }
            }

            /* ─── Reusable mini voice recorder ───
               Attaches record/stop behaviour to any small mic <button>. Each
               instance keeps its own recording state, so many of these can
               live on the page at once (a doodle caption, a memory caption,
               a reply box) without interfering with each other or with the
               main note voice recorder above. Recording uploads immediately
               on stop; `onSaved({ url, path })` is where the caller decides
               what to do with the result (attach to a pending caption,
               patch a reply column, etc). */
            function createMiniVoiceRecorder({ button, onSaved, bucket, maxSeconds = 120 }) {
                const audioBucket = bucket || VOICE_BUCKET;
                const MIC_SVG =
                    '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3z"/><path d="M19 11a1 1 0 0 0-2 0 5 5 0 0 1-10 0 1 1 0 0 0-2 0 7 7 0 0 0 6 6.92V20H9a1 1 0 0 0 0 2h6a1 1 0 0 0 0-2h-2v-2.08A7 7 0 0 0 19 11z"/></svg>';
                const STOP_SVG = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>';
                let miniRecorder = null,
                    miniStream = null,
                    miniChunks = [],
                    miniStartedAt = 0,
                    miniTimerInt = null,
                    miniRecording = false;

                function reset() {
                    miniRecording = false;
                    button.classList.remove('recording');
                    button.innerHTML = MIC_SVG;
                    button.setAttribute('aria-label', 'Record a voice note');
                    button.title = 'Record a voice note';
                }
                reset();

                async function start() {
                    if (!window.MediaRecorder || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                        showToast('Voice recording isn\'t supported in this browser.', { type: 'error' });
                        return;
                    }
                    if (!supabase) { setupBanner.classList.add('show');
                        return; }
                    try {
                        miniStream = await navigator.mediaDevices.getUserMedia({ audio: true });
                    } catch (err) {
                        console.error('Microphone access denied:', err);
                        showToast('Microphone access is needed to record a voice note.', { type: 'error' });
                        return;
                    }
                    const mimeType = pickAudioMimeType();
                    miniChunks = [];
                    miniRecorder = mimeType ? new MediaRecorder(miniStream, { mimeType }) : new MediaRecorder(
                        miniStream);
                    miniRecorder.addEventListener('dataavailable', (e) => { if (e.data && e.data.size > 0)
                            miniChunks.push(e.data); });
                    miniRecorder.addEventListener('stop', onStop);
                    miniRecorder.start();
                    miniRecording = true;
                    miniStartedAt = Date.now();
                    button.classList.add('recording');
                    button.innerHTML = STOP_SVG;
                    button.title = 'Stop recording';
                    miniTimerInt = setInterval(() => {
                        const elapsed = Math.floor((Date.now() - miniStartedAt) / 1000);
                        const label = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`;
                        button.setAttribute('aria-label', `Recording ${label} — tap to stop`);
                        if (elapsed >= maxSeconds) stop();
                    }, 500);
                }

                function stop() {
                    if (!miniRecording || !miniRecorder) return;
                    miniRecorder.stop();
                    clearInterval(miniTimerInt);
                    if (miniStream) { miniStream.getTracks().forEach(t => t.stop());
                        miniStream = null; }
                    reset();
                }

                async function onStop() {
                    if (!miniChunks.length) return;
                    const mimeType = miniRecorder.mimeType || 'audio/webm';
                    const blob = new Blob(miniChunks, { type: mimeType });
                    miniChunks = [];
                    if (blob.size < 500) { showToast('That recording was too short to save.', { type: 'error' });
                        return; }
                    const ext = mimeType.includes('mp4') ? 'm4a' : (mimeType.includes('ogg') ? 'ogg' : 'webm');
                    const path = `${crypto.randomUUID()}.${ext}`;
                    button.disabled = true;
                    try {
                        // Encrypted whenever the site vault is unlocked
                        // (it always should be, by the time anyone can
                        // reach this) — see the main crypto module's
                        // header comment near the top of this script.
                        let uploadBlob = blob, uploadContentType = mimeType;
                        if (typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey()) {
                            const plainBytes = new Uint8Array(await blob.arrayBuffer());
                            const encBytes = await window.vaultEncryptBytes(plainBytes);
                            uploadBlob = new Blob([encBytes], { type: 'application/octet-stream' });
                            uploadContentType = 'application/octet-stream';
                        }
                        const { error: uploadError } = await supabase.storage.from(audioBucket).upload(path, uploadBlob, {
                            contentType: uploadContentType });
                        if (uploadError) throw uploadError;
                        const { data: urlData } = supabase.storage.from(audioBucket).getPublicUrl(path);
                        await onSaved({ url: urlData.publicUrl, path });
                    } catch (err) {
                        console.error('Could not save voice note:', err);
                        showToast('Could not save that voice note.', { type: 'error' });
                    } finally { button.disabled = false; }
                }
                button.addEventListener('click', (e) => { e.preventDefault();
                    e.stopPropagation();
                    if (miniRecording) stop();
                    else start(); });
                return { stop, isRecording: () => miniRecording };
            }

            /* Builds a small "🎤 attached" playback row with a remove (×)
               button, used under captions/replies once a voice clip exists.
               `onRemove` is called with the stored {url,path} before it's
               cleared, so the caller can delete the storage object if the
               person actively removes it. */
            let activeVoicePlayerAudio = null;

            function formatVoiceTime(s) {
                if (!isFinite(s) || s < 0) return '0:00';
                const m = Math.floor(s / 60),
                    sec = Math.floor(s % 60);
                return `${m}:${String(sec).padStart(2, '0')}`;
            }

            let expandedPlayerEl = null;
            let expandedPlayerCleanup = null;

            function ensureExpandedPlayerEl() {
                if (expandedPlayerEl) return expandedPlayerEl;
                const overlay = document.createElement('div');
                overlay.className = 'expanded-player-overlay hidden';
                overlay.innerHTML = `
                <div class="expanded-player-card">
                  <button type="button" class="expanded-player-close" aria-label="Close">✕</button>
                  <button type="button" class="expanded-player-toggle" aria-label="Play"></button>
                  <div class="expanded-player-track"><div class="expanded-player-progress"></div></div>
                  <div class="expanded-player-time"><span class="ep-current">0:00</span><span class="ep-total">0:00</span></div>
                  <div class="expanded-player-speeds">
                    <button type="button" data-speed="0.25">0.25x</button>
                    <button type="button" data-speed="0.5">0.5x</button>
                    <button type="button" data-speed="1" class="active">1x</button>
                    <button type="button" data-speed="1.5">1.5x</button>
                    <button type="button" data-speed="2">2x</button>
                  </div>
                </div>
              `;
                document.body.appendChild(overlay);
                overlay.addEventListener('click', (e) => { if (e.target === overlay) closeExpandedPlayer(); });
                overlay.querySelector('.expanded-player-close').addEventListener('click', closeExpandedPlayer);
                expandedPlayerEl = overlay;
                return overlay;
            }

            function closeExpandedPlayer() {
                if (!expandedPlayerEl) return;
                expandedPlayerEl.classList.add('hidden');
                if (expandedPlayerCleanup) { expandedPlayerCleanup();
                    expandedPlayerCleanup = null; }
            }

            function openExpandedPlayer(audio, accent) {
                if (!audio) return;
                const overlay = ensureExpandedPlayerEl();
                if (expandedPlayerCleanup) { expandedPlayerCleanup();
                    expandedPlayerCleanup = null; }
                const card = overlay.querySelector('.expanded-player-card');
                card.className = 'expanded-player-card' + (accent === 'caption' ? ' accent-caption' : '');
                const toggle = overlay.querySelector('.expanded-player-toggle');
                const track = overlay.querySelector('.expanded-player-track');
                const progress = overlay.querySelector('.expanded-player-progress');
                const curEl = overlay.querySelector('.ep-current');
                const totalEl = overlay.querySelector('.ep-total');
                const speedBtns = overlay.querySelectorAll('.expanded-player-speeds button');

                function updatePlayIcon() {
                    toggle.innerHTML = audio.paused ? PLAY_ICON_SVG : PAUSE_ICON_SVG;
                    toggle.classList.toggle('playing', !audio.paused);
                    toggle.setAttribute('aria-label', audio.paused ? 'Play' : 'Pause');
                }

                function updateProgress() {
                    if (isFinite(audio.duration) && audio.duration > 0) {
                        progress.style.width = ((audio.currentTime / audio.duration) * 100) + '%';
                        curEl.textContent = formatVoiceTime(audio.currentTime);
                        totalEl.textContent = formatVoiceTime(audio.duration);
                    }
                }

                function onToggleClick(e) {
                    e.stopPropagation();
                    if (audio.paused) {
                        if (activeVoicePlayerAudio && activeVoicePlayerAudio !== audio) activeVoicePlayerAudio
                            .pause();
                        audio.play().catch(() => {});
                        activeVoicePlayerAudio = audio;
                    } else {
                        audio.pause();
                    }
                }

                function onTrackClick(e) {
                    const rect = track.getBoundingClientRect();
                    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                    if (isFinite(audio.duration)) audio.currentTime = ratio * audio.duration;
                }

                function onSpeedClick(e) {
                    const val = parseFloat(e.currentTarget.dataset.speed);
                    audio.playbackRate = val;
                    speedBtns.forEach(b => b.classList.toggle('active', b === e.currentTarget));
                }
                toggle.addEventListener('click', onToggleClick);
                track.addEventListener('click', onTrackClick);
                audio.addEventListener('play', updatePlayIcon);
                audio.addEventListener('pause', updatePlayIcon);
                audio.addEventListener('timeupdate', updateProgress);
                audio.addEventListener('loadedmetadata', updateProgress);
                speedBtns.forEach(b => b.addEventListener('click', onSpeedClick));

                updatePlayIcon();
                updateProgress();
                audio.playbackRate = 1;
                speedBtns.forEach(b => b.classList.toggle('active', b.dataset.speed === '1'));

                overlay.classList.remove('hidden');
                if (typeof haptic === 'function') haptic(10);

                expandedPlayerCleanup = () => {
                    toggle.removeEventListener('click', onToggleClick);
                    track.removeEventListener('click', onTrackClick);
                    audio.removeEventListener('play', updatePlayIcon);
                    audio.removeEventListener('pause', updatePlayIcon);
                    audio.removeEventListener('timeupdate', updateProgress);
                    audio.removeEventListener('loadedmetadata', updateProgress);
                    speedBtns.forEach(b => b.removeEventListener('click', onSpeedClick));
                };
            }

            /* Builds a small themed play/seek widget for a voice clip,
               replacing the native browser <audio controls> UI. Only one
               clip plays at a time across the whole page. */
            function buildVoicePlayer(url, accent, path) {
                const wrap = document.createElement('div');
                wrap.className = 'voice-player';
                if (accent) wrap.dataset.accent = accent;
                const toggle = document.createElement('button');
                toggle.type = 'button';
                toggle.className = 'voice-player-toggle';
                toggle.setAttribute('aria-label', 'Play voice note');
                toggle.innerHTML = PLAY_ICON_SVG;
                // Disabled until the (possibly encrypted) clip has
                // resolved to something actually playable — see below.
                toggle.disabled = true;
                const track = document.createElement('div');
                track.className = 'voice-player-track';
                const progress = document.createElement('div');
                progress.className = 'voice-player-progress';
                track.appendChild(progress);
                const time = document.createElement('span');
                time.className = 'voice-player-time';
                time.textContent = '0:00';
                wrap.appendChild(toggle);
                wrap.appendChild(track);
                wrap.appendChild(time);

                // Built with no src yet on purpose: every listener below
                // attaches fine to a src-less Audio and just fires
                // naturally once one is set. resolvePlayableAudioUrl
                // decrypts first when the site vault is unlocked, falling
                // back to the raw url if that fails (not yet migrated) —
                // same pattern as wireCaptionPlayButton uses.
                const audio = new Audio();
                audio.preload = 'metadata';
                resolvePlayableAudioUrl(url, path).then((resolvedUrl) => {
                    audio.src = resolvedUrl;
                    toggle.disabled = false;
                }).catch(() => { audio.src = url; toggle.disabled = false; });

                function setPlayingUI(playing) {
                    toggle.innerHTML = playing ? PAUSE_ICON_SVG : PLAY_ICON_SVG;
                    toggle.classList.toggle('playing', playing);
                    toggle.setAttribute('aria-label', playing ? 'Pause voice note' : 'Play voice note');
                }
                toggle.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (audio.paused) {
                        if (activeVoicePlayerAudio && activeVoicePlayerAudio !== audio) activeVoicePlayerAudio
                            .pause();
                        audio.play().catch(() => {});
                        activeVoicePlayerAudio = audio;
                    } else {
                        audio.pause();
                    }
                });
                audio.addEventListener('play', () => setPlayingUI(true));
                audio.addEventListener('pause', () => setPlayingUI(false));
                audio.addEventListener('ended', () => { setPlayingUI(false);
                    progress.style.width = '0%';
                    time.textContent = formatVoiceTime(audio.duration || 0); });
                audio.addEventListener('timeupdate', () => {
                    if (isFinite(audio.duration)) progress.style.width = ((audio.currentTime / audio.duration) *
                        100) + '%';
                    if (isFinite(audio.duration)) time.textContent = formatVoiceTime(audio.duration - audio
                        .currentTime);
                });
                // Recordings from MediaRecorder (webm/opus) often report
                // duration as Infinity until playback forces the browser
                // to compute it — this seeks to the end and back once to
                // force that calculation immediately, so the real length
                // shows up before the person ever presses play.
                function resolveDuration() {
                    if (isFinite(audio.duration)) { time.textContent = formatVoiceTime(audio.duration);
                        return; }
                    const onTimeUpdate = () => {
                        audio.removeEventListener('timeupdate', onTimeUpdate);
                        audio.currentTime = 0;
                        time.textContent = formatVoiceTime(audio.duration);
                    };
                    audio.addEventListener('timeupdate', onTimeUpdate);
                    audio.currentTime = 1e101;
                }
                audio.addEventListener('loadedmetadata', resolveDuration);
                audio.addEventListener('durationchange', resolveDuration);
                track.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const rect = track.getBoundingClientRect();
                    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                    if (isFinite(audio.duration)) audio.currentTime = ratio * audio.duration;
                });
                wrap.addEventListener('click', (e) => e.stopPropagation());
                let pressTimer = null,
                    longPressed = false;
                wrap.addEventListener('pointerdown', () => {
                    longPressed = false;
                    pressTimer = setTimeout(() => { longPressed = true;
                        openExpandedPlayer(audio, wrap.dataset.accent || ''); }, 480);
                });
                ['pointerup', 'pointerleave', 'pointercancel'].forEach(evt => wrap.addEventListener(evt, () =>
                    clearTimeout(pressTimer)));
                wrap._audio = audio;
                return wrap;
            }

            function renderVoiceAttachment(container, voice, onRemove) {
                if (container._playerAudio) { container._playerAudio.pause();
                    container._playerAudio = null; }
                container.innerHTML = '';
                if (!voice || !voice.url) { container.classList.add('hidden');
                    return; }
                container.classList.remove('hidden');
                const isReplyContext = /reply/i.test(container.className);
                const player = buildVoicePlayer(voice.url, isReplyContext ? 'reply' : 'caption', voice.path);
                container._playerAudio = player._audio;
                const removeBtn = document.createElement('button');
                removeBtn.type = 'button';
                removeBtn.className = 'voice-attachment-remove';
                removeBtn.setAttribute('aria-label', 'Remove voice note');
                removeBtn.textContent = '✕';
                removeBtn.addEventListener('click', (e) => { e.stopPropagation();
                    player._audio.pause();
                    onRemove && onRemove(voice);
                    container.classList.add('hidden');
                    container.innerHTML = ''; });
                container.appendChild(player);
                container.appendChild(removeBtn);
            }

            /* Wraps a voice-note removal in the same 5s "Undo" toast pattern
               used for deleting memories/notes elsewhere in the app. The
               attachment UI disappears immediately (optimistic), but the
               actual DB/storage delete only happens if the person doesn't
               tap Undo in time — tapping Undo just re-renders the clip. */
            function removeVoiceWithUndo(container, voice, { label, onConfirmRemove, onRestore }) {
                const UNDO_WINDOW = 5000;
                let undone = false;
                const timer = setTimeout(async() => {
                    if (undone) return;
                    await onConfirmRemove();
                }, UNDO_WINDOW);
                showToast(label || 'Voice note removed.', {
                    actionLabel: 'Undo',
                    duration: UNDO_WINDOW,
                    onAction: () => {
                        undone = true;
                        clearTimeout(timer);
                        onRestore();
                    }
                });
            }

            /* Tiny inline play/pause button for a photo's voice caption,
               shown on the front face beside the caption text. Only one
               plays at a time across the whole page. */
            let activeCaptionPlayback = null;
            const CAPTION_PLAY_ICON =
                '<svg class="play-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg><svg class="pause-icon" viewBox="0 0 24 24" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>';

            // Tries to decrypt a stored audio URL; falls back to playing
            // it raw if that fails — which happens for perfectly valid
            // reasons during a gradual, feature-by-feature migration to
            // encryption (this row's audio may simply not be encrypted
            // yet). Shared by every voice-play button site-wide, so this
            // one place has to handle both cases correctly.
            // `path` (when known) gets signed first, since voice-notes is
            // a private bucket now — the raw url is kept only as a
            // fallback for anything saved before paths were tracked.
            async function resolvePlayableAudioUrl(rawUrl, path) {
                if (!path) {
                    if (typeof window.getSiteVaultKey !== 'function' || !window.getSiteVaultKey()) return rawUrl;
                    try { return await window.decryptToObjectUrl(rawUrl, 'audio/webm'); }
                    catch (err) { return rawUrl; }
                }
                return (await resolveCachedMediaUrl(path, async () => {
                    let sourceUrl = rawUrl;
                    if (supabase) {
                        try {
                            const { data: signed } = await supabase.storage.from(VOICE_BUCKET)
                                .createSignedUrl(path, SIGNED_URL_TTL);
                            if (signed && signed.signedUrl) sourceUrl = signed.signedUrl;
                        } catch (signErr) { /* fall back to the legacy rawUrl below */ }
                    }
                    if (typeof window.getSiteVaultKey !== 'function' || !window.getSiteVaultKey()) return sourceUrl;
                    try { return await window.decryptToObjectUrl(sourceUrl, 'audio/webm'); }
                    catch (err) { return sourceUrl; }
                })) || rawUrl;
            }
            function wireCaptionPlayButton(btn) {
                if (!btn || btn.dataset.wired) return;
                btn.dataset.wired = '1';
                let audio = null;
                let resolving = false;
                btn.addEventListener('click', async (e) => {
                    e.stopPropagation();
                    if (activeCaptionPlayback && activeCaptionPlayback !== audio) {
                        activeCaptionPlayback.pause();
                    }
                    if (!audio) {
                        if (resolving) return;
                        resolving = true;
                        const playUrl = await resolvePlayableAudioUrl(btn.dataset.src, btn.dataset.path);
                        resolving = false;
                        audio = new Audio(playUrl);
                        audio.addEventListener('ended', () => btn.classList.remove('playing'));
                        audio.addEventListener('pause', () => btn.classList.remove('playing'));
                    }
                    if (btn.classList.contains('playing')) {
                        audio.pause();
                    } else {
                        activeCaptionPlayback = audio;
                        audio.currentTime = 0;
                        audio.play().catch(() => {});
                        btn.classList.add('playing');
                    }
                });
            }

            /* Creates/updates/removes a small front-face voice-play button.
               `tag` is an optional letter shown beside the icon ("C" for
               caption voice, "R" for reply voice) — omit it for a plain
               play button (used by notes, which only ever have one voice
               reply slot and no ambiguity to label). `selector` must be
               unique per button so multiple can coexist on one card;
               `insertFirst` puts it before the container's other content
               (used for the "C" button, so it reads left-to-right as
               C ▸ caption text, R ▸ date). */
            function ensureTaggedVoiceButton(wrap, { url, path, selector, container, tag, ariaLabel, insertFirst }) {
                let btn = wrap.querySelector(selector);
                if (!url) { if (btn) btn.remove();
                    return; }
                if (!btn) {
                    const parent = wrap.querySelector(container);
                    if (!parent) return;
                    btn = document.createElement('button');
                    btn.type = 'button';
                    btn.className = 'caption-voice-play' + selector.replace(/^\./, ' ');
                    btn.setAttribute('aria-label', ariaLabel);
                    btn.innerHTML = tag ? `<span class="voice-tag">${tag}</span>${CAPTION_PLAY_ICON}` :
                        CAPTION_PLAY_ICON;
                    if (insertFirst) parent.insertBefore(btn, parent.firstChild);
                    else parent.appendChild(btn);
                }
                btn.dataset.src = url;
                if (path) btn.dataset.path = path; else delete btn.dataset.path;
                wireCaptionPlayButton(btn);
            }

            function ensureCaptionPlayButton(wrap, voiceUrl, voicePath) {
                ensureTaggedVoiceButton(wrap, { url: voiceUrl, path: voicePath, selector: '.caption-voice-c',
                    container: '.cap-preview-row', tag: 'C', ariaLabel: 'Play voice caption', insertFirst: true });
            }

            function ensureReplyPlayButton(wrap, voiceUrl, voicePath) {
                ensureTaggedVoiceButton(wrap, { url: voiceUrl, path: voicePath, selector: '.caption-voice-r',
                    container: '.cap-preview-row', tag: 'R', ariaLabel: 'Play voice reply' });
            }

            /* ─── Voice stickers on reaction badges ───
               Press-and-hold any reaction badge (a photo's mood emoji, a
               note's reaction, a doodle's reaction) to record a very short
               clip attached to that reaction; a plain tap plays it back if
               one exists, and a quick double-tap removes it. This is wired
               onto the badge itself, after the reaction has already been
               saved and rendered — so it works identically whether the
               emoji came from the fixed picker or the custom "+" one,
               since by then it's just a badge.
               `getUrl()` returns the currently-attached clip's url (or
               null), `onSaved(voice)` persists a newly recorded
               `{url,path}` — or persists `null` to clear it — and
               `bucket` defaults to VOICE_BUCKET. */
            const REACTION_STICKER_MAX_SECONDS = 9;
            const REACTION_STICKER_HOLD_MS = 500;
            const REACTION_STICKER_MOVE_CANCEL_PX = 8;
            const REACTION_STICKER_DOUBLE_TAP_MS = 350;
            let activeStickerPlayback = null;

            function wireReactionVoiceSticker(badge, { getUrl, getPath, onSaved, bucket }) {
                if (!badge || badge.dataset.stickerWired) { if (badge) refreshStickerIndicator(badge, getUrl);
                    return; }
                badge.dataset.stickerWired = '1';
                let holdTimer = null,
                    recorder = null,
                    stream = null,
                    chunks = [],
                    recording = false,
                    startedAt = 0,
                    capTimer = null,
                    audio = null,
                    heldLongEnough = false,
                    lastQuickTapAt = 0,
                    originalText = null,
                    startX = 0,
                    startY = 0;

                refreshStickerIndicator(badge, getUrl);

                function cancelHold() { clearTimeout(holdTimer);
                    holdTimer = null; }

                async function beginRecording() {
                    heldLongEnough = true;
                    if (!window.MediaRecorder || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                        showToast('Voice recording isn\'t supported in this browser.', { type: 'error' });
                        return;
                    }
                    if (!supabase) { setupBanner.classList.add('show');
                        return; }
                    try {
                        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                    } catch (err) {
                        showToast('Microphone access is needed to record a voice sticker.', { type: 'error' });
                        return;
                    }
                    const mimeType = pickAudioMimeType();
                    chunks = [];
                    recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
                    recorder.addEventListener('dataavailable', e => { if (e.data && e.data.size > 0) chunks.push(e
                            .data); });
                    recorder.addEventListener('stop', finishRecording);
                    recorder.start();
                    recording = true;
                    startedAt = Date.now();
                    originalText = badge.textContent;
                    badge.textContent = '🎙️';
                    badge.classList.add('recording-sticker');
                    showToast('Recording… let go to stop.', { duration: REACTION_STICKER_MAX_SECONDS * 1000 });
                    haptic(10);
                    capTimer = setTimeout(stopRecording, REACTION_STICKER_MAX_SECONDS * 1000);
                }

                function stopRecording() {
                    if (originalText !== null) { badge.textContent = originalText;
                        originalText = null; }
                    badge.classList.remove('recording-sticker');
                    if (!recording || !recorder) return;
                    clearTimeout(capTimer);
                    recorder.stop();
                    recording = false;
                    if (stream) { stream.getTracks().forEach(t => t.stop());
                        stream = null; }
                }

                async function finishRecording() {
                    if (!chunks.length) return;
                    const mimeType = recorder.mimeType || 'audio/webm';
                    const blob = new Blob(chunks, { type: mimeType });
                    chunks = [];
                    if (blob.size < 500 || (Date.now() - startedAt) < 300) return;
                    const ext = mimeType.includes('mp4') ? 'm4a' : (mimeType.includes('ogg') ? 'ogg' : 'webm');
                    const path = `${crypto.randomUUID()}.${ext}`;
                    try {
                        let uploadBlob = blob, uploadContentType = mimeType;
                        if (typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey()) {
                            const plainBytes = new Uint8Array(await blob.arrayBuffer());
                            const encBytes = await window.vaultEncryptBytes(plainBytes);
                            uploadBlob = new Blob([encBytes], { type: 'application/octet-stream' });
                            uploadContentType = 'application/octet-stream';
                        }
                        const { error: uploadError } = await supabase.storage.from(bucket || VOICE_BUCKET).upload(
                            path, uploadBlob, { contentType: uploadContentType });
                        if (uploadError) throw uploadError;
                        const { data: urlData } = supabase.storage.from(bucket || VOICE_BUCKET).getPublicUrl(path);
                        await onSaved({ url: urlData.publicUrl, path });
                        refreshStickerIndicator(badge, getUrl);
                        showToast('Voice sticker saved!');
                        haptic(15);
                    } catch (err) {
                        console.error('Could not save voice sticker:', err);
                        showToast('Could not save that voice sticker.', { type: 'error' });
                    }
                }

                async function playSticker() {
                    const url = getUrl();
                    if (!url) return;
                    if (activeStickerPlayback && activeStickerPlayback.audio !== audio) {
                        activeStickerPlayback.audio.pause();
                        activeStickerPlayback.badge.classList.remove('sticker-playing');
                    }
                    if (!audio || audio._sourceUrl !== url) {
                        const playUrl = await resolvePlayableAudioUrl(url, getPath && getPath());
                        audio = new Audio(playUrl);
                        audio._sourceUrl = url;
                        audio.addEventListener('ended', () => badge.classList.remove('sticker-playing'));
                        audio.addEventListener('pause', () => badge.classList.remove('sticker-playing'));
                    }
                    if (badge.classList.contains('sticker-playing')) {
                        audio.pause();
                    } else {
                        activeStickerPlayback = { audio, badge };
                        audio.currentTime = 0;
                        audio.play().catch(() => {});
                        badge.classList.add('sticker-playing');
                    }
                }

                async function removeSticker() {
                    if (audio) { audio.pause();
                        audio = null; }
                    badge.classList.remove('sticker-playing');
                    if (activeStickerPlayback && activeStickerPlayback.badge === badge) activeStickerPlayback = null;
                    haptic(12);
                    await onSaved(null);
                    refreshStickerIndicator(badge, getUrl);
                    showToast('Voice sticker removed.');
                }

                function handleQuickTap() {
                    const url = getUrl();
                    const now = Date.now();
                    if (url && lastQuickTapAt && (now - lastQuickTapAt) < REACTION_STICKER_DOUBLE_TAP_MS) {
                        lastQuickTapAt = 0;
                        removeSticker();
                        return;
                    }
                    lastQuickTapAt = now;
                    if (url) playSticker();
                }

                badge.addEventListener('pointerdown', (e) => {
                    if (e.button !== undefined && e.button !== 0) return;
                    heldLongEnough = false;
                    startX = e.clientX;
                    startY = e.clientY;
                    holdTimer = setTimeout(beginRecording, REACTION_STICKER_HOLD_MS);
                });
                badge.addEventListener('pointermove', (e) => {
                    if (!holdTimer) return;
                    if (Math.abs(e.clientX - startX) > REACTION_STICKER_MOVE_CANCEL_PX || Math.abs(e.clientY -
                            startY) > REACTION_STICKER_MOVE_CANCEL_PX) cancelHold();
                });
                ['pointerup', 'pointerleave', 'pointercancel'].forEach(evt => {
                    badge.addEventListener(evt, () => {
                        if (holdTimer) { cancelHold();
                            if (evt === 'pointerup' && !heldLongEnough) handleQuickTap();
                            return; }
                        if (recording) stopRecording();
                    });
                });
                badge.addEventListener('click', (e) => { e.stopPropagation();
                    e.preventDefault(); });
                badge.addEventListener('contextmenu', (e) => e.preventDefault());
            }

            function refreshStickerIndicator(badge, getUrl) {
                badge.classList.toggle('has-voice-sticker', !!getUrl());
            }

            let countdownInProgress = false;
            let countdownCancelled = false;

            function delay(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }

            function showCountdownNumber(n) {
                countdownNumber.textContent = n;
                countdownNumber.classList.remove('countdown-pulse');
                void countdownNumber.offsetWidth;
                countdownNumber.classList.add('countdown-pulse');
            }

            async function startRecordingWithCountdown() {
                countdownCancelled = false;
                countdownOverlay.classList.remove('hidden');
                voiceRecordBtn.classList.add('recording');
                voiceRecordBtn.innerHTML = STOP_ICON_SVG;
                for (const n of [3, 2, 1]) {
                    if (countdownCancelled) break;
                    showCountdownNumber(n);
                    haptic([10, 20, 10]);
                    await delay(1000);
                }
                countdownOverlay.classList.add('hidden');
                if (countdownCancelled) { resetRecordButtonUI(); return; }
                await startRecording();
            }
            voiceRecordBtn.addEventListener('click', () => {
                if (isRecording) { stopRecording(); } else if (countdownInProgress) { countdownCancelled = true; } else {
                    countdownInProgress = true;
                    startRecordingWithCountdown().finally(() => { countdownInProgress = false; });
                }
            });

            /* ─── Editable title ─── */
            const SETTINGS_TABLE = 'site_settings';

            const FEELING_TTL_MS = 24 * 60 * 60 * 1000; // feelings auto-expire after 24h

            async function loadSiteSettings() {
                if (!supabase) return;
                try {
                    const { data, error } = await supabase.from(SETTINGS_TABLE).select('*').eq('id', 1).maybeSingle();
                    if (error) throw error;
                    if (data) {
                        if (data.title) siteTitle.textContent = data.title;
                        if (data.subtitle) siteSubtitle.textContent = data.subtitle;
                        if (typeof fitHeroTitle === 'function') fitHeroTitle();
                        if (typeof applyCustomMusic === 'function') {
                            if (data.music_path) {
                                const { data: signed } = await supabase.storage.from('site-music')
                                    .createSignedUrl(data.music_path, SIGNED_URL_TTL);
                                applyCustomMusic((signed && signed.signedUrl) || data.music_url || null);
                            } else {
                                // Not yet migrated to a path — raw fallback,
                                // same as everywhere else in the codebase.
                                applyCustomMusic(data.music_url || null);
                            }
                        }
                        if (data.break_glass_message) breakGlassMessage = await window.resolveDecryptedText(
                            data.break_glass_message);

                        // Sync shared homepage wallpapers across themes
                        let wpChanged = false;
                        if (data.wallpaper_glass !== undefined) {
                            const curGlass = localStorage.getItem(WALLPAPER_KEY_GLASS);
                            if (data.wallpaper_glass) {
                                if (curGlass !== data.wallpaper_glass) {
                                    localStorage.setItem(WALLPAPER_KEY_GLASS, data.wallpaper_glass);
                                    wpChanged = true;
                                }
                            } else if (curGlass) {
                                localStorage.removeItem(WALLPAPER_KEY_GLASS);
                                wpChanged = true;
                            }
                        }
                        if (data.wallpaper_normal !== undefined) {
                            const curNormal = localStorage.getItem(WALLPAPER_KEY_NORMAL);
                            if (data.wallpaper_normal) {
                                if (curNormal !== data.wallpaper_normal) {
                                    localStorage.setItem(WALLPAPER_KEY_NORMAL, data.wallpaper_normal);
                                    wpChanged = true;
                                }
                            } else if (curNormal) {
                                localStorage.removeItem(WALLPAPER_KEY_NORMAL);
                                wpChanged = true;
                            }
                        }
                        if (wpChanged && typeof applyThemedWallpaper === 'function') {
                            applyThemedWallpaper();
                        }

                        // Expire feelings older than 24h — hide instantly on the client,
                        // and best-effort clear them in Supabase (the SQL cron job is the source of truth).
                        const now = Date.now();
                        const jExpired = data.feeling_j && data.feeling_j_updated_at &&
                            (now - new Date(data.feeling_j_updated_at).getTime() > FEELING_TTL_MS);
                        const mExpired = data.feeling_m && data.feeling_m_updated_at &&
                            (now - new Date(data.feeling_m_updated_at).getTime() > FEELING_TTL_MS);

                        latestFeelingJ = jExpired ? null : await window.resolveDecryptedText(data.feeling_j);
                        latestFeelingM = mExpired ? null : await window.resolveDecryptedText(data.feeling_m);
                        applyFeelingStatus(latestFeelingJ, latestFeelingM);

                        if (jExpired || mExpired) {
                            const clearPatch = {};
                            if (jExpired) { clearPatch.feeling_j = null; clearPatch.feeling_j_updated_at = null; }
                            if (mExpired) { clearPatch.feeling_m = null; clearPatch.feeling_m_updated_at = null; }
                            supabase.from(SETTINGS_TABLE).update(clearPatch).eq('id', 1)
                                .then(({ error: clearErr }) => { if (clearErr) console.error('Could not clear expired feeling:', clearErr); });
                        }
                    }
                } catch (err) { console.error('Could not load site settings:', err); }
            }

            /* ─── Feeling note: dual status ─── */
            let feelingAuthorForForm = localStorage.getItem('ourLittleUniverseFeelingAuthor') === '2' ? '2' : '1';
            let latestFeelingJ = null;
            let latestFeelingM = null;

            function applyFeelingStatus(feelingJ, feelingM) {
                const entryJ = document.getElementById('feelingEntryJ');
                const entryM = document.getElementById('feelingEntryM');
                const textJ = document.getElementById('feelingTextJ');
                const textM = document.getElementById('feelingTextM');
                const innerJ = document.getElementById('feelingTextInnerJ');
                const innerM = document.getElementById('feelingTextInnerM');
                const sep = document.getElementById('feelingSep');
                const emptyHint = document.getElementById('feelingEmptyHint');

                const hasJ = feelingJ && feelingJ.trim();
                const hasM = feelingM && feelingM.trim();

                if (hasJ) {
                    innerJ.textContent = feelingJ.trim();
                    entryJ.classList.remove('hidden');
                    setupFeelingMarquee(textJ, innerJ);
                } else {
                    entryJ.classList.add('hidden');
                }
                if (hasM) {
                    innerM.textContent = feelingM.trim();
                    entryM.classList.remove('hidden');
                    setupFeelingMarquee(textM, innerM);
                } else {
                    entryM.classList.add('hidden');
                }

                if (hasJ && hasM) {
                    sep.classList.remove('hidden');
                    emptyHint.classList.add('hidden');
                } else if (hasJ || hasM) {
                    sep.classList.add('hidden');
                    emptyHint.classList.add('hidden');
                } else {
                    sep.classList.add('hidden');
                    emptyHint.classList.remove('hidden');
                }
            }

            // If a feeling is too long to fit its pill, slide it back and forth
            // (pause → reveal the tail → pause → reset) instead of clipping it
            // with an ellipsis, so the whole thing is readable over a few
            // seconds. J and M are measured and run independently.
            function setupFeelingMarquee(container, inner) {
                container.classList.remove('marquee');
                inner.style.removeProperty('--marquee-shift');
                inner.style.removeProperty('--marquee-duration');
                requestAnimationFrame(() => {
                    const overflow = inner.scrollWidth - container.clientWidth;
                    if (overflow > 4) {
                        inner.style.setProperty('--marquee-shift', `-${overflow}px`);
                        inner.style.setProperty('--marquee-duration', `${Math.min(11, 4 + overflow / 35)}s`);
                        container.classList.add('marquee');
                    }
                });
            }

            // Re-check expiry every few minutes so a feeling disappears from an
            // open tab even if nobody reloads the page or changes it.
            setInterval(() => { if (!document.hidden) loadSiteSettings(); }, 5 * 60 * 1000);

            (function setupFeelingNote() {
                const noteEl = document.getElementById('feelingNote');
                const form = document.getElementById('feelingNoteForm');
                const input = document.getElementById('feelingNoteInput');
                const cancelBtn = document.getElementById('feelingNoteCancelBtn');
                const authorToggle = document.getElementById('feelingAuthorToggle');

                if (!noteEl || !form || !input) return;
                authorToggle.dataset.author = feelingAuthorForForm;

                authorToggle.addEventListener('click', () => {
                    feelingAuthorForForm = feelingAuthorForForm === '1' ? '2' : '1';
                    localStorage.setItem('ourLittleUniverseFeelingAuthor', feelingAuthorForForm);
                    authorToggle.dataset.author = feelingAuthorForForm;
                    authorToggle.setAttribute('aria-label',
                        `Currently setting status as ${feelingAuthorForForm === '1' ? 'J' : 'M'} — tap to switch`);
                    haptic(8);
                });

                noteEl.addEventListener('click', () => {
                    input.value = '';
                    form.classList.remove('hidden');
                    noteEl.classList.add('hidden');
                    input.focus();
                });
                cancelBtn.addEventListener('click', () => {
                    form.classList.add('hidden');
                    noteEl.classList.remove('hidden');
                });
                noteEl.querySelectorAll('.feeling-clear').forEach(button => button.addEventListener('click', async(e) => {
                    e.stopPropagation();
                    const suffix = button.dataset.feeling;
                    const patch = { [`feeling_${suffix}`]: null, [`feeling_${suffix}_updated_at`]: null };
                    if (supabase) {
                        const { error } = await supabase.from(SETTINGS_TABLE).upsert({ id: 1, ...patch });
                        if (error) { console.error('Could not delete feeling:', error); showToast('Could not delete that.', { type: 'error' }); return; }
                    }
                    loadSiteSettings();
                    haptic(8);
                }));
                form.addEventListener('submit', async(e) => {
                    e.preventDefault();
                    const val = input.value.trim();
                    const field = feelingAuthorForForm === '1' ? 'feeling_j' : 'feeling_m';
                    const timeField = feelingAuthorForForm === '1' ? 'feeling_j_updated_at' : 'feeling_m_updated_at';
                    const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                    const storedVal = val ? (vaultReady ? await window.vaultEncryptText(val) : val) : null;
                    const patch = { [field]: storedVal, [timeField]: val ? new Date().toISOString() : null };
                    if (supabase) {
                        try {
                            const { error } = await supabase.from(SETTINGS_TABLE).upsert({ id: 1, ...patch });
                            if (error) throw error;
                        } catch (err) {
                            console.error('Could not save feeling status:', err);
                            showToast('Could not save that.', { type: 'error' });
                            return;
                        }
                    }
                    loadSiteSettings();
                    form.classList.add('hidden');
                    noteEl.classList.remove('hidden');
                    haptic(10);
                });
            })();

            function openTitleEditForm() {
                titleInput.value = siteTitle.textContent;
                subtitleInput.value = siteSubtitle.textContent;
                titleEditForm.classList.remove('hidden');
                titleInput.focus();
            }
            // The pencil button was overlapping the last letter on some
            // screen widths (a cursive font's flourish can paint past
            // its own calculated width), so editing now happens via a
            // double-tap on the title itself instead — implemented by
            // hand (not relying on the browser's native dblclick) so it
            // behaves the same on mobile taps and desktop clicks alike.
            /* The title's font-size (clamp(2.8rem, 8vw, 4.6rem)) has a
               hard floor of 2.8rem — on narrower phones the vw-based
               preferred size undershoots that floor, but the floor
               itself can still be too wide for "Our Little Universe" to
               fit without overflowing .hero's padded width, clipping
               the last letter (and, since the text is centered, a
               sliver of the first one too). A fixed CSS number can't
               account for every phone width or a custom title someone
               renames it to (now double-tap-editable) — so this
               measures the actual rendered width against the actual
               available space and shrinks the font just enough to fit,
               which is correct regardless of either. */
            function fitHeroTitle() {
                if (!siteTitle) return;
                const hero = siteTitle.closest('.hero');
                if (!hero) return;
                siteTitle.style.fontSize = '';
                void siteTitle.offsetWidth; // force layout so scrollWidth reflects the size just reset above
                const heroStyle = getComputedStyle(hero);
                const available = hero.clientWidth - parseFloat(heroStyle.paddingLeft) - parseFloat(heroStyle
                    .paddingRight) - 8; // small safety margin
                let fontSize = parseFloat(getComputedStyle(siteTitle).fontSize);
                let guard = 0;
                while (siteTitle.scrollWidth > available && fontSize > 16 && guard < 100) {
                    fontSize -= 0.5;
                    siteTitle.style.fontSize = fontSize + 'px';
                    guard++;
                }
            }
            /* ResizeObserver fires once as soon as it starts observing
               (with accurate post-layout measurements) and again on any
               later size change — a more reliable way to catch "the
               hero's box is ready to measure" than guessing at load/
               timeout timing, which is what the previous version of
               this fix relied on. */
            const heroEl = document.querySelector('.hero');
            if (window.ResizeObserver && heroEl) {
                new ResizeObserver(() => fitHeroTitle()).observe(heroEl);
            } else {
                window.addEventListener('resize', fitHeroTitle);
                window.addEventListener('load', fitHeroTitle);
                setTimeout(fitHeroTitle, 0);
            }
            if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitHeroTitle);
            setTimeout(fitHeroTitle, 300); // extra safety pass after webfonts/layout fully settle

            let lastTitleTapAt = 0;
            siteTitle.addEventListener('click', () => {
                const now = Date.now();
                if (now - lastTitleTapAt < 400) {
                    lastTitleTapAt = 0;
                    openTitleEditForm();
                } else {
                    lastTitleTapAt = now;
                }
            });
            cancelTitleBtn.addEventListener('click', () => titleEditForm.classList.add('hidden'));
            titleEditForm.addEventListener('submit', async(e) => {
                e.preventDefault();
                const newTitle = titleInput.value.trim() || 'Our Little Universe';
                const newSubtitle = subtitleInput.value.trim() || 'every memory, pinned up to keep';
                siteTitle.textContent = newTitle;
                siteSubtitle.textContent = newSubtitle;
                fitHeroTitle();
                titleEditForm.classList.add('hidden');
                haptic(10);
                if (supabase) {
                    try {
                        await supabase.from(SETTINGS_TABLE).upsert({ id: 1, title: newTitle, subtitle: newSubtitle });
                    } catch (err) {
                        console.error('Could not save title:', err);
                        showToast('Could not save the new title.', { type: 'error' });
                    }
                }
            });

            /* ─── Backup ─── */
            async function downloadBackup() {
                if (!photos.length) { showToast('No memories to back up yet.'); return; }
                if (typeof JSZip === 'undefined') {
                    // JSZip is no longer loaded with the page (it blocked startup); fetch it only when a backup is requested.
                    try {
                        await new Promise((resolve, reject) => {
                            const sc = document.createElement('script');
                            sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
                            sc.onload = resolve; sc.onerror = reject; document.head.appendChild(sc);
                        });
                    } catch (e) { /* handled just below */ }
                }
                if (typeof JSZip === 'undefined') {
                    showToast('The backup tool did not load — check your connection and try again.', { type: 'error' });
                    return;
                }
                const originalLabel = backupBtn.getAttribute('aria-label');
                backupBtn.setAttribute('aria-label', 'Preparing backup...');
                backupBtn.classList.add('busy');
                backupBtn.disabled = true;
                try {
                    const zip = new JSZip();
                    const folder = zip.folder('photos');
                    let notesText = 'Our Little Universe — memory backup\n';
                    notesText += `Exported ${new Date().toLocaleDateString()}\n\n`;
                    let missing = 0;
                    for (let i = 0; i < photos.length; i++) {
                        const p = photos[i];
                        try {
                            const resp = await fetch(p.src);
                            const blob = await resp.blob();
                            const ext = (p.path && p.path.split('.').pop()) || 'jpg';
                            const safeDate = (p.date || 'undated').replace(/[^a-z0-9]/gi, '_');
                            const filename = `${String(i + 1).padStart(3, '0')}-${safeDate}.${ext}`;
                            folder.file(filename, blob);
                            notesText += `${filename}\nDate: ${p.date}\nCaption: ${p.caption}\n`;
                            if (p.mood) notesText += `Mood: ${p.mood}\n`;
                            if (p.favorite) notesText += `Favorited: yes\n`;
                            notesText += '\n';
                        } catch (err) { console.error('Could not include a photo in the backup:', err);
                            missing++; }
                    }
                    zip.file('captions-and-dates.txt', notesText);
                    const blob = await zip.generateAsync({ type: 'blob' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'our-little-universe-backup.zip';
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 3000);
                    showToast(missing ? `Backup ready — ${missing} photo${missing === 1 ? '' : 's'} couldn't be included.` :
                        'Backup ready and downloading.');
                } catch (err) {
                    console.error('Backup failed:', err);
                    showToast('Something went wrong preparing the backup — please try again.', { type: 'error' });
                }
                backupBtn.setAttribute('aria-label', originalLabel);
                backupBtn.classList.remove('busy');
                backupBtn.disabled = false;
            }
            backupBtn.addEventListener('click', downloadBackup);

            /* ─── Downloadable memory card ─── */
            async function downloadMemoryCard(photo) {
                try { await document.fonts.load('32px Caveat');
                    await document.fonts.load('16px Quicksand'); } catch (e) {}
                const { img } = await fileToImage(await (await fetch(photo.src)).blob());
                const W = 600,
                    H = 750,
                    pad = 36,
                    photoH = 560;
                const canvas = document.createElement('canvas');
                canvas.width = W;
                canvas.height = H;
                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#FFFDF9';
                ctx.fillRect(0, 0, W, H);
                const scale = Math.min((W - pad * 2) / img.naturalWidth, photoH / img.naturalHeight);
                const dw = img.naturalWidth * scale,
                    dh = img.naturalHeight * scale;
                const dx = (W - dw) / 2,
                    dy = pad;
                ctx.fillStyle = '#F4E9DC';
                ctx.fillRect(pad, pad, W - pad * 2, photoH);
                ctx.drawImage(img, dx, dy, dw, dh);
                ctx.fillStyle = '#6B5344';
                ctx.font = '32px Caveat, cursive';
                ctx.textAlign = 'center';
                wrapText(ctx, photo.caption, W / 2, photoH + pad + 50, W - pad * 3, 38);
                ctx.font = '16px Quicksand, sans-serif';
                ctx.fillStyle = '#9C8776';
                ctx.fillText(photo.date, W / 2, H - 26);
                canvas.toBlob(blob => {
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'our-little-universe-memory.jpg';
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 2000);
                }, 'image/jpeg', 0.92);
            }

            function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
                const words = text.split(' ');
                let line = '';
                const lines = [];
                words.forEach(word => {
                    const test = line + word + ' ';
                    if (ctx.measureText(test).width > maxWidth && line) { lines.push(line);
                        line = word + ' '; } else { line = test; }
                });
                lines.push(line);
                const startY = y - ((lines.length - 1) * lineHeight) / 2;
                lines.forEach((l, i) => ctx.fillText(l.trim(), x, startY + i * lineHeight));
            }

            let audioCtx = null;
            let musicNodes = null;
            let musicOn = false;
            let customMusicUrl = null;
            const customMusicEl = new Audio();
            customMusicEl.loop = true;
            customMusicEl.volume = 0;
            customMusicEl.preload = 'none';

            function startMusic() {
                if (customMusicUrl) {
                    customMusicEl.play().catch(err => console.error('Could not play music:', err));
                    let v = 0;
                    customMusicEl.volume = 0;
                    clearInterval(customMusicEl._fade);
                    customMusicEl._fade = setInterval(() => {
                        v = Math.min(0.55, v + 0.03);
                        customMusicEl.volume = v;
                        if (v >= 0.55) clearInterval(customMusicEl._fade);
                    }, 60);
                    return;
                }
                if (!audioCtx) audioCtx = new(window.AudioContext || window.webkitAudioContext)();
                if (audioCtx.state === 'suspended') audioCtx.resume();
                const master = audioCtx.createGain();
                master.gain.value = 0;
                master.connect(audioCtx.destination);
                master.gain.linearRampToValueAtTime(0.05, audioCtx.currentTime + 2);
                const filter = audioCtx.createBiquadFilter();
                filter.type = 'lowpass';
                filter.frequency.value = 900;
                filter.connect(master);
                const freqs = [130.81, 164.81, 196.00, 130.81 * 1.003];
                const oscs = freqs.map(f => {
                    const o = audioCtx.createOscillator();
                    o.type = 'sine';
                    o.frequency.value = f;
                    const g = audioCtx.createGain();
                    g.gain.value = 0.22;
                    o.connect(g);
                    g.connect(filter);
                    o.start();
                    return o;
                });
                const lfo = audioCtx.createOscillator();
                lfo.frequency.value = 0.045;
                const lfoGain = audioCtx.createGain();
                lfoGain.gain.value = 260;
                lfo.connect(lfoGain);
                lfoGain.connect(filter.frequency);
                lfo.start();
                musicNodes = { master, oscs, lfo };
            }

            function stopMusic() {
                if (customMusicUrl) {
                    let v = customMusicEl.volume;
                    clearInterval(customMusicEl._fade);
                    customMusicEl._fade = setInterval(() => {
                        v = Math.max(0, v - 0.03);
                        customMusicEl.volume = v;
                        if (v <= 0) { customMusicEl.pause(); clearInterval(customMusicEl._fade); }
                    }, 60);
                    return;
                }
                if (!musicNodes || !audioCtx) return;
                const { master, oscs, lfo } = musicNodes;
                const now = audioCtx.currentTime;
                master.gain.cancelScheduledValues(now);
                master.gain.setValueAtTime(master.gain.value, now);
                master.gain.linearRampToValueAtTime(0, now + 1);
                setTimeout(() => { oscs.forEach(o => { try { o.stop(); } catch (e) {} });
                    try { lfo.stop(); } catch (e) {}
                    musicNodes = null; }, 1100);
            }
            function toggleMusicPlayback() {
                musicOn = !musicOn;
                musicBtn.classList.toggle('playing', musicOn);
                musicBtn.textContent = musicOn ? '🔊' : (customMusicUrl ? '🎶' : '🎵');
                musicBtn.setAttribute('aria-label', musicOn ? 'Turn off music' : 'Turn on music');
                if (musicOn) startMusic();
                else stopMusic();
            }

            /* Custom music: your own uploaded song, stored in Supabase
               (site-music bucket, URL saved on the site_settings row)
               so it's shared across both of you like the wallpaper is.
               Falls back to the built-in synthesized ambient drone
               above when nothing's been uploaded — nothing changes for
               anyone who doesn't set one. */
            const MUSIC_BUCKET = 'site-music';
            function applyCustomMusic(url) {
                customMusicUrl = url || null;
                if (musicOn) { stopMusic(); musicOn = false;
                    musicBtn.classList.remove('playing'); }
                musicBtn.textContent = customMusicUrl ? '🎶' : '🎵';
                if (customMusicUrl) customMusicEl.src = customMusicUrl;
            }
            async function removeCustomMusic() {
                if (!customMusicUrl) return;
                applyCustomMusic(null);
                if (supabase) {
                    try {
                        await supabase.from(SETTINGS_TABLE).upsert({ id: 1, music_url: null, music_path: null });
                    } catch (err) { console.error('Could not remove custom music:', err); }
                }
                showToast('Back to the default ambient music.');
            }
            async function uploadCustomMusic(file) {
                if (!supabase) { showToast('Connect Supabase first.'); return; }
                showToast('Uploading song…');
                try {
                    const ext = (file.name.split('.').pop() || 'mp3').toLowerCase();
                    const path = 'site-music-' + Date.now() + '.' + ext;
                    const { error: upErr } = await supabase.storage.from(MUSIC_BUCKET).upload(path, file, {
                        upsert: true });
                    if (upErr) throw upErr;
                    // music_path is the source of truth from here on — a
                    // signed URL is generated fresh every time it's
                    // needed (here, and in loadSiteSettings below) rather
                    // than stored, since signed URLs expire.
                    // music_url is kept alongside it only as a
                    // never-expires fallback for as long as the bucket
                    // stays public; once it's flipped private this column
                    // stops resolving directly and music_path takes over
                    // completely.
                    const { data: signed, error: signErr } = await supabase.storage.from(MUSIC_BUCKET)
                        .createSignedUrl(path, SIGNED_URL_TTL);
                    if (signErr) throw signErr;
                    const { data: pub } = supabase.storage.from(MUSIC_BUCKET).getPublicUrl(path);
                    applyCustomMusic(signed && signed.signedUrl);
                    await supabase.from(SETTINGS_TABLE).upsert({ id: 1, music_url: pub && pub.publicUrl, music_path: path });
                    showToast('Your song is set 🎶 — tap the music button to play it.');
                } catch (err) {
                    console.error('Music upload failed:', err);
                    showToast("Couldn't upload that song" + (err && err.message ? `: ${err.message}` : '.'));
                }
            }
            musicFileInput.addEventListener('change', (e) => {
                const file = e.target.files && e.target.files[0];
                e.target.value = '';
                if (file) uploadCustomMusic(file);
            });

            /* Tap: play/pause (instant — no added delay when there's no
               custom song, so this never feels sluggish for anyone who
               hasn't uploaded one). Long-press: pick a song to upload.
               Double-tap (only meaningfully wired once a custom song
               exists, so it doesn't cost single-tap its instant feel
               otherwise): removes it, back to the default ambient. */
            let musicPressTimer = null;
            let musicLongPressed = false;
            musicBtn.addEventListener('pointerdown', () => {
                musicLongPressed = false;
                musicPressTimer = setTimeout(() => {
                    musicLongPressed = true;
                    if (typeof haptic === 'function') haptic(15);
                    musicFileInput.click();
                }, 550);
            });
            ['pointerup', 'pointerleave', 'pointercancel'].forEach(evt => {
                musicBtn.addEventListener(evt, () => { if (musicPressTimer) clearTimeout(musicPressTimer); });
            });
            musicBtn.addEventListener('contextmenu', (e) => e.preventDefault());
            let musicLastTapAt = 0;
            let musicTapTimer = null;
            musicBtn.addEventListener('click', () => {
                if (musicLongPressed) return;
                if (!customMusicUrl) { toggleMusicPlayback(); return; }
                const now = Date.now();
                if (now - musicLastTapAt < 400) {
                    musicLastTapAt = 0;
                    clearTimeout(musicTapTimer);
                    removeCustomMusic();
                } else {
                    musicLastTapAt = now;
                    musicTapTimer = setTimeout(toggleMusicPlayback, 320);
                }
            });

            function updateThemeBtn() {
                const isDark = document.body.classList.contains('dark-mode');
                themeBtn.textContent = isDark ? '☀️' : '🌙';
                themeBtn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
            }
            updateThemeBtn();
            themeBtn.addEventListener('click', () => {
                document.body.classList.toggle('dark-mode');
                localStorage.setItem(THEME_KEY, document.body.classList.contains('dark-mode') ? 'dark' : 'light');
                updateThemeBtn();
                haptic(10);
            });

            (function setupAccentPicker() {
                const DEFAULT_ACCENT = '#D98A93';
                const btn = document.getElementById('accentPickerBtn');
                const popover = document.getElementById('accentPickerPopover');
                const input = document.getElementById('accentColorInput');
                const resetBtn = document.getElementById('accentResetBtn');
                if (!btn || !popover || !input) return;
                input.value = localStorage.getItem('ourLittleUniverseAccent') || DEFAULT_ACCENT;
                btn.addEventListener('click', (e) => { e.stopPropagation();
                    popover.classList.toggle('hidden'); });
                document.addEventListener('click', (e) => {
                    if (!popover.classList.contains('hidden') && !popover.contains(e.target) && e.target !== btn) {
                        popover.classList.add('hidden');
                    }
                });
                input.addEventListener('input', () => {
                    document.documentElement.style.setProperty('--rose-deep', input.value);
                    localStorage.setItem('ourLittleUniverseAccent', input.value);
                });
                if (resetBtn) {
                    resetBtn.addEventListener('click', () => {
                        document.documentElement.style.removeProperty('--rose-deep');
                        localStorage.removeItem('ourLittleUniverseAccent');
                        input.value = DEFAULT_ACCENT;
                        haptic(10);
                    });
                }
            })();

            /* ─── On This Day: random memory from the past ─── */
            function maybeShowOnThisDay() {
                const eligiblePhotos = photos
                    .filter(p => (!p.surprise || p.revealed) && !isPhotoLocked(p) && p.created_at)
                    .map(p => ({ type: 'photo', id: p.id, date: p.created_at, img: p.src, caption: p.caption }));

                const eligibleNotes = allNotes
                    .filter(n => n.created_at)
                    .map(n => ({ type: 'note', id: n.id, date: n.created_at, caption: n.message }));

                const eligible = [...eligiblePhotos, ...eligibleNotes];
                if (!eligible.length) { onThisDay.classList.add('hidden'); return; }

                const pick = eligible[Math.floor(Math.random() * eligible.length)];
                const pickDate = new Date(pick.date);
                const now = new Date();
                const daysAgo = Math.round((now - pickDate) / 86400000);
                let label = 'a memory to remember';
                if (daysAgo <= 1) label = 'just a little while ago';
                else if (daysAgo < 7) label = `${daysAgo} days ago`;
                else if (daysAgo < 30) label = `${Math.round(daysAgo / 7)} weeks ago`;
                else if (daysAgo < 365) label = `${Math.round(daysAgo / 30)} months ago`;
                else label = `${Math.round(daysAgo / 365)} years ago`;

                otdLabel.textContent = label;
                otdCaption.textContent = pick.caption || (pick.type === 'note' ? 'A little note' : 'A memory');
                onThisDay.classList.toggle('is-note', pick.type === 'note');
                onThisDay.dataset.photoId = pick.type === 'photo' ? String(pick.id) : '';
                onThisDay.dataset.noteId = pick.type === 'note' ? String(pick.id) : '';
                if (pick.type === 'photo') otdImg.src = pick.img;
                onThisDay.classList.remove('hidden');
            }

            onThisDay.addEventListener('click', (e) => {
                if (e.target === otdDismiss) return;
                if (onThisDay.classList.contains('is-note')) {
                    onThisDay.classList.add('hidden');
                    if (notesWall.classList.contains('hidden')) notesToggleBtn.click();
                    return;
                }
                const idx = currentList.findIndex(p => String(p.id) === onThisDay.dataset.photoId);
                if (idx > -1) openLightbox(idx);
            });
            otdDismiss.addEventListener('click', (e) => {
                e.stopPropagation();
                onThisDay.classList.add('hidden');
            });

            const SEASON_KEY = 'ourLittleUniverseSeason';

            function renderSeasonalScene(renderKey) {
                seasonalLayer.innerHTML = '';
                const isSmallScreen = window.innerWidth <= 480;
                const scale = n => isSmallScreen ? Math.round(n * 0.4) : n;
                const settings = {
                    rain: { count: scale(22), symbols: [''] },
                    snow: { count: scale(20), symbols: ['❄', '❅', '❆'] },
                    blossom: { count: scale(18), symbols: [''] },
                    autumn: { count: scale(16), symbols: [''] },
                    bubbles: { count: scale(16), symbols: [''] },
                    stars: { count: scale(28), symbols: ['✦', '✧', '⋆'] },
                    festival: { count: scale(14), symbols: ['🪔', '🌸', '🎊', '✨'] },
                    night: { count: scale(40), symbols: ['·', '✦', '⋆'] },
                    fireflies: { count: scale(32), symbols: ['•', '◦', '·'] }
                } [renderKey];
                if (settings) {
                    for (let i = 0; i < settings.count; i++) {
                        const piece = document.createElement('span');
                        const symbol = settings.symbols[i % settings.symbols.length];
                        piece.textContent = symbol;
                        if (renderKey === 'night') piece.className = 'night-star' + (Math.random() < .16 ? ' bright' :
                            '');
                        if (renderKey === 'festival') piece.className = symbol === '🪔' ? 'diya' : (symbol === '✨' ?
                            'sparkle' : '');
                        if (renderKey === 'autumn') piece.className = 'leaf';
                        if (renderKey === 'fireflies') piece.className = 'firefly';
                        if (renderKey === 'bubbles') piece.className = 'bubble-sprite';
                        piece.style.left = `${Math.random() * 100}%`;
                        if (renderKey === 'rain' || renderKey === 'snow' || renderKey === 'blossom' || renderKey ===
                            'autumn') piece.style.top = `${-15 - Math.random() * 90}px`;
                        else if (renderKey === 'fireflies') piece.style.top = `${12 + Math.random() * 76}%`;
                        else if (renderKey === 'bubbles') piece.style.bottom = `${-40 - Math.random() * 220}px`;
                        else piece.style.top = `${Math.random() * 90}%`;
                        piece.style.fontSize = (renderKey === 'rain' || renderKey === 'blossom') ? '1px' :
                            renderKey === 'snow' ? `${.55 + Math.random() * .85}rem` :
                            `${.65 + Math.random() * 1.05}rem`;
                        piece.style.animationDuration = renderKey === 'rain' ? `${1.3 + Math.random() * 1.4}s` :
                            renderKey === 'snow' ? `${7 + Math.random() * 7}s` :
                            renderKey === 'blossom' ? `${8 + Math.random() * 8}s` :
                            renderKey === 'autumn' ? `${9 + Math.random() * 8}s` :
                            renderKey === 'bubbles' ? `${9 + Math.random() * 10}s` :
                            renderKey === 'fireflies' ? `${5 + Math.random() * 6}s` :
                            `${1.4 + Math.random() * 2.6}s`;
                        piece.style.animationDelay = renderKey === 'bubbles' ? `${-Math.random() * 18}s` :
                            `${-Math.random() * 3}s`;
                        if (renderKey === 'bubbles') {
                            const size = 14 + Math.random() * 30;
                            piece.style.width = `${size}px`;
                            piece.style.height = `${size}px`;
                            piece.style.opacity = `${.5 + Math.random() * .4}`;
                        }
                        if (renderKey === 'rain') {
                            piece.style.opacity = `${.4 + Math.random() * .55}`;
                            piece.style.filter = (!isSmallScreen && Math.random() < .4) ? 'blur(.6px)' : 'none';
                        }
                        if (renderKey === 'snow') piece.style.opacity = `${.5 + Math.random() * .5}`;
                        if (renderKey === 'blossom') { const size = 8 + Math.random() * 7;
                            piece.style.width = `${size}px`;
                            piece.style.height = `${size}px`; }
                        if (renderKey === 'autumn') {
                            const leafColors = ['#c9622b', '#d98a3d', '#a83e28', '#e0a63e', '#8c4a2b'];
                            const size = 9 + Math.random() * 7;
                            piece.style.width = `${size}px`;
                            piece.style.height = `${size * 1.25}px`;
                            piece.style.background = leafColors[i % leafColors.length];
                            piece.style.opacity = `${.75 + Math.random() * .25}`;
                        }
                        seasonalLayer.appendChild(piece);
                    }
                    if (renderKey === 'autumn') {
                        for (let i = 0; i < scale(14); i++) {
                            const drop = document.createElement('span');
                            drop.className = 'drizzle';
                            drop.style.left = `${Math.random() * 100}%`;
                            drop.style.top = `${-20 - Math.random() * 90}px`;
                            drop.style.animationDuration = `${1.6 + Math.random() * 1.3}s`;
                            drop.style.animationDelay = `${-Math.random() * 3}s`;
                            seasonalLayer.appendChild(drop);
                        }
                    }
                    if (renderKey === 'stars') {
                        ['🎈', '🎈', '🎈', '🎁', '🎁'].forEach((symbol, index) => {
                            const piece = document.createElement('span');
                            piece.textContent = symbol;
                            piece.className = symbol === '🎈' ? 'birthday-balloon' : 'birthday-gift';
                            piece.style.left = `${8 + index * 21 + Math.random() * 7}%`;
                            piece.style.top = `${10 + Math.random() * 76}%`;
                            piece.style.fontSize = `${1.25 + Math.random() * .65}rem`;
                            piece.style.animationDuration = `${2.1 + Math.random() * 2.2}s`;
                            piece.style.animationDelay = `${-Math.random() * 2}s`;
                            seasonalLayer.appendChild(piece);
                        });
                        const confettiColors = ['#ff6f91', '#ffc75f', '#82e0aa', '#7fd8ff', '#c39bff', '#ff9f68'];
                        for (let i = 0; i < scale(18); i++) {
                            const piece = document.createElement('span');
                            piece.className = 'confetti';
                            const color = confettiColors[i % confettiColors.length];
                            piece.style.left = `${Math.random() * 100}%`;
                            piece.style.top = `${-10 - Math.random() * 40}px`;
                            const w = 4 + Math.random() * 4;
                            piece.style.width = `${w}px`;
                            piece.style.height = `${w * .4 + 2}px`;
                            piece.style.background = color;
                            piece.style.animationDuration = `${3.5 + Math.random() * 3}s`;
                            piece.style.animationDelay = `${-Math.random() * 6}s`;
                            seasonalLayer.appendChild(piece);
                        }
                    }
                    if (renderKey === 'night') {
                        const moon = document.createElement('span');
                        moon.className = 'season-moon';
                        const lunarCycle = 29.53058867;
                        const referenceNewMoon = Date.UTC(2000, 0, 6, 18, 14);
                        const age = ((Date.now() - referenceNewMoon) / 86400000 % lunarCycle + lunarCycle) % lunarCycle;
                        const phase = Math.floor((age / lunarCycle) * 8 + .5) % 8;
                        const moonPhases = ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘'];
                        const moonNames = ['New Moon', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous',
                            'Full Moon', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent'
                        ];
                        moon.textContent = moonPhases[phase];
                        moon.title = `${moonNames[phase]} — updates daily, matches the real moon`;
                        moon.setAttribute('aria-label', moon.title);
                        seasonalLayer.appendChild(moon);
                        for (let i = 0; i < (isSmallScreen ? 2 : 4); i++) {
                            const shooting = document.createElement('span');
                            shooting.className = 'shooting-star';
                            shooting.style.left = `${5 + Math.random() * 70}%`;
                            shooting.style.top = `${4 + Math.random() * 48}%`;
                            const angle = -24 - Math.random() * 22;
                            const dist = 180 + Math.random() * 220;
                            const tail = 90 + Math.random() * 90;
                            shooting.style.setProperty('--angle', `${angle}deg`);
                            shooting.style.setProperty('--shoot-dist', `${dist}px`);
                            shooting.style.setProperty('--tail-len', `${tail}px`);
                            shooting.style.setProperty('--shoot-duration', `${7 + Math.random() * 8}s`);
                            shooting.style.setProperty('--shoot-delay', `${-Math.random() * 15}s`);
                            seasonalLayer.appendChild(shooting);
                        }
                    }
                }
                // Fireworks used to be built from DOM spans here — that
                // show is now the canvas-drawn rocket + spark system (see
                // the "seasonalCanvasFX" script near the end of the page),
                // which starts/stops on its own by watching this element's
                // class, so there's nothing left to build in the DOM for it.
            }

            /* ─── Bubbles: pop-on-click + a steady-state replacement so
               popping bubbles doesn't thin the ambient effect out over
               time — one new bubble rises from the bottom a little
               while after each pop. ─── */
            function spawnBubble() {
                if (!seasonalLayer.classList.contains('bubbles')) return;
                const piece = document.createElement('span');
                piece.className = 'bubble-sprite';
                piece.style.left = `${Math.random() * 100}%`;
                piece.style.bottom = `${-40 - Math.random() * 60}px`;
                const size = 14 + Math.random() * 30;
                piece.style.width = `${size}px`;
                piece.style.height = `${size}px`;
                piece.style.opacity = `${.5 + Math.random() * .4}`;
                piece.style.animationDuration = `${9 + Math.random() * 10}s`;
                seasonalLayer.appendChild(piece);
            }
            function popBubble(el) {
                const rect = el.getBoundingClientRect();
                el.remove();
                const ring = document.createElement('div');
                ring.className = 'bubble-pop';
                ring.style.left = `${rect.left}px`;
                ring.style.top = `${rect.top}px`;
                ring.style.width = `${rect.width}px`;
                ring.style.height = `${rect.height}px`;
                document.body.appendChild(ring);
                setTimeout(() => ring.remove(), 500);
                const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
                for (let i = 0; i < 5; i++) {
                    const drop = document.createElement('span');
                    drop.className = 'bubble-droplet';
                    const angle = Math.random() * Math.PI * 2;
                    const dist = 14 + Math.random() * 22;
                    drop.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
                    drop.style.setProperty('--dy', `${Math.sin(angle) * dist - 10}px`);
                    drop.style.left = `${cx}px`;
                    drop.style.top = `${cy}px`;
                    document.body.appendChild(drop);
                    setTimeout(() => drop.remove(), 550);
                }
                setTimeout(spawnBubble, 400 + Math.random() * 1200);
            }
            document.addEventListener('click', (e) => {
                const bubble = e.target.closest('.bubble-sprite');
                if (bubble) popBubble(bubble);
            });

            function mapWeatherCodeToScene(code) {
                if (code === null || code === undefined) return 'none';
                if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
                if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
                if (code >= 95) return 'rain';
                return 'none';
            }

            function fetchLiveWeather() {
                if (!navigator.geolocation) {
                    showToast("This browser can't access location, so live weather can't be shown.", { type: 'error' });
                    return;
                }
                navigator.geolocation.getCurrentPosition((pos) => {
                    const { latitude, longitude } = pos.coords;
                    fetch(
                        `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current_weather=true`
                        ).then(res => res.json()).then(data => {
                        if (localStorage.getItem(SEASON_KEY) !== 'weather') return;
                        const code = data && data.current_weather ? data.current_weather.weathercode : null;
                        const mapped = mapWeatherCodeToScene(code);
                        seasonalLayer.className = 'seasonal-layer weather' + (mapped !== 'none' ?
                            ` ${mapped}` : '');
                        renderSeasonalScene(mapped);
                    }).catch(err => {
                        console.error('Could not fetch live weather:', err);
                        showToast("Couldn't check today's weather right now.", { type: 'error' });
                    });
                }, (err) => {
                    console.error(err);
                    showToast('Location access is needed for the weather theme.', { type: 'error' });
                }, { timeout: 8000 });
            }

            const AMBIENT_GLOW_SEASONS = ['none', 'blossom', 'autumn', 'festival'];
            function applySeason(season) {
                document.body.classList.toggle('season-ambient-off', !AMBIENT_GLOW_SEASONS.includes(season));
                if (season === 'weather') {
                    seasonalLayer.className = 'seasonal-layer weather';
                    seasonalLayer.innerHTML = '';
                    seasonButtons.forEach(button => button.classList.toggle('active', button.dataset.season === season));
                    const activeBtn = document.querySelector(`.season-picker [data-season="${season}"]`);
                    if (seasonMenuLabel) seasonMenuLabel.textContent = activeBtn ? activeBtn.textContent : '✦ Themes';
                    localStorage.setItem(SEASON_KEY, season);
                    fetchLiveWeather();
                    return;
                }
                seasonalLayer.className = 'seasonal-layer' + (season === 'none' ? '' : ` ${season}`);
                renderSeasonalScene(season);
                seasonButtons.forEach(button => button.classList.toggle('active', button.dataset.season === season));
                const activeBtn = document.querySelector(`.season-picker [data-season="${season}"]`);
                if (seasonMenuLabel) seasonMenuLabel.textContent = (season === 'none' || !activeBtn) ? '✦ Themes' :
                    activeBtn.textContent;
                localStorage.setItem(SEASON_KEY, season);
            }
            seasonButtons.forEach(button => button.addEventListener('click', () => {
                applySeason(button.dataset.season);
                seasonMenuPopover.classList.remove('open');
                seasonMenuBtn.setAttribute('aria-expanded', 'false');
            }));
            seasonMenuBtn.addEventListener('click', () => {
                const open = seasonMenuPopover.classList.toggle('open');
                seasonMenuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
            });
            document.addEventListener('click', (e) => {
                if (!seasonMenu.contains(e.target)) {
                    seasonMenuPopover.classList.remove('open');
                    seasonMenuBtn.setAttribute('aria-expanded', 'false');
                }
            });
            applySeason(localStorage.getItem(SEASON_KEY) || 'none');

            heroAddBtn.addEventListener('click', () => {
                if (!supabase) { setupBanner.classList.add('show');
                    setupBanner.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
                fileInput.click();
            });

            let transitionBusy = false;

            function transitionRender() {
                if (transitionBusy) { render(); return; }
                transitionBusy = true;
                garlandEl.style.transition = 'opacity .16s ease';
                garlandEl.style.opacity = '0';
                setTimeout(() => {
                    render();
                    requestAnimationFrame(() => {
                        garlandEl.style.opacity = '1';
                        setTimeout(() => { transitionBusy = false; }, 180);
                    });
                }, 160);
            }
            favFilterBtn.addEventListener('click', () => {
                showFavoritesOnly = !showFavoritesOnly;
                favFilterBtn.classList.toggle('active', showFavoritesOnly);
                favFilterBtn.textContent = showFavoritesOnly ? '♥ Showing favorites' : '♡ Favorites only';
                haptic(8);
                transitionRender();
            });
            let searchTimer = null;
            searchInput.addEventListener('input', () => {
                clearTimeout(searchTimer);
                searchTimer = setTimeout(() => { searchQuery = searchInput.value;
                    transitionRender(); }, 250);
            });
            const photoSortLabels = { oldest: 'Oldest first', newest: 'Newest first', shuffle: 'Shuffle' };

            function closePhotoSortMenu() {
                photoSortMenu.classList.remove('open');
                photoSortBtn.setAttribute('aria-expanded', 'false');
                if (typeof updateSharedMenuSpacing === 'function') updateSharedMenuSpacing();
            }
            photoSortBtn.addEventListener('click', () => {
                const isOpen = photoSortMenu.classList.toggle('open');
                photoSortBtn.setAttribute('aria-expanded', String(isOpen));
                if (isOpen) keepPopoverInViewport(photoSortMenu.querySelector('.photo-sort-popover'));
                if (typeof updateSharedMenuSpacing === 'function') updateSharedMenuSpacing();
            });
            window.addEventListener('resize', () => { if (photoSortMenu.classList.contains('open')) {
                    if (typeof updateSharedMenuSpacing === 'function') updateSharedMenuSpacing();
                    keepPopoverInViewport(photoSortMenu.querySelector('.photo-sort-popover'));
                } });
            photoSortOptions.forEach(option => option.addEventListener('click', () => {
                sortMode = option.dataset.sort;
                photoSortLabel.textContent = photoSortLabels[sortMode];
                photoSortOptions.forEach(item => {
                    const selected = item === option;
                    item.classList.toggle('active', selected);
                    item.setAttribute('aria-checked', String(selected));
                });
                closePhotoSortMenu();
                haptic(8);
                transitionRender();
            }));
            document.addEventListener('click', (event) => { if (!photoSortMenu.contains(event.target))
                    closePhotoSortMenu(); });
            document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closePhotoSortMenu(); });
            surpriseBtn.addEventListener('click', () => {
                if (surpriseLongPressFired) { surpriseLongPressFired = false;
                    return; }
                const eligibleIndexes = currentList.map((p, i) => ((p.surprise && !p.revealed) || isPhotoLocked(p)) ?
                    -1 : i).filter(i =>
                    i !== -1);
                if (!eligibleIndexes.length) return;
                const idx = eligibleIndexes[Math.floor(Math.random() * eligibleIndexes.length)];
                haptic(10);
                openLightbox(idx);
            });

            (function setupCursorSeasonalEffects() {
                if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
                let lastSpawn = 0;
                const SPAWN_INTERVAL = 130;

                function spawnRipple(x, y) {
                    const ripple = document.createElement('span');
                    ripple.className = 'cursor-ripple';
                    ripple.style.left = x + 'px';
                    ripple.style.top = y + 'px';
                    document.body.appendChild(ripple);
                    setTimeout(() => ripple.remove(), 900);
                }

                function spawnCursorPetal(x, y) {
                    const petal = document.createElement('span');
                    petal.className = 'cursor-petal';
                    petal.style.left = x + 'px';
                    petal.style.top = y + 'px';
                    petal.style.setProperty('--drift', (Math.random() * 40 - 20) + 'px');
                    petal.style.transform = `rotate(${Math.random() * 60 - 30}deg)`;
                    document.body.appendChild(petal);
                    setTimeout(() => petal.remove(), 1700);
                }

                function spawnCursorSnow(x, y) {
                    const flake = document.createElement('span');
                    flake.className = 'cursor-snow';
                    flake.textContent = ['❄', '❅', '❆'][Math.floor(Math.random() * 3)];
                    flake.style.left = x + 'px';
                    flake.style.top = y + 'px';
                    flake.style.fontSize = `${.55 + Math.random() * .4}rem`;
                    flake.style.setProperty('--drift', (Math.random() * 30 - 15) + 'px');
                    document.body.appendChild(flake);
                    setTimeout(() => flake.remove(), 1800);
                }

                function spawnCursorLeaf(x, y) {
                    const leaf = document.createElement('span');
                    leaf.className = 'cursor-leaf';
                    const leafColors = ['#c9622b', '#d98a3d', '#a83e28', '#e0a63e', '#8c4a2b'];
                    leaf.style.background = leafColors[Math.floor(Math.random() * leafColors.length)];
                    leaf.style.left = x + 'px';
                    leaf.style.top = y + 'px';
                    leaf.style.setProperty('--drift', (Math.random() * 40 - 20) + 'px');
                    document.body.appendChild(leaf);
                    setTimeout(() => leaf.remove(), 1800);
                }

                function spawnCursorStar(x, y) {
                    const star = document.createElement('span');
                    star.className = 'cursor-star';
                    star.textContent = ['✦', '✧', '⋆'][Math.floor(Math.random() * 3)];
                    star.style.left = x + 'px';
                    star.style.top = y + 'px';
                    star.style.fontSize = `${.6 + Math.random() * .5}rem`;
                    document.body.appendChild(star);
                    setTimeout(() => star.remove(), 1100);
                }

                function spawnCursorFirefly(x, y) {
                    const fly = document.createElement('span');
                    fly.className = 'cursor-firefly';
                    fly.style.left = x + 'px';
                    fly.style.top = y + 'px';
                    fly.style.setProperty('--drift', (Math.random() * 24 - 12) + 'px');
                    document.body.appendChild(fly);
                    setTimeout(() => fly.remove(), 1600);
                }
                document.addEventListener('mousemove', (e) => {
                    if (!passGate.classList.contains('hidden')) return;
                    const now = Date.now();
                    if (now - lastSpawn < SPAWN_INTERVAL) return;
                    const currentSeason = localStorage.getItem(SEASON_KEY) || 'none';
                    const cursorSeasons = ['rain', 'blossom', 'snow', 'autumn', 'night', 'stars', 'fireflies'];
                    if (!cursorSeasons.includes(currentSeason)) return;
                    lastSpawn = now;
                    if (currentSeason === 'rain') { /* the water-ripple rings are now drawn by the canvas system below */ }
                    else if (currentSeason === 'blossom') spawnCursorPetal(e.clientX, e.clientY);
                    else if (currentSeason === 'snow') spawnCursorSnow(e.clientX, e.clientY);
                    else if (currentSeason === 'autumn') spawnCursorLeaf(e.clientX, e.clientY);
                    else if (currentSeason === 'night' || currentSeason === 'stars') spawnCursorStar(e.clientX, e
                        .clientY);
                    else if (currentSeason === 'fireflies') spawnCursorFirefly(e.clientX, e.clientY);
                });
            })();

            const COMPLIMENT_LINES = [
                "Inthandam ga unnave evare nuvvuuuu.",
                "Your smile is my favorite notification.",
                "I fall for you a little more every single day.",
                "You're the best thing I never knew I needed.",
                "Your smile lights up my entire world.",
                "You make hard days feel a lot lighter.",
                "Andame asuya pade la unnav ga....",
                "Every memory in here is better because you're in it.",
                "Shake my banti like you are shaking your phone right now.",
                "Ewwwwww Bangaram.....",
                "You make ordinary days feel like they're worth remembering.",
                "I still get a little excited every time I see your name pop up.",
                "Your terrible jokes are somehow one of my favorite things about you.",
                "You have impeccable taste — in snacks, in music, in me, apparently.",
                "You're the reason I check my phone more than I should.",
                "There's a version of every day that's better just because you're in it.",
                "If I had to pick you again, I'd pick you every single time."
            ];

            (function setupShakeToShuffle() {
                let lastX = null,
                    lastY = null,
                    lastZ = null,
                    lastShakeTime = 0;
                const SHAKE_THRESHOLD = 18;
                const SHAKE_COOLDOWN = 1300;
                if (typeof window.isSecureContext !== 'undefined' && !window.isSecureContext) {
                    console.warn(
                        'Shake to shuffle needs a secure (https://) origin to access motion sensors — it will be inactive on this preview.'
                        );
                }
                const shakeComplimentModal = document.getElementById('shakeComplimentModal');
                const shakeComplimentText = document.getElementById('shakeComplimentText');

                function showShakeCompliment() {
                    shakeComplimentText.textContent = COMPLIMENT_LINES[Math.floor(Math.random() * COMPLIMENT_LINES
                        .length)];
                    shakeComplimentModal.classList.remove('hidden');
                    haptic(15);
                }
                shakeComplimentModal.addEventListener('click', () => shakeComplimentModal.classList.add('hidden'));

                function handleMotion(e) {
                    if (!passGate.classList.contains('hidden')) return;
                    const acc = e.accelerationIncludingGravity || e.acceleration;
                    if (!acc || acc.x === null) return;
                    const { x, y, z } = acc;
                    if (lastX === null) { lastX = x;
                        lastY = y;
                        lastZ = z; return; }
                    const delta = Math.abs(x - lastX) + Math.abs(y - lastY) + Math.abs(z - lastZ);
                    lastX = x;
                    lastY = y;
                    lastZ = z;
                    const now = Date.now();
                    if (delta > SHAKE_THRESHOLD && now - lastShakeTime > SHAKE_COOLDOWN) {
                        lastShakeTime = now;
                        haptic(20);
                        if (window.innerWidth <= 600) showShakeCompliment();
                        else surpriseBtn.click();
                    }
                }
                if (typeof DeviceMotionEvent === 'undefined') return;
                if (typeof DeviceMotionEvent.requestPermission === 'function') {
                    document.addEventListener('click', function requestOnce() {
                        DeviceMotionEvent.requestPermission().then(state => {
                            if (state === 'granted') window.addEventListener('devicemotion', handleMotion);
                        }).catch(() => {});
                        document.removeEventListener('click', requestOnce);
                    }, { once: true });
                } else {
                    window.addEventListener('devicemotion', handleMotion);
                }
            })();

            (function setupLoveEnvelope() {
                const envelopeBtn = document.getElementById('loveEnvelopeBtn');
                const envelopeIcon = document.getElementById('envelopeIcon');
                const envelopeNote = document.getElementById('envelopeNote');
                const envelopeNoteText = document.getElementById('envelopeNoteText');
                const envelopeNoteClose = document.getElementById('envelopeNoteClose');
                let envelopeOpen = false;

                function openEnvelope() {
                    envelopeNoteText.textContent = COMPLIMENT_LINES[Math.floor(Math.random() * COMPLIMENT_LINES
                        .length)];
                    envelopeIcon.textContent = '💖';
                    envelopeNote.classList.remove('hidden');
                    void envelopeNote.offsetWidth;
                    envelopeNote.style.animation = 'none';
                    void envelopeNote.offsetWidth;
                    envelopeNote.style.animation = '';
                    envelopeOpen = true;
                    haptic(10);
                }

                function closeEnvelope() {
                    envelopeNote.classList.add('hidden');
                    envelopeIcon.textContent = '💌';
                    envelopeOpen = false;
                }
                envelopeBtn.addEventListener('click', () => {
                    envelopeBtn.classList.remove('shaking');
                    void envelopeBtn.offsetWidth;
                    envelopeBtn.classList.add('shaking');
                    openEnvelope();
                });
                envelopeNoteClose.addEventListener('click', closeEnvelope);
                document.addEventListener('click', (e) => {
                    if (envelopeOpen && !envelopeNote.contains(e.target) && !envelopeBtn.contains(e.target))
                        closeEnvelope();
                });
            })();

            function fileToImage(file) {
                return new Promise((resolve, reject) => {
                    const img = new Image();
                    const url = URL.createObjectURL(file);
                    img.onload = () => resolve({ img, url });
                    img.onerror = reject;
                    img.src = url;
                });
            }

            const FILTERS = [
                { key: 'original', label: 'As it is', css: 'none' },
                { key: 'vintage', label: 'Vintage tint', css: 'sepia(0.5) contrast(1.05) brightness(0.96) saturate(1.15)',
                    vignette: true },
                { key: 'goldenhour', label: 'Golden Hour', css: 'sepia(0.2) saturate(1.3) contrast(1.08) brightness(1.05) hue-rotate(-6deg)',
                    vignette: true },
                { key: 'bw', label: 'Black & White', css: 'grayscale(1) contrast(1.12)' },
                { key: 'cool', label: 'Cool tone', css: 'saturate(1.05) hue-rotate(-6deg) brightness(1.03) contrast(1.03)' },
                { key: 'bright', label: 'Bright & Airy', css: 'brightness(1.14) saturate(0.88) contrast(0.94)' },
                { key: 'dramatic', label: 'Dramatic', css: 'contrast(1.32) saturate(1.18) brightness(0.9)' },
                { key: 'faded', label: 'Faded', css: 'contrast(0.82) brightness(1.1) saturate(0.7)' }
            ];

            function getFilter(key) { return FILTERS.find(f => f.key === key) || FILTERS[0]; }

            function drawWithFilter(ctx, img, w, h, filterCss, withVignette) {
                ctx.filter = filterCss || 'none';
                ctx.drawImage(img, 0, 0, w, h);
                ctx.filter = 'none';
                if (withVignette) {
                    const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w,
                        h) * 0.7);
                    grad.addColorStop(0, 'rgba(0,0,0,0)');
                    grad.addColorStop(1, 'rgba(60,40,20,0.18)');
                    ctx.fillStyle = grad;
                    ctx.fillRect(0, 0, w, h);
                }
            }

            const MAX_DIMENSION = 1920;
            const JPEG_QUALITY = 0.85;
            const JPEG_QUALITY_HIGH = 0.97;

            async function processPhoto(file, filterKey, keepOriginal) {
                const { img, url } = await fileToImage(file);
                let w = img.naturalWidth,
                    h = img.naturalHeight;
                if (!keepOriginal && Math.max(w, h) > MAX_DIMENSION) { const scale = MAX_DIMENSION / Math.max(w, h);
                    w = Math.round(w * scale);
                    h = Math.round(h * scale); }
                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx = canvas.getContext('2d');
                const filter = getFilter(filterKey);
                drawWithFilter(ctx, img, w, h, filter.css, filter.vignette);
                URL.revokeObjectURL(url);
                const quality = keepOriginal ? JPEG_QUALITY_HIGH : JPEG_QUALITY;
                return new Promise(resolve => canvas.toBlob(b => resolve(b), 'image/jpeg', quality));
            }

            async function makePreview(file, filterKey) {
                const { img, url } = await fileToImage(file);
                const size = 88;
                const canvas = document.createElement('canvas');
                canvas.width = size;
                canvas.height = size;
                const ctx = canvas.getContext('2d');
                const scale = Math.max(size / img.naturalWidth, size / img.naturalHeight);
                const dw = img.naturalWidth * scale,
                    dh = img.naturalHeight * scale;
                ctx.translate((size - dw) / 2, (size - dh) / 2);
                const filter = getFilter(filterKey);
                ctx.filter = filter.css || 'none';
                ctx.drawImage(img, 0, 0, dw, dh);
                ctx.filter = 'none';
                URL.revokeObjectURL(url);
                return canvas.toDataURL('image/jpeg', 0.85);
            }

            let surpriseHintText = '';
            let surpriseCaptionText = '';

            function closeSurpriseTextModal() {
                surpriseHintText = surpriseHintInput.value.trim();
                surpriseCaptionText = surpriseTextInput.value.trim();
                surpriseTextModal.classList.add('hidden');
                styleModal.classList.remove('hidden');
            }
            surpriseTextClose.addEventListener('click', closeSurpriseTextModal);
            surpriseTextDone.addEventListener('click', closeSurpriseTextModal);
            surpriseToggle.addEventListener('change', () => {
                if (surpriseToggle.checked) {
                    scheduleToggle.checked = false;
                    scheduleField.classList.add('hidden');
                    surpriseHintInput.value = surpriseHintText;
                    surpriseTextInput.value = surpriseCaptionText;
                    styleModal.classList.add('hidden');
                    surpriseTextModal.classList.remove('hidden');
                    surpriseHintInput.focus();
                } else {
                    surpriseHintText = '';
                    surpriseCaptionText = '';
                }
            });
            scheduleToggle.addEventListener('change', () => {
                if (scheduleToggle.checked) {
                    surpriseToggle.checked = false;
                    surpriseHintText = '';
                    surpriseCaptionText = '';
                    scheduleField.classList.remove('hidden');
                    if (!scheduleDateInput.value) {
                        const tomorrow = new Date();
                        tomorrow.setDate(tomorrow.getDate() + 1);
                        scheduleDateInput.value = dateKey(tomorrow);
                    }
                    scheduleDateInput.min = dateKey(new Date());
                } else {
                    scheduleField.classList.add('hidden');
                }
            });

            function askPhotoStyle(file) {
                return new Promise(async(resolve) => {
                    stylePreviews.innerHTML = '';
                    const buttons = [];
                    for (const filter of FILTERS) {
                        const btn = document.createElement('button');
                        btn.type = 'button';
                        btn.className = 'style-option';
                        btn.innerHTML = `<img alt="${filter.label} preview"><span>${filter.label}</span>`;
                        stylePreviews.appendChild(btn);
                        buttons.push(btn);
                        makePreview(file, filter.key).then(dataUrl => { btn.querySelector('img').src = dataUrl; })
                            .catch(err => console.error('Could not build style preview:', err));
                    }
                    surpriseToggle.checked = false;
                    scheduleToggle.checked = false;
                    scheduleField.classList.add('hidden');
                    scheduleHintInput.value = '';
                    scheduleCaptionInput.value = '';
                    surpriseHintText = '';
                    surpriseCaptionText = '';
                    styleModal.classList.remove('hidden');

                    function cleanup(choice) {
                        styleModal.classList.add('hidden');
                        buttons.forEach((btn, i) => btn.removeEventListener('click', handlers[i]));
                        styleModalClose.removeEventListener('click', onClose);
                        resolve(choice);
                    }
                    const handlers = FILTERS.map((filter, i) => () => cleanup(filter.key));
                    buttons.forEach((btn, i) => btn.addEventListener('click', handlers[i]));

                    function onClose() { cleanup(null); }
                    styleModalClose.addEventListener('click', onClose);
                });
            }

            const MILESTONES = [10, 50, 100, 250, 500, 1000];

            function checkMilestone(count) {
                if (!MILESTONES.includes(count)) return;
                haptic([30, 50, 30, 50, 30]);
                milestoneTitle.textContent = `🎉 ${count} memories pinned!`;
                milestoneText.textContent = 'a little universe, growing one moment at a time';
                milestoneBanner.classList.remove('hidden');
                for (let i = 0; i < 3; i++) setTimeout(() => burstHearts(milestoneBanner), i * 200);
            }
            milestoneClose.addEventListener('click', () => milestoneBanner.classList.add('hidden'));

            fileInput.addEventListener('change', async(e) => {
                const files = Array.from(e.target.files || []);
                if (!files.length || !supabase) return;
                const choice = await askPhotoStyle(files[0]);
                if (choice === null) { fileInput.value = ''; return; }
                const keepOriginal = qualityToggle.checked;
                const isSurprise = surpriseToggle.checked;
                const unlockDate = scheduleToggle.checked && scheduleDateInput.value ? scheduleDateInput.value :
                    null;
                const originalBtnLabel = heroAddBtn.textContent;
                const multi = files.length > 1;
                let uploaded = 0;
                for (const file of files) {
                    if (multi) heroAddBtn.textContent = `Uploading ${uploaded + 1} of ${files.length}...`;
                    try {
                        let uploadFile;
                        if (keepOriginal && choice === 'original') {
                            uploadFile = file;
                        } else {
                            const blob = await processPhoto(file, choice, keepOriginal);
                            const baseName = (file.name || 'photo').replace(/\.[^.]+$/, '');
                            uploadFile = new File([blob], baseName + '.jpg', { type: 'image/jpeg' });
                        }
                        const isScheduled = !!unlockDate;
                        const captionForUpload = isSurprise ? surpriseCaptionText : (isScheduled ?
                            scheduleCaptionInput.value.trim() : '');
                        const hintForUpload = isSurprise ? surpriseHintText : (isScheduled ? scheduleHintInput.value
                            .trim() : '');
                        const record = await uploadAndSave(uploadFile, isSurprise, captionForUpload, hintForUpload,
                            unlockDate);
                        photos.push(record);
                        render();
                        burstHearts(heroAddBtn);
                        haptic(15);
                        playPinChime();
                        checkMilestone(photos.length);
                        uploaded++;
                    } catch (err) {
                        console.error('Could not save this memory:', err);
                        showToast('Could not upload that photo — check your connection.', { type: 'error' });
                    }
                }
                heroAddBtn.textContent = originalBtnLabel;
                fileInput.value = '';
            });

            function formatToday() {
                const d = new Date();
                return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
            }

            /* ═══════════════════════════════════════════════════════
               PHOTOBOOTH — now its own page (photobooth.html), like
               Pictionary and the Castle. What stays here is only the
               glue: the menu button, the site-wide Duo Snap invite
               banner (an invite can land anywhere on the site), the
               push deep-link, and the one-time encryption migration. */
            (function initPhotoboothLink() {
              try {
                const $pb = (id) => document.getElementById(id);
                const PB_TABLE = 'photobooth_captures';
                const PB_BUCKET = 'photobooth';
                const DUEL_TABLE = 'photobooth_duel_requests';
                const DUEL_TIMEOUT_MS = 90000;
                const go = (q) => { window.location.href = 'photobooth.html' + (q || ''); };
                window.openPhotobooth = () => go('');
                $pb('photoboothOpenBtn')?.addEventListener('click', () => go(''));

                let bannerRow = null, bannerT = null, incoming = null;
                function showBanner(row) {
                    bannerRow = row; clearTimeout(bannerT);
                    const b = $pb('duoSnapInviteBanner'); if (!b) return;
                    $pb('dsibTitle').textContent = `${otherLetter()} wants to Duo Snap 💞`;
                    $pb('dsibSub').textContent = 'Tap ✓ to open the photobooth together';
                    b.classList.add('show');
                    try { haptic(15); } catch (e) {}
                    const left = Math.max(5000, DUEL_TIMEOUT_MS - (Date.now() - new Date(row.created_at).getTime()));
                    bannerT = setTimeout(hideBanner, left);
                }
                function hideBanner() { clearTimeout(bannerT); bannerRow = null; $pb('duoSnapInviteBanner')?.classList.remove('show'); }
                function wireBanner() {
                $pb('dsibAcceptBtn')?.addEventListener('click', () => {
                    const row = bannerRow; hideBanner(); if (!row) return;
                    go('?duo=' + encodeURIComponent(row.round_id) + '&go=1');
                });
                $pb('dsibDeclineBtn')?.addEventListener('click', async () => {
                    const row = bannerRow; hideBanner(); if (!row || !supabase) return;
                    try {
                        await supabase.from(DUEL_TABLE).update({ status: 'declined', responded_at: new Date().toISOString() })
                            .eq('round_id', row.round_id).eq('status', 'pending');
                    } catch (err) { console.error('Could not decline Duo Snap invite:', err); }
                });
                }
                function listen() {
                    if (!supabase || incoming) return;
                    incoming = supabase.channel('duo-snap-incoming')
                        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: DUEL_TABLE }, ({ new: row }) => {
                            if (row && row.status === 'pending' && Number(row.initiator) === otherAuthorNum()) showBanner(row);
                        }).subscribe();
                }
                async function checkPending() {
                    if (!supabase) return;
                    try {
                        const { data } = await supabase.from(DUEL_TABLE).select('*')
                            .eq('initiator', otherAuthorNum()).eq('status', 'pending')
                            .order('created_at', { ascending: false }).limit(1).maybeSingle();
                        if (data && (Date.now() - new Date(data.created_at).getTime()) < DUEL_TIMEOUT_MS) showBanner(data);
                    } catch (err) { console.error('Could not check for pending Duo Snap invites:', err); }
                }
                // Push notification tapped → the photobooth page shows the invite itself.
                window.handlePhotoboothDuelDeepLink = (roundId) => go(roundId ? '?duo=' + encodeURIComponent(roundId) : '');

                async function migratePhotoboothToEncrypted(onProgress) {
                    if (!supabase) return;
                    const { data: rows, error } = await supabase.from(PB_TABLE).select('*');
                    if (error) { console.error('Could not load photobooth captures to encrypt', error); return; }
                    const list = rows || [];
                    for (let i = 0; i < list.length; i++) {
                        const row = list[i];
                        if (onProgress) onProgress(i + 1, list.length);
                        try {
                            if (row.image_path) {
                                const { data: urlData } = supabase.storage.from(PB_BUCKET).getPublicUrl(row.image_path);
                                const res = await fetch(urlData.publicUrl);
                                const plainBytes = new Uint8Array(await res.arrayBuffer());
                                const encBytes = await window.vaultEncryptBytes(plainBytes);
                                await supabase.storage.from(PB_BUCKET).update(row.image_path, new Blob([encBytes], {
                                    type: 'application/octet-stream' }), { contentType: 'application/octet-stream' });
                            }
                            if (row.caption) {
                                await supabase.from(PB_TABLE).update({ caption: await window.vaultEncryptText(
                                    row.caption) }).eq('id', row.id);
                            }
                        } catch (err) { console.error('Could not encrypt photobooth capture', row.id, err); }
                    }
                }
                window.migratePhotoboothToEncrypted = migratePhotoboothToEncrypted;

                const boot = () => { wireBanner(); listen(); checkPending(); };
                if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
              } catch (err) {
                  console.error('Photobooth link failed to initialize (core site unaffected):', err);
              }
            })();

            function randomTilt() { const deg = (Math.random() * 8 - 4).toFixed(1); return deg + 'deg'; }

            let hasRenderedOnce = false;

            function render() {
                const savedScrollY = window.scrollY;
                loadingState.style.display = 'none';
                garlandEl.innerHTML = '';
                const animate = !hasRenderedOnce;
                let items = showFavoritesOnly ? photos.filter(p => p.favorite) : photos.slice();
                if (searchQuery.trim()) {
                    const q = searchQuery.trim().toLowerCase();
                    items = items.filter(p => `${p.caption||''} ${p.reply||''}`.toLowerCase().includes(q));
                }
                if (sortMode === 'newest') items = items.slice().reverse();
                else if (sortMode === 'shuffle') {
                    items = items.slice();
                    for (let i = items.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1));
                        [items[i], items[j]] = [items[j], items[i]]; }
                }
                const isFiltered = showFavoritesOnly || !!searchQuery.trim();
                currentList = items;
                countNote.textContent = photos.length ? `${photos.length} memor${photos.length === 1 ? 'y' : 'ies'} pinned so far` :
                    '';
                if (isFiltered && items.length === 0) {
                    emptyNote.textContent = showFavoritesOnly ?
                        'no favorites yet — tap the heart on a photo to save it here' :
                        'no memories match that search';
                    emptyNote.style.display = 'block';
                } else if (!isFiltered && photos.length === 0) {
                    emptyNote.textContent =
                        'no memories pinned yet — tap the polaroid below to add your first one';
                    emptyNote.style.display = 'block';
                } else { emptyNote.style.display = 'none'; }
                const perRow = window.innerWidth <= 480 ? 2 : 4;
                const rowsNeeded = Math.max(1, Math.ceil((items.length + (isFiltered ? 0 : 1)) / perRow));
                let cursor = 0;
                for (let r = 0; r < rowsNeeded; r++) {
                    const row = document.createElement('div');
                    row.className = 'row';
                    const twine = document.createElement('div');
                    twine.className = 'row-twine';
                    row.appendChild(twine);
                    const rowItems = document.createElement('div');
                    rowItems.className = 'row-items';
                    row.appendChild(rowItems);
                    for (let c = 0; c < perRow && cursor < items.length; c++, cursor++) {
                        rowItems.appendChild(buildPolaroid(items[cursor], cursor, animate));
                    }
                    if (r === rowsNeeded - 1 && !isFiltered) rowItems.appendChild(buildAddTile(animate));
                    garlandEl.appendChild(row);
                }
                hasRenderedOnce = true;
                if (savedScrollY > 0) requestAnimationFrame(() => window.scrollTo(0, savedScrollY));
            }

            function buildAddTile(animate) {
                const wrap = document.createElement('div');
                wrap.className = 'polaroid-wrap';
                wrap.style.setProperty('--tilt', randomTilt());
                wrap.innerHTML =
                    `<div class="pin"></div><div class="polaroid" tabindex="0" role="button" aria-label="Pin a new memory"><div class="face front"><div class="add-tile">+</div></div></div>`;
                if (animate) { wrap.classList.add('card-enter');
                    wrap.querySelector('.pin').classList.add('pin-enter'); }
                const trigger = () => {
                    if (!supabase) { setupBanner.classList.add('show');
                        setupBanner.scrollIntoView({ behavior: 'smooth', block: 'center' }); return; }
                    fileInput.click();
                };
                wrap.querySelector('.polaroid').addEventListener('click', trigger);
                wrap.querySelector('.polaroid').addEventListener('keydown', (e) => {
                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault();
                        trigger(); }
                });
                return wrap;
            }

            function buildPolaroid(photo, index, animate) {
                const wrap = document.createElement('div');
                wrap.className = 'polaroid-wrap';
                wrap.dataset.id = photo.id;
                wrap.style.setProperty('--tilt', randomTilt());
                const isScheduleLocked = isPhotoLocked(photo);
                const isScratchHidden = photo.surprise && !photo.revealed;
                const contentHidden = isScratchHidden || isScheduleLocked;
                wrap.innerHTML = `
              <div class="pin"></div>
              <div class="polaroid" tabindex="0" role="button" aria-label="${isScheduleLocked ? 'Scheduled to unlock later' : isScratchHidden ? 'Scratch to reveal the surprise' : 'Flip photo to see the note'}">
                <div class="face front">
                  <button class="fav-heart" type="button" aria-label="Toggle favorite">${photo.favorite ? '♥' : '♡'}</button>
                  <div class="photo-frame">
                    <img src="${escapeHtml(photo.src)}" alt="A memory" loading="lazy" decoding="async">
                    ${contentHidden ? '' : `<button class="expand-btn" type="button" aria-label="View full size"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3H3v6M15 3h6v6M9 21H3v-6M15 21h6v-6"/></svg></button>`}
                    ${photo.mood ? `<span class="mood-badge">${escapeHtml(photo.mood)}</span>` : ''}
                    ${isScratchHidden ? `<canvas class="scratch-layer" aria-label="Scratch to reveal the surprise"></canvas><div class="scratch-hint"><span class="scratch-hint-emoji">🎁</span><span>${escapeHtml(photo.hintText || 'scratch to reveal')}</span></div>` : ''}
                    ${isScheduleLocked ? `<div class="locked-layer"><button type="button" class="locked-remove-btn" aria-label="Remove this scheduled memory">✕</button><span class="locked-icon">🔒</span><span class="locked-text">unlocks ${formatUnlockLabel(photo.unlockDate)}</span>${photo.hintText ? `<span class="locked-hint">${escapeHtml(photo.hintText)}</span>` : ''}</div>` : ''}
                  </div>
                  <div class="cap-preview-row">
                    ${photo.voiceUrl && !contentHidden ? `<button type="button" class="caption-voice-play caption-voice-c" aria-label="Play voice caption" data-src="${escapeHtml(photo.voiceUrl)}" data-path="${escapeHtml(photo.voicePath || '')}"><span class="voice-tag">C</span>${CAPTION_PLAY_ICON}</button>` : ''}
                    <div class="cap-preview">${contentHidden ? (isScheduleLocked ? 'something is waiting for its day... 🔒' : 'a surprise is waiting... 🎁') : escapeHtml(photo.caption)}</div>
                    ${photo.replyAudioUrl && !contentHidden ? `<button type="button" class="caption-voice-play caption-voice-r" aria-label="Play voice reply" data-src="${escapeHtml(photo.replyAudioUrl)}" data-path="${escapeHtml(photo.replyAudioPath || '')}"><span class="voice-tag">R</span>${CAPTION_PLAY_ICON}</button>` : ''}
                  </div>
                </div>
                <div class="face back">
                  <div class="back-panels">
                    <div class="back-panels-track">
                      <div class="back-panel back-panel-main">
                        <textarea maxlength="120" placeholder="Add a caption..." aria-label="Write a note for this memory">${escapeHtml(photo.caption)}</textarea>
                        <button class="flip-back-btn" type="button" aria-label="Flip back to photo">‹ back to photo</button>
                        <div class="mood-picker">
                          ${MOODS.map(m => `<button type="button" data-mood="${m}" class="${photo.mood === m ? 'active' : ''}" aria-label="Tag mood ${m}">${m}</button>`).join('')}
                          ${customEmojiPickerHtml(photo.mood, MOODS)}
                        </div>
                        <div class="back-footer">
                          <span>${photo.date}</span>
                          <div style="display:flex; gap:6px;">
                            <button class="card-download" type="button">⬇ save</button>
                            <button class="unpin" type="button">unpin</button>
                          </div>
                        </div>
                        <button type="button" class="tab-arrow-btn tab-arrow-next" aria-label="View replies">${RIGHT_ARROW_SVG}</button>
                      </div>
                      <div class="back-panel back-panel-reply">
                        <button type="button" class="tab-arrow-btn tab-arrow-prev" aria-label="Back">${LEFT_ARROW_SVG}</button>
                        <textarea class="photo-reply-input" maxlength="200" placeholder="Write a reply..." aria-label="Write a reply to this memory">${escapeHtml(photo.reply || '')}</textarea>
                        <div class="dual-mic-row">
                          <div class="dual-mic-item">
                            <button type="button" class="mini-mic-btn caption-mic-variant photo-caption-mic" aria-label="Record a voice caption"></button>
                            <span class="dual-mic-label">caption</span>
                          </div>
                          <div class="dual-mic-item">
                            <button type="button" class="mini-mic-btn photo-reply-mic" aria-label="Record a voice reply"></button>
                            <span class="dual-mic-label">reply</span>
                          </div>
                        </div>
                        <div class="voice-attachment photo-caption-voice-attach${photo.voiceUrl ? '' : ' hidden'}"></div>
                        <div class="voice-attachment photo-reply-voice-attach${photo.replyAudioUrl ? '' : ' hidden'}"></div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            `;
                if (animate) {
                    wrap.classList.add('card-enter');
                    wrap.querySelector('.pin').classList.add('pin-enter');
                    const delay = Math.min(index * 0.05, 0.5) + 's';
                    wrap.style.animationDelay = delay;
                    wrap.querySelector('.pin').style.animationDelay = delay;
                }
                const card = wrap.querySelector('.polaroid');
                const backPanels = wrap.querySelector('.back-panels');
                const replyTabBtn = wrap.querySelector('.tab-arrow-next');
                const backTabBtn = wrap.querySelector('.tab-arrow-prev');
                const textarea = wrap.querySelector('.back-panel-main > textarea');
                const captionMicBtn = wrap.querySelector('.photo-caption-mic');
                const captionVoiceBox = wrap.querySelector('.photo-caption-voice-attach');
                const replyInput = wrap.querySelector('.photo-reply-input');
                const replyMicBtn = wrap.querySelector('.photo-reply-mic');
                const replyVoiceBox = wrap.querySelector('.photo-reply-voice-attach');
                const unpinBtn = wrap.querySelector('.unpin');
                const favBtn = wrap.querySelector('.fav-heart');
                const expandBtn = wrap.querySelector('.expand-btn');
                const downloadBtn = wrap.querySelector('.card-download');
                const flipBackBtn = wrap.querySelector('.flip-back-btn');
                const moodBtns = wrap.querySelectorAll('.mood-picker button');
                const initialMoodBadge = wrap.querySelector('.mood-badge');
                if (initialMoodBadge) {
                    wireReactionVoiceSticker(initialMoodBadge, {
                        getUrl: () => photo.moodAudioUrl,
                        getPath: () => photo.moodAudioPath,
                        onSaved: (voice) => savePhotoMoodAudio(photo, voice)
                    });
                }
                const photoImg = wrap.querySelector('.photo-frame img');
                const photoFrame = wrap.querySelector('.photo-frame');
                if (photoImg) {
                    const markLoaded = () => {
                        photoImg.classList.add('loaded');
                        if (photoFrame) photoFrame.classList.add('loaded');
                        if (photo.surprise && !photo.revealed) requestAnimationFrame(() => requestAnimationFrame(
                            () => initScratchCard(wrap, photo)));
                    };
                    if (photoImg.complete) markLoaded();
                    else photoImg.addEventListener('load', markLoaded);
                }

                wireCaptionPlayButton(wrap.querySelector('.caption-voice-c'));
                wireCaptionPlayButton(wrap.querySelector('.caption-voice-r'));

                wireTapButton(replyTabBtn, () => backPanels.classList.add('showing-reply'));
                wireTapButton(backTabBtn, () => backPanels.classList.remove('showing-reply'));

                function renderPhotoCaptionVoice(voice) {
                    renderVoiceAttachment(captionVoiceBox, voice, (v) => {
                        removeVoiceWithUndo(captionVoiceBox, v, {
                            label: 'Voice note removed.',
                            onConfirmRemove: () => savePhotoCaptionVoice(photo, null),
                            onRestore: () => { photo.voiceUrl = v.url;
                                photo.voicePath = v.path;
                                renderPhotoCaptionVoice(v);
                                ensureCaptionPlayButton(wrap, v.url, v.path); }
                        });
                        ensureCaptionPlayButton(wrap, null, null);
                    });
                }
                renderPhotoCaptionVoice(photo.voiceUrl ? { url: photo.voiceUrl, path: photo.voicePath } : null);
                createMiniVoiceRecorder({
                    button: captionMicBtn,
                    onSaved: async({ url, path }) => {
                        await savePhotoCaptionVoice(photo, { url, path });
                        ensureCaptionPlayButton(wrap, url, path);
                        renderPhotoCaptionVoice({ url, path });
                        showToast('Voice note saved for this memory!');
                        haptic(12);
                    }
                });
                function renderPhotoReplyVoice(voice) {
                    renderVoiceAttachment(replyVoiceBox, voice, (v) => {
                        removeVoiceWithUndo(replyVoiceBox, v, {
                            label: 'Voice reply removed.',
                            onConfirmRemove: () => savePhotoReplyVoice(photo, null),
                            onRestore: () => { photo.replyAudioUrl = v.url;
                                photo.replyAudioPath = v.path;
                                renderPhotoReplyVoice(v);
                                ensureReplyPlayButton(wrap, v.url, v.path); }
                        });
                        ensureReplyPlayButton(wrap, null, null);
                    });
                }
                renderPhotoReplyVoice(photo.replyAudioUrl ? { url: photo.replyAudioUrl, path: photo.replyAudioPath } :
                    null);
                createMiniVoiceRecorder({
                    button: replyMicBtn,
                    onSaved: async({ url, path }) => {
                        await savePhotoReplyVoice(photo, { url, path });
                        ensureReplyPlayButton(wrap, url, path);
                        renderPhotoReplyVoice({ url, path });
                        showToast('Voice reply saved!');
                        haptic(12);
                    }
                });
                let replyTimer = null;
                replyInput.addEventListener('click', (e) => e.stopPropagation());
                replyInput.addEventListener('input', () => {
                    photo.reply = replyInput.value;
                    clearTimeout(replyTimer);
                    replyTimer = setTimeout(() => savePhotoReply(photo), 400);
                });

                function flip(e) {
                    if ((photo.surprise && !photo.revealed) || isPhotoLocked(photo)) return;
                    if ([textarea, replyInput, captionMicBtn, replyMicBtn, unpinBtn, favBtn, expandBtn, downloadBtn,
                            flipBackBtn, replyTabBtn, backTabBtn
                        ].includes(e.target)) return;
                    if (e.target.closest && e.target.closest('.mood-picker')) return;
                    if (e.target.closest && e.target.closest('.mood-badge')) return;
                    if (e.target.closest && e.target.closest('.voice-attachment')) return;
                    if (e.target.closest && e.target.closest('.dual-mic-row')) return;
                    card.classList.toggle('flipped');
                    if (!card.classList.contains('flipped')) backPanels.classList.remove('showing-reply');
                }
                card.addEventListener('click', flip);
                card.addEventListener('keydown', (e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && e.target === card) {
                        if ((photo.surprise && !photo.revealed) || isPhotoLocked(photo)) return;
                        e.preventDefault();
                        card.classList.toggle('flipped');
                        if (!card.classList.contains('flipped')) backPanels.classList.remove('showing-reply');
                    }
                });
                wireTapButton(flipBackBtn, () => card.classList.remove('flipped'));
                textarea.addEventListener('click', (e) => e.stopPropagation());
                let saveTimer = null;
                textarea.addEventListener('input', () => {
                    photo.caption = textarea.value || 'a moment worth keeping ✨';
                    const preview = wrap.querySelector('.cap-preview');
                    preview.textContent = photo.caption;
                    clearTimeout(saveTimer);
                    saveTimer = setTimeout(() => saveCaption(photo), 400);
                });
                const captionVoiceEl = wrap.querySelector('.photo-caption-voice audio');
                if (captionVoiceEl) {
                    captionVoiceEl.addEventListener('click', (e) => e.stopPropagation());
                    captionVoiceEl.addEventListener('play', () => {
                        document.querySelectorAll('.photo-caption-voice audio').forEach(a => { if (a !==
                                captionVoiceEl) a.pause(); });
                    });
                }
                downloadBtn.addEventListener('click', async(e) => {
                    e.stopPropagation();
                    downloadBtn.textContent = '...';
                    try { await downloadMemoryCard(photo); } catch (err) {
                        console.error('Could not create downloadable card:', err);
                        showToast('Could not create that download.', { type: 'error' });
                    }
                    downloadBtn.textContent = '⬇ save';
                });
                unpinBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const idx = photos.findIndex(p => p.id === photo.id);
                    if (idx === -1) return;
                    photos.splice(idx, 1);
                    render();
                    const UNDO_WINDOW = 5000;
                    let undone = false;
                    const timer = setTimeout(async() => {
                        if (undone) return;
                        await removePhoto(photo);
                    }, UNDO_WINDOW);
                    showToast('Memory removed.', {
                        actionLabel: 'Undo',
                        duration: UNDO_WINDOW,
                        onAction: () => {
                            undone = true;
                            clearTimeout(timer);
                            photos.splice(idx, 0, photo);
                            render();
                        }
                    });
                });
                const lockedRemoveBtn = wrap.querySelector('.locked-remove-btn');
                if (lockedRemoveBtn) lockedRemoveBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const idx = photos.findIndex(p => p.id === photo.id);
                    if (idx === -1) return;
                    photos.splice(idx, 1);
                    render();
                    const UNDO_WINDOW = 5000;
                    let undone = false;
                    const timer = setTimeout(async() => {
                        if (undone) return;
                        await removePhoto(photo);
                    }, UNDO_WINDOW);
                    showToast('Scheduled memory removed.', {
                        actionLabel: 'Undo',
                        duration: UNDO_WINDOW,
                        onAction: () => {
                            undone = true;
                            clearTimeout(timer);
                            photos.splice(idx, 0, photo);
                            render();
                        }
                    });
                });
                favBtn.addEventListener('click', async(e) => {
                    e.stopPropagation();
                    if (!photo.favorite) {
                        const rect = favBtn.getBoundingClientRect();
                        heartBloom(rect.left + rect.width / 2, rect.top + rect.height / 2);
                        haptic(10);
                    }
                    photo.favorite = !photo.favorite;
                    favBtn.textContent = photo.favorite ? '♥' : '♡';
                    favBtn.classList.toggle('active', photo.favorite);
                    await saveFavorite(photo);
                    if (showFavoritesOnly) render();
                });
                async function applyPhotoMood(m) {
                    photo.mood = (photo.mood === m) ? null : m;
                    moodBtns.forEach(b => b.classList.toggle('active', b.dataset.mood === photo.mood));
                    refreshCustomEmojiVisual(wrap.querySelector('.mood-picker'), MOODS, photo.mood);
                    const frame = wrap.querySelector('.photo-frame');
                    let badge = frame.querySelector('.mood-badge');
                    if (photo.mood) {
                        if (!badge) { badge = document.createElement('span');
                            badge.className = 'mood-badge';
                            frame.appendChild(badge); }
                        badge.textContent = photo.mood;
                        wireReactionVoiceSticker(badge, {
                            getUrl: () => photo.moodAudioUrl,
                            getPath: () => photo.moodAudioPath,
                            onSaved: (voice) => savePhotoMoodAudio(photo, voice)
                        });
                    } else if (badge) {
                        badge.remove();
                        if (photo.moodAudioUrl || photo.moodAudioPath) await savePhotoMoodAudio(photo, null);
                    }
                    haptic(8);
                    await savePhotoMood(photo);
                }
                moodBtns.forEach(btn => {
                    btn.addEventListener('click', async(e) => {
                        e.stopPropagation();
                        await applyPhotoMood(btn.dataset.mood);
                    });
                });
                const photoCustomEmojiInput = wrap.querySelector('.mood-picker .reaction-plus-input');
                const photoCustomEmojiBtn = wrap.querySelector('.mood-picker .reaction-plus-btn');
                if (photoCustomEmojiInput) {
                    photoCustomEmojiInput.addEventListener('click', e => e.stopPropagation());
                    photoCustomEmojiInput.addEventListener('input', async() => {
                        const val = photoCustomEmojiInput.value.trim();
                        photoCustomEmojiInput.value = '';
                        photoCustomEmojiInput.blur();
                        if (val) await applyPhotoMood(val);
                    });
                }
                if (photoCustomEmojiBtn) {
                    photoCustomEmojiBtn.addEventListener('click', async(e) => {
                        e.stopPropagation();
                        if (photo.mood) await applyPhotoMood(photo.mood);
                    });
                }
                if (expandBtn) {
                    wireTapButton(expandBtn, () => {
                        openLightboxMorph(card.querySelector('img'), index);
                    });
                }
                wireNewItemCloud(card, photo, {
                    seenField: `seen_by_${myFieldSuffix()}`,
                    mode: 'visibility',
                    onMarkSeen: () => {
                        const col = `seen_by_${myFieldSuffix()}`;
                        photo[col] = true;
                        if (supabase) supabase.from(TABLE).update({ [col]: true }).eq('id', photo.id).then(() => {});
                        markScopeSeen('memories');
                    }
                });
                return wrap;
            }

            function escapeHtml(str) {
                const div = document.createElement('div');
                div.textContent = str;
                return div.innerHTML;
            }

            function openLightbox(index, kind = 'photo') {
                lightboxIndex = index;
                lightbox.classList.toggle('doodle-lightbox', kind === 'doodle');
                showLightboxPhoto();
                lightbox.classList.remove('hidden');
                document.addEventListener('keydown', handleLightboxKeys);
                if (kind === 'photo') markScopeSeen('memories');
            }

            /* Desktop-only "morph" open: the tapped memory card's photo
               visually grows into the lightbox instead of the lightbox
               just fading in over it, using the native View Transitions
               API. Only runs in browsers that support it (Chrome/Edge
               at the time of writing) and only with a mouse — it's a
               no-op fallback to the plain openLightbox() everywhere
               else, so nothing about opening a memory changes for
               anyone who doesn't get the fancier version. Wrapped in
               try/catch since a failure here should never be able to
               prevent the photo from actually opening. */
            function openLightboxMorph(cardImg, index) {
                const canMorph = document.startViewTransition && cardImg &&
                    window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
                    !(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
                if (!canMorph) { openLightbox(index); return; }
                try {
                    cardImg.style.viewTransitionName = 'lightbox-morph';
                    const vt = document.startViewTransition(() => {
                        openLightbox(index);
                        lightboxImg.style.viewTransitionName = 'lightbox-morph';
                    });
                    vt.finished.finally(() => {
                        cardImg.style.viewTransitionName = '';
                        // Cleared once the lightbox is closed (see the
                        // close handler below) rather than here, so it
                        // stays assigned to lightboxImg for as long as
                        // it's actually the element on screen.
                    });
                } catch (err) {
                    console.error('Lightbox morph failed, opening normally:', err);
                    cardImg.style.viewTransitionName = '';
                    openLightbox(index);
                }
            }

            function closeLightbox() {
                const doClose = () => {
                    lightbox.classList.add('hidden');
                    lightbox.classList.remove('doodle-lightbox');
                    document.removeEventListener('keydown', handleLightboxKeys);
                    lightboxImg.style.viewTransitionName = '';
                };
                if (document.startViewTransition &&
                    window.matchMedia('(hover: hover) and (pointer: fine)').matches &&
                    !(window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
                    try { document.startViewTransition(doClose); }
                    catch (err) { console.error('Lightbox close transition failed:', err); doClose(); }
                } else {
                    doClose();
                }
            }

            function showLightboxPhoto() {
                if (!currentList.length) return;
                lightboxIndex = (lightboxIndex + currentList.length) % currentList.length;
                const p = currentList[lightboxIndex];
                lightboxImg.classList.remove('loaded');
                lightboxImg.onload = () => lightboxImg.classList.add('loaded');
                lightboxImg.src = p.src;
                lightboxImg.alt = 'A memory';
                lightboxCaption.textContent = p.caption;
            }

            function handleLightboxKeys(e) {
                if (e.key === 'Escape') closeLightbox();
                if (e.key === 'ArrowLeft') { lightboxIndex--;
                    showLightboxPhoto(); }
                if (e.key === 'ArrowRight') { lightboxIndex++;
                    showLightboxPhoto(); }
            }
            lightboxClose.addEventListener('click', closeLightbox);
            lightbox.addEventListener('click', (e) => { if (e.target === lightbox) closeLightbox(); });
            lightboxPrev.addEventListener('click', () => { lightboxIndex--;
                showLightboxPhoto(); });
            lightboxNext.addEventListener('click', () => { lightboxIndex++;
                showLightboxPhoto(); });

            function buildAmbientHearts() {
                const el = document.getElementById('ambient');
                const symbols = ['♥', '✿', '♡'];
                for (let i = 0; i < 8; i++) {
                    const s = document.createElement('span');
                    s.textContent = symbols[i % symbols.length];
                    s.style.left = (Math.random() * 100) + 'vw';
                    s.style.animationDuration = (14 + Math.random() * 10) + 's';
                    s.style.animationDelay = (Math.random() * 12) + 's';
                    s.style.fontSize = (0.8 + Math.random() * 1.2) + 'rem';
                    el.appendChild(s);
                }
            }

            /* ─── Device identity (who's using this device) ─── */
            const IDENTITY_KEY = 'ourLittleUniverseIdentity';
            const AUTHOR_KEYS_12 = ['ourLittleUniverseMemoryAuthor', 'ourLittleUniverseTttAuthor',
                'ourLittleUniverseC4Author', 'ourLittleUniverseDbAuthor', 'ourLittleUniverseOddColorAuthor',
                'ourLittleUniverseChAuthor', 'ourLittleUniverseSimonAuthor', 'ourLittleUniverseBucketAuthor',
                'ourLittleUniverseCapsuleAuthor', 'ourLittleUniverseDoodleAuthor',
                'ourLittleUniverseFeelingAuthor', 'ourLittleUniverseMoodAuthor', 'ourLittleUniverseNoteAuthor'
            ];
            const identityModal = document.getElementById('identityModal'),
                identityModalClose = document.getElementById('identityModalClose'),
                presenceSwitchBtn = document.getElementById('presenceSwitchBtn');

            function getIdentity() { return localStorage.getItem(IDENTITY_KEY); }

            /* ─── Cloud notifications ───
               "J added a love note" style clouds on the nav buttons, plus
               a small "NEW" cloud tag on the individual item once you get
               there. Both are per-viewer: J's cloud clears only for J,
               M's only for M. Nothing before NOTIF_LAUNCH_AT ever shows a
               cloud, so existing content doesn't suddenly light up.

               A cloud stays up for the whole time you're inside that
               section (see enterScope/leaveScope) and only actually gets
               marked seen — persisted to the DB — once you leave. Tapping
               a cloud directly just dissipates it for THIS visit so you
               can see what's behind it; since that's not persisted, a
               reload brings it right back if you never actually went in
               and looked. */
            const NOTIF_LAUNCH_AT = '2026-08-15T00:00:00Z';
            const NOTIF_STATE_TABLE = 'notif_state';
            let notifState = {};
            let currentOpenScope = null;
            const dismissedThisSession = new Set();

            function myAuthorNum() { return Number(getIdentity()) === 2 ? 2 : 1; }
            function otherAuthorNum() { return myAuthorNum() === 2 ? 1 : 2; }
            function myLetter() { return myAuthorNum() === 2 ? 'M' : 'J'; }
            function otherLetter() { return myLetter() === 'J' ? 'M' : 'J'; }
            function myFieldSuffix() { return myLetter().toLowerCase(); }
            function otherFieldSuffix() { return otherLetter().toLowerCase(); }

            async function loadNotifState() {
                if (!supabase || !getIdentity()) return;
                try {
                    const { data, error } = await supabase.from(NOTIF_STATE_TABLE).select('*').eq('viewer',
                        myAuthorNum());
                    if (error) throw error;
                    notifState = {};
                    (data || []).forEach(r => { notifState[r.scope] = r.last_seen_at; });
                } catch (e) { console.error('Could not load notif state:', e); }
            }

            function lastSeenFor(scope) {
                const stored = notifState[scope];
                return (stored && stored > NOTIF_LAUNCH_AT) ? stored : NOTIF_LAUNCH_AT;
            }

            /* Call when a section is opened — just remembers it's the
               active one. Does NOT mark it seen or hide its cloud, so the
               cloud stays visible the whole time you're browsing inside. */
            function enterScope(scope) {
                currentOpenScope = scope;
                setMyActivity(SCOPE_ACTIVITY_LABELS[scope] || '');
            }

            /* Call when leaving/closing a section (or switching to a
               different one). Clears any still-showing NEW tags for that
               section (you were in there, that counts as seen) and marks
               the section itself seen now. */
            function leaveScope() {
                if (currentOpenScope) { clearAllForScope(currentOpenScope);
                    markScopeSeen(currentOpenScope);
                    currentOpenScope = null;
                    setMyActivity(''); }
            }

            async function markScopeSeen(scope) {
                if (!supabase || !getIdentity()) return;
                const now = new Date().toISOString();
                notifState[scope] = now;
                hideNavCloud(scope);
                dismissedThisSession.delete(scope);
                try {
                    await supabase.from(NOTIF_STATE_TABLE).upsert({ viewer: myAuthorNum(), scope, last_seen_at: now },
                        { onConflict: 'viewer,scope' });
                } catch (e) { console.error('Could not save notif state:', e); }
                refreshNavClouds();
            }

            const NOTIF_CLOUD_IDS = { notes: 'notesNotifCloud', doodles: 'doodlesNotifCloud', mood:
                'moodsNotifCloud', bucket: 'bucketNotifCloud', capsules: 'capsulesNotifCloud', fight:
                'fightNotifCloud', little_things: 'littleThingsNotifCloud', memories: 'memoriesNotifCloud' };

            function setCloudMessage(cloudEl, who, verb) {
                const nameEl = cloudEl.querySelector('.notif-name');
                nameEl.textContent = who;
                nameEl.className = 'notif-name ' + (who === 'J' ? 'who-j' : 'who-m');
                const body = cloudEl.querySelector('.cloud-body');
                body.querySelector('.notif-text')?.remove();
                const textSpan = document.createElement('span');
                textSpan.className = 'notif-text';
                textSpan.textContent = ' ' + verb;
                body.appendChild(textSpan);
            }

            function showNavCloud(scope, who, verb) {
                if (dismissedThisSession.has(scope)) return;
                const el = document.getElementById(NOTIF_CLOUD_IDS[scope]);
                if (!el) return;
                el.classList.remove('dismissing');
                setCloudMessage(el, who, verb);
                el.classList.add('show');
            }

            function hideNavCloud(scope) {
                const el = document.getElementById(NOTIF_CLOUD_IDS[scope]);
                if (el) el.classList.remove('show', 'dismissing');
            }

            /* Tap-to-peek: dissipates a cloud for this page visit only,
               without marking its scope as seen — a reload brings it
               right back if the section was never actually opened.
               Only 'show' is cleared afterward — 'dismissing' is left in
               place so the dissipated (invisible) state sticks instead
               of the cloud instantly snapping back to visible for a
               frame while the parent's own fade-out transition plays.
               'dismissing' gets cleared cleanly the next time
               showNavCloud() actually brings it back. */
            function dismissCloudForNow(scope) {
                const el = document.getElementById(NOTIF_CLOUD_IDS[scope]);
                if (!el || !el.classList.contains('show')) return;
                dismissedThisSession.add(scope);
                el.classList.add('dismissing');
                setTimeout(() => { el.classList.remove('show'); }, 550);
            }

            document.addEventListener('click', (e) => {
                const cloud = e.target.closest('.notif-cloud.show:not(.notif-cloud-inline)');
                if (!cloud || !cloud.id) return;
                const scope = Object.keys(NOTIF_CLOUD_IDS).find(k => NOTIF_CLOUD_IDS[k] === cloud.id);
                if (!scope) return;
                e.stopPropagation();
                e.preventDefault();
                dismissCloudForNow(scope);
            }, true);

            /* Attaches a small "NEW" cloud to a freshly-rendered card/row if
               it (a) was authored by the other person, (b) was created
               after NOTIF_LAUNCH_AT, and (c) hasn't been seen by me yet.
               Two clearing strategies:
               - mode:'visibility' (used for photos, which have no
                 dedicated open/close section) — clears once the item has
                 actually been visible on screen for a moment, so
                 scrolling to it is enough.
               - default (notes/doodles/bucket/capsules, which live
                 inside a section you open and close) — stays up the
                 whole time you're browsing, and only clears when you
                 either open/interact with that specific card, or leave
                 the section entirely (registered against `scope` and
                 flushed by leaveScope()).
               Tapping the tag itself instead just dissipates it for a
               peek, without marking it seen. */
            const scopeNewItemClears = {};

            function registerScopeClear(scope, fn) {
                if (!scope) return;
                (scopeNewItemClears[scope] = scopeNewItemClears[scope] || []).push(fn);
            }

            function unregisterScopeClear(scope, fn) {
                if (!scope || !scopeNewItemClears[scope]) return;
                scopeNewItemClears[scope] = scopeNewItemClears[scope].filter(f => f !== fn);
            }

            function clearAllForScope(scope) {
                const fns = scopeNewItemClears[scope] || [];
                scopeNewItemClears[scope] = [];
                fns.forEach(fn => fn());
            }

            function wireNewItemCloud(hostEl, item, { seenField, onMarkSeen, scope, mode }) {
                if (!hostEl || !item) return;
                const isOther = Number(item.author || 1) === otherAuthorNum();
                const isFresh = item.created_at && item.created_at > NOTIF_LAUNCH_AT;
                const isUnseen = !item[seenField];
                if (!isOther || !isFresh || !isUnseen) return;
                const tag = document.createElement('span');
                tag.className = 'new-item-cloud';
                tag.textContent = 'NEW';
                hostEl.appendChild(tag);
                let cleared = false;
                let dwellTimer = null;
                let observer = null;
                const clear = () => {
                    if (cleared) return;
                    cleared = true;
                    if (dwellTimer) clearTimeout(dwellTimer);
                    if (observer) observer.disconnect();
                    hostEl.removeEventListener('click', clear);
                    if (scope) unregisterScopeClear(scope, clear);
                    tag.remove();
                    onMarkSeen();
                };
                hostEl.addEventListener('click', clear);
                if (mode === 'visibility') {
                    observer = new IntersectionObserver((entries) => {
                        entries.forEach(entry => {
                            if (entry.isIntersecting) {
                                dwellTimer = setTimeout(clear, 700);
                            } else if (dwellTimer) { clearTimeout(dwellTimer);
                                dwellTimer = null; }
                        });
                    }, { threshold: 0.6 });
                    observer.observe(hostEl);
                } else if (scope) {
                    registerScopeClear(scope, clear);
                }
                tag.addEventListener('click', (e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    if (dwellTimer) { clearTimeout(dwellTimer);
                        dwellTimer = null; }
                    if (observer) observer.disconnect();
                    if (scope) unregisterScopeClear(scope, clear);
                    tag.classList.add('dismissing');
                    setTimeout(() => { tag.remove();
                        hostEl.removeEventListener('click', clear); }, 500);
                });
            }

            /* NEW badges on the Solo / Duet / Relay mode cards, so you know
               which mode the new doodle actually landed in. Computed
               client-side from whatever's already loaded — no extra
               query. */
            function updateDoodleModeBadges() {
                const els = { solo: document.getElementById('doodleSoloModeCloud'), duet: document.getElementById(
                    'doodleDuetModeCloud'), relay: document.getElementById('doodleRelayModeCloud') };
                ['solo', 'duet', 'relay'].forEach(mode => {
                    const el = els[mode];
                    if (!el) return;
                    const hasNew = (allDoodles || []).some(d => (d.mode || 'solo') === mode && Number(d.author ||
                        1) === otherAuthorNum() && d.created_at && d.created_at > NOTIF_LAUNCH_AT && !d[
                        `seen_by_${myFieldSuffix()}`]);
                    el.classList.toggle('show', hasNew);
                });
            }

            function applyIdentityToToggles(identity) {
                AUTHOR_KEYS_12.forEach(k => localStorage.setItem(k, identity));
                localStorage.setItem('luWordlePlayer', identity === '2' ? 'M' : 'J');
            }

            function showIdentityPicker() { identityModal.classList.remove('hidden'); }

            function hideIdentityPicker() { identityModal.classList.add('hidden'); }
            identityModalClose.addEventListener('click', hideIdentityPicker);
            identityModal.querySelectorAll('.identity-choice-btn').forEach(btn => {
                btn.addEventListener('click', () => {
                    const id = btn.dataset.id;
                    localStorage.setItem(IDENTITY_KEY, id);
                    applyIdentityToToggles(id);
                    haptic([20, 40, 20]);
                    hideIdentityPicker();
                    location.reload();
                });
            });
            presenceSwitchBtn.addEventListener('click', showIdentityPicker);

            /* ─── Handwriting signature avatars ─── */
            const SIGNATURES_TABLE = 'signatures';
            let signatureCache = { '1': null, '2': null };

            function hasSignature(identity) { return !!signatureCache[String(identity)]; }

            function sigAvatarHTML(identity, size) {
                const src = signatureCache[String(identity)];
                if (!src) return '';
                return `<img src="${src}" class="sig-avatar" style="width:${size}px;height:${size}px" alt="">`;
            }

            function leaderName(author) {
                const name = Number(author) === 2 ? 'M' : 'J';
                if (!hasSignature(author)) return `By ${name}`;
                return `${sigAvatarHTML(author, 20)} ${name}`;
            }

            async function loadSignatures() {
                if (!supabase) return;
                try {
                    const { data, error } = await supabase.from(SIGNATURES_TABLE).select('*');
                    if (error) throw error;
                    signatureCache = { '1': null, '2': null };
                    (data || []).forEach(row => { signatureCache[String(row.identity)] = row.data_url; });
                } catch (e) { console.error('Could not load signatures. Run the games SQL setup first.', e); }
            }

            function startSignaturesRealtime() {
                if (!supabase) return;
                supabase.channel('signatures-live').on('postgres_changes', { event: '*', schema: 'public', table:
                    SIGNATURES_TABLE }, () => loadSignatures()).subscribe();
            }
            const signatureModal = document.getElementById('signatureModal'),
                signatureBtn = document.getElementById('signatureBtn'),
                signatureModalClose = document.getElementById('signatureModalClose'),
                signatureCanvas = document.getElementById('signatureCanvas'),
                signatureClearBtn = document.getElementById('signatureClearBtn'),
                signatureSaveBtn = document.getElementById('signatureSaveBtn'),
                signatureResetBtn = document.getElementById('signatureResetBtn'),
                signatureSwatches = document.getElementById('signatureSwatches'),
                signatureColorPicker = document.getElementById('signatureColorPicker'),
                signatureBgSwatches = document.getElementById('signatureBgSwatches'),
                signatureBgColorPicker = document.getElementById('signatureBgColorPicker'),
                signatureDrawControls = document.getElementById('signatureDrawControls'),
                signatureTools = document.getElementById('signatureTools'),
                signatureUndo = document.getElementById('signatureUndo'),
                signatureBrushSize = document.getElementById('signatureBrushSize'),
                signatureBrushValue = document.getElementById('signatureBrushValue');
            const sigCtx = signatureCanvas.getContext('2d');
            const SIGNATURE_BG_COLORS = ['#FFFFFF', '#FBF3EA', '#D9D2C7', '#2B2320', '#221C29', '#000000'];
            let sigDrawing = false,
                sigHasStrokes = false,
                sigTool = 'pen',
                sigColor = '#6B5344',
                sigBgColor = '#FFFFFF',
                sigCssW = 280,
                sigCssH = 130,
                sigHistory = [];

            function setupSignatureCanvas() {
                const ratio = Math.min(window.devicePixelRatio || 1, 2);
                const rect = signatureCanvas.getBoundingClientRect();
                sigCssW = rect.width || sigCssW;
                sigCssH = rect.height || sigCssH;
                signatureCanvas.width = Math.max(1, Math.round(sigCssW * ratio));
                signatureCanvas.height = Math.max(1, Math.round(sigCssH * ratio));
                sigCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
                sigCtx.lineCap = 'round';
                sigCtx.lineJoin = 'round';
            }

            function sigSnapshot() {
                const pixels = sigCtx.getImageData(0, 0, signatureCanvas.width, signatureCanvas.height);
                sigHistory.push(new ImageData(new Uint8ClampedArray(pixels.data), pixels.width, pixels.height));
                if (sigHistory.length > 40) sigHistory.shift();
            }

            function sigPointFromEvent(e) {
                const r = signatureCanvas.getBoundingClientRect();
                return { x: e.clientX - r.left, y: e.clientY - r.top };
            }
            signatureCanvas.addEventListener('pointerdown', (e) => {
                e.preventDefault();
                signatureCanvas.setPointerCapture(e.pointerId);
                sigSnapshot();
                sigDrawing = true;
                sigCtx.globalCompositeOperation = sigTool === 'eraser' ? 'destination-out' : 'source-over';
                sigCtx.strokeStyle = sigColor;
                sigCtx.lineWidth = +signatureBrushSize.value;
                const p = sigPointFromEvent(e);
                sigCtx.beginPath();
                sigCtx.moveTo(p.x, p.y);
            });
            signatureCanvas.addEventListener('pointermove', (e) => {
                if (!sigDrawing) return;
                const p = sigPointFromEvent(e);
                sigCtx.lineTo(p.x, p.y);
                sigCtx.stroke();
                sigHasStrokes = true;
            });
            ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => signatureCanvas.addEventListener(ev, () => {
                sigDrawing = false; }));

            function clearSignatureCanvas() {
                sigSnapshot();
                sigCtx.clearRect(0, 0, signatureCanvas.width, signatureCanvas.height);
                sigHasStrokes = false;
            }
            signatureClearBtn.addEventListener('click', clearSignatureCanvas);

            function setSigColor(c) {
                sigColor = c;
                signatureColorPicker.value = c;
                signatureSwatches.querySelectorAll('.doodle-swatch').forEach(b => b.classList.toggle('active', b
                    .dataset.color === c));
            }
            DOODLE_COLORS.forEach(c => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'doodle-swatch';
                b.dataset.color = c;
                b.style.background = c;
                b.setAttribute('aria-label', `Use ${c}`);
                b.addEventListener('click', () => setSigColor(c));
                signatureSwatches.insertBefore(b, signatureColorPicker);
            });
            setSigColor(sigColor);
            signatureColorPicker.addEventListener('input', () => setSigColor(signatureColorPicker.value));

            function setSigBgColor(c) {
                sigBgColor = c;
                signatureBgColorPicker.value = c;
                signatureBgSwatches.querySelectorAll('.doodle-swatch').forEach(b => b.classList.toggle('active', b
                    .dataset.color === c));
                signatureCanvas.style.background = c;
            }
            SIGNATURE_BG_COLORS.forEach(c => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'doodle-swatch';
                b.dataset.color = c;
                b.style.background = c;
                b.setAttribute('aria-label', `Use ${c} background`);
                b.addEventListener('click', () => setSigBgColor(c));
                signatureBgSwatches.insertBefore(b, signatureBgColorPicker);
            });
            setSigBgColor(sigBgColor);
            signatureBgColorPicker.addEventListener('input', () => setSigBgColor(signatureBgColorPicker.value));

            function setSigTool(tool) {
                sigTool = tool;
                signatureTools.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('active', b.dataset
                    .tool === tool));
            }
            signatureTools.addEventListener('click', (e) => {
                const b = e.target.closest('[data-tool]');
                if (!b) return;
                setSigTool(b.dataset.tool);
            });
            signatureUndo.addEventListener('click', () => {
                const prior = sigHistory.pop();
                if (prior) sigCtx.putImageData(prior, 0, 0);
            });
            signatureBrushSize.addEventListener('input', () => { signatureBrushValue.textContent =
                signatureBrushSize.value; });

            function getSignatureExportDataUrl() {
                const flat = document.createElement('canvas');
                flat.width = signatureCanvas.width;
                flat.height = signatureCanvas.height;
                const flatCtx = flat.getContext('2d');
                flatCtx.fillStyle = sigBgColor;
                flatCtx.fillRect(0, 0, flat.width, flat.height);
                flatCtx.drawImage(signatureCanvas, 0, 0);
                return flat.toDataURL('image/png');
            }

            function openSignatureModal() {
                if (!getIdentity()) { showIdentityPicker();
                    return; }
                signatureModal.classList.remove('hidden');
                setSigTool('pen');
                sigHistory = [];
                requestAnimationFrame(() => { setupSignatureCanvas();
                    clearSignatureCanvas();
                    sigHistory = []; });
            }

            function closeSignatureModal() { signatureModal.classList.add('hidden'); }
            signatureBtn.addEventListener('click', openSignatureModal);
            signatureModalClose.addEventListener('click', closeSignatureModal);

            signatureSaveBtn.addEventListener('click', async() => {
                const identity = getIdentity();
                if (!identity) { showToast('Pick who you are first.', { type: 'error' });
                    return; }
                if (!supabase) { showToast('Connect Supabase first.', { type: 'error' });
                    return; }
                if (!sigHasStrokes) { showToast('Draw something first ✍️', { type: 'error' });
                    return; }
                const dataUrl = getSignatureExportDataUrl();
                try {
                    await supabase.from(SIGNATURES_TABLE).upsert({ identity: Number(identity), data_url: dataUrl,
                        updated_at: new Date().toISOString() });
                    signatureCache[identity] = dataUrl;
                    haptic([20, 40, 20]);
                    showToast('Signature saved! ✍️💕');
                    closeSignatureModal();
                } catch (e) { console.error(e);
                    showToast('Could not save your signature. Run the games SQL setup first.', { type: 'error' }); }
            });
            signatureResetBtn.addEventListener('click', async() => {
                const identity = getIdentity();
                if (!identity) { showToast('Pick who you are first.', { type: 'error' });
                    return; }
                if (!supabase) { showToast('Connect Supabase first.', { type: 'error' });
                    return; }
                try {
                    await supabase.from(SIGNATURES_TABLE).upsert({ identity: Number(identity), data_url: null,
                        updated_at: new Date().toISOString() });
                    signatureCache[identity] = null;
                    haptic(15);
                    showToast(`Back to plain ${Number(identity) === 2 ? 'M' : 'J'} 🤍`);
                    closeSignatureModal();
                } catch (e) { console.error(e);
                    showToast('Could not reset your signature.', { type: 'error' }); }
            });

            /* ─── Presence: who's here / last seen ─── */
            const PRESENCE_ID_KEY = 'ourLittleUniversePresenceId',
                PRESENCE_LAST_SEEN_TABLE = 'presence_last_seen';
            let presenceHeartbeatInterval = null;

            function getPresenceId() {
                let id = localStorage.getItem(PRESENCE_ID_KEY);
                if (!id) { id = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
                    localStorage.setItem(PRESENCE_ID_KEY, id); }
                return id;
            }

            function timeAgoShort(dateStr) {
                const mins = Math.round((Date.now() - new Date(dateStr).getTime()) / 60000);
                if (mins < 1) return 'just now';
                if (mins < 60) return `${mins}m ago`;
                const hrs = Math.round(mins / 60);
                if (hrs < 24) return `${hrs}h ago`;
                const days = Math.round(hrs / 24);
                if (days < 7) return `${days}d ago`;
                return new Date(dateStr).toLocaleDateString();
            }

            async function touchLastSeen(identity) {
                if (!supabase || !identity) return;
                try {
                    await supabase.from(PRESENCE_LAST_SEEN_TABLE).upsert({ identity: Number(identity), last_seen:
                        new Date().toISOString() });
                } catch (e) { /* table may not exist yet — ignore */ }
            }

            let presenceRequestId = 0;
            async function updatePresenceUI(partnerOnline, myIdentity, partnerIdentity) {
                const partnerName = partnerIdentity === '2' ? 'M' : 'J';
                if (!myIdentity) {
                    presenceIndicator.classList.remove('together');
                    presenceText.textContent = 'just you right now';
                    presenceIndicator.title = '';
                    return;
                }
                if (partnerOnline) {
                    presenceRequestId++; // invalidate any lookup already in flight
                    presenceIndicator.classList.add('together');
                    presenceText.textContent = `${partnerName} is here 🟢`;
                    presenceIndicator.title = `${partnerName} has this page open right now`;
                    return;
                }
                presenceIndicator.classList.remove('together');
                if (!supabase) { presenceText.textContent = `${partnerName} isn't here right now`;
                    return; }
                /* This lookup is async, so it's possible for the partner
                   to come back online (or a newer lookup to start)
                   before it resolves — without this guard, a slow,
                   now-stale reply can land after the "is here" state
                   and silently overwrite it with old "last seen" text. */
                const requestId = ++presenceRequestId;
                try {
                    const { data } = await supabase.from(PRESENCE_LAST_SEEN_TABLE).select('last_seen').eq(
                        'identity', Number(partnerIdentity)).maybeSingle();
                    if (requestId !== presenceRequestId || partnerIsOnline) return;
                    presenceText.textContent = data && data.last_seen ?
                        `${partnerName} was last here ${timeAgoShort(data.last_seen)}` :
                        `${partnerName} hasn't been here yet`;
                    presenceIndicator.title = '';
                } catch (e) {
                    if (requestId !== presenceRequestId || partnerIsOnline) return;
                    presenceText.textContent = `${partnerName} isn't here right now`;
                }
            }

            let presenceChannel = null;
            let myCurrentActivity = '';
            let partnerActivity = '';
            let partnerIsOnline = false;

            function startPresence() {
                if (!supabase) return;
                try {
                    const presenceId = getPresenceId(),
                        myIdentity = getIdentity();
                    const channel = supabase.channel('our-little-universe-presence', {
                        config: { presence: { key: presenceId } }
                    });
                    presenceChannel = channel;
                    channel.on('presence', { event: 'sync' }, () => {
                        const state = channel.presenceState();
                        let partnerOnline = false,
                            partnerIdentity = myIdentity === '2' ? '1' : '2';
                        partnerActivity = '';
                        Object.values(state).forEach(entries => entries.forEach(e => {
                            if (myIdentity && e.identity && String(e.identity) !== String(myIdentity)) {
                                partnerOnline = true;
                                partnerIdentity = String(e.identity);
                                if (e.activity) partnerActivity = e.activity;
                            }
                        }));
                        partnerIsOnline = partnerOnline;
                        updatePresenceUI(partnerOnline, myIdentity, partnerIdentity);
                        updateChatPresenceUI();
                    });
                    channel.subscribe(async(status) => {
                        if (status === 'SUBSCRIBED') {
                            await channel.track({ identity: myIdentity, online_at: new Date().toISOString(),
                                activity: myCurrentActivity });
                            touchLastSeen(myIdentity);
                            clearInterval(presenceHeartbeatInterval);
                            presenceHeartbeatInterval = setInterval(() => touchLastSeen(myIdentity), 25000);
                        }
                    });
                    window.addEventListener('beforeunload', () => touchLastSeen(myIdentity));
                    document.addEventListener('visibilitychange', () => { if (document.hidden) touchLastSeen(
                        myIdentity); });
                } catch (err) { console.error('Could not start live presence:', err); }
            }

            /* Broadcasts a short "what I'm doing" string over the same
               presence channel used for online/offline status — no extra
               table needed, and it updates the moment you move around
               since it rides the same realtime connection. */
            function setMyActivity(text) {
                myCurrentActivity = text || '';
                if (presenceChannel) {
                    presenceChannel.track({ identity: getIdentity(), online_at: new Date().toISOString(),
                        activity: myCurrentActivity }).catch(() => {});
                }
            }

            const SCOPE_ACTIVITY_LABELS = { notes: 'writing in Love Notes', doodles: 'in the Doodles Wall', mood:
                'checking the Mood Calendar', bucket: 'in the Bucket List', capsules: 'looking through Time Capsules',
                fight: 'in the fight history', memories: 'looking at pictures' };

            /* ─── Typing indicator ───
               Rides the same presence channel as everything else in
               SCOPE_ACTIVITY_LABELS — no extra table, no extra
               subscription. We only actually broadcast on the two state
               transitions (idle→typing, typing→idle) rather than on
               every keystroke, so it doesn't spam the realtime channel. */
            const CHAT_TYPING_ACTIVITY = 'typing…';
            const CHAT_TYPING_IDLE_MS = 2500;
            function startChatTyping() {
                if (!chatIsTyping) { chatIsTyping = true;
                    setMyActivity(CHAT_TYPING_ACTIVITY); }
                clearTimeout(chatTypingIdleTimer);
                chatTypingIdleTimer = setTimeout(stopChatTyping, CHAT_TYPING_IDLE_MS);
            }
            function stopChatTyping() {
                clearTimeout(chatTypingIdleTimer);
                if (chatIsTyping) { chatIsTyping = false;
                    setMyActivity(''); }
            }

            function updateChatTypingRow() {
                const typingRow = document.getElementById('chatTypingRow');
                if (!typingRow) return;
                const show = chatOpen && partnerIsOnline && partnerActivity === CHAT_TYPING_ACTIVITY;
                typingRow.classList.toggle('visible', show);
                if (show) chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
            }

            let chatPresenceRequestId = 0;
            async function updateChatPresenceUI() {
                updateChatTypingRow();
                if (!chatPresence) return;
                const partnerName = otherLetter();
                if (partnerIsOnline) {
                    chatPresenceRequestId++; // invalidate any lookup already in flight
                    chatPresence.textContent = partnerActivity ? `${partnerName} is ${partnerActivity}` :
                        `${partnerName} is here 🟢`;
                    chatPresence.classList.add('live');
                    return;
                }
                chatPresence.classList.remove('live');
                if (!supabase) { chatPresence.textContent = `${partnerName} isn't here right now`;
                    return; }
                const requestId = ++chatPresenceRequestId;
                try {
                    const { data } = await supabase.from(PRESENCE_LAST_SEEN_TABLE).select('last_seen').eq(
                        'identity', otherAuthorNum()).maybeSingle();
                    if (requestId !== chatPresenceRequestId || partnerIsOnline) return;
                    chatPresence.textContent = data && data.last_seen ?
                        `${partnerName} was last here ${timeAgoShort(data.last_seen)}` :
                        `${partnerName} isn't here right now`;
                } catch (e) {
                    if (requestId !== chatPresenceRequestId || partnerIsOnline) return;
                    chatPresence.textContent = `${partnerName} isn't here right now`;
                }
            }

            function startSettingsRealtime() {
                if (!supabase) return;
                supabase.channel('site-settings-live')
                    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: SETTINGS_TABLE, filter: 'id=eq.1' },
                        () => loadSiteSettings())
                    .subscribe();
            }

            /* ─── Chat ───
               Real-time text + photo messages between the two of you.
               Unpinned messages (and their photos) quietly age out after
               2 days so storage doesn't grow forever — pin anything you
               want to keep past that with a long-press. */
            const CHAT_TABLE = 'chat_messages';
            const CHAT_BUCKET = 'chat-images';
            /* This table's chat_id column defaults to a brand-new random
               UUID on every insert unless we set it ourselves — so every
               message must explicitly use this same fixed id, or each
               row ends up in its own disconnected "conversation". */
            const CHAT_ID = '00000000-0000-0000-0000-000000000001';
            const CHAT_RECENT_KEY = 'ourLittleUniverseChatRecentEmojis';
            const CHAT_DEFAULT_QUICK = ['😂', '💕', '😙', '😢', '😮'];


            /* Recent quick-emoji list, persisted in localStorage so the
               5 quick reactions + the "Recent" tray in the picker reflect
               what this person actually reaches for over time. */
            function getChatRecentEmojis() {
                try {
                    const raw = localStorage.getItem(CHAT_RECENT_KEY);
                    const arr = raw ? JSON.parse(raw) : [];
                    return Array.isArray(arr) ? arr.filter(e => typeof e === 'string') : [];
                } catch (e) { return []; }
            }
            function pushChatRecentEmoji(emoji) {
                let list = getChatRecentEmojis().filter(e => e !== emoji);
                list.unshift(emoji);
                if (list.length > 30) list = list.slice(0, 30);
                try { localStorage.setItem(CHAT_RECENT_KEY, JSON.stringify(list)); } catch (e) {}
            }
            /* Row 1 never changes — it's always these 5. Row 2 shows
               whatever you've actually reacted with recently, but only
               the ones that aren't already sitting in row 1 (no point
               showing the same emoji twice). */
            function chatFixedEmojis() { return CHAT_DEFAULT_QUICK; }
            function chatRecentExtraEmojis() {
                return getChatRecentEmojis().filter(e => !CHAT_DEFAULT_QUICK.includes(e)).slice(0, 5);
            }

            const chatFabBtn = document.getElementById('chatFabBtn');
            const chatUnreadBadge = document.getElementById('chatUnreadBadge');
            const chatPanel = document.getElementById('chatPanel');
            const chatMessagesEl = document.getElementById('chatMessages');
            const chatEmptyHint = document.getElementById('chatEmptyHint');
            const chatInputForm = document.getElementById('chatInputForm');
            const chatTextInput = document.getElementById('chatTextInput');
            const chatAttachBtn = document.getElementById('chatAttachBtn');
            const chatMicBtn = document.getElementById('chatMicBtn');
            const chatVoicePreview = document.getElementById('chatVoicePreview');
            const chatVoicePreviewRemove = document.getElementById('chatVoicePreviewRemove');
            const chatImageInput = document.getElementById('chatImageInput');
            const chatImagePreview = document.getElementById('chatImagePreview');
            const chatImagePreviewImg = document.getElementById('chatImagePreviewImg');
            const chatImagePreviewRemove = document.getElementById('chatImagePreviewRemove');
            const chatPanelClose = document.getElementById('chatPanelClose');
            const chatPanelExpand = document.getElementById('chatPanelExpand');
            const chatPanelDragHandle = document.getElementById('chatPanelDragHandle');
            const chatWallpaperBtn = document.getElementById('chatWallpaperBtn');
            const chatWallpaperFileInput = document.getElementById('chatWallpaperFileInput');
            const chatWallpaperLayer = document.getElementById('chatWallpaperLayer');
            const chatPresence = document.getElementById('chatPresence');
            const chatPinMenu = document.getElementById('chatPinMenu');
            const chatSelectBar = document.getElementById('chatSelectBar');
            const chatSelectCancel = document.getElementById('chatSelectCancel');
            const chatSelectCount = document.getElementById('chatSelectCount');
            const chatSelectCopy = document.getElementById('chatSelectCopy');
            const chatSelectDelete = document.getElementById('chatSelectDelete');
            const chatVoicePreviewPlayer = document.getElementById('chatVoicePreviewPlayer');
            const chatComposeContext = document.getElementById('chatComposeContext');
            const chatComposeContextLabel = document.getElementById('chatComposeContextLabel');
            const chatComposeContextText = document.getElementById('chatComposeContextText');
            const chatComposeContextCancel = document.getElementById('chatComposeContextCancel');
            const chatSearchBtn = document.getElementById('chatSearchBtn');
            const chatSearchBar = document.getElementById('chatSearchBar');
            const chatSearchInput = document.getElementById('chatSearchInput');
            const chatSearchCount = document.getElementById('chatSearchCount');
            const chatSearchPrev = document.getElementById('chatSearchPrev');
            const chatSearchNext = document.getElementById('chatSearchNext');
            const chatSearchClose = document.getElementById('chatSearchClose');

            let chatData = [];
            let chatOpen = false;
            let chatLoaded = false;
            let chatPendingImageFile = null;
            let chatPendingVoice = null;
            let chatPinTarget = null;
            let chatPinTargetRow = null;
            let chatLongPressTimer = null;
            let chatSelectMode = false;
            let chatSelectedIds = new Set();
            let chatRealtimeChannel = null;
            let chatReplyTarget = null;
            let chatEditTarget = null;
            let chatSearchOpen = false;
            let chatSearchQuery = '';
            let chatSearchMatches = [];
            let chatSearchIndex = -1;
            let chatIsTyping = false;
            let chatTypingIdleTimer = null;
            const CHAT_EDIT_WINDOW_MS = 5 * 60 * 1000;

            function updateChatBadge() {
                const count = chatData.filter(m => m.recipient === myLetter() && !m.read_by_recipient).length;
                chatUnreadBadge.textContent = count > 99 ? '99+' : String(count);
                chatUnreadBadge.classList.toggle('hidden', count === 0);
            }

            /* Formats a message's date into a WhatsApp-style separator
               label: "Today", "Yesterday", or a full date further back. */
            function chatDateLabel(iso) {
                const d = new Date(iso);
                const now = new Date();
                const startOf = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
                const diffDays = Math.round((startOf(now) - startOf(d)) / 86400000);
                if (diffDays === 0) return 'Today';
                if (diffDays === 1) return 'Yesterday';
                const sameYear = d.getFullYear() === now.getFullYear();
                return d.toLocaleDateString([], sameYear ?
                    { weekday: 'long', month: 'short', day: 'numeric' } :
                    { month: 'short', day: 'numeric', year: 'numeric' });
            }
            function chatDayKey(iso) {
                const d = new Date(iso);
                return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
            }

            /* A short one-line preview used both for the reply-quote shown
               inside a bubble and the reply-context bar above the input —
               mirrors how the message itself renders (photo/voice/text). */
            function chatMessagePreview(msg) {
                if (msg.content_text) return msg.content_text;
                if (msg.image_url) return '📷 Photo';
                if (msg.voice_url) return '🎤 Voice message';
                return 'Message';
            }

            /* Wraps every case-insensitive occurrence of the active search
               query in <mark>, escaping the rest of the text first so the
               highlighting can't be used to inject markup. The currently
               focused match (by message id) gets the brighter "active"
               style so the person can see which hit next/prev landed on. */
            function chatHighlightSearch(text, isActiveMsg) {
                const escaped = escapeHtml(text);
                if (!chatSearchQuery) return escaped;
                const q = chatSearchQuery.trim();
                if (!q) return escaped;
                const escQ = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
                const re = new RegExp(escQ.replace(/\\ /g, '\\s+'), 'ig');
                return escaped.replace(re, m => `<mark class="chat-search-hit${isActiveMsg ? ' active' : ''}">${m}</mark>`);
            }

            /* A message only shows its time stamp when it's the first in a
               run of consecutive messages from the same sender that land
               on the same displayed minute — the rest of that run stays
               quiet, WhatsApp-style, so the thread doesn't repeat the
               same time over and over. */
            function chatBubbleHtml(msg, prevMsg) {
                const mine = msg.sender === myLetter();
                const who = msg.sender === 'M' ? 'M' : 'J';
                const time = new Date(msg.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
                const prevTime = prevMsg ? new Date(prevMsg.created_at).toLocaleTimeString([], { hour: 'numeric',
                    minute: '2-digit' }) : null;
                const grouped = !!prevMsg && prevMsg.sender === msg.sender && prevTime === time;
                const imgHtml = msg.image_url ?
                    `<img src="${escapeHtml(msg.image_url)}" alt="photo" loading="lazy">` : '';
                const voiceHtml = msg.voice_url ?
                    `<div class="chat-bubble-voice" data-voice-url="${escapeHtml(msg.voice_url)}" data-voice-path="${escapeHtml(msg.voice_path || '')}"></div>` : '';
                const isActiveMsg = chatSearchOpen && chatSearchMatches[chatSearchIndex] === msg.id;
                const textHtml = msg.content_text ?
                    `<span class="chat-bubble-text">${chatHighlightSearch(msg.content_text, isActiveMsg)}</span>` :
                    '';
                const editedHtml = msg.edited_at ? '<span class="chat-bubble-edited-tag">(edited)</span>' : '';
                const reactionHtml = msg.reaction ? `<span class="chat-bubble-reaction">${escapeHtml(msg.reaction)}</span>` :
                    '';
                const pinMarkHtml = msg.pinned ? '<span class="pin-mark">📌</span>' : '';
                let ticksHtml = '';
                if (mine) {
                    ticksHtml = msg.read_by_recipient ?
                        '<span class="chat-bubble-ticks seen" title="Seen">✓✓</span>' :
                        msg.delivered_at ?
                        '<span class="chat-bubble-ticks" title="Delivered">✓✓</span>' :
                        '<span class="chat-bubble-ticks" title="Sent">✓</span>';
                }
                const metaHtml = !grouped ?
                    `<div class="chat-bubble-meta">${pinMarkHtml}<span>${who} · ${time}</span>${editedHtml}${ticksHtml}</div>` :
                    (msg.pinned || mine ?
                        `<div class="chat-bubble-meta grouped-meta">${pinMarkHtml}${editedHtml}${ticksHtml}</div>` :
                        '');
                let replyHtml = '';
                if (msg.reply_to_id) {
                    const original = chatData.find(m => String(m.id) === String(msg.reply_to_id));
                    const previewText = original ? chatMessagePreview(original) : (msg.reply_preview_text ||
                        'Message');
                    const previewSender = (original ? original.sender : msg.reply_preview_sender) === myLetter() ?
                        'You' : otherLetter();
                    replyHtml = original ?
                        `<span class="chat-reply-quote" data-jump-to="${escapeHtml(String(msg.reply_to_id))}"><span class="chat-reply-quote-sender">${escapeHtml(previewSender)}</span><span class="chat-reply-quote-text">${escapeHtml(previewText)}</span></span>` :
                        `<span class="chat-reply-quote missing"><span class="chat-reply-quote-sender">${escapeHtml(previewSender)}</span><span class="chat-reply-quote-text">${escapeHtml(previewText)}</span></span>`;
                }
                return `<div class="chat-bubble-row ${mine ? 'mine' : 'theirs'}${msg.pinned ? ' pinned' : ''}" data-id="${msg.id}">
                    <span class="chat-select-check"></span>
                    <span class="chat-swipe-reply-icon" aria-hidden="true">↩️</span>
                    <div class="chat-bubble-content">
                        <div class="chat-bubble">${replyHtml}${imgHtml}${voiceHtml}${textHtml}${reactionHtml}</div>
                        ${metaHtml}
                    </div>
                </div>`;
            }

            function renderChatMessages() {
                const wasNearBottom = chatMessagesEl.scrollHeight - chatMessagesEl.scrollTop - chatMessagesEl
                    .clientHeight < 120;
                chatMessagesEl.querySelectorAll('.chat-bubble-row, .chat-date-sep').forEach(el => el.remove());
                chatEmptyHint.classList.toggle('hidden', chatData.length > 0);
                const frag = document.createDocumentFragment();
                const wrap = document.createElement('div');
                let html = '';
                let lastDayKey = null;
                chatData.forEach((m, i) => {
                    const dayKey = chatDayKey(m.created_at);
                    if (dayKey !== lastDayKey) {
                        html += `<div class="chat-date-sep">${chatDateLabel(m.created_at)}</div>`;
                        lastDayKey = dayKey;
                    }
                    html += chatBubbleHtml(m, i > 0 ? chatData[i - 1] : null);
                });
                wrap.innerHTML = html;
                Array.from(wrap.children).forEach(child => frag.appendChild(child));
                const typingRow = document.getElementById('chatTypingRow');
                chatMessagesEl.insertBefore(frag, typingRow || null);
                chatMessagesEl.querySelectorAll('.chat-bubble-row').forEach(row => {
                    if (chatSelectedIds.has(String(row.dataset.id))) row.classList.add('selected');
                    row.addEventListener('click', (e) => {
                        if (chatSelectMode) { chatToggleSelectRow(row.dataset.id);
                            return; }
                        const quote = e.target.closest('.chat-reply-quote[data-jump-to]');
                        if (quote) { chatJumpToMessage(quote.dataset.jumpTo);
                            return; }
                        if (e.target.tagName === 'IMG') {
                            const img = e.target;
                            const w = window.open('', '_blank');
                            if (w) w.document.write(
                                `<title>Photo</title><body style="margin:0;background:#000;display:flex;align-items:center;justify-content:center;height:100vh;"><img src="${escapeHtml(img.src)}" style="max-width:100%;max-height:100%;"></body>`
                            ); }
                    });
                    const voiceHolder = row.querySelector('.chat-bubble-voice');
                    if (voiceHolder) voiceHolder.appendChild(buildVoicePlayer(voiceHolder.dataset.voiceUrl,
                        'caption', voiceHolder.dataset.voicePath));
                    wireChatLongPress(row);
                    wireChatSwipeReply(row);
                });
                if (wasNearBottom) chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
            }

            /* Scrolls to and briefly flashes the message a reply-quote
               points at — a no-op if it isn't loaded (e.g. it's since
               scrolled out of the loaded window, which for this app's
               chat size in practice won't happen). */
            function chatJumpToMessage(id) {
                const target = chatMessagesEl.querySelector(`.chat-bubble-row[data-id="${CSS.escape(String(id))}"]`);
                if (!target) return;
                target.scrollIntoView({ block: 'center', behavior: 'smooth' });
                target.classList.add('reply-flash');
                setTimeout(() => target.classList.remove('reply-flash'), 1000);
            }

            /* ─── Select mode: pick several messages at once to copy or
               delete together, entered from a single message's dropdown. */
            function enterChatSelectMode(id) {
                chatSelectMode = true;
                chatSelectedIds = new Set(id != null ? [String(id)] : []);
                chatPanel.classList.add('selecting');
                chatSelectBar.classList.remove('hidden');
                if (chatSearchOpen) closeChatSearch();
                if (chatReplyTarget) cancelChatReply();
                if (chatEditTarget) cancelChatEdit();
                renderChatMessages();
                updateChatSelectBar();
            }

            function exitChatSelectMode() {
                chatSelectMode = false;
                chatSelectedIds.clear();
                chatPanel.classList.remove('selecting');
                chatSelectBar.classList.add('hidden');
                renderChatMessages();
            }

            function chatToggleSelectRow(id) {
                const key = String(id);
                if (chatSelectedIds.has(key)) chatSelectedIds.delete(key);
                else chatSelectedIds.add(key);
                if (chatSelectedIds.size === 0) { exitChatSelectMode();
                    return; }
                renderChatMessages();
                updateChatSelectBar();
            }

            function updateChatSelectBar() {
                const n = chatSelectedIds.size;
                chatSelectCount.textContent = `${n} selected`;
                const selectedMsgs = chatData.filter(m => chatSelectedIds.has(String(m.id)));
                chatSelectCopy.disabled = !selectedMsgs.some(m => m.content_text);
            }

            chatSelectCancel.addEventListener('click', exitChatSelectMode);
            chatSelectCopy.addEventListener('click', async() => {
                const selectedMsgs = chatData.filter(m => chatSelectedIds.has(String(m.id)))
                    .filter(m => m.content_text).map(m => m.content_text);
                if (!selectedMsgs.length) { showToast('Nothing to copy in that selection.', { type: 'error' });
                    return; }
                try {
                    await navigator.clipboard.writeText(selectedMsgs.join('\n'));
                    showToast('Copied ♡');
                } catch (err) { showToast("Couldn't copy that.", { type: 'error' }); }
            });
            chatSelectDelete.addEventListener('click', async() => {
                const selectedMsgs = chatData.filter(m => chatSelectedIds.has(String(m.id)));
                if (!selectedMsgs.length) return;
                const allMine = selectedMsgs.every(m => m.sender === myLetter());
                exitChatSelectMode();
                for (const m of selectedMsgs) {
                    if (allMine) await chatDeleteForEveryone(m);
                    else await chatDeleteForMe(m);
                }
            });

            /* Touch/pen: press-and-hold opens the message menu.
               Mouse (desktop): a plain click-and-hold does NOT open it —
               right-click (contextmenu) does instead, so dragging to
               select/scroll with a mouse never misfires the menu. */
            function wireChatLongPress(row) {
                const start = (e) => {
                    if (e.pointerType === 'mouse' || chatSelectMode) return;
                    chatLongPressTimer = setTimeout(() => {
                        haptic(15);
                        openChatMessageMenu(row);
                    }, 550);
                };
                const cancel = () => clearTimeout(chatLongPressTimer);
                row.addEventListener('pointerdown', start);
                ['pointerup', 'pointerleave', 'pointercancel', 'pointermove'].forEach(ev => row.addEventListener(
                    ev, cancel));
                row.addEventListener('contextmenu', (e) => { e.preventDefault();
                    if (!chatSelectMode) openChatMessageMenu(row); });
            }

            /* Swipe a bubble sideways to reply — common on every mobile
               chat app. Only takes over once the drag is clearly more
               horizontal than vertical (so it never fights the message
               list's own up/down scroll), and only for touch/pen — mouse
               drags are left alone. Cancels the long-press timer the
               moment it starts tracking, same as any other movement. */
            function wireChatSwipeReply(row) {
                const content = row.querySelector('.chat-bubble-content');
                const icon = row.querySelector('.chat-swipe-reply-icon');
                if (!content) return;
                const THRESHOLD = 56;
                const MAX = 78;
                let tracking = false,
                    committed = false,
                    startX = 0,
                    startY = 0,
                    pointerId = null;
                row.addEventListener('pointerdown', (e) => {
                    if (e.pointerType === 'mouse' || chatSelectMode) return;
                    tracking = true;
                    committed = false;
                    startX = e.clientX;
                    startY = e.clientY;
                    pointerId = e.pointerId;
                });
                row.addEventListener('pointermove', (e) => {
                    if (!tracking || e.pointerId !== pointerId) return;
                    const dx = e.clientX - startX,
                        dy = e.clientY - startY;
                    if (!committed) {
                        if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy)) return;
                        committed = true;
                        row.classList.add('swiping');
                        /* Claim the gesture once we're sure it's a
                           horizontal swipe, so the browser's own touch
                           handling (which can otherwise decide this is a
                           scroll and cut the drag off early with a
                           pointercancel) leaves it alone from here on. */
                        try { row.setPointerCapture(pointerId); } catch (err) {}
                    }
                    const clamped = Math.max(0, Math.min(MAX, dx));
                    content.style.transform = `translateX(${clamped}px)`;
                    if (icon) icon.style.opacity = String(Math.min(1, clamped / THRESHOLD));
                });
                function endSwipe(e) {
                    if (!tracking || e.pointerId !== pointerId) return;
                    tracking = false;
                    if (!committed) return;
                    committed = false;
                    row.classList.remove('swiping');
                    try { row.releasePointerCapture(pointerId); } catch (err) {}
                    const dx = e.clientX - startX;
                    content.style.transform = '';
                    if (icon) icon.style.opacity = '0';
                    if (dx >= THRESHOLD) {
                        haptic(10);
                        const msg = chatData.find(m => String(m.id) === String(row.dataset.id));
                        // Same "temp-" guard as the menu's Reply button —
                        // a message that hasn't finished sending yet is
                        // still using a local placeholder id, not its
                        // real database id, so it can't be replied to
                        // until that round trip finishes.
                        if (msg && !String(msg.id).startsWith('temp-')) startChatReply(msg);
                    }
                }
                row.addEventListener('pointerup', endSwipe);
                row.addEventListener('pointercancel', () => {
                    tracking = false;
                    committed = false;
                    row.classList.remove('swiping');
                    content.style.transform = '';
                    if (icon) icon.style.opacity = '0';
                });
            }

            /* Builds the WhatsApp-style dropdown: a row of 5 quick emoji
               reactions (most-recently-used, falling back to a default
               set) plus a "+" that — like every other reaction picker
               in this app — focuses a hidden input and hands off to
               your device's own emoji keyboard, so literally every
               emoji on your phone/computer is available (with its own
               built-in "recently used" row) without us maintaining a
               giant list. Tapping an already-picked custom emoji again
               removes it and brings the "+" back. Then Copy / Select /
               Pin / Delete-for-me / Delete-for-everyone (own messages
               only) below. Positioned beside the message it belongs to. */
            function openChatMessageMenu(row) {
                const id = row.dataset.id;
                const msg = chatData.find(m => String(m.id) === String(id));
                if (!msg) return;
                chatPinTarget = msg;
                chatPinTargetRow = row;
                const mine = msg.sender === myLetter();
                const fixed = chatFixedEmojis();
                const recentExtra = chatRecentExtraEmojis();
                const allShown = fixed.concat(recentExtra);
                const reactionBtn = r =>
                    `<button type="button" data-chat-reaction="${r}" class="${msg.reaction === r ? 'active' : ''}" aria-label="React ${r}">${r}</button>`;
                const fixedRowHtml = fixed.map(reactionBtn).join('');
                const recentRowHtml = recentExtra.map(reactionBtn).join('');
                let actionsHtml = '';
                /* Replying to / editing a message needs its real
                   database id — a message that hasn't finished its
                   round trip yet is still using a local "temp-"
                   placeholder id, so those two actions are hidden until
                   it's confirmed (usually under a second). Everything
                   else about it still works fine in the meantime. */
                const confirmed = !String(msg.id).startsWith('temp-');
                if (confirmed) actionsHtml += `<button type="button" data-action="reply">↩️ Reply</button>`;
                if (msg.content_text) actionsHtml +=
                    `<button type="button" data-action="copy">📋 Copy message</button>`;
                actionsHtml += `<button type="button" data-action="select">☑️ Select messages</button>`;
                actionsHtml += `<button type="button" data-action="pin">${msg.pinned ? '📌 Unpin' : '⭐ Pin / star this'}</button>`;
                if (confirmed && mine && msg.content_text && !msg.voice_url && !msg.image_url && (Date.now() -
                        new Date(msg.created_at).getTime()) < CHAT_EDIT_WINDOW_MS) {
                    actionsHtml += `<button type="button" data-action="edit">✏️ Edit</button>`;
                }
                actionsHtml += `<button type="button" data-action="delete-me">🗑️ Delete for me</button>`;
                if (mine) actionsHtml +=
                    `<button type="button" data-action="delete-everyone">🗑️ Delete for everyone</button>`;
                chatPinMenu.innerHTML =
                    `<div class="chat-msg-menu-reactions chat-msg-menu-reactions-fixed${recentExtra.length ? ' has-recent' : ''}">${fixedRowHtml}${customEmojiPickerHtml(msg.reaction, allShown)}</div>${recentExtra.length ? `<div class="chat-msg-menu-reactions chat-msg-menu-reactions-recent">${recentRowHtml}</div>` : ''}<div class="chat-msg-menu-actions">${actionsHtml}</div>`;
                chatPinMenu.classList.remove('hidden');
                positionChatPinMenu(row, mine);
                const customInput = chatPinMenu.querySelector('.reaction-plus-input');
                if (customInput) {
                    customInput.addEventListener('click', e => e.stopPropagation());
                    customInput.addEventListener('input', async() => {
                        const val = customInput.value.trim();
                        customInput.value = '';
                        customInput.blur();
                        if (val) await applyChatReaction(msg, val);
                    });
                }
                const customBtn = chatPinMenu.querySelector('.reaction-plus-btn');
                if (customBtn) customBtn.addEventListener('click', async(e) => {
                    e.stopPropagation();
                    if (msg.reaction && !allShown.includes(msg.reaction)) await applyChatReaction(msg, msg.reaction);
                });
            }

            function positionChatPinMenu(row, mine) {
                const rowRect = row.getBoundingClientRect();
                const menuRect = chatPinMenu.getBoundingClientRect();
                let left = mine ? rowRect.left - menuRect.width - 10 : rowRect.right + 10;
                if (left < 8) left = Math.max(8, rowRect.left);
                if (left + menuRect.width > window.innerWidth - 8) left = window.innerWidth - menuRect.width - 8;
                let top = rowRect.top - 6;
                if (top + menuRect.height > window.innerHeight - 8) top = window.innerHeight - menuRect.height - 8;
                if (top < 8) top = 8;
                chatPinMenu.style.left = Math.max(8, left) + 'px';
                chatPinMenu.style.top = top + 'px';
            }

            function closeChatPinMenu() {
                chatPinMenu.classList.add('hidden');
                chatPinMenu.innerHTML = '';
                chatPinTarget = null;
                chatPinTargetRow = null;
            }
            /* Defensive: stop the outside-click-closes listener below from
               ever seeing clicks that originate inside the menu, instead
               of relying solely on a contains() check (which is what let
               stray clicks inside the dropdown close the whole thing
               before — see the capture-phase note further down too). */
            chatPinMenu.addEventListener('click', (e) => e.stopPropagation());
            document.addEventListener('click', (e) => {
                if (chatPinMenu.contains(e.target)) return;
                closeChatPinMenu();
            });

            const CHAT_DELETE_UNDO_MS = 5000;

            async function chatDeleteForMe(msg) {
                const idx = chatData.findIndex(m => m.id === msg.id);
                chatData = chatData.filter(m => m.id !== msg.id);
                renderChatMessages();
                updateChatBadge();
                let undone = false;
                const timer = setTimeout(async() => {
                    if (undone || !supabase) return;
                    const myCol = `deleted_for_${myFieldSuffix()}`;
                    const otherCol = `deleted_for_${otherLetter().toLowerCase()}`;
                    const otherAlreadyDeleted = !!msg[otherCol];
                    try {
                        if (otherAlreadyDeleted) {
                            if (msg.image_path) await supabase.storage.from(CHAT_BUCKET).remove([msg.image_path]);
                            if (msg.voice_path) await supabase.storage.from(VOICE_BUCKET).remove([msg.voice_path]);
                            await supabase.from(CHAT_TABLE).delete().eq('id', msg.id);
                        } else {
                            await supabase.from(CHAT_TABLE).update({ [myCol]: true }).eq('id', msg.id);
                        }
                    } catch (e) { console.error('Could not delete message:', e); }
                }, CHAT_DELETE_UNDO_MS);
                showToast('Message deleted.', {
                    actionLabel: 'Undo',
                    duration: CHAT_DELETE_UNDO_MS,
                    onAction: () => {
                        undone = true;
                        clearTimeout(timer);
                        chatData.splice(Math.min(idx, chatData.length), 0, msg);
                        renderChatMessages();
                        updateChatBadge();
                    }
                });
            }

            async function chatDeleteForEveryone(msg) {
                const idx = chatData.findIndex(m => m.id === msg.id);
                chatData = chatData.filter(m => m.id !== msg.id);
                renderChatMessages();
                updateChatBadge();
                let undone = false;
                const timer = setTimeout(async() => {
                    if (undone || !supabase) return;
                    try {
                        if (msg.image_path) await supabase.storage.from(CHAT_BUCKET).remove([msg.image_path]);
                        if (msg.voice_path) await supabase.storage.from(VOICE_BUCKET).remove([msg.voice_path]);
                        await supabase.from(CHAT_TABLE).delete().eq('id', msg.id);
                    } catch (e) { console.error('Could not delete message:', e); }
                }, CHAT_DELETE_UNDO_MS);
                showToast('Message deleted for everyone.', {
                    actionLabel: 'Undo',
                    duration: CHAT_DELETE_UNDO_MS,
                    onAction: () => {
                        undone = true;
                        clearTimeout(timer);
                        chatData.splice(Math.min(idx, chatData.length), 0, msg);
                        renderChatMessages();
                        updateChatBadge();
                    }
                });
            }

            async function applyChatReaction(msg, r) {
                const newReaction = msg.reaction === r ? null : r;
                msg.reaction = newReaction;
                if (newReaction) pushChatRecentEmoji(newReaction);
                renderChatMessages();
                closeChatPinMenu();
                if (!supabase) return;
                try {
                    const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                    await supabase.from(CHAT_TABLE).update({ reaction: vaultReady ? await window.vaultEncryptText(
                        newReaction) : newReaction }).eq('id', msg.id);
                } catch (err) { console.error('Could not save reaction:', err); }
            }

            /* ─── Reply / edit compose context ─── */
            function refreshChatComposeContext() {
                if (chatEditTarget) {
                    chatComposeContext.classList.remove('hidden');
                    chatComposeContext.classList.add('editing');
                    chatComposeContextLabel.textContent = 'Editing message';
                    chatComposeContextText.textContent = chatMessagePreview(chatEditTarget);
                } else if (chatReplyTarget) {
                    chatComposeContext.classList.remove('hidden');
                    chatComposeContext.classList.remove('editing');
                    chatComposeContextLabel.textContent = `Replying to ${chatReplyTarget.sender === myLetter() ? 'yourself' : otherLetter()}`;
                    chatComposeContextText.textContent = chatMessagePreview(chatReplyTarget);
                } else {
                    chatComposeContext.classList.add('hidden');
                }
            }
            function startChatReply(msg) {
                chatEditTarget = null;
                chatReplyTarget = msg;
                refreshChatComposeContext();
                chatTextInput.focus();
            }
            function cancelChatReply() {
                chatReplyTarget = null;
                refreshChatComposeContext();
            }
            function startChatEdit(msg) {
                chatReplyTarget = null;
                chatEditTarget = msg;
                chatTextInput.value = msg.content_text || '';
                resizeChatTextInput();
                refreshChatComposeContext();
                chatTextInput.focus();
            }
            function cancelChatEdit() {
                chatEditTarget = null;
                chatTextInput.value = '';
                resizeChatTextInput();
                refreshChatComposeContext();
            }
            chatComposeContextCancel.addEventListener('click', () => {
                if (chatEditTarget) cancelChatEdit();
                else cancelChatReply();
            });

            /* ─── In-chat search ───
               Client-side over the already-loaded chatData (this chat's
               history is small enough that there's no need for a server
               round trip). Matches are collected in chronological order;
               next/prev just walks the array and re-renders so the
               active hit gets the brighter highlight, then scrolls it
               into view. */
            function chatComputeSearchMatches() {
                const q = chatSearchQuery.trim().toLowerCase();
                if (!q) return [];
                return chatData.filter(m => m.content_text && m.content_text.toLowerCase().includes(q)).map(m => m
                    .id);
            }
            function updateChatSearchCount() {
                chatSearchCount.textContent = chatSearchMatches.length ?
                    `${chatSearchIndex + 1}/${chatSearchMatches.length}` :
                    (chatSearchQuery.trim() ? '0/0' : '');
            }
            function chatScrollToActiveMatch() {
                if (chatSearchIndex < 0 || !chatSearchMatches.length) return;
                const id = chatSearchMatches[chatSearchIndex];
                const row = chatMessagesEl.querySelector(`.chat-bubble-row[data-id="${CSS.escape(String(id))}"]`);
                if (row) row.scrollIntoView({ block: 'center', behavior: 'smooth' });
            }
            function runChatSearch() {
                chatSearchQuery = chatSearchInput.value;
                chatSearchMatches = chatComputeSearchMatches();
                chatSearchIndex = chatSearchMatches.length ? 0 : -1;
                updateChatSearchCount();
                renderChatMessages();
                chatScrollToActiveMatch();
            }
            function chatSearchStep(dir) {
                if (!chatSearchMatches.length) return;
                chatSearchIndex = (chatSearchIndex + dir + chatSearchMatches.length) % chatSearchMatches.length;
                updateChatSearchCount();
                renderChatMessages();
                chatScrollToActiveMatch();
            }
            function openChatSearch() {
                chatSearchOpen = true;
                chatSearchBtn.classList.add('active');
                chatSearchBar.classList.remove('hidden');
                if (chatSelectMode) exitChatSelectMode();
                chatSearchInput.value = '';
                chatSearchQuery = '';
                chatSearchMatches = [];
                chatSearchIndex = -1;
                updateChatSearchCount();
                setTimeout(() => chatSearchInput.focus(), 50);
            }
            function closeChatSearch() {
                chatSearchOpen = false;
                chatSearchBtn.classList.remove('active');
                chatSearchBar.classList.add('hidden');
                chatSearchQuery = '';
                chatSearchMatches = [];
                chatSearchIndex = -1;
                renderChatMessages();
            }
            chatSearchBtn.addEventListener('click', () => {
                if (chatSearchOpen) closeChatSearch();
                else openChatSearch();
            });
            chatSearchClose.addEventListener('click', closeChatSearch);
            let chatSearchDebounce = null;
            chatSearchInput.addEventListener('input', () => {
                clearTimeout(chatSearchDebounce);
                chatSearchDebounce = setTimeout(runChatSearch, 150);
            });
            chatSearchInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') { e.preventDefault();
                    chatSearchStep(e.shiftKey ? -1 : 1); }
                else if (e.key === 'Escape') closeChatSearch();
            });
            chatSearchPrev.addEventListener('click', () => chatSearchStep(-1));
            chatSearchNext.addEventListener('click', () => chatSearchStep(1));

            chatPinMenu.addEventListener('click', async(e) => {
                if (!chatPinTarget || !supabase) return;
                const msg = chatPinTarget;
                const reactBtn = e.target.closest('[data-chat-reaction]');
                if (reactBtn) {
                    await applyChatReaction(msg, reactBtn.dataset.chatReaction);
                    return;
                }
                const actionBtn = e.target.closest('[data-action]');
                if (!actionBtn) return;
                const action = actionBtn.dataset.action;
                if (action === 'copy') {
                    closeChatPinMenu();
                    if (!msg.content_text) return;
                    try { await navigator.clipboard.writeText(msg.content_text);
                        showToast('Copied ♡'); } catch (err) { showToast("Couldn't copy that.", { type: 'error' }); }
                } else if (action === 'reply') {
                    closeChatPinMenu();
                    startChatReply(msg);
                } else if (action === 'edit') {
                    closeChatPinMenu();
                    startChatEdit(msg);
                } else if (action === 'pin') {
                    const newPinned = !msg.pinned;
                    msg.pinned = newPinned;
                    renderChatMessages();
                    closeChatPinMenu();
                    try {
                        await supabase.from(CHAT_TABLE).update({ pinned: newPinned }).eq('id', msg.id);
                    } catch (err) { console.error('Could not update pin:', err); }
                } else if (action === 'select') {
                    closeChatPinMenu();
                    enterChatSelectMode(msg.id);
                } else if (action === 'delete-me') {
                    closeChatPinMenu();
                    await chatDeleteForMe(msg);
                } else if (action === 'delete-everyone') {
                    closeChatPinMenu();
                    await chatDeleteForEveryone(msg);
                }
            });

            // Applied at every entry point a chat row can arrive through
            // (initial load, realtime insert/broadcast, realtime update)
            // so chatData always holds decrypted, render-ready rows no
            // matter which path a given message came in on. Signs its
            // own image_path individually — batching signed-url creation
            // across many rows in one call turned out to be unreliable,
            // so every loader site-wide just signs one path at a time.
            async function decryptChatRow(row) {
                if (!row) return row;
                row.content_text = await window.resolveDecryptedText(row.content_text);
                row.reaction = await window.resolveDecryptedText(row.reaction);
                row.reply_preview_text = await window.resolveDecryptedText(row.reply_preview_text);
                if (row.image_url || row.image_path) {
                    let sourceUrl = row.image_url;
                    if (row.image_path && supabase) {
                        const resolved = await resolveCachedMediaUrl(row.image_path, async () => {
                            try {
                                const { data: signed } = await supabase.storage.from(CHAT_BUCKET)
                                    .createSignedUrl(row.image_path, SIGNED_URL_TTL);
                                if (!signed || !signed.signedUrl) return null;
                                let out = signed.signedUrl;
                                if (typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey()) {
                                    try {
                                        out = await window.decryptToObjectUrl(out, window.mimeFromPath(
                                            row.image_path, false));
                                    } catch (err) { /* not (yet) encrypted — leave the signed URL as-is */ }
                                }
                                return out;
                            } catch (signErr) { return null; /* fall back to the legacy image_url below */ }
                        });
                        row.image_url = resolved || sourceUrl;
                    } else {
                        row.image_url = sourceUrl;
                    }
                }
                return row;
            }

            async function loadChatMessages() {
                if (!supabase) return;
                try {
                    const nowIso = new Date().toISOString();
                    const { data, error } = await supabase.from(CHAT_TABLE).select('*').eq('chat_id', CHAT_ID).or(
                        `pinned.eq.true,expires_at.is.null,expires_at.gt.${nowIso}`).eq(
                        `deleted_for_${myFieldSuffix()}`, false).order('created_at', { ascending: true });
                    if (error) throw error;
                    const rows = data || [];
                    const results = await mapWithConcurrency(rows, 6, async (row) => {
                        try {
                            return await decryptChatRow(row);
                        } catch (rowErr) {
                            console.error('Could not decrypt a chat row', row && row.id, rowErr);
                            return null;
                        }
                    });
                    chatData = results.filter(Boolean);
                    renderChatMessages();
                    updateChatBadge();
                } catch (err) { console.error('Could not load chat:', err); }
            }

            /* This table already auto-sets expires_at on insert and has
               its own server-side job that deletes expired rows (see
               the chat_set_expires_at / chat_delete_expired_messages
               functions), so there's no client-side sweep to run here —
               it would only fight with that. We just make sure any
               image/voice files left behind by rows the server already
               deleted eventually get cleared out. */
            async function cleanupExpiredChat() {
                if (!supabase) return;
                try {
                    const nowIso = new Date().toISOString();
                    const { data, error } = await supabase.from(CHAT_TABLE).select(
                        'id, image_path, voice_path').eq('chat_id', CHAT_ID).eq('pinned', false).lt('expires_at',
                        nowIso);
                    if (error || !data || !data.length) return;
                    const imgPaths = data.filter(r => r.image_path).map(r => r.image_path);
                    const voicePaths = data.filter(r => r.voice_path).map(r => r.voice_path);
                    if (imgPaths.length) await supabase.storage.from(CHAT_BUCKET).remove(imgPaths);
                    if (voicePaths.length) await supabase.storage.from(VOICE_BUCKET).remove(voicePaths);
                } catch (err) { console.error('Could not clean up old chat files:', err); }
            }

            // One-time migration for whatever chat messages happen to
            // exist at setup time — since this table already auto-expires
            // after 2 days, there's usually not much to migrate here
            // compared to the other features, but any messages currently
            // live still get covered.
            async function migrateChatToEncrypted(onProgress) {
                if (!supabase) return;
                const { data: rows, error } = await supabase.from(CHAT_TABLE).select('*').eq('chat_id', CHAT_ID);
                if (error) { console.error('Could not load chat messages to encrypt', error); return; }
                const list = rows || [];
                for (let i = 0; i < list.length; i++) {
                    const row = list[i];
                    if (onProgress) onProgress(i + 1, list.length);
                    try {
                        await migrateOneChatRow(row);
                    } catch (err) {
                        console.error('Could not encrypt chat row', row.id, err);
                    }
                }
            }
            async function migrateOneChatRow(row) {
                async function encryptStoredFile(bucket, path) {
                    if (!path) return;
                    const { data: urlData } = supabase.storage.from(bucket).getPublicUrl(path);
                    const res = await fetch(urlData.publicUrl);
                    const plainBytes = new Uint8Array(await res.arrayBuffer());
                    const encBytes = await window.vaultEncryptBytes(plainBytes);
                    const { error: upErr } = await supabase.storage.from(bucket).update(path, new Blob([encBytes], {
                        type: 'application/octet-stream' }), { contentType: 'application/octet-stream' });
                    if (upErr) throw upErr;
                }
                await encryptStoredFile(CHAT_BUCKET, row.image_path);
                await encryptStoredFile(VOICE_BUCKET, row.voice_path);

                const updates = {};
                if (row.content_text) updates.content_text = await window.vaultEncryptText(row.content_text);
                if (row.reaction) updates.reaction = await window.vaultEncryptText(row.reaction);
                if (row.reply_preview_text) updates.reply_preview_text = await window.vaultEncryptText(
                    row.reply_preview_text);
                if (Object.keys(updates).length) {
                    const { error: updErr } = await supabase.from(CHAT_TABLE).update(updates).eq('id', row.id);
                    if (updErr) throw updErr;
                }
            }
            window.migrateChatToEncrypted = migrateChatToEncrypted;


            /* Two delivery paths run side by side:
               - `broadcast` is a plain WebSocket message we fire the
                 instant our own insert succeeds — it reaches the other
                 tab in well under what postgres_changes needs, since
                 that path waits on the database's write-ahead log
                 before Supabase notices the row and replays it out.
               - `postgres_changes` stays subscribed as the durable
                 fallback (covers reactions/pins/deletes too, and
                 catches anything the broadcast missed, e.g. a dropped
                 connection). Both paths dedupe against chatData by id,
                 so whichever arrives first wins and the other is a
                 no-op. */
            async function chatIngestIncoming(row, myDeletedCol) {
                if (!row || row.chat_id !== CHAT_ID || row[myDeletedCol]) return;
                if (chatData.some(m => String(m.id) === String(row.id))) return;
                await decryptChatRow(row);
                chatData.push(row);
                renderChatMessages();
                updateChatBadge();
                if (chatOpen && row.sender === otherLetter()) markChatSeen();
                if (row.sender === otherLetter()) haptic(8);
            }

            function startChatRealtime() {
                if (!supabase || chatChannelStarted) return;
                chatChannelStarted = true;
                const myDeletedCol = `deleted_for_${myFieldSuffix()}`;
                chatRealtimeChannel = supabase.channel('chat-messages-live')
                    .on('broadcast', { event: 'new_message' }, (payload) => {
                        chatIngestIncoming(payload.payload, myDeletedCol);
                    })
                    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: CHAT_TABLE }, (payload) => {
                        chatIngestIncoming(payload.new, myDeletedCol);
                    })
                    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: CHAT_TABLE }, async (payload) => {
                        if (payload.new.chat_id !== CHAT_ID || payload.new[myDeletedCol]) {
                            chatData = chatData.filter(m => m.id !== payload.new.id);
                        } else {
                            const idx = chatData.findIndex(m => m.id === payload.new.id);
                            const updated = await decryptChatRow(payload.new);
                            if (idx !== -1) chatData[idx] = updated;
                            else chatData.push(updated);
                        }
                        renderChatMessages();
                        updateChatBadge();
                    })
                    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: CHAT_TABLE }, (payload) => {
                        chatData = chatData.filter(m => m.id !== payload.old.id);
                        renderChatMessages();
                        updateChatBadge();
                    })
                    .subscribe();
            }
            let chatChannelStarted = false;

            async function markChatSeen() {
                if (!supabase || !getIdentity()) return;
                const unseenIds = chatData.filter(m => m.recipient === myLetter() && !m.read_by_recipient).map(m =>
                    m.id);
                if (!unseenIds.length) return;
                unseenIds.forEach(id => { const m = chatData.find(x => x.id === id);
                    if (m) m.read_by_recipient = true; });
                updateChatBadge();
                try {
                    await supabase.from(CHAT_TABLE).update({ read_by_recipient: true }).in('id', unseenIds);
                } catch (e) { console.error('Could not mark chat seen:', e); }
            }

            /* ─── Chat panel: position + size are fully JS-driven (not
               CSS classes) so it can be dragged and resized freely, then
               remembered for next time. */
            const CHAT_PANEL_POS_KEY = 'ourLittleUniverseChatPanelRect';
            const CHAT_PANEL_MIN_W = 300;
            const CHAT_PANEL_MIN_H = 400;
            let chatPanelPreFullscreen = null;

            function chatPanelDefaultSize() {
                return {
                    w: Math.min(360, window.innerWidth * .9),
                    h: Math.min(480, window.innerHeight * .68)
                };
            }
            function loadChatPanelRect() {
                try {
                    const saved = JSON.parse(localStorage.getItem(CHAT_PANEL_POS_KEY) || 'null');
                    if (saved && ['left', 'top', 'w', 'h'].every(k => typeof saved[k] === 'number')) return saved;
                } catch (e) {}
                return null;
            }
            function saveChatPanelRect(left, top, w, h) {
                try { localStorage.setItem(CHAT_PANEL_POS_KEY, JSON.stringify({ left, top, w, h })); } catch (e) {}
            }
            function clampChatPanelRect(left, top, w, h) {
                w = Math.max(CHAT_PANEL_MIN_W, Math.min(w, window.innerWidth - 16));
                h = Math.max(CHAT_PANEL_MIN_H, Math.min(h, window.innerHeight - 16));
                left = Math.max(8, Math.min(left, window.innerWidth - w - 8));
                top = Math.max(8, Math.min(top, window.innerHeight - h - 8));
                return { left, top, w, h };
            }
            function applyChatPanelRect(left, top, w, h) {
                chatPanel.style.left = left + 'px';
                chatPanel.style.top = top + 'px';
                chatPanel.style.width = w + 'px';
                chatPanel.style.height = h + 'px';
            }
            function positionChatPanelForOpen() {
                const saved = loadChatPanelRect();
                if (saved) { const r = clampChatPanelRect(saved.left, saved.top, saved.w, saved.h);
                    applyChatPanelRect(r.left, r.top, r.w, r.h);
                    return; }
                const { w, h } = chatPanelDefaultSize();
                const side = (chatFabBtn.dataset.side === 'right') ? 'right' : 'left';
                const top = Math.max(8, (window.innerHeight - h) / 2);
                const margin = Math.max(20, window.innerWidth * .04);
                const left = side === 'right' ? window.innerWidth - w - margin : margin;
                const r = clampChatPanelRect(left, top, w, h);
                applyChatPanelRect(r.left, r.top, r.w, r.h);
            }

            /* ─── Body scroll lock ───
               `overflow:hidden` on <body> alone stops WHEEL scrolling
               but many mobile WebViews (including the in-app
               content:// viewer) keep honouring touch-drag scrolling
               on the page underneath a modal anyway — which is why
               the page (and its background Polaroids) visibly kept
               scrolling behind the "fixed" chat panel. Pinning the
               body itself to position:fixed at its current scroll
               offset — the standard workaround for this — blocks that
               unconditionally, on every engine, and we restore the
               exact scroll position on close. */
            let chatScrollLockY = 0;
            function lockBodyScroll() {
                chatScrollLockY = window.scrollY || window.pageYOffset || 0;
                document.body.style.position = 'fixed';
                document.body.style.top = -chatScrollLockY + 'px';
                document.body.style.left = '0';
                document.body.style.right = '0';
                document.body.style.width = '100%';
                document.body.style.overflow = 'hidden';
            }
            function unlockBodyScroll() {
                document.body.style.position = '';
                document.body.style.top = '';
                document.body.style.left = '';
                document.body.style.right = '';
                document.body.style.width = '';
                document.body.style.overflow = '';
                window.scrollTo(0, chatScrollLockY);
            }

            function openChatPanel() {
                chatOpen = true;
                chatPanel.classList.remove('fullscreen');
                chatPanelExpand.textContent = '⛶';
                chatPanelExpand.setAttribute('aria-label', 'Expand to full screen');
                chatPanelExpand.title = 'Full screen';
                /* Set the final position/size FIRST, while still hidden
                   (opacity 0) — then reveal on the next frame so the fade
                   + pop-in transition animates cleanly from that exact
                   spot instead of the panel jumping there mid-fade. */
                positionChatPanelForOpen();
                requestAnimationFrame(() => chatPanel.classList.remove('hidden'));
                lockBodyScroll();
                if (!chatLoaded) { chatLoaded = true;
                    loadChatMessages();
                    cleanupExpiredChat(); }
                startChatRealtime();
                updateChatPresenceUI();
                markChatSeen();
                setTimeout(() => chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight, 60);
                openBackable('chat', closeChatPanel);
            }

            function closeChatPanel() {
                chatOpen = false;
                chatPanel.classList.add('hidden');
                unlockBodyScroll();
                if (chatSelectMode) exitChatSelectMode();
                if (chatSearchOpen) closeChatSearch();
                closeChatPinMenu();
                stopChatTyping();
                chatPanelPreKeyboardRect = null;
            }

            chatPanelClose.addEventListener('click', () => backableClose('chat'));

            /* ─── Chat wallpaper ───
               Its own storage key — entirely independent of the two
               site-wide wallpapers (glass/normal). Applied to
               #chatWallpaperLayer, a position:absolute layer that
               fills whatever size the chat panel currently is (see
               .chat-panel-wallpaper-layer CSS), so dragging/resizing/
               fullscreen-toggling the panel just resizes it via normal
               layout — nothing to recalculate, nothing to glitch. */
            const CHAT_WALLPAPER_KEY = 'mw_chat_wallpaper';
            function applyChatWallpaper(dataUrl) {
                if (!chatWallpaperLayer) return;
                chatWallpaperLayer.style.backgroundImage = dataUrl ? `url("${dataUrl}")` : '';
            }
            applyChatWallpaper(localStorage.getItem(CHAT_WALLPAPER_KEY));

            /* Double-tap the wallpaper button to toggle between the
               normal dimmed look and a "full glow" (undimmed) one — a
               separate preference from the wallpaper image itself, so
               it's remembered independently. */
            const CHAT_WALLPAPER_GLOW_KEY = 'mw_chat_wallpaper_glow';
            function applyChatWallpaperGlow(full) {
                if (!chatWallpaperLayer) return;
                chatWallpaperLayer.classList.toggle('full-glow', !!full);
            }
            applyChatWallpaperGlow(localStorage.getItem(CHAT_WALLPAPER_GLOW_KEY) === '1');
            function toggleChatWallpaperGlow() {
                const next = !chatWallpaperLayer.classList.contains('full-glow');
                applyChatWallpaperGlow(next);
                localStorage.setItem(CHAT_WALLPAPER_GLOW_KEY, next ? '1' : '0');
                if (typeof haptic === 'function') haptic(10);
                if (typeof showToast === 'function') showToast(next ? 'Wallpaper: full glow ✨' :
                    'Wallpaper: dimmed');
            }
            wireWallpaperButton(chatWallpaperBtn, chatWallpaperFileInput, () => CHAT_WALLPAPER_KEY,
                applyChatWallpaper, null, null, toggleChatWallpaperGlow);

            chatPanelExpand.addEventListener('click', () => {
                const goingFull = !chatPanel.classList.contains('fullscreen');
                if (goingFull) {
                    const rect = chatPanel.getBoundingClientRect();
                    chatPanelPreFullscreen = { left: rect.left, top: rect.top, w: rect.width, h: rect.height };
                    chatPanel.classList.add('fullscreen');
                    applyChatPanelRect(0, 0, window.innerWidth, window.innerHeight);
                } else {
                    chatPanel.classList.remove('fullscreen');
                    let back = chatPanelPreFullscreen;
                    if (!back) { const { w, h } = chatPanelDefaultSize();
                        back = { left: (window.innerWidth - w) / 2, top: (window.innerHeight - h) / 2, w, h }; }
                    const r = clampChatPanelRect(back.left, back.top, back.w, back.h);
                    applyChatPanelRect(r.left, r.top, r.w, r.h);
                    saveChatPanelRect(r.left, r.top, r.w, r.h);
                }
                chatPanelExpand.textContent = goingFull ? '–' : '⛶';
                chatPanelExpand.setAttribute('aria-label', goingFull ? 'Minimize chat' : 'Expand to full screen');
                chatPanelExpand.title = goingFull ? 'Minimize' : 'Full screen';
            });

            /* Drag-to-move via the little handle bar at the top. */
            let chatPanelDragging = false,
                chatPanelDragStartX = 0,
                chatPanelDragStartY = 0,
                chatPanelStartLeft = 0,
                chatPanelStartTop = 0,
                chatPanelDragPointerId = null;
            chatPanelDragHandle.addEventListener('pointerdown', (e) => {
                if (chatPanel.classList.contains('fullscreen')) return;
                chatPanelDragging = true;
                chatPanelDragPointerId = e.pointerId;
                chatPanelDragStartX = e.clientX;
                chatPanelDragStartY = e.clientY;
                const rect = chatPanel.getBoundingClientRect();
                chatPanelStartLeft = rect.left;
                chatPanelStartTop = rect.top;
                chatPanel.classList.add('dragging');
                try { chatPanelDragHandle.setPointerCapture(e.pointerId); } catch (err) {}
            });
            chatPanelDragHandle.addEventListener('pointermove', (e) => {
                if (!chatPanelDragging) return;
                const dx = e.clientX - chatPanelDragStartX,
                    dy = e.clientY - chatPanelDragStartY;
                const w = chatPanel.offsetWidth,
                    h = chatPanel.offsetHeight;
                const r = clampChatPanelRect(chatPanelStartLeft + dx, chatPanelStartTop + dy, w, h);
                applyChatPanelRect(r.left, r.top, r.w, r.h);
            });
            function chatPanelDragEnd() {
                if (!chatPanelDragging) return;
                chatPanelDragging = false;
                chatPanel.classList.remove('dragging');
                const rect = chatPanel.getBoundingClientRect();
                saveChatPanelRect(rect.left, rect.top, rect.width, rect.height);
                if (chatPanelPreKeyboardRect) chatPanelPreKeyboardRect = { left: rect.left, top: rect.top, w: rect
                        .width, h: rect.height };
            }
            chatPanelDragHandle.addEventListener('pointerup', chatPanelDragEnd);
            chatPanelDragHandle.addEventListener('pointercancel', chatPanelDragEnd);

            /* Resize by dragging any of the 8 edge/corner handles. */
            chatPanel.querySelectorAll('.chat-resize-handle').forEach(handle => {
                const edge = handle.dataset.edge;
                let resizing = false,
                    startX = 0,
                    startY = 0,
                    startLeft = 0,
                    startTop = 0,
                    startW = 0,
                    startH = 0;
                handle.addEventListener('pointerdown', (e) => {
                    if (chatPanel.classList.contains('fullscreen')) return;
                    resizing = true;
                    startX = e.clientX;
                    startY = e.clientY;
                    const rect = chatPanel.getBoundingClientRect();
                    startLeft = rect.left;
                    startTop = rect.top;
                    startW = rect.width;
                    startH = rect.height;
                    chatPanel.classList.add('resizing');
                    try { handle.setPointerCapture(e.pointerId); } catch (err) {}
                    e.stopPropagation();
                });
                handle.addEventListener('pointermove', (e) => {
                    if (!resizing) return;
                    const dx = e.clientX - startX,
                        dy = e.clientY - startY;
                    let left = startLeft,
                        top = startTop,
                        w = startW,
                        h = startH;
                    if (edge.includes('e')) w = startW + dx;
                    if (edge.includes('s')) h = startH + dy;
                    if (edge.includes('w')) { w = startW - dx;
                        left = startLeft + dx; }
                    if (edge.includes('n')) { h = startH - dy;
                        top = startTop + dy; }
                    if (w < CHAT_PANEL_MIN_W) { if (edge.includes('w')) left = startLeft + (startW -
                            CHAT_PANEL_MIN_W);
                        w = CHAT_PANEL_MIN_W; }
                    if (h < CHAT_PANEL_MIN_H) { if (edge.includes('n')) top = startTop + (startH -
                            CHAT_PANEL_MIN_H);
                        h = CHAT_PANEL_MIN_H; }
                    const r = clampChatPanelRect(left, top, w, h);
                    applyChatPanelRect(r.left, r.top, r.w, r.h);
                });
                function resizeEnd() {
                    if (!resizing) return;
                    resizing = false;
                    chatPanel.classList.remove('resizing');
                    const rect = chatPanel.getBoundingClientRect();
                    saveChatPanelRect(rect.left, rect.top, rect.width, rect.height);
                    if (chatPanelPreKeyboardRect) chatPanelPreKeyboardRect = { left: rect.left, top: rect.top,
                        w: rect.width, h: rect.height };
                }
                handle.addEventListener('pointerup', resizeEnd);
                handle.addEventListener('pointercancel', resizeEnd);
            });

            /* Keep the panel on-screen if the window itself is resized. */
            window.addEventListener('resize', () => {
                if (!chatOpen || chatPanel.classList.contains('fullscreen')) return;
                const rect = chatPanel.getBoundingClientRect();
                const r = clampChatPanelRect(rect.left, rect.top, rect.width, rect.height);
                applyChatPanelRect(r.left, r.top, r.w, r.h);
            });

            /* Mobile on-screen keyboards shrink the visible area without
               shrinking window.innerHeight the same way, which is what
               made the panel ride up out of view with the newest
               messages hidden behind the keyboard. visualViewport
               reports the actual visible area, so we use that instead —
               re-fitting the panel (any size, popup or full screen)
               inside it and snapping straight back to the latest
               message every time the keyboard opens or closes — then
               putting it back exactly where it was once the keyboard
               closes again, instead of leaving it shrunk. */
            let chatPanelPreKeyboardRect = null;
            function keepChatPanelAboveKeyboard() {
                if (!chatOpen) return;
                const vv = window.visualViewport;
                const visibleH = vv ? vv.height : window.innerHeight;
                const keyboardOpen = visibleH < window.innerHeight - 80;

                if (chatPanel.classList.contains('fullscreen')) {
                    applyChatPanelRect(0, 0, window.innerWidth, visibleH);
                    chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
                    return;
                }

                if (keyboardOpen) {
                    if (!chatPanelPreKeyboardRect) {
                        const rect = chatPanel.getBoundingClientRect();
                        chatPanelPreKeyboardRect = { left: rect.left, top: rect.top, w: rect.width, h: rect
                            .height };
                    }
                    const base = chatPanelPreKeyboardRect;
                    let top = base.top,
                        h = base.h;
                    if (h > visibleH - 16) h = visibleH - 16;
                    if (top + h > visibleH - 8) top = Math.max(8, visibleH - h - 8);
                    applyChatPanelRect(base.left, top, base.w, h);
                } else if (chatPanelPreKeyboardRect) {
                    const r = clampChatPanelRect(chatPanelPreKeyboardRect.left, chatPanelPreKeyboardRect.top,
                        chatPanelPreKeyboardRect.w, chatPanelPreKeyboardRect.h);
                    applyChatPanelRect(r.left, r.top, r.w, r.h);
                    chatPanelPreKeyboardRect = null;
                }
                chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
            }
            if (window.visualViewport) {
                window.visualViewport.addEventListener('resize', keepChatPanelAboveKeyboard);
            }
            /* The composer used to be a single-line <input>, which just
               scrolls text sideways once it overflows — you can't see
               what you already typed. It's now a <textarea> that grows
               with the message (up to ~5 lines, then scrolls inside
               itself), so the whole thing stays visible. Setting
               .value programmatically doesn't fire 'input', so every
               place that does that calls this afterward too. */
            function resizeChatTextInput() {
                chatTextInput.style.height = 'auto';
                chatTextInput.style.height = Math.min(chatTextInput.scrollHeight, 44) + 'px';
            }
            chatTextInput.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    chatInputForm.requestSubmit();
                }
            });
            chatTextInput.addEventListener('focus', () => {
                /* The keyboard animates in over ~150-300ms; re-fit once
                   it's actually settled rather than mid-animation. */
                setTimeout(keepChatPanelAboveKeyboard, 250);
                setTimeout(keepChatPanelAboveKeyboard, 450);
            });
            chatTextInput.addEventListener('blur', () => {
                setTimeout(keepChatPanelAboveKeyboard, 250);
                setTimeout(keepChatPanelAboveKeyboard, 450);
                stopChatTyping();
            });
            chatTextInput.addEventListener('input', () => {
                resizeChatTextInput();
                if (chatEditTarget) return; // editing an old message isn't "typing" a new one
                if (chatTextInput.value) startChatTyping();
                else stopChatTyping();
            });

            /* Tap anywhere outside the panel to close it — skipped in
               full screen (there's no "outside" to tap) and for clicks
               inside anything the panel spawns above itself (the
               message dropdown, the expanded voice player).
               IMPORTANT: this runs on the CAPTURE phase, not bubble.
               Several in-panel actions (selecting a row, picking a
               reaction) re-render the message list *before* bubbling
               reaches here — which detaches the original click target
               from the DOM and makes a bubble-phase `.contains()` check
               wrongly report "outside". Capture runs first, while the
               target is still attached, so the check is accurate. */
            document.addEventListener('click', (e) => {
                if (!chatOpen || chatPanel.classList.contains('fullscreen')) return;
                if (chatPanel.contains(e.target) || chatFabBtn.contains(e.target) || chatPinMenu.contains(e
                        .target)) return;
                // The dock's Chat button runs its own open/close toggle
                // (it has to — the fab has no click listener, only
                // pointerdown/up). Without this exclusion, this
                // capture-phase handler closes chat a tick before the
                // dock's own bubble-phase click handler runs, which then
                // sees "closed" and immediately reopens it — net effect,
                // chat looked like it never closed at all.
                const chatDockBtnEl = document.getElementById('navDockChat');
                if (chatDockBtnEl && chatDockBtnEl.contains(e.target)) return;
                const expandedOverlay = document.querySelector('.expanded-player-overlay');
                if (expandedOverlay && expandedOverlay.contains(e.target)) return;
                backableClose('chat');
            }, true);

            /* ─── Chat FAB: draggable, edge-snapping, auto-tucks-away ───
               Drag it anywhere; on release it settles to whichever side
               (left/right) it's closer to, peeking out a bit. If it's
               left untouched for 10s it tucks in further and fades so it
               never sits on top of what you're reading. A tap (no real
               movement) opens/closes the chat panel like before; a real
               drag never triggers that. Position is remembered per
               device via localStorage. */
            const CHAT_FAB_POS_KEY = 'ourLittleUniverseChatFabPos';
            const CHAT_FAB_REST_HIDDEN = .35; // fraction tucked behind the edge while "awake"
            const CHAT_FAB_IDLE_HIDDEN = .52; // fraction tucked behind the edge once idle (~half)
            const CHAT_FAB_MOVE_THRESHOLD = 6;
            let chatFabIdleTimer = null;

            function chatFabWidth() { return chatFabBtn.offsetWidth || 56; }

            function loadChatFabPos() {
                try {
                    const saved = JSON.parse(localStorage.getItem(CHAT_FAB_POS_KEY) || 'null');
                    if (saved && (saved.side === 'left' || saved.side === 'right') && typeof saved.topPct ===
                        'number') return saved;
                } catch (e) {}
                return { side: 'left', topPct: 62 };
            }

            function saveChatFabPos(side, topPct) {
                try { localStorage.setItem(CHAT_FAB_POS_KEY, JSON.stringify({ side, topPct })); } catch (e) {}
            }

            function applyChatFabPosition(side, topPx, idle) {
                const w = chatFabWidth();
                const hiddenPx = w * (idle ? CHAT_FAB_IDLE_HIDDEN : CHAT_FAB_REST_HIDDEN);
                const clampedTop = Math.max(8, Math.min(window.innerHeight - w - 8, topPx));
                chatFabBtn.style.top = clampedTop + 'px';
                if (side === 'left') { chatFabBtn.style.left = (-hiddenPx) + 'px';
                    chatFabBtn.style.right = 'auto'; } else { chatFabBtn.style.right = (-hiddenPx) + 'px';
                    chatFabBtn.style.left = 'auto'; }
                chatFabBtn.dataset.side = side;
                chatFabBtn.classList.toggle('idle', !!idle);
            }

            function scheduleChatFabIdle() {
                clearTimeout(chatFabIdleTimer);
                chatFabIdleTimer = setTimeout(() => {
                    const side = chatFabBtn.dataset.side || 'left';
                    applyChatFabPosition(side, parseFloat(chatFabBtn.style.top) || 0, true);
                }, 5000);
            }

            function wakeChatFab() {
                const side = chatFabBtn.dataset.side || 'left';
                applyChatFabPosition(side, parseFloat(chatFabBtn.style.top) || 0, false);
                scheduleChatFabIdle();
            }

            (function initChatFab() {
                const pos = loadChatFabPos();
                const topPx = (pos.topPct / 100) * window.innerHeight;
                applyChatFabPosition(pos.side, topPx, false);
                scheduleChatFabIdle();
            })();

            let chatFabDragging = false,
                chatFabMoved = false,
                chatFabStartX = 0,
                chatFabStartY = 0,
                chatFabStartTop = 0,
                chatFabPointerId = null;

            chatFabBtn.addEventListener('pointerdown', (e) => {
                chatFabDragging = true;
                chatFabMoved = false;
                chatFabPointerId = e.pointerId;
                chatFabStartX = e.clientX;
                chatFabStartY = e.clientY;
                chatFabStartTop = parseFloat(chatFabBtn.style.top) || 0;
                chatFabBtn.classList.add('dragging');
                clearTimeout(chatFabIdleTimer);
                chatFabBtn.classList.remove('idle');
                try { chatFabBtn.setPointerCapture(e.pointerId); } catch (err) {}
            });
            chatFabBtn.addEventListener('pointermove', (e) => {
                if (!chatFabDragging) return;
                const dx = e.clientX - chatFabStartX,
                    dy = e.clientY - chatFabStartY;
                if (!chatFabMoved && (Math.abs(dx) > CHAT_FAB_MOVE_THRESHOLD || Math.abs(dy) >
                        CHAT_FAB_MOVE_THRESHOLD)) chatFabMoved = true;
                if (!chatFabMoved) return;
                const w = chatFabWidth();
                const newTop = Math.max(8, Math.min(window.innerHeight - w - 8, chatFabStartTop + dy));
                chatFabBtn.style.top = newTop + 'px';
                if (e.clientX < window.innerWidth / 2) {
                    chatFabBtn.style.left = Math.max(-w * .2, Math.min(window.innerWidth - w, e.clientX - w / 2)) +
                        'px';
                    chatFabBtn.style.right = 'auto';
                } else {
                    chatFabBtn.style.right = Math.max(-w * .2, Math.min(window.innerWidth - w, window.innerWidth -
                        e.clientX - w / 2)) + 'px';
                    chatFabBtn.style.left = 'auto';
                }
            });
            chatFabBtn.addEventListener('pointerup', (e) => {
                if (!chatFabDragging) return;
                chatFabDragging = false;
                chatFabBtn.classList.remove('dragging');
                try { chatFabBtn.releasePointerCapture(chatFabPointerId); } catch (err) {}
                if (!chatFabMoved) {
                    if (chatOpen) backableClose('chat');
                    else openChatPanel();
                    wakeChatFab();
                    return;
                }
                const side = e.clientX < window.innerWidth / 2 ? 'left' : 'right';
                const top = parseFloat(chatFabBtn.style.top) || 0;
                chatFabBtn.style.transition = 'left .32s cubic-bezier(.3,.8,.3,1), right .32s cubic-bezier(.3,.8,.3,1), opacity .3s ease';
                applyChatFabPosition(side, top, false);
                saveChatFabPos(side, (top / window.innerHeight) * 100);
                setTimeout(() => { chatFabBtn.style.transition = ''; }, 340);
                scheduleChatFabIdle();
                haptic(10);
            });
            chatFabBtn.addEventListener('pointercancel', () => { chatFabDragging = false;
                chatFabBtn.classList.remove('dragging'); });
            chatFabBtn.addEventListener('pointerenter', wakeChatFab);

            chatAttachBtn.addEventListener('click', () => chatImageInput.click());
            chatImageInput.addEventListener('change', () => {
                const file = chatImageInput.files[0];
                if (!file) return;
                chatPendingImageFile = file;
                chatImagePreviewImg.src = URL.createObjectURL(file);
                chatImagePreview.classList.remove('hidden');
            });
            chatImagePreviewRemove.addEventListener('click', () => {
                chatPendingImageFile = null;
                chatImageInput.value = '';
                chatImagePreview.classList.add('hidden');
            });

            /* ─── Chat voice messages ───
               Reuses the same mini-recorder + voice-notes bucket the
               rest of the app already uses. Recording attaches as a
               pending clip (like a pending photo) that goes out with
               the next send. */
            createMiniVoiceRecorder({
                button: chatMicBtn,
                bucket: VOICE_BUCKET,
                maxSeconds: 120,
                onSaved: (voice) => {
                    chatPendingVoice = voice;
                    chatVoicePreviewPlayer.innerHTML = '';
                    chatVoicePreviewPlayer.appendChild(buildVoicePlayer(voice.url, 'caption', voice.path));
                    chatVoicePreview.classList.remove('hidden');
                }
            });
            chatVoicePreviewRemove.addEventListener('click', () => {
                if (chatPendingVoice && chatPendingVoice.path) supabase.storage.from(VOICE_BUCKET).remove([
                    chatPendingVoice.path]).catch(() => {});
                chatPendingVoice = null;
                chatVoicePreviewPlayer.innerHTML = '';
                chatVoicePreview.classList.add('hidden');
            });

            // Sending a message (via the "Go"/"Send" key on a mobile
            // keyboard) can make the browser blur the input as part of
            // that keypress before our submit handler even runs — the
            // keyboard then closes even though the person is clearly
            // still mid-conversation. Re-focusing right after handling
            // the send reopens/keeps it up; it stays open until they
            // actually tap away or back out of the chat.
            function keepChatKeyboardOpen() {
                requestAnimationFrame(() => {
                    if (document.activeElement !== chatTextInput) chatTextInput.focus({ preventScroll: true });
                });
            }
            chatInputForm.addEventListener('submit', async(e) => {
                e.preventDefault();
                if (!supabase || !getIdentity()) return;
                const text = chatTextInput.value.trim();

                /* ─── Editing an existing message: a plain update, no
                   new row, no reply/attachment handling. ─── */
                if (chatEditTarget) {
                    const editMsg = chatEditTarget;
                    if (!text) return;
                    chatEditTarget = null;
                    chatTextInput.value = '';
                    resizeChatTextInput();
                    refreshChatComposeContext();
                    stopChatTyping();
                    keepChatKeyboardOpen();
                    const prevText = editMsg.content_text;
                    const prevEdited = editMsg.edited_at;
                    editMsg.content_text = text;
                    editMsg.edited_at = new Date().toISOString();
                    renderChatMessages();
                    try {
                        const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                        await supabase.from(CHAT_TABLE).update({ content_text: vaultReady ? await window
                            .vaultEncryptText(text) : text, edited_at: editMsg.edited_at }).eq('id', editMsg.id);
                    } catch (err) {
                        console.error('Could not save the edit:', err);
                        editMsg.content_text = prevText;
                        editMsg.edited_at = prevEdited;
                        renderChatMessages();
                        showToast("Couldn't save that edit — try again?", { type: 'error' });
                    }
                    return;
                }

                const file = chatPendingImageFile;
                const voice = chatPendingVoice;
                if (!text && !file && !voice) return;
                const replyingTo = chatReplyTarget;
                chatTextInput.value = '';
                resizeChatTextInput();
                chatImagePreview.classList.add('hidden');
                chatPendingImageFile = null;
                chatImageInput.value = '';
                chatVoicePreviewPlayer.innerHTML = '';
                chatVoicePreview.classList.add('hidden');
                chatPendingVoice = null;
                chatReplyTarget = null;
                refreshChatComposeContext();
                stopChatTyping();
                keepChatKeyboardOpen();
                const plainReplyPreview = replyingTo ? chatMessagePreview(replyingTo).slice(0, 120) : null;
                const record = { chat_id: CHAT_ID, sender: myLetter(), recipient: otherLetter(), content_text: text ||
                        null, content_type: voice ? 'voice' : (file ? 'image' : 'text'), read_by_recipient: false };
                if (voice) { record.voice_url = voice.url;
                    record.voice_path = voice.path; }
                if (replyingTo) {
                    record.reply_to_id = replyingTo.id;
                    record.reply_preview_sender = replyingTo.sender;
                    record.reply_preview_text = plainReplyPreview;
                }
                // Optimistic local echo: show the bubble immediately
                // instead of waiting on a round trip to the database
                // and back through realtime — it's replaced in place
                // once the real row comes back (or removed if the send
                // fails). Stays plaintext throughout — it's built from
                // what we just typed, no round trip needed to know it.
                const tempId = `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
                const optimisticMsg = { ...record, id: tempId, created_at: new Date().toISOString(), pinned: false,
                    reaction: null, deleted_for_j: false, deleted_for_m: false,
                    image_url: file ? URL.createObjectURL(file) : null };
                chatData.push(optimisticMsg);
                renderChatMessages();
                try {
                    const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                    if (file) {
                        const ext = (file.name.split('.').pop() || 'jpg').toLowerCase();
                        const path = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`;
                        const { blob: uploadBlob, contentType } = await window.vaultEncryptBlobForUpload(file,
                            file.type || 'image/jpeg');
                        const { error: upErr } = await supabase.storage.from(CHAT_BUCKET).upload(path, uploadBlob, {
                            contentType });
                        if (upErr) throw upErr;
                        const { data: urlData } = supabase.storage.from(CHAT_BUCKET).getPublicUrl(path);
                        record.image_url = urlData.publicUrl;
                        record.image_path = path;
                    }
                    if (vaultReady) {
                        if (record.content_text) record.content_text = await window.vaultEncryptText(record.content_text);
                        if (record.reply_preview_text) record.reply_preview_text = await window.vaultEncryptText(
                            record.reply_preview_text);
                    }
                    const { data: inserted, error: insertErr } = await supabase.from(CHAT_TABLE).insert(record)
                        .select().single();
                    if (insertErr) throw insertErr;
                    /* Realtime (broadcast or postgres_changes) can beat this
                       insert's own HTTP response back — if that already
                       happened, the real row is sitting in chatData under
                       its real id while our optimistic placeholder is
                       still there under tempId. Swap the placeholder out
                       instead of also pushing `inserted`, or it renders
                       twice until the next reload. `inserted` reflects
                       what's actually stored (encrypted) — displayRow
                       keeps the server's real id/timestamps but our own
                       already-known plaintext text and the local image
                       preview, rather than re-fetching and decrypting
                       what this same request just encrypted. */
                    const displayRow = { ...inserted, content_text: text || null,
                        reply_preview_text: plainReplyPreview,
                        image_url: file ? optimisticMsg.image_url : inserted.image_url };
                    const idx = chatData.findIndex(m => m.id === tempId);
                    const alreadyDelivered = chatData.some(m => String(m.id) === String(inserted.id));
                    if (alreadyDelivered) {
                        if (idx !== -1) chatData.splice(idx, 1);
                    } else if (idx !== -1) {
                        chatData[idx] = displayRow;
                    } else {
                        chatData.push(displayRow);
                    }
                    renderChatMessages();
                    // The other tab decrypts this broadcast the same way
                    // it decrypts anything else arriving over realtime —
                    // see chatIngestIncoming.
                    if (chatRealtimeChannel) chatRealtimeChannel.send({ type: 'broadcast', event: 'new_message',
                        payload: inserted });
                } catch (err) {
                    console.error('Could not send message:', err);
                    chatData = chatData.filter(m => m.id !== tempId);
                    renderChatMessages();
                    // Put back what they typed (and the reply-context bar,
                    // if any) so a failed send doesn't lose the message —
                    // they can just hit send again instead of retyping.
                    if (text) { chatTextInput.value = text;
                        resizeChatTextInput(); }
                    if (replyingTo) { chatReplyTarget = replyingTo;
                        refreshChatComposeContext(); }
                    // Show the actual database error instead of a generic
                    // message — there's no console on a phone, so this is
                    // the only way to see what's really failing. A
                    // missing-column error usually means the
                    // 38_chat_reply_edit.sql migration hasn't reached
                    // this database yet (or Supabase's API schema cache
                    // hasn't picked it up — that can lag a minute or two
                    // behind the SQL editor even after "Success").
                    const detail = (err && (err.message || err.details || err.hint || err.code || '')) + '';
                    showToast(detail ? `Couldn't send: ${detail.slice(0, 140)}` : "Couldn't send that — try again?", {
                        type: 'error', duration: 8000 });
                }
            });

            document.addEventListener('visibilitychange', () => {
                if (document.hidden || !getIdentity()) return;
                // Mobile browsers often suspend JS (and the realtime
                // websocket with it) while the tab/app is backgrounded,
                // so coming back from a notification or app-switch can
                // otherwise show a stale chat until a manual reload.
                // Refetching here (and nav clouds, so bubbles aren't
                // stale either) closes that gap.
                if (chatLoaded) loadChatMessages();
                refreshNavClouds();
                if (chatOpen) markChatSeen();
            });

            let initialized = false;

            // getSession() does more than read the cached session — it's
            // also what triggers supabase-js's own "refresh if expired"
            // logic. Two situations both need this: a cold start where
            // the persisted session hasn't finished loading yet, and —
            // the one that was actually breaking image loads on mobile —
            // a tab that sat backgrounded long enough for its access
            // token to expire while the auto-refresh timer was frozen.
            // Either way, every storage call this page makes should be
            // able to assume a valid token, not hope for one.
            async function ensureFreshSession() {
                if (!supabase) return;
                try { await supabase.auth.getSession(); }
                catch (err) { console.error('Could not refresh session:', err); }
            }

            async function init() {
                if (initialized) return;
                initialized = true;
                await ensureFreshSession();
                if (!getIdentity()) showIdentityPicker();
                renderDaysTogether();
                buildAmbientHearts();
                loadSiteSettings();
                // Memories no longer wait for the signatures request; both run side by side.
                const signaturesDone = loadSignatures();
                loadPhotos();
                await signaturesDone;
                startPresence();
                startSettingsRealtime();
                startSignaturesRealtime();
                if (getIdentity()) { await loadNotifState();
                    refreshNavClouds();
                    chatLoaded = true;
                    loadChatMessages();
                    startChatRealtime();
                    cleanupExpiredChat();
                }
            }
            // A phone locking, or switching apps for a bit, backgrounds
            // this tab — which freezes supabase-js's own token-refresh
            // timer right along with everything else. Coming back to a
            // since-expired access token is exactly what was breaking
            // image loads on mobile (confirmed via the storage service's
            // own logs: signed-url requests that worked moments earlier
            // started failing right after a gap, for the same files).
            // Re-checking (and silently refreshing, if needed) the
            // session the moment the tab becomes visible again, then
            // re-loading whatever's on screen, closes that gap.
            let wasHidden = false;
            document.addEventListener('visibilitychange', async () => {
                if (document.hidden) { wasHidden = true;
                    return; }
                if (!wasHidden) return;
                wasHidden = false;
                await ensureFreshSession();
                loadPhotos();
                if (typeof loadDoodles === 'function') loadDoodles();
                if (getIdentity()) loadChatMessages();
            });
            setInterval(() => { if (!document.hidden && getIdentity()) refreshNavClouds(); }, 30 * 1000);

            /* Nav-cloud badges used to update only from that 3-minute
               poll above, so a partner's new note/doodle/mood/etc. could
               take up to 3 minutes to show up as a badge — which is what
               made notifications feel slow/delayed. Subscribing to
               realtime inserts/updates on the same tables the badges are
               computed from lets them refresh within a moment of the
               change actually happening; the interval above now only
               exists as a fallback in case a realtime event is missed
               (e.g. a brief disconnect), so it's been shortened too
               rather than removed outright. Debounced since a burst of
               several changes (e.g. a few doodle strokes) should still
               only trigger one refresh. */
            let navCloudsRefreshTimer = null;
            function scheduleNavCloudsRefresh() {
                clearTimeout(navCloudsRefreshTimer);
                navCloudsRefreshTimer = setTimeout(() => { if (getIdentity()) refreshNavClouds(); }, 400);
            }
            [NOTES_TABLE, DOODLES_TABLE, MOODS_TABLE, BUCKET_LIST_TABLE, CAPSULES_TABLE, TABLE, ANGER_LOG_TABLE]
                .forEach(table => {
                    supabase?.channel(`nav-clouds-${table}`)
                        .on('postgres_changes', { event: '*', schema: 'public', table }, scheduleNavCloudsRefresh)
                        .subscribe();
                });

            async function refreshNavClouds() {
                if (!supabase || !getIdentity()) return;
                const other = otherAuthorNum();
                const me = myAuthorNum();
                const checkTable = async(table, scope, verb) => {
                    try {
                        const { count, error } = await supabase.from(table).select('*', { count: 'exact', head: true
                            }).eq('author', other).gt('created_at', lastSeenFor(scope));
                        if (error) throw error;
                        const isNew = (count || 0) > 0;
                        if (isNew) showNavCloud(scope, otherLetter(), verb);
                        else hideNavCloud(scope);
                        return isNew;
                    } catch (e) { console.error(`Could not check ${scope} for a notification:`, e); return false; }
                };
                /* Like checkTable, but also checks whether your partner
                   responded (replied/reacted) to something YOU posted —
                   those rows have author = me, not author = other, so
                   they need their own query against responded_at rather
                   than created_at. If both happened, the response is
                   shown since it's the more actionable one. */
                const checkScope = async(table, scope, newVerb, responseVerb) => {
                    try {
                        const [newRes, respRes] = await Promise.all([
                            supabase.from(table).select('*', { count: 'exact', head: true }).eq('author', other).gt(
                                'created_at', lastSeenFor(scope)),
                            supabase.from(table).select('*', { count: 'exact', head: true }).eq('author', me).not(
                                'responded_at', 'is', null).gt('responded_at', lastSeenFor(scope))
                        ]);
                        if (newRes.error) throw newRes.error;
                        if (respRes.error) throw respRes.error;
                        const hasNew = (newRes.count || 0) > 0;
                        const hasResponse = (respRes.count || 0) > 0;
                        if (hasResponse) showNavCloud(scope, otherLetter(), responseVerb);
                        else if (hasNew) showNavCloud(scope, otherLetter(), newVerb);
                        else hideNavCloud(scope);
                        return hasNew || hasResponse;
                    } catch (e) { console.error(`Could not check ${scope} for a notification:`, e); return false; }
                };
                const [notesNew, doodlesNew, moodsNew, bucketNew, capsulesNew] = await Promise.all([
                    checkScope(NOTES_TABLE, 'notes', 'added a love note', 'replied to your note'),
                    checkScope(DOODLES_TABLE, 'doodles', 'added a doodle', 'responded to your doodle'),
                    checkTable(MOODS_TABLE, 'mood', 'added a mood'),
                    checkTable(BUCKET_LIST_TABLE, 'bucket', 'added a wish'),
                    checkTable(CAPSULES_TABLE, 'capsules', 'added a capsule'),
                    checkScope(TABLE, 'memories', 'added a picture', 'replied to your memory')
                ]);
                updateDoodleModeBadges();
                if (doodlesNew || moodsNew || bucketNew || capsulesNew) {
                    showNavCloud('little_things', otherLetter(), 'added a little thing');
                } else {
                    hideNavCloud('little_things');
                }

                try {
                    const otherW = otherLetter();
                    const meW = myLetter();
                    const [newRes, respRes] = await Promise.all([
                        supabase.from(ANGER_LOG_TABLE).select('id', { count: 'exact', head: true }).eq('who',
                            otherW).gt('created_at', lastSeenFor('fight')),
                        supabase.from(ANGER_LOG_TABLE).select('id', { count: 'exact', head: true }).eq('who',
                            meW).not('responded_at', 'is', null).gt('responded_at', lastSeenFor('fight'))
                    ]);
                    if (newRes.error) throw newRes.error;
                    if (respRes.error) throw respRes.error;
                    const hasNew = (newRes.count || 0) > 0;
                    const hasResponse = (respRes.count || 0) > 0;
                    const isNew = hasNew || hasResponse;
                    const btn = document.getElementById('breakGlassBtn');
                    if (btn) btn.classList.toggle('is-cracked', isNew);
                    if (hasResponse) showNavCloud('fight', otherW, 'left something to cool you off');
                    else if (hasNew) showNavCloud('fight', otherW, 'is angry, check out why');
                    else hideNavCloud('fight');
                } catch (e) { console.error('Could not check the fight log for a notification:', e); }
            }

            let lastIsMobile = window.innerWidth <= 480;
            let resizeTimer = null;
            window.addEventListener('resize', () => {
                clearTimeout(resizeTimer);
                resizeTimer = setTimeout(() => {
                    const nowIsMobile = window.innerWidth <= 480;
                    if (nowIsMobile !== lastIsMobile) { lastIsMobile = nowIsMobile;
                        if (initialized) render(); }
                }, 200);
            });

            /* Everything above is now defined, so it's safe to skip
               straight past the passcode gate if this browser session
               already unlocked it earlier (a plain refresh shouldn't
               make you re-enter the passcode — only actually closing the
               tab/browser does, since sessionStorage clears itself
               then). */
            if (sessionStorage.getItem(UNLOCK_SESSION_KEY) === '1') {
                unlockSite({ instant: true });
            }

            /* ─── Push notifications ───
               Lets each person opt in on their own device so the other
               person's messages can pop a system notification even when
               the tab/app is closed. Purely additive: if the browser
               doesn't support push, or permission is denied, chat keeps
               working exactly as before.
               This lives inside the main closure (not a separate IIFE)
               so it can see getIdentity/supabase/myAuthorNum/showToast. */
            const PUSH_TABLE = 'push_subscriptions';

            function urlBase64ToUint8Array(base64String) {
                const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
                const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
                const rawData = atob(base64);
                return Uint8Array.from([...rawData].map((c) => c.charCodeAt(0)));
            }

            function pushSupported() {
                return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
            }

            async function currentSubscription() {
                if (!pushSupported()) return null;
                const reg = await navigator.serviceWorker.ready;
                return reg.pushManager.getSubscription();
            }

            async function updateNotifBtnState() {
                const btn = document.getElementById('chatNotifBtn');
                if (!btn) return;
                if (!pushSupported()) { btn.classList.add('hidden'); return; }
                if (Notification.permission === 'denied') {
                    btn.textContent = '🔕';
                    btn.title = 'Notifications blocked — enable them in your browser/site settings';
                    return;
                }
                const sub = await currentSubscription();
                if (sub) {
                    btn.textContent = '🔔';
                    btn.title = 'Notifications on — tap to turn off on this device';
                } else {
                    btn.textContent = '🔕';
                    btn.title = 'Turn on notifications for new messages';
                }
            }

            async function subscribeToPush() {
                if (!pushSupported()) { if (typeof showToast === 'function') showToast('This browser can\'t receive push notifications.'); return; }
                if (!getIdentity() || !supabase) return;
                try {
                    const permission = await Notification.requestPermission();
                    if (permission !== 'granted') {
                        if (typeof showToast === 'function') showToast('Notifications stayed off — you can turn them on later.');
                        return updateNotifBtnState();
                    }
                    const reg = await navigator.serviceWorker.ready;
                    let sub = await reg.pushManager.getSubscription();
                    if (!sub) {
                        sub = await reg.pushManager.subscribe({
                            userVisibleOnly: true,
                            applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY)
                        });
                    }
                    const json = sub.toJSON();
                    const { error } = await supabase.from(PUSH_TABLE).upsert({
                        author: myAuthorNum(),
                        endpoint: json.endpoint,
                        p256dh: json.keys.p256dh,
                        auth: json.keys.auth
                    }, { onConflict: 'endpoint' });
                    if (error) throw error;
                    if (typeof showToast === 'function') showToast('Notifications turned on ✓');
                } catch (err) {
                    console.error('Could not enable push notifications:', err);
                    if (typeof showToast === 'function') showToast('Could not turn on notifications — try again.');
                }
                updateNotifBtnState();
            }

            async function unsubscribeFromPush() {
                try {
                    const sub = await currentSubscription();
                    if (sub) {
                        const endpoint = sub.endpoint;
                        await sub.unsubscribe();
                        if (supabase) await supabase.from(PUSH_TABLE).delete().eq('endpoint', endpoint);
                    }
                    if (typeof showToast === 'function') showToast('Notifications turned off for this device.');
                } catch (err) {
                    console.error('Could not turn off push notifications:', err);
                }
                updateNotifBtnState();
            }

            document.addEventListener('click', async (e) => {
                const btn = e.target.closest('#chatNotifBtn');
                if (!btn) return;
                if (Notification.permission === 'denied') {
                    if (typeof showToast === 'function') showToast('Notifications are blocked for this site — enable them in your browser settings first.');
                    return;
                }
                const sub = await currentSubscription();
                if (sub) await unsubscribeFromPush();
                else await subscribeToPush();
            });

            window.addEventListener('load', () => setTimeout(updateNotifBtnState, 800));

            /* ─── Magic Wand ───
               A playful webcam toy: tracks your index fingertip (via
               MediaPipe Hands, loaded from a CDN only when this is
               first opened) and leaves a trail of flowers or a
               hand-drawn constellation behind it. Lives inside the
               main closure (not its own top-level IIFE) so it can
               save captures via the same supabase/myAuthorNum/etc.
               used everywhere else on the site.
               Video + effects are drawn onto ONE canvas (the <video>
               element itself stays hidden, used only as a frame
               source) — this keeps what you see, what gets tracked,
               and what gets saved all in the same coordinate space,
               so nothing drifts out of alignment. */
            (function() {
                const MW_TABLE = 'magic_wand_creations';
                const MW_BUCKET = 'magic-wand';

                // One-time migration for creations saved before encryption
                // existed — same pattern as the other features.
                async function migrateMagicWandToEncrypted(onProgress) {
                    if (!supabase) return;
                    const { data: rows, error } = await supabase.from(MW_TABLE).select('*');
                    if (error) { console.error('Could not load Magic Wand creations to encrypt', error); return; }
                    const list = rows || [];
                    for (let i = 0; i < list.length; i++) {
                        const row = list[i];
                        if (onProgress) onProgress(i + 1, list.length);
                        try {
                            if (row.media_path) {
                                const { data: urlData } = supabase.storage.from(MW_BUCKET).getPublicUrl(row.media_path);
                                const res = await fetch(urlData.publicUrl);
                                const plainBytes = new Uint8Array(await res.arrayBuffer());
                                const encBytes = await window.vaultEncryptBytes(plainBytes);
                                await supabase.storage.from(MW_BUCKET).update(row.media_path, new Blob([encBytes], {
                                    type: 'application/octet-stream' }), { contentType: 'application/octet-stream' });
                            }
                            const updates = {};
                            if (row.caption) updates.caption = await window.vaultEncryptText(row.caption);
                            if (row.reply) updates.reply = await window.vaultEncryptText(row.reply);
                            if (Object.keys(updates).length) {
                                await supabase.from(MW_TABLE).update(updates).eq('id', row.id);
                            }
                        } catch (err) { console.error('Could not encrypt Magic Wand creation', row.id, err); }
                    }
                }
                window.migrateMagicWandToEncrypted = migrateMagicWandToEncrypted;

                const toggleBtn = document.getElementById('magicWandToggleBtn');
                const overlay = document.getElementById('magicWandOverlay');
                if (!toggleBtn || !overlay) return;

                const video = document.getElementById('mwVideo');
                const canvas = document.getElementById('mwCanvas');
                const ctx = canvas.getContext('2d');
                const startScreen = document.getElementById('mwStartScreen');
                const startBtn = document.getElementById('mwStartBtn');
                const startCloseBtn = document.getElementById('mwStartCloseBtn');
                const startGalleryBtn = document.getElementById('mwStartGalleryBtn');
                const topbar = document.getElementById('mwTopbar');
                const closeBtn = document.getElementById('mwCloseBtn');
                const galleryBtn = document.getElementById('mwGalleryBtn');
                const galleryBackBtn = document.getElementById('mwGalleryBackBtn');
                const gallery = document.getElementById('mwGallery');
                const galleryGrid = document.getElementById('mwGalleryGrid');
                const lightbox = document.getElementById('mwLightbox');
                const lightboxMedia = document.getElementById('mwLightboxMedia');
                const hint = document.getElementById('mwHint');
                const bottomControls = document.getElementById('mwBottomControls');
                const clearBtn = document.getElementById('mwClearBtn');
                const photoBtn = document.getElementById('mwPhotoBtn');
                const videoBtn = document.getElementById('mwVideoBtn');
                const savePanel = document.getElementById('mwSavePanel');
                const savePreview = document.getElementById('mwSavePreview');
                const captionInput = document.getElementById('mwCaptionInput');
                const discardBtn = document.getElementById('mwDiscardBtn');
                const saveBtn = document.getElementById('mwSaveBtn');
                const modeBtns = overlay.querySelectorAll('.mw-mode-btn');

                let mode = 'flowers';
                let handsLib = null;
                let handsInstance = null;
                let stream = null;
                let rafId = null;
                let sendLoopActive = false;
                let lastFlowerAt = 0;
                let lastFlowerPos = null; // last spot a flower was planted — used to detect an actually-resting finger
                const FLOWER_MIN_MOVE = 6; // px the tip must travel since the last flower before another one plants
                let particles = []; // flowers: {x,y,size,rot,hue,species,born,vx,vy,rotSpeed}
                let stars = []; // constellation points: {x,y,born,vx,vy}
                let cover = null; // {scale, offsetX, offsetY, dispW, dispH} for the current video/canvas fit
                let lastLandmarks = null; // most recent 21-point hand landmarks, for the skeleton overlay
                let cameraStarted = false; // false until Start Camera succeeds — lets the gallery be opened straight from the start screen without a camera prompt

                /* ─── Gesture recognition ───
                   MediaPipe hands returns 21 landmarks for ANY hand
                   shape it can see — a fist gives just as many points
                   as a pointing finger. So "a hand was detected" is
                   NOT the same as "the index finger is pointing", and
                   drawing off raw landmark presence (the old bug) draws
                   for a closed fist, a flat palm, the back of the hand,
                   anything. We classify the actual finger pose instead:
                     'point' → index finger extended, other three curled
                     'open'  → all four fingers extended (flat hand)
                     'fist'  → no fingers extended (closed fist)
                     'other' → any ambiguous shape — ignored entirely
                   Extension is measured as tip-distance-from-wrist vs
                   pip-distance-from-wrist, which stays correct no matter
                   how the hand is rotated (front, back, sideways). */
                function dist3(a, b) {
                    return Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
                }
                function isFingerExtended(lm, pipIdx, tipIdx) {
                    const wrist = lm[0];
                    return dist3(wrist, lm[tipIdx]) > dist3(wrist, lm[pipIdx]) * 1.15;
                }
                function classifyHandPose(lm) {
                    const indexExt = isFingerExtended(lm, 6, 8);
                    const middleExt = isFingerExtended(lm, 10, 12);
                    const ringExt = isFingerExtended(lm, 14, 16);
                    const pinkyExt = isFingerExtended(lm, 18, 20);
                    const extCount = [indexExt, middleExt, ringExt, pinkyExt].filter(Boolean).length;
                    if (indexExt && extCount === 1) return 'point';
                    if (extCount === 4) return 'open';
                    if (extCount === 0) return 'fist';
                    return 'other';
                }
                // Used only by BTS mode, which needs to tell 2-finger
                // and 3-finger poses apart (classifyHandPose lumps both
                // into 'other', which is exactly right for flowers/
                // constellation but not specific enough here).
                function countExtendedFingers(lm) {
                    return [isFingerExtended(lm, 6, 8), isFingerExtended(lm, 10, 12), isFingerExtended(lm, 14, 16),
                        isFingerExtended(lm, 18, 20)
                    ].filter(Boolean).length;
                }

                /* ─── Hand skeleton overlay ───
                   Draws the same 21-point rig MediaPipe tracks, so the
                   person can see exactly what the camera is reading —
                   independent of which gesture is currently active. */
                const HAND_CONNECTIONS = [
                    [0, 1], [1, 2], [2, 3], [3, 4],
                    [0, 5], [5, 6], [6, 7], [7, 8],
                    [5, 9], [9, 10], [10, 11], [11, 12],
                    [9, 13], [13, 14], [14, 15], [15, 16],
                    [13, 17], [17, 18], [18, 19], [19, 20],
                    [0, 17]
                ];
                function drawHandSkeleton(lm) {
                    const pts = lm.map(p => mapPoint(p.x, p.y));
                    ctx.save();
                    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
                    ctx.lineWidth = 1.5;
                    HAND_CONNECTIONS.forEach(([a, b]) => {
                        ctx.beginPath();
                        ctx.moveTo(pts[a].x, pts[a].y);
                        ctx.lineTo(pts[b].x, pts[b].y);
                        ctx.stroke();
                    });
                    pts.forEach((p, i) => {
                        ctx.beginPath();
                        ctx.fillStyle = i === 8 ? 'rgba(255,190,230,0.95)' : 'rgba(255,255,255,0.85)';
                        ctx.arc(p.x, p.y, i === 8 ? 5 : 3, 0, Math.PI * 2);
                        ctx.fill();
                    });
                    ctx.restore();
                }

                // Trail persistence: creations now stay on screen until
                // an explicit open-hand gesture, at which point they
                // dissipate over CLEAR_DURATION ms instead of vanishing
                // instantly or fading on their own timer. Each item gets
                // an outward "throw" velocity assigned once, at the
                // moment clearing starts, so it scatters rather than
                // just fading in place.
                const CLEAR_DURATION = 750;
                let clearing = false;
                let clearStartAt = 0;
                function beginClear() {
                    if (clearing || (!particles.length && !stars.length)) return;
                    clearing = true;
                    clearStartAt = performance.now();
                    fistLitIndex = 0;
                    if (mode === 'flowers') {
                        // each flower gets its own random fling — a scatter
                        particles.forEach(item => {
                            const angle = Math.random() * Math.PI * 2;
                            const speed = 90 + Math.random() * 140;
                            item.vx = Math.cos(angle) * speed;
                            item.vy = Math.sin(angle) * speed - 60; // slight upward bias
                            item.rotSpeed = (Math.random() - 0.5) * 6;
                        });
                    } else {
                        // stars all streak off together in ONE shared
                        // direction, like a single shooting-star sweep,
                        // rather than scattering every which way
                        const angle = Math.random() * Math.PI * 2;
                        const dirX = Math.cos(angle),
                            dirY = Math.sin(angle);
                        stars.forEach(item => {
                            const speed = 700 + Math.random() * 200;
                            item.vx = dirX * speed;
                            item.vy = dirY * speed;
                        });
                    }
                }

                // Constellation dwell-to-place: a star only gets planted
                // once the fingertip holds roughly still for DWELL_TIME —
                // moving the finger just travels, it doesn't paint a
                // continuous trail of stars behind it.
                const DWELL_RADIUS = 20; // px the tip may drift and still count as "held"
                const DWELL_TIME = 300; // ms of holding still before a star is placed
                let dwellPos = null;
                let dwellStart = 0;
                let dwellPlaced = false;

                // Fist → "light" placed stars, oldest to newest, for as
                // long as the fist is held. Re-closing the fist replays
                // the sequence from the start.
                const FIST_LIGHT_INTERVAL = 180;
                let fistLitIndex = 0;
                let fistLitLastAt = 0;

                let mediaRecorder = null;
                let recordedChunks = [];
                let pendingCapture = null; // { kind: 'photo'|'video', blob }

                function resizeCanvas() {
                    canvas.width = overlay.clientWidth;
                    canvas.height = overlay.clientHeight;
                    cover = null;
                }

                function computeCover() {
                    const vw = video.videoWidth,
                        vh = video.videoHeight;
                    if (!vw || !vh) return null;
                    const cw = canvas.width,
                        ch = canvas.height;
                    const scale = Math.max(cw / vw, ch / vh);
                    const dispW = vw * scale,
                        dispH = vh * scale;
                    return { scale, offsetX: (cw - dispW) / 2, offsetY: (ch - dispH) / 2, dispW, dispH };
                }

                /* Converts a normalized (0-1) landmark coordinate from
                   the RAW (unmirrored) camera frame into the exact
                   mirrored pixel position it appears at on screen —
                   accounting for the same object-fit:cover crop the
                   video itself gets, so the drawn effect always lines
                   up with your actual fingertip. */
                function mapPoint(xNorm, yNorm) {
                    if (!cover) return { x: (1 - xNorm) * canvas.width, y: yNorm * canvas.height };
                    const px = xNorm * cover.dispW + cover.offsetX;
                    const py = yNorm * cover.dispH + cover.offsetY;
                    return { x: canvas.width - px, y: py };
                }

                function loadScript(src) {
                    return new Promise((resolve, reject) => {
                        const existing = document.querySelector(`script[src="${src}"]`);
                        if (existing) {
                            if (existing.dataset.loaded === 'true') resolve();
                            else existing.addEventListener('load', resolve);
                            return;
                        }
                        const s = document.createElement('script');
                        s.src = src;
                        s.crossOrigin = 'anonymous';
                        s.onload = () => { s.dataset.loaded = 'true';
                            resolve(); };
                        s.onerror = reject;
                        document.head.appendChild(s);
                    });
                }

                async function ensureHandsLoaded() {
                    if (handsLib) return handsLib;
                    await loadScript('https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js');
                    handsLib = window.Hands;
                    return handsLib;
                }

                /* ─── Flower species ───
                   A handful of procedural shapes so the trail doesn't
                   look like one flower copy-pasted everywhere. Swap any
                   of these for an image-based drawImage() call later if
                   you want hand-drawn/SVG artwork instead — species is
                   already threaded through particle → drawFlower so
                   that's a localized change. */
                const FLOWER_SPECIES = ['round', 'daisy', 'star', 'bud'];

                function drawFlowerRound(size, hue) {
                    for (let i = 0; i < 5; i++) {
                        ctx.beginPath();
                        ctx.fillStyle = `hsl(${hue}, 80%, 72%)`;
                        ctx.ellipse(0, -size * 0.55, size * 0.4, size * 0.65, 0, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.rotate((Math.PI * 2) / 5);
                    }
                    ctx.beginPath();
                    ctx.fillStyle = `hsl(${(hue + 40) % 360}, 90%, 65%)`;
                    ctx.arc(0, 0, size * 0.32, 0, Math.PI * 2);
                    ctx.fill();
                }

                function drawFlowerDaisy(size, hue) {
                    for (let i = 0; i < 8; i++) {
                        ctx.beginPath();
                        ctx.fillStyle = '#fff';
                        ctx.ellipse(0, -size * 0.5, size * 0.16, size * 0.5, 0, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.rotate((Math.PI * 2) / 8);
                    }
                    ctx.beginPath();
                    ctx.fillStyle = `hsl(${(hue + 45) % 360}, 95%, 55%)`;
                    ctx.arc(0, 0, size * 0.28, 0, Math.PI * 2);
                    ctx.fill();
                }

                function drawFlowerStar(size, hue) {
                    ctx.beginPath();
                    ctx.fillStyle = `hsl(${hue}, 85%, 68%)`;
                    for (let i = 0; i < 10; i++) {
                        const r = i % 2 === 0 ? size * 0.6 : size * 0.24;
                        const a = (Math.PI * 2 * i) / 10;
                        const px = Math.sin(a) * r,
                            py = -Math.cos(a) * r;
                        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
                    }
                    ctx.closePath();
                    ctx.fill();
                }

                function drawFlowerBud(size, hue) {
                    ctx.beginPath();
                    ctx.fillStyle = `hsl(${(hue + 90) % 360}, 55%, 45%)`;
                    ctx.ellipse(0, size * 0.1, size * 0.22, size * 0.42, Math.PI / 5, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.beginPath();
                    ctx.fillStyle = `hsl(${hue}, 80%, 70%)`;
                    ctx.ellipse(0, -size * 0.25, size * 0.3, size * 0.42, 0, 0, Math.PI * 2);
                    ctx.fill();
                }

                function drawFlower(x, y, size, rot, hue, alpha, species) {
                    ctx.save();
                    ctx.translate(x, y);
                    ctx.rotate(rot);
                    ctx.globalAlpha = alpha;
                    switch (species) {
                        case 'daisy':
                            drawFlowerDaisy(size, hue);
                            break;
                        case 'star':
                            drawFlowerStar(size, hue);
                            break;
                        case 'bud':
                            drawFlowerBud(size, hue);
                            break;
                        default:
                            drawFlowerRound(size, hue);
                    }
                    ctx.restore();
                }

                function drawSparkle(x, y, size, color, glowColor, glowBlur, alpha) {
                    ctx.save();
                    ctx.globalAlpha = alpha;
                    ctx.translate(x, y);
                    ctx.shadowColor = glowColor;
                    ctx.shadowBlur = glowBlur;
                    ctx.fillStyle = color;
                    ctx.beginPath();
                    ctx.moveTo(0, -size);
                    ctx.quadraticCurveTo(size * 0.16, -size * 0.16, size, 0);
                    ctx.quadraticCurveTo(size * 0.16, size * 0.16, 0, size);
                    ctx.quadraticCurveTo(-size * 0.16, size * 0.16, -size, 0);
                    ctx.quadraticCurveTo(-size * 0.16, -size * 0.16, 0, -size);
                    ctx.closePath();
                    ctx.fill();
                    ctx.restore();
                }

                /* ══════════════════════════════════════════════════════
                   ─── BTS mode ───
                   Same camera + hand tracking as flowers/constellation,
                   but instead of drawing, it's a catch-a-photo game:
                   hold up 2 or 3 fingers to summon a random photo
                   (weighted by rarity), it follows your palm, and
                   closing your fist over it catches it. Miss the timer
                   and it fades away — you get one shot per summon, not
                   several like a typical "catch" game.
                   ══════════════════════════════════════════════════════ */

                /* ─── ADD YOUR BTS PHOTOS HERE ───
                   Each entry needs a unique `name` (used as its ID
                   everywhere — collection, database, catch text) and a
                   `src` (a path or URL to the image — transparent-
                   background PNGs work best, see the vignette note
                   below). Add as many as you want to each tier; nothing
                   else needs to change — frequency, sizing, and the
                   weekly "X/Y found" summary all read the array
                   lengths automatically. */
                const BTS_NORMAL = [
                    // { name: 'RM — Airport', src: 'bts/rm-airport.png' },
                    { name: 'photo', src: 'Assets/Normal/image (1).png' },
                    { name: 'photo', src: 'Assets/Normal/image (2).png' },
                    { name: 'photo', src: 'Assets/Normal/image (3).png' },
                    /*{ name: 'photo', src: 'Assets/Normal/image (4).png' },
                    { name: 'photo', src: 'Assets/Normal/image (5).png' },
                    { name: 'photo', src: 'Assets/Normal/image (6).png' },
                    { name: 'photo', src: 'Assets/Normal/image (7).png' },
                    { name: 'photo', src: 'Assets/Normal/image (8).png' },
                    { name: 'photo', src: 'Assets/Normal/image (9).png' },
                    { name: 'photo', src: 'Assets/Normal/image (10).png' },
                    { name: 'photo', src: 'Assets/Normal/image (11).png' },
                    { name: 'photo', src: 'Assets/Normal/image (12).png' },
                    { name: 'photo', src: 'Assets/Normal/image (13).png' },
                    { name: 'photo', src: 'Assets/Normal/image (14).png' },
                    { name: 'photo', src: 'Assets/Normal/image (15).png' },
                    { name: 'photo', src: 'Assets/Normal/image (16).png' },
                    { name: 'photo', src: 'Assets/Normal/image (17).png' },
                    { name: 'photo', src: 'Assets/Normal/image (18).png' },
                    { name: 'photo', src: 'Assets/Normal/image (19).png' },
                    { name: 'photo', src: 'Assets/Normal/image (20).png' },
                    { name: 'photo', src: 'Assets/Normal/image (21).png' },
                    { name: 'photo', src: 'Assets/Normal/image (22).png' },
                    { name: 'photo', src: 'Assets/Normal/image (23).png' },
                    { name: 'photo', src: 'Assets/Normal/image (24).png' },
                    { name: 'photo', src: 'Assets/Normal/image (25).png' },
                    { name: 'photo', src: 'Assets/Normal/image (26).png' },
                    { name: 'photo', src: 'Assets/Normal/image (27).png' },
                    { name: 'photo', src: 'Assets/Normal/image (28).png' },
                    { name: 'photo', src: 'Assets/Normal/image (29).png' },
                    { name: 'photo', src: 'Assets/Normal/image (30).png' },
                    { name: 'photo', src: 'Assets/Normal/image (31).png' },
                    { name: 'photo', src: 'Assets/Normal/image (32).png' },
                    { name: 'photo', src: 'Assets/Normal/image (33).png' },
                    { name: 'photo', src: 'Assets/Normal/image (34).png' },
                    { name: 'photo', src: 'Assets/Normal/image (35).png' },
                    { name: 'photo', src: 'Assets/Normal/image (36).png' },
                    { name: 'photo', src: 'Assets/Normal/image (37).png' },
                    { name: 'photo', src: 'Assets/Normal/image (38).png' },
                    { name: 'photo', src: 'Assets/Normal/image (39).png' },
                    { name: 'photo', src: 'Assets/Normal/image (40).png' },
                    { name: 'photo', src: 'Assets/Normal/image (41).png' },
                    { name: 'photo', src: 'Assets/Normal/image (42).png' },
                    { name: 'photo', src: 'Assets/Normal/image (43).png' },
                    { name: 'photo', src: 'Assets/Normal/image (44).png' },
                    { name: 'photo', src: 'Assets/Normal/image (45).png' },
                    { name: 'photo', src: 'Assets/Normal/image (46).png' },
                    { name: 'photo', src: 'Assets/Normal/image (47).png' },
                    { name: 'photo', src: 'Assets/Normal/image (48).png' },
                    { name: 'photo', src: 'Assets/Normal/image (49).png' },
                    { name: 'photo', src: 'Assets/Normal/image (50).png' },
                    { name: 'photo', src: 'Assets/Normal/image (51).png' },
                    { name: 'photo', src: 'Assets/Normal/image (52).png' },
                    { name: 'photo', src: 'Assets/Normal/image (53).png' },
                    { name: 'photo', src: 'Assets/Normal/image (54).png' },
                    { name: 'photo', src: 'Assets/Normal/image (55).png' },
                    { name: 'photo', src: 'Assets/Normal/image (56).png' },
                    { name: 'photo', src: 'Assets/Normal/image (57).png' },
                    { name: 'photo', src: 'Assets/Normal/image (58).png' },
                    { name: 'photo', src: 'Assets/Normal/image (59).png' },
                    { name: 'photo', src: 'Assets/Normal/image (60).png' },
                    { name: 'photo', src: 'Assets/Normal/image (61).png' },
                    { name: 'photo', src: 'Assets/Normal/image (62).png' },
                    { name: 'photo', src: 'Assets/Normal/image (63).png' },
                    { name: 'photo', src: 'Assets/Normal/image (64).png' },
                    { name: 'photo', src: 'Assets/Normal/image (65).png' },
                    { name: 'photo', src: 'Assets/Normal/image (66).png' },
                    { name: 'photo', src: 'Assets/Normal/image (67).png' },*/
                ];
                const BTS_RARE = [
                    // { name: 'Jungkook — Stage', src: 'bts/jk-stage.png' },
                    { name: 'photo', src: 'Assets/Rare/image (1).png' },
                    /*{ name: 'photo', src: 'Assets/Rare/image (2).png' },
                    { name: 'photo', src: 'Assets/Rare/image (3).png' },
                    { name: 'photo', src: 'Assets/Rare/image (4).png' },
                    { name: 'photo', src: 'Assets/Rare/image (5).png' },
                    { name: 'photo', src: 'Assets/Rare/image (6).png' },
                    { name: 'photo', src: 'Assets/Rare/image (7).png' },
                    { name: 'photo', src: 'Assets/Rare/image (8).png' },
                    { name: 'photo', src: 'Assets/Rare/image (9).png' },
                    { name: 'photo', src: 'Assets/Rare/image (10).png' },
                    { name: 'photo', src: 'Assets/Rare/image (11).png' },
                    { name: 'photo', src: 'Assets/Rare/image (12).png' },
                    { name: 'photo', src: 'Assets/Rare/image (13).png' },
                    { name: 'photo', src: 'Assets/Rare/image (14).png' },
                    { name: 'photo', src: 'Assets/Rare/image (15).png' },
                    { name: 'photo', src: 'Assets/Rare/image (16).png' },
                    { name: 'photo', src: 'Assets/Rare/image (17).png' },
                    { name: 'photo', src: 'Assets/Rare/image (18).png' },
                    { name: 'photo', src: 'Assets/Rare/image (19).png' },
                    { name: 'photo', src: 'Assets/Rare/image (20).png' },
                    { name: 'photo', src: 'Assets/Rare/image (21).png' },
                    { name: 'photo', src: 'Assets/Rare/image (22).png' },
                    { name: 'photo', src: 'Assets/Rare/image (23).png' },
                    { name: 'photo', src: 'Assets/Rare/image (24).png' },
                    { name: 'photo', src: 'Assets/Rare/image (25).png' },
                    { name: 'photo', src: 'Assets/Rare/image (26).png' },
                    { name: 'photo', src: 'Assets/Rare/image (27).png' },
                    { name: 'photo', src: 'Assets/Rare/image (28).png' },
                    { name: 'photo', src: 'Assets/Rare/image (29).png' },
                    { name: 'photo', src: 'Assets/Rare/image (30).png' },
                    { name: 'photo', src: 'Assets/Rare/image (32).png' },
                    { name: 'photo', src: 'Assets/Rare/image (33).png' },
                    { name: 'photo', src: 'Assets/Rare/image (34).png' },*/
                ];
                const BTS_ULTRA_RARE = [
                    // { name: 'V — Concept Photo', src: 'bts/v-concept.png' },
                    { name: 'photo', src: 'Assets/Ultra Rare/image (1).png' },
                    /*{ name: 'photo', src: 'Assets/Ultra Rare/image (2).png' },
                    { name: 'photo', src: 'Assets/Ultra Rare/image (3).png' },
                    { name: 'photo', src: 'Assets/Ultra Rare/image (4).png' },
                    { name: 'photo', src: 'Assets/Ultra Rare/image (5).png' },
                    { name: 'photo', src: 'Assets/Ultra Rare/image (6).png' },
                    { name: 'photo', src: 'Assets/Ultra Rare/image (7).png' },
                    { name: 'photo', src: 'Assets/Ultra Rare/image (8).png' },
                    { name: 'photo', src: 'Assets/Ultra Rare/image (9).png' },
                    { name: 'photo', src: 'Assets/Ultra Rare/image (10).png' },
                    { name: 'photo', src: 'Assets/Ultra Rare/image (11).png' },
                    { name: 'photo', src: 'Assets/Ultra Rare/image (12).png' },*/
                ];

                // How often each tier appears (relative weights — they
                // don't need to add to 100, just to be in this
                // proportion to each other) and how long a photo of
                // that tier stays up before it fades away uncaught.
                const BTS_TIERS = [
                    { key: 'normal', label: 'Normal', weight: 70, duration: 15000, items: BTS_NORMAL, minSpeed: 230, maxSpeed: 310 },
                    { key: 'rare', label: 'Rare', weight: 25, duration: 9000, items: BTS_RARE, minSpeed: 340, maxSpeed: 440 },
                    { key: 'ultra', label: 'Ultra Rare', weight: 5, duration: 5000, items: BTS_ULTRA_RARE, minSpeed: 480, maxSpeed: 620 }
                ];
                const BTS_SUMMON_COOLDOWN = 1200; // ms — stops one gesture spamming several summons
                const BTS_MISS_FADE_MS = 900;
                const BTS_RESET_DAYS = 7;
                const BTS_ROAM_TOP = 130; // keep the roaming photo clear of the topbar/banner
                const BTS_ROAM_BOTTOM = 190; // ...and clear of the hint text/bottom controls
                const BTS_GESTURE_HOLD_MS = 180; // 2/3-finger pose must be held this long before it counts — filters out a single misread frame while the hand is opening/closing
                const BTS_CATCH_RADIUS_FACTOR = 0.42; // how close your fist needs to be to the photo's CURRENT position, relative to its size — tight, so you have to actually center it in your palm

                let btsActiveSpawn = null; // {tier, item, img, x, y, size, spawnedAt, expiresAt, missedAt}
                let btsLastSummonAt = 0;
                let btsGestureHoldSince = 0; // when the current 2/3-finger pose started, for the debounce above
                let btsWasFist = false; // edge-detects the open→fist transition, so a catch only counts at the moment the hand actually closes — see onHandsResults
                let btsPalmPos = null;
                let btsPalmSize = 120;
                let btsPalmReady = false;
                let btsCelebration = null; // {lines, tier, startedAt}
                let btsCollection = {}; // { [name]: {tier, count} } — loaded from Supabase
                let btsPeriodStart = null;
                let btsCollectionLoaded = false;
                const btsImageCache = {};

                function btsAllConfiguredItems() {
                    return BTS_TIERS.flatMap(t => t.items.map(it => ({ ...it, tierKey: t.key, tierLabel: t.label })));
                }

                /* The configured `src` (e.g. 'Assets/Normal/image (1).png')
                   stays the photo's permanent ID — it's the key saved in
                   bts_collection, so it must never change. The actual
                   files are now lightweight WebP copies; this maps the ID
                   to the file to load. size 'thumb' = small grid copy. */
                function btsFileUrl(src, size) {
                    const m = /^Assets\/(Normal|Rare|Ultra Rare)\/(.+)\.(png|jpe?g)$/i.exec(src || '');
                    if (!m) return src;
                    return `Assets/${m[1]}/${size === 'thumb' ? 'thumbs/' : ''}${m[2]}.webp`;
                }

                function getBtsImage(src) {
                    if (!btsImageCache[src]) {
                        const img = new Image();
                        img.decoding = 'async';
                        img.src = btsFileUrl(src);
                        btsImageCache[src] = img;
                    }
                    return btsImageCache[src];
                }

                function pickRandomBtsItem() {
                    const pool = BTS_TIERS.filter(t => t.items.length > 0);
                    if (!pool.length) return null;
                    const totalWeight = pool.reduce((s, t) => s + t.weight, 0);
                    let r = Math.random() * totalWeight;
                    let chosenTier = pool[pool.length - 1];
                    for (const t of pool) {
                        if (r < t.weight) { chosenTier = t;
                            break; }
                        r -= t.weight;
                    }
                    const item = chosenTier.items[Math.floor(Math.random() * chosenTier.items.length)];
                    return { tier: chosenTier, item };
                }

                function trySummonBts(now) {
                    if (btsActiveSpawn) return;
                    if (now - btsLastSummonAt < BTS_SUMMON_COOLDOWN) return;
                    const picked = pickRandomBtsItem();
                    if (!picked) return; // no images configured yet for any tier
                    btsLastSummonAt = now;

                    // Spawns at a random spot (not on your hand) and
                    // wanders the screen on its own, re-steering every
                    // so often (see the movement update in render())
                    // rather than one straight line that only ever
                    // changes direction by bouncing off an edge — that
                    // read as too predictable and too slow to be worth
                    // chasing. Speed scales with rarity, per BTS_TIERS.
                    const size = btsPalmSize;
                    const margin = size / 2 + 16;
                    const x = margin + Math.random() * Math.max(1, canvas.width - margin * 2);
                    const y = BTS_ROAM_TOP + Math.random() * Math.max(1, canvas.height - BTS_ROAM_TOP -
                        BTS_ROAM_BOTTOM);
                    const roamAngle = Math.random() * Math.PI * 2;
                    const tier = picked.tier;
                    const roamSpeed = tier.minSpeed + Math.random() * (tier.maxSpeed - tier.minSpeed);

                    btsActiveSpawn = {
                        tier: picked.tier,
                        item: picked.item,
                        img: getBtsImage(picked.item.src),
                        x, y, size,
                        vx: Math.cos(roamAngle) * roamSpeed,
                        vy: Math.sin(roamAngle) * roamSpeed,
                        speed: roamSpeed,
                        nextTurnAt: now + 220 + Math.random() * 280,
                        lastMoveAt: now,
                        spawnedAt: now,
                        expiresAt: now + picked.tier.duration,
                        missedAt: null
                    };
                }

                function startBtsCelebration(lines, tier) {
                    btsCelebration = { lines, tier, startedAt: performance.now() };
                    setTimeout(() => { if (btsCelebration && btsCelebration.startedAt) btsCelebration = null; }, 2000);
                }

                async function catchBtsSpawn() {
                    if (!btsActiveSpawn || btsActiveSpawn.missedAt) return;
                    const { tier, item } = btsActiveSpawn;
                    btsActiveSpawn = null;
                    // Keyed by src, not name — names aren't guaranteed
                    // unique (several of your configured photos share
                    // the literal name "photo"), but each image's file
                    // path always is.
                    const key = item.src;
                    const prevCount = (btsCollection[key] && btsCollection[key].count) || 0;
                    const newCount = prevCount + 1;
                    btsCollection[key] = { tier: tier.key, count: newCount };
                    startBtsCelebration([`Caught ${item.name}!`, tier.label], tier.key);
                    if (typeof haptic === 'function') haptic(18);
                    renderBtsCollectionGrid();
                    if (!supabase || !getIdentity()) return;
                    try {
                        await supabase.from('bts_collection').upsert({
                            author: myAuthorNum(),
                            image_name: key,
                            tier: tier.key,
                            count: newCount,
                            last_caught_at: new Date().toISOString()
                        }, { onConflict: 'author,image_name' });
                    } catch (err) { console.error('Could not save BTS catch:', err); }
                }

                function missBtsSpawn(now) {
                    if (!btsActiveSpawn || btsActiveSpawn.missedAt) return;
                    btsActiveSpawn.missedAt = now;
                    startBtsCelebration(['so close…'], null);
                }

                /* A soft dark radial glow behind every BTS image — since
                   the photos are meant to be transparent-background
                   PNGs, this keeps them readable against any camera
                   background without needing per-image editing. Works
                   for any image added to the arrays above, now or
                   later. */
                function drawBtsVignette(x, y, radius, alpha) {
                    const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
                    grad.addColorStop(0, `rgba(0,0,0,${0.4 * alpha})`);
                    grad.addColorStop(1, 'rgba(0,0,0,0)');
                    ctx.save();
                    ctx.fillStyle = grad;
                    ctx.beginPath();
                    ctx.arc(x, y, radius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                }

                function btsTierColor(tierKey) {
                    if (tierKey === 'ultra') return '#ffc45c';
                    if (tierKey === 'rare') return '#7aa2ff';
                    return '#ffffff';
                }

                function drawBtsCountdownRing(x, y, radius, fraction, alpha, tierKey) {
                    ctx.save();
                    ctx.globalAlpha = alpha;
                    ctx.lineWidth = 4;
                    ctx.strokeStyle = 'rgba(255,255,255,.25)';
                    ctx.beginPath();
                    ctx.arc(x, y, radius, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.strokeStyle = btsTierColor(tierKey);
                    ctx.lineCap = 'round';
                    ctx.beginPath();
                    ctx.arc(x, y, radius, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * fraction);
                    ctx.stroke();
                    ctx.restore();
                }

                function drawBtsPalmMarker(x, y, size) {
                    ctx.save();
                    ctx.globalAlpha = 0.85;
                    ctx.font = `${Math.round(size)}px sans-serif`;
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillText('🤲', x, y);
                    ctx.restore();
                }

                function drawBtsCelebration(now) {
                    const t = (now - btsCelebration.startedAt) / 2000;
                    if (t >= 1) { btsCelebration = null;
                        return; }
                    const alpha = t < 0.15 ? t / 0.15 : (t > 0.75 ? (1 - t) / 0.25 : 1);
                    const rise = -30 * Math.min(t / 0.15, 1);
                    const cx = canvas.width / 2,
                        cy = canvas.height * 0.32 + rise;
                    ctx.save();
                    ctx.globalAlpha = Math.max(0, alpha);
                    ctx.textAlign = 'center';
                    const color = btsCelebration.tier ? btsTierColor(btsCelebration.tier) : '#fff';
                    ctx.font = '700 26px Quicksand, sans-serif';
                    ctx.shadowColor = 'rgba(0,0,0,.6)';
                    ctx.shadowBlur = 10;
                    ctx.fillStyle = color;
                    ctx.fillText(btsCelebration.lines[0], cx, cy);
                    if (btsCelebration.lines[1]) {
                        ctx.font = '700 14px Quicksand, sans-serif';
                        ctx.fillStyle = 'rgba(255,255,255,.85)';
                        ctx.fillText(btsCelebration.lines[1].toUpperCase(), cx, cy + 24);
                    }
                    ctx.restore();
                    if (btsCelebration.tier && t < 0.5) {
                        for (let i = 0; i < 2; i++) {
                            const ang = Math.random() * Math.PI * 2;
                            const dist = 40 + Math.random() * 70;
                            drawSparkle(cx + Math.cos(ang) * dist, cy + 20 + Math.sin(ang) * dist, 6 + Math.random() *
                                6, color, color, 12, (1 - t * 2) * 0.9);
                        }
                    }
                }

                /* ─── Collection modal ─── */
                const btsCollectionBtn = document.getElementById('mwBtsCollectionBtn');
                const btsCollectionModal = document.getElementById('mwBtsCollectionModal');
                const btsCollectionBackBtn = document.getElementById('mwBtsCollectionBackBtn');
                const btsResetBtn = document.getElementById('mwBtsResetBtn');
                const btsGrid = document.getElementById('mwBtsGrid');
                const btsSummaryEl = document.getElementById('mwBtsSummary');

                function btsCardHtml(entry) {
                    const caught = btsCollection[entry.src];
                    const locked = !caught;
                    return `
                        <div class="mw-bts-card tier-${entry.tierKey} ${locked ? 'locked' : ''}" data-src="${escapeHtml(entry.src)}">
                            <span class="mw-bts-tier-tag tier-${entry.tierKey}">${entry.tierKey === 'ultra' ?
                        'Ultra' : entry.tierKey === 'rare' ? 'Rare' : 'Normal'}</span>
                            ${caught && caught.count > 1 ? `<span class="mw-bts-card-count">×${caught.count}</span>` :
                        ''}
                            <div class="mw-bts-card-media">
                                <img src="${escapeHtml(btsFileUrl(entry.src, 'thumb'))}" alt="${escapeHtml(entry.name)}" loading="lazy" decoding="async">
                                ${locked ? '<span class="mw-bts-card-qmark">?</span>' : ''}
                            </div>
                            <p class="mw-bts-card-name">${escapeHtml(entry.name)}</p>
                        </div>`;
                }

                function renderBtsCollectionGrid() {
                    if (!btsGrid) return;
                    const all = btsAllConfiguredItems();
                    if (!all.length) {
                        btsGrid.innerHTML =
                            '<div class="mw-gallery-empty" style="grid-column:1/-1;">No BTS photos added yet — see the code comment for where to add them.</div>';
                        btsSummaryEl.textContent = '';
                        return;
                    }
                    btsGrid.innerHTML = all.map(btsCardHtml).join('');
                    const counts = { normal: 0, rare: 0, ultra: 0 };
                    Object.values(btsCollection).forEach(c => { counts[c.tier] = (counts[c.tier] || 0) + 1; });
                    const totals = { normal: BTS_NORMAL.length, rare: BTS_RARE.length, ultra: BTS_ULTRA_RARE.length };
                    btsSummaryEl.textContent =
                        `${counts.normal}/${totals.normal} Normal · ${counts.rare}/${totals.rare} Rare · ${counts.ultra}/${totals.ultra} Ultra Rare`;

                    btsGrid.querySelectorAll('.mw-bts-card').forEach((card) => {
                        card.addEventListener('click', () => {
                            const entry = all.find(e => e.src === card.dataset.src);
                            if (entry) openBtsPreview(entry);
                        });
                    });
                }

                const btsPreviewOverlay = document.getElementById('mwBtsPreviewOverlay');
                const btsPreviewCard = btsPreviewOverlay ? btsPreviewOverlay.querySelector('.mw-bts-preview-card') :
                    null;
                const btsPreviewImg = document.getElementById('mwBtsPreviewImg');
                const btsPreviewName = document.getElementById('mwBtsPreviewName');
                const btsPreviewTier = document.getElementById('mwBtsPreviewTier');
                const btsPreviewCount = document.getElementById('mwBtsPreviewCount');
                const btsPreviewQmark = document.getElementById('mwBtsPreviewQmark');

                function closeBtsPreview() {
                    if (btsPreviewOverlay) btsPreviewOverlay.classList.add('hidden');
                    popWandScreenIfMatches(closeBtsPreview);
                }
                function openBtsPreview(entry) {
                    if (!btsPreviewOverlay) return;
                    const caught = btsCollection[entry.src];
                    const locked = !caught;
                    const tierLabel = entry.tierKey === 'ultra' ? 'Ultra' : entry.tierKey === 'rare' ? 'Rare' :
                        'Normal';
                    btsPreviewCard.className = `mw-bts-preview-card tier-${entry.tierKey} ${locked ? 'locked' : ''}`;
                    btsPreviewImg.src = btsFileUrl(entry.src);
                    btsPreviewImg.alt = entry.name;
                    btsPreviewName.textContent = entry.name;
                    btsPreviewTier.textContent = tierLabel;
                    btsPreviewTier.className = `mw-bts-tier-tag tier-${entry.tierKey}`;
                    btsPreviewQmark.classList.toggle('hidden', !locked);
                    if (caught && caught.count > 1) {
                        btsPreviewCount.textContent = `×${caught.count}`;
                        btsPreviewCount.classList.remove('hidden');
                    } else {
                        btsPreviewCount.classList.add('hidden');
                    }
                    btsPreviewOverlay.classList.remove('hidden');
                    pushWandScreen(closeBtsPreview);
                }
                // Tapping ANYWHERE in the preview — backdrop or the
                // enlarged image itself — closes it, not just outside.
                if (btsPreviewOverlay) {
                    btsPreviewOverlay.addEventListener('click', closeBtsPreview);
                }

                /* ─── Persistence + weekly reset ───
                   Every catch is saved right away (see catchBtsSpawn).
                   On load, and again each time the collection is
                   opened, we check whether 7 days have passed since
                   this person's period_start — if so, we show a
                   summary of what was collected, then clear it out for
                   a fresh week. */
                async function loadBtsCollection() {
                    if (!supabase || !getIdentity() || btsCollectionLoaded) return;
                    btsCollectionLoaded = true;
                    const author = myAuthorNum();
                    try {
                        const [{ data: periodRow }, { data: rows }] = await Promise.all([
                            supabase.from('bts_collection_period').select('*').eq('author', author).maybeSingle(),
                            supabase.from('bts_collection').select('*').eq('author', author)
                        ]);

                        let periodStart = periodRow ? new Date(periodRow.period_start) : null;
                        if (!periodStart) {
                            periodStart = new Date();
                            await supabase.from('bts_collection_period').upsert({
                                author,
                                period_start: periodStart.toISOString()
                            });
                        }
                        btsPeriodStart = periodStart;

                        btsCollection = {};
                        (rows || []).forEach(r => { btsCollection[r.image_name] = { tier: r.tier, count: r.count }; });

                        const daysElapsed = (Date.now() - periodStart.getTime()) / (1000 * 60 * 60 * 24);
                        if (daysElapsed >= BTS_RESET_DAYS) {
                            const counts = { normal: 0, rare: 0, ultra: 0 };
                            Object.values(btsCollection).forEach(c => { counts[c.tier] = (counts[c.tier] || 0) + 1; });
                            const totals = { normal: BTS_NORMAL.length, rare: BTS_RARE.length, ultra: BTS_ULTRA_RARE
                                .length };
                            if (typeof showToast === 'function') {
                                showToast(
                                    `New week! Last week you collected ${counts.normal}/${totals.normal} Normal, ${counts.rare}/${totals.rare} Rare, ${counts.ultra}/${totals.ultra} Ultra Rare 💜`,
                                    { duration: 6000 }
                                );
                            }
                            await supabase.from('bts_collection').delete().eq('author', author);
                            const newStart = new Date();
                            await supabase.from('bts_collection_period').upsert({
                                author,
                                period_start: newStart.toISOString()
                            });
                            btsPeriodStart = newStart;
                            btsCollection = {};
                        }
                    } catch (err) { console.error('Could not load BTS collection:', err);
                        btsCollectionLoaded = false; }
                    renderBtsCollectionGrid();
                }

                function closeBtsCollectionModal() {
                    btsCollectionModal.classList.add('hidden');
                    popWandScreenIfMatches(closeBtsCollectionModal);
                }
                if (btsCollectionBtn) {
                    btsCollectionBtn.addEventListener('click', async() => {
                        btsCollectionModal.classList.remove('hidden');
                        pushWandScreen(closeBtsCollectionModal);
                        await loadBtsCollection();
                        renderBtsCollectionGrid();
                    });
                }
                if (btsCollectionBackBtn) {
                    btsCollectionBackBtn.addEventListener('click', closeBtsCollectionModal);
                }
                if (btsResetBtn) {
                    btsResetBtn.addEventListener('click', async() => {
                        if (!supabase || !getIdentity()) return;
                        if (!confirm('Reset your BTS collection? This clears everything you\'ve caught and starts a fresh 7-day period right now.')) return;
                        btsResetBtn.disabled = true;
                        try {
                            const author = myAuthorNum();
                            await supabase.from('bts_collection').delete().eq('author', author);
                            const newStart = new Date();
                            await supabase.from('bts_collection_period').upsert({
                                author,
                                period_start: newStart.toISOString()
                            });
                            btsPeriodStart = newStart;
                            btsCollection = {};
                            renderBtsCollectionGrid();
                            if (typeof showToast === 'function') showToast('Collection reset ✓');
                        } catch (err) {
                            console.error('Could not reset BTS collection:', err);
                            if (typeof showToast === 'function') showToast('Could not reset — try again.');
                        } finally {
                            btsResetBtn.disabled = false;
                        }
                    });
                }

                function render() {
                    rafId = requestAnimationFrame(render);
                    if (!cover) cover = computeCover();

                    // Fully clear every frame — the live camera image
                    // is redrawn fresh each time, so nothing ever
                    // accumulates into an opaque overlay.
                    ctx.clearRect(0, 0, canvas.width, canvas.height);

                    if (video.readyState >= 2 && cover) {
                        ctx.save();
                        ctx.translate(canvas.width, 0);
                        ctx.scale(-1, 1);
                        ctx.drawImage(video, cover.offsetX, cover.offsetY, cover.dispW, cover.dispH);
                        ctx.restore();
                    }

                    const now = performance.now();

                    if (mode === 'fog') { fogRender(now); return; }
                    if (lastLandmarks) drawHandSkeleton(lastLandmarks);

                    // Creations persist indefinitely while being drawn.
                    // The only thing that removes them is an open-hand
                    // gesture, which starts this throw-and-fade
                    // transition (see beginClear / onHandsResults) —
                    // each item flies outward on the vx/vy assigned the
                    // moment clearing began, fading as it goes.
                    let clearT = 0;
                    if (clearing) {
                        clearT = (now - clearStartAt) / CLEAR_DURATION;
                        if (clearT >= 1) {
                            particles = [];
                            stars = [];
                            clearing = false;
                            clearT = 0;
                        }
                    }
                    const clearAlpha = 1 - clearT;

                    if (mode === 'flowers') {
                        particles.forEach(p => {
                            // brief pop-in on placement, then holds at
                            // full size/opacity until cleared
                            const growth = Math.min((now - p.born) / 220, 1);
                            const size = p.size * (0.7 + growth * 0.3);
                            const px = clearing ? p.x + p.vx * clearT : p.x;
                            const py = clearing ? p.y + p.vy * clearT + 260 * clearT * clearT : p.y; // gentle arc as it's tossed
                            const rot = clearing ? p.rot + p.rotSpeed * clearT : p.rot;
                            drawFlower(px, py, size, rot, p.hue, clearAlpha, p.species);
                        });
                    } else if (mode === 'constellation') {
                        // Connecting lines only make sense for the
                        // settled constellation — once a wish is being
                        // made (clearing), each star flies its own way.
                        if (!clearing) {
                            ctx.lineWidth = 1.5;
                            for (let i = 1; i < stars.length; i++) {
                                const a = stars[i - 1],
                                    b = stars[i];
                                ctx.strokeStyle = 'rgba(200, 220, 255, 0.5)';
                                ctx.beginPath();
                                ctx.moveTo(a.x, a.y);
                                ctx.lineTo(b.x, b.y);
                                ctx.stroke();
                            }
                        }
                        stars.forEach((s, i) => {
                            // Straight-line exit — all stars share the
                            // same vx/vy direction (assigned once in
                            // beginClear), so the whole constellation
                            // sweeps off in one direction together
                            // instead of scattering or falling.
                            const sx = clearing ? s.x + s.vx * clearT : s.x;
                            const sy = clearing ? s.y + s.vy * clearT : s.y;
                            const lit = !clearing && i < fistLitIndex;
                            const size = clearing ? 15 : (lit ? 15 : 11);

                            if (clearing) {
                                // Elongated comet tail behind the sparkle,
                                // opposite its direction of travel, faded
                                // out with a gradient so it reads as a
                                // streak rather than a single line.
                                const len = Math.hypot(s.vx, s.vy) * 0.12;
                                const dx = s.vx / (Math.hypot(s.vx, s.vy) || 1);
                                const dy = s.vy / (Math.hypot(s.vx, s.vy) || 1);
                                const tx = sx - dx * len,
                                    ty = sy - dy * len;
                                const grad = ctx.createLinearGradient(sx, sy, tx, ty);
                                grad.addColorStop(0, `rgba(255, 214, 110, ${0.9 * clearAlpha})`);
                                grad.addColorStop(1, 'rgba(255, 214, 110, 0)');
                                ctx.save();
                                ctx.strokeStyle = grad;
                                ctx.lineWidth = 3;
                                ctx.lineCap = 'round';
                                ctx.beginPath();
                                ctx.moveTo(sx, sy);
                                ctx.lineTo(tx, ty);
                                ctx.stroke();
                                ctx.restore();
                            }

                            drawSparkle(
                                sx, sy, size,
                                clearing ? '#ffce5a' : (lit ? '#fff6d8' : '#fff'),
                                clearing ? '#ffce5a' : (lit ? '#ffe38a' : '#fff'),
                                clearing ? 16 : (lit ? 20 : 9),
                                clearAlpha
                            );
                        });
                    } else if (mode === 'bts') {
                        if (btsActiveSpawn) {
                            const spawn = btsActiveSpawn;
                            let alpha = 1;
                            if (spawn.missedAt) {
                                alpha = Math.max(0, 1 - (now - spawn.missedAt) / BTS_MISS_FADE_MS);
                                if (alpha <= 0) btsActiveSpawn = null;
                            } else if (now > spawn.expiresAt) {
                                missBtsSpawn(now);
                                alpha = 1;
                            } else {
                                // Wanders the screen: keeps moving at
                                // its assigned speed, and every ~0.2-0.5s
                                // picks a fresh, fully random heading —
                                // not a gentle curve — so the path reads
                                // as genuinely erratic and hard to
                                // predict, rather than a smooth bounce
                                // off the walls.
                                const dt = Math.min(0.05, (now - spawn.lastMoveAt) / 1000);
                                spawn.lastMoveAt = now;

                                if (now > spawn.nextTurnAt) {
                                    const newHeading = Math.random() * Math.PI * 2;
                                    spawn.vx = Math.cos(newHeading) * spawn.speed;
                                    spawn.vy = Math.sin(newHeading) * spawn.speed;
                                    spawn.nextTurnAt = now + 220 + Math.random() * 280;
                                }

                                spawn.x += spawn.vx * dt;
                                spawn.y += spawn.vy * dt;
                                const half = spawn.size / 2 + 16;
                                if (spawn.x < half) { spawn.x = half;
                                    spawn.vx = Math.abs(spawn.vx); }
                                if (spawn.x > canvas.width - half) { spawn.x = canvas.width - half;
                                    spawn.vx = -Math.abs(spawn.vx); }
                                if (spawn.y < BTS_ROAM_TOP) { spawn.y = BTS_ROAM_TOP;
                                    spawn.vy = Math.abs(spawn.vy); }
                                if (spawn.y > canvas.height - BTS_ROAM_BOTTOM) { spawn.y = canvas.height -
                                    BTS_ROAM_BOTTOM;
                                    spawn.vy = -Math.abs(spawn.vy); }
                            }
                            if (btsActiveSpawn) {
                                drawBtsVignette(spawn.x, spawn.y, spawn.size * 0.7, alpha);
                                if (spawn.img.complete && spawn.img.naturalWidth) {
                                    ctx.save();
                                    ctx.globalAlpha = alpha;
                                    ctx.drawImage(spawn.img, spawn.x - spawn.size / 2, spawn.y - spawn.size / 2, spawn
                                        .size, spawn.size);
                                    ctx.restore();
                                }
                            }
                        }
                        if (btsPalmReady && btsPalmPos) {
                            drawBtsPalmMarker(btsPalmPos.x, btsPalmPos.y, Math.min(btsPalmSize * 0.55, Math.min(
                                canvas.width, canvas.height) * 0.11));
                        }
                        if (btsCelebration) drawBtsCelebration(now);
                    }
                }

                function onFingertipFlower(x, y, now) {
                    // Only plant a new flower once the fingertip has
                    // actually traveled a bit since the last one — a
                    // resting finger (still pointing, not moving) stops
                    // spawning instead of piling flowers on top of
                    // each other every 90ms.
                    if (lastFlowerPos && Math.hypot(x - lastFlowerPos.x, y - lastFlowerPos.y) < FLOWER_MIN_MOVE) return;
                    if (now - lastFlowerAt > 90) {
                        lastFlowerAt = now;
                        lastFlowerPos = { x, y };
                        particles.push({
                            x, y,
                            size: 14 + Math.random() * 10,
                            rot: Math.random() * Math.PI * 2,
                            hue: 300 + Math.random() * 80,
                            species: FLOWER_SPECIES[Math.floor(Math.random() * FLOWER_SPECIES.length)],
                            born: now
                        });
                    }
                }

                function onFingertipConstellation(x, y, now) {
                    if (!dwellPos || Math.hypot(x - dwellPos.x, y - dwellPos.y) > DWELL_RADIUS) {
                        // moved too far — start a fresh hold at the new spot
                        dwellPos = { x, y };
                        dwellStart = now;
                        dwellPlaced = false;
                        return;
                    }
                    if (!dwellPlaced && now - dwellStart > DWELL_TIME) {
                        dwellPlaced = true;
                        stars.push({ x: dwellPos.x, y: dwellPos.y, born: now });
                    }
                }


                /* ═══════════════ FOG MODE ("breathe on the glass") ═══════════════
                   Breathe out with your mouth open and the glass fogs up where
                   your mouth is. Pinch thumb + index (👌), hold a moment, and
                   write in the fog. Rub with the BACK of a closed fist to wipe.
                   The fog stays until you wipe it (or press the eraser button).

                   Built for speed: nothing here loops over pixels. The fog is a
                   mask canvas (white = fog) touched only with native canvas
                   strokes and gradients, which the phone's GPU handles. Each
                   frame the live camera is shrunk to a tiny copy, blurred,
                   scaled back up and tinted milky white; that frosted copy is
                   cut out with the mask and laid over the normal picture. It
                   all draws on the shared canvas, so photos and videos capture
                   the fog too. */
                const FOG_OPEN_ON = 0.065; // lip gap ÷ face height that counts as "mouth open"
                const FOG_OPEN_OFF = 0.045; // gap must fall below this to stop (hysteresis)
                const FOG_HOLD_MS = 260; // mouth must stay open this long, so talking never fogs
                const FOG_ARM_MS = 320; // hold the pinch this long before the pen touches the glass
                const FOG_HINT = 'Open your mouth and breathe out to fog the glass · Pinch 👌 and hold a moment to write · Rub with the back of a closed fist to wipe';
                const FOG_TURN_HINT = 'To wipe, turn your hand so the back of your closed fist faces the screen';
                const FOG_BACK_HINT = 'To write, turn your palm toward the screen';
                const FOG_HINT_FALLBACK = "Couldn't load face tracking — press and hold the screen to breathe on it instead";
                const FOG_LOADING = 'Loading breath detection… 🌫️';
                const TAU = Math.PI * 2;
                const fogBlurOK = (typeof CanvasRenderingContext2D !== 'undefined') && ('filter' in CanvasRenderingContext2D.prototype);

                let faceLib = null,
                    faceInstance = null,
                    faceState = 'idle', // idle | loading | ready | failed
                    faceTick = 0,
                    faceBusy = false;
                let fogMask = null, fogMaskCtx = null, fogTmp = null, fogTmpCtx = null,
                    fogTiny = null, fogTinyCtx = null, fogMid = null, fogMidCtx = null;
                let fogSizeKey = '', fogW = 0, fogH = 0, fogS = 1;
                let fogActive = false, fogLast = 0, fogLastActivity = 0, fogBlowT = 0;
                const mouth = { x: 0, y: 0, faceW: 0, ratio: 0, seen: false, at: 0, blowing: false, openSince: 0, closedSince: 0 };
                let pen = null, pinchSince = 0, pinchLostAt = 0, lastPinchAt = 0, rubPos = null;
                let fogPinching = false, fogFistFrames = 0, fogFrontSince = 0, fogTurnUntil = 0, fogTurnCool = 0;
                let pressFog = null; // press-and-hold fallback, used only if face tracking can't load
                let fogHandPose = null, fogHandAt = 0, fogTip = null, fogFist = null;

                /* ─── the two sliders (hidden behind a button), and their auto-hide ─── */
                const FOG_CFG_KEY = 'mw.fog.cfg';
                const fogCfg = { reach: 45, thick: 36 };
                try {
                    const j = JSON.parse(localStorage.getItem(FOG_CFG_KEY) || 'null');
                    if (j && isFinite(j.reach)) fogCfg.reach = Math.max(5, Math.min(100, +j.reach));
                    if (j && isFinite(j.thick)) fogCfg.thick = Math.max(0, Math.min(100, +j.thick));
                } catch (err) {}
                const fogPanel = document.getElementById('mwFogPanel'),
                    fogReachEl = document.getElementById('mwFogReach'),
                    fogThickEl = document.getElementById('mwFogThick'),
                    fogSettingsBtn = document.getElementById('mwFogSettingsBtn');
                let fogPreview = null; // {kind, at}: a quick on-screen preview while a slider moves
                let fogPanelTimer = 0,
                    fogPanelHold = false;
                const fogPanelOpen = () => !!(fogPanel && fogPanel.classList.contains('show'));
                function fogPanelBump() { // restart the 2-second countdown (paused while a finger is on the panel)
                    clearTimeout(fogPanelTimer);
                    if (fogPanelHold || !fogPanelOpen()) return;
                    fogPanelTimer = setTimeout(() => fogPanelShow(false), 2000);
                }
                function fogPanelShow(on) {
                    if (!fogPanel) return;
                    clearTimeout(fogPanelTimer);
                    fogPanel.classList.toggle('show', !!on);
                    if (fogSettingsBtn) fogSettingsBtn.classList.toggle('active', !!on);
                    if (!on) fogPanelHold = false;
                    else fogPanelBump();
                }
                function fogPanelSync() { // settings button exists only in Fog mode
                    if (fogSettingsBtn) fogSettingsBtn.classList.toggle('hidden', mode !== 'fog');
                    fogPanelShow(false);
                }
                [[fogReachEl, 'reach'], [fogThickEl, 'thick']].forEach(([el, key]) => {
                    if (!el) return;
                    el.value = fogCfg[key];
                    el.addEventListener('input', () => {
                        fogCfg[key] = +el.value;
                        fogPreview = { kind: key, at: performance.now() };
                        try { localStorage.setItem(FOG_CFG_KEY, JSON.stringify(fogCfg)); } catch (err) {}
                        fogPanelBump();
                    });
                    el.addEventListener('keydown', fogPanelBump);
                });
                if (fogPanel) fogPanel.addEventListener('pointerdown', () => { fogPanelHold = true; clearTimeout(fogPanelTimer); });
                ['pointerup', 'pointercancel'].forEach((ev) => window.addEventListener(ev, () => {
                    if (!fogPanelHold) return;
                    fogPanelHold = false;
                    fogPanelBump();
                }));
                if (fogSettingsBtn) fogSettingsBtn.addEventListener('click', () => fogPanelShow(!fogPanelOpen()));
                // touching anywhere else on the screen closes the panel straight away
                overlay.addEventListener('pointerdown', (e) => {
                    if (!fogPanelOpen()) return;
                    if (fogPanel.contains(e.target) || (fogSettingsBtn && fogSettingsBtn.contains(e.target))) return;
                    fogPanelShow(false);
                }, true);

                const fogMaxReach = () => Math.min(canvas.width, canvas.height) * (0.12 + 0.78 * fogCfg.reach / 100);
                const fogPenWidth = () => Math.max(8, Math.min(canvas.width, canvas.height) * (0.02 + 0.1 * fogCfg.thick / 100));
                const fogScale = () => Math.min(canvas.width, canvas.height) / 400;

                function fogCanvas(w, h) {
                    const c = document.createElement('canvas');
                    c.width = w;
                    c.height = h;
                    return c;
                }

                function fogEnsure() {
                    const W = canvas.width,
                        H = canvas.height;
                    if (!W || !H) return false;
                    const key = W + 'x' + H;
                    if (fogMask && key === fogSizeKey) return true;
                    const old = fogMask; // keep the fog if the screen is resized or rotated
                    fogSizeKey = key;
                    fogS = Math.min(1, 900 / Math.max(W, H)); // the mask never needs more than ~900px on its long side
                    fogW = Math.max(2, Math.round(W * fogS));
                    fogH = Math.max(2, Math.round(H * fogS));
                    fogMask = fogCanvas(fogW, fogH);
                    fogMaskCtx = fogMask.getContext('2d');
                    if (old) fogMaskCtx.drawImage(old, 0, 0, fogW, fogH);
                    fogTmp = fogCanvas(fogW, fogH);
                    fogTmpCtx = fogTmp.getContext('2d');
                    fogTiny = fogCanvas(Math.max(8, Math.ceil(W / 11)), Math.max(8, Math.ceil(H / 11)));
                    fogTinyCtx = fogTiny.getContext('2d');
                    fogMid = fogCanvas(Math.max(16, Math.ceil(W / 3)), Math.max(16, Math.ceil(H / 3)));
                    fogMidCtx = fogMid.getContext('2d');
                    pen = null;
                    return true;
                }

                function fogReset() {
                    if (fogMaskCtx) fogMaskCtx.clearRect(0, 0, fogW, fogH);
                    fogActive = false;
                    pen = null;
                    pinchSince = 0;
                    pinchLostAt = 0;
                    lastPinchAt = 0;
                    rubPos = null;
                    fogPinching = false;
                    fogFistFrames = 0;
                    fogFrontSince = 0;
                    fogTurnUntil = 0;
                    fogBackHintUntil = 0;
                    fogBlockedSince = 0;
                    fogBlowT = 0;
                    fogLast = 0;
                    fogLastActivity = 0;
                    faceTick = 0;
                    mouth.blowing = false;
                    mouth.openSince = 0;
                    mouth.closedSince = 0;
                    mouth.seen = false;
                    fogHandPose = null;
                    fogTip = null;
                    fogFist = null;
                    fogLostAt = 0;
                    fogLm = null;
                    fogWipeOn = false;
                    fogFistLostAt = 0;
                }

                /* ─── mask drawing (all native canvas ops) ─── */
                // add breath: a soft, thick-in-the-middle patch
                function fogBlob(x, y, R, a) {
                    const c = fogMaskCtx,
                        s = fogS;
                    c.globalCompositeOperation = 'source-over';
                    const g = c.createRadialGradient(x * s, y * s, 0, x * s, y * s, R * s);
                    g.addColorStop(0, `rgba(255,255,255,${a.toFixed(3)})`);
                    g.addColorStop(0.5, `rgba(255,255,255,${(a * 0.62).toFixed(3)})`);
                    g.addColorStop(1, 'rgba(255,255,255,0)');
                    c.fillStyle = g;
                    c.fillRect((x - R) * s, (y - R) * s, R * 2 * s, R * 2 * s);
                    fogActive = true;
                }

                // clear a path through the fog: crisp soft edge, with a faint denser ridge beside it
                function fogCut(path, w, coreAlpha) {
                    const c = fogMaskCtx;
                    c.save();
                    c.scale(fogS, fogS);
                    c.lineCap = 'round';
                    c.lineJoin = 'round';
                    c.globalCompositeOperation = 'source-atop'; // only touches fog that exists, never re-fogs cleared glass
                    c.strokeStyle = 'rgba(255,255,255,0.08)';
                    c.lineWidth = w * 1.45;
                    c.beginPath();
                    path(c);
                    c.stroke();
                    c.globalCompositeOperation = 'destination-out';
                    c.strokeStyle = 'rgba(0,0,0,0.55)';
                    c.lineWidth = w * 1.07;
                    c.beginPath();
                    path(c);
                    c.stroke();
                    c.strokeStyle = `rgba(0,0,0,${coreAlpha})`;
                    c.lineWidth = w;
                    c.beginPath();
                    path(c);
                    c.stroke();
                    c.restore();
                }

                /* ─── Face: is the mouth held open (a "haaa" breath)? ─── */
                function onFaceResults(res) {
                    if (mode !== 'fog') return;
                    const now = performance.now();
                    const lm = res.multiFaceLandmarks && res.multiFaceLandmarks[0];
                    if (!lm) {
                        mouth.seen = false;
                        mouth.openSince = 0;
                        mouth.closedSince = 0;
                        mouth.blowing = false;
                        return;
                    }
                    const vw = video.videoWidth || 1,
                        vh = video.videoHeight || 1;
                    const d2 = (a, b) => Math.hypot((a.x - b.x) * vw, (a.y - b.y) * vh);
                    const faceH = d2(lm[10], lm[152]) || 1;
                    const ratio = d2(lm[13], lm[14]) / faceH;
                    const mp = mapPoint((lm[13].x + lm[14].x) / 2, (lm[13].y + lm[14].y) / 2);
                    if (mouth.seen && now - mouth.at < 600) {
                        mouth.x += (mp.x - mouth.x) * 0.6;
                        mouth.y += (mp.y - mouth.y) * 0.6;
                    } else {
                        mouth.x = mp.x;
                        mouth.y = mp.y;
                    }
                    mouth.faceW = d2(lm[234], lm[454]) * (cover ? cover.scale : 1);
                    mouth.seen = true;
                    mouth.at = now;
                    mouth.ratio = ratio;
                    if (!mouth.blowing) {
                        if (ratio > FOG_OPEN_ON) {
                            if (!mouth.openSince) mouth.openSince = now;
                            if (now - mouth.openSince > FOG_HOLD_MS) {
                                mouth.blowing = true;
                                mouth.closedSince = 0;
                            }
                        } else {
                            mouth.openSince = 0;
                        }
                    } else if (ratio < FOG_OPEN_OFF) {
                        if (!mouth.closedSince) mouth.closedSince = now;
                        if (now - mouth.closedSince > 180) {
                            mouth.blowing = false;
                            mouth.openSince = 0;
                            mouth.closedSince = 0;
                        }
                    } else {
                        mouth.closedSince = 0;
                    }
                }

                async function fogEnsureFace() {
                    if (faceState === 'ready' || faceState === 'loading') return;
                    faceState = 'loading';
                    const src = 'https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/face_mesh.js';
                    try {
                        await loadScript(src);
                        faceLib = window.FaceMesh;
                        if (!faceLib) throw new Error('FaceMesh not available');
                        faceInstance = new faceLib({ locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}` });
                        faceInstance.setOptions({ maxNumFaces: 1, refineLandmarks: false, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
                        faceInstance.onResults(onFaceResults);
                        await faceInstance.initialize();
                        faceState = 'ready';
                    } catch (err) {
                        console.error('Face tracking failed to load:', err);
                        const bad = document.querySelector(`script[src="${src}"]`);
                        if (bad && bad.dataset.loaded !== 'true') bad.remove();
                        faceInstance = null;
                        faceState = 'failed';
                    }
                }

                // runs from the shared frame loop, right after the hand pass
                async function fogFaceTick() {
                    if (mode !== 'fog' || faceState !== 'ready' || !faceInstance || faceBusy) return;
                    const now = performance.now();
                    // while a hand is writing or wiping, skip the face pass entirely so the pen stays smooth
                    if (fogHandPose && (fogHandPose === 'pinch' || fogHandPose === 'fist') && now - fogHandAt < 350 && !mouth.blowing) return;
                    faceTick++;
                    if (faceTick % 3 !== 0) return; // mouth state changes slowly
                    faceBusy = true;
                    try {
                        await faceInstance.send({ image: video });
                    } catch (err) {
                        console.error('Face frame failed:', err);
                    }
                    faceBusy = false;
                }

                /* ─── Pen: smoothed so handwriting looks like ink, not like a shaky hand ─── */
                function fogEuro(f, x, t) { // One-Euro filter: heavy smoothing when slow, light when fast
                    if (f.t === undefined) { f.x = x; f.dx = 0; f.t = t; return x; }
                    const dt = Math.max(0.001, (t - f.t) / 1000);
                    const aD = 1 / (1 + (1 / TAU) / dt);
                    f.dx += aD * ((x - f.x) / dt - f.dx);
                    const cut = 1.4 + 0.012 * Math.abs(f.dx);
                    const a = 1 / (1 + (1 / (TAU * cut)) / dt);
                    f.x += a * (x - f.x);
                    f.t = t;
                    return f.x;
                }

                function fogPenMove(x, y, now) {
                    if (!pen) pen = { fx: {}, fy: {}, pts: [] };
                    const sx = fogEuro(pen.fx, x, now),
                        sy = fogEuro(pen.fy, y, now);
                    const last = pen.pts[pen.pts.length - 1];
                    if (last && Math.hypot(sx - last.x, sy - last.y) < 1.2) return;
                    pen.pts.push({ x: sx, y: sy });
                    if (pen.pts.length > 3) pen.pts.shift();
                    const n = pen.pts.length,
                        w = fogPenWidth();
                    if (n === 2) {
                        const a = pen.pts[0],
                            b = pen.pts[1];
                        fogCut((c) => { c.moveTo(a.x, a.y); c.lineTo((a.x + b.x) / 2, (a.y + b.y) / 2); }, w, 0.95);
                    } else if (n === 3) {
                        const a = pen.pts[0],
                            b = pen.pts[1],
                            d = pen.pts[2];
                        fogCut((c) => { c.moveTo((a.x + b.x) / 2, (a.y + b.y) / 2); c.quadraticCurveTo(b.x, b.y, (b.x + d.x) / 2, (b.y + d.y) / 2); }, w, 0.95);
                    }
                    fogLastActivity = now;
                }

                // pen up: forget the stroke and require a fresh hold before writing again
                function fogDisarm() {
                    pen = null;
                    pinchSince = 0;
                    pinchLostAt = 0;
                }

                /* ─── Hand: pinch thumb + index (👌, palm toward the screen) = write; closed fist with its BACK
                   toward the screen = wipe ───
                   Tracking is made forgiving on purpose: landmarks are smoothed, a hand that
                   drops out for a moment keeps its state, and every on/off decision uses
                   hysteresis so one noisy frame can't flip it. */
                let fogLostAt = 0,
                    fogLm = null,
                    fogWipeOn = false,
                    fogFistLostAt = 0,
                    fogDbg = '';
                let fogFlip = 1, // learned: +1 if MediaPipe's left/right label works as assumed, -1 if it is inverted on this device
                    fogFace = 0, // smoothed: which side of the hand faces the screen. Positive = the back, negative = the palm
                    fogLabelAvg = 0,
                    fogPinchBack = 0,
                    fogPinchFront = 0,
                    fogHolds = 0, // how many separate times a pinch was held (so one long back-side pinch can never trigger the flip)
                    fogShapePinchAt = 0,
                    fogBlockedSince = 0,
                    fogBackHintUntil = 0,
                    fogBackHintCool = 0;
                try { if (localStorage.getItem('mw.fog.flip2') === '-1') fogFlip = -1; } catch (err) {}
                const FOG_DEBUG = (() => { try { return localStorage.getItem('mw.fog.debug') === '1'; } catch (err) { return false; } })();

                function fogApplyHandOptions() { // fog mode lets the tracker hold on through pinches and fists
                    if (!handsInstance) return;
                    try {
                        handsInstance.setOptions(mode === 'fog' ? { minDetectionConfidence: 0.5, minTrackingConfidence: 0.35 } : { minDetectionConfidence: 0.6, minTrackingConfidence: 0.6 });
                    } catch (err) {}
                }

                function fogSmoothLandmarks(lm, now) {
                    if (!fogLm || now - fogHandAt > 400) {
                        fogLm = lm.map((p) => ({ x: p.x, y: p.y, z: p.z }));
                        return fogLm;
                    }
                    for (let i = 0; i < 21; i++) {
                        const o = fogLm[i],
                            n = lm[i];
                        o.x += (n.x - o.x) * 0.55;
                        o.y += (n.y - o.y) * 0.55;
                        o.z += (n.z - o.z) * 0.55;
                    }
                    return fogLm;
                }

                // every distance is divided by the hand's own size (wrist → middle knuckle), so it works near or far
                function fogFeatures(lm) {
                    const vw = video.videoWidth || 1,
                        vh = video.videoHeight || 1;
                    const d = (i, j) => Math.hypot((lm[i].x - lm[j].x) * vw, (lm[i].y - lm[j].y) * vh);
                    const size = d(0, 9) || 1;
                    const ax = (lm[5].x - lm[0].x) * vw,
                        ay = (lm[5].y - lm[0].y) * vh,
                        bx = (lm[17].x - lm[0].x) * vw,
                        by = (lm[17].y - lm[0].y) * vh;
                    return {
                        gap: d(4, 8) / size, // thumb tip ↔ index tip
                        reach: d(8, 5) / size, // index tip ↔ its knuckle: tiny in a fist, large in a pinch
                        curled: [[8, 5], [12, 9], [16, 13], [20, 17]].map(([t, m]) => d(t, 0) / (d(m, 0) || 1)), // index, middle, ring, pinky: fingertip vs knuckle distance from the wrist, ~2 open, ~1 closed
                        cross: (ax * by - ay * bx) / (size * size) // winding of wrist → index knuckle → pinky knuckle: flips between palm and back
                    };
                }

                // depth cue: from the back the fingers curl AWAY from the camera, from the palm side TOWARD it
                function fogBackScore(lm) {
                    const size = Math.hypot(lm[0].x - lm[9].x, lm[0].y - lm[9].y) || 0.1;
                    const avg = (ids) => ids.reduce((a, i) => a + lm[i].z, 0) / ids.length;
                    const mcp = avg([5, 9, 13, 17]);
                    return ((avg([6, 10, 14, 18]) - mcp) + 0.5 * (avg([8, 12, 16, 20]) - mcp)) / size;
                }

                // Which side of the hand faces the screen, right now? Positive = the back.
                // Main cue: the 2D winding of the knuckles + which hand it is (the tracker's left/right label, smoothed).
                // Helper cue: finger depth, which only means something once the fingers curl, so it counts for little otherwise.
                function fogFacingNow(lm, ft, labelSign, curledHand) {
                    const zc = Math.max(-1, Math.min(1, fogBackScore(lm) / 0.4));
                    if (!labelSign || Math.abs(ft.cross) < 0.08) return zc * (curledHand ? 1 : 0.5);
                    const geo = labelSign * Math.sign(ft.cross) * fogFlip * Math.min(1, Math.abs(ft.cross) / 0.3);
                    const wz = curledHand ? 0.4 : 0.15;
                    return (1 - wz) * geo + wz * zc;
                }

                // People write with the palm toward the screen, so if almost every pinch — across at least two separate
                // holds — looks like a "back" pinch, the tracker's left/right label must be inverted on this device:
                // flip it, and remember that.
                function fogLearnPinch(F) {
                    if (Math.abs(F) < 0.3) return;
                    if (F > 0) fogPinchBack++; else fogPinchFront++;
                    const total = fogPinchBack + fogPinchFront;
                    if (total >= 45 && fogHolds >= 2 && fogPinchBack > total * 0.85) {
                        fogFlip = -fogFlip;
                        fogFace = -fogFace;
                        fogPinchBack = 0;
                        fogPinchFront = 0;
                        fogHolds = 0;
                        try { localStorage.setItem('mw.fog.flip2', String(fogFlip)); } catch (err) {}
                    } else if (total > 120) {
                        fogPinchBack *= 0.5;
                        fogPinchFront *= 0.5;
                    }
                }

                // hand gone for good (or the mode changed): drop everything that depends on it
                function fogResetHandState() {
                    fogHandPose = null;
                    fogTip = null;
                    fogFist = null;
                    fogPinching = false;
                    fogDisarm();
                    rubPos = null;
                    fogWipeOn = false;
                    fogFistLostAt = 0;
                    fogFace = 0;
                    fogLabelAvg = 0;
                    fogBlockedSince = 0;
                    fogFistFrames = 0;
                    fogFrontSince = 0;
                    fogLm = null;
                    lastLandmarks = null;
                }

                function fogOnHands(results) {
                    const now = performance.now();
                    const det = !!(results.multiHandLandmarks && results.multiHandLandmarks.length);
                    if (!det) { // keep the state for a moment: a one-frame dropout must not cut a letter or a wipe (see fogUpdate)
                        if (!fogLostAt) fogLostAt = now;
                        return;
                    }
                    fogLostAt = 0;
                    const raw = results.multiHandLandmarks[0];
                    lastLandmarks = raw;
                    if (!fogEnsure()) return;
                    const fresh = !fogLm || now - fogHandAt > 400; // first frame of a newly seen hand
                    const lm = fogSmoothLandmarks(raw, now);
                    const ft = fogFeatures(lm);
                    // which hand: the label is smoothed so one wrong frame can't flip it
                    const label = results.multiHandedness && results.multiHandedness[0] && results.multiHandedness[0].label;
                    const ls = label === 'Left' ? 1 : label === 'Right' ? -1 : 0;
                    if (ls) fogLabelAvg = fresh ? ls : fogLabelAvg + (ls - fogLabelAvg) * 0.2;
                    const labelSign = Math.abs(fogLabelAvg) > 0.2 ? Math.sign(fogLabelAvg) : 0;
                    // hand shapes. A pinch needs the other fingers mostly out (the 👌 shape): a closed fist with the thumb
                    // resting on the index finger is not a pinch.
                    const wasPinching = fogPinching;
                    const othersOut = [1, 2, 3].filter((i) => ft.curled[i] > 1.45).length;
                    const shapePinch = ft.gap < (wasPinching ? 0.4 : 0.27) && ft.reach > (wasPinching ? 0.28 : 0.34) && othersOut >= (wasPinching ? 1 : 2);
                    const curledCount = ft.curled.filter((r) => r < (fogFistFrames > 0 || fogWipeOn ? 1.55 : 1.4)).length;
                    const fistShape = !shapePinch && curledCount >= 3;
                    // which side faces the screen
                    const F = fogFacingNow(lm, ft, labelSign, fistShape);
                    fogFace = fresh ? F : fogFace + (F - fogFace) * 0.35;
                    if (shapePinch) {
                        if (now - fogShapePinchAt > 300) fogHolds++;
                        fogShapePinchAt = now;
                        fogLearnPinch(F);
                    }
                    const backNow = fogFace > (wasPinching ? 0.45 : 0.25); // easy to keep, deliberate to start
                    const pinching = shapePinch && !backNow; // writing only works with the palm side toward the screen
                    const blocked = shapePinch && backNow;
                    fogPinching = pinching;
                    fogHandPose = pinching ? 'pinch' : blocked ? 'blocked' : fistShape ? 'fist' : 'other';
                    fogHandAt = now;
                    fogTip = mapPoint((raw[4].x + raw[8].x) / 2, (raw[4].y + raw[8].y) / 2); // the pen sits where the two fingertips meet
                    fogFist = null;
                    if (blocked) { // a pinch seen from the back: explain, once in a while
                        if (!fogBlockedSince) fogBlockedSince = now;
                        if (now - fogBlockedSince > 700 && now > fogBackHintCool) {
                            fogBackHintUntil = now + 3000;
                            fogBackHintCool = now + 9000;
                        }
                    } else {
                        fogBlockedSince = 0;
                    }
                    if (pinching) {
                        lastPinchAt = now;
                        pinchLostAt = 0;
                        rubPos = null;
                        fogWipeOn = false;
                        fogFistFrames = 0;
                        fogFrontSince = 0;
                        if (!pinchSince) pinchSince = now;
                        if (now - pinchSince >= FOG_ARM_MS) {
                            if (pen) { // hand came back after a dropout somewhere else: start a new stroke instead of drawing a long line
                                const l = pen.pts[pen.pts.length - 1];
                                if (l && Math.hypot(fogTip.x - l.x, fogTip.y - l.y) > Math.min(canvas.width, canvas.height) * 0.2) pen = null;
                            }
                            fogPenMove(fogTip.x, fogTip.y, now); // the pen touches the glass only after a short hold
                        }
                        fogDbg = 'PINCH face ' + fogFace.toFixed(2) + ' gap ' + ft.gap.toFixed(2) + ' out ' + othersOut + ' ' + (label || '-') + ' flip ' + fogFlip;
                        return;
                    }
                    if (pinchSince && !pinchLostAt) pinchLostAt = now; // a brief release/blip doesn't end the stroke (see fogUpdate)
                    // wipe: a CLOSED fist whose BACK faces the screen, not right after a pinch
                    let wiping = false;
                    if (fistShape && now - lastPinchAt > 350) {
                        fogFistLostAt = 0;
                        fogFistFrames++;
                        wiping = fogFistFrames >= 2 && fogFace > (fogWipeOn ? -0.1 : 0.2); // easier to keep than to start
                        if (!wiping && fogFace < 0) { // palm-side fist: wipe nothing, but explain once in a while
                            if (!fogFrontSince) fogFrontSince = now;
                            if (now - fogFrontSince > 900 && now > fogTurnCool) {
                                fogTurnUntil = now + 3000;
                                fogTurnCool = now + 9000;
                            }
                        } else {
                            fogFrontSince = 0;
                        }
                        fogDbg = 'fist ' + (wiping ? 'BACK' : 'front') + ' face ' + fogFace.toFixed(2) + ' ' + (label || '-') + ' flip ' + fogFlip;
                    } else {
                        if (fogWipeOn) { // pose flickered for a frame mid-wipe: carry on briefly instead of stopping
                            if (!fogFistLostAt) fogFistLostAt = now;
                            if (now - fogFistLostAt < 150) wiping = true;
                        }
                        if (!wiping) {
                            fogFistFrames = 0;
                            fogFrontSince = 0;
                        }
                        fogDbg = (blocked ? 'pinch from the BACK (ignored)' : 'hand ' + fogHandPose) + ' face ' + fogFace.toFixed(2) + ' curled ' + curledCount + ' ' + (label || '-') + ' flip ' + fogFlip;
                    }
                    fogWipeOn = wiping;
                    if (wiping) {
                        const ids = [0, 5, 9, 13, 17];
                        const c = mapPoint(ids.reduce((a, i) => a + lm[i].x, 0) / ids.length, ids.reduce((a, i) => a + lm[i].y, 0) / ids.length);
                        const vw = video.videoWidth || 1,
                            vh = video.videoHeight || 1;
                        const palmW = Math.hypot((lm[5].x - lm[17].x) * vw, (lm[5].y - lm[17].y) * vh) * (cover ? cover.scale : 1);
                        const minSide = Math.min(canvas.width, canvas.height);
                        const r = Math.max(20 * fogScale(), Math.min(minSide * 0.17, palmW * 0.85));
                        fogFist = { x: c.x, y: c.y, r };
                        if (rubPos && Math.hypot(c.x - rubPos.x, c.y - rubPos.y) >= 2) {
                            const a = rubPos;
                            fogCut((cx) => { cx.moveTo(a.x, a.y); cx.lineTo(c.x, c.y); }, r * 2, 0.78);
                            fogLastActivity = now;
                        }
                        rubPos = { x: c.x, y: c.y };
                    } else {
                        rubPos = null;
                    }
                }

                /* ─── Per-frame update + draw ─── */
                function fogUpdate(now, dt) {
                    const faceFresh = mouth.seen && now - mouth.at < 600;
                    const blowing = (mouth.blowing && faceFresh) || !!pressFog;
                    if (blowing) {
                        fogBlowT = Math.min(1, fogBlowT + dt / 1.4);
                        const pos = pressFog || mouth;
                        const R = fogMaxReach() * (0.55 + 0.45 * fogBlowT); // grows to the slider's reach while you keep breathing
                        const a = Math.min(0.5, 4.2 * dt);
                        for (let i = 0; i < 2; i++) { // two slightly offset blobs make the patch edge organic
                            fogBlob(pos.x + (Math.random() - 0.5) * R * 0.16, pos.y + (Math.random() - 0.5) * R * 0.16, R * (0.85 + Math.random() * 0.3), a * 0.62);
                        }
                        fogLastActivity = now;
                    } else {
                        fogBlowT = Math.max(0, fogBlowT - dt * 1.5);
                    }
                    if (pinchLostAt && now - pinchLostAt > 220) fogDisarm();
                    if (fogLostAt && now - fogLostAt > 350) { // hand really gone
                        fogLostAt = 0;
                        fogResetHandState();
                    }
                }

                function fogComposite() {
                    if (!fogActive || !(video.readyState >= 2 && cover)) return;
                    const W = canvas.width,
                        H = canvas.height;
                    // 1. the live camera, shrunk to a tiny blurred copy (the oversize margin keeps the blur from fading at the edges)
                    const t = fogTinyCtx,
                        tw = fogTiny.width,
                        th = fogTiny.height,
                        kx = tw / W,
                        ky = th / H;
                    t.setTransform(1, 0, 0, 1, 0, 0);
                    t.clearRect(0, 0, tw, th);
                    t.filter = fogBlurOK ? 'blur(1.7px)' : 'none';
                    t.setTransform(-1, 0, 0, 1, tw, 0);
                    t.drawImage(video, cover.offsetX * kx - 3, cover.offsetY * ky - 3, cover.dispW * kx + 6, cover.dispH * ky + 6);
                    t.setTransform(1, 0, 0, 1, 0, 0);
                    t.filter = 'none';
                    // 2. scale up in two soft steps → smooth, creamy blur
                    fogMidCtx.imageSmoothingEnabled = true;
                    fogMidCtx.imageSmoothingQuality = 'high';
                    fogMidCtx.drawImage(fogTiny, 0, 0, fogMid.width, fogMid.height);
                    const c = fogTmpCtx;
                    c.globalCompositeOperation = 'source-over';
                    c.globalAlpha = 1;
                    c.imageSmoothingEnabled = true;
                    c.imageSmoothingQuality = 'high';
                    c.drawImage(fogMid, 0, 0, fogW, fogH);
                    // 3. milky blue-white tint
                    c.fillStyle = 'rgba(226,231,247,0.54)';
                    c.fillRect(0, 0, fogW, fogH);
                    // 4. keep only what the fog mask covers, then lay it over the picture
                    c.globalCompositeOperation = 'destination-in';
                    c.drawImage(fogMask, 0, 0);
                    c.globalCompositeOperation = 'source-over';
                    ctx.save();
                    ctx.globalAlpha = 0.97;
                    ctx.imageSmoothingEnabled = true;
                    ctx.drawImage(fogTmp, 0, 0, W, H);
                    ctx.restore();
                }

                function fogDrawCursors(now) {
                    const k = fogScale();
                    // mouth ring: fills while you hold your mouth open, then the fog starts
                    if (mouth.seen && now - mouth.at < 600 && !mouth.blowing) {
                        const prog = mouth.openSince ? Math.min(1, (now - mouth.openSince) / FOG_HOLD_MS) : 0;
                        ctx.save();
                        ctx.lineWidth = 2;
                        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
                        ctx.beginPath();
                        ctx.arc(mouth.x, mouth.y, 17 * k, 0, TAU);
                        ctx.stroke();
                        if (prog > 0) {
                            ctx.strokeStyle = 'rgba(255,255,255,0.85)';
                            ctx.lineWidth = 2.5;
                            ctx.beginPath();
                            ctx.arc(mouth.x, mouth.y, 17 * k, -Math.PI / 2, -Math.PI / 2 + TAU * prog);
                            ctx.stroke();
                        }
                        ctx.restore();
                    }
                    if (fogTip && now - fogHandAt < 300) {
                        ctx.save();
                        const rr = fogPenWidth() / 2;
                        if (fogHandPose === 'pinch') {
                            const prog = pinchSince ? Math.min(1, (now - pinchSince) / FOG_ARM_MS) : 0;
                            if (prog < 1) { // getting ready: ring fills, pen not down yet
                                ctx.strokeStyle = 'rgba(255,255,255,0.35)';
                                ctx.lineWidth = 1.5;
                                ctx.beginPath();
                                ctx.arc(fogTip.x, fogTip.y, rr, 0, TAU);
                                ctx.stroke();
                                ctx.strokeStyle = 'rgba(255,255,255,0.95)';
                                ctx.lineWidth = 2.5;
                                ctx.beginPath();
                                ctx.arc(fogTip.x, fogTip.y, rr + 5 * k, -Math.PI / 2, -Math.PI / 2 + TAU * prog);
                                ctx.stroke();
                            } else { // pen down
                                ctx.strokeStyle = 'rgba(255,255,255,0.8)';
                                ctx.lineWidth = 1.8;
                                ctx.beginPath();
                                ctx.arc(fogTip.x, fogTip.y, rr, 0, TAU);
                                ctx.stroke();
                                ctx.shadowColor = 'rgba(255,255,255,0.9)';
                                ctx.shadowBlur = 10;
                                ctx.fillStyle = 'rgba(255,255,255,0.95)';
                                ctx.beginPath();
                                ctx.arc(fogTip.x, fogTip.y, 3 * k, 0, TAU);
                                ctx.fill();
                            }
                        } else if (fogFist) { // wiping
                            ctx.strokeStyle = 'rgba(255,255,255,0.55)';
                            ctx.lineWidth = 2;
                            ctx.setLineDash([6, 6]);
                            ctx.beginPath();
                            ctx.arc(fogFist.x, fogFist.y, fogFist.r, 0, TAU);
                            ctx.stroke();
                        } else if (fogHandPose !== 'fist') { // pen up: faint dashed ring shows where the pen would land
                            ctx.strokeStyle = 'rgba(255,255,255,0.4)';
                            ctx.lineWidth = 1.5;
                            ctx.setLineDash([4, 5]);
                            ctx.beginPath();
                            ctx.arc(fogTip.x, fogTip.y, rr, 0, TAU);
                            ctx.stroke();
                        }
                        ctx.restore();
                    }
                    // while a slider moves, show what it changes
                    if (fogPreview) {
                        const t = (now - fogPreview.at) / 1100;
                        if (t >= 1) {
                            fogPreview = null;
                        } else {
                            ctx.save();
                            ctx.globalAlpha = 1 - t * t;
                            ctx.strokeStyle = 'rgba(255,255,255,0.9)';
                            ctx.lineWidth = 2;
                            if (fogPreview.kind === 'reach') {
                                const live = mouth.seen && now - mouth.at < 600;
                                ctx.setLineDash([8, 8]);
                                ctx.beginPath();
                                ctx.arc(live ? mouth.x : canvas.width / 2, live ? mouth.y : canvas.height / 2, fogMaxReach(), 0, TAU);
                                ctx.stroke();
                            } else {
                                ctx.fillStyle = 'rgba(255,255,255,0.28)';
                                ctx.beginPath();
                                ctx.arc(canvas.width / 2, canvas.height / 2, fogPenWidth() / 2, 0, TAU);
                                ctx.fill();
                                ctx.stroke();
                            }
                            ctx.restore();
                        }
                    }
                }

                function fogDrawDebug(now) { // localStorage.setItem('mw.fog.debug','1') in the console to see what the tracker decides
                    ctx.save();
                    ctx.font = '12px monospace';
                    ctx.fillStyle = 'rgba(0,0,0,0.55)';
                    ctx.fillRect(8, 64, Math.min(canvas.width - 16, 520), 38);
                    ctx.fillStyle = '#fff';
                    ctx.fillText(fogDbg.slice(0, 80), 14, 80);
                    ctx.fillText('mouth ' + mouth.ratio.toFixed(3) + (mouth.blowing ? ' BLOWING' : '') + ' · hand ' + (fogTip && now - fogHandAt < 400 ? 'seen' : 'lost'), 14, 96);
                    ctx.restore();
                }

                function fogRender(now) {
                    if (!fogEnsure()) return;
                    const dt = fogLast ? Math.min(0.05, (now - fogLast) / 1000) : 0.016;
                    fogLast = now;
                    fogUpdate(now, dt);
                    fogComposite();
                    fogDrawCursors(now);
                    if (FOG_DEBUG) fogDrawDebug(now);
                    // one place decides what the hint says and whether it shows
                    const turn = now < fogTurnUntil;
                    const text = turn ? FOG_TURN_HINT : now < fogBackHintUntil ? FOG_BACK_HINT : faceState === 'loading' ? FOG_LOADING : faceState === 'failed' ? FOG_HINT_FALLBACK : FOG_HINT;
                    if (hint.textContent !== text) hint.textContent = text;
                    const handNow = fogTip && now - fogHandAt < 800;
                    const busy = handNow || mouth.blowing || fogActive || !!pressFog;
                    const wanted = turn || now < fogBackHintUntil || faceState === 'loading' || faceState === 'failed' || (!busy && now - fogLastActivity > 5000);
                    hint.classList.toggle('hidden', !wanted || fogPanelOpen());
                }

                // press-and-hold fallback: only when face tracking couldn't load
                function fogPointerPos(e) {
                    const rc = canvas.getBoundingClientRect();
                    return { x: (e.clientX - rc.left) * (canvas.width / rc.width), y: (e.clientY - rc.top) * (canvas.height / rc.height) };
                }
                canvas.addEventListener('pointerdown', (e) => {
                    if (mode !== 'fog' || overlay.hidden || faceState !== 'failed' || fogPanelOpen()) return;
                    pressFog = fogPointerPos(e);
                    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
                });
                ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => canvas.addEventListener(ev, () => { pressFog = null; }));

                // While the wand is open the site's cursor trails (hearts, petals, sparks, aura…) must stay silent.
                // They all listen for mouse/pointer movement on window or document, so this capture-phase listener
                // (which runs before any of them) swallows those events — after first feeding the fog fallback.
                ['mousemove', 'pointermove'].forEach((type) => window.addEventListener(type, (e) => {
                    if (!document.body.classList.contains('mw-scroll-locked')) return;
                    if (type === 'pointermove' && pressFog) pressFog = fogPointerPos(e);
                    e.stopImmediatePropagation();
                }, true));

                function onHandsResults(results) {
                    if (mode === 'fog') { fogOnHands(results); return; }
                    const handDetected = !!(results.multiHandLandmarks && results.multiHandLandmarks.length);
                    hint.classList.toggle('hidden', handDetected);
                    lastLandmarks = handDetected ? results.multiHandLandmarks[0] : null;
                    if (!handDetected) {
                        dwellPos = null;
                        lastFlowerPos = null;
                        fistLitIndex = 0;
                        btsPalmReady = false;
                        btsGestureHoldSince = 0;
                        btsWasFist = false;
                        return;
                    }

                    const lm = lastLandmarks;
                    const now = performance.now();

                    if (mode === 'bts') {
                        // Palm center ≈ midpoint between the index and
                        // pinky knuckles; palm width ≈ distance between
                        // them, scaled up to a comfortable photo size.
                        // This only sizes new spawns and positions the
                        // "ready" hand marker now — active photos roam
                        // on their own (see render()), they don't
                        // follow your hand around.
                        const knuckleA = lm[5],
                            knuckleB = lm[17];
                        const centerNorm = { x: (knuckleA.x + knuckleB.x) / 2, y: (knuckleA.y + knuckleB.y) / 2 };
                        btsPalmPos = mapPoint(centerNorm.x, centerNorm.y);
                        const widthNorm = dist3(knuckleA, knuckleB);
                        const pxWidth = cover ? widthNorm * cover.dispW : 100;
                        // Sized relative to the actual screen, not a
                        // fixed pixel cap — a flat 260px cap looked
                        // huge on a ~380px-wide phone canvas but tiny
                        // on a desktop one. minSide scales both floor
                        // and ceiling to whatever screen this actually is.
                        const minSide = Math.min(canvas.width, canvas.height);
                        btsPalmSize = Math.max(minSide * 0.16, Math.min(minSide * 0.30, pxWidth * 1.7));

                        const pose = classifyHandPose(lm);
                        const extCount = countExtendedFingers(lm);
                        btsPalmReady = pose === 'open';

                        // Require the 2/3-finger pose to hold steady for
                        // a beat before it counts as a summon — a single
                        // misread frame while the hand is opening from a
                        // fist (or closing from a flat palm) would
                        // otherwise fire a spawn it shouldn't.
                        const isSummonPose = (extCount === 2 || extCount === 3) && !btsActiveSpawn;
                        if (isSummonPose) {
                            if (!btsGestureHoldSince) btsGestureHoldSince = now;
                            if (now - btsGestureHoldSince > BTS_GESTURE_HOLD_MS) {
                                trySummonBts(now);
                                btsGestureHoldSince = 0;
                            }
                        } else {
                            btsGestureHoldSince = 0;
                        }

                        if (pose === 'fist' && !btsWasFist && btsActiveSpawn && !btsActiveSpawn.missedAt) {
                            // Only counts as a catch at the MOMENT the
                            // hand closes into a fist (the open→fist
                            // transition) while that fist is near the
                            // photo — not just "hand currently happens
                            // to be closed and near it". Without the
                            // !btsWasFist check here, closing your fist
                            // as a miss and then simply dragging that
                            // still-closed hand over to the photo
                            // afterward would also register as a catch,
                            // which isn't a real catch. This way, a miss
                            // requires opening your hand and closing it
                            // again, right over the photo, for another
                            // real attempt.
                            const dist = Math.hypot(btsPalmPos.x - btsActiveSpawn.x, btsPalmPos.y - btsActiveSpawn.y);
                            if (dist < btsActiveSpawn.size * BTS_CATCH_RADIUS_FACTOR) catchBtsSpawn();
                        }
                        btsWasFist = pose === 'fist';
                        return;
                    }

                    const pose = classifyHandPose(lm);

                    if (pose === 'point') {
                        // If a clear was in progress, let it finish for
                        // real — empty the old trail right away instead
                        // of cancelling the fade, which used to snap
                        // the half-vanished flowers/stars back to full
                        // opacity. Pointing again always starts a fresh
                        // trail, never resurrects the one being thrown out.
                        if (clearing) {
                            clearing = false;
                            particles = [];
                            stars = [];
                        }
                        fistLitIndex = 0;
                        const tip = lm[8]; // index fingertip
                        const { x, y } = mapPoint(tip.x, tip.y);
                        if (mode === 'flowers') onFingertipFlower(x, y, now);
                        else onFingertipConstellation(x, y, now);
                    } else if (pose === 'fist') {
                        dwellPos = null;
                        lastFlowerPos = null;
                        // Hold a fist to light the stars you've placed,
                        // oldest first; re-closing the fist replays it.
                        if (mode === 'constellation' && stars.length) {
                            if (fistLitIndex === 0) fistLitLastAt = now;
                            if (fistLitIndex < stars.length && now - fistLitLastAt > FIST_LIGHT_INTERVAL) {
                                fistLitIndex++;
                                fistLitLastAt = now;
                            }
                        }
                    } else if (pose === 'open') {
                        dwellPos = null;
                        lastFlowerPos = null;
                        beginClear();
                    } else {
                        // ambiguous shape — leave everything exactly as
                        // it is, draw and light nothing new
                        dwellPos = null;
                        lastFlowerPos = null;
                        fistLitIndex = 0;
                    }
                }

                async function sendFrameLoop() {
                    if (!sendLoopActive || !handsInstance || video.readyState < 2) {
                        if (sendLoopActive) requestAnimationFrame(sendFrameLoop);
                        return;
                    }
                    await handsInstance.send({ image: video });
                    await fogFaceTick();
                    requestAnimationFrame(sendFrameLoop);
                }

                async function startCamera() {
                    startScreen.classList.add('hidden');
                    hint.textContent = 'Loading the magic… ✨';
                    hint.classList.remove('hidden');
                    resizeCanvas();
                    render();

                    try {
                        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
                        video.srcObject = stream;
                        await video.play();
                        await new Promise((resolve, reject) => {
                            if (video.readyState >= 2) return resolve();
                            video.onloadedmetadata = resolve;
                            setTimeout(() => reject(new Error('Camera feed took too long to become ready')), 8000);
                        });
                        cover = computeCover();
                    } catch (err) {
                        console.error('Camera access failed:', err);
                        hint.textContent = "Couldn't access the camera — check your browser's camera permission for this site.";
                        startScreen.classList.remove('hidden');
                        return;
                    }

                    topbar.classList.remove('hidden');
                    bottomControls.classList.remove('hidden');
                    cameraStarted = true;
                    hint.textContent = 'Point to draw · Hold your fist to light stars · Open your hand to clear';

                    try {
                        await ensureHandsLoaded();
                        if (!handsInstance) {
                            handsInstance = new handsLib({
                                locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
                            });
                            handsInstance.setOptions({
                                maxNumHands: 1,
                                modelComplexity: 1,
                                minDetectionConfidence: 0.6,
                                minTrackingConfidence: 0.6
                            });
                            handsInstance.onResults(onHandsResults);
                            fogApplyHandOptions();
                        }
                        sendLoopActive = true;
                        sendFrameLoop();
                        if (mode === 'fog') { hint.textContent = FOG_HINT; fogEnsureFace(); }
                    } catch (err) {
                        console.error('Hand tracking failed to load:', err);
                        hint.textContent = 'Could not load hand tracking — check your connection and try again.';
                    }
                }

                // Sub-screens opened INSIDE the wand — gallery, BTS
                // collection, the bare lightbox, the BTS card preview.
                // These don't each get their own history entry; the
                // whole wand session holds just one, and each device
                // back press pops the innermost sub-screen off this
                // local stack until none remain, then finally exits
                // the wand. See handleWandBack / openWand below.
                let wandScreenStack = [];
                function pushWandScreen(hideFn) { wandScreenStack.push(hideFn); }
                function popWandScreenIfMatches(hideFn) {
                    const idx = wandScreenStack.lastIndexOf(hideFn);
                    if (idx !== -1) wandScreenStack.splice(idx, 1);
                }
                function handleWandBack() {
                    if (wandScreenStack.length) {
                        const hideFn = wandScreenStack.pop();
                        hideFn();
                        openBackable('mw-overlay', handleWandBack);
                    } else {
                        closeWand();
                    }
                }

                function openWand() {
                    overlay.hidden = false;
                    document.body.classList.add('mw-scroll-locked');
                    particles = [];
                    stars = [];
                    clearing = false;
                    dwellPos = null;
                    lastFlowerPos = null;
                    fistLitIndex = 0;
                    lastLandmarks = null;
                    fogReset();
                    pressFog = null;
                    fogPanelSync();
                    cameraStarted = false;
                    wandScreenStack = [];
                    startScreen.classList.remove('hidden');
                    topbar.classList.add('hidden');
                    bottomControls.classList.add('hidden');
                    hint.classList.add('hidden');
                    gallery.classList.add('hidden');
                    lightbox.classList.add('hidden');
                    savePanel.classList.add('hidden');
                    openBackable('mw-overlay', handleWandBack);
                }

                function stopCameraAndTracking() {
                    sendLoopActive = false;
                    if (rafId) cancelAnimationFrame(rafId);
                    rafId = null;
                    if (mediaRecorder && mediaRecorder.state !== 'inactive') mediaRecorder.stop();
                    if (stream) { stream.getTracks().forEach(t => t.stop());
                        stream = null; }
                    video.srcObject = null;
                }

                function closeWand() {
                    stopCameraAndTracking();
                    overlay.hidden = true;
                    document.body.classList.remove('mw-scroll-locked');
                }

                toggleBtn.addEventListener('click', openWand);
                startBtn.addEventListener('click', startCamera);
                closeBtn.addEventListener('click', () => backableClose('mw-overlay'));
                startCloseBtn.addEventListener('click', () => backableClose('mw-overlay'));
                clearBtn.addEventListener('click', () => { fogReset();
                    particles = [];
                    stars = [];
                    clearing = false;
                    dwellPos = null;
                    lastFlowerPos = null;
                    fistLitIndex = 0; });
                modeBtns.forEach(btn => {
                    btn.addEventListener('click', () => {
                        mode = btn.dataset.mode;
                        modeBtns.forEach(b => b.classList.toggle('active', b === btn));
                        particles = [];
                        stars = [];
                        clearing = false;
                        dwellPos = null;
                        lastFlowerPos = null;
                        fistLitIndex = 0;
                        btsActiveSpawn = null;
                        btsCelebration = null;
                        btsGestureHoldSince = 0;
                        btsWasFist = false;
                        fogReset();
                        pressFog = null;
                        fogPanelSync();
                        fogApplyHandOptions();
                        if (mode === 'bts') {
                            hint.textContent = 'Hold up 2 or 3 fingers to summon a photo · Open your palm to get ready · Close your fist to catch!';
                            loadBtsCollection();
                        } else if (mode === 'fog') {
                            hint.textContent = faceState === 'failed' ? FOG_HINT_FALLBACK : FOG_HINT;
                            hint.classList.remove('hidden');
                            fogEnsureFace();
                        } else if (mode === 'flowers' || mode === 'constellation') {
                            hint.textContent = mode === 'flowers' ?
                                'Point to draw flowers · Open your hand to clear' :
                                'Point to draw · Hold your fist to light stars · Open your hand to clear';
                        }
                    });
                });
                window.addEventListener('resize', () => { if (!overlay.hidden) resizeCanvas(); });

                /* ─── Capture: photo ─── */
                photoBtn.addEventListener('click', () => {
                    canvas.toBlob((blob) => {
                        if (!blob) return;
                        pendingCapture = { kind: 'photo', blob };
                        const url = URL.createObjectURL(blob);
                        savePreview.innerHTML = `<img src="${url}" alt="Your creation">`;
                        captionInput.value = '';
                        savePanel.classList.remove('hidden');
                    }, 'image/png');
                });

                /* ─── Capture: video ─── */
                videoBtn.addEventListener('click', () => {
                    if (mediaRecorder && mediaRecorder.state === 'recording') {
                        mediaRecorder.stop();
                        return;
                    }
                    const canvasStream = canvas.captureStream(30);
                    recordedChunks = [];
                    let options = { mimeType: 'video/webm;codecs=vp9' };
                    if (!MediaRecorder.isTypeSupported(options.mimeType)) options = { mimeType: 'video/webm' };
                    try {
                        mediaRecorder = new MediaRecorder(canvasStream, options);
                    } catch (err) {
                        console.error('Recording not supported:', err);
                        if (typeof showToast === 'function') showToast('Video recording is not supported on this browser.');
                        return;
                    }
                    mediaRecorder.ondataavailable = (e) => { if (e.data && e.data.size) recordedChunks.push(e.data); };
                    mediaRecorder.onstop = () => {
                        videoBtn.classList.remove('recording');
                        const blob = new Blob(recordedChunks, { type: 'video/webm' });
                        pendingCapture = { kind: 'video', blob };
                        const url = URL.createObjectURL(blob);
                        savePreview.innerHTML = `<video src="${url}" controls autoplay loop muted playsinline></video>`;
                        captionInput.value = '';
                        savePanel.classList.remove('hidden');
                    };
                    mediaRecorder.start();
                    videoBtn.classList.add('recording');
                    // Auto-stop after 8 seconds so nobody accidentally
                    // records something huge.
                    setTimeout(() => { if (mediaRecorder && mediaRecorder.state === 'recording') mediaRecorder.stop(); },
                        8000);
                });

                discardBtn.addEventListener('click', () => {
                    pendingCapture = null;
                    savePreview.innerHTML = '';
                    savePanel.classList.add('hidden');
                });

                saveBtn.addEventListener('click', async () => {
                    if (!pendingCapture || !supabase || !getIdentity()) return;
                    saveBtn.disabled = true;
                    saveBtn.textContent = 'Saving…';
                    try {
                        const ext = pendingCapture.kind === 'photo' ? 'png' : 'webm';
                        const path = `${pendingCapture.kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
                        const { blob: uploadBlob, contentType } = await window.vaultEncryptBlobForUpload(
                            pendingCapture.blob, pendingCapture.kind === 'photo' ? 'image/png' : 'video/webm');
                        const { error: uploadError } = await supabase.storage.from(MW_BUCKET).upload(path,
                            uploadBlob, { contentType });
                        if (uploadError) throw uploadError;
                        const { data: pub } = supabase.storage.from(MW_BUCKET).getPublicUrl(path);
                        const plainCaption = captionInput.value.trim() || null;
                        const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                        const { error: insertError } = await supabase.from(MW_TABLE).insert({
                            author: myAuthorNum(),
                            kind: pendingCapture.kind,
                            media_url: pub.publicUrl,
                            media_path: path,
                            caption: plainCaption ? (vaultReady ? await window.vaultEncryptText(plainCaption) :
                                plainCaption) : null
                        });
                        if (insertError) throw insertError;
                        if (typeof showToast === 'function') showToast('Saved to your Magic Wand creations ✓');
                        pendingCapture = null;
                        savePreview.innerHTML = '';
                        savePanel.classList.add('hidden');
                    } catch (err) {
                        console.error('Could not save creation:', err);
                        if (typeof showToast === 'function') showToast('Could not save that — try again.');
                    } finally {
                        saveBtn.disabled = false;
                        saveBtn.textContent = 'Save';
                    }
                });

                /* ─── Gallery ─── */
                let galleryData = [];

                function formatCreationDate(iso) {
                    if (!iso) return '';
                    const d = new Date(iso);
                    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
                }

                function extFromUrl(url, fallback) {
                    try {
                        const m = new URL(url).pathname.match(/\.([a-zA-Z0-9]+)$/);
                        return m ? m[1] : fallback;
                    } catch (e) { return fallback; }
                }

                async function saveCreationToPhone(item, btn) {
                    const original = btn.innerHTML;
                    btn.disabled = true;
                    btn.innerHTML = 'Saving…';
                    try {
                        const res = await fetch(item.media_url);
                        const blob = await res.blob();
                        const ext = extFromUrl(item.media_url, item.kind === 'video' ? 'webm' : 'jpg');
                        const a = document.createElement('a');
                        const url = URL.createObjectURL(blob);
                        a.href = url;
                        a.download = `magic-wand-${item.id}.${ext}`;
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        URL.revokeObjectURL(url);
                    } catch (err) {
                        console.error('Could not save creation, opening it in a new tab instead:', err);
                        window.open(item.media_url, '_blank');
                    } finally {
                        btn.disabled = false;
                        btn.innerHTML = original;
                    }
                }

                function creationCardHtml(item) {
                    const isVideo = item.kind === 'video';
                    const media = isVideo ?
                        `<video src="${escapeHtml(item.media_url)}" muted playsinline preload="metadata"></video>` :
                        `<img src="${escapeHtml(item.media_url)}" alt="A magic wand creation" loading="lazy">`;
                    const isMine = Number(item.author) === myAuthorNum();
                    const canReply = !isMine;
                    const hasCaption = !!(item.caption && item.caption.trim());
                    let captionHtml = '';
                    if (hasCaption) {
                        captionHtml =
                            `<p class="mw-creation-caption-text ${isMine ? '' : 'readonly'}" data-role="caption">${escapeHtml(item.caption)}</p>`;
                    } else if (isMine) {
                        captionHtml = '<p class="mw-creation-caption-text empty" data-role="caption">Add a caption…</p>';
                    }
                    let replyHtml = '';
                    if (item.reply) {
                        replyHtml =
                            `<p class="mw-creation-reply-text ${canReply ? '' : 'readonly'}" data-role="reply">💬 ${escapeHtml(item.reply)}</p>`;
                    }
                    return `
                        <div class="mw-creation-card" data-id="${item.id}">
                            <div class="mw-creation-media-wrap">
                                ${media}
                                ${isVideo ? `<span class="mw-thumb-badge mw-thumb-video"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg></span>` : ''}
                                ${item.reply ? `<span class="mw-thumb-badge mw-thumb-replied"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 4h16v12H7l-3 3z"/></svg></span>` : ''}
                                <div class="mw-creation-actions">
                                    <button type="button" class="mw-cc-icon-btn mw-delete-btn" title="Unpin">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16"/><path d="M9 7V4.5A1.5 1.5 0 0110.5 3h3A1.5 1.5 0 0115 4.5V7"/><path d="M6 7l1 13a1.5 1.5 0 001.5 1.4h7a1.5 1.5 0 001.5-1.4l1-13"/></svg>
                                    </button>
                                    ${canReply && !item.reply ? `<button type="button" class="mw-cc-icon-btn mw-reply-btn" title="Reply">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z"/></svg>
                                    </button>` : ''}
                                    <button type="button" class="mw-cc-icon-btn mw-save-btn" title="Save">
                                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="M7 10l5 5 5-5"/><path d="M5 19h14"/></svg>
                                    </button>
                                </div>
                            </div>
                            <div class="mw-creation-footer">
                                ${captionHtml}
                                ${replyHtml}
                                <p class="mw-creation-date">${formatCreationDate(item.created_at)}</p>
                            </div>
                        </div>`;
                }

                async function loadGallery() {
                    galleryGrid.innerHTML = '<div class="mw-gallery-empty">Loading…</div>';
                    if (!supabase) return;
                    try {
                        const { data, error } = await supabase.from(MW_TABLE).select('*').order('created_at', {
                            ascending: false
                        });
                        if (error) throw error;
                        const rows = data || [];
                        const results = await mapWithConcurrency(rows, 6, async (row) => {
                            try {
                                let sourceUrl = row.media_url;
                                if (row.media_path && supabase) {
                                    const resolved = await resolveCachedMediaUrl(row.media_path, async () => {
                                        try {
                                            const { data: signed } = await supabase.storage.from(MW_BUCKET)
                                                .createSignedUrl(row.media_path, SIGNED_URL_TTL);
                                            if (!signed || !signed.signedUrl) return null;
                                            let out = signed.signedUrl;
                                            if (typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey()) {
                                                try {
                                                    out = await window.decryptToObjectUrl(out,
                                                        row.kind === 'video' ? 'video/webm' : 'image/png');
                                                } catch (mediaErr) { /* not (yet) encrypted — leave the signed URL as-is */ }
                                            }
                                            return out;
                                        } catch (signErr) { return null; /* fall back to the legacy media_url below */ }
                                    });
                                    row.media_url = resolved || sourceUrl;
                                } else {
                                    row.media_url = sourceUrl;
                                }
                                row.caption = await window.resolveDecryptedText(row.caption);
                                row.reply = await window.resolveDecryptedText(row.reply);
                                return row;
                            } catch (rowErr) {
                                console.error('Could not decrypt a Magic Wand creation', row && row.id, rowErr);
                                return null;
                            }
                        });
                        galleryData = results.filter(Boolean);
                        if (!galleryData.length) {
                            galleryGrid.innerHTML =
                                '<div class="mw-gallery-empty">No creations saved yet — cast a spell and tap 📸 or ⏺️ to save one!</div>';
                            return;
                        }
                        galleryGrid.innerHTML = galleryData.map(creationCardHtml).join('');
                        galleryGrid.querySelectorAll('.mw-creation-card').forEach((card) => {
                            const id = card.dataset.id;
                            const item = galleryData.find(d => String(d.id) === id);
                            const mediaWrap = card.querySelector('.mw-creation-media-wrap');
                            const deleteBtn = card.querySelector('.mw-delete-btn');
                            const saveBtn = card.querySelector('.mw-save-btn');
                            const replyBtn = card.querySelector('.mw-reply-btn');

                            mediaWrap.addEventListener('click', () => openLightbox(item));
                            deleteBtn.addEventListener('click', async (e) => {
                                e.stopPropagation();
                                if (!confirm('Remove this creation? This can\'t be undone.')) return;
                                deleteBtn.disabled = true;
                                await supabase.storage.from(MW_BUCKET).remove([item.media_path]);
                                const { error } = await supabase.from(MW_TABLE).delete().eq('id', item.id);
                                if (!error) loadGallery();
                                else deleteBtn.disabled = false;
                            });
                            saveBtn.addEventListener('click', (e) => { e.stopPropagation();
                                saveCreationToPhone(item, saveBtn); });
                            if (replyBtn) {
                                replyBtn.addEventListener('click', async (e) => {
                                    e.stopPropagation();
                                    const val = (window.prompt('Leave a reply:', '') || '').trim();
                                    if (!val) return;
                                    replyBtn.disabled = true;
                                    const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                                    const stored = vaultReady ? await window.vaultEncryptText(val) : val;
                                    const { error } = await supabase.from(MW_TABLE).update({ reply: stored }).eq('id',
                                        item.id);
                                    if (!error) loadGallery();
                                    else replyBtn.disabled = false;
                                });
                            }
                            const captionEl = card.querySelector('[data-role="caption"]');
                            const isMine = Number(item.author) === myAuthorNum();
                            if (captionEl && isMine) {
                                captionEl.addEventListener('click', async (e) => {
                                    e.stopPropagation();
                                    const val = window.prompt('Caption:', item.caption || '');
                                    if (val === null) return; // cancelled
                                    const trimmed = val.trim();
                                    const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                                    const stored = trimmed ? (vaultReady ? await window.vaultEncryptText(trimmed) :
                                        trimmed) : null;
                                    const { error } = await supabase.from(MW_TABLE).update({ caption: stored }).eq(
                                        'id', item.id);
                                    if (!error) loadGallery();
                                });
                            }
                            const replyEl = card.querySelector('[data-role="reply"]');
                            if (replyEl && !isMine) {
                                replyEl.addEventListener('click', async (e) => {
                                    e.stopPropagation();
                                    const val = window.prompt('Edit your reply:', item.reply || '');
                                    if (val === null) return; // cancelled
                                    const trimmed = val.trim();
                                    const vaultReady = typeof window.getSiteVaultKey === 'function' && window.getSiteVaultKey();
                                    const stored = trimmed ? (vaultReady ? await window.vaultEncryptText(trimmed) :
                                        trimmed) : null;
                                    const { error } = await supabase.from(MW_TABLE).update({ reply: stored }).eq(
                                        'id', item.id);
                                    if (!error) loadGallery();
                                });
                            }
                        });
                    } catch (err) {
                        console.error('Could not load Magic Wand gallery:', err);
                        galleryGrid.innerHTML = '<div class="mw-gallery-empty">Could not load your creations.</div>';
                    }
                }

                // Bare fullscreen viewer — media only, nothing else. Tap
                // it anywhere to leave.
                function openLightbox(item) {
                    const isVideo = item.kind === 'video';
                    lightboxMedia.innerHTML = '';
                    const mediaEl = document.createElement(isVideo ? 'video' : 'img');
                    if (isVideo) {
                        mediaEl.src = item.media_url;
                        mediaEl.controls = true;
                        mediaEl.autoplay = true;
                        mediaEl.playsInline = true;
                        mediaEl.loop = true;
                    } else {
                        mediaEl.src = item.media_url;
                        mediaEl.alt = 'A magic wand creation';
                    }
                    lightboxMedia.appendChild(mediaEl);
                    lightbox.classList.remove('hidden');
                    pushWandScreen(closeLightbox);
                }

                function closeLightbox() {
                    lightbox.classList.add('hidden');
                    lightboxMedia.querySelectorAll('video').forEach(v => v.pause());
                    lightboxMedia.innerHTML = '';
                    popWandScreenIfMatches(closeLightbox);
                }

                lightbox.addEventListener('click', closeLightbox);

                function closeGallery() {
                    closeLightbox(); // in case one was open on top — harmless no-op otherwise
                    gallery.classList.add('hidden');
                    if (!cameraStarted) startScreen.classList.remove('hidden');
                    popWandScreenIfMatches(closeGallery);
                }
                function openGallery() {
                    startScreen.classList.add('hidden');
                    gallery.classList.remove('hidden');
                    loadGallery();
                    pushWandScreen(closeGallery);
                }
                galleryBtn.addEventListener('click', openGallery);
                startGalleryBtn.addEventListener('click', openGallery);
                galleryBackBtn.addEventListener('click', closeGallery);
            })();

            /* ─── Notification deep-link routing ───
               Opens the right section (and, for replies, the right
               specific card's reply view) when a push notification is
               tapped. Two delivery paths:
               1. App already open in a tab — the service worker
                  postMessages us directly (see sw.js), no reload.
               2. App opened FRESH from a notification (no tab open
                  yet) — we read the same info back out of the URL's
                  query string once, on load. */
            function scrollAndOpenCard(container, id, wantReply, flipSelector) {
                if (!container || !id) return;
                let attempts = 0;
                const tryFind = () => {
                    attempts++;
                    const card = container.querySelector(`[data-id="${CSS.escape(String(id))}"]`);
                    if (card) {
                        card.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        if (flipSelector) {
                            const flipEl = card.querySelector(flipSelector) || card;
                            flipEl.classList.add('flipped');
                            if (wantReply) {
                                const backPanels = card.querySelector('.back-panels');
                                if (backPanels) backPanels.classList.add('showing-reply');
                            }
                        }
                        card.classList.add('deep-link-highlight');
                        setTimeout(() => card.classList.remove('deep-link-highlight'), 2200);
                        return;
                    }
                    if (attempts < 25) setTimeout(tryFind, 200);
                };
                tryFind();
            }

            function handleNotificationDeepLink({ scope, id, reply, round, roundId }) {
                if (!scope) return;
                const wantReply = reply === true || reply === '1' || reply === 1;

                if (scope === 'chat') {
                    if (chatPanel.classList.contains('hidden')) chatFabBtn.click();
                    return;
                }

                if (scope === 'notes') {
                    if (notesWall.classList.contains('hidden')) {
                        notesWall.classList.remove('hidden');
                        scrollToSection(notesWall);
                        if (!notesLoaded) { notesLoaded = true;
                            loadNotes(); }
                        enterScope('notes');
                    }
                    if (id) scrollAndOpenCard(notesWall, id, wantReply, '.note-flip');
                    return;
                }

                if (scope === 'doodles') {
                    if (doodlesWall.classList.contains('hidden')) {
                        notesWall.classList.add('hidden');
                        doodlesWall.classList.remove('hidden');
                        scrollToSection(doodlesWall);
                        enterScope('doodles');
                        if (!doodlesLoaded) { doodlesLoaded = true;
                            loadDoodles(); }
                    }
                    if (id) scrollAndOpenCard(doodlesWall, id, wantReply, '.doodle-flip');
                    return;
                }

                if (scope === 'mood') {
                    openExtra(moodsWall, 'mood');
                    loadMoods();
                    return;
                }

                if (scope === 'bucket') {
                    openExtra(bucketWall, 'bucket');
                    loadBucket();
                    return;
                }

                if (scope === 'memories') {
                    if (id) scrollAndOpenCard(document, id, wantReply, '.polaroid');
                    return;
                }

                if (scope === 'fight') {
                    glassModal.classList.add('hidden');
                    angerHistoryModal.classList.remove('hidden');
                    loadAngerHistory();
                    enterScope('fight');
                    document.getElementById('breakGlassBtn')?.classList.remove('is-cracked');
                    if (id) scrollAndOpenCard(angerHistoryList, id, false, null);
                    return;
                }

                if (scope === 'photobooth-duel') {
                    // Duo Snap invite, tapped from a push notification.
                    // Handled by the photobooth module itself (it owns
                    // the DUEL_TABLE lookups and the incoming banner);
                    // this just hands off the round id if we have one.
                    const rid = round || roundId || null;
                    if (typeof window.handlePhotoboothDuelDeepLink === 'function') {
                        window.handlePhotoboothDuelDeepLink(rid);
                    }
                    return;
                }
            }

            if ('serviceWorker' in navigator) {
                navigator.serviceWorker.addEventListener('message', (event) => {
                    if (event.data && event.data.type === 'mw-deep-link') handleNotificationDeepLink(event.data);
                });
            }
            window.addEventListener('load', () => {
                const params = new URLSearchParams(window.location.search);
                const scope = params.get('open');
                if (!scope) return;
                setTimeout(() => {
                    handleNotificationDeepLink({ scope, id: params.get('id'), reply: params.get('reply') === '1', round: params.get('round') });
                    window.history.replaceState({}, '', window.location.pathname);
                }, 600); // let the app's own init() finish first
            });
        })();

        if ('serviceWorker' in navigator) {
            window.addEventListener('load', () => {
                navigator.serviceWorker.register('sw.js').catch((err) => {
                    console.error('Service worker registration failed:', err);
                });
            });
        }

    