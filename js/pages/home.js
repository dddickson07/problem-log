import { html } from "../ui/dom.js";
import { pageHeader, emptyState, icon } from "../ui/components.js";

export function render() {
  return {
    title: "Home",
    content: html`<div class="page">
      ${pageHeader({
        title: "Home",
        actions: html`<a class="btn" href="#/problems?new=1">${icon("plus")}Add problem</a><a class="btn btn--primary" href="#/problems?mock=1">${icon("timer")}Start a mock</a>`,
      })}
      <section class="panel panel__body">
        <h2 class="t-section">Work on next</h2>
        <p class="t-secondary" style="margin-top:var(--space-1)">Once Claude has reviewed a few attempts, the habit you most need to build shows up here.</p>
      </section>
      <section class="page-section">
        <div class="page-section__head"><h2 class="t-section">Recent attempts</h2><a href="#/attempts" class="t-ui">All attempts</a></div>
        <div class="panel">${emptyState({
          iconName: "history",
          title: "No attempts yet",
          body: "Add a problem, then start it in practice mode. Your attempts show up here.",
          action: html`<a class="btn" href="#/problems">Browse problems</a>`,
        })}</div>
      </section>
    </div>`,
  };
}
