"use client";

import { useRef } from "react";
import { buttonClass } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog-close";

/** Opens a sample dialog so the overlay can be checked in both themes. */
export function DialogDemo() {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button type="button" className={buttonClass("secondary")} onClick={() => dialog.current?.showModal()}>Open sample dialog</button>
    <dialog ref={dialog} className="dialog" aria-labelledby="demo-dialog-title">
      <div className="dialog-header">
        <h2 id="demo-dialog-title">Sample dialog</h2>
        <DialogClose />
      </div>
      <p className="subtitle" style={{ marginBlockStart: 0 }}>The page behind is blurred and darkened with a vignette: lightest behind the dialog, strongest at the screen edges.</p>
    </dialog>
  </>;
}
