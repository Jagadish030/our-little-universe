/* ─── The diary's lock ───
   A locked diary is scrambled with its own random key. That key is itself
   scrambled with the passcode and only that scrambled copy is ever stored,
   so nobody can read the pages without the passcode: not the other person,
   not someone with the database open. There is no way back in without it.

   This sits inside the site's own encryption, it does not replace it. */
window.createOluDiaryLock = function createOluDiaryLock() {
    'use strict';
    const ENV = 'olu-lock-1.', TEXT = 'olu-sealed-1.', FILE = new TextEncoder().encode('OLUDIARY');
    const ROUNDS = 600000, LEAST = 8;
    const enc = new TextEncoder(), dec = new TextDecoder();
    const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
    const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
    const un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    const about = (who) => enc.encode('olu-diary:' + who);
    const join = (...l) => { const out = new Uint8Array(l.reduce((n, x) => n + x.length, 0)); let at = 0; l.forEach((x) => { out.set(x, at); at += x.length; }); return out; };

    async function fromPass(pass, salt, rounds) {
        const base = await crypto.subtle.importKey('raw', enc.encode(pass.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']);
        return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    }
    /* the name of a key: pages carry it, so half-finished work can be told apart */
    const nameOf = (env) => (env || '').slice(ENV.length).split('.')[0];
    async function wrap(raw, pass, who, name) {
        const s = rand(16), n = rand(12), k = await fromPass(pass, s, ROUNDS);
        const w = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: n, additionalData: about(who) }, k, raw));
        return ENV + name + '.' + b64(enc.encode(JSON.stringify({ r: ROUNDS, s: b64(s), n: b64(n), w: b64(w) })));
    }
    /* the diary's own key, or null when the passcode is wrong */
    async function unwrap(env, pass, who) {
        let e;
        try { e = JSON.parse(dec.decode(un64(env.slice(ENV.length).split('.')[1]))); } catch (x) { throw new Error('This lock could not be read.'); }
        const k = await fromPass(pass, un64(e.s), e.r);
        try { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(e.n), additionalData: about(who) }, k, un64(e.w))); } catch (x) { return null; }
    }
    const usable = (raw) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

    async function create(pass, who) { const raw = rand(32), name = [...rand(5)].map((b) => b.toString(16).padStart(2, '0')).join(''); return { env: await wrap(raw, pass, who, name), key: await usable(raw) }; }
    async function open(env, pass, who) { const raw = await unwrap(env, pass, who); return raw ? usable(raw) : null; }
    /* a new passcode for the same key, so the pages need not be rewritten */
    async function change(env, was, now, who) { const raw = await unwrap(env, was, who); return raw ? wrap(raw, now, who, nameOf(env)) : null; }

    /* ── a fingerprint instead of typing ──
       The phone keeps a secret that it only gives out for a fingerprint or a
       face. The diary's key is scrambled with that secret and kept on this
       phone alone. The passcode goes on working next to it. */
    const FINGER = enc.encode('olu-diary-finger-1');
    async function fingerReady() {
        try { const P = window.PublicKeyCredential; if (!P || !window.isSecureContext || !await P.isUserVerifyingPlatformAuthenticatorAvailable()) return false; if (P.getClientCapabilities) { const c = await P.getClientCapabilities(); if (c['extension:prf'] === false) return false; } return true; } catch (e) { return false; }
    }
    async function fingerKey(secret) { const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(32), info: FINGER }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
    const secretOf = (c) => { const r = (c.getClientExtensionResults().prf || {}).results; return r && r.first ? new Uint8Array(r.first) : null; };
    const askFinger = async (id, salt, signal) => secretOf(await navigator.credentials.get({ signal, publicKey: { challenge: rand(32), rpId: location.hostname, allowCredentials: [{ type: 'public-key', id }], userVerification: 'required', timeout: 60000, extensions: { prf: { eval: { first: salt } } } } }));
    async function makeFinger(env, pass, who) {
        const raw = await unwrap(env, pass, who); if (!raw) return null; const salt = rand(32);
        const c = await navigator.credentials.create({ publicKey: { challenge: rand(32), rp: { id: location.hostname, name: 'Our diary' }, user: { id: enc.encode('olu-diary-' + who), name: 'Diary ' + who, displayName: 'Diary ' + who }, pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'required', requireResidentKey: true, userVerification: 'required' }, attestation: 'none', timeout: 60000, extensions: { prf: { eval: { first: salt } } } } });
        const id = new Uint8Array(c.rawId), secret = secretOf(c) || ((c.getClientExtensionResults().prf || {}).enabled === false ? null : await askFinger(id, salt)); if (!secret) throw Object.assign(new Error('This phone cannot do that'), { name: 'NoFinger' });
        const n = rand(12), w = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: n, additionalData: about(who) }, await fingerKey(secret), raw)); return { v: 1, name: nameOf(env), id: b64(id), s: b64(salt), n: b64(n), w: b64(w) };
    }
    async function openFinger(f, who, signal) { const secret = await askFinger(un64(f.id), un64(f.s), signal); if (!secret) return null; return usable(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(f.n), additionalData: about(who) }, await fingerKey(secret), un64(f.w)))); }

    async function seal(key, bytes) { const iv = rand(12); return join(iv, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes))); }
    async function unseal(key, bytes) { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12))); }

    const isSealed = (s) => typeof s === 'string' && s.startsWith(TEXT);
    async function sealText(key, s) { return s ? TEXT + b64(await seal(key, enc.encode(s))) : s; }
    async function openText(key, s) { return isSealed(s) ? dec.decode(await unseal(key, un64(s.slice(TEXT.length)))) : s; }

    const isSealedFile = (u) => u.length > 36 && FILE.every((x, i) => u[i] === x);
    async function sealFile(key, u) { return join(FILE, await seal(key, u)); }
    async function openFile(key, u) { return isSealedFile(u) ? unseal(key, u.slice(FILE.length)) : u; }

    /* what a settings row says: open, an old 4-6 digit passcode, or truly locked */
    function kind(row) { const h = row && row.passcode_hash; return typeof h === 'string' && h.startsWith(ENV) ? 'true' : row && row.has_lock && h ? 'old' : 'none'; }
    async function matchesOld(hash, pass) {
        const u = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(pass)));
        return [...u].map((b) => b.toString(16).padStart(2, '0')).join('') === hash;
    }
    /* a plain reason why a passcode is too easy to guess, or '' when it is fine */
    function weak(p) {
        if (p.length < LEAST) return `Use at least ${LEAST} characters. A short sentence works well.`;
        if (new Set(p.toLowerCase()).size < 4) return 'That is too easy to guess. Use more different letters.';
        if (/^\d+$/.test(p) && p.length < 12) return 'Only numbers is too easy to guess. Add some letters or a few words.';
        if (/^(password|iloveyou|qwerty|12345|abcdef)/i.test(p)) return 'That is one of the first things people try. Pick something only you would say.';
        return '';
    }
    return { fingerReady, makeFinger, openFinger, create, open, change, kind, nameOf, matchesOld, weak, isSealed, sealText, openText, isSealedFile, sealFile, openFile, isEnv: (s) => typeof s === 'string' && s.startsWith(ENV) };
};
