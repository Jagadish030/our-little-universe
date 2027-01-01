/* Living Portrait: finds the person and the faces in a picture.
   Everything runs inside this browser. The picture itself is never sent anywhere;
   only the two small model files are downloaded (about 0.5 MB, once). */

import { mk, clamp, boxBlur, resample } from './base.js';
export { mk, clamp, boxBlur, resample };

const LIB = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const MODELS = 'https://storage.googleapis.com/mediapipe-models/';
const SEGMENTER = MODELS + 'image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';
const DETECTOR = MODELS + 'face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';

let loading = null, segmenter = null, detector = null, failedAt = 0, broken = 0;

export function visionReady() { return !!(segmenter && detector); }

export function loadVision() {
  if (visionReady()) return Promise.resolve(true);
  if (failedAt && Date.now() - failedAt < 20000) return Promise.resolve(false);
  if (loading) return loading;
  const work = (async () => {
    const { FilesetResolver, ImageSegmenter, FaceDetector } = await import(LIB + '/vision_bundle.mjs');
    const files = await FilesetResolver.forVisionTasks(LIB + '/wasm');
    const seg = await ImageSegmenter.createFromOptions(files, {
      baseOptions: { modelAssetPath: SEGMENTER, delegate: 'CPU' },
      runningMode: 'IMAGE', outputCategoryMask: false, outputConfidenceMasks: true
    });
    const det = await FaceDetector.createFromOptions(files, {
      baseOptions: { modelAssetPath: DETECTOR, delegate: 'CPU' },
      runningMode: 'IMAGE', minDetectionConfidence: 0.5
    });
    segmenter = seg; detector = det;
    return true;
  })();
  const slow = new Promise((res) => setTimeout(() => res(false), 45000));
  loading = Promise.race([work, slow])
    .catch(() => false)
    .then((ok) => { loading = null; if (!ok && !visionReady()) failedAt = Date.now(); return visionReady(); });
  return loading;
}

function fit(src, side) {
  const k = Math.min(1, side / Math.max(src.width, src.height));
  const c = mk(src.width * k, src.height * k), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
function region(src, r, side) {
  const k = Math.min(1, side / Math.max(r.w, r.h));
  const c = mk(r.w * k, r.h * k), x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
  return c;
}

function rawMask(canvas) {
  const res = segmenter.segment(canvas);
  try {
    const m = res.confidenceMasks && res.confidenceMasks[res.confidenceMasks.length - 1];
    if (!m) return null;
    return { w: m.width, h: m.height, data: Float32Array.from(m.getAsFloat32Array()) };
  } finally { res.close(); }
}

/* guided filter: pulls the soft mask onto the real edges in the picture, so hair keeps its shape */
function refine(mask, canvas) {
  const w = canvas.width, h = canvas.height, n = w * h;
  const px = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const I = new Float32Array(n), p = mask;
  for (let i = 0; i < n; i++) I[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) / 255;
  const r = Math.max(2, Math.round(Math.max(w, h) * 0.014)), eps = 0.0012;
  const Ip = new Float32Array(n), II = new Float32Array(n);
  for (let i = 0; i < n; i++) { Ip[i] = I[i] * p[i]; II[i] = I[i] * I[i]; }
  const mI = boxBlur(I, w, h, r), mp = boxBlur(p, w, h, r), mIp = boxBlur(Ip, w, h, r), mII = boxBlur(II, w, h, r);
  const a = new Float32Array(n), b = new Float32Array(n);
  for (let i = 0; i < n; i++) { a[i] = (mIp[i] - mI[i] * mp[i]) / (mII[i] - mI[i] * mI[i] + eps); b[i] = mp[i] - a[i] * mI[i]; }
  const ma = boxBlur(a, w, h, r), mb = boxBlur(b, w, h, r), out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = clamp((ma[i] * I[i] + mb[i] - 0.12) / 0.76, 0, 1);
  return out;
}

function bounds(m) {
  let x0 = m.w, y0 = m.h, x1 = -1, y1 = -1, c = 0;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) if (m.data[y * m.w + x] > 0.5) {
    c++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return c ? { x: x0 / m.w, y: y0 / m.h, w: (x1 - x0 + 1) / m.w, h: (y1 - y0 + 1) / m.h, share: c / (m.w * m.h) } : null;
}

function facesIn(canvas, r, W, H) {
  const res = detector.detect(canvas), out = [];
  (res.detections || []).forEach((d) => {
    const b = d.boundingBox; if (!b) return;
    const kx = r.w / canvas.width / W, ky = r.h / canvas.height / H;
    out.push({
      x: r.x / W + b.originX * kx, y: r.y / H + b.originY * ky, w: b.width * kx, h: b.height * ky,
      score: (d.categories && d.categories[0] && d.categories[0].score) || 0.5,
      points: (d.keypoints || []).map((k) => ({ x: (r.x + k.x * r.w) / W, y: (r.y + k.y * r.h) / H }))
    });
  });
  return out;
}

/* -> { mask: {w,h,data} | null, faces: [{x,y,w,h,points}] } with everything in 0..1 of the picture */
export function lookAt(src, quick) {
  if (!visionReady()) return null;
  const W = src.width, H = src.height, out = { mask: null, faces: [] };
  try {
    const work = fit(src, quick ? 256 : 560);
    const first = rawMask(work);
    const box = first && bounds(first);
    if (box && box.share > 0.015) {
      let data = resample(first, work.width, work.height);
      if (!quick && box.w * box.h < 0.6) {                       // a small person gets a second, closer look
        const m = 0.12, x = clamp(box.x - box.w * m, 0, 1), y = clamp(box.y - box.h * m, 0, 1);
        const w = clamp(box.w * (1 + m * 2), 0.05, 1 - x), h = clamp(box.h * (1 + m * 2), 0.05, 1 - y);
        const close = rawMask(region(src, { x: x * W, y: y * H, w: w * W, h: h * H }, 512));
        if (close) {
          const X0 = Math.round(x * work.width), Y0 = Math.round(y * work.height);
          const cw = Math.min(work.width - X0, Math.round(w * work.width)), ch = Math.min(work.height - Y0, Math.round(h * work.height));
          const d2 = resample(close, cw, ch), both = new Float32Array(data.length);
          for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) both[(j + Y0) * work.width + i + X0] = d2[j * cw + i];
          data = both;
        }
      }
      out.mask = { w: work.width, h: work.height, data: refine(data, work) };
    }
    if (!quick) {
      out.faces = facesIn(work, { x: 0, y: 0, w: W, h: H }, W, H);
      if (!out.faces.length && box) {                            // full-body photos: look again near the head
        const w = clamp(box.w * W, 40, W), side = Math.min(H, Math.max(w * 0.7, box.h * H * 0.4));
        const rw = Math.min(W, Math.max(side, w)), x = clamp((box.x + box.w / 2) * W - rw / 2, 0, W - rw), y = clamp(box.y * H - side * 0.08, 0, H - side);
        const r = { x, y, w: rw, h: side };
        out.faces = facesIn(region(src, r, 512), r, W, H);
      }
      out.faces = out.faces.filter((f) => f.w > 0.01 && f.h > 0.01).sort((a, b) => b.w * b.h * b.score - a.w * a.h * a.score).slice(0, 4);
    }
    broken = 0;
  } catch (e) {
    if (++broken >= 2) { const old = [segmenter, detector]; segmenter = detector = null; broken = 0; failedAt = Date.now(); old.forEach((m) => { try { m.close(); } catch (x) { /* already gone */ } }); }   // the graphics chip was taken away: start afresh a little later
    return null;
  }
  return out;
}
