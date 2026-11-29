import type { ReactNode } from "react";

export default function FormField({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
}) {
  const errorId = `${id}-error`;
  return (
    <div className="formField">
      <label htmlFor={id}>{label}</label>
      {children}
      {error && <p className="fieldError" id={errorId} role="alert">{error}</p>}
    </div>
  );
}
