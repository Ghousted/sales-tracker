"use client";

import { useFormStatus } from "react-dom";

export default function SubmitButton({
  children,
  className = "btn primary",
  style,
  pendingText = "Saving...",
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  pendingText?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} style={style} disabled={pending}>
      {pending ? pendingText : children}
    </button>
  );
}
