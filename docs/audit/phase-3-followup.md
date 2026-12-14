# Phase 3 follow-up: skill counts, the crew counts, and the Clovers bat

Phase 3 gave perfect, person-like and clumsy drivers the same stars on every day. Now the stripes you cut change the
stars and the pay, a crew-only player who plans gets two stars on most nights, and both teams bat.

Numbers come from the same headless harness, seed 1948, two groundskeepers, all 12 days of season one:
- **Best order:** the best crew order from the Phase 3 search.
- **List order:** drag › chalk › mow › rake.
- **Crew only:** no driving. Its "best" is the order a sensible player would choose from tonight's card: jobs that count
  double first, jobs that barely count last.

## 1. Driving skill changes the result

The three drivers cut stripes this true, all with about 97–100% of the outfield cut by hand:

| Driver | Trueness |
|---|---|
| Perfect | 94% |
| Person-like | 91% |
| Clumsy | 80% |

**Stars.** The blimp reads a hand-cut outfield through its stripes (`STARS` in `config.js`):
- **True lines lift the reading.** Each point of trueness above 85% adds a quarter of a point of field, times your share
  of the cut. Perfect gets +2.25, person-like +1.5.
- **Wobbly lines cap the night at two stars.** That means under 85% true, however good the rest of the field is.
- **The cap is never a penalty below the field.** A wobbly cut on an 86% field still gets two stars, like the crew's cut.
- **Patch work is not stripes.** On touch-up days (the day game and the doubleheader) there are no stripes to judge, so
  this rule doesn't apply.

**Craftsmanship pay.** Your stripes feed it directly, and the separate "Cut by hand" row is gone:
- **True lines add up to +40** (`HAND_BONUS`): 95% true across the whole cut earns all of it.
- **85% true adds nothing, and under 85% costs up to 20.**
- **The row names the stripes:** "Craftsmanship · field 100%, your stripes 91% true".

**The night shows it:**
- **Broadcast:** under the stars, the blimp's lower third reads "Ruler-straight, every stripe. The crowd sees it too.",
  "Nearly true, stripe to stripe." or "The stripes wander a little tonight."
- **Crowd:** it cheers and claps harder for true stripes, and goes quieter, with a low note, for wobbly ones.
- **Summary:** it gets a stripes line: "Your stripes ran 91% true: ruler-straight from the blimp, and the booth said so." It
  gets a green dot, brass for nearly true, or brick for "Your stripes wandered (80% true). The booth noticed, and so did
  the crowd."

## 2. The star table (best order / list order)

| Day | Card | Perfect | Person-like | Clumsy | Crew only |
|---|---|---|---|---|---|
| 1 | plain | 2 / 2 | 2 / 2 | 2 / 2 | 1 / 1 |
| 2 | drawing day | **3 / 3** | **3** / 2 | **3** / 2 | 2 / 2 |
| 3 | pattern | **3 / 3** | **3 / 3** | 2 / 2 | 2 / 2 |
| 4 | TV | **3** / 2 | **3** / 2 | 2 / 2 | 2 / 1 |
| 5 | day game | 2 / 2 | 2 / 2 | 2 / 2 | 2 / 2 |
| 6 | fireworks | **3 / 3** | **3** / 2 | 2 / 2 | 2 / 2 |
| 7 | inspector | **3** / 1 | **3** / 1 | 2 / 1 | 2 / 1 |
| 8 | doubleheader (game two) | 2 / 1 | 2 / 1 | 2 / 1 | 1 / 1 |
| 9 | early gates | 2 / 2 | 2 / 2 | 2 / 2 | 1 / 1 |
| 10 | scout | **3** / 2 | 2 / 2 | 2 / 2 | 1 / 1 |
| 11 | rivalry | **3 / 3** | **3** / 2 | 2 / 2 | 1 / 1 |
| 12 | fireworks | **3** / 2 | **3** / 2 | 2 / 2 | 2 / 1 |
| **Stars, all 12 days** | | **32 / 26** | **31 / 23** | **25 / 22** | **19 / 16** |
| Three-star nights | | 8 / 4 | 7 / 1 | 1 / 0 | 0 / 0 |
| Season pay | | 3,720 / 3,270 | 3,370 / 2,895 | 2,665 / 2,385 | 2,015 / 1,770 |

Against your targets:
- **Perfect vs clumsy:** perfect earns 7 more stars than clumsy in the best order and 4 more in list order. The target
  was at least 3. The gap between them in season pay is about 1,000.
- **Clumsy vs crew only:** clumsy never falls below crew only, on any day, in either order. Its only one-star nights
  are day 7 in list order, where the inspector's double-count mound was left, and game two of the doubleheader in list
  order. Crew only gets one star on those nights too.
- **True lines on a decent order:** they earn a third star. Perfect gets four in list order, on days 2, 3, 6 and 11.
- **Where one in three now lands:** a person-like driver gets 7 of 12 in the best order and 1 of 12 in list order. That
  is about one in three for a decent order between the two. In the Phase 3 table, the best order gave 4 of 12 to every
  driver alike.

## 3. Crew only is a valid way to play

Two stars now needs an 85% field (it was 88%) with nothing that counts double tonight plainly left (under 70%). One star
means something was plainly neglected: the field under 85%, or a double-count part under 70%.

A crew-only player who hands out jobs by the card gets **two stars on 7 of the 11 ordinary nights**. The four one-star
nights each leave something that counts plainly undone:

| Day | Field | What was left |
|---|---|---|
| 1 | 72% | Every part is worn on the first morning |
| 9 | 79% | Early gates: infield 35, dirt 37 |
| 10 | 82% | Scout: mound 0, lines 44 |
| 11 | 84.5% | Rivalry: lines 41 |

The order still matters for the crew. List order gets two stars on 4 nights, against 7 by the card.

## 4. Both teams bat

The visitors bat first, and the parts you left make their plays, as in Phase 3. At the seventh-inning stretch the
Clovers jog in, the visitors take the field, and the Clovers come to bat. The parts you kept give them their moments:

| Part kept (95%+) | The Clovers' play |
|---|---|
| Infield grass | A true hop through the trimmed grass, past a diving shortstop. Base hit, a run. |
| Outfield | Into the gap, and it runs on your stripes (or the drawing, or the pattern) to the wall. A double, a run. |
| Dirt | Squeeze! The bunt dies right where they wanted it on the smooth dirt. A run. |
| Lines | Down the line, it kicks up fresh chalk. Fair: a double, a run. |
| *(a three-star night)* | Gone! Over the wall in left, and the whole park is on its feet. |

- **How many:** the Clovers bat once or twice, tonight's double-count parts first.
- **A cheer every night:** when the field gives them nothing, they still get the home run.
- **Sound:** Clovers runs bring the rally stinger and the crowd; visitor runs bring a groan.
- **Length:** a night is 5–7 plays.
- **Decided up front:** the game is still decided from the seed and the field. A test plays a night to the end and checks
  the board matches the skip.

## 5. The doubleheader

Both games reach two stars for a player who plans. Day 8, planned order (mow › rake › drag › chalk):

| Driver | Game one | Game two |
|---|---|---|
| Perfect | 93.2% · 2★ | 87.5% · 2★ |
| Person-like | 93.3% · 2★ | 87.2% · 2★ |
| Clumsy | 93.3% · 2★ | 86.8% · 2★ |
| Crew only | 88.4% · 2★ | 81.5% · 1★ |

Two changes did this:
- **Two stars at 85%.**
- **Touch-up days aren't judged on stripes.** Before that fix, the touch-up passes counted as wobbly stripes and capped
  game two.

In list order, both games stay at one star because the mound (0%) is left.

## 6. Gus's answer

Gus's answer will be saved for the day in the Phase 4 save migration, as you asked. It isn't in this PR.

## Screens (393 × 852, day 4, TV night, a real hand cut 91% true)

| Before | After |
|---|---|
| ![](phase-3-followup/before-01-blimp.jpg) | ![](phase-3-followup/after-01-blimp.jpg) |
| ![](phase-3-followup/before-04-summary.jpg) | ![](phase-3-followup/after-04-summary.jpg) |

New:
- [The seventh-inning stretch](phase-3-followup/after-02-stretch.jpg)
- [The Clovers' home run](phase-3-followup/after-03-clovers.jpg)

`npm test`: 52 of 52 pass. The four new tests cover:
- the star and craft rules for true, fair and wobbly stripes;
- one star for a double-count part left;
- both teams batting, with the Clovers after the visitors and watching equal to skipping;
- the broadcast and summary lines.

The console is clean. Frame cost against main, mean ms:

| Scene | This PR | Main |
|---|---|---|
| Day, 3 crew working | 1.92 | 1.84 |
| Game night | 1.32 | 1.36 |
| Fireworks | 1.61 | 1.38 |

## Changed, though not asked for

- **Two stars at 85%** instead of 88%, plus the new rule that one star means a double-count part was plainly left.
  Without this, crew only could not reach two stars on most nights.
- **The `SHOWPIECE` star line (85% with a drawing or big pattern) is gone.** The new two-star line covers it.
- **Touch-up days are not judged on stripes.** Your patch passes were counting as wobbly stripes.
- **A wobbly cut now costs craftsmanship** (up to 20). Before, any hand cut added to the pay.
- **The visitors get 4–5 at-bats** (was 5–6). The Clovers' 1–2 make up the difference. Game one of a doubleheader has
  2 + 1.
- **The service-worker cache is now v11.**

## Not done, or not as good as it should be

- **Three-star nights for a good driver in the best order rose from 4 to 7 of 12.** Giving true stripes a third star on
  a decent order pushes nearly every best-order day over the line. I kept your new ask over the old one-in-three target.
- **The Clovers can still lose on a three-star night** (the screens show a 2–1 loss with a home run). The win chance is
  still 30% plus 45% of the field.
- **The Clovers bat only after the stretch,** not every inning. Swapping nine fielders takes about 5 s, so the night
  swaps once.
- **Crew-only day 11 misses two stars by half a point.** It leaves the lines at 41%, so I left the line where it is.
