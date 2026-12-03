export function AttendanceWorkerToggle({ name, expanded, controls, onToggle }: {
  name: string;
  expanded: boolean;
  controls: string;
  onToggle: () => void;
}) {
  return <button className="worker-status-heading correction-worker-toggle" type="button"
    aria-expanded={expanded} aria-controls={controls} onClick={onToggle}>
    <svg className="worker-status-chevron" aria-hidden="true" viewBox="0 0 20 20" fill="none">
      <path d="m5 7.5 5 5 5-5" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" />
    </svg>
    <span>{name}</span>
  </button>;
}
