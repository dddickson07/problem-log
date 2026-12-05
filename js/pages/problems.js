import { html, $, $$ } from "../ui/dom.js";
import { pageHeader, emptyState, icon, tabs } from "../ui/components.js";
import { toast } from "../ui/toast.js";

const SECTION_TABS = [
  { value: "all", label: "All", count: 0 },
  { value: "practical", label: "Practical", count: 0 },
  { value: "algorithms", label: "Algorithms", count: 0 },
  { value: "probability", label: "Probability", count: 0 },
];

export function render(params, query) {
  const section = query.section || "all";
  return {
    title: "Problems",
    content: html`<div class="page">
      ${pageHeader({
        title: "Problems",
        actions: html`<button class="btn" id="askClaude">${icon("sparkles")}Ask Claude for one</button><button class="btn btn--primary" id="addProblem">${icon("plus")}Add problem</button>`,
      })}
      ${tabs(SECTION_TABS, section)}
      <div class="toolbar">
        <div class="input-group">${icon("search")}<input class="input" id="search" type="search" placeholder="Search problems" aria-label="Search problems"></div>
        <select class="select" aria-label="Status"><option>Any status</option><option>Never tried</option><option>Not reviewed</option></select>
      </div>
      <div class="panel">${emptyState({
        iconName: "list-checks",
        title: "Add your first problem",
        body: "Paste a problem from LeetCode, a Stripe-style practical, or a probability question. Claude can also write one for you.",
        action: html`<button class="btn" id="addProblem2">${icon("plus")}Add problem</button>`,
      })}</div>
    </div>`,
    mount(root) {
      $$("[data-tab]", root).forEach((b) => (b.onclick = () => { location.hash = b.dataset.tab === "all" ? "/problems" : `/problems?section=${b.dataset.tab}`; }));
      const soon = () => toast("Adding problems comes in step 4 of the build", { icon: "info" });
      $("#addProblem", root).onclick = soon;
      $("#addProblem2", root).onclick = soon;
      $("#askClaude", root).onclick = () => toast("In a chat with Claude, ask for a new problem once the connector is set up", { icon: "info" });
      const onKey = (e) => { if (e.key === "/" && document.activeElement.tagName !== "INPUT") { e.preventDefault(); $("#search")?.focus(); } };
      document.addEventListener("keydown", onKey);
      return () => document.removeEventListener("keydown", onKey);
    },
  };
}
