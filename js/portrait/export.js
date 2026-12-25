/* Living Portrait: saving. Pictures, videos, GIFs, wallpapers, posters, cards, text and a small web page. */
import { mk } from './vision.js';
import { makeRenderer, rgbOf } from './render.js';

const phone = window.matchMedia && matchMedia('(pointer: coarse)').matches;
const AREA = phone ? 9.5e6 : 16.5e6;

/* the portrait at rest, without whatever the cursor or the motion is doing right now */
export function stillScene(f, look) {
  const n = f.n, pos = new Float32Array(n * 4), col = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const j = i * 4, k = i * 3, p = look.touch === 'paint' ? f.paint[i] : 0; pos[j] = f.hx[i]; pos[j + 1] = f.hy[i]; pos[j + 2] = f.ga.z[i];
    for (let q = 0; q < 3; q++) col[j + q] = f.base[k + q] + (f.frame.rgb[k + q] - f.base[k + q]) * p; col[j + 3] = f.ga.a[i] * 255;
  }
  return { ...f.scene(look), n, pos, col, gly: Uint16Array.from(f.ga.g), shade: Uint8Array.from(f.rest) };
}

export const FORMATS = {
  picture: { name: 'Picture', note: 'Same shape as your photo' },
  square: { name: 'Square', w: 1, h: 1 }, post: { name: 'Post 4:5', w: 4, h: 5 }, story: { name: 'Story 9:16', w: 9, h: 16 },
  wallpaper: { name: 'Phone wallpaper', w: 9, h: 19.5 }, poster: { name: 'A4 poster', w: 2480, h: 3508, text: true }, card: { name: 'Greeting card', w: 5, h: 7, text: true }
};
/* the part of the drawing that holds the person */
function person(f) {
  const all = { x: 0, y: 0, w: f.W, h: f.H }; if (f.whole || !f.frame || !f.frame.hasMask) return all;
  const c = f.cols, r = f.rows, m = f.frame.mask, X = new Float32Array(c), Y = new Float32Array(r); let sum = 0; for (let i = 0; i < c * r; i++) if (m[i] > 0.4) { X[i % c]++; Y[(i / c) | 0]++; sum++; }
  if (sum < c * r * 0.03) return all; const ends = (A, need) => { let a = 0, b = A.length - 1; while (a < b && A[a] < need) a++; while (b > a && A[b] < need) b--; return [a, b + 1]; }, [x0, x1] = ends(X, 2), [y0, y1] = ends(Y, 2);
  return { x: x0, y: y0 * f.aspect, w: Math.max(4, x1 - x0), h: Math.max(4, (y1 - y0) * f.aspect), ground: y1 >= r - 1 };
}
export function layout(f, format, long) {
  const F = FORMATS[format] || FORMATS.picture, a = F.w ? F.w / F.h : (f.W * 1.1) / (f.H + f.W * 0.1); let w = a >= 1 ? long : long * a, h = a >= 1 ? long / a : long;
  const k = Math.min(1, Math.sqrt(AREA / (w * h))); w = Math.round(w * k / 2) * 2; h = Math.round(h * k / 2) * 2;
  const pad = format === 'picture' ? w / 1.1 * 0.05 : w * (format === 'wallpaper' || format === 'story' ? 0.03 : 0.07), foot = F.text ? h * 0.17 : 0, b = format === 'picture' ? { x: 0, y: 0, w: f.W, h: f.H } : person(f), unit = Math.min((w - pad * 2) / b.w, (h - pad * 2 - foot) / b.h);
  /* someone cut off by the bottom of the photo stands on the bottom of the picture, not in mid-air */
  const cut = b.ground && !F.text, y = cut ? h - b.h * unit : (h - foot - b.h * unit) / 2 + (F.text ? pad * 0.25 : 0);
  return { w, h, foot, view: { unit, x: (w - b.w * unit) / 2 - b.x * unit, y: y - b.y * unit } };
}
function words(x, L, look, title, line) {
  if (!L.foot) return; const c = L.w / 2, room = L.w * 0.84; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = look.paper ? '#2a2020' : '#f4eee8';
  const put = (t, y, size, font) => { let s = size; x.font = font.replace('$', s); while (s > 12 && x.measureText(t).width > room) { s *= 0.94; x.font = font.replace('$', s); } x.fillText(t, c, y); };
  if (title) put(title, L.h - L.foot * 0.66, L.w * 0.085, '600 $px Caveat, cursive'); if (line) { x.globalAlpha = 0.72; put(line, L.h - L.foot * 0.3, L.w * 0.028, '600 $px Quicksand, sans-serif'); x.globalAlpha = 1; }
}

export async function saveStill(f, look, o) {
  if (document.fonts && document.fonts.load) await Promise.all([document.fonts.load('600 40px Caveat'), document.fonts.load('600 20px Quicksand')]).catch(() => {});
  const L = layout(f, o.format, o.long), scene = o.live ? f.scene(look) : stillScene(f, look), r = makeRenderer(mk(16, 16));
  try {
    if (L.w > r.max || L.h > r.max) { const k = r.max / Math.max(L.w, L.h); L.w = Math.floor(L.w * k); L.h = Math.floor(L.h * k); L.foot *= k; L.view.unit *= k; L.view.x *= k; L.view.y *= k; }
    r.resize(L.w, L.h); r.render(scene, L.view); const c = mk(L.w, L.h), x = c.getContext('2d'); x.drawImage(r.canvas, 0, 0); words(x, L, look, o.title, o.line);
    return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('blob'))), 'image/png'));
  } finally { r.dispose(); }
}

/* ── moving pictures ── */
const TYPES = ['video/mp4;codecs=avc1.640033,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
export const canRecord = () => !!(window.MediaRecorder && HTMLCanvasElement.prototype.captureStream);
let awake = false;
export class Recorder {
  constructor(f, look, format, long, track) {
    this.f = f; this.L = layout(f, format, long); this.r = makeRenderer(mk(16, 16)); this.r.resize(this.L.w, this.L.h); this.c = mk(this.L.w, this.L.h); this.x = this.c.getContext('2d'); this.draw(look);
    this.c.className = 'hidden-video'; document.body.appendChild(this.c);
    /* hand every frame over ourselves: browsers skip frames of a canvas that is not on screen */
    let s = this.c.captureStream(0), v = s.getVideoTracks()[0]; this.push = v && v.requestFrame ? () => v.requestFrame() : s.requestFrame ? () => s.requestFrame() : null; if (!this.push) s = this.c.captureStream(30);
    if (track) s.addTrack(track.clone()); const type = TYPES.find((t) => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(t)) || '';
    this.s = s; this.chunks = []; this.m = new MediaRecorder(s, { ...(type ? { mimeType: type } : {}), videoBitsPerSecond: 12e6 }); this.type = (this.m.mimeType || type || 'video/webm').split(';')[0]; this.m.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
  }
  draw(look) { this.r.render(this.f.scene(look), this.L.view); this.x.drawImage(this.r.canvas, 0, 0); if (this.push) this.push(); }
  /* the first recording after the page opens can stay empty while the browser wakes its video encoder,
     so a throwaway recording runs until data really arrives */
  async warm(look) {
    if (awake) return; const m = new MediaRecorder(new MediaStream([this.s.getVideoTracks()[0]]), { mimeType: this.type }); let got = false; m.ondataavailable = (e) => { if (e.data && e.data.size) got = true; };
    m.start(150); const until = performance.now() + 15000; while (!got && performance.now() < until && !document.hidden) { this.draw(look); await new Promise((r) => setTimeout(r, 40)); }
    if (m.state !== 'inactive') { const end = new Promise((r) => { m.onstop = r; setTimeout(r, 1500); }); m.stop(); await end; } awake = got;
  }
  start() { this.m.start(250); }
  async stop() { if (this.m.state !== 'inactive') { const end = new Promise((r) => { this.m.onstop = r; setTimeout(r, 4000); }); this.m.stop(); await end; } this.close(); return { blob: new Blob(this.chunks, { type: this.type }), ext: this.type.includes('mp4') ? 'mp4' : 'webm' }; }
  close() { this.s.getTracks().forEach((t) => t.stop()); this.r.dispose(); this.c.remove(); }
}

export class GifMaker {
  constructor(f, format) { this.f = f; this.L = layout(f, format, 520); this.r = makeRenderer(mk(16, 16)); this.r.resize(this.L.w, this.L.h); this.c = mk(this.L.w, this.L.h); this.x = this.c.getContext('2d', { willReadFrequently: true }); this.frames = []; this.hist = new Uint32Array(65536); }
  draw(look) {
    this.r.render(this.f.scene(look), this.L.view); this.x.drawImage(this.r.canvas, 0, 0); const d = this.x.getImageData(0, 0, this.L.w, this.L.h).data, o = new Uint16Array(d.length / 4);
    for (let i = 0, j = 0; i < o.length; i++, j += 4) { const k = (d[j] >> 3) << 11 | (d[j + 1] >> 2) << 5 | d[j + 2] >> 3; o[i] = k; this.hist[k]++; } this.frames.push(o);
  }
  close() { this.r.dispose(); }
  palette() {
    let boxes = [[]]; for (let i = 0; i < 65536; i++) if (this.hist[i]) boxes[0].push([i >> 11 << 3, (i >> 5 & 63) << 2, (i & 31) << 3, this.hist[i], i]);
    while (boxes.length < 256) {
      let best = -1, bs = 0, ax = 0; boxes.forEach((b, i) => { if (b.length < 2) return; let w = 0; b.forEach((c) => { w += c[3]; }); for (let a = 0; a < 3; a++) { let lo = 255, hi = 0; for (const c of b) { if (c[a] < lo) lo = c[a]; if (c[a] > hi) hi = c[a]; } const s = (hi - lo) * Math.pow(w, 0.4); if (s > bs) { bs = s; best = i; ax = a; } } });
      if (best < 0) break; const b = boxes[best].sort((p, q) => p[ax] - q[ax]); let w = 0; b.forEach((c) => { w += c[3]; }); let acc = 0, cut = 1; for (let i = 0; i < b.length - 1; i++) { acc += b[i][3]; if (acc >= w / 2) { cut = i + 1; break; } cut = i + 1; } boxes.splice(best, 1, b.slice(0, cut), b.slice(cut));
    }
    const pal = new Uint8Array(768), map = new Uint8Array(65536); boxes.forEach((b, i) => { let w = 0; const s = [0, 0, 0]; b.forEach((c) => { w += c[3]; for (let a = 0; a < 3; a++) s[a] += c[a] * c[3]; map[c[4]] = i; }); for (let a = 0; a < 3; a++) pal[i * 3 + a] = w ? s[a] / w : 0; }); return { pal, map };
  }
  async encode(delay, tick) {
    const { pal, map } = this.palette(), { w, h } = this.L, out = []; const put = (...b) => out.push(Uint8Array.from(b)), two = (v) => [v & 255, v >> 8 & 255];
    put(...[...'GIF89a'].map((c) => c.charCodeAt(0)), ...two(w), ...two(h), 0xf7, 0, 0); out.push(pal); put(0x21, 0xff, 11, ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)), 3, 1, 0, 0, 0);
    for (let i = 0; i < this.frames.length; i++) { put(0x21, 0xf9, 4, 4, ...two(delay), 0, 0, 0x2c, 0, 0, 0, 0, ...two(w), ...two(h), 0, 8); out.push(lzw(this.frames[i], map)); this.frames[i] = null; if (i % 3 === 2) { if (tick) tick(i / this.frames.length); await new Promise((r) => setTimeout(r, 0)); } }
    put(0x3b); return new Blob(out, { type: 'image/gif' });
  }
}
function lzw(px, map) {
  const out = []; let block = [], acc = 0, bits = 0, size = 9, next = 258; const dict = new Map();
  const byte = (b) => { block.push(b); if (block.length === 255) { out.push(255, ...block); block = []; } }, code = (c) => { acc |= c << bits; bits += size; while (bits >= 8) { byte(acc & 255); acc >>>= 8; bits -= 8; } };
  code(256); let cur = map[px[0]];
  for (let i = 1; i < px.length; i++) {
    const c = map[px[i]], k = cur << 8 | c, hit = dict.get(k); if (hit !== undefined) { cur = hit; continue; }
    code(cur); if (next < 4096) { dict.set(k, next++); if (next - 1 === 1 << size && size < 12) size++; } else { code(256); dict.clear(); next = 258; size = 9; } cur = c;
  }
  code(cur); code(257); if (bits) byte(acc & 255); if (block.length) out.push(block.length, ...block); out.push(0); return Uint8Array.from(out);
}

/* ── words ── */
export function asText(set, ga, cols, rows) { const L = []; for (let r = 0; r < rows; r++) { let s = ''; for (let c = 0; c < cols; c++) { const i = r * cols + c; s += ga.a[i] ? set.glyphs[ga.g[i]].ch : ' '; } L.push(s.replace(/\s+$/, '')); } while (L.length && !L[0]) L.shift(); while (L.length && !L[L.length - 1]) L.pop(); const cut = Math.min(...L.filter(Boolean).map((s) => s.match(/^ */)[0].length), 999); return L.map((s) => s.slice(cut)).join('\n'); }

/* ── one web page that keeps the push effect; it holds the characters, never the photo ── */
export function asPage(f, look, title) {
  const s = stillScene(f, look), chars = [], at = new Map(), rows = [];
  for (let i = 0; i < s.n; i++) { const a = s.col[i * 4 + 3]; if (a < 5) continue; const ch = s.set.glyphs[s.gly[i]].ch; if (!at.has(ch)) { at.set(ch, chars.length); chars.push(ch); } rows.push([Math.round(s.pos[i * 4] * 10) / 10, Math.round(s.pos[i * 4 + 1] * 10) / 10, Math.round(s.pos[i * 4 + 2] * 100) / 100, at.get(ch), ((s.col[i * 4] << 16) | (s.col[i * 4 + 1] << 8) | s.col[i * 4 + 2]) >>> 0, a]); }
  const safe = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, ''), esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])), name = esc(title || 'Living Portrait'), light = look.paper || rgbOf(look.bgHex).reduce((a, b) => a + b, 0) > 380;
  const code = `const D=${safe({ W: f.W, H: f.H, A: f.aspect, c: chars, r: rows })},cv=document.querySelector('canvas'),x=cv.getContext('2d'),P=D.r.map(r=>({h:r[0],v:r[1],z:r[2],c:D.c[r[3]],f:'#'+r[4].toString(16).padStart(6,'0'),a:r[5]/255,x:0,y:0,p:0,q:0,e:0,r:Math.random(),w:Math.random()}));let u=1,X=0,Y=0,m=null,base=document.createElement('canvas'),on=0;
const one=(g,p,dx,dy)=>{g.globalAlpha=p.a;g.fillStyle=p.f;g.font='600 '+(u*1.62*p.z)+'px Menlo,Consolas,"Roboto Mono",monospace';g.fillText(p.c,X+(p.h+dx)*u,Y+(p.v+dy)*u+u*.57*p.z)};
function size(){const d=Math.min(devicePixelRatio||1,2.5);cv.width=base.width=innerWidth*d;cv.height=base.height=innerHeight*d;u=Math.min(cv.width*.94/D.W,cv.height*.9/D.H);X=(cv.width-D.W*u)/2;Y=(cv.height-D.H*u)/2;const g=base.getContext('2d');g.textAlign='center';x.textAlign='center';P.forEach(p=>one(g,p,0,0));x.clearRect(0,0,cv.width,cv.height);x.drawImage(base,0,0);go()}
function tick(){on=0;const R=D.W*.15,S=D.W/120,T=performance.now()/1000,live=[];for(const p of P){if(m){const i=p.h+p.x-m.x,j=p.v+p.y-m.y,d=Math.hypot(i,j)||1,o=R*(.5+.55*p.r);if(d<o){const k=1-d/o,e=k*k*(3-2*k),f=1.1*S*e*(.6+.9*p.w);p.p+=i/d*f+m.vx*e*.05;p.q+=j/d*f+m.vy*e*.05;p.e=Math.max(p.e,Math.min(1,e*1.3))}}if(!p.e&&!p.x&&!p.y)continue;p.e*=.95;if(p.e<.02)p.e=0;const z=(1-p.e)*(1-p.e),h=.006+(.03+.05*p.r)*z,g=.91*(1-.2*z);p.p=(p.p+Math.cos(p.v*.17+T)*.03*S*p.e-p.x*h)*g;p.q=(p.q+Math.cos(p.h*.17-T)*.03*S*p.e-p.y*h)*g;p.x+=p.p;p.y+=p.q;if(p.e||Math.abs(p.x)+Math.abs(p.y)+Math.abs(p.p)+Math.abs(p.q)>.03)live.push(p);else p.x=p.y=p.p=p.q=0}
x.globalAlpha=1;x.clearRect(0,0,cv.width,cv.height);x.drawImage(base,0,0);const h=u*D.A;for(const p of live)x.clearRect(X+p.h*u-u*.5,Y+p.v*u-h*.5,u,h);for(const p of live)one(x,p,p.x,p.y);if(m){m.vx*=.8;m.vy*=.8}if(live.length||m)go()}
function go(){if(!on)on=requestAnimationFrame(tick)}
addEventListener('pointermove',e=>{const d=cv.width/innerWidth;const a=(e.clientX*d-X)/u,b=(e.clientY*d-Y)/u,c=v=>Math.max(-9,Math.min(9,v));m={x:a,y:b,vx:m?c(a-m.x):0,vy:m?c(b-m.y):0};go()});for(const k of['pointerup','pointercancel','pointerleave'])document.addEventListener(k,e=>{if(k!=='pointerup'||e.pointerType!=='mouse'){m=null;go()}});addEventListener('resize',size);size();`;
  return new Blob([`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${name}</title><style>html,body{margin:0;height:100%;background:${look.bgHex};color:${light ? '#2a2020' : '#eee'};overflow:hidden}canvas{position:fixed;inset:0;width:100%;height:100%;touch-action:none}</style></head><body><canvas role="img" aria-label="${name}"></canvas><script>${code}<\/script></body></html>`], { type: 'text/html' });
}

/* hands the file over: the share sheet on phones, a download everywhere else */
export async function deliver(blob, name, share) {
  if (share && navigator.canShare) { const file = new File([blob], name, { type: blob.type }); if (navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file] }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; } } }
  const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = name; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 30000); return 'saved';
}
