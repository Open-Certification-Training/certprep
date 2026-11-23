import { z } from "zod";
import { SyncedProfileSchema } from "../storage/profile";

// Shared request/response contract between the browser and server/accounts.
export const EmailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address."));
export const PasswordSchema = z.string().min(10, "Use at least 10 characters.").max(200, "Use 200 characters or fewer.");
export const RecoveryCodeSchema = z.string().trim().toUpperCase().transform(value => value.replace(/[\s-]/g, "")).pipe(z.string().regex(/^[0-9A-Z]{20}$/, "Enter the 20-character recovery code."));

export const AccountUserSchema = z.object({
  email: z.string(),
  hasPassword: z.boolean(),
  passkeyCount: z.number().int().nonnegative(),
  recovering: z.boolean(),
});
export type AccountUser = z.infer<typeof AccountUserSchema>;
export const SessionResponseSchema = z.object({ user: AccountUserSchema.nullable() });
export const SignedInResponseSchema = z.object({ user: AccountUserSchema, recoveryCode: z.string().optional() });

export const PasswordSignupSchema = z.object({ email: EmailSchema, password: PasswordSchema });
export const PasswordSigninSchema = z.object({ email: EmailSchema, password: z.string().min(1).max(200) });
export const RecoverySigninSchema = z.object({ email: EmailSchema, code: RecoveryCodeSchema });
export const PasswordChangeSchema = z.object({ currentPassword: z.string().max(200).optional(), newPassword: PasswordSchema });
export const PasskeyRegisterOptionsSchema = z.object({ email: EmailSchema.optional() });
export const FlowSchema = z.object({ flowId: z.string().regex(/^[A-Za-z0-9_-]{16,64}$/), response: z.record(z.string(), z.unknown()) });
export const DeleteAccountSchema = z.object({ confirm: z.literal("delete") });

export const PasskeySummarySchema = z.object({ id: z.string(), createdAt: z.string(), lastUsedAt: z.string().nullable(), deviceType: z.string().nullable() });
export type PasskeySummary = z.infer<typeof PasskeySummarySchema>;

export const ProfileResponseSchema = z.object({ profile: SyncedProfileSchema.nullable() });
// Progress is validated by SavedProgressSchema on both sides; kept loose here to avoid a cycle.
export const ProgressResponseSchema = z.object({ progress: z.unknown().nullable() });
