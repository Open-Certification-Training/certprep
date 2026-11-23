"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { AppShell } from "@/components/app-shell";
import { buttonClass } from "@/components/ui/button";
import { LoadingState } from "@/components/ui/page-states";
import { AccountForms, RecoveryCodeNotice, type AuthResult } from "@/features/account/account-forms";
import { useAccount } from "@/features/account/account-provider";
import { examRoutes } from "@/lib/routes";
import { experienceLevels, type Experience, type Profile } from "@/lib/storage/profile";
import { cleanProfileDetails, ProfileFields, type ProfileDetails } from "@/features/account/profile-fields";
import { HomeView } from "@/features/home/home-view";
import { LandingView } from "@/features/landing/landing-view";
import styles from "./onboarding.module.css";

type Step = "intro" | "experience" | "account" | "profile" | "exam";
const steps: Step[] = ["intro", "experience", "account", "profile", "exam"];
const stepLabels: Record<Step, string> = { intro: "Welcome", experience: "Experience", account: "Account", profile: "Profile", exam: "Exam" };
const titles: Record<Step, string> = {
  intro: "Practice for your IT certification",
  profile: "Tell us about yourself",
  experience: "How much IT experience do you have?",
  account: "Save your progress",
  exam: "Choose your exam",
};

const howItWorks = [
  { title: "Pick a topic and a mode", text: "Practice shows the answer after each question. Quiz scores you at the end, like the real exam." },
  { title: "Answer real exam-style questions", text: "Questions come from an open question bank. When you’ve answered them all, new AI-generated questions are added and clearly labeled." },
  { title: "Track your progress", text: "Scores and history are saved in your browser. Create a free account to keep them across devices." },
];

export function OnboardingView() {
  const account = useAccount();
  const { profile: snapshot, profileStore } = account;
  // null means "wherever the root path should land": the dashboard for known learners, otherwise the intro.
  const [chosenStep, setStep] = useState<Step | null>(null);
  const [details, setDetails] = useState<ProfileDetails>({ name: "" });
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [experience, setExperience] = useState<Experience | null>(null);
  const [recoveryCode, setRecoveryCode] = useState<string | null>(null);
  const [signinOnly, setSigninOnly] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();

  // Anyone who chose to keep progress in this browser (a saved profile) or is signed in lands on the dashboard.
  // Wait for the account check only when there's no local profile to decide from.
  const landing: Step | "home" | null = !snapshot.ready ? null
    : snapshot.profile || account.status === "signed-in" ? "home"
    : account.status === "loading" ? null : "intro";
  const step: Step | "home" | null = chosenStep ?? landing;

  const moveTo = (next: Step | null) => {
    setStep(next);
    requestAnimationFrame(() => { heading.current?.focus({ preventScroll: true }); window.scrollTo({ top: 0 }); });
  };

  function saveProfile(change: Partial<Profile>) {
    const base = snapshot.profile;
    const at = new Date().toISOString();
    profileStore.save({
      version: 1, accountChoice: base?.accountChoice ?? "local", ...base,
      name: details.name.trim(), experience: experience ?? "new", ...change, updatedAt: at,
    });
  }

  function submitProfile(event: FormEvent) {
    event.preventDefault();
    const result = cleanProfileDetails(details);
    if ("error" in result) { setDetailsError(result.error); return; }
    setDetailsError(null);
    saveProfile(result.value);
    moveTo("exam");
  }
  function submitExperience(event: FormEvent) {
    event.preventDefault();
    if (!experience) return;
    moveTo("account");
  }

  async function finishAuth(result: AuthResult) {
    // Save locally first so the sync merges this browser's details with the account.
    if (!signinOnly) saveProfile({ accountChoice: "account" });
    await account.signedIn(result.user);
    if (result.recoveryCode) setRecoveryCode(result.recoveryCode);
    else moveTo(signinOnly ? null : "profile");
  }
  function continueLocally() { saveProfile({ accountChoice: "local" }); moveTo("profile"); }
  // The last setup step: save the exam and open the dashboard.
  function chooseExam(examId: string) {
    if (snapshot.profile) profileStore.update({ examId });
    moveTo(null);
  }

  if (step === null) return <AppShell><LoadingState message="Loading…" /></AppShell>;

  const profile = snapshot.profile;
  if (step === "home") return <AppShell fill><HomeView /></AppShell>;
  const index = steps.indexOf(step);

  // A first visit opens the landing page; setup starts from its Get started button.
  if (step === "intro" && chosenStep === null) return <AppShell wide>
    <LandingView onStart={() => moveTo("intro")} onSignIn={() => { setSigninOnly(true); moveTo("account"); }} />
  </AppShell>;

  return <AppShell>
    <div className={styles.layout}>
      <ol className={styles.progress} aria-label="Setup steps">
        {steps.map((item, position) => <li key={item} aria-current={item === step ? "step" : undefined} data-done={position < index || undefined}>
          <span className="sr-only">{position < index ? "Completed: " : ""}</span><span className={styles.stepLabel}>{stepLabels[item]}</span>
        </li>)}
      </ol>

      <section className={`panel ${styles.panel}`} aria-labelledby={`${id}-title`}>
        {/* Keyed by step so each step's text animates in afresh. */}
        <div key={recoveryCode ? "recovery" : step} className={styles.content}>
        <h1 id={`${id}-title`} ref={heading} tabIndex={-1}>
          {titles[step]}
        </h1>

        {step === "intro" && <div className={styles.stack}>
          <p className={styles.lede}>Free practice questions for CompTIA exams. No account needed to start.</p>
          <ol className={styles.howItWorks}>
            {howItWorks.map(item => <li key={item.title}><strong>{item.title}</strong><span>{item.text}</span></li>)}
          </ol>
          <div className="actions"><button className={buttonClass("primary")} type="button" autoFocus onClick={() => moveTo("experience")}>Get started</button></div>
          <p className={styles.aside}>Already have an account? <button type="button" className={buttonClass("text")}
            onClick={() => { setSigninOnly(true); moveTo("account"); }}>Sign in</button></p>
        </div>}

        {step === "experience" && <form onSubmit={submitExperience} className={styles.stack}>
          <p className={styles.lede}>There are no wrong answers. This helps us understand who’s practicing.</p>
          <fieldset className={styles.choices}>
            <legend className="sr-only">IT experience</legend>
            {experienceLevels.map(level => <label key={level.id} className={`choice ${styles.choice}`}>
              <input type="radio" name="experience" value={level.id} checked={experience === level.id} onChange={() => setExperience(level.id)} />
              <span><strong>{level.label}</strong><small>{level.hint}</small></span>
            </label>)}
          </fieldset>
          <div className="actions">
            <button className={buttonClass("primary")} type="submit" disabled={!experience}>Continue</button>
            <button className={buttonClass("text")} type="button" onClick={() => moveTo("intro")}>Back</button>
          </div>
        </form>}

        {step === "account" && (recoveryCode
          ? <RecoveryCodeNotice code={recoveryCode} continueLabel="Continue" onContinue={() => { setRecoveryCode(null); moveTo(signinOnly ? null : "profile"); }} />
          : account.status === "signed-in" && !signinOnly
            ? <div className={styles.stack}>
              <p className={styles.lede}>You’re signed in as <strong>{account.user?.email}</strong>. Your progress will sync to your account.</p>
              <div className="actions"><button className={buttonClass("primary")} onClick={() => { saveProfile({ accountChoice: "account" }); moveTo("profile"); }}>Continue</button></div>
            </div>
            : <div className={styles.stack}>
              {!signinOnly && <p className={styles.lede}>Create a free account to keep your progress across devices, or keep everything in this browser. You can create an account later.</p>}
              {account.status === "unavailable" && <p className="callout callout-notice">Accounts are unavailable right now. You can continue without one and sign up later.</p>}
              <AccountForms key={signinOnly ? "signin" : "create"} initialMode={signinOnly ? "signin" : "create"} onDone={result => void finishAuth(result)} />
              {!signinOnly && <div className={styles.local}>
                <button className={buttonClass()} type="button" onClick={continueLocally}>Continue without an account</button>
                <p className={styles.aside}>Progress stays in this browser only.</p>
              </div>}
              <div className="actions"><button className={buttonClass("text")} type="button" onClick={() => { setSigninOnly(false); moveTo(signinOnly ? "intro" : "experience"); }}>Back</button></div>
            </div>)}

        {step === "profile" && <form onSubmit={submitProfile} noValidate className={styles.stack}>
          <p className={styles.lede}>Everything here is optional. We use your name to personalize practice, and age and gender only to understand who’s practicing. {profile?.accountChoice === "account" ? "These details sync with your account." : "They stay on this device unless you create an account."}</p>
          <ProfileFields value={details} autoFocus error={detailsError} onChange={next => { setDetails(next); setDetailsError(null); }} />
          <div className="actions">
            <button className={buttonClass("primary")} type="submit">{details.name.trim() || details.ageRange || details.gender ? "Continue" : "Skip"}</button>
            <button className={buttonClass("text")} type="button" onClick={() => moveTo("account")}>Back</button>
          </div>
        </form>}

        {step === "exam" && <div className={styles.stack}>
          <p className={styles.lede}>Choose the certification you’re preparing for.</p>
          <ul className={styles.exams}>
            {examRoutes.map(exam => <li key={exam.id}>
              <button type="button" className={`choice ${styles.exam}`} aria-current={profile?.examId === exam.id ? "true" : undefined} onClick={() => chooseExam(exam.id)}>
                <span className={styles.examTitle}>{exam.title.replace(/ [A-Z]\d{2}-\d{3}$/, "")}</span>
                <span className={styles.examCode}>{exam.examCode.toUpperCase()}</span>
                <span className={styles.examAction} aria-hidden="true">Start →</span>
              </button>
            </li>)}
          </ul>
          <p className={styles.aside}>More certifications are coming soon.</p>
        </div>}
        </div>
      </section>
    </div>
  </AppShell>;
}
