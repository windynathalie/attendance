# Workforce Attendance UI Preview

Open `index.html` to preview the screens. The preview uses local HTML, CSS, and JavaScript and has no build step or package installation.

## Design references

- `../ui-reference/layout-reference.png`: dashboard composition, rounded cards, clear hierarchy, and generous spacing.
- `../ui-reference/color-reference.png`: dark charcoal surfaces, restrained borders, and bright status accents.

Typography uses **Plus Jakarta Sans**, a rounded modern sans-serif close to the sample, with system fallbacks.

## Production component library recommendation

For a production React app, use **shadcn/ui with Radix UI primitives and Tailwind CSS**. Keep components in the codebase and customize them with the tokens in `design-system.md`. This dependency-free preview can be opened directly without a package manager.

## Contents

- `design-system.md` — palette, typography, layout, and responsive standards.
- `components/index.html` — reusable component catalog; each pattern also has a standalone preview file.
- `pages/` — individually openable, responsive worker and admin previews.
- `styles.css`, `app.js` — shared presentation and rendering.

The preview uses sample data only. Authentication, camera/GPS capture, email, and payroll actions are visual prototypes and do not connect to services.
