// Toasts: bottom center, 3 seconds, past tense, at most one action.
let region = null;

function ensureRegion() {
  if (region) return region;
  region = document.createElement("div");
  region.className = "toast-region";
  region.setAttribute("role", "status");
  region.setAttribute("aria-live", "polite");
  document.body.appendChild(region);
  return region;
}

export function toast(message, { icon = "circle-check", action } = {}) {
  const el = document.createElement("div");
  el.className = "toast";
  el.innerHTML = `<i data-icon="${icon}"></i><span></span>`;
  el.querySelector("span").textContent = message;
  if (action) {
    const b = document.createElement("button");
    b.textContent = action.label;
    b.onclick = () => { action.run(); el.remove(); };
    el.appendChild(b);
  }
  ensureRegion().appendChild(el);
  if (window.hydrateIcons) window.hydrateIcons(el);
  setTimeout(() => el.remove(), 3000);
}
