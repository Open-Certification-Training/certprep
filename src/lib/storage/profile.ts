import { z } from "zod";
import type { StorageAccess } from "./progress";

export const PROFILE_STORAGE_KEY = "oct.profile.v1";

export const experienceLevels = [
  { id: "new", label: "New to IT", hint: "Just getting started" },
  { id: "some", label: "Some exposure", hint: "Hobby projects, classes or help desk" },
  { id: "working", label: "1–3 years in IT", hint: "Working in a technical role" },
  { id: "experienced", label: "3+ years in IT", hint: "Experienced professional" },
] as const;
export const ExperienceSchema = z.enum(["new", "some", "working", "experienced"]);
export type Experience = z.infer<typeof ExperienceSchema>;

export const ProfileNameSchema = z.string().trim().max(60, "Use 60 characters or fewer.");

// Optional demographics. Age is collected as a range rather than a birth date.
export const ageRanges = [
  { id: "under-18", label: "Under 18" },
  { id: "18-24", label: "18–24" },
  { id: "25-34", label: "25–34" },
  { id: "35-44", label: "35–44" },
  { id: "45-54", label: "45–54" },
  { id: "55-plus", label: "55 or older" },
] as const;
export const AgeRangeSchema = z.enum(["under-18", "18-24", "25-34", "35-44", "45-54", "55-plus"]);
export type AgeRange = z.infer<typeof AgeRangeSchema>;

export const genders = [
  { id: "woman", label: "Woman" },
  { id: "man", label: "Man" },
  { id: "non-binary", label: "Non-binary" },
  { id: "self-describe", label: "Prefer to self-describe" },
  { id: "prefer-not", label: "Prefer not to say" },
] as const;
export const GenderSchema = z.enum(["woman", "man", "non-binary", "self-describe", "prefer-not"]);
export type Gender = z.infer<typeof GenderSchema>;
export const GenderDescriptionSchema = z.string().trim().max(60, "Use 60 characters or fewer.");

/** The part of the profile an account synchronizes. */
export const SyncedProfileSchema = z.object({
  name: ProfileNameSchema,
  experience: ExperienceSchema,
  ageRange: AgeRangeSchema.optional(),
  gender: GenderSchema.optional(),
  genderDescription: GenderDescriptionSchema.optional(),
  examId: z.string().min(1).max(100).optional(),
  updatedAt: z.iso.datetime(),
});
export type SyncedProfile = z.infer<typeof SyncedProfileSchema>;

export const ProfileSchema = SyncedProfileSchema.extend({
  version: z.literal(1),
  accountChoice: z.enum(["local", "account"]),
});
export type Profile = z.infer<typeof ProfileSchema>;

export type ProfileSnapshot = { ready: boolean; profile: Profile | null; warning: string | null };
const serverSnapshot: ProfileSnapshot = { ready: false, profile: null, warning: null };

export function parseProfile(raw: string | null): Profile | null {
  return raw === null ? null : ProfileSchema.parse(JSON.parse(raw));
}

/** Newer of two synced profiles; ties prefer the first argument. */
export function newerProfile(left: SyncedProfile, right: SyncedProfile) {
  return right.updatedAt > left.updatedAt ? right : left;
}

export function createProfileStore() {
  let snapshot = serverSnapshot;
  let storage: StorageAccess | null = null;
  let writable = false;
  const listeners = new Set<() => void>();
  const publish = (next: ProfileSnapshot) => { snapshot = next; listeners.forEach(listener => listener()); };

  function initialize(access: StorageAccess | null) {
    storage = access;
    writable = access !== null;
    if (!access) { publish({ ready: true, profile: snapshot.profile, warning: null }); return; }
    try { publish({ ready: true, profile: parseProfile(access.getItem(PROFILE_STORAGE_KEY)), warning: null }); }
    catch {
      // Keep unreadable data untouched; onboarding can still run in memory.
      writable = false;
      publish({ ready: true, profile: null, warning: "Your saved profile could not be read. Changes will only last in this tab." });
    }
  }

  function save(profile: Profile) {
    const clean = ProfileSchema.parse(profile);
    let warning = snapshot.warning;
    if (storage && writable) {
      try { storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(clean)); }
      catch { writable = false; warning = "Your browser could not save your profile. Changes will only last in this tab."; }
    }
    publish({ ready: true, profile: clean, warning });
  }

  return {
    initialize,
    refresh() { if (writable) initialize(storage); },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    getSnapshot: () => snapshot,
    getServerSnapshot: () => serverSnapshot,
    save,
    update(change: Partial<Omit<Profile, "version">>, at = new Date().toISOString()) {
      if (!snapshot.profile) throw new Error("Finish setting up your profile first.");
      save({ ...snapshot.profile, ...change, updatedAt: change.updatedAt ?? at });
    },
  };
}
export type ProfileStore = ReturnType<typeof createProfileStore>;
