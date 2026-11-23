"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { accountApi, AccountRequestError } from "@/lib/account/client";
import type { AccountUser } from "@/lib/account/schema";
import { createProfileStore, newerProfile, SyncedProfileSchema, PROFILE_STORAGE_KEY, type Profile, type ProfileSnapshot, type ProfileStore, type SyncedProfile } from "@/lib/storage/profile";
import { mergeProgress, sameProgress } from "@/lib/storage/sync";
import type { SavedProgress } from "@/lib/storage/progress";
import { useProgress } from "@/features/progress/progress-provider";

export type AccountStatus = "loading" | "signed-out" | "signed-in" | "unavailable";
export type SyncState = { state: "idle" | "syncing" | "synced" | "error"; message?: string };

type AccountContextValue = {
  status: AccountStatus;
  user: AccountUser | null;
  sync: SyncState;
  profile: ProfileSnapshot;
  profileStore: ProfileStore;
  /** Call after any successful sign-in/sign-up response. */
  signedIn: (user: AccountUser) => Promise<void>;
  setUser: (user: AccountUser) => void;
  signOut: () => Promise<void>;
  signedOut: () => void;
  refresh: () => Promise<void>;
};

const AccountContext = createContext<AccountContextValue | null>(null);
const PUSH_DELAY_MS = 1500;
// Parsing strips the local-only fields (version, accountChoice).
const synced = (profile: Profile): SyncedProfile => SyncedProfileSchema.parse(profile);

export function AccountProvider({ children }: { children: ReactNode }) {
  const { snapshot: progress, store: progressStore } = useProgress();
  const [profileStore] = useState(createProfileStore);
  const profile = useSyncExternalStore(profileStore.subscribe, profileStore.getSnapshot, profileStore.getServerSnapshot);
  const [status, setStatus] = useState<AccountStatus>("loading");
  const [user, setUser] = useState<AccountUser | null>(null);
  const [sync, setSync] = useState<SyncState>({ state: "idle" });
  const lastPushed = useRef<{ progress?: SavedProgress; profile?: string }>({});
  const syncing = useRef(false);

  useEffect(() => {
    try { profileStore.initialize(window.localStorage); }
    catch { profileStore.initialize(null); }
    const onStorage = (event: StorageEvent) => { if (event.key === PROFILE_STORAGE_KEY || event.key === null) profileStore.refresh(); };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [profileStore]);

  const fail = useCallback((error: unknown) => {
    if (error instanceof AccountRequestError && error.status === 401) { setUser(null); setStatus("signed-out"); setSync({ state: "idle" }); return; }
    setSync({ state: "error", message: error instanceof Error ? error.message : "Sync failed. Your progress is still saved in this browser." });
  }, []);

  /** Pull, merge and push both profile and progress. Local storage stays the working copy. */
  const fullSync = useCallback(async () => {
    if (syncing.current || !progressStore.getSnapshot().ready) return;
    syncing.current = true;
    setSync({ state: "syncing" });
    try {
      const [remoteProfile, remoteProgress] = await Promise.all([accountApi.profile(), accountApi.progress()]);
      const local = profileStore.getSnapshot().profile;
      if (remoteProfile.profile) {
        const localSynced = local ? synced(local) : undefined;
        const winner = localSynced ? newerProfile(localSynced, remoteProfile.profile) : remoteProfile.profile;
        if (!local || winner !== localSynced) profileStore.save({ version: 1, accountChoice: "account", ...winner });
        else if (local.accountChoice !== "account") profileStore.update({ accountChoice: "account" }, local.updatedAt);
      } else if (local && local.accountChoice !== "account") profileStore.update({ accountChoice: "account" }, local.updatedAt);
      const current = profileStore.getSnapshot().profile;
      if (current && (!remoteProfile.profile || current.updatedAt > remoteProfile.profile.updatedAt)) {
        await accountApi.saveProfile(synced(current));
      }
      if (current) lastPushed.current.profile = JSON.stringify(synced(current));

      if (remoteProgress.progress) progressStore.apply(localData => mergeProgress(localData, remoteProgress.progress!));
      const merged = progressStore.getSnapshot().data;
      if (!remoteProgress.progress || !sameProgress(merged, remoteProgress.progress)) {
        const saved = await accountApi.saveProgress(merged);
        if (!sameProgress(saved.progress, merged)) progressStore.apply(localData => mergeProgress(localData, saved.progress));
      }
      lastPushed.current.progress = progressStore.getSnapshot().data;
      setSync({ state: "synced" });
    } catch (error) { fail(error); }
    finally { syncing.current = false; }
  }, [fail, profileStore, progressStore]);

  const refresh = useCallback(async () => {
    try {
      const result = await accountApi.session();
      setUser(result.user);
      setStatus(result.user ? "signed-in" : "signed-out");
    } catch { setStatus("unavailable"); }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    accountApi.session(controller.signal).then(result => {
      setUser(result.user);
      setStatus(result.user ? "signed-in" : "signed-out");
    }, () => { if (!controller.signal.aborted) setStatus("unavailable"); });
    return () => controller.abort();
  }, []);

  // Initial and post-sign-in sync once local progress has loaded.
  useEffect(() => {
    if (status === "signed-in" && progress.ready && !lastPushed.current.progress) void fullSync();
  }, [status, progress.ready, fullSync]);

  // Push local progress changes after a short pause.
  useEffect(() => {
    if (status !== "signed-in" || !progress.ready || !lastPushed.current.progress || sameProgress(progress.data, lastPushed.current.progress)) return;
    const timer = window.setTimeout(async () => {
      if (syncing.current) return;
      setSync({ state: "syncing" });
      try {
        const data = progressStore.getSnapshot().data;
        const saved = await accountApi.saveProgress(data);
        if (!sameProgress(saved.progress, data)) progressStore.apply(localData => mergeProgress(localData, saved.progress));
        lastPushed.current.progress = progressStore.getSnapshot().data;
        setSync({ state: "synced" });
      } catch (error) { fail(error); }
    }, PUSH_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [status, progress, progressStore, fail]);

  // Push profile edits.
  useEffect(() => {
    const current = profile.profile;
    if (status !== "signed-in" || !current || lastPushed.current.profile === undefined) return;
    const json = JSON.stringify(synced(current));
    if (json === lastPushed.current.profile) return;
    const timer = window.setTimeout(async () => {
      try { await accountApi.saveProfile(synced(current)); lastPushed.current.profile = json; }
      catch (error) { fail(error); }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [status, profile.profile, fail]);

  const signedIn = useCallback(async (next: AccountUser) => {
    lastPushed.current = {};
    setUser(next);
    setStatus("signed-in");
  }, []);
  const signedOut = useCallback(() => {
    lastPushed.current = {};
    setUser(null); setStatus("signed-out"); setSync({ state: "idle" });
    const local = profileStore.getSnapshot().profile;
    if (local?.accountChoice === "account") profileStore.update({ accountChoice: "local" }, local.updatedAt);
  }, [profileStore]);
  const signOut = useCallback(async () => {
    await accountApi.signout().catch(() => undefined);
    signedOut();
  }, [signedOut]);

  const value = useMemo(() => ({ status, user, sync, profile, profileStore, signedIn, setUser, signOut, signedOut, refresh }),
    [status, user, sync, profile, profileStore, signedIn, signOut, signedOut, refresh]);
  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

export function useAccount() {
  const context = useContext(AccountContext);
  if (!context) throw new Error("AccountProvider is required.");
  return context;
}
