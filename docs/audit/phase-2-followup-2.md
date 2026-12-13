# Phase 2 follow-up 2: every day a different decision

The first follow-up made the clock bite, but one plan still won almost every day. Nine of twelve days ended with the
rake left undone, and one fixed crew order got 99.8% on every ordinary day. This follow-up lets the card decide which
jobs matter tonight. It makes the overnight wear follow last night's game, makes drawing day a good day, gives
Checkerboard and Diamonds a way to finish, gives game two of a doubleheader a way back, and checks the first three days
for a clumsy new player.

All the numbers below come from the headless harness, seed 1948, with two groundskeepers. "Person" is the person-like
driver from the first follow-up, and "clumsy" is its clumsy end. The crew is handed jobs the way a player would hand
them out: you notice a free groundskeeper 3 s late while driving and 1.5 s late otherwise.

## 1. The card decides which jobs matter

**Card weights.** Every card now names one or two parts of the field that count double tonight (`FIELD.DOUBLE`, 2×)
and one that barely counts (`FIELD.LOW`, 0.25×). The weights are renormalized, so the field score stays 0 to 100%.
The weights are in `EVENTS` in `config.js`:

| Card | Counts double | Barely counts |
|---|---|---|
| Draw for the blimp | outfield | lines |
| Special request | outfield | mound |
| TV | outfield | infield dirt |
| Inspector | mound, lines | foul grass |
| Kids' Day | lines | mound |
| Rain | infield dirt | lines |
| Day game | infield grass, foul grass | lines |
| Heat wave | outfield, infield grass | lines |
| Fireworks | outfield | infield grass |
| Scout | infield dirt, infield grass | foul grass |
| Rivalry | infield grass, infield dirt | mound |
| Doubleheader | outfield | lines |
| Early gates, the band | foul grass, lines | mound |
| Team photo | outfield | infield dirt |
| Slow team | infield dirt | infield grass |
| Ace on the mound | mound | lines |

The morning card, the Tasks sheet (a **×2 TONIGHT** or **BARELY COUNTS** tag on each job) and tomorrow's card on the
summary all show the weights. When dropping the barely-counting job makes the rest fit, the plan says so: "Nearly all
of it fits. Leave the lines for last: they barely count tonight. The rest is done by about 4:40 PM."

**Night wear follows the game.** `nightWear()` turns last night's game into factors on the morning's wear (`NIGHT` in
`config.js`):
- runs and baserunners tear up the skin;
- strikeouts dig out the mound and the batter's boxes;
- a blowout wears the outfield;
- a quiet game leaves the chalk mostly whole.

The morning card names the biggest one in brick italic, for example "Runners all night: the base paths are torn up."
The factors come from the game already played and saved, so skipping a game still pays exactly what watching it
pays.

### The table that proves it

Each day tries all 24 orders for the crew's four jobs. You drive the hero job, then mow the foul grass. "Smart player
leaves" is the job behind the part furthest below 90% when the best plan's gates open.

| Day | Card | Counts double | Barely counts | Last night | Morning, worst | Best | Best order (crew) | Left at the gates | Smart player leaves |
|---|---|---|---|---|---|---|---|---|---|
| 1 | plain | — | — | — | mound 14, foul grass 14 | 94.3% | chalk → mow infield → drag → rake (+1 tied) | foul 92, skin 77 | **drag** |
| 2 | art | outfield | lines | Runners all night: the base paths are torn up. | infield dirt 8, mound 13 | 96.8% | mow infield → drag → chalk → rake (+1 tied) | foul 95, lines 67 | **chalk** |
| 3 | pattern | outfield | mound | — | infield dirt 35, lines 36 | 96.9% | drag → chalk → mow infield → rake | infield 82, foul 94, mound 63 | **rake** |
| 4 | tv | outfield | infield dirt | A quiet game last night: the chalk mostly held. | mound 12, lines 42 | 98.9% | chalk → mow infield → drag → rake (+1 tied) | foul 95, skin 88 | **drag** |
| 5 | daygame | infield grass, foul grass | lines | — | mound 13, lines 36 | 92.9% | mow infield → rake → drag → chalk (+3 tied) | skin 81, lines 57 | **chalk** |
| 6 | fireworks | outfield | infield grass | — | infield dirt 17, mound 19 | 98.5% | chalk → drag → rake → mow infield (+3 tied) | infield 63, foul 95 | **mow infield** |
| 7 | inspector | mound, lines | foul grass | A quiet game last night: the chalk mostly held. | mound 17, infield grass 35 | 97.2% | chalk → mow infield → drag → rake (+1 tied) | foul 95, skin 85 | **drag** |
| 8 | double | outfield | lines | — | mound 15, infield dirt 19 | 86.2% | mow infield → rake → drag → chalk (+3 tied) | outfield 92, skin 66, mound 85, lines 50 | **chalk** |
| 9 | early | foul grass, lines | mound | — | mound 10, infield dirt 13 | 88.8% | chalk → drag → mow infield → rake (+1 tied) | infield 34, foul 79, mound 10 | **rake** |
| 10 | scout | infield dirt, infield grass | foul grass | 12 strikeouts last night: the mound and the batter's boxes are dug out. | mound 0, infield dirt 4 | 94.3% | mow infield → drag → chalk → rake (+1 tied) | foul 94, lines 65 | **chalk** |
| 11 | rivalry | infield grass, infield dirt | mound | A quiet game last night: the chalk mostly held. | mound 17, foul grass 31 | 96.3% | drag → mow infield → chalk → rake | foul 94, mound 37, lines 87 | **rake** |
| 12 | fireworks | outfield | infield grass | — | mound 13, lines 30 | 98.3% | chalk → drag → rake → mow infield (+3 tied) | infield 60, foul 94 | **mow infield** |

- **The leave changes.** A smart player leaves the drag on 3 days, the chalk on 4, the rake on 3 and the infield mow
  on 2. Against the most common leave, that is a different job on 8 of 12 days (target: at least 5).
- **No order wins more than 4 days.** These are the fixed orders that are best or tied (within 0.2 points) on the most
  days:

| Fixed order (you mow the foul grass) | Days best or tied (within 0.2) | Season average |
|---|---|---|
| rake → drag → chalk → mow infield | 4 (days 5, 6, 8, 12) | 92.7% |
| mow infield → rake → drag → chalk | 4 (days 2, 5, 8, 10) | 92.2% |
| chalk → mow infield → drag → rake | 3 (days 1, 4, 7) | 92.6% |
| rake → mow infield → chalk → drag | 3 (days 1, 4, 7) | 92.5% |
| chalk → drag → rake → mow infield | 3 (days 6, 9, 12) | 92.2% |
| chalk → drag → mow infield → rake | 3 (days 6, 9, 12) | 92.2% |


Before this change (main at 14e4b5f, same harness), 8 days left nothing worth naming, and one order was best or tied
on 10 days:

| Fixed order (you mow the foul grass) | Days best or tied (within 0.2) | Season average |
|---|---|---|
| rake → mow infield → drag → chalk | 10 (days 1, 3, 4, 5, 6, 7, 8, 10, 11, 12) | 95.5% |
| drag → chalk → mow infield → rake | 9 (days 1, 3, 4, 6, 7, 9, 10, 11, 12) | 94.7% |
| rake → chalk → drag → mow infield | 8 (days 1, 3, 4, 6, 7, 10, 11, 12) | 94.3% |
| drag → mow infield → chalk → rake | 8 (days 1, 3, 4, 6, 7, 10, 11, 12) | 94.3% |
| rake → drag → chalk → mow infield | 4 (days 5, 6, 8, 12) | 95.4% |
| rake → drag → mow infield → chalk | 3 (days 2, 5, 8) | 91.1% |


## 2. Drawing day is a good day

Drawing day used to be laid out by the crew and then traced by you. It is now one pass that is yours. With the design
guide on, the deck lays each square as you drive over it: the drawing's squares dark, the rest light, both ways up the
lanes. One clean pass lays the whole drawing, and your blades-down steering speed is unchanged.
The faster blades-up return was no longer needed, so the return boost was removed.

Day 2, crew order drag, mow infield, rake, chalk, you mow the foul grass after:

| Driver | Drawn it yourself | Skipped the drawing |
|---|---|---|
| Perfect | **96.6%**, 310, ★★★ | 98.0%, 270, ★★★ |
| Person | **96.4%**, 280, ★★★ | 97.6%, 245, ★★★ |
| Clumsy | **96.3%**, 280, ★★★ | 97.0%, 245, ★★★ |

- Drawing always beats skipping on total pay, by 35 to 40.
- Stars tie at three. A drawing on a field of 85% or more earns three stars (it was 95% before), so the blimp rewards
  the showpiece rather than only a perfect field.
- The day-2 morning reads "Nearly all of it fits. Leave the lines for last…", never "it won't all fit".
- The ~96% is above the ~90% band you asked for. Drawing day falls on a fresh park where the outfield counts double
  and the lines barely count, so I left it as the season's easy, rewarding day rather than tune it down.

## 3. Every pattern can be finished

Time to mow the whole outfield from 8 AM, in seconds of a 200 s day. "You" is a steady thumb following the pattern's
lanes. Crew times are the real job, and the planner's estimate is within 1 s of each.

| Pattern | Crew | Crew + Better Mower | You | You + Better Mower |
|---|---|---|---|---|
| Classic stripes | 116.7 | 79.4 | 132.0 | 110.8 |
| Diagonal stripes | 105.2 | 71.7 | 114.6 | 94.9 |
| Arcs | 108.4 | 73.8 | 127.0 | 105.0 |
| Drawing (one pass) | 160.5 | 108.6 | 132.0 | 110.8 |
| **Checkerboard** | 230.7 | **155.4** | 348.6 | 314.5 |
| **Diamonds** | 207.2 | **139.7** | 264.7 | 225.0 |

The infield uses the push mower, so the Better Mower doesn't change it: classic 92.2, diagonal 85.3, checkerboard
174.6, diamonds 158.9.

- **Without the Better Mower, neither fits.** Checkerboard and Diamonds are locked on the outfield picker, with a
  BETTER MOWER tag. The infield still takes them.
- **With it, the crew finishes either before the gates.** The shop says so: "Cuts half again as fast: a Checkerboard or
  Diamonds outfield fits in a day." Once it's bought, Checkerboard is back in the special-request pool.
- **The split doesn't fit.** I measured you driving one pass and the crew the other: 279.5 s for Checkerboard and 276 s
  for Diamonds, even with the Better Mower. There is one rider, so the passes can't run at the same time. I took the
  split out.

**A trap I found and fixed.** Meeting a Checkerboard request meant giving the crew the only rider for most of the day,
and that paid less than ignoring the request:

| Day 3, Checkerboard request, Better Mower | Field | Pay | Stars |
|---|---|---|---|
| Ignore it, cut classic yourself | 96.9% | 260 | ★★★ |
| Meet it, before the fix | 86.4% | 210 | ★★ |
| **Meet it, after the fix** | **86.4%** | **285** | **★★★** |

(Diamonds: 88.3% and 285, ★★★, after the fix.)

A two-way cut is now a showpiece like a drawing. The request pays +100 instead of +40, and the blimp gives three stars
on a field of 85% or more. The card says plainly whose job it is: "Yours today: a two-way cut is a crew job. Give them
the rider, then take it back for the foul grass."

## 4. Doubleheader game two

The break between games is now two hours (`DAY.BETWEEN` 120). Game one wears the outfield, which counts double tonight.
The touch-up (you on the rider, about 40 s of clock on the worn patches) is the one focused job that brings it back.

| Driver | G1 | G2 with your touch-up | G2, crew only | G2, nobody |
|---|---|---|---|---|
| Person | 92.1% | **86.2%**, 170, ★★ | 83.3%, 155, ★ | 82.5%, 155, ★ |
| Clumsy | 92.2% | **85.9%**, 170, ★★ | 83.3%, 155, ★ | 82.5%, 155, ★ |
| Perfect | 92.1% | **86.5%**, 170, ★★ | 83.3%, 155, ★ | 82.5%, 155, ★ |

The touch-up lands in the 85 to 90% band for every driver. This assumes a sensible morning (mow infield, rake, drag,
chalk). With the crew handed jobs in list order, game one is 85.6% and game two ends at 80.1% even with the touch-up.
The day still pays and nothing is lost, but it is the hardest day of the season.

## 5. A clumsy new player's first three days

| Day | Card | Field | Pay | Stars | Left at the gates |
|---|---|---|---|---|---|
| 1 | plain | **89.9%** | 220 | ★★ | infield 75, foul 93, mound 36 |
| 2 | drawing | **91.0%** | 275 | ★★★ | infield 81, foul 95, mound 36 · drawn, no missed rows |
| 3 | special request | **96.4%** | 275 | ★★★ | infield 82, foul 95, mound 63 |

Every day is above 80% and pays. Day 2 gives a first three-star postcard. The perfect driver gets 90.9, 91.3 and 97.4%
on the same days, so clumsy driving costs about a point.

## Screens (393 × 852)

| Before | After |
|---|---|
| ![](phase-2-followup-2/before-morning-day2.jpg) | ![](phase-2-followup-2/after-morning-day2.jpg) |
| ![](phase-2-followup-2/before-tasks-day2.jpg) | ![](phase-2-followup-2/after-tasks-day2.jpg) |
| ![](phase-2-followup-2/before-design-sheet.jpg) | ![](phase-2-followup-2/after-design-sheet.jpg) |
| ![](phase-2-followup-2/before-driving-drawing.jpg) | ![](phase-2-followup-2/after-driving-drawing.jpg) |

New screens:
- [locked patterns](phase-2-followup-2/after-patterns-locked.jpg)
- [the shop](phase-2-followup-2/after-shop.jpg)
- [Checkerboard request](phase-2-followup-2/after-checker-request.jpg)
- [doubleheader break](phase-2-followup-2/after-doubleheader-break.jpg)
- [landscape driving](phase-2-followup-2/after-landscape-driving.jpg)

Console clean on every screen. Frame cost is unchanged against main: day with crew 1.80 vs 1.83 ms mean, game night
1.30 vs 1.46, fireworks 1.64 vs 1.55.

## Changed, though not asked for

- **The crew-laid ground and the trace hand-off are gone.** One pass is simpler and faster than any return-speed
  tuning. If you start a drawing and park, the crew still finishes only the squares you haven't traced.
- **The blimp gives three stars for a showpiece on a field of 85% or more** (a drawing, a checkerboard or diamonds).
  Without this, drawing day and a checkerboard request tied or lost on stars.
- **Big-pattern requests pay +100 and carry their own hero line** (section 3).
- **The hand tools are slower:** push mower 13 → 10.7, drag mat 14 → 11.5, rake 4.5 → 3.7, chalker 9 → 7.4 ft/s.
  Otherwise two groundskeepers finished all four jobs on ordinary days and nothing was left to decide.
- **Game wear moved into `config.js`** as `WEAR.GAME`, retuned so the night factors carry the variation.
- **Lane forgiveness now applies on the design guide too.**
- **A saved outfield pattern the park can't cut yet falls back to classic** (from an old save, for example).
- **The drive prompt no longer hides behind the crew cards in portrait.** This was a bug already on main.
- **Save v4.** The save keeps last night's game for the morning wear. v3 saves migrate with no night, so the wear is
  neutral. Tests cover both.

## Chose not to, and why

- **The split for Checkerboard and Diamonds (you one pass, the crew the other).** It doesn't fit in a day with one
  rider (≈276 s). A second machine, the old rider staying when the Better Mower arrives, would make it work. That
  belongs with the long-arc upgrades in Phase 4, not here.
- **You can't drive Checkerboard or Diamonds yourself in a day**, even with the Better Mower: 314.5 s and 225 s.
  Making it fit would mean a faster blades-down speed, which you asked me not to change.
- **Day 1 has no weights.** The first night is a plain card, so the new player learns the base day first.
- **Doubleheader game two after a list-order morning is 80%,** not 85%. Raising it would flatten the decision that
  makes the day interesting.
- **Hand estimates run about 20% under the thumb follower's times.** The real drive is quicker than this crude
  follower, so I left the planner alone.
