"use client";

import { useCallback, useEffect, useId, useState, type FormEvent } from "react";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { buttonClass } from "@/components/ui/button";
import { LoadingState } from "@/components/ui/page-states";
import { accountApi, passkeysSupported } from "@/lib/account/client";
import { PasswordSchema, type PasskeySummary } from "@/lib/account/schema";
import { experienceLevels, type Experience, type Profile } from "@/lib/storage/profile";
import { cleanProfileDetails, ProfileFields, type ProfileDetails } from "./profile-fields";
import { AccountForms, RecoveryCodeNotice, type AuthResult } from "./account-forms";
import { useAccount } from "./account-provider";
import styles from "./account.module.css";

const formatDate = (value: string) => new Date(value).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });

export function AccountView() {
  const account = useAccount();
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);

  async function done(result: AuthResult) {
    const local = account.profile.profile;
    if (local) account.profileStore.update({ accountChoice: "account" }, local.updatedAt);
    await account.signedIn(result.user);
    if (result.recoveryCode) setRecoveryCode(result.recoveryCode);
  }

  if (account.status === "loading" || !account.profile.ready) return <AppShell><LoadingState message="Loading your account…" /></AppShell>;

  return <AppShell>
    <div className={styles.page}>
      <h1>{account.status === "signed-in" ? "Your account" : "Account"}</h1>
      {recoveryCode
        ? <section className="panel"><RecoveryCodeNotice code={recoveryCode} continueLabel="Done" onContinue={() => setRecoveryCode(null)} /></section>
        : account.status === "signed-in" ? <SignedIn onRecoveryCode={setRecoveryCode} />
          : <>
            {account.status === "unavailable" && <p className="callout callout-notice">Accounts are unavailable right now. Your progress is still saved in this browser.</p>}
            <section className="panel">
              <p className={styles.lede}>
                {account.profile.profile?.accountChoice === "account"
                  ? "Sign in to sync your progress."
                  : "Create a free account to keep your progress across devices. Everything already saved in this browser is added to your account."}
              </p>
            </section>
            <section className="panel"><AccountForms initialMode={account.profile.profile?.accountChoice === "account" ? "signin" : "create"} onDone={result => void done(result)} /></section>
            {account.profile.profile && <ProfileSection />}
          </>}
      <p className={styles.status}><Link href="/">Back to home</Link></p>
    </div>
  </AppShell>;
}

function SignedIn({ onRecoveryCode }: { onRecoveryCode: (code: string) => void }) {
  const account = useAccount();
  const user = account.user!;
  const [passkeys, setPasskeys] = useState<PasskeySummary[] | null>(null);
  const [message, setMessage] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const loadPasskeys = useCallback(async () => {
    try { setPasskeys((await accountApi.passkeys()).passkeys); }
    catch { setPasskeys([]); }
  }, []);
  useEffect(() => {
    let active = true;
    accountApi.passkeys().then(result => { if (active) setPasskeys(result.passkeys); }, () => { if (active) setPasskeys([]); });
    return () => { active = false; };
  }, [user.passkeyCount]);

  async function act(work: () => Promise<void>, ok?: string) {
    setBusy(true); setMessage(null);
    try { await work(); if (ok) setMessage({ kind: "ok", text: ok }); }
    catch (error) { setMessage({ kind: "error", text: error instanceof Error ? error.message : "Something went wrong." }); }
    finally { setBusy(false); }
  }

  const syncText = account.sync.state === "syncing" ? "Syncing…" : account.sync.state === "synced" ? "Progress is synced." : account.sync.state === "error" ? account.sync.message : null;

  return <>
    <section className={`panel ${styles.section}`}>
      <p className={styles.lede}>Signed in as <strong>{user.email}</strong></p>
      {syncText && <p className={styles.status} role="status">{syncText}</p>}
      {user.recovering && <p className="callout callout-notice">You signed in with a recovery code. Add a passkey or set a new password now so you can sign in next time.</p>}
      {message && <p className={`callout ${message.kind === "error" ? "callout-incorrect" : "callout-selected"}`} role={message.kind === "error" ? "alert" : "status"}>{message.text}</p>}
    </section>

    <ProfileSection />

    <section className={`panel ${styles.section}`} aria-labelledby="passkeys-title">
      <h2 id="passkeys-title">Passkeys</h2>
      <p className={styles.lede}>Sign in with your fingerprint, face or screen lock. Passkeys are the safest way to sign in.</p>
      {passkeys === null ? <LoadingState message="Loading passkeys…" /> : passkeys.length === 0 ? <p className={styles.status}>No passkeys yet.</p> :
        <ul className={styles.list}>{passkeys.map((passkey, index) => <li key={passkey.id}>
          <span>Passkey {index + 1}{passkey.deviceType === "multiDevice" ? " (synced)" : ""}
            <br /><span className={styles.meta}>Added {formatDate(passkey.createdAt)}{passkey.lastUsedAt ? ` · Last used ${formatDate(passkey.lastUsedAt)}` : ""}</span></span>
          <button type="button" className={buttonClass("text")} disabled={busy || (!user.hasPassword && passkeys.length === 1)}
            onClick={() => act(async () => { account.setUser((await accountApi.removePasskey(passkey.id)).user); await loadPasskeys(); }, "Passkey removed.")}>Remove</button>
        </li>)}</ul>}
      <div className={styles.buttons}>
        <button type="button" className={buttonClass(user.passkeyCount === 0 ? "primary" : "secondary")} disabled={busy || !passkeysSupported()}
          onClick={() => act(async () => { account.setUser((await accountApi.registerPasskey()).user); await loadPasskeys(); }, "Passkey added.")}>Add a passkey</button>
      </div>
    </section>

    <PasswordSection />

    <section className={`panel ${styles.section}`} aria-labelledby="recovery-title">
      <h2 id="recovery-title">Recovery code</h2>
      <p className={styles.lede}>Lost your recovery code? Create a new one. Your old code stops working.</p>
      <div className={styles.buttons}>
        <button type="button" className={buttonClass()} disabled={busy} onClick={() => act(async () => onRecoveryCode((await accountApi.rotateRecoveryCode()).recoveryCode))}>Create a new recovery code</button>
      </div>
    </section>

    <section className={`panel ${styles.section}`} aria-labelledby="session-title">
      <h2 id="session-title">Sign out or delete</h2>
      <p className={styles.lede}>Signing out keeps your progress in this browser. Deleting your account removes everything saved on our server; this browser keeps its copy.</p>
      <div className={styles.buttons}>
        <button type="button" className={buttonClass()} disabled={busy} onClick={() => act(account.signOut)}>Sign out</button>
        {!confirmDelete
          ? <button type="button" className={buttonClass("danger")} disabled={busy} onClick={() => setConfirmDelete(true)}>Delete account…</button>
          : <>
            <button type="button" className={buttonClass("danger")} disabled={busy} onClick={() => act(async () => { await accountApi.deleteAccount(); account.signedOut(); })}>Permanently delete account</button>
            <button type="button" className={buttonClass("text")} onClick={() => setConfirmDelete(false)}>Cancel</button>
          </>}
      </div>
      {confirmDelete && <p className={styles.status}>This can’t be undone.</p>}
    </section>
  </>;
}

function ProfileSection() {
  const current = useAccount().profile.profile;
  // Remount when a sync replaces the profile so the fields show the latest values.
  return current ? <ProfileForm key={current.updatedAt} current={current} /> : null;
}

function ProfileForm({ current }: { current: Profile }) {
  const { profileStore } = useAccount();
  const id = useId();
  const [details, setDetails] = useState<ProfileDetails>({ name: current.name, ageRange: current.ageRange, gender: current.gender, genderDescription: current.genderDescription });
  const [experience, setExperience] = useState<Experience>(current.experience);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = cleanProfileDetails(details);
    if ("error" in result) { setError(result.error); return; }
    profileStore.update({ ...result.value, experience });
    setMessage("Profile saved.");
  }
  return <section id="profile" className={`panel ${styles.section}`} aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`}>Profile</h2>
    <form className={styles.form} onSubmit={submit} noValidate>
      <ProfileFields value={details} error={error} onChange={next => { setDetails(next); setError(null); setMessage(null); }} />
      <div className={styles.field}>
        <label htmlFor={`${id}-experience`}>IT experience</label>
        <span className="select"><select id={`${id}-experience`} value={experience} onChange={event => { setExperience(event.target.value as Experience); setMessage(null); }}>
          {experienceLevels.map(level => <option key={level.id} value={level.id}>{level.label}</option>)}
        </select></span>
      </div>
      <div className={styles.buttons}>
        <button type="submit" className={buttonClass()}>Save profile</button>
        {message && <span className={styles.status} role="status">{message}</span>}
      </div>
    </form>
  </section>;
}

function PasswordSection() {
  const account = useAccount();
  const user = account.user!;
  const id = useId();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [message, setMessage] = useState<{ kind: "error" | "ok"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const needsCurrent = user.hasPassword && !user.recovering;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const check = PasswordSchema.safeParse(next);
    if (!check.success) { setMessage({ kind: "error", text: check.error.issues[0].message }); return; }
    setBusy(true); setMessage(null);
    try {
      account.setUser((await accountApi.changePassword(next, needsCurrent ? current : undefined)).user);
      setCurrent(""); setNext("");
      setMessage({ kind: "ok", text: user.hasPassword ? "Password changed. Other devices were signed out." : "Password set." });
    } catch (error) { setMessage({ kind: "error", text: error instanceof Error ? error.message : "Something went wrong." }); }
    finally { setBusy(false); }
  }

  return <section className={`panel ${styles.section}`} aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`}>Password</h2>
    <p className={styles.lede}>{user.hasPassword ? "Change the password you use as a backup to passkeys." : "Optional. A password is a backup way to sign in; passkeys are safer."}</p>
    <form className={styles.form} onSubmit={submit} noValidate>
      <input type="text" autoComplete="username" value={user.email} readOnly hidden />
      {needsCurrent && <div className={styles.field}>
        <label htmlFor={`${id}-current`}>Current password</label>
        <input id={`${id}-current`} className="text-input" type="password" autoComplete="current-password" value={current} onChange={event => setCurrent(event.target.value)} />
      </div>}
      <div className={styles.field}>
        <label htmlFor={`${id}-new`}>{user.hasPassword ? "New password" : "Password"}</label>
        <input id={`${id}-new`} className="text-input" type="password" autoComplete="new-password" value={next} onChange={event => setNext(event.target.value)} aria-describedby={`${id}-hint`} />
        <p id={`${id}-hint`} className={styles.hint}>At least 10 characters.</p>
      </div>
      {message && <p className={`callout ${message.kind === "error" ? "callout-incorrect" : "callout-selected"} ${styles.error}`} role={message.kind === "error" ? "alert" : "status"}>{message.text}</p>}
      <div className={styles.buttons}><button type="submit" className={buttonClass()} disabled={busy}>{user.hasPassword ? "Change password" : "Set password"}</button></div>
    </form>
  </section>;
}
