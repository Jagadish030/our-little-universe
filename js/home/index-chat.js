/* ─── Our chat ───
   Everything behind the 💬 button. index-app.js calls createOluChat() once
   and hands over what the chat needs (the shared Supabase client, who I am,
   toasts, the back-button helper…). Building blocks: index-chat-kit.js.
   Styling: css/chat.css.

   Rules this file keeps:
   - Message text, reactions, photos and voice notes are encrypted on this
     device before they are sent. If the passphrase is not unlocked nothing
     is sent at all.
   - A message waiting for the internet is kept on this device in its
     encrypted form only.
   - client_id is made here, once per message, so a retried send can never
     be saved twice. */
(function () {
    'use strict';

    window.createOluChat = function (d) {
        const K = window.OluChatKit;
        const { ICONS, EASE, animate, escapeHtml } = K;
        const sb = d.supabase;
        const TABLE = 'chat_messages', PHOTOS = 'chat-images', VOICES = d.voiceBucket;
        /* chat_id defaults to a new random id on every insert, so every
           message must carry this same fixed one. */
        const CHAT_ID = '00000000-0000-0000-0000-000000000001';
        const TYPING = 'typing…';
        const PAGE = 100, OLDER = 60;
        const EDIT_WINDOW = 5 * 60 * 1000, UNDO_MS = 5000, GROUP_MS = 5 * 60 * 1000;
        const MAX_PHOTOS = 10;
        const DEFAULT_QUICK = ['😂', '💕', '😙', '😢', '😮'];
        const KEYS = { recent: 'ourLittleUniverseChatRecentEmojis', quick: 'ourLittleUniverseChatQuickEmojis',
            rect: 'ourLittleUniverseChatPanelRect', wall: 'mw_chat_wallpaper', glow: 'mw_chat_wallpaper_glow',
            contact: 'ourLittleUniverseChatContact', day: 'ourLittleUniverseChatOnThisDay' };

        const $ = (id) => document.getElementById(id);
        const panel = $('chatPanel'), list = $('chatMessages'), inner = $('chatMessagesInner'), typingRow = $('chatTypingRow'),
            stateEl = $('chatState'), form = $('chatInputForm'), input = $('chatTextInput'), badge = $('chatUnreadBadge'),
            jumpBtn = $('chatJumpBtn'), moreMenu = $('chatMoreMenu'), moreBtn = $('chatMoreBtn');
        const store = {
            get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
            set(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch (e) { return false; } },
            json(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
        };
        const me = () => d.myLetter(), partner = () => d.otherLetter();
        const mineCol = () => 'deleted_for_' + me().toLowerCase(), theirCol = () => 'deleted_for_' + partner().toLowerCase();
        const vaultReady = () => typeof window.getSiteVaultKey === 'function' && !!window.getSiteVaultKey();
        const encrypt = (t) => t ? window.vaultEncryptText(t) : Promise.resolve(null);
        const toast = (m, o) => d.showToast(m, o);
        const haptic = (n) => { try { d.haptic(n); } catch (e) {} };
        const uuid = () => crypto.randomUUID ? crypto.randomUUID() :
            '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (+c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> +c / 4).toString(16));

        /* ── State ── */
        let messages = [];            // oldest → newest, unsent ones last
        let open = false, started = false, loadState = 'idle', hasOlder = false, loadingOlder = null, refreshing = null;
        let stick = true, newBelow = 0, unread = null;
        let replyTo = null, editing = null, draft = '';
        let photos = [], voice = null;
        let selecting = false, selected = new Set();
        let move = null, sizing = null;   // the window is being dragged / resized right now
        let searching = false, query = '', matches = [], matchAt = -1;
        let channel = null, wasLive = false;
        const pendingDelete = new Map();  // id → true while "Undo" is still possible, or while the delete is being saved
        const layers = [];                // menus/sheets/photo viewer on top of the chat, last one is on top

        /* ── Asking the database ──
           Supabase reports problems in `error` instead of throwing, so every
           answer goes through here: a failed save is never mistaken for a
           saved one. */
        function check(res) {
            if (res && res.error) {
                const err = new Error(res.error.message || 'Something went wrong');
                err.code = res.error.code || res.error.statusCode || res.error.error;
                err.status = res.status != null ? res.status : Number(res.error.status || res.error.statusCode) || undefined;
                throw err;
            }
            return res.data;
        }
        function within(ms, promise) {
            let t;
            return Promise.race([promise, new Promise((_, no) => {
                t = setTimeout(() => { const e = new Error('timed out'); e.offline = true; no(e); }, ms);
            })]).finally(() => clearTimeout(t));
        }
        const isOffline = (err) => !navigator.onLine || !!err.offline || err.status === 0 ||
            /failed to fetch|networkerror|network request|load failed|timed out|connection/i.test(err.message || '');
        async function patch(id, fields) {
            const rows = check(await within(30000, sb.from(TABLE).update(fields).eq('id', id).select('id')));
            if (!rows || !rows.length) throw new Error('That message could not be changed.');
        }
        const sorry = (what, err) => toast(isOffline(err) ? `You're offline, so ${what} wasn't saved.` : `Couldn't save ${what}. Try again?`, { type: 'error' });

        /* ── Rows ── */
        const TEXT_COLS = ['content_text', 'reaction', 'reaction_j', 'reaction_m', 'reply_preview_text'];
        async function decode(raw) {
            const row = {};
            // Very long unchanged text is left out of live updates by the
            // database; skipping missing fields keeps what we already have.
            for (const k in raw) if (raw[k] !== undefined) row[k] = raw[k];
            await Promise.all(TEXT_COLS.map(async (k) => { if (row[k]) row[k] = await window.resolveDecryptedText(row[k]); }));
            return row;
        }
        const find = (row) => messages.find((m) => (row.id != null && m.id === row.id) || (row.client_id && m.client_id === row.client_id));
        const byKey = (key) => messages.find((m) => m.key === key);
        const byId = (id) => messages.find((m) => m.id != null && String(m.id) === String(id));
        function sort() {
            messages.sort((a, b) => a.id != null && b.id != null ? a.id - b.id : a.id != null ? -1 : b.id != null ? 1 : a.queued - b.queued);
        }
        /* Adds or updates one decoded row. Returns true when it is new. */
        function put(row) {
            const had = find(row);
            if (row[mineCol()] || (row.id != null && pendingDelete.has(row.id))) {
                if (had && !pendingDelete.has(row.id)) messages = messages.filter((m) => m !== had);
                return false;
            }
            if (had) {
                if (row.content_text == null && had.content_text) delete row.content_text;
                Object.assign(had, row);
                delete had.state;
                return false;
            }
            row.key = row.client_id ? 'c' + row.client_id : 'i' + row.id;
            messages.push(row);
            return true;
        }
        const reactionOf = (m, who) => m['reaction_' + who.toLowerCase()] ||
            // Before each of you had your own reaction there was a single
            // shared one; it belongs to whoever received the message.
            (m.reaction && m.recipient === who ? m.reaction : null);
        const preview = (m) => m.content_text || (m.content_type === 'image' || m.image_path || m.image_url ? 'Photo' :
            m.content_type === 'voice' || m.voice_path || m.voice_url ? 'Voice message' : 'Message');
        const hasPhoto = (m) => !!(m.localImage || m.image_path || m.image_url);
        const hasVoice = (m) => !!(m.localVoice || m.voice_path || m.voice_url);

        /* ── Contact name and photo (kept on this device) ── */
        const contact = () => (store.json(KEYS.contact) || {})[partner()] || {};
        const partnerName = () => contact().name || partner();
        function paintContact() {
            const c = contact();
            $('chatContactName').textContent = partnerName();
            const av = $('chatContactPhoto');
            av.style.backgroundImage = c.photo ? `url("${c.photo}")` : '';
            av.textContent = c.photo ? '' : partnerName().slice(0, 1).toUpperCase();
        }

        /* ══ Drawing ══ */
        const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
        function dayLabel(date) {
            const now = new Date(), y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
            if (sameDay(date, now)) return 'Today';
            if (sameDay(date, y)) return 'Yesterday';
            return date.toLocaleDateString([], date.getFullYear() === now.getFullYear() ?
                { weekday: 'long', month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
        }
        const timeText = (iso) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
        const statusOf = (m) => m.sender !== me() ? '' : m.state || (m.read_by_recipient ? 'seen' : m.delivered_at ? 'delivered' : 'sent');
        const STATUS = { seen: 'Seen', delivered: 'Delivered', sent: 'Sent', sending: 'Sending', waiting: 'Waiting for the internet', failed: 'Not sent' };

        const nodes = new Map();      // key → element on screen
        const voiceEls = new Map();   // key → voice player, kept so a new message never stops it

        function photoBox(m) {
            const size = m.localSize || K.sizeFromPath(m.image_path) || m.seenSize || { w: 4, h: 3 };
            const ratio = Math.max(.5, Math.min(2, size.w / size.h));
            const w = Math.round(ratio >= 1 ? 240 : Math.max(150, 300 * ratio));
            return `<button type="button" class="chat-photo" style="width:${w}px;aspect-ratio:${ratio.toFixed(4)}" aria-label="Open photo"></button>`;
        }
        function bubbleHtml(m) {
            let html = '';
            if (m.reply_to_id) {
                const src = byId(m.reply_to_id);
                const who = (src ? src.sender : m.reply_preview_sender) === me() ? 'You' : partnerName();
                html += `<button type="button" class="chat-reply-quote" data-jump="${escapeHtml(m.reply_to_id)}"><span class="chat-reply-quote-sender">${escapeHtml(who)}</span><span class="chat-reply-quote-text">${escapeHtml(src ? preview(src) : m.reply_preview_text || 'Message')}</span></button>`;
            }
            if (hasPhoto(m)) html += photoBox(m);
            if (hasVoice(m)) html += '<div class="chat-voice-slot"></div>';
            if (m.content_text) html += `<span class="chat-bubble-text">${K.formatText(m.content_text, query.trim(), matches[matchAt] === m.key)}</span>`;
            return html;
        }
        function metaHtml(m, last) {
            const st = statusOf(m), stuck = st === 'failed' || st === 'waiting';
            if (!last && !stuck && !m.pinned && !m.edited_at) return '';
            const bits = [];
            if (m.pinned) bits.push(`<span class="pin-mark" title="Pinned">${ICONS.pin}</span>`);
            if (m.edited_at) bits.push('<span>Edited</span>');
            if (stuck) bits.push(`<button type="button" class="chat-retry" data-retry>${st === 'failed' ? 'Not sent. Tap to try again' : 'Waiting for the internet'}</button>`);
            else if (last) {
                bits.push(`<span>${timeText(m.created_at)}</span>`);
                if (st) bits.push(`<span class="chat-bubble-ticks ${st}" role="img" aria-label="${STATUS[st]}" title="${STATUS[st]}">${st === 'sending' ? ICONS.clock : st === 'sent' ? ICONS.tick : ICONS.ticks}</span>`);
            }
            return bits.join('');
        }
        function reactionHtml(m) {
            const a = reactionOf(m, 'J'), b = reactionOf(m, 'M');
            if (!a && !b) return '';
            return a && a === b ? `<span>${escapeHtml(a)}</span><b>2</b>` : `<span>${escapeHtml(a || '')}</span><span>${escapeHtml(b || '')}</span>`;
        }

        const lazy = new IntersectionObserver((entries) => entries.forEach((e) => {
            if (!e.isIntersecting) return;
            lazy.unobserve(e.target);
            if (e.target.classList.contains('chat-voice')) e.target.prepareVoice();
            else fillPhoto(e.target);
        }), { root: list, rootMargin: '500px 0px' });

        const photoUrl = (m) => m.localImage ? Promise.resolve(m.localImage) : !m.image_path ? Promise.resolve(m.image_url || null) :
            d.resolveCachedMediaUrl(m.image_path, async () => {
                try {
                    const { data } = await sb.storage.from(PHOTOS).createSignedUrl(m.image_path, d.signedUrlTtl);
                    if (!data || !data.signedUrl) return null;
                    try { return await window.decryptToObjectUrl(data.signedUrl, window.mimeFromPath(m.image_path, false)); }
                    catch (err) { return data.signedUrl; /* saved before encryption existed */ }
                } catch (err) { return null; }
            });
        async function fillPhoto(box) {
            const row = box.closest('.chat-bubble-row'), m = row && byKey(row.dataset.key);
            if (!m) return;
            const gone = () => {
                keepPlace(() => { box.classList.add('gone'); box.style.cssText = ''; });
                box.innerHTML = '<span>This photo is no longer available</span>';
            };
            const url = await photoUrl(m);
            if (!box.isConnected) return;
            if (!url) { gone(); return; }
            const img = document.createElement('img');
            img.alt = 'Photo';
            img.draggable = false;
            img.onload = () => {
                box.classList.add('ready');
                if (m.localSize || K.sizeFromPath(m.image_path) || m.seenSize) return;
                m.seenSize = { w: img.naturalWidth, h: img.naturalHeight };
                keepPlace(() => { const tmp = document.createElement('div'); tmp.innerHTML = photoBox(m); box.style.cssText = tmp.firstChild.style.cssText; });
            };
            img.onerror = gone;
            img.src = url;
            box.replaceChildren(img);
        }

        /* stick = "keep showing the newest message". A busy phone can report
           scrolling late, so check the real position before relying on it. */
        let placed = 0, settling = 0;     // settling: a smooth "go to latest" is still running
        function toEnd() { list.scrollTop = list.scrollHeight; placed = list.scrollTop; }
        function following() {
            if (stick && list.scrollTop < placed - 2 && Date.now() > settling && list.scrollHeight - list.scrollTop - list.clientHeight >= 90) stick = false;
            return stick;
        }
        /* Changes the list without the words you are reading moving. */
        function keepPlace(change) {
            following();
            const fromBottom = list.scrollHeight - list.scrollTop;
            change();
            if (stick) toEnd(); else list.scrollTop = list.scrollHeight - fromBottom;
        }

        function makeRow(key) {
            const row = document.createElement('div');
            row.className = 'chat-bubble-row';
            row.dataset.key = key;
            row.innerHTML = `<span class="chat-select-check" aria-hidden="true">${ICONS.check}</span><span class="chat-swipe-reply-icon" aria-hidden="true">${ICONS.reply}</span>
                <div class="chat-bubble-content"><div class="chat-bubble-line"><div class="chat-bubble"></div><button type="button" class="chat-hover-btn" aria-label="React or more options">${ICONS.smile}</button></div><div class="chat-bubble-meta"></div></div>`;
            return row;
        }
        function paintRow(row, m, flags) {
            const mine = m.sender === me(), big = !hasPhoto(m) && !hasVoice(m) && !m.reply_to_id ? K.emojiOnlyCount(m.content_text) : 0;
            const cls = ['chat-bubble-row', mine ? 'mine' : 'theirs'];
            if (flags.first) cls.push('first');
            if (flags.last) cls.push('last');
            if (m.pinned) cls.push('pinned');
            if (big) cls.push('emoji-only', 'emoji-' + big);
            if (hasPhoto(m)) cls.push(m.content_text || m.reply_to_id ? 'photo with-text' : 'photo');
            if (m.state) cls.push('is-' + m.state);
            if (selected.has(m.key)) cls.push('selected');
            for (const keep of ['reply-flash', 'pressing', 'swiping', 'focused']) if (row.classList.contains(keep)) cls.push(keep);
            row.className = cls.join(' ');
            row.setAttribute('aria-label', `${mine ? 'You' : partnerName()}: ${preview(m)}`);
            const bubble = row.querySelector('.chat-bubble');
            const html = bubbleHtml(m), body = html + (hasPhoto(m) ? '|' + (m.localImage || m.image_path || m.image_url) : '');
            if (row._body !== body) {
                row._body = body;
                bubble.innerHTML = html;
                row._react = null;
                const slot = bubble.querySelector('.chat-voice-slot');
                if (slot) {
                    let el = voiceEls.get(m.key);
                    if (!el) {
                        el = K.voicePlayer({ claim: d.claimAudio, getUrl: () => m.localVoice || d.resolvePlayableAudioUrl(m.voice_url, m.voice_path) });
                        voiceEls.set(m.key, el);
                    }
                    slot.replaceWith(el);
                    lazy.observe(el);
                }
                const box = bubble.querySelector('.chat-photo');
                if (box) lazy.observe(box);
            }
            const re = reactionHtml(m);
            if (row._react !== re) {
                const old = bubble.querySelector('.chat-bubble-reaction');
                if (old) old.remove();
                if (re) {
                    const chip = document.createElement('button');
                    chip.type = 'button';
                    chip.className = 'chat-bubble-reaction';
                    chip.setAttribute('aria-label', 'Reactions');
                    chip.innerHTML = re;
                    bubble.appendChild(chip);
                    if (row._react != null) animate(chip, [{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 480, easing: EASE.spring });
                }
                row._react = re;
            }
            row.classList.toggle('has-reaction', !!re);
            const meta = metaHtml(m, flags.last);
            if (row._meta !== meta) {
                row._meta = meta;
                row.querySelector('.chat-bubble-meta').innerHTML = meta;
            }
        }

        /* Brings the screen in line with `messages`, touching only what
           changed. enter: keys that should animate in. */
        function render(opts) {
            opts = opts || {};
            const want = [];
            let prev = null;
            messages.forEach((m, i) => {
                const at = new Date(m.created_at), next = messages[i + 1];
                const newDay = !prev || !sameDay(prev.at, at);
                if (newDay) want.push({ key: 'day' + at.getFullYear() + '-' + at.getMonth() + '-' + at.getDate(), label: dayLabel(at), type: 'chat-date-sep' });
                const divider = unread && unread.key === m.key;
                if (divider) want.push({ key: 'unread', label: `${unread.count} unread message${unread.count > 1 ? 's' : ''}`, type: 'chat-unread-sep' });
                const near = (a, b) => a.sender === b.sender && Math.abs(new Date(b.created_at) - new Date(a.created_at)) < GROUP_MS && sameDay(new Date(a.created_at), new Date(b.created_at));
                want.push({ key: m.key, m, flags: {
                    first: !prev || newDay || divider || !near(prev.m, m),
                    last: !next || !near(m, next) || (unread && unread.key === next.key) || (m.sender === me() && statusOf(m) !== statusOf(next))
                } });
                prev = { m, at };
            });
            const keys = new Set(want.map((w) => w.key));
            const wasStick = following(), fromBottom = list.scrollHeight - list.scrollTop;
            for (const [key, el] of nodes) {
                if (keys.has(key)) continue;
                nodes.delete(key);
                if (voiceEls.has(key)) { voiceEls.get(key).stopVoice(); voiceEls.delete(key); }
                leave(el, opts.quiet);
            }
            let cursor = inner.firstChild;
            const skip = () => { while (cursor && cursor._leaving) cursor = cursor.nextSibling; };
            const added = [];
            for (const w of want) {
                let el = nodes.get(w.key);
                if (!el) {
                    if (w.m) { el = makeRow(w.key); added.push(w); } else { el = document.createElement('div'); el.className = w.type; }
                    nodes.set(w.key, el);
                }
                skip();
                if (el !== cursor) inner.insertBefore(el, cursor); else cursor = cursor.nextSibling;
                if (w.m) paintRow(el, w.m, w.flags);
                else if (el.textContent !== w.label) el.textContent = w.label;
            }
            const nothing = !messages.length;
            const mode = !nothing ? '' : loadState === 'error' ? 'error' : loadState === 'ready' ? 'empty' : 'loading';
            if (stateEl.dataset.mode !== mode) {
                stateEl.dataset.mode = mode;
                stateEl.innerHTML = mode === 'error' ? '<p>Your messages couldn\'t load.</p><button type="button" class="chat-pill-btn" data-reload>Try again</button>' :
                    mode === 'empty' ? '<p>No messages yet. Say hi ♡</p>' :
                    mode === 'loading' ? '<span class="chat-skel" style="width:52%"></span><span class="chat-skel" style="width:38%"></span><span class="chat-skel mine" style="width:46%"></span><span class="chat-skel" style="width:60%"></span><span class="chat-sr">Loading messages</span>' : '';
            }
            list.setAttribute('aria-busy', String(mode === 'loading'));
            if (opts.toBottom) stick = true;
            if (stick) toEnd();
            else if (opts.older) list.scrollTop = list.scrollHeight - fromBottom;
            if (!opts.quiet && open && added.length && added.length < 6) enter(added, wasStick || opts.toBottom);
            paintJump();
        }
        function leave(el, quiet) {
            if (quiet || !open || !el.classList.contains('chat-bubble-row')) { el.remove(); return; }
            el._leaving = true;
            el.style.pointerEvents = 'none';
            const h = el.offsetHeight, mt = getComputedStyle(el).marginTop;
            animate(el, [{ height: h + 'px', marginTop: mt, opacity: 1, transform: 'scale(1)' }, { height: h * .6 + 'px', opacity: 0, transform: 'scale(.86)', offset: .5 }, { height: 0, marginTop: 0, opacity: 0, transform: 'scale(.86)' }],
                { duration: 300, easing: EASE.out, fill: 'forwards' }).then(() => el.remove());
        }
        /* New bubbles: mine lifts out of the typing box, yours grows from its
           corner, and the whole conversation glides up to make room. */
        function enter(added, glide) {
            if (K.isCalm()) return;
            let grew = 0;
            const rows = added.map((w) => nodes.get(w.key)).filter(Boolean);
            rows.forEach((r) => { grew += r.offsetHeight + (parseFloat(getComputedStyle(r).marginTop) || 0); });
            if (glide && grew) animate(inner, [{ transform: `translateY(${grew}px)` }, { transform: 'translateY(0)' }], { duration: 460, easing: EASE.soft, composite: 'add' });
            added.forEach((w) => {
                const row = nodes.get(w.key), content = row && row.querySelector('.chat-bubble-content');
                if (!content) return;
                if (w.m.sender === me()) {
                    const b = row.querySelector('.chat-bubble').getBoundingClientRect(), from = input.getBoundingClientRect();
                    const dx = Math.max(-160, Math.min(0, from.left - b.left));
                    animate(content, [{ transform: `translate(${dx * .55}px, 26px) scale(.86)`, opacity: .25 }, { opacity: 1, offset: .3 }, { transform: 'none', opacity: 1 }],
                        { duration: 560, easing: EASE.spring });
                } else {
                    animate(content, [{ transform: 'scale(.5)', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'scale(1)', opacity: 1 }], { duration: 540, easing: EASE.spring });
                }
            });
        }

        function paintBadge() {
            const n = messages.filter((m) => m.recipient === me() && !m.read_by_recipient).length;
            badge.textContent = n > 99 ? '99+' : String(n);
            badge.classList.toggle('hidden', n === 0);
        }
        function paintJump() {
            const show = open && !stick && messages.length > 0;
            jumpBtn.classList.toggle('show', show);
            jumpBtn.tabIndex = show ? 0 : -1;
            jumpBtn.classList.toggle('has-new', newBelow > 0);
            const label = newBelow ? `${newBelow} new message${newBelow > 1 ? 's' : ''}` : '';
            if (jumpBtn.dataset.label !== label) {
                jumpBtn.dataset.label = label;
                jumpBtn.innerHTML = ICONS.down + (label ? `<span>${label}</span>` : '');
                jumpBtn.setAttribute('aria-label', label ? label + ', go to latest' : 'Go to latest message');
            }
        }
        function toBottom(smooth) {
            stick = true;
            newBelow = 0;
            list.scrollTo({ top: list.scrollHeight, behavior: smooth && !K.isCalm() ? 'smooth' : 'auto' });
            paintJump();
        }
        list.addEventListener('scroll', () => {
            const gap = list.scrollHeight - list.scrollTop - list.clientHeight;
            if (Date.now() < settling && gap > 90) return;
            stick = gap < 90;
            if (stick) placed = list.scrollTop;
            if (stick) newBelow = 0;
            paintJump();
            if (list.scrollTop < 260 && hasOlder && !loadingOlder && open) loadOlder();
        }, { passive: true });
        jumpBtn.addEventListener('click', () => { settling = Date.now() + 700; toBottom(true); });
        /* Glides to a message nearby. A far one is jumped to: photos that load
           on the way would stop a long glide halfway. */
        function centre(row) {
            const a = row.getBoundingClientRect(), b = list.getBoundingClientRect(), far = Math.abs(a.top - b.top) > b.height * 1.6;
            row.scrollIntoView({ block: 'center', behavior: far || K.isCalm() ? 'auto' : 'smooth' });
        }
        async function jumpTo(id) {
            if (!byId(id)) {
                while (hasOlder && !byId(id) && messages.some((m) => m.id > id)) if (!await loadOlder(300)) break;
            }
            const m = byId(id), row = m && nodes.get(m.key);
            if (!row) { toast('That message isn\'t here any more.'); return; }
            stick = false;
            centre(row);
            row.classList.remove('reply-flash');
            void row.offsetWidth;
            row.classList.add('reply-flash');
            setTimeout(() => row.classList.remove('reply-flash'), 1300);
        }

        /* ══ Loading ══ */
        /* Messages leave the chat after a week and the database after a month.
           Pinned ones stay for good. One you have not read yet waits for you. */
        const WEEK = 7 * 864e5;
        const monthAgo = () => { const t = new Date(); t.setMonth(t.getMonth() - 1); return t; };
        const isOld = (m) => Date.now() - new Date(m.created_at) > WEEK;
        const staying = (m) => m.id == null || m.pinned || !isOld(m) || (m.recipient === me() && !m.read_by_recipient);
        const base = () => sb.from(TABLE).select('*').eq('chat_id', CHAT_ID).eq(mineCol(), false)
            .or(`pinned.eq.true,created_at.gte.${new Date(Date.now() - WEEK).toISOString()},and(recipient.eq.${me()},read_by_recipient.eq.false)`);
        let tidied = 0;
        async function tidyOld() {
            if (Date.now() - tidied < 6 * 36e5) return;
            tidied = Date.now();
            try {
                for (;;) {
                    const before = monthAgo().toISOString();
                    const rows = check(await within(30000, sb.from(TABLE).select('id,image_path,voice_path').eq('chat_id', CHAT_ID).eq('pinned', false).lt('created_at', before).limit(200))) || [];
                    if (!rows.length) return;
                    // Files first: once the row is gone nothing remembers where they were.
                    for (const [box, col] of [[PHOTOS, 'image_path'], [VOICES, 'voice_path']]) {
                        const paths = rows.map((x) => x[col]).filter(Boolean);
                        if (paths.length) check(await within(30000, sb.storage.from(box).remove(paths)));
                    }
                    check(await within(30000, sb.from(TABLE).delete().in('id', rows.map((x) => x.id)).eq('pinned', false).lt('created_at', before)));
                    if (rows.length < 200) return;
                }
            } catch (err) { console.error('Could not clear old messages:', err); }
        }
        const decodeAll = (rows) => d.mapWithConcurrency(rows, 8, (r) => decode(r));
        const saved = () => messages.filter((m) => m.id != null);

        function refresh() {
            if (!sb || !d.getIdentity()) return Promise.resolve();
            started = true;
            if (refreshing) return refreshing;
            if (loadState !== 'ready') loadState = 'loading';
            refreshing = (async () => {
                try {
                    const had = saved(), first = loadState !== 'ready';
                    const limit = Math.max(PAGE, Math.min(500, had.length));
                    const rows = check(await within(30000, base().order('id', { ascending: false }).limit(limit))) || [];
                    const fresh = await decodeAll(rows);
                    if (rows.length) {
                        const top = rows[0].id, low = rows[rows.length - 1].id, ids = new Set(rows.map((r) => r.id));
                        const joined = messages.some((m) => m.id != null && m.id >= low);
                        messages = messages.filter((m) => m.id == null || m.id > top || (m.id >= low ? ids.has(m.id) : joined));
                        if (rows.length < limit) hasOlder = false;
                        else if (first || !joined) hasOlder = true;
                    }
                    fresh.forEach(put);
                    messages = messages.filter(staying);
                    sort();
                    loadState = 'ready';
                    setTimeout(tidyOld, 4000);
                    if (open) { noteUnread(); markSeen(); }
                    render({ quiet: true, toBottom: first && !unread });
                    if (first && open && unread) showUnread();
                    paintBadge();
                } catch (err) {
                    console.error('Could not load chat:', err);
                    if (!saved().length) loadState = 'error';
                    render({ quiet: true });
                } finally { refreshing = null; }
            })();
            return refreshing;
        }
        function loadOlder(count) {
            if (loadingOlder) return loadingOlder;
            const oldest = saved()[0];
            if (!oldest || !hasOlder) return Promise.resolve(false);
            const limit = count || OLDER;
            loadingOlder = (async () => {
                try {
                    const rows = check(await within(30000, base().lt('id', oldest.id).order('id', { ascending: false }).limit(limit))) || [];
                    (await decodeAll(rows)).forEach(put);
                    if (rows.length < limit) hasOlder = false;
                    sort();
                    render({ quiet: true, older: true });
                    return rows.length > 0;
                } catch (err) { console.error('Could not load older messages:', err); return false; }
                finally { loadingOlder = null; }
            })();
            return loadingOlder;
        }
        async function loadEverything() { while (hasOlder) if (!await loadOlder(500)) break; }

        /* ── Live updates ──
           Each new message can arrive twice (straight from the other phone,
           and from the database). put() merges them by id. */
        async function receive(raw) {
            if (!raw || raw.chat_id !== CHAT_ID) return;
            const row = await decode(raw);
            const isNew = put(row);
            sort();
            if (!isNew) { render(); paintBadge(); return; }
            const theirs = row.sender === partner();
            if (theirs && open && !following()) newBelow++;
            render();
            if (theirs) {
                haptic(8);
                if (open && !document.hidden) {
                    markSeen();
                    if (stick && K.saysLove(row.content_text)) burst(row.key);
                }
            }
            paintBadge();
        }
        function burst(key) {
            const row = nodes.get(key);
            if (row) setTimeout(() => K.heartBurst(row.querySelector('.chat-bubble')), 260);
        }
        function goLive() {
            if (!sb || channel) return;
            channel = sb.channel('chat-messages-live')
                .on('broadcast', { event: 'new_message' }, (p) => receive(p.payload))
                .on('postgres_changes', { event: 'INSERT', schema: 'public', table: TABLE }, (p) => receive(p.new))
                .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: TABLE }, async (p) => {
                    if (!p.new || !byId(p.new.id)) return;   // not on screen: loading it later brings the new version
                    put(await decode(p.new));
                    render();
                    paintBadge();
                })
                .on('postgres_changes', { event: 'DELETE', schema: 'public', table: TABLE }, (p) => {
                    const gone = p.old && byId(p.old.id);
                    if (!gone) return;
                    messages = messages.filter((m) => m !== gone);
                    render();
                    paintBadge();
                })
                .subscribe((status) => {
                    if (status !== 'SUBSCRIBED') return;
                    if (wasLive) refresh();       // came back after a gap: catch up
                    wasLive = true;
                });
        }

        /* ── Seen ── */
        function noteUnread() {
            if (unread) return;
            const un = messages.filter((m) => m.recipient === me() && !m.read_by_recipient && m.id != null);
            if (un.length) unread = { key: un[0].key, count: un.length };
        }
        function showUnread() {
            const el = nodes.get('unread');
            if (!el) return;
            const y = el.offsetTop - list.clientHeight * .25;
            if (y < list.scrollHeight - list.clientHeight - 90) { stick = false; list.scrollTop = Math.max(0, y); paintJump(); }
        }
        async function markSeen() {
            if (!sb || !d.getIdentity() || !open || document.hidden) return;
            const un = messages.filter((m) => m.id != null && m.recipient === me() && !m.read_by_recipient);
            if (!un.length) return;
            un.forEach((m) => { m.read_by_recipient = true; });
            paintBadge();
            try { check(await sb.from(TABLE).update({ read_by_recipient: true }).in('id', un.map((m) => m.id))); }
            catch (err) {
                console.error('Could not mark chat seen:', err);
                un.forEach((m) => { m.read_by_recipient = false; });
                paintBadge();
            }
        }

        /* ══ Sending ══
           Every message goes through a queue, one at a time and in order.
           Offline messages stay in it (encrypted, in this browser) and leave
           by themselves when the connection returns. */
        const box = (() => {
            let db = null;
            const openDb = () => db || (db = new Promise((yes, no) => {
                const r = indexedDB.open('olu-chat', 1);
                r.onupgradeneeded = () => r.result.createObjectStore('outbox', { keyPath: 'client_id' });
                r.onsuccess = () => yes(r.result);
                r.onerror = () => no(r.error);
            }));
            const run = async (mode, work) => {
                try {
                    const t = (await openDb()).transaction('outbox', mode), req = work(t.objectStore('outbox'));
                    return await new Promise((yes, no) => { t.oncomplete = () => yes(req.result); t.onerror = t.onabort = () => no(t.error); });
                } catch (err) { console.warn('chat outbox:', err); return null; }
            };
            return { save: (x) => run('readwrite', (s) => s.put(x)), drop: (id) => run('readwrite', (s) => s.delete(id)), all: () => run('readonly', (s) => s.getAll()) };
        })();
        let queue = [], pumping = false, retryTimer = null, retryWait = 3000;

        /* The encrypted parcel for one message. */
        async function pack(m, file) {
            const record = { chat_id: CHAT_ID, client_id: m.client_id, sender: m.sender, recipient: m.recipient, content_type: m.content_type,
                content_text: await encrypt(m.content_text), read_by_recipient: false };
            if (m.reply_to_id) {
                record.reply_to_id = m.reply_to_id;
                record.reply_preview_sender = m.reply_preview_sender;
                record.reply_preview_text = await encrypt(m.reply_preview_text);
            }
            const parcel = { client_id: m.client_id, author: m.sender, queued: m.queued, record, file: null, uploaded: false };
            if (file) {
                const { blob, contentType } = await window.vaultEncryptBlobForUpload(file.blob, file.type);
                const stamp = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
                const path = file.kind === 'image' ? `${stamp}${file.w ? `-${file.w}x${file.h}` : ''}.${file.ext}` : `${uuid()}.${file.ext}`;
                parcel.file = { kind: file.kind, path, blob, contentType, type: file.type };
                record[file.kind === 'image' ? 'image_path' : 'voice_path'] = path;
            }
            return parcel;
        }
        async function deliver(p) {
            if (p.file && !p.uploaded) {
                const bucket = sb.storage.from(p.file.kind === 'image' ? PHOTOS : VOICES);
                const up = await within(180000, bucket.upload(p.file.path, p.file.blob, { contentType: p.file.contentType }));
                // "Already exists" means an earlier try got through after all.
                if (up.error && !/exists|duplicate/i.test(up.error.message || '') && String(up.error.statusCode) !== '409') check(up);
                p.uploaded = true;
                p.record[p.file.kind === 'image' ? 'image_url' : 'voice_url'] = bucket.getPublicUrl(p.file.path).data.publicUrl;
                await box.save(p);
            }
            const res = await within(45000, sb.from(TABLE).insert(p.record).select().single());
            if (res.error && res.error.code === '23505') {
                return check(await within(30000, sb.from(TABLE).select('*').eq('client_id', p.client_id).single()));
            }
            return check(res);
        }
        async function pump() {
            if (pumping || !sb) return;
            pumping = true;
            clearTimeout(retryTimer);
            try {
                while (queue.length) {
                    const p = queue[0], m = messages.find((x) => x.client_id === p.client_id);
                    if (m && m.id == null) { m.state = 'sending'; render(); }
                    try {
                        let row;
                        try { row = await deliver(p); } catch (err) {
                            if (!/jwt|token/i.test(err.message || '') && err.status !== 401) throw err;
                            await d.ensureFreshSession();     // signed in, but the pass had expired
                            row = await deliver(p);
                        }
                        queue = queue.filter((x) => x !== p);
                        await box.drop(p.client_id);
                        retryWait = 3000;
                        if (p.cancelled) { deleteFor([row], true, true); continue; }
                        if (channel) channel.send({ type: 'broadcast', event: 'new_message', payload: row });
                        put(await decode(row));
                        sort();
                        render();
                    } catch (err) {
                        if (isOffline(err)) {
                            queue.forEach((x) => { const w = messages.find((y) => y.client_id === x.client_id); if (w && w.id == null) w.state = 'waiting'; });
                            render();
                            retryTimer = setTimeout(pump, retryWait);
                            retryWait = Math.min(60000, retryWait * 2);
                            return;
                        }
                        console.error('Could not send message:', err);
                        queue = queue.filter((x) => x !== p);
                        if (m) { m.state = 'failed'; m.parcel = p; }
                        render();
                        toast('That message didn\'t send. It\'s still here, tap it to try again.', { type: 'error', duration: 6000 });
                    }
                }
            } finally { pumping = false; }
        }
        function retry(m) {
            if (m.state === 'waiting') { retryWait = 3000; pump(); return; }
            if (!m.parcel) return;
            queue.push(m.parcel);
            delete m.parcel;
            m.state = 'sending';
            render();
            pump();
        }
        function dropUnsent(m) {
            const p = m.parcel || queue.find((x) => x.client_id === m.client_id);
            messages = messages.filter((x) => x !== m);
            if (p) {
                if (pumping && queue[0] === p) p.cancelled = true;   // already on its way: remove it once it lands
                else {
                    queue = queue.filter((x) => x !== p);
                    box.drop(p.client_id);
                    if (p.uploaded) sb.storage.from(p.file.kind === 'image' ? PHOTOS : VOICES).remove([p.file.path]).catch(() => {});
                }
            }
            render();
        }
        function post(parts) {
            const m = { client_id: uuid(), id: null, sender: me(), recipient: partner(), content_text: parts.text || null,
                content_type: parts.file ? parts.file.kind : 'text', created_at: new Date().toISOString(), queued: Date.now() + Math.random(),
                read_by_recipient: false, pinned: false, state: 'sending' };
            m.key = 'c' + m.client_id;
            if (parts.reply) {
                m.reply_to_id = parts.reply.id;
                m.reply_preview_sender = parts.reply.sender;
                m.reply_preview_text = preview(parts.reply).slice(0, 120);
            }
            if (parts.file) {
                m[parts.file.kind === 'image' ? 'localImage' : 'localVoice'] = parts.file.url;
                if (parts.file.w) m.localSize = { w: parts.file.w, h: parts.file.h };
            }
            messages.push(m);
            sort();
            return { m, file: parts.file };
        }
        async function sendAll(items) {
            for (const { m, file } of items) {
                const p = await pack(m, file && file.source ? { kind: 'image', ...await K.preparePhoto(file.source) } : file);
                if (!messages.includes(m)) continue;      // deleted while it was being prepared
                await box.save(p);
                queue.push(p);
            }
            pump();
        }
        /* Unsent messages from last time (page closed while offline). */
        async function restoreQueue() {
            if (!vaultReady() || !d.getIdentity()) return;
            const kept = ((await box.all()) || []).filter((p) => p.author === me());
            // Already in the chat: it did get through last time.
            kept.filter((p) => messages.some((m) => m.id != null && m.client_id === p.client_id)).forEach((p) => box.drop(p.client_id));
            const waiting = kept.filter((p) => !messages.some((m) => m.client_id === p.client_id)).sort((a, b) => a.queued - b.queued);
            for (const p of waiting) {
                const m = await decode({ ...p.record, id: null, created_at: new Date(p.queued).toISOString(), pinned: false });
                Object.assign(m, { key: 'c' + p.client_id, queued: p.queued, state: 'waiting' });
                if (p.file) {
                    try {
                        const plain = await window.vaultDecryptBytes(new Uint8Array(await p.file.blob.arrayBuffer()));
                        m[p.file.kind === 'image' ? 'localImage' : 'localVoice'] = URL.createObjectURL(new Blob([plain], { type: p.file.type }));
                    } catch (err) { continue; }
                }
                messages.push(m);
                queue.push(p);
            }
            if (waiting.length) { sort(); render({ quiet: true }); }
            if (queue.length) pump();
        }
        window.addEventListener('online', () => { retryWait = 3000; if (started) { refresh(); pump(); } });

        /* ── Composer ── */
        const hasContent = () => !!(input.value.trim() || photos.length || voice);
        function paintComposer() {
            form.classList.toggle('has-content', hasContent() || !!editing);
            input.style.height = 'auto';
            input.style.height = Math.min(132, input.scrollHeight + 2) + 'px';
            input.classList.toggle('scrolls', input.scrollHeight > 132);
        }
        function slideIn(el) {
            if (!el.classList.contains('hidden')) return;
            keepPlace(() => el.classList.remove('hidden'));
            animate(el, [{ transform: 'translateY(14px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 320, easing: EASE.soft });
        }
        const slideOut = (el) => keepPlace(() => el.classList.add('hidden'));
        function paintContext() {
            const bar = $('chatComposeContext');
            const target = editing || replyTo;
            if (!target) { slideOut(bar); return; }
            bar.classList.toggle('editing', !!editing);
            $('chatComposeContextLabel').textContent = editing ? 'Editing message' : `Replying to ${replyTo.sender === me() ? 'yourself' : partnerName()}`;
            $('chatComposeContextText').textContent = preview(target);
            slideIn(bar);
        }
        function startReply(m) {
            if (editing) cancelEdit();
            replyTo = m;
            paintContext();
            input.focus({ preventScroll: true });
        }
        function startEdit(m) {
            if (!editing) draft = input.value;            // keep what was being typed
            replyTo = null;
            editing = m;
            input.value = m.content_text || '';
            paintContext();
            paintComposer();
            input.focus({ preventScroll: true });
        }
        function cancelEdit() {
            editing = null;
            input.value = draft;
            draft = '';
            paintContext();
            paintComposer();
        }
        $('chatComposeContextCancel').addEventListener('click', () => { if (editing) cancelEdit(); else { replyTo = null; paintContext(); } });

        const strip = $('chatImagePreview');
        function paintStrip() {
            strip.innerHTML = photos.map((p, i) => `<div class="chat-thumb"><img src="${p.url}" alt="Photo ${i + 1}"><button type="button" data-drop="${i}" aria-label="Remove photo ${i + 1}">${ICONS.close}</button></div>`).join('');
            if (photos.length) slideIn(strip); else slideOut(strip);
            paintComposer();
        }
        function addPhotos(files) {
            const good = Array.from(files).filter((f) => /^image\//.test(f.type) || /\.(heic|heif|jpe?g|png|webp|gif)$/i.test(f.name || ''));
            if (!good.length) return;
            if (editing) cancelEdit();
            const room = MAX_PHOTOS - photos.length;
            if (good.length > room) toast(`You can send ${MAX_PHOTOS} photos at a time.`);
            good.slice(0, room).forEach((file) => {
                const p = { file, url: URL.createObjectURL(file), w: 0, h: 0 }, img = new Image();
                img.onload = () => { p.w = img.naturalWidth; p.h = img.naturalHeight; };
                img.src = p.url;
                photos.push(p);
            });
            paintStrip();
        }
        strip.addEventListener('click', (e) => {
            const b = e.target.closest('[data-drop]');
            if (!b) return;
            const [gone] = photos.splice(+b.dataset.drop, 1);
            if (gone) URL.revokeObjectURL(gone.url);
            paintStrip();
        });
        $('chatAttachBtn').addEventListener('click', () => $('chatImageInput').click());
        $('chatImageInput').addEventListener('change', (e) => { addPhotos(e.target.files); e.target.value = ''; });
        input.addEventListener('paste', (e) => {
            const files = e.clipboardData && e.clipboardData.files;
            if (files && files.length) { e.preventDefault(); addPhotos(files); }
        });
        panel.addEventListener('dragover', (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); panel.classList.add('dropping'); } });
        panel.addEventListener('dragleave', (e) => { if (!panel.contains(e.relatedTarget)) panel.classList.remove('dropping'); });
        panel.addEventListener('drop', (e) => { panel.classList.remove('dropping'); if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); addPhotos(e.dataTransfer.files); } });

        /* Voice: the recording waits here and goes out through the same
           queue, so a bad connection can't lose it. */
        const voiceBar = $('chatVoicePreview');
        function setVoice(v) {
            if (voice && voice.el) voice.el.stopVoice();
            voice = v;
            const slot = $('chatVoicePreviewPlayer');
            slot.replaceChildren();
            if (v) {
                v.el = K.voicePlayer({ claim: d.claimAudio, getUrl: async () => v.url });
                v.el.prepareVoice();
                slot.appendChild(v.el);
                slideIn(voiceBar);
            } else slideOut(voiceBar);
            paintComposer();
        }
        $('chatVoicePreviewRemove').addEventListener('click', () => setVoice(null));
        const recorder = d.createMiniVoiceRecorder({
            button: $('chatMicBtn'), bucket: VOICES, maxSeconds: 300,
            onBlob: (blob, type, ext) => { if (editing) cancelEdit(); setVoice({ blob, type, ext, url: URL.createObjectURL(blob) }); },
            onState: (on, seconds) => {
                form.classList.toggle('recording', on);
                $('chatRecordTime').textContent = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
            }
        });
        $('chatRecordCancel').addEventListener('click', () => recorder && recorder.cancel());

        /* Typing indicator: only the start and the end are sent. */
        let typing = false, typingTimer = null;
        function typed() {
            if (!typing) { typing = true; d.setMyActivity(TYPING); }
            clearTimeout(typingTimer);
            typingTimer = setTimeout(stopTyping, 2500);
        }
        function stopTyping() {
            clearTimeout(typingTimer);
            if (typing) { typing = false; d.setMyActivity(''); }
        }
        input.addEventListener('input', () => {
            paintComposer();
            if (editing) return;
            if (input.value) typed(); else stopTyping();
        });
        input.addEventListener('blur', stopTyping);
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); }
            else if (e.key === 'Escape' && (editing || replyTo)) { e.stopPropagation(); $('chatComposeContextCancel').click(); }
        });
        // Pressing the send button must not close the phone's keyboard.
        $('chatSendBtn').addEventListener('pointerdown', (e) => { if (document.activeElement === input) e.preventDefault(); });
        $('chatSendBtn').addEventListener('mousedown', (e) => { if (document.activeElement === input) e.preventDefault(); });

        async function saveEdit(text) {
            const m = editing;
            if (!text && !hasPhoto(m) && !hasVoice(m)) return;
            const before = { content_text: m.content_text, edited_at: m.edited_at };
            cancelEdit();
            if (text === before.content_text) return;
            m.content_text = text;
            m.edited_at = new Date().toISOString();
            render();
            try { await patch(m.id, { content_text: await encrypt(text), edited_at: m.edited_at }); }
            catch (err) {
                console.error('Could not save the edit:', err);
                Object.assign(m, before);
                render();
                if (!editing && !input.value) { startEdit(m); input.value = text; paintComposer(); }
                sorry('that edit', err);
            }
        }
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            if (!sb || !d.getIdentity()) return;
            const text = input.value.trim(), typingNow = document.activeElement === input;
            if (!editing && !text && !photos.length && !voice) return;
            if (!vaultReady()) { toast('Unlock with your passphrase first, so your message stays private.', { type: 'error' }); return; }
            if (editing) { saveEdit(text); return; }
            const pics = photos, clip = voice, reply = replyTo;
            photos = [];
            replyTo = null;
            input.value = '';
            if (clip) setVoice(null);
            paintStrip();
            paintContext();
            stopTyping();
            unread = null;
            animate($('chatSendBtn').firstElementChild, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(-16px)', opacity: 0, offset: .45 }, { transform: 'translateY(14px)', opacity: 0, offset: .46 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'ease' });
            haptic(6);
            const items = [];
            if (clip) items.push(post({ text: pics.length ? '' : text, reply, file: { kind: 'voice', blob: clip.blob, type: clip.type, ext: clip.ext, url: clip.url } }));
            for (let i = 0; i < pics.length; i++) {
                // Words typed with several photos go under the last one.
                items.push(post({ text: i === pics.length - 1 ? text : '', reply: !clip && i === 0 ? reply : null,
                    file: { kind: 'image', source: pics[i].file, w: pics[i].w, h: pics[i].h, url: pics[i].url } }));
            }
            if (!clip && !pics.length) items.push(post({ text, reply }));
            render({ toBottom: true });
            if (K.saysLove(text)) burst(items[items.length - 1].m.key);
            if (typingNow) input.focus({ preventScroll: true });
            try { await sendAll(items); } catch (err) {
                console.error('Could not prepare message:', err);
                items.forEach(({ m }) => { if (m.state === 'sending' && !queue.some((p) => p.client_id === m.client_id)) messages = messages.filter((x) => x !== m); });
                if (text && !input.value) input.value = text;
                if (pics.length && !photos.length) { photos = pics; paintStrip(); }
                if (clip && !voice) setVoice(clip);
                paintComposer();
                render();
                toast('Couldn\'t prepare that message. Try again?', { type: 'error' });
            }
        });

        /* ══ Changing messages ══ */
        const quick = () => {
            const q = store.json(KEYS.quick);
            return Array.isArray(q) && q.length === 5 && q.every((x) => typeof x === 'string' && x) ? q : DEFAULT_QUICK.slice();
        };
        const recent = () => (store.json(KEYS.recent) || []).filter((x) => typeof x === 'string');
        function remember(emoji) { store.set(KEYS.recent, JSON.stringify([emoji, ...recent().filter((x) => x !== emoji)].slice(0, 30))); }

        async function react(m, emoji) {
            const col = 'reaction_' + me().toLowerCase(), before = { [col]: m[col], reaction: m.reaction };
            const now = reactionOf(m, me()) === emoji ? null : emoji;
            const fields = { [col]: now };
            if (m.reaction && m.recipient === me()) fields.reaction = null;     // replaces the old shared one
            Object.assign(m, fields);
            if (now) remember(now);
            render();
            try { await patch(m.id, { ...fields, [col]: await encrypt(now) }); }
            catch (err) {
                console.error('Could not save reaction:', err);
                Object.assign(m, before);
                render();
                sorry('that reaction', err);
            }
        }
        async function togglePin(m) {
            m.pinned = !m.pinned;
            render();
            toast(m.pinned ? 'Pinned. It stays for good, and you can find it in the ⋯ menu.' : isOld(m) ? 'Unpinned. It is older than a week, so it will go away.' : 'Unpinned');
            try { await patch(m.id, { pinned: m.pinned }); }
            catch (err) { m.pinned = !m.pinned; render(); sorry('that pin', err); }
        }
        async function copyText(text) {
            try { await navigator.clipboard.writeText(text); toast('Copied ♡'); }
            catch (err) { toast('Couldn\'t copy that.', { type: 'error' }); }
        }
        /* Messages vanish straight away but are really deleted only once the
           Undo has gone (or the page is being left). */
        const undoJobs = new Set();
        function deleteFor(msgs, everyone, now) {
            const list_ = msgs.filter((m) => m.id != null), keys = new Set(list_.map((m) => m.key));
            msgs.filter((m) => m.id == null).forEach(dropUnsent);
            if (!list_.length) return;
            list_.forEach((m) => pendingDelete.set(m.id, true));
            messages = messages.filter((m) => !keys.has(m.key) && !pendingDelete.has(m.id));
            if (replyTo && keys.has(replyTo.key)) { replyTo = null; paintContext(); }
            if (editing && keys.has(editing.key)) cancelEdit();
            render();
            paintBadge();
            const giveBack = (some) => {
                some.forEach((m) => { pendingDelete.delete(m.id); if (!byId(m.id)) { if (!m.key) put(m); else messages.push(m); } });
                sort();
                render();
                paintBadge();
            };
            const job = { run: async () => {
                if (!undoJobs.delete(job)) return;
                clearTimeout(job.timer);
                const failed = [];
                let last = null;
                for (const m of list_) {
                    try {
                        if (everyone || m[theirCol()]) {
                            check(await sb.from(TABLE).delete().eq('id', m.id));
                            // The row goes first: if that fails, nothing is lost.
                            if (m.image_path) sb.storage.from(PHOTOS).remove([m.image_path]).catch(() => {});
                            if (m.voice_path) sb.storage.from(VOICES).remove([m.voice_path]).catch(() => {});
                        } else await patch(m.id, { [mineCol()]: true });
                        pendingDelete.delete(m.id);
                    } catch (err) { failed.push(m); last = err; }
                }
                if (failed.length) { console.error('Could not delete:', last); giveBack(failed); toast('Couldn\'t delete that. It\'s back in the chat.', { type: 'error' }); }
            } };
            undoJobs.add(job);
            if (now) { job.run(); return; }
            job.timer = setTimeout(job.run, UNDO_MS);
            const n = list_.length;
            toast(`${n > 1 ? n + ' messages' : 'Message'} deleted ${everyone ? 'for both of you' : 'for you'}.`, { actionLabel: 'Undo', duration: UNDO_MS,
                onAction: () => { if (undoJobs.delete(job)) { clearTimeout(job.timer); giveBack(list_); } } });
        }
        const finishDeletes = () => undoJobs.forEach((j) => j.run());
        window.addEventListener('pagehide', finishDeletes);

        /* ── Select several ── */
        function selectMode(on, key) {
            selecting = on;
            selected = new Set(on && key ? [key] : []);
            if (on && searching) closeSearch();
            panel.classList.toggle('selecting', on);
            const bar = $('chatSelectBar');
            if (on) slideIn(bar); else slideOut(bar);
            paintSelection();
        }
        function paintSelection() {
            for (const [key, el] of nodes) if (el.classList.contains('chat-bubble-row')) el.classList.toggle('selected', selected.has(key));
            $('chatSelectCount').textContent = `${selected.size} selected`;
            $('chatSelectCopy').disabled = !messages.some((m) => selected.has(m.key) && m.content_text);
        }
        $('chatSelectCancel').addEventListener('click', () => selectMode(false));
        $('chatSelectCopy').addEventListener('click', () => {
            const text = messages.filter((m) => selected.has(m.key) && m.content_text).map((m) => m.content_text).join('\n');
            if (text) { copyText(text); selectMode(false); }
        });
        $('chatSelectDelete').addEventListener('click', () => {
            const chosen = messages.filter((m) => selected.has(m.key)), allMine = chosen.every((m) => m.sender === me()), n = chosen.length;
            if (!n) return;
            const body = document.createElement('div');
            body.className = 'chat-choice';
            body.innerHTML = `<p>${allMine ? 'Who should these disappear for?' : `Some of these are from ${escapeHtml(partnerName())}, so they can only be deleted for you.`}</p>
                ${allMine ? '<button type="button" class="danger" data-del="all">Delete for both of us</button>' : ''}<button type="button" data-del="me">Delete for me</button>`;
            body.addEventListener('click', (e) => {
                const b = e.target.closest('[data-del]');
                if (!b) return;
                closeLayer('sheet');
                selectMode(false);
                deleteFor(chosen, b.dataset.del === 'all');
            });
            openSheet(`Delete ${n} message${n > 1 ? 's' : ''}?`, body);
        });

        /* ── Search ──
           The words are scrambled in the database, so everything is fetched
           and looked through here. That includes messages that already left
           the chat after a week, until they are deleted after a month. */
        const searchInput = $('chatSearchInput'), findHost = $('chatFind');
        let findList = null, findRun = 0;
        const makeList = window.createOluChatFind({ K, me, partner, partnerName: () => partnerName(), preview, hasPhoto, hasVoice, photoUrl, isOld: (m) => isOld(m),
            voice: (m) => K.voicePlayer({ claim: d.claimAudio, getUrl: () => m.localVoice || d.resolvePlayableAudioUrl(m.voice_url, m.voice_path) }) });
        async function everything(pinnedOnly) {
            const all = [];
            for (let at = 0; ; at += 1000) {
                let ask = sb.from(TABLE).select('*').eq('chat_id', CHAT_ID).eq(mineCol(), false);
                ask = pinnedOnly ? ask.eq('pinned', true) : ask.or(`pinned.eq.true,created_at.gte.${monthAgo().toISOString()}`);
                const rows = check(await within(30000, ask.order('id', { ascending: false }).range(at, at + 999))) || [];
                all.push(...rows);
                if (rows.length < 1000) break;
            }
            return (await decodeAll(all)).filter((m) => !pendingDelete.has(m.id)).map((m) => byId(m.id) || m);
        }
        async function setPin(m, on, undone) {
            try { await patch(m.id, { pinned: on }); } catch (err) { sorry('that pin', err); return false; }
            m.pinned = on;
            const here = byId(m.id);
            if (here) here.pinned = on;
            // A kept message comes back into the chat, once all of the chat is
            // here (or the ones between would be skipped).
            else if (on && !hasOlder) { put({ ...m }); sort(); }
            messages = messages.filter(staying);
            render({ quiet: true });
            toast(on ? 'Pinned. It stays for good.' : isOld(m) ? 'Unpinned. It is older than a week, so it left the chat.' : 'Unpinned',
                on ? undefined : { actionLabel: 'Undo', onAction: async () => { if (await setPin(m, true) && undone) undone(); } });
            return true;
        }
        const listTools = (o) => ({ onPin: setPin, onPhoto: showPhoto, ...o });
        function showResults(on) {
            findHost.classList.toggle('hidden', !on);
            panel.classList.toggle('finding', on);
            list.inert = on;
            $('chatSearchPrev').classList.toggle('hidden', on);
            $('chatSearchNext').classList.toggle('hidden', on);
            $('chatSearchBack').classList.toggle('hidden', on);
            if (!on && findList) findHost.querySelectorAll('.chat-voice').forEach((v) => v.stopVoice());
        }
        const say = (n) => { $('chatSearchCount').textContent = searching && (query.trim() || n) ? (n ? String(n) : 'None') : ''; };
        async function openSearch() {
            if (selecting) selectMode(false);
            searching = true;
            const run = ++findRun;
            slideIn($('chatSearchBar'));
            $('chatSearchBtn').classList.add('active');
            searchInput.value = '';
            query = '';
            if (findList) findList.stop();
            findList = null;
            findHost.innerHTML = '<p class="chat-list-empty">Looking…</p>';
            showResults(true);
            searchInput.focus({ preventScroll: true });
            try {
                const [rows] = await Promise.all([everything(false), loadEverything()]);
                if (run !== findRun || !searching) return;
                findList = makeList(listTools({ onCount: say, onGo: goTo,
                    empty: (q) => q ? `No message with “${q}”.` : 'Nothing here yet.' }));
                findHost.replaceChildren(findList.el);
                findList.set(rows.map((m) => byId(m.id) || m));
                if (searchInput.value.trim()) runSearch();
            } catch (err) {
                console.error('Could not search:', err);
                if (run !== findRun || !searching) return;
                findHost.innerHTML = '<p class="chat-list-empty">Couldn\'t look through your messages. Check your connection.</p><button type="button" class="chat-find-again">Try again</button>';
                findHost.lastElementChild.addEventListener('click', openSearch);
            }
        }
        function runSearch() {
            query = searchInput.value;
            showResults(true);
            if (findList) findList.find(query);
        }
        /* A result was tapped: the chat again, at that message, with arrows to step to the others. */
        function goTo(m) {
            matches = findList.shown.filter((x) => byId(x.id)).map((x) => byId(x.id).key).reverse();      // oldest first, like the chat
            matchAt = matches.indexOf((byId(m.id) || m).key);
            if (matchAt < 0) { toast('That message isn\'t in the chat any more.'); return; }
            searchInput.blur();
            showResults(false);
            showMatch();
            jumpTo(m.id);
        }
        function showMatch() {
            $('chatSearchCount').textContent = `${matches.length - matchAt} of ${matches.length}`;
            $('chatSearchPrev').disabled = $('chatSearchNext').disabled = matches.length < 2;
            render({ quiet: true });
            const row = nodes.get(matches[matchAt]);
            if (row) { stick = false; centre(row); }
        }
        const step = (n) => { if (matches.length) { matchAt = (matchAt + n + matches.length) % matches.length; showMatch(); } };
        const backToResults = () => { matches = []; matchAt = -1; render({ quiet: true }); runSearch(); };
        function closeSearch() {
            searching = false;
            findRun++;
            showResults(false);
            if (findList) findList.stop();
            findList = null;
            findHost.replaceChildren();
            slideOut($('chatSearchBar'));
            $('chatSearchBtn').classList.remove('active');
            $('chatSearchCount').textContent = '';
            query = '';
            matches = [];
            matchAt = -1;
            render({ quiet: true });
        }
        $('chatSearchBtn').addEventListener('click', () => searching ? closeSearch() : openSearch());
        $('chatSearchClose').addEventListener('click', closeSearch);
        $('chatSearchBack').addEventListener('click', backToResults);
        $('chatSearchPrev').addEventListener('click', () => step(-1));
        $('chatSearchNext').addEventListener('click', () => step(1));
        let searchTimer = null;
        searchInput.addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => searching && runSearch(), 140); });
        searchInput.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (matches.length) step(e.shiftKey ? 1 : -1); else searchInput.blur(); });

        /* ══ Layers: menu, sheets, long-press, photo viewer ══
           The phone's back button and Esc always close the top one first. */
        function pushLayer(name, close) { layers.push({ name, close }); }
        function closeLayer(name) {
            const i = layers.findIndex((l) => l.name === name);
            if (i !== -1) layers.splice(i, 1)[0].close();
        }
        function closeTop() {
            const top = layers.pop();
            if (top) { top.close(); return true; }
            if (selecting) { selectMode(false); return true; }
            if (searching) { closeSearch(); return true; }
            return false;
        }

        function openMenu() {
            if (layers.some((l) => l.name === 'menu')) { closeLayer('menu'); return; }
            moreMenu.classList.remove('hidden');
            moreBtn.setAttribute('aria-expanded', 'true');
            animate(moreMenu, [{ transform: 'scale(.6)', opacity: 0 }, { opacity: 1, offset: .35 }, { transform: 'scale(1)', opacity: 1 }], { duration: 380, easing: EASE.spring });
            pushLayer('menu', () => {
                moreBtn.setAttribute('aria-expanded', 'false');
                animate(moreMenu, [{ transform: 'scale(1)', opacity: 1 }, { transform: 'scale(.85)', opacity: 0 }], { duration: 150, easing: EASE.out })
                    .then(() => { if (!layers.some((l) => l.name === 'menu')) moreMenu.classList.add('hidden'); });
            });
        }
        moreBtn.addEventListener('click', openMenu);
        moreMenu.addEventListener('click', (e) => {
            const b = e.target.closest('button');
            if (!b) return;
            closeLayer('menu');
            const act = { pinned: openPinned, day: openOnThisDay, wallpaper: openWallpapers, contact: openContact }[b.dataset.menu];
            if (act) act();
        });
        panel.addEventListener('pointerdown', (e) => {
            if (layers.some((l) => l.name === 'menu') && !moreMenu.contains(e.target) && !moreBtn.contains(e.target)) closeLayer('menu');
        });

        function openSheet(title, body) {
            closeLayer('sheet');
            const wrap = document.createElement('div');
            wrap.className = 'chat-sheet-wrap';
            wrap.innerHTML = `<div class="chat-sheet-back"></div><div class="chat-sheet" role="dialog" aria-modal="true"><div class="chat-sheet-head"><span class="chat-sheet-grab"></span><h3></h3><button type="button" class="chat-icon-btn" aria-label="Close">${ICONS.close}</button></div><div class="chat-sheet-body"></div></div>`;
            const sheet = wrap.querySelector('.chat-sheet'), back = wrap.querySelector('.chat-sheet-back'), head = wrap.querySelector('.chat-sheet-head');
            wrap.querySelector('h3').textContent = title;
            sheet.setAttribute('aria-label', title);
            wrap.querySelector('.chat-sheet-body').appendChild(body);
            panel.appendChild(wrap);
            animate(back, [{ opacity: 0 }, { opacity: 1 }], { duration: 240 });
            animate(sheet, [{ transform: 'translateY(100%)' }, { transform: 'none' }], { duration: 480, easing: EASE.soft });
            let drag = null, pulled = 0;
            pushLayer('sheet', () => {
                wrap.style.pointerEvents = 'none';
                animate(back, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
                animate(sheet, [{ transform: `translateY(${pulled}px)` }, { transform: 'translateY(100%)' }], { duration: 240, easing: EASE.in, fill: 'forwards' }).then(() => wrap.remove());
            });
            back.addEventListener('click', () => closeLayer('sheet'));
            head.querySelector('button').addEventListener('click', () => closeLayer('sheet'));
            head.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; drag = e.clientY; try { head.setPointerCapture(e.pointerId); } catch (err) {} });
            head.addEventListener('pointermove', (e) => { if (drag == null) return; pulled = Math.max(0, e.clientY - drag); sheet.style.transform = `translateY(${pulled}px)`; });
            const drop = () => {
                if (drag == null) return;
                drag = null;
                if (pulled > 90) { closeLayer('sheet'); return; }
                animate(sheet, [{ transform: `translateY(${pulled}px)` }, { transform: 'none' }], { duration: 320, easing: EASE.soft });
                sheet.style.transform = '';
                pulled = 0;
            };
            head.addEventListener('pointerup', drop);
            head.addEventListener('pointercancel', drop);
            head.querySelector('button').focus({ preventScroll: true });
            return wrap;
        }
        function messageList(rows, emptyText) {
            const el = document.createElement('div');
            el.className = 'chat-list';
            if (!rows.length) { el.innerHTML = `<p class="chat-list-empty">${escapeHtml(emptyText)}</p>`; return el; }
            rows.forEach((m) => {
                const item = document.createElement('div');
                item.className = 'chat-list-item';
                const when = new Date(m.created_at);
                item.innerHTML = `<button type="button" class="chat-list-go"><b>${escapeHtml(m.sender === me() ? 'You' : partnerName())}</b><span>${escapeHtml(preview(m))}</span><small>${escapeHtml(when.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' }))}, ${timeText(m.created_at)}</small></button>`;
                item.firstElementChild.addEventListener('click', () => { closeLayer('sheet'); jumpTo(m.id); });
                el.appendChild(item);
            });
            return el;
        }
        async function openPinned() {
            const body = document.createElement('div');
            body.className = 'chat-pinned';
            body.innerHTML = '<p class="chat-list-empty">Looking…</p>';
            const wrap = openSheet('Pinned messages', body);
            wrap.classList.add('tall');
            try {
                const rows = await everything(true);
                if (!body.isConnected) return;
                const l = makeList(listTools({ pinnedOnly: true, onGo: (m) => { closeLayer('sheet'); jumpTo(m.id); },
                    empty: (q) => q ? `No pinned message with “${q}”.` : 'Nothing pinned yet. Hold a message and choose Pin, and it stays here for good.' }));
                if (rows.length > 5) {
                    const box = document.createElement('input');
                    Object.assign(box, { type: 'search', className: 'chat-pinned-find', placeholder: 'Search pinned messages', autocomplete: 'off' });
                    box.setAttribute('aria-label', 'Search pinned messages');
                    box.addEventListener('input', () => l.find(box.value));
                    body.replaceChildren(box, l.el);
                } else body.replaceChildren(l.el);
                l.set(rows);
            } catch (err) { console.error('Could not load pinned messages:', err); body.innerHTML = '<p class="chat-list-empty">Couldn\'t load your pinned messages. Check your connection and open this again.</p>'; }
        }

        /* ── On this day: the same date in earlier months ── */
        async function onThisDay() {
            const now = new Date(), parts = [];
            for (let back = 1; back <= 36; back++) {
                const from = new Date(now.getFullYear(), now.getMonth() - back, now.getDate());
                if (from.getDate() !== now.getDate()) continue;       // e.g. no 31st that month
                const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1);
                parts.push(`and(created_at.gte.${from.toISOString()},created_at.lt.${to.toISOString()})`);
            }
            return decodeAll(check(await within(30000, base().or(parts.join(',')).order('id', { ascending: false }).limit(200))) || []);
        }
        async function openOnThisDay() {
            hideDayCard();
            const body = document.createElement('div');
            body.innerHTML = '<p class="chat-list-empty">Looking…</p>';
            const label = new Date().toLocaleDateString([], { day: 'numeric' });
            openSheet('On this day', body);
            try { body.replaceChildren(messageList(await onThisDay(), `No pinned messages from the ${label} of earlier months. Pin the ones you want to keep and they'll show up here.`)); }
            catch (err) { body.innerHTML = '<p class="chat-list-empty">Couldn\'t load these. Check your connection and open this again.</p>'; }
        }
        const dayCard = $('chatDayCard');
        const hideDayCard = () => { if (!dayCard.classList.contains('hidden')) slideOut(dayCard); };
        async function offerDayCard() {
            const today = new Date().toDateString();
            if (store.get(KEYS.day) === today) return;
            try {
                const rows = (await onThisDay()).filter((m) => m.content_text && K.emojiOnlyCount(m.content_text) === 0);
                store.set(KEYS.day, today);                            // once a day at most
                if (!rows.length || !open) return;
                const m = rows[Math.floor(Math.random() * rows.length)];
                $('chatDayText').textContent = `${new Date(m.created_at).toLocaleDateString([], { day: 'numeric', month: 'long' })}: “${m.content_text}”`;
                slideIn(dayCard);
            } catch (err) { /* only a nicety */ }
        }
        $('chatDayOpen').addEventListener('click', openOnThisDay);
        $('chatDayClose').addEventListener('click', hideDayCard);

        /* ── Wallpaper ── */
        const wallLayer = $('chatWallpaperLayer');
        function paintWallpaper() {
            const v = store.get(KEYS.wall), preset = v && v.startsWith('preset:') ? K.wallpaperStyle(v.slice(7), document.body.classList.contains('dark-mode')) : null;
            wallLayer.style.backgroundColor = preset ? preset.color : '';
            wallLayer.style.backgroundImage = preset ? preset.image : v && !v.startsWith('preset:') ? `url("${v}")` : '';
            wallLayer.classList.toggle('preset', !!preset);
            wallLayer.classList.toggle('full-glow', store.get(KEYS.glow) === '1');
            panel.classList.toggle('has-photo-wall', !!v && !preset);
        }
        let wasDark = document.body.classList.contains('dark-mode');
        new MutationObserver(() => {
            const dark = document.body.classList.contains('dark-mode');
            if (dark !== wasDark) { wasDark = dark; paintWallpaper(); }
        }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
        function shrinkPicture(file, max, square) {
            return new Promise((yes, no) => {
                const url = URL.createObjectURL(file), img = new Image();
                img.onerror = () => { URL.revokeObjectURL(url); no(new Error('not a picture this browser can open')); };
                img.onload = () => {
                    const side = Math.min(img.width, img.height), s = square ? max / side : Math.min(1, max / img.width);
                    const c = document.createElement('canvas');
                    c.width = square ? max : Math.round(img.width * s);
                    c.height = square ? max : Math.round(img.height * s);
                    const x = c.getContext('2d');
                    x.imageSmoothingQuality = 'high';
                    if (square) x.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, max, max);
                    else x.drawImage(img, 0, 0, c.width, c.height);
                    URL.revokeObjectURL(url);
                    yes(c.toDataURL('image/jpeg', square ? .88 : .82));
                };
                img.src = url;
            });
        }
        function openWallpapers() {
            const body = document.createElement('div'), dark = document.body.classList.contains('dark-mode');
            const draw = () => {
                const v = store.get(KEYS.wall) || '', own = v && !v.startsWith('preset:');
                body.innerHTML = `<div class="chat-walls"><button type="button" data-wall="" class="${v ? '' : 'on'}"><i class="plain"></i><span>Plain</span></button>${Object.entries(K.WALLPAPERS).map(([id, w]) => {
                    return `<button type="button" data-wall="preset:${id}" class="${v === 'preset:' + id ? 'on' : ''}"><i data-preset="${id}"></i><span>${escapeHtml(w.name)}</span></button>`;
                }).join('')}<button type="button" data-own class="${own ? 'on' : ''}"><i class="own">${ICONS.photo}</i><span>Your photo</span></button></div>
                    ${own ? `<label class="chat-switch"><span>Show it at full brightness</span><input type="checkbox" ${store.get(KEYS.glow) === '1' ? 'checked' : ''}></label>` : ''}`;
                body.querySelectorAll('[data-preset]').forEach((i) => { const s = K.wallpaperStyle(i.dataset.preset, dark); i.style.backgroundColor = s.color; i.style.backgroundImage = s.image; });
                const own_ = body.querySelector('.own');
                if (own) { own_.style.backgroundImage = `url("${v}")`; own_.replaceChildren(); }
                const sw = body.querySelector('input');
                if (sw) sw.addEventListener('change', () => { store.set(KEYS.glow, sw.checked ? '1' : '0'); paintWallpaper(); });
            };
            body.addEventListener('click', (e) => {
                const b = e.target.closest('button');
                if (!b) return;
                if ('own' in b.dataset) { $('chatWallpaperFileInput').click(); return; }
                store.set(KEYS.wall, b.dataset.wall || null);
                paintWallpaper();
                draw();
            });
            body.redraw = draw;
            wallSheet = body;
            draw();
            openSheet('Wallpaper', body);
        }
        let wallSheet = null;
        $('chatWallpaperFileInput').addEventListener('change', async (e) => {
            const file = e.target.files[0];
            e.target.value = '';
            if (!file) return;
            try {
                if (!store.set(KEYS.wall, await shrinkPicture(file, 1600))) throw new Error('no room');
                paintWallpaper();
                if (wallSheet) wallSheet.redraw();
            } catch (err) { toast('Couldn\'t use that picture. Try a smaller one?', { type: 'error' }); }
        });

        /* ── Name and photo at the top ── */
        function openContact() {
            const body = document.createElement('div');
            body.className = 'chat-contact';
            let photo = contact().photo || null;
            body.innerHTML = `<div class="chat-contact-photo"></div><div class="chat-contact-btns"><button type="button" class="chat-pill-btn" data-c="pick">Choose photo</button><button type="button" class="chat-pill-btn quiet" data-c="clear">Remove photo</button></div>
                <label><span>Name or nickname</span><input type="text" maxlength="24" autocomplete="off"></label><p class="chat-note">Only you see this, on this device.</p><button type="button" class="chat-main-btn" data-c="save">Save</button>`;
            const pic = body.querySelector('.chat-contact-photo'), name = body.querySelector('input');
            name.value = contact().name || '';
            const draw = () => { pic.style.backgroundImage = photo ? `url("${photo}")` : ''; pic.textContent = photo ? '' : (name.value || partner()).slice(0, 1).toUpperCase(); body.querySelector('[data-c="clear"]').classList.toggle('hidden', !photo); };
            draw();
            name.addEventListener('input', draw);
            body.addEventListener('click', (e) => {
                const b = e.target.closest('[data-c]');
                if (!b) return;
                if (b.dataset.c === 'clear') { photo = null; draw(); }
                else if (b.dataset.c === 'pick') {
                    const f = document.createElement('input');
                    f.type = 'file';
                    f.accept = 'image/*';
                    f.addEventListener('change', async () => { if (!f.files[0]) return; try { photo = await shrinkPicture(f.files[0], 256, true); draw(); } catch (err) { toast('Couldn\'t use that picture.', { type: 'error' }); } });
                    f.click();
                } else {
                    const all = store.json(KEYS.contact) || {};
                    all[partner()] = { name: name.value.trim(), photo };
                    if (!store.set(KEYS.contact, JSON.stringify(all))) { toast('There was no room to save that photo.', { type: 'error' }); return; }
                    paintContact();
                    render({ quiet: true });
                    closeLayer('sheet');
                }
            });
            openSheet('Name and photo', body);
        }
        $('chatContactBtn').addEventListener('click', openContact);

        /* ══ Long press ══
           The message lifts off the page, your five reactions spring out
           above it (+ for any emoji, pencil to change the five), and the
           options unfold below. */
        function openFocus(row) {
            const m = byKey(row.dataset.key), bubble = row.querySelector('.chat-bubble');
            if (!m || layers.some((l) => l.name === 'focus')) return;
            // Measure it at its true size, not while it is pressed in.
            const trueRect = () => {
                const b = bubble.style;
                b.transition = 'none';
                b.transform = 'none';
                const rect = bubble.getBoundingClientRect();
                b.transition = b.transform = '';
                return rect;
            };
            const mine = m.sender === me(), sent = m.id != null, from = trueRect();
            const el = document.createElement('div');
            el.className = `chat-focus ${mine ? 'mine' : 'theirs'}`;
            el.setAttribute('role', 'dialog');
            el.setAttribute('aria-modal', 'true');
            el.setAttribute('aria-label', 'Message options');
            const canEdit = sent && mine && m.content_text && !hasPhoto(m) && !hasVoice(m) && Date.now() - new Date(m.created_at) < EDIT_WINDOW;
            const opt = (act, icon, label, danger) => `<button type="button" data-act="${act}"${danger ? ' class="danger"' : ''}>${ICONS[icon]}<span>${label}</span></button>`;
            const st = statusOf(m);
            el.innerHTML = `<div class="chat-focus-back"></div>
                <div class="chat-focus-msg"><div class="chat-focus-lift"></div></div>
                ${sent ? `<div class="chat-focus-bar"><div class="chat-react-bar" role="group" aria-label="React"></div></div>` : ''}
                <div class="chat-focus-menu"><div class="chat-focus-card">
                    <div class="chat-focus-actions">
                    ${!sent && (st === 'failed' || st === 'waiting') ? opt('retry', 'retry', 'Try again now') : ''}
                    ${sent ? opt('reply', 'reply', 'Reply') : ''}
                    ${m.content_text ? opt('copy', 'copy', 'Copy') : ''}
                    ${canEdit ? opt('edit', 'edit', 'Edit') : ''}
                    ${hasPhoto(m) ? opt('save', 'save', 'Save photo') : ''}
                    ${sent ? opt('pin', 'pin', m.pinned ? 'Unpin' : 'Pin') + opt('select', 'select', 'Select messages') : ''}
                    ${sent ? opt('delete-me', 'trash', 'Delete for me', true) + (mine ? opt('delete-all', 'trash', 'Delete for both of us', true) : '') : opt('delete-all', 'trash', 'Don\'t send', true)}
                    </div>
                    <p class="chat-focus-when">${escapeHtml(new Date(m.created_at).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }))}, ${timeText(m.created_at)}${st ? ' · ' + STATUS[st] : ''}</p>
                </div></div>`;
            const back = el.querySelector('.chat-focus-back'), holder = el.querySelector('.chat-focus-msg'), lift = el.querySelector('.chat-focus-lift'),
                barWrap = el.querySelector('.chat-focus-bar'), bar = el.querySelector('.chat-react-bar'), menu = el.querySelector('.chat-focus-menu'), card = el.querySelector('.chat-focus-card');
            const copy = document.createElement('div');
            copy.className = row.className.replace(/\b(pressing|swiping|reply-flash|selected|focused)\b/g, '');
            copy.setAttribute('aria-hidden', 'true');
            copy.appendChild(bubble.cloneNode(true));
            copy.querySelectorAll('button, a, [tabindex]').forEach((b) => { b.tabIndex = -1; });
            lift.appendChild(copy);
            holder.style.width = from.width + .5 + 'px';

            let mode = 'react', slot = 0, picker = null, closed = false;
            const chips = () => {
                const now = reactionOf(m, me()), five = quick();
                bar.innerHTML = five.map((e, i) => `<button type="button" class="chat-react${mode === 'edit' ? (i === slot ? ' slot on' : ' slot') : now === e ? ' on' : ''}" data-i="${i}" data-emoji="${escapeHtml(e)}" aria-label="${mode === 'edit' ? 'Change ' : 'React '}${escapeHtml(e)}" aria-pressed="${mode === 'edit' ? i === slot : now === e}"><span>${escapeHtml(e)}</span></button>`).join('') +
                    // Your own pick from "+" stays in view next to the five.
                    (mode !== 'edit' && now && !five.includes(now) ? `<button type="button" class="chat-react on" data-emoji="${escapeHtml(now)}" aria-label="Remove ${escapeHtml(now)}" aria-pressed="true"><span>${escapeHtml(now)}</span></button>` : '') +
                    (mode === 'edit' ? `<button type="button" class="chat-react tool done" data-bar="done" aria-label="Done">${ICONS.check}</button>` :
                        `<button type="button" class="chat-react tool${mode === 'more' ? ' on' : ''}" data-bar="more" aria-label="More emojis">${ICONS.plus}</button><button type="button" class="chat-react tool small" data-bar="edit" aria-label="Change your five quick reactions">${ICONS.edit}</button>`);
            };
            if (bar) chips();

            /* Where everything sits, always inside the visible screen. */
            const bounds = () => {
                const vv = window.visualViewport, top = vv ? vv.offsetTop : 0, h = vv ? vv.height : innerHeight;
                return { top: top + 12, bottom: top + h - 12, left: 10, right: innerWidth - 10 };
            };
            let spot = null;
            function place(instant) {
                const b = bounds(), gap = 10, low = row.classList.contains('has-reaction') && !holder.classList.contains('cut') ? 22 : gap, barH = barWrap ? barWrap.offsetHeight : 0;
                card.style.maxHeight = Math.max(170, b.bottom - b.top - barH - gap * 2 - 64) + 'px';
                const menuH = menu.offsetHeight, room = b.bottom - b.top - barH - menuH - gap - low;
                const msgH = Math.min(from.height, Math.max(54, room));
                holder.classList.toggle('cut', msgH < from.height - 2);
                holder.style.height = msgH + 'px';
                const y = Math.max(b.top + (barH ? barH + gap : 0), Math.min(from.top, b.bottom - menuH - low - msgH));
                const side = (w) => Math.max(b.left, Math.min(mine ? from.right - w : from.left, b.right - w));
                const set = (n, x, yy) => { n.style.transition = instant ? 'none' : ''; n.style.transform = `translate(${x}px, ${yy}px)`; };
                set(holder, from.left, y);
                if (barWrap) set(barWrap, side(barWrap.offsetWidth), y - gap - barH);
                set(menu, side(menu.offsetWidth), y + msgH + low);
                spot = { y, msgH };
            }
            const clip = panel.getBoundingClientRect(), whole = small() || isFull();
            if (!whole) Object.assign(back.style, { left: clip.left + 'px', top: clip.top + 'px', width: clip.width + 'px', height: clip.height + 'px', borderRadius: getComputedStyle(panel).borderRadius });
            else Object.assign(back.style, { inset: '0' });

            // Next to the chat, not on <body>, so the lock screen covers it too.
            panel.parentElement.appendChild(el);
            row.classList.add('focused');
            row.classList.remove('pressing');
            place(true);
            holder.style.transform = `translate(${from.left}px, ${from.top}px)`;
            holder.style.height = from.height + 'px';
            void el.offsetWidth;
            holder.style.transition = '';
            holder.style.transform = `translate(${from.left}px, ${spot.y}px)`;
            holder.style.height = spot.msgH + 'px';
            animate(back, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' });
            animate(lift, [{ transform: 'scale(.955)' }, { transform: 'scale(1)' }], { duration: 480, easing: EASE.spring });
            if (bar) {
                animate(bar, [{ transform: 'scale(.3) translateY(24px)', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'none', opacity: 1 }], { duration: 480, easing: EASE.spring });
                [...bar.children].forEach((b, i) => animate(b, [{ transform: 'translateY(18px) scale(.2)', opacity: 0 }, { opacity: 1, offset: .4 }, { transform: 'none', opacity: 1 }],
                    { duration: 460, delay: 45 + i * 28, easing: EASE.spring, fill: 'backwards' }));
            }
            animate(card, [{ transform: 'scale(.55) translateY(-18px)', opacity: 0 }, { opacity: 1, offset: .3 }, { transform: 'none', opacity: 1 }], { duration: 440, delay: 40, easing: EASE.soft, fill: 'backwards' });

            const relayout = () => place(true);
            if (window.visualViewport) window.visualViewport.addEventListener('resize', relayout);

            /* Swap the options for the emoji grid, or back. */
            function setMode(next) {
                mode = next;
                chips();
                const actions = card.querySelector('.chat-focus-actions'), when = card.querySelector('.chat-focus-when');
                if (picker) { picker.remove(); picker = null; }
                const pick = next !== 'react';
                actions.classList.toggle('hidden', pick);
                when.classList.toggle('hidden', pick);
                card.classList.toggle('picking', pick);
                if (pick) {
                    picker = document.createElement('div');
                    if (next === 'edit') {
                        const tip = document.createElement('p');
                        tip.className = 'chat-focus-tip';
                        tip.textContent = 'Tap one of your five above, then the emoji you want there.';
                        picker.appendChild(tip);
                    }
                    picker.appendChild(K.emojiPanel(recent(), (emoji, btn) => {
                        if (mode === 'more') { choose(emoji, btn); return; }
                        const five = quick(), had = five.indexOf(emoji);
                        if (had !== -1) five[had] = five[slot];           // already one of the five: swap places
                        five[slot] = emoji;
                        store.set(KEYS.quick, JSON.stringify(five));
                        const changed = slot;
                        slot = (slot + 1) % 5;
                        chips();
                        haptic(8);
                        animate(bar.children[changed].firstElementChild, [{ transform: 'scale(.2) rotate(-25deg)' }, { transform: 'none' }], { duration: 480, easing: EASE.spring });
                    }));
                    card.insertBefore(picker, card.firstChild);
                    animate(picker, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: EASE.soft });
                }
                place(false);
                [...bar.querySelectorAll('.tool')].forEach((b) => animate(b, [{ transform: 'scale(.4)' }, { transform: 'none' }], { duration: 380, easing: EASE.spring }));
            }
            /* The emoji you tap flies onto the message. */
            function choose(emoji, btn) {
                const adding = reactionOf(m, me()) !== emoji, start = btn.getBoundingClientRect();
                haptic(12);
                closeLayer('focus');
                react(m, emoji);
                const chip = adding && row.querySelector('.chat-bubble-reaction');
                if (!chip || K.isCalm()) return;
                const end = chip.getBoundingClientRect(), fly = document.createElement('div');
                fly.className = 'chat-fly';
                fly.textContent = emoji;
                document.body.appendChild(fly);
                chip.style.opacity = '0';
                const sx = start.left + start.width / 2, sy = start.top + start.height / 2, ex = end.left + end.width / 2, ey = end.top + end.height / 2;
                const at = (x, y, s) => `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${s})`;
                animate(fly, [{ transform: at(sx, sy, 1.25) }, { transform: at((sx + ex) / 2, Math.min(sy, ey) - 34, 1.6), offset: .45 }, { transform: at(ex, ey, .6) }], { duration: 430, easing: 'cubic-bezier(.45,.05,.35,1)' })
                    .then(() => {
                        fly.remove();
                        chip.style.opacity = '';
                        animate(chip, [{ transform: 'scale(1.6)' }, { transform: 'scale(1)' }], { duration: 460, easing: EASE.spring });
                    });
            }
            function finish() {
                if (closed) return;
                closed = true;
                el.style.pointerEvents = 'none';
                if (window.visualViewport) window.visualViewport.removeEventListener('resize', relayout);
                const to = row.isConnected ? trueRect() : from;
                holder.classList.add('returning');
                holder.style.transform = `translate(${to.left}px, ${to.top}px)`;
                holder.style.height = to.height + 'px';
                const out = { duration: 170, easing: EASE.out, fill: 'forwards' };
                if (bar) animate(bar, [{ transform: 'none', opacity: 1 }, { transform: 'scale(.6) translateY(14px)', opacity: 0 }], out);
                animate(card, [{ transform: 'none', opacity: 1 }, { transform: 'scale(.8) translateY(-10px)', opacity: 0 }], out);
                animate(back, [{ opacity: 1 }, { opacity: 0 }], { duration: 230, fill: 'forwards' });
                // The real message shows again at once and is drawn before its copy
                // goes. (It used to fade in from nothing, which looked like a blink.)
                const end = () => {
                    const real = row.querySelector('.chat-bubble');
                    if (real) real.style.transition = 'none';
                    row.classList.remove('focused');
                    void row.offsetWidth;
                    requestAnimationFrame(() => requestAnimationFrame(() => { el.remove(); if (real) real.style.transition = ''; }));
                };
                if (K.isCalm()) end(); else setTimeout(end, 235);
            }
            pushLayer('focus', finish);

            // The finger that opened this is still down; only listen to taps
            // that begin here (keyboard presses always count).
            let armed = false;
            el.addEventListener('pointerdown', () => { armed = true; });
            el.addEventListener('contextmenu', (e) => e.preventDefault());
            // The finger is still down when this opens, so the phone's own long
            // press goes looking for a word to select. Give it none.
            el.addEventListener('selectstart', (e) => { if (!e.target.closest || !e.target.closest('input, textarea')) e.preventDefault(); });
            window.getSelection()?.removeAllRanges();
            el.addEventListener('click', (e) => {
                if (!armed && e.detail !== 0) return;
                const b = e.target.closest('button');
                if (!b || copy.contains(b)) { if (!e.target.closest('.chat-focus-card, .chat-react-bar')) closeLayer('focus'); return; }
                if (b.dataset.bar === 'more') { setMode(mode === 'more' ? 'react' : 'more'); return; }
                if (b.dataset.bar === 'edit') { slot = 0; setMode('edit'); return; }
                if (b.dataset.bar === 'done') { setMode('react'); return; }
                if (b.classList.contains('chat-react')) {
                    if (mode === 'edit') { slot = +b.dataset.i; chips(); animate(bar.children[slot], [{ transform: 'scale(.8)' }, { transform: 'none' }], { duration: 360, easing: EASE.spring }); }
                    else choose(b.dataset.emoji, b);
                    return;
                }
                const act = b.dataset.act;
                if (!act) return;
                closeLayer('focus');
                if (act === 'reply') startReply(m);
                else if (act === 'copy') copyText(m.content_text);
                else if (act === 'edit') startEdit(m);
                else if (act === 'pin') togglePin(m);
                else if (act === 'select') selectMode(true, m.key);
                else if (act === 'retry') retry(m);
                else if (act === 'save') photoUrl(m).then((u) => K.savePhoto(u, photoName(m))).then(() => toast('Photo saved ♡'), () => toast('Couldn\'t save that photo.', { type: 'error' }));
                else if (act === 'delete-me') deleteFor([m], false);
                else if (act === 'delete-all') deleteFor([m], true);
            });
            el.tabIndex = -1;
            el.focus({ preventScroll: true });
        }
        const photoName = (m) => `our-photo-${String(m.created_at).slice(0, 10)}.jpg`;

        /* ── Touching messages ── */
        let hold = null, quietClick = 0, lastTap = { key: null, at: 0 }, tapTimer = null;
        const letGo = () => { if (hold) { clearTimeout(hold.timer); hold.row.classList.remove('pressing'); } };
        list.addEventListener('pointerdown', (e) => {
            const row = e.target.closest('.chat-bubble-row');
            if (!row || selecting || e.pointerType === 'mouse' || !e.isPrimary) return;
            letGo();
            hold = { row, x: e.clientX, y: e.clientY, id: e.pointerId, swipe: false, dx: 0, still: true,
                content: row.querySelector('.chat-bubble-content'), icon: row.querySelector('.chat-swipe-reply-icon'), noSwipe: !!e.target.closest('.chat-voice-wave') };
            if (e.target.closest('.chat-bubble')) row.classList.add('pressing');
            const mine = hold;
            hold.timer = setTimeout(() => {
                if (hold !== mine) return;
                hold = null;
                quietClick = Date.now() + 900;
                haptic(15);
                openFocus(row);
            }, 360);
        });
        list.addEventListener('pointermove', (e) => {
            if (!hold || e.pointerId !== hold.id) return;
            const dx = e.clientX - hold.x, dy = e.clientY - hold.y;
            if (hold.still && Math.hypot(dx, dy) > 9) { hold.still = false; letGo(); }
            if (!hold.swipe) {
                if (hold.noSwipe || hold.still || Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
                hold.swipe = true;
                hold.row.classList.add('swiping');
                try { list.setPointerCapture(e.pointerId); } catch (err) {}
            }
            const raw = Math.max(0, dx - 10), pull = raw < 60 ? raw : 60 + (raw - 60) * .25;
            if (hold.dx < 56 && raw >= 56) haptic(10);
            hold.dx = raw;
            hold.content.style.transform = `translateX(${pull}px)`;
            const p = Math.min(1, raw / 56);
            hold.icon.style.opacity = String(p);
            hold.icon.style.transform = `translateY(-50%) scale(${.5 + p * .5})`;
        });
        const release = (e) => {
            if (!hold || e.pointerId !== hold.id) return;
            const h = hold;
            letGo();
            hold = null;
            if (!h.swipe) return;
            quietClick = Date.now() + 350;
            const at = h.content.style.transform;
            h.row.classList.remove('swiping');
            h.content.style.transform = '';
            h.icon.style.opacity = h.icon.style.transform = '';
            animate(h.content, [{ transform: at }, { transform: 'none' }], { duration: 420, easing: EASE.spring });
            const m = byKey(h.row.dataset.key);
            if (e.type === 'pointerup' && h.dx >= 56 && m && m.id != null) startReply(m);
        };
        list.addEventListener('pointerup', release);
        list.addEventListener('pointercancel', release);
        list.addEventListener('contextmenu', (e) => {
            const row = e.target.closest('.chat-bubble-row');
            if (!row) return;
            const mouse = e.pointerType === 'mouse' || (!e.pointerType && matchMedia('(pointer: fine)').matches);
            if (mouse && e.target.closest('a')) return;
            e.preventDefault();
            if (mouse && !selecting) openFocus(row);
        });
        list.addEventListener('click', (e) => {
            if (e.target.closest('[data-reload]')) { loadState = 'loading'; render({ quiet: true }); refresh(); return; }
            const row = e.target.closest('.chat-bubble-row');
            if (!row) return;
            if (Date.now() < quietClick) { e.preventDefault(); return; }
            const m = byKey(row.dataset.key);
            if (!m) return;
            if (selecting) {
                e.preventDefault();
                if (m.id == null) return;
                if (!selected.delete(m.key)) selected.add(m.key);
                if (!selected.size) selectMode(false); else paintSelection();
                return;
            }
            if (e.target.closest('a')) return;
            if (e.target.closest('.chat-hover-btn, .chat-bubble-reaction')) { openFocus(row); return; }
            if (m.state === 'failed' || (m.state === 'waiting' && e.target.closest('[data-retry]'))) { retry(m); return; }
            const quote = e.target.closest('[data-jump]');
            if (quote) { jumpTo(Number(quote.dataset.jump)); return; }
            if (!e.target.closest('.chat-bubble')) return;
            const now = Date.now();
            if (lastTap.key === m.key && now - lastTap.at < 300) {
                clearTimeout(tapTimer);
                lastTap = { key: null, at: 0 };
                if (m.id == null) return;
                const sel = window.getSelection && window.getSelection();
                if (sel) sel.removeAllRanges();
                haptic(12);
                K.heartPop(row.querySelector('.chat-bubble'));
                if (reactionOf(m, me()) !== '❤️') react(m, '❤️');
                return;
            }
            lastTap = { key: m.key, at: now };
            const pic = e.target.closest('.chat-photo');
            // Wait a moment, in case this is the first half of a double tap.
            if (pic && !pic.classList.contains('gone')) { clearTimeout(tapTimer); tapTimer = setTimeout(() => showPhoto(m, pic), 260); }
        });
        list.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            const pic = e.target.closest('.chat-photo');
            if (pic) { e.preventDefault(); const m = byKey(pic.closest('.chat-bubble-row').dataset.key); if (m) showPhoto(m, pic); }
        });
        async function showPhoto(m, pic) {
            const src = await photoUrl(m);
            if (!src || !open || layers.some((l) => l.name === 'viewer')) return;
            const viewer = K.openPhotoViewer({ src, from: pic, host: panel.parentElement, name: photoName(m), onMessage: (t, bad) => toast(t, bad ? { type: 'error' } : undefined),
                onClosed: () => { const i = layers.findIndex((l) => l.name === 'viewer'); if (i !== -1) layers.splice(i, 1); } });
            pushLayer('viewer', () => viewer.close());
        }

        /* ══ The window itself ══
           Always opens as a pop-up: drag its top bar to move it, any edge
           or corner to resize it. The button at the top makes it fill the
           screen and brings it back. */
        const grips = $('chatGrips'), fullBtn = $('chatPanelExpand');
        const small = () => innerWidth <= 640;
        const isFull = () => panel.classList.contains('fullscreen');
        const minW = () => Math.min(small() ? 270 : 320, innerWidth - 24), minH = () => Math.min(small() ? 340 : 420, innerHeight - 24);
        // Where the window really is. Measuring it would be wrong while it
        // is still growing open.
        let frame = { left: 0, top: 0, w: 0, h: 0 };
        function setRect(l, t, w, h) {
            frame = { left: l, top: t, w, h };
            const at = { left: l + 'px', top: t + 'px', width: w + 'px', height: h + 'px' };
            Object.assign(panel.style, at);
            Object.assign(grips.style, at);
        }
        /* Keeps it on the screen, with room around it for the grips. */
        function clamp(r) {
            const safe = getComputedStyle(grips), top = 12 + (parseFloat(safe.paddingTop) || 0), low = 12 + (parseFloat(safe.paddingBottom) || 0);
            const w = Math.max(minW(), Math.min(r.w, innerWidth - 24)), h = Math.max(minH(), Math.min(r.h, innerHeight - top - low));
            return { w, h, left: Math.max(12, Math.min(r.left, innerWidth - w - 12)), top: Math.max(top, Math.min(r.top, innerHeight - h - low)) };
        }
        const applyRect = (r) => { const c = clamp(r); setRect(c.left, c.top, c.w, c.h); return c; };
        function saveRect() {
            if (panel.classList.contains('keyboard')) return;      // squeezed by the keyboard, not a size you chose
            store.set(KEYS.rect, JSON.stringify(frame));
        }
        function homeRect() {
            const s = store.json(KEYS.rect);
            if (s && ['left', 'top', 'w', 'h'].every((k) => typeof s[k] === 'number')) return s;
            const w = Math.min(400, innerWidth - 32), h = Math.min(660, innerHeight * (small() ? .76 : .82)), m = Math.max(16, innerWidth * .04);
            return { w, h, top: (innerHeight - h) / 2, left: d.fabBtn.dataset.side === 'right' ? innerWidth - w - m : m };
        }
        /* Fits the panel to the screen, and to what the keyboard leaves of it. */
        function fit() {
            if (!open || move || sizing) return;
            const vv = window.visualViewport, h = vv ? vv.height : innerHeight, top = vv ? vv.offsetTop : 0, keys = h < innerHeight - 80;
            panel.classList.toggle('keyboard', keys);
            if (isFull()) setRect(0, top, innerWidth, h);
            else if (keys) {                                       // slide up out of the keyboard's way
                const r = clamp(homeRect()), hh = Math.min(r.h, h - 24);
                setRect(r.left, Math.max(top + 12, Math.min(r.top, top + h - hh - 12)), r.w, hh);
            } else applyRect(homeRect());
            if (following()) toEnd();
        }
        if (window.visualViewport) { window.visualViewport.addEventListener('resize', fit); window.visualViewport.addEventListener('scroll', fit); }
        window.addEventListener('resize', fit);
        // A taller typing box, or a photo or font that finishes loading, must
        // not hide the last message.
        const sizes = new ResizeObserver(() => { if (open && Date.now() > settling && following()) toEnd(); });
        sizes.observe(list);
        sizes.observe(inner);

        function setFull(full) {
            panel.classList.toggle('fullscreen', full);
            const label = full ? 'Back to a small window' : 'Full screen';
            fullBtn.setAttribute('aria-label', label);
            fullBtn.title = label;
        }
        function toggleFull() {
            const a = panel.getBoundingClientRect();
            panel.style.transform = '';
            setFull(!isFull());
            fit();
            const b = panel.getBoundingClientRect();
            animate(panel, [{ transformOrigin: '0 0', transform: `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / b.width}, ${a.height / b.height})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 380, easing: EASE.out });
            if (!isFull()) animate(grips, [{ opacity: 0 }, { opacity: 0, offset: .6 }, { opacity: 1 }], { duration: 480 });
        }
        fullBtn.addEventListener('click', toggleFull);

        /* Moving. In full screen, pulling the top bar down brings the
           small window back. */
        let dragEnded = 0;
        const bar = panel.querySelector('.chat-panel-header');
        function startMove(e) {
            if (e.button > 0 || !e.isPrimary || e.target.closest('.chat-icon-btn')) return;
            move = { ...frame, id: e.pointerId, x: e.clientX, y: e.clientY, dy: 0, on: false, full: isFull(), el: e.currentTarget };
        }
        function doMove(e) {
            if (!move || e.pointerId !== move.id) return;
            const dx = e.clientX - move.x, dy = e.clientY - move.y;
            if (!move.on) {
                if (Math.hypot(dx, dy) < 6) return;                // still just a tap
                move.on = true;
                closeLayer('menu');
                try { move.el.setPointerCapture(e.pointerId); } catch (err) {}
            }
            if (move.full) { move.dy = Math.max(0, dy); panel.style.transform = `translateY(${move.dy}px)`; }
            else applyRect({ ...move, left: move.left + dx, top: move.top + dy });
        }
        function endMove(e) {
            if (!move || e.pointerId !== move.id) return;
            const was = move;
            move = null;
            if (!was.on) return;
            dragEnded = Date.now();
            if (!was.full) { saveRect(); fit(); return; }
            if (was.dy > 90) { toggleFull(); return; }
            panel.style.transform = '';
            animate(panel, [{ transform: `translateY(${was.dy}px)` }, { transform: 'none' }], { duration: 340, easing: EASE.soft });
        }
        [bar, $('chatPanelDragHandle')].forEach((el) => {
            el.addEventListener('pointerdown', startMove);
            el.addEventListener('pointermove', doMove);
            el.addEventListener('pointerup', endMove);
            el.addEventListener('pointercancel', endMove);
        });
        // Letting go after a drag is not a tap on the name.
        bar.addEventListener('click', (e) => { if (Date.now() - dragEnded < 300) { e.stopPropagation(); e.preventDefault(); } }, true);

        grips.querySelectorAll('.chat-grip').forEach((grip) => {
            const edge = grip.dataset.edge;
            grip.addEventListener('pointerdown', (e) => {
                if (e.button > 0 || !e.isPrimary) return;
                sizing = { x: e.clientX, y: e.clientY, l: frame.left, t: frame.top, w: frame.w, h: frame.h };
                grip.classList.add('active');
                haptic(6);
                try { grip.setPointerCapture(e.pointerId); } catch (err) {}
                e.preventDefault();
            });
            grip.addEventListener('pointermove', (e) => {
                if (!sizing || !grip.classList.contains('active')) return;
                const s = sizing, dx = e.clientX - s.x, dy = e.clientY - s.y;
                let { l, t, w, h } = s;
                // The opposite side stays put, also at the smallest size
                // and at the edge of the screen.
                if (edge.includes('e')) w = Math.max(minW(), Math.min(s.w + dx, innerWidth - 12 - l));
                if (edge.includes('s')) h = Math.max(minH(), Math.min(s.h + dy, innerHeight - 12 - t));
                if (edge.includes('w')) { w = Math.max(minW(), Math.min(s.w - dx, s.l + s.w - 12)); l = s.l + s.w - w; }
                if (edge.includes('n')) { h = Math.max(minH(), Math.min(s.h - dy, s.t + s.h - 12)); t = s.t + s.h - h; }
                applyRect({ left: l, top: t, w, h });
            });
            const done = () => {
                if (!grip.classList.contains('active')) return;
                grip.classList.remove('active');
                sizing = null;
                saveRect();
                fit();
            };
            grip.addEventListener('pointerup', done);
            grip.addEventListener('pointercancel', done);
        });

        /* Pinning the body is the only thing that reliably stops the page
           behind from scrolling on every phone. */
        let lockY = 0;
        function lockPage(on) {
            const b = document.body.style;
            if (on) {
                lockY = window.scrollY || 0;
                Object.assign(b, { position: 'fixed', top: -lockY + 'px', left: '0', right: '0', width: '100%', overflow: 'hidden' });
            } else {
                Object.assign(b, { position: '', top: '', left: '', right: '', width: '', overflow: '' });
                window.scrollTo(0, lockY);
            }
        }
        let showing = 0;
        function show() {
            if (open) return;
            // "Just Us" is open but still locked: no chat until it's unlocked.
            if (document.body.classList.contains('secure-locked')) { d.showToast('Unlock Just Us first, then you can chat here.'); return; }
            open = true;
            showing++;
            panel.getAnimations && panel.getAnimations().forEach((a) => a.cancel());
            setFull(false);
            panel.classList.remove('hidden');
            document.body.classList.add('chat-is-open');
            stick = true;
            newBelow = 0;
            lockPage(true);
            fit();
            paintContact();
            paintWallpaper();
            unread = null;
            noteUnread();
            render({ quiet: true, toBottom: true });
            if (unread) showUnread();
            const f = d.fabBtn.getBoundingClientRect(), p = panel.getBoundingClientRect();
            const org = `${Math.max(-40, Math.min(p.width + 40, f.left + f.width / 2 - p.left))}px ${Math.max(0, Math.min(p.height, f.top + f.height / 2 - p.top))}px`;
            animate(panel, [{ transformOrigin: org, transform: 'scale(.25)', opacity: 0 }, { opacity: 1, offset: .35 }, { transformOrigin: org, transform: 'none', opacity: 1 }], { duration: 460, easing: EASE.soft });
            grips.classList.remove('off');
            animate(grips, [{ opacity: 0 }, { opacity: 0, offset: .6 }, { opacity: 1 }], { duration: 620 });
            if (loadState !== 'ready') { refresh().then(restoreQueue); } else markSeen();
            goLive();
            updatePresence();
            d.openBackable('chat', onBack);
            if (matchMedia('(hover: hover) and (pointer: fine)').matches) input.focus({ preventScroll: true });
            if (loadState === 'ready') offerDayCard(); else if (refreshing) refreshing.then(() => { if (open && loadState === 'ready') offerDayCard(); });
        }
        /* Back button: first close whatever is on top, then the chat. */
        function onBack() {
            if (closeTop()) { d.openBackable('chat', onBack); return; }
            hide();
        }
        function requestClose() {
            if (!open) return;
            while (layers.length) layers.pop().close();
            if (selecting) selectMode(false);
            if (searching) closeSearch();
            d.backableClose('chat');
        }
        function hide() {
            if (!open) return;
            open = false;
            const token = ++showing;
            stopTyping();
            if (recorder && recorder.isRecording()) recorder.stop();   // kept, ready to send next time
            voiceEls.forEach((v) => v.stopVoice());
            if (panel.contains(document.activeElement)) document.activeElement.blur();
            hideDayCard();
            unread = null;
            lockPage(false);
            document.body.classList.remove('chat-is-open');
            grips.classList.add('off');
            move = sizing = null;
            typingRow.classList.remove('visible');
            animate(panel, [{ transform: 'none', opacity: 1 }, { transform: 'scale(.9) translateY(14px)', opacity: 0 }], { duration: 190, easing: EASE.out, fill: 'forwards' }).then(() => {
                if (token !== showing) return;                    // opened again meanwhile
                panel.classList.add('hidden');
                panel.getAnimations && panel.getAnimations().forEach((a) => a.cancel());
            });
        }
        $('chatPanelClose').addEventListener('click', () => requestClose());
        document.addEventListener('keydown', (e) => {
            if (e.key !== 'Escape' || !open || e.defaultPrevented) return;
            if (!closeTop()) requestClose();
        });
        // Just Us locked itself again: close the chat, stay on its lock screen.
        document.addEventListener('olu:justus-locked', requestClose);
        /* A tap outside closes the chat and does nothing else. It never
           reaches what is underneath, so it can't close, open or change
           anything in the section below. */
        document.addEventListener('click', (e) => {
            if (!open || layers.length || isFull() || Date.now() < quietClick || Date.now() - dragEnded < 300) return;
            const t = e.target, dock = $('navDockChat');
            if (panel.contains(t) || grips.contains(t) || d.fabBtn.contains(t) || (dock && dock.contains(t))) return;
            if (t.closest && t.closest('.chat-focus, .chat-viewer, .toast-container, .expanded-player-overlay')) return;
            e.preventDefault();
            e.stopPropagation();
            requestClose();
        }, true);

        /* ── Who's here ── */
        let lastSeenAsk = 0;
        async function updatePresence() {
            const { online, activity } = d.partner(), typingNow = open && online && activity === TYPING;
            if (typingRow.classList.contains('visible') !== typingNow) {
                const at = following();
                typingRow.classList.toggle('visible', typingNow);
                if (typingNow) animate(typingRow, [{ transform: 'scale(.5)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: EASE.spring });
                if (at) toEnd();       // only follow if you were already at the end
            }
            const line = $('chatPresence');
            panel.classList.toggle('partner-here', online);
            const ask = ++lastSeenAsk;
            if (online) { line.textContent = activity ? activity[0].toUpperCase() + activity.slice(1) : 'Here now'; return; }
            const away = 'Not here right now';
            if (!sb || !open) { if (!line.textContent) line.textContent = away; return; }
            try {
                const { data } = await sb.from(d.lastSeenTable).select('last_seen').eq('identity', d.otherAuthorNum()).maybeSingle();
                if (ask === lastSeenAsk) line.textContent = data && data.last_seen ? `Last here ${d.timeAgoShort(data.last_seen)}` : away;
            } catch (err) { if (ask === lastSeenAsk) line.textContent = away; }
        }

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) { finishDeletes(); return; }
            // Phones freeze the live connection in the background; catch up.
            if (started && d.getIdentity()) { refresh().then(() => { markSeen(); pump(); }); }
        });

        paintContact();
        paintWallpaper();
        paintComposer();
        /* a line sent from elsewhere on the page, like the diary */
        window.oluChatSay = async (text) => { if (!sb || !vaultReady() || !d.getIdentity()) throw new Error('The chat is not ready'); const it = post({ text }); render(); await sendAll([it]); };
        return { open: show, close: requestClose, isOpen: () => open, updatePresence,
            start: () => { refresh().then(restoreQueue); goLive(); } };
    };
})();
