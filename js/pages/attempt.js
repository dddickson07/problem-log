// Attempt review: results, the replay (timeline, transcript, code at that moment),
// and Claude's habit checks once the attempt has been reviewed.
import { html, raw, $, $$, render as paint, mmss } from "../ui/dom.js";
import { pageHeader, emptyState, icon, sectionLabel, badge } from "../ui/components.js";
import { getAttempt, getEvents, deleteAttempt } from "../data/attempts.js";
import { getProblem } from "../data/problems.js";
import { HABIT_BY_ID, SKILLS, SKILL_NAMES } from "../lib/habits.js";
import { relTime, minutes } from "../lib/format.js";
import { toast } from "../ui/toast.js";
import { askButton, bindAsk, ASK } from "../ui/ask.js";

const toSeconds = (ts) => {
  const m = String(ts).match(/^(\d+):(\d{2})$/);
  return m ? +m[1] * 60 + +m[2] : null;
};

export async function render(params) {
  const a = await getAttempt(params.id);
  if (!a) {
    return {
      title: "Attempt not found",
      content: html`<div class="page">${pageHeader({ title: "Attempt not found", crumbs: [{ label: "Attempts", href: "#/attempts" }, { label: params.id }] })}
        <div class="panel">${emptyState({ iconName: "history", title: "This attempt isn't in your log", body: "It may have been deleted, or the link is wrong.", action: html`<a class="btn" href="#/attempts">Back to attempts</a>` })}</div></div>`,
    };
  }
  const [events, problem] = await Promise.all([getEvents(a.id), getProblem(a.problemId)]);
  const s = a.signals || {};
  const r = a.review;
  const isCode = a.section !== "probability";
  const isTeaser = a.kind === "brainteaser";
  const duration = s.seconds || (events.length ? events[events.length - 1].t : 0) || 1;
  const speech = events.filter((e) => e.type === "speech");
  const snaps = events.filter((e) => e.type === (isCode ? "code" : "scratch"));
  const parts = events.filter((e) => e.type === "part");
  const gaps = events.filter((e) => e.type === "gap");
  const hidden = events.find((e) => e.type === "hidden-tests");
  const requestText = `Review my ${a.problemTitle} attempt (${a.id})`;

  // Flags on the timeline: issues cost, missed habits are worth fixing, things that went well pass.
  const flags = [];
  if (r) {
    for (const it of r.top_issues || []) for (const ev of it.evidence || []) { const t = toSeconds(ev); if (t != null) flags.push({ t, kind: "cost", text: it.issue }); }
    for (const [id, h] of Object.entries(r.habits || {})) if (h.result === "missed") for (const ev of h.evidence || []) { const t = toSeconds(ev); if (t != null && !flags.some((f) => Math.abs(f.t - t) < 2)) flags.push({ t, kind: "below", text: HABIT_BY_ID[id]?.label || id }); }
    for (const it of r.went_well || []) for (const ev of it.evidence || []) { const t = toSeconds(ev); if (t != null) flags.push({ t, kind: "pass", text: it.point }); }
  }
  const flaggedLines = new Map();
  for (const f of flags) {
    let best = null;
    for (const l of speech) if (Math.abs(l.t - f.t) <= 5 && (!best || Math.abs(l.t - f.t) < Math.abs(best.t - f.t))) best = l;
    if (best && f.kind !== "pass") flaggedLines.set(best.t, f.kind);
  }

  const timeDelta = s.targetSeconds ? Math.round((s.seconds - s.targetSeconds) / 60) : null;
  const metrics = [];
  if (isCode && s.testsTotal != null) metrics.push({ label: "Hidden tests", value: html`${s.testsPassed}<span class="t-meta metric__of">of ${s.testsTotal}</span>` });
  if (a.section === "practical") metrics.push({ label: "Parts reached", value: html`${s.partsReached}<span class="t-meta metric__of">of ${a.partsTotal}</span>` });
  if (!isCode && !isTeaser) metrics.push({ label: "Answer", value: s.answerCorrect == null ? html`<span class="t-secondary">${!r ? "After review" : s.answer ? "Unreadable" : "None given"}</span>` : html`${s.answerCorrect ? html`<span class="delta--up">Correct</span>` : html`<span class="delta--down">Incorrect</span>`}${s.statedAnswer ? html`<span class="t-meta metric__of">said at ${mmss(s.statedAnswer.t)}</span>` : ""}` });
  if (isTeaser) metrics.push({ label: "Solved", value: r?.solved == null ? html`<span class="t-secondary">After review</span>` : r.solved ? html`<span class="delta--up">Yes</span>` : html`<span class="delta--down">No</span>` });
  metrics.push({ label: "Time", value: html`${mmss(s.seconds || 0)}${timeDelta != null ? html`<span class="delta ${timeDelta > 0 ? "delta--down" : "delta--up"}">${timeDelta > 0 ? `${timeDelta} min over` : "On pace"}</span>` : ""}` });
  metrics.push({ label: "Talk time", value: s.talkShare != null ? `${Math.round(s.talkShare * 100)}%` : "–" });
  metrics.push({ label: "Longest silence", value: s.longestSilence != null ? mmss(s.longestSilence) : "–" });
  if (a.mode === "practice" && s.hintsOpened) metrics.push({ label: "Hints opened", value: String(s.hintsOpened) });

  // Habit checks grouped by skill (skipping not-applicable ones).
  const groups = r ? SKILLS.map((skill) => {
    const rows = Object.entries(r.habits || {}).filter(([id, h]) => HABIT_BY_ID[id]?.skill === skill && h.result !== "na");
    return { skill, rows, did: rows.filter(([, h]) => h.result === "did").length };
  }).filter((g) => g.rows.length) : [];

  const tickLabels = [0, 0.25, 0.5, 0.75, 1].map((f) => mmss(duration * f));

  return {
    title: a.problemTitle,
    content: html`<div class="page">
      ${pageHeader({
        title: a.problemTitle,
        crumbs: [{ label: "Attempts", href: "#/attempts" }, { label: a.problemTitle }],
        actions: html`${r ? askButton("Ask Claude", [{ label: "Walk me through my biggest mistake", prompt: ASK.discussAttempt(a) }, { label: "Review it again", prompt: ASK.rereview(a) }]) : ""}
          ${problem ? html`<a class="btn" href="#/problems/${a.problemId}">Open problem</a>` : ""}
          <div class="menu-wrap"><button class="btn btn--icon" id="moreBtn" aria-label="More actions" aria-haspopup="menu" aria-expanded="false">${icon("ellipsis")}</button>
          <div class="menu menu--right" id="moreMenu" role="menu" hidden>
            <button class="menu__item" role="menuitem" data-act="copy">${icon("copy")}Copy review request</button>
            ${problem ? html`<button class="menu__item" role="menuitem" data-act="mock">${icon("rotate-ccw")}Redo as mock</button>` : ""}
            <div class="menu__sep"></div>
            <button class="menu__item menu__item--danger" role="menuitem" data-act="delete">Delete attempt</button>
          </div></div>`,
      })}
      <div class="meta-row">${sectionLabel(a.section)}${a.mode === "mock" ? badge("Mock", "cost") : badge("Practice")}<span class="t-secondary">${relTime(a.startedAt)}</span>${a.review ? html`<span class="t-meta">Reviewed ${relTime(a.reviewedAt)}</span>` : ""}</div>

      ${a.status === "in_progress" ? html`<div class="callout block"><div class="callout__body"><div class="callout__title">This attempt is still open</div><div class="t-secondary">Pick up where you left off. The clock continues from when you stopped.</div></div><a class="btn btn--primary btn--sm" href="#/problems/${a.problemId}/solve?resume=${a.id}">Resume</a></div>`
        : a.status === "abandoned" ? html`<div class="alert alert--below block">${icon("triangle-alert")}<span>This attempt was left open for more than 2 hours, so it's marked abandoned and won't count toward your habits.</span></div>`
        : !r ? html`<div class="callout block"><div class="callout__body"><div class="callout__title">Not reviewed yet</div><div class="t-secondary">Claude reads the attempt through your connector and saves its habit checks here. Reload this page when it's done.</div></div><button class="btn btn--ghost btn--sm" id="copyReq">${icon("copy")}Copy request</button>${askButton("Review in Claude", ASK.review(a), { kind: "primary", size: "sm" })}</div>` : ""}

      ${a.status !== "in_progress" ? html`<div class="metrics block" style="--cols:${metrics.length}">${metrics.map((m) => html`<div class="metric"><div class="metric__label">${m.label}</div><div class="metric__value">${m.value}</div></div>`)}</div>` : ""}
      ${r?.summary ? html`<p class="t-body block">${r.summary}</p>` : ""}

      <section class="block">
        <div class="page-section__head"><h2 class="t-section">Replay</h2><span class="t-meta">Drag the timeline or click a line of the transcript.</span></div>
        <div class="panel replay-panel">
          <div class="timeline" id="timeline" role="slider" tabindex="0" aria-label="Replay position" aria-valuemin="0" aria-valuemax="${Math.round(duration)}" aria-valuenow="0">
            <div class="timeline__rail"></div><div class="timeline__progress" id="tlProgress"></div>
            ${parts.length > 1 ? parts.map((p) => html`<div class="timeline__part" style="left:${(p.t / duration) * 100}%"><span>Part ${p.part + 1}</span></div>`) : ""}
            ${flags.map((f) => html`<button class="timeline__flag timeline__flag--${f.kind}" style="left:${Math.min(100, (f.t / duration) * 100)}%" data-t="${f.t}" aria-label="${mmss(f.t)}: ${f.text}" title="${mmss(f.t)}: ${f.text}"></button>`)}
            <div class="timeline__playhead" id="tlHead"></div>
          </div>
          <div class="timeline__axis">${tickLabels.map((t) => html`<span>${t}</span>`)}</div>
          ${flags.length ? html`<div class="legend-row"><span><i class="legend-dot timeline__flag--cost"></i>Would cost you</span><span><i class="legend-dot timeline__flag--below"></i>Habit missed</span><span><i class="legend-dot timeline__flag--pass"></i>Went well</span></div>` : ""}
        </div>
        <div class="replay">
          <div class="panel replay__col">
            <div class="panel__header">Transcript</div>
            <div class="replay__scroll" id="transcript">${speech.length ? interleave(speech, gaps, s.seconds).map((l) => l.silence
              ? html`<div class="transcript-line transcript-line--silence" data-t="${l.t}"><span class="transcript-line__time">${mmss(l.t)}</span><span class="transcript-line__text">${l.text}</span></div>`
              : html`<div class="transcript-line" data-t="${l.t}" ${flaggedLines.has(l.t) ? html`data-flag="${flaggedLines.get(l.t)}"` : ""}><span class="transcript-line__time">${mmss(l.t)}</span><span class="transcript-line__text">${l.text}</span></div>`)
              : html`<div class="empty"><div class="empty__title">No transcript</div><div class="empty__body">Nothing was transcribed in this attempt. Check that the microphone is allowed next time.</div></div>`}</div>
          </div>
          <div class="panel replay__col">
            <div class="panel__header"><span>${isCode ? "Code" : "Scratch pad"} at <span class="mono" id="snapAt">0:00</span></span><span style="flex:1"></span><span id="snapSaved"></span></div>
            <pre class="replay__code" id="snap"></pre>
          </div>
        </div>
      </section>

      ${r ? html`<div class="two-col block">
        <section>
          <div class="page-section__head"><h2 class="t-section">Habits</h2><span class="t-meta">${Object.values(r.habits || {}).filter((h) => h.result === "did").length} of ${Object.values(r.habits || {}).filter((h) => h.result !== "na").length}</span></div>
          <div class="panel panel__body">${groups.map((g) => html`<div class="habit-group">
            <div class="habit-group__head"><span class="t-section">${SKILL_NAMES[g.skill]}</span><span class="habit-group__count">${g.did} of ${g.rows.length}</span></div>
            ${g.rows.map(([id, h]) => html`<div class="habit-check" data-r="${h.result}">${icon(h.result === "did" ? "check" : "x")}<span>${HABIT_BY_ID[id]?.label || id}${h.note ? html`<span class="habit-check__note">${h.note}</span>` : ""}</span>${evidenceButton(h.evidence)}</div>`)}
          </div>`)}</div>
        </section>
        <section>
          ${r.top_issues?.length ? html`<div class="page-section__head"><h2 class="t-section">What would cost you in a real round</h2></div>
            <div class="panel">${r.top_issues.map((it) => html`<div class="issue-row">${evidenceButton(it.evidence)}<div><div>${it.issue}</div>${it.fix ? html`<div class="t-secondary issue-row__fix">${it.fix}</div>` : ""}</div></div>`)}</div>` : ""}
          ${r.went_well?.length ? html`<div class="page-section__head section-gap"><h2 class="t-section">What went well</h2></div>
            <div class="panel">${r.went_well.map((it) => html`<div class="issue-row">${evidenceButton(it.evidence)}<div>${it.point}</div></div>`)}</div>` : ""}
          ${r.errors?.length ? html`<div class="page-section__head section-gap"><h2 class="t-section">Errors</h2></div>
            <div class="row-wrap">${r.errors.map((e) => html`<span class="tag">${e.tag}</span>`)}</div>` : ""}
        </section>
      </div>` : ""}

      ${hidden?.results?.length ? html`<details class="disclosure panel block"><summary>${icon("chevron-right")}Test results<span class="counter">${hidden.passed} of ${hidden.total}</span></summary>
        <div class="console">${hidden.results.map((p) => html`${a.partsTotal > 1 ? html`<b>Part ${p.part + 1}${p.hidden ? "" : " (examples, no hidden tests)"}</b>\n` : ""}${p.results.map((t) => t.passed
          ? html`<span class="console__pass">Passed  ${t.call}</span>\n`
          : html`<span class="console__fail">Failed  ${t.call}</span>\n  expected ${t.expected}\n  got      ${t.error || t.got}\n`)}`)}</div></details>` : ""}
    </div>`,
    mount(root) {
      // Replay
      const tl = $("#timeline", root);
      let cur = 0;
      const seek = (t) => {
        cur = Math.max(0, Math.min(duration, t));
        const pct = (cur / duration) * 100;
        $("#tlProgress", root).style.width = pct + "%";
        $("#tlHead", root).style.left = pct + "%";
        tl.setAttribute("aria-valuenow", String(Math.round(cur)));
        tl.setAttribute("aria-valuetext", mmss(cur));
        const snap = [...snaps].reverse().find((x) => x.t <= cur) || snaps[0];
        $("#snap", root).textContent = snap ? snap.text || "(empty)" : "Nothing written yet.";
        $("#snapAt", root).textContent = mmss(cur);
        $("#snapSaved", root).textContent = snap ? `saved at ${mmss(snap.t)}` : "";
        const lines = $$(".transcript-line", root);
        let currentLine = null;
        for (const l of lines) if (+l.dataset.t <= cur + 0.5) currentLine = l;
        lines.forEach((l) => l.toggleAttribute("aria-current", l === currentLine));
        if (currentLine) {
          const box = $("#transcript", root);
          const top = currentLine.offsetTop - box.offsetTop;
          if (top < box.scrollTop || top > box.scrollTop + box.clientHeight - 40) box.scrollTop = top - 60;
        }
      };
      const fromEvent = (e) => { const rect = tl.getBoundingClientRect(); seek(((e.clientX - rect.left) / rect.width) * duration); };
      let dragging = false;
      tl.addEventListener("pointerdown", (e) => { if (e.target.closest(".timeline__flag")) return; dragging = true; tl.setPointerCapture(e.pointerId); fromEvent(e); });
      tl.addEventListener("pointermove", (e) => dragging && fromEvent(e));
      tl.addEventListener("pointerup", () => (dragging = false));
      tl.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight") { e.preventDefault(); seek(cur + (e.shiftKey ? 30 : 5)); }
        if (e.key === "ArrowLeft") { e.preventDefault(); seek(cur - (e.shiftKey ? 30 : 5)); }
        if (e.key === "Home") seek(0);
        if (e.key === "End") seek(duration);
      });
      $$("[data-t]", root).forEach((el) => el.addEventListener("click", () => seek(+el.dataset.t)));
      const firstFlag = flags.filter((f) => f.kind !== "pass").sort((x, y) => x.t - y.t)[0];
      seek(firstFlag ? firstFlag.t : 0);

      // Actions
      $("#copyReq", root) && ($("#copyReq", root).onclick = () => copy(requestText));
      const btn = $("#moreBtn", root), menu = $("#moreMenu", root);
      const close = () => { menu.hidden = true; btn.setAttribute("aria-expanded", "false"); };
      btn.onclick = (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute("aria-expanded", String(!menu.hidden)); };
      const outside = (e) => { if (!menu.hidden && !menu.contains(e.target)) close(); };
      document.addEventListener("click", outside);
      menu.onclick = async (e) => {
        const act = e.target.closest("[data-act]")?.dataset.act; if (!act) return; close();
        if (act === "copy") copy(requestText);
        if (act === "mock") location.hash = `/problems/${a.problemId}/solve?mode=mock`;
        if (act === "delete") {
          if (!window.confirm("Delete this attempt and its transcript? This can't be undone.")) return;
          await deleteAttempt(a.id, a.eventChunks || 0); toast("Attempt deleted"); location.hash = "/attempts";
        }
      };
      const unbindAsk = bindAsk(root);
      return () => { document.removeEventListener("click", outside); unbindAsk(); };
    },
  };
}

function evidenceButton(evidence = []) {
  const t = evidence.map(toSeconds).find((x) => x != null);
  if (t != null) return html`<button class="habit-check__at" data-t="${t}">${mmss(t)}</button>`;
  return html`<span class="t-meta">${evidence.includes("absent") ? "Absent" : evidence.includes("end") ? "End" : ""}</span>`;
}

/** Transcript lines plus silences over a minute, in time order. */
function interleave(speech, gaps, seconds) {
  const out = [];
  let cursor = 0;
  for (const l of speech) {
    if (l.t - cursor > 60) out.push({ t: cursor, silence: true, text: `No speech for ${mmss(l.t - cursor)}` });
    out.push(l);
    cursor = l.t + l.text.split(/\s+/).length / 2.5;
  }
  if (seconds && seconds - cursor > 60) out.push({ t: cursor, silence: true, text: `No speech for ${mmss(seconds - cursor)}` });
  return out;
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast("Copied. Paste it into a chat with Claude."); }
  catch { toast("Couldn't copy. Select the text and copy it yourself.", { icon: "circle-alert" }); }
}
