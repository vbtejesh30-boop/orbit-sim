# Orbit Sim

A 2D orbital mechanics game that teaches rocket design by making you fly it. You
build a rocket from parts, fly it with real physics, and the game explains what
happened afterwards rather than stopping you from making the mistake.

Aimed at players 13 and over. Free, no accounts, no personal data, offline-capable.

**Play it:** (GitHub Pages link goes here once Pages is enabled)

## Status

Early. The flight model and its test suite are done and verified. The builder,
the missions and the parts catalogue are not written yet.

| Piece | State |
|---|---|
| Flight model (gravity, drag, staging, pressure-dependent engines) | working, tested |
| Keplerian coasting and time warp | working, tested |
| Playable flight demo with a preset rocket | working |
| Rocket builder | not started |
| Missions, budgets, clearance tiers | not started |
| Parts and engine catalogue | not started |

## Running it

Needs Node 22.6 or newer, which runs TypeScript directly, so there is no build
step and no dependencies to install.

```bash
npm test            # the 37 physics assertions
npm run verify      # every check, including the headless flight
open docs/index.html   # play it (any browser; no server needed)
```

The design reports are runnable too, which is how the numbers below were
produced rather than guessed:

```bash
npm run report:scales      # what each world scale costs to fly
npm run report:staging     # where staging becomes unavoidable
npm run report:economics    # whether staging actually saves money
npm run report:ssto         # the payload at which one stage stops working
npm run report:aerospike    # the mission only an aerospike can fly
```

## Layout

```
docs/index.html   the playable game, one self-contained file (GitHub Pages serves this folder)
src/              physics: vectors, world config, orbits, rocket compilation, flight integration, sizing
tests/            the physics assertions
tools/            verification harnesses and design-question reports
```

## How the physics is organised

Two rules carry most of the weight.

**Coasting is analytic, thrust is numerical.** While the vehicle is coasting in
vacuum its position comes from Keplerian elements solved directly, so orbits do
not decay and time warp introduces no error at all: measured drift is 0.002 mm
after 2000 orbits. Numerical integration (velocity Verlet) runs only while
thrust or atmospheric drag is acting.

**`compile()` is the only place performance is derived.** The simulation and
every number shown to the player both read from it, so a player who works out
delta-v by hand with the masses and specific impulse the game displays always
gets the same answer the game does. A test asserts this to machine precision.

## What the tests cover

Seven checks, all run by CI on every push:

- **Physics**, 37 assertions: orbit shape, state-vector round trips, exact
  propagation over 5000 orbits, vis-viva, Hohmann transfers, integrator energy
  drift, the rocket equation, and flow-weighted specific impulse for mixed engines.
- **Canvas sizing**: six cases including a viewport that reports zero at first
  paint, which once left the game drawing into a corner of the screen.
- **Steering**: that the thrust vector and the drawn rocket agree about which way
  is right, probed at six positions around the planet.
- **Headless flight**: the preset rocket flown to orbit by autopilot through the
  page's own code, not a reimplementation of it.
- **Render audit**: every coordinate handed to the canvas across a full ascent,
  both views, five zoom levels. Catches paths too large to rasterise, which
  browsers refuse silently and without an error.
- **Findability**: 120 simulated sessions of climbing while zooming, toggling
  and dragging, sent through the page's real keyboard and pointer handlers.
  Every time the rocket leaves the screen, the edge arrow, zooming in, the F key
  and re-entering the map must each bring it back.
- **Ground coverage**: 28,000 screen points across 80 views, each checked
  against the true geometry, so the drawn planet and every air layer must cover
  exactly the right region. Fails on a polygon closed on the wrong side.

Visual changes are also checked by eye: `node tools/screenshots.mjs` renders the
real page in headless Chrome at fifteen states, because every visual bug so far
passed a numeric check before anyone looked at it.

## Design decisions, and the numbers behind them

The world is 1:10 scale with Earth's surface gravity, which is configuration
rather than code, so changing it is a data edit.

- **Reaching orbit costs about 3600 m/s** at this scale against 2373 m/s of
  orbital speed, so losses are around 52%. Real Earth wastes about 21%, because
  its atmosphere is 1.6% of its radius where this world's is 9.4%.
- **Staging cannot be forced by physics at a playable scale.** A single stage
  with realistic tanks tops out near 6672 m/s, far above what orbit here needs.
  Forcing it would require tanks weighing 42% of their propellant, which would
  teach the wrong intuition. It is forced instead by payload mass against the
  propellant one stack can hold: single stage works to 3.6 t of payload on early
  parts and 7.8 t on the best ones.
- **Cost alone does not punish a single stage either.** With good parts a single
  stage is the cheaper design at this scale. Staging becomes clearly correct at
  the Moon mission, where 7400 m/s makes one stage impossible on early parts and
  85% more expensive on the best.
- **The aerospike earns its place without inflated numbers.** It is given 282 s
  at sea level, matching the sea-level bell, and 348 s in vacuum, matching the
  vacuum bell, beating neither at its own optimum. Its whole advantage is the
  shape of the curve between, which is what altitude compensation means. That
  alone carries 5725 kg to orbit on one stage where the best bell manages 4775 kg.

## Licence

Not yet chosen.
