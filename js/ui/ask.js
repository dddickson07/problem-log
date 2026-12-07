// "Ask Claude": opens a new Claude chat with the request already written. Claude uses the
// Solve Log connector to read and save data, so this runs on David's Claude plan, not the API.
import { html, raw, $$ } from "./dom.js";
import { icon } from "./components.js";
import { toast } from "./toast.js";

export function openClaude(prompt) {
  window.open(`https://claude.ai/new?q=${encodeURIComponent(prompt)}`, "_blank", "noopener");
  // Also copy it, in case the chat opens without the text filled in.
  navigator.clipboard?.writeText(prompt).catch(() => {});
  toast("Opened Claude. The request is copied too, in case you need to paste it.", { icon: "sparkles" });
}

/**
 * One action: askButton("Review in Claude", prompt). Several: askButton("Ask Claude", [{ label, prompt }, ...]).
 * kind: "" (secondary), "primary", or "ghost". Call bindAsk(root) once in the page's mount().
 */
export function askButton(label, promptOrItems, { kind = "", size = "" } = {}) {
  const cls = `btn ${kind ? `btn--${kind}` : ""} ${size ? `btn--${size}` : ""}`;
  if (typeof promptOrItems === "string") {
    return html`<button type="button" class="${cls}" data-ask="${promptOrItems}">${icon("sparkles")}${label}</button>`;
  }
  return html`<div class="menu-wrap ask"><button type="button" class="${cls}" data-ask-toggle aria-haspopup="menu" aria-expanded="false">${icon("sparkles")}${label}${icon("chevron-down")}</button>
    <div class="menu menu--right ask__menu" role="menu" hidden>${promptOrItems.map((it) => html`<button type="button" class="menu__item" role="menuitem" data-ask="${it.prompt}">${it.label}</button>`)}</div></div>`;
}

export function bindAsk(root) {
  const closeAll = () => $$(".ask__menu", root).forEach((m) => { m.hidden = true; m.previousElementSibling.setAttribute("aria-expanded", "false"); });
  $$("[data-ask]", root).forEach((b) => b.addEventListener("click", () => { closeAll(); openClaude(b.dataset.ask); }));
  $$("[data-ask-toggle]", root).forEach((b) => {
    const menu = b.nextElementSibling;
    b.addEventListener("click", (e) => { e.stopPropagation(); const open = menu.hidden; closeAll(); menu.hidden = !open; b.setAttribute("aria-expanded", String(open)); if (open) menu.querySelector(".menu__item")?.focus(); });
    menu.addEventListener("keydown", (e) => {
      const items = [...menu.querySelectorAll(".menu__item")], i = items.indexOf(document.activeElement);
      if (e.key === "Escape") { closeAll(); b.focus(); }
      if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      if (e.key === "ArrowUp") { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
    });
  });
  const outside = (e) => { if (!e.target.closest(".ask")) closeAll(); };
  document.addEventListener("click", outside);
  return () => document.removeEventListener("click", outside);
}

/* ---------- The requests, in one place so their wording stays consistent ---------- */
export const ASK = {
  review: (a) => `Review my Solve Log attempt ${a.id} (${a.problemTitle}). Use the Solve Log connector: read the rubric first, follow it, and save the review.`,
  rereview: (a) => `Review my Solve Log attempt ${a.id} (${a.problemTitle}) again and save the new review. Use the Solve Log connector and follow its rubric.`,
  discussAttempt: (a) => `Look at my Solve Log attempt ${a.id} (${a.problemTitle}) and its review with the Solve Log connector. Walk me through the moment that would have cost me the most in a real interview and what I should have said or done instead. Don't give me the full solution unless I ask.`,
  newProblem: (kind) => ({
    practical: "Write me a new medium Stripe-style practical problem with 3 or 4 parts and add it to Solve Log with the Solve Log connector. Include hidden tests and hints. Tell me only the title.",
    algorithms: "Write me a new medium LeetCode-style algorithms problem and add it to Solve Log with the Solve Log connector. Include hidden tests and hints. Tell me only the title.",
    probability: "Write me a new medium probability problem (green book style, with an exact answer) and add it to Solve Log with the Solve Log connector. Include hints. Tell me only the title.",
    brainteaser: "Write me a new medium brain teaser for quant interviews and add it to Solve Log with the Solve Log connector, with a reference solution and hints. Tell me only the title.",
    weakness: "Look at my Solve Log profile with the Solve Log connector, then write a new problem that targets the habits I'm weakest at and add it to Solve Log. Tell me only the title and which habits it targets.",
  })[kind],
  hiddenTests: (p) => `Add hidden tests to my Solve Log problem ${p.id} (${p.title}) with the Solve Log connector. Cover the edge cases in the spec, for every part. Don't show me the tests.`,
  answerKey: (p) => p.kind === "brainteaser"
    ? `Work out a reference solution for my Solve Log brain teaser ${p.id} (${p.title}) and save it with the Solve Log connector's set_answer_key tool. Check it carefully. Don't show it to me, just tell me it's saved.`
    : `Work out the exact answer to my Solve Log probability problem ${p.id} (${p.title}) and save it with the Solve Log connector's set_answer_key tool. Solve it two different ways, or check it with a quick simulation, before saving. Don't show me the answer, just tell me it's saved.`,
  hints: (p) => `Write three hints for each part of my Solve Log problem ${p.id} (${p.title}), from a small nudge to nearly the answer, and save them with the Solve Log connector. Don't show them to me.`,
  explainProblem: (p) => `Explain the solution to my Solve Log problem ${p.id} (${p.title}). Use the Solve Log connector to read it. Start with the key idea, then the approach, then the complexity.`,
  habit: (h) => `Look at my Solve Log profile and the attempts where I missed "${h.label}" with the Solve Log connector. Explain what's going wrong, and give me one concrete drill to build the habit.`,
  plan: () => "Look at my Solve Log profile and recent attempts with the Solve Log connector and plan my practice for this week: which habits to focus on, which sections, and how many mocks.",
};
