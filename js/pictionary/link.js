/* Pictionary: private messages and voice.
   Everyone in a room shares one channel, so anything meant for one player is locked with a key
   only that player and the sender can work out. */
(() => {
'use strict';
const sub = window.crypto && crypto.subtle, enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (buf) => { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 8192) s += String.fromCharCode.apply(null, a.subarray(i, i + 8192)); return btoa(s); }, un = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

class Seal {
  constructor() { this.keys = new Map(); this.shared = new Map(); this.pub = ''; this.ready = this.make(); }
  async make() { if (!sub) return; try { this.pair = await sub.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveKey']); this.pub = b64(await sub.exportKey('raw', this.pair.publicKey)); } catch (e) { console.warn('private messages unavailable', e); } }
  know(id, pub) { if (id && typeof pub === 'string' && pub.length > 60 && pub.length < 140) this.keys.set(id, pub); }
  knows(id) { return !!(this.pub && this.keys.has(id)); }
  async keyFor(pub) { if (!this.shared.has(pub)) this.shared.set(pub, sub.importKey('raw', un(pub), { name: 'ECDH', namedCurve: 'P-256' }, false, []).then((k) => sub.deriveKey({ name: 'ECDH', public: k }, this.pair.privateKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']))); return this.shared.get(pub); }
  async lock(id, obj) { await this.ready; const pub = this.keys.get(id); if (!this.pub || !pub) return null; const iv = crypto.getRandomValues(new Uint8Array(12)); return { pk: this.pub, iv: b64(iv), d: b64(await sub.encrypt({ name: 'AES-GCM', iv }, await this.keyFor(pub), enc.encode(JSON.stringify(obj)))) }; }
  async open(m) { await this.ready; if (!this.pub || !m || typeof m.d !== 'string') return null; try { return JSON.parse(dec.decode(await sub.decrypt({ name: 'AES-GCM', iv: un(m.iv) }, await this.keyFor(String(m.pk)), un(m.d)))); } catch (e) { return null; } }
}

/* Voice: browsers talk to each other directly; the room only helps them find each other. */
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }];
class Voice {
  /* o: me, send(to, msg), onChange(), say(text) */
  constructor(o) { Object.assign(this, o); this.on = false; this.muted = false; this.mic = null; this.peers = new Map(); this.loud = new Set(); }
  static get able() { return !!(window.RTCPeerConnection && navigator.mediaDevices && navigator.mediaDevices.getUserMedia); }
  async join() {
    if (this.on || this.joining) return; if (!Voice.able) { this.say('Voice chat does not work in this browser'); return; } this.joining = true;
    try { this.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
    catch (e) { this.mic = null; this.say(e && e.name === 'NotAllowedError' ? 'Your mic is blocked, so you can listen but not talk. Allow it in the browser to talk.' : 'No mic found. You can still listen.'); }
    this.joining = false; if (this.gone) { this.gone = false; this.stopMic(); return; } this.on = true; this.muted = !this.mic; if (this.mic) this.watch(this.me, this.mic); this.meter = setInterval(() => this.listen(), 180); this.onChange();
  }
  leave() { if (this.joining) this.gone = true; if (!this.on) return; this.on = false; clearInterval(this.meter); for (const id of [...this.peers.keys()]) this.drop(id); this.stopMic(); this.loud.clear(); if (this.ac) { this.ac.close().catch(() => {}); this.ac = null; } this.onChange(); }
  stopMic() { if (this.mic) this.mic.getTracks().forEach((t) => t.stop()); this.mic = null; this.mine = null; }
  mute(v) { if (!this.mic) { this.say('Allow the mic in your browser, then join voice again'); return; } this.muted = v; this.mic.getAudioTracks().forEach((t) => { t.enabled = !v; }); this.onChange(); }
  /* ids: everyone in the room who has voice on right now */
  sync(ids) { if (!this.on) return; for (const id of ids) if (id !== this.me && !this.peers.has(id)) this.peer(id); for (const id of [...this.peers.keys()]) if (!ids.includes(id)) this.drop(id); }
  peer(id) {
    const pc = new RTCPeerConnection({ iceServers: ICE }), p = { pc, id, polite: this.me < id, busy: false, skip: false, wait: [], audio: new Audio() }; p.audio.autoplay = true; p.audio.setAttribute('playsinline', ''); this.peers.set(id, p);
    pc.ontrack = (e) => { p.audio.srcObject = e.streams[0] || new MediaStream([e.track]); p.audio.play().catch(() => { const go = () => { p.audio.play().catch(() => {}); }; document.addEventListener('pointerup', go, { once: true }); }); p.meter = this.gauge(p.audio.srcObject); };
    pc.onicecandidate = (e) => { if (e.candidate) this.send(id, { c: e.candidate.toJSON() }); };
    pc.onnegotiationneeded = async () => { try { p.busy = true; await pc.setLocalDescription(); this.send(id, { s: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } }); } catch (e) { console.warn('voice', e); } finally { p.busy = false; } };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' && !p.told) { p.told = true; this.say('Voice could not connect on this network. The game carries on as normal.'); } if (pc.connectionState === 'connected') p.told = false; if (pc.connectionState === 'failed' && !p.polite) pc.restartIce(); this.onChange(); };
    if (this.mic) this.mic.getTracks().forEach((t) => pc.addTrack(t, this.mic)); else pc.addTransceiver('audio', { direction: 'recvonly' }); return p;
  }
  drop(id) { const p = this.peers.get(id); if (!p) return; this.peers.delete(id); p.pc.onconnectionstatechange = null; p.pc.close(); p.audio.srcObject = null; this.loud.delete(id); }
  async got(from, m) {
    if (!this.on || !m) return; const p = this.peers.get(from) || this.peer(from), pc = p.pc;
    try {
      if (m.s) { const clash = m.s.type === 'offer' && (p.busy || pc.signalingState !== 'stable'); p.skip = !p.polite && clash; if (p.skip) return; await pc.setRemoteDescription(m.s); for (const c of p.wait.splice(0)) await pc.addIceCandidate(c); if (m.s.type === 'offer') { await pc.setLocalDescription(); this.send(from, { s: { type: pc.localDescription.type, sdp: pc.localDescription.sdp } }); } }
      else if (m.c) { if (!pc.remoteDescription) p.wait.push(m.c); else await pc.addIceCandidate(m.c); }
    } catch (e) { if (!p.skip) console.warn('voice', e); }
  }
  gauge(stream) { try { if (!this.ac) this.ac = new (window.AudioContext || window.webkitAudioContext)(); if (this.ac.state === 'suspended') this.ac.resume().catch(() => {}); const a = this.ac.createAnalyser(); a.fftSize = 512; this.ac.createMediaStreamSource(stream).connect(a); return { a, d: new Uint8Array(512) }; } catch (e) { return null; } }
  watch(id, stream) { this.mine = this.gauge(stream); }
  listen() { const before = [...this.loud].sort().join(); const hear = (id, g) => { let on = false; if (g) { g.a.getByteTimeDomainData(g.d); let s = 0; for (const v of g.d) s += (v - 128) * (v - 128); on = Math.sqrt(s / g.d.length) > 4; } if (on) this.loud.add(id); else this.loud.delete(id); }; hear(this.me, this.muted ? null : this.mine); for (const p of this.peers.values()) hear(p.id, p.meter); if ([...this.loud].sort().join() !== before) this.onLoud(); }
}
window.PictLink = { Seal, Voice };
})();
