"use client";

import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";
import { CheckIcon } from "@/components/Icons";

export default function SubmitButton({
  children,
  className = "btn primary",
  style,
  pendingText = "Saving...",
  doneText,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  pendingText?: string;
  /** Shown briefly after the action finishes and the button is still on screen. */
  doneText?: string;
}) {
  const { pending } = useFormStatus();
  const [done, setDone] = useState(false);
  const was = useRef(false);

  useEffect(() => {
    if (was.current && !pending && doneText) {
      setDone(true);
      const t = setTimeout(() => setDone(false), 1800);
      was.current = pending;
      return () => clearTimeout(t);
    }
    was.current = pending;
  }, [pending, doneText]);

  return (
    <button type="submit" className={className} style={style} disabled={pending} aria-live="polite">
      {pending ? (
        pendingText
      ) : done ? (
        <span className="saved">
          <CheckIcon /> {doneText}
        </span>
      ) : (
        children
      )}
    </button>
  );
}
