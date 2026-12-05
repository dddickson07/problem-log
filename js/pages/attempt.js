import { html } from "../ui/dom.js";
import { pageHeader, emptyState } from "../ui/components.js";

export function render(params) {
  return {
    title: "Attempt",
    content: html`<div class="page">
      ${pageHeader({ title: "Attempt not found", crumbs: [{ label: "Attempts", href: "#/attempts" }, { label: params.id }] })}
      <div class="panel">${emptyState({
        iconName: "history",
        title: "This attempt isn't in your log",
        body: "It may have been deleted, or the link is wrong.",
        action: html`<a class="btn" href="#/attempts">Back to attempts</a>`,
      })}</div>
    </div>`,
  };
}
