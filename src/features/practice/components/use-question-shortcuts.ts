"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

const key = "certprep.shortcuts";
const changeEvent = "certprep-shortcuts-change";

function readEnabled() {
  try { return localStorage.getItem(key) === "on"; } catch { return false; }
}

function subscribe(notify: () => void) {
  const onStorage = (event: StorageEvent) => { if (event.key === key || event.key === null) notify(); };
  window.addEventListener(changeEvent, notify);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(changeEvent, notify);
    window.removeEventListener("storage", onStorage);
  };
}

/**
 * Whether keyboard shortcuts and their key labels are on. They are off until the learner
 * turns them on in the shortcuts dialog. Being opt-in also satisfies WCAG 2.1.4, which
 * requires single-key shortcuts to be switchable off (they can clash with speech input).
 */
export function useShortcutsEnabled() {
  const enabled = useSyncExternalStore(subscribe, readEnabled, () => false);
  function setEnabled(value: boolean) {
    try {
      if (value) localStorage.setItem(key, "on");
      else localStorage.removeItem(key);
    } catch { /* The choice still applies until reload. */ }
    window.dispatchEvent(new Event(changeEvent));
  }
  return [enabled, setEnabled] as const;
}

/** Keys for the question screen's buttons, shown on the buttons themselves. */
export const shortcutKeys = { advance: "Enter", previous: "P", help: "?" } as const;

export interface QuestionShortcutHandlers {
  /** Choose (single) or toggle (multiple) the option at this zero-based index. */
  choose: (index: number) => void;
  /** Whatever the primary button does now: check, then next (bound to the same key). */
  primary: () => void;
  previous: () => void;
  help: () => void;
}

function typingInto(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) return true;
  return target instanceof HTMLInputElement && !["radio", "checkbox", "button", "submit"].includes(target.type);
}

/** Keyboard shortcuts for the question screen. Enter always works; the rest need `enabled`. Handlers can change every render. */
export function useQuestionShortcuts(enabled: boolean, handlers: QuestionShortcutHandlers) {
  const latest = useRef(handlers);
  useEffect(() => { latest.current = handlers; });

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
      if (typingInto(event.target) || document.querySelector("dialog[open]")) return;
      const run = (action: () => void) => { event.preventDefault(); action(); };
      const handlers = latest.current;

      if (event.key === "Enter") {
        // Enter on a focused button or link already activates it; don't run a second action.
        if ((event.target as HTMLElement | null)?.closest("button, a, summary")) return;
        // Plain Enter always checks / advances; it isn't a single-character key, so it needn't be opt-in.
        if (!event.shiftKey) return run(handlers.primary);
        return enabled ? run(handlers.previous) : undefined;
      }
      if (!enabled) return;
      if (/^[1-9]$/.test(event.key)) return run(() => handlers.choose(Number(event.key) - 1));
      if (event.key === "?" || (event.key === "" && event.code === "Slash" && event.shiftKey)) return run(handlers.help);
      if (event.key.toUpperCase() === shortcutKeys.previous) return run(handlers.previous);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}
