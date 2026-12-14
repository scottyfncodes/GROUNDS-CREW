// The night's plays come from the field. Every part of the field has a play it makes when it is kept well and one it
// makes when it is left: true hops and a double play on dragged dirt, a bad hop on dirt nobody dragged. The night is
// picked up front from the seed and the field at the gates, so skipping the game pays exactly what watching it does.
// The Clovers take the field and the visitors bat: a part of the field left undone costs a run on the board.

import { PLAYS_NIGHT } from './config.js';

const P = PLAYS_NIGHT;
const look = (s) => (s.kind === 'design' ? `the ${s.name}` : s.kind === 'pattern' ? `the ${s.name}` : s.kind === 'hand' ? 'your hand-cut stripes' : 'the fresh-cut stripes');

/**
 * The play book. `area` is the part of the field that makes the play; `good` plays come from a part kept at PLAYS_NIGHT.GOOD
 * or better, the others from a part left under PLAYS_NIGHT.BAD. `on` is who is on base when the play starts, `anim` how the
 * game night shows it, `runs` what it puts on the visitors' side of the board. `set` and `say` are the captions,
 * `story` the line on the summary that ties the play to the job.
 */
export const PLAY_BOOK = [
  { id: 'of-true', area: 'outfield', good: true, on: [2], anim: 'hit', spot: [-30, 250], fielder: 'CF', bases: 1, adv: 1, runs: 0,
    set: () => 'Runner on second.', say: (s) => `A liner skips true across ${look(s)}. Cut off on one hop: the runner holds at third.`,
    story: (s) => `${s.kind === 'hand' ? 'Your hand-cut outfield' : s.kind === 'design' ? `The outfield, ${s.name} and all,` : 'The fresh-cut outfield'} played true: a liner held to a single.` },
  { id: 'of-catch', area: 'outfield', good: true, on: [], anim: 'fly', spot: [10, 330], fielder: 'CF', runs: 0,
    say: (s) => `Deep to center, over ${look(s)}… caught at the wall.`, story: (s) => `A long fly came down over ${look(s)}, and the catch made the blimp shot.` },
  { id: 'of-dies', area: 'outfield', good: false, on: [2], anim: 'hit', spot: [-120, 220], fielder: 'LF', bases: 2, adv: 2, runs: 1,
    set: () => 'Runner on second.', say: () => 'A single dies in the long outfield grass. The run scores and the batter takes second.',
    story: () => 'The outfield went uncut: a single died in the long grass and became a double, and a run.' },
  { id: 'inf-clean', area: 'infield', good: true, on: [], anim: 'ground', fielder: '2B', runs: 0,
    say: () => 'A grounder through the trimmed infield grass. Clean pick at second, out at first.', story: () => 'The trimmed infield grass gave a clean pick at second.' },
  { id: 'inf-dies', area: 'infield', good: false, on: [3], anim: 'hit', spot: [-34, 52], fielder: '3B', bases: 1, adv: 1, runs: 1,
    set: () => 'Runner on third.', say: () => 'A slow roller dies in the long infield grass. Infield hit, and the run scores.',
    story: () => 'The infield grass went uncut: a roller died in it for a hit and a run.' },
  { id: 'foul-catch', area: 'foul', good: true, on: [], anim: 'fly', spot: [-92, 40], fielder: '3B', runs: 0,
    say: () => 'Pop foul by the stands… caught on the fresh-cut foul grass.', story: () => 'A pop foul by the stands was caught on the fresh-cut foul grass.' },
  { id: 'foul-lost', area: 'foul', good: false, on: [2], anim: 'hit', spot: [-112, 205], fielder: 'LF', bases: 1, adv: 2, runs: 1, pre: 'drop', dropAt: [-92, 40],
    set: () => 'Runner on second.', say: () => 'A pop foul drops in the long foul grass. Next pitch: a single, and the run scores.',
    story: () => 'The foul grass went uncut: a pop foul dropped in it, and the batter singled in a run.' },
  { id: 'skin-dp', area: 'skin', good: true, on: [1], anim: 'dp', runs: 0,
    set: () => 'Runner on first.', say: () => 'Smooth dirt, true hop. Short to second to first: double play!', story: () => 'Dragged dirt, true hops: a double play.' },
  { id: 'skin-hop', area: 'skin', good: false, on: [2], anim: 'hit', spot: [-112, 205], fielder: 'LF', bases: 1, adv: 2, runs: 1, hop: true,
    set: () => 'Runner on second.', say: () => 'A bad hop off the rough dirt, over the shortstop. Base hit, and the run scores.',
    story: () => 'The infield dirt went undragged: a bad hop off it went for a hit and a run.' },
  { id: 'mound-k', area: 'mound', good: true, on: [], anim: 'k', runs: 0,
    say: () => 'Fresh mound, sure footing. Strike three, looking.', story: () => 'A freshly raked mound: sure footing and a strikeout.' },
  { id: 'mound-slip', area: 'mound', good: false, on: [3], anim: 'wild', runs: 1,
    set: () => 'Runner on third.', say: () => 'The pitcher slips in the dug-out mound. Wild pitch, and the run scores.',
    story: () => 'The mound went unraked: the pitcher slipped in the hole, a wild pitch, and a run.' },
  { id: 'line-crisp', area: 'lines', good: true, on: [], anim: 'linefoul', runs: 0,
    say: () => 'Hard down the line, just foul. The fresh chalk settles it, and he strikes out.', story: () => 'Fresh chalk settled a close call down the line.' },
  { id: 'line-faded', area: 'lines', good: false, on: [1], anim: 'hit', spot: [-128, 118], fielder: 'LF', bases: 2, adv: 3, runs: 1,
    set: () => 'Runner on first.', say: () => 'Down the line on faded chalk: fair or foul? Called fair. A double, a run, and an argument.',
    story: () => 'Faded chalk: a ball down the line was called fair after an argument, and a run scored.' },
  // when the field is only middling there is still a ball game
  { id: 'k', area: null, good: null, on: [], anim: 'k', runs: 0, say: () => 'Swing and a miss. Strike three.' },
  { id: 'fly', area: null, good: null, on: [], anim: 'fly', spot: [-140, 250], fielder: 'LF', runs: 0, say: () => 'Lifted to left… caught. One away.' },
  { id: 'ground', area: null, good: null, on: [], anim: 'ground', fielder: 'SS', runs: 0, say: () => 'Grounder to short. Out at first.' },
];
const BOOK = Object.fromEntries(PLAY_BOOK.map((p) => [p.id, p]));

/**
 * Tonight's plays. `f` is the field at the gates: `areas` (each part's condition, `lines` included), the card's double parts
 * `x2`, and `show` (what is in the outfield: { kind: 'design' | 'pattern' | 'hand' | 'crew', name }). Every part left
 * under BAD makes its play (worst first: the job left is the play you see), then the parts that count double tonight, then
 * the outfield's showpiece, then the best-kept parts, then an ordinary ball game. Returns play ids in the order they are played.
 */
export function pickPlays(f, rng, n = P.COUNT[0] + Math.floor(rng() * (P.COUNT[1] - P.COUNT[0] + 1))) {
  const v = (a) => (a === 'lines' ? f.areas.lines : f.areas[a]), parts = ['outfield', 'infield', 'foul', 'skin', 'mound', 'lines'];
  const play = (a) => PLAY_BOOK.find((p) => p.area === a && p.good === (v(a) >= P.GOOD) && (p.good || v(a) < P.BAD) && !(a === 'outfield' && p.id === 'of-catch'));
  const bad = parts.filter((a) => v(a) < P.BAD).sort((a, b) => v(a) - v(b)).slice(0, P.BAD_MAX).map((a) => play(a).id);
  const out = [...bad], add = (id) => { if (id && !out.includes(id) && out.length < n) out.push(id); };
  for (const a of f.x2 || []) { const p = play(a); if (p) add(p.id); }
  if (f.show && f.show.kind !== 'crew' && v('outfield') >= P.GOOD) add(out.includes('of-true') ? 'of-catch' : 'of-true');
  for (const a of parts.slice().sort((a, b) => v(b) - v(a))) { const p = play(a); if (p) add(p.id); }
  const fill = ['k', 'fly', 'ground']; let i = Math.floor(rng() * fill.length); while (out.length < n) out.push(fill[i++ % fill.length]);
  // the order a ball game takes: the first play stays where the field put it (the job left, when there is one); the rest shuffle
  const rest = out.slice(1); for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  return [out[0], ...rest].slice(0, n);
}
export const playOf = (id) => BOOK[id];

/** The summary's line for a job skipped today that cost nothing: the part is between BAD and HELD, so it made no play. */
export const HELD_LINE = {
  outfield: 'The outfield could have used a cut. It held up: nothing died in the grass tonight.',
  infield: 'The infield grass could have used a cut. It held up: nothing died in it tonight.',
  foul: 'The foul grass could have used a cut. Nothing landed in it tonight.',
  skin: 'The dirt could have used a drag. It held up: no bad hops tonight.',
  mound: 'The mound could have used a rake. It held: no slips tonight.',
  lines: 'The chalk could have used a fresh coat. No close calls on the lines tonight.',
};
/** The worst-kept part that was skipped but held up (BAD to HELD), or null. `areas` includes `lines`. */
export function heldPart(areas) {
  const held = Object.keys(HELD_LINE).filter((a) => areas[a] >= P.BAD && areas[a] < P.HELD).sort((a, b) => areas[a] - areas[b]);
  return held[0] || null;
}
