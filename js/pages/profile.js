import { html, $$ } from "../ui/dom.js";
import { pageHeader, emptyState, segmented } from "../ui/components.js";

export function render(params, query) {
  const mode = query.mode === "mock" ? "mock" : "all";
  return {
    title: "Profile",
    content: html`<div class="page">
      ${pageHeader({ title: "Profile", actions: segmented("Which attempts", [{ value: "all", label: "All attempts" }, { value: "mock", label: "Mocks only" }], mode) })}
      <div class="panel">${emptyState({
        iconName: "chart-line",
        title: "Your habits appear after your first review",
        body: "Each habit Claude checks gets a history of your last 8 attempts, so you can see what's becoming automatic and what isn't.",
        action: html`<a class="btn" href="#/problems">Browse problems</a>`,
      })}</div>
      <section class="page-section">
        <div class="page-section__head"><h2 class="t-section">Errors in the last 30 days</h2></div>
        <p class="t-secondary">None recorded yet.</p>
      </section>
    </div>`,
    mount(root) {
      $$(".segmented button", root).forEach((b) => (b.onclick = () => { location.hash = b.dataset.value === "mock" ? "/profile?mode=mock" : "/profile"; }));
    },
  };
}
