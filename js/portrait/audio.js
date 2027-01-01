/* Living Portrait: listens to a song, a clip or the microphone. Nothing is stored or sent. */
import { hear } from './effects.js';
let ac = null, analyser = null, bins = null, wave = null, tap = null;
const wired = new WeakMap();
let song = null, songNode = null, songName = '', songFile = null, mic = null, micNode = null;

export async function wake() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) throw new Error('no audio');
    ac = new AC(); analyser = ac.createAnalyser(); analyser.fftSize = 1024; analyser.smoothingTimeConstant = 0.72;
    bins = new Uint8Array(analyser.frequencyBinCount); wave = new Uint8Array(analyser.fftSize); tap = ac.createMediaStreamDestination ? ac.createMediaStreamDestination() : null;
  }
  if (ac.state === 'suspended') await Promise.race([ac.resume().catch(() => {}), new Promise((r) => setTimeout(r, 600))]);
  return ac;
}

/* a song from this device */
export async function playSong(file) {
  await wake(); stopSong();
  const a = document.createElement('audio'); a.src = URL.createObjectURL(file); a.loop = true;
  songNode = ac.createMediaElementSource(a); songNode.connect(analyser); songNode.connect(ac.destination); if (tap) songNode.connect(tap);
  song = a; songFile = file; songName = (file.name || 'Song').replace(/\.[^.]+$/, '');
  try { await a.play(); } catch (e) { stopSong(); throw e; }
}
export function stopSong() { if (!song) return; try { song.pause(); songNode.disconnect(); URL.revokeObjectURL(song.src); song.removeAttribute('src'); } catch (e) {} song = songNode = songFile = null; songName = ''; }
export const songState = () => (song ? { name: songName, playing: !song.paused } : null);
export async function toggleSong() { if (!song) return; if (song.paused) { await wake(); await song.play().catch(() => {}); } else song.pause(); }

/* the clip's own sound: joined to the analyser and to recordings */
export async function wireClip(v) {
  if (wired.has(v)) return; await wake(); if (wired.has(v)) return;
  const n = ac.createMediaElementSource(v), out = ac.createGain(); n.connect(analyser); n.connect(out); out.connect(ac.destination); if (tap) n.connect(tap); wired.set(v, { n, out });
}
export function clipSpeaker(v, on) { const w = wired.get(v); if (w) w.out.gain.value = on ? 1 : 0; }
export function unwireClip(v) { const w = wired.get(v); if (w) { try { w.n.disconnect(); w.out.disconnect(); } catch (e) {} wired.delete(v); } }

let micAsk = null;
export function startMic() {
  if (mic) return Promise.resolve();
  if (micAsk) return micAsk.then;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject(new Error('no mic'));
  const ask = { off: false };
  ask.then = (async () => {
    await wake(); const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    if (ask.off) { s.getTracks().forEach((t) => t.stop()); return; }
    mic = s; micNode = ac.createMediaStreamSource(s); micNode.connect(analyser);
  })().finally(() => { if (micAsk === ask) micAsk = null; });
  micAsk = ask; return ask.then;
}
export function stopMic() { if (micAsk) { micAsk.off = true; micAsk = null; } if (!mic) return; mic.getTracks().forEach((t) => t.stop()); try { micNode.disconnect(); } catch (e) {} mic = micNode = null; }
export const micOn = () => !!mic;

export function audioTrack() { return tap && tap.stream.getAudioTracks()[0]; }

/* a stretch of a clip or of the song that is playing, ready to go into a film: { blob, from, secs, loop } -> AudioBuffer, or null when it is silent */
export const songNow = () => (song && !song.paused ? { blob: songFile, from: song.currentTime, loop: true } : null);
export async function cut(o) {
  const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext; if (!OC) return null; const raw = await o.blob.arrayBuffer(), probe = new OC(2, 1, 48000); let b; try { b = await probe.decodeAudioData(raw); } catch (e) { return null; }   // a clip without sound
  const c = new OC(2, Math.max(1, Math.round(o.secs * 48000)), 48000), s = c.createBufferSource(); s.buffer = b; s.loop = !!o.loop; s.connect(c.destination); s.start(0, o.from ? o.from % b.duration : 0); return c.startRendering();
}
/* listens to a finished sound at any moment, the way the analyser above hears a live one */
export function reader(b) {
  const N = 1024, L = b.getChannelData(0), R = b.numberOfChannels > 1 ? b.getChannelData(1) : L, re = new Float32Array(N), im = new Float32Array(N), old = new Float32Array(N / 2), out = new Uint8Array(N / 2), wv = new Uint8Array(N);
  return (s, sec) => {
    const at = Math.round(sec * b.sampleRate) - N; for (let i = 0; i < N; i++) { const k = at + i, v = k >= 0 && k < L.length ? (L[k] + R[k]) / 2 : 0, a = i / N * 6.28318; wv[i] = Math.max(0, Math.min(255, 128 * (1 + v))); let r = 0; for (let q = 1, m = i; q < N; q <<= 1, m >>= 1) r = r << 1 | m & 1; re[r] = v * (0.42 - 0.5 * Math.cos(a) + 0.08 * Math.cos(a * 2)); im[r] = 0; }
    for (let n = 2; n <= N; n <<= 1) { const h = n >> 1, w = -6.283185307 / n; for (let j = 0; j < h; j++) { const c = Math.cos(w * j), d = Math.sin(w * j); for (let i = j; i < N; i += n) { const k = i + h, x = re[k] * c - im[k] * d, y = re[k] * d + im[k] * c; re[k] = re[i] - x; im[k] = im[i] - y; re[i] += x; im[i] += y; } } }
    for (let i = 0; i < N / 2; i++) { old[i] = old[i] * 0.72 + Math.hypot(re[i], im[i]) / N * 0.28; out[i] = Math.max(0, Math.min(255, 255 / 70 * (20 * Math.log10(old[i] || 1e-9) + 100))); } return hear(s, out, wv);
  };
}

/* fills { level, bass, mid, treble, bands[32] }, all 0..1 */
export function listen(s) {
  if (!analyser) return s;
  analyser.getByteFrequencyData(bins); analyser.getByteTimeDomainData(wave); return hear(s, bins, wave);
}
