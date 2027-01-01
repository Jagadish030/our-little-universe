/* Living Portrait: puts the characters on a canvas.
   WebGL2 draws tens of thousands of moving characters at full speed on phones;
   a plain 2D version takes over on the rare browser without it.

   scene = { n, pos:Float32(n*4: x, y, size, turn), col:Uint8(n*4), gly:Uint16(n), shade:Uint8(n), set, aspect,
             bg:'#rrggbb', wash, glow, scan }   positions are measured in cell widths */
import { makeAtlas } from './styles.js';
import { mk } from './base.js';

const VS = `#version 300 es
layout(location=0) in vec2 q; layout(location=1) in vec4 pos; layout(location=2) in vec4 col; layout(location=3) in float gly; layout(location=4) in float shade;
uniform vec2 view, off, tile, grid, cell; uniform float unit, asp;
out vec2 uv; out vec2 loc; out vec4 vc; out float sh; flat out vec4 box; flat out float kind;
void main(){
  vec2 p = q * tile / cell;
  float c = cos(pos.w), s = sin(pos.w);
  vec2 d = p * vec2(1.0, cell.y / cell.x) * pos.z; d = vec2(d.x * c - d.y * s, d.x * s + d.y * c);
  vec2 px = off + (pos.xy + d) * unit;
  gl_Position = vec4(px / view * 2.0 - 1.0, 0.0, 1.0); gl_Position.y *= -1.0;
  float g = floor(gly + 0.5);
  uv = (vec2(mod(g, grid.x), floor(g / grid.x)) + q + 0.5) / grid; loc = p; vc = col; sh = shade;
  /* the soft shading of a character at home ends on whole pixels, worked out from its place in the grid,
     so neighbours share exactly the same edge: no pixel is painted twice and none is left out */
  vec2 size = vec2(1.0, asp), at = pos.xy / size - 0.5, home = floor(at + 0.5), far = abs(at - home);
  if (abs(pos.w) > 0.02) { kind = 2.0; box = vec4(0.0); }
  else if (max(far.x, far.y) < 0.12 && pos.z > 0.94 && pos.z < 1.03) { kind = 0.0; box = floor(vec4(off + home * size * unit, off + (home + 1.0) * size * unit) + 0.5); }
  else { kind = 1.0; box = vec4(off + (pos.xy - size * pos.z * 0.5) * unit, off + (pos.xy + size * pos.z * 0.5) * unit); }
}`;
const FS = `#version 300 es
precision highp float; in vec2 uv; in vec2 loc; in vec4 vc; in float sh; flat in vec4 box; flat in float kind; uniform sampler2D tex; uniform float wash; uniform vec2 view; out vec4 o;
void main(){
  vec4 t = texture(tex, uv); float in_;
  if (kind > 1.5) in_ = step(abs(loc.x), 0.5) * step(abs(loc.y), 0.5);
  else { vec2 p = vec2(gl_FragCoord.x, view.y - gl_FragCoord.y), a = clamp(p - box.xy + 0.5, 0.0, 1.0) * clamp(box.zw - p + 0.5, 0.0, 1.0); in_ = a.x * a.y; }
  float w = wash * sh * in_;
  float add = max(0.0, w - t.a);
  o = vec4((t.rgb + add) * vc.rgb, t.a + add) * vc.a;
}`;
const QVS = `#version 300 es
layout(location=0) in vec2 q; out vec2 uv; void main(){ uv = q + 0.5; gl_Position = vec4(q * 2.0, 0.0, 1.0); }`;
const BLUR = `#version 300 es
precision mediump float; in vec2 uv; uniform sampler2D tex; uniform vec2 dir; out vec4 o;
void main(){ vec4 s = texture(tex, uv) * 0.227; s += (texture(tex, uv + dir * 1.385) + texture(tex, uv - dir * 1.385)) * 0.316; s += (texture(tex, uv + dir * 3.23) + texture(tex, uv - dir * 3.23)) * 0.0703; o = s; }`;
const MIX = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D tex, soft; uniform vec3 bg; uniform float glow, scan, lines; out vec4 o;
void main(){
  vec4 t = texture(tex, uv), b = texture(soft, uv);
  vec3 c = bg * (1.0 - t.a) + t.rgb + b.rgb * glow;
  if (scan > 0.0) { float y = 0.5 + 0.5 * cos(uv.y * lines * 6.28318); vec2 d = uv - 0.5; c *= mix(1.0, 0.62 + 0.5 * y, scan) * (1.0 - scan * dot(d, d) * 0.9); }
  o = vec4(c, 1.0);
}`;
export const rgbOf = (hex) => { const v = parseInt(String(hex).slice(1), 16) || 0; return [v >> 16 & 255, v >> 8 & 255, v & 255]; };

class GLRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('no webgl2');
    this.max = Math.min(8192, gl.getParameter(gl.MAX_TEXTURE_SIZE));
    this.lost = false;
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { this.lost = false; this.setup(); if (this.onrestore) this.onrestore(); });
    this.setup();
  }
  program(vs, fs, names) {
    const gl = this.gl, p = gl.createProgram();
    [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([k, s]) => { const h = gl.createShader(k); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error('shader: ' + gl.getProgramInfoLog(p));
    const u = {}; names.forEach((n) => { u[n] = gl.getUniformLocation(p, n); }); return { p, u };
  }
  setup() {
    const gl = this.gl;
    this.main = this.program(VS, FS, ['view', 'off', 'tile', 'grid', 'cell', 'unit', 'asp', 'tex', 'wash']);
    this.blur = this.program(QVS, BLUR, ['tex', 'dir']); this.mix = this.program(QVS, MIX, ['tex', 'soft', 'bg', 'glow', 'scan', 'lines']);
    const quad = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]), gl.STATIC_DRAW);
    this.vao = gl.createVertexArray(); gl.bindVertexArray(this.vao);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.buf = [0, 0, 0, 0].map(() => gl.createBuffer());
    [[1, 4, gl.FLOAT, false], [2, 4, gl.UNSIGNED_BYTE, true], [3, 1, gl.UNSIGNED_SHORT, false], [4, 1, gl.UNSIGNED_BYTE, true]].forEach(([loc, size, type, norm], i) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buf[i]); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, type, norm, 0, 0); gl.vertexAttribDivisor(loc, 1);
    });
    this.flat = gl.createVertexArray(); gl.bindVertexArray(this.flat); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    this.tex = gl.createTexture(); this.atlas = null; this.atlasKey = ''; this.targets = null;
  }
  target(w, h) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f, w, h };
  }
  dropTargets() { if (this.targets) { this.targets.list.forEach((x) => { this.gl.deleteTexture(x.t); this.gl.deleteFramebuffer(x.f); }); this.targets = null; } }
  resize(w, h) { if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; } }

  /* view: { unit: device pixels per cell, x, y: where the portrait's corner sits, in device pixels } */
  render(s, view) {
    const gl = this.gl; if (this.lost || gl.isContextLost() || !s) return;
    const W = this.canvas.width, H = this.canvas.height;
    const step = view.unit < 24 ? Math.max(3, Math.round(view.unit * 2) / 2) : Math.min(120, Math.ceil(view.unit / 8) * 8), key = s.set.key + '|' + step + '|' + s.aspect;
    if (key !== this.atlasKey) {
      const a = makeAtlas(s.set, step, step * s.aspect, Math.min(4096, this.max));
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, a.canvas);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      a.canvas = null; this.atlas = a; this.atlasKey = key;
    }
    const a = this.atlas, bg = rgbOf(s.bg), post = s.glow > 0.01 || s.scan > 0.01;
    [[s.pos, s.n * 4], [s.col, s.n * 4], [s.gly, s.n], [s.shade, s.n]].forEach(([d, len], i) => { gl.bindBuffer(gl.ARRAY_BUFFER, this.buf[i]); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW, 0, len); });
    let T = null;
    if (post) {
      if (!this.targets || this.targets.w !== W || this.targets.h !== H) { this.dropTargets(); const w = Math.max(2, W >> 2), h = Math.max(2, H >> 2); this.targets = { w: W, h: H, list: [this.target(W, H), this.target(w, h), this.target(w, h)] }; }
      T = this.targets.list;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, post ? T[0].f : null); gl.viewport(0, 0, W, H);
    if (post) gl.clearColor(0, 0, 0, 0); else gl.clearColor(bg[0] / 255, bg[1] / 255, bg[2] / 255, 1);
    gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const { p, u } = this.main; gl.useProgram(p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.uniform1i(u.tex, 0); gl.uniform2f(u.view, W, H); gl.uniform2f(u.off, view.x, view.y); gl.uniform1f(u.unit, view.unit); gl.uniform1f(u.asp, s.aspect);
    gl.uniform2f(u.tile, a.tw, a.th); gl.uniform2f(u.cell, a.w, a.h); gl.uniform2f(u.grid, a.per, a.rows); gl.uniform1f(u.wash, s.wash);
    gl.bindVertexArray(this.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s.n);
    if (post) {
      gl.disable(gl.BLEND); gl.bindVertexArray(this.flat);
      const spread = Math.max(0.7, view.unit * s.aspect / 4 * 0.3);
      gl.useProgram(this.blur.p); gl.uniform1i(this.blur.u.tex, 0); gl.viewport(0, 0, T[1].w, T[1].h);
      for (let i = 0; i < (s.glow > 0.01 ? 4 : 0); i++) {
        const from = i === 0 ? T[0] : T[i & 1 ? 1 : 2], to = T[i & 1 ? 2 : 1], k = spread * (i < 2 ? 1 : 2.2);
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.bindTexture(gl.TEXTURE_2D, from.t);
        gl.uniform2f(this.blur.u.dir, i & 1 ? 0 : k / T[1].w, i & 1 ? k / T[1].h : 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); const m = this.mix; gl.useProgram(m.p);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T[2].t); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T[0].t);
      gl.uniform1i(m.u.tex, 0); gl.uniform1i(m.u.soft, 1); gl.uniform3f(m.u.bg, bg[0] / 255, bg[1] / 255, bg[2] / 255); gl.uniform1f(m.u.glow, s.glow > 0.01 ? s.glow : 0); gl.uniform1f(m.u.scan, s.scan);
      gl.uniform1f(m.u.lines, H / Math.max(3, view.unit * s.aspect / 2)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.bindVertexArray(null);
  }
  dispose() { const e = this.gl.getExtension('WEBGL_lose_context'); this.onrestore = null; this.dropTargets(); if (e) e.loseContext(); }
}

export class FlatRenderer {
  constructor(canvas) { this.canvas = canvas; this.ctx = canvas.getContext('2d', { alpha: false }); this.max = 4096; this.flat = true; }
  resize(w, h) { if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; } }
  render(s, view) {
    const c = this.ctx, u = view.unit, h = u * s.aspect; c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.fillStyle = s.bg; c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    for (let i = 0; i < s.n; i++) {
      const al = s.col[i * 4 + 3]; if (al < 4) continue; const z = s.pos[i * 4 + 2]; if (z < 0.02) continue;
      const x = view.x + s.pos[i * 4] * u, y = view.y + s.pos[i * 4 + 1] * u, turn = s.pos[i * 4 + 3];
      c.fillStyle = 'rgb(' + s.col[i * 4] + ',' + s.col[i * 4 + 1] + ',' + s.col[i * 4 + 2] + ')';
      if (s.wash > 0.01) { c.globalAlpha = al / 255 * s.wash * s.shade[i] / 255; 
        const gx = s.pos[i * 4] - 0.5, gy = s.pos[i * 4 + 1] / s.aspect - 0.5, hx = Math.round(gx), hy = Math.round(gy);
        if (Math.abs(gx - hx) < 0.12 && Math.abs(gy - hy) < 0.12 && z > 0.94 && z < 1.03) { const x0 = Math.round(view.x + hx * u), y0 = Math.round(view.y + hy * h); c.fillRect(x0, y0, Math.round(view.x + (hx + 1) * u) - x0, Math.round(view.y + (hy + 1) * h) - y0); } else c.fillRect(x - u * z / 2, y - h * z / 2, u * z, h * z); }
      c.globalAlpha = al / 255; const g = s.set.glyphs[s.gly[i]]; if (!g) continue;
      if (turn > 0.12 || turn < -0.12) { const q = Math.cos(turn), w = Math.sin(turn); c.setTransform(q, w, -w, q, x, y); g.paint(c, 0, 0, u * z, h * z); c.setTransform(1, 0, 0, 1, 0, 0); } else g.paint(c, x, y, u * z, h * z);
    }
    c.globalAlpha = 1;
  }
  dispose() {}
}
export function makeRenderer(canvas) {
  try { return new GLRenderer(canvas); } catch (e) {
    let use = canvas;
    if (canvas.parentNode) { use = canvas.cloneNode(false); canvas.replaceWith(use); } else use = mk(canvas.width, canvas.height);
    return new FlatRenderer(use);
  }
}
