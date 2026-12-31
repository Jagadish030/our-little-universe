/* Fireworks heard over water: a thin whistle going up, a deep boom that comes a
   moment after the light, crackle, and the echo from the far shore. */
window.createSound = function () {
    'use strict';
    let C = null, out, far, hiss, on = true, tune = null, playing = false; const R = Math.random;
    function start() {
        const K = window.AudioContext || window.webkitAudioContext; if (!K) return; if (C) { C.resume(); return; } C = new K(); C.resume();
        out = C.createGain(); out.gain.value = on ? .85 : 0; const lim = C.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 7; lim.attack.value = .002; lim.release.value = .3; out.connect(lim).connect(C.destination);
        hiss = C.createBuffer(1, C.sampleRate * 3, C.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
        const n = C.sampleRate * 3.4 | 0, ir = C.createBuffer(2, n, C.sampleRate); for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); let low = 0; for (let i = 0; i < n; i++) { const t = i / C.sampleRate, k = .5 * Math.exp(-t * 7); low += (R() * 2 - 1 - low) * (.045 + k); x[i] = low * Math.exp(-t * 1.7) * (t < .05 ? t * 20 : 1) * (1 + .9 * Math.exp(-(((t - .62 - c * .07) / .07) ** 2)) + .6 * Math.exp(-(((t - 1.15) / .11) ** 2))); } }
        const rev = C.createConvolver(); rev.buffer = ir; far = C.createGain(); far.gain.value = 1.1; far.connect(rev).connect(out);
        /* the water, very quiet */
        const w = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain(), l = C.createOscillator(), lg = C.createGain(); w.buffer = hiss; w.loop = true; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = .022; l.frequency.value = .13; lg.gain.value = .01; l.connect(lg).connect(g.gain); w.connect(f).connect(g).connect(out); w.start(); l.start();
    }
    const pan = (x) => { if (!C.createStereoPanner) return C.createGain(); const p = C.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, x * .6)); return p; };
    function noise(at, len, type, f0, f1, vol, x, wet, q = .7) { const s = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain(), p = pan(x); s.buffer = hiss; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, at); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), at + len); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + .006); g.gain.exponentialRampToValueAtTime(.0001, at + len); s.connect(f).connect(g).connect(p); p.connect(out); if (wet) { const k = C.createGain(); k.gain.value = wet; p.connect(k).connect(far); } s.start(at, R() * 2); s.stop(at + len + .05); }
    const ready = () => C && on && C.state === 'running';
    function lift({ x, t, s }) { if (!ready() || R() < .35) return; const a = C.currentTime + .12, o = C.createOscillator(), g = C.createGain(), p = pan(x); o.frequency.setValueAtTime(1150 + R() * 500, a); o.frequency.exponentialRampToValueAtTime(2300 + R() * 700, a + t * .5); o.frequency.exponentialRampToValueAtTime(1500, a + t); g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(.007 * s, a + t * .4); g.gain.exponentialRampToValueAtTime(.0001, a + t); o.connect(g).connect(p); p.connect(out); p.connect(far); o.start(a); o.stop(a + t); noise(a, t * .9, 'bandpass', 900, 2600, .012 * s, x, .3, 1.2); }
    function burst({ x, s, kind }) { if (!ready()) return; if (playing) s *= .4; const a = C.currentTime + .38 + R() * .22, o = C.createOscillator(), g = C.createGain(), p = pan(x); o.frequency.setValueAtTime(92, a); o.frequency.exponentialRampToValueAtTime(31, a + .5); g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(.55 * s, a + .008); g.gain.exponentialRampToValueAtTime(.0001, a + .8); o.connect(g).connect(p); p.connect(out); p.connect(far); o.start(a); o.stop(a + .9);
        noise(a, .75, 'lowpass', 1500, 70, .5 * s, x, .9); noise(a, .07, 'highpass', 1800, 900, .12 * s, x, .5); if (kind === 'glitter' || kind === 'willow') for (let i = 0, n = kind === 'glitter' ? 46 : 20; i < n; i++) noise(a + .45 + R() * 1.7, .012 + R() * .02, 'bandpass', 2600 + R() * 4200, 2200, .022 + R() * .05, x + R() * .5 - .25, .35, 2); }
    /* a pencil on paper */
    function scratch(len = .22) { if (!ready()) return; noise(C.currentTime, len, 'bandpass', 3300, 2500, .03, 0, 0, 1.1); }
    function set(v) { on = v; if (C) out.gain.setTargetAtTime(v ? .85 : 0, C.currentTime, .08); }
    /* the piano under the letter; the fireworks go quieter while it plays */
    function music(v) { playing = v; if (!C) return; if (v && !tune && window.createTune) tune = window.createTune(C, out); if (tune) tune[v ? 'play' : 'stop'](); }
    document.addEventListener('visibilitychange', () => { if (!C) return; if (document.hidden) C.suspend(); else C.resume(); });
    return { start, lift, burst, scratch, set, music, get on() { return on; }, get playing() { return playing; }, get running() { return !!C && C.state === 'running'; } };
};
