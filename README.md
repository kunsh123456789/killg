# The Shelf

One shelf for all the browser games made by Kunsh and friends. Each game sits on the shelf as a box; click one to see what it is and play it.

## How it works
- Every game lives in its own folder under `games/` with a small `shelf.json` describing it.
- `scripts/build-shelf.mjs` reads every `shelf.json` and writes `games.json`, which the shelf page (`index.html`, `shelf.css`, `shelf.js`) shows.
- Vercel runs that script on every deploy (see `vercel.json`), so a merged pull request puts the game on the live shelf.
- A GitHub Action (`.github/workflows/shelf-check.yml`) checks every pull request so a broken `shelf.json` can't break the shelf.

Friends: see **[CONTRIBUTING.md](CONTRIBUTING.md)** to add your game.

## Games
| Game | Maker | Folder |
|---|---|---|
| Kill the Gaddis | Kunsh | `games/kill-the-gaddis/` |

## Run it locally
```
node scripts/build-shelf.mjs
python3 -m http.server 8000
```
Then open http://localhost:8000.

## Put it on Vercel (one time)
1. Sign in at vercel.com with GitHub.
2. **Add New → Project**, import `kunsh123456789/killg`.
3. Leave the settings as they are (`vercel.json` already sets the build) and press **Deploy**.
4. Under **Settings → Git**, set the production branch to the branch you merge games into.

The shelf is then live at `https://<project-name>.vercel.app`, and every merge redeploys it.
