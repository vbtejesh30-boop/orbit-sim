# Orbit Sim

A 2D orbital mechanics game that teaches rocket design by making you fly it.
Players 13 and over. Free, no accounts, no personal data, offline-capable.

See @README.md for the project overview and @package.json for the commands.

`DESIGN.md` is the spec: missions, clearance tiers, the builder, the budget
rule, the engine roster and the slice order. Read it before implementing a
slice. It is not imported here because it is long and most sessions need only
part of it.

## Commands

```bash
npm test            # 37 physics assertions
npm run verify      # every check: physics, sizing, steering, flight, render audit
```

Needs Node 22.6+, which runs TypeScript directly. There is no build step and no
dependencies. Do not add a bundler, a framework or a dependency without asking.

## Two architectural rules

These are the load-bearing decisions. Do not work around either one.

**1. Coasting is analytic, thrust is numerical.** While the vehicle coasts in
vacuum, its position comes from Keplerian elements solved directly
(`src/orbit.ts`), so orbits never decay and time warp introduces no error:
measured drift is 0.002 mm after 2000 orbits. Numerical integration (velocity
Verlet, `src/flight.ts`) runs only while thrust or atmospheric drag acts. Never
integrate a coasting orbit, and never switch the integrator to RK4 "for
accuracy": RK4 is not symplectic and its energy error grows.

**2. `compile()` is the only place vehicle performance is derived.**
`src/rocket.ts`. The simulation and every number shown to the player both read
from it, so a player who works out delta-v by hand from the masses and Isp the
game displays always gets the same answer the game does. A test asserts this to
machine precision. Never compute thrust, mass, stage delta-v or burn time
anywhere else, and never let the UI hold its own copy of a figure.

Specific impulse for multiple engines is flow-weighted:
`sum(thrust) / sum(thrust / Isp)`. A naive average is wrong and the test suite
catches it.

## Design decisions not to silently reverse

- **World is 1:10 scale, Earth surface gravity.** This is configuration in
  `src/world.ts`, not code. Ascent costs about 3600 m/s against 2373 m/s of
  orbital speed. Chosen after simulating scales from 1:1 to 1:20.
- **Staging is not forced by physics, and cannot be.** A single stage with
  realistic tanks tops out near 6672 m/s, far above what orbit needs here.
  Forcing it would need tanks weighing 42% of their propellant, which teaches
  the wrong intuition. There is no stack or launch mass limit. Staging is
  rewarded by payload mass and budget, and becomes hard to avoid at the Moon
  mission at 7400 m/s. A player who fits a single stage
  inside the constraints has done real engineering: never treat that as a wrong
  answer.
- **Engine figures stay honest.** The aerospike gets 282 s at sea level,
  matching the sea-level bell, and 348 s in vacuum, matching the vacuum bell. It
  beats neither at its own optimum. Its whole advantage is the Isp curve between
  them (`ispCurveExponent`), which is what altitude compensation physically is.
  Do not inflate endpoint numbers to make a part feel better.
- **Plain language first, real terms second.** Show "speed budget", reveal
  "delta-v" afterwards. Same for high point / apoapsis, liftoff power /
  thrust-to-weight, gravity zone / sphere of influence.
- **Numbers are always available, never required.** Bars by default, exact
  figures one tap away. Never force a player to read a number to play.
- **Warn, do not block.** Only a physically impossible design is rejected. A
  rocket with no steering, no shield or a silly layout gets a dismissible
  warning and is allowed to fly. Teaching happens in the post-flight debrief,
  not by preventing the mistake.
- **Touch and keyboard are equal.** Every action goes through the actions
  layer and must have both an on-screen control and a keyboard shortcut. Use
  Pointer Events, never a mouse-only or touch-only handler. No hover-only
  information, no right-click, no two-key combinations. The on-screen controls
  are a separate layer from the HUD and hide independently of it. Every change
  that adds or alters input must work both ways before it is done. Full rules in
  `DESIGN.md` section 5.
- **Renderer is Canvas 2D.** Do not port to WebGL, PixiJS or a game framework
  without asking. Glow can be added later as a single post-process pass.
- **Effects read from the simulation and never calculate their own numbers.**
  The approved look of every plume, explosion and reentry glow is in
  the `tools/effects-*.html` files, with the rules in `DESIGN.md` section 10. Match
  the look, but take pressure, heat and nozzle width from the game.
- **The launch is a film, not a simulation.** `tools/effects-launch*.html` are 15 MB
  each: never read them whole. Read the templates in `tools/launch-film/` and "The
  launch film" in `DESIGN.md` section 10.
- **Privacy.** No accounts, no login, no chat, no location, no ad SDKs, no
  third-party analytics. Progress saves locally. Aggregate counters only, with
  no personal identifiers.
- **Polish comes after the builder.** Particles, sound and art are deferred on
  purpose. Do not spend effort styling UI that the builder will restructure.

## Traps this codebase has already hit

Each of these cost real debugging time. Do not reintroduce them.

- **A stationary vehicle has eccentricity 1 and an infinite apoapsis.** True and
  useless. Any autopilot, readout or orbit check must treat a non-elliptical
  orbit as "not yet orbital", or it will cut the engine on the launch pad.
- **Browsers silently refuse to rasterise very large canvas paths.** At launch
  zoom the planet's radius is over a million pixels, and the whole frame draws
  nothing with no error raised. Close to the ground the surface is sampled
  across only the visible arc. `tools/verify-render.mjs` audits every coordinate
  and fails past 100,000 px. Keep it passing.
- **Measuring the canvas once is not enough.** An embedded viewport can report
  zero at first paint, leaving the backing store small while CSS stretches the
  element, so drawing lands in a corner. `syncSize()` runs every frame.
- **Every screen coordinate comes from `pr.point()`, and every round thing is
  drawn by `discPolygon()`.** The renderer once had four separate geometry
  paths: a circle, a sampled arc, a flat sky gradient by screen row, and ground
  ticks at screen angles. Each disagreement became a visible bug: a mirrored
  ground that made the game read as flying backwards, a wedge on the map, a flat
  blue band across a round planet. They are now one path. `discPolygon()` does
  standard viewport culling, building only the section of a planet-centred disc
  that can be on screen, so nothing handed to the canvas is ever far off screen
  at any zoom, in either view. Do not add a second way of drawing anything
  round. Same lesson as `compile()`: one source of truth, or the copies disagree.
- **Static checks cannot see motion bugs.** Evenly spaced ground ticks mirror
  onto the same pixels, so a mirrored ground is invisible in a single frame.
  `groundPoint()` sits at module scope so `verify:steering` can follow one
  identified ground point across two frames. The same harness samples 28,000
  screen points across 80 views and checks the drawn ground against the true
  geometry; it fails on both the wrong-side closure and the original wedge.
- **The rocket must always be findable.** Map panning is a pixel offset, and an
  offset nothing undid is how a player lost the rocket for good: one accidental
  trackpad drag pushed it off screen and it stayed off at every zoom. Now
  zooming in shrinks the pan, entering the map starts centred, F clears the pan,
  and an edge arrow points to the rocket when it is off screen. With no pan it
  is on screen at every map zoom. `verify:findable` drives the real key and
  pointer handlers through a climb and checks all four routes back from every
  lost state; the version that lost it fails with 0 of 17,285 recoverable.
- **The rotated flight camera inverts handedness.** Putting local up at screen
  up necessarily sends the counter-clockwise perpendicular to screen left, so
  `downrange()` is the clockwise perpendicular and the orbit runs clockwise. If
  you touch the camera, run `npm run verify:steering`, which checks the thrust
  vector and the drawn rocket agree at six positions around the planet.

## Working practice

- Test every input change with both keyboard and pointer, through the real
  handlers, never by calling functions behind them.
- Run `npm run verify` before committing anything that touches `src/`. CI runs
  it on every push, but finding it locally is faster.
- **Look at visual changes, do not reason about them.** Run
  `node tools/screenshots.mjs` and open the images in `/tmp/shots`. It renders
  the real page in headless Chrome at fifteen flight and map states. Every
  visual bug in this project's history (the invisible planet, drawing into a
  corner, the mirrored ground, the map wedge, ground missing for most of the
  climb) passed a numeric check before anyone looked. Playwright is not a
  project dependency; the tool says so if it is missing.
- When you write a test for a bug, break the code on purpose and confirm the
  test fails. Two early tests in this repository passed with the bug present.
- `docs/index.html` is served by GitHub Pages and is deliberately one
  self-contained file with no external assets, which is also what keeps the
  future Capacitor path simple.
- Build in vertical slices, each one playable end to end. Current slice: the
  parts data model. The builder UI is the next and riskiest piece.
