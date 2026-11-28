# Workforce Attendance UI Design System

**Status:** Proposed production handoff · 2026-11-28  
**Visual sources:** `ui-reference/layout-reference.png`, `ui-reference/color-reference.png`, `ui/design-system.md`  
**Product/interaction authority:** `final-req.md`, `UX-user-flows.md`, `docs/ux/`

## Direction

Use a calm, work-focused dark workspace with charcoal surfaces, thin borders, rounded cards, and clear dashboard hierarchy. This combines the generous card spacing and grouping in the layout reference with the dark surface and vivid data accents in the color reference. The existing prototype demonstrates the direction only; names, dates, counts, and button behaviors are sample content, not requirements.

Use a consistent component language for workers and admins. Worker screens are mobile-first and action-oriented. Admin screens can show denser queues and payroll summaries on large displays while remaining operable on narrow screens.

## Product and technical status

This is a visual contract for the selected Next.js App Router + TypeScript application. The current prototype is plain HTML/CSS/JavaScript. Use Tailwind CSS with accessible Radix/shadcn patterns and semantic tokens from [`design-tokens.ts`](design-tokens.ts). The token file remains a handoff until it is imported by production components.

## Token source

[`design-tokens.ts`](design-tokens.ts) is the source for proposed color, type, spacing, shape, and motion values. The semantic foreground `#82908B` is brighter than the prototype's old subtle gray to preserve contrast on the dark surfaces. The supplied accent intent is retained. Color contrast figures in [`color-system.md`](color-system.md) are calculated from the proposed token values and must be rechecked in the rendered interface.

## Component principles

- Give each screen one primary action. Use secondary and destructive treatments consistently.
- Pair every status color with a readable text label; do not encode state by color alone.
- Provide clear default, hover, focus-visible, pressed, disabled, loading, success, and error states for interactive controls.
- Preserve stable layout bounds during pressed/focus feedback. Avoid decorative motion; honor reduced-motion preferences.
- Use semantic HTML and accessible primitives for menus, dialogs, selects, and form controls.
- Use visible labels and helper/error text; do not make placeholder text the only label.
- Use a consistent SVG icon family, not emoji or arbitrary Unicode glyphs, for functional icons.
- Never present sample prototype values as actual attendance, wage, location, or payroll data.

See [`component-guidelines.md`](component-guidelines.md), [`responsive-guidelines.md`](responsive-guidelines.md), and [`accessibility-guidelines.md`](../ux/accessibility-guidelines.md).

## Screen coverage

Worker: sign in, registration, email confirmation, account/eligibility status, attendance, history, secure correction form. Admin: overview, registrations, workers, attendance review, missing attendance, correction review, weekly payroll, site, schedule/breaks, wages, audit logs, and System Settings after its scope is defined.

## Open decisions

- Production font delivery/hosting is not selected.
- No logo, brand mark, or external brand assets are supplied; the prototype's “W” mark is illustrative.
- Whether to support a light theme is not decided; this handoff specifies the supplied dark direction only.
