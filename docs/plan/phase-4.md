# Phase 4 plan: a long arc

This file holds what the brief and later reviews settled for Phase 4. It is built: see `docs/audit/phase-4.md` for what
shipped and the measurements.

## From the brief
- **The economy.** Re-curve it so there is always something to save for across at least three seasons.
- **The park.** It grows in visible tiers (more seating, a bigger scoreboard, an upper deck), and each tier changes the
  crowd and the gate.
- **New tools that change play.** An infield tarp for rain, sprinklers for heat, a second mower and a line-painting
  machine.
- **The crew.** Each groundskeeper gets skills, one specialty and a short story line.
- **The seasons.** Each one changes something: a tougher league, a new card set, a new rival, and a postseason home
  series for a top-two finish.
- **Save codes.** Export and import a save as a copyable code in Settings.

## Agreed in review (Phase 3)

### The second mower: buying the Better Mower keeps the old rider
Once the Better Mower is in the shed, the old red rider stays as a second machine.
- You can drive one pass of a Checkerboard or Diamonds outfield while a groundskeeper drives the other. Today that
  hand-off can't work: there is one rider, so the passes run one after the other (about 276 s, against a 200 s day).
- With two machines, the two passes can run side by side. Measured in Phase 2 follow-up 2, the crew's two-way cut alone
  takes 155 s (Checkerboard) and 140 s (Diamonds) on the Better Mower, and your one pass takes about half of the
  hand time in the table there.
- It also removes the Phase 2 follow-up 2 trap, where a big request left you without a mower most of the day.

What it touches:
- `sim.equip.rider` becomes two riders: who has each, which one you take, and which one a job asks for.
- Drawing both riders, with the old one in its red and the pro in green.
- The crew strip says which mower each person is on.
- The two-pass route needs a split, so each mower takes one direction of the pattern.
- The save needs a migration: a save with the Better Mower gets the old rider back.
- The day plan has to count two riders.
- Tests: two passes at once fit a 200 s day, and a request met this way pays more and earns no fewer stars than one the
  crew cuts alone.
