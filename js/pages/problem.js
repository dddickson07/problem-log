// Problem page: prompt, your notes and methods, past attempts, Practice and Mock.
// Answers, hidden tests and hints are never shown here.
import { html, raw, $, $$, render as paint } from "../ui/dom.js";
import { pageHeader, emptyState, icon, sectionLabel, badge, tabs } from "../ui/components.js";
import { getProblem, updateProblem } from "../data/problems.js";
import { listAttempts } from "../data/attempts.js";
import { markdown, typeset } from "../lib/markdown.js";
import { relTime, resultText, sizeText, kindText } from "../lib/format.js";
import { toast } from "../ui/toast.js";
import { askButton, bindAsk, ASK } from "../ui/ask.js";

export async function render(params, query) {
  const p = await getProblem(params.id);
  if (!p) {
    return {
      title: "Problem not found",
      content: html`<div class="page">
        ${pageHeader({ title: "Problem not found", crumbs: [{ label: "Problems", href: "#/problems" }, { label: params.id }] })}
        <div class="panel">${emptyState({ iconName: "file-text", title: "This problem isn't in your log", body: "It may have been deleted, or the link is wrong.", action: html`<a class="btn" href="#/problems">Back to problems</a>` })}</div>
      </div>`,
    };
  }
  const attempts = await listAttempts({ problemId: p.id });
  const tab = ["prompt", "notes", "methods"].includes(query.tab) ? query.tab : "prompt";
  const inProgress = attempts.find((a) => a.status === "in_progress");

  const promptHtml = p.parts.map((part, i) => html`${p.parts.length > 1 ? html`<h3 class="t-section prompt-part">Part ${i + 1}${part.title ? `: ${part.title}` : ""}</h3>` : ""}
    <div class="prose">${raw(markdown(part.prompt))}</div>
    ${part.examples?.length ? html`<div class="examples">${part.examples.map((ex) => html`<pre class="code-block">${ex.call}\n# returns ${ex.expected}</pre>`)}</div>` : ""}`);
  const partNote = p.parts.length > 1 ? html`<p class="t-meta" style="margin-top:var(--space-3)">In an attempt, each part unlocks after the one before it.</p>` : "";

  return {
    title: p.title,
    content: html`<div class="page">
      ${pageHeader({
        title: p.title,
        crumbs: [{ label: "Problems", href: "#/problems" }, { label: p.title }],
        actions: html`${askButton("Ask Claude", [...(p.section !== "probability" ? [{ label: "Add hidden tests", prompt: ASK.hiddenTests(p) }] : [{ label: p.kind === "brainteaser" ? "Add a reference solution" : "Add the answer", prompt: ASK.answerKey(p) }]), { label: "Write hints", prompt: ASK.hints(p) }, { label: "Explain the solution", prompt: ASK.explainProblem(p) }], { kind: "ghost" })}
          <a class="btn btn--ghost" href="#/problems/${p.id}/edit">${icon("edit")}Edit</a>
          ${inProgress ? html`<a class="btn" href="#/problems/${p.id}/solve?resume=${inProgress.id}">Resume attempt</a>` : html`<a class="btn" href="#/problems/${p.id}/solve?mode=practice">${icon("play")}Practice</a>`}
          <a class="btn btn--primary" href="#/problems/${p.id}/solve?mode=mock">${icon("timer")}Start mock</a>`,
      })}
      <div class="meta-row">${sectionLabel(p.section)}${kindText(p) ? html`<span class="t-secondary">${kindText(p)}</span>` : ""}<span class="t-secondary">${sizeText(p)}</span>${(p.techniques || []).map((t) => html`<span class="tag">${t}</span>`)}${p.createdBy === "claude" ? html`<span class="t-meta">Written by Claude</span>` : ""}${p.source ? html`<a href="${p.source}" target="_blank" rel="noopener" class="t-ui">Source ${icon("external-link")}</a>` : ""}</div>
      <div class="two-col">
        <div>
          ${tabs([{ value: "prompt", label: "Prompt" }, { value: "notes", label: "Your notes" }, { value: "methods", label: "Methods", count: (p.methods || []).length }], tab)}
          <div class="tab-body" id="tabBody">${tab === "prompt" ? html`<div class="panel panel__body" id="promptBody">${promptHtml}${partNote}</div>` : ""}</div>
        </div>
        <aside>
          <div class="page-section__head"><h2 class="t-section">Attempts</h2></div>
          ${attempts.length ? html`<div class="list">${attempts.map((a) => html`<a class="list__row row--mini" href="#/attempts/${a.id}">
              <span><span class="list__title">${relTime(a.startedAt)}</span> <span class="t-meta">${a.mode === "mock" ? "Mock" : "Practice"}</span><br><span class="t-secondary num">${resultText(a)}</span></span>
              ${a.status === "finished" && !a.review ? badge("Not reviewed", "below") : a.review ? html`<span class="t-meta">Reviewed</span>` : ""}
            </a>`)}</div>`
          : html`<div class="panel">${emptyState({ iconName: "history", title: "Not attempted yet", body: "Practice it at your own pace, or start a mock to do it under interview conditions." })}</div>`}
        </aside>
      </div>
    </div>`,
    mount(root) {
      $$("[data-tab]", root).forEach((b) => (b.onclick = () => { location.hash = `/problems/${p.id}${b.dataset.tab === "prompt" ? "" : `?tab=${b.dataset.tab}`}`; }));
      const body = $("#tabBody", root);
      if (tab === "prompt") typeset(body);
      if (tab === "notes") notesEditor(body, p, "notes");
      if (tab === "methods") methodsEditor(body, p);
      return bindAsk(root);
    },
  };
}

/** Markdown notes with a write/preview toggle. Saves on blur and with Cmd/Ctrl+S. */
function notesEditor(el, p, field) {
  let mode = (p[field] || "").trim() ? "preview" : "write";
  const draw = () => {
    paint(el, html`<div class="panel">
      <div class="panel__header"><div class="segmented" role="group" aria-label="Notes view"><button type="button" data-m="write" aria-pressed="${mode === "write"}">Write</button><button type="button" data-m="preview" aria-pressed="${mode === "preview"}">Preview</button></div><span style="flex:1"></span><span class="t-meta" id="saveState"></span></div>
      ${mode === "write" ? html`<textarea class="textarea notes-area" id="notes" placeholder="Your thinking, the trick, what tripped you up. Markdown and $math$ work.">${p[field] || ""}</textarea>`
        : html`<div class="panel__body prose" id="notesPreview">${(p[field] || "").trim() ? raw(markdown(p[field])) : html`<span class="t-secondary">No notes yet.</span>`}</div>`}
    </div>`);
    $$("[data-m]", el).forEach((b) => (b.onclick = () => { mode = b.dataset.m; draw(); }));
    const ta = $("#notes", el);
    if (ta) {
      const save = async () => {
        if (ta.value === (p[field] || "")) return;
        p[field] = ta.value; $("#saveState", el).textContent = "Saving";
        try { await updateProblem(p.id, { [field]: ta.value }); $("#saveState", el).textContent = "Saved"; }
        catch { $("#saveState", el).textContent = "Not saved"; toast("Couldn't save notes. Check your connection.", { icon: "circle-alert" }); }
      };
      ta.onblur = save;
      ta.onkeydown = (e) => { if ((e.metaKey || e.ctrlKey) && e.key === "s") { e.preventDefault(); save(); } };
      ta.focus();
    } else typeset($("#notesPreview", el));
  };
  draw();
}

/** Solution methods: each a titled markdown note. */
function methodsEditor(el, p) {
  const methods = p.methods || [];
  const draw = () => {
    paint(el, html`${methods.length ? methods.map((m, i) => html`<div class="panel method" data-i="${i}">
        <div class="panel__header"><input class="input method__title" value="${m.title}" placeholder="Method name, like Two pointers" aria-label="Method name"><button type="button" class="btn btn--ghost btn--sm" data-del="${i}">Remove</button></div>
        <textarea class="textarea notes-area" placeholder="How it works, its complexity, and code in a \`\`\` block.">${m.body}</textarea>
      </div>`) : html`<div class="panel">${emptyState({ iconName: "file-text", title: "No methods yet", body: "Write up each way to solve it, such as brute force and the optimal approach, so you can compare them later." })}</div>`}
      <div class="form-actions" style="justify-content:flex-start"><button type="button" class="btn" id="addMethod">${icon("plus")}Add method</button><span class="t-meta" id="saveState"></span></div>`);
    const save = async () => {
      $$(".method", el).forEach((box) => { const m = methods[+box.dataset.i]; m.title = $(".method__title", box).value; m.body = $("textarea", box).value; });
      p.methods = methods; $("#saveState", el).textContent = "Saving";
      try { await updateProblem(p.id, { methods }); $("#saveState", el).textContent = "Saved"; } catch { $("#saveState", el).textContent = "Not saved"; }
    };
    $$(".method input, .method textarea", el).forEach((x) => (x.onblur = save));
    $$("[data-del]", el).forEach((b) => (b.onclick = () => { methods.splice(+b.dataset.del, 1); draw(); save(); }));
    $("#addMethod", el).onclick = () => { methods.push({ title: "", body: "" }); draw(); $$(".method__title", el).at(-1).focus(); };
  };
  draw();
}
