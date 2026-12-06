// Profile: habit histories (last 8 applicable attempts), statuses, the long-term view of a
// habit, error counts, and error tags Claude suggested.
import { html, $, $$ } from "../ui/dom.js";
import { pageHeader, emptyState, segmented, icon, dots, habitStatus, counter } from "../ui/components.js";
import { listAttempts } from "../data/attempts.js";
import { listDocs, setDoc, deleteDoc } from "../data/store.js";
import { computeProfile, SKILLS, SKILL_NAMES, HABIT_BY_ID } from "../lib/habits.js";
import { relTime } from "../lib/format.js";
import { toast } from "../ui/toast.js";
import { askButton, bindAsk, ASK } from "../ui/ask.js";

export async function render(params, query) {
  const mockOnly = query.mode === "mock";
  const [attempts, tags] = await Promise.all([listAttempts(), listDocs("tags")]);
  const profile = computeProfile(attempts, { mockOnly });
  const proposed = tags.filter((t) => t.status === "proposed");
  if (query.habit && profile.habits[query.habit]) return habitDetail(profile.habits[query.habit], mockOnly);

  const habits = Object.values(profile.habits);
  const active = habits.filter((h) => h.group === "active");
  const established = habits.filter((h) => h.group === "established");
  const order = { slipped: 0, notyet: 1, close: 2, new: 3, habit: 4 };
  const row = (h) => html`<a class="habit-row" href="#/profile?habit=${h.id}${mockOnly ? "&mode=mock" : ""}">
    <span class="list__title">${h.label}</span>${dots(h.window)}${habitStatus(h.status, h.did, h.total)}
    <span class="t-meta" style="text-align:right">${h.daysSince != null && h.daysSince > 14 ? `Last practiced ${relTime(h.lastAt).toLowerCase()}` : relTime(h.lastAt)}</span></a>`;

  return {
    title: "Profile",
    content: html`<div class="page">
      ${pageHeader({ title: "Profile", actions: segmented("Which attempts", [{ value: "all", label: "All attempts" }, { value: "mock", label: "Mocks only" }], mockOnly ? "mock" : "all") })}
      ${habits.length ? html`
        <p class="t-secondary block">From ${profile.reviewedCount} reviewed ${mockOnly ? "mock " : ""}${profile.reviewedCount === 1 ? "attempt" : "attempts"}. Each row shows your last 8 attempts where the habit applied, oldest on the left. Habit means 6 or more of 8.</p>
        <div class="list block">
          ${SKILLS.map((skill) => {
            const rows = active.filter((h) => h.skill === skill).sort((a, b) => order[a.status] - order[b.status] || a.did - b.did);
            return rows.length ? html`<div class="habit-row__skill">${SKILL_NAMES[skill]}</div>${rows.map(row)}` : "";
          })}
          ${established.length ? html`<details class="disclosure disclosure--rule"><summary>${icon("chevron-right")}Established${counter(established.length)}</summary>${established.map(row)}</details>` : ""}
        </div>`
      : html`<div class="panel block">${emptyState({ iconName: "chart-line", title: mockOnly ? "No reviewed mocks yet" : "Your habits appear after your first review", body: "Each habit Claude checks gets a history of your last 8 attempts, so you can see what's becoming automatic and what isn't.", action: html`<a class="btn" href="#/problems">Browse problems</a>` })}</div>`}

      <div class="two-col">
        <section>
          <div class="page-section__head"><h2 class="t-section">Errors</h2></div>
          ${profile.errors.length ? html`<table class="table"><thead><tr><th>Error</th><th class="num">Last 30 days</th><th class="num">30 days before</th><th class="num">Trend</th></tr></thead>
            <tbody>${profile.errors.map((e) => { const d = e.now - e.before; return html`<tr><td><span class="tag">${e.tag}</span></td><td class="num">${e.now}</td><td class="num t-secondary">${e.before}</td><td class="num"><span class="delta ${d < 0 ? "delta--up" : d > 0 ? "delta--down" : ""}">${d < 0 ? "Fewer" : d > 0 ? "More" : "Same"}</span></td></tr>`; })}</tbody></table>`
          : html`<p class="t-secondary">No errors recorded in the last 60 days.</p>`}
        </section>
        <section>
          <div class="page-section__head"><h2 class="t-section">Tags Claude suggested</h2></div>
          ${proposed.length ? html`<div class="list" id="proposed">${proposed.map((t) => html`<div class="list__row row--mini"><span><span class="tag">${t.id}</span>${t.why ? html`<br><span class="t-meta">${t.why}</span>` : ""}</span><span class="row-wrap"><button class="btn btn--sm" data-approve="${t.id}">Approve</button><button class="btn btn--sm btn--ghost" data-dismiss="${t.id}">Dismiss</button></span></div>`)}</div>`
          : html`<p class="t-secondary">When Claude spots a recurring error that has no tag, it suggests one here for you to approve.</p>`}
        </section>
      </div>
    </div>`,
    mount(root) {
      $$(".segmented button", root).forEach((b) => (b.onclick = () => { location.hash = b.dataset.value === "mock" ? "/profile?mode=mock" : "/profile"; }));
      $$("[data-approve]", root).forEach((b) => (b.onclick = async () => { const t = tags.find((x) => x.id === b.dataset.approve); const { id, ...rest } = t; await setDoc("tags", id, { ...rest, status: "active" }); toast("Tag approved"); b.closest(".list__row").remove(); }));
      $$("[data-dismiss]", root).forEach((b) => (b.onclick = async () => { await deleteDoc("tags", b.dataset.dismiss); toast("Tag dismissed"); b.closest(".list__row").remove(); }));
    },
  };
}

function habitDetail(h, mockOnly) {
  const W = 600, H = 72;
  const y = (v) => H - 6 - v * (H - 12), x = (i) => (h.rolling.length > 1 ? (i * W) / (h.rolling.length - 1) : W / 2);
  const points = h.rolling.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const back = `#/profile${mockOnly ? "?mode=mock" : ""}`;
  return {
    title: h.label,
    content: html`<div class="page page--narrow">
      ${pageHeader({ title: h.label, crumbs: [{ label: "Profile", href: back }, { label: h.label }], actions: askButton("Ask Claude about it", ASK.habit(h)) })}
      <div class="meta-row"><span class="t-secondary">${SKILL_NAMES[h.skill]}</span>${habitStatus(h.status, h.did, h.total)}${dots(h.window)}</div>
      <section class="panel panel__body block">
        <div class="page-section__head"><h2 class="t-section">Over your whole history</h2><span class="t-meta">Share of each 8-attempt window where you did it</span></div>
        <svg class="sparkline" style="height:${H}px" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Share of attempts with this habit over time">
          <line class="sparkline__bar" x1="0" x2="${W}" y1="${y(0.75)}" y2="${y(0.75)}" vector-effect="non-scaling-stroke"></line>
          <polyline class="sparkline__line" points="${points}" vector-effect="non-scaling-stroke"></polyline>
          <circle class="sparkline__dot" r="3" cx="${x(h.rolling.length - 1)}" cy="${y(h.rolling[h.rolling.length - 1])}"></circle>
        </svg>
        <div class="timeline__axis"><span>Attempt 1</span><span>Attempt ${h.history.length}</span></div>
        <p class="t-meta" style="margin-top:var(--space-2)">The dashed line is the Habit threshold, 6 of 8.</p>
      </section>
      <div class="page-section__head"><h2 class="t-section">Attempts where you missed it</h2><span class="t-meta">${h.misses.length} of ${h.history.length}</span></div>
      ${h.misses.length ? html`<div class="list">${h.misses.map((m) => html`<a class="list__row row--mini" href="#/attempts/${m.attemptId}"><span class="list__title">${m.title || "Attempt"}</span><span class="t-meta">${m.mode === "mock" ? "Mock, " : ""}${relTime(m.at)}</span></a>`)}</div>`
        : html`<p class="t-secondary">You haven't missed it yet.</p>`}
    </div>`,
    mount(root) { return bindAsk(root); },
  };
}
