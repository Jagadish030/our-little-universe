/* ─── What the period tracker can tell from the dates it has ───
   Only sums and words live here; saving stays in index-app.js.
   Days are whole-day numbers, the same ones the calendar uses. */
window.createOluPeriodView = function createOluPeriodView(d) {
    'use strict';
    const { pretty, icon } = d;
    const DAY = 864e5, short = (n) => new Date(n * DAY).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
    const days = (n) => `${n} day${n === 1 ? '' : 's'}`;
    const away = (n) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : n > 0 ? `in ${days(n)}` : `${days(-n)} ago`);

    function facts(plan, today) {
        const s = plan.starts, cycles = s.slice(1).map((d, i) => ({ start: s[i], end: d, len: d - s[i] }));
        // a very long gap is far more likely a month nobody wrote down
        const good = cycles.filter((c) => c.len >= 15 && c.len <= 50).slice(-6).map((c) => c.len), n = good.length;
        const f = { cycles, count: n, today, day: today - plan.last + 1, left: plan.next - today, len: plan.len, last: plan.last, next: plan.next, cycle: plan.cycle, moved: plan.moved };
        if (n) { f.avg = Math.round(good.reduce((a, b) => a + b, 0) / n); f.min = Math.min(...good); f.max = Math.max(...good); f.spread = f.max - f.min; }
        if (n >= 2 && !plan.moved) { f.from = Math.max(plan.next - 7, Math.min(plan.last + f.min, plan.next)); f.to = Math.min(plan.next + 7, Math.max(plan.last + f.max, plan.next)); if (f.from === f.to) { f.from--; f.to++; } }
        f.steady = n < 2 ? '' : f.spread <= 3 ? 'very regular' : f.spread <= 8 ? 'fairly regular' : 'different from month to month';
        f.phase = f.day <= plan.len ? 'period' : f.left < 0 ? 'late' : f.left <= 5 ? 'before' : f.day <= plan.len + 7 ? 'after' : 'middle';
        f.soon = [plan.next, plan.next + plan.cycle, plan.next + 2 * plan.cycle];
        return f;
    }

    const PHASE = {
        period: ['Her period', 'Warmth, water and rest usually help. Ask what she feels like today.'],
        after: ['The days after', 'Energy often comes back about now. A good week for plans together.'],
        middle: ['The middle of her cycle', 'Usually an easy stretch. Nothing special to look out for.'],
        before: ['The days before', 'Tired, hungry or low days are common now. Be a little softer, and keep something sweet ready.'],
        late: ['Waiting for it to start', 'A few days early or late is common, and stress, travel or being unwell can shift it.']
    };
    const phase = (f) => PHASE[f.phase][0];
    function tip(f) { return f.phase === 'late' && f.left <= -7 ? 'It is more than a week late. If she is worried, a test or a doctor can tell you more than a calendar can.' : PHASE[f.phase][1]; }

    /* one small mark for every day from the last start to the next */
    function strip(f) {
        const total = Math.max(f.cycle, f.next - f.last, f.day, f.to ? f.to - f.last : 0); let h = '';
        for (let i = 1; i <= total; i++) { const d = f.last + i - 1, c = ['pd-c']; if (i <= f.len) c.push('is-period'); else if (d === f.next) c.push('is-next'); else if (f.from && d >= f.from && d <= f.to) c.push('is-maybe'); if (d === f.today) c.push('is-today'); else if (d < f.today) c.push('is-past'); h += `<i class="${c.join(' ')}"></i>`; }
        const said = `Day ${f.day} since the last start. The next one is expected ${pretty(f.next)}, ${away(f.left)}.`;
        return `<div class="pd-strip" role="img" aria-label="${said}">${h}</div><div class="pd-ends"><span>Started ${short(f.last)}</span><span>${f.left < 0 ? 'Was expected' : 'Expected'} ${short(f.next)}</span></div>`;
    }

    function rows(f) {
        const r = [];
        r.push(['Next one', `<b>${pretty(f.next)}</b> <span>${away(f.left)}${f.moved ? ', moved by you' : ''}</span>`]);
        if (f.from) r.push(['Most likely', `<b>${short(f.from)} to ${short(f.to)}</b> <span>from her last ${days(f.count).replace('day', 'cycle')}</span>`]);
        r.push(['Her cycles', f.count >= 2 ? `<b>${days(f.avg)} on average</b> <span>${f.steady}${f.min !== f.max ? `, ${f.min} to ${f.max}` : ''}</span>` : `<b>${days(f.cycle)}</b> <span>add a past date or two and this gets better</span>`]);
        return `<dl class="pd-facts">${r.map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join('')}</dl>`;
    }
    const upcoming = (f) => `<h4 class="pd-h">Coming up</h4><ol class="pd-next">${f.soon.map((d) => `<li><b>${pretty(d)}</b><span>${away(d - f.today)}</span></li>`).join('')}</ol>`;
    /* every start on record, the newest first, with how long that cycle was */
    function past(f, starts, dis) {
        const top = Math.max(35, ...f.cycles.map((c) => Math.min(60, c.len))), l = starts.slice().reverse().map((s, i) => { const c = f.cycles.find((x) => x.start === s); return `<li><span class="pd-when">${short(s)}</span>${c ? `<span class="pd-bar"><i style="width:${Math.round(Math.min(60, c.len) / top * 100)}%"></i></span><span class="pd-len">${days(c.len)}</span>` : '<span class="pd-bar is-now"><i></i></span><span class="pd-len">now</span>'}${starts.length > 1 ? `<button type="button" class="pd-x" data-pa="drop" data-d="${s}"${dis} aria-label="Remove the start on ${short(s)}">${icon('close')}</button>` : ''}</li>`; });
        return `<h4 class="pd-h">When it started</h4><ul class="pd-past">${l.slice(0, 6).join('')}</ul>${l.length > 6 ? `<details class="pd-more"><summary>${l.length - 6} earlier</summary><ul class="pd-past">${l.slice(6).join('')}</ul></details>` : ''}<button type="button" class="quiet-btn pd-add" data-pa="addpast"${dis}>${icon('plus')}<span>Add an earlier date</span></button>`;
    }
    return { facts, phase, tip, strip, rows, upcoming, past, days, away, short };
};
