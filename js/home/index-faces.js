/* ─── Drawn faces ───
   One set for the whole site: the diary's moods and the fight screen. Each
   face is built from the same few eyes, brows and mouths, so they all look
   drawn by one hand. What is saved is still the emoji (key).
   ink(m)  a stamp in one ink, for a diary page
   soft(m) the shaded one, for choosing and for the fight screen */
window.OluFaces = (() => {
    'use strict';
    const both = (f) => f(8.5, 1) + f(15.5, -1), n = (v) => +v.toFixed(2);
    const E = {   // s: drawn as lines, f: filled in
        open: { f: both((x) => `M${n(x - .95)} 10.700a.95 1.250 0 1 0 1.900 0a.95 1.250 0 1 0-1.900 0z`) },
        wide: { w: both((x) => `M${n(x - 1.750)} 10.500a1.750 1.950 0 1 0 3.500 0a1.750 1.950 0 1 0-3.500 0z`), s: both((x) => `M${n(x - 1.700)} 10.500a1.700 1.900 0 1 0 3.400 0a1.700 1.900 0 1 0-3.400 0z`), f: both((x) => `M${n(x - .75)} 10.700a.75.85 0 1 0 1.500 0a.75.85 0 1 0-1.500 0z`) },
        glad: { s: both((x) => `M${n(x - 1.600)} 11.200c.5-1.300 1.100-1.700 1.600-1.700s1.100.4 1.600 1.700`) },
        shut: { s: both((x) => `M${n(x - 1.600)} 10.400c.5 1 1.100 1.300 1.600 1.300s1.100-.3 1.600-1.300`) },
        lid: { s: both((x) => `M${n(x - 1.750)} 10.200h3.500`), f: both((x) => `M${n(x - 1)} 10.300h2c0 1.200-.4 1.900-1 1.900s-1-.7-1-1.900z`) },
        side: { s: both((x) => `M${n(x - 1.750)} 10.100h3.500`), f: both((x) => `M${n(x - .1)} 10.200h1.700c0 1.100-.3 1.700-.85 1.700s-.85-.6-.85-1.700z`) },
        up: { w: both((x) => `M${n(x - 1.600)} 10.700a1.600 1.700 0 1 0 3.200 0a1.600 1.700 0 1 0-3.200 0z`), s: both((x) => `M${n(x - 1.600)} 10.700a1.600 1.700 0 1 0 3.200 0a1.600 1.700 0 1 0-3.200 0z`), f: both((x) => `M${n(x - .7)} 9.700a.7.75 0 1 0 1.400 0a.7.75 0 1 0-1.400 0z`) },
        down: { s: both((x) => `M${n(x - 1.650)} 10.800c1-.6 2.300-.6 3.300 0`), f: both((x) => `M${n(x - .85)} 10.800h1.700c0 1-.35 1.500-.85 1.500s-.85-.5-.85-1.500z`) },
        tight: { s: 'M7.200 9.500l2.500 1.250-2.500 1.250M16.800 9.500l-2.500 1.250 2.500 1.250' },
        glare: { f: both((x, d) => `M${n(x - .95)} ${d > 0 ? 9.900 : 10.700}L${n(x + .95)} ${d > 0 ? 10.700 : 9.900}c.15 1.300-.35 2-.95 2s-1.100-.7-.95-${d > 0 ? 2.800 : 2}z`) },
        heart: { f: both((x) => `M${x} 12.900c-1.900-1.250-2.450-2.150-2.450-3.050a1.300 1.300 0 0 1 2.450-.6a1.300 1.300 0 0 1 2.450.6c0 .9-.55 1.800-2.450 3.050z`) },
        far: { s: both((x) => `M${n(x - 1)} 10.800h2`) },
        lost: { s: 'M7.100 9.900c.9-.5 1.900-.5 2.800.1M14.300 10.900h2.500', f: 'M7.700 10.300h1.700c0 1-.3 1.600-.85 1.600s-.85-.6-.85-1.600z' },
        cool: { f: 'M5.300 9.200h13.400v.9c-.3 0-.4.2-.45.5-.2 1.500-1.200 2.400-2.700 2.400-1.600 0-2.500-1-2.700-2.500-.05-.4-.3-.5-.85-.5s-.8.1-.85.5c-.2 1.500-1.100 2.500-2.700 2.500-1.500 0-2.500-.9-2.700-2.400-.05-.3-.15-.5-.45-.5z' },
    };
    const B = { cross: 'M6.500 7.700l3 1.500M17.500 7.700l-3 1.500', hard: 'M6.200 7.200l3.600 2.100M17.800 7.200l-3.600 2.100', sad: 'M6.700 8.500c.9-.3 1.900-.8 2.600-1.500M17.300 8.500c-.9-.3-1.900-.8-2.600-1.500', high: 'M7 7.500c.8-.7 2-.8 2.900-.3M17 7.500c-.8-.7-2-.8-2.900-.3', one: 'M7.100 8.400h2.700M14.300 7.500c.8-.9 2-1 3-.4', flat: 'M7 8.300h2.900M14.100 8.300H17' };
    const M = {
        smile: { s: 'M8.300 14.500c1 1.600 2.300 2.300 3.700 2.300s2.700-.7 3.700-2.300' }, soft: { s: 'M9.400 14.900c.8.8 1.700 1.150 2.600 1.150s1.800-.35 2.600-1.150' }, grin: { f: 'M7.900 14h8.200c.2 0 .3.15.25.35-.5 2.200-2.200 3.500-4.350 3.500s-3.850-1.300-4.350-3.500c-.05-.2.05-.35.25-.35z', tongue: 'M9.800 17.050c.6-.75 1.300-1.050 2.200-1.050s1.600.3 2.200 1.050c-.65.5-1.400.8-2.200.8s-1.550-.3-2.200-.8z' },
        flat: { s: 'M9 15.500h6' }, slant: { s: 'M9.200 15.900c1.700-.8 3.600-1.100 5.500-.9' }, frown: { s: 'M8.800 16.500c.9-1.200 2-1.700 3.200-1.700s2.300.5 3.200 1.700' }, pout: { s: 'M10 16.200c.6-.7 1.300-1 2-1s1.400.3 2 1' }, wave: { s: 'M8.300 15.900c.7-.9 1.500-.9 2.200-.2s1.500.7 2.200 0 1.500-.8 2.200-.1.600.4.900.1' },
        teeth: { w: 'M8.400 14.800h7.200c.5 0 .8.300.8.8v.9c0 .5-.3.800-.8.800H8.400c-.5 0-.8-.3-.8-.8v-.9c0-.5.3-.8.800-.8z', s: 'M8.400 14.800h7.200c.5 0 .8.300.8.8v.9c0 .5-.3.800-.8.800H8.400c-.5 0-.8-.3-.8-.8v-.9c0-.5.3-.8.800-.8zM7.700 16.050h8.600M10 14.800v2.500M12 14.800v2.500M14 14.800v2.500' }, shout: { f: 'M12 13.700c2.300 0 3.800 1.500 4.100 3.500.05.35-.2.6-.55.5-1.100-.35-2.300-.5-3.550-.5s-2.450.15-3.550.5c-.35.1-.6-.15-.55-.5.3-2 1.800-3.500 4.100-3.500z' },
        oh: { f: 'M10.700 15.700a1.300 1.500 0 1 0 2.600 0a1.300 1.500 0 1 0-2.600 0z' }, small: { s: 'M11 15.700c.6-.4 1.400-.4 2 0' }, kiss: { s: 'M11.200 14.200c1.300 0 1.700.5 1.700.9s-.5.7-1.200.7c.7 0 1.300.3 1.300.8s-.5.9-1.800.9' }, yawn: { f: 'M10.400 15.700c0-1 .7-1.600 1.600-1.600s1.600.6 1.600 1.600-.7 1.800-1.600 1.800-1.600-.8-1.600-1.800z' },
    };
    const TEAR = 'M16.700 12.700c.95 1.250 1.350 2 1.350 2.650a1.350 1.350 0 0 1-2.700 0c0-.65.4-1.400 1.350-2.650z', TEARS = TEAR + 'M7.300 12.700c.95 1.250 1.350 2 1.350 2.650a1.350 1.350 0 0 1-2.700 0c0-.65.4-1.400 1.350-2.650z', SWEAT = 'M18 5.800c.85 1.150 1.200 1.800 1.200 2.400a1.200 1.200 0 0 1-2.400 0c0-.6.35-1.250 1.200-2.400z';
    /* key, name, colour, eyes, brows, mouth, then blush, water, or more lines */
    const L = [
        ['😊', 'Happy', '#d79a3a', 'open', '', 'smile', 'b'], ['🥰', 'Loved', '#d2697a', 'glad', '', 'smile', 'b', '', 'M4.700 4.900c-1.100-.75-1.450-1.250-1.450-1.800a.77.77 0 0 1 1.450-.35.77.77 0 0 1 1.450.35c0 .55-.35 1.050-1.450 1.800z'], ['😍', 'In love', '#c4505f', 'heart', '', 'grin', 'b'], ['😂', 'Laughing', '#d88b36', 'tight', '', 'grin', 'b'], ['🥳', 'Celebrating', '#d1743f', 'glad', '', 'grin', 'b', '', 'M9.300 3.100L12.600-1.100 14.900 3.200'],
        ['😌', 'Calm', '#7f9b6d', 'shut', '', 'soft', 'b'], ['🤗', 'Grateful', '#c79a52', 'glad', 'high', 'soft', 'b'], ['😎', 'Proud', '#5f8a8b', 'cool', '', 'soft'], ['😳', 'Shy', '#d58a78', 'side', 'high', 'soft', 'b'], ['😮', 'Surprised', '#5e93a6', 'wide', 'high', 'oh'],
        ['🤔', 'Thinking', '#a98757', 'up', 'one', 'slant'], ['😴', 'Sleepy', '#6b8d9b', 'shut', '', 'yawn', '', '', 'M16.800 3.500h2.500l-2.500 2.800h2.500M20.600.8h1.700l-1.700 1.900h1.700'], ['😩', 'Tired', '#a39070', 'down', 'sad', 'wave'], ['🤒', 'Unwell', '#94a167', 'down', 'sad', 'pout', 'b', 'sweat'], ['😑', 'Mehh', '#b7a480', 'far', '', 'flat'],
        ['🙁', 'Upset', '#cc9257', 'open', 'flat', 'pout'], ['😟', 'Worried', '#7d9db0', 'open', 'sad', 'wave', '', 'sweat'], ['😒', 'Jealous', '#7e9a5b', 'side', 'one', 'slant'], ['🙄', 'Ignored', '#a49684', 'up', 'flat', 'flat'], ['😕', 'Misunderstood', '#a7845f', 'lost', 'one', 'wave'],
        ['🥺', 'Hurt', '#7492ae', 'wide', 'sad', 'pout', 'b'], ['😞', 'Let down', '#7690a8', 'down', 'sad', 'frown'], ['🫥', 'Lonely', '#83a6b8', 'far', 'sad', 'small'], ['😢', 'Sad', '#5f83a6', 'open', 'sad', 'frown', '', 'tear'], ['😭', 'Crying', '#4c769d', 'shut', 'sad', 'shout', '', 'tears'],
        ['😤', 'Angry', '#cf6a48', 'glare', 'cross', 'frown'], ['🤬', 'Furious', '#bb4331', 'glare', 'hard', 'teeth', 'b'], ['💥', 'Exploding', '#9b2a28', 'tight', 'hard', 'shout', 'b', '', 'M4.600 4.900L2.900 3.200M12 2V.2M19.400 4.900l1.700-1.700M7.800 2.900L7.100 1.300M16.200 2.900l.7-1.600'],
    ];
    const list = L.map(([key, name, tone, e, b, m, blush, water, more]) => { const w = water === 'tear' ? TEAR : water === 'tears' ? TEARS : water === 'sweat' ? SWEAT : ''; return { key, name, tone, blush: !!blush, water: w, more: more || '', heart: key === '🥰', s: (E[e].s || '') + (B[b] || '') + (M[m].s || ''), w: (E[e].w || '') + (M[m].w || ''), f: (E[e].f || '') + (M[m].f || ''), tongue: M[m].tongue || '', shine: ['open', 'wide'].includes(e) }; });
    const get = (key) => list.find((m) => m.key === key) || null;
    const ink = (m, cls = '') => `<svg class="dy-face ${cls}" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="${m.s}${m.heart ? '' : m.more}${m.water}"/><path class="fc-fill" d="${m.f}${m.heart ? m.more : ''}"/></svg>`;
    const soft = (m, cls = '') => `<svg class="olu-face ${cls}" style="--tone:${m.tone}" viewBox="0 0 24 24" aria-hidden="true"><circle class="fc-skin" cx="12" cy="12" r="9.500"/><circle cx="12" cy="12" r="9.500" fill="url(#fcShade)"/>${m.w ? `<path class="fc-white" d="${m.w}"/>` : ''}${m.blush ? '<ellipse class="fc-blush" cx="6.500" cy="13.600" rx="1.700" ry="1.050"/><ellipse class="fc-blush" cx="17.500" cy="13.600" rx="1.700" ry="1.050"/>' : ''}<path class="fc-line" d="${m.s}${m.heart ? '' : m.more}"/><path class="fc-fill" d="${m.f}${m.heart ? m.more : ''}"/>${m.tongue ? `<path class="fc-tongue" d="${m.tongue}"/>` : ''}${m.shine ? '<path class="fc-shine" d="M8.150 10.200a.32.32 0 1 0 .64 0a.32.32 0 1 0-.64 0zM15.150 10.200a.32.32 0 1 0 .64 0a.32.32 0 1 0-.64 0z"/>' : ''}${m.water ? `<path class="fc-water" d="${m.water}"/>` : ''}</svg>`;
    /* the light and shade every face shares, kept once in the page */
    const shade = document.createElement('div'); shade.innerHTML = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><radialGradient id="fcShade" cx=".4" cy=".3" r=".78"><stop offset="0" stop-color="#fff" stop-opacity=".5"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset=".72" stop-color="#5a2a16" stop-opacity=".05"/><stop offset="1" stop-color="#5a2a16" stop-opacity=".34"/></radialGradient></defs></svg>';
    document.body.append(shade.firstChild);
    return { list, get, ink, soft };
})();
