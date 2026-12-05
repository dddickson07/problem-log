import { html } from "../ui/dom.js";
import { pageHeader, emptyState } from "../ui/components.js";

export function render(params) {
  return {
    title: "Problem",
    content: html`<div class="page">
      ${pageHeader({ title: "Problem not found", crumbs: [{ label: "Problems", href: "#/problems" }, { label: params.id }] })}
      <div class="panel">${emptyState({
        iconName: "file-text",
        title: "This problem isn't in your log",
        body: "It may have been deleted, or the link is wrong.",
        action: html`<a class="btn" href="#/problems">Back to problems</a>`,
      })}</div>
    </div>`,
  };
}
