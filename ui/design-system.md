# Workforce Attendance — UI Design System

**Version:** 1.0 · **Source:** supplied `ui-reference/` images and product flows in `UX-user-flows.md`.

## Visual direction

Use the layout reference’s rounded cards and clear dashboard hierarchy with the color reference’s near-black workspace, charcoal surfaces, fine borders, and vivid data accents. Keep the interface calm and work-focused. Color indicates status or emphasis; every status also has text. Share the same component language across worker and admin experiences.

## Component library

**Production recommendation:** shadcn/ui (Radix UI primitives) + Tailwind CSS in a React/TypeScript application. Customize copied components rather than shipping generic blocks unchanged. Use Radix semantics for dialogs, menus, tabs, selects, and other complex interactions.

**Preview implementation:** semantic HTML, CSS custom properties, and small JavaScript helpers. This keeps the prototype directly openable without a package install. It demonstrates component appearance and responsive behavior, but has no service integration.

## Color tokens

Values are sampled/estimated from the supplied color reference and tuned for legibility.

| Token | Value | Use |
|---|---|---|
| `--bg` | `#090D0C` | Main application background |
| `--sidebar` | `#060908` | Navigation rail |
| `--surface` | `#101615` | Cards, panels, table surfaces |
| `--raised` | `#171E1C` | Hover, selected, nested panel |
| `--border` | `#26302D` | Dividers and card outlines |
| `--text` | `#F2F5F4` | Primary text |
| `--muted` | `#A3AEAA` | Supporting text |
| `--subtle` | `#75817C` | Metadata and low-priority labels |
| `--cyan` | `#38BDF8` | Primary interaction and informational data |
| `--green` | `#22C987` | Approved, active, complete |
| `--amber` | `#F4B740` | Pending, warning, attention |
| `--red` | `#F87171` | Rejected, destructive, failed |
| `--blue` | `#6285FF` | Secondary data series |
| `--magenta` | `#E84BAA` | Distinct chart series only |

Avoid muted foregrounds for essential information. Verify text contrast in production; do not rely on color alone for statuses or chart series.

## Typography

- **Family:** Plus Jakarta Sans; fallback `"Segoe UI", Arial, sans-serif`.
- **Data figures:** tabular numerals; optionally use `ui-monospace` for IDs and timestamps.
- **Scale:** 12 metadata, 14 compact labels, 16 body, 18–20 card titles, 24–30 page titles, 32–40 key actions/metrics.
- **Weights:** 400 body, 500 labels, 600 card and section titles, 700 page titles and key metrics.
- **Line height:** 1.5 body; 1.2–1.3 headings. Keep long copy to a readable measure.
- **Mobile:** body copy remains at least 16px; controls support text enlargement without clipping.

## Shape, spacing, and elevation

- Spacing follows a 4px base with common increments of 8, 12, 16, 24, and 32px.
- Cards use 14–18px corner radii; buttons and inputs use 10–12px radii; pills are fully rounded.
- Prefer one-pixel borders and subtle surface changes over heavy shadows.
- Touch targets should be at least 44px high where practical, with adequate separation.
- Use visible focus rings, clear hover/pressed/disabled states, and avoid layout-shifting effects.

## Responsive behavior

- Start at 375px, then enhance at 768px and 1100px.
- Worker pages prioritize the attendance action and use compact bottom navigation on small screens.
- Admin pages use a collapsible sidebar on narrow screens and a persistent sidebar on larger screens.
- Metric grids collapse to one column on small phones and two or more columns as space allows.
- Tables become stacked, labeled rows on narrow screens; avoid horizontal page scrolling.
- Respect `prefers-reduced-motion`; keep essential state feedback available without animation.

## Accessibility and interaction

- Semantic headings, landmarks, labels, buttons, and links; keyboard-operable navigation and dialogs.
- Visible focus; accessible names for icon controls; status text and icons in addition to color.
- Form errors appear next to fields and are announced; multi-error forms can include a focusable linked summary.
- Loading, success, empty, and failure states explain what happened and how to continue.
- Avoid hover-only controls and keep focus visible around sticky headers or navigation.

## Screen inventory

Worker: Sign in, Register, Email confirmation, Attendance, Attendance history, Correction form.  
Admin: Overview, Registrations, Workers, Attendance review, Missing attendance, Corrections, Weekly payroll, Site settings, Schedule settings, Wage settings, Audit log.
