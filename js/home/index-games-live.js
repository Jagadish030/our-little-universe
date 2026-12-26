/* ═══════════════════════════════════════════════════════════
   Mini games, part 3 of 3: the live ones, Air Hockey, Tug of War
   and Reaction Race, and the "come and play" invitation.

   All three work the same three ways: online (a waiting room, both
   tap ready, it counts down on both screens), side by side on one
   device, or against the computer. Online, J's device keeps the
   official score so the two screens can never disagree.
   ═══════════════════════════════════════════════════════════ */
(function () {
    'use strict';

    window.addOluLiveGames = function (G) {
        const { d, S, K, add, me, them, letter, face, plural, vsBar, namesFor, tallyHtml, LEVEL, ALL3, art } = G;
        const { C, HEART, STAR, h, sound, pick, other, move, calm } = K;
        const HOST = 1;
        const now = () => performance.now();

        /* ═══ Invitations ═══ */
        let invites = null, card = null, lastAsk = 0;
        const answered = new Set();
        const inEmbed = new URLSearchParams(location.search).get('embed') === 'games';
        function startInvites() {
            if (invites || !S || inEmbed || !d.getIdentity()) return;
            const box = invites = S.channel('olu-invites', { config: { private: true, broadcast: { self: false } } })
                .on('broadcast', { event: 'ask' }, ({ payload: p }) => { if (p && p.to === me() && GAMES_LIVE[p.id]) showInvite(p); })
                .on('broadcast', { event: 'answer' }, ({ payload: p }) => { if (p && p.to === me()) answered.forEach(f => f(p)); });
            S.realtime.setAuth().catch(() => {}).then(() => box.subscribe());
        }
        const GAMES_LIVE = { chooseAirHockey: 'Air Hockey', chooseTugOfWar: 'Tug of War', chooseReactionRace: 'Reaction Race' };
        function closeInvite() { if (card) { const c = card; card = null; const a = move(c, [{ opacity: 1 }, { opacity: 0, transform: 'translate(-50%, 16px)' }], { duration: 180 }); if (a) a.onfinish = () => c.remove(); else c.remove(); } }
        function showInvite(p) {
            const cur = G.current, site = document.getElementById('siteContent');
            if (site.classList.contains('hidden') || (cur && cur.id === p.id && cur.ui.inLobby)) return;
            closeInvite();
            const from = letter(other(me()));
            const el = card = h(`<div class="gm-invite" role="alertdialog" aria-label="${from} wants to play">${art({ chooseAirHockey: 'hockey', chooseTugOfWar: 'tug', chooseReactionRace: 'race' }[p.id])}<div><b>${from} wants to play</b><span>${GAMES_LIVE[p.id]}</span></div><button type="button" class="add-btn">Join</button><button type="button" class="gm-round" aria-label="Not now">${d.icon('close')}</button></div>`);
            const [join, no] = el.querySelectorAll('button');
            const reply = yes => invites.send({ type: 'broadcast', event: 'answer', payload: { to: other(me()), id: p.id, yes } });
            join.addEventListener('click', () => { closeInvite(); reply(true); joinGame(p.id); });
            no.addEventListener('click', () => { closeInvite(); reply(false); });
            document.body.append(el);
            sound.good(2);
            d.haptic([20, 60, 20]);
            move(el, [{ opacity: 0, transform: 'translate(-50%, 30px) scale(.95)' }, { opacity: 1, transform: 'translate(-50%, 0)' }], { duration: 380 });
            setTimeout(() => { if (card === el) closeInvite(); }, 30000);
        }
        function joinGame(id) {
            ['chat', 'settings', 'justUs'].forEach(d.backableClose);
            if (d.wall.classList.contains('hidden')) document.getElementById('gamesToggleBtn').click();
            G.openGame(id, { mode: 'online' });
            const ui = G.current.ui;
            G.begin(ui, { mode: 'online', secs: '15', level: 'mid', ready: true });
        }

        /* ═══ The waiting room and the line between two devices ═══
           run(net) starts a round. net.send / net.on carry the game;
           with one device they simply have nobody at the other end. */
        function session(u, o, { key, id, run }) {
            const online = o.mode === 'online', mine = me();
            const net = { online, host: !online || mine === HOST, mine, send() {}, on() {}, again: null };
            if (!online) {
                net.again = () => { u.clear(); u.playing = true; run(net, o, true); countdown(u, () => net.begin()); };
                net.again();
                return;
            }
            function clearScene() { u.rewind(base); u.hideOver(); [...u.body.children].forEach(c => { if (!c.classList.contains('gm-lobby')) c.remove(); }); }
            if (!S) { u.body.append(h('<p class="gm-status">This needs a connection.</p>')); return; }

            const sid = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, at = Date.now();
            let ready = 0, used = { me: 0, them: 0 }, roundOn = false, handlers = {}, rounds = new Set(), goneAt = 0, asked = '', base = 0;
            const lobby = h(`<div class="gm-lobby"><div class="gm-seats">${[1, 2].map(n => `<div class="gm-chair p${n}"><span class="gm-face p${n}">${face(n)}</span><b>${letter(n)}</b><small></small></div>`).join(`<span class="gm-vs-heart"><svg viewBox="-13 -12 26 25" aria-hidden="true"><path d="${HEART}"/></svg></span>`)}</div><p class="gm-status" role="status"></p><div class="gm-row"><button type="button" class="add-btn" data-b="ready">I’m ready</button><button type="button" class="fav-filter-btn" data-b="ask">Invite ${them()}</button></div></div>`);
            const status = lobby.querySelector('.gm-status'), readyBtn = lobby.querySelector('[data-b="ready"]'), askBtn = lobby.querySelector('[data-b="ask"]');
            u.body.append(lobby);
            u.inLobby = true;

            const ch = S.channel(`olu-live-${key}`, { config: { private: true, broadcast: { self: false }, presence: { key: sid } } })
                .on('presence', { event: 'sync' }, look)
                .on('broadcast', { event: 'g' }, ({ payload: p }) => {
                    if (!p || !u.alive) return;
                    if (p.e === 'start') { if (mine !== HOST) launch(p.r, p.opt, 3000 - p.ago); return; }
                    if (p.r && p.r !== net.round) return;
                    if (handlers[p.e]) handlers[p.e](p);
                });
            let left = false;
            S.realtime.setAuth().catch(() => {}).then(() => { if (!left) ch.subscribe(s => { if (s === 'SUBSCRIBED') tell(); else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') status.textContent = 'Connecting again'; }); });
            u.onLeave(() => { left = true; u.inLobby = false; S.removeChannel(ch); });
            const tell = () => ch.track({ who: mine, sid, at, ready }).catch(() => {});
            const people = () => Object.values(ch.presenceState()).flat().filter(p => p.who === 1 || p.who === 2).sort((a, b) => a.at - b.at || (a.sid < b.sid ? -1 : 1));
            const first = who => people().find(p => p.who === who);

            function look() {
                if (!u.alive) return;
                const mineIn = first(mine), partner = first(other(mine));
                if (partner) goneAt = 0;
                else if (roundOn && !goneAt) goneAt = now();
                if (!roundOn) paint(mineIn, partner);
                if (mine === HOST && !roundOn && mineIn && mineIn.sid === sid && partner && ready && ready !== used.me && partner.ready && partner.ready !== used.them) {
                    used = { me: ready, them: partner.ready };
                    const r = `${Date.now()}`, t = now(), send = () => u.alive && ch.send({ type: 'broadcast', event: 'g', payload: { e: 'start', r, opt: { secs: o.secs }, ago: Math.round(now() - t) } });
                    send();
                    setTimeout(send, 350);
                    setTimeout(send, 900);
                    launch(r, { secs: o.secs }, 3000);
                }
            }
            function paint(mineIn, partner) {
                const twice = mineIn && mineIn.sid !== sid, here = partner || d.partner().online;
                lobby.querySelectorAll('.gm-chair').forEach((c, i) => {
                    const n = i + 1, p = n === mine ? { ready } : partner, on = !!p, rdy = on && p.ready && p.ready !== (n === mine ? used.me : used.them);
                    c.classList.toggle('in', on);
                    c.classList.toggle('ready', !!rdy);
                    c.querySelector('small').textContent = rdy ? 'ready' : on ? 'here' : 'not here yet';
                });
                const isReady = ready && ready !== used.me;
                readyBtn.disabled = !!isReady || twice;
                readyBtn.textContent = isReady ? 'Ready' : 'I’m ready';
                askBtn.hidden = !!partner;
                askBtn.disabled = !here || now() - lastAsk < 8000 && lastAsk > 0;
                status.textContent = twice ? 'You already have this game open on another device.' :
                    partner ? (isReady ? `Waiting for ${them()} to be ready.` : partner.ready && partner.ready !== used.them ? `${them()} is ready. Your turn.` : `${them()} is here. Tap ready, both of you.`) :
                    asked || (here ? `${them()} is on the site. Send an invite.` : `${them()} isn’t on the site right now. You can wait here, or go back and play the computer.`);
            }
            const beReady = () => { ready = Date.now(); tell(); sound.tap(); look(); };
            readyBtn.addEventListener('click', beReady);
            askBtn.addEventListener('click', () => {
                startInvites();
                if (!invites) return;
                lastAsk = now();
                asked = `Invite sent. Waiting for ${them()}.`;
                invites.send({ type: 'broadcast', event: 'ask', payload: { to: other(mine), id } });
                sound.good(1);
                look();
                u.wait(8100, look);
            });
            const onAnswer = p => { if (p.id !== id) return; asked = p.yes ? `${them()} is on the way.` : `${them()} can’t play right now.`; look(); };
            answered.add(onAnswer);
            u.onLeave(() => answered.delete(onAnswer));
            u.onPartner = look;

            net.on = (e, fn) => { handlers[e] = fn; };
            net.send = (e, p) => ch.send({ type: 'broadcast', event: 'g', payload: { e, r: net.round, ...p } });
            net.partnerGone = () => goneAt && now() - goneAt > 5000;
            net.over = () => { roundOn = false; };
            net.again = () => { net.over(); clearScene(); lobby.hidden = false; u.inLobby = true; beReady(); };
            u.every(1000, () => {
                if (roundOn && net.partnerGone() && net.stop) {
                    const stop = net.stop;
                    net.stop = null;
                    stop();
                    net.over();
                    u.over({ who: 'draw', title: `${them()} left the game`, sub: 'This round doesn’t count.', again: net.again, againLabel: 'Wait for them', quiet: true });
                }
            });
            function launch(r, opt, left) {
                if (rounds.has(r)) return;
                rounds.add(r);
                net.round = r;
                handlers = {};
                roundOn = true;
                goneAt = 0;
                used = { me: ready || used.me, them: (first(other(mine)) || {}).ready || used.them };
                u.inLobby = false;
                lobby.hidden = true;
                clearScene();
                run(net, { ...o, ...opt, mode: 'online' }, true);
                countdown(u, () => net.begin && net.begin(), left);
            }
            base = u.mark();
            look();
            if (o.ready) beReady();
        }
        /* 3, 2, 1 over whatever is on the table */
        function countdown(u, done, left) {
            const el = h('<div class="gm-count" aria-live="assertive"><b></b></div>'), b = el.firstElementChild;
            const total = Math.max(600, left || 2400), step = total / 3;
            u.root.append(el);
            u.onLeave(() => el.remove());
            [3, 2, 1].forEach((n, i) => u.wait(i * step, () => { b.textContent = n; sound.tick(); d.haptic(10); move(b, [{ transform: 'scale(1.7)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: .35 }, { transform: 'scale(.8)', opacity: .2 }], { duration: step }); }));
            u.wait(total, () => { sound.tick(true); el.remove(); done(); });
        }
        async function tableTally(table) {
            const t = { 1: 0, 2: 0 };
            if (!S) return t;
            const { data } = await S.from(table).select('winner');
            (data || []).forEach(r => { if (r.winner === 'J') t[1]++; else if (r.winner === 'M') t[2]++; });
            return t;
        }
        const liveScores = table => async o => { if (o.mode !== 'online') return ''; const t = await tableTally(table); return t[1] + t[2] ? tallyHtml(t) : ''; };
        const winner = (u, o, net, who, sub) => {
            const lost = o.mode !== 'same' && who !== 'draw' && who !== net.mine;
            if (net.over) net.over();
            u.over({ who, title: who === 'draw' ? 'A draw' : o.mode === 'bot' ? (lost ? 'The computer wins' : 'You win!') : `${letter(who)} wins!`, sub, again: net.again, againLabel: 'Rematch', lost });
        };
        /* Every live game draws its scene first (so it shows behind the
           countdown) and starts moving when begin() is called. */
        const staged = make => (net, o, later) => { const go = make(net, o); if (later) net.begin = go; else go(); };

        /* ═══ AIR HOCKEY ═══
           The table is 1 wide and 1.6 long; J's goal is at the top (y 0),
           M's at the bottom. Whoever is holding the phone sees their own
           side at the bottom. */
        const TL = 1.6, PR = .046, MR = .088, GH = .17, VMAX = 2.7;
        function hockey(u, o) {
            session(u, o, {
                key: 'hockey', id: 'chooseAirHockey',
                run: staged((net, o) => {
                    const mine = net.mine, same = o.mode === 'same', bot = o.mode === 'bot', flip = !same && mine === 1;
                    const bar = vsBar(namesFor(o.mode)), wrap = h('<div class="gm-rink"><canvas aria-label="Air hockey table. Drag your paddle."></canvas><span class="gm-shout" hidden></span></div>'), cv = wrap.firstElementChild, shout = wrap.lastElementChild, x = cv.getContext('2d');
                    const hint = h(`<p class="gm-status">${same ? 'J plays the top, M plays the bottom.' : 'Drag your paddle.'} First to 5.</p>`);
                    u.body.append(bar.el, wrap, hint);
                    let W = 0, H = 0, on = false, live = true, freeze = 0, stuck = 0, idle = 0, fromHost = 0, fromGuest = 0, sent = 0, myHit = 0, fix = { x: 0, y: 0 };
                    const puck = { x: .5, y: TL / 2, vx: 0, vy: 0 }, trail = [], score = { 1: 0, 2: 0 };
                    const pads = { 1: { x: .5, y: .22, vx: 0, vy: 0, tx: .5, ty: .22 }, 2: { x: .5, y: TL - .22, vx: 0, vy: 0, tx: .5, ty: TL - .22 } };
                    const glow = { 1: 0, 2: 0 };
                    let splash = null;
                    bar.set({ score, sub: { 1: 'goals', 2: 'goals' } });
                    const size = () => { const r = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * r; cv.height = H * r; x.setTransform(r, 0, 0, r, 0, 0); };
                    size();
                    u.on(window, 'resize', size);
                    const px = p => [p.x * W, (flip ? TL - p.y : p.y) * W];
                    const clampPad = (n, a, b) => [Math.max(MR, Math.min(1 - MR, a)), n === 1 ? Math.max(MR, Math.min(TL / 2 - MR * .55, b)) : Math.max(TL / 2 + MR * .55, Math.min(TL - MR, b))];

                    /* fingers */
                    const held = new Map();
                    const drag = (n, e) => {
                        const r = cv.getBoundingClientRect();
                        const a = (e.clientX - r.left) / r.width;
                        let b = (e.clientY - r.top) / r.height * TL;
                        if (flip) b = TL - b;
                        const lift = e.pointerType === 'touch' ? .07 : 0;
                        b += n === 1 ? lift : -lift;
                        [pads[n].tx, pads[n].ty] = clampPad(n, a, b);
                    };
                    cv.addEventListener('pointerdown', e => {
                        e.preventDefault();
                        const r = cv.getBoundingClientRect(), n = same ? ((e.clientY - r.top) / r.height < .5 ? 1 : 2) : mine;
                        held.set(e.pointerId, n);
                        try { cv.setPointerCapture(e.pointerId); } catch (_) {}
                        drag(n, e);
                    });
                    cv.addEventListener('pointermove', e => { const n = held.get(e.pointerId) || (e.pointerType === 'mouse' && !same ? mine : 0); if (n) drag(n, e); });
                    ['pointerup', 'pointercancel'].forEach(k => cv.addEventListener(k, e => held.delete(e.pointerId)));
                    const keys = {};
                    u.on(document, 'keydown', e => { if (/^Arrow/.test(e.key) && !same) { keys[e.key] = 1; e.preventDefault(); } });
                    u.on(document, 'keyup', e => { delete keys[e.key]; });

                    /* physics, in small steps so nothing passes through anything */
                    function padStep(n, dt) {
                        const p = pads[n], far = net.online && n !== mine;
                        let dx = p.tx - p.x, dy = p.ty - p.y;
                        const dist = Math.hypot(dx, dy), cap = (bot && n !== mine ? p.cap || 1 : 6) * dt;
                        const k = far ? Math.min(1, dt * 26) : dist > cap ? cap / dist : 1;
                        dx *= k; dy *= k;
                        p.x += dx; p.y += dy;
                        p.vx = dx / dt; p.vy = dy / dt;
                    }
                    function bounce(n) {
                        const p = pads[n], dx = puck.x - p.x, dy = puck.y - p.y, dist = Math.hypot(dx, dy) || .0001;
                        if (dist >= PR + MR) return;
                        const nx = dx / dist, ny = dy / dist, rel = (puck.vx - p.vx) * nx + (puck.vy - p.vy) * ny;
                        puck.x = p.x + nx * (PR + MR);
                        puck.y = p.y + ny * (PR + MR);
                        if (rel < 0) {
                            puck.vx -= 1.82 * rel * nx;
                            puck.vy -= 1.82 * rel * ny;
                            const power = Math.min(1, -rel / 3);
                            glow[n] = 1;
                            idle = 0;
                            if (power > .04) { sound.hit(power); if (n === mine || same) d.haptic(6 + Math.round(power * 16)); }
                            if (net.online && !net.host && n === mine) myHit = now();
                            if (net.online && net.host) sent = 1;
                        }
                    }
                    function puckStep(dt) {
                        puck.x += puck.vx * dt;
                        puck.y += puck.vy * dt;
                        const drag = Math.exp(-.3 * dt), mouth = Math.abs(puck.x - .5) < GH - PR * .35;
                        puck.vx *= drag;
                        puck.vy *= drag;
                        const past = puck.y < 0 || puck.y > TL;
                        if (past) { const lo = .5 - GH + PR * .6, hi = .5 + GH - PR * .6; if (puck.x < lo) { puck.x = lo; puck.vx = Math.abs(puck.vx); } if (puck.x > hi) { puck.x = hi; puck.vx = -Math.abs(puck.vx); } }
                        else {
                            if (puck.x < PR) { puck.x = PR; if (puck.vx < -.15) sound.wall(); puck.vx = Math.abs(puck.vx) * .94; }
                            if (puck.x > 1 - PR) { puck.x = 1 - PR; if (puck.vx > .15) sound.wall(); puck.vx = -Math.abs(puck.vx) * .94; }
                            if (!mouth) {
                                if (puck.y < PR) { puck.y = PR; if (puck.vy < -.15) sound.wall(); puck.vy = Math.abs(puck.vy) * .94; }
                                if (puck.y > TL - PR) { puck.y = TL - PR; if (puck.vy > .15) sound.wall(); puck.vy = -Math.abs(puck.vy) * .94; }
                            }
                        }
                        bounce(1);
                        bounce(2);
                        puck.x = Math.max(PR, Math.min(1 - PR, puck.x));
                        const v = Math.hypot(puck.vx, puck.vy);
                        if (v > VMAX) { puck.vx *= VMAX / v; puck.vy *= VMAX / v; }
                    }
                    function place(serveTo) { Object.assign(puck, { x: .5, y: serveTo === 1 ? TL / 2 - .16 : serveTo === 2 ? TL / 2 + .16 : TL / 2, vx: 0, vy: 0 }); trail.length = 0; fix = { x: 0, y: 0 }; idle = 0; }
                    function goal(who) {
                        glow[who] = 1;
                        bar.set({ score });
                        shout.textContent = 'Goal!';
                        shout.className = `gm-shout p${who}`;
                        shout.hidden = false;
                        move(shout, [{ transform: 'translate(-50%,-50%) scale(.3) rotate(-8deg)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.12) rotate(-4deg)', opacity: 1, offset: .3 }, { transform: 'translate(-50%,-50%) rotate(-4deg)', opacity: 1, offset: .8 }, { transform: 'translate(-50%,-60%) rotate(-4deg)', opacity: 0 }], { duration: 1150 });
                        u.wait(1150, () => { shout.hidden = true; });
                        splash = { n: other(who), t: 1 };
                        sound.good(4);
                        d.haptic([20, 30, 20]);
                    }
                    function scored(who) {
                        score[who]++;
                        freeze = 1.25;
                        goal(who);
                        const done = score[who] >= 5;
                        net.send('goal', { who, j: score[1], m: score[2], done });
                        if (done) end(who); else place(other(who));
                    }
                    async function end(who) {
                        on = false;
                        net.stop = null;
                        u.wait(900, () => winner(u, o, net, who, `${score[who]} to ${score[other(who)]}.`));
                        if (net.online && net.host) { const { error } = await S.from('air_hockey_scores').insert({ winner: letter(who), j_score: score[1], m_score: score[2] }); if (error) console.error('Could not save the match:', error); }
                    }
                    /* the computer: guards its goal, and when the puck is on its
                       side gets behind it and shoots at yours */
                    const skill = { easy: { cap: .42, miss: .3, hit: .6 }, mid: { cap: .85, miss: .14, hit: 1.2 }, hard: { cap: 2.3, miss: .06, hit: 2.8 } }[o.level] || {};
                    let wob = 0, aimX = .5, shot = false;
                    function think(dt) {
                        /* worked out as if its goal were at y 0 */
                        const n = other(mine), p = pads[n], top = n === 1, up = v => top ? v : TL - v;
                        const y = up(puck.y), vy = top ? puck.vy : -puck.vy, py = up(p.y);
                        wob += dt;
                        p.cap = skill.cap;
                        const mineNow = y < TL / 2 - .02 && vy < 1;
                        if (!mineNow) {
                            shot = false;
                            aimX = .5 + (Math.random() - .5) * (GH + skill.miss * 3);
                            /* wait on the line between the puck and the goal */
                            const eta = vy < -.2 ? Math.min(.5, (y - .2) / -vy) : 0, x1 = puck.x + puck.vx * eta;
                            const fold = x1 < PR ? 2 * PR - x1 : x1 > 1 - PR ? 2 * (1 - PR) - x1 : x1;
                            [p.tx, p.ty] = clampPad(n, .5 + (fold - .5) * .6 + Math.sin(wob * 2.1) * skill.miss * 1.5, up(.2));
                            return;
                        }
                        const gx = aimX - puck.x, gy = TL - y, len = Math.hypot(gx, gy), dx = gx / len, dy = gy / len, gap = PR + MR;
                        const bx = puck.x - p.x, by = y - py, near = Math.hypot(bx, by) || 1, lined = (bx * dx + by * dy) / near;
                        if (lined > .93 && near < gap + .16) shot = true;
                        if (lined < .6) shot = false;
                        let tx, ty;
                        if (shot) { p.cap = skill.hit; tx = puck.x + dx * .12; ty = y + dy * .12; }
                        else {
                            tx = puck.x - dx * (gap + .07); ty = y - dy * (gap + .07);
                            /* never nudge the puck home: go round it */
                            if (py > y - .03 && Math.abs(bx) < gap + .02) tx = puck.x + (puck.x < .5 ? 1 : -1) * (gap + .05);
                        }
                        [p.tx, p.ty] = clampPad(n, tx, up(Math.max(MR, ty)));
                    }
                    if (net.online) {
                        const r3 = v => Math.round(v * 1000) / 1000;
                        net.on('pad', p => { const q = pads[other(mine)]; q.tx = p.x; q.ty = p.y; fromGuest = now(); });
                        net.on('puck', p => {
                            fromHost = now();
                            const q = pads[1];
                            q.tx = p.px; q.ty = p.py;
                            if (now() - myHit < 170) return;
                            const tx = p.x + p.vx * .05, ty = p.y + p.vy * .05, ex = tx - puck.x, ey = ty - puck.y;
                            if (Math.hypot(ex, ey) > .3) { puck.x = tx; puck.y = ty; fix = { x: 0, y: 0 }; } else fix = { x: ex, y: ey };
                            puck.vx = p.vx; puck.vy = p.vy;
                        });
                        net.on('goal', p => { score[1] = p.j; score[2] = p.m; freeze = 1.25; goal(p.who); if (p.done) end(p.who); else place(other(p.who)); });
                        let beat = 0;
                        net.tick = dt => {
                            beat += dt;
                            const m = pads[mine];
                            if (net.host) { if (beat > .05 || sent) { beat = 0; sent = 0; net.send('puck', { x: r3(puck.x), y: r3(puck.y), vx: r3(puck.vx), vy: r3(puck.vy), px: r3(m.x), py: r3(m.y) }); } }
                            else if (beat > .05) { beat = 0; net.send('pad', { x: r3(m.x), y: r3(m.y) }); }
                        };
                    }
                    net.stop = () => { on = false; live = false; };
                    function step(dt) {
                        if (!live) return;
                        if (keys.ArrowLeft || keys.ArrowRight || keys.ArrowUp || keys.ArrowDown) { const m = pads[mine], v = 1.7 * dt, s = flip ? -1 : 1; [m.tx, m.ty] = clampPad(mine, m.tx + v * ((keys.ArrowRight || 0) - (keys.ArrowLeft || 0)), m.ty + s * v * ((keys.ArrowDown || 0) - (keys.ArrowUp || 0))); }
                        const lost = net.online && on && now() - (net.host ? fromGuest : fromHost) > 3500;
                        if (lost !== !!wrap.dataset.wait) { if (lost) wrap.dataset.wait = `Waiting for ${them()}`; else delete wrap.dataset.wait; }
                        const n = 5, s = dt / n;
                        if (bot && on) think(dt);
                        if (dt) for (let i = 0; i < n; i++) {
                            padStep(1, s);
                            padStep(2, s);
                            if (!on || freeze > 0 || (lost && net.host)) continue;
                            puckStep(s);
                            if (!net.host) { const k = Math.min(1, s * 14); puck.x += fix.x * k; puck.y += fix.y * k; fix.x *= 1 - k; fix.y *= 1 - k; puck.y = Math.max(-PR, Math.min(TL + PR, puck.y)); }
                            else if (puck.y < -PR) { scored(2); break; } else if (puck.y > TL + PR) { scored(1); break; }
                        }
                        if (freeze > 0) freeze -= dt;
                        if (on && net.host && !(freeze > 0) && !lost) {
                            /* wedged somewhere nobody can reach: bring it back */
                            idle += dt;
                            stuck = Math.hypot(puck.vx, puck.vy) < .06 ? stuck + dt : 0;
                            const edge = puck.x < .1 || puck.x > .9 || puck.y < .1 || puck.y > TL - .1 || Math.abs(puck.y - TL / 2) < .06;
                            if ((stuck > 2.5 && edge && idle > 2.5) || idle > 14) { place(puck.y < TL / 2 ? 1 : 2); stuck = 0; }
                        }
                        if (net.tick && on) net.tick(dt);
                        [1, 2].forEach(k => { glow[k] = Math.max(0, glow[k] - dt * 3.5); });
                        if (splash && (splash.t -= dt * 1.1) <= 0) splash = null;
                        draw();
                    }
                    function draw() {
                        const dark = document.body.classList.contains('dark-mode'), line = dark ? 'rgba(255,240,235,.16)' : 'rgba(201,120,131,.28)';
                        x.clearRect(0, 0, W, H);
                        x.fillStyle = dark ? '#3A3044' : '#FFFDF8';
                        x.fillRect(0, 0, W, H);
                        /* each side's half in its own soft color */
                        x.fillStyle = dark ? 'rgba(217,138,147,.09)' : 'rgba(242,198,196,.25)';
                        x.fillRect(0, flip ? H / 2 : 0, W, H / 2);
                        x.fillStyle = dark ? 'rgba(159,191,169,.09)' : 'rgba(203,214,189,.32)';
                        x.fillRect(0, flip ? 0 : H / 2, W, H / 2);
                        x.strokeStyle = line; x.lineWidth = 3; x.beginPath(); x.moveTo(0, H / 2); x.lineTo(W, H / 2); x.stroke();
                        x.save(); x.translate(W / 2, H / 2); x.scale(W * .0155, W * .0155); x.fillStyle = dark ? '#3A3044' : '#FFFDF8'; x.lineWidth = .75; const hp = new Path2D(HEART); x.fill(hp); x.stroke(hp); x.restore();
                        [0, H].forEach((gy, i) => {
                            const n = (i === 0) !== flip ? 1 : 2;
                            x.strokeStyle = line; x.lineWidth = 3; x.beginPath(); x.arc(W / 2, gy, W * .25, i ? Math.PI : 0, i ? 2 * Math.PI : Math.PI); x.stroke();
                            x.strokeStyle = n === 1 ? C.rose : C.sage; x.lineWidth = 9; x.lineCap = 'round'; x.beginPath(); x.moveTo(W * (.5 - GH), gy); x.lineTo(W * (.5 + GH), gy); x.stroke(); x.lineCap = 'butt';
                        });
                        if (splash) {
                            const top = (splash.n === 1) !== flip;
                            x.globalAlpha = splash.t * .55;
                            x.fillStyle = splash.n === 1 ? C.sage : C.rose;
                            x.beginPath(); x.arc(W / 2, top ? 0 : H, W * (.18 + .34 * (1 - splash.t)), 0, 7); x.fill();
                            x.globalAlpha = 1;
                        }
                        /* puck and its trail */
                        const [a, b] = px(puck), R = PR * W;
                        if (on && !(freeze > 0)) { trail.push([a, b]); if (trail.length > 9) trail.shift(); } else trail.length = 0;
                        if (!calm()) trail.forEach(([p, q], i) => { x.globalAlpha = i / trail.length * .28; x.fillStyle = C.gold; x.beginPath(); x.arc(p, q, R * (.35 + .6 * i / trail.length), 0, 7); x.fill(); });
                        x.globalAlpha = 1;
                        x.fillStyle = 'rgba(70,45,35,.2)'; x.beginPath(); x.ellipse(a, b + R * .3, R, R * .95, 0, 0, 7); x.fill();
                        x.fillStyle = dark ? '#E9CFA9' : C.brown; x.beginPath(); x.arc(a, b, R, 0, 7); x.fill();
                        x.strokeStyle = dark ? '#B98F5E' : '#9A7A66'; x.lineWidth = R * .16; x.beginPath(); x.arc(a, b, R * .62, 0, 7); x.stroke();
                        [1, 2].forEach(n => {
                            const [p, q] = px(pads[n]), m = MR * W, main = n === 1 ? C.rose : C.sage, deep = n === 1 ? C.roseDeep : C.sageDeep, lt = n === 1 ? C.roseLt : C.sageLt;
                            if (glow[n]) { x.globalAlpha = glow[n] * .4; x.fillStyle = lt; x.beginPath(); x.arc(p, q, m * (1.12 + .3 * (1 - glow[n])), 0, 7); x.fill(); x.globalAlpha = 1; }
                            x.fillStyle = 'rgba(70,45,35,.2)'; x.beginPath(); x.ellipse(p, q + m * .22, m, m * .96, 0, 0, 7); x.fill();
                            x.fillStyle = deep; x.beginPath(); x.arc(p, q, m, 0, 7); x.fill();
                            x.fillStyle = main; x.beginPath(); x.arc(p, q - m * .07, m * .9, 0, 7); x.fill();
                            x.fillStyle = deep; x.beginPath(); x.arc(p, q, m * .56, 0, 7); x.fill();
                            x.fillStyle = lt; x.beginPath(); x.arc(p, q - m * .09, m * .5, 0, 7); x.fill();
                            x.save(); x.translate(p, q - m * .08); x.scale(m * .03, m * .03); x.fillStyle = deep; x.fill(new Path2D(n === 1 ? HEART : STAR)); x.restore();
                        });
                    }
                    u.loop(step);
                    return () => { on = true; fromHost = fromGuest = now(); place(net.online || same ? 0 : mine); if (net.host && (net.online || same)) { puck.vx = (Math.random() - .5) * .5; puck.vy = (Math.random() < .5 ? -1 : 1) * .55; } };
                })
            });
        }

        /* ═══ TUG OF WAR ═══ */
        const PULL = 18;
        function friend(n) {
            const main = n === 1 ? C.rose : C.sage, lt = n === 1 ? C.roseLt : C.sageLt, deep = n === 1 ? C.roseDeep : C.sageDeep, s = n === 1 ? 1 : -1;
            return `<g class="pal p${n}" data-n="${n}"><ellipse cx="0" cy="1" rx="25" ry="5" fill="rgba(70,45,35,.16)"/><g class="lean"><path class="foot a" d="M-9-6v7" stroke="${deep}" stroke-width="9" stroke-linecap="round"/><path class="foot b" d="M9-6v7" stroke="${deep}" stroke-width="9" stroke-linecap="round"/>
                <rect x="-23" y="-72" width="46" height="68" rx="23" fill="${main}"/><path d="M-20-31c12 7 28 7 40 0v9c-12 7-28 7-40 0z" fill="${lt}"/><path d="M${-s * 14}-26l${-s * 9} 20" stroke="${lt}" stroke-width="8" stroke-linecap="round"/>
                <g transform="translate(${s * 5} 0)"><g class="eyes"><circle cx="-8" cy="-50" r="2.8" fill="${C.brown}"/><circle cx="8" cy="-50" r="2.8" fill="${C.brown}"/></g><g class="push" stroke="${C.brown}" stroke-width="2.4" stroke-linecap="round" fill="none"><path d="M-11-53l6 3-6 3M11-53l-6 3 6 3"/></g><circle cx="-14" cy="-43" r="3.6" fill="${lt}"/><circle cx="14" cy="-43" r="3.6" fill="${lt}"/><path class="mouth" d="M-4-42q4 4 8 0" stroke="${C.brown}" stroke-width="2.2" fill="none" stroke-linecap="round"/></g>
                <path d="M${s * 6}-27L${s * 34}-30M${s * 12}-20L${s * 42}-30" stroke="${main}" stroke-width="9" stroke-linecap="round"/><circle cx="${s * 35}" cy="-30" r="6" fill="${deep}"/><circle cx="${s * 44}" cy="-30" r="6" fill="${deep}"/></g></g>`;
        }
        function tug(u, o) {
            session(u, o, {
                key: 'tug', id: 'chooseTugOfWar',
                run: staged((net, o) => {
                    const mine = net.mine, same = o.mode === 'same', bot = o.mode === 'bot', secs = Number(o.secs) || 15;
                    const bar = vsBar(namesFor(o.mode)), clockEl = h('<div class="gm-time"><i></i></div>');
                    const scene = h(`<div class="gm-tug"><svg viewBox="0 0 400 190" aria-hidden="true"><path class="hill" d="M0 152c60-26 130-8 200-8s140-18 200 8v38H0z"/><path class="ground" d="M0 158h400v32H0z"/><path class="goal p1" d="M145 150v22"/><path class="goal p2" d="M255 150v22"/><path class="mid" d="M200 152v18"/>
                        <g class="team"><path class="rope" d="M-40 128H440"/><path class="twist" d="M-40 128H440"/><g class="bow"><path d="M200 128l-13-9v18zM200 128l13-9v18z"/><circle cx="200" cy="128" r="4.5"/><path d="M198 131l-6 20M202 131l6 20"/></g><g transform="translate(86 158)">${friend(1)}</g><g transform="translate(314 158)">${friend(2)}</g></g></svg></div>`);
                    const seats = same ? [1, 2] : [mine], pulls = h(`<div class="gm-pulls${same ? ' two' : ''}">${seats.map(n => `<button type="button" class="p${n}" data-n="${n}">Pull!${same ? `<small>${letter(n)}</small>` : ''}</button>`).join('')}</div>`);
                    const hint = h(`<p class="gm-status" role="status">${same ? 'One side each. Tap as fast as you can.' : 'Tap as fast as you can. Use two fingers if you like.'}</p>`);
                    u.body.append(bar.el, clockEl, scene, pulls, hint);
                    const team = scene.querySelector('.team'), pals = { 1: scene.querySelector('.pal.p1'), 2: scene.querySelector('.pal.p2') };
                    const n = { 1: 0, 2: 0 }, heat = { 1: 0, 2: 0 };
                    let on = false, pos = 0, vel = 0, t0 = 0, sent = -1, beat = 0, botDue = 0, live = true;
                    const paintBar = () => bar.set({ score: n, sub: { 1: 'pulls', 2: 'pulls' } });
                    paintBar();
                    function pull(who, times) {
                        if (!on) return;
                        n[who] += times || 1;
                        heat[who] = Math.min(1, heat[who] + .3);
                        paintBar();
                    }
                    const press = (b, who) => { if (!on) return; pull(who); sound.pitch(who === 1 ? 247 + Math.min(n[1], 60) * 3 : 330 + Math.min(n[2], 60) * 3, .06); d.haptic(8); move(b, [{ transform: 'scale(.94)' }, { transform: 'none' }], { duration: 140 }); };
                    pulls.querySelectorAll('button').forEach(b => {
                        b.addEventListener('pointerdown', e => { e.preventDefault(); press(b, Number(b.dataset.n)); });
                        b.addEventListener('click', e => { if (e.detail === 0) press(b, Number(b.dataset.n)); });
                    });
                    u.on(document, 'keydown', e => { if (e.repeat) return; const k = e.key.toLowerCase(), i = same ? { a: 0, l: 1 }[k] : k === ' ' ? 0 : undefined; if (i !== undefined && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); press(pulls.children[i], seats[i]); } });
                    const lead = () => Math.max(-1, Math.min(1, (n[2] - n[1]) / PULL));
                    net.on('c', p => { const who = other(mine), more = p.c - n[who]; if (more > 0) { pull(who, more); } });
                    net.on('end', p => { n[1] = p.j; n[2] = p.m; finish(p.w); });
                    net.stop = () => { on = false; live = false; };
                    async function finish(who) {
                        if (!on) return;
                        on = false;
                        net.stop = null;
                        paintBar();
                        if (net.host) net.send('end', { w: who, j: n[1], m: n[2] });
                        pulls.querySelectorAll('button').forEach(b => { b.disabled = true; });
                        if (who !== 'draw') { scene.dataset.win = who; }
                        u.wait(1000, () => winner(u, o, net, who, `${plural(n[1], 'pull')} to ${n[2]}.`));
                        if (net.online && net.host) { const { error } = await S.from('tug_of_war_scores').insert({ winner: who === 'draw' ? 'tie' : letter(who), j_count: n[1], m_count: n[2] }); if (error) console.error('Could not save the round:', error); }
                    }
                    const rate = { easy: 4.4, mid: 6, hard: 7.8 }[o.level] || 6;
                    u.loop((dt, ts) => {
                        if (!live) return;
                        if (on) {
                            const left = secs - (now() - t0) / 1000;
                            clockEl.firstElementChild.style.transform = `scaleX(${Math.max(0, left / secs)})`;
                            if (bot) { botDue -= dt; if (botDue <= 0) { pull(other(mine)); botDue = (.6 + Math.random() * .8) / rate; } }
                            if (net.online) { beat += dt; if (beat > .09 && (sent !== n[mine] || beat > .7)) { beat = 0; sent = n[mine]; net.send('c', { c: n[mine] }); } }
                            if (net.host) {
                                if (Math.abs(n[2] - n[1]) >= PULL) finish(n[2] > n[1] ? 2 : 1);
                                else if (left <= (net.online ? -.35 : 0)) finish(n[1] === n[2] ? 'draw' : n[2] > n[1] ? 2 : 1);
                            } else if (left < -4) finish(n[1] === n[2] ? 'draw' : n[2] > n[1] ? 2 : 1);
                        }
                        /* the rope has weight: it follows the lead on a spring */
                        vel += ((lead() - pos) * 60 - vel * 11) * dt;
                        pos += vel * dt;
                        team.style.transform = `translateX(${pos * 55 + (on ? Math.sin(ts / 45) * 1.4 * Math.min(1, heat[1] + heat[2]) : 0)}px)`;
                        [1, 2].forEach(k => {
                            heat[k] = Math.max(0, heat[k] - dt * 1.7);
                            const side = k === 1 ? -1 : 1, win = Number(scene.dataset.win), fall = win && win !== k;
                            pals[k].querySelector('.lean').style.transform = `rotate(${fall ? -side * 28 : side * (on ? 6 + heat[k] * 15 : win === k ? 0 : 3)}deg)`;
                            pals[k].classList.toggle('trying', on && heat[k] > .15);
                            pals[k].classList.toggle('cheer', win === k);
                        });
                    });
                    return () => { on = true; t0 = now(); hint.textContent = 'Go, go, go!'; };
                })
            });
        }

        /* ═══ REACTION RACE ═══ first to three. Each device times its own
           tap from the moment its own screen changed, so a slow connection
           never costs anyone a round. */
        function race(u, o) {
            session(u, o, {
                key: 'race', id: 'chooseReactionRace',
                run: staged((net, o) => {
                    const mine = net.mine, same = o.mode === 'same', bot = o.mode === 'bot', seats = same ? [1, 2] : [mine];
                    const bar = vsBar(namesFor(o.mode)), status = h('<p class="gm-status" role="status">Tap when the color changes. First to three.</p>');
                    const pads = h(`<div class="gm-race${same ? ' two' : ''}">${seats.map(n => `<button type="button" class="p${n}" data-n="${n}" data-s="off"><b>Get ready</b><small></small></button>`).join('')}</div>`);
                    const times = same ? null : h('<div class="gm-times"></div>');
                    u.body.append(bar.el, status, pads, ...(times ? [times] : []));
                    const btn = n => pads.querySelector(`[data-n="${n}"]`), score = { 1: 0, 2: 0 };
                    let round = 0, state = 'off', shown = 0, got = {}, live = true, limit = 0;
                    const name = n => bot && n !== mine ? 'The computer' : letter(n);
                    const text = ms => ms >= 9999 ? 'too early' : ms >= 9000 ? 'no tap' : `${ms} ms`;
                    const pad = (n, s, b, sm) => { const e = btn(n); if (!e) return; e.dataset.s = s; e.querySelector('b').textContent = b; e.querySelector('small').textContent = sm || ''; };
                    const paint = () => bar.set({ score, sub: { 1: 'of 3', 2: 'of 3' } });
                    paint();
                    function next() {
                        if (!live || !net.host) return;
                        const n = round + 1, wait = Math.round(1500 + Math.random() * 3000);
                        net.send('go', { n, wait });
                        arm(n, wait);
                    }
                    function arm(n, wait) {
                        if (n <= round) return;
                        round = n;
                        got = {};
                        state = 'wait';
                        status.textContent = 'Wait for it';
                        seats.forEach(s => pad(s, 'wait', 'Wait'));
                        u.wait(wait, () => requestAnimationFrame(() => {
                            if (round !== n || state !== 'wait') return;
                            state = 'go';
                            status.textContent = 'Now!';
                            shown = now();
                            seats.forEach(s => { if (!got[s]) pad(s, 'go', 'Tap!'); });
                            sound.tick(true);
                            if (bot) { const ms = Math.round({ easy: 420, mid: 315, hard: 235 }[o.level || 'mid'] + (Math.random() - .5) * 110); u.wait(ms, () => { if (round === n) time(other(mine), ms); }); }
                        }));
                        if (net.host) { clearTimeout(limit); limit = u.wait(wait + 3200, () => { if (round === n && state !== 'done') { [1, 2].forEach(s => { if (!got[s]) got[s] = 9000; }); judge(); } }); }
                    }
                    function tap(n, ts) {
                        if (state !== 'wait' && state !== 'go' || got[n]) return;
                        const early = state === 'wait', ms = early ? 9999 : Math.max(1, Math.round((ts > shown && ts - shown < 9000 ? ts : now()) - shown));
                        d.haptic(early ? 40 : 12);
                        if (early) sound.bad(); else sound.tap();
                        pad(n, early ? 'early' : 'tapped', early ? 'Too early' : `${ms} ms`);
                        net.send('t', { n: round, who: n, ms });
                        time(n, ms);
                    }
                    pads.querySelectorAll('button').forEach(b => {
                        b.addEventListener('pointerdown', e => { e.preventDefault(); tap(Number(b.dataset.n), e.timeStamp); });
                        b.addEventListener('click', e => { if (e.detail === 0) tap(Number(b.dataset.n), e.timeStamp); });
                    });
                    u.on(document, 'keydown', e => { if (e.repeat) return; const k = e.key.toLowerCase(), i = same ? { a: 0, l: 1 }[k] : k === ' ' ? 0 : undefined; if (i !== undefined && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); tap(seats[i], e.timeStamp); } });
                    function time(n, ms) {
                        if (got[n]) return;
                        got[n] = ms;
                        if (net.host && got[1] && got[2]) judge();
                    }
                    function judge() {
                        if (state === 'done') return;
                        const w = got[1] === got[2] ? 0 : got[1] < got[2] ? 1 : 2;
                        if (w) score[w]++;
                        const p = { n: round, w, a: got[1], b: got[2], j: score[1], m: score[2] };
                        net.send('res', p);
                        result(p);
                    }
                    function result(p) {
                        if (state === 'done' && round === p.n) return;
                        state = 'done';
                        clearTimeout(limit);
                        score[1] = p.j; score[2] = p.m;
                        paint();
                        const ms = { 1: p.a, 2: p.b };
                        seats.forEach(s => pad(s, p.w === s ? 'won' : 'lost', p.w === s ? (same ? 'Yours!' : 'You got it!') : p.w ? (ms[s] >= 9999 ? 'Too early' : 'So close') : 'Same again', text(ms[s])));
                        if (times) times.innerHTML = [1, 2].map(s => `<span class="p${s}${p.w === s ? ' on' : ''}"><span class="gm-face p${s}">${bot && s !== mine ? d.icon('stars') : face(s)}</span>${text(ms[s])}</span>`).join('');
                        status.textContent = p.w ? `${name(p.w)} was faster` : 'Nobody takes that one';
                        if (same || p.w === mine) sound.good(2);
                        const done = Math.max(p.j, p.m) >= 3;
                        if (done) { live = false; net.stop = null; const who = p.j > p.m ? 1 : 2; u.wait(1300, () => winner(u, o, net, who, `${score[who]} rounds to ${score[other(who)]}.`)); if (net.online && net.host) S.from('game_scores').insert({ game: 'wins-race', author: who, moves: 1, seconds: 0 }).then(({ error }) => { if (error) console.error(error); }); }
                        else if (net.host) u.wait(2100, next);
                    }
                    net.on('go', p => arm(p.n, p.wait));
                    net.on('t', p => { if (p.n === round) time(p.who, p.ms); });
                    net.on('res', result);
                    net.stop = () => { live = false; state = 'off'; };
                    return next;
                })
            });
        }

        const raceTally = async o => { if (o.mode !== 'online' || !S) return ''; const { data } = await S.from('game_scores').select('author').eq('game', 'wins-race'), t = { 1: 0, 2: 0 }; (data || []).forEach(r => { t[Number(r.author) === 2 ? 2 : 1]++; }); return t[1] + t[2] ? tallyHtml(t) : ''; };
        const goLabel = o => o.mode === 'online' ? 'Go to the waiting room' : 'Play';
        add('chooseAirHockey', { key: 'hockey', art: 'hockey', tint: 'sky', title: 'Air Hockey', modes: ALL3, goLabel, how: 'Drag your paddle to guard your goal and hit the puck into the other one. First to five.', options: [LEVEL], scores: liveScores('air_hockey_scores'), start: hockey });
        add('chooseTugOfWar', {
            key: 'tug', art: 'tug', tint: 'sage', title: 'Tug of War', modes: ALL3, goLabel, how: 'Tap faster than the other one to drag the ribbon over your line. If time runs out, the most pulls wins.',
            options: [{ key: 'secs', label: 'How long?', def: '15', choices: ['10', '15', '20', '30'].map(v => ({ v, label: `${v} seconds` })) }, LEVEL], scores: liveScores('tug_of_war_scores'), start: tug
        });
        add('chooseReactionRace', { key: 'race', art: 'race', tint: 'gold', title: 'Reaction Race', modes: ALL3, goLabel, how: 'Wait for the color to change, then tap first. Too early loses the round. First to three wins.', options: [LEVEL], scores: raceTally, start: race });

        G.startInvites = startInvites;
    };
})();
