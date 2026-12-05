import { html, $$ } from "../ui/dom.js";
import { pageHeader, emptyState, tabs } from "../ui/components.js";

export function render(params, query) {
  const filter = query.filter || "all";
  return {
    title: "Attempts",
    content: html`<div class="page">
      ${pageHeader({ title: "Attempts" })}
      ${tabs([{ value: "all", label: "All", count: 0 }, { value: "unreviewed", label: "Not reviewed", count: 0 }, { value: "mock", label: "Mocks", count: 0 }], filter)}
      <div class="panel" style="margin-top:var(--space-4)">${emptyState({
        iconName: "history",
        title: "No attempts yet",
        body: "Every practice and mock attempt is listed here, with its result and Claude's review.",
        action: html`<a class="btn" href="#/problems">Browse problems</a>`,
      })}</div>
    </div>`,
    mount(root) {
      $$("[data-tab]", root).forEach((b) => (b.onclick = () => { location.hash = b.dataset.tab === "all" ? "/attempts" : `/attempts?filter=${b.dataset.tab}`; }));
    },
  };
}
