/* Living Portrait: listens to a song, a clip or the microphone. Nothing is stored or sent. */
let ac = null, analyser = null, bins = null, wave = null, tap = null;
const wired = new WeakMap();
let song = null, songNode = null, songName = '', mic = null, micNode = null;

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
  song = a; songName = (file.name || 'Song').replace(/\.[^.]+$/, '');
  try { await a.play(); } catch (e) { stopSong(); throw e; }
}
export function stopSong() { if (!song) return; try { song.pause(); songNode.disconnect(); URL.revokeObjectURL(song.src); song.removeAttribute('src'); } catch (e) {} song = songNode = null; songName = ''; }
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

/* fills { level, bass, mid, treble, bands[32] }, all 0..1 */
export function listen(s) {
  if (!analyser) return s;
  analyser.getByteFrequencyData(bins); analyser.getByteTimeDomainData(wave);
  let e = 0; for (let i = 0; i < wave.length; i += 2) { const v = (wave[i] - 128) / 128; e += v * v; }
  const lv = Math.min(1, Math.sqrt(e / (wave.length / 2)) * 2.6), avg = (a, b) => { let t = 0; for (let i = a; i < b; i++) t += bins[i]; return t / (b - a) / 255; }, up = (o, v) => o + (v - o) * (v > o ? 0.6 : 0.16);
  s.level = up(s.level, lv); s.bass = up(s.bass, Math.pow(avg(1, 6), 1.6)); s.mid = up(s.mid, avg(8, 60)); s.treble = up(s.treble, avg(80, 240));
  for (let i = 0; i < 32; i++) { const a = Math.floor(1 + Math.pow(i / 32, 1.8) * 260), b = Math.max(a + 1, Math.floor(1 + Math.pow((i + 1) / 32, 1.8) * 260)); s.bands[i] = up(s.bands[i], avg(a, b)); }
  return s;
}
