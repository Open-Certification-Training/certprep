"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { buttonClass } from "@/components/ui/button";
import { DialogClose } from "@/components/ui/dialog-close";
import { useAccount } from "@/features/account/account-provider";
import { accountApi } from "@/lib/account/client";
import { homeHref } from "@/lib/routes";
import { clearLocalData } from "@/lib/storage/local-data";
import { shortcutKeys, useShortcutsEnabled } from "@/features/practice/components/use-question-shortcuts";
import { LogoMark } from "./brand/logo";
import { ThemePicker } from "./theme-picker";

export type Section = "account" | "appearance" | "shortcuts" | "about";
const buildId = process.env.NEXT_PUBLIC_BUILD_ID || "dev";
const SettingsContext = createContext<{ open: (section?: Section) => void } | null>(null);

/** Hosts the settings dialog for a page. Any descendant can open it with `useSettings().open()`, optionally at a section. */
export function SettingsProvider({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [section, setSection] = useState<Section>("account");
  const open = useCallback((next?: Section) => {
    if (next) setSection(next);
    dialog.current?.showModal();
  }, []);
  const value = useMemo(() => ({ open }), [open]);
  return <SettingsContext.Provider value={value}>
    {children}
    <SettingsDialog ref={dialog} section={section} onSection={setSection} />
  </SettingsContext.Provider>;
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) throw new Error("SettingsProvider is required.");
  return context;
}

/** The header's gear button. */
export function SettingsButton() {
  const { open } = useSettings();
  return <button type="button" className="settings-button" aria-haspopup="dialog" aria-label="Settings" title="Settings" onClick={() => open()}>
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </svg>
  </button>;
}

const sections: { id: Section; label: string; icon: ReactNode }[] = [
  { id: "account", label: "Account", icon: <><circle cx="12" cy="8" r="4" /><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" /></> },
  { id: "appearance", label: "Appearance", icon: <><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17Z" fill="currentColor" /></> },
  { id: "shortcuts", label: "Keyboard shortcuts", icon: <><rect x="2.5" y="6" width="19" height="12" rx="2" /><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M7.5 14h9" /></> },
  { id: "about", label: "About", icon: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 7.75h.01" /></> },
];

/** Settings: a list of sections on the left (a row of tabs on narrow screens) and the chosen section on the right. */
function SettingsDialog({ ref, section, onSection }: { ref: React.Ref<HTMLDialogElement>; section: Section; onSection: (section: Section) => void }) {
  const id = useId();
  const tab = (value: Section) => `${id}-tab-${value}`;
  const panel = (value: Section) => `${id}-panel-${value}`;

  // Arrow keys move between visible tabs (shortcuts is hidden on touch-only screens).
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const keys: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    const tabs = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("[role=tab]")].filter(item => item.offsetParent !== null);
    const index = tabs.indexOf(document.activeElement as HTMLButtonElement);
    let next: HTMLButtonElement | undefined;
    if (event.key in keys) next = tabs[(index + keys[event.key] + tabs.length) % tabs.length];
    else if (event.key === "Home") next = tabs[0];
    else if (event.key === "End") next = tabs.at(-1);
    if (!next) return;
    event.preventDefault();
    next.focus(); next.click();
  }

  return <dialog ref={ref} className="dialog settings-dialog" aria-labelledby={`${id}-title`}>
    <div className="dialog-header">
      <h2 id={`${id}-title`}>Settings</h2>
      <DialogClose label="Close settings" />
    </div>
    <div className="settings-layout">
      <div className="settings-nav" role="tablist" aria-orientation="vertical" aria-label="Settings sections" onKeyDown={onKeyDown}>
        {sections.map(item => <button key={item.id} type="button" role="tab" id={tab(item.id)} data-section={item.id}
          aria-selected={section === item.id} aria-controls={panel(item.id)} tabIndex={section === item.id ? 0 : -1} onClick={() => onSection(item.id)}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{item.icon}</svg>
          {item.label}
        </button>)}
      </div>
      {sections.map(item => <section key={item.id} className="settings-section" role="tabpanel" id={panel(item.id)} data-section={item.id}
        aria-labelledby={tab(item.id)} hidden={section !== item.id}>
        <h3>{item.label}</h3>
        {item.id === "account" ? <AccountSettings /> : item.id === "appearance" ? <AppearanceSettings /> : item.id === "shortcuts" ? <ShortcutSettings /> : <AboutSettings />}
      </section>)}
    </div>
  </dialog>;
}

/** Where progress is kept, and the way to an account. Links close the dialog as they navigate. */
function AccountSettings() {
  const account = useAccount();
  const profile = account.profile.profile;
  const close = (event: React.MouseEvent) => event.currentTarget.closest("dialog")?.close();
  const sync = account.sync.state === "syncing" ? "Syncing…" : account.sync.state === "synced" ? "Your progress is synced across your devices." : account.sync.state === "error" ? account.sync.message : "Your progress syncs across your devices.";

  if (account.status === "loading") return <p className="settings-hint">Checking your account…</p>;
  return <>
    <div className="settings-card">
      <span className="settings-card-icon" data-state={account.status === "signed-in" ? "synced" : "local"} aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
          {account.status === "signed-in" ? <path d="M7 18a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.5 1.5A3.75 3.75 0 0 1 17.5 18Z" /> : <><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></>}
        </svg>
      </span>
      <div>
        {account.status === "signed-in"
          ? <><strong>Signed in as {account.user?.email}</strong><p className="settings-hint" role="status">{sync}</p></>
          : <><strong>Saved in this browser</strong><p className="settings-hint">Your progress stays on this device. Create a free account to keep it across devices; everything saved here is added to it.</p></>}
      </div>
    </div>
    {account.status === "unavailable" && <p className="callout callout-notice">Accounts are unavailable right now. Your progress is still saved in this browser.</p>}
    <div className="settings-actions">
      {account.status === "signed-in"
        ? <>
          <Link className={buttonClass("secondary")} href="/account/" onClick={close}>Manage account</Link>
          <button type="button" className={buttonClass("text")} onClick={() => void account.signOut()}>Sign out</button>
        </>
        : account.status !== "unavailable" && <Link className={buttonClass("primary")} href="/account/" onClick={close}>{profile?.accountChoice === "account" ? "Sign in" : "Create account or sign in"}</Link>}
    </div>
    {profile && <div className="settings-row">
      <span><strong>Profile</strong><small>{profile.name || "No name set"}</small></span>
      <Link className={buttonClass("text")} href="/account/#profile" onClick={close}>Edit profile</Link>
    </div>}
    <DeleteLocalData />
  </>;
}

/**
 * Removes the learner's profile, progress and history from this browser, then reloads at the start.
 * A signed-in learner is signed out first; otherwise the next sync would bring everything back.
 */
function DeleteLocalData() {
  const account = useAccount();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signedIn = account.status === "signed-in";

  async function remove() {
    setBusy(true); setError(null);
    try {
      if (signedIn) { await accountApi.signout(); account.signedOut(); }
    } catch {
      setError("You couldn’t be signed out, so nothing was deleted. Try again."); setBusy(false);
      return;
    }
    try {
      clearLocalData(window.localStorage);
      // A full reload so every open view starts from empty storage.
      window.location.assign(homeHref());
    } catch {
      setError("This browser’s data couldn’t be deleted. Check your browser’s storage settings and try again."); setBusy(false);
    }
  }

  return <div className="settings-row settings-row-wrap">
    <span>
      <strong>Data in this browser</strong>
      <small>{signedIn
        ? "Signs you out and removes your profile, progress and history from this browser. Your account keeps its synced copy."
        : "Removes your profile, progress and history from this browser. This can’t be undone."}</small>
    </span>
    {!confirming
      ? <button type="button" className={buttonClass("danger")} onClick={() => setConfirming(true)}>Delete browser data…</button>
      : <div className="settings-actions">
        <button type="button" className={buttonClass("danger")} disabled={busy} onClick={() => void remove()}>{busy ? "Deleting…" : "Delete permanently"}</button>
        <button type="button" className={buttonClass("text")} disabled={busy} onClick={() => { setConfirming(false); setError(null); }}>Cancel</button>
      </div>}
    {error && <p className="error-message" role="alert">{error}</p>}
  </div>;
}

function AppearanceSettings() {
  return <>
    <ThemePicker />
    <p className="settings-hint">System follows your device’s light or dark setting.</p>
  </>;
}

function ShortcutSettings() {
  const id = useId();
  const [shortcutsOn, setShortcutsOn] = useShortcutsEnabled();
  return <>
    <label className="settings-switch">
      <span>Use keyboard shortcuts<small id={`${id}-hint`}>Shows key labels while answering. Leave off if you use speech input or a screen reader that conflicts with single-key shortcuts.</small></span>
      <input className="switch" type="checkbox" role="switch" checked={shortcutsOn} onChange={event => setShortcutsOn(event.target.checked)} aria-describedby={`${id}-hint`} />
    </label>
    <dl className="shortcut-list" data-disabled={shortcutsOn ? undefined : ""}>
      <div><dt>Choose an answer</dt><dd><kbd>1</kbd>–<kbd>9</kbd></dd></div>
      <div><dt>Check answer / next question</dt><dd><kbd>{shortcutKeys.advance}</kbd></dd></div>
      <div><dt>Previous question</dt><dd><kbd>{shortcutKeys.previous}</kbd></dd></div>
      <div><dt>Check, then continue</dt><dd><kbd>Enter</kbd></dd></div>
      <div><dt>Open settings</dt><dd><kbd>{shortcutKeys.help}</kbd></dd></div>
    </dl>
  </>;
}

const externalArrow = <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4.5 2.5h5v5M9.5 2.5 3 9" /></svg>;

/** What the app is, where its questions and the learner's data live, and which build is running. */
function AboutSettings() {
  return <>
    <div className="settings-card">
      <span className="settings-card-icon" aria-hidden="true"><LogoMark size={22} variant="mono" /></span>
      <div>
        <strong>Certprep</strong>
        <p className="settings-hint">Free practice questions for IT certification exams, made by the Open Certification Training project.</p>
      </div>
    </div>
    <dl className="about-list">
      <div><dt>Questions</dt><dd>From the project’s open question bank. When you’ve answered them all, new AI-generated questions are added and clearly labeled.</dd></div>
      <div><dt>Your data</dt><dd>Progress is saved in this browser. It syncs to an account only if you create one.</dd></div>
      <div><dt>Build</dt><dd><code>{buildId}</code></dd></div>
    </dl>
    <div className="settings-actions">
      <a className={buttonClass("text")} href="https://certprep.org/" rel="noopener">certprep.org{externalArrow}</a>
      <a className={buttonClass("text")} href="https://github.com/Open-Certification-Training" rel="noopener">View it on GitHub{externalArrow}</a>
    </div>
  </>;
}
