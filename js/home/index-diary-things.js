/* ─── Small things kept in a diary ───
   Pressed flowers, stamps, tape, paper things and small keepsakes. The
   pictures lie in Assets/diary and are fetched the first time they are needed.
   Our Little Board uses the same ones. Also here: a
   question for a day when the page is still empty. */
window.oluDiaryThings = (() => {
    'use strict';
    const FLOWERS = [['daisy', 'Daisy', 520, 760], ['cherry', 'Cherry blossom', 700, 620], ['lavender', 'Lavender', 330, 860], ['poppy', 'Poppy', 560, 780], ['fern', 'Fern', 480, 820], ['blue', 'Forget-me-not', 560, 700], ['breath', "Baby's breath", 620, 760], ['ginkgo', 'Ginkgo leaf', 560, 640], ['rose', 'Rose', 520, 800], ['pansy', 'Pansy', 520, 700], ['marigold', 'Marigold', 520, 720], ['clover', 'Four-leaf clover', 480, 640], ['maple', 'Maple leaf', 600, 640], ['euca', 'Eucalyptus', 460, 860]];
    const STAMPS = [['moon', 'Moon over the sea', 520, 640], ['peaks', 'Mountains', 640, 500], ['train', 'Night train', 640, 500], ['cup', 'Two cups', 520, 600], ['swift', 'Swallows', 500, 620], ['wax', 'Wax seal', 520, 520], ['rain', 'One umbrella', 520, 640], ['window', 'Home light', 520, 600], ['wave', 'The shore', 640, 500]];
    const TAPES = [['linen', 'Plain cream', 760, 132], ['stripe', 'Rose stripes', 760, 132], ['check', 'Blue checks', 760, 132], ['leafy', 'Green leaves', 760, 132], ['petals', 'Falling petals', 760, 132], ['gold', 'Night and gold', 760, 132], ['words', 'Old letter', 760, 132], ['brown', 'Kraft', 760, 132], ['dotty', 'Cream dots', 760, 132], ['gingham', 'Red gingham', 760, 132], ['hearts', 'Little hearts', 760, 132], ['map', 'Old map', 760, 132], ['lace', 'White lace', 760, 132]];
    const PAPER = [['ticket', 'Cinema ticket', 760, 340], ['board', 'Boarding pass', 760, 330], ['film', 'Film strip', 800, 250], ['post', 'Postmark', 640, 360], ['feather', 'Feather', 300, 860]];
    /* solid things; their own shadow is part of the picture */
    const KEEP = [['e-heart', 'Heart badge', 360, 350], ['e-star', 'Star badge', 360, 350], ['e-moon', 'Moon badge', 330, 360], ['e-sun', 'Sun badge', 380, 380], ['e-cat', 'Cat badge', 370, 350], ['e-cup', 'Cup badge', 400, 360], ['e-cam', 'Camera badge', 400, 320], ['e-plane', 'Paper plane badge', 420, 350], ['e-home', 'Home badge', 360, 370], ['rings', 'Two rings', 520, 360], ['key', 'Old key', 250, 560], ['button', 'Wooden button', 340, 340], ['clip', 'Paper clip', 210, 520], ['pin-red', 'Red pin', 300, 300], ['pin-cream', 'Cream pin', 300, 300], ['pin-green', 'Green pin', 300, 300], ['pin-blue', 'Blue pin', 300, 300]];
    const NARROW = { feather: 44, post: 110, clip: 26, key: 34, 'pin-red': 36, 'pin-cream': 36, 'pin-green': 36, 'pin-blue': 36, button: 46, rings: 74 };
    const SETS = [['Pressed flowers', FLOWERS, 118], ['Stamps', STAMPS, 84], ['Paper tape', TAPES, 150], ['Paper things', PAPER, 150], ['Keepsakes', KEEP, 62]].map(([name, l, w]) => ({ name, items: l.map(([key, label, cw, ch]) => ({ key, name: label, solid: l === KEEP, w: NARROW[key] || Math.round(w * (cw > ch * 1.1 && w < 100 ? 1.2 : 1)), ar: +(ch / cw).toFixed(4) })) }));
    const all = new Map(SETS.flatMap((s) => s.items.map((i) => [i.key, i]))), made = new Map();
    function picture(key) {
        if (!all.has(key)) return Promise.reject(new Error('unknown: ' + key));
        if (!made.has(key)) { const p = fetch(`Assets/diary/${key}.webp`).then((r) => { if (!r.ok) throw new Error('picture ' + r.status); return r.blob(); }).then((b) => URL.createObjectURL(b)); p.catch(() => made.delete(key)); made.set(key, p); }
        return made.get(key);
    }

    /* ── one gentle question for each day ── */
    const ASK = ['What made you smile today?', 'What do you want to remember about today?', 'Who were you happy to see?', 'What did today smell like?', 'What was the best thing you ate?', 'What are you looking forward to?', 'What song was in your head?', 'What was harder than it looked?', 'What did you nearly say out loud?', 'What was the light like this evening?', 'What small thing went right?', 'What would you like to do again?', 'What made you laugh?', 'What are you thankful for tonight?', 'Where did your mind wander to?', 'What did you learn about yourself?', 'What was the quietest moment?', 'What would you tell yourself this morning?', 'What do you miss right now?', 'What felt like home today?', 'What are you proud of?', 'What surprised you?', 'What would you keep from today if you could keep one thing?', 'What did someone do for you?', 'What did you do just for yourself?', 'What are you worried about?', 'What was beautiful today?', 'What do you hope tomorrow is like?', 'What did you talk about today?', 'What is one thing you want to let go of?', 'What did the sky look like?'];
    const question = (date) => { const [y, m, d] = date.split('-').map(Number); return ASK[Math.floor(Date.UTC(y, m - 1, d) / 864e5) * 7 % ASK.length]; };
    return { SETS, get: (k) => all.get(k), picture, question };
})();
