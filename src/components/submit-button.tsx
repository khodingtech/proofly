"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { ProoflyLoader } from "./ProoflyLoader";

/**
 * Submit button that shows the Proofly loader and disables itself while the
 * parent form's action is pending.
 */
export function SubmitButton({
  children,
  pendingLabel = "Working…",
  className = "btn-primary",
  name,
  value,
  disabled = false,
}: {
  children: ReactNode;
  pendingLabel?: string;
  className?: string;
  name?: string;
  value?: string;
  disabled?: boolean;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      type="submit"
      name={name}
      value={value}
      disabled={disabled || pending}
      aria-busy={pending}
      className={className}
    >
      {pending ? (
        <>
          <ProoflyLoader inline />
          <span>{pendingLabel}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
}
