# Which engine each exhaust is based on

The effects were drawn by hand after studying recordings of real engines, except the
launch, which is a 3D gas simulation made for this game. No footage is stored in this
repository or used in the game.

| Our engine | Based on | Taken from it | Still a guess |
|---|---|---|---|
| Kerolox, ground | F-1 (Saturn V, Apollo 11 launch) | Orange fire and black smoke first; exhaust leaves the nozzle dark and lights up lower down | Shutdown |
| Kerolox, space | Merlin Vacuum (Falcon 9, IXPE mission) | Cold mist, green igniter flash, orange burst, bell glowing from the rim up | Umbrella is brighter than real, on purpose |
| Hydrolox, ground | RS-25 (Space Shuttle and a NASA Stennis test) | Sparks, vapour, fireball, snap to a clear jet with a white disc; messy yellow flame at shutdown | |
| Hydrolox, space | none | | All of it, based on our other hydrolox and space engines |
| Methalox | SpaceX Raptor 3, plus an earlier Raptor night test | See-through violet, blue edges, small pointed burst, vapour around the bell. The night test is overexposed: do not copy its large white burst | Start and shutdown |
| Solid booster | SLS solid rocket booster (NASA ground test) | Blinding flash, golden flame, fireballs and lazy flames at the end | Straighter and heavier than real, on purpose. The end in space. The 15 s burn is a demo timing only |
| Landing engine | ARRC hydrogen peroxide hypergolic engine (Taiwan, June 2024) | Cold spray, flash with sparks, golden flame, collapse, burning drops | Flame shape: that chamber had no nozzle. Look in space |
| Nuclear | NERVA | Hydrogen burning salmon-orange near the ground | Start and shutdown. Bright white in space is a style choice |
| Ion | Rocket Lab Hall thruster | Bright dot in the middle, wide glowing ring, soft fading beam | Start and stop |
| Aerospike | Environmental Aeroscience aerospike, a **solid** motor | Dark spike, bright lines pinching to a point, straight column with darker ovals, start and stop | Colour for liquid fuel, and everything above ground level |
| Launch from the pad | Saturn V (Apollo 11, pad camera E-8) | Order and timing, fireball colours, black smoke, ice, glare, burnt pad under low haze with small fires | Water jets, black smoke lasting longer than real on purpose, everything on rockets of other sizes |
| Several engines together | none | | How the plumes merge and the lighting order |

The parachute follows a wind-tunnel test of a disc-gap-band parachute. Reentry and the
older effects in `effects-prototype.html` have no footage behind them.

When an effect changes because of a new engine clip, update its row in the same commit.
