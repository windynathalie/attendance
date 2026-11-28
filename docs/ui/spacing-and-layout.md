# Spacing and Layout

## Grid and rhythm

Use a 4px base spacing unit, with common increments of 8, 12, 16, 24, and 32px. Keep section spacing visibly larger than within-card spacing. Use 14–18px card radii, 10–12px control radii, and subtle borders rather than heavy shadows.

## Admin layout

- Wide screens: labeled persistent sidebar, top context bar, and content area with a readable maximum width. Dashboard metrics may use a 4-column grid when content fits.
- Medium screens: compact/collapsible sidebar and 2-column metric and panel grids.
- Narrow screens: one-column content, labeled menu control, and cards with clear section boundaries. Do not make queue actions depend on hover.
- Keep filters, queue context, and the return path apparent on record detail. Preserve the filter/list state when returning.
- Use tables on wide screens when comparison benefits from columns. On small screens, render labeled stacked records rather than forcing page-level horizontal scroll.

## Worker layout

- Center a readable content column with a clear Today status and one primary attendance action.
- Show only the next eligible clock action and relevant guidance above secondary content.
- Use a bottom navigation with three labeled destinations (Today, History, Account) on narrow screens; account for safe area and reserve scroll space below it.
- Keep sign-in, registration, and correction forms narrow enough to read and operate without side-by-side crowding.

## Content and controls

- Keep long paragraphs within 60–75 characters per line on wide displays.
- Do not hide necessary details in hover-only tooltips; use disclosure controls that work with keyboard and touch.
- Controls should generally be at least 44px tall, with comfortable spacing. WCAG 2.2's 24px pointer target minimum is a floor, not a target for primary touch controls.
- Use consistent alignment for date/time and Rupiah columns. Do not shrink text to force a wide table to fit.
