// Workspace: where an attempt happens. Records a timeline (speech, code snapshots, runs,
// parts, hints, answers) on one clock, and computes the attempt's signals at the end.
import { html, raw, $, $$, render as paint, mmss, escapeHtml } from "../ui/dom.js";
import { icon, badge, emptyState } from "../ui/components.js";
import { toast } from "../ui/toast.js";
import { getProblem, getKey } from "../data/problems.js";
import { createAttempt, getAttempt, getEvents, updateAttempt, eventWriter } from "../data/attempts.js";
import { markdown, typeset } from "../lib/markdown.js";
import { createTranscriber, speechSupported } from "../lib/speech.js";
import { createPython } from "../lib/python.js";
import { createEditor } from "../lib/editor.js";
import { checkAnswer } from "../lib/answers.js";
import { targetMinutes } from "../lib/habits.js";
import { nowIso } from "../data/store.js";

const MOCK_MINUTES = { practical: 45, algorithms: 30, probability: 10 };
const SNAPSHOT_MS = 5000, FLUSH_MS = 10000, WORDS_PER_SECOND = 2.5;

export async function render(params, query) {
  const problem = await getProblem(params.id);
  if (!problem) return notFound(params.id);
  problem.id = params.id;
  const key = await getKey(params.id);
  let resume = null;
  if (query.resume) {
    const a = await getAttempt(query.resume);
    if (a && a.status === "in_progress") resume = { attempt: a, events: await getEvents(a.id) };
  }
  const mode = resume ? resume.attempt.mode : query.mode === "mock" ? "mock" : "practice";
  const isCode = problem.section !== "probability";
  const isTeaser = problem.kind === "brainteaser";

  return {
    title: problem.title,
    layout: "full",
    content: html`<div class="ws">
      <header class="ws__bar">
        <a class="btn btn--ghost btn--sm" href="#/problems/${problem.id}" id="backLink">${icon("arrow-left")}Back</a>
        <span class="ws__title">${problem.title}</span>
        ${mode === "mock" ? badge("Mock", "cost") : badge("Practice")}
        <span class="ws__spacer"></span>
        <span class="listening" data-state="off" id="listen">Mic off</span>
        <span class="timer" id="timer">${mode === "mock" ? mmss(MOCK_MINUTES[problem.section] * 60) : "0:00"}</span>
        <button class="btn" id="endBtn" hidden>End attempt</button>
      </header>
      <div class="ws__body" id="wsBody">
        <div class="ws__start">
          <div class="panel panel__body ws__start-card">
            <h1 class="t-page-title">${resume ? "Resume attempt" : mode === "mock" ? "Start mock" : "Start practice"}</h1>
            <ul class="ws__start-list">
              ${mode === "mock"
                ? html`<li>${MOCK_MINUTES[problem.section]} minutes on the clock. The attempt ends when it runs out.</li><li>No notes or hints. Hidden tests run when you end.</li>`
                : html`<li>No time limit. The clock still runs, so pace is measured.</li><li>Hints are available if you get stuck, and Claude will see when you used them.</li>`}
              <li>Your microphone is transcribed the whole time. The transcript stays hidden until you finish, and no audio is kept.</li>
              <li>Talk through your thinking the way you would with an interviewer.</li>
            </ul>
            ${speechSupported ? "" : html`<div class="alert alert--below">${icon("triangle-alert")}<span>This browser can't transcribe speech, so Claude will only see your code. Use Chrome for full reviews.</span></div>`}
            <div class="form-actions" style="border-top:0;padding-top:0">
              <a class="btn btn--ghost" href="#/problems/${problem.id}">Cancel</a>
              <button class="btn btn--primary" id="startBtn">${icon(resume ? "play" : "mic")}${resume ? "Resume" : "Start"}</button>
            </div>
          </div>
        </div>
      </div>
    </div>`,
    mount(root) {
      const session = startSession(root, { problem, key, mode, isCode, isTeaser, resume });
      return () => session.dispose();
    },
  };
}

function notFound(id) {
  return {
    title: "Problem not found",
    content: html`<div class="page"><div class="panel">${emptyState({ iconName: "file-text", title: "This problem isn't in your log", body: "It may have been deleted.", action: html`<a class="btn" href="#/problems">Back to problems</a>` })}</div></div>`,
  };
}

function startSession(root, { problem, key, mode, isCode, isTeaser, resume }) {
  const state = {
    attemptId: resume?.attempt.id || null, started: false, ended: false, ending: false,
    part: 0, partStarts: [0], hintsShown: {}, hintsOpened: 0, phrases: [], gaps: [],
    lastCode: null, lastScratch: null, answer: "", offset: 0, t0: 0, runs: 0,
  };
  const mockSeconds = MOCK_MINUTES[problem.section] * 60;
  let writer = null, transcriber = null, python = null, editor = null;
  const timers = [];

  if (resume) {
    for (const e of resume.events) {
      if (e.type === "part") { state.part = e.part; state.partStarts[e.part] = e.t; }
      if (e.type === "code") state.lastCode = e.text;
      if (e.type === "scratch") state.lastScratch = e.text;
      if (e.type === "answer") state.answer = e.text;
      if (e.type === "speech") state.phrases.push(e);
      if (e.type === "hint") { state.hintsOpened++; (state.hintsShown[e.part] = state.hintsShown[e.part] || []).push(e.level); }
      if (e.type === "gap") state.gaps.push(e);
    }
    state.offset = resume.events.length ? resume.events[resume.events.length - 1].t : 0;
  }

  const clock = () => +(state.offset + (performance.now() - state.t0) / 1000).toFixed(1);
  const push = (e) => writer && writer.push({ t: clock(), ...e });

  /* ---------- Start ---------- */
  $("#startBtn", root).onclick = async () => {
    const b = $("#startBtn", root); b.setAttribute("aria-busy", "true");
    try {
      if (!state.attemptId) state.attemptId = await createAttempt(problem, mode);
      writer = eventWriter(state.attemptId, { startChunk: resume?.attempt.eventChunks || 0 });
    } catch {
      b.removeAttribute("aria-busy");
      toast("Couldn't start the attempt. Check your connection.", { icon: "circle-alert" });
      return;
    }
    state.t0 = performance.now(); state.started = true;
    if (!resume) push({ type: "part", part: 0 });
    drawWork();
    $("#endBtn", root).hidden = false;
    $("#backLink", root).hidden = true;
    transcriber = createTranscriber({
      clock,
      onPhrase: ({ text, t, unconfirmed }) => { const e = { type: "speech", text, ...(unconfirmed ? { unconfirmed: true } : {}) }; writer.push({ ...e, t }); state.phrases.push({ ...e, t }); },
      onGap: ({ start, end }) => { push({ type: "gap", start, end }); state.gaps.push({ start, end }); },
      onState: (st, detail) => {
        const el = $("#listen", root); if (!el) return;
        const words = { on: ["on", "Listening"], off: ["off", "Mic off"], reconnecting: ["off", "Reconnecting"], blocked: ["off", "Mic blocked"] }[st];
        el.dataset.state = words[0]; el.textContent = words[1];
        if (st === "blocked" && detail !== "unsupported") toast("The microphone is blocked. Allow it from the address bar, then reload to resume.", { icon: "circle-alert" });
      },
    });
    transcriber.start();
    timers.push(setInterval(tick, 500));
    timers.push(setInterval(snapshot, SNAPSHOT_MS));
    timers.push(setInterval(() => writer.flush(), FLUSH_MS));
    window.addEventListener("beforeunload", beforeUnload);
  };

  function beforeUnload(e) { if (state.started && !state.ended) { writer?.flush(); e.preventDefault(); e.returnValue = ""; } }

  /* ---------- Timer ---------- */
  function tick() {
    const t = clock(), el = $("#timer", root);
    if (!el) return;
    if (mode === "mock") {
      const left = mockSeconds - t;
      el.textContent = mmss(Math.max(0, left));
      el.dataset.state = left < 300 ? "low" : "";
      if (left <= 0 && !state.ending) { toast("Time's up. Ending the attempt.", { icon: "timer" }); endAttempt(); }
    } else el.textContent = mmss(t);
  }

  /* ---------- Snapshots ---------- */
  function snapshot() {
    if (editor) { const v = editor.getValue(); if (v !== state.lastCode) { state.lastCode = v; push({ type: "code", text: v }); } }
    const sc = $("#scratch", root);
    if (sc && sc.value !== state.lastScratch) { state.lastScratch = sc.value; push({ type: "scratch", text: sc.value }); }
  }

  /* ---------- Layout ---------- */
  function drawWork() {
    paint($("#wsBody", root), html`
      <section class="ws__prompt" id="promptPane" aria-label="Problem"></section>
      <section class="ws__work" aria-label="Your work">${isCode ? html`
        <div class="ws__editor" id="editor"></div>
        <div class="ws__runbar"><button class="btn btn--primary" id="runBtn">${icon("play")}Run examples</button><span class="kbd">Ctrl</span><span class="kbd">Enter</span><span class="ws__spacer"></span><span class="t-meta" id="pyStatus">Loading Python</span></div>
        <div class="ws__console console" id="console" aria-live="polite">Print statements and example results show here.</div>`
      : html`
        <textarea class="ws__scratch" id="scratch" spellcheck="false" aria-label="Scratch pad" placeholder="Work it out here. Nothing is graded on neatness; Claude reads it with your transcript.">${state.lastScratch || ""}</textarea>
        <div class="ws__answer">${isTeaser
          ? html`<label class="field" style="flex:1"><span class="field__label">Your final answer${mode === "mock" ? "" : html` <span class="t-meta">(optional)</span>`}</span><textarea class="textarea" id="answer" rows="2" placeholder="Two weighings: split into three groups of three, then…">${state.answer}</textarea></label>`
          : html`<label class="field"><span class="field__label">Answer</span><input class="input mono" id="answer" value="${state.answer}" placeholder="8/35"></label><span class="field__help ws__answer-help">${mode === "mock" ? "Required in a mock. A fraction, decimal, or expression." : "Optional. Type it for an instant check, or just say it out loud and Claude checks it in the review."}</span>`}
          <button class="btn" id="saveAnswer" style="align-self:end">Save answer</button></div>`}
      </section>`);
    drawPrompt();
    if (isCode) setupCode();
    else {
      $("#saveAnswer", root).onclick = () => {
        const v = $("#answer", root).value.trim();
        if (!v) { toast("Write an answer first", { icon: "circle-alert" }); return; }
        state.answer = v; push({ type: "answer", text: v }); toast("Answer saved");
      };
      $("#scratch", root).focus();
    }
  }

  function drawPrompt() {
    const parts = problem.parts || [];
    const multi = parts.length > 1;
    const part = parts[state.part] || parts[0];
    const hints = key.hints?.[state.part] || [];
    const shown = state.hintsShown[state.part] || [];
    paint($("#promptPane", root), html`
      ${multi ? html`<div class="parts">${parts.map((p, i) => html`${i ? html`<span class="parts__sep"></span>` : ""}<button class="part" data-state="${i < state.part ? "done" : i === state.part ? "current" : "locked"}" ${i > state.part ? html`title="Finish part ${i} to unlock"` : ""}>${i < state.part ? icon("check") : i > state.part ? icon("lock") : ""}Part ${i + 1}</button>`)}</div>` : ""}
      ${multi && part.title ? html`<h2 class="t-section">${part.title}</h2>` : ""}
      <div class="prose" id="promptText">${raw(markdown(part.prompt))}</div>
      ${part.examples?.length ? html`<div class="examples">${part.examples.map((ex) => html`<pre class="code-block">${ex.call}\n# returns ${ex.expected}</pre>`)}</div>` : ""}
      ${part.setup ? html`<details class="disclosure ws__setup"><summary>${icon("chevron-right")}Sample inputs used by the examples</summary><pre class="code-block">${part.setup}</pre></details>` : ""}
      ${mode === "practice" && hints.length ? html`<div class="ws__hints">${shown.map((lvl) => html`<div class="alert alert--info">${icon("info")}<span><b>Hint ${lvl + 1}.</b> ${hints[lvl]}</span></div>`)}
        ${shown.length < hints.length ? html`<button class="btn btn--ghost btn--sm" id="hintBtn">Show hint ${shown.length + 1} of ${hints.length}</button>` : ""}</div>` : ""}
      ${multi && state.part < parts.length - 1 ? html`<div class="ws__next"><button class="btn" id="nextPart">Finish part ${state.part + 1} and unlock part ${state.part + 2}</button><span class="t-meta">Your code carries over. Earlier parts stay visible in the part list.</span></div>` : ""}`);
    typeset($("#promptText", root));
    $("#hintBtn", root) && ($("#hintBtn", root).onclick = () => {
      const lvl = (state.hintsShown[state.part] || []).length;
      (state.hintsShown[state.part] = state.hintsShown[state.part] || []).push(lvl);
      state.hintsOpened++; push({ type: "hint", part: state.part, level: lvl }); drawPrompt();
    });
    $("#nextPart", root) && ($("#nextPart", root).onclick = () => {
      snapshot();
      state.part++; state.partStarts[state.part] = clock(); push({ type: "part", part: state.part }); writer.flush(); drawPrompt();
      $("#promptPane", root).scrollTop = 0;
    });
  }

  /* ---------- Code ---------- */
  async function setupCode() {
    python = createPython({ onStatus: (s, err) => {
      const el = $("#pyStatus", root); if (!el) return;
      el.textContent = s === "ready" ? "Python ready" : s === "loading" ? "Loading Python" : "Python couldn't load. Check your connection and reload.";
      if (s === "failed") console.warn(err);
    } });
    editor = await createEditor($("#editor", root), { value: state.lastCode ?? problem.starter ?? "" });
    if (state.lastCode == null) { state.lastCode = editor.getValue(); push({ type: "code", text: state.lastCode }); }
    editor.onRun(run);
    $("#runBtn", root).onclick = run;
    editor.focus();
  }

  const setupUpTo = (n) => (problem.parts || []).slice(0, n + 1).map((p) => p.setup || "").filter(Boolean).join("\n");

  async function run() {
    if (!python || state.ending) return;
    const btn = $("#runBtn", root); btn.setAttribute("aria-busy", "true");
    snapshot();
    const code = editor.getValue();
    const tests = (problem.parts || []).slice(0, state.part + 1).flatMap((p) => p.examples || []);
    const res = await python.run({ code, setup: setupUpTo(state.part), tests, unordered: problem.compare === "unordered" });
    btn.removeAttribute("aria-busy");
    state.runs++;
    const passed = (res.results || []).filter((r) => r.passed).length, total = (res.results || []).length;
    push({ type: "run", passed, total, output: summarize(res).slice(0, 4000) });
    paint($("#console", root), raw(consoleHtml(res)));
  }

  /* ---------- End ---------- */
  let confirmTimer = null;
  $("#endBtn", root).onclick = () => {
    const b = $("#endBtn", root);
    if (!b.dataset.confirm) { b.dataset.confirm = "1"; b.textContent = "End now?"; b.classList.add("btn--primary"); confirmTimer = setTimeout(() => { delete b.dataset.confirm; b.textContent = "End attempt"; b.classList.remove("btn--primary"); }, 3000); return; }
    clearTimeout(confirmTimer);
    if (mode === "mock" && !isCode && !isTeaser && !$("#answer", root)?.value.trim()) {
      delete b.dataset.confirm; b.textContent = "End attempt"; b.classList.remove("btn--primary");
      toast("In a mock, commit to an answer: type it in the answer box, then end.", { icon: "circle-alert" });
      $("#answer", root)?.focus();
      return;
    }
    endAttempt();
  };

  async function endAttempt() {
    if (state.ending) return;
    state.ending = true;
    const b = $("#endBtn", root); b.setAttribute("aria-busy", "true");
    timers.forEach(clearInterval);
    snapshot();
    if (!isCode) { const a = $("#answer", root)?.value.trim(); if (a && a !== state.answer) { state.answer = a; push({ type: "answer", text: a }); } }
    await transcriber?.stop();
    const seconds = clock();
    push({ type: "end" });

    let testsPassed = null, testsTotal = null, hiddenResults = null;
    if (isCode && python) {
      testsPassed = 0; testsTotal = 0; hiddenResults = [];
      for (let i = 0; i <= state.part; i++) {
        const tests = key.hiddenTests?.[i]?.length ? key.hiddenTests[i] : (problem.parts[i]?.examples || []);
        if (!tests.length) continue;
        const res = await python.run({ code: editor.getValue(), setup: setupUpTo(i), tests, unordered: problem.compare === "unordered" });
        if (res.unavailable) { testsPassed = null; testsTotal = null; hiddenResults = null; break; }
        const rs = res.results || tests.map((t) => ({ ...t, passed: false, error: res.error }));
        testsTotal += tests.length; testsPassed += rs.filter((r) => r.passed).length;
        hiddenResults.push({ part: i, hidden: !!key.hiddenTests?.[i]?.length, results: rs.map((r) => ({ call: r.call, expected: r.expected, got: r.got, error: r.error || null, passed: r.passed })) });
      }
      if (hiddenResults) push({ type: "hidden-tests", passed: testsPassed, total: testsTotal, results: hiddenResults });
    }

    const partsReached = state.part + 1;
    const target = targetMinutes(problem, partsReached) * 60;
    const signals = {
      partsReached, testsPassed, testsTotal,
      answerCorrect: !isCode && !isTeaser ? checkAnswer(state.answer, key.answer) : null,
      answer: !isCode ? state.answer : null,
      solved: null, seconds, targetSeconds: target, onPace: seconds <= target,
      partSeconds: state.partStarts.map((s, i) => +((state.partStarts[i + 1] ?? seconds) - s).toFixed(1)),
      hintsOpened: state.hintsOpened, runs: state.runs, ...speechStats(state.phrases, seconds),
    };
    try {
      await writer.flush();
      await updateAttempt(state.attemptId, { status: "finished", endedAt: nowIso(), lastActiveAt: nowIso(), partReached: state.part, signals });
    } catch {
      b.removeAttribute("aria-busy"); state.ending = false;
      toast("Couldn't save the attempt. Check your connection, then end it again.", { icon: "circle-alert" });
      return;
    }
    state.ended = true;
    window.removeEventListener("beforeunload", beforeUnload);
    python?.dispose();
    location.hash = `/attempts/${state.attemptId}`;
  }

  return {
    dispose() {
      timers.forEach(clearInterval);
      window.removeEventListener("beforeunload", beforeUnload);
      if (state.started && !state.ended) { snapshot(); writer?.flush(); transcriber?.stop(); }
      python?.dispose(); editor?.dispose();
    },
  };
}

/** Talk time and silences from phrase start times (phrase length estimated from word count). */
export function speechStats(phrases, seconds) {
  const sorted = phrases.slice().sort((a, b) => a.t - b.t);
  let talk = 0, longest = 0, cursor = 0;
  for (const p of sorted) {
    const dur = p.text.split(/\s+/).length / WORDS_PER_SECOND;
    longest = Math.max(longest, p.t - cursor);
    talk += dur; cursor = Math.max(cursor, p.t + dur);
  }
  longest = Math.max(longest, seconds - cursor);
  return { talkShare: seconds ? Math.min(1, +(talk / seconds).toFixed(2)) : 0, longestSilence: +Math.max(0, longest).toFixed(1) };
}

function summarize(res) {
  if (res.error) return res.error;
  return (res.stdout || "") + (res.results || []).map((r) => `${r.passed ? "PASS" : "FAIL"} ${r.call}${r.passed ? "" : ` expected ${r.expected} got ${r.error || r.got}`}`).join("\n");
}

function consoleHtml(res) {
  const out = [];
  if (res.stdout) out.push(escapeHtml(res.stdout.trimEnd()));
  if (res.error) out.push(`<span class="console__fail">${escapeHtml(res.error)}</span>`);
  for (const r of res.results || []) {
    out.push(r.passed ? `<span class="console__pass">Passed  ${escapeHtml(r.call)}</span>`
      : `<span class="console__fail">Failed  ${escapeHtml(r.call)}</span>\n  expected ${escapeHtml(r.expected)}\n  got      ${escapeHtml(r.error || r.got)}`);
  }
  if (!out.length) out.push("Ran with no output. Add print statements to see values.");
  return out.join("\n");
}
