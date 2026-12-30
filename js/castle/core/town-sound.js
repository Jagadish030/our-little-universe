/* ════════════════════════════════════════════════════════════════════════
   TOWN SOUND — what the place under your feet and around you sounds like.

   • Footsteps that belong to the ground: sand, boards, snow, grass, asphalt,
     stone, marble and wet streets. No two steps are quite the same.
   • Waves that roll in, break and drain back down the beach, bigger in a wind.
   • Wind that rises and falls with the gusts you can see in the trees, with
     leaves rustling in it.
   • Soft live jazz drifting out of the cafés, muffled in the street.

   Everything is made on the spot, so there is nothing to download. It follows
   the music switch and stays silent while the page is hidden.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
'use strict';
const TS = window.TownSound = { on: false }; let C = null, a = null, out = null, NB = null, BB = null, MU = null;
const clamp = (v, x, y) => (v < x ? x : v > y ? y : v), rnd = (x, y) => x + Math.random() * (y - x), smooth = (x, y, v) => { const t = clamp((v - x) / (y - x), 0, 1); return t * t * (3 - 2 * t); };
const live = () => a && C.prefs.music && !document.hidden && a.state === 'running';

function begin() {
  a = C.actx || window.__townActx; if (!a || TS.on) return !!a; TS.on = true; out = a.createDynamicsCompressor(); out.threshold.value = -20; out.ratio.value = 3; MU = a.createBiquadFilter(); MU.type = 'lowpass'; MU.frequency.value = 21000; out.connect(MU).connect(a.destination);
  const n = a.sampleRate * 3; NB = a.createBuffer(1, n, a.sampleRate); BB = a.createBuffer(1, n, a.sampleRate); const w = NB.getChannelData(0), b = BB.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { const q = Math.random() * 2 - 1; w[i] = q; l = (l + 0.02 * q) / 1.02; b[i] = l * 3.5; }
  const loop = (buf, type, f, q) => { const s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain(); s.buffer = buf; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(out); s.start(0, Math.random() * 2); return { f: fl.frequency, g: g.gain }; };
  TS.wind = loop(BB, 'bandpass', 380, 0.6); TS.whistle = loop(NB, 'bandpass', 900, 9); TS.leaf = loop(NB, 'highpass', 3200, 0.5); TS.sea = loop(BB, 'lowpass', 420, 0.5); return true;
}
/* under water everything above sounds dull and far away */
TS.muffle = (on) => { if (!MU || TS._mu === !!on) return; TS._mu = !!on; MU.frequency.setTargetAtTime(on ? 210 : 21000, a.currentTime, on ? 0.08 : 0.05); };
/* one burst of shaped noise */
function burst(vol, type, f, q, att, dec, when, pan, buf) {
  const t = a.currentTime + (when || 0), s = a.createBufferSource(), fl = a.createBiquadFilter(), g = a.createGain(); s.buffer = buf || NB; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(0.0001, t + att + dec); s.connect(fl).connect(g); if (pan && a.createStereoPanner) { const p = a.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p).connect(out); } else g.connect(out); s.start(t, Math.random() * 2.2); s.stop(t + att + dec + 0.03); return fl;
}
function thump(vol, f, d, when) { const t = a.currentTime + (when || 0), o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.55, t + d); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(out); o.start(t); o.stop(t + d + 0.02); }

/* ── what are you walking on? ── */
TS.extra = [];   // islands and new places answer first: (x, z) → 'sand' | 'grass' | …
TS.surface = () => {
  const P = C.player, x = P.x, z = P.z; if (!P.out || C.KIT.inShop) return P.out || !P.fl ? 'marble' : 'wood';
  if (window.TownPlus && TownPlus.Home && TownPlus.Home.inside) return 'wood'; for (const f of TS.extra) { const s = f(x, z); if (s) return s; }
  if (C.kitOnPier(x, z)) return 'wood'; if ((P.y || 0) > 1.5) return 'stone';
  if (x < C.SEA_X2 + 8.6 && z > -207 && z < 97) return 'sand';
  if (Math.hypot(x, z + 38) < 15) return window.TownLook && TownLook.snow > 0.35 ? 'snow' : 'stone';
  const rd = window.TownMap && TownMap.nearRoad ? TownMap.nearRoad(x, z, 14) : null, road = rd ? Math.hypot(rd[0] - x, rd[1] - z) : 99; if (road < 4.6) return 'asphalt';
  if (window.TownLook && TownLook.snow > 0.35) return 'snow'; const city = x > -110 && x < 116 && z < -205 && z > -760; return city || road < 8 || Math.hypot(x, z + 38) < 26 ? 'stone' : 'grass';
};
let foot = 0;
TS.step = (kind, run) => {
  if (!live()) return; const v = (run ? 1.35 : 1) * rnd(0.8, 1.15), j = rnd(0.88, 1.14), p = (foot ^= 1) ? 0.12 : -0.12, wet = window.TownPlus && TownPlus.Weather ? TownPlus.Weather.k.rain : 0;
  switch (kind) {
    case 'sand': burst(0.05 * v, 'bandpass', 900 * j, 0.6, 0.03, 0.16, 0, p); burst(0.03 * v, 'highpass', 3000 * j, 0.5, 0.02, 0.1, 0.05, p); break;
    case 'snow': for (let i = 0; i < 6; i++) burst(0.045 * v * rnd(0.5, 1), 'bandpass', rnd(1500, 3600), 3.5, 0.004, rnd(0.02, 0.05), i * 0.016 + rnd(0, 0.01), p); thump(0.05 * v, 90 * j, 0.09); break;
    case 'grass': burst(0.034 * v, 'bandpass', 2300 * j, 0.7, 0.018, 0.1, 0, p); burst(0.05 * v, 'lowpass', 240 * j, 0.7, 0.006, 0.09, 0, p, BB); break;
    case 'wood': thump(0.11 * v, 165 * j, 0.1); burst(0.05 * v, 'bandpass', 620 * j, 2.4, 0.003, 0.07, 0, p); if (Math.random() < 0.07) burst(0.02, 'bandpass', 420 * j, 18, 0.06, 0.2, 0.05, p); break;
    case 'marble': burst(0.05 * v, 'bandpass', 2600 * j, 2.2, 0.001, 0.035, 0, p); thump(0.05 * v, 210 * j, 0.05); burst(0.012 * v, 'bandpass', 1900 * j, 1, 0.02, 0.26, 0.03, p); break;
    case 'stone': burst(0.045 * v, 'bandpass', 1900 * j, 1.4, 0.002, 0.05, 0, p); thump(0.05 * v, 130 * j, 0.06); burst(0.018 * v, 'highpass', 3600, 0.7, 0.004, 0.04, 0.05, p); break;
    case 'metal': thump(0.08 * v, 240 * j, 0.14); burst(0.03 * v, 'bandpass', 3100 * j, 14, 0.001, 0.16, 0, p); break;
    default: burst(0.045 * v, 'bandpass', 1250 * j, 0.9, 0.003, 0.06, 0, p); thump(0.045 * v, 105 * j, 0.06); burst(0.02 * v, 'highpass', 4200, 0.7, 0.006, 0.05, 0.045, p);
  }
  if (wet > 0.25 && kind !== 'marble' && kind !== 'wood' && kind !== 'snow') burst(0.05 * v * Math.min(1, wet), 'bandpass', 3400 * j, 1.1, 0.01, 0.13, 0.02, p);
};

/* ── a wave rolls in, breaks, and drains away over the sand ── */
let nextWave = 0;
TS.shoreD = () => { const P = C.player; let d = Math.abs(P.x - C.SEA_X2); if (P.x < C.SEA_X2) d *= 0.6; for (const f of TS.shores) d = Math.min(d, f(P.x, P.z)); return d; }; TS.shores = [];
function breaker(k, sea) { const p = rnd(-0.6, 0.6), v = k * (0.035 + 0.035 * sea), f = burst(v, 'lowpass', 300, 0.6, rnd(1.3, 2.0), rnd(2.0, 3.2), 0, p), t = a.currentTime; f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(1500 + 700 * sea, t + 1.7); f.frequency.exponentialRampToValueAtTime(420, t + 4.6); burst(v * 0.4, 'highpass', 4200, 0.5, 0.9, 2.2, 1.7, p); }

/* ── the café band: a slow turnaround on electric piano and upright bass, with a brushed cymbal ── */
const BAND = { g: null, lp: null, bar: 0, at: 0, spots: [] }; const CH = [[50, [65, 69, 72, 76]], [55, [65, 69, 71, 76]], [48, [64, 67, 71, 74]], [45, [64, 67, 72, 74]], [50, [65, 69, 72, 77]], [43, [65, 69, 71, 75]], [52, [62, 67, 71, 74]], [45, [61, 67, 70, 76]]], hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
function piano(m, t, v, d) { const o = a.createOscillator(), o2 = a.createOscillator(), md = a.createOscillator(), mg = a.createGain(), g = a.createGain(), f = hz(m); o.frequency.value = f; o2.frequency.value = f * 1.003; md.frequency.value = f * 2; mg.gain.setValueAtTime(f * 1.1 * v * 8, t); mg.gain.exponentialRampToValueAtTime(1, t + 0.5); md.connect(mg); mg.connect(o.frequency); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g); o2.connect(g); g.connect(BAND.lp); [o, o2, md].forEach((q) => { q.start(t); q.stop(t + d + 0.05); }); }
function bass(m, t, d) { const o = a.createOscillator(), g = a.createGain(); o.type = 'triangle'; o.frequency.value = hz(m); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(BAND.lp); o.start(t); o.stop(t + d + 0.05); }
function brush(t, v, d) { const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); s.buffer = NB; f.type = 'highpass'; f.frequency.value = 5200; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f).connect(g).connect(BAND.lp); s.start(t, Math.random() * 2); s.stop(t + d + 0.05); }
function band(near, inside) {
  if (!BAND.g) { BAND.g = a.createGain(); BAND.g.gain.value = 0; BAND.lp = a.createBiquadFilter(); BAND.lp.type = 'lowpass'; BAND.lp.connect(BAND.g).connect(out); }
  const t = a.currentTime; BAND.g.gain.setTargetAtTime(near * (inside ? 0.4 : 0.26), t, 0.5); BAND.lp.frequency.setTargetAtTime(inside ? 5200 : 700 + 900 * near, t, 0.4); if (near < 0.02) { BAND.at = 0; return; }
  if (!BAND.at || BAND.at < t) BAND.at = t + 0.1; const q = 60 / 84;
  while (BAND.at < t + 1.2) { const [b, c] = CH[BAND.bar % 8], T = BAND.at, sw = q * 0.64; bass(b, T, q * 1.7); bass(b + (BAND.bar % 2 ? 7 : 12) - (b > 49 ? 5 : 0), T + q * 2, q * 1.6); c.forEach((m, i) => piano(m, T + i * 0.012 + (BAND.bar % 3 === 1 ? sw : 0), 0.05, q * 3.2)); if (Math.random() < 0.8) for (let i = 0, n = 2 + (Math.random() * 3 | 0); i < n; i++) piano(c[Math.random() * 4 | 0] + 12, T + q * (1 + (Math.random() * 3 | 0)) + (Math.random() < 0.5 ? sw : 0), rnd(0.025, 0.05), q * 1.6); for (let k = 0; k < 4; k++) { brush(T + k * q, k % 2 ? 0.03 : 0.016, 0.2); if (k % 2) brush(T + k * q + sw, 0.011, 0.09); } BAND.bar++; BAND.at += q * 4; }
}

let slow = 0;
function step(dt, now) {
  if (!TS.on) { if (!(C.actx || window.__townActx)) return; begin(); if (!TS.on) return; }
  slow += dt; if (slow < 0.12) return; const d = slow; slow = 0; const L = live(), P = C.player, shop = C.KIT.inShop, home = window.TownPlus && TownPlus.Home && TownPlus.Home.inside, open = P.out && !shop && !home, W = window.TownWind, t = a.currentTime, s = L && W ? W.speed : 0, g = W ? W.gust : 1, hi = clamp((P.y || 0) / 60, 0, 1), sn = window.TownLook ? TownLook.snow || 0 : 0; void d;
  const set = (p, v, k) => p.setTargetAtTime(v, t, k || 0.35), wv = clamp(s * g / 9, 0, 2);
  set(TS.wind.g, L ? (open ? 0.018 + 0.075 * wv + 0.08 * hi : 0.012 * wv) : 0); set(TS.wind.f, 260 + 330 * wv + 180 * hi); set(TS.whistle.g, L && open ? 0.012 * smooth(0.9, 1.7, wv) : 0); set(TS.whistle.f, 620 + 420 * g);
  const surf = open ? TS.surface() : ''; set(TS.leaf.g, L && open && (surf === 'grass' || surf === 'stone') ? 0.011 * smooth(0.2, 1.3, wv) * (1 - 0.7 * sn) * (1 - hi) : 0);
  const sd = open ? TS.shoreD() : 999, near = clamp(1 - sd / 90, 0, 1), sea = W ? clamp(W.U.uSea.value / 2, 0.2, 1.1) : 0.4; set(TS.sea.g, L && open ? near * (0.05 + 0.07 * sea) : 0);
  if (L && near > 0.12 && now > nextWave) { nextWave = now + rnd(2600, 5600) / (0.7 + 0.5 * sea); breaker(near, sea); }
  let k = 0; const inn = !!shop && /cafe|coffee/.test(shop.id || ''); if (L) { if (inn) k = 1; else if (open) for (const q of BAND.spots) k = Math.max(k, (1 - smooth(5, 26, Math.hypot(P.x - q[0], P.z - q[1]))) * (!q[2] || q[2]() ? 1 : 0)); } if (BAND.g || k > 0.02) band(k, inn);
}
TS.addCafe = (x, z, isOpen) => BAND.spots.push([x, z, isOpen]);

TS.init = (api) => {
  C = api; (C.SHOPS || []).forEach((s) => { if (/cafe|coffee/.test(s.id) && s.doorX != null) BAND.spots.push([s.doorX, -67, () => !window.TownPlus || !TownPlus.Hours || TownPlus.Hours.open(s.id)]); });
  const old = C.SFX.step.bind(C.SFX); C.SFX.step = (o) => { if (!TS.on || !live()) return old(o); TS.step(TS.surface(), (C.player.speed || 0) > 4.6); };
  C.frameHooks.push(step); window.__snd = TS; TS._band = BAND;
};
})();
