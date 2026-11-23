"use client";

import { useId, useState, useSyncExternalStore, type FormEvent } from "react";
import { buttonClass } from "@/components/ui/button";
import { accountApi, passkeysSupported } from "@/lib/account/client";
import { EmailSchema, PasswordSchema, RecoveryCodeSchema, type AccountUser } from "@/lib/account/schema";
import styles from "./account.module.css";

export type AuthResult = { user: AccountUser; recoveryCode?: string };
type Mode = "create" | "signin";
type Method = "passkey" | "password" | "recovery";

const noSubscription = () => () => {};

function firstIssue(result: { success: boolean; error?: { issues: { message: string }[] } }) {
  return result.success ? null : result.error?.issues[0]?.message ?? "Check this field.";
}

/** Passkey-first account creation and sign-in. Passwords and recovery codes are fallbacks. */
export function AccountForms({ initialMode = "create", onDone }: { initialMode?: Mode; onDone: (result: AuthResult) => void }) {
  const id = useId();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [chosenMethod, setMethod] = useState<Method>("passkey");
  const supported = useSyncExternalStore(noSubscription, passkeysSupported, () => true);
  const method: Method = chosenMethod === "passkey" && !supported ? "password" : chosenMethod;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function switchMode(next: Mode) { setMode(next); setMethod("passkey"); setError(null); setPassword(""); setCode(""); }

  async function run(work: () => Promise<AuthResult>) {
    setBusy(true); setError(null);
    try { onDone(await work()); }
    catch (failure) { setError(failure instanceof Error ? failure.message : "Something went wrong. Try again."); }
    finally { setBusy(false); }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (mode === "signin" && method === "passkey") { void run(() => accountApi.signinWithPasskey()); return; }
    const emailCheck = EmailSchema.safeParse(email);
    if (!emailCheck.success) { setError(firstIssue(emailCheck)); return; }
    if (mode === "create" && method === "passkey") { void run(() => accountApi.registerPasskey(emailCheck.data)); return; }
    if (method === "recovery") {
      const codeCheck = RecoveryCodeSchema.safeParse(code);
      if (!codeCheck.success) { setError(firstIssue(codeCheck)); return; }
      void run(() => accountApi.recover(emailCheck.data, codeCheck.data)); return;
    }
    if (mode === "create") {
      const passwordCheck = PasswordSchema.safeParse(password);
      if (!passwordCheck.success) { setError(firstIssue(passwordCheck)); return; }
      void run(() => accountApi.signupWithPassword(emailCheck.data, password));
    } else {
      if (!password) { setError("Enter your password."); return; }
      void run(() => accountApi.signinWithPassword(emailCheck.data, password));
    }
  }

  const showEmail = !(mode === "signin" && method === "passkey");
  const primaryLabel = mode === "create"
    ? method === "passkey" ? "Create account with a passkey" : "Create account"
    : method === "passkey" ? "Sign in with a passkey" : method === "recovery" ? "Recover account" : "Sign in";

  return <form className={styles.form} onSubmit={submit} noValidate aria-busy={busy}>
    {mode === "create" && method === "passkey" && <p className={styles.lede}>
      Passkeys use your device’s fingerprint, face or screen lock. There’s no password to remember or leak.
    </p>}
    {mode === "signin" && method === "passkey" && <p className={styles.lede}>Use the passkey saved on this device or your phone.</p>}
    {mode === "signin" && method === "recovery" && <p className={styles.lede}>Enter the recovery code you saved when you created your account. You’ll get a new one afterwards.</p>}

    {showEmail && <div className={styles.field}>
      <label htmlFor={`${id}-email`}>Email</label>
      <input id={`${id}-email`} className="text-input" type="email" inputMode="email" autoComplete={mode === "create" ? "email" : "username webauthn"}
        value={email} onChange={event => setEmail(event.target.value)} disabled={busy} required />
    </div>}
    {method === "password" && <div className={styles.field}>
      <label htmlFor={`${id}-password`}>Password</label>
      <input id={`${id}-password`} className="text-input" type="password" autoComplete={mode === "create" ? "new-password" : "current-password"}
        value={password} onChange={event => setPassword(event.target.value)} disabled={busy} minLength={mode === "create" ? 10 : undefined}
        aria-describedby={mode === "create" ? `${id}-password-hint` : undefined} required />
      {mode === "create" && <p id={`${id}-password-hint`} className={styles.hint}>At least 10 characters.</p>}
    </div>}
    {method === "recovery" && <div className={styles.field}>
      <label htmlFor={`${id}-code`}>Recovery code</label>
      <input id={`${id}-code`} className={`text-input ${styles.code}`} autoComplete="one-time-code" spellCheck={false} autoCapitalize="characters"
        placeholder="XXXXX-XXXXX-XXXXX-XXXXX" value={code} onChange={event => setCode(event.target.value)} disabled={busy} required />
    </div>}

    {error && <p className={`callout callout-incorrect ${styles.error}`} role="alert">{error}</p>}

    <div className={styles.buttons}>
      <button className={buttonClass("primary")} type="submit" disabled={busy}>{busy ? "Working…" : primaryLabel}</button>
      {method !== "passkey" && supported && <button type="button" className={buttonClass("text")} onClick={() => { setMethod("passkey"); setError(null); }} disabled={busy}>
        {mode === "create" ? "Use a passkey instead (recommended)" : "Use a passkey instead"}
      </button>}
      {method === "passkey" && <button type="button" className={buttonClass("text")} onClick={() => { setMethod("password"); setError(null); }} disabled={busy}>
        Use a password instead
      </button>}
    </div>
    {!supported && <p className={styles.hint}>This browser doesn’t support passkeys, so you can use a password.</p>}

    <p className={styles.switch}>
      {mode === "create"
        ? <>Already have an account? <button type="button" className={buttonClass("text")} onClick={() => switchMode("signin")}>Sign in</button></>
        : <>New here? <button type="button" className={buttonClass("text")} onClick={() => switchMode("create")}>Create an account</button>
          {method !== "recovery" && <> · <button type="button" className={buttonClass("text")} onClick={() => { setMethod("recovery"); setError(null); }}>Use a recovery code</button></>}</>}
    </p>
  </form>;
}

/** Shows a one-time recovery code and requires confirmation that it has been saved. */
export function RecoveryCodeNotice({ code, onContinue, continueLabel = "Continue" }: { code: string; onContinue: () => void; continueLabel?: string }) {
  const id = useId();
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);
  function copy() {
    navigator.clipboard?.writeText(code).then(() => setCopied(true), () => setCopied(false));
  }
  function download() {
    const blob = new Blob([`Certprep account recovery code\n\n${code}\n\nUse this code once to get back into your account if you lose your passkey or password.\n`], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const link = Object.assign(document.createElement("a"), { href: url, download: "certprep-recovery-code.txt" });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <div className={styles.recovery} role="region" aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`}>Save your recovery code</h2>
    <p className={styles.lede}>If you lose your passkey or forget your password, this code is the only way back into your account. It’s shown once and works one time.</p>
    <output className={styles.codeBox} aria-label="Recovery code">{code}</output>
    <div className={styles.buttons}>
      <button type="button" className={buttonClass()} onClick={copy}>{copied ? "Copied" : "Copy"}</button>
      <button type="button" className={buttonClass()} onClick={download}>Download</button>
    </div>
    <label className={styles.confirm}>
      <input type="checkbox" checked={saved} onChange={event => setSaved(event.target.checked)} />
      I’ve saved my recovery code somewhere safe
    </label>
    <div className={styles.buttons}>
      <button type="button" className={buttonClass("primary")} disabled={!saved} onClick={onContinue}>{continueLabel}</button>
    </div>
  </div>;
}
