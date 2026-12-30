/* Magic Wand: finds the hand (and the mouth, for fog) in each camera picture.
   It runs beside the page, in a worker, so the picture on screen never waits for it.
   Pictures stay on this device: only the two model files are downloaded, once.
   The version is fixed, so it can't change under us. */
'use strict';
const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODELS = 'https://storage.googleapis.com/mediapipe-models/';
const HAND = MODELS + 'hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const FACE = MODELS + 'face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const FACE_POINTS = [10, 152, 13, 14, 234, 454]; // top and bottom of the face, both lips, both sides

let files = null, vision = null, hand = null, face = null, faceAsked = false, options = {}, clock = 0;

function library() { // once, even when the hand and the face ask together
    if (!files) files = import(LIB + '/vision_bundle.mjs').then((v) => { vision = v; return v.FilesetResolver.forVisionTasks(LIB + '/wasm'); }).catch((err) => { files = null; throw err; });
    return files;
}

// the graphics chip first; the plain way if that isn't possible here
async function make(kind, model, extra) {
    const set = await library();
    let last;
    for (const delegate of ['GPU', 'CPU']) {
        try {
            const canvas = delegate === 'GPU' ? new OffscreenCanvas(1, 1) : undefined;
            return await kind(vision).createFromOptions(set, { baseOptions: { modelAssetPath: model, delegate }, runningMode: 'VIDEO', ...(canvas ? { canvas } : {}), ...extra });
        } catch (err) { last = err; }
    }
    throw last;
}

// the very first look is slow while everything warms up, so it is done on an empty picture before saying ready
function warm(task) {
    const c = new OffscreenCanvas(64, 64);
    c.getContext('2d').fillRect(0, 0, 64, 64);
    try { task.detectForVideo(c.transferToImageBitmap(), clock = Math.max(clock + 1, performance.now())); } catch (err) {}
}

const handOptions = () => ({ numHands: 1, minHandDetectionConfidence: options.find || 0.55, minHandPresenceConfidence: options.keep || 0.5, minTrackingConfidence: options.keep || 0.5 });

function look(bitmap, wantFace) {
    const t = clock = Math.max(clock + 1, performance.now()), out = { type: 'seen', hand: null, side: '', face: null };
    const r = hand.detectForVideo(bitmap, t);
    if (r.landmarks[0]) {
        out.hand = r.landmarks[0].map((p) => ({ x: p.x, y: p.y, z: p.z }));
        const h = (r.handednesses || r.handedness || [])[0];
        // this version names the hands the other way round from the one before it; the fog's sense of palm and back was learned on that one
        out.side = h && h[0] ? (h[0].categoryName === 'Left' ? 'Right' : 'Left') : '';
        const w = (r.worldLandmarks || [])[0];
        out.world = w ? w.map((p) => ({ x: p.x, y: p.y, z: p.z })) : null;
    }
    if (wantFace && face) {
        const f = face.detectForVideo(bitmap, t).faceLandmarks[0];
        out.face = f ? Object.fromEntries(FACE_POINTS.map((i) => [i, { x: f[i].x, y: f[i].y }])) : false;
    }
    out.ms = performance.now() - t;
    return out;
}

self.onmessage = async ({ data }) => {
    try {
        if (data.type === 'start') {
            options = data.options || {};
            hand = await make((v) => v.HandLandmarker, HAND, handOptions());
            warm(hand);
            self.postMessage({ type: 'ready' });
        } else if (data.type === 'options') {
            options = data.options || {};
            if (hand) await hand.setOptions(handOptions());
        } else if (data.type === 'face') {
            if (faceAsked) return;
            faceAsked = true;
            try {
                face = await make((v) => v.FaceLandmarker, FACE, { numFaces: 1, minFaceDetectionConfidence: 0.5, minFacePresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
                warm(face);
                self.postMessage({ type: 'face-ready' });
            } catch (err) {
                faceAsked = false;
                self.postMessage({ type: 'face-failed', why: String(err && err.message || err) });
            }
        } else if (data.type === 'frame') {
            let out;
            try { out = look(data.bitmap, data.face); } catch (err) { out = { type: 'seen', hand: null, face: null, why: String(err && err.message || err) }; }
            data.bitmap.close();
            out.at = data.at;
            self.postMessage(out);
        }
    } catch (err) { self.postMessage({ type: 'failed', why: String(err && err.message || err) }); }
};
