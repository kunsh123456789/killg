# Put your game on the shelf

Any game that runs in a browser can go on the shelf. There are two ways.

## A. Host the game here
1. Fork this repository on GitHub.
2. Copy `template/my-game/` to `games/<your-game-name>/` (lowercase, dashes: `games/space-frogs/`).
3. Put your game's files in that folder. The page that starts it must be `index.html`.
   - Use **relative** links (`js/game.js`, not `/js/game.js`), because your game is served from `/games/<your-game-name>/`.
   - No build step runs for your game, so commit the built files (for example a Vite/Unity/Godot web export's output folder).
4. Edit `shelf.json` (see below). Optional: add a cover image named `cover.png` (or `.jpg`, `.webp`, `.gif`, `.svg`), 3:4 portrait, around 600×800.
5. Open a pull request. The **Shelf check** runs automatically; once it's green and merged, your game is on the shelf.

## B. Your game is already online somewhere else
Do the same, but your folder only needs `shelf.json` (and a cover if you like), with a `url` pointing to your game:
```json
"url": "https://your-game.vercel.app"
```

## shelf.json
```json
{
  "title": "Space Frogs",
  "author": "Your Name",
  "description": "One or two sentences about the game.",
  "tags": ["platformer", "2D"],
  "controls": "Arrow keys + Space",
  "mature": false,
  "color": "#3a7bff",
  "added": "2026-12-18"
}
```
| Field | Needed? | What it is |
|---|---|---|
| `title` | yes | Up to 60 characters. |
| `author` | yes | Your name or handle, up to 40 characters. |
| `description` | no | Up to 300 characters. |
| `tags` | no | Up to 6 short words; they become filters on the shelf. |
| `controls` | no | Short, e.g. `WASD + mouse`. |
| `mature` | no | `true` for gore, strong violence or adult themes. Shows an 18+ badge. |
| `color` | no | Box colour when there's no cover image, like `#ff1a1a`. |
| `added` | no | Date `YYYY-MM-DD`; newest games go first. |
| `url` | only for B | Where the game is hosted, starting with `https://`. |

Check it before you open the pull request:
```
node scripts/build-shelf.mjs --check
```

## Rules
- Only add games you made (or made with friends who agree).
- Don't touch other people's game folders.
- Mark anything violent or adult as `"mature": true`.
- Games about real people or groups must not target or demean them.
