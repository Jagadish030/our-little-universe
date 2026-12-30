/* ─── The moving lock screens: rainy window, shoreline, lantern lake, red
   thread and blossom branch ───
   Loaded only on a device that chose one. A scene is told how far the password
   has got (p, 0 to 1) and how far the door has opened (o, 0 to 1); it never
   sees the password itself. Everything is measured in a picture 540 tall and
   as wide as the screen is; "f" is the place for the heart, which moves up
   when the keyboard is showing. */
window.createOluScene = function createOluScene(d) {
    'use strict';
    const { gate, form, look, calm } = d;
    const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = (t) => t * t * (3 - 2 * t), soft = (a, b, v) => ease(clamp((v - a) / (b - a)));
    const rnd = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647, TAU = Math.PI * 2;
    const sheet = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    /* one line that draws a heart: t 0..1, begins and ends at the bottom tip */
    const heart = (t) => { const a = Math.PI + t * TAU; return [16 * Math.sin(a) ** 3 / 17, -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) / 17]; };

    /* ── drawing with the graphics card (rain and shore) ── */
    const HEAD = `precision highp float;uniform vec2 R,F;uniform float T,O,A,M,K;uniform sampler2D H,B,C;
float h1(float n){return fract(sin(n*127.1)*43758.5453);}vec2 h2(vec2 p){p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));return fract(sin(p)*43758.5453);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i).x,h2(i+vec2(1,0)).x,f.x),mix(h2(i+vec2(0,1)).x,h2(i+vec2(1,1)).x,f.x),f.y);}
float fb(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n2(p);p=mat2(1.6,1.2,-1.2,1.6)*p;a*=.5;}return v;}
float ce(vec2 p,float t){vec2 i=floor(p),f=fract(p);float a=9.,b=9.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(float(x),float(y)),o=.5+.42*sin(t+6.28*h2(i+g));float d=length(g+o-f);if(d<a){b=a;a=d;}else if(d<b)b=d;}return b-a;}
vec4 mark(vec2 u){vec2 p=(u-F)*vec2(1.,2.)/K+.5;vec2 e=step(vec2(0.),p)*step(p,vec2(1.));return texture2D(H,p)*e.x*e.y;}
`;
    const RAIN_STILL = `
vec3 city(vec2 u,float s){vec3 c=mix(vec3(.035,.10,.12),vec3(.09,.17,.18),u.y);c+=vec3(.16,.08,.03)*smoothstep(.55,.0,abs(u.y-.36));
for(int i=0;i<40;i++){float k=float(i);if(k>=16.+A*7.)break;vec2 p=vec2(.5+(h1(k+1.)-.5)*(A+.12),.1+.52*h1(k+40.));p.y+=.1*h1(k+9.)*step(14.,k);float r=.035+.05*h1(k+70.);float d=length((u-p)*vec2(1.,2.));float a=smoothstep(r+s,r-s*.5,d)*(.75+.35*smoothstep(r*.5,r,d));float w=h1(k+20.);vec3 q=w<.5?vec3(1.,.66,.3):w<.72?vec3(1.,.36,.26):w<.88?vec3(.98,.88,.68):vec3(.34,.78,.72);c+=q*a*(.3+.5*h1(k+5.))+q*.05*smoothstep(r*5.,0.,d);}return c;}
void main(){vec2 v=gl_FragCoord.xy/R,u=vec2((v.x-.5)*A+.5,v.y);vec3 c=city(u,M>1.5?.13:.022);c/=1.+.55*max(0.,max(c.r,max(c.g,c.b))-.62);gl_FragColor=vec4(c*.7,1.);}`;
    const RAIN = `
vec3 slide(vec2 u,float n,float sp){vec2 g=vec2(u.x*n,u.y*n*.42);float col=floor(g.x),r=h1(col+n);float ph=T*sp*(.5+r)+r*17.;g.y+=r*7.;float row=floor(g.y+ph*.5);
float s=h1(row*3.1+col*7.7+n);vec2 f=vec2(fract(g.x)-.5,fract(g.y+ph*.5));float q=fract(ph*.23+s);float y=.15+.7*(1.-(q<.7?q*q*.6:.294+(q-.7)*2.35));float x=(s-.5)*.5+.05*sin(u.y*38.+s*9.);
vec2 d=(f-vec2(x,y))*vec2(1.,2.4);float z=.12+.07*s;float on=step(.42,s);float m=smoothstep(z,z*.45,length(d))*on;float tr=smoothstep(.085,.03,abs(f.x-x))*smoothstep(y,y+.05,f.y)*smoothstep(1.,y,f.y)*on;return vec3(d*m,max(m,tr*.8));}
vec3 still(vec2 u){vec2 g=u*vec2(19.,38.);g.x+=.5*mod(floor(g.y),2.)+.3*h1(floor(g.y));vec2 i=floor(g),r=h2(i);vec2 d=fract(g)-.5-(h2(i+31.)-.5)*.72;float life=fract(T*.05+r.x*9.);float z=(.05+.24*r.y*r.y*r.y)*step(.3,r.y)*smoothstep(0.,.1,life)*smoothstep(1.,.7,life);float m=z>0.?smoothstep(z,z*.4,length(d)):0.;return vec3(d*m,m);}
void main(){vec2 v=gl_FragCoord.xy/R,u=vec2((v.x-.5)*A+.5,v.y);
vec3 a=slide(u,7.,.55),b=slide(u+3.3,12.,.42),c=still(u);vec2 n=-(a.xy*.42+b.xy*.3+c.xy*.12)/vec2(A,1.);
vec4 t=mark(u);float far=length((u-F)*vec2(1.,2.))/(1.+.45*max(0.,A-1.));float op=smoothstep(0.,.35,O*1.9-far);float cl=max(max(max(a.z,b.z),c.z*.9),max(t.r,op));
vec3 fog=texture2D(C,v).rgb/.7*.72+vec3(.20,.27,.27)*(.75+.5*fb(u*vec2(3.,6.)+T*.02));vec3 sh=texture2D(B,clamp(v+n,0.,1.)).rgb/.7;vec3 k=mix(fog,sh*1.12,cl);float hi=max(0.,dot(normalize(vec3(a.xy+b.xy+c.xy+1e-5,.12)),normalize(vec3(-.5,.8,.4))));k+=hi*hi*hi*.32*max(max(a.z,b.z),c.z)*(1.-op);k+=vec3(1.,.8,.55)*t.g*.16*(1.-op);k*=1.-.35*min(1.,length(v-.5));k+=(h2(gl_FragCoord.xy).x-.5)/200.;gl_FragColor=vec4(k,1.);}`;
    const SHORE_STILL = `
void main(){vec2 v=gl_FragCoord.xy/R,u=vec2((v.x-.5)*A+.5,v.y);vec2 q=u*vec2(1.,2.);float y=u.y;float gr=n2(q*170.)*.5+n2(q*310.)*.5,du=fb(q*vec2(3.,5.)+3.);vec3 s=mix(vec3(.86,.735,.57),vec3(.95,.85,.70),du*.75+gr*.28);s-=.10*step(.93,h2(floor(q*200.)).x)*vec3(.7,.8,.9);s+=.035*sin(q.y*46.+fb(q*4.)*9.)*smoothstep(.45,.75,y);gl_FragColor=vec4(s,gr);}`;
    const SHORE = `
void main(){vec2 v=gl_FragCoord.xy/R,u=vec2((v.x-.5)*A+.5,v.y);vec2 q=u*vec2(1.,2.);float y=u.y;
float w=.5+.5*sin(T*.62),w2=.5+.5*sin(T*.62-1.1);float ed=(fb(vec2(q.x*2.2,T*.08))-.5)*.12+.018*sin(q.x*7.+T*.4);float hi=.285+ed*.9;float lv=mix(.20+.085*w+ed,1.35+ed,O);float d=lv-y;
vec4 sd=texture2D(B,v);vec3 sa=sd.rgb;float gr=sd.a;hi+=.012*(gr-.5);float wet=smoothstep(.05,-.02,y-max(hi,lv));sa=mix(sa,sa*vec3(.70,.66,.62)+.05*w2*vec3(.6,.8,.9),wet);
float t=mark(u).r,tb=mark(u+vec2(.006,.0035)).r;sa+=(tb-t)*.42;sa-=t*.13;vec3 c=sa;float f=smoothstep(.016,.0,abs(d-.008))*(.75+.4*gr);
if(d>0.){float dp=min(d*3.2,1.);vec2 wq=q+.16*vec2(fb(q*2.4+T*.09),fb(q*2.4+7.-T*.08));float c1=1.-clamp(ce(wq*5.5+vec2(0.,T*.10),T*.7)*1.15,0.,1.),c2=1.-clamp(ce(wq*4.1+vec2(T*.07,3.),T*.55+2.)*1.15,0.,1.);float ca=pow(c1*c2,2.6)*2.6+.08;
vec3 wa=mix(vec3(.60,.84,.78),vec3(.11,.50,.56),smoothstep(0.,.85,dp));wa=mix(sa*vec3(.80,.97,.95),wa,smoothstep(0.,.36,dp)*.86+.1);wa+=ca*vec3(.26,.30,.27)*(1.-dp*.35);wa*=.93+.16*n2(q*2.2+T*.05);c=mix(sa,wa,smoothstep(0.,.006,d));
float lace=d<.32||O>.5?pow(1.-clamp(ce(q*15.+wq*4.,T*.5)*1.7,0.,1.),2.4):0.;f+=lace*smoothstep(.12,.005,d)*.8;float d2=d-.13-.03*w2+.03*n2(vec2(q.x*4.,T*.2));f+=smoothstep(.026,.0,abs(d2))*(.35+.7*lace)*.8;f+=smoothstep(.6,1.,O)*(.25+.5*n2(q*7.+T*.3));}
c=mix(c,vec3(1.,.995,.98),clamp(f,0.,1.)*step(-.012,d));c*=1.-.16*smoothstep(.004,-.02,d)*smoothstep(-.035,-.004,d);gl_FragColor=vec4(c,1.);}`;
    /* bakes: the still parts, painted once: [shrink, mode] */
    function onCard(cv, stillMain, main, bakes, paintMark, reach) {
        const g = cv.getContext('webgl', { antialias: false, alpha: false, depth: false, powerPreference: 'low-power' }); if (!g) return null;
        /* both programs are prepared beside the page where the browser can, so nothing freezes */
        const par = g.getExtension('KHR_parallel_shader_compile'), NAMES = ['R', 'F', 'T', 'O', 'A', 'M', 'K', 'H', 'B', 'C'];
        const make = (body) => { const prog = g.createProgram(); [[g.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0,1);}'], [g.FRAGMENT_SHADER, HEAD + body]].forEach(([t, src]) => { const o = g.createShader(t); g.shaderSource(o, src); g.compileShader(o); g.attachShader(prog, o); }); g.bindAttribLocation(prog, 0, 'a'); g.linkProgram(prog); return { prog, u: {} }; };
        const bake = make(stillMain), live = make(main); let u = null, known = false;
        const use = (P) => { g.useProgram(P.prog); u = P.u; };
        g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 2, g.FLOAT, false, 0, 0); g.pixelStorei(g.UNPACK_FLIP_Y_WEBGL, true);
        const tex = (n) => { g.activeTexture(g.TEXTURE0 + n); const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); for (const [a, b] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, a, b); return t; };
        const m = sheet(256, 256), x = m.getContext('2d', { willReadFrequently: true }); let drawn = -1; tex(0); let made = [];
        const pass = (w, h, mode) => { g.viewport(0, 0, w, h); g.uniform2f(u.R, w, h); g.uniform1f(u.M, mode); g.drawArrays(g.TRIANGLES, 0, 3); };
        return {
            /* 1 ready, 0 not yet, -1 refused */
            ready() {
                if (g.isContextLost()) return -1; if (known) return 1; if (par && ![bake, live].every((P) => g.getProgramParameter(P.prog, par.COMPLETION_STATUS_KHR))) return 0;
                for (const P of [bake, live]) { if (!g.getProgramParameter(P.prog, g.LINK_STATUS)) return -1; use(P); NAMES.forEach((k) => { P.u[k] = g.getUniformLocation(P.prog, k); }); ['H', 'B', 'C'].forEach((k, i) => g.uniform1i(P.u[k], i)); } known = true; return 1;
            },
            size(G) {
                made.forEach((t) => g.deleteTexture(t)); use(bake); g.uniform1f(u.A, G.W / 270);
                made = bakes.map(([small, mode], i) => { const w = Math.max(2, Math.round(cv.width / small)), h = Math.max(2, Math.round(cv.height / small)), t = tex(i + 1), f = g.createFramebuffer(); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, w, h, 0, g.RGBA, g.UNSIGNED_BYTE, null); return { t, f, w, h, mode, i }; }).map((b) => {
                    for (const n of [1, 2]) { g.activeTexture(g.TEXTURE0 + n); g.bindTexture(g.TEXTURE_2D, null); } g.bindFramebuffer(g.FRAMEBUFFER, b.f); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, b.t, 0); pass(b.w, b.h, b.mode); g.bindFramebuffer(g.FRAMEBUFFER, null); g.deleteFramebuffer(b.f); return b;
                }).map((b) => { g.activeTexture(g.TEXTURE1 + b.i); g.bindTexture(g.TEXTURE_2D, b.t); return b.t; }); use(live); g.uniform1f(u.A, G.W / 270);
            },
            draw(t, p, o, G) {
                if (Math.abs(p - drawn) > .002 || (p !== drawn && (p === 0 || p === 1))) { drawn = p; x.globalCompositeOperation = 'source-over'; x.fillStyle = '#000'; x.fillRect(0, 0, 256, 256); x.lineCap = x.lineJoin = 'round'; if (p > .004) paintMark(x, p); g.activeTexture(g.TEXTURE0); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, m); }
                g.uniform1f(u.T, t); g.uniform1f(u.O, o); g.uniform2f(u.F, .5, 1 - G.fy / 540); g.uniform1f(u.K, reach * G.f); pass(cv.width, cv.height, 0);
            },
            free() { const e = g.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); },
        };
    }
    /* soft strokes: the same line laid down a few times, thinner each time */
    const trace = (x, p, size, coats) => { x.globalCompositeOperation = 'lighter'; for (const [w, c] of coats) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); const N = Math.max(1, Math.round(120 * p)); for (let i = 0; i <= N; i++) { const [a, d] = heart(p * i / N); x.lineTo(128 + a * size, 128 + d * size); } x.stroke(); } };
    const drips = [[.1, .9], [.26, .45], [.4, .8], [.63, .5], [.78, .95], [.9, .6]];
    const rain = (cv) => onCard(cv, RAIN_STILL, RAIN, [[1, 1], [4, 2]], (x, p) => {
        trace(x, p, 82, Array.from({ length: 16 }, (_, i) => [44 - i * 1.7, 'rgb(0,15,0)']).concat(Array.from({ length: 9 }, (_, i) => [22 - i * 1.15, 'rgb(30,0,0)'])));
        for (const [k, l] of drips) if (p > k) { const [a, d] = heart(k), s = soft(k, k + .5, p); for (const [w, c] of [[8, 'rgba(110,0,0,1)'], [5, 'rgba(190,0,0,1)']]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(128 + a * 82, 130 + d * 82); x.lineTo(128 + a * 82, 130 + d * 82 + 46 * l * s); x.stroke(); } }
    }, 232 / 270);
    const shore = (cv) => onCard(cv, SHORE_STILL, SHORE, [[1, 1]], (x, p) => trace(x, p, 88, [[17, 'rgba(60,0,0,1)'], [14, 'rgba(70,0,0,1)'], [11, 'rgba(80,0,0,1)'], [7, 'rgba(90,0,0,1)']]), 178 / 270);

    /* ── lanterns on the lake ── */
    function lantern(cv) {
        const x = cv.getContext('2d', { alpha: false }), spr = sheet(240, 320), s = spr.getContext('2d'), gl = sheet(64, 64), gx = gl.getContext('2d'); s.scale(2, 2);
        { let g = s.createRadialGradient(60, 84, 4, 60, 84, 60); g.addColorStop(0, 'rgba(255,170,80,.55)'); g.addColorStop(.45, 'rgba(255,130,50,.16)'); g.addColorStop(1, 'rgba(255,120,40,0)'); s.fillStyle = g; s.fillRect(0, 0, 120, 160);
          const body = () => { s.beginPath(); s.moveTo(45, 112); s.bezierCurveTo(38, 90, 32, 74, 36, 62); s.bezierCurveTo(40, 50, 80, 50, 84, 62); s.bezierCurveTo(88, 74, 82, 90, 75, 112); s.quadraticCurveTo(60, 116, 45, 112); s.closePath(); };
          g = s.createLinearGradient(0, 52, 0, 114); g.addColorStop(0, '#c9532a'); g.addColorStop(.5, '#f08c3e'); g.addColorStop(1, '#ffe3a0'); s.fillStyle = g; body(); s.fill(); s.save(); body(); s.clip(); g = s.createRadialGradient(60, 106, 2, 60, 100, 34); g.addColorStop(0, 'rgba(255,252,225,1)'); g.addColorStop(1, 'rgba(255,220,140,0)'); s.fillStyle = g; s.fillRect(30, 50, 60, 70); s.strokeStyle = 'rgba(130,45,15,.28)'; s.lineWidth = 1; for (const k of [-11, 0, 11]) { s.beginPath(); s.moveTo(60 + k * 1.5, 50); s.quadraticCurveTo(60 + k * 1.9, 78, 60 + k * .9, 114); s.stroke(); } s.restore();
          g = gx.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,196,120,1)'); g.addColorStop(.4, 'rgba(255,160,80,.45)'); g.addColorStop(1, 'rgba(255,130,50,0)'); gx.fillStyle = g; gx.fillRect(0, 0, 64, 64); }
        const r = rnd(11), pool = Array.from({ length: 64 }, () => ({ x: r(), y: r(), z: .1 + r() * .16, v: .008 + r() * .01, k: r() * 9 })), own = Array.from({ length: 8 }, (_, i) => ({ x: .13 + (i * .618 % 1) * .76, z: .42 + r() * .26, k: r() * 9 })), L = 356; let bg = null, far = pool;
        return {
            size(G) {
                bg = sheet(cv.width, cv.height); const b = bg.getContext('2d', { alpha: false }), W = G.W; b.scale(cv.width / W, cv.height / 540); far = pool.slice(0, Math.round(clamp(W / 270 * 22, 20, 64)));
                let g = b.createLinearGradient(0, 0, 0, L); g.addColorStop(0, '#0b2530'); g.addColorStop(.6, '#22505a'); g.addColorStop(.88, '#a8775c'); g.addColorStop(1, '#e2a56d'); b.fillStyle = g; b.fillRect(0, 0, W, L + 1); g = b.createLinearGradient(0, L, 0, 540); g.addColorStop(0, '#c38c62'); g.addColorStop(.12, '#5c625a'); g.addColorStop(.5, '#1a414a'); g.addColorStop(1, '#0a222b'); b.fillStyle = g; b.fillRect(0, L, W, 184);
                const hill = (a, k) => { b.beginPath(); b.moveTo(0, L); for (let i = 0; i <= 240; i++) { const u = i / 240 * W / 270; b.lineTo(u * 270, L - a * (.5 + .3 * Math.sin(u * 5 + k) + .2 * Math.sin(u * 13 + k * 3))); } b.lineTo(W, L); b.fill(); }; b.fillStyle = '#365a5b'; hill(34, 1); b.fillStyle = '#1e4146'; hill(21, 4);
            },
            draw(t, p, o, G) {
                const W = G.W; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.drawImage(bg, 0, 0); x.setTransform(cv.width / W, 0, 0, cv.height / 540, 0, 0);
                const all = far.map((f) => ({ x: f.x * W + Math.sin(t * .3 + f.k) * 6, y: 300 - (((f.y + t * f.v + o * f.z * 1.6) % 1) * 330), z: f.z, a: .9 })), wide = Math.min(W, 520); for (const l of all) { const near = soft(1.35, .8, Math.hypot((l.x - W / 2) / 80, (l.y - G.top - 40) / 34)); l.a *= 1 - .8 * near; }
                own.forEach((f, i) => { const a = clamp(p * 8 - i); if (a <= 0) return; const up = ease(a); all.push({ x: W / 2 + (f.x - .5) * wide + Math.sin(t * .5 + f.k) * 5, y: mix(L + 4, G.top + (G.fy - G.top) * (.72 + (i * 53 % 120) / 190), up) - ease(o) * (260 + i * 34), z: f.z * mix(.6, 1, up), a: Math.min(1, a * 3) }); });
                x.globalCompositeOperation = 'lighter'; for (const l of all) { const yy = L + (L - l.y) * .52, big = l.z > .3, n = big ? 5 : 3; if (yy < 600) for (let k = -n; k <= n; k++) { const e = 1 - Math.abs(k) / (n + 1), w = 92 * l.z * (.45 + e * .55), h = (big ? 20 : 26) * l.z, yk = yy + k * (big ? 15 : 24) * l.z; if (yk < L + 3) continue; x.globalAlpha = l.a * e * .5; x.drawImage(gl, l.x - w / 2 + Math.sin(t * 1.9 + yk * .33) * 7 * l.z, yk - h / 2, w, h); } }
                x.globalCompositeOperation = 'source-over'; x.globalAlpha = .12; x.fillStyle = '#ffe1b8'; for (let i = 0; i < 26; i++) for (let c = 0; c < W + 40; c += 330) x.fillRect(c + ((i * 71 + t * (4 + i % 5)) % 330) - 40, L + 3 + i * i * .27, 24 + (i * 37 % 60), .8);
                all.sort((a, b) => a.z - b.z); for (const l of all) { x.globalAlpha = l.a; const w = 120 * l.z; x.drawImage(spr, l.x - w / 2, l.y - w * .7, w, w * 160 / 120); } x.globalAlpha = 1;
                if (o > 0) { const g = x.createRadialGradient(W / 2, 200, 0, W / 2, 200, Math.max(420, W * .7)); g.addColorStop(0, `rgba(255,214,150,${.75 * o})`); g.addColorStop(1, `rgba(255,170,90,${.3 * o})`); x.fillStyle = g; x.fillRect(0, 0, W, 540); }
            },
        };
    }

    /* ── the red thread ── */
    function thread(cv) {
        const x = cv.getContext('2d', { alpha: false }), N = 260; let bg = null;
        return {
            size(G) { bg = sheet(cv.width, cv.height); const b = bg.getContext('2d', { alpha: false }), W = G.W; b.scale(cv.width / W, cv.height / 540); b.fillStyle = '#e4e8e6'; b.fillRect(0, 0, W, 540); const g = b.createRadialGradient(W * .4, 130, 20, W / 2, 230, Math.max(380, W * .62)); g.addColorStop(0, 'rgba(255,255,255,.95)'); g.addColorStop(1, 'rgba(190,203,200,.35)'); b.fillStyle = g; b.fillRect(0, 0, W, 540); },
            draw(t, p, o, G) {
                const W = G.W, mid = W / 2, f = G.f, base = G.fy + 58 * f, e = ease(p), pts = [], beat = 1 + .03 * Math.sin(t * 2.6) * e, pull = ease(clamp(o * 1.5)); x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.drawImage(bg, 0, 0); x.setTransform(cv.width / W, 0, 0, cv.height / 540, 0, 0);
                for (let i = 0; i <= N; i++) {
                    const u = i / N, sag = 4 * u * (1 - u), ax = u * (W + 20) - 10, ay = base - 78 * f + sag * (76 + Math.sin(t * .9) * 5) * f + Math.sin(u * 9 + t * 1.1) * 4 * sag; let bx, by;
                    if (u < .2) { const v = u / .2; bx = mix(-10, mid, v); by = base + Math.sin(v * Math.PI) * 14 * (1 - pull); } else if (u > .8) { const v = (u - .8) / .2; bx = mix(mid, W + 10, v); by = base - Math.sin(v * Math.PI) * 14 * (1 - pull); } else { const [a, b] = heart((u - .2) / .6), k = 66 * f * beat * (1 + pull * .25); bx = mid + a * k; by = base + (b - 1) * k; }
                    const k = ease(clamp(e * 1.25 - Math.abs(u - .5) * .4)); pts.push([mix(ax, bx, k), mix(ay, by, k)]);
                }
                const line = (dx, dy) => { x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a + dx, b + dy) : x.moveTo(a + dx, b + dy))); }; x.lineJoin = x.lineCap = 'round';
                for (const w of [11, 8, 5.5, 3.5]) { x.strokeStyle = 'rgba(70,40,45,.055)'; x.lineWidth = w; line(3, 9); x.stroke(); }
                if (o > 0) { x.save(); line(0, 0); x.clip('evenodd'); x.globalAlpha = clamp(o * 1.6); const g = x.createRadialGradient(mid - 17, base - 88 * f, 4, mid, base - 63 * f, 90 * f); g.addColorStop(0, '#e05a68'); g.addColorStop(1, '#ad2238'); x.fillStyle = g; x.fillRect(0, 0, W, 540); x.restore(); }
                x.strokeStyle = '#8f1c2f'; x.lineWidth = 3.4; line(0, 0); x.stroke(); x.strokeStyle = '#c93348'; x.lineWidth = 2.3; line(-.2, -.3); x.stroke();
                /* the twist of the yarn, evenly along it */
                x.strokeStyle = 'rgba(255,190,190,.65)'; x.lineWidth = .7; x.beginPath(); let left = 0; for (let i = 1; i <= N; i++) { const a = pts[i - 1], b = pts[i], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l < .001) continue; const ux = dx / l, uy = dy / l; for (; left < l; left += 2.2) { const cx = a[0] + ux * left, cy = a[1] + uy * left; x.moveTo(cx + uy - ux * .8, cy - ux - uy * .8); x.lineTo(cx - uy + ux * .8, cy + ux + uy * .8); } left -= l; } x.stroke();
                if (o > .5) { const k = soft(.5, 1, o), z = 66 * f + k * k * Math.max(620, W * 1.5); x.fillStyle = '#c2304a'; x.globalAlpha = k; x.beginPath(); for (let i = 0; i <= 260; i++) { const [a, b] = heart(i / 260); x.lineTo(mid + a * z, base - 66 * f + b * z); } x.fill(); x.globalAlpha = 1; }
            },
        };
    }

    /* ── the blossom branch ── */
    function blossom(cv) {
        const x = cv.getContext('2d', { alpha: false }), petal = sheet(64, 64), q = petal.getContext('2d'); { const g = q.createLinearGradient(32, 62, 32, 4); g.addColorStop(0, '#d9647f'); g.addColorStop(.35, '#f6bccb'); g.addColorStop(1, '#fff1f3'); q.fillStyle = g; q.beginPath(); q.moveTo(32, 62); q.bezierCurveTo(4, 42, 6, 10, 26, 5); q.quadraticCurveTo(30, 8, 32, 12); q.quadraticCurveTo(34, 8, 38, 5); q.bezierCurveTo(58, 10, 60, 42, 32, 62); q.fill(); q.strokeStyle = 'rgba(210,90,120,.22)'; q.lineWidth = 1; for (const k of [-9, 0, 9]) { q.beginPath(); q.moveTo(32, 58); q.quadraticCurveTo(32 + k, 36, 32 + k * 1.3, 18); q.stroke(); } }
        /* what falls is a slim leaf of a petal, pointed at both ends; a notched one looks like a heart that small */
        const loose = sheet(64, 64), l = loose.getContext('2d'); { const g = l.createLinearGradient(30, 62, 35, 2); g.addColorStop(0, '#e27f98'); g.addColorStop(.45, '#f8c3d1'); g.addColorStop(1, '#fff1f3'); l.fillStyle = g; l.beginPath(); l.moveTo(30, 62); l.bezierCurveTo(51, 51, 55, 19, 35, 2); l.bezierCurveTo(16, 16, 12, 46, 30, 62); l.fill(); l.strokeStyle = 'rgba(210,90,120,.3)'; l.lineWidth = 1.6; l.beginPath(); l.moveTo(30, 60); l.quadraticCurveTo(37, 32, 35, 11); l.stroke(); }
        /* one flower at each stage of opening, painted once */
        const STEPS = 14, flower = Array.from({ length: STEPS + 1 }, (_, n) => { const f = n / STEPS, c = sheet(112, 112), b = c.getContext('2d'), s = 13 * mix(.42, 1, f), w = s * mix(.6, 1, f); b.translate(56, 56); b.scale(3.8, 3.8); for (let k = 0; k < 5; k++) { b.save(); b.rotate(k * TAU / 5 * mix(.25, 1, f)); b.drawImage(petal, -w / 2, -s, w, s); b.restore(); } if (f > .5) { b.fillStyle = '#b8405c'; b.beginPath(); b.arc(0, 0, 1.3, 0, 7); b.fill(); b.strokeStyle = '#c55b74'; b.lineWidth = .4; b.fillStyle = '#f2c14e'; for (let k = 0; k < 7; k++) { const a = k / 7 * TAU, l = 3.8 * f; b.beginPath(); b.moveTo(0, 0); b.lineTo(Math.cos(a) * l, Math.sin(a) * l); b.stroke(); b.beginPath(); b.arc(Math.cos(a) * l, Math.sin(a) * l, .6, 0, 7); b.fill(); } } return c; });
        let bg = null, wood = null, buds = []; const X = 20, Y = 118, r0 = rnd(77), fall = Array.from({ length: 110 }, () => [r0(), r0(), .5 + r0() * .8, r0() * 9, .16 + r0() * .2]);
        return {
            size(G) {
                const W = G.W, sx = cv.width / W, sy = cv.height / 540, r = rnd(23), twigs = [], long = W > 400 ? Math.max(150, W / 2 - 70) : 285, wide = long / 285; buds = []; bg = sheet(cv.width, cv.height); const b = bg.getContext('2d', { alpha: false }); b.scale(sx, sy);
                let g = b.createLinearGradient(0, 0, 0, 540); g.addColorStop(0, '#a9cbd0'); g.addColorStop(.55, '#dce8e0'); g.addColorStop(1, '#f7e6df'); b.fillStyle = g; b.fillRect(0, 0, W, 540); g = b.createRadialGradient(W * .26, 70, 0, W * .26, 70, 190 * Math.sqrt(wide)); g.addColorStop(0, 'rgba(255,252,238,.85)'); g.addColorStop(1, 'rgba(255,250,235,0)'); b.fillStyle = g; b.fillRect(0, 0, W, 540);
                (function grow(px, py, a, w, l, d) { const n = d ? 9 : Math.round(9 * wide); let cx = px, cy = py; const pts = [[px, py, w]]; for (let i = 0; i < n; i++) { a += (r() - .5) * .34 + (d ? -.02 : .015 - (a - Math.PI) * .12); cx += Math.cos(a) * l / n; cy += Math.sin(a) * l / n; pts.push([cx, cy, w * (1 - (i + 1) / n * .62)]); if (d < 3 && i > 1 && r() < (d ? .3 : .55)) grow(cx, cy, a + (r() < .5 ? -1 : 1) * (.45 + r() * .5), w * (1 - i / n * .6) * .55, Math.min(l * .5, 145), d + 1); if (d > 0 && r() < .62) buds.push([cx, cy, r() * TAU, .7 + r() * .55, r()]); } twigs.push(pts); buds.push([cx, cy, r() * TAU, .8 + r() * .5, r()]); })(W + X, Y, Math.PI + .1, 11, long, 0);
                buds.sort((a, c) => c[0] - a[0]); wood = sheet(cv.width, Math.round(cv.height * .62)); const o = wood.getContext('2d'); o.scale(sx, sy); o.lineCap = 'round'; for (const tw of twigs) for (let i = 1; i < tw.length; i++) { const [a, c, w] = tw[i], [e, d] = tw[i - 1]; o.strokeStyle = '#4b332c'; o.lineWidth = w; o.beginPath(); o.moveTo(e, d); o.lineTo(a, c); o.stroke(); o.strokeStyle = 'rgba(178,140,120,.5)'; o.lineWidth = w * .28; o.beginPath(); o.moveTo(e - w * .1, d - w * .24); o.lineTo(a - w * .1, c - w * .24); o.stroke(); }
            },
            draw(t, p, o, G) {
                const W = G.W; x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.drawImage(bg, 0, 0); x.setTransform(cv.width / W, 0, 0, cv.height / 540, 0, 0); x.save(); x.translate(W + X, Y); x.rotate((Math.sin(t * .8) * .012 + o * .03 * Math.sin(t * 9)) * Math.min(1, 285 / W)); x.translate(-W - X, -Y); x.drawImage(wood, 0, 0, W, 540 * wood.height / cv.height);
                buds.forEach(([a, b, k, z, h], i) => { const f = ease(clamp((p * 1.15 - (i / buds.length) * .9) * 5 + (h < .3 ? .9 : .12))) * (1 - ease(clamp(o * 2.2 - h * .8))); if (f < .04) return; const s = 112 / 3.8 * z; x.save(); x.translate(a, b); x.rotate(k + Math.sin(t + i) * .05); if (f < .12) x.globalAlpha = f / .12; x.drawImage(flower[Math.round(f * STEPS)], -s / 2, -s / 2, s, s); x.restore(); }); x.restore();
                const few = Math.round(clamp(W / 270 * 11, 9, 26)); fall.forEach(([a, b, z, k, v], i) => { const idle = i < few; if (!idle && o <= 0) return; let px, py, s = 11 * z, al = 1; if (idle) { const u = (b + t * v * .28) % 1; px = a * (W + 30) - u * 60 + Math.sin(t * 1.1 + k) * 14; py = u * 570 - 15; } else { const u = o * 1.5 - b * .5; if (u <= 0 || u > 1) return; px = W + 60 - u * (W + 150) + a * 60; py = 40 + a * 460 + Math.sin(u * 6 + k) * 46; s = 26 * z; al = Math.min(1, u * 5); } x.save(); x.globalAlpha = al; x.translate(px, py); x.rotate(k + t * (idle ? .7 : 5)); x.scale(1, .45 + .55 * Math.abs(Math.sin(t * (idle ? 1.2 : 4) + k))); x.drawImage(loose, -s / 2, -s / 2, s, s); x.restore(); });
            },
        };
    }

    /* ── running it ── */
    const SCENES = { rain, shore, lantern, thread, blossom }, card = look === 'rain' || look === 'shore', host = document.createElement('div'); host.className = 'lk-scene'; host.setAttribute('aria-hidden', 'true'); gate.prepend(host);
    let cv, live = false, scene = null, raf = 0, last = 0, t = 20, p = 0, o = 0, vis = 0, off = 0, dead = false, q = Math.min(window.devicePixelRatio || 1, card ? 1.5 : 2), slow = 0, seen = 0, tries = 0; const G = { W: 270, f: 1, fy: 200, top: 0 }, vv = window.visualViewport;
    const want = () => clamp(parseFloat(form.style.getPropertyValue('--unlock-pct')) || 0), opened = () => form.classList.contains('unlocked');
    /* what is left of the screen above the keyboard */
    function room() { const h = gate.clientHeight, keys = vv && vv.scale < 1.05 && h - vv.height > 80; vis = keys ? vv.height : h; off = keys ? vv.offsetTop : 0; gate.style.setProperty('--vis', vis + 'px'); gate.style.setProperty('--vis-top', off + 'px'); }
    function fit(now) { const S = gate.clientHeight / 540 || 1, f = vis / S / 540 * (vis < 520 ? .8 : 1), k = now ? 1 : .16; G.f = mix(G.f, f, k); G.top = mix(G.top, off / S, k); G.fy = G.top + 200 * G.f; }
    function size() {
        const w = gate.clientWidth, h = gate.clientHeight; if (!w || !h || !scene || !live) return; room(); const a = Math.max(2, Math.round(w * q)), b = Math.max(2, Math.round(h * q)); G.W = w / h * 540; fit(true);
        if (cv.width !== a || cv.height !== b || !cv.sized) { cv.width = a; cv.height = b; cv.sized = true; scene.size(G); } still();
    }
    function begin() {
        if (dead) return; if (cv) cv.remove(); live = false; cv = document.createElement('canvas'); host.append(cv); const mine = cv; try { scene = SCENES[look](cv); } catch (e) { scene = null; }
        /* a busy graphics card may refuse for a moment: ask again a few times, over a still picture of the same place. The lock works the same all along. */
        const again = () => { if (cv !== mine) return; scene = null; live = false; mine.remove(); if (!dead && tries++ < 6) setTimeout(begin, 400 * tries); };
        cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); again(); }); if (!scene) { again(); return; }
        const go = () => { if (dead || cv !== mine || !scene) return; const r = scene.ready ? scene.ready() : 1; if (r < 0) { again(); return; } if (!r) { setTimeout(go, 40); return; } live = true; size(); host.classList.add('is-in'); requestAnimationFrame(() => mine.classList.add('is-live')); }; go();
    }
    const still = () => { if (scene && live) scene.draw(t, p, o, G); };
    function frame(ms) {
        if (dead) return; raf = requestAnimationFrame(frame); if (!live || document.hidden) { last = ms; return; }
        const busy = opened() || Math.abs(want() - p) > .003, gap = ms - last; if (!busy && gap < 24) return; // calm moments need no more than about thirty a second
        last = ms; const dt = Math.min(.05, gap / 1000); t += dt; const w = opened() ? 1 : want(); p += (w - p) * (1 - Math.exp(-dt * (opened() ? 14 : 6))); if (Math.abs(w - p) < .002) p = w; o = opened() ? Math.min(1, o + dt / 1.45) : 0; fit(); still();
        /* a phone that cannot keep up gets a slightly softer picture */
        if (gap < 400 && !busy) { slow += gap > 46 ? 1 : 0; if (++seen >= 45) { if (slow > 22 && q > .75) { q = Math.max(.75, q * .75); size(); } slow = seen = 0; } }
    }
    const onSize = () => { const h = gate.clientHeight, w = gate.clientWidth; if (live && (Math.round(w * q) !== cv.width || Math.round(h * q) !== cv.height)) size(); else { room(); if (calm) { fit(true); still(); } } };
    addEventListener('resize', onSize); if (vv) { vv.addEventListener('resize', onSize); vv.addEventListener('scroll', onSize); } let watch = null;
    room();
    /* the two heavy ones: a still picture of the place at once, and the moving one as soon as the browser has a free moment */
    if (card) { const pic = new Image(), src = `Assets/lock/still-${look}.webp`; pic.onload = () => { host.style.backgroundImage = `url("${src}")`; host.classList.add('is-in'); }; pic.src = src; if (window.requestIdleCallback) requestIdleCallback(begin, { timeout: 1200 }); else setTimeout(begin, 200); } else begin();
    if (calm) { watch = new MutationObserver(() => { p = opened() ? 1 : want(); still(); }); watch.observe(form, { attributes: true, attributeFilter: ['style', 'class'] }); } else raf = requestAnimationFrame(frame);
    return { look, info: () => ({ p, o, q, running: live, w: cv && cv.width, h: cv && cv.height, fy: G.fy, vis }), stop() { dead = true; cancelAnimationFrame(raf); removeEventListener('resize', onSize); if (vv) { vv.removeEventListener('resize', onSize); vv.removeEventListener('scroll', onSize); } if (watch) watch.disconnect(); if (scene && scene.free) scene.free(); scene = null; host.remove(); gate.style.removeProperty('--vis'); gate.style.removeProperty('--vis-top'); } };
};
