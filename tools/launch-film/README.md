# The launch film

The fireball, black smoke, steam and water at launch are not worked out while the
game runs. They were simulated once, in 3D, for one pad, and saved as a short film.
The page plays that film in two layers, one behind the rocket and one in front, and
draws the rocket, the engine flame and the glow live.

**Nobody needs any of this to play the game or to use the film.** It is here so the
film can be made again, for example for another fuel. It needs a C compiler with
OpenMP, zlib, ffmpeg, and Python with numpy, Pillow and OpenCV.

| File | What it does |
|---|---|
| `sim.c` | The gas simulation: half-metre cells, 240 x 128 x 48 m |
| `rend.c` | Lights the gas and films it from both cameras. The water is made here too |
| `film.py` | Runs `rend` over every moment and encodes both films |
| `haze.py`, `haze.json` | The leftover haze after a launch, cut from the same smoke |
| `boxes.py`, `build.py` | Put the films into a page |
| `light.txt` | How bright the fire is in each picture. The page lights the pad with it |
| `films.mjs` | Takes the films back out of the built page |
| `launch.template.html` | The launch page without its films. **Read and edit this one** |
| `launch-sizes.template.html` | The three-rocket page without its films |

The built pages, `tools/effects-launch.html` and `tools/effects-launch-sizes.html`,
are about 15 MB each because the films are inside. Do not read them whole.

## Change a page

```bash
node films.mjs
python3 build.py wide.mp4 near.mp4 light.txt launch.template.html ../effects-launch.html
python3 build.py wide.mp4 near.mp4 light.txt launch-sizes.template.html ../effects-launch-sizes.html
```

## Make a new film

About an hour and a half on two processor cores, and 5 GB of disk.

```bash
gcc -O3 -march=native -ffast-math -fopenmp sim.c -o sim -lz -lm
gcc -O3 -march=native -ffast-math -fopenmp rend.c -o rend -lz -lm
mkdir cubes && ./sim 0.5 48 2 22 cubes     # cell size, steps a second, steps per picture, seconds
python3 film.py near.mp4 wide.mp4          # writes near.mp4.log: that is the new light.txt
for f in 450 498 546; do PLAIN=1 ./rend cubes $f $((f+1)) 1 -120 120 0 64 1200 > plate_$f.raw; done
python3 haze.py
```

Try `./sim 1 24 2 13 cubes` first: eight times fewer cells, done in about two minutes.

Traps already hit:

- Halving the pressure step (`vcyc`) to save time makes the smoke vanish.
- The coarse test makes far less smoke than the real run. Judge amounts on the real one.
- Check the flame column after any change to the wind: only the black smoke may lean.
