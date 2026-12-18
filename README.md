# Kill the Gang

Arcade, Doom-style first-person gore shooter. Plain HTML5 canvas raycaster with no build step and no asset files. Textures, sprites and sound are all generated in code.

## Run
Open `index.html` in a browser (or `python3 -m http.server` and visit http://localhost:8000).

## Controls
| Key | Action |
|---|---|
| WASD | move (Shift = run) |
| Mouse | aim (click the game to grab the mouse) |
| Left click / Space | attack |
| 1–4 / wheel | fists · chainsaw · pistol · shotgun |
| R | restart |
| M | mute |

## Layout
- `js/main.js`: engine, game loop, combat, gore, AI, HUD, weapon view
- `js/level.js`: test world map (ASCII grid)
- `js/sprites.js`: procedural enemy frames, gibs, pickups, decals
- `js/textures.js`: procedural wall textures
- `js/audio.js`: synthesized WebAudio sound effects
