"use client";

import { useId } from "react";
import { ageRanges, genders, GenderDescriptionSchema, ProfileNameSchema, type AgeRange, type Gender } from "@/lib/storage/profile";
import styles from "./profile-fields.module.css";

export type ProfileDetails = { name: string; ageRange?: AgeRange; gender?: Gender; genderDescription?: string };

/** Validate and normalize the optional profile details; returns an error message or clean values. */
export function cleanProfileDetails(details: ProfileDetails): { error: string } | { value: Required<Pick<ProfileDetails, "name">> & Omit<ProfileDetails, "name"> } {
  const name = ProfileNameSchema.safeParse(details.name);
  if (!name.success) return { error: name.error.issues[0].message };
  const description = details.gender === "self-describe" ? GenderDescriptionSchema.safeParse(details.genderDescription ?? "") : undefined;
  if (description && !description.success) return { error: description.error.issues[0].message };
  return { value: {
    name: name.data,
    ageRange: details.ageRange,
    gender: details.gender,
    genderDescription: description?.success && description.data ? description.data : undefined,
  } };
}

/** Name, age range and gender. All optional. */
export function ProfileFields({ value, onChange, error, autoFocus }: { value: ProfileDetails; onChange: (next: ProfileDetails) => void; error?: string | null; autoFocus?: boolean }) {
  const id = useId();
  const optional = <span className={styles.optional}>(optional)</span>;
  return <div className={styles.fields}>
    <div className={styles.field}>
      <label htmlFor={`${id}-name`}>Name {optional}</label>
      <input id={`${id}-name`} className="text-input" autoComplete="given-name" maxLength={60} value={value.name} autoFocus={autoFocus}
        onChange={event => onChange({ ...value, name: event.target.value })} />
    </div>
    <div className={styles.field}>
      <label htmlFor={`${id}-age`}>Age {optional}</label>
      <span className="select"><select id={`${id}-age`} value={value.ageRange ?? ""} onChange={event => onChange({ ...value, ageRange: (event.target.value || undefined) as AgeRange | undefined })}>
        <option value="">Choose an age range</option>
        {ageRanges.map(range => <option key={range.id} value={range.id}>{range.label}</option>)}
      </select></span>
    </div>
    <div className={styles.field}>
      <label htmlFor={`${id}-gender`}>Gender {optional}</label>
      <span className="select"><select id={`${id}-gender`} value={value.gender ?? ""} onChange={event => onChange({ ...value, gender: (event.target.value || undefined) as Gender | undefined })}>
        <option value="">Choose a gender</option>
        {genders.map(gender => <option key={gender.id} value={gender.id}>{gender.label}</option>)}
      </select></span>
      {value.gender === "self-describe" && <>
        <label className="sr-only" htmlFor={`${id}-gender-description`}>Describe your gender</label>
        <input id={`${id}-gender-description`} className="text-input" maxLength={60} placeholder="How do you describe your gender?" value={value.genderDescription ?? ""}
          onChange={event => onChange({ ...value, genderDescription: event.target.value })} />
      </>}
    </div>
    {error && <p className={styles.error} role="alert">{error}</p>}
  </div>;
}
