const form = document.querySelector("form");
const status = document.querySelector("#status");
const loginButton = form.querySelector('button[type="submit"]');

form.addEventListener("submit", async event => {
  event.preventDefault();
  const details = Object.fromEntries(new FormData(form));
  status.textContent = "";
  if (loginButton.disabled) return;
  loginButton.disabled = true;
  try {
    const response = await fetch("/api/operator/login", {
      method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify(details),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message);
    window.location.replace("/operator/" + result.role);
  } catch(error) {
    status.textContent = error.message || "Could not sign in. Please try again.";
  } finally {
    loginButton.disabled = false;
  }
});
