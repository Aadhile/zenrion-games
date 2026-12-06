let meRaw = null;

function renderGameChips(library) {
  if (!library || !library.length) return '<span>—</span>';
  window.ZenrionGamesUI.registerGames(library, library);
  return `
    <div class="profile-lib-thumbs">
      ${library
        .map(
          (g) => `
          <div class="profile-lib-card" data-game-id="${g.id}" title="Click to view or play ${g.title}">
            <img src="${g.image || '/images/logo.jpg'}" alt="${g.title}" />
            <span>${g.title}</span>
          </div>`
        )
        .join('')}
    </div>
  `;
}

function wireGameChips(container) {
  container.querySelectorAll('.profile-lib-card').forEach((card) => {
    card.addEventListener('click', () => {
      window.ZenrionGamesUI.openGameModal(card.dataset.gameId, false);
    });
  });
}

(async function init() {
  if (!requireLogin()) return;

  const res = await authFetch('/api/profile/me');
  if (res.status === 401) return logout();
  meRaw = await res.json();

  renderSidebar('profile', meRaw);
  renderTopbar({ displayName: meRaw.displayName });

  const myCard = document.getElementById('myProfileCard');
  myCard.innerHTML =
    kvRows([
      ['Display name', meRaw.displayName],
      ['Email', meRaw.email],
      ['Joined', meRaw.joined],
    ]) +
    `<div style="margin-top:12px;"><div style="font-size:12px;color:var(--text-secondary);margin-bottom:4px;">Owned Games (click any cover to open/play)</div>${renderGameChips(meRaw.library)}</div>`;
  wireGameChips(myCard);

  document.getElementById('rawResponse').textContent = JSON.stringify(meRaw, null, 2);
})();

document.getElementById('toggleRaw').addEventListener('click', (e) => {
  e.preventDefault();
  const pre = document.getElementById('rawResponse');
  const link = document.getElementById('toggleRaw');
  const show = pre.style.display === 'none';
  pre.style.display = show ? 'block' : 'none';
  link.textContent = show ? 'Hide raw API response ▴' : 'Show raw API response ▾';
});

function kvRows(pairs) {
  return pairs
    .map(
      ([k, v]) => `
      <div class="kv-row"><span class="k">${escapeHtml(k)}</span><span class="v">${escapeHtml(v)}</span></div>`
    )
    .join('');
}

async function lookupProfile() {
  const id = document.getElementById('lookupId').value;
  const card = document.getElementById('lookupResult');
  card.style.display = 'block';

  const res = await authFetch(`/api/profile/${id}`);
  if (!res.ok) {
    const err = await res.json();
    card.innerHTML = `<div class="empty-state">${escapeHtml(err.error || 'Not found')}</div>`;
    return;
  }
  const data = await res.json();
  card.innerHTML =
    kvRows([
      ['Player ID', data.id],
      ['Display name', data.displayName],
      ['Email', data.email],
      ['Joined', data.joined],
    ]) +
    `<div style="margin-top:12px;"><div style="font-size:12px;color:var(--text-secondary);margin-bottom:4px;">Player Library</div>${renderGameChips(data.library)}</div>`;
  wireGameChips(card);
}
