    /* ═══════════════════════════════════════════════════════════════
       Aura's cursor trail — WebGL fluid simulation (replaces the old
       canvas-2D colour-blob trail). Same Navier–Stokes-style solver
       approach as the "Fluid Cursor" component at
       https://cursify.ui-layouts.com/components/fluid-cursor, adapted
       to run as a plain module instead of a React hook, on its own
       canvas (a WebGL context can't share a canvas that already has a
       2D context, which the scene and trail canvases do), and
       gated so it only ever runs while the Aura theme is selected —
       laptop/desktop only, this is the heaviest visual effect on the
       page and the person specifically asked to keep effects like
       this off of phones. Entirely self-contained and defensively
       wrapped so a WebGL failure here can't take out the rest of the
       site. ═══════════════════════════════════════════════════════ */
    (function fluidAuraCursor() {
        try {
            const isDesktop = window.matchMedia &&
                window.matchMedia('(hover: hover) and (pointer: fine)').matches;
            const reduceMotion = window.matchMedia &&
                window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (!isDesktop || reduceMotion) return;

            const seasonalLayerEl = document.getElementById('seasonalLayer');
            if (!seasonalLayerEl) return;

            let canvas = null, sim = null, active = false;

            function ensureCanvas() {
                if (canvas) return canvas;
                canvas = document.createElement('canvas');
                canvas.id = 'fluidAuraCanvas';
                canvas.style.cssText = 'position:fixed;inset:0 0 auto;width:100%;height:100vh;height:100lvh;' +
                    'z-index:500;pointer-events:none;display:none;';
                document.body.appendChild(canvas);
                return canvas;
            }

            function start() {
                if (active) return;
                active = true;
                ensureCanvas();
                // Built in a free moment, so choosing Aura never stutters. It
                // draws only once the cursor moves.
                const build = () => { if (active && !sim) { canvas.style.display = 'block'; sim = createFluidSim(canvas); canvas.style.display = 'none'; window.OluAura = sim; } };
                if (!sim) (window.requestIdleCallback || ((f) => setTimeout(f, 60)))(build, { timeout: 900 });
            }
            function stop() {
                if (!active) return;
                active = false;
                if (sim) sim.pause();
                if (canvas) canvas.style.display = 'none';
            }

            function sync() { seasonalLayerEl.classList.contains('aura') ? start() : stop(); }
            const mo = new MutationObserver(sync);
            mo.observe(seasonalLayerEl, { attributes: true, attributeFilter: ['class'] });
            sync();

            document.addEventListener('visibilitychange', () => {
                if (!sim) return;
                if (document.hidden) sim.pause();
            });

            /* ───────────────── the solver itself ───────────────── */
            function createFluidSim(canvas) {
                // Soft purple/pink/blue palette matching the Aura
                // theme's own aurora gradient, instead of a fully
                // random rainbow — small jitter per splat so it still
                // feels alive rather than repeating three flat hues.
                const AURA_HUES = [0.78, 0.83, 0.90, 0.58, 0.63];
                // Rose, peach and gold take every other turn: move, stop,
                // move again and the colours change over.
                const WARM_HUES = [0.955, 0.985, 0.045, 0.085, 0.115];
                let hueIdx = 0, warm = true; // the first movement turns this to the first colours

                let config = {
                    // The colour is soft, so it does not need a sharp canvas: these
                    // numbers and the resting below are what keeps a laptop cool.
                    SIM_RESOLUTION: 96,
                    DYE_RESOLUTION: 440,
                    DENSITY_DISSIPATION: 3.2,
                    VELOCITY_DISSIPATION: 2,
                    PRESSURE: 0.1,
                    PRESSURE_ITERATIONS: 8,
                    CURL: 3,
                    SPLAT_RADIUS: 0.195, // softer edges on a coarser grid, so a touch smaller to start with
                    SPLAT_FORCE: 5200 * 96 / 128, // a coarser grid carries colour further, so push less: the trail stays its old size
                    SHADING: true,
                    COLOR_UPDATE_SPEED: 6,
                    BACK_COLOR: { r: 0, g: 0, b: 0 },
                    TRANSPARENT: true,
                };

                function pointerPrototype() {
                    this.id = -1; this.texcoordX = 0; this.texcoordY = 0;
                    this.prevTexcoordX = 0; this.prevTexcoordY = 0;
                    this.deltaX = 0; this.deltaY = 0; this.down = false;
                    this.moved = false; this.color = [0, 0, 0];
                }
                const pointer = new pointerPrototype();

                const params = { alpha: true, depth: false, stencil: false, antialias: false, preserveDrawingBuffer: false };
                let gl = canvas.getContext('webgl2', params);
                const isWebGL2 = !!gl;
                if (!isWebGL2) gl = canvas.getContext('webgl', params) || canvas.getContext('experimental-webgl', params);
                if (!gl) throw new Error('WebGL unavailable');

                let halfFloat, supportLinearFiltering;
                if (isWebGL2) {
                    gl.getExtension('EXT_color_buffer_float');
                    supportLinearFiltering = gl.getExtension('OES_texture_float_linear');
                } else {
                    halfFloat = gl.getExtension('OES_texture_half_float');
                    supportLinearFiltering = gl.getExtension('OES_texture_half_float_linear');
                }
                if (!supportLinearFiltering) { config.DYE_RESOLUTION = 256; config.SHADING = false; }

                gl.clearColor(0, 0, 0, 1);
                const halfFloatTexType = isWebGL2 ? gl.HALF_FLOAT : (halfFloat && halfFloat.HALF_FLOAT_OES);

                function getSupportedFormat(internalFormat, format, type) {
                    if (!supportRenderTextureFormat(internalFormat, format, type)) {
                        if (isWebGL2) {
                            if (internalFormat === gl.R16F) return getSupportedFormat(gl.RG16F, gl.RG, type);
                            if (internalFormat === gl.RG16F) return getSupportedFormat(gl.RGBA16F, gl.RGBA, type);
                        }
                        return null;
                    }
                    return { internalFormat, format };
                }
                function supportRenderTextureFormat(internalFormat, format, type) {
                    const texture = gl.createTexture();
                    gl.bindTexture(gl.TEXTURE_2D, texture);
                    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
                    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
                    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, 4, 4, 0, format, type, null);
                    const fbo = gl.createFramebuffer();
                    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
                    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
                    return gl.checkFramebufferStatus(gl.FRAMEBUFFER) == gl.FRAMEBUFFER_COMPLETE;
                }

                let formatRGBA, formatRG, formatR;
                if (isWebGL2) {
                    formatRGBA = getSupportedFormat(gl.RGBA16F, gl.RGBA, halfFloatTexType);
                    formatRG = getSupportedFormat(gl.RG16F, gl.RG, halfFloatTexType);
                    formatR = getSupportedFormat(gl.R16F, gl.RED, halfFloatTexType);
                } else {
                    formatRGBA = getSupportedFormat(gl.RGBA, gl.RGBA, halfFloatTexType);
                    formatRG = formatRGBA; formatR = formatRGBA;
                }

                class Material {
                    constructor(vertexShader, fragmentShaderSource) {
                        this.vertexShader = vertexShader;
                        this.fragmentShaderSource = fragmentShaderSource;
                        this.programs = []; this.activeProgram = null; this.uniforms = [];
                    }
                    setKeywords(keywords) {
                        let hash = 0;
                        for (let i = 0; i < keywords.length; i++) hash += hashCode(keywords[i]);
                        let program = this.programs[hash];
                        if (program == null) {
                            const fs = compileShader(gl.FRAGMENT_SHADER, this.fragmentShaderSource, keywords);
                            program = createProgram(this.vertexShader, fs);
                            this.programs[hash] = program;
                        }
                        if (program == this.activeProgram) return;
                        this.uniforms = getUniforms(program);
                        this.activeProgram = program;
                    }
                    bind() { gl.useProgram(this.activeProgram); }
                }
                class Program {
                    constructor(vertexShader, fragmentShader) {
                        this.uniforms = {};
                        this.program = createProgram(vertexShader, fragmentShader);
                        this.uniforms = getUniforms(this.program);
                    }
                    bind() { gl.useProgram(this.program); }
                }
                function createProgram(vs, fs) {
                    const program = gl.createProgram();
                    gl.attachShader(program, vs); gl.attachShader(program, fs);
                    gl.linkProgram(program);
                    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) console.warn(gl.getProgramInfoLog(program));
                    return program;
                }
                function getUniforms(program) {
                    const uniforms = [];
                    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
                    for (let i = 0; i < count; i++) {
                        const name = gl.getActiveUniform(program, i).name;
                        uniforms[name] = gl.getUniformLocation(program, name);
                    }
                    return uniforms;
                }
                function compileShader(type, source, keywords) {
                    source = addKeywords(source, keywords);
                    const shader = gl.createShader(type);
                    gl.shaderSource(shader, source);
                    gl.compileShader(shader);
                    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(shader));
                    return shader;
                }
                function addKeywords(source, keywords) {
                    if (!keywords) return source;
                    let s = '';
                    keywords.forEach(k => { s += '#define ' + k + '\n'; });
                    return s + source;
                }

                const baseVertexShader = compileShader(gl.VERTEX_SHADER, `
                    precision highp float;
                    attribute vec2 aPosition;
                    varying vec2 vUv, vL, vR, vT, vB;
                    uniform vec2 texelSize;
                    void main () {
                        vUv = aPosition * 0.5 + 0.5;
                        vL = vUv - vec2(texelSize.x, 0.0); vR = vUv + vec2(texelSize.x, 0.0);
                        vT = vUv + vec2(0.0, texelSize.y); vB = vUv - vec2(0.0, texelSize.y);
                        gl_Position = vec4(aPosition, 0.0, 1.0);
                    }`);
                const copyShader = compileShader(gl.FRAGMENT_SHADER, `
                    precision mediump float; varying highp vec2 vUv; uniform sampler2D uTexture;
                    void main () { gl_FragColor = texture2D(uTexture, vUv); }`);
                const clearShader = compileShader(gl.FRAGMENT_SHADER, `
                    precision mediump float; varying highp vec2 vUv; uniform sampler2D uTexture; uniform float value;
                    void main () { gl_FragColor = value * texture2D(uTexture, vUv); }`);
                const displayShaderSource = `
                    precision highp float; precision highp sampler2D;
                    varying vec2 vUv, vL, vR, vT, vB;
                    uniform sampler2D uTexture; uniform vec2 texelSize;
                    void main () {
                        vec3 c = texture2D(uTexture, vUv).rgb;
                        #ifdef SHADING
                        vec3 lc = texture2D(uTexture, vL).rgb; vec3 rc = texture2D(uTexture, vR).rgb;
                        vec3 tc = texture2D(uTexture, vT).rgb; vec3 bc = texture2D(uTexture, vB).rgb;
                        float dx = length(rc) - length(lc); float dy = length(tc) - length(bc);
                        vec3 n = normalize(vec3(dx, dy, length(texelSize)));
                        vec3 l = vec3(0.0, 0.0, 1.0);
                        float diffuse = clamp(dot(n, l) + 0.7, 0.7, 1.0);
                        c *= diffuse;
                        #endif
                        float a = max(c.r, max(c.g, c.b));
                        gl_FragColor = vec4(c, a);
                    }`;
                const splatShader = compileShader(gl.FRAGMENT_SHADER, `
                    precision highp float; precision highp sampler2D;
                    varying vec2 vUv; uniform sampler2D uTarget; uniform float aspectRatio;
                    uniform vec3 color; uniform vec2 point; uniform float radius;
                    void main () {
                        vec2 p = vUv - point.xy; p.x *= aspectRatio;
                        vec3 splat = exp(-dot(p, p) / radius) * color;
                        vec3 base = texture2D(uTarget, vUv).xyz;
                        gl_FragColor = vec4(base + splat, 1.0);
                    }`);
                const advectionShader = compileShader(gl.FRAGMENT_SHADER, `
                    precision highp float; precision highp sampler2D;
                    varying vec2 vUv; uniform sampler2D uVelocity; uniform sampler2D uSource;
                    uniform vec2 texelSize; uniform vec2 dyeTexelSize; uniform float dt; uniform float dissipation;
                    vec4 bilerp (sampler2D sam, vec2 uv, vec2 tsize) {
                        vec2 st = uv / tsize - 0.5; vec2 iuv = floor(st); vec2 fuv = fract(st);
                        vec4 a = texture2D(sam, (iuv + vec2(0.5, 0.5)) * tsize);
                        vec4 b = texture2D(sam, (iuv + vec2(1.5, 0.5)) * tsize);
                        vec4 c = texture2D(sam, (iuv + vec2(0.5, 1.5)) * tsize);
                        vec4 d = texture2D(sam, (iuv + vec2(1.5, 1.5)) * tsize);
                        return mix(mix(a, b, fuv.x), mix(c, d, fuv.x), fuv.y);
                    }
                    void main () {
                        #ifdef MANUAL_FILTERING
                        vec2 coord = vUv - dt * bilerp(uVelocity, vUv, texelSize).xy * texelSize;
                        vec4 result = bilerp(uSource, coord, dyeTexelSize);
                        #else
                        vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * texelSize;
                        vec4 result = texture2D(uSource, coord);
                        #endif
                        float decay = 1.0 + dissipation * dt;
                        gl_FragColor = result / decay;
                    }`, supportLinearFiltering ? null : ['MANUAL_FILTERING']);
                const divergenceShader = compileShader(gl.FRAGMENT_SHADER, `
                    precision mediump float; precision mediump sampler2D;
                    varying highp vec2 vUv, vL, vR, vT, vB; uniform sampler2D uVelocity;
                    void main () {
                        float L = texture2D(uVelocity, vL).x; float R = texture2D(uVelocity, vR).x;
                        float T = texture2D(uVelocity, vT).y; float B = texture2D(uVelocity, vB).y;
                        vec2 C = texture2D(uVelocity, vUv).xy;
                        if (vL.x < 0.0) L = -C.x; if (vR.x > 1.0) R = -C.x;
                        if (vT.y > 1.0) T = -C.y; if (vB.y < 0.0) B = -C.y;
                        float div = 0.5 * (R - L + T - B);
                        gl_FragColor = vec4(div, 0.0, 0.0, 1.0);
                    }`);
                const curlShader = compileShader(gl.FRAGMENT_SHADER, `
                    precision mediump float; precision mediump sampler2D;
                    varying highp vec2 vUv, vL, vR, vT, vB; uniform sampler2D uVelocity;
                    void main () {
                        float L = texture2D(uVelocity, vL).y; float R = texture2D(uVelocity, vR).y;
                        float T = texture2D(uVelocity, vT).x; float B = texture2D(uVelocity, vB).x;
                        float vorticity = R - L - T + B;
                        gl_FragColor = vec4(0.5 * vorticity, 0.0, 0.0, 1.0);
                    }`);
                const vorticityShader = compileShader(gl.FRAGMENT_SHADER, `
                    precision highp float; precision highp sampler2D;
                    varying vec2 vUv, vL, vR, vT, vB; uniform sampler2D uVelocity; uniform sampler2D uCurl;
                    uniform float curl; uniform float dt;
                    void main () {
                        float L = texture2D(uCurl, vL).x; float R = texture2D(uCurl, vR).x;
                        float T = texture2D(uCurl, vT).x; float B = texture2D(uCurl, vB).x;
                        float C = texture2D(uCurl, vUv).x;
                        vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
                        force /= length(force) + 0.0001; force *= curl * C; force.y *= -1.0;
                        vec2 velocity = texture2D(uVelocity, vUv).xy;
                        velocity += force * dt;
                        velocity = min(max(velocity, -1000.0), 1000.0);
                        gl_FragColor = vec4(velocity, 0.0, 1.0);
                    }`);
                const pressureShader = compileShader(gl.FRAGMENT_SHADER, `
                    precision mediump float; precision mediump sampler2D;
                    varying highp vec2 vUv, vL, vR, vT, vB; uniform sampler2D uPressure; uniform sampler2D uDivergence;
                    void main () {
                        float L = texture2D(uPressure, vL).x; float R = texture2D(uPressure, vR).x;
                        float T = texture2D(uPressure, vT).x; float B = texture2D(uPressure, vB).x;
                        float divergence = texture2D(uDivergence, vUv).x;
                        float pressure = (L + R + B + T - divergence) * 0.25;
                        gl_FragColor = vec4(pressure, 0.0, 0.0, 1.0);
                    }`);
                const gradientSubtractShader = compileShader(gl.FRAGMENT_SHADER, `
                    precision mediump float; precision mediump sampler2D;
                    varying highp vec2 vUv, vL, vR, vT, vB; uniform sampler2D uPressure; uniform sampler2D uVelocity;
                    void main () {
                        float L = texture2D(uPressure, vL).x; float R = texture2D(uPressure, vR).x;
                        float T = texture2D(uPressure, vT).x; float B = texture2D(uPressure, vB).x;
                        vec2 velocity = texture2D(uVelocity, vUv).xy;
                        velocity.xy -= vec2(R - L, T - B);
                        gl_FragColor = vec4(velocity, 0.0, 1.0);
                    }`);

                const blit = (() => {
                    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
                    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
                    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
                    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
                    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
                    gl.enableVertexAttribArray(0);
                    return (target) => {
                        if (target == null) { gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
                        else { gl.viewport(0, 0, target.width, target.height); gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo); }
                        gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
                    };
                })();

                let dye, velocity, divergence, curl, pressure;
                const copyProgram = new Program(baseVertexShader, copyShader);
                const clearProgram = new Program(baseVertexShader, clearShader);
                const splatProgram = new Program(baseVertexShader, splatShader);
                const advectionProgram = new Program(baseVertexShader, advectionShader);
                const divergenceProgram = new Program(baseVertexShader, divergenceShader);
                const curlProgram = new Program(baseVertexShader, curlShader);
                const vorticityProgram = new Program(baseVertexShader, vorticityShader);
                const pressureProgram = new Program(baseVertexShader, pressureShader);
                const gradienSubtractProgram = new Program(baseVertexShader, gradientSubtractShader);
                const displayMaterial = new Material(baseVertexShader, displayShaderSource);

                function createFBO(w, h, internalFormat, format, type, param) {
                    gl.activeTexture(gl.TEXTURE0);
                    const texture = gl.createTexture();
                    gl.bindTexture(gl.TEXTURE_2D, texture);
                    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, param);
                    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, param);
                    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
                    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
                    gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, w, h, 0, format, type, null);
                    const fbo = gl.createFramebuffer();
                    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
                    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
                    gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT);
                    return { texture, fbo, width: w, height: h, texelSizeX: 1 / w, texelSizeY: 1 / h,
                        attach(id) { gl.activeTexture(gl.TEXTURE0 + id); gl.bindTexture(gl.TEXTURE_2D, texture); return id; } };
                }
                function createDoubleFBO(w, h, internalFormat, format, type, param) {
                    let fbo1 = createFBO(w, h, internalFormat, format, type, param);
                    let fbo2 = createFBO(w, h, internalFormat, format, type, param);
                    return { width: w, height: h, texelSizeX: fbo1.texelSizeX, texelSizeY: fbo1.texelSizeY,
                        get read() { return fbo1; }, set read(v) { fbo1 = v; },
                        get write() { return fbo2; }, set write(v) { fbo2 = v; },
                        swap() { const t = fbo1; fbo1 = fbo2; fbo2 = t; } };
                }
                function resizeFBO(target, w, h, internalFormat, format, type, param) {
                    const newFBO = createFBO(w, h, internalFormat, format, type, param);
                    copyProgram.bind();
                    gl.uniform1i(copyProgram.uniforms.uTexture, target.attach(0));
                    blit(newFBO);
                    return newFBO;
                }
                function resizeDoubleFBO(target, w, h, internalFormat, format, type, param) {
                    if (target.width == w && target.height == h) return target;
                    target.read = resizeFBO(target.read, w, h, internalFormat, format, type, param);
                    target.write = createFBO(w, h, internalFormat, format, type, param);
                    target.width = w; target.height = h;
                    target.texelSizeX = 1 / w; target.texelSizeY = 1 / h;
                    return target;
                }

                function getResolution(resolution) {
                    let aspectRatio = gl.drawingBufferWidth / gl.drawingBufferHeight;
                    if (aspectRatio < 1) aspectRatio = 1 / aspectRatio;
                    const min = Math.round(resolution), max = Math.round(resolution * aspectRatio);
                    return gl.drawingBufferWidth > gl.drawingBufferHeight ? { width: max, height: min } : { width: min, height: max };
                }
                function initFramebuffers() {
                    const simRes = getResolution(config.SIM_RESOLUTION);
                    const dyeRes = getResolution(config.DYE_RESOLUTION);
                    const texType = halfFloatTexType;
                    const filtering = supportLinearFiltering ? gl.LINEAR : gl.NEAREST;
                    gl.disable(gl.BLEND);
                    dye = dye == null
                        ? createDoubleFBO(dyeRes.width, dyeRes.height, formatRGBA.internalFormat, formatRGBA.format, texType, filtering)
                        : resizeDoubleFBO(dye, dyeRes.width, dyeRes.height, formatRGBA.internalFormat, formatRGBA.format, texType, filtering);
                    velocity = velocity == null
                        ? createDoubleFBO(simRes.width, simRes.height, formatRG.internalFormat, formatRG.format, texType, filtering)
                        : resizeDoubleFBO(velocity, simRes.width, simRes.height, formatRG.internalFormat, formatRG.format, texType, filtering);
                    divergence = createFBO(simRes.width, simRes.height, formatR.internalFormat, formatR.format, texType, gl.NEAREST);
                    curl = createFBO(simRes.width, simRes.height, formatR.internalFormat, formatR.format, texType, gl.NEAREST);
                    pressure = createDoubleFBO(simRes.width, simRes.height, formatR.internalFormat, formatR.format, texType, gl.NEAREST);
                }

                function updateKeywords() {
                    const kw = [];
                    if (config.SHADING) kw.push('SHADING');
                    displayMaterial.setKeywords(kw);
                }
                updateKeywords();
                initFramebuffers();

                const SHARP = Math.min(window.devicePixelRatio || 1, .75);
                let raf = 0, lastUpdateTime = Date.now(), colorUpdateTimer = 0, lastMove = 0, lastDraw = 0;
                const FADED = 1900, STOPPED = 320; // ms: when the last colour is gone; what counts as having stopped

                function scaleByPixelRatio(input) { return Math.max(1, Math.floor(input * SHARP)); }
                function resizeCanvasIfNeeded() {
                    const width = scaleByPixelRatio(canvas.clientWidth), height = scaleByPixelRatio(canvas.clientHeight);
                    if (canvas.width != width || canvas.height != height) { canvas.width = width; canvas.height = height; return true; }
                    return false;
                }
                function calcDeltaTime() {
                    const now = Date.now();
                    let dt = (now - lastUpdateTime) / 1000;
                    dt = Math.min(dt, 0.0166666);
                    lastUpdateTime = now;
                    return dt;
                }
                function generateColor() {
                    // Cycle gently through the aura palette rather than
                    // pure random hue, and keep it soft (not neon).
                    hueIdx = (hueIdx + (0.15 + Math.random() * 0.25)) % AURA_HUES.length;
                    const h = (warm ? WARM_HUES : AURA_HUES)[Math.floor(hueIdx)] + (Math.random() * 0.04 - 0.02) * (warm ? .4 : 1);
                    const c = HSVtoRGB((h + 1) % 1, warm ? 0.6 : 0.65, 1.0);
                    c.r *= 0.16; c.g *= 0.16; c.b *= 0.16;
                    return c;
                }
                function HSVtoRGB(h, s, v) {
                    let r, g, b;
                    const i = Math.floor(h * 6), f = h * 6 - i;
                    const p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
                    switch (i % 6) {
                        case 0: r = v; g = t; b = p; break;
                        case 1: r = q; g = v; b = p; break;
                        case 2: r = p; g = v; b = t; break;
                        case 3: r = p; g = q; b = v; break;
                        case 4: r = t; g = p; b = v; break;
                        case 5: r = v; g = p; b = q; break;
                    }
                    return { r, g, b };
                }
                function correctRadius(radius) {
                    const aspectRatio = canvas.width / canvas.height;
                    if (aspectRatio > 1) radius *= aspectRatio;
                    return radius;
                }
                function splat(x, y, dx, dy, color) {
                    splatProgram.bind();
                    gl.uniform1i(splatProgram.uniforms.uTarget, velocity.read.attach(0));
                    gl.uniform1f(splatProgram.uniforms.aspectRatio, canvas.width / canvas.height);
                    gl.uniform2f(splatProgram.uniforms.point, x, y);
                    gl.uniform3f(splatProgram.uniforms.color, dx, dy, 0.0);
                    gl.uniform1f(splatProgram.uniforms.radius, correctRadius(config.SPLAT_RADIUS / 100));
                    blit(velocity.write); velocity.swap();
                    gl.uniform1i(splatProgram.uniforms.uTarget, dye.read.attach(0));
                    gl.uniform3f(splatProgram.uniforms.color, color.r, color.g, color.b);
                    blit(dye.write); dye.swap();
                }
                function splatPointer(p) {
                    splat(p.texcoordX, p.texcoordY, p.deltaX * config.SPLAT_FORCE, p.deltaY * config.SPLAT_FORCE, p.color);
                }

                function step(dt) {
                    gl.disable(gl.BLEND);
                    curlProgram.bind();
                    gl.uniform2f(curlProgram.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
                    gl.uniform1i(curlProgram.uniforms.uVelocity, velocity.read.attach(0));
                    blit(curl);
                    vorticityProgram.bind();
                    gl.uniform2f(vorticityProgram.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
                    gl.uniform1i(vorticityProgram.uniforms.uVelocity, velocity.read.attach(0));
                    gl.uniform1i(vorticityProgram.uniforms.uCurl, curl.attach(1));
                    gl.uniform1f(vorticityProgram.uniforms.curl, config.CURL);
                    gl.uniform1f(vorticityProgram.uniforms.dt, dt);
                    blit(velocity.write); velocity.swap();
                    divergenceProgram.bind();
                    gl.uniform2f(divergenceProgram.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
                    gl.uniform1i(divergenceProgram.uniforms.uVelocity, velocity.read.attach(0));
                    blit(divergence);
                    clearProgram.bind();
                    gl.uniform1i(clearProgram.uniforms.uTexture, pressure.read.attach(0));
                    gl.uniform1f(clearProgram.uniforms.value, config.PRESSURE);
                    blit(pressure.write); pressure.swap();
                    pressureProgram.bind();
                    gl.uniform2f(pressureProgram.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
                    gl.uniform1i(pressureProgram.uniforms.uDivergence, divergence.attach(0));
                    for (let i = 0; i < config.PRESSURE_ITERATIONS; i++) {
                        gl.uniform1i(pressureProgram.uniforms.uPressure, pressure.read.attach(1));
                        blit(pressure.write); pressure.swap();
                    }
                    gradienSubtractProgram.bind();
                    gl.uniform2f(gradienSubtractProgram.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
                    gl.uniform1i(gradienSubtractProgram.uniforms.uPressure, pressure.read.attach(0));
                    gl.uniform1i(gradienSubtractProgram.uniforms.uVelocity, velocity.read.attach(1));
                    blit(velocity.write); velocity.swap();
                    advectionProgram.bind();
                    gl.uniform2f(advectionProgram.uniforms.texelSize, velocity.texelSizeX, velocity.texelSizeY);
                    if (!supportLinearFiltering) gl.uniform2f(advectionProgram.uniforms.dyeTexelSize, velocity.texelSizeX, velocity.texelSizeY);
                    const velocityId = velocity.read.attach(0);
                    gl.uniform1i(advectionProgram.uniforms.uVelocity, velocityId);
                    gl.uniform1i(advectionProgram.uniforms.uSource, velocityId);
                    gl.uniform1f(advectionProgram.uniforms.dt, dt);
                    gl.uniform1f(advectionProgram.uniforms.dissipation, config.VELOCITY_DISSIPATION);
                    blit(velocity.write); velocity.swap();
                    if (!supportLinearFiltering) gl.uniform2f(advectionProgram.uniforms.dyeTexelSize, dye.texelSizeX, dye.texelSizeY);
                    gl.uniform1i(advectionProgram.uniforms.uVelocity, velocity.read.attach(0));
                    gl.uniform1i(advectionProgram.uniforms.uSource, dye.read.attach(1));
                    gl.uniform1f(advectionProgram.uniforms.dissipation, config.DENSITY_DISSIPATION);
                    blit(dye.write); dye.swap();
                }
                function render() {
                    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
                    gl.enable(gl.BLEND);
                    displayMaterial.bind();
                    if (config.SHADING) gl.uniform2f(displayMaterial.uniforms.texelSize, 1 / gl.drawingBufferWidth, 1 / gl.drawingBufferHeight);
                    gl.uniform1i(displayMaterial.uniforms.uTexture, dye.read.attach(0));
                    blit(null);
                }
                function updateColors(dt) {
                    colorUpdateTimer += dt * config.COLOR_UPDATE_SPEED;
                    if (colorUpdateTimer >= 1) { colorUpdateTimer = colorUpdateTimer % 1; pointer.color = generateColor(); }
                }
                function update(now) {
                    // nothing has moved and the colour has faded: rest
                    if (now - lastMove > FADED) { sleep(); return; }
                    raf = requestAnimationFrame(update);
                    if (now - lastDraw < 14) return; // 60 a second is plenty on a faster screen
                    lastDraw = now;
                    const dt = calcDeltaTime();
                    if (resizeCanvasIfNeeded()) initFramebuffers();
                    updateColors(dt);
                    if (pointer.moved) { pointer.moved = false; splatPointer(pointer); }
                    step(dt);
                    render();
                }
                function wipe() {
                    if (!dye) return;
                    gl.disable(gl.BLEND);
                    clearProgram.bind();
                    gl.uniform1f(clearProgram.uniforms.value, 0);
                    for (const target of [dye, velocity]) {
                        gl.uniform1i(clearProgram.uniforms.uTexture, target.read.attach(0));
                        blit(target.write); target.swap();
                    }
                }
                function sleep() {
                    if (raf) cancelAnimationFrame(raf);
                    raf = 0;
                    wipe();
                    canvas.style.display = 'none';
                }

                function updatePointerDown(posX, posY) {
                    pointer.down = true; pointer.moved = false;
                    pointer.texcoordX = posX / canvas.width; pointer.texcoordY = 1 - posY / canvas.height;
                    pointer.prevTexcoordX = pointer.texcoordX; pointer.prevTexcoordY = pointer.texcoordY;
                    pointer.deltaX = 0; pointer.deltaY = 0; pointer.color = generateColor();
                }
                function updatePointerMove(posX, posY) {
                    pointer.prevTexcoordX = pointer.texcoordX; pointer.prevTexcoordY = pointer.texcoordY;
                    pointer.texcoordX = posX / canvas.width; pointer.texcoordY = 1 - posY / canvas.height;
                    pointer.deltaX = correctDeltaX(pointer.texcoordX - pointer.prevTexcoordX);
                    pointer.deltaY = correctDeltaY(pointer.texcoordY - pointer.prevTexcoordY);
                    pointer.moved = Math.abs(pointer.deltaX) > 0 || Math.abs(pointer.deltaY) > 0;
                }
                function correctDeltaX(delta) { const a = canvas.width / canvas.height; return a < 1 ? delta * a : delta; }
                function correctDeltaY(delta) { const a = canvas.width / canvas.height; return a > 1 ? delta / a : delta; }
                function hashCode(s) {
                    if (!s.length) return 0;
                    let hash = 0;
                    for (let i = 0; i < s.length; i++) { hash = (hash << 5) - hash + s.charCodeAt(i); hash |= 0; }
                    return hash;
                }

                // Gate every listener on `active` — this module's own
                // start()/stop() toggles that, so these only ever feed
                // the sim while the Aura theme is actually selected.
                function onMove(clientX, clientY) {
                    if (!active || document.body.classList.contains('gm-playing') || document.body.classList.contains('doodle-drawing')) return;
                    const now = performance.now();
                    const x = clientX * SHARP, y = clientY * SHARP;
                    if (now - lastMove > STOPPED) {
                        warm = !warm;
                        pointer.color = generateColor();
                        colorUpdateTimer = 0;
                        // start from here, not with a jump from where it last stood
                        pointer.texcoordX = x / canvas.width; pointer.texcoordY = 1 - y / canvas.height;
                    }
                    lastMove = now;
                    if (!raf) {
                        canvas.style.display = 'block';
                        lastUpdateTime = Date.now();
                        raf = requestAnimationFrame(update);
                    }
                    updatePointerMove(x, y);
                }
                function onDown(clientX, clientY) {
                    if (!active || !raf) return;
                    updatePointerDown(clientX * SHARP, clientY * SHARP);
                }
                window.addEventListener('pointermove', (e) => onMove(e.clientX, e.clientY), { passive: true });
                window.addEventListener('pointerdown', (e) => onDown(e.clientX, e.clientY), { passive: true });

                return {
                    pause: sleep, // wipes the colour too, so coming back starts fresh
                    info: () => ({ running: !!raf, warm, w: canvas.width, h: canvas.height }),
                };
            }
        } catch (err) {
            console.error('Fluid aura cursor failed to initialize (core site unaffected):', err);
        }
    })();

    /* ═══════════════════════════════════════════════════════════════
       Desktop-only visual flourishes. Everything in this block is
       gated behind (hover: hover) and (pointer: fine) — the real way
       to detect "has a mouse", since screen width alone doesn't (a
       narrow browser window on a desktop still has a mouse; a large
       tablet doesn't) — and behind prefers-reduced-motion, and every
       piece is independently wrapped so one failing can't take out
       the others or the core site. ═══════════════════════════════ */
    (function desktopFlourishes() {
        try {
            const isDesktop = window.matchMedia &&
                window.matchMedia('(hover: hover) and (pointer: fine)').matches;
            const reduceMotion = window.matchMedia &&
                window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (!isDesktop || reduceMotion) return;

            /* ── Title write-on: the hero title reveals left-to-right
               once on load, like it's being written. A true per-letter
               ink-stroke animation isn't practical for arbitrary,
               user-editable text (that needs each glyph traced as an
               SVG path, which only works for a fixed, known string) —
               this is a clip-path wipe instead, which reads the same
               way at a glance and works for whatever the title says. ── */
            (function titleWriteOn() {
                try {
                    const h1 = document.getElementById('siteTitle');
                    if (!h1) return;
                    h1.style.clipPath = 'inset(0 100% 0 0)';
                    h1.style.transition = 'clip-path 1.6s cubic-bezier(.65,0,.35,1)';
                    requestAnimationFrame(() => requestAnimationFrame(() => {
                        h1.style.clipPath = 'inset(0 0% 0 0)';
                    }));
                    h1.addEventListener('transitionend', function done(e) {
                        if (e.propertyName !== 'clip-path') return;
                        h1.style.transition = '';
                        h1.style.clipPath = '';
                        h1.removeEventListener('transitionend', done);
                    });
                } catch (err) { console.error('Title write-on failed:', err); }
            })();

            /* Physics-based blossom petals used to replace the plain
               CSS-keyframe ones with a canvas simulation on desktop.
               Removed entirely — drawn as flat solid-color ellipses,
               they looked noticeably less authentic than the plain CSS
               petals (which have the soft pink gradient, glow, and
               teardrop shape below), and weren't wanted anyway. Cherry
               blossom now always uses the same simple, no-physics
               falling-span approach as autumn drizzle, on both desktop
               and mobile. */
        } catch (err) {
            console.error('Desktop flourishes failed to initialize (core site unaffected):', err);
        }
    })();

    /* ─── Floating nav dock: wires each button to the existing,
       already-functional toggle it mirrors. Nothing here reimplements
       app logic — it only calls .click() on real buttons — so it
       can't get out of sync with app state. Fully wrapped so a
       failure here can never affect the rest of the site. */
    (function() {
        try {
            const dock = document.getElementById('navDock');
            if (!dock) return;
            const byId = (id) => document.getElementById(id);
            // Home: also close whatever section is currently open, then
            // scroll up — clicking each wall's own (already-wired) close
            // button rather than reaching into app internals. Closing an
            // already-closed wall is a harmless no-op.
            byId('navDockHome')?.addEventListener('click', () => {
                byId('notesCloseBtn')?.click();
                byId('doodlesCloseBtn')?.click();
                document.querySelector('.extras-close')?.click();
                const chatPanelNow = byId('chatPanel');
                if (chatPanelNow && !chatPanelNow.classList.contains('hidden')) byId('chatPanelClose')?.click();
                window.scrollTo({ top: 0, behavior: 'smooth' });
            });
            // Doodles / Games / Chat: the app's own toggle buttons only
            // ever *open* their section (openExtra() / openLittleThing()
            // always show, never close), so a naive proxy can't close
            // anything back up. The dock instead checks whether that
            // section is currently open and, if so, clicks its real
            // close control (and returns to home) instead of re-opening
            // it — giving "tap again to close" behavior the underlying
            // buttons don't have on their own.
            const doodlesDockBtn = byId('navDockDoodles');
            doodlesDockBtn?.addEventListener('click', () => {
                const wall = byId('doodlesWall');
                if (wall && !wall.classList.contains('hidden')) {
                    byId('doodlesCloseBtn')?.click();
                } else {
                    byId('doodlesToggleBtn')?.click();
                }
            });

            const gamesDockBtn = byId('navDockGames');
            gamesDockBtn?.addEventListener('click', () => {
                const wall = byId('gamesWall');
                if (wall && !wall.classList.contains('hidden')) {
                    wall.querySelector('.extras-close')?.click();
                } else {
                    byId('gamesToggleBtn')?.click();
                }
            });

            // Chat's floating button is drag-enabled and only listens
            // for pointerdown/pointerup (to tell a tap from a drag) —
            // it has no 'click' listener at all, so .click() is a
            // no-op on it. Opening dispatches a zero-movement
            // pointerdown+pointerup pair through that same tap path;
            // closing uses the chat panel's own real close button
            // instead of relying on re-tapping the fab, since that's
            // the more reliably wired path back to closed.
            const chatDockBtn = byId('navDockChat');
            const chatFab = byId('chatFabBtn');
            const chatPanelEl = byId('chatPanel');
            chatDockBtn?.addEventListener('click', () => {
                if (!chatFab || !chatPanelEl) return;
                if (!chatPanelEl.classList.contains('hidden')) {
                    byId('chatPanelClose')?.click();
                    return;
                }
                const r = chatFab.getBoundingClientRect();
                const x = r.left + r.width / 2,
                    y = r.top + r.height / 2;
                const base = { bubbles: true, cancelable: true, pointerId: -1, clientX: x, clientY: y };
                try {
                    chatFab.dispatchEvent(new PointerEvent('pointerdown', base));
                    chatFab.dispatchEvent(new PointerEvent('pointerup', base));
                } catch (err) {
                    chatFab.click();
                }
            });

            /* ─── "More" popover ─── */
            const moreBtn = byId('navDockMore');
            const morePopover = byId('navDockMorePopover');
            const closeMore = () => {
                if (!morePopover) return;
                morePopover.classList.add('hidden');
                moreBtn?.setAttribute('aria-expanded', 'false');
            };
            const openMore = () => {
                if (!morePopover) return;
                morePopover.classList.remove('hidden');
                moreBtn?.setAttribute('aria-expanded', 'true');
            };
            moreBtn?.addEventListener('click', (e) => {
                e.stopPropagation();
                if (morePopover?.classList.contains('hidden')) { openMore(); moveIndicator(moreBtn); }
                else { closeMore(); updateActive(); }
            });
            document.addEventListener('click', (e) => {
                if (morePopover && !morePopover.classList.contains('hidden') && !dock.contains(e.target)) closeMore();
            });
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape') closeMore();
            });
            const moreProxy = (dockBtnId, targetId) => {
                const dockBtn = byId(dockBtnId), target = byId(targetId);
                if (!dockBtn || !target) return;
                dockBtn.addEventListener('click', () => { target.click();
                    closeMore(); });
            };
            moreProxy('navDockMoreMood', 'moodsToggleBtn');
            moreProxy('navDockMoreNotes', 'notesToggleBtn');
            byId('navDockMoreTheme')?.addEventListener('click', () => { closeMore(); window.openSettings?.('settingsSeasons'); });
            byId('navDockMoreSettings')?.addEventListener('click', () => { closeMore(); window.openSettings?.(); });
            moreProxy('navDockMoreWand', 'magicWandToggleBtn');
            moreProxy('navDockMoreFight', 'breakGlassBtn');
            (function () { const g = byId('navDockMoreGallery'); if (g) g.addEventListener('click', () => { closeMore(); window.location.href = 'castle.html?v=1'; }); })();
            (function () { const a = document.getElementById('asciiPortraitBtn'); if (a) a.addEventListener('click', () => { window.location.href = 'ascii-portrait.html?v=1'; }); })();

            /* ─── Sliding selection indicator ───
               Measures the target button's own box and moves a pill
               behind it — pure visual feedback, reads state, never
               sets it. */
            const indicator = byId('navDockIndicator');
            function moveIndicator(btn) {
                if (!indicator || !btn) return;
                indicator.style.width = btn.offsetWidth + 'px';
                indicator.style.transform = `translateX(${btn.offsetLeft - 6}px)`;
                indicator.classList.add('show');
            }
            dock.querySelectorAll('.nav-dock-btn').forEach(btn => {
                btn.addEventListener('click', () => moveIndicator(btn));
            });

            // Lightweight active-state highlight — purely cosmetic,
            // reads existing .hidden classes, never sets them. Throttled
            // to one check per animation frame, and only touches the DOM
            // when the active item actually changed, so it stays cheap
            // even while the page is scrolling continuously.
            const watched = [
                ['navDockDoodles', 'doodlesWall'],
                ['navDockGames', 'gamesWall'],
                ['navDockChat', 'chatPanel']
            ];
            let lastActiveId = null;
            function updateActive() {
                let anyOpen = false;
                let activeBtn = null;
                watched.forEach(([dockId, wallId]) => {
                    const wall = byId(wallId);
                    if (!wall) return;
                    const open = !wall.classList.contains('hidden');
                    if (open) { anyOpen = true;
                        activeBtn = byId(dockId); }
                });
                const homeBtn = byId('navDockHome');
                const homeActive = !anyOpen && window.scrollY < 80;
                const newActiveId = activeBtn ? activeBtn.id : (homeActive ? 'navDockHome' : null);
                if (newActiveId === lastActiveId) return;
                lastActiveId = newActiveId;
                watched.forEach(([dockId]) => byId(dockId)?.classList.toggle('active', dockId === newActiveId));
                if (homeBtn) homeBtn.classList.toggle('active', newActiveId === 'navDockHome');
                if (moreBtn) moreBtn.classList.remove('active');
                if (activeBtn) moveIndicator(activeBtn);
                else if (homeActive && homeBtn) moveIndicator(homeBtn);
                else if (indicator) indicator.classList.remove('show');
            }
            const observer = new MutationObserver(updateActive);
            watched.forEach(([, wallId]) => {
                const wall = byId(wallId);
                if (wall) observer.observe(wall, { attributes: true, attributeFilter: ['class'] });
            });
            let scrollRafPending = false;
            function onScrollOrResize() {
                if (scrollRafPending) return;
                scrollRafPending = true;
                requestAnimationFrame(() => { scrollRafPending = false;
                    updateActive(); });
            }
            window.addEventListener('scroll', onScrollOrResize, { passive: true });
            window.addEventListener('resize', onScrollOrResize, { passive: true });
            updateActive();

            /* ─── Notification dots ───
               Purely reflective: watches the same .notif-cloud /
               chat-badge elements the app already drives and mirrors
               their state onto the dock, never sets the underlying
               notification itself. */
            const dotSyncPairs = [
                ['doodlesNotifCloud', 'navDockDoodlesDot'],
                ['moodsNotifCloud', 'navDockMoodDot'],
                ['notesNotifCloud', 'navDockNotesDot'],
                ['fightNotifCloud', 'navDockFightDot']
            ];
            function syncDots() {
                let moreHasNotif = false;
                dotSyncPairs.forEach(([cloudId, dotId]) => {
                    const cloud = byId(cloudId), dot = byId(dotId);
                    if (!cloud || !dot) return;
                    const active = cloud.classList.contains('show');
                    dot.classList.toggle('show', active);
                    if (dotId !== 'navDockDoodlesDot' && active) moreHasNotif = true;
                });
                const moreDot = byId('navDockMoreDot');
                if (moreDot) moreDot.classList.toggle('show', moreHasNotif);
                const chatBadge = byId('chatUnreadBadge');
                const chatDot = byId('navDockChatDot');
                if (chatBadge && chatDot) chatDot.classList.toggle('show', !chatBadge.classList.contains('hidden'));
            }
            const dotObserver = new MutationObserver(syncDots);
            [...dotSyncPairs.map(p => p[0]), 'chatUnreadBadge'].forEach(id => {
                const el = byId(id);
                if (el) dotObserver.observe(el, { attributes: true, attributeFilter: ['class'] });
            });
            syncDots();

            /* ─── Pause expensive continuously-animated blurred
               backgrounds while the page is actively scrolling (see
               the .is-scrolling CSS rules for .hero and
               body.theme-glass) — this is the main fix for the
               scroll jank/flicker, especially in glass theme where
               two large blurred fixed layers otherwise keep
               recompositing behind every glass panel on every
               frame. */
            let scrollStopTimer = null;
            window.addEventListener('scroll', () => {
                document.body.classList.add('is-scrolling');
                clearTimeout(scrollStopTimer);
                scrollStopTimer = setTimeout(() => document.body.classList.remove('is-scrolling'), 220);
            }, { passive: true });
        } catch (err) {
            console.error('Nav dock failed to initialize (core site unaffected):', err);
        }
    })();

    /* ─── Phones: the dock steps aside while you scroll down ───
       and comes back as soon as you scroll up, reach the top, or tap the
       little button that waits in the corner. (It used to vanish after
       ten seconds, which made it hard to find.) On a laptop it stays. */
    (function() {
        try {
            const wrap = document.getElementById('navDockWrap');
            const cornerBtn = document.getElementById('navDockCollapsedBtn');
            const more = document.getElementById('navDockMorePopover');
            if (!wrap || !cornerBtn) return;
            const phone = window.matchMedia('(max-width: 768px), (hover: none)');
            let lastY = window.scrollY, travel = 0;

            function setAway(away) {
                if (away && (!phone.matches || !more.classList.contains('hidden'))) return;
                wrap.classList.toggle('dock-collapsed', away);
                cornerBtn.classList.toggle('show', away);
            }
            window.addEventListener('scroll', () => {
                const y = window.scrollY, step = y - lastY;
                lastY = y;
                if (y < 80) { travel = 0;
                    setAway(false); return; }
                travel = Math.sign(step) === Math.sign(travel) ? travel + step : step;
                if (travel > 60) setAway(true);
                else if (travel < -40) setAway(false);
            }, { passive: true });
            cornerBtn.addEventListener('click', () => { travel = 0;
                setAway(false); });
            phone.addEventListener('change', () => setAway(false));
        } catch (err) {
            console.error('Dock auto-hide failed to initialize (core site unaffected):', err);
        }
    })();
