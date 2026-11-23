"use client";

import { useId, useState } from "react";

/**
 * An (i) button with a short tooltip. It shows on hover and keyboard focus, and a tap or click toggles it
 * (for touch screens). Escape or moving focus away hides it. Screen readers read the text as the button's description.
 */
export function InfoTip({ label, children }: { label: string; children: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return <span className="info-tip" data-open={open || undefined}>
    <button type="button" className="info-tip-button" aria-label={label} aria-describedby={id}
      onClick={() => setOpen(value => !value)} onBlur={() => setOpen(false)}
      onKeyDown={event => { if (event.key === "Escape" && open) { event.stopPropagation(); setOpen(false); } }}>
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
        <circle cx="8" cy="8" r="6.5" /><path d="M8 7.25V11" /><circle cx="8" cy="4.9" r=".2" fill="currentColor" strokeWidth="1.2" />
      </svg>
    </button>
    <span role="tooltip" id={id} className="info-tip-text">{children}</span>
  </span>;
}
