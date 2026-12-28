# GROUNDS CREW — art bible and integration spec

One document for both sides of the build: what the world looks like, and the contract the code holds it to.
The direction is **Tabletop Morning** (`art-direction/target/`), now seen from inside: Cloverfield Park as a hand-built
model you walk around in. Round painted figures and machines, soft standing grass, and painted ballpark signs for every
word on screen. The palette, the light and the signs are the approved ones; the pixel sprites and the tabletop edge went
when the camera came down to your shoulder.

## The world

- **Units.** Feet. Home plate is `(0, 0)`; `+y` runs to centre field, `+x` to first base. Basepaths are 90 ft;
  the fence is 330 ft at the poles and 400 ft to centre. `src/geometry.js` is the only place geometry lives.
  Rendering, routes, masks, picking and the evening game all read it.
- **Axes.** The simulation is flat; the view maps feet to three.js as `X = x`, `Y = height`, `Z = -y`.
- **Camera.** Third person, perspective. It follows at your shoulder, closer with a tool in hand and wider on a wide
  screen, drifts behind you as you walk (a setting turns that off), and swings to the clear side of a wall or a roof
  instead of going through it. One button lifts it to a map of the whole park for giving out jobs.
- **Scale.** The park is life size. People are about twice life size (12 ft), so they read against a 330 ft fence, and
  machines are built to match them. A riding-mower stripe is 24 ft, a reel-mower stripe 12 ft.
- **Surface.** 2 texels per foot (1240 x 1040). Four state grids: `rough` (grass length), `shade` (which way it
  was cut), `scuff` (dirt), `chalk`. Tools write the grids where they touch; the shader repaints only the dirty
  rectangle. Lighting is never baked into the surface.
- **Models.** Everything is built in code from rounded boxes, rods and balls (`src/view/kit.js`) with painted vertex
  colours, a little darker toward the ground. No textures but the field and the signs. Rounded edges, no outlines.

## Palette (tokens in `src/config.js`, mirrored in `styles.css`)

| Group | Tokens |
|---|---|
| Grass | deepEmerald `#2f6b45`, freshCut `#86b85c`, sunlit `#9fcb6c`, cutDark `#629c49`, mutedOlive `#6f8f42`, shadowGreen `#3f6e3a` |
| Infield | terracotta `#b8683f`, richClay `#a85a36`, dustyCinnamon `#a8623f`, groomedEarth `#cf8c5c` |
| Architecture | vintageCream `#f1e6cf`, fadedNavy `#2b3a55`, warmCharcoal `#3a3532`, weatheredWood `#8a6a48`, brickRed `#a4493d` |
| Details | chalkWhite `#f7f3e8`, brassYellow `#d9a441`, sunFadedOrange `#e08a4a`, skyBlue `#a9d0e6` |
| Paper | page and postcard ground `#e7dcc3`, lot `#cbc8a4` |

Cut grass is always one of two greens that differ in lightness, never in hue, so stripes read without going
fluorescent. Shaggy grass drifts olive; worn grass drifts dry. No neon, no gloss, no glow except floodlights.

## Light

Four states, blended over about five seconds: **morning** (cool and soft, long shadows,
haze on the hills), **afternoon** (clear, short shadows; arrives once real work is done), **golden hour** (warm
multiply, long side shadows; when the gates open) and **game night** (dark navy surround, a lit pool over the
field that brightens as each of the four towers comes on, glowing scoreboard, lit windows).

## The crew

| | Silhouette | Colours | Idle business |
|---|---|---|---|
| **Gus** | stocky, wide torso, moustache | navy cap, cream shirt, brick braces | sips coffee, leans, looks over the field |
| **Frankie** | small, big-brimmed cap, oversized gloves, ponytail | orange cap, sky shirt | stretches, waves at the scoreboard |
| **Pearl** (hire) | tall, long legs, wide straw hat | brass hat, brick overalls | looks, stretches |

Poses are drawn from the simulation, not played as clips: legs step with distance walked, wheels turn with
distance driven, the mower shakes only while it runs, arms do what the job is (push, drag, rake, chalk, ride).

## Interface

Sign boards: cream fill, 2 px navy outline, 10 px radius, a hard 3 px navy drop edge, no blur. Primary buttons
are navy enamel plates with a brass inlay line. Display face Alfa Slab One (painted fascia lettering), body
Barlow Condensed (scorecards and ticket stubs). Spacing 4/8/12/16/24. Touch targets 44 px or more. One sheet at
a time; when one opens in portrait the park is re-framed above it so the field is never hidden.

## Camera direction

The day is yours: the camera stays with you, and only leaves when you ask (the map, watching a groundskeeper, going to
see something you bought). Talking to somebody brings you both into frame beside the sheet. Game night is seen from your
seat behind third base with the crew next to you; the blimp shot goes up over the field and the summary looks down on it.
Under reduced motion the camera cuts instead of flying.

## The cut

Long grass stands up around your boots and lies flat where it has been cut. Cut grass carries blade streaks laid along the direction the mower went (lanes, diagonals, arcs), so a stripe
reads as mown, not painted. Where long grass meets a fresh cut the cut side is shaded and the long side's tips
catch the light. Regrowth shows in proportion: grass at 70% looks 70%.

## Never

A dashboard. Progress bars standing in for the work. Neon greens. Realistic people. A camera inside a wall.
