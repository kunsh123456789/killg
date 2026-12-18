(() => {
  const $ = s => document.querySelector(s);
  const shelfEl = $('#shelf'), tagsEl = $('#tags'), q = $('#q'), dlg = $('#detail');
  let games = [], activeTag = null;
  const PER_ROW = () => Math.max(2, Math.floor((shelfEl.clientWidth - 40) / 190));

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // A stable colour per game when it has none of its own.
  function hue(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return Math.round(((h % 1000) / 1000 * 0.618 * 1000) % 1 * 360 + (h % 360)) % 360; }
  function accent(g) { return g.color || `hsl(${hue(g.slug)} 70% 55%)`; }

  function coverHTML(g, big) {
    if (g.cover) return `<img src="${esc(g.cover)}" alt="" loading="lazy">`;
    return `<div class="gen" style="--a:${accent(g)}"><span class="gen-t${big ? ' big' : ''}${Math.max(...g.title.split(/\s+/).map(w => w.length)) > 7 ? ' long' : ''}">${esc(g.title)}</span><span class="gen-b">${esc(g.author)}</span></div>`;
  }

  function boxHTML(g, i) {
    return `<button class="box" data-i="${i}" style="--a:${accent(g)}" aria-label="${esc(g.title)} by ${esc(g.author)}">
      <span class="spine"></span>
      <span class="face">${coverHTML(g)}${g.mature ? '<span class="badge">18+</span>' : ''}${g.cover ? `<span class="plate"><b>${esc(g.title)}</b><i>${esc(g.author)}</i></span>` : ''}</span>
    </button>`;
  }

  function matches(g) {
    if (activeTag && !g.tags.some(t => t.toLowerCase() === activeTag)) return false;
    const s = q.value.trim().toLowerCase();
    if (!s) return true;
    return [g.title, g.author, g.description, ...g.tags].join(' ').toLowerCase().includes(s);
  }

  function render() {
    const list = games.map((g, i) => [g, i]).filter(([g]) => matches(g));
    $('#count').textContent = `${list.length} of ${games.length} game${games.length === 1 ? '' : 's'} on the shelf`;
    if (!list.length) {
      shelfEl.innerHTML = games.length
        ? '<p class="empty">Nothing on the shelf matches that.</p>'
        : '<p class="empty">The shelf is empty. Be the first to add a game.</p>';
      return;
    }
    const n = PER_ROW(), rows = [];
    for (let k = 0; k < list.length; k += n) rows.push(list.slice(k, k + n));
    // Always draw at least two planks so the shelf looks like furniture.
    while (rows.length < 2) rows.push([]);
    shelfEl.innerHTML = rows.map(r => `<div class="row"><div class="items">${r.map(([g, i]) => boxHTML(g, i)).join('')}</div><div class="plank"></div></div>`).join('');
  }

  function renderTags() {
    const counts = {};
    games.forEach(g => g.tags.forEach(t => { const k = t.toLowerCase(); counts[k] = (counts[k] || 0) + 1; }));
    const tags = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b));
    tagsEl.innerHTML = [`<button data-t="" class="${activeTag ? '' : 'on'}">All</button>`]
      .concat(tags.map(t => `<button data-t="${esc(t)}" class="${activeTag === t ? 'on' : ''}">${esc(t)}</button>`)).join('');
  }

  function open(g) {
    $('#dCover').innerHTML = coverHTML(g, true);
    $('#dCover').style.setProperty('--a', accent(g));
    $('#dTitle').textContent = g.title;
    $('#dBy').textContent = `Made by ${g.author}`;
    $('#dDesc').textContent = g.description;
    const meta = [];
    if (g.controls) meta.push(['Controls', g.controls]);
    if (g.tags.length) meta.push(['Tags', g.tags.join(', ')]);
    if (g.added) meta.push(['Added', g.added]);
    if (g.external) meta.push(['Hosted', new URL(g.url).host]);
    $('#dMeta').innerHTML = meta.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('');
    $('#dMature').hidden = !g.mature;
    const play = $('#dPlay');
    play.href = g.url;
    play.textContent = g.external ? 'Play (opens their site)' : 'Play';
    if (g.external) { play.target = '_blank'; play.rel = 'noopener'; } else { play.removeAttribute('target'); play.removeAttribute('rel'); }
    history.replaceState(null, '', `#${g.slug}`);
    dlg.showModal();
  }

  shelfEl.addEventListener('click', e => { const b = e.target.closest('.box'); if (b) open(games[+b.dataset.i]); });
  tagsEl.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; activeTag = b.dataset.t || null; renderTags(); render(); });
  q.addEventListener('input', render);
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener('close', () => history.replaceState(null, '', location.pathname));
  let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(render, 120); });

  fetch('/games.json', { cache: 'no-store' })
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(d => {
      games = d.games || [];
      renderTags(); render();
      const hit = games.find(g => g.slug === decodeURIComponent(location.hash.slice(1)));
      if (hit) open(hit);
    })
    .catch(() => { shelfEl.innerHTML = '<p class="empty">Could not load the shelf. Try refreshing.</p>'; });
})();
