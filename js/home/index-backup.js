/* ─── Backup: everything the two of you made, in one file ───
   Opens every photo, voice and note with the site's own key, on this device,
   and puts them in a zip as normal files with an album page that works
   without internet. Nothing is sent anywhere.

   What is still a secret stays one: letters and drawings waiting for their
   day, surprises, diary pages under a passcode. Just Us is never in it.
   Anything that could not be copied is counted and named, never skipped quietly. */
window.createOluBackup = function createOluBackup(d) {
    'use strict';
    const { supabase: sb, showToast, haptic } = d, $ = (id) => document.getElementById(id), STAMP = 'oluBackupLast';
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const within = (ms, p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('It took too long')), ms))]);
    const check = ({ data, error }) => { if (error) throw Object.assign(new Error(error.message || 'failed'), { code: error.code }); return data; };
    const who = (a) => (a === 2 || a === '2' || a === 'M' ? 'M' : 'J'), me = () => (Number(d.getIdentity()) === 2 ? 2 : 1), seenKey = () => (me() === 2 ? 'seen_by_m' : 'seen_by_j');
    const pad = (n) => String(n).padStart(2, '0'), dayOf = (t) => { const x = new Date(t); return isNaN(x) ? '' : `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
    const nice = (t) => { const x = new Date(/^\d{4}-\d\d-\d\d$/.test(t) ? t + 'T12:00' : t); return isNaN(x) ? '' : x.toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }); };
    const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;

    /* ══ The zip ══ files are stored as they are: photos do not get smaller */
    const TABLE32 = (() => { const t = new Uint32Array(256); for (let i = 0; i < 256; i++) { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
    const crc32 = (u) => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = TABLE32[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
    function zipper() {
        const parts = [], index = [], now = new Date(), time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate(); let at = 0;
        const head = (sig, size, fill) => { const b = new DataView(new ArrayBuffer(size)); b.setUint32(0, sig, true); fill(b); return new Uint8Array(b.buffer); };
        const common = (b, o, f) => { b.setUint16(o, 20, true); b.setUint16(o + 2, 0x0800, true); b.setUint16(o + 6, time, true); b.setUint16(o + 8, date, true); b.setUint32(o + 10, f.crc, true); b.setUint32(o + 14, f.size, true); b.setUint32(o + 18, f.size, true); b.setUint16(o + 22, f.name.length, true); };
        return {
            add(name, u) {
                const f = { name: new TextEncoder().encode(name), crc: crc32(u), size: u.length, at }, h = head(0x04034b50, 30, (b) => common(b, 4, f));
                parts.push(h, f.name, new Blob([u])); index.push(f); at += 30 + f.name.length + u.length;      // a Blob, so the browser may move it out of memory
            },
            finish() {
                const from = at, dir = []; for (const f of index) { dir.push(head(0x02014b50, 46, (b) => { b.setUint16(4, 20, true); common(b, 6, f); b.setUint32(42, f.at, true); }), f.name); at += 46 + f.name.length; }
                const end = head(0x06054b50, 22, (b) => { b.setUint16(8, index.length, true); b.setUint16(10, index.length, true); b.setUint32(12, at - from, true); b.setUint32(16, from, true); });
                return new Blob([...parts, ...dir, end], { type: 'application/zip' });
            }
        };
    }

    /* ══ What a file really is, from its first bytes ══ */
    function kindOf(u, hint) {
        const s = (a, b) => String.fromCharCode(...u.subarray(a, b));
        if (u[0] === 0xFF && u[1] === 0xD8) return 'jpg'; if (s(0, 4) === '\x89PNG') return 'png'; if (s(0, 4) === 'GIF8') return 'gif';
        if (s(0, 4) === 'RIFF') return s(8, 12) === 'WEBP' ? 'webp' : 'wav';
        if (s(4, 8) === 'ftyp') { const b = s(8, 12); return /hei|hev|mif1|msf1/.test(b) ? 'heic' : /avif/.test(b) ? 'avif' : hint === 'voice' || /M4A/.test(b) ? 'm4a' : 'mp4'; }
        if (u[0] === 0x1A && u[1] === 0x45 && u[2] === 0xDF) return 'webm'; if (s(0, 4) === 'OggS') return 'ogg'; if (s(0, 3) === 'ID3' || (u[0] === 0xFF && (u[1] & 0xE0) === 0xE0)) return 'mp3'; if (/^\s*(<\?xml|<svg)/.test(s(0, 60))) return 'svg'; return '';
    }
    const nameFor = (s) => String(s || '').normalize('NFC').replace(/[\u0000-\u001f<>:"/\\|?*\u007f-\u009f\u200e\u200f\u202a-\u202e]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 48).replace(/[\ud800-\udbff]$/, '').replace(/[. ]+$/, '');

    /* ══ Reading ══ */
    const SCRAMBLED = /^[A-Za-z0-9+/]{38,}={0,2}$/;
    /* one job: rows, files and what went wrong, until it is done or stopped */
    function job(step) {
        const files = [], names = new Set(), failed = [], secret = [], plain = {}, gone = []; let stopped = false, unread = 0;
        const go = () => { if (stopped) throw Object.assign(new Error('stopped'), { stopped: true }); };
        async function words(v) {
            if (typeof v === 'string') { const t = await window.resolveDecryptedText(v); if (t === v && v.length % 4 === 0 && SCRAMBLED.test(v)) { unread++; return '(this could not be read)'; } return t; }
            if (Array.isArray(v)) return Promise.all(v.map(words)); if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = await words(v[k]); return o; } return v;
        }
        async function rows(table, what, order = 'id', narrow) {
            go(); try {
                const all = []; for (let at = 0; ; at += 1000) { let q = sb.from(table).select('*'); if (narrow) q = narrow(q); const l = check(await within(30000, q.order(order, { ascending: true }).range(at, at + 999))) || []; all.push(...l); if (l.length < 1000) break; }
                const out = []; for (const r of all) out.push(await words(r)); return out;
            } catch (e) { if (e.stopped) throw e; console.error('backup', table, e); gone.push(what); return []; }
        }
        /* asks for a file; it gets its name once it is here */
        function file(bucket, path, folder, base, hint) { if (!path) return null; const f = { bucket, path, folder, base: nameFor(base) || 'file', hint, name: null }; files.push(f); return f; }
        const keep = (k, l) => { if (l.length) plain[k] = l; return l; }, hold = (n, text) => { if (n) secret.push(text(n)); };
        async function bytes(f) {
            const url = check(await within(20000, sb.storage.from(f.bucket).createSignedUrl(f.path, 3600))).signedUrl, res = await within(120000, fetch(url)); if (!res.ok) throw new Error('file ' + res.status);
            const raw = new Uint8Array(await within(120000, res.arrayBuffer())); if (!raw.length) throw new Error('empty');
            let u = null; try { u = await window.vaultDecryptBytes(raw); } catch (e) { /* from before the site was scrambled */ }
            const ext = kindOf(u || raw, f.hint); if (!u && !ext) throw new Error('could not be opened');
            return [u || raw, ext || (/\.([a-z0-9]{2,5})$/i.exec(f.path) || [])[1] || 'bin'];
        }
        async function fetchFiles(zip) {
            let at = 0, done = 0, size = 0; step(0, files.length, 0);
            const one = async () => {
                while (at < files.length) {
                    go(); const f = files[at++]; let got = null, last = null; for (let i = 0; i < 2 && !got; i++) { go(); try { got = await bytes(f); } catch (e) { last = e; if (!i) await new Promise((r) => setTimeout(r, 700)); } }
                    go(); if (got) { let n = `${f.folder}/${f.base}.${got[1]}`; for (let k = 2; names.has(n.toLowerCase()); k++) n = `${f.folder}/${f.base} (${k}).${got[1]}`; names.add(n.toLowerCase()); zip.add(n, got[0]); f.name = n; f.ext = got[1]; size += got[0].length; } else { console.error('backup file', f.path, last); failed.push(f); }
                    step(++done, files.length, size);
                }
            };
            const l = await Promise.allSettled(Array.from({ length: 4 }, one)), bad = l.find((x) => x.status === 'rejected'); if (bad) throw bad.reason;
        }
        return { rows, file, keep, hold, words, go, fetchFiles, files, failed, secret, plain, gone, get unread() { return unread; }, stop() { stopped = true; } };
    }

    /* ══ Everything, as sections of the album ══ */
    async function gather(J) {
        const today = dayOf(new Date()), future = (r) => !!r.unlock_date && String(r.unlock_date).slice(0, 10) > today, theirs = (r) => who(r.author) !== who(me()), sealed = (r) => theirs(r) && !r[seenKey()], S = [];
        const voice = (r, key, folder, base) => J.file('voice-notes', r[key], 'Voices', base, 'voice'), section = (id, title, items, look = 'cards') => { if (items.length) S.push({ id, title, items, look }); };
        /* the answers under a card, from both of you */
        const answers = (r, base) => [['reply', 3 - r.author, 'reply_audio_path'], ['author_reply', r.author, 'author_reply_audio_path']].map(([k, a, v]) => ({ by: who(a), text: r[k], voice: voice(r, v, 0, `${base} - reply from ${who(a)}`) }))
            .concat([['reaction', 3 - r.author, 'reaction_audio_path'], ['author_reaction', r.author, 'author_reaction_audio_path']].map(([k, a, v]) => ({ by: who(a), text: r[k], voice: voice(r, v, 0, `${base} - reaction from ${who(a)}`) }))).filter((x) => x.text || x.voice);
        const settled = (l) => l.map((r) => ({ ...r, author: Number(r.author) === 2 ? 2 : 1 })), newest = (l, k = 'created_at') => l.sort((a, b) => String(b[k] || '').localeCompare(String(a[k] || '')));
        const only = (l, f, say) => { const out = l.filter((r) => !f(r)); J.hold(l.length - out.length, say); return out; };

        const mem = J.keep('memories', only(settled(await J.rows('memories', 'your photos')), (r) => (r.is_surprise && !r.is_revealed) || future(r), (n) => `${plural(n, 'photo')} still waiting as a surprise`));
        section('photos', 'Our photos', newest(mem).map((r) => { const b = `${dayOf(r.created_at)} ${r.caption || 'photo'}`; return { file: J.file('photos', r.image_path, 'Photos', b), date: r.date_label || nice(r.created_at), by: who(r.author), text: r.caption, voice: voice(r, 'voice_path', 0, `${b} - caption`), mood: r.mood, answers: answers(r, b), fav: r.is_favorite }; }), 'photos');
        const notes = J.keep('love_notes', only(settled(await J.rows('love_notes', 'your love notes')), (r) => future(r) || sealed(r), (n) => `${plural(n, 'love note')} not opened yet`));
        section('notes', 'Love notes', newest(notes).map((r) => { const b = `${dayOf(r.created_at)} note from ${who(r.author)}`; return { date: nice(r.created_at), by: who(r.author), text: String(r.message || '').replace(/^🎤\s*/, ''), voice: voice(r, 'audio_path', 0, b), answers: answers(r, b), fav: r.is_favorite }; }));
        const doo = J.keep('doodles', only(settled(await J.rows('doodles', 'your doodles')), (r) => future(r) || (r.unlock_date && sealed(r)), (n) => `${plural(n, 'doodle')} still waiting to be opened`));
        section('doodles', 'Doodles', newest(doo).map((r) => { const b = `${dayOf(r.created_at)} ${r.caption || 'doodle by ' + who(r.author)}`; return { file: J.file('doodles', r.storage_path, 'Doodles', b), date: nice(r.created_at), by: who(r.author), text: r.caption, voice: voice(r, 'voice_path', 0, `${b} - caption`), answers: answers(r, b), fav: r.favorite }; }), 'photos');
        const relay = await J.rows('relay_doodle_state', 'the drawing you pass back and forth'), rel = relay.filter((r) => r.storage_path); section('relay', 'The drawing you pass back and forth', rel.map((r) => ({ file: J.file('doodles', r.storage_path, 'Doodles', 'Passed back and forth'), date: nice(r.updated_at) })), 'photos');

        /* the diary of whoever is saving, and only pages that are not under a passcode */
        const L = who(me()), pages = (await J.rows('diary_entries', 'your diary', 'entry_date', (q) => q.eq('author', L))), LOCK = /olu-sealed-1\./, shut = (p) => !!(p.page_style && p.page_style.k) || LOCK.test(JSON.stringify([p.title, p.body, p.mood, p.text_blocks, p.images]));
        const open = J.keep('diary', only(pages, shut, (n) => `${plural(n, 'diary page')} locked with your passcode. Open the diary and save it as a PDF there`));
        section('diary', `${L}'s diary`, open.slice().reverse().map((p) => ({ date: nice(p.entry_date), title: p.title, text: [p.body, ...(p.text_blocks || []).map((t) => t.text)].filter(Boolean).join('\n\n'), files: (p.images || []).map((x) => { const path = typeof x === 'string' ? x : x.path; if (!path || /^https?:/.test(path)) return null; return J.file('diary-images', path, 'Diary', `${p.entry_date}${x.line ? ' ' + x.line : ''}`, /\/voice-/.test(path) ? 'voice' : ''); }).filter(Boolean) })));

        const week = Date.now() - 7 * 864e5, chat = J.keep('chat', (await J.rows('chat_messages', 'your chat', 'id', (q) => q.eq(me() === 2 ? 'deleted_for_m' : 'deleted_for_j', false))).filter((m) => m.pinned || +new Date(m.created_at) >= week));
        section('chat', 'Chat: this week and pinned', chat.map((m) => { const b = `${dayOf(m.created_at)} from ${who(m.sender)}`; return { by: who(m.sender), date: new Date(m.created_at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }), text: m.content_text, file: J.file('chat-images', m.image_path, 'Chat', b), voice: J.file('voice-notes', m.voice_path, 'Chat', b + ' voice', 'voice'), pinned: m.pinned }; }), 'chat');
        const wand = J.keep('magic_wand', settled(await J.rows('magic_wand_creations', 'your magic wand pictures'))); section('wand', 'Magic wand', newest(wand).map((r) => { const b = `${dayOf(r.created_at)} ${r.caption || 'magic wand'}`; return { file: J.file('magic-wand', r.media_path, 'Magic wand', b), date: nice(r.created_at), by: who(r.author), text: r.caption, voice: voice(r, 'voice_path', 0, `${b} - caption`), answers: answers(r, b) }; }), 'photos');
        const booth = J.keep('photo_booth', await J.rows('photobooth_captures', 'your photo booth pictures')); section('booth', 'Photo booth', newest(booth).map((r) => ({ file: J.file('photobooth', r.image_path, 'Photo booth', `${dayOf(r.created_at)} ${r.caption || 'photo booth'}`), date: nice(r.created_at), by: who(r.author), text: r.caption })), 'photos');
        const pic = J.keep('pictionary_album', await J.rows('pictionary_album', 'your Pictionary drawings')); section('pictionary', 'Pictionary drawings', newest(pic).map((r) => ({ file: J.file('pictionary-album', r.image_path, 'Pictionary', `${dayOf(r.created_at)} ${r.word || 'drawing'}`), date: nice(r.created_at), text: r.word })), 'photos');
        const wish = J.keep('wishes', await J.rows('bucket_list', 'your wishes', 'created_at')); section('wishes', 'Things to do together', wish.map((r) => ({ by: r.author && who(r.author), text: r.item, date: r.completed ? 'Done' + (r.completed_at ? ' on ' + nice(r.completed_at) : '') : 'Still to do' })), 'list');
        const cap = J.keep('time_capsules', only(await J.rows('time_capsules', 'your time capsules', 'unlock_date'), future, (n) => `${plural(n, 'time capsule')} waiting for the day`)); section('capsules', 'Time capsules', cap.map((r) => ({ by: who(r.author), date: `Written ${nice(r.created_at)}, opened ${nice(r.unlock_date)}`, text: r.message })));
        const special = J.keep('special_days', only(await J.rows('special_days', 'your special days', 'unlock_date'), future, (n) => `${plural(n, 'special day')} waiting for the date`)); section('special-days', 'Special days', special.map((r) => ({ by: who(r.author), title: `${r.emoji} ${r.title}`, date: nice(r.unlock_date + 'T00:00:00') + (r.every_year ? ', every year' : ''), text: [r.blurb, r.message].filter(Boolean).join('\n\n') })));
        /* the page of a day still to come stays a surprise here too */
        const opened = new Set(special.map((r) => 'day-' + r.id)), sheets = (await J.rows('special_pages', 'the words on your special pages', 'page')).filter((r) => !String(r.page).startsWith('day-') || opened.has(r.page)); J.keep('special_pages', sheets);
        /* the photos on the pages of the first two days, and on the days made on the site */
        const made = []; let gift = []; try { const M = window.SpecialPhotos; M.use(sb); const there = await M.have(); gift = M.LIST.filter((p) => there.has(p) && !p.includes('/display/')); } catch (e) { console.error('backup', e); J.gone.push('the photos of your special days'); }
        sheets.filter((r) => String(r.page).startsWith('day-')).forEach((r) => { const o = special.find((s) => 'day-' + s.id === r.page); try { JSON.parse(r.words).photos.forEach((x, i) => made.push({ text: x.cap || '', files: [J.file('special-day-photos', x.p, 'Special days', `${o.title} ${i + 1}`)] })); } catch (e) { J.gone.push(`the photos of "${o.title}"`); } });
        section('special-photos', 'Photos of our special days', made.concat(gift.length ? [{ text: '', files: gift.map((p) => J.file('special-day-photos', p, 'Special days', p.replace('/', ' ').replace(/\.\w+$/, ''))) }] : []));
        const fight = J.keep('fights', await J.rows('anger_log', 'your fights and make-ups')); section('fights', 'Fights, and making up', newest(fight).map((r) => { const o = r.who === 'M' ? 'J' : 'M', b = `${dayOf(r.created_at)} fight`; return { by: r.who, date: nice(r.created_at), text: r.reason, voice: voice(r, 'reason_audio_path', 0, b), answers: [{ by: o, text: r.cooldown_text, voice: voice(r, 'cooldown_audio_path', 0, b + ' - cooling down') }, { by: r.who, text: r.answer_text, voice: voice(r, 'answer_audio_path', 0, b + ' - answer') }].filter((x) => x.text || x.voice) }; }));
        const mood = J.keep('moods', await J.rows('daily_moods', 'your moods', 'mood_date')), months = new Map(); mood.forEach((r) => { const k = String(r.mood_date).slice(0, 7), day = +String(r.mood_date).slice(8, 10); if (!months.has(k)) months.set(k, new Map()); const m = months.get(k); m.set(day, { ...(m.get(day) || {}), [who(r.author)]: r.mood }); });
        section('moods', 'How we felt', [...months].reverse().map(([k, m]) => ({ month: new Date(k + '-15T12:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' }), days: [...m] })), 'moods');
        const lan = J.keep('lanterns', await J.rows('mom_lanterns', 'the lanterns', 'created_at')); section('lanterns', 'Lanterns', lan.map((r) => ({ by: who(r.author_num), date: nice(r.created_at), text: r.voice_path && /^🎙️ Voice message$/.test(r.body || '') ? '' : r.body, voice: J.file('mom-voices', r.voice_path, 'Voices', `${dayOf(r.created_at)} lantern`, 'voice') })));
        const book = J.keep('gallery_guestbook', await J.rows('gallery_guestbook', 'the gallery guestbook')); section('guestbook', 'Gallery guestbook', book.map((r) => ({ by: r.author && who(r.author), date: nice(r.created_at), text: r.message })));
        const [set] = await J.rows('site_settings', 'your site title and music'); if (set) {
            const theirsGlass = set[L === 'J' ? 'glass_notes_m' : 'glass_notes_j']; let n = 0; try { n = JSON.parse(theirsGlass || '[]').length; } catch (e) { /* nothing to count */ } J.hold(n, (x) => `${plural(x, 'note')} waiting for you behind the glass`);
            J.keep('site', [{ title: set.title, subtitle: set.subtitle, my_glass_notes: set[L === 'J' ? 'glass_notes_j' : 'glass_notes_m'] || null }]); if (set.music_path) section('music', 'Our music', [{ files: [J.file('site-music', set.music_path, 'Music', 'Our music', 'voice')], text: '' }]);
        }
        /* Our Little Board: a picture of each board, and everything of yours that is on it */
        const WHEN = (k) => { const d = new Date(`${k.slice(1)}${k[0] === 'm' ? '-01' : k[0] === 'y' ? '-01-01' : ''}T12:00`); return k[0] === 'y' ? k.slice(1) : k[0] === 'm' ? d.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) : 'Week of ' + nice(d); };
        const boards = []; for (const r of await J.rows('patchwork_boards', 'Our Little Board', 'key')) { let o = null; try { o = JSON.parse(r.doc); } catch (e) { J.gone.push(`Our Little Board "${WHEN(r.key)}"`); continue; } boards.push({ key: r.key, snap: r.snap_path, updated_at: r.updated_at, look: o.look, pieces: (o.it || []).filter((x) => !x.del) }); }
        J.keep('our_little_board', boards); section('our-little-board', 'Our Little Board', newest(boards, 'updated_at').map((b) => {
            const t = WHEN(b.key), f = b.snap ? J.file('patchwork', b.snap, 'Our Little Board', t) : null, words = b.pieces.map((x) => (x.k === 'list' ? (x.rows || []).map((l) => `${l[0] ? '\u2713' : '\u2022'} ${l[1]}`).join('\n') : x.k === 'photo' ? x.cap : /^(text|note)$/.test(x.k) ? x.s : '')).filter(Boolean).join('\n\n');
            return { file: f, title: t, text: words, files: b.pieces.filter((x) => x.p && !x.b).map((x) => J.file('patchwork', x.p, 'Our Little Board', `${t} ${x.k === 'voice' ? 'voice from ' + who(x.by) : x.cap || 'photo'}`, x.k === 'voice' ? 'voice' : '')) };
        }));
        /* the shelf of your own stickers */
        let mine = []; try { const { data, error } = await sb.storage.from('patchwork').list('stickers', { limit: 1000 }); if (error) throw error; mine = (data || []).filter((f) => /\.webp$/.test(f.name)); } catch (e) { J.gone.push('your own stickers'); }
        section('stickers', 'Our own stickers', mine.length ? [{ text: '', files: mine.map((f, i) => J.file('patchwork', 'stickers/' + f.name, 'Stickers', `sticker ${i + 1}`)) }] : []);
        /* the rest has no page of its own, only its data */
        for (const [t, k, what, order] of [['period_tracker', 'period_tracker', 'the period tracker'], ['signatures', 'signatures', 'your signatures', 'identity'], ['bts_collection', 'photo_cards', 'your photo cards'], ['game_scores', 'game_scores', 'your game scores'], ['air_hockey_scores', 'air_hockey', 'your air hockey scores'], ['tug_of_war_scores', 'tug_of_war', 'your tug of war scores'], ['pictionary_packs', 'pictionary_packs', 'your Pictionary packs'], ['love_language_results', 'love_languages', 'your love language results'], ['town_save', 'town', 'your town'], ['town_player', 'town_players', 'your things in the town', 'author'], ['town_ledger', 'town_coins', 'your town coins']]) J.keep(k, await J.rows(t, what, order || 'id'));
        return { S, title: (set && set.title) || 'Our Little Universe', sub: (set && set.subtitle) || '' };
    }

    /* ══ The album page: no scripts, no internet, only what is in the folder ══ */
    const link = (n) => n.split('/').map(encodeURIComponent).join('/'), text = (t) => (t ? `<p>${esc(t)}</p>` : '');
    const PIC = /^(jpg|png|gif|webp|svg|avif)$/;
    function shown(f, alt) {
        if (!f) return ''; if (!f.name) return '<div class="lost">This one could not be copied</div>'; const u = esc(link(f.name));
        if (f.hint === 'voice') return `<audio controls preload="none" src="${u}"></audio>`; if (PIC.test(f.ext)) return `<a class="pic" href="${u}"><img src="${u}" alt="${esc(alt || '')}" loading="lazy"></a>`; if (/^(mp4|webm)$/.test(f.ext)) return `<video controls preload="metadata" src="${u}"></video>`; return `<a class="other" href="${u}">Open this file (.${esc(f.ext)})</a>`;
    }
    function card(x) {
        const line = [x.by && `from ${x.by}`, x.date].filter(Boolean).map(esc).join(', ');
        return `<article>${shown(x.file, x.text)}${(x.files || []).map((f) => shown(f)).join('')}<div class="in">${x.title ? `<h3>${esc(x.title)}</h3>` : ''}${text(x.text)}${shown(x.voice)}${x.mood ? `<p class="soft">Mood: ${esc(x.mood)}</p>` : ''}${line ? `<p class="when">${line}${x.fav ? ' <b title="Favourite">♥</b>' : ''}</p>` : ''}${(x.answers || []).map((a) => `<div class="ans"><span>${esc(a.by)}</span><div>${text(a.text)}${shown(a.voice)}</div></div>`).join('')}</div></article>`;
    }
    const LOOK = {
        cards: (l) => `<div class="cards">${l.map(card).join('')}</div>`, photos: (l) => `<div class="cards pics">${l.map(card).join('')}</div>`, list: (l) => `<ul>${l.map((x) => `<li><span>${esc(x.text)}</span><small>${esc([x.by && 'from ' + x.by, x.date].filter(Boolean).join(', '))}</small></li>`).join('')}</ul>`,
        chat: (l) => `<div class="chat">${l.map((x) => `<div class="msg ${x.by}">${shown(x.file)}${text(x.text)}${shown(x.voice)}<small>${esc(x.by)}, ${esc(x.date)}${x.pinned ? ', pinned' : ''}</small></div>`).join('')}</div>`,
        moods: (l) => l.map((m) => `<h3>${esc(m.month)}</h3><div class="days">${m.days.map(([n, v]) => `<div><small>${n}</small>${v.J ? `<span title="J">${esc(v.J)}</span>` : ''}${v.M ? `<span title="M">${esc(v.M)}</span>` : ''}</div>`).join('')}</div>`).join('')
    };
    const CSS = `:root{--bg:#fbf3ea;--card:#fffdf9;--ink:#523e32;--soft:#806a5b;--line:#eadccc;--rose:#a9505f;--wash:#f6e4e0;color-scheme:light dark}@media(prefers-color-scheme:dark){:root{--bg:#211b20;--card:#2c252a;--ink:#f3e9e6;--soft:#c3b1ae;--line:#41363b;--rose:#eba3ac;--wash:#3d2c32}}*{box-sizing:border-box}html{scroll-behavior:smooth;scroll-padding-top:70px}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 Quicksand,"Segoe UI",system-ui,sans-serif}header{padding:clamp(48px,10vw,110px) 22px 34px;text-align:center}h1,h2{font-family:Caveat,"Segoe Print","Bradley Hand",Georgia,serif;font-weight:600;line-height:1.15;text-wrap:balance}h1{margin:0;font-size:clamp(2.4rem,8vw,4.6rem);color:var(--rose)}header p{margin:.7em auto 0;max-width:34em;color:var(--soft)}nav{position:sticky;top:0;z-index:2;display:flex;gap:6px;padding:9px max(18px,calc(50vw - 560px));overflow-x:auto;background:var(--bg);border-bottom:1px solid var(--line);scrollbar-width:none}nav a{flex:none;padding:9px 14px;border-radius:20px;color:var(--ink);text-decoration:none;font-weight:600;font-size:.92rem}nav a:hover,nav a:focus-visible{background:var(--wash)}nav small{color:var(--soft)}section{max-width:1160px;margin:0 auto;padding:52px 20px 8px}h2{margin:0 0 20px;font-size:2.1rem}h3{margin:18px 0 8px;font-size:1.05rem}.cards{columns:300px;column-gap:18px}article{break-inside:avoid;margin:0 0 18px;border:1px solid var(--line);border-radius:14px;background:var(--card);overflow:hidden}.pics{columns:230px}.pic{display:block}.pic img,video{display:block;width:100%;height:auto}.in{padding:14px 16px 15px}.in p{margin:0 0 8px;white-space:pre-wrap;overflow-wrap:anywhere}.in h3{margin:0 0 6px}.when,.soft,small{color:var(--soft);font-size:.86rem}.in .when{margin:0}.when b{color:var(--rose)}audio{display:block;width:100%;height:38px;margin:6px 0 10px}.ans{display:flex;gap:10px;margin-top:10px;padding-top:10px;border-top:1px solid var(--line)}.ans>span{flex:none;width:26px;height:26px;border-radius:50%;background:var(--wash);color:var(--rose);font-weight:700;font-size:.8rem;display:grid;place-items:center}.ans>div{flex:1;min-width:0}.ans p{margin:2px 0}.lost,.other{display:block;padding:22px 16px;background:var(--wash);color:var(--ink);text-align:center}ul{list-style:none;margin:0;padding:0;border:1px solid var(--line);border-radius:14px;background:var(--card)}li{display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 18px;padding:12px 16px}li+li{border-top:1px solid var(--line)}.chat{display:flex;flex-direction:column;gap:8px;max-width:640px;margin:0 auto}.msg{align-self:flex-start;max-width:82%;padding:10px 14px;border:1px solid var(--line);border-radius:18px;background:var(--card);overflow-wrap:anywhere}.msg.M{align-self:flex-end;background:var(--wash)}.msg p{margin:0;white-space:pre-wrap}.msg audio{width:240px;max-width:100%}.msg img{border-radius:12px;max-height:340px;width:auto;max-width:100%;margin-bottom:6px}.days{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px}.days div{padding:6px 8px 8px;border:1px solid var(--line);border-radius:12px;background:var(--card);font-size:1.25rem}.days small{display:block;font-size:.76rem}footer{max-width:680px;margin:60px auto 0;padding:26px 22px 70px;color:var(--soft)}footer li{display:list-item;padding:4px 0;border:0}footer ul{border:0;background:none;list-style:disc;padding-left:20px}`;
    function album(A, J, note) {
        const miss = [...note.missing, ...note.secret];
        return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="script-src 'none'; connect-src 'none'; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'"><meta name="referrer" content="no-referrer"><title>${esc(A.title)}</title><style>${CSS}</style></head><body><header><h1>${esc(A.title)}</h1><p>${A.sub ? esc(A.sub) + '<br>' : ''}Saved on ${esc(nice(new Date()))}. This page works without internet.</p></header>`
            + `<nav aria-label="Sections">${A.S.map((s) => `<a href="#${s.id}">${esc(s.title)}${s.look === 'moods' ? '' : ` <small>${s.items.length}</small>`}</a>`).join('')}</nav><main>${A.S.map((s) => `<section id="${s.id}"><h2>${esc(s.title)}</h2>${LOOK[s.look](s.items)}</section>`).join('')}</main>`
            + `<footer>${miss.length ? `<h3>Not in this copy</h3><ul>${miss.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p>Everything that could be copied is here. Just Us is never part of a backup.</p>'}</footer></body></html>`;
    }

    async function make(J) {
        if (typeof window.getSiteVaultKey !== 'function' || !window.getSiteVaultKey()) throw new Error('no key');
        await d.ensureFreshSession(); const { data } = await within(15000, sb.auth.getSession()); if (!data || !data.session) throw new Error('signed out');
        const A = await gather(J), zip = zipper(); if (!A.S.length) throw new Error('nothing came back');
        await J.fetchFiles(zip); if (J.files.length && J.failed.length === J.files.length) throw new Error('no file came back');
        const missing = J.gone.map((w) => w[0].toUpperCase() + w.slice(1) + ' could not be loaded'); const by = {}; J.failed.forEach((f) => { by[f.folder] = (by[f.folder] || 0) + 1; }); Object.entries(by).forEach(([f, n]) => missing.push(`${plural(n, 'file')} from ${f} could not be copied`)); if (J.unread) missing.push(`${plural(J.unread, 'piece')} of writing could not be read`);
        const note = { missing, secret: [...J.secret, 'Just Us, which is never part of a backup'] }, enc = new TextEncoder();
        zip.add('Open me.html', enc.encode(album(A, J, note))); zip.add('Everything as data.json', enc.encode(JSON.stringify({ saved: new Date().toISOString(), saved_by: who(me()), files: J.files.filter((f) => f.name).map((f) => ({ from: `${f.bucket}/${f.path}`, saved_as: f.name })), ...J.plain }, null, 1)));
        J.go(); return { blob: zip.finish(), files: J.files.length - J.failed.length, name: `Our Little Universe ${dayOf(new Date())}.zip`, ...note };
    }

    /* ══ The window ══ */
    const box = document.createElement('div'); box.className = 'bk-back hidden'; box.innerHTML = '<div class="bk-card" role="dialog" aria-modal="true" aria-labelledby="bkTitle" tabindex="-1"></div>'; document.body.append(box); const card_ = box.firstChild;
    let now = null, wrong = 0, back = null, wake = null, url = null; const NAME = 'backup', lastNote = $('backupNote');
    const paint = (title, html) => { card_.innerHTML = `<h3 id="bkTitle">${title}</h3>${html}`; }, on = (id, f) => { const b = card_.querySelector('#' + id); if (b) b.addEventListener('click', f); return b; };
    const size = (n) => (n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + ' KB' : (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + ' MB');
    function paintLast() { let t = null; try { t = localStorage.getItem(STAMP); } catch (e) { /* private window */ } if (lastNote) lastNote.textContent = t && nice(t) ? `Last saved on this device on ${nice(t)}` : 'All your photos, notes and diary in one file'; }
    const shut = () => d.backableClose(NAME);
    function closed() { if (now) now.stop(); now = null; if (wake) { wake.then((w) => w && w.release()).catch(() => {}); wake = null; } if (url) { URL.revokeObjectURL(url); url = null; } box.classList.add('hidden'); card_.replaceChildren(); if (back && back.isConnected) back.focus({ preventScroll: true }); back = null; }
    function ask() {
        if (!box.classList.contains('hidden')) return; if (!d.getIdentity()) { showToast('Choose who you are first.'); return; }
        back = document.activeElement; box.classList.remove('hidden'); d.openBackable(NAME, closed);
        paint('Save everything', '<p>One file with all your photos, voices, notes, doodles, chat and your own diary. Unzip it and open “Open me” to look through it, even without internet.</p><p>Anyone who has the file can open it, so keep it somewhere only you two can reach. Just Us is never in it.</p><form><label for="bkWord">Our special word</label><input id="bkWord" type="password" autocomplete="off" autocapitalize="none" spellcheck="false"><div class="bk-say" role="alert"></div><div class="bk-row"><button type="button" class="bk-btn" id="bkNo">Cancel</button><button type="submit" class="bk-btn main">Save a backup</button></div></form>');
        const f = card_.querySelector('form'), i = f.querySelector('input'), say = f.querySelector('.bk-say'), go = f.querySelector('[type=submit]'); on('bkNo', shut); setTimeout(() => i.isConnected && i.focus(), 60);
        f.addEventListener('submit', async (e) => {
            e.preventDefault(); if (go.disabled) return; if (!i.value.trim()) { say.textContent = 'Type our special word to go on.'; i.focus(); return; } const wait = d.failState().until - Date.now(); if (wait > 0) { say.textContent = `Too many tries. Wait ${Math.ceil(wait / 1000)} seconds.`; return; }
            go.disabled = true; say.textContent = ''; const good = await d.passwordMatches(i.value).catch(() => false); if (!f.isConnected) return; go.disabled = false; i.value = '';
            if (good) { wrong = 0; d.clearFailures(); run(); return; }
            d.recordFailure(); if (++wrong >= 3) { wrong = 0; shut(); d.lockSite(); return; } say.textContent = 'That is not our special word.'; haptic([20, 40, 20]); i.focus();
        });
    }
    async function run() {
        paint('Saving everything', '<p class="bk-what" aria-live="polite">Reading your notes…</p><div class="bk-bar" role="progressbar" aria-label="Backup" aria-valuemin="0" aria-valuemax="100"><i></i></div><p class="bk-soft">Keep this open until it is done.</p><div class="bk-row"><button type="button" class="bk-btn" id="bkStop">Stop</button></div>'); card_.focus({ preventScroll: true }); on('bkStop', shut);
        const bar = card_.querySelector('.bk-bar'), what = card_.querySelector('.bk-what');
        const J = job((a, n, s) => { if (now !== J || !bar.isConnected) return; const p = n ? a / n : 1; bar.firstChild.style.transform = `scaleX(${p})`; bar.setAttribute('aria-valuenow', Math.round(p * 100)); what.textContent = a < n ? `${a} of ${n} photos and voices, ${size(s)}` : 'Putting it together…'; }); now = J;
        try { wake = navigator.wakeLock ? navigator.wakeLock.request('screen').catch(() => null) : null; } catch (e) { wake = null; }
        try {
            const r = await make(J); if (now !== J) return; url = URL.createObjectURL(r.blob); const save = () => { const a = document.createElement('a'); a.href = url; a.download = r.name; document.body.append(a); a.click(); a.remove(); };
            paint(r.missing.length ? 'Saved, but not all of it' : 'Saved', `<p>${plural(r.files, 'photo and voice', 'photos and voices')} and ${r.missing.length ? 'most of' : 'all'} your writing, ${size(r.blob.size)}. It is in your downloads.</p>${r.missing.length ? `<div class="bk-miss"><b>Missing</b><ul>${r.missing.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}<div class="bk-left"><b>Left out on purpose</b><ul>${r.secret.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div><div class="bk-row"><button type="button" class="bk-btn" id="bkSave">Download again</button><button type="button" class="bk-btn main" id="bkDone">Close</button></div>`);
            on('bkSave', save); on('bkDone', shut).focus({ preventScroll: true }); save(); haptic(12); if (!r.missing.length) { try { localStorage.setItem(STAMP, new Date().toISOString()); } catch (e) { /* private window */ } paintLast(); }
        } catch (e) {
            if (now !== J || e.stopped) return; console.error('Backup failed:', e); const key = e.message === 'no key', out = e.message === 'signed out';
            paint('Nothing was saved', `<p>${key ? 'This device does not have the key to your things yet. Lock the site, open it again and try once more.' : out ? 'You are signed out on this device. Reload the page, sign in and try again.' : 'The backup could not be made. Check your connection and try again. Nothing on the site was changed.'}</p><div class="bk-row"><button type="button" class="bk-btn" id="bkNo">Close</button>${key || out ? '' : '<button type="button" class="bk-btn main" id="bkAgain">Try again</button>'}</div>`); on('bkNo', shut); on('bkAgain', run);
        }
    }
    box.addEventListener('pointerdown', (e) => { if (e.target === box && !card_.querySelector('.bk-bar')) shut(); });
    box.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') { e.stopPropagation(); if (!card_.querySelector('.bk-bar')) shut(); return; } if (e.key !== 'Tab') return; const l = [...card_.querySelectorAll('button,input')].filter((x) => !x.disabled); if (!l.length) return;
        if (e.shiftKey && (document.activeElement === l[0] || document.activeElement === card_)) { e.preventDefault(); l[l.length - 1].focus(); } else if (!e.shiftKey && document.activeElement === l[l.length - 1]) { e.preventDefault(); l[0].focus(); }
    });
    paintLast(); $('backupBtn').addEventListener('click', ask);
    return { close: () => { if (!box.classList.contains('hidden')) shut(); } };
};
