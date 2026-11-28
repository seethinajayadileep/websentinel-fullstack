"use client";

import { useState } from "react";
import { Info } from "lucide-react";

export function InfoTip({ label, children }: { label: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);

  return (
    <span className="inline-flex flex-col items-start">
      <button
        type="button"
        aria-expanded={open}
        aria-label={label}
        onClick={() => setOpen((value) => !value)}
        className="grid h-5 w-5 place-items-center rounded-full border border-line text-faint outline-none transition-colors hover:border-line-strong hover:text-ink focus-visible:border-ink focus-visible:text-ink"
      >
        <Info className="h-3 w-3" strokeWidth={1.75} />
      </button>
      {open && <span className="mt-1.5 max-w-xs text-[12px] leading-relaxed text-muted">{children}</span>}
    </span>
  );
}
