/* ════════════════════════════════════════════════════════════════════════════════════════════
   town.js — the living town for Our Little Castle
   a real clock and weather, night lights, sounds, traffic lights, taxis · a shared wallet, jobs
   (fishing, café shifts, deliveries, the garden), shops that sell · shopkeepers who remember you,
   quests and town events · a house of our own and dates · a phone, a minimap and signposts.
   castle.html hands us its helpers through CASTLE_API (see TownPlus.init).
   ════════════════════════════════════════════════════════════════════════════════════════════ */
(function () {
'use strict';
const TP = window.TownPlus = {};
let C = null, THREE = null;
const V3 = () => new THREE.Vector3();

/* ── places (static, so castle.html can keep its random trees out of them while it builds) ── */
const DIST = {
  rose: { x1: -98, x2: -14, z1: -208, z2: -148, road: -177, name: 'Rosewood Lane', emoji: '🏡' },      // houses, our house
  down: { x1: 14, x2: 100, z1: -208, z2: -148, road: -177, name: 'Downtown', emoji: '🏙' },             // post office, town hall, offices
  garden: { x1: 50, x2: 88, z1: 19, z2: 31, name: 'Our Garden', emoji: '🌱' },
  harbour: { x1: -112, x2: -100, z1: -104, z2: -76, name: 'Harbour', emoji: '⚓' },
};
const NO_TREE = [DIST.rose, DIST.down, { x1: 46, x2: 92, z1: 16, z2: 32 }, DIST.harbour, { x1: -40, x2: -26, z1: -86, z2: -74 }];
TP.noTree = (x, z) => NO_TREE.some((r) => x > r.x1 - 2 && x < r.x2 + 2 && z > r.z1 - 2 && z < r.z2 + 2);

/* ── tiny helpers ── */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const hash = (s) => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 100000) / 100000; };
const LS = (k, d) => { try { const v = localStorage.getItem('town-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
const LSset = (k, v) => { try { localStorage.setItem('town-' + k, JSON.stringify(v)); } catch (e) {} };
const fmtH = (h) => { h = ((h % 24) + 24) % 24; const H = Math.floor(h), M = Math.floor((h - H) * 60); return (H % 12 || 12) + ':' + String(M).padStart(2, '0') + (H < 12 ? ' am' : ' pm'); };
const debounce = (fn, ms) => { let t = 0; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const dist2 = (x1, z1, x2, z2) => Math.hypot(x1 - x2, z1 - z2);
const near = (x, z, r) => dist2(C.player.x, C.player.z, x, z) < r;
const outdoors = () => !!C.player.out && !C.KIT.inShop && !Home.inside;
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const partner = () => (C.me === 'M' ? 'J' : 'M');
const AUTH = () => (C.me === 'M' ? 2 : 1);

/* ── the clock: real time, or ?hour=21.5 / ?day=6 to try things out ── */
const Q = new URLSearchParams(location.search);
const Clock = {
  force: null,   // stargazers may bring the evening on: on their own device, only while they look up
  hour() { if (Clock.force != null) return Clock.force; if (Q.has('hour')) { const h = parseFloat(Q.get('hour')); if (isFinite(h)) return h + (performance.now() / 1000 / 3600); } const d = new Date(); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; },
  day() { if (Q.has('day')) return parseInt(Q.get('day'), 10) % 7; return new Date().getDay(); },          // 0 = Sunday
  date() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); },
  md() { return Clock.date().slice(5); },
  month() { return new Date().getMonth() + 1; },
  night() { const h = Clock.hour(); return h < 6.2 || h >= 18.7; },
  dusk() { const h = Clock.hour(); return clamp(Math.max((h - 17.6) / 1.4, (6.6 - h) / 1.0), 0, 1); },     // 0 in daytime, 1 at night
  weekend() { const d = Clock.day(); return d === 0 || d === 6; },
};
TP.Clock = Clock;

/* ── items: everything that can sit in a bag ── */
const ITEMS = {
  // café
  cappuccino: { e: '☕', n: 'Cappuccino', k: 'drink', p: 12, m: 'ck-mug' }, iced_latte: { e: '🧋', n: 'Iced latte', k: 'drink', p: 14, m: 'fd2-soda' }, cheesecake: { e: '🍰', n: 'Cheesecake', k: 'food', p: 16, m: 'fd2-cupcake' },
  mocha: { e: '🍫', n: 'Mocha', k: 'drink', p: 14, m: 'ck-mug' }, matcha: { e: '🍵', n: 'Matcha latte', k: 'drink', p: 15, m: 'ck-mug' },
  // bakery
  croissant: { e: '🥐', n: 'Butter croissant', k: 'food', p: 8, m: 'fd2-croissant' }, sourdough: { e: '🍞', n: 'Sourdough loaf', k: 'food', p: 10, m: 'fd2-bread' }, cupcake: { e: '🧁', n: 'Strawberry cupcake', k: 'food', p: 9, m: 'fd2-cupcake' },
  // pizza
  margherita: { e: '🍕', n: 'Margherita slice', k: 'food', p: 15, m: 'fd2-pizza_slice' }, four_cheese: { e: '🧀', n: 'Four cheese slice', k: 'food', p: 17, m: 'fd2-pizza_slice' }, paneer: { e: '🌶️', n: 'Spicy paneer slice', k: 'food', p: 17, m: 'fd2-pizza_slice' },
  // books, toys, flowers
  love_story: { e: '📖', n: 'A love story', k: 'book', p: 25 }, poems: { e: '📜', n: 'Little poems', k: 'book', p: 18 }, star_atlas: { e: '🌌', n: 'Atlas of the stars', k: 'book', p: 30 },
  teddy: { e: '🧸', n: 'Teddy bear', k: 'gift', p: 35 }, kite: { e: '🪁', n: 'A kite', k: 'gift', p: 28 }, yoyo: { e: '🪀', n: 'Yo-yo', k: 'gift', p: 10 },
  tulips: { e: '🌷', n: 'Tulips', k: 'flower', p: 20 }, rose: { e: '🌹', n: 'A single rose', k: 'flower', p: 15 }, sunflowers: { e: '🌻', n: 'Sunflowers', k: 'flower', p: 22, sell: 10 },
  // ice cream + snacks
  vanilla: { e: '🍦', n: 'Vanilla swirl', k: 'food', p: 8, m: 'fd2-icecream_1' }, strawberry: { e: '🍓', n: 'Strawberry scoop', k: 'food', p: 9, m: 'fd2-icecream_1' }, choc_cone: { e: '🍫', n: 'Chocolate scoop', k: 'food', p: 9, m: 'fd2-icecream_1' },
  hotdog: { e: '🌭', n: 'Hot dog', k: 'food', p: 7, m: 'fd2-hotdog' }, fries: { e: '🍟', n: 'Fries', k: 'food', p: 6, m: 'fd2-fries' }, soda: { e: '🥤', n: 'Cold soda', k: 'drink', p: 5, m: 'fd2-soda' }, popsicle: { e: '🍭', n: 'Popsicle', k: 'food', p: 5, m: 'fd2-popsicle_strawberry' }, donut: { e: '🍩', n: 'Donut', k: 'food', p: 6, m: 'fd2-donut2' },
  popcorn: { e: '🍿', n: 'Popcorn', k: 'food', p: 8 }, ticket: { e: '🎟️', n: 'Cinema ticket', k: 'ticket', p: 20 },
  // seeds + crops
  seed_carrot: { e: '🥕', n: 'Carrot seeds', k: 'seed', p: 5, crop: 'carrot' }, seed_lettuce: { e: '🥬', n: 'Lettuce seeds', k: 'seed', p: 5, crop: 'lettuce' }, seed_wheat: { e: '🌾', n: 'Wheat seeds', k: 'seed', p: 4, crop: 'wheat' },
  seed_tomato: { e: '🍅', n: 'Tomato seeds', k: 'seed', p: 8, crop: 'tomato' }, seed_corn: { e: '🌽', n: 'Corn seeds', k: 'seed', p: 8, crop: 'corn' }, seed_pumpkin: { e: '🎃', n: 'Pumpkin seeds', k: 'seed', p: 12, crop: 'pumpkin' }, seed_watermelon: { e: '🍉', n: 'Watermelon seeds', k: 'seed', p: 14, crop: 'watermelon' },
  seed_potato: { e: '🥔', n: 'Seed potatoes', k: 'seed', p: 5, crop: 'potato' }, seed_strawberries: { e: '🍓', n: 'Strawberry plants', k: 'seed', p: 10, crop: 'strawberries' }, seed_chilli: { e: '🌶️', n: 'Chilli seeds', k: 'seed', p: 7, crop: 'chilli' }, seed_sunflowers: { e: '🌻', n: 'Sunflower seeds', k: 'seed', p: 8, crop: 'sunflowers' },
  potato: { e: '🥔', n: 'Potato', k: 'crop', p: 6, sell: 4 }, strawberries: { e: '🍓', n: 'Strawberries', k: 'crop', p: 11, sell: 8 }, chilli: { e: '🌶️', n: 'Chilli', k: 'crop', p: 8, sell: 6 }, grapes: { e: '🍇', n: 'Grapes', k: 'crop', p: 9, sell: 6 },
  carrot: { e: '🥕', n: 'Carrot', k: 'crop', p: 6, sell: 4, m: 'fd-carrot' }, lettuce: { e: '🥬', n: 'Lettuce', k: 'crop', p: 6, sell: 4 }, wheat: { e: '🌾', n: 'Wheat', k: 'crop', p: 5, sell: 3 }, tomato: { e: '🍅', n: 'Tomato', k: 'crop', p: 9, sell: 7, m: 'fd-tomato' },
  corn: { e: '🌽', n: 'Corn', k: 'crop', p: 9, sell: 7 }, pumpkin: { e: '🎃', n: 'Pumpkin', k: 'crop', p: 20, sell: 16, m: 'fd-pumpkin' }, watermelon: { e: '🍉', n: 'Watermelon', k: 'crop', p: 24, sell: 20 },
  // fish
  f_redsnapper: { e: '🐟', n: 'Red snapper', k: 'fish', sell: 10, m: 'fs-redsnapper' }, f_tuna: { e: '🐟', n: 'Tuna', k: 'fish', sell: 14, m: 'fs-tuna' }, f_bluetang: { e: '🐠', n: 'Blue tang', k: 'fish', sell: 12, m: 'fs-bluetang' },
  f_clownfish: { e: '🐠', n: 'Clownfish', k: 'fish', sell: 12, m: 'fs-clownfish' }, f_butterflyfish: { e: '🐠', n: 'Butterflyfish', k: 'fish', sell: 13, m: 'fs-butterflyfish' }, f_koi: { e: '🎏', n: 'Koi', k: 'fish', sell: 26, m: 'fs-koi' },
  f_puffer: { e: '🐡', n: 'Pufferfish', k: 'fish', sell: 28, m: 'fs-puffer' }, f_betta: { e: '🐠', n: 'Betta', k: 'fish', sell: 24, m: 'fs-betta' }, f_lionfish: { e: '🐠', n: 'Lionfish', k: 'fish', sell: 30, m: 'fs-lionfish' },
  f_swordfish: { e: '🗡️', n: 'Swordfish', k: 'fish', sell: 70, m: 'fs-swordfish' }, f_sunfish: { e: '🌞', n: 'Sunfish', k: 'fish', sell: 80, m: 'fs-sunfish' }, f_anglerfish: { e: '🏮', n: 'Anglerfish', k: 'fish', sell: 160, m: 'fs-anglerfish' }, f_shark: { e: '🦈', n: 'Shark', k: 'fish', sell: 200, m: 'fs-shark' },
  // market + quests + home
  honey: { e: '🍯', n: 'Honey jar', k: 'gift', p: 18 }, bracelet: { e: '📿', n: 'Handmade bracelet', k: 'gift', p: 40 }, plant: { e: '🪴', n: 'Potted plant', k: 'decor', p: 22 }, fairy_lights: { e: '✨', n: 'Fairy lights', k: 'decor', p: 30 },
  painting: { e: '🖼️', n: 'Little painting', k: 'decor', p: 45 }, candle: { e: '🕯️', n: 'Scented candle', k: 'gift', p: 12 }, compass: { e: '🧭', n: 'Old compass', k: 'gift' }, parcel: { e: '📦', n: 'Parcel', k: 'parcel' },
  bouquet: { e: '💐', n: "Meera's bouquet", k: 'parcel' }, pizza_box: { e: '📦', n: 'Pizza delivery', k: 'parcel' }, lost_book: { e: '📕', n: "Anaya's lost book", k: 'parcel' }, rod: { e: '🎣', n: 'Fishing rod', k: 'tool' }, can: { e: '🪣', n: 'Watering can', k: 'tool' },
};
TP.ITEMS = ITEMS;
const itemName = (id) => (ITEMS[id] ? ITEMS[id].e + ' ' + ITEMS[id].n : id);

/* ── saving: Supabase when signed in, this device otherwise ── */
const Save = {
  coins: 150, data: {}, bag: { rod: 1, can: 1 }, stats: {}, online: false, ledger: [],
  async load() {
    const sb = C.sb;
    if (sb && !C.TEST) {
      try {
        const [a, b, l] = await Promise.all([sb.from('town_save').select('*').eq('id', 1).maybeSingle(), sb.from('town_player').select('*').eq('author', AUTH()).maybeSingle(), sb.from('town_ledger').select('*').order('created_at', { ascending: false }).limit(40)]);
        if (a.error) throw a.error;
        if (a.data) { this.coins = a.data.coins; this.data = a.data.data || {}; this.online = true; }
        if (b.data) { this.bag = Object.assign({ rod: 1, can: 1 }, b.data.bag || {}); this.stats = b.data.stats || {}; } else this.savePlayer();
        if (l.data) this.ledger = l.data.map((r) => ({ w: r.author === 2 ? 'M' : 'J', d: r.delta, r: r.reason, b: r.balance, t: r.created_at }));
      } catch (e) { console.warn('town save', e); }
    }
    if (!this.online) { const l = LS('save', null); if (l) { this.coins = l.coins; this.data = l.data || {}; this.bag = Object.assign({ rod: 1, can: 1 }, l.bag || {}); this.stats = l.stats || {}; this.ledger = l.ledger || []; } }
  },
  local() { LSset('save', { coins: this.coins, data: this.data, bag: this.bag, stats: this.stats, ledger: this.ledger.slice(0, 40) }); },
  async tx(delta, reason) {
    delta = Math.round(delta); if (!delta) return true;
    if (this.coins + delta < 0) { C.toast('🪙  Not enough coins — you have ' + this.coins, 2600); SFX2.no(); return false; }
    if (this.online) {
      try { const { data, error } = await C.sb.rpc('town_tx', { p_delta: delta, p_reason: reason || '' }); if (error) throw error; this.coins = data; }
      catch (e) { const m = String((e && e.message) || ''); C.toast(/not enough/.test(m) ? '🪙  Not enough coins' : '🪙  The bank is busy, try again', 2600); return false; }
    } else this.coins += delta;
    this.ledger.unshift({ w: C.me, d: delta, r: reason || '', b: this.coins, t: new Date().toISOString() }); this.ledger.length = Math.min(this.ledger.length, 40);
    this.local(); HUD.update(true); coinPop(delta); C.sendEvent('town', { t: 'coins', v: this.coins, d: delta, r: reason || '' }); return true;
  },
  async set(key, value, quiet) {
    this.data[key] = value; this.local(); if (!quiet) C.sendEvent('town', { t: 'set', k: key, v: value });
    if (this.online) { try { const { error } = await C.sb.rpc('town_set', { p_key: key, p_value: value }); if (error) throw error; } catch (e) { console.warn('town set', key, e); } }
  },
  savePlayer: null,
  give(id, n) { this.bag[id] = (this.bag[id] || 0) + (n || 1); if (this.bag[id] <= 0) delete this.bag[id]; this.local(); this.savePlayer(); },
  has(id, n) { return (this.bag[id] || 0) >= (n || 1); },
  take(id, n) { if (!this.has(id, n)) return false; this.give(id, -(n || 1)); return true; },
  stat(k, d) { this.stats[k] = (this.stats[k] || 0) + (d == null ? 1 : d); this.savePlayer(); return this.stats[k]; },
};
Save.savePlayer = debounce(async () => {
  Save.local(); if (!Save.online) return;
  try { await C.sb.from('town_player').upsert({ author: AUTH(), bag: Save.bag, stats: Save.stats, updated_at: new Date().toISOString() }); } catch (e) { console.warn('town bag', e); }
}, 1200);
TP.Save = Save;

/* ── look: one stylesheet for every town panel ── */
const CSS = `
.tpHud{position:fixed;left:calc(env(safe-area-inset-left,0px) + 12px);top:calc(env(safe-area-inset-top,0px) + 62px);z-index:9;display:flex;flex-direction:column;gap:8px;align-items:flex-start;pointer-events:none}
.tpChip{pointer-events:auto;display:flex;gap:8px;align-items:center;padding:6px 12px;border-radius:999px;background:rgba(18,23,46,.76);color:#f2f4fb;font:600 13px Quicksand,system-ui,sans-serif;border:1px solid rgba(198,211,255,.18);box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer;user-select:none}
.tpChip b{font-weight:700;color:#dfe7ff}
.tpMini{pointer-events:auto;width:90px;height:90px;border-radius:50%;border:2px solid rgba(222,230,255,.6);box-shadow:0 4px 12px rgba(0,0,0,.3);background:#7fb26b;cursor:pointer}
@media (max-width:760px),(max-height:520px){.tpMini{width:74px;height:74px}}
/* rides: no bar across the view. A small caption sits under the round map, and the inside / outside button rides on the map's edge */
.tl-chip,.ol-chip,#heroChip{left:calc(env(safe-area-inset-left,0px) + 12px)!important;right:auto!important;top:var(--dk,202px)!important;transform:none!important;box-sizing:border-box;width:max-content;max-width:min(46vw,200px)!important;text-wrap:balance;flex-wrap:wrap;justify-content:flex-start!important;gap:6px!important;padding:4px 9px!important;border-radius:10px!important;background:rgba(14,18,36,.44)!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;box-shadow:none!important;font:600 12px/1.35 Quicksand,system-ui,sans-serif!important;text-align:left!important;white-space:normal!important;overflow:visible!important;z-index:10!important;pointer-events:none}
.tl-chip button,.ol-chip button{pointer-events:auto;min-height:32px!important;padding:4px 11px!important;font-size:12px!important}
.tl-chip:has(>span:first-child:empty),.ol-chip:has(>span:first-child:empty){background:none!important;padding:0!important}
.dockb{position:absolute!important;left:var(--dkx,70px);top:-38px;width:36px;height:36px;min-height:36px!important;padding:0!important;display:grid;place-items:center;border:0!important;border-radius:50%!important;background:rgba(243,245,251,.95)!important;color:#1a2147!important;box-shadow:0 2px 8px rgba(0,0,0,.3);font-size:18px!important;line-height:1!important;cursor:pointer}
.dockb::after{content:'';position:absolute;inset:-6px;border-radius:50%}
.dockb:focus-visible{outline:2px solid #ffd7a8;outline-offset:2px}
.dockb:active{transform:scale(.94)}
body.nodock .dockb{position:relative!important;left:0;top:0}
.tpCoinPop{position:fixed;left:62px;top:96px;z-index:30;font:700 16px Quicksand,system-ui,sans-serif;color:#dfe7ff;text-shadow:0 2px 6px rgba(0,0,0,.5);pointer-events:none;animation:tpUp 1.4s ease-out forwards}
.tpCoinPop.neg{color:#ffb3b3}
@keyframes tpUp{from{opacity:1;transform:translateY(0)}to{opacity:0;transform:translateY(-36px)}}
.tpCard{width:min(92vw,400px);max-height:min(82vh,720px);overflow:auto;padding:18px 18px 16px;border-radius:22px;background:#f6f7fc;color:#1c2340;font:500 14px Quicksand,system-ui,sans-serif;box-shadow:0 20px 60px rgba(0,0,0,.45)}
.tpCard h2{margin:0 0 4px;font:italic 600 22px 'Playfair Display',Georgia,serif;color:#1a2147}
.tpCard .sub{margin:0 0 12px;color:#5b668c;font-size:13px}
.tpRow{display:flex;gap:8px;align-items:center;justify-content:space-between;padding:9px 10px;border-radius:14px;background:#e6eaf6;margin:6px 0}
.tpRow .nm{flex:1;min-width:0}
.tpRow .nm small{display:block;color:#657096;font-size:11.5px;margin-top:1px}
.tpBtn{border:0;border-radius:12px;padding:8px 12px;font:700 13px Quicksand,system-ui,sans-serif;background:#1f2b58;color:#fff;cursor:pointer;white-space:nowrap}
.tpBtn.alt{background:#d6ddf1;color:#1f2b58}.tpBtn.gold{background:#3c57c9;color:#fff}.tpBtn.green{background:#23765a}.tpBtn:active{transform:scale(.97)}.tpBtn:disabled{opacity:.45;cursor:default}
.tpBtns{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.tpHearts{color:#d6456e;letter-spacing:1px;font-size:13px}
.tpGrid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:6px}
.tpApp{display:flex;flex-direction:column;align-items:center;gap:5px;border:0;background:transparent;font:600 11.5px Quicksand,system-ui,sans-serif;color:#28325a;cursor:pointer;padding:4px 0}
.tpApp i{font-style:normal;display:grid;place-items:center;width:54px;height:54px;border-radius:16px;font-size:26px;background:#fff;box-shadow:0 4px 10px rgba(31,43,88,.14)}
.tpPhone{width:min(92vw,370px);height:min(84vh,700px);border-radius:38px;padding:14px;background:#10152c;box-shadow:0 24px 70px rgba(0,0,0,.55);display:flex;flex-direction:column}
.tpScreen{flex:1;border-radius:28px;overflow:auto;background:#eef1f9;color:#1c2340;font:500 14px Quicksand,system-ui,sans-serif;padding:14px 14px 18px;position:relative}
.tpStatus{display:flex;justify-content:space-between;font:700 12px Quicksand,system-ui,sans-serif;color:#1a2147;margin:0 4px 10px}
.tpScreen h3{margin:4px 0 10px;font:italic 600 20px 'Playfair Display',Georgia,serif;color:#1a2147;display:flex;align-items:center;gap:8px}
.tpBack{border:0;background:#d6ddf1;color:#1a2147;border-radius:10px;padding:4px 10px;font:700 13px Quicksand,system-ui,sans-serif;cursor:pointer}
.tpHome{margin:10px auto 0;width:110px;height:5px;border-radius:5px;background:#5b668c;border:0;cursor:pointer}
.tpBig{font:700 30px Quicksand,system-ui,sans-serif;color:#1a2147}
.tpMeter{height:14px;border-radius:8px;background:#d6ddf1;position:relative;overflow:hidden;margin:10px 0}
.tpMeter i{position:absolute;top:0;bottom:0;background:#3c57c9;border-radius:8px}
.tpMeter b{position:absolute;top:-3px;bottom:-3px;width:4px;background:#1a2147;border-radius:2px}
.tpOrder{font-size:28px;text-align:center;margin:8px 0 2px}
.tpCups{display:flex;gap:6px;justify-content:center;min-height:36px;font-size:24px;margin:6px 0}
.tpKeys{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.tpKeys button{font-size:22px;padding:10px 0;border-radius:14px;border:0;background:#fff;box-shadow:0 3px 8px rgba(31,43,88,.14);cursor:pointer}
.tpHold{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom,0px) + 92px);z-index:9;display:flex;gap:8px;pointer-events:auto}
.tpHold button{border:0;border-radius:999px;padding:8px 14px;font:700 13px Quicksand,system-ui,sans-serif;background:rgba(243,245,251,.96);color:#1a2147;box-shadow:0 6px 16px rgba(0,0,0,.25);cursor:pointer}
.tpBanner{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 64px);transform:translateX(-50%);z-index:12;padding:10px 16px;border-radius:16px;background:rgba(243,245,251,.97);color:#1a2147;font:700 14px Quicksand,system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.3);display:flex;gap:10px;align-items:center;max-width:92vw}
.tpFade{position:fixed;inset:0;z-index:35;background:#0c1024;opacity:0;pointer-events:none;transition:opacity .45s;display:grid;place-items:center;color:#f2f4fb;font:700 18px Quicksand,system-ui,sans-serif}
.tpFade.on{opacity:1;pointer-events:auto}
.tpMap{width:100%;border-radius:16px;display:block;touch-action:none}
.tpTag{display:inline-block;padding:1px 8px;border-radius:999px;background:#d6ddf1;font-size:11px;font-weight:700;color:#1f2b58;margin-left:6px}
.tpEdit{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 22px);transform:translateX(-50%);z-index:14;display:grid;grid-template-columns:repeat(4,52px);gap:8px;padding:10px;border-radius:20px;background:rgba(18,23,46,.82);backdrop-filter:blur(8px)}
.tpEdit button{height:46px;border:0;border-radius:14px;background:#f3f5fb;font:700 18px Quicksand,system-ui,sans-serif;color:#1a2147;cursor:pointer}
body.tpEditing #joy,body.tpEditing #side,body.tpEditing #act,body.tpEditing .tpHold{display:none!important}
.tpSec{margin:16px 2px 6px;font:700 13px Quicksand,system-ui,sans-serif;color:#5b668c}
.tpGrid[data-g=go] .tpApp i{background:#dbe5ff}.tpGrid[data-g=us] .tpApp i{background:#fbdfe8}.tpGrid[data-g=fun] .tpApp i{background:#e5defb}.tpGrid[data-g=work] .tpApp i{background:#d5efe4}.tpGrid[data-g=set] .tpApp i{background:#dfe4f0}
.tpApp{min-width:0;line-height:1.2;text-align:center}.tpApp i{transition:transform .14s}.tpApp:active i{transform:scale(.92)}
.tpScreen{scrollbar-width:thin;scrollbar-color:#b9c3e0 transparent;touch-action:pan-y;overscroll-behavior:contain}
.tpBtn:focus-visible,.tpApp:focus-visible,.tpBack:focus-visible{outline:2px solid #3c57c9;outline-offset:2px}
`;
function injectCSS() { const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); }

/* ── a card in the castle's overlay ── */
function card(title, sub) { const c = el('div', 'tpCard'); c.append(el('h2', '', title)); if (sub) c.append(el('p', 'sub', sub)); c.addEventListener('pointerdown', (e) => e.stopPropagation()); return c; }
function button(text, fn, cls) { const b = el('button', 'tpBtn' + (cls ? ' ' + cls : ''), text); b.type = 'button'; b.onclick = (e) => { e.stopPropagation(); fn(e); }; return b; }
function row(name, small, right) { const r = el('div', 'tpRow'), n = el('div', 'nm', name); if (small) n.append(el('small', '', small)); r.append(n); if (right) [].concat(right).forEach((x) => r.append(x)); return r; }
const open = (node) => C.openOverlay(node);
const close = () => C.closeOverlay();
TP.ui = { el, card, row, button, open, close };
function coinPop(d) { const p = el('div', 'tpCoinPop' + (d < 0 ? ' neg' : ''), (d > 0 ? '+' : '') + d + ' 🪙'); document.body.append(p); setTimeout(() => p.remove(), 1500); }
function banner(html, ms, actions) {
  const b = el('div', 'tpBanner'); const t = el('div', ''); t.textContent = html; b.append(t); (actions || []).forEach((a) => b.append(button(a[0], () => { b.remove(); a[1](); }, a[2])));
  document.body.append(b); if (ms) setTimeout(() => b.remove(), ms); return b;
}
function fadeTravel(msg, fn) { const f = HUD.fade; f.textContent = msg || ''; f.classList.add('on'); setTimeout(() => { try { fn(); } catch (e) { console.warn(e); } setTimeout(() => f.classList.remove('on'), 350); }, 650); }

/* ── models: the converted town kit; loaded on first use ── */
const Models = {
  pending: {},
  async need(names) {
    const miss = names.filter((n) => !C.kitHas(n) && !(n.indexOf('an-') === 0 && C.KIT.anim[n.slice(3)]));
    await Promise.all(miss.map((n) => this.pending[n] || (this.pending[n] = (async () => {
      try { const g = await C.loadGLB(C.KIT.dir + n + '.glb'); if (n.indexOf('an-') === 0) C.kitPrepAnim(n.slice(3), g); else C.kitPrep(n, g.scene); }
      catch (e) { console.warn('town model', n, e); }
    })())));
  },
  mesh(name, size) { if (!C.kitHas(name)) return null; return C.kitMeshFor(name, size); },
};
TP.Models = Models;

/* ── sound effects (WebAudio, quiet, and off when the music is off) ── */
const SFX2 = {
  ctx() { const a = C.actx || window.__townActx; if (a) return a; try { window.__townActx = new (window.AudioContext || window.webkitAudioContext)(); return window.__townActx; } catch (e) { return null; } },
  ok() { return C.prefs.music && !document.hidden; },
  tone(f, d, type, v, slide) { if (!this.ok()) return; const a = this.ctx(); if (!a) return; const o = a.createOscillator(), g = a.createGain(), t = a.currentTime; o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v || 0.08, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.05); },
  coin() { this.tone(988, 0.08, 'square', 0.04); setTimeout(() => this.tone(1319, 0.22, 'square', 0.04), 70); },
  no() { this.tone(220, 0.18, 'triangle', 0.06, 160); },
  ding() { this.tone(1046, 0.35, 'sine', 0.07); setTimeout(() => this.tone(1568, 0.5, 'sine', 0.05), 120); },
  splash() { if (C.SFX && C.SFX.splash) C.SFX.splash(); },
  pop() { if (C.SFX && C.SFX.pop) C.SFX.pop(); else this.tone(660, 0.1, 'sine', 0.06, 990); },
  boom(dist) { if (!this.ok()) return; const a = this.ctx(); if (!a) return; const n = a.sampleRate * 1.2, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3); const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = b; f.type = 'lowpass'; f.frequency.value = 380; g.gain.value = clamp(0.5 - (dist || 0) / 400, 0.05, 0.5); s.connect(f).connect(g).connect(a.destination); s.start(); },
  thunder() { this.boom(120); setTimeout(() => this.boom(200), 260); },
};
TP.SFX2 = SFX2;

/* ── the HUD: coins, clock, weather, minimap, the phone button ── */
/* a ride's view button shows only its picture; the words are its tooltip and what a screen reader says */
TP.dockBtn = (b, label) => { if (b._lb === label) return; b._lb = label; const i = label.indexOf(' '), w = i > 0 ? label.slice(i + 1) : label; b.classList.add('dockb'); b.textContent = i > 0 ? label.slice(0, i) : label; b.title = w; b.setAttribute('aria-label', w + (/outside/i.test(w) ? ' view' : '')); };
function dockAt() {   // right under the round map, or under the coins when the map is switched off
  const m = HUD.mini && HUD.mini.offsetParent !== null && HUD.mini.getBoundingClientRect(), c = HUD.chip && HUD.chip.getBoundingClientRect(), on = !!(m && m.height), y = on ? m.bottom : c && c.height ? c.bottom : 62, k = on + ':' + Math.round(y);
  if (k === dockAt.k) return; dockAt.k = k; const s = document.documentElement.style; s.setProperty('--dk', Math.round(y + 7) + 'px'); if (on) s.setProperty('--dkx', Math.round(m.width - 21) + 'px'); document.body.classList.toggle('nodock', !on);
}
const HUD = {
  root: null, chip: null, mini: null, fade: null, holdBar: null, last: '',
  build() {
    this.root = el('div', 'tpHud hidden'); this.chip = el('div', 'tpChip'); this.chip.title = 'Open your phone'; this.chip.onclick = () => Phone.open();
    this.mini = el('canvas', 'tpMini'); this.mini.width = 236; this.mini.height = 236; this.mini.onclick = () => Phone.open('map');
    this.root.append(this.chip, this.mini); document.body.append(this.root);
    this.fade = el('div', 'tpFade'); document.body.append(this.fade);
    this.holdBar = el('div', 'tpHold hidden'); document.body.append(this.holdBar);
    const side = document.getElementById('side'); if (side) { const pb = el('button', 'rbtn', '📱'); pb.type = 'button'; pb.setAttribute('aria-label', 'Phone'); pb.onclick = () => Phone.open(); side.prepend(pb); }
    setInterval(() => { if (!document.hidden) dockAt(); }, 600);
  },
  update(force) {
    const w = Weather.now(), s = '🪙 <b>' + Save.coins + '</b> · ' + w.icon + ' ' + fmtH(Clock.hour());
    if (force || s !== this.last) { this.last = s; this.chip.innerHTML = s; }
    const show = !!C.player.out && document.getElementById('top') && !document.getElementById('top').classList.contains('hidden');
    this.root.classList.toggle('hidden', !show); this.root.style.display = show ? '' : 'none';
  },
};
TP.HUD = HUD;

/* ═══════════════════════════════ PHASE 1 · A LIVING TOWN ═══════════════════════════════ */
const MOBILE = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || /Android|iPhone|iPad/i.test(navigator.userAgent);

function glowTex(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, inner || 'rgba(255,255,255,1)'); gr.addColorStop(0.25, outer || 'rgba(255,220,150,.55)'); gr.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); return t;
}
let GLOW = null, POOL = null;
const addMat = (map, color, op) => new THREE.MeshBasicMaterial({ map, color: color == null ? 0xffffff : color, transparent: true, opacity: op == null ? 1 : op, depthWrite: false, blending: THREE.AdditiveBlending, fog: true });
const spriteMat = (map, color, op) => new THREE.SpriteMaterial({ map, color: color == null ? 0xffffff : color, transparent: true, opacity: op == null ? 1 : op, depthWrite: false, blending: THREE.AdditiveBlending });

/* ── weather: the same sky for both of you (seeded by date and 3-hour block), or set from the phone ── */
const seasonal = () => !(window.TownYear && TownYear.seasonsOn && !TownYear.seasonsOn());   // false when seasons are switched off on this device
const W_KINDS = {
  clear: { icon: '☀️', name: 'Clear', light: 1, cloud: 0.35, grey: 0 }, cloudy: { icon: '⛅', name: 'Cloudy', light: 0.86, cloud: 1, grey: 0.35 },
  rain: { icon: '🌧️', name: 'Rain', light: 0.72, cloud: 1, grey: 0.6, rain: 1 }, storm: { icon: '⛈️', name: 'Thunderstorm', light: 0.56, cloud: 1, grey: 0.8, rain: 1.7, thunder: 1 },
  fog: { icon: '🌫️', name: 'Foggy', light: 0.82, cloud: 0.6, grey: 0.55, fog: 1 }, snow: { icon: '❄️', name: 'Snow', light: 0.9, cloud: 1, grey: 0.45, snow: 1 },
};
const Weather = {
  cur: 'clear', k: { rain: 0, snow: 0, fog: 0, grey: 0, light: 1, cloud: 0.35 }, flash: 0, nextBolt: 0, rainObj: null, snowObj: null, umb: null,
  pickFor(date, block, month) {
    const r = hash(date + '#' + block), m = month;
    const t = (m === 12 || m <= 2) ? [['clear', 0.42], ['cloudy', 0.22], ['fog', 0.12], ['snow', 0.14], ['rain', 0.1]]
      : (m >= 6 && m <= 9) ? [['clear', 0.3], ['cloudy', 0.25], ['rain', 0.3], ['storm', 0.15]]
      : (m >= 3 && m <= 5) ? [['clear', 0.55], ['cloudy', 0.25], ['rain', 0.12], ['storm', 0.04], ['fog', 0.04]]
      : [['clear', 0.5], ['cloudy', 0.24], ['rain', 0.13], ['fog', 0.13]];
    let a = 0; for (const [k, p] of t) { a += p; if (r < a) return k; } return 'clear';
  },
  hold: null, ecl: 1,
  want() {
    if (this.hold) return this.hold;
    if (Q.has('weather') && W_KINDS[Q.get('weather')]) return Q.get('weather');
    const o = Save.data.weather; if (o && o.k && W_KINDS[o.k] && Date.now() < (o.until || 0)) return o.k;
    const k = this.pickFor(Clock.date(), Math.floor(Clock.hour() / 3), Clock.month()), sea = window.TownYear && TownYear.Sea ? TownYear.Sea.pick : 'auto';
    return k === 'snow' && sea !== 'auto' && sea !== 'winter' ? 'cloudy' : k;   // no snowfall when seasons are off or it is set to a warmer one
  },
  now() { return W_KINDS[this.cur] || W_KINDS.clear; },
  set(k, hours) { Save.set('weather', { k, until: Date.now() + (hours || 2) * 3600e3 }); this.cur = k; C.toast(W_KINDS[k].icon + '  ' + W_KINDS[k].name + ' for the next ' + (hours || 2) + ' hours', 2600); HUD.update(true); },
  build() {
    const n = MOBILE ? 700 : 1600, pos = new Float32Array(n * 6), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    for (let i = 0; i < n; i++) { const x = rnd(-35, 35), y = rnd(0, 30), z = rnd(-35, 35); pos.set([x, y, z, x + 0.05, y - 0.7, z], i * 6); }
    this.rainObj = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0xbcd0e6, transparent: true, opacity: 0.45, depthWrite: false })); this.rainObj.frustumCulled = false; this.rainObj.visible = false; C.scene.add(this.rainObj);
    const sn = MOBILE ? 700 : 1500, sp = new Float32Array(sn * 3), sg = new THREE.BufferGeometry(); for (let i = 0; i < sn; i++) sp.set([rnd(-40, 40), rnd(0, 30), rnd(-40, 40)], i * 3); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const st = (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); })();
    this.snowObj = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.22, map: st, transparent: true, depthWrite: false, opacity: 0.95 })); this.snowObj.frustumCulled = false; this.snowObj.visible = false; C.scene.add(this.snowObj);
    this.cur = this.want();
    C.slowHooks.push(() => { const w = this.want(); if (w !== this.cur) { this.cur = w; HUD.update(true); if (outdoors()) C.toast(W_KINDS[w].icon + '  ' + (w === 'rain' ? 'It started to rain' : w === 'storm' ? 'A storm is rolling in' : w === 'snow' ? 'It is snowing!' : w === 'fog' ? 'A soft fog rolls in' : 'The sky is clearing up'), 2600); } });
  },
  step(dt, now) {
    const w = this.now(), k = this.k, f = Math.min(1, dt * 0.5);
    k.rain += ((w.rain || 0) - k.rain) * f; k.snow += ((w.snow || 0) - k.snow) * f; k.fog += ((w.fog || 0) - k.fog) * f; k.grey += (w.grey - k.grey) * f; k.light += (w.light - k.light) * f; k.cloud += (w.cloud - k.cloud) * f;
    const out = outdoors() || (C.player.out && C.KIT.inShop == null), cam = C.camera.position;
    const R = this.rainObj, S = this.snowObj; R.visible = out && k.rain > 0.03; S.visible = out && k.snow > 0.03;
    if (R.visible) {
      R.position.set(cam.x, 0, cam.z); R.material.opacity = 0.18 + 0.32 * Math.min(1, k.rain); const p = R.geometry.attributes.position.array, sp = (18 + 8 * k.rain) * dt;
      for (let i = 0; i < p.length; i += 6) { p[i + 1] -= sp; p[i + 4] -= sp; if (p[i + 4] < 0) { const y = 28 + Math.random() * 4; p[i + 1] = y; p[i + 4] = y - 0.7; } }   const W = window.TownWind; if (W) { const lx = W.x * 0.03, lz = W.z * 0.03; for (let i = 0; i < p.length; i += 6) { p[i + 3] += W.x * 0.8 * dt; p[i + 5] += W.z * 0.8 * dt; if (p[i + 3] > 35) p[i + 3] -= 70; else if (p[i + 3] < -35) p[i + 3] += 70; if (p[i + 5] > 35) p[i + 5] -= 70; else if (p[i + 5] < -35) p[i + 5] += 70; p[i] = p[i + 3] - lx; p[i + 2] = p[i + 5] - lz; } }   /* driven rain leans with the wind */
      R.geometry.attributes.position.needsUpdate = true;
    }
    if (S.visible) {
      S.position.set(cam.x, 0, cam.z); const p = S.geometry.attributes.position.array, t = now / 1000;
      for (let i = 0; i < p.length; i += 3) { p[i + 1] -= (1.1 + (i % 7) * 0.08) * dt; p[i] += (Math.sin(t * 0.9 + i) * 0.4 + (window.TownWind ? TownWind.x * 0.55 : 0)) * dt; if (window.TownWind) { p[i + 2] += TownWind.z * 0.55 * dt; if (p[i] > 40) p[i] -= 80; else if (p[i] < -40) p[i] += 80; if (p[i + 2] > 40) p[i + 2] -= 80; else if (p[i + 2] < -40) p[i + 2] += 80; } if (p[i + 1] < 0) { p[i + 1] = 30; p[i] = rnd(-40, 40); p[i + 2] = rnd(-40, 40); } }
      S.geometry.attributes.position.needsUpdate = true;
    }
    if (w.thunder && out && window.TownSkies) TownSkies.storm(now); else if (w.thunder && out) { if (now > this.nextBolt) { this.nextBolt = now + rnd(7000, 19000); this.flash = 1; setTimeout(() => SFX2.thunder(), rnd(300, 1600)); } }
    this.flash = Math.max(0, this.flash - dt * 2.6);
    this.umbrellas(out && k.rain > 0.3);
  },
  /* umbrellas for you, your partner and the townsfolk when it rains */
  mkUmb(col, big) {
    const g = new THREE.Group(), r = big ? 1.15 : 0.78, can = new THREE.Mesh(new THREE.ConeGeometry(r, 0.38, 12, 1, true), new THREE.MeshLambertMaterial({ color: col, side: THREE.DoubleSide }));
    can.position.y = 0.19; g.add(can); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.0, 5), new THREE.MeshLambertMaterial({ color: 0x3a2a2a })); st.position.y = -0.4; g.add(st); g.userData.umb = true; return g;
  },
  attach(av, on, col, big) {
    if (!av) return; let u = av.userData.tpUmb;
    if (on && (!u || u.userData.big !== !!big)) { if (u) av.remove(u); u = this.mkUmb(col, big); u.userData.big = !!big; u.position.set(big ? 0.35 : 0.18, 2.12, 0.05); u.rotation.z = -0.12; av.add(u); av.userData.tpUmb = u; }
    if (u) u.visible = !!on;
  },
  umbrellas(on) {
    const sw = C.player.swim || C.ride; this.mine = on && !sw && !Home.inside;
    this.attach(C.me3d, this.mine, 0xc8456a, C.HOLD && C.HOLD.on && C.HOLD.lead);
    if (this._npcOn !== on) { this._npcOn = on; const cols = [0x3a7bd5, 0xf2c14e, 0x4cae6a, 0x8a58c8, 0xe58b3a, 0x2e2f38]; C.TOWN.npcs.forEach((n, i) => { if (!n.kid) this.attach(n.av, on, cols[i % cols.length]); }); }
  },
};
TP.Weather = Weather;

/* ── the sky and the night: dimmer light after sunset, stars and a moon, and the fog of the day ── */
const Sky = {
  stars: null, moon: null, clouds: [], cvs: null, last: 0, saved: null, night: 0, lampK: 0, fogC: null,
  build() {
    const n = MOBILE ? 500 : 900, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, e = Math.random() * 1.2 + 0.08, r = 380; p.set([Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, Math.sin(a) * Math.cos(e) * r], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false })); this.stars.renderOrder = -9; this.stars.frustumCulled = false; C.scene.add(this.stars);
    this.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex('rgba(255,255,255,1)', 'rgba(230,236,255,.6)'), fog: false, transparent: true, depthWrite: false, opacity: 0 })); this.moon.scale.set(34, 34, 1); this.moon.renderOrder = -9; C.scene.add(this.moon);
    C.scene.children.forEach((o) => { if (o.isMesh && o.renderOrder === -9 && o.material && o.material.map) this.clouds.push(o); });
    if (C.castle.sky && C.castle.sky.material.map) this.cvs = C.castle.sky.material.map.image;
    this.fogC = new THREE.Color(); this.tmp = new THREE.Color();
    // restore what we changed last frame before the castle's own hooks run, then change it again after them
    C.frameHooks.unshift(() => { if (this.saved) { C.hemi.intensity = this.saved[0]; C.sun.intensity = this.saved[1]; this.saved = null; } });
  },
  paint(force) {
    const now = Date.now(); if (!force && now - this.last < 30000) return; this.last = now; if (!this.cvs) return;
    const s = C.skyAt(Clock.hour()), gr = Weather.k.grey, mix = (c) => c.map((v) => Math.round(v * (1 - gr * 0.65) + 150 * gr * 0.65 * (0.4 + 0.6 * this.dayK)));
    const g = this.cvs.getContext('2d'), H = this.cvs.height, W = this.cvs.width, top = mix(s.top), bot = mix(s.bot), mid = top.map((v, i) => Math.round(v * 0.55 + bot[i] * 0.45));
    const L = g.createLinearGradient(0, 0, 0, H); L.addColorStop(0, `rgb(${top})`); L.addColorStop(0.5, `rgb(${mid})`); L.addColorStop(0.8, `rgb(${bot})`); L.addColorStop(1, `rgb(${bot.map((v) => Math.min(255, v + 14))})`); g.fillStyle = L; g.fillRect(0, 0, W, H);
    C.castle.sky.material.map.needsUpdate = true; this.bot = bot;
  },
  get dayK() { const s = C.skyAt(Clock.hour()); return clamp((s.si - 0.28) / 0.22, 0, 1); },
  post(dt, now) {
    const h = Clock.hour(), s = C.skyAt(h), dk = clamp((s.si - 0.28) / 0.22, 0, 1), out = C.ENV.k * (C.KIT.inShop || Home.inside ? 0 : 1); this.night = 1 - dk; this.paint(false);
    const wk = Weather.k, f = lerp(0.42, 1, dk) * wk.light * Weather.ecl, ef = lerp(1, f, out) + Weather.flash * 1.6 * out;
    this.saved = [C.hemi.intensity, C.sun.intensity]; C.hemi.intensity *= ef; C.sun.intensity *= lerp(1, lerp(0.25, 1, dk) * (wk.light * wk.light) * Weather.ecl * Weather.ecl, out) + Weather.flash * out;
    if (out > 0.02) {
      const fog = C.scene.fog, b = this.bot || [196, 222, 242]; this.fogC.setRGB(b[0] / 255, b[1] / 255, b[2] / 255); this.fogC.multiplyScalar(lerp(0.35, 1, dk));
      fog.color.lerp(this.fogC, out * 0.85); C.scene.background.copy(fog.color);
      const fk = wk.fog, rk = Math.min(1, wk.rain + wk.snow * 0.8); fog.near = lerp(fog.near, lerp(lerp(80, 30, rk), 6, fk), out); fog.far = lerp(fog.far, lerp(lerp(380, 210, rk), 75, fk), out);
      if (C.castle.sky) C.castle.sky.material.color.setScalar(1 + Weather.flash * 0.8);
      const st = clamp((1 - dk) * (1 - wk.cloud * 0.85), 0, 1); this.stars.material.opacity = st * out; this.stars.visible = st * out > 0.02 && !(window.TownCosmos && TownCosmos.S); this.stars.position.copy(C.camera.position);
      const ma = (h >= 18 || h < 6) ? (((h + 6) % 24) / 12) : -1;
      this.moon.visible = ma >= 0 && ma <= 1 && wk.cloud < 0.9 && out > 0.5; if (this.moon.visible) { const el2 = Math.sin(Math.PI * ma) * 0.9 + 0.12; this.moon.position.set(C.camera.position.x - Math.cos(Math.PI * ma) * 300 * Math.cos(el2), Math.sin(el2) * 300, C.camera.position.z - 140); this.moon.material.opacity = 0.9 * (1 - dk) * (1 - wk.cloud * 0.6) * (window.TownSkies && TownSkies.moonOn ? TownSkies.moonGlow : 1); }
      this.clouds.forEach((m) => { m.material.color.setScalar(lerp(0.32, 1, dk) * (1 - wk.grey * 0.45) + Weather.flash * 0.5); m.material.opacity = lerp(0.55, 0.95, wk.cloud); });
    } else { this.stars.visible = false; this.moon.visible = false; }
    const lampWant = (1 - dk > 0.25 || wk.light * Weather.ecl < 0.5 || wk.fog > 0.7) ? 1 : 0; this.lampK += (lampWant - this.lampK) * Math.min(1, dt * 0.8);
  },
};
TP.Sky = Sky;

/* ── lights: lamps glow at night, warm pools on the pavement, car headlights, shop windows ── */
const Lights = {
  glows: null, pools: null, pls: [], heads: [], carL: [],
  build() {
        const name = 'rd-light-curved', inf = C.KIT.info[name], S = 6.3;
    C.KIT.lampSpots.forEach(([x, z]) => {
      let dx = -x, dz = -38 - z;
      if (z < -60 && Math.abs(x) < 12) { dx = -Math.sign(x) || 1; dz = 0; } else if (Math.abs(z + 60) < 10) { dx = 0; dz = z > -60 ? -1 : 1; } else if (Math.abs(z + 120) < 10) { dx = 0; dz = z > -120 ? -1 : 1; } else if (Math.abs(Math.abs(x) - 80) < 10) { dx = -Math.sign(x) * (Math.abs(x) > 80 ? 1 : -1) * -1; dz = 0; }
      const l = Math.hypot(dx, dz) || 1, arm = inf ? Math.hypot(inf.cx, inf.cz) * 2 * S * 0.92 : 0.9, hy = inf ? inf.h * S - 0.35 : 4.4; this.heads.push([x + dx / l * arm, hy, z + dz / l * arm]);
    });
    this.extra.forEach((p) => this.heads.push(p));
    const n = this.heads.length; if (!n) return;
    const sm = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), addMat(GLOW, 0xffd9a0, 1), n), pm = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), addMat(POOL, 0xffc888, 0.55), n), M = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), sc = new THREE.Vector3(), p = new THREE.Vector3();
    this.heads.forEach((hd, i) => { pm.setMatrixAt(i, M.compose(p.set(hd[0], 0.06, hd[2]), q, sc.set(7, 7, 1))); });
    sm.frustumCulled = pm.frustumCulled = false; sm.renderOrder = 3; pm.renderOrder = 2; this.glows = sm; this.pools = pm; C.castle.town.add(sm); C.castle.town.add(pm); this._M = M; this._p = p; this._sc = sc; this._q = new THREE.Quaternion();
    if (!MOBILE) for (let i = 0; i < 3; i++) { const L = new THREE.PointLight(0xffc98a, 0, 16, 1.6); L.position.set(0, -50, 0); C.scene.add(L); this.pls.push(L); }
    // shop doorways: a warm pool on the pavement while they are open after dark
    this.doors = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), addMat(POOL, 0xffcf8f, 0.6), C.SHOPS.length); this.doors.frustumCulled = false; this.doors.renderOrder = 2;
    C.SHOPS.forEach((s, i) => this.doors.setMatrixAt(i, M.compose(p.set(s.doorX != null ? s.doorX : 0, 0.07, -66.4), q, sc.set(s.doorX != null ? 4.2 : 0.001, 3.2, 1)))); C.castle.town.add(this.doors);
    // headlights and tail lights on every car
    const head = spriteMat(GLOW, 0xfff3d0, 0), tail = spriteMat(GLOW, 0xff3030, 0), beam = addMat(POOL, 0xfff0c8, 0);
    C.TOWN.cars.forEach((c) => {
      const L = c.L, W = c.W, grp = [];
      [-1, 1].forEach((sd) => { const h = new THREE.Sprite(head); h.scale.set(0.9, 0.9, 1); h.position.set(sd * W * 0.32, 0.75, L / 2 + 0.1); c.g.add(h); grp.push(h); const t = new THREE.Sprite(tail); t.scale.set(0.6, 0.6, 1); t.position.set(sd * W * 0.32, 0.8, -L / 2 - 0.05); c.g.add(t); grp.push(t); });
      const bm = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.4, 7), beam); bm.rotation.x = -Math.PI / 2; bm.position.set(0, 0.05, L / 2 + 3.6); c.g.add(bm); grp.push(bm); this.carL.push(grp);
    });
    this.mats = { head, tail, beam };
  },
  extra: [],
  step(dt, now) {
    const k = Sky.lampK * C.ENV.k * (C.KIT.inShop || Home.inside ? 0 : 1) * (window.TOWN_GRID == null ? 1 : window.TOWN_GRID); if (!this.glows) return;
    this.glows.visible = this.pools.visible = k > 0.02; this.glows.material.opacity = k; this.pools.material.opacity = 0.5 * k;
    if (this.glows.visible) { const cq = C.camera.quaternion; this.heads.forEach((hd, i) => { this.glows.setMatrixAt(i, this._M.compose(this._p.set(hd[0], hd[1], hd[2]), cq, this._sc.set(2.6, 2.6, 1))); }); this.glows.instanceMatrix.needsUpdate = true; }
    this.mats.head.opacity = k; this.mats.tail.opacity = k * 0.9; this.mats.beam.opacity = k * 0.35;
    this.doors.visible = k > 0.02; this.doors.material.opacity = 0.55 * k;
    // the three real lights follow you from lamp to lamp; each one fades out, moves, and fades back in, so nothing pulses or jumps
    if (this.pls.length && (!this._t || now - this._t > 500)) {
      this._t = now; const px = C.player.x, pz = C.player.z, best = this.heads.map((h) => [h, (h[0] - px) ** 2 + (h[2] - pz) ** 2]).filter((b) => b[1] < 45 * 45).sort((a, b) => a[1] - b[1]).slice(0, 3).map((b) => b[0]);
      const held = this.pls.map((L) => L.userData.at).filter((h) => h && best.includes(h)), free = best.filter((h) => !held.includes(h));
      this.pls.forEach((L) => { if (!L.userData.at || !best.includes(L.userData.at)) L.userData.next = free.shift() || null; });
    }
    const fdt = Math.min(0.1, dt || 0.016);
    this.pls.forEach((L) => { const u = L.userData; u.f = u.f == null ? 0 : u.f;
      if (u.next !== undefined) { u.f = Math.max(0, u.f - fdt * 3); if (u.f <= 0.01) { u.at = u.next; u.next = undefined; if (u.at) L.position.set(u.at[0], u.at[1] - 0.4, u.at[2]); else L.position.y = -50; } }
      else if (u.at) u.f = Math.min(1, u.f + fdt * 1.5);
      L.intensity = 0.9 * k * u.f; });
  },
};
TP.Lights = Lights;

/* ── shop hours: by the real clock, with a CLOSED sign and the keeper gone home ── */
const HOURS = { cafe: [7, 22], bakery: [6, 20], pizza: [11, 23.5], books: [9, 21], cinema: [11, 24], icecream: [10, 23], flowers: [8, 20], toys: [9, 20.5], snack: [7, 24.5], farm: [6, 19.5], fishmarket: [5, 20], market: [9, 17] };
const Hours = {
  always() { return !!LS('always-open', false); },
  open(id) { if (this.always()) return true; const h = HOURS[id]; if (!h) return true; let t = Clock.hour(); if (h[1] > 24 && t < h[1] - 24) t += 24; return t >= h[0] && t < h[1]; },
  label(id) { const h = HOURS[id]; return h ? fmtH(h[0]).replace(':00', '') + ' – ' + fmtH(h[1]).replace(':00', '') : 'always'; },
  signs: {}, keepers: {}, lastToast: 0,
  build() {
    const find = (x, z) => { let best = null, bd = 0.6; C.castle.town.children.forEach((o) => { if (o.userData && o.userData.who === 'N' && o.userData.body) { const d = Math.hypot(o.position.x - x, o.position.z - z); if (d < bd) { bd = d; best = o; } } }); return best; };
    C.SHOPS.forEach((s) => {
      if (s.doorX == null) return; this.keepers[s.id] = find(s.sx, -67.4);
      const [c, g] = C.mkCanvas(256, 128); g.fillStyle = '#5a2a3e'; g.beginPath(); g.roundRect ? g.roundRect(4, 4, 248, 120, 18) : g.rect(4, 4, 248, 120); g.fill(); g.strokeStyle = '#ffd98a'; g.lineWidth = 4; g.stroke();
      g.fillStyle = '#fff4e6'; g.textAlign = 'center'; g.font = '700 44px Quicksand, sans-serif'; g.fillText('CLOSED', 128, 62); g.font = '600 22px Quicksand, sans-serif'; g.fillText('opens ' + fmtH(HOURS[s.id] ? HOURS[s.id][0] : 9).replace(':00', ''), 128, 98);
      const m = new THREE.Mesh(C.unitPlane, new THREE.MeshBasicMaterial({ map: C.canvasTex(c), transparent: true })); m.scale.set(1.3, 0.65, 1); m.position.set(s.doorX, 1.75, -67.9); m.visible = false; C.castle.town.add(m); this.signs[s.id] = m;
    });
    C.KIT_STALLS.forEach((st) => { const bk = [Math.sin(st.rot) * 1.05, Math.cos(st.rot) * 1.05]; this.keepers[st.id] = find(st.x - bk[0], st.z - bk[1]); });
    this.tick(); C.slowHooks.push(() => this.tick());
  },
  tick() {
    Object.keys(this.keepers).forEach((id) => { const k = this.keepers[id]; if (k) k.position.y = this.open(id) ? 0 : -60; });
    Object.keys(this.signs).forEach((id) => { this.signs[id].visible = !this.open(id); });
    if (Lights.doors) { const M = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)); C.SHOPS.forEach((s, i) => { if (s.doorX == null) return; const o = this.open(s.id); Lights.doors.setMatrixAt(i, M.compose(new THREE.Vector3(s.doorX, 0.07, -66.4), q, new THREE.Vector3(o ? 4.2 : 0.001, o ? 3.2 : 0.001, 1))); }); Lights.doors.instanceMatrix.needsUpdate = true; }
  },
};
TP.canEnter = (s) => {
  if (Hours.open(s.id)) return true;
  const now = performance.now(); if (now - Hours.lastToast > 3500) { Hours.lastToast = now; C.toast('🔒  ' + s.emoji + ' ' + s.name + ' is closed now — open ' + Hours.label(s.id) + ' 🌙', 3200); SFX2.no(); }
  C.player.z = Math.max(C.player.z, -66.2); return false;
};
TP.Hours = Hours;

/* ── sounds of the town: waves, wind, rain, the fountain, traffic, birds by day and crickets by night ── */
const Amb = {
  on: false, src: {}, master: null, nextBird: 0, nextCricket: 0, nextGull: 0,
  start() {
    if (this.on) return; const a = SFX2.ctx(); if (!a) return; if (a.state === 'suspended') a.resume().catch(() => {}); this.on = true; this.a = a;
    this.master = a.createGain(); this.master.gain.value = 0; this.master.connect(a.destination);
    const noise = (type) => { const n = a.sampleRate * 3, b = a.createBuffer(1, n, a.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; if (type === 'brown') { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.5; } else d[i] = w; } const s = a.createBufferSource(); s.buffer = b; s.loop = true; s.start(0, Math.random() * 2); return s; };
    const chain = (type, ft, fr, q) => { const s = noise(type), f = a.createBiquadFilter(), g = a.createGain(); f.type = ft; f.frequency.value = fr; f.Q.value = q || 0.7; g.gain.value = 0; s.connect(f).connect(g).connect(this.master); return g; };
    this.src.waves = chain('brown', 'lowpass', 520); this.src.wind = chain('brown', 'bandpass', 380, 0.5); this.src.rain = chain('white', 'highpass', 900); this.src.fountain = chain('white', 'bandpass', 2400, 0.6); this.src.traffic = chain('brown', 'lowpass', 180);
    this.src.siren = (() => { const o = a.createOscillator(), lfo = a.createOscillator(), lg = a.createGain(), g = a.createGain(); o.type = 'triangle'; o.frequency.value = 760; lfo.frequency.value = 0.55; lg.gain.value = 190; lfo.connect(lg).connect(o.frequency); g.gain.value = 0; o.connect(g).connect(this.master); o.start(); lfo.start(); return g; })();
  },
  set(name, v, dt) { const g = this.src[name]; if (!g) return; const c = g.gain.value; g.gain.value = c + (v - c) * Math.min(1, dt * 2); },
  chirp(f0, f1, d, v, type) { const a = this.a, o = a.createOscillator(), g = a.createGain(), t = a.currentTime; o.type = type || 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + d * 0.2); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(this.master); o.start(t); o.stop(t + d + 0.02); },
  step(dt, now) {
    if (!this.on) return; const want = C.prefs.music && !document.hidden ? 1 : 0, m = this.master.gain; m.value += (want * 0.9 - m.value) * Math.min(1, dt * 1.5);
    const out = outdoors() ? 1 : 0, px = C.player.x, pz = C.player.z, wk = Weather.k, night = Sky.night;
    const sea = clamp(1 - (px - C.SEA_X2) / 55, 0, 1); const own = window.TownSound && TownSound.on ? 0 : 1; this.set('waves', own * out * (0.05 + 0.14 * sea) * (0.75 + 0.25 * Math.sin(now / 2600)), dt);
    this.set('wind', own * out * (0.025 + 0.05 * wk.rain + 0.03 * wk.snow) * (0.7 + 0.3 * Math.sin(now / 3900)), dt);
    this.set('rain', (C.player.out ? 1 : 0.25) * 0.09 * Math.min(1.3, wk.rain), dt);
    const fd = Math.hypot(px, pz + 38); this.set('fountain', out * clamp(1 - fd / 22, 0, 1) * 0.06, dt);
    let cd = 1e9; C.TOWN.cars.forEach((c) => { if (c.v > 1) cd = Math.min(cd, Math.hypot(c.pos.x - px, c.pos.z - pz)); }); this.set('traffic', out * clamp(1 - cd / 45, 0, 1) * 0.16, dt);
    let sd = 1e9; Traffic.emerg.forEach((c) => { if (c.siren) sd = Math.min(sd, Math.hypot(c.pos.x - px, c.pos.z - pz)); }); this.set('siren', out * clamp(1 - sd / 90, 0, 1) * 0.035, dt);
    if (!out || !want) return;
    if (night < 0.5 && wk.rain < 0.3 && now > this.nextBird) { this.nextBird = now + rnd(1500, 5500); const b = rnd(2400, 3600), n = 2 + (Math.random() * 3 | 0); for (let i = 0; i < n; i++) setTimeout(() => this.chirp(b * rnd(0.9, 1.1), b * rnd(1.2, 1.6), 0.09, 0.02), i * 120); }
    if (night > 0.6 && wk.rain < 0.3 && now > this.nextCricket) { this.nextCricket = now + rnd(400, 1400); for (let i = 0; i < 3; i++) setTimeout(() => this.chirp(4400, 4300, 0.035, 0.008, 'square'), i * 70); }
    if (sea > 0.4 && night < 0.5 && now > this.nextGull) { this.nextGull = now + rnd(6000, 16000); this.chirp(1500, 900, 0.35, 0.018, 'sawtooth'); setTimeout(() => this.chirp(1450, 850, 0.3, 0.014, 'sawtooth'), 380); }
  },
};
TP.Amb = Amb;

/* ── traffic: lights at the two avenue crossings, zebra lines, sirens now and then ── */
const XINGS = [-60, -120], CYCLE = 34;
const Traffic = {
  emerg: [], heads: [], peds: [],
  phase() { const t = (Date.now() / 1000) % CYCLE; return t < 22 ? 'go' : t < 25 ? 'amber' : 'stop'; },
  build() {
    const T = C.castle.town, white = new THREE.MeshLambertMaterial({ color: 0xf4f1e6 }), bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.02, 1), white, 16), M = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    let i = 0; XINGS.forEach((zc) => { for (let x = -3.5; x <= 3.6; x += 1) bars.setMatrixAt(i++, M.compose(p.set(x, 0.045, zc), q, s.set(1, 1, 8.6))); }); bars.count = i; bars.frustumCulled = false; T.add(bars);
    const pole = new THREE.MeshLambertMaterial({ color: 0x2d2a30 }), mk = (x, z, ry) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; T.add(g);
      const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.2, 6), pole); pl.position.y = 1.6; g.add(pl); const bx = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.95, 0.26), pole); bx.position.y = 3.55; g.add(bx);
      const L = ['#ff3b30', '#ffb020', '#34d058'].map((c, k) => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.11, 12), new THREE.MeshBasicMaterial({ color: 0x222222 })); m.position.set(0, 3.85 - k * 0.3, 0.135); g.add(m); m.userData.on = new THREE.Color(c); return m; });
      const gl = new THREE.Sprite(spriteMat(GLOW, 0xffffff, 0)); gl.scale.set(1.1, 1.1, 1); g.add(gl); this.heads.push({ L, gl });
      // a walk / don't walk box facing the avenue
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, 0.12), pole); ped.position.set(0, 2.5, 0); g.add(ped); const pf = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), new THREE.MeshBasicMaterial({ color: 0x222222 })); pf.position.set(0, 2.5, -0.065); pf.rotation.y = Math.PI; g.add(pf); this.peds.push(pf);
      C.colliders.push({ x1: x - 0.12, x2: x + 0.12, z1: z - 0.12, z2: z + 0.12, on: true, fl: -1, soft: true });
    };
    XINGS.forEach((zc) => { [[-5.2, zc + 5.4, Math.PI / 2], [5.2, zc - 5.4, -Math.PI / 2], [5.2, zc + 5.4, -Math.PI / 2], [-5.2, zc - 5.4, Math.PI / 2]].forEach(([x, z, r]) => mk(x, z, r)); });
    this.emerg = C.TOWN.cars.filter((c) => /police|ambulance|firetruck/.test(c.kind || ''));
    this.emerg.forEach((c) => { const r = new THREE.Sprite(spriteMat(GLOW, 0xff2030, 0)), b = new THREE.Sprite(spriteMat(GLOW, 0x2060ff, 0)); [r, b].forEach((sp, k) => { sp.scale.set(1.3, 1.3, 1); sp.position.set((k ? 0.35 : -0.35), 2.0, 0); c.g.add(sp); }); c.bar = [r, b]; c.top0 = c.top; c.next = performance.now() + rnd(60000, 200000); });
    this.lastP = '';
  },
  step(dt, now) {
    const ph = this.phase(); if (ph !== this.lastP) { this.lastP = ph; const idx = ph === 'go' ? 2 : ph === 'amber' ? 1 : 0; this.heads.forEach((h) => h.L.forEach((m, k) => m.material.color.copy(k === idx ? m.userData.on : new THREE.Color(0x222222)))); this.peds.forEach((m) => m.material.color.set(ph === 'stop' ? 0xffffff : 0xff5a3a)); }
    const k = Math.max(0.35, Sky.lampK) * C.ENV.k; this.heads.forEach((h) => { const on = h.L.find((m) => m.material.color.getHex() !== 0x222222); if (on) { h.gl.position.copy(on.position); h.gl.material.color.copy(on.material.color); h.gl.material.opacity = 0.55 * k; } });
    this.emerg.forEach((c) => {
      if (!c.siren && now > c.next) { c.siren = now + 35000; c.top = c.top0 * 1.45; }
      if (c.siren && now > c.siren) { c.siren = 0; c.top = c.top0; c.next = now + rnd(150000, 320000); }
      const on = !!c.siren, bl = Math.floor(now / 260) % 2; c.bar[0].material.opacity = on && bl ? 1 : 0; c.bar[1].material.opacity = on && !bl ? 1 : 0;
    });
  },
  /* called by castle.html's traffic loop: how far ahead must this car stop? */
  gap(c, look) {
    const ph = this.phase(); if (ph === 'go' || c.siren) return Infinity; const tmp = this._t || (this._t = { x: 0, z: 0, h: 0 }), half = c.L / 2;
    C.lanePos(c.lane, c.s, tmp); if (Math.abs(tmp.x) < 7 && XINGS.some((z) => Math.abs(tmp.z - z) < 6)) return Infinity;      // already in the crossing: clear it
    for (let k = 0; k <= look + 8; k += 1) { C.lanePos(c.lane, c.s + half + k, tmp); if (Math.abs(tmp.x) < 6.8 && XINGS.some((z) => Math.abs(tmp.z - z) < 5.5)) { if (ph === 'amber' && k < 4) return Infinity; return k + 0.2; } }
    return Infinity;
  },
};
TP.carGap = (c, look) => { try { return Traffic.gap(c, look); } catch (e) { return Infinity; } };
TP.Traffic = Traffic;

/* ═══════════════════════════════ PHASE 2 · A TOWN THAT WORKS ═══════════════════════════════ */

/* ── what each shop sells (and what it buys back) ── */
const MENU = {
  cafe: ['cappuccino', 'iced_latte', 'mocha', 'matcha', 'cheesecake'], bakery: ['croissant', 'sourdough', 'cupcake', 'donut'], pizza: ['margherita', 'four_cheese', 'paneer'],
  books: ['love_story', 'poems', 'star_atlas'], cinema: ['ticket', 'popcorn'], icecream: ['vanilla', 'strawberry', 'choc_cone', 'popsicle'], flowers: ['tulips', 'rose', 'sunflowers', 'plant'],
  toys: ['teddy', 'kite', 'yoyo'], snack: ['hotdog', 'fries', 'soda', 'popsicle', 'donut'],
  farm: ['seed_carrot', 'seed_lettuce', 'seed_wheat', 'seed_tomato', 'seed_corn', 'seed_pumpkin', 'seed_watermelon', 'seed_potato', 'seed_strawberries', 'seed_chilli', 'seed_sunflowers', 'carrot', 'tomato', 'pumpkin'],
  fishmarket: [], market: ['honey', 'bracelet', 'candle', 'fairy_lights', 'painting', 'plant'],
};
const BUYS = { farm: 'crop', fishmarket: 'fish' };
const KEEPER_OF = { cafe: 'Mia', bakery: 'Rohan', pizza: 'Luca', books: 'Anaya', cinema: 'Vikram', icecream: 'Sara', flowers: 'Meera', toys: 'Arjun', snack: 'Chotu', farm: 'Hari', fishmarket: 'Captain Ravi', market: 'Nila' };

/* ── friends: every shopkeeper remembers you (shared between you two) ── */
const Friends = {
  pts(name) { return ((Save.data.friends || {})[name]) || 0; },
  hearts(name) { return Math.min(5, Math.floor(this.pts(name) / 5)); },
  add(name, n) { const f = Object.assign({}, Save.data.friends || {}), before = this.hearts(name); f[name] = Math.min(25, (f[name] || 0) + (n || 1)); Save.set('friends', f); const after = this.hearts(name); if (after > before) { C.toast('💗  ' + name + ' likes you more — ' + '♥'.repeat(after) + '♡'.repeat(5 - after), 3200); SFX2.ding(); } },
  heartStr(name) { const h = this.hearts(name); return '♥'.repeat(h) + '♡'.repeat(5 - h); },
  line(s, keeperName) {
    const h = this.hearts(keeperName), hr = Clock.hour(), p = partner(), lastP = Save.ledger.find((e) => e.w === p && e.d < 0 && (e.r || '').indexOf(s.name + ':') === 0 && Date.now() - new Date(e.t).getTime() < 3 * 864e5);
    const mine = Save.stats['usual_' + s.id], tod = hr < 11 ? 'Good morning! ' : hr >= 20 ? 'Out late tonight? ' : '';
    if (lastP && Math.random() < 0.6) return p + ' stopped by and got ' + (lastP.r.split(': ')[1] || 'something nice') + ' 💕 ' + (h >= 2 ? 'You two are adorable.' : '');
    if (mine && h >= 1) return tod + (h >= 3 ? 'My favourite customer! ' : 'Back again! ') + 'The usual — ' + itemName(mine) + '?';
    if (h >= 4) return tod + 'You are practically family now 💗';
    return tod + (s.greet || 'Welcome!');
  },
  price(keeperName, p) { return this.hearts(keeperName) >= 3 ? Math.max(1, Math.round(p * 0.9)) : p; },
};
TP.Friends = Friends;

/* ── buying ── */
async function buy(s, id, keeperAv) {
  const it = ITEMS[id], kn = KEEPER_OF[s.id] || s.keeper, price = Friends.price(kn, it.p);
  if (!(await Save.tx(-price, s.name + ': ' + it.n))) return false;
  Save.give(id, 1); Save.stats['usual_' + s.id] = id; Save.stat('bought'); Friends.add(kn, 1); SFX2.coin();
  if (keeperAv) C.showTextBubble(keeperAv, pick(['Enjoy! ', 'Here you go! ', 'Thank you! ']) + it.e);
  C.floatHearts({ x: C.player.x, y: 2.2, z: C.player.z }, 2, 0.4); Quests.on('buy', { id, shop: s.id });
  return true;
}
async function sell(s, id, keeperAv) {
  const it = ITEMS[id]; if (!Save.has(id)) return; const n = Save.bag[id]; Save.take(id, n);
  await Save.tx(it.sell * n, s.name + ': sold ' + n + '× ' + it.n); SFX2.coin(); if (keeperAv) C.showTextBubble(keeperAv, 'Lovely ' + it.e + ' thank you!'); Friends.add(KEEPER_OF[s.id], 1);
}

/* ── the shop card (replaces the castle's simple one) ── */
TP.shopUI = function (s, keeper) {
  const kn = KEEPER_OF[s.id] || s.keeper || 'the keeper', c = card(s.emoji + '  ' + s.name, '');
  if (!Hours.open(s.id)) { c.append(el('p', 'sub', '🔒  Closed right now. Open ' + Hours.label(s.id) + '. ' + kn + ' has gone home for the night 🌙')); const b = el('div', 'tpBtns'); b.append(button('Okay', close, 'alt')); c.append(b); return c; }
  const who = el('p', 'sub'); who.innerHTML = '<b>' + kn + '</b> <span class="tpHearts">' + Friends.heartStr(kn) + '</span><br>“' + Friends.line(s, kn).replace(/</g, '&lt;') + '”'; c.append(who);
  const wallet = el('p', 'sub', '🪙 ' + Save.coins + ' coins' + (Friends.hearts(kn) >= 3 ? '  ·  friend price −10%' : '')); c.append(wallet);
  const usual = Save.stats['usual_' + s.id];
  if (usual && Friends.hearts(kn) >= 1 && ITEMS[usual] && (MENU[s.id] || []).includes(usual)) c.append(row('⚡ The usual: ' + itemName(usual), Friends.price(kn, ITEMS[usual].p) + ' 🪙', button('Yes please', async () => { if (await buy(s, usual, keeper)) { close(); Held.hold(usual); } }, 'gold')));
  (MENU[s.id] || []).forEach((id) => {
    const it = ITEMS[id]; if (!it) return; const pr = Friends.price(kn, it.p);
    const sub = it.k === 'seed' ? 'Plant it in Our Garden · grows in ' + (CROPS[it.crop] ? CROPS[it.crop].h + 'h' : 'a while') : it.k === 'ticket' ? 'Watch “Our Story” on the big screen' : it.k === 'decor' ? 'For our home' : (Save.bag[id] ? 'You have ' + Save.bag[id] : '');
    c.append(row(it.e + '  ' + it.n, sub, button(pr + ' 🪙', async () => {
      if (!(await buy(s, id, keeper))) return;
      if (id === 'ticket') { Save.take('ticket'); close(); C.kitCinema(); Quests.on('movie'); return; }
      if (it.k === 'food' || it.k === 'drink' || it.k === 'flower' || it.k === 'gift' || it.k === 'book') { close(); Held.hold(id); C.toast(it.e + '  ' + it.n + ' — it is in your hand. Open 👜 to put it away', 2800); } else { close(); C.toast(it.e + '  ' + it.n + ' is in your bag 👜', 2400); }
    })));
  });
  const buysK = BUYS[s.id];
  if (buysK) { const have = Object.keys(Save.bag).filter((id) => ITEMS[id] && ITEMS[id].k === buysK); if (have.length) { c.append(el('p', 'sub', 'Sell to ' + kn + ':')); have.forEach((id) => { const it = ITEMS[id], n = Save.bag[id]; c.append(row(it.e + '  ' + it.n + ' ×' + n, it.sell + ' 🪙 each', button('Sell ' + (it.sell * n) + ' 🪙', () => { sell(s, id, keeper); close(); }, 'green'))); }); } else if (buysK === 'fish') c.append(el('p', 'sub', 'Bring me fish from the pier and I will buy them 🐟')); }
  if (s.id === 'cafe') c.append(row('☕  Work a barista shift', '60 seconds of orders · earn coins and tips', button('Start', () => { close(); Barista.start(keeper); }, 'green')));
  Quests.forKeeper(kn).forEach((q) => c.append(q));
  if (s.special === 'cinema') c.append(row('🎬  Just watch', 'Free preview of “Our Story”', button('Watch', () => { close(); C.kitCinema(); }, 'alt')));
  const b = el('div', 'tpBtns'); b.append(button('Maybe later', close, 'alt')); c.append(b); return c;
};

/* ── things in your hand: food you can eat, gifts you can give ── */
const Held = {
  id: '', obj: null, onAv: null,
  emojiSprite(e, size) { const [c, g] = C.mkCanvas(128, 128); g.font = '96px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(e, 64, 72); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: C.canvasTex(c), transparent: true, depthWrite: false })); s.scale.set(size || 0.34, size || 0.34, 1); return s; },
  async make(id) {
    const it = ITEMS[id]; if (!it) return null;
    if (it.m) { await Models.need([it.m]); const m = Models.mesh(it.m, it.k === 'fish' ? 0.55 : it.k === 'crop' ? 0.3 : 0.24); if (m) return m; }
    if (id === 'parcel' || id === 'pizza_box') { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.34, 0.42), new THREE.MeshLambertMaterial({ color: id === 'parcel' ? 0xc49a6c : 0xf4ead8 })); g.add(b); const t = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.02, 0.08), new THREE.MeshLambertMaterial({ color: id === 'parcel' ? 0x8a6a4a : 0xc9453a })); t.position.y = 0.17; g.add(t); g.userData.carry = true; return g; }
    return this.emojiSprite(it.e);
  },
  /* where an item sits on any avatar: the right hand for real avatars, the arm end for classic ones, in front of the chest when carried */
  async put(av, id) {
    if (!av) return null; if (av.userData.tpHeld) { av.userData.tpHeld.parent && av.userData.tpHeld.parent.remove(av.userData.tpHeld); av.userData.tpHeld = null; av.userData.tpHeldId = ''; }
    if (!id) return null; av.userData.tpHeldId = id; const o = await this.make(id); if (!o || av.userData.tpHeldId !== id) return null; const u = av.userData;
    if (o.userData.carry) { o.position.set(0, 1.12, 0.36); av.add(o); }
    else if (u.real && u.model) { const hand = u.model.getObjectByName('RightHand'); if (hand) { const ws = new THREE.Vector3(); hand.getWorldScale(ws); const k = 1 / (ws.x || 1) * av.scale.x; o.scale.multiplyScalar(k); o.position.set(0, 0.09 * k, 0.04 * k); hand.add(o); } else { o.position.set(0.3, 1.0, 0.2); av.add(o); } }
    else if (u.armR) { o.position.set(0, -0.66, 0.08); u.armR.add(o); } else { o.position.set(0.3, 1.0, 0.2); av.add(o); }
    u.tpHeld = o; return o;
  },
  async hold(id) {
    if (id && !Save.has(id)) return; this.id = id || ''; await this.put(C.me3d, this.id); this.onAv = C.me3d; this.bar();
    const u = C.me3d && C.me3d.userData; if (u) u.actMove = (ITEMS[this.id] && (this.id === 'parcel' || this.id === 'pizza_box')) ? 'carry' : null;
  },
  away() { this.hold(''); },
  bar() {
    const b = HUD.holdBar; b.textContent = ''; if (!this.id) { b.classList.add('hidden'); return; } const it = ITEMS[this.id];
    if (it.k === 'food' || it.k === 'drink') b.append(button((it.k === 'drink' ? '🥤 Drink ' : '😋 Eat ') + it.e, () => this.eat()));
    if (it.k !== 'parcel' && it.k !== 'tool') b.append(button('🎁 Give to ' + partner(), () => Gifts.give(this.id)));
    if (it.k === 'seed') b.append(button('🌱 Plant', () => Garden.hint()));
    if (it.k !== 'parcel') b.append(button('👜 Put away', () => this.away()));
    b.classList.remove('hidden');
  },
  eat() {
    const id = this.id, it = ITEMS[id]; if (!id || !Save.take(id)) return; const o = C.me3d && C.me3d.userData.tpHeld;
    if (o) { const y0 = o.position.y; let t = 0; const iv = setInterval(() => { t += 1; o.position.y = y0 + Math.sin(t / 3) * 0.04; if (t > 18) clearInterval(iv); }, 40); }
    SFX2.pop(); C.toast(it.e + '  ' + pick(['Yum!', 'Delicious!', 'So good 😋', 'Mmm, perfect']) + '  ' + it.n, 2200); C.floatHearts({ x: C.player.x, y: 2.2, z: C.player.z }, 3, 0.3); C.showTextBubble(C.me3d, it.e + '😋');
    Save.stat('eaten'); Quests.on('eat', { id });
    setTimeout(() => { if (Save.has(id)) this.hold(id); else this.hold(''); }, 800);
  },
  step() { if (this.id && C.me3d && this.onAv !== C.me3d) this.hold(this.id); if (this.id && !Save.has(this.id)) this.hold(''); },
};
TP.Held = Held;

/* ── gifts to each other: in hand if they are here, kept in the post box if they are not ── */
const Gifts = {
  give(id) {
    const it = ITEMS[id]; if (!it || !Save.take(id)) return; const p = partner(), g = Object.assign({ J: [], M: [] }, Save.data.gifts || {}); g[p] = (g[p] || []).concat([{ id, f: C.me, t: Date.now() }]).slice(-30);
    Save.set('gifts', g); C.sendEvent('town', { t: 'gift', id }); C.triggerEmote('love'); C.floatHearts({ x: C.player.x, y: 2.4, z: C.player.z }, 8, 0.8);
    C.toast('🎁  You gave ' + p + ' ' + it.e + ' ' + it.n + (Partner.here() ? ' 💕' : ' — it is waiting in their post box 📮'), 3200); Save.stat('gifts'); Quests.on('gift'); if (Held.id === id && !Save.has(id)) Held.hold('');
  },
  collect(quiet) {
    const g = Save.data.gifts || {}, mine = (g[C.me] || []); if (!mine.length) return; mine.forEach((x) => Save.give(x.id, 1));
    const n = Object.assign({}, g); n[C.me] = []; Save.set('gifts', n, true);
    if (!quiet) { const names = mine.map((x) => ITEMS[x.id] ? ITEMS[x.id].e : '🎁').join(' '); banner('🎁  ' + partner() + ' left you ' + (mine.length > 1 ? mine.length + ' gifts' : 'a gift') + ': ' + names + ' — they are in your bag', 6000); SFX2.ding(); }
  },
};
TP.Gifts = Gifts;
const Partner = { here() { for (const r of (C.remotes ? C.remotes.values() : [])) if (r.av && r.av.userData.who === partner()) return r; return null; } };

/* ── jobs ① fishing: on the pier, the beach or the park ponds ── */
const FISH_SEA = [['f_redsnapper', 26], ['f_tuna', 18], ['f_bluetang', 16], ['f_clownfish', 14], ['f_butterflyfish', 12], ['f_puffer', 6], ['f_lionfish', 5], ['f_swordfish', 2.2], ['f_sunfish', 1.6, 'day'], ['f_anglerfish', 2.5, 'night'], ['f_shark', 0.8, 'rain']];
const FISH_POND = [['f_koi', 30], ['f_betta', 22], ['f_goldfish', 30], ['f_puffer', 3]];
ITEMS.f_goldfish = { e: '🐠', n: 'Goldfish', k: 'fish', sell: 9, m: 'fs-goldfish' };
const RARITY = (id) => ({ f_swordfish: 3, f_sunfish: 3, f_anglerfish: 4, f_shark: 4, f_puffer: 2, f_lionfish: 2, f_koi: 2, f_betta: 2 })[id] || 1;
const PONDS = [[-40, -90], [40, -90]];
const Fishing = {
  on: false, spot: null,
  where() {
    const x = C.player.x, z = C.player.z;
    if (C.kitOnPier(x, z) && x < C.SEA_X2 - 4) return { kind: 'sea', bx: x - 1.5, bz: -90 + (z > -90 ? 1 : -1) * 7.5 };
    if (x > C.SEA_X2 - 1 && x < C.SEA_X2 + 7 && z > -140 && z < -40 && !C.player.swim) return { kind: 'sea', bx: C.SEA_X2 - 7, bz: z };
    for (const [px, pz] of PONDS) { const d = Math.hypot(x - px, z - pz); if (d > 4 && d < 10.5) { const k = (d - 3.2) / d; return { kind: 'pond', bx: x + (px - x) * k, bz: z + (pz - z) * k }; } }
    return null;
  },
  rod() {
    const g = new THREE.Group(), m = new THREE.MeshLambertMaterial({ color: 0x5a3a24 }), p = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.03, 2.1, 6), m); p.position.y = 1.05; g.add(p);
    const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 10), new THREE.MeshLambertMaterial({ color: 0x888890 })); reel.rotation.z = Math.PI / 2; reel.position.set(0.04, 0.3, 0); g.add(reel); g.userData.tip = new THREE.Vector3(0, 2.1, 0);
    g.rotation.x = 0.95; g.position.set(0.22, 1.0, 0.18); return g;
  },
  start() {
    const sp = this.where(); if (!sp) { C.toast('🎣  Find water: the end of the pier, the beach or a park pond', 3000); return; }
    if (!Save.has('rod')) Save.give('rod', 1); Held.hold(''); this.spot = sp; const me = this;
    C.startRide({
      sitting: false, exitLabel: '🎣  Stop fishing', fishing: true,
      start() {
        me.on = true; C.player.heading = Math.atan2(sp.bx - C.player.x, sp.bz - C.player.z); C.camGoal = { yaw: C.player.heading + Math.PI + 0.5, dist: 6.2, pitch: 0.32 };
        me.rodObj = me.rod(); C.me3d.add(me.rodObj); me.state = 'cast'; me.t = 0; me.bite = rnd(4, 11) * (Weather.k.rain > 0.5 ? 0.7 : 1);
        const u = C.me3d.userData; u.act = u.acts && u.acts.fish_cast ? 'fish_cast' : null;
        me.bob = new THREE.Group(); const b1 = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshLambertMaterial({ color: 0xe8303a })), b2 = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xffffff })); b2.position.y = 0.01; me.bob.add(b1, b2); me.bob.visible = false; C.scene.add(me.bob);
        me.line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 10 }, () => new THREE.Vector3())), new THREE.LineBasicMaterial({ color: 0xf4f4f4, transparent: true, opacity: 0.7 })); me.line.frustumCulled = false; C.scene.add(me.line);
        SFX2.tone(500, 0.25, 'sine', 0.04, 1200); Quests.on('fishstart');
      },
      step(dt) {
        me.t += dt; const u = C.me3d.userData, tip = me.rodObj.localToWorld(me.rodObj.userData.tip.clone());
        if (me.state === 'cast' && me.t > 1.1) { me.state = 'wait'; me.t = 0; me.bob.visible = true; SFX2.splash(); if (u.acts && u.acts.fish_idle) u.act = 'fish_idle'; }
        const by = 0.02 + Math.sin(performance.now() / 500) * 0.03 - (me.state === 'bite' ? Math.abs(Math.sin(performance.now() / 90)) * 0.12 : 0);
        if (me.state !== 'cast') me.bob.position.set(sp.bx, by, sp.bz);
        if (me.state === 'wait' && me.t > me.bite) { me.state = 'bite'; me.t = 0; SFX2.tone(880, 0.12, 'square', 0.05); C.showTextBubble(C.me3d, '❗'); me.game(); }
        if (me.state === 'bite' && me.t > 2.6 && !me.gameOpen) me.miss();
        const p = me.line.geometry.attributes.position, end = me.state === 'cast' ? tip.clone().lerp(new THREE.Vector3(sp.bx, 0, sp.bz), Math.min(1, me.t / 1.1)) : me.bob.position;
        for (let i = 0; i < 10; i++) { const k = i / 9; p.setXYZ(i, lerp(tip.x, end.x, k), lerp(tip.y, end.y, k) - Math.sin(Math.PI * k) * 0.35, lerp(tip.z, end.z, k)); } p.needsUpdate = true;
      },
      exit() { me.on = false; const u = C.me3d && C.me3d.userData; if (u) u.act = null; if (me.rodObj) me.rodObj.parent && me.rodObj.parent.remove(me.rodObj); C.scene.remove(me.bob); C.scene.remove(me.line); me.gameOpen = false; },
    });
  },
  roll() {
    const night = Sky.night > 0.6, rain = Weather.k.rain > 0.4, tbl = (this.spot.kind === 'pond' ? FISH_POND : FISH_SEA).filter((f) => !f[2] || (f[2] === 'night' && night) || (f[2] === 'day' && !night) || (f[2] === 'rain' && rain));
    let tot = tbl.reduce((a, f) => a + f[1], 0), r = Math.random() * tot; for (const f of tbl) { r -= f[1]; if (r <= 0) return f[0]; } return tbl[0][0];
  },
  game() {
    const id = this.roll(), rare = RARITY(id), me = this; this.gameOpen = true;
    const c = card('🎣  Something is biting!', 'Tap Reel! when the marker is in the green'), m = el('div', 'tpMeter'), zone = el('i'), mk = el('b'); m.append(zone, mk); c.append(m);
    const w = [0, 34, 24, 16, 11][rare], z0 = rnd(10, 90 - w); zone.style.left = z0 + '%'; zone.style.width = w + '%'; let x = 0, dir = 1, raf = 0, tries = 2;
    const sp = 70 + rare * 22, loop = (t0) => { let last = performance.now(); const f = (now) => { const dt = (now - last) / 1000; last = now; x += dir * sp * dt; if (x > 100) { x = 100; dir = -1; } if (x < 0) { x = 0; dir = 1; } mk.style.left = 'calc(' + x + '% - 2px)'; raf = requestAnimationFrame(f); }; raf = requestAnimationFrame(f); }; loop();
    const info = el('p', 'sub', tries + ' tries'); c.append(info);
    const bt = el('div', 'tpBtns'); bt.append(button('🎣  Reel!', () => {
      if (x >= z0 && x <= z0 + w) { cancelAnimationFrame(raf); me.gameOpen = false; close(); me.catch(id); }
      else { tries--; info.textContent = tries > 0 ? 'Almost! ' + tries + ' try left' : 'It got away…'; SFX2.no(); if (tries <= 0) { cancelAnimationFrame(raf); setTimeout(() => { me.gameOpen = false; close(); me.miss(); }, 600); } }
    }, 'gold'), button('Let it go', () => { cancelAnimationFrame(raf); me.gameOpen = false; close(); me.miss(); }, 'alt')); c.append(bt);
    open(c); const ov = document.getElementById('overlay'); const obs = setInterval(() => { if (!c.isConnected) { cancelAnimationFrame(raf); clearInterval(obs); if (me.gameOpen) { me.gameOpen = false; me.miss(); } } }, 300); void ov;
  },
  miss() { if (!this.on) return; this.state = 'wait'; this.t = 0; this.bite = rnd(4, 10); C.toast('🐟  It got away… the bobber is back in the water', 2200); },
  async catch(id) {
    const it = ITEMS[id], log = Object.assign({}, Save.stats.fishlog || {}), first = !log[id]; log[id] = (log[id] || 0) + 1; Save.stats.fishlog = log; Save.give(id, 1); Save.stat('fish');
    SFX2.splash(); SFX2.ding(); C.toast(it.e + '  You caught a ' + it.n + '!' + (first ? '  ✨ New in your fish log' : '') + '  (sells for ' + it.sell + ' 🪙)', 3600); C.floatHearts({ x: C.player.x, y: 2.2, z: C.player.z }, RARITY(id) * 2, 0.5);
    if (RARITY(id) >= 3) C.sendEvent('town', { t: 'say', m: (C.me) + ' caught a ' + it.e + ' ' + it.n + '! 🎣' });
    const u = C.me3d.userData; if (u.acts && u.acts.cheer) { u.act = null; C.playEmote(C.me3d, 'cheer'); }
    await Models.need([it.m]); const show = Models.mesh(it.m, 0.7); if (show) { show.position.set(0, 1.5, 0.55); show.rotation.y = Math.PI / 2; C.me3d.add(show); setTimeout(() => show.parent && show.parent.remove(show), 2600); }
    this.state = 'wait'; this.t = 0; this.bite = rnd(5, 12); setTimeout(() => { if (this.on && u.acts && u.acts.fish_idle) u.act = 'fish_idle'; }, 2400);
    Quests.on('fish', { id });
  },
};
TP.Fishing = Fishing;

/* ── jobs ② the café: a 60-second barista shift ── */
const RECIPES = [
  { n: 'Cappuccino', e: '☕', r: ['☕', '🥛', '🫧'] }, { n: 'Latte', e: '🥛', r: ['☕', '🥛', '🥛'] }, { n: 'Mocha', e: '🍫', r: ['☕', '🍫', '🥛'] },
  { n: 'Iced latte', e: '🧋', r: ['🧊', '☕', '🥛'] }, { n: 'Matcha latte', e: '🍵', r: ['🍵', '🥛', '🫧'] }, { n: 'Honey latte', e: '🍯', r: ['☕', '🍯', '🥛'] }, { n: 'Espresso', e: '☕', r: ['☕', '☕'] },
];
const Barista = {
  start(keeper) {
    const c = card('☕  Barista shift', 'Make each order in the right order, then Serve. Fast = tips!'), ord = el('div', 'tpOrder'), cup = el('div', 'tpCups'), info = el('p', 'sub'), keys = el('div', 'tpKeys');
    c.append(ord, cup, info, keys); let left = 60, earned = 0, served = 0, cur = null, made = [], t0 = 0, done = false;
    const next = () => { cur = pick(RECIPES); made = []; t0 = performance.now(); ord.innerHTML = cur.e + ' <b style="font-size:18px">' + cur.n + '</b><br><span style="font-size:22px;letter-spacing:4px">' + cur.r.join(' ') + '</span>'; paint(); };
    const paint = () => { cup.textContent = made.join(' ') || '·'; info.textContent = '⏱ ' + Math.ceil(left) + 's   ·   served ' + served + '   ·   earned ' + earned + ' 🪙'; };
    ['☕', '🥛', '🫧', '🍫', '🧊', '🍵', '🍯'].forEach((k) => { const b = el('button', '', k); b.type = 'button'; b.onclick = (e) => { e.stopPropagation(); if (done || made.length >= 4) return; made.push(k); SFX2.tone(600 + made.length * 120, 0.06, 'sine', 0.04); paint(); }; keys.append(b); });
    const bin = el('button', '', '🗑'); bin.type = 'button'; bin.onclick = (e) => { e.stopPropagation(); made = []; paint(); }; keys.append(bin);
    const bt = el('div', 'tpBtns'); bt.append(button('🛎  Serve', () => {
      if (done) return; if (made.join() === cur.r.join()) { const s = (performance.now() - t0) / 1000, tip = s < 4 ? 4 : s < 7 ? 2 : 0; earned += 5 + tip; served++; SFX2.coin(); info.textContent = tip ? 'Perfect! +' + (5 + tip) + ' (tip ' + tip + ')' : 'Served! +5'; setTimeout(next, 350); }
      else { SFX2.no(); made = []; paint(); info.textContent = 'Oops, that is not a ' + cur.n + ' — try again'; }
    }, 'gold'), button('Stop', () => finish(), 'alt')); c.append(bt);
    const finish = async () => { if (done) return; done = true; clearInterval(iv); close(); if (earned) { await Save.tx(earned, 'Café shift: ' + served + ' drinks'); Friends.add('Mia', 2); } C.toast('☕  Shift over — ' + served + ' drinks, ' + earned + ' coins. Mia says thank you!', 3600); if (keeper) C.showTextBubble(keeper, 'Great job today! ☕'); Save.stat('shifts'); Quests.on('shift', { served }); };
    const iv = setInterval(() => { if (!c.isConnected) { finish(); return; } left -= 0.25; if (left <= 0) finish(); else paint(); }, 250);
    open(c); next();
  },
};
TP.Barista = Barista;

/* ── jobs ③ deliveries from the post office downtown ── */
const Delivery = {
  job: null, beacon: null,
  targets() { const t = (Town.mailboxes || []).map((m) => ({ x: m.x, z: m.z, name: m.name })); C.SHOPS.forEach((s) => { if (s.doorX != null) t.push({ x: s.doorX, z: -65.6, name: s.emoji + ' ' + s.name }); }); return t; },
  start(kind, list, reward, secs, title) {
    if (this.job) { C.toast('📦  You are already delivering — ' + this.job.left.length + ' to go', 2400); return; }
    const all = this.targets(); if (!all.length) return; const L = list || [pick(all)];
    this.job = { kind: kind || 'parcel', left: L.slice(), reward: reward || 14, t: performance.now(), secs: secs || 150, title: title || 'Parcel' };
    Save.give(this.job.kind, L.length); Held.hold(this.job.kind); this.mark(); Quests.on('delivery-start', { kind });
    C.toast('📦  Deliver to ' + L[0].name + ' — follow the light ✨ (' + Math.round(this.job.secs) + 's for a tip)', 4200);
  },
  mark() {
    if (!this.beacon) { this.beacon = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 40, 16, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); C.scene.add(this.beacon); }
    const t = this.job && this.job.left[0]; this.beacon.visible = !!t; if (t) this.beacon.position.set(t.x, 20, t.z);
  },
  near() { const t = this.job && this.job.left[0]; return t && near(t.x, t.z, 3); },
  async drop() {
    const j = this.job, t = j.left.shift(); Save.take(j.kind); C.triggerEmote('wave'); SFX2.ding(); C.toast('📦  Delivered to ' + t.name + '!', 2000);
    if (j.left.length) { this.mark(); C.toast('📦  Next: ' + j.left[0].name, 3000); Held.hold(j.kind); return; }
    const secs = (performance.now() - j.t) / 1000, tip = secs < j.secs ? Math.round((j.secs - secs) / 8) : 0; this.job = null; this.mark(); Held.hold('');
    if (C.me3d) C.me3d.userData.actMove = null;
    await Save.tx(j.reward + tip, j.title + ' delivered' + (tip ? ' (+' + tip + ' tip)' : '')); C.toast('📦  All delivered! +' + (j.reward + tip) + ' 🪙' + (tip ? ' with a speedy tip' : ''), 3600); Save.stat('deliveries'); Quests.on('delivered', { kind: j.kind });
  },
  cancel() { if (!this.job) return; const j = this.job; Save.take(j.kind, Save.bag[j.kind] || 0); this.job = null; this.mark(); Held.hold(''); if (C.me3d) C.me3d.userData.actMove = null; C.toast('📦  Delivery cancelled', 2000); },
  step(now) { if (this.beacon && this.beacon.visible) { this.beacon.material.opacity = 0.18 + 0.12 * Math.sin(now / 300); this.beacon.rotation.y += 0.01; } },
};
TP.Delivery = Delivery;

/* ── jobs ④ Our Garden: eight plots next to the farm, shared by you two, growing in real hours ── */
const CROPS = { carrot: { h: 2, n: [2, 4] }, lettuce: { h: 2, n: [2, 3] }, wheat: { h: 3, n: [3, 5] }, tomato: { h: 4, n: [3, 5] }, corn: { h: 5, n: [2, 4] }, pumpkin: { h: 8, n: [1, 2] }, watermelon: { h: 10, n: [1, 2] }, potato: { h: 3, n: [3, 5] }, strawberries: { h: 5, n: [3, 5] }, chilli: { h: 4, n: [3, 5] }, sunflowers: { h: 6, n: [2, 3] } };
TP.CROPS = CROPS;
const STAGE_SIZE = { carrot: [0.25, 0.45, 0.7, 0.9], lettuce: [0.2, 0.35, 0.5, 0.62], wheat: [0.3, 0.6, 0.9, 1.15], tomato: [0.3, 0.6, 0.95, 1.25], corn: [0.35, 0.8, 1.4, 1.95], pumpkin: [0.3, 0.55, 0.8, 1.0], watermelon: [0.3, 0.55, 0.8, 0.95] };
const PLOT_X = (i) => 54.5 + i * 4.1, PLOT_Z = 25.5;
const Garden = {
  plots: [], meshes: [],
  data() { const f = Save.data.farm; return Array.isArray(f) && f.length === 8 ? f : Array.from({ length: 8 }, () => null); },
  progress(p) { if (!p) return 0; const c = CROPS[p.c]; return clamp(((Date.now() - p.t) / 3600e3 + (p.w || 0) * c.h * 0.15) / c.h, 0, 1); },
  stage(p) { const g = this.progress(p); return g >= 1 ? 4 : g >= 0.6 ? 3 : g >= 0.25 ? 2 : 1; },
  build() {
    const T = C.castle.town, soil = new THREE.MeshLambertMaterial({ color: 0x6e4a30 }), wood = new THREE.MeshLambertMaterial({ color: 0x9a7650 });
    for (let i = 0; i < 8; i++) { const x = PLOT_X(i), s = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 3.2), soil); s.position.set(x, 0.07, PLOT_Z); T.add(s); [[0, 1.65, 3.4, 0.12], [0, -1.65, 3.4, 0.12], [1.65, 0, 0.12, 3.2], [-1.65, 0, 0.12, 3.2]].forEach(([dx, dz, w, d]) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.22, d), wood); b.position.set(x + dx, 0.11, PLOT_Z + dz); T.add(b); }); const g = new THREE.Group(); g.position.set(x, 0.14, PLOT_Z); T.add(g); this.meshes.push({ g, key: '' }); }
    const [c, g] = C.mkCanvas(512, 150); g.fillStyle = '#5a7a3a'; g.fillRect(0, 0, 512, 150); g.fillStyle = '#fff6e0'; g.textAlign = 'center'; g.font = '700 64px Quicksand, sans-serif'; g.fillText('🌱 Our Garden', 256, 96);
    const sg = new THREE.Mesh(C.unitPlane, new THREE.MeshBasicMaterial({ map: C.canvasTex(c), side: THREE.DoubleSide })); sg.scale.set(3.6, 1.05, 1); sg.position.set(50.4, 2.3, PLOT_Z); sg.rotation.y = -Math.PI / 2; T.add(sg);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.8, 6), wood); post.position.set(50.4, 0.9, PLOT_Z); T.add(post);
    this.refresh(); C.slowHooks.push(() => this.refresh());
  },
  async refresh() {
    const d = this.data(), need = [];
    const real = window.TownGarden && TownGarden.old; if (!real) d.forEach((p) => { if (p && STAGE_SIZE[p.c]) need.push('cr2-' + p.c + this.stage(p)); }); if (need.length) await Models.need(need);
    d.forEach((p, i) => {
      const m = this.meshes[i], key = p ? p.c + this.stage(p) : ''; if (m.key === key) return; m.key = key; if (real) { if (p) { TownGarden.old(m.g, p.c, this.stage(p), i); return; } m.g._k = ''; } while (m.g.children.length) m.g.remove(m.g.children[0]); if (!p) return;
      const st = this.stage(p), sz = (STAGE_SIZE[p.c] || [0.3, 0.5, 0.8, 1])[st - 1], nm = 'cr2-' + p.c + st;
      [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]].forEach(([dx, dz], k) => { const o = Models.mesh(nm, sz); if (o) { o.position.set(dx, 0, dz); o.rotation.y = k * 1.7 + i; m.g.add(o); } });
      if (st === 4) { const sp = new THREE.Sprite(spriteMat(GLOW, 0xfff0a0, 0.5)); sp.scale.set(2.8, 2.8, 1); sp.position.y = 1.2; m.g.add(sp); }
    });
  },
  at() { if (!near(70, PLOT_Z, 20)) return -1; for (let i = 0; i < 8; i++) if (Math.abs(C.player.x - PLOT_X(i)) < 2.05 && Math.abs(C.player.z - PLOT_Z) < 2.6) return i; return -1; },
  hint() { C.toast('🌱  Seeds go in Our Garden, by the farm east of the castle. Stand on an empty plot', 3800); },
  plantUI(i) {
    const seeds = Object.keys(Save.bag).filter((id) => ITEMS[id] && ITEMS[id].k === 'seed'); const c = card('🌱  Plant something', 'Plot ' + (i + 1) + ' is empty');
    if (!seeds.length) { c.append(el('p', 'sub', 'You have no seeds — Hari at the 🥕 Farm Stand sells them.')); }
    seeds.forEach((id) => { const it = ITEMS[id], cr = CROPS[it.crop]; c.append(row(it.e + '  ' + it.n + ' ×' + Save.bag[id], 'Ready in about ' + cr.h + ' hours · water it to speed it up', button('Plant', () => { close(); this.plant(i, id); }, 'green'))); });
    const b = el('div', 'tpBtns'); b.append(button('Close', close, 'alt')); c.append(b); open(c);
  },
  plant(i, seedId) { if (!Save.take(seedId)) return; const d = this.data().slice(); d[i] = { c: ITEMS[seedId].crop, t: Date.now(), w: 0, by: C.me }; Save.set('farm', d); this.refresh(); C.triggerEmote('clap'); SFX2.pop(); C.toast('🌱  Planted ' + ITEMS[seedId].n.replace(' seeds', '') + ' — come back in a while, and water it 💧', 3200); Save.stat('planted'); Quests.on('plant', { c: ITEMS[seedId].crop }); },
  water(i) { const d = this.data().slice(), p = d[i]; if (!p) return; if ((p.w || 0) >= 3 || Date.now() - (p.lw || 0) < 20 * 60e3) { C.toast('💧  It has had enough water for now', 2200); return; } d[i] = Object.assign({}, p, { w: (p.w || 0) + 1, lw: Date.now() }); Save.set('farm', d); this.splash(i); this.refresh(); C.toast('💧  Watered! It grows a little faster now', 2200); },
  splash(i) { for (let k = 0; k < 10; k++) { const s = new THREE.Sprite(spriteMat(GLOW, 0x88c8ff, 0.8)); s.scale.set(0.3, 0.3, 1); s.position.set(PLOT_X(i) + rnd(-1.2, 1.2), 1.6, PLOT_Z + rnd(-1.2, 1.2)); C.scene.add(s); let t = 0; const iv = setInterval(() => { t += 0.05; s.position.y -= 0.08; s.material.opacity = 0.8 - t; if (t > 0.75) { clearInterval(iv); C.scene.remove(s); } }, 30); } SFX2.splash(); },
  harvest(i) { const d = this.data().slice(), p = d[i]; if (!p || this.stage(p) < 4) return; const cr = CROPS[p.c], n = Math.round(rnd(cr.n[0], cr.n[1])); Save.give(p.c, n); d[i] = null; Save.set('farm', d); this.refresh(); C.playEmote(C.me3d, 'cheer'); SFX2.ding(); C.toast(ITEMS[p.c].e + '  Harvested ' + n + ' ' + ITEMS[p.c].n.toLowerCase() + (n > 1 ? 's' : '') + '! Sell them to Hari or keep them', 3200); Save.stat('harvested', n); Quests.on('harvest', { c: p.c, n }); },
  candidate() {
    const i = this.at(); if (i < 0) return null; const p = this.data()[i];
    if (!p) return { label: '🌱  Plant in plot ' + (i + 1), run: () => this.plantUI(i) };
    const st = this.stage(p), pr = Math.round(this.progress(p) * 100);
    if (st >= 4) return { label: '🧺  Harvest the ' + p.c, run: () => this.harvest(i) };
    return { label: '💧  Water the ' + p.c + ' (' + pr + '% grown)', run: () => this.water(i) };
  },
};
TP.Garden = Garden;

/* ═══════════════════════════════ PHASE 3 · PEOPLE WITH STORIES ═══════════════════════════════ */

/* ── named townsfolk (quest givers) with a name tag and a ❗ when they need you ── */
const NPCS = {
  list: [],
  tag(text, col) { const [c, g] = C.mkCanvas(256, 64); g.fillStyle = col || 'rgba(40,22,36,.78)'; g.beginPath(); g.roundRect ? g.roundRect(8, 8, 240, 48, 22) : g.rect(8, 8, 240, 48); g.fill(); g.fillStyle = '#fff4e6'; g.font = '700 28px Quicksand, sans-serif'; g.textAlign = 'center'; g.fillText(text, 128, 42); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: C.canvasTex(c), transparent: true, depthWrite: false })); s.scale.set(1.6, 0.4, 1); return s; },
  add(o) {
    const av = C.makeCitizen(Object.assign({ skin: 0xe0b090, shirt: 0x7a2f4a, pants: 0x3a3a44, hair: 0x2a170f, style: 'short', hat: 0, skirt: false, scale: 1 }, o.look || {}));
    if (window.TownFolk && TownFolk.CAST[o.name]) TownFolk.name(av, TownFolk.CAST[o.name]); av.position.set(o.x, 0, o.z); av.rotation.y = o.ry || 0; C.castle.town.add(av); const t = this.tag(o.name); t.position.y = (o.look && o.look.scale || 1) * 2.25; av.add(t);
    const q = this.tag('❗', 'rgba(217,164,65,.95)'); q.scale.set(0.5, 0.5, 1); q.position.y = (o.look && o.look.scale || 1) * 2.75; q.visible = false; av.add(q);
    const n = Object.assign({ av, q, say: 0, home: [o.x, o.z, o.ry || 0] }, o); this.list.push(n); C.colliders.push({ x1: o.x - 0.3, x2: o.x + 0.3, z1: o.z - 0.3, z2: o.z + 0.3, on: true, fl: -1, soft: true }); return n;
  },
  step(dt, now) {
    if (!C.player.out) return; const px = C.player.x, pz = C.player.z;
    this.list.forEach((n) => {
      const d = dist2(px, pz, n.av.position.x, n.av.position.z); n.av.visible = d < 85 && (!n.hours || Hours.open(n.hours)); if (!n.av.visible) return;
      if (d < 9) { let a = Math.atan2(px - n.av.position.x, pz - n.av.position.z) - n.av.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); n.av.rotation.y += a * Math.min(1, dt * 4); if (d < 4.5 && now - n.say > 16000 && n.greet) { n.say = now; C.showTextBubble(n.av, typeof n.greet === 'function' ? n.greet() : n.greet); } }
      n.q.visible = Quests.wants(n.name); if (n.q.visible) n.q.position.y = 2.75 * (n.look && n.look.scale || 1) + Math.sin(now / 300) * 0.06;
      C.animateAvatar(n.av, 0, dt, false);
    });
  },
  candidate() { if (!C.player.out || C.KIT.inShop) return null; for (const n of this.list) if (n.av.visible && near(n.av.position.x, n.av.position.z, 2.4)) return { label: (n.emoji || '💬') + '  Talk to ' + n.name, run: () => this.talk(n) }; return null; },
  talk(n) {
    if (n.shop) { C.openOverlay(TP.shopUI(n.shop, n.av)); return; }
    const c = card((n.emoji || '💬') + '  ' + n.name, ''); const p = el('p', 'sub'); p.innerHTML = '<span class="tpHearts">' + Friends.heartStr(n.name) + '</span><br>“' + (typeof n.line === 'function' ? n.line() : n.line || 'Hello!') + '”'; c.append(p);
    Quests.forKeeper(n.name).forEach((r) => c.append(r)); const b = el('div', 'tpBtns'); b.append(button('Bye 👋', close, 'alt')); c.append(b); open(c); C.playEmote(n.av, 'wave');
  },
};
TP.NPCS = NPCS;

/* ── Biscuit the puppy (the husky) who follows you home ── */
const Pet = {
  o: null, follow: false,
  async make(x, z) {
    await Models.need(['an-husky']); const src = C.KIT.anim.husky; if (!src) return null;
    const inst = THREE.SkeletonUtils.clone(src.scene), g = new THREE.Group(), bb = new THREE.Box3().setFromObject(src.scene), h = bb.max.y - bb.min.y || 3.2; inst.scale.setScalar(0.7 / h); g.add(inst);
    const mixer = new THREE.AnimationMixer(inst), acts = {}; src.clips.forEach((c) => { acts[c.name.split('|').pop()] = mixer.clipAction(c); });
    let cur = ''; const play = (n) => { const a = acts[n] || acts.Idle; if (!a || cur === n) return; Object.values(acts).forEach((x) => x !== a && x.fadeOut(0.3)); a.reset().fadeIn(0.3).play(); cur = n; };
    g.position.set(x, 0, z); C.castle.town.add(g); play('Idle'); const blob = new THREE.Mesh(C.unitPlane, C.blobMat); blob.rotation.x = -Math.PI / 2; blob.scale.set(0.7, 1.1, 1); blob.position.y = 0.02; g.add(blob);
    return { g, mixer, play, acts };
  },
  step(dt, now) {
    const o = this.o; if (!o) return; const p = o.g.position; let mv = 0;
    if (this.follow) { const tx = C.player.x - Math.sin(C.player.heading) * 1.6 + Math.cos(C.player.heading) * 0.8, tz = C.player.z - Math.cos(C.player.heading) * 1.6 - Math.sin(C.player.heading) * 0.8, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz); if (d > 25) { p.set(tx, 0, tz); } else if (d > 0.6) { const sp = Math.min(d * 2.2, 7) * dt; p.x += dx / d * sp; p.z += dz / d * sp; mv = d > 3 ? 2 : 1; let a = Math.atan2(dx, dz) - o.g.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); o.g.rotation.y += a * Math.min(1, dt * 6); } }
    else { o.wt = (o.wt || 0) - dt; if (o.wt <= 0) { o.wt = rnd(3, 7); o.tx = o.hx + rnd(-4, 4); o.tz = o.hz + rnd(-4, 4); } const dx = o.tx - p.x, dz = o.tz - p.z, d = Math.hypot(dx, dz); if (d > 0.4) { p.x += dx / d * 1.3 * dt; p.z += dz / d * 1.3 * dt; mv = 1; o.g.rotation.y = Math.atan2(dx, dz); } }
    o.play(mv === 2 ? 'Gallop' : mv ? 'Walk' : (Math.sin(now / 4000) > 0.6 ? 'Eating' : 'Idle')); o.mixer.update(dt); o.g.visible = near(p.x, p.z, 90);
  },
};

/* ── the quests ── */
const PUP_SPOTS = [[-46, -97], [58, -92], [-70, -164], [70, -158], [-20, 30]];
const TREASURE = [[-108, -128, 'Where the pier meets the sand, walk south along the water… dig where the gulls sleep.'], [-107, -56, 'The second clue points north, past the beach chairs, where the sand ends.'], [-110, -112, 'Last one: halfway between the pier and the first spot. X marks it!']];
const Q_DEFS = [
  { id: 'firstcatch', giver: 'Captain Ravi', emoji: '🎣', title: 'First catch', intro: 'Every sailor remembers their first fish. Cast a line off the pier!', goal: () => 'Catch any fish', reward: 20, auto: true },
  { id: 'puppy', giver: 'Tara', emoji: '🐶', title: 'Biscuit the puppy', intro: 'My puppy Biscuit ran away! He loves parks and quiet streets… please find him? 😢', goal: (s) => s === 1 ? 'Find Biscuit — look in the parks and on Rosewood Lane' : 'Walk Biscuit back to Tara by the playground', reward: 40 },
  { id: 'wheat', giver: 'Rohan', emoji: '🌾', title: 'Flour for the bakery', intro: 'My flour supplier is late! Could you grow 5 wheat in your garden for me? I will bake you something special.', goal: () => 'Bring Rohan 5 🌾 wheat (' + Math.min(5, Save.bag.wheat || 0) + '/5)', ready: () => Save.has('wheat', 5), reward: 60, give: { croissant: 2 } },
  { id: 'book', giver: 'Anaya', emoji: '📕', title: 'The lost book', intro: 'I left a book on a bench in the east park and now it is gone from my shelf… could you look for it?', goal: () => Save.has('lost_book') ? 'Bring the book back to Anaya' : 'Find the book on a bench in the east park (by the pond)', ready: () => Save.has('lost_book'), reward: 30, give: { poems: 1 }, take: 'lost_book' },
  { id: 'flowers', giver: 'Meera', emoji: '💐', title: 'Flowers for Grandma Leela', intro: 'Grandma Leela on Rosewood Lane turns 80 today! Can you take her this bouquet?', goal: () => 'Give the 💐 bouquet to Grandma Leela on Rosewood Lane', reward: 35, onStart: () => Save.give('bouquet', 1) },
  { id: 'pizza', giver: 'Luca', emoji: '🍕', title: "Luca's pizza rush", intro: 'Three orders and my scooter is broken! Deliver them quickly and keep the tips.', goal: () => 'Deliver 3 pizzas (' + (Delivery.job && Delivery.job.kind === 'pizza_box' ? 3 - Delivery.job.left.length : 0) + '/3)', reward: 25, onStart: () => { const t = Delivery.targets().sort(() => Math.random() - 0.5).slice(0, 3); Delivery.start('pizza_box', t, 30, 200, 'Pizza rush'); } },
  { id: 'treasure', giver: 'Captain Ravi', emoji: '🧭', title: "The captain's compass", intro: 'I buried my old compass on the beach years ago and lost the map. I still have the clues…', goal: (s) => s <= 3 ? 'Clue ' + s + '/3: ' + TREASURE[s - 1][2] : 'Bring the compass back to Captain Ravi', ready: (s) => s > 3 && Save.has('compass'), reward: 80, take: 'compass', after: 'firstcatch' },
  { id: 'garden', giver: 'Hari', emoji: '🌱', title: 'Green fingers', intro: 'Every town needs gardeners. Plant something in Our Garden and harvest it when it is ready!', goal: () => 'Plant and harvest any crop in Our Garden', reward: 25, give: { seed_tomato: 2, seed_corn: 2 }, auto: true },
];
const Quests = {
  st(id) { return (Save.data.quests || {})[id] || null; },
  put(id, v) { const q = Object.assign({}, Save.data.quests || {}); q[id] = v; Save.set('quests', q); },
  def(id) { return Q_DEFS.find((q) => q.id === id); },
  active() { return Q_DEFS.filter((d) => { const s = this.st(d.id); return s && !s.done; }); },
  wants(name) { return Q_DEFS.some((d) => d.giver === name && (() => { const s = this.st(d.id); if (!s) return !d.after || (this.st(d.after) || {}).done; return !s.done && d.ready && d.ready(s.s); })()); },
  begin(id) { const d = this.def(id); this.put(id, { s: 1, t: Date.now() }); if (d.onStart) d.onStart(); SFX2.ding(); C.toast('📜  New quest: ' + d.emoji + ' ' + d.title + ' — ' + d.goal(1), 4200); if (id === 'puppy') this.spawnPup(); },
  async finish(id) {
    const d = this.def(id), s = this.st(id); if (!s || s.done) return; if (d.take) Save.take(d.take, 1); this.put(id, { s: 99, done: true, t: Date.now() });
    if (d.give) Object.keys(d.give).forEach((k) => Save.give(k, d.give[k])); await Save.tx(d.reward, 'Quest: ' + d.title); Friends.add(d.giver, 3);
    SFX2.ding(); C.playEmote(C.me3d, 'cheer'); C.floatHearts({ x: C.player.x, y: 2.4, z: C.player.z }, 10, 0.9);
    banner('🏆  Quest complete: ' + d.emoji + ' ' + d.title + ' — +' + d.reward + ' 🪙' + (d.give ? ' and ' + Object.keys(d.give).map((k) => ITEMS[k].e + '×' + d.give[k]).join(' ') : ''), 5200); Save.stat('quests');
  },
  forKeeper(name) {
    const out = [];
    Q_DEFS.forEach((d) => {
      if (d.giver !== name) return; const s = this.st(d.id); if (s && s.done) return; if (!s && d.after && !(this.st(d.after) || {}).done) return;
      if (!s) { if (d.auto) return; out.push(row('📜  ' + d.emoji + ' ' + d.title, d.intro, button('I will help', () => { close(); this.begin(d.id); }, 'gold'))); return; }
      if (d.ready && d.ready(s.s)) out.push(row('✅  ' + d.emoji + ' ' + d.title, 'You have everything — hand it over!', button('Complete', () => { close(); this.finish(d.id); }, 'green')));
      else out.push(row('📜  ' + d.emoji + ' ' + d.title, d.goal(s.s)));
    });
    return out;
  },
  /* events from all over the town move quests along */
  on(ev, p) {
    p = p || {};
    if (ev === 'fishstart' && !this.st('firstcatch')) this.put('firstcatch', { s: 1, t: Date.now() });
    if (ev === 'fish' && !(this.st('firstcatch') || {}).done) { if (!this.st('firstcatch')) this.put('firstcatch', { s: 1 }); setTimeout(() => this.finish('firstcatch'), 1500); }
    if (ev === 'plant' && !this.st('garden')) this.put('garden', { s: 1, t: Date.now() });
    if (ev === 'harvest' && this.st('garden') && !this.st('garden').done) this.finish('garden');
    if (ev === 'delivered' && p.kind === 'pizza_box' && this.st('pizza') && !this.st('pizza').done) this.finish('pizza');
  },
  candidate() {
    const pu = this.st('puppy');
    if (pu && !pu.done && Pet.o) { const g = Pet.o.g.position; if (pu.s === 1 && near(g.x, g.z, 3)) return { label: '🐶  Call Biscuit', run: () => { Pet.follow = true; this.put('puppy', { s: 2, t: pu.t }); C.playEmote(C.me3d, 'clap'); C.toast('🐶  Biscuit wags his tail and follows you! Take him back to Tara', 3400); } }; }
    const bk = this.st('book'); if (bk && !bk.done && !Save.has('lost_book') && near(46, -84, 2.6)) return { label: '📕  Pick up the book', run: () => { Save.give('lost_book', 1); C.toast('📕  Found Anaya\'s book! Take it back to the bookshop', 3000); SFX2.ding(); } };
    const fl = this.st('flowers'), leela = NPCS.list.find((n) => n.name === 'Grandma Leela'); if (fl && !fl.done && leela && Save.has('bouquet') && near(leela.av.position.x, leela.av.position.z, 2.6)) return { label: '💐  Give Grandma Leela the bouquet', run: () => { Save.take('bouquet'); C.showTextBubble(leela.av, 'For me? Oh my dear, thank you! 💐'); this.finish('flowers'); } };
    const tr = this.st('treasure'); if (tr && !tr.done && tr.s <= 3) { const [x, z] = TREASURE[tr.s - 1]; if (near(x, z, 2.4)) return { label: '⛏  Dig here', run: () => this.dig(tr) }; }
    const tara = NPCS.list.find((n) => n.name === 'Tara'); if (pu && !pu.done && pu.s === 2 && Pet.follow && tara && near(tara.av.position.x, tara.av.position.z, 3.2)) return { label: '🐶  Give Biscuit back to Tara', run: () => { Pet.follow = false; Pet.o.hx = tara.av.position.x + 1.2; Pet.o.hz = tara.av.position.z + 1; C.showTextBubble(tara.av, 'BISCUIT!! Thank you thank you! 🐶💕'); this.finish('puppy'); } };
    return null;
  },
  dig(tr) {
    C.playEmote(C.me3d, 'clap'); SFX2.tone(180, 0.3, 'triangle', 0.08, 120); const s = tr.s;
    for (let k = 0; k < 14; k++) { const sp = new THREE.Sprite(spriteMat(GLOW, 0xe8d29a, 0.9)); sp.scale.set(0.35, 0.35, 1); sp.position.set(C.player.x + rnd(-0.5, 0.5), 0.3, C.player.z + rnd(-0.5, 0.5)); C.scene.add(sp); const v = [rnd(-1, 1), rnd(2, 4), rnd(-1, 1)]; let t = 0; const iv = setInterval(() => { t += 0.04; sp.position.x += v[0] * 0.04; sp.position.y += (v[1] - t * 9) * 0.04; sp.position.z += v[2] * 0.04; sp.material.opacity = 0.9 - t; if (t > 0.9) { clearInterval(iv); C.scene.remove(sp); } }, 30); }
    if (s < 3) { this.put('treasure', { s: s + 1, t: tr.t }); C.toast('📜  A note in a bottle! ' + TREASURE[s][2], 6000); }
    else { this.put('treasure', { s: 4, t: tr.t }); Save.give('compass', 1); SFX2.ding(); C.toast('🧭  You found the captain\'s old compass! Take it back to him', 4000); }
  },
  sparkle: null,
  step(now) {
    const tr = this.st('treasure'); if (!this.sparkle) { this.sparkle = new THREE.Sprite(spriteMat(GLOW, 0xfff2b0, 0)); this.sparkle.scale.set(1.2, 1.2, 1); C.scene.add(this.sparkle); }
    if (tr && !tr.done && tr.s <= 3) { const [x, z] = TREASURE[tr.s - 1]; this.sparkle.position.set(x, 0.4, z); this.sparkle.material.opacity = near(x, z, 14) ? 0.5 + 0.5 * Math.sin(now / 180) : 0; } else this.sparkle.material.opacity = 0;
  },
  async spawnPup() { if (Pet.o) return; const i = Math.floor(hash(Clock.date() + 'pup') * PUP_SPOTS.length), [x, z] = PUP_SPOTS[i]; Pet.o = await Pet.make(x, z); if (Pet.o) { Pet.o.hx = x; Pet.o.hz = z; } },
};
TP.Quests = Quests;

/* ═══ town events: weekend market, Friday movie night, fireworks, the anniversary festival, December lights ═══ */
const SPECIAL = { '01-01': '🎆 New Year', '02-14': '💘 Valentine’s Day', '12-24': '🎄 Christmas Eve', '12-25': '🎄 Christmas', '12-31': '🎆 New Year’s Eve' };
const Events = {
  market: null, movie: null, fw: [], fwUntil: 0, nextRocket: 0, lanterns: [],
  anniv() { const a = Save.data.anniv; return a && /^\d\d-\d\d$/.test(a) && a === Clock.md(); },
  marketOn() { return !!(Clock.weekend() || Q.get('event') === 'market') && Hours.open('market'); },
  movieOn() { const h = Clock.hour(); return !!(Clock.day() === 5 && h >= 18.5 && h < 23.5) || Q.get('event') === 'movie' || (Save.data.movie && Date.now() < Save.data.movie); },
  fireworksDue() { const h = Clock.hour(), md = Clock.md(); return (Clock.day() === 6 && h >= 21 && h < 21.25) || ((this.anniv() || md === '02-14' || md === '12-25') && h >= 21 && h < 21.25) || (md === '12-31' && h >= 23.9) || (md === '01-01' && h < 0.3) || Date.now() < this.fwUntil || Q.get('event') === 'fireworks'; },
  today() {
    const l = []; if (this.marketOn()) l.push('🧺 The weekend market is on at Festival Green until 5 pm'); else if (Clock.weekend() && Clock.hour() < 9) l.push('🧺 The weekend market opens at 9 am');
    if (this.movieOn()) l.push('🎬 Movie night under the stars on Festival Green'); else if (Clock.day() === 5) l.push('🎬 Movie night on Festival Green from 6:30 pm');
    if (Clock.day() === 6) l.push('🎆 Fireworks tonight at 9 pm over the plaza'); if (this.anniv()) l.push('💞 Happy anniversary! The whole town is celebrating'); const sp = SPECIAL[Clock.md()]; if (sp) l.push(sp + ' — fireworks at 9 pm');
    if (Clock.month() === 12 && seasonal()) l.push('🎄 The town Christmas tree is lit on Festival Green'); return l;
  },
  async build() {
    const T = C.castle.town;
    /* ① market stalls round the fountain, only on weekends */
    const MK = [
      { id: 'market', sid: 'mk1', name: 'Honey & Jam', emoji: '🍯', keeper: 'Nila', x: 49, z: 79.6, rot: 0, col: '#d9a441', greet: 'Local honey, straight from the hills 🍯', props: ['fd2-bread', 'fd2-croissant', 'fd2-apple'], menu: ['honey', 'sourdough', 'croissant'] },
      { id: 'market', sid: 'mk2', name: 'Handmade', emoji: '📿', keeper: 'Kavi', x: 56, z: 79.6, rot: 0, col: '#8a58c8', greet: 'Every bracelet is one of a kind ✨', props: ['fd2-chocolatebar', 'fd2-donut2'], menu: ['bracelet', 'candle', 'fairy_lights'] },
      { id: 'market', sid: 'mk3', name: 'Plants', emoji: '🪴', keeper: 'Ishaan', x: 49, z: 96.4, rot: Math.PI, col: '#4c9a62', greet: 'A little green for your home? 🪴', props: ['nt2-flower1', 'nt2-flower3', 'nt2-flower4'], menu: ['plant', 'sunflowers', 'seed_watermelon', 'seed_pumpkin'] },
      { id: 'market', sid: 'mk4', name: 'Art Corner', emoji: '🖼️', keeper: 'Zoya', x: 56, z: 96.4, rot: Math.PI, col: '#c8553d', greet: 'Paintings of our little town 🎨', props: ['fd2-cupcake', 'fd2-waffle'], menu: ['painting', 'candle', 'poems'] },
    ];
    await Models.need([...new Set(MK.flatMap((m) => m.props))]);
    this.market = new THREE.Group(); T.add(this.market); const kb = new C.KitBatch(), keepers = [], c0 = C.colliders.length;
    MK.forEach((st) => { C.kitStall(this.market, kb, st, keepers); MENU[st.sid] = st.menu; KEEPER_OF[st.sid] = st.keeper; HOURS[st.sid] = HOURS.market; });
    kb.flush(this.market, true); this.mkCol = C.colliders.slice(c0); this.mkKeepers = keepers; this.MK = MK;
    /* ② the outdoor cinema: a screen at the top of the plaza and beanbags */
    const mv = new THREE.Group(); mv.position.set(82, 0, 88); mv.rotation.y = -Math.PI / 2;   /* on Festival Green, so the castle forecourt stays clear */ T.add(mv); this.movie = mv;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(9.2, 5.3, 0.2), new THREE.MeshLambertMaterial({ color: 0x2a2028 })); frame.position.y = 4.4; mv.add(frame);
    [-4.3, 4.3].forEach((x) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 4.4, 8), new THREE.MeshLambertMaterial({ color: 0x2a2028 })); p.position.set(x, 1.9, -0.05); mv.add(p); });
    this.scr = new THREE.Mesh(new THREE.PlaneGeometry(8.7, 4.8), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false })); this.scr.position.set(0, 4.4, 0.11); mv.add(this.scr);
    this.seats = []; const bean = new THREE.SphereGeometry(0.55, 12, 8), cols = [0xc8456a, 0xf2c14e, 0x3a7bd5, 0x4cae6a, 0x8a58c8, 0xe58b3a];
    [[-3, 8], [-1, 8], [1, 8], [3, 8], [-2, 10.2], [2, 10.2]].forEach(([x, dz], i) => { const b = new THREE.Mesh(bean, new THREE.MeshLambertMaterial({ color: cols[i] })); b.scale.set(1, 0.55, 1); b.position.set(x, 0.3, dz); mv.add(b); this.seats.push({ x: 82 - dz, z: 88 + x, h: Math.PI / 2, y: 0, lift: 0.42 }); });
    this.mvT = 0; this.mvI = 0;
    /* ③ fireworks: one Points cloud reused for every burst */
    const N = MOBILE ? 900 : 1800, pos = new Float32Array(N * 3), col = new Float32Array(N * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.fwP = new THREE.Points(g, new THREE.PointsMaterial({ size: 2.4, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); this.fwP.frustumCulled = false; C.scene.add(this.fwP);
    this.fwV = new Float32Array(N * 3); this.fwL = new Float32Array(N); this.fwN = N; this.fwI = 0; for (let i = 0; i < N; i++) pos[i * 3 + 1] = -999;
    /* ④ December: a big tree with twinkling lights */
    if (Clock.month() === 12 || Q.get('event') === 'xmas') {
      const tg = new THREE.Group(); tg.position.set(64, 0, 105); T.add(tg); const gm = new THREE.MeshLambertMaterial({ color: 0x2f6b3a });
      [[3.2, 3.4, 2.2], [2.6, 3, 4.1], [1.9, 2.6, 5.8], [1.2, 2, 7.2]].forEach(([r, h, y]) => { const c = new THREE.Mesh(new THREE.ConeGeometry(r, h, 14), gm); c.position.y = y; tg.add(c); }); const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.35, 1.2, 8), new THREE.MeshLambertMaterial({ color: 0x6b4a33 })); tr.position.y = 0.6; tg.add(tr);
      const star = new THREE.Sprite(spriteMat(GLOW, 0xffe27a, 1)); star.scale.set(2.2, 2.2, 1); star.position.y = 8.6; tg.add(star); this.xmas = [];
      for (let i = 0; i < 46; i++) { const y = 1.4 + (i / 46) * 6.4, r = 3.2 * (1 - (y - 1.2) / 7.6) + 0.15, a = i * 2.4, s = new THREE.Sprite(spriteMat(GLOW, [0xff5050, 0xffd050, 0x60c0ff, 0x80ff90][i % 4], 1)); s.scale.set(0.55, 0.55, 1); s.position.set(Math.cos(a) * r, y, Math.sin(a) * r); tg.add(s); this.xmas.push(s); }
      this.xmasCol = { x1: 62.4, x2: 65.6, z1: 103.4, z2: 106.6, on: true, fl: -1 }; C.colliders.push(this.xmasCol); this.xmasG = tg;
    }
    /* ⑤ the anniversary: lanterns and a banner */
    this.lanternTex = (() => { const [c, g2] = C.mkCanvas(64, 96); const gr = g2.createLinearGradient(0, 0, 0, 96); gr.addColorStop(0, '#ffcf6a'); gr.addColorStop(1, '#ff7a3a'); g2.fillStyle = gr; g2.beginPath(); g2.moveTo(14, 8); g2.lineTo(50, 8); g2.lineTo(58, 80); g2.lineTo(6, 80); g2.closePath(); g2.fill(); g2.fillStyle = '#fff3c0'; g2.fillRect(22, 70, 20, 10); return C.canvasTex(c); })();
    this.tick(); C.slowHooks.push(() => this.tick());
  },
  tick() {
    const mk = this.marketOn(); if (this.market) { this.market.visible = mk; this.mkCol.forEach((c) => { c.on = mk; }); }
    if (this.movie) this.movie.visible = !!(this.movieOn() || Clock.day() === 5 || this.movie.userData.always);
    if (this.anniv() && !this.annivBanner) { this.annivBanner = true; const y = new Date().getFullYear(), key = 'anniv_' + y; if (!(Save.data.paid || {})[key]) { const p = Object.assign({}, Save.data.paid || {}); p[key] = 1; Save.set('paid', p); Save.tx(100, 'Anniversary gift from the town 💞'); } }
  },
  candidate() {
    if (!C.player.out || C.KIT.inShop) return null;
    if (this.market && this.market.visible) for (const st of this.MK) if (st.spot && near(st.spot[0], st.spot[1], 2.4)) { const k = this.mkKeepers.find((x) => x.s === st); return { label: st.emoji + '  ' + st.name + ' · talk to ' + st.keeper, run: () => C.openOverlay(TP.shopUI({ id: st.sid, name: st.name, emoji: st.emoji, keeper: st.keeper, greet: st.greet }, k && k.av)) }; }
    if (this.movie && this.movie.visible) for (const s of this.seats) if (near(s.x, s.z, 1.1)) return { label: '🍿  Sit for movie night', run: () => C.kitSit(s) };
    if (this.anniv() || SPECIAL[Clock.md()]) if (near(64, 88, 10)) return { label: '🏮  Release a lantern', run: () => this.lantern(true) };
    return null;
  },
  step(dt, now) {
    if (this.market && this.market.visible) this.mkKeepers.forEach((k) => { if (near(k.av.position.x, k.av.position.z, 60)) C.animateAvatar(k.av, 0, dt, false); });
    if (this.movie && this.movie.visible && this.movieOn() && near(74, 88, 70)) {
      if (now - this.mvT > 7000 || !this.scr.material.map) { this.mvT = now; const fr = (C.allFrames || []).filter((f) => f.picMat && f.picMat.map && f.picMat.map.image); if (fr.length) { this.mvI = (this.mvI + 1) % fr.length; this.scr.material.map = fr[this.mvI].picMat.map; this.scr.material.needsUpdate = true; } }
      const k = clamp((now - this.mvT) / 800, 0, 1) * clamp((7000 - (now - this.mvT)) / 800, 0, 1); this.scr.material.color.setScalar(0.25 + 0.75 * k);
    } else if (this.scr && this.scr.material.map && !this.movieOn()) { this.scr.material.map = null; this.scr.material.color.set(0x222428); this.scr.material.needsUpdate = true; }
    if (this.xmas) { this.xmas.forEach((s, i) => { s.material.opacity = 0.5 + 0.5 * Math.sin(now / 400 + i * 1.7) * (Sky.lampK > 0.3 ? 1 : 0.6); }); this.xmasG.visible = near(64, 105, 140) && seasonal(); }
    // fireworks
    if (this.fireworksDue() && C.player.out && now > this.nextRocket) { this.nextRocket = now + rnd(500, 1500); this.burst(); }
    if (this.fwP) {
      const p = this.fwP.geometry.attributes.position.array, c = this.fwP.geometry.attributes.color.array, v = this.fwV, L = this.fwL; let any = false;
      for (let i = 0; i < this.fwN; i++) { if (L[i] <= 0) continue; any = true; L[i] -= dt; v[i * 3 + 1] -= 4.5 * dt; v[i * 3] *= 0.985; v[i * 3 + 2] *= 0.985; v[i * 3 + 1] *= 0.985; p[i * 3] += v[i * 3] * dt; p[i * 3 + 1] += v[i * 3 + 1] * dt; p[i * 3 + 2] += v[i * 3 + 2] * dt; const f = clamp(L[i] / 1.2, 0, 1); c[i * 3] *= 0.992; c[i * 3 + 1] *= 0.99; c[i * 3 + 2] *= 0.99; if (L[i] <= 0) p[i * 3 + 1] = -999; void f; }
      if (any || this._fwAny) { this.fwP.geometry.attributes.position.needsUpdate = true; this.fwP.geometry.attributes.color.needsUpdate = true; } this._fwAny = any;
    }
    // lanterns
    for (let i = this.lanterns.length - 1; i >= 0; i--) { const l = this.lanterns[i]; l.t += dt; l.s.position.y += dt * 1.4; l.s.position.x += Math.sin(l.t * 0.7 + i) * dt * 0.4; l.s.material.opacity = clamp(1 - (l.t - 22) / 6, 0, 1); if (l.t > 28) { C.scene.remove(l.s); this.lanterns.splice(i, 1); } }
    if (this.anniv() && Sky.lampK > 0.4 && Math.random() < dt * 0.25 && this.lanterns.length < 30 && near(64, 88, 120)) this.lantern(false);
  },
  burst(seed) {
    const r = seed != null ? (() => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; })() : Math.random, x = -30 + r() * 60, y = 42 + r() * 26, z = -75 + r() * 50, cols = [[1, 0.35, 0.45], [1, 0.85, 0.35], [0.45, 0.75, 1], [0.6, 1, 0.55], [1, 0.55, 0.95], [1, 1, 1]], col = cols[Math.floor(r() * cols.length)], n = MOBILE ? 90 : 150, heart = r() < 0.3;
    const p = this.fwP.geometry.attributes.position.array, c = this.fwP.geometry.attributes.color.array;
    for (let k = 0; k < n; k++) {
      const i = this.fwI; this.fwI = (this.fwI + 1) % this.fwN; let vx, vy, vz;
      if (heart) { const t = (k / n) * Math.PI * 2, hx = 16 * Math.pow(Math.sin(t), 3), hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t); vx = hx * 0.75; vy = hy * 0.75; vz = 0; }
      else { const u = r() * 2 - 1, a = r() * Math.PI * 2, s = Math.sqrt(1 - u * u), sp = 13 + r() * 5; vx = Math.cos(a) * s * sp; vy = u * sp; vz = Math.sin(a) * s * sp; }
      p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; this.fwV[i * 3] = vx; this.fwV[i * 3 + 1] = vy; this.fwV[i * 3 + 2] = vz; this.fwL[i] = 1.6 + r() * 0.8; c[i * 3] = col[0]; c[i * 3 + 1] = col[1]; c[i * 3 + 2] = col[2];
    }
    const d = Math.hypot(C.player.x - x, C.player.z - z); setTimeout(() => SFX2.boom(d), Math.min(1500, d * 3)); Weather.flash = Math.max(Weather.flash, 0.08);
  },
  show(minutes, paid) { this.fwUntil = Date.now() + (minutes || 2) * 60e3; this.nextRocket = 0; if (paid) C.sendEvent('town', { t: 'fw', m: minutes || 2 }); C.toast('🎆  Fireworks over the plaza! Look up ✨', 3200); },
  lantern(mine) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.lanternTex, transparent: true, depthWrite: false })); s.scale.set(0.9, 1.35, 1); const x = mine ? C.player.x : rnd(52, 76), z = mine ? C.player.z : rnd(76, 100); s.position.set(x, mine ? 2.2 : 1.5, z); C.scene.add(s); this.lanterns.push({ s, t: 0 }); if (mine) { C.toast('🏮  Your lantern floats up into the night… make a wish 💫', 3000); C.sendEvent('town', { t: 'lantern', x, z }); } },
};
TP.Events = Events;

/* ═══════════════════════════════ PHASE 4 · NEW DISTRICTS, A HOME OF OUR OWN, DATES ═══════════════════════════════ */
const ROAD_Z = -177;
const faceRy = (name, fx, fz) => { const f = name.indexOf('cp-') === 0 ? [0, -1] : [0, 1]; return Math.atan2(fx, fz) - Math.atan2(f[0], f[1]); };
const Town = {
  mailboxes: [], houses: [], post: null, hall: null, bank: null, ourHouse: null, signs: [],
  sign(text, col, w, x, y, z, ry, T) { const m = new THREE.Mesh(C.unitPlane, new THREE.MeshBasicMaterial({ map: C.signTex(text, '', 520, 150, col || '#5a2a3e'), side: THREE.DoubleSide })); m.scale.set(w, w * 150 / 520, 1); m.position.set(x, y, z); m.rotation.y = ry || 0; (T || C.castle.town).add(m); return m; },
  /* a building that stands at (cx, frontZ) and faces the road; returns its footprint */
  place(kb, name, cx, frontZ, dir, height, v) {
    const inf = C.KIT.info[name]; if (!inf) return null; const s = height / inf.h, ry = faceRy(name, 0, dir), fp = C.kitFootprint(name, ry, s), cz = frontZ - dir * fp.hd, o = C.kitOrigin(name, cx, cz, ry, s);
    kb.add(name, o[0], -inf.y0 * s, o[1], ry, s, v || 0); C.kitSolid(cx - fp.hw, cz - fp.hd, cx + fp.hw, cz + fp.hd, false); return { cx, cz, hw: fp.hw, hd: fp.hd, front: frontZ, dir };
  },
  async build() {
    const HS = ['hs-1gable', 'hs-1round', 'hs-2gable', 'hs-2round', 'hs-side', 'hs-slim', 'hs-3balcony', 'hs-stairs'], CPB = ['cp-building-a', 'cp-building-b', 'cp-building-d', 'cp-building-f', 'cp-building-g', 'cp-building-h', 'cp-building-i', 'cp-building-k', 'cp-building-l', 'cp-building-m'], SKY = ['cp-sky-a', 'cp-sky-b', 'cp-sky-c', 'cp-sky-e'];
    const NAT = ['nt2-maple1', 'nt2-maple3', 'nt2-maple5', 'nt2-birch1', 'nt2-birch3', 'nt2-bushf', 'nt2-bushl', 'nt2-bushsf', 'nt2-flower1', 'nt2-flower3', 'nt2-flower4', 'nt2-grass'];
    await Models.need(HS.concat(CPB, SKY, NAT, ['rd-light-square', 'rd-light-square-double', 'rd-dumpster', 'cp-awning', 'sh-row', 'sh-fishsmall', 'sh-buoyflag', 'fs-tuna', 'fs-redsnapper', 'fs-bluetang']));
    const T = C.castle.town, kb = new C.KitBatch();
    /* the road through both districts, with pavements and a dashed centre line */
    const asph = new THREE.MeshLambertMaterial({ color: 0x4a4b52, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), pave = new THREE.MeshLambertMaterial({ color: 0xc9c1b4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    const rd = new THREE.Mesh(new THREE.PlaneGeometry(200, 7), asph); rd.rotation.x = -Math.PI / 2; rd.position.set(0, 0.035, ROAD_Z); T.add(rd);
    [-1, 1].forEach((sd) => { const pv = new THREE.Mesh(new THREE.PlaneGeometry(200, 2.2), pave); pv.rotation.x = -Math.PI / 2; pv.position.set(0, 0.05, ROAD_Z + sd * 4.6); T.add(pv); });
    const dash = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.2, 0.16), new THREE.MeshBasicMaterial({ color: 0xece6cc, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }), 46), M = new THREE.Matrix4(), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), V = new THREE.Vector3(), S1 = new THREE.Vector3(1, 1, 1);
    let di = 0; for (let x = -98; x < 100; x += 4.4) if (Math.abs(x) > 6) dash.setMatrixAt(di++, M.compose(V.set(x, 0.06, ROAD_Z), q, S1)); dash.count = di; dash.frustumCulled = false; T.add(dash);
    /* the link from the avenue's end to the districts is the avenue itself (x −4…4); a little roundabout island where they meet */
    const isl = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 0.3, 20), new THREE.MeshLambertMaterial({ color: 0x6f9c5a })); isl.position.set(0, 0.15, ROAD_Z); T.add(isl); C.colliders.push({ x1: -1.8, x2: 1.8, z1: ROAD_Z - 1.8, z2: ROAD_Z + 1.8, on: true, fl: -1, soft: true });
    C.kitProp(kb, 'nt2-maple3', 0, 0.3, ROAD_Z, 5.5, 0);
    /* ── Rosewood Lane: ten houses, picket fences, mailboxes; ours is the big one at the west end ── */
    const xs = [-88, -73, -58, -43, -28], pal = [1, 2, 3, 4, 5, 1, 3, 5, 2, 4], pickets = [], lane = []; let hi = 0;
    [-1, 1].forEach((dir) => xs.forEach((x, k) => {
      const ours = dir === -1 && k === 0, name = ours ? 'hs-3balcony' : HS[(hi * 3 + k) % HS.length], front = ROAD_Z + dir * 9.2, h = ours ? 11 : (name === 'hs-slim' || name === 'hs-1gable' || name === 'hs-1round' ? 6.4 : 8.6);
      const CR = window.TownCraft, own = CR && CR.lane; let fp; if (own) { const q = CR.laneSpec(hi), hd = q.d / 2, cz = front + dir * hd; fp = { cx: x, cz, hw: q.w / 2, hd, front, dir: -dir }; C.kitSolid(x - fp.hw, cz - hd, x + fp.hw, cz + hd, false); lane.push({ i: hi, x, front, dir, box: ROAD_Z + dir * 5.9 }); } else fp = this.place(kb, name, x, front, -dir === 1 ? 1 : -1, h, pal[hi % pal.length]); hi++; if (!fp) return;
      // fp.dir is the facing; houses on the north side (dir −1) face +z
      const mbz = ROAD_Z + dir * 5.9, mbx = x + 3.2, label = (ours ? '' : (hi + 1) + ' ') + 'Rosewood Lane'; this.mailboxes.push({ x: mbx, z: mbz - dir * 0.9, name: '🏡 ' + (ours ? 'Our House' : label) });
      if (own) C.colliders.push({ x1: mbx - 0.2, x2: mbx + 0.2, z1: mbz - 0.25, z2: mbz + 0.25, on: true, fl: -1, soft: true }); else C.kitSpot(kb, 'pr-mailbox', mbx, mbz, 1.1, dir === -1 ? 0 : Math.PI, 0.25);
      const fy = ROAD_Z + dir * 6.4; this.fenceMat = this.fenceMat || new THREE.MeshLambertMaterial({ color: 0xf4efe6 }); if (!own) for (let fx = x - 6; fx <= x + 6; fx += 0.9) if (Math.abs(fx - x) > 1.4) pickets.push([fx, fy]);
      if (!own) { const rail = new THREE.Mesh(new THREE.BoxGeometry(12, 0.08, 0.05), this.fenceMat); rail.position.set(x, 0.65, fy); T.add(rail); } C.colliders.push({ x1: x - 6, x2: x - 1.4, z1: fy - 0.08, z2: fy + 0.08, on: true, fl: -1, soft: true }, { x1: x + 1.4, x2: x + 6, z1: fy - 0.08, z2: fy + 0.08, on: true, fl: -1, soft: true });
      C.kitProp(kb, pick(['nt2-maple1', 'nt2-birch1', 'nt2-maple5']), x - 5.2, 0, ROAD_Z + dir * 7.6, 6 + Math.random() * 2, Math.random() * 6);
      if (!own) for (let b = 0; b < 3; b++) C.kitProp(kb, pick(['nt2-bushf', 'nt2-bushsf', 'nt2-flower1', 'nt2-flower3', 'nt2-flower4']), x + rnd(-5, 5), 0, ROAD_Z + dir * rnd(7, 8.4), 0.8 + Math.random() * 0.6, Math.random() * 6);
      const house = { x, front, dir, name, ours, fp, door: [x, front - dir * 0.2 + dir * 0.9] }; this.houses.push(house); if (ours) this.ourHouse = house;
    }));
    if (lane.length) { try { window.TownCraft.lane(T, lane, (h) => ROAD_Z + h.dir * 6.4); } catch (e) { console.warn('[lane]', e); } }
    if (pickets.length) { const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.9, 0.06), this.fenceMat, pickets.length); pickets.forEach(([px, pz], i) => im.setMatrixAt(i, M.compose(V.set(px, 0.45, pz), new THREE.Quaternion(), S1))); im.frustumCulled = false; T.add(im); }
    if (window.TownCraft && TownCraft.lampPosts) { const sp = []; for (let x = -94; x < -10; x += 15) [-1, 1].forEach((sd) => { sp.push([x, ROAD_Z + sd * 5.3]); C.colliders.push({ x1: x - 0.15, x2: x + 0.15, z1: ROAD_Z + sd * 5.3 - 0.15, z2: ROAD_Z + sd * 5.3 + 0.15, on: true, fl: -1, soft: true }); }); TownCraft.lampPosts(T, sp); } else for (let x = -94; x < -10; x += 15) [-1, 1].forEach((sd) => C.kitSpot(kb, 'rd-light-square', x, ROAD_Z + sd * 4.2, 5.6, sd < 0 ? 0 : Math.PI, 0.15));
    this.sign('🏡 Rosewood Lane', '#7a2f4a', 3.6, -9, 3.0, ROAD_Z + 4.4, 0);
    /* ── Downtown: the post office, the town hall, the bank and the towers ── */
    const north = [['cp-building-a', 22, 13, '📮 Post Office', '#c8553d'], ['cp-sky-a', 38, 30], ['cp-building-l', 55, 15, '🏛 Town Hall', '#3f5f86'], ['cp-sky-c', 72, 34], ['cp-building-g', 88, 13, '🏦 Town Bank', '#4c8a5a']];
    const south = [['cp-building-d', 22, 12], ['cp-building-k', 37, 12], ['cp-sky-b', 54, 26], ['cp-building-h', 70, 12], ['cp-sky-e', 86, 28]];
    north.forEach(([n, x, h, label, col]) => { const fp = this.place(kb, n, x, ROAD_Z - 7.4, 1, h, 0); if (!fp) return; if (label) { this.sign(label, col, 4.2, x, 4.4, ROAD_Z - 7.25, 0); const d = { x, z: ROAD_Z - 5.6, name: label }; if (/Post/.test(label)) this.post = d; else if (/Hall/.test(label)) this.hall = d; else this.bank = d; C.kitSpot(kb, 'cp-awning', x, ROAD_Z - 6.6, 4.4, faceRy('cp-awning', 0, 1), 0); } });
    south.forEach(([n, x, h]) => this.place(kb, n, x, ROAD_Z + 7.4, -1, h, 0));
    for (let x = 14; x < 100; x += 16) [-1, 1].forEach((sd) => C.kitSpot(kb, 'rd-light-square-double', x, ROAD_Z + sd * 4.2, 5.8, sd < 0 ? 0 : Math.PI, 0.15));
    for (let x = 30; x < 96; x += 22) C.kitProp(kb, 'nt2-birch3', x, 0, ROAD_Z + 4.4, 6.5, x);
    C.kitSpot(kb, 'rd-dumpster', 96, ROAD_Z - 6.4, 1.6, 0, 0.8);
    this.sign('🏙 Downtown', '#3f5f86', 3.6, 9, 3.0, ROAD_Z + 4.4, 0);
    // lamp heads for the night glow
    for (let x = -94; x < -10; x += 15) [-1, 1].forEach((sd) => Lights.extra.push([x, 5.2, ROAD_Z + sd * 4.2]));
    for (let x = 14; x < 100; x += 16) [-1, 1].forEach((sd) => Lights.extra.push([x, 5.4, ROAD_Z + sd * 4.2]));
    /* ── the harbour fish market and a few boats bobbing at the beach ── */
    this.fishSt = { id: 'fishmarket', name: 'Fish Market', emoji: '🐟', keeper: 'Captain Ravi', x: -104.6, z: -98, rot: Math.PI / 2, col: '#245a7a', greet: 'Fresh catch! Got any fish for me? 🐟', props: ['fs-tuna', 'fs-redsnapper', 'fs-bluetang'] };
    this.fishKeepers = []; C.kitStall(T, kb, this.fishSt, this.fishKeepers);
    [[-118, -82, 0.4], [-121, -100, 2.2]].forEach(([x, z, r]) => { if (C.kitHas('sh-fishsmall')) { const b = Models.mesh('sh-fishsmall', 6); if (b) { if (window.TownBoats && TownBoats.on) return; (TP.smallBoats = TP.smallBoats || []).push(b); b.position.set(x, 0, z); b.rotation.y = r; T.add(b); this.bob = (this.bob || []).concat([b]); } } });
    [[-130, -76], [-135, -106], [-150, -88]].forEach(([x, z]) => { const b = Models.mesh('sh-buoyflag', 1.6); if (b) { b.position.set(x, 0, z); T.add(b); this.bob = (this.bob || []).concat([b]); } });
    /* ── nature: trees and flowers in the parks and along the new road ── */
    const n = MOBILE ? 30 : 70; for (let i = 0; i < n; i++) { const x = rnd(-96, 98), z = rnd(-208, -196); if (Math.abs(x) < 8) continue; C.kitProp(kb, pick(['nt2-maple1', 'nt2-maple3', 'nt2-maple5', 'nt2-birch1', 'nt2-birch3']), x, 0, z, rnd(6, 9), rnd(0, 6)); }
    [[-40, -90], [40, -90]].forEach(([cx, cz]) => { for (let i = 0; i < (MOBILE ? 10 : 22); i++) { const a = rnd(0, 6.28), r = rnd(10, 16); C.kitProp(kb, pick(['nt2-flower1', 'nt2-flower3', 'nt2-flower4', 'nt2-bushf', 'nt2-grass']), cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r, rnd(0.6, 1.2), rnd(0, 6)); } });
    kb.flush(T);
    /* ── townsfolk with stories ── */
    NPCS.add({ name: 'Tara', emoji: '👧', x: 22.5, z: -27, ry: Math.PI / 2, look: { scale: 0.7, shirt: 0xe07aa8, pants: 0x3a5a8a, style: 'long', skirt: true }, greet: () => (Quests.st('puppy') || {}).done ? 'Biscuit says woof! 🐶' : 'Have you seen my puppy? 😢', line: () => (Quests.st('puppy') || {}).done ? 'Biscuit and I play here every day now. Thank you!' : 'Biscuit is fluffy and grey and white. He likes parks!' });
    const lh = this.houses.find((h) => h.dir === 1 && h.x === -58) || this.houses[3];
    NPCS.add({ name: 'Grandma Leela', emoji: '👵', x: lh.x - 2.4, z: ROAD_Z + 7.6, ry: Math.PI, look: { shirt: 0xb07ac0, pants: 0x6a4a7a, hair: 0xd8d8d8, style: 'bun', skirt: true }, greet: 'Hello dears! Lovely evening 🌸', line: () => (Quests.st('flowers') || {}).done ? 'My flowers are still blooming on the windowsill 💐 You two are so sweet.' : 'I have lived on Rosewood Lane for fifty years. Oh, the stories!' });
    NPCS.add({ name: 'Postmaster Dev', emoji: '📮', x: this.post ? this.post.x + 2.6 : 24, z: ROAD_Z - 5.2, ry: 0, look: { shirt: 0x3f5f86, pants: 0x2e3a55, hat: 0x3f5f86 }, greet: 'Parcels need delivering! 📦', line: () => Delivery.job ? 'Hurry, that parcel will not deliver itself!' : 'Want some work? Every parcel pays, and quick ones get a tip.' });
    NPCS.add({ name: 'Mayor Asha', emoji: '🏛', x: this.hall ? this.hall.x + 2.6 : 57, z: ROAD_Z - 5.2, ry: 0, look: { shirt: 0x7a2f4a, pants: 0x2e2f38, style: 'bun' }, greet: 'Welcome to Downtown!', line: () => 'This week: ' + (Events.today()[0] || 'just a quiet, happy town') + '.' });
    this.ravi = { name: 'Captain Ravi', av: this.fishKeepers[0] && this.fishKeepers[0].av };
    /* ── the meadow east of the farm: a horse, a donkey and a bull ── */
    Herd.add('horsew', 1.7, [88, 100, 20, 52]); Herd.add('donkey', 1.25, [88, 100, 20, 52]); Herd.add('bull', 1.5, [88, 100, 20, 52]);
    const fm = new THREE.MeshLambertMaterial({ color: 0x8a6a4a }); [[87, 20, 87, 54], [101, 20, 101, 54], [87, 20, 101, 20], [87, 54, 101, 54]].forEach(([a, b, c, d]) => { const L = Math.hypot(c - a, d - b), r = new THREE.Mesh(new THREE.BoxGeometry(a === c ? 0.1 : L, 0.08, a === c ? L : 0.1), fm); r.position.set((a + c) / 2, 0.75, (b + d) / 2); T.add(r); const r2 = r.clone(); r2.position.y = 0.4; T.add(r2); for (let k = 0; k <= L; k += 3) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.95, 0.12), fm); p.position.set(a + (c - a) * k / L, 0.47, b + (d - b) * k / L); T.add(p); } C.colliders.push({ x1: Math.min(a, c) - 0.1, x2: Math.max(a, c) + 0.1, z1: Math.min(b, d) - 0.1, z2: Math.max(b, d) + 0.1, on: true, fl: -1, soft: true }); });
    /* ── signposts at the big junctions ── */
    Signs.build();
    /* ── a “for sale” sign on our house until we buy it ── */
    const oh = this.ourHouse; if (oh) { this.sale = this.sign('🏷 For sale · 1000 🪙', '#c8553d', 2.6, oh.x - 3.2, 1.9, ROAD_Z - 6.2, 0); this.plate = this.sign('💞 ' + 'J & M', '#7a2f4a', 2.4, oh.x - 3.2, 1.9, ROAD_Z - 6.2, 0); this.tickHouse(); }
    C.slowHooks.push(() => this.tickHouse());
  },
  tickHouse() { const own = Home.owned(); if (this.sale) this.sale.visible = !own; if (this.plate) this.plate.visible = own; },
  candidate() {
    if (!C.player.out || C.KIT.inShop || Home.inside) return null;
    if (this.post && near(this.post.x, this.post.z, 3.2)) return Delivery.job ? { label: '📦  Cancel this delivery', run: () => Delivery.cancel() } : { label: '📦  Pick up a parcel to deliver', run: () => Delivery.start('parcel', null, 14, 150, 'Parcel') };
    if (Delivery.near()) return { label: '📦  Deliver here', run: () => Delivery.drop() };
    if (this.bank && near(this.bank.x, this.bank.z, 3.2)) return { label: '🏦  Check our account', run: () => Phone.open('wallet') };
    if (this.hall && near(this.hall.x, this.hall.z, 3.2)) return { label: '🏛  Town notice board', run: () => Phone.open('events') };
    const oh = this.ourHouse; if (oh && near(oh.x, ROAD_Z - 8.4, 3)) return Home.owned() ? { label: '🏠  Go inside our house', run: () => Home.enter() } : { label: '🏷  Buy this house (1000 🪙)', run: () => Home.buyUI() };
    if (this.fishSt.spot && near(this.fishSt.spot[0], this.fishSt.spot[1], 2.6)) return { label: '🐟  Fish Market · talk to Captain Ravi', run: () => C.openOverlay(TP.shopUI(this.fishSt, this.ravi.av)) };
    return null;
  },
  step(dt, now) {
    if (this.bob) this.bob.forEach((b, i) => { b.position.y = Math.sin(now / 900 + i) * 0.08; b.rotation.z = Math.sin(now / 1300 + i) * 0.04; });
    this.fishKeepers.forEach((k) => { if (near(k.av.position.x, k.av.position.z, 60)) { k.av.position.y = Hours.open('fishmarket') ? 0 : -60; let a = Math.atan2(C.player.x - k.av.position.x, C.player.z - k.av.position.z) - k.av.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); if (near(k.av.position.x, k.av.position.z, 10)) k.av.rotation.y += a * Math.min(1, dt * 4); C.animateAvatar(k.av, 0, dt, false); } });
  },
};
TP.Town = Town;

/* ── animals that wander a paddock ── */
const Herd = {
  list: [],
  async add(kind, height, box) {
    await Models.need(['an-' + kind]); const src = C.KIT.anim[kind]; if (!src) return;
    const inst = THREE.SkeletonUtils.clone(src.scene), g = new THREE.Group(), bb = new THREE.Box3().setFromObject(src.scene); inst.scale.setScalar(height / ((bb.max.y - bb.min.y) || 4)); g.add(inst);
    const mixer = new THREE.AnimationMixer(inst), acts = {}; src.clips.forEach((c) => { acts[c.name.split('|').pop()] = mixer.clipAction(c); }); let cur = '';
    const o = { g, mixer, box, t: 0, tx: 0, tz: 0, play(n) { const a = acts[n] || acts.Idle; if (!a || cur === n) return; Object.values(acts).forEach((x) => x !== a && x.fadeOut(0.4)); a.reset().fadeIn(0.4).play(); cur = n; } };
    g.position.set(rnd(box[0] + 2, box[1] - 2), 0, rnd(box[2] + 2, box[3] - 2)); g.rotation.y = rnd(0, 6); C.castle.town.add(g); o.play('Idle'); mixer.update(Math.random() * 3); this.list.push(o);
  },
  step(dt) {
    this.list.forEach((o) => {
      const p = o.g.position; o.g.visible = near(p.x, p.z, 110); if (!o.g.visible) return; o.t -= dt; let mv = false;
      if (o.t <= 0) { o.t = rnd(4, 11); if (Math.random() < 0.55) { o.tx = rnd(o.box[0] + 2, o.box[1] - 2); o.tz = rnd(o.box[2] + 2, o.box[3] - 2); o.go = true; } else { o.go = false; o.idle = pick(['Idle', 'Eating', 'Idle_2', 'Eating']); } }
      if (o.go) { const dx = o.tx - p.x, dz = o.tz - p.z, d = Math.hypot(dx, dz); if (d > 0.5) { p.x += dx / d * 1.1 * dt; p.z += dz / d * 1.1 * dt; let a = Math.atan2(dx, dz) - o.g.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); o.g.rotation.y += a * Math.min(1, dt * 2); mv = true; } else o.go = false; }
      o.play(mv ? 'Walk' : (o.idle || 'Idle')); o.mixer.update(dt);
    });
  },
};

/* ── signposts: wooden posts with arrows and distances ── */
const Signs = {
  build() {
    const DEST = [['⛲ Plaza', 0, -38], ['⚓ Harbour', -108, -90], ['🏡 Rosewood Lane', -50, ROAD_Z], ['🏙 Downtown', 55, ROAD_Z], ['🌱 Our Garden', 70, 26], ['🦁 Zoo', -50, -38], ['🎠 Playground', 50, -38], ['🏘 Main Street', 0, -66], ['🚉 Town Station', 106, -100], ['🏰 Castle', 0, -20]]; if (window.TownRail && TownRail.active && TownRail.active()) { const mv = (L, k, x, z) => { const d = L.find((q) => q[0].indexOf(k) >= 0); if (d) { const i = typeof d[1] === 'number' ? 1 : 2; d[i] = x; d[i + 1] = z; } }; [DEST, POI].forEach((L) => { mv(L, '🦁', -204, 167); mv(L, '🎠', 128, 160); }); }   /* where they stand in the 3D world */
    const POSTS = [[6, -52], [-6.5, -70], [6.5, -128], [-6.5, -170], [-96, -80], [48, 18]], wood = new THREE.MeshLambertMaterial({ color: 0x7a5238 });
    POSTS.forEach(([x, z]) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); C.castle.town.add(g); const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 3.4, 7), wood); pole.position.y = 1.7; g.add(pole);
      const ds = DEST.map((d) => [d, Math.hypot(d[1] - x, d[2] - z)]).filter((d) => d[1] > 18).sort((a, b) => a[1] - b[1]).slice(0, 3);
      ds.forEach(([d, dist], k) => {
        const [c, gc] = C.mkCanvas(512, 96); gc.fillStyle = '#e9d6b4'; gc.beginPath(); gc.moveTo(0, 8); gc.lineTo(450, 8); gc.lineTo(506, 48); gc.lineTo(450, 88); gc.lineTo(0, 88); gc.closePath(); gc.fill(); gc.strokeStyle = '#7a5238'; gc.lineWidth = 6; gc.stroke();
        gc.fillStyle = '#4a2a1e'; gc.font = '700 38px Quicksand, sans-serif'; gc.textBaseline = 'middle'; gc.fillText(d[0] + '  ' + Math.round(dist / 10) * 10 + ' m', 20, 50);
        const m = new THREE.Mesh(C.unitPlane, new THREE.MeshLambertMaterial({ map: C.canvasTex(c), side: THREE.DoubleSide, alphaTest: 0.5 })); m.scale.set(2.3, 0.43, 1); const a = Math.atan2(d[1] - x, d[2] - z); m.position.set(Math.sin(a) * 1.1, 3.0 - k * 0.55, Math.cos(a) * 1.1); m.rotation.y = a - Math.PI / 2; g.add(m);
      });
      C.colliders.push({ x1: x - 0.15, x2: x + 0.15, z1: z - 0.15, z2: z + 0.15, on: true, fl: -1, soft: true });
    });
  },
};

/* ── our home: buy it, walk in, furnish it ── */
const HX = 250, HZ = -330, RW = 14, RD = 10;
const FURN = [
  { n: 'fu3-bed', name: 'Bed', e: '🛏️', p: 120, size: 2.3, sit: 0.55 }, { n: 'fu3-table', name: 'Table', e: '🪵', p: 60, size: 1.6 }, { n: 'fu3-chair', name: 'Chair', e: '🪑', p: 25, size: 1.05, sit: 0.5 },
  { n: 'fu3-bedside', name: 'Bedside table', e: '🗄️', p: 30, size: 0.7 }, { n: 'fu3-shelves', name: 'Shelves', e: '📚', p: 50, size: 1.9 }, { n: 'fu3-tallcab', name: 'Wardrobe', e: '🚪', p: 70, size: 2.1 },
  { n: 'fu3-counter', name: 'Kitchen counter', e: '🍳', p: 80, size: 1.6 }, { n: 'fu3-sink', name: 'Sink', e: '🚰', p: 60, size: 1.5 }, { n: 'fu3-oven', name: 'Oven', e: '🔥', p: 90, size: 1.05 },
  { n: 'plant', name: 'Potted plant', e: '🪴', bag: 'plant', size: 1.2 }, { n: 'fairy_lights', name: 'Fairy lights', e: '✨', bag: 'fairy_lights', size: 3 }, { n: 'painting', name: 'Little painting', e: '🖼️', bag: 'painting', size: 1.2 },
];
const Home = {
  inside: false, g: null, objs: [], edit: null,
  owned() { return !!(Save.data.house && Save.data.house.owned); },
  items() { return ((Save.data.house || {}).items || []).slice(); },
  buyUI() {
    const c = card('🏡  The house at the end of Rosewood Lane', 'Two floors, a balcony, a garden gate. Big enough for two, and maybe a puppy.'); c.append(el('p', 'sub', 'Price: 1000 🪙 from our shared wallet · you have ' + Save.coins));
    const b = el('div', 'tpBtns'); b.append(button('Buy it together 💞', async () => { close(); if (!(await Save.tx(-1000, 'Bought our house on Rosewood Lane 🏡'))) return; Save.set('house', { owned: true, items: [{ n: 'fu3-bed', x: -4.5, z: -2.5, r: 0 }, { n: 'fu3-table', x: 2, z: 0.5, r: 0 }, { n: 'fu3-chair', x: 0.9, z: 0.5, r: Math.PI / 2 }, { n: 'fu3-chair', x: 3.1, z: 0.5, r: -Math.PI / 2 }], at: Date.now(), by: C.me }); Town.tickHouse(); C.sendEvent('town', { t: 'say', m: '🏡 ' + C.me + ' bought our house on Rosewood Lane!' }); Events.show(1); banner('🏡  It is ours! Welcome home 💞  (walk to the front door to go inside)', 6000); Save.stat('house'); }, 'gold'), button('Not yet', close, 'alt')); c.append(b); open(c);
  },
  async buildRoom() {
    if (this.g) return; await Models.need(FURN.filter((f) => f.n.indexOf('fu3-') === 0).map((f) => f.n).concat(['nt2-bushf']));
    const g = new THREE.Group(); g.position.set(HX, 0, HZ); g.visible = false; C.castle.town.add(g); this.g = g;
    const floorT = (() => { const [c, x] = C.mkCanvas(256, 256); x.fillStyle = '#b98a5e'; x.fillRect(0, 0, 256, 256); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#ad7f55' : '#c09166'; x.fillRect(0, i * 32, 256, 31); } x.strokeStyle = 'rgba(80,50,30,.25)'; for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(0, i * 32); x.lineTo(256, i * 32); x.stroke(); } const t = C.canvasTex(x.canvas); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2); return t; })();
    const fl = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD), new THREE.MeshLambertMaterial({ map: floorT })); fl.rotation.x = -Math.PI / 2; fl.position.y = 0.02; g.add(fl);
    const wall = new THREE.MeshLambertMaterial({ color: 0xf3e4d6 }), trim = new THREE.MeshLambertMaterial({ color: 0xffffff }), H = 3.4;
    const W = (x, z, w, d) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), wall); m.position.set(x, H / 2, z); g.add(m); C.colliders.push({ x1: HX + x - w / 2, x2: HX + x + w / 2, z1: HZ + z - d / 2, z2: HZ + z + d / 2, on: true, fl: -1 }); };
    W(0, -RD / 2, RW, 0.2); W(-RW / 2, 0, 0.2, RD); W(RW / 2, 0, 0.2, RD); W(-RW / 4 - 0.8, RD / 2, RW / 2 - 1.6, 0.2); W(RW / 4 + 0.8, RD / 2, RW / 2 - 1.6, 0.2);
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(RW, RD), new THREE.MeshLambertMaterial({ color: 0xfaf3ea, side: THREE.DoubleSide })); ceil.rotation.x = Math.PI / 2; ceil.position.y = H; g.add(ceil);
    const sk = new THREE.Mesh(new THREE.BoxGeometry(RW, 0.14, 0.05), trim); sk.position.set(0, 0.07, -RD / 2 + 0.12); g.add(sk);
    // windows that show the sky outside, a rug, a ceiling lamp
    [-4, 0, 4].forEach((x) => { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.4), this.winMat = this.winMat || new THREE.MeshBasicMaterial({ color: 0xbfe0ff })); w.position.set(x, 1.9, -RD / 2 + 0.11); g.add(w); const f = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.08, 0.06), trim); f.position.set(x, 1.9, -RD / 2 + 0.13); g.add(f); const f2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.5, 0.06), trim); f2.position.set(x, 1.9, -RD / 2 + 0.13); g.add(f2); });
    const rug = new THREE.Mesh(new THREE.CircleGeometry(1.8, 32), new THREE.MeshLambertMaterial({ color: 0xc8456a })); rug.rotation.x = -Math.PI / 2; rug.position.set(2, 0.03, 0.5); g.add(rug);
    const lamp = new THREE.Sprite(spriteMat(GLOW, 0xffe0b0, 0.45)); lamp.scale.set(1.1, 1.1, 1); lamp.position.set(0, H - 0.4, 0); g.add(lamp); this.pl = new THREE.PointLight(0xffd9a8, 0, 14, 1.5); this.pl.position.set(HX, H - 0.6, HZ); C.scene.add(this.pl);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 2.4), new THREE.MeshLambertMaterial({ color: 0x8a5a3a })); door.position.set(0, 1.2, RD / 2 - 0.12); door.rotation.y = Math.PI; g.add(door);
    this.furn = new THREE.Group(); g.add(this.furn); this.layout();
  },
  async meshFor(it) {
    const f = FURN.find((x) => x.n === it.n); if (!f) return null;
    if (it.n === 'plant') { const g = new THREE.Group(), pot = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 0.45, 12), new THREE.MeshLambertMaterial({ color: 0xc8653d })); pot.position.y = 0.22; g.add(pot); const b = Models.mesh('nt2-bushf', 0.9); if (b) { b.position.y = 0.4; g.add(b); } return g; }
    if (it.n === 'fairy_lights') { const g = new THREE.Group(); for (let i = 0; i < 14; i++) { const s = new THREE.Sprite(spriteMat(GLOW, [0xffd27a, 0xff9ac0, 0xa0d8ff][i % 3], 0.9)); s.scale.set(0.4, 0.4, 1); s.position.set(-1.5 + i * 0.23, 2.9 - Math.sin(i / 13 * Math.PI) * 0.35, 0); g.add(s); } return g; }
    if (it.n === 'painting') { const g = new THREE.Group(), fr = (C.allFrames || []).filter((f2) => f2.picMat && f2.picMat.map), m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.8), new THREE.MeshBasicMaterial({ map: fr.length ? fr[Math.floor(hash(it.x + ':' + it.z) * fr.length)].picMat.map : null, color: fr.length ? 0xffffff : 0xd8c0a8 })); m.position.y = 1.8; g.add(m); const b = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.94, 0.05), new THREE.MeshLambertMaterial({ color: 0x6b4a33 })); b.position.set(0, 1.8, -0.03); g.add(b); return g; }
    return Models.mesh(it.n, f.size);
  },
  async layout() {
    if (!this.furn) return; while (this.furn.children.length) this.furn.remove(this.furn.children[0]); this.objs = [];
    for (const it of this.items()) { const m = await this.meshFor(it); if (!m) continue; m.position.set(it.x, 0, it.z); m.rotation.y = it.r || 0; this.furn.add(m); this.objs.push({ it, m }); }
  },
  async enter() {
    await this.buildRoom(); this.g.visible = true; this.inside = true; Held.hold(Held.id); fadeTravel('🏡 Home', () => { C.player.x = HX; C.player.z = HZ + RD / 2 - 3.4; C.player.y = 0; C.player.heading = Math.PI; C.camYaw = 0; C.camGoal = { yaw: 0, dist: 3.6, pitch: 0.42 }; });
    C.toast('🏡  Welcome home. Tap 🛋 Decorate to move things around', 3000); Quests.on('home');
  },
  leave() { const oh = Town.ourHouse; fadeTravel('', () => { this.inside = false; if (this.g) this.g.visible = false; C.player.x = oh.x; C.player.z = ROAD_Z - 6.8; C.player.y = 0; C.player.heading = 0; C.camGoal = { yaw: Math.PI, dist: 5.8, pitch: 0.2 }; }); },
  candidate() {
    if (!this.inside) return null; const lx = C.player.x - HX, lz = C.player.z - HZ;
    if (lz > RD / 2 - 1.6 && Math.abs(lx) < 1.2) return { label: '🚪  Go outside', run: () => this.leave() };
    for (const o of this.objs) { const f = FURN.find((x) => x.n === o.it.n); if (f && f.sit && Math.hypot(lx - o.it.x, lz - o.it.z) < 1.3) return { label: (f.n === 'fu3-bed' ? '🛏️  Sit on the bed' : '🪑  Sit down'), run: () => C.kitSit({ x: HX + o.it.x, z: HZ + o.it.z, h: (o.it.r || 0) + (f.n === 'fu3-chair' ? Math.PI : 0), y: 0, lift: f.sit }) }; }
    return { label: '🛋  Decorate', run: () => this.decorUI() };
  },
  decorUI() {
    const c = card('🛋  Decorate our home', 'Buy furniture, then place it. Everything is saved for both of you.'); c.append(el('p', 'sub', '🪙 ' + Save.coins));
    const items = this.items(); if (items.length) { c.append(el('p', 'sub', 'In the house:')); items.forEach((it, i) => { const f = FURN.find((x) => x.n === it.n) || { e: '•', name: it.n }; c.append(row(f.e + '  ' + f.name, '', [button('Move', () => { close(); this.startEdit(i); }, 'alt'), button('✕', () => { const l = this.items(); l.splice(i, 1); this.saveItems(l); close(); if (f.bag) Save.give(f.bag, 1); })])); }); }
    c.append(el('p', 'sub', 'Add something:'));
    FURN.forEach((f) => { if (f.bag) { if (Save.has(f.bag)) c.append(row(f.e + '  ' + f.name, 'From your bag', button('Place', () => { Save.take(f.bag); close(); this.addItem(f.n); }, 'green'))); return; } c.append(row(f.e + '  ' + f.name, '', button(f.p + ' 🪙', async () => { if (!(await Save.tx(-f.p, 'Furniture: ' + f.name))) return; close(); this.addItem(f.n); }))); });
    if (!FURN.some((f) => f.bag && Save.has(f.bag))) c.append(el('p', 'sub', 'Tip: plants, fairy lights and paintings come from the weekend market 🧺'));
    const b = el('div', 'tpBtns'); b.append(button('Done', close, 'alt')); c.append(b); open(c);
  },
  addItem(n) { const l = this.items(), lx = clamp(C.player.x - HX + Math.sin(C.player.heading) * 1.6, -RW / 2 + 1, RW / 2 - 1), lz = clamp(C.player.z - HZ + Math.cos(C.player.heading) * 1.6, -RD / 2 + 1, RD / 2 - 1.8); l.push({ n, x: Math.round(lx * 2) / 2, z: Math.round(lz * 2) / 2, r: 0 }); this.saveItems(l); setTimeout(() => this.startEdit(l.length - 1), 300); },
  saveItems(l) { const h = Object.assign({}, Save.data.house || { owned: true }); h.items = l; Save.set('house', h); this.layout(); },
  startEdit(i) {
    const l = this.items(), it = l[i]; if (!it) return; this.edit = { i, it: Object.assign({}, it) }; document.body.classList.add('tpEditing'); const bar = el('div', 'tpEdit');
    const mv = (dx, dz, dr) => { const e = this.edit.it; e.x = clamp(e.x + dx, -RW / 2 + 0.6, RW / 2 - 0.6); e.z = clamp(e.z + dz, -RD / 2 + 0.6, RD / 2 - 0.6); e.r = (e.r || 0) + (dr || 0); const o = this.objs[i]; if (o) { o.m.position.set(e.x, 0, e.z); o.m.rotation.y = e.r; } };
    // arrows move relative to where the camera looks, so “up” is always away from you
    const rel = (f, sd) => { const y = C.camYaw, fx = -Math.sin(y), fz = -Math.cos(y); return [fx * f - fz * sd, fz * f + fx * sd]; };
    [['⟲', () => mv(0, 0, Math.PI / 4)], ['⬆', () => { const d = rel(0.5, 0); mv(d[0], d[1]); }], ['⟳', () => mv(0, 0, -Math.PI / 4)], ['✓', () => done(true)], ['⬅', () => { const d = rel(0, -0.5); mv(d[0], d[1]); }], ['⬇', () => { const d = rel(-0.5, 0); mv(d[0], d[1]); }], ['➡', () => { const d = rel(0, 0.5); mv(d[0], d[1]); }], ['✕', () => done(false)]].forEach(([t, f]) => { const b = el('button', '', t); b.type = 'button'; b.onclick = (e) => { e.stopPropagation(); f(); }; bar.append(b); });
    const done = (ok) => { bar.remove(); document.body.classList.remove('tpEditing'); if (ok) { const l2 = this.items(); l2[i] = this.edit.it; this.saveItems(l2); C.toast('🛋  Placed!', 1400); } else this.layout(); this.edit = null; };
    document.body.append(bar); C.toast('Move it with the arrows, rotate with ⟲ ⟳, then ✓', 2600);
  },
  step(dt) { if (this.pl) this.pl.intensity = this.inside ? 0.9 : 0; if (this.winMat) { const s = C.skyAt(Clock.hour()); this.winMat.color.setRGB(s.bot[0] / 255, s.bot[1] / 255, s.bot[2] / 255); } void dt; },
};
TP.Home = Home; TP.FURN = FURN;

/* ── dates: invite each other, both get taken there, the same date plays on both screens ── */
const DATES = [
  { id: 'picnic', e: '🧺', n: 'Picnic by the pond', d: 'A blanket in the east park, snacks and the ducks', at: [36.5, -82.5] },
  { id: 'dinner', e: '🕯️', n: 'Candlelit dinner on the beach', d: 'A table for two by the waves, best at sunset', at: [-107.5, -66] },
  { id: 'boat', e: '🚣', n: 'Sunset row-boat', d: 'A slow loop round the bay, just the two of you', at: [-142, -92] },
  { id: 'icecream', e: '🍦', n: 'Ice cream walk', d: 'Two cones and a trail of hearts round the plaza', at: [0, -50] },
  { id: 'stars', e: '🌠', n: 'Stargazing on the sand', d: 'Lie back and count shooting stars (best at night)', at: [-108, -112] },
  { id: 'umbrella', e: '☂️', n: 'Umbrella walk', d: 'Hold hands under one umbrella (needs rain)', at: null },
];
const Dates = {
  cur: null, props: null, pending: null,
  ui() {
    const c = card('💞  Plan a date', Partner.here() ? partner() + ' is here — they will get your invite' : partner() + ' is not online right now — you can still go, and it goes in your date log');
    DATES.forEach((d) => c.append(row(d.e + '  ' + d.n, d.d, button(Partner.here() ? 'Invite' : 'Go', () => { close(); this.invite(d.id); }, 'gold'))));
    const log = (Save.data.dates || []).slice(-6).reverse(); if (log.length) { c.append(el('p', 'sub', 'Our last dates:')); log.forEach((x) => { const d = DATES.find((y) => y.id === x.d); c.append(row((d ? d.e + ' ' + d.n : x.d), new Date(x.at).toLocaleDateString())); }); }
    const b = el('div', 'tpBtns'); b.append(button('Close', close, 'alt')); c.append(b); return c;
  },
  invite(id) {
    if (id === 'umbrella' && Weather.k.rain < 0.3) { C.toast('☂️  It is not raining… try it when it rains (or set the weather on your phone)', 3200); return; }
    if (Partner.here()) { const at = Date.now() + 9000; this.pending = { id, at }; C.sendEvent('town', { t: 'inv', d: id, at }); banner('💌  Invitation sent to ' + partner() + '… waiting', 8000); setTimeout(() => { if (this.pending && this.pending.id === id && !this.cur) { this.pending = null; C.toast('💌  No answer — maybe next time. You can go alone too', 2600); } }, 12000); }
    else this.start(id, Date.now());
  },
  onInvite(p) { const d = DATES.find((x) => x.id === p.d); if (!d) return; SFX2.ding(); banner('💌  ' + (p.w || partner()) + ' invites you: ' + d.e + ' ' + d.n, 10000, [['Yes! 💞', () => { C.sendEvent('town', { t: 'acc', d: p.d, at: p.at }); this.start(p.d, p.at); }, 'gold'], ['Not now', () => C.sendEvent('town', { t: 'dec', d: p.d }), 'alt']]); },
  onAccept(p) { if (this.pending && this.pending.id === p.d) { this.pending = null; C.toast('💞  ' + partner() + ' said yes!', 2400); this.start(p.d, p.at); } },
  seat(i, base, h) { return { x: base[0] + (i ? 0.75 : -0.75) * Math.cos(h), z: base[1] - (i ? 0.75 : -0.75) * Math.sin(h), h, y: 0 }; },
  async start(id, at) {
    this.end(true); const d = DATES.find((x) => x.id === id); if (!d) return; const mine = C.me === 'M' ? 1 : 0; this.cur = { id, at, t0: performance.now(), done: false };
    if (id === 'umbrella') { if (!C.HOLD.on) C.holdToggle(); C.toast('☂️  Walk together under one umbrella… dance in the rain if you like 💃', 3600); this.cur.until = Date.now() + 120e3; return; }
    const g = new THREE.Group(); C.castle.town.add(g); this.props = g; const T = g;
    const blanket = (x, z, col) => { const b = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.4), new THREE.MeshLambertMaterial({ map: (() => { const [c, x2] = C.mkCanvas(64, 64); x2.fillStyle = '#fff4ea'; x2.fillRect(0, 0, 64, 64); x2.fillStyle = col; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2) x2.fillRect(i * 8, j * 8, 8, 8); const t = C.canvasTex(c); t.magFilter = THREE.NearestFilter; return t; })() })); b.rotation.x = -Math.PI / 2; b.position.set(x, 0.05, z); T.add(b); };
    const food = async (names, x, z, y) => { await Models.need(names); names.forEach((n, i) => { const m = Models.mesh(n, 0.32); if (m) { m.position.set(x + (i - (names.length - 1) / 2) * 0.45, y || 0.06, z); T.add(m); } }); };
    const candle = (x, y, z) => { const s = new THREE.Sprite(spriteMat(GLOW, 0xffc070, 1)); s.scale.set(0.7, 0.7, 1); s.position.set(x, y, z); T.add(s); this.cur.candles = (this.cur.candles || []).concat([s]); const w = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.18, 8), new THREE.MeshLambertMaterial({ color: 0xfff6e0 })); w.position.set(x, y - 0.12, z); T.add(w); };
    const travel = (x, z, h, sitSeat) => fadeTravel(d.e + ' ' + d.n, () => { C.teleport({ x, z, yaw: h + Math.PI, fl: 0 }); C.player.heading = h; if (sitSeat) setTimeout(() => C.kitSit(sitSeat), 250); });
    if (id === 'picnic') { const [x, z] = d.at, h = Math.atan2(40 - x, -90 - z); blanket(x, z, '#d6456e'); await food(['fd2-croissant', 'fd2-apple', 'fd2-cupcake', 'fd2-soda'], x, z + 0.2); travel(x, z + 1.6, h, this.seat(mine, [x, z], h)); this.cur.len = 70; this.cur.act = { label: '🍓  Share a snack', run: () => this.moment('🍓 You share a strawberry… sweet 💕') }; }
    if (id === 'dinner') {
      const [x, z] = d.at, tb = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.06, 20), new THREE.MeshLambertMaterial({ color: 0xfff8f0 })); tb.position.set(x, 0.85, z); T.add(tb); const lg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 0.85, 8), new THREE.MeshLambertMaterial({ color: 0x3a2a2a })); lg.position.set(x, 0.42, z); T.add(lg);
      candle(x - 0.15, 1.12, z); candle(x + 0.15, 1.12, z); await food(['fd2-pizza_slice', 'fd2-sushi_roll1'], x, z, 0.89);
      const s0 = { x: x, z: z - 1.0, h: 0, y: 0, lift: 0.45 }, s1 = { x: x, z: z + 1.0, h: Math.PI, y: 0, lift: 0.45 }; [s0, s1].forEach((s) => { const ch = Models.mesh('fu3-chair', 1.0); if (ch) { ch.position.set(s.x, 0, s.z + (s.h ? 0.1 : -0.1)); ch.rotation.y = s.h + Math.PI; T.add(ch); } });
      await Models.need(['fu3-chair']); travel(x, z - 1.8, 0, mine ? s1 : s0); this.cur.len = 80; this.cur.act = { label: '🥂  Make a toast', run: () => this.moment('🥂 To us, and to every day after this one 💕') }; this.music = setInterval(() => { if (!this.cur) return; [523, 659, 784, 659][Math.floor(Math.random() * 4)] && SFX2.tone([523, 587, 659, 784, 880][Math.floor(Math.random() * 5)], 0.6, 'sine', 0.02); }, 700);
    }
    if (id === 'icecream') { Save.give(mine ? 'strawberry' : 'vanilla', 1); Held.hold(mine ? 'strawberry' : 'vanilla'); this.rings = []; for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, s = new THREE.Sprite(spriteMat(GLOW, 0xff7aa8, 0.9)); s.scale.set(1.6, 1.6, 1); s.position.set(Math.cos(a) * 11, 1.3, -38 + Math.sin(a) * 11); T.add(s); this.rings.push(s); } travel(0, -50, 0); this.cur.len = 0; C.toast('🍦  Walk through all the glowing hearts round the fountain 💗', 3600); }
    if (id === 'stars') { const [x, z] = d.at; blanket(x, z, '#3a5a9a'); travel(x + 1.5, z, -Math.PI / 2, this.seat(mine, [x, z], Math.PI / 2)); this.cur.len = 90; this.cur.stars = true; this.cur.act = { label: '🌠  Make a wish', run: () => this.moment('🌠 You both make a wish… no telling!') }; if (Sky.night < 0.5) C.toast('🌠  It is daytime — the stars will be shy. Try again tonight ✨', 3400); }
    if (id === 'boat') {
      await Models.need(['sh-row']); const b = Models.mesh('sh-row', 4.2) || new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 4), new THREE.MeshLambertMaterial({ color: 0x8a5a3a })); T.add(b); this.boat = b; this.cur.len = 95;
      const me = this; fadeTravel('🚣 ' + d.n, () => {
        C.startRide({ sitting: true, noJoyExit: true, exitLabel: '🚣  Back to the pier', boat: true,
          step() { const t = (Date.now() - at) / 1000, p = me.boatAt(t); b.position.set(p.x, 0.05 + Math.sin(t * 1.3) * 0.05, p.z); b.rotation.y = p.h; b.rotation.z = Math.sin(t * 0.9) * 0.03; const off = mine ? -0.8 : 0.8; C.player.x = p.x + Math.sin(p.h) * off; C.player.z = p.z + Math.cos(p.h) * off; C.player.y = 0.25; C.player.heading = p.h + (mine ? 0 : Math.PI); if (t > 95) C.endRide(); },
          exit() { C.player.x = -140; C.player.z = -90; C.player.y = 0; me.finish(); } });
      });
    }
    if (d.at) this.cur.place = d.at;
  },
  boatAt(t) { const k = clamp(t / 95, 0, 1), a = k * Math.PI * 2, cx = -168, cz = -92, rx = 22, rz = 30; return { x: cx + Math.cos(a) * rx, z: cz + Math.sin(a) * rz, h: Math.atan2(-Math.sin(a) * rx, Math.cos(a) * rz) }; },
  moment(msg) { C.triggerEmote('love'); C.floatHearts({ x: C.player.x, y: 2.2, z: C.player.z }, 8, 0.8); C.toast(msg, 3000); C.sendEvent('town', { t: 'say', m: msg }); this.love(1); },
  love(n) { Save.stat('love', n); },
  candidate() { const c = this.cur; if (!c || !c.act) return null; if (c.place && !near(c.place[0], c.place[1], 6)) return null; return c.act; },
  step(dt, now) {
    const c = this.cur; if (!c) return;
    if (c.id === 'icecream' && this.rings) { this.rings.forEach((s) => { if (s.visible && near(s.position.x, s.position.z, 1.6)) { s.visible = false; SFX2.tone(880 + Math.random() * 300, 0.2, 'sine', 0.05); C.floatHearts(s.position, 3, 0.4); } s.material.opacity = 0.6 + 0.3 * Math.sin(now / 250); }); if (this.rings.every((s) => !s.visible)) this.finish(); }
    if (c.stars && Math.random() < dt * 0.4) Shoot.go();
    if (c.candles) c.candles.forEach((s, i) => { const f = 0.85 + Math.sin(now / 90 + i * 2) * 0.1 + Math.random() * 0.05; s.scale.set(0.7 * f, 0.7 * f, 1); });
    if (c.until && Date.now() > c.until) this.finish();
    if (c.len && (now - c.t0) / 1000 > c.len && !c.done && c.id !== 'boat') this.finish();
  },
  finish() { const c = this.cur; if (!c || c.done) return; c.done = true; const d = DATES.find((x) => x.id === c.id); const l = (Save.data.dates || []).concat([{ d: c.id, at: Date.now(), w: C.me }]).slice(-40); if (C.me === 'J' || !Partner.here()) Save.set('dates', l); this.love(3); Save.stat('dates'); banner('💞  ' + d.e + ' ' + d.n + ' — added to your date log', 4500); C.floatHearts({ x: C.player.x, y: 2.4, z: C.player.z }, 12, 1); setTimeout(() => this.end(), 4000); },
  end(silent) { if (this.props) { C.castle.town.remove(this.props); this.props = null; } clearInterval(this.music); this.rings = null; this.boat = null; this.cur = null; void silent; },
};
TP.Dates = Dates;

/* ── shooting stars (dates, and now and then on clear nights) ── */
const Shoot = {
  list: [],
  go() { const s = new THREE.Mesh(new THREE.PlaneGeometry(14, 0.25), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, fog: false, depthWrite: false, blending: THREE.AdditiveBlending })); const cp = C.camera.position, a = rnd(0, 6.28); s.position.set(cp.x + Math.cos(a) * 160, rnd(90, 140), cp.z + Math.sin(a) * 160); s.lookAt(cp.x, s.position.y, cp.z); s.rotation.z = rnd(-0.6, -0.2); C.scene.add(s); this.list.push({ s, t: 0, v: new THREE.Vector3(Math.cos(s.rotation.z), Math.sin(s.rotation.z), 0).applyQuaternion(s.quaternion).multiplyScalar(-90) }); },
  step(dt) { for (let i = this.list.length - 1; i >= 0; i--) { const o = this.list[i]; o.t += dt; o.s.position.addScaledVector(o.v, dt); o.s.material.opacity = clamp(0.9 - o.t * 1.4, 0, 1); if (o.t > 0.8) { C.scene.remove(o.s); this.list.splice(i, 1); } } if (Sky.night > 0.8 && Weather.k.cloud < 0.5 && outdoors() && Math.random() < dt / 40) this.go(); },
};

/* ═══════════════════════════════ PHASE 5 · MAP, PHONE, POLISH ═══════════════════════════════ */
const POI = [
  ['🏰', 'Castle', 0, -26], ['⛲', 'Plaza', 0, -48], ['🏘', 'Main Street', 0, -70], ['🦁', 'Zoo', -28, -38], ['🎠', 'Playground', 29, -38], ['🌳', 'West park', -32, -86], ['🦆', 'East park', 32, -86],
  ['⚓', 'Harbour', -100, -90], ['🎣', 'End of the pier', -138, -90], ['🏖', 'Beach', -107, -112], ['🌱', 'Our Garden', 66, 21], ['🥕', 'Farm stand', 49, 42], ['🐴', 'Meadow', 84, 37],
  ['🏡', 'Rosewood Lane', -50, -173], ['🏙', 'Downtown', 40, -173], ['📮', 'Post office', 22, -172], ['🚉', 'Town Station', 99, -100],
];
const MAPV = { x0: -240, z0: -230, size: 400, px: 1024 };
const Map2 = {
  base: null,
  w2m(x, z) { const k = MAPV.px / MAPV.size; return [(x - MAPV.x0) * k, (z - MAPV.z0) * k]; },
  build() {
    const c = document.createElement('canvas'); c.width = c.height = MAPV.px; const g = c.getContext('2d'), k = MAPV.px / MAPV.size, R = (x1, z1, x2, z2, col) => { const [a, b] = this.w2m(Math.min(x1, x2), Math.min(z1, z2)); g.fillStyle = col; g.fillRect(a, b, Math.abs(x2 - x1) * k, Math.abs(z2 - z1) * k); }, O = (x, z, r, col) => { const [a, b] = this.w2m(x, z); g.fillStyle = col; g.beginPath(); g.arc(a, b, r * k, 0, 7); g.fill(); };
    g.fillStyle = '#9cc77a'; g.fillRect(0, 0, MAPV.px, MAPV.px);
    R(-260, -260, C.SEA_X2, 200, '#6fb3d9'); R(C.SEA_X2, -150, -104, 40, '#ecd9a6'); R(-143.5, -91.5, -112, -88.5, '#a77b52');
    R(-30, -24, 30, 62, '#b9a6c6'); O(0, -38, 15, '#e3dccd'); O(0, -38, 3.5, '#8fc7e6');
    R(-76, -54, -24, -22, '#b9cf8a'); R(24, -54, 76, -22, '#e8d49a'); O(-40, -90, 7, '#7fb8dc'); O(40, -90, 7, '#7fb8dc');
    R(50, 32, 86, 52, '#a47b55'); R(52, 23, 86, 28, '#7a5a3c'); R(87, 20, 101, 54, '#b4d68a');
    g.strokeStyle = '#5b5d66'; g.lineWidth = 9 * k; const [ra, rb] = this.w2m(-80, -120); g.strokeRect(ra, rb, 160 * k, 60 * k);
    R(-4, -204, 4, -48, '#5b5d66'); R(-100, ROAD_Z - 3.5, 100, ROAD_Z + 3.5, '#5b5d66');
    g.strokeStyle = '#8a6a55'; g.lineWidth = 2.4 * k; g.setLineDash([6, 5]); const [la, lb] = this.w2m(LOOP_W(), LOOP_N()); g.beginPath(); if (g.roundRect) g.roundRect(la, lb, (C.LOOP.E - C.LOOP.W) * k, (C.LOOP.S - C.LOOP.N) * k, C.LOOP.R * k); else g.rect(la, lb, (C.LOOP.E - C.LOOP.W) * k, (C.LOOP.S - C.LOOP.N) * k); g.stroke(); g.setLineDash([]);
    C.SHOPS.forEach((s) => { if (s.cx != null) R(s.cx - 4, -76, s.cx + 4, -68.2, '#d7b9a0'); });
    Town.houses.forEach((h) => R(h.fp.cx - h.fp.hw, h.fp.cz - h.fp.hd, h.fp.cx + h.fp.hw, h.fp.cz + h.fp.hd, h.ours ? '#e07aa8' : '#e9c9a8'));
    [[22, 13], [38, 10], [55, 15], [72, 10], [88, 13]].forEach(([x, w]) => R(x - w / 2, ROAD_Z - 22, x + w / 2, ROAD_Z - 7.4, '#b8c4d4')); [[22, 12], [37, 12], [54, 10], [70, 12], [86, 10]].forEach(([x, w]) => R(x - w / 2, ROAD_Z + 7.4, x + w / 2, ROAD_Z + 20, '#b8c4d4'));
    this.base = c;
  },
  draw(ctx, W, cx, cz, zoom, rot, marks) {
    const k = MAPV.px / MAPV.size * zoom; ctx.save(); ctx.clearRect(0, 0, W, W); ctx.translate(W / 2, W / 2); ctx.rotate(rot); ctx.scale(zoom, zoom); const [mx, my] = this.w2m(cx, cz); ctx.drawImage(this.base, -mx, -my); ctx.restore(); this.marksOn(ctx, W, cx, cz, k, rot, marks);
  },
  /* away from the old town the round map borrows the big map: Metro City, the south, the harbour and the open sea */
  far(ctx, W, cx, cz, rot, marks) {
    const big = window.TownMap && TownMap.mini ? TownMap.mini() : null, k = 2.3; ctx.save(); ctx.clearRect(0, 0, W, W); ctx.fillStyle = cx < C.SEA_X2 - 60 ? '#34709f' : '#a0c078'; ctx.fillRect(0, 0, W, W); ctx.translate(W / 2, W / 2); ctx.rotate(rot); ctx.scale(k, k); ctx.fillStyle = '#34709f'; ctx.fillRect(-W, -W, C.SEA_X2 - cx + W, 2 * W); if (big) ctx.drawImage(big.cv, big.x0 - cx, big.z0 - cz, big.w, big.h); ctx.restore(); this.marksOn(ctx, W, cx, cz, k, rot, marks);
  },
  marksOn(ctx, W, cx, cz, k, rot, marks) {
    marks.forEach((m) => { const dx = (m.x - cx) * k, dz = (m.z - cz) * k, c = Math.cos(rot), s = Math.sin(rot); let px = dx * c - dz * s, py = dx * s + dz * c; const r = W / 2 - 10, d = Math.hypot(px, py); if (m.clamp && d > r) { px *= r / d; py *= r / d; } else if (d > W) return; ctx.font = (m.size || 16) + 'px "Segoe UI Emoji","Apple Color Emoji",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; if (m.dot) { ctx.fillStyle = m.dot; ctx.beginPath(); ctx.arc(W / 2 + px, W / 2 + py, m.r || 5, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); } else ctx.fillText(m.e, W / 2 + px, W / 2 + py); });
  },
  marks(full) {
    const m = []; const p = Partner.here(); if (p) m.push({ x: p.av.position.x, z: p.av.position.z, dot: '#e0457a', r: 6, clamp: true });
    const tr = Quests.st('treasure'); if (tr && !tr.done && tr.s <= 3) m.push({ x: TREASURE[tr.s - 1][0], z: TREASURE[tr.s - 1][1], e: '❔', clamp: true });
    if (Delivery.job && Delivery.job.left[0]) m.push({ x: Delivery.job.left[0].x, z: Delivery.job.left[0].z, e: '📦', clamp: true, size: 18 });
    if (Pet.o && !Pet.follow && (Quests.st('puppy') || {}).s === 1 && full) m.push({ x: Pet.o.g.position.x, z: Pet.o.g.position.z, e: '❔' });
    NPCS.list.forEach((n) => { if (Quests.wants(n.name)) m.push({ x: n.av.position.x, z: n.av.position.z, e: '❗', clamp: true }); });
    if (Dates.cur && Dates.cur.place) m.push({ x: Dates.cur.place[0], z: Dates.cur.place[1], e: '💞', clamp: true });
    if (Events.marketOn()) m.push({ x: 54, z: 88, e: '🧺' }); if (Events.movieOn()) m.push({ x: 80, z: 88, e: '🎬' });
    if (full) POI.forEach((q) => m.push({ x: q[2], z: q[3], e: q[0], size: 18 }));
    return m;
  },
  mini(now) {
    if (!this.base || !HUD.mini || HUD.root.style.display === 'none' || !LS('minimap', true)) { if (HUD.mini) HUD.mini.style.display = LS('minimap', true) ? '' : 'none'; return; }
    if (this._t && now - this._t < 120) return; this._t = now; HUD.mini.style.display = '';
    const g = HUD.mini.getContext('2d'), W = HUD.mini.width, y = C.camYaw, rot = Math.PI + y * -1 + Math.PI; void rot;
    const fx = -Math.sin(y), fz = -Math.cos(y), r2 = -Math.PI / 2 - Math.atan2(fz, fx);
    g.save(); g.beginPath(); g.arc(W / 2, W / 2, W / 2, 0, 7); g.clip(); const px = C.player.x, pz = C.player.z; if (px > C.SEA_X2 + 14 && px < 100 && pz > -196 && pz < 60) this.draw(g, W, px, pz, 1.9, r2, this.marks(false)); else this.far(g, W, px, pz, r2, this.marks(false));
    g.fillStyle = '#2f4fd0'; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); const hd = C.player.heading, ax = Math.sin(hd), az = Math.cos(hd), c = Math.cos(r2), s = Math.sin(r2), vx = ax * c - az * s, vy = ax * s + az * c, an = Math.atan2(vy, vx);
    g.translate(W / 2, W / 2); g.rotate(an); g.moveTo(14, 0); g.lineTo(-9, 9); g.lineTo(-4, 0); g.lineTo(-9, -9); g.closePath(); g.fill(); g.stroke(); g.restore();
    g.fillStyle = 'rgba(255,255,255,.85)'; g.font = '700 18px Quicksand, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.shadowColor = 'rgba(0,0,0,.65)'; g.shadowBlur = 5; g.fillText('N', W / 2 + s * (W / 2 - 14), W / 2 - c * (W / 2 - 14)); g.shadowBlur = 0;
  },
};
const LOOP_W = () => C.LOOP.W, LOOP_N = () => C.LOOP.N;
TP.Map = Map2;

/* ── taxis: anywhere in town, for a fare ── */
const Taxi = {
  fare(x, z) { return 3 + Math.round(Math.hypot(x - C.player.x, z - C.player.z) * 0.05); },
  async go(name, x, z) {
    if (C.ride) C.endRide(); const f = this.fare(x, z); if (!(await Save.tx(-f, 'Taxi to ' + name))) return; close(); SFX2.tone(660, 0.12, 'square', 0.04); setTimeout(() => SFX2.tone(660, 0.12, 'square', 0.04), 180);
    if (window.TownLife && TownLife.active && TownLife.active() && TownLife.taxiTo && !Home.inside && C.player.out && !C.KIT.inShop) { TownLife.taxiTo(name, x, z); Save.stat('taxis'); return; }   // a real cab drives to you and takes you there
    fadeTravel('🚕  To ' + name + '…', () => { if (Home.inside) { Home.inside = false; if (Home.g) Home.g.visible = false; } C.teleport({ x, z, yaw: Math.PI, fl: 0 }); }); Save.stat('taxis');
  },
};

/* ── the phone ── */
const APPS = [['map', '🗺️', 'Map', 'go'], ['dates', '💞', 'Dates', 'us'], ['messages', '💬', 'Messages', 'us'], ['camera', '📷', 'Camera', 'us'], ['us', '💗', 'Us', 'us'], ['events', '🎪', 'Events', 'fun'], ['quests', '📜', 'Quests', 'fun'], ['fish', '🐟', 'Fish log', 'fun'], ['wallet', '👛', 'Wallet', 'work'], ['bag', '👜', 'Bag', 'work'], ['home', '🏡', 'Home', 'work'], ['season', '🍂', 'Season', 'set'], ['weather', '⛅', 'Weather', 'set'], ['settings', '⚙️', 'Settings', 'set']];
/* Everything the plug-ins used to list in the ☰ panel is sorted into the phone by what it is for. '' = already in one of the apps above,
   'set' = a row in Settings; anything not named here still shows up under "More", so no option can go missing. */
const SECTIONS = [['go', 'Getting around'], ['us', 'Us'], ['fun', 'Things to do'], ['work', 'Work and home'], ['more', 'More'], ['set', 'Look and settings']];
const SORT = [[/directions/i, 'go', 'Map'], [/call a taxi/i, 'go', 'Taxi'], [/metro/i, 'go', 'Metro'], [/train/i, 'go', 'Trains'], [/flights/i, 'go', 'Flights'], [/bring my car/i, 'go', 'Bring car'], [/my rides/i, 'go', 'My rides'], [/find my car/i, 'go', 'Find car'], [/boats/i, 'go', 'Boats back'],
  [/avatars/i, 'us', 'Avatars'], [/let go of hands/i, 'us', 'Let go'], [/hold hands/i, 'us', 'Hold hands'], [/hidden hearts/i, 'us', 'Hearts'], [/hero suits/i, 'fun', 'Hero suits'], [/fireworks/i, 'fun', 'Fireworks'], [/tour/i, 'fun', 'Tour'], [/farm tip/i, 'fun', 'Farm tip'],
  [/people/i, 'us', 'People'], [/whistle/i, 'us', 'Whistle'], [/our garden/i, 'work', 'Our garden'], [/jkm cafe/i, 'work', 'JKM Cafe'], [/jobs/i, 'work', 'Jobs'], [/economy/i, 'work', 'Economy'], [/music|voices|graphics|battery|speed readout/i, 'set', ''], [/phone|plan a date|chat|photo mode|events & seasons/i, '', '']];
const Phone = {
  el: null,
  sorts() {   // [{ g, e, n, run, label }]
    return C.menuExtras.map((f) => { try { return f(); } catch (e) { return null; } }).filter(Boolean).map((x) => { const m = x.label.match(/^(\S+)\s+([\s\S]*)$/) || ['', '•', x.label], r = SORT.find((q) => q[0].test(x.label)); return { g: r ? r[1] : 'more', e: m[1], n: r && r[2] || m[2], label: m[2], run: x.run, i: r ? SORT.indexOf(r) : 99 }; }).sort((a, b) => a.i - b.i);
  },
  open(app) {
    const ph = el('div', 'tpPhone'), sc = el('div', 'tpScreen'); ph.append(sc); const hm = el('button', 'tpHome'); hm.type = 'button'; hm.setAttribute('aria-label', 'Home screen'); hm.onclick = (e) => { e.stopPropagation(); this.show(sc, ''); }; ph.append(hm);
    ph.addEventListener('pointerdown', (e) => e.stopPropagation()); this.el = ph; open(ph); this.show(sc, app || ''); SFX2.tone(1200, 0.05, 'sine', 0.03);
  },
  status(sc) { const s = el('div', 'tpStatus'); s.append(el('span', '', fmtH(Clock.hour())), el('span', '', Weather.now().icon + '  🪙 ' + Save.coins)); sc.append(s); },
  head(sc, t) { const h = el('h3'); const b = el('button', 'tpBack', '‹'); b.type = 'button'; b.onclick = (e) => { e.stopPropagation(); this.show(sc, ''); }; h.append(b, document.createTextNode(t)); sc.append(h); },
  show(sc, app) {
    sc.textContent = ''; this.status(sc); const A = this.apps;
    if (!app || !A[app]) {
      sc.append(el('p', 'sub', 'Hi ' + C.me + ' 💗  ' + (Events.today()[0] || 'A quiet, lovely day in town'))); const ex = this.sorts(), full = ex.some((x) => x.g === 'go' && x.n === 'Map');
      const icon = (e, n, fn) => { const b = el('button', 'tpApp'); b.type = 'button'; b.append(el('i', '', e), document.createTextNode(n)); b.onclick = (ev) => { ev.stopPropagation(); fn(); }; return b; };
      SECTIONS.forEach(([id, title]) => {
        const g = el('div', 'tpGrid'); g.dataset.g = id; const own = APPS.filter((a) => a[3] === id && !(a[0] === 'season' && !(window.TownYear && TownYear.Sea)));
        if (id !== 'set') ex.filter((x) => x.g === id && !(x.n === 'Taxi' && full)).forEach((x) => g.append(icon(x.e, x.n, () => { close(); x.run(); })));
        own.forEach(([aid, e, n]) => { const taxi = aid === 'map' && full, b = icon(taxi ? '🚕' : e, taxi ? 'Taxi' : n, () => this.show(sc, aid)); if (id === 'go' && g.children[1]) g.insertBefore(b, g.children[1]); else g.append(b); });
        if (g.children.length) sc.append(el('div', 'tpSec', title), g);
      }); return;
    }
    const t = APPS.find((a) => a[0] === app), tx = app === 'map' && this.sorts().find((x) => x.n === 'Taxi'); this.head(sc, tx ? '🚕  Taxi' : t[1] + '  ' + t[2]); A[app].call(this, sc);
  },
  apps: {
    map(sc) {
      const cv = el('canvas', 'tpMap'); cv.width = cv.height = 640; sc.append(cv); const g = cv.getContext('2d'); let cx = C.player.out ? C.player.x : 0, cz = C.player.out ? C.player.z : -60, zoom = 0.9;
      const paint = () => { Map2.draw(g, 640, cx, cz, zoom, 0, Map2.marks(true).concat([{ x: C.player.x, z: C.player.z, dot: '#2f4fd0', r: 8 }])); }; paint();
      let drag = null; cv.addEventListener('pointerdown', (e) => { drag = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); }); cv.addEventListener('pointermove', (e) => { if (!drag) return; const s = 640 / cv.clientWidth / (MAPV.px / MAPV.size * zoom); cx -= (e.clientX - drag[0]) * s; cz -= (e.clientY - drag[1]) * s; drag = [e.clientX, e.clientY]; paint(); }); cv.addEventListener('pointerup', () => { drag = null; });
      const zb = el('div', 'tpBtns'); zb.append(button('＋', () => { zoom = Math.min(3, zoom * 1.4); paint(); }, 'alt'), button('－', () => { zoom = Math.max(0.5, zoom / 1.4); paint(); }, 'alt'), button('📍 Me', () => { cx = C.player.x; cz = C.player.z; paint(); }, 'alt')); sc.append(zb);
      { const tx = this.sorts().find((x) => x.n === 'Taxi'); if (tx) sc.append(row('📍  Anywhere on the map', 'Pick a spot and a cab comes to you', button('Choose', () => { close(); tx.run(); }))); } sc.append(el('p', 'sub', '🚕 Take a taxi:')); POI.concat(Home.owned() && Town.ourHouse ? [['🏠', 'Our house', Town.ourHouse.x, ROAD_Z - 6.8]] : []).forEach(([e, n, x, z]) => sc.append(row(e + '  ' + n, Math.round(Math.hypot(x - C.player.x, z - C.player.z)) + ' m', button(Taxi.fare(x, z) + ' 🪙', () => Taxi.go(n, x, z), 'alt'))));
    },
    wallet(sc) {
      sc.append(el('div', 'tpBig', '🪙 ' + Save.coins)); sc.append(el('p', 'sub', 'Our shared wallet ' + (Save.online ? '· saved in the cloud ☁️' : '· saved on this device')));
      sc.append(el('p', 'sub', 'Ways to earn: 🎣 sell fish to Captain Ravi · ☕ café shifts with Mia · 📦 parcels from the post office · 🌱 grow and sell crops · 📜 quests'));
      (Save.ledger || []).slice(0, 25).forEach((e) => sc.append(row((e.d > 0 ? '＋' : '－') + Math.abs(e.d) + ' 🪙  ' + (e.r || ''), (e.w || '') + ' · ' + new Date(e.t).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }))));
    },
    bag(sc) {
      const ids = Object.keys(Save.bag).filter((id) => Save.bag[id] > 0 && ITEMS[id]); if (!ids.length) sc.append(el('p', 'sub', 'Your bag is empty. Shops sell things, fishing and the garden fill it up.'));
      ids.sort((a, b) => ITEMS[a].k.localeCompare(ITEMS[b].k)).forEach((id) => {
        const it = ITEMS[id], btns = [];
        if (!['tool', 'parcel'].includes(it.k)) btns.push(button('✋', () => { close(); Held.hold(id); }, 'alt'));
        if (it.k === 'food' || it.k === 'drink') btns.push(button(it.k === 'drink' ? '🥤' : '😋', () => { close(); Held.hold(id).then(() => Held.eat()); }));
        if (!['tool', 'parcel', 'seed'].includes(it.k)) btns.push(button('🎁', () => { close(); Gifts.give(id); }, 'gold'));
        sc.append(row(it.e + '  ' + it.n + ' ×' + Save.bag[id], it.k === 'fish' ? 'Captain Ravi pays ' + it.sell + ' 🪙' : it.k === 'crop' ? 'Hari pays ' + it.sell + ' 🪙' : it.k === 'seed' ? 'Plant in Our Garden' : it.k === 'decor' ? 'Place it in our home' : '', btns));
      });
    },
    quests(sc) {
      const act = Quests.active(); if (!act.length) sc.append(el('p', 'sub', 'No quests right now. Look for ❗ above people, and talk to the shopkeepers.'));
      act.forEach((d) => sc.append(row(d.emoji + '  ' + d.title, d.goal(Quests.st(d.id).s) + ' · from ' + d.giver)));
      const done = Q_DEFS.filter((d) => (Quests.st(d.id) || {}).done); if (done.length) { sc.append(el('p', 'sub', 'Completed:')); done.forEach((d) => sc.append(row('✅  ' + d.emoji + ' ' + d.title, '+' + d.reward + ' 🪙'))); }
      const left = Q_DEFS.filter((d) => !Quests.st(d.id)).length; sc.append(el('p', 'sub', left + ' more stories to find around town.'));
    },
    dates(sc) { const c = Dates.ui(); c.querySelectorAll('.tpRow,.sub').forEach((x) => sc.append(x)); },
    events(sc) {
      const l = Events.today(); (l.length ? l : ['Nothing special today — a perfect day for a walk']).forEach((t) => sc.append(row(t, '')));
      sc.append(el('p', 'sub', 'Every week: 🧺 Sat & Sun market (9–5) · 🎬 Friday movie night (6:30 pm) · 🎆 Saturday fireworks (9 pm)'));
      const TY = window.TownYear; if (TY && TY.countdown) [['🎉  Parade', 'Floats and a band along Metro Avenue · Saturdays 3 pm', 'Watch', () => TY.paradeStart(true)], ['🏃  Fun run', 'Join the runners · Sundays 10 am', 'Run', () => TY.runStart(true)], ['🥂  New Year countdown', 'Ten seconds, then the sky lights up', 'Start', TY.countdown], ['✨  Festival Green', 'The market, films and seasonal lights', 'Go', TY.goGreen]].forEach(([n, d, b, fn]) => sc.append(row(n, d, button(b, () => { close(); fn(); }))));
      sc.append(row('🎆  Fireworks now', 'Light up the sky for both of you', button('50 🪙', async () => { if (await Save.tx(-50, 'Fireworks show 🎆')) { close(); Events.show(2, true); } }, 'gold')));
      sc.append(row('🎬  Movie night now', 'Our photos on the big screen at Festival Green for 1 hour', button('30 🪙', async () => { if (await Save.tx(-30, 'Movie night 🎬')) { Save.set('movie', Date.now() + 3600e3); Events.movie.userData.always = true; Events.tick(); close(); C.toast('🎬  Movie night is on at the plaza — grab a beanbag 🍿', 3200); } }, 'gold')));
      sc.append(el('p', 'sub', 'Shops: ' + C.SHOPS.map((s) => s.emoji + ' ' + Hours.label(s.id) + (Hours.open(s.id) ? '' : ' (closed)')).join(' · ')));
    },
    fish(sc) {
      const log = Save.stats.fishlog || {}, all = Object.keys(ITEMS).filter((id) => ITEMS[id].k === 'fish'), got = all.filter((id) => log[id]).length;
      sc.append(el('p', 'sub', got + ' of ' + all.length + ' fish found · ' + (Save.stats.fish || 0) + ' caught in total'));
      all.forEach((id) => { const it = ITEMS[id], r = RARITY(id); sc.append(row((log[id] ? it.e + '  ' + it.n : '❔  ???'), (log[id] ? '×' + log[id] + ' · ' : '') + ['', 'common', 'uncommon', 'rare', 'legendary'][r] + (id === 'f_anglerfish' ? ' · night only' : id === 'f_shark' ? ' · in the rain' : id === 'f_sunfish' ? ' · daytime' : ['f_koi', 'f_betta', 'f_goldfish'].includes(id) ? ' · park ponds' : ''))); });
    },
    season(sc) {
      const Y = window.TownYear, S = Y.Sea; sc.append(el('p', 'sub', 'How the town looks on this device. Day, night and the weather carry on as usual.'));
      const ON = () => { const b = button('On', () => {}, 'green'); b.disabled = true; b.style.opacity = 1; return b; };
      Y.choices().forEach(([k, e, n, d]) => sc.append(row(e + '  ' + n, d, S.pick === k ? ON() : button('Choose', () => { S.set(k); this.show(sc, 'season'); }, 'alt'))));
    },
    weather(sc) {
      const w = Weather.now(); sc.append(el('div', 'tpBig', w.icon + ' ' + w.name)); sc.append(el('p', 'sub', 'The same sky for both of you. Change it for the next 2 hours:'));
      Object.keys(W_KINDS).forEach((k) => sc.append(row(W_KINDS[k].icon + '  ' + W_KINDS[k].name, '', button(k === Weather.cur ? 'Now' : 'Set', () => { Weather.set(k, 2); this.show(sc, 'weather'); }, k === Weather.cur ? 'alt' : ''))));
      sc.append(row('🔄  Back to the real forecast', '', button('Reset', () => { Save.set('weather', null); Weather.cur = Weather.want(); HUD.update(true); this.show(sc, 'weather'); }, 'alt')));
      if (window.TownSkies) TownSkies.page(sc, { el, row, button, close, again: () => this.show(sc, 'weather') });
    },
    home(sc) {
      if (!Home.owned()) { sc.append(el('p', 'sub', 'The house at the end of Rosewood Lane is for sale: 1000 🪙. You have ' + Save.coins + '.')); const m = el('div', 'tpMeter'); m.append(Object.assign(el('i'), { style: 'left:0;width:' + Math.min(100, Save.coins / 10) + '%' })); sc.append(m); }
      else { const it = Home.items(); sc.append(el('p', 'sub', 'Our home · ' + it.length + ' things inside')); }
      const oh = Town.ourHouse; if (oh) sc.append(row('🚕  Go to the house', '', button(Taxi.fare(oh.x, ROAD_Z - 6.8) + ' 🪙', () => Taxi.go('our house', oh.x, ROAD_Z - 6.8), 'alt')));
    },
    us(sc) {
      const st = Save.stats, love = st.love || 0, lvl = Math.floor(love / 10) + 1; sc.append(el('div', 'tpBig', '💗 Level ' + lvl)); const m = el('div', 'tpMeter'); const i = el('i'); i.style.left = '0'; i.style.width = (love % 10) * 10 + '%'; i.style.background = '#e0457a'; m.append(i); sc.append(m);
      [['💞 Dates', (Save.data.dates || []).length], ['🎁 Gifts given', st.gifts || 0], ['🐟 Fish caught', st.fish || 0], ['📦 Deliveries', st.deliveries || 0], ['☕ Café shifts', st.shifts || 0], ['🌱 Crops harvested', st.harvested || 0], ['📜 Quests done', st.quests || 0], ['😋 Treats eaten', st.eaten || 0]].forEach(([a, b]) => sc.append(row(a, '', el('b', '', String(b)))));
      if (Save.data.anniv) sc.append(el('p', 'sub', '💍 Our anniversary: ' + Save.data.anniv.split('-').reverse().join('/')));
    },
    messages(sc) { sc.append(el('p', 'sub', 'Chat opens over the town.')); sc.append(button('💬  Open chat', () => { close(); C.openChat(); })); sc.append(el('p', 'sub', ' ')); sc.append(button('📮  Check the post box', () => { Gifts.collect(); }, 'alt')); },
    camera() { close(); C.enterPhoto(); },
    settings(sc) {
      const ai = el('input'); ai.type = 'date'; ai.style.cssText = 'font:600 14px Quicksand,sans-serif;padding:6px;border-radius:10px;border:1px solid #b9c3e0'; if (Save.data.anniv) ai.value = new Date().getFullYear() + '-' + Save.data.anniv; ai.onchange = () => { if (ai.value) { Save.set('anniv', ai.value.slice(5)); C.toast('💍  Anniversary saved — the town will celebrate it every year', 2600); } };
      sc.append(row('💍  Our anniversary', 'Festival, lanterns and fireworks on the day', ai));
      const tog = (label, sub, key, def, fn) => { const on = LS(key, def); sc.append(row(label, sub, button(on ? 'On' : 'Off', () => { LSset(key, !on); if (fn) fn(!on); this.show(sc, 'settings'); }, on ? 'green' : 'alt'))); };
      tog('🕰  Real shop hours', 'Shops open and close with the real clock', 'real-hours', true, (v) => { LSset('always-open', !v); Hours.tick(); });
      tog('🧭  Minimap', 'The little round map', 'minimap', true);
      this.sorts().filter((x) => x.g === 'set').forEach((x) => { const [n, v] = x.label.split(/:\s*/), k = /music/i.test(n) ? 'Music and town sounds' : /voices/i.test(n) ? 'Songs and voices as you enter a room' : /graphics/i.test(n) ? 'Sharper picture or a cooler device' : /battery/i.test(n) ? 'How hard the device works' : '', sw = /^(on|off)$/i.test(v || '') && !/graphics/i.test(n); sc.append(row(x.e + '  ' + n, k, button(v ? v[0].toUpperCase() + v.slice(1) : 'Open', () => { if (!sw) close(); x.run(); if (sw) this.show(sc, 'settings'); }, sw && /on/i.test(v) ? 'green' : 'alt'))); });
    },
  },
};
TP.Phone = Phone;

/* ═══════════════════════════════ WIRING ═══════════════════════════════ */
TP.live = () => { try { return { h: Held.id || '', f: Fishing.on ? 1 : 0, u: Weather.mine ? 1 : 0, b: C.HOLD && C.HOLD.on ? 1 : 0 }; } catch (e) { return null; } };
TP.onRemote = (r, tp) => {
  if (!r || !r.av) return; const av = r.av, u = av.userData; tp = tp || {};
  if ((u.tpHeldId || '') !== (tp.h || '')) Held.put(av, tp.h || '');
  Weather.attach(av, !!tp.u, 0x3a7bd5, !!tp.b);
  if (tp.f && !u.tpRod) { u.tpRod = Fishing.rod(); av.add(u.tpRod); } else if (!tp.f && u.tpRod) { av.remove(u.tpRod); u.tpRod = null; }
  if (u.acts) { u.act = tp.f && u.acts.fish_idle ? 'fish_idle' : null; u.actMove = (tp.h === 'parcel' || tp.h === 'pizza_box') ? 'carry' : null; }
};
function onTown(p) {
  if (!p || !p.t) return; const who = p.w || partner();
  if (p.t === 'coins') { Save.coins = p.v; Save.ledger.unshift({ w: who, d: p.d, r: p.r, b: p.v, t: new Date().toISOString() }); Save.local(); HUD.update(true); if (Math.abs(p.d) >= 20) C.toast((p.d > 0 ? '🪙  ' + who + ' earned ' + p.d : '🪙  ' + who + ' spent ' + (-p.d)) + ' · ' + p.r, 2600); }
  if (p.t === 'set') { Save.data[p.k] = p.v; Save.local(); if (p.k === 'farm') Garden.refresh(); if (p.k === 'house') { Home.layout(); Town.tickHouse(); } if (p.k === 'weather') Weather.cur = Weather.want(); if (p.k === 'gifts') Gifts.collect(); if (p.k === 'movie') Events.tick(); HUD.update(true); }
  if (p.t === 'gift') { setTimeout(() => Gifts.collect(), 600); C.floatHearts({ x: C.player.x, y: 2.4, z: C.player.z }, 6, 0.6); }
  if (p.t === 'fw') Events.show(p.m || 2, false);
  if (p.t === 'lantern') Events.lantern(false);
  if (p.t === 'inv') Dates.onInvite(p); if (p.t === 'acc') Dates.onAccept(p); if (p.t === 'dec') { Dates.pending = null; C.toast('💌  ' + who + ' can not right now — maybe later 💕', 2600); }
  if (p.t === 'say' && p.m) C.toast(p.m, 3200);
}

TP.init = async function (api) {
  C = api; THREE = api.THREE; injectCSS(); GLOW = glowTex(); POOL = glowTex('rgba(255,214,150,.9)', 'rgba(255,190,120,.35)');
  if (LS('real-hours', true) === false) LSset('always-open', true);
  await Save.load(); HUD.build(); Weather.build(); Sky.build();
  C.liveEvents.town = onTown;
  try { C.setLoad('Building Rosewood Lane and Downtown…', 97); await Town.build(); } catch (e) { console.warn('town districts', e); }
  try { await Events.build(); } catch (e) { console.warn('town events', e); }
  try { Lights.build(); } catch (e) { console.warn('town lights', e); }
  try { Hours.build(); Traffic.build(); Garden.build(); Map2.build(); } catch (e) { console.warn('town build', e); }
  const pu = Quests.st('puppy'); if (pu && !pu.done) Quests.spawnPup().then(() => { if (pu.s === 2) Pet.follow = true; });
  /* every frame */
  C.frameHooks.push((dt, now) => {
    try {
      dt = Math.min(dt, 0.1); Weather.step(dt, now); Lights.step(dt, now); Traffic.step(dt, now); Amb.step(dt, now); NPCS.step(dt, now); Pet.step(dt, now); Herd.step(dt); Town.step(dt, now);
      Events.step(dt, now); Dates.step(dt, now); Shoot.step(dt); Delivery.step(now); Quests.step(now); Home.step(dt); Held.step(); Map2.mini(now);
    } catch (e) { if (!TP._err) { TP._err = 1; console.warn('town frame', e); } }
  });
  const post = (dt, now) => { try { Sky.post(Math.min(dt, 0.1), now); } catch (e) { if (!TP._err2) { TP._err2 = 1; console.warn('town sky', e); } } };
  C.frameHooks.push(post);
  C.slowHooks.push(() => { const i = C.frameHooks.indexOf(post); if (i >= 0 && i !== C.frameHooks.length - 1) { C.frameHooks.splice(i, 1); C.frameHooks.push(post); } HUD.update(); });
  /* what the action button offers */
  C.candidateHooks.push(() => {
    if (!C.player.out || C.ride) return null;
    try {
      return Home.candidate() || Dates.candidate() || Quests.candidate() || NPCS.candidate() || Town.candidate() || Garden.candidate() || Events.candidate()
        || (!C.KIT.inShop && !Home.inside && Fishing.where() ? { label: '🎣  Go fishing', run: () => Fishing.start() } : null)
        || (!C.KIT.inShop && near(6, -54.5, 2.6) ? { label: '🚕  Take a taxi', run: () => Phone.open('map') } : null);
    } catch (e) { return null; }
  });
  C.menuExtras.push(() => ({ label: '📱  Open my phone', top: 1, run: () => Phone.open() }));
  C.menuExtras.push(() => ({ label: '💞  Plan a date', run: () => Phone.open('dates') }));
  const kick = () => { Amb.start(); window.removeEventListener('pointerdown', kick); window.removeEventListener('keydown', kick); }; window.addEventListener('pointerdown', kick); window.addEventListener('keydown', kick);
  HUD.update(true);
  setTimeout(() => { if (!C.me3d) return; Gifts.collect(); const l = Events.today(); if (l.length && C.player.out) banner('📣  ' + l[0], 6000); }, 4000);
  window.__town = TP;
};
})();
