import { html, $, $$ } from "../ui/dom.js";
import { pageHeader, emptyState, icon, tabs, sectionLabel, badge, skeletonRows } from "../ui/components.js";
import { listProblems } from "../data/problems.js";
import { listAttempts } from "../data/attempts.js";
import { relTime, resultText, sizeText } from "../lib/format.js";
import { askButton, bindAsk, ASK } from "../ui/ask.js";

export async function render(params, query) {
  const section = ["practical", "algorithms", "probability"].includes(query.section) ? query.section : "all";
  const [problems, attempts] = await Promise.all([listProblems(), listAttempts()]);
  const lastBy = {};
  for (const a of attempts) if (!lastBy[a.problemId]) lastBy[a.problemId] = a;
  const count = (s) => problems.filter((p) => s === "all" || p.section === s).length;
  const shown = problems.filter((p) => section === "all" || p.section === section);

  // "Start a mock": pick a section first, then an untried problem in it.
  if (query.mock) return mockPicker(problems, lastBy);

  const row = (p) => {
    const a = lastBy[p.id];
    return html`<a class="list__row row--problem" href="#/problems/${p.id}" data-search="${(p.title + " " + (p.techniques || []).join(" ")).toLowerCase()}" data-status="${!a ? "never" : !a.review && a.status === "finished" ? "unreviewed" : "tried"}">
      <span><span class="list__title">${p.title}</span>${p.kind === "brainteaser" ? html` <span class="t-meta">Brain teaser</span>` : ""}${p.techniques?.length ? html`<br><span class="t-meta">${p.techniques.join(", ")}</span>` : ""}</span>
      ${sectionLabel(p.section)}
      <span class="t-secondary">${sizeText(p)}</span>
      <span>${a ? html`<span class="t-secondary num">${resultText(a)}</span>${a.status === "finished" && !a.review ? html` ${badge("Not reviewed", "below")}` : ""}` : html`<span class="t-meta">Never tried</span>`}</span>
      <span class="t-meta" style="text-align:right">${a ? relTime(a.startedAt) : ""}</span>
    </a>`;
  };

  return {
    title: "Problems",
    content: html`<div class="page">
      ${pageHeader({ title: "Problems", actions: html`${askButton("Ask Claude for one", [{ label: "Practical problem", prompt: ASK.newProblem("practical") }, { label: "Algorithms problem", prompt: ASK.newProblem("algorithms") }, { label: "Probability problem", prompt: ASK.newProblem("probability") }, { label: "Brain teaser", prompt: ASK.newProblem("brainteaser") }, { label: "One aimed at my weakest habits", prompt: ASK.newProblem("weakness") }])}<a class="btn btn--primary" href="#/problems/new">${icon("plus")}Add problem</a>` })}
      ${tabs([{ value: "all", label: "All", count: count("all") }, { value: "practical", label: "Practical", count: count("practical") }, { value: "algorithms", label: "Algorithms", count: count("algorithms") }, { value: "probability", label: "Probability", count: count("probability") }], section)}
      ${problems.length ? html`
        <div class="toolbar">
          <div class="input-group">${icon("search")}<input class="input" id="search" type="search" placeholder="Search problems" aria-label="Search problems"></div>
          <select class="select" id="status" aria-label="Status"><option value="">Any status</option><option value="never">Never tried</option><option value="unreviewed">Not reviewed</option></select>
        </div>
        ${shown.length ? html`<div class="list" id="list">${shown.map(row)}</div><div class="panel" id="noMatch" hidden>${emptyState({ iconName: "search", title: "No problems match", body: "Try a different word, or clear the filters." })}</div>`
          : html`<div class="panel">${emptyState({ iconName: "list-checks", title: "Nothing in this section yet", body: "Add a problem here, or ask Claude to write one.", action: html`<a class="btn" href="#/problems/new?section=${section}">${icon("plus")}Add problem</a>` })}</div>`}`
      : html`<div class="panel" style="margin-top:var(--space-4)">${emptyState({ iconName: "list-checks", title: "Add your first problem", body: "Paste a problem from LeetCode, a Stripe-style practical, or a probability question. Claude can also write one for you.", action: html`<a class="btn" href="#/problems/new">${icon("plus")}Add problem</a>` })}</div>`}
    </div>`,
    mount(root) {
      $$("[data-tab]", root).forEach((b) => (b.onclick = () => { location.hash = b.dataset.tab === "all" ? "/problems" : `/problems?section=${b.dataset.tab}`; }));
      const search = $("#search", root), status = $("#status", root);
      const apply = () => {
        const q = (search?.value || "").toLowerCase(), st = status?.value || "";
        let n = 0;
        $$("#list .list__row", root).forEach((r) => { const ok = r.dataset.search.includes(q) && (!st || r.dataset.status === st); r.hidden = !ok; if (ok) n++; });
        const nm = $("#noMatch", root), list = $("#list", root);
        if (nm) { nm.hidden = n > 0; list.hidden = n === 0; }
      };
      if (search) { search.oninput = apply; status.onchange = apply; }
      const onKey = (e) => { if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); search?.focus(); } };
      document.addEventListener("keydown", onKey);
      const unbindAsk = bindAsk(root);
      return () => { document.removeEventListener("keydown", onKey); unbindAsk(); };
    },
  };
}

function mockPicker(problems, lastBy) {
  const untried = (s) => problems.filter((p) => p.section === s && !lastBy[p.id]);
  const opt = (s, label) => {
    const n = untried(s).length;
    return html`<button class="list__row row--pick" data-section="${s}" ${n ? "" : html`aria-disabled="true"`}><span class="list__title">${label}</span><span class="t-secondary">${n ? `${n} you haven't tried` : "Nothing untried left"}</span>${icon("chevron-right")}</button>`;
  };
  return {
    title: "Start a mock",
    content: html`<div class="page page--narrow">
      ${pageHeader({ title: "Start a mock", crumbs: [{ label: "Problems", href: "#/problems" }, { label: "Start a mock" }] })}
      <p class="t-body t-secondary" style="margin-bottom:var(--space-4)">Pick a section. You'll get a problem you've never attempted, with a countdown, no notes and no hints.</p>
      <div class="list">${opt("practical", "Practical")}${opt("algorithms", "Algorithms")}${opt("probability", "Probability")}</div>
      <p class="field__error" id="pickError" hidden></p>
    </div>`,
    mount(root) {
      $$("[data-section]", root).forEach((b) => (b.onclick = () => {
        const pool = untried(b.dataset.section);
        if (!pool.length) { const e = $("#pickError", root); e.hidden = false; e.textContent = "You've tried every problem in this section. Add a new one or ask Claude to write one."; return; }
        const p = pool[Math.floor(Math.random() * pool.length)];
        location.hash = `/problems/${p.id}/solve?mode=mock`;
      }));
    },
  };
}
