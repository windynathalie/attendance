# Typography

## Font family

Use Plus Jakarta Sans with a system fallback (`"Segoe UI", Arial, sans-serif`), following the existing prototype. Font hosting is undecided; if a web font is used, provide a local/system fallback, use `font-display: swap`, and load only needed weights.

Use tabular numerals for hours, Rupiah, dates, queue counts, and table values so figures do not jump as they update. A monospaced face may be used for opaque IDs and technical timestamps, not general copy.

## Proposed scale

| Role | Size | Weight | Line height |
|---|---:|---:|---:|
| Metadata | 12px | 400–500 | 1.35 |
| Compact label | 14px | 500 | 1.4 |
| Body/control | 16px | 400 | 1.5 |
| Small section title | 18px | 600 | 1.3 |
| Card title | 20px | 600 | 1.3 |
| Page title | 30px | 700 | 1.25 |
| Key metric | 36px | 700 | 1.2 |

Metadata at 12px is reserved for supporting information; essential instructions, field labels, statuses, and actions remain at least 14px, with mobile body copy at least 16px. Allow zoom and text enlargement without truncating actions. Prefer natural wrapping; use a readable line length of about 60–75 characters on wide screens and 35–60 on phones.

## Content hierarchy

Use one page heading, then section and card headings in logical order. Make status, work date, and attendance action easy to scan before secondary context. Avoid all-caps long labels, tightly tracked body copy, and relying on font weight alone to establish hierarchy.
