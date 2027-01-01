/* Living Portrait: settings, ready-made looks and special days. */
import { clamp } from './base.js';
import { STYLES, SCRIPTS } from './styles.js';
import { MOTIONS, TOUCHES } from './effects.js';

export const coarse = !!(window.matchMedia && matchMedia('(pointer: coarse)').matches);
export const calm = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const LETTER = 'My love, if I could draw you with every word I know, it would still not be enough. So I am using the ones that matter most. Thank you for your laugh, your patience and your hand in mine. You are my favourite place to be. I love you today, and I will love you tomorrow, and on every ordinary day after that.';

export const DEFAULTS = {
  cols: coarse ? 104 : 136, contrast: 1, brightness: 0, detail: 1, cutout: true, invert: false,
  charset: 'letters', words: 'I love you', letter: LETTER, custom: '♥ ∞ ✿', script: 'telugu',
  touch: 'repel', reach: 0.14, strength: 1, bounce: 0.5, auto: !calm, secret: 'I love you',
  motion: 'none', speed: 1, amount: 1, confetti: false, source: 'song',
  colorful: false, richness: 1.25, ink: '#f4f1ee', ink2: '#ff9ec0', gradient: false, bg: '#0b0a0c', paper: false, inkP: '#1d1a1a', bgP: '#f1ece4', wash: 0.3, glow: 0, scan: 0,
  duo: 'none', partner: null, nameA: '', nameB: '', every: 4, look: 'soft'
};
const RANGE = { cols: [60, 240], contrast: [0.5, 1.8], brightness: [-0.3, 0.3], detail: [0, 2], reach: [0.06, 0.32], strength: [0.3, 2], bounce: [0, 1], speed: [0.3, 2.5], amount: [0.3, 1.8], richness: [0.4, 2], wash: [0, 0.7], glow: [0, 2], scan: [0, 1], every: [2, 12] };
const LEN = { words: 200, letter: 4000, custom: 200, secret: 60, nameA: 24, nameB: 24, look: 24, partner: 60 };
export const DUOS = { none: 'Just one', morph: 'Morph', two: 'Two of us', thennow: 'Then & now', slideshow: 'Slideshow' };

/* anything read back from storage is checked before it is used */
export function clean(s) {
  const o = { ...DEFAULTS }; if (!s || typeof s !== 'object') return o;
  for (const k in RANGE) if (typeof s[k] === 'number' && isFinite(s[k])) o[k] = clamp(s[k], RANGE[k][0], RANGE[k][1]);
  for (const k in LEN) if (typeof s[k] === 'string') o[k] = s[k].slice(0, LEN[k]);
  for (const k in DEFAULTS) if (typeof DEFAULTS[k] === 'boolean' && typeof s[k] === 'boolean') o[k] = s[k];
  for (const k of ['ink', 'ink2', 'bg', 'inkP', 'bgP']) if (/^#[0-9a-f]{6}$/i.test(s[k])) o[k] = s[k];
  if (STYLES[s.charset]) o.charset = s.charset; if (SCRIPTS[s.script]) o.script = s.script; if (MOTIONS[s.motion]) o.motion = s.motion; if (TOUCHES[s.touch]) o.touch = s.touch; if (DUOS[s.duo]) o.duo = s.duo; if (['song', 'clip', 'mic'].includes(s.source)) o.source = s.source;
  for (const k of ['words', 'letter', 'custom', 'secret']) if (!o[k].trim()) o[k] = DEFAULTS[k];
  return o;
}
/* the settings people already had on this page before the upgrade */
export function fromOld(s) {
  if (!s || typeof s !== 'object') return { ...DEFAULTS }; const bg = { black: '#0b0a0c', midnight: '#0a1224', wine: '#1c0a14', forest: '#0a1711' }[s.bg];
  return clean({ ...s, contrast: typeof s.contrast === 'number' ? s.contrast / 1.6 : undefined, cols: s.cols === 125 || s.cols === 130 ? undefined : s.cols, touch: s.mode, ink: s.color, bg });
}
/* what is really drawn: paper mode has its own ink and background */
export const resolved = (l) => ({ ...l, ink: l.paper ? l.inkP : l.ink, bgHex: l.paper ? l.bgP : l.bg });

const VISUAL = ['charset', 'colorful', 'ink', 'ink2', 'gradient', 'bg', 'paper', 'inkP', 'bgP', 'wash', 'glow', 'scan', 'contrast', 'brightness', 'detail', 'invert', 'confetti'];
export const LOOKS = {
  soft: { name: 'Soft white' }, colour: { name: 'True colour', colorful: true, wash: 0.42 }, paper: { name: 'Ink on paper', paper: true, wash: 0.14 },
  rose: { name: 'Rose', ink: '#ffc2d6', ink2: '#ff6f9f', gradient: true, bg: '#160810', wash: 0.3 },
  gold: { name: 'Gold', ink: '#ffe0a0', ink2: '#d98a2b', gradient: true, bg: '#120c06', wash: 0.3 },
  hearts: { name: 'Hearts', charset: 'hearts', ink: '#ff86ab', bg: '#14070d' },
  letter: { name: 'Love letter', charset: 'letter', paper: true, inkP: '#3b1822', bgP: '#f6ebe2', wash: 0.1 },
  neon: { name: 'Neon', charset: 'sketch', ink: '#ff5fa8', ink2: '#5fd4ff', gradient: true, bg: '#07060d', glow: 1.3, detail: 1.3 },
  terminal: { name: 'Old terminal', charset: 'classic', ink: '#7dff9a', bg: '#041008', glow: 0.6, scan: 0.75, wash: 0.12 },
  matrix: { name: 'Matrix', charset: 'script', script: 'japanese', ink: '#58f07d', bg: '#020a04', glow: 0.5, wash: 0.16, motion: 'rain' },
  news: { name: 'Newspaper', charset: 'halftone', paper: true, inkP: '#231f1c', bgP: '#e9e2d3', contrast: 1.1 },
  typed: { name: 'Typewriter', charset: 'typewriter', paper: true, inkP: '#2c2a33', bgP: '#f3eedf', wash: 0.05 },
  sketch: { name: 'Pencil lines', charset: 'sketch', paper: true, inkP: '#3a3a40', bgP: '#f4f2ee', detail: 1.2 },
  dots: { name: 'Fine dots', charset: 'dots', ink: '#f4f1ee' }, pixel: { name: 'Pixel', charset: 'pixel', colorful: true }, mosaic: { name: 'Mosaic', charset: 'mosaic', colorful: true, bg: '#15120f' }, emoji: { name: 'Emoji', charset: 'emoji' }
};
export const DAYS = {
  anniversary: { name: 'Anniversary', from: '02-20', to: '02-25', charset: 'hearts', ink: '#ffb3c8', ink2: '#ff5c86', gradient: true, bg: '#1a0710', motion: 'petals' },
  birthday: { name: 'Birthday', charset: 'stars', colorful: true, bg: '#120d1c', motion: 'petals', confetti: true },
  valentine: { name: 'Valentine', from: '02-10', to: '02-15', charset: 'hearts', ink: '#ff4f78', bg: '#170509', motion: 'heartbeat' },
  sankranti: { name: 'Sankranti', from: '01-12', to: '01-17', charset: 'flowers', ink: '#ffc24a', ink2: '#ff6a3d', gradient: true, bg: '#160b05', motion: 'petals' },
  holi: { name: 'Holi', from: '03-01', to: '03-25', charset: 'letters', colorful: true, wash: 0.5, bg: '#0f0b14', motion: 'petals', confetti: true },
  diwali: { name: 'Diwali', from: '10-18', to: '11-12', charset: 'stars', ink: '#ffd36b', ink2: '#ff8a2b', gradient: true, bg: '#120804', glow: 0.7, motion: 'fire' },
  christmas: { name: 'Christmas', from: '12-15', to: '12-30', charset: 'letters', ink: '#ffe9e2', ink2: '#ff6b61', gradient: true, bg: '#07150f', wash: 0.3, motion: 'snow' },
  newyear: { name: 'New Year', from: '12-31', to: '01-04', charset: 'stars', ink: '#ffe6a8', ink2: '#9fc6ff', gradient: true, bg: '#080a18', glow: 0.6, motion: 'explode' }
};
/* what was set by hand: everything that isn't a colour and differs from the look it started from */
const HAND = ['charset', 'wash', 'glow', 'scan', 'contrast', 'brightness', 'detail', 'invert', 'confetti'];
export function byHand(now) {
  const L = LOOKS[now.look] || DAYS[now.look] || {}, own = HAND.filter((k) => now[k] !== (k in L ? L[k] : DEFAULTS[k]));
  if (!own.includes('charset') && (['words', 'letter', 'custom'].includes(now.charset) ? now[now.charset] !== DEFAULTS[now.charset] : now.charset === 'script' && now.script !== (L.script || DEFAULTS.script))) own.push('charset');   // words of your own count too
  if (now.motion !== 'none' && now.motion !== L.motion) own.push('motion'); return own;
}
/* a look changes the colours; your own style, text, light and motion stay, unless fresh is asked for */
export function lookPatch(id, now, fresh) {
  const L = LOOKS[id] || DAYS[id], p = { look: id }, own = fresh ? [] : byHand(now); VISUAL.forEach((k) => { if (!own.includes(k)) p[k] = k in L ? L[k] : DEFAULTS[k]; }); if (L.script && !own.includes('charset')) p.script = L.script;
  const old = LOOKS[now.look] || DAYS[now.look]; if (!own.includes('motion')) { if (L.motion) p.motion = L.motion; else if (fresh || (old && old.motion === now.motion)) p.motion = 'none'; } return p;
}
export function daysInOrder() {
  const d = new Date(), md = String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), on = (x) => x.from && (x.from <= x.to ? md >= x.from && md <= x.to : md >= x.from || md <= x.to);
  return Object.keys(DAYS).sort((a, b) => (on(DAYS[b]) ? 1 : 0) - (on(DAYS[a]) ? 1 : 0));
}
export const INKS = [['White', '#f4f1ee'], ['Warm', '#ffd9a0'], ['Rose', '#ff9ec0'], ['Mint', '#9cf0c6'], ['Ice', '#a5d2ff'], ['Coral', '#ff8066'], ['Violet', '#c9a6ff']];
export const INKS_P = [['Black', '#1d1a1a'], ['Navy', '#1c2a4d'], ['Wine', '#6b1732'], ['Forest', '#1d4a33'], ['Sepia', '#5a3a22']];
export const BGS = [['Black', '#0b0a0c'], ['Midnight', '#0a1224'], ['Wine', '#1c0a14'], ['Forest', '#0a1711'], ['Plum', '#180d24'], ['Cocoa', '#170f0a']];
export const BGS_P = [['Paper', '#f1ece4'], ['White', '#ffffff'], ['Blush', '#f8e3e6'], ['Sky', '#e2ecf4'], ['Butter', '#f7ecc8']];
