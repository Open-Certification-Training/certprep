import { z } from "zod";

const duration = z.number().finite().nonnegative();
const generationContext = {
  requestId: z.uuid(), examId: z.literal("network-plus-n10-009"),
  revision: z.string().regex(/^[a-f0-9]{40}$/), domainId: z.string().max(100).regex(/^\d+\.\d+$/),
  model: z.string().regex(/^gemma4(?::[a-z0-9-]+)?$/).max(100),
};
export const ModelMetricsSchema = z.object({
  inputTokens: z.number().int().nonnegative().optional(),
  cachedInputTokens: z.number().int().nonnegative().optional(),
  outputTokens: z.number().int().nonnegative().optional(),
  totalMs: duration.optional(), loadMs: duration.optional(),
  promptEvalMs: duration.optional(), evalMs: duration.optional(),
});
export const ValidationReasonSchema = z.enum(["invalid_json", "schema", "unknown_topic", "duplicate_prompt", "duplicate_options", "topic_coverage", "envelope"]);
export const AccountActionSchema = z.enum(["signup_password", "signin_password", "passkey_register", "passkey_signin", "recovery", "password_change", "recovery_rotate", "passkey_delete", "signout", "delete_account", "profile_sync", "progress_sync"]);
export type AccountAction = z.infer<typeof AccountActionSchema>;
export const AnalyticsEventSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("request"), requestId: z.uuid(),
    route: z.enum(["content_current", "content_pinned", "generation_questions", "generation_status", "account", "other"]),
    method: z.enum(["GET", "POST", "PUT", "DELETE", "OPTIONS", "HEAD", "other"]),
    status: z.number().int().min(100).max(599), durationMs: duration, outcome: z.enum(["completed", "aborted"]),
  }),
  // Accounts: only the action and outcome; never emails, secrets or synchronized data.
  z.object({ kind: z.literal("account"), requestId: z.uuid(), action: AccountActionSchema, outcome: z.enum(["succeeded", "failed", "rate_limited", "conflict"]) }),
  z.object({ kind: z.literal("content_cache"), cache: z.enum(["revision", "pack"]),
    outcome: z.enum(["hit", "stale", "miss", "shared", "loaded", "failed", "busy", "evicted"]),
    durationMs: duration.optional(), revision: z.string().regex(/^[a-f0-9]{40}$/).optional(),
  }),
  z.object({ kind: z.literal("generation"), ...generationContext,
    outcome: z.enum(["started", "cache_hit", "succeeded", "failed"]), durationMs: duration,
    status: z.number().int().min(100).max(599).optional(), batchId: z.uuid().optional(),
    questionCount: z.number().int().min(1).max(40).optional(), topicCount: z.number().int().min(1).max(20).optional(),
  }),
  z.object({ kind: z.literal("model_call"), ...generationContext, attempt: z.number().int().min(1).max(2), promptVersion: z.number().int().positive(),
    outcome: z.enum(["accepted", "invalid_output", "upstream_error", "timeout", "aborted", "response_error"]),
    reason: ValidationReasonSchema.optional(), durationMs: duration, httpStatus: z.number().int().min(100).max(599).optional(),
    metrics: ModelMetricsSchema.optional(),
  }),
]);
export type AnalyticsEvent = z.infer<typeof AnalyticsEventSchema>;
export type ModelMetrics = z.infer<typeof ModelMetricsSchema>;
export type ValidationReason = z.infer<typeof ValidationReasonSchema>;
