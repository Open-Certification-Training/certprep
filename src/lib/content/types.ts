import type { z } from "zod";
import type { CatalogSchema, ExamIdentitySchema, ExamSchema, QuestionPackSchema, QuestionSchema } from "./schema";

export type ExamIdentity = z.infer<typeof ExamIdentitySchema>;
export type Exam = z.infer<typeof ExamSchema>;
export type Catalog = z.infer<typeof CatalogSchema>;
export type Question = z.infer<typeof QuestionSchema>;
export type QuestionPack = z.infer<typeof QuestionPackSchema>;
export type LoadedPack = QuestionPack & { sourceUrl: string };
export type ExamBundle = { exam: Exam; pack: LoadedPack };
