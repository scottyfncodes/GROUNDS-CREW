// The lost and found: sixty years of small things under the grass and in the dirt. A few lie somewhere on the field each
// day, hidden until the grass over them is cut or the dirt is dragged; then they glint, and are yours to pick up. A set
// made whole changes the park for good. Pure data and dealing: no DOM, and the same seed and day deal the same things.

import { mulberry } from './rng.js';
import { region, RG } from './geometry.js';

/** The four sets. `gift` is what comes to the park to stay. */
export const SETS = [
  { id: 'grass', name: 'Left in the grass', gift: 'biscuit', giftName: 'Biscuit', gives: 'Somebody wants that tennis ball back.', done: 'Biscuit, a stray with one good ear, followed the tennis ball home. Biscuit lives here now, and has a nose for lost things.' },
  { id: 'stands', name: 'From the stands', gift: 'lights', giftName: 'String lights', gives: 'The regulars are planning something for the grandstand.', done: 'The regulars got their things back and strung lights along the grandstand to say thanks.' },
  { id: 'dirt', name: 'Under the dirt', gift: 'gnome', giftName: 'The gnome', gives: 'Gus swears something is watching the infield.', done: 'With the last piece out of the dirt, a garden gnome turned up by the shed gate. Nobody will say who put it there.' },
  { id: 'old', name: 'Cloverfield, 1948', gift: 'statue', giftName: 'The bronze', gives: 'The town remembers its first season. Older things turn up from day 5.', done: 'The town cast a bronze of the first groundskeeper and stood it beside the scoreboard.' },
];

/** Each thing: its set, where it lies, a line about it, and its picture (10 by 10 pixels, the letters in INK). */
export const FINDS = [
  { id: 'clover', set: 'grass', name: 'Four-leaf clover', line: 'In a park called Cloverfield, it was only a matter of time.', art: ['..........', '..gg..gg..', '.gGgggGgg.', '.gggGGggg.', '..ggGGgg..', '.gggGGggg.', '.gGgggGgg.', '..ggG.gg..', '....GG....', '.....GG...'] },
  { id: 'tennis', set: 'grass', name: 'Chewed tennis ball', line: 'Still damp. Somebody loves this ball.', art: ['..........', '...llll...', '..lwllll..', '.lwllllwl.', '.lwllllwl.', '.lwllllwl.', '.llwllwll.', '..llllLL..', '...LLLL...', '..........'] },
  { id: 'mitten', set: 'grass', name: 'One small mitten', line: 'April baseball. The other hand must be freezing.', art: ['....rrr...', '...rrrrr..', '...rrrrr..', '.rrrwrwr..', '.rrrrwrr..', '..rrwrwr..', '...rrrrr..', '...wwwww..', '...wrwrw..', '...wwwww..'] },
  { id: 'feather', set: 'grass', name: 'Swallow feather', line: 'They nest under the scoreboard every spring.', art: ['.......nn.', '.....nnsn.', '....nssnn.', '...nssnn..', '...nsnsn..', '..nsnnn...', '..nnsn....', '..nnn.....', '.k........', 'k.........'] },
  { id: 'key', set: 'grass', name: 'Little brass key', line: 'Fits nothing in the shed. Frankie has tried everything.', art: ['..........', '..bbb.....', '.bB.Bb....', '.b...b....', '.bB.Bb....', '..bbbB....', '.....bB...', '......bBb.', '.......bB.', '......bb..'] },
  { id: 'glove', set: 'grass', name: 'Kid’s fielding glove', line: '“PROPERTY OF ROSIE, AGE 8. IF FOUND, KEEP PRACTISING.”', art: ['...t.t....', '..tTtTt...', '..tTtTt.t.', '..tTtTttT.', '.ttttttTt.', '.tTttttt..', '.ttTTttt..', '..tttttT..', '..rrrrr...', '..........'] },
  { id: 'ticket', set: 'stands', name: 'Ticket stub', line: 'Section 4, row C. Best seat in the house, says Gus.', art: ['..........', '..........', '.oooooooo.', '.owwwwwoo.', '..wkkkwow.', '..wwwwwow.', '.owkkwwoo.', '.oooooooo.', '..........', '..........'] },
  { id: 'whistle', set: 'stands', name: 'Peanut man’s whistle', line: 'Two notes, and forty heads turn.', art: ['..........', '...yyy....', '..y...y...', '...yyy....', '.yyyyyyyy.', '.ywwyykky.', '.ywyyyyyy.', '.yyyyy....', '..yyy.....', '..........'] },
  { id: 'glasses', set: 'stands', name: 'Opera glasses', line: 'Somebody took the bleachers very seriously.', art: ['..........', '.bb....bb.', '.kk.bb.kk.', '.kkkbbkkk.', '.kkkbbkkk.', '.kkk..kkk.', 'bkkkbbkkkb', 'bssb..bssb', 'bssb..bssb', '.bb....bb.'] },
  { id: 'harmonica', set: 'stands', name: 'Harmonica', line: 'Key of C. It knows one song, and you know which.', art: ['..........', '..........', '.yyyyyyyy.', '.ywwwwwwy.', '.rkrkrkrk.', '.rkrkrkrk.', '.yyyyyyyy.', '.yYYYYYYy.', '..........', '..........'] },
  { id: 'pencil', set: 'stands', name: 'Scorer’s pencil', line: 'Worn to a stub. The last thing it wrote was a K.', art: ['.......pp.', '......ppp.', '.....yyp..', '....byy...', '...bbb....', '..bbB.....', '..bB......', '.wt.......', '.kw.......', '..........'] },
  { id: 'fan', set: 'stands', name: 'Paper fan', line: 'From the heat wave of ’74. It still smells of lemonade.', art: ['..........', '...rwrwr..', '..wrwrwrw.', '.rwrwrwrwr', '.wrwrwrwrw', '..wrwrwrw.', '...rwrwr..', '....twt...', '.....t....', '.....t....'] },
  { id: 'marble', set: 'dirt', name: 'Cat’s-eye marble', line: 'Rolled a long way from somebody’s pocket.', art: ['..........', '...ssss...', '..swwsss..', '.swwsgsss.', '.swssgsss.', '.ssssgssn.', '.sssgssnn.', '..ssssnn..', '...snnn...', '..........'] },
  { id: 'cap', set: 'dirt', name: 'Root beer cap', line: 'Hoskins Root Beer. The plant shut in 1961.', art: ['..........', '..r.rr.r..', '.rrrrrrrr.', '..rwwwwr..', '.rrwrrwrr.', '.rrwwwrrr.', '..rwrrwr..', '.rrrrrrrr.', '..r.rr.r..', '..........'] },
  { id: 'spike', set: 'dirt', name: 'Cleat spike', line: 'Somebody slid hard into second and left a tooth behind.', art: ['..........', '....yy....', '....yY....', '....yY....', '...yyYY...', '...ywYY...', '..yywYYY..', '.yyyyYYYY.', '..k.kk.k..', '..........'] },
  { id: 'penny', set: 'dirt', name: 'Lucky penny', line: 'Heads up. Pearl will not let anyone spend it.', art: ['..........', '...tttt...', '..toooTt..', '.tookkoTt.', '.tokkkoTt.', '.tookkoTt.', '.tokkkoTt.', '..tooTTt..', '...tttt...', '..........'] },
  { id: 'button', set: 'dirt', name: 'Umpire’s button', line: 'Popped off during a disagreement.', art: ['..........', '...nnnn...', '..nNNNNn..', '.nNwNNwNn.', '.nNNNNNNn.', '.nNNNNNNn.', '.nNwNNwNn.', '..nNNNNn..', '...nnnn...', '..........'] },
  { id: 'arrow', set: 'dirt', name: 'Stone arrowhead', line: 'This was somebody’s field long before it was ours.', art: ['....Y.....', '...yYY....', '...ywY....', '..yywYY...', '..ywyYY...', '.yyywYYY..', '.yywyYYY..', '.yy.yY.Y..', '....yY....', '...yyYY...'] },
  { id: 'program', set: 'old', name: 'Opening Day program', line: '“Cloverfield Park, May 1, 1948. Ten cents.”', art: ['.wwwwwww..', '.wrrrrrwW.', '.wrwwwrwW.', '.wrrrrrwW.', '.wwwwwwwW.', '.wnngnnwW.', '.wngggnwW.', '.wnngnnwW.', '.wwwwwwwW.', '..WWWWWWW.'] },
  { id: 'pin', set: 'old', name: 'Pennant pin, 1948', line: 'They finished fifth. They made the pins anyway.', art: ['..........', '.b........', '.brr......', '.brrrr....', '.brwwrrr..', '.brrrr....', '.brr......', '.b........', '.b........', '.b........'] },
  { id: 'baseball', set: 'old', name: 'The first home run', line: 'It landed in the clover past left field. Nobody ever found it. Until now.', art: ['..........', '...wwww...', '..wrwwrw..', '.wwrwwrww.', '.wrwwwwrw.', '.wrwwwwrw.', '.wwrwwrwW.', '..wrwwrW..', '...wWWW...', '..........'] },
  { id: 'photo', set: 'old', name: 'Team photograph', line: 'Nine players, one dog, and a groundskeeper squinting at the back.', art: ['..........', 'wwwwwwwwww', 'wYYYYYYYYw', 'wYkYkYkYYw', 'wYtYtYtYYw', 'wknknknkYw', 'wknknknktw', 'wYYYYYYYYw', 'wwwwwwwwww', '..........'] },
  { id: 'ring', set: 'old', name: 'A plain gold ring', line: 'Engraved: “Home by the seventh. M.”', art: ['....ww....', '...wssw...', '....ss....', '...bbbb...', '..b....B..', '.b......B.', '.b......B.', '.b......B.', '..b....B..', '...bBBB...'] },
  { id: 'bell', set: 'old', name: 'The groundskeeper’s bell', line: 'One ring for rain, two for lunch. Gus went quiet when he saw it.', art: ['....tt....', '....tt....', '....bb....', '...bwbB...', '..bwbbBB..', '..bwbbBB..', '..bbbbBB..', '.bbbbbbBB.', '....kk....', '..........'] },
];
export const BY_ID = Object.fromEntries(FINDS.map((f) => [f.id, f]));
/** The extra that turns up once you have everything else: worth a few bucks, never a gap in a set. */
export const FOUL_BALL = { id: 'foul', set: null, name: 'Foul ball', line: 'Another one for the bucket.', art: BY_ID.baseball.art };
export const findOf = (id) => BY_ID[id] || (id === 'foul' ? FOUL_BALL : null);

export const INK = { g: '#5f9a55', G: '#2f6b45', l: '#cfe06a', L: '#9fb84a', w: '#f7f3e8', W: '#cfc4a8', r: '#a4493d', n: '#2b3a55', N: '#4a5f86', s: '#a9d0e6', k: '#3a3532', b: '#d9a441', B: '#a87a2a', o: '#e08a4a', t: '#a8623f', T: '#7c4a30', y: '#b4b6b4', Y: '#83868a', p: '#e59a9a' };

/** What each find pays: something new, one more foul ball, and a set made whole. */
export const FIND_PAY = { fresh: 10, foul: 5, set: 100 };
/** Odds in the deal: the first set comes together in the first week or so; 1948 only begins to surface from day 5. */
const WEIGHT = { grass: 6, stands: 2.4, dirt: 2.4, old: 2 }, OLD_FROM = 5;
export const SPOTS_A_DAY = 3;

export const setDone = (found, id) => FINDS.every((f) => f.set !== id || found[f.id]);
export const setCount = (found, id) => FINDS.reduce((n, f) => n + (f.set === id && found[f.id] ? 1 : 0), 0);

/** Somewhere a thing could lie: outfield grass away from the wall, or the infield dirt. */
function place(rng, dirt) {
  for (let i = 0; i < 200; i++) {
    const x = dirt ? (rng() - 0.5) * 170 : (rng() - 0.5) * 420, y = dirt ? 30 + rng() * 120 : 150 + rng() * 215, r = region(x, y);
    if (dirt ? r === RG.SKIN : r === RG.OUTFIELD && region(x * 1.07, y * 1.07) === RG.OUTFIELD) return [Math.round(x), Math.round(y)];
  }
  return dirt ? [0, 140] : [0, 260];
}

/**
 * What lies on the field today. There is always something new while any set has a gap; the other spots are often new and
 * otherwise foul balls. The first morning's first find lies in the lane the mower rolls into.
 */
export function dealFinds(seed, day, found) {
  const rng = mulberry(seed * 13 + day * 7907 + 5), out = [];
  if (day === 1 && !found.clover) return [{ id: 'clover', x: -132, y: 222 }, { id: 'ticket', x: -60, y: 262 }, { id: 'cap', x: 34, y: 134 }].filter((s) => !found[s.id]).map((s) => ({ ...s, got: false }));
  for (let i = 0; i < SPOTS_A_DAY; i++) {
    const pool = FINDS.filter((f) => !found[f.id] && !out.some((o) => o.id === f.id) && (f.set !== 'old' || day >= OLD_FROM)), any = pool.length ? pool : FINDS.filter((f) => !found[f.id] && !out.some((o) => o.id === f.id));
    const roll = rng(), pick = rng(); let id = 'foul';
    if (any.length && (i === 0 || roll < 0.6)) { let w = pick * any.reduce((n, f) => n + WEIGHT[f.set], 0); id = any[any.length - 1].id; for (const f of any) if ((w -= WEIGHT[f.set]) <= 0) { id = f.id; break; } }
    const [x, y] = place(rng, id !== 'foul' && BY_ID[id].set === 'dirt'); out.push({ id, x, y, got: false });
  }
  return out;
}
