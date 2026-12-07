// Add or edit a problem: prompt by part, examples, starter code, and the private key
// (hidden tests, answer, hints). Claude can fill the same fields through the connector.
import { html, $, $$, render as paint } from "../ui/dom.js";
import { pageHeader, icon, segmented } from "../ui/components.js";
import { getProblem, getKey, createProblem, updateProblem, setKey, deleteProblem } from "../data/problems.js";
import { toast } from "../ui/toast.js";

const blankPart = () => ({ title: "", prompt: "", setup: "", examples: [{ call: "", expected: "" }], hidden: [], hints: ["", "", ""] });

export async function render(params, query) {
  const editing = !!params.id;
  let p = null, key = null;
  if (editing) {
    [p, key] = await Promise.all([getProblem(params.id), getKey(params.id)]);
    if (!p) return (await import("./problem.js")).render(params);
  }
  const state = {
    title: p?.title || "", section: p?.section || (["practical", "algorithms", "probability"].includes(query.section) ? query.section : "algorithms"),
    kind: p?.kind || "probability", difficulty: p?.difficulty || "medium", techniques: (p?.techniques || []).join(", "), source: p?.source || "",
    starter: p?.starter || "", compare: p?.compare || "exact",
    parts: (p?.parts || [{}]).map((part, i) => ({ ...blankPart(), ...part, examples: part.examples?.length ? part.examples : [{ call: "", expected: "" }],
      hidden: key?.hiddenTests?.[i] || [], hints: [...(key?.hints?.[i] || []), "", "", ""].slice(0, 3) })),
    answer: key?.answer?.value || "", accepted: (key?.answer?.accepted || []).join(", "), solution: key?.solution || "",
    keyHidden: !!(key?.answer?.value || key?.solution),
  };
  if (!editing && state.parts.length === 0) state.parts = [blankPart()];

  const title = editing ? `Edit ${p.title}` : "Add problem";
  return {
    title,
    content: html`<div class="page page--form">
      ${pageHeader({ title, crumbs: [{ label: "Problems", href: "#/problems" }, ...(editing ? [{ label: p.title, href: `#/problems/${p.id}` }] : []), { label: editing ? "Edit" : "Add problem" }] })}
      <form id="form" novalidate></form>
    </div>`,
    mount(root) {
      const form = $("#form", root);
      const draw = () => {
        const isP = state.section === "practical", isProb = state.section === "probability", isT = isProb && state.kind === "brainteaser";
        paint(form, html`
          <section class="form-section">
            <label class="field"><span class="field__label">Title</span><input class="input" name="title" value="${state.title}" placeholder="Merge intervals" required><span class="field__error" data-err="title" hidden></span></label>
            <div class="field"><span class="field__label">Section</span>${segmented("Section", [{ value: "practical", label: "Practical" }, { value: "algorithms", label: "Algorithms" }, { value: "probability", label: "Probability" }], state.section, "data-section")}</div>
            ${isProb ? html`<div class="field"><span class="field__label">Kind</span>${segmented("Kind", [{ value: "probability", label: "Probability problem" }, { value: "brainteaser", label: "Brain teaser" }], state.kind, "data-kind")}</div>` : ""}
            <div class="form-row">
              ${isP ? "" : html`<label class="field"><span class="field__label">Difficulty</span><select class="select" name="difficulty">${["easy", "medium", "hard"].map((d) => html`<option value="${d}" ${state.difficulty === d ? html`selected` : ""}>${d[0].toUpperCase() + d.slice(1)}</option>`)}</select><span class="field__help">Sets the target time for pace.</span></label>`}
              <label class="field"><span class="field__label">Techniques</span><input class="input" name="techniques" value="${state.techniques}" placeholder="hash map, sorting"><span class="field__help">Separate with commas.</span></label>
            </div>
            <label class="field"><span class="field__label">Source link</span><input class="input" name="source" value="${state.source}" placeholder="https://leetcode.com/problems/two-sum/"></label>
          </section>

          ${state.parts.map((part, i) => html`<section class="form-section" data-part="${i}">
            <div class="form-section__head"><h2 class="t-section">${isP ? `Part ${i + 1}` : "Problem"}</h2>${isP && state.parts.length > 1 ? html`<button type="button" class="btn btn--ghost btn--sm" data-remove-part="${i}">Remove part</button>` : ""}</div>
            ${isP ? html`<label class="field"><span class="field__label">Part title</span><input class="input" data-f="title" value="${part.title}" placeholder="Messier files"></label>` : ""}
            <label class="field"><span class="field__label">Prompt</span><textarea class="textarea" data-f="prompt" rows="6" placeholder="Paste the problem statement">${part.prompt}</textarea><span class="field__help">Markdown works: **bold**, \`code\`, lists, code blocks with \`\`\`, and math with $…$.</span><span class="field__error" data-err="prompt-${i}" hidden></span></label>
            ${isProb ? "" : html`
              <label class="field"><span class="field__label">Setup code</span><textarea class="textarea mono" data-f="setup" rows="3" placeholder='ex1 = "id,status\\na1,ok"'>${part.setup}</textarea><span class="field__help">Python that runs before the examples, such as sample inputs. Optional.</span></label>
              ${testRows("Examples", "Shown while you solve. Run them with Ctrl + Enter.", part.examples, i, "examples")}
              ${testRows("Hidden tests", "Run when you end the attempt. Leave these for Claude to write if you like.", part.hidden, i, "hidden")}`}
            <div class="field"><span class="field__label">Hints</span><span class="field__help">From a nudge to nearly the answer. Available in practice, locked in mocks.</span>
              ${part.hints.map((h, k) => html`<input class="input" data-hint="${k}" value="${h}" placeholder="Hint ${k + 1}">`)}</div>
          </section>`)}
          ${isP ? html`<button type="button" class="btn" id="addPart">${icon("plus")}Add part</button>` : ""}

          <section class="form-section">
            ${isProb ? (state.keyHidden && (isT ? state.solution : state.answer)
              ? html`<div class="field"><span class="field__label">${isT ? "Reference solution" : "Answer"}</span><div class="key-hidden"><span class="t-secondary">Saved and hidden, so it doesn't spoil the problem.</span><button type="button" class="btn btn--ghost btn--sm" id="showKey">Show</button></div></div>`
              : isT
              ? html`<label class="field"><span class="field__label">Reference solution</span><textarea class="textarea" name="solution" rows="4" placeholder="Two weighings: 3 against 3, then…">${state.solution}</textarea><span class="field__help">Optional. Leave it blank and ask Claude to add one, so you never see it. Claude uses it to judge whether your strategy works.</span></label>`
              : html`<div class="form-row"><label class="field"><span class="field__label">Answer</span><input class="input mono" name="answer" value="${state.answer}" placeholder="8/35"><span class="field__help">Optional. Leave it blank and ask Claude to add it, so you never see it.</span></label>
                  <label class="field"><span class="field__label">Other accepted forms</span><input class="input mono" name="accepted" value="${state.accepted}" placeholder="1 - 27/35"><span class="field__help">Separate with commas. Equivalent decimals count automatically.</span></label></div>`)
            : html`<label class="field"><span class="field__label">Starter code</span><textarea class="textarea mono" name="starter" rows="5" placeholder="def two_sum(nums, target):\n    pass">${state.starter}</textarea></label>
              ${state.section === "algorithms" ? html`<div class="field"><span class="field__label">Comparing answers</span>${segmented("Comparing answers", [{ value: "exact", label: "Exact" }, { value: "unordered", label: "Any order" }], state.compare, "data-compare")}<span class="field__help">Any order treats [1, 0] and [0, 1] as the same answer.</span></div>` : ""}`}
          </section>

          <div class="form-actions">
            ${editing ? html`<button type="button" class="btn btn--ghost form-actions__danger" id="delete">Delete problem</button>` : ""}
            <a class="btn btn--ghost" href="${editing ? `#/problems/${p.id}` : "#/problems"}">Cancel</a>
            <button type="submit" class="btn btn--primary" id="save">${editing ? "Save changes" : "Add problem"}</button>
          </div>`);
        bind();
      };

      const testRows = (label, help, rows, i, kind) => html`<div class="field"><span class="field__label">${label}</span><span class="field__help">${help}</span>
        <div class="test-rows">${rows.map((r, k) => html`<div class="test-row"><input class="input mono" data-${kind}-call="${k}" value="${r.call}" placeholder="two_sum([2, 7, 11, 15], 9)" aria-label="${label} ${k + 1} call"><span class="t-meta">returns</span><input class="input mono" data-${kind}-expected="${k}" value="${r.expected}" placeholder="[0, 1]" aria-label="${label} ${k + 1} expected"><button type="button" class="btn btn--ghost btn--icon btn--sm" data-del-${kind}="${k}" aria-label="Remove">${icon("x")}</button></div>`)}</div>
        <button type="button" class="btn btn--ghost btn--sm" data-add-${kind}="${i}">${icon("plus")}Add ${kind === "hidden" ? "hidden test" : "example"}</button></div>`;

      const collect = () => {
        const f = form;
        const val = (n) => f.querySelector(`[name="${n}"]`)?.value ?? undefined;
        ["title", "difficulty", "techniques", "source", "starter", "answer", "accepted", "solution"].forEach((n) => { const v = val(n); if (v !== undefined) state[n] = v; });
        $$("[data-part]", f).forEach((sec) => {
          const part = state.parts[+sec.dataset.part];
          $$("[data-f]", sec).forEach((el) => (part[el.dataset.f] = el.value));
          for (const kind of ["examples", "hidden"]) {
            part[kind] = $$(`[data-${kind}-call]`, sec).map((el, k) => ({ call: el.value.trim(), expected: $(`[data-${kind}-expected="${k}"]`, sec).value.trim() }));
          }
          part.hints = $$("[data-hint]", sec).map((el) => el.value);
        });
      };

      const bind = () => {
        $$("[data-section]", form).forEach((b) => (b.onclick = () => { collect(); state.section = b.dataset.section; if (state.section !== "practical") state.parts = state.parts.slice(0, 1); draw(); }));
        $$("[data-kind]", form).forEach((b) => (b.onclick = () => { collect(); state.kind = b.dataset.kind; draw(); }));
        $$("[data-compare]", form).forEach((b) => (b.onclick = () => { collect(); state.compare = b.dataset.compare; draw(); }));
        $("#showKey", form) && ($("#showKey", form).onclick = () => { collect(); state.keyHidden = false; draw(); });
        $("#addPart", form) &&($("#addPart", form).onclick = () => { collect(); state.parts.push(blankPart()); draw(); });
        $$("[data-remove-part]", form).forEach((b) => (b.onclick = () => { collect(); state.parts.splice(+b.dataset.removePart, 1); draw(); }));
        for (const kind of ["examples", "hidden"]) {
          $$(`[data-add-${kind}]`, form).forEach((b) => (b.onclick = () => { collect(); state.parts[+b.dataset[kind === "examples" ? "addExamples" : "addHidden"]][kind].push({ call: "", expected: "" }); draw(); }));
          $$(`[data-del-${kind}]`, form).forEach((b) => (b.onclick = () => { collect(); const part = state.parts[+b.closest("[data-part]").dataset.part]; part[kind].splice(+b.dataset[kind === "examples" ? "delExamples" : "delHidden"], 1); draw(); }));
        }
        $("#delete", form) && ($("#delete", form).onclick = async () => {
          if (!confirmDelete()) return;
          await deleteProblem(p.id); toast("Problem deleted"); location.hash = "/problems";
        });
      };

      form.onsubmit = async (e) => {
        e.preventDefault();
        collect();
        let ok = true;
        const err = (name, msg) => {
          const el = $(`[data-err="${name}"]`, form);
          if (el) { el.hidden = !msg; el.textContent = msg || ""; el.closest(".field").querySelector("input,textarea")?.setAttribute("aria-invalid", msg ? "true" : "false"); }
          if (msg) ok = false;
        };
        err("title", state.title.trim() ? "" : "Give the problem a title.");
        state.parts.forEach((part, i) => err(`prompt-${i}`, part.prompt.trim() ? "" : "Paste the problem statement."));
        if (!ok) { $(".field__error:not([hidden])", form)?.closest(".field")?.querySelector("input,textarea")?.focus(); return; }
        const isProb = state.section === "probability";
        const clean = (rows) => rows.filter((r) => r.call && r.expected);
        const data = {
          title: state.title.trim(), section: state.section, kind: isProb ? state.kind : null,
          difficulty: state.section === "practical" ? null : state.difficulty,
          techniques: state.techniques.split(",").map((t) => t.trim()).filter(Boolean), source: state.source.trim(),
          starter: isProb ? "" : state.starter, compare: state.compare,
          parts: state.parts.map((part) => ({ title: part.title.trim(), prompt: part.prompt, setup: isProb ? "" : part.setup, examples: isProb ? [] : clean(part.examples) })),
        };
        const keyData = {
          hiddenTests: Object.fromEntries(state.parts.map((part, i) => [i, isProb ? [] : clean(part.hidden)])),
          hints: Object.fromEntries(state.parts.map((part, i) => [i, part.hints.map((h) => h.trim()).filter(Boolean)])),
          answer: isProb && state.kind === "probability" && state.answer.trim() ? { value: state.answer.trim(), accepted: state.accepted.split(",").map((s) => s.trim()).filter(Boolean) } : null,
          solution: isProb && state.kind === "brainteaser" ? state.solution.trim() : "",
        };
        const btn = $("#save", form); btn.setAttribute("aria-busy", "true");
        try {
          let id = p?.id;
          if (editing) { await updateProblem(id, data); await setKey(id, keyData); toast("Changes saved"); }
          else { id = await createProblem(data, keyData); toast("Problem added"); }
          location.hash = `/problems/${id}`;
        } catch (e2) {
          btn.removeAttribute("aria-busy");
          toast("Couldn't save. Check your connection and try again.", { icon: "circle-alert" });
        }
      };

      draw();
    },
  };
}

function confirmDelete() {
  // A native confirm keeps this simple and keyboard-friendly; deletion can't be undone.
  return window.confirm("Delete this problem? Its attempts stay in your history. This can't be undone.");
}
