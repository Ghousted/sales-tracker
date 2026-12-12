"use client";

import { useState } from "react";
import { CheckIcon } from "@/components/Icons";

export default function CopyButton({ text, className = "btn small" }: { text: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className={className}
      aria-live="polite"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? (
        <span className="saved">
          <CheckIcon size={14} /> Copied
        </span>
      ) : (
        "Copy"
      )}
    </button>
  );
}
