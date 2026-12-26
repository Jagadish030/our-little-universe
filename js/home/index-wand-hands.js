/* Magic Wand: follows the hand.
   Asks js/home/wand-tracker.js (a worker, beside the page) where the hand is in each new
   camera picture, steadies the answer, and works out which gesture it is.
   If the worker can't run here, the older library does the same job inside the page. */
(function () {
    'use strict';
    const OLD_HANDS = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/';
    const OLD_FACE = 'https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh@0.4.1633559619/';
    const TAU = Math.PI * 2;
    const WORKER = new URL('wand-tracker.js', document.currentScript.src).href;

    /* One-Euro filter: a resting finger is held still, a quick one is followed closely. */
    class Steady {
        constructor(slow, quick) { this.slow = slow; this.quick = quick; this.t = 0; }
        reset() { this.t = 0; }
        next(x, t) {
            if (!this.t) { this.t = t; this.x = this.raw = x; this.v = 0; return x; }
            const dt = Math.max(0.004, (t - this.t) / 1000), mix = (hz) => 1 / (1 + 1 / (TAU * hz * dt));
            this.v += mix(8) * ((x - this.raw) / dt - this.v);
            this.raw = x;
            this.x += mix(this.slow + this.quick * Math.abs(this.v)) * (x - this.x);
            this.t = t;
            return this.x;
        }
    }

    /* Which fingers are out. Measured on the hand's own 3D shape, so turning or tilting it changes nothing.
       A finger must clearly straighten to count as out, and clearly bend to stop counting. */
    const FINGERS = [5, 9, 13, 17];
    function readFingers(p, was) {
        const gap = (a, b) => Math.hypot(p[a].x - p[b].x, p[a].y - p[b].y, p[a].z - p[b].z) || 1e-6;
        return FINGERS.map((k, i) => {
            const a = p[k], b = p[k + 1], c = p[k + 3];
            const bend = ((b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) + (b.z - a.z) * (c.z - b.z)) / (gap(k, k + 1) * gap(k + 1, k + 3));
            const out = gap(0, k + 3) / gap(0, k + 1);
            return was && was[i] ? bend > 0.2 && out > 0.98 : bend > 0.45 && out > 1.06;
        });
    }
    function nameOf(f) {
        const n = f.filter(Boolean).length;
        return n === 0 ? 'fist' : n === 4 ? 'open' : n === 1 && f[0] ? 'point' : f[0] && f[1] && !f[3] ? (n === 2 ? 'two' : 'three') : n === 2 ? 'two' : n === 3 ? 'three' : 'other';
    }
    // how long a new shape must last before it is believed. Drawing starts at once; clearing everything takes a real open hand.
    const HOLD = { point: 45, fist: 60, two: 110, three: 110, open: 190, other: 70 };

    window.createOluWandHands = function ({ video, place, scale, onHand, onRaw, onFace, onFaceState }) {
        let worker = null, coming = null, old = null, oldFace = null, starting = null, on = false, busy = false, busyAt = 0, waiting = false, ticket = 0, restTimer = 0;
        let options = {}, wantFace = false, faceState = 'idle', faceTurn = 0, faceBusy = false, lastSeen = 0, lastSent = 0, lastFrame = -1, trip = 45;
        const filters = Array.from({ length: 21 }, () => [new Steady(1.7, 0.04), new Steady(1.7, 0.04)]);
        let hand = null, fingers = null, shape = '', shapeAt = 0, sentAt = 0;

        const forget = () => { hand = null; fingers = null; shape = ''; filters.forEach((f) => f.forEach((x) => x.reset())); };

        function seen(raw, world, side, at) {
            const now = performance.now();
            trip += (Math.min(160, now - at) - trip) * 0.12;
            onRaw({ multiHandLandmarks: raw ? [raw] : [], multiHandedness: raw && side ? [{ label: side }] : [] });
            if (!raw) {
                if (hand && now - lastSeen > 260) { forget(); onHand(null, now); } // a blink of a lost hand changes nothing
                else if (!hand) onHand(null, now);
                return;
            }
            if (now - lastSeen > 400) forget();
            lastSeen = now;
            const k = scale() || 1; // steadiness is judged in the same units on a phone and on a big screen
            const points = raw.map((p, i) => { const s = place(p.x, p.y); return { x: filters[i][0].next(s.x / k, at) * k, y: filters[i][1].next(s.y / k, at) * k }; });
            const aspect = (video.videoWidth || 16) / (video.videoHeight || 9);
            fingers = readFingers(world || raw.map((p) => ({ x: p.x * aspect, y: p.y, z: (p.z || 0) * aspect })), fingers);
            const name = nameOf(fingers);
            if (name !== shape) { shape = name; shapeAt = at; }
            const sure = !hand ? name === 'point' || now - shapeAt >= HOLD[name] : name === hand.pose || now - shapeAt >= HOLD[name];
            const pose = sure ? name : hand ? hand.pose : 'other';
            hand = { points, pose, was: hand ? hand.pose : '', shape: name, at, now, vx: filters[8][0].v * k, vy: filters[8][1].v * k };
            onHand(hand, now);
        }

        function mouth(f) { onFace(f ? { multiFaceLandmarks: [f] } : { multiFaceLandmarks: [] }); }
        function setFace(s) { if (faceState !== s) { faceState = s; onFaceState(s); } }

        /* ─── beside the page ─── */
        function startWorker() {
            return new Promise((resolve, reject) => {
                if (!window.Worker || !window.OffscreenCanvas || !window.createImageBitmap) return reject(new Error('no worker here'));
                const w = coming = new Worker(WORKER);
                let ready = false;
                const wrong = (why) => {
                    w.terminate();
                    if (coming === w) coming = null;
                    if (worker === w) worker = null;
                    busy = false;
                    if (!ready) { faceState = 'idle'; return reject(new Error(why)); }
                    console.error('Hand tracking stopped:', why); // it worked and then broke: carry on inside the page
                    if (faceState !== 'idle') faceState = 'idle';
                    startOld().then(() => { if (wantFace) startFace(); pump(); }).catch((err) => console.error('Hand tracking failed:', err));
                };
                w.onerror = (e) => { e.preventDefault && e.preventDefault(); wrong(e.message || 'worker error'); };
                w.onmessage = ({ data }) => {
                    if (data.type === 'ready') { ready = true; worker = w; coming = null; resolve(); }
                    else if (data.type === 'failed') wrong(data.why);
                    else if (data.type === 'face-ready') setFace('ready');
                    else if (data.type === 'face-failed') { console.error('Face tracking failed to load:', data.why); setFace('failed'); }
                    else if (data.type === 'seen') {
                        busy = false;
                        if (!on) return;
                        if (data.face !== null) mouth(data.face);
                        seen(data.hand, data.world, data.side, data.at);
                        if (waiting) { waiting = false; send(); }
                    }
                };
                w.postMessage({ type: 'start', options });
                if (wantFace) { setFace('loading'); w.postMessage({ type: 'face' }); } // both load side by side
            });
        }

        /* ─── inside the page, for older browsers ─── */
        function script(src) {
            return new Promise((resolve, reject) => {
                const s = document.createElement('script');
                s.src = src;
                s.crossOrigin = 'anonymous';
                s.onload = resolve;
                s.onerror = () => { s.remove(); reject(new Error('could not load ' + src)); };
                document.head.appendChild(s);
            });
        }
        const oldOptions = () => ({ maxNumHands: 1, modelComplexity: 1, minDetectionConfidence: options.find || 0.55, minTrackingConfidence: options.keep || 0.5 });
        async function startOld() {
            if (old) return;
            if (!window.Hands) await script(OLD_HANDS + 'hands.js');
            const h = new window.Hands({ locateFile: (f) => OLD_HANDS + f });
            h.setOptions(oldOptions());
            h.onResults((r) => { if (on) { const s = r.multiHandedness && r.multiHandedness[0]; seen(r.multiHandLandmarks && r.multiHandLandmarks[0] || null, r.multiHandWorldLandmarks && r.multiHandWorldLandmarks[0] || null, s && s.label, sentAt); } });
            old = h;
        }
        async function startOldFace() {
            if (!window.FaceMesh) await script(OLD_FACE + 'face_mesh.js');
            const f = new window.FaceMesh({ locateFile: (n) => OLD_FACE + n });
            f.setOptions({ maxNumFaces: 1, refineLandmarks: false, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
            f.onResults((r) => { if (on) onFace(r); });
            await f.initialize();
            oldFace = f;
        }
        function startFace() {
            if (faceState === 'ready' || faceState === 'loading') return;
            setFace('loading');
            if (worker || coming) (worker || coming).postMessage({ type: 'face' });
            else startOldFace().then(() => setFace('ready')).catch((err) => { console.error('Face tracking failed to load:', err); setFace('failed'); });
        }

        /* ─── one new camera picture at a time ─── */
        async function send() {
            if (!on || document.hidden || video.readyState < 2 || api.rest()) return;
            const now = performance.now();
            if (busy) { if (now - busyAt < 4000) { waiting = true; return; } busy = false; }
            if (!hand && now - lastSeen > 2500 && now - lastSent < 60) return; // nobody is waving: look less often, which saves battery
            if (worker && faceState === 'loading' && now - lastSent < 400) return; // give the face part room to load
            busy = true;
            busyAt = lastSent = sentAt = now;
            const mine = ticket, face = wantFace && faceState === 'ready' && !api.faceRest() && ++faceTurn % 3 === 0; // a mouth changes slowly
            if (worker) {
                try {
                    const bitmap = await createImageBitmap(video);
                    if (mine !== ticket || !worker) { bitmap.close(); busy = false; return; }
                    worker.postMessage({ type: 'frame', bitmap, at: now, face }, [bitmap]);
                } catch (err) { busy = false; } // the camera was changing size; the next picture will do
                return;
            }
            try {
                if (old) await old.send({ image: video });
                if (face && oldFace && !faceBusy) { faceBusy = true; try { await oldFace.send({ image: video }); } finally { faceBusy = false; } }
            } catch (err) { console.error('Hand frame failed:', err); }
            busy = false;
        }
        function pump() {
            const mine = ++ticket, fresh = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
            busy = waiting = false;
            const next = () => {
                if (mine !== ticket || !on) return;
                if (fresh) video.requestVideoFrameCallback(next); else requestAnimationFrame(next);
                if (!fresh) { if (video.currentTime === lastFrame) return; lastFrame = video.currentTime; }
                send();
            };
            next();
        }

        const api = {
            rest: () => false, // a page covers the camera: nothing to look for
            faceRest: () => false, // the fog says when the mouth can wait
            // can begin while the effect is still being chosen, so the magic is ready sooner
            async load() {
                clearTimeout(restTimer);
                if (worker || old) return;
                if (!starting) starting = startWorker().catch((err) => { console.warn('Hand tracking runs inside the page:', err.message); return startOld(); }).finally(() => { starting = null; });
                await starting;
            },
            async start() {
                await api.load();
                on = true;
                lastSeen = performance.now();
                forget();
                if (wantFace) startFace();
                pump();
            },
            stop() {
                on = false;
                ticket++;
                forget();
                clearTimeout(restTimer);
                restTimer = setTimeout(() => { // put it away a while after closing, so it doesn't hold memory for nothing
                    if (on || !worker) return;
                    worker.terminate();
                    worker = null;
                    busy = false;
                    faceState = 'idle';
                }, 90000);
            },
            options(next) {
                options = next;
                if (worker || coming) (worker || coming).postMessage({ type: 'options', options });
                else if (old) try { old.setOptions(oldOptions()); } catch (err) {}
            },
            face(want) { wantFace = want; if (want && (worker || coming || old)) startFace(); },
            get faceState() { return faceState; },
            get inside() { return !worker && !!old; },
            get delay() { return trip; },
            /* Where a point of the hand is on screen right now. The answer is always a moment old,
               so a moving hand is carried forward by about that moment. */
            point(i, now) {
                if (!hand) return null;
                const p = hand.points[i], f = filters[i], k = scale() || 1, vx = f[0].v * k, vy = f[1].v * k, speed = Math.hypot(vx, vy) / k;
                const lead = Math.min(0.1, Math.max(0, (now - hand.at) / 1000)) * Math.min(1, Math.max(0, (speed - 20) / 100));
                return { x: p.x + vx * lead, y: p.y + vy * lead };
            }
        };
        return api;
    };
})();
