function getToken() {
  return localStorage.getItem('zenrion_token');
}

function requireLogin() {
  if (!getToken()) {
    window.location.href = '/login.html';
    return false;
  }
  return true;
}

function logout() {
  localStorage.removeItem('zenrion_token');
  sessionStorage.clear();
  window.location.href = '/';
}

async function authFetch(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Authorization: `Bearer ${getToken()}`,
    },
  });
  return res;
}

function initial(name) {
  return (name || '?').trim().charAt(0).toUpperCase();
}

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char]);
}

const NAV_ITEMS = [
  { key: 'dashboard', label: 'Store & Discover', href: '/', tab: 'discover' },
  { key: 'browse', label: 'All Games', href: '/?tab=browse', tab: 'browse' },
  { key: 'free', label: 'Free Games', href: '/?tab=free', tab: 'free' },
  { key: 'library', label: 'My Library', href: '/?tab=library', tab: 'library' },
  { key: 'profile', label: 'Account & Players', href: '/profile.html' },
];

function renderSidebar(activeKey, user) {
  const el = document.getElementById('sidebar');
  if (!el) return;

  const items = NAV_ITEMS.map(
    (item) => `
      <a class="nav-item ${item.key === activeKey ? 'active' : ''}" href="${item.href}" data-nav-key="${item.key}">
        <span class="nav-icon">${navIcon(item.key)}</span>${item.label}
      </a>`
  ).join('');

  // The Admin link is only ever rendered for role === 'admin' — but as
  // ACCESS-02 shows, hiding a link in the UI is not the same thing as the
  // server checking who's allowed to call the page behind it.
  const adminItem =
    user && user.role === 'admin'
      ? `<a class="nav-item admin-link ${activeKey === 'admin' ? 'active' : ''}" href="/admin.html">
           <span class="nav-icon">&#9881;</span>Admin Directory
         </a>`
      : '';

  const footerAction = user
    ? `<div class="logout-link" onclick="logout()">&#8592; Sign out</div>`
    : `<a class="login-link" href="/login.html">&#8594; Log in</a>`;

  el.innerHTML = `
    <a class="sidebar-logo" href="/" title="Zenrion Epic Store">
      <img src="/images/logo.jpg" alt="Zenrion Games" />
      <div class="brand-text">
        <span class="brand-word">Zenrion</span>
        <span class="brand-sub">Epic Launcher</span>
      </div>
    </a>
    <div class="nav-section-label">Launcher</div>
    <nav class="nav-list">
      ${items}
      ${adminItem}
    </nav>
    <div class="sidebar-footer">
      ${footerAction}
    </div>
  `;
}

function navIcon(key) {
  const icons = {
    dashboard: '&#9733;',
    browse: '&#9638;',
    free: '&#127873;',
    library: '&#127918;',
    profile: '&#128100;',
  };
  return icons[key] || '&#8226;';
}

function renderTopbar(user) {
  const el = document.getElementById('topbar-user');
  if (!el) return;
  if (user && user.displayName) {
    el.className = 'user-chip';
    el.innerHTML = `
      <div class="avatar">${initial(user.displayName)}</div>
      <span>${escapeHtml(user.displayName)}</span>
    `;
    if (el.tagName === 'A') {
      el.href = '/profile.html';
    }
    return;
  }

  el.className = 'topbar-login-btn';
  el.innerHTML = `
    <span class="login-icon">&#128100;</span>
    <span>Log In</span>
  `;
  if (el.tagName === 'A') {
    el.href = '/login.html';
  }
}
