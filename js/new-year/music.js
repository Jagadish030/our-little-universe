/* Auld Lang Syne, the old New Year song, played slowly on a soft piano.
   Every note is worked out here, so there is no sound file to load. */
window.createTune = function (C, to) {
    'use strict';
    const BEAT = 60 / 63, SR = C.sampleRate, kept = {}, R = Math.random;
    /* [beats, note] ; 60 is middle C */
    const SONG = [[1.5, 65], [.5, 65], [1, 65], [1, 69], [1.5, 67], [.5, 65], [1, 67], [1, 69], [1.5, 65], [.5, 65], [1, 69], [1, 72], [3, 74], [1, 74],
        [1.5, 72], [.5, 69], [1, 69], [1, 65], [1.5, 67], [.5, 65], [1, 67], [1, 69], [1.5, 65], [.5, 62], [1, 62], [1, 60], [3, 65], [1, 74],
        [1.5, 72], [.5, 69], [1, 69], [1, 65], [1.5, 67], [.5, 65], [1, 67], [1, 74], [1.5, 72], [.5, 69], [1, 69], [1, 72], [3, 74], [1, 74],
        [1.5, 72], [.5, 69], [1, 69], [1, 65], [1.5, 67], [.5, 65], [1, 67], [1, 69], [1.5, 65], [.5, 62], [1, 62], [1, 60], [4, 65]];
    /* the left hand, two beats at a time */
    const F = [41, 48, 53, 57], FA = [45, 53, 57, 60], CC = [36, 43, 52, 55], CE = [40, 48, 55, 58], B = [46, 53, 58, 62], D = [38, 45, 53, 57], G = [43, 50, 58, 62];
    const HAND = [F, F, CC, CE, F, FA, B, B, D, F, CE, CC, B, CE, F, F, D, FA, CC, CE, FA, F, B, G, D, FA, CC, CE, B, CC, F, F];
    const notes = [[0, 60, .5, 1]]; let b = 1; SONG.forEach(([n, m], i) => { notes.push([b, m, .56 + .1 * Math.sin(i * .37) + (m > 71 ? .06 : 0), n]); b += n; });
    HAND.forEach((h, i) => h.forEach((m, k) => notes.push([1 + i * 2 + k * .5, m, k ? .2 : .3, 2])));
    notes.sort((x, y) => x[0] - y[0]); const LONG = 1 + 64 + 3;

    /* one piano string: a few slightly stretched overtones, each dying at its own speed, and the felt of the hammer */
    function string(m) {
        if (kept[m]) return kept[m]; const f = 440 * 2 ** ((m - 69) / 12), len = Math.min(5, 3 + (72 - m) / 14), n = SR * len | 0, x = new Float32Array(n), life = 1.5 + (72 - m) / 26;
        for (let k = 1; k <= 7; k++) for (const off of [-.35, .35]) {
            const fk = f * k * Math.sqrt(1 + .00035 * k * k) * (1 + off / 1000); if (fk > 7000) break; const w = 2 * Math.PI * fk / SR, a = .5 * [1, .42, .2, .1, .055, .03, .016][k - 1], q = Math.exp(-(1 + .75 * (k - 1)) / (life * SR)), c = 2 * Math.cos(w); let y1 = 0, y2 = -Math.sin(w), e = a;
            for (let i = 0; i < n; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; x[i] += y * e; e *= q; }
        }
        let low = 0; for (let i = 0, h = SR * .03 | 0; i < h; i++) { low += (R() * 2 - 1 - low) * .09; x[i] += low * .22 * (1 - i / h); } const up = SR * .005 | 0, end = SR * .4 | 0; for (let i = 0; i < up; i++) x[i] *= i / up; for (let i = 0; i < end; i++) x[n - 1 - i] *= i / end;
        const o = C.createBuffer(1, n, SR); o.copyToChannel(x, 0); return (kept[m] = o);
    }
    /* a small warm room */
    const vol = C.createGain(), soft = C.createBiquadFilter(), room = C.createConvolver(), wet = C.createGain(), n = SR * 2.4 | 0, ir = C.createBuffer(2, n, SR); vol.gain.value = 0; soft.type = 'lowpass'; soft.frequency.value = 2600; soft.Q.value = .3; wet.gain.value = .5;
    for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / SR; l += (R() * 2 - 1 - l) * (.1 + .3 * Math.exp(-t * 5)); x[i] = l * Math.exp(-t * 2.7) * Math.min(1, t * 90); } } room.buffer = ir;
    soft.connect(vol); soft.connect(room).connect(wet).connect(vol); vol.connect(to);
    function hit(at, m, v, beats) { const s = C.createBufferSource(), g = C.createGain(); s.buffer = string(m); g.gain.setValueAtTime(v * .5, at); const off = at + beats * BEAT + .35; g.gain.setValueAtTime(v * .5, off); g.gain.setTargetAtTime(0, off, .3); if (C.createStereoPanner) { const p = C.createStereoPanner(); p.pan.value = Math.max(-.35, Math.min(.35, (m - 60) / 50)); s.connect(g).connect(p).connect(soft); } else s.connect(g).connect(soft); s.start(at); s.stop(off + 2); }
    let i = 0, zero = 0, timer = 0, turn = 0; const slow = (x) => x + (x > 61 ? (x - 61) ** 2 * .035 : 0);   // it slows down a little at the end
    function more(until) { for (;;) { if (i >= notes.length) { i = 0; turn++; zero += slow(LONG) * BEAT; } const [x, m, v, l] = notes[i], at = zero + slow(x) * BEAT; if (at > until) return; hit(Math.max(C.currentTime, at + R() * .014), m, v * (.93 + R() * .12) * (turn % 2 && m < 60 ? .85 : 1), l); i++; } }
    return {
        level: .5, long: slow(LONG) * BEAT, notes,
        play() { if (!timer) { i = 0; turn = 0; zero = C.currentTime + .15; timer = setInterval(() => more(C.currentTime + 1.2), 250); more(C.currentTime + 1.2); } const g = vol.gain; g.cancelScheduledValues(C.currentTime); g.setTargetAtTime(this.level, C.currentTime, .9); },
        stop() { const g = vol.gain; g.cancelScheduledValues(C.currentTime); g.setTargetAtTime(0, C.currentTime, .25); clearInterval(timer); timer = 0; },
        /* for checking: the whole song at once */
        all() { vol.gain.value = this.level; zero = .1; i = 0; const e = notes.length; for (; i < e; i++) { const [x, m, v, l] = notes[i]; hit(zero + slow(x) * BEAT, m, v, l); } },
    };
};
