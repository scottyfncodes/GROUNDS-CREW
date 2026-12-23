# GROUNDS CREW

A cozy baseball groundskeeping game. You are the head groundskeeper of Cloverfield Park: mow,
drag, rake and chalk it with your own hands beside a tiny crew, turn up lost things in the grass, then open the gates
and see it played on.

Mobile-first (iPhone Safari, portrait), installable as a PWA, works offline after the first visit.
GROUNDS CREW by HaveAnApp.

## Run it

It is a static site with no build step and no dependencies.

```sh
npm start          # python3 -m http.server 5173, then open http://localhost:5173
npm test           # headless simulation tests (node --test)
node tools/playtest/season.mjs   # plays a season through the UI (needs Playwright and npm start); DAYS=, SHOTS=
node tools/playtest/perf.mjs     # frame cost on the busiest scenes
```

## How it is put together

| File | Job |
|---|---|
| `src/geometry.js` | The ballpark in feet: regions, work areas, chalk paths, the shed, fielding positions |
| `src/surface.js` | Field state grids (grass, cut direction, dirt, chalk), the tools that change them, the shader, wear, save packing |
| `src/routes.js` | Route planning: mower passes for each pattern, drag arcs, rake and chalk paths |
| `src/sim.js` | Fixed-step simulation: worker state machines, job and equipment ownership, economy, day loop, onboarding |
| `src/hand.js` | The hand tools you work yourself: drag mat, rake, reel mower, chalker |
| `src/song.js` | The groove (steady work plays a tune and earns tips) and the seventh-inning stretch |
| `src/finds.js`, `src/keepsakes.js` | The lost and found: 24 finds, four sets and their gifts; and how they, Biscuit and the lights are drawn |
| `src/gameday.js` | The evening: crew clears, fans walk in, dusk, towers, crowd, a few scripted plays, fireworks, the day summary |
| `src/design.js` | Outfield designs: the 8 ft drawing grid in two tones, stamps, lettering, undo, save packing and share codes |
| `src/postcard.js` | The postcard of the night's field (or the daily blimp's), with the drawing's name and code, shared or saved |
| `src/season.js` | The 12-game season: tonight's opponent and card, whether the field meets it, the league table |
| `src/render.js` | Oblique camera and the director that frames the work, scenery, decor, depth sort, particles, four lighting states |
| `src/sprites.js` | Pixel people and machines drawn from the simulation state |
| `src/ui.js`, `src/input.js` | The HUD and sheets; tap, pan, pinch, double-tap |
| `src/audio.js` | Recorded ambience and one-shots (Ogg, MP3 for Safari) plus synthesised engine, reel, rake, crowd and an organ stinger library |
| `src/save.js` | Versioned localStorage save; an unreadable save is set aside, never trusted |
| `sw.js` | Offline support (network first, cache as fallback) |

The art direction and the integration contract are in [`docs/art-bible.md`](docs/art-bible.md).

Why no Phaser or bundler: the game is one canvas with a custom surface shader and about fifteen small modules.
A framework would add a megabyte and a build step without drawing a single stripe better.

## The hook: draw it, mow it, show it

From day 2 you can draw your own design for the outfield on an 8 ft grid (64 by 38 squares, 1,308 of them on grass),
or start from one of ten stamps. Drive it in yourself in one pass up and down the lanes: the deck lays the drawing's
squares dark and the rest light as you go, the way logos are mown into real outfields. Or hand it to the crew, who mow
a light ground and then go back over the drawing. On game night the Cloverfield blimp goes up and the broadcast shows
your field with a star rating, and the summary gives you a postcard of the field from above to save or share.

The drawing table has four tabs:

- **Draw:** dark, cross-cut (a second tone, mown across the lanes, halfway between light and dark) or erase, in a Fine,
  Medium or Broad brush. Pinch or use − and + to zoom in up to 6×. Undo sits in the bottom row under your thumb and
  takes back the last 40 strokes or stamps. A second finger on the pad cancels the stroke it interrupted.
- **Stamps:** ten free ones, fifteen more in three packs from the shed, and a letter kit (up to eight letters, as big as
  the outfield allows).
- **Saved:** a sketchbook of named drawings (three to start, up to nineteen).
- **Share:** copy the drawing as a short code (`GCD1.` and a few dozen to a few hundred characters), or paste a
  friend's code to mow theirs. A code is checked character by character, then by size, checksum and shape. Anything
  that is not exactly a drawing is turned away with one quiet line. The postcard prints the drawing's name, its code
  and the game's address.

## The daily blimp

**Today's blimp** on the title screen opens a fresh field with no season, no clock running and no purse. It shows the
day's prompt ("Something with wings"). Draw it, have it mown, and get the postcard. The prompt and the field's wear
come from the calendar date, so everyone gets the same ones that day. The result (who mowed it, how long it took, how
true it came out) is kept with a streak and a best, apart from the park's save. The park save is never touched, except
that drawings saved to the sketchbook from the daily are kept there.

## The season

Each in-game day is one home game in a 12-game season against five rival clubs. The day runs on a clock from 8 AM:
the light moves from morning to golden hour, and the gates open by themselves at the card's time (6 PM, or 1 PM for a
day game). Two groundskeepers can't do everything before then, so you are the extra pair of hands: drive the mower
yourself, or lay a few stripes and **Park it** for the crew to finish in your pattern. Each morning says plainly whether
today's work fits before the gates, and each job says how long it takes; on most days something has to give, and a
clean drive plus a smart order of jobs is what finishes everything. On a day with time to spare, a ready field opened
early earns a little more.

Every night after the first has a card, dealt so the same one never comes twice running: a pattern the visiting
manager wants, a drawing for the blimp, TV cameras that want hand-cut stripes, a day game after a cool night (just the
worn patches to touch up), a heat wave (water the outfield or it browns), a doubleheader with two hours between
games to touch up the worn patches, a visiting team that wants the infield grass left long, a team photo, an inspector, the band, a scout, Kids' Day,
Fireworks Night and the rivalry game. Each card says what your hands-on job is that day. Meeting it pays at the gate.

Each card also decides which jobs matter tonight: one or two count double (the TV cameras only see the outfield, the
inspector checks the mound and the lines, Kids' Day is all about the chalk) and one barely counts. Which job to leave
is your call; if you want a hint, **Ask Gus** on the Tasks sheet. What last night's game did shows up in the morning too: a night of baserunning tears
up the skin, a blowout wears the outfield, a quiet game leaves the chalk mostly whole. So the worst corner of the field,
and the job worth leaving, changes from day to day.

Checkerboard and Diamonds cross the outfield twice, so they are locked on the outfield until you buy the Better Mower.
The old red rider stays in the yard once the green one arrives, so from then on two mowers can run at once: drive one
direction of a Checkerboard or Diamonds yourself and **Split it** with a groundskeeper on the red mower, who takes the
other direction. A big request met that way is the best-paying night of its week.

## The long arc

The purse has something worth saving for across three seasons (`UPGRADES` in `src/config.js`, about 14,000 in all):
charm (bunting, flowers, ivy), equipment (Pattern Book, drag mat, infield tarp, the Better Mower, sprinklers, a line
machine), the crew (Pearl joins; each groundskeeper can be trained, then mastered) and the park itself, in three tiers
that each fill more seats and pay a bigger gate: outfield bleachers, a video scoreboard, and an upper deck. The tarp
keeps a rain day's infield dry, the sprinklers water a heat wave on their own, and the line machine chalks twice as fast.

Once the park is built, the shed's **drawing table** keeps selling cosmetics, with no effect on pay or stars: the
cross-cut tone, three stamp packs, the letter kit, more sketchbook pages and four postcard frames (ticket stub, night
game, pennants and gold), about 18,000 in all.

Every groundskeeper has a specialty (Gus mows, Frankie drags, Pearl chalks): quicker at it from the start, and quicker
again with training and mastery. Tap one for their specialty, level and story, which grows a line at a time.

Each season changes something: a new club joins (the Rams in season two, the Comets in three), the rival changes, the
league gets tougher, new cards are dealt (the Home Run Derby, Old-Timers' Day, the All-Star night) and every bonus pays
more. Finish in the top two and the season ends with a best-of-three home series; win it and the title is yours for good.

**Save codes.** Settings → Save code copies this morning's park as text (progress, not today's grass); **Load a code**
on another device checks the code by loading it into a park of its own before it replaces anything.

## The night reacts to the field

The visitors bat first, on the field you prepared. Every part of the field has a play it makes when it is kept and one
it makes when it is left: true hops and a double play on dragged dirt, a bad hop over the shortstop on dirt nobody
dragged, a strikeout off a freshly raked mound or a wild pitch from a pitcher slipping in the hole, a close call settled
by fresh chalk or argued over on faded chalk. A part left undone costs a run. Then, at the seventh-inning stretch, the
Clovers come to bat, and the parts you kept help them: a true hop through trimmed grass, a ball that runs on the fresh-cut
outfield to the wall, a squeeze bunt that dies on smooth dirt, a liner that kicks up fresh chalk. Every night has at
least one Clovers moment, and a night to remember has its home run. The plays (`src/plays.js`) are picked up front from
the seed and the field at the gates, so skipping the game pays exactly what watching it does. The captions call out your
stripes, your drawing or the pattern you cut, and the summary's "What your field did tonight" ties the plays to the jobs
done and left. A job skipped that held up makes no play, but the summary still names it.

The blimp gives two stars to a good night (an 85% field with nothing that counts double tonight plainly left) and three
to a night worth remembering: a showpiece on a near-perfect field. A hand-cut outfield is judged on its stripes. True
lines (90%+) lift the blimp's reading and add to the craftsmanship pay, and the broadcast and the crowd say so. Wobbly
lines (under 85%) cap the night at two stars and take a little off the craft. How good the field looks raises the
Clovers' chance of winning; finish first and a pennant banner goes up on the outfield wall for good.

## Testing hooks

`window.__game` exposes `state`, `day`, `bucks`, `stats` (grass, dirt, lines, field, stripes), `clock` (minutes, gate,
light), `crew` (what each groundskeeper is doing), `drive`, `hand` and `test` (`assign`, `advance`, `clockTo`,
`finishAll`, `skipGame`, `drive.*`) for automated play and captures; `exportCode()` and `importCode(text)` drive save codes.
`/?daily` opens the daily blimp directly.
