# SLAUGHTERHOUSE

*You have been selected as an Avagad. Hunt. Kill. Destroy.*

![SLAUGHTERHOUSE cover](art/cover.png)

3D first-person arcade gore shooter built with Three.js, styled in black, white and sharp red. No build step; every texture, model and sound is generated in code.

> **Disclaimer.** "The Gaddis" are a fictional gang named after a game made by the developer's friends. The name does not refer to, depict or represent the Gaddi people of Himachal Pradesh, anyone with the surname Gaddi, or any real ethnic, religious, cultural or social group. The game does not endorse harm or violence toward any real person or community. The game shows this notice before play starts.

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
| 1–2 / wheel | chainsaw · shotgun |
| E | eat a cut-off body part for health |
| R | restart |
| Esc | free the mouse |
| M | mute |

## Tutorial
Starting a run puts full-screen red title cards over the game (Anton type). Each one lands with a low, scary bass hit: a sub-bass drop, a dark beating drone and a rumble, driven into a soft clipper so it carries on small speakers. The song ducks under it. A card fills the screen for about 3 seconds, and there is a 2-second pause between cards:

1. **KILL**
2. **PRESS 2 / SHOTGUN**: shrinks to a banner at the top and stays until you switch weapons.
3. **SAW THEIR / CORPSE**: after your first kill. It stays until you cut a body with the chainsaw.
4. **EAT / THEIR LIMBS**: stays until you eat a severed part.

**GET THE / TWO KEYS** breaks in the first time you leave the start yard, whatever step you are on. Afterwards, the banner that was up comes back.

It plays from the title and again on restart, until you have finished it once (`js/tutorial.js`).

## Level
One large night-time district (96 × 80 m): a start yard, a roofed metal warehouse, an office block with corridors, a street, a loading dock, a tiled slaughterhouse and an exit courtyard.
- Roll-up shutter doors open when you walk up to them; enemies chasing you open them too.
- The slaughterhouse door needs the **white key** (in the office block); the courtyard door needs the **red key** (in the slaughterhouse).
- Reach the exit pad to finish. Score adds a time bonus and a massacre bonus for killing everyone.

## Look
A post-process grade turns the whole scene black and white and keeps only strong reds (blood, red lights, the exit beam), plus film grain and a vignette. The interface uses a Swiss, Helvetica-style layout.

## Enemies
Every Gaddi is generated: unique painted face (eyes, brows, stubble/beard, scars, face tattoos), build and height, outfit (printed tees, tanks, hoodies, leather jackets; jeans, cargos, track pants), and accessories (beanies, caps, bandanas, shades, gold chains, watches, tattoos).
- **Thug**: fast, nail bat.
- **Gunner**: keeps distance, strafes, pistol.
- **Brute**: huge, shirtless, tattooed, machete; slow but tanky and hits hard.

## Weapons
- **Chainsaw**: hold it against a body part and it digs in. A gash opens where the blade touches, then widens and deepens, and bone (ribs on the chest) starts to show. Blood and meat are thrown off the chain. The enemy is pinned on the blade, thrashing and screaming. Hold long enough and you cut through: head (decapitation), an arm or a leg comes off, or the belly opens and the guts slide out and hang. Moving the blade opens a new gash. You can also keep cutting a corpse, all the way through to saw it in half.
- **Shotgun**: 12 pellets. Every pellet that hits leaves a bleeding hole on the exact part it struck, plus an exit spray of blood and bits behind the target. Close blasts that put several pellets in one spot blow out a ragged crater with bone showing. The part that took most of the blast can come off (a head blown apart, a limb torn away), the body is thrown back by the impact, and point-blank shots gib.

## Gore system
- Damage is per body part (head, torso, each arm and leg); headshots do 2.6x damage. Limbs shot to pieces come off; losing a leg drops the enemy.
- Severed arteries spurt in pulses, in time with a heartbeat, and weaken as the body bleeds out. Wounded enemies leave a dripping trail.
- Gibs are lumpy, wet meat, bone and skull shards, brain matter and guts. They bounce, then slide and leave smears.
- Blood flying through the air is liquid droplets stretched along their motion, plus a fine mist from fast impacts. Fast drops splash when they land. Blood running down walls leaves drip trails. Screen blood runs down in drips.

### Ragdolls (`js/ragdoll.js`)
Dead enemies go limp. Each body is a set of joints (pelvis, chest, head, shoulders, elbows, hands, hips, knees and feet) held together by sticks and simulated with Verlet physics at 120 steps a second. The body's existing bone groups are turned to follow the joints, so every wound, gash and stump rides along. Knees only bend the right way. Bodies collide with the floor, walls, crates and closed doors. Shotgun pellets shove the part they hit, the chainsaw makes the body shudder as it cuts and slices it apart exactly where the blade goes through (a cut mid-forearm takes the hand and forearm, a cut through the skull takes the top of the head, a torso cut at any height splits the body there, with both halves staying ragdolls; the cut meshes are clipped along the cut plane and capped with flesh and bone), and walking through a body pushes it aside. Parts that are cut or blown off drop out of the simulation, and bodies that stop moving go to sleep to save time.

### Blood on the screen (`js/screenblood.js`)
Blood that hits the camera is simulated as liquid on glass: each impact leaves a ragged blob, a fine spray and tapering streaks. Heavy beads run down the screen, wander slightly, swallow the smaller drops they meet and leave a thinning trail until they run out; light ones stick and dry. A shader turns the thickness into liquid with merged edges, refraction of the scene behind, colour that deepens with thickness and a specular glint.

### Eating body parts
Severed limbs, heads and other cut-off parts can be eaten for health. Stand near one and press **E**: the weapon drops away and your fists lift the actual piece to your mouth. You take three tearing bites, each one clipping the end off the piece and leaving a bloody bite face with bone; the view bobs while you chew, then you swallow and the weapon comes back. Each bite heals a third (8 to 35 in all, up to 100 health) and splatters blood across the bottom of the screen and onto the floor. The sounds are CC0 Freesound recordings of biting, wet chewing, squelching and swallowing.

## Sound
- Recorded CC0 sounds from Freesound in `sounds/` (credits in `sounds/CREDITS.md`): four shotgun blasts and a pump, eight male screams and five pain grunts, gore splats and bone crunches, bites, chewing, squelches and gulps for eating, and a chainsaw built from two seamless loops (idle and cutting) that cross-fade as the blade bites, slowing slightly in meat. A random take is picked each time, with slight pitch variation.
- Background music: `sounds/kill_everyone.mp3` loops under everything at a low level so the gore stays on top (provided by the game's owner).
- A generative creepy piano soundtrack (slow dissonant notes, low clusters and a fragile music-box phrase, through reverb) is synthesized live.
- If a sound file fails to load, the synthesized version plays instead. Sample groups are listed in `SAMPLE_FILES` in `js/audio.js`.

### Liquid blood (`js/fluid.js`)
The floor carries a GPU height-field fluid simulation (8 texels per metre over the whole map). Every droplet, gib, wall drip and bleeding corpse adds volume where it lands. Each step, blood thicker than a thin film flows to lower neighbours, over a slightly uneven floor, so pools spread into organic shapes, run along dips, gather against walls and stop once they thin out. Walls and crates block the flow, and open doors let it pass. Volume is conserved. The fresh part of each pool dries over about 40 seconds, so it goes from glossy wet red to dull, nearly black stains. Pools are drawn as a lit, glossy surface whose normals come from the blood's depth, so lamps reflect off them.

## Layout
- `js/game.js`: renderer, world, procedural textures, gore, AI, weapons, HUD
- `js/fluid.js`: liquid blood simulation and floor rendering
- `js/humans.js`: procedural enemy characters (faces, outfits, accessories, skeleton)
- `js/level.js`: level map (ASCII grid, 2 m per cell), generated by `tools/make_level.py`
- `tools/make_level.py`: builds the level and checks that every area and the key order are reachable
- `js/audio.js`: synthesized WebAudio sound effects
- `css/style.css`: HUD, title, disclaimer and results screens
- `js/tutorial.js`: the red title-card tutorial
- `art/cover.html`: the 3:4 portrait cover poster, rendered to `art/cover.png` over a frame captured from the game (`art/frame.png`)
