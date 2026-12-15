# Trainer design system — Primer-aligned

Trainer shares the visual language of Tasker and Budget: dense, functional
Primer-style surfaces built from 1px borders and subtle surface contrast rather
than shadows. Light and dark themes are driven by custom properties in
`src/styles.css`.

## Palette

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| Surface | `#ffffff` | `#0d1117` | Canvas and workspace |
| Surface subtle | `#f6f8fa` | `#161b22` | Rail, top bar, quiet fills |
| Surface raised | `#ffffff` | `#161b22` | Cards, dialogs, sheets |
| Surface variant | `#eaeef2` | `#21262d` | Hover and active navigation |
| On surface | `#24292f` | `#c9d1d9` | Primary text |
| Muted | `#57606a` | `#8b949e` | Secondary text |
| Border | `#d0d7de` | `#30363d` | Dividers and control outlines |
| Primary | `#1f883d` | `#1f883d` | Filled primary actions |
| Accent | `#0969da` | `#58a6ff` | Links, focus and active emphasis |
| Success | `#1a7f37` | `#3fb950` | Completed |
| Warning | `#9a6700` | `#d29922` | Plan pending / partial |
| Danger | `#cf222e` | `#f85149` | Skipped and errors |

Semantic tokens cover status: `--success` (completed), `--warning` (plan
pending), `--danger` (skipped/error) and `--rest` (rest days). Status is never
conveyed by colour alone.

## Typography

- Sans: `Mona Sans, -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif`.
- Mono: `SF Mono, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`.
- Body: `14px`, weight 400.
- View title: `1.5rem`, weight 600; mobile `1.25rem`.
- Weights, reps, volume and PRs use tabular numerals.

## Shape and spacing

- Radii: `4px` small, `6px` medium/large.
- Spacing: `8px` small, `16px` medium, `24px` large.
- Elevation comes from borders and surface contrast; no fuzzy shadows on cards.

## Shell

- Desktop: top bar plus left rail with Today, Routine, Progress, History and
  Settings. The rail collapses to icons below `1100px`.
- Mobile: bottom tab bar with Today, Routine, Progress and More. More opens a
  bottom sheet containing History, Settings and About.
- One primary action per state. No floating action button.
- Desktop controls are compact (`32px`); on mobile touch targets are at least
  `44×44px`, and chrome respects safe areas.
- Charts are pure accessible SVG with a table fallback.
- `prefers-reduced-motion` is respected throughout.
