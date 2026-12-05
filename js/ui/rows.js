// Shared list rows.
import { html } from "./dom.js";
import { sectionLabel, badge } from "./components.js";
import { relTime, resultText } from "../lib/format.js";

export function attemptRow(a) {
  const status = a.status === "in_progress" ? badge("In progress")
    : a.status === "abandoned" ? html`<span class="t-meta">Abandoned</span>`
    : !a.review ? badge("Not reviewed", "below") : html`<span class="t-meta">Reviewed</span>`;
  return html`<a class="list__row row--attempt" href="#/attempts/${a.id}">
    <span><span class="list__title">${a.problemTitle}</span>${a.mode === "mock" ? html` ${badge("Mock", "cost")}` : ""}</span>
    ${sectionLabel(a.section)}
    <span class="t-secondary num">${resultText(a)}</span>
    <span class="row--attempt__end">${status}<span class="t-meta">${relTime(a.startedAt)}</span></span>
  </a>`;
}
