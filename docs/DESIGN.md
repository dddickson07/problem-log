# Solve Log: interview practice platform — design

Draft for review. Nothing here is built yet.

## Goal

Turn Solve Log into the place where interview practice happens: attempt a problem on the site while talking through it, then ask Claude to review the attempt. Claude checks a fixed list of interview habits against the transcript and code, and the app tracks how often you do each habit, so you can see exactly what's becoming automatic and what isn't.

Review quality depends on three things, in this order:
1. **What gets captured.** A timestamped transcript and code timeline, so every check can point at a moment.
2. **The rubric** (`docs/rubric.md`). One file, versioned in the repo, served to Claude by the connector. It defines the habits.
3. **Deterministic math.** Claude only answers "did he do this habit in this attempt?" Code, not Claude, turns those answers into histories and statuses.

## Decisions so far

- The whole site is private and requires sign-in.
- Existing problems and pages are deleted at the start of the build. A JSON backup was exported first (`solve-log-backup-2026-12-05.json`).
- Mastery is shown as habits (did it or didn't, with history), never as 1–4 scores.
- Reviews happen only when you ask Claude in chat.
- Problems come from you or from Claude. Claude writes hidden tests for any problem through the connector.
- Audio is transcribed in the browser and never stored.
- The workspace is desktop only. Reading pages (home, attempts, reviews, profile) should work on a phone.

## Sections

| Section | What it is | Work area | How it's checked |
|---|---|---|---|
| **Practical** (Stripe-style) | Multi-part problems: parse, validate, aggregate; each part unlocks after the last | Python editor and console | Visible examples you run; hidden tests at the end |
| **Algorithms** (LeetCode-style) | One function, optimal solution expected | Python editor and console | Visible examples; hidden tests at the end |
| **Probability** (green book–style) | Two kinds: probability problems (compute a probability or expectation) and brain teasers (weighings, strategies, logic puzzles), worked by hand | Scratch pad with math, plus an optional answer box for probability problems | Probability: a typed answer is compared with the stored answer when you end; a spoken one is checked by Claude in the review. Brain teasers: Claude judges whether the final strategy solves it |

In Probability practice mode the Python editor is available for simulation checks; in mock mode it's locked.

**Answers.** Probability answers count if equivalent: `8/35`, `0.2286` and `0.22857` all match, using a tolerance of 1e-4 on the decimal value. Typing the answer is optional in practice and required in mocks. If it's left blank, or the problem has no stored answer yet, the attempt shows "After review": Claude finds the final answer in the transcript, saves the reference answer with `set_answer_key` if it's missing, and records `answerCorrect` and `statedAnswer` (value and time) through `save_review`, which double-checks Claude's verdict against the stored answer. The stored answer and brain-teaser solution are optional when adding a problem, and hidden behind a Show button when editing one, so adding a problem doesn't spoil it.

## Modes

- **Practice.** Notes and hints available, no time limit. The timer still runs and is recorded.
- **Mock.** Countdown (45 min Practical, 30 min Algorithms, 10 min per Probability question), notes and solutions hidden, hints locked, hidden tests run only at the end.
- **Start a mock** asks for a section and picks a problem you've never attempted in it.

Habits are checked the same way in both modes. The profile can be filtered to mock attempts only.

## Data model (Firestore)

Everything is owner-only for reads and writes.

**`problems/{id}`**
- `title`, `section` (`practical` | `algorithms` | `probability`), `kind` (Probability section only: `probability` | `brainteaser`), `difficulty` (`easy` | `medium` | `hard`, or number of parts), `techniques`, `createdBy` (`me` | `claude`), `createdAt`
- `parts`: `[{ title, prompt, examples: [{ input, output }] }]` (one part for Algorithms and Probability)
- `starter`: starter code (optional)
- `notes`, `methods`: your write-ups (the existing notes editor)

**`problemKeys/{problemId}`**: what's hidden while solving
- `hiddenTests`: per part, as Python assertions
- `answer`: probability problems only, exact value plus accepted forms (brain teasers have a reference solution instead, in `solution`)
- `hints`: three tiers per part, from nudge to near-solution

**`attempts/{id}`**
- `problemId`, `section`, `mode`, `startedAt`, `endedAt`, `status` (`in_progress` | `finished` | `abandoned`)
- `signals` (computed when the attempt ends): parts reached, hidden tests passed and total, answer correct (probability problems; null until the review when no answer was typed), stated answer (set by the review), solved (brain teasers, set by Claude's review), time per part and against target, hints opened, talk time share, longest silence
- `review`: Claude's review (shape in `rubric.md`), `reviewedAt`, `rubricVersion`
- An attempt can be resumed the same day. One left untouched for over 2 hours becomes `abandoned` and isn't reviewed.

**`attempts/{id}/events/{chunk}`**: the timeline, split into chunks so no document nears Firestore's 1 MB limit. Each event has `t` (seconds since start) and a type:
- `speech`: a finalized transcript phrase
- `gap`: speech recognition stopped and restarted (start and end)
- `code` / `scratch`: full editor or scratch-pad contents, at most every 5 s and only when changed
- `run`: code that ran, output, which examples passed
- `part`: a part unlocked
- `hint`: a hint opened
- `answer`: a Probability answer submitted

**Profile**: not stored. The app and the connector both compute it from reviewed attempts with the same code, `js/lib/habits.js`, so they always agree:
- `habits`: for each habit, its recent results, window of 8 and status (rules below), overall and mock-only
- `errors`: count per error tag over the last 30 days and the 30 before
- `focus`: the in-progress habits with the fewest `did`s in their window, and the most frequent error

**`settings/me`**: the saved connector link.

**`backups/{date}`**: compressed copies of old data (the pre-rebuild log is in `backups/2026-12-05`).

**`tags/{slug}`**: error tags. `status`: `active` | `proposed`. Claude can only create `proposed` tags; you approve them on the profile page.

## Habit history rules

- **Window.** A habit's status uses its **last 8 applicable attempts**: attempts on problem kinds where the habit applies and where it wasn't marked `na`. The window counts attempts, not days.
- **Status.** `did` in 6 or more of 8: **Habit**. 4–5: **Close**. 3 or fewer: **Not yet**. Fewer than 3 applicable attempts so far: **New**, with no status yet.
- **Established.** A habit that has been Habit for 3 consecutive windows (24 applicable attempts) folds into a collapsed Established group on the profile. It's still checked every attempt.
- **Slipped.** If an Established habit drops below 6 of 8, it returns to the main list marked Slipped.
- **Stale.** Each habit shows when it was last checked; over 14 days ago reads as "Last practiced 3 weeks ago".
- **Mock-only view.** The same rules, using mock attempts only.
- **Long-term view.** Each habit has a detail view with the share of `did` in each rolling window over its whole history, and every missed attempt linked to its moment in the replay.

## Capture on the practice page

- **Transcript.** Chrome's built-in speech recognition, running continuously. Finalized phrases are saved with their time. No audio is stored. Chrome sends the audio to Google to transcribe, and this only works in Chrome and Edge. If recognition stops on its own, the page restarts it and logs a `gap`. The transcript is never shown while solving; a Listening indicator shows it's working.
- **Code.** Monaco editor (Python), snapshots as above.
- **Running code.** Pyodide in the browser, no server. Standard library only.
- **Ending.** "End attempt" runs hidden tests or checks the answer, computes the signals, and opens the attempt page. The review comes later, when you ask.

The transcript is the riskiest piece. The first thing built is a bare test page to check transcript quality on a real 10-minute attempt. If it's not good enough, the fallback is a speech model running in the browser (slower, more accurate, audio still never stored).

## Connecting Claude

A small MCP server on Cloudflare Workers' free tier, added to claude.ai once as a custom connector. It reads and writes Firestore with a service account kept as a Worker secret. Security for v1 is a secret path in the URL; anyone with the URL can use it.

### Tools

| Tool | What it does |
|---|---|
| `list_attempts` | Recent attempts with section, mode, date, signals, whether reviewed |
| `get_attempt` | One attempt: the problem, signals and full timeline |
| `get_rubric` | The current `rubric.md` and its version |
| `get_profile` | Habit statuses and histories, error counts, focus |
| `get_recent_reviews` | The last N reviews in a section, for comparison |
| `save_review` | Validates the review, saves it, and reports the habit statuses after it |
| `list_problems` | Search the log |
| `get_problem` | One problem in full, with its key, for editing or writing tests |
| `create_problem` | Adds a problem; tests, answer and hints go to `problemKeys` |
| `set_answer_key` | Saves or fixes a probability problem's answer or a brain teaser's reference solution |
| `add_hidden_tests` | Writes hidden tests for an existing problem |
| `propose_tag` | Adds an error tag as `proposed` |

`save_review` rejects a review that's missing a habit that applies to the section, cites a timestamp that doesn't exist in the attempt, marks a habit `did` or `missed` without evidence, or uses an inactive tag. Claude then fixes and resubmits.

The server also offers two MCP prompts, so the instructions don't depend on how you phrase the request:
- **`review_attempt`**: get_rubric → get_attempt → get_recent_reviews → get_profile → write the review in chat → save_review.
- **`new_problem`**: section, topic and difficulty in; a problem in the house format out, with tests or answer and three hint tiers.

### Example

> **You:** review my last attempt
> **Claude:** Practical, mock, 41 min, reached part 3 of 4, 7 of 10 hidden tests.
> Testing: ✗ picked inputs before coding (absent), ✓ ran examples after each part (16:50), ✗ tested an edge case (absent)…
> *Saved. "Picked inputs before coding" is now 2 of your last 8 (Not yet). "Asked about what the spec left open" reached 6 of 8 and became a Habit.*

## Pages

Shell: sidebar with Home, Problems, Attempts, Profile. "Connect Claude" (connector link and mic test) sits at the bottom of the sidebar.

1. **Home:** focus (the habit to work on next and the top error), recent attempts with results and time, buttons to add a problem and start a mock.
2. **Problems:** the log as a list with section tabs, search and filters (including probability or brain teaser within the Probability section). Each row shows section, size, the last attempt's result and when.
3. **Problem:** prompt, your notes and methods, past attempts, Practice and Mock buttons. Answers, hidden tests and hints stay hidden.
4. **Workspace:** prompt and parts on the left, editor and console (or scratch pad and answer) on the right, timer and Listening indicator in the top bar. No sidebar.
5. **Attempts:** every attempt, filterable by section, mode and review status.
6. **Attempt review:** signals strip, timeline scrubber with Claude's flagged moments, transcript and code replay side by side, the habit checklist grouped by skill, issues and what went well. Unreviewed attempts show a callout with the request to copy into Claude.
7. **Profile:** in-progress habits grouped by skill with last-8 dot histories and statuses, Established habits collapsed, error counts, focus, proposed tags to approve, and a mock-only toggle.

Visual design: `docs/design-system.md`, `styleguide.html`, and the reference screens in `docs/screens/`.

## Build order

1. Speech recognition test page (decides whether the transcript approach works).
2. Restructure the code into modules on the `platform` branch, with the design system in place.
3. Data model, Firestore rules, sign-in, deleting the old data.
4. Problems and problem page.
5. Workspace: editor, Pyodide, transcript capture, timeline events, mock mode, signals.
6. Attempt review page with replay.
7. MCP server: tools, prompts, review validation, profile computation.
8. Home and profile.
9. Probability work area.

Each step goes live only after it's been checked working, so the site never breaks.

## Out of scope for v1

- A live AI interviewer that talks back during the attempt (needs a paid API key)
- Automatic or scheduled reviews
- Video or saved audio
- Languages other than Python
