(async function init() {
  if (!requireLogin()) return;

  const meRes = await authFetch('/api/profile/me');
  if (meRes.status === 401) return logout();
  if (!meRes.ok) {
    document.getElementById('userRows').innerHTML = '<tr><td colspan="5" class="empty-state">Could not load your account.</td></tr>';
    return;
  }
  const me = await meRes.json();
  renderSidebar('admin', me);
  renderTopbar({ displayName: me.displayName });

  const res = await authFetch('/api/admin/users');
  const tbody = document.getElementById('userRows');

  if (!res.ok) {
    tbody.innerHTML = `<tr><td colspan="5" class="empty-state">${res.status}: request blocked.</td></tr>`;
    return;
  }

  const users = await res.json();
  tbody.innerHTML = users
    .map(
      (u) => `
    <tr>
      <td>${escapeHtml(u.id)}</td>
      <td>${escapeHtml(u.username)}</td>
      <td>${escapeHtml(u.displayName)}</td>
      <td>${escapeHtml(u.email)}</td>
      <td><span class="role-badge ${u.role === 'admin' ? 'admin' : ''}">${escapeHtml(u.role)}</span></td>
    </tr>`
    )
    .join('');
})();
