/* ═══════════════════════════════════════════════════════════
   Mini games, part 2 of 3: the games room itself, the take-turns
   games and the best-score games.

   index-app.js calls createOluGames() once and hands over what the
   games need. Every game opens the same way: a start screen (what it
   is, clear choices, best scores), then the game, then a result with
   "Play again". Leaving a game stops everything it was running.

   Saved exactly where it always was: tictactoe_game, connect4_game,
   dots_boxes_game, wordle_games, game_scores, tug_of_war_scores,
   air_hockey_scores. Nothing here ever deletes a score.
   ═══════════════════════════════════════════════════════════ */
(function () {
    'use strict';

    window.createOluGames = function (d) {
        const K = window.OluGamesKit, { C, HEART, STAR, h, art, sound, shuffle, pick, letter, other, move, calm } = K;
        const S = d.supabase, icon = d.icon;
        const wall = d.wall, chooser = document.getElementById('gameChooser'), stage = document.getElementById('gameStage');
        const OPTS_KEY = 'ourLittleUniverseGameOpts';
        const GAMES = {};
        let ui = null, openId = null;

        const me = () => String(d.getIdentity()) === '2' ? 2 : 1;
        const them = () => letter(other(me()));
        const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
        const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
        const allOpts = () => { try { return JSON.parse(localStorage.getItem(OPTS_KEY)) || {}; } catch (e) { return {}; } };
        const face = who => { const a = d.avatar(who); return a || letter(who); };

        /* Three tables are still waiting for the same "only us" rule as the
           rest. Until then the signed-in connection can't see them and the
           older open one can; afterwards it is the other way round. */
        const tableDb = {};
        async function dbFor(table) {
            if (tableDb[table]) return tableDb[table];
            if (!S) return null;
            const r = await S.from(table).select('id').limit(1);
            return tableDb[table] = (!r.error && r.data && r.data.length) ? S : (window.oluOpenDb || S);
        }

        /* ─── "Something changed" ─── the take-turns tables don't announce
           their own changes, so whoever moves tells the other device. */
        let turnsCh = null;
        const turnFns = new Set();
        function turns() {
            if (turnsCh || !S) return;
            const ch = turnsCh = S.channel('olu-turns', { config: { private: true, broadcast: { self: false } } })
                .on('broadcast', { event: 'moved' }, ({ payload }) => turnFns.forEach(f => f(payload && payload.game)));
            S.realtime.setAuth().catch(() => {}).then(() => ch.subscribe());
        }
        const tellMoved = game => { turns(); if (turnsCh) turnsCh.send({ type: 'broadcast', event: 'moved', payload: { game } }); };

        /* ─── Scores ─── */
        async function saveScore(game, author, moves, seconds, ms) {
            if (!S || !d.getIdentity()) return;
            const row = { game, author: Number(author), moves, seconds: seconds || 0 };
            if (ms != null) row.ms = ms;
            const { error } = await S.from('game_scores').insert(row);
            if (error) { console.error('Could not save the score:', error); d.showToast('That score could not be saved. Check your connection.', { type: 'error' }); }
        }
        async function topScores(game, by, asc) {
            if (!S) return [];
            const { data, error } = await S.from('game_scores').select('*').eq('game', game).order(by, { ascending: !!asc }).limit(5);
            if (error) console.error('Could not load the scores:', error);
            return data || [];
        }
        async function winTally(game) {
            const t = { 1: 0, 2: 0 };
            if (!S) return t;
            const { data } = await S.from('game_scores').select('author').eq('game', 'wins-' + game);
            (data || []).forEach(r => { t[Number(r.author) === 2 ? 2 : 1]++; });
            return t;
        }
        function scoreList(rows, title, main, sub, empty) {
            if (!rows.length) return `<div class="gm-scores empty"><p>${empty || 'No scores yet. Set the first one.'}</p></div>`;
            return `<div class="gm-scores"><h4>${title}</h4><ol>${rows.map((r, i) => `<li><span class="gm-place">${i + 1}</span><span class="gm-face p${Number(r.author) === 2 ? 2 : 1}">${face(r.author)}</span><b>${main(r)}</b>${sub ? `<small>${sub(r)}</small>` : ''}</li>`).join('')}</ol></div>`;
        }

        /* ─── One game's screen ─── */
        function makeUi(def) {
            const root = h(`<div class="gm-view gm-is-${def.key}">
                <div class="gm-top"><button type="button" class="gm-round" data-a="back" aria-label="Back">${icon('back')}</button><h3>${def.title}</h3>
                    <button type="button" class="gm-round" data-a="how" aria-label="How to play" aria-expanded="false"><b>?</b></button>
                    <button type="button" class="gm-round" data-a="sound"></button></div>
                <p class="gm-how" hidden>${def.how}</p>
                <div class="gm-body"></div><div class="gm-over" hidden role="status"></div></div>`);
            stage.replaceChildren(root);
            const q = s => root.querySelector(s), body = q('.gm-body'), over = q('.gm-over');
            let clean = [];
            const u = {
                root, body, def, playing: false, fx: K.makeFx(root), alive: true,
                on(t, ev, fn, o) { t.addEventListener(ev, fn, o); clean.push(() => t.removeEventListener(ev, fn, o)); },
                wait(ms, fn) { const t = setTimeout(fn, ms); clean.push(() => clearTimeout(t)); return t; },
                every(ms, fn) { const t = setInterval(fn, ms); clean.push(() => clearInterval(t)); return t; },
                loop(fn) {
                    let last = 0, id = 0, on = true;
                    const f = ts => { if (!on) return; const dt = Math.min(.05, (ts - (last || ts)) / 1000); last = ts; fn(dt, ts); if (on) id = requestAnimationFrame(f); };
                    id = requestAnimationFrame(f);
                    const stop = () => { on = false; cancelAnimationFrame(id); };
                    clean.push(stop);
                    return stop;
                },
                onLeave(fn) { clean.push(fn); },
                /* Undo only what was started after mark(): one round, not the waiting room. */
                mark: () => clean.length,
                rewind(n) { clean.splice(n).forEach(f => { try { f(); } catch (e) { console.error(e); } }); },
                clear() { const c = clean; clean = []; c.forEach(f => { try { f(); } catch (e) { console.error(e); } }); body.replaceChildren(); over.hidden = true; over.replaceChildren(); },
                hideOver() { u.fx.clear(); over.hidden = true; over.replaceChildren(); },
                /* The end of a round. who: 1, 2, 'draw' or 'solo' */
                over({ who, title, sub, again, againLabel, extra, quiet, lost }) {
                    over.className = `gm-over p${who}`;
                    over.innerHTML = `<div class="gm-over-in"><strong>${title}</strong>${sub ? `<p>${sub}</p>` : ''}<div class="gm-row">${again ? `<button type="button" class="add-btn" data-o="again">${againLabel || 'Play again'}</button>` : ''}<button type="button" class="fav-filter-btn" data-o="opts">Change options</button></div>${extra || ''}</div>`;
                    over.hidden = false;
                    move(over.firstElementChild, [{ opacity: 0, transform: 'translateY(18px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 420 });
                    const a = over.querySelector('[data-o="again"]');
                    if (a) a.addEventListener('click', () => { u.hideOver(); again(); });
                    over.querySelector('[data-o="opts"]').addEventListener('click', () => startScreen(u));
                    if (!quiet) {
                        if (who === 'draw') sound.draw(); else if (lost) sound.lose(); else { sound.win(); u.fx.party(who); }
                        d.haptic(lost ? 20 : [20, 40, 20]);
                    }
                    const r = over.getBoundingClientRect();
                    if (r.bottom > window.innerHeight - 90) over.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' });
                },
                destroy() { u.alive = false; u.clear(); u.fx.stop(); }
            };
            const soundBtn = q('[data-a="sound"]');
            const paintSound = () => { soundBtn.innerHTML = icon(sound.on ? 'sound' : 'mute'); soundBtn.setAttribute('aria-label', sound.on ? 'Turn game sounds off' : 'Turn game sounds on'); };
            paintSound();
            soundBtn.addEventListener('click', () => { sound.set(!sound.on); paintSound(); });
            const howBtn = q('[data-a="how"]'), how = q('.gm-how');
            howBtn.addEventListener('click', () => { how.hidden = !how.hidden; howBtn.setAttribute('aria-expanded', String(!how.hidden)); });
            u.closeHow = () => { how.hidden = true; howBtn.setAttribute('aria-expanded', 'false'); };
            u.showHowBtn = v => { howBtn.style.visibility = v ? '' : 'hidden'; if (!v) u.closeHow(); };
            q('[data-a="back"]').addEventListener('click', () => { if (!back()) showChooser(); });
            return u;
        }

        /* ─── Start screen ─── */
        const MODE_TEXT = {
            online: () => ({ label: `With ${them()}`, sub: 'each on your own device' }),
            same: () => ({ label: 'On this device', sub: 'the two of you, side by side' }),
            bot: () => ({ label: 'The computer', sub: 'practise on your own' })
        };
        const LEVEL = { key: 'level', label: 'How tough?', when: o => o.mode === 'bot', def: 'mid', choices: [{ v: 'easy', label: 'Gentle' }, { v: 'mid', label: 'Fair' }, { v: 'hard', label: 'Tough' }] };
        const WHO = () => ({ key: 'who', label: 'Who is playing?', def: String(me()), fresh: true, choices: [{ v: '1', label: 'J', face: 1 }, { v: '2', label: 'M', face: 2 }] });

        function optionsFor(def) {
            const list = [];
            if (def.modes) list.push({ key: 'mode', label: 'Who are you playing with?', def: def.modes[0], choices: def.modes.map(v => ({ v, ...MODE_TEXT[v]() })) });
            return list.concat(typeof def.options === 'function' ? def.options() : def.options || []);
        }
        function startScreen(u, preset) {
            const def = u.def, list = optionsFor(def), saved = allOpts()[def.key] || {}, o = {};
            u.clear();
            u.playing = false;
            quiet(false);
            u.showHowBtn(false);
            list.forEach(g => { const want = (preset && preset[g.key]) || (!g.fresh && saved[g.key]); o[g.key] = g.choices.some(c => c.v === want && !c.off) ? want : g.def; });
            const el = h(`<div class="gm-start"><div class="gm-banner tint-${def.tint}">${art(def.art)}</div><p class="gm-lead">${def.how}</p><div class="gm-opts"></div><button type="button" class="add-btn gm-go"></button><p class="gm-note" hidden></p><div class="gm-board-slot"></div></div>`);
            const opts = el.querySelector('.gm-opts'), go = el.querySelector('.gm-go'), note = el.querySelector('.gm-note'), slot = el.querySelector('.gm-board-slot');
            let run = 0;
            function paint() {
                opts.replaceChildren(...list.filter(g => !g.when || g.when(o)).map(g => {
                    const row = h(`<fieldset class="gm-opt${g.choices.some(c => c.sub) ? ' wide' : ''}"><legend>${g.label}</legend><div role="radiogroup" aria-label="${g.label}"${g.choices.length === 3 ? ' class="three"' : ''}></div></fieldset>`);
                    row.querySelector('div').append(...g.choices.map(c => {
                        const b = h(`<button type="button" role="radio" aria-checked="${o[g.key] === c.v}" data-v="${c.v}"${c.off ? ' disabled' : ''}>${c.face ? `<span class="gm-face p${c.face}">${face(c.face)}</span>` : ''}<span>${c.label}</span>${c.sub ? `<small>${c.sub}</small>` : ''}</button>`);
                        b.addEventListener('click', () => { o[g.key] = c.v; sound.tap(); paint(); const n = opts.querySelector(`[data-v="${c.v}"][aria-checked="true"]`); if (n) n.focus({ preventScroll: true }); });
                        return b;
                    }));
                    return row;
                }));
                go.textContent = def.goLabel ? def.goLabel(o) : 'Play';
                note.hidden = true;
                const mine = ++run;
                if (def.peek) Promise.resolve(def.peek(o)).then(r => { if (mine !== run || !u.alive || !r) return; if (r.go) go.textContent = r.go; if (r.note) { note.textContent = r.note; note.hidden = false; } }).catch(e => console.error(e));
                if (def.scores) Promise.resolve(def.scores(o)).then(html => { if (mine === run && u.alive && html != null) slot.innerHTML = html; }).catch(e => console.error(e));
            }
            paint();
            go.addEventListener('click', () => {
                if (!d.getIdentity()) { d.showIdentityPicker(); return; }
                const all = allOpts();
                all[def.key] = { ...o };
                localStorage.setItem(OPTS_KEY, JSON.stringify(all));
                sound.tap();
                begin(u, o);
            });
            u.body.append(el);
            move(el, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 300 });
        }
        /* While a game is on, the page's own floating hearts, petals, snow and
           cursor trails step aside (css/games.css) so nothing drifts over it. */
        const quiet = on => document.body.classList.toggle('gm-playing', on);
        function begin(u, o) {
            u.clear();
            u.fx.clear();
            u.playing = true;
            quiet(true);
            u.showHowBtn(true);
            u.def.start(u, { ...o });
            toTop();
        }
        function toTop() {
            const y = stage.getBoundingClientRect().top;
            if (y < 0 || y > 130) window.scrollBy({ top: y - 14, behavior: calm() ? 'auto' : 'smooth' });
        }

        /* ─── Score bar: J on the left, M on the right ─── */
        function vsBar(names) {
            const el = h(`<div class="gm-vs">${[1, 2].map(n => `<div class="gm-seat p${n}"><span class="gm-face p${n}">${names && names[n] ? names[n].face : face(n)}</span><span class="gm-seat-t"><b>${names && names[n] ? names[n].name : letter(n)}</b><small></small></span><strong>0</strong></div>`).join('')}</div>`);
            const seats = [...el.children];
            return {
                el,
                set({ turn, score, sub }) {
                    seats.forEach((s, i) => {
                        const n = i + 1, st = s.querySelector('strong');
                        if (turn !== undefined) s.classList.toggle('on', turn === n);
                        if (score) { const v = String(score[n]); if (st.textContent !== v) { st.textContent = v; move(st, [{ transform: 'scale(1.5)' }, { transform: 'none' }], { duration: 380 }); } }
                        if (sub) s.querySelector('small').textContent = sub[n] || '';
                    });
                }
            };
        }
        const COMPUTER = { name: 'Computer', face: icon('stars') };
        const namesFor = mode => mode === 'bot' ? { [other(me())]: COMPUTER } : null;

        /* ═══ TAKE-TURNS ENGINE ═══
           One engine for Tic Tac Toe, Connect 4 and Dots and Boxes.
           online: the saved board. same / bot: a board on this device only,
           so practising never touches the game you two have going. */
        function turnGame(u, g, o) {
            const online = o.mode === 'online', bot = o.mode === 'bot', mine = me();
            const bar = vsBar(namesFor(o.mode)), status = h('<p class="gm-status" role="status"></p>'), board = h('<div class="gm-board"></div>');
            const foot = h(`<div class="gm-row gm-foot"><button type="button" class="fav-filter-btn">Start over</button></div>`), redo = foot.firstElementChild;
            let st = g.fresh(o, 1), stamp = null, busy = online, wins = { 1: 0, 2: 0 }, counted = false, sure = 0;
            const can = () => !busy && !st.winner && (o.mode === 'same' || st.turn === mine);
            const view = g.view(board, m => play(m), u);
            u.body.append(bar.el, status, board, foot);

            const sameState = (a, b) => JSON.stringify(g.toRow(a)) === JSON.stringify(g.toRow(b));
            function paint(prev) {
                view(st, prev || null, can());
                const live = g.score ? g.score(st) : null;
                bar.set({ turn: st.winner ? 0 : st.turn, score: live || wins, sub: live ? { 1: plural(wins[1], 'win'), 2: plural(wins[2], 'win') } : { 1: 'wins', 2: 'wins' } });
                const n = st.turn;
                status.textContent = st.winner ? '' : bot ? (n === mine ? 'Your move' : 'The computer is thinking') :
                    online ? (n === mine ? 'Your move' : `${letter(n)}’s move. You can close this, it is saved.`) : `${letter(n)}’s move`;
                redo.hidden = !!st.winner || !g.started(st);
            }
            function finish(quiet) {
                const w = st.winner;
                if (w === 'draw') u.over({ who: 'draw', title: 'A draw', sub: 'Nobody gives in. Go again?', again: fresh, quiet });
                else {
                    const lost = (bot || online) && Number(w) !== mine;
                    u.over({ who: Number(w), title: bot ? (lost ? 'The computer wins' : 'You win!') : `${letter(w)} wins!`, sub: lost ? 'Ready for a rematch?' : 'Lovely playing.', again: fresh, againLabel: 'Rematch', quiet, lost });
                }
            }
            async function fresh() {
                const first = st.winner && st.winner !== 'draw' ? other(st.winner) : other(st.first || 1), prev = st;
                st = g.fresh(o, first);
                counted = false;
                u.hideOver();
                paint();
                if (online && !(await save(prev, true))) return;
                think();
            }
            async function save(prev, force) {
                busy = true;
                const row = { ...g.toRow(st), updated_at: new Date().toISOString() };
                const q = stamp && !force ? S.from(g.table).update(row).eq('id', 1).eq('updated_at', stamp) : S.from(g.table).upsert({ id: 1, ...row });
                const { data, error } = await q.select();
                busy = false;
                if (!u.alive) return false;
                if (error || !data || !data.length) {
                    if (error) { console.error(error); st = prev; d.showToast('That move wasn’t saved. Check your connection and try again.', { type: 'error' }); paint(); }
                    else await load();
                    return false;
                }
                stamp = data[0].updated_at;
                paint(st);
                tellMoved(g.key);
                return true;
            }
            async function play(m) {
                if (!can()) return;
                const prev = st, next = g.play(st, m);
                if (!next) return;
                st = next;
                sound.place(prev.turn);
                d.haptic(12);
                paint(prev);
                after(prev);
                if (online) {
                    if (!(await save(prev))) return;
                    if (st.winner && st.winner !== 'draw' && !counted) { counted = true; await saveScore('wins-' + g.key, st.winner, 1); wins = await winTally(g.key); paint(st); }
                } else think();
            }
            function after(prev) {
                if (g.gained && g.gained(prev, st)) sound.good(1);
                if (!st.winner) return;
                if (!online && st.winner !== 'draw') { wins[st.winner]++; paint(st); }
                u.wait(calm() ? 100 : 850, () => { if (st.winner) finish(); });
            }
            function think() {
                if (!bot || st.winner || st.turn === mine) return;
                u.wait(520 + Math.random() * 380, () => {
                    if (st.winner || st.turn === mine) return;
                    const prev = st;
                    st = g.play(st, g.bot(st, o.level));
                    sound.place(prev.turn);
                    paint(prev);
                    after(prev);
                    think();
                });
            }
            async function load(first) {
                const { data, error } = await S.from(g.table).select('*').eq('id', 1).maybeSingle();
                if (!u.alive || !u.playing) return;
                if (error) { console.error(error); status.textContent = 'The board could not load. Check your connection.'; return; }
                const got = data && g.fromRow(data), prev = st;
                stamp = got ? data.updated_at : null;
                busy = false;
                if (first && (!got || (!g.started(got) && !got.winner))) {
                    st = got ? { ...g.fresh(o, got.turn) } : g.fresh(o, 1);
                    paint();
                    return;
                }
                if (!got) return;
                if (!first && sameState(got, prev)) { paint(st); return; }
                st = got;
                counted = true;
                if (first) { paint(); if (st.winner) finish(true); return; }
                if (!st.winner) u.hideOver();
                if (g.started(st)) sound.place(other(mine));
                paint(prev);
                if (st.winner) { after(prev); winTally(g.key).then(t => { wins = t; if (u.alive) paint(st); }); }
            }
            redo.addEventListener('click', () => {
                if (!sure) { redo.textContent = 'Tap again to clear the board'; sure = u.wait(3000, () => { sure = 0; redo.textContent = 'Start over'; }); return; }
                clearTimeout(sure);
                sure = 0;
                redo.textContent = 'Start over';
                fresh();
            });
            paint();
            if (online) {
                if (!S) { status.textContent = 'This needs a connection.'; return; }
                status.textContent = 'Setting up the board';
                turns();
                const poke = k => { if (k === g.key && !busy) load(); };
                turnFns.add(poke);
                u.onLeave(() => turnFns.delete(poke));
                u.every(7000, () => { if (!document.hidden && !busy && (st.winner || st.turn !== mine)) load(); });
                u.on(document, 'visibilitychange', () => { if (!document.hidden && !busy) load(); });
                load(true);
                winTally(g.key).then(t => { wins = t; if (u.alive) paint(st); });
            } else think();
        }
        const peekTurn = g => async o => {
            if (o.mode !== 'online' || !S) return null;
            const { data } = await S.from(g.table).select('*').eq('id', 1).maybeSingle();
            const st = data && g.fromRow(data);
            if (!st || st.winner || !g.started(st)) return null;
            return { go: 'Carry on', note: st.turn === me() ? 'You have a game going, and it’s your move.' : `You have a game going. It’s ${letter(st.turn)}’s move.` };
        };
        const turnScores = g => async o => {
            if (o.mode !== 'online') return '';
            const t = await winTally(g.key);
            return t[1] + t[2] ? tallyHtml(t) : '';
        };
        function tallyHtml(t, word) {
            const all = t[1] + t[2] || 1;
            return `<div class="gm-tally"><h4>${word || 'All your matches'}</h4><div class="gm-tally-l"><span><span class="gm-face p1">${face(1)}</span>${plural(t[1], 'win')}</span><span>${plural(t[2], 'win')}<span class="gm-face p2">${face(2)}</span></span></div><div class="gm-tally-b"><i style="width:${t[1] / all * 100}%"></i></div></div>`;
        }

        const mark = (n, cls) => `<svg class="gm-mark p${n}${cls ? ' ' + cls : ''}" viewBox="-13 -13 26 26" aria-hidden="true"><path pathLength="1" d="${Number(n) === 2 ? STAR : HEART}"/></svg>`;

        /* ─── Tic Tac Toe ─── */
        const T_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
        const tLine = c => T_LINES.find(([a, b, e]) => c[a] && c[a] === c[b] && c[a] === c[e]);
        const TTT = {
            key: 'ttt', table: 'tictactoe_game',
            fresh: (o, first) => ({ cells: Array(9).fill(null), turn: first, first, winner: null, fade: o.style === 'fade', order: [] }),
            started: s => s.cells.some(Boolean),
            toRow: s => ({ board: [...s.cells.map(v => v ? String(v) : null), ...(s.fade ? [{ fade: true, order: s.order }] : [])], turn: s.turn, winner: s.winner ? String(s.winner) : null }),
            fromRow(r) {
                if (!Array.isArray(r.board) || r.board.length < 9) return null;
                const x = r.board[9] || {}, cells = r.board.slice(0, 9).map(v => v ? Number(v) : null);
                return { cells, turn: Number(r.turn) || 1, first: 1, winner: r.winner === 'draw' ? 'draw' : r.winner ? Number(r.winner) : null, fade: !!x.fade, order: x.order || cells.map((v, i) => v ? i : -1).filter(i => i >= 0) };
            },
            play(s, i) {
                if (s.winner || s.cells[i]) return null;
                const cells = [...s.cells];
                let order = [...s.order, i];
                cells[i] = s.turn;
                if (s.fade) {
                    const own = order.filter(k => cells[k] === s.turn);
                    if (own.length > 3) { cells[own[0]] = null; order = order.filter(k => k !== own[0]); }
                }
                const winner = tLine(cells) ? s.turn : cells.every(Boolean) ? 'draw' : null;
                return { ...s, cells, order, winner, turn: winner ? s.turn : other(s.turn) };
            },
            bot(s, level) {
                const free = s.cells.map((v, i) => v ? -1 : i).filter(i => i >= 0);
                if (Math.random() < { easy: .65, mid: .2, hard: 0 }[level]) return pick(free);
                if (free.length === 9) return pick([4, 0, 2, 6, 8]);
                const who = s.turn, look = (st, depth) => {
                    if (st.winner) return st.winner === 'draw' ? 0 : (st.winner === who ? 1 : -1) * (depth + 1);
                    if (!depth) return 0;
                    const vals = st.cells.map((v, i) => v ? null : look(TTT.play(st, i), depth - 1)).filter(v => v !== null);
                    return st.turn === who ? Math.max(...vals) : Math.min(...vals);
                };
                const depth = level === 'hard' ? 6 : 3, scored = shuffle(free).map(i => [look(TTT.play(s, i), depth - 1), i]);
                return scored.sort((a, b) => b[0] - a[0])[0][1];
            },
            view(host, play) {
                host.classList.add('gm-ttt');
                host.innerHTML = `<svg class="gm-ttt-lines" viewBox="0 0 300 300" aria-hidden="true"><path pathLength="1" d="M101 14c-3 60 3 190-1 272"/><path pathLength="1" d="M200 12c3 80-4 180 1 274"/><path pathLength="1" d="M13 100c80 3 190-4 274 0"/><path pathLength="1" d="M14 201c70-3 200 3 272-1"/></svg><div class="gm-ttt-cells"></div><svg class="gm-ttt-win" viewBox="0 0 300 300" aria-hidden="true"></svg>`;
                const box = host.querySelector('.gm-ttt-cells'), win = host.querySelector('.gm-ttt-win');
                const cells = Array.from({ length: 9 }, (_, i) => { const b = h(`<button type="button"></button>`); b.addEventListener('click', () => play(i)); box.append(b); return b; });
                return (s, prev, can) => {
                    const own = s.order.filter(k => s.cells[k] === s.turn), fading = s.fade && !s.winner && own.length === 3 ? own[0] : -1;
                    const line = tLine(s.cells);
                    cells.forEach((b, i) => {
                        const v = s.cells[i], was = prev ? prev.cells[i] : v;
                        b.innerHTML = v ? mark(v, `${was !== v ? 'new' : ''}${i === fading ? ' fading' : ''}${line && !line.includes(i) ? ' dim' : ''}`) : (was ? mark(was, 'gone') : '');
                        b.disabled = !can || !!v;
                        b.setAttribute('aria-label', `Row ${Math.floor(i / 3) + 1}, column ${i % 3 + 1}: ${v ? letter(v) : 'empty'}`);
                    });
                    const p = i => [50 + (i % 3) * 100, 50 + Math.floor(i / 3) * 100];
                    if (line) { const [a, , b] = line, [x1, y1] = p(a), [x2, y2] = p(b), k = .16; win.innerHTML = `<path class="p${s.winner}" pathLength="1" d="M${x1 - (x2 - x1) * k} ${y1 - (y2 - y1) * k}L${x2 + (x2 - x1) * k} ${y2 + (y2 - y1) * k}"/>`; }
                    else win.innerHTML = '';
                };
            }
        };

        /* ─── Connect 4 ─── */
        const CC = 7, CR = 6, ci = (c, r) => r * CC + c;
        const C_LINES = (() => {
            const out = [];
            for (let r = 0; r < CR; r++) for (let c = 0; c < CC; c++) [[1, 0], [0, 1], [1, 1], [1, -1]].forEach(([x, y]) => {
                const ec = c + x * 3, er = r + y * 3;
                if (ec < CC && er < CR && er >= 0) out.push([0, 1, 2, 3].map(k => ci(c + x * k, r + y * k)));
            });
            return out;
        })();
        const cLine = b => C_LINES.find(l => b[l[0]] && l.every(i => b[i] === b[l[0]]));
        const C4 = {
            key: 'c4', table: 'connect4_game',
            fresh: (o, first) => ({ board: Array(42).fill(null), turn: first, first, winner: null }),
            started: s => s.board.some(Boolean),
            toRow: s => ({ board: s.board.map(v => v ? String(v) : null), turn: s.turn, winner: s.winner ? String(s.winner) : null }),
            fromRow: r => Array.isArray(r.board) && r.board.length === 42 ? { board: r.board.map(v => v ? Number(v) : null), turn: Number(r.turn) || 1, first: 1, winner: r.winner === 'draw' ? 'draw' : r.winner ? Number(r.winner) : null } : null,
            row: (b, c) => { for (let r = CR - 1; r >= 0; r--) if (!b[ci(c, r)]) return r; return -1; },
            play(s, c) {
                const r = C4.row(s.board, c);
                if (s.winner || r < 0) return null;
                const board = [...s.board];
                board[ci(c, r)] = s.turn;
                const winner = cLine(board) ? s.turn : board.every(Boolean) ? 'draw' : null;
                return { ...s, board, winner, turn: winner ? s.turn : other(s.turn) };
            },
            bot(s, level) {
                const who = s.turn, cols = [3, 2, 4, 1, 5, 0, 6], open = b => cols.filter(c => !b[c]);
                if (Math.random() < { easy: .45, mid: .08, hard: 0 }[level]) return pick(open(s.board));
                const rate = b => C_LINES.reduce((sum, l) => { let a = 0, e = 0; l.forEach(i => { if (b[i] === who) a++; else if (b[i]) e++; }); return sum + (a && e ? 0 : a === 3 ? 12 : a === 2 ? 3 : e === 3 ? -13 : e === 2 ? -3 : 0); }, 0) + [0, 1, 2, 3, 4, 5].reduce((n, r) => n + (b[ci(3, r)] === who ? 2 : 0), 0);
                const look = (st, depth, lo, hi) => {
                    if (st.winner) return st.winner === 'draw' ? 0 : (st.winner === who ? 1 : -1) * (1000 + depth);
                    if (!depth) return rate(st.board);
                    const max = st.turn === who;
                    let best = max ? -Infinity : Infinity;
                    for (const c of open(st.board)) {
                        const v = look(C4.play(st, c), depth - 1, lo, hi);
                        if (max) { best = Math.max(best, v); lo = Math.max(lo, v); } else { best = Math.min(best, v); hi = Math.min(hi, v); }
                        if (lo >= hi) break;
                    }
                    return best;
                };
                const depth = { easy: 1, mid: 3, hard: 5 }[level];
                return open(s.board).map(c => [look(C4.play(s, c), depth - 1, -Infinity, Infinity) + Math.random(), c]).sort((a, b) => b[0] - a[0])[0][1];
            },
            view(host, play) {
                host.classList.add('gm-c4');
                const D = 52, W = CC * D, H = CR * D, x = c => D / 2 + c * D, y = r => D / 2 + r * D;
                const disc = n => `<circle r="22"/><circle class="in" r="16.5"/><path d="${n === 2 ? STAR : HEART}" transform="scale(.95) translate(0 ${n === 2 ? 0 : .6})"/>`;
                const hole = (c, r) => `M${x(c) - 20.5} ${y(r)}a20.5 20.5 0 1 0 41 0a20.5 20.5 0 1 0-41 0z`;
                let holes = '';
                for (let r = 0; r < CR; r++) for (let c = 0; c < CC; c++) holes += hole(c, r);
                host.innerHTML = `<svg viewBox="-10 -${D + 4} ${W + 20} ${H + D + 30}" role="group" aria-label="Connect 4 board"><rect class="back" x="-2" y="-2" width="${W + 4}" height="${H + 4}" rx="16"/><g class="ghost" visibility="hidden"></g><g class="discs"></g><path class="legs" d="M22 ${H + 4}v18M${W - 22} ${H + 4}v18"/><path class="front" fill-rule="evenodd" d="M10-8H${W - 10}a18 18 0 0 1 18 18V${H - 10}a18 18 0 0 1-18 18H10A18 18 0 0 1-8 ${H - 10}V10A18 18 0 0 1 10-8z${holes}"/><g class="rings"></g><g class="cols"></g></svg>`;
                const svg = host.firstElementChild, discs = svg.querySelector('.discs'), ghost = svg.querySelector('.ghost'), rings = svg.querySelector('.rings'), cols = svg.querySelector('.cols');
                let cur = null, can = false, hot = -1;
                cols.innerHTML = Array.from({ length: CC }, (_, c) => `<rect x="${c * D}" y="-${D}" width="${D}" height="${H + D}" role="button" tabindex="0" aria-label="Column ${c + 1}"/>`).join('');
                const colAt = e => { const b = svg.getBoundingClientRect(), px = (e.clientX - b.left) / b.width * (W + 20) - 10; return Math.max(0, Math.min(CC - 1, Math.floor(px / D))); };
                const aim = c => {
                    hot = c;
                    const ok = can && c >= 0 && !cur.board[c];
                    ghost.setAttribute('visibility', ok ? 'visible' : 'hidden');
                    if (ok) { ghost.innerHTML = disc(cur.turn); ghost.setAttribute('class', `ghost disc p${cur.turn}`); ghost.style.transform = `translate(${x(c)}px, ${-D / 2 - 6}px)`; }
                };
                svg.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.buttons) aim(colAt(e)); });
                svg.addEventListener('pointerdown', e => aim(colAt(e)));
                svg.addEventListener('pointerleave', () => aim(-1));
                svg.addEventListener('pointercancel', () => aim(-1));
                svg.addEventListener('click', e => { const c = colAt(e); if (can) { play(c); if (!matchMedia('(hover: hover)').matches) aim(-1); } });
                [...cols.children].forEach((r, c) => {
                    r.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play(c); } });
                    r.addEventListener('focus', () => { if (r.matches(':focus-visible')) aim(c); });
                });
                return (s, prev, ok) => {
                    cur = s;
                    can = ok;
                    svg.classList.toggle('can', ok);
                    const line = cLine(s.board);
                    discs.innerHTML = '';
                    s.board.forEach((v, i) => {
                        if (!v) return;
                        const c = i % CC, r = Math.floor(i / CC), g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
                        g.setAttribute('class', `disc p${v}${line && !line.includes(i) ? ' dim' : ''}`);
                        g.innerHTML = disc(v);
                        g.style.transform = `translate(${x(c)}px, ${y(r)}px)`;
                        discs.append(g);
                        if (prev && prev.board[i] !== v) {
                            const at = dy => `translate(${x(c)}px, ${y(r) - dy}px)`, fall = (r + 1.2) * D, t = 170 + 105 * Math.sqrt(r + 1) * 1.5;
                            move(g, [{ transform: at(fall), easing: 'cubic-bezier(.45,0,.9,.55)' }, { transform: at(0), offset: .62, easing: 'ease-out' }, { transform: at(fall * .07 + 5), offset: .79, easing: 'ease-in' }, { transform: at(0), offset: 1 }], { duration: t * 1.5 });
                            setTimeout(() => sound.drop(), calm() ? 0 : t * .9);
                        }
                    });
                    rings.innerHTML = line ? line.map(i => `<circle class="p${s.winner}" cx="${x(i % CC)}" cy="${y(Math.floor(i / CC))}" r="22"/>`).join('') : '';
                    aim(matchMedia('(hover: hover)').matches ? hot : -1);
                };
            }
        };

        /* ─── Dots and Boxes ─── the board size is read off the saved board */
        const dSize = lines => ({ 12: 2, 24: 3, 40: 4, 60: 5 })[lines.length] || 0;
        const dEdges = (n, r, c) => [r * n + c, (r + 1) * n + c, (n + 1) * n + r * (n + 1) + c, (n + 1) * n + r * (n + 1) + c + 1];
        const DOTS = {
            key: 'dots', table: 'dots_boxes_game',
            fresh: (o, first) => { const n = Number(o.size) || 4; return { n, lines: Array(2 * n * (n + 1)).fill(null), boxes: Array(n * n).fill(null), turn: first, first, winner: null }; },
            started: s => s.lines.some(Boolean),
            toRow: s => ({ lines: s.lines.map(v => v ? String(v) : null), boxes: s.boxes.map(v => v ? String(v) : null), turn: s.turn, winner: s.winner ? String(s.winner) : null }),
            fromRow(r) {
                if (!Array.isArray(r.lines) || !Array.isArray(r.boxes)) return null;
                const n = dSize(r.lines), num = v => v ? Number(v) : null;
                return n && r.boxes.length === n * n ? { n, lines: r.lines.map(num), boxes: r.boxes.map(num), turn: Number(r.turn) || 1, first: 1, winner: r.winner === 'draw' ? 'draw' : num(r.winner) } : null;
            },
            score: s => ({ 1: s.boxes.filter(v => v === 1).length, 2: s.boxes.filter(v => v === 2).length }),
            gained: (a, b) => a.boxes.filter(Boolean).length < b.boxes.filter(Boolean).length,
            play(s, i) {
                if (s.winner || s.lines[i]) return null;
                const lines = [...s.lines], boxes = [...s.boxes], n = s.n;
                let got = false, winner = null;
                lines[i] = s.turn;
                for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const e = dEdges(n, r, c); if (!boxes[r * n + c] && e.includes(i) && e.every(k => lines[k])) { boxes[r * n + c] = s.turn; got = true; } }
                if (lines.every(Boolean)) { const t = DOTS.score({ boxes }); winner = t[1] === t[2] ? 'draw' : t[1] > t[2] ? 1 : 2; }
                return { ...s, lines, boxes, winner, turn: got || winner ? s.turn : other(s.turn) };
            },
            bot(s, level) {
                const free = shuffle(s.lines.map((v, i) => v ? -1 : i).filter(i => i >= 0));
                const sides = (st, i) => { let m = 0; for (let r = 0; r < st.n; r++) for (let c = 0; c < st.n; c++) { const e = dEdges(st.n, r, c); if (e.includes(i)) m = Math.max(m, e.filter(k => st.lines[k]).length); } return m; };
                if (level === 'easy' && Math.random() < .5) return free[0];
                const take = free.find(i => sides(s, i) === 3);
                if (take !== undefined) return take;
                const safe = free.filter(i => sides(s, i) < 2);
                if (safe.length) return safe[0];
                if (level !== 'hard') return free[0];
                const cost = i => { let st = DOTS.play(s, i), n = 0, k; while (!st.winner && (k = st.lines.findIndex((v, j) => !v && sides(st, j) === 3)) >= 0) { st = DOTS.play(st, k); n++; } return n; };
                return free.map(i => [cost(i), i]).sort((a, b) => a[0] - b[0])[0][1];
            },
            view(host, play) {
                host.classList.add('gm-dots');
                return (s, prev, can) => {
                    const n = s.n, P = 18, G = (336 - 2 * P) / n, at = k => P + k * G, was = prev && prev.n === n ? prev : null;
                    let out = '';
                    s.boxes.forEach((v, i) => {
                        if (!v) return;
                        const cx = at(i % n) + G / 2, cy = at(Math.floor(i / n)) + G / 2, fresh = was && !was.boxes[i];
                        out += `<g class="box p${v}${fresh ? ' new' : ''}" style="transform-origin:${cx}px ${cy}px"><rect x="${cx - G / 2 + 3}" y="${cy - G / 2 + 3}" width="${G - 6}" height="${G - 6}" rx="${G * .14}"/><path d="${v === 2 ? STAR : HEART}" transform="translate(${cx} ${cy}) scale(${G / 38})"/></g>`;
                    });
                    const last = was ? s.lines.findIndex((v, i) => v && !was.lines[i]) : -1;
                    s.lines.forEach((v, i) => {
                        const flat = i < n * (n + 1), k = flat ? i : i - n * (n + 1), r = Math.floor(k / (flat ? n : n + 1)), c = k % (flat ? n : n + 1);
                        const x1 = at(c), y1 = at(r), x2 = flat ? x1 + G : x1, y2 = flat ? y1 : y1 + G;
                        out += v ? `<path class="ln p${v}${i === last ? ' new' : ''}" pathLength="1" d="M${x1} ${y1}L${x2} ${y2}"/>`
                            : `<g class="open${can ? '' : ' off'}" data-i="${i}" ${can ? `role="button" tabindex="0" aria-label="${flat ? 'Across' : 'Down'} line, row ${r + 1}, column ${c + 1}"` : ''}><path class="ln" d="M${x1} ${y1}L${x2} ${y2}"/><path class="hit" stroke-width="${G * .42}" d="M${flat ? x1 + G * .16 : x1} ${flat ? y1 : y1 + G * .16}L${flat ? x2 - G * .16 : x2} ${flat ? y2 : y2 - G * .16}"/></g>`;
                    });
                    for (let r = 0; r <= n; r++) for (let c = 0; c <= n; c++) out += `<circle class="dot" cx="${at(c)}" cy="${at(r)}" r="5.5"/>`;
                    host.innerHTML = `<svg viewBox="0 0 336 336" class="turn${s.turn}" role="group" aria-label="Dots and Boxes board">${out}</svg>`;
                    if (!can) return;
                    host.firstElementChild.addEventListener('click', e => { const g = e.target.closest('[data-i]'); if (g) play(Number(g.dataset.i)); });
                    host.firstElementChild.addEventListener('keydown', e => { const g = e.target.closest('[data-i]'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); play(Number(g.dataset.i)); } });
                };
            }
        };

        /* ─── Our Wordle ─── */
        const WORDS = ('about above actor adore alarm album alive angel apple april arrow aside award bacon badge baker beach beard berry birth blaze blend bloom board boost brain brave bread brick bride brief bring brown brush bunch cabin camel candy chair charm chase cheek cheer chess chest child chili choir cider clean clear climb clock cloud coast cocoa comet coral couch cover crane cream crown curry dance diary dough dozen draft dream dress drift drink drive eagle earth eight elbow enjoy event extra fable fairy fancy feast fence ferry field first flame float floor flour flute focus forty frame fresh frost fruit funny ghost giant glass globe glove grace grain grand grape grass great green guest guide habit happy heart hello honey horse hotel house human humor igloo image ivory jelly jewel joker juice karma kayak kitty knock koala label laugh layer lemon light lilac linen local lucky lunch magic mango maple march match medal melon mercy merry metal model money month moral motor mouse mouth movie music nacho night noble north novel nurse ocean olive onion opera orbit otter paint panda paper party pasta patch peace peach pearl petal phone photo piano pilot pizza place plant plate poppy pouch pride prize proud puppy queen quick quiet quilt radio raven ready relax river roast robin robot round royal salad sauce scarf scent shade shape share sheep shell shine shirt shore skate skirt sleep smile smoke snack solar sound south space spark spice spoon sport squad stage stamp stars steak stone storm story straw sugar sunny sweet swing table taste teddy thank tiger toast today torch touch tower train treat trust tulip twirl uncle unity urban vital voice wagon watch water whale wheat wheel white whole woman world yacht young youth zebra').split(' ');
        const marksFor = (answer, guess) => {
            const m = Array(5).fill('no'), rest = answer.split('');
            [...guess].forEach((l, i) => { if (l === answer[i]) { m[i] = 'yes'; rest[i] = null; } });
            [...guess].forEach((l, i) => { if (m[i] !== 'yes') { const k = rest.indexOf(l); if (k >= 0) { m[i] = 'near'; rest[k] = null; } } });
            return m;
        };
        const wOver = w => !!w && (w.guesses.includes(w.answer) || w.guesses.length >= 6);
        const wFrom = r => r && r.answer ? { answer: r.answer, setter: r.setter === 'M' ? 2 : 1, guesses: r.guesses || [], active: r.round_active !== false, wins: { 1: r.j_wins || 0, 2: r.m_wins || 0 } } : null;
        async function wRow() { const db = await dbFor('wordle_games'); if (!db) return null; const { data, error } = await db.from('wordle_games').select('*').eq('id', 1).maybeSingle(); if (error) throw error; return data; }
        function startWordle(u, o) {
            const online = o.mode === 'online', solo = o.mode === 'bot', mine = me();
            const bar = solo ? null : vsBar(), status = h('<p class="gm-status" role="status"></p>'), area = h('<div class="gm-word"></div>');
            let w = null, wins = { 1: 0, 2: 0 }, stamp = null, typed = '', busy = false, screen = '', keys = null, onType = null;
            if (bar) u.body.append(bar.el);
            u.body.append(status, area);
            const say = t => { status.textContent = t; };
            const paintBar = turn => { if (bar) bar.set({ turn, score: w ? w.wins || wins : wins, sub: { 1: 'solved', 2: 'solved' } }); };

            function keyboard(enter) {
                const el = h(`<div class="gm-keys">${['qwertyuiop', 'asdfghjkl', '+zxcvbnm-'].map(r => `<div>${[...r].map(k => k === '+' ? `<button type="button" class="big" data-k="Enter">${enter}</button>` : k === '-' ? `<button type="button" class="big" data-k="Backspace" aria-label="Delete">${icon('erase')}</button>` : `<button type="button" data-k="${k}">${k}</button>`).join('')}</div>`).join('')}</div>`);
                el.addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (b) press(b.dataset.k); });
                return el;
            }
            function press(k) {
                if (!onType || busy) return;
                if (/^[a-z]$/i.test(k) && k.length === 1) { if (typed.length < 5) { typed += k.toLowerCase(); sound.tap(); d.haptic(6); onType(); } }
                else if (k === 'Backspace') { typed = typed.slice(0, -1); onType(); }
                else if (k === 'Enter') onType(true);
            }
            u.on(document, 'keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || !onType || wall.classList.contains('hidden')) return; if (e.key === 'Enter' && e.target.tagName === 'BUTTON') return; press(e.key); });
            const rowHtml = (word, marks) => Array.from({ length: 5 }, (_, i) => `<span class="gm-tile${marks ? ' ' + marks[i] : ''}${word[i] && !marks ? ' has' : ''}">${word[i] || ''}</span>`).join('');
            const shake = el => { sound.bad(); d.haptic(30); move(el, [0, -7, 7, -5, 5, 0].map(v => ({ transform: `translateX(${v}px)` })), { duration: 340 }); };

            /* writing a word for the other one */
            function setScreen(setter, note) {
                screen = 'set';
                typed = '';
                const to = letter(other(setter));
                area.innerHTML = `<div class="gm-tiles one"><div class="gm-tr"></div></div>`;
                const row = area.querySelector('.gm-tr');
                keys = keyboard('Send');
                area.append(keys);
                say(note || `Write a five-letter word for ${to} to guess.`);
                paintBar(setter);
                onType = async go => {
                    row.innerHTML = rowHtml(typed);
                    if (!go) return;
                    if (typed.length < 5) { say('It needs five letters.'); shake(row); return; }
                    const next = { answer: typed, setter, guesses: [], active: true, wins: w ? w.wins : wins };
                    if (online && !(await save(next, true))) return;
                    w = next;
                    sound.good(2);
                    if (online) { d.showToast(`Your word is waiting for ${to}.`); show(); }
                    else passScreen(to);
                };
                onType();
            }
            function passScreen(to) {
                screen = 'pass';
                onType = null;
                area.innerHTML = `<div class="gm-pass">${art('wordle')}<p>Word hidden. Pass this to ${to}.</p><button type="button" class="add-btn">I’m ${to}, show the board</button></div>`;
                say('');
                area.querySelector('button').addEventListener('click', () => { sound.tap(); show(); });
            }
            function boardScreen(canGuess, from) {
                screen = 'board';
                typed = '';
                area.innerHTML = `<div class="gm-tiles">${Array.from({ length: 6 }, (_, r) => `<div class="gm-tr">${w.guesses[r] ? rowHtml(w.guesses[r], marksFor(w.answer, w.guesses[r])) : rowHtml('')}</div>`).join('')}</div>`;
                const rows = [...area.querySelectorAll('.gm-tr')];
                const seen = {}, rank = { no: 1, near: 2, yes: 3 };
                w.guesses.forEach(g => marksFor(w.answer, g).forEach((m, i) => { if ((rank[seen[g[i]]] || 0) < rank[m]) seen[g[i]] = m; }));
                if (canGuess) {
                    keys = keyboard('Guess');
                    area.append(keys);
                    keys.querySelectorAll('[data-k]').forEach(b => { if (seen[b.dataset.k]) b.classList.add(seen[b.dataset.k]); });
                }
                /* turn the newest row over, one tile at a time */
                const newest = w.guesses.length - 1;
                if (from !== undefined && newest >= from) {
                    [...rows[newest].children].forEach((t, i) => {
                        const m = marksFor(w.answer, w.guesses[newest])[i];
                        t.classList.remove(m);
                        t.classList.add('has');
                        u.wait(calm() ? 0 : i * 190, () => {
                            move(t, [{ transform: 'rotateX(0)' }, { transform: 'rotateX(90deg)' }], { duration: 130, easing: 'ease-in' });
                            u.wait(calm() ? 0 : 130, () => { t.classList.add(m); t.classList.remove('has'); if (m !== 'no') sound.note(m === 'yes' ? i + 3 : i, .2); else sound.tap(); move(t, [{ transform: 'rotateX(90deg)' }, { transform: 'rotateX(0)' }], { duration: 190 }); });
                        });
                    });
                }
                onType = !canGuess ? null : async go => {
                    const row = rows[w.guesses.length];
                    if (!row) return;
                    row.innerHTML = rowHtml(typed);
                    if (typed && !go) move(row.children[typed.length - 1], [{ transform: 'scale(1.12)' }, { transform: 'none' }], { duration: 160 });
                    if (!go) return;
                    if (typed.length < 5) { say('It needs five letters.'); shake(row); return; }
                    const guess = typed, next = { ...w, guesses: [...w.guesses, guess] }, solver = other(w.setter);
                    if (guess === w.answer && !solo) next.wins = { ...w.wins, [solver]: w.wins[solver] + 1 };
                    if (online && !(await save(next))) return;
                    const n = w.guesses.length;
                    w = next;
                    show(n);
                };
            }
            async function save(next, fresh) {
                busy = true;
                const db = await dbFor('wordle_games'), solved = next.guesses.includes(next.answer);
                const row = { answer: next.answer, setter: letter(next.setter), guesses: next.guesses, round_active: true, winner: solved ? letter(other(next.setter)) : null, j_wins: next.wins[1], m_wins: next.wins[2], updated_at: new Date().toISOString() };
                const q = stamp && !fresh ? db.from('wordle_games').update(row).eq('id', 1).eq('updated_at', stamp) : db.from('wordle_games').upsert({ id: 1, ...row });
                const { data, error } = await q.select();
                busy = false;
                if (error || !data || !data.length) { if (error) console.error(error); d.showToast(error ? 'That wasn’t saved. Check your connection and try again.' : 'The word changed on the other device.', { type: 'error' }); if (!error) load(); return false; }
                stamp = data[0].updated_at;
                tellMoved('wordle');
                return true;
            }
            function show(from) {
                const done = wOver(w), solver = w ? other(w.setter) : 0;
                u.hideOver();
                if (!w || !w.active) { const setter = online ? mine : w ? other(w.setter) : 1; setScreen(setter); return; }
                const guessing = solo || !online || solver === mine;
                boardScreen(guessing && !done, from);
                paintBar(done ? 0 : solver);
                if (!done) {
                    const left = plural(6 - w.guesses.length, 'guess').replace('guesss', 'guesses');
                    say(solo ? `Guess the word. ${left} left.` : guessing ? `${online ? 'Your' : letter(solver) + '’s'} turn to guess. ${left} left.` : `${letter(solver)} is guessing “${w.answer}”. ${left} left.`);
                    return;
                }
                say('');
                const solved = w.guesses.includes(w.answer), n = w.guesses.length, word = w.answer.toUpperCase();
                const nextSetter = solver, iSetNext = !online || nextSetter === mine;
                u.wait(from === undefined || calm() ? 0 : 1500, () => {
                    u.over({
                        who: solo ? 'solo' : solved ? solver : 'draw', quiet: from === undefined, lost: solo && !solved,
                        title: solved ? (solo ? `Solved in ${n}` : `${letter(solver)} got it in ${n}!`) : `The word was ${word}`,
                        sub: solo ? (solved ? 'One more?' : 'So close. One more?') : online && !iSetNext ? `${letter(nextSetter)} writes the next word.` : `${letter(nextSetter)} writes the next word.`,
                        againLabel: solo ? 'New word' : online && !iSetNext ? 'I’ll write one instead' : 'Write a word',
                        again: () => { if (solo) newSolo(); else setScreen(online ? mine : nextSetter); }
                    });
                });
            }
            function newSolo() { w = { answer: pick(WORDS.filter(x => !w || x !== w.answer)), setter: other(mine), guesses: [], active: true, wins }; show(); }
            async function load(first) {
                try {
                    const r = await wRow();
                    if (!u.alive || !u.playing) return;
                    const got = wFrom(r), same = got && w && got.answer === w.answer && got.guesses.length === w.guesses.length && got.active === w.active;
                    stamp = r ? r.updated_at : null;
                    if (same && !first) return;
                    const grew = got && w && got.answer === w.answer && got.guesses.length > w.guesses.length ? w.guesses.length : undefined;
                    if (screen === 'set' && typed && !first) { w = got || w; return; }
                    w = got;
                    show(grew);
                } catch (e) { console.error(e); if (first) say('The word could not load. Check your connection.'); }
            }
            if (solo) newSolo();
            else if (!online) show();
            else {
                say('Looking for your word');
                turns();
                const poke = k => { if (k === 'wordle' && !busy) load(); };
                turnFns.add(poke);
                u.onLeave(() => turnFns.delete(poke));
                u.every(8000, () => { if (!document.hidden && !busy) load(); });
                u.on(document, 'visibilitychange', () => { if (!document.hidden && !busy) load(); });
                load(true);
            }
        }

        /* ─── Memory Match ─── */
        const EXTRA = ['castle', 'moon', 'camera', 'balloon', 'blossom', 'letter', 'music', 'book', 'jar', 'wand', 'bubbles', 'snow', 'autumn', 'rain', 'lamp', 'trophy', 'palette', 'dice', 'stars', 'ribbon', 'home', 'hourglass', 'phone', 'mood', 'weather', 'chat', 'games', 'pin', 'heart', 'fireworks', 'signature', 'thought'];
        function startMemory(u, o) {
            const n = Number(o.size), pairs = n * n / 2, duo = o.players === '2';
            const bar = duo ? vsBar() : null, info = h('<div class="gm-stats"><span><b>0</b> moves</span><span><b>0:00</b></span></div>'), grid = h(`<div class="gm-cards n${n}" style="--n:${n}"></div>`), foot = h('<div class="gm-row gm-foot"><button type="button" class="fav-filter-btn">New shuffle</button></div>');
            const status = h('<p class="gm-status" role="status"></p>');
            let open = [], left, moves, t0, secs, turn = 1, got, busy, streak, tick = 0;
            u.body.append(...(duo ? [bar.el, status] : [info]), grid, foot);
            foot.firstElementChild.addEventListener('click', deal);
            const paint = () => {
                if (duo) { bar.set({ turn, score: got, sub: { 1: 'pairs', 2: 'pairs' } }); status.textContent = `${letter(turn)}’s turn`; }
                else { info.children[0].firstChild.textContent = moves; info.children[1].firstChild.textContent = clock(secs); }
            };
            function deal() {
                u.hideOver();
                clearInterval(tick);
                open = []; left = pairs; moves = 0; t0 = 0; secs = 0; got = { 1: 0, 2: 0 }; busy = false; streak = 0;
                const pics = shuffle(d.photos().filter(p => p.src)).slice(0, pairs).map((p, i) => ({ k: 'p' + i, html: `<img src="${d.escapeHtml(p.src)}" alt="" draggable="false">` }));
                const more = shuffle(EXTRA).slice(0, pairs - pics.length).map(x => ({ k: x, html: `<span class="gm-cpic">${icon(x)}</span>` }));
                const cards = shuffle([...pics, ...more].flatMap(c => [c, c]));
                grid.replaceChildren(...cards.map((c, i) => {
                    const el = h(`<button type="button" class="gm-card" aria-label="Card ${i + 1}, face down"><span class="gm-card-in"><span class="gm-cb">${mark(1)}</span><span class="gm-cf">${c.html}</span></span></button>`);
                    el.dataset.k = c.k;
                    el.addEventListener('click', () => flip(el));
                    move(el, [{ opacity: 0, transform: 'translateY(-24px) rotate(-8deg)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: i * Math.min(28, 700 / cards.length), fill: 'backwards' });
                    return el;
                }));
                paint();
            }
            function flip(el) {
                if (busy || el.classList.contains('up')) return;
                if (!t0) { t0 = Date.now(); if (!duo) tick = u.every(500, () => { secs = Math.floor((Date.now() - t0) / 1000); paint(); }); }
                el.classList.add('up');
                el.setAttribute('aria-label', 'Card, face up');
                sound.flip();
                d.haptic(8);
                open.push(el);
                if (open.length < 2) return;
                const [a, b] = open, hit = a.dataset.k === b.dataset.k;
                open = [];
                moves++;
                busy = true;
                paint();
                u.wait(hit ? 420 : 860, () => {
                    busy = false;
                    if (hit) {
                        left--;
                        got[turn]++;
                        [a, b].forEach(c => { c.classList.add('won', 'p' + (duo ? turn : 1)); });
                        sound.good(streak++);
                        paint();
                        if (!left) done();
                    } else {
                        [a, b].forEach(c => { c.classList.remove('up'); c.setAttribute('aria-label', 'Card, face down'); });
                        streak = 0;
                        turn = duo ? other(turn) : 1;
                        paint();
                    }
                });
            }
            async function done() {
                clearInterval(tick);
                secs = Math.floor((Date.now() - t0) / 1000);
                paint();
                if (duo) { const w = got[1] === got[2] ? 'draw' : got[1] > got[2] ? 1 : 2; u.wait(500, () => u.over({ who: w, title: w === 'draw' ? 'A draw' : `${letter(w)} wins!`, sub: `${got[1]} pairs to ${got[2]}.`, again: deal })); return; }
                const key = `memory-${n}x${n}`, best = (await topScores(key, 'seconds', true))[0];
                await saveScore(key, o.who, moves, secs);
                const rows = await topScores(key, 'seconds', true);
                if (!u.alive || !u.playing) return;
                u.over({ who: Number(o.who), title: !best || secs < best.seconds ? 'A new best time!' : 'All matched!', sub: `${clock(secs)} in ${plural(moves, 'move')}.`, again: deal, extra: memScores(rows, n) });
            }
            deal();
        }
        const memScores = (rows, n) => scoreList(rows, `Best times, ${n} by ${n}`, r => clock(r.seconds), r => plural(r.moves, 'move'));

        /* ─── Odd One Out ─── */
        function startOdd(u, o) {
            const calmMode = o.style === 'calm';
            const top = h(`<div class="gm-stats"><span><b>0</b> found</span><span class="gm-lives"></span></div>`), bar = h('<div class="gm-time"><i></i></div>'), grid = h('<div class="gm-odd"></div>');
            let round, score, odd, timer = 0, on, lives, limitAnim = null;
            u.body.append(top, bar, grid);
            bar.hidden = calmMode;
            function begin() { u.hideOver(); round = 0; score = 0; on = true; lives = 3; next(); }
            const paint = () => { top.children[0].firstChild.textContent = score; top.children[1].innerHTML = calmMode ? icon('heart-full').repeat(lives) : ''; };
            function next() {
                round++;
                paint();
                const n = Math.min(2 + Math.floor((round - 1) / 2), 6), diff = Math.max(5, 20 - round), limit = Math.max(900, 3000 - round * 130);
                let hue = Math.floor(Math.random() * 310);
                if (hue > 245) hue += 50;
                const base = 42 + Math.random() * 16, lit = Math.max(14, Math.min(86, base + (Math.random() < .5 ? 1 : -1) * diff));
                odd = Math.floor(Math.random() * n * n);
                grid.style.setProperty('--n', n);
                grid.replaceChildren(...Array.from({ length: n * n }, (_, i) => {
                    const b = h(`<button type="button" aria-label="Tile ${i + 1}" style="background:hsl(${hue} 40% ${i === odd ? lit : base}%)"></button>`);
                    b.addEventListener('pointerdown', e => { e.preventDefault(); tap(i, b); });
                    b.addEventListener('click', e => { if (e.detail === 0) tap(i, b); });
                    move(b, [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, delay: i * 5, fill: 'backwards' });
                    return b;
                }));
                clearTimeout(timer);
                if (calmMode) return;
                if (limitAnim) limitAnim.cancel();
                limitAnim = bar.firstElementChild.animate([{ transform: 'scaleX(1)', background: C.sage }, { background: C.gold, offset: .6 }, { transform: 'scaleX(0)', background: C.rose }], { duration: limit, fill: 'forwards' });
                timer = u.wait(limit, () => end('Time’s up'));
            }
            function tap(i, b) {
                if (!on) return;
                if (i === odd) { score++; sound.good(Math.min(score, 6)); d.haptic(10); next(); return; }
                d.haptic([20, 30, 20]);
                if (calmMode && --lives > 0) { sound.bad(); b.classList.add('miss'); paint(); return; }
                end('Not that one');
            }
            async function end(why) {
                if (!on) return;
                on = false;
                clearTimeout(timer);
                if (limitAnim) limitAnim.pause();
                paint();
                [...grid.children].forEach((b, i) => { b.disabled = true; b.classList.add(i === odd ? 'was' : 'off'); });
                sound.bad();
                if (calmMode) { u.wait(700, () => u.over({ who: 'solo', title: `You found ${score}`, sub: 'No clock, no rush. That one with the ring was it.', again: begin })); return; }
                const best = (await topScores('oddcolor', 'moves'))[0];
                await saveScore('oddcolor', o.who, score);
                const rows = await topScores('oddcolor', 'moves');
                if (!u.alive || !u.playing) return;
                const top1 = score && (!best || score > best.moves);
                u.wait(500, () => u.over({ who: top1 ? Number(o.who) : 'solo', title: top1 ? 'A new best!' : why, sub: `${plural(score, 'tile')} found.`, again: begin, quiet: !top1, extra: oddScores(rows) }));
            }
            begin();
        }
        const oddScores = rows => scoreList(rows, 'Best runs', r => plural(r.moves, 'tile'));

        /* ─── Catch the Hearts ─── */
        function startCatch(u, o) {
            const calmMode = o.style === 'calm', cv = h('<canvas class="gm-catch" tabindex="0" aria-label="Move the basket with your finger, the mouse or the arrow keys"></canvas>'), x = cv.getContext('2d');
            const top = h(`<div class="gm-stats"><span><b>0</b> caught</span><span class="gm-power"></span></div>`);
            const P = new Path2D(HEART), rows = [C.rose, C.roseDeep, '#DB8E97'];
            let W, H, items, score, t, spawnAt, gift, bx, want, on, shield, slow, wide, shake, key = 0, bounce;
            u.body.append(top, cv);
            const size = () => { const r = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * r; cv.height = H * r; x.setTransform(r, 0, 0, r, 0, 0); };
            const bw = () => (wide > 0 ? 112 : 74);
            function begin() { u.hideOver(); size(); items = []; score = 0; t = 0; spawnAt = 0; gift = 8; bx = want = W / 2; on = true; shield = 0; slow = 0; wide = 0; shake = 0; bounce = 0; paint(); }
            const paint = () => {
                top.children[0].firstChild.textContent = score;
                const list = [];
                if (shield) list.push('Shield on');
                if (slow > 0) list.push('Slow time');
                if (wide > 0) list.push('Big basket');
                top.children[1].textContent = calmMode ? clock(Math.max(0, 60 - t)) : list.join(', ');
            };
            const aim = e => { want = e.clientX - cv.getBoundingClientRect().left; };
            cv.addEventListener('pointerdown', e => { e.preventDefault(); try { cv.setPointerCapture(e.pointerId); } catch (_) {} aim(e); });
            cv.addEventListener('pointermove', aim);
            u.on(document, 'keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { key = e.key === 'ArrowLeft' ? -1 : 1; e.preventDefault(); } });
            u.on(document, 'keyup', e => { if (/^Arrow(Left|Right)$/.test(e.key)) key = 0; });
            u.on(window, 'resize', () => size());
            function add(kind) { items.push({ kind, x: 24 + Math.random() * (W - 48), y: -24, r: (Math.random() - .5) * .5, vr: (Math.random() - .5) * 1.6, c: pick(rows), s: kind === 'heart' ? .9 + Math.random() * .45 : 1.15 }); }
            function step(dt) {
                if (!on || document.hidden) return draw(0);
                t += dt;
                ['slow', 'wide'].forEach(k => { if (k === 'slow' && slow > 0) slow -= dt; if (k === 'wide' && wide > 0) wide -= dt; });
                spawnAt -= dt * 1000;
                if (spawnAt <= 0) { add(!calmMode && Math.random() < Math.min(.45, .15 + t * .006) ? 'bomb' : 'heart'); spawnAt = calmMode ? 620 : Math.max(380, 1150 - t * 26); }
                gift -= dt;
                if (gift <= 0) { add(pick(calmMode ? ['wide'] : ['wide', 'slow', 'shield'])); gift = 11 + Math.random() * 5; }
                if (key) want = Math.max(0, Math.min(W, want + key * 520 * dt));
                bx += (want - bx) * Math.min(1, dt * 22);
                bx = Math.max(bw() / 2, Math.min(W - bw() / 2, bx));
                const v = (calmMode ? 190 : Math.min(460, 110 + t * 12)) * (slow > 0 ? .5 : 1), rim = H - 58;
                items = items.filter(it => {
                    const y0 = it.y;
                    it.y += v * dt;
                    it.r += it.vr * dt;
                    if (y0 < rim + 6 && it.y >= rim - 6 && Math.abs(it.x - bx) < bw() / 2 + 6) { caught(it); return false; }
                    return it.y < H + 30;
                });
                shake = Math.max(0, shake - dt * 3);
                bounce = Math.max(0, bounce - dt * 5);
                if (calmMode && t >= 60) end();
                if (on) paint();
                draw();
            }
            function caught(it) {
                if (it.kind === 'heart') { score++; bounce = 1; sound.note(score % 8, .18); d.haptic(8); return; }
                if (it.kind === 'bomb') {
                    if (shield) { shield = 0; shake = .5; sound.bad(); return; }
                    shake = 1;
                    u.fx.spray(...at(it), 26, 260, [C.brown, C.gold, C.rose]);
                    end();
                    return;
                }
                if (it.kind === 'shield') shield = 1;
                if (it.kind === 'slow') slow = 6;
                if (it.kind === 'wide') wide = 8;
                sound.good(4);
                bounce = 1;
            }
            const at = it => { const [cx, cy] = u.fx.at(cv); return [cx - W / 2 + it.x, cy - H / 2 + it.y]; };
            function draw() {
                x.save();
                x.clearRect(0, 0, W, H);
                if (shake && !calm()) x.translate((Math.random() - .5) * 12 * shake, (Math.random() - .5) * 8 * shake);
                items.forEach(it => {
                    x.save();
                    x.translate(it.x, it.y);
                    x.rotate(it.r);
                    if (it.kind === 'heart') { x.scale(it.s * 1.5, it.s * 1.5); x.fillStyle = it.c; x.fill(P); x.fillStyle = 'rgba(255,255,255,.45)'; x.beginPath(); x.ellipse(-4.6, -4.6, 2.3, 1.5, -.7, 0, 7); x.fill(); }
                    else if (it.kind === 'bomb') {
                        x.fillStyle = C.brown; x.beginPath(); x.arc(0, 2, 14, 0, 7); x.fill();
                        x.fillRect(-4, -16, 8, 7);
                        x.strokeStyle = C.gold; x.lineWidth = 2.5; x.beginPath(); x.moveTo(0, -16); x.quadraticCurveTo(4, -25, 11, -22); x.stroke();
                        x.fillStyle = C.goldLt; x.beginPath(); x.arc(12, -22, 3 + 1.5 * Math.sin(t * 22), 0, 7); x.fill();
                        x.fillStyle = 'rgba(255,255,255,.35)'; x.beginPath(); x.arc(-5, -3, 3.4, 0, 7); x.fill();
                    } else {
                        x.rotate(-it.r);
                        x.fillStyle = C.goldLt; x.strokeStyle = C.gold; x.lineWidth = 2.5; x.beginPath(); x.arc(0, 0, 17, 0, 7); x.fill(); x.stroke();
                        x.strokeStyle = C.brown; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath();
                        if (it.kind === 'slow') { x.arc(0, 0, 8, 0, 7); x.moveTo(0, -4.5); x.lineTo(0, 0); x.lineTo(3.5, 2); }
                        else if (it.kind === 'wide') { x.moveTo(-8, 0); x.lineTo(8, 0); x.moveTo(-5, -3.5); x.lineTo(-8.5, 0); x.lineTo(-5, 3.5); x.moveTo(5, -3.5); x.lineTo(8.5, 0); x.lineTo(5, 3.5); }
                        else { x.moveTo(0, -8.5); x.lineTo(7, -5.5); x.quadraticCurveTo(7, 5, 0, 9); x.quadraticCurveTo(-7, 5, -7, -5.5); x.closePath(); }
                        x.stroke();
                    }
                    x.restore();
                });
                /* basket */
                const w = bw(), y = H - 58 + bounce * 5;
                x.translate(bx, y);
                if (shield) { x.strokeStyle = C.sky; x.lineWidth = 3; x.setLineDash([6, 6]); x.lineDashOffset = -t * 20; x.beginPath(); x.ellipse(0, 18, w / 2 + 14, 36, 0, 0, 7); x.stroke(); x.setLineDash([]); }
                x.fillStyle = C.gold; x.beginPath(); x.moveTo(-w / 2 + 4, 4); x.lineTo(w / 2 - 4, 4); x.lineTo(w / 2 - 13, 38); x.quadraticCurveTo(w / 2 - 15, 44, w / 2 - 22, 44); x.lineTo(-w / 2 + 22, 44); x.quadraticCurveTo(-w / 2 + 15, 44, -w / 2 + 13, 38); x.closePath(); x.fill();
                x.strokeStyle = 'rgba(107,83,68,.45)'; x.lineWidth = 1.6; x.beginPath();
                for (let k = 1; k < 4; k++) { x.moveTo(-w / 2 + 5 + k * 2.4, 4 + k * 10); x.lineTo(w / 2 - 5 - k * 2.4, 4 + k * 10); }
                for (let k = -2; k <= 2; k++) { x.moveTo(k * w / 6, 5); x.lineTo(k * w / 7.6, 43); }
                x.stroke();
                x.fillStyle = C.brownLt; x.beginPath(); x.roundRect(-w / 2, -5, w, 11, 5.5); x.fill();
                x.restore();
            }
            async function end() {
                on = false;
                paint();
                if (calmMode) { u.over({ who: 'solo', title: `You caught ${score}`, sub: 'A full minute of hearts.', again: begin }); return; }
                sound.bad();
                d.haptic([20, 30, 20]);
                const best = (await topScores('catchhearts', 'moves'))[0];
                await saveScore('catchhearts', o.who, score);
                const list = await topScores('catchhearts', 'moves');
                if (!u.alive || !u.playing) return;
                const top1 = score && (!best || score > best.moves);
                u.over({ who: top1 ? Number(o.who) : 'solo', title: top1 ? 'A new best!' : `You caught ${score}`, sub: top1 ? `${plural(score, 'heart')} in the basket.` : 'That was a bomb.', again: begin, quiet: !top1, extra: catchScores(list) });
            }
            begin();
            u.loop(step);
        }
        const catchScores = rows => scoreList(rows, 'Best baskets', r => plural(r.moves, 'heart'));

        /* ─── Simon Says ─── */
        const PADS = [C.rose, C.gold, C.sage, C.sky];
        function startSimon(u, o) {
            const n = Number(o.size), total = n * n, status = h('<p class="gm-status" role="status"></p>'), dots = h('<div class="gm-steps"></div>');
            const board = h(`<div class="gm-simon n${n}" style="--n:${n}">${n === 2 ? '<span class="gm-hub"><b>0</b><small>level</small></span>' : ''}</div>`), info = h('<div class="gm-stats"><span>Level <b>0</b></span></div>');
            const pads = Array.from({ length: total }, (_, i) => {
                const col = n === 2 ? PADS[i] : `color-mix(in oklab, ${PADS[Math.floor(i / n) % 4]} ${100 - (i % n) * (56 / n)}%, ${i % 2 ? C.cream : C.goldLt})`;
                const b = h(`<button type="button" aria-label="Pad ${i + 1}" style="--c:${col}"></button>`);
                b.addEventListener('pointerdown', e => { e.preventDefault(); tap(i); });
                b.addEventListener('click', e => { if (e.detail === 0) tap(i); });
                return b;
            });
            board.prepend(...pads);
            u.body.append(...(n === 2 ? [] : [info]), status, board, dots);
            const lvl = (n === 2 ? board : info).querySelector('b');
            let seq, step, mine, on;
            const freq = i => 261.63 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26][Math.floor(i * (n === 2 ? 1 : 12 / total)) + (n === 2 ? [0, 1, 1, 2][i] : 0)] / 12);
            const light = (i, ms) => { pads[i].classList.add('lit'); sound.pitch(freq(i), ms / 1000 + .12); u.wait(ms, () => pads[i].classList.remove('lit')); };
            const paint = () => { lvl.textContent = seq.length; dots.innerHTML = seq.length <= 16 ? seq.map((_, i) => `<i class="${mine && i < step ? 'on' : ''}"></i>`).join('') : ''; };
            function begin() { u.hideOver(); seq = []; on = true; more(); }
            function more() {
                seq.push(Math.floor(Math.random() * total));
                step = 0;
                mine = false;
                board.classList.remove('ready');
                status.textContent = 'Watch and listen';
                paint();
                const base = { 2: [620, 320, 12], 4: [560, 260, 16], 6: [500, 200, 20] }[n], ms = Math.max(base[1], base[0] - seq.length * base[2]);
                seq.forEach((p, k) => u.wait(550 + k * (ms + 180), () => { if (on) light(p, ms); }));
                u.wait(550 + seq.length * (ms + 180), () => { if (!on) return; mine = true; board.classList.add('ready'); status.textContent = 'Your turn'; });
            }
            function tap(i) {
                if (!on || !mine) return;
                if (seq[step] !== i) { end(i); return; }
                light(i, 190);
                d.haptic(8);
                step++;
                paint();
                if (step === seq.length) { mine = false; board.classList.remove('ready'); status.textContent = pick(['Lovely', 'Yes!', 'Keep going', 'Perfect']); u.wait(780, more); }
            }
            async function end(i) {
                on = false;
                board.classList.remove('ready');
                pads[i].classList.add('wrong');
                sound.bad();
                d.haptic([20, 30, 20]);
                const right = pads[seq[step]], level = seq.length - 1, key = `simon-${n}x${n}`;
                status.textContent = 'It was this one';
                [0, 1, 2].forEach(k => u.wait(300 + k * 320, () => { right.classList.add('lit'); u.wait(190, () => right.classList.remove('lit')); }));
                const best = (await topScores(key, 'moves'))[0];
                await saveScore(key, o.who, level);
                const rows = await topScores(key, 'moves');
                if (!u.alive || !u.playing) return;
                u.wait(1300, () => {
                    pads[i].classList.remove('wrong');
                    const top1 = level && (!best || level > best.moves);
                    u.over({ who: top1 ? Number(o.who) : 'solo', title: top1 ? 'A new best!' : `You reached level ${level}`, sub: top1 ? `Level ${level} on ${n} by ${n}.` : 'One more go?', again: begin, quiet: !top1, extra: simonScores(rows, n) });
                });
            }
            begin();
        }
        const simonScores = (rows, n) => scoreList(rows, `Best levels, ${n} by ${n}`, r => `Level ${r.moves}`);

        /* ─── Heart Reflex ─── five taps, your average counts */
        function startReflex(u, o) {
            const status = h('<p class="gm-status" role="status"></p>'), btn = h(`<button type="button" class="gm-reflex"><svg viewBox="-13 -12 26 25" aria-hidden="true"><path d="${HEART}"/></svg><span></span></button>`), list = h('<div class="gm-tries"></div>'), label = btn.lastElementChild;
            let tries, state, t0, timer;
            u.body.append(status, btn, list);
            const paint = () => { list.innerHTML = Array.from({ length: 5 }, (_, i) => `<span class="${tries[i] ? 'on' : ''}">${tries[i] || i + 1}${tries[i] ? '<small>ms</small>' : ''}</span>`).join(''); };
            const set = (s, text, say) => { state = s; btn.dataset.s = s; label.textContent = text; if (say) status.textContent = say; };
            function begin() { u.hideOver(); tries = []; paint(); set('idle', 'Tap to begin', 'Five taps. Your average is the score.'); }
            function arm() {
                set('wait', 'Wait for it', `Tap the moment the heart turns red.`);
                timer = u.wait(1300 + Math.random() * 2900, () => requestAnimationFrame(() => { set('go', 'Now!'); t0 = performance.now(); sound.tick(true); }));
            }
            btn.addEventListener('pointerdown', e => { e.preventDefault(); hit(e.timeStamp); });
            btn.addEventListener('click', e => { if (e.detail === 0) hit(e.timeStamp); });
            function hit(ts) {
                if (state === 'idle' || state === 'shown') { arm(); return; }
                if (state === 'wait') { clearTimeout(timer); sound.bad(); set('shown', 'Too soon', 'A little early. Tap to try that one again.'); return; }
                if (state !== 'go') return;
                const ms = Math.max(1, Math.round((ts > t0 && ts - t0 < 10000 ? ts : performance.now()) - t0));
                tries.push(ms);
                paint();
                sound.good(ms < 260 ? 5 : 2);
                d.haptic(12);
                if (tries.length < 5) set('shown', `${ms} ms`, ms < 230 ? 'So quick! Tap for the next one.' : 'Tap for the next one.');
                else { set('done', `${ms} ms`, ' '); u.wait(500, end); }
            }
            async function end() {
                const avg = Math.round(tries.reduce((a, b) => a + b, 0) / 5), best = (await topScores('heartreflex', 'moves', true))[0];
                await saveScore('heartreflex', o.who, avg, 0, avg);
                const rows = await topScores('heartreflex', 'moves', true);
                if (!u.alive || !u.playing) return;
                const top1 = !best || avg < best.moves;
                u.over({ who: top1 ? Number(o.who) : 'solo', title: top1 ? 'A new best!' : `${avg} ms on average`, sub: `${top1 ? `${avg} ms on average. ` : ''}Your quickest was ${Math.min(...tries)} ms.`, again: begin, quiet: !top1, extra: reflexScores(rows) });
            }
            begin();
        }
        const reflexScores = rows => scoreList(rows, 'Quickest averages', r => `${r.moves} ms`);

        /* ─── Truth or Dare jar ─── */
        const TRUTHS = [
            'What’s a small thing I do that always makes you smile?', 'What’s a memory of us you replay in your head?', 'What’s something you were nervous to tell me at first?',
            'What’s one thing you’d love for us to do more of?', 'What’s a habit of mine you secretly love?', 'What’s the moment you knew you liked me?', 'What’s something you want us to try together someday?', 'What’s a silly fear you’ve never told me?',
            'What did you think of me the very first time we spoke?', 'Which photo of us is your favorite, and why that one?', 'What’s the best day we’ve had so far?', 'What’s a song that is secretly about us?', 'When did you last miss me the most?',
            'What’s the sweetest thing I’ve ever said to you?', 'What’s one thing you’d like me to ask you about more often?', 'If we had a free week and no plans, where would you take me?', 'What’s something I taught you without knowing it?',
            'Which of my outfits do you like the most?', 'What’s the funniest thing that ever happened to us?', 'What’s a little lie you told me that you can confess now?', 'What are you most proud of about us?',
            'What would our home smell like on a Sunday morning?', 'What’s one worry I could help you carry?', 'What did you tell your best friend about me first?', 'What’s a dream you’ve never said out loud?', 'What do I do when I’m upset that you notice before I do?'
        ];
        const DARES = [
            ['Send your partner a voice note telling them why you love them.'], ['Give your partner a genuine compliment right now.'], ['Recreate the pose from your first photo together.'], ['Write a two-line poem about your partner, right now.'],
            ['Text your partner a memory that always makes you laugh.'], ['Do your best impression of your partner for 10 seconds.'], ['Show Boobs 😂😙'], ['Tell I love you 20 times to your partner.'],
            ['Sing one line of a love song, seriously.'], ['Describe your partner in exactly three words.'], ['Show the last photo you took, no skipping.'], ['Talk like a movie villain until your next turn.'], ['Speak only in questions for the next two minutes.'],
            ['Draw your partner in 20 seconds on the Doodles Wall.'], ['Give your partner a new nickname and use it for the rest of the day.'], ['Plan our next date in one sentence.'], ['Do your happiest dance for 15 seconds.'], ['Read the last message you sent me in a dramatic voice.'],
            ['Hold my hand until your next turn.', 'near'], ['Give your partner a slow forehead kiss.', 'near'], ['Look into each other’s eyes for 30 seconds without laughing.', 'near'], ['Hug for as long as one whole song.', 'near'], ['Slow dance with no music for one minute.', 'near'], ['Feed your partner a bite of something.', 'near'],
            ['Blow a kiss at the camera and make it look like a film scene.', 'far'], ['Show me what you can see from your window.', 'far'], ['Give me a 30-second tour of your room.', 'far'], ['Put on something of mine, or the nearest thing to it.', 'far'], ['Fall asleep on call tonight.', 'far'], ['Set my photo as your wallpaper until tomorrow.', 'far']
        ];
        function startJar(u, o) {
            const decks = { truth: [], dare: [] }, pool = { truth: TRUTHS, dare: DARES.filter(x => !x[1] || x[1] === o.where).map(x => x[0]) };
            const el = h(`<div class="gm-jar"><p class="gm-status" role="status"></p><button type="button" class="gm-jar-btn" aria-label="Pull a note from the jar">${art('jar')}</button><div class="gm-note-card" hidden><b></b><p></p></div><div class="gm-row"><button type="button" class="fav-filter-btn" data-k="truth">Truth</button><button type="button" class="add-btn" data-k="any">Surprise me</button><button type="button" class="fav-filter-btn" data-k="dare">Dare</button></div></div>`);
            const q = s => el.querySelector(s), card = q('.gm-note-card');
            let turn = me(), first = true;
            const say = () => { q('.gm-status').textContent = `${letter(turn)}’s turn. Truth or dare?`; };
            function pull(kind) {
                if (kind === 'any') kind = Math.random() < .5 ? 'truth' : 'dare';
                if (!decks[kind].length) decks[kind] = shuffle(pool[kind]);
                const text = decks[kind].pop();
                if (!first) turn = other(turn);
                first = false;
                sound.flip();
                d.haptic(12);
                move(q('.gm-jar-btn'), [0, -9, 8, -6, 5, 0].map(r => ({ transform: `rotate(${r}deg)` })), { duration: 460 });
                u.wait(calm() ? 0 : 340, () => {
                    card.hidden = false;
                    card.className = `gm-note-card ${kind}`;
                    q('.gm-note-card b').textContent = `${kind === 'truth' ? 'Truth' : 'Dare'} for ${letter(turn)}`;
                    q('.gm-note-card p').textContent = text;
                    sound.good(kind === 'truth' ? 1 : 3);
                    move(card, [{ opacity: 0, transform: 'translateY(-120px) rotate(-14deg) scale(.3)' }, { opacity: 1, transform: 'translateY(8px) rotate(2deg) scale(1.03)', offset: .7 }, { opacity: 1, transform: 'rotate(-.8deg)' }], { duration: 620 });
                    q('.gm-status').textContent = `${letter(other(turn))} goes next.`;
                });
            }
            el.addEventListener('click', e => { const b = e.target.closest('[data-k], .gm-jar-btn'); if (b) pull(b.dataset.k || 'any'); });
            u.body.append(el);
            say();
        }

        /* ═══ The list of games ═══ */
        const add = (id, def) => { GAMES[id] = { id, ...def }; };
        const ALL3 = ['online', 'same', 'bot'];
        add('chooseTicTacToe', {
            key: 'ttt', art: 'ttt', tint: 'rose', title: 'Tic Tac Toe', modes: ALL3, how: 'Get three in a row. J plays hearts, M plays stars.',
            options: [{ key: 'style', label: 'Which rules?', def: 'classic', choices: [{ v: 'classic', label: 'Classic', sub: 'the one you know' }, { v: 'fade', label: 'Disappearing', sub: 'only your last three stay, so no draws' }] }, LEVEL],
            peek: peekTurn(TTT), scores: turnScores(TTT), start: (u, o) => turnGame(u, TTT, o)
        });
        add('chooseConnect4', {
            key: 'c4', art: 'c4', tint: 'sky', title: 'Connect 4', modes: ALL3, how: 'Drop your discs and line up four, in any direction. Slide along the top to aim, let go to drop.',
            options: [LEVEL], peek: peekTurn(C4), scores: turnScores(C4), start: (u, o) => turnGame(u, C4, o)
        });
        add('chooseDotsBoxes', {
            key: 'dots', art: 'dots', tint: 'gold', title: 'Dots and Boxes', modes: ALL3, how: 'Take turns drawing a line. Close a box and it’s yours, and you go again.',
            options: [{ key: 'size', label: 'How big?', def: '4', choices: [{ v: '3', label: 'Quick', sub: '9 boxes' }, { v: '4', label: 'Classic', sub: '16 boxes' }, { v: '5', label: 'Long', sub: '25 boxes' }] }, LEVEL],
            peek: peekTurn(DOTS), scores: turnScores(DOTS), start: (u, o) => turnGame(u, DOTS, o)
        });
        add('chooseWordle', {
            key: 'wordle', art: 'wordle', tint: 'sage', title: 'Our Wordle', modes: ALL3,
            how: 'One of you writes a five-letter word, the other has six guesses. Green is the right letter in the right place, gold is the right letter somewhere else.',
            async peek(o) {
                if (o.mode !== 'online') return null;
                const w = wFrom(await wRow());
                if (!w || !w.active || wOver(w)) return null;
                return other(w.setter) === me() ? { go: 'Guess the word', note: `${letter(w.setter)} left you a word.` } : { go: 'See how it’s going', note: `${letter(other(w.setter))} has your word.` };
            },
            async scores(o) { if (o.mode !== 'online') return ''; const w = wFrom(await wRow()); return w && w.wins[1] + w.wins[2] ? tallyHtml(w.wins, 'Words solved') : ''; },
            start: startWordle
        });
        add('chooseMemoryMatch', {
            key: 'memory', art: 'memory', tint: 'rose', title: 'Memory Match', how: 'Turn over two cards at a time and find the pairs. The pictures are your own photos.',
            options: () => [{ key: 'players', label: 'How many of you?', def: '1', choices: [{ v: '1', label: 'Just one', sub: 'against the clock' }, { v: '2', label: 'Both of you', sub: 'on this device, taking turns' }] }, { ...WHO(), when: o => o.players === '1' },
                { key: 'size', label: 'How many cards?', def: '4', choices: [{ v: '2', label: '4' }, { v: '4', label: '16' }, { v: '6', label: '36' }, ...(window.innerWidth > 900 ? [{ v: '8', label: '64' }] : [])] }],
            scores: async o => o.players === '1' ? memScores(await topScores(`memory-${o.size}x${o.size}`, 'seconds', true), o.size) : '', start: startMemory
        });
        add('chooseOddColor', {
            key: 'odd', art: 'odd', tint: 'sage', title: 'Odd One Out', how: 'One tile is a slightly different color. Find it, and the next round gets harder.',
            options: () => [{ key: 'style', label: 'How do you want to play?', def: 'race', choices: [{ v: 'race', label: 'Beat the clock', sub: 'one miss ends it, best runs saved' }, { v: 'calm', label: 'Take it easy', sub: 'no clock and three lives' }] }, { ...WHO(), when: o => o.style === 'race' }],
            scores: async o => o.style === 'race' ? oddScores(await topScores('oddcolor', 'moves')) : '', start: startOdd
        });
        add('chooseCatchHearts', {
            key: 'hearts', art: 'hearts', tint: 'gold', title: 'Catch the Hearts', how: 'Slide the basket under the hearts and keep away from the bombs. Gold coins help: a shield, slow time or a bigger basket.',
            options: () => [{ key: 'style', label: 'How do you want to play?', def: 'race', choices: [{ v: 'race', label: 'Classic', sub: 'it speeds up, a bomb ends it' }, { v: 'calm', label: 'Take it easy', sub: 'one minute, no bombs' }] }, { ...WHO(), when: o => o.style === 'race' }],
            scores: async o => o.style === 'race' ? catchScores(await topScores('catchhearts', 'moves')) : '', start: startCatch
        });
        add('chooseSimon', {
            key: 'simon', art: 'simon', tint: 'sky', title: 'Simon Says', how: 'Watch the pads light up, then tap them back in the same order. One more is added each time.',
            options: () => [{ key: 'size', label: 'How many pads?', def: '2', choices: [{ v: '2', label: '4', sub: 'gentle' }, { v: '4', label: '16', sub: 'tricky' }, { v: '6', label: '36', sub: 'very tricky' }] }, WHO()],
            scores: async o => simonScores(await topScores(`simon-${o.size}x${o.size}`, 'moves'), o.size), start: startSimon
        });
        add('chooseReaction', {
            key: 'reflex', art: 'reflex', tint: 'rose', title: 'Heart Reflex', how: 'Wait for the heart to turn red, then tap as fast as you can. Five tries, and your average counts.',
            options: () => [WHO()], scores: async () => reflexScores(await topScores('heartreflex', 'moves', true)), start: startReflex
        });
        add('chooseTruthDare', {
            key: 'jar', art: 'jar', tint: 'gold', title: 'Truth or Dare', how: 'Pull a note from the jar and take turns. No repeats until it’s empty.',
            options: [{ key: 'where', label: 'Where are you two?', def: 'near', choices: [{ v: 'near', label: 'Together', sub: 'in the same room' }, { v: 'far', label: 'On a call', sub: 'far apart for now' }] }], start: startJar
        });

        /* ═══ The games room ═══ */
        const LINKS = { choosePictionary: 'pictionary.html', chooseArchery: 'archery.html?v=3' };
        const FOR = { online: 'online', same: 'same', solo: 'bot' };
        let filter = 'all';
        function paintFilter() {
            chooser.querySelectorAll('[data-f]').forEach(b => { const on = b.dataset.f === filter; b.setAttribute('aria-checked', String(on)); });
            chooser.querySelectorAll('.gm-tile-btn').forEach(b => { b.hidden = filter !== 'all' && !b.dataset.for.split(' ').includes(filter); });
            chooser.querySelectorAll('.gm-group').forEach(g => { g.hidden = ![...g.querySelectorAll('.gm-tile-btn')].some(b => !b.hidden); });
        }
        chooser.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => { filter = b.dataset.f; sound.tap(); paintFilter(); }));
        chooser.querySelectorAll('.gm-tile-btn').forEach(b => {
            b.querySelector('.gm-pic-slot').innerHTML = art(b.dataset.art);
            b.addEventListener('click', () => {
                if (LINKS[b.id]) { window.location.href = LINKS[b.id]; return; }
                openGame(b.id, FOR[filter] ? { mode: FOR[filter], players: filter === 'same' ? '2' : undefined } : null);
            });
        });
        /* "Your move" on the games you two have going */
        async function paintBadges() {
            const set = (id, text, mine) => { const b = document.querySelector(`#${id} .gm-badge`); if (b) { b.textContent = text; b.hidden = !text; b.classList.toggle('mine', !!mine); } };
            if (!S || !d.getIdentity()) return;
            const jobs = [['chooseTicTacToe', TTT], ['chooseConnect4', C4], ['chooseDotsBoxes', DOTS]].map(async ([id, g]) => {
                const { data } = await S.from(g.table).select('*').eq('id', 1).maybeSingle(), st = data && g.fromRow(data);
                const live = st && !st.winner && g.started(st), mine = live && st.turn === me();
                set(id, live ? (mine ? 'Your move' : `${letter(st.turn)}’s move`) : '', mine);
            });
            jobs.push(wRow().then(r => { const w = wFrom(r), live = w && w.active && !wOver(w), mine = live && other(w.setter) === me(); set('chooseWordle', live ? (mine ? 'A word for you' : `${letter(other(w.setter))} is guessing`) : '', mine); }));
            (await Promise.allSettled(jobs)).forEach(r => { if (r.status === 'rejected') console.error(r.reason); });
        }
        function paintHere() {
            const el = document.getElementById('gamesHere');
            if (!el || !d.getIdentity()) return;
            const on = d.partner().online;
            el.classList.toggle('on', on);
            el.lastElementChild.textContent = on ? `${them()} is here. Pick something to play live.` : `${them()} isn’t here right now, but your turns are saved.`;
        }

        function leave() {
            if (!ui) return;
            ui.destroy();
            quiet(false);
            ui = null;
            openId = null;
            stage.replaceChildren();
            stage.hidden = true;
            d.setMyActivity('');
        }
        function showChooser() {
            leave();
            chooser.hidden = false;
            paintFilter();
            paintHere();
            turns();
            paintBadges();
        }
        function openGame(id, preset) {
            const def = GAMES[id];
            if (!def) return;
            leave();
            openId = id;
            chooser.hidden = true;
            stage.hidden = false;
            ui = makeUi(def);
            startScreen(ui, preset);
            toTop();
            d.setMyActivity(`playing ${def.title}`);
        }
        /* One step back: from a game to its start screen, from there to the
           list. False means there is nothing left to step back from. */
        function back() {
            if (!ui) return false;
            if (ui.playing) startScreen(ui); else showChooser();
            return true;
        }
        turnFns.add(() => { if (!ui && !wall.classList.contains('hidden')) paintBadges(); });
        new MutationObserver(() => { if (wall.classList.contains('hidden')) leave(); }).observe(wall, { attributes: true, attributeFilter: ['class'] });

        const api = {
            d, S, K, add, me, them, letter, face, plural, vsBar, namesFor, tallyHtml, LEVEL, ALL3, art, icon,
            showChooser, openGame, back, begin,
            get current() { return ui ? { id: openId, ui } : null; },
            updatePresence() { paintHere(); if (ui && ui.onPartner) ui.onPartner(); }
        };
        if (window.addOluLiveGames) window.addOluLiveGames(api);
        return api;
    };
})();
