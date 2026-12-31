/* ─── Caching (version 2) ───
   - Pages, CSS, JS, JSON: network first, cached copy only when offline
     (so a new deploy is always picked up straight away).
   - Assets/ (photos, 3D models): cache first — they never change in place.
   - Pinned CDN libraries + fonts: cache first.
   - Supabase API / auth / private data: NEVER cached — always live from
     the server, so nothing private sits in the browser's cache storage.
   Old caches from earlier versions are deleted on activate. */
const VERSION = 'v5';
const SHELL_CACHE = 'olu-shell-v35';
const ASSET_CACHE = 'olu-assets-' + VERSION;
const CDN_CACHE = 'olu-cdn-' + VERSION;
const KEEP = [SHELL_CACHE, ASSET_CACHE, CDN_CACHE];
const MAX_ASSET_ENTRIES = 400;
const MAX_ASSET_BYTES = 16 * 1024 * 1024; // don't cache single files bigger than this

const SHELL = [
  './',
  './index.html',
  './css/index-styles.css',
  './css/index-styles-late.css',
  './css/chat.css',
  './css/home.css',
  './css/games.css',
  './css/notes-doodles.css',
  './css/open-card.css',
  './css/little-things.css', './css/fight.css', './css/lock.css',
  './css/wand.css',
  './css/polaroids.css',
  './css/diary.css', './css/stickers.css',
  './js/home/index-chat-kit.js',
  './js/home/index-chat-find.js',
  './js/home/index-chat.js',
  './js/home/index-games-kit.js',
  './js/home/index-games.js',
  './js/home/index-games-live.js',
  './js/home/index-voice.js',
  './js/home/index-cards-kit.js',
  './js/home/index-card-flight.js', './js/home/index-lists.js',
  './js/home/index-open-card.js',
  './js/home/index-polaroids.js',
  './js/home/index-letters.js',
  './js/home/index-doodle-board.js',
  './js/home/index-notes.js',
  './js/home/index-doodles.js',
  './js/pictionary/ink.js',
  './js/pictionary/board.js',
  './js/pictionary/tools.js',
  './js/home/index-lock-scene.js', './js/home/index-lock-themes.js', './js/home/index-faces.js', './js/home/index-fight-glass.js', './js/home/index-fight.js',
  './js/home/index-backup.js',
  './js/home/index-app.js',
  './js/home/index-memories-sync.js',
  './js/home/index-season-art.js', './js/home/index-season-scene.js', './js/home/index-cursor-trail.js',
  './js/home/index-seasonal-effects.js',
  './js/home/index-diary-craft.js', './js/home/index-diary-lock.js', './js/home/index-diary-store.js',
  './js/home/index-diary-things.js', './js/home/index-stickers.js', './js/home/index-diary-pen.js', './js/home/index-diary-out.js',
  './js/home/index-diary-page.js', './js/home/index-diary.js',
  './js/home/index-our-little-board.js', './css/our-little-board.css', './js/our-little-board/kit.js', './js/our-little-board/inks.js', './js/our-little-board/pieces.js', './js/our-little-board/shapes.js', './js/our-little-board/pour.js', './js/our-little-board/trim.js', './js/our-little-board/colour.js', './js/our-little-board/guide.js', './js/our-little-board/many.js', './js/our-little-board/desk.js', './js/our-little-board/board.js', './js/our-little-board/store.js',
  './js/our-little-board/layouts.js', './js/our-little-board/out.js', './js/our-little-board/cut.js', './js/our-little-board/crop.js', './js/our-little-board/app.js',
  './js/home/index-period.js',
  './js/home/index-wishes.js',
  './our-day.html', './css/our-day.css', './js/our-day.js',
  './js/special-days.js', './js/special-photos.js', './js/home/index-special-days.js',
  './js/home/index-sky.js',
  './js/home/index-wand-gallery.js',
  './js/home/index-wand-hands.js',
  './js/home/index-wand-magic.js',
  './js/home/wand-tracker.js',
  './js/home/index-just-us.js',
  './js/home/index-games-embed.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => Promise.all(SHELL.map((u) => cache.add(new Request(u, { cache: 'no-cache' })).catch(() => {}))))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => !KEEP.includes(n)).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

const CDN_HOSTS = ['cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

async function trimCache(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

async function networkFirst(req) {
  try {
    /* always ask the server, or github.io's ten-minute copies mix old and new files after an update */
    const res = await fetch(req, { cache: 'no-cache' });
    if (res && res.ok) {
      const copy = res.clone();
      caches.open(SHELL_CACHE).then((c) => c.put(req, copy)).catch(() => {});
    }
    return res;
  } catch (e) {
    const hit = await caches.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (hit) return hit;
    if (req.mode === 'navigate') { const home = await caches.match('./index.html'); if (home) return home; }
    throw e;
  }
}

async function cacheFirst(req, cacheName, limitBytes) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  const len = Number(res.headers.get('content-length') || 0);
  const cacheable = res && (res.ok || res.type === 'opaque') && res.status !== 206 && (!limitBytes || len <= limitBytes);
  if (cacheable) {
    cache.put(req, res.clone()).then(() => cacheName === ASSET_CACHE && trimCache(ASSET_CACHE, MAX_ASSET_ENTRIES)).catch(() => {});
  }
  return res;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);

  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/_vercel/')) return;
    if (url.pathname.includes('/Assets/')) { event.respondWith(cacheFirst(req, ASSET_CACHE, MAX_ASSET_BYTES)); return; }
    event.respondWith(networkFirst(req));
    return;
  }
  // The two small face and person finder files the Living Portrait uses.
  if (url.hostname === 'storage.googleapis.com' && url.pathname.startsWith('/mediapipe-models/')) { event.respondWith(cacheFirst(req, CDN_CACHE)); return; }
  if (CDN_HOSTS.includes(url.hostname)) { event.respondWith(cacheFirst(req, CDN_CACHE)); return; }
  // Everything else (Supabase API, auth, storage, other services): straight to
  // the network, never stored.
});

/* ─── Push notifications ───
   Fires a system notification when a push arrives — but only if
   nobody's actually looking at the app right now (unless the sender
   marked it alwaysShow, used for things other than plain chat). */
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = { title: 'Our Little Universe', body: event.data ? event.data.text() : 'New message' };
  }

  const title = data.title || 'Our Little Universe';
  const options = {
    body: data.body || 'You have a new message',
    icon: data.icon || './icons/icon-192.png',
    badge: data.badge || './icons/icon-192.png',
    tag: data.tag || 'chat-message',
    renotify: true,
    // Carry the raw routing fields through, not just the built URL —
    // the page can act on scope/id/reply/roundId directly without
    // re-parsing a query string. roundId is used by Duo Snap invites
    // (photobooth-duel scope) to open straight to the right invite.
    data: {
      url: data.url || './',
      scope: data.scope || null,
      id: data.id || null,
      reply: !!data.reply,
      roundId: data.roundId || null
    }
  };

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      if (data.alwaysShow) return self.registration.showNotification(title, options);
      const isAppFocused = clientList.some((client) => client.focused);
      if (isAppFocused) return;
      return self.registration.showNotification(title, options);
    })
  );
});

/* ─── Notification click ───
   If a tab is already open, we DON'T do a hard navigate — navigating
   to the exact same URL the tab is already on is a no-op in most
   browsers, which is why tapping a notification used to leave the
   chat looking stale until a manual refresh. Instead we focus the
   existing tab and postMessage it the routing details directly, so
   the page's own JS decides what to open/refresh — no reload, no
   lost state. Only when NO tab is open do we fall back to opening a
   fresh window at the full deep-link URL. */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const { url, scope, id, reply, roundId } = event.notification.data || {};
  const targetUrl = url || './';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.focus();
          if ('postMessage' in client) {
            client.postMessage({ type: 'mw-deep-link', scope, id, reply, roundId });
          }
          return;
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(targetUrl);
    })
  );
});
