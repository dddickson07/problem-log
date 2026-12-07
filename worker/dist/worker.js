// src/firestore.js
var SCOPE = "https://www.googleapis.com/auth/datastore";
var cachedToken = null;
function b64url(bytes) {
  let s = typeof bytes === "string" ? btoa(bytes) : btoa(String.fromCharCode(...new Uint8Array(bytes)));
  return s.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function accessToken(sa) {
  if (cachedToken && cachedToken.exp > Date.now() + 6e4) return cachedToken.token;
  const now = Math.floor(Date.now() / 1e3);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(JSON.stringify({ iss: sa.client_email, scope: SCOPE, aud: sa.token_uri || "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 }));
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(`${header}.${claims}`));
  const res = await fetch(sa.token_uri || "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: `grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Ajwt-bearer&assertion=${header}.${claims}.${b64url(sig)}`
  });
  const j = await res.json();
  if (!j.access_token) throw new Error("Couldn't get a Google access token: " + JSON.stringify(j));
  cachedToken = { token: j.access_token, exp: Date.now() + j.expires_in * 1e3 };
  return j.access_token;
}
function toValue(v) {
  if (v === null || v === void 0) return { nullValue: null };
  if (typeof v === "boolean") return { booleanValue: v };
  if (typeof v === "number") return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === "string") return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).filter(([, x]) => x !== void 0).map(([k, x]) => [k, toValue(x)])) } };
}
function fromValue(v) {
  if ("nullValue" in v) return null;
  if ("booleanValue" in v) return v.booleanValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("stringValue" in v) return v.stringValue;
  if ("timestampValue" in v) return v.timestampValue;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(fromValue);
  if ("mapValue" in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, fromValue(x)]));
  return null;
}
var fromDoc = (d) => ({ id: d.name.split("/").pop(), ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, fromValue(v)])) });
function firestore(sa) {
  const base = `https://firestore.googleapis.com/v1/projects/${sa.project_id}/databases/(default)/documents`;
  const call = async (method, url, body) => {
    const res = await fetch(url, { method, headers: { authorization: `Bearer ${await accessToken(sa)}`, "content-type": "application/json" }, body: body ? JSON.stringify(body) : void 0 });
    if (res.status === 404) return null;
    const j = await res.json();
    if (!res.ok) throw new Error(`Firestore ${method} failed: ${j.error?.message || res.status}`);
    return j;
  };
  return {
    async get(path, id) {
      const d = await call("GET", `${base}/${path}/${encodeURIComponent(id)}`);
      return d ? fromDoc(d) : null;
    },
    async list(path) {
      const out = [];
      let token = "";
      do {
        const j = await call("GET", `${base}/${path}?pageSize=300${token ? `&pageToken=${token}` : ""}`);
        (j?.documents || []).forEach((d) => out.push(fromDoc(d)));
        token = j?.nextPageToken || "";
      } while (token);
      return out;
    },
    async set(path, id, data) {
      await call("PATCH", `${base}/${path}/${encodeURIComponent(id)}`, { fields: toValue(data).mapValue.fields });
    },
    async update(path, id, patch) {
      const mask = Object.keys(patch).map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join("&");
      await call("PATCH", `${base}/${path}/${encodeURIComponent(id)}?${mask}`, { fields: toValue(patch).mapValue.fields });
    }
  };
}

// ../js/lib/answers.js
function evaluate(expr) {
  const src = String(expr).replace(/\s+/g, "").replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-").replace(/\*\*/g, "^");
  let i = 0;
  const peek = () => src[i];
  const num = () => {
    const m = src.slice(i).match(/^(\d+\.?\d*|\.\d+)(%?)/);
    if (!m) throw new Error("number expected");
    i += m[0].length;
    return parseFloat(m[1]) / (m[2] ? 100 : 1);
  };
  const atom = () => {
    if (peek() === "(") {
      i++;
      const v2 = sum();
      if (src[i++] !== ")") throw new Error(") expected");
      return v2;
    }
    if (peek() === "-") {
      i++;
      return -atom();
    }
    return num();
  };
  const power = () => {
    let v2 = atom();
    if (peek() === "^") {
      i++;
      v2 = Math.pow(v2, power());
    }
    return v2;
  };
  const product = () => {
    let v2 = power();
    while (peek() === "*" || peek() === "/") {
      const op = src[i++];
      const r = power();
      v2 = op === "*" ? v2 * r : v2 / r;
    }
    return v2;
  };
  const sum = () => {
    let v2 = product();
    while (peek() === "+" || peek() === "-") {
      const op = src[i++];
      const r = product();
      v2 = op === "+" ? v2 + r : v2 - r;
    }
    return v2;
  };
  const v = sum();
  if (i !== src.length || !Number.isFinite(v)) throw new Error("unexpected input");
  return v;
}
function checkAnswer(given, key) {
  if (!key?.value) return null;
  let g;
  try {
    g = evaluate(given);
  } catch {
    return null;
  }
  for (const form of [key.value, ...key.accepted || []]) {
    try {
      if (Math.abs(evaluate(form) - g) <= 1e-4) return true;
    } catch {
    }
  }
  return false;
}

// ../js/lib/habits.js
var HABITS = [
  { id: "restate", skill: "understanding", kinds: "PABT", label: "Restated the problem before starting" },
  { id: "ask-open", skill: "understanding", kinds: "PA", label: "Asked about what the spec left open" },
  { id: "state-assumptions", skill: "understanding", kinds: "B", label: "Stated the assumptions that change the answer" },
  { id: "state-constraints", skill: "understanding", kinds: "T", label: "Stated the rules exactly" },
  { id: "spec-faithful", skill: "understanding", kinds: "PABT", label: "Didn't act against the spec" },
  { id: "plan-first", skill: "approach", kinds: "PAB", label: "Stated a plan before coding" },
  { id: "brute-first", skill: "approach", kinds: "A", label: "Named a brute force first" },
  { id: "complexity", skill: "approach", kinds: "A", label: "Stated time and space complexity correctly" },
  { id: "built-to-extend", skill: "approach", kinds: "P", label: "Built so the next part fit" },
  { id: "named-method", skill: "approach", kinds: "B", label: "Named the method and why it fits" },
  { id: "small-version", skill: "approach", kinds: "T", label: "Tried a smaller version first" },
  { id: "named-idea", skill: "approach", kinds: "T", label: "Named the key idea" },
  { id: "from-memory", skill: "execution", kinds: "PA", label: "Wrote standard APIs from memory" },
  { id: "clean-names", skill: "execution", kinds: "PA", label: "Kept names consistent" },
  { id: "clean-setup", skill: "execution", kinds: "B", label: "Set up the math correctly the first time" },
  { id: "full-walkthrough", skill: "execution", kinds: "T", label: "Walked the solution through every case" },
  { id: "inputs-first", skill: "testing", kinds: "PA", label: "Picked test inputs before coding" },
  { id: "run-each-part", skill: "testing", kinds: "P", label: "Ran the examples after each part" },
  { id: "edge-case", skill: "testing", kinds: "PA", label: "Tested an edge case" },
  { id: "debugs-methodically", skill: "testing", kinds: "PA", label: "Debugged by checking, not guessing" },
  { id: "dry-run", skill: "testing", kinds: "A", label: "Traced the code by hand" },
  { id: "small-case", skill: "testing", kinds: "B", label: "Checked a small or extreme case" },
  { id: "plausible", skill: "testing", kinds: "B", label: "Checked the answer is plausible" },
  { id: "checked-constraints", skill: "testing", kinds: "T", label: "Checked the solution against every rule" },
  { id: "optimal-why", skill: "testing", kinds: "T", label: "Said why it can't be done better" },
  { id: "no-long-silence", skill: "communication", kinds: "PABT", label: "No silence over a minute" },
  { id: "explains-why", skill: "communication", kinds: "PABT", label: "Explained reasons, not keystrokes" },
  { id: "wraps-up", skill: "communication", kinds: "PABT", label: "Summarized at the end of each part" },
  { id: "intuition", skill: "communication", kinds: "B", label: "Explained the intuition behind the answer" },
  { id: "on-pace", skill: "pace", kinds: "PABT", label: "Finished within the target time", computed: true }
];
var HABIT_BY_ID = Object.fromEntries(HABITS.map((h) => [h.id, h]));
var ERROR_TAGS = {
  "off-by-one": "PA",
  "missed-edge-case": "PA",
  "float-for-money": "PA",
  "wrong-data-structure": "PA",
  "brute-force-only": "PA",
  "wrong-sample-space": "B",
  "double-counting": "B",
  "assumed-independence": "B",
  "arithmetic-slip": "B",
  "missed-case": "T",
  "broke-a-rule": "T"
};
function kindOf(problem) {
  if (problem.section === "practical") return "P";
  if (problem.section === "algorithms") return "A";
  return problem.kind === "brainteaser" ? "T" : "B";
}
function habitsFor(problem) {
  const k = kindOf(problem);
  return HABITS.filter((h) => h.kinds.includes(k) && !h.computed);
}
function targetMinutes(problem, partsReached = 1) {
  const d = problem.difficulty || "medium";
  if (problem.section === "practical") return 15 * Math.max(1, partsReached);
  if (problem.section === "algorithms") return { easy: 10, medium: 25, hard: 40 }[d] || 25;
  if (problem.kind === "brainteaser") return { easy: 3, medium: 8, hard: 15 }[d] || 8;
  return { easy: 3, medium: 10, hard: 15 }[d] || 10;
}
var WINDOW = 8;
var HABIT_MIN = 6;
var CLOSE_MIN = 4;
var NEW_BELOW = 3;
function statusOf(window) {
  const did = window.filter((r) => r.result === "did").length;
  if (window.length < NEW_BELOW) return { status: "new", did, total: window.length };
  const status = did >= HABIT_MIN ? "habit" : did >= CLOSE_MIN ? "close" : "notyet";
  return { status, did, total: window.length };
}
function computeProfile(attempts, { mockOnly = false, now = /* @__PURE__ */ new Date() } = {}) {
  const reviewed = attempts.filter((a) => a.review && a.status !== "abandoned" && (!mockOnly || a.mode === "mock")).sort((a, b) => String(a.endedAt).localeCompare(String(b.endedAt)));
  const habits = {};
  for (const h of HABITS) {
    const history = [];
    for (const a of reviewed) {
      let result = null;
      if (h.computed) {
        if (a.signals && typeof a.signals.onPace === "boolean") result = a.signals.onPace ? "did" : "missed";
      } else result = a.review.habits?.[h.id]?.result || null;
      if (result === "did" || result === "missed") history.push({ attemptId: a.id, result, mode: a.mode, at: a.endedAt, title: a.problemTitle || "" });
    }
    if (!history.length) continue;
    let wasEstablished = false;
    for (let end = WINDOW * 3; end <= history.length && !wasEstablished; end++) {
      const blocks = [0, 1, 2].map((k) => history.slice(end - WINDOW * (3 - k), end - WINDOW * (2 - k)));
      wasEstablished = blocks.every((b) => b.filter((r) => r.result === "did").length >= HABIT_MIN);
    }
    const window = history.slice(-WINDOW);
    let { status, did, total } = statusOf(window);
    let group = "active";
    if (wasEstablished) {
      if (did >= HABIT_MIN) group = "established";
      else status = "slipped";
    }
    const rolling = history.map((_, i) => {
      const w = history.slice(Math.max(0, i + 1 - WINDOW), i + 1);
      return w.filter((r) => r.result === "did").length / w.length;
    });
    const last = history[history.length - 1];
    const daysSince = last.at ? Math.floor((now - new Date(last.at)) / 864e5) : null;
    habits[h.id] = {
      ...h,
      history,
      window: window.map((r) => r.result),
      status,
      did,
      total,
      group,
      rolling,
      lastAt: last.at,
      daysSince,
      misses: history.filter((r) => r.result === "missed").reverse()
    };
  }
  const errors = {};
  const day = 864e5;
  for (const a of reviewed) {
    const age = (now - new Date(a.endedAt)) / day;
    for (const e of a.review.errors || []) {
      errors[e.tag] = errors[e.tag] || { tag: e.tag, now: 0, before: 0 };
      if (age <= 30) errors[e.tag].now++;
      else if (age <= 60) errors[e.tag].before++;
    }
  }
  const errorList = Object.values(errors).filter((e) => e.now || e.before).sort((a, b) => b.now - a.now);
  const rank = { notyet: 0, slipped: 0, close: 1, habit: 2, new: 3 };
  const focus = Object.values(habits).filter((h) => h.group === "active" && h.status !== "new" && h.status !== "habit").sort((a, b) => rank[a.status] - rank[b.status] || a.did / a.total - b.did / b.total).slice(0, 2);
  return { habits, errors: errorList, focus, topError: errorList[0] || null, reviewedCount: reviewed.length };
}

// src/tools.js
var mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
var toSeconds = (ts) => {
  const m = String(ts).match(/^(\d+):(\d{2})$/);
  return m ? +m[1] * 60 + +m[2] : null;
};
var RUBRIC_VERSION = 5;
async function attemptsSorted(db) {
  const all = await db.list("attempts");
  return all.sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));
}
async function loadEvents(db, id) {
  const chunks = await db.list(`attempts/${id}/events`);
  return chunks.sort((a, b) => a.id.localeCompare(b.id)).flatMap((c) => c.events || []);
}
function findAttempt(list, ref) {
  if (!ref || ref === "latest") return list.find((a) => a.status === "finished");
  return list.find((a) => a.id === ref) || list.find((a) => a.problemTitle?.toLowerCase().includes(String(ref).toLowerCase()) && a.status === "finished");
}
function summary(a) {
  return {
    id: a.id,
    problem: a.problemTitle,
    problemId: a.problemId,
    section: a.section,
    kind: a.kind,
    mode: a.mode,
    status: a.status,
    started: a.startedAt,
    ended: a.endedAt,
    reviewed: !!a.review,
    signals: a.signals || null
  };
}
function condense(events) {
  const snaps = events.filter((e) => e.type === "code" || e.type === "scratch");
  const keepEvery = Math.max(1, Math.ceil(snaps.length / 80));
  const keep = new Set(snaps.filter((_, i) => i % keepEvery === 0 || i === snaps.length - 1));
  return events.filter((e) => e.type !== "code" && e.type !== "scratch" || keep.has(e)).map((e) => {
    const t = mmss(e.t);
    if (e.type === "speech") return { t, speech: e.text, ...e.unconfirmed ? { unconfirmed: true } : {} };
    if (e.type === "code") return { t, code: e.text };
    if (e.type === "scratch") return { t, scratch: e.text };
    if (e.type === "run") return { t, run: `${e.passed} of ${e.total} examples passed`, output: e.output };
    if (e.type === "part") return { t, part: `Part ${e.part + 1} started` };
    if (e.type === "hint") return { t, hint: `Opened hint ${e.level + 1} for part ${e.part + 1}` };
    if (e.type === "answer") return { t, answer: e.text };
    if (e.type === "gap") return { t, transcriptGap: `Speech recognition stopped from ${mmss(e.start)} to ${mmss(e.end)}` };
    if (e.type === "hidden-tests") return { t, hiddenTests: `${e.passed} of ${e.total} passed`, results: e.results };
    if (e.type === "end") return { t, end: "Attempt ended" };
    return { t, ...e };
  });
}
var TOOLS = [
  {
    name: "list_attempts",
    description: "List recent practice attempts, newest first, with their results and whether Claude has reviewed them.",
    inputSchema: { type: "object", properties: { limit: { type: "number", description: "Default 10" }, unreviewed_only: { type: "boolean" } } },
    async run({ limit = 10, unreviewed_only = false }, { db }) {
      let list = await attemptsSorted(db);
      if (unreviewed_only) list = list.filter((a) => a.status === "finished" && !a.review);
      return list.slice(0, limit).map(summary);
    }
  },
  {
    name: "get_attempt",
    description: "Get one attempt for review: the problem, the reference answer or solution, the measured signals, the habits to check for this kind of problem, and the full timeline (transcript phrases, code or scratch-pad snapshots, runs, hints, answers) with m:ss timestamps. Pass an attempt id, part of a problem title, or 'latest'.",
    inputSchema: { type: "object", properties: { attempt: { type: "string", description: "Attempt id, problem title, or 'latest'" } }, required: ["attempt"] },
    async run({ attempt }, { db }) {
      const list = await attemptsSorted(db);
      const a = findAttempt(list, attempt);
      if (!a) return { error: `No finished attempt matches "${attempt}". Use list_attempts to see ids.` };
      const [problem, key, events] = await Promise.all([db.get("problems", a.problemId), db.get("problemKeys", a.problemId), loadEvents(db, a.id)]);
      const p = problem || { section: a.section, kind: a.kind, title: a.problemTitle, parts: [] };
      return {
        attempt: summary(a),
        problem: { title: p.title, section: p.section, kind: p.kind || null, difficulty: p.difficulty || null, parts: (p.parts || []).map((x, i) => ({ part: i + 1, title: x.title, prompt: x.prompt, examples: x.examples })) },
        reference: { answer: key?.answer || null, solution: key?.solution || null },
        ...p.section === "probability" && p.kind !== "brainteaser" ? { answerCheck: a.signals?.answerCorrect != null && !("statedAnswer" in a.signals) ? { checkedByApp: true, typedAnswer: a.signals.answer, correct: a.signals.answerCorrect } : { checkedByApp: false, typedAnswer: a.signals?.answer || null, todo: key?.answer ? "Find his final answer (typed, or the last one he said out loud) and set answer_correct and stated_answer in save_review." : "No reference answer is stored. Work it out carefully, save it with set_answer_key, then find his final answer and set answer_correct and stated_answer in save_review. Don't show him the answer unless he asks." } } : {},
        targetMinutes: targetMinutes(p, a.signals?.partsReached || 1),
        habitsToCheck: habitsFor(p).map((h) => ({ id: h.id, skill: h.skill, label: h.label })),
        errorTagsForThisKind: Object.entries(ERROR_TAGS).filter(([, k]) => k.includes(kindOf(p))).map(([t]) => t),
        existingReview: a.review || null,
        timeline: condense(events)
      };
    }
  },
  {
    name: "get_rubric",
    description: "Get the review rubric: the rules for checking habits, what counts as each habit, error tags, and the exact review format. Read it before reviewing any attempt.",
    inputSchema: { type: "object", properties: {} },
    async run(_, { rubric }) {
      return { rubricVersion: RUBRIC_VERSION, rubric: await rubric() };
    }
  },
  {
    name: "get_profile",
    description: "Get the habit profile: each habit's last 8 results and status (Habit, Close, Not yet, New, Slipped, Established), error counts, and the habits to focus on.",
    inputSchema: { type: "object", properties: { mock_only: { type: "boolean" } } },
    async run({ mock_only = false }, { db }) {
      const p = computeProfile(await db.list("attempts"), { mockOnly: mock_only });
      return {
        reviewedAttempts: p.reviewedCount,
        habits: Object.values(p.habits).map((h) => ({ id: h.id, label: h.label, skill: h.skill, status: h.group === "established" ? "established" : h.status, lastEight: h.window, did: h.did, of: h.total, lastPracticed: h.lastAt })),
        errors: p.errors,
        focus: p.focus.map((h) => h.id)
      };
    }
  },
  {
    name: "get_recent_reviews",
    description: "Get the most recent reviews in a section, to compare this attempt with earlier ones.",
    inputSchema: { type: "object", properties: { section: { type: "string", enum: ["practical", "algorithms", "probability"] }, limit: { type: "number" } } },
    async run({ section, limit = 5 }, { db }) {
      const list = (await attemptsSorted(db)).filter((a) => a.review && (!section || a.section === section)).slice(0, limit);
      return list.map((a) => ({ ...summary(a), review: { summary: a.review.summary, missed: Object.entries(a.review.habits || {}).filter(([, h]) => h.result === "missed").map(([id]) => id), errors: (a.review.errors || []).map((e) => e.tag) } }));
    }
  },
  {
    name: "save_review",
    description: "Save a review of an attempt in the rubric's format. It's checked first: every habit that applies must be present with did, missed or na; did and missed need evidence (m:ss timestamps from the attempt, or 'absent' for missed); error tags must be known. If it's rejected, fix what the message says and call again.",
    inputSchema: {
      type: "object",
      required: ["attemptId", "habits", "summary"],
      properties: {
        attemptId: { type: "string" },
        habits: { type: "object", description: "habit id -> { result: did|missed|na, evidence: [m:ss | 'absent'], note }" },
        errors: { type: "array", items: { type: "object", properties: { tag: { type: "string" }, evidence: { type: "array", items: { type: "string" } } } } },
        top_issues: { type: "array", items: { type: "object", properties: { issue: { type: "string" }, evidence: { type: "array", items: { type: "string" } }, fix: { type: "string" } } } },
        went_well: { type: "array", items: { type: "object", properties: { point: { type: "string" }, evidence: { type: "array", items: { type: "string" } } } } },
        solved: { type: ["boolean", "null"], description: "Brain teasers only: does the final strategy solve the puzzle within the rules" },
        answer_correct: { type: ["boolean", "null"], description: "Probability problems the app couldn't check (get_attempt's answerCheck.checkedByApp is false): does his final answer equal the reference answer. null only if he never gave a final answer." },
        stated_answer: { type: ["object", "null"], description: "With answer_correct: his final answer as he gave it, and when. at is an m:ss timestamp, or 'typed' if it came from the answer box.", properties: { value: { type: "string" }, at: { type: "string" } } },
        summary: { type: "string" }
      }
    },
    async run(review, { db }) {
      const a = await db.get("attempts", review.attemptId);
      if (!a) return { rejected: true, problems: [`No attempt with id ${review.attemptId}.`] };
      const problem = await db.get("problems", a.problemId) || { section: a.section, kind: a.kind };
      const duration = a.signals?.seconds || 0;
      const tags = await db.list("tags");
      const known = /* @__PURE__ */ new Set([...Object.keys(ERROR_TAGS), ...tags.filter((t) => t.status === "active").map((t) => t.id)]);
      const problems = [];
      const checkEvidence = (where, ev, allowAbsent) => {
        if (!Array.isArray(ev) || !ev.length) {
          problems.push(`${where}: needs evidence.`);
          return;
        }
        for (const x of ev) {
          if (x === "absent") {
            if (!allowAbsent) problems.push(`${where}: "absent" is only allowed for a missed habit.`);
            continue;
          }
          if (x === "end") continue;
          const t = toSeconds(x);
          if (t == null) problems.push(`${where}: "${x}" isn't an m:ss timestamp.`);
          else if (duration && t > duration + 5) problems.push(`${where}: ${x} is after the attempt ended at ${mmss(duration)}.`);
        }
      };
      for (const h of habitsFor(problem)) {
        const v = review.habits?.[h.id];
        if (!v) {
          problems.push(`Missing habit "${h.id}" (${h.label}). Mark it did, missed or na.`);
          continue;
        }
        if (!["did", "missed", "na"].includes(v.result)) problems.push(`Habit "${h.id}": result must be did, missed or na.`);
        if (v.result !== "na") checkEvidence(`Habit "${h.id}"`, v.evidence, v.result === "missed");
      }
      for (const id of Object.keys(review.habits || {})) if (!HABIT_BY_ID[id] || HABIT_BY_ID[id].computed) problems.push(`"${id}" isn't a habit you check. Remove it.`);
      for (const e of review.errors || []) {
        if (!known.has(e.tag)) problems.push(`Error tag "${e.tag}" isn't active. Use propose_tag instead.`);
        checkEvidence(`Error "${e.tag}"`, e.evidence, false);
      }
      for (const it of review.top_issues || []) checkEvidence(`Issue "${String(it.issue).slice(0, 40)}"`, it.evidence, true);
      if (problem.kind === "brainteaser" && typeof review.solved !== "boolean") problems.push(`This is a brain teaser: set "solved" to true or false.`);
      const needsAnswerCheck = problem.section === "probability" && problem.kind !== "brainteaser" && (a.signals?.answerCorrect == null || "statedAnswer" in a.signals);
      if (needsAnswerCheck) {
        const key = await db.get("problemKeys", a.problemId);
        if (!key?.answer?.value) problems.push("This problem has no stored answer. Work it out, save it with set_answer_key, then call save_review again.");
        if (!("answer_correct" in review)) problems.push(`The app couldn't check this answer: set "answer_correct" to true or false (null only if he never gave a final answer).`);
        else if (typeof review.answer_correct === "boolean") {
          const sa = review.stated_answer;
          if (!sa?.value || !sa?.at) problems.push(`Set "stated_answer" to { value, at }: his final answer and the m:ss time he said it, or "typed".`);
          else if (sa.at !== "typed") checkEvidence("stated_answer", [sa.at], false);
          if (sa?.value && key?.answer?.value) {
            const exact = checkAnswer(sa.value, key.answer);
            if (exact !== null && exact !== review.answer_correct) problems.push(`"${sa.value}" ${exact ? "matches" : "doesn't match"} the stored answer, so answer_correct should be ${exact}. If he meant something else, write stated_answer as he meant it.`);
          }
        }
      }
      if (problems.length) return { rejected: true, problems };
      const saved = {
        rubricVersion: RUBRIC_VERSION,
        habits: review.habits,
        errors: review.errors || [],
        top_issues: review.top_issues || [],
        went_well: review.went_well || [],
        solved: problem.kind === "brainteaser" ? review.solved : null,
        summary: review.summary
      };
      const now = (/* @__PURE__ */ new Date()).toISOString();
      const patch = { review: saved, reviewedAt: now, rubricVersion: RUBRIC_VERSION };
      if (problem.kind === "brainteaser") patch.signals = { ...a.signals || {}, solved: review.solved };
      if (needsAnswerCheck) patch.signals = {
        ...a.signals || {},
        answerCorrect: review.answer_correct ?? null,
        statedAnswer: review.stated_answer?.value ? { value: review.stated_answer.value, t: review.stated_answer.at === "typed" ? null : toSeconds(review.stated_answer.at) } : null
      };
      await db.update("attempts", a.id, patch);
      const all = await db.list("attempts");
      const profile = computeProfile(all);
      const changes = Object.keys(review.habits).filter((id) => profile.habits[id]).map((id) => {
        const h = profile.habits[id];
        return `${h.label}: ${h.did} of ${h.total} (${h.group === "established" ? "Established" : { habit: "Habit", close: "Close", notyet: "Not yet", new: "New", slipped: "Slipped" }[h.status]})`;
      });
      return { saved: true, reviewUrl: `https://dddickson07.github.io/problem-log/#/attempts/${a.id}`, habitStatusesNow: changes };
    }
  },
  {
    name: "list_problems",
    description: "List problems in the log, optionally filtered by section or a search word, with whether each has hidden tests.",
    inputSchema: { type: "object", properties: { section: { type: "string", enum: ["practical", "algorithms", "probability"] }, search: { type: "string" } } },
    async run({ section, search }, { db }) {
      const [problems, keys] = await Promise.all([db.list("problems"), db.list("problemKeys")]);
      const k = Object.fromEntries(keys.map((x) => [x.id, x]));
      return problems.filter((p) => (!section || p.section === section) && (!search || p.title.toLowerCase().includes(search.toLowerCase()))).map((p) => ({
        id: p.id,
        title: p.title,
        section: p.section,
        kind: p.kind || null,
        difficulty: p.difficulty || null,
        parts: p.parts?.length || 1,
        hiddenTests: Object.values(k[p.id]?.hiddenTests || {}).reduce((n, arr) => n + (arr?.length || 0), 0),
        createdBy: p.createdBy
      }));
    }
  },
  {
    name: "get_problem",
    description: "Get one problem in full, including its hidden tests, answer and hints, for editing or writing tests.",
    inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    async run({ id }, { db }) {
      const [p, key] = await Promise.all([db.get("problems", id), db.get("problemKeys", id)]);
      return p ? { problem: p, key } : { error: `No problem with id ${id}.` };
    }
  },
  {
    name: "create_problem",
    description: "Add a new problem to the log. Practical problems have several parts that unlock in order; algorithms and probability problems have one. Code examples are Python calls with expected results, e.g. call 'two_sum([2, 7, 11, 15], 9)', expected '[0, 1]'; 'setup' is Python that defines sample inputs. Include three hints per part (nudge to near-answer), hidden tests for code problems, an exact answer for probability problems, and a reference solution for brain teasers. Don't reveal the solution to David in chat.",
    inputSchema: {
      type: "object",
      required: ["title", "section", "parts"],
      properties: {
        title: { type: "string" },
        section: { type: "string", enum: ["practical", "algorithms", "probability"] },
        kind: { type: "string", enum: ["probability", "brainteaser"], description: "Probability section only" },
        difficulty: { type: "string", enum: ["easy", "medium", "hard"] },
        techniques: { type: "array", items: { type: "string" } },
        starter: { type: "string", description: "Starter Python code, e.g. the function signature" },
        compare: { type: "string", enum: ["exact", "unordered"] },
        parts: { type: "array", items: { type: "object", properties: {
          title: { type: "string" },
          prompt: { type: "string", description: "Markdown; math as $...$" },
          setup: { type: "string" },
          examples: { type: "array", items: { type: "object", properties: { call: { type: "string" }, expected: { type: "string" } } } },
          hiddenTests: { type: "array", items: { type: "object", properties: { call: { type: "string" }, expected: { type: "string" } } } },
          hints: { type: "array", items: { type: "string" } }
        } } },
        answer: { type: "string", description: "Probability problems: exact value like 8/35" },
        acceptedAnswers: { type: "array", items: { type: "string" } },
        solution: { type: "string", description: "Brain teasers: reference solution" }
      }
    },
    async run(p, { db }) {
      if (!p.parts?.length || p.parts.some((x) => !x.prompt)) return { error: "Every part needs a prompt." };
      if (p.section !== "practical" && p.parts.length > 1) return { error: "Only practical problems have more than one part." };
      const slug = p.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
      const id = `${slug}-${Math.random().toString(36).slice(2, 6)}`;
      const now = (/* @__PURE__ */ new Date()).toISOString();
      const isProb = p.section === "probability";
      await db.set("problems", id, {
        title: p.title,
        section: p.section,
        kind: isProb ? p.kind || "probability" : null,
        difficulty: p.section === "practical" ? null : p.difficulty || "medium",
        techniques: p.techniques || [],
        source: "",
        createdBy: "claude",
        createdAt: now,
        updatedAt: now,
        starter: isProb ? "" : p.starter || "",
        compare: p.compare || "exact",
        notes: "",
        methods: [],
        parts: p.parts.map((x) => ({ title: x.title || "", prompt: x.prompt, setup: x.setup || "", examples: x.examples || [] }))
      });
      await db.set("problemKeys", id, {
        hiddenTests: Object.fromEntries(p.parts.map((x, i) => [String(i), x.hiddenTests || []])),
        hints: Object.fromEntries(p.parts.map((x, i) => [String(i), x.hints || []])),
        answer: p.answer ? { value: p.answer, accepted: p.acceptedAnswers || [] } : null,
        solution: p.solution || ""
      });
      return { created: true, id, url: `https://dddickson07.github.io/problem-log/#/problems/${id}` };
    }
  },
  {
    name: "add_hidden_tests",
    description: "Add hidden tests to a code problem's part. Tests are Python calls with expected results, run when David ends an attempt. Cover edge cases from the spec. Doesn't remove existing tests unless replace is true.",
    inputSchema: { type: "object", required: ["id", "part", "tests"], properties: {
      id: { type: "string" },
      part: { type: "number", description: "1 for the first part" },
      replace: { type: "boolean" },
      tests: { type: "array", items: { type: "object", properties: { call: { type: "string" }, expected: { type: "string" } }, required: ["call", "expected"] } }
    } },
    async run({ id, part, tests, replace = false }, { db }) {
      const p = await db.get("problems", id);
      if (!p) return { error: `No problem with id ${id}.` };
      if (p.section === "probability") return { error: "Probability problems don't run tests." };
      if (part < 1 || part > (p.parts?.length || 1)) return { error: `Part must be between 1 and ${p.parts?.length || 1}.` };
      const key = await db.get("problemKeys", id) || { hiddenTests: {}, hints: {}, answer: null, solution: "" };
      const i = String(part - 1);
      const hiddenTests = { ...key.hiddenTests || {}, [i]: [...replace ? [] : key.hiddenTests?.[i] || [], ...tests] };
      await db.update("problemKeys", id, { hiddenTests });
      return { saved: true, part, totalTestsInPart: hiddenTests[i].length };
    }
  },
  {
    name: "set_answer_key",
    description: "Save the reference answer for a probability problem (an exact value like 8/35, plus other accepted forms) or the reference solution for a brain teaser. Use it when a problem has none, or to fix a wrong one. Check the answer carefully first, for example by solving it two ways. Never show it to David unless he asks.",
    inputSchema: { type: "object", required: ["id"], properties: {
      id: { type: "string" },
      answer: { type: "string", description: "Probability problems: exact value, e.g. 8/35 or 1 - (5/6)^4" },
      acceptedAnswers: { type: "array", items: { type: "string" }, description: "Other equivalent forms. Decimals within 0.0001 already count." },
      solution: { type: "string", description: "Brain teasers: the reference strategy" }
    } },
    async run({ id, answer, acceptedAnswers = [], solution }, { db }) {
      const p = await db.get("problems", id);
      if (!p) return { error: `No problem with id ${id}.` };
      if (p.section !== "probability") return { error: "Only probability problems have an answer key. Code problems use hidden tests." };
      if (p.kind === "brainteaser") {
        if (!solution?.trim()) return { error: "This is a brain teaser: pass solution, the reference strategy." };
        await db.update("problemKeys", id, { solution: solution.trim() });
        return { saved: true, kind: "brainteaser" };
      }
      if (!answer?.trim()) return { error: "Pass answer, the exact value." };
      if (checkAnswer(answer, { value: answer }) !== true) return { error: `"${answer}" can't be read as a number. Use digits, + - * / ^ and parentheses, like 1 - (5/6)^4.` };
      await db.update("problemKeys", id, { answer: { value: answer.trim(), accepted: acceptedAnswers.map((x) => x.trim()).filter(Boolean) } });
      return { saved: true, kind: "probability" };
    }
  },
  {
    name: "propose_tag",
    description: "Suggest a new error tag for a recurring mistake that no existing tag covers. David approves or dismisses it on his profile page.",
    inputSchema: { type: "object", required: ["tag", "why"], properties: { tag: { type: "string", description: "kebab-case, e.g. mutates-while-iterating" }, why: { type: "string" } } },
    async run({ tag, why }, { db }) {
      const id = tag.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      if (ERROR_TAGS[id]) return { error: `"${id}" already exists.` };
      await db.set("tags", id, { status: "proposed", why, proposedAt: (/* @__PURE__ */ new Date()).toISOString() });
      return { proposed: true, tag: id };
    }
  }
];
var PROMPTS = [
  {
    name: "review_attempt",
    description: "Review a practice attempt against the habit rubric and save it.",
    arguments: [{ name: "attempt", description: "Attempt id, problem title, or 'latest'", required: false }],
    messages: ({ attempt = "latest" }) => [{ role: "user", content: { type: "text", text: `Review my attempt "${attempt}" in Solve Log.

1. Call get_rubric and follow it exactly.
2. Call get_attempt with "${attempt}".
3. Call get_recent_reviews for the same section and get_profile.
4. Write the review in chat in the rubric's order.
5. Call save_review. If it's rejected, fix the listed problems and call it again.
6. End with the habit statuses save_review returns.

Don't give me the solution to the problem unless I ask.` } }]
  },
  {
    name: "new_problem",
    description: "Write a new practice problem and add it to Solve Log.",
    arguments: [
      { name: "section", description: "practical, algorithms, or probability", required: true },
      { name: "topic", description: "What it should practice", required: false },
      { name: "difficulty", description: "easy, medium, or hard", required: false }
    ],
    messages: ({ section, topic = "", difficulty = "medium" }) => [{ role: "user", content: { type: "text", text: `Write a new ${difficulty} ${section} problem${topic ? ` about ${topic}` : ""} for Solve Log and add it with create_problem.

- Practical: Stripe-style, 3 or 4 parts that build on each other (parse, validate, aggregate, extend), with a setup string of sample input per part, 1 or 2 examples and 4 to 6 hidden tests per part covering the spec's edge cases.
- Algorithms: one function, LeetCode style, 2 examples, 6 to 10 hidden tests including edge cases.
- Probability: kind "probability" with an exact answer, or kind "brainteaser" with a reference solution.
- Three hints per part, from a nudge to nearly the answer.

Then tell me the title and section only. Don't show me the solution, tests or hints.` } }]
  }
];

// src/index.js
var PROTOCOL = "2025-06-18";
var RUBRIC_URL = "https://raw.githubusercontent.com/dddickson07/problem-log/main/docs/rubric.md";
var rubricCache = null;
async function handleRpc(msg, ctx) {
  const { id, method, params = {} } = msg;
  const ok = (result) => ({ jsonrpc: "2.0", id, result });
  const fail = (code, message) => ({ jsonrpc: "2.0", id, error: { code, message } });
  switch (method) {
    case "initialize":
      return ok({
        protocolVersion: params.protocolVersion || PROTOCOL,
        capabilities: { tools: {}, prompts: {} },
        serverInfo: { name: "solve-log", version: "1.0.0" },
        instructions: "Solve Log is David's interview-practice log. To review an attempt, always call get_rubric first and follow it. Never reveal problem solutions, hidden tests or hints unless David asks."
      });
    case "notifications/initialized":
    case "notifications/cancelled":
      return null;
    case "ping":
      return ok({});
    case "tools/list":
      return ok({ tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })) });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === params.name);
      if (!tool) return fail(-32602, `Unknown tool ${params.name}`);
      try {
        const out = await tool.run(params.arguments || {}, ctx);
        const isError = !!(out && (out.error || out.rejected));
        return ok({ content: [{ type: "text", text: JSON.stringify(out, null, 1) }], isError });
      } catch (e) {
        return ok({ content: [{ type: "text", text: `Error: ${e.message}` }], isError: true });
      }
    }
    case "prompts/list":
      return ok({ prompts: PROMPTS.map(({ name, description, arguments: args }) => ({ name, description, arguments: args })) });
    case "prompts/get": {
      const p = PROMPTS.find((x) => x.name === params.name);
      if (!p) return fail(-32602, `Unknown prompt ${params.name}`);
      return ok({ description: p.description, messages: p.messages(params.arguments || {}) });
    }
    default:
      return id === void 0 ? null : fail(-32601, `Method not found: ${method}`);
  }
}
var index_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, mcp-session-id, mcp-protocol-version", "access-control-allow-methods": "POST, GET, OPTIONS" };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });
    if (!env.MCP_SECRET || url.pathname !== `/mcp/${env.MCP_SECRET}`) return new Response("Not found", { status: 404 });
    if (request.method === "GET") return new Response("Method not allowed", { status: 405, headers: { ...cors, allow: "POST" } });
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers: cors });
    let sa;
    try {
      sa = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
    } catch {
      return new Response("FIREBASE_SERVICE_ACCOUNT isn't set or isn't valid JSON", { status: 500 });
    }
    const ctx = {
      db: firestore(sa),
      rubric: async () => {
        if (rubricCache && rubricCache.at > Date.now() - 10 * 60 * 1e3) return rubricCache.text;
        const res = await fetch(RUBRIC_URL);
        rubricCache = { text: await res.text(), at: Date.now() };
        return rubricCache.text;
      }
    };
    let body;
    try {
      body = await request.json();
    } catch {
      return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400, headers: cors });
    }
    const batch = Array.isArray(body);
    const responses = (await Promise.all((batch ? body : [body]).map((m) => handleRpc(m, ctx)))).filter(Boolean);
    if (!responses.length) return new Response(null, { status: 202, headers: cors });
    return Response.json(batch ? responses : responses[0], { headers: { ...cors, "mcp-protocol-version": PROTOCOL } });
  }
};
export {
  index_default as default,
  handleRpc
};
