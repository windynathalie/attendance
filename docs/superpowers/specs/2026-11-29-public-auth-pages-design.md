# Public and Authentication Pages Design

## Intent

Make the landing, sign-in choice, sign-in, registration, and password recovery screens easy to scan while retaining the existing authentication and approval flow.

## Approaches

- Keep the existing layout and tune spacing/copy only. Lowest change, but leaves the current two-column auth experience and inconsistent emphasis largely intact.
- Establish one simple public-page visual system and apply it to the landing and auth pages. Reuse existing brand and admin design tokens/components where appropriate. Recommended: it improves consistency without changing the auth architecture.
- Introduce a new component library or visual theme. More flexibility, but adds dependencies and moves away from the existing admin UI.

## Design

- Keep the current dark palette, typography, buttons, focus treatment, and brand mark already shared with Administrator pages.
- Do not render a landing-page header. Center the hero content horizontally and vertically; place the existing logo above the visible `WORKFORCE ATTENDANCE` name, styled like the existing uppercase eyebrow. Preserve the mark's proportions and clear space, render its dark backdrop transparently, and mark the decorative image appropriately for assistive technology.
- Keep the first screen minimal: a brief site overview and only two actions, Sign In and Register.
- Route Sign In to a choice screen with Worker and Admin options. Keep their actual sign-in forms on their existing routes.
- Keep the sign-in choice screen free of a header, footer, and secondary information panel. Center the single account-choice panel horizontally and vertically. Reuse the administrator floating quick-access component, with Homepage, Register, Back, and Close actions; Back uses browser history and falls back to Homepage when no prior entry exists.
- Simplify the Forgot Password request page to one centered form panel without a header, footer, or secondary panel. Include concise three-step instructions in the panel and keep the privacy-safe confirmation explanation. Its floating navigation offers Homepage, Register, Sign In, Back, and Close.
- Reuse the shared `AuthForm` for Worker, Admin, and password recovery, with recovery available from both sign-in forms.
- Use a compact, readable auth layout with visible field labels, clear inline status, useful password recovery, and a brief explanation of approval steps.
- Reuse the existing `BrandMark` and existing CSS primitives; extract only a genuinely repeated public header/form element if needed.
- Preserve the server actions, destinations, confirmation notices, error handling, reset paths, and registration requirements.
- Keep layouts responsive, keyboard accessible, and aligned with existing reduced-motion and focus behavior.

## Scope and constraints

Change only the landing page, sign-in choice, worker/admin login, registration, password recovery presentation, and directly related shared styles/components. Keep other auth modes and Administrator behavior working. Preserve all pre-existing local changes in the target checkout. No new dependencies.

## Success criteria

The landing page has only two actions and a brief overview; the sign-in choice clearly separates Worker and Admin; auth and recovery screens share styling and existing behavior.
