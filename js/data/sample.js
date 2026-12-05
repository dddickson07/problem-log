// Sample data for preview mode only. Never written to Firestore.
import { HABITS, kindOf } from "../lib/habits.js";

const KYC = {
  title: "KYC validator", section: "practical", difficulty: "medium", techniques: ["csv parsing", "validation"], createdBy: "me",
  compare: "exact", source: "",
  starter: "import csv, io\n\ndef valid_ids(text):\n    pass\n",
  parts: [
    { title: "Valid customers", prompt: "You're given the text of a CSV export of customer records. The first line is a header: `id,status,amount,merchant`. Return the ids of customers whose status is `ok`, in the order they appear.",
      setup: 'ex1 = "id,status,amount,merchant\\na1,ok,12.50,acme\\na2,flagged,3.00,acme"',
      examples: [{ call: "valid_ids(ex1)", expected: '["a1"]' }] },
    { title: "Messier files", prompt: "The export now arrives with columns in **any order** and may include extra columns. Blank lines should be **ignored**. Return the valid ids in the order they appear.",
      setup: 'ex2 = "merchant,id,extra,status\\nacme,a1,x,ok\\n\\nacme,a2,y,flagged"',
      examples: [{ call: "valid_ids(ex2)", expected: '["a1"]' }] },
    { title: "Totals per merchant", prompt: "Write `totals(text)` that returns a dict from merchant to the total amount of valid rows, in **integer cents**.",
      setup: 'ex3 = "id,status,amount,merchant\\na1,ok,12.50,acme\\na3,ok,0.75,acme"',
      examples: [{ call: "totals(ex3)", expected: '{"acme": 1325}' }] },
  ],
};
const TWO_SUM = {
  title: "Two sum", section: "algorithms", difficulty: "easy", techniques: ["hash map"], createdBy: "me", compare: "unordered", source: "https://leetcode.com/problems/two-sum/",
  starter: "def two_sum(nums, target):\n    pass\n",
  parts: [{ title: "", prompt: "Given an array of integers `nums` and an integer `target`, return the indices of the two numbers that add up to `target`. Each input has exactly one solution, and you may not use the same element twice.", setup: "",
    examples: [{ call: "two_sum([2, 7, 11, 15], 9)", expected: "[0, 1]" }, { call: "two_sum([3, 2, 4], 6)", expected: "[1, 2]" }] }],
};
const GAMBLER = {
  title: "Gambler's ruin with p = 0.4", section: "probability", kind: "probability", difficulty: "medium", techniques: ["recursion", "states"], createdBy: "claude", compare: "exact", starter: "",
  parts: [{ title: "", prompt: "You start with $3 and bet $1 at a time. Each bet wins with probability 0.4. You stop when you reach $0 or $6. What's the probability you reach $6? Give an exact answer.", setup: "", examples: [] }],
};
const COINS = {
  title: "Find the heavy coin", section: "probability", kind: "brainteaser", difficulty: "easy", techniques: ["splitting into groups"], createdBy: "me", compare: "exact", starter: "",
  parts: [{ title: "", prompt: "You have 9 coins. One is slightly heavier than the others. With a balance scale, what's the fewest weighings that guarantees you find it? Describe the strategy.", setup: "", examples: [] }],
};

function review(problem, seed, quality) {
  const habits = {};
  let r = seed;
  const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (const h of HABITS) {
    if (h.computed || !h.kinds.includes(kindOf(problem))) continue;
    habits[h.id] = { result: rnd() < quality ? "did" : "missed", evidence: ["1:00"], note: "" };
  }
  return { rubricVersion: 4, habits, errors: rnd() < 0.4 ? [{ tag: kindOf(problem) === "B" ? "arithmetic-slip" : "off-by-one", evidence: ["3:10"] }] : [],
    top_issues: [], went_well: [], solved: kindOf(problem) === "T" ? true : null, summary: "" };
}

export function sampleData() {
  const day = 86400000, now = Date.now();
  const iso = (d) => new Date(now - d * day).toISOString();
  const problems = { "kyc-validator-a1b2": { ...KYC, createdAt: iso(20), updatedAt: iso(20), notes: "Watch the blank-line rule in part 2.", methods: [] },
    "two-sum-c3d4": { ...TWO_SUM, createdAt: iso(19), updatedAt: iso(19), notes: "", methods: [] },
    "gamblers-ruin-e5f6": { ...GAMBLER, createdAt: iso(18), updatedAt: iso(18), notes: "", methods: [] },
    "heavy-coin-g7h8": { ...COINS, createdAt: iso(17), updatedAt: iso(17), notes: "", methods: [] } };
  const problemKeys = {
    "kyc-validator-a1b2": { hiddenTests: { 0: [{ call: 'valid_ids("id,status,amount,merchant")', expected: "[]" }], 1: [{ call: 'valid_ids("status,id\\nok,b1\\n\\n")', expected: '["b1"]' }] }, hints: { 0: ["What does the header tell you?", "Split each line on commas.", "Compare the status column to ok."], 1: ["Map each column name to its index.", "What does csv.reader return for a blank line?", "Skip empty rows with continue."] }, answer: null, solution: "" },
    "two-sum-c3d4": { hiddenTests: { 0: [{ call: "two_sum([3, 3], 6)", expected: "[0, 1]" }] }, hints: { 0: ["What do you need to know about earlier numbers?", "A dict from value to index.", "Check target minus the current number."] }, answer: null, solution: "" },
    "gamblers-ruin-e5f6": { hiddenTests: {}, hints: { 0: ["Define p_k as the chance of reaching 6 from k.", "Write the recursion with p_0 = 0 and p_6 = 1.", "Use r = q/p."] }, answer: { value: "8/35", accepted: [] }, solution: "" },
    "heavy-coin-g7h8": { hiddenTests: {}, hints: { 0: ["A weighing has three outcomes.", "Split into three groups.", "3 coins per pan."] }, answer: null, solution: "Two weighings: 3 vs 3, then 1 vs 1 within the heavier group (or the third group)." },
  };
  const attempts = {};
  const order = ["kyc-validator-a1b2", "two-sum-c3d4", "gamblers-ruin-e5f6", "heavy-coin-g7h8"];
  for (let i = 0; i < 14; i++) {
    const pid = order[i % 4], p = { ...problems[pid], id: pid };
    const q = 0.35 + i * 0.035;
    const mins = 8 + (i % 5) * 6;
    attempts[`hist${i}`] = { problemId: pid, problemTitle: p.title, section: p.section, kind: p.kind || null, difficulty: p.difficulty, mode: i % 3 === 0 ? "mock" : "practice",
      startedAt: iso(16 - i), endedAt: iso(16 - i), lastActiveAt: iso(16 - i), status: "finished", partsTotal: p.parts.length, partReached: p.parts.length - 1, eventChunks: 0,
      signals: { partsReached: p.parts.length, testsPassed: 3, testsTotal: 4, answerCorrect: p.kind === "probability" ? i % 2 === 0 : null, solved: p.kind === "brainteaser" ? true : null, seconds: mins * 60, targetSeconds: 25 * 60, onPace: mins <= 25, partSeconds: [], hintsOpened: 0, talkShare: 0.6, longestSilence: 40 },
      review: review(p, i + 7, q), reviewedAt: iso(16 - i), rubricVersion: 4 };
  }
  // One detailed attempt with a timeline, reviewed, and one waiting for review.
  const events = [
    { t: 0, type: "part", part: 0 }, { t: 1, type: "code", text: KYC.starter },
    { t: 12, type: "speech", text: "Okay so part one: read the rows and return the valid customer ids." },
    { t: 41, type: "speech", text: "Quick question, can an id repeat, or is each row unique?" },
    { t: 95, type: "speech", text: "I'll split each line on commas and check every field." },
    { t: 210, type: "code", text: "import csv, io\n\ndef valid_ids(text):\n    out = []\n    for line in text.splitlines()[1:]:\n        f = line.split(\",\")\n        if f[1] == \"ok\":\n            out.append(f[0])\n    return out\n" },
    { t: 214, type: "speech", text: "Running it on example one." }, { t: 216, type: "run", passed: 1, total: 1, output: "Example 1 passed" },
    { t: 380, type: "part", part: 1 }, { t: 382, type: "speech", text: "Part two adds blank lines and columns in any order." },
    { t: 400, type: "speech", text: "I'm gonna put blank lines in invalid lines." },
    { t: 530, type: "speech", text: "Actually the order can change, so I'll map each header name to its index." },
    { t: 560, type: "code", text: "import csv, io\n\ndef valid_ids(text):\n    reader = csv.reader(io.StringIO(text))\n    header = next(reader)\n    col = {name: i for i, name in enumerate(header)}\n    out = []\n    for row in reader:\n        if not row:\n            continue\n        if row[col[\"status\"]] == \"ok\":\n            out.append(row[col[\"id\"]])\n    return out\n" },
    { t: 1010, type: "speech", text: "Okay that passes the first two examples." }, { t: 1012, type: "run", passed: 1, total: 1, output: "Example 1 passed" },
    { t: 1236, type: "speech", text: "Restructured it so the parsing lives in its own helper." },
    { t: 1320, type: "part", part: 2 }, { t: 1325, type: "speech", text: "Part three, amounts can have cents, so I'll read them as floats." },
    { t: 1790, type: "speech", text: "Let me look up how to round to two decimals." },
    { t: 2380, type: "speech", text: "I'm running out of time, I'd test the empty file case next." },
  ];
  const kycReview = review({ ...KYC }, 3, 0.5);
  Object.assign(kycReview.habits, {
    restate: { result: "did", evidence: ["0:12"], note: "" }, "ask-open": { result: "did", evidence: ["0:41"], note: "" },
    "spec-faithful": { result: "missed", evidence: ["6:40"], note: "Decided blank lines are invalid; the spec says ignore them." },
    "inputs-first": { result: "missed", evidence: ["absent"], note: "No inputs were named before any part's code." },
    "run-each-part": { result: "did", evidence: ["3:34"], note: "" }, "edge-case": { result: "missed", evidence: ["absent"], note: "Blank lines and extra columns were never tried." },
    "from-memory": { result: "missed", evidence: ["29:50"], note: "Looked up rounding." },
  });
  kycReview.errors = [{ tag: "float-for-money", evidence: ["22:05"] }];
  kycReview.top_issues = [
    { issue: "Decided blank lines are invalid; the spec says ignore them.", evidence: ["6:40"], fix: "When the answer is in the prompt, re-read it instead of deciding." },
    { issue: "Read amounts as floats in a money problem.", evidence: ["22:05"], fix: "Parse money to integer cents the moment you read it." },
  ];
  kycReview.went_well = [{ point: "Asked about duplicate ids before coding.", evidence: ["0:41"] }, { point: "Built the header-to-index mapping without being prompted.", evidence: ["8:50"] }];
  kycReview.summary = "Strong structure and a good header mapping in part 2. Lost time to a spec misread and read money as floats in part 3.";
  attempts.kyc1 = { problemId: "kyc-validator-a1b2", problemTitle: KYC.title, section: "practical", kind: null, difficulty: "medium", mode: "mock",
    startedAt: iso(2), endedAt: iso(2), lastActiveAt: iso(2), status: "finished", partsTotal: 3, partReached: 2, eventChunks: 1,
    signals: { partsReached: 3, testsPassed: 7, testsTotal: 10, answerCorrect: null, solved: null, seconds: 2460, targetSeconds: 2700, onPace: true, partSeconds: [380, 940, 1140], hintsOpened: 0, talkShare: 0.62, longestSilence: 91 },
    review: kycReview, reviewedAt: iso(2), rubricVersion: 4 };
  attempts.kyc2 = { ...attempts.kyc1, mode: "practice", startedAt: iso(0.1), endedAt: iso(0.1), lastActiveAt: iso(0.1), review: null, reviewedAt: null,
    signals: { ...attempts.kyc1.signals, testsPassed: 8, seconds: 2280 } };
  return { problems, problemKeys, attempts, "attempts/kyc1/events": { c000: { events } }, "attempts/kyc2/events": { c000: { events } }, tags: {} };
}
