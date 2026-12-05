// Renderers for design-system components (see styleguide.html). Pages build their
// markup from these instead of writing component HTML by hand.
import { html, raw } from "./dom.js";
import { SECTIONS } from "../config.js";

export const icon = (name, attrs = "") => raw(`<i data-icon="${name}" ${attrs}></i>`);

export const sectionLabel = (section) =>
  html`<span class="section-label section-label--${section}">${SECTIONS[section] || section}</span>`;

export const badge = (text, kind = "") => html`<span class="badge ${kind ? `badge--${kind}` : ""}">${text}</span>`;

export const counter = (n) => html`<span class="counter">${n}</span>`;

export function breadcrumb(items) {
  return html`<nav class="breadcrumb" aria-label="Breadcrumb">${items.map((item, i) => html`${i ? icon("chevron-right") : ""}${
    item.href ? html`<a href="${item.href}">${item.label}</a>` : html`<span aria-current="page">${item.label}</span>`
  }`)}</nav>`;
}

export function pageHeader({ title, crumbs, actions }) {
  return html`<header class="page-head">
    ${crumbs ? breadcrumb(crumbs) : ""}
    <div class="page-head__row"><h1 class="t-page-title">${title}</h1>${actions ? html`<div class="page-head__actions">${actions}</div>` : ""}</div>
  </header>`;
}

export function emptyState({ iconName, title, body, action }) {
  return html`<div class="empty">${icon(iconName)}<div class="empty__title">${title}</div><div class="empty__body">${body}</div>${action || ""}</div>`;
}

export function tabs(items, selected, attr = "data-tab") {
  return html`<div class="tabs" role="tablist">${items.map((t) => html`<button class="tab" role="tab" ${raw(attr)}="${t.value}" aria-selected="${t.value === selected}">${t.label}${t.count != null ? counter(t.count) : ""}</button>`)}</div>`;
}

export function segmented(label, options, selected, attr = "data-value") {
  return html`<div class="segmented" role="group" aria-label="${label}">${options.map((o) => html`<button type="button" ${raw(attr)}="${o.value}" aria-pressed="${o.value === selected}">${o.label}</button>`)}</div>`;
}

/** Habit history: up to 8 cells, oldest first. results: array of "did" | "missed". */
export function dots(results, { small = false } = {}) {
  const cells = results.slice(-8);
  while (cells.length < 8) cells.push("empty");
  return html`<span class="dots ${small ? "dots--sm" : ""}" role="img" aria-label="${results.filter((r) => r === "did").length} of ${Math.min(results.length, 8)}">${cells.map((r) => html`<i data-r="${r}"></i>`)}</span>`;
}

export function habitStatus(status, did, total) {
  const words = { habit: "Habit", close: "Close", notyet: "Not yet", slipped: "Slipped", new: "New" };
  return html`<span class="status status--${status}">${words[status]}${status === "new" ? "" : `, ${did} of ${total}`}</span>`;
}

export function skeletonRows(n = 3, columns = "1fr 120px 100px") {
  return html`<div class="list" aria-busy="true" aria-label="Loading">${Array.from({ length: n }, (_, i) => html`<div class="list__row" style="grid-template-columns:${columns}"><span class="skeleton" style="width:${[60, 45, 52][i % 3]}%"></span><span class="skeleton"></span><span class="skeleton"></span></div>`)}</div>`;
}
