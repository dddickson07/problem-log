import { html, $$ } from "../ui/dom.js";
import { pageHeader, emptyState, tabs } from "../ui/components.js";
import { listAttempts } from "../data/attempts.js";
import { attemptRow } from "../ui/rows.js";

export async function render(params, query) {
  const filter = ["unreviewed", "mock"].includes(query.filter) ? query.filter : "all";
  const all = await listAttempts();
  const unreviewed = all.filter((a) => a.status === "finished" && !a.review);
  const mocks = all.filter((a) => a.mode === "mock");
  const shown = filter === "unreviewed" ? unreviewed : filter === "mock" ? mocks : all;
  return {
    title: "Attempts",
    content: html`<div class="page">
      ${pageHeader({ title: "Attempts" })}
      ${tabs([{ value: "all", label: "All", count: all.length }, { value: "unreviewed", label: "Not reviewed", count: unreviewed.length }, { value: "mock", label: "Mocks", count: mocks.length }], filter)}
      <div class="tab-body">${shown.length ? html`<div class="list">${shown.map(attemptRow)}</div>`
        : html`<div class="panel">${filter === "unreviewed"
          ? emptyState({ iconName: "circle-check", title: "Everything's been reviewed", body: "Finished attempts waiting for Claude show up here." })
          : emptyState({ iconName: "history", title: filter === "mock" ? "No mocks yet" : "No attempts yet", body: "Every practice and mock attempt is listed here, with its result and Claude's review.", action: html`<a class="btn" href="#/problems">Browse problems</a>` })}</div>`}</div>
    </div>`,
    mount(root) {
      $$("[data-tab]", root).forEach((b) => (b.onclick = () => { location.hash = b.dataset.tab === "all" ? "/attempts" : `/attempts?filter=${b.dataset.tab}`; }));
    },
  };
}
