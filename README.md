# Kill the Gang

3D first-person arcade gore shooter built with Three.js. No build step; every texture, model and sound is generated in code.

## Play
Serve the folder over HTTP (ES modules don't load from `file://`):

```
python3 -m http.server 8000
```

then open http://localhost:8000. Three.js loads from the jsDelivr CDN.

## Controls
| Key | Action |
|---|---|
| WASD | move (Shift = run) |
| Mouse | aim (click the game to capture the mouse) |
| Left click / Space | attack |
| 1–4 / wheel | fists · chainsaw · pistol · shotgun |
| R | restart |
| M | mute |

## Enemies
Every gang member is generated: unique painted face (eyes, brows, stubble/beard, scars, face tattoos), build and height, outfit (printed tees, tanks, hoodies, leather jackets; jeans, cargos, track pants), and accessories (beanies, caps, bandanas, shades, gold chains, watches, tattoos).
- **Thug**: fast, nail bat.
- **Gunner**: keeps distance, strafes, pistol.
- **Brute**: huge, shirtless, tattooed, machete; slow but tanky and hits hard.

## Gore system
- Hits are located per body part (head, torso, each arm and leg); headshots do 2.6x damage.
- Limbs shot to pieces come off; losing a leg drops the enemy.
- Fist kills rip off a head or an arm; chainsaw kills cut the body in half; close shotgun kills blow it apart; headshot kills pop the head.
- Shots leave visible wounds on the body; stumps show bone.
- Blood particles splash and leave decals on floors and walls; stumps spurt; pools grow under corpses.

## Layout
- `js/game.js`: renderer, world, procedural textures, gore, AI, weapons, HUD
- `js/humans.js`: procedural enemy characters (faces, outfits, accessories, skeleton)
- `js/level.js`: test world map (ASCII grid, 2 m per cell)
- `js/audio.js`: synthesized WebAudio sound effects
- `css/style.css`: HUD and title screen
