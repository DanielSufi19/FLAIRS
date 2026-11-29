const form = document.querySelector("form");
const status = document.querySelector("#status");

form.addEventListener("submit", async event => {
  event.preventDefault();
  const buttons = [...form.querySelectorAll("button")];
  const details = Object.fromEntries(new FormData(form));
  status.textContent = "";
  buttons.forEach(button => { button.disabled = true; });
  try {
    const response = await fetch("/api/operator/login", {
      method:"POST", headers:{"Content-Type":"application/json"},
      body:JSON.stringify({ ...details, role:event.submitter?.value || "staff" }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message);
    window.location.replace("/operator/" + result.role);
  } catch(error) {
    status.textContent = error.message || "Could not sign in. Please try again.";
  } finally {
    buttons.forEach(button => { button.disabled = false; });
  }
});
