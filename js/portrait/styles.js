/* Living Portrait: the art styles. A style decides which characters or shapes exist
   and which one goes in each cell. */
import { mk, clamp } from './base.js';

export const MONO = 'Menlo, "SF Mono", Consolas, "Roboto Mono", "DejaVu Sans Mono", "Liberation Mono", "Courier New", monospace';
const TYPE = '"Special Elite", "Courier New", Courier, monospace';
const WORLD = '"Noto Sans", "Nirmala UI", "Malgun Gothic", "Yu Gothic", "Apple SD Gothic Neo", "Hiragino Sans", system-ui, sans-serif';
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';

export const SCRIPTS = {
  telugu: { name: 'Telugu', set: 'అఆఇఈఉఊఋఎఏఐఒఓఔకఖగఘచఛజఝటఠడఢణతథదధనపఫబభమయరలవశషసహళఱ' },
  tamil: { name: 'Tamil', set: 'அஆஇஈஉஊஎஏஐஒஓஃகஙசஞடணதநபமயரலவழளறனஜஷஸஹ' },
  hindi: { name: 'Hindi', set: 'अआइईउऊऋएऐओऔकखगघचछजझटठडढणतथदधनपफबभमयरलवशषसह' },
  kannada: { name: 'Kannada', set: 'ಅಆಇಈಉಊಋಎಏಐಒಓಔಕಖಗಘಚಛಜಝಟಠಡಢಣತಥದಧನಪಫಬಭಮಯರಲವಶಷಸಹಳ' },
  malayalam: { name: 'Malayalam', set: 'അആഇഈഉഊഋഎഏഐഒഓകഖഗഘചഛജഝടഠഡഢണതഥദധനപഫബഭമയരലവശഷസഹളഴറ' },
  korean: { name: 'Korean', set: 'ㄱㄴㄷㅅㅇㅈㅎㅏㅓㅗㅜㅣ가나다라마바사아자차카타파하너를사랑해우리봄별빛꽃' },
  japanese: { name: 'Japanese', set: 'のくへしつてとりいこうえかきさすせそたちなにねはひふほまみむめもやゆよらるれろわをん愛夢星花' }
};
const EMOJIS = Array.from('❤🧡💛💚💙💜🖤🤍🤎💗🌸🌹🌺🌻🌼🌷🍀🌿🍃🍂🍁🌙⭐🌟✨☁🌊🔥🍓🍒🍎🍊🍋🍇🍑🥥🍫🍪🧁🍰🐻🐼🐰🦊🐥🦋🐚🌑🌕🌍💎🎀🎈🧸💌');
const LETTERS = ' .\'`,:;-~_"!|/\\()[]{}<>=+*?1ilIrjfxnuvczsaeo23567490XYZUJCLOQ&%#$@WMBNHKRDPGAEFSTV8dbqpkhmwtLTY^';

export const graphemes = (s) => {
  try { return Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s), (x) => x.segment); } catch (e) { return Array.from(s); }
};

/* ── shapes, all drawn inside a box centred on (x, y) ── */
const shape = {
  heart(c, x, y, s) {
    const r = s / 2; c.beginPath(); c.moveTo(x, y + r * 0.9);
    c.bezierCurveTo(x - r * 1.45, y - r * 0.08, x - r * 0.82, y - r * 1.22, x, y - r * 0.42);
    c.bezierCurveTo(x + r * 0.82, y - r * 1.22, x + r * 1.45, y - r * 0.08, x, y + r * 0.9); c.fill();
  },
  flower(c, x, y, s) {
    const r = s * 0.23; c.beginPath();
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832 - 1.5708, px = x + Math.cos(a) * r * 1.18, py = y + Math.sin(a) * r * 1.18; c.moveTo(px + r, py); c.arc(px, py, r, 0, 6.2832); }
    c.fill(); c.save(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(x, y, r * 0.55, 0, 6.2832); c.fill(); c.restore();
  },
  star(c, x, y, s) {
    c.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.2832 - 1.5708, r = s * (i % 2 ? 0.22 : 0.54); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); c.fill();
  },
  dot(c, x, y, s) { c.beginPath(); c.arc(x, y, s / 2, 0, 6.2832); c.fill(); },
  tile(c, x, y, w, h) {
    const g = w * 0.07, r = w * 0.16; const a = x - w / 2 + g, b = y - h / 2 + g, W = w - g * 2, H = h - g * 2;
    c.beginPath(); c.moveTo(a + r, b); c.arcTo(a + W, b, a + W, b + H, r); c.arcTo(a + W, b + H, a, b + H, r); c.arcTo(a, b + H, a, b, r); c.arcTo(a, b, a + W, b, r); c.closePath(); c.fill();
  },
  petal(c, x, y, s) { c.beginPath(); c.moveTo(x, y - s * 0.5); c.bezierCurveTo(x + s * 0.5, y - s * 0.3, x + s * 0.34, y + s * 0.4, x, y + s * 0.5); c.bezierCurveTo(x - s * 0.34, y + s * 0.4, x - s * 0.5, y - s * 0.3, x, y - s * 0.5); c.fill(); },
  flake(c, x, y, s) {
    c.save(); c.strokeStyle = c.fillStyle; c.lineWidth = Math.max(1, s * 0.09); c.lineCap = 'round'; c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * 6.2832, ux = Math.cos(a), uy = Math.sin(a), q = s * 0.3;
      c.moveTo(x, y); c.lineTo(x + ux * s * 0.48, y + uy * s * 0.48);
      for (const t of [-0.7, 0.7]) { c.moveTo(x + ux * q, y + uy * q); c.lineTo(x + ux * q + Math.cos(a + t) * s * 0.15, y + uy * q + Math.sin(a + t) * s * 0.15); }
    }
    c.stroke(); c.restore();
  }
};

function letter(ch, font, fill, weight) {
  return {
    ch, paint(c, x, y, w, h) {
      let fs = Math.max(4, w * fill); c.font = (weight || 600) + ' ' + fs + 'px ' + font; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      const m = c.measureText(ch), limit = w * 1.3; if (m.width > limit) { fs *= limit / m.width; c.font = (weight || 600) + ' ' + fs + 'px ' + font; }
      c.fillText(ch, x, y + fs * 0.355);
    }
  };
}
const drawn = (ch, fn) => ({ ch, paint: fn });
const blank = { ch: ' ', paint() {} };
const braille = (bits) => ({
  ch: String.fromCharCode(0x2800 + bits), paint(c, x, y, w, h) {
    const map = [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [0, 3], [1, 3]], r = Math.min(w / 4, h / 8) * 0.84;
    c.beginPath();
    for (let b = 0; b < 8; b++) if (bits >> b & 1) { const px = x - w / 4 + map[b][0] * w / 2, py = y - h * 0.375 + map[b][1] * h / 4; c.moveTo(px + r, py); c.arc(px, py, r, 0, 6.2832); }
    c.fill();
  }
});

/* extra drawings that the living effects use; always added at the end of a set */
export const EXTRA = ['flake', 'petal', 'dot', 'block', 'heart', 'star'];
const extras = () => [
  drawn('*', (c, x, y, w) => shape.flake(c, x, y, w)), drawn('*', (c, x, y, w) => shape.petal(c, x, y, w)), drawn('.', (c, x, y, w) => shape.dot(c, x, y, w * 0.7)),
  drawn('█', (c, x, y, w, h) => c.fillRect(x - w / 2, y - h / 2, w, h)), drawn('♥', (c, x, y, w) => shape.heart(c, x, y, w)), drawn('★', (c, x, y, w) => shape.star(c, x, y, w))
];

/* ── style list ── */
export const STYLES = {
  letters: { name: 'Letters', aspect: 1.3 },
  classic: { name: 'Classic', aspect: 1.3 },
  binary: { name: 'Binary', aspect: 1.3 },
  words: { name: 'My words', aspect: 1.3, wash: 1.6 },
  letter: { name: 'Love letter', aspect: 1.45, wash: 2.2 },
  hearts: { name: 'Hearts', aspect: 1, scale: 0.85 },
  flowers: { name: 'Flowers', aspect: 1, scale: 0.85 },
  stars: { name: 'Stars', aspect: 1, scale: 0.85 },
  emoji: { name: 'Emoji', aspect: 1, scale: 0.75 },
  script: { name: 'Languages', aspect: 1.15, wash: 1.9 },
  custom: { name: 'My characters', aspect: 1.2, wash: 1.7 },
  dots: { name: 'Fine dots', aspect: 2, sy: 4 },
  sketch: { name: 'Line sketch', aspect: 1.3, sketch: true },
  pixel: { name: 'Pixel', aspect: 1, scale: 0.5 },
  mosaic: { name: 'Mosaic', aspect: 1, scale: 0.55 },
  halftone: { name: 'Newspaper', aspect: 0.866 },
  typewriter: { name: 'Typewriter', aspect: 1.35, wash: 1.9 }
};

function measure(set, aspect) {
  const W = 20, H = Math.round(W * aspect), c = mk(W * 2, H * 2), x = c.getContext('2d', { willReadFrequently: true });
  const vec = new Float32Array(set.length * 6), cov = new Float32Array(set.length), tint = new Float32Array(set.length * 3);
  let top = 0;
  set.forEach((g, gi) => {
    x.clearRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; g.paint(x, W, H, W, H);
    const d = x.getImageData(W / 2, H / 2, W, H).data; let s = 0, r = 0, gg = 0, b = 0;
    for (let y = 0; y < H; y++) for (let q = 0; q < W; q++) {
      const j = (y * W + q) * 4, a = d[j + 3] / 255; if (!a) continue;
      s += a; r += d[j] * a; gg += d[j + 1] * a; b += d[j + 2] * a;
      vec[gi * 6 + Math.min(2, (y * 3 / H) | 0) * 2 + (q * 2 / W | 0)] += a / (W * H / 6);
    }
    cov[gi] = s / (W * H); if (s) { tint[gi * 3] = r / s; tint[gi * 3 + 1] = gg / s; tint[gi * 3 + 2] = b / s; }
    top = Math.max(top, cov[gi]);
  });
  return { vec, cov, tint, top };
}
const cache = new Map();

/* a set is the characters of one style, measured once and remembered */
export function glyphSet(o) {
  const st = STYLES[o.charset] || STYLES.letters;
  const pair = o.duo === 'two', kind = pair ? 'words' : o.charset;
  const text = kind === 'words' ? (pair ? (o.nameA || 'You') + '\u0001' + (o.nameB || 'Me') : o.words) : kind === 'letter' ? o.letter : kind === 'custom' ? o.custom : kind === 'script' ? o.script : '';
  const key = kind + '|' + (pair ? 1 : 0) + '|' + text;
  if (cache.has(key)) return cache.get(key);
  let list = [], mode = 'ramp', aspect = pair ? 1.3 : st.aspect, seq = null, seqB = null;
  const uniq = (a) => Array.from(new Set(a));
  if (kind === 'letters' || kind === 'sketch') { mode = 'shape'; list = Array.from(kind === 'sketch' ? ' .\'`,:-~_|/\\()<>LJ7vVTY1rl^"=+{}[]' : LETTERS).map((c) => c === ' ' ? blank : letter(c, MONO, 1.66)); }
  else if (kind === 'classic') list = Array.from(' .:-=+*#%@').map((c) => c === ' ' ? blank : letter(c, MONO, 1.66, 700));
  else if (kind === 'binary') { mode = 'bits'; list = ['0', '1'].map((c) => letter(c, MONO, 1.66, 700)); }
  else if (kind === 'typewriter') list = Array.from(' .,:;-iclrvoxnszeyajutwmXKHNBMW#').map((c) => c === ' ' ? blank : letter(c, TYPE, 1.72, 400));
  else if (kind === 'words' || kind === 'letter') {
    mode = 'seq';
    const split = (t) => { const g = graphemes(kind === 'words' ? t.replace(/\s+/g, '') : t.trim().replace(/\s+/g, ' ')); return g.length ? g : ['♥']; };
    const parts = text.split('\u0001'); seq = split(parts[0]); if (pair) seqB = split(parts[1]);
    const all = uniq(seq.concat(seqB || [])).slice(0, 420);
    list = all.map((c) => c === ' ' ? blank : letter(c, /^[\u0020-\u024f]$/.test(c) ? MONO : /\p{Emoji_Presentation}|\ufe0f/u.test(c) ? EMOJI : WORLD, kind === 'letter' ? 1.6 : 1.66, 700));
    const at = new Map(all.map((c, i) => [c, i])); seq = seq.map((c) => at.has(c) ? at.get(c) : 0); if (seqB) seqB = seqB.map((c) => at.has(c) ? at.get(c) : 0);
  }
  else if (kind === 'script') { mode = 'mix'; const s = SCRIPTS[text] || SCRIPTS.telugu; list = Array.from(s.set).map((c) => letter(c, WORLD, 1.12, 600)); }
  else if (kind === 'custom') { mode = 'mix'; const g = uniq(graphemes(text.replace(/\s+/g, ''))).slice(0, 80); list = (g.length ? g : ['♥']).map((c) => letter(c, /^[\u0020-\u024f]$/.test(c) ? MONO : /\p{Emoji_Presentation}|\ufe0f/u.test(c) ? EMOJI : WORLD, /^[\u0020-\u024f]$/.test(c) ? 1.5 : 1.1, 600)); }
  else if (kind === 'emoji') { mode = 'emoji'; list = EMOJIS.map((c) => letter(c, EMOJI, 0.98, 400)); }
  else if (kind === 'hearts') { mode = 'size'; list = [drawn('♥', (c, x, y, w) => shape.heart(c, x, y, w * 1.12))]; }
  else if (kind === 'flowers') { mode = 'size'; list = [drawn('✿', (c, x, y, w) => shape.flower(c, x, y, w * 1.16))]; }
  else if (kind === 'stars') { mode = 'size'; list = [drawn('★', (c, x, y, w) => shape.star(c, x, y, w * 1.2))]; }
  else if (kind === 'halftone') { mode = 'size'; list = [drawn('●', (c, x, y, w) => shape.dot(c, x, y, w * 1.22))]; }
  else if (kind === 'pixel') { mode = 'solid'; list = [drawn('█', (c, x, y, w, h) => c.fillRect(x - w / 2, y - h / 2, w, h))]; }
  else if (kind === 'mosaic') { mode = 'solid'; list = [drawn('■', (c, x, y, w, h) => shape.tile(c, x, y, w, h))]; }
  else if (kind === 'dots') { mode = 'dots'; list = []; for (let i = 0; i < 256; i++) list.push(braille(i)); }

  let info = measure(list, aspect);
  if (mode === 'ramp') {
    const order = list.map((g, i) => i).sort((a, b) => info.cov[a] - info.cov[b]);
    list = order.map((i) => list[i]); info = measure(list, aspect);
  }
  const set = { key, kind, mode, aspect, sy: pair ? 3 : st.sy || 3, sketch: !pair && !!st.sketch, wash: pair ? 1.6 : st.wash || 1, scale: pair ? 1 : st.scale || 1, seq, seqB, count: list.length, glyphs: list.concat(extras()), ...info, table: null, colours: null };
  EXTRA.forEach((k, i) => { set[k] = list.length + i; });
  if (kind === 'letters') set.calm = Array.from('.:-+=*cxszoaevun3265e890XZSGR&%#$B8@').map((c) => list.findIndex((g) => g.ch === c)).filter((k, j, all) => k > 0 && all.indexOf(k) === j).sort((a, b) => info.cov[a] - info.cov[b]);
  if (mode === 'shape') set.table = new Int16Array(7 ** 6).fill(-1);
  if (mode === 'emoji') set.colours = new Map();
  if (cache.size > 24) cache.delete(cache.keys().next().value);
  cache.set(key, set);
  return set;
}

/* evenly inked letters for flat areas, with small variations so no pattern forms */
function calmLetter(set, tone, i) {
  const L = set.calm, want = tone * set.top * 0.92; let k = 0; while (k < L.length - 1 && set.cov[L[k]] < want) k++;
  return L[clamp(k + ((i * 2654435761 >>> 0) % 3) - 1, 0, L.length - 1)];
}
/* which letter has its ink in the same places as this cell? */
function matchShape(set, v, o, i) {
  let top = 0, low = 255, sum = 0; for (let k = 0; k < 6; k++) { const b = v[o + k]; if (b > top) top = b; if (b < low) low = b; sum += b; }
  if (!top) return 0;
  if (set.calm && top - low < 34 + sum * 0.035) return calmLetter(set, sum / 1530, i);   // flat skin or cloth: rounded letters, never stripes
  let code = 0; const q = [0, 0, 0, 0, 0, 0];
  for (let k = 0; k < 6; k++) { const a = v[o + k] / 255, c = Math.pow(v[o + k] / top, 1.5) * top / 255; q[k] = Math.round((a * 0.35 + c * 0.65) * 6); code = code * 7 + q[k]; }
  let g = set.table[code]; if (g >= 0) return g;
  let bd = 1e9; g = 0; const scale = 0.62;
  for (let i = 0; i < set.count; i++) {
    let d = 0; for (let k = 0; k < 6; k++) { const e = q[k] / 6 * scale - set.vec[i * 6 + k]; d += e * e; }
    if (d < bd) { bd = d; g = i; }
  }
  set.table[code] = g; return g;
}
function matchEmoji(set, r, g, b) {
  const code = (r >> 4) << 8 | (g >> 4) << 4 | b >> 4; let hit = set.colours.get(code); if (hit !== undefined) return hit;
  let bd = 1e9; for (let i = 0; i < set.count; i++) {
    if (!set.cov[i]) continue;
    const dr = r - set.tint[i * 3], dg = g - set.tint[i * 3 + 1], db = b - set.tint[i * 3 + 2], d = dr * dr * 0.3 + dg * dg * 0.55 + db * db * 0.15 + (1 - Math.min(1, set.cov[i] / 0.6)) * 900;
    if (d < bd) { bd = d; hit = i; }
  }
  set.colours.set(code, hit || 0); return hit || 0;
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const BIT = [0, 3, 1, 4, 2, 5, 6, 7];
export const FLOOR = 0.055;

/* fills g (character), a (strength), z (size) and t (tone) for every cell */
export function assign(set, f, out, live) {
  const n = f.cols * f.rows, q = f.sx * f.sy, { g, a, z, t } = out, v = f.v, tops = Math.max(0.05, set.top);
  const curve = f.paper ? (x) => Math.pow(x, 1.25) : (x) => Math.pow(x, 1.7);   // small characters need more contrast than the photo has
  for (let i = 0; i < n; i++) { let s = 0; for (let k = i * q, e = k + q; k < e; k++) s += v[k]; t[i] = s / q / 255; z[i] = 1; }
  if (set.mode === 'shape') {
    for (let i = 0; i < n; i++) {
      const k = matchShape(set, v, i * q, i); g[i] = k;
      if (t[i] < (set.sketch ? 0.03 : FLOOR) || (set.sketch && !set.cov[k])) { a[i] = 0; continue; }
      if (!set.cov[k]) { a[i] = t[i]; continue; }
      a[i] = set.sketch ? clamp(0.35 + t[i] * 2, 0, 1) : clamp((0.04 + t[i] * 1.06) / Math.max(0.3, set.cov[k] / tops), 0.12, 1);
    }
  } else if (set.mode === 'ramp') {
    for (let i = 0; i < n; i++) {
      if (t[i] < FLOOR) { a[i] = 0; g[i] = 0; continue; }
      const want = t[i] * tops; let lo = 0, hi = set.count - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (set.cov[m] < want) lo = m + 1; else hi = m; }
      if (lo > 0 && want - set.cov[lo - 1] < set.cov[lo] - want) lo--;
      g[i] = lo; a[i] = set.cov[lo] ? clamp((0.05 + curve(t[i])) / (set.cov[lo] / tops), 0.12, 1) : 0;
    }
  } else if (set.mode === 'mix') {                                 // any character anywhere; the light alone draws the picture
    for (let i = 0; i < n; i++) { const k = g[i] = (i * 2654435761 >>> 9) % set.count; a[i] = t[i] < FLOOR || !set.cov[k] ? 0 : clamp((0.05 + curve(t[i])) / Math.pow(Math.max(0.3, set.cov[k] / tops), 0.6), 0, 1); }
  } else if (set.mode === 'bits') {
    for (let i = 0; i < n; i++) { g[i] = (i * 2654435761 >>> 0) % 7 < 3 ? 1 : 0; a[i] = t[i] < FLOOR ? 0 : clamp(0.06 + Math.pow(t[i], 1.25), 0, 1); }
  } else if (set.mode === 'seq') {
    const L = set.seq, B = set.seqB, half = f.cols >> 1; let p = 0, pb = 0;
    for (let i = 0; i < n; i++) {
      const on = f.hasMask ? f.mask[i] > 0.4 : t[i] >= FLOOR;
      if (!on) { a[i] = 0; g[i] = 0; continue; }
      if (B && i % f.cols >= half) g[i] = B[pb++ % B.length]; else g[i] = L[p++ % L.length];
      a[i] = clamp(0.07 + curve(t[i]), 0, 1);
    }
  } else if (set.mode === 'size') {
    const k = set.kind === 'halftone' ? 1 : 0.92;
    for (let i = 0; i < n; i++) { g[i] = 0; const s = Math.sqrt(t[i]); if (t[i] < FLOOR * 0.6) { a[i] = 0; continue; } z[i] = set.kind === 'halftone' ? Math.max(0.14, f.paper ? s : Math.pow(t[i], 0.85)) : 0.16 + s * k; a[i] = set.kind === 'halftone' ? 1 : clamp(0.35 + t[i], 0, 1); }
  } else if (set.mode === 'solid') {
    for (let i = 0; i < n; i++) { g[i] = 0; a[i] = t[i] < FLOOR ? 0 : clamp(t[i] * 1.04, 0, 1); }
  } else if (set.mode === 'emoji') {
    for (let i = 0; i < n; i++) {
      if (t[i] < FLOOR) { a[i] = 0; g[i] = 0; continue; }
      const l = 0.25 + 0.75 * t[i], e = ((i * 2654435761 >>> 8) % 25) - 12, c = (x) => clamp(x * l + e, 0, 255); g[i] = matchEmoji(set, c(f.rgb[i * 3]), c(f.rgb[i * 3 + 1]), c(f.rgb[i * 3 + 2])); a[i] = clamp(0.3 + 0.75 * t[i], 0, 1);
    }
  } else if (set.mode === 'dots') {
    const W = f.cols * 2, H = f.rows * 4;
    if (live) {
      for (let i = 0; i < n; i++) { let b = 0; for (let k = 0; k < 8; k++) { const x = (i % f.cols) * 2 + (k & 1), y = ((i / f.cols) | 0) * 4 + (k >> 1); if (v[i * 8 + k] > (BAYER[(y & 3) * 4 + (x & 3)] + 0.7) * 15.5) b |= 1 << BIT[k]; } g[i] = b; a[i] = b ? 1 : 0; }
    } else {
      const e = new Float32Array(W * H); g.fill(0);
      for (let i = 0; i < n; i++) { const c = i % f.cols, r = (i / f.cols) | 0; for (let k = 0; k < 8; k++) e[(r * 4 + (k >> 1)) * W + c * 2 + (k & 1)] = v[i * 8 + k]; }
      for (let y = 0; y < H; y++) {
        const back = y & 1, s = back ? -1 : 1;
        for (let m = 0; m < W; m++) {
          const x = back ? W - 1 - m : m, o = y * W + x, on = e[o] > 127, er = e[o] - (on ? 255 : 0);
          if (on) g[(y >> 2) * f.cols + (x >> 1)] |= 1 << BIT[(y & 3) * 2 + (x & 1)];
          if (e[o] < 6) continue;
          const nx = x + s, px = x - s; if (nx >= 0 && nx < W) e[o + s] += er * 0.4375;
          if (y + 1 < H) { if (px >= 0 && px < W) e[o + W - s] += er * 0.1875; e[o + W] += er * 0.3125; if (nx >= 0 && nx < W) e[o + W + s] += er * 0.0625; }
        }
      }
      for (let i = 0; i < n; i++) a[i] = g[i] ? 1 : 0;
    }
  }
}

/* one picture holding every character of a set, at the size it will be shown */
export const PAD = 0.32;
export function makeAtlas(set, cw, ch, maxSide) {
  const n = set.glyphs.length; let w = Math.max(3, cw), h = Math.max(3, ch), tw, th, per, rows;
  for (;;) {
    tw = Math.ceil(w * (1 + PAD * 2)) + 2; th = Math.ceil(h * (1 + PAD * 2)) + 2;
    per = Math.max(1, Math.min(n, Math.floor(maxSide / tw))); rows = Math.ceil(n / per);
    if (rows * th <= maxSide && per * tw * rows * th < 12e6) break;
    w *= 0.85; h *= 0.85;
  }
  const c = mk(per * tw, rows * th), x = c.getContext('2d'); x.fillStyle = '#fff';
  set.glyphs.forEach((g, i) => {
    const px = (i % per) * tw, py = ((i / per) | 0) * th;
    x.save(); x.beginPath(); x.rect(px, py, tw, th); x.clip(); g.paint(x, px + tw / 2, py + th / 2, w, h); x.restore();
  });
  return { canvas: c, tw, th, per, rows, w, h };
}
