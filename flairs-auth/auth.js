const form = document.querySelector('.auth-form');
const status = document.querySelector('#status');
const submit = form.querySelector('.submit');
const staff = document.querySelector('.staff');
const mode = form.dataset.mode;

function showMessage(message, error = false) {
  status.textContent = message;
  status.classList.toggle('error', error);
}

staff?.addEventListener('click', () => {
  showMessage('This version supports passenger login only.');
});

if (mode === 'login' && sessionStorage.getItem('flairs.registrationComplete')) {
  sessionStorage.removeItem('flairs.registrationComplete');
  showMessage('Account created. Log in to continue.');
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const details = Object.fromEntries(new FormData(form));
  if (mode === 'register' && details.password !== details.confirmation) {
    showMessage('Your passwords do not match.', true);
    form.elements.confirmation.focus();
    return;
  }

  submit.disabled = true;
  showMessage('');
  try {
    const response = await fetch('/api/' + mode, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(details),
    });
    const result = await response.json();
    if (!response.ok) {
      showMessage(result.message, true);
      return;
    }
    form.reset();
    if (mode === 'register') {
      sessionStorage.setItem('flairs.registrationComplete', 'yes');
      window.location.assign('index.html');
      return;
    }
    window.location.assign('/home');
  } catch {
    showMessage('Could not reach FLAIRS. Start the local server and try again.', true);
  } finally {
    submit.disabled = false;
  }
});
