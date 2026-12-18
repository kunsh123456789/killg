// Builds games.json from every games/<slug>/shelf.json.
// Run: node scripts/build-shelf.mjs        (writes games.json)
//      node scripts/build-shelf.mjs --check (only validates; exits 1 on errors)
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const gamesDir = join(root, 'games');
const check = process.argv.includes('--check');
const errors = [];
const games = [];
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const COVER_EXT = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'];

for (const slug of readdirSync(gamesDir).sort()) {
  const dir = join(gamesDir, slug);
  if (!statSync(dir).isDirectory()) continue;
  const where = `games/${slug}`;
  if (!SLUG.test(slug)) errors.push(`${where}: folder name must be lowercase letters, digits and dashes`);
  const manifest = join(dir, 'shelf.json');
  if (!existsSync(manifest)) { errors.push(`${where}: missing shelf.json`); continue; }
  let m;
  try { m = JSON.parse(readFileSync(manifest, 'utf8')); }
  catch (e) { errors.push(`${where}/shelf.json: not valid JSON (${e.message})`); continue; }

  const str = (k, max, required) => {
    const v = m[k];
    if (v === undefined || v === '') { if (required) errors.push(`${where}/shelf.json: "${k}" is required`); return undefined; }
    if (typeof v !== 'string') { errors.push(`${where}/shelf.json: "${k}" must be text`); return undefined; }
    if (v.length > max) errors.push(`${where}/shelf.json: "${k}" is longer than ${max} characters`);
    return v.trim();
  };
  const title = str('title', 60, true);
  const author = str('author', 40, true);
  const description = str('description', 300, false) || '';
  const controls = str('controls', 60, false);
  const added = str('added', 10, false);
  if (added && !/^\d{4}-\d{2}-\d{2}$/.test(added)) errors.push(`${where}/shelf.json: "added" must look like 2026-12-18`);
  let color = str('color', 7, false);
  if (color && !/^#[0-9a-fA-F]{6}$/.test(color)) { errors.push(`${where}/shelf.json: "color" must look like #ff1a1a`); color = undefined; }
  let tags = m.tags ?? [];
  if (!Array.isArray(tags) || tags.some(t => typeof t !== 'string' || t.length > 20)) {
    errors.push(`${where}/shelf.json: "tags" must be a list of short words`); tags = [];
  }
  tags = tags.slice(0, 6).map(t => t.trim()).filter(Boolean);

  // Where the game is played: its own index.html here, or an outside https link.
  let url;
  if (m.url !== undefined) {
    if (typeof m.url !== 'string' || !/^https:\/\//.test(m.url)) errors.push(`${where}/shelf.json: "url" must start with https://`);
    else url = m.url;
  } else if (existsSync(join(dir, 'index.html'))) {
    url = `/games/${slug}/`;
  } else {
    errors.push(`${where}: needs an index.html, or a "url" in shelf.json pointing to where the game is hosted`);
  }

  const coverFile = COVER_EXT.map(e => `cover.${e}`).find(f => existsSync(join(dir, f)));
  if (!title || !author || !url) continue;
  games.push({
    slug, title, author, description, tags, url,
    external: !url.startsWith('/'),
    cover: coverFile ? `/games/${slug}/${coverFile}` : null,
    controls: controls || null,
    mature: m.mature === true,
    color: color || null,
    added: added || null,
  });
}

if (errors.length) {
  console.error(`Shelf check failed:\n  - ${errors.join('\n  - ')}`);
  process.exit(1);
}
games.sort((a, b) => (b.added || '').localeCompare(a.added || '') || a.title.localeCompare(b.title));
if (!check) writeFileSync(join(root, 'games.json'), JSON.stringify({ games }, null, 2) + '\n');
console.log(`Shelf OK: ${games.length} game${games.length === 1 ? '' : 's'}${check ? '' : ' written to games.json'}.`);
