# Color System

## Proposed palette

The palette follows the supplied color reference and existing `ui/design-system.md`. Semantic mapping below is a design proposal; verify against the rendered production surface and theme.

| Token | Value | Role |
|---|---|---|
| Canvas | `#090D0C` | App background |
| Navigation | `#060908` | Sidebar/navigation surface |
| Surface | `#101615` | Cards, tables, forms |
| Raised | `#171E1C` | Selected or nested surfaces |
| Border | `#26302D` | Card outlines and dividers |
| Text | `#F2F5F4` | Primary copy |
| Text muted | `#A3AEAA` | Supporting copy |
| Text subtle | `#82908B` | Low-priority metadata; proposed brighter than prototype token |
| Primary/info | `#38BDF8` | Primary action, links, information |
| Positive | `#22C987` | Approved, active, complete |
| Warning | `#F4B740` | Pending, attention |
| Negative | `#F87171` | Rejected, failed, destructive |
| Chart blue | `#6285FF` | Secondary data series |
| Chart magenta | `#E84BAA` | Additional data series only |

## Contrast checks

Calculated WCAG contrast ratios (rounded to two decimals) for proposed normal-size text/icon color pairs:

| Foreground on `#101615` surface | Ratio | Use |
|---|---:|---|
| `#F2F5F4` | 16.68:1 | Primary text |
| `#A3AEAA` | 8.01:1 | Supporting text |
| `#82908B` | 5.50:1 | Subtle metadata |
| `#38BDF8` | 8.54:1 | Link/info text or icon |
| `#22C987` | 8.52:1 | Positive text or icon |
| `#F4B740` | 10.19:1 | Warning text or icon |
| `#F87171` | 6.62:1 | Negative text or icon |
| `#6285FF` | 5.51:1 | Chart label when paired with text/shape |
| `#E84BAA` | 5.24:1 | Chart label when paired with text/shape |

The proposed primary button uses `#38BDF8` with `#090D0C` foreground text (9.12:1). Non-text boundaries and focus indicators must remain visually distinguishable; do not assume text contrast alone proves a control is accessible. The status colors are never the only status cue: pair with text and a suitable icon or shape.

Ratios use the WCAG relative luminance method. Recompute if values, opacity, gradients, overlay, or theme change. Avoid opacity-based muted text because it changes the actual composite contrast.

## State and chart use

- Pending is amber; it must not be styled as approval.
- Approved/active is green with visible “Approved”/“Active” text.
- Rejection, failure, and destructive actions use red, with explicit wording and confirmation when high impact.
- Informational or primary actions use cyan; do not use it as a success state.
- Chart series use distinct labels, legends, and shapes/patterns where practical; preserve meaning for color-vision differences and grayscale output.
- Use a semantic token instead of raw color values in production components.
