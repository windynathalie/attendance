# Responsive Guidelines

## Breakpoints

Proposed starting points from the existing design system:

| Width | Behavior |
|---|---|
| 375px and up | Phone-first baseline; single-column worker content; labeled bottom navigation; one-column metrics; stacked queue records |
| 768px and up | Tablet layout; admin navigation may become a compact rail/drawer; metrics and detail panels may use two columns |
| 1100px and up | Desktop admin layout; persistent labeled sidebar and denser data tables; use a bounded content width |

Treat breakpoints as content-driven, not device categories. Support orientation changes, browser zoom, and larger text. Never disable zoom.

## Behavior by feature

- **Worker attendance:** prioritize account status, current-day state, and next eligible action. Keep the primary action reachable without hiding permission/privacy guidance.
- **Worker history:** turn rows into readable, labeled cards on narrow widths; preserve work date, status, and time distinctions.
- **Admin queues:** filters may wrap or collapse behind a labeled disclosure. Keep selected filters and list position when returning from a detail view.
- **Payroll:** keep category, hours, and wage relationships clear. At narrow sizes, use labeled worker/day details and avoid dense miniature columns.
- **Settings:** stack fields vertically on small screens; keep units, effective date, and impact copy adjacent to the value.
- **Tables:** no page-level horizontal scrolling. If a genuinely wide data comparison requires scrolling, keep it inside a labeled, keyboard-scrollable region and provide an alternative way to inspect row details.

## Motion and rendering

- Respect `prefers-reduced-motion`; state changes must remain clear without animation.
- Prefer opacity/transform for short feedback; do not animate dimensions in ways that move nearby controls.
- Reserve space for async media and counts to prevent layout shift. Lazy-load noncritical images and preserve intrinsic dimensions.
- Do not put essential information behind hover or animation.
