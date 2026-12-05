# Solve Log

Personal interview-practice app: problems, timed attempts with voice transcripts, and Claude reviews through an MCP connector. Plain HTML, CSS and JavaScript on GitHub Pages, data in Firebase.

- Product and data design: `docs/DESIGN.md`
- How Claude grades attempts: `docs/rubric.md`
- How the app looks: `docs/design-system.md`

## Code layout

- `index.html`: app shell; loads `styles/`, `assets/icons.js` and `js/main.js` (ES modules, no build step)
- `js/main.js`: sign-in gate, routes, sidebar shell
- `js/router.js`: hash routes (`#/problems/:id/solve`)
- `js/firebase.js`, `js/config.js`: Firebase setup and public settings
- `js/ui/`: `dom.js` (escaping `html` template), `components.js` (renderers for style guide components), `toast.js`
- `js/pages/`: one module per page; each exports `render(params, query, user)` returning `{ title, content, layout?, mount? }`
- `styles/app.css`: layout only (shell, page containers, grids)
- `legacy/`: the previous version of the site, kept for reference
- Preview without sign-in or data: open `index.html?preview` from a local file or localhost

## UI rules

Before writing or changing any UI:

1. Read `docs/design-system.md`.
2. Build only from classes in `styles/components.css` and values in `styles/tokens.css`. No raw hex colors or pixel values in page code.
3. If a component you need doesn't exist, add it to `components.css` and to `styleguide.html` with all its states, then use it.
4. After changing a page, screenshot it at 1440×900 and compare it with the matching image in `docs/screens/` and with `styleguide.html`. Fix differences before finishing.

The rules most often broken: no boxes inside boxes, color only where it carries a meaning from the design system, one primary button per screen, sentence case, no emoji.

## Working on this repo

- Work on a branch; `main` is what's live.
- Don't give the owner solutions to practice problems unless he asks.
