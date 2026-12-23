// The song in the grass. Good, steady work plays "Take Me Out to the Ball Game" (Von Tilzer and Norworth, 1908, public
// domain) a note at a time, so a well-mown lane is a phrase of it. The same tune is what the crowd sings at the
// seventh-inning stretch, where the crew drags the infield and you keep the beat.

/** The chorus in phrases of MIDI notes. */
export const SONG = [
  [60, 72, 69, 67, 64, 67, 62],            // Take me out to the ball game
  [60, 72, 69, 67, 64, 67],                // Take me out to the crowd
  [69, 68, 69, 64, 65, 67, 69, 65, 62],    // Buy me some peanuts and Cracker Jack
  [69, 69, 69, 71, 72, 74, 71, 69, 67],    // I don't care if I never get back
  [60, 72, 69, 67, 64, 67, 62, 62],        // Let me root, root, root for the home team
  [60, 62, 64, 65, 67, 69],                // If they don't win it's a shame
  [69, 71, 72, 72, 72, 71, 69, 67],        // For it's one, two, three strikes, you're out
  [66, 67, 69, 71, 72],                    // At the old ball game
];
export const NOTES = SONG.flat();
const ENDS = (() => { let n = 0; return new Set(SONG.map((p) => (n += p.length) - 1)); })();

/**
 * The groove. `v` (0..1) fills while the tool is doing real work, waits out a turn, then ebbs away gently: nothing is ever
 * taken from you. Each stretch of work plays the next note; a phrase finished in the groove leaves a tip.
 */
export const GROOVE = { FULL: 15, HOLD: 3.2, EBB: 14, NOTE: 0.46, STEPS: [0.22, 0.5, 0.82], TIPS: [0, 1, 1, 2] };
export class Groove {
  constructor() { this.v = 0; this.hold = 0; this.beat = 0; this.i = 0; }
  /** 0 to 3: how deep in the groove you are. */
  get level() { return GROOVE.STEPS.filter((s) => this.v >= s).length; }
  /** `rate`: how much work the tool is doing against the most it could (0..1). Returns the note played, if one was. */
  step(rate, dt) {
    const r = Math.min(1.2, rate), was = this.level;
    if (r > 0.2) { this.v = Math.min(1, this.v + (r * dt) / GROOVE.FULL); this.hold = GROOVE.HOLD; }
    else if ((this.hold -= dt) <= 0) this.v = Math.max(0, this.v - dt / GROOVE.EBB);
    this.beat += r * dt; const up = this.level > was ? this.level : 0;
    if (this.beat < GROOVE.NOTE) return up ? { up, note: null, tip: 0 } : null;
    this.beat -= GROOVE.NOTE; const k = this.i++ % NOTES.length, end = ENDS.has(k);
    return { up, note: NOTES[k], end, tip: end ? GROOVE.TIPS[this.level] : 0, level: this.level };
  }
}

/** The most the tip jar takes in a day: a nice extra, never the point. */
export const TIP_CAP = 30;

/** What the crowd sings at the stretch: [word, midi note, beats]. A different verse each night, three beats to the bar. */
export const VERSES = [
  [['Take', 60, 2], ['me', 72, 1], ['out', 69, 1], ['to', 67, 1], ['the', 64, 1], ['ball', 67, 3], ['game', 62, 3], ['Take', 60, 2], ['me', 72, 1], ['out', 69, 1], ['to', 67, 1], ['the', 64, 1], ['crowd', 67, 4]],
  [['Let', 60, 2], ['me', 72, 1], ['root', 69, 1], ['root', 67, 1], ['root', 64, 1], ['for', 67, 2], ['the', 62, 1], ['home', 62, 1], ['team', 62, 2], ['If', 60, 2], ['they', 62, 1], ['don’t', 64, 1], ['win', 65, 1], ['it’s a', 67, 1], ['shame', 69, 4]],
  [['For', 69, 1], ['it’s', 71, 1], ['one', 72, 3], ['two', 72, 3], ['three', 72, 1], ['strikes', 71, 1], ['you’re', 69, 1], ['out', 67, 3], ['at the', 66, 1], ['old', 67, 1], ['ball', 69, 1], ['game', 72, 4]],
];
/** The stretch: seconds to a beat, the count-in, and how close a tap must be. */
export const STRETCH = { BEAT: 0.36, LEAD: 3, GREAT: 0.1, GOOD: 0.2, TIP: 20 };
/** A verse as taps: when each word lands, in seconds from the start of the stretch. */
export function verseBeats(n) { let t = STRETCH.LEAD; return VERSES[n % VERSES.length].map(([word, note, beats]) => { const b = { t, word, note, dur: beats * STRETCH.BEAT, hit: null }; t += beats * STRETCH.BEAT; return b; }); }
