// Workspace frame. The editor, Python runner and transcript capture are added in step 5;
// this sets the layout every one of them plugs into.
import { html, $ } from "../ui/dom.js";
import { icon, badge, emptyState } from "../ui/components.js";

export function render(params, query) {
  const mock = query.mode === "mock";
  return {
    title: "Workspace",
    layout: "full",
    content: html`<div class="ws">
      <header class="ws__bar">
        <a class="btn btn--ghost btn--sm" href="#/problems/${params.id}" aria-label="Back to problem">${icon("arrow-left")}Back</a>
        <span class="ws__title">Workspace</span>
        ${mock ? badge("Mock", "cost") : badge("Practice")}
        <span class="ws__spacer"></span>
        <span class="listening" data-state="off">Mic off</span>
        <span class="timer">0:00</span>
        <button class="btn" id="endAttempt">End attempt</button>
      </header>
      <div class="ws__body">
        <section class="ws__prompt" aria-label="Problem">
          ${emptyState({ iconName: "file-text", title: "No problem loaded", body: "Problems open here once they're stored in step 4 of the build." })}
        </section>
        <section class="ws__work" aria-label="Your work">
          <div class="ws__editor"><div class="empty">${icon("square-terminal")}<div class="empty__title">Editor goes here</div><div class="empty__body">The Python editor and runner arrive in step 5.</div></div></div>
          <div class="ws__runbar"><button class="btn btn--primary">${icon("play")}Run examples</button><span class="t-meta">Ctrl + Enter</span></div>
          <div class="ws__console console">Output appears here.</div>
        </section>
      </div>
    </div>`,
    mount(root) {
      $("#endAttempt", root).onclick = () => { location.hash = `/problems/${params.id}`; };
    },
  };
}
