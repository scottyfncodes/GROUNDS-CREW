// The season: who is in town tonight, what tonight asks of the field, and the league table.
// Everything here is a pure function of the seed and the day, so a skipped evening and a watched one agree,
// and a reload gives the same schedule.

import { OPPONENTS, EVENTS, SEASON_GAMES, REQUESTABLE, PATTERNS, DAY, FIELD, NIGHT } from './config.js';
import { mulberry } from './rng.js';

/** Season number and game number (1-based) for a day. */
export const seasonOf = (day) => ({ n: Math.floor((day - 1) / SEASON_GAMES) + 1, game: ((day - 1) % SEASON_GAMES) + 1 });

const mix = (a, b) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return h >>> 0; };
/** Season one introduces the hands-on jobs in turn: a drawing to trace, a requested pattern, the full cut for TV, a quick touch-up. */
const INTRO = { 2: 'art', 3: 'pattern', 4: 'tv', 5: 'daygame' };
/** The free nights of a season are dealt from this deck: no card twice in a season, so never the same two nights running. */
const DECK = ['kids', 'rain', 'scout', 'rivalry', 'daygame', 'heat', 'tv', 'slow', 'double', 'photo', 'inspector', 'band', 'early', 'ace', 'art', 'pattern'];
const memo = new Map();
/** A season's dealt cards, in order, for its free nights. Every season gets a drawing, a touch-up day and a full-cut day. */
function dealt(seed, n) {
  const key = seed + ':s' + n; if (memo.has(key)) return memo.get(key);
  const used = n === 1 ? Object.values(INTRO) : [], deck = DECK.filter((e) => !used.includes(e));
  for (let i = deck.length - 1; i > 0; i--) { const j = mix(seed + n * 7919, i) % (i + 1); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  const slots = n === 1 ? 5 : SEASON_GAMES - 2, need = n === 1 ? [] : [['art'], ['daygame', 'double'], ['tv', 'pattern', 'heat', 'photo']];
  need.forEach((any, k) => { if (deck.slice(0, slots).some((e) => any.includes(e))) return; const from = deck.findIndex((e) => any.includes(e)), to = (mix(seed, n * 31 + k) % slots); [deck[from], deck[to]] = [deck[to], deck[from]]; });
  const out = deck.slice(0, slots);
  // a new season opens on fresh cards: none of the last season's final three, so the turn of the year never echoes
  if (n > 1) { const prev = dealt(seed, n - 1).slice(-3); for (let i = 0; i < 3; i++) if (prev.includes(out[i])) { const j = out.findIndex((e, k) => k >= 3 && !prev.includes(e)); if (j > 0) [out[i], out[j]] = [out[j], out[i]]; } }
  memo.set(key, out); return out;
}
/** The card for a day: fireworks at midseason and the finale, season one's introductions, otherwise the season's deal. */
function eventOf(seed, day) {
  if (day <= 1) return null; const { n, game } = seasonOf(day);
  if (game === 6 || game === SEASON_GAMES) return 'fireworks';
  if (n === 1 && INTRO[day]) return INTRO[day];
  const free = []; for (let g = 1; g <= SEASON_GAMES; g++) if (g !== 6 && g !== SEASON_GAMES && !(n === 1 && (g === 1 || INTRO[g]))) free.push(g);
  return dealt(seed, n)[free.indexOf(game)];
}

/**
 * Tonight's opponent and card. Day 1 has no card: the first evening is about learning the park. `request` is the cuts a
 * special request may ask for (a checkerboard only once the park can cut one in a day). `weights` is what each part of the
 * field counts for tonight, as a multiple of the usual: the card's double parts at FIELD.DOUBLE, its barely part at FIELD.LOW.
 */
export function tonight(seed, day, request = REQUESTABLE) {
  const { n, game } = seasonOf(day), opp = OPPONENTS[(day * 3 + n) % OPPONENTS.length], event = eventOf(seed, day), ev = event ? EVENTS[event] : {};
  const pattern = event === 'pattern' ? request[(mix(seed, day * 7) + day) % request.length] : null;
  const gate = ev.gate || DAY.GATE, guest = event === 'double' ? OPPONENTS[(day * 3 + n + 2) % OPPONENTS.length] : null;
  const big = !!(pattern && (PATTERNS.find((p) => p.id === pattern) || {}).big);
  const weights = {}; for (const k of ev.x2 || []) weights[k] = FIELD.DOUBLE; if (ev.low) weights[ev.low] = FIELD.LOW;
  return { day, season: n, game, opp, event, pattern, bonus: event ? (big && ev.bigBonus) || ev.bonus : 0, gate, hero: (big && ev.bigHero) || ev.hero || null, dayGame: !!ev.day, at: ev.at || null, guest, text: cardText(opp, event, pattern, guest), x2: ev.x2 || [], low: ev.low || null, weights };
}

const fit = (c, x) => Math.min(c.hi, Math.max(c.lo, c.base + c.per * x));
/**
 * How hard last night was on each part of the field, from what happened in the game (`night`: runs, hits, extra-base hits,
 * strikeouts, the margin) and the weather: factors on the overnight wear, and one line for the morning about the worst of it.
 * No game yet (the first morning) is an ordinary night.
 */
export function nightWear(night, seed, day) {
  const w = NIGHT.WEATHER, grow = w[0] + (w[1] - w[0]) * (mix(seed + 17, day * 13) % 1000) / 999;
  if (!night) return { skin: 1, mound: 1, spots: 1, chalk: 1, blowout: false, grow, note: null };
  const runners = night.hits + night.runs, f = { skin: fit(NIGHT.SKIN, runners), mound: fit(NIGHT.MOUND, night.ks), spots: fit(NIGHT.SPOTS, night.hits + night.xbh), chalk: fit(NIGHT.CHALK, runners), blowout: night.margin >= NIGHT.BLOWOUT, grow };
  const n = night.runs, notes = [
    [f.skin, `${n >= 10 ? 'A slugfest last night' : 'Runners all night'}: the base paths are torn up.`],
    [f.mound, `${night.ks} strikeouts last night: the mound and the batter's boxes are dug out.`],
    [f.spots + (f.blowout ? 0.4 : 0), f.blowout ? `Last night's blowout ran the outfielders ragged.` : 'The outfielders chased extra-base hits all night: their patches are worn.'],
    [f.chalk, 'A quiet game last night: the chalk mostly held.'],
  ];
  const top = notes.reduce((a, b) => (b[0] > a[0] ? b : a)); f.note = top[0] >= 1.25 ? top[1] : null; return f;
}

/** A clock time: 2:40 PM, or with `short` and on the hour, 6 PM. */
export const clockText = (m, short = false) => { const h = Math.floor(m / 60) % 24, mm = Math.floor(m % 60), h12 = ((h + 11) % 12) + 1; return `${h12}${mm || !short ? ':' + String(mm).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`; };

export function cardText(opp, event, pattern, guest) {
  const pn = pattern && PATTERNS.find((p) => p.id === pattern).name;
  switch (event) {
    case 'art': return `The blimp is up tonight for the ${opp.short} game. Draw something in the outfield.`;
    case 'pattern': return `The ${opp.short}' manager wants ${pn} in the outfield.`;
    case 'scout': return 'A big-league scout is in the stands. A perfect field doubles the craft bonus.';
    case 'rain': return 'Rain overnight soaked the infield. Drag it dry before the gates open.';
    case 'kids': return "Kids' Day: they love bright, crisp chalk lines.";
    case 'fireworks': return 'Fireworks Night: a full house stays for the show. Have the whole field at 90%.';
    case 'rivalry': return `Rivalry game with the ${opp.short}. Their manager checks every inch of the infield: grass, dirt and lines.`;
    case 'daygame': return 'Day game: the gates open at 1. A cool night, so the grass barely grew. Touch up the worn patches and have all the grass cut.';
    case 'heat': return 'Heat wave. Water the grass before the gates, or it browns by first pitch.';
    case 'tv': return 'On TV tonight. The cameras only see the outfield: they want rolled, hand-cut stripes.';
    case 'slow': return `The ${opp.short} want a slow infield. Leave the infield grass long tonight.`;
    case 'double': return `Doubleheader: an exhibition with the ${guest.short} at ${clockText(EVENTS.double.gate, true)}, then the ${opp.short} at ${clockText(EVENTS.double.gate + DAY.FIRST_GAME + DAY.BETWEEN, true)}, with two hours between to touch it up. Keep the field at 90%.`;
    case 'photo': return 'Team photo in the outfield at 2 PM. Have it cut by then.';
    case 'inspector': return 'The league inspector is in tonight. Every part of the field at 90% or better.';
    case 'band': return 'A marching band plays before the game, on the foul grass. Cut it, and chalk the lines.';
    case 'early': return 'Season-ticket night: the gates open early, at 4. Be ready.';
    case 'ace': return `The ${opp.short}' ace is pitching. Rake the mound and plate after 3, so they are fresh.`;
    default: return `The ${opp.name} are in town.`;
  }
}

/**
 * Whether the field meets tonight's card. `cond` is the field now; `patternDone` is how the outfield was last mown
 * today; `f` holds the day's facts: watered, hand (share and trueness), photo (outfield ready at 2), rakedAt (clock),
 * infieldCut (mown today), gateField (the field when the gates opened).
 */
export function cardMet(card, cond, patternDone, f = {}) {
  const a = cond.areas;
  switch (card.event) {
    case 'art': return patternDone.outfield === 'design' && a.outfield >= 0.97;
    case 'pattern': return patternDone.outfield === card.pattern && a.outfield >= 0.97;
    case 'rain': return a.skin >= 0.97;
    case 'kids': return cond.lines >= 0.97;
    case 'scout': return cond.field >= 0.95;
    case 'fireworks': return cond.field >= 0.9;
    case 'rivalry': return a.infield >= 0.97 && a.skin >= 0.97 && cond.lines >= 0.97;
    case 'daygame': return a.outfield >= 0.97 && a.infield >= 0.97 && a.foul >= 0.97;
    case 'heat': return f.watered >= 1;
    case 'tv': return a.outfield >= 0.97 && !!f.hand && f.hand.share >= 0.6 && f.hand.trueness >= 0.8;
    case 'slow': return !f.infieldCut && a.infield < 0.9;
    case 'double': case 'early': return (f.gateField ?? cond.field) >= 0.9;
    case 'photo': return !!f.photo;
    case 'inspector': return Object.keys(a).every((k) => a[k] >= 0.9) && cond.lines >= 0.9;
    case 'band': return a.foul >= 0.97 && cond.lines >= 0.97;
    case 'ace': return f.rakedAt != null && f.rakedAt >= card.at && a.mound >= 0.97;
    default: return false;
  }
}

/** The other clubs' records after `games` games, seeded so they never change once played. */
export function league(seed, season, games, clovers) {
  const teams = OPPONENTS.map((o, i) => { const r = mulberry(seed * 13 + season * 977 + i * 31); let w = 0; for (let g = 0; g < games; g++) if (r() < 0.32 + i * 0.045) w++; return { id: o.id, name: o.short, w, l: games - w }; });
  teams.push({ id: 'clovers', name: 'Clovers', w: clovers.w, l: clovers.l, us: true });
  return teams.sort((a, b) => b.w - a.w || a.l - b.l || (a.us ? -1 : b.us ? 1 : 0));
}
