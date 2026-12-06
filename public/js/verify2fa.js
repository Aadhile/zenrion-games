const tempToken = sessionStorage.getItem('zenrion_temp_token');
const displayName = sessionStorage.getItem('zenrion_display_name');

if (!tempToken) {
  window.location.href = '/login.html';
}

if (displayName) {
  document.getElementById('subText').textContent = `Hi ${displayName.split(' ')[0]}, enter your 6-digit code.`;
}

document.getElementById('otpForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errorBox = document.getElementById('errorBox');
  errorBox.classList.remove('show');
  const code = document.getElementById('code').value.trim();

  try {
    const res = await fetch('/api/verify-2fa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tempToken, code }),
    });
    const data = await res.json();

    if (!res.ok) {
      errorBox.textContent = data.error || 'Verification failed';
      errorBox.classList.add('show');
      return;
    }

    localStorage.setItem('zenrion_token', data.token);
    sessionStorage.removeItem('zenrion_temp_token');
    window.location.href = '/';
  } catch (err) {
    errorBox.textContent = 'Could not reach the server.';
    errorBox.classList.add('show');
  }
});
