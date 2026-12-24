# Nearby Deals design system

The customer app (`/nearby`) uses one set of sizes, corners, shadows and motion. They are defined once, at the end of
`app/globals.css`, under `.nb-i18n`. Use the names; do not invent a new radius or shadow for one screen.

| What | Name | Value |
|---|---|---|
| Corner: photo, small tile, input | `--nb-r-photo` / `.nb-photo` | 14 px |
| Corner: product card, row, panel | `--nb-r-card` / `.nb-card` | 20 px |
| Corner: shop card, sheet, hero | `--nb-r-panel` / `.nb-card-panel` | 28 px |
| Corner: filter, tag | `.nb-pill` | fully round |
| Shadow: resting | `--nb-sh-1` | soft, small |
| Shadow: raised (hover) | `--nb-sh-2` | |
| Shadow: floating (pop-ups) | `--nb-sh-3` | |
| Type: section title | `.nb-t-title` | 19 px (24 px on desktop), bold |
| Type: shop name | `.nb-t-head` | 17 px, extra bold |
| Type: card title | `.nb-t-card` | 15 px (16 px), bold |
| Type: body | `.nb-t-body` | 14 px |
| Type: small print | `.nb-t-meta` | 12 px, grey |
| Motion | `--nb-fast / --nb-base / --nb-slow` | 150 / 250 / 320 ms; nothing moves longer except a loading shimmer |

Spacing uses Tailwind's 4-pixel steps: `gap-2` (8) inside a card, `gap-3` (12) between cards, `space-y-6` (24) between sections,
`px-4` page margin. Tap targets are at least 44 px (`.nb-hit` widens a small button's tap area without changing how it looks).

Colour roles: green (`--nb-accent`) for actions and focus, amber for warnings and "ending", red for "closed" and errors, stone
for text and lines. Big numbers on a price are `tabular-nums`.

Motion rules: every animation is under 320 ms and switches off for people who asked for less motion
(`prefers-reduced-motion`). Skeletons (`.nb-sk`) have the shape of the real card, never plain boxes.

Moving between pages uses the browser's View Transitions (components/NbNav.jsx, mounted in app/nearby/layout.jsx): a link going deeper
carries `data-nav="forward"`, a link going back carries `data-nav="back"`; the old page eases out and the new one in (the top bar stays
put). Browsers without the feature, and people who asked for less motion, just get the normal page change. (Next's own
`transitionTypes` / `<ViewTransition>` route was tried first; it did not start a transition in testing on this version, so the browser API is used directly.)
