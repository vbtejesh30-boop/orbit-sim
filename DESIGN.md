# Orbit Sim: design spec

The decisions behind the game, and the numbers they rest on. `CLAUDE.md` holds
the rules that must not be broken; this is the thing being built.

Everything here was settled by argument or by simulation. Where a figure
appears, the script that produced it is named, so it can be re-derived rather
than trusted.

---

## 1. Vision

A free 2D space game for players 13 and over, where you build rockets and fly
them with real physics, and the game teaches by letting you feel a concept
before it names it.

Four pillars:

1. **Build anything sensible.** A real builder with real engine trade-offs.
2. **Learn by doing.** Predict, act, see, then get the explanation.
3. **Plain language first.** The real term appears after you have experienced
   the idea.
4. **Private by design.** No accounts, no personal data, offline-capable.

**Core loop:** design a rocket, predict what will happen, fly it, see the result
with a short explanation, unlock new parts.

---

## 2. The world

1:10 scale planet, Earth surface gravity. Configuration in `src/world.ts`, never
hardcoded, so scale is a data edit. Figures from `npm run report:scales`.

| Quantity | Value |
|---|---|
| Planet radius | 637 km |
| Surface gravity | 9.81 m/s^2 |
| Atmosphere top | 60 km (9.4% of radius) |
| Atmosphere scale height | 5 km |
| Parking orbit | 70 km |
| Orbital speed there | 2373 m/s |
| One lap | 31.2 min |
| Measured ascent cost | about 3600 m/s |
| Losses over orbital speed | about 52% (real Earth is 21%) |
| Moon distance | 38,440 km |
| Moon transfer | 952 m/s |
| Transfer time | 1.6 days |

Scales from 1:1 to 1:20 were simulated before choosing. The atmosphere's
thickness relative to planet radius matters more than gravity: thinning the air
at 1:10 cut ascent cost by 260 m/s even though orbital speed rose.

Gravity is the difficulty dial if playtesting says the ascent is too long.
Lower it before touching scale. Presets for playtesting live in `PRESETS`.

---

## 3. Builder

**Attachment: nodes plus surface slide.** Parts snap to attach nodes, and can
also slide along a parent's edge, grid-snapped, rotating in 45-degree steps.
Strict nodes alone are too restrictive; free placement makes connectivity
ambiguous and is a bug magnet.

**Interaction: tap-to-attach, not drag-and-drop.** Tap a part in the catalogue,
a ghost appears on the target surface, slide it along the edge, confirm. Drag
and drop on a phone screen is the thing most likely to sink this project.

**Data model.** A tree of parts. Each node stores its parent, which attach node
it uses, and its position along that parent's surface. Mirror symmetry
(left/right) only. Store the surface position from day one even before free
placement exists, so freer placement later is additive rather than a migration.
The exploded view ("Hangar" in section 15) reads the same tree.

**Validity: warn, do not block.** Only a physically impossible design is
rejected, meaning a part attached to nothing. Everything else gets a dismissible
warning: no fuel reaching an engine, no steering authority, a top-heavy stack,
no heat shield on a craft that will reenter. Let them fly it and find out.

**Parts for v1:** command pod, tanks in a few sizes per fuel type, the engine
roster below, stage separators, steering thrusters, solar panels (needed for
ion), landing legs, heat shield, parachute, fins.

**Stats panel:** mass, speed budget, liftoff power, cost. All as bars, with
exact figures one tap away.

**No stack or launch mass limit.** Tank sizes do not have to cap a single stack. The
test suite checks only that each mission's reference build fits its budget. See
"Size and staging decisions" in section 15.

---

## 4. Flight

Earth and Moon only in v1. One dominant gravity source at a time. Planets on
rails. Exponential atmosphere with drag. Thrust and Isp vary with air pressure.
Predicted orbit line, planned burns with handles, time warp.

Attitude hold is mandatory, not optional: off-centre thrust is unflyable on
touch without it.

**Reentry, deliberately simple.** One heat meter for the whole craft, driven by
speed and air density. No per-part heating. Without a shield the craft is
destroyed past a threshold. With one it survives, *provided the shield faces the
airflow within a set angle*. A single craft-wide angle check, shown as a Heat
bar to match the rest of the UI, with an airflow arrow and a glow when the
shield is correctly oriented. Coming home also needs a parachute.

The shield fully protects within 25 degrees of the airflow, fading to nothing
over the next 35. Outside that, the outer wall burns away where the air touches
it, and that damage is permanent:

- **25% of the wall gone:** steering is lost and the craft tumbles.
- **50% gone:** it breaks up. The heat shield never breaks off or cracks; it
  rides on alone, in one piece.

**The wall figure runs in the background and is never shown or explained during
flight**: no bar, no number, no threshold message. The player reads it from the
burning hull and the dead steering, whose buttons grey out so it does not look
like a bug. The debrief may name it afterwards. It is one craft-wide number, so
there is still no per-part heating.

**The air turns the craft, all the time, on the way up and down.** The heavy end
leads. A capsule with its weight low, by the shield, swings shield first on its
own (nose pointing retrograde). A top-heavy one swings nose first and burns, so
the lesson is mostly about the build, and the fix is in the builder.

- The turning push grows with air density times speed squared, and with how far
  the craft is off its stable heading.
- Thrusters have a fixed limit. High up they can hold any heading; lower down
  the air overpowers them. Facing the unstable way also buffets the craft.
- With no input, thrusters only steady the craft and let the air turn it.
- After control is lost, only the air acts, unevenly on a chewed-up hull.
- `compile()` must supply the centre of mass and the centre of pressure from the
  parts. Going up, a rocket with its weight too low wants to flip, so v1 needs
  fins as a part. Build this with the reentry slice.

**Parachute.** One press does everything: a small drogue chute first, then the
main. Opening above a set speed rips the drogue off and tears the main from the
rim upwards, leaving a hard landing. The lesson is when to open, so there is no
second button. The prototype uses 220 m/s as a placeholder; the real limit comes
from air density times speed squared.

The debrief names the cause: "Too much weight in the nose, so the air turned it
nose first. Next time, put the weight low."

Crash rule: landing speed threshold. No structural failure in v1.

---

## 5. Controls and input

**Touch first, keyboard equal.** The game is designed so it is fully playable
with a thumb, and every on-screen control also has a keyboard shortcut. Neither
is a port of the other. The precedent is the genre itself: KSP's first console
release was a keyboard design squeezed onto a pad and had to be rewritten from
the ground up, while Spaceflight Simulator was built for phones and moved to PC
without trouble. Adding shortcuts to a touch design is cheap; the reverse is a
rewrite.

**Parity, both ways.** No action may exist only as a key, and none only as a
touch control. A new feature is not done until it has both.

| Action | Keyboard | Touch | Mouse |
|---|---|---|---|
| Turn left / right | A / D (hold) | left / right buttons (hold) | buttons |
| Engine on / off | Space (latches) | engine button (latches) | button |
| Stage | S | stage button | button |
| Zoom | + / - | pinch | wheel |
| Pan the map | arrow keys | one-finger drag | drag |
| Find the rocket | F | edge arrow or find button | click arrow or button |
| Map view | M | map button | button |
| Time warp | , / . | warp control, one tap deep | control |
| Show or hide the controls | H | settings | settings |
| Reset the view | 0 | button, one tap deep | button |
| Autopilot guide on / off | G | button, one tap deep | button |
| Restart the flight | R | button, one tap deep, with confirm | button |

These are the demo's current keys, kept so nothing a player has learned
changes. Reset view, autopilot guide and restart are key-only today and break
the parity rule; they get on-screen controls when the actions layer lands.
Restart asks for confirmation on touch because it is easy to hit by accident.
Arrow-key panning and H are new. The builder's shortcuts get added to this
table as they are designed; the rule is that every row has every column.

**One actions layer.** Input never reaches game logic directly. Each device has
a small table mapping its inputs to named actions (`turnLeft`, `engineToggle`,
`stage`, `zoom`, ...), and the game reads only actions. Adding a device means
adding a table. Two consequences:

- Actions carry a value from -1 to 1, not just on or off, so a gamepad stick or
  a future steering slider can turn gently without changing game code. A key or
  a button simply sends 1.
- Mouse, touch and pen go through Pointer Events, one handler for all three.
  Never write a mouse-only or a touch-only handler.

The current demo reads keys directly. It moves behind the actions layer at the
start of slice 2, before the builder adds more input.

**Touch constraints that apply to every screen.**

- Nothing shown only on hover. Anything a tooltip says must also open on tap.
- No right-click. Use long-press or a visible button.
- No combinations that need two keys or two fingers at once (pinch excepted).
- Touch targets at least 44 CSS px, with space between them.
- Keep the centre clear: the rocket lives there. Controls go in the bottom
  corners, where thumbs rest in landscape.
- Landscape is the primary layout for flight. The builder should also work in
  portrait.

**Flight layout.** Four controls always on screen: turn left and turn right in
one corner, engine and stage in the other. Map, time warp and the numbers panel
sit one tap deep. Zoom has no button because pinch and wheel cover it. The find
arrow appears only when the rocket is off screen.

**Builder layout.** Tap-to-attach works identically with a mouse. Rotate,
mirror and remove appear as buttons on the selected part, each with a shortcut.
On a narrow screen the parts list slides in from the side instead of staying
open, because the list and the rocket compete for the same space.

**The on-screen controls are their own layer, separate from the HUD.** Hiding
one never hides the other: a player can hide the buttons and keep every readout,
or hide the readouts and keep the buttons. The controls setting has three
states, saved locally:

- **Auto** (default): hidden on a device with no touchscreen, shown on the first
  touch.
- **Always shown.**
- **Hidden.**

A touch player must never be stranded: while the controls are hidden, a touch
anywhere shows a small restore button in the corner for a few seconds. On a
keyboard, H toggles them.

**Future transitions, planned for now so none of them is a rewrite.**

- **Gamepad.** A third table for the Gamepad API. The analogue action values
  above are what make this cheap.
- **Phone or tablet app via Capacitor.** The same web code. Layout must respect
  notches and rounded corners (CSS `env(safe-area-inset-*)`), and buttons must
  not sit under the system gesture bar.
- **Any screen size.** `syncSize()` already handles resizing; layout should
  respond to aspect ratio rather than to a device list.
- **Remappable keys.** Cheap because keys already live in one table. Worth doing
  for accessibility once the controls settle.

**Testing.** Every input change is checked with both keyboard and pointer, as
`verify:findable` already does by driving the real handlers. Once the actions
table exists, a parity check fails if any action lacks a key or an on-screen
control.

---

## 6. Missions

Objectives check the **outcome**, never the method. A player who fits a single
stage inside the constraints has done real engineering and gets a medal, not a
rejection.

| # | Name | Tier | Objective | Payload | Teaches |
|---|---|---|---|---|---|
| 1 | Get Off the Ground | 1 | Reach 10 km | tiny | Push must beat weight |
| 2 | Touch Space | 1 | Pass 60 km, land under parachute | light | Going up is not staying up |
| 3 | Sideways, Not Just Up | 2 | Any stable orbit | 250 kg | Orbital speed |
| 4 | Round and Round | 2 | Circular orbit within a band | 500 kg | High point and low point |
| 5 | Come Home | 2 | Deorbit and survive reentry | ~1 t | Heat, and facing the shield forward |
| 6 | Heavy Lifter | 2 | Heavy satellite to orbit | 5 t | Dropping empty mass pays |
| 7 | Pick Your Fuel | 3 | Same payload, tighter budget | 5 t | Fuel trade-offs |
| 8 | Altitude Matters | 4 | Single stage to orbit, tier-1 tanks | 5250 kg | Nozzles and air pressure |
| 9 | Go to the Moon | 4 | Reach Moon orbit | — | Transfers, gravity zones |
| 10 | Land on the Moon | 4 | Powered descent and touchdown | — | Thrust-to-weight, fuel budgets |

Each mission teaches by the same loop: the player predicts an outcome, acts,
sees the result, then gets a short explanation. The same prompts become pre- and
post-questions if a classroom pilot happens later.

**Staging is announced at mission 3, not gated there.** The separator is a tier-1
part and mission 3's brief introduces it. From mission 3 onward the debrief
reports empty mass carried to orbit. The player chooses whether to use it for
three missions, and by the fourth it clearly pays.

**The payload ramp is what rewards staging**, from `npm run report:ssto`. A single
stage needs propellant of at least 4.16 times its dead mass on tier-1 parts,
falling to 2.20 on tier 3. Propellant one stage needs:

| Payload | Tier 1-2 | Tier 2 | Tier 3+ |
|---|---|---|---|
| 250 kg | 4.7 t | 3.5 t | 2.4 t |
| 500 kg | 5.9 t | 4.4 t | 3.0 t |
| 1 t | 8.1 t | 6.1 t | 4.2 t |
| 2 t | 12.7 t | 9.4 t | 6.5 t |
| 5 t | 26.2 t | 19.5 t | 13.4 t |

Nothing forbids the larger stack: it is heavier and dearer, not impossible. A
single stage that manages mission 6 is an earned answer.

**Mission 8 is the aerospike mission**, from `npm run report:aerospike`. Reach
orbit with 5250 kg on one stage with tier-1 tanks and every engine available.
Max payload by engine: sea-level bell 4325 kg, vacuum bell 4425 kg, mid-altitude
bell 4775 kg, aerospike 5725 kg. Restricting it to tier-1 tanks is the whole
mechanism: tier-3 tanks push a bell to 7.8 t and the mission teaches nothing.

**Mission 8 supplies 20 t of propellant, and no more.** That is this mission's
challenge, stated in its brief ("same fuel for everyone, now choose the engine").
It is not a building limit and applies to no other mission. Without it a bell
simply carries more: at 23 t the mid-altitude bell lifts 5700 kg and beats it.
Suggested display: a fuel gauge for the whole rocket that fills to 20 t.

**Deferred to the first update:** rendezvous (needs a target object, phasing and
the hardest planning UI in the game, and carries none of the engine or staging
teaching), plus tier 5 with the ion and nuclear engines.

---

## 7. Clearance tiers

Narrative: you are a startup receiving grants, with clearance for certain tiers
of parts. This motivates the unlock system better than "not unlocked yet".

| Tier | Narrative | Parts | Lesson |
|---|---|---|---|
| 1 | Seed grant | Solid booster, sea-level kerolox, small and medium tanks, pod, separator, parachute | Push versus weight, staging, first climb |
| 2 | Orbital clearance | Vacuum kerolox, steering thrusters, heat shield, large tanks | Orbit, circularising, coming home |
| 3 | Propellant research | Hydrolox core and upper, methalox | Fuel trade-offs, density against efficiency |
| 4 | Deep space clearance | Restartable hypergolic, landing legs, aerospike | Altitude compensation, powered descent |
| 5 | Experimental clearance | Nuclear thermal, ion, solar panels | Low thrust, very high efficiency, long burns |

---

## 8. Budget

**Per mission, as a design cap. Not a wallet.** Full refunds, free test flights,
no spend tracking, no commit step, no soft-lock. Cost is a bar in the builder
that must stay under a line, exactly like mass. There is no distinction between
a test flight and a real one, because with total refunds there is nothing to
track.

**Setting the cap: reference build plus 10%.** Author a reference build for each
mission, deliberately unoptimised, one engine type, round tank counts, generous
margin. `compile()` gives its cost; the cap is that plus 10%.

Two things fall out for free: an automated check that every mission's reference
build fits its own cap, and the tutorial's suggested build and the budget being
the same artifact so they cannot drift apart.

A cap tuned this way will comfortably fit a well-built single stage. That is
intended. The budget's job is to stop absurd overbuilding and give an optional
optimisation target through leftover-budget medals, not to gate staging.

**Medals:** leftover budget, and single-stage completion.

**Why cost cannot carry the staging lesson**, from `npm run report:economics`.
Cost to put 2 t in orbit: early parts 16,123 single versus 13,090 staged, a 19%
saving. Mid parts 9,397 versus 8,782, only 7%. Best parts 4,715 versus 5,017, so
a single stage is *cheaper*. At this scale the required mass ratio is only 3.4
and staging does not pay for the extra engine. It pays at the Moon mission:
7400 m/s makes one stage impossible on early and mid parts, and 85% more
expensive on the best.

Useful debrief nugget: across every scenario tested, from 1:10 orbit to real
Earth, the cheapest two-stage split puts 49% to 55% of the speed budget in the
booster.

---

## 9. Engines

Nine archetypes plus the aerospike. Engines are **data, not code**. Only solids
(no shutdown), electric (power draw) and nuclear need special handling.

1. Kerolox, sea level
2. Kerolox, vacuum
3. Hydrolox, core stage
4. Hydrolox, upper stage
5. Methalox
6. Solid booster
7. Hypergolic, restartable (landing engine)
8. Nuclear thermal
9. Ion / Hall electric
10. Aerospike

Plus RCS thrusters as a utility part. Cut on purpose: dual-bell and extendable
nozzles, hybrid motors, the small electric-pump launcher.

**Naming.** Role-based in-game names, with a "real-world counterpart" info card
giving the real figures and noting that this world's planets are 10 times
smaller. Avoids implying affiliation with real manufacturers, and most players
know no engine names anyway.

**Keep efficiency and relative trade-offs real; rescale absolute thrust and tank
sizes to the smaller world.** Store each engine's figures relative to the world
so a scale change rescales everything automatically. Players only see bars, so
nothing visible changes.

**Engine profile UI.** An SVG generated from parameters, plus at most six bars:
thrust, efficiency, weight, throttle range, restarts, and a special trait. Log
scale with decade ticks, because ion thrust is millions of times smaller than a
big kerolox engine and a linear bar would look empty. Colour identifies the
stat, fill level carries the value, and an icon and label are always present, so
it does not fail for colour-blind players. Tap for exact numbers.

**Ground engines and space engines must look and read differently.** A space
engine's bell is much bigger, so the gas expands more before it leaves. That
makes it better high up and worse near the ground:

| Preset rocket's engines | Sea level | Space |
|---|---|---|
| Ground engine: efficiency, thrust | 282 s, 105 kN | 311 s, 116 kN |
| Space engine: efficiency, thrust | 200 s, 11 kN | 348 s, 20 kN |

The space engine becomes the better one at about 5.8 km. On the preset upper
stage it is worth about 225 m/s over the ground engine (2113 against 1889) at
equal dry mass; the bigger bell should cost some mass in the parts data. The
player sees this in four places:

1. **Parts list:** a "best at" strip on every engine, green over the altitudes
   where it does well. The aerospike's is green nearly end to end.
2. **Builder:** a dismissible hint when a ground engine is on an upper stage
   ("A space engine would give this stage 225 m/s more speed"), and a warning
   when a space engine is on the bottom stage ("weak near the ground"). Never
   blocked. The figure comes from `compile()`.
3. **Flight:** the plume, see section 10.
4. **Debrief:** what the wrong choice cost in speed.

Compare engines on one shared efficiency scale. A bar showing each engine
against its own maximum reads 100% for both in space and hides the difference.

**The altitude slider is the best teaching object in the game.** Drag it and the
efficiency bar animates from sea level to vacuum. The aerospike stays nearly
full across the whole range while each bell peaks at one end and sags at the
other. That single interaction teaches altitude compensation before the mission
starts.

---

## 10. Visual effects

Open `tools/effects-prototype.html` to see the approved effects, and
`tools/effects-reentry.html` for reentry, `tools/effects-parachute.html` for the
parachute, `tools/effects-engines.html` for engine start, run and shutdown,
`tools/effects-clusters.html` for several engines together, and
`tools/effects-more-engines.html` for methalox, solid, landing, nuclear, ion,
aerospike and hydrolox space engines. `tools/effects-launch.html` is the launch from
the pad, and `tools/effects-launch-sizes.html` shows it resized for three very
different rockets. Those two are 15 MB each because a film is inside: open them in a
browser, but read `tools/launch-film/launch.template.html` and
`launch-sizes.template.html` instead.
Where these files and the prototype differ, the newer files win. They are references for the look,
separate from the game, and their sizes and curves are shaped by hand. Do not
copy their physics.

**Rules.**

- **Effects read, never calculate.** Air pressure, heat, throttle, fuel flow and
  engine count come from the simulation. Same rule as `compile()`: a plume must
  not be able to disagree with the physics.
- **Size every plume from that engine's real nozzle width** in the parts data.
  The flame leaves at exactly that width, with no gap and nothing beside the
  bell. The one deliberate gap is a space engine near the ground, below.
- **Canvas 2D, no engine or library.** Decided after the prototype showed it is
  enough. True bloom, if wanted, is one later post-process pass. Phaser is the
  fallback if Canvas ever falls short, since it keeps the physics as it is.
- **Exhaust must always be easy to see.** Real exhaust in space is almost invisible,
  but players read that as a missing graphic. Keep it see-through and clearly there.
- **One scale both ways.** Never stretch an effect buffer to the view: on a wide
  window it lifted the flame above the nozzle. Test wide, short and phone shapes.
- **Any dark backing comes from the flame picture itself**, or a black trail shows
  where there is no fire.
- **Plumes add up as numbers, not as light.** All engines write heat and thickness
  into one grid, and colour comes from the average heat at the end. Drawing each
  plume as light on top of the last burns clusters out to a white slab.
- **Demo timings are not game timings.** The solid booster in
  `effects-more-engines.html` burns out after 15 seconds only so nobody has to wait
  for it. Real large boosters burn for about two minutes. In the game a burn lasts
  until the propellant is gone, from `compile()`. Never copy 15 seconds into the
  parts data.
- **Flashes are rare and small.** Never flash again on a quick restart, and never more
  than three times in a second: repeated flashes can trigger seizures. The
  reduced-motion setting turns them off completely.
- **Know the source.** `tools/EFFECTS-SOURCES.md` lists the real engine behind each exhaust,
  what came from it and what is still a guess. Keep it up to date.
- **Particle counts adapt to the device**, and the reduced-motion setting turns
  off shake and flashes.

**Approved.**

| Effect | Look |
|---|---|
| Ground engine plume | Layered flame that starts at the nozzle edge. Shock diamonds near sea level stretch and fade by about 10 km. Widens a lot as air thins. |
| Space engine plume | Bigger bell. One shape that morphs from a tight beam to a see-through umbrella opening downwards, no separate middle beam, at 40% of a ground engine's spread. Near the ground the air squeezes the flame off the bell wall: it wobbles, flickers and leaves a gap at the rim. |
| Aerospike | From real footage. Near the ground the flame runs down the dark spike as thin bright lines, pinches to a point at the tip, then opens into one straight column with a row of darker ovals inside. **It never sways.** With less air it eases outwards by itself. Starts with smoke, then a flame below the spike that snaps up onto it. |
| Methalox | From real footage. See-through violet with brighter blue edges. Near the ground it runs dead straight and narrows down to the first bright spear; it swells and ripples only below that. White vapour drifts around the bell. |
| Solid booster | From real footage, made heavier on purpose. A straight, wide, golden beam with a white-hot core near the ground: it should look like the strongest engine on the rocket. Blinding flash at ignition, sparks, smoke lower down. Runs out in air with rolling fireballs and black smoke, then flames licking upwards. **In space there are no fireballs, black smoke or rising flames**: it fades, faint gas keeps leaking out, and slow glowing slag drifts away in straight lines. |
| Hydrolox space engine | Huge bell, frosted at the top. Cold hydrogen drifts out, a small spark lights it, then a pale blue umbrella. |
| Landing engine | From real footage. Two cold sprays touch and flash into fire, no igniter. Golden flame with orange edges near the ground, a warm see-through umbrella in space. Off at once: near the ground a last flame burns lazily inside the bell; in space only drops and vapour drift away. Restarts freely. |
| Colour by fuel | Kerolox orange and sooty. Hydrolox clear at the rim with a bright disc below, pale blue up high. Methalox violet. Hypergolic golden, paler in space. Solid golden, cannot be shut down. |
| Nuclear | Bright white, bell glows hot. A style choice so it can be seen: the real exhaust should be much fainter, and the engine card says so. The reactor glows first and thrust follows seconds later; after shutdown, cooling gas comes in pulses. Near the ground the hydrogen burns in the air, so the edges turn salmon. |
| Ion | From a real photo. A bright dot in the middle lights first, then a wide glowing ring, then a soft blue beam that fades into space. Works only in near-vacuum. |
| Kerolox start and stop | Orange fire and black smoke, then a clean jet. Near the ground the exhaust leaves the nozzle dark and lights up lower down. |
| Hydrolox start and stop | Sparks, white vapour, dull red flame, fireball, then it snaps clear with a white disc below. Stopping: the disc climbs, a messy yellow flame for about 1 s, then vapour. The bell stays frosted. |
| Space engine start and stop | Cold mist, green igniter flash, orange burst, then the umbrella. The bell glows red from the rim up after about 3 s and cools slowly. Its ribs are always drawn, hot or cold. |
| Several engines | Separate flames at the nozzles that run together lower down; side boosters stay separate near the ground. High up, one umbrella with brighter seams where plumes meet and, with three or more engines, a faint glow curling back up around them. Engines light in turn: middle first, then opposite pairs; side boosters before the core. A dead engine leaves a gap near the ground and the others fill it high up. |
| Launch from the pad | Follows Apollo 11 pad footage. Water jets first, then a dirty fireball, black smoke that the wind tears apart, white steam where the flame meets the water, clamps, falling ice, near white-out in the pad camera. See "The launch film" below. |
| Pad after a launch | Burnt black, worst around the hole and in the trench, under low dirty haze that clears over a minute or two. Soot is a second painting faded in, not a simulation. |
| Flameout | Sputters, collapses, vents a little vapour. |
| Explosion in air | Rising fireball, lingering smoke, pressure ring, debris slowed by drag. |
| Explosion in space | Short flash, evenly expanding vapour sphere, debris in straight lines, no smoke. |
| Reentry | In `effects-reentry.html`, which replaces the simpler version in the prototype. Starts faint high up, builds, then fades. One continuous wake, white-hot at whichever face meets the air. |
| Reentry burn-through | The hull is a grid of material and the plasma eats whatever it actually touches: glow, melt, gone, with the frame outlasting the skin and scorched metal behind the edge. **No scripted parts falling off.** A piece comes loose only when the burn has cut it free. Break-up is cracking, not a fireball. |
| Parachute | Follows wind-tunnel footage. The drogue lets go and drags the bag out in one unbroken pull; lines, then cloth as a streamer; air runs up the inside; the top fills while the mouth stays bunched; about 3 s **lopsided** with a dented top; then the rim snaps open at once, overshoots slightly and settles. The cloth cannot stretch, so narrow means long. Never open it evenly. |
| Stage separation | Spark ring; the dropped stage tumbles away. |

Fuel colours are recognisable families, not exact: real plume colour depends on
the exact exhaust mix.

### The launch film

The fire, smoke, steam and water at launch were simulated once in 3D and saved as a
film. The game only plays it, so nothing is simulated on the player's machine. It
plays in two layers, behind the rocket and in front of it. The rocket, engine flame,
glow, ice and haze are drawn live, so any design fits between the layers.
`tools/launch-film/README.md` explains how it was made and how to make another.

- **One film per fuel, resized for each rocket.** Kerosene is done. Hydrogen and solid
  come next. A rocket with mixed fuels uses the film of the fuel that gives most thrust.
- **Size** in real metres per film metre is `(liftoff thrust / 34000 kN) ^ 0.4`. Big
  smoky fires grow with their power to the 2/5. The pad, tower, arms and clamps use the
  same scale.
- **Speed:** true scale would be `1 / sqrt(size)`, but that is over too soon on a small
  rocket. The approved pace is that number to the power 0.36.
- **After lift-off the film follows the height**, not only the clock, so the flame leaves
  the pad when this rocket does. It may run between 0.45 and 1.12 of its normal pace.
- **Engines ease up to full power over the first 6 seconds** after the clamps open, or
  small rockets leap off the pad and look wrong. In the game this must be a real
  throttle in the flight model, never a visual trick: it costs under 10 m/s. Solid
  boosters cannot throttle, so they do leap.
- **The camera never slides sideways** during the climb. A slide reads as the rocket
  swerving.
- **Never fail silently.** Strict pages block embedded video, so the page decodes the
  film itself (WebCodecs) and falls back to a video element. If both fail it says so.
- **Ship only the far camera's film** in the game: about 5 MB instead of 11.
- **Keep it cheap.** Draw only the part of the film that has something in it, work out
  only the flame rows on screen, mix haze at a third of the sharpness, and let
  sharpness follow the machine.

Not solved yet: a wide rocket's outer flames land on the deck beside the hole, so wide
rockets need a wider one; shutting down on the pad makes smoke and water vanish in 2 s;
every launch has the same smoke shape. Not tested on a phone or in Safari.

**Still to design, with the slice that needs it.**

- Slice 2 or 3: steering thruster puffs.
- Moon missions: landing dust that flies in straight lines and drops at once.
- With the launch: a hydrogen film and a solid booster film.
- Polish: ignition flash, vapour cone near the speed of sound, clouds passing,
  fairings and side boosters, touchdown, sun glint and night side, sound that thins
  out with the air.

Effects still come after the builder. This section fixes the look, not the order.

---

## 11. Plain-language vocabulary

Show the plain label. After the player has done the thing, reveal the real term
in a "Learn more" line.

| Plain label | Real term |
|---|---|
| Efficiency | Specific impulse |
| Speed budget | Delta-v |
| Liftoff power | Thrust-to-weight ratio |
| High point / Low point | Apoapsis / Periapsis |
| Forward / Backward | Prograde / Retrograde |
| Planned burn | Maneuver node |
| Gravity zone | Sphere of influence |
| Steering nozzle | Gimbal |
| Separator | Decoupler |
| Restartable | Hypergolic |

---

## 12. Two information layers

**Layer 1, default:** bars, plain labels, airflow arrows, predicted orbit lines.
Nothing numeric is required to play.

**Layer 2, on demand:** exact figures and real terms, always one tap away, never
required.

| Place | Default | On tap |
|---|---|---|
| Engine card | 6 bars | Thrust in kN, Isp at sea level and vacuum, mass, throttle range, restarts |
| Builder readout | Mass, speed budget, liftoff power, cost bars | Per-stage speed budget, total mass, mass ratio, liftoff thrust-to-weight |
| Flight HUD | Speed, altitude, fuel bars | Velocity, altitude, remaining budget, burn time left |
| Map view | Orbit line with markers | Both altitudes, both speeds, period, time to planned burn |
| Planned burn | Drag handle, predicted line | Required speed change, burn duration, split into components |

One persistent **Engineer mode** switch pins Layer 2 open everywhere and swaps
plain labels for real terms. Default off, remembered between sessions, reachable
from the pause menu.

---

## 13. Debrief

Feedback after the fact, never restriction during. Every flight ends with what
happened, the number that mattered, and one line on why.

Metrics to report:

- Speed budget spent and still available.
- **Empty mass carried, and what it cost in speed.** "You carried 2.1 t of empty
  tank all the way up. Dropping it when it ran dry would have saved 340 m/s."
  This is the staging lesson's actual carrier, and it works for side boosters,
  vertical stacks or any configuration.
- Cost per kg to orbit, as the headline figure. It is the metric the industry
  uses and it makes waste legible in a way bars cannot.
- Worst air pressure, climb time, resulting orbit.

A player who ignores the debrief loses nothing. A player who reads it learns the
diagnosis rather than being prevented from making the mistake.

---

## 14. Out of scope for v1

Other planets. Free placement in the builder. Structural failure. Per-part
heating. Crews. Accounts. Ads. Multiplayer. Teacher tools. Rendezvous. Tier 5.

---

## 15. Build order

Vertical slices, each playable end to end. This round of work proved why: the
invisible planet, the inverted steering and the flat rocket were all invisible
to the design work and to the physics tests, and only playing it found them.

| Slice | What gets built | What playing it answers |
|---|---|---|
| 0 (done) | Flight model, preset rocket | Does the physics feel like a rocket |
| 1 | Parts as data, `compile()`, stats readout, hardcoded design | Do the numbers agree with hand calculation |
| 2 | Actions layer, then builder UI: tap-to-attach, 5 parts, touch and keyboard | **Does building on a phone work at all** |
| 3 | Mission framework, first two missions, debrief, budget cap | Does the teaching loop land |
| 4 | Engine roster, profile bars, altitude slider | Do the trade-offs read |
| 5 | Reentry, shield, parachute, Come Home | Is the facing rule intuitive |
| 6 | Remaining missions, tiers, clearance narrative | Pacing and difficulty |
| 7 | Polish, offline, privacy policy, web launch | Real players |

Slice 2 is the one to reach quickly, because it is where the project either
works or needs rethinking, and that is cheapest to discover early.

**The single file will not survive slice 2.** `docs/index.html` is already around
950 lines of script. Somewhere in slice 2 or 3 it should become modules with a
minimal build step, with the published page becoming output rather than source.
Better planned than discovered at 3000 lines.

---

**For the Moon missions.** `discPolygon()` assumes a disc centred on the planet
and needs a centre input. The map focus slides from the planet's centre to the
rocket and must slide from whichever body is being orbited. Re-run the
findability check on a Moon transfer.

### Size and staging decisions

**What limits rocket size: nothing.** One generous build space, wide and the same
in every mission, and no launch mass limit. A player may put stacks side by side,
and the old "20 t in one stack" limit is gone: do not
build it or test for it. Budget still caps each mission (section 8).

So staging is **rewarded** before the Moon and only becomes hard to avoid there:

| Best possible design, liftoff mass | One stage | Two stages |
|---|---|---|
| Mission 6, 5 t, tier 1 parts | 36.2 t | 29.0 t |
| Mission 6, 5 t, tier 2 parts | 27.7 t | 24.7 t |
| Moon, 1 t, tier 3 parts | 43.4 t | 23.2 t |

**Mission 6 accepts a single stage** as an earned solution, with no tier
restriction. The debrief carries the lesson: how much empty tank went to orbit
and what it cost in speed.

**Mission 8 fixes the propellant at 20 t**, decided because with no size limit a
bell can otherwise carry its way past the aerospike. Max payload on one stage,
tier 1:

| Propellant | Best bell | Aerospike |
|---|---|---|
| 20 t | 4775 kg | 5725 kg |
| 23 t | 5700 kg | 6775 kg |
| 26 t | 6625 kg | 7850 kg |

At equal propellant the aerospike always wins. The test suite should check that at
20 t it reaches orbit with 5250 kg and every bell falls short.

**Tank sizes.** Tank propellant should come from volume times density (kg/m3:
kerolox 1024, methalox 833, hydrolox 361, hypergolic 1173, solid 1750). That is
what makes hydrolox bulky, and so a real trade-off.

### Hangar: rockets inspired by real ones

After slice 4, once the full engine list exists. Sandbox only, unlocked as
rewards, so they never replace designing for a mission.

- **Lookalikes, not replicas.** Our own names and no logos, with "Inspired by the
  Saturn V" on the info card. Layout, fuels and stage proportions are kept; sizes
  shrink to the 1:10 world, and the card shows the real figures.
- **First three:** Saturn V (three stages, hydrolox above kerolox), Falcon Heavy
  (dropping side boosters), GSLV (solid, hypergolic and hydrolox in one rocket).
  Then Starship and SLS. The Space Shuttle is last or never: lopsided thrust
  needs work nothing else in v1 needs.
- **Exploded view.** Slides each part away from the one it is attached to, so it
  works on the player's own rockets too and can ship soon after the builder. Tap
  a part for its name, job and share of the mass.
- **Slice 2 builds none of this.** It only has to store each part's parent and attach
  node, as section 3 already says, because the exploded view reads that tree.

---

## 16. Distribution

**Web first.** GitHub Pages serves `docs/`. That link is what goes to teachers
and what gets uploaded to itch.io. A PWA manifest and service worker give
home-screen install and offline play, which is most of the "app" feel with none
of the store friction, and needs real hosting rather than a sandboxed preview.

**itch.io** as the public storefront: free, instant updates, devlogs, comments
and ratings. A self-contained single HTML file uploads directly without zipping.
Publishing needs to be 18 or have parental consent, which is a far lower bar
than the app stores, where a parent must *hold* the account under their own
legal name and card. Caveat: school networks often block itch.io, which is
exactly why the plain Pages link matters more for the teacher channel.

**App stores: optional, much later, probably never.** Google needs a closed test
with 12 testers opted in for 14 continuous days before a personal account can
publish; Apple costs 99 USD a year. The web build keeps the Capacitor path open
indefinitely, so nothing is lost by deferring.

**On measuring impact.** Raw download counts are weak evidence and admissions
readers discount them. Stronger: day-7 retention, levels completed, a pre/post
quiz showing measurable learning gain, and one to three teachers running it with
a class. One teacher with 25 students beats a thousand anonymous installs.

The strongest portfolio artifact is this repository: a validated physics engine
with 37 assertions plus a devlog showing the reasoning. That is checkable, and
it survives having five players or five thousand.
