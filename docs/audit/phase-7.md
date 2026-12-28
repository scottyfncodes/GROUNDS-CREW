# Phase 7: walk the park

The game was a tabletop seen from above. Now you are in it: a third-person groundskeeping game with the camera at your
shoulder. The rules underneath (jobs, crew, clock, season, economy, saves) are the same, and old saves load.

| | Before (main) | Now |
|---|---|---|
| Where you are | above the park, moving a camera | **on foot in it**, walking anywhere you could really go |
| The view | flat, pixel sprites | **3D**: stands, shed, town and hills, standing grass, moving light and shadows |
| Taking a tool | pick it from a menu | **walk up and take it**; picked from a list, you walk there first |
| Driving | hold a finger where to go | **a thumb stick**: up to drive, lean to steer, pull back to swing onto the next lane |
| The crew | tap a sprite | **walk over and talk**; they turn to face you |
| Resting | none | benches to sit on; the clock runs slow while you walk about |
| Game night | from above | **from your seat** behind third base with the crew beside you |
| Whole park | the only view | one button, to give out jobs |
| Something bought | appears | the camera **goes to see it**, then comes back |

![On foot](phase-7/01-walk.jpg) ![Riding](phase-7/02-ride.jpg) ![Talking](phase-7/03-talk.jpg)
![Your seat](phase-7/04-your-seat.jpg) ![The map](phase-7/05-map.jpg)

## Fixed on the way

- `/?daily` crashed for anybody without a saved park. It opens now, with a test.
- The mower came out of an automatic turn up to 11° off its lane; it now comes out straight.
- At the fence the front of the mower meets the wall and eases back off it, and the side reels fold up where there is no room.

## Checked

- `npm test`: 89 pass (15 new: where you can walk, walls, pace, fetching each tool, benches, parking, the sticks, your
  seat, the daily for a newcomer, and every 3D module loading with nothing missing).
- The nine features in `tests/gitcraft.features.json` pass in Chromium.
- Three days played through the buttons on a phone-sized screen, buying something, and a reload that kept the park.
- Screens looked at: 390×844, 393×852, 844×390, 640×480 and 1280×720; touch and keyboard; reduced motion.
- `tools/playtest/perf.mjs` with the picture shrunk (no graphics card here): the game's own work averages 4.2 ms a frame
  driving with two crew and 3.3 ms on game night (main: 1.6 and 1.7).

## Not checked

- **Frame rate on a real phone.** This machine draws in software. A frame is about 550,000 triangles on a phone by day and
  830,000 on game night; the game lowers its resolution when frames run long, but that has not been seen on a device.
- Thumb feel, sound and vibration on a real phone.
