# Accessibility Guidelines

These requirements apply to worker and admin routes and derive from `UX-user-flows.md` section 6 plus the existing UI design system.

## Structure and operation

- Use semantic landmarks, one clear page heading, a logical heading hierarchy, visible labels, and predictable focus order.
- Every action and navigation control works with keyboard and touch. Provide visible focus and ensure sticky navigation, dialogs, and banners do not obscure the focused control.
- Icon-only controls need accessible names and state (for example expanded/collapsed). Decorative icons must not be announced.
- Provide a skip link to the main content; do not require hover, color recognition, or gestures to use a feature.

## Forms and feedback

- Associate labels, help, and errors programmatically. Place specific errors next to fields; after a failed multi-field submit, focus a linked error summary.
- Announce asynchronous loading, submission result, and changing queue/status counts without moving focus unexpectedly. Avoid duplicate live-region announcements.
- Keep entered values when recoverable validation or network errors occur. Disabled and in-progress controls must be both visually and semantically disabled.
- Camera/location permission explanations and failures must be readable and have an actionable route to retry or cancel.

## Visual and responsive presentation

- Meet at least 4.5:1 contrast for normal text and 3:1 for large text and meaningful non-text controls. Measure actual token pairs in both themes if a second theme is introduced.
- Never use color alone for attendance, review, delivery, or payroll status.
- Support text enlargement and browser zoom without clipping, overlap, or loss of actions. Keep mobile body text at least 16px and avoid horizontal page scrolling at the 375px target.
- Maintain practical touch targets (44px high where possible) and spacing between adjacent controls. Tables should become labeled stacked records on narrow screens.
- Respect `prefers-reduced-motion`; motion is supplemental and never the only indication of a state change.

## Privacy and sensitive actions

- Do not expose another worker's photo or private details through worker navigation or focusable elements.
- Do not expose correction tokens in accessible labels, announcements, analytics, or visible page content.
- Confirm high-impact actions with clear, accessible summaries, including recipients before batch email and exceptions before payroll lock.
