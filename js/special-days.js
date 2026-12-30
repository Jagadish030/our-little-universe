/* ─── Special Days: what the website, the castle and the gallery share ───
   The days themselves are kept in the special_days table, so both of you
   can add and change them from the site. A day opens on its date and
   stays open; one that repeats also comes back every year. */
window.SpecialDays = (() => {
    'use strict';
    const TABLE = 'special_days';
    const pad = (n) => String(n).padStart(2, '0');
    const today = () => { const x = new Date(); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };
    const isOpen = (d, now = today()) => d.unlock_date <= now;
    /* 29 February is kept on the 28th in a year without one */
    function inYear(key, y) { const md = key.slice(5); return `${y}-${md === '02-29' && new Date(y, 1, 29).getMonth() !== 1 ? '02-28' : md}`; }
    /* the next time this day comes round, today included; null when it was only once */
    function next(d, now = today()) {
        if (d.unlock_date >= now) return d.unlock_date;
        if (!d.every_year) return null;
        const y = Number(now.slice(0, 4)), k = inYear(d.unlock_date, y);
        return k >= now ? k : inYear(d.unlock_date, y + 1);
    }
    const daysTo = (key, now = today()) => Math.round((Date.parse(key + 'T00:00:00Z') - Date.parse(now + 'T00:00:00Z')) / 864e5);
    /* what is coming first, then the days that were only once, newest first */
    function sort(list, now = today()) {
        return list.slice().sort((a, b) => {
            const x = next(a, now), y = next(b, now);
            return x && y ? x.localeCompare(y) : x ? -1 : y ? 1 : b.unlock_date.localeCompare(a.unlock_date);
        });
    }
    /* only a page of this website, never an address from elsewhere. A day made on the site has photos or a
       letter instead of a page of its own, and those are shown by our-day.html */
    const OURS = 'our-day.html', made = (d) => d.page === OURS || (!d.page && !!d.message);
    const page = (d) => (made(d) ? `${OURS}?d=${encodeURIComponent(d.id)}` : /^[a-z0-9-]+\.html$/i.test(d.page || '') ? d.page : '');
    return { TABLE, OURS, today, isOpen, next, daysTo, sort, page, made };
})();
