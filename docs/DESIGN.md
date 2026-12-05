# Solve Log: interview practice platform — design

Draft for review. Nothing here is built yet.

## Goal

Turn Solve Log from a log of solved problems into the place where practice happens: attempt a problem on the site, talk through it out loud, and have Claude review the attempt on request. Claude grades every attempt against one written rubric and keeps a profile of your levels and recurring mistakes that moves as you improve.

The quality of the reviews depends on three things, in this order:
1. **What gets captured.** A timestamped transcript and code timeline, so every claim can point at a moment.
2. **The rubric** (`docs/rubric.md`). One file, versioned in the repo, served to Claude by the connector.
3. **Deterministic math.** Claude scores single attempts. Code, not Claude, turns those scores into profile levels, so the profile can't drift with Claude's mood.

## Sections

| Section | What it is | Work area | How it's checked |
|---|---|---|---|
| **Practical** (Stripe-style) | Multi-part problems: parse, validate, aggregate; each part unlocks after the last | Python editor + console | Visible examples you run; hidden tests revealed at the end |
| **Algorithms** (LeetCode-style) | One function, optimal solution expected | Python editor + console | Visible examples; hidden tests revealed at the end |
| **Probability** (green book–style) | Probability and brain teasers worked by hand | Scratch pad with math (MathJax, already in the site) + final answer box | Answer compared with the stored answer; Claude reviews the reasoning |

The Python editor stays available in Probability practice mode for simulation checks, but is locked in mock mode.

## Modes

- **Practice.** Open notes, hints available, no time limit (the timer still runs and is recorded).
- **Mock.** Countdown timer (default 45 min Practical, 30 min Algorithms, 10 min per Probability question), past notes and solutions hidden, hints locked until the attempt ends, hidden tests run only at the end. Mock attempts count double in the profile and are graded with no allowance for "it was just practice."

## Data model (Firestore)

Existing `problems` and `pages` stay public and keep their fields. New collections are owner-only for reads and writes.

**`problems/{id}`** (existing; new fields)
- `section`: `practical` | `algorithms` | `probability`
- `parts`: `[{ title, prompt, examples: [{input, output}] }]` (one part for Algorithms and Probability)
- `starter`: starter code (optional)
- `createdBy`: `me` | `claude`

**`problemKeys/{problemId}`** (new, private): what must not be visible on the public site
- `hiddenTests`: per part
- `answer`: for Probability, exact value plus accepted forms (e.g. `3/8`, `0.375`)
- `hints`: three tiers per part, from nudge to near-solution

**`attempts/{id}`** (new, private)
- `problemId`, `section`, `mode`, `startedAt`, `endedAt`, `status` (`finished` | `abandoned`)
- `summary`: parts reached, tests passed/failed, answer correct, hints used (which tier, at what time)
- `review`: Claude's review (see the rubric for its shape), `reviewedAt`, `rubricVersion`

**`attempts/{id}/events/{chunk}`** (new, private): the timeline, split into chunks so no single document nears Firestore's 1 MB limit. Each event has `t` (seconds since start) and a type:
- `speech`: a finalized transcript phrase
- `code`: full editor contents, saved at most every 5 s and only when changed
- `run`: code that ran, stdout/stderr, which examples passed
- `part`: a part unlocked
- `hint`: a hint revealed
- `answer`: a Probability answer submitted
- `scratch`: scratch pad contents (Probability), same rule as `code`

**`profile/me`** (new, private), computed by code from all reviews; never written by Claude directly
- per skill, overall and per section: `level` (1–4, one decimal), `trend` (change over the last 5 scored attempts), `history` (for the chart)
- `mistakes`: count per tag over the last 30 days and the 30 before, for the up/down arrow
- `focus`: the two lowest skills and the most frequent tag

**`tags/{slug}`** (new, private): the mistake list. `status`: `active` | `proposed`. Claude can only create `proposed` tags; you approve them on the site.

## Capture on the practice page

- **Transcript.** Chrome's built-in speech recognition, running continuously. Only finalized phrases are saved, each stamped with its time. No audio is ever stored. (Chrome sends the audio to Google to transcribe it, and this only works in Chrome and Edge.) If recognition stops on its own, the page restarts it and logs the gap.
- **Code.** Monaco editor (Python). Snapshots as described above.
- **Running code.** Pyodide in the browser, no server. Each run is logged.
- **Ending.** "End attempt" runs hidden tests (or checks the answer), writes the summary, and shows the result. The review comes later, when you ask.

## Connecting Claude

A small MCP server on Cloudflare Workers' free tier, added to claude.ai once as a custom connector. It reads and writes Firestore with a service account kept as a Worker secret. Security for v1 is a secret path in the URL; anyone with the URL can use it.

### Tools

| Tool | What it does |
|---|---|
| `list_attempts` | Recent attempts with section, mode, date, whether reviewed |
| `get_attempt` | One attempt: the problem, summary and full timeline |
| `get_rubric` | The current `rubric.md` and its version |
| `get_profile` | Current levels, trends, mistake counts, focus |
| `get_recent_reviews` | The last N reviews in a section, for comparison |
| `save_review` | Validates the review against the schema in the rubric, saves it, recomputes the profile |
| `list_problems` | Search the log |
| `create_problem` | Adds a problem; its tests, answer and hints go to `problemKeys` |
| `propose_tag` | Adds a mistake tag as `proposed` |

`save_review` rejects a review if any score lacks evidence, any evidence timestamp doesn't exist in the attempt, or a tag isn't `active`. Claude then has to fix and resubmit.

The server also offers two MCP prompts, so the instructions don't depend on how you phrase the request:
- **`review_attempt`**: get_rubric → get_attempt → get_recent_reviews → get_profile → write the review in chat → save_review.
- **`new_problem`**: section, topic and difficulty in; a problem in the house format out, with tests or answer and three hint tiers.

### Example

> **You:** review my last attempt
> **Claude:** (calls the tools above) Practical, mock mode, 41 min, reached part 3 of 4…
> Understanding 2: at 6:40 you decided blank lines go in `invalid_lines`; the spec says ignore them…
> *Saved. Understanding is now 2.4 (up 0.2), Testing 2.1 (flat). Most frequent mistake this month: misread-spec (5).*

## Profile math

For each skill, overall and per section: a recency-weighted average of attempt scores. Each older attempt counts 0.8× the next newer one, so the last ~5 attempts carry most of the weight, and mock attempts carry twice the weight. A skill shows no level until it has 3 scored attempts. Attempts shorter than 5 minutes or without a transcript are reviewed but not scored.

## Site changes

- **Problem page:** a "Practice" / "Mock" button, and an Attempts list with each attempt's scores.
- **Practice page:** problem on the left, work area on the right, live transcript under the problem, timer and mic indicator at the top. Same light, serif problem-set style as the rest of the site.
- **Attempt page:** transcript on the left, a scrubber that replays the code timeline on the right, the review below with each evidence timestamp linking to that moment.
- **Profile page:** six skills with level, trend line and the bar marked at 3; mistake counts with arrows; focus; proposed tags to approve.
- **Home list:** section filter.

## Build order

1. Merge the open `editor-bullets-and-tab` branch into `main`.
2. Data model, Firestore rules, section field on problems.
3. Practice page: editor, Pyodide, transcript, event capture, mock mode.
4. Attempt page with replay.
5. MCP server: tools, prompts, review validation, profile math.
6. Profile page and tag approval.
7. Probability work area.

Each step ships on its own, so the site keeps working throughout.

## Out of scope for v1

- A live AI interviewer that talks back during the attempt (needs a paid API key)
- Automatic reviews
- Video or saved audio
- Languages other than Python
- Feeding profile weaknesses into the 5-a-day picker (a good v2)
