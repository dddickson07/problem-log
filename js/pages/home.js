import { html } from "../ui/dom.js";
import { pageHeader, emptyState, icon, habitStatus, dots } from "../ui/components.js";
import { listAttempts } from "../data/attempts.js";
import { computeProfile } from "../lib/habits.js";
import { attemptRow } from "../ui/rows.js";
import { askButton, bindAsk, ASK } from "../ui/ask.js";

export async function render() {
  const attempts = await listAttempts();
  const profile = computeProfile(attempts);
  const recent = attempts.slice(0, 6);
  const waiting = attempts.filter((a) => a.status === "finished" && !a.review).length;
  const focus = profile.focus;

  return {
    title: "Home",
    content: html`<div class="page">
      ${pageHeader({ title: "Home", actions: html`<a class="btn" href="#/problems/new">${icon("plus")}Add problem</a><a class="btn btn--primary" href="#/problems?mock=1">${icon("timer")}Start a mock</a>` })}
      <section class="panel focus-panel">
        <div class="focus-panel__head"><h2 class="t-section">Work on next</h2>${profile.reviewedCount ? askButton("Plan my week", ASK.plan(), { kind: "ghost", size: "sm" }) : ""}</div>
        ${focus.length ? html`<div class="focus-list">${focus.map((h) => html`<a class="focus-item" href="#/profile?habit=${h.id}">
              <span class="list__title">${h.label}</span>${dots(h.window)}${habitStatus(h.status, h.did, h.total)}</a>`)}</div>
            ${profile.topError ? html`<p class="t-secondary focus-panel__foot">Most frequent error this month: <span class="tag">${profile.topError.tag}</span>, ${profile.topError.now} ${profile.topError.now === 1 ? "time" : "times"}.</p>` : ""}`
          : html`<p class="t-secondary">${profile.reviewedCount ? "Nothing's below the bar right now. Keep practicing to hold it there." : "Once Claude has reviewed a few attempts, the habits you most need to build show up here."}</p>`}
      </section>
      <section class="page-section">
        <div class="page-section__head"><h2 class="t-section">Recent attempts</h2>${waiting ? html`<a class="badge badge--below" href="#/attempts?filter=unreviewed">${waiting} waiting for review</a>` : ""}<a href="#/attempts" class="t-ui">All attempts</a></div>
        ${recent.length ? html`<div class="list">${recent.map(attemptRow)}</div>`
          : html`<div class="panel">${emptyState({ iconName: "history", title: "No attempts yet", body: "Add a problem, then start it in practice mode. Your attempts show up here.", action: html`<a class="btn" href="#/problems">Browse problems</a>` })}</div>`}
      </section>
    </div>`,
    mount(root) { return bindAsk(root); },
  };
}
