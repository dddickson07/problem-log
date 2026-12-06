# Solve Log design system

How the app looks and why. Read this before building or changing any screen.

Four pieces work together:

| File | What it is | Rule |
|---|---|---|
| `styles/tokens.css` | Every color, size, space, radius and shadow as a named variable | Components use tokens only. No raw hex values, no pixel sizes that aren't tokens |
| `styles/components.css` | Every component, built from tokens | New UI is built from these classes. If something is missing, add it here and to the style guide first |
| `styleguide.html` | Every component rendered live, with its states | The visual source of truth. If a screen and the style guide disagree, the style guide wins |
| `docs/screens/` | Screenshots of every page as built, with sample data | Reference for layout. Compare new work against them |

References this system draws on: Vercel Geist (overall look, component states), GitHub Primer (dense data screens), Radix Colors (color scales), IBM Carbon (status color rules, data visualization), Refactoring UI (avoiding boxy layouts), WCAG 2.2 (contrast and focus).

## Principles

1. **Calm and dense.** This is a tool used daily for an hour at a time. Information is compact and quiet; nothing competes for attention that doesn't need it.
2. **Gray by default, color by meaning.** The interface is neutral. Color appears only to say something specific (see Color). A color that doesn't mean anything is removed.
3. **One container level.** Content sits in panels on the page canvas. Panels never contain panels. Inside a panel, separate things with hairlines and spacing.
4. **Hierarchy from type, not boxes.** Size, weight and color of text say what matters. Don't add a border, background or icon to make something stand out.
5. **One signature element.** The habit history (eight cells, filled or empty) is the only distinctive visual device. Everything else is deliberately plain so it reads instantly.
6. **Concrete over abstract.** Show what happened ("2 of your last 8 attempts", "7 of 10 tests") instead of ratings or scores. No 1–4 scales, no percentages Claude made up.
7. **Every state is designed.** Hover, focus, loading, empty, error. A component isn't done until all of its states are in the style guide.

## Color

Scales are adapted from Radix Colors. Each scale has 12 steps with fixed jobs: 1–2 page backgrounds, 3–5 component fills, 6–8 borders, 9–10 solid marks, 11–12 text. Use the role tokens (`--text-secondary`, `--cost-soft`), not the raw steps.

| Role | Used for | Never used for |
|---|---|---|
| Neutral (slate) | Everything by default | — |
| Accent (indigo) | Focus rings, selection, links, the replay playhead, the current transcript line | Decoration, headings, icons, charts |
| Cost (red) | Moments that would cost you in a real round, a habit missed (✗), "Slipped" status, failed tests, errors, the Mock badge, the recording dot, errors rising | Anything merely negative-sounding |
| Below the bar (amber) | "Not yet" habit status, "worth fixing" flags, waiting for review, warnings | Highlights or emphasis |
| Pass (green) | Habit status, a habit done (✓), tests passed, "went well" flags, errors falling, success toasts | Buttons, positive-sounding labels, section colors |
| Section markers | A 6px dot next to the words Practical, Algorithms, Probability | Fills, backgrounds, text, charts of anything else |

Each meaning color comes as a set: `-solid` for small marks (check icons, flags), `-soft` for backgrounds behind text, `-text` for words, `-border` for outlines. Text is never placed on a `-solid` fill except white on the primary button and toast.

**Contrast.** Body and UI text meets WCAG AA (4.5:1) against its background. `--text-tertiary` is only for metadata at 12px, never for content you need to read to use the app.

## Type

IBM Plex Sans for the interface, IBM Plex Mono for code, timestamps, timers and mistake tags. Self-hosted in `assets/fonts/`.

| Token | Size / line | Use |
|---|---|---|
| `--text-xl` | 20 / 28, semibold | Page titles. One per page |
| `--text-lg` | 16 / 24, semibold | Panel titles, problem title in the workspace |
| `--text-md` | 14 / 22 | Body copy, problem prompts, transcript, section headings (semibold) |
| `--text-sm` | 13 / 20 | Default UI: buttons, inputs, rows, menus |
| `--text-xs` | 12 / 16 | Metadata, table headers, captions, badges |
| `--text-2xl` | 28 / 34, semibold | Reserved for a single headline number; currently unused |

- Three weights: 400 regular, 500 medium (buttons, row titles, labels), 600 semibold (headings, key numbers).
- Sentence case everywhere. No all-caps labels, no letter-spaced eyebrows above headings.
- Numbers that line up (tables, counts, timers) use tabular figures: `.num` or the mono font.
- Prose is capped at 68 characters per line.

## Space and layout

- 4px grid. Spacing tokens `--space-1` (4) to `--space-12` (48).
- Inside a component: 4–12px. Between related items: 8–16px. Between sections of a page: 24–32px.
- App shell: 220px sidebar, content up to 1080px centered with 36px side padding. The workspace has no sidebar and uses the full window.
- Content is left-aligned. Centered text is only for empty states.
- Lists and tables run full content width. Forms are at most 640px wide.

## Shape and elevation

- Radius grows with size: 4px chips and tags, 6px buttons, inputs and menus, 8px panels and tables.
- Panels have a 1px `--border-default` outline and no shadow.
- Shadows are only for things floating above the page: menus, tooltips, toasts. Nothing in the page flow has a shadow.

## Icons

Lucide, outline, 16px, stroke 1.75, colored like the text next to them. Loaded through `assets/icons.js` (`<i data-icon="play"></i>`, then `hydrateIcons()`). An icon accompanies a label. Icon-only buttons are allowed only for universal actions (copy, close, more) and must have `aria-label` and a tooltip. No emoji anywhere in the interface.

## Components

All of these are in `styles/components.css` and on `styleguide.html`.

### Actions
- **Button** (`.btn`): secondary by default. `.btn--primary` for the single main action of a screen; never two on one screen. `.btn--ghost` for low-emphasis actions such as Cancel and Dismiss. `.btn--sm` inside rows and callouts. `.btn--icon` for icon-only. Loading state: `aria-busy="true"` keeps the button's width and shows a spinner.
- Avoid disabled buttons. Keep the button enabled and explain the problem when it's pressed (an inline error), because a gray button doesn't say why.
- Labels are verbs naming the result: "Start mock", "Copy request", "Approve". Not "OK" or "Submit".
- **Ask Claude** (`js/ui/ask.js`): a button with the sparkles icon that opens a Claude chat with the request filled in. A chevron means a menu of requests. Labels say what Claude will do ("Review in Claude", "Explain the solution"). Secondary or ghost, except "Review in Claude" on an unreviewed attempt, where it's the page's main action. All request wording lives in `ASK` in that file.
- **Keyboard hint** (`.kbd`): next to actions with shortcuts, and inside menus.
- **Menu** (`.menu`): secondary actions on an item. Opens on click, closes on Escape or an outside click, arrow keys move between items. Destructive items go last, after a separator, in cost text.

### Inputs
- **Text input, select, textarea** (`.input`, `.select`, `.textarea`) inside a `.field` with a label above. Help text below explains format. Placeholders show an example, never the instructions.
- Errors appear when you leave a field or submit, using `aria-invalid="true"` and `.field__error` with the fix: "Give an exact answer, like 8/35."
- **Search** uses `.input-group` with the search icon.
- **Segmented control** (`.segmented`): 2–4 mutually exclusive options that change what you're about to do (Practice/Mock). Uses `aria-pressed`.

### Navigation
- **Sidebar** (`.nav-item`): four places only (Home, Problems, Attempts, Profile). Current page uses `aria-current="page"`.
- **Tabs** (`.tabs`, `.tab`): switching between views of the same content. Counts go in a `.counter`.
- **Breadcrumb** on every detail page.
- **Part stepper** (`.parts`) for multi-part problems: done, current, locked. Locked parts explain how to unlock them in a tooltip.

### Labels and status
- **Section label** (`.section-label--practical` etc.): dot plus word. Never a filled pill.
- **Badge** (`.badge`): a short status. Neutral by default; colored only with a meaning (Mock in cost, Not reviewed in below, Passed in pass).
- **Error tag** (`.tag`): mono, neutral, always the tag's exact slug.
- **Counter** (`.counter`) and **delta** (`.delta--up`, `.delta--down`). For error counts and time over target, fewer is "up".

### Habits and results
- **Habit history** (`.dots`): the signature element. One cell per applicable attempt, oldest to newest, at most 8. Filled is `did`, empty is `missed`, dashed is not attempted yet. Mock attempts aren't marked in the cells; the profile's mock-only toggle covers that. `.dots--sm` for tight rows. Never show more than 8 cells; longer history lives in the habit detail view.
- **Habit status** (`.status--habit`, `--close`, `--notyet`, `--slipped`, `--new`): computed from the history, always shown as a word with the count ("Not yet, 2 of 8"). Rules: 6–8 of 8 Habit, 4–5 Close, 0–3 Not yet, fewer than 3 attempts New, an established habit below 6 Slipped.
- **Habit check** (`.habit-check`): one habit in one attempt on the review page. ✓ or ✗, the habit, an optional note, and the timestamp as a button that moves the replay. Grouped by skill with a "1 of 3" count. Habits that didn't apply are hidden.
- **Habit row** (`.habit-row`): one habit on the profile: name, history, status, last practiced. Grouped by skill (`.habit-row__skill`), weakest first. Established habits go in a closed `.disclosure` group at the bottom.
- **Habit detail**: a sparkline (`.sparkline`) of the share of `did` in each rolling window of 8 over the whole history, with the 6-of-8 threshold as a dashed line, plus the list of misses. No axes or gridlines.
- **Results strip** (`.metrics`): numbers the app measures itself (hidden tests, parts reached, time against target, talk time, longest silence), in one outline divided by hairlines. Never a row of separate boxes.
- In lists, an attempt is summarized by its result and time ("7 of 10 tests, 41 min"), not by habit counts.

### Lists and tables
- **List** (`.list`, `.list__row`): a collection where each row reads as a sentence. Whole row is the link.
- **Table** (`.table`): when columns need headers or sorting. Sortable headers are buttons with `aria-sort`. Numbers right-aligned.
- Row height 48px. Rows highlight on hover. No zebra stripes, no borders between columns.

### Replay
- **Timeline** (`.timeline`): rail, progress, part marks, flags colored by meaning, accent playhead. Click or drag to move; flags are buttons that jump to their moment.
- **Transcript line** (`.transcript-line`): timestamp plus text. `aria-current` for the line at the playhead; flagged lines get an underline in the flag's color; silences are italic tertiary text.
- **Code block** and **console**: mono on a subtle background; console lines use pass and cost colors.

### Workspace
- **Listening indicator** (`.listening`): pulsing red dot while transcribing, gray when stopped. The transcript itself is never shown while solving.
- **Timer** (`.timer`): mono; turns cost-colored under 5 minutes in mock mode.

### Content
- **Prose** (`.prose`): rendered Markdown for prompts, notes and review text. Capped at 68 characters per line. Inline math uses `$…$` (a price like "$3" stays text).
- **Test row** (`.test-row`): a Python call, the word "returns", and the expected result. Used for examples and hidden tests in the problem form.

### Feedback
- **Inline alert** (`.alert--cost`, `--below`, `--info`): inside the page where the problem is. Says what happened and what to do.
- **Toast** (`.toast`): confirmations, bottom center, 3 seconds, past tense ("Request copied"), at most one action.
- **Tooltip** (`.tooltip`): on hover and focus after 400ms, for icon-only buttons and truncated text. Never holds information you need.
- **Callout** (`.callout`): one sentence of context and one action. At most one per page.
- **Skeleton** (`.skeleton`) for loading page content, shaped like what's coming. Spinners only inside buttons.
- **Empty state** (`.empty`): says what belongs here and gives the one action that fills it.

## Writing

- Sentence case. Plain words. Active voice.
- Buttons and menu items start with a verb and name the result.
- Errors say what happened and how to fix it, without apologizing: "Couldn't save the attempt. Check your connection; it will retry."
- Empty states invite an action instead of saying "Nothing here."
- Name things the way you'd say them: "Not reviewed", not "Pending evaluation".
- No exclamation marks, no "successfully".

## Motion

- 120ms for hover and press, 180ms for things appearing. Ease-out.
- Motion only responds to something you did, plus two exceptions: the Listening pulse and loading skeletons.
- Everything respects `prefers-reduced-motion`.

## Accessibility

- Every interactive element is reachable by keyboard and shows the focus ring (`--focus-ring`).
- Icon-only buttons have `aria-label`. Toggles use `aria-pressed`, tabs `aria-selected`, sortable headers `aria-sort`, the current nav item `aria-current`.
- Color is never the only signal: habit checks use ✓ and ✗ icons, histories use filled and empty cells, statuses are words, flags have labels, deltas have signs.
- Click targets are at least 28px tall.

## Don't

- Boxes inside boxes, or a row of identical cards where a list would do.
- Shadows on anything that isn't floating.
- New colors, gradients, or colored backgrounds for emphasis.
- Filled colored pills for categories.
- All-caps labels, letter-spaced eyebrows, decorative icons or emoji.
- Two primary buttons on one screen.
- Raw hex values or pixel sizes in page code.
- Centered body text, or prose wider than 68 characters.

## Adding something new

1. Check the style guide. Most needs are already covered by an existing component or a combination.
2. If not, design it from tokens, add it to `components.css`, and add it with all its states to `styleguide.html`.
3. Then use it on the page.
4. Screenshot the finished page at 1440×900 and compare it with `docs/screens/` and the style guide before calling it done.
