import { html } from "../ui/dom.js";
import { pageHeader, emptyState } from "../ui/components.js";

export function render() {
  return {
    title: "Page not found",
    content: html`<div class="page">
      ${pageHeader({ title: "Page not found" })}
      <div class="panel">${emptyState({
        iconName: "circle-help",
        title: "There's nothing at this address",
        body: "The link may be out of date.",
        action: html`<a class="btn" href="#/">Go home</a>`,
      })}</div>
    </div>`,
  };
}
