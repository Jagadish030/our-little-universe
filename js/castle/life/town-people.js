/* ════════════════════════════════════════════════════════════════════════
   THE PEOPLE OF THE TOWN
   Everyone here has a name, a home, a job, friends and a day of their own.
   They follow the real clock: at eight the children walk to school, at noon
   the doctor has lunch on a bench, in the evening the baker and the florist
   sit together under the trees. Where somebody is comes from the time alone,
   so you both always meet the same people in the same places.
   Ring at their doors, bring them something they like, help them out, and
   they will tell you their stories. Hearts are kept with the others in
   "friends"; what you did today stays on this device.
   ════════════════════════════════════════════════════════════════════════ */
(() => {
'use strict';
const PP = (window.TownPeople = {}); let C, THREE, P, TI; const PI = Math.PI, clamp = (v, a, b) => (v < a ? a : v > b ? b : v), T_ = () => window.__town;
/* place: x, z, facing, and what people do there. in: they step inside. */
const S = {
  h1: [-58, -166.2, 0, 'in', 'at home'], h2: [-73, -187.8, 0, 'in', 'at home'], h3: [-43, -187.8, 0, 'in', 'at home'], h4: [-28, -187.8, 0, 'in', 'at home'], h5: [-28, -166.2, 0, 'in', 'at home'], h6: [-43, -166.2, 0, 'in', 'at home'], h7: [-73, -166.2, 0, 'in', 'at home'], h8: [-58, -187.8, 0, 'in', 'at home'], h9: [-88, -166.2, 0, 'in', 'at home'],
  cafe: [-12.1, -61, PI, 'in', 'in the cafe on Main Street'], bakery: [-21.4, -64.4, PI, 'in', 'in the bakery'], pizza: [-30.7, -64.4, PI, 'in', 'at Luca’s Pizza'], books: [-40, -64.4, PI, 'in', 'in the bookshop'], cinema: [14.2, -64.4, PI, 'in', 'at the cinema'], icecream: [26.6, -64.4, PI, 'in', 'at the ice cream shop'], flowers: [34.7, -64.4, PI, 'in', 'in the flower shop'], toys: [44.8, -64.4, PI, 'in', 'in the toy shop'],
  hall: [55, -183, PI, 'in', 'in the Town Hall'], post: [22, -183, PI, 'in', 'at the Post Office'], school: [-40, 154, 0, 'in', 'at school'], church: [76, 158, 0, 'in', 'at the church'], farm: [44.4, 41, 0, 'in', 'at the farm stand'],
  pond: [31.4, -90.6, 1.5, 'idle_breathe_01', 'by the pond in the east park'], pond2: [31.4, -89.4, 1.64, 'gestic_listen_neutral_01', 'by the pond in the east park'], pond3: [41, -81.7, PI, 'wave_01', 'by the pond in the east park'], pond4: [42, -81.7, PI, 'idle_look_around_01', 'by the pond in the east park'],
  b1: [3.2, -79.62, -PI / 2, 'sit', 'on a bench on the avenue'], b2: [3.2, -80.34, -PI / 2, 'sit', 'on a bench on the avenue'], b3: [-3.2, -99.4, PI / 2, 'sit', 'on a bench on the avenue'], b4: [-3.2, -100.6, PI / 2, 'sit', 'on a bench on the avenue'], b5: [3.2, -139.4, -PI / 2, 'sit', 'on a bench on the avenue'],
  play: [122, 173, 0, 'run', 'playing in Southside Park'], beach: [-101, -92, -PI / 2, 'idle_look_around_01', 'looking at the sea'], jkm: [8, 331, 0, 'in', 'at JKM Cafe'], cotA: [-67.5, 332.5, 0, 'in', 'at home in the valley'], cotB: [-68.5, 356.5, 0, 'in', 'at home in the valley'], gard: [-40, 351, PI / 2, 'in', 'in your garden in the valley'],
};
const ROUTES = {
  'h4|pond': '-28,-187.8 -18,-178 -2,-146 14,-122 31.4,-90.6',
  'bakery|pond': '-21.4,-61 -2,-66 18,-86 31.4,-90.6',
  'bakery|hall': '-21.4,-61 -2,-66 14,-90 62,-162 58,-178 55,-183',
  'b1|hall': '2.3,-79.4 6,-74 62,-162 58,-178 55,-183',
  'flowers|hall': '34.7,-61 54,-62 62,-174 55,-183',
  'flowers|h4': '34.7,-61 14,-58 6,-70 6,-126 -14,-174 -28,-187.8',
  'h4|pond2': '-28,-187.8 -18,-178 -2,-146 14,-122 31.4,-89.4',
  'books|pond': '-40,-61 -10,-62 18,-86 31.4,-90.6',
  'books|cafe': '-40,-61 -12.1,-61',
  'cafe|h4': '-12.1,-61 -6,-70 -18,-186 -28,-187.8',
  'church|h4': '76,158 70,98 22,2 6,-74 2,-142 -6,-154 -28,-187.8',
  'h1|pond': '-58,-166.2 -22,-122 31.4,-90.6',
  'h4|pond4': '-28,-187.8 2,-158 50,-102 50,-82 41.4,-78.9 42,-81.7',
  'h6|pond3': '-43,-166.2 29.8,-92 32,-79.2 41.4,-78.9 41,-81.7',
  'b2|pond': '2.3,-80.6 31.4,-90.6',
  'b2|books': '2.3,-80.6 -14,-62 -40,-61',
  'b3|books': '-2.3,-99.4 -6,-66 -18,-62 -40,-61',
  'b3|h1': '-2.3,-99.4 -34,-114 -42,-130 -58,-166.2',
  'h1|pond2': '-58,-166.2 -22,-122 31.4,-89.4',
  'b2|pond2': '2.3,-80.6 31.4,-89.4',
  'b2|h1': '2.3,-80.6 2,-86 -34,-114 -42,-130 -58,-166.2',
  'h5|school': '-28,-166.2 -46,-118 -50,-74 -70,134 -40,154',
  'play|school': '122,173 6,158 -40,154',
  'play|pond3': '122,173 114,174 114,142 6,-70 6,-78 41.4,-78.9 41,-81.7',
  'h5|pond3': '-28,-166.2 29.8,-92 32,-79.2 41.4,-78.9 41,-81.7',
  'h5|play': '-28,-166.2 -14,-126 -6,-74 18,-22 62,90 114,154 114,174 122,173',
  'icecream|play': '26.6,-61 114,158 114,174 122,173',
  'icecream|pond3': '26.6,-61 6,-66 6,-78 41.4,-78.9 41,-81.7',
  'h4|school': '-28,-187.8 -18,-178 -22,-146 -30,-134 -38,-110 -50,-94 -70,134 -40,154',
  'h4|pond3': '-28,-187.8 -18,-178 -2,-146 29.8,-92 32,-79.2 41.4,-78.9 41,-81.7',
  'h5|pond4': '-28,-166.2 34,-122 50,-102 50,-82 41.4,-78.9 42,-81.7',
  'play|pond4': '122,173 114,174 110,126 58,-10 54,-78 41.4,-78.9 42,-81.7',
  'h4|play': '-28,-187.8 -18,-178 6,-98 6,-50 10,-34 18,14 22,46 70,102 114,154 114,174 122,173',
  'icecream|pond4': '26.6,-61 46,-58 54,-66 54,-78 41.4,-78.9 42,-81.7',
  'cafe|h6': '-12.1,-61 -6,-70 -22,-102 -34,-118 -43,-166.2',
  'bakery|h7': '-21.4,-61 -46,-62 -73,-166.2',
  'b1|bakery': '2.3,-79.4 -14,-62 -21.4,-61',
  'b2|flowers': '2.3,-80.6 6,-66 22,-58 34.7,-61',
  'b1|h7': '2.3,-79.4 -6,-74 -34,-118 -78,-158 -73,-166.2',
  'flowers|h7': '34.7,-61 14,-58 -6,-74 -34,-118 -78,-158 -73,-166.2',
  'b2|h7': '2.3,-80.6 2,-86 -34,-114 -42,-130 -78,-158 -73,-166.2',
  'cinema|h8': '14.2,-61 6,-66 6,-106 -18,-174 -58,-187.8',
  'h9|icecream': '-88,-166.2 -34,-118 -6,-74 26.6,-61',
  'b3|h2': '-2.3,-99.4 -50,-118 -94,-158 -98,-174 -73,-187.8',
  'b3|hall': '-2.3,-99.4 6,-94 62,-162 58,-178 55,-183',
  'h2|hall': '-73,-187.8 -10,-178 2,-182 55,-183',
  'books|h5': '-40,-61 -46,-62 -50,-102 -42,-126 -28,-166.2',
  'b4|books': '-2.3,-100.6 -6,-66 -18,-62 -40,-61',
  'b4|h5': '-2.3,-100.6 -28,-166.2',
  'h6|toys': '-43,-166.2 6,-106 6,-66 22,-58 42,-58 44.8,-61',
  'pond3|toys': '41,-81.7 41.4,-78.9 6,-78 6,-66 22,-58 42,-58 44.8,-61',
  'h8|pizza': '-58,-187.8 -98,-174 -98,-166 -46,-62 -30.7,-61',
  'farm|h9': '44.4,41 6,-50 -6,-78 -34,-106 -46,-114 -88,-166.2',
  'h3|post': '-43,-187.8 -10,-178 2,-182 22,-183',
  'b4|post': '-2.3,-100.6 18,-178 22,-183',
  'b4|h3': '-2.3,-100.6 -18,-174 -43,-187.8',
  'beach|h3': '-101,-92 -102,-122 -98,-174 -43,-187.8',
  'b5|h2': '2.3,-139.4 -6,-154 -22,-174 -73,-187.8',
  'b5|hall': '2.3,-139.4 14,-174 55,-183',
  'cotA|jkm': '-67.5,332.5 8,331',
  'cotB|jkm': '-68.5,356.5 8,331',
  'cotB|gard': '-68.5,356.5 -40,351',
  'cotA|gard': '-67.5,332.5 -40,351',
  'gard|jkm': '-40,351 8,331',
};
const HOMES = { h1: 'Leela & Raghav', h2: 'Mayor Asha', h3: 'Postmaster Dev', h4: 'Dr. Nandini & Aarav', h5: 'Anaya, Tara & Pihu', h6: 'Mia & Arjun', h7: 'Rohan & Meera', h8: 'Vikram & Luca', h9: 'Sara & Hari' };
const ROAD = { h1: 'Rosewood Lane', cotA: 'the cottage in the valley', cotB: 'the cottage by the lane' };
/* the day of each: [hour, place]; we: weekends */
const R = {
  'Dr. Nandini': { e: '👩‍⚕️', job: 'The town doctor', home: 'h4', likes: ['matcha', 'strawberries', 'rose'], pals: 'Aarav’s aunt, and Leela’s chess partner', day: [[0, 'h4'], [7.1, 'pond'], [8, 'bakery'], [8.3, 'hall'], [13, 'b1'], [13.8, 'hall'], [18, 'flowers'], [18.4, 'h4'], [20, 'pond2'], [21, 'h4']], we: [[0, 'h4'], [8.5, 'pond'], [10, 'books'], [11.5, 'cafe'], [13, 'h4'], [16.5, 'church'], [18, 'h4']],
    say: ['Drink some water, both of you. Doctor’s orders!', 'A short walk by the pond does more than half my medicines.', 'No patients in the waiting room. That is my favourite kind of day.'], tale: ['I came here for one summer, to help out. That was eleven years ago.', 'Do you know what heals people fastest? Someone sitting next to them. I see it every week.', 'I kept the first thank-you card a child ever drew for me. It is of a dog. I think I am the dog.'] },
  'Grandpa Raghav': { e: '👴', job: 'Retired train driver', home: 'h1', likes: ['poems', 'croissant', 'potato'], pals: 'Married to Leela for forty-nine years', day: [[0, 'h1'], [6.6, 'pond'], [8, 'b2'], [9.8, 'books'], [11, 'b3'], [12.3, 'h1'], [16, 'pond2'], [17.3, 'b2'], [18.8, 'h1']],
    say: ['Listen… the 4:10 is one minute late. I can hear it in the rails.', 'Leela says I walk slowly. I say I arrive exactly when I should.', 'Sit, sit! There is always room on this bench.'], tale: ['I drove the mountain line for thirty-four years and never once missed the view.', 'I met Leela on my train. She had the wrong ticket. I let her stay on anyway.', 'Every evening I still wave when the last train passes. The young drivers whistle back. Do not tell anybody I cry a little.'] },
  Pihu: { e: '👧', job: 'Seven and a half', home: 'h5', likes: ['vanilla', 'strawberries', 'kite'], pals: 'Best friends with Aarav, little sister of Tara', kid: 1, day: [[0, 'h5'], [7.7, 'school'], [15, 'play'], [16.8, 'pond3'], [17.7, 'h5']], we: [[0, 'h5'], [10, 'play'], [12.4, 'icecream'], [13, 'pond3'], [14.4, 'h5'], [16, 'play'], [17.8, 'h5']],
    say: ['Whistle licked my hand! My WHOLE hand!', 'I can run faster than Aarav. He says no, but yes.', 'Did you know ducks have knees?'], tale: ['When I grow up I will drive the Ferris wheel.', 'Aarav and me have a secret base. It is behind the… oh. Almost!', 'I drew you two. You are holding hands and there is a rocket. You can keep it.'] },
  Aarav: { e: '👦', job: 'Collects interesting stones', home: 'h4', likes: ['donut', 'corn', 'yoyo'], pals: 'Best friends with Pihu, lives with his aunt Nandini', kid: 1, day: [[0, 'h4'], [7.6, 'school'], [15, 'play'], [16.8, 'pond4'], [17.8, 'h4']], we: [[0, 'h4'], [10, 'play'], [12.4, 'icecream'], [13, 'pond4'], [14.4, 'h4'], [16, 'play'], [17.8, 'h4']],
    say: ['This stone is from a volcano. Probably.', 'Pihu only wins because her shoes are new.', 'Auntie says one more ice cream and I turn into one.'], tale: ['I have ninety-one stones. The best one looks like a potato.', 'If you go to the moon again, can you bring me one? A small one is fine.', 'I gave Pihu my second-best stone. She keeps it under her pillow. She thinks I do not know.'] },
  Mia: { e: '☕', job: 'Runs the cafe on Main Street', home: 'h6', shop: 'cafe', likes: ['love_story', 'strawberries', 'rose'], pals: 'Shares a house with Arjun, her brother', day: [[0, 'h6'], [6.8, 'cafe'], [22.1, 'h6']], say: ['Your table by the window is always yours.', 'I can tell how somebody’s day was by how they stir.'], tale: ['I learned to make coffee from my grandmother. She drank tea.', 'On my first day I sold two cups. Both to my brother.', 'Someone once wrote “marry me” in the foam here. She said yes. I keep that cup on the top shelf.'] },
  Rohan: { e: '🥐', job: 'The baker', home: 'h7', shop: 'bakery', likes: ['wheat', 'cappuccino', 'pumpkin'], pals: 'In love with Meera from the flower shop', day: [[0, 'h7'], [5.8, 'bakery'], [20.1, 'b1'], [21.4, 'h7']], say: ['The first loaf of the day always goes to the birds.', 'You can hear good bread. It crackles when it cools.'], tale: ['I get up at four. The town is so quiet that I say good morning to the oven.', 'I put a rose of dough on Meera’s bread every day for a year before she noticed.', 'We are getting married in spring. You two must come. I am making the cake, so nobody can make it badly.'] },
  Meera: { e: '🌷', job: 'The florist', home: 'h7', shop: 'flowers', likes: ['sunflowers', 'croissant', 'lettuce'], pals: 'In love with Rohan the baker', day: [[0, 'h7'], [7.8, 'flowers'], [20.05, 'b2'], [21.4, 'h7']], say: ['Smell this one. No, this one.', 'Flowers last longer if you talk to them. Or I like to think so.'], tale: ['My mother grew sunflowers in the valley, where they still bloom.', 'It took me a year to notice a rose made of dough. I thought it was a mistake!', 'I already know my wedding flowers. Wild ones, from beside the railway, where Rohan first held my hand.'] },
  Anaya: { e: '📚', job: 'The bookseller', home: 'h5', shop: 'books', likes: ['matcha', 'donut', 'grapes'], pals: 'Mother of Tara and Pihu', day: [[0, 'h5'], [8.7, 'books'], [21.1, 'b4'], [22, 'h5']], say: ['Start with the last page. I will not tell anyone.', 'The best smell in the world is the middle of an old book.'], tale: ['I read to the girls every night. They fall asleep; I finish the chapter.', 'There is a letter in one of my shelves, from someone to someone, unopened since 1961. I am still looking for her.', 'I found her. She is Leela. I have not told her yet. Would you?'] },
  Arjun: { e: '🧸', job: 'The toymaker', home: 'h6', shop: 'toys', likes: ['corn', 'cappuccino', 'love_story'], pals: 'Mia’s little brother', day: [[0, 'h6'], [8.8, 'toys'], [20.6, 'pond3'], [21.5, 'h6']], say: ['Everything here has been tested. By me. For hours.', 'Grown-ups need toys more than children do.'], tale: ['I repair every teddy that comes in, free. They are patients, not customers.', 'I built a tiny castle once. With two tiny people in it. Look closely next time.', 'I want to make a toy that nobody ever grows out of. I am close.'] },
  Sara: { e: '🍦', job: 'Ice cream maker', home: 'h9', shop: 'icecream', likes: ['strawberries', 'watermelon', 'grapes'], pals: 'Shares a house with Hari, her uncle', day: [[0, 'h9'], [9.7, 'icecream'], [23.05, 'h9']], say: ['Two spoons? Of course two spoons.', 'Today I tried chilli and chocolate. I am still crying, but happily.'], tale: ['I left the big city for a freezer and a window with a view. Best trade ever.', 'My uncle Hari grows the fruit, I turn it cold. We are a very small factory.', 'I named a flavour after you two. It is not on the board. You have to ask.'] },
  Vikram: { e: '🎬', job: 'Runs the cinema', home: 'h8', shop: 'cinema', likes: ['popcorn', 'cappuccino', 'poems'], pals: 'Shares a house with Luca', day: [[0.05, 'h8'], [10.7, 'cinema']], say: ['Back row, left corner. The best seats for two.', 'Every love story needs one scene in the rain.'], tale: ['I have seen our town’s film four hundred times. I still look at the audience, not the screen.', 'I wanted to be an actor. Then I saw people’s faces when the lights go down.', 'When the last show ends I sit alone in seat 7. It was my father’s.'] },
  Luca: { e: '🍕', job: 'The pizzaiolo', home: 'h8', shop: 'pizza', likes: ['tomato', 'chilli', 'wheat'], pals: 'Shares a house with Vikram', day: [[0, 'h8'], [10.7, 'pizza'], [23.55, 'h8']], say: ['Pineapple? For you two, I look the other way.', 'My oven is older than me, and much hotter.'], tale: ['My nonna’s dough travelled here in my hand luggage. The customs man asked its name.', 'Its name is Bruno.', 'When I miss home I make one pizza too many and give it away. It helps every time.'] },
  Hari: { e: '👨‍🌾', job: 'The farmer', home: 'h9', shop: 'farm', likes: ['matcha', 'donut', 'honey'], pals: 'Sara’s uncle, Gopal’s old friend', day: [[0, 'h9'], [5.7, 'farm'], [19.6, 'h9']], say: ['Rain tomorrow. My knee told me.', 'A carrot does not hurry, and look how well it turns out.'], tale: ['Gopal and I planted the first row in the valley when we were boys.', 'The donkey is the boss here. I only sign the papers.', 'Somebody leaves an apple on my gate every Sunday. In thirty years I never asked who. It is nicer that way.'] },
  Tara: { e: '👧', job: 'Biscuit’s best friend', home: 'h5', fix: 1, likes: ['vanilla', 'kite', 'donut'], pals: 'Pihu’s big sister', say: ['Biscuit learned to sit! Well, almost.'], tale: [] },
  'Grandma Leela': { e: '👵', job: 'Knows every story in town', home: 'h1', fix: 1, likes: ['rose', 'matcha', 'strawberries'], pals: 'Married to Raghav for forty-nine years', say: ['You remind me of us.'], tale: ['He says I had the wrong ticket. I had the right one. I hid it.'] },
  'Postmaster Dev': { e: '📮', job: 'The postmaster', home: 'h3', fix: 1, likes: ['cappuccino', 'poems', 'croissant'], pals: 'Plays cards with Captain Ravi', say: ['Letters still matter. Write one tonight.'], tale: [] },
  'Mayor Asha': { e: '🏛️', job: 'The mayor', home: 'h2', fix: 1, likes: ['rose', 'love_story', 'matcha'], pals: 'Everybody’s friend, and Nandini’s sister', say: ['This town works because people look after it. Like you do.'], tale: [] },
  'Captain Ravi': { e: '⚓', job: 'Fisherman and storyteller', fix: 1, shop: 'fishmarket', likes: ['cappuccino', 'potato', 'chilli'], pals: 'Plays cards with Postmaster Dev', say: ['The sea is calm today. She is planning something.'], tale: [], where: 'at the fish market' },
  Chotu: { e: '🍿', job: 'Snack stall, all day, all night', fix: 1, shop: 'snack', likes: ['corn', 'chilli', 'cappuccino'], pals: 'Knows everybody’s favourite snack', say: ['Hot, hot, hot!'], tale: [], where: 'at the snack stall' },
  Kavya: { e: '👩‍🍳', job: 'Chef at JKM Cafe', home: 'cotA', jkm: 1, likes: ['tomato', 'chilli', 'pumpkin'], pals: 'Lives with Priya in the valley', day: [[0, 'cotA'], [6.8, 'jkm'], [21.7, 'cotA']], say: ['Bring me tomatoes and I will make you cry with joy.', 'Taste this. No, a proper spoon!'], tale: ['I cooked in a hotel with four hundred plates a night. Here I know who each plate is for.', 'The secret of my soup is patience. And butter. Mostly butter.', 'You gave me a kitchen with a window. No one ever had.'] },
  Priya: { e: '🙋‍♀️', job: 'Waitress at JKM Cafe', home: 'cotA', jkm: 1, likes: ['love_story', 'vanilla', 'sunflowers'], pals: 'Lives with Kavya in the valley', day: [[0, 'cotA'], [7, 'jkm'], [21.7, 'cotA']], say: ['Table four left a drawing of you two!', 'I walk nine kilometres a day between those tables. I counted.'], tale: ['I am saving to study the stars. The tips jar is my telescope.', 'I remember every order from the first day. You had each other’s.', 'I got in! The observatory said yes. I start in autumn, but weekends are for JKM.'] },
  Kabir: { e: '☕', job: 'Barista at JKM Cafe', home: 'cotB', jkm: 1, likes: ['donut', 'poems', 'grapes'], pals: 'Lives with Gopal, his uncle', day: [[0, 'cotB'], [6.7, 'jkm'], [21.8, 'cotB']], say: ['One heart in the foam, or two?', 'The machine is called Bella. Please say hello to her.'], tale: ['I used to wear a suit and look at numbers all day. One day I followed the smell of coffee.', 'I practise the swan every night. So far it is a duck.', 'I finally made the swan. Then Priya drank it. Worth it.'] },
  Gopal: { e: '👨‍🌾', job: 'Looks after your garden', home: 'cotB', garden: 1, likes: ['matcha', 'potato', 'wheat'], pals: 'Kabir’s uncle, Hari’s old friend', day: [[0, 'cotB'], [6.4, 'gard'], [19.6, 'cotB']], say: ['Good soil remembers who was kind to it.', 'I told the pumpkins about you. They are growing faster.'], tale: ['Every seed I sow, I say a name. This year they are all yours.', 'The big oak on the hill was as tall as me once. Now look at us both.', 'When I retire… no. I tried that. I was back by Tuesday.'] },
};
PP.R = R; PP.S = S;

/* ════════════════════ where somebody is ════════════════════ */
const PATH = {}; const path = (a, b) => { const k = a + '>' + b; if (PATH[k] !== undefined) return PATH[k]; const key = [a, b].sort().join('|'), s = ROUTES[key]; if (!s) return (PATH[k] = null); let p = s.split(' ').map((q) => q.split(',').map(Number)); if (key.split('|')[0] !== a) p.reverse(); const e0 = S[a], e1 = S[b]; if (Math.hypot(p[0][0] - e0[0], p[0][1] - e0[1]) > 0.3) p.unshift([e0[0], e0[1]]); if (Math.hypot(p[p.length - 1][0] - e1[0], p[p.length - 1][1] - e1[1]) > 0.3) p.push([e1[0], e1[1]]);
  const c = [0]; for (let i = 1; i < p.length; i++) c.push(c[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return (PATH[k] = { p, c, L: c[c.length - 1] }); };
const plan = (r) => { const T = T_(); return T && T.Clock.weekend() && r.we ? r.we : r.day; };
/* o gets: x z h, walk (speed), in (inside), pl (the place), to */
function whereIs(r, hr, o) {
  const D = plan(r); let i = D.length - 1; for (let k = 0; k < D.length; k++) if (D[k][0] <= hr) i = k; const cur = D[i][1], prev = D[(i + D.length - 1) % D.length][1], el = ((hr - D[i][0] + 24) % 24) * 3600, v = r.kid ? 1.45 : r.job.startsWith('Retired') ? 0.85 : 1.25, s = S[cur], w = prev !== cur ? path(prev, cur) : null; o.pl = cur; o.to = null; o.walk = 0; o.in = false;
  if (w && el * v < w.L) { const d = el * v; let k = 1; while (k < w.c.length - 1 && w.c[k] < d) k++; const t = (d - w.c[k - 1]) / (w.c[k] - w.c[k - 1] || 1), a = w.p[k - 1], b = w.p[k], h = Math.atan2(b[0] - a[0], b[1] - a[1]); o.x = a[0] + (b[0] - a[0]) * t + Math.cos(h) * r.lane; o.z = a[1] + (b[1] - a[1]) * t - Math.sin(h) * r.lane; o.h = h; o.walk = v; o.to = cur; o.act = null; o.sit = false; return o; }
  o.x = s[0]; o.z = s[1]; o.h = s[2]; o.sit = s[3] === 'sit'; o.act = o.sit || s[3] === 'in' || s[3] === 'run' ? null : s[3]; o.in = s[3] === 'in';
  if (s[3] === 'run') { const t = el * 0.42 + r.lane * 9, k = r.lane > 0 ? 0 : PI; o.x = s[0] + 6 + Math.sin(t + k) * 7; o.z = s[1] + 0.5 + Math.sin((t + k) * 2) * 1.6; o.h = Math.atan2(Math.cos(t + k) * 7, Math.cos((t + k) * 2) * 3.2); o.walk = 2.4; }
  return o;
}
PP.whereIs = whereIs;
PP.now = (name) => { const r = R[name], T = T_(); if (!r || !T) return { txt: '' }; if (r.fix || !r.day) { const n = T.NPCS.list.find((q) => q.name === name), open = !r.shop || T.Hours.open(r.shop); return { txt: r.where && open ? r.where : n ? (n.av.visible || !n.hours ? 'out and about in town' : 'at home') : open ? 'around town' : 'at home', at: n ? [n.av.position.x, n.av.position.z] : null }; } const o = whereIs(r, T.Clock.hour(), {}); return { txt: o.to ? 'walking ' + (/^(h\d|cot)/.test(o.to) ? 'home' : 'to ' + S[o.to][4].replace(/^(in|at|on|by|playing in|looking at) /, '')) : S[o.pl][4], at: [o.x, o.z], o }; };

/* ════════════════════ kindness ════════════════════ */
const today = () => T_().Clock.date(), DK = 'olu-folk-day'; const day = () => { const d = C.lsGet(DK, null); return d && d.d === today() ? d : { d: today(), chat: {}, gift: {}, fav: {} }; }, mark = (k, n) => { const d = day(); d[k][n] = 1; C.lsSet(DK, d); };
const hash = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
/* on some days somebody needs something from the garden or the shops */
const favour = (name) => { const T = T_(), r = R[name], h = hash(name + today()); if (h % 5 > 2 || day().fav[name]) return null; const L = r.likes.filter((k) => T.ITEMS[k] && T.ITEMS[k].p < 30); if (!L.length) return null; const id = L[h % L.length], n = T.ITEMS[id].k === 'crop' ? 2 + h % 3 : 1; return { id, n, pay: Math.round(n * T.ITEMS[id].p * 1.6) + 3 }; };
const pick = (a) => a[(Math.random() * a.length) | 0]; const line = (name) => { const T = T_(), r = R[name], h = T.Clock.hour(), w = T.Weather && T.Weather.k || {}; const L = r.say.slice(); if (w.rain > 0.4) L.push('Come under my umbrella before you melt!'); if (h < 9) L.push('Good morning, you two! Did you sleep well?'); if (h > 19) L.push('What a lovely evening. Look at that sky.'); if (window.TownPet && TownPet.mine().some((p) => p.near(5))) L.push('And there is Whistle! Hello, you.'); return pick(L); };
PP.talk = (name, person) => {
  const T = T_(), u = T.ui, r = R[name], F = T.Friends, c = u.card(r.e + '  ' + name, ''), hearts = F.hearts(name), d = day(), p = u.el('p', 'sub'); const say = (t) => { if (person) { person.talk = performance.now() / 1000 + clamp(t.length * 0.065, 2, 7); person.look = 'me'; } return t; };
  const b0 = u.el('b', '', r.job), hs = u.el('span', 'tpHearts', ' ' + F.heartStr(name)), q = u.el('div', ''); q.style.margin = '6px 0 0'; q.textContent = '“' + say(line(name)) + '”'; p.append(b0, hs, q); c.append(p); const again = () => { u.close(); setTimeout(() => PP.talk(name, person), 180); };
  const f = favour(name); if (f) { const it = T.ITEMS[f.id], ok = T.Save.has(f.id, f.n); c.append(u.row('🙏  “Could you bring me ' + (f.n > 1 ? f.n + ' × ' : '') + it.e + ' ' + it.n + '?”', ok ? 'You have ' + (f.n > 1 ? 'them' : 'one') + ' in your bag' : it.k === 'crop' ? 'It grows in your garden' : 'Somebody in town sells it', ok ? u.button('Give', async () => { if (!T.Save.take(f.id, f.n)) return; mark('fav', name); await T.Save.tx(f.pay, name + ' says thank you'); F.add(name, 2); C.toast(r.e + '  “You are wonderful!”  +' + f.pay + ' 🪙', 2800); again(); }, 'green') : null)); }
  if (!d.chat[name]) c.append(u.row('💬  Have a chat', 'Once a day it makes you closer', u.button('Chat', () => { mark('chat', name); F.add(name, 1); again(); }, 'green')));
  const mine = Object.keys(T.Save.bag).filter((k) => T.Save.bag[k] > 0 && T.ITEMS[k] && T.ITEMS[k].k !== 'seed' && T.ITEMS[k].p); if (!d.gift[name] && mine.length) c.append(u.row('🎁  Give something', r.likes.some((k) => T.ITEMS[k]) && hearts > 0 ? 'Likes ' + r.likes.filter((k) => T.ITEMS[k]).map((k) => T.ITEMS[k].e).join(' ') : 'What would make them smile?', u.button('Choose', () => { const g = u.card('🎁  For ' + name, ''); mine.slice(0, 24).forEach((k) => g.append(u.row(T.ITEMS[k].e + '  ' + T.ITEMS[k].n + ' ×' + T.Save.bag[k], '', u.button('Give', () => { if (!T.Save.take(k)) return; mark('gift', name); const lv = r.likes.includes(k); F.add(name, lv ? 3 : 1); C.floatHearts && person && C.floatHearts(new THREE.Vector3(person.x, (person.y || 0) + 1.7, person.z)); C.toast(lv ? r.e + '  “My favourite! How did you know?”' : r.e + '  “That is so kind of you.”', 2600); again(); }, 'green')))); const bb = u.el('div', 'tpBtns'); bb.append(u.button('Back', again, 'alt')); g.append(bb); u.open(g); }, 'green')));
  if (hearts >= 1 && r.tale.length) { const n = Math.min(r.tale.length, hearts >= 5 ? 3 : hearts >= 3 ? 2 : 1); for (let i = 0; i < n; i++) { const e = u.el('p', 'sub', '“' + r.tale[i] + '”'); e.style.cssText = 'padding:8px 12px;border-left:3px solid rgba(224,100,140,.55);margin:6px 0'; c.append(e); } if (n < r.tale.length) c.append(u.el('p', 'sub', 'Another story at ' + (n === 1 ? '3' : '5') + ' hearts.')); }
  c.append(u.el('p', 'sub', r.pals + '.' + (r.home ? ' Lives ' + (S[r.home][1] < 0 ? 'on Rosewood Lane.' : 'in Sunflower Valley.') : ''))); if (r.jkm && window.TownCafe && TownCafe.card) { const g = u.el('div', 'tpBtns'); g.append(u.button('☕  About the cafe', () => { u.close(); TownCafe.card(); }, 'green')); c.append(g); }
  const b = u.el('div', 'tpBtns'); b.append(u.button('Bye 👋', () => { u.close(); if (person) person.em = ['wave_01', 2.4]; }, 'alt')); c.append(b); u.open(c); if (person) person.em = person.sit ? null : ['wave_01', 2.2];
};
/* the People app: who everyone is and where they are right now */
PP.app = () => {
  const T = T_(), u = T.ui, c = u.card('👥  People', 'Everyone in town, and where they are right now'); Object.keys(R).sort((a, b) => T.Friends.pts(b) - T.Friends.pts(a)).forEach((n) => { const w = PP.now(n), r = R[n], f = !r.fix && favour(n), s = u.row(r.e + '  ' + n, r.job + ' · ' + w.txt + (f ? ' · would love ' + (f.n > 1 ? f.n + ' ' : '') + T.ITEMS[f.id].e + ' ' + T.ITEMS[f.id].n : ''), w.at && window.TownMap ? u.button('Find', () => { u.close(); C.Phone && C.Phone.close && C.Phone.close(); if (!TownMap.guideTo(w.at[0], w.at[1], n)) C.toast(r.e + '  ' + n + ' is ' + w.txt, 2600); }, 'alt') : null); const h = u.el('span', 'tpHearts', T.Friends.heartStr(n)); h.style.cssText = 'margin-left:8px;font-size:.82em'; s.querySelector('.nm').firstChild.after(h); c.append(s); });
  const b = u.el('div', 'tpBtns'); b.append(u.button('Close', u.close, 'alt')); c.append(b); u.open(c);
};

/* ════════════════════ out in the town ════════════════════ */
const L = []; let ring = null;
const G = (x, z) => (TI && TI.wheels && TI.wheels.ground ? TI.wheels.ground(x, z) : window.TownRail && TownRail.groundY ? TownRail.groundY(x, z) || 0 : 0);
function step(dt) {
  if (PP.water) for (const w of PP.water) { w.offset.x += dt * 0.012; w.offset.y += dt * 0.007; }
  const T = T_(); if (!T) return; const hr = T.Clock.hour(), out = P.out > 0.5;
  for (const p of L) { const r = R[p.name]; p.tk = (p.tk || 0) - dt; const near = out && Math.abs(p.x - P.x) < 95 && Math.abs(p.z - P.z) < 95; if (!near && p.tk > 0) continue; p.tk = 0.8; if (ring && ring.p === p) { ring.t -= dt; if (ring.t < 0 || Math.hypot(ring.x - P.x, ring.z - P.z) > 14) { ring = null; } else { p.x = ring.x; p.z = ring.z; p.y = G(p.x, p.z); p.h = Math.atan2(P.x - p.x, P.z - p.z); p.speed = 0; p.hidden = false; p.sit = false; p.act = null; p.look = 'me'; continue; } }
    const o = whereIs(r, hr, p.o); if (r.garden && !o.to && o.pl === 'gard') { p.hidden = true; continue; } const dx = P.x - o.x, dz = P.z - o.z, d = Math.hypot(dx, dz);
    if (o.in || !out) { p.hidden = true; p.x = o.x; p.z = o.z; continue; }
    // they stop when you stand in their way, or when you talk
    const talking = p.talk && performance.now() / 1000 < p.talk; p.late = p.late || 0; if (o.walk && !p.hidden && !S[o.pl][3].startsWith('run') && (talking || (d < 1.5 && Math.cos(Math.atan2(dx, dz) - o.h) > 0.2)) && p.late < 40) { p.late += dt; p.speed = 0; p.act = null; p.look = 'me'; if (talking || d < 1.5) p.h = Math.atan2(P.x - p.x, P.z - p.z); continue; }
    if (p.late > 0 && o.walk) { const ex = o.x - p.x, ez = o.z - p.z, e = Math.hypot(ex, ez); if (e < 0.3 || e > 60 || p.hidden) p.late = 0; else { const v = o.walk * 1.35, s = Math.min(e, v * dt); p.x += ex / e * s; p.z += ez / e * s; p.h = Math.atan2(ex, ez); p.speed = v; p.act = null; p.y = G(p.x, p.z); p.look = null; continue; } } p.late = o.walk ? p.late : 0;
    p.hidden = false; p.x = o.x; p.z = o.z; if (!talking && !(d < 3 && !o.walk && !o.sit)) p.h = o.h; else if (!o.sit) p.h = Math.atan2(dx, dz); p.speed = o.walk; p.sit = o.sit; p.act = d < 3 || (talking && !o.sit) ? null : o.act; p.look = d < 5 ? 'me' : null; p.gy = (p.gy || 0) - dt; if (p.gy < 0 || o.walk) { p.gy = 0.5; p.y = G(p.x, p.z); }
    // two friends in the same place talk to each other, taking turns
    if (near && !talking && !o.walk && d > 3) { const q = L.find((k) => k !== p && !k.hidden && !k.speed && Math.hypot(k.x - p.x, k.z - p.z) < 2.6); if (q) { if (!p.sit) p.h = Math.atan2(q.x - p.x, q.z - p.z); p.look = (p.lv = p.lv || new THREE.Vector3()).set(q.x, (q.y || 0) + (q.sit ? 1.15 : R[q.name].kid ? 1.1 : 1.5), q.z); if (Math.floor(performance.now() / 4200) % 2 === (p.name < q.name ? 0 : 1)) p.talk = 0, p.chat = performance.now() / 1000 + 0.6; if (p.chat > performance.now() / 1000 && p.real) p.real.talk(0.8); } }
  }
}
/* a little name plate on a post by each front door, and the bell */
function plates() {
  const g = new THREE.Group(); PP.g = g; C.castle.town.add(g); const CR = window.TownCraft; Object.entries(HOMES).forEach(([k, t]) => { const s = S[k], n = s[1] < -177 ? -1 : 1, z = n < 0 ? -185.5 : -168.5, [cv, x] = C.mkCanvas(512, 160); const gr = x.createLinearGradient(0, 0, 512, 160); gr.addColorStop(0, '#8d949c'); gr.addColorStop(0.45, '#e4e8ec'); gr.addColorStop(1, '#9aa1a8'); x.fillStyle = gr; x.fillRect(0, 0, 512, 160); x.strokeStyle = 'rgba(40,46,54,.55)'; x.lineWidth = 5; x.strokeRect(14, 14, 484, 132); x.fillStyle = '#2a3038'; x.textAlign = 'center'; x.textBaseline = 'middle'; let f = 58; do { x.font = '600 ' + f + 'px "Playfair Display",Georgia,serif'; f -= 2; } while (x.measureText(t).width > 440); x.fillText(t, 256, 84); const m = new THREE.Mesh(CR ? CR.rbox(0.62, 0.2, 0.03, 0.008) : new THREE.BoxGeometry(0.62, 0.2, 0.03), new THREE.MeshLambertMaterial({ color: 0xb4bac0 })), q = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.185), new THREE.MeshLambertMaterial({ map: C.canvasTex(cv) })); q.position.z = 0.017; m.add(q); m.position.set(s[0] + 1.5, 1.12, z); m.rotation.y = n < 0 ? 0 : PI; const pst = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 1.26, 10), new THREE.MeshLambertMaterial({ color: 0x3a4048 })); pst.position.set(s[0] + 1.5, 0.63, z + 0.045 * n); pst.castShadow = m.castShadow = true; g.add(m, pst); const bell = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), new THREE.MeshLambertMaterial({ color: 0xf6f2e6 })); bell.position.set(0.25, -0.13, 0.01); m.add(bell); });
}
const bell = () => { const a = C.actx; if (!a || a.state !== 'running') return; [[659, 0], [523, 0.42]].forEach(([f, d]) => { [1, 2.76].forEach((k, i) => { const t = a.currentTime + d, o = a.createOscillator(), g = a.createGain(); o.frequency.value = f * k; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(i ? 0.012 : 0.07, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3); o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + 1.4); }); }); };
function ringAt(k) {
  bell(); const T = T_(), hr = T.Clock.hour(); C.toast('🔔  Ding dong…', 1400); setTimeout(() => { const who = L.filter((p) => R[p.name].home === k && whereIs(R[p.name], hr, {}).pl === k && !whereIs(R[p.name], hr, {}).to); if (!who.length) { const o = Object.keys(R).filter((n) => R[n].home === k && !R[n].fix), n = o[0]; C.toast(n ? 'Nobody is home. ' + n + ' is ' + PP.now(n).txt : 'Nobody is home right now', 3000); return; } if (hr < 6 || hr >= 23) { C.toast('😴  Everybody is asleep. Come back in the morning', 2600); return; } const p = pick(who), s = S[k]; ring = { p, x: s[0], z: s[1] < -177 ? -185.9 : -168.1, t: 60 }; p.tk = 0; p.em = ['wave_01', 2.4]; setTimeout(() => { if (ring && ring.p === p) C.toast(R[p.name].e + '  ' + p.name + ': “Oh, hello you two! Come in, come in… or shall we talk here?”', 3400); }, 700); }, 1500);
}
PP.ring = ringAt;
/* the round ponds in the parks: a stone rim, dark clear water that moves, lily pads and flowers */
PP.pond = (T3, add, cx, cz, pond, canvasTex, mkCanvas) => {
  let s = Math.abs(cx) * 97 + cx + 200 | 0; const R0 = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const [n, g] = mkCanvas(256, 256), im = g.createImageData(256, 256), H = new Float32Array(65536), W = Array.from({ length: 22 }, () => [Math.round((R0() - 0.5) * 14), Math.round((R0() - 0.5) * 14), R0() * 6.28, 0.3 + R0()]), WT = W.map((q) => ({ a: q[0], b: q[1], t: Float64Array.from({ length: 256 }, (_, n) => Math.sin(n / 256 * 6.283185307 + q[2]) * q[3] / (1 + Math.hypot(q[0], q[1]) * 0.2)) })); for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { let v = 0; for (let w = 0; w < WT.length; w++) { const q = WT[w]; v += q.t[q.a * i + q.b * j & 255]; } H[j * 256 + i] = v; } for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const dx = H[j * 256 + ((i + 1) & 255)] - H[j * 256 + ((i + 255) & 255)], dy = H[((j + 1) & 255) * 256 + i] - H[((j + 255) & 255) * 256 + i], k = (j * 256 + i) * 4; im.data[k] = 128 - dx * 46; im.data[k + 1] = 128 - dy * 46; im.data[k + 2] = 255; im.data[k + 3] = 255; } g.putImageData(im, 0, 0); const nt = canvasTex(n); nt.wrapS = nt.wrapT = T3.RepeatWrapping; nt.repeat.set(3, 3); if (T3.LinearEncoding) nt.encoding = T3.LinearEncoding;
  const [c, q] = mkCanvas(256, 256), G = q.createRadialGradient(128, 128, 20, 128, 128, 128); G.addColorStop(0, '#2f6470'); G.addColorStop(0.7, '#3f7c80'); G.addColorStop(0.93, '#7d9a80'); G.addColorStop(1, '#a39a7c'); q.fillStyle = G; q.fillRect(0, 0, 256, 256); pond.material = new T3.MeshPhongMaterial({ map: canvasTex(c), normalMap: nt, shininess: 120, specular: 0x9fc4d8, normalScale: new T3.Vector2(0.5, 0.5) }); pond.position.y = 0.06; (PP.water = PP.water || []).push(nt);
  const rim = new T3.Mesh(new T3.LatheGeometry([[7.68, 0], [7.66, 0.17], [7.58, 0.225], [7.02, 0.235], [6.93, 0.2], [6.9, 0.02]].map(([a, b]) => new T3.Vector2(a, b)), 72), new T3.MeshLambertMaterial({ map: (() => { const [cv, x] = mkCanvas(512, 64); x.fillStyle = '#bdb4a4'; x.fillRect(0, 0, 512, 64); for (let i = 0; i < 900; i++) { x.fillStyle = R0() < 0.5 ? 'rgba(90,82,70,.16)' : 'rgba(255,250,238,.2)'; x.fillRect(R0() * 512, R0() * 64, 1 + R0() * 3, 1 + R0() * 2); } x.strokeStyle = 'rgba(74,66,54,.75)'; x.lineWidth = 3; x.beginPath(); x.moveTo(1, 0); x.lineTo(1, 64); x.stroke(); const t = canvasTex(cv); t.wrapS = T3.RepeatWrapping; t.repeat.set(26, 1); return t; })(), side: T3.DoubleSide })); rim.position.set(cx, 0, cz); rim.castShadow = rim.receiveShadow = true; add(rim);
  const pad = new T3.CircleGeometry(1, 20, 0.22, 5.85); pad.rotateX(-Math.PI / 2); const N = 34, pm = new T3.InstancedMesh(pad, new T3.MeshLambertMaterial({ color: 0xffffff, side: T3.DoubleSide }), N), fl = new T3.InstancedMesh((() => { const P0 = [], X = []; for (let l = 0; l < 3; l++) for (let i = 0; i < 8; i++) { const a = (i + l * 0.5) / 8 * 6.283, r = [1, 0.78, 0.5][l], y = [0.16, 0.42, 0.62][l], w = 0.2, o = P0.length / 3; P0.push(Math.sin(a) * 0.12, 0.02, Math.cos(a) * 0.12, Math.sin(a - w) * r * 0.6, y * 0.6, Math.cos(a - w) * r * 0.6, Math.sin(a) * r, y, Math.cos(a) * r, Math.sin(a + w) * r * 0.6, y * 0.6, Math.cos(a + w) * r * 0.6); X.push(o, o + 1, o + 2, o, o + 2, o + 3); } const b = new T3.BufferGeometry(); b.setAttribute('position', new T3.Float32BufferAttribute(P0, 3)); b.setIndex(X); b.computeVertexNormals(); return b; })(), new T3.MeshLambertMaterial({ color: 0xffffff, side: T3.DoubleSide }), 9), m = new T3.Matrix4(), col = new T3.Color(); let f = 0; for (let i = 0; i < N; i++) { const k = i % 3, a = [0.6, 2.7, 4.6][k] + (R0() - 0.5) * 1.1, d = 3.4 + R0() * 2.8, r = 0.2 + R0() * 0.24, x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d; m.makeRotationY(R0() * 6.28).scale(new T3.Vector3(r, r, r)).setPosition(x, 0.075 + i * 0.0006, z); pm.setMatrixAt(i, m); pm.setColorAt(i, col.setHSL(0.27 + R0() * 0.05, 0.42, 0.26 + R0() * 0.1)); if (f < 9 && i % 4 === 1) { m.makeRotationY(R0() * 6).scale(new T3.Vector3(0.17, 0.17, 0.17)).setPosition(x + 0.1, 0.09, z); fl.setMatrixAt(f, m); fl.setColorAt(f++, col.set([0xffffff, 0xf7c6d8, 0xfdf0c8][f % 3])); } } fl.count = f; pm.receiveShadow = true; add(pm); add(fl);
};
PP.init = (api) => {
  C = api; THREE = C.THREE; P = C.player; TI = window.TownIsles; const TF = window.TownFolk; if (!TF || !TF.CAST || !window.TownLife) return; const LB = TownLife.lib && TownLife.lib(); if (!LB || !LB.People) return; let i = 0;
  Object.entries(R).forEach(([n, r]) => { r.lane = (i % 2 ? 0.45 : -0.45); i++; if (!r.day) return; const p = TF.add({ model: TF.CAST[n], name: n, x: 0, z: 0, y: 0, h: 0, hidden: true, noUmb: false }); if (!p) return; p.o = {}; L.push(p); }); PP.L = L;
  C.frameHooks.push((dt) => { try { step(Math.min(dt, 0.1)); } catch (e) { if (!PP.err) { PP.err = 1; console.warn('people', e); } } }); try { plates(); } catch (e) { console.warn('people', e); }
  C.candidateHooks.push(() => { if (C.ride || !T_() || P.out < 0.5 || C.KIT.inShop || (T_().Home && T_().Home.inside)) return null; let b = null, d = 2.1; for (const p of L) { if (p.hidden) continue; const e = Math.hypot(p.x - P.x, p.z - P.z); if (e < d && Math.abs((p.y || 0) - P.y) < 1.2) { d = e; b = p; } } if (b) return { label: R[b.name].e + '  Talk to ' + b.name, run: () => PP.talk(b.name, b) }; for (const k in HOMES) if (Math.abs(P.x - S[k][0]) < 2.2 && Math.abs(P.z - S[k][1]) < 2.4) return { label: '🔔  Ring: ' + HOMES[k], run: () => ringAt(k) }; return null; });
  C.menuExtras.push(() => ({ label: '👥  People', run: PP.app }));
};
})();
