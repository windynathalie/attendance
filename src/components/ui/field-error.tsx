type FieldErrorProps = {
  id: string;
  message: string;
};

export function FieldError({ id, message }: FieldErrorProps) {
  return (
    <p className="field-error" id={id} role="alert">
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
        <circle cx="10" cy="10" r="7.25" stroke="currentColor" strokeWidth="1.5" />
        <path d="M10 6.5v4m0 2.75h.01" stroke="currentColor" strokeLinecap="round" strokeWidth="1.7" />
      </svg>
      <span>{message}</span>
    </p>
  );
}
