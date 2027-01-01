/* Living Portrait: where pictures come from.
   1. Portraits kept in this browser (the same storage as before, so nothing is lost).
   2. Our own photos, read with the site's existing sign-in and vault key. Locked, secret
      and Just Us photos are never listed here. */
import { mk } from './base.js';

export const DB = (() => {
  let ready = null;
  const open = () => ready || (ready = new Promise((res, rej) => {
    try {
      const r = indexedDB.open('living-portraits', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('items', { keyPath: 'id' }); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked'));
    } catch (e) { rej(e); }
  }));
  const run = async (mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => { const t = db.transaction('items', mode), q = fn(t.objectStore('items')); t.oncomplete = () => res(q ? q.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
  };
  return { getAll: () => run('readonly', (s) => s.getAll()), put: (i) => run('readwrite', (s) => s.put(i)), del: (id) => run('readwrite', (s) => s.delete(id)) };
})();

/* ── the site's own sign-in, exactly as the gallery page uses it ── */
const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.min.js';
const URL_ = 'https://cctlzqlchijwrxrxnmmm.supabase.co';
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNjdGx6cWxjaGlqd3J4cnhubW1tIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM5MDg1NTksImV4cCI6MjA5OTQ4NDU1OX0.5cEM69NsRjiN2d1XqzFcqVmSp8Db0AqxRr6wLJmm5Yc';
const EMAIL_M = 'lalithamalavika@gmail.com', DEVICE_MS = 10 * 24 * 60 * 60 * 1000;
let sb = null, vault = null, me = 1;

const bytes = (b64) => { const s = atob(b64), o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o; };
const dec = async (b) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, vault, b.slice(12)));
const enc = async (p) => { const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, vault, p)), o = new Uint8Array(12 + ct.length); o.set(iv, 0); o.set(ct, 12); return o; };
async function decText(raw) { if (!raw) return ''; try { return new TextDecoder().decode(await dec(bytes(raw))); } catch (e) { return raw; } }
async function encText(t) { const b = await enc(new TextEncoder().encode(t)); let s = ''; b.forEach((c) => { s += String.fromCharCode(c); }); return btoa(s); }
function script(src) { return new Promise((res, rej) => { if (window.supabase) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => { s.remove(); rej(new Error('offline')); }; document.head.appendChild(s); }); }

/* -> '' when we are signed in, or a plain sentence saying what to do */
export async function signIn() {
  if (sb) { const { data } = await sb.auth.getSession(); if (data && data.session) return ''; }
  let raw = null, ts = 0, open = false;
  try { raw = localStorage.getItem('site-vault-key'); ts = parseInt(localStorage.getItem('site-device-registered-at') || '0', 10); open = sessionStorage.getItem('ourLittleUniverseUnlockedSession') === '1'; } catch (e) {}
  if (!open) return 'Open our website, enter the password, then come back here to see our photos.';
  if (!raw || !ts || Date.now() - ts > DEVICE_MS) return 'Sign in on our website first, then come back here to see our photos.';
  try {
    vault = await crypto.subtle.importKey('raw', bytes(raw), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']); await script(LIB);
    sb = sb || window.supabase.createClient(URL_, KEY, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'sb-site-auth', storage: window.localStorage } });
    const { data } = await sb.auth.getSession(); if (!data || !data.session) return 'Sign in on our website first, then come back here to see our photos.';
    me = String(data.session.user.email || '').toLowerCase() === EMAIL_M ? 2 : 1; return '';
  } catch (e) { return 'Our photos could not be reached. Check your connection and try again.'; }
}

const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const CARDS = { Normal: 67, Rare: 34, 'Ultra Rare': 12 };
export const ALBUMS = { memories: 'Memories', booth: 'Photobooth', doodles: 'Doodles', cards: 'Photocards' };

export async function album(id) {
  if (id === 'cards') { const out = []; Object.keys(CARDS).forEach((d) => { for (let i = 1; i <= CARDS[d]; i++) if (!(d === 'Rare' && i === 31)) out.push({ name: d + ' ' + i, url: encodeURI('Assets/' + d + '/image (' + i + ').webp'), thumb: encodeURI('Assets/' + d + '/thumbs/image (' + i + ').webp') }); }); return out; }
  const [table, bucket, col] = { memories: ['memories', 'photos', 'image_path'], booth: ['photobooth_captures', 'photobooth', 'image_path'], doodles: ['doodles', 'doodles', 'storage_path'] }[id];
  const { data, error } = await sb.from(table).select('*').order('created_at', { ascending: false }); if (error) throw error;
  const rows = (data || []).filter((r) => r[col] && !(r.unlock_date && r.unlock_date > today()) && !(r.is_surprise && r.is_revealed === false));
  return Promise.all(rows.map(async (r) => ({ name: (await decText(r.caption)) || ALBUMS[id], bucket, path: r[col], stamp: r.created_at })));
}

/* the full picture as a Blob, unlocked on this device */
export async function fetchPicture(p) {
  if (p.url) { const r = await fetch(p.url); if (!r.ok) throw new Error('fetch'); return r.blob(); }
  const { data, error } = await sb.storage.from(p.bucket).createSignedUrl(p.path, 600); if (error || !data) throw error || new Error('sign');
  const r = await fetch(data.signedUrl); if (!r.ok) throw new Error('fetch'); const buf = new Uint8Array(await r.arrayBuffer());
  let plain = buf; try { plain = await dec(buf); } catch (e) { /* an older photo that was never encrypted */ }
  const ext = (p.path.split('.').pop() || '').toLowerCase(), type = { png: 'image/png', webp: 'image/webp', gif: 'image/gif', heic: 'image/heic' }[ext] || 'image/jpeg';
  return new Blob([plain], { type });
}
export async function smallPicture(p) {
  const blob = await fetchPicture(p), bmp = await decode(blob), k = 220 / Math.min(bmp.width, bmp.height), c = mk(bmp.width * Math.min(1, k), bmp.height * Math.min(1, k)), x = c.getContext('2d');
  x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, c.width, c.height); if (bmp.close) bmp.close(); return c.toDataURL('image/jpeg', 0.78);
}

/* saves a finished portrait, encrypted, beside our photobooth pictures so both of us can see it */
export async function keepForUs(blob, caption) {
  const why = await signIn(); if (why) throw new Error(why);
  const name = (crypto.randomUUID ? crypto.randomUUID() : Date.now() + Math.random().toString(36).slice(2)) + '.png', body = await enc(new Uint8Array(await blob.arrayBuffer()));
  const up = await sb.storage.from('photobooth').upload(name, new Blob([body], { type: 'application/octet-stream' }), { cacheControl: '3600', upsert: false, contentType: 'application/octet-stream' }); if (up.error) throw up.error;
  const pub = sb.storage.from('photobooth').getPublicUrl(name), ins = await sb.from('photobooth_captures').insert({ author: me, image_path: name, image_url: pub.data.publicUrl, caption: await encText(caption || 'Living Portrait') });
  if (ins.error) { await sb.storage.from('photobooth').remove([name]).catch(() => {}); throw ins.error; }
}

/* ── opening files ── */
export async function decode(file) {
  if (window.createImageBitmap) { try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) {} try { return await createImageBitmap(file); } catch (e) {} }
  return new Promise((res, rej) => { const u = URL.createObjectURL(file), i = new Image(); i.onload = () => { URL.revokeObjectURL(u); res(i); }; i.onerror = () => { URL.revokeObjectURL(u); rej(new Error('decode')); }; i.src = u; });
}
export function toCanvas(src, side) {
  const w = src.naturalWidth || src.videoWidth || src.width, h = src.naturalHeight || src.videoHeight || src.height, k = Math.min(1, side / Math.max(w, h)), c = mk(w * k, h * k), x = c.getContext('2d', { willReadFrequently: false });
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height); return c;
}
export function thumbOf(c) { const t = mk(168, 168), m = Math.min(c.width, c.height), x = t.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, (c.width - m) / 2, (c.height - m) * 0.2, m, m, 0, 0, 168, 168); return t.toDataURL('image/jpeg', 0.8); }
export const blobOf = (c, type, q) => new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('blob'))), type, q));
export const isVideo = (f) => (f.type && f.type.startsWith('video/')) || /\.(mp4|m4v|mov|webm|ogv|3gp|mkv)$/i.test(f.name || '');
export const isImage = (f) => (f.type && f.type.startsWith('image/')) || /\.(heic|heif|jpe?g|png|webp|gif|avif|bmp)$/i.test(f.name || '');

export function openClip(blob) {
  return new Promise((res, rej) => {
    const v = document.createElement('video'); v._url = URL.createObjectURL(blob); v.className = 'hidden-video';
    v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true; v.preload = 'auto'; v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
    let done = false; const end = (e) => { if (done) return; done = true; clearTimeout(to); if (e) { closeClip(v); rej(e); } else if (!v.videoWidth) { closeClip(v); rej(Object.assign(new Error('no picture'), { format: true })); } else res(v); }, to = setTimeout(() => end(v.readyState >= 2 ? null : new Error('timeout')), 15000);
    ['loadeddata', 'canplay', 'playing'].forEach((k) => v.addEventListener(k, () => { if (v.readyState >= 2) end(); })); v.addEventListener('error', () => end(Object.assign(new Error('decode'), { format: true })), { once: true });
    v.src = v._url; document.body.appendChild(v); const p = v.play(); if (p && p.catch) p.catch(() => {});
  });
}
/* the pictures of a clip, each at its exact moment. Jumping to every picture is slow, so the clip runs in short
   bursts, its pictures wait in a queue, and it is stopped while they are used. grab(canvas) copies what the clip shows. */
const seekTo = (v, s) => new Promise((ok) => { if (Math.abs(v.currentTime - s) < 0.001 && !v.seeking && v.readyState >= 2) return ok(); const end = () => { clearTimeout(t); v.removeEventListener('seeked', end); ok(); }, t = setTimeout(end, 4000); v.addEventListener('seeked', end); v.currentTime = s; });
export function reel(v, grab, step) {
  const was = { loop: v.loop, rate: v.playbackRate, muted: v.muted }, q = [], free = []; let on = true, jumping = false, edge = -1, last = -1, bad = 0, cost = 12, calm = 1.5, shown = 0, wake = null, single = null; v.loop = false; v.muted = true;
  const idle = (time) => { const z = q[q.length - 1]; return q.length > 1 && last + Math.max(0, Math.ceil((z.time - 0.004 - last) / step)) * step + 0.004 < time ? null : q.length > 1 ? z : null; };   // a picture no moment of the film falls on
  const push = (time, lost) => { const z = idle(time); if (z) { q.pop(); free.push(z.c); lost = lost || z.lost; } const t0 = performance.now(); q.push({ time, lost, c: grab(free.pop()) }); edge = time; cost = cost * 0.8 + (performance.now() - t0) * 0.2; };
  const tick = (now, m) => { if (!on) return; v.requestVideoFrameCallback(tick); const missed = m.presentedFrames - shown - 1; shown = m.presentedFrames; if (jumping || v.seeking) return; const hole = missed > 0 && q.length > 1 && m.mediaTime - edge > step * 1.5; if (hole) calm = Math.max(0.5, calm * 0.85); if (m.mediaTime > edge + 0.001) push(m.mediaTime, hole); if (q.length >= 9) v.pause(); if (wake) { const f = wake; wake = null; f(true); } };
  const jump = async (t) => { jumping = true; v.pause(); await seekTo(v, t); while (q.length) free.push(q.pop().c); push(t); jumping = false; };
  if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(tick); else bad = 99;
  return {
    async at(t) {
      const back = t < last - 0.25; if (!back) t = Math.max(t, last); last = t; if (bad < 4 && (!q.length || back || t - edge > 0.5)) await jump(t);
      while (bad < 4) {
        while (q.length > 1 && q[1].time <= t + 0.004) free.push(q.shift().c);
        if (q.length > 1) { if (q[1].lost && t - q[0].time > step * 1.6) { bad += 0.25; await jump(t); } return q[0].c; }
        if (v.ended || edge >= v.duration - 0.03) return q[0].c;
        v.playbackRate = Math.max(0.25, Math.min(calm, 24 / cost)); const p = v.play(); if (p && p.catch) p.catch(() => {});
        while (q.length < 9 && !v.ended && edge < v.duration - 0.03) {   // nothing else is done during a burst, or pictures would be missed
          const came = await new Promise((r) => { const to = setTimeout(() => { wake = null; r(v.ended); }, 900); wake = (k) => { clearTimeout(to); r(k); }; }); if (!came) { bad++; break; }
        } v.pause();
      }
      v.pause(); await seekTo(v, t); return (single = grab(single || undefined));   // a clip that won't run here, or a page in the background
    },
    end() { on = false; v.pause(); v.loop = was.loop; v.playbackRate = was.rate; v.muted = was.muted; }
  };
}
export function closeClip(v) { try { v.pause(); } catch (e) {} if (v.srcObject) { v.srcObject.getTracks().forEach((t) => t.stop()); v.srcObject = null; } v.removeAttribute('src'); try { v.load(); } catch (e) {} if (v._url) { URL.revokeObjectURL(v._url); v._url = null; } if (v.parentNode) v.remove(); }
