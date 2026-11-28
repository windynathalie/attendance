# Component Guidelines

## Actions

- **Primary button:** one per screen or focused decision step; filled cyan with dark foreground. Use for the next required action.
- **Secondary button:** neutral surface/border for reversible supporting actions.
- **Destructive button:** red semantic treatment and clear label; add an explicit confirmation for high-impact decisions such as payroll lock or email batch send.
- **Quiet action/link:** text or low-emphasis button for navigation and cancel actions.
- Every control has default, hover, focus-visible, pressed, disabled, loading, and error/success feedback where applicable. Async actions prevent accidental duplicate submission and communicate progress.

## Status and data

- Status badge always contains readable text and may include a semantic icon. It must remain understandable without color.
- Use separate labels for **In progress**, **Pending review**, **Approved**, **Rejected**, **Forgotten**, and **Correction pending**. Do not collapse them into a generic “complete” state.
- Metric cards label the measure, unit, date range, and status scope. Keep active worker count distinct from unique attendees.
- Charts require a title, time period, visible legend, and a non-color distinction for series. Provide a text/table alternative for critical numbers.
- Use explicit empty states, loading skeletons for longer waits, recoverable error messages, and confirmed success states. A queued email is not a delivered email; a submitted attendance action is not an approval.

## Forms and review surfaces

- Use persistent visible labels, associated helper/error text, and field-level validation. On multi-field failure, show and focus a linked error summary.
- Keep safe entered values after validation or network failure. Do not reveal account existence on password recovery.
- Camera/location flow explains purpose before permission prompt, separates capture and location steps, allows retry/cancel, and does not expose a gallery picker.
- Admin review presents source evidence and validation facts together. Rejection requires a reason for attendance/corrections; registration rejection reason policy remains open.
- Confirmation dialogs state exactly what will happen and its impact. Missing-attendance dashboard view alone never sends mail.

## Navigation and overlays

- Use labeled navigation with a clear current item. Icon-only controls require accessible names and expanded/selected state.
- Use dialog/menu primitives with correct keyboard behavior, focus containment where appropriate, Escape/cancel path, and focus return to the trigger.
- Keep focus visible and unobscured by sticky bars, drawers, banners, or dialogs.
- Use a single consistent SVG icon style. Emoji and arbitrary Unicode symbols are not production icons.
