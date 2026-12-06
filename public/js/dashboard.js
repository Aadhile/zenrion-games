(async function init() {
  const token = getToken();
  const res = token ? await authFetch('/api/dashboard') : await fetch('/api/dashboard');
  const data = await res.json();

  let me = null;
  if (token && data.authenticated) {
    const meRes = await authFetch('/api/profile/me');
    if (meRes.ok) {
      me = await meRes.json();
    } else if (meRes.status === 401) {
      localStorage.removeItem('zenrion_token');
    }
  } else if (token && !data.authenticated) {
    localStorage.removeItem('zenrion_token');
  }

  const catalog = data.catalog && data.catalog.length
    ? data.catalog
    : [data.hero, ...data.library, ...data.recommended];

  window.ZenrionGamesUI.registerGames(catalog, data.library);

  const params = new URLSearchParams(window.location.search);
  let activeTab = params.get('tab') || 'discover';
  let searchQuery = '';
  let heroIndex = 0;

  const spotlightGames = [
    data.hero,
    ...catalog.filter((g) => g.id !== data.hero.id).slice(0, 3),
  ];

  function getOwnedGames() {
    const claimed = JSON.parse(localStorage.getItem('zenrion_claimed_games') || '[]');
    const seen = new Set();
    const list = [];
    [...data.library, ...catalog.filter((g) => claimed.includes(g.id))].forEach((g) => {
      if (g && !seen.has(g.id)) {
        seen.add(g.id);
        list.push(g);
      }
    });
    return list;
  }

  function syncSidebarAndTabs() {
    const navKey = activeTab === 'discover' ? 'dashboard' : activeTab;
    renderSidebar(navKey, me);
    renderTopbar(me || (data.displayName ? { displayName: data.displayName } : null));

    document.querySelectorAll('#storeTabs .store-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === activeTab);
    });
  }

  function renderHero() {
    const current = spotlightGames[heroIndex] || data.hero;
    const heroEl = document.getElementById('hero');
    heroEl.innerHTML = `
      <img class="hero-bg-img" src="${current.image}" alt="${current.title}" />
      <div class="hero-scrim"></div>
      <div class="hero-content">
        <span class="hero-tag">&#9889; ${current.badge || 'FEATURED'}</span>
        <h2>${current.title}</h2>
        <p>${current.description || ''}</p>
        <div class="hero-actions">
          <button class="btn btn-primary" type="button" id="heroPlayBtn">&#9654; Play Now</button>
          <button class="btn btn-secondary" type="button" id="heroInfoBtn">Game Details</button>
          <span class="hero-price">${window.ZenrionGamesUI.isOwned(current.id) ? 'IN LIBRARY' : (current.price || 'Free')}</span>
        </div>
      </div>
    `;

    heroEl.onclick = (e) => {
      if (e.target.closest('button')) return;
      window.ZenrionGamesUI.openGameModal(current.id, false);
    };
    document.getElementById('heroPlayBtn').onclick = () => window.ZenrionGamesUI.openGameModal(current.id, true);
    document.getElementById('heroInfoBtn').onclick = () => window.ZenrionGamesUI.openGameModal(current.id, false);

    const railEl = document.getElementById('spotlightRail');
    railEl.innerHTML = spotlightGames
      .map(
        (g, idx) => `
        <div class="spotlight-item ${idx === heroIndex ? 'active' : ''}" data-spot-idx="${idx}">
          <img src="${g.image}" alt="${g.title}" />
          <div class="spotlight-meta">
            <div class="spotlight-title">${g.title}</div>
            <div class="spotlight-sub">${g.price || 'Free'}</div>
          </div>
        </div>`
      )
      .join('');

    railEl.querySelectorAll('.spotlight-item').forEach((item) => {
      item.addEventListener('click', (e) => {
        const idx = Number(item.dataset.spotIdx);
        if (e.target.tagName === 'IMG' && idx === heroIndex) {
          window.ZenrionGamesUI.openGameModal(spotlightGames[idx].id, false);
          return;
        }
        heroIndex = idx;
        renderHero();
      });
    });
  }

  function renderFreeGames() {
    const freeGames = catalog.filter((g) => g.price === 'Free');
    const freeBanner = document.getElementById('freeGamesBanner');
    freeBanner.style.display = activeTab === 'discover' && !searchQuery ? 'block' : 'none';

    const freeGrid = document.getElementById('freeGrid');
    freeGrid.innerHTML = freeGames
      .map(
        (g) => `
        <div class="free-card" data-game-id="${g.id}">
          <div class="free-thumb-wrap">
            <img src="${g.image}" alt="${g.title}" />
          </div>
          <div class="free-ribbon">Free Now</div>
          <div class="free-title">${g.title}</div>
          <div class="free-sub">${g.tags.slice(0, 2).join(' · ')}</div>
        </div>`
      )
      .join('');

    freeGrid.querySelectorAll('.free-card').forEach((card) => {
      card.addEventListener('click', () => window.ZenrionGamesUI.openGameModal(card.dataset.gameId, false));
    });
  }

  function renderLibraryPanel() {
    const owned = getOwnedGames();
    document.getElementById('libraryCount').textContent = owned.length;
    const libEl = document.getElementById('libraryList');

    if (!owned.length) {
      libEl.innerHTML = `<div class="empty-state">No games in library yet. Click any store cover to claim &amp; play!</div>`;
      return;
    }

    libEl.innerHTML = owned
      .map(
        (g) => `
        <div class="library-row" data-game-id="${g.id}">
          <div class="game-thumb" title="Click to open ${g.title}">
            <img src="${g.image}" alt="${g.title}" />
          </div>
          <div class="library-info">
            <div class="title">${g.title}</div>
            <div class="tag-row">${g.tags.slice(0, 2).map((t) => `<span class="tag">${t}</span>`).join('')}</div>
          </div>
          <button class="lib-launch-btn" type="button" data-launch-id="${g.id}">Play</button>
        </div>`
      )
      .join('');

    libEl.querySelectorAll('.library-row').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('.lib-launch-btn')) return;
        window.ZenrionGamesUI.openGameModal(row.dataset.gameId, false);
      });
    });

    libEl.querySelectorAll('.lib-launch-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        window.ZenrionGamesUI.openGameModal(btn.dataset.launchId, true);
      });
    });
  }

  function renderMainGrid() {
    const showcase = document.getElementById('heroShowcase');
    showcase.style.display = activeTab === 'discover' && !searchQuery ? 'grid' : 'none';

    let list = data.recommended;
    let title = 'You Might Also Like';
    let sub = 'Click any game artwork to view details & launch';

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      list = catalog.filter(
        (g) =>
          g.title.toLowerCase().includes(q) ||
          (g.tags || []).some((t) => t.toLowerCase().includes(q)) ||
          (g.developer || '').toLowerCase().includes(q)
      );
      title = `Search results for "${searchQuery}"`;
      sub = `${list.length} game${list.length === 1 ? '' : 's'} matched`;
    } else if (activeTab === 'browse') {
      list = catalog;
      title = 'Browse All Zenrion Games';
      sub = `${catalog.length} titles available`;
    } else if (activeTab === 'free') {
      list = catalog.filter((g) => g.price === 'Free');
      title = 'Free to Play & Claim';
      sub = 'Instant launch in your browser';
    } else if (activeTab === 'library') {
      list = getOwnedGames();
      title = 'My Game Library';
      sub = `${list.length} owned title${list.length === 1 ? '' : 's'}`;
    }

    document.getElementById('mainGridTitle').textContent = title;
    document.getElementById('mainGridSub').textContent = sub;

    const grid = document.getElementById('recommendedGrid');
    if (!list.length) {
      grid.innerHTML = `<div class="empty-state">No games found. Try clearing your search or switching tabs.</div>`;
      return;
    }

    grid.innerHTML = list
      .map((g) => {
        const owned = window.ZenrionGamesUI.isOwned(g.id);
        return `
        <div class="game-card" data-game-id="${g.id}">
          <div class="cover-wrap">
            <img class="cover-img" src="${g.image}" alt="${g.title}" />
            <div class="cover-overlay">
              <span class="players-pill">${g.players || '2.5k'} playing</span>
              <span class="quick-play-pill">&#9654; Play</span>
            </div>
          </div>
          <div class="card-body">
            <div class="card-meta">${g.developer || 'Zenrion Studios'}</div>
            <div class="title">${g.title}</div>
            <div class="tag-row">${(g.tags || []).slice(0, 2).map((t) => `<span class="tag">${t}</span>`).join('')}</div>
            <div class="price-row">
              ${
                owned
                  ? `<span style="color:#38bdf8;">&#10004; In Library</span>`
                  : g.discount && g.discount !== '-100%'
                  ? `<span class="discount-badge">${g.discount}</span><span class="old-price">${g.originalPrice}</span><span>${g.price}</span>`
                  : `<span>${g.price || 'Free'}</span>`
              }
            </div>
          </div>
        </div>`;
      })
      .join('');

    grid.querySelectorAll('.game-card').forEach((card) => {
      card.addEventListener('click', (e) => {
        const quickPlay = Boolean(e.target.closest('.quick-play-pill'));
        window.ZenrionGamesUI.openGameModal(card.dataset.gameId, quickPlay);
      });
    });
  }

  function renderAll() {
    syncSidebarAndTabs();
    renderHero();
    renderFreeGames();
    renderLibraryPanel();
    renderMainGrid();
  }

  document.querySelectorAll('#storeTabs .store-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeTab = btn.dataset.tab;
      renderAll();
    });
  });

  document.getElementById('searchInput').addEventListener('input', (e) => {
    searchQuery = e.target.value.trim();
    renderAll();
  });

  window.addEventListener('zenrion:library-updated', () => {
    renderLibraryPanel();
    renderMainGrid();
    renderHero();
  });

  renderAll();
})();
