// Habit definitions and the profile math. Pure functions with no imports, so the
// Claude connector (worker/) uses this exact file too. Must match docs/rubric.md.

export const SKILLS = ["understanding", "approach", "execution", "testing", "communication", "pace"];
export const SKILL_NAMES = {
  understanding: "Understanding", approach: "Approach", execution: "Execution",
  testing: "Testing", communication: "Communication", pace: "Pace",
};

// kinds: P practical, A algorithms, B probability problem, T brain teaser
export const HABITS = [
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
  { id: "on-pace", skill: "pace", kinds: "PABT", label: "Finished within the target time", computed: true },
];
export const HABIT_BY_ID = Object.fromEntries(HABITS.map((h) => [h.id, h]));

export const ERROR_TAGS = {
  "off-by-one": "PA", "missed-edge-case": "PA", "float-for-money": "PA", "wrong-data-structure": "PA", "brute-force-only": "PA",
  "wrong-sample-space": "B", "double-counting": "B", "assumed-independence": "B", "arithmetic-slip": "B",
  "missed-case": "T", "broke-a-rule": "T",
};

/** Problem kind letter used by HABITS.kinds. */
export function kindOf(problem) {
  if (problem.section === "practical") return "P";
  if (problem.section === "algorithms") return "A";
  return problem.kind === "brainteaser" ? "T" : "B";
}

/** Habits Claude must check for a problem (excludes computed ones). */
export function habitsFor(problem) {
  const k = kindOf(problem);
  return HABITS.filter((h) => h.kinds.includes(k) && !h.computed);
}

/** Target minutes for a passing candidate. */
export function targetMinutes(problem, partsReached = 1) {
  const d = problem.difficulty || "medium";
  if (problem.section === "practical") return 15 * Math.max(1, partsReached);
  if (problem.section === "algorithms") return { easy: 10, medium: 25, hard: 40 }[d] || 25;
  if (problem.kind === "brainteaser") return { easy: 3, medium: 8, hard: 15 }[d] || 8;
  return { easy: 3, medium: 10, hard: 15 }[d] || 10;
}

export const WINDOW = 8;
const HABIT_MIN = 6, CLOSE_MIN = 4, NEW_BELOW = 3;

function statusOf(window) {
  const did = window.filter((r) => r.result === "did").length;
  if (window.length < NEW_BELOW) return { status: "new", did, total: window.length };
  const status = did >= HABIT_MIN ? "habit" : did >= CLOSE_MIN ? "close" : "notyet";
  return { status, did, total: window.length };
}

/**
 * attempts: [{ id, mode, endedAt, problemTitle, review: { habits: { id: { result } }, errors: [{ tag }] }, signals: { onPace } }]
 * Returns habits keyed by id with history, window, status and rolling share.
 */
export function computeProfile(attempts, { mockOnly = false, now = new Date() } = {}) {
  const reviewed = attempts
    .filter((a) => a.review && a.status !== "abandoned" && (!mockOnly || a.mode === "mock"))
    .sort((a, b) => String(a.endedAt).localeCompare(String(b.endedAt)));

  const habits = {};
  for (const h of HABITS) {
    const history = [];
    for (const a of reviewed) {
      let result = null;
      if (h.computed) { if (a.signals && typeof a.signals.onPace === "boolean") result = a.signals.onPace ? "did" : "missed"; }
      else result = a.review.habits?.[h.id]?.result || null;
      if (result === "did" || result === "missed") history.push({ attemptId: a.id, result, mode: a.mode, at: a.endedAt, title: a.problemTitle || "" });
    }
    if (!history.length) continue;
    // Established once three consecutive blocks of 8 were each at Habit level.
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
    const daysSince = last.at ? Math.floor((now - new Date(last.at)) / 86400000) : null;
    habits[h.id] = { ...h, history, window: window.map((r) => r.result), status, did, total, group, rolling, lastAt: last.at, daysSince,
      misses: history.filter((r) => r.result === "missed").reverse() };
  }

  // Errors: last 30 days vs the 30 before.
  const errors = {};
  const day = 86400000;
  for (const a of reviewed) {
    const age = (now - new Date(a.endedAt)) / day;
    for (const e of a.review.errors || []) {
      errors[e.tag] = errors[e.tag] || { tag: e.tag, now: 0, before: 0 };
      if (age <= 30) errors[e.tag].now++;
      else if (age <= 60) errors[e.tag].before++;
    }
  }
  const errorList = Object.values(errors).filter((e) => e.now || e.before).sort((a, b) => b.now - a.now);

  // Focus: weakest active habits, then the most frequent error.
  const rank = { notyet: 0, slipped: 0, close: 1, habit: 2, new: 3 };
  const focus = Object.values(habits)
    .filter((h) => h.group === "active" && h.status !== "new" && h.status !== "habit")
    .sort((a, b) => rank[a.status] - rank[b.status] || a.did / a.total - b.did / b.total)
    .slice(0, 2);

  return { habits, errors: errorList, focus, topError: errorList[0] || null, reviewedCount: reviewed.length };
}
