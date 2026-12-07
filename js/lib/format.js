// Formatting shared by pages.

export function relTime(iso, now = Date.now()) {
  if (!iso) return "";
  const s = (now - new Date(iso).getTime()) / 1000;
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const d = Math.floor(s / 86400);
  if (d === 1) return "Yesterday";
  if (d < 7) return `${d} days ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function minutes(seconds) {
  return `${Math.round((seconds || 0) / 60)} min`;
}

/** One-line result for lists: "7 of 10 tests, 41 min". */
export function resultText(a) {
  const s = a.signals;
  if (a.status === "in_progress") return "In progress";
  if (a.status === "abandoned") return "Abandoned";
  if (!s) return "";
  const time = minutes(s.seconds);
  if (a.section === "probability" && a.kind === "brainteaser") return s.solved == null ? `Ended, ${time}` : `${s.solved ? "Solved" : "Not solved"}, ${time}`;
  if (a.section === "probability") return `${s.answerCorrect ? "Correct" : s.answerCorrect === false ? "Incorrect" : a.review ? "No answer" : "Checked in review"}, ${time}`;
  if (s.testsTotal) return `${s.testsPassed} of ${s.testsTotal} tests, ${time}`;
  return `Ended, ${time}`;
}

export const DIFFICULTY = { easy: "Easy", medium: "Medium", hard: "Hard" };

export function sizeText(p) {
  if (p.section === "practical") return `${p.parts?.length || 1} parts`;
  return DIFFICULTY[p.difficulty] || "";
}

export function kindText(p) {
  return p.section === "probability" ? (p.kind === "brainteaser" ? "Brain teaser" : "Probability problem") : "";
}
