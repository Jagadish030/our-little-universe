/* ════════════════════════════════════════════════════════════════════════
   TOWN WIND — one wind for the whole world.

   • It has a direction, a strength and gusts that travel across the land. All of
     it is worked out from the clock, so both of you feel the same breeze.
   • The weather decides how hard it blows: a calm clear morning, a stiff
     breeze under cloud, a gale in a storm.
   • Leaves, flags, smoke, rain, snow, clouds, waves, sails and boats all ask here.

   Loaded before the scripts that use it. Reads nothing from the database.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
'use strict';
const TW = window.TownWind = { speed: 3, dir: 0.5, x: 0, z: 0, gust: 0, force: null };
const PI = Math.PI, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k;
const h1 = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const n1 = (x) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(h1(i % 9973), h1((i + 1) % 9973), u); };

/* shader side: uWV = direction × strength (0 calm … ~1.6 gale), uWP = how far the gusts have travelled, uSea = height of the waves */
TW.U = { uWV: { value: { x: 0.4, y: 0.1 } }, uWP: { value: 0 }, uWF: { value: 0 }, uSea: { value: 1 } };

/* strength in metres a second at a place: gusts are long bands that drift with the wind */
TW.at = (x, z, out) => {
  const d = TW, a = x * d.dx + z * d.dz, b = -x * d.dz + z * d.dx, p = TW.U.uWP.value, g = 0.5 + 0.5 * Math.sin(a * 0.045 - p * 0.9 + 1.3 * Math.sin(b * 0.021 + p * 0.13)), g2 = 0.5 + 0.5 * Math.sin(a * 0.13 - p * 2.1 + b * 0.05), k = 0.62 + 0.52 * g * g + 0.18 * g2, s = d.speed * k;
  out = out || {}; out.x = d.dx * s; out.z = d.dz * s; out.s = s; out.k = k; return out;
};
TW.dx = 0.88; TW.dz = 0.47;

/* names a sailor would use, for the little wind read-outs */
TW.word = (s) => (s < 1.5 ? 'calm' : s < 4 ? 'light breeze' : s < 7.5 ? 'breeze' : s < 12 ? 'strong wind' : 'gale');
TW.compass = (dx, dz) => { const a = Math.atan2(-dx, dz) * 180 / PI, k = Math.round(((a % 360) + 360) % 360 / 45) % 8; return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][k]; };   // where it blows from; north is -z

let sea = null;
TW.step = (dt) => {
  dt = Math.min(dt || 0.016, 0.1); const t = Date.now() / 1000, w = window.TownPlus && TownPlus.Weather ? TownPlus.Weather : null, k = w ? w.k : { rain: 0, snow: 0, fog: 0, cloud: 0.35 }, storm = w && w.cur === 'storm' ? 1 : 0;
  // mostly off the sea, swinging slowly through a wide arc
  const want = 0.45 + (n1(t / 2100) - 0.5) * 2.6 + (n1(t / 260 + 77) - 0.5) * 0.5, base = 1.6 + 4.6 * n1(t / 1500 + 31) * n1(t / 420 + 5) + 1.6 * clamp((k.cloud || 0) - 0.35, 0, 1) + 3.2 * Math.min(1.2, k.rain || 0) + 1.4 * (k.snow || 0) + 6.5 * storm, calm = 1 - 0.6 * clamp(k.fog || 0, 0, 1);
  const sp = TW.force != null ? TW.force : base * calm, f = Math.min(1, dt * 0.35); let da = want - TW.dir; da = Math.atan2(Math.sin(da), Math.cos(da));
  if (sea == null) { TW.dir = want; TW.speed = sp; } else { TW.dir += da * Math.min(1, dt * 0.05); TW.speed += (sp - TW.speed) * f; }
  TW.dx = Math.cos(TW.dir); TW.dz = Math.sin(TW.dir); TW.x = TW.dx * TW.speed; TW.z = TW.dz * TW.speed;
  const u = TW.U; u.uWP.value = (u.uWP.value + dt * (0.5 + TW.speed * 0.16)) % 62831.853; u.uWF.value = (u.uWF.value + dt * (1.4 + TW.speed * 0.42)) % 62831.853;
  const s = clamp(TW.speed / 8, 0.05, 1.7); u.uWV.value.x = TW.dx * s; u.uWV.value.y = TW.dz * s;
  const hs = clamp(0.42 + TW.speed * 0.105, 0.45, 2.1); sea = sea == null ? hs : sea + (hs - sea) * Math.min(1, dt * 0.06); u.uSea.value = sea;   // waves take their time to build and to settle
  const P = window.CASTLE_PLAYER; if (P) TW.gust = TW.at(P.x, P.z).k;
};

/* ── cloth: any flag made of a plane whose free edge is +x. It streams down-wind, ripples faster in a gust and hangs when it is calm ── */
const FLAGS = [];
TW.flag = (mesh, o) => {
  const p = mesh.geometry.attributes.position, b = Float32Array.from(p.array); let L = 0.1; for (let i = 0; i < p.count; i++) L = Math.max(L, b[i * 3]);
  FLAGS.push(Object.assign({ m: mesh, p, b, L, ph: Math.random() * 6, yaw: mesh.rotation.y, wx: null }, o || {})); mesh.frustumCulled = false; return mesh;
};
const tmp = {};
TW.flags = (dt, cam) => {
  for (const f of FLAGS) {
    const e = f.m.matrixWorld.elements; if (cam && Math.hypot(e[12] - cam.x, e[14] - cam.z) > 160) continue;
    const w = TW.at(e[12], e[14], tmp), k = clamp(w.s / 6, 0, 1.6), lift = clamp(w.s / 4.2, 0.08, 1), drop = 1 - lift; f.ph += dt * (2.2 + w.s * 1.35);
    // turn the free edge down-wind (allowing for whatever it is mounted on)
    let py = 0; if (f.m.parent) { const q = f.m.parent.matrixWorld.elements; py = Math.atan2(-q[2], q[0]); } const want = Math.atan2(-TW.dz, TW.dx) - py; let d = want - f.m.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); f.m.rotation.y += d * Math.min(1, dt * (0.5 + k));
    for (let i = 0; i < f.p.count; i++) { const X = f.b[i * 3], Y = f.b[i * 3 + 1], u = X / f.L, amp = (0.05 + 0.1 * k) * f.L * u; f.p.array[i * 3] = X * (1 - drop * 0.55 * u); f.p.array[i * 3 + 1] = Y - drop * X * 0.85; f.p.array[i * 3 + 2] = Math.sin(f.ph - u * 6.2 + Y * 1.1) * amp + Math.sin(f.ph * 1.7 - u * 11) * amp * 0.28; }
    f.p.needsUpdate = true;
  }
};
TW.init = (C) => { window.CASTLE_PLAYER = C.player; const F = new URLSearchParams(location.search).get('wind'); if (F) TW.force = +F; TW.step(0.016); C.frameHooks.unshift((dt) => { TW.step(dt); if (C.player.out) TW.flags(Math.min(dt, 0.05), C.camera.position); }); };
})();
