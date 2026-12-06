document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errorBox = document.getElementById('errorBox');
  errorBox.classList.remove('show');

  const username = document.getElementById('username').value.trim();
  const password = document.getElementById('password').value;

  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = await res.json();

    if (!res.ok) {
      errorBox.textContent = data.error || 'Sign in failed';
      errorBox.classList.add('show');
      return;
    }

    // tempToken is stashed so the 2FA page can send it along with the code.
    // (Worth noticing during the demo: this value already works as a full
    // Authorization bearer token on every protected API — see VULNERABILITIES.md, 2FA-01.)
    sessionStorage.setItem('zenrion_temp_token', data.tempToken);
    sessionStorage.setItem('zenrion_display_name', data.displayName);
    window.location.href = '/verify-2fa.html';
  } catch (err) {
    errorBox.textContent = 'Could not reach the server.';
    errorBox.classList.add('show');
  }
});
